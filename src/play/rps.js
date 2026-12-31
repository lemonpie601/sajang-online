// 가위바위보. 안 내면 진다. 비기면 다섯 번까지 다시 낸다. 둘이 다 낼 때까지 아무에게도 알리지 않는다.
import { Invites } from './tools.js';

const PICK_MS = 7000;
const AGAIN_MS = 2200; // 비긴 손을 보여 주는 시간
const ROUNDS = 5;

export class Rps {
  static rates = { rps: [4, 5000], rpsa: [6, 5000], rpsp: [6, 3000] };

  constructor(play) {
    this.o = play.o;
    this.games = new Map(); // {사원: 판}. 둘이 같은 판을 가리킨다
    this.asks = new Invites(this.o, 'rps', { busy: (id) => this.games.has(id) });
  }

  // {t:'rps', to} 한 판 하자
  rps(ws, a, msg) {
    this.asks.ask(ws, a, msg.to);
  }

  // {t:'rpsa', from, ok} 그 대답
  rpsa(ws, a, msg) {
    const p = this.asks.answer(ws, a, msg.from, msg.ok);
    if (!p) return;
    this.asks.drop(a.id);
    const g = { ids: [p.a.id, a.id], h: [null, null], n: 0, f: a.f, timer: 0 };
    for (const id of g.ids) this.games.set(id, g);
    this.round(g);
  }

  round(g) {
    g.n += 1;
    g.h = [null, null];
    g.open = true;
    g.timer = setTimeout(() => this.show(g), PICK_MS + 700); // 늦게 닿는 손을 조금 봐준다
    this.tell(g, (i) => ({ t: 'rps', k: 'go', with: g.ids[1 - i], n: g.n, ms: PICK_MS }));
  }

  // {t:'rpsp', h, n} h 0 가위, 1 바위, 2 보. n 은 몇 번째 손인지
  rpsp(ws, a, msg) {
    const g = this.games.get(a.id);
    if (!g?.open || msg.n !== g.n || ![0, 1, 2].includes(msg.h)) return;
    const i = g.ids.indexOf(a.id);
    if (g.h[i] !== null) return;
    g.h[i] = msg.h;
    if (g.h[1 - i] !== null) this.show(g);
  }

  show(g) {
    clearTimeout(g.timer);
    g.open = false;
    const [x, y] = g.h;
    let w = null; // 이긴 자리
    if (x !== null && y !== null) w = x === y ? null : (x - y + 3) % 3 === 1 ? 0 : 1;
    else if (x !== null || y !== null) w = x !== null ? 0 : 1;
    const again = w === null && x !== null && g.n < ROUNDS;
    this.o.broadcast({ t: 'rps', k: 'end', ids: g.ids, h: g.h, w: w === null ? null : g.ids[w], again: again ? 1 : 0 }, { floor: g.f });
    if (again) g.timer = setTimeout(() => this.round(g), AGAIN_MS);
    else this.close(g);
  }

  close(g) {
    clearTimeout(g.timer);
    for (const id of g.ids) if (this.games.get(id) === g) this.games.delete(id);
  }

  tell(g, make) {
    g.ids.forEach((id, i) => {
      const p = this.o.online.get(id);
      if (p) this.o.send(p.ws, make(i));
    });
  }

  left(a) {
    this.asks.left(a);
    const g = this.games.get(a.id);
    if (!g) return;
    this.close(g);
    this.tell(g, (i) => ({ t: 'rps', k: 'off', id: a.id, me: g.ids[i] === a.id ? 1 : 0 }));
  }

  moved(ws, a) {
    if (this.games.get(a.id)?.f !== a.f) this.left(a);
  }
}
