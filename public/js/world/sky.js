// 창밖과 옥상에서 보이는 하늘, 도시. 시간에 따라 낮/노을/밤.
import * as THREE from 'three';
import { makeCanvas, rng } from './textures.js';
const PAL = {
  day: { top: '#4f8fd6', mid: '#a9cdec', low: '#e9eef0', city: ['#c9cdd0', '#d3c6b4', '#b7c2cc', '#a7a9ab'], win: '#6f8596', lit: 0.04, stars: 0 },
  dusk: { top: '#3b4a86', mid: '#d98a6a', low: '#f6cf9a', city: ['#6d6580', '#554f6b', '#7d6f80', '#48445c'], win: '#ffd38a', lit: 0.4, stars: 0.2 },
  night: { top: '#0a1230', mid: '#22315f', low: '#565a80', city: ['#c4cbe4', '#a4acc8', '#dde2f0', '#8b93ae'], wall: '#4a4f63', win: '#ffdc9c', lit: 0.5, stars: 1 },
};
export function phase(h) { return h >= 19 || h < 6 ? 'night' : h >= 17 || h < 7 ? 'dusk' : 'day'; }
export class Sky {
  constructor(scene) { this.group = new THREE.Group(); scene.add(this.group); this.cache = new Map(); this.key = ''; }
  // up: 지금 층이 땅에서 몇 m 위인지
  set(ph, up, visible = true) {
    this.group.visible = visible; const key = ph; this.group.position.y = -up; if (key === this.key) return; this.key = key; for (const c of [...this.group.children]) this.group.remove(c); if (!this.cache.has(ph)) this.cache.set(ph, this.make(PAL[ph])); this.group.add(...this.cache.get(ph));
  }
  make(p) {
    const n = 1024, c = makeCanvas(n, 512), g = c.getContext('2d'), r = rng(12), gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, p.top); gr.addColorStop(0.36, p.mid); gr.addColorStop(0.52, p.low); gr.addColorStop(1, p.low); g.fillStyle = gr; g.fillRect(0, 0, n, 512);
    const SP = [], SC = []; if (p.stars) for (let i = 0; i < 420; i++) { const k = (0.3 + r() * 0.7) * p.stars, q = r() < 0.08 ? 1 : 0.75, u = r() * Math.PI * 2, v = (1 - r() * 210 / 256) * Math.PI / 2; SP.push(Math.cos(v) * Math.sin(u) * 176, Math.sin(v) * 176 - 4, Math.cos(v) * Math.cos(u) * 176); SC.push(k * q, k * q, k * q); }
    for (let i = 0; i < 22; i++) { const x = r() * n, y = 90 + r() * 120, s = 24 + r() * 50; for (let k = 0; k < 14; k++) { const dx = (r() - 0.5) * s * 3.4, dy = (r() - 0.5) * s * 0.36, q = s * (0.22 + r() * 0.3), rg = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, q), a = p.stars > 0.5 ? 0.07 : 0.24; rg.addColorStop(0, `rgba(255,255,255,${a})`); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; for (const w of [-n, 0, n]) g.setTransform(1, 0, 0, 0.55, w, y * 0.45), g.fillRect(x + dx - q, y + dy - q, q * 2, q * 2); g.setTransform(1, 0, 0, 1, 0, 0); } }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const dome = new THREE.Mesh(new THREE.SphereGeometry(180, 40, 20), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, toneMapped: false, depthWrite: false })); dome.position.y = -4; dome.renderOrder = -10;
    // 건물 숲: 상자마다 창문 그림
    // 네 가지 외벽(격자창, 띠창, 세로창, 유리벽)을 한 그림에 나눠 담는다
    const wc = makeCanvas(512), w = wc.getContext('2d'); w.fillStyle = p.wall || '#fff'; w.fillRect(0, 0, 512, 512); const dim = p.stars > 0.5 ? '#232a40' : p.stars ? '#6a6480' : '#8496a5'; for (let k = 0; k < 4; k++) { const ox = k * 128; if (k === 3) { w.fillStyle = p.stars > 0.5 ? '#39405a' : '#a9bfce'; w.fillRect(ox, 0, 128, 512); } for (let y = 0; y < 32; y++) for (let x = 0; x < 8; x++) { w.fillStyle = r() < p.lit * (k === 1 ? 0.7 : 1) ? (p.wall && r() < 0.3 ? '#eef3ff' : p.win) : dim; w.globalAlpha = p.wall ? 0.4 + r() * 0.6 : 0.75 + r() * 0.25; const [a, b, c2, d] = [[4, 4, 8, 8], [0, 5, 16, 7], [5, 1, 6, 14], [1, 1, 14, 14]][k]; w.fillRect(ox + x * 16 + a, y * 16 + b, c2, d); } w.globalAlpha = 1; } const wt = new THREE.CanvasTexture(wc); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.colorSpace = THREE.SRGBColorSpace;
    let sty = 0; const P = [], U = [], C = [], col = new THREE.Color(); const box = (x, z, bw, bd, h, cc, s) => { const face = (a, b, len) => { const u0 = sty * 0.25, n1 = Math.max(1, Math.min(8, Math.round(len / 2.2))) / 32, u = u0 + n1, v = Math.round(h / 3.1) / 32, k = s; for (const [q, m, n2] of [[a, u0, 0], [b, u, 0], [b, u, v], [a, u0, 0], [b, u, v], [a, u0, v]]) { P.push(q[0], n2 ? h : 0, q[1]); U.push(m, n2); col.set(cc).multiplyScalar(k); C.push(col.r, col.g, col.b); } }; const a = [x - bw / 2, z + bd / 2], b = [x + bw / 2, z + bd / 2], c2 = [x + bw / 2, z - bd / 2], d = [x - bw / 2, z - bd / 2]; face(a, b, bw); s *= 0.86; face(b, c2, bd); s /= 0.86; face(c2, d, bw); s *= 0.92; face(d, a, bd); for (const q of [a, b, c2, a, c2, d]) { P.push(q[0], h, q[1]); U.push(0.001, 0.001); C.push(col.r, col.g, col.b); } };
    for (let i = 0; i < 130; i++) { const a = r() * Math.PI * 2, R = 44 + Math.pow(r(), 0.8) * 90, x = Math.sin(a) * R, z = Math.cos(a) * R; if (z > 0 && z < 45 && Math.abs(x) < 60 && R < 46) continue; sty = (r() * 4) | 0; box(x, z, 9 + r() * 12, 9 + r() * 12, (R < 60 ? 8 : 10) + r() * (R < 60 ? 14 : 38), p.city[(r() * 4) | 0], 0.85 + r() * 0.3); }
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g2.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g2.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); const city = new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ map: wt, vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
    // 건물 자리는 비워 둔다. 안 그러면 1층 계단실 아래로 땅이 보인다
    const gs = new THREE.Shape(Array.from({ length: 40 }, (_, i) => new THREE.Vector2(Math.cos(i * Math.PI / 20) * 170, Math.sin(i * Math.PI / 20) * 170))); gs.holes.push(new THREE.Path([[-17.1, -11.1], [-17.1, 11.1], [17.1, 11.1], [17.1, -11.1]].map(([x, z]) => new THREE.Vector2(x, z))));
    const ground = new THREE.Mesh(new THREE.ShapeGeometry(gs), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.wall ? '#262a38' : p.city[3]).multiplyScalar(0.7), toneMapped: false })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.3; if (!p.stars) return [dome, city, ground];
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(SP, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(SC, 3)); const st = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.8, sizeAttenuation: false, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false })); st.renderOrder = -9; return [dome, st, city, ground];
  }
}
