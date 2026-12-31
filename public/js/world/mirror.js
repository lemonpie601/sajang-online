// 거울. 거울 뒤에 눈을 하나 더 두고 거울 테두리만 한 창으로 방을 다시 그린다. 그 창이 곧 거울이라 그림이 한 점도 버려지지 않는다.
// 한 번에 거울 하나만, 그것도 눈앞에 보일 때만 그린다. 가벼운 화질에서는 작고 띄엄띄엄 그려서 그림 장치가 없는 컴퓨터에서도 비친다.
import * as THREE from 'three';
import { MODE } from './materials.js';

const V3 = THREE.Vector3, geo = new THREE.PlaneGeometry(1, 1), FAR = 11;
// 아직 비친 적 없는 거울은 방이 흐릿하게 비친 듯한 회색이다. uR: 그림에서 거울이 차지하는 네모(왼쪽, 아래, 가로, 세로), uS: 그림판에서 쓴 만큼
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const FRAG = `uniform sampler2D map; uniform vec4 uR; uniform vec2 uS, uSize; uniform float uOn, uDim; varying vec2 vUv;
void main() {
  float y = vUv.y, s = fract(vUv.x * .7 - y * .45); vec3 c = mix(vec3(.47, .52, .54), vec3(.88, .91, .92), smoothstep(.0, .9, y)) * (1. + .1 * smoothstep(.0, .02, s - .2) * smoothstep(.0, .02, .36 - s));
  if (uOn > 0.) { vec2 q = (vec2(1. - vUv.x, y) - uR.xy) / uR.zw; vec3 m = texture2D(map, clamp(q, .002, .998) * uS).rgb; c = mix(c * uDim, m * vec3(.955, .975, .968) + .012, uOn); } else c *= uDim;
  vec2 e = min(vUv, 1. - vUv) * uSize; c *= 1. + .16 * (1. - smoothstep(.0, .012, min(e.x, e.y))); // 가장자리를 깎은 유리에 맺히는 빛
  gl_FragColor = vec4(c, 1.);
}`;
// 거울 한 장. 앞이 +Z, 가운데가 원점. 어디에 붙이든(움직이는 엘리베이터에도) 제 자리를 스스로 안다
export function mirrorMesh(w, h) {
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, toneMapped: false, uniforms: { map: { value: null }, uR: { value: new THREE.Vector4(0, 0, 1, 1) }, uS: { value: new THREE.Vector2(1, 1) }, uSize: { value: new THREE.Vector2(w, h) }, uOn: { value: 0 }, uDim: { value: 1 } } })); m.scale.set(w, h, 1); m.name = 'mirror'; m.userData.mirror = { w, h, at: -1e9 }; m.castShadow = false; return m;
}

// host: 게임의 {장면, 그리개, 카메라, 나, 사원들, 간부, 내려놓은 물건 things(), 시야를 재는 space(), 사람을 거울 쪽으로 돌려 세우는 데 쓰는 것들}
export function createMirrors({ scene, renderer, camera, me, people, hidden, npcs, reflect, things, space, lightAt }) {
  if (!renderer) return { tick() {}, floor() {}, set() {}, stats: { n: 0, ms: 0 } };
  const eye = new THREE.PerspectiveCamera(), C = new V3(), N = new V3(), X = new V3(), Y = new V3(), P = new V3(), Q = new V3(), E = new V3(), basis = new THREE.Matrix4(), cone = new THREE.Frustum(), pm = new THREE.Matrix4(), ball = new THREE.Sphere(new V3(), 0.95), stats = { n: 0, ms: 0, w: 0, h: 0 };
  let rt = null, list = [], cars = [], now = null, last = 0, cost = 0, pace = 0.016, seen = 0, opt = { max: 1024, k: 1, gap: 0, ms: 4 };
  // 화면에 바로 그릴 때와 똑같은 색으로 담는다. 그래야 재질을 새로 짓지 않아서 거울 앞에 처음 섰을 때 멈칫하지 않는다
  function target() { if (rt) return rt; rt = new THREE.WebGLRenderTarget(opt.max, opt.max, { samples: opt.ms, colorSpace: THREE.SRGBColorSpace, generateMipmaps: false }); rt.isXRRenderTarget = true; rt.texture.internalFormat = 'RGBA8'; rt.scissorTest = true; return rt; }
  function drop() { rt?.dispose(); rt = null; if (now) now.material.uniforms.uOn.value = 0; now = null; for (const m of list) m.material.uniforms.uOn.value = 0; }
  const place = (m) => { m.updateWorldMatrix(true, false); const e = m.matrixWorld.elements; C.set(e[12], e[13], e[14]); X.set(e[0], e[1], e[2]).normalize(); Y.set(e[4], e[5], e[6]).normalize(); N.set(e[8], e[9], e[10]).normalize(); };
  // 화면에서 가장 크게 보이는 거울. 등지고 섰거나, 화면 밖이거나, 벽 너머면 고르지 않는다
  function pick() {
    let best = null, bs = 0; cone.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const S = space();
    for (const m of list) { if (!m.parent || !shown(m)) continue; const { w, h } = m.userData.mirror; place(m); E.subVectors(camera.position, C); const d = E.dot(N), l = E.length(); if (d < 0.05 || l > FAR + (m === now ? 1 : 0)) continue; ball.center.copy(C); ball.radius = Math.hypot(w, h) / 2; if (!cone.intersectsSphere(ball)) continue;
      const s = w * h * d / (l * l * l) * (m === now ? 1.3 : 1); if (s <= bs) continue; let clear = m.userData.mirror.free; for (let i = -1; i < 2 && !clear; i++) { P.copy(C).addScaledVector(X, i * w * 0.42).addScaledVector(N, 0.1); clear = S.ray(camera.position.x, camera.position.y, camera.position.z, P.x, P.y, P.z, 0, 1.2) > 0.985; } if (clear) { best = m; bs = s; } } return best;
  }
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  // 거울에서 화면에 보이는 네모만 그린다. 바짝 다가서면 거울의 일부만 보이므로 그만큼 또렷해진다
  function part(m, out) {
    const { w, h } = m.userData.mirror, n = 8; let x0 = 9, y0 = 9, x1 = -9, y1 = -9; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { P.copy(C).addScaledVector(X, (i / n - 0.5) * w).addScaledVector(Y, (j / n - 0.5) * h).applyMatrix4(camera.matrixWorldInverse); if (P.z > -0.01) continue; P.applyMatrix4(camera.projectionMatrix); if (Math.abs(P.x) > 1.08 || Math.abs(P.y) > 1.08) continue; x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
    if (x1 < x0) return false; x0 = Math.max(0, x0 - 1); x1 = Math.min(n, x1 + 1); y0 = Math.max(0, y0 - 1); y1 = Math.min(n, y1 + 1); out.set(1 - x1 / n, y0 / n, (x1 - x0) / n, (y1 - y0) / n); return true;
  }
  // 사람은 그림 한 장이라 보는 눈마다 돌려 세워야 한다. 거울 속에서는 앞모습과 뒷모습도 다시 고른다. 돌려준 함수들이 원래대로 되돌린다
  function turn(back) {
    const o = eye.position, near = [], first = !me.actor?.root.visible, front = (p) => (p.x - C.x) * N.x + (p.z - C.z) * N.z > 0.05;
    for (const e of [me, ...people.values()]) { const a = e.actor; if (!a || (e !== me && (!a.root.visible || hidden.has(e.id))) || !front(a.pos)) continue; ball.center.set(a.pos.x, a.pos.y + 0.8, a.pos.z); ball.radius = 0.95; if (cone.intersectsSphere(ball)) near.push([e === me ? -1 : ball.center.distanceToSquared(C), e]); } near.sort((a, b) => a[0] - b[0]);
    for (const [, e] of near.slice(0, MODE.lite ? 8 : 26)) {
      const a = e.actor, was = [a.root.visible, a.isBack, a.flip, a.flipTo, a.u.uFade.value], c = a.u.tint.value, y = a.shadow.position.y - 0.012; a.show(true); a.u.uFade.value = 1; a.update(0, o, y, e === me && first ? lightAt(me.pos.x, me.pos.z) : [c.r, c.g, c.b]); a.mesh.scale.x = Math.abs(a.mesh.scale.x) * a.aim; const h = e.hand, side = h && [h.root.visible, h.mat.depthTest, h.mesh.renderOrder, h.scale];
      if (h && !e.wb) { h.show(true); h.shadow.visible = false; h.scale = 1; h.mat.depthTest = true; h.mesh.renderOrder = 0; const dx = o.x - a.pos.x, dz = o.z - a.pos.z, l = Math.hypot(dx, dz) || 1, s = a.isBack ? -1 : 1, off = 0.27 * a.flipTo * s, z = a.isBack ? -0.05 : 0.07; h.place(a.pos.x + dz / l * off + dx / l * z, a.pos.y + (e.pose === 'sit' ? 0.62 : 0.55) + a.u.uHop.value, a.pos.z - dx / l * off + dz / l * z, o.x, o.z); h.shadow.visible = false; }
      back.push(() => { [, a.isBack, a.flip, a.flipTo, a.u.uFade.value] = was; a.show(was[0]); if (side) { h.root.visible = side[0]; h.mat.depthTest = side[1]; h.mesh.renderOrder = side[2]; h.scale = side[3]; } });
    }
    const face = (b) => { const p = b.root.position, r = b.root.rotation.y; b.root.rotation.y = Math.atan2(o.x - p.x, o.z - p.z); back.push(() => { b.root.rotation.y = r; }); };
    for (const e of npcs.list) if (e.ok) { const u = e.b.u.uFade, k = u.value; u.value = 1; back.push(() => { u.value = k; }); face(e.b); } for (const b of things()) face(b);
  }
  function draw(m) {
    const { w, h } = m.userData.mirror, u = m.material.uniforms; place(m); if (!part(m, u.uR.value)) return; const R = u.uR.value, c = camera.position, d = Math.max(0.12, E.subVectors(c, C).dot(N));
    eye.position.copy(c).addScaledVector(N, -2 * d); eye.quaternion.setFromRotationMatrix(basis.makeBasis(P.copy(X).negate(), Y, Q.copy(N).negate())); eye.updateMatrixWorld(); // 거울 뒤에서 방을 내다보는 눈
    E.subVectors(C, eye.position); const ex = -E.dot(X), ey = E.dot(Y), l = ex - w / 2 + R.x * w, b = ey - h / 2 + R.y * h; eye.projectionMatrix.makePerspective(l, l + R.z * w, b + R.w * h, b, d, 70); eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert(); cone.setFromProjectionMatrix(pm.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse));
    // 화면에 비치는 크기만큼만 그린다
    const t = target(), tall = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360)) / d * opt.k, W = Math.max(48, Math.min(opt.max, Math.round(R.z * w * tall))), H = Math.max(48, Math.min(opt.max, Math.round(R.w * h * tall))); stats.w = W; stats.h = H; t.viewport.set(0, 0, W, H); t.scissor.set(0, 0, W, H); u.uS.value.set(W / opt.max, H / opt.max);
    const back = [], off = (o) => { if (o.visible) { o.visible = false; back.push(() => { o.visible = true; }); } }; for (const q of list) off(q); if (reflect) for (const q of reflect.meshes) { const v = q.material.userData.refl; if (v) { const k = v.value; v.value = 0; back.push(() => { v.value = k; }); } }
    const was = renderer.getRenderTarget(); turn(back); try { renderer.setRenderTarget(t); renderer.render(scene, eye); } finally { renderer.setRenderTarget(was); for (const f of back.reverse()) f(); } u.map.value = t.texture;
  }
  return {
    stats,
    // 지금 층의 거울과 엘리베이터 거울. 엘리베이터 거울은 문 안쪽이라 벽에 가리는지 따지지 않는다
    floor(fl, more = cars) { cars = more; for (const m of cars) m.userData.mirror.free = true; list = [...cars]; fl.group.traverse((o) => { if (o.name === 'mirror') list.push(o); }); if (now && !list.includes(now)) { now.material.uniforms.uOn.value = 0; now = null; } },
    // max 그림판 한 변, k 화면에 견준 또렷함, gap 다음 장까지 쉬는 시간(ms), ms 계단 줄이기
    set(o) { const n = { ...opt, ...o }; if (n.max !== opt.max || n.ms !== opt.ms) drop(); opt = n; },
    // 한 프레임을 시작할 때마다. 앞 프레임의 카메라로 그리고, 사람들의 방향은 뒤이어 도는 갱신이 다시 맞춘다
    tick(dt) {
      pace += (Math.min(0.2, dt) - pace) * 0.05; const t = performance.now(), m = pick(); if (!m) { if (rt && t - seen > 20000) drop(); if (now) now.userData.mirror.gone ||= t; return; } seen = t;
      const u = m.material.uniforms; if (m !== now) { if (now) now.material.uniforms.uOn.value = 0; now = m; last = 0; u.uOn.value = 0; } const slow = pace > 0.05 ? 260 : pace > 0.03 ? 90 : 0; if (t - last < Math.max(opt.gap, slow, cost * 3)) return;
      last = t; const e = lightAt(C.x + N.x * 0.4, C.z + N.z * 0.4); u.uDim.value = Math.min(1, e[1] + 0.1); draw(m); u.uOn.value = 1; const ms = performance.now() - t; cost = cost ? cost * 0.8 + ms * 0.2 : ms; stats.ms = cost; stats.n++;
    },
  };
}
