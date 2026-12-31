// 사내 컴퓨터: 책상의 모니터나 1층 게시판 앞에서 여는 큰 화면. 왼쪽 메뉴로 앱을 고르고, 앱은 폰과 같은 것을 넓게 쓴다(phone/apps.js).
// 어디에 있는지는 pcspots.js. 창은 ui.js 의 것 하나를 같이 쓰므로 Esc, 초점, 걷기 멈춤이 다른 창과 같다. 다른 사원에게는 아무것도 보내지 않는다.
// 바깥에서: G.pc.open(앱, arg)  close()  tell(이름, 자료)  count(앱, 수) 메뉴의 숫자  on, app 지금 상태
import { badge, close, h, open as openWindow, use } from './ui.js';
import { icon } from './icons.js';
import { kst } from './time.js';
import { APPS } from './phone/apps.js';
import { createShell } from './phone/shell.js';

const MENU = ['board', 'cctv', 'log', 'notice']; // 메뉴에 놓이는 차례. APPS 에 없는 것은 빼고 보여 준다

export function createPc(G) {
  let on = false, clock = 0; const items = new Map(), time = h('time'), who = h('span'), menu = h('nav', { className: 'pcMenu', 'aria-label': '컴퓨터 메뉴' });
  const shell = createShell(G, { wide: true, exit: () => close(), change: mark });
  const screen = h('div', { className: 'pcScreen dark' }, h('header', { className: 'pcBar' }, h('p', {}, icon('star'), h('b', { textContent: '사내 컴퓨터' }), who), time, h('button', { type: 'button', textContent: '끄기', onclick: () => close() })), menu, shell.el);
  function mark(id = shell.app) { for (const [k, b] of items) b.setAttribute('aria-current', k === id ? 'page' : 'false'); }
  function count(id, n) { const e = items.get(id)?.querySelector('em'); if (!e) return; e.hidden = !n; e.textContent = n > 99 ? '99+' : String(n); }
  // 메뉴로 옮기면 앞 화면을 쌓지 않는다. 뒤로는 앱 안에서만 쓴다
  function pick(id, arg) { shell.clear(); shell.go(id, arg); mark(id); }
  function off() { on = false; clearInterval(clock); shell.clear(); }
  function open(id, arg) {
    const p = G.me?.prof; if (!p) return; use(G); G.release?.(); const app = APPS[id] ? id : 'board'; items.clear();
    menu.replaceChildren(...MENU.filter((k) => APPS[k]).map((k) => { const b = h('button', { type: 'button', onclick: () => { G.sfx?.('ui_click'); pick(k); } }, icon(APPS[k].icon), h('span', { textContent: APPS[k].name }), h('em', { hidden: true })); items.set(k, b); return b; }));
    who.textContent = `${p.rank === 'trainee' ? '예비사원' : badge(p)} ${p.name}`; const tick = () => { time.textContent = kst().hm; }; tick();
    openWindow('사내 컴퓨터', screen, { kind: 'pc', sound: null, close: off }); on = true; clock = setInterval(tick, 1000); G.sfx?.('switch'); count('board', G.posts.count); pick(app, arg); items.get(app)?.focus({ preventScroll: true });
  }
  return { open, close: () => { if (on) close(); }, shell, get on() { return on; }, get app() { return on ? shell.app : null; }, tell: (name, data) => (on ? shell.tell(name, data) : undefined), count };
}
