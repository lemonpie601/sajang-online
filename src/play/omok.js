// 오목. 15x15, 다섯 개 이상 이으면 이기고 금수는 없다. 판은 서버가 갖고 있고, 화면에는 새로 둔 수만 보낸다.
import { Invites, apart, dice } from './tools.js';

const SIZE = 15;
const CELLS = SIZE * SIZE;
const TURN_MS = 40_000;
const GRACE_MS = 800; // 늦게 닿는 수를 조금 봐준다
const AWAY_MS = 30_000; // 끊긴 사람을 기다리는 시간
const AWAY_ALL_MS = 90_000; // 한 판에 끊겨 있을 수 있는 시간을 모두 합쳐
const MORE_MS = 60_000; // '한 판 더' 를 기다리는 시간
const SEE_CM = 800;
const SEERS = 20;
const NEW_PER_MIN = 5;

export class Omok {
  static rates = { omk: [4, 5000], omka: [6, 5000], omkp: [12, 5000] };

  constructor(play) {
    this.o = play.o;
    // {사원: 판}. 판 {n 번호, ids [흑, 백], b 칸마다 0 빈칸 1 흑 2 백, c 둔 수, last, until, left, turn 차례 시계,
    //   away {사원: {timer, at}}, slack {사원: 남은 ms}, sees 구경하는 사원, fs 알린 층, over, more '한 판 더' 를 누른 사원}
    this.games = new Map();
    this.seeing = new Map(); // {구경하는 사원: 판}
    this.next = dice(1e6);
    this.asks = new Invites(this.o, 'omk', { busy: (id) => Boolean(this.live(id)) });
  }

  live(id) {
    const g = this.games.get(id);
    return g && !g.over ? g : null;
  }

  // {t:'omk', to} 한 판 하자
  omk(ws, a, msg) {
    this.asks.ask(ws, a, msg.to);
  }

  // {t:'omka', from, ok} 그 대답
  omka(ws, a, msg) {
    const p = this.asks.answer(ws, a, msg.from, msg.ok);
    if (!p) return;
    this.asks.drop(a.id);
    this.begin(dice(2) ? [p.a.id, a.id] : [a.id, p.a.id]);
  }

  // {t:'omkp', k:'put', at, n} 두기(n 은 지금까지 둔 수) | 'quit' 기권 | 'more' 한 판 더 | 'bye' 그만
  //   | 'see', id 그 사원의 판 구경하기 | 'unsee' 그만 보기
  omkp(ws, a, msg) {
    const g = this.games.get(a.id);
    if (msg.k === 'put') this.put(g, a, msg);
    else if (msg.k === 'quit') {
      if (g && !g.over) this.end(g, g.ids[1 - g.ids.indexOf(a.id)], 'quit');
    } else if (msg.k === 'more') this.more(ws, a, g);
    else if (msg.k === 'bye') this.bye(a.id);
    else if (msg.k === 'see') this.see(ws, a, msg.id);
    else if (msg.k === 'unsee') this.unsee(a.id);
  }

  begin(ids) {
    for (const id of ids) {
      this.bye(id);
      this.unsee(id);
    }
    const g = {
      n: this.next += 1, ids, b: new Uint8Array(CELLS), c: 0, last: -1, until: 0, left: TURN_MS, turn: 0,
      away: new Map(), slack: new Map(ids.map((id) => [id, AWAY_ALL_MS])), sees: new Set(), fs: new Set(), over: false, more: new Set(),
    };
    for (const id of ids) this.games.set(id, g);
    this.clock(g, TURN_MS);
    for (const id of ids) {
      const p = this.o.online.get(id);
      if (!p) continue;
      this.show(g, p.a.f);
      this.o.send(p.ws, this.full(g));
    }
  }

  // 둘이 있는 층의 사원들은 누가 두고 있는지 안다. 구경하기가 그것으로 뜬다
  show(g, f) {
    if (g.fs.has(f)) return;
    g.fs.add(f);
    this.o.broadcast({ t: 'omk', k: 'on', g: g.n, ids: g.ids }, { floor: f });
  }

  list(f) {
    if (!this.games.size) return [];
    return [...new Set(this.games.values())].filter((g) => !g.over && g.fs.has(f)).map((g) => [g.n, ...g.ids]);
  }

  full(g, see) {
    const [gone] = g.away.keys();
    return {
      t: 'omk', k: 'go', g: g.n, ids: g.ids, b: g.b.join(''), n: g.c, last: g.last, ms: this.leftOf(g), ...(see ? { see: 1 } : {}),
      ...(gone ? { away: gone } : {}),
    };
  }

  // 차례인 사람의 시계. 끊겨 있는 동안에는 멈춘다
  clock(g, ms) {
    clearTimeout(g.turn);
    g.left = ms;
    const id = g.ids[g.c % 2];
    g.until = g.away.has(id) ? 0 : Date.now() + ms;
    if (g.until) g.turn = setTimeout(() => this.end(g, g.ids[(g.c + 1) % 2], 'time'), ms + GRACE_MS);
  }

  leftOf(g) {
    return g.until ? Math.max(0, g.until - Date.now()) : g.left;
  }

  put(g, a, { at, n }) {
    if (!g || g.over || g.ids[g.c % 2] !== a.id || n !== g.c || !Number.isInteger(at) || at < 0 || at >= CELLS || g.b[at]) return;
    g.b[at] = (g.c % 2) + 1;
    g.c += 1;
    g.last = at;
    const line = five(g.b, at);
    this.clock(g, TURN_MS);
    this.tell(g, { t: 'omk', k: 'put', g: g.n, at, n: g.c, ms: TURN_MS });
    if (line.length) this.end(g, a.id, 'five', line);
    else if (g.c === CELLS) this.end(g, null, 'full');
  }

  end(g, w, why, line) {
    if (g.over) return;
    g.over = true;
    clearTimeout(g.turn);
    for (const v of g.away.values()) clearTimeout(v.timer);
    const text = { t: 'omk', k: 'end', g: g.n, ids: g.ids, w, why, ...(line ? { line } : {}) };
    for (const f of g.fs) this.o.broadcast(text, { floor: f });
    for (const id of g.sees) this.seeing.delete(id);
    g.sees.clear();
    g.turn = setTimeout(() => this.close(g), MORE_MS);
  }

  close(g) {
    clearTimeout(g.turn);
    for (const id of g.ids) if (this.games.get(id) === g) this.games.delete(id);
  }

  // 둘 다 눌러야 색을 바꿔 다시 둔다
  more(ws, a, g) {
    if (!g?.over || g.more.has(a.id)) return;
    const o = g.ids[1 - g.ids.indexOf(a.id)];
    const p = this.o.online.get(o);
    if (!p || this.games.get(o) !== g) return;
    g.more.add(a.id);
    if (g.more.size < 2) this.o.send(p.ws, { t: 'omk', k: 'more', g: g.n });
    else if (this.o.tooMany(`omkn:${[...g.ids].sort().join()}`, NEW_PER_MIN)) {
      g.more.clear();
      for (const q of [ws, p.ws]) this.o.send(q, { t: 'omk', k: 'no', why: 'often', id: o });
    } else {
      this.close(g);
      this.begin([g.ids[1], g.ids[0]]);
    }
  }

  // 끝난 판에서 일어난다. 상대에게는 더 기다리지 말라고 알린다
  bye(id) {
    const g = this.games.get(id);
    if (!g?.over) return;
    this.close(g);
    const p = this.o.online.get(g.ids[1 - g.ids.indexOf(id)]);
    if (p) this.o.send(p.ws, { t: 'omk', k: 'bye', g: g.n });
  }

  see(ws, a, id) {
    if (typeof id !== 'string' || this.live(a.id)) return;
    const g = this.live(id);
    const no = (why) => this.o.send(ws, { t: 'omk', k: 'nosee', why });
    if (!g) return no('late');
    if (this.span(a, g) > SEE_CM * 1.2) return no('far');
    if (g.sees.size >= SEERS && !g.sees.has(a.id)) return no('full');
    this.unsee(a.id);
    g.sees.add(a.id);
    this.seeing.set(a.id, g);
    return this.o.send(ws, this.full(g, true));
  }

  unsee(id, why) {
    const g = this.seeing.get(id);
    if (!g) return;
    this.seeing.delete(id);
    g.sees.delete(id);
    const p = why && this.o.online.get(id);
    if (p) this.o.send(p.ws, { t: 'omk', k: 'nosee', why, g: g.n });
  }

  // 두 사람 가운데 가까운 쪽까지의 거리
  span(a, g) {
    return Math.min(...g.ids.map((id) => {
      const p = this.o.online.get(id);
      return p ? apart(a, p.a) : Infinity;
    }));
  }

  // 두는 두 사람과 구경하는 사원에게. 멀어진 사람은 여기서 뺀다
  tell(g, message) {
    const text = JSON.stringify(message);
    for (const id of g.ids) {
      const p = this.o.online.get(id);
      if (p) this.o.sendText(p.ws, text);
    }
    for (const id of [...g.sees]) {
      const p = this.o.online.get(id);
      if (p && (g.away.size || this.span(p.a, g) <= SEE_CM * 1.5)) this.o.post(p, text);
      else this.unsee(id, 'far');
    }
  }

  // 막 들어온 화면에: 이 층에서 두고 있는 판들과, 두다가 끊긴 판
  state(ws, a) {
    const g = this.live(a.id);
    if (g) {
      this.show(g, a.f);
      const v = g.away.get(a.id);
      if (v) {
        clearTimeout(v.timer);
        g.away.delete(a.id);
        g.slack.set(a.id, g.slack.get(a.id) - (Date.now() - v.at));
        if (g.ids[g.c % 2] === a.id) this.clock(g, Math.max(5000, g.left));
        this.tell(g, { t: 'omk', k: 'back', g: g.n, id: a.id, ms: this.leftOf(g) });
      }
    }
    const l = this.list(a.f);
    return l.length || g ? { l, ...(g ? { my: this.full(g) } : {}) } : undefined;
  }

  left(a) {
    this.asks.left(a);
    this.unsee(a.id);
    this.bye(a.id);
    const g = this.live(a.id);
    if (!g || g.away.has(a.id)) return;
    const ms = Math.min(AWAY_MS, g.slack.get(a.id));
    const lose = () => this.end(g, g.ids[1 - g.ids.indexOf(a.id)], 'gone');
    if (ms <= 0) {
      lose();
      return;
    }
    const left = this.leftOf(g);
    g.away.set(a.id, { at: Date.now(), timer: setTimeout(lose, ms) });
    if (g.ids[g.c % 2] === a.id) this.clock(g, left);
    this.tell(g, { t: 'omk', k: 'away', g: g.n, id: a.id, ms });
  }

  moved(ws, a) {
    this.unsee(a.id, 'far');
    const g = this.live(a.id);
    if (g) this.show(g, a.f);
    const l = this.list(a.f);
    if (l.length) this.o.send(ws, { t: 'omk', k: 'list', l });
  }
}

// at 에 놓인 돌을 지나 다섯 개 이상 이어진 줄의 칸들
export function five(b, at) {
  const x0 = at % SIZE;
  const y0 = (at - x0) / SIZE;
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const line = [at];
    for (const s of [1, -1]) {
      for (let x = x0 + dx * s, y = y0 + dy * s; x >= 0 && y >= 0 && x < SIZE && y < SIZE && b[y * SIZE + x] === b[at]; x += dx * s, y += dy * s) line.push(y * SIZE + x);
    }
    if (line.length >= 5) return line;
  }
  return [];
}
