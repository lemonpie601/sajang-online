// 책 읽기 서버 시험: node test/read.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { devServer, sleep } from './dev.mjs';
import { READS } from '../public/js/read/titles.js';
import { BOOKS } from '../public/js/read/catalog.js';

const PORT = Number(process.env.SMOKE_PORT) || 8814;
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

await check('책마다 소개와 글이 있고 표시가 모두 맞다', () => {
  const ids = Object.keys(READS), pics = fs.readFileSync(new URL('../public/js/read/pics.js', import.meta.url), 'utf8');
  assert.deepEqual(Object.keys(BOOKS).sort(), ids.sort());
  for (const id of ids) {
    const text = fs.readFileSync(new URL(`../public/read/${id}.txt`, import.meta.url), 'utf8');
    assert.ok(text.length > 400, id);
    for (const line of text.split('\n')) {
      if (line.startsWith('[')) assert.match(line, /^\[(그림|사진|메모|낙서|도장|가운데|빈줄)(:[^\]]+)?\]/, `${id}: ${line}`);
      const pic = /^\[그림:([^\]]+)\]/.exec(line)?.[1];
      if (pic) assert.ok(new RegExp(`\\b${pic}\\b`).test(pics), `${id}: 그림 ${pic}`);
      assert.doesNotMatch(line, /https?:|<[a-z]/i, `${id}: ${line}`);
    }
  }
});

const dev = await devServer(PORT);
async function enter(name, pos = {}) {
  const f = new FormData();
  for (const [k, v] of Object.entries({ name, handle: '', dept: 'records', gen: '5기', rank: 'staff', motto: '' })) f.set(k, v);
  const r = await fetch(`${dev.base}/api/join`, { method: 'POST', body: f, headers: { 'cf-connecting-ip': `10.7.0.${n += 1}` } });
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
  const hush = async () => { await sleep(200); for (const c of [A, B, C]) c.inbox.length = 0; };

  await check('같은 층에만 알리고, 같은 책을 둘이 함께 읽을 수 있다', async () => {
    await hush();
    A.send({ t: 'read', i: 'r_ghost' });
    B.send({ t: 'read', i: 'r_ghost' });
    assert.deepEqual(await B.wait('read'), { t: 'read', id: A.id, i: 'r_ghost' });
    assert.equal((await A.wait('read')).i, 'r_ghost');
    await C.none('read');
  });
  await check('모르는 책은 덮은 것으로 친다', async () => {
    await hush();
    A.send({ t: 'read', i: 'toString' });
    assert.equal((await B.wait('read')).i, null);
    A.send({ t: 'read', i: { x: 1 } });
    await B.none('read');
  });
  await check('늦게 온 사원에게도 보이고, 걸으면 덮는다', async () => {
    A.send({ t: 'read', i: 'r_mag1' });
    await B.wait('read', (m) => m.i === 'r_mag1');
    const D = await enter('라온');
    assert.equal(D.hi.people.find((p) => p.id === A.id).r, 'r_mag1');
    C.send({ t: 'floor', f: '1F', x: 1200, y: 1000, z: 0, h: 0 });
    assert.equal((await C.wait('floor', (m) => m.id === A.id)).r, 'r_mag1');
    A.send({ t: 'move', x: 1010, y: 1000, z: 0, h: 0, a: 1 });
    assert.equal((await D.wait('read', (m) => m.id === A.id)).i, null);
    D.ws.close();
  });
  await check('CCTV 로 보는 사원에게도 간다', async () => {
    C.send({ t: 'floor', f: '3F', x: 1200, y: 1000, z: 0, h: 0 });
    await sleep(100);
    C.send({ t: 'cam', f: '1F' });
    await C.wait('cam');
    B.send({ t: 'read', i: 'r_ten' });
    assert.equal((await C.wait('read', (m) => m.id === B.id)).i, 'r_ten');
  });
  await check('끊겼다 다시 오면 덮여 있고, 다시 알리면 된다', async () => {
    await hush();
    A.send({ t: 'read', i: 'r_pot' });
    await B.wait('read', (m) => m.i === 'r_pot');
    A.ws.close();
    await B.wait('leave', (m) => m.id === A.id);
    const again = await link(A);
    assert.equal((await B.wait('join', (m) => m.p.id === A.id)).p.r, undefined);
    again.send({ t: 'read', i: 'r_pot' });
    assert.equal((await B.wait('read', (m) => m.id === A.id)).i, 'r_pot');
    Object.assign(A, again);
  });
  await check('책을 주머니에 넣고, 건네고, 내려놓는다', async () => {
    await hush();
    A.send({ t: 'hold', i: 'r_broom' });
    assert.equal((await B.wait('hold', (m) => m.id === A.id)).i, 'r_broom');
    A.send({ t: 'offer', to: B.id, kind: 'item' });
    B.send({ t: 'answer', from: (await B.wait('offer')).from, kind: 'item', ok: true });
    await B.wait('gave');
    assert.equal((await B.wait('bag', (m) => m.got)).l.find(Boolean)[0], 'r_broom');
    B.send({ t: 'drop', x: 1000, y: 1000, z: 0, h: 0 });
    assert.equal((await A.wait('put')).d.i, 'r_broom');
  });
} finally {
  await dev.stop?.();
}
console.log(bad ? `${bad}개 실패` : '모두 통과');
process.exit(bad ? 1 : 0);
