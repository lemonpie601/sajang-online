// 문자 보관소(1:1 + 단톡방): 앱이 닫혀 있어도 돌면서 문자를 받아 두고, 안 읽은 수와 알림을 맡는다.
// 화면은 texts.js 이고 약속은 서버의 dm, dms, dmo, dmr, dmx, gnew, ginv, gren
import * as daily from '../daily.js';
import { LIMITS } from '../shared.js';
import { createPics, gist, isVideoX } from './pics.js';
export const MAX = LIMITS.text || 200, SHOWN = 60;
export const isGroup = (id) => typeof id === 'string' && id.startsWith('g_');
const ROWS = 6, KEEP = 300, WAIT = 12_000, SKEW = 120_000;
// 서버는 여섯 줄까지 받는다. 넘치는 줄은 버리지 않고 마지막 줄에 잇는다
export function tidy(s) { const l = String(s).replace(/\r\n?/g, '\n').trim().split('\n'); return (l.length > ROWS ? [...l.slice(0, ROWS - 1), l.slice(ROWS - 1).filter(Boolean).join(' ')] : l).join('\n').slice(0, MAX); }

export function createInbox(G) {
  const { net } = G, all = new Map(), eyes = new Map(), drafts = new Map(), clips = new Map();
  let hand = null, ready = false, asked = 0, base = 0, q = 0, gq = 0, making = null;
  const live = () => !net.solo && !!net.live, shown = (id) => isGroup(id) || !G.hidden.has(id), seeing = (id) => eyes.has(id) && !document.hidden && shown(id);
  const of = (id) => { let c = all.get(id); if (!c) all.set(id, (c = { id, p: null, g: null, u: {}, l: [], sum: null, full: false, r: 0, rmap: {}, n: 0, why: '' })); return c; };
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
  function send(id, text, pic) { const m = tidy(text); if (!m && !pic) return false; const isVid = pic?.kind === 'video'; const x = { me: 1, by: G.me?.prof?.id || '', m, at: Date.now(), q: ++q, st: 'wait', why: '', ...(pic ? { x: isVid ? ['', pic.w, pic.h, 'v', pic.dur || 0] : ['', pic.w, pic.h], blob: pic.blob, url: pic.url, posterUrl: pic.posterUrl || '' } : {}) }; add(of(id), x); fire(id, x); changed(); return true; }
  function again(id, x) { const c = all.get(id); if (!c || x.st !== 'bad') return; c.l = c.l.filter((y) => y !== x); send(id, x.m, x.blob ? { kind: isVideoX(x.x) ? 'video' : 'image', blob: x.blob, url: x.url, posterUrl: x.posterUrl || '', w: x.x[1], h: x.x[2], dur: x.x[4] || 0 } : null); }
  function watch(id) { eyes.set(id, (eyes.get(id) || 0) + 1); const c = of(id); if (!c.full) fetch(id); else if (c.n) read(c); changed(); return () => { const n = eyes.get(id) - 1; n > 0 ? eyes.set(id, n) : eyes.delete(id); }; }
  function drop(id) { if (!live()) return false; all.delete(id); drafts.delete(id); clips.delete(id); net.send({ t: 'dmx', id }); changed(); return true; }

  function createGroup(name, members) {
    if (!live()) return Promise.resolve({ error: '연결이 끊겨 있어요.' });
    gq += 1;
    const mark = gq;
    return new Promise((ok) => {
      const t = setTimeout(() => { if (making?.q === mark) { making = null; ok({ error: '대답이 없어서 단톡방을 만들지 못했어요.' }); } }, WAIT);
      making = { q: mark, done(res) { clearTimeout(t); making = null; ok(res); } };
      net.send({ t: 'gnew', name, members, q: mark });
    });
  }
  function inviteGroup(id, members) { if (!live()) return false; net.send({ t: 'ginv', id, members }); return true; }
  function renameGroup(id, name) { if (!live()) return false; net.send({ t: 'gren', id, name }); return true; }

  net.on('welcome', (m) => { base = m.dm || 0; asked = 0; for (const c of all.values()) c.full = false; if (base || ready) load(); for (const id of eyes.keys()) if (shown(id)) fetch(id); changed(); });
  net.on('dms', (m) => {
    const l = (m.l || []).filter((x) => x.p?.id || x.g?.id), got = new Set(l.map((x) => x.g?.id || x.p.id)); ready = true; base = 0;
    for (const x of l) {
      const cid = x.g?.id || x.p.id, c = of(cid);
      if (x.g) c.g = x.g; else c.p = x.p;
      c.sum = { me: x.me ? 1 : 0, by: x.by || '', m: x.m, at: x.at, x: x.x };
      c.n = seeing(c.id) ? 0 : x.n || 0;
    }
    if (l.length < SHOWN) for (const c of all.values()) if (!got.has(c.id)) { c.sum = null; c.n = 0; c.l = c.l.filter((x) => x.st); }
    changed();
  });
  net.on('dmo', (m) => {
    // 답을 못 받고 끊긴 말이 사실은 갔으면 실패로 남기지 않는다
    const c = of(m.id), known = new Set(c.l.filter((x) => x.me && !x.st).map((x) => x.at));
    const got = (m.l || []).map(([me, t, at, x, by]) => ({ me: me ? 1 : 0, m: t, at, x: x || undefined, by: by || (me ? G.me?.prof?.id : m.id) }));
    const went = (x) => x.lost && got.some((y) => y.me && y.m === x.m && !y.x === !x.x && !known.has(y.at) && y.at > x.at - SKEW);
    if (m.p) c.p = m.p;
    if (m.g) c.g = m.g;
    if (m.u) Object.assign(c.u, m.u);
    Object.assign(c, {
      l: [...got, ...c.l.filter((x) => x.st && !went(x))],
      sum: null, full: true,
      r: typeof m.r === 'number' ? m.r : 0,
      rmap: m.r && typeof m.r === 'object' ? { ...m.r } : {},
      n: 0, why: '',
    });
    changed();
  });
  net.on('dm', (m) => {
    const c = of(m.id), grp = isGroup(m.id);
    if (m.g) c.g = m.g;
    if (!grp && m.p) c.p = m.p;
    if (grp && m.p && m.by) c.u[m.by] = m.p;
    if (m.me) {
      const x = c.l.find((y) => y.st && y.q === m.q);
      if (x) Object.assign(x, { m: m.m, at: m.at, by: m.by || x.by, st: '', why: '' });
      else add(c, { me: 1, by: m.by || G.me?.prof?.id, m: m.m, at: m.at, x: m.x });
      return changed();
    }
    const muted = grp && m.by && G.hidden.has(m.by);
    add(c, { me: 0, by: m.by || m.id, m: m.m, at: m.at, x: m.x });
    if (seeing(c.id)) read(c);
    else if (!muted) { c.n++; if (!ready && base) base++; }
    changed();
    if (!seeing(c.id) && shown(c.id) && !muted) {
      const title = grp ? (c.g?.name || '단톡방') : (who(c.id)?.name || '새 문자');
      const sender = grp ? (memberOf(c.id, m.by)?.name || '') : '';
      G.phone?.ring({ app: 'texts', arg: { to: c.id }, title, text: sender ? `${sender}: ${gist(m)}` : gist(m) });
    }
  });
  net.on('dmr', (m) => {
    const c = all.get(m.id);
    if (!c) return;
    if (isGroup(m.id) && m.by) c.rmap[m.by] = Math.max(c.rmap[m.by] || 0, m.at || 0);
    else c.r = Math.max(c.r, m.at || 0);
    changed();
  });
  net.on('gnew', (m) => {
    if (!m.g?.id) return;
    const c = of(m.g.id);
    c.g = m.g;
    if (!c.sum && !c.l.length) c.sum = { me: 0, by: '', m: '', at: m.at || Date.now() };
    if (making && m.q === making.q) making.done({ g: m.g });
    changed();
  });
  net.on('gm', (m) => {
    if (!m.g?.id) return;
    const c = of(m.g.id);
    c.g = m.g;
    if (m.at && c.sum) c.sum.at = Math.max(c.sum.at, m.at);
    changed();
  });
  // 지운 뒤에 새로 보내고 있는 말은 남긴다
  net.on('dmx', (m) => { const c = all.get(m.id), l = c?.l.filter((x) => x.st === 'wait'); if (!c) return; all.delete(m.id); if (l.length) of(m.id).l = l; changed(); });
  net.on('error', (m) => {
    if (m.code === 'gnew' && making && (m.q === undefined || m.q === making.q)) return making.done({ error: m.message });
    if (m.code !== 'dm') return;
    let x = null; if (m.q != null) for (const c of all.values()) x ||= c.l.find((y) => y.st && y.q === m.q);
    if (x) bad(x, m.message); else if (all.has(m.to)) all.get(m.to).why = m.message;
    changed();
  });
  net.on('down', () => {
    making?.done({ error: '연결이 끊겨 있어요.' });
    for (const c of all.values()) for (const x of c.l) if (x.st === 'wait' && !x.blob) bad(x, '연결이 끊겨서 보냈는지 확인하지 못했어요.', true);
    changed();
  });
  document.addEventListener('visibilitychange', () => { let n = 0; for (const id of eyes.keys()) { const c = all.get(id); if (c?.n && seeing(id)) { read(c); n++; } } if (n) changed(); });
  // 가리거나 다시 보이게 하면 수와 목록도 바뀐다
  for (const k of ['hide', 'unhideAll']) { const f = G[k]; G[k] = (...a) => { f.apply(G, a); changed(); }; }

  // 접속한 사원은 지금 모습, 아니면 서버가 준 모습, 그것도 없으면 명함에 적힌 모습
  function who(id) { return G.people.get(id)?.prof || all.get(id)?.p || daily.cards().find((p) => p.id === id) || null; }
  function memberOf(gid, uid) {
    if (!uid) return null;
    if (uid === G.me?.prof?.id) return G.me.prof;
    const c = all.get(gid);
    return G.people.get(uid)?.prof || c?.g?.members?.find((p) => p.id === uid) || c?.u?.[uid] || daily.cards().find((p) => p.id === uid) || null;
  }
  function unreadBy(gid, at, senderId) {
    const c = all.get(gid);
    if (!c?.g?.members) return 0;
    let n = 0;
    for (const m of c.g.members) {
      if (m.id === senderId || m.id === G.me?.prof?.id) continue;
      if ((c.rmap[m.id] || 0) < at) n += 1;
    }
    return n;
  }

  return {
    drafts, clips, pics, get hand() { return hand; }, set hand(v) { hand = v; },
    who, memberOf, unreadBy, load, watch, send, again, drop,
    createGroup, inviteGroup, renameGroup,
    get: (id) => all.get(id), get ready() { return ready; }, get live() { return live(); },
    groups: () => [...all.values()].filter((c) => isGroup(c.id) && c.g).sort((a, b) => (last(b)?.at || 0) - (last(a)?.at || 0)),
    list: () => [...all.values()].filter((c) => shown(c.id) && (last(c) || c.g)).map((c) => ({ id: c.id, p: isGroup(c.id) ? null : who(c.id), g: c.g, last: last(c) || { me: 0, by: '', m: '', at: 0 }, n: c.n })).sort((a, b) => b.last.at - a.last.at),
    reset() { making?.done({ error: '사원증을 바꿨어요.' }); all.clear(); eyes.clear(); drafts.clear(); clips.clear(); pics.clear(); hand = null; ready = false; asked = base = 0; changed(); },
  };
}
