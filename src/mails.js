// 사내 메일. 사원끼리 제목과 본문을 주고받는다(진짜 전자우편과는 상관없다). 한 통이 한 행이고, 받은 쪽과 보낸 쪽이 따로 지운다.
// 관리자에게는 받은 사원이 신고한 메일만 보인다. 나머지는 관리자도 볼 수 없다.
import { LIMITS } from '../public/js/shared.js';
import { clean, cleanLines } from './text.js';

export const MAIL_RATES = { mails: [5, 5000], mailo: [10, 5000], mail: [6, 10_000], mailx: [10, 5000] };
const LINES = 40;
const GIST = 60; // 목록에 보이는 본문의 앞부분
const IN_KEPT = 50; // 한 사원에게 남기는 받은 메일
const OUT_KEPT = 30; // 보낸 메일
const HOUR = 3_600_000;
const DAY = 86_400_000;
const TTL_DAYS = 60;
const GAP = 10_000;
const PER_DAY = 30;
const COLD = 10; // 답장을 한 번도 안 준 상대에게는 한 시간에 이 사람 수까지
// f 에 더해 적는 것. 받은 쪽이 읽었다, 받은 쪽이 지웠다, 보낸 쪽이 지웠다
const READ = 1;
const IN_GONE = 2;
const OUT_GONE = 4;
const gist = (m) => Array.from(m).slice(0, GIST).join('').replace(/\n/g, ' ');

export class Mails {
  constructor(office) {
    this.o = office;
    this.last = 0; // 마지막 메일의 번호. 번호가 곧 보낸 때라서 겹치지 않게 한다
    this.read = new Set(); // 하루 쓰기 한도를 넘은 뒤에 읽은 메일. 서버가 깨어 있는 동안만 기억한다
  }

  // 쓰는 행을 아끼려고 받은 사원을 열쇠 앞에 두어 색인 하나를 던다. 보내는 데 2행이다(mails_bad 에는 신고된 것만 들어간다).
  // 본문이 맨 뒤라서 나머지 칸만 읽을 때는 건너뛴다
  migrate() {
    const { o } = this;
    o.rows(`CREATE TABLE IF NOT EXISTS mails (
      to_id TEXT NOT NULL, n INTEGER NOT NULL, by_id TEXT NOT NULL, f INTEGER NOT NULL DEFAULT 0, bad TEXT NOT NULL DEFAULT '',
      k TEXT NOT NULL, m TEXT NOT NULL, PRIMARY KEY (to_id, n)) WITHOUT ROWID`);
    o.rows('CREATE INDEX IF NOT EXISTS mails_by ON mails (by_id, n)');
    o.rows("CREATE INDEX IF NOT EXISTS mails_bad ON mails (n) WHERE bad <> ''");
    // 잠들었다 깰 때마다 표를 다 훑지 않게 하루에 한 번만 치운다
    const day = String(Math.floor(Date.now() / DAY));
    if (o.row("SELECT v FROM meta WHERE k = 'mails'")?.v === day) return;
    o.rows('DELETE FROM mails WHERE n < ?', Date.now() - TTL_DAYS * DAY);
    o.rows("INSERT OR REPLACE INTO meta (k, v) VALUES ('mails', ?)", day);
  }

  // 받은 메일 [{n, who: 보낸 사원, f, k, g}], 새것부터. 가려지거나 차단된 사원의 것은 빠지지만 남아 있어 되돌리면 다시 나온다
  received(id) {
    return this.o.rows(
      `SELECT m.n, m.by_id AS who, m.f, m.k, substr(m.m, 1, ?) AS g FROM mails m JOIN users u ON u.id = m.by_id
       WHERE m.to_id = ? AND (m.f & ?) = 0 AND u.hidden = 0 AND u.banned = 0 ORDER BY m.n DESC`, GIST, id, IN_GONE,
    );
  }

  sent(id) {
    return this.o.rows(
      'SELECT n, to_id AS who, f, k, substr(m, 1, ?) AS g FROM mails WHERE by_id = ? AND (f & ?) = 0 ORDER BY n DESC', GIST, id, OUT_GONE,
    );
  }

  isRead({ n, f }) {
    return Boolean(f & READ) || this.read.has(n);
  }

  unread(id) {
    return this.o.rows(
      `SELECT m.n, m.f FROM mails m JOIN users u ON u.id = m.by_id
       WHERE m.to_id = ? AND (m.f & ?) = 0 AND u.hidden = 0 AND u.banned = 0`, id, READ | IN_GONE,
    ).filter((x) => !this.isRead(x)).length;
  }

  // 내 쪽에 남아 있는 메일 한 통. side 는 내가 지울 때 적는 것, off 는 가려지거나 차단된 사원이 보낸 것. 없거나 내 것이 아니면 null
  find(id, n) {
    const got = this.o.row('SELECT m.*, (u.hidden OR u.banned) AS off FROM mails m JOIN users u ON u.id = m.by_id WHERE m.to_id = ? AND m.n = ?', id, n);
    if (got && !(got.f & IN_GONE)) return { ...got, side: IN_GONE, off: Boolean(got.off) };
    const mine = this.o.row('SELECT * FROM mails WHERE by_id = ? AND n = ?', id, n);
    return mine && !(mine.f & OUT_GONE) ? { ...mine, side: OUT_GONE, off: false } : null;
  }

  // 받은 사원이 열었다. 처음이면 보낸 사원에게 알린다
  seen(x) {
    if (this.isRead(x)) return;
    if (this.o.canSave()) this.o.rows('UPDATE mails SET f = f | ? WHERE to_id = ? AND n = ?', READ, x.to_id, x.n);
    else this.read.add(x.n);
    if (!(x.f & OUT_GONE)) this.o.texts.tell(x.by_id, { t: 'mailr', id: x.n });
  }

  // 한쪽에서만 지운다. 다른 쪽도 이미 지웠으면 행을 없앤다
  drop(list, side) {
    for (const { to_id, n, f } of list) {
      if (f & (IN_GONE | OUT_GONE) & ~side) this.o.rows('DELETE FROM mails WHERE to_id = ? AND n = ?', to_id, n);
      else this.o.rows('UPDATE mails SET f = f | ? WHERE to_id = ? AND n = ?', side, to_id, n);
    }
  }

  // 못 보내는 까닭. 보낼 수 있으면 null. 횟수는 다른 까닭이 없을 때만 센다
  refusal(a, to, k, m) {
    const { o } = this;
    if (!o.boards.allowed(a)) return '지금은 메일을 보낼 수 없어요.'; // 가려진 사원
    if (!k || !m) return '제목과 내용을 모두 적어 주세요.';
    if (to === a.id) return '나에게는 메일을 보낼 수 없어요. 받는 사원을 골라 주세요.';
    const user = typeof to === 'string' ? o.row('SELECT banned FROM users WHERE id = ?', to) : null;
    if (!user) return '퇴사했거나 없는 사원이에요. 받는 사원을 다시 골라 주세요.';
    if (user.banned) return '지금은 메일을 받을 수 없는 사원이에요.';
    if (!o.canSave()) return '오늘은 메일을 더 보낼 수 없어요. 오전 9시가 지나면 다시 돼요.';
    if (this.crowded(a.id, to)) return `답장이 없는 새 상대에게는 한 시간에 ${COLD}명까지 보낼 수 있어요. 조금 뒤에 보내 주세요.`;
    const last = `mail:${a.id}`; // 다시 접속해도 이어서 센다
    if (o.tooMany(last, 1, GAP)) return `메일은 ${GAP / 1000}초에 한 통 보낼 수 있어요. 조금 뒤에 보내 주세요.`;
    if (o.tooMany(`mails:${a.id}`, PER_DAY, DAY)) {
      o.hits.delete(last); // 다음에도 10초가 아니라 하루 한도라고 알려 주려고
      return `메일은 하루에 ${PER_DAY}통까지 보낼 수 있어요. 내일 다시 보내 주세요.`;
    }
    return null;
  }

  // 답장을 한 번도 안 준 상대가 한 시간 동안 꽉 찼고 to 도 새 상대인가. 남아 있는 메일로 세므로 잠들었다 깨도 이어진다
  crowded(id, to) {
    const cold = this.o.rows(
      `SELECT DISTINCT to_id FROM mails m WHERE by_id = ? AND n > ?
       AND NOT EXISTS (SELECT 1 FROM mails r WHERE r.to_id = m.by_id AND r.by_id = m.to_id)`, id, Date.now() - HOUR,
    );
    return cold.length >= COLD && !cold.some((x) => x.to_id === to) && !this.o.row('SELECT 1 AS x FROM mails WHERE to_id = ? AND by_id = ? LIMIT 1', id, to);
  }

  add(from, to, k, m) {
    const n = this.last = Math.max(Date.now(), this.last + 1);
    this.o.rows('INSERT INTO mails (to_id, n, by_id, k, m) VALUES (?, ?, ?, ?, ?)', to, n, from, k, m);
    // 넘치는 옛 메일은 넘친 쪽에서만 사라진다
    for (const [who, id, side, kept] of [['to_id', to, IN_GONE, IN_KEPT], ['by_id', from, OUT_GONE, OUT_KEPT]]) {
      this.drop(this.o.rows(`SELECT to_id, n, f FROM mails WHERE ${who} = ? AND (f & ?) = 0 ORDER BY n DESC LIMIT -1 OFFSET ?`, id, side, kept), side);
    }
    return n;
  }

  // 받은 사원만 신고할 수 있다. 신고한 메일은 관리자 화면에 나온다. 사유에 적을 제목을 준다
  flag(n, by, me, reason) {
    const x = Number.isInteger(n) ? this.o.row('SELECT k, bad FROM mails WHERE to_id = ? AND n = ? AND by_id = ?', me, n, by) : null;
    if (!x) return null;
    if (!x.bad) this.o.rows('UPDATE mails SET bad = ? WHERE to_id = ? AND n = ?', reason || '신고', me, n);
    return x.k;
  }

  // 관리자: 신고된 메일만
  reported() {
    return this.o.rows(`SELECT m.n, m.k, m.m, m.bad, m.by_id, s.name AS by_name, m.to_id, r.name AS to_name
      FROM mails m JOIN users s ON s.id = m.by_id JOIN users r ON r.id = m.to_id WHERE m.bad <> '' ORDER BY m.n DESC`)
      .map((x) => ({ id: x.n, k: x.k, m: x.m, at: x.n, from: { id: x.by_id, name: x.by_name }, to: { id: x.to_id, name: x.to_name }, reason: x.bad }));
  }

  // 관리자가 지웠다. 양쪽에서 사라진다. 신고되지 않은 메일은 관리자도 지울 수 없다
  wipe(n) {
    for (const { to_id, by_id, f } of this.o.rows("SELECT to_id, by_id, f FROM mails WHERE bad <> '' AND n = ?", n)) {
      this.o.rows('DELETE FROM mails WHERE to_id = ? AND n = ?', to_id, n);
      if (!(f & IN_GONE)) this.o.texts.tell(to_id, { t: 'mailx', ids: [n] });
      if (!(f & OUT_GONE)) this.o.texts.tell(by_id, { t: 'mailx', ids: [n] });
    }
  }

  // 퇴사한 사원이 주고받은 메일은 상대 쪽에서도 없앤다
  purge(id) {
    const left = new Map(); // {상대: [그쪽에 남아 있던 메일]}
    for (const { to_id, by_id, n, f } of this.o.rows('SELECT to_id, by_id, n, f FROM mails WHERE to_id = ? OR by_id = ?', id, id)) {
      const [other, gone] = to_id === id ? [by_id, OUT_GONE] : [to_id, IN_GONE];
      if (!(f & gone)) left.set(other, [...(left.get(other) || []), n]);
    }
    this.o.rows('DELETE FROM mails WHERE to_id = ? OR by_id = ?', id, id);
    for (const [other, ids] of left) this.o.texts.tell(other, { t: 'mailx', ids });
  }
}

export const MAIL_HANDLERS = {
  // 받은 메일과 보낸 메일의 목록
  mails(ws, a) {
    const { mails } = this;
    const [got, sent] = [mails.received(a.id), mails.sent(a.id)];
    const all = this.profilesOf([...got, ...sent].map((x) => x.who));
    const dress = (list) => list.filter((x) => all.has(x.who))
      .map((x) => ({ id: x.n, p: all.get(x.who), k: x.k, g: gist(x.g), at: x.n, r: mails.isRead(x) ? 1 : 0 }));
    this.send(ws, { t: 'mails', in: dress(got), out: dress(sent) });
  },

  // 한 통을 연다. 받은 사원이 연 것이 곧 읽은 것이다
  mailo(ws, a, msg) {
    const { id } = msg;
    if (!Number.isInteger(id)) return;
    const x = this.mails.find(a.id, id);
    if (!x || x.off) return this.send(ws, { t: 'mailx', ids: [id] }); // 그사이 없어진 메일은 목록에서도 빠지게
    this.send(ws, { t: 'mailo', id, m: x.m });
    if (x.to_id === a.id) this.mails.seen(x);
  },

  // q 는 화면이 붙인 번호. 보냈을 때도 거절할 때도 그대로 돌려줘서 쓰던 메일을 비울지 남길지 알게 한다
  mail(ws, a, msg) {
    const { to } = msg;
    const q = Number.isInteger(msg.q) ? { q: msg.q } : {};
    const k = clean(msg.k, LIMITS.mailTitle);
    const m = cleanLines(msg.m, LIMITS.mail, LINES);
    const message = this.mails.refusal(a, to, k, m);
    if (message) return this.send(ws, { t: 'error', code: 'mail', message, ...q });
    const id = this.mails.add(a.id, to, k, m);
    this.send(ws, { t: 'mail', me: 1, id, p: this.profile(to), k, m, at: id, ...q });
    this.texts.tell(to, { t: 'mail', me: 0, id, p: this.profile(a.id), k, g: gist(m), at: id });
  },

  // 내 쪽에서만 지운다
  mailx(ws, a, msg) {
    const { id } = msg;
    if (!Number.isInteger(id)) return;
    const x = this.mails.find(a.id, id);
    if (x) this.mails.drop([x], x.side);
    this.send(ws, { t: 'mailx', ids: [id] });
  },
};
