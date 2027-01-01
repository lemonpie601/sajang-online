// 1층 정문 로비: 천장 높은 큰 홀, 유리벽, 사원증을 찍고 지나는 게이트 줄.
// 도면의 hall = { T 천장 높이(m), south 유리벽 자리(px), gate 게이트 줄(px), x 한가운데(px), rects 천장이 높은 네모들 }.
// 벽과 천장은 재질마다 한 덩어리로 합쳐지고, 게이트 날개와 불빛은 여러 통로를 한 번에 그린다(InstancedMesh). 그래서 통로가 늘어도 그리는 횟수는 그대로다.
import * as THREE from 'three';
import { Batch } from './batch.js';
import { PROPS } from './props.js';
import { KIT } from './props_a.js';

const { txt, fill, stamp } = KIT, HP = Math.PI / 2, FR = 'gloss:#1b1c1f', STEEL = 'chrome:#c9cdd3', SERIF = '"Noto Serif KR", "Nanum Myeongjo", serif';
const mul = (g, k) => { g.fillStyle = k; };
export const GATE = { lanes: [1, 1, 1, 1, 1, 1, 1, 1.45], post: 0.26, long: 1.6, tall: 1.0, wing: 1.14, reader: 0.56 }; // 마지막 통로는 짐과 휠체어가 지나는 넓은 길
// 통로의 가운데와 기둥의 가운데. 한가운데(0)에서 잰 값
export const laneXs = (() => { const { lanes, post } = GATE, W = lanes.reduce((a, v) => a + v, 0) + post * (lanes.length + 1), L = [], P = [-W / 2 + post / 2]; let u = -W / 2 + post; for (const w of lanes) { L.push({ x: u + w / 2, w }); u += w + post; P.push(u - post / 2); } return { lanes: L, posts: P, half: W / 2 }; })();

/* ctx: { F, X, Z, H 낮은 천장, d 건물 앞뒤 길이, wallFace, flat, doors, doorLeaf } */
export function* buildHall(b, sk, ctx) {
  const { F, X, Z, H, wallFace, flat, doors, doorLeaf } = ctx, Q = F.hall, T = Q.T, cx = X(Q.x), zg = Z(Q.gate), zs = Z(Q.south), [inner, atrium] = Q.rects.map(([a, c, e, g]) => ({ x0: X(a), z0: Z(c), x1: X(e), z1: Z(g) })), { x0, x1 } = atrium, PL = 'plaster:#e3e4e7';
  const along = (ax, mat, u, w, y, h, c, t, o) => (ax === 'x' ? b.box(mat, w, h, t, u, y, c, o) : b.box(mat, t, h, w, c, y, u, o));

  /* 높은 천장: 흰 판에 앞뒤로 길게 뻗은 빛줄. 길게 이어진 줄이 깊이를 보여 준다 */
  for (const r of [inner, atrium]) flat(sk, 'plaster:#eff0f2', r.x0, r.z0, r.x1, r.z1, T, false, 0.98);
  for (const i of [-3, -2, -1, 0, 1, 2, 3]) { const x = cx + i * 3.05, z0 = inner.z0 + 0.7, z1 = zs - 0.7; if (x < inner.x0 + 0.5 || x > inner.x1 - 0.5) continue; sk.box('paint:#26272b', 0.34, 0.05, z1 - z0, x, T - 0.05, (z0 + z1) / 2); sk.box('bulb:#fffaf3', 0.2, 0.02, z1 - z0 - 0.1, x, T - 0.066, (z0 + z1) / 2); }
  sk.box('paint:#26272b', x1 - x0, 0.02, 0.1, (x0 + x1) / 2, T - 0.02, zg); // 홀이 이어지는 자리의 가는 그늘 줄
  for (const r of [inner, atrium]) { const nx = Math.round((r.x1 - r.x0) / 2.6), nz = Math.round((r.z1 - r.z0) / 2.6); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) sk.light(r.x0 + (i + 0.5) * (r.x1 - r.x0) / nx, T - 1, r.z0 + (j + 0.5) * (r.z1 - r.z0) / nz, { color: '#fff8ee', power: 0.66, r: 4 }); }
  yield;

  /* 낮은 천장 위로 선 벽: 위층 사무실의 띠창이 홀을 내려다본다 */
  const upper = (ax, c, a, e, side) => {
    wallFace(b, PL, ax, c, a, e, H, T, side, { h: T }); along(ax, STEEL, (a + e) / 2, e - a, H - 0.02, 0.06, c + side * 0.02, 0.05);
    if (ax === 'x') b.collide(e - a, 0.1, (a + e) / 2, c - side * 0.05, { y: H, h: T - H + 2, wall: 1 }); else b.collide(0.1, e - a, c - side * 0.05, (a + e) / 2, { y: H, h: T - H + 2, wall: 1 });
    const L = e - a - 0.7; if (L < 1.4) return; const m = (a + e) / 2, n = Math.max(2, Math.round(L / 1.45)), y0 = 4.15, h = 1.95;
    along(ax, 'gloss:#191b20', m, L, y0, h, c + side * 0.02, 0.04); along(ax, 'glowSoft:#8f8878', m, L - 0.2, y0 + h - 0.2, 0.03, c + side * 0.042, 0.006);
    for (let i = 0; i < n; i++) if ((i * 5 + Math.round(m)) % 3) along(ax, (i + Math.round(c)) % 2 ? 'glowSoft:#3b3e45' : 'glowSoft:#5d584d', m - L / 2 + (i + 0.5) * L / n, L / n - 0.1, y0 + 0.08, h - 0.34, c + side * 0.041, 0.003);
    for (let i = 0; i <= n; i++) along(ax, STEEL, m - L / 2 + i * L / n, 0.045, y0 - 0.03, h + 0.06, c + side * 0.045, 0.07); for (const y of [y0 - 0.05, y0 + h]) along(ax, STEEL, m, L + 0.05, y, 0.05, c + side * 0.045, 0.07);
  };
  const S = F.shaft.r; upper('x', inner.z0, inner.x0, X(S[0]), 1); upper('x', inner.z0, X(S[2]), inner.x1, 1); upper('z', inner.x0, inner.z0, zg, 1); upper('z', inner.x1, inner.z0, zg, -1); upper('x', zg, x0, inner.x0, 1); upper('x', zg, inner.x1, x1, 1);
  // 엘리베이터 벽 위의 큰 회사 이름
  b.at(X((S[0] + S[2]) / 2), 4.95, inner.z0 + 0.03, 0, () => { b.decal(7.2, 1.7, (g, w, h) => { mul(g, '#f4f5f7'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${h * 0.5}px ${SERIF}`; g.fillText('SAJANG COMPANY', w / 2, h * 0.36, w * 0.98); g.font = `800 ${h * 0.2}px "Pretendard Variable", Pretendard, "Noto Sans KR", "WenQuanYi Zen Hei", sans-serif`; g.fillText('사장컴퍼니', w / 2, h * 0.84, w * 0.9); }, 0, 0, 0, { ppm: 200 }); });
  yield;

  /* 서쪽: 나무 살을 세운 벽과 그 앞의 안내 데스크 */
  { const wz0 = zg, wz1 = zs, L = wz1 - wz0, c = x0, mz = Z(Q.desk); wallFace(b, 'paint:#1d1e21', 'z', c, wz0, wz1, 0, T, 1, { h: T }); b.collide(0.3, L + 0.3, c - 0.15, (wz0 + wz1) / 2, { h: T + 2, wall: 1 });
    const slab = 1.9; for (let z = wz0 + 0.2; z < wz1 - 0.1; z += 0.2) if (Math.abs(z - mz) > slab + 0.05) b.box('timber:#84593c', 0.07, T - 0.3, 0.11, c + 0.05, 0.15, z);
    b.box('marbleGreen', 0.06, T - 0.3, slab * 2, c + 0.04, 0.15, mz); for (const s of [-1, 1]) b.box('bulb:#fff3e0', 0.02, T - 0.3, 0.03, c + 0.075, 0.15, mz + s * (slab + 0.02)); b.box('bulb:#fff3e0', 0.05, 0.02, L - 0.3, c + 0.12, T - 0.12, (wz0 + wz1) / 2); b.box('marbleDark', 0.03, 0.15, L, c + 0.06, 0, (wz0 + wz1) / 2);
    b.at(c + 0.075, 2.75, mz, HP, () => b.decal(3.2, 0.66, (g, w, h) => { mul(g, '#f4f5f7'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${h * 0.52}px ${SERIF}`; g.fillText('사장컴퍼니', w / 2, h * 0.34); g.font = `800 ${h * 0.24}px "Pretendard Variable", Pretendard, "Noto Sans KR", sans-serif`; g.fillText('안내   RECEPTION', w / 2, h * 0.82); }, 0, 0, 0, { ppm: 260 }));
    for (const z of [mz - 2.4, mz, mz + 2.4]) b.light(c + 0.9, 3, z, { color: '#ffe9cf', power: 0.8, r: 3.2 }); }
  yield;

  /* 기둥 넷: 눈으로 높이를 재게 해 주는 것 */
  const tube = (m, r, y, h, x, z) => { const g = new THREE.CylinderGeometry(r, r, h, 24, 1, h > 0.1).toNonIndexed(), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * r * 6.28, uv.getY(i) * h); b.geo(m, g, new THREE.Matrix4().makeTranslation(x, y + h / 2, z)); };
  for (const px of Q.cols) for (const pz of [zg, Z(Q.cols2)]) { const x = X(px); tube('plaster:#eceded', 0.4, 0, T, x, pz); tube('marbleDark', 0.42, 0, 0.9, x, pz); tube(STEEL, 0.428, 0.9, 0.035, x, pz); tube('bulb:#fff6e8', 0.412, T - 0.3, 0.03, x, pz); b.collide(0.74, 0.74, x, pz, { h: T }); }

  /* 유리벽: 남쪽 앞면과 동쪽 옆면. 문은 가운데에 세 벌 */
  const DH = 2.9, sets = [[-5.6, 2.5], [0, 3.5], [5.6, 2.5]].map(([u, w]) => ({ a: cx + u - w / 2, e: cx + u + w / 2, x: cx + u, w }));
  const glaze = (ax, c, a, e, side, gaps) => {
    const n = Math.round((e - a) / 1.75), posts = Array.from({ length: n + 1 }, (_, i) => a + (e - a) * i / n), clear = (u) => gaps.every((g) => u < g.a - 0.3 || u > g.e + 0.3);
    for (const u of posts) { const low = clear(u); along(ax, FR, u, 0.07, low ? 0 : DH + 0.3, T - (low ? 0 : DH + 0.3), c, 0.2); } for (const g of gaps) for (const u of [g.a, g.e]) along(ax, FR, u, 0.1, 0, DH + 0.3, c, 0.24);
    for (const [y, h, t] of [[DH, 0.3, 0.26], [5.1, 0.07, 0.16], [T - 0.16, 0.16, 0.24]]) along(ax, FR, (a + e) / 2, e - a, y, h, c, t); along(ax, 'glass:#d6e2e8', (a + e) / 2, e - a, DH + 0.3, T - DH - 0.46, c, 0.014);
    let u = a; for (const g of [...gaps, { a: e, e }]) { if (g.a - u > 0.2) { along(ax, FR, (u + g.a) / 2, g.a - u, 0, 0.12, c, 0.2); along(ax, 'glass:#d6e2e8', (u + g.a) / 2, g.a - u, 0.12, DH - 0.12, c, 0.014); along(ax, 'frost:#eef2f0', (u + g.a) / 2, g.a - u - 0.1, 1.12, 0.05, c + side * 0.01, 0.003); if (ax === 'x') b.collide(g.a - u, 0.3, (u + g.a) / 2, c, { h: T + 2, wall: 1, glass: 1 }); else b.collide(0.3, g.a - u, c, (u + g.a) / 2, { h: T + 2, wall: 1, glass: 1 }); } u = g.e; }
    for (const g of gaps) b.collide(g.e - g.a, 0.3, (g.a + g.e) / 2, c, { y: DH, h: T, wall: 1, glass: 1 });
  };
  glaze('x', zs, x0, x1, -1, sets); glaze('z', x1, zg, zs, -1, []);
  for (const s of sets) { const g = new THREE.Group(), lw = (s.w - 0.1) / 2, door = { x: s.x, z: zs, ax: 'x', w: s.w, kind: 'auto', open: 0, want: 0, lock: null, card: undefined, leaves: [], id: doors.length }; for (let i = 0; i < 2; i++) { const hinge = new THREE.Group(), pos = i ? s.e - 0.05 : s.a + 0.05; hinge.position.set(pos, 0.012, zs + 0.04); hinge.rotation.y = i ? Math.PI : 0; hinge.add(doorLeaf('auto', lw, DH - 0.03)); g.add(hinge); door.leaves.push({ hinge, base: hinge.rotation.y, pos: hinge.position.clone(), sign: i ? -1 : 1, lw }); } b.dynamic.push(g); doors.push(door); b.box('metal:#8d9093', s.w, 0.012, 0.3, s.x, 0, zs); }
  b.at(cx, DH + 0.02, zs - 0.16, Math.PI, () => PROPS.exitSign(b, { double: false }));
  yield;

  /* 게이트 줄 */
  const { posts, lanes, half } = laneXs, { post: W, long: L, tall: TH, wing: WH, reader: RD } = GATE;
  const pill = (w, l, n = 6) => { const r = w / 2, p = []; for (let i = 0; i <= n; i++) { const a = -HP + Math.PI * i / n; p.push([Math.sin(a) * r, l / 2 - r + Math.cos(a) * r]); } for (let i = 0; i <= n; i++) { const a = HP + Math.PI * i / n; p.push([Math.sin(a) * r, -l / 2 + r + Math.cos(a) * r]); } return p; };
  posts.forEach((u, i) => b.at(cx + u, 0, zg, 0, () => {
    const up = (m, w, l, h, y) => b.extrude(m, pill(w, l), h, 0, y + h / 2, 0, { rx: -HP });
    up('gloss:#141518', W - 0.05, L - 0.05, 0.07, 0); up('paint:#d9dce0', W, L, TH - 0.14, 0.07); up('gloss:#0e0f12', W + 0.012, L + 0.012, 0.055, TH - 0.06); for (const s of [-1, 1]) b.box('gloss:#16171b', 0.006, 0.56, L - 0.42, s * W / 2, 0.24, 0);
    // 사원증을 대는 자리. 들어갈 때도 나갈 때도 오른손 쪽 기둥이다
    const face = (z, ry) => { b.at(0, TH, z, ry, () => stamp(b, 'gateId', 150, 190, (g, w, h) => { fill(g, '#0e0f12', 0, 0, w, h); g.strokeStyle = '#f2f4f6'; g.lineWidth = 5; g.lineJoin = 'round'; g.strokeRect(38, 26, 74, 96); g.beginPath(); g.arc(75, 60, 13, 0, 7); g.stroke(); g.beginPath(); g.arc(75, 106, 24, Math.PI, 0); g.stroke(); txt(g, '사원증', 75, 156, 30, '#f2f4f6', { w: 700 }); }, 0.15, 0.19, 0, 0.0015, 0, { rx: -HP, glow: 1 })); };
    if (i > 0) face(RD, 0); if (i < posts.length - 1) face(-RD, Math.PI); b.collide(W + 0.02, L, 0, 0, { h: 1.12 });
  }));
  { const w = lanes[lanes.length - 1], u = posts[posts.length - 1]; for (const s of [-1, 1]) b.at(cx + u, 0.6, zg + s * (L / 2 + 0.002), s > 0 ? 0 : Math.PI, () => stamp(b, 'gateWide', 120, 120, (g, a, c) => { txt(g, '넓은', a / 2, c * 0.32, 34, '#17181b', { w: 800 }); txt(g, '통로', a / 2, c * 0.68, 34, '#17181b', { w: 800 }); }, 0.15, 0.15, 0, 0, 0)); void w; }
  // 날개와 불빛: 한 통로에 날개 둘, 불빛 다섯
  const wb = new Batch(); wb.box('glass:#cfe4ee', 1, WH, 0.014, 0.5, 0, 0); wb.box('frost:#dfe9ef', 0.022, WH, 0.018, 0.989, 0, 0); wb.box('frost:#dfe9ef', 1, 0.02, 0.018, 0.5, WH - 0.02, 0); wb.box('frost:#ffffff', 0.72, 0.045, 0.02, 0.52, WH * 0.72, 0); const lb = new Batch(); lb.box('glow:#ffffff', 1, 1, 1, 0, -0.5, 0);
  const root = new THREE.Group(), N = lanes.length, wings = wb.build().children.map((m) => { const q = new THREE.InstancedMesh(m.geometry, m.material, N * 2); q.name = m.name; q.renderOrder = m.renderOrder; q.frustumCulled = false; root.add(q); return q; }), lm = lb.build().children[0], lamps = new THREE.InstancedMesh(lm.geometry, lm.material, N * 5); lamps.name = 'glow'; lamps.frustumCulled = false; root.add(lamps); root.name = 'gates';
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color(), put = (k, x, y, z, w, h, d) => lamps.setMatrixAt(k, m4.compose(p3.set(x, y, z), q4.identity(), s3.set(w, h, d)));
  lanes.forEach(({ x, w }, j) => {
    const u = cx + x, k = j * 5, R = u + w / 2 + W / 2, V = u - w / 2 - W / 2; // 들어갈 때의 오른쪽 기둥과 나갈 때의 오른쪽 기둥
    put(k, R, TH + 0.003, zg + RD - 0.125, 0.16, 0.008, 0.014); put(k + 1, V, TH + 0.003, zg - RD + 0.125, 0.16, 0.008, 0.014); put(k + 2, R, 0.82, zg + L / 2 + 0.001, 0.12, 0.014, 0.006); put(k + 3, V, 0.82, zg - L / 2 - 0.001, 0.12, 0.014, 0.006); put(k + 4, u, 0.006, zg, w - 0.1, 0.006, 0.03);
    const swing = (e, dir) => { for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, len = w / 2 - 0.02; q4.setFromAxisAngle(UP, (i ? Math.PI : 0) + dir * s * 1.5 * e); m4.compose(p3.set(u - s * (w / 2 - 0.005), 0.06, zg), q4, s3.set(len, 1, 1)); for (const q of wings) { q.setMatrixAt(j * 2 + i, m4); q.instanceMatrix.needsUpdate = true; } } };
    const lamp = (c) => { if (door.lit === c) return; door.lit = c; col.set(c); for (let i = 0; i < 5; i++) lamps.setColorAt(k + i, col); lamps.instanceColor.needsUpdate = true; };
    const door = { x: u, z: zg, ax: 'x', w, kind: 'gate', open: 0, want: 0, lock: null, card: true, leaves: [], swing, lamp, unlockedUntil: 0, id: doors.length }; swing(0, 1); lamp(LAMP.idle); doors.push(door);
  });
  b.dynamic.push(root);
  // 게이트 줄 옆의 낮은 유리 난간
  for (const [a, e] of [[x0, X(Q.cols[0]) - 0.4], [X(Q.cols[0]) + 0.4, cx - half], [cx + half, X(Q.cols[1]) - 0.4], [X(Q.cols[1]) + 0.4, inner.x1]]) { const w = e - a, n = Math.max(1, Math.round(w / 1.3)); if (w < 0.1) continue; b.box('glass:#cfe4ee', w, 1.02, 0.016, (a + e) / 2, 0.06, zg); b.box(STEEL, w, 0.045, 0.06, (a + e) / 2, 1.08, zg); b.box(FR, w, 0.06, 0.08, (a + e) / 2, 0, zg); for (let i = 0; i <= n; i++) b.box(STEEL, 0.03, 1.08, 0.04, a + 0.02 + (w - 0.04) * i / n, 0, zg); b.collide(w, 0.1, (a + e) / 2, zg, { h: 1.13 }); }
}
export const LAMP = { idle: '#e8f0f6', go: '#35d07f', no: '#ff4a3d' };

/* 밖에서 본 앞모습: 유리 상자의 지붕, 문 위의 처마와 회사 이름, 앞마당 */
export function hallFront(b, sk, { F, X, Z }) {
  const Q = F.hall, T = Q.T, [, [a, , e]] = Q.rects, x0 = X(a), x1 = X(e), zs = Z(Q.south), zg = Z(Q.gate), cx = X(Q.x), w = x1 - x0 + 0.5, L = zs - zg + 0.5;
  sk.box('gloss:#1b1c1f', w, 0.5, L, (x0 + x1) / 2, T + 0.08, zg + L / 2 - 0.1); b.box('concrete:#b9bbbe', 0.3, T, zs - zg + 0.3, x0 - 0.17, 0, (zs + zg) / 2 + 0.15);
  b.box('gloss:#17181b', 15.4, 0.22, 2.9, cx, 3.25, zs + 1.55); b.box('bulb:#fff6e8', 14.6, 0.015, 0.12, cx, 3.236, zs + 2.3); for (const u of [-5.6, 0, 5.6]) b.light(cx + u, 3, zs + 1.6, { color: '#fff4e4', power: 1.1, r: 4 });
  b.at(cx, 4.02, zs + 2.7, 0, () => b.decal(10.5, 1.05, (g, W, H) => { g.fillStyle = '#ffffff'; g.font = `900 ${H * 0.78}px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SAJANG COMPANY', W / 2, H * 0.52, W * 0.99); }, 0, 0, 0, { ppm: 120 })); b.box('gloss:#17181b', 11, 0.05, 0.05, cx, 3.47, zs + 2.68);
}
