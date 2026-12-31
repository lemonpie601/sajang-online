// 가구와 소품 모음 C: 스스로 움직이거나, 만지면 움직이는 것.
// 움직이지 않는 부분은 b 에 그대로 쌓고, 움직이는 부분만 b.moving 으로 뺀다. run(g, s) 의 s 는 moving.js 를 본다.
// 자리는 되도록 시각 s.t 로만 정한다(모두가 같은 모습). 만진 뒤의 흔들림은 저마다 계산하고, 끝나면 다시 시각을 따라간다.
import * as THREE from 'three';
import { material, patchLight, MODE } from './materials.js';
import { makeCanvas, rng } from './textures.js';

const PI = Math.PI, TAU = PI * 2, HP = PI / 2, sin = Math.sin, cos = Math.cos, exp = Math.exp, V3 = THREE.Vector3, V4 = THREE.Vector4;
const FONT = '"Pretendard Variable", Pretendard, "Noto Sans KR", "WenQuanYi Zen Hei", sans-serif';
const EBONY = 'timber:#2b2b2e', BLACK = 'gloss:#17181b', CHROME = 'chrome:#d4d7da', STEEL = 'metal:#c4c8cd', BRASS = 'metal:#b8935a';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, u) => a + (b - a) * u, smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const txt = (g, s, x, y, px, col, w = 800, a = 'center') => { g.font = `${w} ${px}px ${FONT}`; g.fillStyle = col; g.textAlign = a; g.textBaseline = 'middle'; g.fillText(s, x, y); };
const plate = (b, w, h, s, x, y, z, o = {}) => b.decal(w, h, (g, W, H) => { g.fillStyle = o.bg || '#17181b'; g.fillRect(0, 0, W, H); const L = s.split('\n'); L.forEach((t, i) => txt(g, t, W / 2, H * (i + 0.54) / L.length, H / L.length * (i ? 0.42 : 0.56), o.fg || '#e9ebee', i ? 600 : 800)); }, x, y, z, { ppm: 700, ...o });
// 한 번만 만드는 것 (재질, 그림)
const kept = new Map(), once = (k, f) => { if (!kept.has(k)) kept.set(k, f()); return kept.get(k); };
const picture = (k, w, h, draw) => once('pic' + k, () => { const c = makeCanvas(w, h); draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });
const coat = (k, map, r = 0.5) => once('coat' + k, () => patchLight(MODE.lite ? new THREE.MeshLambertMaterial({ map }) : new THREE.MeshStandardMaterial({ map, roughness: r, envMapIntensity: 0.8 })));
// 가벼운 모드에서도 둥글어야 하는 회전체 (b.lathe 는 열 각으로 줄인다)
const turned = (q, m, pts, x, y, z, seg = 40, rot) => { const g = new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), MODE.lite ? Math.min(seg, 24) : seg).toNonIndexed(), k = new THREE.Matrix4().makeTranslation(x, y, z); return q.geo(m, g, rot ? k.multiply(new THREE.Matrix4().makeRotationX(rot)) : k); };
// 움직이는 것은 그림자를 드리우지 않으니 바닥에 흐린 그늘을 깔아 준다
const shade = (g, w, d, y = 0.004, a = 0.5) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), once('shade' + a, () => new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: a, depthWrite: false, toneMapped: false, map: picture('shade', 64, 64, (c) => { const r = c.createRadialGradient(32, 32, 12, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.55, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); }) }))); m.rotation.x = -HP; m.position.y = y; m.renderOrder = 1; g.add(m); return m; };
const glowMat = () => new THREE.MeshBasicMaterial({ toneMapped: false });

/* ---------- 시계 ---------- */
// 초침은 1초에 한 칸, 살짝 넘쳤다가 멈춘다
const tick = (t) => { const f = t % 1; return Math.floor(t) + (f < 0.05 ? f / 0.05 * 1.25 : f < 0.13 ? 1.25 - (f - 0.05) / 0.08 * 0.25 : 1) - 1; };
// 벽시계 바늘. 원점은 시계 한가운데, z 는 글자판 바로 앞. 소리는 2.5m 안에서만
export function clockHands(b, r, z, { sound = 'clock_tick', near = 2.5, gain = 0.8, second = true, col = 'paint:#26282a' } = {}) {
  const hand = (w, L, dz, c, run, o) => b.at(0, 0, z + dz, 0, () => b.moving((q) => q.box(c, w, L * 1.15, 0.002, 0, -L * 0.155, 0), run, { r: 18, ...o })); let last = -1;
  hand(0.011, r * 0.5, 0, col, (g, s) => { g.rotation.z = -s.t / 43200 * TAU; }); hand(0.007, r * 0.76, 0.002, col, (g, s) => { g.rotation.z = -s.t / 3600 * TAU; });
  if (second) hand(0.003, r * 0.8, 0.004, 'paint:#b8322f', (g, s) => { g.rotation.z = -tick(s.t) / 60 * TAU; const k = Math.floor(s.t); if (k !== last) { if (last >= 0 && s.d < near) s.audio.play(sound, { x: s.x, z: s.z, gain: gain * (1.15 - s.d / near) }); last = k; } }, { r: 12 });
}

// 안내 데스크 종의 단추. 종의 나머지는 receptionDesk 에 있다
export function bellButton(b) {
  b.moving((q) => { q.cyl('chrome:#c9ced4', 0.004, 0.004, 0.016, 0, 0.038, 0, { seg: 8 }); q.ball('chrome:#c9ced4', 0.0075, 0, 0.055, 0, { seg: 10, segV: 7 }); }, (g, s) => { const h = s.hit; g.position.y = h < 0.3 ? -0.0065 * (h < 0.05 ? h / 0.05 : 1 - smooth((h - 0.05) / 0.16)) : 0; if (s.fresh) { s.audio.play('desk_bell', { x: s.x, z: s.z }); s.marks.add(s.x, 1.2, s.z, '♪', 0.12, 0.4, 0, 1, 0.16); } }, { r: 18, toy: 'bell' });
  b.act(0, 0.42, { label: '종 치기', type: 'toy', toy: 'bell', r: 0.8, toast: ['땡. 담당자를 부르는 중입니다.', '땡. 담당자는 회의 중입니다.', '땡. 소리가 아주 맑다. 오는 사람은 없다.'] });
}

/* ---------- 수족관 ---------- */
// 물고기, 물풀, 물방울, 먹이를 한 덩어리로 그린다. 꼭짓점마다 몇 번째 것인지(rig.x)와 꼬리 쪽으로 얼마나 휘는지(rig.y)를 적어 두고 자리는 셰이더가 옮긴다
const FISH = [ // [길이, 높이, 두께, 무늬(앞뒤 0~1, 위아래 -1~1) → 색, 지느러미 색, 꼬리 색, 등지느러미 높이]
  ...[0, 1].map(() => [0.115, 0.42, 0.2, (u) => ((u > 0.17 && u < 0.3) || (u > 0.5 && u < 0.66) || u > 0.92 ? '#fbf7ee' : (u > 0.13 && u < 0.36) || (u > 0.44 && u < 0.72 && u > 0.6) ? '#2a1a12' : '#f2731c'), '#f2731c', '#f2731c', 0.13]),
  ...[0, 1].map(() => [0.14, 0.52, 0.15, (u, v) => (v > 0.12 && u > 0.2 && u < 0.92 && !(u > 0.42 && u < 0.62 && v < 0.45) ? '#0d1530' : '#1c56d6'), '#1b3fa8', '#f6cd22', 0.14]),
  [0.125, 0.7, 0.13, () => '#f7d01e', '#f0bf12', '#f7d01e', 0.24],
  [0.13, 0.78, 0.13, (u) => ((u > 0.1 && u < 0.2) || (u > 0.36 && u < 0.52) || (u > 0.74 && u < 0.86) ? '#1a1b1f' : '#f3f1ea'), '#e6e3da', '#1a1b1f', 0.36],
  [0.09, 0.4, 0.18, (u) => (u < 0.46 ? '#8d2fb0' : '#f3c62a'), '#a23fc4', '#f3c62a', 0.12],
  ...[0, 1].map(() => [0.07, 0.34, 0.18, (u, v) => (v > 0.1 ? '#2fd6d0' : u > 0.45 ? '#e2343f' : '#dfe8ea'), '#cfe0e2', '#e2343f', 0.1]),
];
const NF = FISH.length, NB = 8, NC = 7, PLANT = NF + NB + NC, NR = PLANT + 1;
function tankGeo() {
  const P = [], N = [], C = [], R = [], c = new THREE.Color(), a = new V3(), e = new V3(), n = new V3();
  const put = (p, nn, col, i, s) => { c.set(col); P.push(...p); N.push(...nn); C.push(c.r, c.g, c.b); R.push(i, s); };
  const flat = (i, col, pts, sway) => { for (let k = 1; k < pts.length - 1; k++) { const T = [pts[0], pts[k], pts[k + 1]]; a.set(...T[1]).sub(e.set(...T[0])); n.set(...T[2]).sub(e).cross(a).negate().normalize(); for (const p of T) put(p, [n.x, n.y, n.z], col, i, sway(p)); } };
  const solid = (i, g, m, col, sway = () => 0) => { const q = (g.index ? g.toNonIndexed() : g).applyMatrix4(m), p = q.attributes.position, o = q.attributes.normal; for (let k = 0; k < p.count; k++) { const v = [p.getX(k), p.getY(k), p.getZ(k)]; put(v, [o.getX(k), o.getY(k), o.getZ(k)], col, i, sway(v)); } };
  const move = (x, y, z, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion(), new V3(sx, sy, sz));
  FISH.forEach(([L, h, w, paint, fin, tail, top], i) => { // 코가 +Z
    const K = [0.02, 0.33, 0.56, 0.75, 0.89, 0.97, 1, 0.97, 0.89, 0.77, 0.62, 0.47, 0.34, 0.25, 0.2], M = K.length - 1, seg = 10, body = 0.8, H2 = L * h / 2, W2 = L * w / 2, sway = (p) => clamp(0.5 - p[2] / L, 0, 1), zz = (u) => L * (0.5 - u * body), T = (j) => (j / M) ** 1.25;
    const at = (j, k) => { const t = k / seg * TAU; return [sin(t) * W2 * Math.min(1, K[j] * 1.15) * (j > M - 3 ? 0.8 : 1), cos(t) * H2 * K[j], zz(T(j))]; }, nor = (j, k) => { const t = k / seg * TAU, p = Math.min(M, j + 1), q = Math.max(0, j - 1); n.set(sin(t) * H2 / W2, cos(t), (K[p] - K[q]) * H2 / ((T(p) - T(q)) * L * body)).normalize(); return [n.x, n.y, n.z]; };
    for (let j = 0; j < M; j++) for (let k = 0; k < seg; k++) { const col = paint((T(j) + T(j + 1)) / 2, cos((k + 0.5) / seg * TAU)); for (const [q, r] of [[j, k], [j + 1, k], [j + 1, k + 1], [j, k], [j + 1, k + 1], [j, k + 1]]) { const p = at(q, r); put(p, nor(q, r), col, i, sway(p)); } }
    const y1 = H2 * 0.92, z = (u) => zz(u); flat(i, fin, [[0, y1 * 0.86, z(0.26)], [0, y1 + L * top * 0.8, z(0.42)], [0, y1 + L * top, z(0.62)], [0, y1 * 0.72 + L * top * 0.55, z(0.86)], [0, y1 * 0.42, z(0.8)]], sway); flat(i, fin, [[0, -y1 * 0.8, z(0.5)], [0, -y1 - L * top * 0.55, z(0.66)], [0, -y1 * 0.6 - L * top * 0.4, z(0.86)], [0, -y1 * 0.4, z(0.8)]], sway);
    const tz = z(0.97), k = Math.max(0.17, h * 0.36); flat(i, tail, [[0, 0, tz], [0, L * 0.05, tz], [0, L * k, tz - L * 0.22], [0, L * 0.05, tz - L * 0.15], [0, -L * 0.05, tz - L * 0.15], [0, -L * k, tz - L * 0.22], [0, -L * 0.05, tz]], sway);
    for (const s of [-1, 1]) { flat(i, fin, [[s * W2 * 0.95, -H2 * 0.12, z(0.3)], [s * (W2 + L * 0.05), -H2 * 0.02, z(0.46)], [s * (W2 + L * 0.06), -H2 * 0.42, z(0.48)]], sway); const ex = s * W2 * 0.74, ey = H2 * 0.2, ez = z(0.1); solid(i, new THREE.SphereGeometry(1, 7, 5), move(ex, ey, ez, L * 0.032), '#f4f2ea'); solid(i, new THREE.SphereGeometry(1, 7, 5), move(ex + s * L * 0.014, ey, ez + L * 0.004, L * 0.023), '#0b0c0e'); }
  });
  for (let i = 0; i < NB; i++) solid(NF + i, new THREE.IcosahedronGeometry(1, MODE.lite ? 0 : 1), move(0, 0, 0, 0.0042 + (i % 3) * 0.0016), '#d9f3fa'); for (let i = 0; i < NC; i++) solid(NF + NB + i, new THREE.IcosahedronGeometry(1, 0), move(0, 0, 0, 0.005, 0.0016, 0.004), i % 2 ? '#b5713a' : '#d39a55');
  // 물풀: 띠 모양 잎이 뿌리에서 위로. rig.y 가 높을수록 물살에 많이 흔들린다
  const q = rng(17), y0 = 0.055; for (const [x, z, cols, cnt, hh, ww] of [[-0.56, -0.08, ['#3f9a4c', '#58b45a', '#2f7d43'], 9, 0.34, 0.016], [-0.18, -0.13, ['#8c2f3f', '#b0454f', '#6f2436'], 8, 0.2, 0.026], [0.2, -0.14, ['#6fb94e', '#4d9c46', '#93cc5e'], 9, 0.27, 0.013], [0.58, -0.03, ['#3f9a4c', '#2f7d43', '#66bb62'], 9, 0.37, 0.018], [0.36, 0.1, ['#58b45a', '#7cc863'], 7, 0.1, 0.012]]) for (let i = 0; i < cnt; i++) {
    const t = i / cnt * TAU + q(), L = hh * (0.55 + q() * 0.45), lean = 0.18 + q() * 0.22, px = x + cos(t) * 0.02, pz = z + sin(t) * 0.02, dx = cos(t), dz = sin(t), col = cols[(q() * cols.length) | 0], n0 = 4, E = (k, s) => { const u = k / n0, w = ww * (0.55 + sin(u * PI * 0.8) * 0.6) * (k === n0 ? 0.1 : 1); return [px + dx * L * lean * u * u - dz * s * w, y0 + L * u, pz + dz * L * lean * u * u + dx * s * w]; };
    for (let k = 0; k < n0; k++) flat(PLANT, col, [E(k, -0.5), E(k, 0.5), E(k + 1, 0.5), E(k + 1, -0.5)], (p) => clamp((p[1] - y0) / 0.36, 0, 1) ** 1.5); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setAttribute('rig', new THREE.Float32BufferAttribute(R, 2)); g.boundingSphere = new THREE.Sphere(new V3(0, 0.25, 0), 0.8); return g;
}
// uA = 자리 xyz 와 바라보는 쪽, uB = 고개, 크기, 꼬리 박자, 꼬리 폭
const tankMat = () => once('tank', () => {
  const m = material(MODE.lite ? 'paint' : 'plastic').clone(), u = { uA: { value: Array.from({ length: NR }, () => new V4(0, 0, 0, 0)) }, uB: { value: Array.from({ length: NR }, () => new V4(0, 1, 0, 0)) } }; m.side = THREE.DoubleSide; m.color.setScalar(1.25); patchLight(m); const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { base(s, r); Object.assign(s.uniforms, u); s.vertexShader = `attribute vec2 rig; uniform vec4 uA[${NR}]; uniform vec4 uB[${NR}];\n` + s.vertexShader
    .replace('#include <beginnormal_vertex>', 'int ri = int(rig.x + .5); vec4 rA = uA[ri], rB = uB[ri]; vec3 rF = vec3(sin(rA.w) * cos(rB.x), sin(rB.x), cos(rA.w) * cos(rB.x)), rR = vec3(cos(rA.w), 0., -sin(rA.w)), rU = cross(rF, rR); vec3 objectNormal = rR * normal.x + rU * normal.y + rF * normal.z;')
    .replace('#include <begin_vertex>', `vec3 rp = position * rB.y; rp.x += rB.w * pow(rig.y, 1.5) * sin(rB.z - rig.y * 2.6 + (rig.x > ${(PLANT - 0.5).toFixed(1)} ? position.x * 5. : 0.)); vec3 transformed = rA.xyz + rR * rp.x + rU * rp.y + rF * rp.z;`); };
  m.customProgramCacheKey = () => 'lf-tank'; return { m, u };
});
// 물고기마다 도는 길: [가운데 x, y, z, 가로 반지름, 앞뒤 반지름, 한 바퀴 초(음수면 거꾸로), 시작]
const LOOP = [[-0.05, 0.27, 0.02, 0.5, 0.1, 19, 0], [0.02, 0.31, 0, 0.46, 0.11, 21, 0.5], [0.05, 0.36, -0.02, 0.52, 0.1, -23, 1.9], [-0.04, 0.2, 0.03, 0.5, 0.1, -26, 4.4], [0.1, 0.24, 0.02, 0.42, 0.11, 29, 3.1], [-0.12, 0.3, 0.01, 0.4, 0.1, -34, 5.4], [0.2, 0.15, 0.06, 0.3, 0.08, 15, 2], [-0.1, 0.39, 0.05, 0.36, 0.08, 12, 0.7], [-0.07, 0.38, 0.06, 0.38, 0.08, 12.6, 1.4]];
const SURF = 0.447; // 바닥 유리에서 물 위까지

/* ---------- 로봇 청소기 ---------- */
// 붙었다 떨어지는 속도까지 넣은 직선. t 초 중 처음과 끝 r 초에 속도를 올리고 줄인다
const glide = (t, T, r) => { r = Math.min(r, T / 2); const v = 1 / (T - r); return t <= 0 ? 0 : t >= T ? 1 : t < r ? v * t * t / 2 / r : t < T - r ? v * (t - r / 2) : 1 - v * (T - t) ** 2 / 2 / r; };
const turn = (a, b) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d <= -PI) d += TAU; return d; };
// 꺾은선을 시간표로 바꾼다. 첫 점은 충전대이고 첫 구간은 뒷걸음으로 나온다. 돌려주는 함수는 (초, 결과 [x, z, 방향, 달리는 중]) → 자리
export function route(pts, period, { v = 0.3, w = 1.9 } = {}) {
  const seg = []; let t = 0, h = Math.atan2(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]); const h0 = h, add = (T, o) => { seg.push({ t, T, ...o }); t += T; }, all = [...pts, pts[0]];
  for (let i = 0; i < all.length - 1; i++) { const [a, c] = all[i], [x, z] = all[i + 1], L = Math.hypot(x - a, z - c), to = i ? Math.atan2(x - a, z - c) : h; const d = turn(h, to); if (Math.abs(d) > 0.01) { add(Math.abs(d) / w + 0.25, { x: a, z: c, x1: a, z1: c, h, d }); h += d; } add(L / v + 0.3, { x: a, z: c, x1: x, z1: z, h, d: 0 }); }
  if (t > period) throw new Error('청소 길이 너무 길다: ' + t.toFixed(0)); const len = t;
  const f = (at, out) => { at = ((at % period) + period) % period; if (at >= len) { out[0] = pts[0][0]; out[1] = pts[0][1]; out[2] = h0; out[3] = 0; return out; } let a = 0, b = seg.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (seg[m].t <= at) a = m; else b = m - 1; } const q = seg[a], u = q.d ? smooth((at - q.t) / q.T) : glide(at - q.t, q.T, 0.3); out[0] = lerp(q.x, q.x1, u); out[1] = lerp(q.z, q.z1, u); out[2] = q.h + q.d * u; out[3] = 1; return out; };
  f.len = len; return f;
}

export const PROPS_C = {
  // 천장 선풍기. 원점이 천장면. 25rpm 으로 천천히 돈다
  ceilingFan(b, { r = 0.68, col = '#6f4930', body = 'gloss:#1d1e21', n = 5, drop = 0.24 } = {}) {
    b.lathe(body, [[0, -0.075], [0.03, -0.075], [0.062, -0.05], [0.072, -0.006], [0.072, 0]], 0, 0, 0, { seg: 24 }); b.cyl(body, 0.012, 0.012, drop, 0, -0.06 - drop, 0, { seg: 10 }); const y = -0.06 - drop;
    b.lathe(body, [[0, -0.085], [0.09, -0.085], [0.116, -0.066], [0.12, -0.03], [0.1, -0.004], [0.05, 0.012], [0.02, 0.03], [0, 0.03]], 0, y, 0, { seg: 28 }); b.lathe(BRASS, [[0.1205, -0.058], [0.1235, -0.05], [0.1205, -0.042]], 0, y, 0, { seg: 28 });
    const W = 0.062, w = 0.075, bl = [[0.17, -W * 0.72], [0.2, -W], [r - 0.05, -w], [r - 0.014, -w * 0.72], [r, 0], [r - 0.014, w * 0.72], [r - 0.05, w], [0.2, W], [0.17, W * 0.72]];
    b.at(0, y - 0.1, 0, 0, () => b.moving((q) => { q.cyl(BRASS, 0.06, 0.082, 0.02, 0, 0, 0, { seg: 24 }); q.lathe(BRASS, [[0, -0.018], [0.03, -0.014], [0.05, 0], [0, 0]], 0, 0, 0, { seg: 18 }); for (let i = 0; i < n; i++) q.tf(0, 0.006, 0, { ry: i / n * TAU }, () => { q.tf(0, 0, 0, { rx: 0.2 }, () => { q.extrude('timber:' + col, bl, 0.007, 0, 0.004, 0, { rx: -HP }); q.box(BRASS, 0.15, 0.005, 0.036, 0.2, -0.0045, 0, { r: 0.002 }); }); q.box(BRASS, 0.09, 0.006, 0.026, 0.1, 0, 0); }); }, (g, s) => { g.rotation.y = -(s.t % 2.4) / 2.4 * TAU; }, { r: 22 }));
  },

  // 수족관 1.4 x 0.45 x 1.33. 검은 장 위
  fishTank(b) {
    const w = 1.4, d = 0.45, h = 0.76, th = 0.5, F = d / 2, S = 'gloss:#1b1c1f'; b.box('paint:#101113', w - 0.06, 0.07, d - 0.06, 0, 0, -0.01); b.box(S, w, h - 0.07, d - 0.016, 0, 0.07, -0.008, { r: 0.004 }); for (const s of [-1, 1]) { b.box('gloss:#222327', w / 2 - 0.012, h - 0.13, 0.018, s * w / 4, 0.09, F - 0.009, { r: 0.004 }); b.box(CHROME, 0.012, 0.2, 0.014, s * 0.045, 0.45, F + 0.012, { r: 0.004 }); for (const y of [0.47, 0.62]) b.box(CHROME, 0.008, 0.008, 0.014, s * 0.045, y, F + 0.002); } b.box(STEEL, w, 0.012, d, 0, h - 0.04, 0); b.box(S, w + 0.012, 0.028, d + 0.012, 0, h - 0.028, 0, { r: 0.004 });
    // 유리와 물. 뒤판은 스스로 밝은 그림
    const y = h; b.box('rubber:#1a1b1d', w - 0.01, 0.018, d - 0.01, 0, y, 0); b.at(0, y + 0.018 + th / 2, -F + 0.022, 0, () => { b.box('paint:#0c1a26', w - 0.02, th, 0.012, 0, -th / 2, -0.008); b.decal(w - 0.03, th - 0.02, (g, W, H) => { const v = g.createLinearGradient(0, 0, 0, H); for (const [a, c] of [[0, '#8fe0ea'], [0.08, '#4fb6d2'], [0.45, '#1f78a6'], [1, '#0c3a5c']]) v.addColorStop(a, c); g.fillStyle = v; g.fillRect(0, 0, W, H); for (let i = 0; i < 9; i++) { const x = W * (0.06 + i * 0.115), k = 14 + (i * 37 % 26); const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, 'rgba(225,250,255,.3)'); q.addColorStop(0.75, 'rgba(225,250,255,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + k, 0); g.lineTo(x + k * 2.6 + 26, H); g.lineTo(x + 6, H); g.fill(); } g.fillStyle = 'rgba(7,34,48,.5)'; g.beginPath(); g.moveTo(0, H); for (let i = 0; i <= 28; i++) g.lineTo(W * i / 28, H * (0.83 - 0.09 * Math.abs(sin(i * 1.7)) - 0.05 * sin(i * 0.6))); g.lineTo(W, H); g.fill(); }, 0, 0, 0.0005, { glow: 1, ppm: 260, tint: '#d2d2d2' }); });
    b.plane('glass:#cfe9f0', w - 0.012, th, 0, y + 0.018 + th / 2, F - 0.006); for (const s of [-1, 1]) { b.plane('glass:#cfe9f0', d - 0.03, th, s * (w / 2 - 0.006), y + 0.018 + th / 2, 0, { ry: HP }); for (const z of [-1, 1]) b.box('rubber:#1a1b1d', 0.007, th, 0.007, s * (w / 2 - 0.008), y + 0.018, z * (F - 0.009)); } b.plane('glass:#e6fbff', w - 0.03, d - 0.035, 0, y + 0.018 + SURF, 0.003, { rx: -HP }); for (const s of [-1, 1]) b.plane('glass:#3fa3c4', d - 0.036, SURF, s * (w / 2 - 0.015), y + 0.018 + SURF / 2, 0.003, { ry: HP });
    // 자갈: 울퉁불퉁한 바닥에 알마다 다른 색
    { const nx = MODE.lite ? 52 : 78, nz = MODE.lite ? 16 : 24, q = rng(5), P = [], C = [], c = new THREE.Color(), J = () => (q() - 0.5) * 0.8, H = Array.from({ length: (nx + 1) * (nz + 1) }, (_, k) => { const i = k % (nx + 1), j = Math.floor(k / (nx + 1)), ex = i && i < nx ? J() : 0, ez = j && j < nz ? J() : 0; return [((i + ex) / nx - 0.5) * (w - 0.03), 0.03 + 0.012 * sin(i / nx * 14) + q() * 0.009 + (1 - j / nz) * 0.02, ((j + ez) / nz - 0.5) * (d - 0.034)]; }), at = (i, j) => H[j * (nx + 1) + i]; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { c.set(['#c9c3b6', '#efece4', '#8d8c8a', '#4a4b50', '#ddd3bd', '#f4f2ec', '#a89c86'][(q() * 7) | 0]); for (const [a, e] of [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]]) { P.push(...at(a, e)); C.push(c.r, c.g, c.b); } }
      for (const j of [0, nz]) for (let i = 0; i < nx; i++) for (let k = 0; k < 3; k++) { c.set(['#c9c3b6', '#efece4', '#8d8c8a', '#4a4b50', '#ddd3bd', '#a89c86'][(q() * 6) | 0]).multiplyScalar(0.85); const E = (u, v) => { const o = at(i + u, j); return [o[0], o[1] * (1 - v / 3), o[2]]; }; for (const [u, v] of j ? [[0, k], [0, k + 1], [1, k + 1], [0, k], [1, k + 1], [1, k]] : [[1, k], [1, k + 1], [0, k + 1], [1, k], [0, k + 1], [0, k]]) { P.push(...E(u, v)); C.push(c.r, c.g, c.b); } } // 유리에 닿은 자갈 단면
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.computeVertexNormals(); b.geo('plastic', g, new THREE.Matrix4().makeTranslation(0, y + 0.018, 0.002)); }
    // 물속의 작은 사옥, 돌, 공기돌
    b.at(-0.36, y + 0.045, -0.06, 0.28, () => { b.box('gloss:#24262a', 0.13, 0.2, 0.09, 0, 0, 0, { r: 0.003 }); b.box(STEEL, 0.138, 0.007, 0.098, 0, 0.2, 0); for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) b.box((i * 3 + j * 5) % 4 ? 'glow:#ffe2a0' : 'gloss:#3c4c58', 0.02, 0.02, 0.002, -0.045 + i * 0.03, 0.05 + j * 0.031, 0.0452); b.box('glow:#fff1cf', 0.03, 0.032, 0.002, 0, 0.004, 0.0453); plate(b, 0.1, 0.018, '사장컴퍼니 수중 지점', 0, 0.216, 0.046, { ppm: 1500 }); b.box('gloss:#17181b', 0.104, 0.022, 0.006, 0, 0.205, 0.0425); });
    for (const [x, z, r, c, t] of [[0.02, -0.1, 0.062, '#5b5e63', 0.3], [0.08, -0.05, 0.036, '#75787d', 1], [0.44, -0.09, 0.075, '#4d5055', 2], [0.36, -0.11, 0.045, '#6a6d72', 0.7], [-0.55, 0.08, 0.034, '#83868b', 1.4]]) b.geo('plastic:' + c, once('rock', () => { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, v = new V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 0.82 + 0.18 * sin(v.x * 5 + v.y * 3) * cos(v.z * 4); p.setXYZ(i, v.x * k, v.y * k * 0.72, v.z * k); } g.computeVertexNormals(); return g.index ? g.toNonIndexed() : g; }), new THREE.Matrix4().compose(new V3(x, y + 0.05 + r * 0.3, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, t, 0)), new V3(r, r, r * 0.8))); b.cyl('plastic:#4f86a8', 0.014, 0.017, 0.022, 0.46, y + 0.06, 0.04, { seg: 12 });
    // 뚜껑과 등
    b.box(S, w, 0.062, d, 0, y + 0.018 + th, 0, { r: 0.006 }); b.box('glow:#eaf8ff', w - 0.16, 0.004, 0.1, 0, y + 0.0145 + th, 0.02); b.box('plastic:#2a2b2f', 0.3, 0.008, 0.16, 0.3, y + 0.08 + th, 0.02, { r: 0.003 }); b.box(CHROME, 0.06, 0.006, 0.012, 0.3, y + 0.088 + th, 0.085, { r: 0.002 }); b.box('glow:#7fe0a0', 0.01, 0.004, 0.002, -w / 2 + 0.06, y + 0.05 + th, F + 0.0005); plate(b, 0.24, 0.05, '유리 두드리지 않기\n보고 중입니다', -w / 2 + 0.2, h - 0.09, F + 0.0006, { ppm: 1100, bg: '#e9ebee', fg: '#1c1d20' });
    b.light(0, 1.1, 0.12, { color: '#c4ecff', power: 0.75, r: 1.5 }); b.light(0, 1.0, 0.75, { color: '#9fd8f2', power: 0.35, r: 1.6 }); b.collide(w, d, 0, 0, { h: 1.33 }); b.act(0, F + 0.32, { label: '먹이 주기', type: 'toy', toy: 'fish', r: 1.1, toast: ['뻐끔뻐끔. 다들 점심시간은 정확하다.', '먹이를 주었다. 결재보다 반응이 빠르다.', '물고기들이 모여들었다. 회의는 아니다.'] });
    const { m, u } = tankMat(), st = { ph: new Float32Array(NF), yaw: new Float32Array(NF), pit: new Float32Array(NF), on: false }, p = new V3(), p2 = new V3(), seat = (i, t, k, v) => { const [cx, cy, cz, A, B, T, f0] = LOOP[i], th0 = t / T * TAU + f0, a = th0 + 0.4 * sin(th0 * 0.5 + i), psi = t * 0.8 + i * TAU / NF; v.set(cx + A * sin(a), cy + 0.035 * sin(th0 * 1.7 + i * 2), cz + B * cos(a)); if (k > 0) { const R = 0.13 + (i % 3) * 0.035; v.x = lerp(v.x, 0.08 + R * 1.25 * cos(psi), k); v.y = lerp(v.y, SURF - 0.045 - (i % 3) * 0.028, k); v.z = lerp(v.z, 0.02 + R * 0.5 * sin(psi), k); } };
    b.at(0, y + 0.018, 0.002, 0, () => b.moving(() => {}, (g, s) => {
      const k = s.hit < 12 ? smooth(s.hit / 1.7) * (1 - smooth((s.hit - 8) / 2.6)) : 0, A = u.uA.value, B = u.uB.value; if (s.fresh) s.audio.play('fish_food', { x: s.x, z: s.z });
      for (let i = 0; i < NF; i++) { seat(i, s.t, k, p); seat(i, s.t + 0.12, k, p2); p2.sub(p); const v = p2.length() / 0.12, yaw = Math.atan2(p2.x, p2.z), pit = clamp(Math.asin(clamp(p2.y / (p2.length() || 1), -1, 1)) * 0.7, -0.5, 0.5) * (1 - k) + 0.42 * k, e = st.on ? 1 - exp(-s.dt * 5) : 1; st.yaw[i] += turn(st.yaw[i], yaw) * e; st.pit[i] += (pit - st.pit[i]) * e; st.ph[i] = (st.ph[i] + s.dt * (5 + v * 42 + k * 5)) % TAU; const L = FISH[i][0]; A[i].set(p.x, p.y, p.z, st.yaw[i]); B[i].set(st.pit[i], 1, st.ph[i], L * 0.17); } st.on = true;
      for (let i = 0; i < NB; i++) { const f = (s.t / 2.3 + i / NB + (i % 3) * 0.04) % 1, j = NF + i; A[j].set(0.46 + 0.012 * sin(f * 9 + i * 2) + (i % 2 ? 0.006 : -0.004), 0.085 + f * (SURF - 0.09), 0.04 + 0.01 * cos(f * 8 + i), 0); B[j].set(0, 0.55 + f * 0.6, 0, 0); }
      for (let i = 0; i < NC; i++) { const j = NF + NB + i, on = s.hit < 2.4 + i * 0.8; A[j].set(0.08 + 0.11 * sin(i * 2.4), SURF - 0.006 - Math.max(0, s.hit - 0.5 - i * 0.2) * 0.011, 0.02 + 0.05 * cos(i * 4.1), i + s.t % TAU * 0.3); B[j].set(0.3 * sin(s.t * 2 + i), on ? smooth(s.hit * 5) : 0, 0, 0); }
      B[PLANT].set(0, 1, (s.t * 1.1) % TAU, 0.03);
    }, { r: 16, toy: 'fish', hum: { name: 'water', gain: 0.32, r: 4 } }).add(Object.assign(new THREE.Mesh(tankGeo(), m), { name: 'fish' })));
  },

  // 로봇 청소기와 충전대. path 는 도면 좌표의 꺾은선이고 from 은 충전대 자리, s 는 1픽셀의 길이(m)
  robotVac(b, { from, s: S, path, period = 240 }) {
    b.box('plastic:#1b1c1f', 0.26, 0.012, 0.3, 0, 0, 0.06, { r: 0.005 }); b.box('gloss:#232428', 0.2, 0.13, 0.07, 0, 0.01, -0.045, { r: 0.012 }); for (const x of [-0.03, 0.03]) b.box(CHROME, 0.022, 0.018, 0.006, x, 0.035, -0.008); b.box('glow:#e8f2f6', 0.05, 0.004, 0.002, 0, 0.118, -0.0095);
    const e = new THREE.Euler().setFromRotationMatrix(b.top, 'YXZ'), way = route([[0, 0], ...path.map(([x, y]) => [(x - from[0]) * S, (y - from[1]) * S])].map(([x, z], i) => (i ? [x, z] : [sin(e.y) * 0.16, cos(e.y) * 0.16])), period), out = [0, 0, 0, 0], st = { lag: 0, base: 0 }; let ring = null, brush = null;
    b.act(0, 0.3, { label: '로봇 청소기 건드리기', type: 'toy', toy: 'vac', r: 0.9, toast: ['삐빅. 업무 중입니다.', '제자리에서 한 바퀴 돌았다. 항의인 것 같다.', '삐빅. 이 구역은 이미 청소했습니다.'] });
    b.at(0, 0, 0, -e.y, () => b.moving((q) => {
      const R = 0.17; turned(q, 'gloss:#1a1b1e', [[0, 0.012], [R - 0.012, 0.012], [R - 0.002, 0.018], [R, 0.026], [R, 0.066], [R - 0.004, 0.076], [R - 0.016, 0.083], [0, 0.085]], 0, 0, 0); q.lathe('gloss:#1a1b1e', [[0.05, 0.084], [0.05, 0.1], [0.046, 0.104], [0, 0.105]], 0, 0, -0.03, { seg: 24 }); q.lathe('gloss:#d9dbde', [[0.0505, 0.09], [0.0512, 0.094], [0.0505, 0.098]], 0, 0, -0.03, { seg: 24 }); q.cyl('gloss:#e9eaec', 0.014, 0.014, 0.003, 0, 0.0835, 0.075, { seg: 18 }); q.lathe('gloss:#3a3c41', [[R + 0.001, 0.03], [R + 0.0035, 0.034], [R + 0.0035, 0.058], [R + 0.001, 0.062]], 0, 0, 0); for (const s of [-1, 1]) q.cyl('gloss:#101113', 0.026, 0.026, 0.02, s * 0.105, -0.003, 0, { rz: HP, seg: 14 }); q.box('gloss:#0d0e10', 0.09, 0.018, 0.004, 0, 0.038, R + 0.0025, { r: 0.002 });
    }, (g, s, m) => {
      if (s.fresh) { s.audio.play('vacuum_beep', { x: s.x, z: s.z }); st.base = Math.min(st.lag, 12); } const h = s.hit, stop = 2.1, more = 9; st.lag = h < stop ? st.base + h : h < stop + more ? (st.base + stop) * (1 - smooth((h - stop) / more)) : 0;
      way(s.t - st.lag, out); const busy = out[3]; g.position.set(out[0], 0, out[1]); g.rotation.y = out[2] + (busy && h < 1.8 ? TAU * smooth((h - 0.2) / 1.4) : 0); m.x = m.x0 + out[0]; m.z = m.z0 + out[1]; m.hum.gain = busy ? 0.5 : 0; const a = s.act; if (a) { a.on = null; a.at ??= [0, 0]; a.x = a.at[0] = m.x; a.z = a.at[1] = m.z; }
      const c = ring.material.color; if (h < 1.9) c.set((h * 5 | 0) % 2 ? '#ff9d3c' : '#3a2410'); else if (busy) c.set('#dff4ff'); else c.set('#58e08c').multiplyScalar(0.35 + 0.65 * (0.5 + 0.5 * sin(s.t * TAU / 3.2))); if (busy && h > stop) brush.rotation.y = -(s.t * 9) % TAU;
    }, { r: 30, toy: 'vac', hum: { name: 'vacuum_hum', gain: 0.5, r: 5 } })); const m = b.movers[b.movers.length - 1], g = m.g; m.x0 = m.x; m.z0 = m.z;
    ring = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.0028, 6, 40).rotateX(HP), glowMat()); ring.position.set(0, 0.085, -0.03); ring.name = 'vac-ring'; g.add(ring); shade(g, 0.46, 0.46, 0.0035, 0.55);
    brush = new THREE.Mesh(once('brush', () => { const P = []; for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, w = 0.35; P.push(0, 0, 0, sin(a - w / 3) * 0.075, 0, cos(a - w / 3) * 0.075, sin(a + w / 3) * 0.075, 0, cos(a + w / 3) * 0.075); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.computeVertexNormals(); q.shared = true; return q; }), once('brushM', () => new THREE.MeshBasicMaterial({ color: '#c9cbce', side: THREE.DoubleSide }))); brush.position.set(0.105, 0.008, 0.105); g.add(brush);
  },
};
