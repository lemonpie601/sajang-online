// 사진첩의 저장소. 사진은 이 브라우저에만, 사원증마다 따로 둔다. 캐릭터 그림(localdb.js)과 DB를 나눠서 서로의 버전에 묶이지 않는다
import { store } from '../net.js';
export const MAX = 60;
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
// 새것부터. 한 장: { id, card, at 찍은 시각, floor, room, w, h, blob }
export async function list(card = store.card) {
  const out = [...mem.values()].filter((p) => p.card === card);
  try { await run('readonly', (s) => { const r = s.openCursor(); r.onsuccess = () => { const c = r.result; if (c) { if (c.value.card === card) out.push(c.value); c.continue(); } }; }); } catch { /* 저장소를 못 읽으면 이번에 찍은 것만 */ }
  return out.sort((a, b) => b.at - a.at);
}
let last = 0, line = Promise.resolve();
async function put(canvas, { floor, room, card = store.card, at = Date.now() }) {
  const blob = await new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('사진을 만들지 못했어요. 다시 찍어 주세요.'))), 'image/jpeg', 0.88)), p = { id: `${card}/${at}`, card, at, floor, room, w: canvas.width, h: canvas.height, blob }; let kept = true;
  try { await run('readwrite', (s) => { s.put(p, p.id); }); } catch { mem.set(p.id, p); kept = false; }
  for (const o of (await list(card)).slice(MAX)) await remove(o.id);
  return { ...p, kept };
}
// 이어서 찍어도 차례대로 넣는다. kept 가 false 면 창을 닫을 때 사라진다
export function add(canvas, info = {}) { const at = info.at ?? (last = Math.max(last + 1, Date.now())), go = line.then(() => put(canvas, { card: store.card, ...info, at })); line = go.catch(() => {}); return go; }
export async function remove(id) { mem.delete(id); try { await run('readwrite', (s) => { s.delete(id); }); } catch { /* 없던 것과 같다 */ } }
export async function clear(card = store.card) { for (const p of await list(card)) await remove(p.id); }
