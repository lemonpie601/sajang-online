// 트윗: 서버에 X_CLIENT_ID 가 설정돼 있으면 X 계정 연결(OAuth 2.0)로 이미지를 자동 첨부해 바로 올린다.
// 설정이 없거나 수동 공유를 고르면, 컴퓨터에서는 그림 복사 + X 창 열기, 휴대폰에서는 OS 공유 창으로 보낸다.
// 링크는 그림이 큰 카드로 붙는 /s/ 주소라서, 수동으로 붙여 넣지 않아도 그림이 보인다.
import { blankTab, close, h, open, toast } from './ui.js';
import { icon } from './icons.js';
import { copyTweet, inApp, keepImage } from './inapp.js';
import * as studio from './studio.js';
const FILES = { pass: '사옥_출입증', log: '근무일지', photo: '사옥_사진' }, HOLD = 1900;
const URL_RE = /(?:https?:\/\/|www\.|\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:com|net|org|kr|co|io|dev|app|me|gg|tv|be|ly|jp|ai|xyz|site|shop|store|link|page|blog|info|biz|edu|gov|ac)\b)/i;
const mac = () => /Mac/.test(navigator.platform || navigator.userAgent), coarse = () => matchMedia('(pointer:coarse)').matches, rest = (ms) => new Promise((ok) => setTimeout(ok, ms));

// X의 글자 수: 한글과 그림글자는 두 자, 링크는 길이와 상관없이 23자. 280자를 넘으면 해시태그 줄은 두고 앞 글을 줄인다
const cost = (s) => [...s].reduce((n, c) => { const p = c.codePointAt(0); return n + (p <= 4351 || (p >= 8192 && p <= 8205) || (p >= 8208 && p <= 8223) || (p >= 8242 && p <= 8247) ? 1 : 2); }, 0);
export function fit(text, max = 280 - 24) {
  const l = String(text).trim().split('\n'); while (cost(l.join('\n')) > max) { const body = l.length > 1 && l[l.length - 1].startsWith('#') ? l.slice(0, -1) : l, i = body.reduce((b, s, n) => (cost(s) > cost(l[b]) ? n : b), 0), cut = [...l[i].replace(/…$/, '')]; if (cut.length < 2) break; l[i] = `${cut.slice(0, -1).join('').trimEnd()}…`; } return l.join('\n');
}

const pngOf = (canvas) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('이미지를 만들지 못했어요. 다시 눌러 주세요.'))), 'image/png'));
export async function saveImage(canvas, kind) { if (inApp && coarse()) { keepImage(canvas, '이미지 저장'); return true; } try { const a = h('a', { href: URL.createObjectURL(await pngOf(canvas)), download: `${FILES[kind] || '사옥'}.png` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true; } catch (x) { toast(x.message); return false; } }
const jpg = (blob) => new File([blob], 'sajang.jpg', { type: 'image/jpeg' });
const canSend = () => { try { return coarse() && !!navigator.canShare?.({ files: [jpg(new Blob(['x']))], text: 'x' }); } catch { return false; } };
// 그림을 서버에 맡기고 링크를 받는다. 같은 그림이면 다시 올리지 않는다. 서버가 없으면 사이트 주소를 쓴다
const sent = new WeakMap();
function linkOf(G, canvas, kind) {
  let p = sent.get(canvas); if (p) return p;
  p = studio.toBlob(canvas).then(async (blob) => ({ url: G.net.solo ? new URL('./', location.href).href : new URL((await G.net.api(`/api/share?kind=${kind}`, { method: 'POST', body: blob })).url, location.href).href })); sent.set(canvas, p); p.catch(() => sent.delete(canvas)); return p;
}
// 공유 창과 X 직접 게시에 쓰는 그림은 줄이지 않는다
const files = new WeakMap(), fileOf = (canvas) => { let p = files.get(canvas); if (!p) { files.set(canvas, p = studio.toBlob(canvas, { big: true }).then(jpg)); p.catch(() => files.delete(canvas)); } return p; };
const intent = (text, url) => `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;

// 서버가 X OAuth 직접 게시를 지원하는지 한 번만 확인한다
let xCap = null, xProbe = null;
function probeX() {
  if (xCap !== null) return Promise.resolve(xCap);
  xProbe ??= fetch('/api/config', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : {})).then((c) => { xCap = Boolean(c?.x); return xCap; }).catch(() => { xCap = false; return false; });
  return xProbe;
}

// 새 창은 X로 넘어가기 전에 무엇을 하면 되는지 크게 보여 준다
function board(w, lines) {
  try { const d = w.document; d.title = '트윗 준비 중'; d.body.style.cssText = 'margin:0;min-height:100vh;display:grid;place-content:center;gap:14px;padding:24px;box-sizing:border-box;text-align:center;background:#0e0e11;color:#f4f4f2;font:600 17px/1.5 "Apple SD Gothic Neo","Malgun Gothic",sans-serif;word-break:keep-all'; d.body.replaceChildren(...lines.map((t, i) => { const p = d.createElement('p'); p.textContent = t; p.style.cssText = `margin:0;${i ? '' : 'font-size:23px;font-weight:800'}`; return p; })); } catch { /* 창에 쓸 수 없으면 게임 화면의 알림만 */ }
}
async function byPaste(G, canvas, kind, text) {
  // 복사는 누른 순간에, 이 창이 앞에 있을 때 시작해야 한다. 새 창은 복사가 끝난 뒤에 연다
  let copied = false; try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngOf(canvas) })]); copied = true; } catch { /* 막혔거나 지원하지 않으면 파일로 */ }
  const kept = copied || await saveImage(canvas, kind), key = mac() ? '⌘V' : 'Ctrl+V', tip = copied ? `트윗 창에서 ${key}를 누르면 이미지가 붙어요.` : kept ? '저장한 이미지를 트윗 창에 끌어다 놓아 주세요.' : '링크에 이미지가 카드로 붙어요.';
  const w = window.open('', '_blank', 'popup,width=620,height=740'); if (w) board(w, [copied ? '이미지를 복사했어요' : kept ? '이미지를 저장했어요' : '트윗을 준비하고 있어요', tip]); toast(`${copied ? '이미지를 복사했어요. ' : kept ? '이미지를 저장했어요. ' : ''}${tip}`, 12000);
  try {
    const [{ url }] = await Promise.all([linkOf(G, canvas, kind), rest(w ? HOLD : 0)]), to = intent(text, url);
    if (w && !w.closed) { w.opener = null; w.location = to; } else if (!w && !window.open(to, '_blank')) return { again: to }; // 새 창이 막혔으면 한 번 더 누르게 한다
  } catch (x) { w?.close(); throw x; }
}
const again = new WeakSet();
async function bySheet(G, canvas, kind, text) {
  const [{ url }, file] = await Promise.all([linkOf(G, canvas, kind), fileOf(canvas)]); try { await navigator.share({ files: [file], text: `${text}\n${url}` }); } catch (x) { if (x.name === 'AbortError') return; if (x.name === 'NotAllowedError' && !(inApp && again.has(canvas))) { again.add(canvas); return { again: true }; } if (inApp) return copyTweet(canvas, text, url); throw new Error('공유 창을 열지 못했어요. 링크로 트윗을 눌러 주세요.'); }
}
// 앱 안의 화면은 새 창도 파일 저장도 막혀 있어서, 복사해 붙여 넣게 한다
const byCopy = async (G, canvas, kind, text) => copyTweet(canvas, text, (await linkOf(G, canvas, kind)).url);
async function byLink(G, canvas, kind, text) {
  const w = window.open('', '_blank'); try { const { url } = await linkOf(G, canvas, kind), to = intent(text, url); if (w) { w.opener = null; w.location = to; } else location.href = to; } catch (x) { w?.close(); throw x; }
}

// X OAuth 2.0 팝업 연결. 클릭 직후 동기적으로 팝업을 열어 팝업 차단을 피한다
async function connectX(G) {
  const w = window.open('', '_blank', 'popup,width=560,height=720');
  if (!w) throw new Error('팝업이 막혔어요. 팝업을 허용하고 다시 눌러 주세요.');
  board(w, ['X 연결을 준비하고 있어요', '잠시만 기다려 주세요.']);
  let start;
  try { start = await G.net.api('/api/x/start', { method: 'POST' }); } catch (x) { w.close(); throw x; }
  return new Promise((resolve) => {
    let done = false;
    const finish = (res) => { if (done) return; done = true; removeEventListener('message', onMsg); clearInterval(poll); resolve(res); };
    const onMsg = (e) => { if (e.origin === location.origin && e.data?.type === 'sajang-x') finish(e.data); };
    addEventListener('message', onMsg);
    const poll = setInterval(() => { if (w.closed) finish({ ok: false, message: 'X 연결 창이 닫혔어요.' }); }, 400);
    w.location = start.url;
  });
}

// 이미지 자동 첨부 트윗 창
async function composeDirect(G, { canvas, kind, text }) {
  let state = await G.net.api('/api/x/status');
  if (!state.enabled) { xCap = false; return tweet(G, { canvas, kind, text, classic: true }); }
  const blob = await fileOf(canvas), preview = URL.createObjectURL(blob);
  let keepPreview = false;
  const ta = h('textarea', { rows: 4, value: fit(text, 280), 'aria-label': '트윗 글' });
  const count = h('p', { className: 'note' });
  const statusEl = h('p', { className: 'note' });
  const errEl = h('p', { className: 'err', hidden: true });
  const unlinkBtn = h('button', { type: 'button', className: 'quiet', textContent: 'X 연결 해제' });
  const postBtn = h('button', { type: 'button', className: 'main' });
  const fallbackBtn = h('button', { type: 'button', onclick: (e) => tweet(G, { canvas, kind, text: ta.value, btn: e.currentTarget, classic: true }) }, icon('out'), 'X 창으로 열기');

  const syncCount = () => {
    const n = cost(ta.value), over = n > 280, hasUrl = URL_RE.test(ta.value), noQuota = state.left <= 0 || state.mineLeft <= 0;
    count.textContent = hasUrl
      ? '링크(URL)가 들어가면 자동 첨부를 쓸 수 없어요. 링크를 빼거나 X 창으로 열어 주세요.'
      : `글자 수 ${n} / 280 · 오늘 남은 자동 첨부 ${state.mineLeft}/${state.mineCap}회 (사옥 전체 ${state.left}/${state.cap}회)`;
    count.className = over || hasUrl ? 'err' : 'note';
    postBtn.disabled = over || hasUrl || noQuota;
  };
  const syncState = () => {
    statusEl.textContent = state.left <= 0
      ? '오늘 사옥의 자동 첨부 한도를 다 썼어요. 아래 "X 창으로 열기"를 이용해 주세요.'
      : state.mineLeft <= 0
        ? `오늘 내 자동 첨부 한도(${state.mineCap}회)를 다 썼어요. 아래 "X 창으로 열기"를 이용해 주세요.`
        : state.connected
          ? `${state.handle ? `@${state.handle} ` : ''}계정에 연결되어 있어요. 누르면 이미지가 자동으로 첨부돼요.`
          : 'X 계정을 한 번만 연결하면 다음부터는 클릭 한 번으로 이미지가 자동 첨부돼요.';
    unlinkBtn.hidden = !state.connected;
    postBtn.replaceChildren(icon('x'), state.connected ? '이미지 첨부해서 바로 트윗' : 'X 연결하고 이미지 첨부 트윗');
    syncCount();
  };
  const setErr = (m) => { errEl.textContent = m || ''; errEl.hidden = !m; };

  const sendNow = async () => {
    setErr('');
    if (cost(ta.value) > 280 || URL_RE.test(ta.value) || state.left <= 0 || state.mineLeft <= 0) return;
    postBtn.disabled = true; postBtn.setAttribute('aria-busy', 'true');
    try {
      if (!state.connected) {
        const res = await connectX(G);
        if (!res.ok) { if (res.message) setErr(res.message); return; }
        state = { ...state, connected: true, handle: res.handle || '' };
        syncState();
        toast(state.handle ? `@${state.handle} 계정을 연결했어요. 트윗을 올리는 중이에요.` : 'X 계정을 연결했어요. 트윗을 올리는 중이에요.');
      }
      const fd = new FormData();
      fd.append('text', ta.value.trim());
      fd.append('kind', kind);
      fd.append('img', blob, 'sajang.jpg');
      const r = await G.net.api('/api/x/tweet', { method: 'POST', body: fd });
      G.sfx?.('success');
      toast('이미지와 함께 트윗을 올렸어요!', 6000);
      keepPreview = true;
      open('트윗을 올렸어요', [
        h('div', { className: 'desk' }, h('img', { className: 'shot', src: preview, alt: '올린 이미지' })),
        h('p', { className: 'lead', textContent: r.handle ? `@${r.handle} 계정에 이미지가 첨부되어 올라갔어요.` : '이미지가 첨부되어 올라갔어요.' }),
        h('div', { className: 'row foot' }, h('button', { type: 'button', className: 'main', onclick: () => blankTab(r.url) }, icon('out'), '올린 트윗 보기'), h('button', { type: 'button', textContent: '닫기', onclick: close })),
      ], { close: () => URL.revokeObjectURL(preview), sound: null });
    } catch (x) {
      if (x.code === 'x_auth') { state = { ...state, connected: false, handle: '' }; syncState(); }
      if (x.code === 'x_budget') { state = { ...state, left: 0 }; syncState(); }
      if (x.code === 'x_mine') { state = { ...state, mineLeft: 0 }; syncState(); }
      setErr(x.message);
      G.sfx?.('error');
    } finally {
      syncCount();
      postBtn.removeAttribute('aria-busy');
    }
  };

  unlinkBtn.onclick = async () => {
    unlinkBtn.disabled = true;
    try { await G.net.api('/api/x', { method: 'DELETE' }); state = { ...state, connected: false, handle: '' }; syncState(); toast('X 계정 연결을 해제했어요.'); }
    catch (x) { toast(x.message); }
    finally { unlinkBtn.disabled = false; }
  };
  postBtn.onclick = sendNow;
  ta.addEventListener('input', syncCount);
  syncState();

  open('이미지와 함께 트윗', [
    h('div', { className: 'desk' }, h('img', { className: 'shot', src: preview, alt: '트윗에 첨부될 이미지' })),
    h('label', { className: 'field' }, '트윗 내용', ta),
    count,
    statusEl,
    errEl,
    h('div', { className: 'row tail' }, unlinkBtn),
    h('div', { className: 'row foot' }, postBtn, fallbackBtn),
  ], { close: () => { if (!keepPreview) URL.revokeObjectURL(preview); }, kind: 'log' });
}

// 어디서나 이것 하나로 트윗한다. canvas: 붙일 그림, kind: pass | log | photo, text: 트윗 글, btn: 누른 단추, link: 휴대폰에서도 공유 창 없이 링크만
export async function tweet(G, { canvas, kind = 'photo', text = '', btn = null, link = false, classic = false }) {
  if (G.net.solo && window.self !== window.top) return toast('여기는 미리보기라 트윗 창이 안 열려요. 사이트를 올린 뒤에는 바로 열려요.', 6000);
  if (!classic && !link && !G.net.solo && !inApp && (xCap === true || (xCap === null && await probeX()))) {
    if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); }
    try { await composeDirect(G, { canvas, kind, text }); } catch (x) { toast(x.message); G.sfx?.('error'); } finally { if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); } }
    return;
  }
  const t = fit(text), way = !coarse() ? byPaste : link || !canSend() ? (inApp ? byCopy : byLink) : bySheet; if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); }
  try { const r = await way(G, canvas, kind, t); if (r?.again) toast(r.again === true ? '준비됐어요. 한 번 더 누르면 공유 창이 열려요.' : '새 창이 막혔어요. 팝업을 허용하고 한 번 더 눌러 주세요.', 7000); else G.sfx?.('success'); }
  catch (x) { toast(x.message); G.sfx?.('error'); } finally { if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); } }
}
// 그림 아래에 놓는 단추 줄. get 은 지금 그림(canvas), text 는 지금 글을 돌려주는 함수
export function tweetRow(G, { get, kind, text, last = true }) {
  if (!G.net.solo && xCap === null) probeX();
  const b = (ic, t, props) => h('button', props, icon(ic), t), go = (link) => (e) => tweet(G, { canvas: get(), kind, text: text(), btn: e.currentTarget, link });
  return h('div', { className: last ? 'row foot' : 'row pair' }, b('x', '트윗하기', { className: last ? 'main' : '', onclick: go(false) }), canSend() && b('out', '링크로 트윗', { onclick: go(true) }), b('save', '이미지 저장', { onclick: () => saveImage(get(), kind) }));
}
