// 각설탕: 집어서 쌓고, 무너뜨리고, 커피에 빠뜨린다
import { hands } from '../hand.js';
import { BLACK, CUP, HP, PI, STEEL, TAU, WHITE, cup, fill, line, mod, oval, pen, rng, SAUCER, spin, tub, txt } from './kit.js';

const T = 0.74, U = 0.022, TOWER = [0.02, -0.06], BOWL = [0.215, -0.14], COF = [-0.215, -0.1], INK = '#27407a', PENR = '#c2392f';
const napkin = (g, W) => { fill(g, '#f7f5ef', 0, 0, W, W); for (let i = 0; i < 36; i++) for (const k of [0.02, 0.98]) { oval(g, 'rgba(120,115,100,.20)', W * (i + 0.5) / 36, W * k, W * 0.006); oval(g, 'rgba(120,115,100,.20)', W * k, W * (i + 0.5) / 36, W * 0.006); } fill(g, 'rgba(120,115,100,.13)', W * 0.498, 0, W * 0.006, W); };
const PEAK = [[0.14, 0.72], [0.23, 0.61], [0.31, 0.67], [0.41, 0.49], [0.47, 0.55], [0.63, 0.2], [0.71, 0.41], [0.77, 0.36], [0.91, 0.7]];
const DOODLE = [
  (g, W) => { const r = rng(3), S = (l) => l.map(([x, y]) => [x * W, y * W]); pen(g, S([[0.1, 0.12], [0.1, 0.8], [0.94, 0.8]]), INK, W * 0.009, r); pen(g, S(PEAK), INK, W * 0.011, r); pen(g, S([[0.63, 0.2], [0.63, 0.09]]), PENR, W * 0.008, r); pen(g, S([[0.63, 0.09], [0.71, 0.115], [0.63, 0.145]]), PENR, W * 0.008, r); ['1분기', '2분기', '3분기', '4분기'].forEach((t, i) => txt(g, t, W * (0.2 + i * 0.21), W * 0.87, W * 0.055, INK, { w: 600 })); txt(g, '야영 가능', W * 0.36, W * 0.755, W * 0.05, PENR, { w: 600 }); },
  (g, W) => { const r = rng(8), c = W * 0.5, y = W * 0.51, R = W * 0.31, at = (a, k = 1) => [c + Math.cos(a) * R * k, y + Math.sin(a) * R * k], arc = (k) => Array.from({ length: 30 }, (_, i) => at(i / 29 * TAU, k)); pen(g, arc(1), INK, W * 0.01, r); pen(g, arc(0.87), INK, W * 0.006, r); for (const a of [-1.25, -0.5, 1.1, 3.6]) pen(g, [at(0, 0), at(a, 0.99)], INK, W * 0.008, r); for (const [a, k] of [[1.5, 0.55], [2.1, 0.7], [2.7, 0.4], [4, 0.6], [4.5, 0.4], [0.4, 0.5]]) { const [u, v] = at(a, k); oval(g, 'rgba(194,57,47,.55)', u, v, W * 0.03); } txt(g, '회의 45%', W * 0.2, W * 0.9, W * 0.06, INK, { w: 700 }); txt(g, '커피 30%', W * 0.22, W * 0.1, W * 0.06, INK, { w: 700 }); txt(g, '업무 15%', W * 0.8, W * 0.9, W * 0.06, INK, { w: 700 }); txt(g, '기타 10%', W * 0.8, W * 0.1, W * 0.06, PENR, { w: 700 }); },
];
// 처음 쌓아 둔 모양: 아홉 개, 네 개, 그 위로 한 줄. 줄의 높이는 날마다 다르다
function plan(day) { const l = [], r = rng(50 + day); for (let i = 0; i < 9; i++) l.push([(i % 3 - 1) * U * 1.02, 0, (Math.floor(i / 3) - 1) * U * 1.02, 0]); for (let i = 0; i < 4; i++) l.push([(i % 2 - 0.5) * U * 1.03, 1, (Math.floor(i / 2) - 0.5) * U * 1.03, 0]); for (let k = 0, n = 3 + mod(day * 5 + 3, 5); k < n; k++) l.push([(r() - 0.5) * 0.003, 2 + k, (r() - 0.5) * 0.003, (r() - 0.5) * 0.5]); return l.map(([x, k, z, a]) => [TOWER[0] + x, T + 0.0005 + k * U, TOWER[1] + z, a]); }

export default hands({
  views: [{ t: '각설탕 탑', at: [0, T + 0.055, -0.01], d: 0.68, el: 27, fov: 42 }], floor: 0, zoom: [0.5, 1.25],
  make(b, c, H) {
    const q = rng(4); H.top(T, 0.66, 0.52, { mat: 'stone' });
    [[-0.1, 0.13, 0.1], [0.12, 0.14, -0.09]].forEach(([x, z, a], i) => b.decal(0.138, 0.138, (g, W) => { napkin(g, W); DOODLE[i](g, W); }, x, T + 0.0012, z, { rx: -HP, rz: a, ppm: 3200 / (b.fine || 1) }));
    // 커피: 잔과 받침은 그대로 두고, 빠진 설탕만큼 잔물결이 인다
    b.at(COF[0], T, COF[1], 0.5, () => { spin(b, WHITE, 'sau', SAUCER, 26); b.at(0, 0.005, 0, 0, () => cup(b)); b.tube(STEEL, [[-0.05, 0.012, 0.03], [-0.02, 0.012, 0.05], [0.035, 0.012, 0.052]], 0.0014, { seg: 5, n: 8 }); }); void CUP;
    const wave = H.mesh((m) => m.cyl('paint:#4a2c1c', 0.0368, 0.0368, 0.001, 0, 0, 0, { seg: 24 }), [COF[0], T + 0.05, COF[1]]); H.solid(tub(0.037, 0.058, 0.004, 10), COF[0], T, COF[1], { mat: 'cup' }); H.solid({ cyl: [0.062, 0.008] }, COF[0], T, COF[1], { mat: 'cup' });
    // 그릇과 그 속의 설탕
    b.at(BOWL[0], T, BOWL[1], 0, () => spin(b, BLACK, 'bowl', [[0, 0], [30, 0], [33, 3], [48, 16], [57, 34], [58, 38], [56, 39], [54, 34], [44, 18], [0, 10]], 28)); H.solid(tub(0.046, 0.034, 0.008, 12, 0.01), BOWL[0], T, BOWL[1], { mat: 'cup' });
    const cube = (i, x, y, z, a, tip = 0) => H.piece('s' + i, { ...(i ? { like: 's0' } : { make: (m) => m.box('paper:#fdfcf8', U - 0.0006, U, U - 0.0006, 0, 0, 0, { r: 0.0014 }) }), at: [x, y, z], ry: a, rx: tip, shape: { box: [U, U, U] }, mat: 'sugar', m: 1, snap: (p, x, z) => (Math.hypot(x - COF[0], z - COF[1]) < 0.05 ? { x: COF[0], z: COF[1], y: T + 0.064 } : null), fric: 0.62, lift: 0.01, step: 15 });
    const P = plan(c.day); P.forEach(([x, y, z, a], i) => cube(i, x, y, z, a)); for (let k = 0; k < 15; k++) { const n = P.length + k, low = k < 9, a = k * 2.4, d = k === 0 ? 0 : low ? 0.029 : 0.014; if (k < 12) cube(n, BOWL[0] + Math.cos(a) * d, T + (low ? 0.0108 : 0.0335), BOWL[1] + Math.sin(a) * d, q() * 3); else cube(n, 0.115 + (k - 12) * 0.034, T + 0.0005, -0.03 + (k % 2) * 0.03, q() * 3); }
    // 높이와 커피
    const floors = () => { let y = T; for (const p of H.all('body')) if (!p.gone) y = Math.max(y, p.pos.y + U / 2 - 0.003); return Math.round((y - T) / U); }, tell = () => { const n = floors(), best = (H.data.best = Math.max(H.data.best || 0, n)); H.text(`지금 ${n}층, 가장 높이 ${best}층`); }; let rip = 0, was = '';
    H.every((dt) => {
      rip = Math.max(0, rip - dt); wave.position.y = T + 0.05 + Math.sin(H.t * 30) * 0.0012 * rip; wave.rotation.set(Math.sin(H.t * 21) * 0.05 * rip, 0, Math.sin(H.t * 17) * 0.05 * rip);
      for (const p of H.all('body')) if (!p.busy && !p.gone && p !== H.held && Math.hypot(p.pos.x - COF[0], p.pos.z - COF[1]) < 0.033 && p.pos.y < T + 0.053) sink(p); const k = H.calm ? floors() : 'h'; if (k !== was && k !== 'h') { was = k; if (k > (H.data.best || 0) && H.data.best) { H.play('success', { gain: 0.35 }); H.say(`${k}층. 가장 높다.`); } tell(); H.save(); }
    });
    function sink(p) { H.data.sweet = (H.data.sweet || 0) + 1; rip = 1; H.play('drip', { gain: 0.9 }); H.puff(COF[0], T + 0.053, COF[1], { col: '#5a3826', n: 9, speed: 0.22, up: 1.4, size: 0.0022, life: 0.5, floor: T + 0.05 }); H.say(`퐁당. ${H.data.sweet}개째.`, 1800); H.show(p, false); setTimeout(() => { H.show(p, true); const a = Math.random() * TAU, to = new H.THREE.Vector3(BOWL[0] + Math.cos(a) * 0.02, T + 0.09, BOWL[1] + Math.sin(a) * 0.02); H.place(p, to); }, 1600); }
    H.leaveSink = () => { for (const p of H.all('body')) if (p.gone) { H.show(p, true); H.place(p, p.home.pos, p.home.q); } };
  },
  leave: (H) => H.leaveSink(), reset(H, c, old) { H.leaveSink(); H.data.best = old.best; },
}); void line; void PI;
