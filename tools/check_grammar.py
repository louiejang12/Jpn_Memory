# -*- coding: utf-8 -*-
"""문법 데이터(grammar_data.js) 검사. 하나라도 어기면 종료 코드 1.

python tools/check_grammar.py
"""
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
    ('l8-1', 'れる・られる'), ('l8-2', '迷惑受け身'), ('l8-3', '수동・존경・가능'),
    ('l9-1', 'せる・させる'), ('l9-2', '(さ)せてください'), ('l9-3', '(さ)せてもらう'),
    ('l9-4', 'そうだ'),
    ('l10-1', '경어'), ('l10-2', 'になる'), ('l10-3', 'れる・られる'),
    ('l10-4', 'ください'), ('l10-5', 'てもらえませんか'),
]
MC = {'fill', 'pick', 'diff'}
ORDER = {'order'}
INPUT = {'conj', 'write'}   # 입력형은 v26부터 금지 (대표님: 직접 입력은 어렵다)
# 배열(order) 문제가 어색해 4지선다만 두는 항목. 여기 적은 항목만 배열 0개를 허용한다.
ORDER_EXEMPT = []
BANNED_QUOTES = re.compile('[「」『』]')
STRIP = re.compile(r'[\s　。、，,．.！!？?「」『』]')

errors = []
warns = []


def err(msg):
    errors.append(msg)


def load():
    js = ("const g=require(%s);process.stdout.write(JSON.stringify(g));" % json.dumps(DATA))
    out = subprocess.run(['node', '-e', js], capture_output=True, check=True)
    return json.loads(out.stdout.decode('utf-8'))


def norm(s):
    return STRIP.sub('', s).strip()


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
    if t in INPUT:
        err('%s: 입력형 금지 %r' % (qid, t))
        return
    if t not in MC | ORDER:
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
    if t in ORDER:
        chunks = q.get('chunks') or []
        extra = q.get('extra') or []
        if len(chunks) < 3:
            err('%s: 배열 조각 3개 미만' % qid)
        if len(chunks) > 7:
            err('%s: 배열 조각 7개 초과' % qid)
        if not all(isinstance(c, str) and c.strip() for c in chunks + extra):
            err('%s: 빈 조각' % qid)
        if len(extra) > 1:
            err('%s: 오답 조각 2개 이상' % qid)
        if len(set(chunks)) != len(chunks):
            warns.append('%s: 같은 조각이 두 번 %r' % (qid, chunks))
        for x in extra:
            if x in chunks:
                err('%s: 오답 조각 %r 이 정답 조각에 있음' % (qid, x))
        joined = norm(''.join(chunks))
        if joined and joined in norm(q.get('q', '')):
            err('%s: 문제 글에 정답 문장 노출' % qid)
        if q.get('opts') or q.get('ans'):
            err('%s: 배열형에 opts/ans 가 남음' % qid)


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
        tc = {}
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
            n_mc = sum(1 for q in qs if q.get('t') in MC)
            n_or = sum(1 for q in qs if q.get('t') in ORDER)
            if n_mc < 3:
                err('%s: 선택형 %d개(3개 미만)' % (it['id'], n_mc))
            if n_or < 1 and it['id'] not in ORDER_EXEMPT:
                err('%s: 배열형 없음(ORDER_EXEMPT 에도 없음)' % it['id'])
            ex = it.get('explain') or []
            if len(ex) < 4:
                err('%s: 설명(explain) %d문장(4문장 미만)' % (it['id'], len(ex)))
            if len(ex) > 8:
                err('%s: 설명(explain) %d문장(8문장 초과)' % (it['id'], len(ex)))
            if not all(isinstance(x, str) and x.strip() for x in ex):
                err('%s: 빈 설명 문장' % it['id'])
            for q in qs:
                tc[q.get('t')] = tc.get(q.get('t'), 0) + 1
            for q in qs:
                check_q(q, it['id'], ids, pos4, pos_all)
            nq += len(qs)
        ne = len(l.get('expr') or [])
        if ne:
            err('%d과: 표현노트(expr) %d묶음 남음 (v26부터 삭제)' % (l.get('no'), ne))
        per[l.get('no')] = (len(l.get('items', [])), nq, dict(tc))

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
    for no, (ni, nq, tc) in per.items():
        print('  %d과: %d항목 %d문제 %s' % (no, ni, nq, ' '.join('%s %d' % kv for kv in sorted(tc.items()))))
    print('  ORDER_EXEMPT(배열 없이 4지선다만):', ORDER_EXEMPT or '없음')
    for wmsg in warns:
        print('  경고:', wmsg)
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
