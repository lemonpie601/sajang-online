// 코드로 만드는 재질 그림. 파일을 내려받지 않고 처음 쓸 때 한 번만 만든다.
import * as THREE from 'three';

// 그림판은 일반 메모리에 둔다. 그래픽 메모리에는 올린 텍스처 한 벌만 남는다
export const CPU = { willReadFrequently: true };
export const TEX_OPT = { size: 512, lite: false };
export const makeCanvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// 씨앗이 있는 난수
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 이어 붙여도 티가 안 나는 잡음 (0~1)
function noise(n, cells, seed) {
  const r = rng(seed), g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = r();
  const out = new Float32Array(n * n), f = cells / n;
  for (let y = 0; y < n; y++) {
    const v = y * f, y0 = v | 0, ty = v - y0, sy = ty * ty * (3 - 2 * ty), a = (y0 % cells) * cells, b = ((y0 + 1) % cells) * cells;
    for (let x = 0; x < n; x++) { const u = x * f, x0 = u | 0, tx = u - x0, sx = tx * tx * (3 - 2 * tx), p = x0 % cells, q = (x0 + 1) % cells; const m = g[a + p] + (g[a + q] - g[a + p]) * sx, k = g[b + p] + (g[b + q] - g[b + p]) * sx; out[y * n + x] = m + (k - m) * sy; }
  }
  return out;
}
export function fbm(n, cells, oct, seed) {
  const out = new Float32Array(n * n); let amp = 1, sum = 0;
  for (let o = 0; o < oct && cells * 2 ** o <= n; o++) { const l = noise(n, cells * 2 ** o, seed + o * 17); for (let i = 0; i < out.length; i++) out[i] += l[i] * amp; sum += amp; amp *= 0.5; }
  for (let i = 0; i < out.length; i++) out[i] /= sum; return out;
}
const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function toTexture(c, srgb, size) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = TEX_OPT.lite ? 2 : TEX_OPT.size < 512 ? 4 : 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(1 / size[0], 1 / size[1]); return t;
}
// px(i,x,y) -> [r,g,b,height,rough]
function bake(n, size, px, bump) {
  const lite = TEX_OPT.lite, cc = makeCanvas(n), ci = new ImageData(n, n), H = !lite && bump ? new Float32Array(n * n) : null, rc = lite ? null : makeCanvas(n), ri = lite ? null : new ImageData(n, n); const o = [0, 0, 0, 0, 0];
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) { px(i, x, y, o); const j = i * 4; ci.data[j] = o[0]; ci.data[j + 1] = o[1]; ci.data[j + 2] = o[2]; ci.data[j + 3] = 255; if (H) H[i] = o[3]; if (ri) { ri.data[j] = 255; ri.data[j + 1] = clamp01(o[4]) * 255; ri.data[j + 2] = 255; ri.data[j + 3] = 255; } }
  cc.getContext('2d', CPU).putImageData(ci, 0, 0);
  const out = { map: toTexture(cc, true, size) };
  if (rc) { rc.getContext('2d', CPU).putImageData(ri, 0, 0); out.roughnessMap = toTexture(rc, false, size); }
  if (H) {
    const nc = makeCanvas(n), ni = new ImageData(n, n), k = bump * n / 256;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, l = H[y * n + ((x + n - 1) % n)], r = H[y * n + ((x + 1) % n)], u = H[((y + n - 1) % n) * n + x], d = H[((y + 1) % n) * n + x]; let nx = (l - r) * k, ny = (d - u) * k; const len = Math.hypot(nx, ny, 1), j = i * 4; ni.data[j] = (nx / len * 0.5 + 0.5) * 255; ni.data[j + 1] = (ny / len * 0.5 + 0.5) * 255; ni.data[j + 2] = (1 / len * 0.5 + 0.5) * 255; ni.data[j + 3] = 255; }
    nc.getContext('2d', CPU).putImageData(ni, 0, 0); out.normalMap = toTexture(nc, false, size);
  }
  return out;
}

/* ---------- 재질별 그림 ---------- */
// 벽: 가까이 서도 뭉개져 보이지 않게 롤러 자국과 고운 알갱이를 넣는다
const plaster = (col, seed = 5) => () => { const n = TEX_OPT.size, a = fbm(n, 4, 4, seed), b = noise(n, Math.min(n, 128), seed + 9), c = noise(n, Math.min(n, 256), seed + 3), e = fbm(n, 24, 3, seed + 6), [r, g, bb] = hexRgb(col); return bake(n, [1.1, 1.1], (i, x, y, o) => { const peel = b[i] * 0.55 + c[i] * 0.45, k = 0.93 + a[i] * 0.06 + (peel - 0.5) * 0.1 + (e[i] - 0.5) * 0.05; o[0] = r * k; o[1] = g * k; o[2] = bb * k; o[3] = peel * 0.8 + e[i] * 0.4; o[4] = 0.82 + b[i] * 0.14; }, 1.1); };

function planks({ size, rows, len, a, b, dark = 0.55, seed = 3, rough = 0.45, gap = 2, grain = 1, bump = 1.6 }) {
  return () => {
    const n = TEX_OPT.size, gp = Math.max(1, gap * n / 512), r = rng(seed), g1 = noise(n, 8, seed), rh = n / rows; const A = hexRgb(a), B = hexRgb(b);
    const cells = Array.from({ length: rows }, () => { const off = r(); return { off, t: Array.from({ length: len }, () => [r(), r() * 90, 0.9 + r() * 0.2]) }; });
    const streak = fbm(n, 4, n < 512 ? 5 : 6, seed + 3), fine = noise(n, Math.min(n, 128), seed + 5), sh1 = n < 512 ? 3 : 4, sh2 = n < 512 ? 2 : 3;
    return bake(n, size, (i, x, y, o) => {
      const row = (y / rh) | 0, c = cells[row], u = ((x / n + c.off) % 1) * len, k = u | 0, [t, sh, br] = c.t[k], fy = y - row * rh, fx = (u - k) * n / len;
      const sx = (((x >> sh1) + sh) | 0) % n, sy = (y * 3 + sh * 7) % n | 0; const s = streak[sy * n + sx], f = fine[((y * 2) % n) * n + ((x >> sh2) % n)];
      const v = clamp01(t * 0.5 + (s - 0.5) * 1.5 * grain + 0.25 + (f - 0.5) * 0.25 * grain); let m = br * (0.94 + g1[i] * 0.1); const edge = fy < gp || fx < gp; if (edge) m *= dark;
      o[0] = mix(A[0], B[0], v) * m; o[1] = mix(A[1], B[1], v) * m; o[2] = mix(A[2], B[2], v) * m; o[3] = edge ? 0 : 0.8 + s * 0.2; o[4] = rough + (s - 0.5) * 0.25 + (edge ? 0.3 : 0);
    }, bump);
  };
}
function tiles({ size, nx, ny, base, grout, gap = 3, vary = 0.05, rough = 0.2, seed = 11, bump = 2, veins = 0, veinCol = '#8d8a86', speck = 0, offset = 0 }) {
  return () => {
    const n = TEX_OPT.size, gp = Math.max(1.2, gap * n / 512), r = rng(seed), C = hexRgb(base), G = hexRgb(grout), V = hexRgb(veinCol), tw = n / nx, th = n / ny, cell = Array.from({ length: nx * ny }, () => [1 - vary / 2 + r() * vary, (r() * n) | 0, (r() * n) | 0]);
    const a = veins ? fbm(n, 3, n < 512 ? 5 : 6, seed) : null, b = veins ? fbm(n, 5, n < 512 ? 4 : 5, seed + 7) : null, f = noise(n, n / 4, seed + 1), d = fbm(n, 4, 3, seed + 21);
    return bake(n, size, (i, x, y, o) => {
      const ty = (y / th) | 0, xx = (x + (ty % 2) * offset * tw) % n, tx = (xx / tw) | 0, c = cell[ty * nx + tx], fx = xx - tx * tw, fy = y - ty * th, edge = Math.min(fx, fy, tw - fx, th - fy) < gp / 2;
      if (edge) { const k = 0.9 + f[i] * 0.2; o[0] = G[0] * k; o[1] = G[1] * k; o[2] = G[2] * k; o[3] = 0; o[4] = 0.85; return; }
      const j = ((y + c[2]) % n) * n + ((x + c[1]) % n); let k = c[0] * (0.97 + d[j] * 0.06), v = 0;
      if (veins) { const w = Math.abs(a[j] - 0.5 + (b[j] - 0.5) * 0.35); v = Math.pow(clamp01(1 - w * 16), 3) * veins + clamp01(b[j] - 0.55) * veins * 0.7; }
      if (speck) k *= 1 + (f[i] - 0.5) * speck;
      o[0] = mix(C[0], V[0], v) * k; o[1] = mix(C[1], V[1], v) * k; o[2] = mix(C[2], V[2], v) * k; o[3] = 1; o[4] = rough + v * 0.12 + (d[j] - 0.5) * 0.06;
    }, bump);
  };
}
// 카펫. 무채색이라 무늬와 결로 방을 구별한다. tile 엇결 타일, herring 헤링본, pin 핀스트라이프, lattice 마름모 줄무늬, plank 긴 판, dots 점
const carpet = (c1, c2, seed, pattern, k0 = 1) => () => {
  const n = TEX_OPT.size, k5 = 512 / n, A = hexRgb(c1), B = hexRgb(c2), f = noise(n, Math.min(n, 256), seed), g = fbm(n, 8, 4, seed + 2), h = noise(n, Math.min(n, 128), seed + 4), tri = (v, p) => Math.abs(((v % p) + p) % p - p / 2), rn = rng(seed), sh = Array.from({ length: 16 }, () => rn());
  return bake(n, [1, 1], (i, x, y, o) => {
    const X = (x * k5) | 0, Y = (y * k5) | 0;
    let t = f[i] * 0.34 + g[i] * 0.16, e = 1, lift = 0;
    if (pattern === 'tile') { const qx = X >> 8, qy = Y >> 8; t += 0.1 + ((qx + qy) % 2 ? Math.sin(X * 0.4) : Math.sin(Y * 0.4)) * 0.12 + ((qx + qy) % 2) * 0.2; if (X % 256 < 2 * k5 || Y % 256 < 2 * k5) e = 0.72; }
    else if (pattern === 'herring') { const s = ((X + tri(Y, 128)) & 15) < 8 ? 1 : 0; t += s * 0.42; lift = s * 0.35; if (tri(Y + 64, 64) > 30.5) e = 0.86; }
    else if (pattern === 'pin') { const m = X % 32, s = m < 3 * k5 ? 1 : 0; t = t * 0.7 + s * 0.75 + ((X & 3) < 2 ? 0.05 : 0); lift = s * 0.3; }
    else if (pattern === 'lattice') { const d = Math.abs(tri(X, 128) - 32) + Math.abs(tri(Y, 128) - 32) , u = tri(X, 128) + tri(Y, 128), l = Math.abs(u - 64) < 2.6 ? 1 : 0, c = d < 7 || Math.hypot(tri(X, 128), tri(Y, 128)) < 7 ? 1 : 0; t = t * 0.6 + l * 0.4 + c * 0.75; lift = (l + c) * 0.25; }
    else if (pattern === 'plank') { const r = Y >> 6, off = (r * 173) & 511, c = ((X + off) & 511) >> 8, s = sh[(r * 2 + c) & 15]; t += s * 0.5 + ((r & 1) ? Math.sin(X * 0.55) : Math.sin((X + Y) * 0.4)) * 0.07; if (Y % 64 < 2 * k5 || ((X + off) & 255) < 2 * k5) e = 0.7; }
    t = clamp01(t * k0); const k = e * (0.88 + h[i] * 0.24); o[0] = mix(A[0], B[0], t) * k; o[1] = mix(A[1], B[1], t) * k; o[2] = mix(A[2], B[2], t) * k; o[3] = f[i] * 0.8 + lift; o[4] = 0.95;
  }, 2.2);
};
// 결이 흐르는 대리석 판: 굵은 줄기는 끊겼다 이어지고, 사이에 실금과 구름이 깔린다
function stone({ size, nx, ny, base, grout, vein, gap = 2, amt = 1, thin = 1, cloud = 0.12, rough = 0.12, seed = 5, bump = 0.4, vary = 0.04, flow = 0 }) {
  return () => {
    const n = TEX_OPT.size, gp = Math.max(1, gap * n / 512), r = rng(seed), C = hexRgb(base), G = hexRgb(grout), V = hexRgb(vein), tw = n / nx, th = n / ny, cell = Array.from({ length: nx * ny }, () => [1 - vary / 2 + r() * vary, (r() * n) | 0, (r() * n) | 0, r() < 0.5]);
    const a = fbm(n, 2, 4, seed), b = fbm(n, 3, n < 512 ? 4 : 5, seed + 7), c = fbm(n, 3, 3, seed + 13), d = fbm(n, 6, n < 512 ? 4 : 5, seed + 21);
    return bake(n, size, (i, x, y, o) => {
      const tx = (x / tw) | 0, ty = (y / th) | 0, q = cell[ty * nx + tx], fx = x - tx * tw, fy = y - ty * th; if (Math.min(fx, fy) < gp) { o[0] = G[0]; o[1] = G[1]; o[2] = G[2]; o[3] = 0; o[4] = 0.7; return; }
      const X = q[3] ? n - 1 - x : x, u = (X + y + q[1]) % n, v = (y + q[2]) % n, j = v * n + u, m = ((y + q[2]) % n) * n + ((X + q[1]) % n);
      const w1 = flow ? Math.abs(Math.sin((u / n * 2 + (a[j] - 0.5) * flow + (d[m] - 0.5) * 0.12) * Math.PI)) * 0.3 : Math.abs(a[j] - 0.5 + (d[m] - 0.5) * 0.09), w2 = Math.abs(b[j] - 0.5 + (d[m] - 0.5) * 0.1), fade = clamp01((c[m] - 0.36) * 3.6), fade2 = clamp01((c[j] - 0.46) * 5);
      const k1 = Math.exp(-w1 * 120 / thin) * fade, k2 = Math.exp(-w2 * 210 / thin) * 0.6 * fade2, halo = Math.exp(-w1 * 20) * 0.07 * fade, cl = clamp01(d[j] - 0.45) * cloud * 2, t = clamp01((k1 + k2 + halo + cl) * amt);
      o[0] = mix(C[0], V[0], t) * q[0]; o[1] = mix(C[1], V[1], t) * q[0]; o[2] = mix(C[2], V[2], t) * q[0]; o[3] = 1; o[4] = rough + t * 0.1 + (d[m] - 0.5) * 0.05;
    }, bump);
  };
}
const concrete = (col, seed, rough = 0.8, joints = 0, pits = 1) => () => { const n = TEX_OPT.size, jw = Math.max(1, n >> 8), a = fbm(n, 4, n < 512 ? 5 : 6, seed), b = noise(n, Math.min(n, 128), seed + 3), C = hexRgb(col); return bake(n, [3, 3], (i, x, y, o) => { let k = 0.92 + a[i] * 0.14 + (b[i] - 0.5) * 0.05; const pit = pits && b[i] > 0.93 && a[i] > 0.5 ? 0.86 : 1; const j = joints && (x < jw || y < jw); if (j) k *= 0.7; o[0] = C[0] * k * pit; o[1] = C[1] * k * pit; o[2] = C[2] * k * pit; o[3] = j ? 0 : a[i] * 0.4 + b[i] * 0.05 + (pit < 1 ? 0 : 0.3); o[4] = rough + (a[i] - 0.5) * 0.25; }, 1.1); };
const weave = (seed) => () => { const n = 256, f = noise(n, 128, seed), g = fbm(n, 8, 3, seed + 1); return bake(n, [0.25, 0.25], (i, x, y, o) => { const w = ((x >> 2) + (y >> 2)) % 2, k = 0.8 + f[i] * 0.16 + w * 0.07 + (g[i] - 0.5) * 0.12; o[0] = o[1] = o[2] = 255 * k; o[3] = w * 0.5 + f[i] * 0.5; o[4] = 0.95; }, 1.8); };
const leather = (seed) => () => { const n = 256, a = fbm(n, 20, 3, seed), b = fbm(n, 5, 3, seed + 4); return bake(n, [0.5, 0.5], (i, x, y, o) => { const cr = Math.abs(a[i] - 0.5) < 0.035 ? 0 : 1, k = 0.88 + b[i] * 0.16 - (1 - cr) * 0.1; o[0] = o[1] = o[2] = 255 * k; o[3] = cr * 0.6 + a[i] * 0.4; o[4] = 0.42 + b[i] * 0.2 + (1 - cr) * 0.2; }, 1.3); };
const brushed = (seed) => () => { const n = 256, a = noise(n, 256, seed), b = fbm(n, 4, 3, seed); return bake(n, [0.6, 0.6], (i, x, y, o) => { const mx = Math.abs(((x + 128) % 256) - 128) / 14, m0 = mx | 0, s = a[y * n + m0] + (a[y * n + m0 + 1] - a[y * n + m0]) * (mx - m0), k = 0.9 + s * 0.1; o[0] = o[1] = o[2] = 255 * k; o[3] = s; o[4] = 0.75 + s * 0.35 + (b[i] - 0.5) * 0.2; }, 0.35); };
const woodGrain = (seed) => () => { const n = TEX_OPT.size, half = n >> 1, a = fbm(n, 4, n < 512 ? 4 : 5, seed), b = noise(n, Math.min(n, 128), seed + 2); return bake(n, [1.2, 0.6], (i, x, y, o) => { const mx = Math.abs(((x + half) % n) - half), w = a[y * n + (mx >> 2)], ring = Math.sin((w * 9 + y / n * 14) * Math.PI) * 0.5 + 0.5, f = b[((y * 2) % n) * n + (mx >> 3)]; const k = 0.74 + ring * 0.16 + f * 0.14; o[0] = 255 * k; o[1] = 254 * k; o[2] = 253 * k; o[3] = ring * 0.4 + f * 0.3; o[4] = 0.75 + f * 0.35; }, 0.7); };
const brick = () => () => { const n = TEX_OPT.size, gp = 5 * n / 512, r = rng(8), rows = 12, cols = 4, f = noise(n, Math.min(n, 128), 4), g = fbm(n, 8, 4, 6), cell = Array.from({ length: rows * cols }, () => 0.8 + r() * 0.35); return bake(n, [1, 1], (i, x, y, o) => { const rh = n / rows, cw = n / cols, ry = (y / rh) | 0, xx = (x + (ry % 2) * cw / 2) % n, cx = (xx / cw) | 0, e = y - ry * rh < gp || xx - cx * cw < gp; const k = e ? 0.9 + f[i] * 0.2 : cell[ry * cols + cx] * (0.85 + g[i] * 0.3); o[0] = (e ? 118 : 58) * k; o[1] = (e ? 119 : 59) * k; o[2] = (e ? 122 : 63) * k; o[3] = e ? 0 : 0.8 + f[i] * 0.2; o[4] = 0.92; }, 2.4); };
const ceilGrid = () => () => { const n = TEX_OPT.size, e1 = 6 * n / 512, e2 = 10 * n / 512, f = noise(n, Math.min(n, 256), 2), g = noise(n, Math.min(n, 128), 9); return bake(n, [1.2, 1.2], (i, x, y, o) => { const h = n / 2, e = x % h < e1 || y % h < e1, ed = x % h < e2 || y % h < e2; const hole = g[i] > 0.86 && !ed; const k = e ? 0.97 : ed ? 0.78 : 0.93 + f[i] * 0.05 - (hole ? 0.18 : 0); o[0] = 243 * k; o[1] = 244 * k; o[2] = 246 * k; o[3] = e ? 1 : ed ? 0 : 0.6 - (hole ? 0.4 : 0) + f[i] * 0.1; o[4] = 0.95; }, 1.4); };
const grass = () => () => { const n = TEX_OPT.size, a = fbm(n, 6, 4, 3), b = noise(n, Math.min(n, 256), 5), c = noise(n, Math.min(n, 128), 7); return bake(n, [1.5, 1.5], (i, x, y, o) => { const t = a[i] * 0.5 + b[i] * 0.5, k = 0.6 + c[i] * 0.6; o[0] = mix(46, 104, t) * k; o[1] = mix(78, 138, t) * k; o[2] = mix(30, 52, t) * k; o[3] = b[i]; o[4] = 0.98; }, 2.5); };

export const TEX = {
  marble: stone({ size: [2.4, 2.4], nx: 3, ny: 3, base: '#cdced1', grout: '#96989d', vein: '#666a71', amt: 0.85, thin: 1.7, cloud: 0.55, rough: 0.12, seed: 5 }),
  marbleDark: stone({ size: [2, 2], nx: 2, ny: 2, base: '#1c1d20', grout: '#45474c', vein: '#dfe2e6', amt: 0.85, thin: 1.5, cloud: 0.1, rough: 0.13, seed: 23, flow: 2.6 }),
  marbleGreen: stone({ size: [3.3, 3.3], nx: 2, ny: 1, base: '#1a1b1e', grout: '#8d9197', vein: '#f3f5f7', amt: 1, thin: 1.25, cloud: 0.1, rough: 0.1, seed: 37, bump: 0.2 }),
  terrazzo: () => { const n = TEX_OPT.size, r = rng(4), c = makeCanvas(n), g = c.getContext('2d', CPU); if (n !== 512) g.scale(n / 512, n / 512); g.fillStyle = '#b4b5b7'; g.fillRect(0, 0, 512, 512); const cols = ['#8b8c8f', '#e6e3dc', '#4a4b4f', '#9d9a94', '#cfcac0', '#6f7270']; for (let i = 0; i < 1700; i++) { const x = r() * 512, y = r() * 512, s = 1.5 + r() * 5.5; g.fillStyle = cols[(r() * cols.length) | 0]; for (const [dx, dy] of [[0, 0], [512, 0], [0, 512], [-512, 0], [0, -512]]) { g.beginPath(); g.ellipse(x + dx, y + dy, s, s * (0.5 + r() * 0.4), r() * 3, 0, 7); g.fill(); } } return { map: toTexture(c, true, [1, 1]) }; },
  tileWhite: tiles({ size: [0.9, 0.9], nx: 3, ny: 3, base: '#dcdde0', grout: '#96989d', gap: 4, rough: 0.26, vary: 0.07, speck: 0.06 }),
  tileWall: tiles({ size: [1.2, 1.2], nx: 4, ny: 8, base: '#f0f1f3', grout: '#b7b9be', gap: 4, rough: 0.1, vary: 0.05, offset: 0.5, bump: 2.2 }),
  tileGreen: tiles({ size: [1.2, 1.2], nx: 4, ny: 8, base: '#26372f', grout: '#8d958f', gap: 4, rough: 0.08, vary: 0.4, offset: 0.5, bump: 2.6, seed: 71 }),
  tileBlack: tiles({ size: [1.2, 1.2], nx: 2, ny: 2, base: '#2b2c30', grout: '#63656b', gap: 4, rough: 0.22, vary: 0.14, speck: 0.1, seed: 87, bump: 1.4 }),
  tileGrey: tiles({ size: [1.2, 1.2], nx: 2, ny: 2, base: '#8c8e92', grout: '#606268', gap: 4, rough: 0.3, vary: 0.08, speck: 0.12, seed: 52 }),
  tileCheck: () => { const n = TEX_OPT.size, c = makeCanvas(n), g = c.getContext('2d', CPU), r = rng(31); if (n !== 512) g.scale(n / 512, n / 512); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const w = (x + y) % 2; g.save(); g.beginPath(); g.rect(x * 128, y * 128, 128, 128); g.clip(); g.fillStyle = w ? '#e6e6e4' : '#b4b9bb'; g.fillRect(x * 128, y * 128, 128, 128); g.lineCap = 'round'; for (let i = 0; i < 5; i++) { g.strokeStyle = w ? `rgba(110,113,120,${0.12 + r() * 0.3})` : `rgba(225,228,233,${0.12 + r() * 0.35})`; g.lineWidth = 0.6 + r() * 1.6; let px = x * 128 + r() * 128, py = y * 128 - 4; g.beginPath(); g.moveTo(px, py); while (py < y * 128 + 136) { px += (r() - 0.42) * 26; py += 8 + r() * 16; g.lineTo(px, py); } g.stroke(); } g.restore(); g.strokeStyle = '#8c8e93'; g.lineWidth = 2; g.strokeRect(x * 128, y * 128, 128, 128); } return { map: toTexture(c, true, [1.6, 1.6]) }; },
  raised: tiles({ size: [1.2, 1.2], nx: 2, ny: 2, base: '#cfd1d5', grout: '#5d6066', gap: 5, rough: 0.36, vary: 0.04, speck: 0.16, seed: 91 }),
  wood: planks({ size: [2.4, 1.2], rows: 8, len: 2, a: '#aa9b88', b: '#bbad9a', seed: 7, rough: 0.4, dark: 0.22 }),
  woodDark: planks({ size: [2.4, 1.2], rows: 8, len: 2, a: '#4d4239', b: '#6b5d50', seed: 19, rough: 0.33, dark: 0.3 }),
  deck: planks({ size: [2.4, 1.2], rows: 9, len: 1, a: '#8f7d69', b: '#a8947c', seed: 29, rough: 0.7, gap: 4, dark: 0.2, bump: 3 }),
  carpetGrey: carpet('#55575b', '#74777c', 3, 'tile'), carpetNavy: carpet('#3c4048', '#565c67', 13, 'plank'), carpetWine: carpet('#463f41', '#605759', 23, 'plank'), carpetGreen: carpet('#454a47', '#636965', 43, 'herring'), carpetWarm: carpet('#9a9284', '#b6aea0', 53, 'plank'), carpetEmerald: carpet('#25382f', '#435a4e', 63, 'plank'), carpetOlive: carpet('#4b4c42', '#6a6a5d', 73, 'plank'), carpetTeal: carpet('#434d51', '#606c71', 83, 'herring'), carpetSlate: carpet('#4b5057', '#696f77', 93, 'tile'),
  concrete: concrete('#a6a7a9', 3, 0.85), concreteFloor: concrete('#8c8e91', 8, 0.5, 1), epoxy: concrete('#84898e', 12, 0.24, 0, 0), asphalt: concrete('#48494d', 15, 0.95), pavement: tiles({ size: [1.5, 1.5], nx: 4, ny: 4, base: '#a3a4a7', grout: '#707276', gap: 5, rough: 0.8, vary: 0.2, speck: 0.15, seed: 61, bump: 1.6 }),
  plaster: plaster('#ffffff'), brick: brick(), ceilGrid: ceilGrid(), grass: grass(),
  weave: weave(5), leather: leather(6), brushed: brushed(4), woodGrain: woodGrain(9),
};

/* ---------- 잎사귀 (투명 그림) ---------- */
function leafSheet(draw, n = 512) { return () => { const m = Math.min(n, TEX_OPT.size), c = makeCanvas(m), g = c.getContext('2d', CPU); if (m !== n) g.scale(m / n, m / n); draw(g, n, rng(n + draw.length * 7)); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = TEX_OPT.lite ? 2 : 4; return { map: t }; }; }
function oneLeaf(g, x, y, len, wid, ang, col, vein) { g.save(); g.translate(x, y); g.rotate(ang); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(wid, -len * 0.25, wid * 0.85, -len * 0.7, 0, -len); g.bezierCurveTo(-wid * 0.85, -len * 0.7, -wid, -len * 0.25, 0, 0); g.fill(); g.fillStyle = 'rgba(255,255,255,.10)'; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(wid, -len * 0.25, wid * 0.85, -len * 0.7, 0, -len); g.fill(); g.strokeStyle = vein; g.lineWidth = Math.max(1, len * 0.02); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.92); for (let i = 1; i < 6; i++) { const v = -len * i / 6.6, w = wid * 0.55 * Math.sin(i / 6 * Math.PI); g.moveTo(0, v); g.lineTo(w, v - len * 0.08); g.moveTo(0, v); g.lineTo(-w, v - len * 0.08); } g.stroke(); g.restore(); }
const green = (r, a = 0) => { const h = 95 + r() * 32 + a, s = 26 + r() * 20, l = 20 + r() * 20; return `hsl(${h} ${s}% ${l}%)`; };
export const LEAF = {
  // 관엽식물 잎 한 장
  leafBig: leafSheet((g, n, r) => { oneLeaf(g, n / 2, n * 0.99, n * 0.96, n * 0.4, 0, '#3c6b3a', '#7fa56c'); }, 256),
  // 떨기나무 덩어리
  leafBush: leafSheet((g, n, r) => { for (let i = 0; i < 420; i++) { const a = r() * 7, d = Math.sqrt(r()) * n * 0.42; oneLeaf(g, n / 2 + Math.cos(a) * d, n / 2 + Math.sin(a) * d + 14, 34 + r() * 26, 9 + r() * 6, r() * 7, green(r), 'rgba(200,220,170,.25)'); } }),
  leafTree: leafSheet((g, n, r) => { for (let i = 0; i < 620; i++) { const a = r() * 7, d = Math.pow(r(), 0.6) * n * 0.45; oneLeaf(g, n / 2 + Math.cos(a) * d, n / 2 + Math.sin(a) * d + 10, 22 + r() * 20, 7 + r() * 5, r() * 7, green(r, -8), 'rgba(210,225,170,.2)'); } }),
  leafGrass: leafSheet((g, n, r) => { for (let i = 0; i < 90; i++) { const x = r() * n, h = n * (0.35 + r() * 0.6), b = (r() - 0.5) * 90; g.strokeStyle = green(r, -10); g.lineWidth = 4 + r() * 5; g.beginPath(); g.moveTo(x, n); g.quadraticCurveTo(x, n - h * 0.6, x + b, n - h); g.stroke(); } }, 256),
  leafFlower: leafSheet((g, n, r) => { for (let i = 0; i < 120; i++) { const a = r() * 7, d = Math.sqrt(r()) * n * 0.42; oneLeaf(g, n / 2 + Math.cos(a) * d, n / 2 + Math.sin(a) * d + 10, 40 + r() * 20, 10, r() * 7, green(r), 'rgba(200,220,170,.25)'); } const cs = ['#e9e4f4', '#d9a7c1', '#f0d9a2', '#c7b3e0', '#e8b7a8']; for (let i = 0; i < 46; i++) { const a = r() * 7, d = Math.sqrt(r()) * n * 0.38, x = n / 2 + Math.cos(a) * d, y = n / 2 + Math.sin(a) * d, s = 9 + r() * 8; g.fillStyle = cs[(r() * cs.length) | 0]; for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(x + Math.cos(k * 1.257) * s * 0.7, y + Math.sin(k * 1.257) * s * 0.7, s * 0.62, s * 0.45, k * 1.257, 0, 7); g.fill(); } g.fillStyle = '#d9a63a'; g.beginPath(); g.arc(x, y, s * 0.32, 0, 7); g.fill(); } }),
};
