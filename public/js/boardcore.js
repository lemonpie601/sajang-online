// 화이트보드 규칙과 그림 자료. 서버와 브라우저가 함께 쓴다(3D와 DOM 은 모른다).
// 좌표는 판 높이를 1200 으로 본 정수다. 폭은 판마다 다르다. 선은 {s:번호, by:그린 사원, c:잉크, w:굵기, d:그린 때(시간 단위), p:[x, y, dx, dy, dx, dy…]}
import { FLOORS } from './world/layout.js';
export const TALL = 1200, WIDTH_M = 34;
export const INKS = [['#17181b', '검정'], ['#c1272d', '빨강'], ['#1f5fbf', '파랑'], ['#2f8f4e', '초록'], ['#e39a00', '노랑']], RUB = 5; // RUB 는 지우개. 자기가 그린 것만 지운다
export const NIBS = [8, 20, 44, 88, 176]; // 앞의 셋은 펜, 뒤의 셋은 지우개로 쓴다
export const CAP = { nums: 20_000, strokes: 800 }, SOLO_CAP = { nums: 8000, strokes: 400 };
export const STROKE_NUMS = 1600, BATCH_NUMS = 160; // 선 하나와 메시지 하나에 담는 숫자
export const ASK_MS = 20_000, REACH = 400, OLD_HOURS = 24; // 묻고 기다리는 시간, 그릴 수 있는 거리(cm), 혼자서도 지울 수 있게 되는 시간
// 판에 그림이 붙는 자리(m). 테두리 안쪽보다 조금 작다
export const face = (w) => [(w - 0.06) * 0.985, 1.09 * 0.98];

// 도면에서 id 가 붙은 화이트보드. x, y 는 서버가 쓰는 위치 단위(cm)
export const BOARDS = {};
for (const [f, F] of Object.entries(FLOORS)) for (const [name, px, py, , o] of F.props) {
  if (name !== 'whiteboardStand' || !o?.id) continue; const [x0, y0, x1, y1] = F.b, S = WIDTH_M / (x1 - x0), cm = (v) => Math.round((v + 40) * 100), [w, h] = face(o.w);
  BOARDS[o.id] = { f, name: F.rooms.find(({ r }) => px > r[0] && px < r[2] && py > r[1] && py < r[3]).name, x: cm((px - (x0 + x1) / 2) * S), y: cm((py - (y0 + y1) / 2) * S), W: Math.round(TALL * w / h) };
}
export const isBoard = (id) => typeof id === 'string' && Object.hasOwn(BOARDS, id);
export const hourNow = () => Math.floor(Date.now() / 3.6e6);

export class Board {
  constructor(id) { this.id = id; this.W = BOARDS[id].W; this.list = []; this.next = 1; this.nums = 0; }
  // p 는 [x, y, dx, dy…]. 판 밖으로 나간 점은 가장자리로 당긴다. 이상한 값이 있으면 null
  fit(p) {
    if (!Array.isArray(p) || p.length < 2 || p.length % 2 || !p.every((v) => Number.isInteger(v) && Math.abs(v) < 9999)) return null; const out = []; let x = 0, y = 0;
    for (let i = 0; i < p.length; i += 2) { x += p[i]; y += p[i + 1]; out.push(Math.max(0, Math.min(this.W, x)), Math.max(0, Math.min(TALL, y))); } return out;
  }
  add({ by, c, w, d = hourNow(), s = this.next }, abs) { this.next = Math.max(this.next, s + 1 || 0); const st = { s, by, c, w, d, p: abs.slice(0, 2), x: abs[0], y: abs[1] }; this.list.push(st); this.nums += 2; return this.extend(st, abs.slice(2)); }
  extend(st, abs) { for (let i = 0; i < abs.length; i += 2) { st.p.push(abs[i] - st.x, abs[i + 1] - st.y); st.x = abs[i]; st.y = abs[i + 1]; } this.nums += abs.length; return st; }
  find(s) { for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].s === s) return this.list[i]; return null; }
  lastOf(by) { return this.list.findLast((st) => st.by === by) || null; }
  drop(match) { const gone = this.list.filter(match); if (gone.length) { for (const st of gone) { st.gone = true; this.nums -= st.p.length; } this.list = this.list.filter((st) => !st.gone); } return gone; }
  // 자리가 모자라면 가장 많이 그린 사원의 가장 오래된 선부터 뺀다. 한 사람이 마구 그려도 남의 그림이 밀려나지 않는다
  trim(cap = CAP) {
    const gone = []; while (this.nums > cap.nums || this.list.length > cap.strokes) { const sum = new Map(); for (const st of this.list) sum.set(st.by, (sum.get(st.by) || 0) + st.p.length + 12); const [by] = [...sum].reduce((a, b) => (b[1] > a[1] ? b : a)); let over = Math.max(this.nums - cap.nums, 1) + 400; gone.push(...this.drop((st) => st.by === by && over > 0 && (over -= st.p.length + 12, true))); } return gone;
  }
  // 저장과 전송에 쓰는 모양: {n:다음 번호, who:[사원 id], l:[[번호, who 의 자리, 잉크, 굵기, 때, …p]]}
  pack() { const who = []; return { n: this.next, l: this.list.map(({ s, by, c, w, d, p }) => { let i = who.indexOf(by); if (i < 0) i = who.push(by) - 1; return [s, i, c, w, d, ...p]; }), who }; }
  load({ n = 1, who, l }) {
    this.list = []; this.nums = 0; for (const [s, i, c, w, d, ...p] of l) { const abs = this.fit(p); if (abs) this.add({ s, by: who[i] ?? '', c, w, d }, abs); } this.next = Math.max(this.next, n); return this;
  }
}

// 꺾이지 않은 점을 덜어 낸다. 첫 점과 끝 점은 남는다. abs 는 [x, y, x, y…]
export function thin(abs, eps = 1) {
  const n = abs.length / 2; if (n < 3) return abs; const keep = new Uint8Array(n), todo = [[0, n - 1]]; keep[0] = keep[n - 1] = 1;
  while (todo.length) { const [a, b] = todo.pop(), ax = abs[a * 2], ay = abs[a * 2 + 1], dx = abs[b * 2] - ax, dy = abs[b * 2 + 1] - ay, q = dx * dx + dy * dy; let far = eps * eps, at = 0;
    for (let i = a + 1; i < b; i++) { const x = abs[i * 2] - ax, y = abs[i * 2 + 1] - ay, t = q ? Math.max(0, Math.min(1, (x * dx + y * dy) / q)) : 0, e = (x - t * dx) ** 2 + (y - t * dy) ** 2; if (e > far) { far = e; at = i; } } if (at) { keep[at] = 1; todo.push([a, at], [at, b]); } }
  return abs.filter((_, i) => keep[i >> 1]);
}
export const steps = (abs) => abs.map((v, i) => (i < 2 ? v : v - abs[i - 2])); // 절대 좌표 → 보내는 모양

/* ── 2층에 한 장뿐이던 때의 그림: 1000×600 에 [{c:'#rrggbb', w, p:[x, y, x, y…]}] ── */
export const FIRST = 'creative';
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), closest = (l, d) => l.reduce((a, v, i) => (d(v) < d(l[a]) ? i : a), 0);
export function fromOld({ c, w, p }, W) {
  if (typeof c !== 'string' || !/^#[0-9a-f]{6}$/i.test(c) || !Number.isFinite(w) || !Array.isArray(p) || p.length < 2 || p.length % 2 || !p.every(Number.isFinite)) return null; const a = rgb(c), white = a.every((v) => v > 240);
  return { c: white ? RUB : closest(INKS, ([q]) => rgb(q).reduce((s, v, i) => s + (v - a[i]) ** 2, 0)), w: closest(NIBS, (v) => Math.abs(v - w * 2)), abs: p.map((v, i) => Math.round(Math.max(0, Math.min(1, v / (i % 2 ? 600 : 1000))) * (i % 2 ? TALL : W))) };
}
// 예전 화면은 긴 선을 토막 내 보냈다. 이어지는 토막은 다시 한 선으로 붙인다
export function loadOld(board, list) {
  let last = null; for (const o of list) { const q = fromOld(o, board.W); if (!q) continue; const { c, w, abs } = q; if (last && last.c === c && last.w === w && last.x === abs[0] && last.y === abs[1] && abs.length > 2 && last.p.length + abs.length < STROKE_NUMS) board.extend(last, thin(abs).slice(2)); else last = board.add({ by: '', c, w, d: 0 }, thin(abs)); } board.trim(); return board;
}
export const toOld = (board) => board.list.map(({ c, w, p }) => { let x = 0, y = 0; return { c: c === RUB ? '#ffffff' : INKS[c][0], w: Math.min(24, NIBS[w] / 2), p: p.map((v, i) => (i % 2 ? Math.round((y += v) / 2) : Math.round((x += v) / board.W * 1000))) }; });
