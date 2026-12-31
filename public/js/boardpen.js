// 화이트보드 앞에 서서 그리는 화면. 카메라가 판을 정면으로 보고, 마우스는 왼쪽 단추를 누른 채, 손가락은 하나로 그린다.
// 그림판(캔버스)을 3D 판 위의 똑같은 자리에 겹쳐 두어서 긋는 선이 늦지 않게 보인다. 3D 판에는 0.1초에 한 번 옮겨진다.
import * as THREE from 'three';
import { BOARDS, INKS, NIBS, RUB, TALL } from './boardcore.js';
import { h, open, close, isOpen } from './ui.js';
import { icon } from './icons.js';
const V = THREE.Vector3, IN = 0.32, lim = (v, a, b) => Math.max(a, Math.min(b, v));

export function createPen(c) {
  const { camera, canvas, net, me, people, hud, audio } = c; let on = null, ink = 0, nib = 0, rub = 1, zoom = 1, cx = 0, cy = 0, box = null, t = 0, told = false; const from = { p: new V(), q: new THREE.Quaternion(), fov: 60 }, fingers = new Map(), tips = new Map(); let two = null, pan = null, drawing = null;
  const hold = h('div', { id: 'wbHold', hidden: true, 'aria-hidden': 'true' }), ring = h('i', { id: 'wbRing', hidden: true, 'aria-hidden': 'true' }); canvas.after(hold, ring);

  /* ── 도구 ── */
  const tool = (ic, text, onclick, props = {}) => h('button', { type: 'button', title: text, onclick: (e) => { e.currentTarget.blur(); onclick(); }, ...props }, icon(ic), h('span', { textContent: text }));
  const inks = INKS.map(([color, name], i) => h('button', { type: 'button', className: 'ink', title: name, 'aria-label': name, onclick: (e) => { e.currentTarget.blur(); ink = i; marks(); } }, h('i', { style: `background:${color}` }))), eraser = tool('eraser', '지우개', () => { ink = RUB; marks(); }), nibs = ['가늘게', '보통', '굵게'].map((name, i) => h('button', { type: 'button', className: 'nib', title: name, 'aria-label': name, onclick: (e) => { e.currentTarget.blur(); if (ink === RUB) rub = i; else nib = i; marks(); } }, h('i', { style: `height:${[3, 7, 13][i]}px` })));
  const bar = h('section', { id: 'wbTools', 'aria-label': '화이트보드 도구', hidden: true }, h('div', { className: 'pens', role: 'group', 'aria-label': '펜 색' }, ...inks, eraser), h('div', { className: 'nibs', role: 'group', 'aria-label': '굵기' }, ...nibs), h('div', { className: 'ops' }, tool('undo', '되돌리기', () => c.undo(on)), tool('trash', '전부 지우기', askWipe), tool('people', '그린 사원', artists)), h('button', { type: 'button', className: 'main', id: 'wbLeave', 'aria-label': '그만 그리기', onclick: () => stop() }, '그만', h('span', { textContent: '그리기' }))); document.querySelector('#hud').append(bar);
  const width = () => (ink === RUB ? rub + 2 : nib);
  function marks() { inks.forEach((b, i) => b.setAttribute('aria-pressed', String(ink === i))); eraser.setAttribute('aria-pressed', String(ink === RUB)); nibs.forEach((b, i) => b.setAttribute('aria-pressed', String((ink === RUB ? rub : nib) === i))); if (drawing === null) ring.hidden = true; }
  marks();
  function askWipe() {
    const l = on.bd.list, v = on; if (!l.length) return hud.toast('아직 아무것도 없어요.', 1800); const others = l.some((st) => st.by !== c.mine());
    open('화이트보드 전부 지우기', [h('p', { textContent: others ? '다른 사원이 그린 그림도 있어요. 옆에 있는 사원에게 물어보고, 한 명이라도 좋다고 하면 지워져요.' : '내가 그린 그림을 전부 지울까요? 되돌릴 수 없어요.' }), h('div', { className: 'row foot' }, h('button', { className: 'main', textContent: others ? '물어보기' : '전부 지우기', onclick: () => { close(); if (on === v) c.wipe(v); } }), h('button', { textContent: '그만두기', onclick: close }))]);
  }
  // 누가 그렸는지. 신고하거나 내 화면에서만 가릴 수 있다
  function artists() {
    const v = on, sum = new Map(); for (const st of v.bd.list) sum.set(st.by, (sum.get(st.by) || 0) + 1); const list = [...sum].sort((a, b) => b[1] - a[1]);
    const row = ([id, n]) => { const off = c.hidden.has(id); return h('li', {}, h('p', {}, h('strong', { textContent: c.nameOf(id) + (id === c.mine() ? ' (나)' : '') }), h('small', { textContent: off ? '내 화면에서 가렸어요' : `선 ${n}개` })), id && id !== c.mine() && !net.solo && h('div', { className: 'row' }, h('button', { textContent: off ? '다시 보이기' : '가리기', onclick: () => { c.G.hide(id, !off); artists(); } }), h('button', { textContent: '신고', onclick: () => report(v, id) }))); };
    open(`${BOARDS[v.id].name} 화이트보드`, list.length ? [h('ul', { className: 'wbWho' }, ...list.map(row)), h('p', { className: 'note', textContent: '가리면 그 사원의 그림이 내 화면에서만 사라져요. 지우개는 내가 그린 것만 지워요.' })] : [h('p', { textContent: '아직 아무도 그리지 않았어요.' })], { sound: 'paper' });
  }
  function report(v, id) {
    const why = h('select', {}, ...['부적절한 그림', '욕설이나 괴롭힘', '남의 그림을 망침', '도용한 그림'].map((q) => new Option(q, q)));
    open('화이트보드 그림 신고', [h('p', { textContent: `${c.nameOf(id)} 사원이 이 화이트보드에 그린 그림을 신고할까요? 관리자가 그림을 확인해요.` }), h('label', { className: 'field' }, '이유', why), h('div', { className: 'row foot' }, h('button', { className: 'main', textContent: '신고 보내기', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await net.api('/api/report', { method: 'POST', body: { id, reason: why.value, board: v.id } }); c.G.hide(id, true); close(); hud.toast('신고했어요. 내 화면에서는 바로 가려 둘게요.'); } catch (x) { hud.toast(x.message); b.disabled = false; } } }), h('button', { textContent: '그만두기', onclick: close }))]);
  }

  /* ── 시작과 끝 ── */
  function start(v) {
    on = v; zoom = 1; cx = cy = 0; t = 0; from.p.copy(camera.position); from.q.copy(camera.quaternion); from.fov = camera.fov; document.activeElement?.blur?.(); document.body.classList.add('drawing'); bar.hidden = false; hold.hidden = true; hold.replaceChildren(v.ink.cv); const m = v.m.elements, n = [m[8], m[10]], r = [m[0], m[2]], u = lim((me.pos.x - m[12]) * r[0] + (me.pos.z - m[14]) * r[1], 0.3 - v.size[0] / 2, v.size[0] / 2 - 0.3);
    c.stepUp(m[12] + r[0] * u + n[0] * 0.74, m[14] + r[1] * u + n[1] * 0.74, Math.atan2(-n[0], -n[1])); c.sendNow(); net.send({ t: 'wbat', b: v.id }); audio.play('pen', { gain: 0.5 }); layout();
    if (!told) { told = true; hud.toast(document.querySelector('#hud').classList.contains('touch') ? '손가락 하나로 그리고, 두 손가락으로 확대해요.' : '왼쪽 단추를 누른 채 그려요. 휠로 확대하고, Esc를 누르거나 걸으면 그만 그려요.', 5500); }
  }
  // quiet: 서버가 이미 알거나 층을 떠나는 중이라 따로 알리지 않는다
  function stop(quiet) { if (!on) return; c.up(); on = null; drawing = two = pan = null; fingers.clear(); tips.clear(); hold.hidden = ring.hidden = bar.hidden = true; hold.replaceChildren(); document.body.classList.remove('drawing'); if (!quiet) net.send({ t: 'wbat', b: null }); c.away(); }

  /* ── 카메라와 자리 ── */
  const edge = () => { const r = bar.getBoundingClientRect(), W = innerWidth, H = innerHeight, low = document.querySelector('#hud').classList.contains('touch'); return low ? [8, 8, W - 8, (r.height ? r.top : H - 64) - 8] : [12, (r.height ? r.bottom : 64) + 12, W - 12, H - 74]; }; // 도구는 마우스면 위, 터치면 아래에 있다
  let area = [0, 0, 1, 1]; const layout = () => { if (!on) return; area = edge(); if (area[3] - area[1] < 60) area = [8, 8, innerWidth - 8, innerHeight - 8]; place(); }; addEventListener('resize', layout);
  function place() { // 1m 가 몇 픽셀인지와 판이 놓일 네모
    const [w, ht] = on.size, [x0, y0, x1, y1] = area, s0 = Math.min((x1 - x0) / w, (y1 - y0) / ht), s = s0 * zoom, fx = Math.max(0, w / 2 - (x1 - x0) / 2 / s), fy = Math.max(0, ht / 2 - (y1 - y0) / 2 / s); cx = lim(cx, -fx, fx); cy = lim(cy, -fy, fy);
    box = { s, w: w * s, h: ht * s, x: (x0 + x1) / 2 - cx * s - w * s / 2, y: (y0 + y1) / 2 + cy * s - ht * s / 2 }; Object.assign(hold.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
  }
  const P = new V(), C = new V(), N = new V(), Q = new THREE.Quaternion();
  function cam(dt) {
    t = Math.min(1, t + (matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : dt / IN)); const k = 1 - (1 - t) ** 3, H = innerHeight, lx = (innerWidth / 2 - box.x) / box.s - on.size[0] / 2, ly = on.size[1] / 2 - (H / 2 - box.y) / box.s; // 화면 한가운데가 판의 어디인가(m)
    N.set(0, 0, 1).transformDirection(on.m); C.set(lx, ly, 0.004).applyMatrix4(on.m); let d = Math.min(1.35, H / 2 / box.s / Math.tan(29 * Math.PI / 180)); /* 책상 위 물건이 끼지 않게 가까이서 */ const q = c.space().ray(C.x + N.x * 0.2, C.y, C.z + N.z * 0.2, C.x + N.x * (d + 0.2), C.y, C.z + N.z * (d + 0.2)); if (q < 1) d = Math.max(0.35, d * q - 0.1); const fov = Math.min(150, 2 * Math.atan(H / 2 / box.s / d) * 180 / Math.PI); // 뒤가 막혀 있으면 다가가서 넓게 본다
    P.copy(C).addScaledVector(N, d); Q.setFromRotationMatrix(on.m); camera.position.lerpVectors(from.p, P, k); camera.quaternion.slerpQuaternions(from.q, Q, k); const f = from.fov + (fov - from.fov) * k; if (Math.abs(camera.fov - f) > 0.005) { camera.fov = f; camera.updateProjectionMatrix(); } if (hold.hidden && t >= 1) hold.hidden = false;
    me.actor.show(false); for (const e of people.values()) if (e.actor) { const z = (e.pos.x - C.x) * N.x + (e.pos.z - C.z) * N.z; e.actor.u.uFade.value = z > -0.2 && z < d + 0.3 ? 0.16 : 1; } // 판을 가리는 사원은 비쳐 보인다
    const time = performance.now(); for (const [id, q] of tips) if (time - q.at > 1600) { q.el.remove(); tips.delete(id); }
  }
  // 같은 판에 그리고 있는 사원의 이름을 펜 끝에 붙인다
  function tip(id, name, st) { let q = tips.get(id); if (!q) { q = { el: h('b', { textContent: name }) }; tips.set(id, q); hold.append(q.el); } q.at = performance.now(); q.el.style.left = `${st.x / on.bd.W * 100}%`; q.el.style.top = `${st.y / TALL * 100}%`; }

  /* ── 마우스와 손가락 ── */
  const at = (e) => [Math.round((e.clientX - box.x) / box.w * on.bd.W), Math.round((e.clientY - box.y) / box.h * TALL)], EDGE = 24, inside = ([x, y]) => x > -EDGE && y > -EDGE && x < on.bd.W + EDGE && y < TALL + EDGE, keep = ([x, y]) => [lim(x, 0, on.bd.W), lim(y, 0, TALL)];
  function nibAt(e) { const p = at(e), w = NIBS[width()] / TALL * box.h; ring.hidden = !inside(p) || (e.pointerType === 'touch' && drawing === null); ring.style.width = ring.style.height = `${Math.max(4, w)}px`; ring.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-50%)`; }
  function stroke(e) { for (const q of e.getCoalescedEvents?.() || []) if (q.clientX || q.clientY) dot(q); dot(e); }
  function dot(e) { const p = at(e); if (!inside(p)) { if (c.busy) c.up(); return; } if (c.busy) c.move(...keep(p)); else if (!c.down(on, ink, width(), ...keep(p))) drawing = null; } // 판 밖으로 나가면 선을 끊고, 들어오면 새로 긋는다
  const zoomAt = (x, y, k) => { const z = lim(zoom * k, 1, 6), px = (x - box.x) / box.s, py = (y - box.y) / box.s; zoom = z; place(); const s = box.s; cx += px - (x - box.x) / s; cy -= py - (y - box.y) / s; place(); };
  const mine = (e) => on && !isOpen() && (e.target === canvas || e.target?.id === 'hLook'), eat = (e) => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); };
  addEventListener('pointerdown', (e) => {
    if (!mine(e)) return; eat(e); document.activeElement?.blur?.(); if (t < 1) return; try { canvas.setPointerCapture(e.pointerId); } catch { /* 이미 뗀 손가락 */ }
    if (e.pointerType === 'mouse' && e.button !== 0) { pan = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; } fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) { c.cancel(); drawing = null; ring.hidden = true; const [a, b] = fingers.values(); two = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; } else if (fingers.size === 1) { drawing = e.pointerId; dot(e); nibAt(e); }
  }, true);
  addEventListener('pointermove', (e) => {
    if (!on) return; if (pan?.id === e.pointerId) { cx -= (e.clientX - pan.x) / box.s; cy += (e.clientY - pan.y) / box.s; pan.x = e.clientX; pan.y = e.clientY; place(); return eat(e); } const f = fingers.get(e.pointerId); if (!f) { if (e.pointerType === 'mouse' && t >= 1) mine(e) ? nibAt(e) : (ring.hidden = true); return; } eat(e); f[0] = e.clientX; f[1] = e.clientY;
    if (two && fingers.size >= 2) { const [a, b] = fingers.values(), d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; cx -= (x - two.x) / box.s; cy += (y - two.y) / box.s; place(); zoomAt(x, y, d / two.d); two = { d, x, y }; } else if (drawing === e.pointerId) { stroke(e); nibAt(e); }
  }, true);
  const lift = (e) => { if (pan?.id === e.pointerId) pan = null; if (!fingers.delete(e.pointerId) || !on) return; e.stopPropagation(); if (drawing === e.pointerId) { drawing = null; c.up(); if (e.pointerType === 'touch') ring.hidden = true; } if (!fingers.size) two = null; }; addEventListener('pointerup', lift, true); addEventListener('pointercancel', lift, true); addEventListener('blur', () => { if (on) { c.up(); fingers.clear(); drawing = two = pan = null; } });
  addEventListener('wheel', (e) => { if (!mine(e)) return; eat(e); zoomAt(e.clientX, e.clientY, Math.exp(-Math.sign(e.deltaY) * 0.16)); }, { capture: true, passive: false });
  addEventListener('keydown', (e) => { if (!on || isOpen() || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return; if (e.key === 'Escape') { if (!hud.popOpen) { e.stopPropagation(); stop(); } } else if (e.code === 'KeyZ' && !e.altKey && !e.shiftKey) { e.stopPropagation(); e.preventDefault(); c.undo(on); } }, true);
  return { get on() { return on; }, start, stop, cam, tip };
}
