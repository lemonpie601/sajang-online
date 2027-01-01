// 로컬 wrangler dev 를 띄워 서버 동작을 확인한다: npm test
import { readdirSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { DROPS, LIMITS, NEAR, OFFER_MS, POSTS, SPRITES, packKey } from '../public/js/shared.js';
import { BOARDS, CAP } from '../public/js/boardcore.js';
import { TUBE, TV, TVS } from '../public/js/tv/core.js';
import { devServer, sleep } from './dev.mjs';

const PORT = Number(process.env.SMOKE_PORT) || 8799;
const ADMIN = 'test-admin-key';
const CODE = 'test-staff-code';
const dev = await devServer(PORT);
const { base: BASE, state, start, stop } = dev;

const sockets = [];
let passed = 0;
let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`ok   ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL ${name}\n     ${err.stack || err}`);
  }
}

async function api(path, { method = 'GET', token, body, headers = {}, admin } = {}) {
  const h = { ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  if (admin) h['x-admin-key'] = admin;
  if (body && !(body instanceof FormData) && !(body instanceof Uint8Array)) {
    h['content-type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const res = await fetch(BASE + path, { method, headers: h, body });
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json()
    : type.startsWith('image/') || type === 'application/octet-stream' ? new Uint8Array(await res.arrayBuffer()) : await res.text();
  return { status: res.status, headers: res.headers, data };
}

const PNG = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));

function form(fields) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}
const person = (name, extra = {}) => ({ name, handle: '', dept: 'creative', gen: '5기', rank: 'staff', motto: '', code: CODE, ...extra });
const joinUser = (fields) => api('/api/join', { method: 'POST', body: form(fields) });
const putSprite = (token, state, body = PNG) => api(`/api/sprite/${state}`, { method: 'PUT', token, body, headers: { 'content-type': 'image/png' } });
const delSprite = (token, state) => api(`/api/sprite/${state}`, { method: 'DELETE', token });

async function connect(token, pos = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  sockets.push(ws);
  const c = { ws, inbox: [], frames: [], moves: [], closed: false };
  ws.addEventListener('message', (e) => {
    if (e.data === 'pong') { c.pong = true; return; }
    const data = JSON.parse(e.data);
    c.frames.push(data);
    for (const m of [data].flat()) {
      if (m.t === 'welcome') c.me = m.id;
      if (m.t !== 'moves') { c.inbox.push(m); continue; }
      // 묶음은 원래 모양대로 moves 에 두고, 시험하기 쉽게 남의 것은 한 사람씩 move 로도 넣는다.
      c.moves.push(m);
      for (const [id, x, y, z, h, a] of m.l) if (id !== c.me) c.inbox.push({ t: 'move', id, x, y, z, h, a });
    }
  });
  ws.addEventListener('close', () => { c.closed = true; });
  c.send = (m) => ws.send(typeof m === 'string' ? m : JSON.stringify(m));
  c.wait = async (t, match = () => true, ms = 3000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const i = c.inbox.findIndex((m) => m.t === t && match(m));
      if (i >= 0) return c.inbox.splice(i, 1)[0];
      await sleep(20);
    }
    throw new Error(`'${t}' 메시지를 받지 못함. 받은 것: ${JSON.stringify(c.inbox).slice(0, 500)}`);
  };
  c.none = async (t, ms = 300) => {
    await sleep(ms);
    assert.equal(c.inbox.filter((m) => m.t === t).length, 0, `'${t}' 메시지가 오면 안 됨`);
  };
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', () => reject(new Error('접속 실패')), { once: true });
  });
  if (token) c.send({ t: 'hello', token, f: '1F', x: 10, y: 20, ...pos });
  return c;
}

const upgradeStatus = (origin) => new Promise((resolve, reject) => {
  const headers = {
    connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13',
    'sec-websocket-key': Buffer.from('0123456789abcdef').toString('base64'),
  };
  if (origin) headers.origin = origin;
  const req = httpRequest({ host: '127.0.0.1', port: PORT, path: '/ws', headers });
  req.on('upgrade', (res, socket) => { socket.destroy(); resolve(res.statusCode); });
  req.on('response', (res) => { res.resume(); resolve(res.statusCode); });
  req.on('error', reject);
  req.end();
});

// 물건, 서류 그림, 건네기, 스위치. 앞의 시험과 섞이지 않게 사람을 새로 만들고 IP도 따로 쓴다.
let lastIp = 0;
const newIp = () => `10.0.0.${lastIp += 1}`;
const hire = async (name, extra = {}, ip = newIp()) => {
  const r = await api('/api/join', { method: 'POST', body: form(person(name, extra)), headers: { 'cf-connecting-ip': ip } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return { token: r.data.token, id: r.data.profile.id, profile: r.data.profile, ip };
};
const trainee = { rank: 'trainee', dept: 'trainee', gen: '예비', code: '' };
const adminAct = (id, action) => api('/api/admin/action', { method: 'POST', admin: ADMIN, body: { id, action } });
const report = (from, id) => api('/api/report', { method: 'POST', token: from.token, body: { id, reason: '시험' }, headers: { 'cf-connecting-ip': from.ip } });
const hush = async (...list) => { await sleep(150); for (const c of list) c.inbox.length = 0; };
// 서버를 끈 동안 저장소를 들여다보고 고친다
const openDb = () => {
  const file = readdirSync(state, { recursive: true, withFileTypes: true })
    .find((f) => f.name.endsWith('.sqlite') && f.name !== 'metadata.sqlite' && f.parentPath.includes('Office'));
  const conn = new DatabaseSync(join(file.parentPath, file.name));
  conn.exec('PRAGMA busy_timeout = 10000'); // 막 끈 서버가 아직 파일을 놓지 않았을 수 있다
  return conn;
};
// 접속하고 welcome 을 받은 뒤 {ws…, id, welcome} 를 돌려준다.
const enter = async (who, pos = {}) => {
  const c = await connect(who.token, { f: '2F', x: 1000, y: 1000, ...pos });
  c.welcome = await c.wait('welcome');
  c.id = who.id;
  return c;
};

async function items() {
  const P = await hire('피', { no: ' sc-05-002 ', things: '{"thing1":{"n":"  수제 쿠키\\u0000","k":"food"},"thing2":{"n":"도시락 가방","k":"thing"}}' });
  const Q = await hire('큐');
  const R = await hire('아르', trainee);
  const putMe = (who, fields) => api('/api/me', { method: 'PUT', token: who.token, body: form(fields) });

  await check('사번과 물건 설명 필드', async () => {
    assert.equal(P.profile.no, 'SC-05-002');
    assert.deepEqual(P.profile.things, { thing1: { n: '수제 쿠키', k: 'food' }, thing2: { n: '도시락 가방', k: 'thing' } });
    assert.deepEqual((await putMe(P, { motto: '간식' })).data.profile.things, P.profile.things);
    assert.equal((await putMe(P, { motto: '간식' })).data.profile.no, 'SC-05-002');
    for (const no of ['SC', '사번-1', 'SC-12345', 'ABCDE-1', 'SC-1-2-3-4', 'ABCD-1234-1234-1234', '<b>-1']) {
      const r = await putMe(P, { no });
      assert.deepEqual([r.status, r.data.error], [400, 'no'], no);
    }
    assert.equal((await putMe(Q, { no: 'q-1' })).data.profile.no, 'Q-1');
    assert.equal((await putMe(Q, { no: '' })).data.profile.no, '');
    for (const things of [
      '', '{', '[]', 'null', '3', '{"thing5":{"n":"a","k":"thing"}}', '{"idle":{"n":"a","k":"thing"}}', '{"__proto__":{"n":"a","k":"thing"}}',
      '{"thing1":null}', '{"thing1":"컵"}', '{"thing1":{"n":1,"k":"thing"}}', '{"thing1":{"n":"a"}}', '{"thing1":{"n":"a","k":"trash"}}', '{"thing1":{"n":"a","k":["thing"]}}',
    ]) {
      const r = await putMe(Q, { things });
      assert.deepEqual([r.status, r.data.error], [400, 'things'], things);
    }
    const long = (await putMe(Q, { things: '{"thing1":{"n":"가나다라마바사아자차카타파하","k":"drink","url":"x"},"thing2":{"n":" ","k":"thing"}}' })).data.profile.things;
    assert.deepEqual(long, { thing1: { n: '가나다라마바사아자차카타', k: 'drink' }, thing2: { n: '물건', k: 'thing' } });
  });
  await check('증명사진, 사원증, 물건 그림도 같은 규칙', async () => {
    for (const s of ['photo', 'card', 'thing1']) {
      assert.equal((await putSprite(P.token, s)).data.profile.sp[s], 1);
      assert.equal((await api(`/api/sprite/${P.id}/${s}?v=1`)).status, 200);
      assert.equal((await putSprite(P.token, s, new TextEncoder().encode('<svg>'))).data.error, 'image');
      assert.equal((await putSprite(P.token, s, new Uint8Array(300 * 1024 + 1))).status, 413);
    }
    assert.equal((await putSprite(P.token, 'thing5')).status, 400);
    assert.deepEqual((await delSprite(P.token, 'card')).data.profile.sp, { photo: 1, thing1: 1 });
    assert.equal((await api(`/api/sprite/${P.id}/card?v=1`)).status, 404);
    assert.deepEqual((await putSprite(P.token, 'card')).data.profile.sp, { card: 2, photo: 1, thing1: 1 });
  });

  let p = await enter(P);
  const q = await enter(Q, { x: 1200 });
  const r = await enter(R, { f: '1F' });
  const all = [p, q, r];
  const thing = (v = 1) => ({ o: P.id, s: 'thing1', v, n: '수제 쿠키', k: 'food' });
  const hold = async (c, i, u) => {
    await sleep((c.held || 0) + 210 - Date.now()); // hold 는 초당 5번
    c.held = Date.now();
    c.send({ t: 'hold', i });
    return c.wait('hold', (m) => m.id === c.id && (u === undefined || m.u === u));
  };
  const put = async (c, pos = {}) => {
    c.send({ t: 'drop', x: 1000, y: 1000, z: 0, h: 0, ...pos });
    return (await c.wait('put', (m) => m.d.by === c.id)).d;
  };

  await check('hold: 올린 물건은 서버가 객체로 바꾼다', async () => {
    assert.deepEqual([p.welcome.drops, p.welcome.off], [[], {}]);
    p.send({ t: 'hold', i: 'thing1' });
    for (const c of all) assert.deepEqual(await c.wait('hold'), { t: 'hold', id: P.id, i: thing(), u: 3 });
    for (const i of ['thing2', 'thing5', 'nope', thing(), ['thing1'], undefined, 3]) {
      await sleep(210);
      p.send({ t: 'hold', i }); // thing2 는 설명만 있고 그림이 없다
    }
    q.send({ t: 'hold', i: 'thing1' });
    await p.none('hold');
    const late = await enter(await hire('늦음'));
    assert.deepEqual(late.welcome.people.filter((x) => x.i).map((x) => [x.id, x.i, x.u]), [[P.id, thing(), 3]]);
    late.ws.close();
    assert.deepEqual(await hold(p, 'doc'), { t: 'hold', id: P.id, i: 'doc', u: 0 });
    assert.deepEqual(await hold(p, null), { t: 'hold', id: P.id, i: null, u: 0 });
    await hush(...all);
  });
  await check('use: 줄어들다가 빈 컵이 남는다', async () => {
    await hold(p, 'cocoa', 4);
    for (const u of [3, 2, 1, 0]) {
      p.send({ t: 'use' });
      assert.deepEqual(await p.wait('use'), { t: 'use', id: P.id, u });
      assert.deepEqual(await q.wait('use'), { t: 'use', id: P.id, u });
      await sleep(210);
    }
    for (const c of all) await c.wait('hold', (m) => m.i === 'emptycup' && m.u === 0);
    await r.none('use', 0); // 다른 층
    p.send({ t: 'use' });
    await p.none('use');
    await hold(p, 'thing1', 3);
    for (let n = 0; n < 3; n += 1) p.send({ t: 'use' });
    await p.wait('hold', (m) => m.i === 'wrapper');
    await hold(p, 'doc');
    await sleep(1000);
    p.inbox.length = 0;
    p.send({ t: 'use' });
    await hold(p, null);
    p.send({ t: 'use' });
    await p.none('use');
    await hush(...all);
  });
  await check('drop / pick: 거리, 층, 빈손, 남은 횟수', async () => {
    p.send({ t: 'drop', x: 1000, y: 1000 }); // 빈손
    await hold(p, 'thing1', 3);
    p.send({ t: 'use' });
    await p.wait('use');
    for (const pos of [{ x: 1301, y: 1000 }, { x: 1000, y: 0 }, { x: 1000, y: 1000, z: 500 }, { x: '1000', y: 1000 }, { y: 1000 }]) p.send({ t: 'drop', z: 0, ...pos });
    await p.none('put');
    await sleep(800);
    const d = await put(p, { x: 1100.4, y: 1000, z: 75, h: -10, i: 'cocoa', by: Q.id, f: '1F' });
    assert.ok(Number.isInteger(d.id) && Math.abs(Date.now() - d.at) < 5000);
    assert.deepEqual({ ...d, id: 0, at: 0 }, { id: 0, f: '2F', x: 1100, y: 1000, z: 75, h: 350, i: thing(), u: 2, by: P.id, at: 0 });
    for (const c of all) await c.wait('hold', (m) => m.id === P.id && m.i === null);
    await r.wait('put');
    p.send({ t: 'drop', x: 1000, y: 1000 });
    await p.none('put');

    const late = await enter(await hire('구경'), { f: '1F' });
    assert.deepEqual(late.welcome.drops, [d]);
    late.send({ t: 'pick', d: d.id }); // 다른 층
    late.send({ t: 'floor', f: '2F', x: 1100, y: 1301, z: 0, h: 0 });
    late.send({ t: 'pick', d: d.id }); // 너무 멀다
    await hold(q, 'doc');
    q.send({ t: 'pick', d: d.id }); // 손에 든 것이 있다
    await p.none('gone');
    await hold(q, null);
    for (const x of [String(d.id), d.id + 1, null, 1.5, -1]) q.send({ t: 'pick', d: x });
    await sleep(1000);
    q.send({ t: 'pick', d: d.id });
    for (const c of all) {
      assert.deepEqual(await c.wait('gone'), { t: 'gone', d: d.id, id: Q.id });
      await c.wait('hold', (m) => m.id === Q.id && m.u === 2 && m.i?.o === P.id);
    }
    late.ws.close();
    await hold(q, null);
    await hush(...all);
  });
  await check('둘이 한꺼번에 집어도 한 명만', async () => {
    for (let n = 0; n < 4; n += 1) {
      await hold(p, 'cola', 4);
      const d = await put(p);
      await sleep(250);
      p.inbox.length = 0;
      for (const c of [p, q, p, q]) c.send({ t: 'pick', d: d.id });
      await sleep(250);
      assert.equal(p.inbox.filter((m) => m.t === 'gone').length, 1);
      assert.equal(p.inbox.filter((m) => m.t === 'hold' && m.i === 'cola').length, 1);
      await hold(p, null);
      await hold(q, null);
    }
    await hush(...all);
  });

  // 건네기. error 는 받는 사람에게만 간다.
  const offer = async (from, to, kind = 'item') => {
    from.send({ t: 'offer', to: to.id, kind });
    return to.wait('offer', (m) => m.from === from.id && m.kind === kind);
  };
  const answer = (c, from, ok = true, kind = 'item') => c.send({ t: 'answer', from: from.id, kind, ok });

  await check('건네기: 수락, 거절, 명함', async () => {
    await hold(p, 'cola', 4);
    p.send({ t: 'use' });
    await hush(...all);
    assert.deepEqual(await offer(p, q), { t: 'offer', from: P.id, kind: 'item', i: 'cola' });
    answer(q, p, false);
    assert.deepEqual(await p.wait('refused'), { t: 'refused', id: Q.id, kind: 'item' });
    await offer(p, q);
    answer(q, p);
    for (const c of [p, q]) assert.deepEqual(await c.wait('gave'), { t: 'gave', from: P.id, to: Q.id, kind: 'item', i: 'cola' });
    for (const c of all) {
      await c.wait('hold', (m) => m.id === P.id && m.i === null);
      await c.wait('hold', (m) => m.id === Q.id && m.i === 'cola' && m.u === 3);
    }
    answer(q, p); // 두 번 수락
    assert.equal((await q.wait('error')).code, 'offer');
    await p.none('hold');
    assert.deepEqual(await offer(p, q, 'card'), { t: 'offer', from: P.id, kind: 'card', i: null });
    answer(q, p, true, 'item'); // 종류가 다르다
    assert.equal((await q.wait('error')).code, 'offer');
    answer(q, p, true, 'card'); // 명함은 손에 든 것이 있어도 받는다
    const g = await q.wait('give');
    assert.deepEqual([Object.keys(g).sort(), g.from, g.kind, g.p.no], [['from', 'kind', 'p', 't'], P.id, 'card', 'SC-05-002']);
    for (const c of [p, q]) assert.deepEqual(await c.wait('gave'), { t: 'gave', from: P.id, to: Q.id, kind: 'card', i: null });
    p.send({ t: 'give', to: Q.id, kind: 'item', i: 'cocoa' }); // 없앤 메시지
    await q.none('give');
    await r.none('gave', 0);
    await sleep(5000);
    await hush(...all);
  });
  await check('건네기: 막아야 할 것들', async () => {
    p.send({ t: 'offer', to: Q.id, kind: 'item' }); // 빈손
    await q.none('offer');
    await hold(p, 'tea', 4);
    p.send({ t: 'offer', to: R.id, kind: 'item' }); // 다른 층
    p.send({ t: 'offer', to: P.id, kind: 'item' }); // 나
    p.send({ t: 'offer', to: Q.id, kind: 'money' });
    await r.none('offer');
    await p.none('offer', 0);
    await q.none('offer', 0);
    await sleep(5000);
    await offer(p, q); // q 는 콜라를 들고 있다
    answer(q, p);
    assert.equal((await q.wait('error')).code, 'hand');
    await p.none('hold');
    await hold(q, null);
    answer(r, p); // 받을 사람이 아니다
    assert.equal((await r.wait('error')).code, 'offer');
    answer(q, p); // 손을 비우고 다시 받기
    await q.wait('gave');
    await hold(q, null);
    await hush(...all);
  });
  await check('복제 방지: 건네는 사이 물건이 바뀜', async () => {
    const refused = async (name) => {
      q.inbox.length = 0;
      answer(q, p);
      assert.equal((await q.wait('error')).code, 'offer', name);
      assert.ok(!q.inbox.some((m) => m.t === 'hold' && m.id === Q.id), name);
    };
    await sleep(5000);
    await hold(p, 'tea');
    await offer(p, q);
    const d = await put(p);
    await refused('내려놓음');
    q.send({ t: 'pick', d: d.id });
    await q.wait('hold', (m) => m.id === Q.id && m.i === 'tea');
    await hold(q, null);
    await hold(p, 'tea');
    await offer(p, q);
    await hold(p, 'tea');
    await refused('다시 듦');
    await offer(p, q);
    await offer(p, r).catch(() => {}); // 다른 층이라 무시되고 앞의 제안은 남는다
    p.send({ t: 'floor', f: '3F', x: 1000, y: 1000, z: 0, h: 0 });
    await q.wait('floor');
    await refused('층 이동');
    p.send({ t: 'floor', f: '2F', x: 1000, y: 1000, z: 0, h: 0 });
    await sleep(5000);
    await offer(p, q);
    for (let n = 0; n < 4; n += 1) p.send({ t: 'use' });
    await q.wait('hold', (m) => m.i === 'emptycup');
    await refused('다 마심');
    await hush(...all);
  });
  await check('건네기는 한 사람당 1건: 새로 하면 앞의 것은 취소', async () => {
    const s = await enter(await hire('에스'));
    await hold(p, 'tea');
    await offer(p, q);
    await offer(p, s);
    answer(q, p);
    assert.equal((await q.wait('error')).code, 'offer');
    answer(s, p);
    await s.wait('gave');
    s.ws.close();
    await q.wait('leave', (m) => m.id === s.id);
    await hush(...all);
  });
  await check('복제 방지: 준 사람이 나가거나 다시 접속', async () => {
    await sleep(5000);
    await hold(p, 'thing1', 3);
    await offer(p, q);
    const again = await enter(P);
    await p.wait('kick');
    assert.ok(again.welcome.people.every((x) => x.i === null));
    assert.deepEqual([(await q.wait('join')).p.i, again.welcome.drops], [null, []]);
    answer(q, again);
    assert.equal((await q.wait('error')).code, 'offer');
    p.send({ t: 'drop', x: 1000, y: 1000, z: 0, h: 0 }); // 끊긴 접속
    await q.none('put');
    p = again;
    all[0] = p;
    const s = await enter(await hire('티'));
    await hold(s, 'tea');
    await offer(s, q);
    s.ws.close();
    await q.wait('leave');
    answer(q, s);
    assert.equal((await q.wait('error')).code, 'offer');
    assert.equal(q.inbox.filter((m) => m.t === 'hold' && m.id === Q.id).length, 0);
    await hush(...all);
  });
  await check('건네기는 20초 동안 유효하고, 가만히 있어도 남는다', async () => {
    const s = await enter(await hire('유'));
    await hold(p, 'tea');
    p.send({ t: 'sw', n: 7, on: 0 });
    const at = Date.now();
    await offer(p, q);
    await offer(q, s, 'card');
    q.send({ t: 'move', x: 1234, y: 1000, z: 0, h: 77, a: 1 });
    await p.wait('move');
    p.send({ t: 'pose', a: 'sit', s: 9 });
    await q.wait('pose');
    await sleep(17_000); // 그사이 서버가 잠들 수 있다
    q.send({ t: 'pose', a: 'sit', s: 9 }); // 잠들었다 깨도 자리와 위치를 기억한다
    assert.equal((await q.wait('error')).code, 'seat');
    answer(q, p);
    assert.equal((await q.wait('gave')).i, 'tea');
    await sleep(at + OFFER_MS + 500 - Date.now());
    answer(s, q, false, 'card'); // 늦은 거절은 아무에게도 안 간다
    await q.none('refused');
    answer(s, q, true, 'card');
    assert.equal((await s.wait('error')).code, 'offer');
    await s.none('give');
    s.ws.close();
    await hold(q, null);
    const late = await enter(R, { f: '1F' });
    const [qq, pp] = [Q, P].map((who) => late.welcome.people.find((v) => v.id === who.id));
    assert.deepEqual([qq.x, qq.y, qq.h, qq.a, pp.a, pp.s], [1234, 1000, 77, null, 'sit', 9]);
    console.log(`     (17초 쉬는 동안 서버가 잠${late.welcome.off['2F'] ? '들지 않음' : '듦'})`);
    r.ws.close();
    Object.assign(r, late);
    await hush(p, q, late);
    all[2] = late;
  });

  await check('do / cheer / sw 와 속도 제한', async () => {
    const lobby = all[2];
    q.send({ t: 'do', k: 'sip', n: 3 });
    assert.deepEqual(await p.wait('do'), { t: 'do', id: Q.id, k: 'sip', n: 3 });
    for (const m of [{ k: 'Sip', n: 1 }, { k: 'abcdefghijk', n: 1 }, { k: 'a', n: 1000 }]) q.send({ t: 'do', ...m });
    await sleep(1050);
    for (const m of [{ k: 'a', n: -1 }, { k: 'a', n: 1.5 }, { k: ['a'], n: 1 }, { n: 1 }]) q.send({ t: 'do', ...m });
    await p.none('do');
    await q.none('do', 0);
    await sleep(1050);
    for (let n = 0; n < 9; n += 1) q.send({ t: 'do', k: 'a', n });
    await sleep(200);
    assert.equal(p.inbox.filter((m) => m.t === 'do').length, 5);

    p.send({ t: 'cheer', to: Q.id, k: 'toast' });
    for (const c of [p, q]) assert.deepEqual(await c.wait('cheer'), { t: 'cheer', id: P.id, to: Q.id, k: 'toast' });
    p.send({ t: 'cheer', to: Q.id, k: 'kiss' });
    await sleep(1050);
    p.send({ t: 'cheer', to: R.id, k: 'five' }); // 다른 층
    p.send({ t: 'cheer', to: P.id, k: 'five' });
    await sleep(1050);
    q.send({ t: 'move', x: 1401, y: 1000, z: 0, h: 0, a: 0 });
    await p.wait('move');
    p.send({ t: 'cheer', to: Q.id, k: 'five' }); // 4m 밖
    await p.none('cheer');
    q.send({ t: 'move', x: 1400, y: 1000, z: 0, h: 0, a: 0 });
    await p.wait('move');
    await sleep(1050);
    for (let n = 0; n < 5; n += 1) p.send({ t: 'cheer', to: Q.id, k: 'five' });
    await sleep(200);
    assert.equal(q.inbox.filter((m) => m.t === 'cheer').length, 2);
    await lobby.none('cheer', 0);

    p.send({ t: 'sw', n: 39, on: 0 });
    for (const c of all) assert.deepEqual(await c.wait('sw'), { t: 'sw', f: '2F', n: 39, on: 0 });
    p.send({ t: 'sw', n: 5, on: 0 });
    p.send({ t: 'sw', n: 5, on: 1 });
    await sleep(1050);
    for (const m of [{ n: 40, on: 0 }, { n: 1, on: true }, { n: '1', on: 0 }]) p.send({ t: 'sw', ...m });
    await sleep(1050);
    for (const c of all) c.inbox.length = 0;
    lobby.send({ t: 'sw', n: 0, on: 0 });
    for (let n = 10; n < 16; n += 1) q.send({ t: 'sw', n, on: 1 });
    await sleep(200);
    assert.deepEqual(p.inbox.filter((m) => m.t === 'sw').map((m) => [m.f, m.n, m.on]), [['1F', 0, 0], ['2F', 10, 1], ['2F', 11, 1], ['2F', 12, 1]]);
    const s = await enter(await hire('전등'));
    assert.deepEqual(s.welcome.off['1F'], [0]);
    assert.ok(s.welcome.off['2F'].includes(39) && !s.welcome.off['2F'].includes(5));
    s.ws.close();
    await hush(...all);
  });

  await check('내려놓기 한도: 한 사람 5개, 한 층 40개, 분당 20회', async () => {
    const seen = await enter(await hire('감시'), { f: '1F' });
    const ids = [];
    let c;
    for (let who = 0; who < 9; who += 1) {
      const W = await hire(`짐꾼${who}`);
      c = await enter(W, { f: '3F' });
      for (let n = 0; n < 5; n += 1) {
        c.send({ t: 'hold', i: 'box' });
        c.send({ t: 'drop', x: 1000, y: 1000, z: 0, h: 0 });
        ids.push((await seen.wait('put')).d.id);
      }
      if (who === 0) {
        await seen.none('gone', 100);
        await sleep(1000);
        c.send({ t: 'hold', i: 'pen' });
        c.send({ t: 'drop', x: 1000, y: 1000, z: 0, h: 0 });
        ids.push((await seen.wait('put')).d.id);
        assert.deepEqual(await seen.wait('gone'), { t: 'gone', d: ids.shift() }); // 내 가장 오래된 것
      }
      if (who < 8) c.ws.close();
    }
    const gone = [];
    for (let n = 0; n < 5; n += 1) gone.push((await seen.wait('gone')).d);
    assert.deepEqual(gone, ids.slice(0, 5)); // 층에서 가장 오래된 것
    await seen.none('gone');
    // 마지막 사람: 5번 내려놓았으니 15번 남았다. 다시 접속해도 이어서 센다.
    const W = await hire('한도');
    let puts = 0;
    for (let turn = 0; turn < 6; turn += 1) {
      const w = await enter(W, { f: '3F' });
      for (let n = 0; n < 5; n += 1) {
        w.send({ t: 'hold', i: 'pen' });
        w.send({ t: 'drop', x: 1000, y: 1000, z: 0, h: 0 });
      }
      await sleep(150);
      puts += w.inbox.filter((m) => m.t === 'put').length;
      w.ws.close();
    }
    assert.equal(puts, 20);
    c.ws.close();
    const s = await enter(await hire('확인'));
    assert.equal(s.welcome.drops.filter((d) => d.f === '3F').length, 40);
    assert.equal(s.welcome.drops.filter((d) => d.by === W.id).length, DROPS.mine);
    for (const x of [s, seen]) x.ws.close();
    await hush(...all);
  });

  // 그림 주인 T 의 물건: 하나는 바닥에, 하나는 다른 사람 손에.
  const scene = async (T) => {
    const c = await enter(T);
    await hold(c, 'thing1');
    const held = await put(c);
    q.send({ t: 'floor', f: '2F', x: 1000, y: 1000, z: 0, h: 0 });
    await hold(q, null);
    q.send({ t: 'pick', d: held.id });
    await q.wait('hold', (m) => m.id === Q.id && m.i?.o === T.id);
    await hold(c, 'thing1');
    const d = await put(c);
    await hold(c, 'thing1');
    await hold(p, 'doc');
    await hush(c, ...all);
    return { c, d };
  };
  const vanished = async (d, T) => {
    assert.deepEqual(await p.wait('gone'), { t: 'gone', d: d.id });
    await p.wait('hold', (m) => m.id === Q.id && m.i === null);
    await p.none('hold', 200).catch(() => assert.ok(p.inbox.every((m) => m.t !== 'hold' || (m.id === T.id && m.i === null))));
    const s = await enter(await hire('빈자리'));
    assert.ok(!s.welcome.drops.some((x) => x.i.o === T.id) && !s.welcome.people.some((x) => x.i?.o === T.id));
    s.ws.close();
  };
  const owner = async (name) => {
    const T = await hire(name, { things: '{"thing1":{"n":"부적","k":"thing"}}' });
    await putSprite(T.token, 'thing1');
    return T;
  };
  await check('그림을 바꾸거나 지우면 그 물건도 사라진다', async () => {
    const T = await owner('주인1');
    const one = await scene(T);
    await putSprite(T.token, 'thing2');
    await p.none('gone');
    await putSprite(T.token, 'thing1');
    await vanished(one.d, T);
    one.c.ws.close();
    const two = await scene(T);
    assert.equal(two.d.i.v, 2);
    await delSprite(T.token, 'thing1');
    await vanished(two.d, T);
    two.c.ws.close();
    await hush(...all);
  });
  await check('가림 / 차단 / 퇴사하면 그 물건도 사라진다', async () => {
    const T = await owner('주인2');
    const one = await scene(T);
    await adminAct(T.id, 'hide');
    await vanished(one.d, T);
    const hid = await p.wait('profile', (m) => m.p.id === T.id);
    assert.deepEqual([hid.p.sp, hid.p.things], [{}, {}]);
    one.c.inbox.length = 0;
    one.c.send({ t: 'hold', i: 'thing1' });
    await one.c.none('hold');
    assert.equal((await api(`/api/sprite/${T.id}/thing1?v=1`)).status, 404);
    const row = (await api('/api/admin/list?filter=reported', { admin: ADMIN })).data.users.find((u) => u.id === T.id);
    assert.deepEqual([row.sprites, row.things, row.no], [['thing1'], { thing1: { n: '부적', k: 'thing' } }, '']);
    assert.equal((await api(`/api/admin/sprite/${T.id}/thing1`, { admin: ADMIN })).status, 200);
    await adminAct(T.id, 'restore');
    one.c.ws.close();
    const two = await scene(T);
    await adminAct(T.id, 'ban');
    await vanished(two.d, T);
    await adminAct(T.id, 'restore');
    const three = await scene(T);
    three.c.ws.close(); // 접속해 있지 않아도
    await p.wait('leave');
    assert.equal((await api('/api/me', { method: 'DELETE', token: T.token })).status, 200);
    await vanished(three.d, T);
    await hush(...all);
  });
  await check('신고: 예비사원과 같은 IP는 자동 가림에 세지 않는다', async () => {
    const T = await owner('표적');
    const scenes = await scene(T);
    for (let n = 0; n < 4; n += 1) await report(await hire(`부계정${n}`, trainee), T.id);
    const x = await hire('신고1');
    for (let n = 0; n < 3; n += 1) await report(await hire(`같은IP${n}`, {}, x.ip), T.id);
    await report(x, T.id);
    await report({ ...x, ip: newIp() }, T.id); // 같은 사람이 다른 IP
    const y = await hire('신고2');
    await report(y, T.id);
    assert.deepEqual((await api('/api/me', { token: x.token })).data.profile.id, x.id);
    assert.equal((await api(`/api/sprite/${T.id}/thing1?v=1`)).status, 200);
    await p.none('gone', 0);
    const row = async () => (await api('/api/admin/list?filter=reported', { admin: ADMIN })).data.users.find((u) => u.id === T.id);
    assert.deepEqual([(await row()).reports.length, (await row()).hidden], [9, false]);
    assert.deepEqual(Object.keys((await row()).reports[0]).sort(), ['at', 'reason']);
    await report(await hire('신고3'), T.id);
    await vanished(scenes.d, T);
    assert.equal((await api(`/api/sprite/${T.id}/thing1?v=1`)).status, 404);
    assert.equal((await row()).hidden, true);
    let last;
    for (let n = 0; n < 11; n += 1) last = await report(x, T.id);
    assert.equal(last.status, 429);
    scenes.c.ws.close();
  });
  for (const c of all) c.ws.close();
  return { P, Q };
}

// 의자, 움직임 묶음, 그림 묶음
// 주머니: 손까지 네 칸. hello 의 g:1 이 있는 화면만 쓴다.
// 말하기 범위: 듣는 사람은 서버가 고른다
async function ranges() {
  const [A, B, C, D] = await Promise.all(['말하기1', '말하기2', '말하기3', '말하기4'].map((n) => hire(n)));
  const a = await enter(A, { x: 1000, y: 1000 });
  const b = await enter(B, { x: 1000 + NEAR, y: 1000 });
  const c = await enter(C, { x: 1001 + NEAR, y: 1000 });
  const d = await enter(D, { f: '3F', x: 1000, y: 1000 });
  const got = async (m) => {
    await sleep(300);
    return [a, b, c, d].map((x) => x.inbox.filter((k) => k.t === 'chat' && k.m === m).map((k) => k.r).join());
  };
  await check('말하기 범위: 주변은 6m 안, 같은 층, 전체', async () => {
    a.send({ t: 'chat', m: '가까이', r: 'near' });
    assert.deepEqual(await got('가까이'), ['', 'near', '', '']);
    a.send({ t: 'chat', m: '층', r: 'floor' });
    assert.deepEqual(await got('층'), ['', 'floor', 'floor', '']);
    a.send({ t: 'chat', m: '모두', r: 'all' });
    assert.deepEqual(await got('모두'), ['', 'all', 'all', 'all']);
    for (const [m, r] of [['없음'], ['틀림', 'toString'], ['틀린2', ['near']]]) {
      b.send({ t: 'chat', m, r });
      assert.deepEqual(await got(m), ['floor', '', 'floor', '']); // 범위를 모르는 예전 화면
    }
  });
  await check('말하기 범위: 움직이면 주변도 바뀌고, 높이가 다르면 주변이 아니다', async () => {
    c.send({ t: 'move', x: 1000, y: 1100, z: 0, h: 0, a: 0 });
    b.send({ t: 'move', x: 1000, y: 1000, z: 700, h: 0, a: 0 });
    await sleep(200);
    a.send({ t: 'chat', m: '움직임', r: 'near' });
    assert.deepEqual(await got('움직임'), ['', '', 'near', '']);
  });
  await check('전체 말하기는 한 사람이 8초에 한 번', async () => {
    d.send({ t: 'chat', m: '첫째', r: 'all' });
    d.send({ t: 'chat', m: '둘째', r: 'all' });
    assert.equal((await d.wait('error')).code, 'chat_all');
    assert.deepEqual([await got('첫째'), await got('둘째')], [['all', 'all', 'all', ''], ['', '', '', '']]);
    d.send({ t: 'chat', m: '층은 된다', r: 'floor' });
    await d.none('error');
    const again = await enter(D, { f: '3F' }); // 다시 들어와도 이어서 센다
    again.send({ t: 'chat', m: '셋째', r: 'all' });
    assert.equal((await again.wait('error')).code, 'chat_all');
    await sleep(7500);
    again.send({ t: 'chat', m: '넷째', r: 'all' });
    assert.deepEqual((await got('넷째')).slice(0, 3), ['all', 'all', 'all']);
    for (const x of [a, b, c, again]) x.ws.close();
  });
}

// 사내게시판: 누구나 읽고 정식 사원만 쓴다. 가려진 사원의 글은 남아 있지만 아무에게도 안 보인다.
async function bulletin() {
  const [A, B, C, D] = [await hire('글쓴이', { dept: 'records', gen: '1기' }), await hire('글쓴이2'), await hire('글쓴이3'), await hire('읽는이', trainee)];
  const a = await enter(A);
  const b = await enter(B, { f: '3F' });
  let c = await enter(C, { f: 'RF' });
  const d = await enter(D, { f: '1F' });
  const all = [a, b, c, d];
  let q = 0;
  const send = (x, k, m) => { q += 1; x.send({ t: 'post', k, m, q }); };
  const write = async (x, k, m) => { send(x, k, m); return (await x.wait('post', (p) => p.q === q)).p; };
  const refused = async (x, k, m) => {
    send(x, k, m);
    const e = await x.wait('error', (v) => v.q === q);
    assert.deepEqual(Object.keys(e).sort(), ['code', 'message', 'q', 't']);
    assert.equal(e.code, 'post');
    return e.message;
  };
  const read = async (x, from) => { x.send({ t: 'posts', b: from }); return x.wait('posts'); };
  const newest = async () => { const x = await enter(await hire('새눈')); x.ws.close(); return x.welcome.post; };
  const admin = (path, body, key = ADMIN) => api(`/api/admin/${path}`, { method: body ? 'POST' : 'GET', admin: key, body });
  let first; let second;

  await check('게시판: 쓰면 모두에게 가고, 줄바꿈은 남기고 나머지는 다듬는다', async () => {
    assert.equal(a.welcome.post, 0);
    assert.deepEqual(await read(d), { t: 'posts', list: [], more: 0, b: null });
    first = await write(a, ' 회식\n공지\u0000 ', '\n첫\t 줄  \r\n\r\n \r\n\r\n  둘째\u202E 줄\n셋째 줄\n\n');
    assert.deepEqual(first, { id: first.id, by: A.id, name: '글쓴이', dept: 'records', gen: '1기', k: '회식공지', m: '첫 줄\n\n  둘째 줄\n셋째 줄', at: first.at });
    assert.ok(first.id > 0 && Math.abs(Date.now() - first.at) < 5000);
    for (const x of [b, c, d]) assert.deepEqual(await x.wait('post'), { t: 'post', p: first }); // 쓴 사람만 q 를 받는다
    await a.none('post');
    second = await write(b, '가'.repeat(LIMITS.postTitle + 5), '😀'.repeat(LIMITS.post + 5));
    assert.deepEqual([second.k, second.m], ['가'.repeat(LIMITS.postTitle), '😀'.repeat(LIMITS.post)]);
    const lines = await write(c, '줄', Array.from({ length: 40 }, (_, n) => n).join('\n'));
    assert.equal(lines.m, Array.from({ length: 30 }, (_, n) => n).join('\n'));
    assert.deepEqual(await read(d), { t: 'posts', list: [lines, second, first], more: 0, b: null });
    assert.deepEqual(await read(d, second.id), { t: 'posts', list: [first], more: 0, b: second.id });
    assert.deepEqual((await read(d, 'x')).list.length, 3);
    assert.equal(await newest(), lines.id);
    c.send({ t: 'unpost', id: lines.id });
    for (const x of all) assert.deepEqual(await x.wait('unpost'), { t: 'unpost', ids: [lines.id] });
    assert.equal(await newest(), second.id);
    await hush(...all);
  });
  await check('게시판: 예비사원, 빈 글, 20초 안에 또 쓰기는 이유와 함께 거절', async () => {
    assert.match(await refused(d, '제목', '내용'), /정식 사원/);
    const e = await enter(await hire('빈손이'));
    for (const [k, m] of [['', '내용'], [' \n ', '내용'], ['제목', ' \r\n \u200B ']]) assert.match(await refused(e, k, m), /제목과 내용/);
    e.ws.close();
    const e2 = await enter(await hire('빈손이2'));
    for (const [k, m] of [[['제목'], '내용'], ['제목', 3], ['제목']]) assert.match(await refused(e2, k, m), /제목과 내용/);
    e2.ws.close();
    assert.match(await refused(a, '또', '또'), /20초/);
    c = await enter(C); // 다시 들어와도 이어서 세고, 지워도 다시 쓸 수 있게 되지 않는다
    all[2] = c;
    assert.match(await refused(c, '또', '또'), /20초/);
    for (const x of [a, b, d]) await x.none('post', 50);
  });
  await check('게시판: 내 글만 지우고, 이름은 늘 지금 이름이다', async () => {
    for (const id of [first.id, String(second.id), 99_999, null]) b.send({ t: 'unpost', id });
    await a.none('unpost');
    await api('/api/me', { method: 'PUT', token: A.token, body: form({ name: '새이름', dept: 'facility' }) });
    const p = (await read(b)).list.find((x) => x.id === first.id);
    assert.deepEqual(p, { ...first, name: '새이름', dept: 'facility' });
    first = p;
    b.send({ t: 'unpost', id: second.id });
    for (const x of all) assert.deepEqual(await x.wait('unpost'), { t: 'unpost', ids: [second.id] });
    assert.deepEqual((await read(b)).list.map((x) => x.id), [first.id]);
  });
  await check('게시판: 가리면 안 보이고 되돌리면 다시 보인다', async () => {
    await adminAct(A.id, 'hide');
    for (const x of all) assert.deepEqual(await x.wait('unpost'), { t: 'unpost', ids: [first.id] });
    assert.deepEqual((await read(a)).list, []);
    assert.equal(await newest(), 0);
    assert.match(await refused(a, '제목', '내용'), /지금은/);
    assert.equal((await admin('posts', null, '')).status, 401);
    assert.deepEqual((await admin('posts')).data, { list: [{ ...first, hidden: true }] });
    await adminAct(A.id, 'ban'); // 이미 안 보이던 글은 또 알리지 않는다
    await b.none('unpost');
    await adminAct(A.id, 'restore');
    assert.deepEqual((await read(b)).list, [first]);
    assert.equal(await newest(), first.id);
    assert.deepEqual((await admin('posts')).data.list.map((x) => x.hidden), [false]);
  });
  await check('게시판: 신고 사유에 제목이 붙고, 세 명이면 글도 가려진다', async () => {
    const tell = (from, reason, post) => api('/api/report', { method: 'POST', token: from.token, body: { id: A.id, reason, post }, headers: { 'cf-connecting-ip': from.ip } });
    await tell(B, '채팅');
    for (let n = 0; n < 2; n += 1) await tell(B, '광고', first.id);
    await tell(C, '도배', 99_999); // 없는 글
    const reasons = (await api('/api/admin/list?filter=reported', { admin: ADMIN })).data.users.find((u) => u.id === A.id).reports.map((x) => x.reason);
    assert.deepEqual(reasons, ['채팅 / [게시판 "회식공지"] 광고', '도배']);
    await b.none('unpost', 50);
    const e = await hire('신고인');
    await tell(e, '', first.id);
    assert.deepEqual(await b.wait('unpost'), { t: 'unpost', ids: [first.id] });
    await adminAct(A.id, 'restore');
  });
  await check('게시판: 관리자가 지우고, 차단하거나 퇴사하면 글도 사라진다', async () => {
    await sleep(Math.max(0, first.at + POSTS.gap + 100 - Date.now()));
    const again = await enter(A); // 차단하느라 끊긴 것
    const mine = [first, await write(again, '20초 뒤', '다시 쓸 수 있다')];
    await b.wait('post');
    for (const id of ['1', null, undefined]) assert.equal((await admin('delete-post', { id })).status, 400);
    assert.equal((await admin('delete-post', { id: first.id })).status, 200);
    assert.deepEqual(await b.wait('unpost'), { t: 'unpost', ids: [first.id] });
    await sleep(Math.max(0, second.at + POSTS.gap + 100 - Date.now()));
    const other = await write(b, '남는 글', '남는다');
    await adminAct(A.id, 'ban');
    assert.deepEqual(await b.wait('unpost'), { t: 'unpost', ids: [mine[1].id] });
    assert.deepEqual((await read(d)).list, [other]);
    await adminAct(A.id, 'delete');
    await api('/api/me', { method: 'DELETE', token: B.token });
    assert.deepEqual(await d.wait('unpost', (m) => m.ids[0] === other.id), { t: 'unpost', ids: [other.id] });
    assert.deepEqual((await admin('posts')).data.list, []);
  });
  for (const x of all) x.ws.close();
}

// CCTV: 다른 층의 움직임과 자세만 함께 받는다
async function cctv() {
  const [W, N, P, Q, T] = [await hire('보는이'), await hire('안보는이'), await hire('찍힌이1'), await hire('찍힌이2'), await hire('예비눈', trainee)];
  const w = await enter(W);
  const n = await enter(N);
  const p = await enter(P, { f: '3F', x: 100, y: 200, z: 5, h: 90 });
  const q = await enter(Q, { f: '3F', x: 300, y: 400 });
  const all = [w, n, p, q];
  let x = 1000;
  // 움직임을 하나 보내고, 받은 사람마다 몇 번 왔는지 센다
  const seen = async (who, ...list) => {
    x += 1;
    who.send({ t: 'move', x, y: 500, z: 0, h: 0, a: 0 });
    await sleep(350);
    return list.map((c) => c.moves.flatMap((m) => m.l).filter(([id, mx]) => id === who.id && mx === x).length);
  };
  const look = (c, f) => c.send({ t: 'cam', f });

  await check('CCTV: 지금 모습을 받고, 그다음은 움직임과 자세만 한 번씩 온다', async () => {
    p.send({ t: 'pose', a: 'sit', s: 7 });
    await q.wait('pose');
    assert.deepEqual(await seen(p, w, n, q), [0, 0, 1]);
    look(w, '3F');
    const shot = await w.wait('cam');
    assert.deepEqual({ ...shot, l: shot.l.sort(([, a], [, b]) => b - a) }, { t: 'cam', f: '3F', l: [[P.id, x, 500, 0, 0, 'sit', 7], [Q.id, 300, 400, 0, 0, null, null]] });
    assert.deepEqual(await seen(p, w, n, q), [1, 0, 1]);
    assert.deepEqual(await seen(n, w, p), [1, 0]); // 제 층 것도 그대로
    q.send({ t: 'pose', a: 'joy' });
    assert.deepEqual(await w.wait('pose'), { t: 'pose', id: Q.id, a: 'joy' });
    q.send({ t: 'move', x: 1, y: 1, z: 0, h: 0, a: 1 }); // 걸어서 자세가 풀린 것도
    assert.deepEqual(await w.wait('pose'), { t: 'pose', id: Q.id, a: null });
    await hush(...all);
    p.send({ t: 'chat', m: '3층', r: 'floor' });
    p.send({ t: 'chat', m: '옆', r: 'near' });
    p.send({ t: 'emote', e: 'ok' });
    p.send({ t: 'do', k: 'sip', n: 1 });
    await q.wait('do');
    for (const t of ['pose', 'chat', 'emote', 'do']) await w.none(t, 60);
    await n.none('pose', 0);
    w.send({ t: 'chat', m: '2층', r: 'floor' });
    await n.wait('chat');
    await p.none('chat');
  });
  await check('CCTV: 끄거나, 제 층이나 못 가는 층을 고르면 그만 온다', async () => {
    for (const f of [null, '2F', 'B1', ['3F'], undefined]) {
      await sleep(900); // cam 은 5초에 6번
      look(w, '3F');
      await w.wait('cam');
      await sleep(900);
      look(w, f);
      assert.deepEqual(await seen(p, w, q), [0, 1], String(f));
      await w.none('cam', 0);
    }
    const t = await enter(T, { f: '1F' });
    for (const f of ['3F', '1F']) look(t, f);
    assert.deepEqual(await seen(p, t), [0]);
    await t.none('cam', 0);
    t.ws.close();
  });
  await check('CCTV: 층을 옮기거나 다시 들어오면 꺼지고, 같은 것이 두 번 오지 않는다', async () => {
    look(w, '3F');
    await w.wait('cam');
    w.send({ t: 'floor', f: '2F', x: 1000, y: 1000, z: 0, h: 0 }); // 같은 층 안에서 옮긴 것
    assert.deepEqual(await seen(p, w), [1]);
    w.send({ t: 'floor', f: '3F', x: 1000, y: 1000, z: 0, h: 0 });
    assert.deepEqual(await seen(p, w, q), [1, 1]);
    w.send({ t: 'floor', f: '2F', x: 1000, y: 1000, z: 0, h: 0 });
    assert.deepEqual(await seen(p, w, q), [0, 1]);
    await sleep(1000);
    look(w, '3F');
    await w.wait('cam');
    assert.deepEqual(await seen(p, w), [1]);
    const again = await enter(W);
    assert.deepEqual(await seen(p, w, again), [0, 0]);
    again.ws.close();
  });
  await check('CCTV: 예비사원이 되면 꺼진다', async () => {
    const e = await enter(N, { f: '1F' });
    look(e, '3F');
    await e.wait('cam');
    look(q, '1F'); // 예비사원이 되면 1층으로 옮겨진다
    await q.wait('cam');
    assert.deepEqual([await seen(p, e), await seen(e, q)], [[1], [1]]);
    for (const who of [N, Q]) await api('/api/me', { method: 'PUT', token: who.token, body: form({ rank: 'trainee' }) });
    await e.wait('floor', (m) => m.id === Q.id && m.f === '1F');
    assert.deepEqual([await seen(p, e, q), await seen(e, q)], [[0, 0], [1]]);
    e.ws.close();
  });
  for (const c of all) c.ws.close();
}

async function pocket() {
  const P = await hire('주머니1', { things: '{"thing1":{"n":"머그컵","k":"drink"}}' });
  const Q = await hire('주머니2');
  const O = await hire('예전화면');
  await putSprite(P.token, 'thing1');
  const mug = { o: P.id, s: 'thing1', v: 1, n: '머그컵', k: 'drink' };
  let p = await enter(P, { g: 1 });
  let q = await enter(Q, { g: 1 });
  const old = await enter(O);
  // 보낸 것마다 답(bag)이 하나씩 온다. hold 는 초당 5번이라 천천히 보낸다
  const ask = async (c, msg) => {
    await sleep(100); // take 는 초당 12번
    c.inbox = c.inbox.filter((m) => m.t !== 'bag');
    c.send(msg);
    const { t, ...bag } = await c.wait('bag');
    return bag;
  };
  const hold = async (c, i) => { await sleep(210); return ask(c, { t: 'hold', i }); };
  const names = (bag) => bag.l.map((e) => (e ? e[0].s || e[0] : null));
  const cell = (c, i) => c.bag.l.findIndex((e) => (e?.[0].s || e?.[0]) === i);
  const look = async (c) => (c.bag = await ask(c, { t: 'take', n: null })); // 틀린 칸을 물으면 바뀌는 것 없이 지금 것이 온다

  await check('주머니: 새로 들면 들던 것은 제 칸에 남고, 다섯째는 받지 않는다', async () => {
    assert.deepEqual(p.welcome.bag, { l: [null, null, null, null], n: -1 });
    assert.equal(old.welcome.bag, undefined);
    assert.deepEqual(await hold(p, 'latte'), { l: [['latte', 4], null, null, null], n: 0, got: 1 });
    await hold(p, 'doc');
    await hold(p, 'thing1');
    assert.deepEqual(await hold(p, 'bread'), { l: [['latte', 4], ['doc', 0], [mug, 4], ['bread', 3]], n: 3, got: 1 });
    await old.wait('hold', (m) => m.id === P.id && m.i === 'bread');
    assert.ok(!p.inbox.some((m) => m.t === 'hold' && m.id === P.id), '본인에게는 bag 만 온다');
    await hush(p, old);
    await sleep(100);
    p.send({ t: 'hold', i: 'cola' });
    assert.equal((await p.wait('error')).code, 'bag');
    await old.none('hold');
    assert.deepEqual(names(await look(p)), ['latte', 'doc', 'thing1', 'bread']);
    assert.deepEqual(await hold(p, 'thing1'), { l: [['latte', 4], ['doc', 0], [mug, 4], ['bread', 3]], n: 2, got: 1 }); // 가진 내 물건은 하나 더 생기지 않는다
  });

  await check('take: 칸을 바꾸면 모두에게 손이 바뀌고, 틀린 칸은 무시한다', async () => {
    await hush(p, q, old);
    assert.deepEqual(await ask(p, { t: 'take', n: -1, q: 7 }), { l: [['latte', 4], ['doc', 0], [mug, 4], ['bread', 3]], n: -1, q: 7 });
    for (const c of [q, old]) assert.deepEqual(await c.wait('hold'), { t: 'hold', id: P.id, i: null, u: 0 });
    assert.equal((await ask(p, { t: 'take', n: 0, q: 8 })).n, 0);
    for (const c of [q, old]) assert.deepEqual(await c.wait('hold'), { t: 'hold', id: P.id, i: 'latte', u: 4 });
    for (const n of ['1', 1.5, 4, -2, null, undefined, [1], { l: 1 }, 0]) assert.equal((await ask(p, { t: 'take', n, l: [['cola', 99]], u: 99, q: 'x' })).n, 0, `${n}`);
    for (const c of [q, old]) await c.none('hold', 100);
    old.send({ t: 'take', n: 0 }); // 주머니를 모르는 화면
    await old.none('bag');
  });

  await check('마신 만큼은 넣었다 꺼내도 그대로고, 빈 컵은 그 칸에 남는다', async () => {
    p.send({ t: 'use' });
    assert.equal((await p.wait('use')).u, 3);
    await ask(p, { t: 'take', n: 1 });
    p.send({ t: 'use' }); // 서류는 마실 수 없다
    assert.deepEqual((await ask(p, { t: 'take', n: 0 })).l[0], ['latte', 3]);
    await sleep(1000);
    for (let k = 0; k < 4; k += 1) p.send({ t: 'use' });
    const bag = await p.wait('bag', (m) => m.l[0][0] === 'emptycup');
    assert.deepEqual([bag.l[0], bag.n, names(bag).length], [['emptycup', 0], 0, 4]);
    assert.deepEqual(names(await hold(p, null)), [null, 'doc', 'thing1', 'bread']); // 버리면 그 칸만
    assert.equal((await look(p)).n, -1);
    p.send({ t: 'use' });
    p.send({ t: 'drop', x: 1000, y: 1000 });
    p.send({ t: 'offer', to: Q.id, kind: 'item' });
    await q.none('offer');
    assert.deepEqual(names(await look(p)), [null, 'doc', 'thing1', 'bread'], '빈손으로는 주머니의 것이 나가지 않는다');
  });

  await check('내려놓기와 집기: 든 것만, 빈 칸이 있을 때만, 한 번에 여러 번 보내도 하나', async () => {
    await ask(p, { t: 'take', n: 2 });
    p.send({ t: 'use' });
    await hush(p, q, old);
    for (let k = 0; k < 4; k += 1) p.send({ t: 'drop', x: 1000, y: 1000 });
    const { d } = await p.wait('put');
    assert.deepEqual([d.i, d.u], [mug, 3]);
    await p.none('put');
    assert.deepEqual(names(await look(p)), [null, 'doc', null, 'bread']);
    for (const i of ['pen', 'box', 'book', 'flower']) await hold(q, i);
    q.send({ t: 'pick', d: d.id });
    assert.equal((await q.wait('error')).code, 'bag');
    await q.none('gone', 0);
    await hold(q, null);
    for (const c of [p, q, p, q]) c.send({ t: 'pick', d: d.id }); // 둘이 한꺼번에
    await sleep(300);
    const both = [...names(await look(p)), ...names(await look(q))];
    assert.equal(both.filter((x) => x === 'thing1').length, 1);
    assert.deepEqual(p.bag.l.concat(q.bag.l).find((e) => e?.[0].o), [mug, 3]);
    if (cell(q, 'thing1') >= 0) { // 원래 주인에게 돌려 둔다
      await ask(q, { t: 'take', n: cell(q, 'thing1') });
      q.send({ t: 'drop', x: 1000, y: 1000 });
      p.send({ t: 'pick', d: (await p.wait('put')).d.id });
      await p.wait('bag', (m) => names(m).includes('thing1'));
    }
  });

  await check('복제 방지: 건네는 사이에 넣거나 바꾸면 취소, 꽉 찬 사원은 비우고 다시 받는다', async () => {
    await look(p);
    await look(q);
    for (const other of [-1, cell(p, 'doc')]) {
      await ask(p, { t: 'take', n: cell(p, 'thing1') });
      await hush(p, q);
      p.send({ t: 'offer', to: Q.id, kind: 'item' });
      await q.wait('offer');
      await ask(p, { t: 'take', n: other });
      q.send({ t: 'answer', from: P.id, kind: 'item', ok: true });
      assert.equal((await q.wait('error')).code, 'offer');
      assert.ok(names(await look(p)).includes('thing1') && !names(await look(q)).includes('thing1'));
    }
    await sleep(5000); // offer 는 5초에 4번
    if (q.bag.l.includes(null)) await hold(q, 'sparkler');
    await ask(p, { t: 'take', n: cell(p, 'thing1') });
    p.send({ t: 'offer', to: Q.id, kind: 'item' });
    await q.wait('offer');
    q.send({ t: 'answer', from: P.id, kind: 'item', ok: true });
    assert.equal((await q.wait('error')).code, 'hand');
    await hold(q, null);
    for (const m of [{ t: 'answer', from: P.id, kind: 'item', ok: true }, { t: 'answer', from: P.id, kind: 'item', ok: true }]) q.send(m);
    p.send({ t: 'drop', x: 1000, y: 1000 }); // 받는 순간 내려놓기
    await sleep(300);
    const drops = p.inbox.filter((m) => m.t === 'put').length;
    const all = [...names(await look(p)), ...names(await look(q))].filter((x) => x === 'thing1').length;
    assert.equal(all + drops, 1, `${all} ${drops}`);
    assert.deepEqual(q.bag.l[q.bag.n]?.[0], all ? mug : undefined);
  });

  await check('다시 접속해도, 다른 창이 이어받아도 주머니와 빈손은 그대로', async () => {
    await ask(p, { t: 'take', n: -1 });
    const was = await look(p);
    p.ws.close();
    await old.wait('leave', (m) => m.id === P.id);
    p = await enter(P, { g: 1 });
    assert.deepEqual(p.welcome.bag, { l: was.l, n: -1 });
    await ask(p, { t: 'take', n: cell({ bag: was }, 'doc') });
    p.send({ t: 'take', n: cell({ bag: was }, 'bread') }); // 바꾸자마자 끊겨도 서버가 받은 데까지
    await sleep(100);
    const tabs = await Promise.all([enter(P, { g: 1 }), sleep(30).then(() => enter(P, { g: 1 }))]); // 두 창이 잇달아
    for (const c of tabs) assert.deepEqual(c.welcome.bag, { l: was.l, n: cell({ bag: was }, 'bread') });
    assert.equal((await old.wait('join', (m) => m.p.id === P.id && m.p.i === 'bread')).p.u, 3);
    p.send({ t: 'hold', i: null }); // 밀려난 접속
    const third = await enter(P); // 배포 전의 화면으로 들어왔다 나가도 잃지 않는다
    assert.equal(third.welcome.bag, undefined);
    third.send({ t: 'hold', i: 'cola' });
    await third.wait('hold', (m) => m.id === P.id);
    third.ws.close();
    await sleep(200);
    p = await enter(P, { g: 1 });
    assert.deepEqual(p.welcome.bag.l, was.l);
  });

  await check('그림을 바꾸거나 지우면 남의 주머니에서도, 나가 있는 사원에게서도 사라진다', async () => {
    const R = await hire('주머니3');
    const r = await enter(R, { g: 1 });
    for (const c of [r, q]) { // 둘에게 하나씩 준다
      await look(c);
      if (!c.bag.l.includes(null)) { await ask(c, { t: 'take', n: c.bag.l.findIndex((e) => !e[0].o) }); await hold(c, null); }
      await hold(p, null);
      await hold(p, 'thing1');
      p.send({ t: 'offer', to: c.id, kind: 'item' });
      await c.wait('offer');
      c.send({ t: 'answer', from: P.id, kind: 'item', ok: true });
      await c.wait('gave');
      await ask(c, { t: 'take', n: -1 });
    }
    r.ws.close();
    await old.wait('leave', (m) => m.id === R.id);
    await hush(p, q, old);
    assert.equal((await putSprite(P.token, 'thing1')).status, 200);
    assert.ok(!names(await q.wait('bag')).includes('thing1'));
    await old.none('hold', 0); // 빈손이었으므로 남이 볼 것은 없다
    const back = await enter(R, { g: 1 });
    back.ws.close();
    assert.deepEqual(back.welcome.bag, { l: [null, null, null, null], n: -1 });
  });
  for (const c of [p, q, old]) c.ws.close();
}

async function crowd() {
  const [P, Q, R] = [await hire('자리1'), await hire('자리2'), await hire('자리3')];
  let [p, q] = [await enter(P), await enter(Q)];
  let r = await enter(R);
  const sit = (c, s = 7, a = 'sit') => c.send({ t: 'pose', a, s });
  const taken = async (c) => {
    sit(c);
    assert.equal((await c.wait('error')).code, 'seat');
  };
  const sits = async (c, ...seen) => {
    sit(c);
    for (const o of seen) assert.deepEqual(await o.wait('pose', (m) => m.id === c.id && m.a), { t: 'pose', id: c.id, a: 'sit', s: 7 });
    await sleep(260); // pose 는 초당 4번
  };

  await check('의자: 둘이 한꺼번에 앉으면 먼저 온 한 명만', async () => {
    for (const s of [-1, 300, 1.5, '7']) {
      sit(p, s);
      assert.deepEqual(await q.wait('pose'), { t: 'pose', id: P.id, a: 'sit' }); // 틀린 번호는 없는 것으로 친다
      await sleep(260);
    }
    for (let n = 0; n < 3; n += 1) {
      await hush(p, q, r);
      sit(p);
      sit(q);
      await sleep(200);
      const poses = r.inbox.filter((m) => m.t === 'pose' && m.a);
      const errors = [...p.inbox, ...q.inbox].filter((m) => m.t === 'error');
      assert.deepEqual([poses.length, poses[0].s, errors.map((m) => m.code)], [1, 7, ['seat']]);
      for (const c of [p, q]) c.send({ t: 'pose', a: null });
      await sleep(600);
    }
    await hush(p, q, r);
  });
  await check('의자: 표정을 지어도 그대로, 다른 층의 같은 번호와는 상관없다', async () => {
    await sits(p, q);
    sit(p, 7, 'joy');
    assert.deepEqual(await q.wait('pose'), { t: 'pose', id: P.id, a: 'joy', s: 7 });
    await taken(q);
    const s = await enter(await hire('자리4'), { f: '3F' });
    sit(s);
    await s.none('error');
    assert.equal(s.welcome.people.find((v) => v.id === P.id).s, 7);
    assert.ok(!('s' in s.welcome.people.find((v) => v.id === Q.id)));
    s.ws.close();
    await sleep(800);
  });
  await check('의자: 일어나거나 걷거나 층을 옮기거나 나가면 빈다', async () => {
    p.send({ t: 'move', x: 1000, y: 1000, z: 0, h: 5, a: 0 }); // 앉은 채 돌아보기
    await sleep(200);
    await taken(q);
    await hush(p, q, r);
    p.send({ t: 'move', x: 1010, y: 1000, z: 0, h: 5, a: 1 });
    p.send({ t: 'move', x: 1011, y: 1000, z: 0, h: 5, a: 0 });
    assert.deepEqual(await q.wait('pose'), { t: 'pose', id: P.id, a: null }); // 묶음에는 멈춤만 남으므로 따로 온다
    assert.equal((await q.wait('move')).a, 0);
    await sits(q, p, r);
    q.send({ t: 'pose', a: null });
    await p.wait('pose', (m) => m.a === null);
    await sits(p, q, r);
    p.send({ t: 'floor', f: '3F', x: 1, y: 1, z: 0, h: 0 });
    const moved = await q.wait('floor');
    assert.deepEqual([moved.a, 's' in moved], [null, false]);
    await sits(q, r);
    q.ws.close();
    await r.wait('leave');
    await sits(r);
    const again = await enter(Q);
    assert.equal(again.welcome.people.find((v) => v.id === R.id).s, 7);
    q = again;
    await taken(q);
    const back = await enter(R); // 다시 접속하면 일어난 상태다
    await r.wait('kick');
    r = back;
    await sits(q, r);
    p.send({ t: 'floor', f: '2F', x: 1000, y: 1000, z: 0, h: 0 });
    assert.equal((await p.wait('floor', (m) => m.id === Q.id)).s, 7);
    q.send({ t: 'pose', a: null });
    await hush(p, q, r);
  });

  await check('moves: 층마다 모아 같은 내용을 한 번에, 사람마다 마지막 값만', async () => {
    const other = await enter(await hire('위층'), { f: '3F' });
    await sleep(1100);
    for (const c of [p, q, r, other]) c.moves.length = 0;
    for (let n = 1; n <= 5; n += 1) for (const [c, y] of [[p, 1], [q, 2]]) c.send({ t: 'move', x: 100 + n, y, z: 0, h: n, a: 1 });
    await sleep(400);
    assert.ok(r.moves.length <= 2, `묶음 ${r.moves.length}개`);
    const last = new Map(r.moves.flatMap((m) => m.l).map((l) => [l[0], l]));
    assert.deepEqual([...last.values()].sort((x, y) => x[2] - y[2]), [[P.id, 105, 1, 0, 5, 1], [Q.id, 105, 2, 0, 5, 1]]);
    assert.ok(r.moves.every((m) => Object.keys(m).join() === 't,l' && new Set(m.l.map((l) => l[0])).size === m.l.length));
    assert.deepEqual(p.moves, r.moves); // 본인 것도 들어 있다
    assert.deepEqual(q.moves, r.moves);
    assert.equal(other.moves.length, 0);
    // 1초 동안 많아야 9번
    for (const c of [p, q, r]) c.moves.length = 0;
    await sleep(700);
    const end = Date.now() + 1000;
    for (let n = 0; Date.now() < end; n += 1) {
      p.send({ t: 'move', x: n, y: 1, z: 0, h: 0, a: 1 });
      await sleep(90);
    }
    await sleep(200);
    assert.ok(r.moves.length >= 4 && r.moves.length <= 10, `묶음 ${r.moves.length}개`);
    r.moves.length = 0;
    await sleep(300);
    assert.equal(r.moves.length, 0); // 아무도 안 움직이면 보내지 않는다
    other.ws.close();
  });
  await check('moves: 층을 옮기거나 나간 뒤에 앞 층에 다시 나타나지 않는다', async () => {
    const walk = (c, x) => c.send({ t: 'move', x, y: 1, z: 0, h: 0, a: 1 });
    for (let n = 0; n < 3; n += 1) {
      await sleep(1100);
      await hush(p, q, r);
      walk(p, 50);
      p.send({ t: 'floor', f: 'RF', x: 9, y: 9, z: 0, h: 0 });
      walk(p, 60);
      await q.wait('floor', (m) => m.f === 'RF');
      await q.none('move');
      walk(p, 70);
      p.send({ t: 'floor', f: '2F', x: 8, y: 8, z: 0, h: 0 });
      walk(p, 80);
      const at = await q.wait('floor', (m) => m.f === '2F');
      assert.equal(at.x, 8);
      assert.equal((await q.wait('move')).x, 80); // 새 층에서 움직인 것은 floor 다음에 온다
    }
    await hush(p, q, r);
    walk(p, 90);
    p.ws.close();
    await q.wait('leave');
    await q.none('move');
    // 다시 접속해도 앞 접속의 움직임은 버린다.
    p = await enter(P, { x: 500 });
    await hush(p, q, r);
    walk(p, 95);
    const again = await enter(P, { x: 600 });
    p = again;
    await q.wait('join');
    q.inbox.length = 0;
    await q.none('move');
    // 자세는 앞선 움직임보다 먼저 가지 않는다.
    await hush(p, q, r);
    walk(p, 99);
    p.send({ t: 'pose', a: 'dance' });
    await q.wait('pose', (m) => m.a === 'dance');
    assert.ok(q.inbox.some((m) => m.t === 'move' && m.x === 99));
    q.inbox.length = 0;
    await q.none('move');
  });

  await check('b: 방송을 배열 하나로 모아 받고 순서가 그대로다', async () => {
    const S = await hire('묶음');
    const s = await enter(S, { b: 1, f: '1F' });
    await sleep(300);
    p.send({ t: 'pose', a: null });
    await hush(p, q, r, s);
    await sleep(200);
    s.frames.length = r.frames.length = 0;
    s.send({ t: 'floor', f: '2F', x: 5, y: 5, z: 0, h: 0 }); // 있던 세 사람의 위치가 한 번에 온다
    await sleep(400);
    assert.deepEqual(s.frames.map((f) => f.map((m) => m.t)), [['floor', 'floor', 'floor']]);
    s.frames.length = r.frames.length = 0;
    p.send({ t: 'chat', m: '하나' });
    p.send({ t: 'move', x: 7, y: 7, z: 0, h: 0, a: 1 });
    p.send({ t: 'pose', a: 'bow' });
    p.send({ t: 'chat', m: '둘' });
    await r.wait('chat', (m) => m.m === '둘');
    assert.ok(r.frames.every((f) => !Array.isArray(f))); // 예전 화면은 하나씩
    await sleep(300);
    assert.ok(s.frames.length <= 2);
    assert.deepEqual(s.frames.flat().map((m) => m.t), ['chat', 'moves', 'pose', 'chat']);
    // 나에게만 오는 답은 기다리지 않되, 먼저 온 방송을 앞지르지 않는다.
    s.frames.length = 0;
    p.send({ t: 'chat', m: '셋' });
    p.send({ t: 'offer', to: S.id, kind: 'card' });
    await s.wait('offer');
    assert.deepEqual(s.frames.flat().map((m) => m.t), ['chat', 'offer']);
    s.frames.length = 0;
    p.send({ t: 'chat', m: '넷' });
    await sleep(20);
    const again = await enter(S, { b: 1 }); // 끊기 전에 모아 둔 것까지 보낸다
    await s.wait('kick');
    assert.deepEqual(s.frames.flat().map((m) => m.t).slice(0, 2), ['chat', 'kick']);
    again.ws.close();
    await hush(p, q, r);
  });

  await check('pack: 걷는 데 쓰는 그림을 한 번에', async () => {
    const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 8, 7]);
    const big = new Uint8Array(300 * 1024).fill(7);
    big.set(PNG);
    const get = (id, v) => api(`/api/pack/${id}${v === undefined ? '' : `?v=${encodeURIComponent(v)}`}`);
    const missing = async (id) => assert.deepEqual([(await get(id)).status, (await get(id)).data.error], [404, 'not_found']);
    await missing(P.id); // 그림이 없다
    await putSprite(P.token, 'photo');
    await putSprite(P.token, 'thing1');
    await missing(P.id); // 걷는 그림이 아니다
    await missing('zzzzzzzzzz');
    assert.equal((await api('/api/pack/abc')).status, 404);
    await putSprite(P.token, 'walk1', JPG);
    await putSprite(P.token, 'idle', PNG);
    const { sp } = (await putSprite(P.token, 'dance', big)).data.profile;
    const v = packKey(sp);
    const files = { idle: ['image/png', PNG], walk1: ['image/jpeg', JPG], dance: ['image/png', big] };
    const verify = (r2, want) => {
      assert.equal(r2.status, 200);
      const size = new DataView(r2.data.buffer).getUint32(0, true);
      const head = JSON.parse(new TextDecoder().decode(r2.data.subarray(4, 4 + size)));
      assert.deepEqual(head, Object.keys(SPRITES).filter((k) => want.includes(k)).map((k) => [k, files[k][0], files[k][1].length]));
      let at = 4 + size;
      for (const [k, , n] of head) {
        assert.ok(Buffer.from(r2.data.subarray(at, at + n)).equals(Buffer.from(files[k][1])), k);
        at += n;
      }
      assert.equal(at, r2.data.length);
    };
    const now = await get(P.id, v);
    verify(now, ['idle', 'walk1', 'dance']);
    assert.equal(now.headers.get('content-type'), 'application/octet-stream');
    assert.equal(now.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(now.headers.get('cache-control'), 'public, max-age=604800');
    for (const old of [undefined, '', 'idle1']) assert.equal((await get(P.id, old)).headers.get('cache-control'), 'no-cache');
    // 동작 그림이 아닌 것은 버전 표에 영향이 없고, 지우면 빠진다.
    await putSprite(P.token, 'photo');
    assert.match((await get(P.id, v)).headers.get('cache-control'), /604800/);
    const after = (await delSprite(P.token, 'dance')).data.profile.sp;
    verify(await get(P.id, packKey(after)), ['idle', 'walk1']);
    assert.equal((await get(P.id, v)).headers.get('cache-control'), 'no-cache');
    for (const r2 of await Promise.all(Array.from({ length: 30 }, () => get(P.id)))) verify(r2, ['idle', 'walk1']);
    for (const action of ['hide', 'ban']) {
      await adminAct(P.id, action);
      await missing(P.id);
      await adminAct(P.id, 'restore');
      assert.equal((await get(P.id)).status, 200);
    }
    await api('/api/me', { method: 'DELETE', token: P.token });
    await missing(P.id);
  });
  for (const c of [p, q, r]) c.ws.close();
}

// 화이트보드: 긋는 동안 같은 층에 보이고, 늦게 온 사람도 보고, 남의 그림은 혼자 못 지운다.
async function whiteboards() {
  const [A, B, C, D] = [await hire('그림이'), await hire('구경이'), await hire('늦은이'), await hire('딴층')];
  const at = (b, dx = 80) => ({ f: BOARDS[b].f, x: BOARDS[b].x + dx, y: BOARDS[b].y - 80 });
  let a = await enter(A, at('creative'));
  const b = await enter(B, at('creative', 150));
  const d = await enter(D, at('special'));
  const all = [a, b, d];
  const go = (c, id) => { c.send({ t: 'move', ...at(id), z: 0, h: 0, a: 0 }); c.send({ t: 'wbat', b: id }); };
  const see = async (c, id) => {
    c.send({ t: 'wb' });
    return c.wait('wb', (m) => m.b === id);
  };
  let n = 0;
  const line = async (c, id, p = [100, 100, 50, 50], ink = 0, w = 0) => {
    n += 1;
    c.send({ t: 'wbs', n, b: id, c: ink, w, p });
    return (await c.wait('wbk', (m) => m.n === n)).s;
  };
  const strokes = (m) => m.l.map(([s]) => s);

  await check('화이트보드: 판 앞에 서면 같은 층에 보인다', async () => {
    a.send({ t: 'wbs', n: 1, b: 'creative', c: 0, w: 0, p: [1, 1] }); // 아직 서지 않았다
    assert.deepEqual(await a.wait('wbx'), { t: 'wbx', n: 1 });
    a.send({ t: 'wbat', b: 'creative' });
    assert.deepEqual(await b.wait('wbat'), { t: 'wbat', id: A.id, b: 'creative' });
    a.send({ t: 'wbat', b: 'meetB' }); // 멀다
    assert.deepEqual(await a.wait('wbat'), { t: 'wbat', id: A.id, b: null, no: 'far' });
    await b.wait('wbat', (m) => m.b === null);
    for (const x of ['nope', 'constructor', 3, ['creative']]) a.send({ t: 'wbat', b: x });
    await b.none('wbat');
    await sleep(800);
    a.send({ t: 'wbat', b: 'creative' });
    await b.wait('wbat');
    await d.none('wbat', 0);
  });
  await check('화이트보드: 펜을 떼기 전에 보이고, 늦게 온 사람도 그때까지 그린 것을 본다', async () => {
    a.send({ t: 'wbs', n: 5, b: 'creative', c: 1, w: 2, p: [100, 100, 10, 20] });
    const first = await b.wait('wbs');
    assert.deepEqual(first, { t: 'wbs', b: 'creative', s: first.s, id: A.id, c: 1, w: 2, p: [100, 100, 10, 20] });
    assert.deepEqual(await a.wait('wbk'), { t: 'wbk', b: 'creative', n: 5, s: first.s });
    const late = await enter(C, at('creative', 200));
    assert.equal(late.welcome.people.find((x) => x.id === A.id).d, 'creative');
    assert.equal(late.welcome.people.find((x) => x.id === B.id).d, undefined);
    late.send({ t: 'wb' });
    const boards = [];
    for (const id of ['strategy', 'creative', 'meetA', 'meetB']) boards.push(await late.wait('wb', (m) => m.b === id));
    assert.deepEqual(boards.map((m) => m.l.length), [0, 1, 0, 0]);
    assert.deepEqual([boards[1].who, boards[1].l[0].slice(5)], [[[A.id, '그림이']], [100, 100, 10, 20]]);
    a.send({ t: 'wbs', n: 5, p: [120, 140, -5, 0] }); // 이어 긋기. 묶음마다 첫 점은 절대 좌표
    for (const c of [b, late]) assert.deepEqual(await c.wait('wbs', (m) => !m.id), { t: 'wbs', b: 'creative', s: first.s, p: [120, 140, -5, 0] });
    assert.deepEqual((await see(b, 'creative')).l[0].slice(5), [100, 100, 10, 20, 10, 20, -5, 0]);
    await d.none('wbs');
    late.ws.close();
  });
  await check('화이트보드: 다른 층에서 CCTV 로 보면 그림을 한 번 받고, 그다음은 바뀐 것만 온다', async () => {
    d.send({ t: 'cam', f: '2F' });
    await d.wait('cam');
    const shot = await d.wait('wb');
    await d.none('wb');
    assert.deepEqual([shot.b, shot.who, shot.l.length], ['creative', [[A.id, '']], 1]); // 빈 판은 오지 않고 이름은 비어 있다
    const s = await line(a, 'creative', [200, 200, 10, 10]);
    assert.deepEqual(await d.wait('wbs'), { t: 'wbs', b: 'creative', s, id: A.id, c: 0, w: 0, p: [200, 200, 10, 10] });
    a.send({ t: 'wbu' });
    assert.deepEqual(await d.wait('wbd'), { t: 'wbd', b: 'creative', s: [s] });
    await d.none('wb');
    d.send({ t: 'cam', f: null });
    await sleep(300);
    await line(a, 'creative', [300, 300]);
    a.send({ t: 'wbu' });
    await b.wait('wbd', (m) => m.s[0] > s);
    for (const t of ['wbs', 'wbd', 'wb']) await d.none(t);
    await hush(...all);
  });
  await check('화이트보드: 틀린 값은 거절하고 판 밖의 점은 당긴다', async () => {
    const p = [10, 10];
    const bad = [
      { b: 'creative', c: 6, w: 0, p }, { b: 'creative', c: -1, w: 0, p }, { b: 'creative', c: '#000000', w: 0, p }, { b: 'creative', c: 0, w: 5, p }, { b: 'creative', c: 0, p },
      { b: 'meetA', c: 0, w: 0, p }, { b: 'nope', c: 0, w: 0, p }, { b: 'creative', c: 0, w: 0, p: [1] }, { b: 'creative', c: 0, w: 0, p: [1, 2, 3] },
      { b: 'creative', c: 0, w: 0, p: [1.5, 2] }, { b: 'creative', c: 0, w: 0, p: ['1', 2] }, { b: 'creative', c: 0, w: 0, p: [1e9, 2] }, { b: 'creative', c: 0, w: 0 },
      { b: 'creative', c: 0, w: 0, p: Array(162).fill(1) }, { p }, // 시작하지 않은 선을 잇는다
    ];
    for (const [i, x] of bad.entries()) {
      a.send({ t: 'wbs', n: 1000 + i, ...x });
      await a.wait('wbx', (m) => m.n === 1000 + i);
      await sleep(80);
    }
    a.send({ t: 'wbs', n: 'x', b: 'creative', c: 0, w: 0, p });
    await b.none('wbs');
    const s = await line(a, 'creative', [-50, 5000, 9000, -9000]);
    assert.deepEqual((await see(b, 'creative')).l.find((l) => l[0] === s).slice(5), [0, 1200, BOARDS.creative.W, -1200]);
  });
  await check('화이트보드: 판마다 따로이고, 되돌리기는 내 것만', async () => {
    await hush(...all);
    go(b, 'strategy');
    const s = await line(b, 'strategy');
    assert.equal((await a.wait('wbs')).b, 'strategy');
    const before = strokes(await see(a, 'creative'));
    b.send({ t: 'wbu' });
    for (const c of [a, b]) assert.deepEqual(await c.wait('wbd'), { t: 'wbd', s: [s], b: 'strategy' });
    b.send({ t: 'wbu' }); // 더는 내 것이 없다
    go(b, 'creative');
    b.send({ t: 'wbu' });
    await a.none('wbd');
    assert.deepEqual(strokes(await see(a, 'creative')), before);
    a.send({ t: 'wbu' });
    assert.deepEqual((await b.wait('wbd')).s, [before.at(-1)]);
    go(d, 'special');
    await line(d, 'special');
    await a.none('wbs');
  });
  await check('화이트보드: 전부 지우기는 옆 사원이 좋다고 해야 한다', async () => {
    await sleep(3000);
    await hush(...all);
    b.send({ t: 'wbw' });
    assert.deepEqual(await a.wait('wbq'), { t: 'wbq', b: 'creative', id: B.id });
    assert.equal((await b.wait('wbq')).n, 1);
    await d.none('wbq');
    b.send({ t: 'wby', from: B.id, b: 'creative', ok: true }); // 내가 나에게 답할 수 없다
    d.send({ t: 'wby', from: B.id, b: 'creative', ok: true }); // 다른 층
    await a.none('wbc');
    a.send({ t: 'wby', from: B.id, b: 'creative', ok: false });
    assert.deepEqual(await b.wait('wbn'), { t: 'wbn', id: B.id, by: A.id, b: 'creative' });
    a.send({ t: 'wby', from: B.id, b: 'creative', ok: true }); // 이미 끝났다
    await a.none('wbc');
    b.send({ t: 'wbw' });
    await a.wait('wbq');
    b.send({ t: 'wbw' });
    assert.equal((await b.wait('error')).code, 'wipe');
    a.send({ t: 'wby', from: B.id, b: 'creative', ok: true });
    for (const c of [a, b]) assert.deepEqual(await c.wait('wbc'), { t: 'wbc', id: B.id, by: A.id, b: 'creative' });
    assert.equal((await see(a, 'creative')).l.length, 0);
    // 내 것만 있으면 바로, 남의 것인데 혼자면 하루가 지나야
    const s = await line(a, 'creative');
    a.send({ t: 'wbw' });
    await b.wait('wbc');
    assert.ok(s > 0);
    await line(a, 'creative');
    a.ws.close();
    await b.wait('leave');
    await sleep(10_000);
    b.send({ t: 'wbw' });
    assert.match((await b.wait('error')).message, /오늘 그린 그림/);
    assert.equal((await see(b, 'creative')).l.length, 1);
  });
  await check('화이트보드: 한도를 넘으면 많이 그린 사원의 오래된 선부터 빠진다', async () => {
    a = await enter(A, at('creative'));
    a.send({ t: 'wbat', b: 'creative' });
    b.send({ t: 'wbat', b: 'creative' });
    await hush(a, b);
    const keep = await line(a, 'creative');
    let sent = 0;
    for (let i = 0; i < 16; i += 1) {
      n += 1;
      for (let k = 0; k < 10; k += 1) {
        b.send({ t: 'wbs', n, ...(k ? {} : { b: 'creative', c: 2, w: 0 }), p: Array.from({ length: 160 }, (_, j) => (j < 2 ? 500 : (j % 4 < 2 ? 7 : -7))) });
        sent += 160;
        await sleep(80);
      }
    }
    assert.ok(sent > CAP.nums);
    const gone = await a.wait('wbd');
    assert.equal(gone.old, 1);
    const m = await see(a, 'creative');
    assert.ok(m.l.reduce((q, l) => q + l.length - 5, 0) <= CAP.nums);
    assert.ok(strokes(m).includes(keep) && !strokes(m).includes(gone.s[0]));
    b.send({ t: 'wbs', n, p: Array(160).fill(1) }); // 선 하나의 길이도 막는다
    await b.wait('wbx');
    await sleep(3000);
    b.inbox.length = 0;
    for (let i = 0; i < 60; i += 1) b.send({ t: 'wbs', n: 5000 + i, b: 'creative', c: 0, w: 0, p: [1, 1] });
    await sleep(500);
    assert.ok(b.inbox.filter((x) => x.t === 'wbk').length <= 40);
  });
  await check('화이트보드: 걸어 나가면 펜을 놓고, 층을 옮겨도 그렇다', async () => {
    await sleep(3000);
    await hush(...all, a);
    a.send({ t: 'move', x: BOARDS.creative.x + 900, y: BOARDS.creative.y, z: 0, h: 0, a: 1 });
    for (const c of [a, b]) assert.deepEqual(await c.wait('wbat'), { t: 'wbat', id: A.id, b: null });
    go(a, 'creative');
    await b.wait('wbat');
    a.send({ t: 'floor', ...at('special'), z: 0, h: 0 });
    await b.wait('wbat', (m) => m.b === null);
    assert.equal((await d.wait('floor')).d, undefined);
    a.send({ t: 'floor', ...at('creative'), z: 0, h: 0 });
    go(a, 'creative');
    await line(a, 'creative');
  });
  await check('화이트보드: 예전 화면이 그려도 새 화면에 보인다', async () => {
    await hush(a, b);
    b.send({ t: 'draw', c: '#c1272d', w: 4, p: [0, 0, 500, 300, 2000, 900] });
    const { W } = BOARDS.creative;
    const m = await a.wait('wbs');
    assert.deepEqual([m.id, m.c, m.w, m.p], [B.id, 1, 0, [0, 0, W / 2, 600, W / 2, 600]]);
    for (const x of [{ c: 'red', w: 4, p: [0, 0] }, { c: '#000000', w: 4, p: 'x' }, { c: '#000000', p: [1, 1] }, {}]) b.send({ t: 'draw', ...x });
    await a.none('wbs');
  });
  await check('화이트보드: 신고, 관리자 화면, 한 사원의 그림 빼기, 비우기', async () => {
    const send = (id, reason, board) => api('/api/report', { method: 'POST', token: A.token, body: { id, reason, board }, headers: { 'cf-connecting-ip': A.ip } });
    await send(B.id, '채팅');
    for (let i = 0; i < 2; i += 1) assert.equal((await send(B.id, '낙서', 'creative')).status, 200);
    const user = (await api('/api/admin/list?filter=reported', { admin: ADMIN })).data.users.find((u) => u.id === B.id);
    assert.deepEqual(user.reports.map((x) => x.reason), ['채팅 / [화이트보드 크리에이티브팀] 낙서']);
    assert.equal((await api('/api/admin/boards')).status, 401);
    const { boards } = (await api('/api/admin/boards', { admin: ADMIN })).data;
    assert.deepEqual(boards.map((x) => x.id), ['creative', 'special']);
    assert.deepEqual(boards[0].who.map(([id]) => id).sort(), [A.id, B.id].sort());
    const post = (path, body) => api(path, { method: 'POST', admin: ADMIN, body });
    assert.equal((await post('/api/admin/strip-board', { user: B.id, id: 'nope' })).status, 400);
    await hush(a, b);
    assert.equal((await post('/api/admin/strip-board', { user: B.id, id: 'creative' })).status, 200);
    await a.wait('wbd');
    assert.equal((await b.wait('wbat')).b, null); // 그리던 사람은 물러난다
    assert.deepEqual((await see(a, 'creative')).who.map(([id]) => id), [A.id]);
    assert.equal((await post('/api/admin/clear-board', { id: 'creative' })).status, 200);
    assert.deepEqual(await a.wait('wbc'), { t: 'wbc', id: null, by: null, b: 'creative' });
    await a.wait('boardclear');
    assert.equal((await see(d, 'special')).l.length, 1);
    assert.equal((await post('/api/admin/clear-board', {})).status, 200);
    await d.wait('wbc');
  });
  await check('화이트보드: 가려진 사원은 못 그리고, 차단하면 그림도 사라진다', async () => {
    await sleep(3000);
    go(a, 'creative');
    go(b, 'creative');
    await line(a, 'creative');
    await line(b, 'creative');
    await hush(a, b);
    await adminAct(B.id, 'hide');
    await a.wait('wbd');
    assert.equal((await b.wait('wbat')).b, null);
    b.send({ t: 'wbat', b: 'creative' });
    assert.equal((await b.wait('wbat')).no, 'hidden');
    b.send({ t: 'draw', c: '#000000', w: 4, p: [1, 1] });
    await a.none('wbs');
    await adminAct(A.id, 'ban');
    await b.wait('wbd');
    assert.equal((await see(b, 'creative')).l.length, 0);
  });
  for (const c of [a, b, d]) c.ws.close();
}

// 서버를 껐다 켠다: 저장된 것이 남는지, 시간이 지난 물건이 사라지는지, 옛 저장소와 입사 코드 없는 설정도 되는지.
// 문자. 층이 달라도, 접속하지 않았어도, 예비사원도 된다
async function texts() {
  const A = await hire('문자1');
  const B = await hire('문자2', trainee);
  const C = await hire('문자3');
  let a = await enter(A);
  let b = await enter(B, { f: '1F' });
  const say = (c, to, m, q) => c.send({ t: 'dm', to, m, ...(q === undefined ? {} : { q }) });
  const sent = (c) => c.wait('dm', (m) => m.me === 1);
  const got = (c) => c.wait('dm', (m) => m.me === 0);
  const refused = (c) => c.wait('error', (m) => m.code === 'dm');
  const list = async (c) => { c.send({ t: 'dms' }); return (await c.wait('dms')).l; };
  const open = async (c, id) => { c.send({ t: 'dmo', id }); return c.wait('dmo', (m) => m.id === id); };

  await check('문자: 다른 층의 예비사원과 주고받는다', async () => {
    assert.equal(a.welcome.dm, undefined);
    say(a, B.id, '  안녕하세요\u0000 \r\n반가워요\u202E ', 7);
    const mine = await sent(a);
    assert.deepEqual(mine, { t: 'dm', id: B.id, me: 1, m: '안녕하세요\n반가워요', at: mine.at, q: 7 });
    assert.deepEqual(await got(b), { t: 'dm', id: A.id, me: 0, m: mine.m, at: mine.at, p: A.profile });
    say(b, A.id, `${'가'.repeat(250)}`);
    assert.equal((await got(a)).m, '가'.repeat(200));
    say(b, A.id, '1\n2\n3\n4\n5\n6\n7\n8');
    assert.equal((await got(a)).m, '1\n2\n3\n4\n5\n6 7 8');
    for (const m of [' \n ', 3, null]) say(b, A.id, m);
    await a.none('dm');
  });
  await check('문자: 목록과 안 읽은 수, 열면 읽은 것이 되고 상대에게 알린다', async () => {
    const [row] = await list(a);
    assert.deepEqual([row.p, row.me, row.m, row.n], [B.profile, 0, '1\n2\n3\n4\n5\n6 7 8', 2]);
    assert.deepEqual((await list(b)).map((x) => [x.p.id, x.me, x.n]), [[A.id, 1, 1]]);
    await b.none('dmr', 0);
    const talk = await open(a, B.id);
    assert.deepEqual([talk.p, talk.l.map(([me]) => me), talk.r], [B.profile, [1, 0, 0], 0]);
    const read = await b.wait('dmr');
    assert.deepEqual(read, { t: 'dmr', id: A.id, at: read.at });
    assert.ok(read.at >= talk.l[2][2]);
    assert.equal((await list(a))[0].n, 0);
    assert.equal((await open(b, A.id)).r, read.at);
    await a.wait('dmr');
    await open(a, B.id); // 새로 읽은 것이 없으면 알리지 않는다
    a.send({ t: 'dmr', id: B.id });
    await b.none('dmr');
    say(b, A.id, '하나 더');
    await got(a);
    a.send({ t: 'dmr', id: B.id });
    assert.equal((await b.wait('dmr')).id, A.id);
    assert.deepEqual((await open(a, C.id)).l, []);
  });
  await check('문자: 퇴근한 사원에게도 가고, 들어올 때 안 읽은 수를 알려 준다', async () => {
    b.ws.close();
    await a.wait('leave', (m) => m.id === B.id);
    await sleep(6000); // 하나는 저장된 뒤, 하나는 아직 메모리에만 있을 때
    for (const [i, to] of [B.id, B.id, C.id].entries()) say(a, to, `쪽지 ${i}`);
    for (let n = 0; n < 3; n += 1) await sent(a);
    b = await enter(B, { f: '1F' });
    assert.equal(b.welcome.dm, 2);
    const c = await enter(C);
    assert.equal(c.welcome.dm, 1);
    assert.deepEqual((await list(c)).map((x) => [x.p.id, x.m]), [[A.id, '쪽지 2']]);
    c.ws.close();
    assert.deepEqual((await list(a)).map((x) => x.p.id), [C.id, B.id]);
  });
  await check('문자: 내 목록에서만 지우고, 새 말부터 다시 보인다', async () => {
    a.send({ t: 'dmx', id: B.id });
    assert.deepEqual(await a.wait('dmx'), { t: 'dmx', id: B.id });
    assert.deepEqual((await list(a)).map((x) => x.p.id), [C.id]);
    assert.deepEqual([(await open(a, B.id)).l, (await open(b, A.id)).l.length], [[], 6]);
    say(b, A.id, '다시');
    await got(a);
    assert.deepEqual((await list(a)).map((x) => [x.p.id, x.m, x.n]), [[B.id, '다시', 1], [C.id, '쪽지 2', 0]]);
    assert.deepEqual((await open(a, B.id)).l.map(([, m]) => m), ['다시']);
  });
  await check('문자: 못 보내는 사원과 횟수 제한', async () => {
    const s = await enter(await hire('도배', trainee));
    for (const [to, q] of [[s.id, 1], ['x'.repeat(10), 2], [['a'], 3]]) {
      say(s, to, '안녕', q);
      const e = await refused(s);
      assert.ok(e.message);
      assert.deepEqual([e.to, e.q], [typeof to === 'string' ? to : undefined, q]);
    }
    const crowd = [];
    for (let n = 0; n < 11; n += 1) crowd.push(await hire(`받는이${n}`, trainee));
    const tryTo = async (n) => { s.inbox.length = 0; say(s, crowd[n].id, '저기요', n); await sleep(150); return s.inbox.some((m) => m.t === 'dm' && m.me === 1 && m.q === n); };
    const first = [];
    for (let n = 0; n < 7; n += 1) first.push(await tryTo(n));
    assert.deepEqual(first, [true, true, true, true, true, true, false]);
    await sleep(10_000);
    const next = [];
    for (const n of [6, 7, 8, 9, 10]) next.push(await tryTo(n));
    assert.deepEqual(next, [true, true, true, true, false]);
    assert.match(s.inbox.find((m) => m.code === 'dm').message, /10명/);
    const r = await enter(crowd[0], { f: '1F' });
    say(r, s.id, '네?');
    await sent(r);
    await sleep(10_000);
    assert.equal(await tryTo(10), true); // 답장을 준 사원은 세지 않는다
    s.ws.close();
    r.ws.close();
  });
  await check('문자: 차단된 사원은 못 보내고 못 받는다. 퇴사하면 대화가 지워진다', async () => {
    const D = await hire('차단');
    const d = await enter(D);
    assert.equal((await adminAct(D.id, 'ban')).status, 200);
    await d.wait('kick');
    say(d, A.id, '몰래');
    await a.none('dm');
    say(a, D.id, '계세요?');
    assert.equal((await refused(a)).to, D.id);
    assert.equal((await api('/api/me', { method: 'DELETE', token: B.token })).status, 200);
    assert.deepEqual((await list(a)).map((x) => x.p.id), [C.id]);
    a.send({ t: 'dmo', id: B.id });
    assert.equal((await refused(a)).to, B.id);
    const all = JSON.stringify((await api('/api/admin/list?filter=all', { admin: ADMIN })).data);
    assert.ok(!all.includes('쪽지 2')); // 관리자 화면에는 문자 내용이 없다
    for (const x of [a, b]) x.ws.close();
  });
}

// 문자로 보내는 사진
const JPG = (n = 900) => { const j = new Uint8Array(n).fill(7); j.set([0xff, 0xd8, 0xff, 0xe0]); return j; };
const sendPic = (token, fields, img = JPG()) => {
  const f = form({ w: 1200, h: 900, m: '', ...fields });
  if (img) f.set('img', new Blob([img]), 'a.jpg');
  return api('/api/pic', { method: 'POST', token, body: f });
};
async function pics() {
  const post = sendPic;
  const [A, B, C] = [await hire('사진1'), await hire('사진2', trainee), await hire('사진3')];
  const [a, b] = [await enter(A), await enter(B, { f: '1F' })];
  const see = (token, id) => api(`/api/pic/${id}`, { token });
  const open = async (c, id) => { c.send({ t: 'dmo', id }); return c.wait('dmo', (m) => m.id === id); };
  let one;

  await check('문자 사진: 보내면 상대에게 바로 가고, 두 사원만 볼 수 있다', async () => {
    const r = await post(A.token, { to: B.id, m: '  옥상이에요 ' });
    assert.equal(r.status, 200);
    one = r.data.x[0];
    assert.deepEqual(r.data, { m: '옥상이에요', x: [one, 1200, 900], at: r.data.at });
    assert.deepEqual(await b.wait('dm', (m) => m.me === 0), { t: 'dm', id: A.id, me: 0, m: '옥상이에요', at: r.data.at, x: [one, 1200, 900], p: A.profile });
    for (const token of [A.token, B.token]) {
      const got = await see(token, one);
      assert.deepEqual([got.status, got.headers.get('content-type'), got.data.length], [200, 'image/jpeg', 900]);
      assert.match(got.headers.get('cache-control'), /private/);
    }
    assert.equal((await see(undefined, one)).status, 401);
    assert.deepEqual([(await see(C.token, one)).status, (await see(C.token, one)).data.error], [404, 'pic_old']);
    assert.equal((await see(A.token, 'a'.repeat(16))).data.error, 'pic_old');
    const plain = await post(B.token, { to: A.id });
    assert.equal(plain.data.m, '');
    a.send({ t: 'dms' });
    const [row] = (await a.wait('dms')).l;
    assert.deepEqual([row.m, row.x, row.n], ['', plain.data.x, 1]);
    assert.deepEqual((await open(a, B.id)).l.map(([me, m, , x]) => [me, m, x]), [[1, '옥상이에요', [one, 1200, 900]], [0, '', plain.data.x]]);
  });
  await check('문자 사진: 형식과 크기, 못 보내는 사원', async () => {
    assert.equal((await post(A.token, { to: B.id }, PNG)).data.error, 'image');
    assert.equal((await post(A.token, { to: B.id }, null)).data.error, 'image');
    assert.equal((await post(A.token, { to: B.id, w: 'x' })).data.error, 'image');
    assert.equal((await post(A.token, { to: B.id }, JPG(LIMITS.picBytes + 1))).data.error, 'too_large');
    for (const to of [A.id, 'x'.repeat(10), 'zz']) assert.deepEqual([(await post(A.token, { to })).status, (await post(A.token, { to })).data.error], [409, 'dm']);
    assert.equal((await post('0'.repeat(64), { to: B.id })).status, 401);
    await b.none('dm');
  });
  await check('문자 사진: 신고한 사진만 관리자에게 보이고, 지우면 아무도 못 본다', async () => {
    const list = async () => (await api('/api/admin/pics', { admin: ADMIN })).data.list;
    const view = (id) => api(`/api/admin/pic/${id}`, { admin: ADMIN });
    assert.deepEqual([await list(), (await view(one)).status, (await api('/api/admin/pics')).status], [[], 404, 401]);
    const report = (token, id, pic) => api('/api/report', { method: 'POST', token, body: { id, reason: '부적절한 그림', pic } });
    await report(C.token, A.id, one); // 받지 않은 사원의 신고로는 사진이 넘어가지 않는다
    assert.deepEqual(await list(), []);
    assert.equal((await report(B.token, A.id, one)).status, 200);
    const [r] = await list();
    assert.deepEqual([r.id, r.by, r.name, r.reason, r.hidden], [one, A.id, '사진1', '부적절한 그림', false]);
    assert.equal((await view(one)).data.length, 900);
    const { data } = await api('/api/admin/list?filter=reported', { admin: ADMIN });
    assert.match(data.users.find((u) => u.id === A.id).reports.map((x) => x.reason).join(), /\[문자 사진\]/);
    assert.equal((await api('/api/admin/delete-pic', { method: 'POST', admin: ADMIN, body: { id: one } })).status, 200);
    assert.deepEqual([await list(), (await see(B.token, one)).data.error, (await see(A.token, one)).data.error], [[], 'pic_off', 'pic_off']);
  });
  await check('문자 사진: 가려지거나 차단된 사원의 사진은 안 보이고 못 보낸다. 퇴사하면 지워진다', async () => {
    const x = (await post(C.token, { to: B.id })).data.x[0];
    await adminAct(C.id, 'hide');
    assert.deepEqual([(await see(B.token, x)).data.error, (await see(C.token, x)).status, (await post(C.token, { to: B.id })).status], ['pic_off', 200, 409]);
    await adminAct(C.id, 'restore');
    assert.equal((await see(B.token, x)).status, 200);
    await adminAct(C.id, 'ban');
    assert.equal((await see(B.token, x)).data.error, 'pic_off');
    await adminAct(C.id, 'delete');
    assert.equal((await see(B.token, x)).data.error, 'pic_old');
  });
  await check('문자 사진: 둘 다 지운 대화의 사진은 사라지고, 1분에 6장까지', async () => {
    const x = (await post(B.token, { to: A.id })).data.x[0];
    await a.wait('dm', (m) => m.x?.[0] === x);
    a.send({ t: 'dmx', id: B.id });
    await a.wait('dmx');
    assert.equal((await see(A.token, x)).status, 200);
    b.send({ t: 'dmx', id: A.id });
    await b.wait('dmx');
    assert.equal((await see(A.token, x)).data.error, 'pic_old');
    const codes = [];
    for (let n = 0; n < 6; n += 1) codes.push((await post(B.token, { to: A.id })).status);
    assert.ok(codes.includes(409), codes.join());
  });
  for (const c of [a, b]) c.ws.close();
}

// 사내 메일. 받은 쪽과 보낸 쪽이 따로 지우고, 관리자는 신고된 것만 본다
async function mail() {
  const [A, B, C, D, E] = [await hire('메일1'), await hire('메일2', trainee), await hire('메일3'), await hire('메일4'), await hire('메일5')];
  let [a, b, c, d] = [await enter(A), await enter(B, { f: '1F' }), await enter(C, { f: 'RF' }), await enter(D)];
  let q = 0;
  const post = (x, to, k, m) => { q += 1; x.send({ t: 'mail', to, k, m, q }); };
  const send = async (x, to, k = '제목', m = '내용') => { post(x, to, k, m); const n = q; return x.wait('mail', (v) => v.q === n); };
  const got = (x) => x.wait('mail', (v) => v.me === 0);
  const refused = async (x, to, k = '제목', m = '내용') => {
    post(x, to, k, m);
    const n = q;
    const e = await x.wait('error', (v) => v.q === n);
    assert.deepEqual([Object.keys(e).sort(), e.code], [['code', 'message', 'q', 't'], 'mail']);
    return e.message;
  };
  const box = async (x) => {
    x.asked = (x.asked || []).slice(-5); // 목록은 5초에 5번
    if (x.asked.length === 5) await sleep(x.asked[0] + 5100 - Date.now());
    x.asked.push(Date.now());
    x.send({ t: 'mails' });
    return x.wait('mails');
  };
  const ids = (list) => list.map((v) => v.id);
  const open = async (x, id) => { x.send({ t: 'mailo', id }); return x.wait('mailo', (v) => v.id === id); };
  const gone = async (x, id) => { assert.deepEqual(await x.wait('mailx'), { t: 'mailx', ids: [id] }); };
  const admin = (path, body, key = ADMIN) => api(`/api/admin/${path}`, { method: body ? 'POST' : 'GET', admin: key, body });
  const again = async (edit) => {
    await stop();
    const db = openDb();
    try { edit(db); } finally { db.close(); }
    await start([`ADMIN_KEY:${ADMIN}`, `STAFF_CODE:${CODE}`]);
  };
  let first; let long; let lines;

  await check('메일: 보내면 바로 가고, 줄바꿈은 남기고 나머지는 다듬는다', async () => {
    assert.equal(a.welcome.ml, undefined);
    assert.deepEqual(await box(a), { t: 'mails', in: [], out: [] });
    first = await send(a, B.id, ' 회의\n자료\u0000 ', '\n첫\t 줄  \r\n\r\n \r\n\r\n  둘째\u202E 줄\n');
    assert.deepEqual(first, { t: 'mail', me: 1, id: first.id, p: B.profile, k: '회의자료', m: '첫 줄\n\n  둘째 줄', at: first.at, q });
    assert.ok(Number.isInteger(first.id) && Math.abs(Date.now() - first.at) < 5000);
    assert.deepEqual(await got(b), { t: 'mail', me: 0, id: first.id, p: A.profile, k: '회의자료', g: '첫 줄    둘째 줄', at: first.at });
    long = await send(c, B.id, '😀'.repeat(LIMITS.mailTitle + 5), '😀'.repeat(LIMITS.mail + 5)); // 가장 긴 메일도 메시지 하나에 들어간다
    assert.deepEqual([long.k, long.m], ['😀'.repeat(LIMITS.mailTitle), '😀'.repeat(LIMITS.mail)]);
    assert.equal((await got(b)).g, '😀'.repeat(60));
    lines = await send(b, A.id, '줄', Array.from({ length: 50 }, (_, n) => n).join('\n'));
    assert.equal(lines.m, Array.from({ length: 40 }, (_, n) => n).join('\n'));
    await got(a);
    for (const x of [a, b]) await x.none('mail', 50);
    await d.none('mail', 0);
  });
  await check('메일: 목록은 새것부터, 열면 읽은 것이 되고 보낸 사원에게 알린다', async () => {
    const mine = await box(b);
    assert.deepEqual(mine.in, [
      { id: long.id, p: C.profile, k: long.k, g: '😀'.repeat(60), at: long.at, r: 0 },
      { id: first.id, p: A.profile, k: '회의자료', g: '첫 줄    둘째 줄', at: first.at, r: 0 },
    ]);
    assert.deepEqual(mine.out.map((x) => [x.id, x.p.id, x.g.length, x.r]), [[lines.id, A.id, 60, 0]]);
    assert.deepEqual(await open(a, first.id), { t: 'mailo', id: first.id, m: first.m }); // 보낸 사원이 열어 봐도 읽은 것이 아니다
    assert.equal((await box(a)).out[0].r, 0);
    await a.none('mailr', 0);
    assert.deepEqual(await open(b, first.id), { t: 'mailo', id: first.id, m: first.m });
    assert.deepEqual(await a.wait('mailr'), { t: 'mailr', id: first.id });
    await open(b, first.id); // 두 번째는 알리지 않는다
    await a.none('mailr');
    assert.equal((await box(a)).out[0].r, 1);
    assert.deepEqual((await box(b)).in.map((x) => x.r), [0, 1]);
    c.send({ t: 'mailo', id: first.id }); // 남의 메일은 없는 것과 같다
    await gone(c, first.id);
    c.send({ t: 'mailo', id: 1 });
    await gone(c, 1);
    for (const id of [String(first.id), null, [first.id], 1.5]) c.send({ t: 'mailo', id });
    await c.none('mailo');
    await c.none('mailx', 0);
  });
  await check('메일: 퇴근한 사원에게도 가고, 들어올 때 안 읽은 수를 알려 준다', async () => {
    b.ws.close();
    await a.wait('leave', (m) => m.id === B.id);
    const late = await send(d, B.id, '퇴근 뒤');
    b = await enter(B, { f: '1F' });
    assert.equal(b.welcome.ml, 2);
    await open(b, late.id);
    await d.wait('mailr');
    b.ws.close();
    b = await enter(B, { f: '1F' });
    assert.equal(b.welcome.ml, 1);
    assert.deepEqual(ids((await box(b)).in), [late.id, long.id, first.id]);
  });
  await check('메일: 내 쪽에서만 지우고, 남의 메일은 못 지운다', async () => {
    c.send({ t: 'mailx', id: first.id });
    await gone(c, first.id);
    b.send({ t: 'mailx', id: first.id });
    await gone(b, first.id);
    assert.ok(!ids((await box(b)).in).includes(first.id));
    b.send({ t: 'mailo', id: first.id });
    await gone(b, first.id);
    assert.deepEqual(ids((await box(a)).out), [first.id]);
    assert.equal((await open(a, first.id)).m, first.m);
    await a.none('mailx', 0);
    a.send({ t: 'mailx', id: first.id }); // 둘 다 지웠다. 행이 없어졌는지는 아래에서 저장소를 열어 본다
    await gone(a, first.id);
    assert.deepEqual((await box(a)).out, []);
  });
  await check('메일: 못 보내는 까닭을 알려 준다', async () => {
    const e = await enter(E);
    for (const [k, m] of [['', '내용'], [' \n ', '내용'], ['제목', ' \r\n \u200B '], [['제목'], '내용'], ['제목', 3]]) assert.match(await refused(e, A.id, k, m), /제목과 내용/);
    e.ws.close();
    let e2 = await enter(E);
    assert.match(await refused(e2, E.id), /나에게는/);
    for (const to of ['x'.repeat(10), ['a'], undefined]) assert.match(await refused(e2, to), /없는 사원/);
    assert.ok((await send(e2, A.id)).id); // 거절당한 것은 세지 않는다
    assert.match(await refused(e2, A.id), /10초/);
    e2.ws.close();
    e2 = await enter(E); // 다시 들어와도 이어서 센다
    assert.match(await refused(e2, A.id), /10초/);
    e2.ws.close();
    const F = await hire('메일차단');
    await adminAct(F.id, 'ban');
    assert.match(await refused(d, F.id), /받을 수 없는/);
    await got(a);
  });
  await check('메일: 가려진 사원은 못 보내고, 보냈던 메일은 가려진 동안 안 보인다', async () => {
    await adminAct(C.id, 'hide');
    assert.match(await refused(c, A.id), /지금은/);
    assert.ok(!ids((await box(b)).in).includes(long.id));
    b.send({ t: 'mailo', id: long.id });
    await gone(b, long.id);
    b.ws.close();
    b = await enter(B, { f: '1F' });
    assert.equal(b.welcome.ml, undefined);
    assert.deepEqual(ids((await box(c)).out), [long.id]); // 본인에게는 보인다
    await adminAct(C.id, 'restore');
    assert.ok(ids((await box(b)).in).includes(long.id));
  });
  await check('메일: 받은 사원이 신고한 것만 관리자에게 보이고, 지우면 양쪽에서 사라진다', async () => {
    const list = async () => (await admin('mails')).data.list;
    const tell = (from, id, n, reason = '불쾌한 내용') => api('/api/report', { method: 'POST', token: from.token, body: { id, reason, mail: n }, headers: { 'cf-connecting-ip': from.ip } });
    const reasons = async (id) => (await admin('list?filter=reported')).data.users.find((u) => u.id === id).reports.map((x) => x.reason);
    assert.deepEqual([await list(), (await admin('mails', undefined, 'wrong')).status], [[], 401]);
    await tell(A, C.id, long.id); // 받지 않은 사원이 신고해도 메일은 넘어가지 않는다
    await tell(C, B.id, long.id); // 보낸 사원도
    await tell(B, C.id, String(long.id));
    assert.deepEqual([await list(), (await reasons(C.id)).join().includes('메일')], [[], false]);
    assert.equal((await tell(B, C.id, long.id)).status, 200);
    assert.deepEqual(await list(), [{ id: long.id, k: long.k, m: long.m, at: long.at, from: { id: C.id, name: '메일3' }, to: { id: B.id, name: '메일2' }, reason: '불쾌한 내용' }]);
    assert.ok((await reasons(C.id)).includes(`불쾌한 내용 / [메일 "${long.k}"] 불쾌한 내용`));
    await hush(a, b, c);
    assert.equal((await admin('delete-mail', { id: 'x' })).status, 400);
    for (const id of [lines.id, long.id]) assert.equal((await admin('delete-mail', { id })).status, 200); // 앞의 것은 신고되지 않아서 그대로 있다
    for (const x of [b, c]) await gone(x, long.id);
    await a.none('mailx', 100);
    assert.deepEqual([await list(), ids((await box(c)).out), ids((await box(a)).in).includes(lines.id)], [[], [], true]);
  });
  await check('메일: 퇴사하면 주고받은 메일이 상대에게서도 사라진다', async () => {
    const [G, H] = [await hire('메일퇴사'), await hire('메일남음')];
    const [g, h] = [await enter(G), await enter(H)];
    const [one, two] = [await send(g, A.id), await send(h, G.id)];
    await hush(a, h);
    assert.equal((await api('/api/me', { method: 'DELETE', token: G.token })).status, 200);
    await gone(a, one.id);
    await gone(h, two.id);
    assert.ok(!ids((await box(a)).in).includes(one.id));
    assert.deepEqual((await box(h)).out, []);
    h.ws.close();
  });
  await check('메일: 하루 쓰기 한도를 넘으면 못 보내고, 읽은 것은 깨어 있는 동안만 기억한다', async () => {
    await again((db) => {
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM mails WHERE n IN (?, ?)').get(first.id, long.id).n, 0);
      db.prepare("INSERT OR REPLACE INTO meta (k, v) VALUES ('spent', ?)").run(JSON.stringify({ day: Math.floor(Date.now() / 86_400_000), w: 50_000, r: 0 }));
    });
    [a, b] = [await enter(A), await enter(B, { f: '1F' })];
    assert.equal(a.welcome.ml, 2); // 줄, E 가 보낸 것
    assert.match(await refused(a, B.id), /오늘은/);
    assert.equal((await open(a, lines.id)).m, lines.m);
    await b.wait('mailr', (m) => m.id === lines.id);
    assert.deepEqual([(await box(a)).in.find((x) => x.id === lines.id).r, (await box(b)).out[0].r], [1, 1]);
    a.ws.close();
    a = await enter(A);
    assert.equal(a.welcome.ml, 1);
  });
  await check('메일: 서버를 다시 켜도 남고, 넘치거나 60일 지난 것은 사라진다', async () => {
    const [W, R, X] = [await hire('많이보냄'), await hire('많이받음'), await hire('메일손님')];
    const now = Date.now();
    await again((db) => {
      db.exec("DELETE FROM meta WHERE k IN ('spent', 'mails')");
      const put = db.prepare('INSERT INTO mails (to_id, n, by_id, f, k, m) VALUES (?, ?, ?, ?, ?, ?)');
      for (let n = 1; n <= 50; n += 1) put.run(R.id, now - 7_200_000 + n, W.id, n <= 20 ? 4 : 0, `${n}`, '옛 메일');
      put.run(A.id, now - 61 * 86_400_000, W.id, 0, '오래된 것', '지워질 것');
    });
    const [w, r, x] = [await enter(W), await enter(R), await enter(X)];
    [a, b] = [await enter(A), await enter(B, { f: '1F' })];
    assert.equal(a.welcome.ml, 2); // 쓰지 못한 읽음은 잊었고, 60일 지난 것은 없다
    assert.deepEqual([(await box(a)).in.map((v) => v.k), ids((await box(b)).out)], [['제목', '줄'], [lines.id]]);
    assert.deepEqual([r.welcome.ml, (await box(r)).in.length, (await box(w)).out.length], [50, 50, 30]);
    await send(x, R.id, '새것'); // 받은 쪽의 가장 오래된 것이 밀려난다
    assert.deepEqual((await box(r)).in.map((v) => v.k), ['새것', ...Array.from({ length: 49 }, (_, n) => `${50 - n}`)]);
    await send(w, X.id, '또'); // 보낸 쪽에서만 밀려난다
    assert.deepEqual((await box(w)).out.map((v) => v.k), ['또', ...Array.from({ length: 29 }, (_, n) => `${50 - n}`)]);
    assert.ok((await box(r)).in.some((v) => v.k === '21'));
    for (const v of [w, r, x]) v.ws.close();
  });
  await check('메일: 답장이 없는 새 상대에게는 한 시간에 10명까지', async () => {
    const [S, T, U] = [await hire('메일도배'), await hire('새상대'), await hire('열째')];
    await again((db) => {
      const put = db.prepare('INSERT INTO mails (to_id, n, by_id, k, m) VALUES (?, ?, ?, ?, ?)');
      for (let n = 0; n < 10; n += 1) put.run(n ? `strange00${n}` : U.id, Date.now() - 60_000 + n, S.id, '저기요', '안녕');
    });
    const [s, t] = [await enter(S), await enter(T)];
    assert.match(await refused(s, T.id), /10명/);
    await send(s, U.id, '한 번 더'); // 이미 보낸 사원은 새 상대로 세지 않는다
    await send(t, S.id, '누구세요?');
    await sleep(10_000);
    await send(s, T.id, '반가워요'); // 답장을 준 사원에게는 된다
    for (const v of [s, t, a, b]) v.ws.close();
  });
}

// 벽 화면(TV): 채널, 전광판, 사진, 유튜브. 유튜브와 구글은 시험용 서버가 흉내 낸다
async function tvs() {
  const KEY = 'test-youtube-key';
  const asked = []; // 시험용 서버가 받은 주소
  const google = { status: 200 }; // 다음 검색의 대답
  const video = (v) => v.padEnd(11, '_');
  const fake = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    asked.push(url);
    const reply = (status, data, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(data)); };
    if (url.pathname === '/oembed') {
      const v = new URL(url.searchParams.get('url')).searchParams.get('v');
      const code = Number(/^s(\d{3})/.exec(v)?.[1]);
      if (code === 302) return reply(302, {}, { location: '/oembed-moved' });
      if (v === video('big')) return reply(200, { title: 'x'.repeat(120_000), author_name: 'x' });
      const say = () => reply(code || 200, { title: ` 제목\u202E ${v} ${'가'.repeat(120)}`, author_name: '채널'.repeat(40), html: '<iframe>' });
      return v === video('slow') ? setTimeout(say, 700) : say();
    }
    if (google.status !== 200) return reply(google.status, { error: { message: `key ${url.searchParams.get('key')} blocked`, errors: [{ reason: google.why }], details: [{ reason: url.searchParams.get('key') }] } });
    const items = [...Array(14)].map((_, n) => ({ id: { videoId: video(`v${n}`) }, snippet: { title: `R&amp;B &quot;노래&quot; &#39;${n}&#39; &#x1F600; &amp;lt; &bad;`, channelTitle: 'A &amp; B' } }));
    return reply(200, { items: [{ id: { channelId: 'x' } }, { id: { videoId: '<b>' } }, ...items] });
  });
  await new Promise((r) => { fake.listen(0, '127.0.0.1', r); });
  const vars = [`ADMIN_KEY:${ADMIN}`, `STAFF_CODE:${CODE}`, `TUBE_TEST:http://127.0.0.1:${fake.address().port}`];
  const again = async (edit, more = [`YOUTUBE_KEY:${KEY}`]) => {
    await stop();
    if (edit) { const db = openDb(); edit(db); db.close(); }
    await start([...vars, ...more]);
  };
  await again();

  const [A, B, C, D] = [await hire('화면1', { dept: 'records' }), await hire('화면2'), await hire('화면3'), await hire('화면4', trainee)];
  const at = (s, dx = 0) => ({ f: TVS[s].f, x: TVS[s].x + dx, y: TVS[s].y });
  const go = (c, s, dx) => c.send({ t: 'floor', ...at(s, dx) });
  let a = await enter(A, at('meetA'));
  let b = await enter(B, at('meetA', 100));
  let c = await enter(C, { f: '3F' });
  let d = await enter(D, at('lounge'));
  const shot = (who, s, img = JPG(), more = {}) => {
    const f = form({ s, w: 1200, h: 900, ...more });
    if (img) f.set('img', new Blob([img]), 'a.jpg');
    return api('/api/tv', { method: 'POST', token: who.token, body: f });
  };
  const see = (who, id) => api(`/api/tv/${id}`, { token: who?.token });
  const play = (who, s, url) => api('/api/tube', { method: 'POST', token: who.token, body: { s, url } });
  const find = (who, q) => api(`/api/tube/find?q=${encodeURIComponent(q)}`, { token: who?.token });
  const admin = (path, body) => api(`/api/admin/${path}`, { method: body ? 'POST' : 'GET', admin: ADMIN, body });
  const tell = (from, id, more) => api('/api/report', { method: 'POST', token: from.token, body: { id, ...more }, headers: { 'cf-connecting-ip': from.ip } });
  const reasons = async (id) => (await admin('list?filter=reported')).data.users.find((u) => u.id === id).reports.map((x) => x.reason);
  const on = (x, s, match = () => true) => x.wait('tv', (m) => m.s === s && match(m));
  const first = (s) => ({ s, on: 1, c: TVS[s].c, at: 0, by: null, name: '', p: null, m: '', mb: null, mn: '', l: [], y: null });
  const no = async (x) => { const e = await x.wait('error'); assert.deepEqual([e.code, Object.keys(e).length], ['tv', 3]); return e.message; };
  const held = () => sleep(3100); // 남이 바꾼 화면을 바꿀 수 있게 될 때까지

  await check('벽 화면: welcome 에 모두 오고, 앞에서 채널을 바꾸면 모두에게 간다', async () => {
    assert.deepEqual(a.welcome.tv, Object.keys(TVS).map(first));
    assert.equal((await api('/api/config')).data.tube, true);
    a.send({ t: 'tv', s: 'meetA', c: 'fish', p: 'x'.repeat(16) });
    const m = await on(a, 'meetA');
    assert.deepEqual(m, { t: 'tv', ...first('meetA'), c: 'fish', at: m.at, by: A.id, name: '화면1' });
    assert.ok(Math.abs(Date.now() - m.at) < 5000);
    for (const x of [b, c, d]) assert.deepEqual(await on(x, 'meetA'), m);
    d.send({ t: 'tv', s: 'lounge', c: 'saver' }); // 예비사원도 채널은 바꾼다
    assert.equal((await on(a, 'lounge')).name, '화면4');
    const late = await enter(await hire('늦은이'));
    assert.deepEqual({ t: 'tv', ...late.welcome.tv.find((x) => x.s === 'meetA') }, m);
    late.ws.close();
    await hush(a, b, c, d);
  });
  await check('벽 화면: 멀거나 다른 층이면 까닭을 알리고, 틀린 값은 무시한다', async () => {
    go(b, 'meetA', TV.reach + 1);
    b.send({ t: 'tv', s: 'meetA', c: 'news' });
    assert.match(await no(b), /가까이/);
    c.send({ t: 'tv', s: 'meetA', c: 'news' });
    assert.match(await no(c), /가까이/);
    go(b, 'meetA', TV.reach);
    for (const m of [{ s: 'nope', c: 'news' }, { s: 'meetA', c: 'nope' }, { s: 'meetA', c: null }, { s: 'meetA', c: ['news'] }, { s: 'meetA', on: 2 }, { s: 'meetA' }, { s: 'meetA', c: 'tube' }]) a.send({ t: 'tv', ...m });
    await a.none('tv');
    await a.none('error', 0);
    await b.none('error', 0);
    await hush(a, b, c, d);
  });
  await check('벽 화면: 끄고 켜도 채널과 때는 그대로고, 남이 바꾼 지 3초가 안 됐으면 지금 상태만 돌려받는다', async () => {
    await sleep(5000); // 앞에서 보낸 것까지 5초에 8번을 넘기지 않게
    b.send({ t: 'tv', s: 'meetA', on: 0 });
    const off = await on(a, 'meetA');
    assert.deepEqual([off.on, off.c, off.by], [0, 'fish', A.id]);
    await on(b, 'meetA');
    a.send({ t: 'tv', s: 'meetA', on: 1 });
    assert.deepEqual(await on(a, 'meetA'), off);
    await b.none('tv');
    b.send({ t: 'tv', s: 'meetA', on: 1 });
    assert.deepEqual(await on(b, 'meetA'), { ...off, on: 1 });
    b.send({ t: 'tv', s: 'meetA', on: 0 });
    b.send({ t: 'tv', s: 'meetA', c: 'fire' }); // 채널을 바꾸면 켜진다
    const lit = await on(a, 'meetA', (m) => m.c === 'fire');
    assert.deepEqual([lit.on, lit.by, lit.at > off.at], [1, B.id, true]);
    await hush(a, b, c, d);
  });

  const X = await hire('바쁜이');
  await check('벽 화면: 1분에 30번까지만 바꾼다', async () => {
    let x = await enter(X, at('meetB'));
    for (let n = 0; n < 5; n += 1) { // 5초에 8번을 넘기지 않게 다시 들어온다
      for (let k = 0; k < 8 && n * 8 + k < 31; k += 1) x.send({ t: 'tv', s: 'meetB', c: k % 2 ? 'rain' : 'city' });
      await sleep(150);
      if (n < 3) x = await enter(X, at('meetB'));
    }
    assert.match(await no(x), /조금 뒤에/);
    assert.equal(a.inbox.filter((m) => m.t === 'tv' && m.s === 'meetB').length, 30);
    x.ws.close();
    await hush(a, b, c, d);
  });
  await check('전광판: 정식 사원이 쓰고, 다듬고, 10초에 한 번, 안 주면 있던 글 그대로, 빈 글이면 내린다', async () => {
    d.send({ t: 'tv', s: 'lounge', c: 'led', m: '안녕' });
    assert.match(await no(d), /정식 사원/);
    await held();
    a.send({ t: 'tv', s: 'meetA', c: 'led', m: ` 오늘은\n${'가'.repeat(40)}` });
    const one = await on(d, 'meetA');
    assert.deepEqual([one.c, one.m, one.mb, one.mn], ['led', `오늘은${'가'.repeat(TV.led - 3)}`, A.id, '화면1']);
    a.send({ t: 'tv', s: 'meetA', c: 'news' });
    assert.equal((await on(d, 'meetA')).m, one.m);
    a.send({ t: 'tv', s: 'meetA', c: 'led', m: '또' });
    assert.match(await no(a), /10초/);
    await d.none('tv', 100);
    a.send({ t: 'tv', s: 'meetA', c: 'led' });
    assert.deepEqual(await on(d, 'meetA').then((m) => [m.c, m.m]), ['led', one.m]);
    await held();
    b.send({ t: 'tv', s: 'meetA', c: 'led', m: ' ' });
    assert.deepEqual(await on(d, 'meetA').then((m) => [m.c, m.m, m.mb, m.mn]), ['led', '', null, '']);
    await hush(a, b, c, d);
  });

  const E = await hire('화면5');
  let e = await enter(E, at('meetB'));
  let one;
  await check('TV 사진: 화면 앞에서 올리면 바로 나오고 누구나 받아 본다', async () => {
    const r = await shot(A, 'meetA');
    assert.equal(r.status, 200, JSON.stringify(r.data));
    one = r.data.p;
    assert.match(one, /^[a-z0-9]{16}$/);
    assert.deepEqual(r.data, { p: one });
    const m = await on(d, 'meetA');
    assert.deepEqual([m.c, m.p, m.by, m.on, m.l], ['photos', one, A.id, 1, [[one, A.id, '화면1', 'records', 1200, 900, m.at]]]);
    const got = await see(D, one);
    assert.deepEqual([got.status, got.headers.get('content-type'), got.headers.get('cache-control'), got.data.length], [200, 'image/jpeg', 'private, max-age=600', 900]);
    assert.equal((await see(null, one)).status, 401);
    assert.deepEqual([(await see(D, 'a'.repeat(16))).status, (await see(D, 'a'.repeat(16))).data.error], [404, 'pic_old']);
    assert.equal((await see(D, 'short')).data.error, 'not_found');
  });
  await check('TV 사진: 형식과 크기, 못 올리는 사원, 먼 곳, 나간 사원', async () => {
    assert.equal((await shot(A, 'meetA', PNG)).data.error, 'image');
    assert.equal((await shot(A, 'meetA', null)).data.error, 'image');
    assert.equal((await shot(A, 'meetA', JPG(), { h: '0' })).data.error, 'image');
    assert.equal((await shot(A, 'meetA', JPG(LIMITS.picBytes + 1))).data.error, 'too_large');
    assert.equal((await shot(A, 'nope')).data.error, 'bad_request');
    assert.equal((await shot({ token: '0'.repeat(64) }, 'meetA')).status, 401);
    const refused = async (who, s, why) => { const r = await shot(who, s); assert.deepEqual([r.status, r.data.error], [409, 'tv']); assert.match(r.data.message, why); };
    await refused(D, 'lounge', /정식 사원/);
    await refused(C, 'meetA', /가까이/);
    await refused(A, 'hall2', /가까이/);
    await refused(X, 'meetB', /가까이/); // 접속해 있지 않다
    await b.wait('tv'); // 위에서 올린 한 장뿐
    await b.none('tv', 100);
  });
  const ids = (m) => m.l.map(([id]) => id);
  await check(`TV 사진: 한 사원은 한 화면에 ${TV.mine}장, 한 화면은 ${TV.keep}장까지. 1분에 ${TV.perMin}장`, async () => {
    const mine = [one];
    for (let n = 0; n < 3; n += 1) mine.push((await shot(A, 'meetA')).data.p);
    assert.equal(mine.length, TV.perMin);
    assert.deepEqual(await on(d, 'meetA', (m) => m.p === mine[3]).then(ids), mine.slice(-TV.mine));
    assert.equal((await see(D, one)).data.error, 'pic_old');
    assert.match((await shot(A, 'meetA')).data.message, /1분에/);
    const team = [];
    for (let k = 0; k < 4; k += 1) {
      const who = await hire(`사진사${k}`);
      const x = await enter(who, at('meetA'));
      for (let n = 0; n < TV.mine; n += 1) team.push([who.id, (await shot(who, 'meetA')).data.p]);
      x.ws.close();
    }
    const full = await on(d, 'meetA', (m) => m.p === team.at(-1)[1]);
    assert.deepEqual(ids(full), team.map(([, id]) => id)); // 가장 오래된 A 의 세 장이 밀려났다
    assert.equal(full.l.length, TV.keep);
    assert.equal((await see(D, mine[3])).data.error, 'pic_old');
    await hush(a, b, c, d);
  });
  let kept;
  await check('TV 사진: 먼저 볼 사진을 고르고, 내 사진만 내린다', async () => {
    kept = [(await shot(E, 'meetB')).data.p, (await shot(E, 'meetB')).data.p];
    await hush(d);
    e.send({ t: 'tv', s: 'meetB', c: 'photos', p: kept[0] });
    assert.equal((await on(d, 'meetB')).p, kept[0]);
    a.send({ t: 'tvx', p: kept[0] });
    e.send({ t: 'tvx', p: 3 });
    await d.none('tv');
    go(e, 'meet3', TV.reach + 100); // 멀리서도 내릴 수 있다
    e.send({ t: 'tvx', p: kept.shift() });
    assert.deepEqual(await on(d, 'meetB').then((m) => [m.c, m.p, ids(m)]), ['photos', null, kept]);
    go(e, 'meetB');
    e.send({ t: 'tv', s: 'meetB', c: 'photos', p: 'x'.repeat(16) }); // 없는 사진
    assert.equal((await on(d, 'meetB')).p, null);
    await hush(a, b, c, d, e);
  });

  await check('유튜브: 주소를 붙이면 제목을 받아 모두에게 틀어 준다', async () => {
    const v = video('dQw4');
    assert.deepEqual(await play(E, 'meetB', `https://youtu.be/${v}?t=3`).then((r) => [r.status, r.data]), [200, { ok: true }]);
    assert.equal(asked.at(-1).href, `http://x/oembed?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D${v}`);
    const m = await on(d, 'meetB');
    const k = ` 제목 ${v} ${'가'.repeat(120)}`.trim().slice(0, 100);
    assert.deepEqual([m.c, m.on, m.by, m.y], ['tube', 1, E.id, { v, k, a: '채널'.repeat(30), by: E.id, at: m.y.at, n: 0, name: '화면5' }]);
    // 길이는 같은 층에서 먼저 온 것 하나만
    c.send({ t: 'tvlen', s: 'meetB', v, n: 99 });
    for (const [x, n] of [[video('other'), 5], [v, 0]]) a.send({ t: 'tvlen', s: 'meetB', v: x, n });
    a.send({ t: 'tvlen', s: 'meetB', v, n: 212 });
    b.send({ t: 'tvlen', s: 'meetB', v, n: 43_201 });
    assert.equal((await on(d, 'meetB')).y.n, 212);
    b.send({ t: 'tvlen', s: 'meetB', v, n: 7 });
    await d.none('tv');
    // 다른 채널로 돌려도 영상은 남아 있다
    e.send({ t: 'tv', s: 'meetB', c: 'bars' });
    assert.equal((await on(d, 'meetB')).y.v, v);
    e.send({ t: 'tv', s: 'meetB', c: 'tube' });
    assert.deepEqual(await on(d, 'meetB').then((x) => [x.c, x.y.n]), ['tube', 212]);
    await hush(a, b, c, d, e);
  });
  await check('유튜브: 못 트는 까닭을 알려 주고, 실패는 20초를 쓰지 않는다', async () => {
    const why = async (who, s, url) => { const r = await play(who, s, url); assert.deepEqual([r.status, r.data.error], [409, 'tv'], JSON.stringify(r.data)); return r.data.message; };
    const before = asked.length;
    for (const url of ['https://example.com/watch?v=dQw4w9WgXcQ', '', null, 7]) assert.match(await why(B, 'meetA', url), /주소를 붙여/);
    assert.match(await why(D, 'lounge', video('ok')), /정식 사원/);
    assert.match(await why(C, 'meetB', video('ok')), /가까이/);
    assert.match(await why(E, 'meetB', video('ok')), /20초/);
    assert.equal((await play(B, 'nope', video('ok'))).data.error, 'bad_request');
    assert.equal(asked.length, before); // 여기까지는 유튜브에 묻지 않는다
    for (const [v, text] of [['s401', /못 보게/], ['s403', /못 보게/], ['s400', /찾을 수 없는/], ['s404', /찾을 수 없는/], ['s500', /대답하지 않아요/], ['s302', /대답하지 않아요/], ['big', /대답하지 않아요/]]) assert.match(await why(B, 'meetA', video(v)), text);
    assert.ok(!asked.some((u) => u.pathname === '/oembed-moved'));
    const slow = play(B, 'meetA', video('slow')); // 묻는 사이에 걸어 나갔다
    await sleep(250);
    go(b, 'meetA', 2000);
    assert.match((await slow).data.message, /가까이/);
    go(b, 'meetA', 100);
    await d.none('tv', 100);
    assert.equal((await play(B, 'meetA', video('ok'))).status, 200);
    await on(d, 'meetA');
    for (let n = 0; n < 2; n += 1) await play(A, 'meetA', video('s404'));
    const tries = [];
    for (let n = 0; n < 9; n += 1) tries.push((await play(A, 'meetA', video('s404'))).data.message);
    assert.deepEqual([/찾을 수/.test(tries[7]), /조금 뒤에/.test(tries[8])], [true, true]);
    await hush(a, b, c, d, e);
  });
  await check('유튜브 검색: 다듬어 열두 개를 주고, 같은 말은 다시 묻지 않고, 열쇠는 나오지 않는다', async () => {
    const before = asked.length;
    const r = await find(A, '  R&B   노래 ');
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.list.length, 12);
    assert.deepEqual(r.data.list[1], { v: video('v1'), k: 'R&B "노래" \'1\' 😀 &lt; &bad;', a: 'A & B' });
    const { pathname, searchParams } = asked.at(-1);
    assert.equal(pathname, '/youtube/v3/search');
    assert.deepEqual(Object.fromEntries(searchParams), {
      part: 'snippet', type: 'video', videoEmbeddable: 'true', videoSyndicated: 'true', safeSearch: 'strict', maxResults: '12', regionCode: 'KR', relevanceLanguage: 'ko', q: 'r&b 노래', key: KEY,
    });
    assert.deepEqual((await find(B, 'r&b 노래')).data, r.data);
    assert.equal(asked.length, before + 1);
    assert.equal((await find(null, '노래')).status, 401);
    for (const [who, q, text] of [[D, '노래', /정식 사원/], [A, ' 가 ', /두 글자/], [A, '', /두 글자/]]) assert.match((await find(who, q)).data.message, text);
    google.status = 500;
    assert.deepEqual(await find(A, '고장').then((x) => [x.status, x.data.error]), [409, 'tv']);
    Object.assign(google, { status: 403, why: 'accessNotConfigured' });
    assert.match((await find(B, '열쇠')).data.message, /검색 키를 받아 주지 않아요/);
    google.why = 'quotaExceeded';
    const over = await find(A, '한도');
    assert.deepEqual([over.status, over.data.error], [429, 'tv']);
    assert.match(over.data.message, /오늘 검색은 다 썼어요/);
    google.status = 200;
    for (let n = 3; n < TUBE.finds; n += 1) assert.equal((await find(A, `노래 ${n}`)).status, 200);
    assert.equal((await find(A, '하나 더')).status, 429);
    assert.equal((await find(A, '노래 3')).status, 200); // 찾아 둔 것은 횟수에 들지 않는다
    assert.equal((await find(B, '하나 더')).status, 200);
    assert.ok(!JSON.stringify([r.data, over.data, a.frames, dev.log]).includes(KEY));
  });

  await check('벽 화면: 신고 사유에 무엇인지 붙고, 신고된 사진이 관리자에게 표시된다', async () => {
    await sleep(3000);
    e.send({ t: 'tv', s: 'meetB', c: 'led', m: '점심은 김밥' });
    await on(d, 'meetB', (m) => m.c === 'led');
    await tell(C, E.id, { reason: '채팅' });
    await tell(C, E.id, { reason: '이상한 사진', tv: kept[0] });
    await tell(C, E.id, { reason: '남의 것', tvs: 'meetA', tvk: 'tube' }); // B 가 튼 것이라 붙지 않는다
    await tell(A, E.id, { reason: '광고', tvs: 'meetB', tvk: 'led' });
    await tell(A, E.id, { reason: '', tvs: 'meetB', tvk: 'tube' });
    const list = await reasons(E.id);
    assert.equal(list[0], '채팅 / [TV 사진] 이상한 사진');
    assert.ok(list[1].startsWith(`[TV 전광판 "점심은 김밥"] 광고 / [TV 유튜브 "제목 ${video('dQw4')} 가`), list[1]);
    const { list: pics, says } = (await admin('tv')).data;
    const p = pics.find((x) => x.id === kept[0]);
    assert.deepEqual(p, { id: kept[0], by: E.id, name: '화면5', s: 'meetB', at: p.at, reason: '이상한 사진', hidden: false });
    assert.deepEqual(pics.map((x) => x.at), pics.map((x) => x.at).sort((x, y) => y - x));
    assert.equal(pics.filter((x) => x.reason).length, 1);
    assert.deepEqual(says.map((x) => [x.s, x.k, x.by, x.name, x.hidden]), [['meetA', 'tube', B.id, '화면2', false], ['meetB', 'led', E.id, '화면5', false], ['meetB', 'tube', E.id, '화면5', false]]);
    assert.ok(says[1].m === '점심은 김밥' && Math.abs(Date.now() - says[1].at) < 5000);
    assert.equal((await api('/api/admin/tv')).status, 401);
    const img = await admin(`tv/${kept[0]}`);
    assert.deepEqual([img.data.length, img.headers.get('cache-control')], [900, 'no-store']);
    await hush(a, b, c, d, e);
  });
  await check('벽 화면: 세 명이 신고하면 모두 안 보이고, 되돌리면 다시 보인다', async () => {
    await tell(B, E.id, { reason: '도배' });
    const gone = await on(d, 'meetB');
    assert.deepEqual([gone.c, gone.m, gone.mb, gone.mn, gone.l, gone.p, gone.y], ['led', '', null, '', [], null, null]);
    assert.deepEqual([(await see(D, kept[0])).data.error, (await see(D, kept[0])).status, (await see(E, kept[0])).status], ['pic_off', 403, 200]);
    assert.match((await shot(E, 'meetB')).data.message, /지금은/);
    assert.match((await play(E, 'meetB', video('ok'))).data.message, /지금은|20초/);
    e.send({ t: 'tv', s: 'meetB', c: 'led', m: '나 여기 있어요' });
    assert.match(await no(e), /지금은/);
    e.send({ t: 'tv', s: 'meetB', c: 'tube' }); // 안 보이는 영상
    await d.none('tv', 200);
    assert.deepEqual((await admin('tv')).data.says.map((x) => x.hidden), [false, true, true]);
    await adminAct(E.id, 'hide'); // 이미 안 보이는 것은 또 알리지 않는다
    await d.none('tv', 100);
    await adminAct(E.id, 'restore');
    const back = await on(d, 'meetB');
    assert.deepEqual([back.m, ids(back), back.y.v], ['점심은 김밥', kept, video('dQw4')]);
    assert.equal((await see(D, kept[0])).status, 200);
  });
  await check('벽 화면: 내 글과 영상을 내리면 알아서 돌리기로 돌아간다', async () => {
    a.send({ t: 'tvx', s: 'meetB', k: 'led' }); // 남의 것
    e.send({ t: 'tvx', s: 'meetB', k: 'photos' });
    await d.none('tv', 200);
    e.send({ t: 'tvx', s: 'meetB', k: 'tube' }); // 지금은 전광판이라 채널은 그대로
    assert.deepEqual(await on(d, 'meetB').then((m) => [m.c, m.m, m.y]), ['led', '점심은 김밥', null]);
    e.send({ t: 'tvx', s: 'meetB', k: 'led' });
    assert.deepEqual(await on(d, 'meetB').then((m) => [m.c, m.m, m.by]), ['auto', '', E.id]);
  });
  await check('벽 화면: 관리자가 사진과 영상을 지우고, 차단하면 안 보이고, 퇴사하면 지워진다', async () => {
    for (const body of [{}, { id: 'x' }, { s: 'meetB' }, { s: 'nope', k: 'led' }, { s: 'meetB', k: 'photos' }]) assert.equal((await admin('delete-tv', body)).status, 400);
    assert.equal((await admin('delete-tv', { id: kept[0] })).status, 200);
    assert.deepEqual(await on(d, 'meetB').then(ids), []);
    assert.equal((await admin('delete-tv', { s: 'meetA', k: 'tube' })).status, 200);
    assert.deepEqual(await on(d, 'meetA').then((m) => [m.c, m.by, m.name, m.y]), ['auto', null, '', null]);
    const P = await hire('나갈이');
    let p = await enter(P, at('hall2'));
    const pic = (await shot(P, 'hall2')).data.p;
    p.send({ t: 'tv', s: 'hall2', c: 'led', m: '곧 나가요' });
    await p.wait('tv', (m) => m.c === 'led');
    await hush(d);
    await adminAct(P.id, 'ban');
    assert.deepEqual(await on(d, 'hall2').then((m) => [m.c, m.m, m.l]), ['led', '', []]);
    await adminAct(P.id, 'restore');
    assert.deepEqual(await on(d, 'hall2').then((m) => [m.m, ids(m)]), ['곧 나가요', [pic]]);
    p = await enter(P, at('hall2'));
    await api('/api/me', { method: 'DELETE', token: P.token });
    assert.deepEqual(await on(d, 'hall2').then((m) => [m.c, m.by, m.name, m.m, m.l]), ['auto', null, '', '', []]);
    assert.equal((await see(D, pic)).data.error, 'pic_old');
    assert.equal((await admin(`tv/${pic}`)).status, 404);
    await hush(a, b, c, d, e);
  });

  await check('벽 화면: 다시 켜도 남고, 사흘 지난 사진은 들어올 때 지워진다. 검색 횟수와 찾아 둔 것도 남는다', async () => {
    await sleep(3000);
    kept = [(await shot(E, 'meetB')).data.p, (await shot(E, 'meetB')).data.p];
    assert.match(kept.join(), /^[a-z0-9]{16},[a-z0-9]{16}$/);
    c.send({ t: 'floor', ...at('meet3') });
    c.send({ t: 'tv', s: 'meet3', c: 'led', m: '남을 글' });
    const led = await on(d, 'meet3', (m) => m.c === 'led');
    c.send({ t: 'tv', s: 'meet3', on: 0 });
    const last = await on(d, 'meet3', (m) => m.on === 0);
    assert.deepEqual(last, { ...led, on: 0 });
    await sleep(5500); // 5초마다 모아서 저장한다
    await again((db) => {
      assert.equal(JSON.parse(db.prepare("SELECT v FROM tvs WHERE s = 'meet3'").get().v).m, '남을 글');
      db.prepare('UPDATE tvpics SET at = at - ? WHERE id = ?').run(TV.days * 86_400_000, kept[0]);
      const spent = JSON.parse(db.prepare("SELECT v FROM meta WHERE k = 'tubes'").get().v);
      assert.equal(spent.n, TUBE.finds + 2);
      db.prepare("UPDATE meta SET v = ? WHERE k = 'tubes'").run(JSON.stringify({ ...spent, n: TUBE.all - 1 }));
    });
    d = await enter(D, at('lounge'));
    const state = Object.fromEntries(d.welcome.tv.map((m) => [m.s, m]));
    delete last.t;
    assert.deepEqual(state.meet3, last);
    assert.deepEqual([state.meetB.c, state.meetB.p, ids(state.meetB)], ['photos', kept[1], [kept[1]]]);
    assert.deepEqual([(await see(D, kept[0])).data.error, (await see(D, kept[1])).status], ['pic_old', 200]);
    assert.equal((await find(A, '노래 3')).status, 200);
    assert.equal((await find(A, '마지막 하나')).status, 200);
    assert.equal((await find(B, '사옥이 다 썼다')).status, 429); // 다른 사원도
    assert.equal((await find(B, '마지막 하나')).status, 200);
    await adminAct(E.id, 'hide'); // 다시 켜고 처음 읽는 것이 가리기여도 알린다
    assert.deepEqual(await on(d, 'meetB').then((m) => m.l), []);
  });
  await check('벽 화면: 쓰기 한도를 넘은 날에는 메모리에서만 바뀌고, 열쇠가 없으면 검색이 없다', async () => {
    await sleep(5500);
    await again((db) => db.prepare("INSERT OR REPLACE INTO meta (k, v) VALUES ('spent', ?)").run(JSON.stringify({ day: Math.floor(Date.now() / 86_400_000), w: 50_000, r: 0 })), []);
    assert.equal((await api('/api/config')).data.tube, false);
    assert.deepEqual(await find(A, '노래 3').then((r) => [r.status, r.data.error]), [404, 'not_found']);
    a = await enter(A, at('meetA'));
    assert.deepEqual(a.welcome.tv.find((m) => m.s === 'meetB').l, []); // 가려진 채로 남아 있다
    assert.deepEqual(await shot(A, 'meetA').then((r) => [r.status, r.data.error]), [429, 'budget']);
    a.send({ t: 'tv', s: 'meetA', c: 'led', m: '못 쓰는 날' });
    assert.match(await no(a), /저장할 수 없어요/);
    a.send({ t: 'tv', s: 'meetA', c: 'pong' });
    assert.equal((await on(a, 'meetA')).c, 'pong');
    await sleep(5500);
    await again((db) => db.exec("DELETE FROM meta WHERE k = 'spent'"));
    a = await enter(A, at('meetA'));
    assert.equal(a.welcome.tv.find((m) => m.s === 'meetA').c, 'auto');
  });
  for (const x of [a, b, c, d, e]) x.ws.close();
  fake.close();
  assert.ok(!dev.log.includes(KEY));
}

async function reopened() {
  const P = await hire('다시1');
  await putSprite(P.token, 'thing1');
  let p = await enter(P, { f: 'RF' });
  const ids = [];
  for (const i of ['thing1', 'water']) {
    p.send({ t: 'hold', i });
    p.send({ t: 'use' });
    p.send({ t: 'drop', x: 1000, y: 1000, z: 5, h: 0 });
    ids.push((await p.wait('put')).d);
  }
  // 주머니는 30초마다, 또는 바닥에 내려놓거나 집을 때 저장된다
  const B = await hire('다시2');
  const b = await enter(B, { f: 'RF', g: 1 });
  for (const i of ['latte', 'doc', 'pen']) b.send({ t: 'hold', i });
  b.send({ t: 'take', n: 0 });
  b.send({ t: 'use' });
  b.send({ t: 'take', n: 2 });
  b.send({ t: 'drop', x: 1000, y: 1000, z: 5, h: 0 });
  const penId = (await b.wait('put', (m) => m.d.i === 'pen')).d.id;
  // 문자도 5초마다 모아서 저장한다. 하나는 60일 지난 것으로 고친다
  const [T, U, V] = [await hire('문자다시1'), await hire('문자다시2'), await hire('문자다시3')];
  const t = await enter(T);
  for (const to of [U.id, V.id]) for (const m of ['남아요', '줄\n바꿈']) t.send({ t: 'dm', to, m });
  for (let n = 0; n < 4; n += 1) await t.wait('dm');
  const shots = []; // 뒤의 것은 30일 지난 것으로 고친다
  for (let n = 0; n < 2; n += 1) shots.push((await sendPic(T.token, { to: U.id })).data.x);
  const spot = { f: '2F', x: BOARDS.creative.x + 80, y: BOARDS.creative.y, z: 0, h: 0 };
  p.send({ t: 'floor', ...spot });
  p.send({ t: 'wbat', b: 'creative' });
  for (let n = 0; n < 3; n += 1) p.send({ t: 'wbs', n, b: 'creative', c: 0, w: 1, p: [n * 10, 0, 5, 5] });
  p.send({ t: 'post', k: '남을 글', m: '첫 줄\n둘째 줄', q: 1 });
  const { p: kept } = await p.wait('post');
  await sleep(5500); // 획은 5초마다 모아서 저장한다
  await stop();
  let db = openDb();
  const rows = db.prepare('SELECT b, v FROM boards').all().map((x) => [x.b, JSON.parse(x.v).l.length]);
  const textRows = db.prepare('SELECT a, b FROM texts WHERE a = ? OR b = ?').all(T.id, T.id).map((x) => Object.values(x));
  db.prepare('UPDATE texts SET at = at - 61 * 86400000 WHERE a = ? OR b = ?').run(V.id, V.id);
  db.exec("DELETE FROM meta WHERE k = 'texts'"); // 하루에 한 번 치우는 표시
  db.prepare('UPDATE pics SET at = at - 31 * 86400000 WHERE id = ?').run(shots[1][0]);
  db.exec('CREATE TABLE board (id INTEGER PRIMARY KEY, n INTEGER NOT NULL, p TEXT NOT NULL)'); // 판이 하나이던 때의 표
  db.prepare('INSERT INTO board (n, p) VALUES (3, ?)').run(JSON.stringify([
    { c: '#1f5fbf', w: 10, p: [0, 0, 500, 300] }, { c: '#1f5fbf', w: 10, p: [500, 300, 1000, 0] }, { c: '#ffffff', w: 22, p: [500, 300] }, null, { c: 3 },
  ]));
  db.exec("INSERT INTO board (n, p) VALUES (1, '깨진 행')");
  db.exec('CREATE TABLE strokes (slot INTEGER PRIMARY KEY, seq INTEGER NOT NULL, c TEXT NOT NULL, w INTEGER NOT NULL, p TEXT NOT NULL)');
  db.exec("INSERT INTO strokes VALUES (2, 1, '#111111', 2, '[8,8]'), (1, 2, '#222222', 3, '[9,9]')");
  db.exec('CREATE TABLE ducks (slot INTEGER PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL)'); // 없앤 기능의 표
  db.prepare('UPDATE drops SET at = at - ? WHERE id = ?').run(DROPS.ttl, ids[1].id);
  // 게시판을 꽉 채운다: 다시1 30개(위의 글 다음에 29개), 다시2 170개
  const fill = db.prepare("INSERT INTO posts (user_id, k, m, at) VALUES (?, ?, '채움', ?)");
  for (let n = 1; n < POSTS.mine; n += 1) fill.run(P.id, `다시1-${n}`, n);
  for (let n = 0; n < POSTS.keep - POSTS.mine; n += 1) fill.run(B.id, `다시2-${n}`, n);
  for (const sql of ['ALTER TABLE users DROP COLUMN no', 'ALTER TABLE users DROP COLUMN things', 'ALTER TABLE reports DROP COLUMN ip']) db.exec(sql);
  db.close();
  await start([`ADMIN_KEY:${ADMIN}`]);

  await check('다시 켜도 물건은 남고 30분 지난 것은 사라진다', async () => {
    p = await enter(P, { f: 'RF' });
    assert.deepEqual(p.welcome.drops.filter((d) => d.f === 'RF' && d.id !== penId), [ids[0]]);
    assert.deepEqual((await enter(B, { f: 'RF', g: 1 })).welcome.bag, { l: [['latte', 3], ['doc', 0], null, null], n: -1 });
    assert.deepEqual([p.welcome.me.no, p.welcome.me.things], ['', {}]);
    p.send({ t: 'pick', d: ids[1].id });
    await p.none('hold');
    p.send({ t: 'pick', d: ids[0].id });
    assert.deepEqual((await p.wait('hold')).i, { o: P.id, s: 'thing1', v: 1, n: '물건', k: 'thing' });
  });
  await check('게시판: 다시 켜도 남고, 20개씩 나눠 주고, 한 사람 30개와 모두 200개를 넘으면 오래된 것부터 지운다', async () => {
    const R = await hire('다시3');
    const x = await enter(R, { f: '1F' });
    const page = async (c, b) => { c.send({ t: 'posts', b }); return c.wait('posts'); };
    const { data: { list } } = await api('/api/admin/posts', { admin: ADMIN });
    assert.equal(list.length, POSTS.keep);
    assert.deepEqual(list.at(-1), { ...kept, hidden: false });
    assert.equal(x.welcome.post, list[0].id);
    const ids = (l) => l.map((v) => v.id);
    const one = await page(x);
    const two = await page(x, one.list.at(-1).id);
    assert.deepEqual([one.more, two.more, two.b], [1, 1, one.list.at(-1).id]);
    assert.deepEqual([...ids(one.list), ...ids(two.list)], ids(list.slice(0, POSTS.page * 2)));
    for (const [from, more] of [[list.at(-22).id, 1], [list.at(-21).id, 0], [kept.id, 0]]) {
      const last = await page(x, from);
      assert.deepEqual([last.more, ids(last.list)], [more, ids(list.filter((v) => v.id < from).slice(0, POSTS.page))]);
    }
    await sleep(100);
    p.send({ t: 'post', k: '서른한 번째', m: '내 것만 하나 밀린다', q: 1 });
    assert.deepEqual(await x.wait('unpost'), { t: 'unpost', ids: [kept.id] });
    x.send({ t: 'post', k: '남의 글', m: '이제 이백한 개째', q: 1 });
    assert.deepEqual(await p.wait('unpost', (m) => m.ids[0] !== kept.id), { t: 'unpost', ids: [list.at(-2).id] });
    const left = (await api('/api/admin/posts', { admin: ADMIN })).data.list;
    assert.deepEqual([left.length, ...left.slice(0, 2).map((v) => v.k)], [POSTS.keep, '남의 글', '서른한 번째']);
    x.ws.close();
    await adminAct(B.id, 'delete');
    const gone = await p.wait('unpost', (m) => m.ids.length > 1);
    assert.equal(gone.ids.length, POSTS.keep - POSTS.mine);
  });
  await check('다시 켜도 문자와 사진은 남고 60일 지난 대화와 30일 지난 사진은 지워진다', async () => {
    assert.deepEqual(textRows.sort(), [U.id, V.id].map((id) => [T.id, id].sort()).sort());
    const u = await enter(U);
    assert.equal(u.welcome.dm, 4);
    u.send({ t: 'dmo', id: T.id });
    assert.deepEqual((await u.wait('dmo')).l.map(([me, m, , x]) => [me, m, x]), [[0, '남아요', undefined], [0, '줄\n바꿈', undefined], [0, '', shots[0]], [0, '', shots[1]]]);
    const see = async ([id]) => (await api(`/api/pic/${id}`, { token: U.token })).data;
    assert.deepEqual([(await see(shots[0])).length, (await see(shots[1])).error], [900, 'pic_old']); // 사진은 30일
    assert.equal((await enter(V)).welcome.dm, undefined);
  });
  await check('화이트보드는 판마다 한 행이고, 옛 그림 두 가지도 옮겨 온다', async () => {
    assert.deepEqual(rows, [['creative', 3]]);
    p.send({ t: 'floor', ...spot });
    p.send({ t: 'wb' });
    const m = await p.wait('wb', (x) => x.b === 'creative');
    const { W } = BOARDS.creative;
    assert.deepEqual(m.who, [[P.id, '다시1'], ['', '']]);
    assert.deepEqual(m.l.map(([, who, c, w, , ...pts]) => [who, c, w, ...pts]), [
      ...[0, 10, 20].map((x) => [0, 0, 1, x, 0, 5, 5]),
      [1, 2, 1, 0, 0, W / 2, 600, W / 2, -600], // 토막 난 선은 이어 붙인다
      [1, 5, 2, W / 2, 600], // 흰색은 지우개
      [1, 0, 0, Math.round(W * 0.008), 16], [1, 0, 0, Math.round(W * 0.009), 18],
    ]);
    assert.equal(new Set(m.l.map(([n]) => n)).size, 7);
    p.send({ t: 'board' }); // 배포할 때 열려 있던 예전 화면
    const { list } = await p.wait('board');
    assert.deepEqual([list.length, list[4]], [7, { c: '#ffffff', w: 22, p: [500, 300] }]);
    await stop();
    db = openDb();
    const left = db.prepare("SELECT name FROM sqlite_master WHERE name IN ('board', 'strokes')").all();
    db.close();
    await start([`ADMIN_KEY:${ADMIN}`]);
    assert.deepEqual(left, []);
    p = await enter(P, spot);
    p.send({ t: 'wb' });
    assert.equal((await p.wait('wb', (x) => x.b === 'creative')).l.length, 7);
  });
  await check('입사 코드가 없으면 예비사원 신고도 IP마다 1건으로 센다', async () => {
    assert.equal((await api('/api/config')).data.needCode, false);
    const ip = newIp();
    for (let n = 0; n < 4; n += 1) await report(await hire(`한집${n}`, trainee, ip), P.id);
    await report(await hire('남1', trainee), P.id);
    assert.equal((await api(`/api/sprite/${P.id}/thing1?v=1`)).status, 200);
    await report(await hire('남2', trainee), P.id);
    assert.equal((await api(`/api/sprite/${P.id}/thing1?v=1`)).status, 404);
    p.send({ t: 'wb' });
    assert.equal((await p.wait('wb', (x) => x.b === 'creative')).l.length, 4); // 가려진 사원의 선은 빠졌다
  });

  // 하루 쓰기 한도. 저장된 횟수를 고쳐서 한도에 다다른 것처럼 만든다.
  const Q = await hire('한도');
  const spend = async (w, edit = () => {}) => {
    await sleep(5500);
    await stop();
    db = openDb();
    assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'ducks'").get(), undefined);
    edit();
    db.prepare("INSERT OR REPLACE INTO meta (k, v) VALUES ('spent', ?)").run(JSON.stringify({ day: Math.floor(Date.now() / 86_400_000), w, r: 0 }));
    db.close();
    await start([`ADMIN_KEY:${ADMIN}`]);
  };
  await check('하루 쓰기 한도: 놀이용 저장부터 막고 안내는 한 번만', async () => {
    await spend(49_900);
    const { written } = (await api('/api/admin/usage', { admin: ADMIN })).data;
    assert.ok(written >= 49_900 && written < 49_910, `${written}`);
    assert.equal((await api('/api/admin/usage')).status, 401);
    await spend(50_000);
    const c = await enter(Q);
    const v = await enter(await hire('구경2'));
    c.send({ t: 'move', x: spot.x, y: spot.y, z: 0, h: 0, a: 0 });
    c.send({ t: 'wbat', b: 'creative' });
    for (let n = 0; n < 5; n += 1) c.send({ t: 'wbs', n, b: 'creative', c: 0, w: 0, p: [n, 0] });
    c.send({ t: 'move', x: 1000, y: 1000, z: 0, h: 0, a: 0 });
    c.send({ t: 'hold', i: 'pen' });
    c.send({ t: 'drop', x: 1000, y: 1000, z: 0, h: 0 });
    c.send({ t: 'floor', f: '3F', x: 1000, y: 1000, z: 0, h: 0 });
    c.send({ t: 'note', m: '안녕' });
    c.send({ t: 'post', k: '안녕', m: '안녕', q: 9 });
    c.send({ t: 'dm', to: v.id, m: '안녕', q: 1 });
    await v.wait('hold'); // 저장하지 않는 것은 그대로 된다
    await v.none('wbs');
    assert.equal(c.inbox.filter((m) => m.t === 'wbx').length, 5);
    for (const t of ['put', 'note', 'post', 'dm']) await v.none(t, 0);
    assert.equal((await c.wait('error', (m) => m.code === 'dm')).q, 1);
    const errors = c.inbox.filter((m) => m.t === 'error');
    assert.deepEqual(errors.map((m) => [m.code, m.q]), [['budget', undefined], ['post', 9]]);
    assert.ok(errors[0].message);
    assert.equal((await putSprite(Q.token, 'idle')).status, 200);
    for (const x of [c, v]) x.ws.close();
  });
  await check('하루 쓰기 한도: 그다음 단계에서는 그림과 가입도 막고, 접속과 관리자는 된다', async () => {
    await spend(70_000);
    for (const res of [await putSprite(Q.token, 'idle'), await joinUser(person('늦은 가입')), await api('/api/me', { method: 'PUT', token: Q.token, body: form({ motto: 'x' }) })]) {
      assert.deepEqual([res.status, res.data.error], [429, 'budget']);
    }
    const c = await enter(Q);
    assert.equal(c.welcome.id, Q.id);
    assert.equal((await adminAct(Q.id, 'hide')).status, 200);
    assert.equal((await api('/api/me', { method: 'DELETE', token: Q.token })).status, 200);
  });
}

async function run() {
  await start([`ADMIN_KEY:${ADMIN}`, `STAFF_CODE:${CODE}`]);
  // 고친 묶음만 빨리 볼 때: SMOKE_ONLY=texts,pics
  if (process.env.SMOKE_ONLY) {
    for (const k of process.env.SMOKE_ONLY.split(',')) await { items, ranges, bulletin, cctv, pocket, whiteboards, texts, pics, mail, crowd, tvs, reopened }[k]();
    return;
  }

  let a; let b; let t; // 사원 A, 사원 B, 예비사원
  const evil = '<b>"&\'';

  await check('설정 조회와 보안 헤더', async () => {
    const r = await api('/api/config');
    assert.deepEqual({ ...r.data, now: 0 }, { needCode: true, online: 0, now: 0, tube: false, x: false, login: true, records: true });
    assert.ok(Math.abs(r.data.now - Date.now()) < 5000);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  });
  await check('입사 코드 없이 정식 사원 가입 거부', async () => {
    const r = await joinUser(person('가짜', { code: 'nope' }));
    assert.equal(r.status, 403);
    assert.equal(r.data.error, 'code');
    assert.ok(r.data.message);
  });
  await check('가입', async () => {
    a = (await joinUser(person(evil, { handle: '@Alpha_1', look: '{"hair":3,"hairColor":"#a1B2c3"}' }))).data;
    b = (await joinUser(person('비', { handle: 'bravo' }))).data;
    t = (await joinUser(person('예비', { rank: 'trainee', dept: 'trainee', gen: '예비', code: '' }))).data;
    assert.match(a.token, /^[0-9a-f]{64}$/);
    assert.equal(a.profile.handle, 'Alpha_1');
    assert.deepEqual(Object.keys(a.profile).sort(), ['dept', 'gen', 'handle', 'id', 'look', 'motto', 'name', 'no', 'rank', 'sp', 'things']);
    assert.deepEqual(a.profile.look, { hair: 3, hairColor: '#a1B2c3' });
    assert.deepEqual([b.profile.look, b.profile.sp, b.profile.things, b.profile.no], [{}, {}, {}, '']);
    assert.equal(t.profile.rank, 'trainee');
    assert.equal((await api('/api/me', { token: a.token })).data.profile.id, a.profile.id);
    assert.equal((await api('/api/me', { token: '0'.repeat(64) })).status, 401);
  });
  await check('프로필 수정과 look 검사', async () => {
    const put = (fields) => api('/api/me', { method: 'PUT', token: a.token, body: form(fields) });
    const ok = await put({ motto: '충성' });
    assert.equal(ok.data.profile.motto, '충성');
    assert.equal(ok.data.profile.name, evil);
    assert.deepEqual(ok.data.profile.look, { hair: 3, hairColor: '#a1B2c3' });
    const many = Object.fromEntries(Array.from({ length: 29 }, (_, i) => [`k${String.fromCharCode(97 + i % 26)}${i > 25 ? "z" : ""}`, 1]));
    for (const look of [
      '', '{', '[]', 'null', '3', '{"a":100}', '{"a":-1}', '{"a":1.5}', '{"a":"red"}', '{"a":"#12345"}', '{"a":{"b":1}}', '{"a":[1]}', '{"a":true}',
      '{"a_b":1}', '{"__proto__":1}', '{"abcdefghijklm":1}', '{"a":"#000000\\n"}', JSON.stringify(many), '['.repeat(10_000),
    ]) {
      const r = await put({ look });
      assert.deepEqual([r.status, r.data.error], [400, 'look'], look.slice(0, 60));
    }
    delete many.ka;
    assert.deepEqual((await put({ look: JSON.stringify(many) })).data.profile.look, many);
    assert.deepEqual((await put({ look: '{}' })).data.profile.look, {});
    assert.equal((await put({ motto: 'x'.repeat(20_000) })).status, 413);
    assert.equal((await joinUser(person('꾸밈', { look: '{"a":"b"}' }))).data.error, 'look');
  });
  await check('동작별 그림 올리기 / 조회 / 지우기', async () => {
    assert.deepEqual((await putSprite(a.token, 'idle')).data.profile.sp, { idle: 1 });
    assert.deepEqual((await putSprite(a.token, 'walk1')).data.profile.sp, { idle: 1, walk1: 1 });
    assert.deepEqual((await putSprite(a.token, 'walk1')).data.profile.sp, { idle: 1, walk1: 2 });
    const r = await api(`/api/sprite/${a.profile.id}/walk1?v=2`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.data, PNG);
    assert.equal(r.headers.get('content-type'), 'image/png');
    assert.equal(r.headers.get('content-security-policy'), "default-src 'none'");
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.match(r.headers.get('cache-control'), /max-age=604800/);
    assert.equal((await api(`/api/sprite/${a.profile.id}/walk1?v=1`)).headers.get('cache-control'), 'no-cache');
    assert.deepEqual((await delSprite(a.token, 'walk1')).data.profile.sp, { idle: 1 });
    assert.equal((await api(`/api/sprite/${a.profile.id}/walk1?v=2`)).status, 404);
    assert.equal((await delSprite(a.token, 'dance')).status, 200);
    // 지웠다 다시 올려도 버전은 이어진다.
    assert.deepEqual((await putSprite(a.token, 'walk1')).data.profile.sp, { idle: 1, walk1: 3 });
    assert.deepEqual((await api('/api/me', { token: b.token })).data.profile.sp, {});
  });
  await check('잘못된 그림 거부', async () => {
    const bad = await putSprite(a.token, 'idle', new TextEncoder().encode('<svg onload=1>'));
    assert.deepEqual([bad.status, bad.data.error], [400, 'image']);
    const big = new Uint8Array(300 * 1024 + 1);
    big.set(PNG);
    assert.equal((await putSprite(a.token, 'idle', big)).status, 413);
    assert.equal((await putSprite(a.token, 'idle', big.slice(0, -1))).status, 200);
    assert.equal((await putSprite(a.token, 'constructor')).status, 400);
    assert.equal((await putSprite('0'.repeat(64), 'idle')).status, 401);
    assert.equal((await api('/api/sprite/idle', { method: 'PUT', body: PNG })).status, 401);
    assert.equal((await api(`/api/sprite/${a.profile.id}/nope`)).status, 404);
  });
  await check('X 아이디 중복 거부(대소문자 무시)', async () => {
    const r = await joinUser(person('씨', { handle: 'ALPHA_1' }));
    assert.equal(r.status, 409);
    assert.equal(r.data.error, 'handle_taken');
    assert.equal((await api('/api/me', { method: 'PUT', token: b.token, body: form({ handle: 'alpha_1' }) })).status, 409);
  });
  await check('다른 출처 WebSocket 거부', async () => {
    assert.equal(await upgradeStatus('https://evil.example'), 403);
    assert.equal(await upgradeStatus(BASE), 101);
    assert.equal(await upgradeStatus(), 101);
  });

  let ca; let cb; let ct;
  await check('두 명 접속과 join', async () => {
    ca = await connect(a.token);
    const wa = await ca.wait('welcome');
    assert.equal(wa.id, a.profile.id);
    assert.deepEqual(wa.people, []);
    cb = await connect(b.token, { x: 9999, y: -3, z: 120.4, h: -90 });
    const wb = await cb.wait('welcome');
    assert.equal(wb.people.length, 1);
    assert.equal(wb.people[0].id, a.profile.id);
    assert.deepEqual(wb.people[0].sp, { idle: 2, walk1: 3 });
    assert.deepEqual(wb.people[0].look, {});
    const { f, x, y, z, h, a: pose, i } = wb.people[0];
    assert.deepEqual([f, x, y, z, h, pose, i], ['1F', 10, 20, 0, 0, null, null]);
    const joined = await ca.wait('join');
    assert.deepEqual([joined.p.id, joined.p.x, joined.p.y, joined.p.z, joined.p.h, joined.p.a], [b.profile.id, 8000, 0, 120, 270, null]);
    ca.send('ping');
    await sleep(200);
    assert.ok(ca.pong);
    assert.equal((await api('/api/config')).data.online, 2);
  });
  await check('예비사원 2F 차단', async () => {
    ct = await connect(t.token, { f: '2F' });
    await ct.wait('welcome');
    assert.equal((await ca.wait('join', (m) => m.p.id === t.profile.id)).p.f, '1F');
    ct.send({ t: 'floor', f: '2F', x: 1, y: 1 });
    assert.equal((await ct.wait('error')).code, 'floor');
    await ca.none('floor');
    await cb.wait('join');
  });
  await check('move / chat / emote 와 깨진 메시지 무시', async () => {
    cb.send('{깨진');
    cb.send({ t: '__proto__' });
    cb.send({ t: 'move', x: 100.4, y: 200, z: 35.6, h: 359.7, a: 2, p: [1, 2] });
    assert.deepEqual(await ca.wait('move'), { t: 'move', id: b.profile.id, x: 100, y: 200, z: 36, h: 0, a: 2 });
    cb.send({ t: 'move', x: 1, y: 2, z: 9999, h: 45, a: 1 });
    assert.deepEqual(await ca.wait('move'), { t: 'move', id: b.profile.id, x: 1, y: 2, z: 800, h: 45, a: 1 });
    cb.send({ t: 'move', x: 1, y: 2, z: -9999, a: ['1'] });
    assert.deepEqual(await ca.wait('move'), { t: 'move', id: b.profile.id, x: 1, y: 2, z: -400, h: 45, a: 0 });
    cb.send({ t: 'move', x: '1', y: 2 });
    cb.send('{"t":"move","x":1e999,"y":2}');
    cb.send({ t: 'emote', e: ['hi'] });
    cb.send({ t: 'hold', i: ['cocoa'] });
    await ca.none('move');
    await ca.none('emote', 0);
    await ca.none('hold', 0);
    cb.send({ t: 'chat', m: '  안녕\u0000하세요  ' });
    assert.equal((await ca.wait('chat')).m, '안녕하세요');
    cb.send({ t: 'emote', e: 'hi' });
    assert.equal((await ca.wait('emote')).e, 'hi');
    await cb.none('chat', 50);
  });
  await check('pose: 같은 층 중계, 기억, 움직이면 풀림', async () => {
    cb.send({ t: 'pose', a: 'nope' });
    cb.send({ t: 'pose', a: ['sit'] });
    cb.send({ t: 'pose', a: 'sit' });
    assert.deepEqual(await ca.wait('pose'), { t: 'pose', id: b.profile.id, a: 'sit' });
    await ca.none('pose', 100);
    const { data: c } = await joinUser(person('구경', { rank: 'trainee', dept: 'trainee', gen: '예비' }));
    const poseOfB = async () => {
      const viewer = await connect(c.token);
      const p = (await viewer.wait('welcome')).people.find((v) => v.id === b.profile.id);
      viewer.ws.close();
      await ca.wait('leave', (m) => m.id === c.profile.id);
      return p.a;
    };
    cb.send({ t: 'move', x: 1, y: 2, z: 40, h: 10, a: 0 });
    await ca.wait('move');
    assert.equal(await poseOfB(), 'sit');
    cb.send({ t: 'move', x: 1, y: 3, h: 10, a: 1 });
    await ca.wait('move');
    assert.equal(await poseOfB(), null);
    cb.send({ t: 'pose', a: null });
    assert.equal((await ca.wait('pose')).a, null);
    for (const x of [ca, cb, ct]) x.inbox.length = 0;
  });
  await check('lift: 부르면 두 대의 상태가 모두에게 오고, 예비사원은 못 탄다', async () => {
    cb.send({ t: 'lift', k: 'call' });
    const got = await ca.wait('lifts');
    assert.equal(got.l.length, 2);
    assert.ok(Math.abs(got.n - Date.now()) < 5000);
    ct.send({ t: 'lift', k: 'in', c: 0 });
    assert.equal((await ct.wait('lift')).why, 'rank');
    ct.send({ t: 'lift', k: 'go', c: 0, f: '2F' });
    cb.send({ t: 'lift', c: 0, f: '3F' }); // 예전 화면
    await ca.none('lift');
    await sleep(300);
    for (const x of [ca, cb, ct]) x.inbox.length = 0;
  });
  await check('속도 제한: move 12 / pose 4 (초당)', async () => {
    await sleep(1100);
    for (let i = 0; i < 20; i += 1) {
      ct.send({ t: 'move', x: i, y: 0, h: 0, a: 1 });
      ct.send({ t: 'pose', a: 'joy' });
    }
    await sleep(400);
    const joys = ca.inbox.filter((m) => m.t === 'pose' && m.id === t.profile.id && m.a === 'joy').length; // 나머지는 걸어서 풀린 것
    assert.equal(joys, 4);
    const last = ca.inbox.filter((m) => m.t === 'move' && m.id === t.profile.id).at(-1);
    assert.equal(last.x, 11); // 12번째까지만 받는다
    for (const x of [ca, cb]) x.inbox.length = 0;
  });
  await check('층 이동과 같은 층 방송 범위', async () => {
    cb.send({ t: 'pose', a: 'dance' });
    assert.equal((await ca.wait('pose')).a, 'dance');
    cb.send({ t: 'floor', f: '2F', x: 5, y: 6, z: 7, h: 180 });
    assert.deepEqual(await ca.wait('floor'), { t: 'floor', id: b.profile.id, f: '2F', x: 5, y: 6, z: 7, h: 180, a: null });
    cb.send({ t: 'chat', m: '2층' });
    cb.send({ t: 'move', x: 7, y: 8, z: 9, h: 90, a: 0 });
    cb.send({ t: 'pose', a: 'joy' });
    cb.send({ t: 'emote', e: 'ok' });
    await ca.none('chat');
    for (const type of ['move', 'emote', 'pose']) await ca.none(type, 0);
    ca.send({ t: 'floor', f: '2F', x: 1, y: 2 });
    assert.deepEqual(await ca.wait('floor'), { t: 'floor', id: b.profile.id, f: '2F', x: 7, y: 8, z: 9, h: 90, a: 'joy' });
    await cb.wait('floor');
  });
  await check('채팅 속도 제한은 error 1회', async () => {
    for (let i = 0; i < 8; i += 1) ct.send({ t: 'chat', m: `도배 ${i}` });
    await sleep(400);
    assert.equal(ct.inbox.filter((m) => m.t === 'error' && m.code === 'chat_rate').length, 1);
  });
  await check('hold 와 건네기', async () => {
    ca.send({ t: 'hold', i: 'cocoa' });
    assert.deepEqual(await cb.wait('hold'), { t: 'hold', id: a.profile.id, i: 'cocoa', u: 4 });
    await ca.wait('hold');
    ca.send({ t: 'offer', to: b.profile.id, kind: 'item' });
    assert.deepEqual(await cb.wait('offer'), { t: 'offer', from: a.profile.id, kind: 'item', i: 'cocoa' });
    cb.send({ t: 'answer', from: a.profile.id, kind: 'item', ok: true });
    for (const c of [ca, cb]) {
      await c.wait('hold', (m) => m.id === b.profile.id && m.i === 'cocoa');
      await c.wait('hold', (m) => m.id === a.profile.id && m.i === null);
      await c.wait('gave');
    }
    cb.send({ t: 'offer', to: a.profile.id, kind: 'card' });
    await ca.wait('offer');
    ca.send({ t: 'answer', from: b.profile.id, kind: 'card', ok: true });
    assert.equal((await ca.wait('give')).p.handle, 'bravo');
    await ct.none('give');
  });
  await check('3F 기록 저장과 30초 제한', async () => {
    ca.send({ t: 'floor', f: '3F', x: 1, y: 1 });
    await sleep(100);
    ca.send({ t: 'note', m: '오늘도 야근' });
    const { n } = await ca.wait('note');
    assert.equal(n.m, '오늘도 야근');
    await cb.wait('note');
    ca.send({ t: 'note', m: '또' });
    assert.equal((await ca.wait('error')).code, 'note_rate');
    cb.send({ t: 'notes' });
    const { list } = await cb.wait('notes');
    assert.equal(list.length, 1);
    assert.equal(list[0].id, n.id);
  });
  await check('새해 다짐: 한 사람에 하나, 고쳐 쓰기, 옥상에서만, 관리자 삭제', async () => {
    ca.send({ t: 'wish', m: '3층에서는 못 쓴다' });
    await ca.none('wish');
    for (const c of [ca, cb]) c.send({ t: 'floor', f: 'RF', x: 1, y: 1 });
    await sleep(100);
    ca.send({ t: 'wish', m: '마감 지키기' });
    assert.equal((await cb.wait('wish')).n.m, '마감 지키기');
    ca.send({ t: 'wish', m: '마감 하루 전에 끝내기' });
    await cb.wait('wish');
    cb.send({ t: 'wishes' });
    const { list } = await cb.wait('wishes');
    assert.deepEqual(list.map((n) => [n.by, n.m]), [[a.profile.id, '마감 하루 전에 끝내기']]);
    const row = (await api('/api/admin/notes', { admin: ADMIN })).data.list.find((n) => n.wish);
    await api('/api/admin/delete-note', { method: 'POST', admin: ADMIN, body: { id: row.id } });
    assert.equal((await cb.wait('unwish')).by, a.profile.id);
    assert.ok((await api('/api/config')).data.now > 1.7e12);
    for (const c of [ca, cb]) { c.send({ t: 'floor', f: '3F', x: 1, y: 1 }); c.inbox.length = 0; }
    await sleep(100);
  });
  await check('중복 접속 kick (leave 방송 없음)', async () => {
    cb.inbox.length = 0;
    const second = await connect(a.token);
    await second.wait('welcome');
    assert.ok((await ca.wait('kick')).message);
    await cb.wait('join', (m) => m.p.id === a.profile.id);
    await cb.none('leave', 500);
    assert.ok(ca.closed);
    ca = second;
  });
  await check('인증 실패 접속', async () => {
    const c = await connect('f'.repeat(64));
    assert.equal((await c.wait('error')).code, 'auth');
  });

  let shareUrl;
  await check('공유 페이지: HTML escape 와 절대 주소 og:image', async () => {
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    const up = await api('/api/share?kind=pass', { method: 'POST', token: a.token, body: jpg, headers: { 'content-type': 'image/jpeg' } });
    assert.equal(up.status, 200);
    shareUrl = up.data.url;
    const page = await api(shareUrl);
    assert.equal(page.status, 200);
    assert.ok(!page.data.includes('<b>'));
    assert.ok(page.data.includes('&#60;b&#62;&#34;&#38;&#39;'));
    const sid = shareUrl.split('/').pop();
    assert.match(page.data, new RegExp(`<meta property="og:image" content="http://[^"/]+/api/share/${sid}\\.jpg">`));
    assert.ok(page.data.includes('summary_large_image'));
    for (const u of [shareUrl, `/api/share/${sid}.jpg`]) assert.equal((await api(u, { method: 'HEAD' })).status, 200);
    const img = await api(`/api/share/${sid}.jpg`);
    assert.deepEqual(img.data, jpg);
    assert.equal(img.headers.get('content-security-policy'), "default-src 'none'");
    const bad = await api('/api/share?kind=log', { method: 'POST', token: a.token, body: new Uint8Array([1, 2, 3]), headers: { 'content-type': 'image/png' } });
    assert.equal(bad.status, 400);
  });
  await check('사진 공유', async () => {
    const up = (kind) => api(`/api/share?kind=${kind}`, { method: 'POST', token: a.token, body: PNG, headers: { 'content-type': 'image/png' } });
    const { data } = await up('photo');
    assert.ok((await api(data.url)).data.includes('<title>&#60;b&#62;&#34;&#38;&#39; 님의 사옥 사진</title>'));
    assert.equal((await up('constructor')).status, 400);
  });
  await check('공유는 사람당 최근 30개만', async () => {
    const urls = [];
    for (let i = 0; i < 31; i += 1) {
      if (i === 16) await sleep(61_000); // 1분에 20장까지라 나눠 올린다
      urls.push((await api('/api/share?kind=log', { method: 'POST', token: b.token, body: PNG, headers: { 'content-type': 'image/png' } })).data.url);
    }
    assert.ok(urls.every(Boolean));
    const old = await api(urls[0]);
    assert.equal(old.status, 200);
    assert.ok(old.data.includes('/assets/preview.jpg') && !old.data.includes('/api/share/'));
    assert.equal((await api(`/api/share/${urls[0].split('/').pop()}.jpg`)).status, 404);
    assert.ok((await api(urls[1])).data.includes('/api/share/'));
  });
  await check('신고 3명이면 자동 가림', async () => {
    const extra = [];
    for (const name of ['디', '이']) extra.push((await joinUser(person(name))).data);
    // 신고는 IP마다 1건만 세므로 사람마다 다른 IP로 보낸다.
    const report = (token) => api('/api/report', {
      method: 'POST', token, body: { id: a.profile.id, reason: '테스트' }, headers: { 'cf-connecting-ip': `10.1.0.${1 + [b, ...extra].findIndex((u) => u.token === token)}` },
    });
    const spriteUrl = `/api/sprite/${a.profile.id}/walk1?v=3`;
    for (const token of [b.token, b.token, t.token, extra[0].token]) assert.equal((await report(token)).status, 200);
    assert.equal((await api(spriteUrl)).status, 200);
    cb.inbox.length = 0;
    await report(extra[1].token);
    assert.deepEqual((await cb.wait('profile', (m) => m.p.id === a.profile.id)).p.sp, {});
    assert.equal((await api(spriteUrl)).status, 404);
    // 가려진 동안 새로 올려도 보이지 않는다.
    assert.deepEqual((await putSprite(a.token, 'joy')).data.profile.sp, {});
    assert.deepEqual((await cb.wait('profile')).p.sp, {});
    assert.equal((await api(`/api/sprite/${a.profile.id}/joy?v=1`)).status, 404);
    assert.ok(!(await api(shareUrl)).data.includes('/api/share/'));
    assert.equal((await api(`/api/share/${shareUrl.split('/').pop()}.jpg`)).status, 404);
    const list = (await api('/api/admin/list?filter=reported', { admin: ADMIN })).data.users;
    assert.equal(list.length, 1);
    assert.equal(list[0].reports.length, 4);
    assert.deepEqual(list[0].sprites, ['idle', 'joy', 'walk1']);
    assert.equal((await api(`/api/admin/sprite/${a.profile.id}/walk1`, { admin: ADMIN })).status, 200);
    assert.equal((await api(`/api/admin/sprite/${a.profile.id}/dance`, { admin: ADMIN })).status, 404);
    assert.equal((await api(`/api/admin/sprite/${a.profile.id}/walk1`)).status, 401);
  });
  await check('관리자 복구 / 가리기', async () => {
    const act = (action) => api('/api/admin/action', { method: 'POST', admin: ADMIN, body: { id: a.profile.id, action } });
    assert.equal((await act('restore')).status, 200);
    assert.deepEqual((await cb.wait('profile')).p.sp, { idle: 2, joy: 1, walk1: 3 });
    assert.equal((await api(`/api/sprite/${a.profile.id}/walk1?v=3`)).status, 200);
    assert.equal((await api('/api/admin/list?filter=reported', { admin: ADMIN })).data.users.length, 0);
    await act('hide');
    assert.deepEqual((await cb.wait('profile')).p.sp, {});
    await act('restore');
    await cb.wait('profile');
  });
  await check('기록 삭제', async () => {
    const [n] = (await api('/api/admin/notes', { admin: ADMIN })).data.list;
    await api('/api/admin/delete-note', { method: 'POST', admin: ADMIN, body: { id: n.id } });
    assert.equal((await api('/api/admin/notes', { admin: ADMIN })).data.list.length, 0);
  });
  await check('관리자 차단: 접속 종료, 재접속과 재가입 거부', async () => {
    await api('/api/admin/action', { method: 'POST', admin: ADMIN, body: { id: b.profile.id, action: 'ban' } });
    await cb.wait('kick');
    await ca.wait('leave', (m) => m.id === b.profile.id);
    const again = await connect(b.token);
    assert.equal((await again.wait('error')).code, 'banned');
    assert.equal((await api('/api/me', { token: b.token })).status, 403);
    assert.equal((await joinUser(person('또비', { handle: 'BRAVO' }))).data.error, 'banned');
  });
  await check('탈퇴', async () => {
    assert.equal((await api('/api/me', { method: 'DELETE', token: a.token })).status, 200);
    await ca.wait('kick');
    await ct.wait('leave', (m) => m.id === a.profile.id);
    assert.equal((await api('/api/me', { token: a.token })).status, 401);
    assert.equal((await api(`/api/sprite/${a.profile.id}/walk1?v=3`)).status, 404);
    assert.ok(!(await api(shareUrl)).data.includes('/api/share/'));
    assert.equal((await api(`/api/share/${shareUrl.split('/').pop()}.jpg`)).status, 404);
    assert.equal((await joinUser(person('새 A', { handle: 'alpha_1' }))).status, 200);
  });
  await check('연결을 닫으면 leave', async () => {
    const e = (await joinUser(person('에프'))).data;
    const c = await connect(e.token);
    await c.wait('welcome');
    await ct.wait('join', (m) => m.p.id === e.profile.id);
    c.ws.close();
    await ct.wait('leave', (m) => m.id === e.profile.id);
  });
  await check('hello 가 없으면 10초 뒤 끊김', async () => {
    const c = await connect();
    const end = Date.now() + 23_000; // 앞의 접속이 걸어 둔 알람과 겹치면 20초까지 걸린다
    // 로컬 런타임은 TCP 종료가 늦을 수 있어, 서버의 close 프레임을 받았는지(CLOSING 이상)만 본다.
    while (c.ws.readyState < 2 && Date.now() < end) await sleep(200);
    assert.ok(c.ws.readyState >= 2);
  });
  await check('강등되면 1F로', async () => {
    const e = (await joinUser(person('강등'))).data;
    const c = await connect(e.token, { f: '3F', x: 5, y: 6, z: 7, h: 8 });
    await c.wait('welcome');
    c.send({ t: 'pose', a: 'sit' });
    await sleep(100);
    await api('/api/me', { method: 'PUT', token: e.token, body: form({ rank: 'trainee' }) });
    assert.deepEqual(await c.wait('floor'), { t: 'floor', id: e.profile.id, f: '1F', x: 5, y: 6, z: 0, h: 8, a: null });
    // 코드 없이는 다시 정식 사원이 될 수 없다.
    assert.equal((await api('/api/me', { method: 'PUT', token: e.token, body: form({ rank: 'staff' }) })).data.error, 'code');
    c.ws.close();
  });
  await items();
  await ranges();
  await bulletin();
  await cctv();
  await pocket();
  await whiteboards();
  await texts();
  await pics();
  await crowd();
  await check('그림 올리기는 사람당 분당 40회', async () => {
    const e = (await joinUser(person('그림도배', { rank: 'trainee' }))).data;
    const all = await Promise.all(Array.from({ length: 45 }, (_, i) => (i % 2 ? putSprite(e.token, 'joy') : delSprite(e.token, 'joy'))));
    assert.equal(all.filter((r) => r.status === 200).length, 40);
    assert.ok(all.filter((r) => r.status !== 200).every((r) => r.status === 429 && r.data.error === 'rate'));
  });
  await check('hello 없는 접속은 IP당 10개까지', async () => {
    const all = await Promise.all(Array.from({ length: 14 }, () => connect().catch(() => null)));
    const open = all.filter(Boolean);
    assert.ok(open.length <= 10 && open.length >= 7, `열린 접속 ${open.length}개`);
    for (const c of open) c.send({ t: 'hello', token: 'f'.repeat(64) });
    for (const c of open) await c.wait('error');
  });
  await check('메시지를 쏟아부으면 끊김', async () => {
    const e = (await joinUser(person('홍수'))).data;
    const c = await connect(e.token);
    await c.wait('welcome');
    for (let i = 0; i < 700; i += 1) c.send('쓰레기');
    assert.equal((await c.wait('error')).code, 'rate');
    await ct.wait('leave', (m) => m.id === e.profile.id);
  });
  await check('가입은 IP당 시간당 20회', async () => {
    let status = 200;
    let ok = 0;
    for (let i = 0; i < 25 && status === 200; i += 1) {
      status = (await joinUser(person(`도배${i}`))).status;
      if (status === 200) ok += 1;
    }
    assert.equal(status, 429);
    assert.ok(ok <= 14, `추가 가입 ${ok}회`);
  });
  await check('관리자 키 틀린 시도는 분당 10회', async () => {
    const all = await Promise.all(Array.from({ length: 30 }, () => api('/api/admin/list', { admin: 'wrong' })));
    const limited = all.filter((r) => r.status === 429).length >= 20;
    assert.ok(limited);
  });
  await check('정적 파일과 없는 API', async () => {
    assert.equal((await api('/js/shared.js')).status, 200);
    assert.equal((await api('/api/nothing')).status, 404);
  });
  await tvs();
  await mail();
  await reopened();
}

try {
  await run();
} catch (err) {
  failed += 1;
  console.log(err.stack || err);
} finally {
  for (const ws of sockets) ws.close();
  await dev.close();
}
if (failed && process.env.SMOKE_LOG) console.log(dev.log);
console.log(`\n통과 ${passed}, 실패 ${failed}`);
process.exit(failed ? 1 : 0);
