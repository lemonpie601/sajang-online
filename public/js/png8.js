// 투명도가 있는 그림을 256색 PNG로 만든다. 사파리는 WEBP로 저장하지 못해서, 그냥 PNG로 두면 용량을 맞추느라 그림을 절반 가까이 줄여야 했다.
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const part = (name, data) => { const b = new Uint8Array(12 + data.length), v = new DataView(b.buffer); v.setUint32(0, data.length); for (let i = 0; i < 4; i++) b[4 + i] = name.charCodeAt(i); b.set(data, 8); v.setUint32(8 + data.length, crc(b.subarray(4, 8 + data.length))); return b; };
export const canPng8 = () => typeof CompressionStream === 'function';

// 비슷한 색끼리 상자로 묶어 가르고(중앙값 자르기), 가까운 색의 평균으로 두 번 다듬는다. 색은 [빨강, 초록, 파랑, 투명도]
function palette(d, max) {
  const bins = new Map(); for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (a < 6) continue; const k = ((d[i] >> 3) << 15) | ((d[i + 1] >> 3) << 10) | ((d[i + 2] >> 3) << 5) | (a >> 3); let b = bins.get(k); if (!b) bins.set(k, (b = [0, 0, 0, 0, 0])); b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3] += a; b[4]++; }
  const pts = [...bins.values()].map((b) => [b[0] / b[4], b[1] / b[4], b[2] / b[4], b[3] / b[4], Math.sqrt(b[4]) + b[4] * 0.02]); if (!pts.length) return [[0, 0, 0, 0]];
  const wrap = (list) => { let best = 0, ax = 0, w = 0; for (const p of list) w += p[4]; for (let c = 0; c < 4; c++) { let m = 0, v = 0; for (const p of list) m += p[c] * p[4]; m /= w; for (const p of list) v += (p[c] - m) ** 2 * p[4]; if (v > best) { best = v; ax = c; } } return { list, best, ax }; };
  const boxes = [wrap(pts)]; while (boxes.length < max) { let n = 0; for (let i = 1; i < boxes.length; i++) if (boxes[i].best > boxes[n].best) n = i; const b = boxes[n]; if (b.list.length < 2 || !b.best) break; b.list.sort((p, q) => p[b.ax] - q[b.ax]); let w = 0, m = 0; for (const p of b.list) { w += p[4]; m += p[b.ax] * p[4]; } m /= w; let cut = b.list.findIndex((p) => p[b.ax] > m); cut = Math.max(1, Math.min(b.list.length - 1, cut)); boxes.splice(n, 1, wrap(b.list.slice(0, cut)), wrap(b.list.slice(cut))); }
  const mean = (list) => { const s = [0, 0, 0, 0]; let w = 0; for (const p of list) { w += p[4]; for (let c = 0; c < 4; c++) s[c] += p[c] * p[4]; } return s.map((v) => v / w); }; let pal = boxes.map((b) => mean(b.list));
  for (let t = 0; t < 2; t++) { const g = pal.map(() => []); for (const p of pts) g[near(pal, p[0], p[1], p[2], p[3])].push(p); pal = pal.map((c, i) => (g[i].length ? mean(g[i]) : c)); } return pal;
}
function near(pal, r, g, b, a) { let n = 0, best = Infinity; for (let i = 0; i < pal.length; i++) { const p = pal[i], x = r - p[0], y = g - p[1], z = b - p[2], w = a - p[3], v = x * x * 2 + y * y * 4 + z * z * 3 + w * w * 5; if (v < best) { best = v; n = i; } } return n; }

export async function png8(canvas, colors = 256) {
  const w = canvas.width, h = canvas.height, d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, pal = [[0, 0, 0, 0], ...palette(d, colors - 1)], out = new Uint8Array((w + 1) * h), memo = new Map();
  // 남은 오차를 옆과 아래 점으로 넘겨 색의 경계가 띠처럼 보이지 않게 한다. 투명한 곳으로는 넘기지 않는다
  let now = new Float32Array((w + 2) * 4), next = new Float32Array((w + 2) * 4); const c = [0, 0, 0, 0];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, e = (x + 1) * 4, a = d[i + 3]; if (a < 6) continue; for (let k = 0; k < 4; k++) c[k] = Math.max(0, Math.min(255, d[i + k] + now[e + k] * 0.8)); if (a > 249) c[3] = 255;
      const key = ((c[0] >> 2) << 18) | ((c[1] >> 2) << 12) | ((c[2] >> 2) << 6) | (c[3] >> 2); let n = memo.get(key); if (n === undefined) memo.set(key, (n = near(pal, c[0], c[1], c[2], c[3]))); out[y * (w + 1) + x + 1] = n; const p = pal[n];
      for (let k = 0; k < 4; k++) { const r = Math.max(-40, Math.min(40, c[k] - p[k])) / 16; now[e + 4 + k] += r * 7; next[e - 4 + k] += r * 3; next[e + k] += r * 5; next[e + 4 + k] += r; }
    } [now, next] = [next, now]; next.fill(0);
  }
  const head = new Uint8Array(13), v = new DataView(head.buffer); v.setUint32(0, w); v.setUint32(4, h); head[8] = 8; head[9] = 3; const zip = new Uint8Array(await new Response(new Blob([out]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('PLTE', Uint8Array.from(pal.flatMap((p) => p.slice(0, 3).map(Math.round)))), part('tRNS', Uint8Array.from(pal.map((p) => Math.round(p[3])))), part('IDAT', zip), part('IEND', new Uint8Array(0))], { type: 'image/png' });
}
