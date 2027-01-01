// 책장 한 칸. 책등(또는 잡지 표지)이 늘어서 있고, 하나를 가리키면 살짝 빠져나온다. 고르면 꺼내서 펼친다.
import { h } from '../ui.js';
import { icon } from '../icons.js';
import { BOOKS } from './catalog.js';
import { READS } from './titles.js';
import { coverCanvas, readyCover } from './cover.js';
import { svgPic } from './pics.js';
import { markOf, readOf } from './reader.js';

// host: {sfx, who(id) 지금 읽고 있는 사원 이름들}
export function createShelf(host) {
  let sel = -1, books = [], ids = [], done = null, going = false, token = 0;
  const row = h('div', { className: 'shRow' }), name = h('h3'), say = h('p'), state = h('p', { className: 'st' }), open = h('button', { type: 'button', onclick: () => pick(sel) }, h('span', { textContent: '펼쳐 읽기' }), h('kbd', { textContent: 'E' }));
  const title = h('p', { className: 'rdName' }, h('b')), box = h('div', { className: 'shCase' }, row), root = h('div', { className: 'rd dark', tabindex: -1 }, h('header', { className: 'rdTop' }, title, h('button', { type: 'button', onclick: () => done?.(null) }, '그만 보기', h('kbd', { textContent: 'Esc' }))), h('div', { className: 'shWrap' }, box, h('div', { className: 'shSay', 'aria-live': 'polite' }, name, say, state, open)));
  const spine = (id) => { const b = BOOKS[id], w = Math.round(Math.max(b.k === 'mag' ? 40 : 44, 26 + b.th * 13)), t = b.s || READS[id], e = h('button', { type: 'button', className: `shBook spine ${b.k === 'file' ? 'file' : ''}`, 'aria-label': READS[id] }, h('span', { className: 'sp' }, ...(b.k === 'file' ? [h('b', { textContent: t, className: t.length > 9 ? 'long' : '' })] : [h('i'), h('b', { textContent: t, className: t.length > 9 ? 'long' : '' }), h('em', { textContent: b.by.length > 6 ? '' : b.by }), h('i')])), h('span', { className: 'cov' })); e.style.cssText = `--w:${w}px;--h:${b.h};--bg:${b.bg};--bk:${b.ink}`; return e; };
  const face = (id) => h('button', { type: 'button', className: 'shBook face', 'aria-label': READS[id] });
  const filler = (n, seed) => Array.from({ length: n }, (_, i) => { const q = ((seed + i) * 7919) % 100, e = h('span', { className: 'shEnd', 'aria-hidden': true }); e.style.cssText = `--w:${16 + q % 20}px;--h:${(0.62 + (q % 30) / 100).toFixed(2)};--bg:${['#33363e', '#4a3a30', '#2f4238', '#5a5348', '#3c3140'][q % 5]}`; return e; });
  function select(i, quiet, hover) {
    i = Math.max(0, Math.min(ids.length - 1, i)); if (i === sel || going) return; books[sel]?.classList.remove('on'); sel = i; const e = books[i], id = ids[i], b = BOOKS[id]; e.classList.add('on'); if (!quiet) host.sfx('paper', 0.3); if (!hover) e.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); /* 마우스로 가리킬 때 밀면 다른 책이 밑으로 와서 줄줄이 넘어간다 */
    name.replaceChildren(READS[id], h('span', { textContent: b.by })); say.textContent = b.say; const who = host.who(id); state.textContent = who.length ? `지금 ${who.slice(0, 2).join(', ')} 사원${who.length > 2 ? ` 외 ${who.length - 2}명` : ''}도 읽고 있어요.` : markOf(id) ? '읽던 곳에 책갈피가 끼워져 있어요.' : readOf(id) ? '끝까지 읽은 책이에요.' : ''; const c = e.querySelector('.cov'); if (c && !c.firstChild) { const t = token; readyCover(id).then(() => { if (t === token && !c.firstChild) c.append(coverCanvas(id, 250, 350)); }); }
  }
  async function pick(i) { if (going || i < 0) return; select(i, true); going = true; const my = token, id = ids[i]; books[i].classList.add('go'); host.sfx('book_out', 0.8); await new Promise((ok) => setTimeout(ok, 240)); root.classList.add('gone'); await new Promise((ok) => setTimeout(ok, 130)); if (my === token) done?.(id); }
  row.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || !(e.movementX || e.movementY)) return; const i = books.indexOf(e.target.closest('.shBook')); if (i >= 0) select(i, false, true); });
  row.addEventListener('focusin', (e) => { const i = books.indexOf(e.target.closest('.shBook')); if (i >= 0) select(i); });
  // 손가락으로는 한 번 눌러 빼 보고, 한 번 더 누르면 펼친다
  let kind = 'mouse', was = -1; row.addEventListener('pointerdown', (e) => { kind = e.pointerType; was = sel; }, true); row.addEventListener('click', (e) => { const i = books.indexOf(e.target.closest('.shBook')); if (i < 0) return; if (kind === 'mouse' || i === was || e.detail === 0) pick(i); else select(i); });
  let roll = 0, rolled = 0, moved = 0; root.addEventListener('wheel', (e) => { e.preventDefault(); const now = performance.now(), d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 33 : 1); if (now - rolled > 200 || Math.sign(d) !== Math.sign(roll)) roll = 0; rolled = now; roll += d; if (Math.abs(roll) < 50 || now - moved < 90) return; moved = now; select(sel + Math.sign(roll)); roll = 0; }, { passive: false });
  root.addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const d = { ArrowRight: 1, KeyD: 1, ArrowLeft: -1, KeyA: -1 }[e.code]; if (d) { e.preventDefault(); e.stopPropagation(); select(sel + d); } else if (e.code === 'KeyE' || (e.code === 'Enter' && e.target === root)) { if (e.repeat) return; e.preventDefault(); e.stopPropagation(); pick(sel); } });
  function show(o) { // o: {name, ids, face, wood, at, done(id|null)}
    token++; const my = token; going = false; sel = -1; done = o.done; ids = o.ids; root.classList.remove('gone'); title.firstChild.textContent = o.name; box.style.setProperty('--wood', o.wood || '#5e412b'); books = ids.map(o.face ? face : spine);
    if (o.face) books.forEach((e, i) => readyCover(ids[i]).then(() => { if (my === token) e.replaceChildren(coverCanvas(ids[i], 320, 448)); })); const s = ids.join('').length + ids.length, pot = h('span', { className: 'shPot', 'aria-hidden': true }, svgPic('pot')); row.replaceChildren(...(o.face ? books : [...filler(3, s), ...books, ...(ids.length < 6 ? [pot] : []), ...filler(2, s + 9)])); select(Math.max(0, ids.indexOf(o.at)), true); setTimeout(() => { if (my === token) root.focus({ preventScroll: true }); }, 0);
  }
  return { root, show, pick, select, reset() { token++; done = null; going = false; }, get sel() { return ids[sel]; } };
}
