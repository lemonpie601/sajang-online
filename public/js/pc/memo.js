// 메모장: 판에 붙이는 메모지. 아래 묶음을 누르거나 끌어서 한 장 떼고, 윗줄을 잡아 옮기고, 휴지통에 끌어다 버린다. 이 브라우저의 사원증(store.pcMemo)에만 저장한다
// 한 장: { x, y 판에서 움직일 수 있는 폭에 대한 비율이라 창 크기가 바뀌어도 판 안에 있다, c 종이 색, r 기울기(도), t 글 }. 배열의 뒤가 위에 놓인 것
import { h, toast } from '../ui.js';
import { icon } from '../icons.js';
import { store } from '../net.js';

export const MAX = 12, LONG = 200;
const PAPERS = ['하얀', '노란', '분홍', '하늘색'], GRAB = 5, NEAR_BIN = 16;
const unit = (v) => Math.min(1, Math.max(0, +v || 0)), cut = (v) => Math.round(v * 1e4) / 1e4, name = (b, t) => { b.title = t; b.setAttribute('aria-label', t); };
// 저장된 것이 망가져 있어도 열린다
export const tidy = (l) => (Array.isArray(l) ? l : []).filter((n) => n && typeof n === 'object').slice(-MAX).map((n) => ({ x: unit(n.x), y: unit(n.y), c: PAPERS[n.c] && Number.isInteger(n.c) ? n.c : 0, r: Math.min(3, Math.max(-3, +n.r || 0)), t: String(n.t ?? '').slice(0, LONG) }));
// 눌러서 떼면 이미 붙은 메모와 가장 먼 자리에 붙인다
export function spot(list, rand = Math.random) {
  if (!list.length) return [0.5, 0.36]; let best = null, far = -1;
  for (let i = 0; i < 30; i++) { const x = 0.03 + rand() * 0.94, y = 0.03 + rand() * 0.94, d = Math.min(...list.map((n) => Math.hypot(n.x - x, n.y - y))); if (d > far) { far = d; best = [x, y]; } } return best;
}

export default function memo({ sfx }) {
  const card = store.card, list = tidy(store.get(card).pcMemo), cards = new Map(), thrown = []; let top = 0, live = null, drag = null, armed = null, ate = false, told = false, dirty = false, wait = 0;
  const save = () => { clearTimeout(wait); if (!dirty) return; dirty = false; store.set({ pcMemo: [...list].sort((a, b) => a.z - b.z).map(({ x, y, c, r, t }) => ({ x: cut(x), y: cut(y), c, r, t })) }, card); }, later = () => { dirty = true; clearTimeout(wait); wait = setTimeout(save, 500); };
  const board = h('div', { className: 'pmMemoBoard' }), hint = h('p', { className: 'pmMemoHint', textContent: '아래 메모지를 끌어다 붙여 보세요' }), count = h('p', { className: 'pmMemoCount', role: 'status' });
  const bin = h('button', { type: 'button', className: 'pmMemoBin', onclick: takeBack }, h('i', { className: 'lid' }), h('i', { className: 'can' }));
  const pads = PAPERS.map((color, c) => h('button', { type: 'button', className: `pmMemoPad c${c}`, title: `${color} 메모지`, 'aria-label': `${color} 메모지 한 장 떼기`, onclick: () => { const n = tear(c, ...spot(list)); if (n) cards.get(n).text.focus({ preventScroll: true }); } }, icon('plus')));
  const el = h('div', { className: 'pmMemo', onpointerdown: down, onpointermove: move, onpointerup: up, onpointercancel: up }, board, h('div', { className: 'pmMemoTray' }, h('div', { className: 'pmMemoPads' }, ...pads), count, bin));
  board.append(hint);
  // 끌고 난 뒤의 누름, 그리고 누르는 사이에 새로 드러난 단추에 떨어진 누름은 없던 일로 한다
  el.addEventListener('click', (e) => { if (e.detail && (ate || e.target.closest('button') !== armed)) { e.stopPropagation(); e.preventDefault(); } ate = false; }, true);

  function tally() {
    hint.hidden = !!list.length; count.textContent = `${list.length}/${MAX}장`; for (const b of pads) b.classList.toggle('out', list.length >= MAX); bin.classList.toggle('full', !!thrown.length);
    name(bin, thrown.length ? '휴지통. 누르면 마지막에 버린 메모를 꺼내요' : '휴지통. 메모를 끌어다 놓으면 버려요');
  }
  const place = (n) => { const s = cards.get(n).el.style; s.setProperty('--x', n.x); s.setProperty('--y', n.y); };
  function raise(n) { const e = cards.get(n).el; if (live !== e) { live?.classList.remove('on'); (live = e).classList.add('on'); } if (n.z !== top) { n.z = ++top; e.style.zIndex = n.z; later(); } }
  function paper(n) { const { el: e, dye } = cards.get(n); e.className = `pmMemoNote c${n.c}${live === e ? ' on' : ''}`; name(dye, `종이 색 바꾸기. 지금은 ${PAPERS[n.c]} 종이`); }
  // 메모 한 장을 판에 그린다
  function put(n) {
    const text = h('textarea', { className: 'pmMemoText', maxLength: LONG, value: n.t, placeholder: '적어 두기', spellcheck: false, autocomplete: 'off', 'aria-label': '메모 내용', oninput: () => { n.t = text.value.slice(0, LONG); later(); }, onfocus: () => raise(n), onblur: save, onkeydown: (e) => { if (e.isComposing) return; if (e.key === 'Escape') { e.preventDefault(); grip.focus(); } e.stopPropagation(); } });
    const grip = h('button', { type: 'button', className: 'pmMemoGrip', 'aria-label': '메모 옮기기. 화살표로 움직이고 Delete로 버려요', onfocus: () => raise(n), onkeydown: (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], k = e.shiftKey ? 0.15 : 0.04;
      if (d) { n.x = unit(n.x + d[0] * k); n.y = unit(n.y + d[1] * k); place(n); later(); } else if (e.key === 'Delete' || e.key === 'Backspace') toss(n); else if (e.key === 'Enter') text.focus(); else return; e.preventDefault(); e.stopPropagation(); } });
    const dye = h('button', { type: 'button', className: 'pmMemoDye', onfocus: () => raise(n), onclick: () => { n.c = (n.c + 1) % PAPERS.length; paper(n); sfx('ui_click'); later(); } }, h('i')), off = h('button', { type: 'button', className: 'pmMemoOff', title: '버리기', 'aria-label': '메모 버리기', onfocus: () => raise(n), onclick: () => toss(n) }, icon('trash'));
    const e = h('div', { role: 'group', 'aria-label': '메모' }, h('div', { className: 'pmMemoTop' }, grip, dye, off), text); e.style.setProperty('--r', n.r); e.style.zIndex = n.z = ++top; e.note = n;
    cards.set(n, { el: e, text, dye }); paper(n); place(n); board.append(e); return n;
  }
  function tear(c, x, y) {
    if (list.length >= MAX) { toast(`메모는 ${MAX}장까지 붙일 수 있어요. 한 장 버리고 붙여 주세요.`); sfx('error'); return null; }
    const n = { x, y, c, r: Math.round((Math.random() * 5 - 2.5) * 10) / 10, t: '' }; list.push(n); put(n); raise(n); tally(); sfx('paper'); later(); return n;
  }
  function toss(n) {
    const { el: e } = cards.get(n), held = e.contains(document.activeElement); list.splice(list.indexOf(n), 1); cards.delete(n); if (live === e) live = null; thrown.push(n); e.classList.add('bye'); setTimeout(() => e.remove(), 170); if (held) bin.focus({ preventScroll: true });
    tally(); sfx('paper'); later(); if (!told) { told = true; toast('버렸어요. 휴지통을 누르면 다시 꺼낼 수 있어요.'); }
  }
  function takeBack() {
    if (!thrown.length) return void toast('휴지통이 비어 있어요. 메모를 끌어다 놓으면 버려요.'); if (list.length >= MAX) { sfx('error'); return void toast(`메모는 ${MAX}장까지 붙일 수 있어요.`); }
    const n = thrown.pop(); list.push(n); put(n); raise(n); tally(); sfx('paper'); later();
  }

  /* 끌기: 메모의 윗줄이나 아래 묶음을 잡는다 */
  function down(e) {
    armed = e.target.closest('button'); ate = false; if (drag || e.button) return; const note = e.target.closest('.pmMemoNote'), hit = e.target.closest('.pmMemoTop,.pmMemoPad'); if (note && !cards.has(note.note)) return; if (note) raise(note.note); if (!hit) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, n: note?.note, c: pads.indexOf(hit), on: false }; try { (armed || hit).setPointerCapture(e.pointerId); } catch { /* 이미 뗀 손가락 */ }
  }
  // 판의 자리와 배율(창이 커지는 중일 수 있다), 메모가 움직일 수 있는 폭
  const room = (n) => { const b = board.getBoundingClientRect(), { offsetWidth: w, offsetHeight: t } = cards.get(n).el; return { b, k: b.width / board.offsetWidth || 1, w, sx: Math.max(1, board.offsetWidth - w), sy: Math.max(1, board.offsetHeight - t) }; };
  function lift() {
    const fresh = !drag.n; if (fresh && !(drag.n = tear(drag.c, 0.5, 0.5))) { drag = null; ate = true; return false; } const { n } = drag, m = room(n);
    Object.assign(drag, m, { on: true, fresh, from: [n.x, n.y], left: fresh ? (drag.x - m.b.left) / m.k - m.w / 2 : n.x * m.sx, top: fresh ? (drag.y - m.b.top) / m.k - 16 : n.y * m.sy, bin: bin.getBoundingClientRect() }); el.classList.add('drag'); cards.get(n).el.classList.add('lift'); return true;
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.on && (Math.hypot(dx, dy) < GRAB || !lift())) return;
    const { n, k, bin: q } = drag; n.x = (drag.left + dx / k) / drag.sx; n.y = (drag.top + dy / k) / drag.sy; place(n);
    const over = e.clientX > q.left - NEAR_BIN && e.clientX < q.right + NEAR_BIN && e.clientY > q.top - NEAR_BIN && e.clientY < q.bottom + NEAR_BIN; if (over !== !!drag.over) { drag.over = over; bin.classList.toggle('open', over); cards.get(n).el.classList.toggle('over', over); }
  }
  function up(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return; const d = drag; drag = null; if (!d.on) return; const { n } = d, c = cards.get(n); ate = true; el.classList.remove('drag'); bin.classList.remove('open'); c.el.classList.remove('lift', 'over');
    if (d.over && e?.type === 'pointerup') { [n.x, n.y] = d.from; return toss(n); } n.x = unit(n.x); n.y = unit(n.y); place(n); later(); if (e) sfx('put_down'); if (d.fresh && e?.pointerType === 'mouse') c.text.focus({ preventScroll: true });
  }

  for (const n of list) put(n); tally(); addEventListener('pagehide', save);
  return { fixed: true, el, close() { up(); save(); removeEventListener('pagehide', save); } };
}
