// 메일 보관소: 메일함이 닫혀 있어도 돌면서 사원들의 메일(서버)과 간부들의 메일(이 브라우저)을 받아 두고, 안 읽은 수와 알림을 맡는다. 화면은 mail.js
// 서버와 주고받는 것: mails → mails{in, out}, mailo(id) → mailo{id, m}, mail(to, k, m, q) → mail{me, id, p, k, …}, mailx(id) → mailx{ids}, 읽었다는 소식 mailr{id}
// 메일 하나: { id, p 상대, k 제목, g 본문 앞부분, at, r 읽었나, out 내가 보냈나, m 본문(열어 본 것만) }. 간부의 것은 id 가 'n:이름' 이고 L(npcmail.js), a 고른 답장, back 간부의 대답이 온 때, s 찍은 도장이 더 있다
// 간부의 메일은 사원증마다 store.pcMail 에: { d 마지막으로 받은 날, n DAILY 에서 받은 수, l: [{ i 이름, at, r, a, b 대답이 오는 때, s: [x, y], x 지웠나 }] }
import { LIMITS } from '../shared.js';
import { kst } from '../time.js';
import { store } from '../net.js';
import { NPCS } from '../npc.js';
import { DAILY, DATED, FIRST, LETTERS } from './npcmail.js';

const WAIT = 8000, MIN = 60_000, STRIP = /[\p{Cc}\u2028\u2029\u202A-\u202E\u2066-\u2069\u200B\uFEFF]/gu;
export const LINES = 40, size = (s) => Array.from(s).length;
export const tidyTitle = (s) => s.replace(STRIP, '').trim(), tidyBody = (s) => s.replace(STRIP, (c) => (c === '\n' ? c : '')).split('\n').map((l) => l.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
const staff = new Map(NPCS.map((n) => [n.id, { id: n.id, name: n.name, dept: n.dept, npc: true }]));

export function createMailbox(G) {
  const { net } = G; let inn = [], out = [], ready = false, base = 0, asked = 0, q = 0, sending = null, timer = 0, draft = null; const bodies = new Map(), asking = new Map();
  const shown = (x) => x.p.npc || !G.hidden.has(x.p.id), live = () => !net.solo && !!net.live, tell = (what = {}) => { for (const d of [G.phone, G.pc]) d?.tell('mail', what); };
  // 목록을 받기 전에는 서버가 알려 준 수를 쓴다. 가린 사원의 것이 섞였을 수 있으면 목록이 올 때까지 세지 않는다
  const unread = () => (ready ? inn.filter((x) => !x.r && shown(x)).length : G.hidden.size ? 0 : base) + letters().filter((x) => !x.r).length;
  const changed = (what) => { const n = unread(); for (const d of [G.phone, G.pc]) d?.count('mail', n); tell(what); };
  const load = () => { if (!live() || Date.now() - asked < 4000) return; asked = Date.now(); net.send({ t: 'mails' }); };
  const all = () => [...inn, ...letters(), ...out], find = (id) => all().find((x) => x.id === id && shown(x));

  /* ── 간부들의 메일 ── */
  const box = () => { const v = store.get().pcMail; return v && Array.isArray(v.l) ? v : null; }, keep = (v) => store.set({ pcMail: v });
  function letters() { const now = Date.now(); return (box()?.l || []).filter((e) => !e.x && LETTERS.has(e.i)).map((e) => { const L = LETTERS.get(e.i), back = e.b && e.b <= now ? e.b : 0; return { id: `n:${e.i}`, p: staff.get(L.by), k: back ? `답장: ${L.k}` : L.k, g: (back ? answerOf(L, e.a) : L.m).replace(/\s+/g, ' '), m: L.m, at: back || e.at, from: e.at, r: e.r && !(back && !e.rb) ? 1 : 0, L, a: e.a, back, s: e.s }; }); }
  const answerOf = (L, a) => (L.seal ? L.seal[a] : L.say[a]?.[2]) || '';
  // 오늘 올 것을 받는다. 처음에는 FIRST 를 한꺼번에, 그다음은 하루에 하나
  function due() {
    if (!G.me?.prof) return; const t = Date.now(), { date, md } = kst(t); let v = box(); if (v?.d === date) return;
    const put = (L, at) => { if (!v.l.some((e) => e.i === L.id)) v.l.push({ i: L.id, at, r: 0 }); };
    if (!v) { v = { d: date, n: 0, l: [] }; FIRST.forEach((L, i) => put(L, t - (3 + i * 24) * MIN)); } else { v = { ...v, d: date, l: [...v.l] }; if (v.n < DAILY.length) put(DAILY[v.n++], t - 5 * MIN); }
    for (const L of DATED) if (md >= L.on[0] && md <= L.on[1] && !v.l.some((e) => e.i === L.id && t - e.at < 300 * 864e5)) { v.l = v.l.filter((e) => e.i !== L.id); put(L, t - MIN); }
    keep(v);
  }
  const edit = (id, f) => { const v = box(), e = v?.l.find((x) => `n:${x.i}` === id); if (!e) return; f(e); keep(v); return e; };
  // 간부에게 답장하거나 도장을 찍는다. a 는 say 의 차례나 'ok', 'no'
  function answer(id, a, s) { const e = edit(id, (x) => { if (x.b) return; x.a = a; x.b = Date.now() + 5000 + Math.random() * 6000; if (s) x.s = s; }); if (e) { changed({ id }); wait(); } }
  // 대답이 올 때에 맞춰 알린다
  function wait() {
    clearTimeout(timer); const now = Date.now(), next = Math.min(...(box()?.l || []).filter((e) => e.b > now && !e.x).map((e) => e.b)); if (!Number.isFinite(next)) return;
    timer = setTimeout(() => { for (const x of letters()) if (x.back && x.back >= next && x.back <= Date.now() && !x.r) ping(x, x.g); changed({ back: 1 }); wait(); }, Math.max(50, next - now + 30));
  }

  /* ── 사원들의 메일 ── */
  const ping = (x, text) => { if (G.pc?.app === 'mail' && !document.hidden) return G.sfx?.('chat_pop'); G.phone?.ring({ app: 'mail', arg: { id: x.id }, title: `${x.p.name}의 메일`, text }); };
  net.on('welcome', (m) => { base = m.ml || 0; ready = false; asked = 0; start(); if (base || watched()) load(); });
  net.on('mails', (m) => { const dress = (o) => (x) => ({ ...x, out: o, ...(bodies.has(x.id) ? { m: bodies.get(x.id) } : {}) }); inn = (m.in || []).map(dress(false)); out = (m.out || []).map(dress(true)); ready = true; const hit = sending && out.find((x) => x.p.id === sending.to && x.at > sending.at - 120_000 && x.k === sending.k); if (hit) sending.done({ x: hit }); changed({ list: 1 }); });
  net.on('mail', (m) => {
    if (m.me) { bodies.set(m.id, m.m); const x = { id: m.id, p: m.p, k: m.k, g: m.m.replace(/\s+/g, ' ').slice(0, 60), m: m.m, at: m.at, r: 0, out: true }; if (ready) { out = [x, ...out.filter((y) => y.id !== x.id)]; } if (sending && m.q === sending.q) sending.done({ x }); return changed({ list: 1 }); }
    const x = { id: m.id, p: m.p, k: m.k, g: m.g, at: m.at, r: 0, out: false }; if (ready) inn = [x, ...inn.filter((y) => y.id !== x.id)]; else { base++; load(); } if (shown(x)) ping(x, m.k); changed({ list: 1 });
  });
  net.on('mailo', ({ id, m }) => { bodies.set(id, m); const x = [...inn, ...out].find((y) => y.id === id); if (x) { x.m = m; if (!x.out) x.r = 1; } asking.delete(id); changed({ id }); });
  net.on('mailr', ({ id }) => { const x = out.find((y) => y.id === id); if (x) { x.r = 1; tell({ id, seen: 1 }); } });
  net.on('mailx', ({ ids }) => { const gone = (x) => !ids.includes(x.id); inn = inn.filter(gone); out = out.filter(gone); for (const id of ids) { bodies.delete(id); asking.delete(id); } changed({ gone: ids }); });
  net.on('profile', ({ p }) => { let hit = 0; for (const x of [...inn, ...out]) if (x.p.id === p.id) { x.p = { ...x.p, ...p }; hit = 1; } if (hit) tell({ list: 1 }); });
  net.on('error', (m) => { if (m.code === 'mail' && sending && (m.q === undefined || m.q === sending.q)) sending.done({ error: m.message, told: true }); });
  net.on('down', () => { ready = false; asked = 0; sending?.done({ error: '연결이 끊겨서 메일이 갔는지 확인하지 못했어요. 보낸 메일을 먼저 확인해 주세요.' }); tell({ list: 1 }); });
  const watched = () => G.phone?.app === 'mail' || G.pc?.app === 'mail';

  function start() { if (!G.me?.prof) return; due(); changed({ list: 1 }); wait(); }
  const mail = {
    get ready() { return ready || net.solo; }, get live() { return live(); }, get solo() { return net.solo; }, start, find, unread, answer, answerOf,
    // 받은 것과 보낸 것. 새것이 위
    list: (o) => (o ? out : [...inn, ...letters()]).filter(shown).sort((a, b) => b.at - a.at),
    // 메일함을 열 때마다
    open() { start(); if (!ready) load(); },
    // 한 통을 연다. 본문이 없으면 받아 오고, 처음이면 읽은 것이 된다
    read(x) {
      if (x.L) { if (!x.r) { edit(x.id, (e) => { e.r = 1; if (x.back) e.rb = 1; }); changed({ id: x.id }); } return; }
      if ((x.m === undefined || (!x.out && !x.r)) && live() && !asking.has(x.id)) { asking.set(x.id, setTimeout(() => { asking.delete(x.id); tell({ id: x.id, late: 1 }); }, WAIT)); net.send({ t: 'mailo', id: x.id }); }
    },
    remove(x) { if (x.L) { edit(x.id, (e) => { e.x = 1; }); changed({ gone: [x.id] }); return true; } if (!live()) return false; net.send({ t: 'mailx', id: x.id }); inn = inn.filter((y) => y !== x); out = out.filter((y) => y !== x); changed({ gone: [x.id] }); return true; },
    async report(x, reason) { await net.api('/api/report', { method: 'POST', body: { id: x.p.id, reason, mail: x.id } }); G.hide(x.p.id, true); },
    // 쓰던 메일 { p 받는 사원, k, m }. 창을 닫아도 남는다
    get draft() { return (draft ||= { p: null, k: '', m: '' }); }, set draft(v) { draft = v; },
    // 쓰던 메일을 보낸다. { x } 또는 { error, told 알림으로 이미 띄웠나 }
    send() {
      const { p } = mail.draft, k = tidyTitle(draft.k), m = tidyBody(draft.m); if (sending) return Promise.resolve({ error: '앞의 메일을 보내는 중이에요.' });
      if (!live()) return Promise.resolve({ error: net.solo ? '지금은 혼자 보기라서 사원에게 보낼 수 없어요.' : '연결이 끊겨 있어요. 다시 이어지면 보내 주세요.' });
      return new Promise((ok) => { const t = setTimeout(() => sending?.done({ error: '대답이 없어요. 보낸 메일에 없으면 다시 보내 주세요.' }), WAIT); sending = { q: ++q, to: p.id, k, at: Date.now(), done(r) { clearTimeout(t); sending = null; if (r.x) draft = null; ok(r); } }; net.send({ t: 'mail', to: p.id, k, m, q }); });
    },
    refresh: () => changed({ list: 1 }),
    // 사원증을 바꾸면 앞 사원의 것이 남지 않게 한다
    reset() { clearTimeout(timer); sending?.done({ error: '사원증을 바꿨어요.', told: true }); for (const t of asking.values()) clearTimeout(t); asking.clear(); bodies.clear(); inn = []; out = []; ready = false; base = asked = 0; draft = null; },
  };
  return mail;
}
export const MAX = { k: LIMITS.mailTitle, m: LIMITS.mail };
