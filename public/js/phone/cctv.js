// CCTV: 층과 카메라를 골라 지금 그 자리를 본다. 그리는 일은 js/cctv.js 가 하고, 화면을 떠나면 바로 멈춘다. arg { cam: 카메라 이름 }
import { h } from '../ui.js';
import { icon } from '../icons.js';
import { kst } from '../time.js';
import { camsOf } from '../cctv.js';
const FLOOR = { RF: '옥상', '3F': '3층', '2F': '2층', '1F': '1층' };
let recent = null; // 마지막에 보던 카메라

export default function cctv({ G, wide, sfx }, arg) {
  const all = camsOf(G.me.prof.rank), floors = Object.keys(FLOOR).filter((f) => all.some((c) => c.f === f)), pick = (id) => all.find((c) => c.id === id);
  let cam = pick(arg?.cam) || pick(recent) || all.find((c) => c.f === G.floor) || all[0], live = null, clock = 0, shut = false;
  const pic = h('canvas', { width: 480, height: 270, role: 'img' }), name = h('b'), at = h('time'), who = h('span'), note = h('p', { className: 'cvNote', role: 'status' });
  const screen = h('figure', { className: 'cvPic' }, pic, h('figcaption', {}, h('p', {}, name, at), h('p', {}, who)), note);
  const tabs = h('div', { className: 'cvFloors', role: 'group', 'aria-label': '층' }), list = h('div', { className: 'cvCams', role: 'group', 'aria-label': '카메라' });
  const btn = (c) => h('button', { type: 'button', 'aria-pressed': String(c === cam), 'data-cam': c.id, onclick: () => { if (c === cam) return; sfx('ui_click'); show(c); } }, c.name);

  function lists() {
    if (wide) return list.replaceChildren(...floors.map((f) => h('section', {}, h('h3', {}, h('i', { textContent: f }), FLOOR[f]), ...all.filter((c) => c.f === f).map(btn))));
    tabs.replaceChildren(...floors.map((f) => h('button', { type: 'button', 'aria-pressed': String(f === cam.f), onclick: () => { if (f === cam.f) return; sfx('ui_click'); show(all.find((c) => c.f === f)); } }, FLOOR[f]))); list.replaceChildren(...all.filter((c) => c.f === cam.f).map(btn));
  }
  const wait = h('small'), rest = () => { const s = G.play?.seeking || 0, m = Math.floor(s / 60); wait.textContent = `숨바꼭질이 끝나면 열려요. 길어도 ${m ? `${m}분 ` : ''}${s % 60 ? `${s % 60}초 ` : ''}뒤예요.`; };
  function told(s) {
    shut = s === 'shut'; if (shut) rest(); tick(); screen.dataset.s = s; note.replaceChildren(...(s === 'live' ? [] : s === 'off' ? [icon('warn'), '이 브라우저는 3D를 못 켜서 CCTV도 볼 수 없어요.'] : shut ? [icon('cctv'), '술래는 지금 CCTV를 볼 수 없어요.', wait] : [icon('cctv'), '신호를 잡는 중이에요'])); note.hidden = s === 'live';
  }
  function tick() {
    const k = kst(), n = G.cctv.count(cam.f); at.textContent = `${k.hm}:${String(k.s).padStart(2, '0')}`; if (shut) rest(); who.textContent = shut ? '' : !G.net.solo && !G.net.live ? '연결이 끊겨 사원은 안 보일 수 있어요' : n ? `지금 ${FLOOR[cam.f]}에 사원 ${n}명` : `지금 ${FLOOR[cam.f]}에는 사원이 없어요`;
  }
  function show(c) {
    cam = c; recent = c.id; name.replaceChildren(h('i', { textContent: c.f }), c.name); pic.setAttribute('aria-label', `${FLOOR[c.f]} ${c.name} CCTV 화면`); const f = document.activeElement?.dataset?.cam; lists(); if (f) list.querySelector(`[data-cam="${c.id}"]`)?.focus(); live = G.cctv.open(pic, c.id, told); tick();
  }
  const el = h('div', { className: wide ? 'cv wide' : 'cv' }, ...(wide ? [list, screen] : [screen, tabs, list])); show(cam); clock = setInterval(tick, 1000); if (wide) requestAnimationFrame(() => list.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }));
  return { el, fixed: wide, close() { clearInterval(clock); live?.close(); } };
}
