// X OAuth 2.0 PKCE + 이미지 첨부 직접 트윗 시험: node test/x.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { devServer } from './dev.mjs';

const PORT = Number(process.env.SMOKE_PORT) || 8821;
const CLIENT_ID = 'test-x-client-id';
const CLIENT_SECRET = 'test-x-client-secret';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);
const PNG = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));

let bad = 0;
const check = async (name, fn) => {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (err) {
    bad += 1;
    console.log(`FAIL ${name}\n     ${err.stack || err}`);
  }
};

// 가짜 X OAuth 2.0 + API v2 서버
const log = { tokens: [], uploads: [], tweets: [], revokes: [] };
let mode = { uploadStatus: 200, tweetStatus: 200, expiresIn: 7200, tokenSeq: 0, failOnce401: false };
let lastChallenge = '';

const mockX = createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  const u = new URL(req.url, 'http://127.0.0.1');
  const send = (status, data) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(data));
  };

  if (u.pathname === '/2/oauth2/token' && req.method === 'POST') {
    const params = new URLSearchParams(raw.toString('utf8'));
    const auth = req.headers.authorization || '';
    const wantAuth = `Basic ${Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64')}`;
    if (auth !== wantAuth) return send(401, { error: 'invalid_client' });
    const grant = params.get('grant_type');
    if (grant === 'authorization_code') {
      const verifier = params.get('code_verifier') || '';
      const calc = createHash('sha256').update(verifier).digest('base64url');
      if (!verifier || calc !== lastChallenge) return send(400, { error: 'invalid_grant' });
    } else if (grant === 'refresh_token') {
      if (!params.get('refresh_token')) return send(400, { error: 'invalid_grant' });
    } else {
      return send(400, { error: 'unsupported_grant_type' });
    }
    mode.tokenSeq += 1;
    log.tokens.push({ grant, seq: mode.tokenSeq });
    return send(200, {
      token_type: 'bearer',
      expires_in: mode.expiresIn,
      access_token: `acc_${mode.tokenSeq}`,
      refresh_token: `ref_${mode.tokenSeq}`,
      scope: 'tweet.read tweet.write media.write users.read offline.access',
    });
  }

  if (u.pathname === '/2/oauth2/revoke' && req.method === 'POST') {
    log.revokes.push(new URLSearchParams(raw.toString('utf8')).get('token'));
    return send(200, { revoked: true });
  }

  if (u.pathname === '/2/users/me' && req.method === 'GET') {
    if (!req.headers.authorization?.startsWith('Bearer acc_')) return send(401, { title: 'Unauthorized' });
    return send(200, { data: { id: '42', username: 'sajang_fan' } });
  }

  if (u.pathname === '/2/media/upload' && req.method === 'POST') {
    if (mode.failOnce401) {
      mode.failOnce401 = false;
      return send(401, { title: 'Unauthorized' });
    }
    if (mode.uploadStatus !== 200) return send(mode.uploadStatus, { title: 'Error' });
    const body = JSON.parse(raw.toString('utf8'));
    const bytes = new Uint8Array(Buffer.from(body.media || '', 'base64'));
    log.uploads.push({
      auth: req.headers.authorization,
      category: body.media_category,
      type: body.media_type,
      bytes: [...bytes],
    });
    return send(200, { data: { id: `media_${log.uploads.length}` } });
  }

  if (u.pathname === '/2/tweets' && req.method === 'POST') {
    if (mode.tweetStatus !== 200) return send(mode.tweetStatus, { title: 'Error' });
    const body = JSON.parse(raw.toString('utf8'));
    log.tweets.push({ auth: req.headers.authorization, body });
    return send(201, { data: { id: `tw_${log.tweets.length}`, text: body.text } });
  }

  send(404, { error: 'not_found' });
});

await new Promise((ok) => mockX.listen(0, '127.0.0.1', ok));
const xBase = `http://127.0.0.1:${mockX.address().port}`;
const dev = await devServer(PORT);

let ipSeq = 0;
async function api(path, { method = 'GET', token, body } = {}) {
  const headers = { 'cf-connecting-ip': `10.7.0.${(ipSeq += 1)}` };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body && !(body instanceof FormData) && !(body instanceof Uint8Array)) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const r = await fetch(dev.base + path, { method, headers, body });
  const ct = r.headers.get('content-type') || '';
  return { status: r.status, headers: r.headers, data: ct.includes('json') ? await r.json() : await r.text() };
}
const hire = async (name) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries({ name, handle: '', dept: 'creative', gen: '5기', rank: 'staff', motto: '' })) fd.set(k, v);
  const r = await api('/api/join', { method: 'POST', body: fd });
  assert.equal(r.status, 200);
  return r.data;
};

try {
  // 1. X_CLIENT_ID 없을 때는 비활성
  await dev.start([]);
  const u0 = await hire('꺼짐');
  await check('X_CLIENT_ID 없으면 config.x=false 이고 X API 는 503', async () => {
    assert.equal((await api('/api/config')).data.x, false);
    assert.equal((await api('/api/x/status', { token: u0.token })).data.enabled, false);
    assert.equal((await api('/api/x/start', { method: 'POST', token: u0.token })).status, 503);
  });
  await dev.stop();

  // 2. X_CLIENT_ID + X_CLIENT_SECRET + X_TEST + X_DAILY_LIMIT 활성
  await dev.start([`X_CLIENT_ID:${CLIENT_ID}`, `X_CLIENT_SECRET:${CLIENT_SECRET}`, `X_TEST:${xBase}`, 'X_DAILY_LIMIT:4']);
  const u1 = await hire('일지사원');

  await check('OAuth 2.0 PKCE 시작과 콜백으로 계정을 연결한다', async () => {
    assert.equal((await api('/api/config')).data.x, true);
    assert.deepEqual((await api('/api/x/status', { token: u1.token })).data, { enabled: true, connected: false, handle: '', left: 4, cap: 4, mineLeft: 3, mineCap: 3 });
    const start = await api('/api/x/start', { method: 'POST', token: u1.token });
    assert.equal(start.status, 200);
    const authUrl = new URL(start.data.url);
    assert.equal(authUrl.pathname, '/i/oauth2/authorize');
    assert.equal(authUrl.searchParams.get('client_id'), CLIENT_ID);
    assert.equal(authUrl.searchParams.get('code_challenge_method'), 'S256');
    assert.ok(authUrl.searchParams.get('scope').includes('media.write'));
    assert.ok(authUrl.searchParams.get('scope').includes('tweet.write'));
    assert.ok(authUrl.searchParams.get('scope').includes('offline.access'));
    lastChallenge = authUrl.searchParams.get('code_challenge');
    const state = authUrl.searchParams.get('state');

    const cb = await api(`/api/x/callback?code=code_ok&state=${encodeURIComponent(state)}`);
    assert.equal(cb.status, 200);
    assert.match(cb.data, /sajang_fan/);
    assert.deepEqual((await api('/api/x/status', { token: u1.token })).data, { enabled: true, connected: true, handle: 'sajang_fan', left: 4, cap: 4, mineLeft: 3, mineCap: 3 });

    // 같은 state 재사용 거부
    const replay = await api(`/api/x/callback?code=code_ok&state=${encodeURIComponent(state)}`);
    assert.match(replay.data, /지났어요/);
  });

  await check('근무일지 이미지(JPEG/PNG)가 자동 첨부되어 트윗으로 올라간다', async () => {
    const fd = new FormData();
    fd.append('text', '오늘의 근무일지\n09:00 출근\n#사장컴퍼니');
    fd.append('kind', 'log');
    fd.append('img', new Blob([JPEG], { type: 'image/jpeg' }), 'sajang.jpg');
    const r = await api('/api/x/tweet', { method: 'POST', token: u1.token, body: fd });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.ok, true);
    assert.equal(r.data.url, 'https://x.com/sajang_fan/status/tw_1');
    assert.equal(log.uploads.length, 1);
    assert.equal(log.uploads[0].category, 'tweet_image');
    assert.equal(log.uploads[0].type, 'image/jpeg');
    assert.deepEqual(log.uploads[0].bytes, [...JPEG]);
    assert.deepEqual(log.tweets[0].body, {
      text: '오늘의 근무일지\n09:00 출근\n#사장컴퍼니',
      media: { media_ids: ['media_1'] },
    });

    // PNG 도 허용
    const fd2 = new FormData();
    fd2.append('text', '출입증');
    fd2.append('img', new Blob([PNG], { type: 'image/png' }), 'pass.png');
    const r2 = await api('/api/x/tweet', { method: 'POST', token: u1.token, body: fd2 });
    assert.equal(r2.status, 200);
    assert.equal(log.uploads[1].type, 'image/png');
  });

  await check('안전장치: URL 포함·이미지 없음은 X API 호출 없이 차단한다', async () => {
    const before = log.uploads.length;
    for (const text of ['https://example.com 구경해요', 'sajangcompany.orbi.workers.dev 놀러와요', 'www.naver.com']) {
      const fd = new FormData();
      fd.append('text', text);
      fd.append('img', new Blob([JPEG], { type: 'image/jpeg' }), 'sajang.jpg');
      const r = await api('/api/x/tweet', { method: 'POST', token: u1.token, body: fd });
      assert.deepEqual([r.status, r.data.error], [400, 'x_url'], text);
    }
    const noImg = new FormData();
    noImg.append('text', '글만 올리기');
    assert.equal((await api('/api/x/tweet', { method: 'POST', token: u1.token, body: noImg })).data.error, 'bad_request');
    assert.equal(log.uploads.length, before);
  });

  await check('토큰 만료(401) 시 refresh_token 으로 자동 갱신 후 재시도한다', async () => {
    mode.failOnce401 = true;
    const fd = new FormData();
    fd.append('text', '갱신 후 트윗');
    fd.append('img', new Blob([JPEG], { type: 'image/jpeg' }), 'sajang.jpg');
    const r = await api('/api/x/tweet', { method: 'POST', token: u1.token, body: fd });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(log.tokens.at(-1).grant, 'refresh_token');
    assert.equal(log.uploads.at(-1).auth, `Bearer acc_${mode.tokenSeq}`);
  });

  await check('안전장치: 1인당 하루 3회 및 사옥 전체 하루 한도(X_DAILY_LIMIT)를 지킨다', async () => {
    // u1 은 이미 3회 사용 -> 4번째는 x_mine 으로 차단
    const fd4 = new FormData();
    fd4.append('text', '네 번째 시도');
    fd4.append('img', new Blob([JPEG], { type: 'image/jpeg' }), 'sajang.jpg');
    const r4 = await api('/api/x/tweet', { method: 'POST', token: u1.token, body: fd4 });
    assert.deepEqual([r4.status, r4.data.error], [429, 'x_mine']);

    // 다른 사원 u2 연결: 4회째(사옥 전체 마지막 1회) 성공, 5회째는 x_budget 차단
    const u2 = await hire('둘째사원');
    const st = await api('/api/x/start', { method: 'POST', token: u2.token });
    const au = new URL(st.data.url);
    lastChallenge = au.searchParams.get('code_challenge');
    await api(`/api/x/callback?code=code_u2&state=${encodeURIComponent(au.searchParams.get('state'))}`);

    const fdOk = new FormData();
    fdOk.append('text', '사옥 4번째');
    fdOk.append('img', new Blob([JPEG], { type: 'image/jpeg' }), 'sajang.jpg');
    assert.equal((await api('/api/x/tweet', { method: 'POST', token: u2.token, body: fdOk })).status, 200);

    const fdOver = new FormData();
    fdOver.append('text', '사옥 한도 초과');
    fdOver.append('img', new Blob([JPEG], { type: 'image/jpeg' }), 'sajang.jpg');
    const ro = await api('/api/x/tweet', { method: 'POST', token: u2.token, body: fdOver });
    assert.deepEqual([ro.status, ro.data.error], [429, 'x_budget']);
  });

  await check('잘못된 이미지·권한·한도 오류를 구분해 돌려준다', async () => {
    // 오류 검증은 새 한도를 가진 서버로 확인
    await dev.stop();
    await dev.start([`X_CLIENT_ID:${CLIENT_ID}`, `X_CLIENT_SECRET:${CLIENT_SECRET}`, `X_TEST:${xBase}`, 'X_DAILY_LIMIT:40']);
    const u3 = await hire('셋째사원');
    const st = await api('/api/x/start', { method: 'POST', token: u3.token });
    const au = new URL(st.data.url);
    lastChallenge = au.searchParams.get('code_challenge');
    await api(`/api/x/callback?code=code_u3&state=${encodeURIComponent(au.searchParams.get('state'))}`);

    const badImg = new FormData();
    badImg.append('text', 'hi');
    badImg.append('img', new Blob(['not-an-image'], { type: 'image/jpeg' }), 'bad.jpg');
    assert.equal((await api('/api/x/tweet', { method: 'POST', token: u3.token, body: badImg })).data.error, 'image');

    mode.uploadStatus = 402;
    const creditFd = new FormData();
    creditFd.append('text', '크레딧 부족');
    creditFd.append('img', new Blob([JPEG], { type: 'image/jpeg' }), 'sajang.jpg');
    const cr = await api('/api/x/tweet', { method: 'POST', token: u3.token, body: creditFd });
    assert.deepEqual([cr.status, cr.data.error], [402, 'x_credit']);
    mode.uploadStatus = 200;

    mode.tweetStatus = 429;
    const rateFd = new FormData();
    rateFd.append('text', '한도 테스트');
    rateFd.append('img', new Blob([JPEG], { type: 'image/jpeg' }), 'sajang.jpg');
    assert.equal((await api('/api/x/tweet', { method: 'POST', token: u3.token, body: rateFd })).data.error, 'x_rate');
    mode.tweetStatus = 200;

    assert.equal((await api('/api/x/tweet', { method: 'POST' })).status, 401);
  });

  await check('연결 해제와 퇴사 시 X 토큰이 서버에서 삭제된다', async () => {
    // u1 은 이미 DB 에 연결돼 있으므로 해제 테스트
    assert.equal((await api('/api/x', { method: 'DELETE', token: u1.token })).status, 200);
    assert.equal((await api('/api/x/status', { token: u1.token })).data.connected, false);
    assert.ok(log.revokes.length >= 1);

    // 다시 연결한 뒤 퇴사하면 DB 에서도 지워진다
    const start = await api('/api/x/start', { method: 'POST', token: u1.token });
    const authUrl = new URL(start.data.url);
    lastChallenge = authUrl.searchParams.get('code_challenge');
    await api(`/api/x/callback?code=code_2&state=${encodeURIComponent(authUrl.searchParams.get('state'))}`);
    assert.equal((await api('/api/x/status', { token: u1.token })).data.connected, true);
    assert.equal((await api('/api/me', { method: 'DELETE', token: u1.token })).status, 200);

    await dev.stop();
    const f = readdirSync(dev.state, { recursive: true, withFileTypes: true }).find((x) => x.name.endsWith('.sqlite') && x.name !== 'metadata.sqlite' && x.parentPath.includes('Office'));
    const db = new DatabaseSync(join(f.parentPath, f.name), { readOnly: true });
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM x_tokens WHERE user_id = ?').get(u1.profile.id).n, 0);
    db.close();
  });
} finally {
  mockX.close();
  await dev.close();
}
console.log(bad ? `실패 ${bad}` : '모두 통과');
process.exit(bad ? 1 : 0);
