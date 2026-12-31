// 엘리베이터 서버 시험: node test/lift.mjs
import assert from 'node:assert/strict';
import { devServer, sleep } from './dev.mjs';
import { Bank, CAP, MOVE, OPEN, ORDER } from '../public/js/liftcore.js';

const PORT = Number(process.env.SMOKE_PORT) || 8841;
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

async function join(name, rank = 'staff') {
  const f = new FormData();
  for (const [k, v] of Object.entries({ name, handle: '', dept: rank === 'staff' ? 'creative' : 'trainee', gen: rank === 'staff' ? '5기' : '예비', rank, motto: '' })) f.set(k, v);
  const r = await fetch(`${dev.base}/api/join`, { method: 'POST', body: f, headers: { 'cf-connecting-ip': `10.3.0.${n += 1}` } });
  const { token, profile } = await r.json();
  return { token, id: profile.id, name };
}

// 화면처럼 상태를 받아 스스로 셈하는 접속
async function link(who, pos = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  const c = { ...who, ws, inbox: [], bank: new Bank(), lag: Infinity, people: new Map() };
  ws.addEventListener('message', (e) => {
    if (e.data === 'pong') return;
    for (const m of [JSON.parse(e.data)].flat()) {
      if (m.t === 'welcome') {
        c.load(m.lifts);
        for (const p of m.people) c.people.set(p.id, p);
      }
      if (m.t === 'lifts') c.load(m);
      if (m.t === 'ride' || m.t === 'floor') c.people.set(m.id, m);
      c.inbox.push(m);
    }
  });
  c.load = (m) => { c.lag = Math.min(c.lag, Date.now() - m.n); c.bank.load(m.l); };
  c.car = (i) => c.bank.sync(Date.now() - c.lag).cars[i];
  c.send = (m) => ws.send(JSON.stringify(m));
  c.lift = (k, i, more) => c.send({ t: 'lift', k, c: i, ...more });
  c.wait = async (match, ms = 3000) => {
    const ok = typeof match === 'string' ? (m) => m.t === match : match;
    for (const end = Date.now() + ms; Date.now() < end; await sleep(10)) {
      const i = c.inbox.findIndex(ok);
      if (i >= 0) return c.inbox.splice(i, 1)[0];
    }
    throw new Error(`${c.name}: ${match} 가 오지 않음: ${JSON.stringify(c.inbox).slice(0, 400)}`);
  };
  c.until = async (fn, ms = 15_000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) if (fn()) return;
    throw new Error(`${c.name}: ${fn} 이 되지 않음 ${JSON.stringify(c.bank.snap())}`);
  };
  c.close = async () => { ws.close(); await sleep(150); };
  await new Promise((ok, no) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', no, { once: true }); });
  c.send({ t: 'hello', token: who.token, f: '1F', x: 1000, y: 1000, b: 1, g: 1, ...pos });
  await c.wait('welcome');
  return c;
}

try {
  await dev.start(['ADMIN_KEY:test-admin-key']);
  const [A, B, T] = [await join('가'), await join('나'), await join('다', 'trainee')];
  let [a, b, t] = [await link(A), await link(B, { f: 'RF' }), await link(T)];
  await sleep(300);

  await check('부르면 1층에 있던 칸이 바로 열리고, 다른 층에서도 같은 상태를 본다', async () => {
    a.lift('call');
    await b.wait('lifts');
    await a.until(() => a.car(0).p === OPEN);
    assert.equal(b.car(0).p, OPEN);
    assert.equal(a.car(0).f, 1);
  });
  await check('타면 모두가 알고, 여러 층을 순서대로 선다', async () => {
    a.lift('in', 0);
    const r = await b.wait('ride');
    assert.deepEqual([r.id, r.lc, r.f], [A.id, 0, '1F']);
    a.lift('go', 0, { f: '3F' });
    a.lift('go', 0, { f: '2F' });
    const stops = [];
    await b.until(() => { const c = b.car(0); if (c.p === OPEN && stops.at(-1) !== c.f) stops.push(c.f); return stops.length === 3; }, 25_000);
    assert.deepEqual(stops, [1, 2, 3]);
  });
  await check('칸을 타고 층을 옮기면 탄 채이고, 계단으로 옮기면 내린 것이다', async () => {
    a.send({ t: 'floor', f: '3F', c: 0, x: 900, y: 900 });
    const m = await b.wait((x) => x.t === 'floor' && x.id === A.id);
    assert.equal(m.lc, 0);
    a.send({ t: 'floor', f: '2F', x: 900, y: 900 });
    const q = await b.wait((x) => x.t === 'floor' && x.id === A.id);
    assert.equal(q.lc, undefined);
    await b.until(() => b.car(0).n === 0);
  });
  await check('가는 길에 부르면 태우러 선다', async () => {
    a.send({ t: 'floor', f: '1F', x: 900, y: 900 });
    a.lift('call');
    let i = -1;
    await a.until(() => (i = a.bank.sync(Date.now() - a.lag).cars.findIndex((c) => c.f === 1 && c.p === OPEN)) >= 0);
    a.lift('in', i);
    await a.until(() => a.car(i).n === 1);
    // 다른 칸은 멀리 보내 둔다
    a.lift('go', i, { f: 'RF' });
    await a.until(() => a.car(i).p === MOVE, 10_000);
    a.send({ t: 'floor', f: '1F', c: i, x: 900, y: 900 });
    b.send({ t: 'floor', f: '3F', x: 900, y: 900 });
    b.lift('call');
    await b.until(() => b.bank.sync(Date.now() - b.lag).cars.some((c) => c.f === 3 && c.p === OPEN), 9000);
    await a.until(() => a.car(i).f === 5 && a.car(i).p === OPEN, 20_000);
  });
  await check('문이 닫힌 칸, 다른 층의 칸에는 못 타고, 타지 않은 사람은 층을 못 누른다', async () => {
    b.send({ t: 'floor', f: '2F', x: 900, y: 900 });
    const i = a.bank.cars.findIndex((c) => c.f === 5);
    b.lift('in', i);
    assert.equal((await b.wait((m) => m.t === 'lift' && m.k === 'no')).why, 'away');
    const was = JSON.stringify(b.bank.cars[i].go);
    b.lift('go', i, { f: '1F' });
    await sleep(300);
    assert.equal(JSON.stringify(b.bank.cars[i].go), was);
  });
  await check('예비사원은 타지 못하고, 4층과 지하는 눌러도 가지 않는다', async () => {
    t.lift('in', 0);
    assert.equal((await t.wait((m) => m.t === 'lift' && m.k === 'no')).why, 'rank');
    const i = a.bank.cars.findIndex((c) => c.n === 1);
    for (const f of ['4F', 'B1', 'XX']) a.lift('go', i, { f });
    await sleep(300);
    assert.equal(a.car(i).go & (1 | 1 << 4), 0);
  });
  await check('안에서 연결이 끊기면 자리가 비고, 다시 이어지면 다시 탄다', async () => {
    const i = b.bank.cars.findIndex((c) => c.n === 1);
    await a.close();
    await b.until(() => b.car(i).n === 0);
    a = await link(A, { f: 'RF' });
    a.lift('in', i, { back: 1 });
    await b.until(() => b.car(i).n === 1);
    a.lift('out', i);
    await b.until(() => b.car(i).n === 0);
  });
  await check('새로 들어온 사람도 지금 상태와 탄 사람을 안다', async () => {
    a.lift('in', 0, { back: 1 });
    await b.wait((m) => m.t === 'ride' && m.lc === 0);
    const C = await join('라');
    const c = await link(C);
    assert.equal(c.people.get(A.id).lc, 0);
    assert.deepEqual(c.bank.snap(), b.bank.sync(Date.now() - b.lag).snap());
    a.lift('out', 0);
    await c.close();
  });
  await check('같은 칸에 탄 사람끼리는 층이 달라도 주변 말이 들리고, 닫힌 문 밖에는 안 들린다', async () => {
    const C = await link(await join('마'));
    for (const x of [a, C]) x.send({ t: 'floor', f: '1F', x: 1000, y: 1000 });
    a.lift('in', 1, { back: 1 });
    b.lift('in', 1, { back: 1 });
    b.send({ t: 'floor', f: '2F', c: 1, x: 7000, y: 7000 });
    await a.until(() => a.car(1).n === 2 && a.car(1).p !== OPEN, 12_000);
    a.send({ t: 'chat', m: '안에서', r: 'near' });
    assert.equal((await b.wait('chat')).m, '안에서');
    await sleep(200);
    assert.ok(!C.inbox.some((m) => m.t === 'chat'));
    a.lift('out', 1);
    b.lift('out', 1);
    await C.close();
  });
  await check('CCTV에는 탄 사람이 나오지 않고, 내리면 다시 나온다', async () => {
    a.send({ t: 'floor', f: '1F', x: 1000, y: 1000 });
    b.send({ t: 'floor', f: '3F', x: 1000, y: 1000 });
    const seen = async () => { b.send({ t: 'cam', f: '1F' }); return (await b.wait('cam')).l.some(([id]) => id === A.id); };
    assert.equal(await seen(), true);
    a.lift('in', 1, { back: 1 });
    await b.until(() => b.people.get(A.id)?.lc === 1);
    assert.equal(await seen(), false);
    a.lift('out', 1);
    await b.until(() => b.people.get(A.id)?.lc === undefined);
    assert.equal(await seen(), true);
  });
  await check('정원이 차면 더 타지 못한다', async () => {
    const all = [];
    for (let k = 0; k < CAP + 2; k += 1) all.push(await link(await join(`손${k}`)));
    await Promise.all(all.map(async (c) => c.lift('in', 0, { back: 1 })));
    await sleep(700);
    const no = all.filter((c) => c.inbox.some((m) => m.t === 'lift' && m.k === 'no' && m.why === 'full')).length;
    assert.deepEqual([no, b.car(0).n], [2, CAP]);
    for (const c of all) c.ws.close();
    await b.until(() => b.car(0).n === 0);
  });
  await check('예비사원으로 바뀌면 내린다', async () => {
    a.lift('in', 0, { back: 1 });
    await b.until(() => b.car(0).n === 1);
    const f = new FormData();
    for (const [k, v] of Object.entries({ name: '가', dept: 'trainee', gen: '예비', rank: 'trainee' })) f.set(k, v);
    const r = await fetch(`${dev.base}/api/me`, { method: 'PUT', body: f, headers: { authorization: `Bearer ${A.token}` } });
    assert.equal(r.status, 200, await r.clone().text());
    await b.until(() => b.car(0).n === 0);
  });
  assert.ok(ORDER.length === 6);
} finally {
  await dev.close();
}
console.log(bad ? `\n실패 ${bad}` : '\n모두 통과');
process.exit(bad ? 1 : 0);
