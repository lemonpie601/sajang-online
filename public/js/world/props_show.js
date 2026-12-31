// 구경거리의 받침: 유리 진열장, 받침대, 전시 탁자, 벽 진열함. 속에 든 것은 look/ 이 가까이 갔을 때 짓는다.
import { KIT } from './props_a.js';
const { cb, bx, stamp, txt, fill } = KIT, BLACK = 'gloss:#17181b', DARK = 'paint:#1d1e21', SILVER = 'metal:#b9bdc4', FELT = 'fabric:#2a2b30';
// 흰 이름표. 받침 앞면에 비스듬히 붙는다
const plate = (b, t, y, z, w = 0.2) => { if (!t) return; stamp(b, 'shw' + t, 420, 110, (g, W, H) => { fill(g, '#f4f3ef', 0, 0, W, H); txt(g, t, W / 2, H * 0.54, 44, '#17181b', { w: 800, max: W * 0.9 }); }, w, w * 0.262, 0, y, z); };
export const PROPS_SHOW = {
  none() {},
  // 유리 진열장: 검은 받침 + 유리 상자. 바닥면(물건이 놓이는 높이) = h
  vitrine(b, { w = 1, d = 0.5, h = 0.9, g = 0.42, col = BLACK, t = '', light = true } = {}) {
    cb(b, col, w, h - 0.05, d, 0, 0.05, 0, { r: 0.006 }); b.box(DARK, w - 0.06, 0.05, d - 0.06, 0, 0, 0); b.box(FELT, w - 0.03, 0.004, d - 0.03, 0, h, 0); const e = 0.012;
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(SILVER, e, g, e, x * (w / 2 - e / 2), h, z * (d / 2 - e / 2)); for (const z of [-1, 1]) b.box(SILVER, w, e, e, 0, h + g, z * (d / 2 - e / 2)); for (const x of [-1, 1]) b.box(SILVER, e, e, d, x * (w / 2 - e / 2), h + g, 0);
    b.plane('glass:#dfe9ee', w, g, 0, h + g / 2, d / 2); b.plane('glass:#dfe9ee', w, g, 0, h + g / 2, -d / 2, { ry: Math.PI }); for (const s of [-1, 1]) b.plane('glass:#dfe9ee', d, g, s * w / 2, h + g / 2, 0, { ry: s * Math.PI / 2 }); b.plane('glass:#dfe9ee', w, d, 0, h + g + e, 0, { rx: -Math.PI / 2 });
    plate(b, t, h - 0.13, d / 2 + 0.002); b.collide(w, d, 0, 0, { h: h + g }); if (light) b.light(0, h + g + 0.5, 0.1, { color: '#fff1da', power: 0.7, r: 1.7 });
  },
  // 받침대: 유리 없는 네모 기둥
  plinth(b, { w = 0.5, d = 0.5, h = 0.85, col = 'gloss:#e9e9ec', t = '', light = true } = {}) { cb(b, col, w, h, d, 0, 0, 0, { r: 0.006 }); plate(b, t, h - 0.12, d / 2 + 0.002, Math.min(0.2, w * 0.7)); b.collide(w, d, 0, 0, { h }); if (light) b.light(0, h + 0.9, 0.1, { color: '#fff1da', power: 0.6, r: 1.6 }); },
  // 전시 탁자
  showTable(b, { w = 1.4, d = 0.6, h = 0.8, top = 'timber:#d3b48c', leg = DARK, t = '' } = {}) { cb(b, top, w, 0.035, d, 0, h - 0.035, 0, { r: 0.006 }); for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(leg, 0.035, h - 0.035, 0.035, x * (w / 2 - 0.05), 0, z * (d / 2 - 0.05)); b.box(leg, w - 0.1, 0.05, 0.02, 0, h - 0.085, d / 2 - 0.05); plate(b, t, h - 0.06, d / 2 - 0.038, 0.17); b.collide(w, d, 0, 0, { h }); },
  // 벽 진열함: 벽에 붙은 얕은 상자. 바닥면 = y, 뒤판은 z=0
  wallCase(b, { w = 0.8, h = 0.5, d = 0.18, y = 1.05, col = DARK, back = 'paint:#e9e9ec', t = '', glass = true } = {}) { const e = 0.018; b.plane(back, w - e, h - e, 0, y + h / 2, 0.004); cb(b, col, w + e, e, d, 0, y - e, d / 2, { r: 0.003 }); cb(b, col, w + e, e, d, 0, y + h, d / 2, { r: 0.003 }); for (const s of [-1, 1]) bx(b, col, e, h, d, s * w / 2, y, d / 2); if (glass) b.plane('glass:#dfe9ee', w, h, 0, y + h / 2, d - 0.004); plate(b, t, y - 0.075, 0.006, 0.18); b.light(0, y + h + 0.25, 0.35, { color: '#fff1da', power: 0.5, r: 1.3 }); },
  // 나무 상자 하나. 작은 방(look/mini.js)이 들어앉는다. 바닥면 = 0
  nook(b, { w = 0.46, h = 0.34, d = 0.32, col = 'timber:#7a5232', stand = 0 } = {}) { const e = 0.014; if (stand) { b.box(DARK, w * 0.8, stand, d * 0.8, 0, 0, 0); b.collide(w, d, 0, 0, { h: stand + h }); } b.at(0, stand, 0, 0, () => { cb(b, col, w, e, d, 0, 0, 0, { r: 0.002 }); cb(b, col, w, e, d, 0, h - e, 0, { r: 0.002 }); for (const s of [-1, 1]) bx(b, col, e, h - e * 2, d, s * (w / 2 - e / 2), e, 0); bx(b, col, w - e * 2, h - e * 2, 0.008, 0, e, -d / 2 + 0.004); }); },
};
