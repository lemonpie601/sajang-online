// 부드러운 그늘과 창으로 드는 햇빛. 빛이 오는 쪽을 조금씩 바꿔 가며 그림자를 수십 번 찍어 바닥 그림 한 장에 고르게 쌓는다.
// 물건에 가까운 그림자는 또렷하고 멀어질수록 번진다. 층에 들어온 뒤 한두 번에 걸쳐 쌓고 나면 그림 한 장을 읽을 뿐이라 느린 컴퓨터에서도 그대로 보인다.
//   바닥 그림: r 천장 쪽이 얼마나 트였나(물건 밑과 구석이 어둡다), g 햇빛이나 달빛이 닿나
// 벽과 가구와 사람에게 드는 햇빛은 그림자를 한 번 찍은 것(LF.uSunD)을 재질마다 읽는다(materials.js 의 patchLight, actor.js).
import * as THREE from 'three';
import { LF, MODE, isGlass, isGlow } from './materials.js';

const V3 = THREE.Vector3, M4 = THREE.Matrix4, RAD = Math.PI / 180, PAD = 1; // PAD: 바닥 그림이 건물 밖으로 나간 만큼(building.js 의 aoTexture 와 같다)
// 해가 있는 쪽과 빛의 색. +x 동쪽, +z 남쪽. h 는 시(소수)
export function sunAt(ph, h) {
  if (ph === 'night') { const a = -32 * RAD, e = 36 * RAD; return { dir: new V3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), color: new THREE.Color('#9db6ff'), k: 1.1, blur: 2.6 }; }
  if (ph === 'dusk') { const am = h < 12, e = 15 * RAD, a = (am ? 58 : -58) * RAD; return { dir: new V3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), color: new THREE.Color(am ? '#ffd0a0' : '#ff9c5c'), k: 6, blur: 1.4 }; }
  const t = h >= 7 && h < 17 ? h : 10.5, a = (12 - t) * 15 * RAD * 0.9, e = (18 + 18 * Math.cos((t - 12) / 5 * Math.PI / 2)) * RAD; return { dir: new V3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), color: new THREE.Color('#ffe2b4'), k: 8.5, blur: 1.1 };
}
const QUAD = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const LAY = `varying vec2 vUv; uniform vec4 uBox; uniform sampler2D uA, uB; uniform mat4 uMa, uMb; uniform float uW, uSun; uniform vec2 uTx;
float lit(sampler2D d, vec4 q, float t) { vec3 p = q.xyz * .5 + .5; if (p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1.) return 1.; p.z -= .0012; vec2 g = p.xy / t - .5, f = fract(g); g = (floor(g) + .5) * t; vec4 s = step(p.z, vec4(texture2D(d, g).r, texture2D(d, g + vec2(t, 0.)).r, texture2D(d, g + vec2(0., t)).r, texture2D(d, g + t).r)); return mix(mix(s.x, s.y, f.x), mix(s.z, s.w, f.x), f.y); }
void main() { vec4 w = vec4(uBox.x + vUv.x * uBox.z, .012, uBox.y + (1. - vUv.y) * uBox.w, 1.); gl_FragColor = vec4(lit(uA, uMa * w, uTx.x), uSun > 0. ? lit(uB, uMb * w, uTx.y) : 0., 0., uW); }`;

export class Shade {
  constructor(renderer) {
    this.r = renderer; this.job = null; this.on = true; this.cast = new THREE.Scene(); this.cast.matrixWorldAutoUpdate = false; this.cam = new THREE.OrthographicCamera(); this.flat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false }); this.leaf = new Map(); this.stats = { n: 0, ms: 0 };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.u = { uBox: { value: new THREE.Vector4() }, uA: { value: null }, uB: { value: null }, uMa: { value: new M4() }, uMb: { value: new M4() }, uW: { value: 1 }, uSun: { value: 0 }, uTx: { value: new THREE.Vector2() } };
    this.quad = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: LAY, uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false })); this.quad.frustumCulled = false; this.lay = new THREE.Scene(); this.lay.add(this.quad); this.eye = new THREE.Camera();
  }
  small() { return MODE.lite || !!this.touch; } // 폰과 가장 낮은 화질에서는 적게 쌓는다
  depth(n) { const t = new THREE.WebGLRenderTarget(n, n, { depthTexture: new THREE.DepthTexture(n, n, THREE.UnsignedIntType), generateMipmaps: false }); t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter; return t; }
  // 이 층을 이 시각의 빛으로. 이미 쌓아 둔 층이면 그대로 쓴다
  floor(fl, ph, h) {
    this.fl = fl; const roof = !!fl.F.roof, s = sunAt(ph, h), key = `${ph}|${ph === 'day' ? Math.round(h * 3) : h < 12}`, has = !roof && !fl.F.basement; this.sun = has ? s : null; if (roof || !this.on) { this.lend(fl); return; }
    if (fl.shade?.key !== key) { this.drop(fl, fl.shade); this.start(fl, key, has ? s : null); } this.lend(fl);
  }
  // 이 층의 재질들이 읽을 햇빛을 갈아 끼운다. 되돌리는 함수를 준다 (CCTV 가 다른 층을 비출 때도 쓴다)
  lend(fl) { const was = KEYS.map((k) => LF[k].value), q = fl.shade; if (q?.worn && this.on) { LF.uFl.value = q.rt.texture; LF.uFlB.value = q.box; LF.uFlK.value = 1; } else { LF.uFl.value = LF.none; LF.uFlK.value = 0; } if (q?.sun && !q.sunPending && this.on) { LF.uSunD.value = q.map.depthTexture; LF.uSunM.value = q.m; LF.uSunC.value = q.c; LF.uSunV.value = q.sun.dir; } else LF.uSunC.value = NONE; return () => { KEYS.forEach((k, i) => { LF[k].value = was[i]; }); }; }
  start(fl, key, sun) {
    const lite = this.small(), k = lite ? 18 : MODE.fine ? 44 : 24, W = Math.round((fl.w + PAD * 2) * k), D = Math.round((fl.d + PAD * 2) * k), rt = new THREE.WebGLRenderTarget(W, D, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: lite ? 2 : 4 }); rt.texture.channel = 1;
    const q = (fl.shade = { key, rt, n: 0, N: lite ? 8 : MODE.fine ? 32 : 12, sun, sunPending: !!sun, map: null, box: new THREE.Vector4(-fl.w / 2 - PAD, -fl.d / 2 - PAD, fl.w + PAD * 2, fl.d + PAD * 2), m: new M4(), c: sun ? new V3(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.k) : NONE }); q.dispose = () => this.drop(fl, q); this.job = { fl, q, rnd: halton() };
    if (sun) q.map = this.depth(lite ? 768 : MODE.fine ? 2048 : 1024);
  }
  drop(fl, q) { if (!q) return; if (this.job?.q === q) this.job = null; for (const m of fl.group.children) if (m.userData.shade) { const u = m.userData.shade; u.uSh.value = 0; u.uSunF.value = NONE; if (m.material.aoMap === q.rt.texture) m.material.aoMap = u.was; } if (LF.uSunD.value === q.map?.depthTexture) { LF.uSunC.value = NONE; LF.uSunD.value = LF.none; } if (LF.uFl.value === q.rt.texture) { LF.uFl.value = LF.none; LF.uFlK.value = 0; } q.rt.dispose(); q.map?.depthTexture.dispose(); q.map?.dispose(); if (fl.shade === q) fl.shade = null; }
  // dir 쪽에서 내려다본 깊이를 찍는다. all 이면 천장까지(햇빛), 아니면 천장은 뺀다(천장 전등)
  shoot(fl, dir, to, all, out) {
    const c = this.cam, H = fl.tall || fl.h, f = fl.out ? 7 : 1.2, x0 = -fl.w / 2 - 1.2, x1 = fl.w / 2 + 1.2, y0 = -0.3, y1 = all ? H + 0.4 : H + 0.05, z0 = -fl.d / 2 - 1.2, z1 = fl.d / 2 + (fl.f === '1F' && all ? 7.5 : f); c.position.copy(dir).multiplyScalar(60); c.up.set(0, 0, Math.abs(dir.y) > 0.9 ? -1 : 0); if (!c.up.z) c.up.set(0, 1, 0); c.lookAt(0, 0, 0); c.updateMatrixWorld(); let ax = 9e9, ay = 9e9, az = 9e9, bx = -9e9, by = -9e9, bz = -9e9; const v = this._v ||= new V3();
    for (let i = 0; i < 8; i++) { v.set(i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0).applyMatrix4(c.matrixWorldInverse); if (v.x < ax) ax = v.x; if (v.y < ay) ay = v.y; if (v.z < az) az = v.z; if (v.x > bx) bx = v.x; if (v.y > by) by = v.y; if (v.z > bz) bz = v.z; } c.left = ax; c.right = bx; c.bottom = ay; c.top = by; c.near = -bz - 14; c.far = -az + 0.5; c.updateProjectionMatrix();
    out.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.swap(fl, all, () => { this.r.setRenderTarget(to); this.r.clear(); this.r.render(this.cast, c); });
  }
  // 그림자를 만드는 것만 남기고 재질을 단순한 것으로 바꿔 끼운 채 fn 을 부른다
  swap(fl, all, fn) {
    const back = [], g = fl.group, hide = (o) => { if (o.visible) { o.visible = false; back.push(() => { o.visible = true; }); } }; const go = (o) => { if (/^(moving|mirror|decal|screen-off|look)$/.test(o.name) || o.name.startsWith('floor-') || o === fl.shadeSkip) return hide(o); if (o === fl.ceiling && !all) return hide(o); if (o.isMesh) { if (isGlass(o.name) || isGlow(o.name) || o.material.transparent || (!o.castShadow && o.parent !== fl.ceiling)) return hide(o); const m = o.material; o.material = m.alphaTest ? this.leafy(m) : this.flat; back.push(() => { o.material = m; }); if (!o.visible) { o.visible = true; back.push(() => { o.visible = false; }); } } for (const q of o.children) go(q); };
    const r = this.r, was = r.getRenderTarget(), sm = r.shadowMap.enabled, au = r.shadowMap.autoUpdate, p = g.visible; r.shadowMap.autoUpdate = false; g.visible = true; go(g); g.updateMatrixWorld(); this.cast.children = [g]; try { fn(); } finally { this.cast.children = []; g.visible = p; for (const f of back.reverse()) f(); r.setRenderTarget(was); r.shadowMap.autoUpdate = au; } void sm;
  }
  leafy(m) { if (!this.leaf.has(m.map)) this.leaf.set(m.map, new THREE.MeshBasicMaterial({ map: m.map, alphaTest: m.alphaTest, side: THREE.DoubleSide, colorWrite: false })); return this.leaf.get(m.map); }
  // 남은 몫을 per 번만큼 쌓는다
  tick(per) {
    const j = this.job; if (!j || !j.fl.group.parent) return false; const t0 = performance.now(), { fl, q } = j;
    if (q.sunPending) { q.sunPending = false; this.shoot(fl, q.sun.dir, q.map, true, q.m); if (this.fl === fl) this.lend(fl); this.stats.n++; this.stats.ms = performance.now() - t0; return true; }
    const r = this.r, u = this.u, d = this._d ||= new V3(), X = this._x ||= new V3(), Y = this._y ||= new V3(), sd = this._s ||= new V3(), lite = this.small(); this.a ||= this.depth(lite ? 384 : MODE.fine ? 768 : 512); this.b ||= this.depth(lite ? 512 : MODE.fine ? 1024 : 768); u.uTx.value.set(1 / this.a.width, 1 / this.b.width);
    const wearAt = Math.min(6, q.N);
    for (let i = 0; i < per && q.n < q.N; i++) {
      const [x, y] = j.rnd(), wide = q.n % 5 > 2 ? 58 : 30, z = Math.acos(1 - x * (1 - Math.cos(wide * RAD))), p = y * Math.PI * 2; d.set(Math.sin(z) * Math.cos(p), Math.cos(z), Math.sin(z) * Math.sin(p)); this.shoot(fl, d, this.a, false, u.uMa.value);
      if (q.sun) { const e = q.sun.blur * RAD * Math.sqrt(x), s = q.sun.dir; X.set(s.z, 0, -s.x).normalize(); Y.crossVectors(s, X); sd.copy(s).addScaledVector(X, Math.sin(p) * e).addScaledVector(Y, Math.cos(p) * e).normalize(); this.shoot(fl, sd, this.b, true, u.uMb.value); }
      u.uA.value = this.a.depthTexture; u.uB.value = this.b.depthTexture; u.uSun.value = q.sun ? 1 : 0; u.uW.value = 1 / (q.n + 1); u.uBox.value.set(-fl.w / 2 - PAD, -fl.d / 2 - PAD, fl.w + PAD * 2, fl.d + PAD * 2); const was = r.getRenderTarget(), ac = r.autoClear, nextN = q.n + 1; r.autoClear = false; q.rt.texture.generateMipmaps = nextN === wearAt || nextN === q.N || (q.worn && (nextN & 7) === 0); r.setRenderTarget(q.rt); r.render(this.lay, this.eye); r.setRenderTarget(was); r.autoClear = ac; q.n = nextN;
    }
    // 몇 장만 쌓여도 바꿔 끼운다. 그 뒤로 점점 부드러워진다
    if (q.n >= wearAt && !q.worn) { q.worn = true; for (const m of fl.group.children) if (m.userData.shade) { const s = m.userData.shade; s.was = m.material.aoMap; m.material.aoMap = q.rt.texture; s.uSh.value = 1; s.uSunF.value = q.c; } if (this.fl === fl) this.lend(fl); }
    if (q.n >= q.N) { this.job = null; this.a.depthTexture.dispose(); this.a.dispose(); this.b.depthTexture.dispose(); this.b.dispose(); this.a = this.b = null; } this.stats.n++; this.stats.ms = performance.now() - t0; return true;
  }
}
const NONE = new V3(0, 0, 0), KEYS = ['uSunD', 'uSunM', 'uSunC', 'uSunV', 'uFl', 'uFlB', 'uFlK'];
// 고르게 흩어진 점들
function halton() { let i = 7; const h = (n, b) => { let f = 1, r = 0; while (n) { f /= b; r += f * (n % b); n = Math.floor(n / b); } return r; }; return () => [h(++i, 2), h(i, 3)]; }
