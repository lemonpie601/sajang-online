// 사내 컴퓨터: 바탕화면, 아이콘, 끌어 옮기는 창. 앱은 폰과 같은 것을 창마다 하나씩 쓰고(phone/apps.js), 컴퓨터에만 있는 앱은 pc/ 에 있다.
// 어디에 있는지는 pcspots.js. 모니터는 ui.js 의 창 하나를 같이 쓰므로 초점, 걷기 멈춤, 1인칭 마우스 풀기가 다른 창과 같다. 다른 사원에게는 아무것도 보내지 않는다.
// 폰처럼 좁은 화면에서는 같은 창이 화면을 다 쓰고, 끌기와 크기 바꾸기는 하지 않는다(pc.css).
// 바깥에서: G.pc.open(앱, arg) 앱이 없으면 바탕화면  close()  tell(이름, 자료) 열린 창 모두에  count(앱, 수) 아이콘의 숫자  wall(그림판) 배경으로  on, app, shell 맨 앞 창  calm 영상을 트는 중이라 뒤의 사옥을 쉬게 한다
import { badge, close, h, open as openWindow, toast, use } from './ui.js';
import { icon } from './icons.js';
import { kst } from './time.js';
import { store } from './net.js';
import { APPS } from './phone/apps.js';
import { createShell } from './phone/shell.js';
import { hang, keepWall } from './pc/wall.js';
import { pointers } from './pc/pointer.js';

// 창의 처음 크기와 가장 작은 크기. rest: 내리면 멈춘다(CCTV 는 한 번에 한 곳만 그린다)  top: 늘 다른 창 위에 있다(유튜브 재생기는 가리면 안 된다)  full: 바깥에서 바로 열면 꽉 채운다(벽에 걸린 게시판)
const WIN = {
  feed: { w: 540, h: 640, min: [340, 420] }, quest: { w: 560, h: 620, min: [340, 400] },
  board: { w: 900, h: 560, full: true }, mail: { w: 900, h: 580, min: [330, 340] }, tube: { w: 940, h: 580, min: [360, 340], top: true }, cctv: { w: 920, h: 520, min: [480, 300], rest: true }, album: { w: 720, h: 540 }, memo: { w: 680, h: 500 }, paint: { w: 920, h: 620, min: [420, 380] },
  mines: { w: 580, h: 600, min: [340, 400] }, log: { w: 520, h: 600 }, notice: { w: 580, h: 480 }, wall: { w: 620, h: 500 },
};
const ICONS = Object.keys(WIN), CELL = [100, 104], MIN = [320, 260], SMALL = '(max-width:759px),(max-height:520px)', lim = (v, a, b) => Math.max(a, Math.min(b, v));

export function createPc(G) {
  let on = false, clock = 0, top = 0, front = null, slept = []; const wins = new Map(), counts = new Map(), small = matchMedia(SMALL), sfx = (n) => G.sfx?.(n);
  const time = h('time'), who = h('span'), tabs = h('div', { className: 'pcTabs', role: 'group', 'aria-label': '열린 창' }), icons = h('ul', { className: 'pcIcons' }), ghost = h('i', { className: 'pcGhost', hidden: true }), room = h('div', { className: 'pcWins' }), desk = h('div', { className: 'pcDesk' }, icons, ghost, room);
  const home = h('button', { type: 'button', className: 'pcHome', title: '바탕화면 보기', 'aria-label': '바탕화면 보기', onclick: () => { sfx('ui_click'); bare(); } }, icon('star'), h('b', { textContent: '사내 컴퓨터' }));
  const screen = h('div', { className: 'pcScreen dark' }, h('header', { className: 'pcBar' }, home, tabs, who, time, h('button', { type: 'button', className: 'pcOff', 'aria-label': '컴퓨터 끄기', onclick: () => { close(); slept = []; } }, icon('power'), h('span', { textContent: '끄기' }))), desk);
  const size = () => ({ w: desk.clientWidth, h: desk.clientHeight });

  /* ── 창 ── */
  function make(id, was) {
    const s = WIN[id], d = size(), shell = createShell(G, { wide: true, exit: () => shut(id) }), n = wins.size, ctl = (ic, name, run) => h('button', { type: 'button', title: name, 'aria-label': `${APPS[id].name} ${name}`, onclick: run }, icon(ic));
    const el = h('section', { className: 'pcWin', tabIndex: -1, 'aria-label': APPS[id].name }, shell.el, ...['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw'].map((k) => h('i', { className: `pcRz ${k}` }))), head = shell.el.querySelector('.dvHead');
    head.prepend(icon(APPS[id].icon)); const wide = ctl('max', '넓히기', () => { sfx('ui_click'); snap(w, w.g.snap === 'full' ? '' : 'full'); });
    head.append(h('div', { className: 'pcCtl' }, ctl('minus', '내리기', () => { sfx('ui_click'); lower(w); }), wide, ctl('close', '닫기', () => { sfx('ui_close'); shut(id); })));
    const g = was?.g || { w: Math.min(s.w, d.w - 24), h: Math.min(s.h, d.h - 16), snap: '' }; if (!was?.g) { g.x = Math.round(Math.min(d.w - g.w - 12, (d.w - g.w) / 2 + 50 + (n % 5) * 30)); g.y = Math.round((d.h - g.h) / 2.6 + (n % 5) * 26 - 18); }
    const w = { id, s, el, shell, g, wide, min: false, live: false, arg: was?.arg, z: 0 }; wins.set(id, w); head.addEventListener('dblclick', (e) => { if (!e.target.closest('button') && !small.matches) snap(w, g.snap === 'full' ? '' : 'full'); });
    el.addEventListener('pointerdown', () => raise(w), true); el.addEventListener('pointerdown', (e) => { if (e.button || small.matches) return; const r = e.target.closest('.pcRz'); if (r) drag(e, w, r.classList[1]); else if (e.target.closest('.dvHead') && !e.target.closest('button')) drag(e, w, ''); }); return w;
  }
  const fit = ({ g, s }) => { const d = size(), [mw, mh] = s.min || MIN; g.w = lim(g.w, Math.min(mw, d.w), d.w); g.h = lim(g.h, Math.min(mh, d.h), d.h); g.x = lim(g.x, 90 - g.w, d.w - 90); g.y = lim(g.y, 0, Math.max(0, d.h - 44)); };
  const SNAP = { full: (d) => [0, 0, d.w, d.h], left: (d) => [0, 0, Math.floor(d.w / 2), d.h], right: (d) => [Math.ceil(d.w / 2), 0, Math.floor(d.w / 2), d.h] };
  const lay = (e, [x, y, w, t]) => { e.style.translate = `${Math.round(x)}px ${Math.round(y)}px`; e.style.width = `${Math.round(w)}px`; e.style.height = `${Math.round(t)}px`; };
  function place(w) { fit(w); const { g } = w; lay(w.el, SNAP[g.snap]?.(size()) || [g.x, g.y, g.w, g.h]); w.el.classList.toggle('snap', !!g.snap); const n = g.snap === 'full' ? '줄이기' : '넓히기'; w.wide.title = n; w.wide.setAttribute('aria-label', `${APPS[w.id].name} ${n}`); w.wide.replaceChildren(icon(g.snap === 'full' ? 'unmax' : 'max')); }
  function snap(w, to) { w.g.snap = to; place(w); }
  // 처음 보일 때에야 앱을 부른다. 내려 둔 채 되살린 창은 눌러야 켜진다
  function wake(w) { if (w.live) return; w.live = true; if (w.shell.empty) w.shell.go(w.id, w.arg); else w.shell.resume(); }
  function raise(w, focus) {
    if (small.matches) for (const o of wins.values()) if (o !== w && o.s.top && !o.min) lower(o); // 폰에서는 창이 서로를 다 덮는다. 덮인 영상은 멈춘다
    if (w.min || front !== w) { w.min = false; w.el.hidden = false; w.z = ++top; w.el.style.zIndex = (w.s.top ? 1e6 : 0) + w.z; front = w; mark(); } wake(w); if (focus) w.el.focus({ preventScroll: true });
  }
  const next = () => { front = [...wins.values()].filter((w) => !w.min).sort((a, b) => b.z - a.z)[0] || null; mark(); if (front) front.el.focus({ preventScroll: true }); };
  function lower(w) { w.min = true; w.el.hidden = true; w.shell.tell('rest', true); for (const v of w.el.querySelectorAll('video')) v.pause(); if (w.s.rest) { w.shell.stop(); w.live = false; } if (front === w) next(); else mark(); }
  function shut(id) { const w = wins.get(id); if (!w) return; wins.delete(id); w.shell.clear(); w.el.classList.add('bye'); setTimeout(() => w.el.remove(), 110); if (front === w) next(); else mark(); }
  // 바탕화면만 보기. 다시 누르면 내린 창을 도로 올린다
  let low = []; function bare() { const up = [...wins.values()].filter((w) => !w.min).sort((a, b) => a.z - b.z); if (up.length) { low = up; for (const w of up) lower(w); } else { for (const w of low) if (wins.get(w.id) === w) raise(w); low = []; } }
  function mark() {
    for (const w of wins.values()) w.el.classList.toggle('front', w === front); screen.classList.toggle('some', !!front);
    tabs.replaceChildren(...[...wins.values()].map((w) => h('button', { type: 'button', className: w.min ? 'low' : '', 'aria-current': String(w === front), title: APPS[w.id].name, 'aria-label': `${APPS[w.id].name}${w.min ? ', 내려 둠' : ''}`, onclick: () => { sfx('ui_click'); if (w === front) lower(w); else raise(w, true); } }, icon(APPS[w.id].icon), h('span', { textContent: APPS[w.id].name }))));
  }
  function start(id, arg, { full, was } = {}) {
    let w = wins.get(id); if (w) { raise(w, true); if (arg !== undefined && JSON.stringify(arg) !== JSON.stringify(w.shell.arg)) w.shell.go(id, arg); return w; }
    w = make(id, was || { arg }); if (full) w.g.snap = 'full'; room.append(w.el); place(w); raise(w, true); return w;
  }

  /* 끌기: 머리를 잡으면 옮기고 가장자리를 잡으면 크기를 바꾼다. 위로 붙이면 꽉, 옆으로 붙이면 반쪽 */
  function drag(e, w, dir) {
    const { g, el } = w, d = size(), box = desk.getBoundingClientRect(), from = { ...g }, sx = e.clientX, sy = e.clientY, [mw, mh] = w.s.min || MIN, id = e.pointerId, t = e.target; let moved = false, to = '';
    if (dir && g.snap) return; try { t.setPointerCapture(id); } catch { /* 이미 뗀 손가락 */ }
    const move = (q) => {
      if (q.pointerId !== id) return; const dx = q.clientX - sx, dy = q.clientY - sy; if (!moved) { if (Math.hypot(dx, dy) < 4) return; moved = true; screen.classList.add('drag'); if (g.snap) { const k = (sx - box.left - (g.snap === 'right' ? d.w / 2 : 0)) / (g.snap === 'full' ? d.w : d.w / 2); g.snap = ''; fit(w); from.x = sx - box.left - g.w * k; from.y = 0; place(w); } }
      if (dir) { if (dir.includes('e')) g.w = lim(from.w + dx, mw, d.w - from.x); if (dir.includes('s')) g.h = lim(from.h + dy, mh, d.h - from.y); if (dir.includes('w')) { g.w = lim(from.w - dx, mw, from.x + from.w); g.x = from.x + from.w - g.w; } if (dir.includes('n')) { g.h = lim(from.h - dy, mh, from.y + from.h); g.y = from.y + from.h - g.h; } lay(el, [g.x, g.y, g.w, g.h]); return; }
      g.x = from.x + dx; g.y = from.y + dy; fit(w); el.style.translate = `${g.x}px ${g.y}px`; const px = q.clientX - box.left, py = q.clientY - box.top, was = to; to = py < 4 ? 'full' : px < 6 ? 'left' : px > d.w - 6 ? 'right' : ''; if (to !== was) { ghost.hidden = !to; if (to) lay(ghost, SNAP[to](d)); }
    };
    const up = (q) => { if (q.pointerId !== id) return; for (const [k, f] of ev) t.removeEventListener(k, f); screen.classList.remove('drag'); ghost.hidden = true; if (!moved) return; if (to && q.type === 'pointerup') { Object.assign(g, { x: from.x, y: from.y }); snap(w, to); sfx('ui_click'); } else place(w); }, ev = [['pointermove', move], ['pointerup', up], ['pointercancel', up], ['lostpointercapture', up]];
    for (const [k, f] of ev) t.addEventListener(k, f);
  }
  // 재생기 안을 누르면 누름이 여기까지 오지 않는다. 초점이 그리로 간 것을 보고 앞으로 올린다
  addEventListener('blur', () => { if (!on) return; setTimeout(() => { const f = document.activeElement, w = f?.tagName === 'IFRAME' && [...wins.values()].find((x) => x.el.contains(f)); if (w) raise(w); }); });

  /* ── 아이콘 ── 칸에 맞춰 놓이고, 끌어서 옮기면 그 자리를 사원증마다 기억한다 */
  function spread() {
    const d = size(), rows = Math.max(1, Math.floor((d.h - 20) / CELL[1])), cols = Math.max(1, Math.floor((d.w - 20) / CELL[0])), saved = store.get().pcIcons || {}, used = new Set(), at = new Map(), key = (c) => c.join(), ids = [...icons.children].map((l) => l.dataset.app);
    for (const id of ids) { const c = saved[id]; if (Array.isArray(c) && c[0] >= 0 && c[1] >= 0 && c[0] < cols && c[1] < rows && !used.has(key(c))) { used.add(key(c)); at.set(id, c); } }
    let n = 0; for (const id of ids) { if (at.has(id)) continue; let c; do { c = [Math.floor(n / rows), n % rows]; n++; } while (used.has(key(c))); used.add(key(c)); at.set(id, c); }
    for (const l of icons.children) { l.cell = at.get(l.dataset.app); l.style.translate = `${10 + l.cell[0] * CELL[0]}px ${10 + l.cell[1] * CELL[1]}px`; } return { rows, cols };
  }
  function tile(id) {
    const n = counts.get(id) || 0, b = h('button', { type: 'button', 'aria-label': n ? `${APPS[id].name}, 새 소식 ${n}개` : APPS[id].name }, h('i', { className: 'tile' }, icon(APPS[id].icon), h('em', { hidden: !n, textContent: n > 99 ? '99+' : String(n) })), h('span', { textContent: APPS[id].name })), li = h('li', { 'data-app': id }, b); let d = null, ate = false;
    b.addEventListener('click', () => { if (ate) { ate = false; return; } sfx('ui_open'); start(id); });
    b.addEventListener('pointerdown', (e) => { ate = false; if (e.button || small.matches) return; d = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false }; b.setPointerCapture(e.pointerId); });
    b.addEventListener('pointermove', (e) => { if (!d || e.pointerId !== d.id) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.on) { if (Math.hypot(dx, dy) < 6) return; d.on = true; li.classList.add('lift'); screen.classList.add('drag'); } li.style.translate = `${10 + li.cell[0] * CELL[0] + dx}px ${10 + li.cell[1] * CELL[1] + dy}px`; });
    const up = (e) => {
      if (!d || e.pointerId !== d.id) return; const was = d; d = null; if (!was.on) return; ate = true; setTimeout(() => { ate = false; }); li.classList.remove('lift'); screen.classList.remove('drag'); const { rows, cols } = spread(), c = [lim(Math.round(li.cell[0] + (e.clientX - was.x) / CELL[0]), 0, cols - 1), lim(Math.round(li.cell[1] + (e.clientY - was.y) / CELL[1]), 0, rows - 1)];
      if (e.type !== 'pointerup') return; const there = [...icons.children].find((l) => l !== li && l.cell.join() === c.join()); if (there) there.cell = li.cell; li.cell = c; store.set({ pcIcons: Object.fromEntries([...icons.children].map((l) => [l.dataset.app, l.cell])) }); spread(); sfx('put_down');
    };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); return li;
  }
  function count(id, n) { counts.set(id, n); const e = icons.querySelector(`[data-app="${id}"] em`); if (!e) return; e.hidden = !n; e.textContent = n > 99 ? '99+' : String(n); }

  /* ── 켜고 끄기 ── */
  const ro = new ResizeObserver(() => { if (!on || !desk.clientWidth) return; spread(); for (const w of wins.values()) place(w); });
  // Esc 와 안드로이드의 뒤로는 맨 앞 창부터 닫는다. 창이 없으면 컴퓨터를 끈다
  const esc = (e) => { if (!on || e.defaultPrevented || (e.type === 'keydown' && (e.key !== 'Escape' || e.isComposing)) || !front) return; e.preventDefault(); if (e.type === 'keydown') e.stopPropagation(); const f = document.activeElement; if (e.type === 'keydown' && /^(INPUT|TEXTAREA|SELECT)$/.test(f?.tagName || '') && front.el.contains(f)) return front.el.focus({ preventScroll: true }); if (front.shell.depth > 1) return void front.shell.back(); sfx('ui_close'); shut(front.id); };
  screen.addEventListener('keydown', esc); document.querySelector('#dlg').addEventListener('cancel', esc, true);
  // 끄기를 누르지 않고 떠났으면(알림을 누르거나 창 밖을 눌러서) 다음에 켤 때 창을 그대로 되살린다
  function off() { on = false; pc.calm = false; clearInterval(clock); ro.disconnect(); slept = [...wins.values()].sort((a, b) => a.z - b.z).map((w) => ({ id: w.id, arg: w.shell.empty ? w.arg : w.shell.arg, min: w.min, g: w.g })); for (const w of wins.values()) w.shell.clear(); wins.clear(); front = null; low = []; room.replaceChildren(); }
  function open(id, arg) {
    const p = G.me?.prof; if (!p) return; if (on) { if (APPS[id]) start(id, arg); return; } use(G); G.release?.(); pointers(screen);
    icons.replaceChildren(...ICONS.filter((k) => APPS[k]).map(tile)); who.textContent = `${p.rank === 'trainee' ? '예비사원' : badge(p)} ${p.name}`; const tick = () => { const k = kst(), [, m, d] = k.date.split('-').map(Number); time.replaceChildren(h('small', { textContent: `${m}월 ${d}일` }), k.hm); }; tick();
    hang(desk); openWindow('사내 컴퓨터', screen, { kind: 'pc', sound: null, close: off }); on = true; clock = setInterval(tick, 1000); sfx('switch'); count('board', G.posts.count); count('feed', G.feed?.count || 0); count('mail', G.mail.unread()); spread(); ro.observe(desk); mark();
    const boot = h('p', { className: 'pcBoot', 'aria-hidden': 'true', onanimationend: (e) => { if (e.target === boot) boot.remove(); } }, icon('star'), '사장컴퍼니'); screen.querySelector('.pcBoot')?.remove(); if (!APPS[id]) screen.append(boot);
    const back = slept, same = back.find((x) => x.id === id); slept = [];
    for (const s of back) { if (!APPS[s.id] || s === same) continue; const w = make(s.id, s); room.append(w.el); place(w); if (s.min || APPS[id]) { w.min = true; w.el.hidden = true; } else raise(w); } mark();
    if (APPS[id]) start(id, same && arg === undefined ? same.arg : arg, { full: !same && WIN[id]?.full, was: same && { ...same, arg: arg === undefined ? same.arg : arg } }); else if (front) front.el.focus({ preventScroll: true }); else icons.querySelector('button')?.focus({ preventScroll: true });
  }
  const pc = {
    calm: false, open, has: (id) => !!WIN[id], close: () => { if (on) close(); }, count, get on() { return on; }, get app() { return on && front ? front.id : null; }, get shell() { return { arg: front?.shell.arg }; },
    tell(name, data) { if (on) for (const w of wins.values()) if (w.live) w.shell.tell(name, data); },
    wall(c) { keepWall(c); if (on) hang(desk); toast('바탕화면을 바꿨어요.'); }, paper() { if (on) hang(desk); },
  };
  return pc;
}
