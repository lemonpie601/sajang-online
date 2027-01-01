// 문자 동영상 전송·청크 저장·권한·삭제 시험: node test/dm-video.mjs
import assert from 'node:assert/strict';
import { devServer, sleep } from './dev.mjs';

const PORT = Number(process.env.SMOKE_PORT) || 8821;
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

function makeWebm(size) {
  const b = new Uint8Array(size);
  b.set([0x1a, 0x45, 0xdf, 0xa3]);
  for (let i = 4; i < size; i += 1) b[i] = (i * 31 + 7) & 0xff;
  return b;
}

function makeMp4(size) {
  const b = new Uint8Array(size);
  b.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
  for (let i = 12; i < size; i += 1) b[i] = (i * 17 + 3) & 0xff;
  return b;
}

const dev = await devServer(PORT);
async function hire(name) {
  const f = new FormData();
  for (const [k, v] of Object.entries({ name, handle: '', dept: 'records', gen: '5기', rank: 'staff', motto: '' })) f.set(k, v);
  const r = await fetch(`${dev.base}/api/join`, { method: 'POST', body: f, headers: { 'cf-connecting-ip': `10.9.0.${n += 1}` } });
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
async function upload(token, { to, m = '', w = 720, h = 960, dur = 12, bytes, name = 'clip.webm' }) {
  const f = new FormData();
  f.set('to', to); f.set('m', m); f.set('w', String(w)); f.set('h', String(h));
  if (dur != null) f.set('dur', String(dur));
  f.set('img', new Blob([bytes]), name);
  const r = await fetch(`${dev.base}/api/pic`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: f });
  return { status: r.status, data: await r.json() };
}

try {
  await dev.start([`ADMIN_KEY:${ADMIN}`]);
  const A = await hire('영상1'), B = await hire('영상2'), C = await hire('영상3');
  const a = await enter(A), b = await enter(B);

  let vidId;
  await check('512KB 초과 WebM 동영상이 청크로 저장되고 두 사원에게 바이트 단위로 동일하게 전달된다', async () => {
    const raw = makeWebm(1_300_000); // 3개 청크(512KB + 512KB + 276KB)
    const r = await upload(A.token, { to: B.id, m: '셀카봉 브이로그', w: 720, h: 960, dur: 15, bytes: raw, name: 'vlog.webm' });
    assert.equal(r.status, 200);
    assert.equal(r.data.m, '셀카봉 브이로그');
    assert.equal(r.data.x.length, 5);
    assert.deepEqual(r.data.x.slice(1), [720, 960, 'v', 15]);
    vidId = r.data.x[0];

    const dm = await b.wait('dm', (m) => m.x?.[0] === vidId);
    assert.deepEqual(dm.x, [vidId, 720, 960, 'v', 15]);

    for (const token of [A.token, B.token]) {
      const got = await fetch(`${dev.base}/api/pic/${vidId}`, { headers: { authorization: `Bearer ${token}` } });
      assert.equal(got.status, 200);
      assert.equal(got.headers.get('content-type'), 'video/webm');
      const buf = new Uint8Array(await got.arrayBuffer());
      assert.equal(buf.byteLength, raw.byteLength);
      assert.equal(Buffer.compare(buf, raw), 0);
    }

    const other = await fetch(`${dev.base}/api/pic/${vidId}`, { headers: { authorization: `Bearer ${C.token}` } });
    assert.equal(other.status, 404);
    assert.equal((await other.json()).error, 'pic_old');
  });

  await check('MP4 동영상 신고·관리자 조회·삭제 및 청크 정리', async () => {
    const mp4 = makeMp4(600_000);
    const r = await upload(B.token, { to: A.id, m: '회의실 영상', w: 960, h: 720, dur: 8, bytes: mp4, name: 'clip.mp4' });
    assert.equal(r.status, 200);
    const id = r.data.x[0];
    await a.wait('dm', (m) => m.x?.[0] === id);

    const rep = await fetch(`${dev.base}/api/report`, {
      method: 'POST',
      headers: { authorization: `Bearer ${A.token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ id: B.id, pic: id, reason: '영상 확인 요청' }),
    });
    assert.equal(rep.status, 200);

    const list = await (await fetch(`${dev.base}/api/admin/pics`, { headers: { 'x-admin-key': ADMIN } })).json();
    const row = list.list.find((x) => x.id === id);
    assert.ok(row);
    assert.equal(row.mime, 'video/mp4');

    const adm = await fetch(`${dev.base}/api/admin/pic/${id}`, { headers: { 'x-admin-key': ADMIN } });
    assert.equal(adm.status, 200);
    assert.equal(adm.headers.get('content-type'), 'video/mp4');
    assert.equal((await adm.arrayBuffer()).byteLength, mp4.byteLength);

    const del = await fetch(`${dev.base}/api/admin/delete-pic`, {
      method: 'POST',
      headers: { 'x-admin-key': ADMIN, 'content-type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    assert.equal(del.status, 200);

    const after = await fetch(`${dev.base}/api/pic/${id}`, { headers: { authorization: `Bearer ${A.token}` } });
    assert.equal(after.status, 403);
    assert.equal((await after.json()).error, 'pic_off');
  });

  await check('허용되지 않은 형식과 용량 초과를 거부하고, 1분 동영상 제한을 지킨다', async () => {
    const badFile = await upload(A.token, { to: B.id, bytes: new TextEncoder().encode('<html>not video</html>'), name: 'bad.html' });
    assert.equal(badFile.status, 400);
    assert.equal(badFile.data.error, 'image');

    const bigJpg = new Uint8Array(170 * 1024);
    bigJpg.set([0xff, 0xd8, 0xff]);
    const overJpg = await upload(A.token, { to: B.id, bytes: bigJpg, dur: null, name: 'big.jpg' });
    assert.equal(overJpg.status, 413);
    assert.equal(overJpg.data.error, 'too_large');

    // A는 이미 1개 보냈으므로 2개 더 보내면 성공, 4번째는 409 제한
    const r2 = await upload(A.token, { to: B.id, bytes: makeMp4(1024), dur: 2, name: 'a.mp4' });
    const r3 = await upload(A.token, { to: B.id, bytes: makeMp4(1024), dur: 2, name: 'b.mp4' });
    const r4 = await upload(A.token, { to: B.id, bytes: makeMp4(1024), dur: 2, name: 'c.mp4' });
    assert.deepEqual([r2.status, r3.status, r4.status], [200, 200, 409]);
  });

  await check('양쪽이 대화를 지우면 동영상과 청크도 사라진다', async () => {
    a.send({ t: 'dmx', id: B.id });
    await a.wait('dmx');
    b.send({ t: 'dmx', id: A.id });
    await b.wait('dmx');
    const gone = await fetch(`${dev.base}/api/pic/${vidId}`, { headers: { authorization: `Bearer ${A.token}` } });
    assert.equal(gone.status, 404);
    assert.equal((await gone.json()).error, 'pic_old');
  });

  a.ws.close();
  b.ws.close();
} finally {
  await dev.stop?.();
}
console.log(bad ? `${bad}개 실패` : '모두 통과');
process.exit(bad ? 1 : 0);
