// 1층 방문록 서버 시험: node test/visits.mjs
import assert from 'node:assert/strict';
import { devServer, sleep } from './dev.mjs';

const PORT = Number(process.env.SMOKE_PORT) || 8827;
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

const dev = await devServer(PORT);
async function hire(name, rank = 'staff') {
  const f = new FormData();
  for (const [k, v] of Object.entries({ name, handle: '', dept: rank === 'staff' ? 'records' : 'trainee', gen: '5기', rank, motto: '' })) f.set(k, v);
  const r = await fetch(`${dev.base}/api/join`, { method: 'POST', body: f, headers: { 'cf-connecting-ip': `10.13.0.${n += 1}` } });
  const { token, profile } = await r.json();
  return { token, id: profile.id };
}
async function enter(who) {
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
  await new Promise((ok, no) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', no, { once: true }); });
  c.send({ t: 'hello', token: who.token, f: '1F', x: 1000, y: 1000, b: 1, g: 1 });
  await c.wait('welcome');
  return c;
}

try {
  await dev.start([`ADMIN_KEY:${ADMIN}`]);
  const A = await hire('가온', 'staff');
  const B = await hire('나래', 'trainee');
  let a = await enter(A), b = await enter(B);

  let idA, idB;
  await check('정식 사원과 예비사원 모두 방문록을 적고 실시간으로 볼 수 있다', async () => {
    a.send({ t: 'visits' });
    assert.deepEqual((await a.wait('visits')).list, []);

    a.send({ t: 'visit', m: '  커피 마시러  ' });
    const va = await a.wait('visit');
    assert.equal(va.n.name, '가온');
    assert.equal(va.n.m, '커피 마시러');
    assert.equal(va.n.rank, 'staff');
    idA = va.n.id;
    assert.equal((await b.wait('visit')).n.id, idA);

    b.send({ t: 'visit', m: '그냥' });
    const vb = await b.wait('visit');
    assert.equal(vb.n.rank, 'trainee');
    idB = vb.n.id;
    assert.equal((await a.wait('visit')).n.id, idB);

    a.send({ t: 'visits' });
    assert.deepEqual((await a.wait('visits')).list.map((x) => x.id), [idB, idA]);
  });

  await check('빈 글과 30초 연속 작성은 거절되고, 본인 글만 지울 수 있다', async () => {
    a.send({ t: 'visit', m: '   ' });
    assert.equal((await a.wait('error', (m) => m.code === 'visit')).code, 'visit');

    a.send({ t: 'visit', m: '또 적기' });
    assert.match((await a.wait('error', (m) => m.code === 'visit')).message, /30초/);

    // B가 A의 방문록 삭제 시도 -> 무시, 본인 것 삭제 -> 성공
    b.send({ t: 'unvisit', id: idA });
    await sleep(200);
    a.send({ t: 'visits' });
    assert.equal((await a.wait('visits')).list.length, 2);

    b.send({ t: 'unvisit', id: idB });
    assert.equal((await a.wait('unvisit')).id, idB);
  });

  await check('서버를 다시 켜도 방문록이 남고, 관리자 목록 조회·삭제가 된다', async () => {
    a.ws.close(); b.ws.close();
    await dev.stop();
    await dev.start([`ADMIN_KEY:${ADMIN}`]);
    a = await enter(A);

    a.send({ t: 'visits' });
    const list = (await a.wait('visits')).list;
    assert.equal(list.length, 1);
    assert.equal(list[0].id, idA);

    const adm = await (await fetch(`${dev.base}/api/admin/notes`, { headers: { 'x-admin-key': ADMIN } })).json();
    assert.ok(adm.list.some((x) => x.id === `visit:${idA}` && x.visit === true));

    const del = await fetch(`${dev.base}/api/admin/delete-note`, {
      method: 'POST',
      headers: { 'x-admin-key': ADMIN, 'content-type': 'application/json' },
      body: JSON.stringify({ id: `visit:${idA}` }),
    });
    assert.equal(del.status, 200);
    assert.equal((await a.wait('unvisit')).id, idA);
  });

  a.ws.close();
} finally {
  await dev.stop?.();
}
console.log(bad ? `${bad}개 실패` : '모두 통과');
process.exit(bad ? 1 : 0);
