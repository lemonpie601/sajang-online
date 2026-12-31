// 트윗: 그림과 링크를 한 번에 보낸다. X의 글쓰기 창은 파일을 받지 못하므로,
// 컴퓨터에서는 그림을 복사해 두고 붙여 넣게 하고, 휴대폰에서는 공유 창에 그림과 글과 링크를 함께 넘긴다.
// 링크는 그림이 큰 카드로 붙는 /s/ 주소라서, 붙여 넣지 않아도 그림이 보인다.
import { h, toast } from './ui.js';
import { icon } from './icons.js';
import { copyTweet, inApp, keepImage } from './inapp.js';
import * as studio from './studio.js';
const FILES = { pass: '사옥_출입증', log: '근무일지', photo: '사옥_사진' }, HOLD = 1900;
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
// 공유 창으로 보내는 그림은 줄이지 않는다
const files = new WeakMap(), fileOf = (canvas) => { let p = files.get(canvas); if (!p) { files.set(canvas, p = studio.toBlob(canvas, { big: true }).then(jpg)); p.catch(() => files.delete(canvas)); } return p; };
const intent = (text, url) => `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;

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

// 어디서나 이것 하나로 트윗한다. canvas: 붙일 그림, kind: pass | log | photo, text: 트윗 글, btn: 누른 단추, link: 휴대폰에서도 공유 창 없이 링크만
export async function tweet(G, { canvas, kind = 'photo', text = '', btn = null, link = false }) {
  if (G.net.solo && window.self !== window.top) return toast('여기는 미리보기라 트윗 창이 안 열려요. 사이트를 올린 뒤에는 바로 열려요.', 6000);
  const t = fit(text), way = !coarse() ? byPaste : link || !canSend() ? (inApp ? byCopy : byLink) : bySheet; if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); }
  try { const r = await way(G, canvas, kind, t); if (r?.again) toast(r.again === true ? '준비됐어요. 한 번 더 누르면 공유 창이 열려요.' : '새 창이 막혔어요. 팝업을 허용하고 한 번 더 눌러 주세요.', 7000); else G.sfx?.('success'); }
  catch (x) { toast(x.message); G.sfx?.('error'); } finally { if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); } }
}
// 그림 아래에 놓는 단추 줄. get 은 지금 그림(canvas), text 는 지금 글을 돌려주는 함수
export function tweetRow(G, { get, kind, text, last = true }) {
  const b = (ic, t, props) => h('button', props, icon(ic), t), go = (link) => (e) => tweet(G, { canvas: get(), kind, text: text(), btn: e.currentTarget, link });
  return h('div', { className: last ? 'row foot' : 'row pair' }, b('x', '트윗하기', { className: last ? 'main' : '', onclick: go(false) }), canSend() && b('out', '링크로 트윗', { onclick: go(true) }), b('save', '이미지 저장', { onclick: () => saveImage(get(), kind) }));
}
