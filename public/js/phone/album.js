// 사진첩: 카메라로 찍은 사진·동영상의 목록(사진은 다른 기기에서도 동기화)과 한 개 보기(arg { id }), 문자에 붙일 사진 고르기(arg { to: 받을 사원 }).
import { h, signed, toast } from '../ui.js';
import { store } from '../net.js';
import { tweetRow } from '../tweet.js';
import { icon } from '../icons.js';
import { kst } from '../time.js';
import * as photos from './photos.js';
import { load, ready } from '../records.js';
import { prepareVideo, shrink } from './pics.js';

const when = (at) => { const k = kst(at), [, m, d] = k.date.split('-').map(Number); return `${k.y === kst().y ? '' : `${k.y}년 `}${m}월 ${d}일 ${k.hm}`; };
const where = (p) => [p.floor, p.room].filter(Boolean).join(' ');
const fmtDur = (sec) => { const s = Math.max(1, Math.round(sec || 1)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const videoExt = (mime) => (/mp4/i.test(mime || '') ? 'mp4' : 'webm');

export default async function album(ctx, arg) {
  await ready();
  const list = await photos.list();
  const i = arg?.id ? list.findIndex((p) => p.id === arg.id) : -1;
  return i < 0 ? grid(ctx, list, arg?.to) : one(ctx, arg, list, i);
}

function grid({ G, go, back, sfx, wide }, list, to) {
  let busy = false, on = true;
  const give = async (p) => {
    if (busy || !p.blob) return; busy = true;
    try {
      const clip = p.kind === 'video' ? await prepareVideo(p.blob, { w: p.w, h: p.h, dur: p.dur, poster: p.poster }) : await shrink(p.blob);
      G.inbox.clips.set(to, clip); back();
    } catch (x) { toast(x.message); busy = false; }
  };
  const urls = [], shoot = () => { sfx('ui_click'); go('camera'); };
  if (!list.length) return { el: h('div', { className: 'blank' }, icon('image'), h('strong', { textContent: '아직 찍은 사진이나 동영상이 없어요' }), h('p', { textContent: '사옥 구석구석을 찍거나 셀카봉으로 브이로그를 남겨 보세요.' }), !wide && h('button', { type: 'button', className: 'main', onclick: shoot }, icon('camera'), '카메라 열기')) };
  const pic = (blob) => { const u = URL.createObjectURL(blob); urls.push(u); return h('img', { src: u, alt: '', loading: 'lazy', decoding: 'async' }); };
  const cells = new Map();
  const cell = (p) => {
    const isVid = p.kind === 'video';
    const thumbBlob = isVid ? p.poster : p.blob;
    const b = h('button', { type: 'button', className: isVid ? 'albVid' : '', 'aria-label': `${isVid ? '동영상 ' : ''}${when(p.at)}, ${where(p)}`, onclick: () => { sfx('ui_click'); to ? give(p) : go('album', { id: p.id }); } },
      thumbBlob ? pic(thumbBlob) : isVid && icon('film'),
      isVid && h('span', { className: 'albBadge', textContent: `▶ ${fmtDur(p.dur)}` }));
    cells.set(p.id, b);
    return h('li', {}, b);
  };
  const limit = photos.max(), vCount = list.filter((p) => p.kind === 'video').length, pCount = list.length - vCount;
  const summary = vCount ? `사진 ${pCount}장, 동영상 ${vCount}개.` : `${list.length}장.`;
  const note = h('p', { className: 'note', textContent: `${summary} ${store.get().login ? '사진은 로그인한 기기에서 따라오고, 동영상은 이 브라우저에만 저장돼요.' : '이 브라우저에만 저장돼요.'} 사진은 ${limit}장이 넘으면 오래된 것부터 지워져요.` });
  load(list.filter((p) => p.kind !== 'video'), (p) => { if (on && p.blob) cells.get(p.id)?.replaceChildren(pic(p.blob)); }, () => on)
    .then((bad) => { if (on && bad) note.textContent = `사진 ${bad}장을 아직 받지 못했어요. 잠시 뒤에 다시 열어 주세요.`; });
  return { title: to ? '보낼 사진·동영상 고르기' : undefined, el: h('div', { className: wide ? 'alb wide' : 'alb' }, h('ul', { className: 'albGrid' }, ...list.map(cell)), note), acts: wide ? [] : [['camera', '카메라 열기', shoot]], close() { on = false; for (const u of urls) URL.revokeObjectURL(u); } };
}

async function one({ G, go, sfx, wide }, arg, list, i) {
  const p = list[i], isVid = p.kind === 'video';
  if (!isVid && !p.blob) await load([p]);
  const url = URL.createObjectURL(p.blob || new Blob());
  const posterUrl = isVid && p.poster ? URL.createObjectURL(p.poster) : '';
  let down = null;

  let mediaEl, cv = null;
  if (isVid) {
    mediaEl = h('video', { src: url, ...(posterUrl ? { poster: posterUrl } : {}), controls: true, playsInline: true, loop: true });
  } else {
    const img = new Image(); cv = document.createElement('canvas');
    img.alt = `${where(p)}에서 찍은 사진`; img.draggable = false;
    await new Promise((ok) => { img.onload = ok; img.onerror = ok; img.src = url; });
    cv.width = p.w; cv.height = p.h;
    try { cv.getContext('2d').drawImage(img, 0, 0, p.w, p.h); } catch { /* 깨진 사진은 지울 수만 있다 */ }
    mediaEl = img;
  }

  const to = (n, f) => { const q = list[i + n]; if (q) { sfx('ui_click'); go('album', { ...arg, id: q.id, f }, { replace: true }); } };
  const step = (n, ic, name, f) => h('button', { type: 'button', className: `alb${f}`, 'aria-label': name, disabled: !list[i + n], onclick: () => to(n, f) }, icon(ic));
  const prev = step(-1, 'back', '더 새 항목', 'Prev'), next = step(1, 'go', '더 오래된 항목', 'Next');
  const stage = h('div', {
    className: 'albStage',
    onpointerdown: (e) => { down = e.target.closest('button,video') ? null : [e.clientX, e.clientY]; },
    onpointerup: (e) => { if (!down) return; const dx = e.clientX - down[0], dy = e.clientY - down[1]; down = null; if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) to(dx < 0 ? 1 : -1); },
  }, mediaEl, prev, next);

  let share, note;
  if (isVid) {
    const ext = videoExt(p.mime), fname = `사옥_동영상_${p.at}.${ext}`;
    const saveVid = () => {
      const a = h('a', { href: url, download: fname }); a.click();
      sfx('success'); toast('동영상을 저장했어요.');
    };
    const vFile = () => new File([p.blob], fname, { type: p.mime || `video/${ext}` });
    const canShareVid = (() => { try { return Boolean(navigator.canShare?.({ files: [vFile()] })); } catch { return false; } })();
    const shareVid = async () => {
      try { await navigator.share({ files: [vFile()], text: `사장컴퍼니 온라인 사옥에서 찍은 동영상\n${signed(G.me.prof)}` }); sfx('success'); }
      catch (x) { if (x.name !== 'AbortError') toast('공유 창을 열지 못했어요. 동영상 저장을 이용해 주세요.'); }
    };
    const textVid = !G.net.solo && h('button', { type: 'button', onclick: async () => { textVid.disabled = true; try { G.inbox.hand = await prepareVideo(p.blob, { w: p.w, h: p.h, dur: p.dur, poster: p.poster }); sfx('ui_click'); go('texts', { pick: true, clip: true }); } catch (x) { toast(x.message); textVid.disabled = false; } } }, icon('talk'), '문자로 보내기');
    share = h('div', { className: 'row' },
      h('button', { type: 'button', className: 'main', onclick: saveVid }, icon('save'), '동영상 저장'),
      canShareVid && h('button', { type: 'button', onclick: shareVid }, icon('out'), '공유하기'),
      textVid);
    note = h('p', { className: 'note', textContent: `길이 ${fmtDur(p.dur)}. 동영상은 이 브라우저에만 저장돼요. 문자로 보내거나 저장해서 공유할 수 있어요.` });
  } else {
    share = tweetRow(G, { get: () => cv, kind: 'photo', text: () => `사장컴퍼니 온라인 사옥에서 찍은 사진\n${signed(G.me.prof)}` });
    const text = !G.net.solo && h('button', { type: 'button', onclick: async () => { text.disabled = true; try { G.inbox.hand = await shrink(p.blob); sfx('ui_click'); go('texts', { pick: true, clip: true }); } catch (x) { toast(x.message); text.disabled = false; } } }, icon('talk'), '문자로 보내기');
    note = h('p', { className: 'note', textContent: G.net.solo ? '다른 사원이 찍혔다면 올리기 전에 먼저 물어봐 주세요.' : '트윗에 사진과 링크가 같이 들어가요. 다른 사원이 찍혔다면 먼저 물어봐 주세요.' });
    if (wide) share.append(h('button', { type: 'button', onclick: () => { sfx('ui_click'); G.pc.wall(cv); } }, icon('wall'), '배경으로 쓰기'));
    if (text) share.append(text);
    if (!p.blob) { share.hidden = true; note.textContent = '이 사진을 아직 받지 못했어요. 잠시 뒤에 다시 열어 주세요.'; }
  }

  const label = isVid ? '동영상' : '사진';
  const yes = h('button', { type: 'button', className: 'main', onclick: async () => { await photos.remove(p.id, isVid); sfx('paper'); const q = list[i + 1] || list[i - 1]; q ? go('album', { ...arg, id: q.id, f: '' }, { replace: true }) : go('album', undefined, { replace: true }); } }, icon('trash'), '지우기');
  const ask = h('div', { className: 'albAsk', role: 'alertdialog', 'aria-label': `${label} 지우기`, hidden: true },
    h('p', { textContent: !isVid && store.get().login ? '이 사진을 지울까요? 로그인한 다른 기기에서도 지워지고 되돌릴 수 없어요.' : `이 ${label}을 지울까요? 되돌릴 수 없어요.` }),
    h('div', { className: 'row' }, yes, h('button', { type: 'button', textContent: '그만두기', onclick: () => sure(false) })));
  const usual = h('div', { className: 'albUsual' }, share, note);
  const sure = (o) => { sfx('ui_click'); ask.hidden = !o; usual.hidden = o; if (o) yes.focus(); };

  return {
    fixed: true,
    title: `${label} ${i + 1}/${list.length}`,
    acts: [['trash', `이 ${label} 지우기`, () => sure(ask.hidden)]],
    el: h('div', { className: 'albOne' }, stage, h('p', { className: 'albWhen' }, h('b', { textContent: when(p.at) }), h('span', { textContent: where(p) })), usual, ask),
    focus() { const b = arg.f === 'Prev' ? prev : arg.f === 'Next' ? next : null; if (b) (b.disabled ? (b === prev ? next : prev) : b).focus(); },
    back() { if (!ask.hidden) { sure(false); return true; } if (arg.cam) { go('album', undefined, { replace: true }); return true; } },
    close() { if (isVid && mediaEl) { try { mediaEl.pause(); mediaEl.removeAttribute('src'); mediaEl.load(); } catch {} } URL.revokeObjectURL(url); if (posterUrl) URL.revokeObjectURL(posterUrl); },
  };
}
