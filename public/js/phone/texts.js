// 문자(1:1 + 단톡방): 대화 목록, 대화 하나({ to }), 받을 사람 고르기({ pick: true, clip }), 단톡방 만들기({ group: true }).
import { h, badge, open, close, personCard, report, toast } from '../ui.js';
import { icon } from '../icons.js';
import { kst } from '../time.js';
import { picOf } from '../chatlog.js';
import { Avatar } from '../avatar.js';
import * as daily from '../daily.js';
import { GROUPS, LIMITS } from '../shared.js';
import { MAX, SHOWN, isGroup } from './inbox.js';
import { fmtDur, gist, isVideoX, prepareMedia, savePic } from './pics.js';
const GAP = 3 * 60_000, NEAR = 8, WARN = 180; // 한 묶음으로 보는 사이, 맨 아래로 치는 거리, 남은 글자 수를 보여 주기 시작하는 길이
const NOTE = '문자와 사진·동영상은 서버에 저장되고, 사진·동영상은 30일쯤 지나면 지워져요. 전화번호나 주소 같은 개인정보는 보내지 마세요.', GONE = '퇴사한 사원';
const blank = (ic, title, text, ...kids) => h('div', { className: 'blank' }, icon(ic), h('strong', { textContent: title }), h('p', { textContent: text }), ...kids), note = (textContent) => h('p', { className: 'note', textContent });
const touch = () => !!document.querySelector('#hud')?.classList.contains('touch'), full = (p) => ({ ...p, look: p.look || {}, sp: p.sp || {} }), face = (p) => h('span', { className: 'txFace' }, p ? picOf({ id: p.id, prof: full(p) }) : icon('person'));
const groupFace = (g, meId) => {
  const mems = (g?.members || []).filter((p) => p.id !== meId).slice(0, 4);
  if (!mems.length) return h('span', { className: 'txFace txGrpFace' }, icon('people'));
  return h('span', { className: `txFace txGrpFace n${Math.min(4, mems.length)}` }, ...mems.map((p) => picOf({ id: p.id, prof: full(p) })));
};
const dayOf = (at) => { const k = kst(at); return `${k.y === kst().y ? '' : `${k.y}년 `}${+k.md.slice(0, 2)}월 ${+k.md.slice(3)}일`; }, when = (at) => { if (!at) return ''; const k = kst(at); return k.date === kst().date ? k.hm : k.date === kst(Date.now() - 864e5).date ? '어제' : dayOf(at); };
// 줄 하나: 얼굴, 이름과 부서, 아래 한 줄, 오른쪽 끝
const row = (p, pic, sub, end, onclick) => h('li', {}, h('button', { type: 'button', 'data-id': p?.id || '', onclick }, pic, h('span', { className: 't' }, h('b', {}, p?.name || GONE, p && h('i', { textContent: badge(p) })), sub), h('span', { className: 's' }, ...end)));
const groupRow = (g, pic, sub, end, onclick) => h('li', {}, h('button', { type: 'button', 'data-id': g.id, onclick }, pic, h('span', { className: 't' }, h('b', {}, g.name, h('em', { className: 'txCnt', textContent: String(g.members?.length || 0) })), sub), h('span', { className: 's' }, ...end)));

export function contactsOf(G, exclude = new Set()) {
  const shown = (p) => p?.id && p.id !== G.me.id && p.id !== G.me.prof?.id && !G.hidden.has(p.id) && !exclude.has(p.id);
  const byName = (a, b) => a.p.name.localeCompare(b.p.name, 'ko');
  const on = [...G.people.values()].map((e) => ({ p: e.prof, f: e.f })).filter((x) => shown(x.p)).sort(byName);
  const off = daily.cards().filter((p) => shown(p) && !G.people.has(p.id)).map((p) => ({ p })).sort(byName);
  return { on, off };
}

export default function texts(ctx, arg) {
  if (ctx.G.net.solo) return { el: blank('alone', '온라인에서만 쓸 수 있어요', '지금은 혼자 보기라서 문자를 주고받을 사원이 없어요. 서버에 연결된 사옥에서 다시 열어 주세요.') };
  if (arg?.group) return createGroupView(ctx, arg.clip);
  if (arg?.pick) return pick(ctx, arg.clip);
  if (arg?.to) return !isGroup(arg.to) && ctx.G.hidden.has(arg.to) ? veiled(ctx, arg.to) : talk(ctx, arg.to);
  return list(ctx);
}

function list(ctx) {
  const { G, go } = ctx, box = G.inbox, el = h('div', { className: 'txHome' }), pics = new Map();
  const fresh = () => go('texts', { pick: true }), makeGrp = () => go('texts', { group: true });
  let gone = false;
  const pic = (id, p) => { const k = JSON.stringify([p?.look, p?.sp]), e = pics.get(id); if (e?.k === k) return e.i; const i = face(p); pics.set(id, { k, i }); return i; };
  const gpic = (id, g) => { const k = JSON.stringify((g?.members || []).slice(0, 4).map((m) => [m.id, m.look, m.sp])), e = pics.get(id); if (e?.k === k) return e.i; const i = groupFace(g, G.me?.prof?.id); pics.set(id, { k, i }); return i; };
  const say = (id, x, grp) => {
    if (!x.m && !x.x) return grp ? '새 단톡방이에요' : '';
    const body = gist(x).replace(/\s+/g, ' ');
    if (x.st === 'bad') return `보내지 못함: ${body}`;
    if (x.me) return `나: ${body}`;
    if (grp) { const who = box.memberOf(id, x.by)?.name; return who ? `${who}: ${body}` : body; }
    return body;
  };
  function draw() {
    if (gone) return; if (!box.ready) box.load(); const l = box.list(), at = el.contains(document.activeElement) ? document.activeElement.dataset.id : null, sc = el.parentElement, sy = sc?.scrollTop || 0;
    if (!l.length) {
      return el.replaceChildren(
        box.ready
          ? blank('talk', '아직 나눈 문자가 없어요', '사원의 명함에서도 문자를 보낼 수 있고, 여러 명과 단톡방도 만들 수 있어요.',
            h('div', { className: 'txBlankActs' },
              h('button', { type: 'button', className: 'main', onclick: fresh }, icon('edit'), '새 문자'),
              h('button', { type: 'button', onclick: makeGrp }, icon('people'), '단톡방 만들기')))
          : h('p', { className: 'dvWait', role: 'status', textContent: box.live ? '문자를 불러오는 중이에요' : '연결이 끊겨 있어요. 다시 이어지면 보여요.' }),
        ...(box.ready ? [note(NOTE)] : []),
      );
    }
    el.replaceChildren(
      h('ul', { className: 'dvList' }, ...l.map(({ id, p, g, last, n }) => {
        const end = [h('time', { textContent: when(last.at) }), n > 0 && h('em', { className: 'dvCount' }, h('span', { className: 'vh', textContent: '안 읽은 문자 ' }), n > 99 ? '99+' : String(n))].filter(Boolean);
        return g
          ? groupRow(g, gpic(id, g), h('small', { textContent: say(id, last, true) }), end, () => go('texts', { to: id }))
          : row(p, pic(id, p), h('small', { textContent: say(id, last, false) }), end, () => go('texts', { to: id }));
      })),
      note(NOTE),
    );
    if (sc && sy > 0) sc.scrollTop = sy;
    if (at) [...el.querySelectorAll('[data-id]')].find((b) => b.dataset.id === at)?.focus({ preventScroll: true });
  }
  draw(); return { el, acts: [['people', '단톡방 만들기', makeGrp], ['edit', '새 문자', fresh]], on: { texts: draw }, close: () => { gone = true; } };
}

function pick(ctx, clip) {
  if (!clip) ctx.G.inbox.hand = null; // 사진을 들고 왔다가 그만둔 것이 다음 문자에 붙지 않게
  const { G, go } = ctx, { on, off } = contactsOf(G), grps = G.inbox.groups();
  if (!on.length && !off.length && !grps.length) return { title: '받을 사원', el: blank('people', '문자를 보낼 사원이 없어요', '지금 접속한 다른 사원이 없고 명함첩도 비어 있어요. 사옥에서 만난 사원과 명함을 주고받으면 여기에 나와요.') };
  const openTarget = (id) => { if (G.inbox.hand) { G.inbox.clips.set(id, G.inbox.hand); G.inbox.hand = null; } go('texts', { to: id }, { replace: true }); };
  const rows = (l) => l.map((x) => { const li = row(x.p, face(x.p), h('small', { textContent: x.f ? '접속 중' : '접속 안 함' }), x.f ? [h('span', { textContent: x.f })] : [], () => openTarget(x.p.id)); li.name = x.p.name.toLowerCase(); return li; });
  const gRows = grps.map((c) => {
    const mems = c.g.members || [];
    const allNames = mems.map((m) => m.name).join(', ');
    const shownNames = mems.length <= 4 ? allNames : `${mems.slice(0, 3).map((m) => m.name).join(', ')} 외 ${mems.length - 3}명`;
    const li = groupRow(c.g, groupFace(c.g, G.me?.prof?.id), h('small', { textContent: shownNames }), [], () => openTarget(c.id));
    li.name = `${c.g.name} ${allNames}`.toLowerCase();
    return li;
  });
  const part = (name, items) => items.length > 0 && h('section', {}, h('h3', { textContent: name }), h('ul', { className: 'dvList' }, ...items));
  const parts = [part('참여 중인 단톡방', gRows), part('지금 접속한 사원', rows(on)), part('명함첩에 있는 사원', rows(off))].filter(Boolean);
  const none = h('p', { className: 'note', role: 'status', hidden: true });
  const find = h('input', { type: 'search', placeholder: '이름으로 찾기', 'aria-label': '이름으로 찾기', autocomplete: 'off', spellcheck: false, oninput: () => { const w = find.value.trim().toLowerCase(); let n = 0; for (const s of parts) { let k = 0; for (const li of s.querySelectorAll('li')) { li.hidden = !li.name.includes(w); if (!li.hidden) k++; } s.hidden = !k; n += k; } none.hidden = n > 0; none.textContent = `"${find.value.trim()}" 이름이 목록에 없어요.`; } });
  return {
    title: '받을 사원',
    acts: [['people', '단톡방 만들기', () => go('texts', { group: true, clip })]],
    el: h('div', { className: 'txPick' }, h('label', { className: 'txFind' }, icon('person'), find), ...parts, none),
    focus: () => { if (!touch()) find.focus({ preventScroll: true }); },
  };
}

function createGroupView(ctx, clip) {
  if (!clip) ctx.G.inbox.hand = null;
  const { G, go, sfx } = ctx, { on, off } = contactsOf(G);
  if (!on.length && !off.length) {
    return { title: '단톡방 만들기', el: blank('people', '초대할 사원이 없어요', '지금 접속한 다른 사원이 없고 명함첩도 비어 있어요. 사옥에서 만난 사원과 명함을 주고받으면 단톡방에 초대할 수 있어요.') };
  }
  const maxPick = GROUPS.maxMembers - 1;
  const picked = new Map(); // id -> profile
  let busy = false;

  const titleIn = h('input', { type: 'text', maxLength: LIMITS.groupName, placeholder: '단톡방 이름 (비워두면 자동)', 'aria-label': '단톡방 이름', autocomplete: 'off', spellcheck: false });
  const chips = h('div', { className: 'txChips', hidden: true });
  const createBtn = h('button', { type: 'button', className: 'main txGrpGo', disabled: true, onclick: submit }, icon('people'), h('span', { textContent: '초대할 사원을 골라 주세요' }));
  const btns = new Map();

  function refresh() {
    const n = picked.size;
    chips.hidden = !n;
    chips.replaceChildren(...[...picked.values()].map((p) => h('button', { type: 'button', className: 'txChip', onclick: () => toggle(p) }, p.name, icon('close'))));
    createBtn.disabled = busy || n < 1;
    createBtn.lastChild.textContent = busy ? '만드는 중이에요' : n ? `단톡방 만들기 (${n + 1}/${GROUPS.maxMembers}명)` : '초대할 사원을 골라 주세요';
    for (const [uid, b] of btns) {
      const sel = picked.has(uid);
      b.setAttribute('aria-pressed', String(sel));
      b.classList.toggle('sel', sel);
    }
  }
  function toggle(p) {
    sfx('ui_click');
    if (picked.has(p.id)) picked.delete(p.id);
    else {
      if (picked.size >= maxPick) return toast(`단톡방은 나를 포함해 최대 ${GROUPS.maxMembers}명까지예요.`);
      picked.set(p.id, p);
    }
    refresh();
  }
  async function submit() {
    if (busy || !picked.size) return;
    busy = true; refresh();
    const res = await G.inbox.createGroup(titleIn.value.trim(), [...picked.keys()]);
    busy = false;
    if (res.error) { toast(res.error); sfx('error'); refresh(); return; }
    sfx('success');
    if (G.inbox.hand) { G.inbox.clips.set(res.g.id, G.inbox.hand); G.inbox.hand = null; }
    go('texts', { to: res.g.id }, { replace: true });
  }

  const rows = (l) => l.map((x) => {
    const check = h('span', { className: 'txChk' }, icon('check'));
    const b = h('button', { type: 'button', className: 'txSelRow', 'aria-pressed': 'false', onclick: () => toggle(x.p) },
      face(x.p),
      h('span', { className: 't' }, h('b', {}, x.p.name, h('i', { textContent: badge(x.p) })), h('small', { textContent: x.f ? `접속 중 · ${x.f}` : '명함첩' })),
      check);
    btns.set(x.p.id, b);
    const li = h('li', {}, b);
    li.name = x.p.name.toLowerCase();
    return li;
  });
  const part = (name, l) => l.length > 0 && h('section', {}, h('h3', { textContent: name }), h('ul', { className: 'dvList' }, ...rows(l)));
  const parts = [part('지금 접속한 사원', on), part('명함첩에 있는 사원', off)].filter(Boolean);
  const none = h('p', { className: 'note', role: 'status', hidden: true });
  const find = h('input', { type: 'search', placeholder: '초대할 사원 이름 찾기', 'aria-label': '초대할 사원 이름 찾기', autocomplete: 'off', spellcheck: false, oninput: () => { const w = find.value.trim().toLowerCase(); let n = 0; for (const s of parts) { let k = 0; for (const li of s.querySelectorAll('li')) { li.hidden = !li.name.includes(w); if (!li.hidden) k++; } s.hidden = !k; n += k; } none.hidden = n > 0; none.textContent = `"${find.value.trim()}" 이름이 목록에 없어요.`; } });

  const body = h('div', { className: 'txGrpList' },
    h('div', { className: 'txGrpTop' }, titleIn, h('label', { className: 'txFind' }, icon('person'), find), chips),
    ...parts, none);
  return {
    title: '단톡방 만들기',
    fixed: true,
    el: h('div', { className: 'txGrpCreate' }, body, h('div', { className: 'txGrpFoot' }, createBtn)),
    focus: () => { if (!touch()) titleIn.focus({ preventScroll: true }); },
  };
}

const veiled = (ctx, id) => ({ el: blank('eyeoff', '가려 둔 사원이에요', '사원 가리기를 풀면 그동안의 문자가 다시 보여요.'), on: { texts: () => { if (!ctx.G.hidden.has(id)) ctx.go('texts', { to: id }, { replace: true }); } } });

function talk(ctx, id) {
  const { G } = ctx, box = G.inbox, grp = isGroup(id);
  const name = () => (grp ? (box.get(id)?.g?.name || '단톡방') : (box.who(id)?.name || (box.get(id)?.full ? GONE : '문자')));
  const titleText = () => { const n = box.get(id)?.g?.members?.length; return grp && n ? `${name()} (${n})` : name(); };
  let newest = 0, sig = '', renderSig = '', head = null, made = 0, sentM = '', making = false, waitT = 0, forceBottom = true, unreadNew = 0, lastClientH = 0, touchY = null;
  const inner = h('div', { className: 'txInner' });
  const moreTxt = h('span', { textContent: '새 문자' });
  const log = h('div', { className: 'txLog', role: 'log', 'aria-live': 'off', 'aria-label': '나눈 문자' }, inner), voice = h('p', { className: 'vh', 'aria-live': 'polite' }), more = h('button', { type: 'button', className: 'txNew', hidden: true, onclick: () => bottom() }, icon('open'), moreTxt);
  const left = h('p', { className: 'txLeft', role: 'status', hidden: true }), text = h('textarea', { rows: 1, maxLength: MAX, placeholder: '문자 쓰기', 'aria-label': '문자 쓰기', autocomplete: 'off', value: box.drafts.get(id) || '' }), send = h('button', { type: 'submit', className: 'main', 'aria-label': '보내기' }, icon('send'));
  const file = h('input', { type: 'file', accept: 'image/*,video/mp4,video/webm', className: 'vh', tabIndex: -1, 'aria-hidden': 'true', onchange: () => { const f = file.files[0]; file.value = ''; if (f) attach(f); } });
  const plus = h('button', { type: 'button', className: 'txPlus', 'aria-label': '사진이나 동영상 붙이기', 'aria-expanded': 'false', onclick: () => { ctx.sfx('ui_click'); menu(from.hidden); } }, icon('image')), clip = h('div', { className: 'txClip', hidden: true });
  const from = h('div', { className: 'txFrom', role: 'group', 'aria-label': '사진·동영상 고르기', hidden: true }, h('button', { type: 'button', onclick: () => { ctx.sfx('ui_click'); ctx.go('album', { to: id }); } }, icon('camera'), '사내폰 사진첩에서'), h('button', { type: 'button', onclick: () => { menu(false); file.click(); } }, icon('phone'), '내 기기에서')), menu = (o) => { from.hidden = !o; plus.setAttribute('aria-expanded', String(o)); };
  const form = h('form', { className: 'dvWrite' }, plus, text, send, file), el = h('div', { className: 'txTalk' }, h('div', { className: 'txBody' }, log, more), voice, from, clip, left, form);
  const atEndNow = () => log.scrollHeight - log.scrollTop - log.clientHeight <= NEAR;
  const clearMore = () => { unreadNew = 0; more.hidden = true; moreTxt.textContent = '새 문자'; };
  const bottom = () => { clearMore(); log.scrollTop = log.scrollHeight; };
  // 사용자가 위로 올리면 즉시 자동 내림을 풀고, 아래 끝에 닿았을 때만 새 문자 배지를 숨긴다
  log.addEventListener('wheel', (e) => { if (e.deltaY < 0) forceBottom = false; }, { passive: true });
  log.addEventListener('touchstart', (e) => { touchY = e.touches[0]?.clientY ?? null; }, { passive: true });
  log.addEventListener('touchmove', (e) => { const y = e.touches[0]?.clientY; if (touchY != null && y != null && y > touchY + 4) forceBottom = false; touchY = y ?? touchY; }, { passive: true });
  log.addEventListener('scroll', () => { if (atEndNow()) clearMore(); }, { passive: true });
  log.addEventListener('keydown', (e) => { if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End|Space)$/.test(e.code)) e.stopPropagation(); }); // 글쇠로 목록을 넘길 때 걷지 않게
  // 자판이 올라와 뷰포트 높이(log) 자체가 줄어들었을 때만, 원래 맨 아래에 있었으면 맨 아래를 유지한다 (새 문자 도착 시 강제 스크롤 방지)
  const eye = globalThis.ResizeObserver && new ResizeObserver(() => {
    const h0 = log.clientHeight;
    if (lastClientH && h0 < lastClientH && log.scrollHeight - log.scrollTop - lastClientH <= NEAR) bottom();
    lastClientH = h0;
  });
  eye?.observe(log);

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
  async function attach(f) { menu(false); busy++; drawClip(); try { box.clips.set(id, await prepareMedia(f)); } catch (x) { toast(x.message); G.sfx?.('error'); } busy--; if (!ctx.on) return; drawClip(); if (atEndNow()) bottom(); if (!touch()) text.focus({ preventScroll: true }); }
  text.addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])].find((v) => v.type.startsWith('image/') || v.type.startsWith('video/')); if (f) { e.preventDefault(); attach(f); } });

  /* 사진·동영상 말풍선 */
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
    const isVid = isVideoX(x.x), e = box.pics.get(x.x[0]), sender = grp ? box.memberOf(id, x.by) : box.who(id); if (!e?.url) return;
    const kind = isVid ? '동영상' : '사진';
    const save = h('button', { type: 'button', className: 'main', onclick: async () => { save.disabled = true; try { await savePic(e.blob, isVid); } catch (y) { toast(y.message); } save.disabled = false; } }, icon('save'), `${kind} 저장`);
    const body = isVid ? h('video', { src: e.url, controls: true, playsInline: true, autoplay: true }) : h('img', { src: e.url, alt: x.m || '사진' });
    open(x.me ? `보낸 ${kind}` : `${sender?.name || name()} 사원의 ${kind}`, [h('div', { className: 'desk txBig' }, body), x.m && h('p', { className: 'txSay', textContent: x.m }), !isVid && touch() && h('p', { className: 'note', textContent: '사진을 길게 눌러도 저장할 수 있어요.' }), h('div', { className: 'row foot' }, save, !x.me && sender && h('button', { type: 'button', onclick: () => report(sender, G, { pic: x.x[0] }) }, icon('flag'), `${kind} 신고`))], { wide: true, close: () => { if (isVid) { try { body.pause(); body.removeAttribute('src'); body.load(); } catch {} } } });
  }

  /* 사원 명함 / 단톡방 관리 */
  const showCard = (p) => { if (p) personCard(G.people.get(p.id) || { prof: full(p), gone: true, avatar: new Avatar(full(p), { lazy: true }) }, G); };
  const card = () => showCard(box.who(id));
  const erase = () => open(grp ? '단톡방 나가기' : '대화 지우기', [
    h('p', { textContent: grp ? `"${name()}" 단톡방에서 나갈까요? 다시 초대받기 전에는 들어올 수 없어요.` : `${name()} 사원과 나눈 문자를 내 사내폰에서 지울까요? 되돌릴 수 없고, 상대의 사내폰에는 그대로 남아요.` }),
    h('div', { className: 'row foot' },
      h('button', { type: 'button', className: 'main', textContent: '그만두기', onclick: close }),
      h('button', { type: 'button', onclick: () => { close(); if (!box.drop(id)) return toast('연결이 끊겨 있어요.'); text.value = ''; if (ctx.on) ctx.back(); } }, icon(grp ? 'exit' : 'trash'), grp ? '나가기' : '지우기')),
  ]);

  function openInvite(g) {
    const curIds = new Set((g.members || []).map((m) => m.id));
    const room = GROUPS.maxMembers - curIds.size;
    if (room <= 0) return toast(`단톡방은 최대 ${GROUPS.maxMembers}명까지예요.`);
    const { on, off } = contactsOf(G, curIds);
    const listAll = [...on, ...off];
    if (!listAll.length) return toast('새로 초대할 수 있는 사원이 없어요.');
    const chosen = new Set();
    const goBtn = h('button', { type: 'button', className: 'main', disabled: true, textContent: '초대할 사원을 골라 주세요', onclick: () => { if (!chosen.size) return; box.inviteGroup(id, [...chosen]); close(); toast(`${chosen.size}명을 초대했어요.`); } });
    const rows = listAll.map((x) => {
      const b = h('button', { type: 'button', className: 'txSelRow', 'aria-pressed': 'false', onclick: () => {
        if (chosen.has(x.p.id)) chosen.delete(x.p.id);
        else { if (chosen.size >= room) return toast(`최대 ${room}명까지 더 초대할 수 있어요.`); chosen.add(x.p.id); }
        b.classList.toggle('sel', chosen.has(x.p.id));
        b.setAttribute('aria-pressed', String(chosen.has(x.p.id)));
        goBtn.disabled = !chosen.size;
        goBtn.textContent = chosen.size ? `${chosen.size}명 초대하기` : '초대할 사원을 골라 주세요';
      } }, face(x.p), h('span', { className: 't' }, h('b', {}, x.p.name, h('i', { textContent: badge(x.p) })), h('small', { textContent: x.f ? `접속 중 · ${x.f}` : '명함첩' })), h('span', { className: 'txChk' }, icon('check')));
      return h('li', {}, b);
    });
    open('사원 초대하기', [h('ul', { className: 'dvList txMemList' }, ...rows), h('div', { className: 'row foot' }, goBtn, h('button', { type: 'button', textContent: '닫기', onclick: close }))]);
  }

  function manageGroup() {
    const g = box.get(id)?.g;
    if (!g) return;
    const nameIn = h('input', { type: 'text', value: g.name, maxLength: LIMITS.groupName, placeholder: '단톡방 이름', 'aria-label': '단톡방 이름', autocomplete: 'off' });
    const renForm = h('form', { className: 'txRenForm', onsubmit: (e) => {
      e.preventDefault();
      const v = nameIn.value.trim();
      if (!v) return toast('이름을 적어 주세요.');
      box.renameGroup(id, v);
      toast('단톡방 이름을 바꿨어요.');
      close();
    } }, nameIn, h('button', { type: 'submit', textContent: '이름 변경' }));
    const memList = h('ul', { className: 'dvList txMemList' }, ...(g.members || []).map((p) => {
      const online = G.people.get(p.id), isMe = p.id === G.me?.prof?.id;
      return row(p, face(p), h('small', { textContent: isMe ? '나' : online ? `접속 중 · ${online.f}` : '접속 안 함' }), [], () => { if (!isMe) { close(); showCard(p); } });
    }));
    const canMore = (g.members?.length || 0) < GROUPS.maxMembers;
    open(`${g.name} (${g.members?.length || 0}/${GROUPS.maxMembers}명)`, [
      renForm,
      h('h3', { className: 'txSubH', textContent: '참여 중인 사원' }),
      memList,
      h('div', { className: 'row foot' },
        canMore && h('button', { type: 'button', className: 'main', onclick: () => { close(); openInvite(g); } }, icon('plus'), '사원 초대'),
        h('button', { type: 'button', onclick: () => { close(); erase(); } }, icon('exit'), '단톡방 나가기')),
    ]);
  }

  const acts = (n) => (grp ? [['people', '단톡방 관리', manageGroup]] : [box.who(id) && ['pass', '명함 보기', card], n > 0 && ['trash', '대화 지우기', erase]]);
  function top(p, c) {
    if (grp) {
      const g = c.g, mems = g?.members || [], k = JSON.stringify([g?.name, mems.map((m) => [m.id, m.name, m.look, m.sp]), c.full]);
      if (head?.k === k) return head.el;
      const preview = mems.length <= 6 ? mems.map((m) => m.name).join(', ') : `${mems.slice(0, 5).map((m) => m.name).join(', ')} 외 ${mems.length - 5}명`;
      head = { k, el: h('div', { className: 'txWho' }, groupFace(g, G.me?.prof?.id), h('b', { textContent: name() }), h('small', { textContent: `${mems.length}명 참여 중 · ${preview}` })) };
      return head.el;
    }
    const e = G.people.get(id), k = JSON.stringify([p?.name, p?.look, p?.sp, p?.dept, p?.gen, e?.f, c.full]); if (head?.k === k) return head.el; const known = p || c.full;
    head = { k, el: h('div', { className: 'txWho' }, known && face(p), known && h('b', { textContent: name() }), p && h('small', { textContent: badge(p) }), p && h('small', { textContent: e ? `지금 ${e.f}에 있어요` : '지금은 접속하지 않았어요' })) }; return head.el;
  }

  function draw() {
    if (!grp && G.hidden.has(id)) return ctx.go('texts', { to: id }, { replace: true });
    const c = box.get(id) || { l: [], r: 0, rmap: {}, full: true, why: '' };
    const l = grp ? c.l.filter((x) => x.me || !x.by || !G.hidden.has(x.by)) : c.l;
    const who = grp ? null : box.who(id);
    const nextRenderSig = JSON.stringify([
      c.full, c.why, box.live, c.r, grp ? c.rmap : 0, G.hidden.size,
      grp ? [c.g?.name, (c.g?.members || []).map((m) => [m.id, m.name, m.look, m.sp])] : [who?.name, who?.look, who?.sp, G.people.get(id)?.f],
      l.map((x) => { const p = x.x?.[0] ? box.pics.get(x.x[0]) : null; return [x.at, x.me, x.by, x.st, x.why, x.m, x.x?.[0] || '', p?.url ? 1 : p?.why || (p?.lost ? 2 : 0)]; }),
    ]);
    if (nextRenderSig === renderSig) return;
    renderSig = nextRenderSig;

    const kids = [top(who, c)], sent = l.findLast((x) => x.me && !x.st);
    let g = null, day = '';
    if (!l.length) kids.push(h('p', { className: 'txNote', role: 'status', textContent: c.why || (c.full ? (grp ? '단톡방이 열렸어요. 첫 인사를 건네 보세요!' : NOTE) : box.live ? '문자를 불러오는 중이에요' : '연결이 끊겨 있어요. 다시 이어지면 보여요.') }));
    else if (l.length >= (grp ? GROUPS.kept : SHOWN)) kids.push(h('p', { className: 'txNote', textContent: '최근에 나눈 문자만 보여요.' }));

    const done = () => {
      if (!g) return;
      const x = g.x;
      let readMark = null;
      if (!x.st) {
        if (grp) {
          const leftN = box.unreadBy(id, x.at, x.by);
          if (leftN > 0) readMark = h('b', { textContent: String(leftN) });
          else if (x === sent) readMark = h('b', { textContent: '모두 읽음' });
        } else if (x === sent && c.r >= x.at) {
          readMark = h('b', { textContent: '읽음' });
        }
      }
      g.el.append(x.st === 'bad'
        ? h('button', { type: 'button', className: 'txAgain', onclick: () => { forceBottom = true; box.again(id, x); } }, icon('warn'), h('span', { textContent: `${x.why} 눌러서 다시 보내기` }))
        : h('p', { className: 'txAt' }, readMark, x.st ? '보내는 중' : h('time', { textContent: kst(x.at).hm })));
      g = null;
    };

    for (const x of l) {
      const k = kst(x.at).date; if (k !== day) { done(); day = k; kids.push(h('p', { className: 'txDay' }, h('span', { textContent: `${dayOf(x.at)} ${'일월화수목금토'[kst(x.at).day]}요일` }))); }
      const diffWho = grp ? (g && (g.x.me !== x.me || g.x.by !== x.by)) : (g && g.x.me !== x.me);
      if (g && (diffWho || x.at - g.x.at > GAP || g.x.st === 'bad' || x.st === 'bad')) done();
      if (!g) {
        const boxEl = h('div', { className: `txG ${x.me ? 'mine' : 'theirs'}` });
        if (grp && !x.me) {
          const sp = box.memberOf(id, x.by);
          boxEl.append(h('button', { type: 'button', className: 'txSender', onclick: () => showCard(sp) },
            h('span', { className: 'txMiniFace' }, sp ? picOf({ id: sp.id, prof: full(sp) }) : icon('person')),
            h('span', { textContent: sp?.name || GONE })));
        }
        kids.push((g = { el: boxEl }).el);
      }
      g.x = x;
      const senderName = x.me ? '나' : (grp ? (box.memberOf(id, x.by)?.name || GONE) : name());
      const mk = `${x.at}|${x.by || ''}|${x.q || 0}`;
      if (x.x) { const s = shot(x); s.dataset.k = mk + '|x'; g.el.append(s); }
      if (x.m || !x.x) g.el.append(h('p', { className: `txB ${x.st || ''}`.trim(), 'data-k': mk }, h('span', { className: 'vh', textContent: `${senderName}: ` }), x.m));
    } done();

    const prevY = log.scrollTop, prevH = log.scrollHeight, mounted = log.clientHeight > 0;
    const inc = l.findLast((x) => !x.me), came = !!inc && inc.at > newest && made > 0;
    const freshCount = came ? l.filter((x) => !x.me && x.at > newest).length : 0;
    if (inc) newest = Math.max(newest, inc.at);
    const firstFull = c.full && made === 0;
    if (c.full) made++;

    // 현재 보고 있는 맨 위 말풍선을 기억해 두면 위·아래로 문자가 늘어나도 읽던 위치가 1px도 흔들리지 않는다
    let anchorKey = '', anchorRel = 0;
    const logTop = mounted ? log.getBoundingClientRect().top : 0;
    if (mounted && !forceBottom && !firstFull) {
      for (const n of inner.querySelectorAll('[data-k]')) {
        const r = n.getBoundingClientRect();
        if (r.bottom > logTop + 2) { anchorKey = n.dataset.k; anchorRel = r.top - logTop; break; }
      }
    }

    if (mounted && prevH > 0) inner.style.minHeight = `${prevH}px`;
    inner.replaceChildren(...kids);
    if (forceBottom || firstFull || !mounted) {
      if (mounted && c.full) forceBottom = false;
      bottom();
    } else {
      log.scrollTop = prevY;
      if (anchorKey) {
        const logTop2 = log.getBoundingClientRect().top;
        for (const n of inner.querySelectorAll('[data-k]')) {
          if (n.dataset.k === anchorKey) {
            const dy = (n.getBoundingClientRect().top - logTop2) - anchorRel;
            if (Math.abs(dy) > 0.5) log.scrollTop = Math.max(0, prevY + dy);
            break;
          }
        }
      }
      if (came) {
        if (atEndNow()) clearMore();
        else {
          unreadNew += freshCount || 1;
          moreTxt.textContent = unreadNew > 1 ? `새 문자 ${unreadNew}개` : '새 문자';
          more.hidden = false;
        }
      }
    }
    inner.style.minHeight = '';
    if (came) voice.textContent = `${grp ? (box.memberOf(id, inc.by)?.name || '') : name()}: ${gist(inc)}`;
    const s = `${titleText()}|${grp ? (c.g?.members?.length || 0) : !!box.who(id)}|${l.length > 0}`; if (s !== sig) { sig = s; ctx.title(titleText()); ctx.acts(acts(l.length)); }
  }

  /* 쓰기 줄 */
  const fit = () => { text.style.height = 'auto'; text.style.height = `${Math.min(132, text.scrollHeight + 2)}px`; const n = text.value.length; left.hidden = n <= WARN; left.textContent = `${Math.max(0, MAX - n)}자 남음`; };
  function sendNow() { clearTimeout(waitT); waitT = 0; const m = text.value.trim(); sentM = making ? m : ''; text.value = ''; const c = box.clips.get(id); if (m || c) { forceBottom = true; menu(false); box.clips.delete(id); box.send(id, m, c); drawClip(); bottom(); } fit(); }
  text.addEventListener('compositionstart', () => { making = true; sentM = ''; });
  // 한글 조합이 끝나며 보낸 글자가 칸에 다시 들어오면 지운다. 조합 중에 누른 Enter 는 조합이 끝나고 한 번만 보낸다
  text.addEventListener('compositionend', () => { making = false; if (sentM && text.value && sentM.endsWith(text.value.trim())) { text.value = ''; fit(); } sentM = ''; if (waitT) { clearTimeout(waitT); waitT = setTimeout(sendNow); } });
  text.addEventListener('input', () => { if (!making && /^\n+$/.test(text.value)) text.value = ''; fit(); });
  const submit = () => { if (waitT || busy) return; if (making) waitT = setTimeout(sendNow, 80); else sendNow(); };
  text.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.code !== 'Enter' && e.code !== 'NumpadEnter') return; if (e.shiftKey || touch()) return; if (!e.isComposing) e.preventDefault(); if (!e.repeat) submit(); });
  text.addEventListener('focus', () => G.release?.()); send.addEventListener('pointerdown', (e) => e.preventDefault()); send.addEventListener('mousedown', (e) => e.preventDefault()); // 눌러도 자판이 내려가지 않게
  form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });

  const off = box.watch(id); draw(); drawClip();
  return { back() { if (from.hidden) return false; menu(false); return true; }, el, fixed: true, title: titleText(), acts: acts(box.get(id)?.l.length), on: { texts: draw }, focus() { fit(); lastClientH = log.clientHeight; bottom(); forceBottom = false; if (!touch()) text.focus({ preventScroll: true }); }, close() { clearTimeout(waitT); eye?.disconnect(); look?.disconnect(); off(); const m = text.value; m.trim() ? box.drafts.set(id, m) : box.drafts.delete(id); } };
}
