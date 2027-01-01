// 벽 화면(TV). 화면마다 채널, 전광판 글, 유튜브를 메모리에 두고, 바뀐 화면만 몇 초에 한 번 한 행으로 저장한다.
// 올린 사진은 한 장이 한 행이고 목록만 메모리에 둔다. 목록과 규칙은 브라우저와 함께 쓰는 tv/core.js 에 있다.
import { TUBE, TV, TVS, fresh, isChannel, isTv, tubeId } from '../public/js/tv/core.js';
import { isPid } from './pics.js';
import { clean } from './text.js';
import { Tube, no } from './tube.js';

export const TV_RATES = { tv: [8, 5000], tvx: [5, 5000], tvlen: [3, 5000] };
const DAY = 86_400_000;
const HOLD_MS = 3000; // 남이 방금 바꾼 화면은 이만큼 그대로 둔다
const TURNS_PER_MIN = 30;
const LED_GAP = 10_000;
const LED_PER_DAY = 60;
const TRIES_PER_MIN = 10; // 유튜브에 제목을 묻는 횟수. 못 튼 것도 센다
const LONGEST = 43_200; // 영상 길이(초)
const FAR = '화면 앞으로 가까이 가 주세요.';
const SAYS = ['led', 'tube']; // 사진 말고 주인이 있는 것. 채널 이름과 같다

export class Tvs {
  constructor(office) {
    this.o = office;
    this.tube = new Tube(office);
    this.all = null; // {화면: 상태}. null 이면 아직 안 읽었다
    this.pics = []; // [{id, s, by, at, w, h, bad}] 오래된 것이 앞. 읽을 때는 list() 로
    this.off = new Set(); // 가려졌거나 차단된 사원. 이들의 사진, 글, 영상은 남겨 두되 보내지 않는다
    this.last = new Map(); // 화면마다 방금 손댄 사원과 때 {화면: {by, at}}
    this.dirty = new Set();
    this.viewCache = new Map();
    this.viewsCache = null;
    this.viewsStr = null;
    this.nextExpireAt = Infinity;
  }

  migrate() {
    const { o } = this;
    o.rows('CREATE TABLE IF NOT EXISTS tvs (s TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID');
    // img 가 맨 뒤라서 목록만 읽을 때는 그림을 건너뛴다. bad 는 신고한 이유
    o.rows(`CREATE TABLE IF NOT EXISTS tvpics (
      id TEXT PRIMARY KEY, s TEXT NOT NULL, by_id TEXT NOT NULL, at INTEGER NOT NULL, n INTEGER NOT NULL,
      w INTEGER NOT NULL, h INTEGER NOT NULL, bad TEXT NOT NULL DEFAULT '', img BLOB)`);
    this.tube.migrate();
  }

  // mt 는 전광판 글을 쓴 때. 채널을 바꾼 때(at)와 달라서 따로 두고 관리자에게만 보인다
  load() {
    if (this.all) return this.all;
    const { o } = this;
    this.all = new Map(Object.entries(TVS).map(([s, { c }]) => [s, { on: 1, c, at: 0, by: null, p: null, m: '', mb: null, mt: 0, y: null }]));
    for (const { s, v } of o.rows('SELECT s, v FROM tvs')) {
      const st = this.all.get(s);
      if (!st) continue; // 도면에서 없앤 화면
      try {
        Object.assign(st, JSON.parse(v));
      } catch (err) {
        console.error('읽을 수 없는 벽 화면', s, err);
      }
      if (!isChannel(st.c)) st.c = TVS[s].c; // 없앤 채널
    }
    this.pics = o.rows('SELECT id, s, by_id AS "by", at, w, h, bad FROM tvpics ORDER BY at, rowid');
    this.refreshExpireAt();
    const owners = [...new Set([...this.pics.map((p) => p.by), ...[...this.all.values()].flatMap((st) => [st.mb, st.y?.by])].filter(Boolean))];
    const off = owners.length
      ? o.rows('SELECT id FROM users WHERE id IN (SELECT value FROM json_each(?)) AND (hidden OR banned)', JSON.stringify(owners))
      : [];
    this.off = new Set(off.map((u) => u.id));
    return this.all;
  }

  refreshExpireAt() {
    this.nextExpireAt = this.pics.length ? this.pics[0].at + TV.days * DAY : Infinity;
  }

  invalidateViews(s = null) {
    if (s) this.viewCache.delete(s);
    else this.viewCache.clear();
    this.viewsCache = null;
    this.viewsStr = null;
  }

  get(s) {
    return this.load().get(s);
  }

  list() {
    this.load();
    return this.pics;
  }

  write(s) {
    this.dirty.delete(s);
    this.o.rows('INSERT INTO tvs (s, v) VALUES (?, ?) ON CONFLICT (s) DO UPDATE SET v = excluded.v', s, JSON.stringify(this.get(s)));
  }

  // 하루 쓰기 한도를 넘은 날에는 메모리에서만 바뀐다
  save() {
    if (this.dirty.size && this.o.canSave()) for (const s of this.dirty) this.write(s);
  }

  touch(s) {
    this.invalidateViews(s);
    this.dirty.add(s);
    this.o.tidyLater();
  }

  show(s) {
    this.invalidateViews(s);
    this.o.broadcast({ t: 'tv', ...this.view(s) });
  }

  // 남에게 보내는 모양. 이름은 보낼 때마다 프로필에서 찾는다
  view(s) {
    let out = this.viewCache.get(s);
    if (out) return out;
    const st = this.get(s);
    const pics = this.pics.filter((p) => p.s === s && !this.off.has(p.by));
    const m = this.off.has(st.mb) ? '' : st.m;
    const y = st.y && !this.off.has(st.y.by) ? st.y : null;
    const ids = [...new Set([st.by, st.mb, y?.by, ...pics.map((p) => p.by)].filter(Boolean))];
    const all = ids.length ? this.o.profilesOf(ids) : this.o.profiles;
    const name = (id) => (id ? all.get(id)?.name || '' : '');
    out = {
      s, on: st.on, c: st.c, at: st.at, by: st.by, name: name(st.by), p: pics.some((p) => p.id === st.p) ? st.p : null,
      m, mb: m ? st.mb : null, mn: m ? name(st.mb) : '',
      l: pics.map((p) => [p.id, p.by, name(p.by), all.get(p.by)?.dept || '', p.w, p.h, p.at]),
      y: y && { ...y, name: name(y.by) },
    };
    this.viewCache.set(s, out);
    return out;
  }

  // welcome 에 넣는 모든 화면
  views() {
    this.expire();
    if (!this.viewsCache) this.viewsCache = Object.keys(TVS).map((s) => this.view(s));
    return this.viewsCache;
  }

  viewsJson() {
    this.expire();
    if (!this.viewsStr) this.viewsStr = JSON.stringify(this.views());
    return this.viewsStr;
  }

  // 그 화면 앞에 있나. 위치는 화면이 알려 준 마지막 값이다
  near(a, s) {
    const q = TVS[s];
    return Boolean(a) && a.f === q.f && Math.hypot(a.x - q.x, a.y - q.y) <= TV.reach;
  }

  // 화면을 바꾸고 모두에게 알린다. by 는 바꾼 사원. 켜고 끄기만 할 때는 채널을 바꾼 때와 사원을 그대로 둔다
  turn(s, by, change, at = Date.now()) {
    Object.assign(this.get(s), change, change.c ? { on: 1, at, by } : {});
    this.last.set(s, { by, at });
    this.touch(s);
    this.show(s);
  }

  // 사진을 지우고, 달라진 화면들을 돌려준다. 알리는 것은 부른 쪽이 한다
  cut(match) {
    const gone = this.list().filter(match);
    const screens = new Set(gone.map((p) => p.s).filter(isTv));
    if (!gone.length) return screens;
    this.o.rows('DELETE FROM tvpics WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(gone.map((p) => p.id)));
    this.pics = this.pics.filter((p) => !gone.includes(p));
    this.refreshExpireAt();
    for (const s of screens) {
      this.invalidateViews(s);
      const st = this.get(s);
      if (!gone.some((p) => p.id === st.p)) continue;
      st.p = null;
      this.touch(s);
    }
    return screens;
  }

  remove(match) {
    for (const s of this.cut(match)) this.show(s);
  }

  // 기간이 지난 사진. 누가 들어오거나 화면을 만질 때만 보고, 이것 때문에 서버를 깨우지 않는다
  expire() {
    this.load();
    const now = Date.now();
    if (now < this.nextExpireAt) return;
    this.remove((p) => !fresh(p, now));
  }

  // 전광판 글(led)이나 영상(tube)의 주인
  owner(s, k) {
    const st = this.get(s);
    return (k === 'led' ? st.mb : st.y?.by) || null;
  }

  // 글이나 영상을 내린다. 나오던 것이면 알아서 돌리기로 돌아간다. 갑자기 꺼져도 되살아나지 않게 바로 저장한다
  clear(s, k, by = null) {
    const st = this.get(s);
    if (k === 'led') Object.assign(st, { m: '', mb: null, mt: 0 });
    else st.y = null;
    if (st.c === k) Object.assign(st, { c: 'auto', at: Date.now(), by, p: null });
    this.invalidateViews(s);
    this.write(s);
  }

  // 가려지거나 차단된 사원의 것은 지우지 않고 안 보이게만 한다. 되돌리면(off = false) 다시 나온다.
  // users 를 고친 다음에 부른다. 그래서 지금 처음 읽으면 off 가 벌써 바뀌어 있지만, 접속한 사람들은 아직 그것을 보고 있다.
  hide(user, off = true) {
    const first = !this.all;
    this.load();
    if (!first && this.off.has(user) === off) return;
    if (off) this.off.add(user);
    else this.off.delete(user);
    for (const s of this.all.keys()) {
      if (this.pics.some((p) => p.s === s && p.by === user) || SAYS.some((k) => this.owner(s, k) === user)) this.show(s);
    }
  }

  // 퇴사한 사원의 사진, 글, 영상
  purge(user) {
    const screens = this.cut((p) => p.by === user);
    for (const [s, st] of this.all) {
      const mine = SAYS.filter((k) => this.owner(s, k) === user);
      if (!mine.length && st.by !== user) continue;
      if (st.by === user) st.by = null;
      for (const k of mine) this.clear(s, k);
      if (!mine.length) this.write(s);
      screens.add(s);
    }
    this.off.delete(user);
    for (const s of screens) this.show(s);
  }

  /* ── HTTP. 못 하면 까닭(no)을 돌려준다 ── */

  refusal(me, s) {
    if (me.rank !== 'staff') return '사진과 영상은 정식 사원만 올릴 수 있어요.';
    if (me.hidden) return '지금은 사진이나 영상을 올릴 수 없어요.';
    return this.near(this.o.online.get(me.id)?.a, s) ? null : FAR;
  }

  upload(me, s, id, { img, w, h }) {
    const { o } = this;
    const message = this.refusal(me, s);
    if (message) return no(message);
    if (o.tooMany(`tvpic:${me.id}`, TV.perMin)) return no(`사진은 1분에 ${TV.perMin}장까지 올릴 수 있어요. 잠시 뒤에 올려 주세요.`);
    if (o.tooMany(`tvpics:${me.id}`, TV.perDay, DAY)) return no(`사진은 하루에 ${TV.perDay}장까지 올릴 수 있어요. 내일 다시 올려 주세요.`);
    this.expire();
    const at = Date.now();
    o.rows('INSERT INTO tvpics (id, s, by_id, at, n, w, h, img) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', id, s, me.id, at, img.byteLength, w, h, img.buffer);
    this.pics.push({ id, s, by: me.id, at, w, h, bad: '' });
    this.refreshExpireAt();
    // 내 것부터 줄인 다음에 화면 전체를 센다. 한꺼번에 세면 남의 것까지 하나 더 사라진다.
    for (const [max, same] of [[TV.mine, (p) => p.s === s && p.by === me.id], [TV.keep, (p) => p.s === s]]) {
      const old = new Set(this.pics.filter(same).slice(0, -max));
      this.cut((p) => old.has(p));
    }
    this.turn(s, me.id, { c: 'photos', p: id }, at);
    return { p: id };
  }

  // 볼 수 있으면 그림, 아니면 까닭의 코드
  image(id, me) {
    const p = this.list().find((x) => x.id === id);
    if (!p || !fresh(p, Date.now())) return 'pic_old';
    if (p.by !== me && this.off.has(p.by)) return 'pic_off';
    return this.raw(id);
  }

  raw(id) {
    return this.o.row('SELECT img FROM tvpics WHERE id = ?', id)?.img || null;
  }

  // 세지 않고 보기만 한다. 못 튼 영상은 횟수에 넣지 않으려고 제목을 받은 뒤에 센다
  used(key, max) {
    const hit = this.o.hits.get(key);
    return Boolean(hit) && Date.now() - hit.since < hit.span && hit.n >= max;
  }

  async play(me, s, url) {
    const { o } = this;
    const [last, day] = [`tube:${me.id}`, `tubes:${me.id}`];
    const refusal = (who) => {
      if (this.used(day, TUBE.perDay)) return `영상은 하루에 ${TUBE.perDay}개까지 틀 수 있어요.`;
      if (this.used(last, 1)) return `영상은 ${TUBE.gap / 1000}초에 한 번 틀 수 있어요.`;
      return this.refusal(who, s);
    };
    const v = tubeId(url);
    if (!v) return no('유튜브 영상 주소를 붙여 주세요.');
    let message = refusal(me);
    if (message) return no(message);
    if (o.tooMany(`tubetry:${me.id}`, TRIES_PER_MIN)) return no('조금 뒤에 다시 틀어 주세요.');
    const found = await this.tube.look(v);
    if (found.no) return found;
    message = refusal(o.stillHere(me.id)); // 묻는 사이에 걸어 나갔거나, 가려졌거나, 다른 영상을 틀었을 수 있다
    if (message) return no(message);
    o.tooMany(last, 1, TUBE.gap);
    o.tooMany(day, TUBE.perDay, DAY);
    const at = Date.now();
    this.turn(s, me.id, { c: 'tube', p: null, y: { v, ...found, by: me.id, at, n: 0 } }, at);
    return { ok: true };
  }

  // 신고 사유 앞에 붙일 말. 그 사원의 것이 아니면 ''. 신고한 사진은 관리자 화면에서 위로 올라간다
  flag({ tv, tvs: s, tvk: k }, user, reason) {
    const p = isPid(tv) ? this.list().find((x) => x.id === tv && x.by === user) : null;
    if (p) {
      if (!p.bad) {
        p.bad = reason || '신고';
        this.o.rows('UPDATE tvpics SET bad = ? WHERE id = ?', p.bad, tv);
      }
      return '[TV 사진] ';
    }
    if (!isTv(s) || !SAYS.includes(k) || this.owner(s, k) !== user) return '';
    const st = this.get(s);
    return k === 'led' ? `[TV 전광판 "${st.m}"] ` : `[TV 유튜브 "${st.y.k}"] `;
  }

  /* ── 관리자 ── */

  // 가려진 것까지 전부. 사진은 새것부터
  report() {
    this.expire();
    const says = [...this.load()].flatMap(([s, st]) => SAYS.filter((k) => this.owner(s, k))
      .map((k) => ({ s, k, by: this.owner(s, k), m: k === 'led' ? st.m : st.y.k, at: k === 'led' ? st.mt : st.y.at })));
    const all = this.o.profilesOf([...new Set([...this.pics, ...says].map((x) => x.by))]);
    const more = (x) => ({ ...x, name: all.get(x.by)?.name || '', hidden: this.off.has(x.by) });
    return { list: this.pics.map(({ id, by, s, at, bad }) => more({ id, by, s, at, reason: bad })).reverse(), says: says.map(more) };
  }

  // 사진 하나(id)나 한 화면의 글, 영상(s, k)을 지운다. 틀린 값이면 false
  wipe({ id, s, k }) {
    if (isPid(id)) {
      this.remove((p) => p.id === id);
      return true;
    }
    if (!isTv(s) || !SAYS.includes(k)) return false;
    if (this.owner(s, k)) {
      this.clear(s, k);
      this.show(s);
    }
    return true;
  }
}

export const TV_HANDLERS = {
  // 채널 바꾸기(c)와 켜고 끄기(on). 전광판 채널은 글(m)을, 사진 채널은 먼저 볼 사진(p)을 함께 줄 수 있다
  tv(ws, a, msg) {
    const { s, c, on, m } = msg;
    const { tvs } = this;
    if (!isTv(s) || (c === undefined ? on !== 0 && on !== 1 : !isChannel(c))) return;
    const refuse = (message) => this.send(ws, { t: 'error', code: 'tv', message });
    if (!tvs.near(a, s)) return refuse(FAR);
    const writes = c === 'led' && typeof m === 'string';
    if (writes) {
      if (a.rank !== 'staff') return refuse('전광판 글은 정식 사원만 쓸 수 있어요.');
      if (!this.boards.allowed(a)) return refuse('지금은 글을 쓸 수 없어요.'); // 가려진 사원
      if (!this.canSave()) return refuse('오늘은 글을 더 저장할 수 없어요.');
    }
    tvs.expire();
    const now = tvs.view(s);
    if (c === 'tube' && !now.y) return;
    // 둘이 한꺼번에 누르면 먼저 누른 것이 남는다. 늦은 쪽은 제 화면만 맞춘다
    const last = tvs.last.get(s);
    if ((last && last.by !== a.id && Date.now() - last.at < HOLD_MS) || (c === undefined && on === now.on)) return this.send(ws, { t: 'tv', ...now });
    if (this.tooMany(`tv:${a.id}`, TURNS_PER_MIN)) return refuse('조금 뒤에 다시 바꿔 주세요.');
    if (c === undefined) return tvs.turn(s, a.id, { on });
    const change = { c, p: c === 'photos' && now.l.some(([id]) => id === msg.p) ? msg.p : null };
    if (writes) {
      const key = `led:${a.id}`; // 다시 접속해도 이어서 센다
      if (this.tooMany(key, 1, LED_GAP)) return refuse(`전광판 글은 ${LED_GAP / 1000}초에 한 번 쓸 수 있어요.`);
      if (this.tooMany(`leds:${a.id}`, LED_PER_DAY, DAY)) {
        this.hits.delete(key); // 다음에도 10초가 아니라 하루 한도라고 알려 주려고
        return refuse(`전광판 글은 하루에 ${LED_PER_DAY}번까지 쓸 수 있어요.`);
      }
      const text = clean(m, TV.led);
      Object.assign(change, { m: text, mb: text ? a.id : null, mt: text ? Date.now() : 0 });
    }
    tvs.turn(s, a.id, change);
  },

  // 내가 올린 사진(p), 내가 쓴 글이나 튼 영상(s, k)을 내린다. 멀리서도 된다
  tvx(ws, a, msg) {
    const { p, s, k } = msg;
    const { tvs } = this;
    if (isPid(p)) return tvs.remove((x) => x.id === p && x.by === a.id);
    if (!isTv(s) || !SAYS.includes(k) || tvs.owner(s, k) !== a.id) return;
    tvs.clear(s, k, a.id);
    tvs.show(s);
  },

  // 영상 길이. 서버는 알 수 없어서 먼저 튼 화면이 알려 준 것을 쓴다
  tvlen(ws, a, msg) {
    const { s, v, n } = msg;
    if (!isTv(s) || a.f !== TVS[s].f || !Number.isInteger(n) || n < 1 || n > LONGEST) return;
    const { y } = this.tvs.get(s);
    if (!y || y.v !== v || y.n) return;
    y.n = n;
    this.tvs.touch(s);
    this.tvs.show(s);
  },
};
