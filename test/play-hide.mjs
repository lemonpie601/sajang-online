// 숨바꼭질 서버 시험: node test/play-hide.mjs  (시간을 12분의 1로 줄여서 돈다)
import assert from 'node:assert/strict';
import { devServer, sleep } from './dev.mjs';

const PORT = Number(process.env.SMOKE_PORT) || 8831;
const FAST = 12;
const REST = 15_000 / FAST + 80;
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
  const r = await fetch(`${dev.base}/api/join`, { method: 'POST', body: f, headers: { 'cf-connecting-ip': `10.2.0.${n += 1}` } });
  const { token, profile } = await r.json();
  return link({ token, id: profile.id, name }, pos);
}

async function link(who, pos = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  const c = { token: who.token, id: who.id, name: who.name, ws, inbox: [], at: [], seen: [] }; // seen: CCTV 로 온 것
  ws.addEventListener('message', (e) => {
    if (e.data === 'pong') return;
    for (const m of [JSON.parse(e.data)].flat()) {
      if (m.t === 'cam' || m.t === 'moves') c.seen.push(m);
      if (m.t !== 'hide' && m.t !== 'pl' && m.t !== 'welcome') continue;
      c.inbox.push(m);
      c.at.push([Date.now(), m]);
    }
  });
  c.send = (m) => ws.send(JSON.stringify(m));
  c.say = (k) => c.send({ t: 'hide', k });
  c.take = (o) => c.send({ t: 'hidec', id: o.id });
  c.to = (f, x, y = 1000, z = 0) => c.send({ t: 'floor', f, x, y, z });
  c.wait = async (match, ms = 3000) => {
    const ok = typeof match === 'string' ? (m) => m.t === 'hide' && m.k === match : match;
    for (const end = Date.now() + ms; Date.now() < end; await sleep(10)) {
      const i = c.inbox.findIndex(ok);
      if (i >= 0) return c.inbox.splice(i, 1)[0];
    }
    throw new Error(`${c.name}: ${match} 가 오지 않음: ${JSON.stringify(c.inbox).slice(0, 500)}`);
  };
  c.phase = (ph, ms) => c.wait((m) => m.t === 'hide' && m.k === 'me' && m.ph === ph, ms);
  c.none = async (match, ms = 250) => {
    await sleep(ms);
    assert.deepEqual(c.inbox.filter((m) => m.t === 'hide' && match(m)), [], `${c.name} 에게 오면 안 됨`);
  };
  await new Promise((ok, no) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', no, { once: true }); });
  c.send({ t: 'hello', token: who.token, f: '2F', x: 1000, y: 1000, b: 1, g: 1, ...pos });
  await c.wait((m) => m.t === 'welcome');
  return c;
}

try {
  await dev.start(['ADMIN_KEY:test-admin-key', `HIDE_FAST:${FAST}`]);
  const A = await enter('가온');
  const B = await enter('나래');
  const C = await enter('다솜');
  const D = await enter('라온');
  const E = await enter('마루');
  const T = await enter('예비', { f: '1F' }, { rank: 'trainee', dept: 'trainee', gen: '예비' });
  const all = [A, B, C, D, E, T];
  const by = (id) => all.find((c) => c.id === id);
  const back = async (c, pos) => { const k = all.indexOf(c); all[k] = await link(c, pos); all[k].send({ t: 'pl' }); return all[k]; };
  const hush = () => { for (const c of all) { c.inbox.length = 0; c.at.length = 0; } };
  const calm = async () => { await sleep(REST); hush(); };
  // host 가 부르고 rest 가 끼어 바로 시작한다. 숨기 시작한 때의 {it, hid} 를 준다
  const begin = async (host, ...rest) => {
    host.say('open');
    await host.phase('open');
    for (const c of rest) { await c.wait('on'); c.say('in'); await c.phase('open'); }
    host.say('go');
    const m = await host.phase('hide');
    for (const c of rest) await c.phase('hide');
    return { it: by(m.it[0]), hid: m.who.filter((id) => !m.it.includes(id)).map(by), m };
  };

  await check('부르기: 모두에게 알리고, 인원은 1초에 한 번으로 묶는다', async () => {
    A.say('open');
    const me = await A.phase('open');
    assert.deepEqual([me.host, me.who, me.it], [A.id, [A.id], []]);
    for (const c of [B, C, D, E, T]) assert.deepEqual((({ k, ph, n: m }) => [k, ph, m])(await c.wait('on')), ['on', 'open', 1]);
    A.say('go');
    assert.equal((await A.wait('no')).why, 'few');
    B.say('in');
    assert.deepEqual((await B.phase('open')).who, [A.id, B.id]);
    C.say('open'); // 모으는 중에 부르면 끼는 것이 된다
    T.say('in');
    await C.phase('open');
    B.say('go'); // 부른 사원만 시작할 수 있다
    assert.equal((await E.wait('on')).n, 4);
    assert.equal((await A.phase('open')).who.length, 4);
    await E.none(() => true);
    const F = await enter('바다');
    F.send({ t: 'pl' });
    assert.equal((await F.wait((m) => m.t === 'pl')).hide.n, 4);
    F.ws.close();
  });

  await check('시작: 술래는 정식 사원, 숨는 동안에는 낄 수 있고 찾는 동안에는 못 낀다', async () => {
    A.say('go');
    const m = await A.phase('hide');
    assert.equal(m.it.length, 1);
    assert.notEqual(m.it[0], T.id);
    const on = await D.wait((q) => q.k === 'on' && q.ph === 'hide');
    assert.ok(on.then > on.ms);
    D.say('in');
    const late = await D.phase('hide');
    assert.ok(late.who.includes(D.id) && !late.it.includes(D.id));
    await by(m.it[0]).wait((q) => q.k === 'me' && q.who?.length === 5);
    by(m.it[0]).take(D);
    const s = await A.phase('seek', 5000);
    assert.equal(s.who.length, 5);
    E.say('in');
    assert.equal((await E.wait('no')).why, 'late');
    E.say('open');
    assert.equal((await E.wait('no')).why, 'late');
    assert.equal((await E.wait('on')).ph, 'hide');
    await E.none(() => true);
  });

  await check('잡기: 거리와 층과 높이를 서버가 재고, 잡히면 술래가 된다', async () => {
    hush();
    A.send({ t: 'pl' });
    const { hide } = await A.wait((m) => m.t === 'pl');
    const it = by(hide.it[0]);
    const hid = hide.who.filter((id) => id !== it.id).map(by);
    const h = hid.find((c) => c !== T);
    it.to('2F', 1000);
    for (const [f, x, y, z] of [['2F', 1221, 1000, 0], ['3F', 1000, 1000, 0], ['2F', 1100, 1000, 121]]) {
      h.to(f, x, y, z);
      await sleep(60);
      it.take(h);
      assert.equal((await it.wait('no')).why, 'far');
    }
    for (const id of [it.id, E.id, 'zzz', 5, null, {}, ['a']]) it.send({ t: 'hidec', id });
    await sleep(4100); // 너무 잦은 잡기는 버려진다
    h.take(it); // 술래가 아니면 잡지 못한다
    E.take(h);
    await A.none((m) => m.k === 'got');
    h.to('2F', 1150, 1150, 60);
    await sleep(60);
    it.take(h);
    for (const c of [it, ...hid]) assert.deepEqual((({ id, by: w }) => [id, w])(await c.wait('got')), [h.id, it.id]);
    await E.none(() => true, 50);
    for (const c of hid.filter((q) => q !== h)) { c.to('1F', 3000); }
    h.to('1F', 3000);
    await sleep(60);
    for (const c of hid.filter((q) => q !== h)) h.take(c);
    const end = await T.wait('end');
    assert.deepEqual([end.why, end.win, end.got], ['all', [], [[h.id, 3], [it.id, 1]]]);
    assert.deepEqual(await E.wait('end'), { t: 'hide', k: 'end' });
  });

  await check('판이 끝난 뒤에는 쉬고, 한 사람이 자주 부르지 못한다', async () => {
    B.say('open');
    const no = await B.wait('no');
    assert.equal(no.why, 'rest');
    assert.ok(no.ms > 0 && no.ms <= 15_000 / FAST);
    await calm();
    B.say('open');
    await B.phase('open');
    B.say('off'); // 혼자 있다가 빠지면 접는다
    assert.deepEqual(await E.wait('end'), { t: 'hide', k: 'end' });
    await calm();
    B.say('open');
    assert.equal((await B.wait('no')).why, 'often');
    await E.none(() => true);
  });

  await check('끝까지 숨기: 20초마다 시간을, 끝 무렵에는 술래에게만 층마다 몇 명인지', async () => {
    const { it, hid } = await begin(C, D, E);
    hid[0].to('1F', 5000);
    hid[1].to('RF', 5000);
    await it.phase('seek', 5000);
    const end = await hid[0].wait('end', 17_000);
    assert.deepEqual([end.why, new Set(end.win), end.got], ['time', new Set(hid.map((c) => c.id)), [[it.id, 0]]]);
    const beats = it.at.filter(([, m]) => m.k === 'at').map(([, m]) => m);
    assert.ok(beats.length >= 7 && beats.length <= 9, `알림 ${beats.length}번`);
    assert.deepEqual(beats.filter((m) => m.fl).map((m) => m.fl), Array(3).fill({ '1F': 1, RF: 1 }).slice(0, beats.filter((m) => m.fl).length));
    assert.ok(beats.some((m) => m.fl) && beats.every((m) => !m.fl || m.ms <= 60_000 / FAST));
    assert.ok(hid[0].inbox.every((m) => !m.fl));
    assert.deepEqual(A.at.map(([, m]) => m.ph || m.k).filter((v, i, l) => v !== l[i - 1]), ['open', 'hide', 'end']); // 안 낀 사원
  });

  await check('끊김: 돌아오면 잇고, 안 오면 빠지고, 술래가 없으면 새로 뽑는다', async () => {
    await calm();
    const { it, hid } = await begin(D, A, T);
    const h = hid.find((c) => c !== T);
    const k = all.indexOf(h);
    h.ws.close();
    await sleep(300);
    await back(h);
    const s = (await all[k].wait((m) => m.t === 'pl')).hide;
    assert.deepEqual([s.k, s.ph, s.it, s.who.length], ['me', 'hide', [it.id], 3]);
    it.ws.close();
    const next = await T.wait((m) => m.k === 'me' && !m.it.includes(it.id), 5000);
    assert.deepEqual(next.it, [h.id]); // 예비사원이 아니라 남은 정식 사원
    const gone = await back(it);
    assert.equal((await gone.wait((m) => m.t === 'pl')).hide.k, 'on');
    all[k].ws.close();
    const end = await T.wait('end', 5000);
    assert.deepEqual([end.why, end.win], ['few', []]);
    all[k] = await link(h);
  });

  await check('빠지기: 술래가 빠지면 다시 뽑고, 다시 끼지 못하고, 혼자 남으면 끝', async () => {
    await calm();
    const { it, hid } = await begin(E, B, C);
    it.say('off');
    const next = await hid[0].wait((m) => m.k === 'me' && m.who.length === 2);
    assert.equal(next.it.length, 1);
    assert.ok(hid.map((c) => c.id).includes(next.it[0]));
    it.say('in');
    assert.equal((await it.wait('no')).why, 'late');
    hid[1].say('off');
    assert.equal((await hid[0].wait('end')).why, 'few');
    assert.deepEqual(await it.wait('end'), { t: 'hide', k: 'end' });
  });

  await check('모집: 부른 사원이 빠지면 다음 사원이 잇고, 혼자면 시간이 다 되어 접는다', async () => {
    await calm();
    const P = all[0];
    P.say('open');
    await P.phase('open');
    B.say('in');
    await B.phase('open');
    P.say('off');
    assert.equal((await B.wait((m) => m.k === 'me' && m.host === B.id)).who.length, 1);
    assert.equal((await B.wait('end', 5000)).why, 'few');
    await P.wait('end');
  });

  await check('예비사원뿐이면 예비사원도 술래가 된다. 엉터리 값은 버린다', async () => {
    const U = await enter('새싹', { f: '1F' }, { rank: 'trainee', dept: 'trainee', gen: '예비' });
    all.push(U);
    await calm();
    for (const k of [5, null, {}, 'x', 'constructor']) U.send({ t: 'hide', k });
    await U.none(() => true);
    await sleep(4900);
    T.send({ t: 'hide', k: 'open', ms: 1, fast: 9999 });
    const m = await T.phase('open');
    assert.ok(m.ms > 40_000 / FAST - 200);
    await U.wait('on');
    U.say('in');
    await U.phase('open');
    T.say('go');
    assert.equal((await T.phase('hide')).it.length, 1);
    T.say('off');
    await U.wait('end');
  });

  await check('CCTV: 술래는 못 본다. 보고 있었어도 꺼지고, 잡힌 때부터도 막히고, 끝나면 다시 된다', async () => {
    await calm();
    const W = await enter('위층', { f: '3F' });
    const l = [await enter('하나'), await enter('두리'), await enter('세찬')];
    all.push(W, ...l);
    const look = async (c) => {
      c.seen.length = 0;
      c.send({ t: 'cam', f: '3F' });
      await sleep(200);
      return c.seen.some((m) => m.t === 'cam');
    };
    let x = 2000;
    const sees = async (...who) => {
      for (const c of who) c.seen.length = 0;
      W.send({ t: 'move', x: x += 10, y: 1000, z: 0, h: 0, a: 1 });
      await sleep(300);
      return who.map((c) => c.seen.some((m) => m.t === 'moves' && m.l.some(([id]) => id === W.id)));
    };
    for (const c of l) assert.equal(await look(c), true);
    assert.deepEqual(await sees(...l), [true, true, true]);
    const { it, hid } = await begin(...l);
    assert.deepEqual(await sees(it, ...hid), [false, true, true]);
    assert.deepEqual([await look(it), await look(hid[0])], [false, true]);
    await it.phase('seek', 5000);
    it.take(hid[0]);
    await hid[0].wait('got');
    assert.deepEqual(await sees(it, ...hid), [false, false, true]);
    assert.deepEqual([await look(hid[0]), await look(hid[1])], [false, true]);
    it.take(hid[1]);
    assert.equal((await it.wait('end')).why, 'all');
    for (const c of l) assert.equal(await look(c), true);
    assert.deepEqual(await sees(...l), [true, true, true]);
    await calm();
  });

  await check('열둘이면 술래 둘', async () => {
    const more = [];
    for (let i = 0; i < 9; i += 1) more.push(await enter(`사원${'가나다라마바사아자'[i]}`));
    all.push(...more);
    await calm();
    const [host, ...rest] = more;
    host.say('open');
    await host.phase('open');
    for (const c of [...rest, ...all.slice(2, 5)]) c.say('in'); // 다시 이어진 사원이 있어서 all 에서 꺼낸다
    await sleep(1200);
    const sizes = B.at.filter(([, m]) => m.k === 'on').map(([, m]) => m.n);
    assert.deepEqual(sizes, [1, 12]);
    host.say('go');
    const m = await host.phase('hide');
    assert.deepEqual([m.who.length, new Set(m.it).size], [12, 2]);
  });
} finally {
  await dev.close();
}
console.log(bad ? `${bad}개 실패` : '모두 통과');
process.exit(bad ? 1 : 0);
