// 오목: 옆 사원과 한 판. 판은 서버가 갖고 있고 여기서는 받은 수를 그린다. 창을 닫아도 판은 이어지고 진행 줄에서 다시 연다.
const N = 15, WHY = { quit: ['상대가 기권했어요.', '기권했어요.'], time: ['상대가 시간을 넘겼어요.', '시간을 넘겼어요.'], gone: ['상대가 돌아오지 않았어요.', '자리를 오래 비웠어요.'], five: ['', ''] }, STAR = [3, 7, 11].flatMap((y) => [3, 7, 11].map((x) => y * N + x)).filter((_, i) => i % 2 === 0);
export function createOmok(c) {
  const { h, net, me, hidden } = c, on = new Map(); let p = null, s = null, busyT = 0; // on: 이 층에서 두고 있는 판 {번호: [흑, 백]}, s: 내가 두거나 구경하는 판
  const mine = () => s && !s.see && !s.over, turnOf = (g) => g.ids[g.n % 2], myTurn = () => mine() && turnOf(s) === me.id, foe = (g) => g.ids[g.ids[0] === me.id ? 1 : 0], secs = () => Math.max(0, Math.ceil((s.until - Date.now()) / 1000));
  const name = (g, id) => (id === me.id ? '나' : g.names[g.ids.indexOf(id)]), shut = () => { p?.close(true); p = null; }, drop = () => { s = null; c.status('omok', null); shut(); };
  function ask(e) { if (mine()) return show(); if (!e) return; c.send({ t: 'omk', to: e.id }); c.toast(`${e.prof.name} 사원에게 오목을 한 판 두자고 했어요.`); c.gest(me, 'five', 0.8); }

  /* 창 */
  function take(m, open = true) {
    s = { g: m.g, ids: m.ids, names: m.ids.map((id) => c.nameOf(id)), b: [...m.b].map(Number), n: m.n, last: m.last, until: Date.now() + m.ms, away: m.away || null, see: !!m.see, over: null, line: null, pick: -1, hover: -1, key: false };
    if (open) show(); else line();
  }
  function show() {
    if (!s) return; const cv = h('canvas', { width: 660, height: 660, tabIndex: -1, 'aria-label': '오목판', onpointermove: move, onpointerdown: down, onpointerleave: () => { if (s && s.hover >= 0) { s.hover = -1; draw(); } } }), info = h('div', { className: 'omInfo' }, ...s.ids.map((id, i) => h('span', {}, h('i', { className: i ? 'w' : 'b', 'aria-label': i ? '백' : '흑' }), h('b', { textContent: name(s, id) })))), word = h('b', { 'aria-live': 'polite' }), time = h('i'), say = h('p', { className: 'omSay' }, word, time), foot = h('div', { className: 'plBtns' });
    shut(); p = c.pane({ key: 'omok', title: s.see ? '오목 구경' : `${name(s, foe(s))} 사원과 오목`, cls: 'plOmok wide', body: [cv, h('div', { className: 'omSide' }, info, say, foot)], onClose: closed }); Object.assign(p, { cv, info, say, word, time, foot }); c.status('omok', null); c.snd('ui_open'); keys(); tell(); draw();
  }
  function closed() { p = null; if (!s) return; if (s.see) { c.send({ t: 'omkp', k: 'unsee' }); s = null; } else if (s.over) { c.send({ t: 'omkp', k: 'bye' }); s = null; } else line(); }
  const b = (textContent, run, cls = '', disabled = false) => h('button', { type: 'button', className: cls, textContent, disabled, onclick: () => { c.click(); run(); } });
  function keys() {
    if (!p) return; let l; if (s.see) l = [b('그만 보기', () => p.close())]; else if (s.over) l = [b(s.asked ? '기다리는 중' : '한 판 더', () => { s.asked = true; c.send({ t: 'omkp', k: 'more' }); keys(); tell(); }, 'main', s.asked || s.bye), b('그만', () => p.close())];
    else l = [b('두기', () => put(s.pick), 'main omPut', !myTurn() || s.pick < 0), s.sure ? b('정말 기권', () => c.send({ t: 'omkp', k: 'quit' })) : b('기권', () => { s.sure = true; keys(); const g = s; setTimeout(() => { if (s === g) { g.sure = false; keys(); } }, 3000); })]; p.foot.replaceChildren(...l);
  }
  function tell() {
    if (!s) return; if (!p) return line(); const t = turnOf(s); [...p.info.children].forEach((e, i) => e.classList.toggle('on', !s.over && s.ids[i] === t)); let text, sec = ''; if (s.over) text = s.bye ? `${s.over} 상대는 일어났어요.` : s.want ? `${s.over} 상대가 한 판 더 하재요.` : s.over; else if (s.away) text = `${name(s, s.away)} 사원의 연결이 끊겨서 기다려요.`; else { text = `${t === me.id ? '내' : name(s, t)} 차례`; sec = `${secs()}초`; }
    if (p.word.textContent !== text) p.word.textContent = text; if (p.time.textContent !== sec) p.time.textContent = sec; p.say.classList.toggle('hot', !s.over && !s.away && t === me.id && secs() <= 10); p.say.classList.toggle('big', !!s.over);
  }
  function line() { if (!mine() || p) return; const my = myTurn(); c.status('omok', `${name(s, foe(s))} 사원과 오목`, { sub: s.away ? '상대를 기다리는 중' : `${my ? '내' : '상대'} 차례  ${secs()}초`, go: { text: '열기', run: show }, hot: my }); }

  /* 판. 마우스는 누르면 바로 두고, 손가락은 자리를 고른 뒤 '두기' 를 누른다 */
  const at = (e) => { const r = p.cv.getBoundingClientRect(), k = (v, a, w) => Math.floor((v - a) / w * N), x = k(e.clientX, r.left, r.width), y = k(e.clientY, r.top, r.height); return x >= 0 && y >= 0 && x < N && y < N ? y * N + x : -1; }, free = (i) => i >= 0 && !s.b[i];
  function move(e) { if (!mine() || !p) return; const i = at(e); if (e.pointerType === 'mouse') { const v = myTurn() && free(i) ? i : -1; if (v !== s.hover) { s.hover = v; draw(); } } else if (e.buttons && free(i) && i !== s.pick) choose(i); }
  function down(e) { if (!mine() || !p || e.button) return; const i = at(e); e.preventDefault(); if (e.pointerType === 'mouse') { if (myTurn() && free(i)) put(i); } else { p.cv.setPointerCapture?.(e.pointerId); if (free(i)) choose(i); } }
  function choose(i) { s.pick = i; s.hover = -1; p.el.classList.add('pick'); keys(); draw(); }
  function put(i) { if (!myTurn() || !free(i) || Date.now() - busyT < 250) return; busyT = Date.now(); c.send({ t: 'omkp', k: 'put', at: i, n: s.n }); }
  function draw() {
    if (!p || !s) return; const cv = p.cv, W = Math.round((cv.clientWidth || 330) * Math.min(3, devicePixelRatio || 1)); if (cv.width !== W) { cv.width = W; cv.height = W; } const g = cv.getContext('2d'), u = W / N, X = (i) => (i % N + 0.5) * u, Y = (i) => (Math.floor(i / N) + 0.5) * u;
    g.fillStyle = '#d3d0c8'; g.fillRect(0, 0, W, W); g.strokeStyle = '#77746c'; g.lineWidth = Math.max(1, Math.round(W / 660)); g.beginPath(); for (let i = 0; i < N; i++) { const v = Math.round((i + 0.5) * u) + (g.lineWidth % 2 ? 0.5 : 0); g.moveTo(u / 2, v); g.lineTo(W - u / 2, v); g.moveTo(v, u / 2); g.lineTo(v, W - u / 2); } g.stroke(); g.fillStyle = '#55534d'; const dot = (i, r) => { g.beginPath(); g.arc(X(i), Y(i), r, 0, 7); }; for (const i of STAR) { dot(i, u * 0.09); g.fill(); }
    const stone = (i, k, a = 1) => { g.globalAlpha = a; g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.arc(X(i), Y(i) + u * 0.05, u * 0.44, 0, 7); g.fill(); g.fillStyle = k === 1 ? '#141417' : '#fff'; dot(i, u * 0.43); g.fill(); g.lineWidth = Math.max(1, u * 0.03); g.strokeStyle = k === 1 ? '#000' : '#8d8f97'; g.stroke(); g.globalAlpha = 1; }, my = s.ids.indexOf(me.id) + 1;
    s.b.forEach((k, i) => { if (k) stone(i, k); }); const ring = (i, r, w, col) => { g.strokeStyle = col; g.lineWidth = u * w; dot(i, u * r); g.stroke(); };
    if (s.line) for (const i of s.line) ring(i, 0.42, 0.12, '#f2b632'); else if (s.last >= 0) { g.fillStyle = '#f2b632'; dot(s.last, u * 0.14); g.fill(); g.lineWidth = Math.max(1, u * 0.04); g.strokeStyle = '#5a4207'; g.stroke(); }
    if (mine() && free(s.hover)) stone(s.hover, my, 0.45); if (mine() && free(s.pick)) { const x = X(s.pick), y = Y(s.pick); g.strokeStyle = '#8a5f00'; g.lineWidth = u * 0.07; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.moveTo(x, 0); g.lineTo(x, W); g.stroke(); stone(s.pick, my, 0.8); ring(s.pick, 0.72, 0.13, '#f2b632'); }
  }

  /* 서버에서 온 것 */
  function placed(m) { s.b[m.at] = s.n % 2 + 1; s.n = m.n; s.last = m.at; s.until = Date.now() + m.ms; if (s.b[s.pick]) s.pick = -1; s.hover = -1; c.snd(p ? 'clink' : 'chat_pop', { gain: 0.6 }); keys(); draw(); tell(); }
  function ended(m) {
    on.delete(m.g); for (const id of m.ids) if (!hidden.has(id)) c.stamp(id, m.w === null ? '비겼다' : id === m.w ? '이겼다' : '졌다', 5); const w = m.w && !hidden.has(m.w) ? c.who(m.w) : null; if (w?.pos && w.f === me.f) { c.marks.burst(w.pos.x, w.pos.y + 1.5, w.pos.z, '★', 9); if (!w.seat && w.s == null) c.gest(w, 'cheer', 1.8); }
    if (s?.g !== m.g) return; const win = m.w === me.id, [a, z] = WHY[m.why] || WHY.five; s.over = m.w === null ? '판이 가득 차서 비겼어요.' : s.see ? `${name(s, m.w)} 사원이 이겼어요.` : `${win ? '이겼어요!' : '졌어요.'}${(win ? a : z) && ' ' + (win ? a : z)}`; s.line = m.line || null; s.away = null; s.pick = s.hover = -1; if (m.w) c.snd(win || s.see ? 'clap' : 'emote_sad');
    const rec = s.see ? `${s.names[0]} 사원과 ${s.names[1]} 사원의 오목: ${s.over}` : `${name(s, foe(s))} 사원과 둔 오목: ${s.over}`; c.hud.log('오목', rec, true); if (!s.see) c.fired(win ? 'win' : 'play'); c.status('omok', null); if (!p) { if (s.see) { s = null; return; } show(); return; } keys(); tell(); draw();
  }
  const lost = { far: '너무 멀어져서 구경을 마쳤어요.', late: '이미 끝난 판이에요.', full: '구경하는 사원이 많아서 더 볼 수 없어요.' }, tidy = () => { if (floor !== me.f) { floor = me.f; on.clear(); } }, list = (l) => { on.clear(); for (const [g, ...ids] of l) on.set(g, ids); };
  let floor = me.f; // 층을 옮기면 앞 층의 판은 잊는다. 새 층에 판이 있을 때만 서버가 알려 준다
  net.on('omk', (m) => {
    tidy();
    if (m.k === 'ask') return c.asked(m, '오목 한 판 두재요.', (ok) => c.send({ t: 'omka', from: m.from, ok })); if (m.k === 'no') { if (s?.over) { s.asked = false; keys(); } return c.refused(m); } if (m.k === 'on') return on.set(m.g, m.ids); if (m.k === 'list') return list(m.l); if (m.k === 'end') return ended(m);
    if (m.k === 'go') { take(m); if (!m.see) c.toast(m.ids[0] === me.id ? '흑이에요. 먼저 두세요.' : '백이에요. 상대가 먼저 둬요.'); return; } if (m.k === 'nosee') { if (m.g && s?.g !== m.g) return; if (s?.see) drop(); return c.toast(lost[m.why] || lost.late); } if (s?.g !== m.g) return;
    if (m.k === 'put') placed(m); else if (m.k === 'more') { s.want = true; tell(); c.snd('chat_pop'); } else if (m.k === 'bye') { s.bye = true; keys(); tell(); } else if (m.k === 'away') { s.away = m.id; tell(); } else if (m.k === 'back') { s.away = null; s.until = Date.now() + m.ms; tell(); }
  });
  let t = 0, was = true; return {
    items: [{ id: 'omok', icon: 'omok', n: '오목', d: () => (mine() ? '두던 판을 다시 열어요' : '옆 사원과 한 판. 다섯 개를 먼저 이으면 이겨요'), get near() { return !mine(); }, run: ask }], ask,
    state(m) { if (!m.omok) return; list(m.omok.l); if (m.omok.my) take(m.omok.my, was); was = true; },
    // 8m 안에서 두고 있는 판. 손이 닿는 거리에만 뜨는 자리라서, 그 사원 쪽으로 한 걸음 앞에 띄운다
    find(put) { if (s || !on.size) return; for (const e of c.here(8)) for (const [g, ids] of on) { if (!ids.includes(e.id) || ids.some((id) => hidden.has(id))) continue; const k = Math.min(1, 1.3 / Math.max(0.01, c.dist(e))), { x, z } = me.pos; put(x + (e.pos.x - x) * k, z + (e.pos.z - z) * k, 1.5, { over: 2, turn: 0.2, id: 'omk' + g, label: `${c.nameOf(ids[0])} 사원과 ${c.nameOf(ids[1])} 사원의 오목 구경하기`, y: 1.35, w: 0.08, run: () => c.send({ t: 'omkp', k: 'see', id: e.id }) }); return; } },
    update(dt) { tidy(); if (!s || (t += dt) < 0.25) return; t = 0; if (s.see && !s.over && !c.here(12).some((e) => s.ids.includes(e.id))) { s.far = (s.far || 0) + 1; if (s.far > 8 && !s.away) { c.send({ t: 'omkp', k: 'unsee' }); drop(); return c.toast(lost.far); } } else s.far = 0; tell(); if (p && p.cv.clientWidth !== p.w) { p.w = p.cv.clientWidth; draw(); } },
    key(e) {
      if (!p || !myTurn()) return false; const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -N, ArrowDown: N }[e.code]; if (!d) { if (!/^(Enter|NumpadEnter)$/.test(e.code) || s.pick < 0 || !s.key) return false; put(s.pick); return true; }
      s.key = true; let i = s.pick >= 0 ? s.pick : s.last >= 0 ? s.last : 97; for (let k = 0; k < N; k++) { const n = i + d; if (n < 0 || n >= N * N || (Math.abs(d) === 1 && Math.floor(n / N) !== Math.floor(i / N))) break; i = n; if (!s.b[i]) break; } if (free(i)) choose(i); return true;
    },
    reset() { if (mine()) was = !!p; on.clear(); drop(); },
  };
}
