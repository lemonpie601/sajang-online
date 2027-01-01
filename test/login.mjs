// 아이디와 비밀번호 시험: node test/login.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { passProblem } from '../public/js/shared.js';
import { devServer, sleep } from './dev.mjs';

const PORT = Number(process.env.SMOKE_PORT) || 8817;
const ADMIN = 'login-admin';
const dev = await devServer(PORT);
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
const boot = () => dev.start([`ADMIN_KEY:${ADMIN}`]);

let n = 0;
const ip = () => `10.9.${(n += 1) >> 8}.${n & 255}`;
async function api(path, { method = 'GET', token, body, from = ip(), admin } = {}) {
  const headers = { 'cf-connecting-ip': from };
  if (token) headers.authorization = `Bearer ${token}`;
  if (admin) headers['x-admin-key'] = ADMIN;
  if (body && !(body instanceof FormData)) { headers['content-type'] = 'application/json'; body = JSON.stringify(body); }
  const r = await fetch(dev.base + path, { method, headers, body });
  return { status: r.status, ...(await r.json()) };
}
const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const join1 = (name, extra = {}, from) => api('/api/join', { method: 'POST', from, body: form({ name, handle: '', dept: 'creative', gen: '5기', rank: 'staff', motto: '', ...extra }) });
const login = (id, pw, from) => api('/api/login', { method: 'POST', from, body: { id, pw } });
const setLogin = (token, body) => api('/api/login', { method: 'PUT', token, body });
const me = (token) => api('/api/me', { token });
const wait = () => sleep(2100); // 사옥을 통틀어 10초에 열 번만 비밀번호를 간다
async function connect(token) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  const c = { ws, inbox: [], closed: false };
  ws.addEventListener('message', (e) => { if (e.data !== 'pong') c.inbox.push(...[JSON.parse(e.data)].flat()); });
  ws.addEventListener('close', () => { c.closed = true; });
  c.wait = async (t, ms = 3000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) { const i = c.inbox.findIndex((m) => m.t === t); if (i >= 0) return c.inbox.splice(i, 1)[0]; }
    throw new Error(`${t} 없음: ${JSON.stringify(c.inbox).slice(0, 300)}`);
  };
  await new Promise((ok, no) => { ws.addEventListener('open', ok, { once: true }); ws.addEventListener('error', () => no(new Error('접속 실패')), { once: true }); });
  ws.send(JSON.stringify({ t: 'hello', token, f: '1F', x: 10, y: 20, b: 1, g: 1 }));
  return c;
}
const db = () => {
  const f = readdirSync(dev.state, { recursive: true, withFileTypes: true }).find((x) => x.name.endsWith('.sqlite') && x.name !== 'metadata.sqlite' && x.parentPath.includes('Office'));
  const c = new DatabaseSync(join(f.parentPath, f.name));
  c.exec('PRAGMA busy_timeout = 10000');
  return c;
};

await boot();
let A;
let phone;
await check('비밀번호로 쓸 수 없는 것', async () => {
  assert.equal((await api('/api/config')).login, true);
  for (const pw of ['1234567', '12345678', '87654321', 'aaaaaaaa', 'password1!', 'qwer1234', '1q2w3e4r', 'sajang1234', 'moka_9999', 'x'.repeat(65), '', null, 12345678]) assert.ok(passProblem(pw, 'moka_9999'), String(pw));
  for (const pw of ['우리집고양이는둘', 'Tr4vel-moon', 'correct horse', 'k7mfp2xw9q']) assert.equal(passProblem(pw, 'moka'), '', pw);
});
await check('예전 저장소의 사원: 쓰던 토큰으로 그대로 들어오고 아이디를 붙인다', async () => {
  const old = await join1('옛사원');
  assert.equal(old.login, '');
  await dev.stop();
  const c = db(); // 이 기능이 없던 때의 저장소로 되돌린다
  for (const t of ['logins', 'sessions', 'misses']) c.exec(`DROP TABLE ${t}`);
  c.close();
  await boot();
  assert.deepEqual([(await me(old.token)).profile.name, (await me(old.token)).login], ['옛사원', '']);
  const w = await connect(old.token);
  assert.equal((await w.wait('welcome')).id, old.profile.id);
  w.ws.close();
  const r = await setLogin(old.token, { id: ' Moka_01 ', pw: '달빛 아래 커피' });
  assert.deepEqual([r.status, r.login, r.token], [200, 'moka_01', undefined]);
  assert.equal((await me(old.token)).login, 'moka_01');
  A = { ...old };
});
await check('다른 기기에서 로그인: 같은 사원, 새 토큰, 쓰던 기기도 그대로', async () => {
  phone = await login('MOKA_01', '달빛 아래 커피');
  assert.deepEqual([phone.status, phone.profile.id, phone.login], [200, A.profile.id, 'moka_01']);
  assert.match(phone.token, /^[0-9a-f]{64}$/);
  assert.notEqual(phone.token, A.token);
  for (const t of [A.token, phone.token]) assert.equal((await me(t)).profile.id, A.profile.id);
  const p = await connect(phone.token);
  await p.wait('welcome');
  const q = await connect(A.token); // 사옥에는 한 기기로만
  await q.wait('welcome');
  assert.match((await p.wait('kick')).message, /다른 곳/);
  q.ws.close();
  assert.equal((await api('/api/me', { method: 'PUT', token: phone.token, body: form({ motto: '폰에서' }) })).profile.motto, '폰에서');
  assert.equal((await me(A.token)).profile.motto, '폰에서');
});
await check('원문도, 로그인 토큰도 저장소에 없다. 소금은 사람마다 다르다', async () => {
  const b = await join1('둘째', { lid: 'second_1', lpw: '달빛 아래 커피' });
  assert.equal(b.login, 'second_1');
  await wait();
  assert.equal((await login('second_1', '달빛 아래 커피')).profile.id, b.profile.id);
  const c = db();
  const rows = c.prepare('SELECT id_key, pw FROM logins ORDER BY id_key').all();
  assert.equal(rows.length, 2);
  assert.notEqual(rows[0].pw, rows[1].pw);
  for (const r of rows) assert.match(r.pw, /^13\.8\.10\$[\w+/]{22}==\$[\w+/]{43}=$/);
  const all = JSON.stringify(c.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(({ name }) => c.prepare(`SELECT * FROM ${name}`).all()));
  c.close();
  for (const s of ['달빛', phone.token, A.token]) assert.ok(!all.includes(s) && !dev.log.includes(s), s);
  assert.ok(all.includes(createHash('sha256').update(phone.token).digest('hex')));
});
await check('없는 아이디와 틀린 비밀번호는 같은 답, 비슷한 시간', async () => {
  await wait();
  const time = async (...a) => { const t = performance.now(); const r = await login(...a); return [r, performance.now() - t]; };
  const [x, tx] = await time('nobody_here', '아무거나 넣어 본다');
  const [y, ty] = await time('moka_01', '아무거나 넣어 본다');
  assert.deepEqual(x, y);
  assert.deepEqual([x.status, x.error], [401, 'login']);
  assert.ok(Math.min(tx, ty) > Math.max(tx, ty) * 0.4, `${tx} ${ty}`);
  for (const body of [{}, { id: 'moka_01' }, { id: 'moka_01', pw: '' }, { id: ['moka_01'], pw: 'x' }, { id: 'moka_01', pw: 'x'.repeat(300) }, { id: "' OR 1=1 --", pw: 'x' }]) assert.equal((await api('/api/login', { method: 'POST', body })).error, 'login', JSON.stringify(body));
});
await check('아이디 만들기에서 안 되는 것', async () => {
  const c = await join1('셋째');
  for (const id of ['abc', 'x'.repeat(21), '한글아이디', 'a b c d', '', null]) assert.equal((await setLogin(c.token, { id, pw: '괜찮은 비밀번호' })).error, 'login_id', String(id));
  assert.equal((await setLogin(c.token, { id: 'third_1', pw: '12345678' })).error, 'login_pw');
  assert.equal((await setLogin(c.token, { id: 'MOKA_01', pw: '괜찮은 비밀번호' })).error, 'login_taken');
  assert.equal((await setLogin('0'.repeat(64), { id: 'third_1', pw: '괜찮은 비밀번호' })).status, 401);
  for (const [extra, code] of [[{ lid: 'moka_01', lpw: '괜찮은 비밀번호' }, 'login_taken'], [{ lid: 'ok_id' }, 'login_pw'], [{ lpw: '괜찮은 비밀번호' }, 'login_id']]) assert.equal((await join1('못들어옴', extra)).error, code);
  const users = (await api('/api/admin/list?filter=all', { admin: 1 })).users;
  assert.ok(!users.some((u) => u.name === '못들어옴'));
  assert.deepEqual(users.map((u) => [u.name, u.login]).sort(), [['둘째', 'second_1'], ['셋째', ''], ['옛사원', 'moka_01']]);
  assert.ok(!('login' in (await me(c.token)).profile), '아이디는 프로필(남에게 보이는 것)에 없다');
});
await check('비밀번호 바꾸기: 지금 것을 몰라도 되고, 이 기기만 남는다', async () => {
  await wait();
  const w = await connect(A.token); // 예전 기기가 사옥에 있다
  await w.wait('welcome');
  const r = await setLogin(phone.token, { pw: '새로 정한 비밀번호', id: 'other_id' });
  assert.deepEqual([r.status, r.login], [200, 'moka_01']);
  assert.match((await w.wait('kick')).message, /로그아웃/);
  for (const t of [A.token, phone.token]) assert.equal((await me(t)).status, 401);
  assert.equal((await me(r.token)).profile.id, A.profile.id);
  assert.equal((await login('moka_01', '달빛 아래 커피')).error, 'login');
  phone = { ...phone, token: r.token };
  A.token = (await login('moka_01', '새로 정한 비밀번호')).token;
  assert.equal((await me(A.token)).profile.id, A.profile.id);
});
await check('다른 기기 모두 로그아웃: 접속해 있는 내 창은 안 끊긴다', async () => {
  const w = await connect(phone.token);
  await w.wait('welcome');
  const r = await api('/api/login/others', { method: 'POST', token: phone.token });
  assert.equal(r.status, 200);
  await sleep(200);
  assert.ok(!w.closed && !w.inbox.some((m) => m.t === 'kick'));
  for (const t of [A.token, phone.token]) assert.equal((await me(t)).status, 401);
  assert.equal((await me(r.token)).status, 200);
  phone.token = r.token;
  w.ws.close();
  assert.equal((await api('/api/login/others', { method: 'POST', token: (await join1('넷째')).token })).error, 'bad_request');
});
await check('로그아웃: 그 기기만. 첫 토큰(이어 하기 코드)은 그대로', async () => {
  await wait();
  const pc = await login('moka_01', '새로 정한 비밀번호');
  assert.equal((await api('/api/login', { method: 'DELETE', token: pc.token })).ok, true);
  assert.equal((await me(pc.token)).status, 401);
  assert.equal((await api('/api/login', { method: 'DELETE', token: phone.token })).ok, true);
  assert.equal((await me(phone.token)).status, 200);
});
await check('관리자: 새 비밀번호를 만들어 준다. 아이디가 없으면 아이디도', async () => {
  const lost = await join1('잃어버림');
  const r = await api('/api/admin/new-pass', { method: 'POST', admin: 1, body: { id: lost.profile.id } });
  assert.match(r.login, /^s_[a-z0-9]{8}$/);
  assert.match(r.pw, /^[a-hj-km-np-z2-9]{10}$/);
  await wait();
  assert.equal((await login(r.login, r.pw)).profile.id, lost.profile.id);
  const again = await api('/api/admin/new-pass', { method: 'POST', admin: 1, body: { id: lost.profile.id } });
  assert.equal(again.login, r.login);
  assert.equal((await login(r.login, r.pw)).error, 'login');
  assert.equal((await api('/api/admin/new-pass', { method: 'POST', body: { id: lost.profile.id } })).status, 401);
  assert.equal((await api('/api/admin/new-pass', { method: 'POST', admin: 1, body: { id: 'nope' } })).status, 404);
});
await check('기기는 열 대까지, 오래 안 쓴 것부터 빠진다', async () => {
  const d = await join1('기기많음', { lid: 'many_devices', lpw: '기기가 아주 많다' });
  const list = [];
  while (list.length < 11) { const r = await login('many_devices', '기기가 아주 많다'); if (r.token) list.push(r.token); else { assert.equal(r.error, 'login_busy'); await sleep(1000); } }
  assert.equal((await me(list[0])).status, 401);
  for (const t of [d.token, list[1], list[10]]) assert.equal((await me(t)).status, 200);
});
await check('차단과 퇴사', async () => {
  const d = await join1('나갈사원', { lid: 'leaver_1', lpw: '곧 나갈 사원이다' });
  await sleep(10_000);
  await api('/api/admin/action', { method: 'POST', admin: 1, body: { id: d.profile.id, action: 'ban' } });
  assert.equal((await login('leaver_1', '곧 나갈 사원이다')).error, 'banned');
  await api('/api/admin/action', { method: 'POST', admin: 1, body: { id: d.profile.id, action: 'restore' } });
  const r = await login('leaver_1', '곧 나갈 사원이다');
  assert.equal((await api('/api/me', { method: 'DELETE', token: r.token })).ok, true);
  for (const t of [d.token, r.token]) assert.equal((await me(t)).status, 401);
  assert.equal((await login('leaver_1', '곧 나갈 사원이다')).error, 'login');
  const c = db();
  for (const t of ['logins', 'sessions']) assert.equal(c.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE user_id = ?`).get(d.profile.id).n, 0);
  c.close();
  assert.equal((await join1('새사원', { lid: 'leaver_1', lpw: '다시 쓰는 아이디' })).login, 'leaver_1');
});
await check('비밀번호 맞히기 막기: 아이디마다, 서버가 다시 켜져도 이어서', async () => {
  const miss = async (id, from) => { for (;;) { const r = await login(id, '틀린 비밀번호다', from); if (r.error !== 'login_busy') return r.error; await sleep(1000); } };
  for (let i = 0; i < 9; i += 1) assert.equal(await miss('moka_01'), 'login'); // 위에서 한 번 더 틀렸다
  if (await miss('moka_01') === 'login') assert.equal(await miss('moka_01'), 'login_wait');
  await dev.stop();
  await boot();
  assert.equal((await login('moka_01', '새로 정한 비밀번호')).error, 'login_wait');
  assert.equal((await me(phone.token)).status, 200, '들어와 있는 기기는 그대로');
  const r = await setLogin(phone.token, { pw: '막혀서 새로 정함' });
  assert.equal(r.status, 200);
  assert.equal((await login('moka_01', '막혀서 새로 정함')).status, 200, '새로 정하면 풀린다');
  for (let i = 0; i < 10; i += 1) assert.equal(await miss('ghost_id'), 'login');
  assert.equal(await miss('ghost_id'), 'login_wait', '없는 아이디도 똑같이 막힌다');
});
await check('한 IP 에서 마구 넣으면 막힌다', async () => {
  await sleep(10_000);
  const from = '10.200.0.1';
  const got = await Promise.all(Array.from({ length: 12 }, (_, i) => login(`spray_${i}`, '아무 비밀번호나', from)));
  assert.equal(got.filter((r) => r.error === 'login').length, 5);
  assert.ok(got.every((r) => ['login', 'rate'].includes(r.error)));
});
await dev.close();
console.log(bad ? `실패 ${bad}` : '모두 통과');
process.exit(bad ? 1 : 0);
