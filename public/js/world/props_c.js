// 가구와 소품 모음 C: 스스로 움직이거나, 만지면 움직이는 것.
// 움직이지 않는 부분은 b 에 그대로 쌓고, 움직이는 부분만 b.moving 으로 뺀다. run(g, s) 의 s 는 moving.js 를 본다.
// 자리는 되도록 시각 s.t 로만 정한다(모두가 같은 모습). 만진 뒤의 흔들림은 저마다 계산하고, 끝나면 다시 시각을 따라간다.
import * as THREE from 'three';
import { material, patchLight, MODE } from './materials.js';
import { makeCanvas, rng } from './textures.js';
import { PROPS_B } from './props_b.js';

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

/* ---------- 흔들리는 것 ---------- */
// 살살 멈추는 진자. st = {a 기울기, v 빠르기}. w 는 1초에 도는 각(라디안), z 는 얼마나 빨리 멎는지
const swing = (st, dt, w, z) => { const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n; for (let i = 0; i < n; i++) { st.v += (-w * w * st.a - 2 * z * w * st.v) * h; st.a += st.v * h; } };
const notes = (s, y, k = 3, m = '♪') => { for (let i = 0; i < k; i++) s.marks.float(s.x, y, s.z, i % 2 ? '♬' : m); };

/* ---------- 지구본 ---------- */
// 경도 위도로 적은 대륙의 대강
const LAND = [
  [[-168, 66], [-156, 71], [-128, 70], [-110, 68], [-95, 68], [-86, 66], [-94, 60], [-92, 57], [-82, 55], [-79, 52], [-78, 58], [-76, 62], [-68, 59], [-60, 54], [-65, 49], [-60, 46], [-70, 43], [-74, 40], [-76, 35], [-81, 31], [-80, 25], [-83, 29], [-90, 30], [-97, 27], [-97, 21], [-90, 20], [-87, 21], [-88, 16], [-83, 14], [-82, 9], [-78, 8], [-83, 8], [-92, 14], [-105, 20], [-110, 26], [-114, 31], [-118, 34], [-124, 40], [-124, 48], [-133, 56], [-145, 60], [-153, 58], [-162, 56], [-158, 61], [-165, 62]],
  [[-72, 78], [-55, 82], [-30, 83], [-20, 76], [-24, 70], [-40, 65], [-45, 60], [-52, 66], [-55, 71]],
  [[-80, 9], [-72, 12], [-62, 10], [-51, 4], [-44, -2], [-35, -6], [-39, -15], [-48, -26], [-57, -37], [-65, -42], [-68, -52], [-74, -53], [-74, -40], [-71, -28], [-71, -18], [-77, -12], [-81, -5], [-78, 2]],
  [[-17, 21], [-10, 30], [-6, 35], [10, 37], [12, 33], [20, 31], [32, 31], [36, 22], [43, 12], [51, 12], [42, -1], [40, -10], [35, -20], [32, -28], [26, -34], [18, -34], [14, -22], [12, -12], [9, -1], [9, 4], [-4, 5], [-12, 8], [-17, 14]],
  [[-9, 37], [-9, 43], [-1, 44], [-4, 48], [3, 51], [9, 54], [11, 57], [6, 58], [5, 62], [14, 68], [26, 71], [40, 67], [45, 68], [60, 69], [70, 73], [82, 73], [104, 78], [114, 74], [130, 71], [150, 72], [170, 69], [180, 68], [180, 65], [172, 60], [163, 60], [162, 56], [156, 51], [155, 58], [142, 59], [135, 54], [140, 48], [130, 42], [127, 39], [129, 36], [126, 34], [125, 39], [118, 39], [122, 37], [119, 35], [122, 30], [117, 23], [108, 21], [109, 12], [105, 9], [100, 13], [104, 1], [99, 8], [98, 16], [94, 17], [87, 21], [80, 13], [77, 8], [73, 18], [68, 24], [57, 26], [56, 25], [59, 22], [52, 16], [44, 13], [39, 21], [35, 29], [36, 36], [27, 37], [27, 41], [41, 41], [38, 46], [30, 46], [28, 42], [23, 37], [19, 42], [13, 46], [18, 40], [15, 38], [9, 44], [3, 42], [-1, 37]],
  [[114, -22], [122, -17], [130, -12], [136, -12], [141, -17], [143, -11], [146, -19], [153, -27], [150, -37], [141, -38], [135, -34], [129, -32], [117, -35]],
  [[-180, -79], [-150, -77], [-120, -74], [-80, -73], [-60, -64], [-55, -72], [-20, -73], [20, -70], [60, -67], [110, -66], [150, -69], [170, -72], [180, -79], [180, -90], [-180, -90]],
  [[130, 32], [136, 34], [140, 36], [142, 40], [145, 44], [141, 45], [139, 38], [132, 35]], [[-6, 50], [1, 52], [-3, 59], [-6, 57]], [[44, -25], [50, -16], [47, -25]], [[172, -44], [178, -38], [174, -36], [167, -46]], [[95, 5], [106, -6], [103, -4], [98, 3]], [[109, 1], [117, 7], [117, -3], [110, -3]], [[131, -1], [141, -3], [150, -10], [143, -8], [138, -7]], [[-24, 64], [-14, 66], [-18, 63]], [[121, 18], [126, 8], [122, 7], [120, 14]], [[-85, 22], [-75, 20], [-80, 23]],
];
const world = () => picture('world', 256, 256, (g, W) => { // 위 절반이 서반구, 아래 절반이 동반구. 작은 그림으로 두 배 선명하다
  for (const k of [0, 1]) { g.save(); g.beginPath(); g.rect(0, k * 128, W, 128); g.clip(); g.translate(0, k * 128); const X = (l) => (l + 180 - k * 180) / 180 * W, Y = (a) => (90 - a) / 180 * 128; g.fillStyle = '#34637f'; g.fillRect(0, 0, W, 128); g.strokeStyle = 'rgba(230,240,245,.2)'; g.lineWidth = 0.8; for (let l = -180; l <= 180; l += 30) { g.beginPath(); g.moveTo(X(l), 0); g.lineTo(X(l), 128); g.stroke(); } for (let a = -60; a <= 60; a += 30) { g.beginPath(); g.moveTo(0, Y(a)); g.lineTo(W, Y(a)); g.stroke(); }
    const C = ['#d9c489', '#e8e6e0', '#a9b878', '#dcb074', '#d8cfa4', '#cf9d6b', '#eceae4']; LAND.forEach((L, i) => { g.beginPath(); L.forEach(([l, a], j) => (j ? g.lineTo(X(l), Y(a)) : g.moveTo(X(l), Y(a)))); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = '#6b5a3a'; g.lineWidth = 1.4; g.stroke(); g.fillStyle = C[i] || '#dcb074'; g.fill(); });
    if (k) { g.translate(X(127.5), Y(37)); g.scale(1, 0.5); g.fillStyle = '#d2281f'; g.beginPath(); g.arc(0, 0, 3.4, 0, 7); g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.font = `900 15px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.strokeText('본사', 13, 9); g.fillText('본사', 13, 9); } // 칸 하나가 가로보다 세로로 두 배 길어서 눌러 그린다
    g.restore(); }
});

/* ---------- 전광판 ---------- */
// 16칸 높이의 점으로 된 글자. 글 띠는 한 번만 그리고 셰이더가 밀어서 읽는다. 시각은 1분에 한 번만 다시 그린다
const ROWS = 16, LINE = [['사장컴퍼니에 오신 것을 환영합니다', '#ffffff'], ['오늘도 정상적으로 근무 중입니다', '#ffb63a'], ['회의는 짧게, 회의록은 더 짧게', '#ffffff'], ['승강기가 느린 것은 기분 탓입니다', '#ffb63a'], ['로봇 청소기에게 길을 비켜 주십시오', '#7fe6a0'], ['야근은 사전 신청, 퇴근은 자율 신고', '#ffffff'], ['퇴사는 상담 후에 결정해 주십시오', '#ffb63a'], ['보고할 사항이 없음을 보고합니다', '#ffffff']];
const dots = (t) => { t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; };
const led = (g, s, x, col, px = 14.5) => { g.font = `700 ${px}px ${FONT}`; g.fillStyle = col; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(s, x, ROWS / 2 + 0.8); return g.measureText(s).width; };
const sign = () => once('ticker', () => {
  const W = 2048, c = makeCanvas(W, ROWS), g = c.getContext('2d'), k = makeCanvas(64, ROWS), q = k.getContext('2d'); g.fillStyle = q.fillStyle = '#000'; g.fillRect(0, 0, W, ROWS); let x = 6, n = 0; for (const [s, col] of LINE) { g.font = `700 14.5px ${FONT}`; const w = g.measureText(s).width; if (x + w > W - 40) break; led(g, s, x, col); x += w + 14; g.fillStyle = '#ff5a48'; g.beginPath(); g.moveTo(x + 5, 3); g.lineTo(x + 10, 8); g.lineTo(x + 5, 13); g.lineTo(x, 8); g.fill(); x += 24; n = x; }
  const strip = dots(new THREE.CanvasTexture(c)), clock = dots(new THREE.CanvasTexture(k)), u = { uS: { value: strip }, uC: { value: clock }, uOff: { value: 0 }, uN: { value: new THREE.Vector3(320, n, 50) }, uBlink: { value: 1 } };
  const m = new THREE.ShaderMaterial({ uniforms: u, toneMapped: false, vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 vU; uniform sampler2D uS, uC; uniform float uOff, uBlink; uniform vec3 uN;
    vec3 cell(vec2 c) { if (c.x < uN.z) { vec3 k = texture2D(uC, (vec2(min(c.x, 63.), c.y) + .5) / vec2(64., ${ROWS}.)).rgb; return c.x > 21. && c.x < 26. ? k * uBlink : k; } if (c.x < uN.z + 2.) return vec3(0.); return texture2D(uS, vec2((mod(c.x - uN.z + uOff, uN.y) + .5) / 2048., (c.y + .5) / ${ROWS}.)).rgb; }
    void main() { vec2 p = vU * vec2(uN.x, ${ROWS}.), c = floor(p), f = fract(p) - .5; float w = max(fwidth(p.x), fwidth(p.y)), r = length(f); vec3 k = cell(c); float t = max(k.r, max(k.g, k.b)); k = t > .01 ? k / t * smoothstep(.1, .42, t) : vec3(0.); float d = 1. - smoothstep(.4 - w * .5, .4 + w * .5, r), far = smoothstep(.45, 1.1, w); vec3 near = mix(vec3(.004), k * 1.05 + vec3(.012, .011, .01), d); gl_FragColor = vec4(mix(near, k * .62 + .006, far), 1.);
    #include <colorspace_fragment>
    }` });
  let shown = ''; const time = (t) => { const p2 = (v) => String(v).padStart(2, '0'), s = p2(Math.floor(t / 3600)) + ':' + p2(Math.floor(t / 60) % 60); if (s === shown) return; shown = s; q.fillStyle = '#000'; q.fillRect(0, 0, 64, ROWS); q.font = `800 15px ${FONT}`; q.fillStyle = '#ffcf6b'; q.textBaseline = 'middle'; q.textAlign = 'center'; [s[0], s[1], ':', s[3], s[4]].forEach((ch, i) => q.fillText(ch, [6.5, 16, 24, 32, 41.5][i], ROWS / 2 + 0.8)); clock.needsUpdate = true; };
  return { m, u, time, n };
});

/* ---------- 서버 불빛 ---------- */
const blink = () => once('blink', () => new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, toneMapped: false, vertexShader: 'attribute vec3 color; attribute float seed; uniform float uT; varying vec3 vC; void main() { float k = floor(uT * (3. + fract(seed * 7.31) * 6.) + seed * 97.), on = step(.38, fract(sin(k * 12.9898 + seed * 78.233) * 43758.5453)); vC = color * mix(.05, 1., on); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.);\n#include <colorspace_fragment>\n}' }));

const TONE = ['#ff9d3c', '#3a2410', '#dff4ff', '#58e08c'].map((c) => new THREE.Color(c)); // 청소기 불빛: 깜빡 둘, 일하는 중, 충전 중

export const PROPS_C = {
  // 벽 거울. 뒷면 z=0, y 는 유리 밑면. text 는 위에 붙는 작은 안내판
  wallMirror(b, { w = 1, h = 1.9, y = 0.3, text = '', kind = 'wall' } = {}) {
    const f = 0.03, H = y + h / 2, D = 0.05; b.box('paint:#2a2b2f', w, h, D - 0.004, 0, y, D / 2 - 0.002); for (const s of [-1, 1]) { b.box(BLACK, f, h + f * 2, D + 0.012, s * (w / 2 + f / 2), y - f, D / 2 + 0.006, { r: 0.006 }); b.box(BLACK, w, f, D + 0.012, 0, s > 0 ? y + h : y - f, D / 2 + 0.006, { r: 0.006 }); }
    b.mirror(w, h, 0, H, D + 0.001, kind); if (text) plate(b, Math.min(w, 0.62), 0.075, text, 0, y + h + f + 0.075, 0.006); b.collide(w + f * 2, 0.07, 0, 0.035, { h: y + h });
  },
  // 천장 선풍기. 원점이 천장면. 25rpm 으로 천천히 돈다
  ceilingFan(b, { r = 0.68, col = '#2d2c2b', body = 'gloss:#1d1e21', n = 5, drop = 0.24 } = {}) {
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
      way(s.t - st.lag, out); const busy = out[3]; g.position.set(out[0], 0, out[1]); g.rotation.y = out[2] + (busy && h < 1.8 ? TAU * smooth((h - 0.2) / 1.4) : 0); m.x = m.x0 + out[0]; m.z = m.z0 + out[1]; m.hum.gain = busy ? 0.5 : 0; const a = s.act; if (a) { a.on = null; a.at ??= [0, 0]; a.at[0] = m.x; a.at[1] = m.z; } // a.x, a.z 는 그대로 둔다. 간부가 설 자리를 고를 때 보는 값이라 때마다 다르면 사람마다 다른 곳에 보인다
     
      ring.material.color.copy(h < 1.9 ? ((h * 5 | 0) % 2 ? TONE[0] : TONE[1]) : busy ? TONE[2] : TONE[3]); if (!busy && h >= 1.9) ring.material.color.multiplyScalar(0.68 + 0.32 * sin(s.t * TAU / 3.2)); if (busy && h > stop) brush.rotation.y = -(s.t * 9) % TAU;
    }, { r: 30, toy: 'vac', hum: { name: 'vacuum_hum', gain: 0.5, r: 5 } })); const m = b.movers[b.movers.length - 1], g = m.g; m.x0 = m.x; m.z0 = m.z;
    ring = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.0028, 6, 40).rotateX(HP), glowMat()); ring.position.set(0, 0.085, -0.03); ring.name = 'vac-ring'; g.add(ring); shade(g, 0.46, 0.46, 0.0035, 0.55);
    brush = new THREE.Mesh(once('brush', () => { const P = []; for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, w = 0.35; P.push(0, 0, 0, sin(a - w / 3) * 0.075, 0, cos(a - w / 3) * 0.075, sin(a + w / 3) * 0.075, 0, cos(a + w / 3) * 0.075); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.computeVertexNormals(); q.shared = true; return q; }), once('brushM', () => new THREE.MeshBasicMaterial({ color: '#c9cbce', side: THREE.DoubleSide }))); brush.position.set(0.105, 0.008, 0.105); g.add(brush);
  },

  // 손 흔드는 복고양이. 높이 0.24. 계산대에 앉힌다
  luckyCat(b) {
    const W = 'gloss:#f3f1ea', R = 'gloss:#b8322f', G = 'metal:#d2a74a', K = 'gloss:#1c1d20', P = 'gloss:#e79a94'; b.lathe(R, [[0, 0], [0.074, 0], [0.08, 0.008], [0.076, 0.018], [0, 0.022]], 0, 0, 0, { seg: 28 }); b.ring(G, 0.077, 0.0022, 0, 0.016, 0, { rx: HP, seg: 28, segT: 5 });
    b.lathe(W, [[0, 0.018], [0.05, 0.018], [0.064, 0.034], [0.066, 0.06], [0.058, 0.095], [0.046, 0.125], [0.036, 0.14], [0, 0.145]], 0, 0, 0, { seg: 24 }); b.ball(W, 0.056, 0, 0.17, 0.004, { sx: 1.13, sy: 0.93, sz: 0.96, seg: 22, segV: 14 }); b.ball(K, 0.03, -0.034, 0.193, -0.002, { sx: 1.05, sy: 0.9, sz: 1.25, seg: 12, segV: 8 }); b.ball('gloss:#d9883e', 0.034, 0.04, 0.05, -0.028, { seg: 12, segV: 8 });
    for (const s of [-1, 1]) { b.cyl(s < 0 ? K : W, 0.0015, 0.019, 0.034, s * 0.039, 0.2, 0, { seg: 10, rz: -s * 0.34 }); b.cyl(P, 0.001, 0.0115, 0.022, s * 0.0385, 0.203, 0.0085, { seg: 8, rz: -s * 0.34, rx: -0.05 }); b.tube(K, [[s * 0.034, 0.171, 0.0475], [s * 0.026, 0.1775, 0.0515], [s * 0.017, 0.1725, 0.0555]], 0.0019, { seg: 5, n: 8 }); b.tube(K, [[0, 0.156, 0.0575], [s * 0.006, 0.1525, 0.0565], [s * 0.012, 0.1555, 0.0555]], 0.0012, { seg: 4, n: 6 }); b.ball(P, 0.0075, s * 0.037, 0.159, 0.043, { sz: 0.35, seg: 8, segV: 5 }); for (const k of [-1, 0, 1]) b.tube(K, [[s * 0.04, 0.16 + k * 0.004, 0.042], [s * 0.074, 0.161 + k * 0.011, 0.036]], 0.0007, { seg: 3, n: 1 }); b.ball(W, 0.02, s * 0.034, 0.03, 0.046, { sy: 0.7, sz: 1.25, seg: 10, segV: 6 }); }
    b.ball('gloss:#d8646a', 0.0045, 0, 0.1625, 0.0585, { sx: 1.2, sy: 0.8, seg: 8, segV: 5 }); b.ring(R, 0.041, 0.0052, 0, 0.1285, 0.002, { rx: HP, seg: 24, segT: 6 }); b.ball(G, 0.0095, 0, 0.119, 0.045, { seg: 12, segV: 8 }); b.box(K, 0.011, 0.0014, 0.003, 0, 0.1165, 0.0535);
    // 금화를 안은 왼손
    b.tf(0.012, 0.075, 0.063, { rx: -0.12, rz: -0.14 }, () => { b.extrude(G, Array.from({ length: 24 }, (_, i) => [cos(i / 24 * TAU) * 0.021, sin(i / 24 * TAU) * 0.034]), 0.005); b.decal(0.026, 0.05, (g, w, h) => { g.fillStyle = '#d9b050'; g.fillRect(0, 0, w, h); txt(g, '대', w / 2, h * 0.28, w * 0.74, '#3a2410', 900); txt(g, '박', w / 2, h * 0.72, w * 0.74, '#3a2410', 900); }, 0, 0, 0.003, { ppm: 1900 }); }); b.tube(W, [[0.05, 0.112, 0.008], [0.058, 0.09, 0.034], [0.036, 0.072, 0.062]], 0.0125, { seg: 9, n: 8 }); b.ball(W, 0.0155, 0.034, 0.07, 0.064, { seg: 10, segV: 7 });
    b.act(0, 0.42, { label: '복고양이 쓰다듬기', type: 'toy', toy: 'cat', r: 0.8, toast: ['짤랑. 손이 빨라졌다. 매출도 그랬으면.', '복고양이가 더 열심히 부른다. 야근 수당은 없다.', '짤랑. 좋은 일이 하나 접수되었다.'] });
    const st = { base: 0, x: 0 }; b.at(-0.05, 0.112, 0.012, 0, () => b.moving((q) => { q.tube(W, [[0.006, -0.004, 0], [-0.008, 0.03, 0.004], [-0.004, 0.066, 0.006]], 0.0135, { seg: 9, n: 8 }); q.ball(W, 0.0185, -0.004, 0.078, 0.008, { sy: 1.15, seg: 12, segV: 8 }); q.ball(P, 0.0065, -0.004, 0.078, 0.0242, { sz: 0.5, seg: 8, segV: 5 }); for (const k of [-1, 0, 1]) q.ball(P, 0.0032, -0.004 + k * 0.0085, 0.0915 - Math.abs(k) * 0.002, 0.0215, { sz: 0.5, seg: 6, segV: 4 }); }, (g, s) => {
      // 만지면 4초 동안 여섯 번쯤 더 흔든다. 끝날 때는 정수 번이라 원래 박자로 돌아온다
      if (s.fresh) { st.base = st.x; s.audio.play('lucky_coin', { x: s.x, z: s.z }); for (let i = 0; i < 3; i++) s.marks.float(s.x, 1.3, s.z, '★'); } const goal = Math.ceil(st.base + 6); st.x = s.n && s.hit < 4 ? lerp(st.base, goal, smooth(s.hit / 4)) : 0; g.rotation.x = 0.2 + 0.36 * sin((s.t / 1.5 + st.x) * TAU);
    }, { r: 9, toy: 'cat' }));
  },

  // 뉴턴의 요람. 폭 0.26, 높이 0.2
  newtonCradle(b) {
    const Y = 0.208, L = 0.138, R = 0.0178, M = CHROME; b.box(BLACK, 0.27, 0.018, 0.18, 0, 0, 0, { r: 0.005 }); b.box('gloss:#eceded', 0.2, 0.002, 0.11, 0, 0.018, 0, { r: 0 }); for (const z of [-0.072, 0.072]) b.tube(M, [[-0.118, 0.016, z], [-0.118, Y - 0.02, z], [-0.112, Y - 0.005, z], [-0.1, Y, z], [0, Y, z], [0.1, Y, z], [0.112, Y - 0.005, z], [0.118, Y - 0.02, z], [0.118, 0.016, z]], 0.0042, { seg: 10, n: 46, tension: 0.2 }); for (const x of [-0.118, 0.118]) for (const z of [-0.072, 0.072]) b.cyl(M, 0.007, 0.008, 0.005, x, 0.018, z, { seg: 12 }); plate(b, 0.12, 0.012, '업무 전달 체계 모형', 0, 0.0095, 0.0905, { ppm: 1600 });
    const ball = (q, x) => { q.ball('chrome:#eef0f2', R, x, -L, 0, { seg: 20, segV: 14 }); q.cyl(M, 0.0025, 0.0025, 0.006, x, -L + R - 0.001, 0, { seg: 6 }); for (const s of [-1, 1]) q.tube(M, [[x, 0, s * 0.072], [x, -L + R + 0.004, 0]], 0.0006, { seg: 4, n: 1 }); }; let l = null, r = null;
    b.at(-2 * R * 2, Y, 0, 0, () => { l = b.moving((q) => ball(q, 0), null); }); b.at(2 * R * 2, Y, 0, 0, () => { r = b.moving((q) => ball(q, 0), null); });
    b.act(0, 0.42, { label: '구슬 튕기기', type: 'toy', toy: 'cradle', r: 0.85, toast: ['딱, 딱, 딱. 업무가 옆으로 전달된다.', '가운데 셋은 가만히 있다. 결재 라인 같다.', '한쪽에서 하나, 반대쪽에서 하나. 공평하다.'] });
    const T = 0.76, A0 = 0.72, UP = 0.4, st = { k: 0, a: 0, l0: 0, r0: 0 }; b.at(0, Y, 0, 0, () => b.moving((q) => { for (const i of [-1, 0, 1]) ball(q, i * R * 2); }, (g, s) => {
      // 들어 올렸다가(UP 초) 놓는다. 왼쪽이 내려오면 오른쪽이 나가고, 반 박자마다 딱 소리. 12초쯤 뒤에는 다섯이 함께 살랑이다 멎는다
      if (s.fresh) { st.l0 = l.rotation.z; st.r0 = r.rotation.z; st.k = 0; } const h = s.hit; let a = 0, c = 0, m = 0;
      if (h < UP) { a = -lerp(-st.l0, A0, smooth(h / UP)); c = st.r0 * (1 - smooth(h / 0.25)); } else if (h < 26) { const t = h - UP, q = cos(t / T * TAU), E = A0 * exp(-t / 4.3); m = 0.05 * (1 - exp(-t / 5)) * exp(-t / 6) * q; a = -Math.max(0, q) * E; c = Math.max(0, -q) * E; const k = Math.floor(t / T * 2 + 0.5); if (k !== st.k && t < 13) { st.k = k; if (E > 0.015) s.audio.play('cradle_clack', { x: s.x, z: s.z, gain: clamp(E / A0 * 1.3, 0.08, 1) }); } }
      l.rotation.z = a - m; r.rotation.z = c - m; g.matrixAutoUpdate = false; g.matrix.set(1, m, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); g.matrixWorldNeedsUpdate = true;
    }, { r: 9, toy: 'cradle' }));
  },

  // 징. 폭 1.2, 높이 1.4. 징채가 와서 치고 돌아간다
  gong(b) {
    const F = BLACK, G = BRASS, H = 1.3, X = 0.47; for (const s of [-1, 1]) { b.box(F, 0.07, H, 0.07, s * X, 0.06, 0, { r: 0.008 }); b.box(F, 0.09, 0.075, 0.5, s * X, 0, 0, { r: 0.016 }); b.box(G, 0.092, 0.045, 0.012, s * X, 0.012, 0.246, { r: 0.004 }); b.box(G, 0.092, 0.045, 0.012, s * X, 0.012, -0.246, { r: 0.004 }); b.box(G, 0.076, 0.03, 0.076, s * X, 0.075, 0, { r: 0.004 }); b.box(G, 0.076, 0.02, 0.076, s * X, H - 0.02, 0, { r: 0.004 }); for (const z of [-1, 1]) b.tf(s * X, 0.075, z * 0.13, { rx: z * -0.72 }, () => b.box(F, 0.05, 0.16, 0.028, 0, 0, 0, { r: 0.004 })); b.tf(s * 0.6, H + 0.012, 0, { rz: s * 0.28 }, () => { b.box(F, 0.17, 0.075, 0.092, 0, 0, 0, { r: 0.012 }); b.box(G, 0.012, 0.079, 0.096, s * 0.082, -0.002, 0, { r: 0.004 }); }); }
    b.box(F, 1.08, 0.085, 0.09, 0, H, 0, { r: 0.01 }); b.box(F, 0.9, 0.055, 0.04, 0, 0.17, 0, { r: 0.006 }); b.box(F, 0.42, 0.13, 0.022, 0, 0.232, 0, { r: 0.006 }); b.box(G, 0.4, 0.11, 0.003, 0, 0.242, 0.0115); plate(b, 0.39, 0.1, '계약 성사 징\n성사된 계약에만 칠 것', 0, 0.297, 0.0135, { ppm: 900 }); b.cyl(G, 0.005, 0.005, 0.05, X + 0.045, 1.13, 0.045, { rx: HP, seg: 8 }); for (const x of [-0.17, 0.17]) b.box(G, 0.03, 0.02, 0.1, x, H - 0.018, 0, { r: 0.003 });
    b.collide(1.1, 0.2, 0, 0, { h: 1.42 }); b.act(0, 0.62, { label: '징 치기', type: 'toy', toy: 'gong', r: 1.1, toast: ['징- 계약이 성사된 것 같다.', '징- 아직 검토 중이지만 일단 쳤다.', '징- 옆 부서가 모두 고개를 들었다.', '징- 누가 축하 인사를 보내올 것 같다.'] });
    let mal = null; b.at(0, 0, 0, 0, () => { mal = b.moving((q) => { q.cyl('timber:#c79a63', 0.0085, 0.011, 0.36, 0, -0.33, 0, { seg: 10 }); q.ball('timber:#c79a63', 0.013, 0, 0.032, 0, { seg: 8, segV: 6 }); q.cyl('timber:#b33a30', 0.041, 0.041, 0.052, 0, -0.386, 0, { seg: 18 }); for (const k of [-0.39, -0.334]) q.lathe('timber:#b33a30', [[0, -0.004], [0.034, -0.004], [0.041, 0.002], [0.034, 0.008], [0, 0.008]], 0, k, 0, { seg: 18 }); q.cyl('timber:#f0ece2', 0.0415, 0.0415, 0.012, 0, -0.366, 0, { seg: 18 }); }, null); });
    const st = { a: 0, v: 0, n: 0, t: 9 }, rest = [X + 0.045, 1.125, 0.062], up = [0.1, 1.06, 0.36], HIT = 0.44, W = TAU * 0.74; mal.position.set(...rest);
    b.at(0, H - 0.02, 0, 0, () => b.moving((q) => { const cy = -0.47, M = (c, p) => turned(q, 'metal:' + c, p, 0, cy, 0, 48, HP); M('#9a7030', [[0, -0.006], [0.2, -0.012], [0.31, -0.02], [0.32, -0.062], [0.331, -0.062], [0.333, -0.03], [0.326, -0.01]]); M('#c4964a', [[0.326, -0.01], [0.3, -0.001], [0.268, -0.004]]); M('#8a6229', [[0.268, -0.004], [0.2, 0.0], [0.105, 0.004]]); M('#d0a556', [[0.105, 0.004], [0.088, 0.008], [0.072, 0.02], [0.045, 0.031], [0, 0.035]]); for (const x of [-0.17, 0.17]) { q.cyl('metal:#6d2420', 0.006, 0.006, 0.222, x, cy + 0.262, -0.012, { seg: 7 }); q.ball('metal:#6d2420', 0.012, x, cy + 0.262, 0.004, { seg: 8, segV: 6 }); } }, (g, s) => {
      const h = s.hit; if (h > HIT && h < 1.5 && st.n !== s.n) { st.n = s.n; st.v += W * 0.15; st.t = 0; s.audio.play('gong', { x: s.x, z: s.z, gain: 1.1 }); notes(s, 1.5, 4); } st.t += s.dt; swing(st, s.dt, W, 0.075); g.rotation.x = st.a; g.rotation.y = 0.018 * exp(-st.t / 0.9) * sin(st.t * 34); g.position.z = 0.003 * exp(-st.t / 0.7) * sin(st.t * 47);
      let k, f; if (h < 0.3) { k = smooth(h / 0.3); f = -0.62 * k; } else if (h < HIT) { k = 1; f = lerp(-0.62, 0.98, ((h - 0.3) / (HIT - 0.3)) ** 1.7); } else if (h < 1.55) { k = 1 - smooth((h - 0.85) / 0.7); f = lerp(0.98, 0, smooth((h - HIT) / 0.5)); } else { k = 0; f = 0; } mal.position.set(lerp(rest[0], up[0], k), lerp(rest[1], up[1], k) + 0.06 * sin(k * PI), lerp(rest[2], up[2], k)); mal.rotation.x = f; mal.rotation.z = -0.12 * k;
    }, { r: 20, toy: 'gong' }));
  },

  // 샌드백. 물을 채운 받침 위에 서 있다. 높이 1.68
  punchBag(b) {
    turned(b, 'plastic:#1b1c1f', [[0, 0], [0.275, 0], [0.285, 0.02], [0.28, 0.17], [0.25, 0.235], [0.16, 0.275], [0.075, 0.29], [0, 0.29]], 0, 0, 0, 36); turned(b, 'plastic:#c8322c', [[0.2825, 0.075], [0.2845, 0.08], [0.2835, 0.1], [0.2815, 0.104]], 0, 0, 0, 36); b.cyl('plastic:#3a3c41', 0.028, 0.028, 0.012, 0.17, 0.262, 0.08, { rx: 0.3, seg: 14 }); plate(b, 0.13, 0.036, '스트레스 해소용\n사내 비품', 0, 0.134, 0.2838, { ppm: 1100, bg: '#e9ebee', fg: '#1c1d20' });
    b.collide(0.46, 0.46, 0, 0, { h: 1.55 }); b.act(0, 0.55, { label: '샌드백 치기', type: 'toy', toy: 'bag', r: 1.15, toast: ['퍽. 월요일이 조금 밀려났다.', '퍽. 곧 돌아온다. 월요일이 원래 그렇다.', '퍽. 속이 후련하다. 메일은 그대로다.', '퍽. 뒤쪽에는 화요일이 있다.'] });
    const pic = picture('monday', 256, 256, (g, W) => { g.fillStyle = '#1d1e21'; g.fillRect(0, 0, W, W); g.fillStyle = '#c8322c'; g.fillRect(0, 22, W, 9); g.fillRect(0, 222, W, 9); g.fillStyle = '#e9e9e6'; g.fillRect(0, 13, W, 7); g.fillRect(0, 233, W, 7); g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1; for (const x of [64, 192]) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x, 221); g.stroke(); } g.save(); g.scale(1.12, 1); [['월요일', 128], ['화요일', 0], ['화요일', 256]].forEach(([s, x]) => [...s].forEach((c, i) => txt(g, c, x / 1.12, 76 + i * 51, 47, x === 128 ? '#f6f5f1' : '#8f9196', 900))); g.restore(); });
    const st = { x: { a: 0, v: 0 }, z: { a: 0, v: 0 } }, ax = new V3(), W = TAU * 0.92, e = new THREE.Euler().setFromRotationMatrix(b.top, 'YXZ').y, R = 0.165, B = 0.13, T = 1.38;
    b.at(0, 0.28, 0, 0, () => { const g = b.moving((q) => { const C = 'plastic:#26272b'; for (let i = 0; i < 6; i++) q.ring('plastic:#8d9196', 0.042, 0.0085, 0, 0.012 + i * 0.019, 0, { rx: HP + 0.09, seg: 18, segT: 6 }); turned(q, C, [[0, B - 0.03], [0.08, B - 0.03], [0.14, B - 0.012], [R - 0.004, B + 0.02], [R, B + 0.05]], 0, 0, 0, 32); turned(q, C, [[R, T - 0.05], [R - 0.004, T - 0.02], [0.14, T + 0.012], [0.08, T + 0.028], [0, T + 0.03]], 0, 0, 0, 32); }, (g, s) => {
      if (s.fresh) { let dx = s.x - (s.by?.x ?? s.x), dz = s.z - (s.by?.z ?? s.z - 1); const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d; const u = dx * cos(e) - dz * sin(e), v = dx * sin(e) + dz * cos(e), k = W * 0.36; st.x.v += u * k; st.z.v += v * k; s.audio.play('bag_thud', { x: s.x, z: s.z }); s.marks.burst(s.x - dx * 0.2, 1.25, s.z - dz * 0.2, '★', 4); }
      swing(st.x, s.dt, W, 0.12); swing(st.z, s.dt, W, 0.12); const a = Math.hypot(st.x.a, st.z.a); if (a > 0.0004) g.quaternion.setFromAxisAngle(ax.set(st.z.a / a, 0, -st.x.a / a), Math.min(a, 0.62)); else g.quaternion.identity();
    }, { r: 16, toy: 'bag' }); const c = new THREE.CylinderGeometry(R, R, T - B - 0.1, MODE.lite ? 20 : 36, 1, true); c.rotateY(PI); c.translate(0, (T + B) / 2, 0); const m = new THREE.Mesh(c, coat('monday', pic, 0.42)); m.name = 'bag'; g.add(m); });
  },

  // 괘종시계. 0.54 x 0.3 x 2.16. 1초에 한 번 똑딱, 정각에는 시각만큼 종을 친다
  pendulumClock(b) {
    const K = 'timber:#3e2a1d', D = 'timber:#2a1c13', G = BRASS, d = 0.28; b.box(K, 0.54, 0.09, 0.3, 0, 0, 0, { r: 0.006 }); b.box(K, 0.5, 0.33, d - 0.01, 0, 0.09, 0, { r: 0.004 }); b.box(D, 0.36, 0.2, 0.008, 0, 0.155, d / 2 - 0.004, { r: 0.004 }); b.box(K, 0.33, 0.17, 0.012, 0, 0.17, d / 2 - 0.004, { r: 0.005 }); b.box(K, 0.53, 0.035, 0.295, 0, 0.42, 0, { r: 0.008 });
    // 몸통: 속이 빈 통. 유리문 안에 추와 진자
    const y0 = 0.455, h1 = 1.0; b.box(D, 0.4, h1, 0.016, 0, y0, -0.1); for (const s of [-1, 1]) { b.box(K, 0.03, h1, 0.23, s * 0.195, y0, 0, { r: 0.003 }); b.box(K, 0.055, h1, 0.024, s * 0.155, y0, 0.108, { r: 0.004 }); b.cyl(G, 0.009, 0.009, h1 - 0.12, s * 0.203, y0 + 0.06, 0.106, { seg: 10 }); for (const y of [0.05, h1 - 0.07]) b.cyl(G, 0.013, 0.013, 0.02, s * 0.203, y0 + y, 0.106, { seg: 10 }); } for (const y of [y0, y0 + h1 - 0.06]) b.box(K, 0.27, 0.06, 0.024, 0, y, 0.108, { r: 0.004 }); b.box(D, 0.38, 0.012, 0.2, 0, y0, 0); b.plane('glass:#e8eef0', 0.258, h1 - 0.12, 0, y0 + h1 / 2, 0.111); b.box(G, 0.012, 0.05, 0.01, 0.118, y0 + 0.5, 0.124, { r: 0.003 }); b.box(K, 0.54, 0.04, 0.3, 0, y0 + h1, 0, { r: 0.008 });
    for (const [x, y] of [[-0.08, 0.86], [0.08, 0.98]]) { b.cyl('chrome:#b98d48', 0.024, 0.024, 0.15, x, y, -0.045, { seg: 18 }); b.lathe('chrome:#b98d48', [[0.024, 0], [0.02, 0.012], [0.006, 0.02], [0, 0.02]], x, y + 0.15, -0.045, { seg: 14 }); b.cyl(G, 0.0015, 0.0015, 1.49 - y - 0.16, x, y + 0.165, -0.045, { seg: 4 }); }
    // 머리: 글자판
    const Y = 1.735; b.box(K, 0.48, 0.48, 0.27, 0, y0 + h1 + 0.04, -0.006, { r: 0.005 }); b.box(D, 0.41, 0.41, 0.006, 0, Y - 0.205, 0.1295); for (const s of [-1, 1]) { b.cyl(K, 0.017, 0.02, 0.42, s * 0.228, Y - 0.21, 0.12, { seg: 14 }); for (const y of [-0.225, 0.2]) b.cyl(G, 0.022, 0.022, 0.02, s * 0.228, Y + y, 0.12, { seg: 14 }); } b.tf(0, Y, 0.133, { rx: HP }, () => b.lathe(G, [[0.178, 0], [0.19, 0], [0.192, 0.008], [0.182, 0.014], [0.176, 0.006]], 0, 0, 0, { seg: 40 })); b.decal(0.36, 0.36, (g, W) => { const c = W / 2; g.fillStyle = '#f2ecdc'; g.beginPath(); g.arc(c, c, c, 0, 7); g.fill(); g.strokeStyle = '#2b241c'; g.lineWidth = W * 0.005; for (const r of [0.96, 0.89]) { g.beginPath(); g.arc(c, c, c * r, 0, 7); g.stroke(); } for (let i = 0; i < 60; i++) { const a = i * PI / 30; g.lineWidth = i % 5 ? 1 : 4; g.beginPath(); g.moveTo(c + sin(a) * c * 0.89, c - cos(a) * c * 0.89); g.lineTo(c + sin(a) * c * 0.96, c - cos(a) * c * 0.96); g.stroke(); } ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((s, i) => { g.save(); g.translate(c, c); g.rotate(i * PI / 6); g.font = `700 ${W * 0.105}px "Noto Serif KR", "Nanum Myeongjo", serif`; g.fillStyle = '#2b241c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 0, -c * 0.74); g.restore(); }); txt(g, '사장컴퍼니', c, W * 0.66, W * 0.05, '#5b4a34', 700); }, 0, Y, 0.1335, { ppm: 1100 }); b.at(0, Y, 0, 0, () => clockHands(b, 0.165, 0.137, { second: false, col: 'paint:#1d1814' })); b.cyl(G, 0.011, 0.011, 0.008, 0, Y - 0.004, 0.142, { rx: HP, seg: 12 });
    // 지붕 장식
    b.box(K, 0.53, 0.035, 0.3, 0, 1.975, 0, { r: 0.007 }); b.extrude(K, [[-0.255, 0], [0.255, 0], [0.255, 0.03], [0.17, 0.05], [0.09, 0.115], [0.035, 0.125], [0.03, 0.09], [-0.03, 0.09], [-0.035, 0.125], [-0.09, 0.115], [-0.17, 0.05], [-0.255, 0.03]], 0.045, 0, 2.008, 0.1); for (const [x, y] of [[-0.235, 2.01], [0.235, 2.01], [0, 2.09]]) b.lathe(G, [[0, 0], [0.012, 0], [0.007, 0.012], [0.02, 0.032], [0.016, 0.05], [0.004, 0.062], [0, 0.078]], x, y + 0.026, 0.1, { seg: 14 }); plate(b, 0.17, 0.026, '정각을 알립니다. 퇴근은 아닙니다', 0, 0.437, 0.1482, { ppm: 1700, bg: '#b8935a', fg: '#2a1c13' });
    b.collide(0.54, 0.3, 0, 0, { h: 2.1 }); const st = { k: -1, s: -1 };
    b.at(0, 1.44, -0.045 + 0.05, 0, () => b.moving((q) => { q.box('chrome:#a88450', 0.012, 0.68, 0.004, 0, -0.68, 0); q.tf(0, -0.7, 0, { rx: HP }, () => q.lathe('chrome:#cfa65e', [[0, -0.01], [0.05, -0.007], [0.074, 0], [0.066, 0.006], [0.04, 0.013], [0, 0.015]], 0, 0, 0, { seg: 32 })); q.cyl('chrome:#a88450', 0.005, 0.005, 0.05, 0, -0.81, 0, { seg: 8 }); }, (g, s) => {
      g.rotation.z = 0.062 * cos(s.t * PI); const k = Math.floor(s.t), e = s.t % 3600; if (k !== st.s) { if (st.s >= 0 && s.d < 4.5) s.audio.play('pendulum_tock', { x: s.x, z: s.z, gain: 1.05 - s.d / 5, rate: k % 2 ? 1.05 : 0.94 }); st.s = k; } // 양 끝에서 똑, 딱
      const n = Math.floor(e / 2.1), count = (Math.floor(s.t / 3600) + 11) % 12 + 1; if (n !== st.k) { if (n < count && (st.k >= 0 || n === 0) && e - n * 2.1 < 0.5) s.audio.play('clock_chime', { x: s.x, z: s.z }); st.k = n; }
    }, { r: 12 }));
  },

  // 바닥에 세우는 지구본. 지름 0.4, 높이 1.06
  globe(b) {
    const K = 'timber:#5b3d2a', G = BRASS, Y = 0.8, R = 0.2, r1 = 0.232; for (let i = 0; i < 4; i++) b.at(0, 0, 0, i * HP + PI / 4, () => { b.lathe(K, [[0, 0], [0.013, 0], [0.018, 0.02], [0.012, 0.05], [0.017, 0.12], [0.02, 0.3], [0.014, 0.4], [0.021, 0.42], [0.014, 0.44], [0.018, 0.6], [0.016, 0.745], [0.02, 0.76], [0, 0.765]], 0, 0, r1 + 0.004, { seg: 12 }); b.box(K, 0.022, 0.022, r1, 0, 0.17, r1 / 2, { r: 0.004 }); }); b.lathe(K, [[0, 0.155], [0.045, 0.155], [0.05, 0.18], [0.03, 0.2], [0.014, 0.23], [0, 0.235]], 0, 0, 0, { seg: 20 });
    turned(b, K, [[r1 - 0.016, 0], [r1 + 0.036, 0], [r1 + 0.04, 0.008], [r1 + 0.036, 0.018], [r1 - 0.014, 0.018], [r1 - 0.016, 0]], 0, Y - 0.04, 0, 48); turned(b, G, [[r1 - 0.012, 0.0185], [r1 + 0.02, 0.0185], [r1 + 0.02, 0.0205], [r1 - 0.012, 0.0205]], 0, Y - 0.04, 0, 48); b.collide(0.52, 0.52, 0, 0, { h: 1.0 });
    b.act(0, 0.55, { label: '지구본 돌리기', type: 'toy', toy: 'globe', r: 1.05, toast: ['지구가 돈다. 마감일은 그대로다.', '빙글. 본사는 여전히 같은 자리에 있다.', '손가락으로 짚은 곳은 태평양이었다. 휴가지로 보류.', '한 바퀴 돌았다. 출장비는 0원.'] });
    // 23.5도 기운 축. 놋쇠 고리는 가만히 있고 공만 돈다
    b.tf(0, Y, 0, { rz: -0.41 }, () => { b.tf(0, 0, 0, { ry: 0 }, () => { b.ring(G, R + 0.016, 0.0055, 0, 0, 0, { seg: 56, segT: 6 }); for (const s of [-1, 1]) { b.cyl(G, 0.008, 0.008, 0.026, 0, s * (R + 0.004) - 0.013, 0, { seg: 12 }); b.ball(G, 0.012, 0, s * (R + 0.028), 0, { seg: 10, segV: 7 }); } }); const st = { w: 0, a: 2.45 };
      const g = b.moving(() => {}, (g, s) => { if (s.fresh) { st.w = Math.min(15, st.w + 7.5); s.audio.play('globe_spin', { x: s.x, z: s.z }); } st.w *= exp(-s.dt * 0.62); if (st.w < 0.03) st.w = 0; st.a = (st.a + st.w * s.dt) % TAU; g.rotation.y = st.a; }, { r: 14, toy: 'globe' });
      const m = coat('world', world(), 0.32), n = MODE.lite ? 12 : 24; for (const k of [0, 1]) { const q = new THREE.SphereGeometry(R, n, MODE.lite ? 14 : 28, k * PI, PI), uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, lerp(0.002, 0.998, uv.getX(i)), lerp(0.004, 0.496, uv.getY(i)) + (k ? 0 : 0.5)); const o = new THREE.Mesh(q, m); o.name = 'globe'; g.add(o); } });
  },

  // 전광판. 벽에 붙는다(뒷면 z=0). y 는 밑면
  ledTicker(b, { w = 4.4, y = 2.72 } = {}) {
    const h = 0.216, n = Math.round(w / 0.0135); b.box(BLACK, w + 0.05, h + 0.05, 0.05, 0, y, 0.025, { r: 0.006 }); for (const s of [-1, 1]) b.box(CHROME, 0.012, h + 0.056, 0.054, s * (w / 2 + 0.028), y - 0.003, 0.026, { r: 0.003 }); b.light(0, y - 0.2, 0.5, { color: '#ffd9a0', power: 0.25, r: 2 });
    b.at(0, y + 0.025 + h / 2, 0.0515, 0, () => { const { m, u, time } = sign(); b.moving(() => {}, (g, s) => { u.uN.value.x = n; u.uOff.value = Math.floor(s.t * 26) % Math.max(1, Math.round(u.uN.value.y)); u.uBlink.value = s.t % 1 < 0.5 ? 1 : 0.12; time(s.t); }, { r: 26 }).add(Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(w, h), m), { name: 'ticker' })); });
  },

  // 전산 랙: 본래 물건에 그대로 두고, 작은 표시등만 골라내 한 장씩 깜빡이게 바꾼다
  serverRack(b, o = {}) {
    const list = [], c = new THREE.Color(), v = new V3(), P = [], C = [], S = [], inv = new THREE.Matrix4().copy(b.top).invert(), m = new THREE.Matrix4(); b.plane = (name, w, h, x = 0, y = 0, z = 0, q = {}) => { if (name.startsWith('glow:') && w < 0.012) { list.push([name.slice(5), w, h, x, y, z, b.top.clone()]); return b; } return Object.getPrototypeOf(b).plane.call(b, name, w, h, x, y, z, q); };
    try { PROPS_B.serverRack(b, o); } finally { delete b.plane; } const q = rng((o.seed || 1) * 31 + 5); for (const [col, w, h, x, y, z, t] of list) { c.set(col); m.multiplyMatrices(inv, t); const sd = q(); for (const [a, e] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set(x + a * w * 0.62, y + e * h * 0.8, z + 0.002).applyMatrix4(m); P.push(v.x, v.y, v.z); C.push(c.r, c.g, c.b); S.push(sd); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('seed', new THREE.Float32BufferAttribute(S, 1)); b.moving(() => {}, (_, s) => { blink().uniforms.uT.value = Math.floor(s.t * 20) / 20 % 512; }, { r: 14 }).add(Object.assign(new THREE.Mesh(g, blink()), { name: 'leds' }));
  },
};
