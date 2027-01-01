// 펼친 책 한 권. 종이는 세로로 가는 띠 여러 개를 이어 휘게 하고, 띠마다 같은 쪽을 비켜 보여 준다(CSS 3D 라 글씨가 늘 또렷하고 3D 화면과 상관없다).
// 넓은 화면은 두 쪽을 마주 보게, 폰은 한 쪽씩 넘긴다. 끌어서 넘기기, 누르기, 휠, 글쇠를 모두 받는다.
import { h } from '../ui.js';
import { icon } from '../icons.js';
import { kst } from '../time.js';
import { LIMITS } from '../shared.js';
import { BOOKS } from './catalog.js';
import { READS } from './titles.js';
import { coverCanvas, readyCover } from './cover.js';
import { paginate, parse } from './pages.js';

const KEY = 'sajang-read', load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }, keep = (f) => { const s = load(); f(s); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 저장 못 해도 읽는 데는 지장 없다 */ } };
export const markOf = (id) => load().at?.[id] || 0, readOf = (id) => !!load().done?.[id];
const texts = new Map(), frames = () => new Promise((ok) => { setTimeout(ok, 150); requestAnimationFrame(() => requestAnimationFrame(ok)); }), wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const textOf = (id) => { if (!texts.has(id)) { const p = fetch(new URL(`../../read/${id}.txt`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).then((s) => { if (/^\s*</.test(s)) throw new Error('html'); return s; }); p.catch(() => texts.delete(id)); texts.set(id, p); } return texts.get(id); };
const FACE = { mag: 'Pretendard Variable', book: 'Gowun Batang', file: 'Pretendard Variable', note: 'Nanum Pen Script' };
const fontsFor = (text) => { const c = [...new Set(text)].join(''); return Promise.race([Promise.allSettled([`400 16px "Gowun Batang"`, `400 16px "Nanum Pen Script"`, `900 16px "Noto Serif KR"`, `480 16px "Pretendard Variable"`, `800 16px "Pretendard Variable"`].map((f) => document.fonts?.load(f, c))), wait(1800)]); };

// host: {sfx(이름, 크기), turned(), take(id) 가져가면 true, lite()}
export function createReader(host) {
  let id = null, b = null, faces = [], at = 0, last = 0, single = false, pw = 0, ph = 0, blocks = [], turning = null, want = null, token = 0, from = 'shelf', done = null, leaving = false, ready = false;
  const L = h('div', { className: 'rdHalf l' }), R = h('div', { className: 'rdHalf r' }), boardL = h('div', { className: 'rdBoard l' }), boardR = h('div', { className: 'rdBoard r' }), edgeL = h('div', { className: 'rdEdge l' }), edgeR = h('div', { className: 'rdEdge r' }), cast = h('div', { className: 'rdCast' });
  const book = h('div', { className: 'rdBook' }, boardL, boardR, edgeL, edgeR, L, R, cast), stage = h('div', { className: 'rdStage' }, book), ruler = h('input', { type: 'range', min: 0, step: 1, className: 'rdRuler', 'aria-label': '쪽 옮기기' }), where = h('span', { className: 'rdWhere' });
  const title = h('p', { className: 'rdName' }), take = h('button', { type: 'button', className: 'rdTake', 'aria-label': '주머니에 넣기', onclick: carry }), put = h('button', { type: 'button', className: 'rdPut', onclick: () => leave() }), prev = h('button', { type: 'button', className: 'rdGo', 'aria-label': '앞쪽', onclick: () => turn(-1) }, icon('back')), next = h('button', { type: 'button', className: 'rdGo n', 'aria-label': '다음 쪽', onclick: () => turn(1) }, icon('go'));
  const live = h('p', { className: 'vh', role: 'status' }), root = h('div', { className: 'rd dark', tabindex: -1 }, h('header', { className: 'rdTop' }, title, put), stage, h('footer', { className: 'rdFoot' }, h('div', { className: 'rdNav' }, prev, ruler, next), where, take), live);
  const lastAt = () => (single ? faces.length - 1 : faces.length / 2), pageAt = (t) => (single ? t : 2 * t); // t 자리에서 오른쪽(폰은 하나)에 보이는 면

  /* ── 적을 수 있는 줄 ── 방문록(r_visit)은 서버에 남고, 나머지 책의 빈 줄은 이 기기에만 남는다 */
  let visits = null, guestEl = null, guestTbody = null, guestMsg = null, guestInp = null, guestBtn = null;
  const fmtVisitDate = (at) => { const k = kst(at); const [, m, d] = k.date.split('-').map(Number); return `${m}.${d}`; };
  function paintVisits() {
    if (!guestTbody) return;
    if (!visits) {
      guestTbody.replaceChildren(h('tr', {}, h('td', { colSpan: 4, className: 'bGuestEmpty', textContent: '방문록을 불러오는 중이에요…' })));
      return;
    }
    const visible = visits.filter((v) => !host.visit?.hidden?.(v.by));
    if (!visible.length) {
      guestTbody.replaceChildren(h('tr', {}, h('td', { colSpan: 4, className: 'bGuestEmpty', textContent: '아직 적은 분이 없어요. 첫 줄을 남겨 보세요.' })));
      return;
    }
    const meId = host.visit?.meId?.() || '';
    guestTbody.replaceChildren(...visible.map((v) => {
      const mine = v.by && v.by === meId;
      const mark = v.rank === 'staff' ? '사원' : '확인';
      const del = mine && h('button', { type: 'button', className: 'bGuestDel', title: '지우기', 'aria-label': '내 방문록 지우기', onclick: () => { host.visit?.remove(v.id); host.sfx('paper', 0.45); } }, '×');
      return h('tr', { className: mine ? 'mine' : '' },
        h('td', { textContent: fmtVisitDate(v.at) }),
        h('td', { textContent: v.name }),
        h('td', { textContent: v.m }),
        h('td', { className: 'bGuestOk' }, mark, del));
    }));
  }
  function guestWidget() {
    if (guestEl) return guestEl;
    guestInp = h('input', { type: 'text', maxLength: LIMITS.visit || 40, placeholder: '방문 목적 (예: 그냥, 커피 마시러)', 'aria-label': '방문 목적 적기', autocomplete: 'off', spellcheck: false });
    guestBtn = h('button', { type: 'submit', className: 'bGuestBtn', textContent: '적기' });
    guestMsg = h('p', { className: 'bGuestMsg', role: 'status', hidden: true });
    guestTbody = h('tbody');
    const form = h('form', { className: 'bGuestForm', onsubmit: (e) => {
      e.preventDefault();
      const m = guestInp.value.trim();
      if (!m) { guestMsg.hidden = false; guestMsg.textContent = '방문 목적을 적어 주세요.'; return guestInp.focus(); }
      guestMsg.hidden = true;
      if (host.visit?.write(m)) { guestInp.value = ''; host.sfx('pen', 0.7); }
      else { guestMsg.hidden = false; guestMsg.textContent = '연결이 끊겨 있어요.'; }
    } }, guestInp, guestBtn);
    guestInp.addEventListener('input', () => { guestMsg.hidden = true; });
    const table = h('table', { className: 'bTb c4' }, h('thead', {}, h('tr', {}, h('th', { textContent: '날짜' }), h('th', { textContent: '이름' }), h('th', { textContent: '목적' }), h('th', { textContent: '확인' }))), guestTbody);
    guestEl = h('div', { className: 'bGuest' }, form, guestMsg, h('div', { className: 'bGuestList' }, table));
    paintVisits();
    return guestEl;
  }
  function setVisits(list) { visits = Array.isArray(list) ? list : []; paintVisits(); }
  function addVisit(n) {
    if (!n) return;
    visits = [n, ...(visits || []).filter((v) => v.id !== n.id)].slice(0, 100);
    paintVisits();
  }
  function dropVisit(vid) {
    if (!visits) return;
    visits = visits.filter((v) => v.id !== vid);
    paintVisits();
  }
  function visitError(msg) {
    if (!guestMsg) return;
    guestMsg.hidden = false;
    guestMsg.textContent = msg || '방문록을 적지 못했어요.';
    host.sfx('error', 0.6);
  }

  const jot = (n, rows) => {
    if (id === 'r_visit' && host.visit) return guestWidget();
    const e = h('textarea', { className: 'bLines', rows, maxLength: 160, spellcheck: false, placeholder: '여기에 적기 (이 기기에만 남아요)', 'aria-label': '빈 줄에 적기' }); e.value = load().j?.[id]?.[n] || ''; e.style.setProperty('--n', rows); e.addEventListener('input', () => keep((s) => { ((s.j ||= {})[id] ||= {})[n] = e.value; })); return e;
  };

  /* ── 쪽 만들기 ── */
  const face = (cls, ...kids) => h('div', { className: `pg ${cls}` }, ...kids);
  const cover = (cls, back) => { const e = face(`cv ${cls}`), c = back ? null : coverCanvas(id, pw * Math.min(2, devicePixelRatio || 1), ph * Math.min(2, devicePixelRatio || 1)); if (c) e.append(c); else e.style.background = b.bg; if (back) { e.append(h('span', { className: 'cvBack', textContent: '★' })); e.style.color = b.ink; } return e; };
  function size() {
    const w = stage.clientWidth, H = stage.clientHeight; single = w < 720 || w < H * 1.02; if (single) { pw = Math.min(w - 20, 470); ph = clamp(H - 18, pw * 1.22, pw * 1.62); } else { ph = Math.min(H - 26, 770); pw = ph * 0.72; if (pw * 2 > w - 90) { pw = (w - 90) / 2; ph = pw / 0.72; } if (ph < 470) { pw = Math.min(340, (w - 60) / 2); ph = pw / 0.72; } }
    pw = Math.floor(pw); ph = Math.floor(ph); root.classList.toggle('one', single); root.classList.toggle('tall', ph > H - 6); const F = pw / (single ? 22.4 : 25); book.style.cssText = `--pw:${pw}px;--ph:${ph}px;--F:${F.toFixed(3)}px;--bg:${b.bg};--bk:${b.ink};--ac:${b.ac};width:${single ? pw : pw * 2}px;height:${ph}px`;
  }
  function lay(anchor) { // 지금 크기에 맞춰 쪽을 나눈다. anchor: 보고 있던 조각의 번호
    const m = face('tx0', h('div', { className: 'tx' })); m.classList.add('measure'); book.append(m); const pages = paginate(blocks, m.firstChild, jot); m.remove();
    const list = pages.map((p, i) => { const e = face(p.solo ? 'solo' : '', h('div', { className: 'tx' }, ...p.nodes), h('span', { className: 'fo', textContent: i + 1 })); if (p.k) e.style.setProperty('--k', p.k); e.from = p.from; e.no = i + 1; return e; }), blank = () => face('blank'), end = () => face('end');
    faces = single ? [cover('front'), ...list, cover('back', true)] : [cover('front'), end(), ...list, ...(list.length % 2 ? [blank()] : []), end(), cover('back', true)]; last = list.length;
    faces.forEach((f, i) => f.classList.add(single || i % 2 === 0 ? 'right' : 'left')); const k = Math.max(0, list.findLastIndex((e) => e.from <= anchor)); return single ? k + 1 : Math.ceil((k + 2) / 2);
  }

  /* ── 보여 주기 ── */
  const fill = (slot, f) => { if (slot.firstChild !== f) slot.replaceChildren(...(f ? [f] : [])); }, thick = (n) => Math.min(9, Math.round(n * 0.55 + (n ? 1.5 : 0)));
  function show() {
    const end = lastAt(), i = pageAt(at), closed = single ? false : at === 0 || at === end; if (single) { fill(L, null); fill(R, faces[at]); } else { fill(L, faces[2 * at - 1]); fill(R, faces[2 * at]); }
    edgeL.hidden = edgeR.hidden = false; boardL.hidden = single || at === 0; boardR.hidden = single ? at === 0 || at === end : at === end; const n = last || 1, t = single ? at / end : at / end; edgeL.style.width = `${single || !at || at === end ? 0 : thick(n * t)}px`; edgeR.style.width = `${(single ? at === end || at === 0 : !at || at === end) ? 0 : thick(n * (1 - t))}px`;
    book.style.setProperty('--dx', closed ? (at === 0 ? '-25%' : '25%') : '0%'); ruler.max = end; ruler.value = want ?? at; ruler.style.setProperty('--v', `${(want ?? at) / end * 100}%`); book.classList.toggle('shut', at === 0 || at === end); prev.disabled = at === 0; next.disabled = at === end; const f = faces[i] || faces[i - 1], no = f?.no || faces[i - 1]?.no; where.textContent = at === 0 ? '표지' : at === end ? '끝' : no ? (single ? `${no} / ${last}` : `${[faces[i - 1]?.no, f?.no].filter(Boolean).join(', ')} / ${last}`) : '';
    if (at && at !== end) { const a = faces[i - (single ? 0 : 1)]?.from ?? faces[i]?.from; keep((s) => { (s.at ||= {})[id] = a || 0; if (at >= end - 1) { (s.done ||= {})[id] = 1; s.at[id] = 0; } }); }
  }
  const copy = (f) => { if (!f) return face('blank'); const c = f.cloneNode(true), a = f.querySelectorAll('canvas'), z = c.querySelectorAll('canvas'); a.forEach((q, i) => { z[i].width = q.width; z[i].height = q.height; z[i].getContext('2d').drawImage(q, 0, 0); }); const t = c.querySelectorAll('textarea'); f.querySelectorAll('textarea').forEach((q, i) => { t[i].value = q.value; }); return c; };
  // 넘어가는 한 장. front 는 오른쪽일 때, back 은 넘긴 뒤 왼쪽에서 보이는 면. hard 는 휘지 않는 표지
  function sheet(front, back, hard) {
    const N = hard || host.lite() === 'soft' ? 1 : host.lite() ? 4 : 7, w = pw / N, strips = [], leaf = h('div', { className: `rdLeaf ${hard ? 'hard' : ''}`, 'aria-hidden': 'true' }); let into = leaf;
    for (let i = 0; i < N; i++) { const x = Math.round(w * i), W = Math.round(w * (i + 1)) - x, s = h('div', { className: 'rdStrip' }), side = (f, cls, off) => { const inner = h('div', { className: 'in' }, copy(f)), sh = h('i'), e = h('div', { className: `rdSide ${cls}` }, inner, sh); inner.style.left = `${off}px`; return [e, sh]; }, [a, sa] = side(front, 'f', -x), [z, sz] = side(back, 'b', -(pw - x - W));
      s.style.cssText = `width:${W + (i < N - 1 ? 0.7 : 0)}px;left:${i ? Math.round(w * i) - Math.round(w * (i - 1)) : 0}px`; s.append(a, z); into.append(s); into = s; strips.push({ s, sa, sz }); }
    book.append(leaf); const B = hard ? 0 : b.k === 'mag' ? 58 : 44;
    return { leaf, p: 0, set(p) { this.p = p; const k = Math.sin(Math.PI * p), bend = B * k; const step = N > 1 ? -bend / (N - 1) : 0, first = -180 * p + bend * 0.52, sh = (deg, v) => `rgba(10,8,6,${clamp((1 + v * Math.cos(deg * Math.PI / 180)) * 0.42, 0, 0.5).toFixed(3)})`; strips.forEach(({ s, sa, sz }, i) => { s.style.transform = `rotateY(${(i ? step : first).toFixed(3)}deg)`; const a = first + step * (i - 0.5), z = a + step; sa.style.background = N > 1 ? `linear-gradient(90deg,${sh(a, -1)},${sh(z, -1)})` : sh(first, -1); sz.style.background = N > 1 ? `linear-gradient(90deg,${sh(z, 1)},${sh(a, 1)})` : sh(first, 1); }); cast.style.opacity = (k * 0.8).toFixed(3); cast.style.setProperty('--c', p < 0.5 || single ? '1' : '-1'); }, end() { leaf.remove(); cast.style.opacity = 0; } };
  }
  // 남은 낱장을 모두 치운다. 덮을 때 만든 표지 한 장이 남아서, 다시 펼치면 오른쪽을 내내 덮던 일이 있었다
  const sweep = (but = null) => { for (const e of book.querySelectorAll('.rdLeaf')) if (e !== but?.leaf) e.remove(); if (!but) cast.style.opacity = 0; };
  // 넘기는 사이에 또 넘기라고 하면 서두른다
  const run = (sh, to, ms) => new Promise((ok) => { const a = sh.p; let q = 0, t0 = performance.now(); const tick = () => { const now = performance.now(); q = Math.min(1, q + (now - t0) / (hasty(sh) ? Math.min(ms, 190) : ms)); t0 = now; sh.set(a + (to - a) * ease(q)); if (q < 1) requestAnimationFrame(tick); else ok(); }; if (matchMedia('(prefers-reduced-motion: reduce)').matches) { sh.set(to); return ok(); } requestAnimationFrame(tick); });
  const hasty = (sh) => (want !== null && want !== sh.t) || !!(drag && !drag.sh && drag.pull);
  // t 자리로 옮기는 한 장을 준비한다. 여러 쪽을 건너뛰어도 한 장만 넘긴다
  function lift(t) {
    const fwd = t > at, end = lastAt(), hard = b.k !== 'mag' && b.k !== 'note' && (Math.min(t, at) === 0 || Math.max(t, at) === end); let sh;
    if (single) { sh = sheet(faces[fwd ? at : t], face('blank left'), hard || Math.min(t, at) === 0); if (fwd) fill(R, faces[t]); }
    else if (fwd) { sh = sheet(faces[2 * at], faces[2 * t - 1], hard); fill(R, faces[2 * t]); if (t === end) boardR.hidden = edgeR.hidden = true; edgeR.style.width = `${t === end ? 0 : thick(last * (1 - t / end))}px`; }
    else { sh = sheet(faces[2 * t], faces[2 * at - 1], hard); fill(L, faces[2 * t - 1]); if (t === 0) boardL.hidden = edgeL.hidden = true; edgeL.style.width = `${t === 0 ? 0 : thick(last * t / end)}px`; }
    book.style.setProperty('--dx', single || (t && t !== end) ? '0%' : t === 0 ? '-25%' : '25%'); sh.fwd = fwd; sh.t = t; sh.set(fwd ? 0 : 1); return sh;
  }
  const noise = (t) => { const end = lastAt(); host.sfx(t === 0 || t === end || at === 0 || at === end ? 'cover' : 'page', 0.9); };
  // want 는 가려는 자리. 넘기는 도중에 누른 것도 모두 세어 두고 한 장씩 따라간다. 멀면 한 장으로 건너뛴다
  function go(t, ms) { if (leaving || !id || !faces.length) return Promise.resolve(); want = clamp(t, 0, lastAt()); return turning ? Promise.resolve() : flip(ms); }
  async function flip(ms = 540) { if (turning || leaving || want === null || want === at) { want = null; return; } const gap = Math.abs(want - at), t = gap > 4 ? want : at + Math.sign(want - at), my = token, sh = (turning = lift(t)); noise(t); await run(sh, sh.fwd ? 1 : 0, gap > 1 && gap < 5 ? 220 : ms); land(sh, my, true); }
  function land(sh, my, ok) { sh.end(); if (turning === sh) turning = null; if (my !== token) return; sweep(turning); if (ok) { at = sh.t; host.turned(at); const f = faces[pageAt(at)]; live.textContent = f?.no ? `${f.no}쪽` : ''; } if (want === at || leaving) want = null; show(); if (want !== null) flip(); else if (drag?.pull) pull(drag); else verify(); }
  function turn(d) { if (!ready) return; go((want ?? (turning && !drag?.sh ? turning.t : at)) + d); }

  /* ── 손으로 넘기기 ── */
  let drag = null; const free = (e) => e.target.closest?.('textarea,button,input');
  stage.addEventListener('pointerdown', (e) => { if (free(e) || e.button || leaving || !ready) return; if (drag) { if (drag.id === e.pointerId) up({ type: 'lost', pointerId: e.pointerId }); else return; } document.activeElement?.blur?.(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: e.clientX, t: performance.now(), sh: null, pull: false, vx: 0, lx: e.clientX, lt: performance.now() }; });
  stage.addEventListener('dragstart', (e) => e.preventDefault()); // 그림을 끌면 브라우저가 그림을 집어 가 버린다
  // 손가락을 따라 한 장을 든다. 앞의 것이 아직 넘어가는 중이면 그것이 끝나는 대로 든다
  function pull(d) { if (turning || d.sh) return; const t = at + (d.cx < d.x ? 1 : -1); if (t < 0 || t > lastAt()) return; want = null; try { stage.setPointerCapture(d.id); } catch { /* 이미 뗀 손가락 */ } d.sh = turning = lift(t); d.my = token; host.sfx('page', 0.45); follow(d); }
  function follow(d) { const dx = d.cx - d.x, q = clamp(Math.abs(dx) / (pw * (single ? 1.05 : 1.7)), 0, 1), way = d.sh.fwd ? dx < 0 : dx > 0; d.sh.set(way ? (d.sh.fwd ? q : 1 - q) : d.sh.fwd ? 0 : 1); }
  stage.addEventListener('pointermove', (e) => {
    const d = drag; if (!d || d.id !== e.pointerId) return; if (e.pointerType === 'mouse' && !e.buttons) return up({ type: 'lost', pointerId: e.pointerId }); const dx = (d.cx = e.clientX) - d.x, dy = e.clientY - d.y, now = performance.now(); if (now > d.lt) { d.vx = (e.clientX - d.lx) / (now - d.lt); d.lx = e.clientX; d.lt = now; }
    if (d.sh) return follow(d); if (!d.pull) { if (Math.abs(dx) < 8) return; if (Math.abs(dy) > Math.abs(dx) * 1.3) { drag = null; return; } d.pull = true; } pull(d);
  });
  const up = async (e) => {
    const d = drag; if (!d || d.id !== e.pointerId) return; drag = null; const tap = e.type === 'pointerup';
    if (!d.sh) { if (!tap) return; if (d.pull) return turn(d.cx < d.x ? 1 : -1); if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || performance.now() - d.t > 600) return; const r = book.getBoundingClientRect(), x = (e.clientX - r.left) / r.width; turn(single ? (x < 0.32 ? -1 : 1) : at === 0 && want === null ? 1 : at === lastAt() && want === null ? -1 : x < 0.5 ? -1 : 1); return; }
    const { sh, my } = d, done0 = sh.fwd ? sh.p : 1 - sh.p, v = sh.fwd ? -d.vx : d.vx, still = performance.now() - d.lt > 90, ok = tap && ((!still && v > 0.35) || (done0 > 0.33 && (still || v > -0.2))); if (ok) noise(sh.t); await run(sh, ok ? (sh.fwd ? 1 : 0) : sh.fwd ? 0 : 1, 120 + 300 * (ok ? 1 - done0 : done0)); land(sh, my, ok);
  };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(n, up);
  // 마우스 휠은 한 칸에 한 장, 손가락으로 미는 판(트랙패드)은 한 번 밀 때 한 장
  let roll = 0, rolled = 0, flipped = 0, spent = false;
  root.addEventListener('wheel', (e) => { if (e.target.closest?.('.bGuestList')) return; if (root.classList.contains('tall') && Math.abs(e.deltaY) > Math.abs(e.deltaX)) return; e.preventDefault(); const now = performance.now(), d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 33 : 1); if (now - rolled > 170 || Math.sign(d) !== Math.sign(roll)) { roll = 0; spent = false; } rolled = now; roll += d; const notch = Math.abs(d) >= 60; if ((spent && !notch) || Math.abs(roll) < 50 || now - flipped < 110) return; flipped = now; roll = Math.sign(d) * 1e-3; spent = true; turn(Math.sign(d)); }, { passive: false });
  for (const n of ['input', 'change']) ruler.addEventListener(n, () => { if (ready) go(+ruler.value, 420); });
  root.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'TEXTAREA' || (e.target.tagName === 'INPUT' && e.target !== ruler)) { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); root.focus({ preventScroll: true }); } return; } if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.code;
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); return leave(); } if (e.target === ruler && /^(Arrow|Home|End|Page)/.test(k)) return void e.stopPropagation(); const d = { ArrowRight: 1, KeyD: 1, PageDown: 1, Space: 1, ArrowDown: 1, KeyE: 1, ArrowLeft: -1, KeyA: -1, PageUp: -1, ArrowUp: -1 }[k];
    if (k === 'Space' && e.target.tagName === 'BUTTON') return; if (k === 'KeyE' && e.repeat) return; if (d) { e.preventDefault(); e.stopPropagation(); if (!e.repeat || !turning) turn(d); } else if (k === 'Home' || k === 'End') { e.preventDefault(); if (ready) go(k === 'Home' ? 0 : lastAt()); } else if (k === 'KeyF' && !e.repeat) { e.preventDefault(); e.stopPropagation(); if (!take.hidden) carry(); } });
  let sized = 0, fixes = 0; const spills = () => [L, R].some((s) => { const t = s.firstChild?.querySelector?.('.tx'); return t && t.scrollHeight > t.clientHeight + 4; }); const relay = () => { const f = faces[pageAt(at)] || faces[pageAt(at) - 1], mid = at > 0 && at < lastAt(), edge = at === 0 ? 0 : 1, a = f?.from ?? faces[pageAt(at) - 1]?.from ?? 0; token++; sweep(); turning = null; want = null; if (drag?.sh) drag = null; fit(); const t = lay(a); at = mid ? t : edge ? lastAt() : 0; show(); };
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && a !== ruler)); };
  // 글꼴이 늦게 바뀌어 글이 넘치면 다시 나눈다
  const verify = async () => { const my = token; await frames(); if (my !== token || !id || !last || leaving || turning || drag || fixes > 3 || typing() || !spills()) return; fixes++; relay(); verify(); };
  const onSize = () => { clearTimeout(sized); sized = setTimeout(() => { if (!id || !last || leaving || typing()) return; const w = stage.clientWidth; if (Math.abs(w - onSize.w) < 2 && Math.abs(stage.clientHeight - onSize.h) < 60) return; relay(); }, 160); };
  const onFont = () => { clearTimeout(sized); sized = setTimeout(() => { if (!id || !last || leaving || drag || typing()) return; if (turning) return onFont(); relay(); }, 160); }; const fit = () => { size(); onSize.w = stage.clientWidth; onSize.h = stage.clientHeight; };

  /* ── 가져가기와 덮기 ── */
  const label = () => { const mine = from === 'bag'; take.hidden = mine; take.replaceChildren(icon('bag'), h('span', { className: 'w', textContent: '주머니에 넣기' }), h('span', { className: 'n', ariaHidden: true, textContent: '넣기' }), h('kbd', { textContent: 'F' })); put.replaceChildren(h('span', { textContent: mine ? '덮기' : '제자리에 꽂기' }), h('kbd', { textContent: 'Esc' })); };
  function carry() { if (from === 'bag' || !host.take(id)) return; from = 'bag'; label(); }
  async function leave() {
    if (leaving || !id) return; leaving = true; const my = token; if (turning) { turning = null; show(); } sweep(); drag = null; want = null;
    if (at > 0 && faces.length) { const end = lastAt(), back = !single && at === end, sh = single ? sheet(faces[0], face('blank left'), true) : back ? null : sheet(faces[0], faces[2 * at - 1], b.k !== 'mag'); if (sh) { sh.set(1); if (!single) { fill(L, null); boardL.hidden = edgeL.hidden = true; edgeL.style.width = 0; book.style.setProperty('--dx', '-25%'); } host.sfx('book', 0.8); await run(sh, 0, 300); } } else host.sfx('book', 0.6);
    if (my !== token) return; root.classList.add('out'); await wait(170); if (my === token) done?.(from);
  }
  // 창이 다른 까닭으로 닫혔을 때도 부른다
  function reset() { token++; sweep(); turning = null; drag = null; want = null; ready = false; id = null; faces = []; leaving = false; guestEl = guestTbody = guestMsg = guestInp = guestBtn = null; visits = null; removeEventListener('resize', onSize); document.fonts?.removeEventListener?.('loadingdone', onFont); clearTimeout(sized); fill(L, null); fill(R, null); }

  // 책 한 권을 연다. o: {from: 'shelf'|'bag', done(from)}
  async function open(which, o = {}) {
    reset(); const my = token; id = which; b = BOOKS[id]; from = o.from || 'shelf'; done = o.done; at = 0; last = 0; title.replaceChildren(h('b', { textContent: READS[id] }), h('span', { textContent: b.by })); label(); root.className = `rd dark k-${b.k}${b.note ? ' hand' : ''}${b.k === 'note' && !b.print ? ' hand' : ''} in`; root.classList.toggle('soft3', host.lite() === 'soft'); live.textContent = ''; addEventListener('resize', onSize); document.fonts?.addEventListener?.('loadingdone', onFont);
    if (id === 'r_visit') host.visit?.load();
    await readyCover(id); if (my !== token) return; fit(); faces = [cover('front'), face('end')]; if (single) { faces = [cover('front')]; } fill(R, faces[0]); boardL.hidden = boardR.hidden = edgeL.hidden = edgeR.hidden = true; edgeL.style.width = edgeR.style.width = 0; book.style.setProperty('--dx', single ? '0%' : '-25%'); where.textContent = '표지'; prev.disabled = next.disabled = true; ruler.max = 1; ruler.value = 0; ruler.style.setProperty('--v', '0%');
    root.focus({ preventScroll: true }); let src; const t0 = performance.now(); try { src = await textOf(id); } catch { src = '# 글을 가져오지 못했어요\n\n연결을 확인하고 책을 덮었다가 다시 펼쳐 주세요.'; } if (my !== token) return; blocks = parse(src); await fontsFor(src); await wait(Math.max(0, 620 - (performance.now() - t0))); await frames(); if (my !== token || leaving) return; fixes = 0;
    root.classList.remove('in'); const t = Math.max(1, lay(markOf(id))); at = 0; show(); ready = true; await go(t, 620);
  }
  return { root, open, reset, turn, leave, carry, setVisits, addVisit, dropVisit, visitError, get id() { return id; }, get at() { return at; }, get last() { return last; }, get single() { return single; }, get faces() { return faces; }, get from() { return from; }, get busy() { return !!turning; } };
}
