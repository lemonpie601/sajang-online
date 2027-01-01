// 두다 만 체스: 진짜로 두는 판. 흰 말을 옮기면 검은 말이 저절로 대답한다. 규칙대로 안 두어도 되고, 쓰러뜨려도 된다
import { hands } from '../hand.js';
import { BRASS, HP, PI, SAUCER, TAU, WHITE, cb, cup, fill, line, rng, shade, spin, txt } from './kit.js';

// 1858년 파리 오페라극장에서 둔 판의 열여섯 수. 여기서부터 이어 둔다(흰 말 차례)
const GAME = 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6'.split(' '), sq = (s) => 'abcdefgh'.indexOf(s[0]) + (s[1] - 1) * 8;
function startAt() { const at = Array(64).fill(null), out = []; 'RNBQKBNR'.split('').forEach((k, i) => { at[i] = 'w' + k; at[i + 8] = 'wP'; at[i + 48] = 'bP'; at[i + 56] = 'b' + k; }); for (const m of GAME) { const [a, z] = [sq(m), sq(m.slice(2))]; if (at[z]) out.push(at[z]); at[z] = at[a]; at[a] = null; } return { at, out }; }
const MAN = { // 옆모습(mm): [반지름, 높이]
  P: [[11.6, 0], [12.8, 2.2], [11, 5], [6.4, 11], [4.5, 25], [7.7, 27.6], [7.2, 29.8], [4.6, 31], [6.7, 36.4], [5.2, 41], [0, 43.2]],
  R: [[12.8, 0], [14, 2.4], [12.8, 5], [9.6, 7.6], [7.8, 14], [7.2, 29], [9, 32.6], [10.8, 34], [10.8, 41], [7.8, 41], [7.6, 38.6], [0, 38.6]],
  B: [[12.6, 0], [13.8, 2.4], [12.4, 5], [9, 7.6], [6.2, 15], [4.9, 35], [9, 38], [8.8, 40], [5.2, 41.6], [7.4, 47], [7.2, 52], [4.6, 58], [1.7, 61.4], [2.4, 63.6], [0, 66]],
  N: [[12.8, 0], [14, 2.4], [12.8, 5], [10.6, 7.6], [10, 11], [8, 13], [0, 13]],
  Q: [[14.4, 0], [15.4, 2.8], [14, 5.6], [10.6, 8.8], [7.4, 17], [5.7, 42], [10.4, 45.4], [10.3, 47.6], [6.2, 49.6], [7.2, 56], [10.6, 65.4], [8.8, 66], [6, 63], [0, 64.4]],
  K: [[15, 0], [16, 2.8], [14.6, 5.6], [11, 8.8], [7.8, 17], [6, 45], [11, 48.6], [10.9, 51], [6.8, 53], [7.6, 60], [10.2, 69.6], [9.2, 71], [3.4, 73.4], [2.6, 75], [0, 75]],
};
const HORSE = [[-8, 10], [9, 10], [8.4, 15], [5.2, 20.5], [5.8, 25.5], [9.4, 28], [13.6, 29], [16.2, 31.6], [16, 35.4], [12, 39.4], [8.8, 44], [6.4, 47.6], [5.2, 53], [2.2, 49.4], [-2.6, 48.6], [-7.4, 44.6], [-10.2, 38], [-11, 30], [-10, 20]].map(([x, y]) => [x / 1000, y / 1000]), MANE = [[-1, 47], [1, 51], [-3.8, 51.4], [-9, 47], [-12.8, 39.6], [-13.8, 30], [-12.6, 19], [-9.6, 13.6], [-7, 14], [-8.6, 22], [-9, 32], [-6, 42]].map(([x, y]) => [x / 1000, y / 1000]);
function man(b, id, x = 0, y = 0, z = 0, face = 0) {
  const w = id[0] === 'w', k = id[1], m = w ? 'gloss:#ece5d4' : 'gloss:#26272c', soft = w ? 'gloss:#cfc6b1' : 'gloss:#3d3f46';
  b.at(x, y, z, face, () => { spin(b, m, 'man' + k, MAN[k], k === 'K' || k === 'Q' ? 20 : k === 'P' ? 12 : 13);
    if (k === 'R') for (let i = 0; i < 6; i++) b.at(0, 0, 0, i / 6 * TAU, () => b.box(m, 0.0074, 0.0048, 0.0034, 0, 0.0405, 0.0092)); if (k === 'B') b.box(w ? 'paint:#8f8772' : 'paint:#0f1012', 0.0016, 0.009, 0.0085, 0.0052, 0.0475, 0.0024, { rz: -0.55 });
    if (k === 'Q') { for (let i = 0; i < 8; i++) b.ball(m, 0.0019, Math.sin(i / 8 * TAU) * 0.0096, 0.0662, Math.cos(i / 8 * TAU) * 0.0096, { seg: 5, segV: 3 }); b.ball(m, 0.0032, 0, 0.0672, 0, { seg: 9, segV: 6 }); } if (k === 'K') { b.box(m, 0.0032, 0.0125, 0.0032, 0, 0.0745, 0, { r: 0.0004 }); b.box(m, 0.0096, 0.0032, 0.0032, 0, 0.0793, 0, { r: 0.0004 }); }
    if (k === 'N') { b.extrude(m, HORSE, 0.0072, 0, 0, 0, { bevel: 0.0022 }); b.extrude(soft, MANE, 0.0034, 0, 0, 0, { bevel: 0.0006 }); for (const s of [-1, 1]) { b.ball(w ? 'gloss:#4a4538' : 'gloss:#c9cacd', 0.0011, 0.0062, 0.0402, s * 0.0056, { seg: 6, segV: 4 }); b.box(soft, 0.0052, 0.0007, 0.0006, 0.0128, 0.0312, s * 0.0059); b.ball(soft, 0.0007, 0.0148, 0.0342, s * 0.0056, { seg: 5, segV: 3 }); } } });
}

const S8 = 0.048, TOP = 0.72, BY = TOP + 0.0226, sx = (i) => (i % 8 - 3.5) * S8, sz = (i) => (3.5 - (i >> 3)) * S8, TALL = { P: 0.0432, R: 0.0455, B: 0.066, N: 0.053, Q: 0.0704, K: 0.0825 }, turnOf = (id) => (id[1] === 'N' ? (id[0] === 'w' ? HP : -HP) : 0);

/* ── 규칙 ── 판은 64칸 배열, 수는 [에서, 으로] */
const DIR = { N: [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]], B: [[1, 1], [1, -1], [-1, 1], [-1, -1]], R: [[1, 0], [-1, 0], [0, 1], [0, -1]] }; DIR.Q = DIR.K = [...DIR.B, ...DIR.R];
function* reach(b, i) { const id = b[i], w = id[0], k = id[1], x = i % 8, y = i >> 3; if (k === 'P') { const d = w === 'w' ? 1 : -1, f = i + d * 8; if (f >= 0 && f < 64 && !b[f]) { yield f; if (y === (d > 0 ? 1 : 6) && !b[f + d * 8]) yield f + d * 8; } for (const s of [-1, 1]) if (x + s >= 0 && x + s < 8 && b[f + s] && b[f + s][0] !== w) yield f + s; return; } for (const [a, c] of DIR[k]) for (let n = 1; n < 8; n++) { const u = x + a * n, v = y + c * n; if (u < 0 || v < 0 || u > 7 || v > 7) break; const t = b[v * 8 + u]; if (t?.[0] === w) break; yield v * 8 + u; if (t || k === 'K' || k === 'N') break; } }
const hit = (b, i, by) => { for (let j = 0; j < 64; j++) if (b[j]?.[0] === by) for (const t of reach(b, j)) if (t === i) return true; return false; }, after = (b, a, z) => { const c = b.slice(); c[z] = c[a][1] === 'P' && (z > 55 || z < 8) ? c[a][0] + 'Q' : c[a]; c[a] = null; if (b[a][1] === 'K' && Math.abs(z - a) === 2) { const [r, t] = z > a ? [z + 1, z - 1] : [z - 2, z + 1]; c[t] = c[r]; c[r] = null; } return c; };
const check = (b, w) => { const k = b.indexOf(w + 'K'); return k >= 0 && hit(b, k, w === 'w' ? 'b' : 'w'); };
// 성 쌓기는 왕과 룩이 처음 자리에 있고 사이가 비었을 때
function moves(b, w) { const l = []; for (let i = 0; i < 64; i++) if (b[i]?.[0] === w) { for (const z of reach(b, i)) if (!check(after(b, i, z), w)) l.push([i, z]); const h = w === 'w' ? 4 : 60; if (b[i][1] === 'K' && i === h && !check(b, w)) for (const [z, r, mid] of [[h + 2, h + 3, [h + 1, h + 2]], [h - 2, h - 4, [h - 1, h - 2, h - 3]]]) if (b[r] === w + 'R' && mid.every((q) => !b[q]) && !check(after(b, i, mid[0]), w) && !check(after(b, i, z), w)) l.push([i, z]); } return l; }
const COST = { P: 1, N: 3, B: 3.1, R: 5, Q: 9, K: 0 }, value = (b) => { let s = 0; for (let i = 0; i < 64; i++) if (b[i]) { const x = Math.abs(i % 8 - 3.5), y = Math.abs((i >> 3) - 3.5); s += (b[i][0] === 'b' ? 1 : -1) * (COST[b[i][1]] + (b[i][1] === 'K' ? 0.03 : -0.035) * (x + y)); } return s; };
// 한 수 앞과 그 대답까지만 본다. 쉬운 상대다
function think(b) { let best = null, top = -1e9; for (const [a, z] of moves(b, 'b')) { const c = after(b, a, z); let low = 1e9; for (let i = 0; i < 64; i++) if (c[i]?.[0] === 'w') for (const t of reach(c, i)) low = Math.min(low, c[t] === 'bK' ? -99 : value(after(c, i, t))); if (check(c, 'w') && !moves(c, 'w').length) low = 99; const v = low + Math.random() * 0.35; if (v > top) { top = v; best = [a, z]; } } return best; }

export default hands({
  views: [{ t: '두다 만 체스', at: [0.03, TOP + 0.02, 0.015], d: 0.86, el: 46, fov: 40 }, { t: '두다 만 체스', at: [0, TOP + 0.03, -0.02], d: 0.62, el: 20, fov: 42 }], zoom: [0.4, 1.3], v: 2,
  make(b, c, H) {
    const { at, out } = startAt(); H.top(TOP, 0.92, 0.56); H.solid({ box: [0.448, 0.0226, 0.448] }, 0, TOP, 0); H.solid({ box: [0.172, 0.0128, 0.37] }, 0.342, TOP, 0, { mat: 'soft' });
    cb(b, 'timber:#33261f', 0.448, 0.022, 0.448, 0, TOP, 0, { r: 0.003 }); b.decal(0.436, 0.436, (g, W) => { const u = W / 0.436, o = W / 2 - 4 * S8 * u, k = S8 * u, r = rng(5); fill(g, '#3a2c24', 0, 0, W, W); fill(g, '#c9a24e', o - 3, o - 3, k * 8 + 6, k * 8 + 6); for (let i = 0; i < 64; i++) { const x = o + (i % 8) * k, y = o + (7 - (i >> 3)) * k, d = (i + (i >> 3)) % 2 === 0; fill(g, d ? '#77736c' : '#e6e1d4', x, y, k, k); g.save(); g.beginPath(); g.rect(x, y, k, k); g.clip(); for (let q = 0; q < 9; q++) { const yy = y + r() * k; line(g, [[x, yy], [x + k, yy + (r() - 0.5) * 6]], d ? 'rgba(20,18,16,.10)' : 'rgba(120,95,60,.10)', 1 + r() * 2); } g.restore(); } for (let i = 0; i < 8; i++) { txt(g, 'abcdefgh'[i], o + (i + 0.5) * k, W - o * 0.5, o * 0.55, '#d8c8a4', { w: 700 }); txt(g, String(8 - i), o * 0.5, o + (i + 0.5) * k, o * 0.55, '#d8c8a4', { w: 700 }); } }, 0, TOP + 0.0223, 0, { rx: -HP, ppm: 1900 / (b.fine || 1) });
    const X0 = 0.342; cb(b, 'timber:#33261f', 0.172, 0.012, 0.37, X0, TOP, 0, { r: 0.003 }); b.decal(0.158, 0.356, (g, W, Q) => { fill(g, '#2f4a3d', 0, 0, W, Q); const r = rng(9); for (let i = 0; i < 500; i++) fill(g, r() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.08)', r() * W, r() * Q, 2, 2); fill(g, 'rgba(0,0,0,.25)', 0, 0, W, 5); }, X0, TOP + 0.0126, 0, { rx: -HP, ppm: 700 / (b.fine || 1) }); for (const s of [-1, 1]) { cb(b, 'timber:#4a372c', 0.172, 0.006, 0.007, X0, TOP + 0.012, s * 0.1815, { r: 0.0015 }); cb(b, 'timber:#4a372c', 0.007, 0.006, 0.37, X0 + s * 0.0825, TOP + 0.012, 0, { r: 0.0015 }); }
    b.at(-0.345, TOP, -0.11, -0.6, () => { spin(b, WHITE, 'sau', SAUCER, 26); b.at(0, 0.005, 0, 0, () => { cup(b); b.cyl('paint:#4a2c1c', 0.0368, 0.0368, 0.001, 0, 0.045, 0, { seg: 24 }); }); }); H.solid({ cyl: [0.04, 0.058] }, -0.345, TOP, -0.11, { mat: 'cup' }); void BRASS; void shade;

    /* ── 말 ── */
    const slot = (w, n) => [X0 + (w === 'w' ? -0.056 + (n % 2) * 0.036 : 0.02 + (n % 2) * 0.036), TOP + 0.0128, -0.155 + Math.floor(n / 2) * 0.042], men = [], made = {}; let busy = 0, line1 = '';
    const add = (id, x, y, z, hide) => { const k = id[1], n = men.length, h = TALL[k], r = MAN[k][1][0] / 1000, p = H.piece('m' + n, { ...(made[id] ? { like: made[id] } : { make: (m) => man(m, id) }), at: [x, y, z], ry: turnOf(id), h, w: r * 2, shape: { h, parts: [{ cyl: [r, 0.012], at: [0, 0, 0] }, { cyl: [r * 0.62, h - 0.012, r * 0.72], at: [0, 0.012, 0] }] }, mat: 'wood', pitch: 1.15, m: 1.4, neat: false, lift: 0.022, snap, drop, hint: id[0] === 'w' });
      made[id] ||= 'm' + n; p.man = id; p.spare = hide; men.push(p); return p; };
    at.forEach((id, i) => id && add(id, sx(i), BY, sz(i))); const cnt = { w: 0, b: 0 }; out.forEach((id) => add(id, ...slot(id[0], cnt[id[0]]++))); add('wQ', -0.36, TOP, 0.16, 1); add('bQ', -0.31, TOP, 0.16, 1);
    // 지금 판: 칸 가운데에 반듯이 선 말만 친다
    const cell = (x, z) => { const u = Math.round(x / S8 + 3.5), v = Math.round(3.5 - z / S8); return u < 0 || v < 0 || u > 7 || v > 7 || Math.hypot(x - sx(v * 8 + u), z - (3.5 - v) * S8) > 0.022 ? -1 : v * 8 + u; }, onBoard = () => { const a = Array(64).fill(null), who = Array(64).fill(null); for (const p of men) { if (p.gone || H.stands(p) < 0.96 || Math.abs(H.at(p)[1] - BY) > 0.006) continue; const i = cell(p.pos.x, p.pos.z); if (i >= 0 && !a[i]) { a[i] = p.man; who[i] = p; } } return { a, who }; };
    let from = -1, was = null; function snap(p, x, z) { const i = cell(x * 1, z * 1); if (i < 0) return null; const q = men.find((m) => m !== p && !m.gone && Math.hypot(m.pos.x - sx(i), m.pos.z - sz(i)) < 0.02 && m.pos.y < BY + 0.06); if (q && (q.man[0] === p.man[0] || H.stands(q) < 0.9)) return null; return { x: sx(i), z: sz(i), y: q ? BY + q.h + 0.004 : BY, i, q, ry: turnOf(p.man) }; }
    const V = (x, y, z) => new H.THREE.Vector3(x, y, z), up = (p) => new H.THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turnOf(p.man)), go = (p, i, ms = 420) => { H.fly(p, V(sx(i), BY + p.h / 2, sz(i)), up(p), ms, () => H.play('tap_wood', { gain: 0.8, rate: 1.1 })); p.moved = true; };
    function take(q) { let n = 0; const used = (x, z) => men.some((m) => m !== q && !m.gone && Math.hypot(m.pos.x - x, m.pos.z - z) < 0.02); while (n < 15 && used(slot(q.man[0], n)[0], slot(q.man[0], n)[2])) n++; const [x, y, z] = slot(q.man[0], n); H.fly(q, V(x, y + q.h / 2, z), up(q), 560, () => H.play('tap_soft', { gain: 0.5 })); q.moved = true; }
    function crown(p, i) { const q = men.find((m) => m.spare && m.gone && m.man[0] === p.man[0]); if (!q) return; H.show(p, false); H.show(q, true); H.place(q, V(sx(i), BY + q.h / 2, sz(i)), up(q)); q.moved = true; H.play('success', { gain: 0.5 }); H.puff(sx(i), BY + 0.03, sz(i), { col: '#e8c76a', n: 14, speed: 0.3, size: 0.002 }); }
    H.data.turn ??= 'w'; const say = (s) => { line1 = s; H.text(s); };
    // 놓은 뒤: 규칙에 맞는 흰 수면 검은 말이 대답한다
    function drop(p, s) {
      const i0 = from, b0 = was; from = -1; if (!s) { if (b0 && i0 >= 0) say(''); return; } if (s.q) { take(s.q); go(p, s.i, 200); } if (!b0 || i0 < 0 || i0 === s.i || busy) return; const ok = moves(b0, p.man[0]).some(([a, z]) => a === i0 && z === s.i); if (p.man[0] !== 'w') return; if (!ok) return H.say(b0[i0] && check(after(b0, i0, s.i), 'w') ? '그러면 왕이 잡힌다.' : '그렇게는 안 가는 말이다.', 2200);
      if (p.man[1] === 'K' && Math.abs(s.i - i0) === 2) { const r = onBoard().who[s.i > i0 ? s.i + 1 : s.i - 2]; if (r) go(r, s.i > i0 ? s.i - 1 : s.i + 1, 480); } if (p.man[1] === 'P' && s.i > 55) setTimeout(() => crown(p, s.i), 260); answer(after(b0, i0, s.i));
    }
    function answer(b1) {
      const l = moves(b1, 'b'); if (!l.length) return say(check(b1, 'b') ? '체크메이트. 이겼다.' : '비겼다. 둘 데가 없다.'), check(b1, 'b') && H.play('success', { gain: 0.6 }); busy = 1; say('검은 말이 생각한다.'); const my = ++busy0;
      setTimeout(() => { if (my !== busy0 || !H.on) { busy = 0; return; } const { a, who } = onBoard(); if (a.join() !== b1.join() || H.held) { busy = 0; return say(''); } const m = think(b1); if (!m) { busy = 0; return; } const [f, z] = m, p = who[f], q = who[z]; if (q) take(q); go(p, z, 620); if (p.man[1] === 'K' && Math.abs(z - f) === 2) { const r = who[z > f ? z + 1 : z - 2]; if (r) go(r, z > f ? z - 1 : z + 1, 620); } if (p.man[1] === 'P' && z < 8) setTimeout(() => crown(p, z), 700); const b2 = after(b1, f, z), lost = !moves(b2, 'w').length; setTimeout(() => { busy = 0; if (my === busy0) say(lost ? (check(b2, 'w') ? '체크메이트. 졌다.' : '비겼다. 둘 데가 없다.') : check(b2, 'w') ? '체크. 왕이 위험하다.' : '흰 말 차례.'); }, 700); }, 750 + Math.random() * 500);
    } let busy0 = 0;
    for (const p of men) p.o.held = (q) => { const { a, who } = onBoard(); was = a; from = who.indexOf(q); };
    H.chess = { men, stop() { busy0++; busy = 0; }, start() { say('흰 말을 옮기면 검은 말이 대답한다.'); } }; H.hideSpare = () => { for (const p of men) if (p.spare && !H.data['q' + p.id]) H.show(p, false); else if (p.spare) H.show(p, true); }; void line1;
  },
  loaded: (H) => H.hideSpare(), enter: (H) => H.chess.start(), leave: (H) => H.chess.stop(), reset(H) { H.chess.stop(); setTimeout(() => { H.hideSpare(); H.chess.start(); }, 30); },
});
