// 보물찾기 시험: node test/play-hunt.mjs. 자리 고르기와 날 바뀜은 바로 부르고, 나머지는 서버를 띄워 여럿이 찾는다.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { ALL, LOST, PLAN, SPOTS, spotsOf } from '../public/js/play/spots.js';
import { kst } from '../public/js/time.js';
import { Hunt } from '../src/play/hunt.js';
import { devServer, sleep } from './dev.mjs';

const PORT = Number(process.env.SMOKE_PORT) || 8851;
const ADMIN = 'test-admin-key';
let bad = 0;
let n = 0;
const check = async (name, fn) => {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (err) {
    bad += 1;
    console.log(`FAIL ${name}\n     ${err.stack || err}`);
  }
};
const DAY = 86_400_000;
const key = (s) => `${s.f}:${s.x},${s.y},${s.z}`;

await check('자리 목록', () => {
  const min = { '1F': 14, '2F': 10, '3F': 10, RF: 8 };
  assert.deepEqual(Object.keys(SPOTS), Object.keys(min));
  const hints = new Set();
  for (const [f, list] of Object.entries(SPOTS)) {
    assert.ok(list.length >= min[f], f);
    for (const [x, y, z, hint] of list) { // 1층은 정문 로비만큼 앞으로 더 나가 있다
      for (const v of [x, y]) assert.ok(Number.isInteger(v) && v > 2200 && v < (f === '1F' ? 6090 : 5800), `${f} ${x},${y}`);
      assert.ok(z >= 0 && z <= 120);
      assert.match(hint, /[가-힣].*[.]$/);
      hints.add(hint);
    }
  }
  assert.equal(hints.size, Object.values(SPOTS).flat().length);
});

await check('그날의 자리: 늘 같고, 이틀 잇달아 겹치지 않고, 고루 나온다', () => {
  const seen = new Set();
  let before = [];
  for (let i = 0, t = Date.parse('2026-06-01'); i < 1500; i += 1, t += DAY) {
    const day = new Date(t).toISOString().slice(0, 10);
    const list = spotsOf(day).map((s) => ({ ...s }));
    assert.deepEqual(list.map((s) => s.f), PLAN);
    assert.deepEqual(list.map((s) => s.n), [0, 1, 2, 3, 4]);
    assert.equal(new Set(list.map((s) => s.k)).size, Object.keys(LOST).length);
    const keys = list.map(key);
    assert.equal(new Set(keys).size, 5);
    assert.ok(!keys.some((k) => before.includes(k)), day);
    spotsOf('2020-01-01');
    assert.deepEqual(spotsOf(day), list);
    keys.forEach((k) => seen.add(k));
    before = keys;
  }
  assert.equal(seen.size, Object.values(SPOTS).flat().length);
});

await check('날이 바뀌면 새로 시작하고, 저장할 수 없으면 메모리에만 둔다', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE users (id TEXT, name TEXT, hidden INTEGER, banned INTEGER)');
  db.exec("INSERT INTO users VALUES ('a', '가온', 0, 0), ('b', '나래', 0, 0)");
  const out = [];
  let can = true;
  const o = { rows: (q, ...v) => (v.length ? db.prepare(q).all(...v) : (db.exec(q), [])), send: (ws, m) => out.push(m), canSave: () => can };
  const real = Date.now;
  try {
    Date.now = () => Date.parse('2026-07-01T23:59:58+09:00');
    let h = new Hunt({ o });
    h.migrate();
    const at = (id, s) => ({ id, rank: 'staff', f: s.f, x: s.x, y: s.y, z: 0 });
    const find = (id, i, d = '2026-07-01') => { h.hunt(null, at(id, spotsOf(d)[i]), { n: i, d }); return out.pop(); };
    for (let i = 0; i < 5; i += 1) assert.equal(find('a', i).got, i);
    assert.equal(find('b', 0).mask, 1);
    const s = h.state(null, { id: 'b' });
    assert.deepEqual([s.day, s.mask, s.n, s.top, s.left], ['2026-07-01', 1, 1, [{ id: 'a', name: '가온' }], 2000]);
    h = new Hunt({ o }); // 서버가 다시 떠도 남는다
    assert.equal(h.state(null, { id: 'a' }).mask, ALL);
    Date.now = () => Date.parse('2026-07-02T00:00:01+09:00');
    assert.deepEqual(h.state(null, { id: 'a' }), { day: '2026-07-02', mask: 0, n: 0, top: [], left: DAY - 1000 });
    assert.equal(find('b', 1).day, '2026-07-02'); // 어제 것을 주우면 오늘 것을 알려 준다
    assert.equal(h.state(null, { id: 'b' }).mask, 0);
    can = false;
    assert.equal(find('b', 1, '2026-07-02').mask, 2);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM hunt').get().n, 2);
    can = true;
    assert.equal(find('b', 0, '2026-07-02').mask, 3);
    assert.deepEqual({ ...db.prepare('SELECT * FROM hunt').get() }, { user_id: 'b', day: '2026-07-02', mask: 3, done_at: null });
  } finally {
    Date.now = real;
  }
});

const dev = await devServer(PORT);
const post = (path, body, headers = {}) => fetch(`${dev.base}${path}`, { method: 'POST', body, headers });
async function enter(name, pos = {}, extra = {}) {
  const f = new FormData();
  for (const [k, v] of Object.entries({ name, handle: '', dept: 'creative', gen: '5기', rank: 'staff', motto: '', ...extra })) f.set(k, v);
  const r = await post('/api/join', f, { 'cf-connecting-ip': `10.2.0.${n += 1}` });
  const { token, profile } = await r.json();
  return link({ token, id: profile.id }, pos);
}
async function link(who, pos = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  const c = { ...who, ws, inbox: [] };
  ws.addEventListener('message', (e) => { if (e.data !== 'pong') for (const m of [JSON.parse(e.data)].flat()) if (m.t !== 'moves') c.inbox.push(m); });
  c.send = (m) => ws.send(JSON.stringify(m));
  c.wait = async (t, match = () => true, ms = 3000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(15)) {
      const i = c.inbox.findIndex((m) => m.t === t && match(m));
      if (i >= 0) return c.inbox.splice(i, 1)[0];
    }
    throw new Error(`'${t}' 가 오지 않음: ${JSON.stringify(c.inbox).slice(0, 400)}`);
  };
  c.state = async () => { c.send({ t: 'pl' }); return (await c.wait('pl')).hunt; };
  c.go = (s, dx = 0, dy = 0) => c.send({ t: 'floor', f: s.f, x: s.x + dx, y: s.y + dy, z: 0 });
  c.find = async (s, d = today) => { c.go(s, 60, 30); c.send({ t: 'hunt', n: s.n, d }); return c.wait('hunt'); };
  await new Promise((ok, no) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', no, { once: true }); });
  c.send({ t: 'hello', token: who.token, f: '1F', x: 4000, y: 4800, b: 1, g: 1, ...pos });
  await c.wait('welcome');
  return c;
}
const today = kst().date;
const list = spotsOf(today);

try {
  await dev.start([`ADMIN_KEY:${ADMIN}`]);
  const [A, B, C, D, E] = [await enter('가온'), await enter('나래'), await enter('다솜'), await enter('라온'), await enter('마루')];
  const T = await enter('바다', {}, { rank: 'trainee', gen: '예비', dept: 'trainee' });

  await check('들어오면 오늘 것을 알려 준다', async () => {
    const s = await A.state();
    assert.deepEqual([s.day, s.mask, s.n, s.top], [today, 0, 0, []]);
    assert.ok(s.left > 0 && s.left <= DAY);
  });

  await check('멀거나 다른 층이면 줍지 못한다', async () => {
    A.go(list[0], 251);
    A.send({ t: 'hunt', n: 0, d: today });
    assert.deepEqual(await A.wait('hunt'), { t: 'hunt', no: 0 });
    A.send({ t: 'hunt', n: 4, d: today });
    assert.equal((await A.wait('hunt')).no, 4);
    A.go({ ...list[2], f: '1F' });
    A.send({ t: 'hunt', n: 2, d: today });
    assert.equal((await A.wait('hunt')).no, 2);
    assert.equal((await A.state()).mask, 0);
  });

  await check('하나씩 줍고, 남의 것은 그대로다', async () => {
    const m = await A.find(list[0]);
    assert.deepEqual([m.got, m.mask, m.n], [0, 1, 0]);
    const again = await A.find(list[0]);
    assert.deepEqual([again.got, again.mask], [undefined, 1]);
    assert.equal((await B.state()).mask, 0);
    assert.equal((await B.find(list[0])).mask, 1);
  });

  await check('엉터리 값과 잦은 메시지', async () => {
    await sleep(5000);
    B.go(list[1]);
    for (const m of [{ n: 7, d: today }, { n: -1, d: today }, { n: '1', d: today }, { n: 1, d: '1999-01-01' }, { n: 1 }]) B.send({ t: 'hunt', ...m });
    for (let i = 0; i < 5; i += 1) assert.deepEqual([(await B.wait('hunt')).mask], [1]);
    for (let i = 0; i < 8; i += 1) B.send({ t: 'hunt', n: 1, d: today });
    assert.equal((await B.wait('hunt')).got, 1);
    await sleep(200);
    assert.equal(B.inbox.filter((m) => m.t === 'hunt').length, 0);
  });

  await check('다 찾으면 그 사원에게만 알리고, 먼저 찾은 셋의 이름이 남는다', async () => {
    for (const s of list.slice(1)) await A.find(s);
    const a = await A.state();
    assert.deepEqual([a.mask, a.n, a.top], [ALL, 1, [{ id: A.id, name: '가온' }]]);
    assert.ok(!C.inbox.some((m) => m.t === 'hunt'));
    for (const c of [C, D, E]) for (const s of list) await c.find(s);
    const s = await B.state();
    assert.deepEqual([s.mask, s.n, s.top.map((t) => t.name)], [3, 4, ['가온', '다솜', '라온']]);
  });

  await check('예비사원은 1층 두 개를 줍는다', async () => {
    assert.equal((await T.find(list[0])).mask, 1);
    assert.equal((await T.find(list[1])).mask, 3);
    T.send({ t: 'floor', f: '2F', x: list[2].x, y: list[2].y, z: 0 });
    T.send({ t: 'hunt', n: 2, d: today });
    assert.equal((await T.wait('hunt')).no, 2);
    assert.equal((await T.state()).n, 4);
  });

  await check('가려진 사원과 퇴사한 사원의 이름은 나오지 않는다', async () => {
    const act = (id, action) => post('/api/admin/action', JSON.stringify({ id, action }), { 'x-admin-key': ADMIN, 'content-type': 'application/json' });
    assert.equal((await act(A.id, 'hide')).status, 200);
    assert.deepEqual((await B.state()).top.map((t) => t.name), ['다솜', '라온', '마루']);
    assert.equal((await act(C.id, 'delete')).status, 200);
    assert.equal((await act(D.id, 'ban')).status, 200);
    const s = await B.state();
    assert.deepEqual([s.n, s.top.map((t) => t.name)], [1, ['마루']]);
  });

  await check('서버가 다시 떠도 오늘 찾은 것이 남는다', async () => {
    await sleep(300);
    await dev.stop();
    await dev.start([`ADMIN_KEY:${ADMIN}`]);
    const b = await link(B);
    assert.deepEqual([(await b.state()).mask, (await b.state()).n], [3, 1]);
    assert.equal((await b.find(list[2])).mask, 7);
  });
} finally {
  await dev.close();
}
console.log(bad ? `${bad}개 실패` : '모두 통과');
process.exit(bad ? 1 : 0);
