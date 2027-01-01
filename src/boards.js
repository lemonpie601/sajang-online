// 화이트보드. 판마다 그림 하나를 메모리에 두고, 바뀐 판만 몇 초에 한 번 한 행으로 저장한다.
// 규칙(크기, 한도, 덜어 내기)은 브라우저와 함께 쓰는 boardcore.js 에 있다.
import {
  ASK_MS, BATCH_NUMS, BOARDS, Board, FIRST, INKS, NIBS, OLD_HOURS, REACH, STROKE_NUMS, fromOld, hourNow, isBoard, loadOld, toOld,
} from '../public/js/boardcore.js';

export const BOARD_RATES = {
  wb: [4, 10_000], wbat: [5, 1000], wbs: [40, 3000], wbu: [6, 1000], wbw: [3, 10_000], wby: [5, 5000],
  draw: [15, 1000], board: [3, 10_000], // 예전 화면
};
const STROKES_PER_MIN = 240;
const CAMS = new Set(['wbs', 'wbd', 'wbc']);
const ASK_REACH = 1200; // 지워도 되는지 물어볼 사람을 찾는 거리(cm)
const isIndex = (list, i, more = 0) => Number.isInteger(i) && i >= 0 && i < list.length + more;

export class Boards {
  constructor(office) {
    this.o = office;
    this.all = null; // {판: Board}. null 이면 아직 안 읽었다
    this.live = new Map(); // 지금 긋고 있는 선 {사원: {b, n, st}}
    this.dirty = new Set();
    this.packed = new Map(); // {판: pack() 결과}. 수정되면 지운다
  }

  // 판이 하나이던 때의 board 표(몇 초 치가 한 행)를 옮긴다. 읽을 수 없는 행은 버린다.
  migrate() {
    const { o } = this;
    o.rows('CREATE TABLE IF NOT EXISTS boards (b TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID');
    if (!o.row("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'board'")) return;
    const list = o.rows('SELECT p FROM board ORDER BY id').flatMap(({ p }) => {
      try {
        const l = JSON.parse(p);
        return Array.isArray(l) ? l.filter(Boolean) : [];
      } catch {
        return [];
      }
    });
    if (list.length) this.write(FIRST, loadOld(this.get(FIRST), list));
    o.rows('DROP TABLE board');
  }

  write(id, board) {
    if (!board.list.length) this.o.rows('DELETE FROM boards WHERE b = ?', id);
    else this.o.rows('INSERT INTO boards (b, v) VALUES (?, ?) ON CONFLICT (b) DO UPDATE SET v = excluded.v', id, JSON.stringify(this.pack(id)));
  }

  pack(id) {
    let p = this.packed.get(id);
    if (!p) this.packed.set(id, p = this.get(id).pack());
    return p;
  }

  get(id) {
    if (!this.all) {
      this.all = new Map(Object.keys(BOARDS).map((b) => [b, new Board(b)]));
      for (const { b, v } of this.o.rows('SELECT b, v FROM boards')) {
        try {
          this.all.get(b)?.load(JSON.parse(v));
        } catch (err) {
          console.error('읽을 수 없는 화이트보드', b, err);
        }
      }
    }
    return this.all.get(id);
  }

  save() {
    for (const id of this.dirty) this.write(id, this.get(id));
    this.dirty.clear();
  }

  touch(id) {
    this.packed.delete(id);
    this.dirty.add(id);
    this.o.tidyLater();
  }

  // cams 면 그 층을 CCTV 로 보는 사람에게도 보낸다. 그림이 바뀐 것만이다(묻고 답하는 말은 그 층의 일이다)
  tell(id, message, except) {
    this.o.broadcast({ ...message, b: id }, { floor: BOARDS[id].f, except, cams: CAMS.has(message.t) });
  }

  // CCTV 를 켠 사람에게 그 층의 그림을 한 번 준다. 빈 판은 건너뛰고, 이름은 쓰지 않으므로 비워 둔다
  show(ws, f) {
    for (const [id, q] of Object.entries(BOARDS)) {
      if (q.f !== f) continue;
      const { who, l } = this.pack(id);
      if (l.length) this.o.send(ws, { t: 'wb', b: id, who: who.map((by) => [by, '']), l });
    }
  }

  // 그 판에 손이 닿는 곳에 있나. 위치는 화면이 알려 준 마지막 값이다
  near(a, id, reach = REACH) {
    const q = BOARDS[id];
    return a.f === q.f && Math.hypot(a.x - q.x, a.y - q.y) <= reach;
  }

  // 가려진 사원은 그릴 수 없다
  allowed(a) {
    return this.o.userById(a.id)?.hidden === 0;
  }

  // 판 앞에서 물러난다. 본인에게도 알려서 그리는 화면을 닫게 한다
  leave(ws, a, except) {
    this.live.delete(a.id);
    if (!a.d) return;
    const id = a.d;
    if (a.w) this.tell(id, { t: 'wbn', id: a.id }); // 물어보던 것도 거둔다
    a.d = a.w = null;
    this.o.save(ws, a);
    this.o.broadcast({ t: 'wbat', id: a.id, b: null }, { floor: BOARDS[id].f, except });
  }

  remove(id, match) {
    const gone = this.get(id).drop(match);
    if (!gone.length) return;
    this.touch(id);
    this.tell(id, { t: 'wbd', s: gone.map((st) => st.s) });
  }

  clear(id, by = null, agreed = null) {
    if (!this.get(id).drop(() => true).length) return;
    this.touch(id);
    this.tell(id, { t: 'wbc', id: by, by: agreed });
    if (id === FIRST) this.tell(id, { t: 'boardclear' }); // 예전 화면
  }

  // 자리가 모자라 덜어 낸 선도 모두에게 알린다
  grown(id) {
    this.touch(id);
    const gone = this.get(id).trim();
    if (gone.length) this.tell(id, { t: 'wbd', s: gone.map((st) => st.s), old: 1 });
  }

  // 이 사원이 그린 것을 모두(또는 한 판에서만) 뺀다
  purge(user, only = null) {
    for (const id of Object.keys(BOARDS)) if (!only || id === only) this.remove(id, (st) => st.by === user);
    const p = this.o.online.get(user);
    if (p && (!only || p.a.d === only)) this.leave(p.ws, p.a);
  }

  names(who) {
    const all = this.o.profilesOf(who.filter(Boolean));
    return who.map((id) => [id, all.get(id)?.name || '']);
  }

  // 관리자 화면: 그림이 있는 판과 그린 사원들
  list() {
    return Object.entries(BOARDS).flatMap(([id, { f, name, W }]) => {
      const { who, l } = this.pack(id);
      return l.length ? [{ id, f, name, W, who: this.names(who), l }] : [];
    });
  }
}

export const BOARD_HANDLERS = {
  // 지금 층의 그림을 모두 달라
  wb(ws, a) {
    for (const [id, q] of Object.entries(BOARDS)) {
      if (q.f !== a.f) continue;
      const { who, l } = this.boards.pack(id);
      this.send(ws, { t: 'wb', b: id, who: this.boards.names(who), l });
    }
  },

  // 판 앞에 서거나(b) 물러난다(null)
  wbat(ws, a, msg) {
    const { b } = msg;
    if (b === null) {
      this.boards.leave(ws, a, ws);
      return;
    }
    if (!isBoard(b)) return;
    const near = this.boards.near(a, b);
    if (!near || !this.boards.allowed(a)) {
      this.boards.leave(ws, a, ws);
      this.send(ws, { t: 'wbat', id: a.id, b: null, no: near ? 'hidden' : 'far' });
      return;
    }
    if (a.d !== b) this.boards.live.delete(a.id);
    a.d = b;
    this.save(ws, a);
    this.broadcast({ t: 'wbat', id: a.id, b }, { floor: a.f, except: ws });
  },

  // 선 긋기. c 가 있으면 새 선, 없으면 긋던 선 n 을 잇는다. p 는 [x, y, dx, dy…]
  wbs(ws, a, msg) {
    const { b, n, c, w, p } = msg;
    const { boards } = this;
    if (!Number.isInteger(n)) return;
    const refuse = () => this.send(ws, { t: 'wbx', n });
    const board = a.d && boards.near(a, a.d) ? boards.get(a.d) : null;
    const points = board && Array.isArray(p) && p.length <= BATCH_NUMS ? board.fit(p) : null;
    if (!points) return refuse();
    if (c === undefined) {
      const now = boards.live.get(a.id);
      if (!now || now.n !== n || now.b !== a.d) return refuse();
      const { st } = now;
      if (st.gone) return; // 긋는 사이에 지워졌다
      if (st.p.length + points.length > STROKE_NUMS) return refuse();
      board.extend(st, points);
      boards.tell(a.d, { t: 'wbs', s: st.s, p }, ws);
    } else {
      if (b !== a.d || !isIndex(INKS, c, 1) || !isIndex(NIBS, w)) return refuse(); // RUB 는 INKS 바로 다음 번호
      if (this.tooMany(`strokes:${a.id}`, STROKES_PER_MIN) || !this.canSave(ws, a)) return refuse();
      const st = board.add({ by: a.id, c, w }, points);
      boards.live.set(a.id, { b, n, st });
      boards.tell(b, { t: 'wbs', s: st.s, id: a.id, c, w, p }, ws);
      this.send(ws, { t: 'wbk', b, n, s: st.s });
    }
    boards.grown(a.d);
  },

  // 내가 마지막에 그린 선 하나를 뺀다
  wbu(ws, a) {
    if (!a.d) return;
    const last = this.boards.get(a.d).lastOf(a.id);
    if (last) this.boards.remove(a.d, (st) => st === last);
  },

  // 전부 지우기. 남의 그림이 있으면 옆 사원 한 명이 좋다고 해야 하고, 아무도 없으면 하루 지난 그림만 지울 수 있다
  wbw(ws, a) {
    if (!a.d || !this.boards.near(a, a.d)) return;
    const b = a.d;
    const others = this.boards.get(b).list.filter((st) => st.by !== a.id);
    if (!others.length) {
      if (this.boards.get(b).list.length) this.boards.clear(b, a.id);
      return;
    }
    const fail = (message) => this.send(ws, { t: 'error', code: 'wipe', message });
    const drew = new Set(others.map((st) => st.by));
    const asked = [];
    for (const p of this.floorSet(a.f)) {
      if (p.a !== a && p.ws.readyState === 1 && (drew.has(p.a.id) || this.boards.near(p.a, b, ASK_REACH))) asked.push(p);
    }
    if (!asked.length) {
      if (others.every((st) => hourNow() - st.d >= OLD_HOURS)) this.boards.clear(b, a.id);
      else fail('다른 사원이 오늘 그린 그림이 있어요. 옆에 다른 사원이 있을 때 물어보고 지울 수 있어요.');
      return;
    }
    if (a.w && Date.now() - a.w.at < ASK_MS) return fail('이미 물어봤어요. 대답을 기다려 주세요.');
    a.w = { b, at: Date.now() };
    this.save(ws, a);
    for (const p of asked) this.send(p.ws, { t: 'wbq', b, id: a.id });
    this.send(ws, { t: 'wbq', b, id: a.id, n: asked.length });
  },

  // 전부 지우자는 말에 답한다. 먼저 온 답 하나로 끝난다
  wby(ws, a, msg) {
    const asker = this.neighbor(a, msg.from);
    const w = asker?.a.w;
    if (!w || w.b !== msg.b || Date.now() - w.at > ASK_MS) return;
    asker.a.w = null;
    this.save(asker.ws, asker.a);
    if (msg.ok === true) this.boards.clear(w.b, msg.from, a.id);
    else this.boards.tell(w.b, { t: 'wbn', id: msg.from, by: a.id });
  },

  /* ── 배포할 때 열려 있던 예전 화면(2층의 한 장만 안다) ── */
  board(ws, a) {
    if (a.f === BOARDS[FIRST].f) this.send(ws, { t: 'board', list: toOld(this.boards.get(FIRST)) });
  },

  draw(ws, a, msg) {
    const board = this.boards.get(FIRST);
    if (msg.p?.length > 200 || !this.boards.near(a, FIRST) || !this.boards.allowed(a) || !this.canSave(ws, a)) return;
    const q = fromOld(msg, board.W);
    if (!q) return;
    const st = board.add({ by: a.id, c: q.c, w: q.w }, q.abs);
    this.boards.tell(FIRST, { t: 'wbs', s: st.s, id: a.id, c: q.c, w: q.w, p: st.p }, ws);
    this.boards.grown(FIRST);
  },
};
