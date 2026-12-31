// 로비의 사옥 모형. 도면(world/layout.js)을 그대로 줄여 짓는다. 고른 층이 서랍처럼 빠져나온다.
// 층의 창은 그 층 구경거리를 본 만큼 켜지고, 아직 못 본 자리에는 빨간 불이 켜져 있다. 다섯 방을 다 찾으면 옥상에 의자가 놓인다.
import { FLOORS } from '../world/layout.js';
import { planOf } from '../world/building.js';
import { KIT } from '../world/props_a.js';
import { ALL } from './plan.js';
const { txt, fill, leaf } = KIT, S = 1 / 34, H = 0.1, Y0 = 0.62, UP = ['B1', '1F', '2F', '3F', '4F', 'RF'], ORDER = ['1F', '2F', '3F', 'RF', '4F', 'B1'], W = 1.02, D = 0.74, OUT = 0.5, yOf = (f) => Y0 + 0.012 + UP.indexOf(f) * H, MINIS = ['m1', 'm2', 'm3', 'm4', 'm5'];
const OPEN = ['1F', '2F', '3F', 'RF'], done = (c) => MINIS.every((k) => c.seen(k));
// 이름마다 [폭, 깊이, 높이, 색]. 폭은 도면에 적혀 있으면 그것을 쓴다
const BOX = { deskCluster: [2.7, 1.5, 0.75, '#d3b48c'], deskSingle: [1.6, 0.7, 0.75, '#a57f41'], deskBoss: [2.2, 1, 0.78, '#4a2f20'], bookshelf: [2.6, 0.36, 2, '#6b4a33'], sofa: [2.1, 0.85, 0.7, '#3b3f45'], armchair: [0.75, 0.75, 0.7, '#8a6f5a'], meetingTable: [4.6, 1.2, 0.74, '#84593c'], readingDesk: [3, 1.2, 0.74, '#84593c'], cafeCounter: [6.4, 0.8, 1.05, '#2f5a4a'], cafeBack: [6, 0.5, 2, '#2b2c30'], kitchenCounter: [4.1, 0.65, 0.9, '#40616c'], storeCounter: [3, 0.9, 1, '#e4e4e6'], storeShelf: [2.4, 0.8, 1.5, '#cfd2d6'], storeFridge: [2.4, 0.7, 2, '#9fb8c4'], iceFreezer: [1.5, 0.7, 0.9, '#dfe6ea'], cabinetLow: [1.8, 0.42, 0.9, '#84593c'], fileCabinet: [1.5, 0.5, 1.3, '#8d9372'], lockers: [1.3, 0.45, 1.85, '#54707f'], receptionDesk: [5, 1.1, 1.1, '#17181b'], stall: [0.95, 1.45, 2, '#2f5a4a'], trophyCase: [1.8, 0.4, 1.95, '#4a2f20'], serverRack: [0.7, 1, 2.1, '#17181b'], metalShelf: [2, 0.5, 2.1, '#5d7f96'], vending: [0.8, 0.9, 1.85, '#7b2430'], fridge: [0.9, 0.8, 1.8, '#dbdbdf'], copier: [1.1, 0.7, 1.1, '#dfe0e3'], coffeeTable: [1.3, 0.65, 0.42, '#c9ccd1'], bench: [2.6, 0.5, 0.45, '#5b5c63'], parkBench: [1.9, 0.6, 0.8, '#a9774a'], roundTable: [1.1, 1.1, 0.74, '#c99a69'], cafeTable: [0.85, 0.85, 0.74, '#c99a69'], patioTable: [1.1, 1.1, 0.74, '#b98a5a'], highTable: [1.8, 0.6, 1.02, '#b98a5a'], console: [1.2, 0.34, 0.82, '#2b2b2e'], waterTank: [2.2, 1.7, 1.6, '#c9ccd1'], acUnit: [1, 0.5, 0.9, '#e4e6e7'], crac: [2.2, 0.9, 1.9, '#dfe0e3'], generator: [3, 2, 1.8, '#5d6b5a'], workbench: [3.2, 0.7, 0.9, '#a57f41'] };
const GREEN = { plantPot: [0.45, 1.3], tree: [1.7, 3.4], shrub: [0.5, 0.7] }, LONG = { plantBox: 0.4, hedge: 0.75 };

function plate(b, f, c) {
  const F = FLOORS[f], P = planOf(f), X = (v) => P.x(v) * S, Z = (v) => P.z(v) * S, open = OPEN.includes(f), wall = f === 'B1' ? 'paint:#8d929b' : 'paint:#f1f1f3', wh = f === 'RF' ? 0.062 : 0.066;
  b.box(f === 'RF' ? 'paint:#a9774a' : f === 'B1' ? 'paint:#5b6068' : 'paint:#d5d6da', W - 0.03, 0.006, D - 0.02, 0, 0, 0);
  const seg = (x0, z0, x1, z1) => { const a = Math.abs(x1 - x0), e = Math.abs(z1 - z0); if (a + e < 0.004) return; b.box(wall, a + 0.006, wh, e + 0.006, (x0 + x1) / 2, 0.006, (z0 + z1) / 2); };
  for (const [x0, y0, x1, y1, o = {}] of F.walls) { if (o.ext) continue; const hz = y0 === y1; let at = hz ? x0 : y0; const end = hz ? x1 : y1; for (const [k, p, q] of [...(o.ops || [])].sort((a, e) => a[1] - e[1])) { if (/window/.test(k)) continue; hz ? seg(X(at), Z(y0), X(p), Z(y0)) : seg(X(x0), Z(at), X(x0), Z(p)); at = q; } hz ? seg(X(at), Z(y0), X(end), Z(y0)) : seg(X(x0), Z(at), X(x0), Z(end)); }
  { const [a, e, g, h] = F.shaft.r; b.box('paint:#24252a', (g - a) * P.x(1) * 0 + (X(g) - X(a)), 0.07, Z(h) - Z(e), (X(a) + X(g)) / 2, 0.006, (Z(e) + Z(h)) / 2); }
  for (const [n, px, py, deg = 0, o = {}] of F.props) { if (o.up || o.ceil) continue; const q = BOX[n], g = GREEN[n], x = X(px), z = Z(py), ry = deg * Math.PI / 180; if (q) b.box('paint:' + (o.col && !/Shelf|desk/i.test(n) ? o.col : q[3]), (o.w || q[0]) * S, q[2] * S, q[1] * S, x, 0.006, z, { ry }); else if (g) { b.ball('paint:#4c7a4a', g[0] * S, x, 0.006 + g[1] * S * 0.75, z, { seg: 7, segV: 5 }); b.box('paint:#5b4636', 0.006, g[1] * S * 0.6, 0.006, x, 0.006, z); } else if (LONG[n]) b.box('paint:#4c7a4a', (o.w || 2) * S, 0.022, LONG[n] * S, x, 0.006, z, { ry }); else if (n === 'gardenBed') b.box('paint:#5f8a52', 8.4 * S, 0.012, 7 * S, x, 0.006, z); }
  if (open) for (const s of ALL) if (s.f === f && !s.off) { const on = c.seen(s.id); b.ball(on ? 'glow:#ffdf9a' : 'glow:#ff3b2c', on ? 0.0055 : 0.0085, X(s.at[0]), 0.05, Z(s.at[1]), { seg: 8, segV: 6 }); b.box(on ? 'paint:#b9a06a' : 'paint:#c8352c', 0.0022, 0.044, 0.0022, X(s.at[0]), 0.006, Z(s.at[1])); }
}
// 앞면: 서랍 앞판처럼 층과 함께 움직인다. 본 만큼 창이 켜진다
function front(b, f, c) {
  const [n, all] = c.count(f), dark = !OPEN.includes(f), lit = dark || !all ? 0 : n / all; b.box(f === 'B1' ? 'gloss:#3a3c42' : f === '1F' ? 'gloss:#17181b' : 'gloss:#e9e9ec', W, H - 0.004, 0.012, 0, 0, D / 2 + 0.004); if (f === 'RF') return;
  b.decal(W - 0.03, H - 0.02, (g, w, h) => { const N = 17, bg = f === 'B1' ? '#3a3c42' : f === '1F' ? '#17181b' : '#e9e9ec'; fill(g, bg, 0, 0, w, h); const order = [...Array(N).keys()].sort((a, e) => ((a * 7 + 3) % N) - ((e * 7 + 3) % N)); for (let i = 0; i < N; i++) { const on = order.indexOf(i) < Math.round(lit * N), x = w * (i + 0.14) / N, ww = w * 0.72 / N; if (i === 8) { fill(g, '#111114', x, h * 0.1, ww, h * 0.8); txt(g, f, x + ww / 2, h * 0.52, h * 0.42, '#f4f3ef', { w: 900, max: ww * 0.8 }); continue; } if (f === 'B1') { fill(g, '#2a2c31', x, h * 0.4, ww, h * 0.2); continue; } fill(g, on ? '#ffdc93' : '#27303f', x, h * 0.16, ww, h * 0.66); fill(g, on ? '#f0bf66' : '#1b2230', x, h * 0.62, ww, h * 0.2); fill(g, bg, x + ww / 2 - 1, h * 0.16, 2, h * 0.66); } }, 0, H / 2 - 0.002, D / 2 + 0.0108, { ppm: 900, glow: 1 });
}
const NAMES = { '1F': ['1층, 공용시설', '로비, 카페, 편의점, 휴게실, 자료 열람실'], '2F': ['2층, 일반업무 구역', '전략기획실, 크리에이티브팀, 회의실, 탕비실'], '3F': ['3층, 특수사업부와 기록관리실', '문서 보관실, 자료 열람실, 소규모 회의실'], RF: ['옥상정원', '난간, 텃밭, 흡연 구역, 창고'], '4F': ['4층, 경영진 구역', '권한자 전용. 모형에서도 불이 꺼져 있다.'], B1: ['지하 1층', '관계자 외 출입 제한. 발전기 소리는 모형에 없다.'] };
const left = (c, f) => ALL.filter((s) => s.f === f && !s.off && !c.seen(s.id)), say = (c, f) => { const [n, all] = c.count(f), l = left(c, f); return `${NAMES[f][1]}\n${n >= all ? `구경거리 ${all}곳을 모두 봤다. 창이 다 켜졌다.` : `구경거리 ${all}곳 가운데 ${n}곳을 봤다. 아직 빨간 불: ${l.slice(0, 2).map((s) => s.name).join(', ')}${l.length > 2 ? ' 말고도 더' : ''}`}`; };

export default {
  model: {
    page: 2048,
    make(b, c) {
      const fin = done(c); for (const s of [-1, 1]) b.box('gloss:#d9dadd', 0.012, H * 5 - 0.004, D, s * (W / 2 + 0.004), Y0 + 0.012, 0); b.box('gloss:#d9dadd', W + 0.02, H * 5 - 0.004, 0.012, 0, Y0 + 0.012, -D / 2 - 0.002); b.box('gloss:#17181b', W + 0.16, 0.012, D + 0.12, 0, Y0, 0); for (let i = 1; i < 5; i++) b.box('paint:#8d929b', W, 0.004, 0.02, 0, yOf(UP[i]) - 0.004, -D / 2 + 0.02);
      for (const s of [-1, 1]) for (let i = 1; i < 5; i++) for (let k = 0; k < 7; k++) b.box('gloss:#27303f', 0.002, 0.05, 0.06, s * (W / 2 + 0.0105), yOf(UP[i]) + 0.022, (k - 3) * 0.098);
      for (const f of UP) b.at(0, yOf(f), 0, 0, () => b.moving((q) => { q.S = 1024; q.fine = b.fine; plate(q, f, c); front(q, f, c); if (f === 'RF') { q.box('gloss:#d9dadd', W + 0.02, 0.012, 0.01, 0, 0.004, -D / 2); if (fin) { q.at(0.02, 0.006, 0.245, 0, () => { q.tf(-0.05, 0, 0, { sx: 0.085, sy: 0.085, sz: 0.085, ry: 0.5 }, () => { const R = 'gloss:#c8352c'; q.box(R, 0.44, 0.05, 0.42, 0, 0.43, 0); q.box(R, 0.44, 0.46, 0.04, 0, 0.5, -0.2); for (const x of [-1, 1]) for (const z of [-1, 1]) q.box(R, 0.04, 0.43, 0.04, x * 0.19, 0, z * 0.18); }); const a = c.avatar(); if (a?.width) { const h = 0.13, w = h * a.width / a.height; q.decal(w, h, (g, x, y) => g.drawImage(a, 0, 0, x, y), 0.035, h / 2, 0, { ppm: 2400 }); q.box('paper:#f4f3ef', 0.04, 0.002, 0.02, 0.035, 0, 0); } }); } } }, (g, s) => { const st = s.c.state, on = s.on && s.c.state.items?.[s.i] === f ? 1 : 0; st[f] = (st[f] || 0) + (on - (st[f] || 0)) * (1 - Math.exp(-5 * Math.min(0.05, s.dt || 0.016))); if (f !== 'RF') g.position.z = st[f] * OUT; }, { r: 9 }));
    },
    items(c) {
      const l = [{ t: '사옥 모형, 34분의 1', s: done(c) ? '옥상에 전에 없던 것이 놓였다.' : `본 만큼 창에 불이 켜진다. 빨간 불은 아직 못 본 자리.\n작은 방은 다섯 개 가운데 ${MINIS.filter((k) => c.seen(k)).length}개 찾았다.`, at: [0, Y0 + 0.3, 0], d: 1.55, el: 16, az: 18, fov: 42 }], order = [null];
      for (const f of ORDER) { const roof = f === 'RF'; l.push({ t: NAMES[f][0], s: OPEN.includes(f) ? say(c, f) : NAMES[f][1], at: [0, yOf(f) + 0.01, roof ? 0 : OUT + 0.02], d: 1.02, el: 56, az: 0, fov: 42 }); order.push(f); }
      if (done(c)) { l.splice(1, 0, { t: '여섯 번째 방', s: '“여섯 번째 방은 따로 만들지 않았습니다. 여기가 그 방입니다.\n밤에 혼자 남아 계신 분이 앉으시라고 의자는 늘 비워 둡니다.”', at: [0.01, yOf('RF') + 0.07, 0.245], d: 0.42, el: 12, az: 8, fov: 40, do: { k: 'chair', label: '작은 의자 하나 챙기기', sfx: ['pick_up'], run: (q) => { q.G.hold('redchair'); return '손바닥만 한 빨간 의자를 챙겼다.\n빈자리에는 어느새 똑같은 의자가 놓여 있다.'; } } }); order.splice(1, 0, 'RF'); }
      c.state.items = order; return l;
    },
  },
};
void leaf;
