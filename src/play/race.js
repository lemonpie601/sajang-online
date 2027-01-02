// 사옥 오피스 의자 레이싱 (1F 그랑프리 & 타임어택 랭킹)
// - 혼자 타임어택 기록 저장(SQLite Top 10) + 2~12명 멀티플레이 실시간 그랑프리(모집 → 3-2-1 카운트다운 → 3랩 경주 → 시상식)
const MAX_RACERS = 12;
const OPEN_MS = 35_000;
const COUNT_MS = 3_600;
const RACE_MAX_MS = 180_000;
const END_MS = 10_000;
const TOTAL_LAPS = 3;
const TOTAL_CPS = 8;
const MIN_VALID_MS = 15_000; // 물리적으로 불가능한 조작 기록 차단
const MAX_VALID_MS = 300_000;

export class Race {
  static rates = {
    rc: [24, 4000],
  };

  constructor(play) {
    this.o = play.o;
    this.g = null; // { ph:'open'|'count'|'go'|'end', host, racers: Map<id, {lap,cp,finAt,color}>, order: [], startAt, endsAt, timer }
    this.topCache = null;
  }

  migrate() {
    this.o.rows(`CREATE TABLE IF NOT EXISTS race_records (
      user_id TEXT PRIMARY KEY,
      ms INTEGER NOT NULL,
      at INTEGER NOT NULL
    )`);
    this.o.rows('CREATE INDEX IF NOT EXISTS race_records_ms ON race_records (ms ASC)');
  }

  nameOf(id) {
    return this.o.online.get(id)?.a?.name || this.o.userById?.(id)?.name || '사원';
  }

  topList() {
    if (this.topCache) return this.topCache;
    const rows = this.o.rows('SELECT user_id AS id, ms, at FROM race_records ORDER BY ms ASC LIMIT 10');
    const profs = this.o.profilesOf(rows.map((r) => r.id));
    this.topCache = rows.map((r) => ({
      id: r.id,
      name: profs.get(r.id)?.name || this.nameOf(r.id),
      ms: r.ms,
    }));
    return this.topCache;
  }

  saveRecord(userId, ms) {
    if (!Number.isFinite(ms) || ms < MIN_VALID_MS || ms > MAX_VALID_MS) return false;
    const cleanMs = Math.round(ms);
    const prev = this.o.row('SELECT ms FROM race_records WHERE user_id = ?', userId);
    if (prev && prev.ms <= cleanMs) return false;
    this.o.rows(
      'INSERT INTO race_records (user_id, ms, at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET ms = excluded.ms, at = excluded.at',
      userId, cleanMs, Date.now(),
    );
    this.topCache = null;
    return true;
  }

  forget(id) {
    this.o.rows('DELETE FROM race_records WHERE user_id = ?', id);
    this.topCache = null;
  }

  clearTimer() {
    if (this.g) clearTimeout(this.g.timer);
  }

  standings() {
    const g = this.g;
    if (!g) return [];
    return [...g.racers.entries()]
      .map(([id, r]) => ({
        id,
        name: this.nameOf(id),
        lap: r.lap,
        cp: r.cp,
        finAt: r.finAt,
        ms: r.finAt && g.startAt ? Math.max(0, r.finAt - g.startAt) : 0,
        color: r.color,
      }))
      .sort((a, b) => {
        if (a.finAt && b.finAt) return a.finAt - b.finAt;
        if (a.finAt) return -1;
        if (b.finAt) return 1;
        if (a.lap !== b.lap) return b.lap - a.lap;
        if (a.cp !== b.cp) return b.cp - a.cp;
        return 0;
      });
  }

  snap(forId) {
    const g = this.g;
    const top = this.topList();
    if (!g) return { ph: 'idle', top };
    const mine = !!forId && g.racers.has(forId);
    const gridIdx = g.order.indexOf(forId);
    return {
      ph: g.ph,
      host: g.host,
      mine,
      gridIdx: gridIdx >= 0 ? gridIdx : 0,
      n: g.racers.size,
      laps: TOTAL_LAPS,
      startAt: g.startAt || 0,
      endsAt: g.endsAt || 0,
      racers: this.standings(),
      top,
    };
  }

  broadcast(extra = {}, toAllOffice = false) {
    for (const [id, p] of this.o.online) {
      if (!toAllOffice && (!this.g || !this.g.racers.has(id))) continue;
      this.o.send(p.ws, { t: 'rc', ...this.snap(id), ...extra });
    }
  }

  state(ws, a) {
    return this.snap(a.id);
  }

  left(a) {
    const g = this.g;
    if (!g || !g.racers.has(a.id)) return;
    g.racers.delete(a.id);
    g.order = g.order.filter((id) => id !== a.id);
    if (!g.racers.size) return this.endAll();
    if (g.host === a.id) g.host = g.order[0];
    if (g.ph === 'go' && [...g.racers.values()].every((r) => r.finAt > 0)) {
      this.finishRace();
      return;
    }
    this.broadcast({ ev: 'left', by: this.nameOf(a.id) }, true);
  }

  endAll(note = '') {
    if (!this.g) return;
    this.clearTimer();
    this.g = null;
    const top = this.topList();
    for (const p of this.o.online.values()) {
      this.o.send(p.ws, { t: 'rc', ph: 'idle', top, ...(note ? { note } : {}) });
    }
  }

  beginCountdown() {
    const g = this.g;
    if (!g || g.ph !== 'open') return;
    if (g.racers.size < 2) {
      this.endAll('참가자가 부족해 의자 그랑프리가 취소됐어요.');
      return;
    }
    this.clearTimer();
    g.ph = 'count';
    g.startAt = Date.now() + COUNT_MS;
    g.endsAt = g.startAt;
    this.broadcast({ ev: 'count', note: '🏁 1F 로비 출발선 정렬! 곧 출발합니다!' }, true);
    g.timer = setTimeout(() => {
      if (this.g !== g || g.ph !== 'count') return;
      g.ph = 'go';
      g.startAt = Date.now();
      g.endsAt = g.startAt + RACE_MAX_MS;
      this.broadcast({ ev: 'go', note: '🚀 GO!! 1F 로비 3바퀴 의자 레이싱 출발!' }, true);
      g.timer = setTimeout(() => {
        if (this.g === g && g.ph === 'go') this.finishRace('⏰ 제한 시간이 종료됐어요!');
      }, RACE_MAX_MS);
    }, COUNT_MS);
  }

  finishRace(note = '') {
    const g = this.g;
    if (!g || g.ph === 'end') return;
    this.clearTimer();
    g.ph = 'end';
    g.endsAt = Date.now() + END_MS;
    const list = this.standings();
    const champ = list[0];
    const msg = note || (champ?.finAt ? `🏆 1위 ${champ.name} (${(champ.ms / 1000).toFixed(2)}초)! 의자 그랑프리 종료!` : '🏁 의자 그랑프리가 종료됐어요.');
    this.broadcast({ ev: 'end', note: msg }, true);
    g.timer = setTimeout(() => {
      if (this.g === g) this.endAll();
    }, END_MS);
  }

  rc(ws, a, msg) {
    const k = typeof msg?.k === 'string' ? msg.k : '';
    const color = typeof msg?.c === 'string' && /^#[0-9a-f]{6}$/i.test(msg.c) ? msg.c : '#38bdf8';

    if (k === 'top') {
      this.o.send(ws, { t: 'rc', ...this.snap(a.id) });
      return;
    }

    if (k === 'solo_fin') {
      const ms = Math.round(Number(msg.ms) || 0);
      const isNew = this.saveRecord(a.id, ms);
      this.o.send(ws, { t: 'rc', ...this.snap(a.id), ev: 'solo_saved', isNew, ms });
      return;
    }

    if (k === 'open') {
      if (this.g && this.g.ph !== 'end') {
        if (this.g.ph === 'open' && !this.g.racers.has(a.id) && this.g.racers.size < MAX_RACERS) {
          this.g.racers.set(a.id, { lap: 1, cp: 0, finAt: 0, color });
          this.g.order.push(a.id);
          this.broadcast({ ev: 'join', by: this.nameOf(a.id) }, true);
        } else {
          this.o.send(ws, { t: 'rc', ...this.snap(a.id) });
        }
        return;
      }
      this.g = {
        ph: 'open',
        host: a.id,
        racers: new Map([[a.id, { lap: 1, cp: 0, finAt: 0, color }]]),
        order: [a.id],
        startAt: 0,
        endsAt: Date.now() + OPEN_MS,
        timer: null,
      };
      this.g.timer = setTimeout(() => {
        if (this.g && this.g.ph === 'open') this.beginCountdown();
      }, OPEN_MS);
      this.broadcast({ ev: 'open', by: this.nameOf(a.id) }, true);
      return;
    }

    if (k === 'join') {
      const g = this.g;
      if (!g || g.ph !== 'open') return this.o.send(ws, { t: 'rc', ...this.snap(a.id), note: g ? '이미 경주가 진행 중이에요.' : '모집 중인 그랑프리가 없어요.' });
      if (!g.racers.has(a.id)) {
        if (g.racers.size >= MAX_RACERS) return this.o.send(ws, { t: 'rc', ...this.snap(a.id), note: '출발선이 가득 찼어요.' });
        g.racers.set(a.id, { lap: 1, cp: 0, finAt: 0, color });
        g.order.push(a.id);
        this.broadcast({ ev: 'join', by: this.nameOf(a.id) }, true);
      } else {
        this.o.send(ws, { t: 'rc', ...this.snap(a.id) });
      }
      return;
    }

    if (k === 'start') {
      const g = this.g;
      if (!g || g.ph !== 'open' || g.host !== a.id) return;
      if (g.racers.size < 2) return this.o.send(ws, { t: 'rc', ...this.snap(a.id), note: '최소 2명이 모여야 그랑프리를 시작할 수 있어요.' });
      this.beginCountdown();
      return;
    }

    if (k === 'leave') {
      this.left(a);
      return;
    }

    if (k === 'cp') {
      const g = this.g;
      if (!g || g.ph !== 'go' || !g.racers.has(a.id)) return;
      const r = g.racers.get(a.id);
      if (r.finAt) return;
      const lap = Math.max(1, Math.min(TOTAL_LAPS + 1, Math.round(Number(msg.lap) || 1)));
      const cp = Math.max(0, Math.min(TOTAL_CPS, Math.round(Number(msg.cp) || 0)));
      if (lap > r.lap || (lap === r.lap && cp > r.cp)) {
        r.lap = lap;
        r.cp = cp;
        this.broadcast({ ev: 'prog' });
      }
      return;
    }

    if (k === 'fin') {
      const g = this.g;
      if (!g || g.ph !== 'go' || !g.racers.has(a.id)) return;
      const r = g.racers.get(a.id);
      if (r.finAt) return;
      const now = Date.now();
      const ms = now - g.startAt;
      if (ms < MIN_VALID_MS) return;
      r.lap = TOTAL_LAPS;
      r.cp = TOTAL_CPS;
      r.finAt = now;
      this.saveRecord(a.id, ms);
      const rank = this.standings().findIndex((x) => x.id === a.id) + 1;
      const allDone = [...g.racers.values()].every((x) => x.finAt > 0);
      if (allDone) {
        this.finishRace();
      } else {
        this.broadcast({ ev: 'fin', by: this.nameOf(a.id), rank, ms });
        // 1등이 들어오면 남은 인원에게 18초 마무리 카운트다운 부여
        if (rank === 1) {
          const cap = now + 18_000;
          if (g.endsAt > cap) {
            g.endsAt = cap;
            this.clearTimer();
            g.timer = setTimeout(() => {
              if (this.g === g && g.ph === 'go') this.finishRace();
            }, 18_000);
          }
        }
      }
    }
  }
}
