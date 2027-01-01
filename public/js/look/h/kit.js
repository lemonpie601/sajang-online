// 만지는 구경거리들이 함께 쓰는 그리기 도우미. 단위 m, 회전체의 옆모습만 mm
import * as THREE from 'three';
import { KIT } from '../../world/props_a.js';
import { rng, makeCanvas } from '../../world/textures.js';
const { txt, fill, oval, rr, cb, turned, once } = KIT, PI = Math.PI, TAU = PI * 2, HP = PI / 2, V3 = THREE.Vector3;
export { THREE, txt, fill, oval, rr, cb, turned, once, rng, makeCanvas, PI, TAU, HP, V3 };
export const BLACK = 'gloss:#17181b', DARK = 'paint:#1d1e21', RED = 'gloss:#c8352c', BRASS = 'metal:#c9a24e', STEEL = 'metal:#b9bdc4', WHITE = 'gloss:#e9e7e0';
export const mix = (a, b, t) => a + (b - a) * t, lim = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), sm = (v) => { v = lim(v); return v * v * (3 - 2 * v); }, mod = (a, n) => ((a % n) + n) % n;
// 물건 밑에 미리 그려 두는 그늘(그림판의 점 단위)
export const shade = (g, x, y, rx, ry = rx, a = 0.4, rot = 0) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(rx, ry); const v = g.createRadialGradient(0, 0, 0.35, 0, 0, 1); v.addColorStop(0, `rgba(20,20,26,${a})`); v.addColorStop(1, 'rgba(20,20,26,0)'); g.fillStyle = v; g.fillRect(-1, -1, 2, 2); g.restore(); };
export const line = (g, p, col, w, close) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); g.stroke(); };
// 떨리는 손으로 그은 줄
export const pen = (g, p, col, w, r, close) => { for (let k = 0; k < 2; k++) { const l = []; (close ? [...p, p[0]] : p).forEach(([x, y], i, a) => { if (i) { const [u, v] = a[i - 1], n = Math.max(2, Math.hypot(x - u, y - v) / 26 | 0); for (let q = 1; q < n; q++) l.push([mix(u, x, q / n) + (r() - 0.5) * 2.4, mix(v, y, q / n) + (r() - 0.5) * 2.4]); } l.push([x + (r() - 0.5) * 2, y + (r() - 0.5) * 2]); }); line(g, l, col, w * (k ? 0.55 : 1)); } };
// 면 수를 줄이지 않는 회전체. pts 는 [반지름, 높이] mm
export const spin = (b, m, key, pts, seg, x = 0, y = 0, z = 0, o = {}) => b.geo(m, once('h:' + key + seg, () => turned(pts.map(([r, h]) => [r / 1000, h / 1000]), seg)), new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), new V3(o.s || 1, o.s || 1, o.s || 1)));
// 받침 접시와 잔. 안은 비어 있다. 커피는 따로 붓는다
export const SAUCER = [[0, 0], [34, 0], [37, 2], [62, 8], [63, 10], [36, 5], [0, 4.5]], CUP = [[0, 0], [22, 0], [24, 3], [33, 18], [38, 40], [39, 55], [37.6, 55], [36, 40], [30, 18], [0, 12]];
export const cup = (b, col = WHITE) => { spin(b, col, 'cof', CUP, 26); b.tube(col, [[0.036, 0.043, 0], [0.05, 0.045, 0], [0.057, 0.035, 0], [0.05, 0.022, 0], [0.034, 0.019, 0]], 0.0036, { seg: 6, n: 14 }); };
// 둥근 그릇의 부딪히는 모양: 바닥 하나와 벽 n 장. r 안쪽 반지름, h 높이, t 두께, y 밑면
export const tub = (r, h, t = 0.006, n = 10, base = 0.006) => ({ h, parts: [{ cyl: [r + t, base], at: [0, 0, 0] }, ...Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return { box: [2 * (r + t) * Math.tan(PI / n), h, t], at: [Math.sin(a) * (r + t / 2), 0, Math.cos(a) * (r + t / 2)], ry: a }; })] });
// 종이 한 장의 바탕: 가장자리가 살짝 어둡다
export const paper = (g, W, H, col = '#f7f5ef') => { fill(g, col, 0, 0, W, H); g.strokeStyle = 'rgba(70,60,40,.12)'; g.lineWidth = Math.max(1, W * 0.006); g.strokeRect(0, 0, W, H); };
