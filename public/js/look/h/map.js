// 점심 작전 지도: 지도 위에서 하는 알까기. 흰 말을 뒤로 당겼다 놓으면 튕겨 나가고, 그다음은 옆 건물의 검은 말이 스스로 한 번 튕긴다.
// 판 위의 미끄러짐과 부딪힘은 납작한 원들의 셈으로 하고(상대가 수를 미리 굴려 보는 것도 같은 셈이다), 판을 벗어나면 그때부터 떨어져 구른다.
import { hands } from '../hand.js';
import { BLACK, DARK, HP, PI, RED, TAU, THREE, V3, cb, fill, lim, line, mix, oval, rng, shade, spin, txt } from './kit.js';

const { sin, cos, abs, hypot, atan2, min, max, sign, random } = Math;
const MT = 0.8, MY = MT + 0.018, HX = 0.81, HZ = 0.46, R = 0.037, SLOW = 2.1, PULL = 0.2, FAST = 2.75, INK = '#17181b', HOT = '#c8352c';
const HOME = [[-0.42, 0.03], [-0.46, -0.14], [-0.46, 0.2], [-0.6, -0.055], [-0.6, 0.115]], SHOP = [0, 0.03], RS = 0.058;

/* ── 지형: 판 끝에서 잘린 등고선 언덕 둘과 건물 둘. 말은 여기에 부딪혀 튄다 ── */
const LH = 0.0105, HILLS = [{ x: 0.03, z: -0.375, r: 0.155, n: 5, k: 1.3 }, { x: -0.05, z: 0.42, r: 0.115, n: 2, k: 4.1 }], BLOCKS = [{ x: -0.715, z: -0.365, w: 0.13, d: 0.1 }, { x: 0.715, z: -0.365, w: 0.12, d: 0.1 }];
const blob = (h, k, a) => h.r * (1 - k * 0.17) * (1 + 0.1 * sin(a * 2 + h.k) + 0.05 * sin(a * 3 + h.k * 2.7) + 0.025 * cos(a * 5 + h.k));

/* ── 판 위의 셈 ── 몸통은 { x, z, vx, vz, r, m, w 도는 빠르기, a 방향, off } */
function slide(B, dt, ev) {
  let live = false; for (const b of B) {
    if (b.off) continue; const v = hypot(b.vx, b.vz); if (b.w) { b.a += b.w * dt; b.w *= 1 - 2.2 * dt; if (abs(b.w) < 0.05) b.w = 0; } if (!v) continue; live = true; const k = max(0, v - SLOW * dt) / v; b.vx *= k; b.vz *= k; b.x += b.vx * dt; b.z += b.vz * dt;
    for (const h of HILLS) { const dx = b.x - h.x, dz = b.z - h.z, d = hypot(dx, dz) || 1e-6; if (d > h.r * 1.18 + b.r) continue; const q = blob(h, 0, atan2(-dz, dx)) + b.r; if (d < q) bump(b, dx / d, dz / d, q - d, 0.55, ev); }
    for (const h of BLOCKS) { const px = lim(b.x, h.x - h.w / 2, h.x + h.w / 2), pz = lim(b.z, h.z - h.d / 2, h.z + h.d / 2), dx = b.x - px, dz = b.z - pz, d = hypot(dx, dz) || 1e-6; if (d < b.r) bump(b, dx / d, dz / d, b.r - d, 0.5, ev); }
    if (abs(b.x) > HX || abs(b.z) > HZ) { b.off = 1; ev?.('off', b); }
  }
  if (live) for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const a = B[i], b = B[j]; if (a.off || b.off || !(a.vx || a.vz || b.vx || b.vz)) continue; const dx = b.x - a.x, dz = b.z - a.z, s = a.r + b.r; if (abs(dx) > s || abs(dz) > s) continue; const d = hypot(dx, dz) || 1e-6; if (d >= s) continue;
    const nx = dx / d, nz = dz / d, ia = 1 / a.m, ib = 1 / b.m, o = (s - d) / (ia + ib); a.x -= nx * o * ia; a.z -= nz * o * ia; b.x += nx * o * ib; b.z += nz * o * ib; const rx = b.vx - a.vx, rz = b.vz - a.vz, vn = rx * nx + rz * nz; if (vn >= 0) continue;
    const J = -1.9 * vn / (ia + ib); a.vx -= J * ia * nx; a.vz -= J * ia * nz; b.vx += J * ib * nx; b.vz += J * ib * nz; const vt = (-rx * nz + rz * nx) * 7; a.w = lim(a.w + vt, -22, 22); b.w = lim(b.w + vt, -22, 22); ev?.('hit', a, b, -vn, nx, nz);
  }
  return live;
}
function bump(b, nx, nz, deep, e, ev) { b.x += nx * deep; b.z += nz * deep; const vn = b.vx * nx + b.vz * nz; if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vz -= (1 + e) * vn * nz; ev?.('wall', b, null, -vn, nx, nz); } }
const edge = (b) => min(HX - abs(b.x), HZ - abs(b.z)), SS = 1 / 240;

/* ── 그림 ── */
const poly = (h, k) => Array.from({ length: 40 }, (_, i) => { const a = i / 40 * TAU, q = blob(h, k, a); return [cos(a) * q, lim(sin(a) * q, h.z - HZ + 0.0005, h.z + HZ - 0.0005)]; });
function sheet(g, W, H) {
  const r = rng(27), k = W / (HX * 2), X = (x) => (x + HX) * k, Z = (z) => (z + HZ) * k, L = (p) => p.map(([x, z]) => [X(x), Z(z)]), way = (p, w, col) => line(g, L(p), col, w * k); fill(g, '#9ca28a', 0, 0, W, H); for (let i = 0; i < 1400; i++) fill(g, r() < 0.5 ? 'rgba(255,255,240,.10)' : 'rgba(50,55,40,.08)', r() * W, r() * H, 1 + r() * 4, 1 + r() * 2);
  const ROAD = [[[-0.9, 0.03], [0.9, 0.03]], [[-0.265, -0.5], [-0.265, 0.5]], [[0.265, -0.5], [0.265, 0.5]], [[-0.9, -0.24], [-0.265, -0.235], [-0.15, -0.21], [0.2, -0.2], [0.265, -0.235], [0.9, -0.24]], [[-0.265, 0.3], [-0.1, 0.27], [0.12, 0.3], [0.265, 0.3], [0.9, 0.3]]]; for (const p of ROAD) way(p, 0.074, '#7f8570'); for (const p of ROAD) way(p, 0.066, '#c6c5b2'); g.setLineDash([k * 0.016, k * 0.014]); for (const p of ROAD) way(p, 0.0018, 'rgba(110,112,92,.7)'); g.setLineDash([]);
  // 위에서 본 건물들
  for (const [x, z, w, d] of [[-0.39, -0.35, 0.13, 0.1], [-0.55, -0.35, 0.1, 0.12], [-0.33, -0.13, 0.05, 0.09], [-0.7, -0.14, 0.11, 0.08], [-0.71, 0.17, 0.09, 0.1], [-0.35, 0.39, 0.09, 0.08], [-0.52, 0.4, 0.15, 0.07], [-0.72, 0.39, 0.1, 0.07], [0.4, -0.35, 0.16, 0.09], [0.57, -0.35, 0.09, 0.11], [0.34, -0.11, 0.06, 0.07], [0.71, -0.13, 0.1, 0.09], [0.71, 0.17, 0.11, 0.09], [0.35, 0.39, 0.1, 0.07], [0.52, 0.39, 0.13, 0.08], [-0.16, -0.1, 0.09, 0.07], [0.15, -0.1, 0.08, 0.08], [-0.15, 0.15, 0.1, 0.07], [0.17, 0.16, 0.06, 0.09]]) { fill(g, 'rgba(50,54,40,.28)', X(x - w / 2 + 0.006), Z(z - d / 2 + 0.008), w * k, d * k); fill(g, '#8a907a', X(x - w / 2), Z(z - d / 2), w * k, d * k); fill(g, '#adb19b', X(x - w / 2 + 0.003), Z(z - d / 2 + 0.003), (w - 0.006) * k, (d - 0.006) * k); fill(g, '#969b85', X(x + w * 0.1), Z(z - d * 0.3), w * 0.24 * k, d * 0.26 * k); }
  // 등고선의 바깥 줄과 그늘
  for (const h of HILLS) { shade(g, X(h.x + 0.01), Z(h.z + 0.012), h.r * 1.45 * k, h.r * 1.4 * k, 0.45); for (const q of [-0.5, -1.1]) line(g, poly(h, q).map(([x, y]) => [X(h.x + x), Z(h.z - y)]), 'rgba(80,86,66,.55)', k * 0.0016, 1); } for (const h of BLOCKS) shade(g, X(h.x + 0.01), Z(h.z + 0.014), h.w * 0.85 * k, h.d * 0.95 * k, 0.5);
  // 횡단보도와 작전선
  for (const x of [-0.19, 0.19]) for (let i = 0; i < 5; i++) fill(g, '#eeecdc', X(x - 0.022), Z(0.003 + i * 0.0125), 0.044 * k, 0.0072 * k); g.setLineDash([k * 0.014, k * 0.012]); line(g, L([[-0.66, -0.3], [-0.64, -0.24], [-0.3, -0.235], [-0.265, -0.2], [-0.265, 0], [-0.22, 0.03], [-0.07, 0.03]]), 'rgba(200,53,44,.85)', k * 0.0045); line(g, L([[0.66, -0.3], [0.64, -0.24], [0.3, -0.235], [0.265, -0.2], [0.265, 0], [0.22, 0.03], [0.07, 0.03]]), 'rgba(40,42,48,.7)', k * 0.0045); g.setLineDash([]);
  // 처음 자리와 국밥집 자리
  for (const s of [-1, 1]) for (const [x, z] of HOME) { g.strokeStyle = s < 0 ? 'rgba(250,248,238,.9)' : 'rgba(30,31,36,.75)'; g.lineWidth = k * 0.0024; g.setLineDash([k * 0.01, k * 0.007]); g.beginPath(); g.arc(X(-s * x), Z(z), (R + 0.006) * k, 0, 7); g.stroke(); } g.setLineDash([]); g.strokeStyle = 'rgba(200,53,44,.8)'; g.lineWidth = k * 0.003; for (const q of [0.066, 0.074]) { g.beginPath(); g.arc(X(SHOP[0]), Z(SHOP[1]), q * k, 0, 7); g.stroke(); }
  g.strokeStyle = 'rgba(40,44,32,.16)'; g.lineWidth = 1; for (let i = 1; i < 12; i++) line(g, [[W * i / 12, 0], [W * i / 12, H]], 'rgba(40,44,32,.16)', 1); for (let i = 1; i < 6; i++) line(g, [[0, H * i / 6], [W, H * i / 6]], 'rgba(40,44,32,.16)', 1);
  for (let i = 0; i < 12; i++) for (const y of [0.021, 0.979]) txt(g, '가나다라마바사아자차카타'[i], W * (i + 0.5) / 12, H * y, k * 0.018, '#3d412f', { w: 800 }); for (let i = 0; i < 6; i++) for (const x of [0.012, 0.988]) txt(g, i + 1, W * x, H * (i + 0.5) / 6, k * 0.018, '#3d412f', { w: 800 });
  const word = (t, x, z, s, col = '#33372a', o = {}) => txt(g, t, X(x), Z(z), k * s, col, { w: 800, ...o }); word('횡단보도', -0.19, 0.077, 0.014); word('신호 90초', 0.19, 0.077, 0.014); word('우리 사옥', -0.56, -0.27, 0.017); word('옆 건물', 0.575, -0.27, 0.017); word('뒷산', 0.235, -0.335, 0.017, '#4b5040', { a: 'left' }); word('분식', 0.17, 0.16, 0.02, '#4b5040'); word('김밥', -0.15, 0.15, 0.02, '#4b5040'); word('11:57 출발', -0.545, -0.217, 0.015, HOT); word('신메뉴 미확인', 0.52, 0.392, 0.017, '#4b5040');
  // 접었던 자국
  for (const u of [0.25, 0.5, 0.75]) { fill(g, 'rgba(255,255,240,.22)', W * u - 2, 0, 2, H); fill(g, 'rgba(30,34,22,.2)', W * u, 0, 2, H); } fill(g, 'rgba(255,255,240,.18)', 0, H * 0.5 - 2, W, 2); fill(g, 'rgba(30,34,22,.16)', 0, H * 0.5, W, 2);
  // 지도 제목
  fill(g, '#e6e2cf', X(0.31), Z(0.205), 0.245 * k, 0.05 * k); g.strokeStyle = '#33372a'; g.lineWidth = k * 0.0016; g.strokeRect(X(0.313), Z(0.208), 0.239 * k, 0.044 * k); void oval;
}
const TONE = ['#8f9a7e', '#a0aa8f', '#b3bca2', '#c8cfb8', '#dde2cf'];
const flag = (b, x, y, z, t, o = {}) => { const w = o.w || 0.09, h = o.h || 0.09, H = 0.027; b.cyl('timber:#c9a46a', 0.0013, 0.0013, h, x, y, z, { seg: 6 }); b.decal(w, H, (g, W, Q) => { fill(g, o.bg || '#f4f3ef', 0, 0, W, Q); if (!o.bg) fill(g, HOT, 0, 0, W * 0.035, Q); txt(g, t, W * 0.52, Q * 0.54, Q * 0.6, o.fg || INK, { w: 800, max: W * 0.88 }); }, x + w / 2, y + h - H / 2, z, { ppm: 2600 / (b.fine || 1), ry: 0 }); b.plane('paper:' + (o.bg || '#e6e4dc'), w, H, x + w / 2, y + h - H / 2, z - 0.0006, { ry: PI }); };
// 말: 바둑돌 같은 받침에 숟가락, 젓가락, 포크가 꽂혀 있다
const PUCK = [[0, 0], [33.5, 0], [37, 3.5], [37, 9], [34, 13.5], [27, 15.4], [12, 16], [0, 16]], CHROME = 'chrome:#d4d7db', STEEL = 'metal:#4a4d55';
const puck = (q, col, rim) => { spin(q, col, 'puck', PUCK, 30); spin(q, rim, 'puckR', [[35.6, 5], [37.5, 5], [37.5, 7.6], [35.6, 7.6]], 30); };
const spoon = (q, lead) => { puck(q, 'gloss:#f3f0e7', RED); q.box(CHROME, 0.0048, 0.074, 0.0024, 0, 0.0155, 0); q.box(CHROME, 0.0064, 0.02, 0.0026, 0, 0.0155, 0); q.ball(CHROME, 0.0165, 0, 0.103, 0.001, { sx: 0.84, sy: 1.22, sz: 0.32, seg: 16, segV: 10 }); q.ball('metal:#8f939a', 0.0125, 0, 0.1035, 0.0031, { sx: 0.84, sy: 1.22, sz: 0.28, seg: 14, segV: 8 }); if (lead) { q.cyl('metal:#b9bdc4', 0.0011, 0.0011, 0.088, 0.02, 0.014, 0, { seg: 6 }); q.extrude('paper:' + HOT, [[0, 0], [0.036, 0.0095], [0, 0.019]], 0.0009, 0.0206, 0.082, 0); } };
const sticks = (q) => { puck(q, 'gloss:#f3f0e7', RED); for (const s of [-1, 1]) { q.cyl('timber:#5a3a28', 0.0029, 0.0017, 0.108, s * 0.0055, 0.0155, 0, { seg: 8, rz: s * -0.05 }); q.cyl(RED, 0.0031, 0.0031, 0.01, s * 0.0078, 0.112, 0, { seg: 8, rz: s * -0.05 }); } };
const fork = (q, lead) => { puck(q, 'gloss:#1d1e23', 'metal:#8f939a'); q.box(STEEL, 0.0052, 0.066, 0.0022, 0, 0.0155, 0); q.extrude(STEEL, [[-0.0026, 0], [0.0026, 0], [0.0105, 0.009], [0.0105, 0.019], [-0.0105, 0.019], [-0.0105, 0.009]], 0.0021, 0, 0.078, 0); for (const x of [-1, 0, 1]) q.box(STEEL, 0.0037, 0.029, 0.002, x * 0.0084, 0.096, 0); if (lead) { q.cyl('metal:#8f939a', 0.0011, 0.0011, 0.088, -0.02, 0.014, 0, { seg: 6 }); q.extrude('paper:#5d6068', [[0, 0], [-0.036, 0.0095], [0, 0.019]], 0.0009, -0.0206, 0.082, 0); } };
// 국밥집: 가운데에 놓인 말. 아무 편도 아니고 무겁다
const diner = (q) => {
  spin(q, 'timber:#6b4a33', 'dinB', [[0, 0], [54, 0], [58, 3.5], [58, 8], [55, 11], [0, 11]], 34); q.at(0, 0.011, -0.01, 0, () => {
    const w = 0.082, d = 0.05, h = 0.044; q.box('paint:#efeeea', w, h, d, 0, 0, 0); q.extrude('paint:#2f3036', [[-d / 2 - 0.006, 0], [d / 2 + 0.006, 0], [0, h * 0.55]], w + 0.012, 0, h, 0, { ry: HP }); q.box('paint:#2a2b30', w * 0.24, h * 0.6, 0.002, -w * 0.26, 0, d / 2); q.box('glow:#ffd98a', w * 0.34, h * 0.3, 0.002, w * 0.2, h * 0.2, d / 2); q.box(DARK, w * 0.98, 0.024, 0.003, 0, h * 0.66, d / 2 + 0.004); q.decal(w * 0.95, 0.021, (g, W, H) => { fill(g, HOT, 0, 0, W, H); txt(g, '국밥', W / 2, H * 0.54, H * 0.82, '#fff', { w: 900 }); }, 0, h * 0.66 + 0.012, d / 2 + 0.0059, { ppm: 2400 / (q.fine || 1) });
    flag(q, -0.03, h + 0.02, -0.004, '줄 40분', { w: 0.066, h: 0.052, bg: HOT, fg: '#fff' });
  }); q.at(0.03, 0.011, 0.035, 0, () => { spin(q, 'gloss:#2a2b30', 'pot', [[0, 0], [11, 1], [15, 7], [15.5, 14], [13.4, 14], [12, 9], [0, 8]], 20); q.cyl('paint:#e9dcc4', 0.0128, 0.0128, 0.001, 0, 0.0115, 0, { seg: 14 }); });
};
// 바닥에 닿는 점들. 떨어져 구를 때 쓴다
const ring = (r, y) => Array.from({ length: 8 }, (_, i) => new V3(cos(i / 8 * TAU) * r, y, sin(i / 8 * TAU) * r)), TOUCH = { man: [...ring(R, 0.002), ...ring(R, 0.012), new V3(0.01, 0.122, 0), new V3(-0.01, 0.122, 0)], shop: [...ring(RS, 0.002), ...ring(RS, 0.009), ...[-1, 1].flatMap((s) => [new V3(s * 0.046, 0.055, 0.018), new V3(s * 0.046, 0.055, -0.038), new V3(s * 0.046, 0.08, -0.01)])] }, LIE = { man: 1.84, shop: 1.62 };

const tall = () => innerWidth < innerHeight;
export default hands({
  page: 1536, sheet: 512, noreset: 1, zoom: [0.5, 1.15],
  views: () => [{ t: '점심 작전 지도', ...(tall() ? { at: [-0.05, MY - 0.02, 0], az: -90, el: 62, d: 1.28 } : { at: [0, MY - 0.03, 0.01], d: innerWidth / innerHeight > 1.55 ? 1.8 : 2.05, el: 54 }), fov: 40, free: 50, solo: 1, noreset: 1, do: { label: '다시 놓기', run: (c) => c.state.hand.reset() } }],
  make(b, c, H) {
    const r = rng(27); cb(b, 'timber:#4a3324', HX * 2, 0.018, HZ * 2, 0, MT, 0, { r: 0.003 }); b.decal(HX * 2 - 0.016, HZ * 2 - 0.016, (g, W, Q) => { g.translate(-0.008 * W / (HX * 2 - 0.016), -0.008 * W / (HX * 2 - 0.016)); sheet(g, W * HX * 2 / (HX * 2 - 0.016), Q * HZ * 2 / (HZ * 2 - 0.016)); }, 0, MY + 0.0004, 0, { ppm: 945 / (b.fine || 1), rx: -HP }); b.decal(0.236, 0.042, (g, W, Q) => { fill(g, '#e6e2cf', 0, 0, W, Q); txt(g, '점심 작전 지도', W * 0.5, Q * 0.38, Q * 0.5, INK, { w: 900, max: W * 0.94 }); txt(g, '축척 1 : 배고픈 만큼', W * 0.5, Q * 0.8, Q * 0.25, '#4b5040', { w: 700 }); }, 0.4325, MY + 0.0009, 0.23, { ppm: 1500 / (b.fine || 1), rx: -HP });
    for (const h of HILLS) for (let k = 0; k < h.n; k++) b.extrude('paint:' + TONE[min(4, k + (h.n < 3 ? 1 : 0))], poly(h, k), LH, h.x, MY + LH * (k + 0.5), h.z, { rx: -HP });
    const top = (h, x, z) => { let k = 0; while (k < h.n && hypot(x - h.x, z - h.z) < blob(h, k, atan2(h.z - z, x - h.x)) * 0.98) k++; return MY + k * LH; }; for (let i = 0; i < 26; i++) { const h = HILLS[i < 20 ? 0 : 1], a = r() * TAU, q = (0.25 + r() * 0.62) * h.r, x = h.x + cos(a) * q, z = h.z + sin(a) * q; if (abs(z) > HZ - 0.012 || hypot(x - h.x + 0.03, z - h.z) < 0.03) continue; const y = top(h, x, z), t = 0.026 + r() * 0.016; b.cyl('timber:#7a5c3e', 0.0012, 0.0012, 0.01, x, y, z, { seg: 5 }); spin(b, i % 4 ? 'paint:#6f8163' : 'paint:#58694f', 'fir' + (i % 3), [[0, 0], [9 + i % 3, 0], [0.6, 30 + (i % 3) * 5]], 9, x, y + 0.006, z, { s: t / 0.035 }); }
    flag(b, 0.0, MY + LH * 5, -0.4, '지름길 아님', { w: 0.096, h: 0.07 }); flag(b, -0.03, MY + LH * 2, 0.43, '비 오면 후퇴', { w: 0.1, h: 0.066 }); b.tf(-0.085, MY + LH * 2, 0.425, { rz: 0.1 }, () => { b.cyl('timber:#c9a46a', 0.0014, 0.0014, 0.06, 0, 0, 0, { seg: 6 }); spin(b, 'paper:' + HOT, 'umb', [[38, 0], [37, 3], [22, 13], [1, 19]], 12, 0, 0.046, 0); spin(b, 'paper:#e9a49e', 'umbi', [[1, 18], [22, 12], [37, 2], [38, 0]], 12, 0, 0.0455, 0); });
    // 사옥과 옆 건물
    const house = (q, w, d, h, body, t, lit) => b.at(q.x, MY, q.z, 0, () => { b.box(BLACK, w, 0.01, d, 0, 0, 0); b.box(body, w - 0.01, h, d - 0.01, 0, 0.01, 0); b.box(BLACK, w - 0.004, 0.005, d - 0.004, 0, h + 0.01, 0); b.box('timber:#a9774a', w * 0.7, 0.003, d * 0.6, 0, h + 0.015, 0); b.box('paint:#b5b5b0', 0.022, 0.014, 0.018, w * 0.2, h + 0.018, -d * 0.14); for (const s of [0, 1]) b.at(0, 0, 0, s ? -q.x / abs(q.x) * -HP : 0, () => { const ww = s ? d : w, zz = (s ? w : d) / 2 - 0.0045; b.decal(ww - 0.016, h - 0.006, (g, W, Q) => { fill(g, t ? '#e9e9ec' : '#6a6d75', 0, 0, W, Q); for (let e = 0; e < 5; e++) for (let a = 0; a < 5; a++) fill(g, (e * 3 + a * 5 + s) % 7 === lit ? '#ffd98a' : t ? '#2c3441' : '#aab0ba', W * (0.06 + a * 0.185), Q * (0.05 + e * 0.19), W * 0.135, Q * 0.12); }, 0, 0.01 + h / 2, zz, { ppm: 900 / (b.fine || 1) }); }); });
    house(BLOCKS[0], 0.13, 0.1, 0.11, 'gloss:#e9e9ec', 1, 2); house(BLOCKS[1], 0.12, 0.1, 0.09, 'paint:#6a6d75', 0, 3);

    /* ── 말과 그늘, 겨눔 표시 ── */
    const B = [], add = (id, side, x, z, a, o) => { const p = H.own(id, { at: [x, MY, z], ry: a, hint: side === 'w', keep: false, grab: () => side === 'w' && ST.s === 'mine' && !B[ST.ix(id)].off, held: () => take(id), drag: (q, dx, dy) => pull(dx, dy), drop: () => loose(), ...o }); B.push({ id, p, side, x, z, a, vx: 0, vz: 0, w: 0, r: R, m: 1, off: 0, home: [x, z, a], kind: 'man', tx: 0, tz: 0, ux: 0, uz: 0, y: 0 }); return B.at(-1); };
    const ST = (H.war = { s: 'mine', B, ix: (id) => B.findIndex((q) => q.id === id), t: 0, aim: null, idle: 0, go: null }); HOME.forEach(([x, z], i) => add('w' + i, 'w', x, z, [0.1, -0.2, 0.25, 0.1, -0.15][i], i === 0 ? { make: (q) => spoon(q, 1) } : i === 1 ? { make: sticks } : i === 2 ? { make: (q) => spoon(q) } : { like: i === 3 ? 'w2' : 'w1' })); HOME.forEach(([x, z], i) => add('b' + i, 'b', -x, z, [-0.1, 0.2, -0.25, -0.1, 0.15][i], i === 0 ? { make: (q) => fork(q, 1) } : i === 1 ? { make: (q) => fork(q) } : { like: 'b1' })); const shop = add('shop', '', SHOP[0], SHOP[1], 0, { make: diner }); Object.assign(shop, { r: RS, m: 3, kind: 'shop' });
    const flat = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...o }), cv = document.createElement('canvas'); cv.width = cv.height = 64; const g2 = cv.getContext('2d'); if (g2) shade(g2, 32, 32, 32, 32, 0.75); const own = (m, o = 1) => { m.userData.own = true; m.frustumCulled = false; m.renderOrder = o; H.root.add(m); return m; };
    const shades = own(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-HP), flat({ map: new THREE.CanvasTexture(cv) }), B.length)), dots = own(new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14).rotateX(-HP), flat({ color: '#fff', opacity: 0.92 }), 26), 2), ghost = own(new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 36).rotateX(-HP), flat({ color: '#fff', opacity: 0.9 })), 2), band = own(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-HP), flat({ color: '#fff', opacity: 0.85 })), 2); dots.visible = ghost.visible = band.visible = false;
    const M = new THREE.Matrix4(), P = new V3(), S = new V3(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), UP = new V3(0, 1, 0), ray = new THREE.Raycaster(), inv = new THREE.Matrix4(), col = new THREE.Color(), W1 = new THREE.Color('#fffdf2'), W2 = new THREE.Color('#e23c2e'), K1 = new THREE.Color('#3a3c44');
    const snd = (n, gain, rate = 1) => H.play(n, { gain: min(1, gain), rate: rate * (0.95 + random() * 0.1) });

    /* ── 그림 맞추기 ── */
    const low = (b) => { let y = 1e9; for (const t of TOUCH[b.kind]) y = min(y, P.copy(t).applyQuaternion(b.p.q).y); return y; };
    function draw(b, i) {
      const p = b.p; if (!b.off) { const t = hypot(b.tx, b.tz); p.pos.set(b.x, MY + 0.0005 + b.y + t * b.r * 0.8, b.z); p.q.setFromAxisAngle(UP, b.a); if (t > 1e-4) p.q.premultiply(Q1.setFromAxisAngle(P.set(b.tz / t, 0, -b.tx / t), t)); } H.put(p);
      const k = b.off ? max(0, 1 - p.pos.y / 0.7) : max(0.3, 1 - b.y * 5), s = b.r * 2.9 * k * (b.off ? 1.3 : 1), sy = b.off ? 0.003 : MY + 0.0012; shades.setMatrixAt(i, M.compose(P.set(p.pos.x + 0.003, sy, p.pos.z + 0.005), Q0.identity(), S.set(s, 1, s))); shades.instanceMatrix.needsUpdate = true;
    }
    ST.draw = () => B.forEach(draw);

    /* ── 겨누기 ── */
    const spot = (x, y) => { const cam = c.G.state.camera; ray.setFromCamera({ x: x / innerWidth * 2 - 1, y: 1 - y / innerHeight * 2 }, cam); inv.copy(H.root.matrixWorld).invert(); const o = ray.ray.origin.applyMatrix4(inv), d = ray.ray.direction.transformDirection(inv), k = (MY - o.y) / d.y; return k > 0 ? [o.x + d.x * k, o.z + d.z * k] : null; };
    function take(id) { const b = B[ST.ix(id)], p = b.p; ST.idle = 0; ST.aim = { b, x: p.sx, y: p.sy, from: spot(p.sx, p.sy) || [b.x, b.z], dx: 0, dz: 0, l: 0, n: 0 }; snd('pick_up', 0.35, 1.3); }
    function pull(dx, dy) { const a = ST.aim; if (!a) return; a.x += dx; a.y += dy; const q = spot(a.x, a.y); if (q) set(a, a.from[0] - q[0], a.from[1] - q[1]); }
    function set(a, x, z) { let l = hypot(x, z); if (l > PULL) { x *= PULL / l; z *= PULL / l; l = PULL; } a.dx = x; a.dz = z; a.l = l; const n = Math.round(l / PULL * 10); if (n !== a.n) { if (a.b.side === 'w') snd('watch_click', 0.12 + n * 0.025, 0.8 + n * 0.05); a.n = n; } }
    // 그대로 놓으면 어디까지 가고 무엇에 먼저 닿나
    function reach(b, ux, uz, far) { let d = far, hit = null; for (const q of B) { if (q === b || q.off) continue; const ox = q.x - b.x, oz = q.z - b.z, t = ox * ux + oz * uz, s = hypot(ox * uz - oz * ux, 0), R2 = b.r + q.r; if (t <= 0 || s >= R2) continue; const e = t - Math.sqrt(R2 * R2 - s * s); if (e < d) { d = max(0, e); hit = q; } } const g = { x: b.x, z: b.z, r: b.r, m: 1, vx: ux, vz: uz, w: 0, a: 0, off: 0 }; for (let t = 0; t < d; t += 0.012) { g.x = b.x + ux * t; g.z = b.z + uz * t; let w = abs(g.x) > HX || abs(g.z) > HZ; for (const h of HILLS) { const dx = g.x - h.x, dz = g.z - h.z; if (hypot(dx, dz) < blob(h, 0, atan2(-dz, dx)) + b.r) w = true; } for (const h of BLOCKS) if (hypot(g.x - lim(g.x, h.x - h.w / 2, h.x + h.w / 2), g.z - lim(g.z, h.z - h.d / 2, h.z + h.d / 2)) < b.r) w = true; if (w) return [t, 'wall']; } return [d, hit]; }
    function show() {
      const a = ST.aim, on = a && a.l > 0.012; dots.visible = ghost.visible = band.visible = !!on; if (!on) return; const { b } = a, ux = a.dx / a.l, uz = a.dz / a.l, k = a.l / PULL, [d, hit] = reach(b, ux, uz, (FAST * k) ** 2 / 2 / SLOW), mine = b.side === 'w'; col.copy(mine ? W1 : K1).lerp(W2, mine ? k * k : k * 0.5); dots.material.color.copy(col); band.material.color.copy(col); ghost.material.color.copy(col);
      let n = 0; for (let t = b.r + 0.02; t < d - 0.004 && n < 26; t += 0.038 + n * 0.0008) { const s = 0.0068 * (1 - 0.5 * t / max(d, 0.2)); dots.setMatrixAt(n++, M.compose(P.set(b.x + ux * t, MY + 0.0022, b.z + uz * t), Q0.identity(), S.set(s, 1, s))); } dots.count = n; dots.instanceMatrix.needsUpdate = true;
      ghost.position.set(b.x + ux * d, MY + 0.0021, b.z + uz * d); ghost.scale.set(b.r, 1, b.r); ghost.visible = hit !== 'wall'; const L = a.l + b.r; band.position.set(b.x - ux * L / 2, MY + 0.002, b.z - uz * L / 2); band.rotation.y = atan2(ux, uz); band.scale.set(0.004 + 0.007 * (1 - k * 0.5), 1, L);
    }
    function loose() { const a = ST.aim; if (!a) return; if (a.l < 0.014) { ST.aim = null; show(); H.say('뒤로 당겼다 놓는다.', 1800); return; } ST.go = a; } // 그만 볼 때에도 불리므로 다음 걸음에서 튕긴다
    function flick(a) { const { b } = a, v = FAST * a.l / PULL; b.vx = a.dx / a.l * v; b.vz = a.dz / a.l * v; b.w = (random() - 0.5) * 5; ST.by = b.side; ST.aim = null; ST.s = 'run'; ST.n = (ST.n || 0) + 1; show(); snd('tap_wood', 0.35 + v * 0.22, 0.9 + v * 0.1); H.buzz(); tell(); }

    /* ── 부딪힘과 떨어짐 ── */
    const kick = (b, x, z) => { b.ux += x * 9; b.uz += z * 9; };
    function ev(k, a, b, v, nx, nz) {
      if (k === 'hit') { const s = a.kind === 'shop' || b.kind === 'shop'; if (v > 0.03) snd(s ? 'tap_wood' : 'tap_stone', 0.1 + v * 0.42, s ? 0.75 : 1.15); const q = min(1, v * 0.5); kick(a, nx * q, nz * q); kick(b, -nx * q, -nz * q); if (v > 0.8) { H.puff((a.x + b.x) / 2, MY + 0.012, (a.z + b.z) / 2, { col: '#efe9d6', n: 5, speed: 0.35, size: 0.0025, life: 0.35, floor: MY }); H.buzz(); } }
      else if (k === 'wall') { if (v > 0.05) snd('tap_soft', 0.2 + v * 0.4, 1.2); kick(a, -nx * v * 0.4, -nz * v * 0.4); } else fall(a);
    }
    function fall(b) { const ox = abs(b.x) / HX > abs(b.z) / HZ ? sign(b.x) : 0, oz = ox ? 0 : sign(b.z), v = hypot(b.vx, b.vz) || 1, s = lim(v, 0.3, 1.15), x = b.vx / v * s + ox * 0.22, z = b.vz / v * s + oz * 0.22, q = hypot(x, z); b.v = new V3(x, 0, z); b.spin = new V3(z / q, 0, -x / q).multiplyScalar(5 + v * 2.4 + random() * 2); b.spin.y = b.w * 0.5; b.rest = 0; b.hits = 0; b.p.pos.y = MY; ST.fell = (ST.fell || 0) + 1; if (b.kind === 'man') snd('card_swish', 0.25, 1.2); }
    // 판을 벗어난 말: 돌면서 떨어지고, 바닥에서 튀고, 옆으로 눕는다
    function tumble(b, dt) {
      const p = b.p; if (b.off !== 1) return false; b.v.y -= 9.8 * dt; p.pos.addScaledVector(b.v, dt); const w = b.spin.length(); if (w > 0.01) p.q.premultiply(Q1.setFromAxisAngle(P.copy(b.spin).divideScalar(w), w * dt)).normalize(); let y = low(b);
      if (p.pos.y + y < 0.001) { p.pos.y = 0.001 - y; if (b.v.y < -0.25) { snd(b.kind === 'shop' ? 'tap_wood' : 'tap_plastic', 0.2 + abs(b.v.y) * 0.16, 0.85); if (!b.hits) H.puff(p.pos.x, 0.01, p.pos.z, { col: '#8d8a80', n: 7, speed: 0.4, size: 0.004, life: 0.5, floor: 0 }); b.v.y *= -0.34; b.v.x *= 0.6; b.v.z *= 0.6; b.spin.multiplyScalar(0.45); b.hits++; } else b.v.y = 0; }
      if (b.hits > 1 || b.rest) { b.rest += dt; b.v.x *= 1 - 5 * dt; b.v.z *= 1 - 5 * dt; b.spin.multiplyScalar(1 - 9 * dt); const u = P.copy(UP).applyQuaternion(p.q), l = hypot(u.x, u.z) || 1, a = LIE[b.kind], n = new V3(u.x / l * sin(a), cos(a), u.z / l * sin(a)); Q1.setFromUnitVectors(u.clone().normalize(), n); p.q.premultiply(Q0.identity().slerp(Q1, 1 - Math.exp(-12 * dt))).normalize(); p.pos.y = max(0.001 - low(b), min(p.pos.y, 0.001 - low(b) + 0.004)); if (b.rest > 0.9) { b.off = 2; b.v.set(0, 0, 0); } }
      return true;
    }

    /* ── 차례 ── */
    const left = (s) => B.filter((b) => b.side === s && !b.off).length, tell = () => { const n = `하양 ${left('w')}, 검정 ${left('b')}`; H.text(ST.s === 'mine' ? `내 차례. ${n}` : ST.s === 'over' ? ST.end : ST.s === 'run' && ST.by === 'w' ? n : `검정 차례. ${n}`); };
    const note = () => { H.data.b = B.map((b) => (b.off ? [b.p.pos.x, b.p.pos.y, b.p.pos.z, ...b.p.q.toArray()] : [b.x, b.z, b.a]).map((v) => Math.round(v * 1e3) / 1e3)); H.data.s = ST.s === 'over' ? ST.end : ST.next || (ST.s === 'mine' ? 'w' : 'b'); H.save(); };
    function settle() {
      const w = left('w'), k = left('b'), d = H.data; ST.fell = 0; d.w ||= 0; d.l ||= 0; const over = (won, t) => { ST.s = 'over'; if (won !== null) won ? d.w++ : d.l++; d.run = won ? 0 : won === false ? (d.run || 0) + 1 : d.run || 0; ST.end = `${t} ${d.w}승 ${d.l}패.`; H.say('', 1); if (won !== null) setTimeout(() => H.on && snd(won ? 'success' : 'gong', 0.6), 250); cheer(won === null ? '' : won ? 'w' : 'b'); };
      if (shop.off) over(ST.by !== 'w', ST.by === 'w' ? '내가 국밥집을 떨어뜨렸다. 졌다.' : '검정이 국밥집을 떨어뜨렸다. 이겼다.'); else if (!w && !k) over(null, '둘 다 전멸했다. 비겼다.'); else if (!k) over(true, '국밥집을 차지했다. 이겼다.'); else if (!w) over(false, '국밥집을 빼앗겼다. 졌다.'); else { ST.s = ST.by === 'w' ? 'theirs' : 'mine'; ST.t = 0; } tell(); note();
    }
    // 이긴 쪽은 국밥집 둘레로 뛰어가 꾸벅꾸벅 먹는다
    function cheer(s) { const l = B.filter((b) => b.side === s && !b.off); if (!l.length || shop.off) { for (const b of l) hop(b, b.x, b.z, 300, 3); return; } const spots = []; for (let i = 0; i < 12; i++) { const a = (s === 'w' ? PI : 0) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU / 12, x = shop.x + cos(a) * 0.125, z = shop.z + sin(a) * 0.125, f = { x, z, r: R }; if (edge(f) > R * 0.6 && HILLS.every((h) => hypot(x - h.x, z - h.z) > blob(h, 0, atan2(h.z - z, x - h.x)) + R) && spots.every((q) => hypot(q[0] - x, q[1] - z) > R * 2.05)) spots.push([x, z]); } l.forEach((b, i) => { const q = spots[i] || [b.x, b.z]; H.tween(200 + i * 150, () => {}, () => { if (ST.s === 'over') hop(b, q[0], q[1], 420, 1, () => { b.eat = 2.4; }); }); }); }
    function hop(b, x, z, ms, n = 1, done) { const x0 = b.x, z0 = b.z; H.tween(ms * n, (_, u) => { const k = u < 1 ? (u * n) % 1 : 1; b.x = mix(x0, x, u); b.z = mix(z0, z, u); b.y = sin(k * PI) * 0.045; }, () => { b.y = 0; snd('tap_wood', 0.3, 1.1); done?.(); note(); }); }
    // 상대: 여러 수를 미리 굴려 보고 가장 나은 것을 고른 뒤, 손이 조금 떨린다
    function think() {
      if (!ST.l) { ST.l = []; ST.best = null; const A = B.filter((b) => b.side === 'b' && !b.off), E = B.filter((b) => b.side === 'w' && !b.off); for (const a of A) for (const e of E) { const d = hypot(e.x - a.x, e.z - a.z), t = atan2(e.z - a.z, e.x - a.x); for (const o of [0, -0.9, 0.9]) for (const k of [0.62, 0.82, 1]) ST.l.push([a, t + Math.asin(min(0.9, o * R / d)), k]); } }
      for (let n = 0; n < 9 && ST.l.length; n++) { const [a, t, k] = ST.l.pop(), C = B.map((q) => ({ x: q.x, z: q.z, vx: 0, vz: 0, r: q.r, m: q.m, w: 0, a: 0, off: q.off, side: q.side, kind: q.kind })), me = C[B.indexOf(a)]; me.vx = cos(t) * FAST * k; me.vz = sin(t) * FAST * k; for (let i = 0; i < 260 && slide(C, 1 / 120); i++); let v = random() * 1.5; C.forEach((q, i) => { if (q.off && !B[i].off) v += q.side === 'w' ? 10 : q.side === 'b' ? -11 : -30; else if (!q.off && q.side) v += (q.side === 'w' ? 1 : -1) * 1.6 * (1 - min(1, edge(q) / 0.24)); }); if (!ST.best || v > ST.best.v) ST.best = { v, a, t, k }; }
      if (ST.l.length) return null; ST.l = null; const q = ST.best, n = () => (random() + random() + random() - 1.5) * 1.15, soft = 1 + min(3, H.data.run || 0) * 0.35, slip = random() < 0.13 * soft; return { b: q.a, t: q.t + n() * 0.045 * soft + (slip ? (random() < 0.5 ? -1 : 1) * (0.09 + random() * 0.12) : 0), k: lim(q.k * (1 + n() * 0.1 * soft), 0.35, 1) };
    }

    /* ── 한 걸음 ── */
    let acc = 0, puff = 0; ST.step = (dt) => {
      if (ST.go) { const a = ST.go; ST.go = null; flick(a); } ST.t += dt; let live = false; acc = min(acc + dt, 0.05); while (acc >= SS) { acc -= SS; if (slide(B, SS, ev)) live = true; for (const b of B) if (b.off === 1 && tumble(b, SS)) live = true; }
      for (const b of B) { if (b.off) continue; if (b.eat > 0) { b.eat -= dt; const k = atan2(shop.z - b.z, shop.x - b.x), q = max(0, sin(b.eat * 9)) * 0.3 * min(1, b.eat); b.tx = cos(k) * q; b.tz = sin(k) * q; b.ux = b.uz = 0; continue; } const a = ST.aim?.b === b ? ST.aim : null, gx = a ? -a.dx * 0.9 : 0, gz = a ? -a.dz * 0.9 : 0; for (let i = 0; i < 2; i++) { const h = dt / 2; b.ux += ((gx - b.tx) * 900 - b.ux * 13) * h; b.uz += ((gz - b.tz) * 900 - b.uz * 13) * h; b.tx = lim(b.tx + b.ux * h, -0.24, 0.24); b.tz = lim(b.tz + b.uz * h, -0.24, 0.24); } }
      if (ST.s === 'run' && !live) settle(); else if (ST.s === 'theirs' && ST.t > 0.55) { const q = think(); if (q) { ST.s = 'aim'; ST.t = 0; ST.q = q; ST.aim = { b: q.b, dx: 0, dz: 0, l: 0, n: 0 }; } } else if (ST.s === 'aim') { const q = ST.q, u = lim(ST.t / 0.75), e = u * u * (3 - 2 * u), t = q.t + (1 - e) * 0.3 * sin(ST.t * 9); set(ST.aim, cos(t) * q.k * PULL * e, sin(t) * q.k * PULL * e); if (ST.t > 0.98) { ST.by = 'b'; flick(ST.aim); } } else if (ST.s === 'mine' && !ST.aim && (ST.idle += dt) > 5.5) { ST.idle = 0; const l = B.filter((b) => b.side === 'w' && !b.off), b = l[(random() * l.length) | 0]; if (b) { const n = H.tween(260, (_, u) => { b.y = sin(u * PI) * 0.016; }, () => { b.y = 0; snd('tap_wood', 0.12, 1.2); }); void n; } }
      if (!shop.off && (puff += dt) > 0.3) { puff = 0; P.set(0.03, 0.03, 0.035).applyQuaternion(shop.p.q); H.puff(shop.p.pos.x + P.x, shop.p.pos.y + P.y, shop.p.pos.z + P.z, { col: '#ffffff', n: 1, speed: 0.03, up: 2.2, g: -0.04, size: 0.0045, life: 1.1, r: 0.008, floor: 0 }); }
      if (ST.aim || dots.visible) show(); ST.draw();
    }; H.every(ST.step);

    /* ── 놓기, 남기기 ── */
    ST.put = (b, a) => { Object.assign(b, { vx: 0, vz: 0, w: 0, y: 0, tx: 0, tz: 0, ux: 0, uz: 0, eat: 0 }); if (a.length > 3) { b.off = 2; b.p.pos.set(a[0], a[1], a[2]); b.p.q.set(a[3], a[4], a[5], a[6]).normalize(); } else { b.off = 0; [b.x, b.z, b.a] = a; } };
    ST.load = () => { const d = H.data; if (d.b?.length === B.length) B.forEach((b, i) => ST.put(b, d.b[i])); ST.s = d.s === 'b' ? 'theirs' : d.s && d.s !== 'w' ? 'over' : 'mine'; if (ST.s === 'over') ST.end = d.s; ST.draw(); };
    // 그만 보면 구르던 것은 끝까지 굴려 놓는다
    ST.stop = () => { ST.go = null; ST.aim = null; ST.l = null; show(); if (ST.s === 'run') { for (let i = 0; i < 6000; i++) { let l = slide(B, SS, (k, b) => { if (k === 'off') fall(b); }); for (const b of B) if (b.off === 1 && tumble(b, SS)) l = true; if (!l) break; } settle(); } else if (ST.s === 'aim') ST.s = 'theirs'; for (const b of B) Object.assign(b, { tx: 0, tz: 0, ux: 0, uz: 0, y: 0, eat: 0 }); ST.draw(); note(); H.now(); };
    ST.rack = (old) => { const d = H.data; Object.assign(d, { w: old.w || 0, l: old.l || 0, run: old.run || 0 }); ST.go = ST.aim = ST.l = null; show(); ST.s = 'rack'; ST.next = 'w'; const l = B.filter((b) => b.off || hypot(b.x - b.home[0], b.z - b.home[1]) > 0.002); H.text('다시 놓는다.'); const end = () => { if (ST.s !== 'rack') return; ST.s = 'mine'; ST.next = ''; ST.idle = 0; tell(); note(); }; for (const b of B) { b.vx = b.vz = b.w = b.eat = 0; } if (!l.length) return end(); let n = l.length; l.forEach((b, i) => { const p0 = b.p.pos.clone(), q0 = b.p.q.clone(), q1 = new THREE.Quaternion().setFromAxisAngle(UP, b.home[2]); b.off = 3; H.tween(430 + i * 45, (_, u) => { const h = u ** 2.2, v = 1 - (1 - u) ** 2.6; b.p.pos.set(mix(p0.x, b.home[0], h), mix(p0.y, MY + 0.0005, v) + sin(u * PI) * 0.09, mix(p0.z, b.home[1], h)); b.p.q.slerpQuaternions(q0, q1, lim(u * 1.4)); }, () => { ST.put(b, b.home); snd('tap_wood', 0.35, 1.05); if (!--n) end(); }); }); };
    ST.enter = () => { ST.idle = 3; ST.t = 0; tell(); if (!H.data.b) H.say('흰 말을 뒤로 당겼다 놓는다.', 4200); };
  },
  loaded: (H) => H.war.load(), enter: (H) => H.war.enter(), leave: (H) => H.war.stop(), reset: (H, c, old) => H.war.rack(old),
});
