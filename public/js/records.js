// 근무일지, 명함첩, 사진첩이 로그인한 기기를 따라가게 한다. 아이디를 만든 사원의 것만 서버에 올리고, 본인만 꺼낼 수 있다.
// 사원증마다 서버와 마지막으로 맞은 모습을 store 에 적어 둔다.
//   sync  { v 판번호, log, cards [[사원, 지문]], sent 보냈지만 답을 아직 못 받은 것들, open 그런 것이 있나 }
//   album { v 판번호, list [[찍은 시각, 층, 방, 가로, 세로]] 서버에 있는 사진, del 지웠다고 아직 못 알린 사진 }
import { ALBUM } from './shared.js';
import { store } from './net.js';
import { pack, unpack } from './pack.js';
import { marks, mergeCards, mergeLog, same } from './merge.js';
import * as photos from './phone/photos.js';
import { squeeze } from './phone/pics.js';
const LOG_MS = 600_000, GAP = 60_000, KEEP_MAX = 60_000; // 근무일지를 올리는 간격, 창을 가릴 때마다 보내지 않게 띄우는 사이, 창을 닫으면서 보낼 수 있는 크기(바이트)
const ME = Math.random().toString(36).slice(2, 12); // 이 창의 이름표
let live = false, changed = () => {}, t1 = 0, t2 = 0, pushed = 0, fresh = false;
export const follows = (card = store.card) => { const s = store.get(card); return !!(s.login && s.token && s.profile?.id !== 'me'); };

async function call(card, path, { method = 'GET', body, keep = false } = {}) {
  const bin = body instanceof Uint8Array, r = await fetch(path, { method, cache: 'no-store', keepalive: keep, headers: { Authorization: `Bearer ${store.get(card).token}`, 'x-from': ME, ...(body ? { 'content-type': bin ? 'application/octet-stream' : 'application/json' } : {}) }, body: body && !bin ? JSON.stringify(body) : body, signal: AbortSignal.timeout(bin ? 90_000 : 20_000) });
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw Object.assign(new Error(j.message || '기록을 맞추지 못했어요.'), { code: j.error, status: r.status }); } return r;
}
const quiet = () => {}; // 못 맞춘 것은 이 기기에 그대로 있고, 다음에 다시 한다
// 같은 일이 겹치지 않게 사원증마다 차례로 한다
const lines = new Map(), inTurn = (key, job) => { const go = (lines.get(key) || Promise.resolve()).then(job); lines.set(key, go.catch(() => {})); return go; };

/* ---------- 근무일지와 명함첩 ---------- */
function take(card, r) {
  const s = store.get(card), y = s.sync || {}, base = (y.sent || []).find((x) => r.ids.includes(x.id)) || y, had = s.cards || [], log = mergeLog(base.log, s.log, r.log), cards = mergeCards(base.cards, had, r.cards), news = !same(log, s.log) || !same(cards, had);
  store.set({ log, cards, sync: { v: r.v, log: r.log, cards: marks(r.cards) } }, card); if (news && card === store.card) changed();
}
// 서버와 맞춘다. 창을 닫는 중이면(keep) 답을 기다리지 않아도 되게 한 번만 보낸다
async function trade(card, { pull = false, keep = false } = {}) {
  for (let i = 0; i < 5 && follows(card); i++) {
    const s = store.get(card), y = s.sync || { v: 0 }; if (keep && y.open) return;
    if (pull || y.open) { const r = await (await call(card, `/api/records?v=${y.v}`)).json(); if (!r.v && y.v) store.set({ sync: undefined }, card); else if (r.same) store.set({ sync: { ...y, open: false } }, card); else take(card, r); pull = false; continue; }
    const cards = s.cards || [], m = marks(cards), body = { v: y.v, id: Math.random().toString(36).slice(2, 12).padEnd(8, '0') }; if (s.log && !same(s.log, y.log)) body.log = s.log; if (!same(m, y.cards || [])) body.cards = cards;
    if (keep && body.cards && new Blob([JSON.stringify(body)]).size > KEEP_MAX) delete body.cards; if (!body.log && !body.cards) return;
    pushed = Date.now(); fresh = false; const sent = { id: body.id, log: body.log || y.log, cards: body.cards ? m : y.cards }; store.set({ sync: { ...y, open: true, sent: [sent, ...(y.sent || [])].slice(0, 3) } }, card);
    try { const r = await (await call(card, '/api/records', { method: 'PUT', body, keep })).json(); if (store.get(card).sync?.sent?.[0]?.id === sent.id) store.set({ sync: { v: r.v, log: sent.log, cards: sent.cards } }, card); return; }
    catch (x) { if (x.status) store.set({ sync: { ...store.get(card).sync, open: false } }, card); if (x.code !== 'records_old') throw x; pull = true; } // 답이 왔으면 안 들어간 것이 확실하다
  }
}
const logs = (card = store.card, o) => inTurn(`${card} log`, () => trade(card, o));

/* ---------- 사진첩 ---------- 목록은 늘 맞추고, 사진은 사진첩을 열 때 받는다 */
const albumOf = (card) => ({ v: 0, list: [], del: [], ...store.get(card).album }), setAlbum = (card, patch) => store.set({ album: { ...albumOf(card), ...patch } }, card);
const seen = new Map(), stale = (card) => { const { v } = albumOf(card); return v < 0 || seen.get(card) !== v; }; // 서버가 마지막으로 알려 준 판번호
// 내가 바꾼 뒤의 판번호. 하나만 올랐으면 그사이에 다른 기기가 바꾼 것이 없으니 목록을 다시 받지 않는다
const moved = (card, v, patch) => { const next = albumOf(card).v + 1 === v; seen.set(card, v); setAlbum(card, { v: next ? v : -1, ...patch }); };
async function fit(p) {
  const s = p.blob.size <= ALBUM.bytes && p.blob.type === 'image/jpeg' ? p : await squeeze(p.blob, ALBUM.bytes, [1600, 1280, 1000, 800]); return { at: p.at, f: p.floor || '', r: p.room || '', w: s.w, h: s.h, img: new Uint8Array(await s.blob.arrayBuffer()) };
}
// 지운 것을 알리고 목록을 받는다. 다른 기기에서 지운 사진은 여기서도 지운다
async function catchUp(card) {
  for (let at; (at = albumOf(card).del.slice(0, ALBUM.drop)).length;) { const r = await (await call(card, '/api/album/drop', { method: 'POST', body: { at } })).json(), a = albumOf(card); moved(card, r.v, { list: a.list.filter((p) => !at.includes(p[0])), del: a.del.filter((x) => !at.includes(x)) }); }
  if (!stale(card)) return; const r = await (await call(card, `/api/album?v=${albumOf(card).v}`)).json(); seen.set(card, r.v); if (r.same) return setAlbum(card, { v: r.v });
  const gone = new Set(r.gone); for (const p of await photos.local(card)) if (p.kind !== 'video' && gone.has(p.at)) await photos.forget(p.id); setAlbum(card, { v: r.v, list: r.list });
}
// 이 기기에만 있는 사진을 올린다. 돌려주는 값은 그러고도 못 올린 사진의 수
async function deal(card) {
  if (!follows(card)) return 0; await catchUp(card);
  const have = new Set(albumOf(card).list.map((p) => p[0])), left = (await photos.local(card)).filter((p) => p.kind !== 'video' && !have.has(p.at)), go = left.slice(0, Math.max(0, ALBUM.max - have.size)); let sent = 0;
  for (let i = 0; i < go.length; i += ALBUM.batch) {
    const items = (await Promise.all(go.slice(i, i + ALBUM.batch).map((p) => fit(p).catch(() => null)))).filter(Boolean); if (!items.length) continue; // 깨진 사진은 이 기기에 둔다
    try { const r = await (await call(card, '/api/album', { method: 'POST', body: pack(items) })).json(), took = items.filter((p) => r.took.includes(p.at)); sent += took.length; moved(card, r.v, { list: [...took.map((p) => [p.at, p.f, p.r, p.w, p.h]), ...albumOf(card).list].sort((x, y) => y[0] - x[0]) }); } catch (x) { throw Object.assign(x, { left: left.length - sent }); }
  }
  return left.length - sent;
}
const album = (card = store.card) => inTurn(`${card} album`, () => deal(card));
// 사진첩을 열기 전에: 다른 기기에서 찍은 사진이 목록에 보이게 한다. 오래 기다리지는 않는다
export const ready = (card = store.card) => (follows(card) && stale(card) ? Promise.race([inTurn(`${card} album`, () => catchUp(card)), new Promise((ok) => setTimeout(ok, 5000))]).catch(quiet) : null);
// 아직 이 기기에 없는 사진을 받아 둔다. 받는 대로 each(사진), on() 이 거짓이면 그만둔다. 돌려주는 값은 못 받은 사진의 수
export async function load(list, each = () => {}, on = () => true) {
  const todo = list.filter((p) => !p.blob); let bad = 0;
  for (let i = 0; i < todo.length && on(); i += ALBUM.batch) {
    const some = todo.slice(i, i + ALBUM.batch); let got = []; try { got = unpack(new Uint8Array(await (await call(some[0].card, `/api/album/photos?at=${some.map((p) => p.at).join()}`)).arrayBuffer())) || []; } catch { /* 아래에서 센다 */ }
    for (const p of some) { const g = got.find((q) => q.at === p.at); if (g) { p.blob = new Blob([g.img], { type: 'image/jpeg' }); await photos.keep(p); } else bad++; each(p); }
  }
  return bad;
}

/* ---------- 언제 맞추나 ---------- */
const soonLog = (ms = 4000) => { clearTimeout(t1); t1 = setTimeout(() => { if (live) logs().catch(quiet); }, ms); }, soonAlbum = (ms = 3000) => { clearTimeout(t2); t2 = setTimeout(() => { if (live) album().catch(quiet); }, ms); };
// 사원증을 찍었을 때와 사옥에 이어졌을 때. rec 는 서버의 판번호들. 들어가기 전에 기록을 받아 오되 오래 기다리지는 않는다
export async function hello([v = 0, a = 0] = []) {
  live = true; if (!follows()) return; const s = store.get(); seen.set(store.card, a); soonAlbum();
  if (v !== (s.sync?.v || 0) || s.sync?.open) await Promise.race([logs(store.card, { pull: true }), new Promise((ok) => setTimeout(ok, 5000))]).catch(quiet); soonLog();
}
export const begin = () => { live = true; seen.set(store.card, 0); soonLog(0); soonAlbum(0); }; // 방금 아이디를 만들었다
export const stop = () => { live = false; clearTimeout(t1); clearTimeout(t2); };
export const flush = (keep = false) => { if (live && follows() && (!keep || fresh || Date.now() - pushed > GAP)) logs(store.card, { keep }).catch(quiet); };
// 사원증을 빼기 전에 모두 올린다. 다 올렸으면 ''
export async function finish(card) {
  if (!follows(card)) return ''; const [a, b] = await Promise.allSettled([logs(card), album(card)]), why = (x) => (x.status ? x.message : '서버에 연결하지 못했어요.'); if (a.reason) return why(a.reason); const left = b.reason ? b.reason.left : b.value; return left ? `사진 ${left}장을 서버에 올리지 못했어요.` : b.reason ? why(b.reason) : '';
}
// 다른 기기에서 로그아웃당한 기기: 서버에 이미 있는 것은 여기서 지운다. 다시 로그인하면 받아 온다
export async function wipe(card = store.card) {
  const s = store.get(card), y = s.sync, a = s.album; if (y && !y.open && same(s.log, y.log) && same(marks(s.cards), y.cards || [])) store.set({ log: undefined, cards: undefined, sync: undefined }, card);
  if (a) { const up = new Set(a.list.map((p) => p[0])); for (const p of await photos.local(card)) if (p.kind !== 'video' && up.has(p.at)) await photos.forget(p.id); store.set({ album: a.del.length ? { v: -1, list: [], del: a.del } : undefined }, card); }
}
export function setupRecords(net, onChange) {
  changed = onChange; photos.hook.changed = () => { if (follows()) soonAlbum(); }; net.on('rec', ({ v: [v, a], by }) => { if (by === ME) return; if (v !== store.get().sync?.v) logs(store.card, { pull: true }).catch(quiet); seen.set(store.card, a); if (stale(store.card)) soonAlbum(500); }); net.on('kick', () => flush());
  setInterval(() => { if (!document.hidden) flush(); }, LOG_MS); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(true); }); addEventListener('pagehide', () => flush(true));
}
export const cardsChanged = () => { fresh = true; if (live && follows()) soonLog(); };
