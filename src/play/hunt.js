// 보물찾기. 날마다 다섯 개가 숨는다. 어디인지는 날짜로 정해져서(spots.js) 서버와 화면이 같은 자리를 안다.
// 오늘 것은 메모리에 두고, 하나 찾을 때마다 그 사원의 행 하나를 고쳐 쓴다. 저장할 수 없는 날에는 메모리에만 남는다.
import { ALL, spotsOf } from '../../public/js/play/spots.js';
import { kst } from '../../public/js/time.js';

const DAY = 86_400_000;
const NEAR_CM = 250;
const TALL_CM = 220; // 책상 위에 있어도 같은 층이면 된다
const TOP = 3;

export class Hunt {
  static rates = { hunt: [6, 5000] };

  constructor(play) {
    this.o = play.o;
    this.day = '';
    this.found = null; // {사원: {mask, at 다 찾은 때}} 오늘 하나라도 찾은 사원. null 이면 아직 안 읽었다
    this.swept = false; // 지난 날의 행을 지웠나
    this.doneCache = null;
  }

  invalidateDone() {
    this.doneCache = null;
  }

  migrate() {
    this.o.rows('CREATE TABLE IF NOT EXISTS hunt (user_id TEXT PRIMARY KEY, day TEXT NOT NULL, mask INTEGER NOT NULL, done_at INTEGER) WITHOUT ROWID');
  }

  forget(id) {
    this.found?.delete(id);
    this.doneCache = null;
    this.o.rows('DELETE FROM hunt WHERE user_id = ?', id);
  }

  today() {
    const day = kst().date;
    if (this.day !== day) {
      this.day = day;
      this.found = null;
      this.swept = false;
      this.doneCache = null;
    }
    this.found ??= new Map(this.o.rows('SELECT user_id, mask, done_at FROM hunt WHERE day = ?', day).map((r) => [r.user_id, { mask: r.mask, at: r.done_at }]));
    return this.found;
  }

  // 다 찾은 사원들. 가려졌거나 차단됐거나 퇴사한 사원은 빠진다
  done() {
    this.today();
    if (this.doneCache) return this.doneCache;
    const all = [...this.found].filter(([, f]) => f.at).sort((a, b) => a[1].at - b[1].at);
    if (!all.length) return (this.doneCache = { n: 0, top: [] });
    let seen;
    if (typeof this.o.userById === 'function') {
      seen = [];
      for (const [id] of all) {
        const u = this.o.userById(id);
        if (u && !u.hidden && !u.banned) seen.push([id, u.name]);
      }
    } else {
      const names = new Map(this.o.rows(
        'SELECT id, name FROM users WHERE hidden = 0 AND banned = 0 AND id IN (SELECT value FROM json_each(?))',
        JSON.stringify(all.map(([id]) => id)),
      ).map((u) => [u.id, u.name]));
      seen = all.filter(([id]) => names.has(id)).map(([id]) => [id, names.get(id)]);
    }
    return (this.doneCache = { n: seen.length, top: seen.slice(0, TOP).map(([id, name]) => ({ id, name })) });
  }

  // left: 새 날까지 남은 시간(ms). 화면의 시계가 틀려도 그때 맞춰 다시 묻는다
  state(ws, a) {
    const mask = this.today().get(a.id)?.mask || 0;
    return { day: this.day, mask, ...this.done(), left: DAY - ((Date.now() + 9 * 3_600_000) % DAY) };
  }

  // {t:'hunt', n, d} d 날의 n 번째를 주웠다 | {t:'hunt'} 지금은 어떤지
  hunt(ws, a, msg) {
    const all = this.today();
    const tell = (more) => this.o.send(ws, { t: 'hunt', ...this.state(ws, a), ...more });
    const spot = msg.d === this.day && Number.isInteger(msg.n) ? spotsOf(this.day)[msg.n] : null;
    if (!spot) {
      tell({});
      return;
    }
    const was = all.get(a.id)?.mask || 0;
    const bit = 1 << msg.n;
    if (was & bit) {
      tell({});
      return;
    }
    if (a.f !== spot.f || Math.hypot(a.x - spot.x, a.y - spot.y) > NEAR_CM || Math.abs((a.z || 0) - spot.z) > TALL_CM) {
      this.o.send(ws, { t: 'hunt', no: msg.n });
      return;
    }
    const mine = { mask: was | bit, at: (was | bit) === ALL ? Date.now() : null };
    all.set(a.id, mine);
    if (mine.at) this.doneCache = null;
    this.save(a, mine);
    tell({ got: msg.n });
  }

  save(a, { mask, at }) {
    if (!this.o.canSave(null, a)) return;
    if (!this.swept) this.o.rows('DELETE FROM hunt WHERE day <> ?', this.day);
    this.swept = true;
    this.o.rows(
      'INSERT INTO hunt (user_id, day, mask, done_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET day = excluded.day, mask = excluded.mask, done_at = excluded.done_at',
      a.id, this.day, mask, at,
    );
  }
}
