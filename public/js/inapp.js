// 트위터 같은 앱 안에서 열었을 때: 새 창과 파일 저장이 막혀 있고, 캐릭터도 Safari나 Chrome과 따로 저장된다.
// 막힌 것마다 다른 길을 주고, 브라우저로 여는 법을 처음 한 번 작게 알린다.
import { store } from './net.js';
import { h, open, toast } from './ui.js';
import { icon } from './icons.js';
function testing() { try { return !!sessionStorage.getItem('test-inapp'); } catch { return false; } } // test/phone.html 에서만 켠다
const UA = `${navigator.userAgent || ''}${testing() ? ' iPhone Twitter for iPhone' : ''}`, KEY = 'sajang-inapp';
// 트위터 앱은 iOS에서 'Twitter for iPhone', 안드로이드에서 'TwitterAndroid' 라고 밝힌다
export const inApp = /Twitter for i|TwitterAndroid|Instagram|FBAN|FBAV|Threads|KAKAOTALK|\bLine\//i.test(UA);
const ios = /iPhone|iPad|iPod/.test(UA), WEB = ios ? 'Safari' : 'Chrome', name = /Twitter/i.test(UA) ? '트위터 앱' : '앱';

// 누른 순간에 불러야 한다. 새 방식이 막힌 곳에서는 옛 방식으로 한 번 더 해 본다
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 아래로 */ }
  const t = h('textarea', { value: text, readOnly: true }), was = document.activeElement; t.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px';
  (document.querySelector('dialog[open]') || document.body).append(t); let ok = false; try { t.focus({ preventScroll: true }); t.setSelectionRange(0, text.length); ok = document.execCommand('copy'); } catch { /* 못 했다 */ } t.remove(); was?.focus?.({ preventScroll: true }); return ok;
}
// 새 창. 앱이 새 창을 열어 주지 않으면 이 화면에서 연다
export function newTab(url) { if (!inApp) return void window.open(url, '_blank', 'noopener'); const w = window.open(url, '_blank'); if (w) { try { w.opener = null; } catch {} } else location.href = url; }

const copyBtn = (label, text, done, main) => h('button', { type: 'button', className: main ? 'main' : '', onclick: async () => toast(await copyText(text) ? done : '복사하지 못했어요. 다시 눌러 주세요.') }, icon('copy'), label);
// 파일로 내려받지 못하는 곳에서 그림을 가져가는 창
export function keepImage(canvas, title, extra = []) {
  let url; try { url = canvas.toDataURL('image/png'); } catch { return toast('이미지를 만들지 못했어요. 다시 눌러 주세요.'); }
  open(title, [h('p', { className: 'lead', textContent: '그림을 길게 누르면 사진에 저장할 수 있어요.' }), h('img', { className: 'shot', src: url, alt: '저장할 그림' }), ...extra]);
}
export function copyTweet(canvas, text, url) {
  keepImage(canvas, '트윗하기', [h('p', { className: 'note', textContent: `${text}\n${url}`, style: 'white-space:pre-line;overflow-wrap:anywhere' }), h('p', { className: 'note', textContent: '글과 링크를 복사해서 새 트윗에 붙여 넣어 주세요. 그림을 따로 올리지 않아도 링크에 카드로 붙어요.' }), h('div', { className: 'row foot' }, copyBtn('글과 링크 복사', `${text}\n${url}`, '복사했어요. 새 트윗에 붙여 넣어 주세요.', true))]);
}

function how() {
  const mine = store.list().filter((c) => c.token), cards = mine.filter((c) => !c.login).slice(0, 5), home = new URL('./', location.href).href;
  open(`${WEB}로 열기`, [
    h('p', { className: 'lead', textContent: `${name} 안에서도 놀 수 있어요. ${WEB}로 열면 화면이 더 넓고, 그림 저장과 트윗 창도 바로 돼요.` }),
    h('ol', { className: 'steps' }, !!cards.length && h('li', { textContent: '아래에서 이어 하기 코드를 먼저 복사해 메모장에 붙여 둬요.' }),
      h('li', { textContent: `화면 모서리의 점 세 개나 공유 단추를 누르고 브라우저로 열기를 골라요. 안 보이면 주소를 복사해 ${WEB}에 붙여 넣어요.` }),
      !!cards.length && h('li', { textContent: '로그인을 누르고 "이어 하기 코드로 들어가기"를 골라 코드를 붙여 넣어요.' }), mine.length > cards.length && h('li', { textContent: '로그인을 누르고 아이디와 비밀번호를 쳐요.' })),
    h('p', { className: 'warn' }, icon('lock'), h('span', { textContent: cards.length ? `${WEB}에는 지금 캐릭터가 없어서 코드가 있어야 이어져요. 코드는 다른 사람에게 보내지 마세요.` : mine.length ? `${WEB}에는 지금 캐릭터가 없지만 로그인하면 그대로 이어져요.` : `캐릭터는 만든 곳에만 저장돼요. ${WEB}로 할 거면 거기서 등록하는 게 편해요.` })),
    h('div', { className: 'row foot' }, ...cards.map((c) => copyBtn(cards.length > 1 ? `${c.profile.name} 코드 복사` : '코드 복사', c.token, '코드를 복사했어요. 다른 사람에게 보내지 마세요.', cards.length === 1)), copyBtn('주소 복사', home, '주소를 복사했어요.', !cards.length))]);
}
export function setupInApp() {
  if (!inApp) return;
  // 새 창으로 여는 링크가 아무 일도 하지 않는 앱이 있다
  addEventListener('click', (e) => { const a = e.target.closest?.('a[target=_blank]'); if (!a || e.defaultPrevented) return; e.preventDefault(); newTab(a.href); });
  try { if (localStorage.getItem(KEY)) return; } catch {}
  const tips = [], off = () => { for (const t of tips) t.remove(); try { localStorage.setItem(KEY, '1'); } catch {} };
  for (const head of document.querySelectorAll('.eHead, .gRoom header')) {
    const t = h('div', { className: 'inTip' }, h('span', { textContent: `${WEB}로 열면 더 편해요` }), h('button', { type: 'button', className: 'link', textContent: '여는 법', onclick: how }), h('button', { type: 'button', className: 'x', 'aria-label': '안내 닫기', onclick: off }, icon('close')));
    head.append(t); tips.push(t);
  }
}
