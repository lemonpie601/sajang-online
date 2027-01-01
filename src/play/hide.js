// 물건 숨바꼭질. 한 번에 한 판, 한 층에서 한다. 모으기(open) → 숨기(hide) → 찾기(seek).
// 숨는 사원은 그 층에 있을 법한 물건으로 변하고, 술래는 수상한 물건을 찌른다. 진짜 물건을 찌르면 목숨이 깎인다.
// 술래를 뽑는 것, 물건을 나눠 주는 것, 맞았는지, 목숨은 모두 서버가 정한다.
//
// 들키지 않게: 변한 사원은 서버에서 VEIL 이라는 없는 층에 가 있다. 그래서 움직임, 자세, 말이 술래에게 가지 않는다.
// 대신 번호만 있는 물건 [번호, 종류, x, y, z, 방향] 으로 알린다. 숨는 동안에는 그것도 숨는 쪽에만 가고, 찾기가 시작될 때 번호를 새로 섞는다.
// 서버가 놓아 둔 가짜가 아닌 물건(stands.js)도 똑같은 모양으로 섞여 있어서, 오가는 글만 봐서는 누가 사원인지 알 수 없다.
import { canEnter } from '../../public/js/shared.js';
import { ARENAS, FORMS, sizeOf } from '../../public/js/play/forms.js';
import { groundOf } from '../../public/js/play/ground.js';
import { STANDS } from './stands.js';
import { dice, shuffle } from './tools.js';

export const VEIL = 'HIDE';
const TIMES = {
  open: 40_000, hide: 40_000, seek: 180_000,
  free: 30_000, // 이만큼 남으면 술래의 목숨이 더는 줄지 않는다
  beat: 20_000, // 찾는 동안 남은 시간을 다시 알리는 간격
  rustle: 45_000, // 숨은 물건이 부스럭거리는 간격
  taunt: 8_000, // 한 사원이 다시 도발하기까지
  back: 20_000, // 끊긴 사원을 기다리는 시간
  rest: 15_000, // 판과 판 사이
  call: 120_000, // 한 사람이 다시 부르기까지
};
const LUMP_MS = 1000; // 인원이 바뀐 것은 이만큼 모아서 한 번에 알린다
const STEP_MS = 120; // 물건이 움직인 것을 모아 보내는 간격
const MAX = 40;
const PER = 6; // 이만큼마다 술래 한 명
const LIVES = 5;
const DEAL = 4; // 한 번에 고를 수 있는 물건 수
const SWAPS = 1; // 찾는 동안 다른 물건으로 바꿀 수 있는 횟수
const REACH = 230; // 물건 겉면까지 찌를 수 있는 거리(cm)
const POKE_MS = 500;
const HIGH = 260;

export class Hide {
  static rates = { hide: [12, 5000], hidec: [9, 4000], hidef: [8, 5000], hidel: [8, 4000] };

  constructor(play) {
    this.o = play.o;
    const fast = Number(this.o.env?.HIDE_FAST) || 1; // 시험할 때만 넣는다
    this.T = Object.fromEntries(Object.entries(TIMES).map(([k, ms]) => [k, ms / fast]));
    this.g = null;
    this.rest = 0;
    this.last = new Set(); // 지난 판의 술래. 되도록 다른 사원을 뽑는다
  }

  // {t:'hide', k:'open', f:'2F'} 부르기(이미 모으는 중이면 끼기) | k:'in' 끼기 | k:'go' 바로 시작 | k:'off' 빠지기 | k:'taunt' 숨은 채로 소리 내기
  hide(ws, a, msg) {
    if (msg.k === 'open' && (!this.g || this.g.ph === 'seek')) this.open(ws, a, msg.f);
    else if (msg.k === 'open' || msg.k === 'in') this.join(ws, a);
    else if (msg.k === 'go') this.go(ws, a);
    else if (msg.k === 'taunt') this.taunt(a);
    else if (msg.k === 'off' && this.g?.who.has(a.id)) {
      if (this.g.ph !== 'open') this.g.quit.add(a.id);
      this.drop(a.id);
    }
  }

  // 술래를 놀리는 소리. 어디서 났는지 그 층의 모두에게 들린다
  taunt(a) {
    const { g } = this;
    const t = g?.ph === 'seek' && g.things.get(g.hid.get(a.id)?.n);
    const now = Date.now();
    if (!t || now - (g.taunt.get(a.id) || 0) < this.T.taunt) return;
    g.taunt.set(a.id, now);
    this.o.broadcast({ t: 'hidep', f: g.f, tau: [t.x, t.y, t.z, dice(4)] }, { floor: g.f, cams: true });
  }

  // {t:'hidef', i:0~3} 나눠 받은 물건 가운데 하나로 변하기 | k:'deal' 다른 물건을 새로 받기 | k:'copy', o:종류 옆에 있는 물건과 똑같이 변하기
  // 찾는 동안에는 새로 받기와 따라 하기를 더해서 한 번만 할 수 있다
  hidef(ws, a, msg) {
    const { g } = this;
    const h = g?.hid.get(a.id);
    if (!h) return;
    if (msg.k === 'deal') {
      if (g.ph !== 'seek' || h.pick || h.swap < 1) return;
      h.swap -= 1;
      h.pick = true;
      h.deal = this.draw4(h.form);
      this.you(a.id);
      return;
    }
    if (msg.k === 'copy') {
      if (!Number.isInteger(msg.o) || !FORMS[g.f][msg.o] || msg.o === h.form) return;
      if (g.ph === 'seek' && !h.pick) {
        if (h.swap < 1) return;
        h.swap -= 1;
      }
      this.turn(a, h, msg.o);
      return;
    }
    if (!h.pick || !Object.hasOwn(h.deal, msg.i) || !Number.isInteger(msg.i)) return;
    this.turn(a, h, h.deal[msg.i]);
  }

  turn(a, h, form) {
    const { g } = this;
    if (g.ph === 'seek') h.pick = false;
    const old = h.n;
    g.things.delete(old);
    h.form = form;
    h.lock = false;
    h.n = this.number();
    const t = { n: h.n, form: h.form, x: a.x, y: a.y, z: a.z, h: a.h, id: a.id };
    g.things.set(h.n, t);
    this.show({ x: [old], l: [line(t)] });
    this.names();
    this.you(a.id);
  }

  // {t:'hidel', on:1, x, y, z, h} 그 자리에 고정하기 | on:0 풀기
  hidel(ws, a, msg) {
    const { g } = this;
    const h = g?.hid.get(a.id);
    if (!h) return;
    if (msg.on !== 1) h.lock = false;
    else {
      const G = groundOf(g.f);
      if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y) || !G.ok(msg.x, msg.y)) return this.no(ws, 'wall');
      if (G.door(msg.x, msg.y)) return this.no(ws, 'door');
      this.put(a, msg);
      h.lock = true;
    }
    this.you(a.id);
    return undefined;
  }

  // {t:'hidec', n} 번호가 있는 물건 찌르기 | o:1 원래 있던 물건 찌르기
  hidec(ws, a, msg) {
    const { g } = this;
    const now = Date.now();
    if (g?.ph !== 'seek' || !g.it.has(a.id) || a.f !== g.f || now - (g.poke.get(a.id) || 0) < POKE_MS) return;
    const t = Number.isInteger(msg.n) ? g.things.get(msg.n) : null;
    if (!t && msg.o !== 1) return;
    if (t && Math.hypot(a.x - t.x, a.y - t.y) - sizeOf(g.f, t.form) > REACH) {
      this.no(ws, 'far');
      return;
    }
    g.poke.set(a.id, now);
    this.o.broadcast({ t: 'hidep', f: g.f, jab: a.id }, { floor: g.f, except: ws, cams: true });
    if (t?.id) this.catch(a, t);
    else this.miss(ws, a);
  }

  catch(a, t) {
    const { g } = this;
    const hp = Math.min(LIVES, g.it.get(a.id) + 1);
    g.it.set(a.id, hp);
    g.got.set(a.id, (g.got.get(a.id) || 0) + 1);
    g.hid.delete(t.id);
    g.out.add(t.id);
    g.things.delete(t.n);
    this.show({ x: [t.n], pop: 1 });
    this.tell({ k: 'got', id: t.id, by: a.id, o: t.form, hp, ms: this.ms() });
    if (g.hid.size) this.names();
    else this.end('all');
  }

  miss(ws, a) {
    const { g } = this;
    const free = this.ms() <= this.T.free;
    const hp = g.it.get(a.id) - (free ? 0 : 1);
    g.it.set(a.id, hp);
    this.tell({ k: 'miss', id: a.id, hp, ...(free ? { free: 1 } : {}) });
    if (hp > 0) return;
    g.it.delete(a.id);
    g.out.add(a.id);
    this.veil(a.id);
    this.names();
    if (!g.it.size) this.end('dead');
  }

  // ---------- 모으기 ----------

  open(ws, a, f) {
    const wait = this.rest - Date.now();
    const at = ARENAS.includes(f) ? f : ARENAS.includes(a.f) ? a.f : '1F';
    const why = this.g ? 'late' : !canEnter(a.rank, at) ? 'floor' : wait > 0 ? 'rest' : this.o.tooMany(`hide:${a.id}`, 1, this.T.call) ? 'often' : null;
    if (why) {
      this.no(ws, why, wait > 0 ? { ms: wait } : {});
      return;
    }
    this.g = {
      id: Date.now(), ph: '', f: at, until: 0, timer: 0, beat: 0, rustle: 0, lump: 0, flush: 0,
      host: a.id,
      who: new Set([a.id]), // 낀 사원 모두. 아래 셋 가운데 하나에 들어 있다
      it: new Map(), // {술래: 남은 목숨}
      hid: new Map(), // {숨은 사원: {n 물건 번호, form 종류, deal 고를 수 있는 것, pick 지금 고를 수 있나, swap 바꿀 수 있는 횟수, lock}}
      out: new Set(), // 잡혔거나 목숨을 다 쓴 사원. 숨은 쪽에서 구경한다
      got: new Map(), // {술래: 잡은 수}
      things: new Map(), // {번호: {n, form, x, y, z, h, id: 변한 사원, 없으면 서버가 놓은 것}}
      moved: new Set(), // 알릴 것이 남은 번호
      poke: new Map(), // {술래: 마지막으로 찌른 때}
      taunt: new Map(), // {숨은 사원: 마지막으로 도발한 때}
      gone: new Map(), // {끊긴 사원: 기다리는 타이머}
      quit: new Set(), // 시작한 뒤에 스스로 빠진 사원. 이 판에는 다시 끼지 못한다
    };
    this.phase('open', () => this.start());
    this.tell(this.mine(), this.other());
  }

  join(ws, a) {
    const { g } = this;
    if (!g || g.ph === 'seek' || g.quit.has(a.id)) this.no(ws, 'late');
    else if (!canEnter(a.rank, g.f)) this.no(ws, 'floor');
    else if (!g.who.has(a.id) && g.who.size >= MAX) this.no(ws, 'full');
    else {
      if (!g.who.has(a.id)) {
        g.who.add(a.id);
        if (g.ph === 'hide') {
          this.disguise(a.id);
          this.things(a.id);
        }
        this.later();
      }
      this.o.send(ws, { t: 'hide', ...this.mine() });
      this.you(a.id);
    }
  }

  go(ws, a) {
    const { g } = this;
    if (g?.ph !== 'open' || g.host !== a.id) return;
    if (this.here().length < 2) this.no(ws, 'few');
    else this.start();
  }

  // ---------- 진행 ----------

  phase(ph, next) {
    const { g } = this;
    clearTimeout(g.timer);
    clearTimeout(g.lump);
    g.lump = 0;
    g.ph = ph;
    g.until = Date.now() + this.T[ph];
    g.timer = setTimeout(next, this.T[ph]);
  }

  start() {
    const { g } = this;
    if (this.here().length < 2) {
      this.end('few');
      return;
    }
    this.phase('hide', () => this.seek());
    this.pick(Math.max(1, Math.floor(g.who.size / PER)));
    this.furnish();
    for (const id of g.who) if (!g.it.has(id)) this.disguise(id, false);
    this.tell(this.mine(), this.other());
    for (const id of g.hid.keys()) this.you(id);
    this.show({ all: 1, l: this.lines(false) }, this.lines(true));
    this.names();
  }

  seek() {
    const { g } = this;
    this.phase('seek', () => this.end('time'));
    // 숨는 동안 오간 번호와 이어지지 않게 모두 새 번호로 바꾼다
    const list = shuffle([...g.things.values()]);
    g.things.clear();
    for (const t of list) {
      t.n = this.number();
      g.things.set(t.n, t);
      const h = t.id && g.hid.get(t.id);
      if (h) Object.assign(h, { n: t.n, pick: false });
    }
    g.moved.clear();
    g.beat = setInterval(() => {
      if (this.ms() > 0) this.tell({ k: 'at', ms: this.ms() });
    }, this.T.beat);
    g.rustle = setInterval(() => this.rustle(), this.T.rustle);
    this.tell(this.mine());
    this.show({ all: 1, l: this.lines(true) });
    this.names();
    for (const id of g.hid.keys()) this.you(id);
  }

  // 숨은 물건 둘레에서 부스럭 소리가 난다. 자리는 조금 어긋나게 준다
  rustle() {
    const { g } = this;
    const l = [];
    for (const [, h] of g.hid) {
      const t = g.things.get(h.n);
      if (t) l.push([t.x + dice(360) - 180, t.y + dice(360) - 180]);
    }
    if (l.length) this.o.broadcast({ t: 'hidep', f: g.f, rus: shuffle(l) }, { floor: g.f, cams: true });
  }

  // 술래 n 명. 지난 판에 술래였던 사원은 되도록 쉰다
  pick(n) {
    const { g } = this;
    const on = this.here().filter((a) => !g.it.has(a.id) && !g.out.has(a.id));
    const fresh = on.filter((a) => !this.last.has(a.id));
    const list = [...shuffle(fresh), ...shuffle(on.filter((a) => this.last.has(a.id)))].slice(0, n);
    for (const a of list) {
      const h = g.hid.get(a.id);
      if (h) {
        g.hid.delete(a.id);
        g.things.delete(h.n);
        this.show({ x: [h.n] });
      }
      g.it.set(a.id, LIVES);
      g.got.set(a.id, 0);
      this.unveil(a.id);
      const p = this.o.online.get(a.id);
      if (p?.a.v) { // 보고 있던 CCTV 는 꺼지고, 술래인 동안 다시 켤 수 없다(office.js 의 cam)
        this.o.setCam(a.id, null);
        this.o.save(p.ws, p.a);
      }
    }
    this.last = new Set(g.it.keys());
  }

  // 숨는 사원 한 명: 물건을 나눠 주고 첫 번째 것으로 바꿔 둔다
  disguise(id, tell = true) {
    const { g } = this;
    const a = this.o.online.get(id)?.a;
    const deal = this.draw4();
    const h = { n: this.number(), form: deal[0], deal, pick: true, swap: SWAPS, lock: false };
    const t = { n: h.n, form: h.form, x: a?.x ?? 4000, y: a?.y ?? 4000, z: 0, h: a?.h ?? 0, id };
    g.hid.set(id, h);
    g.things.set(h.n, t);
    this.veil(id);
    if (!tell) return;
    this.show({ l: [line(t)] });
    this.names();
  }

  // 서로 다른 물건 넷
  draw4(not = -1) {
    const all = FORMS[this.g.f];
    const out = [];
    for (const i of shuffle(all.keys())) {
      if (i === not || out.some((k) => all[k][1] === all[i][1])) continue;
      out.push(i);
      if (out.length === DEAL) break;
    }
    return out;
  }

  // 도면에 없던 물건을 여기저기 놓는다
  furnish() {
    const { g } = this;
    const all = FORMS[g.f];
    const many = 6 + Math.ceil((g.who.size - g.it.size) / 2);
    for (const [x, y, deg, half] of shuffle(STANDS[g.f]).slice(0, many)) {
      const fit = [...all.keys()].filter((i) => all[i][3] * 50 <= half);
      const form = fit[dice(fit.length)];
      const off = all[form][4] * 50 + 4;
      const r = deg * Math.PI / 180;
      const n = this.number();
      g.things.set(n, { n, form, x: Math.round(x + Math.sin(r) * off), y: Math.round(y + Math.cos(r) * off), z: 0, h: deg, id: null });
    }
  }

  number() {
    for (;;) {
      const n = 1000 + dice(9000);
      if (!this.g.things.has(n)) return n;
    }
  }

  // ---------- 움직임 ----------

  // 변한 사원이나 구경하는 사원이 움직였다(office.js 의 move). 고정했거나 갈 수 없는 자리면 그대로 둔다
  step(a, to) {
    const h = this.g?.hid.get(a.id);
    if (h?.lock) return;
    this.put(a, to);
  }

  put(a, to) {
    const { g } = this;
    if (!g || !groundOf(g.f).ok(to.x, to.y)) return;
    a.x = Math.round(to.x);
    a.y = Math.round(to.y);
    a.z = Math.max(0, Math.min(HIGH, Math.round(to.z) || 0));
    if (Number.isFinite(to.h)) a.h = ((Math.round(to.h) % 360) + 360) % 360;
    const h = g.hid.get(a.id);
    const t = h && g.things.get(h.n);
    if (!t) return;
    Object.assign(t, { x: a.x, y: a.y, z: a.z, h: a.h });
    g.moved.add(t.n);
    g.flush ||= setTimeout(() => {
      g.flush = 0;
      const m = [...g.moved].map((n) => g.things.get(n)).filter(Boolean).map((q) => [q.n, q.x, q.y, q.z, q.h]);
      g.moved.clear();
      if (m.length && this.g === g) this.show({ m });
    }, STEP_MS);
  }

  // 변한 사원의 화면이 그 층을 열었다(office.js 의 floor). 다른 층으로 갔으면 판에서 빠지고 false
  enter(ws, a, msg) {
    const { g } = this;
    if (!g || msg.f !== g.f) {
      if (g) {
        g.quit.add(a.id);
        this.no(ws, 'away');
        this.drop(a.id);
      } else this.unveil(a.id);
      return false;
    }
    this.put(a, { x: Number(msg.x), y: Number(msg.y), z: Number(msg.z) || 0, h: Number(msg.h) });
    this.o.save(ws, a);
    return true;
  }

  moved(ws, a) {
    const { g } = this;
    if (!g || g.ph === 'open') return;
    if (g.who.has(a.id) && a.f !== g.f && a.f !== VEIL) {
      g.quit.add(a.id);
      this.no(ws, 'away');
      this.drop(a.id);
    } else if (a.f === g.f) this.things(a.id);
  }

  // ---------- 사라지고 나타나기 ----------

  veil(id) {
    const { g } = this;
    const p = this.o.online.get(id);
    if (!p || p.a.f === VEIL) return;
    const { a, ws } = p;
    this.o.boards.leave(ws, a, ws);
    if (a.lc != null) this.o.lifts.leave(ws, a, false);
    this.o.dropMove(a);
    Object.assign(a, { p: null, s: null, r: null, o: null, hf: g.f });
    this.o.setFloor(p, VEIL);
    this.o.setCam(id, g.f); // 그 층의 움직임은 CCTV 로 보는 것과 같은 길로 받는다
    this.o.save(ws, a);
    this.o.broadcast({ t: 'floor', id, ...NOWHERE }, { except: ws });
  }

  unveil(id) {
    const p = this.o.online.get(id);
    if (p?.a.f !== VEIL) return;
    const { a, ws } = p;
    this.o.setFloor(p, a.hf || '1F');
    this.o.setCam(id, null);
    delete a.hf;
    this.o.save(ws, a);
    this.o.broadcast({ t: 'floor', id, f: a.f, x: a.x, y: a.y, z: a.z, h: a.h, a: null }, { except: ws });
  }

  // 다시 접속한 사원(office.js 의 hello). 접속자에 넣기 전에 부른다
  again(a) {
    const { g } = this;
    if (!g || g.ph === 'open' || !(g.hid.has(a.id) || g.out.has(a.id))) return;
    a.hf = g.f;
    a.f = VEIL;
    a.v = g.f;
    const t = g.things.get(g.hid.get(a.id)?.n);
    if (t) Object.assign(a, { x: t.x, y: t.y, z: t.z, h: t.h });
  }

  // 남에게 보일 자리. 변한 사원이 어디 있는지는 접속 인사에도 적지 않는다
  seen(a) {
    return a.f === VEIL ? { ...a, ...NOWHERE } : a;
  }

  seeks(id) {
    return !!this.g?.it.has(id);
  }

  // ---------- 빠지기와 끝 ----------

  drop(id) {
    const { g } = this;
    clearTimeout(g.gone.get(id));
    const h = g.hid.get(id);
    for (const set of [g.gone, g.who, g.it, g.hid, g.out, g.got]) set.delete(id);
    if (h) {
      g.things.delete(h.n);
      this.show({ x: [h.n] });
    }
    this.unveil(id);
    this.check();
  }

  // 누가 빠진 뒤: 이어 갈 수 있는지 보고, 술래가 없으면 새로 뽑는다
  check() {
    const { g } = this;
    if (g.ph === 'open') {
      if (!g.who.size) {
        this.end('few');
        return;
      }
      if (!g.who.has(g.host)) [g.host] = g.who;
    } else {
      const none = !g.it.size;
      if (none && g.hid.size > 1) this.pick(1);
      if (!g.it.size || !g.hid.size) {
        this.end('few');
        return;
      }
      if (none) {
        this.tell(this.mine());
        return;
      }
    }
    this.later();
  }

  // why: all 모두 찾음, time 시간이 다 됨, dead 술래가 목숨을 다 씀, few 사람이 모자람
  end(why) {
    const { g } = this;
    for (const t of [g.timer, g.lump, g.flush]) clearTimeout(t);
    for (const t of [g.beat, g.rustle]) clearInterval(t);
    for (const timer of g.gone.values()) clearTimeout(timer);
    this.rest = Date.now() + this.T.rest;
    this.tell({
      k: 'end', why, ph: g.ph, rest: this.T.rest,
      win: why === 'time' || why === 'dead' ? [...g.hid].map(([id, h]) => [id, h.form]) : [],
      got: [...g.got].sort((a, b) => b[1] - a[1]),
    }, { k: 'end' });
    for (const id of g.who) this.unveil(id);
    this.g = null;
  }

  // ---------- 알리기 ----------

  ms() {
    return Math.max(0, Math.round(this.g.until - Date.now()));
  }

  // 지금 접속해 있는 참가자
  here() {
    return [...this.g.who].map((id) => this.o.online.get(id)?.a).filter(Boolean);
  }

  mine() {
    const { g } = this;
    return { k: 'me', g: g.id, ph: g.ph, f: g.f, ms: this.ms(), host: g.host, who: [...g.who], it: [...g.it], out: [...g.out] };
  }

  // 안 낀 화면은 숨는 시간이 끝나면 then 을 보고 스스로 넘어간다
  other() {
    const { g } = this;
    return { k: 'on', g: g.id, ph: g.ph, f: g.f, ms: this.ms(), n: g.who.size, ...(g.ph === 'hide' ? { then: this.T.seek } : {}) };
  }

  card(id) {
    const h = this.g.hid.get(id);
    return h && { n: h.n, o: h.form, deal: h.pick ? h.deal : [], swap: h.swap, lock: h.lock ? 1 : 0 };
  }

  // 숨은 사원에게만: 나는 몇 번 물건이고 무엇을 고를 수 있나
  you(id) {
    const p = this.o.online.get(id);
    const you = this.card(id);
    if (p && you) this.o.send(p.ws, { t: 'hide', k: 'you', ...you });
  }

  // 물건 목록. 숨는 동안 술래와 구경꾼에게는 서버가 놓은 것만 준다
  lines(all) {
    return [...this.g.things.values()].filter((t) => all || !t.id).map(line);
  }

  things(id) {
    const { g } = this;
    const p = this.o.online.get(id);
    if (!p || g.ph === 'open') return;
    const veiled = p.a.f === VEIL;
    this.o.send(p.ws, { t: 'hidep', f: g.f, all: 1, l: this.lines(veiled || g.ph === 'seek') });
    if (veiled) this.o.send(p.ws, { t: 'hidep', f: g.f, who: this.pairs() });
  }

  // 물건이 나타나고(l) 사라지고(x) 움직인 것(m). 숨는 동안에는 숨는 쪽에만 간다. mine 은 숨는 쪽에 따로 줄 목록
  show(m, mine = null) {
    const { g } = this;
    const out = { t: 'hidep', f: g.f, ...m };
    if (g.ph === 'seek') this.o.broadcast(out, { floor: g.f, cams: true });
    else {
      if (mine) this.o.broadcast(out, { floor: g.f });
      this.o.broadcast(mine ? { ...out, l: mine } : out, { floor: VEIL });
    }
  }

  pairs() {
    return [...this.g.hid].map(([id, h]) => [h.n, id]);
  }

  // 어느 물건이 누구인지는 숨은 쪽과 구경하는 사원만 안다
  names() {
    this.o.broadcast({ t: 'hidep', f: this.g.f, who: this.pairs() }, { floor: VEIL });
  }

  // 낀 사원에게 mine, 나머지 모두에게 other
  tell(mine, other = null) {
    const { g } = this;
    const a = JSON.stringify({ t: 'hide', ...mine });
    const b = other && JSON.stringify({ t: 'hide', ...other });
    let queued = false;
    for (const p of b ? this.o.online.values() : [...g.who].map((id) => this.o.online.get(id))) {
      if (p?.ws.readyState !== 1) continue;
      if (this.o.post(p, g.who.has(p.a.id) ? a : b, false)) queued = true;
    }
    if (queued) this.o.tickLater();
  }

  later() {
    const { g } = this;
    g.lump ||= setTimeout(() => {
      g.lump = 0;
      this.tell(this.mine(), g.ph === 'open' ? this.other() : null);
    }, LUMP_MS);
  }

  no(ws, why, more = {}) {
    this.o.send(ws, { t: 'hide', k: 'no', why, ...more });
  }

  // ---------- 접속 ----------

  state(ws, a) {
    const { g } = this;
    if (!g) return undefined;
    if (!g.who.has(a.id)) return { ...this.other(), ...(a.f === g.f && g.ph !== 'open' ? { l: this.lines(g.ph === 'seek') } : {}) };
    clearTimeout(g.gone.get(a.id));
    g.gone.delete(a.id);
    if (g.ph !== 'open' && !g.it.size) this.check(); // 모두 끊겨 있어서 술래를 못 뽑았다
    if (!this.g) return undefined;
    const veiled = a.f === VEIL;
    return { ...this.mine(), you: this.card(a.id), ...(g.ph === 'open' ? {} : { l: this.lines(veiled || g.ph === 'seek') }), ...(veiled ? { p: this.pairs() } : {}) };
  }

  left(a) {
    const { g } = this;
    if (!g?.who.has(a.id)) return;
    clearTimeout(g.gone.get(a.id));
    g.gone.set(a.id, setTimeout(() => this.drop(a.id), this.T.back));
  }
}

const NOWHERE = { f: VEIL, x: 0, y: 0, z: 0, h: 0, a: null };
const line = (t) => [t.n, t.form, t.x, t.y, t.z, t.h];
