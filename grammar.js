// 문법 화면 (grammar.html) — 데이터는 grammar_data.js 의 GRAMMAR_DATA
(function () {
  'use strict';
  var D = window.GRAMMAR_DATA;
  var WRONG_KEY = 'jpgram_wrong_v1';
  var LESSON_KEY = 'jpgram_lesson';
  var MIX_COUNT = 20;
  var TYPE_LABEL = { fill: '빈칸', pick: '고르기', diff: '차이', order: '배열' };

  var app = document.getElementById('app');

  // ---------- 화면 높이 (폰 주소창 대응) ----------
  function setH() { document.documentElement.style.setProperty('--app-h', window.innerHeight + 'px'); }
  setH();
  window.addEventListener('resize', setH);

  // ---------- 색인 ----------
  var ITEM = {}, QUES = {}, OWNER = {}, LESSON_OF = {};
  D.lessons.forEach(function (l) {
    l.items.forEach(function (it) { ITEM[it.id] = it; LESSON_OF[it.id] = l; it.qs.forEach(function (q) { QUES[q.id] = q; OWNER[q.id] = it; }); });
  });

  // ---------- 저장 ----------
  function loadWrong() {
    try { var a = JSON.parse(localStorage.getItem(WRONG_KEY) || '[]'); return Array.isArray(a) ? a.filter(function (id) { return QUES[id]; }) : []; }
    catch (e) { return []; }
  }
  function saveWrong(a) { try { localStorage.setItem(WRONG_KEY, JSON.stringify(a)); } catch (e) {} }
  function markWrong(id, isWrong) {
    var a = loadWrong(), i = a.indexOf(id);
    if (isWrong && i < 0) a.push(id);
    if (!isWrong && i >= 0) a.splice(i, 1);
    saveWrong(a);
  }
  function getLesson() { var v = localStorage.getItem(LESSON_KEY); return v === 'all' || /^(6|7|8|9|10)$/.test(v || '') ? v : '6'; }
  function setLesson(v) { try { localStorage.setItem(LESSON_KEY, v); } catch (e) {} }

  // ---------- 정답 ----------
  function shownAnswer(q) { return q.t === 'order' ? q.chunks.join('') : q.a; }

  // ---------- 작은 도우미 ----------
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c == null || c === false) return; el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  var HAS_KANA = /[぀-ヿ一-鿿]/;
  var HAS_HANGUL = /[가-힣]/;
  function jaClass(s) { return HAS_KANA.test(s) && !HAS_HANGUL.test(s) ? 'ja' : ''; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  var BACK_SVG = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
  var CLOSE_SVG = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  function iconBtn(svg, label, onclick, href) {
    var el = h(href ? 'a' : 'button', { class: 'icon-btn g-icon', 'aria-label': label, href: href, onclick: onclick });
    el.innerHTML = svg;
    return el;
  }
  function topbar(title, left, right) {
    return h('header', { class: 'topbar' }, [left || h('span', { class: 'g-spacer' }), h('h1', { text: title }), right || h('span', { class: 'g-spacer' })]);
  }

  // ---------- 세션 ----------
  var S = null; // { title, list:[q], i, picked, line, tokens, done, results:[{q, ok, mine}], back }

  function startSession(title, qs, back) {
    if (!qs.length) return;
    S = { title: title, list: qs, i: 0, picked: null, line: [], tokens: null, done: false, results: [], back: back || '' };
    if (location.hash === '#q') render(); // 이미 #q 면 hashchange 가 안 생김
    else location.hash = 'q';
  }
  function grammarQs(l) { var a = []; l.items.forEach(function (it) { a = a.concat(it.qs); }); return a; }

  // ---------- 홈 (과 선택 + 항목 목록) ----------
  function viewHome() {
    var cur = getLesson();
    var wrong = loadWrong();
    var wrongSet = {}; wrong.forEach(function (id) { wrongSet[id] = 1; });

    var chips = h('nav', { class: 'chips g-chips' });
    ['6', '7', '8', '9', '10', 'all'].forEach(function (v) {
      chips.appendChild(h('button', { class: 'chip' + (cur === v ? ' on' : ''), 'data-lesson': v, text: v === 'all' ? '전체' : v + '과',
        onclick: function () { setLesson(v); render(); } }));
    });

    var body = h('div', { class: 'scroll g-scroll' }, [chips]);

    var modes = h('div', { class: 'g-modes' });
    if (cur === 'all') {
      var allQs = []; D.lessons.forEach(function (l) { allQs = allQs.concat(grammarQs(l)); });
      modes.appendChild(h('button', { class: 'btn blue', id: 'mixAll', text: '6~10과 섞어 풀기 ' + Math.min(MIX_COUNT, allQs.length) + '문제',
        onclick: function () { startSession('6~10과 섞어 풀기', shuffle(allQs).slice(0, MIX_COUNT), ''); } }));
    }
    modes.appendChild(h('button', { class: 'btn' + (wrong.length ? ' red' : ''), id: 'wrongOnly', disabled: !wrong.length,
      text: wrong.length ? '틀린 문제만 ' + wrong.length + '문제' : '틀린 문제 없음',
      onclick: function () { startSession('틀린 문제', shuffle(loadWrong().map(function (id) { return QUES[id]; })), ''); } }));
    body.appendChild(modes);

    D.lessons.forEach(function (l) {
      if (cur !== 'all' && String(l.no) !== cur) return;
      var sec = h('section', { class: 'g-lesson', id: 'lesson-' + l.no }, [
        h('div', { class: 'g-lhead' }, [h('h2', { text: l.no + '과' }), h('span', { class: 'g-pages', text: l.pages })]),
        h('p', { class: 'g-ltitle ja', lang: 'ja', text: l.title })
      ]);
      if (l.note) sec.appendChild(h('p', { class: 'g-note', text: l.note }));
      var ul = h('div', { class: 'g-rows' });
      l.items.forEach(function (it) { ul.appendChild(itemRow(it, wrongSet)); });
      sec.appendChild(ul);
      var gq = grammarQs(l);
      sec.appendChild(h('button', { class: 'btn g-mix', 'data-mix': l.no, text: l.no + '과 섞어 풀기 ' + gq.length + '문제',
        onclick: function () { startSession(l.no + '과 섞어 풀기', shuffle(gq), ''); } }));
      body.appendChild(sec);
    });

    return h('section', { class: 'view active', id: 'g-home' }, [
      topbar('문법', iconBtn(BACK_SVG, '단어 학습으로', null, 'index.html')),
      body
    ]);
  }
  function itemRow(it, wrongSet) {
    var qs = it.qs || [];
    var w = qs.filter(function (q) { return wrongSet[q.id]; }).length;
    return h('a', { class: 'g-row', href: '#i/' + it.id, 'data-item': it.id }, [
      h('span', { class: 'g-row-name', text: it.name }),
      w ? h('span', { class: 'g-row-wrong', text: '틀림 ' + w }) : null,
      qs.length ? h('span', { class: 'g-row-count', text: qs.length + '문제' }) : null
    ]);
  }

  // ---------- 항목 설명 ----------
  function formsTable(f) {
    var t = h('table', { class: 'g-table' });
    var thead = h('thead', null, [h('tr', null, f.head.map(function (c) { return h('th', { text: c }); }))]);
    var tb = h('tbody');
    // 빈 칸은 위 칸과 합친다. 첫 칸이 묶음 이름(5단동사 등)인 표는 묶음이 바뀌면 만드는 법 칸도 새로 시작
    var mk = f.head.indexOf('만드는 법');
    var groupCol = f.head[0] === '' || f.head[0] === '품사';
    var merge = [0]; if (mk > 0) merge.push(mk);
    var spanCells = {};
    f.rows.forEach(function (r) {
      var tr = h('tr');
      if (groupCol && r[0] !== '' && mk > 0) spanCells[mk] = null;
      r.forEach(function (c, ci) {
        var canMerge = merge.indexOf(ci) >= 0 && (ci !== 0 || groupCol);
        if (canMerge && c === '' && spanCells[ci]) { spanCells[ci].rowSpan++; return; }
        var td = h('td', { class: (ci === 0 && groupCol) ? 'g-grp' : (HAS_KANA.test(c) && !HAS_HANGUL.test(c) ? 'ja' : ''), text: c });
        if (canMerge) spanCells[ci] = td;
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    t.appendChild(thead); t.appendChild(tb);
    var wrap = h('div', { class: 'g-table-wrap' }, [t]);
    if (f.note) wrap.appendChild(h('p', { class: 'g-fnote', text: f.note }));
    return wrap;
  }
  function exampleBlock(ex) {
    return h('div', { class: 'g-ex' }, [
      h('p', { class: 'g-ex-ja ja', lang: 'ja', text: ex.ja }),
      h('p', { class: 'g-ex-ko' }, [ex.ko + ' ', h('span', { class: 'g-p', text: ex.p + '쪽' })])
    ]);
  }
  function explainBlock(it) {
    return h('div', { class: 'g-explain', id: 'explain-' + it.id }, (it.explain || []).map(function (s) { return h('p', { text: s }); }));
  }
  function cautionList(it) {
    return h('ul', { class: 'g-cautions' }, it.cautions.map(function (c) { return h('li', { text: c }); }));
  }
  function viewItem(id) {
    var it = ITEM[id];
    if (!it) { location.hash = ''; return null; }
    var l = LESSON_OF[id];
    var body = h('div', { class: 'scroll g-scroll g-detail' }, [
      h('p', { class: 'g-crumb' }, [l.no + '과 ', h('span', { class: 'g-p', text: it.page + '쪽' })]),
      h('h2', { class: 'g-title' + (/[぀-ヿ]/.test(it.name) ? ' ja' : ''), text: it.name }),
      l.note ? h('p', { class: 'g-note', text: l.note }) : null,
      h('h3', { class: 'g-sub', text: '뜻' }),
      h('p', { class: 'g-mean', text: it.mean })
    ]);
    if (it.explain && it.explain.length) { body.appendChild(h('h3', { class: 'g-sub', text: '설명' })); body.appendChild(explainBlock(it)); }
    if (it.forms) { body.appendChild(h('h3', { class: 'g-sub', text: '만드는 법' })); body.appendChild(formsTable(it.forms)); }
    var exs = it.examples || [];
    if (exs.length) { body.appendChild(h('h3', { class: 'g-sub', text: '예문' })); exs.forEach(function (e) { body.appendChild(exampleBlock(e)); }); }
    if (it.cautions && it.cautions.length) {
      body.appendChild(h('h3', { class: 'g-sub', text: '주의' }));
      body.appendChild(cautionList(it));
    }
    var view = h('section', { class: 'view active', id: 'g-item' }, [
      topbar(l.no + '과 문법', iconBtn(BACK_SVG, '목록으로', function () { location.hash = ''; })),
      body
    ]);
    if (it.qs && it.qs.length) {
      view.appendChild(h('footer', { class: 'quiz-foot' }, [
        h('button', { class: 'btn primary', id: 'startItem', text: '문제 풀기 ' + it.qs.length + '문제',
          onclick: function () { startSession(it.name, it.qs.slice(), '#i/' + it.id); } })
      ]));
    } else {
      body.style.paddingBottom = '32px';
    }
    return view;
  }

  // ---------- 설명 시트 (문제 푸는 중에 열고 닫아도 고른 답·배열 상태는 그대로) ----------
  function openSheet(it) {
    var old = document.getElementById('explainSheet');
    if (old) old.remove();
    var back;
    function close() { back.remove(); document.removeEventListener('keydown', onKey); var b = document.getElementById('explainBtn'); if (b) b.focus(); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    var body = [
      h('div', { class: 'sheet-head' }, [
        h('h2', { class: 'g-sheet-title' + (/[぀-ヿ]/.test(it.name) ? ' ja' : ''), text: it.name }),
        h('button', { class: 'btn g-sheet-close', id: 'sheetClose', text: '닫기', onclick: close })
      ]),
      h('p', { class: 'g-mean', text: it.mean })
    ];
    if (it.explain && it.explain.length) { body.push(h('h3', { class: 'g-sub', text: '설명' })); body.push(explainBlock(it)); }
    if (it.forms) { body.push(h('h3', { class: 'g-sub', text: '만드는 법' })); body.push(formsTable(it.forms)); }
    if (it.cautions && it.cautions.length) { body.push(h('h3', { class: 'g-sub', text: '주의' })); body.push(cautionList(it)); }
    var sheet = h('div', { class: 'sheet g-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': it.name + ' 설명' }, body);
    back = h('div', { class: 'sheet-backdrop', id: 'explainSheet', onclick: function (e) { if (e.target === back) close(); } }, [sheet]);
    document.addEventListener('keydown', onKey);
    document.body.appendChild(back);
    setTimeout(function () { var c = document.getElementById('sheetClose'); if (c) c.focus(); }, 30);
  }
  function closeSheet() { var o = document.getElementById('explainSheet'); if (o) o.remove(); }

  // ---------- 문제 ----------
  function viewQuiz() {
    if (!S) { location.hash = ''; return null; }
    var q = S.list[S.i];
    var owner = OWNER[q.id], lsn = LESSON_OF[owner.id];
    var main = h('div', { class: 'quiz-main g-qmain' });
    var progress = h('div', { class: 'progress' }, [h('div', { class: 'bar', style: 'width:' + Math.round(S.i / S.list.length * 100) + '%' })]);
    var top = h('div', { class: 'quiz-top g-qtop' }, [
      iconBtn(CLOSE_SVG, '그만 풀기', function () { S = null; history.length > 1 ? history.back() : (location.hash = ''); }),
      progress,
      h('span', { class: 'g-count', text: (S.i + 1) + ' / ' + S.list.length }),
      h('button', { class: 'btn g-xbtn', id: 'explainBtn', text: '설명', onclick: function () { openSheet(owner); } })
    ]);
    main.appendChild(h('div', { class: 'g-qmeta' }, [
      h('span', { class: 'g-qtype', text: TYPE_LABEL[q.t] || '' }),
      h('span', { class: 'g-qfrom', text: lsn.no + '과 ' + owner.name })
    ]));

    // 문제 글
    if (q.t === 'diff') {
      var two = q.q.split(' / ');
      main.appendChild(h('p', { class: 'g-qtask', text: '두 문장의 차이' }));
      main.appendChild(h('div', { class: 'g-diff' }, two.map(function (s, k) {
        return h('p', { class: 'g-diff-line' }, [h('b', { text: k ? '뒤' : '앞' }), h('span', { class: 'ja', lang: 'ja', text: s })]);
      })));
    } else if (q.t === 'order') {
      main.appendChild(h('p', { class: 'g-qtask', text: '조각을 순서대로 눌러 일본어 문장 만들기' }));
      main.appendChild(h('p', { class: 'g-qtext ko', text: q.q }));
    } else {
      if (q.task) main.appendChild(h('p', { class: 'g-qtask', text: q.task }));
      main.appendChild(h('p', { class: 'g-qtext ' + jaClass(q.q), lang: jaClass(q.q) ? 'ja' : null, text: q.q }));
      if (q.ko) main.appendChild(h('p', { class: 'g-qko', text: q.ko }));
    }

    var foot = h('footer', { class: 'quiz-foot g-foot' });
    var btn = h('button', { class: 'btn primary', id: 'checkBtn', text: '확인' });
    var optBtns = [], lineEl = null, bankEl = null;

    if (q.t === 'order') {
      // 조각: 정답 조각 + 오답 조각을 섞는다. 같은 글자 조각이 있어도 번호(k)로 구분
      if (!S.tokens) {
        S.tokens = shuffle(q.chunks.concat(q.extra || []).map(function (t, k) { return { k: k, t: t }; }));
        S.line = [];
      }
      lineEl = h('div', { class: 'tile-line g-line', id: 'orderLine', 'aria-label': '내가 만든 문장' });
      bankEl = h('div', { class: 'bank g-bank', id: 'orderBank' });
      var drawOrder = function () {
        lineEl.textContent = ''; bankEl.textContent = '';
        S.line.forEach(function (k, pos) {
          var tok = S.tokens.filter(function (x) { return x.k === k; })[0];
          lineEl.appendChild(h('button', { class: 'tile g-chunk', lang: 'ja', 'data-k': k, text: tok.t, disabled: S.done,
            onclick: function () { if (S.done) return; S.line.splice(pos, 1); drawOrder(); } }));
        });
        S.tokens.forEach(function (tok) {
          var used = S.line.indexOf(tok.k) >= 0;
          bankEl.appendChild(h('button', { class: 'tile g-chunk' + (used ? ' used' : ''), lang: 'ja', 'data-k': tok.k, text: tok.t,
            disabled: used || S.done, 'aria-hidden': used ? 'true' : null,
            onclick: function () { if (S.done || S.line.indexOf(tok.k) >= 0) return; S.line.push(tok.k); drawOrder(); } }));
        });
        if (!S.done) btn.disabled = !S.line.length;
      };
      main.appendChild(lineEl);
      main.appendChild(bankEl);
      drawOrder();
    } else {
      var box = h('div', { class: 'g-opts' });
      q.opts.forEach(function (o) {
        var b = h('button', { class: 'g-opt ' + jaClass(o) + (S.picked === o ? ' sel' : ''), lang: jaClass(o) ? 'ja' : null, text: o, onclick: function () {
          if (S.done) return;
          S.picked = o;
          optBtns.forEach(function (x) { x.classList.toggle('sel', x === b); });
          btn.disabled = false;
        } });
        optBtns.push(b); box.appendChild(b);
      });
      main.appendChild(box);
      btn.disabled = S.picked == null;
    }
    var fb = h('div', { class: 'g-fb', id: 'feedback' });
    main.appendChild(fb);

    btn.addEventListener('click', function () {
      if (S.done) { next(); return; }
      var ok, mine;
      if (q.t === 'order') {
        if (!S.line.length) return;
        mine = S.line.map(function (k) { return S.tokens.filter(function (x) { return x.k === k; })[0].t; }).join('');
        ok = mine === q.chunks.join(''); // 조각 번호가 아니라 이어 붙인 글자로 비교 (같은 조각이 둘이어도 맞게)
      } else {
        if (S.picked == null) return;
        mine = S.picked; ok = mine === q.a;
      }
      S.done = true;
      S.results.push({ q: q, ok: ok, mine: mine });
      markWrong(q.id, !ok);
      optBtns.forEach(function (x) {
        x.disabled = true;
        if (x.textContent === q.a) x.classList.add('right');
        else if (x.classList.contains('sel')) x.classList.add('wrong');
      });
      if (lineEl) {
        lineEl.classList.add(ok ? 'right' : 'wrong');
        Array.prototype.forEach.call(document.querySelectorAll('#orderLine .tile, #orderBank .tile'), function (x) { x.disabled = true; });
      }
      foot.classList.add(ok ? 'ok' : 'bad');
      fb.className = 'g-fb ' + (ok ? 'ok' : 'bad');
      fb.appendChild(h('p', { class: 'g-fb-head', text: ok ? '정답' : '오답' }));
      if (!ok || q.t === 'order') fb.appendChild(h('p', { class: 'g-fb-ans' }, [h('b', { text: '정답 ' }), h('span', { class: 'ja', lang: 'ja', text: shownAnswer(q) })]));
      fb.appendChild(h('p', { class: 'g-fb-exp', text: q.exp }));
      btn.textContent = S.i + 1 < S.list.length ? '다음' : '결과 보기';
      btn.className = 'btn ' + (ok ? 'primary' : 'red');
      btn.disabled = false;
      btn.focus();
      setTimeout(function () { fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 30);
    });
    foot.appendChild(btn);

    return h('section', { class: 'view active', id: 'g-quiz' }, [top, main, foot]);
  }
  function next() {
    S.i++; S.picked = null; S.line = []; S.tokens = null; S.done = false;
    if (S.i >= S.list.length) location.replace('#r'); else render();
  }

  // ---------- 결과 ----------
  function viewResult() {
    if (!S) { location.hash = ''; return null; }
    var total = S.results.length, right = S.results.filter(function (r) { return r.ok; }).length;
    var wrongs = S.results.filter(function (r) { return !r.ok; });
    var body = h('div', { class: 'scroll g-scroll' }, [
      h('p', { class: 'g-rtitle', text: S.title }),
      h('p', { class: 'g-score', id: 'score' }, [h('b', { text: String(right) }), ' / ' + total])
    ]);
    if (wrongs.length) {
      body.appendChild(h('h3', { class: 'g-sub', text: '틀린 문제 ' + wrongs.length }));
      wrongs.forEach(function (r) {
        var q = r.q;
        body.appendChild(h('div', { class: 'g-wrong' }, [
          h('p', { class: 'g-wq ' + jaClass(q.q), text: (q.task ? q.task + '  ' : '') + q.q }),
          h('p', { class: 'g-wmine' }, [h('b', { text: '내 답 ' }), h('span', { class: 'ja', text: r.mine })]),
          h('p', { class: 'g-wans' }, [h('b', { text: '정답 ' }), h('span', { class: 'ja', text: shownAnswer(q) })]),
          h('p', { class: 'g-wexp', text: q.exp })
        ]));
      });
    } else {
      body.appendChild(h('p', { class: 'g-allright', text: '모두 맞혔습니다' }));
    }
    var foot = h('footer', { class: 'quiz-foot g-foot' }, [h('div', { class: 'foot-row' }, [
      h('button', { class: 'btn', id: 'toList', text: '목록으로', onclick: function () { var b = S.back; S = null; location.replace(b || '#'); } }),
      wrongs.length ? h('button', { class: 'btn red', id: 'retryWrong', text: '틀린 문제 다시 풀기',
        onclick: function () { var b = S.back; S = { title: '틀린 문제 다시 풀기', list: shuffle(wrongs.map(function (r) { return r.q; })), i: 0, picked: null, line: [], tokens: null, done: false, results: [], back: b }; location.replace('#q'); } }) : null
    ])]);
    return h('section', { class: 'view active', id: 'g-result' }, [topbar('결과'), body, foot]);
  }

  // ---------- 라우팅 ----------
  function render() {
    var hs = location.hash.replace(/^#/, '');
    var v;
    if (hs === 'q') v = viewQuiz();
    else if (hs === 'r') v = viewResult();
    else if (hs.indexOf('i/') === 0) v = viewItem(hs.slice(2));
    else v = viewHome();
    if (!v) return;
    closeSheet();
    app.textContent = '';
    app.appendChild(v);
    var sc = v.querySelector('.scroll, .quiz-main');
    if (sc) sc.scrollTop = 0;
  }
  window.addEventListener('hashchange', render);
  render();
})();
