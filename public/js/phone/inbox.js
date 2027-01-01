// 문자 보관소: 앱이 닫혀 있어도 돌면서 문자를 받아 두고, 안 읽은 수와 알림을 맡는다. 화면은 texts.js 이고 약속은 서버의 dm, dms, dmo, dmr, dmx
//   사진을 붙인 말은 x: [번호, 가로, 세로]. 그림은 pics 에서 받고, 보내는 중인 것은 줄에 url 과 blob 이 있다
//   list() 보이는 대화 [{ id, p, last, n }] 새것부터  get(id) { p, l: [{ me, m, at, st, why }], full, r, why }  who(id) 프로필  st: 없음 보냈다, 'wait' 보내는 중, 'bad' 실패
//   load() 목록 묻기  watch(id) 대화를 펴 둔 동안 부르고, 돌려받은 함수로 끝낸다  send(id, 글)  again(id, 줄)  drop(id)  drafts 쓰다 만 글  clips 붙여 놓고 아직 안 보낸 사진  hand 받을 사람을 고르는 동안 들고 있는 사진
import * as daily from '../daily.js';
import { LIMITS } from '../shared.js';
import { createPics, gist, isVideoX } from './pics.js';
export const MAX = LIMITS.text || 200, SHOWN = 60;
const ROWS = 6, KEEP = 300, WAIT = 12_000, SKEW = 120_000;
// 서버는 여섯 줄까지 받는다. 넘치는 줄은 버리지 않고 마지막 줄에 잇는다
export function tidy(s) { const l = String(s).replace(/\r\n?/g, '\n').trim().split('\n'); return (l.length > ROWS ? [...l.slice(0, ROWS - 1), l.slice(ROWS - 1).filter(Boolean).join(' ')] : l).join('\n').slice(0, MAX); }

export function createInbox(G) {
  const { net } = G, all = new Map(), eyes = new Map(), drafts = new Map(), clips = new Map(); let hand = null, ready = false, asked = 0, base = 0, q = 0;
  const live = () => !net.solo && !!net.live, shown = (id) => !G.hidden.has(id), seeing = (id) => eyes.has(id) && !document.hidden && shown(id);
  const of = (id) => { let c = all.get(id); if (!c) all.set(id, (c = { id, p: null, l: [], sum: null, full: false, r: 0, n: 0, why: '' })); return c; };
  const last = (c) => { const a = c.l.at(-1), b = c.sum; return a && b ? (a.st || a.at >= b.at ? a : b) : a || b; };
  const add = (c, x) => { c.l.push(x); if (c.l.length > KEEP) c.l.shift(); };
  // 목록을 받기 전에는 서버가 알려 준 수를 쓴다. 그 안에 가린 사원의 것이 섞였을 수 있으면 목록이 올 때까지 세지 않는다
  const unread = () => (!ready && base ? (G.hidden.size ? 0 : base) : [...all.values()].reduce((a, c) => a + (shown(c.id) ? c.n : 0), 0));
  const changed = () => { G.phone?.count('texts', unread()); G.phone?.tell('texts'); };

  const pics = createPics(G, () => G.phone?.tell('texts'));
  const load = () => { if (Date.now() - asked < 5000 || !live()) return; asked = Date.now(); net.send({ t: 'dms' }); }, fetch = (id) => { if (live()) net.send({ t: 'dmo', id }); }, read = (c) => { c.n = 0; net.send({ t: 'dmr', id: c.id }); };
  const bad = (x, why, lost) => { x.st = 'bad'; x.why = why; x.lost = !!lost; };
  // 사진·동영상은 웹소켓에 싣기에 커서 따로 올린다. 답이 오기 전에 다시 이어져 같은 말을 이미 받았으면 하나만 남긴다
  async function post(id, x) {
    const isVid = isVideoX(x.x);
    const ext = isVid ? (/mp4/i.test(x.blob.type || '') ? 'mp4' : 'webm') : 'jpg';
    const f = new FormData(); f.append('to', id); f.append('m', x.m); f.append('w', x.x[1]); f.append('h', x.x[2]);
    if (isVid && x.x[4]) f.append('dur', String(x.x[4]));
    f.append('img', x.blob, isVid ? `video.${ext}` : 'photo.jpg');
    try { const v = await net.api('/api/pic', { method: 'POST', body: f }); pics.keep(v.x[0], x.blob, x.url, x.posterUrl || ''); const c = of(id); if (c.l.some((y) => y !== x && y.me && y.at === v.at)) c.l = c.l.filter((y) => y !== x); Object.assign(x, { m: v.m, at: v.at, x: v.x, st: '', why: '', blob: null, url: '', posterUrl: '' }); }
    catch (e) { bad(x, e.message, !e.status); } changed();
  }
  function fire(id, x) { if (!live()) return bad(x, '연결이 끊겨 있어요.'); if (x.blob) return post(id, x); net.send({ t: 'dm', to: id, m: x.m, q: x.q }); setTimeout(() => { if (x.st === 'wait') { bad(x, '보냈는지 확인하지 못했어요.', true); changed(); } }, WAIT); }
  function send(id, text, pic) { const m = tidy(text); if (!m && !pic) return false; const isVid = pic?.kind === 'video'; const x = { me: 1, m, at: Date.now(), q: ++q, st: 'wait', why: '', ...(pic ? { x: isVid ? ['', pic.w, pic.h, 'v', pic.dur || 0] : ['', pic.w, pic.h], blob: pic.blob, url: pic.url, posterUrl: pic.posterUrl || '' } : {}) }; add(of(id), x); fire(id, x); changed(); return true; }
  function again(id, x) { const c = all.get(id); if (!c || x.st !== 'bad') return; c.l = c.l.filter((y) => y !== x); send(id, x.m, x.blob ? { kind: isVideoX(x.x) ? 'video' : 'image', blob: x.blob, url: x.url, posterUrl: x.posterUrl || '', w: x.x[1], h: x.x[2], dur: x.x[4] || 0 } : null); }
  function watch(id) { eyes.set(id, (eyes.get(id) || 0) + 1); const c = of(id); if (!c.full) fetch(id); else if (c.n) read(c); changed(); return () => { const n = eyes.get(id) - 1; n > 0 ? eyes.set(id, n) : eyes.delete(id); }; }
  function drop(id) { if (!live()) return false; all.delete(id); drafts.delete(id); clips.delete(id); net.send({ t: 'dmx', id }); changed(); return true; }

  net.on('welcome', (m) => { base = m.dm || 0; asked = 0; for (const c of all.values()) c.full = false; if (base || ready) load(); for (const id of eyes.keys()) if (shown(id)) fetch(id); changed(); });
  net.on('dms', (m) => {
    const l = (m.l || []).filter((x) => x.p?.id), got = new Set(l.map((x) => x.p.id)); ready = true; base = 0;
    for (const x of l) { const c = of(x.p.id); c.p = x.p; c.sum = { me: x.me ? 1 : 0, m: x.m, at: x.at, x: x.x }; c.n = seeing(c.id) ? 0 : x.n || 0; }
    if (l.length < SHOWN) for (const c of all.values()) if (!got.has(c.id)) { c.sum = null; c.n = 0; c.l = c.l.filter((x) => x.st); } changed();
  });
  net.on('dmo', (m) => {
    // 답을 못 받고 끊긴 말이 사실은 갔으면 실패로 남기지 않는다
    const c = of(m.id), known = new Set(c.l.filter((x) => x.me && !x.st).map((x) => x.at)), got = (m.l || []).map(([me, t, at, x]) => ({ me: me ? 1 : 0, m: t, at, x })), went = (x) => x.lost && got.some((y) => y.me && y.m === x.m && !y.x === !x.x && !known.has(y.at) && y.at > x.at - SKEW);
    if (m.p) c.p = m.p; Object.assign(c, { l: [...got, ...c.l.filter((x) => x.st && !went(x))], sum: null, full: true, r: m.r || 0, n: 0, why: '' }); changed();
  });
  net.on('dm', (m) => {
    const c = of(m.id); if (m.p) c.p = m.p;
    if (m.me) { const x = c.l.find((y) => y.st && y.q === m.q); if (x) Object.assign(x, { m: m.m, at: m.at, st: '', why: '' }); else add(c, { me: 1, m: m.m, at: m.at, x: m.x }); return changed(); }
    add(c, { me: 0, m: m.m, at: m.at, x: m.x }); if (seeing(c.id)) read(c); else { c.n++; if (!ready && base) base++; } changed();
    if (!seeing(c.id) && shown(c.id)) G.phone?.ring({ app: 'texts', arg: { to: c.id }, title: who(c.id)?.name || '새 문자', text: gist(m) });
  });
  net.on('dmr', (m) => { const c = all.get(m.id); if (c) { c.r = Math.max(c.r, m.at || 0); changed(); } });
  // 지운 뒤에 새로 보내고 있는 말은 남긴다
  net.on('dmx', (m) => { const c = all.get(m.id), l = c?.l.filter((x) => x.st === 'wait'); if (!c) return; all.delete(m.id); if (l.length) of(m.id).l = l; changed(); });
  net.on('error', (m) => { if (m.code !== 'dm') return; let x = null; if (m.q != null) for (const c of all.values()) x ||= c.l.find((y) => y.st && y.q === m.q); if (x) bad(x, m.message); else if (all.has(m.to)) all.get(m.to).why = m.message; changed(); });
  net.on('down', () => { for (const c of all.values()) for (const x of c.l) if (x.st === 'wait' && !x.blob) bad(x, '연결이 끊겨서 보냈는지 확인하지 못했어요.', true); changed(); });
  document.addEventListener('visibilitychange', () => { let n = 0; for (const id of eyes.keys()) { const c = all.get(id); if (c?.n && seeing(id)) { read(c); n++; } } if (n) changed(); });
  // 가리거나 다시 보이게 하면 수와 목록도 바뀐다
  for (const k of ['hide', 'unhideAll']) { const f = G[k]; G[k] = (...a) => { f.apply(G, a); changed(); }; }

  // 접속한 사원은 지금 모습, 아니면 서버가 준 모습, 그것도 없으면 명함에 적힌 모습
  function who(id) { return G.people.get(id)?.prof || all.get(id)?.p || daily.cards().find((p) => p.id === id) || null; }
  return {
    drafts, clips, pics, get hand() { return hand; }, set hand(v) { hand = v; }, who, load, watch, send, again, drop, get: (id) => all.get(id), get ready() { return ready; }, get live() { return live(); },
    list: () => [...all.values()].filter((c) => shown(c.id) && last(c)).map((c) => ({ id: c.id, p: who(c.id), last: last(c), n: c.n })).sort((a, b) => b.last.at - a.last.at),
    reset() { all.clear(); eyes.clear(); drafts.clear(); clips.clear(); pics.clear(); hand = null; ready = false; asked = base = 0; changed(); },
  };
}
