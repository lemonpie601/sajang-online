// 사진첩: 카메라로 찍은 사진의 목록(다른 기기에서 찍은 것은 여기서 받는다)과 한 장 보기(arg { id }), 문자에 붙일 사진 고르기(arg { to: 받을 사원 }). 올리기와 저장은 tweet.js 를 그대로 쓴다
import { h, signed, toast } from '../ui.js';
import { store } from '../net.js';
import { tweetRow } from '../tweet.js';
import { icon } from '../icons.js';
import { kst } from '../time.js';
import * as photos from './photos.js';
import { load, ready } from '../records.js';
import { shrink } from './pics.js';
const when = (at) => { const k = kst(at), [, m, d] = k.date.split('-').map(Number); return `${k.y === kst().y ? '' : `${k.y}년 `}${m}월 ${d}일 ${k.hm}`; }, where = (p) => [p.floor, p.room].filter(Boolean).join(' ');

export default async function album(ctx, arg) {
  await ready(); const list = await photos.list(), i = arg?.id ? list.findIndex((p) => p.id === arg.id) : -1; return i < 0 ? grid(ctx, list, arg?.to) : one(ctx, arg, list, i);
}
function grid({ G, go, back, sfx, wide }, list, to) {
  let busy = false, on = true; const give = async (p) => { if (busy || !p.blob) return; busy = true; try { G.inbox.clips.set(to, await shrink(p.blob)); back(); } catch (x) { toast(x.message); busy = false; } };
  const urls = [], shoot = () => { sfx('ui_click'); go('camera'); };
  if (!list.length) return { el: h('div', { className: 'blank' }, icon('image'), h('strong', { textContent: '아직 찍은 사진이 없어요' }), h('p', { textContent: '사옥 구석구석을 찍거나 셀카를 남겨 보세요.' }), h('button', { type: 'button', className: 'main', onclick: shoot }, icon('camera'), '카메라 열기')) };
  const pic = (p) => { const u = URL.createObjectURL(p.blob); urls.push(u); return h('img', { src: u, alt: '', loading: 'lazy', decoding: 'async' }); }, cells = new Map(), cell = (p) => { const b = h('button', { type: 'button', 'aria-label': `${when(p.at)}, ${where(p)}`, onclick: () => { sfx('ui_click'); to ? give(p) : go('album', { id: p.id }); } }, p.blob && pic(p)); cells.set(p.id, b); return h('li', {}, b); };
  const limit = photos.max(), note = h('p', { className: 'note', textContent: `${list.length}장. ${store.get().login ? '로그인한 기기에서 나만 볼 수 있어요.' : '이 브라우저에만 저장돼요.'} ${limit}장이 넘으면 오래된 사진부터 지워져요.` });
  load(list, (p) => { if (on && p.blob) cells.get(p.id)?.replaceChildren(pic(p)); }, () => on).then((bad) => { if (on && bad) note.textContent = `사진 ${bad}장을 아직 받지 못했어요. 잠시 뒤에 다시 열어 주세요.`; });
  return { title: to ? '보낼 사진 고르기' : undefined, el: h('div', { className: wide ? 'alb wide' : 'alb' }, h('ul', { className: 'albGrid' }, ...list.map(cell)), note), acts: [['camera', '카메라 열기', shoot]], close() { on = false; for (const u of urls) URL.revokeObjectURL(u); } };
}
async function one({ G, go, sfx }, arg, list, i) {
  const p = list[i]; if (!p.blob) await load([p]); const url = URL.createObjectURL(p.blob || new Blob()), img = new Image(), cv = document.createElement('canvas'); let down = null;
  img.alt = `${where(p)}에서 찍은 사진`; img.draggable = false; await new Promise((ok) => { img.onload = ok; img.onerror = ok; img.src = url; }); cv.width = p.w; cv.height = p.h; try { cv.getContext('2d').drawImage(img, 0, 0, p.w, p.h); } catch { /* 깨진 사진은 지울 수만 있다 */ }
  const to = (n, f) => { const q = list[i + n]; if (q) { sfx('ui_click'); go('album', { ...arg, id: q.id, f }, { replace: true }); } }, step = (n, ic, name, f) => h('button', { type: 'button', className: `alb${f}`, 'aria-label': name, disabled: !list[i + n], onclick: () => to(n, f) }, icon(ic));
  const prev = step(-1, 'back', '더 새 사진', 'Prev'), next = step(1, 'go', '더 오래된 사진', 'Next'), stage = h('div', { className: 'albStage', onpointerdown: (e) => { down = e.target.closest('button') ? null : [e.clientX, e.clientY]; }, onpointerup: (e) => { if (!down) return; const dx = e.clientX - down[0], dy = e.clientY - down[1]; down = null; if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) to(dx < 0 ? 1 : -1); } }, img, prev, next);
  const share = tweetRow(G, { get: () => cv, kind: 'photo', text: () => `사장컴퍼니 온라인 사옥에서 찍은 사진\n${signed(G.me.prof)}` }), text = !G.net.solo && h('button', { type: 'button', onclick: async () => { text.disabled = true; try { G.inbox.hand = await shrink(p.blob); sfx('ui_click'); go('texts', { pick: true, clip: true }); } catch (x) { toast(x.message); text.disabled = false; } } }, icon('talk'), '문자로 보내기'), note = h('p', { className: 'note', textContent: G.net.solo ? '다른 사원이 찍혔다면 올리기 전에 먼저 물어봐 주세요.' : '트윗에 사진과 링크가 같이 들어가요. 다른 사원이 찍혔다면 먼저 물어봐 주세요.' });
  if (text) share.append(text); if (!p.blob) { share.hidden = true; note.textContent = '이 사진을 아직 받지 못했어요. 잠시 뒤에 다시 열어 주세요.'; }
  const yes = h('button', { type: 'button', className: 'main', onclick: async () => { await photos.remove(p.id); sfx('paper'); const q = list[i + 1] || list[i - 1]; q ? go('album', { ...arg, id: q.id, f: '' }, { replace: true }) : go('album', undefined, { replace: true }); } }, icon('trash'), '지우기'), ask = h('div', { className: 'albAsk', role: 'alertdialog', 'aria-label': '사진 지우기', hidden: true }, h('p', { textContent: store.get().login ? '이 사진을 지울까요? 로그인한 다른 기기에서도 지워지고 되돌릴 수 없어요.' : '이 사진을 지울까요? 되돌릴 수 없어요.' }), h('div', { className: 'row' }, yes, h('button', { type: 'button', textContent: '그만두기', onclick: () => sure(false) }))), usual = h('div', { className: 'albUsual' }, share, note), sure = (o) => { sfx('ui_click'); ask.hidden = !o; usual.hidden = o; if (o) yes.focus(); };
  return { fixed: true, title: `사진 ${i + 1}/${list.length}`, acts: [['trash', '이 사진 지우기', () => sure(ask.hidden)]], el: h('div', { className: 'albOne' }, stage, h('p', { className: 'albWhen' }, h('b', { textContent: when(p.at) }), h('span', { textContent: where(p) })), usual, ask), focus() { const b = arg.f === 'Prev' ? prev : arg.f === 'Next' ? next : null; if (b) (b.disabled ? (b === prev ? next : prev) : b).focus(); },
    back() { if (!ask.hidden) { sure(false); return true; } if (arg.cam) { go('album', undefined, { replace: true }); return true; } }, close() { URL.revokeObjectURL(url); } };
}
