// 기기 화면의 틀: 머리(뒤로, 제목, 단추)와 앱 화면을 쌓고 되돌린다. 폰과 컴퓨터가 같이 쓴다
import { h } from '../ui.js';
import { icon } from '../icons.js';
import { again } from '../gate.js';
import { APPS } from './apps.js';

// home() 이 있으면 첫 화면이 있는 기기다. exit(): 기기를 닫는다. change(앱 이름 또는 null)
export function createShell(G, { wide = false, home = null, exit, change } = {}) {
  const stack = []; let cur = null, turn = 0;
  const back = h('button', { type: 'button', className: 'dvBack', 'aria-label': '뒤로', onclick: () => { G.sfx?.('ui_click'); goBack(); } }, icon('back')), title = h('h2'), acts = h('div', { className: 'dvActs' }), head = h('header', { className: 'dvHead' }, back, title, acts), view = h('div', { className: 'dvView' }), el = h('div', { className: 'dvShell' }, head, view);
  const setActs = (l) => acts.replaceChildren(...(l || []).filter(Boolean).map(([ic, name, run]) => h('button', { type: 'button', 'aria-label': name, title: name, onclick: run }, icon(ic))));
  function leave() { for (const m of view.querySelectorAll('video,audio')) { try { m.pause(); m.removeAttribute('src'); m.load(); } catch {} } if (!cur) return; const c = cur; cur = null; try { c.close?.(); } catch (e) { console.error(e); } }
  function put(s, e, y = 0) {
    cur = s; const first = e.id === null; title.textContent = s.title ?? APPS[e.id]?.name ?? ''; setActs(s.acts); head.hidden = first; back.hidden = wide && stack.length < 2;
    view.classList.toggle('fixed', !!s.fixed); el.dataset.app = e.id || 'home'; view.replaceChildren(s.el); view.scrollTop = y; change?.(e.id);
  }
  async function show(e, y) {
    const my = ++turn; leave(); if (e.id === null) return put({ el: home() }, e);
    const ctx = { G, wide, mq, go, back: goBack, home: toHome, exit, sfx: (n) => G.sfx?.(n), title: (t) => { if (my === turn) title.textContent = t; }, acts: (l) => { if (my === turn) setActs(l); }, end: () => { if (my === turn) view.scrollTop = view.scrollHeight; }, get on() { return my === turn; } };
    let mod; const wait = setTimeout(() => { if (my === turn) put({ el: h('p', { className: 'dvWait', role: 'status', textContent: '여는 중이에요' }) }, e); }, 160);
    try { mod = await APPS[e.id].load(); const s = await mod.default(ctx, e.arg); clearTimeout(wait); if (my !== turn) return s.close?.(); put(s, e, y); s.focus?.(); }
    catch (x) { clearTimeout(wait); console.error(x); if (my === turn) put({ el: h('div', { className: 'blank' }, icon('warn'), h('strong', { textContent: '열지 못했어요' }), h('p', { textContent: '새 버전이 올라왔거나 연결이 잠깐 끊겼어요. 게임을 새로 열면 돼요.' }), h('button', { type: 'button', className: 'main', textContent: '게임 새로 열기', onclick: () => again() }), h('button', { type: 'button', textContent: '다시 해 보기', onclick: () => show(e) })) }, e); }
  }
  function go(id, arg, { replace = false, ret = null } = {}) { if (id !== null && !APPS[id]) return; if (replace) stack.pop(); const e = { id, arg, y: 0, ret }; if (cur && stack.length) stack[stack.length - 1].y = view.scrollTop; stack.push(e); if (stack.length > 20) stack.splice(1, 1); return show(e); }
  function goBack() { if (cur?.back?.()) return true; const to = stack[stack.length - 1]?.ret; if (to) { stack.pop(); to(); return true; } if (stack.length < 2) { exit?.(); return false; } stack.pop(); const e = stack[stack.length - 1]; show(e, e.y); return true; }
  function toHome() { stack.length = 0; if (home) go(null); else exit?.(); }
  // matchMedia 처럼 쓰되 화면이 아니라 이 틀의 너비를 잰다. 컴퓨터의 창은 저마다 너비가 다르다
  function mq(min) { let was = el.clientWidth >= min, f = null; const ro = new ResizeObserver(() => { const w = el.clientWidth; if (w && (w >= min) !== was) { was = !was; f?.(); } }); return { get matches() { return was; }, addEventListener(_, g) { f = g; ro.observe(el); }, removeEventListener() { f = null; ro.disconnect(); } }; }
  return {
    el, view, go, back: goBack, home: toHome, get app() { return stack[stack.length - 1]?.id ?? null; }, get arg() { return stack[stack.length - 1]?.arg; }, get depth() { return stack.length; }, get empty() { return !stack.length; },
    // 바깥에서 자료가 바뀌었을 때 지금 화면에 알린다. 앱 화면의 on[이름] 이 받는다
    tell(name, data) { return cur?.on?.[name]?.(data); },
    stop() { turn++; if (cur && stack.length) stack[stack.length - 1].y = view.scrollTop; leave(); view.replaceChildren(); }, resume() { const e = stack[stack.length - 1]; if (e) show(e, e.y); else toHome(); }, clear() { this.stop(); stack.length = 0; },
  };
}
