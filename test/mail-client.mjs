// 메일함(public/js/pc/mailbox.js)이 진짜 서버와 말이 통하는지 본다: node test/mail-client.mjs (포트는 SMOKE_PORT, 없으면 8876)
import assert from 'node:assert/strict';
import { devServer, sleep } from './dev.mjs';

const mem = new Map(); globalThis.localStorage = globalThis.sessionStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), key: (i) => [...mem.keys()][i], get length() { return mem.size; } };
globalThis.document = { hidden: false, querySelector: () => null, addEventListener() {} }; globalThis.addEventListener ||= () => {};
const dev = await devServer(+process.env.SMOKE_PORT || 8876); await dev.start(['ADMIN_KEY:mail-test']);
const { Net, store } = await import('../public/js/net.js'), { createMailbox } = await import('../public/js/pc/mailbox.js'), { LETTERS } = await import('../public/js/pc/npcmail.js');
const until = async (f, what) => { for (let i = 0; i < 100; i++) { const v = f(); if (v) return v; await sleep(50); } assert.fail(`기다려도 오지 않는다: ${what}`); };

async function hire(name) {
  const f = new FormData(); for (const [k, v] of Object.entries({ name, dept: 'creative', gen: '5기', rank: 'staff', look: '{}' })) f.append(k, v);
  const r = await fetch(`${dev.base}/api/join`, { method: 'POST', body: f }), j = await r.json(); assert.ok(r.ok, JSON.stringify(j)); return j;
}
function desk(u) {
  const net = new Net(), G = { net, hidden: new Set(), me: { prof: u.profile }, rings: [], n: 0, phone: { tell() {}, count: (_, n) => { G.n = n; }, ring: (r) => G.rings.push(r) }, pc: { app: null, tell() {}, count() {} }, hide: (id, on) => { on ? G.hidden.add(id) : G.hidden.delete(id); G.mail.refresh(); } };
  net.token = u.token; net.api = (path, { body }) => fetch(dev.base + path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', Authorization: `Bearer ${u.token}` } }).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.message); return j; });
  G.mail = createMailbox(G); globalThis.location = new URL(dev.base); net.connect(() => ({ f: '1F', x: 500, y: 500, h: 0 })); return G;
}
let bad = 0; const check = async (name, f) => { try { await f(); console.log('ok  ', name); } catch (e) { bad++; console.log('FAIL', name, e.message); } };
try {
  const ua = await hire('보낸이'), ub = await hire('받는이'), a = desk(ua), b = desk(ub); await until(() => a.net.live && b.net.live, '접속');
  const npc = a.mail.list(false).length; let sent;
  await check('간부들의 첫 메일이 와 있고 안 읽은 수에 든다', () => { assert.ok(npc >= 3); assert.equal(a.n, npc); });
  await check('보내면 보낸 메일에 들고, 받는 쪽에 알림과 수가 온다', async () => {
    Object.assign(a.mail.draft, { p: b.me.prof, k: ' 점심 ', m: '국밥 어때요?\n\n\n\n12시에 로비' }); a.mail.open(); b.mail.open(); await until(() => a.mail.ready && b.mail.ready, '목록');
    const r = await a.mail.send(); assert.ok(r.x, r.error); sent = r.x; assert.equal(sent.k, '점심'); assert.equal(a.mail.list(true)[0].id, sent.id); assert.equal(a.mail.draft.m, '');
    const x = await until(() => b.mail.list(false).find((v) => v.id === sent.id), '받은 메일'); assert.equal(x.r, 0); assert.equal(b.rings.length, 1); assert.match(b.rings[0].title, /보낸이/); assert.equal(b.n, npc + 1);
  });
  await check('열면 본문이 오고, 보낸 쪽에 읽었다고 나온다', async () => { const x = b.mail.find(sent.id); b.mail.read(x); await until(() => x.m, '본문'); assert.equal(x.m, '국밥 어때요?\n\n12시에 로비'); assert.equal(b.n, npc); await until(() => a.mail.find(sent.id).r, '읽음'); });
  await check('거절하면 쓰던 메일이 남는다', async () => { Object.assign(a.mail.draft, { p: b.me.prof, k: '또', m: '바로 또' }); const r = await a.mail.send(); assert.ok(r.error && r.told); assert.equal(a.mail.draft.m, '바로 또'); });
  await check('다시 접속해도 안 읽은 수와 목록이 맞는다', async () => { await sleep(10_200); const r = await a.mail.send(); assert.ok(r.x, r.error); await until(() => b.n === npc + 1, '둘째 메일'); b.net.ws.close(); await until(() => !b.net.live, '끊김'); await until(() => b.net.live && b.mail.ready, '다시 이음'); assert.equal(b.n, npc + 1); assert.equal(b.mail.list(false).filter((x) => !x.L).length, 2); });
  await check('신고하면 그 사원의 메일이 내 화면에서 사라진다', async () => { const x = b.mail.list(false).find((v) => !v.L); await b.mail.report(x, '광고나 도배'); assert.equal(b.mail.list(false).filter((v) => !v.L).length, 0); const l = await (await fetch(`${dev.base}/api/admin/mails`, { headers: { 'x-admin-key': 'mail-test' } })).json(); assert.equal(l.list[0].id, x.id); b.hide(x.p.id, false); });
  await check('지우면 내 쪽에서만 없어진다', async () => { const x = b.mail.find(sent.id); assert.ok(b.mail.remove(x)); await sleep(300); assert.ok(!b.mail.find(sent.id)); assert.ok(a.mail.find(sent.id)); });
  await check('간부에게 답장하면 조금 뒤에 대답이 온다', async () => { const x = a.mail.find('n:rice'); a.mail.read(x); a.mail.answer('n:rice', 0); assert.equal(a.mail.find('n:rice').a, 0); assert.ok(!a.mail.find('n:rice').back); await until(() => a.mail.find('n:rice').back, '대답').catch(() => until(() => a.mail.find('n:rice').back, '대답')).catch(() => until(() => a.mail.find('n:rice').back, '대답')); const y = a.mail.find('n:rice'); assert.equal(y.r, 0); assert.equal(a.mail.answerOf(y.L, y.a), LETTERS.get('rice').say[0][2]); });
  await check('날이 바뀌면 다음 메일이 하나 온다', () => { const v = store.get().pcMail; store.set({ pcMail: { ...v, d: '2000-01-01' } }); const was = a.mail.list(false).length; a.mail.start(); assert.equal(a.mail.list(false).length, was + 1); assert.ok(a.mail.find('n:threelines')); a.mail.start(); assert.equal(a.mail.list(false).length, was + 1); });
  a.net.close(); b.net.close();
} finally { await dev.close(); }
console.log(bad ? `실패 ${bad}` : '모두 통과'); process.exit(bad ? 1 : 0);
