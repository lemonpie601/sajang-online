// 공포 스토리 방탈출 협동 세션. 메모리에만 두고 참가자끼리 암호 시드·단서·진행도·조우 경보·무전기 핑을 실시간 동기화한다.
const MAX_MEMBERS = 16;
const TTL_MS = 45 * 60_000;
const CLUE_RE = /^[a-z0-9_]{2,12}$/;
const ENDINGS = new Set(['true', 'sac', 'normal', 'bad']);
const MAX_CH = 8;

function makeSeed() {
  const n2 = String(11 + ((Math.random() * 78) | 0));
  const code1 = '04' + n2;
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (let i = digits.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [digits[i], digits[j]] = [digits[j], digits[i]];
  }
  const code2 = digits.slice(0, 3).join('');
  const code4 = `${digits[3]}${digits[4]}04`;
  const code6 = `04${digits[5]}${digits[6]}`;
  const fuses = ['r', 'b', 'y'];
  for (let i = fuses.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [fuses[i], fuses[j]] = [fuses[j], fuses[i]];
  }
  const fuses2 = ['y', 'r', 'b'];
  for (let i = fuses2.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [fuses2[i], fuses2[j]] = [fuses2[j], fuses2[i]];
  }
  const voltIdx = (Math.random() * 3) | 0;
  return { code1, n2, code2, d1: code2[0], d2: code2[1], d3: code2[2], code4, code6, fuses, fuses2, voltIdx };
}

export class Escape {
  static rates = { esc: [12, 4000] };

  constructor(play) {
    this.o = play.o;
    this.run = null; // { seed, ch, hard, full, found:Set, secrets:Set, inv:[], enc, startAt, members:Set, timer }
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
      ch: r.ch,
      hard: r.hard,
      full: r.full,
      members: this.names(),
      ...(mine ? {
        seed: r.seed,
        found: [...r.found],
        secrets: [...r.secrets],
        inv: r.inv,
        enc: r.enc,
        startAt: r.startAt,
        trapped: [...r.trapped.entries()].map(([id, v]) => ({ id, name: this.nameOf(id), floor: v.floor, until: v.until })),
        lever: r.lever && r.lever.until > Date.now() ? r.lever : null,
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
    if (!this.run.members.size) {
      this.endRun();
    } else {
      this.broadcast({ ev: 'left', by: this.nameOf(a.id) }, true);
    }
  }

  esc(ws, a, msg) {
    const k = typeof msg?.k === 'string' ? msg.k : '';
    if (k === 'start') {
      if (this.run && this.run.members.size > 0) {
        // 이미 진행 중인 협동 판이 있으면 자연스럽게 합류시킨다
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
        seed: makeSeed(),
        ch: 1,
        hard: !!msg.hard,
        full: msg.full !== false,
        found: new Set(),
        secrets: new Set(),
        inv: [],
        enc: 0,
        startAt: Date.now(),
        members: new Set([a.id]),
        trapped: new Map(),
        lever: null,
        timer: null,
      };
      this.touch();
      this.broadcast({ ev: 'start', by: this.nameOf(a.id) }, true);
      return;
    }

    if (k === 'join') {
      if (!this.run) {
        this.o.send(ws, { t: 'esc', live: false, err: '진행 중인 협동 방탈출이 없어요.' });
        return;
      }
      if (this.run.members.size >= MAX_MEMBERS && !this.run.members.has(a.id)) {
        this.o.send(ws, { t: 'esc', ...this.snap(a.id), err: '협동 방탈출 인원이 가득 찼어요.' });
        return;
      }
      this.run.members.add(a.id);
      this.touch();
      this.broadcast({ ev: 'join', by: this.nameOf(a.id) }, true);
      return;
    }

    if (k === 'leave') {
      if (!this.run || !this.run.members.has(a.id)) return;
      this.run.members.delete(a.id);
      this.run.trapped.delete(a.id);
      if (!this.run.members.size) this.endRun();
      else this.broadcast({ ev: 'left', by: this.nameOf(a.id) }, true);
      return;
    }

    if (!this.run || !this.run.members.has(a.id)) return;
    this.touch();
    const by = this.nameOf(a.id);

    if (k === 'clue' && typeof msg.id === 'string' && CLUE_RE.test(msg.id)) {
      const isSec = msg.id.startsWith('sec');
      const set = isSec ? this.run.secrets : this.run.found;
      if (!set.has(msg.id)) {
        set.add(msg.id);
        this.broadcast({ ev: isSec ? 'secret' : 'clue', id: msg.id, by });
      }
    } else if (k === 'solve' && Number.isInteger(msg.ch) && msg.ch === this.run.ch && this.run.ch < MAX_CH) {
      this.run.ch = msg.ch + 1;
      const items = Array.isArray(msg.items) ? msg.items.filter((x) => typeof x === 'string' && x.length <= 40).slice(0, 2) : [];
      for (const it of items) if (!this.run.inv.includes(it)) this.run.inv.push(it);
      this.broadcast({ ev: 'solve', ch: this.run.ch, by }, true);
    } else if (k === 'enc') {
      this.run.enc++;
      const floor = typeof msg.floor === 'string' ? msg.floor.slice(0, 4) : a.f;
      this.broadcast({ ev: 'enc', by, floor });
    } else if (k === 'ping') {
      const floor = typeof msg.floor === 'string' ? msg.floor.slice(0, 4) : a.f;
      const room = typeof msg.room === 'string' ? msg.room.slice(0, 24) : '';
      this.broadcast({ ev: 'ping', by, floor, room });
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
      this.broadcast({ ev: 'rescue', victim: msg.to, victimName: this.nameOf(msg.to), by });
    } else if (k === 'lever') {
      const floor = typeof msg.floor === 'string' ? msg.floor.slice(0, 4) : a.f;
      this.run.lever = { byId: a.id, by, floor, until: Date.now() + 12_000 };
      this.broadcast({ ev: 'lever', by, floor });
    } else if (k === 'finish' && this.run.ch === MAX_CH) {
      const ending = ENDINGS.has(msg.ending) ? msg.ending : 'normal';
      const elapsed = Date.now() - this.run.startAt;
      const res = {
        ev: 'finish',
        ending,
        by,
        elapsed,
        enc: this.run.enc,
        clues: this.run.found.size,
        secrets: this.run.secrets.size,
        hard: this.run.hard,
        members: this.names(),
      };
      this.endRun(res);
    }
  }
}
