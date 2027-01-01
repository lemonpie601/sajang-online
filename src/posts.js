// 사내게시판. 글은 많아야 POSTS.keep 개라 메모리에 두고 고르고, 저장소에는 번호로만 넣고 지운다.
// 하트(post_likes)와 댓글(post_comments)도 글과 함께 메모리에 얹어 두고 실시간으로 알린다.
// 이름과 부서는 보낼 때마다 프로필에서 찾아 붙여서, 나중에 바뀌어도 옛 글·댓글까지 맞는다.
import { LIMITS, POSTS } from '../public/js/shared.js';
import { clean, cleanLines } from './text.js';

export const POST_RATES = {
  posts: [6, 10_000],
  post: [3, 10_000],
  unpost: [5, 5000],
  plike: [12, 10_000],
  pcmts: [10, 10_000],
  pcmt: [6, 10_000],
  unpcmt: [8, 5000],
};
const LINES = 30;
const COMMENT_LINES = 5;
const DAY = 86_400_000;

export class Posts {
  constructor(office) {
    this.o = office;
    this.all = null; // [{id, by, k, m, at, off}] 새 글이 앞. off 는 가려졌거나 차단된 사원의 글. null 이면 아직 안 읽었다
    this.likes = null; // Map<postId, Set<userId>>
    this.comments = null; // Map<postId, [{id, postId, by, m, at, off}]> 오래된 댓글이 앞
  }

  // 번호를 다시 쓰지 않아야 어디까지 읽었는지(welcome 의 post)가 어긋나지 않는다.
  migrate() {
    this.o.rows(`CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, k TEXT NOT NULL, m TEXT NOT NULL, at INTEGER NOT NULL)`);
    this.o.rows(`CREATE TABLE IF NOT EXISTS post_likes (
      post_id INTEGER NOT NULL, user_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (post_id, user_id)) WITHOUT ROWID`);
    this.o.rows(`CREATE TABLE IF NOT EXISTS post_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT, post_id INTEGER NOT NULL, user_id TEXT NOT NULL, m TEXT NOT NULL, at INTEGER NOT NULL)`);
    this.o.rows('CREATE INDEX IF NOT EXISTS post_comments_post ON post_comments (post_id, id)');
    this.o.rows('DELETE FROM post_likes WHERE post_id NOT IN (SELECT id FROM posts)');
    this.o.rows('DELETE FROM post_comments WHERE post_id NOT IN (SELECT id FROM posts)');
  }

  load() {
    if (this.all) return this.all;
    this.all = this.o.rows(
      `SELECT p.id, p.user_id AS "by", p.k, p.m, p.at, (u.hidden OR u.banned) AS off
       FROM posts p JOIN users u ON u.id = p.user_id ORDER BY p.id DESC`,
    ).map((p) => ({ ...p, off: Boolean(p.off) }));

    this.likes = new Map();
    for (const row of this.o.rows('SELECT post_id, user_id FROM post_likes')) {
      let set = this.likes.get(row.post_id);
      if (!set) this.likes.set(row.post_id, (set = new Set()));
      set.add(row.user_id);
    }

    this.comments = new Map();
    for (const row of this.o.rows(
      `SELECT c.id, c.post_id AS postId, c.user_id AS "by", c.m, c.at, (u.hidden OR u.banned) AS off
       FROM post_comments c JOIN users u ON u.id = c.user_id ORDER BY c.id ASC`,
    )) {
      let arr = this.comments.get(row.postId);
      if (!arr) this.comments.set(row.postId, (arr = []));
      arr.push({ ...row, off: Boolean(row.off) });
    }
    return this.all;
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

  // 남에게 보내는 모양 (하트·댓글이 0일 때는 필드를 생략해 기존 형태와 호환된다)
  dress(list, viewer = null) {
    this.load();
    const all = this.o.profilesOf(list.map((p) => p.by));
    return list.map(({ id, by, k, m, at }) => {
      const { name = '', dept = '', gen = '' } = all.get(by) || {};
      const lk = this.likeCount(id);
      const cm = this.commentCount(id);
      const me = viewer && this.likes.get(id)?.has(viewer) ? 1 : 0;
      return {
        id, by, name, dept, gen, k, m, at,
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

  // 관리자 화면: 가려진 것까지 전부
  list() {
    const all = this.load();
    return this.dress(all).map((p, n) => ({ ...p, hidden: all[n].off }));
  }

  // 신고에 적을 제목. 그 사원의 글이 아니면 null
  titleOf(id, user) {
    return this.load().find((p) => p.id === id && p.by === user)?.k ?? null;
  }

  // 댓글 신고: 해당 사원의 댓글이면 부모 글 제목(또는 빈 문자열)
  commentOf(cid, user) {
    if (!Number.isInteger(cid)) return null;
    this.load();
    for (const [postId, arr] of this.comments) {
      const found = arr.find((c) => c.id === cid && c.by === user);
      if (found) return this.all.find((p) => p.id === postId)?.k || '';
    }
    return null;
  }

  add(by, k, m) {
    const all = this.load(); // 넣기 전에 읽어야 두 번 들어가지 않는다
    const at = Date.now();
    const { id } = this.o.row('INSERT INTO posts (user_id, k, m, at) VALUES (?, ?, ?, ?) RETURNING id', by, k, m, at);
    const p = { id, by, k, m, at, off: false };
    all.unshift(p);
    return p;
  }

  remove(match) {
    const ids = this.load().filter(match).map((p) => p.id);
    if (!ids.length) return;
    const listJson = JSON.stringify(ids);
    this.o.rows('DELETE FROM post_likes WHERE post_id IN (SELECT value FROM json_each(?))', listJson);
    this.o.rows('DELETE FROM post_comments WHERE post_id IN (SELECT value FROM json_each(?))', listJson);
    this.o.rows('DELETE FROM posts WHERE id IN (SELECT value FROM json_each(?))', listJson);
    this.all = this.all.filter((p) => !ids.includes(p.id));
    for (const id of ids) {
      this.likes.delete(id);
      this.comments.delete(id);
    }
    this.o.broadcast({ t: 'unpost', ids });
  }

  // 넘치는 옛 글을 지운다. 이 사원 것부터 줄인 다음에 전체를 센다. 한꺼번에 세면 남의 글까지 하나 더 사라진다.
  trim(user) {
    const old = new Set(this.load().filter((p) => p.by === user).slice(POSTS.mine));
    for (const p of this.all.filter((x) => !old.has(x)).slice(POSTS.keep)) old.add(p);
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
      this.o.rows('DELETE FROM post_likes WHERE post_id = ? AND user_id = ?', postId, userId);
      on = 0;
    } else {
      set.add(userId);
      this.o.rows('INSERT OR IGNORE INTO post_likes (post_id, user_id, at) VALUES (?, ?, ?)', postId, userId, Date.now());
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
    const { id } = this.o.row('INSERT INTO post_comments (post_id, user_id, m, at) VALUES (?, ?, ?, ?) RETURNING id', postId, by, m, at);
    const c = { id, postId, by, m, at, off: false };
    let arr = this.comments.get(postId);
    if (!arr) this.comments.set(postId, (arr = []));
    arr.push(c);
    while (arr.length > POSTS.comments) {
      const old = arr.shift();
      this.o.rows('DELETE FROM post_comments WHERE id = ?', old.id);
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
      this.o.rows('DELETE FROM post_comments WHERE id = ?', cid);
      return { id: postId, cid, cm: this.commentCount(postId) };
    }
    return null;
  }

  // 가려지거나 차단된 사원의 글·댓글은 지우지 않고 안 보이게만 한다. 되돌리면(off = false) 다음에 목록을 부를 때 다시 나온다.
  // users 를 고친 다음에 부른다. 그래서 지금 처음 읽으면 off 가 벌써 바뀌어 있지만, 접속한 사람들은 아직 그 글을 보고 있다.
  hide(user, off = true) {
    const fresh = !this.all;
    const list = this.load().filter((p) => p.by === user && (fresh || p.off !== off));
    for (const p of list) p.off = off;
    if (off && list.length) this.o.broadcast({ t: 'unpost', ids: list.map((p) => p.id) });

    for (const [postId, arr] of this.comments) {
      const changed = arr.filter((c) => c.by === user && (fresh || c.off !== off));
      if (!changed.length) continue;
      for (const c of changed) c.off = off;
      if (off) {
        const cm = this.commentCount(postId);
        for (const c of changed) this.o.broadcast({ t: 'unpcmt', id: postId, cid: c.id, cm });
      }
    }
  }

  // 퇴사한 사원의 글·댓글·하트를 모두 지운다
  purgeUser(user) {
    this.remove((p) => p.by === user);
    this.load();
    this.o.rows('DELETE FROM post_likes WHERE user_id = ?', user);
    for (const [postId, set] of this.likes) {
      if (!set.delete(user)) continue;
      if (!set.size) this.likes.delete(postId);
      this.o.broadcast({ t: 'plike', id: postId, lk: this.likeCount(postId) });
    }
    this.o.rows('DELETE FROM post_comments WHERE user_id = ?', user);
    for (const [postId, arr] of this.comments) {
      const removed = arr.filter((c) => c.by === user);
      if (!removed.length) continue;
      const kept = arr.filter((c) => c.by !== user);
      if (kept.length) this.comments.set(postId, kept);
      else this.comments.delete(postId);
      const cm = this.commentCount(postId);
      for (const c of removed) this.o.broadcast({ t: 'unpcmt', id: postId, cid: c.id, cm });
    }
  }
}

export const POST_HANDLERS = {
  // 새 글부터 한 쪽. b 를 주면 그 글보다 앞의 것
  posts(ws, a, msg) {
    const b = Number.isInteger(msg.b) && msg.b > 0 ? msg.b : null;
    const list = this.posts.load().filter((p) => !p.off && (!b || p.id < b));
    this.send(ws, { t: 'posts', list: this.posts.dress(list.slice(0, POSTS.page), a.id), more: list.length > POSTS.page ? 1 : 0, b });
  },

  // q 는 화면이 붙인 번호. 올렸을 때도 거절할 때도 그대로 돌려줘서 쓰던 글을 비울지 남길지 알게 한다.
  post(ws, a, msg) {
    const q = Number.isInteger(msg.q) ? { q: msg.q } : {};
    const refuse = (message) => this.send(ws, { t: 'error', code: 'post', message, ...q });
    if (a.rank !== 'staff') return refuse('글은 정식 사원만 쓸 수 있어요.');
    if (!this.boards.allowed(a)) return refuse('지금은 글을 쓸 수 없어요.'); // 가려진 사원
    const k = clean(msg.k, LIMITS.postTitle);
    const m = cleanLines(msg.m, LIMITS.post, LINES);
    if (!k || !m) return refuse('제목과 내용을 모두 적어 주세요.');
    if (!this.canSave(ws, a)) return refuse('오늘은 글을 더 저장할 수 없어요.');
    const last = `post:${a.id}`; // 다시 접속해도 이어서 센다
    if (this.tooMany(last, 1, POSTS.gap)) return refuse(`글은 ${POSTS.gap / 1000}초에 한 번 쓸 수 있어요.`);
    if (this.tooMany(`posts:${a.id}`, POSTS.day, DAY)) {
      this.hits.delete(last); // 다음에도 20초가 아니라 하루 한도라고 알려 주려고
      return refuse(`글은 하루에 ${POSTS.day}개까지 쓸 수 있어요.`);
    }
    const [p] = this.posts.dress([this.posts.add(a.id, k, m)]);
    this.broadcast({ t: 'post', p }, { except: ws });
    this.send(ws, { t: 'post', p, ...q });
    this.posts.trim(a.id);
  },

  unpost(ws, a, msg) {
    this.posts.remove((p) => p.id === msg.id && p.by === a.id);
  },

  plike(ws, a, msg) {
    if (!Number.isInteger(msg.id) || msg.id <= 0) return;
    if (!this.boards.allowed(a)) return;
    if (!this.canSave(ws, a)) return;
    const res = this.posts.toggleLike(msg.id, a.id);
    if (!res) return;
    this.send(ws, { t: 'plike', ...res });
    this.broadcast({ t: 'plike', id: res.id, lk: res.lk }, { except: ws });
  },

  pcmts(ws, a, msg) {
    if (!Number.isInteger(msg.id) || msg.id <= 0) return;
    const list = this.posts.commentsOf(msg.id);
    if (!list) return;
    this.send(ws, { t: 'pcmts', id: msg.id, list });
  },

  pcmt(ws, a, msg) {
    const q = Number.isInteger(msg.q) ? { q: msg.q } : {};
    const refuse = (message) => this.send(ws, { t: 'error', code: 'pcmt', message, ...q });
    if (!Number.isInteger(msg.id) || msg.id <= 0) return refuse('볼 수 없는 글이에요.');
    if (!this.boards.allowed(a)) return refuse('지금은 댓글을 쓸 수 없어요.');
    const m = cleanLines(msg.m, LIMITS.comment, COMMENT_LINES);
    if (!m) return refuse('댓글 내용을 적어 주세요.');
    if (!this.canSave(ws, a)) return refuse('오늘은 댓글을 더 저장할 수 없어요.');
    const last = `pcmt:${a.id}`;
    if (this.tooMany(last, 1, POSTS.cGap)) return refuse(`댓글은 ${POSTS.cGap / 1000}초에 한 번 쓸 수 있어요.`);
    if (this.tooMany(`pcmts:${a.id}`, POSTS.cDay, DAY)) {
      this.hits.delete(last);
      return refuse(`댓글은 하루에 ${POSTS.cDay}개까지 쓸 수 있어요.`);
    }
    const raw = this.posts.addComment(msg.id, a.id, m);
    if (!raw) return refuse('볼 수 없는 글이에요.');
    const [c] = this.posts.dressComments([raw]);
    const cm = this.posts.commentCount(msg.id);
    this.broadcast({ t: 'pcmt', id: msg.id, c, cm }, { except: ws });
    this.send(ws, { t: 'pcmt', id: msg.id, c, cm, ...q });
  },

  unpcmt(ws, a, msg) {
    const res = this.posts.removeComment(msg.id, a.id);
    if (!res) return;
    this.broadcast({ t: 'unpcmt', ...res });
  },
};
