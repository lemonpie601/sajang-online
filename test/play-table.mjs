// 도장 찍기와 오목 서버 시험: node test/play-table.mjs (4분쯤. ONLY=오목 이면 그것만)
import assert from 'node:assert/strict';
import { devServer, sleep } from './dev.mjs';
import { GAP, HOLD, LEAD, TIME, begin, dayOf, grade, press } from '../public/js/play/stampdeck.js';
import { five } from '../src/play/omok.js';

const PORT = Number(process.env.SMOKE_PORT) || 8841;
const dev = await devServer(PORT);
let bad = 0;
let n = 0;
const check = async (name, fn) => {
  if (process.env.ONLY && !name.startsWith(process.env.ONLY)) return;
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

  await check('오목: 이어진 줄 찾기', async () => {
    const line = (cells, at = cells[0], k = 1) => {
      const b = new Uint8Array(225);
      for (const c of cells) b[c] = k;
      return five(b, at).length;
    };
    assert.equal(line([10, 11, 12, 13, 14], 12), 5);
    assert.equal(line([12, 13, 14, 15, 16], 14), 0); // 줄 끝에서 다음 줄로 이어지지 않는다
    assert.equal(line([0, 16, 32, 48, 64], 64, 2), 5);
    assert.equal(line([14, 28, 42, 56, 70], 42), 5);
    assert.equal(line([13, 29, 30, 46, 62], 30), 0);
    assert.equal(line([7, 22, 37, 52, 67, 82], 37), 6);
    assert.equal(line([7, 22, 37, 52]), 0);
  });

  await dev.start(['ADMIN_KEY:test-admin-key']);
  const A = await enter('가온');
  const B = await enter('나래', { x: 1200 });
  const C = await enter('다솜', { x: 1300, y: 1200 });
  const D = await enter('라온', { x: 5000 });
  const all = [A, B, C, D];
  const hush = async () => { await sleep(200); for (const c of all) c.inbox.length = 0; };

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

  const HUND = '0'.repeat(225);
  const go = (c, match = () => true) => c.wait('omk', (m) => m.k === 'go' && match(m));
  // a 가 묻고 b 가 받는다. [흑, 백, 판 번호]
  const start = async (a, b) => {
    a.send({ t: 'omk', to: b.id });
    assert.equal((await b.wait('omk', (m) => m.k === 'ask')).from, a.id);
    b.send({ t: 'omka', from: a.id, ok: true });
    const m = await go(a);
    assert.deepEqual({ ...(await go(b)), ms: m.ms }, m);
    assert.deepEqual([m.b, m.n, m.last, new Set(m.ids).size], [HUND, 0, -1, 2]);
    return m.ids[0] === a.id ? [a, b, m.g] : [b, a, m.g];
  };
  const put = async (c, at, i, watch = [A, B]) => {
    c.send({ t: 'omkp', k: 'put', at, n: i });
    for (const w of watch) assert.deepEqual(await w.wait('omk', (m) => m.k === 'put' && m.n === i + 1).then((m) => m.at), at);
  };
  const rest = () => sleep(5100); // 메시지 횟수 제한이 풀리기를 기다린다

  await check('오목: 차례와 빈 자리를 지키고, 구경하고, 다섯 개로 이긴다', async () => {
    await hush();
    const [x, y, g] = await start(A, B);
    assert.equal((await C.wait('omk', (m) => m.k === 'on')).g, g);
    y.send({ t: 'omkp', k: 'put', at: 3, n: 0 }); // 차례가 아니다
    for (const at of [-1, 225, 1.5, '3', null, [3]]) x.send({ t: 'omkp', k: 'put', at, n: 0 });
    C.send({ t: 'omkp', k: 'put', at: 3, n: 0 });
    await A.none('omk', (m) => m.k === 'put');
    await put(x, 0, 0);
    y.send({ t: 'omkp', k: 'put', at: 0, n: 1 }); // 이미 돌이 있다
    y.send({ t: 'omkp', k: 'put', at: 9, n: 0 }); // 지난 수
    await B.none('omk', (m) => m.k === 'put');
    await put(y, 30, 1);
    D.send({ t: 'omkp', k: 'see', id: A.id });
    assert.equal((await D.wait('omk', (m) => m.k === 'nosee')).why, 'far');
    C.send({ t: 'omkp', k: 'see', id: B.id });
    const seen = await go(C);
    assert.deepEqual([seen.see, seen.n, seen.b.slice(0, 31), seen.last], [1, 2, `1${'0'.repeat(29)}2`, 30]);
    const three = [A, B, C];
    await put(x, 1, 2, three);
    await put(y, 31, 3, three);
    await put(x, 2, 4, three);
    await put(y, 32, 5, three);
    await rest();
    C.send({ t: 'omk', to: A.id });
    assert.equal((await C.wait('omk', (m) => m.k === 'no')).why, 'busy');
    await put(x, 4, 6, three);
    await put(y, 34, 7, three);
    await D.none('omk', (m) => m.k === 'put');
    x.send({ t: 'omkp', k: 'put', at: 3, n: 8 });
    for (const c of all) {
      const e = await c.wait('omk', (m) => m.k === 'end');
      assert.deepEqual([e.w, e.why, [...e.line].sort((p, q) => p - q)], [x.id, 'five', [0, 1, 2, 3, 4]]);
    }
  });

  await check('오목: 둘 다 눌러야 색을 바꿔 한 판 더, 기권', async () => {
    await rest();
    await hush();
    A.send({ t: 'omkp', k: 'more' });
    await B.wait('omk', (m) => m.k === 'more');
    await A.none('omk', (m) => m.k === 'go');
    B.send({ t: 'omkp', k: 'more' });
    const m = await go(A);
    await go(B);
    const [x, y] = m.ids[0] === A.id ? [A, B] : [B, A];
    await put(x, 112, 0);
    y.send({ t: 'omkp', k: 'quit' });
    const e = await C.wait('omk', (q) => q.k === 'end');
    assert.deepEqual([e.w, e.why], [x.id, 'quit']);
    y.send({ t: 'omkp', k: 'put', at: 5, n: 1 });
    await A.none('omk', (q) => q.k === 'put');
    y.send({ t: 'omkp', k: 'bye' });
    await x.wait('omk', (q) => q.k === 'bye');
    x.send({ t: 'omkp', k: 'more' });
    await y.none('omk', (q) => q.k === 'more');
  });

  await check('오목: 끊겨도 돌아오면 이어지고, 층을 옮겨도 계속되고, 40초가 지나면 진다', async () => {
    await rest();
    await hush();
    let [x, y, g] = await start(B, A);
    const again = async (c) => {
      const i = all.indexOf(c);
      const [mx, my] = [x === c, y === c];
      all[i] = await link(c, { x: 1100 });
      if (mx) x = all[i];
      if (my) y = all[i];
      return all[i];
    };
    await put(x, 112, 0, [x, y]);
    C.send({ t: 'omkp', k: 'see', id: A.id });
    await go(C);
    y.ws.close(); // 차례인 사람이 끊겼다
    assert.equal((await x.wait('omk', (m) => m.k === 'away')).id, y.id);
    await C.wait('omk', (m) => m.k === 'away');
    await sleep(1500);
    await again(y);
    y.send({ t: 'pl' });
    const s = (await y.wait('pl')).omok;
    assert.deepEqual([s.my.g, s.my.n, s.my.last, s.l], [g, 1, 112, [[g, x.id, y.id]]]);
    assert.ok(s.my.ms > 30_000);
    assert.equal((await x.wait('omk', (m) => m.k === 'back')).id, y.id);
    await put(y, 113, 1, [x, y, C]);
    x.send({ t: 'floor', f: '1F', x: 1000, y: 1000 });
    assert.deepEqual((await x.wait('omk', (m) => m.k === 'list')).l, [[g, x.id, y.id]]);
    const t0 = Date.now();
    await put(x, 97, 2, [x, y, C]);
    C.send({ t: 'floor', f: '3F', x: 1000, y: 1000 });
    assert.equal((await C.wait('omk', (m) => m.k === 'nosee')).why, 'far');
    assert.deepEqual((await C.wait('omk', (m) => m.k === 'list')).l, []);
    const e = await x.wait('omk', (m) => m.k === 'end', 43_000);
    assert.deepEqual([e.w, e.why], [x.id, 'time']);
    assert.ok(Date.now() - t0 > 39_500);
    assert.equal((await y.wait('omk', (m) => m.k === 'end')).g, g);
    x.send({ t: 'floor', f: '2F', x: 1200, y: 1000 });
    C.send({ t: 'floor', f: '2F', x: 1300, y: 1200 });
    all[0] = all.find((c) => c.id === A.id);
  });

  await check('오목: 30초 안에 돌아오지 않으면 진다', async () => {
    await rest();
    await hush();
    const [a, b] = all;
    const [x, y] = await start(a, b);
    x.ws.close();
    await y.wait('omk', (m) => m.k === 'away');
    const e = await C.wait('omk', (m) => m.k === 'end', 32_000);
    assert.deepEqual([e.w, e.why], [y.id, 'gone']);
  });

  await check('오목: 엉터리 값', async () => {
    await rest();
    await hush();
    for (const to of [C.id, 'zzz', 5, null]) C.send({ t: 'omk', to });
    for (const k of [undefined, 5, 'x', 'more', 'quit', 'bye', 'unsee', 'put']) C.send({ t: 'omkp', k });
    for (const id of [undefined, 5, 'zzz', C.id]) C.send({ t: 'omkp', k: 'see', id });
    C.send({ t: 'omka', from: 'zzz', ok: true });
    C.send({ t: 'pl' });
    await C.wait('pl');
  });
} finally {
  await dev.close();
}
console.log(bad ? `${bad}개 실패` : '모두 통과');
process.exit(bad ? 1 : 0);
