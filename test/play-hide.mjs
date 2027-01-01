// 물건 숨바꼭질 서버 시험: node test/play-hide.mjs (ONLY=이름의 일부)
import assert from 'node:assert/strict';
import { devServer, sleep } from './dev.mjs';
import { FORMS } from '../public/js/play/forms.js';
import { groundOf } from '../public/js/play/ground.js';
import { STANDS } from '../src/play/stands.js';

const PORT = Number(process.env.SMOKE_PORT) || 8831;
const FAST = 20; // 모으기 2초, 숨기 2초, 찾기 9초, 공짜 1.5초, 쉬기 0.75초
const dev = await devServer(PORT);
let bad = 0;
let n = 0;
const check = async (name, fn) => {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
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
  const r = await fetch(`${dev.base}/api/join`, { method: 'POST', body: f, headers: { 'cf-connecting-ip': `10.2.${(n / 200) | 0}.${(n += 1) % 250}` } });
  const { token, profile } = await r.json();
  return link({ token, id: profile.id, name }, pos);
}

async function link(who, pos = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  const c = { token: who.token, id: who.id, name: who.name, ws, inbox: [], log: [], things: new Map(), who: new Map(), me: null, you: null };
  ws.addEventListener('message', (e) => {
    if (e.data === 'pong') return;
    for (const m of [JSON.parse(e.data)].flat()) {
      c.inbox.push(m);
      c.log.push(m);
      if (m.t === 'hidep') {
        if (m.all) c.things.clear();
        for (const k of m.x || []) c.things.delete(k);
        for (const q of m.l || []) c.things.set(q[0], q);
        for (const q of m.m || []) { const t = c.things.get(q[0]); if (t) c.things.set(q[0], [t[0], t[1], ...q.slice(1)]); }
        if (m.who) c.who = new Map(m.who);
      }
      if (m.t === 'hide' && m.k === 'me') c.me = m;
      if (m.t === 'hide' && m.k === 'you') c.you = m;
      if (m.t === 'hide' && m.k === 'end') c.you = null;
    }
  });
  c.send = (m) => ws.send(JSON.stringify(m));
  c.say = (k, more) => c.send({ t: 'hide', k, ...more });
  c.move = (x, y, z = 0, h = 0) => c.send({ t: 'move', x, y, z, h, a: 1 });
  c.wait = async (match, ms = 4000) => {
    const ok = typeof match === 'string' ? (m) => m.t === 'hide' && m.k === match : match;
    for (const end = Date.now() + ms; Date.now() < end; await sleep(10)) {
      const i = c.inbox.findIndex(ok);
      if (i >= 0) return c.inbox.splice(i, 1)[0];
    }
    throw new Error(`${c.name}: ${match} 가 오지 않음: ${JSON.stringify(c.inbox).slice(-500)}`);
  };
  c.phase = (ph, ms) => c.wait((m) => m.t === 'hide' && m.k === 'me' && m.ph === ph, ms);
  c.none = async (match, ms = 250) => { await sleep(ms); assert.deepEqual(c.inbox.filter(match), [], `${c.name} 에게 오면 안 됨`); };
  await new Promise((ok, no) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', no, { once: true }); });
  c.send({ t: 'hello', token: who.token, f: '2F', x: 4000, y: 4450, b: 1, g: 1, ...pos });
  c.hi = await c.wait((m) => m.t === 'welcome');
  return c;
}

const REST = 900;
const spots = (f) => groundOf(f).spawn;
const quiet = (all) => { for (const c of all) { c.inbox.length = 0; c.log.length = 0; } };

try {
  await dev.start(['ADMIN_KEY:test-admin-key', `HIDE_FAST:${FAST}`]);
  const A = await enter('가온'); const B = await enter('나래'); const C = await enter('다솜'); const D = await enter('라온');
  const T = await enter('수습', { f: '1F' }, { rank: 'trainee' });
  const X = await enter('구경꾼'); // 끼지 않는 사원
  const all = [A, B, C, D];
  const round = async (players, f = '2F') => { // 모두 모아 바로 시작하고 [술래들, 숨은 사원들]
    await sleep(REST);
    quiet([...all, T, X]);
    players[0].say('open', { f });
    const caller = players[0];
    await caller.phase('open');
    for (const p of players.slice(1)) { p.say('in'); await p.phase('open'); }
    caller.say('go');
    for (const p of players) await p.phase('hide');
    await sleep(200);
    const it = new Set(players[0].me.it.map(([id]) => id));
    return [players.filter((p) => it.has(p.id)), players.filter((p) => !it.has(p.id))];
  };
  let turn = 0;
  const caller = () => { turn += 1; return [...all.slice(turn % 4), ...all.slice(0, turn % 4)]; }; // 한 사람이 2분에 한 번만 부를 수 있어서 돌아가며 부른다

  await check('부르기: 층을 고르고, 예비사원은 1층 판에만 낀다', async () => {
    T.say('open', { f: '2F' });
    assert.equal((await T.wait('no')).why, 'floor');
    A.say('open', { f: '2F' });
    assert.equal((await A.phase('open')).f, '2F');
    assert.equal((await X.wait('on')).f, '2F');
    T.say('in');
    assert.equal((await T.wait('no')).why, 'floor');
    A.say('go');
    assert.equal((await A.wait('no')).why, 'few');
    A.say('off');
    await X.wait('end');
  });

  await check('숨는 동안: 술래에게는 숨는 사원의 자리도 물건도 가지 않는다', async () => {
    const [[S], hid] = await round(caller());
    assert.equal(hid.length, 3);
    for (const p of hid) {
      assert.equal(p.you.deal.length, 4);
      assert.equal(new Set(p.you.deal.map((i) => FORMS['2F'][i][1])).size, 4);
      assert.ok(p.things.has(p.you.n));
      assert.equal(p.who.get(p.you.n), p.id);
      assert.equal(p.who.size, 3);
    }
    const extra = S.things.size;
    assert.ok(extra >= 6, `서버가 놓은 물건 ${extra}`);
    assert.equal(hid[0].things.size, extra + 3);
    const [x, y] = spots('2F')[6];
    hid[0].move(x, y, 0, 90);
    hid[0].send({ t: 'pose', a: 'joy' });
    hid[0].send({ t: 'chat', m: '여기 숨었다', r: 'all' });
    await hid[1].wait((m) => m.t === 'chat' && m.id === hid[0].id);
    await hid[1].wait((m) => m.t === 'hidep' && m.m?.[0][0] === hid[0].you.n && m.m[0][1] === x && m.m[0][4] === 90);
    await sleep(200);
    const ids = new Set(hid.map((p) => p.id));
    for (const c of [S, X]) {
      for (const m of c.log) {
        if (m.t === 'floor' && ids.has(m.id)) assert.deepEqual([m.f, m.x, m.y], ['HIDE', 0, 0]);
        assert.ok(!(m.t === 'moves' && m.l.some((q) => ids.has(q[0]))), '움직임이 샘');
        assert.ok(!((m.t === 'pose' || m.t === 'chat') && ids.has(m.id)), `${m.t} 가 샘`);
        assert.ok(!(m.t === 'hidep' && (m.who || m.m)), '물건 소식이 샘');
      }
      assert.equal(c.things.size, extra);
    }
    // 술래의 움직임과 말은 숨은 사원에게 간다
    S.move(x + 100, y);
    await hid[2].wait((m) => m.t === 'moves' && m.l.some((q) => q[0] === S.id));
    S.send({ t: 'chat', m: '어디 있지', r: 'floor' });
    await hid[2].wait((m) => m.t === 'chat' && m.id === S.id);
    // 나중에 들어온 사람의 접속 인사에도 자리가 없다
    const L = await enter('지각');
    for (const p of L.hi.people) if (ids.has(p.id)) assert.deepEqual([p.f, p.x, p.y], ['HIDE', 0, 0]);
    L.send({ t: 'pl' });
    const pl = await L.wait((m) => m.t === 'pl');
    assert.equal(pl.hide.k, 'on');
    assert.equal(pl.hide.l.length, extra);
    L.ws.close();
    // 찾기가 시작되면 번호가 모두 바뀌고, 누구인지는 여전히 모른다
    const before = new Set(hid[0].things.keys());
    await S.phase('seek');
    await sleep(200);
    assert.equal(S.things.size, extra + 3);
    assert.ok([...S.things.keys()].filter((k) => before.has(k)).length <= 1);
    assert.equal(S.who.size, 0);
    assert.ok(hid.every((p) => S.things.has(p.you.n) && p.who.get(p.you.n) === p.id));
    for (const p of [...hid, S]) p.say('off');
    await sleep(200);
    for (const p of hid) assert.ok(X.log.some((m) => m.t === 'floor' && m.id === p.id && m.f === '2F'), '판이 끝나면 다시 보인다');
  });

  await check('변신과 고정: 고르기, 문 앞과 벽 속, 고정하면 안 움직임, 찾는 동안 한 번 바꾸기', async () => {
    const [[S], [P, Q]] = await round(caller());
    P.send({ t: 'hidef', i: 2 });
    await sleep(150);
    assert.equal(P.you.o, P.you.deal[2]);
    for (const i of [4, 1.5, '1']) P.send({ t: 'hidef', i });
    P.send({ t: 'hidel', on: 1, x: 2305, y: 2000, z: 0, h: 0 });
    assert.equal((await P.wait('no')).why, 'wall');
    const G = groundOf('2F'); let door = null;
    for (let y = 2800; y < 5200 && !door; y += 20) for (let x = 2400; x < 5600; x += 20) if (G.ok(x, y) && G.door(x, y)) { door = [x, y]; break; }
    P.send({ t: 'hidel', on: 1, x: door[0], y: door[1], z: 0, h: 0 });
    assert.equal((await P.wait('no')).why, 'door');
    const [x, y] = spots('2F')[9];
    P.send({ t: 'hidel', on: 1, x, y, z: 40, h: 180 });
    await sleep(150);
    assert.equal(P.you.lock, 1);
    P.move(x + 300, y);
    await S.phase('seek');
    await sleep(200);
    assert.deepEqual(S.things.get(P.you.n).slice(2), [x, y, 40, 180]);
    P.send({ t: 'hidef', i: 1 }); // 찾는 동안에는 새로 받아야 고를 수 있다
    await sleep(100);
    assert.equal(P.you.deal.length, 0);
    const was = P.you;
    P.send({ t: 'hidef', k: 'deal' });
    await sleep(150);
    assert.equal(P.you.deal.length, 4);
    assert.ok(!P.you.deal.includes(was.o));
    P.send({ t: 'hidef', i: 3 });
    await sleep(200);
    assert.notEqual(P.you.n, was.n);
    assert.ok(!S.things.has(was.n) && S.things.has(P.you.n));
    assert.equal(P.you.swap, 0);
    P.send({ t: 'hidef', k: 'deal' });
    await sleep(100);
    assert.equal(P.you.deal.length, 0);
    P.send({ t: 'hidef', k: 'copy', o: was.o }); // 바꾸기를 이미 썼다
    await sleep(100);
    assert.notEqual(P.you.o, was.o);
    const q0 = Q.you;
    for (const o of [99, -1, 1.5, '2', q0.o]) Q.send({ t: 'hidef', k: 'copy', o });
    await sleep(100);
    assert.equal(Q.you.n, q0.n);
    Q.send({ t: 'hidef', k: 'copy', o: (q0.o + 1) % FORMS['2F'].length }); // 옆의 물건 따라 하기
    await sleep(150);
    assert.deepEqual([Q.you.o, Q.you.swap], [(q0.o + 1) % FORMS['2F'].length, 0]);
    assert.ok(!S.things.has(q0.n) && S.things.has(Q.you.n));
    S.inbox.length = 0;
    for (const p of [P, P, S]) p.say('taunt'); // 쉬는 시간과 술래의 도발은 무시한다
    const tau = (await S.wait((m) => m.t === 'hidep' && m.tau)).tau;
    assert.deepEqual(tau.slice(0, 2), P.things.get(P.you.n).slice(2, 4));
    await S.none((m) => m.t === 'hidep' && m.tau);
    Q.move(9999, 10); // 갈 수 없는 자리는 무시한다
    await sleep(200);
    assert.ok(G.ok(...S.things.get(Q.you.n).slice(2, 4)));
    for (const p of all) p.say('off');
  });

  await check('찌르기: 놓인 물건과 진짜 물건은 목숨이 깎이고, 먼 것은 안 되고, 맞으면 잡힌다', async () => {
    const [[S], hid] = await round(caller());
    const at = spots('2F');
    hid.forEach((p, i) => p.move(at[20 + i * 8][0], at[20 + i * 8][1]));
    S.send({ t: 'hidec', o: 1 }); // 아직 숨는 중
    await S.phase('seek');
    await sleep(200);
    assert.equal(S.me.it[0][1], 5);
    S.send({ t: 'hidec', o: 1 });
    assert.equal((await S.wait('miss')).hp, 4);
    const real = new Set(hid.map((p) => p.you.n));
    const decoy = [...S.things.values()].find((q) => !real.has(q[0]));
    await sleep(520);
    const far = [...S.things.values()].find((q) => Math.hypot(q[2] - 2400, q[3] - 2100) > 900);
    S.move(2400, 2100);
    S.send({ t: 'hidec', n: far[0] });
    assert.equal((await S.wait('no')).why, 'far');
    S.move(decoy[2], decoy[3] + 60);
    S.send({ t: 'hidec', n: decoy[0] });
    const m = await S.wait('miss');
    assert.equal(m.hp, 3);
    assert.equal((await hid[0].wait((q) => q.t === 'hide' && q.k === 'miss' && q.hp === 3)).id, S.id);
    for (const p of [hid[0], X]) p.send({ t: 'hidec', n: decoy[0] }); // 술래가 아니다
    await sleep(520);
    const t = S.things.get(hid[0].you.n);
    S.move(t[2] + 80, t[3]);
    S.send({ t: 'hidec', n: t[0] });
    S.send({ t: 'hidec', o: 1 }); // 너무 빨리 두 번
    const got = await S.wait('got');
    assert.deepEqual([got.id, got.by, got.hp], [hid[0].id, S.id, 4]);
    await sleep(250);
    assert.ok(!S.things.has(t[0]));
    assert.ok(!S.log.some((q) => q.t === 'floor' && q.id === hid[0].id && q.f === '2F'), '잡힌 사원도 구경하는 동안 안 보인다');
    hid[0].send({ t: 'chat', m: '저기 있어', r: 'floor' });
    await S.none((q) => q.t === 'chat' && q.id === hid[0].id);
    assert.equal(hid[0].who.size, 2);
    for (const p of hid.slice(1)) { await sleep(520); const q = S.things.get(p.you.n); S.move(q[2] + 50, q[3]); S.send({ t: 'hidec', n: q[0] }); await S.wait('got'); }
    const end = await S.wait('end');
    assert.equal(end.why, 'all');
    assert.deepEqual(end.got, [[S.id, 3]]);
    await sleep(200);
    for (const p of hid) assert.ok(S.log.some((q) => q.t === 'floor' && q.id === p.id && q.f === '2F'));
  });

  await check('목숨: 다 쓴 술래는 구경하고, 술래가 없어지면 숨은 쪽이 이긴다. 막판에는 안 깎인다', async () => {
    let [[S], hid] = await round(caller());
    await S.phase('seek');
    for (let i = 0; i < 5; i += 1) { await sleep(510); S.send({ t: 'hidec', o: 1 }); }
    const end = await hid[0].wait('end');
    assert.equal(end.why, 'dead');
    assert.equal(end.win.length, 3);
    assert.ok(end.win.every(([id, o]) => hid.some((p) => p.id === id) && FORMS['2F'][o]));
    [[S], hid] = await round(caller(), '3F');
    await S.phase('seek');
    S.send({ t: 'floor', f: '3F', x: 4000, y: 4450, z: 0 });
    await sleep(9000 - 1500 + 300);
    S.send({ t: 'hidec', o: 1 });
    const m = await S.wait('miss');
    assert.deepEqual([m.hp, m.free], [5, 1]);
    assert.equal((await S.wait('end')).why, 'time');
  });

  await check('끊김과 빠지기: 다시 와도 숨어 있고, 층을 떠나면 빠지고, 술래가 빠지면 새로 뽑는다', async () => {
    const [[S], hid] = await round(caller());
    const P = hid[0];
    P.ws.close();
    await sleep(200);
    X.log.length = 0;
    const P2 = await link(P);
    P2.send({ t: 'pl' });
    const s = (await P2.wait((m) => m.t === 'pl')).hide;
    assert.equal(s.k, 'me');
    assert.equal(s.you.deal.length, 4);
    assert.ok(s.p.some(([, id]) => id === P.id));
    assert.ok(!X.log.some((m) => m.t === 'join' && m.p.id === P.id && m.p.f !== 'HIDE'));
    all[all.indexOf(P)] = P2;
    await sleep(100);
    hid[1].send({ t: 'floor', f: '3F', x: 3000, y: 4500, z: 0 });
    await sleep(200);
    assert.ok(X.log.some((m) => m.t === 'floor' && m.id === hid[1].id && m.f === '3F'));
    hid[1].say('in');
    assert.equal((await hid[1].wait('no')).why, 'away');
    assert.equal((await hid[1].wait('no')).why, 'late');
    hid[1].send({ t: 'floor', f: '2F', x: 4000, y: 4450, z: 0 });
    S.say('off');
    const [[now]] = (await P2.wait((m) => m.t === 'hide' && m.k === 'me' && m.it.length === 1 && m.it[0][0] !== S.id)).it.map((q) => [q]);
    assert.ok([P.id, hid[2].id].includes(now[0]));
    for (const p of [P2, hid[2]]) p.say('off');
    await sleep(100);
  });

  await check('서버가 놓는 자리와 물건: 걸을 수 있는 곳이고, 문 앞이 아니고, 폭에 맞는다', async () => {
    for (const [f, l] of Object.entries(STANDS)) {
      assert.ok(l.length >= 6, `${f} 자리 ${l.length}`);
      for (const [x, y, deg, half] of l) {
        const r = deg * Math.PI / 180; const G = groundOf(f);
        assert.ok(G.ok(x + Math.sin(r) * 45, y + Math.cos(r) * 45) && !G.door(x + Math.sin(r) * 45, y + Math.cos(r) * 45), `${f} ${x},${y}`);
        assert.ok(FORMS[f].some((q) => q[3] * 50 <= half));
      }
    }
  });

  await check('1층: 게이트 안쪽과 바깥 로비가 이어져 있고, 게이트 앞에는 설 수 없다', async () => {
    const G = groundOf('1F');
    const px = (x, y) => [4000 + (x - 919) * 3400 / 1182, 4000 + (y - 534.5) * 3400 / 1182]; // 도면의 점을 서버의 cm 로
    for (const at of [[862, 800], [862, 1100], [1176, 1120]]) assert.ok(G.ok(...px(...at)) && !G.door(...px(...at)), `${at}`);
    for (const at of [[862, 916], [700, 930], [1010, 900], [862, 1250]]) assert.ok(G.door(...px(...at)), `${at}`);
    for (const at of [[862, 1300], [400, 1100], [862, 540]]) assert.ok(!G.ok(...px(...at)), `${at}`);
  });

  await check('마흔 명: 술래 여섯, 나머지는 모두 물건', async () => {
    await sleep(REST);
    const crowd = [];
    for (let i = 0; i < 41; i += 8) crowd.push(...await Promise.all(Array.from({ length: Math.min(8, 41 - i) }, (_, k) => enter(`손님${i + k}`, { f: k % 3 ? '2F' : '1F' }))));
    crowd[0].say('open', { f: '2F' });
    await crowd[0].phase('open');
    for (const p of crowd.slice(1)) p.say('in');
    await crowd[40].wait((m) => m.t === 'hide' && (m.k === 'no' || m.k === 'me'));
    assert.equal(crowd.flatMap((p) => p.log).filter((m) => m.t === 'hide' && m.k === 'no' && m.why === 'full').length, 1);
    await sleep(200);
    crowd[0].say('go');
    await sleep(600);
    const on = crowd.filter((p) => p.me?.ph === 'hide');
    const it = on.filter((p) => p.me.it.some(([id]) => id === p.id));
    assert.equal(it.length, 6);
    const hid = on.filter((p) => p.you);
    for (const p of it) p.send({ t: 'floor', f: '2F', x: 4000, y: 4450, z: 0 }); // 화면이 그 층으로 데려간다
    assert.equal(hid.length, 34);
    const at = spots('2F');
    for (let k = 0; k < 8; k += 1) { hid.forEach((p, i) => p.move(at[(i * 3 + k) % at.length][0], at[(i * 3 + k) % at.length][1], 0, k * 40)); await sleep(110); }
    await it[0].phase('seek', 5000);
    await sleep(300);
    assert.equal(it[0].things.size, 34 + STANDS['2F'].length);
    const bytes = it[0].log.filter((m) => m.t === 'hidep').reduce((a, m) => a + JSON.stringify(m).length, 0);
    console.log(`     술래 한 명이 받은 물건 소식 ${bytes}바이트`);
    for (const p of crowd) p.ws.close();
    await sleep(1400);
  });
} finally {
  await dev.stop();
}
console.log(bad ? `실패 ${bad}` : '모두 통과');
process.exitCode = bad ? 1 : 0;
