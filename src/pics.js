// 문자로 보낸 사진·동영상. 한 항목이 한 행이고, 그 대화의 두 사원만 받아 볼 수 있다.
// 말에는 사진 [번호, 가로, 세로] 또는 동영상 [번호, 가로, 세로, 'v', 길이(초)]만 남는다.
// 512KB를 넘는 동영상은 Durable Object SQLite 행 크기 제한을 피하기 위해 pic_chunks 에 나눠 저장한다.
// 30일이 지나거나 자리가 모자라면 오래된 것부터 지운다. 관리자는 받은 사원이 신고한 항목만 본다.
import { LIMITS } from '../public/js/shared.js';
import { isGid } from './texts.js';

const DAY = 86_400_000;
const TTL = 30 * DAY;
// 저장소 900MB 를 트윗 그림(400MB까지), 문자 미디어(240MB까지), 벽 화면 사진(14MB까지), 캐릭터 그림(나머지 246MB)이 나눠 쓴다
const ALL_BYTES = 240_000_000;
const CHUNK_BYTES = 512 * 1024;
const PER_MIN = 6;
const PER_DAY = 40;
const VID_PER_MIN = 3;
const VID_PER_DAY = 15;
export const PIC_BYTES = LIMITS.picBytes;
export const VIDEO_BYTES = LIMITS.videoBytes;
export const isPid = (v) => typeof v === 'string' && /^[a-z0-9]{16}$/.test(v);
export const side = (v) => (/^\d{1,4}$/.test(v) && +v >= 1 && +v <= 4000 ? +v : 0);
export const durOf = (v) => (/^\d{1,3}$/.test(v) && +v >= 1 && +v <= 300 ? +v : 0);

export class Pics {
  constructor(office) {
    this.o = office;
    this.bytes = null; // 모든 문자 사진·동영상의 크기 합. null 이면 아직 안 셌다
  }

  migrate() {
    const { o } = this;
    // img 가 맨 뒤라서 나머지 칸만 읽을 때는 그림을 건너뛴다. 관리자가 지우면 img 와 조각을 비우고 n=0 으로 행만 30일까지 남긴다.
    o.rows(`CREATE TABLE IF NOT EXISTS pics (
      id TEXT PRIMARY KEY, a TEXT NOT NULL, b TEXT NOT NULL, by_id TEXT NOT NULL, at INTEGER NOT NULL, n INTEGER NOT NULL,
      bad TEXT NOT NULL DEFAULT '', mime TEXT NOT NULL DEFAULT 'image/jpeg', img BLOB)`);
    if (!o.rows('PRAGMA table_info(pics)').some((c) => c.name === 'mime')) {
      o.rows("ALTER TABLE pics ADD COLUMN mime TEXT NOT NULL DEFAULT 'image/jpeg'");
    }
    o.rows(`CREATE TABLE IF NOT EXISTS pic_chunks (
      id TEXT NOT NULL, seq INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (id, seq)) WITHOUT ROWID`);
    o.rows('CREATE INDEX IF NOT EXISTS pics_at ON pics (at)');
    o.rows('DELETE FROM pics WHERE at < ?', Date.now() - TTL);
    o.rows('DELETE FROM pic_chunks WHERE id NOT IN (SELECT id FROM pics WHERE n > 0)');
  }

  // 자리를 만든다. 새 항목이 들어갈 만큼만 오래된 것부터 지운다
  room(n) {
    this.bytes ??= this.o.row('SELECT COALESCE(SUM(n), 0) AS n FROM pics').n;
    let need = Math.max(this.bytes + n - ALL_BYTES, this.o.full() ? n : 0);
    while (need > 0) {
      const old = this.o.rows('SELECT id, n FROM pics WHERE n > 0 ORDER BY at LIMIT 5');
      if (!old.length) return false;
      const ids = JSON.stringify(old.map((p) => p.id));
      this.o.rows('DELETE FROM pic_chunks WHERE id IN (SELECT value FROM json_each(?))', ids);
      this.o.rows('DELETE FROM pics WHERE id IN (SELECT value FROM json_each(?))', ids);
      const freed = old.reduce((sum, p) => sum + p.n, 0);
      this.bytes -= freed;
      need -= freed;
    }
    return true;
  }

  add(id, from, to, img, mime = 'image/jpeg') {
    const [a, b] = isGid(to) ? [to, ''] : from < to ? [from, to] : [to, from];
    const size = img.byteLength;
    const inline = mime === 'image/jpeg' && size <= CHUNK_BYTES;
    const buf = inline ? img.buffer.slice(img.byteOffset, img.byteOffset + size) : null;
    this.o.rows(
      'INSERT INTO pics (id, a, b, by_id, at, n, mime, img) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      id, a, b, from, Date.now(), size, mime, buf,
    );
    if (!inline) {
      for (let off = 0, seq = 0; off < size; off += CHUNK_BYTES, seq += 1) {
        const end = Math.min(off + CHUNK_BYTES, size);
        const chunk = img.buffer.slice(img.byteOffset + off, img.byteOffset + end);
        this.o.rows('INSERT INTO pic_chunks (id, seq, data) VALUES (?, ?, ?)', id, seq, chunk);
      }
    }
    if (this.bytes !== null) this.bytes += size;
  }

  loadBytes(id, img, n) {
    if (img) return img;
    if (!n) return null;
    const rows = this.o.rows('SELECT data FROM pic_chunks WHERE id = ? ORDER BY seq', id);
    if (!rows.length) return null;
    let total = 0;
    const parts = rows.map((r) => {
      const u = new Uint8Array(r.data);
      total += u.byteLength;
      return u;
    });
    const out = new Uint8Array(total);
    let off = 0;
    for (const u of parts) {
      out.set(u, off);
      off += u.byteLength;
    }
    return out;
  }

  // 대화에서 밀려났거나 둘 다 지운 말의 사진·동영상
  drop(ids) {
    if (!ids.length) return;
    const list = JSON.stringify(ids);
    this.o.rows('DELETE FROM pic_chunks WHERE id IN (SELECT value FROM json_each(?))', list);
    this.o.rows('DELETE FROM pics WHERE id IN (SELECT value FROM json_each(?))', list);
    this.bytes = null;
  }

  purge(user) {
    this.o.rows('DELETE FROM pic_chunks WHERE id IN (SELECT id FROM pics WHERE a = ? OR b = ?)', user, user);
    this.o.rows('DELETE FROM pics WHERE a = ? OR b = ?', user, user);
    this.bytes = null;
  }

  // 볼 수 있으면 { buf, mime }, 아니면 까닭의 코드. 남의 대화는 없는 것과 같게 답한다
  get(id, me) {
    const p = this.o.row('SELECT p.a, p.b, p.by_id, p.n, p.mime, p.img, u.hidden, u.banned FROM pics p JOIN users u ON u.id = p.by_id WHERE p.id = ?', id);
    const allowed = p && (isGid(p.a) ? this.o.texts.isMember(p.a, me) : (p.a === me || p.b === me));
    if (!allowed) return 'pic_old';
    if (!p.n || (p.by_id !== me && (p.hidden || p.banned))) return 'pic_off';
    const buf = this.loadBytes(id, p.img, p.n);
    if (!buf) return 'pic_off';
    return { buf, mime: p.mime || 'image/jpeg' };
  }

  // 받은 사원만 신고할 수 있다. 신고한 항목은 관리자 화면에 나온다
  flag(id, by, me, reason) {
    if (!isPid(id)) return false;
    const p = this.o.row('SELECT a, b, by_id, bad FROM pics WHERE id = ?', id);
    const allowed = p && p.by_id === by && (isGid(p.a) ? this.o.texts.isMember(p.a, me) : (p.a === me || p.b === me));
    if (!allowed) return false;
    if (!p.bad) this.o.rows('UPDATE pics SET bad = ? WHERE id = ?', reason || '신고', id);
    return true;
  }

  // 관리자: 신고된 사진·동영상만
  reported() {
    return this.o.rows(`SELECT p.id, p.by_id AS by, u.name, u.hidden OR u.banned AS hidden, p.at, p.bad AS reason, p.mime
      FROM pics p JOIN users u ON u.id = p.by_id WHERE p.bad <> '' AND p.n > 0 ORDER BY p.at DESC`)
      .map((p) => ({ ...p, hidden: Boolean(p.hidden) }));
  }

  image(id) {
    const p = this.o.row("SELECT n, mime, img FROM pics WHERE id = ? AND bad <> ''", id);
    if (!p?.n) return null;
    const buf = this.loadBytes(id, p.img, p.n);
    return buf ? { buf, mime: p.mime || 'image/jpeg' } : null;
  }

  // 관리자가 지웠다. 받은 사원에게는 지난 항목이 아니라 볼 수 없는 항목으로 보인다
  wipe(id) {
    this.o.rows('DELETE FROM pic_chunks WHERE id = ?', id);
    this.o.rows('UPDATE pics SET img = NULL, n = 0 WHERE id = ?', id);
    this.bytes = null;
  }

  // 한 사람이 보내는 빠르기. 못 보내면 까닭
  refusal(me, isVideo = false) {
    if (me.hidden) return isVideo ? '지금은 동영상을 보낼 수 없어요.' : '지금은 사진을 보낼 수 없어요.';
    if (isVideo) {
      if (this.o.tooMany(`vid:${me.id}`, VID_PER_MIN)) return `동영상은 1분에 ${VID_PER_MIN}개까지 보낼 수 있어요. 잠시 뒤에 보내 주세요.`;
      if (this.o.tooMany(`vids:${me.id}`, VID_PER_DAY, DAY)) return `동영상은 하루에 ${VID_PER_DAY}개까지 보낼 수 있어요. 내일 다시 보내 주세요.`;
    }
    if (this.o.tooMany(`pic:${me.id}`, PER_MIN)) return `사진은 1분에 ${PER_MIN}장까지 보낼 수 있어요. 잠시 뒤에 보내 주세요.`;
    if (this.o.tooMany(`pics:${me.id}`, PER_DAY, DAY)) return `사진은 하루에 ${PER_DAY}장까지 보낼 수 있어요. 내일 다시 보내 주세요.`;
    return null;
  }
}
