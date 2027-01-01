// 사내폰 카메라의 뷰파인더: 사진·동영상 촬영과 3D 셀카봉 앞카메라를 다룬다.
// game.js 에서 빌리는 것: G.lens(시점을 맡은 쪽), G.lend(렌즈, 1 뒷카메라 | 2 앞카메라), G.turn(yaw, pitch), G.snap(네모) → canvas
import * as THREE from 'three';
import { h, isOpen, toast } from '../ui.js';
import { icon } from '../icons.js';
import { POSES } from '../shared.js';
import * as photos from './photos.js';

const RATIOS = { '3:4': 3 / 4, '4:3': 4 / 3, '1:1': 1 }, NAMES = Object.keys(RATIOS), LONG = [0, 0.74, 0.74]; // LONG: 긴 변 절반의 기울기(화각). 뒷카메라, 셀카봉 앞카메라
const FACE = 1.13, NEAR = 0.62;
const STICK_MIN = 0.95, STICK_DEF = 1.75, STICK_MAX = 2.65, STICK_STEP = 0.25; // 셀카봉 길이(m)
const MAX_REC_MS = 30_000, REC_FPS = 30, REC_LONG = 960;
const VIDEO_TYPES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];
const lim = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const pickVideoMime = () => (typeof MediaRecorder === 'undefined' ? '' : VIDEO_TYPES.find((t) => { try { return MediaRecorder.isTypeSupported(t); } catch { return false; } }) || '');

// 3D 셀카봉 메쉬: 손잡이 + 2단 신축 봉 + 거치대. +Z 축(0 → d)으로 뻗는다
function createStick() {
  const g = new THREE.Group(); g.visible = false;
  const dark = new THREE.MeshLambertMaterial({ color: '#1b1d23', emissive: '#0c0d10' });
  const ringM = new THREE.MeshLambertMaterial({ color: '#cfd4de', emissive: '#22262e' });
  const rod1M = new THREE.MeshLambertMaterial({ color: '#9ea5b3', emissive: '#1e2129' });
  const rod2M = new THREE.MeshLambertMaterial({ color: '#d8dde6', emissive: '#2a2e38' });
  const cyl = (r1, r2, len, seg = 10) => { const geo = new THREE.CylinderGeometry(r1, r2, len, seg); geo.rotateX(Math.PI / 2); return geo; };

  const grip = new THREE.Mesh(cyl(0.014, 0.016, 0.16), dark); grip.position.z = 0.08;
  const collar = new THREE.Mesh(cyl(0.017, 0.017, 0.013), ringM); collar.position.z = 0.164;
  const btnDot = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.01, 0.018), ringM); btnDot.position.set(0, 0.015, 0.11);
  const shaft1 = new THREE.Mesh(cyl(0.0068, 0.0082, 1), rod1M);
  const shaft2 = new THREE.Mesh(cyl(0.0048, 0.006, 1), rod2M);
  const joint = new THREE.Mesh(cyl(0.009, 0.009, 0.016), dark);
  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.018, 0.024), dark);
  for (const m of [grip, collar, btnDot, shaft1, shaft2, joint, clamp]) { m.frustumCulled = false; g.add(m); }

  const hand = new THREE.Vector3(), tip = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), WUP = new THREE.Vector3(0, 1, 0);
  function sync(cam, target, pos, seated, swayY) {
    fwd.copy(target).sub(cam.position).normalize();
    right.crossVectors(fwd, WUP);
    if (right.lengthSq() < 1e-4) right.set(1, 0, 0); else right.normalize();
    up.crossVectors(right, fwd).normalize();
    // 캐릭터 오른손(키 1.58m 기준 y≈0.52, 중심에서 0.20m 옆)에 손잡이를 밀착시키고, 끝점은 왼쪽 아래 구석으로 뺀다
    hand.set(
      pos.x - right.x * 0.20 - fwd.x * 0.06,
      pos.y + (seated ? 0.58 : 0.52) + swayY * 0.25,
      pos.z - right.z * 0.20 - fwd.z * 0.06,
    );
    tip.copy(cam.position).addScaledVector(fwd, 0.24).addScaledVector(up, -0.22).addScaledVector(right, -0.15);
    const d = hand.distanceTo(tip);
    if (d < 0.3) { g.visible = false; return; }
    g.visible = true;
    g.position.copy(hand);
    g.lookAt(tip);
    const start = 0.18, end = Math.max(start + 0.08, d - 0.02), span = end - start, mid = start + span * 0.48;
    const len1 = Math.max(0.04, mid - start), len2 = Math.max(0.04, end - mid + 0.02);
    shaft1.scale.set(1, 1, len1); shaft1.position.z = start + len1 / 2;
    joint.position.z = mid;
    shaft2.scale.set(1, 1, len2); shaft2.position.z = mid - 0.01 + len2 / 2;
    clamp.position.z = end;
  }
  return { group: g, sync };
}

export function createViewfinder(G) {
  const hud = document.querySelector('#hud');
  let on = false, self = false, mode = 'photo', ratio = '3:4', zoom = 1, stickLen = STICK_DEF, floor = '', prof = null;
  let rect = { x: 0, y: 0, w: 1, h: 1 }, size = '', arm = STICK_DEF, posing, shotAt = -1e9, url = '', last = null, told = false, hinted = false, walkT = 0;
  let rec = null, recTimer = 0, recStart = 0, recLast = 0, recCanvas = null, recCtx = null, recStream = null, recChunks = [], recPoster = null, recMime = '', recSaving = false;
  const stick = createStick();

  const btn = (ic, name, run, className = '', ...kids) => h('button', { type: 'button', className, 'aria-label': name, title: name, onclick: (e) => { if (e.detail) e.currentTarget.blur(); run(); } }, ic && icon(ic), ...kids);
  const room = h('div', { className: 'vfRoom' }), frame = h('div', { className: 'vfFrame' }, h('i', { className: 'vfFlash' })), say = h('p', { className: 'vh', role: 'status' });
  const recTime = h('span', { textContent: '00:00 / 00:30' }), recPill = h('div', { className: 'vfRec', hidden: true }, h('i', { className: 'vfDot' }), recTime);
  const photoM = h('button', { type: 'button', textContent: '사진', 'aria-pressed': 'true', onclick: (e) => { if (e.detail) e.currentTarget.blur(); setMode('photo'); } });
  const videoM = h('button', { type: 'button', textContent: '동영상', 'aria-pressed': 'false', onclick: (e) => { if (e.detail) e.currentTarget.blur(); setMode('video'); } });
  const modePill = h('div', { className: 'vfMode', role: 'group', 'aria-label': '촬영 모드' }, photoM, videoM);
  const ratioB = btn(null, '화면 비율', () => { if (rec) return; click(); ratio = NAMES[(NAMES.indexOf(ratio) + 1) % NAMES.length]; layout(); });
  const poseB = btn('mood', '표정과 동작', () => { click(); setPoses(poses.hidden); }, 'vfPose'), zoomT = h('output', { textContent: '1.0x' });
  const less = btn('minus', '축소', () => stepZoom(-1)), more = btn('plus', '확대', () => stepZoom(1));
  const shutter = btn(null, '사진 찍기', () => trigger(), 'vfShut'), flipB = btn('flip', '셀카봉 / 뒷카메라 바꾸기', () => flip());
  const lastB = btn('image', '사진첩', () => { if (rec) return; const p = last; click(); off(); G.phone.open('album', p ? { id: p.id, cam: true } : undefined); }, 'vfLast');
  const chips = Object.entries({ '': '기본', ...POSES }).map(([k, n]) => { const b = h('button', { type: 'button', textContent: n, onclick: (e) => { if (e.detail) e.currentTarget.blur(); pose(k); } }); return { k, b }; });
  const poses = h('div', { className: 'vfPoses', role: 'group', 'aria-label': '표정과 동작', hidden: true }, ...chips.map((c) => c.b));
  const el = h('section', { id: 'vf', 'aria-label': '카메라', hidden: true },
    room, frame, recPill,
    btn('close', '카메라 닫기 (Esc)', () => { off(); G.sfx('ui_close'); }, 'vfOff'),
    poses,
    h('div', { className: 'vfBar' },
      modePill,
      h('div', { className: 'vfSet' }, ratioB, h('div', { className: 'vfZoom', role: 'group', 'aria-label': '확대와 셀카봉 길이' }, less, zoomT, more), poseB),
      h('div', { className: 'vfMain' }, lastB, shutter, flipB)),
    say);
  hud.append(el);
  const click = () => G.sfx('ui_click'), seated = () => G.me.seat;

  /* 네모: 단추가 없는 자리(.vfRoom) 안에서 가장 크게 */
  function layout() {
    const W = innerWidth, H = innerHeight, side = W > H; el.classList.toggle('side', side); size = `${W}x${H}`;
    let r = room.getBoundingClientRect();
    if (r.width < 40 || r.height < 40) r = side ? { left: 20, top: 20, width: W - 200, height: H - 40 } : { left: 12, top: 60, width: W - 24, height: H - 236 };
    const a = RATIOS[ratio], w = Math.floor(Math.min(r.width, r.height * a)), ht = Math.floor(w / a);
    rect = { x: Math.round(r.left + (r.width - w) / 2), y: Math.round(r.top + (r.height - ht) / 2), w, h: ht };
    Object.assign(frame.style, { left: rect.x + 'px', top: rect.y + 'px', width: w + 'px', height: ht + 'px' });
    ratioB.textContent = ratio; ratioB.setAttribute('aria-label', `화면 비율 ${ratio}. 바꾸기`);
  }

  function syncZoomUI() {
    if (self) {
      zoomT.textContent = `${stickLen.toFixed(1)}m`;
      less.disabled = stickLen <= STICK_MIN + 1e-3;
      more.disabled = stickLen >= STICK_MAX - 1e-3;
      less.setAttribute('aria-label', '셀카봉 짧게'); less.title = '셀카봉 짧게';
      more.setAttribute('aria-label', '셀카봉 길게'); more.title = '셀카봉 길게';
    } else {
      zoomT.textContent = `${zoom.toFixed(1)}x`;
      less.disabled = zoom <= 1;
      more.disabled = zoom >= 3;
      less.setAttribute('aria-label', '축소'); less.title = '축소';
      more.setAttribute('aria-label', '확대'); more.title = '확대';
    }
  }
  function setZoom(z) { zoom = lim(Math.round(z * 20) / 20, 1, 3); syncZoomUI(); }
  function setStickLen(l) { stickLen = lim(Math.round(l * 20) / 20, STICK_MIN, STICK_MAX); syncZoomUI(); }
  function stepZoom(dir) { click(); if (self) setStickLen(stickLen + dir * STICK_STEP); else setZoom(zoom + dir * 0.5); }

  function setMode(m) {
    if (rec || mode === m) return;
    if (m === 'video' && (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function')) {
      toast('이 브라우저에서는 동영상 녹화를 지원하지 않아요.');
      return;
    }
    mode = m; click();
    photoM.setAttribute('aria-pressed', String(mode === 'photo'));
    videoM.setAttribute('aria-pressed', String(mode === 'video'));
    shutter.classList.toggle('vid', mode === 'video');
    shutter.setAttribute('aria-label', mode === 'video' ? '동영상 녹화 시작' : '사진 찍기');
    shutter.title = mode === 'video' ? '동영상 녹화 시작' : '사진 찍기';
    say.textContent = mode === 'video' ? '동영상 모드' : '사진 모드';
  }
  function setPoses(o) { poses.hidden = !o; poseB.setAttribute('aria-expanded', String(o)); }
  function pose(k) { const now = G.me.pose; if (k) { if (k !== now) G.setPose(k); } else if (now && !(seated() && now === 'sit')) G.setPose(now); }

  /* 앞카메라(셀카봉): 봉을 뻗을 자리가 있는 쪽으로 돈다 */
  const reach = (yaw, up = 0.35, len = stickLen) => {
    const p = G.me.pos, y = p.y + FACE;
    return len * G.state.space.ray(p.x, y, p.z, p.x - Math.sin(yaw) * len, y + up, p.z - Math.cos(yaw) * len, 0.14);
  };
  function roomy(yaw) {
    if (reach(yaw) >= NEAR) return yaw;
    for (let o = 0.08; o < 3.2; o += 0.08) for (const s of [o, -o]) if (reach(yaw + s) >= NEAR && (!seated() || Math.abs(wrap(yaw + s + Math.PI - G.me.seat.h)) < 1.5)) return yaw + s;
    return yaw;
  }
  function aside(yaw, dt) {
    const { space } = G.state, p = G.me.pos, x = Math.cos(yaw) * 0.46, z = -Math.sin(yaw) * 0.46;
    const side = (s) => space.ray(p.x, p.y + 1.1, p.z, p.x + x * s, p.y + 1.1, p.z + z * s, 0, 1);
    const d = (side(1) - side(-1)) * (1 - Math.exp(-9 * dt));
    if (Math.abs(d) < 1e-3) return; p.x += x * d; p.z += z * d; space.push(p, 0.24);
  }
  const syncProp = () => { if (on) G.phProp?.set(rec ? (self ? 'v' : 'r') : (self ? 's' : 'c')); };

  function flip(to = !self) {
    self = to; click(); setZoom(1); poseB.hidden = !self; if (!self) setPoses(false);
    el.classList.toggle('self', self); G.lend(lens, self ? 2 : 1);
    let { yaw, pitch } = G.state;
    if (self) {
      if (seated()) yaw = G.me.seat.h + Math.PI;
      for (const need of [stickLen * 0.85, NEAR]) {
        const o = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, ...(seated() ? [] : [1.8, -1.8, 2.5, -2.5, Math.PI])].find((q) => reach(yaw + q) >= need);
        if (o !== undefined) { yaw += o; break; }
      }
      pitch = -0.18; // 살짝 위에서 내려다보는 셀카봉 기본 각도
      arm = Math.max(0.45, reach(yaw));
    } else {
      stick.group.visible = false;
      pitch = lim(pitch, -0.4, 0.4);
    }
    syncZoomUI(); syncProp();
    G.turn(yaw, pitch); say.textContent = self ? '셀카봉 모드' : '뒷카메라';
  }

  /* 화면마다 한 번: 카메라 자리와 화각, 3D 셀카봉 동기화 */
  const lookAtPt = new THREE.Vector3();
  function cam(dt) {
    if (unsafe()) { off(); return; }
    if (size !== `${innerWidth}x${innerHeight}` && !rec) layout();
    const { camera: c, npcs, pitch, scene } = G.state, me = G.me, p = me.pos, still = !me.seat && !me.move;
    let { yaw } = G.state, wide = 1;
    walkT += dt;
    if (self) {
      if (scene && stick.group.parent !== scene) scene.add(stick.group);
      let elA = lim(0.12 - pitch * 0.9, -0.15, 0.82);
      if (me.seat) yaw = me.seat.h + Math.PI + lim(wrap(yaw + Math.PI - me.seat.h), -1.5, 1.5);
      yaw = roomy(yaw); G.turn(yaw, (0.12 - elA) / 0.9); if (still) aside(yaw, dt);
      const y = p.y + FACE - (me.seat ? 0.04 : 0);
      const far = lim(reach(yaw, Math.sin(elA) * stickLen, stickLen), 0.35, stickLen);
      arm = far < arm ? far : damp(arm, far, 5, dt);
      // 벽에 막혀 봉이 짧아졌을 때만 화각을 조금 넓혀 얼굴 크기를 유지한다
      wide = lim(stickLen / Math.max(0.45, arm), 1, 1.45);
      const moving = me.move ? (me.move === 2 ? 1.4 : 1) : 0;
      const swayY = moving ? Math.sin(walkT * 7.4) * 0.024 * moving : Math.sin(walkT * 1.7) * 0.004;
      const swayX = moving ? Math.cos(walkT * 3.7) * 0.015 * moving : Math.cos(walkT * 1.1) * 0.003;
      const cs = Math.cos(elA) * arm;
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      c.position.set(
        p.x - Math.sin(yaw) * cs + rx * swayX,
        y + Math.sin(elA) * arm + swayY,
        p.z - Math.cos(yaw) * cs + rz * swayX,
      );
      lookAtPt.set(p.x, y + (rect.w > rect.h ? 0.14 : 0.19) * Math.min(1.15, arm / 1.5), p.z);
      c.lookAt(lookAtPt);
      stick.sync(c, lookAtPt, p, Boolean(me.seat), swayY);
    } else {
      stick.group.visible = false;
      const cp = Math.cos(pitch), y = p.y + 1.4 + (me.seat ? -0.12 : 0);
      c.position.set(p.x, y, p.z);
      c.lookAt(p.x - Math.sin(yaw) * cp, y + Math.sin(pitch), p.z - Math.cos(yaw) * cp);
    }
    if (still) me.heading = wrap(me.heading + wrap(yaw + Math.PI - me.heading) * (1 - Math.exp(-12 * dt)));
    const zUse = self ? 1 : zoom;
    const t = LONG[self ? 2 : 1] * wide / zUse * (rect.w === rect.h ? 0.86 : rect.h > rect.w ? 1 : rect.h / rect.w);
    c.fov = Math.min(150, Math.atan(t * innerHeight / rect.h) * 360 / Math.PI);
    c.setViewOffset(innerWidth, innerHeight, innerWidth / 2 - rect.x - rect.w / 2, innerHeight / 2 - rect.y - rect.h / 2, innerWidth, innerHeight);
    for (const b of [...npcs.list.map((n) => n.b), ...[...G.people.values()].map((e) => e.actor).filter(Boolean)]) {
      const q = b.root.position;
      // 렌즈 코앞(0.42m 안)에 겹친 사람만 투명하게 처리해, 옆에 선 친구나 NPC가 셀카봉 각도 때문에 사라지지 않게 한다
      b.u.uFade.value = damp(b.u.uFade.value, self && Math.hypot(q.x - c.position.x, q.z - c.position.z) < 0.42 ? 0 : 1, 9, dt);
    }
    me.actor.show(self); me.actor.u.uFade.value = 1;
    const now = (me.pose === 'sit' && me.seat ? '' : me.pose) || '';
    if (now !== posing) { posing = now; for (const x of chips) x.b.setAttribute('aria-pressed', String(x.k === now)); }
  }

  /* 녹화 중인 매 프레임(draw 직후)에 뷰파인더 영역만 2D 캔버스로 복사한다 */
  function afterDraw() {
    if (!rec || rec.state !== 'recording' || !recCtx) return;
    const now = performance.now();
    if (now - recLast < 1000 / REC_FPS - 2) return;
    recLast = now;
    const dom = G.state.renderer?.domElement;
    if (!dom || !dom.width || !dom.height) return;
    const sx = rect.x * (dom.width / innerWidth), sy = rect.y * (dom.height / innerHeight);
    const sw = rect.w * (dom.width / innerWidth), sh = rect.h * (dom.height / innerHeight);
    recCtx.drawImage(dom, sx, sy, sw, sh, 0, 0, recCanvas.width, recCanvas.height);
    if (!recPoster) {
      recPoster = 'pending';
      recCanvas.toBlob((b) => { recPoster = b || null; }, 'image/jpeg', 0.82);
    }
  }

  const unsafe = () => { const s = G.state; return G.phone.on || isOpen() || !!s.chat || !!s.lifts.riding || !!G.boards.on || G.floor !== floor || G.me.prof !== prof || document.body.classList.contains('entering'); };

  /* 사진 찍기 & 동영상 녹화 */
  function trigger() {
    if (mode === 'video') { if (rec) stopRec(); else startRec(); }
    else shoot();
  }

  async function shoot() {
    const now = performance.now(); if (!on || now - shotAt < 350) return; shotAt = now;
    const c = G.snap(rect); if (!c) return toast('지금은 찍을 수 없어요.');
    G.phProp?.snap();
    frame.classList.remove('go'); void frame.offsetWidth; frame.classList.add('go');
    try {
      const p = await photos.add(c, { floor: G.floor, room: G.state.room?.name || '정문 앞' });
      if (prof === G.me.prof) thumb(p);
      say.textContent = '찍었어요. 사진첩에 넣었어요.';
      if (!p.kept && !told) { told = true; toast('이 브라우저에는 사진을 저장할 수 없어서, 창을 닫으면 사진이 사라져요.', 6000); }
    } catch (e) { toast(e.message); G.sfx('error'); }
  }

  function startRec() {
    if (!on || rec || recSaving) return;
    if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') {
      return toast('이 브라우저에서는 동영상 녹화를 지원하지 않아요.');
    }
    const scale = Math.min(1.5, REC_LONG / Math.max(rect.w, rect.h));
    const rw = Math.max(64, Math.round(rect.w * scale) & ~1);
    const rh = Math.max(64, Math.round(rect.h * scale) & ~1);
    recCanvas = document.createElement('canvas'); recCanvas.width = rw; recCanvas.height = rh;
    recCtx = recCanvas.getContext('2d', { alpha: false });
    recMime = pickVideoMime();
    recChunks = []; recPoster = null; recLast = 0;

    const vStream = recCanvas.captureStream(REC_FPS);
    const tracks = [...vStream.getVideoTracks()];
    const aStream = G.audio?.stream?.();
    if (aStream) for (const t of aStream.getAudioTracks()) tracks.push(t);
    recStream = new MediaStream(tracks);

    try {
      rec = new MediaRecorder(recStream, { ...(recMime ? { mimeType: recMime } : {}), videoBitsPerSecond: 1_800_000 });
    } catch {
      for (const t of vStream.getVideoTracks()) t.stop();
      recStream = null; recCanvas = null; recCtx = null;
      return toast('동영상 녹화를 시작하지 못했어요.');
    }
    rec.ondataavailable = (e) => { if (e.data?.size) recChunks.push(e.data); };
    const meta = { floor: G.floor, room: G.state.room?.name || '정문 앞', w: rw, h: rh, prof: G.me.prof };
    rec.onstop = async () => {
      const dur = Math.max(1, (performance.now() - recStart) / 1000);
      const mime = rec?.mimeType || recMime || 'video/webm';
      const chunks = recChunks;
      for (const t of vStream.getVideoTracks()) t.stop();
      clearInterval(recTimer); recTimer = 0; rec = null; recStream = null;
      setRecUI(false);
      const blob = new Blob(chunks, { type: mime });
      if (blob.size < 100) { recCanvas = null; recCtx = null; return; }
      recSaving = true;
      try {
        let poster = recPoster instanceof Blob ? recPoster : null;
        if (!poster && recCanvas) poster = await new Promise((ok) => recCanvas.toBlob((b) => ok(b), 'image/jpeg', 0.82));
        const p = await photos.addVideo(blob, poster, { floor: meta.floor, room: meta.room, w: meta.w, h: meta.h, dur, mime });
        if (meta.prof === G.me.prof && on) thumb(p);
        say.textContent = '동영상을 저장했어요. 사진첩에서 볼 수 있어요.';
        toast(`동영상(${Math.round(dur)}초)을 사진첩에 저장했어요.`, 3500);
        G.sfx('success');
      } catch (e) { toast(e.message || '동영상을 저장하지 못했어요.'); G.sfx('error'); }
      finally { recSaving = false; recCanvas = null; recCtx = null; recPoster = null; recChunks = []; }
    };

    recStart = performance.now();
    // 0번 프레임이 검게 비지 않도록 녹화 시작 직전에 현재 프레임을 한 번 그려 둔다
    const dom = G.state.renderer?.domElement;
    if (dom && dom.width && dom.height) {
      recCtx.drawImage(dom, rect.x * (dom.width / innerWidth), rect.y * (dom.height / innerHeight), rect.w * (dom.width / innerWidth), rect.h * (dom.height / innerHeight), 0, 0, rw, rh);
    }
    rec.start(250);
    G.sfx('ui_click');
    setRecUI(true);
    recTime.textContent = `00:00 / ${mmss(MAX_REC_MS)}`;
    recTimer = setInterval(() => {
      const ms = performance.now() - recStart;
      recTime.textContent = `${mmss(ms)} / ${mmss(MAX_REC_MS)}`;
      if (ms >= MAX_REC_MS) stopRec();
    }, 200);
    say.textContent = '녹화를 시작했어요.';
  }

  function stopRec() {
    if (!rec || rec.state === 'inactive') return;
    clearInterval(recTimer); recTimer = 0;
    try { rec.stop(); } catch {}
    G.sfx('ui_click');
  }

  function setRecUI(active) {
    shutter.classList.toggle('rec', active);
    shutter.setAttribute('aria-label', active ? '녹화 멈추기' : mode === 'video' ? '동영상 녹화 시작' : '사진 찍기');
    shutter.title = active ? '녹화 멈추기' : mode === 'video' ? '동영상 녹화 시작' : '사진 찍기';
    recPill.hidden = !active;
    ratioB.disabled = active;
    photoM.disabled = active;
    videoM.disabled = active;
    lastB.disabled = active;
    frame.classList.toggle('rec', active);
    syncProp();
  }

  function thumb(p) {
    if (url) URL.revokeObjectURL(url);
    const imgBlob = p?.kind === 'video' ? p.poster : p?.blob;
    url = imgBlob ? URL.createObjectURL(imgBlob) : '';
    last = p || null;
    lastB.replaceChildren(url ? h('img', { src: url, alt: '' }) : icon(p?.kind === 'video' ? 'film' : 'image'));
    if (p?.kind === 'video') lastB.append(h('span', { className: 'vfPlay', textContent: '▶' }));
    lastB.setAttribute('aria-label', p ? (p.kind === 'video' ? '방금 찍은 동영상 보기' : '방금 찍은 사진 보기') : '사진첩');
  }

  /* 글쇠와 휠: 걷기만 게임에 남기고 나머지는 여기서 쓴다 */
  function key(e) {
    if (!on || e.isComposing) return;
    if (G.phone.on) return off();
    const c = e.code, b = document.activeElement, mine = el.contains(b) && b.tagName === 'BUTTON', eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (/^(Key[WASD]|Arrow|Shift|Tab)/.test(c) || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape') { eat(); if (rec) return stopRec(); if (!poses.hidden) return setPoses(false); off(); return G.sfx('ui_close'); }
    if (c === 'Space' || /Enter$/.test(c)) { if (mine) return e.stopImmediatePropagation(); eat(); if (!e.repeat) trigger(); return; }
    e.stopImmediatePropagation(); if (e.repeat) return;
    if (c === 'KeyV') flip();
    else if (c === 'KeyR' && !rec) setMode(mode === 'photo' ? 'video' : 'photo');
    else if (/^(Equal|NumpadAdd)$/.test(c)) stepZoom(1);
    else if (/^(Minus|NumpadSubtract)$/.test(c)) stepZoom(-1);
  }
  function wheel(e) {
    if (!on || isOpen()) return;
    e.preventDefault(); e.stopPropagation();
    const d = e.deltaY * (e.deltaMode === 1 ? 33 : 1);
    if (poses.contains(e.target)) poses.scrollLeft += d + e.deltaX;
    else if (self) setStickLen(stickLen + (d < 0 ? -0.15 : 0.15));
    else setZoom(zoom * Math.exp(-lim(d, -160, 160) * 0.0016) + (d < 0 ? 0.03 : -0.03));
  }
  addEventListener('keydown', key, true);
  addEventListener('wheel', wheel, { capture: true, passive: false });
  for (const n of ['down', 'kick']) G.net.on(n, () => { if (on) { off(); toast('연결이 끊겨서 카메라를 닫았어요.'); } });

  const lens = { cam, off, afterDraw };
  function open(front = false) {
    if (on || !G.me?.prof) return;
    if (G.boards.on) G.boards.stop();
    on = true; floor = G.floor; prof = G.me.prof; posing = undefined;
    ratio = innerWidth > innerHeight ? '4:3' : '3:4';
    G.release(); hud.classList.add('finding'); document.body.classList.add('finding');
    el.hidden = false; layout(); thumb(null); flip(front);
    photos.local().then((l) => { if (on && !last && l[0]) thumb(l[0]); });
    if (!hinted) {
      hinted = true;
      toast(hud.classList.contains('touch')
        ? '사진·동영상을 고르고 찍어요. 셀카봉 모드에서 봉 길이도 조절할 수 있어요.'
        : 'Space로 찍고 R로 사진/동영상을 바꿔요. 셀카봉 모드에서 휠로 봉 길이를 조절해요.', 3800);
    }
  }
  function off() {
    if (!on) return;
    if (rec) stopRec();
    on = false; setPoses(false);
    stick.group.visible = false;
    stick.group.parent?.remove(stick.group);
    el.hidden = true; hud.classList.remove('finding'); document.body.classList.remove('finding');
    frame.classList.remove('go', 'rec');
    if (el.contains(document.activeElement)) document.activeElement.blur();
    G.release(); G.lend(null); thumb(null);
    G.phProp?.set(G.phone?.on ? 'p' : null);
  }
  return { open, off, shoot, flip, setMode, get on() { return on; }, get self() { return self; }, get rect() { return rect; }, get recording() { return Boolean(rec); } };
}
