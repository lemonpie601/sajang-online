// 사내 SNS '사옥피드': 사진(필터·위치 태그 포함)과 짧은 글, 하트, 댓글을 실시간 공유한다.
import { LIMITS } from '../public/js/shared.js';
import { clean, cleanLines } from './text.js';

export const FEED_RATES = {
  feeds: [8, 10_000],
  feed: [3, 10_000],
  unfeed: [5, 5000],
  flike: [14, 10_000],
  fcmts: [12, 10_000],
  fcmt: [6, 10_000],
  unfcmt: [8, 5000],
};

export const FEED_PIC_BYTES = 220 * 1024;
const FEED_KEEP = 160;
const FEED_MINE = 40;
const FEED_PAGE = 16;
const FEED_GAP = 10_000;
const FEED_DAY = 30;
const FEED_CMTS = 60;
const FEED_CGAP = 4000;
const FEED_CDAY = 80;
const CAPTION_MAX = 300;
const CAPTION_LINES = 10;
const COMMENT_LINES = 4;
const DAY = 86_400_000;
const PIC_ID_RE = /^[a-z0-9]{16}$/;
const FILTERS = new Set(['none', 'film', 'warm', 'cool', 'mono', 'night']);

function randomId() {
  const b = new Uint8Array(10);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(36).padStart(2, '0')).join('').slice(0, 16);
}

function sniffImage(buf) {
  const b = new Uint8Array(buf);
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return null;
}

export class Feed {
  constructor(office) {
    this.o = office;
    this.all = null; // [{id, by, m, loc, flt, pic, w, h, at, off}]
    this.likes = null; // Map<postId, Set<userId>>
    this.comments = null; // Map<postId, [{id, postId, by, m, at, off}]>
  }

  migrate() {
    this.o.rows(`CREATE TABLE IF NOT EXISTS feed_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      m TEXT NOT NULL,
      loc TEXT NOT NULL DEFAULT '',
      flt TEXT NOT NULL DEFAULT 'none',
      pic TEXT,
      w INTEGER NOT NULL DEFAULT 0,
      h INTEGER NOT NULL DEFAULT 0,
      at INTEGER NOT NULL
    )`);
    this.o.rows(`CREATE TABLE IF NOT EXISTS feed_pics (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      mime TEXT NOT NULL,
      img BLOB NOT NULL,
      at INTEGER NOT NULL
    )`);
    this.o.rows(`CREATE TABLE IF NOT EXISTS feed_likes (
      post_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (post_id, user_id)
    ) WITHOUT ROWID`);
    this.o.rows(`CREATE TABLE IF NOT EXISTS feed_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      m TEXT NOT NULL,
      at INTEGER NOT NULL
    )`);
    this.o.rows('CREATE INDEX IF NOT EXISTS feed_comments_post ON feed_comments (post_id, id)');
    this.o.rows('DELETE FROM feed_likes WHERE post_id NOT IN (SELECT id FROM feed_posts)');
    this.o.rows('DELETE FROM feed_comments WHERE post_id NOT IN (SELECT id FROM feed_posts)');
    // 1시간 이상 글에 연결되지 않은 고아 사진 정리
    this.o.rows('DELETE FROM feed_pics WHERE at < ? AND id NOT IN (SELECT pic FROM feed_posts WHERE pic IS NOT NULL)', Date.now() - 3600_000);
  }

  load() {
    if (this.all) return this.all;
    this.all = this.o.rows(
      `SELECT p.id, p.user_id AS "by", p.m, p.loc, p.flt, p.pic, p.w, p.h, p.at, (u.hidden OR u.banned) AS off
       FROM feed_posts p JOIN users u ON u.id = p.user_id ORDER BY p.id DESC`,
    ).map((p) => ({ ...p, off: Boolean(p.off) }));

    this.likes = new Map();
    for (const row of this.o.rows('SELECT post_id, user_id FROM feed_likes')) {
      let set = this.likes.get(row.post_id);
      if (!set) this.likes.set(row.post_id, (set = new Set()));
      set.add(row.user_id);
    }

    this.comments = new Map();
    for (const row of this.o.rows(
      `SELECT c.id, c.post_id AS postId, c.user_id AS "by", c.m, c.at, (u.hidden OR u.banned) AS off
       FROM feed_comments c JOIN users u ON u.id = c.user_id ORDER BY c.id ASC`,
    )) {
      let arr = this.comments.get(row.postId);
      if (!arr) this.comments.set(row.postId, (arr = []));
      arr.push({ ...row, off: Boolean(row.off) });
    }
    return this.all;
  }

  savePic(userId, buf) {
    if (buf.byteLength > FEED_PIC_BYTES) return { err: 'too_large' };
    const mime = sniffImage(buf);
    if (!mime) return { err: 'image' };
    const id = randomId();
    this.o.rows('INSERT INTO feed_pics (id, user_id, mime, img, at) VALUES (?, ?, ?, ?, ?)', id, userId, mime, new Uint8Array(buf), Date.now());
    return { id, mime };
  }

  getPic(id) {
    if (!PIC_ID_RE.test(id)) return null;
    const row = this.o.row('SELECT mime, img FROM feed_pics WHERE id = ?', id);
    if (!row) return null;
    return { buf: row.img, mime: row.mime };
  }

  ownsPic(id, userId) {
    if (!PIC_ID_RE.test(id)) return false;
    return !!this.o.row('SELECT 1 AS ok FROM feed_pics WHERE id = ? AND user_id = ?', id, userId);
  }

  likeCount(postId) {
    return this.likes?.get(postId)?.size || 0;
  }

  commentCount(postId) {
    const arr = this.comments?.get(postId);
    if (!arr) return 0;
    let n = 0;
    for (const c of arr) if (!c.off) n += 1;
    return n;
  }

  dress(list, viewer = null) {
    this.load();
    const all = this.o.profilesOf(list.map((p) => p.by));
    return list.map(({ id, by, m, loc, flt, pic, w, h, at }) => {
      const { name = '', dept = '', gen = '', rank = 'staff' } = all.get(by) || {};
      const lk = this.likeCount(id);
      const cm = this.commentCount(id);
      const me = viewer && this.likes.get(id)?.has(viewer) ? 1 : 0;
      return {
        id, by, name, dept, gen, rank, m, loc, flt, at,
        ...(pic ? { pic, w, h } : {}),
        ...(lk ? { lk } : {}),
        ...(me ? { me } : {}),
        ...(cm ? { cm } : {}),
      };
    });
  }

  dressComments(list) {
    const all = this.o.profilesOf(list.map((c) => c.by));
    return list.map(({ id, postId, by, m, at }) => {
      const { name = '', dept = '', gen = '' } = all.get(by) || {};
      return { id, postId, by, name, dept, gen, m, at };
    });
  }

  newest() {
    return this.load().find((p) => !p.off)?.id || 0;
  }

  add(by, { m, loc, flt, pic, w, h }) {
    const all = this.load();
    const at = Date.now();
    const { id } = this.o.row(
      'INSERT INTO feed_posts (user_id, m, loc, flt, pic, w, h, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
      by, m, loc, flt, pic || null, w || 0, h || 0, at,
    );
    const p = { id, by, m, loc, flt, pic: pic || null, w: w || 0, h: h || 0, at, off: false };
    all.unshift(p);
    return p;
  }

  remove(match) {
    const doomed = this.load().filter(match);
    if (!doomed.length) return;
    const ids = doomed.map((p) => p.id);
    const pics = doomed.map((p) => p.pic).filter(Boolean);
    const listJson = JSON.stringify(ids);
    this.o.rows('DELETE FROM feed_likes WHERE post_id IN (SELECT value FROM json_each(?))', listJson);
    this.o.rows('DELETE FROM feed_comments WHERE post_id IN (SELECT value FROM json_each(?))', listJson);
    this.o.rows('DELETE FROM feed_posts WHERE id IN (SELECT value FROM json_each(?))', listJson);
    if (pics.length) {
      this.o.rows('DELETE FROM feed_pics WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(pics));
    }
    this.all = this.all.filter((p) => !ids.includes(p.id));
    for (const id of ids) {
      this.likes.delete(id);
      this.comments.delete(id);
    }
    this.o.broadcast({ t: 'unfeed', ids });
  }

  trim(user) {
    const old = new Set(this.load().filter((p) => p.by === user).slice(FEED_MINE));
    for (const p of this.all.filter((x) => !old.has(x)).slice(FEED_KEEP)) old.add(p);
    this.remove((p) => old.has(p));
  }

  toggleLike(postId, userId) {
    const p = this.load().find((x) => x.id === postId && !x.off);
    if (!p) return null;
    let set = this.likes.get(postId);
    if (!set) this.likes.set(postId, (set = new Set()));
    let on;
    if (set.has(userId)) {
      set.delete(userId);
      if (!set.size) this.likes.delete(postId);
      this.o.rows('DELETE FROM feed_likes WHERE post_id = ? AND user_id = ?', postId, userId);
      on = 0;
    } else {
      set.add(userId);
      this.o.rows('INSERT OR IGNORE INTO feed_likes (post_id, user_id, at) VALUES (?, ?, ?)', postId, userId, Date.now());
      on = 1;
    }
    return { id: postId, lk: this.likeCount(postId), me: on };
  }

  commentsOf(postId) {
    const p = this.load().find((x) => x.id === postId && !x.off);
    if (!p) return null;
    const arr = (this.comments.get(postId) || []).filter((c) => !c.off);
    return this.dressComments(arr);
  }

  addComment(postId, by, m) {
    const p = this.load().find((x) => x.id === postId && !x.off);
    if (!p) return null;
    const at = Date.now();
    const { id } = this.o.row('INSERT INTO feed_comments (post_id, user_id, m, at) VALUES (?, ?, ?, ?) RETURNING id', postId, by, m, at);
    const c = { id, postId, by, m, at, off: false };
    let arr = this.comments.get(postId);
    if (!arr) this.comments.set(postId, (arr = []));
    arr.push(c);
    while (arr.length > FEED_CMTS) {
      const old = arr.shift();
      this.o.rows('DELETE FROM feed_comments WHERE id = ?', old.id);
    }
    return c;
  }

  removeComment(cid, actorId) {
    if (!Number.isInteger(cid)) return null;
    this.load();
    for (const [postId, arr] of this.comments) {
      const idx = arr.findIndex((c) => c.id === cid);
      if (idx < 0) continue;
      const c = arr[idx];
      const post = this.all.find((p) => p.id === postId);
      if (c.by !== actorId && post?.by !== actorId) return null;
      arr.splice(idx, 1);
      if (!arr.length) this.comments.delete(postId);
      this.o.rows('DELETE FROM feed_comments WHERE id = ?', cid);
      return { id: postId, cid, cm: this.commentCount(postId) };
    }
    return null;
  }

  hide(user, off = true) {
    const fresh = !this.all;
    const list = this.load().filter((p) => p.by === user && (fresh || p.off !== off));
    for (const p of list) p.off = off;
    if (off && list.length) this.o.broadcast({ t: 'unfeed', ids: list.map((p) => p.id) });
    for (const [postId, arr] of this.comments) {
      const changed = arr.filter((c) => c.by === user && (fresh || c.off !== off));
      if (!changed.length) continue;
      for (const c of changed) c.off = off;
      if (off) {
        const cm = this.commentCount(postId);
        for (const c of changed) this.o.broadcast({ t: 'unfcmt', id: postId, cid: c.id, cm });
      }
    }
  }

  purgeUser(user) {
    this.remove((p) => p.by === user);
    this.load();
    this.o.rows('DELETE FROM feed_pics WHERE user_id = ?', user);
    this.o.rows('DELETE FROM feed_likes WHERE user_id = ?', user);
    for (const [postId, set] of this.likes) {
      if (!set.delete(user)) continue;
      if (!set.size) this.likes.delete(postId);
      this.o.broadcast({ t: 'flike', id: postId, lk: this.likeCount(postId) });
    }
    this.o.rows('DELETE FROM feed_comments WHERE user_id = ?', user);
    for (const [postId, arr] of this.comments) {
      const removed = arr.filter((c) => c.by === user);
      if (!removed.length) continue;
      const kept = arr.filter((c) => c.by !== user);
      if (kept.length) this.comments.set(postId, kept);
      else this.comments.delete(postId);
      const cm = this.commentCount(postId);
      for (const c of removed) this.o.broadcast({ t: 'unfcmt', id: postId, cid: c.id, cm });
    }
  }
}

export const FEED_HANDLERS = {
  feeds(ws, a, msg) {
    const b = Number.isInteger(msg.b) && msg.b > 0 ? msg.b : null;
    const list = this.feed.load().filter((p) => !p.off && (!b || p.id < b));
    this.send(ws, {
      t: 'feeds',
      list: this.feed.dress(list.slice(0, FEED_PAGE), a.id),
      more: list.length > FEED_PAGE ? 1 : 0,
      b,
    });
  },

  feed(ws, a, msg) {
    const q = Number.isInteger(msg.q) ? { q: msg.q } : {};
    const refuse = (message) => this.send(ws, { t: 'error', code: 'feed', message, ...q });
    if (!this.boards.allowed(a)) return refuse('지금은 피드를 올릴 수 없어요.');
    const m = cleanLines(msg.m || '', CAPTION_MAX, CAPTION_LINES);
    const loc = clean(msg.loc || '', 28);
    const flt = FILTERS.has(msg.flt) ? msg.flt : 'none';
    const pic = typeof msg.pic === 'string' && PIC_ID_RE.test(msg.pic) ? msg.pic : null;
    if (!m && !pic) return refuse('사진이나 글을 하나 이상 올려 주세요.');
    if (pic && !this.feed.ownsPic(pic, a.id)) return refuse('사진을 확인할 수 없어요. 다시 첨부해 주세요.');
    if (!this.canSave(ws, a)) return refuse('오늘은 피드를 더 저장할 수 없어요.');
    const last = `feed:${a.id}`;
    if (this.tooMany(last, 1, FEED_GAP)) return refuse(`피드는 ${FEED_GAP / 1000}초에 한 번 올릴 수 있어요.`);
    if (this.tooMany(`feeds:${a.id}`, FEED_DAY, DAY)) {
      this.hits.delete(last);
      return refuse(`피드는 하루에 ${FEED_DAY}개까지 올릴 수 있어요.`);
    }
    const w = Math.max(0, Math.min(2000, Math.round(Number(msg.w) || 0)));
    const h = Math.max(0, Math.min(2000, Math.round(Number(msg.h) || 0)));
    const [p] = this.feed.dress([this.feed.add(a.id, { m, loc, flt, pic, w, h })], a.id);
    this.broadcast({ t: 'feed', p: { ...p, me: 0 } }, { except: ws });
    this.send(ws, { t: 'feed', p, ...q });
    this.feed.trim(a.id);
  },

  unfeed(ws, a, msg) {
    this.feed.remove((p) => p.id === msg.id && p.by === a.id);
  },

  flike(ws, a, msg) {
    if (!Number.isInteger(msg.id) || msg.id <= 0) return;
    if (!this.boards.allowed(a)) return;
    if (!this.canSave(ws, a)) return;
    const res = this.feed.toggleLike(msg.id, a.id);
    if (!res) return;
    this.send(ws, { t: 'flike', ...res });
    this.broadcast({ t: 'flike', id: res.id, lk: res.lk }, { except: ws });
  },

  fcmts(ws, a, msg) {
    if (!Number.isInteger(msg.id) || msg.id <= 0) return;
    const list = this.feed.commentsOf(msg.id);
    if (!list) return;
    this.send(ws, { t: 'fcmts', id: msg.id, list });
  },

  fcmt(ws, a, msg) {
    const q = Number.isInteger(msg.q) ? { q: msg.q } : {};
    const refuse = (message) => this.send(ws, { t: 'error', code: 'fcmt', message, ...q });
    if (!Number.isInteger(msg.id) || msg.id <= 0) return refuse('볼 수 없는 피드예요.');
    if (!this.boards.allowed(a)) return refuse('지금은 댓글을 쓸 수 없어요.');
    const m = cleanLines(msg.m, LIMITS.comment, COMMENT_LINES);
    if (!m) return refuse('댓글 내용을 적어 주세요.');
    if (!this.canSave(ws, a)) return refuse('오늘은 댓글을 더 저장할 수 없어요.');
    const last = `fcmt:${a.id}`;
    if (this.tooMany(last, 1, FEED_CGAP)) return refuse(`댓글은 ${FEED_CGAP / 1000}초에 한 번 쓸 수 있어요.`);
    if (this.tooMany(`fcmts:${a.id}`, FEED_CDAY, DAY)) {
      this.hits.delete(last);
      return refuse(`댓글은 하루에 ${FEED_CDAY}개까지 쓸 수 있어요.`);
    }
    const raw = this.feed.addComment(msg.id, a.id, m);
    if (!raw) return refuse('볼 수 없는 피드예요.');
    const [c] = this.feed.dressComments([raw]);
    const cm = this.feed.commentCount(msg.id);
    this.broadcast({ t: 'fcmt', id: msg.id, c, cm }, { except: ws });
    this.send(ws, { t: 'fcmt', id: msg.id, c, cm, ...q });
  },

  unfcmt(ws, a, msg) {
    const res = this.feed.removeComment(msg.id, a.id);
    if (!res) return;
    this.broadcast({ t: 'unfcmt', ...res });
  },
};
