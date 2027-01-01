// 숨바꼭질 한 판을 하는 자리. 도면(layout.js)의 벽과 문만 보고 층마다 한 번 칸을 나눈다. 서버와 화면이 같은 것을 쓴다.
//   ok(x, y)   걸어서 닿는 방과 복도 안인가. 벽 속, 잠긴 방, 계단, 엘리베이터, 건물 밖은 아니다
//   door(x, y) 문 앞이나 엘리베이터 앞이라 자리를 고정할 수 없는가
//   spawn      다른 층에서 불려 온 사원이 설 자리들 [x, y]. 엘리베이터에서 가까운 순서
// x, y 는 서버에 보내는 것과 같은 cm(0~8000). 가구는 보지 않으므로 가구 위나 뒤도 ok 다
import { FLOORS } from '../world/layout.js';

const WIDE = 34, S = 0.2; // 건물 가로(m), 한 칸(m)
const made = new Map();
export function groundOf(f) { if (!made.has(f)) made.set(f, make(FLOORS[f])); return made.get(f); }

function make(F) {
  const [bx, by, ex, ey] = F.b, k = WIDE / (ex - bx), X = (v) => (v - bx) * k, Y = (v) => (v - by) * k, deep = (ey - by) * k, W = Math.ceil(WIDE / S), D = Math.ceil(Y(Math.max(ey, F.hall?.south || 0)) / S), on = new Uint8Array(W * D), near = new Uint8Array(W * D);
  const each = (x0, y0, x1, y1, fn) => { for (let j = Math.max(0, Math.floor(y0 / S - 0.5)); j < Math.min(D, Math.ceil(y1 / S + 0.5)); j++) for (let i = Math.max(0, Math.floor(x0 / S - 0.5)); i < Math.min(W, Math.ceil(x1 / S + 0.5)); i++) { const x = (i + 0.5) * S, y = (j + 0.5) * S; if (x >= x0 && x <= x1 && y >= y0 && y <= y1) fn(j * W + i, x, y); } };
  // 방 안은 열고, 벽과 막힌 것은 닫는다
  for (const r of F.rooms) if (!r.stair) each(X(r.r[0]), Y(r.r[1]), X(r.r[2]), Y(r.r[3]), (n) => { on[n] = 1; });
  for (const r of F.rooms) if (r.stair) each(X(r.r[0]), Y(r.r[1]), X(r.r[2]), Y(r.r[3]), (n) => { on[n] = 0; });
  const s = F.shaft.r, side = F.shaft.door === 'S' ? 1 : -1, front = Y(F.shaft.at); each(X(s[0]) - 0.1, Y(s[1]) - 0.1, X(s[2]) + 0.1, Y(s[3]) + 0.1, (n) => { on[n] = 0; });
  const ways = []; // 지나다니는 문 [x0, y0, x1, y1]
  for (const [x0, y0, x1, y1, o = {}] of F.walls) {
    const flat = y0 === y1, t = (o.ext ? 0.15 : 0.08) + 0.04, at = flat ? Y(y0) : X(x0), T = flat ? X : Y, open = (o.ops || []).filter(([kind, , , q = {}]) => /^(door|arch|auto)$/.test(kind) && !q.lock && !q.stair).map(([, a, e]) => [T(a), T(e)]); let u = T(flat ? x0 : y0) - t;
    const shut = (a, e) => { if (e > a) each(...(flat ? [a, at - t, e, at + t] : [at - t, a, at + t, e]), (n) => { on[n] = 0; }); };
    for (const [a, e] of open.sort((p, q) => p[0] - q[0])) { shut(u, a + 0.05); u = e - 0.05; ways.push(flat ? [a, at, e, at] : [at, a, at, e]); } shut(u, T(flat ? x1 : y1) + t);
    for (const [kind, a, e, q = {}] of o.ops || []) if (/^(door|auto)$/.test(kind) && q.stair) ways.push(flat ? [T(a), at, T(e), at] : [at, T(a), at, T(e)]);
  }
  if (F.hall) ways.push([X(F.hall.cols[0]), Y(F.hall.gate), X(F.hall.cols[1]), Y(F.hall.gate)]); // 1층 정문의 게이트 줄
  for (const [x0, y0, x1, y1] of F.parapet || []) each(Math.min(X(x0), X(x1)) - 0.35, Math.min(Y(y0), Y(y1)) - 0.35, Math.max(X(x0), X(x1)) + 0.35, Math.max(Y(y0), Y(y1)) + 0.35, (n) => { on[n] = 0; });
  // 엘리베이터 앞에서 걸어 닿는 칸만 남긴다
  const go = new Uint8Array(W * D), q = [], put = (n) => { if (on[n] && !go[n]) { go[n] = 1; q.push(n); } }; for (const c of F.shaft.cabs) put(Math.floor((front + side * 0.9) / S) * W + Math.floor(X(c) / S));
  for (let i = 0; i < q.length; i++) { const n = q[i], x = n % W; if (x) put(n - 1); if (x < W - 1) put(n + 1); if (n >= W) put(n - W); if (n + W < W * D) put(n + W); }
  for (const [x0, y0, x1, y1] of ways) each(x0 - 0.9, y0 - 0.9, x1 + 0.9, y1 + 0.9, (n, x, y) => { const a = Math.max(x0 - x, 0, x - x1), b = Math.max(y0 - y, 0, y - y1); if (Math.hypot(a, b) < 0.85) near[n] = 1; });
  for (const c of F.shaft.cabs) each(X(c) - 0.9, front - 1.4, X(c) + 0.9, front + 1.4, (n) => { near[n] = 1; });
  const ox = 40 - WIDE / 2, oy = 40 - deep / 2, cell = (x, y) => { const i = Math.floor((x / 100 - ox) / S), j = Math.floor((y / 100 - oy) / S); return i < 0 || j < 0 || i >= W || j >= D ? -1 : j * W + i; };
  const cm = (n) => [Math.round(((n % W + 0.5) * S + ox) * 100), Math.round(((Math.floor(n / W) + 0.5) * S + oy) * 100)];
  return { ok: (x, y) => go[cell(x, y)] === 1, door: (x, y) => near[cell(x, y)] === 1, spawn: q.filter((n, i) => i < 2200 && !near[n] && (n % W) % 4 === 1 && Math.floor(n / W) % 4 === 1).map(cm), W, D, S, go, near };
}
