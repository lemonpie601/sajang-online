// 가위바위보. 안 내면 진다. 결과는 같은 층 모두의 머리 위에 뜬다.
const HAND = ['가위', '바위', '보'], ICON = ['scissors', 'rock', 'paper'];
export function createRps(c) {
  const { h, icon, net, me, hidden } = c; let p = null, tick = 0, live = null; // live: {with, n, until, mine}
  const stop = () => { clearInterval(tick); tick = 0; }, over = () => { stop(); live = null; };
  function ask(e) { c.send({ t: 'rps', to: e.id }); c.toast(`${e.prof.name} 사원에게 가위바위보를 하자고 했어요.`); c.gest(me, 'five', 0.8); }
  function show(m) {
    live = { with: m.with, n: m.n, until: Date.now() + m.ms, mine: null }; const left = h('i', { className: 'plLeft' }), say = h('p', { className: 'plSay', textContent: m.n > 1 ? '비겼어요. 다시 내요!' : '안 내면 진다!' });
    const bs = HAND.map((n, k) => h('button', { type: 'button', className: 'plHand', 'data-h': k, onclick: () => pick(k) }, icon(ICON[k]), h('b', { textContent: n }), h('kbd', { textContent: String(k + 1), 'aria-hidden': 'true' })));
    p?.close(true); p = c.pane({ key: 'rps', title: `${c.nameOf(m.with)} 사원과 가위바위보`, cls: 'plRps', body: [say, h('div', { className: 'plHands' }, ...bs), left], onClose: over }); p.bs = bs; p.say = say;
    c.snd('ui_open'); left.style.animationDuration = `${m.ms}ms`; stop(); tick = setInterval(() => { if (live && Date.now() > live.until && live.mine === null) { say.textContent = '늦었어요.'; for (const b of bs) b.disabled = true; } }, 200);
  }
  function pick(k) { if (!live || live.mine !== null || Date.now() > live.until) return; live.mine = k; c.click(); c.send({ t: 'rpsp', h: k, n: live.n }); p.bs.forEach((b, i) => { b.disabled = true; b.classList.toggle('on', i === k); }); p.say.textContent = `${HAND[k]}! 상대를 기다려요.`; }
  function end(m) {
    const i = m.ids.indexOf(me.id); m.ids.forEach((id, k) => { if (!hidden.has(id)) c.stamp(id, m.h[k] === null ? '안 냄' : HAND[m.h[k]], m.again ? 2 : 4); });
    const w = m.w && !hidden.has(m.w) ? c.who(m.w) : null; if (w?.pos && (w === me || w.f === me.f)) { c.marks.burst(w.pos.x, w.pos.y + 1.5, w.pos.z, '★', 9); if (w.seat || w.s != null) ; else c.gest(w, 'cheer', 1.8); } const at = c.who(m.ids[0])?.pos; if (i >= 0 || at) c.snd(m.w ? 'clap' : 'chat_pop', i >= 0 ? {} : { x: at.x, z: at.z });
    if (i < 0) return; stop(); if (m.again) { if (p) p.say.textContent = `둘 다 ${HAND[m.h[i]]}. 한 번 더!`; return; }
    const o = c.nameOf(m.ids[1 - i]), text = m.w === null ? (m.h[0] === null ? '둘 다 안 냈어요.' : '끝까지 비겼어요.') : m.w === me.id ? `${o} 사원을 이겼어요!` : `${o} 사원에게 졌어요.`; live = null; if (m.w) c.fired(m.w === me.id ? 'win' : 'play'); c.hud.log('가위바위보', text, true);
    if (!p) return c.toast(text); const e = c.people.get(m.ids[1 - i]); p.set(h('p', { className: 'plSay big', textContent: text }), h('p', { className: 'plVs' }, ...m.h.flatMap((v, k) => [h('span', { className: m.w === m.ids[k] ? 'on' : '' }, icon(v === null ? 'close' : ICON[v]), h('b', { textContent: c.nameOf(m.ids[k]) }))])), h('div', { className: 'plBtns' }, h('button', { type: 'button', className: 'main', textContent: '한 판 더', onclick: () => { p.close(true); p = null; if (e) ask(e); } }), h('button', { type: 'button', textContent: '그만', onclick: () => { c.click(); p.close(true); p = null; } })));
  }
  net.on('rps', (m) => {
    if (m.k === 'ask') c.asked(m, '가위바위보 한 판 하재요.', (ok) => c.send({ t: 'rpsa', from: m.from, ok })); else if (m.k === 'no') c.refused(m); else if (m.k === 'go') show(m); else if (m.k === 'end') end(m);
    else if (m.k === 'off') { over(); p?.close(true); p = null; if (!m.me) c.toast(`${c.nameOf(m.id)} 사원이 자리를 떠서 판이 끝났어요.`); }
  });
  return {
    items: [{ id: 'rps', icon: 'scissors', n: '가위바위보', d: '옆 사원과 한 판. 안 내면 져요', near: true, run: ask }], ask,
    key(e) { const m = /^(?:Digit|Numpad)([123])$/.exec(e.code); if (!m || !live || live.mine !== null || !p) return false; pick(+m[1] - 1); return true; },
    reset() { over(); p?.close(true); p = null; },
  };
}
