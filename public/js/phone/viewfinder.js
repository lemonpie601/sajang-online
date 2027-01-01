// 사내폰 카메라의 뷰파인더: 게임 화면 전체를 렌즈로 쓰고, 네모 안에 보이는 그대로 찍어 사진첩에 넣는다.
// game.js 에서 빌리는 것: G.lens(시점을 맡은 쪽), G.lend(렌즈, 1 뒷카메라 | 2 앞카메라), G.turn(yaw, pitch), G.snap(네모) → canvas
import { h, isOpen, toast } from '../ui.js';
import { icon } from '../icons.js';
import { POSES } from '../shared.js';
import * as photos from './photos.js';
const RATIOS = { '3:4': 3 / 4, '4:3': 4 / 3, '1:1': 1 }, NAMES = Object.keys(RATIOS), LONG = [0, 0.74, 0.7]; // LONG: 긴 변 절반의 기울기(화각). 뒷카메라, 앞카메라
const FACE = 1.13, ARM = 1.3, NEAR = 0.62; // 얼굴 높이, 팔 길이, 벽이 이보다 가까운 쪽으로는 돌리지 않는다(m)
const lim = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export function createViewfinder(G) {
  const hud = document.querySelector('#hud'); let on = false, self = false, ratio = '3:4', zoom = 1, floor = '', prof = null, rect = { x: 0, y: 0, w: 1, h: 1 }, size = '', arm = ARM, posing, shotAt = -1e9, url = '', last = null, told = false, hinted = false;
  const btn = (ic, name, run, className = '', ...kids) => h('button', { type: 'button', className, 'aria-label': name, title: name, onclick: (e) => { if (e.detail) e.currentTarget.blur(); run(); } }, ic && icon(ic), ...kids);
  const room = h('div', { className: 'vfRoom' }), frame = h('div', { className: 'vfFrame' }, h('i', { className: 'vfFlash' })), say = h('p', { className: 'vh', role: 'status' });
  const ratioB = btn(null, '사진 비율', () => { click(); ratio = NAMES[(NAMES.indexOf(ratio) + 1) % NAMES.length]; layout(); }), poseB = btn('mood', '표정과 동작', () => { click(); setPoses(poses.hidden); }, 'vfPose'), zoomT = h('output', { textContent: '1.0x' });
  const less = btn('minus', '축소', () => setZoom(zoom - 0.5)), more = btn('plus', '확대', () => setZoom(zoom + 0.5)), shutter = btn(null, '사진 찍기', () => shoot(), 'vfShut'), flipB = btn('flip', '앞뒤 카메라 바꾸기', () => flip()), lastB = btn('image', '사진첩', () => { const p = last; click(); off(); G.phone.open('album', p ? { id: p.id, cam: true } : undefined); }, 'vfLast');
  const chips = Object.entries({ '': '기본', ...POSES }).map(([k, n]) => { const b = h('button', { type: 'button', textContent: n, onclick: (e) => { if (e.detail) e.currentTarget.blur(); pose(k); } }); return { k, b }; }), poses = h('div', { className: 'vfPoses', role: 'group', 'aria-label': '표정과 동작', hidden: true }, ...chips.map((c) => c.b));
  const el = h('section', { id: 'vf', 'aria-label': '카메라', hidden: true }, room, frame, btn('close', '카메라 닫기 (Esc)', () => { off(); G.sfx('ui_close'); }, 'vfOff'), poses, h('div', { className: 'vfBar' }, h('div', { className: 'vfSet' }, ratioB, h('div', { className: 'vfZoom', role: 'group', 'aria-label': '확대' }, less, zoomT, more), poseB), h('div', { className: 'vfMain' }, lastB, shutter, flipB)), say); hud.append(el);
  const click = () => G.sfx('ui_click'), seated = () => G.me.seat;

  /* 네모: 단추가 없는 자리(.vfRoom) 안에서 가장 크게 */
  function layout() {
    const W = innerWidth, H = innerHeight, side = W > H; el.classList.toggle('side', side); size = `${W}x${H}`; let r = room.getBoundingClientRect(); if (r.width < 40 || r.height < 40) r = side ? { left: 20, top: 20, width: W - 200, height: H - 40 } : { left: 12, top: 60, width: W - 24, height: H - 212 };
    const a = RATIOS[ratio], w = Math.floor(Math.min(r.width, r.height * a)), ht = Math.floor(w / a); rect = { x: Math.round(r.left + (r.width - w) / 2), y: Math.round(r.top + (r.height - ht) / 2), w, h: ht };
    Object.assign(frame.style, { left: rect.x + 'px', top: rect.y + 'px', width: w + 'px', height: ht + 'px' }); ratioB.textContent = ratio; ratioB.setAttribute('aria-label', `사진 비율 ${ratio}. 바꾸기`);
  }
  function setZoom(z) { zoom = lim(Math.round(z * 20) / 20, 1, 3); zoomT.textContent = `${zoom.toFixed(1)}x`; less.disabled = zoom <= 1; more.disabled = zoom >= 3; }
  function setPoses(o) { poses.hidden = !o; poseB.setAttribute('aria-expanded', String(o)); }
  function pose(k) { const now = G.me.pose; if (k) { if (k !== now) G.setPose(k); } else if (now && !(seated() && now === 'sit')) G.setPose(now); } // 하던 동작을 다시 부르면 풀린다

  /* 앞카메라: 팔을 뻗을 자리가 있는 쪽으로만 돈다 */
  const reach = (yaw, up = 0.2) => { const p = G.me.pos, y = p.y + FACE; return ARM * G.state.space.ray(p.x, y, p.z, p.x - Math.sin(yaw) * ARM, y + up, p.z - Math.cos(yaw) * ARM, 0.12); };
  function roomy(yaw) { if (reach(yaw) >= NEAR) return yaw; for (let o = 0.08; o < 3.2; o += 0.08) for (const s of [o, -o]) if (reach(yaw + s) >= NEAR && (!seated() || Math.abs(wrap(yaw + s + Math.PI - G.me.seat.h)) < 1.5)) return yaw + s; return yaw; }
  // 벽에 붙어 서면 판으로 된 캐릭터의 어깨가 벽에 잘린다. 옆이 좁으면 넓은 쪽으로 반 발짝 비켜 선다
  function aside(yaw, dt) { const { space } = G.state, p = G.me.pos, x = Math.cos(yaw) * 0.46, z = -Math.sin(yaw) * 0.46, side = (s) => space.ray(p.x, p.y + 1.1, p.z, p.x + x * s, p.y + 1.1, p.z + z * s, 0, 1), d = (side(1) - side(-1)) * (1 - Math.exp(-9 * dt)); if (Math.abs(d) < 1e-3) return; p.x += x * d; p.z += z * d; space.push(p, 0.24); }
  function flip(to = !self) {
    self = to; click(); setZoom(1); poseB.hidden = !self; if (!self) setPoses(false); el.classList.toggle('self', self); G.lend(lens, self ? 2 : 1); let { yaw, pitch } = G.state;
    if (self) { if (seated()) yaw = G.me.seat.h + Math.PI; for (const need of [ARM * 0.98, NEAR]) { const o = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, ...(seated() ? [] : [1.8, -1.8, 2.5, -2.5, Math.PI])].find((q) => reach(yaw + q) >= need); if (o !== undefined) { yaw += o; break; } } pitch = -0.12; arm = reach(yaw); } else pitch = lim(pitch, -0.4, 0.4);
    G.turn(yaw, pitch); say.textContent = self ? '앞카메라' : '뒷카메라';
  }

  /* 화면마다 한 번: 카메라 자리와 화각. 네모의 한가운데가 렌즈의 한가운데다 */
  function cam(dt) {
    if (unsafe()) { off(); return; } if (size !== `${innerWidth}x${innerHeight}`) layout();
    const { camera: c, npcs, pitch } = G.state, me = G.me, p = me.pos, still = !me.seat && !me.move; let { yaw } = G.state, wide = 1;
    if (self) {
      let el = lim(0.1 - pitch * 0.9, -0.1, 0.7); if (me.seat) yaw = me.seat.h + Math.PI + lim(wrap(yaw + Math.PI - me.seat.h), -1.5, 1.5); yaw = roomy(yaw); G.turn(yaw, (0.1 - el) / 0.9); if (still) aside(yaw, dt);
      const y = p.y + FACE - (me.seat ? 0.04 : 0), far = lim(reach(yaw, Math.sin(el) * ARM), 0.3, ARM); arm = far < arm ? far : damp(arm, far, 4, dt); wide = ARM / arm; // 벽 앞에서는 당겨진 만큼 넓게 담아 얼굴 크기를 지킨다
      const cs = Math.cos(el) * arm; c.position.set(p.x - Math.sin(yaw) * cs, y + Math.sin(el) * arm, p.z - Math.cos(yaw) * cs); c.lookAt(p.x, y + (rect.w > rect.h ? 0.17 : 0.21) * arm / ARM, p.z);
    } else { const cp = Math.cos(pitch), y = p.y + 1.4 + (me.seat ? -0.12 : 0); c.position.set(p.x, y, p.z); c.lookAt(p.x - Math.sin(yaw) * cp, y + Math.sin(pitch), p.z - Math.cos(yaw) * cp); }
    if (still) me.heading = wrap(me.heading + wrap(yaw + Math.PI - me.heading) * (1 - Math.exp(-12 * dt)));
    // 네모의 긴 변이 늘 같은 화각이다. 정사각형은 그 사이
    const t = LONG[self ? 2 : 1] * wide / zoom * (rect.w === rect.h ? 0.86 : rect.h > rect.w ? 1 : rect.h / rect.w); c.fov = Math.min(150, Math.atan(t * innerHeight / rect.h) * 360 / Math.PI);
    c.setViewOffset(innerWidth, innerHeight, innerWidth / 2 - rect.x - rect.w / 2, innerHeight / 2 - rect.y - rect.h / 2, innerWidth, innerHeight);
    for (const b of [...npcs.list.map((n) => n.b), ...[...G.people.values()].map((e) => e.actor).filter(Boolean)]) { const q = b.root.position; b.u.uFade.value = damp(b.u.uFade.value, self && Math.hypot(q.x - c.position.x, q.z - c.position.z) < Math.max(0.55, arm - 0.2) ? 0 : 1, 9, dt); } // 카메라와 내 얼굴 사이에 선 사원은 비켜 준다
    me.actor.show(self); me.actor.u.uFade.value = 1; const now = (me.pose === 'sit' && me.seat ? '' : me.pose) || ''; if (now !== posing) { posing = now; for (const x of chips) x.b.setAttribute('aria-pressed', String(x.k === now)); }
  }
  const unsafe = () => { const s = G.state; return G.phone.on || isOpen() || !!s.chat || !!s.lifts.riding || !!G.boards.on || G.floor !== floor || G.me.prof !== prof || document.body.classList.contains('entering'); };

  /* 찍기 */
  async function shoot() {
    const now = performance.now(); if (!on || now - shotAt < 350) return; shotAt = now; const c = G.snap(rect); if (!c) return toast('지금은 찍을 수 없어요.');
    frame.classList.remove('go'); void frame.offsetWidth; frame.classList.add('go');
    try { const p = await photos.add(c, { floor: G.floor, room: G.state.room?.name || '정문 앞' }); if (prof === G.me.prof) thumb(p); say.textContent = '찍었어요. 사진첩에 넣었어요.'; if (!p.kept && !told) { told = true; toast('이 브라우저에는 사진을 저장할 수 없어서, 창을 닫으면 사진이 사라져요.', 6000); } } catch (e) { toast(e.message); G.sfx('error'); }
  }
  function thumb(p) { if (url) URL.revokeObjectURL(url); url = p ? URL.createObjectURL(p.blob) : ''; last = p || null; lastB.replaceChildren(p ? h('img', { src: url, alt: '' }) : icon('image')); lastB.setAttribute('aria-label', p ? '방금 찍은 사진 보기' : '사진첩'); }

  /* 글쇠와 휠: 걷기만 게임에 남기고 나머지는 여기서 쓴다 */
  function key(e) {
    if (!on || e.isComposing) return; if (G.phone.on) return off(); const c = e.code, b = document.activeElement, mine = el.contains(b) && b.tagName === 'BUTTON', eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (/^(Key[WASD]|Arrow|Shift|Tab)/.test(c) || e.ctrlKey || e.metaKey) return; if (e.key === 'Escape') { eat(); if (!poses.hidden) return setPoses(false); off(); return G.sfx('ui_close'); }
    if (c === 'Space' || /Enter$/.test(c)) { if (mine) return e.stopImmediatePropagation(); eat(); if (!e.repeat) shoot(); return; }
    e.stopImmediatePropagation(); if (e.repeat) return; if (c === 'KeyV') flip(); else if (/^(Equal|NumpadAdd)$/.test(c)) setZoom(zoom + 0.5); else if (/^(Minus|NumpadSubtract)$/.test(c)) setZoom(zoom - 0.5);
  }
  function wheel(e) { if (!on || isOpen()) return; e.preventDefault(); e.stopPropagation(); const d = e.deltaY * (e.deltaMode === 1 ? 33 : 1); if (poses.contains(e.target)) poses.scrollLeft += d + e.deltaX; else setZoom(zoom * Math.exp(-lim(d, -160, 160) * 0.0016) + (d < 0 ? 0.03 : -0.03)); }
  addEventListener('keydown', key, true); addEventListener('wheel', wheel, { capture: true, passive: false }); for (const n of ['down', 'kick']) G.net.on(n, () => { if (on) { off(); toast('연결이 끊겨서 카메라를 닫았어요.'); } });

  const lens = { cam, off };
  function open(front = false) {
    if (on || !G.me?.prof) return; if (G.boards.on) G.boards.stop(); on = true; floor = G.floor; prof = G.me.prof; posing = undefined; ratio = innerWidth > innerHeight ? '4:3' : '3:4'; G.release(); hud.classList.add('finding'); document.body.classList.add('finding'); el.hidden = false; layout(); thumb(null); flip(front);
    photos.local().then((l) => { if (on && !last && l[0]) thumb(l[0]); }); if (!hinted) { hinted = true; toast(hud.classList.contains('touch') ? '화면을 끌어 방향을 맞추고 가운데 단추로 찍어요.' : '화면을 끌어 방향을 맞추고 Space로 찍어요.', 3200); }
  }
  function off() { if (!on) return; on = false; setPoses(false); el.hidden = true; hud.classList.remove('finding'); document.body.classList.remove('finding'); frame.classList.remove('go'); if (el.contains(document.activeElement)) document.activeElement.blur(); G.release(); G.lend(null); thumb(null); }
  return { open, off, shoot, flip, get on() { return on; }, get self() { return self; }, get rect() { return rect; } };
}
