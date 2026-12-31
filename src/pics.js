// 문자로 보낸 사진. 한 장이 한 행이고, 그 대화의 두 사원만 받아 볼 수 있다. 말에는 [번호, 가로, 세로]만 남는다.
// 30일이 지나거나 자리가 모자라면 오래된 것부터 지운다. 관리자는 받은 사원이 신고한 사진만 본다.
import { LIMITS } from '../public/js/shared.js';

const DAY = 86_400_000;
const TTL = 30 * DAY;
// 저장소 900MB 를 트윗 그림(400MB까지), 문자 사진(240MB까지), 벽 화면 사진(14MB까지), 캐릭터 그림(나머지 246MB, 220명이면 한 사람 1.1MB)이 나눠 쓴다
const ALL_BYTES = 240_000_000;
const PER_MIN = 6;
const PER_DAY = 40;
export const PIC_BYTES = LIMITS.picBytes;
export const isPid = (v) => typeof v === 'string' && /^[a-z0-9]{16}$/.test(v);
export const side = (v) => (/^\d{1,4}$/.test(v) && +v >= 1 && +v <= 4000 ? +v : 0);

export class Pics {
  constructor(office) {
    this.o = office;
    this.bytes = null; // 모든 사진의 크기 합. null 이면 아직 안 셌다
  }

  migrate() {
    const { o } = this;
    // img 가 맨 뒤라서 나머지 칸만 읽을 때는 그림을 건너뛴다. 관리자가 지우면 img 만 비우고 행은 30일까지 남긴다. bad 는 신고한 이유
    o.rows(`CREATE TABLE IF NOT EXISTS pics (
      id TEXT PRIMARY KEY, a TEXT NOT NULL, b TEXT NOT NULL, by_id TEXT NOT NULL, at INTEGER NOT NULL, n INTEGER NOT NULL,
      bad TEXT NOT NULL DEFAULT '', img BLOB)`);
    o.rows('CREATE INDEX IF NOT EXISTS pics_at ON pics (at)');
    o.rows('DELETE FROM pics WHERE at < ?', Date.now() - TTL);
  }

  // 자리를 만든다. 새 사진이 들어갈 만큼만 오래된 것부터 지운다
  room(n) {
    this.bytes ??= this.o.row('SELECT COALESCE(SUM(n), 0) AS n FROM pics').n;
    let need = Math.max(this.bytes + n - ALL_BYTES, this.o.full() ? n : 0);
    while (need > 0) {
      const old = this.o.rows('SELECT id, n FROM pics WHERE n > 0 ORDER BY at LIMIT 5');
      if (!old.length) return false;
      this.o.rows('DELETE FROM pics WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(old.map((p) => p.id)));
      const freed = old.reduce((sum, p) => sum + p.n, 0);
      this.bytes -= freed;
      need -= freed;
    }
    return true;
  }

  add(id, from, to, img) {
    const [a, b] = from < to ? [from, to] : [to, from];
    this.o.rows('INSERT INTO pics (id, a, b, by_id, at, n, img) VALUES (?, ?, ?, ?, ?, ?, ?)', id, a, b, from, Date.now(), img.byteLength, img.buffer);
    this.bytes += img.byteLength;
  }

  // 대화에서 밀려났거나 둘 다 지운 말의 사진
  drop(ids) {
    if (!ids.length) return;
    this.o.rows('DELETE FROM pics WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(ids));
    this.bytes = null;
  }

  purge(user) {
    this.o.rows('DELETE FROM pics WHERE a = ? OR b = ?', user, user);
    this.bytes = null;
  }

  // 볼 수 있으면 그림, 아니면 까닭의 코드. 남의 대화는 없는 것과 같게 답한다
  get(id, me) {
    const p = this.o.row('SELECT p.a, p.b, p.by_id, p.img, u.hidden, u.banned FROM pics p JOIN users u ON u.id = p.by_id WHERE p.id = ?', id);
    if (!p || (p.a !== me && p.b !== me)) return 'pic_old';
    if (!p.img || (p.by_id !== me && (p.hidden || p.banned))) return 'pic_off';
    return p.img;
  }

  // 받은 사원만 신고할 수 있다. 신고한 사진은 관리자 화면에 나온다
  flag(id, by, me, reason) {
    if (!isPid(id)) return false;
    const p = this.o.row('SELECT a, b, by_id, bad FROM pics WHERE id = ?', id);
    if (!p || p.by_id !== by || (p.a !== me && p.b !== me)) return false;
    if (!p.bad) this.o.rows('UPDATE pics SET bad = ? WHERE id = ?', reason || '신고', id);
    return true;
  }

  // 관리자: 신고된 사진만
  reported() {
    return this.o.rows(`SELECT p.id, p.by_id AS by, u.name, u.hidden OR u.banned AS hidden, p.at, p.bad AS reason
      FROM pics p JOIN users u ON u.id = p.by_id WHERE p.bad <> '' AND p.n > 0 ORDER BY p.at DESC`)
      .map((p) => ({ ...p, hidden: Boolean(p.hidden) }));
  }

  image(id) {
    return this.o.row("SELECT img FROM pics WHERE id = ? AND bad <> ''", id)?.img || null;
  }

  // 관리자가 지웠다. 받은 사원에게는 지난 사진이 아니라 볼 수 없는 사진으로 보인다
  wipe(id) {
    this.o.rows('UPDATE pics SET img = NULL, n = 0 WHERE id = ?', id);
    this.bytes = null;
  }

  // 한 사람이 보내는 빠르기. 못 보내면 까닭
  refusal(me) {
    if (me.hidden) return '지금은 사진을 보낼 수 없어요.';
    if (this.o.tooMany(`pic:${me.id}`, PER_MIN)) return `사진은 1분에 ${PER_MIN}장까지 보낼 수 있어요. 잠시 뒤에 보내 주세요.`;
    if (this.o.tooMany(`pics:${me.id}`, PER_DAY, DAY)) return `사진은 하루에 ${PER_DAY}장까지 보낼 수 있어요. 내일 다시 보내 주세요.`;
    return null;
  }
}
