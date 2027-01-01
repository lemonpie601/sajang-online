// 사다리타기. 연 사람 둘레의 사원들이 끼고, 사다리와 걸리는 자리는 서버가 정한다.
import { clean } from '../text.js';
import { apart, dice, shuffle } from './tools.js';

const OPEN_MS = 20_000;
const NEAR_CM = 900; // 이 안에 있는 사원에게 알린다
const MAX = 8;
const ROWS = 9;
const TITLE = 20;

export class Ladder {
  static rates = { lad: [8, 5000] };

  constructor(play) {
    this.o = play.o;
    this.all = new Map(); // {연 사원: {id, f, x, y, z, m, win, who:[id], timer}}
  }

  // {t:'lad', k:'open', m, w} 열기(m 무엇을 정하나, w 걸리는 사람 수) | k:'in', id 끼기 | k:'go' 바로 시작 | k:'off' 그만두기, 빠지기
  lad(ws, a, msg) {
    if (msg.k === 'open') this.open(ws, a, msg);
    else if (msg.k === 'in') this.join(ws, a, msg.id);
    else if (msg.k === 'go' && this.all.has(a.id)) this.run(this.all.get(a.id));
    else if (msg.k === 'off') this.quit(a);
  }

  mine(id) {
    return [...this.all.values()].find((l) => l.who.includes(id));
  }

  open(ws, a, msg) {
    const m = clean(msg.m, TITLE);
    if (!m || this.mine(a.id)) return;
    if (this.o.tooMany(`lad:${a.id}`, 4)) {
      this.o.send(ws, { t: 'lad', k: 'no', why: 'often' });
      return;
    }
    const w = Number.isInteger(msg.w) ? Math.min(MAX - 1, Math.max(1, msg.w)) : 1;
    const l = { id: a.id, f: a.f, x: a.x, y: a.y, z: a.z, m, w, who: [a.id], timer: setTimeout(() => this.run(l), OPEN_MS) };
    this.all.set(a.id, l);
    this.near(l, { t: 'lad', k: 'open', id: a.id, m, w, ms: OPEN_MS });
  }

  join(ws, a, id) {
    const l = typeof id === 'string' ? this.all.get(id) : null;
    const why = !l ? 'late' : apart(a, l) > NEAR_CM * 1.5 ? 'far' : l.who.length >= MAX ? 'full' : this.mine(a.id) ? 'busy' : null;
    if (why) {
      this.o.send(ws, { t: 'lad', k: 'no', why });
      return;
    }
    l.who.push(a.id);
    this.members(l, { t: 'lad', k: 'who', id: l.id, who: l.who });
  }

  quit(a) {
    const l = this.mine(a.id);
    if (!l) return;
    if (l.id === a.id) this.end(l, 'host');
    else {
      l.who = l.who.filter((id) => id !== a.id);
      this.members(l, { t: 'lad', k: 'who', id: l.id, who: l.who });
    }
  }

  end(l, why) {
    clearTimeout(l.timer);
    this.all.delete(l.id);
    this.near(l, { t: 'lad', k: 'off', id: l.id, why });
  }

  run(l) {
    if (l.who.length < 2) {
      this.end(l, 'few');
      return;
    }
    clearTimeout(l.timer);
    this.all.delete(l.id);
    const who = shuffle(l.who);
    const n = who.length;
    // 한 줄에 옆으로 붙은 가로대가 없게 놓는다. 가로대가 하나도 없는 칸 사이는 마지막에 하나씩 채운다
    const rows = Array.from({ length: ROWS }, () => {
      const row = Array(n - 1).fill(0);
      for (let i = 0; i < n - 1; i += 1) if (!row[i - 1] && dice(5) < 2) row[i] = 1;
      return row;
    });
    for (let i = 0; i < n - 1; i += 1) {
      if (rows.some((r) => r[i])) continue;
      const r = rows.filter((q) => !q[i - 1] && !q[i + 1]);
      if (r.length) r[dice(r.length)][i] = 1;
    }
    const win = shuffle(who.map((_, i) => i)).slice(0, Math.min(l.w, n - 1));
    const hit = who.filter((_, i) => win.includes(rows.reduce((at, r) => at + (r[at] || 0) - (r[at - 1] || 0), i)));
    const names = this.o.profilesOf(who);
    this.near(l, { t: 'lad', k: 'run', id: l.id, m: l.m, who: who.map((id) => [id, names.get(id)?.name || '']), rows, win, hit }, who);
  }

  // 둘레의 사원과 낀 사원에게
  near(l, message, who = l.who) {
    const text = JSON.stringify(message);
    const sent = new Set();
    let queued = false;
    for (const id of who) {
      const p = this.o.online.get(id);
      if (p && p.ws.readyState === 1) {
        sent.add(id);
        if (this.o.post(p, text, false)) queued = true;
      }
    }
    for (const p of this.o.floorSet(l.f)) {
      if (!sent.has(p.a.id) && p.ws.readyState === 1 && apart(p.a, l) <= NEAR_CM) {
        if (this.o.post(p, text, false)) queued = true;
      }
    }
    if (queued) this.o.tickLater();
  }

  members(l, message) {
    const text = JSON.stringify(message);
    let queued = false;
    for (const id of l.who) {
      const p = this.o.online.get(id);
      if (p && p.ws.readyState === 1 && this.o.post(p, text, false)) queued = true;
    }
    if (queued) this.o.tickLater();
  }

  left(a) {
    this.quit(a);
  }

  moved(ws, a) {
    const l = this.mine(a.id);
    if (l && l.f !== a.f) this.quit(a);
  }
}
