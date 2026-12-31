// 서버가 없을 때 올린 그림을 이 브라우저에만 저장한다. {상태: dataURL}
let mem = null; // IndexedDB를 못 쓰는 곳에서는 창을 닫을 때까지만 기억한다
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('sajang-online', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('sprites');
  r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => no(r.error);
});
async function run(mode, work) {
  const db = await open();
  try { return await new Promise((ok, no) => { const tx = db.transaction('sprites', mode), out = work(tx.objectStore('sprites')); tx.oncomplete = () => ok(out); tx.onerror = tx.onabort = () => no(tx.error); }); }
  finally { db.close(); }
}
export async function getSprites() {
  if (mem) return { ...mem };
  try { const out = {}; await run('readonly', (s) => { const r = s.openCursor(); r.onsuccess = () => { const c = r.result; if (c) { out[c.key] = c.value; c.continue(); } }; }); return out; }
  catch { return {}; }
}
// 통째로 바꿔 넣는다. 저장하지 못하면 false
export async function setSprites(map) {
  try { await run('readwrite', (s) => { s.clear(); for (const [k, v] of Object.entries(map)) s.put(v, k); }); mem = null; return true; }
  catch { mem = { ...map }; return false; }
}
// 몇 장만 바꾼다. {상태: dataURL 또는 null(지우기)}
export async function patchSprites(changes) { const map = await getSprites(); for (const [k, v] of Object.entries(changes)) if (v) map[k] = v; else delete map[k]; return setSprites(map); }
export async function clearSprites() { mem = null; try { await run('readwrite', (s) => { s.clear(); }); } catch {} }
// JSON으로 저장할 때는 빠지는 그림 묶음. localStorage가 dataURL로 넘치지 않게 한다.
export const asSrc = (map) => Object.defineProperty({ ...map }, 'toJSON', { value: () => undefined });
// 저장된 프로필에 그림을 붙여 준다 (처음 켤 때 사용)
export async function withSprites(profile) {
  const src = await getSprites(), sp = {};
  for (const k of Object.keys(src)) sp[k] = profile.sp?.[k] || 1;
  return { ...profile, sp, src: asSrc(src) };
}
