// 엘리베이터 두 대. 규칙과 시간은 public/js/liftcore.js 가 정하고, 여기서는 누가 탔는지와 누가 무엇을 눌렀는지만 다룬다.
// 타이머가 없다. 무엇이 바뀔 때마다 그때까지의 일을 셈하고, 바뀐 상태를 모두에게 한 번 보낸다. 탄 사람은 접속 상태의 lc(호기)에 적는다.
import { Bank, CAP, MOVE, ORDER, doorOf } from '../public/js/liftcore.js';
import { canEnter } from '../public/js/shared.js';

export const LIFT_RATES = { lift: [10, 1000] };
const LATE = 1500; // 막 떠난 칸이라도 이만큼은 탄 것으로 봐준다(소식이 오는 데 걸린 시간)
const KEEPERS = 6; // 잠들었다 깨도 남게, 상태를 적어 두는 접속 수
const sameSnap = (a, b) => a[0].every((v, i) => v === b[0][i]) && a[1].every((v, i) => v === b[1][i]);

export class Lifts {
  constructor(office) {
    this.o = office;
    this.bank = new Bank();
    this.v = 0; // 바뀐 횟수
    this.kept = 0; // 접속 상태에 적어 둔 횟수
  }

  // 잠에서 깼을 때: 접속들에 적어 둔 것 가운데 가장 새 상태로 잇는다
  wake() {
    let best = null;
    for (const { a } of this.o.online.values()) if (a.L && (!best || a.L[0] > best[0])) best = a.L;
    if (best) {
      this.v = this.kept = best[0];
      this.bank.load(best[1]);
    }
    this.recount(Date.now());
  }

  // 5초마다 하는 정리에서 부른다
  keep() {
    if (this.kept === this.v) return;
    this.kept = this.v;
    const L = [this.v, this.bank.snap()];
    let n = 0;
    for (const { ws, a } of this.o.online.values()) {
      if (ws.readyState !== 1) continue;
      if (a.lc == null && n >= KEEPERS) continue;
      n += 1;
      a.L = L;
      this.o.save(ws, a);
    }
  }

  riders(c) {
    return this.o.byLift[c];
  }

  recount(now) {
    for (const i of [0, 1]) this.bank.count(i, this.o.byLift[i].size, now);
  }

  state() {
    const now = Date.now();
    return { n: now, l: this.bank.sync(now).snap() };
  }

  // 무엇을 하고, 바뀌었으면 모두에게 알린다
  change(fn) {
    const now = Date.now();
    const was = this.bank.sync(now).snap();
    fn(now);
    const l = this.bank.snap();
    if (sameSnap(l, was)) return false;
    this.v += 1;
    this.o.tidyLater();
    this.o.broadcast({ t: 'lifts', n: now, l });
    return true;
  }

  // 그 층에 문이 열려 있나. 닫혀 있으면 안팎이 서로 닿지 않는다
  openAt(i, f) {
    const now = Date.now();
    const c = this.bank.sync(now).cars[i];
    return c.p !== MOVE && ORDER[c.f] === f && doorOf(c, now) > 0.2;
  }

  // 두 사람이 엘리베이터 벽을 사이에 두고 있지 않나
  together(a, b) {
    if ((a.lc ?? null) === (b.lc ?? null)) return true;
    return [a, b].every((p) => p.lc == null || this.openAt(p.lc, p.f));
  }

  leave(ws, a, tell = true) {
    if (a.lc == null) return;
    this.o.setLift(a.id, null);
    this.o.save(ws, a);
    if (tell) this.o.tellRide(ws, a);
    this.change((now) => this.recount(now));
  }

  // 접속이 끝났다
  gone(a) {
    if (a.lc == null) return;
    this.o.setLift(a.id, null);
    this.change((now) => this.recount(now));
  }
}

export const LIFT_HANDLERS = {
  // {t:'lift', k, c, f} k: call 지금 층으로 부르기 | in 탔다(back 다시 이어짐) | out 내렸다 | go f 층 누르기 | open | close | hold 문에 끼었다
  lift(ws, a, msg) {
    const { lifts } = this;
    const { k, c } = msg;
    if (k === 'call') {
      const at = ORDER.indexOf(a.f);
      lifts.change((now) => lifts.bank.call(at, now));
      return;
    }
    if (c !== 0 && c !== 1) return;
    if (k === 'in') {
      if (a.lc === c) return;
      const now = Date.now();
      const car = lifts.bank.sync(now).cars[c];
      const here = ORDER[car.f] === a.f && (car.p !== MOVE || now - car.at < LATE);
      const why = a.rank !== 'staff' ? 'rank' : lifts.riders(c).size >= CAP ? 'full' : here || msg.back === 1 ? null : 'away';
      if (why) {
        this.send(ws, { t: 'lift', k: 'no', c, why });
        return;
      }
      this.setLift(a.id, c);
      this.boards.leave(ws, a);
      this.save(ws, a);
      this.tellRide(ws, a);
      lifts.change((at) => lifts.recount(at));
      return;
    }
    if (k === 'hold') {
      if (ORDER[lifts.bank.cars[c].f] === a.f) lifts.change((now) => lifts.bank.block(c, now));
      return;
    }
    if (a.lc !== c) return; // 여기부터는 탄 사람만
    if (k === 'out') lifts.leave(ws, a);
    else if (k === 'open' || k === 'close') lifts.change((now) => lifts.bank[k](c, now));
    else if (k === 'go' && canEnter(a.rank, msg.f)) {
      lifts.change((now) => lifts.bank.go(c, ORDER.indexOf(msg.f), now));
      const text = JSON.stringify({ t: 'lift', k: 'go', id: a.id, c, f: msg.f });
      let queued = false;
      for (const p of lifts.riders(c)) {
        if (p.ws !== ws && p.ws.readyState === 1 && this.post(p, text, false)) queued = true;
      }
      if (queued) this.tickLater();
    }
  },
};
