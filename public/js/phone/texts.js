// 문자: 대화 목록, 대화 하나({ to }), 받을 사람 고르기({ pick: true, clip: 들고 있는 사진을 붙인다 }). 받아 둔 문자는 inbox.js 에 있다
import { h, badge, open, close, personCard, report, toast } from '../ui.js';
import { icon } from '../icons.js';
import { kst } from '../time.js';
import { picOf } from '../chatlog.js';
import { Avatar } from '../avatar.js';
import * as daily from '../daily.js';
import { MAX, SHOWN } from './inbox.js';
import { fmtDur, gist, isVideoX, prepareMedia, savePic } from './pics.js';
const GAP = 3 * 60_000, NEAR = 24, WARN = 180; // 한 묶음으로 보는 사이, 맨 아래로 치는 거리, 남은 글자 수를 보여 주기 시작하는 길이
const NOTE = '문자와 사진·동영상은 서버에 저장되고, 사진·동영상은 30일쯤 지나면 지워져요. 전화번호나 주소 같은 개인정보는 보내지 마세요.', GONE = '퇴사한 사원';
const blank = (ic, title, text, ...kids) => h('div', { className: 'blank' }, icon(ic), h('strong', { textContent: title }), h('p', { textContent: text }), ...kids), note = (textContent) => h('p', { className: 'note', textContent });
const touch = () => !!document.querySelector('#hud')?.classList.contains('touch'), full = (p) => ({ ...p, look: p.look || {}, sp: p.sp || {} }), face = (p) => h('span', { className: 'txFace' }, p ? picOf({ id: p.id, prof: full(p) }) : icon('person'));
const dayOf = (at) => { const k = kst(at); return `${k.y === kst().y ? '' : `${k.y}년 `}${+k.md.slice(0, 2)}월 ${+k.md.slice(3)}일`; }, when = (at) => { const k = kst(at); return k.date === kst().date ? k.hm : k.date === kst(Date.now() - 864e5).date ? '어제' : dayOf(at); };
// 줄 하나: 얼굴, 이름과 부서, 아래 한 줄, 오른쪽 끝
const row = (p, pic, sub, end, onclick) => h('li', {}, h('button', { type: 'button', 'data-id': p?.id || '', onclick }, pic, h('span', { className: 't' }, h('b', {}, p?.name || GONE, p && h('i', { textContent: badge(p) })), sub), h('span', { className: 's' }, ...end)));

export default function texts(ctx, arg) {
  if (ctx.G.net.solo) return { el: blank('alone', '온라인에서만 쓸 수 있어요', '지금은 혼자 보기라서 문자를 주고받을 사원이 없어요. 서버에 연결된 사옥에서 다시 열어 주세요.') };
  return arg?.pick ? pick(ctx, arg.clip) : arg?.to ? (ctx.G.hidden.has(arg.to) ? veiled(ctx, arg.to) : talk(ctx, arg.to)) : list(ctx);
}

function list(ctx) {
  const { G, go } = ctx, box = G.inbox, el = h('div', { className: 'txHome' }), pics = new Map(), fresh = () => go('texts', { pick: true }); let gone = false;
  const pic = (id, p) => { const k = JSON.stringify([p?.look, p?.sp]), e = pics.get(id); if (e?.k === k) return e.i; const i = face(p); pics.set(id, { k, i }); return i; }; // 새 말이 올 때마다 얼굴이 깜박이지 않게 같은 그림을 다시 쓴다
  const say = (x) => (x.st === 'bad' ? '보내지 못함: ' : x.me ? '나: ' : '') + gist(x).replace(/\s+/g, ' ');
  function draw() {
    if (gone) return; if (!box.ready) box.load(); const l = box.list(), at = el.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    if (!l.length) return el.replaceChildren(box.ready ? blank('talk', '아직 나눈 문자가 없어요', '사원의 명함에서도 문자를 보낼 수 있어요.', h('button', { type: 'button', className: 'main', onclick: fresh }, icon('edit'), '새 문자')) : h('p', { className: 'dvWait', role: 'status', textContent: box.live ? '문자를 불러오는 중이에요' : '연결이 끊겨 있어요. 다시 이어지면 보여요.' }), ...(box.ready ? [note(NOTE)] : []));
    el.replaceChildren(h('ul', { className: 'dvList' }, ...l.map(({ id, p, last, n }) => row(p, pic(id, p), h('small', { textContent: say(last) }), [h('time', { textContent: when(last.at) }), n > 0 && h('em', { className: 'dvCount' }, h('span', { className: 'vh', textContent: '안 읽은 문자 ' }), n > 99 ? '99+' : String(n))].filter(Boolean), () => go('texts', { to: id })))), note(NOTE));
    if (at) [...el.querySelectorAll('[data-id]')].find((b) => b.dataset.id === at)?.focus({ preventScroll: true });
  }
  draw(); return { el, acts: [['edit', '새 문자', fresh]], on: { texts: draw }, close: () => { gone = true; } };
}

function pick(ctx, clip) {
  if (!clip) ctx.G.inbox.hand = null; // 사진을 들고 왔다가 그만둔 것이 다음 문자에 붙지 않게
  const { G, go } = ctx, shown = (p) => p?.id && p.id !== G.me.id && p.id !== G.me.prof?.id && !G.hidden.has(p.id), byName = (a, b) => a.p.name.localeCompare(b.p.name, 'ko');
  const on = [...G.people.values()].map((e) => ({ p: e.prof, f: e.f })).filter((x) => shown(x.p)).sort(byName), off = daily.cards().filter((p) => shown(p) && !G.people.has(p.id)).map((p) => ({ p })).sort(byName);
  if (!on.length && !off.length) return { title: '받을 사원', el: blank('people', '문자를 보낼 사원이 없어요', '지금 접속한 다른 사원이 없고 명함첩도 비어 있어요. 사옥에서 만난 사원과 명함을 주고받으면 여기에 나와요.') };
  const rows = (l) => l.map((x) => { const li = row(x.p, face(x.p), h('small', { textContent: x.f ? '접속 중' : '접속 안 함' }), x.f ? [h('span', { textContent: x.f })] : [], () => { if (G.inbox.hand) { G.inbox.clips.set(x.p.id, G.inbox.hand); G.inbox.hand = null; } go('texts', { to: x.p.id }, { replace: true }); }); li.name = x.p.name.toLowerCase(); return li; });
  const part = (name, l) => l.length > 0 && h('section', {}, h('h3', { textContent: name }), h('ul', { className: 'dvList' }, ...rows(l))), parts = [part('지금 접속한 사원', on), part('명함첩에 있는 사원', off)].filter(Boolean), none = h('p', { className: 'note', role: 'status', hidden: true });
  const find = h('input', { type: 'search', placeholder: '이름으로 찾기', 'aria-label': '이름으로 찾기', autocomplete: 'off', spellcheck: false, oninput: () => { const w = find.value.trim().toLowerCase(); let n = 0; for (const s of parts) { let k = 0; for (const li of s.querySelectorAll('li')) { li.hidden = !li.name.includes(w); if (!li.hidden) k++; } s.hidden = !k; n += k; } none.hidden = n > 0; none.textContent = `"${find.value.trim()}" 이름은 접속한 사원과 명함첩에 없어요.`; } });
  return { title: '받을 사원', el: h('div', { className: 'txPick' }, h('label', { className: 'txFind' }, icon('person'), find), ...parts, none), focus: () => { if (!touch()) find.focus({ preventScroll: true }); } };
}

const veiled = (ctx, id) => ({ el: blank('eyeoff', '가려 둔 사원이에요', '사원 가리기를 풀면 그동안의 문자가 다시 보여요.'), on: { texts: () => { if (!ctx.G.hidden.has(id)) ctx.go('texts', { to: id }, { replace: true }); } } });

function talk(ctx, id) {
  const { G } = ctx, box = G.inbox, name = () => box.who(id)?.name || (box.get(id)?.full ? GONE : '문자');
  let end = true, newest = 0, sig = '', head = null, made = 0, sentM = '', making = false, waitT = 0;
  const log = h('div', { className: 'txLog', role: 'log', 'aria-live': 'off', 'aria-label': '나눈 문자' }), voice = h('p', { className: 'vh', 'aria-live': 'polite' }), more = h('button', { type: 'button', className: 'txNew', hidden: true, onclick: () => bottom() }, icon('open'), '새 문자');
  const left = h('p', { className: 'txLeft', role: 'status', hidden: true }), text = h('textarea', { rows: 1, maxLength: MAX, placeholder: '문자 쓰기', 'aria-label': '문자 쓰기', autocomplete: 'off', value: box.drafts.get(id) || '' }), send = h('button', { type: 'submit', className: 'main', 'aria-label': '보내기' }, icon('send'));
  const file = h('input', { type: 'file', accept: 'image/*,video/mp4,video/webm', className: 'vh', tabIndex: -1, 'aria-hidden': 'true', onchange: () => { const f = file.files[0]; file.value = ''; if (f) attach(f); } });
  const plus = h('button', { type: 'button', className: 'txPlus', 'aria-label': '사진이나 동영상 붙이기', 'aria-expanded': 'false', onclick: () => { ctx.sfx('ui_click'); menu(from.hidden); } }, icon('image')), clip = h('div', { className: 'txClip', hidden: true });
  const from = h('div', { className: 'txFrom', role: 'group', 'aria-label': '사진·동영상 고르기', hidden: true }, h('button', { type: 'button', onclick: () => { ctx.sfx('ui_click'); ctx.go('album', { to: id }); } }, icon('camera'), '사내폰 사진첩에서'), h('button', { type: 'button', onclick: () => { menu(false); file.click(); } }, icon('phone'), '내 기기에서')), menu = (o) => { from.hidden = !o; plus.setAttribute('aria-expanded', String(o)); };
  const form = h('form', { className: 'dvWrite' }, plus, text, send, file), el = h('div', { className: 'txTalk' }, h('div', { className: 'txBody' }, log, more), voice, from, clip, left, form);
  const bottom = () => { end = true; more.hidden = true; log.scrollTop = log.scrollHeight; };
  log.addEventListener('scroll', () => { end = log.scrollHeight - log.scrollTop - log.clientHeight < NEAR; if (end) more.hidden = true; }, { passive: true });
  log.addEventListener('keydown', (e) => { if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End|Space)$/.test(e.code)) e.stopPropagation(); }); // 글쇠로 목록을 넘길 때 걷지 않게
  const eye = globalThis.ResizeObserver && new ResizeObserver(() => { if (end) bottom(); }); eye?.observe(log); // 자판이 올라와 줄어도 맨 아래 말이 보이게

  /* 붙인 사진·동영상: 보내기를 누르기 전까지 쓰기 줄 위에 놓여 있다 */
  let busy = 0;
  function drawClip() {
    const c = box.clips.get(id); clip.hidden = !c && !busy; send.disabled = busy > 0; if (busy) return clip.replaceChildren(h('p', { role: 'status', textContent: '사진이나 동영상을 준비하는 중이에요' }));
    if (c) {
      const isVid = c.kind === 'video';
      const thumb = isVid
        ? h('span', { className: 'txVidThumb' }, c.posterUrl ? h('img', { src: c.posterUrl, alt: '보낼 동영상' }) : h('video', { src: `${c.url}#t=0.001`, muted: true, playsInline: true, preload: 'metadata' }), h('i', { className: 'txPlay', textContent: c.dur ? `▶ ${fmtDur(c.dur)}` : '▶' }))
        : h('img', { src: c.url, alt: '보낼 사진' });
      clip.replaceChildren(thumb, h('p', { textContent: isVid ? '동영상 · 글을 같이 적어도 돼요.' : '글을 같이 적어도 돼요.' }), h('button', { type: 'button', 'aria-label': isVid ? '붙인 동영상 빼기' : '붙인 사진 빼기', onclick: () => { box.clips.delete(id); drawClip(); if (!touch()) text.focus(); } }, icon('close')));
    }
  }
  async function attach(f) { menu(false); busy++; drawClip(); try { box.clips.set(id, await prepareMedia(f)); } catch (x) { toast(x.message); G.sfx?.('error'); } busy--; if (!ctx.on) return; drawClip(); if (end) bottom(); if (!touch()) text.focus({ preventScroll: true }); }
  text.addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])].find((v) => v.type.startsWith('image/') || v.type.startsWith('video/')); if (f) { e.preventDefault(); attach(f); } });

  /* 사진·동영상 말풍선: 새 말이 올 때마다 깜박이지 않게 한 번 만든 것을 다시 쓰고, 보일 때 받아 온다 */
  const shots = new Map(), look = globalThis.IntersectionObserver && new IntersectionObserver((l) => { for (const e of l) if (e.isIntersecting) { look.unobserve(e.target); box.pics.load(e.target.dataset.pic); } }, { root: log, rootMargin: '240px' });
  function shot(x) {
    const [pid, w, ht] = x.x, isVid = isVideoX(x.x), dur = x.x[4] || 0, k = pid || `q${x.q}`, e = pid ? box.pics.get(pid) : { url: x.url, posterUrl: x.posterUrl }, sig = e?.url ? 'ok' : e?.why || (e?.lost ? 'lost' : 'wait'); let s = shots.get(k); if (s?.sig === sig) return s.el;
    const z = Math.min(1, 212 / w, 260 / ht), old = !e?.url && e?.why, kind = isVid ? '동영상' : '사진';
    const kids = e?.url
      ? (isVid
        ? [e.posterUrl ? h('img', { src: e.posterUrl, alt: '동영상', draggable: false }) : h('video', { src: `${e.url}#t=0.001`, muted: true, playsInline: true, preload: 'metadata' }), h('span', { className: 'txPlay', textContent: dur ? `▶ ${fmtDur(dur)}` : '▶ 동영상' })]
        : [h('img', { src: e.url, alt: '사진', draggable: false })])
      : [icon(isVid ? 'film' : 'image'), h('span', { textContent: old ? (/기간/.test(old) ? `기간이 지난 ${kind}` : `볼 수 없는 ${kind}`) : sig === 'lost' ? '눌러서 다시 받기' : `${kind}을 받는 중` })];
    const el = h('button', { type: 'button', className: `txPic${isVid ? ' vid' : ''}${old ? ' gone' : ''}`, disabled: !!old || !!x.st, onclick: () => (box.pics.get(pid)?.url ? big(x) : box.pics.load(pid)) }, ...kids);
    if (!old) { el.style.width = `${Math.max(72, Math.round(w * z))}px`; el.style.height = `${Math.max(56, Math.round(ht * z))}px`; } if (e?.url && pid) el.setAttribute('aria-label', isVid ? '동영상 재생' : '사진 크게 보기');
    if (pid && sig === 'wait' && !e) { el.dataset.pic = pid; look ? look.observe(el) : box.pics.load(pid); } shots.set(k, { sig, el }); return el;
  }
  function big(x) {
    const isVid = isVideoX(x.x), e = box.pics.get(x.x[0]), p = box.who(id); if (!e?.url) return;
    const kind = isVid ? '동영상' : '사진';
    const save = h('button', { type: 'button', className: 'main', onclick: async () => { save.disabled = true; try { await savePic(e.blob, isVid); } catch (y) { toast(y.message); } save.disabled = false; } }, icon('save'), `${kind} 저장`);
    const body = isVid ? h('video', { src: e.url, controls: true, playsInline: true, autoplay: true }) : h('img', { src: e.url, alt: x.m || '사진' });
    open(x.me ? `보낸 ${kind}` : `${name()} 사원의 ${kind}`, [h('div', { className: 'desk txBig' }, body), x.m && h('p', { className: 'txSay', textContent: x.m }), !isVid && touch() && h('p', { className: 'note', textContent: '사진을 길게 눌러도 저장할 수 있어요.' }), h('div', { className: 'row foot' }, save, !x.me && p && h('button', { type: 'button', onclick: () => report(p, G, { pic: x.x[0] }) }, icon('flag'), `${kind} 신고`))], { wide: true });
  }

  /* 말풍선 */
  const card = () => { const p = box.who(id); if (p) personCard(G.people.get(id) || { prof: full(p), gone: true, avatar: new Avatar(full(p), { lazy: true }) }, G); };
  const erase = () => open('대화 지우기', [h('p', { textContent: `${name()} 사원과 나눈 문자를 내 사내폰에서 지울까요? 되돌릴 수 없고, 상대의 사내폰에는 그대로 남아요.` }), h('div', { className: 'row foot' }, h('button', { type: 'button', className: 'main', textContent: '그만두기', onclick: close }), h('button', { type: 'button', onclick: () => { close(); if (!box.drop(id)) return toast('연결이 끊겨 있어서 지우지 못했어요.'); text.value = ''; if (ctx.on) ctx.back(); } }, icon('trash'), '지우기'))]);
  const acts = (n) => [box.who(id) && ['pass', '명함 보기', card], n > 0 && ['trash', '대화 지우기', erase]];
  function top(p, c) { // 누구와의 대화인지. 얼굴이 바뀔 때만 다시 그린다
    const e = G.people.get(id), k = JSON.stringify([p?.name, p?.look, p?.sp, p?.dept, p?.gen, e?.f, c.full]); if (head?.k === k) return head.el; const known = p || c.full;
    head = { k, el: h('div', { className: 'txWho' }, known && face(p), known && h('b', { textContent: name() }), p && h('small', { textContent: badge(p) }), p && h('small', { textContent: e ? `지금 ${e.f}에 있어요` : '지금은 접속하지 않았어요' })) }; return head.el;
  }
  function draw() {
    if (G.hidden.has(id)) return ctx.go('texts', { to: id }, { replace: true });
    const c = box.get(id) || { l: [], r: 0, full: true, why: '' }, l = c.l, kids = [top(box.who(id), c)], sent = l.findLast((x) => x.me && !x.st); let g = null, day = '';
    if (!l.length) kids.push(h('p', { className: 'txNote', role: 'status', textContent: c.why || (c.full ? NOTE : box.live ? '문자를 불러오는 중이에요' : '연결이 끊겨 있어요. 다시 이어지면 보여요.') })); else if (l.length >= SHOWN) kids.push(h('p', { className: 'txNote', textContent: '최근에 나눈 문자만 보여요.' }));
    const done = () => { if (!g) return; const x = g.x; g.el.append(x.st === 'bad' ? h('button', { type: 'button', className: 'txAgain', onclick: () => { end = true; box.again(id, x); } }, icon('warn'), h('span', { textContent: `${x.why} 눌러서 다시 보내기` })) : h('p', { className: 'txAt' }, x === sent && c.r >= x.at && h('b', { textContent: '읽음' }), x.st ? '보내는 중' : h('time', { textContent: kst(x.at).hm }))); g = null; };
    for (const x of l) {
      const k = kst(x.at).date; if (k !== day) { done(); day = k; kids.push(h('p', { className: 'txDay' }, h('span', { textContent: `${dayOf(x.at)} ${'일월화수목금토'[kst(x.at).day]}요일` }))); }
      if (g && (g.x.me !== x.me || x.at - g.x.at > GAP || g.x.st === 'bad' || x.st === 'bad')) done(); if (!g) kids.push((g = { el: h('div', { className: `txG ${x.me ? 'mine' : 'theirs'}` }) }).el);
      g.x = x; if (x.x) g.el.append(shot(x)); if (x.m || !x.x) g.el.append(h('p', { className: `txB ${x.st || ''}`.trim() }, h('span', { className: 'vh', textContent: x.me ? '나: ' : `${name()}: ` }), x.m));
    } done();
    const y = log.scrollTop, inc = l.findLast((x) => !x.me), came = !!inc && inc.at > newest && made > 0; if (inc) newest = Math.max(newest, inc.at); if (c.full) made++;
    log.replaceChildren(...kids); if (end) bottom(); else { log.scrollTop = y; if (came) more.hidden = false; } if (came) voice.textContent = `${name()}: ${gist(inc)}`;
    const s = `${name()}|${!!box.who(id)}|${l.length > 0}`; if (s !== sig) { sig = s; ctx.title(name()); ctx.acts(acts(l.length)); }
  }

  /* 쓰기 줄 */
  const fit = () => { text.style.height = 'auto'; text.style.height = `${Math.min(132, text.scrollHeight + 2)}px`; const n = text.value.length; left.hidden = n <= WARN; left.textContent = `${Math.max(0, MAX - n)}자 남음`; };
  function sendNow() { clearTimeout(waitT); waitT = 0; const m = text.value.trim(); sentM = making ? m : ''; text.value = ''; const c = box.clips.get(id); if (m || c) { end = true; menu(false); box.clips.delete(id); box.send(id, m, c); drawClip(); bottom(); } fit(); }
  text.addEventListener('compositionstart', () => { making = true; sentM = ''; });
  // 한글 조합이 끝나며 보낸 글자가 칸에 다시 들어오면 지운다. 조합 중에 누른 Enter 는 조합이 끝나고 한 번만 보낸다
  text.addEventListener('compositionend', () => { making = false; if (sentM && text.value && sentM.endsWith(text.value.trim())) { text.value = ''; fit(); } sentM = ''; if (waitT) { clearTimeout(waitT); waitT = setTimeout(sendNow); } });
  text.addEventListener('input', () => { if (!making && /^\n+$/.test(text.value)) text.value = ''; fit(); });
  const submit = () => { if (waitT || busy) return; if (making) waitT = setTimeout(sendNow, 80); else sendNow(); };
  text.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.code !== 'Enter' && e.code !== 'NumpadEnter') return; if (e.shiftKey || touch()) return; if (!e.isComposing) e.preventDefault(); if (!e.repeat) submit(); });
  text.addEventListener('focus', () => G.release?.()); send.addEventListener('pointerdown', (e) => e.preventDefault()); send.addEventListener('mousedown', (e) => e.preventDefault()); // 눌러도 자판이 내려가지 않게
  form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });

  const off = box.watch(id); draw(); drawClip();
  return { back() { if (from.hidden) return false; menu(false); return true; }, el, fixed: true, title: name(), acts: acts(box.get(id)?.l.length), on: { texts: draw }, focus() { fit(); bottom(); if (!touch()) text.focus({ preventScroll: true }); }, close() { clearTimeout(waitT); eye?.disconnect(); look?.disconnect(); off(); const m = text.value; m.trim() ? box.drafts.set(id, m) : box.drafts.delete(id); } };
}
