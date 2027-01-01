// 반려 찾기: 책상에 쌓인 서류 더미에서 반려된 서류를 피해 나머지를 모두 펼치는 놀이(지뢰 찾기). 펼친 서류의 숫자는 둘레 여덟 칸에 있는 반려 서류의 수
// 판은 창을 닫아도 남는다(kept). 기록은 이 브라우저의 사원증(store.pcMines)에만: { size 고른 크기, best, last { s, m, l 밀리초 } }
// 14x10 판은 세로로 긴 창에서 눕힌다. 칸의 차례는 그대로 두고 CSS 가 아래로 먼저 채운다(grid-auto-flow:column)
import { h } from '../ui.js';
import { icon } from '../icons.js';
import { store } from '../net.js';

export const SIZES = { s: ['작게', 8, 8, 8], m: ['보통', 10, 10, 14], l: ['크게', 14, 10, 24] };
const HOLD = 360, still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
export const clock = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/* ── 규칙 ── */
export function near(i, w, t) { const x = i % w, y = (i - x) / w, out = []; for (let b = Math.max(0, y - 1); b <= Math.min(t - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) if (b * w + a !== i) out.push(b * w + a); return out; }
export function deal(size) { const [, w, t, n] = SIZES[size]; return { card: store.card, size, w, t, n, bad: null, num: null, open: new Uint8Array(w * t), flag: new Uint8Array(w * t), ms: 0, state: 'new', hit: -1, record: false }; } // state: new, on, won, lost
// 처음 누른 칸과 그 둘레에는 반려 서류를 넣지 않는다. 그래서 첫 서류는 늘 넓게 펼쳐진다
export function hide(g, first, rand = Math.random) {
  const safe = new Set([first, ...near(first, g.w, g.t)]), pool = []; for (let i = 0; i < g.w * g.t; i++) if (!safe.has(i)) pool.push(i); g.bad = new Uint8Array(g.w * g.t); g.num = new Uint8Array(g.w * g.t);
  for (let k = 0; k < g.n; k++) { const j = k + Math.floor(rand() * (pool.length - k)); [pool[k], pool[j]] = [pool[j], pool[k]]; g.bad[pool[k]] = 1; for (const a of near(pool[k], g.w, g.t)) g.num[a]++; }
}
// 서류를 펼친다. 돌려주는 값은 새로 펼쳐진 칸과 시작한 칸에서의 걸음 수 [[칸, 걸음]]
export function unfold(g, from, rand) {
  if (g.state === 'won' || g.state === 'lost') return []; let line = from.filter((i) => !g.open[i] && !g.flag[i]); if (!line.length) return []; if (!g.bad) hide(g, line[0], rand); g.state = 'on';
  const hit = line.find((i) => g.bad[i]); if (hit !== undefined) { g.hit = hit; g.state = 'lost'; return []; } const out = [];
  for (let step = 0; line.length; step++) { const next = []; for (const i of line) { if (g.open[i]) continue; g.open[i] = 1; out.push([i, step]); if (!g.num[i]) for (const a of near(i, g.w, g.t)) if (!g.open[a] && !g.flag[a]) next.push(a); } line = next; }
  if (g.open.reduce((a, b) => a + b, 0) === g.w * g.t - g.n) g.state = 'won'; return out;
}
// 숫자를 누르면: 도장을 숫자만큼 찍었을 때 나머지 둘레
export function around(g, i) { const l = near(i, g.w, g.t); return g.open[i] && g.num[i] && l.filter((a) => g.flag[a]).length === g.num[i] ? l.filter((a) => !g.open[a] && !g.flag[a]) : []; }

let kept = null, mode = 'open';
export default function mines({ sfx }) {
  const card = store.card, saved = () => { const s = store.get(card).pcMines; return { size: SIZES[s?.size] ? s.size : 's', best: { ...s?.best }, last: { ...s?.last } }; }, write = (o) => store.set({ pcMines: { ...saved(), ...o } }, card);
  let g = kept?.card === card ? kept : (kept = deal(saved().size)), cells = [], at = 0, since = 0, timer = 0, late = 0, hold = null, skip = false, lean = [];
  const over = () => g.state === 'won' || g.state === 'lost', spent = () => g.ms + (since ? performance.now() - since : 0), tick = () => { time.textContent = clock(spent()); };
  const run = () => { if (!timer) { since = performance.now(); timer = setInterval(tick, 1000); } }, halt = () => { g.ms = spent(); since = 0; clearInterval(timer); timer = 0; };

  const left = h('b'), time = h('b'), best = h('b'), say = h('p', { role: 'status' }), grid = h('div', { className: 'pmMineGrid', role: 'group', 'aria-label': '서류 더미. 화살표로 옮기고 엔터로 펼치고 F로 도장을 찍어요' }), seal = h('div', { className: 'pmMineSeal', hidden: true, 'aria-hidden': 'true' }, h('span', { textContent: '승인' }));
  const sizes = Object.entries(SIZES).map(([k, [name, w, t, n]]) => h('button', { type: 'button', textContent: name, title: `${w}x${t}, 반려 ${n}장`, onclick: () => { sfx('ui_click'); start(k); } }));
  const modes = [['open', 'task', '서류 펼치기', '누르면 서류를 펼쳐요'], ['stamp', 'stampgame', '반려 도장', '누르면 도장을 찍어요. 길게 누르거나 오른쪽 단추로도 찍을 수 있어요']].map(([k, ic, name, title]) => h('button', { type: 'button', title, onclick: () => { mode = k; sfx('ui_click'); arm(); } }, icon(ic), h('span', { textContent: name })));
  const again = h('button', { type: 'button', className: 'main', onclick: () => { start(g.size); cells[at].focus({ preventScroll: true }); } }, icon('flip'), '다시 하기'), foot = h('div', { className: 'pmMineFoot' }, ...modes, h('p', { className: 'pmMineBest' }, h('span', { textContent: '최고 기록' }), best)), tail = h('div', { className: 'pmMineFoot end', hidden: true }, say, again);
  const field = h('div', { className: 'pmMineField', onpointerdown: down, onpointermove: (e) => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) letGo(); }, onpointerup: letGo, onpointercancel: letGo, onpointerleave: letGo, onclick: (e) => { const i = cellAt(e); if (skip && e.detail) { skip = false; return; } if (i >= 0) act(i); }, oncontextmenu: (e) => e.preventDefault(), onkeydown: key, onanimationend: (e) => e.target.classList.remove('turn', 'pop', 'go') }, grid, seal);
  const el = h('div', { className: 'pmMine' }, h('div', { className: 'pmMineHead' }, h('div', { className: 'pmMineSizes', role: 'group', 'aria-label': '더미 크기' }, ...sizes), h('p', { title: '아직 도장을 찍지 않은 반려 서류' }, icon('reject'), h('span', { textContent: '남은 반려' }), left), h('p', { title: '걸린 시간' }, h('span', { textContent: '시간' }), time), h('button', { type: 'button', className: 'pmMineNew', title: '새로 쌓기', 'aria-label': '새로 쌓기', onclick: () => { sfx('paper'); start(g.size); } }, icon('flip'))), field, foot, tail);

  const arm = () => modes.forEach((b, i) => b.setAttribute('aria-pressed', String((i ? 'stamp' : 'open') === mode)));
  const cellAt = (e) => cells.indexOf(e.target.closest?.('.pmMineC'));
  const mark = (text) => h('i', { className: 'pop', textContent: text });
  // 칸 하나를 지금 모습대로. wait(밀리초)를 주면 그만큼 기다렸다가 뒤집힌다
  function draw(i, wait = -1) {
    const c = cells[i], n = g.num?.[i], lost = g.state === 'lost', bad = g.bad?.[i], shown = lost && bad && !g.flag[i]; let k = 'pmMineC', text = '닫힌 서류';
    if (g.open[i]) { k += n ? ` open n${n}` : ' open'; text = n ? `둘레에 반려 ${n}장` : '빈 서류'; c.textContent = n || ''; } else if (shown) { k += i === g.hit ? ' open bad hit' : ' open bad'; text = '반려 서류'; c.replaceChildren(mark('반려')); } else if (g.flag[i]) { const wrong = lost && !bad; k += wrong ? ' flag wrong' : ' flag'; text = wrong ? '잘못 찍은 도장' : '반려 도장을 찍은 서류'; if (!c.querySelector('i')) c.replaceChildren(mark('반려')); } else c.textContent = '';
    c.className = wait >= 0 ? `${k} turn` : k; if (wait >= 0) c.style.setProperty('--d', `${wait}ms`); c.setAttribute('aria-label', `${Math.floor(i / g.w) + 1}행 ${(i % g.w) + 1}열, ${text}`);
  }
  const tally = () => { left.textContent = String(g.n - g.flag.reduce((a, b) => a + b, 0)); };
  function roam(i) { cells[at].tabIndex = -1; at = i; cells[i].tabIndex = 0; }
  function build() {
    clearTimeout(late); letGo(); cells = Array.from({ length: g.w * g.t }, () => h('button', { type: 'button', tabIndex: -1 })); at = Math.min(at, cells.length - 1); grid.style.setProperty('--w', g.w); grid.style.setProperty('--h', g.t); cells.forEach((_, i) => draw(i)); roam(at); grid.replaceChildren(...cells);
    sizes.forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(SIZES)[i] === g.size))); const b = saved().best[g.size]; best.textContent = b ? clock(b) : '없음'; tally(); tick(); result();
  }
  function start(size) { halt(); g = kept = deal(size); write({ size }); build(); }
  function result() {
    const o = over(); foot.hidden = o; tail.hidden = !o; seal.hidden = g.state !== 'won'; grid.classList.toggle('over', o);
    say.replaceChildren(...(!o ? [] : g.state === 'won' ? [h('b', { textContent: g.record ? '새 기록이에요' : '모두 승인했어요' }), h('span', { textContent: `${clock(g.ms)} 걸렸어요` })] : [h('b', { textContent: '반려된 서류였어요' }), h('span', { textContent: '도장부터 찍고 피해 가요' })]));
  }
  function finish() {
    halt(); const far = (i) => Math.hypot((i % g.w) - (g.hit % g.w), Math.floor(i / g.w) - Math.floor(g.hit / g.w)), rest = [...cells.keys()].filter((i) => g.bad[i] && !g.flag[i]);
    if (g.state === 'lost') { rest.sort((a, b) => far(a) - far(b)).forEach((i, k) => draw(i, k * 45)); cells.forEach((_, i) => { if (g.flag[i] && !g.bad[i]) draw(i); }); sfx('error'); }
    else {
      for (const i of rest) { g.flag[i] = 1; draw(i); } tally(); const s = saved(), was = s.best[g.size]; g.record = !was || g.ms < was; write({ last: { ...s.last, [g.size]: Math.round(g.ms) }, best: g.record ? { ...s.best, [g.size]: Math.round(g.ms) } : s.best }); best.textContent = clock(g.record ? g.ms : was);
      seal.classList.add('go'); sfx('success'); late = setTimeout(() => sfx('stamp'), still() ? 0 : 480);
    }
    const held = foot.contains(document.activeElement) || grid.contains(document.activeElement); result(); tick(); if (held) again.focus({ preventScroll: true });
  }
  // 누른 칸이나 숫자의 둘레를 펼친다. 멀리 있는 것일수록 조금 늦게 뒤집힌다
  function turn(from) {
    const was = g.state, out = unfold(g, from); if (was === 'new' && g.state !== 'new') run(); for (const [i, step] of out) draw(i, step * 26); if (out.length) sfx(out.length > 6 ? 'folder_flip' : 'page'); if (over()) finish();
  }
  function stampAt(i) { if (over() || g.open[i]) return; g.flag[i] ^= 1; draw(i); tally(); sfx(g.flag[i] ? 'stamp' : 'paper'); }
  const shake = (i) => { if (!still()) cells[i].animate?.([{ translate: '-2px' }, { translate: '2px' }, { translate: '0' }], { duration: 110, iterations: 2 }); };
  function act(i) { if (over()) return; roam(i); if (g.open[i]) { const l = around(g, i); if (l.length) turn(l); } else if (mode === 'stamp') stampAt(i); else if (g.flag[i]) shake(i); else turn([i]); }

  function letGo() { if (hold) { clearTimeout(hold.t); hold = null; } for (const c of lean) c.classList.remove('lean'); lean = []; }
  function down(e) {
    const i = cellAt(e); letGo(); skip = false; if (i < 0 || over()) return; if (e.pointerType === 'mouse' && (e.button === 2 || (e.button === 0 && e.ctrlKey))) { skip = true; roam(i); return stampAt(i); } if (e.button) return;
    if (g.open[i]) { if (g.num[i]) { lean = near(i, g.w, g.t).filter((a) => !g.open[a] && !g.flag[a]).map((a) => cells[a]); for (const c of lean) c.classList.add('lean'); } return; } // 누르고 있는 숫자가 세는 칸을 보여 준다
    if (e.pointerType !== 'mouse') hold = { x: e.clientX, y: e.clientY, t: setTimeout(() => { hold = null; skip = true; roam(i); stampAt(i); navigator.vibrate?.(12); }, HOLD) };
  }
  function key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || cellAt(e) < 0) return; const i = cellAt(e), flow = cells[1].offsetTop > cells[0].offsetTop, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) { const [dx, dy] = flow ? [d[1], d[0]] : d, x = (i % g.w) + dx, y = Math.floor(i / g.w) + dy; if (x >= 0 && y >= 0 && x < g.w && y < g.t) { roam(y * g.w + x); cells[at].focus({ preventScroll: true }); } } else if (e.code === 'KeyF') { if (!e.repeat) stampAt(i); } else return; e.preventDefault(); e.stopPropagation();
  }

  arm(); build(); if (g.state === 'on') run();
  return { fixed: true, el, close() { halt(); letGo(); clearTimeout(late); } };
}
