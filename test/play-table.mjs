// 도장 찍기와 오목 서버 시험: node test/play-table.mjs
import assert from 'node:assert/strict';
import { devServer, sleep } from './dev.mjs';
import { GAP, HOLD, LEAD, TIME, begin, dayOf, grade, press } from '../public/js/play/stampdeck.js';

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

async function enter(name, pos = {}, extra = {}) {
  const f = new FormData();
  for (const [k, v] of Object.entries({ name, handle: '', dept: 'creative', gen: '5기', rank: 'staff', motto: '', ...extra })) f.set(k, v);
  const r = await fetch(`${dev.base}/api/join`, { method: 'POST', body: f, headers: { 'cf-connecting-ip': `10.4.0.${n += 1}` } });
  const { token, profile } = await r.json();
  return link({ token, id: profile.id }, pos);
}

async function link(who, pos = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  const c = { token: who.token, id: who.id, ws, inbox: [] };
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
const admin = (id, action) => fetch(`${dev.base}/api/admin/action`, { method: 'POST', headers: { 'x-admin-key': 'test-admin-key', 'content-type': 'application/json' }, body: JSON.stringify({ id, action }) });

// 서류마다 gap 만에 찍는다. miss 번째마다 틀린다
function stamps(seed, day, gap, miss = 0) {
  const g = begin(seed, day);
  const l = [];
  for (;;) {
    const ms = g.at + gap;
    const ok = miss && (g.i + 1) % miss === 0 ? Boolean(g.card.bad) : !g.card.bad;
    if (!press(g, ms, ok)) return { l, n: g.score };
    l.push(ms * 2 + (ok ? 1 : 0));
  }
}

try {
  await check('서류와 채점: 규칙은 하나씩 늘고, 말이 안 되는 것은 버린다', async () => {
    const day = 20818;
    for (let seed = 1; seed < 300; seed += 1) {
      const g = begin(seed, day);
      const seen = new Set();
      while (press(g, g.at + 500, !g.card.bad)) if (g.card.bad) seen.add(`${g.level}${g.card.bad}`);
      assert.ok(new Set([...seen].filter((s) => s[0] === '1')).size <= 1);
      assert.ok(new Set([...seen].filter((s) => s[0] === '2').map((s) => s.slice(1))).size <= 2);
    }
    const { l, n: score } = stamps(9, day, 700, 6);
    assert.equal(grade(9, day, l).score, score);
    assert.ok(JSON.stringify(stamps(9, day, 330).l).length < 1500);
    for (const x of [null, {}, 'abc', [1.5], ['7'], [-2], [null], [...l].reverse(), [(GAP - 1) * 2], [(TIME + 1) * 2], [600, 700], Array(900).fill(2000)]) assert.equal(grade(9, day, x), null);
    assert.equal(grade(9, day, stamps(9, day, GAP + 5).l), null); // 사람이 못 할 빠르기
    const g = begin(9, day);
    const wrong = [500 * 2 + (g.card.bad ? 1 : 0)];
    assert.equal(grade(9, day, wrong).score, 0);
    assert.equal(grade(9, day, [...wrong, (500 + HOLD) * 2]), null); // 멈춘 동안에는 못 찍는다
    assert.equal(dayOf(Date.UTC(2026, 11, 31, 15)), dayOf(Date.UTC(2026, 11, 31, 14)) + 1);
  });

  await dev.start(['ADMIN_KEY:test-admin-key']);
  const A = await enter('가온');
  const B = await enter('나래', { x: 1200 });
  const C = await enter('다솜', { x: 1300, y: 1200 });
  const D = await enter('라온', { x: 5000 });
  const all = [A, B, C, D];
  const hush = async () => { await sleep(200); for (const c of all) c.inbox.length = 0; };

  // 시작해 두고 오목을 두는 동안 시간이 간다
  const decks = new Map();
  await check('도장 찍기: 씨앗을 받는다', async () => {
    for (const c of all) c.send({ t: 'stp', k: 'go' });
    for (const c of all) decks.set(c, { ...(await c.wait('stp', (m) => m.k === 'go')), at: Date.now() });
    assert.equal(new Set([...decks.values()].map((d) => d.s)).size, 4);
    D.send({ t: 'stp', k: 'end', l: stamps(decks.get(D).s, decks.get(D).d, 600).l }); // 40초가 안 지났다
    const m = await D.wait('stp', (x) => x.k === 'end');
    assert.deepEqual([m.n, m.up, m.me, m.top], [null, 0, 0, []]);
    D.send({ t: 'stp', k: 'end', l: [] }); // 시작하지 않은 판
    await D.none('stp');
  });
  /* 오목 */

  await check('도장 찍기: 서버가 다시 채점하고 순위에 올린다', async () => {
    await sleep(Math.max(0, decks.get(C).at + LEAD + TIME + 50 - Date.now()));
    const good = stamps(decks.get(A).s, decks.get(A).d, 700, 9);
    A.send({ t: 'stp', k: 'end', l: good.l });
    const a = await A.wait('stp', (x) => x.k === 'end');
    assert.deepEqual([a.n, a.up, a.me, a.top], [good.n, 1, good.n, [[A.id, '가온', good.n]]]);
    const less = stamps(decks.get(B).s, decks.get(B).d, 1500);
    B.send({ t: 'stp', k: 'end', l: less.l });
    const b = await B.wait('stp', (x) => x.k === 'end');
    assert.deepEqual(b.top.map((r) => r[0]), good.n >= less.n ? [A.id, B.id] : [B.id, A.id]);
    C.send({ t: 'stp', k: 'end', l: stamps(decks.get(A).s, decks.get(A).d, 210).l });
    assert.equal((await C.wait('stp', (x) => x.k === 'end')).n, null);
    assert.equal((await admin(A.id, 'hide')).status, 200);
    await sleep(5100);
    C.send({ t: 'stp', k: 'top' });
    assert.deepEqual((await C.wait('stp', (x) => x.k === 'top')).top.map((r) => r[0]), [B.id]);
  });

  await check('도장 찍기: 엉터리 값과 잦은 시작', async () => {
    await hush();
    for (const k of [undefined, 5, 'x', {}]) C.send({ t: 'stp', k });
    await sleep(5100);
    for (let i = 0; i < 12; i += 1) {
      C.send({ t: 'stp', k: 'go' });
      if (i === 5) await sleep(5100);
    }
    await C.wait('stp', (m) => m.k === 'no');
    assert.ok(C.inbox.filter((m) => m.k === 'go').length <= 8);
  });
} finally {
  await dev.close();
}
console.log(bad ? `${bad}개 실패` : '모두 통과');
process.exit(bad ? 1 : 0);
