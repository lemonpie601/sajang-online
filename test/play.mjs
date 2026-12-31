// 놀거리(가위바위보, 사다리타기, 몸짓) 서버 시험: node test/play.mjs
import assert from 'node:assert/strict';
import { devServer, sleep } from './dev.mjs';

const PORT = Number(process.env.SMOKE_PORT) || 8811;
const dev = await devServer(PORT);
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

async function enter(name, pos = {}, extra = {}) {
  const f = new FormData();
  for (const [k, v] of Object.entries({ name, handle: '', dept: 'creative', gen: '5기', rank: 'staff', motto: '', ...extra })) f.set(k, v);
  const r = await fetch(`${dev.base}/api/join`, { method: 'POST', body: f, headers: { 'cf-connecting-ip': `10.1.0.${n += 1}` } });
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
  c.none = async (t, match = () => true, ms = 300) => {
    await sleep(ms);
    assert.equal(c.inbox.filter((m) => m.t === t && match(m)).length, 0, `'${t}' 가 오면 안 됨`);
  };
  await new Promise((ok, no) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', no, { once: true }); });
  c.send({ t: 'hello', token: who.token, f: '2F', x: 1000, y: 1000, b: 1, g: 1, ...pos });
  await c.wait('welcome');
  return c;
}

try {
  await dev.start(['ADMIN_KEY:test-admin-key']);
  const A = await enter('가온');
  const B = await enter('나래', { x: 1200 });
  const C = await enter('다솜', { x: 1300, y: 1200 });
  const D = await enter('라온', { x: 5000 });
  const all = [A, B, C, D];
  const hush = async () => { await sleep(200); for (const c of all) c.inbox.length = 0; };
  const start = async (a, b) => {
    a.send({ t: 'rps', to: b.id });
    assert.equal((await b.wait('rps', (m) => m.k === 'ask')).from, a.id);
    b.send({ t: 'rpsa', from: a.id, ok: true });
    for (const c of [a, b]) assert.equal((await c.wait('rps', (m) => m.k === 'go')).n, 1);
  };

  await check('새 몸짓', async () => {
    A.send({ t: 'pose', a: 'cheer' });
    assert.equal((await B.wait('pose')).a, 'cheer');
    A.send({ t: 'pose', a: 'clap' });
    assert.equal((await B.wait('pose')).a, 'clap');
    A.send({ t: 'pl' });
    await A.wait('pl');
  });

  await check('가위바위보: 이기고 지기, 같은 층 모두에게', async () => {
    await start(A, B);
    A.send({ t: 'rpsp', h: 1, n: 1 });
    await B.none('rps'); // 상대가 냈다는 말도, 무엇을 냈는지도 오지 않는다
    B.send({ t: 'rpsp', h: 0, n: 1 });
    for (const c of all) assert.deepEqual(await c.wait('rps', (m) => m.k === 'end'), { t: 'rps', k: 'end', ids: [A.id, B.id], h: [1, 0], w: A.id, again: 0 });
  });

  await check('가위바위보: 비기면 다시, 안 내면 진다', async () => {
    await hush();
    await start(B, A);
    A.send({ t: 'rpsp', h: 2, n: 1 });
    A.send({ t: 'rpsp', h: 1, n: 1 }); // 바꿔 내기는 없다
    B.send({ t: 'rpsp', h: 2, n: 1 });
    const tie = await A.wait('rps', (m) => m.k === 'end');
    assert.deepEqual([tie.h, tie.w, tie.again], [[2, 2], null, 1]);
    assert.equal((await A.wait('rps', (m) => m.k === 'go')).n, 2);
    A.send({ t: 'rpsp', h: 2, n: 1 }); // 지난 손은 받지 않는다
    A.send({ t: 'rpsp', h: 9, n: 2 });
    A.send({ t: 'rpsp', h: '1', n: 2 });
    B.send({ t: 'rpsp', h: 0, n: 2 });
    const end = await A.wait('rps', (m) => m.k === 'end', 9000);
    assert.deepEqual([end.h, end.w], [[0, null], B.id]);
  });

  await check('가위바위보: 멀거나, 놀이 중이거나, 사양', async () => {
    await hush();
    A.send({ t: 'rps', to: D.id });
    assert.equal((await A.wait('rps')).why, 'far');
    for (const to of [A.id, 'zzz', 5, null, {}]) A.send({ t: 'rps', to });
    await sleep(5000);
    await start(A, B);
    C.send({ t: 'rps', to: A.id });
    assert.equal((await C.wait('rps')).why, 'busy');
    C.send({ t: 'rpsa', from: A.id, ok: true });
    assert.equal((await C.wait('rps')).k, 'no');
    B.ws.close();
    assert.equal((await A.wait('rps', (m) => m.k === 'off')).id, B.id);
    C.send({ t: 'rps', to: A.id });
    await A.wait('rps', (m) => m.k === 'ask');
    A.send({ t: 'rpsa', from: C.id, ok: false });
    assert.equal((await C.wait('rps', (m) => m.k === 'no')).why, 'no');
  });

  await check('사다리타기: 모이고, 바로 시작하고, 결과가 사다리와 맞는다', async () => {
    const B2 = await link(B, { x: 1200 });
    all[1] = B2;
    await hush();
    A.send({ t: 'lad', k: 'open', m: '  커피 타 올 사람\u202e', w: 1 });
    const ask = await B2.wait('lad', (m) => m.k === 'open');
    assert.deepEqual([ask.id, ask.m, ask.w], [A.id, '커피 타 올 사람', 1]);
    await D.none('lad');
    B2.send({ t: 'lad', k: 'in', id: A.id });
    C.send({ t: 'lad', k: 'in', id: A.id });
    assert.equal((await A.wait('lad', (m) => m.k === 'who' && m.who.length === 3)).who.length, 3);
    D.send({ t: 'lad', k: 'in', id: A.id });
    assert.equal((await D.wait('lad')).why, 'far');
    B2.send({ t: 'lad', k: 'go' }); // 연 사람만
    await B2.none('lad', (m) => m.k === 'run');
    A.send({ t: 'lad', k: 'go' });
    const run = await C.wait('lad', (m) => m.k === 'run');
    assert.equal(run.who.length, 3);
    assert.equal(run.hit.length, 1);
    for (const r of run.rows) for (let i = 1; i < r.length; i += 1) assert.ok(!(r[i] && r[i - 1]));
    const ends = run.who.map((_, i) => run.rows.reduce((at, r) => at + (r[at] || 0) - (r[at - 1] || 0), i));
    assert.equal(new Set(ends).size, 3);
    assert.deepEqual(run.hit, run.who.filter((_, i) => run.win.includes(ends[i])).map((w) => w[0]));
  });

  await check('사다리타기: 빠지고, 연 사람이 나가고, 혼자면 접는다', async () => {
    await hush();
    A.send({ t: 'lad', k: 'open', m: '춤출 사람', w: 99 });
    await C.wait('lad', (m) => m.k === 'open');
    C.send({ t: 'lad', k: 'in', id: A.id });
    await A.wait('lad', (m) => m.k === 'who');
    C.send({ t: 'lad', k: 'off' });
    assert.deepEqual((await A.wait('lad', (m) => m.k === 'who')).who, [A.id]);
    A.send({ t: 'lad', k: 'go' });
    assert.equal((await A.wait('lad', (m) => m.k === 'off')).why, 'few');
    C.send({ t: 'lad', k: 'open', m: '반장', w: 1 });
    await A.wait('lad', (m) => m.k === 'open');
    A.send({ t: 'lad', k: 'in', id: C.id });
    await C.wait('lad', (m) => m.k === 'who');
    C.send({ t: 'floor', f: '1F', x: 1000, y: 1000 });
    assert.equal((await A.wait('lad', (m) => m.k === 'off')).why, 'host');
    await hush();
    for (const m of ['', '   ', 5, null, ['a']]) A.send({ t: 'lad', k: 'open', m });
    await A.none('lad', (m) => m.k === 'open');
  });

  await check('너무 자주 묻지 못한다', async () => {
    await hush();
    for (let i = 0; i < 4; i += 1) A.send({ t: 'rps', to: all[1].id });
    await A.wait('rps', (m) => m.why === 'often');
    assert.ok(all[1].inbox.filter((m) => m.t === 'rps' && m.k === 'ask').length <= 3);
  });
} finally {
  await dev.close();
}
console.log(bad ? `${bad}개 실패` : '모두 통과');
process.exit(bad ? 1 : 0);
