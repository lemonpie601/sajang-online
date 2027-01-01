// 글쇠로 고르기: 마우스를 꺼내지 않고 메뉴와 창, 화면의 단추를 고른다.
// 할 일 고르기와 같다. 화살표나 휠로 옮기고 E, Enter, 클릭으로 누른다. M 은 메뉴를 여닫고, Tab 은 화면에 떠 있는 단추들을 고른다.
// 마우스를 움직이면 예전처럼 마우스로 쓰고, 글쇠를 누르면 다시 글쇠로 돌아온다. 글을 쓰는 칸 안에서는 아무것도 하지 않는다.
// host: { root #hud, menu { on, set(열기) }, closeAll(), locked() 마우스를 붙잡았나, ready() 들어와 있나, click() 소리, chat { open, scroll(방향) }, talk { on, roll(방향) } 간부와 이야기하는 중의 대답 }
import { h, isOpen, close } from './ui.js';
const CAN = 'button,a[href],input:not([type=hidden]),select,textarea,summary,[tabindex="0"]', WRITE = /^(text|search|url|tel|email|password|number|date|time)$/;
const writes = (e) => !!e && (e.tagName === 'TEXTAREA' || (e.tagName === 'INPUT' && WRITE.test(e.type)) || e.isContentEditable);
const $ = (s) => document.querySelector(s), shown = (e) => !!e && !e.hidden && e.getClientRects().length > 0;
// 눈에 보이는 몸. 네모 칸을 숨기고 이름만 그린 것은 이름표가 몸이다
const bodyOf = (e) => { if (e.tagName !== 'INPUT' || WRITE.test(e.type)) return e; const r = e.getBoundingClientRect(); return (/^(checkbox|radio|file)$/.test(e.type) || r.width < 8 || r.height < 8) && e.closest('label') || e; };
// 지금 네모 a 에서 그 방향에 있는 것 가운데 가장 가까운 것. 같은 줄이나 같은 칸에 걸친 것을 먼저 친다
export function nextOf(a, list, dx, dy) {
  let best = null, bs = 1e9; for (const o of list) { const b = o.r, gapX = Math.max(0, b.left - a.right, a.left - b.right), gapY = Math.max(0, b.top - a.bottom, a.top - b.bottom), cx = (b.left + b.right - a.left - a.right) / 2, cy = (b.top + b.bottom - a.top - a.bottom) / 2;
    const go = dx ? cx * dx : cy * dy, off = dx ? gapY : gapX, along = dx ? gapX : gapY; if (go < 4 || (dx ? gapY > 0 && gapX === 0 : gapX > 0 && gapY === 0)) continue; if (dx && off > 0) continue; /* 옆으로는 같은 줄에서만 */ const s = along + off * 2.5 + (off ? 30 : 0) + Math.abs(dx ? cy : cx) * 0.08 + go * 0.05; if (s < bs) { bs = s; best = o; } } return best;
}

export function createKeypick(host) {
  const { root } = host; let on = false, cur = null, body = null, last = 'mouse', far = 0, at = 0, wrote = null, hudOn = false, roll = 0, rollAt = 0, moved = false, where = null, spot = null;
  const hint = h('p', { className: 'kHint', 'aria-hidden': 'true' }, h('kbd', { textContent: '↑' }), h('kbd', { textContent: '↓' }), h('span', { textContent: '고르기' }), h('kbd', { textContent: 'E' }), h('span', { textContent: '누르기' }), h('kbd', { textContent: 'M' }), h('span', { textContent: '닫기' }));
  const now = () => performance.now(), busy = () => document.body.classList.contains('entering') || document.body.classList.contains('looking') || root.hidden || root.classList.contains('finding') || root.classList.contains('drawing') || document.body.classList.contains('drawing') || !!$('#dlgBody .rd');
  // 지금 고를 수 있는 판. 위에 뜬 것부터
  function layer() {
    if (isOpen()) return { el: $('#dlg'), modal: true }; for (const s of ['#hMenu', '#emotes', '#ranges']) if (shown($(s))) return { el: $(s), modal: true };
    for (const s of ['#phone', '#plMenu']) if (shown($(s))) return { el: $(s) }; const p = [...root.querySelectorAll('.plPane:not(#plMenu)')].filter(shown).pop(); if (p) return { el: p }; return hudOn ? { el: root, hud: true } : null;
  }
  function items(L) {
    const out = []; for (const e of L.el.querySelectorAll(CAN)) { if (e.disabled || e.closest('[hidden],[inert]') || e.closest('[aria-hidden=true]')) continue; if (L.hud && e.closest('#hActs,#hTalk,#hStick,.hThumbs,#msg,#look,#vf,#hMenu,#emotes,#phone')) continue; if (L.hud && writes(e)) continue; const b = bodyOf(e), r = b.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || getComputedStyle(b).visibility === 'hidden') continue; if (!out.some((o) => o.b === b)) out.push({ e, b, r }); } return out;
  }
  const scroller = (e, top) => { for (let p = e; p && top.contains(p); p = p.parentElement) if (p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY)) return p; return null; };
  const scrollerIn = (L) => scroller(body, L.el) || [...L.el.querySelectorAll('*'), L.el].filter((e) => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > 60).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
  function mark(o, quiet) {
    if (body && body !== o?.b) { body.classList.remove('kpick'); if (document.activeElement === cur) cur.blur?.(); } cur = o?.e || null; body = o?.b || null; if (!o) return; spot = o.r; body.classList.add('kpick'); if (!writes(cur)) cur.focus({ preventScroll: true }); body.scrollIntoView({ block: 'nearest' }); if (!quiet) host.click(0.5);
  }
  function first(L) { // 처음 고를 것: 지금 켜진 것이나 으뜸 단추, 없으면 닫기를 뺀 첫째
    const l = items(L).filter((o) => !/Close$|back/i.test(o.e.id)), v = (o) => o.b.closest('.foot'); return l.find((o) => o.e.matches('[aria-current=true],[aria-current=page]')) || l.find((o) => !v(o) && !o.e.matches('[aria-label^="닫"],[aria-label="뒤로"],[aria-label$="넣기"]')) || l.find((o) => o.e.matches('.main')) || l[0];
  }
  function start(quiet = true) { const L = layer(); if (!L) return stop(); if (where !== L.el) { where = L.el; mark(null); } on = true; far = 0; root.classList.add('bykey'); $('#dlg').classList.add('bykey'); const home = isOpen() ? $('#dlg>header h2') : L.el.id === 'hMenu' ? $('#hMenu>header') : null; if (home && hint.previousSibling !== home) home.after(hint); else if (!home) hint.remove(); if (!cur || !body.isConnected || !shown(body)) { const l = items(L); mark(spot && where === L.el && cur ? near(l) : first(L), quiet); } }
  const near = (l) => l.reduce((a, o) => { const d = Math.hypot(o.r.left - spot.left, o.r.top - spot.top); return !a || d < a.d ? { d, o } : a; }, null)?.o;
  function stop() { if (!on && !hudOn) return; on = hudOn = false; mark(null); where = null; hint.remove(); root.classList.remove('bykey'); $('#dlg').classList.remove('bykey'); }
  // 누를 것이 닫기뿐인 읽을거리는 내려 읽는다
  function read(L, d) { if (!d || L.hud || (on && cur && body?.isConnected && cur.id !== 'dlgClose') || first(L)) return false; const s = scrollerIn(L); if (s) s.scrollBy({ top: d * s.clientHeight * 0.35 }); on = true; where = L.el; return true; }
  function move(dx, dy) {
    moved = true; const L = layer(); if (!L) return stop(); if (read(L, dy)) return; if (!on || !cur || !body?.isConnected || !shown(body)) return start(false); const l = items(L), a = body.getBoundingClientRect(); if (dx && cur.type === 'range') { dx > 0 ? cur.stepUp() : cur.stepDown(); cur.dispatchEvent(new Event('input', { bubbles: true })); cur.dispatchEvent(new Event('change', { bubbles: true })); return; } if (dx && cur.tagName === 'SELECT') { const n = Math.max(0, Math.min(cur.options.length - 1, cur.selectedIndex + dx)); if (n !== cur.selectedIndex) { cur.selectedIndex = n; cur.dispatchEvent(new Event('change', { bubbles: true })); } return; }
    const o = nextOf(a, l.filter((q) => q.e !== cur), dx, dy), s = dy && scrollerIn(L); if (s) { const v = s.getBoundingClientRect(), far = o && s.contains(o.b) ? (dy > 0 ? o.r.bottom - v.bottom : v.top - o.r.top) : 1e9, left = dy > 0 ? s.scrollHeight - s.clientHeight - s.scrollTop : s.scrollTop; if (left > 2 && far > v.height * 0.5) return void s.scrollBy({ top: dy * Math.min(left, v.height * 0.4) }); } if (o) mark(o); // 사이에 읽을 것이 길게 있으면 건너뛰지 않고 내려 보인다
  }
  // 차례대로. 휠과 Tab 이 쓴다
  function turn(d) { moved = true; const L = layer(); if (!L || read(L, d)) return; if (!on || !cur || !body?.isConnected) return start(false); const l = items(L), i = l.findIndex((o) => o.e === cur), s = !L.hud && scrollerIn(L), o = l[L.hud ? (i + d + l.length) % l.length : Math.max(0, Math.min(l.length - 1, i + d))]; if (s && o && (o.e === cur || Math.abs(o.r.top - body.getBoundingClientRect().top) > s.clientHeight * 0.9)) { const left = d > 0 ? s.scrollHeight - s.clientHeight - s.scrollTop : s.scrollTop; if (left > 2) return void s.scrollBy({ top: d * Math.min(left, s.clientHeight * 0.4) }); } if (o && o.e !== cur) mark(o); }
  function press() {
    const e = cur, L = layer(); if (!e || !body.isConnected) return; if (writes(e)) { wrote = e; e.focus(); return; } if (e.type === 'range' || e.tagName === 'SELECT') return; spot = body.getBoundingClientRect(); const was = L.el; e.click(); if (L.hud) { stop(); e.blur(); } follow(was);
  }
  // 누른 다음 새로 뜬 판이나 바뀐 내용으로 옮겨 간다. 그림을 그리느라 늦게 채워지는 창도 있다
  function follow() { moved = false; for (const t of [0, 90, 320, 900]) setTimeout(() => { if (last !== 'key' || busy() || writes(document.activeElement)) return; const L = layer(); if (L && !L.hud) { if (!on || where !== L.el || !body?.isConnected || !shown(body)) start(); else if (t && cur.id === 'dlgClose' && !moved) mark(first(L), true); } else if (on && !hudOn) stop(); }, t); }

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return; const c = e.code, w = writes(document.activeElement), eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (w) { if (c === 'Escape' && wrote === document.activeElement) { eat(); wrote.blur(); wrote = null; start(); } return; } if (!host.ready() || busy()) return; last = 'key'; far = 0; const L = layer();
    if (c === 'KeyM' && !e.repeat) { eat(); if (isOpen()) close(); else { stop(); host.click(); const o = !host.menu.on; if (!o) host.menu.set(false); else { host.closeAll(); host.menu.set(true); } } return follow(); }
    if (c === 'Tab') { if (L && !L.hud && !on) { eat(); return start(false); } if (!L || L.hud || !L.modal) { eat(); if (!L) { hudOn = true; return start(false); } return turn(e.shiftKey ? -1 : 1); } eat(); return turn(e.shiftKey ? -1 : 1); }
    if (L) {
      const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], ...(isOpen() ? { KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] } : {}) }[c]; if (d) { eat(); return move(...d); }
      if (on && cur && (c === 'KeyE' || c === 'Enter' || c === 'NumpadEnter')) { eat(); if (!e.repeat) press(); return; }
      if (L.hud && c === 'Escape') { eat(); return stop(); } if (on && !L.modal && /^(Key[WASD]|Space)$/.test(c)) stop(); // 폰을 들고 걷기 시작하면 E 는 다시 눈앞의 일을 한다
    } else if (host.talk.on && /^Arrow(Up|Down)$/.test(c)) { eat(); return host.talk.roll(c === 'ArrowUp' ? -1 : 1); } // 간부의 말에 할 대답
    else if (host.chat.open && /^Page(Up|Down)$/.test(c)) { eat(); return host.chat.scroll(c === 'PageUp' ? -1 : 1); } if (!e.repeat && !(L && !L.modal)) follow();
  }, true);
  // 글쇠로 고르는 동안의 휠과 클릭. 커서가 움직이지 않았으면 화면 가운데 숨은 커서가 아니라 고른 것을 누른다
  const byKey = () => on && !busy() && !!layer();
  addEventListener('wheel', (e) => { if (!byKey()) return; e.preventDefault(); e.stopImmediatePropagation(); const t = now(), d = e.deltaY * (e.deltaMode ? 33 : 1); if (t - rollAt > 350 || Math.sign(d) !== Math.sign(roll)) roll = 0; roll += d; if (Math.abs(roll) < 50 || t - rollAt < 60) return; const s = Math.sign(roll); roll = 0; rollAt = t; turn(s); }, { capture: true, passive: false });
  let eaten = 0; for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) addEventListener(t, (e) => { if (!e.isTrusted) return; if (e.pointerType === 'touch') { last = 'mouse'; return stop(); } if (t === 'pointerdown') { eaten = byKey() && e.button === 0 ? 1 : 0; if (!eaten) last = host.locked() ? 'key' : 'mouse'; } if (!eaten) { if (t === 'click') follow(); return; } e.preventDefault(); e.stopImmediatePropagation(); if (t === 'click') { eaten = 0; press(); } }, true);
  addEventListener('mousemove', (e) => { if (!on || host.locked()) { at = now(); return; } if (now() - at < 250) return; far += Math.abs(e.movementX) + Math.abs(e.movementY); if (far > 14) { last = 'mouse'; stop(); } }, { capture: true, passive: true });
  return { get on() { return on; }, get current() { return cur; }, stop, start };
}
