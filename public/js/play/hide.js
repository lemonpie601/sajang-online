// 숨바꼭질: 사옥 전체에서 한 판. 안 낀 사원에게는 치울 수 있는 진행 줄 하나만 보인다. 잡혔는지는 서버가 정하고, 화면은 가까이 온 사원에게 '잡기' 만 띄운다.
const NEAR = 2, HIGH = 1.2, MARK = '술래', RULES = ['술래는 여섯 명마다 한 명이에요. 40초 동안 숨고, 3분 동안 찾아요.', '술래는 2m 안에 있는 사원을 잡을 수 있어요. 잡힌 사원도 술래가 돼요.', '어느 층에 숨어도 돼요. 술래는 CCTV를 볼 수 없고, 접속 명단은 단서로 써도 돼요.'];
const NO = { often: '숨바꼭질은 2분에 한 번 부를 수 있어요.', late: '지금은 낄 수 없어요. 다음 판에 낄 수 있어요.', full: '자리가 다 찼어요. 다음 판에 낄 수 있어요.', few: '두 명부터 시작할 수 있어요.', far: '조금 더 가까이 가야 해요.' };
const FLOORS = ['RF', '4F', '3F', '2F', '1F', 'B1'], floorName = (f) => ({ RF: '옥상', B1: '지하 1층' }[f] || f.replace('F', '층')), clock = (s) => (s < 60 ? `${s}초` : `${Math.floor(s / 60)}분${s % 60 ? ` ${s % 60}초` : ''}`);
export function createHide(c) {
  const { h, icon, net, me, people } = c;
  let g = null; // 지금 판 {id, in: 내가 꼈나, ph, until, n, then} 끼었으면 {host, who, it: Set, fl}
  let skip = 0, was = null, row = null, x = null, card = null, blind = null, rest = 0, t = 0, st = 0, grabbed = 0, cab = null; // skip: 줄을 치운 판, was: 끊기기 전에 끼어 있던 사람, cab: 엘리베이터 안에서 잡을 수 있는 사원
  const say = (k) => c.send({ t: 'hide', k }), left = () => Math.max(0, Math.ceil((g.until - Date.now()) / 1000)), seeker = () => !!g?.in && g.it.has(me.id), names = (l) => l.map((id) => c.nameOf(id)).join(', '), hiding = () => g.who.filter((id) => !g.it.has(id));

  /* 진행 줄. 안 낀 사원은 오른쪽 끝의 단추로 이 판이 끝날 때까지 치워 둔다 */
  function line(text, o) {
    c.status('hide', text, o); if (text == null) { row = null; return; }
    if (!row?.isConnected) { row = document.querySelector('#plLines').lastElementChild; row.append(x = h('button', { type: 'button', className: 'hideX', 'aria-label': '숨바꼭질 알림 치우기', onclick: () => { c.click(); if (g) skip = g.id; line(null); } }, icon('close'))); } x.hidden = !!g?.in;
  }
  function paint() {
    if (!g) return; const s = left(), n = g.in ? g.who.length : g.n;
    if (!g.in) {
      if (g.id === skip) return; const go = { text: '끼기', run: () => say('in') };
      if (g.ph === 'open') line(`숨바꼭질 모집 ${n}명, ${s}초`, { go }); else if (g.ph === 'hide') line(`숨바꼭질 숨는 중, ${s}초`, { sub: '아직 낄 수 있어요.', go }); else line('숨바꼭질 하는 중', { sub: '다음 판에 낄 수 있어요.' }); return;
    }
    const see = { text: '보기', run: show }, it = seeker(), hid = hiding().length;
    if (g.ph === 'open') line(`숨바꼭질 모집 ${n}명, ${s}초`, { go: g.host === me.id && n > 1 ? { text: '바로 시작', run: () => say('go') } : see });
    else if (g.ph === 'hide') line(it ? `술래예요, ${s}초` : `숨으세요, ${s}초`, { sub: it ? '다른 사원들이 숨고 있어요.' : `술래: ${names([...g.it])}`, go: it ? null : see, hot: true });
    else if (it && cab) line(`찾으세요, ${clock(s)}`, { sub: `${c.nameOf(cab.id)} 사원이 바로 옆에 있어요.${document.querySelector('#hud').classList.contains('touch') ? '' : ' F로도 잡아요.'}`, go: { text: '잡기', run: () => cab && grab(cab.id) }, hot: true });
    else line(`${it ? '찾으세요' : '들키지 마세요'}, ${clock(s)}`, { sub: it && g.fl ? `숨은 사원: ${FLOORS.filter((f) => g.fl[f]).map((f) => `${floorName(f)} ${g.fl[f]}명`).join(', ') || '없음'}` : `숨은 사원 ${hid}명, 술래 ${g.it.size}명`, go: see, hot: it });
    if (card?.live) { card.say.textContent = g.ph === 'open' ? `${n}명 모였어요. ${s}초 뒤에 시작해요.` : g.ph === 'hide' ? `${s}초 뒤에 찾기 시작해요.` : `${clock(s)} 남았어요.`; card.who.textContent = g.ph === 'open' ? names(g.who) : `술래: ${names([...g.it])}`; if (card.go) card.go.hidden = g.ph !== 'open' || g.host !== me.id || n < 2; }
    if (blind && blind.n.textContent !== String(s)) { blind.n.textContent = String(s); if (s <= 5) c.snd('ui_click'); }
  }

  /* 작은 창: 부르기 전, 모으는 중과 하는 중, 결과 */
  const shut = () => { card?.close(true); card = null; }, open = (title, body, more = {}) => { shut(); const p = (card = c.pane({ key: 'hide', title, cls: 'plHide', body, onClose: () => { if (card === p) card = null; } })); return Object.assign(p, more); };
  const rules = () => h('ul', { className: 'hideRules' }, ...RULES.map((r) => h('li', { textContent: r })), me.prof?.rank === 'trainee' && h('li', { textContent: '예비사원은 1층에서 숨어요.' })), btn = (text, run, main) => h('button', { type: 'button', className: main ? 'main' : '', textContent: text, onclick: () => { c.click(); run(); } });
  function setup() { open('숨바꼭질', [h('p', { className: 'plNote', textContent: '접속한 사원 모두에게 알려요. 40초 동안 모으고, 두 명부터 할 수 있어요.' }), rules(), h('div', { className: 'plBtns' }, btn('사원 부르기', () => say('open'), true))]); }
  function show() { const s = h('p', { className: 'plSay' }), w = h('p', { className: 'plNote hideWho' }), go = btn('바로 시작', () => say('go'), true); open('숨바꼭질', [s, w, rules(), h('div', { className: 'plBtns' }, go, btn('빠지기', off))], { live: true, say: s, who: w, go }); paint(); }
  function off() { if (!g?.in) return shut(); say('off'); skip = g.id; g = { id: g.id, ph: g.ph, until: g.until, n: g.who.length - 1, then: 180_000 }; clear(); line(null); c.toast('숨바꼭질에서 빠졌어요.'); }
  function clear() { shut(); unblind(); cab = null; for (const e of [me, ...people.values()]) if (e.stamp === MARK) e.stT = 0; }

  /* 술래가 세는 동안의 화면. 창 하나를 화면 가득 펴서, 1인칭에서도 커서가 나온다 */
  function cover() { if (blind) return; const n = h('p', { className: 'hideN' }), more = [...g.it].filter((id) => id !== me.id); shut(); blind = c.pane({ key: 'hideBlind', title: '술래', cls: 'hideBlind', body: [h('p', { className: 'plSay big', textContent: '술래가 됐어요' }), n, h('p', { className: 'plNote', textContent: more.length ? `모두 숨을 때까지 기다려요. 같이 찾을 술래: ${names(more)}` : '모두 숨을 때까지 기다려요.' }), h('div', { className: 'plBtns' }, btn('빠지기', off))] }); blind.n = n; }
  function unblind() { blind?.close(true); blind = null; }

  function mine(m) {
    const old = g?.in && g.id === m.g ? g : null, had = !!old?.it.has(me.id); g = { id: m.g, in: true, ph: m.ph, until: Date.now() + m.ms, host: m.host, who: m.who, it: new Set(m.it), fl: old?.fl }; const it = seeker(); was = null;
    if (m.ph === 'open') { if (!old) { c.snd('ui_open'); show(); } } else if (m.ph === 'hide') { if (it) { if (!had) c.snd('emote_surprise'); cover(); } else if (old?.ph !== 'hide') { shut(); c.snd('ui_open'); c.toast('어서 숨으세요! 술래가 세고 있어요.'); } }
    else if (old?.ph !== 'seek') { unblind(); shut(); c.snd('pa_chime', { gain: 0.7 }); c.toast(it ? '숨은 사원을 찾으러 가요!' : '술래가 찾기 시작했어요.'); } else if (it && !had) { c.snd('emote_surprise'); c.toast('술래가 빠져서 새 술래로 뽑혔어요.'); }
    st = 9; paint();
  }
  function other(m) { if (g?.in) clear(); g = { id: m.g, ph: m.ph, until: Date.now() + m.ms, n: m.n, then: m.then || 0 }; paint(); }
  function got(m) {
    if (!g?.in) return; g.it.add(m.id); g.until = Date.now() + m.ms; if (m.fl) g.fl = m.fl; const e = c.who(m.id), a = c.nameOf(m.by), b = c.nameOf(m.id); c.hud.log('숨바꼭질', `${a} 사원이 ${b} 사원을 찾았어요.`, true); if (e?.pos && e.f === me.f && !c.hidden.has(m.id)) c.marks.burst(e.pos.x, e.pos.y + 1.4, e.pos.z, '★', 9);
    if (m.id === me.id) { c.snd('emote_surprise'); c.toast(`${a} 사원에게 잡혔어요.${hiding().length ? ' 이제 술래가 되어 찾아요!' : ''}`); } else if (m.by === me.id) { c.snd('clap'); c.toast(`${b} 사원을 찾았어요!`); } else c.snd('chat_pop'); st = 9; paint();
  }
  function end(m) {
    const old = g; g = null; clear(); line(null); if (!old?.in || !m.why) return; if (m.ph === 'open') { c.snd('ui_close'); return c.toast('같이 할 사원이 없어서 접었어요.'); }
    const win = m.win.includes(me.id), text = m.why === 'time' ? (win ? '끝까지 들키지 않았어요!' : `${m.win.length}명이 끝까지 숨었어요.`) : m.why === 'all' ? '숨은 사원을 모두 찾았어요!' : '남은 사원이 모자라서 끝났어요.', again = btn('한 판 더', () => say('open'), true); rest = Date.now() + m.rest;
    open('숨바꼭질 결과', [h('p', { className: 'plSay big', textContent: text }), m.win.length > 0 && h('h2', { textContent: '끝까지 숨은 사원' }), m.win.length > 0 && h('p', { className: 'hideWho', textContent: names(m.win) }), m.got.length > 0 && h('h2', { textContent: '술래가 찾은 사원 수' }), m.got.length > 0 && h('ol', { className: 'hideGot' }, ...m.got.map(([id, n]) => h('li', { className: id === me.id ? 'me' : '' }, h('span', { textContent: c.nameOf(id) }), h('b', { textContent: `${n}명` })))), h('div', { className: 'plBtns' }, again, btn('닫기', shut))].filter(Boolean), { again }); wait();
    c.snd(win || m.why === 'all' ? 'success' : 'clap'); c.hud.log('숨바꼭질', text, true); c.fired(win ? 'win' : 'play');
  }
  // 판이 끝나고 잠깐 쉬는 동안에는 '한 판 더' 를 누를 수 없다
  function wait() { const b = card?.again; if (!b) return; const s = Math.ceil((rest - Date.now()) / 1000); b.disabled = s > 0; b.textContent = s > 0 ? `${s}초 뒤에 한 판 더` : '한 판 더'; if (s <= 0) card.again = null; }

  const close = (id) => { const e = people.get(id); return e && e.f === me.f && Math.abs(e.pos.y - me.pos.y) <= HIGH ? e : null; };
  function grab(id) { if (!seeker() || g.it.has(id) || Date.now() - grabbed < 350) return; grabbed = Date.now(); c.sendNow(); c.send({ t: 'hidec', id }); }

  net.on('hide', (m) => {
    if (m.k === 'me') mine(m); else if (m.k === 'on') other(m); else if (m.k === 'got') got(m); else if (m.k === 'end') end(m); else if (m.k === 'at') { if (g?.in) { g.until = Date.now() + m.ms; if (m.fl) { if (!g.fl) c.toast('이제 층마다 몇 명이 숨어 있는지 보여요.'); g.fl = m.fl; } paint(); } }
    else if (m.k === 'no') { c.snd(m.why === 'far' ? 'ui_click' : 'door_locked', { gain: 0.6 }); c.toast(m.why === 'rest' ? `조금 전에 끝났어요. ${Math.max(1, Math.ceil(m.ms / 1000))}초 뒤에 부를 수 있어요.` : NO[m.why] || NO.late); }
  });
  return {
    // 술래인 동안 CCTV 가 닫혀 있을 시간(초). 술래가 아니면 0. 숨는 동안이면 찾는 3분을 더한다
    get seeking() { return seeker() && g.ph !== 'open' ? left() + (g.ph === 'hide' ? 180 : 0) || 1 : 0; },
    items: [{ id: 'hide', icon: 'seek', n: '숨바꼭질', d: () => (!g ? '사옥 전체에서 숨고 찾기' : g.in ? '지금 하고 있어요' : g.ph === 'seek' ? '하는 중이에요. 다음 판에 낄 수 있어요' : `${g.n}명이 모였어요. 지금 낄 수 있어요`), run() { if (g?.in) show(); else if (!g) setup(); else if (g.ph === 'seek') c.toast(NO.late); else say('in'); } }],
    state(s) { const m = s.hide; if (was === me.id && m?.k !== 'me') c.toast('연결이 끊긴 사이에 숨바꼭질에서 빠졌어요.'); was = null; if (m?.k === 'me') mine(m); else if (m) other(m); },
    reset() { if (g?.in) was = me.id; g = null; clear(); line(null); },
    find(put) { if (g?.ph !== 'seek' || !seeker()) return; for (const id of hiding()) { const e = close(id); if (e) put(e.pos.x, e.pos.z, NEAR, { id: 'hs' + id, label: `${c.nameOf(id)} 사원 잡기`, turn: -1, w: -6, y: 1.25, run: () => grab(id) }); } },
    // 엘리베이터 안에서는 할 수 있는 일이 층 단추뿐이라 진행 줄과 F 로 잡는다
    key(e) { if (e.code !== 'KeyF' || !cab) return false; grab(cab.id); return true; },
    update(dt) {
      if ((t += dt) < 0.25) return; const d = t; t = 0; wait(); if (!g) return; const over = Date.now() - g.until;
      if (!g.in && over > 0) { if (g.ph === 'hide') { g.ph = 'seek'; g.until += g.then; } else if (over > 8000) { g = null; return line(null); } } // 끝났다는 소식을 놓쳐도 줄이 남지 않게
      cab = null; if (g.ph === 'seek' && seeker() && c.inCab?.()) for (const id of hiding()) { const e = close(id); if (e && c.dist(e) <= NEAR) { cab = e; break; } }
      if (g.in && g.ph !== 'open' && (st += d) >= 2) { st = 0; for (const id of g.it) { const e = c.who(id); if (e && e.f === me.f && !c.hidden.has(id) && !(e.stT > 0 && e.stamp !== MARK)) c.stamp(id, MARK, 3); } }
      paint();
    },
  };
}
