// 공포 생존 탈출 협동 세션 (4막 액션·생존·추격 리부트).
// 참가자끼리 4막 진행도(act 1~4), 완료 목표(done), 포획/손전등 구조, 섬광 스턴, 최종 45초 탈출을 실시간 동기화한다.
const MAX_MEMBERS = 16;
const TTL_MS = 35 * 60_000;
const NODE_RE = /^[a-z0-9_]{2,16}$/;
const MAX_ACT = 4;

export class Escape {
  static rates = { esc: [16, 4000] };

  constructor(play) {
    this.o = play.o;
    this.run = null; // { act, hard, full, done:Set, enc, stuns, rescues, startAt, escapeEndsAt, members:Set, trapped:Map, timer }
  }

  nameOf(id) {
    return this.o.online.get(id)?.a?.name || this.o.userById?.(id)?.name || '사원';
  }

  names() {
    return this.run ? [...this.run.members].map((id) => ({ id, name: this.nameOf(id) })) : [];
  }

  snap(forId) {
    if (!this.run) return { live: false };
    const r = this.run;
    const mine = !!forId && r.members.has(forId);
    return {
      live: true,
      mine,
      n: r.members.size,
      act: r.act,
      hard: r.hard,
      full: r.full,
      members: this.names(),
      ...(mine ? {
        done: [...r.done],
        enc: r.enc,
        stuns: r.stuns,
        rescues: r.rescues,
        startAt: r.startAt,
        escapeEndsAt: r.escapeEndsAt || 0,
        trapped: [...r.trapped.entries()].map(([id, v]) => ({ id, name: this.nameOf(id), floor: v.floor, until: v.until })),
      } : {}),
    };
  }

  broadcast(extra = {}, toAllOffice = false) {
    for (const [id, p] of this.o.online) {
      if (!toAllOffice && (!this.run || !this.run.members.has(id))) continue;
      this.o.send(p.ws, { t: 'esc', ...this.snap(id), ...extra });
    }
  }

  touch() {
    if (!this.run) return;
    clearTimeout(this.run.timer);
    this.run.timer = setTimeout(() => this.endRun(), TTL_MS);
  }

  endRun(extra = null) {
    if (!this.run) return;
    clearTimeout(this.run.timer);
    const members = [...this.run.members];
    this.run = null;
    for (const [id, p] of this.o.online) {
      this.o.send(p.ws, { t: 'esc', live: false, ...(extra && members.includes(id) ? extra : {}) });
    }
  }

  state(ws, a) {
    return this.snap(a.id);
  }

  left(a) {
    if (!this.run || !this.run.members.has(a.id)) return;
    this.run.members.delete(a.id);
    this.run.trapped.delete(a.id);
    if (!this.run.members.size) this.endRun();
    else this.broadcast({ ev: 'left', by: this.nameOf(a.id) }, true);
  }

  esc(ws, a, msg) {
    const k = typeof msg?.k === 'string' ? msg.k : '';
    if (k === 'start') {
      if (this.run && this.run.members.size > 0) {
        if (this.run.members.size < MAX_MEMBERS) {
          this.run.members.add(a.id);
          this.touch();
          this.broadcast({ ev: 'join', by: this.nameOf(a.id) }, true);
        } else {
          this.o.send(ws, { t: 'esc', ...this.snap(a.id), err: '협동 방탈출 인원이 가득 찼어요.' });
        }
        return;
      }
      this.run = {
        act: 1,
        hard: !!msg.hard,
        full: msg.full !== false,
        done: new Set(),
        enc: 0,
        stuns: 0,
        rescues: 0,
        startAt: Date.now(),
        escapeEndsAt: 0,
        members: new Set([a.id]),
        trapped: new Map(),
        timer: null,
      };
      this.touch();
      this.broadcast({ ev: 'start', by: this.nameOf(a.id) }, true);
      return;
    }

    if (k === 'join') {
      if (!this.run) return this.o.send(ws, { t: 'esc', live: false, err: '진행 중인 협동 탈출이 없어요.' });
      if (this.run.members.size >= MAX_MEMBERS && !this.run.members.has(a.id)) {
        return this.o.send(ws, { t: 'esc', ...this.snap(a.id), err: '인원이 가득 찼어요.' });
      }
      this.run.members.add(a.id);
      this.touch();
      this.broadcast({ ev: 'join', by: this.nameOf(a.id) }, true);
      return;
    }

    if (k === 'leave') {
      this.left(a);
      return;
    }

    if (!this.run || !this.run.members.has(a.id)) return;
    this.touch();
    const by = this.nameOf(a.id);

    if (k === 'node' && typeof msg.id === 'string' && NODE_RE.test(msg.id)) {
      if (!this.run.done.has(msg.id)) {
        this.run.done.add(msg.id);
        this.broadcast({ ev: 'node', id: msg.id, by });
      }
    } else if (k === 'act' && Number.isInteger(msg.act) && msg.act > this.run.act && msg.act <= MAX_ACT) {
      this.run.act = msg.act;
      if (msg.act === 4) this.run.escapeEndsAt = Date.now() + (this.run.hard ? 38_000 : 48_000);
      this.broadcast({ ev: 'act', act: this.run.act, by }, true);
    } else if (k === 'stun') {
      this.run.stuns++;
      this.broadcast({ ev: 'stun', by, floor: a.f });
    } else if (k === 'trap') {
      const floor = typeof msg.floor === 'string' ? msg.floor.slice(0, 4) : a.f;
      const until = Date.now() + 14_000;
      this.run.trapped.set(a.id, { floor, until });
      this.broadcast({ ev: 'trap', victim: a.id, by, floor, until });
    } else if (k === 'untrap') {
      if (this.run.trapped.delete(a.id)) {
        this.run.enc++;
        this.broadcast({ ev: 'enc', by, floor: a.f });
      }
    } else if (k === 'rescue' && typeof msg.to === 'string') {
      if (!this.run.trapped.has(msg.to)) return;
      this.run.trapped.delete(msg.to);
      this.run.rescues++;
      this.broadcast({ ev: 'rescue', victim: msg.to, victimName: this.nameOf(msg.to), by });
    } else if (k === 'enc') {
      this.run.enc++;
      this.broadcast({ ev: 'enc', by, floor: typeof msg.floor === 'string' ? msg.floor.slice(0, 4) : a.f });
    } else if (k === 'finish') {
      const win = msg.win !== false;
      const res = {
        ev: 'finish',
        win,
        by,
        elapsed: Date.now() - this.run.startAt,
        enc: this.run.enc,
        stuns: this.run.stuns,
        rescues: this.run.rescues,
        hard: this.run.hard,
        members: this.names(),
      };
      this.endRun(res);
    }
  }
}
