// 물건을 쌓아 두었다가 재질별로 한 덩어리로 합친다. 물건 코드는 전부 이 도구만 쓴다.
// 단위 m. y는 "바닥에서 물건 밑면까지" 높이. 앞쪽은 +Z.
import * as THREE from 'three';
import { material, parseMat, isGlass, isGlow, drawKind, patchLight, MODE } from './materials.js';
import { makeCanvas, CPU } from './textures.js';
import { mirrorMesh } from './mirror.js';
import { gradePixels } from './tone.js';

const M = THREE.Matrix4, V = THREE.Vector3; const _m = new M(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new V(), _s = new V(), _c = new THREE.Color();
// 가벼운·보통 모드에서는 둥근 것의 면 수를 줄이고, 아주 작은 부품은 반지름에 맞춰 면 수를 더 아낀다
const cap = (n, max, rad = 1) => {
  const rCap = !MODE.fine && rad < 0.025 ? 6 : !MODE.fine && rad < 0.06 ? 9 : max;
  const m = Math.min(max, rCap);
  return MODE.lite ? Math.min(n, Math.min(m, 8)) : MODE.fine ? Math.min(n, rad < 0.02 ? 10 : n) : Math.min(n, Math.round(m * 1.25));
};
const mat4 = (x, y, z, o = {}) => new M().compose(new V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), new V(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1));

// 모서리가 둥근 상자. 실제 가구는 모서리에 빛이 맺혀야 진짜처럼 보인다.
const boxCache = new Map();
function boxGeo(w, h, d, r = 0, seg = 1) {
  r = Math.min(r, w / 2, h / 2, d / 2); const k = [w, h, d, r, seg].map((v) => v.toFixed(4)).join(); if (boxCache.has(k)) return boxCache.get(k);
  let g;
  if (r <= 0.0005) g = new THREE.BoxGeometry(w, h, d);
  else {
    const n = seg * 2 + 1; g = new THREE.BoxGeometry(1, 1, 1, n, n, n).toNonIndexed(); const p = g.attributes.position, no = g.attributes.normal, box = new V(w / 2 - r, h / 2 - r, d / 2 - r), v = new V(), q = new V(), lin = (t, half) => { const i = Math.round((t + 0.5) * n); return i <= seg ? -half - r * Math.cos((i / seg) * Math.PI / 2) * 1 : half + r * Math.sin(((i - seg - 1) / seg) * Math.PI / 2); };
    for (let i = 0; i < p.count; i++) { v.set(lin(p.getX(i), box.x), lin(p.getY(i), box.y), lin(p.getZ(i), box.z)); q.set(Math.max(-box.x, Math.min(box.x, v.x)), Math.max(-box.y, Math.min(box.y, v.y)), Math.max(-box.z, Math.min(box.z, v.z))); v.sub(q); if (v.lengthSq() > 1e-12) v.normalize(); else v.fromBufferAttribute(no, i); no.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, q.x + v.x * r, q.y + v.y * r, q.z + v.z * r); }
  }
  // 재질 그림이 실제 크기로 깔리도록 UV를 m 단위로
  const g2 = g.index ? g.toNonIndexed() : g, p = g2.attributes.position, uv = g2.attributes.uv, a = new V(), b = new V(), c = new V();
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); b.sub(a); c.sub(a); b.cross(c); const nx = Math.abs(b.x), ny = Math.abs(b.y), nz = Math.abs(b.z); for (let j = i; j < i + 3; j++) { const x = p.getX(j), y = p.getY(j), z = p.getZ(j); if (ny >= nx && ny >= nz) uv.setXY(j, x, -z); else if (nx > nz) uv.setXY(j, z, y); else uv.setXY(j, x, y); } }
  boxCache.set(k, g2); return g2;
}
const uvScale = (g, u, v) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v); return g; };

// 그림판에서 가장 낮은 빈자리를 찾는다. sky 는 STEP 칸마다 어디까지 찼는지. 없으면 null
const STEP = 8; function seatOf(p, w, h) { const n = Math.ceil(w / STEP), N = p.sky.length, S = N * STEP; let best = null; for (let i = 0; i + n <= N; i++) { let y = 0; for (let j = i; j < i + n; j++) if (p.sky[j] > y) y = p.sky[j]; if (y + h <= S && (!best || y < best.y)) best = { x: i * STEP, y }; } return best; }

export class Batch {
  constructor() { this.parts = new Map(); this.stack = [new M()]; this.colliders = []; this.seats = []; this.acts = []; this.lights = []; this.dynamic = []; this.pages = []; this.sounds = []; this.movers = []; this.solid = true; this.S = 2048; this.fine = 0; this.tone = null; this.goods = false; } // tone 방의 색 한 벌(tone.js), goods 알록달록해도 되는 상품, S 그림판 한 변(px), fine 가까이서 볼 때 그림을 몇 배로 곱게 그리나(0 이면 화질대로)
  get top() { return this.stack[this.stack.length - 1]; }
  // 위치를 옮겨 놓고 fn 안에서 그린다
  at(x, y, z, ry, fn) { this.stack.push(this.top.clone().multiply(mat4(x, y, z, { ry }))); try { fn(this); } finally { this.stack.pop(); } return this; }
  tf(x, y, z, o, fn) { this.stack.push(this.top.clone().multiply(mat4(x, y, z, o))); try { fn(this); } finally { this.stack.pop(); } return this; }

  // 아무 도형. m은 지역 변환
  geo(name, g, m, tint) { const [k0, col] = parseMat(name); let kind = k0, k = 1; if (MODE.lite) { if (!g.boundingSphere) g.computeBoundingSphere(); [kind, k] = drawKind(k0, g.boundingSphere.radius); } material(kind); if (!this.parts.has(kind)) this.parts.set(kind, []); this.parts.get(kind).push({ g, m: m ? this.top.clone().multiply(m) : this.top.clone(), c: this.hue(k0, tint || col), k }); return this; }
  hue(kind, c) { return this.tone && c ? this.tone(kind, c, this.goods) : c; }
  // 상자: 밑면 가운데가 (x,y,z). o = {r 모서리 둥글기, seg, rx, ry, rz}
  box(name, w, h, d, x = 0, y = 0, z = 0, o = {}) {
    const big = Math.max(w, h, d);
    if (MODE.lite) o = { ...o, r: o.r > 0.05 && big >= 0.25 ? o.r : 0, seg: 1 };
    else if (!MODE.fine) o = { ...o, r: o.r > 0.022 && big >= 0.2 ? o.r : 0, seg: 1 };
    else o = { ...o, r: o.r > 0.012 && big >= 0.12 ? o.r : 0, seg: Math.min(o.seg || (o.r > 0.04 ? 2 : 1), 2) };
    const g = boxGeo(w, h, d, o.r || 0, o.seg || 1); return this.geo(name, g, mat4(x, y + h / 2, z, o));
  }
  // 원기둥: 밑면 가운데가 (x,y,z). 눕히려면 o.rz/rx = PI/2 (가운데 기준 회전)
  cyl(name, rTop, rBot, h, x = 0, y = 0, z = 0, o = {}) { const rMax = Math.max(rTop, rBot); const g = uvScale(new THREE.CylinderGeometry(rTop, rBot, h, cap(o.seg || 20, 9, rMax), 1, o.open || false, o.from || 0, o.arc || Math.PI * 2).toNonIndexed(), rMax * 6.28, h); return this.geo(name, g, mat4(x, y + h / 2, z, o)); }
  // 공: 가운데가 (x,y,z). o = {sx,sy,sz}
  ball(name, r, x = 0, y = 0, z = 0, o = {}) { const g = uvScale(new THREE.SphereGeometry(r, cap(o.seg || 18, 9, r), cap(o.segV || 12, 6, r), 0, Math.PI * 2, 0, o.cut || Math.PI).toNonIndexed(), r * 6, r * 3); return this.geo(name, g, mat4(x, y, z, o)); }
  ring(name, r, tube, x = 0, y = 0, z = 0, o = {}) { return this.geo(name, new THREE.TorusGeometry(r, tube, cap(o.segT || 8, 4, tube), cap(o.seg || 28, 12, r), o.arc || Math.PI * 2).toNonIndexed(), mat4(x, y, z, o)); }
  // 회전체: pts = [[반지름, 높이]...]
  lathe(name, pts, x = 0, y = 0, z = 0, o = {}) { let rMax = 0; for (const [a] of pts) if (a > rMax) rMax = a; return this.geo(name, new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), cap(o.seg || 24, 10, rMax)).toNonIndexed(), mat4(x, y, z, o)); }
  // 관: pts = [[x,y,z]...]
  tube(name, pts, r, o = {}) { const c = new THREE.CatmullRomCurve3(pts.map((p) => new V(...p)), o.closed || false, 'catmullrom', o.tension ?? 0.3); return this.geo(name, new THREE.TubeGeometry(c, o.n || pts.length * (MODE.fine ? 5 : 4), r, cap(o.seg || 8, 4, r), o.closed || false).toNonIndexed(), null); }
  // 눌러 뽑은 도형: pts=[[x,y]...] 를 z로 depth 만큼 (z 가운데)
  extrude(name, pts, depth, x = 0, y = 0, z = 0, o = {}) { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))), { depth, bevelEnabled: Boolean(o.bevel), bevelSize: o.bevel || 0, bevelThickness: o.bevel || 0, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, -depth / 2); return this.geo(name, g.index ? g.toNonIndexed() : g, mat4(x, y, z, o)); }
  // 판: 가운데가 (x,y,z), 앞이 +Z
  plane(name, w, h, x = 0, y = 0, z = 0, o = {}) { const g = new THREE.PlaneGeometry(w, h).toNonIndexed(); if (!o.uv01) uvScale(g, w, h); return this.geo(name, g, mat4(x, y, z, o)); }
  // 그림판: draw(ctx, 폭px, 높이px) 로 직접 그린 그림을 붙인다(간판, 화면, 책등, 포스터). o.glow=1 이면 스스로 빛난다
  decal(w, h, draw, x = 0, y = 0, z = 0, o = {}) {
    const ppm = (o.ppm || Math.min(420, 640 / Math.max(w, h))) * (this.fine || (MODE.fine ? 1 : MODE.lite ? 0.55 : 0.68)), S = this.S, top = this.fine ? S - 16 : 1000, pw = Math.max(8, Math.min(top, Math.round(w * ppm))), ph = Math.max(8, Math.min(top, Math.round(h * ppm))), glow = o.glow ? 1 : 0, pad = 4;
    let sh = null, pg = this.pages.find((p) => p.glow === glow && (sh = seatOf(p, pw + pad, ph + pad))); if (!pg) { const c = makeCanvas(S); pg = { c, g: c.getContext('2d', CPU), glow, sky: new Uint16Array(S / STEP), y: 0, geos: [] }; this.pages.push(pg); sh = seatOf(pg, pw + pad, ph + pad); }
    pg.sky.fill(sh.y + ph + pad, sh.x / STEP, sh.x / STEP + Math.ceil((pw + pad) / STEP)); pg.y = Math.max(pg.y, sh.y + ph + pad);
    const g = pg.g; g.save(); g.translate(sh.x + pad / 2, sh.y + pad / 2); g.beginPath(); g.rect(0, 0, pw, ph); g.clip(); draw(g, pw, ph); g.restore(); if (this.tone && !this.tone.raw && !glow) { try { const x = sh.x + pad / 2, y = sh.y + pad / 2, d = g.getImageData(x, y, pw, ph); gradePixels(d.data, this.tone, this.goods); g.putImageData(d, x, y); } catch { /* 점을 못 읽는 그림판은 색을 거르지 않고 그대로 쓴다 */ } }
    const q = new THREE.PlaneGeometry(w, h).toNonIndexed(), uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (sh.x + pad / 2 + uv.getX(i) * pw) / S, 1 - (sh.y + pad / 2 + (1 - uv.getY(i)) * ph) / S); pg.geos.push({ g: q, m: this.top.clone().multiply(mat4(x, y, z, o)), c: this.hue('paper', o.tint) }); return this;
  }

  // 거울: 가운데가 (x,y,z), 앞이 +Z. 합치지 않고 한 장씩 둔다 (world/mirror.js)
  mirror(w, h, x = 0, y = 0, z = 0, kind) { const g = new THREE.Group(); g.add(mirrorMesh(w, h, kind)); g.applyMatrix4(this.top.clone().multiply(mat4(x, y, z))); this.dynamic.push(g); return this; }
  // 움직이는 부품: make(q) 가 만든 덩어리를 지금 자리에 놓는다. 가까이 있는 동안 moving.js 가 run(g, s) 를 부른다. 돌려주는 값은 그 덩어리
  moving(make, run, o = {}) { const q = new Batch(); q.tone = this.tone; q.goods = this.goods; make(q); const g = q.build(), h = new THREE.Group(); g.traverse((m) => { m.castShadow = false; }); h.add(g); h.applyMatrix4(this.top); h.name = 'moving'; this.dynamic.push(h); const p = new V().setFromMatrixPosition(this.top); this.movers.push({ x: p.x, y: p.y, z: p.z, g, run, r: o.r || 14, ...o }); return g; }

  /* 놀이에 쓰는 정보 (위치는 자동으로 세계 좌표가 된다) */
  // 부딪히는 영역. h: 높이(이보다 높이 뛰면 넘는다, 1.6 이상이면 시야도 막는다)
  collide(w, d, x = 0, z = 0, o = {}) { const m = this.top; const c = new V(x, 0, z).applyMatrix4(m), dir = new V(1, 0, 0).transformDirection(m); this.colliders.push({ x: c.x, z: c.z, hw: w / 2, hd: d / 2, ry: Math.atan2(-dir.z, dir.x) + (o.ry || 0), y0: c.y + (o.y || 0), h: o.h ?? 1, glass: o.glass || false, wall: !!o.wall }); return this; }
  // 앉는 자리: 앉는 면 높이 y, 바라보는 방향 ry(0이면 +Z)
  seat(x, y, z, ry = 0) { const p = new V(x, y, z).applyMatrix4(this.top), d = new V(Math.sin(ry), 0, Math.cos(ry)).transformDirection(this.top); this.seats.push({ x: p.x, y: p.y, z: p.z, h: Math.atan2(d.x, d.z) }); return this; }
  // 할 일이 있는 곳: o = {label, type, r 반경, ...}
  act(x, z, o) { const p = new V(x, 0, z).applyMatrix4(this.top); this.acts.push({ r: 1.2, ...o, x: p.x, z: p.z }); return this; }
  light(x, y, z, o) { const p = new V(x, y, z).applyMatrix4(this.top); this.lights.push({ color: '#ffe2b8', power: 1, r: 3, ...o, x: p.x, y: p.y, z: p.z }); return this; }
  sound(name, x, z, o) { const p = new V(x, 0, z).applyMatrix4(this.top); this.sounds.push({ name, ...o, x: p.x, z: p.z }); return this; }
  // 움직이는 물체. make(group) 로 three 물체를 채운다
  dyn(x, y, z, ry, make) { const g = new THREE.Group(); g.applyMatrix4(this.top.clone().multiply(mat4(x, y, z, { ry }))); make(g); this.dynamic.push(g); return g; }

  // 재질별 한 덩어리로
  build() { const g = this.steps(); for (;;) { const r = g.next(); if (r.done) return r.value; } }
  *steps() {
    const group = new THREE.Group();
    for (const [kind, all] of this.parts) for (const list of split(all)) { yield; const mesh = new THREE.Mesh(merge(list, isGlow(kind) ? material(kind).userData.glow : 1, !isGlow(kind) && !isGlass(kind)), material(kind)); mesh.name = kind; const tiny = !MODE.fine && (kind.startsWith('leaf') || kind === 'paper' || kind === 'rubber' || kind === 'soil' || kind === 'stem'); const solid = !isGlass(kind) && !isGlow(kind) && !tiny; mesh.castShadow = solid; mesh.receiveShadow = !isGlow(kind); if (isGlass(kind)) mesh.renderOrder = 5; mesh.matrixAutoUpdate = false; group.add(mesh); }
    for (const p of this.pages) { yield; const src = trim(p), t = new THREE.CanvasTexture(src); t.userData = { w: src.width, h: src.height }; t.onUpdate = () => { t.onUpdate = null; src.width = src.height = 1; }; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MODE.lite ? 2 : 4; const m = p.glow ? new THREE.MeshBasicMaterial({ map: t, vertexColors: true, toneMapped: false }) : !MODE.fine ? new THREE.MeshLambertMaterial({ map: t, vertexColors: true, alphaTest: 0.35 }) : new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: 0.6, envMapIntensity: 0.7, alphaTest: 0.35 }); if (!p.glow) patchLight(m); m.polygonOffset = true; m.polygonOffsetFactor = 0; m.polygonOffsetUnits = -4; for (const list of split(p.geos)) { yield; const mesh = new THREE.Mesh(merge(list), m); mesh.name = 'decal'; mesh.receiveShadow = !p.glow; mesh.matrixAutoUpdate = false; group.add(mesh); } }
    for (const d of this.dynamic) group.add(d);
    return group;
  }
}
// 그림판에서 안 쓴 아래쪽을 잘라 낸다. 책등처럼 여러 권이 한 도형을 같이 쓰므로 도형마다 한 번만 고친다. 층마다 수십 MB 가 줄어든다
function trim(p) {
  const S = p.c.width, H = Math.min(S, Math.max(64, Math.ceil(p.y / 64) * 64)); if (H > S - 64) return p.c; const c = makeCanvas(S, H); c.getContext('2d', CPU).drawImage(p.c, 0, 0); p.c.width = p.c.height = 1;
  for (const g of new Set(p.geos.map((q) => q.g))) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (1 - uv.getY(i)) * S / H); } return c;
}
// 넓은 층을 구역으로 나눠 두면 안 보이는 방·쪽은 그리지 않는다(2층·3층 사무실 군집에서 큰 차이). 삼각형이 적은 재질은 나누지 않는다
const CELL_X = 12, CELL_Z = 10;
function split(list) {
  let n = 0; for (const { g } of list) n += g.attributes.position.count; if (n < (MODE.lite ? 16000 : 12000)) return [list]; const cells = new Map(), v = new V();
  for (const q of list) { const g = q.g; if (!g.boundingSphere) g.computeBoundingSphere(); v.copy(g.boundingSphere.center).applyMatrix4(q.m); const k = `${Math.round(v.x / CELL_X)},${Math.round(v.z / CELL_Z)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(q); } return [...cells.values()];
}
// 네모 하나는 삼각형 둘이라 꼭짓점 여섯 중 둘이 겹친다. 모양마다 한 번만 겹친 것을 찾아 둔다
const packed = new WeakMap();
function pack(g) {
  let r = packed.get(g); if (r && r.uv === g.attributes.uv) return r; const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color, N = p.count, use = [], idx = new Uint32Array(N), same = (a, b) => p.getX(a) === p.getX(b) && p.getY(a) === p.getY(b) && p.getZ(a) === p.getZ(b) && u.getX(a) === u.getX(b) && u.getY(a) === u.getY(b) && Math.abs(n.getX(a) - n.getX(b)) + Math.abs(n.getY(a) - n.getY(b)) + Math.abs(n.getZ(a) - n.getZ(b)) < 1e-4 && (!c || c.getX(a) === c.getX(b));
  for (let i = 0; i < N; i++) { let hit = -1; for (let j = use.length - 1; j >= Math.max(0, use.length - 8) && hit < 0; j--) if (same(use[j], i)) hit = j; if (hit < 0) { hit = use.length; use.push(i); } idx[i] = hit; } r = { use, idx, uv: u }; packed.set(g, r); return r;
}
const nm = new THREE.Matrix3();
// 가벼운 모드에는 반사가 없어서 검은 가구가 한 덩어리로 뭉개진다. 아주 어두운 색만 조금 올린다
const DARK = 0.075, FLOOR = 0.03; const lift = (c) => { const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; if (l >= DARK) return; const k = FLOOR * (1 - l / DARK); c.r += k; c.g += k; c.b += k * 1.08; };
export function merge(list, bright = 1, solid = false) {
  let n = 0, t = 0; for (const { g } of list) { const k = pack(g); n += k.use.length; t += k.idx.length; } const P = new Float32Array(n * 3), N = new Int8Array(n * 4), U = new Float32Array(n * 2), C = new Uint16Array(n * 4), I = n > 65535 ? new Uint32Array(t) : new Uint16Array(t); let o = 0, w = 0; const v = new V(), q16 = (x) => Math.max(0, Math.min(65535, Math.round(x * 65535)));
  for (const { g, m, c, k: gain = 1 } of list) {
    const p = g.attributes.position, q = g.attributes.normal, u = g.attributes.uv, vc = g.attributes.color, { use, idx } = pack(g); nm.getNormalMatrix(m); _c.set(c || '#ffffff'); if (solid && MODE.lite) lift(_c); for (let i = 0; i < idx.length; i++) I[w++] = o + idx[i];
    for (const i of use) { v.fromBufferAttribute(p, i).applyMatrix4(m); P[o * 3] = v.x; P[o * 3 + 1] = v.y; P[o * 3 + 2] = v.z; v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); N[o * 4] = Math.round(v.x * 127); N[o * 4 + 1] = Math.round(v.y * 127); N[o * 4 + 2] = Math.round(v.z * 127); U[o * 2] = u.getX(i); U[o * 2 + 1] = u.getY(i); const k = bright * gain; C[o * 4] = q16(_c.r * k * (vc ? vc.getX(i) : 1)); C[o * 4 + 1] = q16(_c.g * k * (vc ? vc.getY(i) : 1)); C[o * 4 + 2] = q16(_c.b * k * (vc ? vc.getZ(i) : 1)); C[o * 4 + 3] = 65535; o++; }
  }
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(P, 3)); b.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); b.setAttribute('uv', new THREE.BufferAttribute(U, 2)); b.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); b.setIndex(new THREE.BufferAttribute(I, 1)); b.computeBoundingSphere(); return b;
}
