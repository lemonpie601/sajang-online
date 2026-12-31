// 엘리베이터 두 대의 규칙. 서버와 화면이 같은 계산을 한다.
// 서버는 바뀐 순간의 상태(언제 무엇을 시작했나)만 보내고, 그 뒤의 위치와 문은 각자 시각으로 셈한다. 그래서 1초마다 알리는 일이 없고 서버가 잠들 수 있다.
export const ORDER = ['B1', '1F', '2F', '3F', '4F', 'RF'];
export const CAP = 13; // 정원
export const IDLE = 0, OPENING = 1, OPEN = 2, CLOSING = 3, MOVE = 4;
// 시간(ms). leg 한 층 지나는 데, stay 문을 열어 두는 동안, soon 층을 누른 뒤 닫히기까지, step 누가 탄 뒤, long 한 층에서 문을 붙잡아 둘 수 있는 끝, home 빈 칸이 제 층으로 돌아가기까지
export const T = { open: 1500, close: 1700, leg: 900, stay: 5000, pass: 3600, soon: 2000, step: 1500, long: 16_000, home: 25_000 };
const HOME = [1, 3], bit = (f) => 1 << f, trip = (c) => (Math.abs(c.to - c.f) + 1) * T.leg;
const KEYS = ['p', 'at', 'f', 'to', 'dir', 'go', 'call', 'n', 'since', 'till', 'q'];
const fresh = (i) => ({ p: IDLE, at: 0, f: HOME[i], to: HOME[i], dir: 0, go: 0, call: 0, n: 0, since: 0, till: 0, q: 0 });

// 지금 위치(층 번호, 소수). 반 층 동안 빨라지고, 고르게 가다가, 마지막 반 층 동안 느려진다
export function posOf(c, now) {
  if (c.p !== MOVE) return c.f; const D = Math.abs(c.to - c.f), t = Math.max(0, Math.min(D + 1, (now - c.at) / T.leg)), d = t < 1 ? t * t / 2 : t > D ? D - (D + 1 - t) ** 2 / 2 : t - 0.5; return c.f + Math.sign(c.to - c.f) * d;
}
// 문이 열린 만큼(0~1)
export const doorOf = (c, now) => (c.p === OPEN ? 1 : c.p === OPENING ? Math.max(0, Math.min(1, (now - c.at) / T.open)) : c.p === CLOSING ? Math.max(0, Math.min(1, 1 - (now - c.at) / T.close)) : 0);
export const full = (c) => c.n >= CAP;
export const lit = (c, f) => !!(c.go & bit(f)) || (c.p === MOVE && !c.q && c.to === f);

// 다음에 설 층. 가던 쪽으로 가까운 곳부터, 더 없으면 돌아선다. 만원이면 부르는 층은 지나친다. 없으면 -1
function next(c) {
  const m = c.go || !full(c) ? c.go | (full(c) ? 0 : c.call) : c.call; if (!m) return -1; if (m & bit(c.f)) return c.f;
  const on = (d) => { for (let f = c.f + d; f >= 0 && f < ORDER.length; f += d) if (m & bit(f)) return f; return -1; };
  if (c.dir) return on(c.dir) >= 0 ? on(c.dir) : on(-c.dir); const u = on(1), d = on(-1); return u < 0 ? d : d < 0 ? u : u - c.f <= c.f - d ? u : d;
}
const begin = (c, at) => { c.p = OPENING; c.at = c.since = at; c.till = 0; c.go &= ~bit(c.f); c.call &= ~bit(c.f); c.q = 0; };
const leave = (c, to, at, q = 0) => { c.p = MOVE; c.at = at; c.to = to; c.dir = Math.sign(to - c.f); c.q = q; };
// 때가 된 일을 순서대로 치른다. 언제 불러도, 몇 번에 나눠 불러도 같은 결과가 나온다
export function advance(c, now, i = 0) {
  for (let k = 0; k < 200; k++) {
    if (c.p === IDLE) {
      const n = next(c); if (n === c.f) begin(c, c.at); else if (n >= 0) leave(c, n, c.at); else { c.dir = 0; if (c.n || c.f === HOME[i] || now < c.at + T.home) return c; leave(c, HOME[i], c.at + T.home, 1); }
    } else if (c.p === OPENING) { if (now < c.at + T.open) return c; c.p = OPEN; c.at += T.open; c.till = Math.max(c.till, c.at + (c.go | c.call ? T.pass : T.stay)); }
    else if (c.p === OPEN) { if (now < c.till) return c; c.p = CLOSING; c.at = c.till; }
    else if (c.p === CLOSING) { if (now < c.at + T.close) return c; c.p = IDLE; c.at += T.close; }
    else { const e = c.at + trip(c); if (now < e) return c; c.f = c.to; if (c.q) { c.p = IDLE; c.at = e; c.q = 0; } else begin(c, e); }
  }
  return c;
}
// f 층에 문이 열리기까지 걸릴 시간
function eta(c, i, f, now) { const q = { ...c, call: c.call | bit(f) }; if (q.p === IDLE) q.at = now; else turn(q, now); let t = now; for (let k = 0; k < 60; k++) { advance(q, t, i); if (q.f === f && (q.p === OPENING || q.p === OPEN)) return Math.max(0, q.at - now); t = q.p === OPENING ? q.at + T.open : q.p === OPEN ? q.till : q.p === CLOSING ? q.at + T.close : q.p === MOVE ? q.at + trip(q) : t + 1; } return 1e6; }
// 가는 길에 설 곳이 생겼으면 거기서 먼저 선다. 이미 멈출 수 없을 만큼 갔으면 지나친다
function turn(c, now) {
  if (c.p !== MOVE) return; const d = Math.sign(c.to - c.f), m = c.go | (full(c) ? 0 : c.call); if (c.q && m & bit(c.to)) c.q = 0;
  for (let f = c.f + d; f !== c.to; f += d) if (m & bit(f) && now - c.at <= Math.abs(f - c.f) * T.leg) { c.to = f; c.q = 0; return; }
}

export class Bank {
  constructor(snap) { this.cars = [fresh(0), fresh(1)]; if (snap) this.load(snap); }
  load(l) { if (Array.isArray(l) && l.length === 2) l.forEach((a, i) => { if (Array.isArray(a) && a.length === KEYS.length && a.every(Number.isFinite)) KEYS.forEach((k, j) => { this.cars[i][k] = a[j]; }); }); return this; }
  snap() { return this.cars.map((c) => KEYS.map((k) => c[k])); }
  sync(now) { this.cars.forEach((c, i) => advance(c, now, i)); return this; }
  at(c, f) { return c.p !== MOVE && c.f === f; }
  // 문이 이미 열려 있거나 열리는 칸. 닫히는 중이면 다시 연다
  #hold(c, now, ms) {
    const busy = c.go | c.call, end = c.since + T.long;
    if (c.p === OPEN) { c.till = Math.max(c.till, busy ? Math.min(now + ms, end) : now + ms); return true; } if (c.p === OPENING) return true; if (busy && now > end) return false;
    if (c.p === CLOSING) { c.p = OPENING; c.at = Math.round(now - doorOf({ ...c, p: CLOSING }, now) * T.open); c.till = now + T.open + ms; return true; } if (c.p === IDLE) { c.at = now; begin(c, now); return true; } return false;
  }
  // 복도에서 f 층으로 부른다. 지금 와 있으면 문을 열고, 아니면 먼저 올 수 있는 칸에 맡긴다. 결과: 'open' | 'coming'
  call(f, now) {
    this.sync(now); const here = this.cars.filter((c) => this.at(c, f) && !full(c)); for (const c of here.sort((a, b) => doorOf(b, now) - doorOf(a, now))) if (this.#hold(c, now, 2500)) return 'open';
    if (this.cars.some((c) => !full(c) && (c.call & bit(f) || c.go & bit(f) || (c.p === MOVE && !c.q && c.to === f)))) { this.#share(now); return 'coming'; }
    this.#give(f, now); return 'coming';
  }
  #give(f, now, not) { const cost = (c, i) => eta(c, i, f, now) + (full(c) ? 9000 : 0) + (i === not ? 60_000 : 0), i = cost(this.cars[1], 1) < cost(this.cars[0], 0) ? 1 : 0, c = this.cars[i]; c.call |= bit(f); if (c.p === IDLE) { c.at = now; advance(c, now, i); } else turn(c, now); }
  // 한 대가 놀고 있으면 바쁜 칸이 맡은 부름을 덜어 준다
  #share(now) { this.cars.forEach((c, i) => { const o = this.cars[1 - i]; if (!c.call || o.p !== IDLE || o.go | o.call) return; for (let f = 0; f < ORDER.length; f++) if (c.call & bit(f) && !(c.p === MOVE && c.to === f) && eta(o, 1 - i, f, now) + 3000 < eta(c, i, f, now)) { c.call &= ~bit(f); o.call |= bit(f); o.at = now; advance(o, now, 1 - i); return; } }); }
  // 안에서 층을 누른다. 여러 층을 눌러 두면 가는 길 순서대로 선다
  go(i, f, now) { this.sync(now); const c = this.cars[i]; if (this.at(c, f)) return this.#hold(c, now, T.soon); if (c.p === MOVE && c.to === f) { c.q = 0; return true; } c.go |= bit(f); if (c.p === IDLE) { c.at = now; advance(c, now, i); } else if (c.p === OPEN) c.till = Math.min(c.till, Math.max(now + T.soon, c.since + T.open + 1200)); else turn(c, now); this.#share(now); return true; }
  open(i, now) { this.sync(now); return this.#hold(this.cars[i], now, 4000); }
  close(i, now) { this.sync(now); const c = this.cars[i]; if (c.p !== OPEN || now < c.at + 500) return false; c.till = now; advance(c, now, i); return true; }
  // 닫히는 문에 사람이 끼면 다시 열린다
  block(i, now) { this.sync(now); const c = this.cars[i]; return c.p === CLOSING && doorOf(c, now) > 0.1 && this.#hold(c, now, 900); }
  // 타고 있는 사람 수가 바뀌었다. 만원이 되면 맡아 둔 부름을 다른 칸에 넘긴다
  count(i, n, now) { this.sync(now); const c = this.cars[i], up = n > c.n, was = full(c); if (n === c.n) return; c.n = n; if (up && c.p === OPEN && !full(c)) c.till = Math.max(c.till, Math.min(now + T.step, c.since + T.long)); if (full(c) && !was && !full(this.cars[1 - i])) for (let f = 0; f < ORDER.length; f++) if (c.call & bit(f)) { c.call &= ~bit(f); this.#give(f, now, i); } if (was && !full(c)) turn(c, now); if (c.p === IDLE && !n) c.at = Math.max(c.at, now); }
  // 이 층에서 부른 표시(복도 단추의 불)
  waits(f) { return this.cars.some((c) => c.call & bit(f) || (c.p === MOVE && !c.q && c.to === f)); }
}
