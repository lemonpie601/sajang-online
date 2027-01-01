// 사진첩의 저장소. 사진은 이 브라우저에, 사원증마다 따로 둔다. 캐릭터 그림(localdb.js)과 DB를 나눠서 서로의 버전에 묶이지 않는다.
// 아이디가 있는 사원의 사진은 서버에도 있다. 서버와 맞추는 일은 records.js 가 하고, 여기서는 store 의 album(서버에 있는 사진의 목록)을 같이 보여 주기만 한다
import { ALBUM } from '../shared.js';
import { store } from '../net.js';
export const max = (card = store.card) => (store.get(card).login ? ALBUM.max : ALBUM.local);
export const MAX_VIDEOS = 20; // 동영상은 용량이 커서 이 브라우저에만 따로 보관한다
export const hook = { changed() {} }; // 찍거나 지웠을 때
const mem = new Map(); // IndexedDB를 못 쓰는 곳에서는 창을 닫을 때까지만 기억한다
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('sajang-photos', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('photos');
  r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => no(r.error);
});
async function run(mode, work) {
  const db = await open();
  try { return await new Promise((ok, no) => { const tx = db.transaction('photos', mode), out = work(tx.objectStore('photos')); tx.oncomplete = () => ok(out); tx.onerror = tx.onabort = () => no(tx.error); }); }
  finally { db.close(); }
}
// 이 기기에 있는 사진. 새것부터. 한 장: { id, card, at 찍은 시각, floor, room, w, h, blob }
export async function local(card = store.card) {
  const out = [...mem.values()].filter((p) => p.card === card);
  try { await run('readonly', (s) => { const r = s.openCursor(); r.onsuccess = () => { const c = r.result; if (c) { if (c.value.card === card) out.push(c.value); c.continue(); } }; }); } catch { /* 저장소를 못 읽으면 이번에 찍은 것만 */ }
  return out.sort((a, b) => b.at - a.at);
}
// 서버에만 있는 것까지. 그런 사진은 blob 이 null 이고 records.js 의 load 로 받는다
export async function list(card = store.card) {
  const out = await local(card), s = store.get(card), a = s.login && s.album; if (!a) return out; const skip = new Set([...out.map((p) => p.at), ...a.del]);
  for (const [at, floor, room, w, h] of a.list) if (!skip.has(at)) out.push({ id: `${card}/${at}`, card, at, floor, room, w, h, blob: null }); return out.sort((a, b) => b.at - a.at);
}
let last = 0, line = Promise.resolve();
async function put(canvas, { floor, room, card = store.card, at = Date.now() }) {
  const blob = await new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('사진을 만들지 못했어요. 다시 찍어 주세요.'))), 'image/jpeg', 0.88)), p = { id: `${card}/${at}`, card, at, floor, room, w: canvas.width, h: canvas.height, blob }; let kept = true;
  try { await run('readwrite', (s) => { s.put(p, p.id); }); } catch { mem.set(p.id, p); kept = false; }
  for (const o of (await list(card)).filter((x) => x.kind !== 'video').slice(max(card))) await remove(o.id); hook.changed();
  return { ...p, kept };
}
async function putVideo(blob, poster, { floor, room, w, h, dur, mime, card = store.card, at = Date.now() }) {
  const p = { id: `${card}/${at}`, card, at, floor, room, w, h, kind: 'video', dur: Math.max(1, Math.round(dur || 1)), mime: mime || blob.type || 'video/webm', blob, poster }; let kept = true;
  try { await run('readwrite', (s) => { s.put(p, p.id); }); } catch { mem.set(p.id, p); kept = false; }
  for (const o of (await local(card)).filter((x) => x.kind === 'video').slice(MAX_VIDEOS)) await forget(o.id);
  return { ...p, kept };
}
// 이어서 찍어도 차례대로 넣는다. kept 가 false 면 창을 닫을 때 사라진다
export function add(canvas, info = {}) { const at = info.at ?? (last = Math.max(last + 1, Date.now())), go = line.then(() => put(canvas, { card: store.card, ...info, at })); line = go.catch(() => {}); return go; }
export function addVideo(blob, poster, info = {}) { const at = info.at ?? (last = Math.max(last + 1, Date.now())), go = line.then(() => putVideo(blob, poster, { card: store.card, ...info, at })); line = go.catch(() => {}); return go; }
// 이 기기에서만 지운다
export async function forget(id) { mem.delete(id); try { await run('readwrite', (s) => { s.delete(id); }); } catch { /* 없던 것과 같다 */ } }
export async function clear(card = store.card) { for (const p of await local(card)) await forget(p.id); }
// 사진첩에서 지운다. 사진은 서버와 다른 기기에서도 지우게 적어 두고, 동영상은 이 기기에서만 지운다
export async function remove(id, isVideo = false) { const [card, at] = id.split('/'), s = store.get(card); if (!isVideo && s.login) { const a = { v: 0, list: [], del: [], ...s.album }; store.set({ album: { ...a, del: [...a.del, Number(at)] } }, card); } await forget(id); if (!isVideo) hook.changed(); }
// 서버에서 받은 사진을 이 기기에도 둔다. 받는 사이에 지운 사진이면 그만둔다
export async function keep(p) { const a = store.get(p.card).album; if (!a || a.del.includes(p.at) || !a.list.some((x) => x[0] === p.at)) return; try { await run('readwrite', (s) => { s.put(p, p.id); }); } catch { mem.set(p.id, p); } }
