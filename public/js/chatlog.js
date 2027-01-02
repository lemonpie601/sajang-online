// 대화 기록 창: 들어온 뒤에 오간 말을 처음부터 끝까지 내려 볼 수 있다. 기록은 화면에만 있고 서버에도 기기에도 남기지 않는다.
// 방(rooms)마다 줄을 따로 쌓는다. 지금은 '사옥 대화' 하나뿐이라 탭이 없고, room(id, 이름)으로 둘째 방을 만들면 탭이 생긴다
import { h, figure } from './ui.js';
import { icon } from './icons.js';
import { kst } from './time.js';
import { paperUrl } from './cardtap.js';
import { Avatar } from './avatar.js';
import { RANGES } from './shared.js';
import { isRange, rangeTag } from './range.js';
export const CAP = 500, HOME = 'house';
const GAP = 3 * 60_000, NEAR = 24; // 같은 사람의 말을 한 묶음으로 보는 사이, 맨 아래로 치는 거리
const FW = 80, FH = 96, faces = new Map(); // 얼굴 그림은 모습마다 한 번만 그려 같이 쓴다. 늦게 오는 그림은 다 받은 뒤에 채운다
function draw(f) { const c = h('canvas', { width: FW, height: FH }), g = c.getContext('2d'), w = f.naturalWidth || f.width, t = f.naturalHeight || f.height, k = Math.min(FW * 0.94 / w, FH * 2.3 / t); g.imageSmoothingQuality = 'high'; g.drawImage(f, (FW - w * k) / 2, FH * 0.06, w * k, t * k); return c.toDataURL?.('image/png') || ''; }
function face(img, key, paint) {
  let e = faces.get(key); if (!e) { e = { url: '', wait: new Set() }; faces.set(key, e); if (faces.size > 300) faces.delete(faces.keys().next().value); paint((url) => { e.url = url; for (const i of e.wait) if (url) i.src = url; e.wait.clear(); }); } if (e.url) img.src = e.url; else e.wait.add(img);
}
const ofPerson = (p) => (done) => { const a = new Avatar(p, { k: 0.5, lazy: true }); let n = 0; const go = () => { const v = a.get('idle'); if (a.custom && a.images.size && !v.own && n++ < 80) return setTimeout(go, 150); try { done(draw(figure(a))); } catch { done(''); } a.dispose(); }; go(); };
const ofNpc = (img) => (done) => { let n = 0; const go = () => { if (!(img.naturalWidth || img.width) || img.complete === false) return n++ < 80 ? setTimeout(go, 150) : done(''); try { done(draw(img)); } catch { done(''); } }; go(); };
export function picOf(who) { // 증명사진은 자르지 않고 그대로, 없으면 캐릭터의 윗모습
  const i = h('img', { alt: '', width: 40, height: 48, draggable: false }), p = who.prof, url = p && paperUrl(p, 'photo'), head = () => { i.className = ''; if (p) face(i, `${p.id}|${JSON.stringify(p.look)}|${JSON.stringify(p.sp)}`, ofPerson(p)); else if (who.img) face(i, who.id, ofNpc(who.img)); };
  if (url) { i.className = 'photo'; i.onerror = () => { i.onerror = null; head(); }; i.src = url; } else head(); return i;
}

// host: { root, G, before, btn, tapOn, press(who, 글쇠로), change(열림), onUnread(수) }
export function createChatlog({ root, G, before, btn, tapOn, press, change, onUnread }) {
  const rooms = new Map(); let open = false, cur = null, back = false;
  const title = h('h2', { id: 'hcTitle' }), shut = h('button', { type: 'button', id: 'hcClose', 'aria-label': '대화 기록 닫기' }, icon('close')), head = h('header', {}, title, shut), tabs = h('nav', { id: 'hcTabs', role: 'tablist', 'aria-label': '대화방', hidden: true }), body = h('div', { id: 'hcBody' }), sift = h('div', { id: 'hcSift', role: 'group', 'aria-label': '골라 보기' }), more = h('button', { type: 'button', id: 'hcNew', className: 'main', hidden: true }, icon('open'), h('span'));
  const pane = h('section', { id: 'hChat', 'aria-labelledby': 'hcTitle', hidden: true }, head, sift, tabs, body); body.append(more); before.before(pane); const badge = h('em', { hidden: true, 'aria-hidden': 'true' }); btn.append(badge);

  function room(id, name) {
    let r = rooms.get(id); if (r) return r; const el = h('div', { className: 'hcList', role: 'log', 'aria-live': 'polite', 'aria-label': name, tabindex: '0', hidden: true }, h('p', { className: 'hcTop', textContent: id === HOME ? '들어온 뒤에 나눈 대화가 여기 남아요. 새로고침하면 사라져요.' : '' }));
    r = { id, name, el, lines: [], end: true, unread: 0, last: null }; rooms.set(id, r); body.append(el);
    el.addEventListener('wheel', (e) => { if (e.deltaY < 0) r.end = false; }, { passive: true });
    el.addEventListener('scroll', () => { r.end = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR; if (r.end && r.unread) { r.unread = 0; marks(); } }, { passive: true });
    if (globalThis.ResizeObserver) new ResizeObserver(() => { if (r.end && open) bottom(r); }).observe(el); // 자판이 올라와 창이 줄어도 맨 아래 줄이 보이게
    r.tab = h('button', { type: 'button', role: 'tab', textContent: name, onclick: () => show(id) }); tabs.append(r.tab); tabs.hidden = rooms.size < 2; if (!cur) show(id); return r;
  }
  function show(id) { const r = rooms.get(id); if (!r) return; cur = r; title.textContent = r.name; for (const q of rooms.values()) { q.el.hidden = q !== r; q.tab.setAttribute('aria-selected', String(q === r)); } if (open) seen(r); }
  const bottom = (r) => { r.el.scrollTop = r.el.scrollHeight; }, seen = (r) => { r.end = true; r.unread = 0; bottom(r); marks(); };
  function marks() {
    const n = [...rooms.values()].reduce((a, r) => a + r.unread, 0), t = cur?.unread || 0; badge.hidden = !n; badge.textContent = n > 99 ? '99+' : n; btn.setAttribute('aria-label', n ? `대화 기록 열기, 새 대화 ${n}개` : '대화 기록 열기');
    onUnread?.(n);
    more.hidden = !(open && t); more.lastChild.textContent = `새 대화 ${t}개`; for (const r of rooms.values()) r.tab.classList.toggle('new', r !== cur && r.unread > 0);
  }

  /* 범위마다 켜고 끈다. 끈 범위의 말은 떠 있는 줄에도 나오지 않고 새 대화로도 세지 않는다. 고른 것은 기기에 남는다 */
  const off = new Set((G.settings?.chatOff || []).filter(isRange)), hears = (r) => !off.has(r);
  const chips = Object.entries(RANGES).map(([k, n]) => h('button', { type: 'button', 'data-r': k }, icon(k), n, icon('check')));
  function sifted() { for (const b of chips) { const on = hears(b.dataset.r); b.setAttribute('aria-pressed', String(on)); b.title = on ? `${RANGES[b.dataset.r]} 말 숨기기` : `${RANGES[b.dataset.r]} 말 보기`; } }
  function mute(r, o) { if (o === off.has(r) || (o && off.size > 1)) return; o ? off.add(r) : off.delete(r); sifted(); G.setSetting?.('chatOff', [...off]); refresh(); } // 하나는 늘 켜 둔다
  sift.append(...chips); sifted(); tapOn(sift, 'button', (b) => { b.blur(); mute(b.dataset.r, hears(b.dataset.r)); });

  /* 줄 쌓기 */
  const gone = (l) => (!!l.id && G.hidden.has(l.id)) || !!l.r && off.has(l.r), veil = (l) => { l.p.hidden = gone(l); }, veilGroup = (g) => { g.hidden = ![...g.body.children].some((p) => !p.hidden); };
  function group(r, o, at, hm) {
    const { who, kind } = o, time = h('time', { textContent: hm }), g = h('div', { className: `hcG ${kind}` }); g.body = h('div', { className: 'hcLines' }); Object.assign(g, { key: who?.id, kind, at, hm, r: o.range }); r.last = g;
    if (kind === 'sys') { g.append(g.body, time); return g; }
    if (o.quiet) g.setAttribute('aria-live', 'off'); // 간부와의 대화는 대화 창이 이미 읽어 준다
    const name = who.name + (who.me ? ' (나)' : ''), pic = picOf(who); g.who = who;
    g.append(who.prof ? h('button', { type: 'button', className: 'hcPic', 'aria-label': who.me ? '내 출입증 보기' : `${who.name} 명함 보기` }, pic) : h('span', { className: 'hcPic' }, pic),
      h('p', { className: 'hcWho' }, who.prof ? h('button', { type: 'button', tabindex: '-1', textContent: name }) : h('b', { textContent: name }), kind === 'npc' && h('span', { className: 'npcMark', textContent: 'NPC' }), o.range && rangeTag(o.range), time), g.body); return g;
  }
  // kind: say 사원의 말, npc 간부의 말, sys 출퇴근과 방송. who: {id, name, prof?, img?, me?}. sys 의 who 는 가린 사원을 거를 때만 쓴다
  // range: 말한 범위. 간부와 나눈 말에는 없다
  function add(o, id = HOME) {
    if (o.jump && off.has(o.range)) mute(o.range, false); // 끈 범위로 내가 말하면 다시 켠다
    const r = rooms.get(id) || room(id, id), at = Date.now(), hm = kst(at).hm, w = o.who, g0 = r.last, same = g0 && g0.kind === o.kind && (o.kind === 'sys' ? g0.hm === hm : g0.key === w.id && g0.r === o.range && at - g0.at < GAP), g = same ? g0 : group(r, o, at, hm); g.at = at;
    const stkUrl = o.kind === 'say' && G.custom?.urlOf(o.text);
    const bodyNode = stkUrl ? h('img', { className: 'chatStk', src: stkUrl, alt: '이모티콘', draggable: false }) : o.text;
    const l = { id: w?.prof && !w.me ? w.id : null, r: o.range, g, p: h('p', {}, o.name && h('b', { textContent: o.name }), bodyNode) }; veil(l); g.body.append(l.p); if (!same) r.el.append(g); if (o.kind === 'sys' || !same) veilGroup(g); r.lines.push(l);
    if (r.lines.length > CAP) { const was = r.el.scrollHeight; while (r.lines.length > CAP) { const x = r.lines.shift(); x.p.remove(); if (!x.g.body.children.length) x.g.remove(); else veilGroup(x.g); } if (!r.end) r.el.scrollTop -= was - r.el.scrollHeight; } // 오래된 줄이 빠진 만큼 올려 읽던 자리를 지킨다
    if (l.p.hidden) return; const here = open && r === cur; if (here && (r.end || o.jump)) return seen(r); if (o.kind === 'npc' ? here : o.kind === 'say' && !w.me) { r.unread++; marks(); }
  }
  // 사원을 가리거나 다시 보이게 했을 때
  function refresh() { for (const r of rooms.values()) { r.el.setAttribute('aria-busy', 'true'); for (const l of r.lines) veil(l); for (const g of new Set(r.lines.map((l) => l.g))) veilGroup(g); if (r.end && open) bottom(r); requestAnimationFrame(() => r.el.removeAttribute('aria-busy')); } }
  function clear() { for (const r of rooms.values()) { for (const l of r.lines) l.g.remove(); r.lines = []; r.last = null; r.unread = 0; r.end = true; } marks(); }

  /* 여닫기. save 를 끄면 기기에 적지 않는다. key 는 글쇠로 여닫은 것이라 초점을 옮겨 준다 */
  function set(o, { save = true, key = false } = {}) {
    if (o === open) return; const inside = pane.contains(document.activeElement); open = o; back = false; pane.hidden = !o; root.classList.toggle('chatting', o); btn.setAttribute('aria-expanded', String(o)); root.style.removeProperty('--dx'); root.style.removeProperty('--dy');
    if (o) { btn.blur(); seen(cur); if (key) cur.el.focus({ preventScroll: true }); } else { marks(); if (inside) key ? btn.focus() : document.activeElement.blur(); } if (save) G.setSetting?.('chat', o); change?.(o);
  }
  // 좁은 화면에서 간부와 이야기하는 동안에는 대답 단추를 가리지 않게 비켜 있다가 돌아온다
  function yieldTo(o, slim) { if (o && open && slim) { set(false, { save: false }); back = true; } else if (!o && back) set(true, { save: false }); }

  tapOn(btn, 'button', (b, real) => { b.blur(); set(true, { key: !real }); }); tapOn(shut, 'button', (b, real) => set(false, { key: !real })); tapOn(more, 'button', (b, real) => { seen(cur); if (!real) cur.el.focus(); });
  body.addEventListener('click', (e) => { const b = e.target.closest?.('button'), g = b?.closest('.hcG'); if (!g?.who) return; if (e.detail) b.blur(); press(g.who); });
  // 글을 쓰다가 기록을 끌어 보거나 스크롤 막대를 잡아도 쓰던 글을 놓지 않는다. 마우스로 누른 목록에는 초점을 남기지 않는다(방향키는 걷기다)
  pane.addEventListener('mousedown', (e) => { if (/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) e.preventDefault(); }); pane.addEventListener('pointerup', () => { if (document.activeElement === cur?.el) cur.el.blur(); });
  body.addEventListener('keydown', (e) => { if (e.target === cur?.el && /^(Arrow(Up|Down)|Page(Up|Down)|Home|End|Space)$/.test(e.code)) e.stopPropagation(); });
  // 머리를 잡고 밀어 닫기: 아래에서 올라온 창은 아래로, 옆에서 나온 창은 오른쪽으로
  let grab = null; const axis = () => getComputedStyle(pane).getPropertyValue('--swipe').trim(), slide = (v) => { if (grab) root.style.setProperty(grab.a === 'y' ? '--dy' : '--dx', `${Math.round(v)}px`); };
  head.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' || grab || shut.contains(e.target)) return; const a = axis(); if (!a) return; grab = { id: e.pointerId, a, x: e.clientX, y: e.clientY, t: performance.now(), d: 0 }; try { head.setPointerCapture?.(e.pointerId); } catch {} });
  head.addEventListener('pointermove', (e) => { if (e.pointerId !== grab?.id) return; grab.d = Math.max(0, grab.a === 'y' ? e.clientY - grab.y : e.clientX - grab.x); slide(grab.d); });
  const let0 = (e) => { if (e.pointerId !== grab?.id) return; const { d, t } = grab, fast = d > 30 && d / (performance.now() - t) > 0.5; slide(0); grab = null; if (e.type === 'pointerup' && (d > 80 || fast)) set(false); }; head.addEventListener('pointerup', let0); head.addEventListener('pointercancel', let0);
  room(HOME, '사옥 대화'); marks();
  return { add, hears, room, show, set, refresh, clear, yieldTo, pane, toggle: (o) => set(!open, o), get open() { return open; }, get rooms() { return rooms; } };
}
