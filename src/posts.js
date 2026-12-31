// 사내게시판. 글은 많아야 POSTS.keep 개라 메모리에 두고 고르고, 저장소에는 번호로만 넣고 지운다.
// 이름과 부서는 보낼 때마다 프로필에서 찾아 붙여서, 나중에 바뀌어도 옛 글까지 맞는다.
import { LIMITS, POSTS } from '../public/js/shared.js';
import { clean, cleanLines } from './text.js';

export const POST_RATES = { posts: [6, 10_000], post: [3, 10_000], unpost: [5, 5000] };
const LINES = 30;
const DAY = 86_400_000;

export class Posts {
  constructor(office) {
    this.o = office;
    this.all = null; // [{id, by, k, m, at, off}] 새 글이 앞. off 는 가려졌거나 차단된 사원의 글. null 이면 아직 안 읽었다
  }

  // 번호를 다시 쓰지 않아야 어디까지 읽었는지(welcome 의 post)가 어긋나지 않는다.
  migrate() {
    this.o.rows(`CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, k TEXT NOT NULL, m TEXT NOT NULL, at INTEGER NOT NULL)`);
  }

  load() {
    this.all ??= this.o.rows(
      `SELECT p.id, p.user_id AS "by", p.k, p.m, p.at, (u.hidden OR u.banned) AS off
       FROM posts p JOIN users u ON u.id = p.user_id ORDER BY p.id DESC`,
    ).map((p) => ({ ...p, off: Boolean(p.off) }));
    return this.all;
  }

  // 남에게 보내는 모양
  dress(list) {
    const all = this.o.profilesOf(list.map((p) => p.by));
    return list.map(({ id, by, k, m, at }) => {
      const { name = '', dept = '', gen = '' } = all.get(by) || {};
      return { id, by, name, dept, gen, k, m, at };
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
    this.o.rows('DELETE FROM posts WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(ids));
    this.all = this.all.filter((p) => !ids.includes(p.id));
    this.o.broadcast({ t: 'unpost', ids });
  }

  // 넘치는 옛 글을 지운다. 이 사원 것부터 줄인 다음에 전체를 센다. 한꺼번에 세면 남의 글까지 하나 더 사라진다.
  trim(user) {
    const old = new Set(this.load().filter((p) => p.by === user).slice(POSTS.mine));
    for (const p of this.all.filter((x) => !old.has(x)).slice(POSTS.keep)) old.add(p);
    this.remove((p) => old.has(p));
  }

  // 가려지거나 차단된 사원의 글은 지우지 않고 안 보이게만 한다. 되돌리면(off = false) 다음에 목록을 부를 때 다시 나온다.
  // users 를 고친 다음에 부른다. 그래서 지금 처음 읽으면 off 가 벌써 바뀌어 있지만, 접속한 사람들은 아직 그 글을 보고 있다.
  hide(user, off = true) {
    const fresh = !this.all;
    const list = this.load().filter((p) => p.by === user && (fresh || p.off !== off));
    for (const p of list) p.off = off;
    if (off && list.length) this.o.broadcast({ t: 'unpost', ids: list.map((p) => p.id) });
  }
}

export const POST_HANDLERS = {
  // 새 글부터 한 쪽. b 를 주면 그 글보다 앞의 것
  posts(ws, a, msg) {
    const b = Number.isInteger(msg.b) && msg.b > 0 ? msg.b : null;
    const list = this.posts.load().filter((p) => !p.off && (!b || p.id < b));
    this.send(ws, { t: 'posts', list: this.posts.dress(list.slice(0, POSTS.page)), more: list.length > POSTS.page ? 1 : 0, b });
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
};
