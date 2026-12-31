// 창과 목록
import { DEPTS, LIMITS, THINGS, THING_KINDS, USES, eul, hash, itemOf } from './shared.js';
import { NOTICES, LINKS, HASHTAG } from './notices.js';
import { LOCKED_LINES, TRAINEE_LINES } from './npc.js';
import * as daily from './daily.js';
import * as studio from './studio.js';
import { Avatar } from './avatar.js';
import { store } from './net.js';
import * as db from './localdb.js';
import { paperUrl } from './cardtap.js';
import { drawItem, itemCanvas, picture, whenReady } from './itemart.js';
import { icon } from './icons.js';
const $ = (s) => document.querySelector(s), rand = (a) => a[Math.floor(Math.random() * a.length)];
export function h(tag, props = {}, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list' && k !== 'style') e[k] = v; else e.setAttribute(k, v); } e.append(...kids.filter((x) => x != null && x !== false)); return e; }
// 창에서 같이 쓰는 조각: 그림 있는 단추, 줄 목록, 물건을 올려놓는 검은 자리, 아래에 붙는 단추 줄, 빈 자리
const ib = (ic, text, props = {}) => h('button', props, icon(ic), text);
const links = (...rows) => { const l = rows.filter(Boolean); return l.length ? h('ul', { className: 'links' }, ...l.map(([ic, text, onclick, end = 'go']) => h('li', {}, h('button', { onclick }, icon(ic), h('span', { textContent: text }), icon(end))))) : null; };
const desk = (...kids) => h('div', { className: 'desk' }, ...kids), foot = (...kids) => h('div', { className: 'row foot' }, ...kids), note = (textContent) => h('p', { className: 'note', textContent });
const blank = (ic, title, text) => h('div', { className: 'blank' }, icon(ic), h('strong', { textContent: title }), h('p', { textContent: text }));
const fillOf = (e) => e.style.setProperty('--v', `${((e.value - e.min) / (e.max - e.min)) * 100}%`);
const mk = (w, ht) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(ht)); return c; };

/* ── 창 하나를 돌려 쓴다 ── */
const dlg = $('#dlg'); let onClose = null, turn = 0, sfx = () => {};
const use = (G) => { if (G?.sfx) sfx = (n) => G.sfx(n); };
const fin = () => { const f = onClose; onClose = null; f?.(); };
export function open(title, kids, { wide = false, close: done, sound = 'ui_open', kind = '' } = {}) {
  fin(); onClose = done || null; turn++;
  $('#dlgTitle').textContent = title; $('#dlgBody').replaceChildren(...[].concat(kids).filter(Boolean)); dlg.className = `${wide ? 'wide' : ''} ${kind}`.trim();
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = $('#dlgBody').scrollTop = 0; if (sound) sfx(sound);
}
export function close() { if (!dlg.open) return; dlg.close(); fin(); sfx('ui_close'); }
export const isOpen = () => dlg.open;
// 그림을 그리는 동안 창부터 연다. 그 사이에 닫았거나 다른 창을 열었으면 undefined
async function wait(title, text, make, opt) {
  open(title, h('p', { className: 'busy', role: 'status' }, icon('print'), text), opt); const my = turn;
  try { const v = await make(); return my === turn && dlg.open ? v : undefined; } catch { if (my === turn && dlg.open) { open(title, blank('warn', '그림을 만들지 못했어요', '창을 닫고 잠시 뒤에 다시 열어 주세요.'), { ...opt, sound: 'error' }); } }
}
$('#dlgClose').replaceChildren(icon('close'));
$('#dlgClose').addEventListener('click', close); dlg.addEventListener('close', () => { if (!dlg.open) fin(); }); dlg.addEventListener('cancel', () => sfx('ui_close'));
dlg.addEventListener('pointerdown', (e) => { if (e.target === dlg) { const r = dlg.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(); } });
// 창이 떠 있어도 그 위에 보이도록 popover로 띄운다
let tt; export function toast(m, ms = 4200) { const t = $('#toast'); t.textContent = m; t.hidden = false; if (t.showPopover) { try { t.hidePopover(); } catch {} try { t.showPopover(); } catch {} } clearTimeout(tt); tt = setTimeout(() => { try { t.hidePopover?.(); } catch {} t.hidden = true; }, ms); }
export function applyTheme(night) { document.documentElement.classList.toggle('night', !!night); const m = $('meta[name=theme-color]'); if (m) m.content = night ? '#0c0c0d' : '#ffffff'; }

/* ── 사람 그림 ── */
const xUrl = (hd) => `https://x.com/${encodeURIComponent(hd)}`, blankTab = (u) => window.open(u, '_blank', 'noopener');
export const serial = (p) => `${parseInt(p.gen) || 0}-${String(hash([...p.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) % 10000).padStart(4, '0')}`;
export const badge = (p) => `${!p.gen || p.gen === '예비' ? '' : p.gen + ' '}${DEPTS[p.dept] || ''}`;
let shade; function silhouette() { // 가렸거나 그림을 모르는 사원
  if (shade) return shade; const c = (shade = mk(200, 300)), g = c.getContext('2d'); g.fillStyle = '#111';
  g.beginPath(); g.arc(100, 78, 56, 0, 7); g.fill(); g.beginPath(); g.moveTo(30, 296); g.lineTo(38, 176); g.quadraticCurveTo(44, 144, 100, 144); g.quadraticCurveTo(156, 144, 162, 176); g.lineTo(170, 296); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(76, 146); g.lineTo(124, 146); g.lineTo(100, 214); g.closePath(); g.fill();
  g.fillStyle = '#111'; g.beginPath(); g.moveTo(92, 148); g.lineTo(108, 148); g.lineTo(112, 200); g.lineTo(100, 214); g.lineTo(88, 200); g.closePath(); g.fill(); return c;
}
const cuts = new WeakMap();
// 아바타의 한 동작을 여백 없이 잘라 준다
export function figure(avatar, state = 'idle') {
  if (!avatar) return silhouette(); const { img } = avatar.get(state); let c = cuts.get(img); if (c) return c;
  const w = img.naturalWidth || img.width, ht = img.naturalHeight || img.height;
  try { const full = mk(w, ht); full.getContext('2d').drawImage(img, 0, 0); c = studio.trim(full, 2); } catch { c = img; } cuts.set(img, c); return c;
}
const loading = (a) => a && [...a.images.values()].some((e) => !e.ok);
// 올린 그림은 늦게 오므로 다 받을 때까지 다시 그린다
export function portrait(avatar, w = 300, ht = 420, state = 'idle') {
  const c = mk(w, ht), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; let seen = -1, n = 0;
  const draw = () => {
    const late = n > 80, busy = loading(avatar) && !late, v = avatar?.version ?? 0;
    if (v !== seen || late) { seen = v; g.clearRect(0, 0, w, ht); if (!busy || avatar.get(state).own) { const f = figure(avatar, state), k = Math.min(w / f.width, ht / f.height); g.drawImage(f, (w - f.width * k) / 2, ht - f.height * k, f.width * k, f.height * k); } }
    if (busy) { n++; setTimeout(draw, 150); }
  }; draw(); return c;
}
// 증명사진이 있으면 사진, 없으면 캐릭터. avatar가 null이면(가린 사원) 사진도 보여 주지 않는다
export function bizcard(p, avatar) {
  const url = avatar && paperUrl(p, 'photo'), pic = h('div', { className: url ? 'pic photo' : 'pic' }); pic.append(url ? h('img', { src: url, alt: `${p.name} 증명사진`, onerror: () => { pic.className = 'pic'; pic.replaceChildren(portrait(avatar)); } }) : portrait(avatar));
  return h('div', { className: 'bizcard' }, pic, h('div', { className: 'txt' }, h('span', { className: 'co' }, icon('star'), '사장컴퍼니'), h('b', { textContent: p.name }), h('span', { className: 'd', textContent: badge(p) }), p.motto && h('span', { className: 'm', textContent: p.motto }), h('span', { className: 'ft' }, p.no && h('span', { className: 'no', textContent: p.no }), h('span', { className: 'h', textContent: p.handle ? '@' + p.handle : '' }))));
}
// 올린 사원증을 자르지 않고 크게
export function idCard(p, back) {
  const url = paperUrl(p, 'card'); if (!url) return; const box = h('div', { className: 'idbox' }); box.append(h('img', { className: 'idcard', src: url, alt: `${p.name} 사원증`, onerror: () => box.replaceChildren(h('p', { textContent: '사원증 그림을 불러오지 못했어요.' })) }));
  open(`${p.name} 사원증`, [desk(box), note('사원이 직접 올린 그림이에요. 본인 확인이 된 것은 아니에요.'), back && foot(ib('back', '돌아가기', { onclick: back }))], { sound: 'card_swish', kind: 'card' });
}

/* ── 명함 ── */
export function personCard(e, G) {
  use(G); const p = e.prof, hidden = G.hidden.has(p.id), mine = itemOf(G.me.i), theirs = itemOf(e.i), near = !e.gone && (!e.f || e.f === G.floor), go = (f) => () => { close(); f(); }, act = (ic, text, f, className = '') => ib(ic, text, { className, disabled: !near, onclick: go(f) });
  open('명함', [desk(bizcard(p, hidden ? null : e.avatar || e.actor?.avatar)),
    hidden && note('가려 둔 사원이에요. 그림과 말이 내 화면에 나오지 않아요.'),
    !hidden && !near && note(e.gone ? '지금은 퇴근했어요. 다시 만나면 건넬 수 있어요.' : `지금 ${e.f}에 있어요. 같은 층에서 만나면 건넬 수 있어요.`),
    !hidden && h('div', { className: 'row pair' }, mine && act('give', `${mine.n} 건네기`, () => G.offer(p.id, 'item')), mine?.k === 'drink' && theirs?.k === 'drink' && act('cheers', '건배하기', () => G.cheer(p.id, 'toast')), act('five', '하이파이브', () => G.cheer(p.id, 'five'))),
    !hidden && links(paperUrl(p, 'card') && ['pass', '사원증 보기', () => idCard(p, () => personCard(e, G))], p.handle && ['x', '트위터 보기', () => blankTab(xUrl(p.handle)), 'out']),
    h('div', { className: 'row tail' }, ib(hidden ? 'view1' : 'eyeoff', hidden ? '다시 보이기' : '이 사원 가리기', { className: 'quiet', onclick: () => { G.hide(p.id, !hidden); close(); } }), !G.net.solo && ib('flag', '신고', { className: 'quiet', onclick: () => report(p, G) })),
    !hidden && foot(act('card', '내 명함 건네기', () => { sfx('card_swish'); G.offer(p.id, 'card'); }, 'main'))], { sound: 'paper', kind: 'card' });
}
function report(p, G) {
  const sel = h('select', {}, ...['부적절한 그림', '다른 사람 사칭', '욕설이나 괴롭힘', '도용한 그림'].map((t) => new Option(t, t)));
  open('신고하기', [h('p', { textContent: `${p.name} 사원을 신고할까요? 관리자가 캐릭터 그림은 물론 증명사진, 사원증, 물건 그림까지 모두 확인해요.` }), h('label', { className: 'field' }, '이유', sel), foot(h('button', { className: 'main', textContent: '신고 보내기', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await G.net.api('/api/report', { method: 'POST', body: { id: p.id, reason: sel.value } }); G.hide(p.id, true); close(); toast('신고했어요. 내 화면에서는 바로 가려 둘게요.'); } catch (x) { toast(x.message); sfx('error'); } finally { b.disabled = false; } } }), h('button', { textContent: '그만두기', onclick: close }))]);
}
export function cardBinder(G) {
  use(G); const l = daily.cards(); if (!l.length) return open('명함첩', blank('cards', '아직 받은 명함이 없어요', '사원을 누르고 내 명함을 먼저 건네 보세요.'), { sound: 'paper' });
  // 지금 접속해 있으면 최신 모습, 아니면 명함에 적힌 모습
  const face = (p) => { if (G.hidden.has(p.id)) return null; const on = G.people.get(p.id); return on?.avatar || (p.look || p.sp ? new Avatar(G.net.solo ? { ...p, sp: {} } : p) : null); };
  open(`명함첩 ${l.length}장`, [desk(h('div', { className: 'binder' }, ...l.map((p) => h('button', { 'aria-label': `${p.name} 명함`, onclick: () => one(p) }, bizcard(p, face(p))))))], { wide: true, sound: 'paper', kind: 'album' });
  function one(p) {
    open('명함', [desk(bizcard(p, face(p))), note(`${longDate(p.at)}에 받은 명함이에요.`),
      links(!G.hidden.has(p.id) && paperUrl(p, 'card') && ['pass', '사원증 보기', () => idCard(p, () => one(p))], p.handle && ['x', '트위터 보기', () => blankTab(xUrl(p.handle)), 'out']),
      foot(ib('back', '명함첩으로', { className: 'main', onclick: () => cardBinder(G) }), ib('trash', '버리기', { onclick: () => { daily.dropCard(p.id); cardBinder(G); } }))], { sound: 'card_swish', kind: 'card' });
  }
}

/* ── 트윗 ── */
const FILES = { pass: '사옥_출입증', log: '근무일지', photo: '사옥_사진' };
async function tweet(canvas, kind, text, G, btn) {
  if (G.net.solo && window.self !== window.top) return toast('여기는 미리보기라 트윗 창이 안 열려요. 사이트를 올린 뒤에는 바로 열려요.', 6000);
  const w = window.open('', '_blank'); btn.disabled = true; btn.setAttribute('aria-busy', 'true');
  const go = (url) => { const u = `https://x.com/intent/post?text=${encodeURIComponent(text)}${url ? '&url=' + encodeURIComponent(url) : ''}`; if (w) { w.opener = null; w.location = u; } else location.href = u; };
  try {
    if (G.net.solo) { save(canvas, kind); go(''); toast('이미지를 저장했어요. 트윗에 직접 붙여 주세요.', 7000); }
    else { const { url } = await G.net.api(`/api/share?kind=${kind}`, { method: 'POST', body: await studio.toBlob(canvas) }); go(new URL(url, location.href).href); }
    sfx('success');
  } catch (x) { w?.close(); toast(x.message); sfx('error'); } finally { btn.disabled = false; btn.removeAttribute('aria-busy'); }
}
const save = (canvas, kind) => canvas.toBlob((b) => { if (!b) return toast('이미지를 만들지 못했어요. 다시 눌러 주세요.'); const a = h('a', { href: URL.createObjectURL(b), download: `${FILES[kind]}.png` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, 'image/png');
function shareRow(get, kind, text, G, last = true) {
  const file = async () => new File([await studio.toBlob(get())], 'sajang.jpg', { type: 'image/jpeg' });
  const canShare = navigator.canShare?.({ files: [new File([new Blob(['x'])], 'x.jpg', { type: 'image/jpeg' })] }) && matchMedia('(pointer:coarse)').matches;
  return h('div', { className: last ? 'row foot' : 'row pair' }, ib('x', '트윗하기', { className: last ? 'main' : '', onclick: (e) => tweet(get(), kind, text(), G, e.currentTarget) }), canShare && ib('up', '이미지로 공유', { onclick: async () => { try { await navigator.share({ files: [await file()], text: text() }); } catch {} } }), ib('save', '이미지 저장', { onclick: () => save(get(), kind) }));
}
const signed = (p) => `${badge(p)} ${p.name}\n#${HASHTAG}`;
export function photo(G, canvas) {
  use(G); canvas.className = 'shot print'; canvas.removeAttribute?.('style');
  open('사옥 사진', [desk(canvas), note(G.net.solo ? '다른 사원이 찍혔다면 올리기 전에 먼저 물어봐 주세요.' : '트윗하면 사진이 붙은 링크가 만들어져요. 다른 사원이 찍혔다면 먼저 물어봐 주세요.'), shareRow(() => canvas, 'photo', () => `사장컴퍼니 온라인 사옥에서 찍은 사진\n${signed(G.me.prof)}`, G)], { wide: true, sound: 'paper' });
}

/* ── 출입증과 근무일지 ── */
export function resume(go) {
  const inp = h('input', { placeholder: '이어 하기 코드 붙여넣기', autocomplete: 'off', spellcheck: false, 'aria-label': '이어 하기 코드' }), say = (bad, t) => { msg.className = bad ? 'err' : 'note'; msg.textContent = t; }, msg = h('p', { className: 'note', role: 'status', textContent: '전에 쓰던 기기에서 내 출입증을 열고 "다른 기기에서 이어 하기"를 누르면 코드가 나와요.' });
  const ok = ib('door', '들어가기', { className: 'main' });
  open('이어 하기', [h('p', { textContent: '이미 만든 캐릭터로 이 기기에서 이어서 출근해요.' }), h('form', { className: 'line', onsubmit: async (e) => { e.preventDefault(); const c = inp.value.trim(); if (!c) { say(true, '코드를 먼저 붙여 넣어 주세요.'); inp.focus(); return; } ok.disabled = true; say(false, '사원 명부를 확인하는 중이에요.'); try { await go(c); } catch (x) { say(true, x.message); } finally { ok.disabled = false; } } }, inp, ok), msg]);
}
function moveDevice(G) {
  open('다른 기기에서 이어 하기', [h('ol', { className: 'steps' }, h('li', { textContent: '아래 단추로 코드를 복사해요.' }), h('li', { textContent: '새 기기의 첫 화면에서 "이미 다니는 사원이에요"나 "다른 기기에서 이어 하기"를 눌러요.' }), h('li', { textContent: '코드를 붙여 넣고 들어가요.' })), h('p', { className: 'warn' }, icon('lock'), h('span', { textContent: '코드를 아는 사람은 내 캐릭터로 들어올 수 있어요. 다른 사람에게 보내지 마세요.' })), note('명함첩은 기기마다 따로 저장돼요.'), foot(ib('copy', '코드 복사', { className: 'main', onclick: async () => { try { await navigator.clipboard.writeText(G.net.token); close(); toast('코드를 복사했어요.'); } catch { toast('복사하지 못했어요. 브라우저의 클립보드 권한을 확인해 주세요.'); } } }))]);
}
const loadPic = (url) => (url ? new Promise((ok) => picture(url).on((e) => ok(e.img))) : null);
const longDate = (s) => { const [y, m, d] = String(s || '').split(/\D+/).map(Number); return d ? `${y}년 ${m}월 ${d}일 ${'일월화수목금토'[new Date(y, m - 1, d).getDay()]}요일` : s || ''; };
const span = (min) => { const m = Math.max(0, Math.round(+min || 0)), hr = Math.floor(m / 60); return [hr && `${hr}시간`, (m % 60 || !hr) && `${m % 60}분`].filter(Boolean).join(' '); };
export async function pass(G) {
  use(G); const p = G.me.prof, c = await wait('내 출입증', '출입증을 뽑는 중이에요', async () => { const [photo] = await Promise.all([loadPic(paperUrl(p, 'photo')), studio.ready()]); return studio.renderPass(p, figure(G.me.avatar), { deptName: DEPTS[p.dept], serial: serial(p), issuedAt: new Date(), night: G.night, photo }); }, { wide: true, sound: 'card_swish' }); if (!c) return; c.className = 'shot';
  open('내 출입증', [desk(c), links(paperUrl(p, 'card') && ['pass', '올린 사원증 보기', () => idCard(p, () => pass(G))], ['edit', '캐릭터나 정보 고치기', () => { close(); G.edit(); }], !G.net.solo && ['phone', '다른 기기에서 이어 하기', () => moveDevice(G)], ['exit', '퇴사하기', () => quit(G)]), shareRow(() => c, 'pass', () => `사장컴퍼니 온라인 사옥에 출근했습니다.\n${signed(p)}`, G)], { wide: true, sound: null });
}
export function quit(G) {
  use(G); const solo = G.net.solo;
  open('퇴사하기', [h('p', { className: 'lead', textContent: '퇴사하면 아래 기록이 모두 지워지고 되돌릴 수 없어요.' }), h('ul', { className: 'gone' }, ...(solo ? ['이름과 사원 정보', '올린 그림과 물건', '명함첩과 근무일지'] : ['이름과 사원 정보', '올린 그림과 물건', '보관실에 남긴 기록', '명함첩']).map((t) => h('li', {}, icon('trash'), t))), note(solo ? '이 브라우저에 저장된 것만 지워요.' : '서버와 이 브라우저에서 함께 지워요.'),
    foot(h('button', { textContent: '계속 다니기', className: 'main', onclick: close }), h('button', { textContent: '모두 지우고 퇴사', onclick: (e) => { const b = e.currentTarget; b.disabled = true; b.textContent = '짐을 싸는 중'; Promise.resolve(G.quit()).finally(() => close()); } }))]);
}
export async function dayLog(G, { leaving = false } = {}) {
  use(G); const p = G.me.prof, title = leaving ? '오늘도 수고하셨습니다' : '근무일지'; let c, run = 0; const box = desk(), memo = h('input', { maxLength: 40, value: daily.today().memo, placeholder: '오늘 하루 한 줄' });
  const draw = async () => { const id = ++run, n = await studio.renderLog(p, figure(G.me.avatar), { ...daily.forCard(), memo: memo.value }, { deptName: DEPTS[p.dept], night: G.night }); if (id !== run) return true; c = n; c.className = 'shot'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', '트윗에 붙는 근무일지 그림'); box.replaceChildren(c); return true; };
  if (!(await wait(title, '근무일지를 정리하는 중이에요', async () => { await studio.ready(); return draw(); }, { sound: 'paper', kind: 'log' }))) return;
  let t; memo.addEventListener('input', () => { daily.setMemo(memo.value); clearTimeout(t); t = setTimeout(draw, 250); });
  const text = () => { const l = daily.today(); return `오늘의 근무일지\n${l.in} 출근${l.out ? `, ${l.out} 퇴근` : ''}. 업무 ${l.jobs.length}건${l.met.length ? `, 만난 사원 ${l.met.length}명` : ''}${memo.value ? `\n${memo.value}` : ''}\n#${HASHTAG}`; };
  open(title, [logSheet(daily.forCard()), h('label', { className: 'field' }, '한마디', memo), h('h3', { className: 'cap', textContent: '트윗에 붙는 그림' }), box, shareRow(() => c, 'log', text, G, !leaving), leaving && foot(h('button', { className: 'main', textContent: '퇴근하기', onclick: () => { close(); G.leave(); } }), h('button', { textContent: '조금 더 일하기', onclick: close }))], { sound: null, kind: 'log' });
}
// 근무일지 한 장
function logSheet(l) {
  const cell = (k, v) => h('div', {}, h('dt', { textContent: k }), h('dd', { textContent: v })), some = (a) => (a.length ? a.join(', ') : '없음');
  return h('section', { className: 'report' }, h('p', { className: 'date' }, h('strong', { textContent: longDate(l.date) }), l.duty && h('span', { textContent: `오늘 당직 ${l.duty}` })),
    h('dl', { className: 'clock' }, cell('출근', l.in || '기록 없음'), cell('퇴근', l.out || '근무 중'), cell('머문 시간', span(l.minutes))),
    h('h3', {}, '처리한 업무', h('small', { textContent: `${l.jobs.length}건` })), l.jobs.length ? h('ol', { className: 'done' }, ...l.jobs.map((j) => h('li', {}, h('span', { textContent: j }), h('em', { textContent: '승인' })))) : h('p', { className: 'note', textContent: '아직 처리한 업무가 없어요. 화면 왼쪽 위 오늘의 업무를 확인해 보세요.' }),
    h('dl', { className: 'facts' }, cell('다닌 곳', some(l.rooms)), cell('만난 사원', l.met.length ? `${l.met.length}명. ${l.met.slice(-6).join(', ')}` : '없음'), cell('건넨 것', `명함 ${+l.cards || 0}장, 물건 ${+l.given || 0}개`), cell('챙긴 물건', some(l.items))));
}

/* ── 방에서 하는 일 ── */
export { drawItem };
// 물건 하나의 그림. i는 ITEM 키나 올린 물건. 늦게 오는 그림은 받으면 다시 그린다
export function itemIcon(i, size = 128) { const c = mk(size, size), put = (from) => { const g = c.getContext('2d'); g.clearRect(0, 0, size, size); g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, size, size); }, from = itemCanvas(i, size > 128 ? 256 : 128); c.className = 'item'; put(from); if (!from.ready) whenReady(from, put); return c; }
// 마시기와 먹기, 남은 횟수
export const useWord = (i) => ({ drink: '마시기', food: '먹기', thing: typeof i === 'string' ? '써 보기' : '자랑하기' })[itemOf(i)?.k] || null;
const SHELF = { coffee: ['americano', 'latte', 'cocoa', 'mix', 'tea'], vend: ['water', 'cola', 'juice', 'milk'] }, KIND = { drink: '마실 것', food: '먹을 것', thing: '그냥 물건' };
export function items(z, G) {
  use(G); const list = (z.act.items || SHELF[z.act.type] || []).filter((i) => itemOf(i)), held = itemOf(G.me.i), own = myList(G.me.prof), kinds = new Set(list.map((i) => itemOf(i).k));
  const goods = (l) => h('div', { className: 'goods' }, ...l.map((i) => h('button', { onclick: () => { close(); G.hold(i); } }, itemIcon(i), h('span', { textContent: itemOf(i).n }))));
  const shelf = list.length > 8 && kinds.size > 1 ? ['drink', 'food', 'thing', 'trash'].filter((k) => kinds.has(k)).map((k) => h('section', { className: 'group' }, h('h3', { textContent: KIND[k] || '치울 것' }), goods(list.filter((i) => itemOf(i).k === k)))) : [goods(list)];
  open(z.name, [z.act.note && h('p', { textContent: z.act.note }), ...shelf, note(held ? `새로 고르면 들고 있던 ${eul(held.n)} 치우고 바꿔 들어요.` : `${kinds.has('drink') || kinds.has('food') ? matchMedia('(pointer:coarse)').matches ? '손에 들면 점프 옆에 마시기나 먹기 단추가 나와요. ' : '손에 들고 R을 누르면 마시거나 먹어요. ' : ''}다른 사원에게 건넬 수도 있어요.`), (own.length > 0 || held) && h('div', { className: 'row pair' }, own.length > 0 && ib('bag', '내 물건에서 고르기', { onclick: () => myThings(G) }), held && ib('trash', `${held.n} 치우기`, { onclick: () => { close(); G.hold(null); } }))], { wide: list.length > 8, kind: 'shop' });
}

/* ── 내 물건: 직접 올린 그림을 손에 든다 ── */
const myList = (p) => THINGS.filter((k) => p?.sp?.[k]);
export const thingName = (p, k) => p?.things?.[k]?.n || `물건 ${THINGS.indexOf(k) + 1}`;
const thingUrl = (p, k) => p.src?.[k] || `/api/sprite/${p.id}/${k}?v=${p.sp[k]}`;
const asData = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('그림을 저장하지 못했어요.')); r.readAsDataURL(blob); });
// 서버로 보내는 신청서 칸. 입사 신청서와 내 물건이 같이 쓴다
export function profileForm(p) { const fd = new FormData(); for (const k of ['name', 'handle', 'rank', 'dept', 'gen', 'motto', 'no']) fd.append(k, p[k] || ''); fd.append('look', JSON.stringify(p.look || {})); fd.append('things', JSON.stringify(p.things || {})); return fd; }
export function drawFit(c, img, pad = 6) { const g = c.getContext('2d'), w = img?.naturalWidth || img?.width, ht = img?.naturalHeight || img?.height; g.clearRect(0, 0, c.width, c.height); if (!w || !ht) return; const k = Math.min((c.width - pad * 2) / w, (c.height - pad * 2) / ht); g.imageSmoothingQuality = 'high'; g.drawImage(img, (c.width - w * k) / 2, (c.height - ht * k) / 2, w * k, ht * k); }
// 물건 한 칸을 채우는 양식. pic: 이미 올린 그림, onChange({c: 새 그림 또는 null, n, k}): 바뀔 때마다. take(file)로 밖에서 그림을 넣을 수 있다
export function thingForm({ slot, pic = null, meta = {}, onChange = () => {} }) {
  let raw = null, alpha = false, out = null, kind = THING_KINDS[meta.k] ? meta.k : 'thing', cut = true, raf = 0; const cv = mk(200, 200), err = h('p', { className: 'err', role: 'alert', hidden: true }), say = (m) => { err.hidden = !m; err.textContent = m || ''; };
  const name = h('input', { value: meta.n || '', maxLength: LIMITS.thing, placeholder: '예: 우리 집 머그컵', autocomplete: 'off', oninput: () => tell(), onkeydown: (e) => { if (e.key === 'Enter') e.preventDefault(); } });
  const tol = h('input', { type: 'range', min: 4, max: 90, value: 30, oninput: () => { fillOf(tol); cancelAnimationFrame(raf); raf = requestAnimationFrame(trim); } }), tolRow = h('label', { className: 'slide' }, h('span', { textContent: '지우는 정도' }), tol), mode = seg([['cut', '배경 지우기'], ['as', '그대로']], 'cut', (v) => { cut = v === 'cut'; trim(); }, '그림 배경');
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, onchange: () => { const f = file.files[0]; file.value = ''; if (f) take(f); } }), pick = h('button', { type: 'button', onclick: () => file.click() });
  const value = () => (out || pic ? { c: out, n: name.value.trim().slice(0, LIMITS.thing) || `물건 ${THINGS.indexOf(slot) + 1}`, k: kind } : null), tell = () => { const v = value(); if (v) onChange(v); };
  fillOf(tol);
  const paint = () => { drawFit(cv, out || pic); cv.classList.toggle('none', !(out || pic)); pick.replaceChildren(icon('image'), out || pic ? '다른 그림으로 바꾸기' : '물건 그림 고르기'); mode.hidden = !raw || alpha; tolRow.hidden = mode.hidden || !cut; };
  function trim() { if (!raw) return; try { out = studio.thingPicture(raw, { cut, tolerance: +tol.value }); say(''); } catch { say('그림이 전부 지워졌어요. 지우는 정도를 줄이거나 그대로를 골라 주세요.'); } paint(); tell(); }
  async function take(f) { say(''); try { const r = await studio.loadUpload(f); raw = r; alpha = studio.hasAlpha(r); trim(); } catch (e) { say(e.message); } }
  const el = h('div', { className: 'thingForm' }, h('div', { className: 'thingPic' }, cv, pick, file), h('div', { className: 'thingTxt' }, mode, tolRow, h('label', { className: 'field' }, '이름', name), h('div', { className: 'field' }, '종류', seg(Object.entries(THING_KINDS), kind, (v) => { kind = v; tell(); }, '물건 종류')), err)); paint();
  if (pic && !(pic.naturalWidth || pic.width)) pic.onload = paint;
  return { el, take, value, say };
}
// 그림과 설명을 저장한다. v가 null이면 그 자리를 비운다
async function saveThing(G, key, v) {
  const p = G.me.prof, things = Object.fromEntries(Object.entries(p.things || {}).filter(([k]) => k !== key && p.sp?.[k])), blob = v?.c ? await studio.exportPaper(v.c) : null; if (v) things[key] = { n: v.n, k: v.k }; let prof;
  if (G.net.solo) {
    const src = { ...p.src }, sp = { ...p.sp }; if (blob) { src[key] = await asData(blob); sp[key] = (sp[key] || 0) + 1; } else if (!v) { delete src[key]; delete sp[key]; }
    prof = { ...p, sp, things }; delete prof.src; store.set({ profile: prof }); if ((blob || !v) && !(await db.patchSprites({ [key]: src[key] || null })) && blob) toast('이 브라우저에는 그림을 저장할 수 없어서, 창을 닫으면 그림이 사라져요.', 7000); prof.src = db.asSrc(src);
  } else {
    if (blob) prof = (await G.net.api(`/api/sprite/${key}`, { method: 'PUT', body: blob })).profile; else if (!v) prof = (await G.net.api(`/api/sprite/${key}`, { method: 'DELETE' })).profile;
    if (prof) Object.assign(p, prof); prof = (await G.net.api('/api/me', { method: 'PUT', body: profileForm({ ...p, things }) })).profile;
  }
  Object.assign(p, prof); G.onProfile?.(p); if (G.me.i?.s === key && (G.me.i.o === p.id || G.me.i.o === G.me.id)) G.hold(v ? key : null);
}
export function myThings(G) {
  use(G); const p = G.me.prof, solo = G.net.solo;
  const row = (k) => {
    if (!p.sp?.[k]) return h('li', { className: 'empty' }, h('button', { 'aria-label': `${THINGS.indexOf(k) + 1}번 칸에 물건 올리기`, onclick: () => edit(k) }, h('span', { className: 'slot' }, icon('plus')), '물건 올리기'));
    const n = thingName(p, k), kind = p.things?.[k]?.k || 'thing', on = G.me.i?.s === k && G.me.i.o === p.id;
    return h('li', {}, h('img', { src: thingUrl(p, k), alt: '' }), h('div', {}, h('strong', { textContent: n }), h('small', { textContent: THING_KINDS[kind] + (USES[kind] ? `, ${USES[kind]}번 ${kind === 'drink' ? '마실' : '먹을'} 수 있어요` : '') })), h('div', { className: 'row' }, h('button', { className: 'main', textContent: on ? '들고 있어요' : '들기', disabled: on, onclick: () => { close(); G.hold(k); } }), h('button', { textContent: '고치기', 'aria-label': `${n} 고치기`, onclick: () => edit(k) }), ib('trash', h('span', { className: 'vh', textContent: '지우기' }), { className: 'quiet', title: '지우기', 'aria-label': `${n} 지우기`, onclick: () => remove(k, n) })));
  };
  const lead = '직접 그린 물건을 올려서 들고 다닐 수 있어요. 네 개까지 올릴 수 있고, 마실 것과 먹을 것은 실제로 마시고 먹을 수 있어요.';
  open('내 물건', [h('p', { textContent: lead }), h('ul', { className: 'things' }, ...THINGS.map(row)), h('p', { className: 'note', textContent: solo ? '그림은 이 브라우저에만 저장돼요. 써도 된다고 허락받은 그림만 올려 주세요.' : '올린 물건은 접속한 사람 모두에게 보여요. 써도 된다고 허락받은 그림만 올려 주세요.' })], { sound: 'paper' });
  function edit(k) {
    const has = p.sp?.[k], pic = has ? new Image() : null, form = thingForm({ slot: k, pic, meta: p.things?.[k] }); if (pic) pic.src = thingUrl(p, k);
    open(has ? '물건 고치기' : '물건 올리기', [form.el, foot(h('button', { className: 'main', textContent: '저장하기', onclick: async (e) => { const b = e.currentTarget, v = form.value(); if (!v) return form.say('물건 그림을 먼저 골라 주세요.'); b.disabled = true; b.textContent = '저장하는 중'; try { await saveThing(G, k, v); sfx('success'); myThings(G); toast(`${eul(v.n)} 내 물건에 넣었어요.`); } catch (x) { form.say(x.message); sfx('error'); } finally { b.disabled = false; b.textContent = '저장하기'; } } }), h('button', { textContent: '그만두기', onclick: () => myThings(G) }))], { sound: null });
  }
  function remove(k, n) { open('물건 지우기', [h('p', { textContent: `${eul(n)} 지울까요? 되돌릴 수 없어요.` }), foot(h('button', { className: 'main', textContent: '지우기', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await saveThing(G, k, null); myThings(G); } catch (x) { toast(x.message); sfx('error'); b.disabled = false; } } }), h('button', { textContent: '그만두기', onclick: () => myThings(G) }))], { sound: null }); }
}
export function board(G) {
  use(G); open('사내 게시판', [desk(h('ul', { className: 'pins' }, ...NOTICES.map((n) => h('li', {}, h('time', { textContent: n.date }), h('a', { href: n.url, target: '_blank', rel: 'noopener' }, n.text, icon('out')))))), h('h3', { className: 'cap', textContent: '사장컴퍼니 공식 채널' }), links(...LINKS.map((l) => [/x\.com/.test(l.url) ? 'x' : /youtube/.test(l.url) ? 'sound' : 'door', l.name, () => blankTab(l.url), 'out']))], { sound: 'paper' });
}
export function notes(G) {
  use(G); const ul = h('ul', { className: 'ledger' }, h('li', { className: 'none', textContent: '기록을 꺼내는 중이에요.' })), inp = h('input', { maxLength: 100, placeholder: '한 줄 남기기', 'aria-label': '남길 기록' });
  const li = (n) => h('li', {}, h('p', { textContent: n.m }), h('small', { textContent: `${badge(n)} ${n.name}, ${new Date(n.at).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })}` }));
  const fill = (l) => ul.replaceChildren(...(l.length ? l.slice().sort((a, b) => b.at - a.at).map(li) : [h('li', { className: 'none', textContent: '아직 아무도 남기지 않았어요. 첫 줄을 적어 주세요.' })]));
  const a = (e) => fill(e.detail.list), b = (e) => { ul.querySelector('.none')?.remove(); ul.prepend(li(e.detail.n)); };
  G.net.addEventListener('notes', a); G.net.addEventListener('note', b);
  open('문서 보관실 기록', [h('form', { className: 'line stick', onsubmit: (e) => { e.preventDefault(); const m = inp.value.trim(); if (m) { G.sendNote(m); inp.value = ''; sfx('stamp'); } } }, inp, ib('edit', '남기기', { className: 'main' })), ul, h('p', { className: 'note', textContent: '이무기가 전부 읽습니다. 최근 100개까지 보관해요.' })], { sound: 'paper', close: () => { G.net.removeEventListener('notes', a); G.net.removeEventListener('note', b); } });
  G.askNotes();
}
export function whiteboard(G) {
  use(G); const cv = h('canvas', { id: 'wb', width: 1000, height: 600 }), g = cv.getContext('2d'); let color = '#111111', w = 4, down = false, pts = []; g.drawImage(G.boardCv, 0, 0);
  const at = (e) => { const r = cv.getBoundingClientRect(); return [Math.round(((e.clientX - r.left) / r.width) * 1000), Math.round(((e.clientY - r.top) / r.height) * 600)].map((v, i) => Math.max(0, Math.min(i ? 600 : 1000, v))); };
  const flush = () => { if (pts.length < 2) return; G.stroke({ c: color, w, p: pts }, true); pts = pts.slice(-2); };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture?.(e.pointerId); down = true; pts = at(e); }); cv.addEventListener('pointermove', (e) => { if (!down) return; const p = at(e), n = pts.length; if (Math.hypot(p[0] - pts[n - 2], p[1] - pts[n - 1]) < 3) return; pts.push(...p); if (pts.length >= 24) flush(); });
  const up = () => { if (!down) return; down = false; flush(); pts = []; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  const pens = h('div', { className: 'pens' }), inks = [['#111111', '검정'], ['#c1272d', '빨강'], ['#1f5fbf', '파랑'], ['#2f8f4e', '초록'], ['#e7a800', '노랑'], ['#ffffff', '지우개']];
  const paint = () => pens.replaceChildren(h('div', { role: 'group', 'aria-label': '펜 색' }, ...inks.map(([c, n]) => h('button', { className: c === '#ffffff' ? 'rub' : 'ink', style: c === '#ffffff' ? null : `background:${c}`, 'aria-label': n, title: n, 'aria-pressed': String(color === c), onclick: () => { color = c; paint(); } }, ...(c === '#ffffff' ? [icon('eraser'), n] : [])))), h('div', { role: 'group', 'aria-label': '굵기' }, ...[[4, '가늘게'], [10, '보통'], [22, '굵게']].map(([v, n]) => h('button', { className: 'nib', 'aria-pressed': String(w === v), onclick: () => { w = v; paint(); } }, h('i', { style: `height:${Math.max(2, v / 2)}px` }), n)))); paint();
  G.onBoard = () => { g.drawImage(G.boardCv, 0, 0); };
  open('크리에이티브팀 화이트보드', [desk(h('div', { className: 'wbframe' }, cv)), pens, h('p', { className: 'note', textContent: '그린 내용은 모두에게 바로 보이고, 2F 벽에 걸린 화이트보드에도 나타나요.' })], { wide: true, kind: 'draw', close: () => { up(); G.onBoard = null; } });
}

/* ── 엘리베이터 버튼판 ── floors: [{f, name, rooms, locked, here}] 위층부터. 잠긴 층은 여기서 한마디 하고 onPick을 부르지 않는다. */
export function elevator(G, { floors, onPick }) {
  use(G); const here = floors.find((x) => x.here)?.f || G.floor, no = h('b', { textContent: here }), say = h('span', { role: 'status', textContent: '층을 눌러 주세요' }), dir = h('span', { className: 'arrow', 'aria-hidden': 'true' }), order = floors.map((x) => x.f); let done = false;
  const btn = (x) => h('li', { className: `${x.here ? 'here' : ''} ${x.locked ? 'locked' : ''}` }, h('button', { className: 'key', 'aria-label': `${x.f} ${x.name}${x.locked ? ', 잠긴 층' : ''}${x.here ? ', 지금 있는 층' : ''}`, onclick: (e) => {
    if (done) return; const b = e.currentTarget; sfx('ui_click');
    if (x.here) { say.textContent = '지금 이 층이에요'; return; }
    if (x.locked) { say.textContent = rand(LOCKED_LINES[x.f] || TRAINEE_LINES); b.classList.remove('deny'); void b.offsetWidth; b.classList.add('deny'); sfx('error'); return; }
    done = true; b.classList.add('lit'); no.textContent = x.f; dir.replaceChildren(icon(order.indexOf(x.f) < order.indexOf(here) ? 'rise' : 'fall')); say.textContent = `${x.name}, 문이 닫힙니다`; setTimeout(() => { close(); onPick(x.f); }, 420);
  } }, h('b', { textContent: x.f })), h('div', { className: 'dir' }, h('strong', {}, x.name, x.locked ? icon('lock') : null, x.here && h('em', { textContent: '지금 층' })), x.rooms && h('small', { textContent: x.rooms })));
  open('엘리베이터', [h('div', { className: 'cop' }, h('div', { className: 'ind' }, no, say, dir), h('ol', { className: 'keys' }, ...floors.map(btn)), h('p', { className: 'plate', textContent: '정원 13명 / 1,000kg\n비상시 관리실에 알려 주세요' }))], { kind: 'lift' });
}

/* ── 설정 ── */
const DEF = { master: 0.8, sfx: 0.9, ambient: 0.7, music: 0.5, sens: 1, sensFps: 1, invertY: false, invertDrag: false, shake: true, quality: 'mid', theme: 'auto' };
export const defaultSettings = () => ({ ...DEF });
let uid = 0;
export function seg(options, cur, pick, label) { const name = `seg${++uid}`; return h('div', { className: 'seg', role: 'radiogroup', 'aria-label': label }, ...options.map(([v, n]) => h('label', {}, h('input', { type: 'radio', name, value: String(v), checked: cur === v, onchange: () => pick(v) }), h('span', { textContent: n })))); }
export function settings(G) {
  use(G); const val = (k) => G.settings?.[k] ?? DEF[k];
  const range = (k, n, min, max, step, f) => { const out = h('output', { textContent: f(val(k)) }), inp = h('input', { type: 'range', min, max, step, value: val(k), oninput: () => { const v = +inp.value; out.textContent = f(v); fillOf(inp); G.setSetting(k, v); }, onchange: () => sfx('ui_click') }); fillOf(inp); return h('label', { className: 'slide' }, h('span', { textContent: n }), inp, out); };
  const pct = (v) => (v ? `${Math.round(v * 100)}` : '끔'), check = (k, n, sub) => h('label', { className: 'check' }, h('input', { type: 'checkbox', role: 'switch', checked: !!val(k), onchange: (e) => { G.setSetting(k, e.target.checked); sfx('ui_click'); } }), h('span', {}, n, h('small', { textContent: sub })));
  open('설정', [
    h('section', { className: 'group' }, h('h3', { textContent: '소리' }), range('master', '전체', 0, 1, 0.05, pct), range('sfx', '효과음', 0, 1, 0.05, pct), range('ambient', '주변 소리', 0, 1, 0.05, pct), range('music', '음악', 0, 1, 0.05, pct)),
    h('section', { className: 'group' }, h('h3', { textContent: '조작' }), range('sensFps', '1인칭 마우스 감도', 0.2, 3, 0.1, (v) => `${(+v).toFixed(1)}배`), check('invertY', '1인칭 위아래 반대로', '마우스를 위로 움직이면 아래를 봐요.'), range('sens', '끌어서 볼 때 감도', 0.2, 2.5, 0.1, (v) => `${(+v).toFixed(1)}배`), check('invertDrag', '끄는 방향 반대로', '3인칭과 2인칭, 터치로 끌어서 볼 때만 바뀌어요.'), check('shake', '카메라 흔들림', '걸을 때 화면이 살짝 흔들려요. 어지러우면 꺼 주세요.')),
    h('section', { className: 'group' }, h('h3', { textContent: '화면' }), h('div', { className: 'field' }, '그래픽 품질', seg([['lite', '아주 낮음'], ['low', '낮음'], ['mid', '보통'], ['high', '높음']], val('quality'), (v) => G.setSetting('quality', v), '그래픽 품질')), h('div', { className: 'field' }, '낮과 밤', seg([['auto', '시간에 맞춤'], ['day', '낮'], ['night', '밤']], val('theme'), (v) => G.setSetting('theme', v), '낮과 밤'))),
    links(['keys', '조작법 보기', () => keys(G)], G.hidden?.size && ['view1', `가린 사원 ${G.hidden.size}명 다시 보이기`, () => { G.unhideAll(); close(); }])], { kind: 'set' });
}

/* ── 조작법 ── */
export function keys(G) {
  use(G); const k = (...a) => a.map((t) => h('kbd', { textContent: t })), table = (title, rows) => h('section', { className: 'group' }, h('h3', { textContent: title }), h('dl', { className: 'keymap' }, ...rows.map(([a, b]) => h('div', {}, h('dt', {}, ...[].concat(a)), h('dd', { textContent: b })))));
  const kb = table('키보드와 마우스', [[k('W', 'A', 'S', 'D'), '걷기 (방향키도 돼요)'], [k('Shift'), '누르고 있으면 달리기'], [k('Space'), '점프'], [k('E', '2', '3', '4'), '앞에 있는 것 고르기. 앉기, 줍기, 말 걸기. 1은 E와 같아요'], [k('1', '2', '3', '4'), '대화할 때 대답 고르기'], [k('Esc'), '대화 마치기, 대화 기록 닫기'], [k('R'), '들고 있는 것 마시기, 먹기'], [k('G'), '들고 있는 것 내려놓기'], [k('T'), '감정 창 열고 닫기. 열려 있을 때 숫자를 누르면 그 동작을 해요'], [k('V'), '시점 바꾸기'], [k('Y', 'N'), '건네받기, 거절하기'], [k('Enter'), '말하기'], [k('C'), '대화 기록 열고 닫기. 열어 둔 채로 걸을 수 있어요'], ['마우스 움직이기', '1인칭에서 둘러보기. 별이 가리키는 것을 클릭하면 골라요'], [k('Alt'), '1인칭에서 누르고 있는 동안 커서 꺼내기. Esc로도 나와요'], ['마우스로 끌기', '3인칭과 2인칭에서 둘러보기'], ['휠', '카메라 거리'], ['사원 누르기', '명함, 건네기, 건배, 하이파이브']]);
  const tc = table('터치', [['왼쪽 아래 원', '걷기, 끝까지 밀면 달리기'], ['오른쪽 화면 끌기', '둘러보기. 도는 방향은 시점에 적혀 있어요'], ['오른쪽 아래', '점프. 뭔가 들고 있으면 옆에 마시기와 내려놓기가 나와요'], ['점프 위 버튼', '지금 할 수 있는 일. 맨 아래가 가장 가까운 것이고, 할 일이 없으면 안 보여요'], ['대화할 때', '오른쪽 버튼으로 대답하고, X로 마쳐요'], ['말풍선 버튼', '대화 기록 열기. 닫을 때는 X를 누르거나 창 머리를 밀어요'], ['사원 누르기', '명함, 건네기, 건배, 하이파이브']]);
  const vw = table('시점', [['1인칭', '내 눈으로 봐요. 마우스를 움직이는 쪽을 봐요. 터치로 끌면 눈앞의 장면이 손을 따라와요.'], ['3인칭', '뒤에서 따라가며 봐요. 끄는 쪽으로 시점이 돌아요.'], ['2인칭', '앞에서 내 얼굴을 보며 걸어요. 끄는 방향은 3인칭과 같아요.'], ['반대가 편하면', '설정의 조작에서 바꿀 수 있어요.']]);
  const tips = h('section', { className: 'group' }, h('h3', { textContent: '알아 두면 좋아요' }), h('ul', { className: 'tips' }, ...['명함이나 물건을 건네면 상대가 받을지 고를 수 있어요.', '내려놓은 물건은 30분 동안 그 자리에 있고, 지나가던 사원이 집어 갈 수 있어요.', '메뉴의 내 물건에서 직접 그린 물건을 올려 들고 다닐 수 있어요.', '감정 버튼에서 앉기, 기쁨, 슬픔 같은 동작을 고를 수 있어요. 움직이면 풀려요.', '밤 10시부터 새벽 5시까지는 사옥이 밤이 되고 간부들의 자리와 대사가 달라져요.'].map((t) => h('li', { textContent: t }))));
  const [first, ...rest] = matchMedia('(pointer:coarse)').matches ? [tc, vw, kb] : [kb, vw, tc]; open('조작법', h('div', { className: 'manual' }, h('div', {}, first), h('div', {}, ...rest.slice(0, 1), tips, ...rest.slice(1))), { wide: true, kind: 'keysheet' });
}
export const help = keys;
