// 거울. 거울 뒤에 눈을 하나 더 두고 거울 테두리만 한 창으로 방을 다시 그린다. 그 창이 곧 거울이라 그림이 한 점도 버려지지 않는다.
// 한 번에 거울 하나만, 그것도 눈앞에 보일 때만 그린다. 화면과 사람이 가만히 있으면 쉬어 가며 그려서 그래픽 부담을 크게 줄인다.
import * as THREE from 'three';
import { MODE } from './materials.js';

const V3 = THREE.Vector3, geo = new THREE.PlaneGeometry(1, 1), FAR = 6.5, PICK_MS = 220, IDLE_MS = 450;
// 유리에 앉은 얼룩. 한 장을 그려 두고 거울마다 다른 데를 오려 쓴다. r 먼지와 뿌연 자국, g 걸레로 닦은 결, b 물방울 마른 자국, a 손자국
let dirt = null; function grime() {
  if (dirt) return dirt; const n = 512, px = new Uint8Array(n * n * 4); let sd = 7; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, T = Math.PI * 2;
  const layer = (k, fn) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.lineCap = 'round'; fn(g); const d = g.getImageData(0, 0, n, n).data; for (let i = 0; i < n * n; i++) px[i * 4 + k] = d[i * 4]; };
  const blob = (g, x, y, r, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  layer(0, (g) => { for (let i = 0; i < 46; i++) blob(g, R() * n, R() * n, 30 + R() * 80, 0.05 + R() * 0.12); for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(255,255,255,${0.12 + R() * 0.5})`; g.fillRect(R() * n, R() * n, R() < 0.85 ? 1 : 2, 1); } });
  layer(1, (g) => { for (let i = 0; i < 13; i++) { const x = R() * n, y = R() * n, r = 90 + R() * 190, a = R() * T, e = a + 0.7 + R() * 1.3; for (let j = 0; j < 26; j++) { g.strokeStyle = `rgba(255,255,255,${0.03 + R() * R() * 0.3})`; g.lineWidth = 0.6 + R() * 2.2; g.beginPath(); g.ellipse(x, y, r + j * 1.7, (r + j * 1.7) * 0.72, 0.4, a + R() * 0.12, e - R() * 0.25); g.stroke(); } } });
  layer(2, (g) => { for (let i = 0; i < 210; i++) { const x = R() * n, y = R() * n, r = 1.5 + R() * R() * 8; g.strokeStyle = `rgba(255,255,255,${0.2 + R() * 0.5})`; g.lineWidth = 0.7 + R() * 0.7; g.beginPath(); g.ellipse(x, y, r, r * (0.8 + R() * 0.5), R(), 0, T); g.stroke(); blob(g, x, y, r * 1.2, 0.16); } for (let i = 0; i < 12; i++) { const x = R() * n, y = R() * n * 0.7, l = 60 + R() * 170, q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, 'rgba(255,255,255,.04)'); q.addColorStop(1, 'rgba(255,255,255,.5)'); g.strokeStyle = q; g.lineWidth = 1 + R() * 1.6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + R() * 8 - 4, y + l / 2, x + R() * 6 - 3, y + l); g.stroke(); } });
  layer(3, (g) => { for (let i = 0; i < 7; i++) { const x = 40 + R() * (n - 80), y = 40 + R() * (n - 80), t = R() * 0.8 - 0.4; for (let j = 0; j < 4; j++) { if (R() < 0.25) continue; const u = x + (j - 1.5) * 13, v = y - [0, 7, 8, 2][j] * 1.4; g.save(); g.translate(u, v); g.rotate(t); blob(g, 0, 0, 9, 0.35); g.strokeStyle = 'rgba(255,255,255,.42)'; g.lineWidth = 0.7; for (let k = 1; k < 5; k++) { g.beginPath(); g.ellipse(0, k * 0.5, k * 1.15, k * 1.7, 0, 0, T); g.stroke(); } g.restore(); } } });
  dirt = new THREE.DataTexture(px, n, n); dirt.wrapS = dirt.wrapT = THREE.MirroredRepeatWrapping; dirt.magFilter = THREE.LinearFilter; dirt.minFilter = THREE.LinearMipmapLinearFilter; dirt.generateMipmaps = true; dirt.anisotropy = 4; dirt.needsUpdate = true; return dirt;
}
// 먼지, 닦은 결, 물 자국, 손자국의 세기
const GLASS = { wall: [0.8, 0.9, 0, 0.7], clean: [0.35, 0.6, 0, 0.25], wet: [0.6, 0.55, 1, 0.45], lift: [0.4, 0.7, 0, 1] };
// 아직 비친 적 없는 거울은 방이 흐릿하게 비친 듯한 회색이다. uR: 그림에서 거울이 차지하는 네모(왼쪽, 아래, 가로, 세로), uS: 그림판에서 쓴 만큼
const VERT = 'uniform vec2 uSize; varying vec2 vUv; varying vec3 vE; void main() { vUv = uv; vE = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz * vec3(uSize, 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const FRAG = `uniform sampler2D map, uG; uniform vec4 uR, uK; uniform vec2 uS, uSize, uAt; uniform float uOn, uDim; varying vec2 vUv; varying vec3 vE;
vec3 pic(vec2 q) { return texture2D(map, clamp(q, .002, .998) * uS).rgb; }
void main() {
  float y = vUv.y; vec2 p = (vUv - .5) * uSize, ed = uSize * .5 - abs(p); float e = min(ed.x, ed.y), cut = 1. - smoothstep(.028, .031, e); // cut: 가장자리를 비스듬히 깎은 자리
  vec4 g = texture2D(uG, vUv * uSize * .62 + uAt); float rim = 1. - smoothstep(.0, .3, e), low = 1. - smoothstep(.0, .5, ed.y + step(0., p.y));
  vec2 cr = max(.34 - ed, 0.) / .34; float film = uK.x * (g.r * (.4 + 1.1 * rim * rim) + dot(cr, cr) * dot(cr, cr) * (.1 + g.r * .5)) + uK.y * g.g * .62 + uK.z * g.b * (.5 + .5 * low) + uK.w * g.a * .5;
  vec3 v = normalize(vE - vec3(p, 0.)); vec3 c = mix(vec3(.47, .52, .54), vec3(.88, .91, .92), smoothstep(.0, .9, y));
  if (uOn > 0.) {
    vec2 u = vec2(1. - vUv.x, y) + vec2(sin(p.y * 5.3 + uAt.x * 9.), sin(p.x * 4.1 + uAt.y * 7.)) * .0011 + (g.rg - .2) * .0028; u += cut * vec2(ed.x < ed.y ? sign(p.x) : 0., ed.x < ed.y ? 0. : -sign(p.y)) * .03 / uSize; // 유리가 조금 울고, 깎은 자리에서는 꺾여 보인다
    vec2 q = (u - uR.xy) / uR.zw; c = mix(c, pic(q), uOn);
  }
  c = c * vec3(.87, .905, .905) + vec3(.032, .038, .04); c *= 1. - .1 * rim * rim; // 유리를 두 번 지난 빛은 살짝 푸르고 어둡다
  float s = p.x * .8 - p.y * .5 - vE.x * .5 + vE.y * .2 + .12, sh = smoothstep(.0, .22, s + .5) * smoothstep(.34, .1, s + .5) * .6 + smoothstep(.0, .05, s) * smoothstep(.12, .06, s) * .35; // 걸음을 옮기면 함께 미끄러지는 빛
  float slant = pow(1. - clamp(v.z, 0., 1.), 2.); c = mix(c, vec3(.86, .89, .9), clamp(film * (.4 + .5 * slant + .6 * sh) + sh * .2 + slant * .08, 0., .6));
  c = mix(c, c * (1.1 + .12 * sign(p.x - p.y)) + .045, cut); c += .3 * smoothstep(.0022, .0, abs(e - .0295)) * (.55 + .45 * sign(p.x - p.y)) + .1 * (1. - smoothstep(.0, .003, e));
  gl_FragColor = vec4(c * uDim, 1.);
}`;
// 거울 한 장. 앞이 +Z, 가운데가 원점. 어디에 붙이든(움직이는 엘리베이터에도) 제 자리를 스스로 안다. kind: GLASS 의 이름
let count = 0;
export function mirrorMesh(w, h, kind = 'wall') {
  const n = ++count, m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, toneMapped: false, uniforms: { map: { value: null }, uG: { value: grime() }, uK: { value: new THREE.Vector4(...(GLASS[kind] || GLASS.wall)) }, uAt: { value: new THREE.Vector2(n * 0.37 % 1, n * 0.61 % 1) }, uR: { value: new THREE.Vector4(0, 0, 1, 1) }, uS: { value: new THREE.Vector2(1, 1) }, uSize: { value: new THREE.Vector2(w, h) }, uOn: { value: 0 }, uDim: { value: 1 } } })); m.scale.set(w, h, 1); m.name = 'mirror'; m.userData.mirror = { w, h, at: -1e9 }; m.castShadow = false; return m;
}

// host: 게임의 {장면, 그리개, 카메라, 나, 사원들, 간부, 내려놓은 물건 things(), 시야를 재는 space(), 사람을 거울 쪽으로 돌려 세우는 데 쓰는 것들}
export function createMirrors({ scene, renderer, camera, me, people, hidden, npcs, reflect, things, space, lightAt }) {
  if (!renderer) return { tick() {}, floor() {}, set() {}, stats: { n: 0, ms: 0 } };
  const eye = new THREE.PerspectiveCamera(), C = new V3(), N = new V3(), X = new V3(), Y = new V3(), P = new V3(), Q = new V3(), E = new V3(), basis = new THREE.Matrix4(), cone = new THREE.Frustum(), pm = new THREE.Matrix4(), ball = new THREE.Sphere(new V3(), 0.95), stats = { n: 0, ms: 0, w: 0, h: 0 };
  const lastCamPos = new V3(1e9, 1e9, 1e9), lastCamQ = new THREE.Quaternion(), pickCamPos = new V3(1e9, 1e9, 1e9), pickCamQ = new THREE.Quaternion();
  let rt = null, list = [], cars = [], curFl = null, now = null, picked = null, pickAt = 0, last = 0, cost = 0, pace = 0.016, seen = 0, anyMoving = false, opt = { max: 512, k: 0.65, gap: 36, ms: 0, far: 26, off: false };
  // 화면에 바로 그릴 때와 똑같은 색으로 담는다. 그래야 재질을 새로 짓지 않아서 거울 앞에 처음 섰을 때 멈칫하지 않는다
  function target() { if (rt) return rt; rt = new THREE.WebGLRenderTarget(opt.max, opt.max, { samples: opt.ms, colorSpace: THREE.SRGBColorSpace, generateMipmaps: false, depthBuffer: true, stencilBuffer: false }); rt.isXRRenderTarget = true; rt.texture.internalFormat = 'RGBA8'; rt.scissorTest = true; return rt; }
  function drop() { rt?.dispose(); rt = null; if (now) now.material.uniforms.uOn.value = 0; now = null; picked = null; pickAt = 0; for (const m of list) m.material.uniforms.uOn.value = 0; }
  const place = (m) => { m.updateWorldMatrix(true, false); const e = m.matrixWorld.elements; C.set(e[12], e[13], e[14]); X.set(e[0], e[1], e[2]).normalize(); Y.set(e[4], e[5], e[6]).normalize(); N.set(e[8], e[9], e[10]).normalize(); };
  // 화면에서 가장 크게 보이는 거울. 등지고 섰거나, 화면 밖이거나, 벽 너머면 고르지 않는다
  function pick() {
    let best = null, bs = 0; cone.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const S = space();
    for (const m of list) { if (!m.parent || !shown(m)) continue; const { w, h } = m.userData.mirror; place(m); E.subVectors(camera.position, C); const d = E.dot(N), l = E.length(); if (d < 0.05 || l > FAR + (m === now ? 0.8 : 0)) continue; ball.center.copy(C); ball.radius = Math.hypot(w, h) / 2; if (!cone.intersectsSphere(ball)) continue;
      const s = w * h * d / (l * l * l) * (m === now ? 1.3 : 1); if (s <= bs) continue; let clear = m.userData.mirror.free; for (let i = -1; i < 2 && !clear; i++) { P.copy(C).addScaledVector(X, i * w * 0.42).addScaledVector(N, 0.1); clear = S.ray(camera.position.x, camera.position.y, camera.position.z, P.x, P.y, P.z, 0, 1.2) > 0.985; } if (clear) { best = m; bs = s; } } return best;
  }
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  // 거울에서 화면에 보이는 네모만 그린다. 바짝 다가서면 거울의 일부만 보이므로 그만큼 또렷해진다
  function part(m, out) {
    const { w, h } = m.userData.mirror, n = 6; let x0 = 9, y0 = 9, x1 = -9, y1 = -9; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { P.copy(C).addScaledVector(X, (i / n - 0.5) * w).addScaledVector(Y, (j / n - 0.5) * h).applyMatrix4(camera.matrixWorldInverse); if (P.z > -0.01) continue; P.applyMatrix4(camera.projectionMatrix); if (Math.abs(P.x) > 1.08 || Math.abs(P.y) > 1.08) continue; x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
    if (x1 < x0) return false; x0 = Math.max(0, x0 - 1); x1 = Math.min(n, x1 + 1); y0 = Math.max(0, y0 - 1); y1 = Math.min(n, y1 + 1); out.set(1 - x1 / n, y0 / n, (x1 - x0) / n, (y1 - y0) / n); return true;
  }
  // 사람은 그림 한 장이라 보는 눈마다 돌려 세워야 한다. 거울 속에서는 앞모습과 뒷모습도 다시 고른다. 돌려준 함수들이 원래대로 되돌린다
  function turn(back) {
    const o = eye.position, near = [], first = !me.actor?.root.visible, front = (p) => (p.x - C.x) * N.x + (p.z - C.z) * N.z > 0.05;
    anyMoving = Boolean(me.move || me.pose);
    for (const e of [me, ...people.values()]) { const a = e.actor; if (!a || e.disguise || (e !== me && (!a.root.visible || hidden.has(e.id))) || !front(a.pos)) continue; ball.center.set(a.pos.x, a.pos.y + 0.8, a.pos.z); ball.radius = 0.95; if (cone.intersectsSphere(ball)) near.push([e === me ? -1 : ball.center.distanceToSquared(C), e]); } near.sort((a, b) => a[0] - b[0]);
    for (const [, e] of near.slice(0, MODE.lite ? 6 : 16)) {
      if (e.move || e.pose) anyMoving = true;
      const a = e.actor, was = [a.root.visible, a.isBack, a.flip, a.flipTo, a.u.uFade.value], c = a.u.tint.value, y = a.shadow.position.y - 0.012; a.show(true); a.u.uFade.value = 1; a.update(0, o, y, e === me && first ? lightAt(me.pos.x, me.pos.z) : [c.r, c.g, c.b]); a.mesh.scale.x = Math.abs(a.mesh.scale.x) * a.aim; const h = e.hand, side = h && [h.root.visible, h.mat.depthTest, h.mesh.renderOrder, h.scale];
      if (h && !e.wb && !e.ph) { h.show(true); h.shadow.visible = false; h.scale = 1; h.mat.depthTest = true; h.mesh.renderOrder = 0; const dx = o.x - a.pos.x, dz = o.z - a.pos.z, l = Math.hypot(dx, dz) || 1, s = a.isBack ? -1 : 1, off = 0.27 * a.flipTo * s, z = a.isBack ? -0.05 : 0.07; h.place(a.pos.x + dz / l * off + dx / l * z, a.pos.y + (e.pose === 'sit' ? 0.62 : 0.55) + a.u.uHop.value, a.pos.z - dx / l * off + dz / l * z, o.x, o.z); h.shadow.visible = false; }
      back.push(() => { [, a.isBack, a.flip, a.flipTo, a.u.uFade.value] = was; a.show(was[0]); if (side) { h.root.visible = side[0]; h.mat.depthTest = side[1]; h.mesh.renderOrder = side[2]; h.scale = side[3]; } });
    }
    const face = (b) => { const p = b.root.position, r = b.root.rotation.y; b.root.rotation.y = Math.atan2(o.x - p.x, o.z - p.z); back.push(() => { b.root.rotation.y = r; }); };
    for (const e of npcs.list) if (e.ok && e.b.root.visible) { const u = e.b.u.uFade, k = u.value; u.value = 1; back.push(() => { u.value = k; }); face(e.b); } for (const b of things()) face(b);
  }
  const dimOf = (lm, on) => {
    const k = Math.max(lm[0], lm[1], lm[2]);
    // 공포 모드처럼 아주 어두울 때(k < 0.08)는 거울 유리를 어두운 스모키 톤으로 가라앉히고,
    // 손전등이 닿거나 평상시 밝기에서는 자연스럽게 반사가 보이게 한다
    if (k < 0.08) return on ? 0.12 + k * 2.5 : 0.045 + k * 1.6;
    return Math.min(1, Math.pow(k, 0.55) * (on ? 1.05 : 0.92));
  };
  let dimAt = 0;
  function syncDims(t) {
    if (t - dimAt < 260) return;
    dimAt = t;
    for (const m of list) {
      if (!m.parent || !shown(m)) continue;
      place(m);
      const u = m.material.uniforms;
      const lm = lightAt(C.x + N.x * 0.35, C.z + N.z * 0.35);
      u.uDim.value = dimOf(lm, u.uOn.value > 0);
    }
  }
  function draw(m) {
    const { w, h } = m.userData.mirror, u = m.material.uniforms; place(m); if (!part(m, u.uR.value)) return;
    const lm = lightAt(C.x + N.x * 0.4, C.z + N.z * 0.4); u.uDim.value = dimOf(lm, true);
    const R = u.uR.value, c = camera.position, d = Math.max(0.12, E.subVectors(c, C).dot(N));
    eye.position.copy(c).addScaledVector(N, -2 * d); eye.quaternion.setFromRotationMatrix(basis.makeBasis(P.copy(X).negate(), Y, Q.copy(N).negate())); eye.updateMatrixWorld(); // 거울 뒤에서 방을 내다보는 눈
    E.subVectors(C, eye.position); const ex = -E.dot(X), ey = E.dot(Y), l = ex - w / 2 + R.x * w, b = ey - h / 2 + R.y * h; eye.projectionMatrix.makePerspective(l, l + R.z * w, b + R.w * h, b, d, opt.far || 26); eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert(); cone.setFromProjectionMatrix(pm.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse));
    // 화면에 비치는 크기만큼만 그린다
    const t = target(), tall = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360)) / d * opt.k, W = Math.max(48, Math.min(opt.max, Math.round(R.z * w * tall))), H = Math.max(48, Math.min(opt.max, Math.round(R.w * h * tall))); stats.w = W; stats.h = H; t.viewport.set(0, 0, W, H); t.scissor.set(0, 0, W, H); u.uS.value.set(W / opt.max, H / opt.max);
    const back = [], off = (o) => { if (o.visible) { o.visible = false; back.push(() => { o.visible = true; }); } }; for (const q of list) off(q); for (const g of curFl?.lookGroups || []) off(g); if (reflect) for (const q of reflect.meshes) { const v = q.material.userData.refl; if (v) { const k = v.value; v.value = 0; back.push(() => { v.value = k; }); } }
    const was = renderer.getRenderTarget(), au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    turn(back); try { renderer.setRenderTarget(t); renderer.render(scene, eye); } finally { renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = au; for (const f of back.reverse()) f(); } u.map.value = t.texture;
  }
  return {
    stats,
    // 지금 층의 거울과 엘리베이터 거울. 엘리베이터 거울은 문 안쪽이라 벽에 가리는지 따지지 않는다
    floor(fl, more = cars) { curFl = fl; cars = more; for (const m of cars) m.userData.mirror.free = true; list = [...cars]; fl.group.traverse((o) => { if (o.name === 'mirror') list.push(o); }); picked = null; pickAt = 0; dimAt = 0; if (now && !list.includes(now)) { now.material.uniforms.uOn.value = 0; now = null; } },
    // max 그림판 한 변, k 화면에 견준 또렷함, gap 다음 장까지 쉬는 시간(ms), ms 계단 줄이기, far 반사 거리, off 끄기
    set(o) { const n = { ...opt, ...o }; if (n.off || n.max !== opt.max || n.ms !== opt.ms) drop(); opt = n; },
    // 한 프레임을 시작할 때마다. 앞 프레임의 카메라로 그리고, 사람들의 방향은 뒤이어 도는 갱신이 다시 맞춘다
    tick(dt) {
      const t = performance.now();
      syncDims(t);
      if (opt.off) return false;
      pace += (Math.min(0.2, dt) - pace) * 0.05;
      const camMoved = camera.position.distanceToSquared(pickCamPos) > 0.02 || Math.abs(camera.quaternion.dot(pickCamQ)) < 0.999;
      if (t - pickAt > PICK_MS || camMoved || (picked && !shown(picked))) {
        picked = pick(); pickAt = t; pickCamPos.copy(camera.position); pickCamQ.copy(camera.quaternion);
      }
      const m = picked;
      if (!m) { if (rt && t - seen > 15000) drop(); if (now) { now.material.uniforms.uOn.value = 0; now.userData.mirror.gone ||= t; now = null; } return false; }
      seen = t;
      const u = m.material.uniforms;
      const switched = m !== now;
      if (switched) { if (now) now.material.uniforms.uOn.value = 0; now = m; last = 0; u.uOn.value = 0; }
      const camChanged = switched || camera.position.distanceToSquared(lastCamPos) > 1e-5 || Math.abs(camera.quaternion.dot(lastCamQ)) < 0.99999;
      const slow = pace > 0.045 ? 240 : pace > 0.028 ? 110 : 0;
      const wait = !camChanged && !anyMoving && u.uOn.value > 0 ? Math.max(IDLE_MS, opt.gap) : Math.max(opt.gap, slow, cost * 4);
      if (t - last < wait) return false;
      last = t; lastCamPos.copy(camera.position); lastCamQ.copy(camera.quaternion);
      draw(m); u.uOn.value = 1; const ms = performance.now() - t; cost = cost ? cost * 0.8 + ms * 0.2 : ms; stats.ms = cost; stats.n++; return true;
    },
  };
}
