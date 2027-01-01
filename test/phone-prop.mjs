// 사내폰·카메라·셀카봉 동기화 서버 시험: node test/phone-prop.mjs
import assert from 'node:assert/strict';
import { devServer, sleep } from './dev.mjs';

const PORT = Number(process.env.SMOKE_PORT) || 8819;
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

const dev = await devServer(PORT);
async function enter(name, pos = {}) {
  const f = new FormData();
  for (const [k, v] of Object.entries({ name, handle: '', dept: 'records', gen: '5기', rank: 'staff', motto: '' })) f.set(k, v);
  const r = await fetch(`${dev.base}/api/join`, { method: 'POST', body: f, headers: { 'cf-connecting-ip': `10.8.0.${n += 1}` } });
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
  c.send({ t: 'hello', token: who.token, f: '1F', x: 1000, y: 1000, b: 1, g: 1, ...pos });
  c.hi = await c.wait('welcome');
  return c;
}

try {
  await dev.start(['ADMIN_KEY:test-admin-key']);
  const A = await enter('가온'), B = await enter('나래'), C = await enter('다솜', { f: '2F' });
  const hush = async () => { await sleep(180); for (const c of [A, B, C]) c.inbox.length = 0; };

  await check('사내폰·카메라·셀카봉·녹화 상태가 같은 층에만 전파된다', async () => {
    await hush();
    for (const v of ['p', 'c', 's', 'r', 'v']) {
      A.send({ t: 'ph', v });
      assert.deepEqual(await B.wait('ph'), { t: 'ph', id: A.id, v });
    }
    await C.none('ph');
  });

  await check('알 수 없는 값은 null(내림)로 정리되고 중복 값은 무시한다', async () => {
    await hush();
    A.send({ t: 'ph', v: 'invalid' });
    assert.deepEqual(await B.wait('ph'), { t: 'ph', id: A.id, v: null });
    A.send({ t: 'ph', v: null });
    await B.none('ph');
  });

  await check('늦게 들어온 사원(welcome)과 층 이동(floor)에도 셀카봉 상태가 보인다', async () => {
    await hush();
    A.send({ t: 'ph', v: 's' });
    await B.wait('ph', (m) => m.v === 's');
    const D = await enter('라온');
    assert.equal(D.hi.people.find((p) => p.id === A.id).ph, 's');
    C.send({ t: 'floor', f: '1F', x: 1200, y: 1000, z: 0, h: 0 });
    assert.equal((await C.wait('floor', (m) => m.id === A.id)).ph, 's');
    D.ws.close();
  });

  await check('카메라·셀카봉 상태에서 층을 옮기면 해제되고, 사내폰 보기는 유지된다', async () => {
    await hush();
    A.send({ t: 'floor', f: '2F', x: 1000, y: 1000, z: 0, h: 0 });
    assert.equal((await B.wait('floor', (m) => m.id === A.id)).ph, undefined);
    await hush();
    A.send({ t: 'ph', v: 'p' });
    await sleep(100);
    A.send({ t: 'floor', f: '1F', x: 1000, y: 1000, z: 0, h: 0 });
    assert.equal((await B.wait('floor', (m) => m.id === A.id)).ph, 'p');
  });

  await check('사진 촬영(snap)과 CCTV 시청 중인 다른 층 사원에게도 전파된다', async () => {
    await hush();
    C.send({ t: 'floor', f: '3F', x: 1200, y: 1000, z: 0, h: 0 });
    await sleep(100);
    C.send({ t: 'cam', f: '1F' });
    await C.wait('cam');
    B.send({ t: 'ph', v: 'c' });
    assert.deepEqual(await C.wait('ph', (m) => m.id === B.id), { t: 'ph', id: B.id, v: 'c' });
    B.send({ t: 'do', k: 'snap', n: 0 });
    const snap = await A.wait('do', (m) => m.id === B.id && m.k === 'snap');
    assert.equal(snap.k, 'snap');
  });
} finally {
  await dev.stop?.();
}
console.log(bad ? `${bad}개 실패` : '모두 통과');
process.exit(bad ? 1 : 0);
