// 공포 생존 탈출 협동 세션 (전용 대기실 + 3-2-1 카운트다운 + 4막 액션·생존·추격).
// ph: 'lobby'(전용 대기실) -> 'count'(3초 정전 카운트다운) -> 'play'(4막 진행)
import { clean } from '../text.js';

const MAX_MEMBERS = 16;
const TTL_MS = 35 * 60_000;
const COUNT_MS = 3_400;
const NODE_RE = /^[a-z0-9_]{2,16}$/;
const MAX_ACT = 4;

export class Escape {
  static rates = { esc: [20, 4000] };

  constructor(play) {
    this.o = play.o;
    this.run = null;
  }

  nameOf(id) {
    return this.o.online.get(id)?.a?.name || this.o.userById?.(id)?.name || '사원';
  }

  names() {
    if (!this.run) return [];
    const r = this.run;
    return [...r.members].map((id) => ({
      id,
      name: this.nameOf(id),
      host: id === r.host,
      ready: id === r.host || r.ready.has(id),
    }));
  }

  snap(forId) {
    if (!this.run) return { live: false };
    const r = this.run;
    const mine = !!forId && r.members.has(forId);
    return {
      live: true,
      ph: r.ph,
      host: r.host,
      mine,
      n: r.members.size,
      act: r.act,
      hard: r.hard,
      full: r.full,
      countAt: r.countAt || 0,
      members: this.names(),
      ...(mine ? {
        chat: r.chat.slice(-12),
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
    clearTimeout(this.run.cTimer);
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
    const r = this.run;
    r.members.delete(a.id);
    r.ready.delete(a.id);
    r.trapped.delete(a.id);
    if (!r.members.size) {
      this.endRun();
      return;
    }
    if (r.host === a.id) {
      r.host = [...r.members][0];
      r.ready.add(r.host);
    }
    this.broadcast({ ev: 'left', by: this.nameOf(a.id) }, true);
  }

  esc(ws, a, msg) {
    const k = typeof msg?.k === 'string' ? msg.k : '';
    const by = this.nameOf(a.id);

    // 전용 대기실 열기 (이미 있으면 참가)
    if (k === 'open' || k === 'start') {
      if (this.run && this.run.members.size > 0) {
        if (this.run.members.size < MAX_MEMBERS) {
          this.run.members.add(a.id);
          this.touch();
          this.broadcast({ ev: 'join', by }, true);
        } else {
          this.o.send(ws, { t: 'esc', ...this.snap(a.id), err: '공포 대기실 인원이 가득 찼어요.' });
        }
        return;
      }
      this.run = {
        ph: k === 'start' ? 'play' : 'lobby',
        host: a.id,
        ready: new Set([a.id]),
        chat: [{ by: '시스템', m: `${by} 사원이 공포 탈출 대기실을 열었습니다.`, at: Date.now(), sys: 1 }],
        act: 1,
        hard: !!msg.hard,
        full: msg.full !== false,
        done: new Set(),
        enc: 0,
        stuns: 0,
        rescues: 0,
        startAt: k === 'start' ? Date.now() : 0,
        countAt: 0,
        escapeEndsAt: 0,
        members: new Set([a.id]),
        trapped: new Map(),
        timer: null,
        cTimer: null,
      };
      this.touch();
      this.broadcast({ ev: k === 'start' ? 'start' : 'open', by }, true);
      return;
    }

    if (k === 'join') {
      if (!this.run) return this.o.send(ws, { t: 'esc', live: false, err: '열려 있는 공포 대기실이 없어요.' });
      if (this.run.members.size >= MAX_MEMBERS && !this.run.members.has(a.id)) {
        return this.o.send(ws, { t: 'esc', ...this.snap(a.id), err: '인원이 가득 찼어요.' });
      }
      if (!this.run.members.has(a.id)) {
        this.run.members.add(a.id);
        this.run.chat.push({ by: '시스템', m: `${by} 사원이 대기실에 입장했습니다.`, at: Date.now(), sys: 1 });
        if (this.run.chat.length > 24) this.run.chat.shift();
      }
      this.touch();
      this.broadcast({ ev: 'join', by }, true);
      return;
    }

    if (k === 'leave') {
      this.left(a);
      return;
    }

    if (!this.run || !this.run.members.has(a.id)) return;
    const r = this.run;
    this.touch();

    // 대기실 전용 액션 (준비, 설정 변경, 대기실 채팅, 전원 시작 카운트다운)
    if (k === 'ready' && r.ph === 'lobby') {
      if (a.id === r.host) return;
      if (r.ready.has(a.id)) r.ready.delete(a.id);
      else r.ready.add(a.id);
      this.broadcast({ ev: 'ready', by });
      return;
    }

    if (k === 'cfg' && r.ph === 'lobby' && a.id === r.host) {
      if (typeof msg.hard === 'boolean') r.hard = msg.hard;
      if (typeof msg.full === 'boolean') r.full = msg.full;
      this.broadcast({ ev: 'cfg', by }, true);
      return;
    }

    if (k === 'say' && (r.ph === 'lobby' || r.ph === 'count')) {
      const m = clean(msg.m, 60);
      if (!m) return;
      r.chat.push({ by, m, at: Date.now() });
      if (r.chat.length > 24) r.chat.shift();
      this.broadcast({ ev: 'say', by, m });
      return;
    }

    if (k === 'go' && r.ph === 'lobby' && a.id === r.host) {
      r.ph = 'count';
      r.countAt = Date.now() + COUNT_MS;
      r.chat.push({ by: '시스템', m: '전원 작전 개시! 3초 뒤 전 구역 전원이 차단됩니다…', at: Date.now(), sys: 1 });
      this.broadcast({ ev: 'count', by }, true);
      clearTimeout(r.cTimer);
      r.cTimer = setTimeout(() => {
        if (this.run !== r || r.ph !== 'count') return;
        r.ph = 'play';
        r.startAt = Date.now();
        r.countAt = 0;
        this.broadcast({ ev: 'start', by }, true);
      }, COUNT_MS);
      return;
    }

    if (r.ph !== 'play') return;

    if (k === 'node' && typeof msg.id === 'string' && NODE_RE.test(msg.id)) {
      if (!r.done.has(msg.id)) {
        r.done.add(msg.id);
        this.broadcast({ ev: 'node', id: msg.id, by });
      }
    } else if (k === 'act' && Number.isInteger(msg.act) && msg.act > r.act && msg.act <= MAX_ACT) {
      r.act = msg.act;
      if (msg.act === 4) r.escapeEndsAt = Date.now() + (r.hard ? 38_000 : 48_000);
      this.broadcast({ ev: 'act', act: r.act, by }, true);
    } else if (k === 'stun') {
      r.stuns++;
      this.broadcast({ ev: 'stun', by, floor: a.f });
    } else if (k === 'trap') {
      const floor = typeof msg.floor === 'string' ? msg.floor.slice(0, 4) : a.f;
      const until = Date.now() + 14_000;
      r.trapped.set(a.id, { floor, until });
      this.broadcast({ ev: 'trap', victim: a.id, by, floor, until });
    } else if (k === 'untrap') {
      if (r.trapped.delete(a.id)) {
        r.enc++;
        this.broadcast({ ev: 'enc', by, floor: a.f });
      }
    } else if (k === 'rescue' && typeof msg.to === 'string') {
      if (!r.trapped.has(msg.to)) return;
      r.trapped.delete(msg.to);
      r.rescues++;
      this.broadcast({ ev: 'rescue', victim: msg.to, victimName: this.nameOf(msg.to), by });
    } else if (k === 'enc') {
      r.enc++;
      this.broadcast({ ev: 'enc', by, floor: typeof msg.floor === 'string' ? msg.floor.slice(0, 4) : a.f });
    } else if (k === 'finish') {
      const win = msg.win !== false;
      const res = {
        ev: 'finish',
        win,
        by,
        elapsed: Date.now() - r.startAt,
        enc: r.enc,
        stuns: r.stuns,
        rescues: r.rescues,
        hard: r.hard,
        members: this.names(),
      };
      this.endRun(res);
    }
  }
}
