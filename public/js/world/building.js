// 도면(layout.js)을 읽어 한 층을 짓는다: 벽, 문, 창, 바닥, 천장, 계단, 간판, 가구, 부딪히는 영역, 조명 지도.
import * as THREE from 'three';
import { Batch, merge } from './batch.js';
import { material, patchLight, MODE } from './materials.js';
import { makeCanvas, CPU } from './textures.js';
import { FLOORS, PALS, WALLS } from './layout.js';
import { PROPS } from './props.js';
import { LIFE, DESKS } from './life.js';
import { HANGS, DESK_PAL } from './props_life.js';
import { bases } from '../look/plan.js';
import { RAW, isGoods, toneOf, woodOnly } from './tone.js';

export const WIDTH = 34; // 건물 가로(m)
export const FONT = '"Pretendard Variable", Pretendard, "Noto Sans KR", "WenQuanYi Zen Hei", sans-serif';
const SERIF = '"Noto Serif KR", "Nanum Myeongjo", serif';
const HP = Math.PI / 2, DOOR_H = 2.15, CAB = { w: 2.1, d: 2.1, h: 2.45, door: 1.2 };
export { CAB };
const STEP = { marble: 'step_marble', marbleDark: 'step_marble', marbleGreen: 'step_marble', terrazzo: 'step_marble', tileWhite: 'step_tile', tileGrey: 'step_tile', tileBlack: 'step_tile', tileCheck: 'step_tile', raised: 'step_metal', wood: 'step_wood', woodDark: 'step_wood', deck: 'step_deck', concreteFloor: 'step_concrete', epoxy: 'step_concrete', pavement: 'step_concrete', asphalt: 'step_concrete', grass: 'step_grass' };
export const stepSound = (f) => STEP[f] || 'step_carpet';

export function planOf(f) { const F = FLOORS[f], [x0, y0, x1, y1] = F.b, S = WIDTH / (x1 - x0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; return { F, S, x: (v) => (v - cx) * S, z: (v) => (v - cy) * S, w: WIDTH, d: (y1 - y0) * S }; }

// 사각형 a 에서 b 를 뺀 나머지들
const cutRect = (a, b) => { const [x0, y0, x1, y1] = a, X0 = Math.max(x0, b[0]), Y0 = Math.max(y0, b[1]), X1 = Math.min(x1, b[2]), Y1 = Math.min(y1, b[3]); if (X0 >= X1 || Y0 >= Y1) return [a]; const o = []; if (Y0 > y0) o.push([x0, y0, x1, Y0]); if (Y1 < y1) o.push([x0, Y1, x1, y1]); if (X0 > x0) o.push([x0, Y0, X0, Y1]); if (X1 < x1) o.push([X1, Y0, x1, Y1]); return o; };
const inside = (r, x, y) => x >= r[0] && y >= r[1] && x < r[2] && y < r[3];
export function roomPx(F, x, y) { for (const r of F.rooms) if (inside(r.r, x, y) && !(r.cut && inside(r.cut, x, y))) return r; return null; }

// 구석이 어두워지는 벽면 한 장. along: 벽 방향 단위벡터, n: 바라보는 쪽
function wallFace(b, mat, ax, c, p0, p1, y0, y1, side, o = {}) {
  const H = o.h || 3, us = [p0], ends = o.ends || [false, false]; if (ends[0] && p1 - p0 > 0.9) us.push(p0 + 0.12, p0 + 0.45); if (ends[1] && p1 - p0 > 0.9) us.push(p1 - 0.45, p1 - 0.12); us.push(p1);
  const ys = [y0, ...[0.1, 0.4, H - 0.55, H - 0.12].filter((v) => v > y0 + 0.02 && v < y1 - 0.02), y1]; const P = [], N = [], U = [], C = [];
  const shade = (u, y) => { const f = y < 0.45 ? 0.74 + 0.26 * Math.sqrt(Math.max(0, y) / 0.45) : 1, t = y > H - 0.55 ? 0.8 + 0.2 * Math.sqrt(Math.max(0, H - y) / 0.55) : 1; let e = 1; if (ends[0]) e = Math.min(e, 0.78 + 0.22 * Math.sqrt(Math.min(1, (u - p0) / 0.45))); if (ends[1]) e = Math.min(e, 0.78 + 0.22 * Math.sqrt(Math.min(1, (p1 - u) / 0.45))); return f * t * e; };
  const pt = (u, y) => { if (ax === 'x') { P.push(u, y, c); N.push(0, 0, side); U.push((u - (o.u0 || 0)) * side, y); } else { P.push(c, y, u); N.push(side, 0, 0); U.push(-u * side, y); } const k = shade(u, y); C.push(k, k, k); };
  const flip = ax === 'x' ? side > 0 : side < 0;
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) { const a = [us[i], ys[j]], d = [us[i + 1], ys[j]], e = [us[i + 1], ys[j + 1]], f = [us[i], ys[j + 1]]; for (const q of flip ? [a, d, e, a, e, f] : [a, e, d, a, f, e]) pt(...q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); b.geo(mat, g);
}
// 판벽 세로 띠: 판보다 어두운 같은 나무
const batten = (m) => 'timber:#' + new THREE.Color(m.slice(7)).multiplyScalar(0.62).getHexString();
const flat = (b, mat, x0, z0, x1, z1, y, up, tint = 1) => { const g = new THREE.BufferGeometry(), v = up ? [[x0, z1], [x1, z1], [x1, z0], [x0, z1], [x1, z0], [x0, z0]] : [[x0, z0], [x1, z0], [x1, z1], [x0, z0], [x1, z1], [x0, z1]]; g.setAttribute('position', new THREE.Float32BufferAttribute(v.flatMap(([x, z]) => [x, y, z]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.flatMap(() => [0, up ? 1 : -1, 0]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(v.flatMap(([x, z]) => [x, -z]), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(v.flatMap(() => [tint, tint, tint]), 3)); b.geo(mat, g); };

/* ---------- 문짝 ---------- */
const leafCache = new Map();
function leafMesh(key, make) { if (!leafCache.has(key)) { const b = new Batch(); make(b); leafCache.set(key, b.build()); } return leafCache.get(key).clone(); }
function handle(b, x, z, col = 'metal:#b9bcc0') { for (const s of [-1, 1]) { b.cyl(col, 0.024, 0.024, 0.012, x, 1.0 - 0.006, s * (z + 0.006), { rx: HP, seg: 14 }); b.cyl(col, 0.009, 0.009, 0.05, x, 0.975, s * (z + 0.03), { rx: HP, seg: 8 }); b.box(col, 0.13, 0.018, 0.014, x + (x > 0 ? -0.055 : 0.055), 0.991, s * (z + 0.052), { r: 0.006 }); } }
function doorLeaf(kind, w, h) {
  return leafMesh(`${kind}|${w.toFixed(2)}|${h}`, (b) => {
    // 경첩이 원점, 문은 +X 쪽
    const cx = w / 2, T = 0.042;
    if (kind === 'gate') {
      // 공항 e-Gate 풀사이즈 강화유리 스윙 도어: 스테인리스 힌지 클램프 + 투명 강화유리 + 공항 안전 띠
      b.box('glass:#d8eef9', Math.max(0.08, w - 0.03), h, 0.014, cx + 0.015, 0, 0);
      b.box('chrome:#d5d9df', 0.06, h * 0.22, 0.038, 0.03, h * 0.14, 0, { r: 0.004 });
      b.box('chrome:#d5d9df', 0.06, h * 0.22, 0.038, 0.03, h * 0.62, 0, { r: 0.004 });
      b.box('chrome:#cfd4da', w, 0.016, 0.02, cx, h - 0.008, 0);
      b.box('chrome:#cfd4da', 0.014, h, 0.018, w - 0.007, 0, 0);
      b.decal(Math.max(0.12, w - 0.08), 0.22, (g, W, H) => {
        g.fillStyle = 'rgba(255,255,255,.88)';
        g.fillRect(0, H * 0.26, W, H * 0.16);
        g.fillStyle = 'rgba(56,189,248,.92)';
        g.fillRect(0, H * 0.52, W, H * 0.1);
        g.fillStyle = 'rgba(255,255,255,.55)';
        g.fillRect(0, H * 0.7, W, H * 0.08);
      }, cx + 0.01, h * 0.56, 0.0085, { ppm: 160 });
      return;
    }
    if (kind === 'glass' || kind === 'auto') { const M = 'gloss:#1f2023'; b.box('glass:#e2e8ec', w - 0.08, h - 0.16, 0.012, cx, 0.1, 0); b.box(M, w, 0.1, T, cx, 0, 0); b.box(M, w, 0.06, T, cx, h - 0.06, 0); for (const x of [0.02, w - 0.02]) b.box(M, 0.04, h, T, x, 0, 0); if (kind === 'glass') for (const s of [-1, 1]) { b.cyl('metal:#c4c7ca', 0.014, 0.014, 0.9, w - 0.12, 0.65, s * 0.055, { seg: 10 }); for (const y of [0.72, 1.46]) b.cyl('metal:#c4c7ca', 0.008, 0.008, 0.05, w - 0.12, y, s * 0.03, { rx: HP, seg: 6 }); } b.decal(w - 0.1, 0.12, (g, W, H) => { g.fillStyle = 'rgba(235,240,238,.75)'; for (let i = 0; i < W; i += 14) g.fillRect(i, H * 0.3, 7, H * 0.4); }, cx, 1.15, 0.008, { ppm: 100 }); return; }
    if (kind === 'steel' || kind === 'double') { const M = 'paint:#5b5e64'; b.box(M, w, h, T, cx, 0, 0, { r: 0.003 }); for (const s of [-1, 1]) { b.box('paint:#3c3e43', 0.22, 0.62, 0.006, w * 0.66, 1.22, s * (T / 2 + 0.002)); b.box('glassDark:#b4bcc4', 0.17, 0.57, 0.008, w * 0.66, 1.245, s * (T / 2 + 0.004)); b.box('metal:#a9adb0', w - 0.1, 0.24, 0.003, cx, 0.03, s * (T / 2 + 0.001)); } handle(b, w - 0.08, T / 2); b.box('metal:#8d9194', 0.24, 0.05, 0.05, 0.18, h - 0.12, T / 2 + 0.025); return; }
    const M = kind === 'exec' ? 'timber:#252527' : 'timber:#323235', D = kind === 'exec' ? 'chrome:#c4c8cd' : 'chrome:#c4c8cd'; b.box(M, w, h, T, cx, 0, 0, { r: 0.003, rz: 0 });
    for (const s of [-1, 1]) { if (kind === 'exec') for (const [y, ph] of [[0.18, 0.72], [1.08, 0.88]]) { b.box(D, w - 0.24, ph, 0.004, cx, y, s * T / 2, { r: 0 }); b.box(M, w - 0.254, ph - 0.014, 0.008, cx, y + 0.007, s * T / 2, { r: 0 }); b.box(M, w - 0.34, ph - 0.1, 0.022, cx, y + 0.05, s * T / 2, { r: 0.006 }); } else { b.box(D, 0.008, h - 0.02, 0.003, w * 0.72, 0.01, s * (T / 2 + 0.0005)); b.box('metal:#a9adb0', w - 0.08, 0.18, 0.003, cx, 0.03, s * (T / 2 + 0.001)); } }
    handle(b, w - 0.08, T / 2, 'chrome:#dcdfe2');
  });
}

export function buildFloor(f, o) { const g = buildSteps(f, o); for (;;) { const r = g.next(); if (r.done) return r.value; } }
// 한 번에 다 지으면 화면이 멈추므로 조금씩 나눠 짓는다
export function* buildSteps(f, { logo = null } = {}) {
  const { F, x: X, z: Z, S, d } = planOf(f), b = new Batch(), sk = new Batch(), H = F.h, palAt = (px, py) => roomPx(F, px, py)?.pal || (F.roof ? 'deck' : 'hall'), doors = [], ramps = [], fronts = []; const RX = (r) => [X(r[0]), Z(r[1]), X(r[2]), Z(r[3])];
  const roomAt = (x, z) => roomPx(F, x / S + (F.b[0] + F.b[2]) / 2, z / S + (F.b[1] + F.b[3]) / 2);
  const shaftW = RX(F.shaft.r), inShaft = (x, z) => x > shaftW[0] && x < shaftW[2] && z > shaftW[1] && z < shaftW[3], out = (x, z) => x < X(F.b[0]) || x > X(F.b[2]) || z < Z(F.b[1]) || z > Z(F.b[3]);
  const styleAt = (x, z) => { if (inShaft(x, z)) return null; if (out(x, z)) return 'out'; const r = roomAt(x, z); if (!r) return 'out'; if (r.open) return 'out'; if (r.stair) return null; return WALLS[r.w] || WALLS.corridor; };
  const edgesX = [...new Set(F.rooms.flatMap((r) => [X(r.r[0]), X(r.r[2])]))], edgesZ = [...new Set(F.rooms.flatMap((r) => [Z(r.r[1]), Z(r.r[3])]))];

  b.tone = sk.tone = woodOnly;
  // 벽 한 쪽 면 (방이 바뀌는 곳에서 끊는다)
  const HALLS = [WALLS.corridor, WALLS.lobby, WALLS.execHall];
  const face = (ax, c, a, e, y0, y1, side, t, corner, shaft) => {
    const at = c + side * t / 2, cuts = [a, ...(ax === 'x' ? edgesX : edgesZ).filter((v) => v > a + 0.02 && v < e - 0.02).sort((p, q) => p - q), e];
    let run = null; const flush = () => { if (!run) return; const { s, a: p, e: q } = run; run = null; if (!s) return; const o = { h: H, ends: [corner[0] && p === a || p !== a, corner[1] && q === e || q !== e] };
      if (s === 'out') { wallFace(b, F.roof ? 'concrete' : 'brick', ax, at, p, q, y0, F.roof ? y1 : y1, side, { ...o, h: 99 }); return; }
      const w = s.wains; if (w && y0 < w.h) { const top = Math.min(y1, w.h); wallFace(b, w.m, ax, at, p, q, y0, top, side, o); if (y1 > w.h) { wallFace(b, s.m, ax, at, p, q, w.h, y1, side, o); const P = p + (corner[0] && p === a ? 0.005 : 0), Q = q - (corner[1] && q === e ? 0.005 : 0), L = Q - P; ax === 'x' ? b.box(w.cap, L, 0.05, 0.035, (P + Q) / 2, w.h - 0.02, at + side * 0.0175, { r: 0.006 }) : b.box(w.cap, 0.035, 0.05, L, at + side * 0.0175, w.h - 0.02, (P + Q) / 2, { r: 0.006 }); if (w.m.startsWith('timber')) for (let u = p + 0.3; u < q - 0.1; u += 0.6) ax === 'x' ? b.box(batten(w.m), 0.05, w.h - 0.14, 0.014, u, 0.12, at + side * 0.007) : b.box(batten(w.m), 0.014, w.h - 0.14, 0.05, at + side * 0.007, 0.12, u); } }
      else wallFace(b, s.m, ax, at, p, q, y0, y1, side, o);
      for (const h of s.line || []) if (h > y0 && h < y1) boxA(ax, 'chrome:#c4c8cd', (p + q) / 2, q - p, h, 0.012, at + side * 0.004, 0.008);
      if (s.seam) for (let k = Math.ceil((p + 0.12) / s.seam); k * s.seam < q - 0.12; k++) boxA(ax, 'metal:#aeb2b8', k * s.seam, 0.007, Math.max(y0, w && y0 < w.h ? w.h : 0), y1 - Math.max(y0, w && y0 < w.h ? w.h : 0), at + side * 0.002, 0.004);
      if (y0 === 0 && y1 > s.baseH) { const L = q - p; ax === 'x' ? b.box(s.base, L, s.baseH, 0.016, (p + q) / 2, 0, at + side * 0.008) : b.box(s.base, 0.016, s.baseH, L, at + side * 0.008, 0, (p + q) / 2); } };
    for (let i = 0; i < cuts.length - 1; i++) { const m = (cuts[i] + cuts[i + 1]) / 2, s0 = ax === 'x' ? styleAt(m, at + side * 0.12) : styleAt(at + side * 0.12, m), s = shaft && HALLS.includes(s0) ? WALLS.shaft : s0; if (run && run.s === s) run.e = cuts[i + 1]; else { flush(); run = { s, a: cuts[i], e: cuts[i + 1] }; } } flush();
  };
  const boxA = (ax, mat, u, w, y, h, c, t, o) => (ax === 'x' ? b.box(mat, w, h, t, u, y, c, o) : b.box(mat, t, h, w, c, y, u, o));
  const hit = (ax, a, e, c, t, y, h, o = {}) => (ax === 'x' ? b.collide(e - a, t, (a + e) / 2, c, { y, h, wall: 1, ...o }) : b.collide(t, e - a, c, (a + e) / 2, { y, h, wall: 1, ...o }));

  for (const [x0, y0, x1, y1, o = {}] of F.walls) { yield;
    const ax = y0 === y1 ? 'x' : 'z', c = ax === 'x' ? Z(y0) : X(x0), t = o.ext ? 0.3 : 0.16, ext = o.ext ? 0.15 : 0.08, A = (ax === 'x' ? X(x0) : Z(y0)) - ext, E = (ax === 'x' ? X(x1) : Z(y1)) + ext, T = ax === 'x' ? X : Z;
    const ops = (o.ops || []).map(([k, a, e, q = {}]) => ({ k, a: T(a), e: T(e), ...q })).sort((p, q) => p.a - q.a); let u = A;
    const solid = (a, e, y, top, corner = [false, false]) => { for (const s of [-1, 1]) face(ax, c, a, e, y, top, s, t, corner); };
    for (const p of [...ops, null]) {
      const e = p ? p.a : E; if (e - u > 0.01) { solid(u, e, 0, H, [u === A, e === E]); hit(ax, u, e, c, t, 0, H + 3); }
      if (!p) break; u = p.e; const W = p.e - p.a, mid = (p.a + p.e) / 2, FR = 'gloss:#1d1e21';
      const jamb = (y, h, mat, dep = t + 0.03) => { for (const q of [p.a, p.e]) boxA(ax, mat, q + (q === p.a ? 0.03 : -0.03), 0.06, y, h, c, dep, { r: 0.004 }); };
      if (p.k === 'door' || p.k === 'arch' || p.k === 'auto' || p.k === 'gate') {
        const h = p.k === 'door' ? DOOR_H : 2.5;
        if (p.k === 'gate') {
          // 공항식 터미널 보안 게이트: 위쪽은 두꺼운 벽 대신 탁 트인 유리 트랜섬 + 매달린 갠트리 아치와 통로 번호판(01~04)
          hit(ax, p.a, p.e, c, t, h, H - h + 3, { glass: 1 });
          jamb(0, H, 'chrome:#c8ccd2', t + 0.02);
          boxA(ax, 'gloss:#14161a', mid, W, h - 0.18, 0.28, c, 0.24, { r: 0.008 });
          boxA(ax, 'chrome:#d5d9df', mid, W + 0.02, h - 0.19, 0.022, c, 0.26);
          boxA(ax, 'chrome:#d5d9df', mid, W + 0.02, h + 0.09, 0.022, c, 0.26);
          boxA(ax, 'glass:#d6e2e8', mid, W - 0.08, h + 0.11, Math.max(0.05, H - h - 0.12), c, 0.014);
          boxA(ax, 'metal:#8d9093', mid, W, 0, 0.01, c, 0.18);
          const inner = W - 0.12, lanes = Math.max(2, Math.min(4, Math.floor(inner / 1.25))), pw = 0.24, pd = 1.38, ph = 1.04, laneW = (inner - (lanes + 1) * pw) / lanes, flapH = 1.22;
          // 갠트리 양면 상단 메인 헤더 + 각 통로 바로 위 01~04 게이트 번호판
          for (const sd of [-1, 1]) {
            const gz = c + sd * 0.128, gry = ax === 'x' ? (sd > 0 ? 0 : Math.PI) : sd * HP;
            b.at(ax === 'x' ? mid : gz, h - 0.04, ax === 'x' ? gz : mid, gry, () => {
              b.decal(W - 0.24, 0.22, (g2, ww, hh) => {
                g2.fillStyle = '#101319'; g2.fillRect(0, 0, ww, hh);
                g2.fillStyle = '#38bdf8'; g2.fillRect(0, hh - 4, ww, 4);
                g2.fillStyle = '#94a3b8'; g2.textAlign = 'left'; g2.textBaseline = 'middle';
                g2.font = `700 ${Math.round(hh * 0.22)}px ${FONT}`;
                g2.fillText('SAJANG TERMINAL · AUTOMATED ID GATE', 18, hh * 0.28);
                g2.fillStyle = '#f8fafc'; g2.font = `800 ${Math.round(hh * 0.34)}px ${FONT}`;
                g2.fillText(sd > 0 ? '출근 보안 검색대 · 사원증을 태그해 주세요' : '로비 출구 게이트 · 사원증 태그', 18, hh * 0.68);
                g2.fillStyle = '#22c55e'; g2.textAlign = 'right'; g2.font = `800 ${Math.round(hh * 0.28)}px ${FONT}`;
                g2.fillText('AUTO GATE OPEN', ww - 18, hh * 0.52);
              }, 0, 0, 0.004, { ppm: 260, glow: 1 });
            });
          }
          // 스테인리스 공항 e-Gate 본체 기둥 (5개) + 양면 RFID 태그 패드 + 전면 화살표 LED
          for (let i = 0; i <= lanes; i++) {
            const u = p.a + 0.06 + pw / 2 + i * (pw + laneW), px = ax === 'x' ? u : c, pz = ax === 'x' ? c : u;
            b.at(px, 0, pz, ax === 'x' ? 0 : HP, () => {
              b.box('gloss:#181a1f', pw - 0.02, 0.07, pd - 0.04, 0, 0, 0);
              b.box('chrome:#d4d8de', pw, ph - 0.12, pd, 0, 0.07, 0, { r: 0.024 });
              b.box('gloss:#14161a', pw - 0.045, ph - 0.24, pd - 0.14, 0, 0.14, 0, { r: 0.012 });
              b.box('gloss:#0f1115', pw + 0.012, 0.055, pd + 0.02, 0, ph - 0.055, 0, { r: 0.018 });
              b.box('glow:#38bdf8', pw + 0.006, 0.012, pd - 0.16, 0, 0.072, 0);
              for (const sd of [-1, 1]) {
                // 상단 사원증 RFID 리더기
                b.box('gloss:#0f172a', pw - 0.05, 0.016, 0.22, 0, ph - 0.002, sd * (pd / 2 - 0.16), { r: 0.004 });
                b.decal(pw - 0.07, 0.18, (g2, ww, hh) => {
                  g2.fillStyle = '#0f172a'; g2.fillRect(0, 0, ww, hh);
                  g2.strokeStyle = '#38bdf8'; g2.lineWidth = 5; g2.strokeRect(8, 8, ww - 16, hh - 16);
                  g2.fillStyle = '#e0f2fe'; g2.textAlign = 'center'; g2.textBaseline = 'middle';
                  g2.font = `900 ${Math.round(ww * 0.28)}px ${FONT}`; g2.fillText('ID', ww / 2, hh * 0.36);
                  g2.fillStyle = '#38bdf8'; g2.font = `800 ${Math.round(ww * 0.18)}px ${FONT}`; g2.fillText('TAG', ww / 2, hh * 0.7);
                }, 0, ph + 0.015, sd * (pd / 2 - 0.16), { rx: -HP, ppm: 360, glow: 1 });
                // 진입 LED 화살표
                b.at(0, 0.74, sd * (pd / 2 + 0.004), sd > 0 ? 0 : Math.PI, () => {
                  b.decal(pw - 0.06, 0.2, (g2, ww, hh) => {
                    g2.fillStyle = '#0b0e14'; g2.fillRect(0, 0, ww, hh);
                    g2.fillStyle = '#22c55e'; g2.beginPath(); g2.moveTo(ww / 2, hh * 0.16); g2.lineTo(ww * 0.82, hh * 0.54); g2.lineTo(ww * 0.62, hh * 0.54); g2.lineTo(ww * 0.62, hh * 0.86); g2.lineTo(ww * 0.38, hh * 0.86); g2.lineTo(ww * 0.38, hh * 0.54); g2.lineTo(ww * 0.18, hh * 0.54); g2.closePath(); g2.fill();
                  }, 0, 0, 0.004, { ppm: 280, glow: 1 });
                });
              }
              b.collide(pw + 0.02, pd, 0, 0, { h: 1.08 });
            });
          }
          // 4개 통로: 상단 통로 번호판(01~04) + 양쪽 강화유리 스윙 도어 + 상태 LED 바
          for (let j = 0; j < lanes; j++) {
            const lu0 = p.a + 0.06 + pw + j * (pw + laneW), lu1 = lu0 + laneW, lu = (lu0 + lu1) / 2, wingW = laneW / 2 - 0.018;
            const num = String(j + 1).padStart(2, '0');
            for (const sd of [-1, 1]) {
              const sz = c + sd * 0.08, sry = ax === 'x' ? (sd > 0 ? 0 : Math.PI) : sd * HP;
              b.at(ax === 'x' ? lu : sz, h - 0.41, ax === 'x' ? sz : lu, sry, () => {
                for (const rx of [-0.14, 0.14]) b.cyl('chrome:#cfd4da', 0.008, 0.008, 0.05, rx, 0.19, 0, { seg: 8 });
                b.box('gloss:#14161a', 0.46, 0.2, 0.024, 0, 0, 0, { r: 0.005 });
                b.decal(0.42, 0.17, (g2, ww, hh) => {
                  g2.fillStyle = '#0f172a'; g2.fillRect(0, 0, ww, hh);
                  g2.fillStyle = '#22c55e'; g2.fillRect(0, 0, 8, hh);
                  g2.fillStyle = '#f8fafc'; g2.textBaseline = 'middle'; g2.textAlign = 'left';
                  g2.font = `900 ${Math.round(hh * 0.56)}px ${FONT}`; g2.fillText(num, 18, hh * 0.52);
                  g2.fillStyle = '#38bdf8'; g2.textAlign = 'right'; g2.font = `800 ${Math.round(hh * 0.28)}px ${FONT}`;
                  g2.fillText('GATE', ww - 14, hh * 0.34);
                  g2.fillStyle = '#4ade80'; g2.font = `800 ${Math.round(hh * 0.3)}px ${FONT}`;
                  g2.fillText('↓ OPEN', ww - 14, hh * 0.72);
                }, 0, 0.1, 0.0135, { ppm: 360, glow: 1 });
              });
            }
            const g = new THREE.Group();
            const ledMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', toneMapped: false });
            const ledGeo = new THREE.BoxGeometry(0.02, 0.018, pd - 0.38);
            for (const s of [-1, 1]) {
              const bar = new THREE.Mesh(ledGeo, ledMat);
              const bu = lu + s * (laneW / 2 + 0.008);
              bar.position.set(ax === 'x' ? bu : c, ph + 0.008, ax === 'x' ? c : bu);
              if (ax !== 'x') bar.rotation.y = HP;
              g.add(bar);
            }
            const door = { x: ax === 'x' ? lu : c, z: ax === 'x' ? c : lu, ax, w: laneW, kind: 'gate', open: 0, want: 0, lock: null, card: true, leaves: [], ledMat, unlockedUntil: 0, id: doors.length };
            for (let i = 0; i < 2; i++) {
              const hinge = new THREE.Group(), m = doorLeaf('gate', wingW, flapH);
              const pos = i ? lu1 - 0.008 : lu0 + 0.008;
              hinge.position.set(ax === 'x' ? pos : c, 0.08, ax === 'x' ? c : pos);
              hinge.rotation.y = (ax === 'x' ? 0 : -HP) + (i ? Math.PI : 0);
              hinge.add(m); g.add(hinge);
              door.leaves.push({ hinge, base: hinge.rotation.y, pos: hinge.position.clone(), sign: i ? -1 : 1, lw: wingW });
            }
            b.dynamic.push(g); doors.push(door);
          }
        } else {
        solid(p.a, p.e, h, H); flat(b, 'plaster:#d4d5d8', ...(ax === 'x' ? [p.a, c - t / 2, p.e, c + t / 2] : [c - t / 2, p.a, c + t / 2, p.e]), h, false, 0.8); hit(ax, p.a, p.e, c, t, h, H - h + 3);
        const wood = p.k === 'arch' ? 'chrome:#b9bdc3' : p.kind === 'wood' ? 'timber:#1f1f21' : p.kind === 'exec' ? 'timber:#1b1b1d' : FR; jamb(0, h, wood); boxA(ax, wood, mid, W, h - 0.06, 0.06, c, t + 0.03, { r: 0.004 }); if (p.k !== 'arch') boxA(ax, 'metal:#8d9093', mid, W, 0, 0.012, c, 0.12);
        if (p.k !== 'arch') {
          const kind = p.k === 'auto' ? 'auto' : p.kind, inner = W - 0.12, two = kind === 'auto' || kind === 'double', lw = two ? inner / 2 : inner, g = new THREE.Group(), door = { x: ax === 'x' ? mid : c, z: ax === 'x' ? c : mid, ax, w: W, kind, open: 0, want: 0, lock: p.lock || null, card: p.card, leaves: [], stair: p.stair, id: doors.length };
          for (let i = 0; i < (two ? 2 : 1); i++) { const hinge = new THREE.Group(), m = doorLeaf(kind, lw, h - 0.075); const pos = i ? p.e - 0.06 : p.a + 0.06; hinge.position.set(ax === 'x' ? pos : c, 0.012, ax === 'x' ? c : pos); hinge.rotation.y = (ax === 'x' ? 0 : -HP) + (i ? Math.PI : 0); hinge.add(m); g.add(hinge); door.leaves.push({ hinge, base: hinge.rotation.y, pos: hinge.position.clone(), sign: i ? -1 : 1, lw }); }
          b.dynamic.push(g); doors.push(door); if (p.lock) hit(ax, p.a, p.e, c, 0.1, 0, h);
          const sA = roomAt(ax === 'x' ? mid : c - 0.4, ax === 'x' ? c - 0.4 : mid), sB = roomAt(ax === 'x' ? mid : c + 0.4, ax === 'x' ? c + 0.4 : mid);
          const hallish = (r) => r && /hall|lobby|roof|board|evhall|vestibule/.test(r.id), dest = hallish(sA) && !hallish(sB) ? [sB, -1] : hallish(sB) && !hallish(sA) ? [sA, 1] : null;
          if (dest && dest[0]) { const [r, sd] = dest; door.hall = sd; const ry = ax === 'x' ? (sd > 0 ? 0 : Math.PI) : sd * HP, off = c + sd * (t / 2 + 0.012), free = (u) => signRoom(F, X, Z, ax, c, sd, t, u - 0.27, u + 0.27), left = p.a - (p.card ? 0.66 : 0.36), over = !free(p.e + 0.36) && !free(left), su = free(p.e + 0.36) ? p.e + 0.36 : over ? mid : left; const place = (u, y, fn) => b.at(ax === 'x' ? u : off, y, ax === 'x' ? off : u, ry, fn);
            if (p.sign) { place(su - 0.06, 0.15, () => PROPS.restSign(b, { kind: p.sign })); }
            else place(su, over ? h + 0.3 : 1.56, () => { b.box('chrome:#c4c8cd', 0.512, 0.202, 0.01, 0, -0.101, 0.002, { r: 0.002 }); b.box('gloss:#131416', 0.5, 0.19, 0.014, 0, -0.095, 0.004, { r: 0.003 }); const line = PALS[r.pal]?.line || '#c9ccd1'; b.decal(0.48, 0.17, (g2, w, hh) => { g2.fillStyle = '#131416'; g2.fillRect(0, 0, w, hh); g2.fillStyle = line; g2.fillRect(w * 0.05, hh * 0.62, w * 0.9, 4); g2.fillStyle = '#f6f7f8'; g2.textBaseline = 'middle'; let s = hh * 0.46; g2.font = `800 ${s}px ${FONT}`; const nm = p.name || r.name; while (g2.measureText(nm).width > w * 0.9) { s -= 2; g2.font = `800 ${s}px ${FONT}`; } g2.fillText(nm, w * 0.05, hh * 0.38); g2.fillStyle = '#c2c5ca'; g2.font = `600 ${hh * 0.17}px ${FONT}`; g2.fillText(p.name ? '' : r.en || '', w * 0.05, hh * 0.8, w * 0.9); }, 0, 0, 0.0125, { ppm: 420 }); });
            if (p.card) place(p.a - 0.22, 0, () => PROPS.cardReader(b, {})); }
        }
        }
      } else {
        const g = p.k === 'glass', sill = p.sill ?? (g ? 0 : 0.9), head = g ? 2.5 : p.head ?? Math.min(H - 0.35, 2.62), wh = head - sill; if (sill > 0) solid(p.a, p.e, 0, sill); solid(p.a, p.e, head, H); hit(ax, p.a, p.e, c, t, 0, H + 3, { glass: 1 });
        const fr = o.ext ? 'gloss:#232427' : 'gloss:#1d1e21', n = Math.max(1, Math.round(W / (g ? 1.1 : 0.95))); for (const q of [p.a + 0.025, p.e - 0.025]) boxA(ax, fr, q, 0.05, sill, wh, c, 0.09); for (const y of [sill, head - 0.05]) boxA(ax, fr, mid, W, y, 0.05, c, 0.09); for (let i = 1; i < n; i++) boxA(ax, fr, p.a + W * i / n, 0.04, sill, wh, c, 0.07); if (!g && wh > 1.2) boxA(ax, fr, mid, W, sill + wh * 0.68, 0.04, c, 0.07);
        boxA(ax, p.frost ? 'frost:#e4e8ec' : 'glass:#d6e2e8', mid, W - 0.06, sill + 0.03, wh - 0.06, c, 0.012);
        for (const y of [sill, head]) if (y > 0) flat(b, 'plaster:#d4d5d8', ...(ax === 'x' ? [p.a, c - t / 2, p.e, c + t / 2] : [c - t / 2, p.a, c + t / 2, p.e]), y, y === sill, 0.92); for (const [q, sg] of [[p.a, 1], [p.e, -1]]) if (!ops.some((v) => v !== p && (Math.abs(v.a - q) < 0.01 || Math.abs(v.e - q) < 0.01))) wallFace(b, 'plaster:#d4d5d8', ax === 'x' ? 'z' : 'x', q, c - t / 2, c + t / 2, sill, head, sg, { h: 99 });
        if (o.ext && !p.frost) { const inS = ax === 'x' ? (c < 0 ? 1 : -1) : (c < 0 ? 1 : -1), off = c + inS * (t / 2 + 0.05); boxA(ax, 'gloss:#e6e7e9', mid, W + 0.12, sill - 0.03, 0.035, c + inS * (t / 2 + 0.03), 0.14, { r: 0.006 }); boxA(ax, 'paint:#d9dadd', mid, W + 0.08, head - 0.02, 0.09, off, 0.07, { r: 0.01 }); const drop = 0.25 + ((Math.abs(p.a * 7) | 0) % 4) * 0.14; boxA(ax, 'fabric:#dcdde0', mid, W + 0.02, head - drop, drop, off, 0.006); boxA(ax, 'paint:#a9abb0', mid, W + 0.02, head - drop - 0.02, 0.025, off, 0.016); if (sill > 0.8) { b.at(ax === 'x' ? mid : c + inS * t / 2, 0, ax === 'x' ? c + inS * t / 2 : mid, ax === 'x' ? (inS > 0 ? 0 : Math.PI) : inS * HP, () => { if (W > 1.6 && !blocked(F, X, Z, ax === 'x' ? mid : c + inS * 0.4, ax === 'x' ? c + inS * 0.4 : mid)) PROPS.radiator(b, { w: Math.min(1.4, W - 0.4) }); }); } }
        if (g || p.inner) { const y = 1.1; for (const s of [-1, 1]) boxA(ax, 'frost:#eef2f0', mid, W - 0.1, y, 0.22, c + s * 0.009, 0.002); }
      }
    }
  }
  // 옥상 난간
  for (const [x0, y0, x1, y1] of F.parapet || []) { const ax = y0 === y1 ? 'x' : 'z', a = ax === 'x' ? X(x0) : Z(y0), e = ax === 'x' ? X(x1) : Z(y1), c = ax === 'x' ? Z(y0) : X(x0); boxA(ax, 'concrete', (a + e) / 2, e - a + 0.24, 0, 0.42, c, 0.24); boxA(ax, 'paint:#8b8a85', (a + e) / 2, e - a + 0.3, 0.42, 0.05, c, 0.3); const n = Math.ceil((e - a) / 4); b.at(ax === 'x' ? 0 : c, 0.47, ax === 'x' ? c : 0, ax === 'x' ? 0 : HP, () => { for (let i = 0; i < n; i++) b.at(ax === 'x' ? a + (i + 0.5) * (e - a) / n : -(a + (i + 0.5) * (e - a) / n), 0, 0, 0, () => PROPS.railing(b, { w: (e - a) / n })); }); hit(ax, a, e, c, 0.3, 0, 4); }

  /* 엘리베이터 앞벽과 통로 */
  const [sx0, sz0, sx1, sz1] = shaftW, side = F.shaft.door === 'S' ? 1 : -1, zF = Z(F.shaft.at), cabs = F.shaft.cabs.map((v) => ({ x: X(v), z: zF - side * (0.22 + CAB.d / 2), side, front: zF })), DH = 2.2;
  { const at = zF - side * 0.1, ps = [sx0, ...cabs.flatMap((c) => [c.x - CAB.door / 2, c.x + CAB.door / 2]), sx1], MS = 'marbleGreen', u0 = (cabs[0].x + cabs[1].x) / 2 + 0.825; // 대리석 이음매가 가운데 로고를 지나가지 않게 문틀 쪽으로 민다
    for (let i = 0; i < ps.length; i += 2) { wallFace(b, MS, 'x', zF, ps[i], ps[i + 1], 0, H, side, { h: H, u0 }); b.collide(ps[i + 1] - ps[i], 0.2, (ps[i] + ps[i + 1]) / 2, at, { h: H + 3 }); }
    for (const c of cabs) { wallFace(b, MS, 'x', zF, c.x - CAB.door / 2, c.x + CAB.door / 2, DH, H, side, { h: H, u0 }); b.collide(CAB.door, 0.2, c.x, at, { y: DH, h: 4 }); const M = 'chrome:#b9bdc3'; for (const s of [-1, 1]) { b.box(M, 0.09, DH + 0.09, 0.26, c.x + s * (CAB.door / 2 + 0.035), 0, zF - side * 0.1, { r: 0.006 }); } b.box(M, CAB.door + 0.16, 0.09, 0.26, c.x, DH, zF - side * 0.1, { r: 0.006 }); b.box('metal:#8d9093', CAB.door, 0.014, 0.24, c.x, 0, zF - side * 0.1); }
    // 가는 은색 줄: 문 위와 천장 밑, 문 사이
    for (const y of [DH + 0.42, H - 0.14]) if (y < H - 0.1) b.box('chrome:#d9dcdf', sx1 - sx0, 0.014, 0.01, (sx0 + sx1) / 2, y, zF + side * 0.004); for (const x of [sx0 + 0.02, sx1 - 0.02]) b.box('chrome:#d9dcdf', 0.03, H, 0.014, x, 0, zF + side * 0.005); b.box('bulb:#fffaf2', sx1 - sx0 - 0.1, 0.02, 0.03, (sx0 + sx1) / 2, H - 0.03, zF + side * 0.03);
    for (const [x, s] of [[sx0, -1], [sx1, 1]]) { const st = styleAt(x + s * 0.12, (sz0 + sz1) / 2); if (st) { face('z', x, sz0, sz1, 0, H, s, 0, [true, true], 1); } b.collide(0.1, sz1 - sz0, x - s * 0.05, (sz0 + sz1) / 2, { h: H + 3 }); }
    { const zb = side > 0 ? sz0 : sz1; face('x', zb, sx0, sx1, 0, H, -side, 0, [true, true], 1); b.collide(sx1 - sx0, 0.1, (sx0 + sx1) / 2, zb + side * 0.05, { h: H + 3 }); }
    // 호출 단추와 층 안내
    const mx = (cabs[0].x + cabs[1].x) / 2; b.at(mx, 0, zF, side > 0 ? 0 : Math.PI, () => { b.box('metal:#d3d6da', 0.17, 0.42, 0.016, 0, 0.98, 0.008, { r: 0.004 }); for (const [y, r] of [[1.27, 0], [1.12, Math.PI]]) { b.cyl('metal:#6d7076', 0.036, 0.036, 0.008, 0, y - 0.004, 0.02, { rx: HP, seg: 24 }); b.cyl('gloss:#17181a', 0.029, 0.029, 0.01, 0, y - 0.005, 0.022, { rx: HP, seg: 24 }); b.at(0, y, 0.0275, 0, () => b.extrude('glow:#ffffff', [[-0.013, r ? 0.009 : -0.009], [0.013, r ? 0.009 : -0.009], [0, r ? -0.014 : 0.014]], 0.001)); }
      const gap = cabs[1].x - cabs[0].x - CAB.door - 0.3; b.decal(Math.min(1.5, gap), 0.62, (g, w, h) => { g.fillStyle = '#f4f5f6'; g.textBaseline = 'middle'; g.textAlign = 'center'; if (f === '1F' && logo) { const lh = h * 0.56, lw = lh * logo.width / logo.height; const c = makeCanvas(Math.ceil(lw), Math.ceil(lh)), q = c.getContext('2d'); q.drawImage(logo, 0, 0, lw, lh); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#e9ebee'; q.fillRect(0, 0, lw, lh); g.drawImage(c, (w - lw) / 2, 0); g.fillStyle = '#e9ebee'; g.font = `900 ${h * 0.2}px ${SERIF}`; g.fillText('SAJANG COMPANY', w / 2, h * 0.72, w * 0.96); g.font = `700 ${h * 0.108}px ${FONT}`; g.fillText('온라인 사옥 · 비공식 팬 게임', w / 2, h * 0.915, w * 0.96); } else { g.font = `900 ${h * 0.62}px ${SERIF}`; g.fillText(f, w / 2, h * 0.36); g.font = `800 ${h * 0.17}px ${FONT}`; g.fillText(F.title, w / 2, h * 0.82, w * 0.96); } }, 0, f === '1F' ? 2.05 : 2.0, 0.01, { ppm: 420 }); });
    b.act(mx, zF + side * 0.55, { label: '엘리베이터 부르기', type: 'call', r: 1.25 });
    fronts.push(...cabs); }

  /* 계단: 왼쪽 반은 올라가고 오른쪽 반은 내려간다. 끝까지 가면 다음 층으로 이어진다 */
  const stairs = [];
  for (const r of F.rooms.filter((q) => q.stair)) {
    const [x0, z0, x1, z1] = RX(r.r).map((v, i) => v + (i < 2 ? 0.08 : -0.08)), mx = (x0 + x1) / 2, zs = z0 + 1.95, n = 9, rise = 0.18, len = Math.min(3, z1 - zs - 1.0), run = len / n, y1 = n * rise, ze = zs + len, lo = -n * rise, st = 'terrazzo', wm = WALLS.stairs, top = F.roof ? H : 5.4, up = !F.roof, down = !F.basement, low = down ? lo - 0.2 : 0;
    flat(b, st, x0, z0, x1, zs, 0, true, 0.95); const wf = (ax, c, a, e, sd, y = low, h = top) => { wallFace(b, wm.wains.m, ax, c, a, e, y, Math.max(y + 0.1, 1.2), sd, { h: 99 }); wallFace(b, wm.m, ax, c, a, e, 1.2, h, sd, { h: 99 }); };
    const doorWall = F.walls.find(([a, bb, c, dd, o]) => (o?.ops || []).some((q) => q[3]?.stair) && (bb === dd ? Math.abs(Z(bb) - z0) < 0.3 && X(a) <= x1 && X(c) >= x0 : (Math.abs(X(a) - x0) < 0.3 || Math.abs(X(a) - x1) < 0.3) && Z(bb) <= z1 && Z(dd) >= z0));
    // 문이 있는 벽은 문 구멍을 비우고 칠한다
    const sideWall = (ax, c, a, e, sd, y) => { const hz = doorWall && doorWall[1] === doorWall[3], mine = doorWall && (ax === 'x' ? hz : !hz && Math.abs(X(doorWall[0]) - c) < 0.3); if (!mine) return wf(ax, c, a, e, sd, y); const T = hz ? X : Z, o = doorWall[4].ops.filter((q) => q[3]?.stair).find((q) => T(q[1]) > a - 0.3 && T(q[2]) < e + 0.3); if (!o) return wf(ax, c, a, e, sd, y); const p = T(o[1]), q = T(o[2]); if (y < 0) wallFace(b, wm.wains.m, ax, c, a, e, y, 0, sd, { h: 99 }); wf(ax, c, a, p, sd, 0); wf(ax, c, q, e, sd, 0); wallFace(b, wm.m, ax, c, p, q, DOOR_H, top, sd, { h: 99 }); };
    sideWall('z', x0, z0, z1, 1, low); sideWall('z', x1, z0, z1, -1, low); wf('x', z1, x0, x1, -1); sideWall('x', z0, x0, x1, 1, 0); flat(sk, 'plaster:#dcdde0', x0, z0, x1, z1, F.roof ? top - 0.01 : top, false, 0.8);
    wf('z', mx - 0.07, zs, z1, -1, low, Math.min(top, 3.4)); wf('z', mx + 0.07, zs, z1, 1, low, Math.min(top, 3.4)); wf('x', zs, mx - 0.07, mx + 0.07, -1, 0, Math.min(top, 3.4)); b.box(wm.base, 0.18, 0.05, z1 - zs + 0.04, mx, Math.min(top, 3.4), (zs + z1) / 2, { r: 0.01 }); b.collide(0.14, z1 - zs, mx, (zs + z1) / 2, { y: low, h: 9 }); b.cyl('metal:#b9bcc1', 0.022, 0.022, 0.95, mx, 0, zs + 0.03, { seg: 10 });
    const flight = (xa, xb, dir) => { const cx = (xa + xb) / 2, w = xb - xa; for (let i = 0; i < n; i++) { const y = dir > 0 ? (i + 1) * rise : -(i + 1) * rise, z = zs + i * run; if (dir > 0) { b.box(st, w, y, run, cx, 0, z + run / 2); b.box('rubber:#1b1c1f', w, 0.006, 0.05, cx, y, z + 0.03); } else { b.box(st, w, 0.25, run, cx, y - 0.25, z + run / 2); b.box(st, w, rise, 0.02, cx, y, z - 0.0); b.box('rubber:#1b1c1f', w, 0.006, 0.05, cx, y + 0.0, z + run - 0.03); } }
      const ly = dir * y1; if (dir > 0) b.box(st, w, y1, z1 - ze, cx, 0, (ze + z1) / 2); else b.box(st, w, 0.2, z1 - ze, cx, ly - 0.2, (ze + z1) / 2); ramps.push({ x0: xa, x1: xb, z0: zs, z1: ze, y0: 0, y1: ly, zEnd: z1, dir });
      for (const s of [0, 1]) handrail(b, s ? xb : xa, s ? -1 : 1, [[0.9, zs - 0.02], [0.9 + ly, ze], [0.9 + ly, z1 - 0.12]]);
      b.at(cx, ly, z1, Math.PI, () => { b.decal(0.9, 0.5, (g, W, HH) => { g.fillStyle = '#141518'; g.fillRect(0, 0, W, HH); g.strokeStyle = '#c9ccd1'; g.lineWidth = 3; g.strokeRect(6, 6, W - 12, HH - 12); g.fillStyle = '#f4f5f6'; g.textBaseline = 'middle'; g.font = `900 ${HH * 0.5}px ${SERIF}`; const to = { B1: ['B1', '1F'], '1F': ['B1', '2F'], '2F': ['1F', '3F'], '3F': ['2F', '4F'], '4F': ['3F', 'RF'], RF: ['4F', 'RF'] }[f][dir > 0 ? 1 : 0]; g.fillText(`${to} ${dir > 0 ? '↑' : '↓'}`, W * 0.12, HH * 0.42); g.font = `600 ${HH * 0.16}px ${FONT}`; g.fillText(dir > 0 ? '올라가는 길' : '내려가는 길', W * 0.12, HH * 0.8); }, 0, 1.55, 0.012, { ppm: 260, glow: 1 }); b.box('paint:#e3e4e7', 0.7, 0.1, 0.05, 0, 2.3, 0.025, { r: 0.012 }); b.box('glow:#f4f7fb', 0.66, 0.06, 0.02, 0, 2.32, 0.055); b.light(0, 2.2, 0.9, { color: '#f4f4f2', power: 0.62, r: 4.6 }); });
      stairs.push({ room: r.stair, dir, x0: xa, x1: xb, ze, z1, y: ly, cx }); };
    if (up) flight(x0, mx - 0.07, 1); else { flat(b, st, x0, zs, mx, z1, 0, true, 0.9); }
    if (down) flight(mx + 0.07, x1, -1); else flat(b, st, mx, zs, x1, z1, 0, true, 0.9);
    b.at((x0 + x1) / 2, Math.min(2.62, top - 0.2), z0 + 0.05, 0, () => { b.box('paint:#e3e4e7', 1.06, 0.1, 0.07, 0, -0.02, -0.01, { r: 0.012 }); b.box('glow:#f4f7fb', 1.0, 0.06, 0.03, 0, 0, 0.035); b.light(0, 0, 0.3, { color: '#f4f4f2', power: 0.7, r: 5 }); });
  }

  /* 바닥, 천장 */
  const floorParts = new Map(); const used = [], inl = []; for (const [mat, ...rs] of F.inlay || []) for (const q of rs) { if (!floorParts.has(mat)) floorParts.set(mat, []); floorParts.get(mat).push(...used.reduce((a, u) => a.flatMap((p) => cutRect(p, u)), [q]).map(RX)); used.push(q); inl.push(q); } const shaftCut = [F.shaft.r[0], F.shaft.r[1], F.shaft.r[2], F.shaft.r[3]];
  for (const r of F.rooms) { let rects = [r.r]; for (const q of used) rects = rects.flatMap((a) => cutRect(a, q)); rects = rects.flatMap((a) => cutRect(a, shaftCut)); if (r.cut) { rects = rects.flatMap((a) => cutRect(a, r.cut)); for (const a of [r.r]) used.push(...cutRect(a, r.cut)); } else used.push(r.r); if (r.stair) continue; if (!floorParts.has(r.f)) floorParts.set(r.f, []); floorParts.get(r.f).push(...rects.map(RX)); const top = r.open ? [] : inl.length ? [...rects, ...inl.filter((q) => q[0] >= r.r[0] && q[2] <= r.r[2] && q[1] >= r.r[1] && q[3] <= r.r[3])] : rects; for (const q of top) { const [a, c, e, g] = RX(q); const cm = r.c === 'raw' ? 'concrete' : r.c === 'dark' ? 'paint:#2c2d31' : /lobby|roofhouse|exec|lounge/.test(r.w) ? 'plaster:#eff0f2' : 'ceil'; flat(sk, cm, a, c, e, g, F.roof ? H - 0.01 : H, false, 0.96); } }
  { let rs = [F.b]; for (const r of F.rooms) if (r.stair) rs = rs.flatMap((q) => cutRect(q, r.r)); for (const q of rs) { const [a, c, e, g] = RX(q); flat(b, 'concrete:#707175', a - (q[0] === F.b[0] ? 0.1 : 0), c - 0.1, e + (q[2] === F.b[2] ? 0.1 : 0), g, -0.03, true, 0.8); } } // 문턱 아래 틈 메우기

  /* 전등 */
  if (!F.roof || true) for (const r of F.rooms) { if (r.stair || r.open) continue; const parts = r.id === 'hall' || r.id === 'lobby' ? F.rooms.filter((q) => q !== r).reduce((a, q) => a.flatMap((p) => cutRect(p, q.r)), [r.r]).flatMap((a) => cutRect(a, shaftCut)) : r.cut ? cutRect(r.r, r.cut) : [r.r]; const L = r.lamp || 'office';
    for (const q of parts) { const [a, c, e, g] = RX(q), w = e - a, dd = g - c; if (w < 0.8 || dd < 0.8) continue; const gap = { office: 2.7, cool: 3, warm: 2.1, hall: 2.4, grand: 2.2, dim: 3.4 }[L], nx = Math.max(1, Math.round(w / gap)), nz = Math.max(1, Math.round(dd / gap));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = a + (i + 0.5) * w / nx, z = c + (j + 0.5) * dd / nz; if (L === 'warm' || L === 'dim' || L === 'grand' || (L === 'hall' && (i + j) % 2)) sk.at(x, H, z, 0, () => PROPS.downlight(sk, { color: L === 'dim' ? '#cfdcff' : L === 'warm' ? '#ffefdb' : '#fffaf4' })); else if (w / nx < 1.5 || dd / nz < 0.95) sk.at(x, H, z, 0, () => PROPS.downlight(sk, { color: '#fdfaf6' })); else sk.at(x, H, z, 0, () => PROPS.ceilingPanel(sk, { color: L === 'cool' ? '#f3f7ff' : '#fdfaf6' })); }
      if (w > 4 && dd > 3 && L !== 'grand' && r.c !== 'raw') { const ux = nx > 1 ? a + (nx >> 1) * w / nx : a + w / 2, uz = nz > 1 ? c + (nz >> 1) * dd / nz : c + dd / 2; sk.at(ux, H, uz, 0, () => PROPS.acCassette(sk, {})); sk.at(ux, H, uz - 0.9, 0, () => PROPS.sprinkler(sk, {})); }
      if (L === 'grand' && w > 6) { const cx = a + w / 2, cz = c + dd / 2; for (const s of [-1, 1]) { sk.box('paint:#d9dadd', w * 0.8, 0.1, 0.24, cx, H - 0.1, cz + s * dd * 0.28, { r: 0.01 }); sk.box('bulb:#fffaf2', w * 0.78, 0.012, 0.12, cx, H - 0.108, cz + s * dd * 0.28); for (let u = -0.36; u <= 0.37; u += 0.12) sk.light(cx + u * w, H - 0.3, cz + s * dd * 0.28, { color: '#fff6ea', power: 0.86, r: 4.2 }); } } } }

  /* 가구 */
  const solids = solidWalls(F, X, Z), boards = [], placed = []; /* placed: 어디에 무엇을 놓았나(look/plan.js) */ // 그릴 수 있는 화이트보드: {id, m:판 한가운데의 자리, w:폭}
  for (const [name, px, py, deg = 0, o = {}] of [...F.props, ...DESKS[f], ...(LIFE[f] || []), ...bases(f)]) { const fn = PROPS[name]; if (!fn) throw new Error('없는 물건: ' + name); yield; b.tone = RAW.has(name) ? woodOnly : toneOf(palAt(px, py)); b.goods = isGoods(name); let y = o.y && /tree|antenna|waterTank|ventCap|acUnit|stringLights/.test(name) ? o.y : 0; if (o.up) { y = o.up; } if (o.ceil) y = H - (o.ceil === 1 ? 0.0 : o.ceil); const q = { ...(PALS[roomPx(F, px, py)?.pal]?.[name]), ...o }; if (y) delete q.y; const [hx, hz] = HUNG.has(name) ? toWall(solids, X(px), Z(py), deg * Math.PI / 180, /toolBoard|keyCabinet/.test(name) ? 0.036 : 0) : [X(px), Z(py)]; if (name === 'whiteboardStand' && o.id) q.blank = (bb) => { boards.push({ id: o.id, m: bb.top.clone(), w: o.w }); bb.act(0, 0.7, { label: '화이트보드 그리기', type: 'draw', board: o.id, r: 1.1 }); }; placed.push({ name, x: hx, y, z: hz, a: deg * Math.PI / 180, o: q }); b.at(hx, y, hz, deg * Math.PI / 180, () => { fn(b, q); if (name === 'stall') stallDoor(b, q, doors); }); }
  for (const [, px, py, , o] of DESKS[f]) { b.tone = toneOf(palAt(px, py)); dressChairs(b, X(px), Z(py), o); } b.tone = woodOnly; b.goods = false;

  /* 건물 바깥 */
  if (F.out) outside(b, X, Z, F, d, sk); if (F.roof) roofTops(b, F, RX);

  /* 할 일 */
  const acts = [...b.acts, ...F.acts.map((a) => ({ r: 1.3, ...a, x: X(a.x), z: Z(a.y), ...(a.tree ? { tree: { x: X(a.tree[0]), y: 0.42, z: Z(a.tree[1]) } } : {}) }))].map((a) => (a.type === 'vending' ? { sfx: 'register_beep', ...a, label: '자판기에서 뽑기', type: 'vend', items: ['water', 'cola', 'juice', 'milk'] } : a));
  const switches = wallSwitches(b, F, X, Z, roomAt);

  b.lights.push(...sk.lights); const group = yield* b.steps(), roofG = yield* sk.steps(); for (const m of roofG.children) m.castShadow = false; group.add(roofG); yield; const ao = aoTexture(b.colliders, F, X, Z, d);
  for (const [mat, rects] of floorParts) { yield; group.add(floorMesh(mat, rects, ao, d)); }
  yield; const lightmap = yield* lightFieldSteps(b.lights, b.colliders, d, F), setLight = lightSwitch(lightmap, switches, group, roomAt), tvs = screens(acts, group);
  return { switches: switches.map(({ rm, ...q }) => q), setLight, tvs, f, F, group, ceiling: roofG, colliders: b.colliders, seats: b.seats, acts, doors, ramps, stairs, cabs: fronts, sounds: b.sounds, movers: b.movers, lights: b.lights, boards, placed, lightmap, h: H, w: WIDTH, d, X, Z, S, roomAt, start: F.start ? [X(F.start[0]), Z(F.start[1])] : null };
}
function blocked(F, X, Z, x, z) { return F.props.some(([n, px, py]) => /shelf|Shelf|counter|Counter|Fridge|cabinet|plant|board|copier|vanity|stall|urinal|locker|bench|screen|sofa|fridge|Desk/i.test(n) && Math.hypot(X(px) - x, Z(py) - z) < 1.3); }
// 책상 섬 둘레의 의자 몇 개에 외투, 담요, 방석을 걸친다. 의자는 이미 놓였으니 앉는 자리에서 거꾸로 찾는다
function dressChairs(b, x, z, { kind, seed }) {
  const near = b.seats.filter((s) => Math.abs(s.y - 0.49) < 0.01 && Math.hypot(s.x - x, s.z - z) < 1.9), pal = DESK_PAL(kind); near.forEach((s, i) => { const k = [0, 9, 3, 0, 9, 1, 2, 9, 0, 3][(i * 3 + seed * 7) % 10]; if (k < 9) b.at(s.x - Math.sin(s.h) * 0.03, 0, s.z - Math.cos(s.h) * 0.03, s.h, () => PROPS.chairLife(b, { k, c: pal[(i + seed) % pal.length], seed: i + seed })); });
}
function stallDoor(b, { w = 0.95, d = 1.45, col = '#2f5a4a' }, doors) {
  const m = leafMesh('stall' + col, (q) => { q.box('paint:' + col, 0.61, 1.87, 0.026, 0.305, 0, 0, { r: 0.003 }); q.box('metal:#b9bcc0', 0.012, 1.87, 0.03, 0.606, 0, 0); for (const s of [-1, 1]) q.cyl('metal:#c9ccd0', 0.02, 0.02, 0.02, 0.54, 0.86, s * 0.022, { rx: HP, seg: 12 }); q.box('plastic:#3f9a5a', 0.03, 0.014, 0.004, 0.54, 0.93, 0.0145); });
  const g = new THREE.Group(), hinge = new THREE.Group(); hinge.position.set(-0.31, 0.12, d / 2 - 0.014); hinge.add(m); g.add(hinge); g.applyMatrix4(b.top); b.dynamic.push(g); const p = new THREE.Vector3(0, 0, d / 2).applyMatrix4(b.top); doors.push({ x: p.x, z: p.z, w: 0.62, kind: 'stall', open: 0, want: 0, leaves: [{ hinge, base: 0, pos: hinge.position.clone(), sign: 1, lw: 0.61, only: -1 }], id: doors.length }); void w;
}

/* ---------- 바닥: 물건 아래가 어두워지는 그림을 곱한다 ---------- */
function aoTexture(cols, F, X, Z, d) {
  const k = MODE.fine ? 34 : MODE.lite ? 18 : 24, rings = MODE.fine ? 8 : 5, m = 1, c = makeCanvas((WIDTH + 2 * m) * k, (d + 2 * m) * k), g = c.getContext('2d', CPU); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.setTransform(k, 0, 0, k, (WIDTH / 2 + m) * k, (d / 2 + m) * k);
  const scaleA = 8 / rings;
  for (const q of cols) { if (q.y0 > 0.35 || q.y0 < -0.5) continue; const tall = Math.min(1, q.h / 1.2); g.save(); g.translate(q.x, q.z); g.rotate(-q.ry); for (let i = rings - 1; i >= 0; i--) { const s = i * (7 / (rings - 1)), e = 0.03 + s * s * 0.0085; g.fillStyle = `rgba(14,15,18,${Math.min(0.45, (0.05 + 0.055 * tall) * scaleA)})`; const r = Math.min(e, q.hw + e, q.hd + e); rr(g, -q.hw - e, -q.hd - e, (q.hw + e) * 2, (q.hd + e) * 2, r); g.fill(); } g.restore(); }
  const t = new THREE.CanvasTexture(c); t.channel = 1; t.anisotropy = MODE.lite ? 2 : 4; t.userData = { m, d }; return t;
}
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
// 벽에 받침으로 고정한 손잡이. pts = [[높이, z]...], 꺾이는 곳은 공으로 이어 끊겨 보이지 않는다
function handrail(b, wall, s, pts) {
  const M = 'chrome:#cfd2d6', r = 0.021, x = wall + s * 0.075, dark = 'metal:#8f939a';
  pts.forEach(([y, z], i) => { b.ball(M, r * 1.02, x, y, z, { seg: 10, segV: 8 }); if (!i) return; const [y0, z0] = pts[i - 1], L = Math.hypot(y - y0, z - z0); b.cyl(M, r, r, L, x, (y + y0) / 2 - L / 2, (z + z0) / 2, { rx: Math.atan2(z - z0, y - y0), seg: 12 });
    const n = Math.max(1, Math.round(L / 1.1)); for (let k = 0; k < n; k++) { const q = (k + 0.5) / n, yy = y0 + (y - y0) * q, zz = z0 + (z - z0) * q; b.cyl(dark, 0.007, 0.007, 0.07, x - s * 0.036, yy - 0.09, zz, { rz: Math.PI / 2, seg: 8 }); b.cyl(dark, 0.007, 0.007, 0.05, x, yy - 0.055, zz, { seg: 8 }); b.box(dark, 0.006, 0.06, 0.04, wall + s * 0.003, yy - 0.085, zz); } });
}
const floorMats = new Map();
// 벽에 거는 것들. 도면 좌표가 조금 어긋나도 벽 면에 딱 붙인다
const HUNG = new Set(['frame', 'wallScreen', 'fireAlarm', 'elecPanel', 'keyCabinet', 'towelBox', 'urinal', 'wallClock', 'cctvWall', 'toolBoard', 'wallMirror', 'wallCase', ...HANGS]);
function solidWalls(F, X, Z) {
  const out = []; for (const [x0, y0, x1, y1, o = {}] of F.walls) { const ax = y0 === y1 ? 'x' : 'z', c = ax === 'x' ? Z(y0) : X(x0), t = o.ext ? 0.15 : 0.08, T = ax === 'x' ? X : Z; out.push({ ax, c, t, a: T(ax === 'x' ? x0 : y0) - t, e: T(ax === 'x' ? x1 : y1) + t, ops: (o.ops || []).map((q) => [T(q[1]), T(q[2])]) }); }
  const s = F.shaft, [a, b, c, d] = [X(s.r[0]), Z(s.r[1]), X(s.r[2]), Z(s.r[3])], f = Z(s.at); out.push({ ax: 'x', c: f, t: 0, a, e: c, ops: [] }, { ax: 'x', c: s.door === 'S' ? b : d, t: 0, a, e: c, ops: [] }, { ax: 'z', c: a, t: 0, a: b, e: d, ops: [] }, { ax: 'z', c, t: 0, a: b, e: d, ops: [] }); return out;
}
function toWall(walls, x, z, ry, out) {
  const bx = -Math.sin(ry), bz = -Math.cos(ry), ax = Math.abs(bz) > 0.9 ? 'x' : Math.abs(bx) > 0.9 ? 'z' : null; if (!ax) return [x, z]; const back = ax === 'x' ? bz : bx, u = ax === 'x' ? x : z, v = ax === 'x' ? z : x; let best = null, bd = 0.4;
  for (const w of walls) { if (w.ax !== ax || u < w.a || u > w.e) continue; const face = w.c - Math.sign(back) * w.t, d = Math.abs(face - v); if (d < bd) { bd = d; best = face; } } if (best === null) return [x, z]; const to = best - Math.sign(back) * (out || 0.004); return ax === 'x' ? [x, to] : [to, z];
}
// 문 옆에 표지판을 걸 자리가 있나: 옆 벽이 튀어나오거나 다른 문과 창이 있으면 안 된다
function signRoom(F, X, Z, ax, c, sd, t, u0, u1) {
  const p = c + sd * (t / 2 + 0.05); let on = false; for (const w of solidWalls(F, X, Z)) { if (w.ax === ax) { if (Math.abs(w.c - c) < 0.02) { if (w.a <= u0 && w.e >= u1) on = true; if (w.ops.some(([a, e]) => a < u1 + 0.03 && e > u0 - 0.03)) return false; } } else if (w.c + w.t > u0 - 0.03 && w.c - w.t < u1 + 0.03 && w.a - 0.02 < p && w.e + 0.02 > p) return false; } return on;
}
function floorMesh(mat, rects, ao, d) {
  const P = [], N = [], U = [], V = [], C = [], m = ao.userData.m; for (const [x0, z0, x1, z1] of rects) for (const [x, z] of [[x0, z1], [x1, z1], [x1, z0], [x0, z1], [x1, z0], [x0, z0]]) { P.push(x, 0, z); N.push(0, 1, 0); U.push(x, -z); V.push((x + WIDTH / 2 + m) / (WIDTH + 2 * m), 1 - (z + d / 2 + m) / (d + 2 * m)); C.push(1, 1, 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('uv1', new THREE.Float32BufferAttribute(V, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const M = material(mat).clone(); patchLight(M, false, true); M.aoMap = ao; M.aoMapIntensity = 1; const base = M.onBeforeCompile, sh = { uSh: { value: 0 }, uSunF: { value: new THREE.Vector3() } }; M.onBeforeCompile = (s, r) => { base(s, r); Object.assign(s.uniforms, sh); s.fragmentShader = 'uniform float uSh; uniform vec3 uSunF;\n' + s.fragmentShader.replace('#include <aomap_fragment>', `{ vec4 q = texture2D(aoMap, vAoMapUv); float o = mix(q.r, .2 + .8 * smoothstep(.02, .8, q.r), uSh); reflectedLight.indirectDiffuse *= o; reflectedLight.directDiffuse *= mix(1., o, .6); reflectedLight.indirectSpecular *= mix(1., o, .5); reflectedLight.directDiffuse += q.g * uSh * uSunF * uSunV.y * BRDF_Lambert(diffuseColor.rgb); }`).replace('uniform float uLFh;', 'uniform float uLFh; uniform vec3 uSunV;'); }; M.customProgramCacheKey = () => 'lffloor'; const mesh = new THREE.Mesh(g, M); mesh.userData.shade = sh; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = 'floor-' + mat; floorMats.set(mat, M); return mesh;
}

/* ---------- 조명 지도 ---------- */
const lit = new THREE.Color();
function* lightFieldSteps(lights, cols, d, F) {
  const cell = MODE.fine ? 0.25 : 0.34, m = 1, W = Math.ceil((WIDTH + 2 * m) / cell), D = Math.ceil((d + 2 * m) / cell), A = new Float32Array(W * D * 3), wall = cols.filter((c) => c.h > 2.4 && !c.glass && c.y0 < 0.5);
  const B = 3, grid = new Map(), seen = new Set(); for (const c of wall) { const cs = Math.abs(Math.cos(c.ry)), sn = Math.abs(Math.sin(c.ry)), ex = cs * c.hw + sn * c.hd, ez = sn * c.hw + cs * c.hd, q = { x0: c.x - ex, x1: c.x + ex, z0: c.z - ez, z1: c.z + ez }; for (let i = Math.floor(q.x0 / B); i <= Math.floor(q.x1 / B); i++) for (let j = Math.floor(q.z0 / B); j <= Math.floor(q.z1 / B); j++) { const k = i + ',' + j; let arr = grid.get(k); if (!arr) grid.set(k, (arr = [])); arr.push(q); } }
  const near = [], xOff = WIDTH / 2 + m, zOff = d / 2 + m;
  for (let li = 0; li < lights.length; li++) {
    if (li && (li & 7) === 0) yield;
    const l = lights[li]; lit.set(l.color); const lx = l.x, lz = l.z, R = l.r * 1.9, R2 = R * R, invR = 1 / R, invLr2 = 1.6 / (l.r * l.r), pw = l.power, lr = lit.r, lg = lit.g, lb = lit.b;
    seen.clear(); near.length = 0;
    for (let i = Math.floor((lx - R) / B); i <= Math.floor((lx + R) / B); i++) for (let j = Math.floor((lz - R) / B); j <= Math.floor((lz + R) / B); j++) { const arr = grid.get(i + ',' + j); if (!arr) continue; for (let u = 0; u < arr.length; u++) { const q = arr[u]; if (!seen.has(q)) { seen.add(q); near.push(q); } } }
    const nLen = near.length;
    const i0 = Math.max(0, Math.floor((lx - R + xOff) / cell)), i1 = Math.min(W - 1, Math.ceil((lx + R + xOff) / cell)), j0 = Math.max(0, Math.floor((lz - R + zOff) / cell)), j1 = Math.min(D - 1, Math.ceil((lz + R + zOff) / cell));
    for (let j = j0; j <= j1; j++) {
      const z = (j + 0.5) * cell - zOff, dz = z - lz, dz2 = dz * dz, row = j * W;
      for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) * cell - xOff, dx = x - lx, d2 = dx * dx + dz2; if (d2 > R2) continue;
        const s = 1 - Math.sqrt(d2) * invR, v = pw * s * s / (1 + d2 * invLr2); if (v < 0.004) continue;
        let hit = false;
        for (let u = 0; u < nLen; u++) {
          const q = near[u]; let t0 = 0, t1 = 1;
          if (dx > -1e-9 && dx < 1e-9) { if (lx < q.x0 || lx > q.x1) continue; }
          else { const inv = 1 / dx; let a = (q.x0 - lx) * inv, b = (q.x1 - lx) * inv; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) continue; }
          if (dz > -1e-9 && dz < 1e-9) { if (lz < q.z0 || lz > q.z1) continue; }
          else { const inv = 1 / dz; let a = (q.z0 - lz) * inv, b = (q.z1 - lz) * inv; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) continue; }
          hit = true; break;
        }
        if (hit) continue;
        const k = (row + i) * 3; A[k] += lr * v; A[k + 1] += lg * v; A[k + 2] += lb * v;
      }
    }
  }
  // 살짝 번지게 한 뒤, 값의 제곱근으로 저장
  const O = new Uint8Array(W * D * 4); const at = (i, j, c) => A[(Math.min(D - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))) * 3 + c];
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 4; for (let c = 0; c < 3; c++) { const v = at(i, j, c) * 0.4 + (at(i - 1, j, c) + at(i + 1, j, c) + at(i, j - 1, c) + at(i, j + 1, c)) * 0.15; O[k + c] = Math.min(255, Math.sqrt(Math.min(1, v / 2.2)) * 255); } O[k + 3] = 255; }
  const t = new THREE.DataTexture(O, W, D); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; void F;
  // at: [r, g, b]. 불 끈 방은 주변광이 줄어든 만큼 값에서 뺀다(음수가 될 수 있다)
  const out = [0, 0, 0];
  return { tex: t, data: O, W, D, cell, x0: -xOff, z0: -zOff, rect: [-xOff, -zOff, W * cell, D * cell], at(x, z) { const i = Math.floor((x + xOff) / cell), j = Math.floor((z + zOff) / cell); if (i < 0 || j < 0 || i >= W || j >= D) { out[0] = out[1] = out[2] = 0; return out; } const k = (j * W + i) * 4, q = (1 - O[k + 3] / 255) * 0.62, r = O[k] / 255, g = O[k + 1] / 255, b = O[k + 2] / 255; out[0] = r * r - q; out[1] = g * g - q; out[2] = b * b - q; return out; } };
}

/* ---------- 방 전등 스위치 ---------- */
// 문 옆 벽에서 스위치 자리를 찾는다. 돌려주는 값: {x, z 서는 자리, n 번호, room, label, y, px, pz 스위치 판 자리}
const NO_SWITCH = /^(hall|lobby|board|evhall|garden)$/;
function wallSwitches(b, F, X, Z, roomAt) {
  const out = [], solid = (x, z, pad) => b.colliders.some((c) => { if (c.y0 > 1.3 || c.y0 + c.h < 0.95) return false; const dx = x - c.x, dz = z - c.z, s = Math.sin(c.ry), k = Math.cos(c.ry); return Math.abs(dx * k - dz * s) < c.hw + pad && Math.abs(dx * s + dz * k) < c.hd + pad; });
  for (const r of F.rooms) {
    if (r.stair || r.open || NO_SWITCH.test(r.id)) continue; let hit = null;
    for (const free of [true, false]) for (const [x0, y0, x1, y1, o = {}] of F.walls) { if (hit) break; const ax = y0 === y1 ? 'x' : 'z', T = ax === 'x' ? X : Z, c = ax === 'x' ? Z(y0) : X(x0), t = o.ext ? 0.3 : 0.16, line = F.walls.filter((w) => (w[1] === w[3] ? 'x' : 'z') === ax && (ax === 'x' ? w[1] === y0 : w[0] === x0)), spans = line.map((w) => [T(ax === 'x' ? w[0] : w[1]), T(ax === 'x' ? w[2] : w[3])]), ops = (o.ops || []).map((q) => [q[0], T(q[1]), T(q[2])]), holes = line.flatMap((w) => (w[4]?.ops || []).map((q) => [q[0], T(q[1]), T(q[2])]));
      for (const [k, a, e] of ops) { if (hit || !/door|arch|auto/.test(k)) continue;
        for (const sd of [-1, 1]) { const at = (u, off) => (ax === 'x' ? [u, c + sd * off] : [c + sd * off, u]); if (hit || roomAt(...at((a + e) / 2, 0.45)) !== r) continue;
          for (const q of [0.12, 0.16, 0.22, 0.3, 0.42, 0.6, 0.85, 1.1]) for (const u of [e + q, a - q]) { if (hit || ![-0.09, 0.09].every((v) => spans.some((w) => u + v > w[0] && u + v < w[1])) || holes.some((p) => u > p[1] - 0.055 && u < p[2] + 0.055) || roomAt(...at(u, 0.3)) !== r) continue; if (solid(...at(u, t / 2 + 0.1), 0.05) || (free && solid(...at(u, t / 2 + 0.36), 0.2))) continue; hit = { ax, u, c, sd, t, at }; } } } }
    if (!hit) continue; const { ax, u, c, sd, t, at } = hit, [px, pz] = at(u, t / 2), [x, z] = at(u, t / 2 + 0.4);
    b.at(px, 0, pz, ax === 'x' ? (sd > 0 ? 0 : Math.PI) : sd * HP, () => { b.box('metal:#d3d6da', 0.086, 0.13, 0.008, 0, 1.2, 0.004, { r: 0.003 }); b.box('gloss:#f4f5f6', 0.056, 0.092, 0.008, 0, 1.219, 0.009, { r: 0.003 }); b.box('paint:#9a9da2', 0.056, 0.002, 0.001, 0, 1.264, 0.0135); b.box('glow:#8fe6b0', 0.012, 0.004, 0.001, 0, 1.3, 0.0136); });
    out.push({ x, z, n: out.length, room: r.id, label: `${r.name} 불 켜고 끄기`, y: 1.26, px, pz, rm: r });
  }
  return out;
}
// 그 방 자리의 조명 지도만 어둡게 고치고, 그 방 전등(bulb)의 꼭짓점 색을 낮춘다
function lightSwitch(lm, list, group, roomAt) {
  const state = list.map(() => null), O = lm.data;
  const prep = (s) => { const cells = [], bulbs = []; for (let j = 0; j < lm.D; j++) for (let i = 0; i < lm.W; i++) if (roomAt(lm.x0 + (i + 0.5) * lm.cell, lm.z0 + (j + 0.5) * lm.cell) === s.rm) { const k = (j * lm.W + i) * 4; cells.push(k, O[k], O[k + 1], O[k + 2]); }
    group.updateMatrixWorld(); group.traverse((o) => { if (o.name !== 'bulb' && o.name !== 'bulbSoft') return; const p = o.geometry.attributes.position, c = o.geometry.attributes.color, v = []; for (let i = 0; i < p.count; i++) if (roomAt(p.getX(i), p.getZ(i)) === s.rm) v.push(i, c.getX(i), c.getY(i), c.getZ(i)); if (v.length) bulbs.push({ c, v }); }); return { cells, bulbs, on: true }; };
  return (n, on = true) => { const s = list[n]; if (!s) return false; const st = state[n] || (on ? null : (state[n] = prep(s))); if (!st || st.on === on) return on; /* 끈 적이 없는 방은 셈할 것이 없다 */ st.on = on; const k = on ? 1 : 0.36, { cells, bulbs } = st;
    for (let i = 0; i < cells.length; i += 4) { const p = cells[i]; O[p] = cells[i + 1] * k; O[p + 1] = cells[i + 2] * k; O[p + 2] = cells[i + 3] * k; O[p + 3] = on ? 255 : 90; } lm.tex.needsUpdate = true;
    for (const { c, v } of bulbs) { const q = on ? 1 : 0.14; for (let i = 0; i < v.length; i += 4) c.setXYZ(v[i], v[i + 1] * q, v[i + 2] * q, v[i + 3] * q); c.needsUpdate = true; } return on; };
}
// 벽 화면(type:'tv')의 검은 유리. 켜진 그림은 tv/tv.js 가 그 앞에 붙이고 그동안 유리를 감춘다. act.tv 가 화면 번호
function screens(acts, group) {
  const out = []; for (const a of acts) { if (a.type !== 'tv' || !a.scr) continue; const { id, m, w, h, y, z } = a.scr, q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color: '#0b0c0e', roughness: 0.12, envMapIntensity: 1.3 })); q.material.polygonOffset = true; q.material.polygonOffsetFactor = -2; q.material.polygonOffsetUnits = -4; patchLight(q.material); q.position.set(0, y + h / 2, z).applyMatrix4(m); q.quaternion.setFromRotationMatrix(m); q.name = 'screen-off'; delete a.scr; a.tv = id; group.add(q); out.push({ id, w, h, off: q }); }
  return out;
}

/* ---------- 1층 앞마당 ---------- */
function outside(b, X, Z, F, d, sk) {
  const z = Z(F.b[3]) + 0.15; flat(b, 'pavement', -22, z, 22, z + 5.5, -0.01, true, 0.9); b.box('concrete:#aeb0b3', 44, 0.14, 0.22, 0, -0.13, z + 5.6); const xs = X(F.b[0]) - 0.15, xe = X(F.b[2]) + 0.15, zn = Z(F.b[1]) - 0.15; flat(b, 'pavement', -22, zn - 5.3, 22, zn, -0.02, true, 0.9); flat(b, 'pavement', -22, zn, xs, z, -0.02, true, 0.9); flat(b, 'pavement', xe, zn, 22, z, -0.02, true, 0.9); b.box('concrete:#aeb0b3', 44, 0.14, 0.22, 0, -0.13, zn - 5.4); for (const s of [-22, 22]) b.box('concrete:#aeb0b3', 0.22, 0.14, z - zn + 11, s, -0.13, (z + zn) / 2); flat(b, 'asphalt', -40, z + 5.7, 40, z + 14, -0.13, true); for (let i = -9; i < 10; i++) b.box('paint:#e6e7e9', 1.8, 0.004, 0.13, i * 4, -0.129, z + 9.8); for (const [a, e] of [[-40, -30], [-22, 22], [30, 40]]) flat(b, 'pavement', a, z + 14, e, z + 18, 0, true, 0.85);
  const cx = X(862); b.box('gloss:#17181b', 6.4, 0.16, 2.2, cx, 2.75, z + 1.0, { r: 0.02 }); b.box('glow:#fffaf2', 5.8, 0.012, 0.1, cx, 2.735, z + 1.6); b.light(cx, 2.6, z + 1.5, { color: '#fff4e4', power: 1.3, r: 4 }); for (const s of [-1, 1]) { b.cyl('metal:#8d9093', 0.05, 0.05, 2.76, cx + s * 2.9, 0, z + 1.9, { seg: 14 }); b.collide(0.14, 0.14, cx + s * 2.9, z + 1.9, { h: 2.8 }); }
  b.at(cx, 2.91, z + 2.1, 0, () => { b.decal(3.4, 0.42, (g, w, h) => { g.fillStyle = '#ffffff'; g.font = `900 ${h * 0.72}px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SAJANG COMPANY', w / 2, h * 0.52, w); }, 0, 0.2, 0.02, { glow: 1, ppm: 220 }); b.box('gloss:#17181b', 3.6, 0.42, 0.02, 0, 0, 0); });
  for (const x of [-13, -7.5, 7.5, 13]) { b.at(x, 0, z + 4.4, 0, () => { b.box('concrete', 1.3, 0.22, 1.3, 0, 0, 0, { r: 0.02 }); PROPS.tree(b, { h: 4.6, r: 1.6, seed: (x * 3 | 0) + 60, y: 0 }); }); } for (const x of [-10, -4.6, 4.6, 10]) b.at(x, 0, z + 4.9, 0, () => PROPS.bollardLight(b, {})); for (const x of [-10.4, 10.4]) b.at(x, 0, z + 1.1, 0, () => PROPS.parkBench(b, {})); for (const x of [-5.6, 5.6]) b.at(x, 0, z + 0.7, 0, () => PROPS.plantPot(b, { h: 1.6, kind: 0 }));
  // 위층 외벽
  const zf = z + 0.02; sk.box('brick', WIDTH + 0.6, 15, 0.3, 0, F.h, zf); sk.box('concrete:#c9cbce', WIDTH + 0.8, 0.35, 0.5, 0, F.h + 0.05, zf + 0.05, { r: 0.02 }); for (let fl = 0; fl < 4; fl++) { const y = F.h + 0.9 + fl * 3.6; sk.box('concrete:#c9cbce', WIDTH + 0.7, 0.16, 0.4, 0, y + 2.5, zf + 0.04); for (let i = 0; i < 9; i++) { const x = (i - 4) * 3.7; sk.box('gloss:#1c1d20', 2.1, 1.9, 0.1, x, y, zf + 0.13); const on = (i * 7 + fl * 5) % 3; sk.box(on ? 'glowSoft:#a59c8a' : 'gloss:#26323c', 0.96, 1.76, 0.02, x - 0.5, y + 0.07, zf + 0.185); sk.box(on > 1 ? 'glowSoft:#a59c8a' : 'gloss:#26323c', 0.96, 1.76, 0.02, x + 0.5, y + 0.07, zf + 0.185); sk.box('concrete:#c9cbce', 2.3, 0.08, 0.24, x, y - 0.08, zf + 0.2); } }
  b.collide(60, 0.3, 0, z + 5.6, { h: 6 }); for (const s of [-1, 1]) b.collide(0.3, 6, s * 16.6, z + 3, { h: 6 }); void d;
}
function roofTops(b, F, RX) { for (const r of F.rooms) { if (r.open) continue; const [a, c, e, g] = RX(r.r), s = r.id === 'evhall'; const zz = s ? RX(F.shaft.r)[3] : g; b.box('concrete', e - a + 0.4, 0.16, zz - c + 0.4, (a + e) / 2, F.h, (c + zz) / 2, { r: 0.01 }); } }
export { FLOORS };
