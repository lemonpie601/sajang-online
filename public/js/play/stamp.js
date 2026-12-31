// 도장 찍기: 40초 동안 나오는 결재 서류에 승인이나 반려를 찍는다. 서류와 셈은 stampdeck.js 를 서버와 같이 쓴다.
import { store } from '../net.js';
import { TIME, LEAD, HOLD, MAX, RULES, rulesOf, begin, press, dayOf } from './stampdeck.js';

// 서명 다섯 가지. 0 은 빈칸
const SIGNS = ['', 'M4 15c6-14 9-11 6-2s2 8 6-1 6-6 4 1 5 5 9-2 7-1 13-2', 'M4 12c8-9 14-9 10 0s-10 7-2 1 14-9 15-3-3 8 3 5 8-7 15-6', 'M5 8c5 12 7 10 9 1s5-6 5 2 4 6 8-2 6-4 5 2 5 4 12-3', 'M4 14c10-12 12-12 11-3s4 4 7-1 6-5 6 1-2 9 3 3 6-6 13-5', 'M6 6c-4 12 4 12 8 4s8-6 6 1 6 5 9-2 5-3 4 2 5 3 11-1'];
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstChild; };
export function createStamp(c) {
  const { h, net, me, hidden } = c, still = matchMedia('(prefers-reduced-motion: reduce)'); let p = null, g = null, tick = 0, asked = 0, late = 0; // g: 하는 중인 판
  const now = () => performance.now() - g.t0, stop = () => { clearInterval(tick); tick = 0; }, over = () => { stop(); clearTimeout(late); g = null; }, quit = () => { if (g && !g.done && !net.solo) c.send({ t: 'stp', k: 'off' }); over(); p = null; };
  const open = (body, cls = '') => { if (p) p.set(...body); else p = c.pane({ key: 'stamp', title: '도장 찍기', cls: 'plStamp', body, onClose: quit }); p.el.classList.toggle('on', cls === 'on'); };
  const btns = (...l) => h('div', { className: 'plBtns' }, ...l.map(([t, run, main]) => h('button', { type: 'button', className: main ? 'main' : '', textContent: t, onclick: () => { c.click(); run(); } })));

  /* 순위 */
  function board(m) {
    if (net.solo) return [h('p', { className: 'plNote', textContent: `이 브라우저의 최고 점수 ${store.get().stampBest || 0}점` })]; if (!m) return [h('p', { className: 'plNote', textContent: '오늘의 순위를 불러오는 중이에요.' })];
    const l = m.top.filter(([id]) => !hidden.has(id)); return [h('h2', {}, '오늘의 순위', h('small', { textContent: m.me ? `내 최고 ${m.me}점` : '' })), l.length ? h('ol', { className: 'stTop10' }, ...l.map(([id, n, s], i) => h('li', { className: id === me.id ? 'me' : '' }, h('i', { textContent: String(i + 1) }), h('span', { textContent: n }), h('b', { textContent: `${s}점` })))) : h('p', { className: 'plNote', textContent: '아직 아무도 찍지 않았어요. 첫 도장을 찍어 보세요.' })];
  }
  function intro() {
    if (g && !g.done) return; over(); const list = h('div', { className: 'stBoard' }, ...board()); open([h('p', { className: 'plNote', textContent: '규칙에 걸리는 서류는 반려, 나머지는 승인. 40초 동안 15초마다 규칙이 하나씩 늘어요. 다섯 번 이어 맞히면 1점을 더 받아요.' }), btns(['시작', go, 1]), list]); p.list = list; if (!net.solo) c.send({ t: 'stp', k: 'top' });
  }
  function go() { if (net.solo) return start(Math.floor(Math.random() * 2 ** 32), dayOf(Date.now())); if (!net.live) return c.toast('연결된 다음에 할 수 있어요.'); if (Date.now() - asked < 1500) return; asked = Date.now(); c.send({ t: 'stp', k: 'go' }); }

  /* 한 판 */
  function start(seed, day) {
    over(); g = { ...begin(seed, day), t0: performance.now() + LEAD, log: [], rules: rulesOf(seed), shown: 0, hold: 0 };
    const cell = (n) => { const b = h('b', { textContent: '0' }); return [b, h('span', {}, h('small', { textContent: n }), b)]; }, [time, t] = cell('남은 시간'), [score, s] = cell('점수'), [streak, k] = cell('연속'); g.ui = { time, score, streak, rules: h('p', { className: 'stRules' }), desk: h('div', { className: 'stDesk' }), say: h('p', { className: 'stSay', 'aria-live': 'polite' }) }; time.textContent = '40';
    const key = (n, ok, d) => h('button', { type: 'button', className: ok ? 'stYes' : 'stNo', disabled: true, onpointerdown: (e) => { if (e.button) return; e.preventDefault(); hit(ok); }, onclick: (e) => { if (!e.detail) hit(ok); } }, h('kbd', { textContent: d, 'aria-hidden': 'true' }), n); g.ui.keys = [key('승인', true, '←'), key('반려', false, '→')];
    open([h('div', { className: 'stBar' }, t, s, k), g.ui.rules, g.ui.desk, g.ui.say, h('div', { className: 'stKeys' }, ...g.ui.keys)], 'on'); rules(); g.ui.desk.append(h('p', { className: 'stLead', textContent: '3' })); c.snd('ui_open'); tick = setInterval(step, 50); step();
  }
  function rules() { const l = g.rules.slice(0, g.level); g.ui.rules.replaceChildren(h('b', { textContent: '이러면 반려' }), ...l.map((r, i) => h('span', { className: i === l.length - 1 && i ? 'new' : '', textContent: RULES[r].rule(g.day) }))); g.shown = g.level; }
  function sheet() {
    const d = g.card, f = (n, v) => h('div', {}, h('dt', { textContent: n }), h('dd', {}, v)), sign = d.sign ? el(`<svg viewBox="0 0 48 20" role="img" aria-label="서명 있음"><path d="${SIGNS[d.sign]}"/></svg>`) : h('i', { 'aria-label': '비어 있음' });
    g.sheet = h('article', { className: 'stDoc' }, h('h3', { textContent: d.title }), h('dl', {}, f('부서', d.dept), f('날짜', d.date), f('수량', `${d.n}개`), f('서명', sign))); g.ui.desk.prepend(g.sheet); if (g.shown !== g.level) { rules(); c.snd('chat_pop'); }
  }
  function step() {
    if (!g || g.done) return; const t = now(); if (t < 0) { const n = String(Math.ceil(-t / 1000)), e = g.ui.desk.firstChild; if (e.textContent !== n) e.textContent = n; return; }
    if (!g.live) { g.live = true; g.ui.desk.replaceChildren(); for (const b of g.ui.keys) b.disabled = false; sheet(); } if (g.hold && t >= g.at) { g.hold = 0; clear(); g.ui.say.textContent = ''; sheet(); }
    const n = String(Math.max(0, Math.ceil((TIME - t) / 1000))); if (g.ui.time.textContent !== n) { g.ui.time.textContent = n; g.ui.time.parentNode.classList.toggle('hot', +n <= 5); } if (t >= TIME) finish();
  }
  function clear() { const d = g.sheet; if (!d) return; g.sheet = null; if (still.matches) return d.remove(); d.classList.add('gone'); setTimeout(() => d.remove(), 260); }
  function hit(ok) {
    if (!g?.live || g.done || g.hold) return; const ms = Math.round(now()), r = press(g, ms, ok); if (!r) return; g.log.push(ms * 2 + (ok ? 1 : 0)); c.snd('stamp', { gain: 0.7 }); g.sheet.append(h('strong', { className: ok ? 'yes' : 'no', textContent: ok ? '승인' : '반려' }));
    g.ui.score.textContent = String(g.score); g.ui.streak.textContent = String(g.streak); if (r.bonus) { g.ui.say.textContent = `${g.streak}번 연속! 1점 더`; g.ui.say.className = 'stSay good'; } else if (r.ok) g.ui.say.textContent = '';
    if (!r.ok) { g.hold = HOLD; g.sheet.classList.add('bad'); g.ui.say.textContent = `틀렸어요. ${r.why}.`; g.ui.say.className = 'stSay'; c.snd('error'); return; } if (g.i >= MAX) return; clear(); sheet();
  }
  function finish() {
    stop(); g.done = true; for (const b of g.ui.keys) b.disabled = true; c.snd('clap', { gain: 0.6 }); if (net.solo) { const was = store.get().stampBest || 0, up = g.score > was; if (up) store.set({ stampBest: g.score }); return result({ n: g.score, up }); }
    g.ui.say.className = 'stSay good'; g.ui.say.textContent = '시간이 다 됐어요. 점수를 세는 중이에요.'; c.send({ t: 'stp', k: 'end', l: g.log }); late = setTimeout(() => { if (g?.done) result({ n: g.score, lost: true }); }, 6000);
  }
  function result(m) {
    const { right, i, best } = g, n = m.n ?? g.score; over(); open([h('p', { className: 'plSay big', textContent: `${n}점` }), h('p', { className: 'stSum', textContent: m.n === null ? '기록을 확인하지 못해서 순위에는 올리지 않았어요.' : m.lost ? '서버가 대답하지 않아 순위에는 올리지 못했어요.' : `${i}장 가운데 ${right}장을 맞혔고, 가장 길게는 ${best}번 이어졌어요.${m.up ? (net.solo ? ' 최고 점수예요!' : ' 오늘의 내 최고 점수예요!') : ''}` }), btns(['한 판 더', go, 1], ['그만', () => p?.close()]), ...(m.lost ? [] : [h('div', { className: 'stBoard' }, ...board(m))])]);
    if (m.up) { c.snd('success'); c.hud.log('도장 찍기', `${n}점. ${net.solo ? '최고 점수를' : '오늘의 내 최고 점수를'} 새로 썼어요.`, true); } c.fired('play');
  }
  net.on('stp', (m) => { if (m.k === 'top') { if (p?.list && !g) p.list.replaceChildren(...board(m)); } else if (m.k === 'go') { if (p) start(m.s, m.d); else c.send({ t: 'stp', k: 'off' }); } else if (m.k === 'end') { if (g?.done) result(m); } else if (m.k === 'no') c.toast('조금 쉬었다가 다시 해 주세요.'); });
  const keyOf = (e) => (/^(ArrowLeft|Digit1|Numpad1)$/.test(e.code) ? 1 : /^(ArrowRight|Digit2|Numpad2)$/.test(e.code) ? 0 : -1);
  addEventListener('keydown', (e) => { if (e.repeat && g && !g.done && keyOf(e) >= 0) { e.stopImmediatePropagation(); e.preventDefault(); } }, true); // 누르고 있어도 걷지 않게
  return {
    items: [{ id: 'stamp', icon: 'stampgame', n: '도장 찍기', d: '40초 동안 서류에 승인이나 반려', alone: true, solo: true, run: () => intro() }],
    key(e) { const k = keyOf(e); if (!g || g.done || k < 0) return false; hit(k === 1); return true; },
    reset() { const on = g; over(); p?.close(true); p = null; if (on && !on.done) c.toast('연결이 끊겨서 도장 찍기를 멈췄어요.'); },
  };
}
