// 사내폰: 오른쪽 아래에 떠오르는 개인 휴대폰. 켜 둔 채 걸을 수 있고, 세로 폰에서는 화면을 다 쓴다
import { close as closeWindow, h, isOpen } from '../ui.js';
import { icon } from '../icons.js';
import { kst } from '../time.js';
import { badge } from '../ui.js';
import { APPS, PHONE } from './apps.js';
import { createShell } from './shell.js';
import { createInbox } from './inbox.js';
import { inApp } from '../inapp.js';
const $ = (s) => document.querySelector(s);
// 트위터 앱은 자판이 뜨면 제 위쪽 줄을 숨기면서도 안전 영역(--st)은 그 줄까지 친 값으로 둔다. 기기의 화면 높이로 본래 값을 알아내,
// 그 줄이 들어 있으면 비는 자리에 폰의 맨 윗줄(42px)을 올린다. 그 줄이 안 숨는 앱이라도 가려지는 것은 시계 줄뿐이다
const NOTCH = { 568: [20], 667: [20], 736: [20], 812: [44, 50], 896: [44, 48], 844: [47], 926: [47], 852: [59], 932: [59], 874: [62], 956: [62], 912: [68] };
export function spare(st, tall) { const own = NOTCH[tall]; return own && st >= 42 && (st < own[0] - 4 || st > own[own.length - 1] + 4) ? 42 : 0; }

export function createPhone(G) {
  const btn = $('#hPhoneBtn'), box = $('#phone'), counts = new Map(); let on = false, clock = 0;
  const time = h('time'), where = h('span'), sig = h('i'), bar = h('div', { className: 'phBar' }, time, h('p', {}, where, sig), h('button', { type: 'button', className: 'phOff', 'aria-label': '사내폰 넣기', onclick: () => close() }, icon('close')));
  const shell = createShell(G, { home: homeScreen, exit: () => close(), change: (id) => { box.classList.toggle('atHome', id === null); } });
  const foot = h('button', { type: 'button', className: 'phHome', 'aria-label': '첫 화면으로', onclick: () => { G.sfx?.('ui_click'); if (shell.app === null) close(); else shell.home(); } });
  box.append(h('div', { className: 'phScreen' }, bar, shell.el, foot));

  if (inApp) box.addEventListener('focusin', () => { const p = h('i', { style: 'position:absolute;visibility:hidden;padding-top:var(--st)' }); box.append(p); box.style.setProperty('--spare', `${spare(parseFloat(getComputedStyle(p).paddingTop) || 0, screen.height)}px`); p.remove(); });

  /* 첫 화면: 큰 시계, 내 이름, 앱 */
  let big = null, day = null;
  function homeScreen() {
    big = h('b'); day = h('span'); const p = G.me?.prof;
    const el = h('div', { className: 'phFront' }, h('div', { className: 'phTime' }, big, day), h('ul', { className: 'phApps' }, ...PHONE.map((id) => { const a = APPS[id], n = counts.get(id) || 0; return h('li', {}, h('button', { type: 'button', 'data-app': id, 'aria-label': n ? `${a.name}, 새 소식 ${n}개` : a.name, onclick: () => { G.sfx?.('ui_click'); shell.go(id); } }, h('i', { className: 'tile' }, icon(a.icon), h('em', { hidden: !n, textContent: n > 99 ? '99+' : String(n) })), h('span', { textContent: a.name }))); })), p && h('p', { className: 'phMine' }, icon('star'), h('span', { textContent: `${p.rank === 'trainee' ? '예비사원' : badge(p)} ${p.name}` })));
    tick(); return el;
  }
  function tick() {
    const k = kst(), [y, m, d] = String(k.date).split(/\D+/).map(Number); time.textContent = k.hm; if (big) { big.textContent = k.hm; day.textContent = `${m}월 ${d}일 ${'일월화수목금토'[new Date(y, m - 1, d).getDay()]}요일`; }
    const live = !G.net.solo && G.net.live; where.textContent = G.net.solo ? '혼자 보기' : live ? G.floor : '연결 끊김'; if (sig.dataset.s !== String(live)) { sig.dataset.s = String(live); sig.replaceChildren(icon(live ? 'online' : 'alone')); }
  }

  /* 새 소식: 앱마다 센 수를 앱 그림과 위쪽 폰 단추에 붙인다 */
  const dot = h('em', { hidden: true, 'aria-hidden': 'true' }); btn.append(dot);
  function count(id, n) { counts.set(id, n); const all = [...counts.values()].reduce((a, b) => a + b, 0); dot.hidden = !all; dot.textContent = all > 99 ? '99+' : String(all); btn.setAttribute('aria-label', all ? `사내폰, 새 소식 ${all}개` : '사내폰'); const e = box.querySelector(`[data-app="${id}"] em`); if (e) { e.hidden = !n; e.textContent = n > 99 ? '99+' : String(n); } }

  /* 위에서 내려오는 알림 한 장. 누르면 그 화면이 열린다 */
  const ping = h('button', { type: 'button', id: 'phPing', className: 'dark', hidden: true }); box.after(ping); let pt = 0;
  function ring({ app, arg, title, text, pic, sound = 'chat_pop' }) {
    clearTimeout(pt); ping.hidden = true; ping.replaceChildren(pic || h('i', { className: 'tile' }, icon(APPS[app]?.icon || 'phone')), h('span', {}, h('b', { textContent: title }), h('small', { textContent: text }))); ping.onclick = () => answer(app, arg); place(); void ping.offsetWidth; ping.hidden = false; pt = setTimeout(() => { ping.hidden = true; }, 6500); if (sound) G.sfx?.(sound);
  }

  // 창(dialog)이 열려 있으면 바깥은 눌리지 않으므로 알림을 창 안으로 옮긴다
  const dlg = $('#dlg'), place = () => { if (isOpen()) { if (ping.parentNode !== dlg) dlg.append(ping); } else if (ping.previousElementSibling !== box) box.after(ping); };
  new MutationObserver(place).observe(dlg, { attributes: true, attributeFilter: ['open'] });
  // 알림을 누르면 앞을 가린 것을 치우고 그 화면을 연다. 컴퓨터나 카메라를 보던 중이면 뒤로 눌러 돌아간다
  function answer(app, arg) {
    ping.hidden = true; if (G.pc?.on && G.pc.has(app)) return G.pc.open(app, arg); let ret = null; const pc = G.pc?.on && [G.pc.app, G.pc.shell.arg], front = G.finder?.on && G.finder.self;
    if (pc) ret = () => G.pc.open(...pc); else if (G.finder?.on) { ret = () => G.finder.open(front); G.finder.off(); }
    if (isOpen()) closeWindow(); open(app, arg, ret && (() => { close(); ret(); }));
  }

  function set(o) {
    if (o === on) return; on = o; box.hidden = !o; btn.setAttribute('aria-expanded', String(o)); $('#hud').classList.toggle('phoning', o); clearInterval(clock);
    if (o) { G.release?.(); tick(); clock = setInterval(tick, 1000); G.sfx?.('ui_open'); G.phProp?.set('p'); } else { if (box.contains(document.activeElement)) document.activeElement.blur(); shell.stop(); G.sfx?.('ui_close'); if (!G.finder?.on) G.phProp?.set(null); }
  }
  function open(id, arg, ret) { if (!G.me?.prof) return; const was = on; set(true); if (id !== undefined && APPS[id]) { if (shell.empty) shell.go(null); if (was && shell.app === id && JSON.stringify(shell.arg) === JSON.stringify(arg)) return; ping.hidden = true; shell.go(id, arg, { ret }); } else if (!was) shell.resume(); }
  const close = () => set(false), toggle = () => (on ? close() : open());
  btn.addEventListener('click', (e) => { e.currentTarget.blur(); toggle(); });
  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  // Esc 는 쓰던 글칸, 앱, 폰 차례로 놓는다. P 로 꺼내고 넣는다
  addEventListener('keydown', (e) => {
    if (e.isComposing || isOpen() || $('#hud').hidden || document.body.classList.contains('entering')) return;
    if (e.key === 'Escape' && on && !(typing() && !box.contains(document.activeElement))) { e.stopPropagation(); e.preventDefault(); if (typing()) document.activeElement.blur(); else if (shell.depth > 1) shell.back(); else close(); return; }
    if (e.code === 'KeyP' && !e.repeat && !typing() && !e.ctrlKey && !e.metaKey && !e.altKey) toggle();
  }, true);
  // 폰 안에서 쓰는 글이 게임 글쇠로 새지 않게
  for (const t of ['keydown', 'keyup', 'keypress']) box.addEventListener(t, (e) => { if (typing() && e.key !== 'Escape') e.stopPropagation(); });
  G.inbox = createInbox(G);
  btn.setAttribute('aria-label', '사내폰'); btn.dataset.tip = '사내폰 (P)';
  // 앱 파일은 처음 열 때 받는데, 노는 사이에 새 버전이 올라오면 먼저 받은 파일과 짝이 안 맞아 열리지 않는다. 들어온 뒤에 미리 받아 둔다
  setTimeout(() => { for (const a of Object.values(APPS)) a.load().catch(() => {}); }, 3000);
  return { open, close, toggle, ring, count, shell, get on() { return on; }, get app() { return on ? shell.app : null; }, tell: (n, d) => (on ? shell.tell(n, d) : undefined), reset() { close(); shell.clear(); G.inbox.reset(); counts.clear(); count(PHONE[0], 0); clearTimeout(pt); ping.hidden = true; } };
}
