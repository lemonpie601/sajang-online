// 로그인한 기기끼리 맞추는 기록: 근무일지와 명함첩(이 저장소의 records), 사진첩(사원마다 따로 있는 box.js).
// 아이디를 만든 사원의 것만 받고, 본인의 토큰으로만 꺼낼 수 있다. 관리자 화면에도 내용은 나오지 않는다.
// 합치는 일은 화면(public/js/records.js)이 한다. 서버는 판번호(v)가 맞을 때만 받아서, 못 본 판을 덮어쓰지 않게 한다.
import { ALBUM } from '../public/js/shared.js';

const LOG_CHARS = 40_000;
const CARDS_CHARS = 1_000_000;
const CARDS = 300;
const PUSHES = 20; // 기억해 두는 저장의 이름표. 답을 못 받은 기기가 제 것이 들어갔는지 안다
// 모든 사원의 사진첩을 합친 크기. 무료 플랜은 계정 하나에 5GB 이고 사옥이 1GB 까지 쓴다
const ALBUMS_ALL = 3_000_000_000;

const plain = (v) => v && typeof v === 'object' && !Array.isArray(v);

export class Records {
  constructor(office) {
    this.o = office;
    this.bytes = null; // 모든 사진첩의 크기 합. null 이면 아직 안 셌다
    this.works = undefined;
    this.dead = false; // 비우다 만 사진첩이 있나
    this.vers = new Map(); // {user_id: [records v, boxes v]}
  }

  migrate() {
    const { o } = this;
    o.rows(`CREATE TABLE IF NOT EXISTS records (
      user_id TEXT PRIMARY KEY, v INTEGER NOT NULL, ids TEXT NOT NULL, at INTEGER NOT NULL, log TEXT NOT NULL, cards TEXT NOT NULL)`);
    o.rows('CREATE TABLE IF NOT EXISTS boxes (user_id TEXT PRIMARY KEY, v INTEGER NOT NULL, n INTEGER NOT NULL, bytes INTEGER NOT NULL, dead INTEGER NOT NULL DEFAULT 0)');
    this.dead = Boolean(o.row('SELECT 1 AS x FROM boxes WHERE dead = 1'));
  }

  box(user) {
    const { BOX } = this.o.env;
    return BOX.get(BOX.idFromName(user));
  }

  // 이 서버에서 사진첩까지 쓸 수 있나. 켜진 뒤 한 번만 물어본다
  async able() {
    if (this.works === undefined) {
      try {
        this.works = Boolean(this.o.env.BOX) && await this.box('ping').ping();
      } catch (err) {
        console.error(err);
        this.works = false;
      }
    }
    return this.works;
  }

  // 지금의 판번호 [근무일지와 명함첩, 사진첩]. 아직 없으면 0
  versions(user) {
    let v = this.vers.get(user);
    if (!v) {
      if (this.vers.size > 3000) {
        let drop = this.vers.size - 2500;
        for (const k of this.vers.keys()) {
          this.vers.delete(k);
          if ((drop -= 1) <= 0) break;
        }
      }
      v = [
        this.o.row('SELECT v FROM records WHERE user_id = ?', user)?.v || 0,
        this.o.row('SELECT v FROM boxes WHERE user_id = ?', user)?.v || 0,
      ];
      this.vers.set(user, v);
    }
    return v;
  }

  get(user, seen) {
    const r = this.o.row('SELECT v, ids, log, cards FROM records WHERE user_id = ?', user);
    if (!r || String(r.v) === seen) return { v: r?.v || 0, same: true };
    return { v: r.v, ids: r.ids.split(' '), log: JSON.parse(r.log), cards: JSON.parse(r.cards) };
  }

  // 넣은 뒤의 판번호. 안 되면 까닭의 코드. 안 보낸 쪽은 그대로 둔다
  put(user, { v, id, log, cards }) {
    if (!Number.isInteger(v) || typeof id !== 'string' || !/^[a-z0-9]{6,20}$/.test(id)) return 'bad_request';
    if (log !== undefined && !(plain(log) && /^\d{4}-\d\d-\d\d$/.test(log.date))) return 'bad_request';
    if (cards !== undefined && !(Array.isArray(cards) && cards.length <= CARDS && cards.every((c) => plain(c) && typeof c.id === 'string'))) return 'bad_request';
    const had = this.o.row('SELECT v, ids FROM records WHERE user_id = ?', user);
    if ((had?.v || 0) !== v) return 'records_old';
    const [l, c] = [log, cards].map((x) => (x === undefined ? null : JSON.stringify(x)));
    if (l?.length > LOG_CHARS || c?.length > CARDS_CHARS) return 'too_large';
    const ids = [id, ...(had?.ids.split(' ') || [])].slice(0, PUSHES).join(' ');
    if (had) this.o.rows('UPDATE records SET v = ?, ids = ?, at = ?, log = COALESCE(?, log), cards = COALESCE(?, cards) WHERE user_id = ?', v + 1, ids, Date.now(), l, c, user);
    else this.o.rows('INSERT INTO records (user_id, v, ids, at, log, cards) VALUES (?, ?, ?, ?, ?, ?)', user, 1, ids, Date.now(), l || '{}', c || '[]');
    const cached = this.vers.get(user);
    if (cached) cached[0] = v + 1;
    return { v: v + 1 };
  }

  // ---------- 사진첩 ----------

  async index(user, seen) {
    const b = this.o.row('SELECT v FROM boxes WHERE user_id = ?', user);
    if (!b || String(b.v) === seen) return { v: b?.v || 0, same: true };
    const { w, ...rest } = await this.box(user).index();
    this.o.count(w);
    return { v: b.v, ...rest };
  }

  room(size) {
    this.bytes ??= this.o.row('SELECT COALESCE(SUM(bytes), 0) AS n FROM boxes').n;
    return this.bytes + size <= ALBUMS_ALL;
  }

  async add(user, items) {
    // 줄을 먼저 만들어 둔다. 중간에 꺼져도 이 사원의 사진첩이 있다는 것을 안다
    this.o.rows('INSERT OR IGNORE INTO boxes (user_id, v, n, bytes) VALUES (?, 0, 0, 0)', user);
    const r = await this.box(user).put(items, ALBUM.max);
    return { v: this.note(user, r), took: r.took };
  }

  async drop(user, ats) {
    this.o.rows('INSERT OR IGNORE INTO boxes (user_id, v, n, bytes) VALUES (?, 0, 0, 0)', user);
    return { v: this.note(user, await this.box(user).drop(ats)) };
  }

  // 사진첩이 답한 장수와 크기를 적고 판번호를 올린다. 기다리는 사이에 퇴사했으면 사진첩을 비운다
  note(user, { n, bytes, w }) {
    this.o.count(w);
    this.bytes = null;
    const b = this.o.row('UPDATE boxes SET v = v + 1, n = ?, bytes = ? WHERE user_id = ? AND dead = 0 RETURNING v', n, bytes, user);
    if (b) {
      const cached = this.vers.get(user);
      if (cached) cached[1] = b.v;
      return b.v;
    }
    this.vers.delete(user);
    this.o.rows('INSERT INTO boxes (user_id, v, n, bytes, dead) VALUES (?, 0, 0, 0, 1) ON CONFLICT (user_id) DO UPDATE SET dead = 1', user);
    this.bury();
    return 0;
  }

  async photos(user, ats) {
    return this.o.row('SELECT 1 AS x FROM boxes WHERE user_id = ? AND dead = 0', user) ? this.box(user).get(ats) : [];
  }

  // 모든 사진첩의 크기. 관리자 화면의 사용량에만 쓴다
  stored() {
    return this.o.row('SELECT COALESCE(SUM(bytes), 0) AS n FROM boxes').n;
  }

  purge(user) {
    this.vers.delete(user);
    this.o.rows('DELETE FROM records WHERE user_id = ?', user);
    if (this.o.rows('UPDATE boxes SET dead = 1, n = 0, bytes = 0 WHERE user_id = ? RETURNING 1 AS x', user).length) this.bury();
  }

  // 퇴사한 사원의 사진첩을 비운다. 못 비우면 표시를 남겨 두고 다음 알람 때 다시 한다
  bury() {
    this.dead = true;
    this.bytes = null;
    this.o.ctx.waitUntil(this.sweep());
  }

  async sweep() {
    if (!this.dead || this.sweeping) return;
    this.sweeping = true;
    try {
      for (let b; (b = this.o.row('SELECT user_id FROM boxes WHERE dead = 1'));) {
        await this.box(b.user_id).wipe();
        this.o.rows('DELETE FROM boxes WHERE user_id = ? AND dead = 1', b.user_id);
      }
      this.dead = false;
    } catch (err) {
      console.error(err);
    } finally {
      this.sweeping = false;
    }
  }
}
