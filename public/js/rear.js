// 올린 그림이 보는 쪽 짐작하기와, 뒷모습 그림이 없을 때 쓸 뒷면 만들기.
// 뒷면은 앞 그림의 윤곽을 그대로 두고, 가장자리 색(머리카락, 소매)을 안쪽으로 채워 얼굴과 앞섶이 없는 판으로 만든다.
import { SPRITES } from './shared.js';
const KEYS = Object.keys(SPRITES), mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, size = (i) => [i.naturalWidth || i.width, i.naturalHeight || i.height];
// 동작마다 그림이 보는 쪽을 한 글자로 적은 줄. l 왼쪽, f 정면, r 오른쪽, - 아직 안 고름
export const dirOf = (s, k) => { const c = typeof s === 'string' ? s[KEYS.indexOf(k)] : ''; return c && c !== '-' ? c : ''; };
export const setDir = (s, k, v) => KEYS.map((q) => (q === k ? v : dirOf(s, q)) || '-').join('');
export const DIR_RE = /^[lfr-]{1,24}$/;

// 동작마다 올린 그림의 개별 크기(40~180%)와 좌우/위아래 위치(-80~80)를 한 줄 문자열로 저장한다
export const ADJ_RE = /^([a-z0-9]{2,10}:\d{2,3},-?\d{1,3},-?\d{1,3}(;|$))*$/;
export const DEF_ADJ = Object.freeze({ s: 100, x: 0, y: 0 });
const clamp = (v, lo, hi, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def; };
export function parseAdj(str) {
  const out = {};
  if (typeof str !== 'string' || !str || str.length > 360 || !ADJ_RE.test(str)) return out;
  for (const part of str.split(';')) {
    if (!part) continue;
    const [k, vals] = part.split(':');
    if (!KEYS.includes(k) || !vals) continue;
    const [s, x, y] = vals.split(',');
    const a = { s: clamp(s, 40, 180, 100), x: clamp(x, -80, 80, 0), y: clamp(y, -80, 80, 0) };
    if (a.s !== 100 || a.x !== 0 || a.y !== 0) out[k] = a;
  }
  return out;
}
export function adjOf(str, k) { return parseAdj(str)[k] || DEF_ADJ; }
export function setAdj(str, k, val) {
  const map = parseAdj(str);
  if (KEYS.includes(k)) {
    const a = { s: clamp(val?.s, 40, 180, 100), x: clamp(val?.x, -80, 80, 0), y: clamp(val?.y, -80, 80, 0) };
    if (a.s === 100 && a.x === 0 && a.y === 0) delete map[k];
    else map[k] = a;
  }
  return KEYS.filter((q) => map[q]).map((q) => `${q}:${map[q].s},${map[q].x},${map[q].y}`).join(';');
}

const pixels = (img, H) => { const [w, h] = size(img), k = Math.min(1, H / h), c = mk(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, c.width, c.height); return { c, g, w: c.width, h: c.height, id: g.getImageData(0, 0, c.width, c.height) }; };
const skin = (r, g, b) => r > 185 && g > 130 && b > 100 && r > g + 8 && g > b + 3 && r - b < 110;
const seen = new WeakMap();
// 얼굴 살색이 머리 한가운데에서 어느 쪽으로 치우쳤는지로 짐작한다. 모르겠으면 빈 값
export function guessDir(img) {
  if (img.like) return guessDir(img.like); if (seen.has(img)) return seen.get(img); let v = ''; try {
    const { w, h, id } = pixels(img, 96), d = id.data; let y0 = h, y1 = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 60) { if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const end = y0 + (y1 - y0) * 0.46; let n = 0, sx = 0, m = 0, mx = 0, lo = w, hi = 0; for (let y = y0; y < end; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (d[i + 3] < 60) continue; m++; mx += x; if (x < lo) lo = x; if (x > hi) hi = x; if (skin(d[i], d[i + 1], d[i + 2])) { n++; sx += x; } }
    if (m && n > m * 0.05) { const o = (sx / n - mx / m) / Math.max(1, hi - lo); v = o < -0.055 ? 'l' : o > 0.055 ? 'r' : ''; } // 가운데면 모른다고 본다. 정면이라고 넘겨짚으면 옆걸음에서 뒤집히지 않아 거꾸로 걷는다
  } catch { /* 읽을 수 없는 그림 */ } seen.set(img, v); return v;
}

export function rearOf(img, tall = 560) {
  const [W0, H0] = size(img), K = Math.min(1, tall / H0), out = mk(Math.max(1, Math.round(W0 * K)), Math.max(1, Math.round(H0 * K))), o = out.getContext('2d'); o.imageSmoothingQuality = 'high'; o.drawImage(img, 0, 0, out.width, out.height);
  try {
    const { c, g, w, h, id } = pixels(img, tall > 560 ? 440 : 220), m0 = Math.max(1, h / 220), d = id.data, a = (x, y) => d[(y * w + x) * 4 + 3], rows = []; let y0 = h, y1 = 0;
    for (let y = 0; y < h; y++) { const spans = []; let s = -1; for (let x = 0; x <= w; x++) { const on = x < w && a(x, y) > 110; if (on && s < 0) s = x; if (!on && s >= 0) { if (x - s > 2) spans.push([s, x]); s = -1; } } rows.push(spans); if (spans.length) { y0 = Math.min(y0, y); y1 = y; } }
    const span = Math.max(1, y1 - y0), at = (x, y) => (y * w + x) * 4, isSkin = (i) => skin(d[i], d[i + 1], d[i + 2]), bright = (i) => d[i] > 214 && d[i + 1] > 214 && d[i + 2] > 214, dist = (p, i) => Math.abs(p[0] - d[i]) + Math.abs(p[1] - d[i + 1]) + Math.abs(p[2] - d[i + 2]);
    // 스티커의 흰 테두리 두께. 가장자리에서 흰색이 이어진 길이의 가운데값
    const rims = []; for (let y = y0; y <= y1; y++) for (const [s, e] of rows[y]) for (const [x0, v] of [[s, 1], [e - 1, -1]]) { let n = 0; while (n < 16 * m0 && x0 + n * v >= s && x0 + n * v < e && (bright(at(x0 + n * v, y)) || n < 1)) n++; rims.push(n); } rims.sort((p, q) => p - q); const mid = rims[rims.length >> 1] || 1, rim = mid >= 3 * m0 && mid < 15 * m0 ? mid + Math.round(m0) : Math.round(m0);
    // 가장 많이 쓰인 색 하나. 살색과 테두리는 뺀다
    const main = (a, b, inner = 0) => { const bin = new Map(); for (let y = Math.max(y0, a | 0); y < Math.min(y1, b); y++) for (const [s, e] of rows[y]) { const m = (e - s) * inner; for (let x = Math.ceil(s + rim + m); x < e - rim - m; x++) { const i = at(x, y); if (isSkin(i)) continue; const k = (d[i] >> 5) * 64 + (d[i + 1] >> 5) * 8 + (d[i + 2] >> 5), q = bin.get(k) || [0, 0, 0, 0]; q[0] += d[i]; q[1] += d[i + 1]; q[2] += d[i + 2]; q[3]++; bin.set(k, q); } } let best = null; for (const q of bin.values()) if (!best || q[3] > best[3]) best = q; return best ? [best[0] / best[3], best[1] / best[3], best[2] / best[3]] : null; };
    // 턱: 위쪽 절반에서 얼굴 살색이 넓게 나오는 마지막 줄. 없으면 폭이 확 좁아지는 줄
    const wide = (y) => rows[y].reduce((n, [s, e]) => n + e - s, 0); let neck = 0; for (let y = y0 + (span * 0.2 | 0); y < y0 + span * 0.62; y++) { let n = 0; for (const [s, e] of rows[y]) for (let x = s; x < e; x++) if (isSkin(at(x, y))) n++; if (n > wide(y) * 0.24) neck = y; else if (neck && y > neck + span * 0.05) break; }
    if (!neck) { let big = 0; for (let y = y0; y < y0 + span * 0.5; y++) big = Math.max(big, wide(y)); for (neck = y0 + (span * 0.24 | 0); neck < y0 + span * 0.55 && wide(neck) > big * 0.66;) neck++; } neck += Math.round(span * 0.015);
    const hair = main(y0, y0 + (neck - y0) * 0.6) || [60, 58, 64], hip = neck + (y1 - neck) * 0.58, coat = main(neck + 2, hip, 0.12) || hair, legs = main(hip, y1 - span * 0.05) || coat, shoe = main(y1 - span * 0.05, y1) || legs, ankle = y1 - span * 0.055;
    // 긴 머리: 목 아래에서도 양쪽 가장자리가 머리카락 색이면 그 줄까지 머리카락이 덮는다
    const long = rows.map((l, y) => { if (y < neck || y > hip || !l.length) return 0; let n = 0, m = 0; for (const [s, e] of [[l[0][0], 1], [l[l.length - 1][1] - 1, -1]].map(([x, v]) => [x + v * rim, v])) for (let q = 0; q < 6; q++) { const i = at(Math.max(0, Math.min(w - 1, s + q * e)), y); m++; if (dist(hair, i) < 90 && dist(hair, i) < dist(coat, i)) n++; } return n / m; }); let fall = neck; for (let y = neck; y < hip; y++) { let n = 0; for (let v = y; v < y + 6; v++) n += long[v] || 0; if (n / 6 < 0.55) break; fall = y; }
    const mix = (p, q, t) => p.map((v, n) => v * (1 - t) + q[n] * t), step = (y, at0, soft = 2) => Math.max(0, Math.min(1, (y - at0) / (soft * m0) + 0.5)), bare = legs !== coat && Math.abs(legs[0] - coat[0]) + Math.abs(legs[1] - coat[1]) + Math.abs(legs[2] - coat[2]) < 40;
    for (let y = y0; y <= y1; y++) { let base = mix(coat, bare ? coat : legs, step(y, hip)); base = mix(base, shoe, step(y, ankle)); const inHair = 1 - step(y, Math.max(neck, fall), 2.4), col = mix(base, hair, inHair), under = inHair < 0.5 && y < Math.max(neck, fall) + span * 0.03 ? 0.8 : 1; for (const [s, e] of rows[y]) for (let x = s + rim; x < e - rim; x++) { const t = (x - s) / (e - s), edge = Math.min(x - s - rim, e - rim - 1 - x), up = y - rim * 1.5 - 1 > 0 && a(x, Math.max(0, y - rim - 1)) > 110, strand = inHair > 0.5 ? 1 + 0.045 * Math.sin(x / m0 * 0.9 + Math.sin(y / m0 * 0.09) * 1.6) + (y - y0 > (neck - y0) * 0.24 && y - y0 < (neck - y0) * 0.36 ? 0.1 * Math.sin(t * Math.PI) : 0) : 1, sh = (edge < 1.5 * m0 || !up ? 0.72 : 1) * under * strand * (0.86 + 0.16 * Math.sin(t * Math.PI)), i = at(x, y); for (let n = 0; n < 3; n++) d[i + n] = Math.min(255, col[n] * sh); d[i + 3] = 255; } }
    g.putImageData(id, 0, 0); const line = mk(out.width, out.height), q = line.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, line.width, line.height); q.globalCompositeOperation = 'destination-in'; q.drawImage(img, 0, 0, line.width, line.height); o.clearRect(0, 0, out.width, out.height); o.drawImage(line, 0, 0);
  } catch { o.globalCompositeOperation = 'source-atop'; o.fillStyle = '#3a3b42'; o.fillRect(0, 0, out.width, out.height); } out.rear = true; return out;
}
