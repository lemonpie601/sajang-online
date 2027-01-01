// 문자 단톡방 생성·대화·사진/동영상·초대·이름변경·나가기·재시작 시험: node test/group-texts.mjs
import assert from 'node:assert/strict';
import { devServer, sleep } from './dev.mjs';

const PORT = Number(process.env.SMOKE_PORT) || 8825;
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

function makeJpg(size = 800) {
  const b = new Uint8Array(size);
  b.set([0xff, 0xd8, 0xff, 0xe0]);
  return b;
}
function makeMp4(size = 700_000) {
  const b = new Uint8Array(size);
  b.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
  for (let i = 12; i < size; i += 1) b[i] = (i * 13 + 5) & 0xff;
  return b;
}

const dev = await devServer(PORT);
async function hire(name, rank = 'staff') {
  const f = new FormData();
  for (const [k, v] of Object.entries({ name, handle: '', dept: rank === 'staff' ? 'records' : 'trainee', gen: '5기', rank, motto: '' })) f.set(k, v);
  const r = await fetch(`${dev.base}/api/join`, { method: 'POST', body: f, headers: { 'cf-connecting-ip': `10.12.0.${n += 1}` } });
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
  c.hi = await c.wait('welcome');
  return c;
}
async function upload(token, { to, m = '', w = 640, h = 480, dur, bytes, name }) {
  const f = new FormData();
  f.set('to', to); f.set('m', m); f.set('w', String(w)); f.set('h', String(h));
  if (dur) f.set('dur', String(dur));
  f.set('img', new Blob([bytes]), name);
  const r = await fetch(`${dev.base}/api/pic`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: f });
  return { status: r.status, data: await r.json() };
}

try {
  await dev.start([`ADMIN_KEY:${ADMIN}`]);
  const A = await hire('가온'), B = await hire('나래', 'trainee'), C = await hire('다솜'), D = await hire('라온');
  let a = await enter(A), b = await enter(B), c = await enter(C), d = await enter(D);

  let gid;
  await check('단톡방 생성 시 모든 참여자에게 즉시 전달되고, 빈 초대는 거절된다', async () => {
    a.send({ t: 'gnew', name: '빈방', members: [], q: 1 });
    assert.equal((await a.wait('error', (m) => m.code === 'gnew' && m.q === 1)).code, 'gnew');

    a.send({ t: 'gnew', name: '점심 메뉴방', members: [B.id, C.id], q: 2 });
    const made = await a.wait('gnew', (m) => m.q === 2);
    gid = made.g.id;
    assert.match(gid, /^g_[a-z0-9]{10}$/);
    assert.equal(made.g.name, '점심 메뉴방');
    assert.equal(made.g.members.length, 3);
    assert.equal((await b.wait('gnew')).g.id, gid);
    assert.equal((await c.wait('gnew')).g.id, gid);
  });

  await check('단톡방 대화·읽음 표시·목록(dms)·비참여자 접근 차단', async () => {
    a.send({ t: 'dm', to: gid, m: '오늘 뭐 먹을까요?', q: 10 });
    await a.wait('dm', (m) => m.q === 10);
    const dmB = await b.wait('dm', (m) => m.id === gid);
    assert.equal(dmB.by, A.id);
    assert.equal(dmB.m, '오늘 뭐 먹을까요?');
    await c.wait('dm', (m) => m.id === gid);

    // D는 비참여자라 못 보내고 못 연다
    d.send({ t: 'dm', to: gid, m: '끼어들기', q: 99 });
    assert.equal((await d.wait('error', (m) => m.code === 'dm' && m.q === 99)).code, 'dm');
    d.send({ t: 'dmo', id: gid });
    assert.equal((await d.wait('error', (m) => m.code === 'dm')).code, 'dm');

    // B가 목록 조회 -> 안 읽은 수 1, 열면 읽음 전파
    b.send({ t: 'dms' });
    const rowB = (await b.wait('dms')).l.find((x) => x.g?.id === gid);
    assert.equal(rowB.n, 1);
    b.send({ t: 'dmo', id: gid });
    const openB = await b.wait('dmo', (m) => m.id === gid);
    assert.equal(openB.l.length, 1);
    const readA = await a.wait('dmr', (m) => m.id === gid && m.by === B.id);
    assert.ok(readA.at > 0);
  });

  let picId, vidId;
  await check('단톡방 사진·동영상 전송과 참여자 전용 접근 권한', async () => {
    const r1 = await upload(A.token, { to: gid, m: '메뉴판', bytes: makeJpg(), name: 'menu.jpg' });
    assert.equal(r1.status, 200);
    picId = r1.data.x[0];
    await b.wait('dm', (m) => m.x?.[0] === picId);

    const mp4 = makeMp4(650_000);
    const r2 = await upload(B.token, { to: gid, m: '식당 가는 길', dur: 7, bytes: mp4, name: 'walk.mp4' });
    assert.equal(r2.status, 200);
    assert.deepEqual(r2.data.x.slice(3), ['v', 7]);
    vidId = r2.data.x[0];
    await a.wait('dm', (m) => m.x?.[0] === vidId);

    // 참여자 C는 사진·동영상 모두 조회 가능, 비참여자 D는 404 pic_old
    assert.equal((await fetch(`${dev.base}/api/pic/${picId}`, { headers: { authorization: `Bearer ${C.token}` } })).status, 200);
    const gotVid = await fetch(`${dev.base}/api/pic/${vidId}`, { headers: { authorization: `Bearer ${C.token}` } });
    assert.equal(gotVid.status, 200);
    assert.equal(gotVid.headers.get('content-type'), 'video/mp4');
    assert.equal((await gotVid.arrayBuffer()).byteLength, mp4.byteLength);

    const denied = await fetch(`${dev.base}/api/pic/${vidId}`, { headers: { authorization: `Bearer ${D.token}` } });
    assert.equal(denied.status, 404);
  });

  await check('초대·이름 변경·서버 재시작 영속성·전원 퇴장 시 방과 미디어 삭제', async () => {
    // D 초대 -> 이전 대화는 안 보이고 이후 대화만 보인다
    a.send({ t: 'ginv', id: gid, members: [D.id] });
    const gmD = await d.wait('gm', (m) => m.g.id === gid);
    assert.equal(gmD.g.members.length, 4);
    await a.wait('gm', (m) => m.g.id === gid);

    d.send({ t: 'dmo', id: gid });
    assert.equal((await d.wait('dmo', (m) => m.id === gid)).l.length, 0);

    // 이름 변경
    b.send({ t: 'gren', id: gid, name: '사옥 맛집단' });
    assert.equal((await d.wait('gm', (m) => m.g.id === gid)).g.name, '사옥 맛집단');

    // 재시작 후에도 단톡방과 이름, 참여자 유지
    for (const x of [a, b, c, d]) x.ws.close();
    await dev.stop();
    await dev.start([`ADMIN_KEY:${ADMIN}`]);
    a = await enter(A); b = await enter(B); c = await enter(C); d = await enter(D);

    a.send({ t: 'dms' });
    const saved = (await a.wait('dms')).l.find((x) => x.g?.id === gid);
    assert.equal(saved.g.name, '사옥 맛집단');
    assert.equal(saved.g.members.length, 4);

    // 전원 나가면 방과 미디어가 함께 삭제된다
    for (const x of [a, b, c, d]) {
      x.send({ t: 'dmx', id: gid });
      await x.wait('dmx', (m) => m.id === gid);
    }
    const gone = await fetch(`${dev.base}/api/pic/${vidId}`, { headers: { authorization: `Bearer ${A.token}` } });
    assert.equal(gone.status, 404);
  });

  for (const x of [a, b, c, d]) x.ws.close();
} finally {
  await dev.stop?.();
}
console.log(bad ? `${bad}개 실패` : '모두 통과');
process.exit(bad ? 1 : 0);
