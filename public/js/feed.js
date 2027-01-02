// 사내 SNS '사옥피드' 상태 및 서버 통신. 앱은 닫히면 사라지므로 소식은 여기서 들고 있다가 열린 화면에만 알린다.
import { LIMITS } from './shared.js';
import { store } from './net.js';

const WAIT = 7000;
const SOLO_MAX = 40;
export const FEED_FILTERS = [
  { id: 'none', name: '원본', css: 'none' },
  { id: 'film', name: '필름', css: 'contrast(1.08) saturate(0.86) sepia(0.16) brightness(1.02)' },
  { id: 'warm', name: '따뜻함', css: 'sepia(0.24) saturate(1.18) brightness(1.04)' },
  { id: 'cool', name: '시원함', css: 'hue-rotate(-10deg) saturate(1.08) contrast(1.06) brightness(1.02)' },
  { id: 'mono', name: '흑백', css: 'grayscale(1) contrast(1.16)' },
  { id: 'night', name: '사옥야경', css: 'contrast(1.18) saturate(1.22) brightness(0.92)' },
];
const FILTER_MAP = Object.fromEntries(FEED_FILTERS.map((f) => [f.id, f.css]));
export const filterCss = (id) => FILTER_MAP[id] || 'none';

const STRIP = /[\p{Cc}\u2028\u2029\u202A-\u202E\u2066-\u2069\u200B\uFEFF]/gu;
const tidy = (s) => String(s || '').replace(STRIP, (c) => (c === '\n' ? c : '')).split('\n').map((l) => l.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim();

// 선택한 이미지에 필터를 입혀 200KB 이하 JPEG로 압축한다
export async function renderFeedPhoto(blob, flt = 'none', maxBytes = 200 * 1024) {
  let img;
  try {
    img = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    const u = URL.createObjectURL(blob);
    img = await new Promise((ok, no) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = () => no(new Error('사진을 읽지 못했어요.'));
      im.src = u;
    }).finally(() => setTimeout(() => URL.revokeObjectURL(u), 15_000));
  }
  const W = img.naturalWidth || img.width;
  const H = img.naturalHeight || img.height;
  if (!W || !H) throw new Error('사진을 읽지 못했어요.');
  const css = filterCss(flt);
  let best = null;
  for (const side of [1080, 900, 760, 620, 480]) {
    const k = Math.min(1, side / Math.max(W, H));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W * k));
    c.height = Math.max(1, Math.round(H * k));
    const g = c.getContext('2d');
    g.fillStyle = '#121316';
    g.fillRect(0, 0, c.width, c.height);
    if (css !== 'none' && 'filter' in g) g.filter = css;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, c.width, c.height);
    for (const q of [0.85, 0.74, 0.62]) {
      const out = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', q));
      if (out && out.size <= maxBytes) {
        best = { blob: out, w: c.width, h: c.height, dataUrl: '' };
        break;
      }
    }
    if (best) break;
  }
  img.close?.();
  if (!best) throw new Error('사진 용량을 줄이지 못했어요.');
  return best;
}

function blobToDataUrl(blob) {
  return new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => no(new Error('변환 실패'));
    r.readAsDataURL(blob);
  });
}

export function createFeed(G) {
  const { net } = G;
  const me = () => G.me?.prof?.id;
  let all = [], more = false, synced = false;
  let state = 'idle', tail = 'idle', stateT = 0, tailT = 0;
  let last = 0, news = 0, atLeast = 0;
  const unread = new Map();
  const cmts = new Map(); // id -> { list, state }
  const picCache = new Map(); // picId -> { url, busy, lost }
  let sending = null, q = 0, cSending = null, cq = 0;

  const seen = (p) => !G.hidden.has(p.by);
  const tell = (what = {}) => { G.phone?.tell('feed', what); G.pc?.tell('feed', what); };
  const watched = () => G.phone?.app === 'feed' || G.pc?.app === 'feed';
  const tally = () => { G.phone?.count('feed', feed.count); G.pc?.count('feed', feed.count); };
  const arm = (t, run) => { clearTimeout(t); return setTimeout(run, WAIT); };

  const soloList = () => {
    const prof = G.me?.prof || {};
    return (store.get().feed || []).map((p) => ({
      ...p,
      by: me(),
      name: prof.name || '사원',
      dept: prof.dept || '',
      gen: prof.gen || '',
      rank: prof.rank || 'staff',
      ...(p.lk ? { lk: p.lk, me: 1 } : {}),
      ...(p.comments?.length ? { cm: p.comments.length } : {}),
    }));
  };

  function load() {
    if (net.solo) {
      all = soloList();
      more = false;
      synced = true;
      state = 'ready';
      return tell();
    }
    if (state === 'loading') return;
    if (!net.live) { state = 'offline'; return tell(); }
    state = 'loading';
    stateT = arm(stateT, () => { if (state === 'loading') { state = 'error'; tell(); } });
    net.send({ t: 'feeds' });
    tell();
  }

  function older() {
    if (!more || tail === 'loading') return;
    if (!net.live) { tail = 'error'; return tell(); }
    tail = 'loading';
    tailT = arm(tailT, () => { if (tail === 'loading') { tail = 'error'; tell(); } });
    net.send({ t: 'feeds', b: all[all.length - 1].id });
    tell();
  }

  async function loadPic(picId) {
    if (!picId) return;
    if (picId.startsWith('data:')) return;
    const old = picCache.get(picId);
    if (old && (old.url || old.busy || old.lost)) return;
    const e = { busy: true, url: '', lost: false };
    picCache.set(picId, e);
    try {
      const r = await fetch(`/api/feed/pic/${picId}`, { headers: { Authorization: `Bearer ${net.token}` } });
      if (r.ok) {
        const b = await r.blob();
        e.url = URL.createObjectURL(b);
      } else {
        e.lost = true;
      }
    } catch {
      e.lost = true;
    }
    e.busy = false;
    if (picCache.size > 90) {
      const firstKey = picCache.keys().next().value;
      const first = picCache.get(firstKey);
      if (first?.url) URL.revokeObjectURL(first.url);
      picCache.delete(firstKey);
    }
    tell({ pic: picId });
  }

  function picUrl(picId) {
    if (!picId) return '';
    if (picId.startsWith('data:')) return picId;
    const e = picCache.get(picId);
    if (!e) { loadPic(picId); return ''; }
    return e.url || '';
  }

  net.on('feeds', (m) => {
    const low = m.list[m.list.length - 1]?.id ?? 0;
    if (m.b) {
      const end = all[all.length - 1]?.id ?? 0;
      clearTimeout(tailT);
      tail = 'idle';
      all.push(...m.list.filter((p) => p.id < end));
      more = !!m.more;
    } else {
      clearTimeout(stateT);
      const rest = m.more && all.length && low <= all[0].id ? all.filter((p) => p.id < low) : [];
      all = [...m.list, ...rest];
      if (!rest.length) more = !!m.more;
      synced = true;
      state = 'ready';
    }
    tell();
  });

  net.on('welcome', (m) => {
    last = Math.min(store.get().feedSeen || 0, m.feed ?? Infinity);
    news = m.feed || 0;
    if (!unread.has(news)) atLeast = news > last ? 1 : 0;
    for (const id of unread.keys()) if (id > news) unread.delete(id);
    synced = false;
    state = tail = 'idle';
    cmts.clear();
    tally();
    if (watched()) load();
  });

  net.on('down', () => {
    synced = false;
    clearTimeout(stateT);
    clearTimeout(tailT);
    state = 'offline';
    tail = 'idle';
    sending?.('연결이 끊겨서 피드를 올리지 못했어요.');
    cSending?.('연결이 끊겨서 댓글을 올리지 못했어요.');
    tell();
  });

  net.on('feed', ({ p, q: mark }) => {
    const mine = p.by === me();
    if (synced && !all.some((x) => x.id === p.id)) all.unshift(p);
    all.sort((a, b) => b.id - a.id);
    if (mine) {
      if (!feed.count) read(p.id);
      if (sending && mark === q) sending(null, p);
    } else if (p.id > last && seen(p)) {
      unread.set(p.id, p.by);
      tally();
    }
    tell({ added: p.id });
  });

  net.on('unfeed', ({ ids }) => {
    all = all.filter((p) => !ids.includes(p.id));
    for (const id of ids) { unread.delete(id); cmts.delete(id); }
    tally();
    tell();
  });

  net.on('flike', ({ id, lk, me: liked }) => {
    const p = all.find((x) => x.id === id);
    if (!p) return;
    if (lk) p.lk = lk; else delete p.lk;
    if (liked !== undefined) { if (liked) p.me = 1; else delete p.me; }
    tell({ like: id });
  });

  net.on('fcmts', ({ id, list }) => {
    cmts.set(id, { list: list || [], state: 'ready' });
    const p = all.find((x) => x.id === id);
    if (p) { if (list?.length) p.cm = list.length; else delete p.cm; }
    tell({ comments: id });
  });

  net.on('fcmt', ({ id, c, cm, q: mark }) => {
    const p = all.find((x) => x.id === id);
    if (p) { if (cm) p.cm = cm; else delete p.cm; }
    const box = cmts.get(id);
    if (box && c && !box.list.some((x) => x.id === c.id)) box.list.push(c);
    if (c?.by === me() && cSending && mark === cq) cSending(null, c);
    tell({ comments: id });
  });

  net.on('unfcmt', ({ id, cid, cm }) => {
    const p = all.find((x) => x.id === id);
    if (p) { if (cm) p.cm = cm; else delete p.cm; }
    const box = cmts.get(id);
    if (box) box.list = box.list.filter((x) => x.id !== cid);
    tell({ comments: id });
  });

  net.on('profile', ({ p }) => {
    let hit = 0;
    for (const x of all) if (x.by === p.id) { Object.assign(x, { name: p.name, dept: p.dept, gen: p.gen }); hit = 1; }
    for (const box of cmts.values()) for (const c of box.list) if (c.by === p.id) { Object.assign(c, { name: p.name, dept: p.dept, gen: p.gen }); hit = 1; }
    if (hit) tell();
  });

  net.on('error', (m) => {
    if (m.code === 'feed' && (m.q === undefined || m.q === q)) sending?.(m.message);
    if (m.code === 'fcmt' && (m.q === undefined || m.q === cq)) cSending?.(m.message);
  });

  const read = (id) => { if (id > last) { last = id; store.set({ feedSeen: id }); } };

  async function publish({ text = '', loc = '', flt = 'none', photoBlob = null }) {
    const m = tidy(text).slice(0, 300);
    const place = String(loc || '').trim().slice(0, 28);
    if (!m && !photoBlob) return { error: '사진이나 글을 하나 이상 적어 주세요.' };

    let pic = null, w = 0, h = 0;
    if (photoBlob) {
      let processed;
      try {
        processed = await renderFeedPhoto(photoBlob, flt, net.solo ? 90 * 1024 : 200 * 1024);
      } catch (e) {
        return { error: e.message || '사진을 처리하지 못했어요.' };
      }
      w = processed.w;
      h = processed.h;
      if (net.solo) {
        pic = await blobToDataUrl(processed.blob);
      } else {
        if (!net.live) return { error: '연결이 끊겨 있어요.' };
        try {
          const r = await fetch('/api/feed/pic', {
            method: 'POST',
            headers: { Authorization: `Bearer ${net.token}`, 'content-type': 'image/jpeg' },
            body: processed.blob,
          });
          const j = await r.json().catch(() => ({}));
          if (!r.ok || !j.id) return { error: j.message || '사진을 올리지 못했어요.' };
          pic = j.id;
          picCache.set(pic, { busy: false, url: URL.createObjectURL(processed.blob), lost: false });
        } catch {
          return { error: '사진 업로드 중 연결이 끊겼어요.' };
        }
      }
    }

    if (net.solo) {
      const list = store.get().feed || [];
      const item = { id: (list[0]?.id || 0) + 1, m, loc: place, flt, pic, w, h, at: Date.now(), lk: 0, comments: [] };
      store.set({ feed: [item, ...list].slice(0, SOLO_MAX) });
      all = soloList();
      tell({ added: item.id });
      G.fired?.('feed');
      if (pic) G.fired?.('feed:photo');
      return { p: all[0] };
    }

    if (!net.live) return { error: '연결이 끊겨 있어요.' };
    q++;
    const res = await new Promise((ok) => {
      const t = setTimeout(() => sending?.('응답이 없어 피드가 올라가지 않았어요.'), WAIT);
      sending = (error, p) => { clearTimeout(t); sending = null; ok(error ? { error } : { p }); };
      net.send({ t: 'feed', m, loc: place, flt, pic, w, h, q });
    });
    if (res.p) {
      G.fired?.('feed');
      if (pic) G.fired?.('feed:photo');
    }
    return res;
  }

  function remove(id) {
    if (net.solo) {
      store.set({ feed: (store.get().feed || []).filter((p) => p.id !== id) });
      cmts.delete(id);
      all = soloList();
      tell();
      return true;
    }
    if (!net.live) return false;
    net.send({ t: 'unfeed', id });
    return true;
  }

  function like(id) {
    const p = all.find((x) => x.id === id);
    if (!p) return false;
    const next = !p.me;
    if (net.solo) {
      const list = (store.get().feed || []).map((x) => (x.id === id ? { ...x, lk: next ? 1 : 0 } : x));
      store.set({ feed: list });
      all = soloList();
      tell({ like: id });
      if (next) G.fired?.('feed:like');
      return next;
    }
    if (!net.live) return false;
    if (next) { p.me = 1; p.lk = (p.lk || 0) + 1; G.fired?.('feed:like'); }
    else { delete p.me; p.lk = Math.max(0, (p.lk || 0) - 1); if (!p.lk) delete p.lk; }
    net.send({ t: 'flike', id });
    tell({ like: id });
    return next;
  }

  function loadComments(id, force = false) {
    if (net.solo) {
      const prof = G.me?.prof || {};
      const raw = (store.get().feed || []).find((x) => x.id === id)?.comments || [];
      cmts.set(id, { list: raw.map((c) => ({ ...c, postId: id, by: me(), name: prof.name, dept: prof.dept, gen: prof.gen })), state: 'ready' });
      return tell({ comments: id });
    }
    const cur = cmts.get(id);
    if (!force && cur && (cur.state === 'loading' || cur.state === 'ready')) return;
    if (!net.live) { cmts.set(id, { list: cur?.list || [], state: 'error' }); return tell({ comments: id }); }
    cmts.set(id, { list: cur?.list || [], state: 'loading' });
    net.send({ t: 'fcmts', id });
    tell({ comments: id });
  }

  function comment(id, raw) {
    const m = tidy(raw);
    if (!m) return Promise.resolve({ error: '댓글을 입력해 주세요.' });
    if (Array.from(m).length > LIMITS.comment) return Promise.resolve({ error: `댓글은 ${LIMITS.comment}자까지 쓸 수 있어요.` });
    if (net.solo) {
      const prof = G.me?.prof || {};
      let added = null;
      const list = (store.get().feed || []).map((x) => {
        if (x.id !== id) return x;
        const prev = Array.isArray(x.comments) ? x.comments : [];
        added = { id: (prev.at(-1)?.id || 0) + 1, m, at: Date.now() };
        return { ...x, comments: [...prev, added].slice(-60) };
      });
      if (!added) return Promise.resolve({ error: '볼 수 없는 피드예요.' });
      store.set({ feed: list });
      all = soloList();
      loadComments(id, true);
      G.fired?.('feed:cmt');
      return Promise.resolve({ c: { ...added, postId: id, by: me(), name: prof.name, dept: prof.dept, gen: prof.gen } });
    }
    if (!net.live) return Promise.resolve({ error: '연결이 끊겨 있어요.' });
    cq++;
    return new Promise((ok) => {
      const t = setTimeout(() => cSending?.('응답이 없어 댓글을 올리지 못했어요.'), WAIT);
      cSending = (error, c) => { clearTimeout(t); cSending = null; if (!error) G.fired?.('feed:cmt'); ok(error ? { error } : { c }); };
      net.send({ t: 'fcmt', id, m, q: cq });
    });
  }

  function removeComment(postId, cid) {
    if (net.solo) {
      const list = (store.get().feed || []).map((x) => (x.id === postId ? { ...x, comments: (x.comments || []).filter((c) => c.id !== cid) } : x));
      store.set({ feed: list });
      all = soloList();
      loadComments(postId, true);
      return true;
    }
    if (!net.live) return false;
    net.send({ t: 'unfcmt', id: cid });
    return true;
  }

  const feed = {
    get list() { return all.filter(seen); },
    get more() { return more; },
    get state() { return state; },
    get tail() { return tail; },
    get count() { return unread.size + atLeast; },
    mine: (p) => p.by === me(),
    load, older, publish, remove, like, loadComments, comment, removeComment, picUrl,
    commentsOf(id) {
      const box = cmts.get(id);
      return { list: (box?.list || []).filter(seen), state: box?.state || 'idle' };
    },
    open() { if (!synced || net.solo) load(); },
    look() {
      if (state !== 'ready') return;
      read(Math.max(all[0]?.id || 0, net.solo ? 0 : news));
      unread.clear();
      atLeast = 0;
      tally();
    },
    refresh() {
      for (const [id, by] of unread) if (G.hidden.has(by)) unread.delete(id);
      tally();
      tell();
    },
    reset() {
      clearTimeout(stateT);
      clearTimeout(tailT);
      for (const e of picCache.values()) if (e?.url) URL.revokeObjectURL(e.url);
      picCache.clear();
      all = [];
      cmts.clear();
      more = synced = false;
      state = tail = 'idle';
      last = news = atLeast = 0;
      unread.clear();
      tally();
    },
  };
  return feed;
}
