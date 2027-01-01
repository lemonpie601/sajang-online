// 천 조각 퍼즐: 상자에는 1,000조각이라고 적혀 있는데 세어 보면 스물네 개다. 들어서 옮기고, 톡 쳐서 돌리고, 판에 맞춰 붙인다
import { hands } from '../hand.js';
import { Batch, merge } from '../../world/batch.js';
import { KIT } from '../../world/props_a.js';
import { MODE, patchLight } from '../../world/materials.js';
import { HP, PI, TAU, THREE, V3, cb, fill, line, makeCanvas, oval, rng, rr, shade, sm, txt } from './kit.js';

const NX = 6, NY = 4, ALL = NX * NY, S = 0.084, PW = NX * S, PH = NY * S, TH = 0.0062; // 칸 수, 한 칸(m), 그림 크기, 조각 두께
const T = 0.74, BED = T + 0.0022, MX = -0.13, MZ = -0.004, BX = 0.53, UP = new V3(0, 1, 0), sin = Math.sin; // 탁자, 판 바닥, 판 한가운데, 상자 자리
const cellAt = (n) => [MX + (n % NX - NX / 2 + 0.5) * S, MZ + ((n / NX | 0) - NY / 2 + 0.5) * S];

// 그림: 사옥의 밤. 4층 창 하나는 꺼져 있다
function night(g, W, H) {
  const r = rng(12), sky = g.createLinearGradient(0, 0, 0, H * 0.86); for (const [a, k] of [[0, '#0e1730'], [0.45, '#27365f'], [0.8, '#6a5f86'], [1, '#c98f78']]) sky.addColorStop(a, k); g.fillStyle = sky; g.fillRect(0, 0, W, H); const mx = W * 0.79, my = H * 0.2; for (let i = 5; i > 0; i--) oval(g, 'rgba(255,240,205,.07)', mx, my, H * (0.075 + i * 0.035)); oval(g, '#fbf0d2', mx, my, H * 0.078); oval(g, 'rgba(214,196,160,.55)', mx - H * 0.02, my - H * 0.015, H * 0.017); oval(g, 'rgba(214,196,160,.5)', mx + H * 0.026, my + H * 0.02, H * 0.024);
  for (let i = 0; i < 150; i++) oval(g, `rgba(255,255,255,${0.3 + r() * 0.6})`, r() * W, r() * H * 0.55, W * (0.0006 + r() * 0.0013)); for (let i = 0; i < 4; i++) { const x = r() * W, y = H * (0.1 + r() * 0.3); for (let k = 0; k < 6; k++) oval(g, 'rgba(150,160,205,.16)', x + (k - 3) * W * 0.022, y + sin(k * 2) * H * 0.01, W * 0.03, H * 0.016); }
  for (const [n, base, top, col] of [[17, 0.8, 0.34, '#3b4470'], [12, 0.82, 0.24, '#28305a']]) for (let i = 0; i < n; i++) { const x = W * (i + r() * 0.5 - 0.3) / n, w = W * (0.7 + r() * 0.5) / n, h = H * (0.1 + r() * top); fill(g, col, x, H * base - h, w, h + H * 0.1); for (let q = 0; q < 26; q++) if (r() > 0.55) fill(g, r() > 0.8 ? '#ffe7ae' : '#d99e5b', x + w * (0.1 + (q % 4) * 0.22), H * base - h + H * 0.02 + (q >> 2) * H * 0.034, w * 0.1, H * 0.013); }
  // 사옥
  const X = W * 0.27, w = W * 0.43, y0 = H * 0.215, fh = H * 0.128; fill(g, '#10142a', X - W * 0.012, y0 - H * 0.02, w + W * 0.024, H * 0.026); fill(g, '#c9cbd6', X, y0, w, fh * 5); fill(g, 'rgba(24,30,66,.36)', X, y0, w * 0.1, fh * 5); const N = 13, cw = w / N;
  for (let f = 0; f < 4; f++) for (let i = 0; i < N; i++) { const x = X + (i + 0.13) * cw, y = y0 + (f + 0.2) * fh, on = f === 0 ? i !== 6 && i % 3 !== 1 : r() > 0.34, dark = f === 0 && i === 6; fill(g, on && !dark ? '#ffd88a' : '#2b3558', x, y, cw * 0.74, fh * 0.6); if (on && !dark) { fill(g, '#fff0c4', x, y, cw * 0.74, fh * 0.2); if (r() > 0.55) fill(g, '#8a5f3c', x + cw * r() * 0.4, y + fh * 0.36, cw * 0.26, fh * 0.24); if (r() > 0.7) { oval(g, '#4a3a34', x + cw * 0.36, y + fh * 0.32, cw * 0.09); fill(g, '#4a3a34', x + cw * 0.26, y + fh * 0.38, cw * 0.2, fh * 0.22); } } fill(g, '#8f93a8', x - 1, y + fh * 0.6, cw * 0.74 + 2, fh * 0.05); }
  const gy = y0 + fh * 4; fill(g, '#15171f', X, gy, w, fh); fill(g, '#ffe3a4', X + w * 0.04, gy + fh * 0.36, w * 0.92, fh * 0.64); for (let i = 0; i < 11; i++) fill(g, '#15171f', X + w * (0.04 + i * 0.092), gy + fh * 0.36, w * 0.008, fh * 0.64); fill(g, '#7a5236', X + w * 0.36, gy + fh * 0.72, w * 0.26, fh * 0.28); txt(g, '사장컴퍼니', X + w / 2, gy + fh * 0.19, fh * 0.25, '#fff6dc', { w: 800 });
  // 옥상: 나무, 물탱크, 전구 줄, 빨간 의자
  for (const [x, s] of [[0.12, 1], [0.22, 0.75], [0.83, 0.9]]) { fill(g, '#3a2d26', X + w * x - W * 0.002, y0 - H * 0.07 * s, W * 0.004, H * 0.06 * s); oval(g, '#2f5a44', X + w * x, y0 - H * 0.085 * s, W * 0.022 * s, H * 0.036 * s); } fill(g, '#6d7284', X + w * 0.62, y0 - H * 0.085, W * 0.05, H * 0.05); fill(g, '#4a4e60', X + w * 0.63, y0 - H * 0.035, W * 0.042, H * 0.02); line(g, Array.from({ length: 13 }, (_, i) => [X + w * (0.26 + i * 0.028), y0 - H * 0.085 + sin(i / 12 * PI) * H * 0.03]), '#10142a', W * 0.001); for (let i = 0; i < 13; i++) oval(g, '#ffe39a', X + w * (0.26 + i * 0.028), y0 - H * 0.081 + sin(i / 12 * PI) * H * 0.03, W * 0.0026); fill(g, '#d8392f', X + w * 0.49, y0 - H * 0.04, W * 0.004, H * 0.022); fill(g, '#d8392f', X + w * 0.49, y0 - H * 0.026, W * 0.013, H * 0.006);
  // 길과 젖은 바닥의 불빛
  const st = y0 + fh * 5; fill(g, '#23263a', 0, st, W, H - st); fill(g, '#4b4d63', 0, st, W, H * 0.018); for (let i = 0; i < 90; i++) { const x = X + r() * w; fill(g, `rgba(255,205,120,${0.05 + r() * 0.2})`, x, st + H * (0.02 + r() * 0.1), W * (0.008 + r() * 0.03), H * 0.004); } for (let i = 0; i < 12; i++) fill(g, '#c9c3a8', W * (i + 0.2) / 12, st + H * 0.085, W * 0.045, H * 0.007);
  for (const x of [0.1, 0.225, 0.745, 0.9]) { oval(g, 'rgba(255,220,150,.16)', W * x, H * 0.6, H * 0.09); fill(g, '#12141f', W * x - W * 0.002, H * 0.6, W * 0.004, H * 0.27); oval(g, '#fff1c6', W * x, H * 0.6, W * 0.006); } for (const [x, s] of [[0.045, 1.2], [0.17, 1], [0.815, 1.1], [0.97, 1.3]]) { fill(g, '#241f26', W * x - W * 0.003, H * 0.74, W * 0.006, H * 0.13); for (let i = 0; i < 9; i++) oval(g, i % 2 ? '#25493f' : '#31614c', W * x + (r() - 0.5) * W * 0.05 * s, H * (0.7 + (r() - 0.5) * 0.12 * s), W * 0.02 * s, H * 0.034 * s); }
  rr(g, '#d9a93f', W * 0.79, st + H * 0.032, W * 0.075, H * 0.032, H * 0.01); rr(g, '#e8c26a', W * 0.806, st + H * 0.012, W * 0.04, H * 0.03, H * 0.012); for (const x of [0.806, 0.85]) oval(g, '#0f1016', W * x, st + H * 0.066, H * 0.012);
}

/* ── 조각의 모양 ── */
// 한 변의 볼록. 이웃한 두 조각이 같은 선을 나눠 쓴다. 변마다 자리와 크기, 나온 쪽이 조금씩 다르다
const CURVE = [[0.3, -0.045, 0.45, 0.03, 0.39, 0.11], [0.29, 0.29, 0.71, 0.29, 0.61, 0.11], [0.55, 0.03, 0.7, -0.045, 1, 0]], STEPS = 5;
const EDGE = (() => { const r = rng(1977), l = {}; for (const k of ['h', 'v']) for (let i = 0; i < (NX + 1) * (NY + 1); i++) l[k + i] = { s: r() > 0.5 ? 1 : -1, d: (r() - 0.5) * 0.12, k: 0.92 + r() * 0.2, w: 0.94 + r() * 0.16 }; return l; })();
const joint = (k, a, q) => EDGE[k + (q * (NX + 1) + a)], flat = (k, a, q) => (k === 'h' ? q === 0 || q === NY : a === 0 || a === NX);
function side(k, a, q) {
  const [dx, dy] = k === 'h' ? [1, 0] : [0, 1]; if (flat(k, a, q)) return [[a, q], [a + dx, q + dy]]; const e = joint(k, a, q), out = [[a, q]]; let x = 0, y = 0;
  for (const c of CURVE) { for (let i = 1; i <= STEPS; i++) { const t = i / STEPS, u = 1 - t, f = (z, n) => u * u * u * z + 3 * u * u * t * c[n] + 3 * u * t * t * c[n + 2] + t * t * t * c[n + 4]; let s = f(x, 0), h = f(y, 1); const m = s * (1 - s) * 4; s += e.d * m + (s - 0.5) * (e.w - 1) * m; h *= e.k * e.s; out.push([a + dx * s - dy * h, q + dy * s + dx * h]); } x = c[4]; y = c[5]; } return out;
}
// 조각 n 의 둘레. 칸 단위, 위에서 보아 시계 방향
const ring = (n) => { const i = n % NX, j = n / NX | 0, f = (l) => l.slice(0, -1), b = (l) => l.slice().reverse().slice(0, -1); return [...f(side('h', i, j)), ...f(side('v', i + 1, j)), ...b(side('h', i, j + 1)), ...b(side('v', i, j))]; };
// 볼록이 바깥으로 나온 쪽: [x, z, 치우친 만큼]. 부딪히는 모양에 쓴다
const knobs = (n) => { const i = n % NX, j = n / NX | 0; return [['h', i, j, 0, -1, -1], ['h', i, j + 1, 0, 1, 1], ['v', i + 1, j, 1, 0, -1], ['v', i, j, -1, 0, 1]].filter(([k, a, q, , , s]) => !flat(k, a, q) && joint(k, a, q).s === s).map(([k, a, q, x, z]) => [x, z, joint(k, a, q).d]); };
// 도톰한 조각: 그림이 붙은 윗면(모서리가 살짝 둥글다)과 나무 옆면
function shape(n) {
  const i = n % NX, j = n / NX | 0, R = ring(n), N = R.length, E = 0.00016, B = 0.0008, L = R.map(([u, v]) => [(u - i - 0.5) * S, (v - j - 0.5) * S]), nor = L.map((p, k) => { const a = L[(k + N - 1) % N], b = L[(k + 1) % N], x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; return [z / l, -x / l]; }), off = (d) => L.map(([x, z], k) => [x - nor[k][0] * d, z - nor[k][1] * d]), A = off(E), C = off(E + B);
  const uv = ([x, z]) => [(x / S + i + 0.5) / NX, 1 - (z / S + j + 0.5) / NY], make = () => ({ p: [], n: [], u: [] }), geo = (o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); return g; }, put = (o, p, y, m, t) => { o.p.push(p[0], y, p[1]); o.n.push(...m); o.u.push(...t); };
  const top = make(), wood = make(), tri = THREE.ShapeUtils.triangulateShape(C.map(([x, z]) => new THREE.Vector2(x, -z)), []); for (const t of tri) { const [a, b, c] = t, w = (C[b][0] - C[a][0]) * (C[c][1] - C[a][1]) - (C[b][1] - C[a][1]) * (C[c][0] - C[a][0]), q = w < 0 ? [a, b, c] : [a, c, b]; for (const k of q) put(top, C[k], TH, [0, 1, 0], uv(C[k])); for (const k of [q[0], q[2], q[1]]) put(wood, A[k], 0, [0, -1, 0], A[k]); }
  let run = 0; for (let k = 0; k < N; k++) { const m = (k + 1) % N, a = nor[k], b = nor[m], d = Math.hypot(L[m][0] - L[k][0], L[m][1] - L[k][1]), hi = TH - B, na = [a[0] * 0.75, 0.66, a[1] * 0.75], nb = [b[0] * 0.75, 0.66, b[1] * 0.75], up = [0, 1, 0], sa = [a[0], 0, a[1]], sb = [b[0], 0, b[1]];
    for (const [p, y, q] of [[C[k], TH, up], [A[m], hi, nb], [A[k], hi, na], [C[k], TH, up], [C[m], TH, up], [A[m], hi, nb]]) put(top, p, y, q, uv(p)); for (const [p, y, q, t] of [[A[k], hi, sa, run], [A[m], 0, sb, run + d], [A[k], 0, sa, run], [A[k], hi, sa, run], [A[m], hi, sb, run + d], [A[m], 0, sb, run + d]]) put(wood, p, y, q, [y, t]); run += d; }
  return [geo(top), geo(wood)];
}

/* ── 흩어 놓기 ── 판 둘레의 빈자리에 하나씩. 반은 바로, 반은 돌아가 있다 */
const SPOTS = (() => { const l = [], x0 = PW / 2 + 0.098; for (const s of [-1, 1]) for (let c = 0; c < 2; c++) for (let r = 0; r < 5; r++) l.push([MX + s * (x0 + c * 0.124) + (s < 0 ? 0 : -0.008), (r - 2) * 0.125]); for (const s of [-1, 1]) for (let c = 0; c < 4; c++) l.push([MX + (c - 1.5) * 0.126, MZ + s * (PH / 2 + 0.086)]); return l; })();
function scatter(seed) { const r = rng(300 + seed * 7), l = SPOTS.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return Array.from({ length: ALL }, (_, n) => ({ x: l[n][0] + (r() - 0.5) * 0.008, z: l[n][1] + (r() - 0.5) * 0.006, a: (r() < 0.45 ? 0 : 1 + Math.floor(r() * 3)) * HP + (r() - 0.5) * 0.16 })); }
const quarter = (a) => Math.round(a / HP) * HP, turned = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > 0.3; // 가장 가까운 네 방향, 돌아가 있나

const tall = () => innerWidth < innerHeight;
export default hands({
  views: () => [{ t: '천 조각 퍼즐', at: tall() ? [MX, T, 0.01] : [-0.01, T, 0.0], d: tall() ? 0.92 : innerWidth / innerHeight < 1.65 ? 1.42 : 1.24, el: 62, fov: 42 }], zoom: [0.5, 1.2], sheet: 1024,
  make(b, c, H) {
    const art = makeCanvas(1200, 800), g0 = art.getContext('2d'), u = 1200 / NX, mine = []; night(g0, 1200, 800); H.top(T, 1.36, 0.64, { out: 0.1 });
    const show = makeCanvas(600, 400); show.getContext('2d').drawImage(art, 0, 0, 600, 400); // 칼자국이 없는 그림: 상자와 판에 쓴다
    for (let n = 0; n < ALL; n++) { const l = ring(n).map(([x, y]) => [x * u, y * u]); line(g0, l, 'rgba(6,8,20,.55)', 3.4, true); }
    const tx = new THREE.CanvasTexture(art); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; const skin = MODE.lite ? new THREE.MeshLambertMaterial({ map: tx, vertexColors: true }) : new THREE.MeshStandardMaterial({ map: tx, vertexColors: true, roughness: 0.55, envMapIntensity: 0.6 }); patchLight(skin);

    /* ── 판: 나무 테 안에 흐린 밑그림 ── */
    b.decal(PW + 0.002, PH + 0.002, (g, W, Q) => { fill(g, '#dcd6c8', 0, 0, W, Q); g.globalAlpha = 0.2; g.drawImage(show, 0, 0, W, Q); g.globalAlpha = 1; fill(g, 'rgba(60,50,35,.28)', 0, 0, W, Q * 0.012); fill(g, 'rgba(60,50,35,.18)', 0, 0, W * 0.007, Q); }, MX, BED, MZ, { rx: -HP, ppm: 1100 / (b.fine || 1) }); b.box('paper:#cfc8b8', PW + 0.01, BED - T - 0.0002, PH + 0.01, MX, T, MZ);
    const RW = 0.014, RH = 0.0085, W2 = PW / 2 + 0.0012, H2 = PH / 2 + 0.0012; for (const s of [-1, 1]) { cb(b, 'timber:#4a3324', PW + 0.0024 + RW * 2, RH, RW, MX, T, MZ + s * (H2 + RW / 2), { r: 0.0015 }); cb(b, 'timber:#4a3324', RW, RH, PH + 0.0024, MX + s * (W2 + RW / 2), T, MZ, { r: 0.0015 }); H.solid({ box: [PW + 0.0024 + RW * 2, RH, RW] }, MX, T, MZ + s * (H2 + RW / 2)); H.solid({ box: [RW, RH, PH + 0.0024] }, MX + s * (W2 + RW / 2), T, MZ); } H.solid({ box: [PW, BED - T, PH] }, MX, T, MZ);

    /* ── 조각 ── */
    const P = scatter(0); for (let n = 0; n < ALL; n++) {
      const [top, wood] = shape(n), q = new Batch(); q.geo('timber:#c79d68', wood); const g = q.build(), face = new THREE.Mesh(merge([{ g: top, m: new THREE.Matrix4(), c: '#ffffff' }]), skin); g.traverse((m) => { m.castShadow = false; m.matrixAutoUpdate = true; }); face.name = 'decal'; face.receiveShadow = true; g.add(face); top.dispose(); wood.dispose();
      const p = H.piece('p' + n, { mesh: g, at: [P[n].x, T + 0.0002, P[n].z], ry: P[n].a, w: S, h: TH, shape: { h: TH, parts: [{ box: [S * 0.985, TH, S * 0.985] }, ...knobs(n).map(([x, z, d]) => ({ box: x ? [S * 0.2, TH, S * 0.32] : [S * 0.32, TH, S * 0.2], at: [x ? x * S * 0.592 : d * S * 0.7, 0, x ? d * S * 0.7 : z * S * 0.592] }))] }, mat: 'wood', pitch: 1.35, m: 0.7, fric: 0.45, neat: false, lift: 0.017, step: 90, throw: 9, snap, held, tap: twist, drop: (p2, s) => { if (s) seat(p2); } }); p.n = n; mine.push(p);
    }
    const V = (x, y, z) => new V3(x, y, z), flatQ = new THREE.Quaternion(), home = (p) => { const [x, z] = cellAt(p.n); return V(x, BED + TH / 2, z); }, count = () => mine.filter((p) => p.fixed).length;
    // 집으면 반듯해진다. 가장 가까운 네 방향으로 선다
    function held(p) { p.base.setFromAxisAngle(UP, quarter(H.yaw(p))); p.face.copy(p.base); }
    const yawNow = (p) => 2 * Math.atan2(p.base.y, p.base.w) + (p.turned || 0);
    function snap(p, x, z) { const [a, e] = cellAt(p.n); return turned(yawNow(p)) || Math.hypot(x - a, z - e) > S * 0.4 ? null : { x: a, z: e, y: BED, ry: 0, fix: true }; }
    // 톡 치면 그 자리에서 네 귀퉁이만큼 돈다. 돌리고 보니 제자리면 붙는다
    function twist(p) {
      if (p.busy) return; const a = p.pos.clone(), q0 = p.q.clone(), q1 = new THREE.Quaternion().setFromAxisAngle(UP, quarter(H.yaw(p)) - HP); p.busy = true; if (p.body) { p.body.type = 4; p.body.collisionResponse = false; } H.play('card_swish', { gain: 0.4, rate: 1.2 });
      H.tween(190, (k) => { p.pos.copy(a); p.pos.y += sin(PI * k) * 0.022; p.q.slerpQuaternions(q0, q1, k); H.put(p); }, () => { p.busy = false; if (p.body) { p.body.type = 1; p.body.collisionResponse = true; } const [x, z] = cellAt(p.n); if (!turned(H.yaw(p)) && Math.hypot(a.x - x, a.z - z) < S * 0.45) { H.fix(p, true); seat(p); } else { H.place(p, a, q1); H.play('tap_wood', { gain: 0.4, rate: 1.4 }); } p.moved = true; H.save(); });
    }
    // 제자리에 눌러 끼운다. 그 밑에 깔린 조각은 비켜난다
    function seat(p) {
      const a = p.pos.clone(), to = home(p), q0 = p.q.clone(); p.busy = true; for (const q of mine) if (q !== p && !q.fixed && !q.busy && Math.abs(q.pos.x - to.x) < S * 1.02 && Math.abs(q.pos.z - to.z) < S * 1.02) { const s = free(q); H.fly(q, V(s[0], T + TH / 2 + 0.0004, s[1]), q.q.clone(), 420); q.moved = true; }
      H.tween(90, (k) => { p.pos.lerpVectors(a, to, k); p.q.slerpQuaternions(q0, flatQ, k); H.put(p); }, () => { p.busy = false; H.place(p, to, flatQ); p.moved = true; H.data.on = mine.reduce((s, q) => s | (q.fixed ? 1 << q.n : 0), 0); H.save(); H.play('dial_click', { gain: 1, rate: 0.8 }); H.play('tap_wood', { gain: 0.7, rate: 1.15 }); H.buzz(); blink(p); tell(); if (count() === ALL) done(); });
    }
    const free = (p) => SPOTS.find(([x, z]) => mine.every((q) => q === p || q.fixed || Math.hypot(q.pos.x - x, q.pos.z - z) > 0.1)) || [p.home.pos.x, p.home.pos.z], tell = () => H.text(`${count()}/${ALL}`);

    /* ── 반짝임: 붙인 조각이 한 번 밝아지고, 다 맞추면 빛줄기가 그림을 훑는다 ── */
    const sheen = makeCanvas(256, 4), g1 = sheen.getContext('2d'), v = g1.createLinearGradient(0, 0, 256, 0); for (const [a, k] of [[0, 0], [0.38, 0], [0.47, 0.35], [0.5, 1], [0.53, 0.35], [0.62, 0], [1, 0]]) v.addColorStop(a, `rgba(255,246,220,${k})`); g1.fillStyle = v; g1.fillRect(0, 0, 256, 4); const ts = new THREE.CanvasTexture(sheen), add = (map, op = 1) => new THREE.MeshBasicMaterial({ map, color: '#fff3d2', transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH).rotateX(-HP), add(ts)), uv = ray.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + uv.getY(i) * 0.12); ray.position.set(MX, BED + TH + 0.0006, MZ); ray.visible = false; ray.renderOrder = 4; ray.userData.own = true; H.root.add(ray);
    const spark = new THREE.Mesh(new THREE.PlaneGeometry(S, S).rotateX(-HP), add(null, 0)); spark.visible = false; spark.renderOrder = 4; spark.userData.own = true; H.root.add(spark); const blink = (p) => { spark.geometry.dispose(); spark.geometry = p.mesh.getObjectByName('decal').geometry.clone(); const h = home(p); spark.position.set(h.x, BED + 0.0003, h.z); spark.visible = true; H.tween(420, (e, k) => { spark.material.opacity = 0.5 * (1 - k); }, () => { spark.visible = false; }); };
    // 상자에도 꺼져 있던 4층 창. 다 맞추면 켜진다
    const wx = MX + (0.4728 + 0.0122 - 0.5) * PW, wz = MZ + (0.2406 + 0.0384 - 0.5) * PH, lamp = H.mesh((q) => { q.box('glow:#ffdf96', PW * 0.0245, 0.0004, PH * 0.0768, 0, 0, 0); q.box('glow:#fff6dc', PW * 0.0245, 0.0002, PH * 0.025, 0, 0.0004, -PH * 0.0259); }, [wx, BED + TH + 0.0001, wz]); lamp.visible = false;
    function done() {
      H.data.done = (H.data.done || 0) + 1; H.save(); ray.visible = true; H.play('success', { gain: 0.9 }); H.tween(1500, (e) => { ts.offset.x = 0.5 - e * 0.62 - 0.12; }, () => { ray.visible = false; if (count() !== ALL) return; lamp.visible = true; H.play('switch', { gain: 0.8 }); H.play('sparkle', { gain: 0.6 }); H.puff(wx, BED + TH + 0.004, wz, { col: '#ffe2a0', n: 22, speed: 0.34, up: 1.5, size: 0.0022, life: 0.9 }); H.say('꺼져 있던 4층 창에 불이 켜졌다.', 4200); });
    }

    /* ── 상자와 뚜껑. 뚜껑은 상자에 기대 있고, 톡 치면 뒤집힌다 ── */
    const bw = 0.256, bd = 0.172, bh = 0.07, bz = -0.19, e = 0.003, dark = 'paper:#1d2440'; b.box(dark, bw, e, bd, BX, T, bz); for (const s of [-1, 1]) { b.box(dark, bw, bh, e, BX, T, bz + s * (bd / 2 - e / 2)); b.box(dark, e, bh, bd - e * 2, BX + s * (bw / 2 - e / 2), T, bz); } b.decal(bw - 0.008, bd - 0.008, (g, W, Q) => { fill(g, '#b9b2a2', 0, 0, W, Q); shade(g, 0, 0, W * 0.8, Q * 0.9, 0.5); txt(g, '조각 가루만 남았다', W / 2, Q * 0.6, Q * 0.09, '#6d6657', { w: 600 }); }, BX, T + e + 0.0004, bz, { rx: -HP, ppm: 700 / (b.fine || 1) }); H.solid({ box: [bw, bh, bd] }, BX, T, bz);
    const lw = 0.262, lh = 0.178, ld = 0.03, TILT = PI / 6, edge = bz + bd / 2, A = [T + 0.0145 + 0.048, edge + 0.0005 + 0.02], B = [T + 0.0145 + 0.0475, edge + 0.0475]; void A; void B;
    const lidAt = (k) => { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-(HP - TILT) + PI * k, 0, 0)); return q; };
    const lid = H.own('lid', { at: [BX, T, 0.1], keep: false, tap: flip, make: (q) => {
      q.box(dark, lw, lh, e, 0, -lh / 2, ld / 2 - e / 2); for (const s of [-1, 1]) { q.box(dark, lw, e, ld - e, 0, s > 0 ? lh / 2 - e : -lh / 2, -e / 2); q.box(dark, e, lh - e * 2, ld - e, s * (lw / 2 - e / 2), -lh / 2 + e, -e / 2); }
      q.decal(lw - 0.001, lh - 0.001, (g, W, Q) => { g.drawImage(show, 0, 0, W, Q); fill(g, '#f4f3ef', W * 0.03, Q * 0.05, W * 0.25, Q * 0.21); txt(g, '1,000', W * 0.155, Q * 0.13, Q * 0.1, '#17181b', { w: 900 }); txt(g, '조각', W * 0.155, Q * 0.21, Q * 0.055, '#17181b', { w: 700 }); fill(g, 'rgba(14,20,40,.82)', 0, Q * 0.88, W, Q * 0.12); txt(g, '사옥의 밤', W * 0.03, Q * 0.94, Q * 0.07, '#f4f3ef', { a: 'left', w: 800 }); txt(g, '8세 이상, 시간이 많은 분', W * 0.97, Q * 0.94, Q * 0.048, '#c9cacd', { a: 'right', w: 600 }); }, 0, 0, ld / 2 + 0.0004, { ppm: 2100 });
      q.decal(lw - e * 2, lh - e * 2, (g, W, Q) => { fill(g, '#cfc9bb', 0, 0, W, Q); shade(g, 0, 0, W * 0.5, Q * 0.5, 0.2); g.save(); g.translate(W / 2, Q * 0.36); g.rotate(-0.05); ['다 세어 봤음.', '24개.'].forEach((t, i) => txt(g, t, 0, i * Q * 0.25, Q * (i ? 0.26 : 0.12), '#2b3a5c', { w: 700 })); g.restore(); txt(g, '두 번 세어 봤음. 24개.', W / 2, Q * 0.84, Q * 0.08, '#7a2b26', { w: 600 }); }, 0, 0, ld / 2 - e - 0.0004, { ry: PI, ppm: 1700 });
    } });
    // 뚜껑이 기대는 자리: k 0 은 그림이 위, 1 은 안쪽이 위. 아래 모서리는 탁자에, 등은 상자 모서리에 닿는다
    const lean = (k) => { const n = [Math.cos(TILT), sin(TILT)], up = [sin(TILT), -Math.cos(TILT)], low = (s, d) => [n[0] * d + up[0] * s, n[1] * d + up[1] * s], foot = low(-lh / 2, -ld / 2), back = k ? -ld / 2 : ld / 2 - e, y = T - foot[0], top = T + bh, z = edge - ((top - y) * n[0] - back) / -n[1]; return [y, z]; };
    const set = (k, up = 0) => { const a = lean(0), z = lean(1); lid.pos.set(BX, a[0] + (z[0] - a[0]) * k + up, a[1] + (z[1] - a[1]) * k); lid.q.copy(lidAt(k)); H.put(lid); }; let side1 = 0, turning = false; set(0);
    function flip() { if (turning) return; turning = true; const from = side1; side1 = 1 - from; H.play('unfold', { gain: 0.7 }); H.tween(620, (k) => set(from + (side1 - from) * k, 0.11 * sin(PI * k)), () => { turning = false; set(side1); H.play('tap_paper', { gain: 0.8, rate: 0.7 }); H.say(side1 ? '세어 본 사람이 둘이다. 상자에는 1,000조각이라고 적혀 있다.' : '옥상에 작은 빨간 의자가 하나 있다.', 3600); }); }
    KIT.paperCup(b, BX + 0.06, T, 0.215); H.solid({ cyl: [0.041, 0.112] }, BX + 0.06, T, 0.215, { mat: 'paper' }); void rr; void TAU; void cb;

    H.puz = {
      // 흩어 놓는 자리는 번호(seed)로 정해진다. 아직 안 만진 조각은 그 자리에 있다
      homes(seed) { scatter(seed).forEach((s, n) => { const p = mine[n]; p.home.pos.set(s.x, T + TH / 2 + 0.0002, s.z); p.home.q.setFromAxisAngle(UP, s.a); }); },
      load() { this.homes(H.data.seed || 0); const on = H.data.on || 0; for (const p of mine) { if (on >> p.n & 1) { p.fixed = true; p.pos.copy(home(p)); p.q.copy(flatQ); p.moved = true; } else if (!p.moved) { p.pos.copy(p.home.pos); p.q.copy(p.home.q); } p.safe.pos.copy(p.pos); p.safe.q.copy(p.q); } lamp.visible = count() === ALL; tell(); },
      mix(old) { H.data.seed = (old.seed || 0) + 1; H.data.done = old.done; lamp.visible = ray.visible = false; this.homes(H.data.seed); setTimeout(tell, 30); },
      tell,
    };
  },
  loaded: (H) => H.puz.load(), enter: (H) => H.puz.tell(), reset: (H, c, old) => H.puz.mix(old),
});
