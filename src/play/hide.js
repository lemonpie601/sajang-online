// 숨바꼭질(물건 변신). 사옥 전체에서 한 판만 한다. 모으기(open) → 숨기(hide) → 찾기(seek).
// 숨는 사원은 사옥 물건으로 변신해 숨고, 술래는 의심되는 물건을 확인해 잡는다. 잡힌 사원도 술래가 된다.
import { HIDE_PROPS } from '../../public/js/shared.js';
import { shuffle } from './tools.js';

const PROP_IDS = new Set(HIDE_PROPS.map(([k]) => k));
const pickProp = (avoid = '') => {
  const pool = HIDE_PROPS.map(([k]) => k).filter((k) => k !== avoid);
  return pool[Math.floor(Math.random() * pool.length)] || HIDE_PROPS[0][0];
};

const TIMES = {
  open: 40_000, hide: 40_000, seek: 180_000,
  hint: 60_000, // 이만큼 남으면 술래에게 층마다 숨은 사원 수를 알려 준다
  beat: 20_000, // 찾는 동안 남은 시간을 다시 알리는 간격
  back: 20_000, // 끊긴 사원을 기다리는 시간
  rest: 15_000, // 판과 판 사이
  call: 120_000, // 한 사람이 다시 부르기까지
  morphSeek: 8_000, // 찾는 중에 물건을 다시 바꾸기까지
  miss: 2_000, // 진짜 물건을 잘못 짚었을 때 쉬는 시간
  taunt: 8_000, // 도발 소리 간격
};
const LUMP_MS = 1000; // 인원이 바뀐 것은 이만큼 모아서 한 번에 알린다
const MAX = 40;
const PER = 6; // 이만큼마다 술래 한 명
const REACH = 220;
const CHECK_REACH = 320;
const CHECK_HIT = 165;
const HIGH = 120;

export class Hide {
  static rates = { hide: [14, 5000], hidec: [8, 4000] };

  constructor(play) {
    this.o = play.o;
    const fast = Number(this.o.env?.HIDE_FAST) || 1; // 시험할 때만 넣는다
    this.T = Object.fromEntries(Object.entries(TIMES).map(([k, ms]) => [k, ms / fast]));
    this.g = null;
    this.rest = 0;
  }

  // {t:'hide', k:'open'} 부르기(이미 모으는 중이면 끼기) | k:'in' 끼기 | k:'go' 바로 시작 | k:'off' 빠지기 | k:'morph' 물건 변신 | k:'taunt' 도발 소리
  hide(ws, a, msg) {
    if (msg.k === 'open' && (!this.g || this.g.ph === 'seek')) this.open(ws, a);
    else if (msg.k === 'open' || msg.k === 'in') this.join(ws, a);
    else if (msg.k === 'go') this.go(ws, a);
    else if (msg.k === 'morph') this.morph(ws, a, msg.prop);
    else if (msg.k === 'taunt') this.taunt(ws, a);
    else if (msg.k === 'off' && this.g?.who.has(a.id)) {
      if (this.g.ph !== 'open') this.g.out.add(a.id);
      this.drop(a.id);
    }
  }

  morph(ws, a, want) {
    const { g } = this;
    if (!g || (g.ph !== 'hide' && g.ph !== 'seek') || !g.who.has(a.id) || g.it.has(a.id)) return;
    const now = Date.now(), gap = g.ph === 'seek' ? this.T.morphSeek : 350, left = (g.morphAt.get(a.id) || 0) + gap - now;
    if (left > 0) {
      this.no(ws, 'morph', { ms: left });
      return;
    }
    const cur = g.props.get(a.id) || '';
    const prop = want === 'rand' ? pickProp(cur) : (typeof want === 'string' && PROP_IDS.has(want) ? want : null);
    if (!prop || prop === cur) return;
    g.props.set(a.id, prop);
    g.morphAt.set(a.id, now);
    this.tell({ k: 'morph', id: a.id, prop });
  }

  taunt(ws, a) {
    const { g } = this;
    if (g?.ph !== 'seek' || !g.who.has(a.id) || g.it.has(a.id)) return;
    const now = Date.now(), left = (g.tauntAt.get(a.id) || 0) + this.T.taunt - now;
    if (left > 0) {
      this.no(ws, 'taunt', { ms: left });
      return;
    }
    g.tauntAt.set(a.id, now);
    const s = Math.floor(Math.random() * 4);
    this.tell({ k: 'taunt', id: a.id, f: a.f, x: a.x, y: a.y, z: a.z, s });
  }

  // {t:'hidec', id} 직접 잡기 | {t:'hidec', px, pz} 의심되는 물건 자리 확인 (실패 시 쿨타임)
  hidec(ws, a, msg) {
    const { g } = this;
    if (g?.ph !== 'seek' || !g.it.has(a.id)) return;
    const now = Date.now(), cool = (g.missAt.get(a.id) || 0) + this.T.miss - now;
    if (cool > 0 && msg.id === undefined) {
      this.no(ws, 'cool', { ms: cool });
      return;
    }
    // 1. 특정 대상 지정 (변신 물건 직접 클릭, 엘리베이터 안 등)
    if (msg.id !== undefined) {
      if (!g.who.has(msg.id) || g.it.has(msg.id)) return;
      const b = this.o.online.get(msg.id)?.a;
      if (!b || a.f !== b.f || Math.abs(a.z - b.z) > HIGH || Math.hypot(a.x - b.x, a.y - b.y) > REACH) {
        this.no(ws, 'far');
        return;
      }
      this.catchOne(a, b);
      return;
    }
    // 2. 의심 물건 좌표 확인 (숨바꼭질 온라인 방식)
    const px = Number.isFinite(msg.px) ? msg.px : a.x;
    const pz = Number.isFinite(msg.pz) ? msg.pz : a.y;
    if (Math.hypot(a.x - px, a.y - pz) > CHECK_REACH + 80) {
      this.no(ws, 'far');
      return;
    }
    let best = null, bd = CHECK_HIT;
    for (const id of g.who) {
      if (g.it.has(id)) continue;
      const b = this.o.online.get(id)?.a;
      if (!b || b.f !== a.f || Math.abs(a.z - b.z) > HIGH) continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) > CHECK_REACH) continue;
      const d = Math.hypot(px - b.x, pz - b.y);
      if (d <= bd) { bd = d; best = b; }
    }
    if (best) {
      this.catchOne(a, best);
    } else {
      g.missAt.set(a.id, now);
      this.o.send(ws, { t: 'hide', k: 'miss', ms: this.T.miss, px, pz });
    }
  }

  catchOne(a, b) {
    const { g } = this;
    const prop = g.props.get(b.id) || '';
    g.props.delete(b.id);
    this.mark(b.id);
    g.got.set(a.id, (g.got.get(a.id) || 0) + 1);
    this.tell({ k: 'got', id: b.id, by: a.id, ...(prop ? { prop } : {}), ms: this.ms() }, null, this.hint());
    if (g.it.size === g.who.size) this.end('all');
  }

  // ---------- 모으기 ----------

  open(ws, a) {
    const wait = this.rest - Date.now();
    const why = this.g ? 'late' : wait > 0 ? 'rest' : this.o.tooMany(`hide:${a.id}`, 1, this.T.call) ? 'often' : null;
    if (why) {
      this.no(ws, why, wait > 0 ? { ms: wait } : {});
      return;
    }
    this.g = {
      id: Date.now(), ph: '', until: 0, timer: 0, beat: 0, lump: 0,
      host: a.id,
      who: new Set([a.id]), // 낀 사원 모두
      it: new Set(), // 그중 술래
      got: new Map(), // {술래: 잡은 수}. 처음 술래와 한 명이라도 잡은 사원
      props: new Map(), // {숨은 사원: 변신 물건 키}
      morphAt: new Map(),
      missAt: new Map(),
      tauntAt: new Map(),
      gone: new Map(), // {끊긴 사원: 기다리는 타이머}
      out: new Set(), // 시작한 뒤에 스스로 빠진 사원. 이 판에는 다시 끼지 못한다
    };
    this.phase('open', () => this.start());
    this.tell(this.mine(), this.other());
  }

  join(ws, a) {
    const { g } = this;
    if (!g || g.ph === 'seek' || g.out.has(a.id)) this.no(ws, 'late');
    else if (!g.who.has(a.id) && g.who.size >= MAX) this.no(ws, 'full');
    else {
      if (!g.who.has(a.id)) {
        g.who.add(a.id);
        if (g.ph === 'hide' && !g.it.has(a.id)) g.props.set(a.id, pickProp());
        this.later();
      }
      this.o.send(ws, { t: 'hide', ...this.mine() });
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
    if (this.here().length < 2) {
      this.end('few');
      return;
    }
    this.draw(Math.max(1, Math.floor(this.g.who.size / PER)));
    for (const id of this.g.who) if (!this.g.it.has(id)) this.g.props.set(id, pickProp());
    this.phase('hide', () => this.seek());
    this.tell(this.mine(), this.other());
  }

  seek() {
    this.phase('seek', () => this.end('time'));
    this.g.beat = setInterval(() => {
      if (this.ms() > 0) this.tell({ k: 'at', ms: this.ms() }, null, this.hint());
    }, this.T.beat);
    this.tell(this.mine());
  }

  // 예비사원은 1층만 다닐 수 있어서, 정식 사원이 하나도 없을 때만 술래가 된다
  draw(n) {
    const { g } = this;
    const on = this.here().filter((a) => !g.it.has(a.id));
    const staff = on.filter((a) => a.rank === 'staff');
    for (const a of shuffle(staff.length ? staff : on).slice(0, n)) {
      this.mark(a.id);
      g.got.set(a.id, 0);
    }
  }

  // 술래가 된다. 변신은 풀리고, 보고 있던 CCTV 는 꺼지며 판이 끝날 때까지 다시 켤 수 없다(office.js 의 cam)
  mark(id) {
    this.g.it.add(id);
    this.g.props.delete(id);
    const p = this.o.online.get(id);
    if (!p?.a.v) return;
    this.o.setCam(id, null);
    this.o.save(p.ws, p.a);
  }

  seeks(id) {
    return !!this.g?.it.has(id);
  }

  drop(id) {
    const { g } = this;
    clearTimeout(g.gone.get(id));
    for (const set of [g.gone, g.who, g.it, g.got, g.props, g.morphAt, g.missAt, g.tauntAt]) set.delete(id);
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
      if (none && g.who.size > 1) this.draw(1);
      if (g.who.size < 2 || g.it.size === g.who.size) {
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

  // why: all 모두 잡힘, time 시간이 다 됨, few 사람이 모자람
  end(why) {
    const { g } = this;
    clearTimeout(g.timer);
    clearTimeout(g.lump);
    clearInterval(g.beat);
    for (const timer of g.gone.values()) clearTimeout(timer);
    this.rest = Date.now() + this.T.rest;
    this.tell({
      k: 'end', why, ph: g.ph, rest: this.T.rest,
      win: why === 'time' ? this.here().map((a) => a.id).filter((id) => !g.it.has(id)) : [],
      got: [...g.got].sort((a, b) => b[1] - a[1]),
    }, { k: 'end' });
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
    return { k: 'me', g: g.id, ph: g.ph, ms: this.ms(), host: g.host, who: [...g.who], it: [...g.it], props: Object.fromEntries(g.props) };
  }

  // 안 낀 화면은 숨는 시간이 끝나면 then 을 보고 스스로 넘어간다
  other() {
    const { g } = this;
    return { k: 'on', g: g.id, ph: g.ph, ms: this.ms(), n: g.who.size, ...(g.ph === 'hide' ? { then: this.T.seek } : {}) };
  }

  hint() {
    if (this.ms() > this.T.hint) return null;
    const fl = {};
    for (const a of this.here()) if (!this.g.it.has(a.id)) fl[a.f] = (fl[a.f] || 0) + 1;
    return { fl };
  }

  // 낀 사원에게 mine(술래에게는 only 를 덧붙여서), 나머지 모두에게 other
  tell(mine, other = null, only = null) {
    const { g } = this;
    const text = (m) => m && JSON.stringify({ t: 'hide', ...m });
    const [a, b, c] = [text(mine), text(other), only ? text({ ...mine, ...only }) : null];
    let queued = false;
    if (!b) {
      for (const id of g.who) {
        const p = this.o.online.get(id);
        if (!p || p.ws.readyState !== 1) continue;
        const line = c && g.it.has(id) ? c : a;
        if (line && this.o.post(p, line, false)) queued = true;
      }
    } else {
      for (const p of this.o.online.values()) {
        if (p.ws.readyState !== 1) continue;
        const line = !g.who.has(p.a.id) ? b : c && g.it.has(p.a.id) ? c : a;
        if (line && this.o.post(p, line, false)) queued = true;
      }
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
    if (!g.who.has(a.id)) return this.other();
    clearTimeout(g.gone.get(a.id));
    g.gone.delete(a.id);
    if (g.ph !== 'open' && !g.it.size) this.check(); // 모두 끊겨 있어서 술래를 못 뽑았다
    return this.g ? this.mine() : undefined;
  }

  left(a) {
    const { g } = this;
    if (!g?.who.has(a.id)) return;
    clearTimeout(g.gone.get(a.id));
    g.gone.set(a.id, setTimeout(() => this.drop(a.id), this.T.back));
  }
}
