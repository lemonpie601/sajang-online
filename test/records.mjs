// 로그인한 기기를 따라다니는 기록 시험: node test/records.mjs
// 합치기(merge.js)는 그대로 불러 보고, 서버는 기기 둘을 흉내 내어 오간다.
import assert from 'node:assert/strict';
import { marks, mergeCards, mergeLog } from '../public/js/merge.js';
import { pack, unpack } from '../public/js/pack.js';
import { ALBUM } from '../public/js/shared.js';
import { devServer, sleep } from './dev.mjs';

const ADMIN = 'records-admin';
const dev = await devServer(Number(process.env.SMOKE_PORT) || 8818);
let bad = 0;
const check = async (name, fn) => {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (err) {
    bad += 1;
    console.log(`FAIL ${name}\n     ${err.stack || err}`);
  }
};

let n = 0;
async function call(path, { method = 'GET', token, body, admin, from = '' } = {}) {
  const headers = { 'cf-connecting-ip': `10.8.${(n += 1) >> 8}.${n & 255}` };
  if (token) headers.authorization = `Bearer ${token}`;
  if (admin) headers['x-admin-key'] = ADMIN;
  if (from) headers['x-from'] = from;
  if (body && !(body instanceof FormData) && !(body instanceof Uint8Array)) { headers['content-type'] = 'application/json'; body = JSON.stringify(body); }
  return fetch(dev.base + path, { method, headers, body });
}
const api = async (...a) => { const r = await call(...a); return { status: r.status, ...(await r.json()) }; };
const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const hire = (name, extra = {}) => api('/api/join', { method: 'POST', body: form({ name, handle: '', dept: 'creative', gen: '5기', rank: 'staff', motto: '', ...extra }) });
const login = (id, pw) => api('/api/login', { method: 'POST', body: { id, pw } });
const PW = 'mellow-river-88';

const LOG = { date: '2027-01-01', in: '10:00', minutes: 0, rooms: [], cards: 0, chats: 0, items: [], jobs: [], prog: {}, met: [], given: 0, out: '', memo: '' };
const card = (id, at = '2027-01-01', more = {}) => ({ id, name: id, at, ...more });
const ids = (l) => l.map((c) => c.id).join('');
const jpeg = (size, fill = 7) => { const b = new Uint8Array(size).fill(fill); b.set([0xff, 0xd8, 0xff]); return b; };
const shot = (at, size = 900, fill = 7) => ({ at, f: '1F', r: '정문 앞', w: 400, h: 300, img: jpeg(size, fill) });
const T = 1_798_000_000_000;

await check('처음 맞추는 두 기기의 일지는 더해진다', () => {
  const pc = { ...LOG, in: '10:00', clocked: true, minutes: 60, chats: 5, rooms: ['1F 로비'], met: ['모카'], jobs: ['순찰'], prog: { a: [1, 0] }, memo: '컴퓨터에서' };
  const phone = { ...LOG, in: '09:10', clocked: true, minutes: 30, chats: 2, rooms: ['1F 로비', '2F 복도'], met: ['라떼'], prog: { a: [1, 2], b: [1] }, memo: '폰에서', out: '18:00' };
  const m = mergeLog(undefined, phone, pc);
  assert.deepEqual([m.in, m.minutes, m.chats, m.out, m.memo], ['09:10', 90, 7, '18:00', '컴퓨터에서 / 폰에서']);
  assert.deepEqual([m.rooms, m.met, m.jobs, m.prog], [['1F 로비', '2F 복도'], ['모카', '라떼'], ['순찰'], { a: [1, 2], b: [1] }]);
});
await check('이미 맞춘 만큼은 다시 세지 않는다', () => {
  const base = { ...LOG, minutes: 60, chats: 5 }, mine = { ...base, minutes: 70 }, theirs = { ...base, minutes: 65, chats: 6 };
  const m = mergeLog(base, mine, theirs);
  assert.deepEqual([m.minutes, m.chats], [75, 6]);
  assert.deepEqual(mergeLog(base, base, theirs), theirs);
  assert.deepEqual(mergeLog(base, mine, base), mine);
  assert.deepEqual(mergeLog(mine, mine, m), m);
});
await check('날이 다르면 새 날의 일지가 남고, 빈 쪽은 상대를 따른다', () => {
  const old = { ...LOG, date: '2026-12-31', minutes: 300 }, now = { ...LOG, minutes: 3 };
  assert.equal(mergeLog(undefined, old, now), now);
  assert.equal(mergeLog(old, now, { ...old, minutes: 310 }), now);
  assert.equal(mergeLog(undefined, undefined, now), now);
  assert.equal(mergeLog(undefined, now, {}), now);
});
await check('정문에서 찍은 출근 시각이 들어와서 잰 시각을 이긴다', () => {
  assert.equal(mergeLog(undefined, { ...LOG, in: '08:00', chats: 1 }, { ...LOG, in: '09:00', clocked: true }).in, '09:00');
});
await check('명함첩: 처음에는 모두 합치고, 그 뒤로는 지운 것만 빠진다', () => {
  const a = [card('a'), card('b')], b = [card('c', '2026-12-30'), card('b', '2026-12-01')], all = mergeCards(undefined, a, b);
  assert.equal(ids(all), 'abc');
  const base = marks(all), mine = all.filter((c) => c.id !== 'b'), theirs = [card('d'), ...all.filter((c) => c.id !== 'c')];
  assert.equal(ids(mergeCards(base, mine, theirs)), 'ad', '여기서 b, 저기서 c 를 버리고 d 를 받았다');
  assert.equal(ids(mergeCards(base, all.filter((c) => c.id !== 'b'), [card('b', '2027-01-02'), ...all.filter((c) => c.id !== 'b')])), 'bac', '버린 뒤 저쪽에서 새로 받은 명함은 남는다');
  assert.equal(mergeCards(base, all, theirs), theirs);
  assert.equal(mergeCards(base, mine, all), mine);
  assert.equal(mergeCards(base, [card('a', '2027-01-01', { motto: '새 명함' }), ...all.slice(1)], theirs).find((c) => c.id === 'a').motto, '새 명함');
});
await check('묶음은 풀면 그대로이고, 모양이 틀리면 버린다', () => {
  const list = [shot(T, 10), shot(T + 1, 2000, 9)], b = pack(list);
  assert.deepEqual(unpack(b), list);
  for (const x of [b.subarray(0, -1), new Uint8Array([...b, 0]), new Uint8Array(3), new Uint8Array(80)]) assert.equal(unpack(x), null);
});

await dev.start([`ADMIN_KEY:${ADMIN}`]);
const none = await hire('아이디없음'), a = await hire('시험가', { lid: 'rec_one', lpw: PW });
const b = await login('rec_one', PW), other = await hire('시험나', { lid: 'rec_two', lpw: PW });
const put = (token, body) => api('/api/records', { method: 'PUT', token, body: { id: `push${(n += 1)}x`, ...body } });

await check('사진첩까지 열리는 서버라고 답한다', async () => assert.equal((await api('/api/config')).records, true));
await check('아이디가 없는 사원의 기록은 받지 않는다', async () => {
  assert.equal((await put(none.token, { v: 0, log: LOG })).error, 'records_id');
  assert.equal((await api('/api/album', { token: none.token })).error, 'records_id');
  assert.equal((await api('/api/me', { token: none.token })).rec, undefined);
  assert.equal((await api('/api/records')).error, 'auth');
});
await check('한 기기가 올린 일지와 명함첩을 다른 기기가 받는다', async () => {
  assert.deepEqual((await api('/api/me', { token: b.token })).rec, [0, 0]);
  assert.equal((await put(a.token, { v: 0, log: { ...LOG, minutes: 5 }, cards: [card('모카')] })).v, 1);
  assert.deepEqual((await api('/api/me', { token: b.token })).rec, [1, 0]);
  const r = await api('/api/records?v=0', { token: b.token });
  assert.deepEqual([r.v, r.log.minutes, r.cards[0].id, r.ids.length], [1, 5, '모카', 1]);
  assert.deepEqual(await api('/api/records?v=1', { token: b.token }), { status: 200, v: 1, same: true });
});
await check('못 본 판은 덮어쓰지 못하고, 안 보낸 쪽은 그대로다', async () => {
  assert.equal((await put(b.token, { v: 1, log: { ...LOG, minutes: 9 } })).v, 2);
  const late = await put(a.token, { v: 1, log: LOG });
  assert.deepEqual([late.status, late.error], [409, 'records_old']);
  const r = await api('/api/records', { token: a.token });
  assert.deepEqual([r.log.minutes, r.cards.length, r.ids.length], [9, 1, 2]);
});
await check('모양이 틀린 기록은 거절한다', async () => {
  for (const body of [{ v: 2, log: [] }, { v: 2, log: { date: 'x' } }, { v: 2, cards: {} }, { v: 2, cards: Array(301).fill(card('x')) }, { v: 2, cards: [1] }, { v: '2', log: LOG }, { v: 2, id: '<b>', log: LOG }]) assert.equal((await put(a.token, body)).error, 'bad_request');
  assert.equal((await put(a.token, { v: 2, log: { ...LOG, memo: 'ㄱ'.repeat(50_000) } })).error, 'too_large');
  assert.equal((await api('/api/me', { token: a.token })).rec[0], 2);
});
await check('남의 기록은 볼 수 없다', async () => {
  assert.deepEqual(await api('/api/records', { token: other.token }), { status: 200, v: 0, same: true });
  assert.deepEqual((await api('/api/album', { token: other.token })).v, 0);
});

const up = (token, list) => api('/api/album', { method: 'POST', token, body: pack(list) });
const down = async (token, at) => unpack(new Uint8Array(await (await call(`/api/album/photos?at=${at.join()}`, { token })).arrayBuffer()));
await check('한 기기에서 올린 사진을 다른 기기가 그대로 받는다', async () => {
  const r = await up(a.token, [shot(T + 2, 1200, 3), shot(T + 1, 800, 4)]);
  assert.deepEqual([r.v, r.took], [1, [T + 2, T + 1]]);
  const i = await api('/api/album?v=0', { token: b.token });
  assert.deepEqual([i.v, i.list, i.gone, i.max], [1, [[T + 2, '1F', '정문 앞', 400, 300], [T + 1, '1F', '정문 앞', 400, 300]], [], ALBUM.max]);
  assert.equal((await api('/api/album?v=1', { token: b.token })).same, true);
  assert.deepEqual((await down(b.token, [T + 1])), [shot(T + 1, 800, 4)]);
  assert.deepEqual(await down(other.token, [T + 1]), [], '남의 사진은 나오지 않는다');
});
await check('같은 사진을 또 올려도 하나이고, 지운 사진은 다시 올라가지 않는다', async () => {
  assert.deepEqual((await up(b.token, [shot(T + 1)])).took, [T + 1]);
  assert.equal((await down(b.token, [T + 1]))[0].img.length, 800);
  assert.equal((await api('/api/album/drop', { method: 'POST', token: b.token, body: { at: [T + 1] } })).v, 3);
  const i = await api('/api/album?v=1', { token: a.token });
  assert.deepEqual([i.list.length, i.gone], [1, [T + 1]]);
  assert.deepEqual((await up(a.token, [shot(T + 1)])).took, []);
});
await check('사진이 아니거나 너무 크거나 많으면 거절한다', async () => {
  assert.equal((await up(a.token, [{ ...shot(T + 9), img: new Uint8Array(500) }])).error, 'image');
  assert.equal((await up(a.token, [shot(T + 9, ALBUM.bytes + 1)])).error, 'too_large');
  assert.equal((await up(a.token, Array.from({ length: 9 }, (_, i) => shot(T + 20 + i, 100)))).error, 'bad_request');
  assert.equal((await up(a.token, [{ ...shot(5) }])).error, 'bad_request');
  assert.equal((await api('/api/album', { method: 'POST', token: a.token, body: { a: 1 } })).error, 'bad_request');
  assert.equal((await api('/api/album/photos?at=1', { token: a.token })).error, 'bad_request');
});
await check(`한 사람의 사진첩은 ${ALBUM.max}장까지 받고, 넘친 것은 안 받았다고 답한다`, async () => {
  let got = 0;
  for (let i = 0; i < ALBUM.max + 8; i += 8) got += (await up(other.token, Array.from({ length: 8 }, (_, j) => shot(T + 100 + i + j, 60)))).took.length;
  assert.equal(got, ALBUM.max);
  assert.equal((await api('/api/album', { token: other.token })).list.length, ALBUM.max);
});
await check('접속해 있는 창에 새 기록을 누가 올렸는지와 함께 알린다', async () => {
  const ws = new WebSocket(`${dev.base.replace('http', 'ws')}/ws`), seen = [];
  ws.onmessage = (e) => seen.push(...[JSON.parse(e.data)].flat());
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  ws.send(JSON.stringify({ t: 'hello', token: b.token, f: '1F', x: 0, y: 0, z: 0, h: 0 }));
  await sleep(400);
  assert.deepEqual(seen.find((m) => m.t === 'welcome').rec, [2, 3 + 1]);
  await api('/api/records', { method: 'PUT', token: b.token, from: 'win1', body: { v: 2, id: 'pushmine1', log: LOG } });
  await put(a.token, { v: 3, log: LOG });
  await up(a.token, [shot(T + 50)]);
  await sleep(300);
  assert.deepEqual(seen.filter((m) => m.t === 'rec').map((m) => [m.v, m.by]), [[[3, 4], 'win1'], [[4, 4], ''], [[4, 5], '']]);
  ws.close();
});
await check('로그아웃한 기기로는 꺼낼 수 없고, 관리자에게는 크기만 보인다', async () => {
  const c = await login('rec_one', PW);
  await api('/api/login', { method: 'DELETE', token: c.token });
  assert.equal((await api('/api/records', { token: c.token })).error, 'auth');
  assert.equal((await call('/api/album/photos?at=' + (T + 2), { token: c.token })).status, 401);
  assert.ok((await api('/api/admin/usage', { admin: true })).albums > 1000);
  assert.ok(!JSON.stringify(await api('/api/admin/list', { admin: true })).includes('모카'));
});
await check('퇴사하면 일지, 명함첩, 사진첩이 서버에서 모두 지워진다', async () => {
  const was = (await api('/api/admin/usage', { admin: true })).albums, mine = ALBUM.max * 60;
  await api('/api/me', { method: 'DELETE', token: other.token });
  await sleep(300);
  assert.equal((await api('/api/admin/usage', { admin: true })).albums, was - mine);
});
await check('서버를 다시 켜도 기록과 사진이 남는다', async () => {
  await dev.stop();
  const { readdirSync } = await import('node:fs'), { join } = await import('node:path'), { DatabaseSync } = await import('node:sqlite');
  const files = readdirSync(dev.state, { recursive: true }).filter((f) => f.endsWith('.sqlite')).map((f) => join(dev.state, f));
  const all = files.map((f) => { const db = new DatabaseSync(f, { readOnly: true }), has = (t) => db.prepare("SELECT 1 FROM sqlite_master WHERE name = ?").get(t); const r = { boxes: has('boxes') && db.prepare('SELECT COUNT(*) AS n FROM boxes').get().n, records: has('records') && db.prepare('SELECT COUNT(*) AS n FROM records').get().n, photos: has('photos') && db.prepare('SELECT COUNT(*) AS n FROM photos').get().n }; db.close(); return r; });
  assert.deepEqual([all.find((r) => r.boxes !== undefined).boxes, all.find((r) => r.records !== undefined).records, all.reduce((s, r) => s + (r.photos || 0), 0)], [1, 1, 2]);
  await dev.start([`ADMIN_KEY:${ADMIN}`]);
  assert.equal((await api('/api/records', { token: a.token })).v, 4);
  assert.equal((await down(b.token, [T + 2]))[0].img.length, 1200);
});

await dev.close();
console.log(bad ? `\n${bad}개 실패` : '\n모두 통과');
process.exit(bad ? 1 : 0);
