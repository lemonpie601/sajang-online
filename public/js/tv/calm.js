// 쉬는 화면: 앉아서 가만히 보는 채널. 움직임은 모두 시각에서 나오고, 안 바뀌는 배경은 처음 한 번만 그려 둔다.
// 미리 그린 그림에는 글자를 넣지 않는다. 글꼴이 늦게 오면 틀린 글꼴로 굳어 버린다.
import { DEPTS } from '../shared.js';
import { W, H, INK, PAPER, SILVER, SOFT, AMBER, BLUE, CORAL, fill, rr, rrs, line, dot, txt, wide, star, dayOf, pick, unit, some, wave, ease, bounce } from './kit.js';

const TAU = Math.PI * 2, { sin, cos, floor, min, max, abs, PI } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k, smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
// 화면마다 다른 순간을 보여 준다. 옆 화면과 같은 채널이어도 똑같이 움직이지 않는다
const clock = (t, c) => t / 1000 + abs((c.seed | 0) % 997) * 41.3;
const sheet = (w, h, paint) => { let c; return () => { if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); } return c; }; };
// 그릴 때 쓰는 고른 난수. 부를 때마다 다음 값이 나오지만 늘 같은 차례다
const dice = (salt) => { let i = 0; return (a = 0, b = 1) => a + (b - a) * unit(salt * 1009 + i++ * 37 + 11); };
const oval = (g, c, x, y, rx, ry, a = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, TAU); g.fill(); };
// 점들을 지나는 부드러운 닫힌 모양
function blob(g, p) { const n = p.length; g.moveTo((p[n - 1][0] + p[0][0]) / 2, (p[n - 1][1] + p[0][1]) / 2); for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } g.closePath(); }
const shape = (g, c, d) => { g.fillStyle = c; g.beginPath(); d(); g.fill(); };
const grad = (g, x0, y0, x1, y1, ...s) => { const l = g.createLinearGradient(x0, y0, x1, y1); s.forEach((c, i) => l.addColorStop(i / (s.length - 1), c)); return l; };
const glow = (g, x, y, r, ...s) => { const l = g.createRadialGradient(x, y, 0, x, y, r); s.forEach((c, i) => l.addColorStop(i / (s.length - 1), c)); return l; };

/* 별 화면보호기 */
// 가로는 7.9초, 세로는 5.3초에 한 번 벽에 닿는다. 79와 53이 서로소라 418.7초마다 꼭 한 번 모서리에 정확히 맞는다
const LOGO = { w: 336, h: 146, x: 7.9, y: 5.3, corner: 418.7 }, TINTS = [PAPER, '#d2b98a', SILVER, '#8fa9cc', '#c99a93', '#93b7a2'];
function saver(g, t, c) {
  const s = clock(t, c), flip = (c.seed | 0) & 1, rw = W - LOGO.w, rh = H - LOGO.h; let x = bounce(s / LOGO.x * rw, rw); const y = bounce(s / LOGO.y * rh, rh); if (flip) x = rw - x;
  const hx = floor(s / LOGO.x + 1e-6), hy = floor(s / LOGO.y + 1e-6), col = TINTS[(hx + hy) % TINTS.length], n = floor(s / LOGO.corner + 1e-7), age = max(0, s - n * LOGO.corner), dawn = dayOf(t) * 86400 - 32400 + s - t / 1000;
  fill(g, '#000');
  // 부딪힌 벽에 잠깐 남는 자국
  for (const [k, d] of [[s / LOGO.x - hx, 0], [s / LOGO.y - hy, 1]]) { const q = k * (d ? LOGO.y : LOGO.x); if (q > 0.7) continue; g.globalAlpha = 1 - q / 0.7; const e = 60 + 190 * ease(q / 0.7); if (d) fill(g, col, x + LOGO.w / 2 - e, y < rh / 2 ? 0 : H - 3, e * 2, 3); else fill(g, col, x < rw / 2 ? 0 : W - 3, y + LOGO.h / 2 - e * 0.7, 3, e * 1.4); }
  // 횟수는 로고가 절대 닿지 않는 모서리에 적고, 로고가 가까이 오면 비켜 준다
  const lx = flip ? W - 36 : 36, a = flip ? 'right' : 'left', near = Math.hypot(max(0, flip ? 640 - x - LOGO.w : x - 320), max(0, 440 - y - LOGO.h)), hot = clamp(1 - (age - 9) / 3), ink = `rgb(${mix(139, 244, hot) | 0},${mix(142, 244, hot) | 0},${mix(150, 242, hot) | 0})`;
  g.globalAlpha = smooth(near / 90) * mix(0.62, 1, hot); const num = floor(s / LOGO.corner + 1e-7) - floor(dawn / LOGO.corner), nw = wide(g, String(num), 34, 800);
  if (flip) { txt(g, num, lx, H - 42, 34, ink, { a, w: 800 }); txt(g, '오늘 모서리에 닿은 횟수', lx - nw - 14, H - 40, 20, SOFT, { a, w: 600 }); } else { const w = txt(g, '오늘 모서리에 닿은 횟수', lx, H - 40, 20, SOFT, { a, w: 600 }); txt(g, num, lx + w + 14, H - 42, 34, ink, { a, w: 800 }); }
  // 모서리에 닿으면 그 구석에서 작은 별이 부채꼴로 퍼진다
  if (age < 3.4) { const low = n % 2, cx = (low ? 1 : 0) ^ flip ? W : 0, cy = low ? H : 0, sx = cx ? -1 : 1, sy = cy ? -1 : 1; for (let i = 0; i < 34; i++) { const q = (i + 0.5) / 34 * PI / 2, r = mix(170, 620, i * 0.618 % 1) * ease(age / 2.6), z = mix(4, 13, i * 0.382 % 1); g.globalAlpha = clamp((3.3 - age) / 1.6) * mix(0.5, 1, unit(i + 90)); star(g, i % 3 ? PAPER : col, cx + sx * cos(q) * r, cy + sy * sin(q) * r + age * age * 7, z, age * mix(-1, 1, unit(i + 40))); } }
  g.globalAlpha = 1; star(g, col, x + LOGO.w / 2, y + 48, 48); const px = 40 * LOGO.w / wide(g, 'SAJANG COMPANY', 40, 700, 'caps'); txt(g, 'SAJANG COMPANY', x + LOGO.w / 2, y + LOGO.h - 15, px, col, { a: 'center', w: 700, face: 'caps' });
}

/* 어항. 물속은 흑백에 가깝게 두고 물고기에게만 색을 준다 */
const BED = 452, tank = sheet(W, H, (g) => {
  const r = dice(3); fill(g, grad(g, 0, 30, 0, BED + 20, '#39434a', '#232b30', '#171d21', '#12171a')); fill(g, glow(g, 470, 20, 520, 'rgba(226,236,240,.26)', 'rgba(210,224,230,.08)', 'rgba(200,216,224,0)'));
  // 뒤쪽 바위. 위에서 빛을 받아 윗면만 밝고 아래로 갈수록 어둠에 묻힌다
  for (const [x, w, h, top] of [[196, 118, 118, '#39434a'], [60, 150, 216, '#333d43'], [806, 112, 128, '#39434a'], [918, 140, 262, '#333d43']]) {
    const y = BED + 22, p = [[x - w, y]]; for (let i = 1; i < 9; i++) { const q = PI + i / 9 * PI; p.push([x + cos(q) * w * r(0.9, 1.04), y + sin(q) * h * r(0.86, 1.06)]); } p.push([x + w, y]); const out = () => { g.beginPath(); g.moveTo(...p[0]); for (let i = 1; i < p.length; i++) g.lineTo(...p[i]); g.closePath(); }; g.lineJoin = 'round'; g.fillStyle = grad(g, 0, y - h, 0, y, top, '#222a2e', '#191f22'); out(); g.fill(); g.strokeStyle = g.fillStyle; g.lineWidth = 14; g.stroke();
    // 깨진 면. 꼭짓점에서 안쪽 한 점으로 모이는 조각들
    const cx = x + r(-0.12, 0.12) * w, cy = y - h * 0.56; for (let i = 1; i < p.length - 2; i++) shape(g, `rgba(${i < 5 ? '214,226,232' : '4,7,9'},${i < 5 ? 0.02 + 0.05 * r() : 0.08 + 0.16 * r()})`, () => { g.moveTo(...p[i]); g.lineTo(...p[i + 1]); g.lineTo(cx + r(-14, 14), cy + r(-14, 14)); }); for (let i = 0; i < 4; i++) { const u = x + r(-0.6, 0.6) * w, v = y - r(0.1, 0.5) * h; rays(g, 'rgba(8,12,14,.5)', 1.6, [u, v, u + r(-26, 26), v + r(24, 60)]); }
  }
  // 바닥 모래와 자갈
  shape(g, '#2b3134', () => { g.moveTo(0, BED + 6); g.bezierCurveTo(160, BED - 14, 300, BED + 14, 470, BED + 4); g.bezierCurveTo(640, BED - 8, 800, BED - 12, W, BED + 8); g.lineTo(W, H); g.lineTo(0, H); });
  for (let i = 0; i < 520; i++) { const k = i / 520, y = BED + 4 + k * 58, z = mix(2.2, 8.5, k) * r(0.6, 1.25), x = r(-6, W + 6), l = floor(r(42, 104)); oval(g, `rgb(${l * 0.42 | 0},${l * 0.45 | 0},${l * 0.47 | 0})`, x + 1, y + 2, z * 1.25, z * 0.86, r(-0.3, 0.3)); oval(g, `rgb(${l},${l + 4},${l + 5})`, x, y, z * 1.15, z * 0.74, r(-0.3, 0.3)); oval(g, `rgba(235,240,242,${r(0.04, 0.16)})`, x - z * 0.3, y - z * 0.26, z * 0.5, z * 0.22); }
  // 회사 별 모형. 네 갈래를 빛 받는 쪽과 그늘진 쪽으로 나눠 깎은 돌처럼 보이게 한다
  oval(g, 'rgba(6,8,9,.5)', 664, BED + 26, 92, 15); shape(g, '#4a5358', () => g.roundRect(612, BED + 2, 104, 22, 4)); shape(g, '#6b757a', () => g.roundRect(612, BED + 2, 104, 6, 3)); shape(g, '#3d4549', () => g.roundRect(632, BED - 14, 64, 18, 3)); shape(g, '#5c666b', () => g.roundRect(632, BED - 14, 64, 5, 2));
  const X = 664, Y = BED - 78, R = 72, m = R * 0.27; for (let i = 0; i < 8; i++) { const tip = floor((i + 1) / 2) % 4 * PI / 2, side = (floor(i / 2) + 0.5) * PI / 2; shape(g, ['#aab4b8', '#7d888d', '#59646a', '#434c51', '#363e42', '#4a5459', '#7b868b', '#c3cbce'][i], () => { g.moveTo(X, Y); g.lineTo(X + sin(tip) * R, Y - cos(tip) * R); g.lineTo(X + sin(side) * m, Y - cos(side) * m); }); }
  for (let i = 0; i < 26; i++) oval(g, `rgba(62,76,70,${r(0.5, 0.9)})`, r(620, 712), BED + r(-1, 24), r(3, 8), r(2, 4));
});
const shaft = sheet(120, 420, (g) => { fill(g, grad(g, 0, 0, 0, 420, 'rgba(222,234,240,.17)', 'rgba(222,234,240,.06)', 'rgba(222,234,240,0)'), 0, 0, 120, 420); g.globalCompositeOperation = 'destination-in'; fill(g, grad(g, 0, 0, 120, 0, 'rgba(0,0,0,0)', '#000', 'rgba(0,0,0,0)'), 0, 0, 120, 420); });
// 물풀 한 잎. 가운데와 끝이 다른 박자로 흔들려 물결이 타고 올라간다
const blade = (g, x, y, h, w, a, b) => { g.moveTo(x - w, y); g.bezierCurveTo(x - w + a * 0.3, y - h * 0.35, x + a - w, y - h * 0.62, x + b, y - h); g.bezierCurveTo(x + a + w, y - h * 0.6, x + w + a * 0.3, y - h * 0.33, x + w, y); };
function reeds(g, s, id, x0, x1, n, h0, h1, col) { g.fillStyle = col; g.beginPath(); for (let i = 0; i < n; i++) { const k = id * 50 + i, x = mix(x0, x1, (i + unit(k)) / n), h = mix(h0, h1, unit(k + 9)), l = mix(-26, 26, unit(k + 17)); blade(g, x, BED + 24 + unit(k + 3) * 14, h, mix(4, 7, unit(k + 5)), l * 0.5 + 13 * sin(s * 0.62 + k * 0.7), l + 26 * sin(s * 0.62 + k * 0.7 - 0.9) + 8 * wave(s * 0.4, k)); } g.fill(); }
// 잎이 마주나는 물풀. 줄기가 휘는 대로 잎도 따라 눕는다
function ferns(g, s, list, col, hi) { for (const [i, [x, h, a]] of list.entries()) { const at = (v) => [x + (a * v + (0.1 * sin(s * 0.6 + i - v * 1.6) + 0.05 * wave(s * 0.35, i + 70)) * v * v) * h, BED + 30 - h * v]; g.strokeStyle = col; g.lineWidth = 2.6; g.beginPath(); g.moveTo(...at(0)); for (let v = 1; v <= 6; v++) g.lineTo(...at(v / 6)); g.stroke(); for (const d of [-1, 1]) { g.fillStyle = d < 0 ? col : hi; g.beginPath(); for (let j = 1; j < 9; j++) { const v = j / 8.4, [u, w] = at(v), l = mix(30, 13, v) * (h / 130), q = -0.42 + 0.1 * sin(s * 0.8 + j * 0.7 + i), c = cos(q) * l * d, e = sin(q) * l; g.moveTo(u, w); g.quadraticCurveTo(u + c * 0.4 - e * 0.32 * d, w + e * 0.4 - l * 0.3, u + c, w + e); g.quadraticCurveTo(u + c * 0.6, w + e * 0.4 + l * 0.24, u, w); } g.fill(); } } }
const eye = (g, x, y, r, ring = '#f3efe4') => { dot(g, ring, x, y, r); dot(g, '#111214', x + r * 0.12, y, r * 0.66); dot(g, '#fff', x + r * 0.32, y - r * 0.3, r * 0.22); };
const rays = (g, c, lw, ...l) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); for (const [a, b, x, y, cx, cy] of l) { g.moveTo(a, b); g.quadraticCurveTo(cx ?? (a + x) / 2, cy ?? (b + y) / 2, x, y); } g.stroke(); };
const flap = (g, x, y, a, sx, d) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(sx, 1); d(); g.restore(); };
// 물고기는 모두 오른쪽을 보고, 길이는 100 안팎이다. p 는 꼬리 치는 박자
const FISH = {
  gold(g, p, [a, b, d]) {
    flap(g, -34, 0, 0.05 * sin(p), 0.8 + 0.2 * cos(p), () => { shape(g, b, () => { g.moveTo(4, -8); g.bezierCurveTo(-14, -24, -34, -46, -66, -40); g.bezierCurveTo(-58, -24, -50, -12, -42, -3); g.bezierCurveTo(-52, 10, -58, 26, -62, 46); g.bezierCurveTo(-36, 44, -14, 24, 4, 9); }); rays(g, d, 1.2, [0, -4, -56, -36, -26, -14], [0, -2, -48, -20, -24, -8], [0, 3, -50, 26, -24, 10], [0, 5, -54, 40, -22, 20]); });
    shape(g, b, () => { g.moveTo(20, -24); g.bezierCurveTo(12, -48, -10, -50, -30, -38 + 3 * sin(p * 0.5)); g.bezierCurveTo(-25, -28, -25, -20, -29, -10); }); shape(g, b, () => { g.moveTo(-8, 22); g.bezierCurveTo(-16, 38, -28, 42, -38, 38 + 2 * sin(p)); g.bezierCurveTo(-30, 28, -28, 20, -27, 10); });
    shape(g, a, () => { g.moveTo(52, 3); g.bezierCurveTo(46, -17, 24, -30, 0, -28.5); g.bezierCurveTo(-20, -27, -32, -13, -40, -7); g.lineTo(-40, 7); g.bezierCurveTo(-31, 17, -17, 29, 4, 29.5); g.bezierCurveTo(28, 30, 46, 20, 52, 3); });
    shape(g, 'rgba(255,240,215,.42)', () => { g.moveTo(49, 9); g.bezierCurveTo(42, 22, 26, 29.5, 4, 29.5); g.bezierCurveTo(-16, 29, -30, 18, -39, 8); g.bezierCurveTo(-18, 16, 18, 20, 49, 9); });
    rays(g, d, 1.3, [22, -20, 22, 20, 13, 0], [6, -16, 6, -4, 1, -10], [6, 2, 6, 14, 1, 8], [-8, -14, -8, -3, -13, -8], [-8, 3, -8, 13, -13, 8], [-21, -8, -21, 7, -25, 0]);
    flap(g, 12, 13, 0.5 + 0.35 * sin(p * 0.7), 1, () => shape(g, b, () => { g.moveTo(2, -4); g.bezierCurveTo(-12, -4, -24, 4, -27, 13); g.bezierCurveTo(-14, 14, -2, 10, 3, 4); })); eye(g, 35, -7, 5.6); rays(g, d, 1.6, [51, 5, 44, 8, 47, 9]);
  },
  // 납작하고 키 큰 물고기. 위아래 지느러미가 길게 뒤로 끌린다
  angel(g, p, [a, b, d]) {
    const q = 5 * sin(p * 0.6); flap(g, -28, 0, 0, 0.82 + 0.18 * cos(p), () => { shape(g, b, () => { g.moveTo(3, -9); g.bezierCurveTo(-12, -13, -28, -22, -40, -26); g.bezierCurveTo(-33, -9, -33, 9, -40, 26); g.bezierCurveTo(-28, 22, -12, 13, 3, 9); }); rays(g, d, 1, [0, -4, -34, -17], [0, 0, -33, 0], [0, 4, -34, 17]); });
    shape(g, b, () => { g.moveTo(22, -26); g.bezierCurveTo(8, -50, -14, -74, -46 + q, -92); g.bezierCurveTo(-34 + q * 0.5, -66, -26, -42, -27, -14); }); shape(g, b, () => { g.moveTo(18, 27); g.bezierCurveTo(6, 50, -14, 72, -48 + q, 88); g.bezierCurveTo(-36 + q * 0.5, 62, -28, 40, -27, 14); });
    shape(g, a, () => { g.moveTo(46, 2); g.bezierCurveTo(36, -14, 24, -34, 4, -38); g.bezierCurveTo(-16, -36, -26, -16, -31, -9); g.lineTo(-31, 9); g.bezierCurveTo(-26, 16, -16, 37, 4, 38); g.bezierCurveTo(24, 35, 36, 18, 46, 2); });
    g.fillStyle = d; for (const [x, w, h] of [[29, 5, 23], [6, 7, 37], [-20, 6, 21]]) { g.beginPath(); g.moveTo(x, -h); g.bezierCurveTo(x - w - 2, -h * 0.4, x - w - 2, h * 0.4, x, h); g.bezierCurveTo(x + w * 0.6, h * 0.4, x + w * 0.6, -h * 0.4, x, -h); g.fill(); }
    rays(g, b, 2.2, [18, 28, 4 + q, 74, 20, 52], [14, 29, -8 + q, 66, 12, 52]); flap(g, 12, 6, 0.3 + 0.4 * sin(p * 0.8), 1, () => shape(g, 'rgba(255,250,235,.6)', () => { g.moveTo(2, -4); g.bezierCurveTo(-8, -6, -18, -2, -22, 5); g.bezierCurveTo(-12, 8, -2, 7, 2, 3); })); eye(g, 30, -5, 4.6, '#f0d9a0');
  },
  // 길고 넓은 지느러미가 천천히 물결치는 물고기
  veil(g, p, [a, b, d, e]) {
    const edge = [], n = 13; for (let i = 0; i <= n; i++) { const k = i / n, q = mix(-1.18, 1.18, k), r = 84 + 9 * sin(p * 0.55 + i * 0.95) + (i % 2 ? 7 : -3) + 14 * sin(k * PI); edge.push([-cos(q) * r, sin(q) * r * 0.92 + 5 * sin(p * 0.55 + i * 0.5)]); }
    g.save(); g.translate(-22, 0); shape(g, b, () => { g.moveTo(8, -9); g.quadraticCurveTo(-14, -34, edge[0][0], edge[0][1]); for (let i = 1; i <= n; i++) { const u = edge[i - 1], v = edge[i]; g.quadraticCurveTo((u[0] + v[0]) / 2 - 6, (u[1] + v[1]) / 2, v[0], v[1]); } g.quadraticCurveTo(-14, 34, 8, 9); }); rays(g, e, 1.6, ...edge.filter((_, i) => i % 2 && i < n).map(([x, y]) => [2, y * 0.05, x * 0.94, y * 0.94, x * 0.45, y * 0.3])); g.restore();
    shape(g, b, () => { g.moveTo(12, -15); g.bezierCurveTo(6, -40, -12, -58 + 4 * sin(p * 0.5), -40, -56 + 6 * sin(p * 0.5 + 0.6)); g.bezierCurveTo(-34, -40, -30, -26, -28, -10); }); shape(g, b, () => { g.moveTo(16, 14); g.bezierCurveTo(8, 34, -10, 52, -44, 56 + 6 * sin(p * 0.5 + 1.4)); g.bezierCurveTo(-36, 38, -32, 22, -30, 8); }); rays(g, e, 1.2, [4, -16, -28, -50], [-8, -16, -34, -40], [6, 16, -26, 46], [-8, 14, -36, 40]);
    shape(g, a, () => { g.moveTo(50, 0); g.bezierCurveTo(42, -12, 26, -18, 6, -17); g.bezierCurveTo(-12, -16, -24, -10, -32, -6); g.lineTo(-32, 6); g.bezierCurveTo(-24, 11, -12, 17, 6, 18); g.bezierCurveTo(28, 18, 44, 12, 50, 0); }); shape(g, d, () => { g.moveTo(46, -5); g.bezierCurveTo(36, -14, 22, -17, 6, -17); g.bezierCurveTo(-12, -16, -24, -10, -32, -5); g.bezierCurveTo(-10, -9, 20, -9, 46, -5); });
    rays(g, 'rgba(8,12,26,.4)', 1.3, [24, -13, 24, 13, 17, 0]); flap(g, 16, 8, 0.5 + 0.4 * sin(p * 0.9), 1, () => shape(g, e, () => { g.moveTo(2, -3); g.bezierCurveTo(-8, -3, -18, 4, -20, 11); g.bezierCurveTo(-10, 11, -1, 8, 2, 3); })); eye(g, 35, -4, 4.2, '#cfd8e6');
  },
  // 둥글고 느린 물고기. 가슴지느러미만 바쁘다
  puff(g, p, [a, b, d]) {
    flap(g, -36, 0, 0, 0.72 + 0.28 * cos(p), () => shape(g, b, () => { g.moveTo(4, -6); g.bezierCurveTo(-8, -10, -18, -15, -26, -14); g.bezierCurveTo(-22, -4, -22, 5, -26, 15); g.bezierCurveTo(-16, 15, -6, 10, 4, 7); })); flap(g, -22, -22, -0.25 + 0.25 * sin(p * 1.3), 1, () => shape(g, b, () => { g.moveTo(8, 2); g.bezierCurveTo(4, -10, -8, -16, -16, -12); g.bezierCurveTo(-12, -6, -8, 0, -6, 6); }));
    shape(g, a, () => { g.moveTo(45, 0); g.bezierCurveTo(44, -22, 22, -35, 2, -35); g.bezierCurveTo(-20, -34, -32, -18, -40, -6); g.lineTo(-40, 7); g.bezierCurveTo(-30, 14, 30, 18, 45, 0); }); shape(g, '#f2ecdc', () => { g.moveTo(45, 1); g.bezierCurveTo(42, 24, 20, 35, 0, 34); g.bezierCurveTo(-20, 33, -32, 18, -40, 6); g.bezierCurveTo(-20, 12, 22, 14, 45, 1); });
    for (const [x, y, r] of [[-22, -12, 3.4], [-10, -25, 4], [-6, -8, 3], [6, -28, 3], [8, -17, 4.2], [20, -27, 2.8], [-30, -3, 2.4], [-18, 1, 2.6], [16, -2, 2.6]]) dot(g, d, x, y, r); flap(g, 2, 7, 0.1 + 0.5 * sin(p * 1.7), 0.75 + 0.25 * cos(p * 1.7), () => { shape(g, b, () => { g.moveTo(3, -7); g.bezierCurveTo(-8, -12, -20, -9, -23, 0); g.bezierCurveTo(-20, 9, -8, 12, 3, 7); }); rays(g, d, 1, [0, -3, -18, -5], [0, 0, -20, 0], [0, 3, -18, 5]); });
    eye(g, 27, -11, 8); shape(g, '#d99f8c', () => g.ellipse(45, 2, 3.4, 4.6, 0, 0, TAU)); rays(g, '#8a5a4c', 1.3, [43, 2, 47.5, 2]);
  },
  // 바닥을 훑는 작은 메기
  cory(g, p, [a, b, d]) {
    flap(g, -34, -2, 0, 0.78 + 0.22 * cos(p), () => shape(g, b, () => { g.moveTo(3, -6); g.bezierCurveTo(-10, -12, -20, -22, -30, -23); g.bezierCurveTo(-23, -8, -23, 2, -30, 18); g.bezierCurveTo(-18, 16, -8, 9, 3, 6); })); shape(g, b, () => { g.moveTo(14, -18); g.bezierCurveTo(8, -32, 2, -40, -6, -42); g.bezierCurveTo(-8, -32, -10, -24, -12, -16); });
    shape(g, a, () => { g.moveTo(48, 11); g.bezierCurveTo(44, -8, 28, -21, 8, -21); g.bezierCurveTo(-12, -20, -26, -10, -36, -7); g.lineTo(-36, 4); g.bezierCurveTo(-20, 10, 6, 17, 34, 16); g.bezierCurveTo(42, 16, 47, 14, 48, 11); }); shape(g, 'rgba(250,240,222,.5)', () => { g.moveTo(47, 12); g.bezierCurveTo(30, 18, -8, 15, -35, 3); g.bezierCurveTo(-10, 6, 26, 9, 47, 12); });
    for (const [x, y, r] of [[-24, -4, 2.2], [-12, -9, 3], [-2, -14, 2.4], [4, -6, 3], [14, -14, 2.6], [-14, 0, 2], [18, -4, 2.2]]) dot(g, d, x, y, r); rays(g, a, 1.6, [46, 12, 56, 20, 53, 13], [43, 14, 49, 24, 49, 17]); flap(g, 14, 12, 0.5 + 0.2 * sin(p), 1, () => shape(g, b, () => { g.moveTo(3, -3); g.bezierCurveTo(-8, -2, -18, 4, -22, 10); g.bezierCurveTo(-10, 10, 0, 7, 3, 3); })); eye(g, 31, -5, 4);
  },
  neon(g, p) {
    flap(g, -30, 0, 0, 0.6 + 0.4 * cos(p), () => shape(g, 'rgba(226,120,104,.75)', () => { g.moveTo(3, -3); g.lineTo(-20, -15); g.quadraticCurveTo(-13, 0, -20, 15); g.lineTo(3, 3); })); shape(g, 'rgba(214,224,228,.5)', () => { g.moveTo(4, -11); g.lineTo(-10, -22); g.lineTo(-10, -9); }); shape(g, '#9aa9ae', () => { g.moveTo(40, 1); g.bezierCurveTo(24, -14, -8, -14, -33, -4); g.lineTo(-33, 4); g.bezierCurveTo(-8, 14, 24, 14, 40, 1); });
    shape(g, '#cc4a3a', () => { g.moveTo(8, 2); g.lineTo(-33, 0); g.lineTo(-33, 4); g.bezierCurveTo(-16, 11, 0, 12, 10, 11); }); shape(g, '#5cc0dd', () => { g.moveTo(34, -3); g.bezierCurveTo(16, -9, -8, -8, -30, -2.5); g.lineTo(-30, 0.5); g.bezierCurveTo(-8, -1, 16, -1, 34, -3); }); dot(g, '#dfe7e9', 28, -1, 4.6); dot(g, '#101214', 28.6, -1, 3);
  },
  turtle(g, p) {
    const k = sin(p * 0.42), leg = (x, y, a, z) => flap(g, x, y, a, 1, () => shape(g, '#717c78', () => { g.moveTo(-6 * z, 0); g.bezierCurveTo(-16 * z, 14 * z, -26 * z, 30 * z, -30 * z, 44 * z); g.bezierCurveTo(-14 * z, 40 * z, 4 * z, 20 * z, 8 * z, 0); })); leg(-26, 6, 0.55 - 0.35 * k, 0.62); shape(g, '#717c78', () => { g.moveTo(-42, 2); g.lineTo(-58, 8); g.lineTo(-40, 10); });
    shape(g, '#7d8985', () => { g.moveTo(36, -6); g.bezierCurveTo(48, -16, 58, -21, 68, -17); g.bezierCurveTo(78, -13, 78, -2, 68, 1); g.bezierCurveTo(58, 4, 46, 8, 36, 9); }); shape(g, '#a9b0a6', () => { g.moveTo(-42, 5); g.bezierCurveTo(-20, 18, 24, 18, 42, 6); g.lineTo(38, 0); g.lineTo(-40, 0); });
    shape(g, '#4d5753', () => { g.moveTo(-46, 6); g.bezierCurveTo(-40, -20, -16, -34, 4, -32); g.bezierCurveTo(26, -30, 42, -14, 45, 5); g.bezierCurveTo(20, 10, -24, 11, -46, 6); }); rays(g, '#6d7974', 2.2, [-38, -7, 40, -8, 0, -2], [-24, -22, -22, 8, -28, -6], [-4, -31, -2, 9, -8, -10], [18, -29, 18, 9, 16, -10], [33, -16, 32, 7, 32, -6]); leg(24, 6, 0.35 + 0.6 * k, 0.86); eye(g, 67, -10, 3.4, '#c8cec6'); rays(g, '#4d5753', 1.4, [76, -5, 67, -4]);
  },
};
// 한 바퀴씩 지나가는 길. 바퀴마다 방향과 깊이가 바뀌는데, 바뀌는 순간은 화면 밖이라 보이지 않는다
function swim(s, id, T, y0, y1, pad = 150) {
  const q = s / T + unit(id * 31 + 7), n = floor(q), f = q - n + 0.012 * sin((q - n) * TAU * 4), d = unit(n * 13 + id * 101) < 0.5 ? -1 : 1, x = -pad + (W + pad * 2) * f, b = s * 0.55 + id * 1.7, vx = (W + pad * 2) / T;
  return { n, d, x: d > 0 ? x : W - x, y: mix(y0, y1, unit(n * 17 + id * 53 + 3)) + 13 * sin(b), a: Math.atan2(13 * 0.55 * cos(b), vx) * 0.8 };
}
// 한자리에서 오가며 몸을 돌리는 길. 돌 때는 몸이 좁아졌다가 반대로 펴진다
function hover(s, id, x, y, rx, T) { const q = s * TAU / T + id, d = clamp(cos(q) * 9, -1, 1); return { d: abs(d) < 0.16 ? (d < 0 ? -0.16 : 0.16) : d, x: x + rx * sin(q) + 16 * wave(s * 0.13, id + 30), y: y + 16 * sin(s * 0.43 + id * 2) + 7 * wave(s * 0.3, id), a: 0.05 * cos(s * 0.43 + id * 2) }; }
const place = (g, o, z, d) => { g.save(); g.translate(o.x, o.y); g.scale(o.d * z, z); g.rotate(o.a); d(); g.restore(); };
const TANK = ['밥은 아까 줬습니다. 확인하지 않으셔도 됩니다.', '범: 밥 또 줬어! 다 먹었어!', '물고기는 전원 정규직입니다.', '이름 공모 중. 지금까지 전부 뻐끔이입니다.', '유리는 눈으로만 두드려 주십시오.', '복어는 화난 것이 아닙니다. 원래 둥급니다.', '별 모형은 방수입니다. 두 번 확인했습니다.', '거북이는 출장이 잦습니다.', '돌의 위치는 산신령이 정했습니다. 옮기지 마십시오.', '수초는 결재 없이 자랍니다.', '오늘 밥 당번은 범입니다. 대리도 범입니다.', '물고기는 회의에 참석하지 않습니다.', '물갈이 완료. 물고기 의견은 없었습니다.', '낚싯대 반입 금지. 이유는 다들 아실 겁니다.', '한 마리가 늘었습니다. 경위를 파악 중입니다.', '선남: 여기서는 십 분쯤 앉아 있어도 돼.'];
function fish(g, t, c) {
  const s = clock(t, c), lite = c.lite; g.drawImage(tank(), 0, 0);
  for (let i = 0; i < (lite ? 2 : 4); i++) { g.save(); g.globalAlpha = 0.6 + 0.4 * wave(s * 0.25, i + 3); g.transform(1.5, 0, -0.34 + 0.1 * sin(s * 0.19 + i * 1.9), 1, [230, 420, 610, 800][i], 40); g.drawImage(shaft(), -60, 0); g.restore(); }
  reeds(g, s, 1, 100, 206, 8, 160, 320, '#3b4a45'); reeds(g, s, 5, 110, 214, 5, 110, 230, '#4a5b54'); reeds(g, s, 2, 772, 846, 6, 130, 270, '#36443f'); reeds(g, s, 6, 784, 852, 4, 90, 190, '#465750');
  // 뒤쪽은 작고 흐리게
  { const o = swim(s, 4, 41, 150, 240); g.globalAlpha = 0.72; place(g, o, 0.62, () => FISH.gold(g, s * 6.3, ['#c9854f', '#d9a06b', 'rgba(90,50,24,.35)'])); }
  { const T = 33, o = swim(s, 6, T, 120, 350, 260); for (let i = 0; i < (lite ? 6 : 11); i++) { const e = { x: o.x + (unit(i * 7 + 1) - 0.5) * 250 + 12 * wave(s * 0.5, i + 20), y: o.y + (unit(i * 7 + 2) - 0.5) * 116 + 9 * wave(s * 0.6, i + 40), d: o.d, a: o.a + 0.08 * wave(s * 0.7, i + 60) }; g.globalAlpha = 0.8 + 0.2 * unit(i); place(g, e, 0.46 + 0.1 * unit(i + 5), () => FISH.neon(g, s * 11 + i * 1.7)); } } g.globalAlpha = 1;
  // 거북이는 세 바퀴에 한 번쯤만 나온다
  { const o = swim(s, 9, 58, 96, 128, 180); if (unit(o.n * 29 + 71) < 0.4) place(g, o, 1.15, () => FISH.turtle(g, s * 5)); }
  place(g, hover(s, 2.2, 318, 210, 130, 47), 0.92, () => FISH.angel(g, s * 4.4, ['#ecd98f', '#d9bd62', '#2b2a27']));
  { const q = s / 46 + 0.3, n = floor(q), f = q - n, k = floor(f * 9), u = (k + smooth((f * 9 - k) * 1.5)) / 9, d = n % 2 ? -1 : 1, x = -90 + (W + 180) * u, go = clamp(1.5 - (f * 9 - k) * 1.5); place(g, { x: d > 0 ? x : W - x, y: BED + 4 - 9 * sin(clamp((f * 9 - k) * 1.5) * PI), d, a: 0 }, 0.72, () => FISH.cory(g, s * 2 + u * 63, ['#b08d62', '#c9ad84', 'rgba(60,42,26,.6)'])); }
  { const o = swim(s, 1, 36, 160, 280); place(g, o, 1.12, () => FISH.gold(g, s * 5.2, ['#e0602b', '#f0914e', 'rgba(110,34,8,.4)'])); }
  { const o = swim(s, 13, 44, 290, 385); place(g, o, 0.94, () => FISH.gold(g, s * 5.6 + 2, ['#efe8dc', '#e8a48c', 'rgba(150,70,50,.35)'])); }
  { const o = swim(s, 3, 52, 170, 330, 190); place(g, o, 0.9, () => FISH.veil(g, s * 4.8, ['#3b66a6', 'rgba(47,82,140,.88)', '#5b8cc8', 'rgba(126,166,214,.8)'])); }
  place(g, hover(s, 5.1, 770, 214, 104, 61), 0.9, () => FISH.puff(g, s * 7, ['#c9a63f', '#dcc278', '#7d6420']));
  // 공기 방울은 별 모형 뒤 돌 틈에서 올라온다
  g.lineWidth = 1.6; for (const [bx, n, T, id] of [[566, lite ? 7 : 13, 6.4, 0], [876, lite ? 3 : 6, 8.2, 60]]) for (let i = 0; i < n; i++) { const q = s / T + i / n + unit(i + id) * 0.05, l = floor(q), f = q - l, k = l * 7 + i + id, y = BED + 6 - f ** 0.92 * (BED - 52), r = mix(2, 4.6, unit(k)) * (0.7 + f * 0.8), x = bx + mix(-9, 9, unit(k + 5)) + (5 + 9 * f) * sin(f * 17 + unit(k + 2) * 6); g.globalAlpha = min(1, f * 12, (1 - f) * 30) * 0.8; g.strokeStyle = '#b9c6cb'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); dot(g, '#eef4f6', x - r * 0.35, y - r * 0.35, r * 0.26); } g.globalAlpha = 1;
  ferns(g, s, [[430, 118, -0.12], [446, 150, 0.06], [462, 104, 0.2]], '#33403b', '#46564f'); reeds(g, s, 3, -6, 84, 8, 110, 250, '#1a2220'); reeds(g, s, 4, 880, 966, 8, 120, 290, '#18201e');
  // 물낯과 어항 틀
  shape(g, 'rgba(214,226,231,.5)', () => { g.moveTo(0, 30); for (let x = 0; x <= W; x += 32) g.lineTo(x, 49 + 2.4 * sin(x * 0.021 + s * 1.1) + 1.8 * sin(x * 0.047 - s * 1.7)); g.lineTo(W, 30); }); fill(g, '#0a0b0c', 0, 0, W, 38); fill(g, '#eef3f4', 150, 32, W - 300, 6); fill(g, 'rgba(226,236,240,.14)', 0, 38, 5, 470); fill(g, 'rgba(226,236,240,.14)', W - 5, 38, 5, 470);
  fill(g, '#0a0b0c', 0, 500, W, 40); fill(g, '#5e646a', 0, 500, W, 1.5); txt(g, pick(TANK, dayOf(t) * 3 + floor(s / 21600)), W / 2, 521, 21, SILVER, { a: 'center', w: 600, max: W - 80 });
}

/* 벽난로. 따뜻한 색은 이 채널에서만 마음껏 쓴다 */
const HEARTH = { x0: 268, x1: 692, y0: 186, y1: 452 }, mouth = (g) => { g.beginPath(); g.moveTo(HEARTH.x0, HEARTH.y1); g.lineTo(HEARTH.x0, 262); g.bezierCurveTo(HEARTH.x0, 206, 360, HEARTH.y0, 480, HEARTH.y0); g.bezierCurveTo(600, HEARTH.y0, HEARTH.x1, 206, HEARTH.x1, 262); g.lineTo(HEARTH.x1, HEARTH.y1); g.closePath(); };
// 돌 하나. 모서리를 조금씩 깎고, 위는 밝게 아래는 어둡게
function stone(g, r, x, y, w, h, l, warm = 0) {
  const j = () => r(-3.4, 3.4), q = min(w, h) * r(0.16, 0.3), p = [[x + q, y + j()], [x + w * 0.5, y + j() * 0.7], [x + w - q, y + j()], [x + w + j() * 0.5, y + q], [x + w + j() * 0.5, y + h - q], [x + w - q, y + h + j()], [x + w * 0.5, y + h + j() * 0.7], [x + q, y + h + j()], [x + j() * 0.5, y + h - q], [x + j() * 0.5, y + q]], col = (k) => `rgb(${(l * k + warm) | 0},${(l * k * 0.93 + warm * 0.5) | 0},${(l * k * 0.86) | 0})`;
  shape(g, col(0.5), () => blob(g, p.map(([a, b]) => [a + 1, b + 3]))); shape(g, col(1), () => blob(g, p)); g.save(); g.beginPath(); blob(g, p); g.clip();
  shape(g, col(1.2), () => blob(g, [[x, y - 4], [x + w, y - 6], [x + w * r(0.7, 1), y + h * r(0.16, 0.34)], [x + w * r(0.2, 0.5), y + h * r(0.2, 0.42)], [x, y + h * 0.3]])); shape(g, col(0.8), () => blob(g, [[x, y + h * r(0.74, 0.9)], [x + w * r(0.3, 0.6), y + h * r(0.66, 0.86)], [x + w, y + h * r(0.6, 0.84)], [x + w, y + h + 8], [x, y + h + 8]]));
  for (let i = 0; i < 7; i++) oval(g, i % 2 ? col(0.72) : col(1.32), x + r(0, w), y + r(0, h), r(0.8, 2.6), r(0.7, 1.6), r(0, 3)); if (r() < 0.35) { g.strokeStyle = col(0.62); g.lineWidth = 1.1; g.beginPath(); const a = x + r(0.2, 0.7) * w, b = y + r(0.1, 0.4) * h; g.moveTo(a, b); g.lineTo(a + r(-14, 14), b + h * 0.25); g.lineTo(a + r(-20, 20), b + h * 0.5); g.stroke(); } g.restore();
}
const LOGS = [[318, 420, 566, 428, 25], [404, 432, 650, 418, 25], [352, 398, 604, 372, 21]];
// 통나무. 껍질 결을 따라 줄을 긋고 끝에는 나이테를 넣는다
function log(g, r, [x0, y0, x1, y1, w], end = 1, tone = 1) {
  const a = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0), c = (k) => `rgb(${(96 * k * tone) | 0},${(62 * k * tone) | 0},${(40 * k * tone) | 0})`; g.save(); g.translate(x0, y0); g.rotate(a);
  shape(g, grad(g, 0, -w, 0, w, c(1.12), c(0.72), c(0.36), c(0.5)), () => { g.moveTo(0, -w); g.bezierCurveTo(L * 0.3, -w - 3, L * 0.7, -w + 3, L, -w); g.ellipse(L, 0, w * 0.36, w, 0, -PI / 2, PI / 2); g.bezierCurveTo(L * 0.7, w + 3, L * 0.3, w - 2, 0, w); g.ellipse(0, 0, w * 0.36, w, 0, PI / 2, PI * 1.5); });
  for (let i = 0; i < 46; i++) { const y = r(-0.92, 0.92) * w, x = r(0.02, 0.86) * L, l = r(16, 70); g.strokeStyle = i % 3 ? c(0.26) : c(1.28); g.globalAlpha = r(0.35, 0.9); g.lineWidth = r(0.8, 2.6); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * 0.5, y + r(-3, 3), min(L - 4, x + l), y + r(-1.5, 1.5)); g.stroke(); } g.globalAlpha = 1;
  if (end) { const x = end > 0 ? L : 0; oval(g, c(0.5), x, 0, w * 0.36, w); oval(g, c(1.9), x + end, 0, w * 0.3, w * 0.86); g.strokeStyle = c(1.2); g.lineWidth = 1.2; for (const k of [0.62, 0.42, 0.22]) { g.beginPath(); g.ellipse(x + end, 1, w * 0.3 * k, w * 0.86 * k, 0, 0, TAU); g.stroke(); } } g.restore();
}
const stove = sheet(W, H, (g) => {
  const r = dice(17); fill(g, '#241d1a'); for (let x = 0; x < W; x += 60) { fill(g, 'rgba(0,0,0,.3)', x, 0, 2, 480); fill(g, 'rgba(255,220,180,.035)', x + 2, 0, 2, 480); }
  // 굴뚝 벽의 돌. 줄마다 폭을 달리해 쌓고 아궁이 둘레에는 홍예돌을 두른다
  fill(g, '#1b1613', 128, 126, 704, 334); for (let y = 128, n = 0; y < 452; n++) { const h = r(38, 54), e = min(h, 456 - y); for (let x = 128 - (n % 2 ? r(20, 50) : 0); x < 832;) { const w = r(58, 118), a = max(128, x), b = min(832, x + w); if (b - a > 16) stone(g, r, a + 2, y + 2, b - a - 5, e - 5, r(82, 128), r(0, 7)); x += w; } y += h; }
  g.save(); mouth(g); g.strokeStyle = '#17120f'; g.lineWidth = 66; g.stroke(); g.restore();
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) stone(g, r, s < 0 ? HEARTH.x0 - 32 : HEARTH.x1 + 3, 452 - (i + 1) * 47, 29, 44, r(108, 142), 8);
  for (let i = 0; i < 13; i++) { const q = PI + (i + 0.5) / 13 * PI, cx = 480 + cos(q) * 228, cy = 262 + sin(q) * 92; g.save(); g.translate(cx, cy); g.rotate(Math.atan2(sin(q) * 228, cos(q) * 92) + PI / 2); if (i === 6) { stone(g, r, -25, -24, 50, 52, 150, 10); star(g, '#5c5049', 0, 2, 15); } else stone(g, r, -23, -17, 46, 35, r(108, 142), 8); g.restore(); }
  // 아궁이 안
  g.save(); mouth(g); g.fillStyle = '#120b08'; g.fill(); g.clip(); for (let y = 176, n = 0; y < 420; y += 25, n++) for (let x = 326 - (n % 2 ? 29 : 0); x < 640; x += 58) { const l = r(0.7, 1.15); rr(g, `rgb(${66 * l | 0},${33 * l | 0},${21 * l | 0})`, x + 1.5, y + 1.5, 55, 22, 2); }
  shape(g, '#1f110c', () => { g.moveTo(262, 170); g.lineTo(330, 170); g.lineTo(330, 416); g.lineTo(262, 460); }); shape(g, '#1f110c', () => { g.moveTo(698, 170); g.lineTo(630, 170); g.lineTo(630, 416); g.lineTo(698, 460); }); shape(g, '#1a100c', () => { g.moveTo(330, 416); g.lineTo(630, 416); g.lineTo(698, 460); g.lineTo(262, 460); });
  fill(g, grad(g, 0, 180, 0, 330, 'rgba(6,3,2,.85)', 'rgba(6,3,2,0)'), 262, 180, 440, 150); for (let i = 0; i < 90; i++) oval(g, r() < 0.3 ? '#6d5a50' : '#3a2c26', r(330, 630), r(434, 452), r(3, 12), r(1.5, 4)); g.restore();
  // 선반과 바닥
  fill(g, 'rgba(0,0,0,.45)', 112, 134, 736, 14); shape(g, grad(g, 0, 102, 0, 136, '#7d5336', '#5a3a25', '#3a2416'), () => g.roundRect(96, 102, 768, 32, 3)); fill(g, '#a67449', 98, 102, 764, 3); for (let i = 0; i < 24; i++) { const x = r(110, 760); line(g, 'rgba(30,16,8,.45)', x, r(108, 130), x + r(30, 90), r(108, 130), 1.2); }
  shape(g, '#6c625a', () => { g.moveTo(120, 452); g.lineTo(840, 452); g.lineTo(872, 486); g.lineTo(88, 486); }); fill(g, '#857a70', 88, 485, 784, 3); for (let i = 0; i < 6; i++) stone(g, r, 90 + i * 131, 489, 127, 22, r(74, 96), 4); for (const x of [262, 420, 566, 706]) line(g, '#4b433d', mix(480, x, 0.96), 453, x, 485, 2);
  fill(g, '#2c1d14', 0, 512, W, 28); fill(g, '#2c1d14', 0, 470, 88, 42); fill(g, '#2c1d14', 872, 470, 88, 42); fill(g, '#120c09', 0, 468, 88, 3); fill(g, '#120c09', 872, 468, 88, 3); for (const y of [484, 500, 518, 531]) { fill(g, '#1c120c', 0, y, y < 512 ? 88 : W, 1.6); if (y < 512) fill(g, '#1c120c', 872, y, 88, 1.6); }
  // 왼쪽에는 장작더미, 오른쪽에는 부지깽이
  for (const [x, y, z] of [[24, 474, 21], [66, 473, 22], [106, 474, 19], [45, 437, 21], [88, 437, 20], [66, 401, 20], [24, 403, 17]]) { dot(g, '#1a110b', x, y + 2, z + 2); dot(g, '#4b3221', x, y, z); dot(g, '#a37a52', x, y, z * 0.82); g.strokeStyle = '#7c5838'; g.lineWidth = 1.4; for (const k of [0.6, 0.38, 0.16]) { g.beginPath(); g.ellipse(x + 1, y, z * k, z * k * 0.92, 0.4, 0, TAU); g.stroke(); } line(g, '#7c5838', x, y, x + z * 0.6, y - z * 0.42, 1.4); }
  g.lineCap = 'round'; rr(g, '#2a2521', 868, 484, 68, 9, 4); line(g, '#4a423b', 902, 486, 902, 330, 6); line(g, '#4a423b', 878, 346, 926, 346, 5); for (const [x, y] of [[882, 470], [922, 462]]) line(g, '#5d534a', x, 344, x, y, 4.5); shape(g, '#5d534a', () => { g.moveTo(912, 440); g.lineTo(932, 440); g.lineTo(936, 474); g.lineTo(908, 474); }); shape(g, '#8a6b45', () => g.roundRect(873, 436, 18, 40, 4)); star(g, '#8f8378', 902, 322, 13); g.lineCap = 'butt';
  // 선반 위: 시계 몸통, 책, 별 상패, 촛대. 시곗바늘과 촛불은 그때그때 그린다
  shape(g, '#553621', () => { g.moveTo(424, 102); g.lineTo(424, 88); g.bezierCurveTo(446, 84, 440, 60, 440, 46); g.bezierCurveTo(440, 8, 520, 8, 520, 46); g.bezierCurveTo(520, 60, 514, 84, 536, 88); g.lineTo(536, 102); }); dot(g, '#a78a55', 480, 50, 34); dot(g, '#efe6d2', 480, 50, 30); for (let i = 0; i < 12; i++) { const q = i * TAU / 12, l = i % 3 ? 3 : 6; line(g, '#3a2c20', 480 + sin(q) * 27, 50 - cos(q) * 27, 480 + sin(q) * (27 - l), 50 - cos(q) * (27 - l), i % 3 ? 1.4 : 2.4); }
  for (const [y, w, x, c] of [[88, 96, 204, '#5b2f28'], [75, 84, 212, '#3d4a44'], [63, 90, 206, '#7a6547']]) { rr(g, c, x, y, w, 14, 2); fill(g, '#d9cdb6', x + w - 7, y + 3, 7, 8); fill(g, 'rgba(255,235,200,.35)', x + 10, y + 4, 22, 1.6); } rr(g, '#d8d2c8', 232, 38, 30, 25, 4); g.strokeStyle = '#d8d2c8'; g.lineWidth = 4; g.beginPath(); g.arc(263, 50, 8, -1.3, 1.3); g.stroke(); star(g, '#2b2622', 246, 50, 7);
  rr(g, '#241a14', 672, 90, 60, 12, 2); rr(g, '#3a2a1f', 684, 80, 36, 11, 2); star(g, '#8d8780', 702, 46, 36); star(g, '#cfc8bd', 700, 45, 29); for (const x of [150, 806]) { rr(g, '#6f5a38', x - 16, 95, 32, 7, 3); fill(g, '#8d7348', x - 4, 82, 8, 14); rr(g, '#6f5a38', x - 11, 78, 22, 5, 2); shape(g, grad(g, x - 8, 0, x + 8, 0, '#d8c8aa', '#efe4cc', '#b7a585'), () => g.roundRect(x - 8, x < 400 ? 44 : 52, 16, x < 400 ? 35 : 27, 2)); }
  // 불빛이 닿는 자리만 따뜻하게, 먼 곳은 어둡게
  g.globalCompositeOperation = 'multiply'; fill(g, glow(g, 480, 372, 560, '#ffd9b0', '#ecba90', '#a37b64', '#6f584c')); g.globalCompositeOperation = 'source-over';
});
// 위 절반에는 뒤에 걸친 장작, 아래 절반에는 앞 장작과 받침쇠. 그 사이로 앞 불길이 올라온다
const wood = sheet(W, 400, (g) => { const r = dice(29); g.translate(0, -290); log(g, r, LOGS[2], 1, 0.62); g.translate(0, 200); g.fillStyle = '#0e0b0a'; for (const x of [372, 480, 588]) g.fillRect(x - 4, 424, 8, 26); g.fillRect(340, 440, 280, 6); log(g, r, LOGS[0], -1, 0.72); log(g, r, LOGS[1], 1, 0.78); g.fillStyle = '#17120f'; for (const x of [338, 622]) { g.beginPath(); g.roundRect(x - 5, 378, 10, 74, 4); g.fill(); g.beginPath(); g.arc(x, 374, 9, 0, TAU); g.fill(); } });
// 장작의 달아오른 자리. 밝기만 바꿔 가며 덧그린다
const coal = sheet(W, 200, (g) => {
  g.translate(0, -290); const r = dice(43); g.lineCap = 'round'; for (const [x0, y0, x1, y1, w] of LOGS.slice(0, 2)) { const m = (y1 - y0) / (x1 - x0); for (let i = 0; i < 11; i++) { const k = r(0.14, 0.86), a = r(-0.6, 0.8) * w, x = mix(x0, x1, k), y = mix(y0, y1, k) + a, l = r(12, 40), b = r(-1.5, 1.5); for (const [lw, c] of [[9, 'rgba(226,62,14,.16)'], [4, 'rgba(246,96,24,.45)'], [1.5, 'rgba(255,206,112,.9)']]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l * 0.5, y + m * l * 0.5 + b, x + l, y + m * l); g.stroke(); } } }
  for (let i = 0; i < 70; i++) { const x = r(350, 610); oval(g, i % 3 ? 'rgba(220,66,16,.75)' : 'rgba(255,170,70,.9)', x, r(440, 451), r(2, 7), r(1, 2.6)); }
});
const heat = sheet(240, 160, (g) => fill(g, glow(g, 120, 96, 118, 'rgba(255,150,60,.62)', 'rgba(255,110,34,.28)', 'rgba(230,80,20,.09)', 'rgba(230,80,20,0)'), 0, 0, 240, 160));
// 불길 한 갈래. 가운데 줄이 아래에서 위로 물결을 타고, 끝으로 갈수록 가늘어진다. 안쪽 겹(k 가 작은 쪽)도 같은 줄을 따라가서 겹이 어긋나지 않는다
function flame(g, x, y, w, h, s, id, k = 1) {
  const n = 7, l = [], u = [], ww = w * (0.35 + 0.65 * k); for (let i = 0; i <= n; i++) { const v = i / n, a = v * k, cx = x + (sin(a * 5 - s * 6.2 + id * 2.3) * 0.2 + wave(s * 1.7 - a * 1.4, id) * 0.54) * w * a * 1.25, r = ww * 0.5 * (1 - v) ** 0.8 * (0.7 + 1.15 * v), yy = y - h * a; l.push([cx - r, yy]); u.push([cx + r, yy]); }
  g.moveTo(l[0][0], l[0][1]); for (let i = 1; i < n; i++) g.quadraticCurveTo(l[i][0], l[i][1], (l[i][0] + l[i + 1][0]) / 2, (l[i][1] + l[i + 1][1]) / 2); g.lineTo(l[n][0], l[n][1]); for (let i = n - 1; i > 0; i--) g.quadraticCurveTo(u[i][0], u[i][1], (u[i][0] + u[i - 1][0]) / 2, (u[i][1] + u[i - 1][1]) / 2); g.lineTo(u[0][0], u[0][1]); g.quadraticCurveTo(x, y + ww * 0.34, l[0][0], l[0][1]);
}
// 바깥의 어두운 겹은 뒤쪽 불길에만 쓴다. 앞 불길에 쓰면 밝은 속불 위에 얼룩처럼 비친다
const FIRE = [['rgba(150,34,10,.62)', 1.12], ['rgba(214,70,16,.86)', 0.94], ['rgba(242,126,30,.94)', 0.74], ['rgba(255,186,72,.96)', 0.52], ['rgba(255,236,170,.96)', 0.3]];
const BACK = [[366, 56, 104], [404, 72, 158], [446, 84, 206], [490, 92, 226], [534, 82, 188], [574, 68, 142], [602, 48, 92]], FRONT = [[362, 44, 62], [398, 56, 92], [440, 50, 70], [484, 66, 112], [528, 52, 74], [566, 54, 88], [600, 38, 52]], LOW = [[372, 20, 24], [418, 26, 34], [462, 20, 22], [510, 28, 36], [556, 22, 26], [592, 18, 20]];
function blaze(g, s, list, y, id, from = 0) {
  const big = 0.9 + 0.12 * wave(s * 0.35, 77), hs = list.map(([, , h], i) => h * big * (0.86 + 0.2 * wave(s * 2.1, id + i) + 0.1 * wave(s * 4.3, id + i + 30)));
  for (const [col, k] of FIRE.slice(from)) { g.fillStyle = col; g.beginPath(); list.forEach(([x, w], i) => flame(g, x, y, w, hs[i], s, id + i, k)); g.fill(); }
  // 끝에서 떨어져 나가 사라지는 불꽃
  for (const [col, z] of [['rgba(214,70,16,.8)', 1], ['rgba(250,160,50,.9)', 0.55]]) { g.fillStyle = col; g.beginPath(); list.forEach(([x, w], i) => { for (let j = 0; j < 2; j++) { const q = s * 0.95 + unit(id + i * 9 + j) + j / 2, f = q - floor(q), a = sin(f * PI) ** 0.7 * z * w * 0.2; if (a > 0.6) flame(g, x + wave(s * 1.7 - 1.4, id + i) * w * 0.62 + 9 * sin(f * 5 + i), y - hs[i] * (0.8 + 0.42 * f), a, a * 2.5, s, id + i + j * 5); } }); g.fill(); }
}
function fire(g, t, c) {
  const s = clock(t, c), k = c.k, puls = 0.72 + 0.16 * wave(s * 2.4, 3) + 0.12 * wave(s * 0.7, 8); g.drawImage(stove(), 0, 0);
  g.globalAlpha = puls; g.drawImage(heat(), 230, 190, 500, 330); g.globalAlpha = 1; g.save(); g.beginPath(); g.rect(268, 187, 424, 265); g.clip(); blaze(g, s, BACK, 404, 1); g.drawImage(wood(), 0, 0, W, 200, 0, 290, W, 200); blaze(g, s, FRONT, 424, 40, 1); g.drawImage(wood(), 0, 200, W, 200, 0, 290, W, 200);
  g.globalAlpha = 0.7 + 0.3 * wave(s * 0.8, 21); g.drawImage(coal(), 0, 290); g.globalAlpha = 1; blaze(g, s, LOW, 450, 60, 1);
  // 불티. 저마다 제 박자로 떠오르고, 가끔 장작이 튀면 한꺼번에 흩어진다
  for (let i = 0; i < (c.lite ? 12 : 26); i++) { const T = mix(1.8, 3.8, unit(i + 5)), q = s / T + unit(i + 70), n = floor(q), f = q - n, x = 480 + (unit(n * 7 + i) - 0.5) * 210 + 26 * sin(f * 5 + n + i) * f, y = 400 - f ** 0.8 * mix(120, 236, unit(n * 3 + i * 5)), r = mix(1.1, 2.7, unit(n + i * 11)); g.globalAlpha = min(1, f * 9) * (1 - f) ** 0.6; dot(g, f < 0.45 ? '#ffd98a' : '#ff8a34', x, y, r); }
  { const T = 7.3, n = floor(s / T), age = s - n * T - unit(n + 9) * 5; if (age > 0 && age < 1.5) { const x0 = mix(390, 580, unit(n + 31)); for (let i = 0; i < 18; i++) { const a = -PI / 2 + (unit(n * 5 + i) - 0.5) * 2.2, v = mix(70, 240, unit(n * 9 + i * 3)), e = (1 - Math.exp(-age * 2.6)) / 2.6; g.globalAlpha = clamp((1.5 - age) * 1.2) * mix(0.6, 1, unit(i)); dot(g, i % 3 ? '#ffb65a' : '#fff0bd', x0 + cos(a) * v * e, 404 + sin(a) * v * e * 1.2 + 46 * age * age - 10 * age, mix(1.2, 2.6, unit(i + 60))); } } }
  g.restore(); if (!c.lite) { g.globalAlpha = 0.34 * puls; g.drawImage(heat(), 40, 120, 880, 520); g.globalAlpha = 1; }
  // 촛불과 선반 시계
  for (const [x, y, id] of [[150, 44, 5], [806, 52, 9]]) { line(g, '#2b1a10', x, y, x, y - 5, 1.6); g.globalAlpha = 0.5 + 0.1 * wave(s * 3, id); g.drawImage(heat(), x - 48, y - 52, 96, 64); g.globalAlpha = 1; for (const [col, z] of [['#f0952f', 1], ['#ffe9ad', 0.56]]) { g.fillStyle = col; g.beginPath(); flame(g, x, y - 4, 11, 24 + 2 * wave(s * 2.7, id), s * 0.5, id + 90, z); g.fill(); } }
  const hh = (k.h % 12 + k.m / 60) / 12 * TAU, mm = (k.m + k.s / 60) / 60 * TAU; g.lineCap = 'round'; line(g, '#2a1d14', 480, 50, 480 + sin(hh) * 14, 50 - cos(hh) * 14, 3.4); line(g, '#2a1d14', 480, 50, 480 + sin(mm) * 22, 50 - cos(mm) * 22, 2.2); g.lineCap = 'butt'; dot(g, '#7a5c30', 480, 50, 2.8);
}

/* 비 오는 창 */
const SILL = 446, POST = [470, 490], lamp = (col) => sheet(64, 64, (g) => fill(g, glow(g, 32, 32, 32, col(0.95), col(0.8), col(0.62), col(0)), 0, 0, 64, 64));
const warm = lamp((a) => `rgba(240,196,128,${a})`), tail = lamp((a) => `rgba(206,84,66,${a})`), cool = lamp((a) => `rgba(206,218,230,${a})`);
// 유리 너머의 도시. 아주 작게 그린 뒤 크게 늘려서 흐리게 만들고, 그 위에 초점 나간 불빛을 얹는다
const town = sheet(W, H, (g) => {
  const r = dice(51), a = document.createElement('canvas'); a.width = 120; a.height = 68; const q = a.getContext('2d'); fill(q, grad(q, 0, 0, 0, 58, '#0c1016', '#171d26', '#2b313a'), 0, 0, 120, 68);
  for (const [n, top, col, lit] of [[15, 15, '#1b212b', 0.2], [11, 24, '#12161e', 0.3]]) for (let i = 0; i < n; i++) { const x = (i + r(-0.3, 0.3)) / n * 124 - 4, w = r(6, 13), y = top + r(0, 17); fill(q, col, x, y, w, 60); for (let j = 0; j < 26; j++) if (r() < lit) { q.globalAlpha = r(0.25, 0.75); fill(q, r() < 0.8 ? '#e2b877' : '#c7d3de', floor(x + 1 + r(0, w - 2)), floor(y + 2 + r(0, 36)), 1, 1); q.globalAlpha = 1; } }
  fill(q, '#151a21', 0, 54, 120, 14); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; const b = document.createElement('canvas'); b.width = 480; b.height = 272; const m = b.getContext('2d'); m.imageSmoothingEnabled = true; m.drawImage(a, 0, 0, 480, 272); g.globalAlpha = 1; g.drawImage(b, 0, 0, W, H); g.globalAlpha = 0.25; for (const [x, y] of [[7, 0], [-7, 0], [0, 7], [0, -7]]) g.drawImage(b, x, y, W, H);
  for (let i = 0; i < 74; i++) { const y = 150 + r() ** 0.8 * 232, z = r(12, 40) * (0.6 + (y - 130) / 330), s = r() < 0.72 ? warm() : r() < 0.7 ? cool() : tail(); g.globalAlpha = r(0.14, 0.62); g.drawImage(s, r(-10, W) - z / 2, y - z / 2, z, z); }
  // 젖은 길에 길게 비치는 불빛
  for (let i = 0; i < 26; i++) { const x = r(0, W), w = r(12, 30), s = r() < 0.7 ? warm() : r() < 0.5 ? cool() : tail(); g.globalAlpha = r(0.12, 0.32); g.drawImage(s, x, 392, w, r(40, 86)); } g.globalAlpha = 1;
});
// 물방울 하나. 위는 어둡고, 아래에는 거꾸로 맺힌 불빛이 초승달처럼 고인다
const lit = (x) => (sin(x * 0.37) + sin(x * 0.11) > 0.55 ? '238,196,134' : '214,224,234');
function bead(g, x, y, r, k = 1.15) {
  const b = r * k; g.fillStyle = 'rgba(8,11,15,.5)'; g.beginPath(); g.ellipse(x, y, r, b, 0, 0, TAU); g.fill(); g.fillStyle = `rgba(${lit(x)},.5)`; g.beginPath(); g.ellipse(x, y, r * 0.88, b * 0.88, 0, 0.12, PI - 0.12); g.quadraticCurveTo(x, y + b * 0.72, x + r * 0.87, y + b * 0.1); g.fill();
  if (r > 1.8) { g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(x - r * 0.36, y - b * 0.4, r * 0.24, r * 0.15, -0.7, 0, TAU); g.fill(); }
}
const pane = sheet(W, H, (g) => {
  const r = dice(67); for (let i = 0; i < 560; i++) { const z = 0.9 + r() ** 3.4 * 7; bead(g, r(20, 940), r(26, SILL), z, r(1, 1.3)); }
  // 창 아래쪽에 서린 김
  g.globalAlpha = 1; fill(g, grad(g, 0, 330, 0, SILL, 'rgba(196,208,220,0)', 'rgba(196,208,220,.10)'), 0, 330, W, SILL - 330);
  // 창틀. 빛이 새는 안쪽 모서리만 은색으로
  const bar = '#15171b'; fill(g, bar, 0, 0, W, 24); fill(g, bar, 0, 0, 24, SILL); fill(g, bar, W - 24, 0, 24, SILL); fill(g, bar, POST[0], 0, POST[1] - POST[0], SILL); fill(g, bar, 0, 118, W, 12); for (const [x, y, w, h] of [[24, 24, W - 48, 1.5], [24, 130, W - 48, 1.5]]) fill(g, '#3a3f47', x, y, w, h); for (const x of [24, POST[1]]) fill(g, '#3a3f47', x, 24, 1.5, SILL - 24); for (const x of [POST[0] - 1.5, W - 25.5]) fill(g, '#07080a', x, 24, 1.5, SILL - 24); fill(g, '#23272d', POST[0] + 7, 24, 2, SILL - 24);
  rr(g, '#2d3138', POST[0] - 5, 268, 12, 44, 4); rr(g, '#4c525b', POST[0] - 34, 284, 36, 9, 4); rr(g, '#6c737d', POST[0] - 33, 284, 34, 2.4, 1.2);
  // 창턱
  fill(g, '#090a0c', 0, SILL - 6, W, 8); fill(g, grad(g, 0, SILL, 0, H, '#3b3f46', '#23262b', '#15171a'), 0, SILL, W, H - SILL); fill(g, '#5b616a', 0, SILL, W, 2); fill(g, '#0c0d0f', 0, 520, W, 20); fill(g, '#33373d', 0, 519, W, 1.5); for (let i = 0; i < 16; i++) { g.globalAlpha = r(0.05, 0.13); const s = r() < 0.7 ? warm() : cool(); g.drawImage(s, r(20, 900), 450, r(20, 60), 30); } g.globalAlpha = 1;
  // 머그잔, 화분, 겹쳐 둔 서류
  oval(g, 'rgba(0,0,0,.4)', 716, 508, 76, 9); shape(g, grad(g, 664, 0, 758, 0, '#8d9095', '#e9e8e4', '#d3d3d0', '#7e8187'), () => { g.moveTo(664, 418); g.lineTo(666, 494); g.bezierCurveTo(668, 508, 754, 508, 756, 494); g.lineTo(758, 418); }); g.strokeStyle = '#b6b8ba'; g.lineWidth = 10; g.beginPath(); g.moveTo(757, 434); g.bezierCurveTo(796, 430, 794, 484, 755, 480); g.stroke(); g.strokeStyle = '#e4e4e1'; g.lineWidth = 3; g.beginPath(); g.moveTo(757, 431); g.bezierCurveTo(800, 427, 797, 486, 755, 483); g.stroke(); oval(g, '#f4f3ef', 711, 418, 47, 11); oval(g, '#8f9297', 711, 419, 42, 8.6); oval(g, '#2a1a12', 711, 421, 40, 7); oval(g, 'rgba(236,190,120,.35)', 697, 420, 15, 2.6); star(g, '#1b1d21', 710, 463, 21);
  oval(g, 'rgba(0,0,0,.4)', 868, 506, 54, 8); shape(g, '#0f1210', () => { for (const [a, l] of [[-1.05, 92], [-0.62, 118], [-0.24, 134], [0.12, 126], [0.5, 112], [0.92, 88]]) { const x = 868 + sin(a) * l, y = 446 - cos(a) * l, m = sin(a) * l * 0.34; g.moveTo(863, 448); g.bezierCurveTo(850 + m, 446 - l * 0.45, x - 12, y + 26, x, y); g.bezierCurveTo(x + 7, y + 34, 880 + m, 446 - l * 0.4, 873, 448); } }); g.strokeStyle = 'rgba(150,166,160,.35)'; g.lineWidth = 1.4; for (const [a, l] of [[-1.05, 88], [-0.62, 114], [-0.24, 130], [0.12, 122], [0.5, 108], [0.92, 84]]) { g.beginPath(); g.moveTo(868, 446); g.quadraticCurveTo(868 + sin(a) * l * 0.3, 446 - l * 0.55, 868 + sin(a) * l, 446 - cos(a) * l); g.stroke(); } shape(g, grad(g, 830, 0, 906, 0, '#2a2d32', '#565b63', '#24272b'), () => { g.moveTo(828, 440); g.lineTo(908, 440); g.lineTo(898, 502); g.quadraticCurveTo(868, 510, 838, 502); }); rr(g, '#5f656d', 824, 436, 88, 11, 3);
  for (const [x, y, w, c2] of [[92, 496, 250, '#a9abad'], [104, 487, 232, '#6a6e75'], [98, 478, 240, '#c6c7c6']]) { rr(g, c2, x, y, w, 9, 1.5); fill(g, 'rgba(0,0,0,.35)', x, y + 7.5, w, 1.5); } g.lineCap = 'round'; line(g, '#0f1012', 150, 474, 268, 474, 6); line(g, '#c9ccd3', 252, 474, 272, 474, 6); g.lineCap = 'butt';
});
// 미끄러지는 물방울. 멈췄다가 갑자기 흐르고, 지나간 자리에 가는 물길과 작은 방울이 남는다
function runner(g, s, i) {
  const T = mix(9, 19, unit(i * 5 + 1)), q = s / T + unit(i + 200), n = floor(q), f = q - n, k = n * 23 + i * 7, z = mix(4.6, 8.4, unit(k + 1)), slot = (i * 5 % 14 + unit(k + 2) * 0.9) / 14, x0 = mix(34, 926, slot), m = 6, e = clamp(f / 0.86), j = min(m - 1, floor(e * m)), u = e * m - j, hold = mix(0.15, 0.6, unit(k + j)), at = (j + smooth((u - hold) / (1 - hold)) * 0.86 + u * 0.14) / m, top = 20 + unit(k + 3) * 90, y = mix(top, SILL + 40, at), path = (v) => x0 + 9 * wave(v * 0.016, k) + 3 * wave(v * 0.05, k + 1), fade = min(1, f * 14) * clamp((1 - f) / 0.12);
  if (y - top > 4) for (const [w, a, l] of [[z * 0.85, 0.07, 250], [z * 0.46, 0.13, 170]]) { const y0 = max(top, y - l), h = y - y0, c = 14; g.fillStyle = `rgba(206,220,234,${a * fade})`; g.beginPath(); g.moveTo(path(y0), y0); for (let b = 1; b <= c; b++) { const v = y0 + h * b / c; g.lineTo(path(v) - w * (b / c) ** 0.7, v); } for (let b = c; b > 0; b--) { const v = y0 + h * b / c; g.lineTo(path(v) + w * (b / c) ** 0.7, v); } g.fill(); }
  g.globalAlpha = fade; for (let b = 1; b < 16; b++) { const v = top + b * 26 + unit(k + b) * 14, d = y - v; if (d < z * 2 || d > 300) continue; const r = z * mix(0.22, 0.5, unit(k + b * 3)) * (1 - d / 300) ** 0.6; if (r > 0.6) bead(g, path(v) + (unit(k + b * 5) - 0.5) * 3, v, r, 1.25); }
  const fast = u > hold && j < m ? sin(clamp((u - hold) / (1 - hold)) * PI) : 0; bead(g, path(y), y, z * (1 - 0.1 * fast), 1.25 + 0.4 * fast); g.globalAlpha = 1;
}
// 김 한 줄기. 짧은 것부터 긴 것까지 겹쳐 끝이 저절로 옅어진다
function steam(g, s, x, y, h, id) { for (const [k, w, a] of [[1, 15, 0.035], [0.82, 12, 0.04], [0.62, 9, 0.05], [0.4, 6.5, 0.06]]) { const n = 9, l = [], r = []; for (let i = 0; i <= n; i++) { const v = i / n * k, cx = x + sin(v * 6.4 - s * 0.95 + id * 2) * 13 * v + 26 * v * wave(s * 0.3 - v * 1.1, id), q = w * (0.35 + v) * sin(min(1, (i / n) * 1.02 + 0.08) * PI) ** 0.6; l.push([cx - q, y - v * h]); r.unshift([cx + q, y - v * h]); } shape(g, `rgba(226,232,238,${a})`, () => blob(g, [...l, ...r])); } }
// 쪽지는 줄을 손으로 나눠 두고, | 뒤는 쓴 사람
const NOTE = ['우산은 1층 데스크에\n세 개 있습니다.\n전부 나무꾼 씨 것.', '창문 닫았다.\n두 번 봤다.|사냥꾼', '비 오는 날은\n천천히 나가도 돼.|선남', '화분은 안으로\n들여놓았느니라.|산신령', '왼쪽 물방울\n응원 중입니다.\n건드리지 마세요.', '부침개 부쳤어!\n탕비실로 와!|범', '젖은 우산은\n통에 꽂아 주십시오.|해태', '빗소리 녹음 중.\n조금만 조용히!|봉황', '비가 그치면\n옥상 문을 엽니다.', '형 우산 없대.\n내 거 같이 쓸 거야.|웅남', '젖은 손으로 서류를\n만지지 마십시오.|이무기', '창가 자리는\n예약이 안 됩니다.\n먼저 앉으면 됩니다.', '커피 식는다.\n마시고 해.|사장', '지붕에서\n새는 곳 없음.\n직접 봤음.', '오늘은 빗소리가\n배경 음악입니다.', '비 맞은 서류는\n탕비실 줄에\n널어 두었습니다.'];
function rain(g, t, c) {
  const s = clock(t, c); g.drawImage(town(), 0, 0);
  // 길 위의 차들. 흰 불빛은 오고 붉은 불빛은 간다
  for (let i = 0; i < 9; i++) { const red = i % 2, T = mix(38, 70, unit(i + 3)), q = s / T + unit(i + 12), f = q - floor(q), x = red ? -60 + f * 1080 : 1020 - f * 1080, y = red ? 402 : 384, z = red ? 26 : 32; g.globalAlpha = red ? 0.62 : 0.7; for (const d of [0, red ? 24 : 30]) g.drawImage(red ? tail() : cool(), x + d, y, z, z); g.globalAlpha = 0.16; g.drawImage(red ? tail() : cool(), x, y + 24, 54, 60); }
  g.globalAlpha = 1; g.strokeStyle = 'rgba(200,214,228,.15)'; g.lineWidth = 1.3; g.beginPath(); for (let i = 0; i < (c.lite ? 34 : 70); i++) { const T = mix(0.62, 1.05, unit(i + 31)), q = s / T + unit(i + 90), n = floor(q), f = q - n, x = unit(n * 13 + i * 3) * 1040 - 20, y = -60 + f * 560, l = mix(26, 58, unit(i + 7)); g.moveTo(x, y); g.lineTo(x - l * 0.13, y + l); } g.stroke();
  for (let i = 0; i < (c.lite ? 8 : 15); i++) runner(g, s, i); g.drawImage(pane(), 0, 0); for (let i = 0; i < 3; i++) steam(g, s + i * 9, 696 + i * 15, 422, [150, 190, 140][i], i + 4);
  // 유리에 붙여 둔 쪽지. 하루에 한 장
  g.save(); g.translate(158, 236); g.rotate(-0.035); fill(g, 'rgba(0,0,0,.35)', -99, -65, 204, 144); fill(g, '#e9e6da', -102, -70, 204, 144); fill(g, 'rgba(190,190,180,.55)', -30, -80, 60, 20); note(g, pick(NOTE, dayOf(t) + 5)); g.restore();
}
function note(g, m) { const [body, by] = m.split('|'), l = body.split('\n'), y = by ? -12 : 4; l.forEach((v, i) => txt(g, v, -84, y + (i - (l.length - 1) / 2) * 30, 21, '#26272b', { w: 650, max: 172 })); if (by) txt(g, by, 84, 52, 19, '#5b5c63', { a: 'right', w: 650 }); }

/* 밤 열차 */
// 가까운 층이 초당 230 만큼 흐르고 먼 층은 그 몇 분의 일로 따라온다. 역 앞에서는 속도를 줄이는데, 속도가 아니라 지나온 거리를 식으로 구해 언제 켜도 이어진다
const RAIL = { T: 112, v: 230, cut: 0.6, at: 27, half: 13, meet: 52, river: 83, wide: 10.5 }, LAP = RAIL.v * (RAIL.T - RAIL.cut * RAIL.half), GROUND = 352;
function gone(q) { const u = clamp((q - RAIL.at) / RAIL.half, -1, 1); return RAIL.v * (q - RAIL.cut * RAIL.half * ((u + 1) / 2 + sin(PI * u) / TAU)); }
const LIT = ['#e6c189', '#e6c189', '#d7dce2', '#f0d3a0'];
// 창이 드문드문 켜진 건물 한 채. 창틀 간격이 건물마다 다르다
function tower(g, r, x, y, w, h, col, edge, cw, ch, p) {
  fill(g, col, x, y, w, h); fill(g, edge, x, y, 2, h); fill(g, edge, x, y, w, 2); const nx = max(1, floor((w - cw) / (cw * 1.75))), px = (w - nx * cw * 1.75 + cw * 0.75) / 2; for (let j = 0; j * ch * 1.9 < h - ch * 2.6; j++) { const busy = r() < 0.12 ? 0.7 : p; for (let i = 0; i < nx; i++) { const a = x + px + i * cw * 1.75, b = y + ch * 1.5 + j * ch * 1.9; if (r() < busy) { g.globalAlpha = r(0.45, 1); fill(g, LIT[floor(r(0, 4))], a, b, cw, ch); g.globalAlpha = 1; } else fill(g, 'rgba(255,255,255,.022)', a, b, cw, ch); } }
}
const roofs = (g, r, x, y, w, col) => { const k = floor(r(0, 5)); g.fillStyle = col; if (k === 0) { g.fillRect(x + w * 0.2, y - 16, w * 0.3, 16); g.fillRect(x + w * 0.62, y - 9, w * 0.16, 9); } else if (k === 1) { g.fillRect(x + w * 0.46, y - 46, 3, 46); g.fillRect(x + w * 0.38, y - 30, w * 0.16 + 4, 2.4); g.fillRect(x + w * 0.41, y - 20, w * 0.1 + 4, 2.4); } else if (k === 2) { g.beginPath(); g.moveTo(x + w * 0.6, y); g.lineTo(x + w * 0.6, y - 20); g.lineTo(x + w * 0.56, y - 20); g.quadraticCurveTo(x + w * 0.7, y - 32, x + w * 0.84, y - 20); g.lineTo(x + w * 0.8, y - 20); g.lineTo(x + w * 0.8, y); g.fill(); } else if (k === 3) { g.beginPath(); g.moveTo(x, y + 1); g.lineTo(x + w * 0.5, y - 20); g.lineTo(x + w, y + 1); g.fill(); } else g.fillRect(x + w * 0.1, y - 7, w * 0.8, 7); };
const night = sheet(W, 440, (g) => {
  fill(g, grad(g, 0, 40, 0, GROUND, '#0b0e13', '#151a21', '#242a32', '#3a3f45')); const r = dice(71); for (let i = 0; i < 70; i++) { g.globalAlpha = r(0.15, 0.7); fill(g, '#dfe5ec', r(0, W), 40 + r() ** 1.6 * 190, 1.6, 1.6); } g.globalAlpha = 1; fill(g, glow(g, 612, 142, 90, 'rgba(236,232,220,.20)', 'rgba(236,232,220,0)'), 510, 44, 220, 200); dot(g, '#e9e5d8', 612, 142, 21); for (const [x, y, z] of [[605, 136, 5], [618, 147, 6.5], [616, 133, 3], [606, 150, 3]]) dot(g, '#d3cfc1', x, y, z);
  for (const [x, y, w, h] of [[180, 150, 190, 7], [230, 159, 150, 5], [660, 172, 210, 7], [720, 181, 120, 4], [70, 226, 150, 5]]) { g.globalAlpha = 0.16; oval(g, '#8d949c', x + w / 2, y, w / 2, h); } g.globalAlpha = 1; fill(g, grad(g, 0, GROUND, 0, 440, '#2a3037', '#12161b'), 0, GROUND, W, 88);
});
// 먼 하늘선. 좌우가 이어지고, 아래쪽 절반에는 강물에 비친 모습이 들어 있다
const far = sheet(W, 300, (g) => {
  const r = dice(83), base = 180, list = []; for (let x = 0; x < W - 20;) { const w = min(r(30, 74), W - x), q = 0.5 + 0.5 * sin(x / W * TAU * 2 - 1), h = r(34, 74) + q * r(20, 84); list.push([x, w, h]); x += w - (x + w < W - 80 ? r(0, 4) : 0); }
  for (const [x, w, h] of list) { const k = dice(floor(x) + 5); tower(g, k, x, base - h, w, h, '#1d232b', '#2a313a', 3, 4, 0.2); roofs(g, k, x, base - h, w, '#1d232b'); }
  g.save(); g.beginPath(); g.rect(0, base, W, 120); g.clip(); g.fillStyle = '#1b2129'; for (const [x, w, h] of list) g.fillRect(x, base, w, h * 0.62); const q = dice(97); for (let i = 0; i < 150; i++) { const x = q(0, W), y = base + 3 + q() ** 1.3 * 74, w = q(5, 26); g.globalAlpha = q(0.12, 0.5) * (1 - (y - base) / 130); fill(g, q() < 0.75 ? '#e6c189' : '#cfd6dd', x, y, w, 1.8); } for (let i = 0; i < 60; i++) { g.globalAlpha = q(0.2, 0.5); fill(g, '#11151a', q(0, W), base + q(4, 90), q(40, 170), 2); } g.globalAlpha = 1; g.restore();
});
// 가운데와 가까운 건물은 한 채씩 그려 두고 자리마다 골라 세운다
const MID = { w: 137, h: 270, n: 7, step: 118, f: 0.3 }, NEAR = { w: 240, h: 440, n: 4, step: 300, f: 1 };
const mids = sheet(959, 270, (g) => { for (let i = 0; i < MID.n; i++) { const r = dice(110 + i * 3), w = r(92, 128), h = [150, 206, 128, 184, 112, 228, 166][i], x = i * MID.w + 4; g.save(); g.beginPath(); g.rect(i * MID.w, 0, MID.w, 270); g.clip(); tower(g, r, x, 270 - h, w, h, '#12161c', '#232932', r(6, 8), r(8, 10), 0.2); roofs(g, r, x, 270 - h, w, '#12161c'); if (i === 3) for (let k = 0; k < 3; k++) fill(g, 'rgba(230,193,137,.75)', x + 12, 270 - h + 22 + k * 34, w - 24, 5); g.restore(); } });
const nears = sheet(W, 440, (g) => { for (let i = 0; i < NEAR.n; i++) { const r = dice(150 + i), w = [206, 170, 226, 188][i], h = [232, 158, 118, 276][i], x = i * NEAR.w + 6, y = 440 - h; g.save(); g.beginPath(); g.rect(i * NEAR.w, 0, NEAR.w, 440); g.clip(); tower(g, r, x, y, w, h, '#090b0e', '#1a1e24', [15, 13, 19, 12][i], [17, 15, 20, 15][i], [0.12, 0.2, 0.1, 0.16][i]); roofs(g, r, x, y, w, '#090b0e'); if (i === 2) { for (let k = 0; k < 9; k++) shape(g, k % 2 ? '#c9ccd0' : '#33383f', () => { g.moveTo(x + 14 + k * 22, 372); g.lineTo(x + 36 + k * 22, 372); g.lineTo(x + 34 + k * 22, 390); g.lineTo(x + 16 + k * 22, 390); }); fill(g, 'rgba(240,211,160,.85)', x + 14, 392, 198, 48); for (const k of [70, 136]) fill(g, '#0b0d10', x + 14 + k, 392, 4, 48); } if (i === 1) { fill(g, '#12161b', x + 28, y - 62, 114, 54); fill(g, '#090b0e', x + 40, y - 10, 5, 12); fill(g, '#090b0e', x + 124, y - 10, 5, 12); star(g, '#d7dbe0', x + 85, y - 35, 20); g.strokeStyle = '#d7dbe0'; g.lineWidth = 2; g.strokeRect(x + 32, y - 58, 106, 46); } g.restore(); } });
// 마주 오는 열차 한 칸. 빨라 보이게 옆으로 여러 번 겹쳐 번지게 둔다
const coach = sheet(W, 250, (g) => {
  const r = dice(171); fill(g, '#14171b', 0, 26, W, 206); fill(g, '#0a0c0e', 0, 232, W, 18); fill(g, '#30353c', 0, 26, W, 4); fill(g, '#8b9098', 0, 184, W, 5); g.save(); g.beginPath(); g.rect(0, 60, W, 100); g.clip(); const w = document.createElement('canvas'); w.width = W; w.height = 100; const q = w.getContext('2d'); for (let i = 0; i < 6; i++) { const x = 26 + i * 154; fill(q, '#e9d9b6', x, 6, 126, 88); fill(q, '#c9b48a', x, 70, 126, 24); for (let k = 0; k < 2; k++) if (r() < 0.75) { const a = x + r(20, 106); oval(q, '#2a251e', a, 48, 9, 11); shape(q, '#2a251e', () => q.roundRect(a - 17, 60, 34, 40, 10)); } } g.globalAlpha = 0.13; for (let i = 0; i < 11; i++) for (const d of [0, W, -W]) if (abs(d + (i - 5) * 9) < W) g.drawImage(w, d + (i - 5) * 9, 60); g.restore(); fill(g, '#050607', W - 10, 26, 10, 224);
});
// 열차 안. 창 자리는 뚫어 둔다
const WIN = { x: 40, y: 60, w: 880, h: 372 }, cabin = sheet(W, H, (g) => {
  fill(g, '#1d2025'); fill(g, '#2a2e34', 0, 52, W, 2); for (const x of [14, 946]) fill(g, '#121418', x, 54, 2, 402); rr(g, '#0e1013', WIN.x - 13, WIN.y - 13, WIN.w + 26, WIN.h + 26, 34); rrs(g, '#4a5058', WIN.x - 12, WIN.y - 12, WIN.w + 24, WIN.h + 24, 33, 1.6); g.globalCompositeOperation = 'destination-out'; rr(g, '#000', WIN.x, WIN.y, WIN.w, WIN.h, 24); g.globalCompositeOperation = 'source-over';
  // 유리에 비친 실내등
  g.save(); g.beginPath(); g.roundRect(WIN.x, WIN.y, WIN.w, WIN.h, 24); g.clip(); for (const [x, a] of [[150, 0.05], [560, 0.035]]) shape(g, `rgba(226,232,238,${a})`, () => { g.moveTo(x, 60); g.lineTo(x + 170, 60); g.lineTo(x - 60, 432); g.lineTo(x - 230, 432); }); for (const x of [250, 640]) shape(g, 'rgba(240,236,224,.09)', () => g.roundRect(x, 88, 180, 8, 4)); g.restore();
  // 창턱, 의자 등받이, 손잡이 봉
  fill(g, '#3a3f46', 0, 446, W, 3); fill(g, '#24282d', 0, 449, W, 14); fill(g, '#0b0c0e', 0, 463, W, 4); fill(g, '#15171a', 0, 467, W, 73); for (const x of [18, 252, 486, 720]) { shape(g, '#2f343b', () => g.roundRect(x, 478, 222, 90, 16)); shape(g, '#3d434b', () => g.roundRect(x, 478, 222, 14, [16, 16, 4, 4])); g.strokeStyle = '#22262b'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 14, 500); g.lineTo(x + 208, 500); g.stroke(); star(g, '#59606a', x + 111, 521, 10); }
  rr(g, '#08090a', 262, 7, 436, 40, 5); rrs(g, '#3f454c', 262, 7, 436, 40, 5, 1.5); fill(g, '#6a7078', 0, 1, W, 3);
  // 창턱에 둔 종이컵과 책
  shape(g, '#dcdcd8', () => { g.moveTo(108, 404); g.lineTo(138, 404); g.lineTo(134, 447); g.lineTo(112, 447); }); shape(g, '#7d6048', () => { g.moveTo(109.5, 414); g.lineTo(136.8, 414); g.lineTo(135, 435); g.lineTo(111, 435); }); rr(g, '#f3f2ee', 104, 397, 38, 8, 3); star(g, '#efe9df', 123, 424, 7); rr(g, '#c9c7bf', 166, 436, 92, 9, 1.5); rr(g, '#4d5863', 162, 432, 98, 5, 2); rr(g, '#4d5863', 162, 443, 98, 4, 2); fill(g, '#8b939c', 180, 432, 3, 5);
});
const STOPS = [['1F', '로비'], ['1F', '사내 카페'], ['2F', '전략기획실'], ['2F', '탕비실'], ['3F', '문서 보관실'], ['RF', '옥상정원'], ['1F', '사내 편의점'], ['2F', '크리에이티브팀'], ['3F', '특수사업부'], ['4F', '통과역'], ['3F', '자료 열람실'], ['1F', '휴게실'], ['2F', '회의실 B'], ['B1', '시설관리실'], ['2F', '실내 정원'], ['3F', '기록관리실']];
const RIDE = ['사장컴퍼니 순환선', '이 열차는 퇴근 방향입니다', '의자는 넣어 주십시오. 여기도 그렇습니다', '창밖 구경은 무료입니다', '내리실 분은 천천히 내리십시오', '잠드셔도 한 바퀴 돌아옵니다', '분실물은 1층 데스크로 보냅니다', '좌석은 지정석이 아닙니다', '오늘도 정시 운행 중입니다', '달은 오른쪽 창에서 잘 보입니다', '졸고 계신 분은 깨우지 않습니다', '다음 회의까지 시간이 있습니다', '열차 안에서는 뛰지 마. 보안실'];
// 이웃한 두 자리에는 같은 건물이 서지 않고, 절반은 좌우를 뒤집어 세운다
function strip(g, sh, k, X, y, gap) {
  const p = X * k.f; for (let i = floor(p / k.step) - 1; i * k.step < p + W + 40; i++) {
    const x = i * k.step - p + (k === NEAR ? 40 * unit(i + 5) : 0); if (x + k.w < 0 || x > W || gap && x + k.w > gap[0] && x < gap[1] || k === NEAR && unit(i * 7 + 13) < 0.32) continue;
    const j = k === MID ? (i * 2 + floor(i / 7)) % 7 : (i + floor(i / 4)) % 4; g.save(); g.translate(x, y); if (unit(i * 11 + 3) < 0.5) { g.translate(k.w, 0); g.scale(-1, 1); } g.drawImage(sh, j * k.w, 0, k.w, k.h, 0, 0, k.w, k.h); g.restore();
  }
}
function city(g, t, c) {
  const s = clock(t, c), n = floor(s / RAIL.T), q = s - n * RAIL.T, X = n * LAP + gone(q), stop = STOPS[n % STOPS.length], jolt = 0.8 * wave(s * 3.1, 4); g.save(); g.beginPath(); g.rect(WIN.x, WIN.y, WIN.w, WIN.h); g.clip(); g.translate(0, jolt); g.drawImage(night(), 0, 0);
  // 강을 건너는 동안은 가까운 건물이 비켜난다. 층마다 물가의 자리가 다르게 보인다
  const mouth2 = (f) => { const m = n * LAP + gone(RAIL.river), a = (m - X) * f + W / 2, w = RAIL.wide * RAIL.v * f + 480; return [a - w, a + w]; }, R = mouth2(1), M = mouth2(MID.f), fx = (X * 0.05) % W; g.drawImage(far(), -fx, GROUND - 180); g.drawImage(far(), W - fx, GROUND - 180);
  g.fillStyle = '#0d1014'; if (M[0] > 0) g.fillRect(0, 366, M[0], 74); if (M[1] < W) g.fillRect(M[1], 366, W - M[1], 74); strip(g, mids(), MID, X, 176, M);
  // 물 위의 잔물결
  if (M[0] < W && M[1] > 0) { for (let i = 0; i < 16; i++) { const y = GROUND + 8 + i * 5.2, f = 0.1 + i * 0.03, x = ((unit(i + 3) * 1300 - X * f) % 1300 + 1300) % 1300 - 200, l = 60 + 90 * unit(i + 9), a = max(M[0] + 60, x), b = min(M[1] - 60, x + l); if (b > a) fill(g, `rgba(190,200,210,${0.08 + 0.07 * wave(s * 0.6, i)})`, a, y, b - a, 1.8); } }
  g.fillStyle = '#07090b'; if (R[0] > 0) g.fillRect(0, 404, R[0], 40); if (R[1] < W) g.fillRect(R[1], 404, W - R[1], 40);
  const xs = n * LAP + gone(RAIL.at), xr = n * LAP + gone(RAIL.river), st = xs - X + W / 2; strip(g, nears(), NEAR, X, 0, R[0] < W && R[1] > 0 ? R : [st - 1150, st + 1150]);
  // 전선은 끊기지 않고 이어지고, 역에서는 지붕 뒤로 숨는다. 기둥은 번호로 골라 두어 역과 다리 앞에서만 빠진다
  const P = X * 1.9, gap = 980, k0 = floor(P / gap) - 1; g.strokeStyle = '#05070a'; g.lineWidth = 2; g.beginPath(); for (let i = k0; i < k0 + 4; i++) { const x = i * gap - P; g.moveTo(x, 72); g.quadraticCurveTo(x + gap / 2, 110, x + gap, 72); g.moveTo(x, 84); g.quadraticCurveTo(x + gap / 2, 112, x + gap, 84); } g.stroke(); if (st > -1300 && st < W + 1300) platform(g, st, stop);
  for (let i = k0; i < k0 + 4; i++) { const x = i * gap - P, m = (i * gap - W / 2) / 1.9; if (abs(m - xs) < 1500 || abs(m - xr) < RAIL.wide * RAIL.v + 420) continue; for (const [d, a] of [[-14, 0.25], [-7, 0.5], [0, 0.9]]) fill(g, `rgba(4,6,8,${a})`, x + d, 60, 16, 390); fill(g, 'rgba(4,6,8,.85)', x - 46, 70, 70, 6); }
  bridge(g, X, R); meet(g, q); g.restore(); g.drawImage(cabin(), 0, 0);
  // 손잡이는 열차를 따라 조금씩 흔들린다
  for (const [i, x] of [96, 214, 746, 864].entries()) { const a = 0.05 * sin(s * 1.9 + i * 0.5) + 0.045 * wave(s * 0.8, i); g.save(); g.translate(x, 2); g.rotate(a); fill(g, '#0c0d0f', -5, 0, 10, 66); fill(g, '#3a3f46', -5, 0, 2, 66); rr(g, '#565d66', -10, 60, 20, 13, 3); g.strokeStyle = '#d9dbdc'; g.lineWidth = 7; g.beginPath(); g.moveTo(-9, 73); g.lineTo(-24, 104); g.quadraticCurveTo(-27, 113, -17, 113); g.lineTo(17, 113); g.quadraticCurveTo(27, 113, 24, 104); g.lineTo(9, 73); g.closePath(); g.stroke(); g.strokeStyle = 'rgba(20,22,26,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-17, 115.5); g.lineTo(17, 115.5); g.stroke(); g.restore(); }
  // 안내판
  const near = q > RAIL.at - 13 && q < RAIL.at + 7, m = near ? (stop[0] === '4F' ? '4F 역은 서지 않습니다' : `이번 역은 ${stop[0]} ${stop[1]}`) : RIDE[(n * 3 + (q < 60 ? 0 : 1) + dayOf(t)) % RIDE.length], edge = near ? min(q - RAIL.at + 13, RAIL.at + 7 - q) : min(abs(q - RAIL.at + 13), abs(q - RAIL.at - 7), abs(q - 60), q, RAIL.T - q); g.globalAlpha = smooth(edge / 0.6); txt(g, m, W / 2, 28, 23, near ? AMBER : SILVER, { a: 'center', w: 700, max: 410 }); g.globalAlpha = 1;
}
// 지붕과 기둥, 이름판, 긴 의자가 있는 승강장. x 는 가운데 자리
function platform(g, x, [f, name]) {
  const a = x - 1100, b = x + 1100, L = max(0, a), R = min(W, b), dim = f === '4F'; fill(g, '#0a0c0f', L, 60, R - L, 40); fill(g, '#2a2f36', L, 98, R - L, 3); fill(g, '#33383f', L, 398, R - L, 44); fill(g, '#5d646d', L, 398, R - L, 3); fill(g, '#c9ccd0', L, 408, R - L, 4);
  for (const u of [a, b - 8]) if (u > -8 && u < W) fill(g, '#0a0c0f', u, 60, 8, 382);
  for (let i = -5; i <= 5; i++) { const u = x + i * 206; if (u > -200 && u < W + 200) { if (!dim || i % 3 === 0) { rr(g, '#f3efe2', u - 62, 101, 124, 7, 3); shape(g, 'rgba(243,236,214,.05)', () => { g.moveTo(u - 62, 108); g.lineTo(u + 62, 108); g.lineTo(u + 128, 398); g.lineTo(u - 128, 398); }); } } }
  for (let i = -3; i <= 2; i++) { const u = x + i * 360 + 180; if (u > -30 && u < W + 30) { fill(g, '#15181d', u - 11, 100, 22, 300); fill(g, '#3d434b', u - 11, 100, 3, 300); fill(g, '#0b0d10', u - 17, 388, 34, 12); } }
  for (const i of [-1, 0]) { const u = x + i * 720 + 360; if (u > -140 && u < W + 140) { for (const d of [-78, 66]) fill(g, '#0e1013', u + d, 368, 8, 32); rr(g, '#4a5059', u - 96, 358, 192, 10, 3); rr(g, '#3a4048', u - 96, 322, 192, 24, 3); if (i % 2 === 0) { const y = 358; shape(g, '#0c0e11', () => { g.roundRect(u - 26, y - 62, 40, 62, 14); }); oval(g, '#0c0e11', u - 6, y - 76, 13, 15); shape(g, '#0c0e11', () => g.roundRect(u - 18, y - 14, 52, 16, 7)); shape(g, '#0c0e11', () => g.roundRect(u + 20, y - 8, 13, 48, 5)); fill(g, '#c9ccd0', u + 14, y - 34, 24, 17); } } }
  for (let i = -1; i <= 1; i++) { const u = x + i * 720; if (u < -220 || u > W + 220) continue; for (const d of [-130, 126]) fill(g, '#0e1013', u + d, 100, 4, 50); fill(g, 'rgba(0,0,0,.4)', u - 180, 148, 368, 92); fill(g, dim ? '#a9acb1' : '#f1f0ec', u - 184, 144, 368, 88); fill(g, INK, u - 184, 144, 88, 88); txt(g, f, u - 140, 189, 38, '#fff', { a: 'center', w: 900 }); txt(g, name, u + 44, 182, 37, INK, { a: 'center', w: 900, face: 'serif', max: 252 }); fill(g, '#9a9da3', u - 80, 211, 248, 2); star(g, '#5d6068', u + 44, 212, 9); }
}
// 앞을 가로지르는 다리 철골
function bridge(g, X, R) {
  if (R[0] > W + 500 || R[1] < -500) return; const L = max(0, R[0] + 260), E = min(W, R[1] - 260); if (E <= L) return; const p = X * 1.7, step = 430; g.save(); g.beginPath(); g.rect(L, 40, E - L, 420); g.clip(); g.strokeStyle = 'rgba(8,10,13,.94)'; for (let i = floor(p / step) - 1; i * step < p + W + step; i++) { const x = i * step - p; g.lineWidth = 17; g.beginPath(); g.moveTo(x, 440); g.lineTo(x + step / 2, 66); g.lineTo(x + step, 440); g.stroke(); g.lineWidth = 11; g.beginPath(); g.moveTo(x + step / 2, 66); g.lineTo(x + step / 2, 440); g.stroke(); shape(g, '#080a0d', () => { g.moveTo(x + step / 2 - 34, 60); g.lineTo(x + step / 2 + 34, 60); g.lineTo(x + step / 2 + 20, 94); g.lineTo(x + step / 2 - 20, 94); }); shape(g, '#080a0d', () => { g.moveTo(x - 30, 440); g.lineTo(x + 30, 440); g.lineTo(x + 18, 404); g.lineTo(x - 18, 404); }); } g.restore(); fill(g, '#080a0d', L, 58, E - L, 17); fill(g, '#080a0d', L, 418, E - L, 24); fill(g, '#2c323a', L, 418, E - L, 2); for (const x of [R[0] + 260, R[1] - 260]) if (x > -20 && x < W + 20) fill(g, '#080a0d', x - 14, 40, 28, 410);
}
// 마주 오는 열차. 네 칸이 한꺼번에 지나간다
function meet(g, q) { const x = W + 40 - (q - RAIL.meet) * 1150; for (let i = 0; i < 4; i++) { const u = x + i * 960; if (u < W && u > -W) { g.drawImage(coach(), u, 178); fill(g, '#050607', u, 427, W, 16); } } if (x < W && x > -100) shape(g, '#0a0c0e', () => { g.moveTo(x + 2, 204); g.lineTo(x - 34, 300); g.lineTo(x - 34, 410); g.lineTo(x + 2, 428); }); if (x < W && x > -160) dot(g, '#f5efd9', x - 20, 372, 11); }

/* 별똥별. 옥상에서 올려다본 밤하늘 */
const POLE = [610, 236], RAILY = 432;
// 별은 하늘의 축에서 잰 자리로 적어 두고 한꺼번에 돌린다. 밝기가 비슷한 것끼리 묶어 한 번에 칠한다
let heaven; const stars = () => heaven ||= (() => {
  const r = dice(211), l = [[], [], [], [], []], big = [], put = (x, y, b, z) => l[b].push([x, y, z]); for (let i = 0; i < 1500; i++) { const a = r(0, TAU), d = Math.sqrt(r()) * 780, m = r() ** 3; put(cos(a) * d, sin(a) * d, min(3, floor(m * 5)), 1.3 + m * 1.6); }
  // 은하수는 잔별을 띠 모양으로 촘촘히 뿌려서 만든다
  for (let i = 0; i < 2300; i++) { const u = r(-800, 800), v = (r() + r() + r() - 1.5) * 118 * (1 + 0.3 * sin(u * 0.012)), q = 0.62, gap = abs(v + 14 * sin(u * 0.02)) < 11 && r() < 0.8; if (!gap) put(u * cos(q) - (v - 210) * sin(q), u * sin(q) + (v - 210) * cos(q), 4, r(1, 2.1)); }
  for (let i = 0; i < 46; i++) { const a = r(0, TAU), d = 60 + Math.sqrt(r()) * 700; big.push([cos(a) * d, sin(a) * d, r(1.5, 2.9), ['#ffffff', '#dfe8f6', '#f6e7cf'][floor(r(0, 3))]]); } return { l, big };
})();
const dusk = sheet(W, H, (g) => { fill(g, grad(g, 0, 0, 0, RAILY + 10, '#070a10', '#0b0f17', '#131923', '#202832', '#343b44')); fill(g, glow(g, 250, 470, 420, 'rgba(120,112,96,.26)', 'rgba(90,88,82,.10)', 'rgba(80,80,80,0)'), 0, 0, 700, H); });
// 잎이 달린 나무 하나. 가지를 먼저 뻗고 끝마다 잎 뭉치를 얹는다
function tree(g, r, x, y, h, lean, col, hi) {
  const tips = [], grow = (a, b, q, l, w, n) => { const c = a + cos(q) * l, d = b + sin(q) * l; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(a + cos(q - 0.25) * l * 0.5, b + sin(q - 0.25) * l * 0.5, c, d); g.stroke(); if (!n) { tips.push([c, d]); return; } const m = r() < 0.45 ? 3 : 2; for (let i = 0; i < m; i++) grow(c, d, q + (i - (m - 1) / 2) * r(0.5, 0.86) + r(-0.16, 0.16), l * r(0.66, 0.84), w * 0.64, n - 1); }; g.lineCap = 'round'; grow(x, y, -PI / 2 + lean, h * 0.32, h * 0.05, 4);
  for (const [a, b] of tips) for (let i = 0; i < 15; i++) { const q = r(0, TAU), d = Math.sqrt(r()) * h * 0.115, z = r(3, 6.4); oval(g, i % 6 ? col : hi, a + cos(q) * d, b + sin(q) * d * 0.8, z, z * 0.5, r(0, PI)); }
}
const grove = sheet(W, 440, (g) => { const r = dice(227); tree(g, r, 104, 438, 330, 0.06, '#06080a', '#10151a'); tree(g, r, 868, 438, 268, -0.05, '#06080a', '#10151a'); });
const roof = sheet(W, 160, (g) => {
  g.translate(0, -380); const r = dice(233); for (let x = -8; x < W;) { const w = r(26, 70), h = r(10, 46); fill(g, '#0f1318', x, 440 - h, w + 1, h + 60); for (let i = 0; i < w * (h + 40) / 190; i++) { g.globalAlpha = r(0.3, 0.9); fill(g, r() < 0.8 ? '#d9b680' : '#cfd8e0', x + 4 + r(0, w - 8), 444 - h + r(0, h + 44), 2, 2); } g.globalAlpha = 1; x += w; }
  // 유리 난간과 옥상 턱
  fill(g, 'rgba(150,170,186,.055)', 0, RAILY, W, 66); for (let i = 0; i < 9; i++) { const x = 6 + i * 118; fill(g, '#050608', x - 4, RAILY, 8, 70); fill(g, '#2b3138', x - 4, RAILY, 1.5, 70); shape(g, 'rgba(196,210,222,.05)', () => { g.moveTo(x + 40, RAILY + 6); g.lineTo(x + 62, RAILY + 6); g.lineTo(x + 26, 498); g.lineTo(x + 4, 498); }); } rr(g, '#07090b', -6, RAILY - 7, W + 12, 11, 4); fill(g, '#566069', 0, RAILY - 7, W, 1.6); fill(g, '#050608', 0, 498, W, 42); fill(g, '#262c33', 0, 498, W, 1.5);
  // 나무 화분, 긴 의자, 망원경
  for (const x of [46, 812]) { fill(g, '#040506', x, 446, 116, 62); fill(g, '#20262c', x, 446, 116, 1.6); for (let i = 0; i < 24; i++) oval(g, '#06080a', x + r(2, 114), 446 - r(-2, 9), r(6, 14), r(3, 6), r(-0.6, 0.6)); } fill(g, '#040506', 232, 486, 188, 8); fill(g, '#232930', 232, 486, 188, 1.5); fill(g, '#040506', 232, 456, 188, 13); fill(g, '#232930', 232, 456, 188, 1.5); for (const x of [246, 400]) fill(g, '#040506', x, 456, 6, 60);
  g.strokeStyle = '#040506'; g.lineCap = 'round'; g.lineWidth = 5; for (const x of [-30, 4, 32]) { g.beginPath(); g.moveTo(694, 446); g.lineTo(694 + x, 516); g.stroke(); } g.save(); g.translate(694, 436); g.rotate(-0.62); rr(g, '#040506', -44, -9, 92, 18, 4); rr(g, '#040506', 44, -12, 22, 24, 3); rr(g, '#040506', -58, -5, 16, 10, 2); fill(g, '#39414a', -40, -9, 104, 1.6); g.restore();
});
// 난간에 앉은 까마귀. 다리가 셋이다. 가끔 고개를 돌린다
function crow(g, s) {
  const q = s / 11, n = floor(q), f = q - n, turn = (i) => unit(i * 3 + 17) < 0.45 ? -1 : 1, d = mix(turn(n - 1), turn(n), smooth(f * 26)), nod = 0.12 * wave(s * 0.5, 7), peck = unit(n + 50) < 0.3 ? sin(clamp((f - 0.5) * 14) * PI) : 0, c = '#040507'; g.save(); g.translate(546, RAILY - 7); g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); for (const x of [-6, 0, 6]) { g.moveTo(x * 0.7, -9); g.lineTo(x, 0); } g.stroke();
  shape(g, c, () => { g.moveTo(13, -27); g.bezierCurveTo(14, -12, 4, -5, -6, -7); g.bezierCurveTo(-16, -9, -26, -2, -37, 5); g.lineTo(-30, -7); g.bezierCurveTo(-21, -18, -14, -30, 2, -33); }); g.strokeStyle = '#2d343c'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-27, -7); g.quadraticCurveTo(-14, -24, 1, -31); g.stroke(); g.translate(7, -31); g.scale(abs(d) < 0.2 ? (d < 0 ? -0.2 : 0.2) : d, 1); g.rotate(nod + peck * 0.7); shape(g, c, () => { g.moveTo(-9, 4); g.bezierCurveTo(-11, -9, 3, -14, 9, -6); g.lineTo(21, -1); g.lineTo(9, 3); g.bezierCurveTo(7, 9, -2, 10, -9, 4); }); dot(g, '#cfd6dd', 3.4, -4, 1.3); g.restore();
}
// 별똥별 하나. 머리는 앞서가고 꼬리는 늦게 사라진다
function meteor(g, x, y, a, l, age, z) { const h = ease(age / 0.95) * l, b = max(0, h - 190 * z - max(0, age - 0.5) * 60) + max(0, age - 0.75) * l * 0.7, k = clamp(1 - (age - 0.6) / 0.75); if (b >= h || k <= 0) return; g.save(); g.translate(x, y); g.rotate(a); for (const [w, q, u] of [[2.9, 0.16, 0], [2.1, 0.32, 0.36], [1.4, 0.7, 0.66]]) { const m = mix(b, h, u); shape(g, `rgba(236,242,250,${q * k})`, () => { g.moveTo(m, 0); g.lineTo(h, -w * z); g.arc(h, 0, w * z, -PI / 2, PI / 2); }); } g.globalAlpha = k; dot(g, '#fff', h, 0, 2 * z); g.restore(); }
function sky(g, t, c) {
  const s = clock(t, c), a = s * TAU / 2700, ca = cos(a), sa = sin(a), { l, big } = stars(); g.drawImage(dusk(), 0, 0); const at = (x, y) => [POLE[0] + x * ca + y * sa, POLE[1] - x * sa + y * ca];
  l.forEach((q, b) => { g.fillStyle = ['rgba(214,224,236,.34)', 'rgba(224,232,242,.55)', 'rgba(236,240,246,.8)', '#fff', 'rgba(206,216,230,.30)'][b]; g.beginPath(); for (let i = 0; i < q.length; i += c.lite && b === 4 ? 2 : 1) { const [x, y, z] = q[i], u = POLE[0] + x * ca + y * sa, v = POLE[1] - x * sa + y * ca; if (u > -2 && u < W && v > -2 && v < RAILY) g.rect(u, v, z, z); } g.fill(); });
  big.forEach(([x, y, z, col], i) => { const [u, v] = at(x, y); if (u < -9 || u > W + 9 || v < -9 || v > RAILY + 9) return; const k = 0.72 + 0.28 * wave(s * 1.5, i); g.globalAlpha = k; dot(g, col, u, v, z); if (i % 5 === 0) { g.globalAlpha = k * 0.75; star(g, col, u, v, z * 4.4 * (0.85 + 0.15 * k)); } }); g.globalAlpha = 1;
  // 열 칸에 네 번쯤 하나씩 떨어지고, 아주 가끔 여럿이 잇따른다
  { const T = 8.5, n = floor(s / T); if (unit(n * 19 + 7) < 0.42) { const many = unit(n * 23 + 1) < 0.12 ? 4 : 1; for (let i = 0; i < many; i++) { const u = (j) => unit(n * 41 + i * 13 + j), d = u(1) < 0.5 ? 1 : -1, ang = mix(0.35, 0.8, u(2)); meteor(g, d > 0 ? mix(60, 560, u(3)) : mix(420, 900, u(3)), mix(24, 170, u(4)), d > 0 ? ang : PI - ang, mix(230, 420, u(5)), s - n * T - 0.6 - u(6) * 4 - i * 0.55, mix(0.8, 1.35, u(7))); } } }
  // 높이 지나가는 비행기
  { const T = 97, q = s / T + 0.2, n = floor(q), f = (q - n) * T; if (f < 62) { const d = n % 2 ? -1 : 1, x = d > 0 ? -20 + f * 16 : W + 20 - f * 16, y = 96 + 60 * unit(n + 3) - f * 0.5; g.globalAlpha = 0.75; dot(g, '#d8dee6', x, y, 1.6); const b = clamp(1 - ((s * 0.8) % 1) * 5); if (b > 0) { g.globalAlpha = b; dot(g, '#e05a4c', x - d * 5, y + 1, 2.4); } g.globalAlpha = 1; } }
  // 나무는 밑동을 두고 조금씩 기운다
  for (const [x, w, id] of [[0, 480, 1], [480, 480, 2]]) { const k = 0.011 * sin(s * 0.7 + id * 2) + 0.012 * wave(s * 0.45, id); g.save(); g.transform(1, 0, -k, 1, k * 440, 0); g.drawImage(grove(), x, 0, w, 440, x, 8, w, 440); g.restore(); }
  g.drawImage(roof(), 0, 380); crow(g, s);
}

/* 탁구 */
// 한 판은 3분이고 11점 내기다. 판 번호 하나에서 점수 차례와 공이 닿는 자리를 모두 뽑아 두고, 그릴 때는 지금 시각이 그 가운데 어디인지만 찾는다
const PP = { T: 180, play: 169, win: 11, x0: 86, x1: 874, y0: 146, y1: 480, ph: 74, r: 9 };
const duo = (n) => some(Object.keys(DEPTS), 2, floor(n * PP.T / 3600) + 77), won = new Map(), games = new Map();
const keep = (m, k, f) => { if (!m.has(k)) { if (m.size > 60) m.clear(); m.set(k, f()); } return m.get(k); };
// 점수를 낸 차례. 0 은 왼쪽, 1 은 오른쪽
const points = (n) => { const u = (i) => unit(n * 1201 + i * 7 + 3), lean = mix(0.42, 0.58, u(0)), l = [], sc = [0, 0]; while (sc[0] < PP.win && sc[1] < PP.win) { const w = u(l.length + 1) < lean ? 0 : 1; sc[w]++; l.push(w); } return l; };
const winner = (n) => keep(won, n, () => points(n).at(-1));
function game(n) {
  return keep(games, n, () => {
    const u = (i) => unit(n * 7919 + i * 13 + 5), wins = points(n), pace = (j) => 1.16 - 0.04 * min(j, 8), rest = 1.35, out = 0.42, want = wins.map((_, i) => 0.35 + 1.65 * u(i)), pool = (PP.play - wins.length * (rest + out)) / 0.95 / want.reduce((a, b) => a + b, 0), raw = [], hit = [[], []]; let serve = u(99) < 0.5 ? 0 : 1, at = 0;
    wins.forEach((w, i) => { let k = max(1, Math.round(want[i] * pool)); const odd = serve === w ? 1 : 0; if (k % 2 !== odd) k++; const p = { from: at, serve, w, h: [], y: [], b: [] }; at += rest; for (let j = 0; j <= k; j++) { p.h.push(at); p.y.push(mix(PP.y0 + 22, PP.y1 - 22, u(i * 97 + j * 5 + 200))); const v = u(i * 89 + j * 11 + 400); p.b.push(v < 0.3 ? -1 : v < 0.6 ? 1 : 0); if (j < k) at += pace(j); } at += out; p.to = at; raw.push(p); serve = w; });
    // 반올림으로 남은 시간은 전체를 조금 늘이거나 줄여서 맞춘다
    const z = PP.play / at; for (const p of raw) { p.from *= z; p.to *= z; p.h = p.h.map((v) => v * z); p.h.forEach((v, j) => { const side = p.serve ^ (j & 1), last = j === p.h.length - 1, off = (unit(floor(v * 97) + n) - 0.5) * 44, y = p.y[j]; if (!j) hit[side].push([p.from + 0.55, y]); hit[side].push([v + (last ? 0.12 : 0), last ? y + (y > (PP.y0 + PP.y1) / 2 ? -1 : 1) * mix(64, 104, unit(j + floor(v))) : j ? y + off : y]); }); } return { raw, hit, wins };
  });
}
// 벽에 부딪히는 길은 벽 너머로 펴서 곧은 선으로 구한 다음 다시 접는다
function ball(G, q) {
  const p = G.raw.find((v) => q < v.to); if (!p || q < p.from + 0.55) return null; const k = p.h.length - 1, X = (side) => side ? PP.x1 - PP.r : PP.x0 + PP.r, a = PP.y0 + PP.r, h = PP.y1 - PP.y0 - PP.r * 2; if (q < p.h[0]) return { x: X(p.serve), y: p.y[0], hold: true };
  let j = 0; while (j < k - 1 && q >= p.h[j + 1]) j++; const f = (q - p.h[j]) / (p.h[j + 1] - p.h[j]), y0 = p.y[j] - a, y1 = p.y[j + 1] - a, end = p.b[j] < 0 ? -y1 : p.b[j] > 0 ? 2 * h - y1 : y1, s0 = X(p.serve ^ (j & 1)), s1 = X(p.serve ^ (j & 1) ^ 1); return { x: mix(s0, s1, f), y: a + bounce(mix(y0, end, f), h), since: q - p.h[j], j };
}
function paddle(G, side, q) { const l = G.hit[side], mid = (PP.y0 + PP.y1) / 2, i = l.findIndex((v) => q < v[0]), [t0, a] = l[i < 0 ? l.length - 1 : i - 1] || [-1, mid], [t1, b] = i < 0 ? [PP.play + 3, mid] : l[i], f = clamp((q - t0) / max(0.01, t1 - t0)), back = mix(a, mid, 0.3), lo = PP.y0 + PP.ph / 2, hi = PP.y1 - PP.ph / 2; return clamp(mix(mix(a, back, smooth(f / 0.45)), b, smooth((f - 0.42) / 0.52)) + 7 * wave(q * 1.6, side) * sin(f * PI), lo, hi); }
// 굵은 칸 숫자
const ROWS = { 0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717' };
function digits(g, n, x, y, z, col, right) { const s = String(n); let u = right ? x - (s.length * 4 - 1) * z : x; g.fillStyle = col; for (const d of s) { [...ROWS[d]].forEach((v, r) => { for (let i = 0; i < 3; i++) if (+v >> (2 - i) & 1) g.fillRect(u + i * z, y + r * z, z + 0.5, z + 0.5); }); u += 4 * z; } }
const PRIZE = ['상품은 믹스커피 한 봉입니다.', '진 부서는 의자를 정리합니다. 이긴 부서도 돕습니다.', '다음 판이 곧 시작됩니다.', '이의 신청은 규정집 87쪽을 봐 주십시오.', '심판은 사슴 부장이 보았습니다.', '승리 수당은 없습니다. 기분만 있습니다.', '공은 산신령이 닦아 두었습니다.', '재경기 요청이 벌써 두 건 들어왔습니다.', '응원 소리가 4층까지 들렸다고 합니다.', '사장은 못 봤다고 합니다. 다시 하랍니다.', '범이 이긴 쪽과 진 쪽에 주먹밥을 돌립니다.', '오늘의 기록은 이무기가 보관합니다.', '봉황이 우승곡을 만들겠다고 합니다.', '선남이 물부터 마시라고 합니다.', '라켓은 제자리에 걸어 주십시오.'];
function pong(g, t, c) {
  const s = t / 1000, n = floor(s / PP.T), q = s - n * PP.T, G = game(n), names = duo(n).map((k) => DEPTS[k]), end = q > PP.play + 0.4, sc = [0, 0]; let last = -9; for (const p of G.raw) if (q > p.h.at(-1) + 0.16) { sc[p.w]++; last = p.h.at(-1) + 0.16; } const lw = G.raw.findLast((p) => q > p.h.at(-1) + 0.16)?.w, w = G.wins.at(-1);
  fill(g, '#08090a'); fill(g, PAPER, 32, PP.y0 - 8, W - 64, 5); fill(g, PAPER, 32, PP.y1 + 3, W - 64, 5); const show = end ? ease((q - PP.play - 0.4) / 0.5) * clamp((PP.T - q) / 0.35) : 0; g.globalAlpha = 1 - show; for (let y = PP.y0 + 8; y < PP.y1 - 8; y += 26) fill(g, '#5a5d64', W / 2 - 3, y, 6, 14); g.globalAlpha = 1;
  // 점수판. 방금 낸 점수는 잠깐 반짝인다
  for (const i of [0, 1]) { const hot = lw === i && q - last < 1.1 && floor((q - last) * 5) % 2 === 0, x = i ? W - 36 : 36, a = i ? 'right' : 'left', fans = c.people.filter((p) => DEPTS[p.dept] === names[i]); txt(g, names[i], x, 50, 34, end && w === i ? AMBER : PAPER, { a, w: 900, max: 270 }); txt(g, fans.length ? `응원 ${fans[floor(s / 9) % fans.length].name}${fans.length > 1 ? ` 외 ${fans.length - 1}명` : ''}` : '응원석 비어 있음', x, 92, 20, SOFT, { a, w: 600, cut: 252 }); digits(g, sc[i], i ? W / 2 + 34 : W / 2 - 34, 26, 18, hot ? AMBER : PAPER, !i); }
  const h0 = floor(floor(n * PP.T / 3600) * 3600 / PP.T), sets = [0, 0]; for (let i = h0; i < n + (end ? 1 : 0); i++) sets[winner(i)]++; txt(g, `이번 시간 전적 ${sets[0]} : ${sets[1]}`, W / 2, 514, 20, SOFT, { a: 'center', w: 650 });
  if (end) { g.globalAlpha = show; star(g, AMBER, W / 2, 206, 22); txt(g, `${names[w]} 승`, W / 2, 292, 76, PAPER, { a: 'center', w: 900, max: 800 }); txt(g, pick(PRIZE, n), W / 2, 376, 27, SILVER, { a: 'center', w: 600, max: 800 }); g.globalAlpha = 1; return; }
  const b = ball(G, q); for (const i of [0, 1]) { const y = paddle(G, i, q), hit = b && !b.hold && b.since < 0.16 && (G.raw.find((v) => q < v.to).serve ^ (b.j & 1)) === i, d = hit ? (i ? 4 : -4) * (1 - b.since / 0.16) : 0; fill(g, PAPER, (i ? PP.x1 : PP.x0 - 16) + d, y - PP.ph / 2, 16, PP.ph); }
  if (b) { if (!b.hold) for (let i = 4; i > 0; i--) { const o = ball(G, q - i * 0.028); if (o && abs(o.x - b.x) < 160) { g.globalAlpha = 0.34 - i * 0.07; fill(g, PAPER, o.x - PP.r, o.y - PP.r, PP.r * 2, PP.r * 2); } } g.globalAlpha = 1; if (b.x > -20 && b.x < W + 20) fill(g, '#fff', b.x - PP.r, b.y - PP.r, PP.r * 2, PP.r * 2); }
}

/* 화면 조정 */
const TUNE = { x: 480, y: 188, r: 150 }, BANDS = ['#f1f1ef', '#c9ccd3', '#9da1a9', CORAL, '#74787f', '#4f535a', BLUE, '#34373d', '#1d1f23', '#050506'];
const card = sheet(W, H, (g) => {
  fill(g, '#101114'); BANDS.forEach((c, i) => fill(g, c, i * 96, 0, 96, 318)); BANDS.forEach((c, i) => fill(g, BANDS[9 - i], i * 96, 318, 96, 26)); fill(g, '#050506', 0, 344, W, 5);
  // 자. 가운데에서 바깥으로 같은 간격
  for (let i = -48; i <= 48; i++) fill(g, i % 5 ? '#6b6f77' : PAPER, W / 2 + i * 10 - 1, 349, 2, i % 10 ? (i % 5 ? 7 : 12) : 18);
  // 가늘어지는 줄무늬. 화면이 또렷한지 본다
  for (const x of [34, 806]) { fill(g, '#050506', x, 392, 120, 112); [10, 7, 5, 3.4].forEach((d, i) => { for (let u = 0; u < 104; u += d) fill(g, SILVER, x + 8 + u, 400 + i * 25, d / 2, 20); }); }
  // 가장자리 물림 무늬와 네 귀의 표시
  for (let i = 0; i < 20; i++) { fill(g, i % 2 ? '#050506' : PAPER, i * 48, 0, 48, 12); fill(g, i % 2 ? PAPER : '#050506', i * 48, H - 12, 48, 12); } for (let i = 0; i < 11; i++) for (const x of [0, W - 12]) fill(g, i % 2 ? PAPER : '#050506', x, 12 + i * 47, 12, 47);
  const { x, y, r } = TUNE; dot(g, '#050506', x, y, r + 13); g.strokeStyle = PAPER; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r + 8, 0, TAU); g.stroke(); for (let i = 0; i < 60; i++) { const q = i * TAU / 60, l = i % 5 ? 8 : 16; line(g, i % 5 ? '#7d8189' : PAPER, x + sin(q) * r, y - cos(q) * r, x + sin(q) * (r - l), y - cos(q) * (r - l), i % 5 ? 1.6 : 3.4); }
  line(g, '#4a4d54', x - r + 20, y - 18, x + r - 20, y - 18, 1.5); line(g, '#4a4d54', x, y - r + 20, x, y + 62, 1.5); g.strokeStyle = '#4a4d54'; g.lineWidth = 1.5; for (const k of [84, 56]) { g.beginPath(); g.arc(x, y - 18, k, 0, TAU); g.stroke(); }
  const m = 74, cy = y - 18; for (let i = 0; i < 8; i++) { const tip = floor((i + 1) / 2) % 4 * PI / 2, side = (floor(i / 2) + 0.5) * PI / 2; shape(g, i % 2 ? '#b9bcc3' : '#fdfdfb', () => { g.moveTo(x, cy); g.lineTo(x + sin(tip) * m, cy - cos(tip) * m); g.lineTo(x + sin(side) * m * 0.27, cy - cos(side) * m * 0.27); }); }
});
const WAITING = ['산신령이 안테나를 닦고 있습니다.', '범이 리모컨을 찾는 중입니다. 밥솥 옆부터 봅니다.', '사냥꾼이 송출실 문을 한 번 더 확인하고 있습니다.', '해태가 편성표의 오타를 반려했습니다.', '봉황이 시작 음악을 다시 고르고 있습니다.', '이무기가 지난 방송을 보관 중입니다. 전부 있습니다.', '나무꾼이 전선 하나를 밟았습니다. 지금은 괜찮습니다.', '사장이 광고를 반으로 줄였습니다. 원래 없었습니다.', '웅남이 출연을 신청했습니다. 심사 중입니다.', '선남이 기다리는 동안 어깨를 풀라고 합니다.', '사슴이 방송 시간을 안내하러 오고 있습니다.', '삼족오는 이 화면을 못 본 것으로 해 달라고 합니다.', '화면은 정상입니다. 방송이 아직입니다.', '이 화면이 제일 좋다는 의견이 접수되었습니다.', '가로줄이 보이면 정상입니다. 세로줄도 정상입니다.', '기다리시는 동안 자세를 바르게 해 주십시오.', '오른쪽 줄무늬가 흐리면 안경을 닦아 보십시오.', '채널은 돌리셔도 됩니다. 저희는 여기 있겠습니다.', '준비된 사람부터 앉아 주십시오. 의자는 넉넉합니다.', '곧은 정확한 시각이 아닙니다.'];
function bars(g, t, c) {
  const s = t / 1000, k = c.k, { x, y, r } = TUNE, p = (n) => String(n).padStart(2, '0'); g.drawImage(card(), 0, 0);
  // 초침 대신 둘레를 도는 줄. 1분에 한 바퀴를 채우고, 다음 1분에는 채운 만큼 지워 간다
  const m = s / 60, f = (m - floor(m)) * TAU - PI / 2, odd = floor(m) % 2; g.strokeStyle = CORAL; g.lineWidth = 6; g.beginPath(); if (odd) g.arc(x, y, r + 8, f, PI * 1.5); else g.arc(x, y, r + 8, -PI / 2, f); g.stroke(); dot(g, PAPER, x + cos(f) * (r + 8), y + sin(f) * (r + 8), 7);
  rr(g, '#050506', x - 92, y + 66, 184, 46, 0); let e0 = x - 87; for (const d of `${p(k.h)}:${p(k.m)}:${p(k.s)}`) { const l = d === ':' ? 15 : 24; txt(g, d, e0 + l / 2, y + (d === ':' ? 88 : 90), 39, PAPER, { a: 'center', w: 800 }); e0 += l; }
  // 자 위를 오가는 표시. 움직임이 끊기지 않는지 보는 자리다
  const u = W / 2 + 460 * sin(s * TAU / 16); shape(g, CORAL, () => { g.moveTo(u, 349); g.lineTo(u - 9, 335); g.lineTo(u + 9, 335); });
  txt(g, '정규 방송은 곧 시작합니다', W / 2, 421, 45, PAPER, { a: 'center', w: 900, face: 'serif', max: 600 }); const T = 9, n = floor(s / T), e = s - n * T; g.globalAlpha = smooth(min(e, T - e) / 0.5); txt(g, WAITING[(n * 7 + dayOf(t)) % WAITING.length], W / 2, 478, 25, SILVER, { a: 'center', w: 600, max: 610 }); g.globalAlpha = 1;
  // 오래된 브라운관처럼 천천히 내려오는 옅은 띠
  const b = (s * 34) % (H + 160) - 160; g.globalAlpha = 0.035; fill(g, '#fff', 0, b, W, 160); fill(g, '#fff', 0, b + 40, W, 80); g.globalAlpha = 1;
}

export default {
  saver: { fps: 15, draw: saver }, fish: { fps: 12, draw: fish }, fire: { fps: 15, draw: fire }, rain: { fps: 12, draw: rain },
  city: { fps: 15, draw: city }, sky: { fps: 12, draw: sky }, pong: { fps: 15, draw: pong }, bars: { fps: 10, draw: bars },
};
