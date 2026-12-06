# -*- coding: utf-8 -*-
"""문법 데이터(grammar_data.js) 검사. 하나라도 어기면 종료 코드 1.

python tools/check_grammar.py
"""
import itertools
import json
import os
import re
import subprocess
import sys
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'grammar_data.js')

# 교재 6~10과 필수 문법 항목 (표현노트 묶음 expr 은 제외)
REQUIRED = [
    ('l6-1', '가능동사'), ('l6-2', 'ことができる'), ('l6-3', 'ようになる'),
    ('l6-4', 'くなる'), ('l6-5', 'ことがある'),
    ('l7-1', 'う・よう'), ('l7-2', 'てもいいですか'), ('l7-3', 'たほうがいい'),
    ('l7-4', 'なければならない'),
    ('l8-1', 'れる・られる'),
    ('l9-1', 'せる・させる'), ('l9-2', '(さ)せてください'), ('l9-3', '(さ)せてもらう'),
    ('l9-4', 'そうだ'),
    ('l10-1', '경어'), ('l10-2', 'になる'), ('l10-3', 'れる・られる'),
    ('l10-4', 'ください'), ('l10-5', 'てもらえませんか'),
]
MC = {'fill', 'pick', 'diff'}
INPUT = {'conj', 'write'}
BANNED_QUOTES = re.compile('[「」『』]')
STRIP = re.compile(r'[\s　。、，,．.！!？?「」『』]')

errors = []


def err(msg):
    errors.append(msg)


def load():
    js = ("const g=require(%s);process.stdout.write(JSON.stringify(g));" % json.dumps(DATA))
    out = subprocess.run(['node', '-e', js], capture_output=True, check=True)
    return json.loads(out.stdout.decode('utf-8'))


def norm(s):
    return STRIP.sub('', s).strip()


def expand(tpl):
    """'[A|B]C' -> ['AC','BC'] (JS expandAns 와 같은 규칙)"""
    if tpl.count('[') != tpl.count(']'):
        raise ValueError('괄호 짝이 맞지 않음')
    parts = re.split(r'(\[[^\[\]]*\])', tpl)
    choices = []
    for p in parts:
        if p.startswith('[') and p.endswith(']'):
            choices.append(p[1:-1].split('|'))
        else:
            if '[' in p or ']' in p or '|' in p:
                raise ValueError('괄호 안이 아닌 곳의 [ ] | 기호')
            choices.append([p])
    n = 1
    for c in choices:
        n *= len(c)
    if n > 2000:
        raise ValueError('경우의 수 %d 너무 많음' % n)
    return [''.join(x) for x in itertools.product(*choices)]


def walk_strings(obj, path=''):
    if isinstance(obj, str):
        yield path, obj
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            yield from walk_strings(v, '%s[%d]' % (path, i))
    elif isinstance(obj, dict):
        for k, v in obj.items():
            yield from walk_strings(v, path + '.' + k if path else k)


def check_q(q, where, ids, pos4, pos_all):
    qid = q.get('id')
    if not qid:
        err('%s: 문제 id 없음' % where)
        return
    if qid in ids:
        err('%s: 문제 id 중복' % qid)
    ids.add(qid)
    t = q.get('t')
    if t not in MC | INPUT:
        err('%s: 알 수 없는 종류 %r' % (qid, t))
    if not q.get('q'):
        err('%s: 문제 글 없음' % qid)
    if not q.get('exp'):
        err('%s: 해설 없음' % qid)
    if t in MC:
        opts = q.get('opts') or []
        if len(opts) < 2:
            err('%s: 보기 2개 미만' % qid)
        if len(set(opts)) != len(opts):
            err('%s: 보기 중복 %r' % (qid, opts))
        if len(set(norm(o) for o in opts)) != len(opts):
            err('%s: 부호만 다른 보기 있음' % qid)
        cnt = opts.count(q.get('a'))
        if cnt != 1:
            err('%s: 정답이 보기에 %d번 있음' % (qid, cnt))
        else:
            i = opts.index(q['a'])
            pos_all.append((len(opts), i))
            if len(opts) == 4:
                pos4.append(i)
    if t in INPUT:
        ans = q.get('ans')
        if not isinstance(ans, list) or not ans or not all(isinstance(a, str) and a.strip() for a in ans):
            err('%s: 입력형 정답 배열이 비었음' % qid)
            return
        exps = []
        for a in ans:
            try:
                exps += expand(a)
            except ValueError as e:
                err('%s: 정답 틀 오류 %s (%s)' % (qid, a, e))
        if any(not norm(x) for x in exps):
            err('%s: 빈 정답이 펼쳐짐' % qid)
        # 문제 글에 정답이 그대로 드러나는지
        qn = norm(q.get('q', ''))
        for x in exps:
            xn = norm(x)
            if len(xn) >= 2 and xn in qn:
                err('%s: 문제 글에 정답 %s 노출' % (qid, x))
                break


def main():
    data = load()
    lessons = data.get('lessons', [])
    if [l.get('no') for l in lessons] != [6, 7, 8, 9, 10]:
        err('과 구성이 6~10과가 아님')
    items = []
    ids = set()
    pos4, pos_all = [], []
    per = {}
    for l in lessons:
        nq = 0
        for it in l.get('items', []):
            items.append(it)
            if len(it.get('cautions', [])) < 2:
                err('%s: 주의 2개 미만' % it['id'])
            if len(it.get('examples', [])) < 2:
                err('%s: 예문 2개 미만' % it['id'])
            for ex in it.get('examples', []):
                if not (ex.get('ja') and ex.get('ko') and ex.get('p')):
                    err('%s: 예문에 일본어·한국어·쪽 중 빠진 것' % it['id'])
            if not it.get('mean'):
                err('%s: 뜻 없음' % it['id'])
            f = it.get('forms') or {}
            if not f.get('rows'):
                err('%s: 만드는 법 표 없음' % it['id'])
            for r in f.get('rows', []):
                if len(r) != len(f.get('head', [])):
                    err('%s: 표 칸 수가 머리줄과 다름 %r' % (it['id'], r))
            qs = it.get('qs', [])
            if len(qs) < 5:
                err('%s: 문제 %d개(5개 미만)' % (it['id'], len(qs)))
            types = {q.get('t') for q in qs}
            if not (types & MC and types & INPUT):
                err('%s: 선택형과 입력형이 섞이지 않음' % it['id'])
            for q in qs:
                check_q(q, it['id'], ids, pos4, pos_all)
            nq += len(qs)
        ne = 0
        for e in l.get('expr', []) or []:
            if e['id'] in ids:
                err('%s: 표현 id 중복' % e['id'])
            if not (e.get('ex') or {}).get('ja'):
                err('%s: 표현 예문 없음' % e['id'])
            for q in e.get('qs', []) or []:
                check_q(q, e['id'], ids, pos4, pos_all)
                ne += 1
        per[l.get('no')] = (len(l.get('items', [])), nq, len(l.get('expr', []) or []), ne)

    # 필수 항목 1:1
    got = [(it['id'], it.get('name', '')) for it in items]
    if [g[0] for g in got] != [r[0] for r in REQUIRED]:
        err('필수 항목 id 목록 불일치: %r' % [g[0] for g in got])
    else:
        for (gid, gname), (rid, key) in zip(got, REQUIRED):
            if key not in gname:
                err('%s: 항목 이름 %r 에 %r 없음' % (gid, gname, key))

    # 정답 위치 쏠림
    c4 = Counter(pos4)
    if pos4:
        top = max(c4.values()) / len(pos4)
        if top > 0.40:
            err('4지선다 정답 위치 쏠림 %.0f%% %r' % (top * 100, dict(sorted(c4.items()))))
        if len(c4) < 4:
            err('4지선다 정답이 안 쓰는 자리 있음 %r' % dict(c4))
    c2 = Counter(i for n, i in pos_all if n == 2)
    if sum(c2.values()) >= 4 and max(c2.values()) / sum(c2.values()) > 0.75:
        err('2지선다 정답 위치 쏠림 %r' % dict(c2))

    # 우리 글(한국어 칸)에 낫표 금지 (교재 일본어 원문 ja 칸만 예외)
    for path, s in walk_strings(data):
        if path.endswith('.ja'):
            continue
        if BANNED_QUOTES.search(s):
            err('낫표 사용: %s = %s' % (path, s[:40]))

    print('항목 %d개, 문제 id %d개' % (len(items), len(ids)))
    for no, (ni, nq, ne, neq) in per.items():
        print('  %d과: 문법 %d항목 %d문제 / 표현 %d묶음 %d문제' % (no, ni, nq, ne, neq))
    print('  4지선다 정답 위치(0~3):', dict(sorted(c4.items())), ' 2지선다:', dict(sorted(c2.items())))
    if errors:
        print('\n실패 %d건' % len(errors))
        for e in errors:
            print(' -', e)
        return 1
    print('통과')
    return 0


if __name__ == '__main__':
    sys.exit(main())
