// 사내게시판의 글. 앱은 닫히면 사라지므로 서버 소식은 여기서 받아 두고, 열려 있는 게시판 화면(phone/board.js)에만 알린다.
// 서버와 주고받는 것: posts(b 보다 앞의 한 쪽) → posts{list, more, b}, post(k, m, q) → post{p, q}, unpost(id) → unpost{ids}, welcome.post 는 가장 새 글의 번호
// 서버가 없으면(혼자 보기) 이 브라우저에, 사원증마다 따로 둔다.
import { LIMITS, POSTS } from './shared.js';
import { store } from './net.js';

const WAIT = 6000; // 서버의 대답을 기다리는 시간(ms)
export const LINES = 30; // 서버(src/posts.js)가 남기는 줄 수. 넘는 줄이 말없이 잘리지 않게 쓰는 화면에서 먼저 막는다
// 서버가 다듬는 것과 똑같이 다듬는다. 그래야 남은 글자 수가 맞고, 늦게 돌아온 내 글을 쓰던 글과 견줄 수 있다
const STRIP = /[\p{Cc}\u2028\u2029\u202A-\u202E\u2066-\u2069\u200B\uFEFF]/gu;
export const tidyTitle = (s) => s.replace(STRIP, '').trim();
export const tidyBody = (s) => s.replace(STRIP, (c) => (c === '\n' ? c : '')).split('\n').map((l) => l.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
export const size = (s) => Array.from(s).length; // 그림 문자도 한 글자로 센다

export function createPosts(G) {
  const { net } = G, me = () => G.me?.prof?.id;
  let all = [], more = false, synced = false; // 새 글이 앞. synced: 끊긴 적 없이 이어 받고 있어서 빠진 글이 없다
  let state = 'idle', tail = 'idle', stateT = 0, tailT = 0; // 첫 쪽과 더 보기의 상태. idle loading ready error offline
  let last = 0, news = 0, atLeast = 0; const unread = new Map(), fresh = new Set(); // 마지막으로 본 번호, 서버의 가장 새 번호, 들어올 때 알게 된 새 글(적어도 하나), 그 뒤에 온 글 {번호: 쓴 이}, 아직 열어 보지 않은 글
  let draft = { k: '', m: '' }, sending = null, removing = null, q = 0, tried = Infinity; // tried: 올려 보았는데 됐는지 모르는 글이 있을 때, 그 앞의 가장 새 번호
  const seen = (p) => !G.hidden.has(p.by);
  const tell = (what = {}) => { G.phone?.tell('posts', what); G.pc?.tell('posts', what); }, watched = () => G.phone?.app === 'board' || G.pc?.app === 'board';
  const tally = () => { G.phone?.count('board', posts.count); G.pc?.count('board', posts.count); };
  const arm = (t, run) => { clearTimeout(t); return setTimeout(run, WAIT); };

  /* 받아 오기 */
  const solo = () => { const { name, dept, gen } = G.me.prof; return (store.get().posts || []).map((p) => ({ ...p, by: me(), name, dept, gen })); };
  function load() {
    if (net.solo) { all = solo(); more = false; synced = true; state = 'ready'; return tell(); }
    if (state === 'loading') return; if (!net.live) { state = 'offline'; return tell(); }
    state = 'loading'; stateT = arm(stateT, () => { if (state === 'loading') { state = 'error'; tell(); } }); net.send({ t: 'posts' }); tell();
  }
  function older() {
    if (!more || tail === 'loading') return; if (!net.live) { tail = 'error'; return tell(); }
    tail = 'loading'; tailT = arm(tailT, () => { if (tail === 'loading') { tail = 'error'; tell(); } }); net.send({ t: 'posts', b: all[all.length - 1].id }); tell();
  }
  net.on('posts', (m) => {
    const low = m.list[m.list.length - 1]?.id ?? 0;
    if (m.b) { const end = all[all.length - 1]?.id ?? 0; clearTimeout(tailT); tail = 'idle'; all.push(...m.list.filter((p) => p.id < end)); more = !!m.more; }
    // 다시 이어졌을 때: 새 첫 쪽이 들고 있던 글과 맞닿으면 그 뒤에 이어 두고, 사이가 비면 버린다
    else { clearTimeout(stateT); const rest = m.more && all.length && low <= all[0].id ? all.filter((p) => p.id < low) : []; all = [...m.list, ...rest]; if (!rest.length) more = !!m.more; synced = true; state = 'ready'; const p = m.list.find((x) => same(x)); if (p) return sent(p); }
    if (more && m.list.length && !m.list.some(seen)) older(); // 온 것이 모두 가린 사원의 글이면 한 쪽 더
    tell();
  });

  /* 새 소식 */
  net.on('welcome', (m) => {
    last = Math.min(store.get().postSeen || 0, m.post ?? Infinity); news = m.post || 0; if (!unread.has(news)) atLeast = news > last ? 1 : 0; for (const id of unread.keys()) if (id > news) unread.delete(id);
    synced = false; state = tail = 'idle'; tally(); if (watched()) load();
  });
  net.on('down', () => { synced = false; clearTimeout(stateT); clearTimeout(tailT); state = 'offline'; tail = 'idle'; sending?.('연결이 끊겨서 글이 올라가지 않았어요.'); removing?.ok(false); tell(); });
  net.on('post', ({ p, q: mark }) => {
    const mine = p.by === me(); if (synced && !all.some((x) => x.id === p.id)) all.unshift(p); all.sort((a, b) => b.id - a.id);
    if (mine) { if (!posts.count) read(p.id); if ((sending && mark === q) || same(p)) return sent(p); } else if (p.id > last && seen(p)) { unread.set(p.id, p.by); tally(); }
    tell();
  });
  net.on('unpost', ({ ids }) => { all = all.filter((p) => !ids.includes(p.id)); for (const id of ids) { unread.delete(id); fresh.delete(id); } tally(); if (ids.includes(removing?.id)) removing.ok(true); tell(); });
  net.on('profile', ({ p }) => { let hit = 0; for (const x of all) if (x.by === p.id) { Object.assign(x, { name: p.name, dept: p.dept, gen: p.gen }); hit = 1; } if (hit) tell(); });
  net.on('error', (m) => { if (m.code === 'post' && (m.q === undefined || m.q === q)) sending?.(m.message, true); });
  const read = (id) => { if (id > last) { last = id; store.set({ postSeen: id }); } };

  /* 쓰기 */
  const same = (p) => p.by === me() && p.id > tried && p.k === tidyTitle(draft.k) && p.m === tidyBody(draft.m);
  // 올라갔다. 늦게 돌아온 것이어도(그새 못 올렸다고 알렸어도) 쓰던 글을 비우고 쓰는 화면에 알린다
  function sent(p) { draft = { k: '', m: '' }; tried = Infinity; sending?.(null, false, p); tell({ sent: p }); }
  // 쓰던 글을 올린다. {p} 또는 {error, told: 까닭을 이미 알림으로 띄웠나}. 못 올리면 쓰던 글은 그대로 남는다
  function write() {
    const k = tidyTitle(draft.k), m = tidyBody(draft.m);
    if (net.solo) { const list = store.get().posts || [], p = { id: (list[0]?.id || 0) + 1, k, m, at: Date.now() }; if (store.set({ posts: [p, ...list].slice(0, POSTS.mine) }) && store.get().posts?.[0]?.id !== p.id) return Promise.resolve({ error: '이 브라우저에는 글을 저장할 수 없어요.' }); all = solo(); sent(all[0]); return Promise.resolve({ p: all[0] }); }
    if (!net.live) return Promise.resolve({ error: '연결이 끊겨 있어요. 다시 이어지면 올려 주세요.' });
    q++; tried = Math.max(all[0]?.id || 0, news); return new Promise((ok) => { const t = setTimeout(() => sending?.('대답이 없어서 글이 올라가지 않았어요.'), WAIT); sending = (error, told, p) => { clearTimeout(t); sending = null; if (told) tried = Infinity; ok(error ? { error, told } : { p }); }; net.send({ t: 'post', k, m, q }); });
  }
  // 내 글 지우기. 지워졌으면 true
  function remove(id) {
    if (net.solo) { store.set({ posts: (store.get().posts || []).filter((p) => p.id !== id) }); all = solo(); tell(); return Promise.resolve(true); }
    if (!net.live) return Promise.resolve(false);
    return new Promise((ok) => { const t = setTimeout(() => removing?.ok(false), WAIT); removing = { id, ok(v) { clearTimeout(t); removing = null; ok(v); } }; net.send({ t: 'unpost', id }); });
  }

  const posts = {
    // 가린 사원의 글은 뺀다
    get list() { return all.filter(seen); }, get more() { return more; }, get state() { return state; }, get tail() { return tail; }, find: (id) => all.find((p) => p.id === id && seen(p)), mine: (p) => p.by === me(),
    get count() { return unread.size + atLeast; }, get canWrite() { return G.me?.prof?.rank === 'staff'; }, get draft() { return draft; }, fresh, older, load, write, remove,
    // 목록을 열 때마다 부른다. 이어 받고 있으면 다시 묻지 않는다
    open() { if (!synced || net.solo) load(); },
    // 목록을 보았다. 처음 쓰는 사람에게는 옛 글까지 모두 새 글이라고 하지 않는다
    look() { if (state !== 'ready') return; if (last) for (const p of all) if (p.id > last && p.by !== me()) fresh.add(p.id); read(Math.max(all[0]?.id || 0, net.solo ? 0 : news)); unread.clear(); atLeast = 0; tally(); },
    // 신고하면 다른 신고처럼 그 사원을 내 화면에서 가린다
    async report(p, reason) { await net.api('/api/report', { method: 'POST', body: { id: p.by, reason, post: p.id } }); G.hide(p.by, true); },
    // 가린 사원이 바뀌었다
    refresh() { for (const [id, by] of unread) if (G.hidden.has(by)) unread.delete(id); tally(); tell(); },
    // 사원증을 바꾸면 앞 사원의 것이 남지 않게 한다
    reset() { clearTimeout(stateT); clearTimeout(tailT); sending?.('사원증을 바꿨어요.', true); removing?.ok(false); all = []; more = synced = false; state = tail = 'idle'; last = news = atLeast = 0; unread.clear(); fresh.clear(); draft = { k: '', m: '' }; tried = Infinity; },
  };
  return posts;
}
