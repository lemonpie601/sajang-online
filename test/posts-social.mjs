// 사내게시판 하트·댓글 서버 시험: node test/posts-social.mjs
import assert from 'node:assert/strict';
import { devServer, sleep } from './dev.mjs';

const PORT = Number(process.env.SMOKE_PORT) || 8823;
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
  const ip = `10.11.0.${n += 1}`;
  const r = await fetch(`${dev.base}/api/join`, { method: 'POST', body: f, headers: { 'cf-connecting-ip': ip } });
  const { token, profile } = await r.json();
  return { token, id: profile.id, ip };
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
  c.none = async (t, match = () => true, ms = 250) => {
    await sleep(ms);
    assert.equal(c.inbox.filter((m) => m.t === t && match(m)).length, 0, `'${t}' 가 오면 안 됨`);
  };
  await new Promise((ok, no) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', no, { once: true }); });
  c.send({ t: 'hello', token: who.token, f: '1F', x: 1000, y: 1000, b: 1, g: 1 });
  await c.wait('welcome');
  return c;
}

try {
  await dev.start([`ADMIN_KEY:${ADMIN}`]);
  const A = await hire('작성자', 'staff');
  const B = await hire('예비사원', 'trainee');
  const C = await hire('동료', 'staff');
  let a = await enter(A), b = await enter(B), c = await enter(C);

  a.send({ t: 'post', k: '간식 공지', m: '3층에 쿠키 있어요', q: 1 });
  const post = (await a.wait('post', (m) => m.q === 1)).p;
  await b.wait('post');
  await c.wait('post');

  await check('새 글에는 lk/cm/me 필드가 생략되어 기존 형식과 호환된다', () => {
    assert.equal(post.lk, undefined);
    assert.equal(post.cm, undefined);
    assert.equal(post.me, undefined);
  });

  await check('정식 사원과 예비사원 모두 하트를 누르고 취소할 수 있으며 실시간으로 동기화된다', async () => {
    b.send({ t: 'plike', id: post.id });
    assert.deepEqual(await b.wait('plike'), { t: 'plike', id: post.id, lk: 1, me: 1 });
    assert.deepEqual(await a.wait('plike'), { t: 'plike', id: post.id, lk: 1 });
    assert.deepEqual(await c.wait('plike'), { t: 'plike', id: post.id, lk: 1 });

    a.send({ t: 'plike', id: post.id });
    assert.deepEqual(await a.wait('plike'), { t: 'plike', id: post.id, lk: 2, me: 1 });
    assert.deepEqual(await b.wait('plike'), { t: 'plike', id: post.id, lk: 2 });

    b.send({ t: 'posts' });
    const pb = (await b.wait('posts')).list.find((x) => x.id === post.id);
    assert.equal(pb.lk, 2);
    assert.equal(pb.me, 1);

    c.send({ t: 'posts' });
    const pc = (await c.wait('posts')).list.find((x) => x.id === post.id);
    assert.equal(pc.lk, 2);
    assert.equal(pc.me, undefined);

    // 취소
    b.send({ t: 'plike', id: post.id });
    assert.deepEqual(await b.wait('plike'), { t: 'plike', id: post.id, lk: 1, me: 0 });
    assert.deepEqual(await a.wait('plike'), { t: 'plike', id: post.id, lk: 1 });
  });

  let cmtB, cmtC;
  await check('댓글 작성, 5초 제한, 목록 조회, 실시간 전파', async () => {
    b.send({ t: 'pcmt', id: post.id, m: '잘 먹겠습니다!\n감사해요', q: 11 });
    const resB = await b.wait('pcmt', (m) => m.q === 11);
    assert.equal(resB.cm, 1);
    assert.equal(resB.c.m, '잘 먹겠습니다!\n감사해요');
    assert.equal(resB.c.by, B.id);
    cmtB = resB.c;
    assert.equal((await a.wait('pcmt')).c.id, cmtB.id);

    // 5초 안에 또 쓰면 거절
    b.send({ t: 'pcmt', id: post.id, m: '연속 댓글', q: 12 });
    const err = await b.wait('error', (m) => m.code === 'pcmt' && m.q === 12);
    assert.match(err.message, /5초/);

    c.send({ t: 'pcmt', id: post.id, m: '저도 갈게요', q: 21 });
    cmtC = (await c.wait('pcmt', (m) => m.q === 21)).c;
    await a.wait('pcmt', (m) => m.c.id === cmtC.id);

    a.send({ t: 'pcmts', id: post.id });
    const list = (await a.wait('pcmts', (m) => m.id === post.id)).list;
    assert.deepEqual(list.map((x) => x.id), [cmtB.id, cmtC.id]);
  });

  await check('댓글 삭제 권한(본인 또는 글 작성자만)과 댓글 신고', async () => {
    // C가 B의 댓글 삭제 시도 -> 무시
    c.send({ t: 'unpcmt', id: cmtB.id });
    await a.none('unpcmt');

    // 댓글 신고 시 글 제목과 함께 [게시판 댓글] 사유 기록
    const rep = await fetch(`${dev.base}/api/report`, {
      method: 'POST',
      headers: { authorization: `Bearer ${C.token}`, 'content-type': 'application/json', 'cf-connecting-ip': C.ip },
      body: JSON.stringify({ id: B.id, post: post.id, comment: cmtB.id, reason: '도배' }),
    });
    assert.equal(rep.status, 200);
    const adm = await (await fetch(`${dev.base}/api/admin/list?filter=reported`, { headers: { 'x-admin-key': ADMIN } })).json();
    const reasons = adm.users.find((u) => u.id === B.id).reports.map((x) => x.reason);
    assert.deepEqual(reasons, ['[게시판 댓글 "간식 공지"] 도배']);

    // 글 작성자 A가 C의 댓글 삭제 -> 허용
    a.send({ t: 'unpcmt', id: cmtC.id });
    const delC = await b.wait('unpcmt', (m) => m.cid === cmtC.id);
    assert.equal(delC.cm, 1);
  });

  await check('서버를 다시 켜도 하트와 댓글이 유지되고, 가림·퇴사 시 정리된다', async () => {
    for (const x of [a, b, c]) x.ws.close();
    await dev.stop();
    await dev.start([`ADMIN_KEY:${ADMIN}`]);
    a = await enter(A); b = await enter(B); c = await enter(C);

    a.send({ t: 'posts' });
    const p = (await a.wait('posts')).list.find((x) => x.id === post.id);
    assert.deepEqual([p.lk, p.me, p.cm], [1, 1, 1]);

    a.send({ t: 'pcmts', id: post.id });
    assert.deepEqual((await a.wait('pcmts')).list.map((x) => x.id), [cmtB.id]);

    // B를 가리면 B의 댓글이 숨겨지고 방송된다
    await fetch(`${dev.base}/api/admin/action`, {
      method: 'POST',
      headers: { 'x-admin-key': ADMIN, 'content-type': 'application/json' },
      body: JSON.stringify({ id: B.id, action: 'hide' }),
    });
    const hid = await a.wait('unpcmt', (m) => m.cid === cmtB.id);
    assert.equal(hid.cm, 0);

    // B 복구 시 댓글 다시 보임
    await fetch(`${dev.base}/api/admin/action`, {
      method: 'POST',
      headers: { 'x-admin-key': ADMIN, 'content-type': 'application/json' },
      body: JSON.stringify({ id: B.id, action: 'restore' }),
    });
    a.send({ t: 'pcmts', id: post.id });
    assert.deepEqual((await a.wait('pcmts')).list.map((x) => x.id), [cmtB.id]);

    // B 탈퇴 시 댓글 영구 삭제
    await fetch(`${dev.base}/api/me`, { method: 'DELETE', headers: { authorization: `Bearer ${B.token}` } });
    const purged = await a.wait('unpcmt', (m) => m.cid === cmtB.id);
    assert.equal(purged.cm, 0);
  });

  for (const x of [a, b, c]) x.ws.close();
} finally {
  await dev.stop?.();
}
console.log(bad ? `${bad}개 실패` : '모두 통과');
process.exit(bad ? 1 : 0);
