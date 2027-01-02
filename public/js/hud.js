// 게임 화면 위에 떠 있는 표시와 버튼. 3D는 모른다. 누른 것은 handlers로 넘긴다.
import { ALL_FLOORS, BAG, DEPTS, EMOTES, ITEMS, LIMITS, MORPH_SCALE, OFFER_MS, POSES, USES, itemOf, placeOf } from './shared.js';
import { h, toast, personCard, figure, itemIcon, isOpen, useWord, badge } from './ui.js';
import { icon } from './icons.js';
import { setItemSource } from './itemart.js';
import { createChatlog } from './chatlog.js';
import { Avatar } from './avatar.js';
import { createRange, rangeTag } from './range.js';
const $ = (s) => document.querySelector(s);
const VIEWS = { 1: ['1인칭', 'view1', '3인칭'], 2: ['마주 보기', 'view2', '1인칭'], 3: ['3인칭', 'view3', '1인칭'] }; // 2는 고를 수 없고, 얼굴을 마주 보는 카메라가 필요할 때만 쓴다
const MENU = [['pass', '내 출입증', 'pass'], ['cards', '명함첩', 'cards'], ['things', '내 물건', 'bag'], ['log', '근무일지', 'book'], ['edit', '캐릭터와 사원증', 'edit'], ['settings', '설정', 'gear'], ['tutorial', '튜토리얼 보기', 'star'], ['keys', '조작법', 'keys'], ['swap', '다른 사원으로 출근', 'person']];
// 할 일의 이름을 보고 아이콘을 고른다. 위에서부터 먼저 맞는 것. 없으면 아이콘 없이 쓴다
const ACT_ICONS = [[/말 걸기$/, 'talk'], [/건네기$/, 'give'], [/명함첩/, 'cards'], [/명함 보기$/, 'card'], [/출입증|사원증 태그/, 'pass'], [/조사하기|쪽지 읽기|회의록 읽기|기록 읽기|매뉴얼 읽기|점검표 읽기/, 'memo'], [/배전반|금고|서류 가방/, 'lock'], [/발전기/, 'power'], [/^앉기$/, 'sit'], [/^일어나기$/, 'person'], [/층 버튼|엘리베이터/, 'lift'], [/^문 /, 'door'], [/버리기$/, 'trash'], [/퇴근/, 'exit'], [/불 켜고/, 'bulb'], [/TV|영상 같이/, 'tv'], [/화이트보드|게시판/, 'board'], [/컴퓨터|노트북/, 'pc'], [/CCTV/, 'cctv'], [/화분|꽃/, 'leaf'], [/출력|인쇄/, 'print'], [/커피|물 따르기|음료/, 'cup'], [/간식|다과|컵라면|아이스크림/, 'eat'], [/기록 읽고|책|잡지|서류철/, 'book'], [/집기$|꺼내기$|고르기$|들기$|뽑기$|챙기기$|열기$|가기$|줍기$/, 'take'], [/^더 보기$/, 'more'], [/^처음으로$/, 'undo']];
const USE_ICONS = { drink: 'cup', food: 'eat' };
// 온라인이 아닐 때 늘 보이는 알림. 접어도 이름은 남는다
const NET = { solo: ['alone', '혼자 보기', '혼자 보기 모드예요. 온라인 서버에 이어져 있지 않아서 다른 사원이 보이지 않아요.'], down: ['undo', '다시 잇는 중', '서버와 연결이 끊겨 다시 잇고 있어요. 이어지면 다른 사원이 다시 보여요.'] };
const TILE = 128, SLOTS = 4, MORE = '\u0000more';

export function createHud(G, handlers = {}) {
  const on = (k, ...a) => handlers[k]?.(...a), click = () => G.sfx?.('ui_click');
  setItemSource((o) => (o && (o === G.me?.prof?.id || o === G.me?.id) ? G.me.prof?.src : null)); const root = $('#hud'), msg = $('#msg'), coarse = matchMedia('(pointer: coarse)').matches; let people = [];
  const isTouch = () => root.classList.contains('touch'), touch = () => { if (!isTouch()) { root.classList.add('touch'); setTasksOpen(false); showActs(); } };
  const typing = () => /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || ''), away = (e) => root.hidden || isOpen() || typing() || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || document.body.classList.contains('entering');

  /* 접었다 펴는 것들: 한 번에 하나만 연다 */
  const pops = [], pop = (btn, box, show) => { const p = { btn, box, set(o) { const was = box.hidden; box.hidden = !o; btn.setAttribute('aria-expanded', String(o)); if (o && was) { for (const q of pops) if (q !== p) q.set(false); show?.(); } } }; btn.addEventListener('click', () => { click(); p.set(box.hidden); }); pops.push(p); p.set(false); return p; };
  const closeAll = () => pops.forEach((p) => p.set(false));

  /* 메뉴와 접속 사원 */
  const list = $('#hPeople'), menu = pop($('#hMenuBtn'), $('#hMenu'), () => { drawMe(); renderPeople(); $('#hMenu').scrollTop = 0; on('onMenu', 'people'); });
  $('#hMenuNav').append(...MENU.map(([k, n, ic]) => h('button', { type: 'button', onclick: () => { menu.set(false); on('onMenu', k); } }, icon(ic), n)));
  $('#hMenuClose').addEventListener('click', () => { menu.set(false); $('#hMenuBtn').focus(); });
  // 모바일 햄버거 빠른 조작: 시점 전환, 감정·동작, 대화, 전체화면
  const standalone = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || !!navigator.standalone;
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  const canFs = () => !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
  function toggleFull() {
    click();
    if (fsEl()) { (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {}); return; }
    const req = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
    if (!req) { toast('공유 → 홈 화면에 추가를 누르면 주소창 없이 전체화면으로 쓸 수 있어요.', 4500); return; }
    Promise.resolve(req.call(document.documentElement)).catch(() => toast('이 브라우저에서는 홈 화면에 추가로 전체화면을 쓸 수 있어요.', 4200));
  }
  const fullBtn = $('#hFullBtn');
  if (fullBtn) {
    if (standalone || !canFs()) fullBtn.hidden = true;
    fullBtn.addEventListener('click', () => { fullBtn.blur(); toggleFull(); });
  }
  const qView = h('button', { type: 'button', onclick: () => { click(); on('onView', view === 1 ? 3 : 1); } });
  const qEmo = h('button', { type: 'button', onclick: () => { click(); menu.set(false); tray.set(true); } }, icon('mood'), h('span', { textContent: '감정·동작' }));
  const qChat = h('button', { type: 'button', onclick: () => { click(); menu.set(false); chat.set(true); } }, icon('talk'), h('span', { textContent: '대화' }));
  const qFull = h('button', { type: 'button', onclick: () => { menu.set(false); toggleFull(); } }, icon('full'), h('span', { textContent: '전체화면' }));
  if (standalone) qFull.hidden = true;
  $('#hMenuQuick')?.append(qView, qEmo, qChat, qFull);
  function syncFull() {
    const onFs = !!fsEl();
    if (fullBtn) {
      fullBtn.replaceChildren(icon(onFs ? 'unfull' : 'full'));
      fullBtn.setAttribute('aria-label', onFs ? '전체화면 나가기' : '전체화면');
      fullBtn.dataset.tip = onFs ? '전체화면 나가기' : '전체화면';
    }
    qFull.replaceChildren(icon(onFs ? 'unfull' : 'full'), h('span', { textContent: onFs ? '화면 축소' : '전체화면' }));
  }
  document.addEventListener('fullscreenchange', syncFull);
  document.addEventListener('webkitfullscreenchange', syncFull);
  syncFull();
  const talkBtn = $('#hTalkBtn'), talkBadge = h('em', { hidden: true, 'aria-hidden': 'true' });
  talkBtn?.append(talkBadge);
  talkBtn?.addEventListener('click', () => { click(); chat.toggle(); });
  function drawMe() { // 서랍 머리: 내 증명사진 자리에는 캐릭터의 윗모습
    const p = G.me?.prof; if (!p) return; $('#hMeName').textContent = p.name || ''; $('#hMeDept').textContent = p.rank === 'trainee' ? '예비사원' : badge(p); $('#hMeNo').textContent = p.no || '';
    const c = $('#hMePic'), g = c.getContext('2d'), f = figure(G.me.avatar), k = Math.min(c.width * 0.94 / f.width, c.height * 2.3 / f.height); g.clearRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(f, (c.width - f.width * k) / 2, c.height * 0.06, f.width * k, f.height * k);
  }
  function renderPeople() {
    if ($('#hMenu').hidden) return; const me = G.me?.prof?.id, floor = G.floor, rank = (f) => (f === floor ? -1 : ALL_FLOORS.indexOf(f) + 1 || 99);
    const row = (p) => ({ ...(p.prof || p), id: p.id ?? p.prof?.id, f: p.f }), l = people.map(row).sort((a, b) => rank(a.f) - rank(b.f) || (b.id === me) - (a.id === me) || String(a.name).localeCompare(String(b.name)));
    const head = (f) => h('li', { className: 'fl' }, h('b', { textContent: placeOf(f) || '' }), f === floor && h('span', { textContent: '지금 이 층' }), h('small', { textContent: `${l.filter((p) => p.f === f).length}명` }));
    list.replaceChildren(...l.flatMap((p, i) => [...(!p.f || (i && l[i - 1].f === p.f) ? [] : [head(p.f)]), h('li', {}, h('button', { type: 'button', onclick: () => { menu.set(false); if (p.id === me) return on('onMenu', 'pass'); const e = G.people.get(p.id); e ? personCard(e, G) : toast('방금 자리를 떠났어요.'); } }, h('span', { textContent: p.name + (p.id === me ? ' (나)' : '') }), h('small', { textContent: DEPTS[p.dept] || '' })))]),
      ...(l.some((p) => p.id !== me) ? [] : [h('li', { className: 'none' }, icon(G.net?.solo ? 'alone' : 'people'), h('span', { textContent: G.net?.solo ? '혼자 보기 모드라서 다른 사원이 보이지 않아요. 간부들에게는 말을 걸 수 있어요.' : '지금은 혼자예요. 간부들에게 말을 걸어 보세요.' }))]));
  }

  /* 시점 */
  // 시점은 1인칭과 3인칭 둘뿐이라 한 번 누르면 바로 바뀐다
  const viewBtn = $('#hViewBtn'); viewBtn.addEventListener('click', () => { viewBtn.blur(); click(); on('onView', view === 1 ? 3 : 1); });

  /* 할 일 */
  const tasksBtn = $('#hTasksBtn'), tasks = $('#hTasks');
  function setTasksOpen(o) { tasks.hidden = !o; tasksBtn.setAttribute('aria-expanded', String(o)); }
  // 들어와서 잠깐 펴 보이고 접는다. 하나를 끝내면 다시 잠깐 편다. 직접 펴고 접은 뒤에는 건드리지 않는다
  let peekT = 0, touched = false, doneN = -1; const peek = (ms) => { if (touched || isTouch()) return; setTasksOpen(true); wallsAt = 0; clearTimeout(peekT); peekT = setTimeout(() => { if (!touched) { setTasksOpen(false); wallsAt = 0; } }, ms); };
  tasksBtn.addEventListener('click', () => { click(); touched = true; clearTimeout(peekT); setTasksOpen(tasks.hidden); }); tasksBtn.setAttribute('aria-label', '오늘의 업무');

  /* 접속 상태 알림: 단추를 누르면 접었다 편다 */
  const netBox = $('#hNet'), netBtn = $('#hNetBtn'), netText = $('#hNetText'); let net = 'on', netIc = $('#hNetIc'), netBack = false;
  function setNetOpen(o) { netText.hidden = !o; netBtn.setAttribute('aria-expanded', String(o)); wallsAt = 0; }
  netBtn.addEventListener('click', () => { click(); netBack = false; setNetOpen(netText.hidden); });
  function setNet(state) { if (state === net) return; net = state; const n = NET[state]; netBox.hidden = !n; const mn = $('#hMenuNet'); if (mn) { mn.hidden = !n; mn.textContent = n ? `${n[1]} · ${n[2]}` : ''; } if (!n) return; const ic = icon(n[0]); netIc.replaceWith(ic); netIc = ic; $('#hNetName').textContent = n[1]; netText.textContent = n[2]; netBack = false; setNetOpen(state === 'solo'); }
  const netYield = (o) => { if (o && !netText.hidden && isTouch()) { setNetOpen(false); netBack = true; } else if (!o && netBack) { netBack = false; setNetOpen(true); } }; // 좁은 화면에서 대화하는 동안만 접어 둔다

  /* 누르기. 조이스틱을 잡은 채 다른 손가락으로 누르면 click이 오지 않으므로 터치는 손을 뗄 때 직접 처리하고, 뒤따르는 가짜 click은 막는다(막 열린 창이 눌리지 않게).
     단추 위에서 끌기 시작하면 누른 것으로 치지 않고 둘러보기로 넘긴다 */
  function tapOn(box, sel, fire, hold) {
    let t = null; const off = () => { t?.b.classList.remove('down'); t = null; hold?.(false); };
    box.addEventListener('pointerdown', (e) => { const b = e.target.closest?.(sel); if (!b) return; hold?.(true); if (e.pointerType === 'mouse' || !e.pointerType) return; if (t) return; t = { b, id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, far: false }; b.classList.add('down'); try { box.setPointerCapture?.(e.pointerId); } catch {} });
    box.addEventListener('pointermove', (e) => { if (e.pointerId !== t?.id) return; if (!t.far && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 18) return; t.far = true; t.b.classList.remove('down'); on('onLook', e.clientX - t.lx, e.clientY - t.ly); t.lx = e.clientX; t.ly = e.clientY; });
    box.addEventListener('pointerup', (e) => { if (e.pointerId !== t?.id) return; const { b, far } = t; if (!far && b.isConnected) fire(b, true); off(); });
    box.addEventListener('pointercancel', (e) => { if (e.pointerId === t?.id) off(); }); addEventListener('pointerup', () => { if (!t) hold?.(false); }); addEventListener('blur', off);
    box.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); box.addEventListener('mousedown', (e) => e.preventDefault()); // 초점은 사옥 화면에 남겨 둔다
    box.addEventListener('click', (e) => { const b = e.target.closest?.(sel); if (b) fire(b, e.detail > 0); });
  }

  /* 할 수 있는 일: 데스크톱은 대상 옆, 터치는 점프 위 엄지 자리. 할 일이 없으면 아무것도 없다 */
  const actBox = $('#hActs'), tick = $('#hTick'); let acts = [], ids = '', page = 0, held = false, later = null, slots = [], placed = false, size = null, off = null, tag = 1, view = 3, walls = [], wallsAt = 0, wrote = '';
  const rows = new Map();
  function rowOf(o, n) { // 같은 일이면 같은 단추를 계속 쓴다
    let r = rows.get(o.id); if (!r) { const key = h('kbd'), name = h('b'), sub = h('small'); r = { el: h('button', { type: 'button' }, key, h('span', {}, name, sub)), key, name, sub, ic: null, was: '' }; r.el.dataset.id = o.id; rows.set(o.id, r); }
    const put = (e, v) => { if (e.textContent !== v) { e.textContent = v; size = null; } }; const now = o.id === sel; put(r.key, now ? 'E' : String(n + 1)); r.el.classList.toggle('sel', now); now ? r.el.setAttribute('aria-current', 'true') : r.el.removeAttribute('aria-current'); if (r.name.textContent !== o.label) { const ic = ACT_ICONS.find(([re]) => re.test(o.label))?.[1] || ''; if (ic !== r.was) { r.ic?.remove(); r.ic = ic ? icon(ic) : null; if (r.ic) r.key.after(r.ic); r.was = ic; } } put(r.name, o.label); put(r.sub, o.sub || ''); r.sub.hidden = !o.sub; r.el.classList.toggle('lite', !!o.quiet); r.el.classList.toggle('more', o.id === MORE); return r.el;
  }
  // 휠로 고른 것. 목록이 새로 와도 그 일이 남아 있으면 그대로 둔다
  let sel = null, rolledTo = false, roll = 0, rollAt = 0;
  const perPage = () => (acts.length > SLOTS ? SLOTS - 1 : SLOTS);
  function wheel(e) { // 한 칸에 하나씩. 트랙패드의 잔움직임은 모아서 센다. 고를 것이 둘 이상일 때만 true
    const talkN = conv && !answered ? reps.children.length : 0, n = conv ? talkN : acts.length; if (n < 2 || isTouch() || (!conv && actBox.hidden)) return false; e.preventDefault?.();
    const now = performance.now(), d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1); if (now - rollAt > 350 || Math.sign(d) !== Math.sign(roll)) roll = 0; roll += d; if (Math.abs(roll) < 50 || now - rollAt < 60) { if (Math.abs(roll) < 50) rollAt = Math.max(rollAt, now - 60); return true; }
    const s = Math.sign(roll); roll = 0; rollAt = now; rolledTo = true; if (conv) { const to = Math.max(0, Math.min(n - 1, repSel + s)); if (to !== repSel) { repSel = to; markRep(); click(); } return true; }
    const i = acts.findIndex((o) => o.id === sel), to = Math.max(0, Math.min(n - 1, i + s)); if (to === i) return true; sel = acts[to].id; page = Math.floor(to / perPage()); drawActs(); click(); return true;
  }
  actBox.addEventListener('wheel', wheel, { passive: false });
  function drawActs() {
    const many = acts.length > SLOTS, per = perPage(), pages = Math.max(1, Math.ceil(acts.length / per)); page %= pages; if (!acts.some((o) => o.id === sel)) { sel = null; rolledTo = false; } if (!rolledTo || sel === null) sel = acts[page * per]?.id ?? null; slots = acts.slice(page * per, page * per + per); if (many) slots[SLOTS - 1] = { id: MORE, label: page < pages - 1 ? '더 보기' : '처음으로', quiet: true };
    const els = []; for (let n = 0; n < SLOTS; n++) if (slots[n]) els.push(rowOf(slots[n], n)); if (els.length !== actBox.children.length || els.some((e, i) => actBox.children[i] !== e)) { actBox.replaceChildren(...els); size = null; } for (const [k, r] of rows) if (!r.el.isConnected) rows.delete(k); actBox.dataset.n = els.length;
  }
  function showActs() { const show = acts.length > 0 && !conv && (isTouch() || placed); if (isTouch()) { if (wrote) actBox.style.transform = wrote = ''; tick.hidden = true; } else if (!show) tick.hidden = true; if (actBox.hidden === show) { actBox.hidden = !show; size = null; if (!show) off = null; } root.classList.toggle('acting', show); }
  function setActions(list) {
    const l = list || []; if (held) { later = l; return; } later = null; const key = l.map((o) => o.id).sort().join('\u0001'); if (key !== ids) { ids = key; acts = l.slice(); const at = rolledTo ? acts.findIndex((o) => o.id === sel) : -1; page = at > 0 ? Math.floor(at / perPage()) : 0; off = null; } else { const m = new Map(l.map((o) => [o.id, o])); acts = acts.map((o) => m.get(o.id)); } drawActs(); showActs();
  }
  function choose(o) { if (!o) return; if (o.id === MORE) { click(); page++; rolledTo = false; drawActs(); return; } if (page) { page = 0; drawActs(); } on('onChoose', o.id); }
  // 누르고 있는 동안 목록이 바뀌면 손을 뗀 다음에 바꾼다
  tapOn(actBox, 'button', (b) => { b.blur(); choose(slots.find((o) => o && String(o.id) === b.dataset.id)); }, (d) => { held = d; if (!d && later) setTimeout(() => { if (held || !later) return; const l = later; later = null; setActions(l); }); });

  /* 대상 옆에 붙이기. 크기와 가릴 곳은 미리 재 두고, 매 프레임에는 transform만 바꾼다 */
  const GAP = 30, EDGE = 12, still = matchMedia('(prefers-reduced-motion: reduce)').matches; let W = innerWidth, H = innerHeight; addEventListener('resize', () => { W = innerWidth; H = innerHeight; size = null; });
  // 글자와 단추가 놓인 자리들. 선택지와 말풍선(tags.js)이 비켜 간다
  function blocks(more = []) {
    const out = []; for (const q of [...more, '#toast', '.hSign', '#hMenuBtn', '#banner', '#hNet', '.hTodo', '#hTasks', '#hItem', '#hFullBtn', '#hViewBtn', '#hPhoneBtn', '#phone', '#phPing', '#say', '#ranges', '#hOffer', '#emotes', '#hMenu', '#hChat', '#plBtn', '#hTorchBtn', '#hBrightBar', '#hExitBtn', '#plLines', '.plPane:not([hidden])']) { const e = $(q); if (!e || e.hidden) continue; const r = e.getBoundingClientRect(); if (r.width && r.height) out.push([r.left - 8, r.top - 8, r.right + 8, r.bottom + 8]); }
    const last = $('#chatlog').lastElementChild; if (last && !last.classList.contains('old')) { const r = $('#chatlog').getBoundingClientRect(); if (r.height) out.push([r.left, r.top - 6, r.right + 6, r.bottom + 6]); } return out;
  }
  function measure(now) {
    wallsAt = now; size ||= { w: actBox.offsetWidth || 160, h: actBox.offsetHeight || 40, row: actBox.firstElementChild?.offsetHeight || 40 }; walls = blocks();
    if (view !== 1) walls.push([W / 2 - H * 0.1, H * 0.4, W / 2 + H * 0.1, H * 0.82]); // 가운데 서 있는 내 캐릭터
  }
  const hit = (x, y, r) => x < r[2] && x + size.w > r[0] && y < r[3] && y + size.h > r[1], lim = (v, a, b) => Math.max(a, Math.min(b, v));
  function fit(x, y, s) {
    let px = lim(s > 0 ? x + GAP : x - GAP - size.w, EDGE, W - EDGE - size.w), py = lim(y - size.row / 2, EDGE, H - EDGE - size.h); const x0 = s > 0 ? x + GAP : x - GAP - size.w, y0 = y - size.row / 2; let bad = 0;
    for (let k = 0; k < 4; k++) { const r = walls.find((q) => hit(px, py, q)); if (!r) break; let best = null; for (const [nx, ny] of [[r[0] - size.w, py], [r[2], py], [px, r[1] - size.h], [px, r[3]]]) { if (nx < EDGE || ny < EDGE || nx > W - EDGE - size.w || ny > H - EDGE - size.h) continue; const c = Math.hypot(nx - x0, ny - y0) + (walls.some((q) => hit(nx, ny, q)) ? 400 : 0); if (!best || c < best.c) best = { c, nx, ny }; } if (!best) { bad = 1; break; } px = best.nx; py = best.ny; }
    return { px, py, s, c: Math.hypot(px - x0, py - y0) + (bad || walls.some((q) => hit(px, py, q)) ? 2000 : 0) };
  }
  function placeActions(x, y, side = 1) {
    if (isTouch()) return; const was = placed; placed = x != null && Number.isFinite(x) && Number.isFinite(y); if (placed !== was) showActs(); if (!placed || actBox.hidden) return;
    const now = performance.now(); if (!size || now - wallsAt > 400) measure(now); const s = side < 0 ? -1 : 1, a = fit(x, y, s), b = a.c > 1 ? fit(x, y, -s) : null; if (b) { a.c += tag === s ? 0 : 48; b.c += tag === s ? 48 : 0; } const p = b && b.c < a.c ? b : a; tag = p.s;
    // 대상을 바로 따라가고, 비켜 앉는 만큼만 부드럽게 움직인다
    const ox = p.px - x, oy = p.py - y; if (!off || still) off = [ox, oy]; else { off[0] += (ox - off[0]) * 0.28; off[1] += (oy - off[1]) * 0.28; } const px = Math.round(lim(x + off[0], EDGE, W - EDGE - size.w)), py = Math.round(lim(y + off[1], EDGE, H - EDGE - size.h)), t = `translate3d(${px}px,${py}px,0)`; if (wrote !== t) actBox.style.transform = wrote = t;
    const ex = x < px ? px : x > px + size.w ? px + size.w : null, ey = lim(y, py + Math.min(12, size.h / 2), py + size.h - Math.min(12, size.h / 2)), show = ex !== null; if (tick.hidden === show) tick.hidden = !show; if (show) { const dx = ex - x, dy = ey - y; tick.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0) rotate(${Math.atan2(dy, dx).toFixed(3)}rad) scaleX(${Math.round(Math.hypot(dx, dy))})`; }
  }

  /* 대화: 게임을 막지 않는다. 다시 부르면 그 자리에서 내용만 바뀐다 */
  const convBox = $('#hTalk'), reps = $('#tkReplies'), picBox = $('#tkPic'); let conv = null, answered = false, convAt = 0, drawn = null, repSel = 0;
  function drawPic(img) { // 그림은 자르거나 고치지 않고 통째로 담는다
    if (drawn === img && img) return; drawn = img; const g = picBox.getContext('2d'), w = img?.naturalWidth || img?.width || 0, ht = img?.naturalHeight || img?.height || 0; g.clearRect(0, 0, picBox.width, picBox.height); picBox.hidden = !img; if (!img) return;
    if (!w || !ht || img.complete === false) { drawn = null; const again = () => { if (conv?.img === img) drawPic(img); }; if (img.addEventListener) img.addEventListener('load', again, { once: true }); return; }
    const k = Math.min(picBox.width / w, picBox.height / ht); g.imageSmoothingQuality = 'high'; g.drawImage(img, (picBox.width - w * k) / 2, picBox.height - ht * k, w * k, ht * k);
  }
  function talk(o) {
    if (!o) { if (!conv) return; conv = null; convBox.hidden = true; reps.replaceChildren(); root.classList.remove('conv'); drawPic(null); netYield(false); chat.yieldTo(false); showActs(); return; }
    if (!conv) { closeAll(); netYield(true); chat.yieldTo(true, isTouch() || innerWidth < 700 || innerHeight < 521); } if (o.line) said(o, o.line); conv = o; answered = false; convAt = performance.now(); convBox.hidden = false; root.classList.add('conv'); showActs(); const mine = reps.contains(document.activeElement);
    $('#tkName').textContent = o.name || ''; $('#tkDept').textContent = o.dept || ''; $('#tkLine').textContent = o.line || ''; drawPic(o.img || null);
    reps.replaceChildren(...(o.replies || []).map((r, n) => { const b = h('button', { type: 'button' }, h('kbd', { textContent: String(n + 1) }), h('span', {}, h('b', { textContent: r.text }), r.sub && h('small', { textContent: r.sub }))); b.dataset.n = n; return b; })); reps.dataset.n = reps.children.length; reps.scrollTop = 0; repSel = 0; if (!isTouch()) markRep(); if (mine) reps.firstElementChild?.focus();
  }
  const markRep = () => [...reps.children].forEach((b, i) => { const on = i === repSel; b.classList.toggle('sel', on); on ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); b.querySelector('kbd').textContent = on ? 'E' : String(i + 1); if (on && rolledTo) b.scrollIntoView?.({ block: 'nearest' }); });
  convBox.addEventListener('wheel', wheel, { passive: false });
  function reply(n) { if (!conv || answered || !conv.replies?.[n]) return; const c = conv; answered = true; click(); chat.add({ kind: 'say', who: self(), text: c.replies[n].text, quiet: true }); c.onReply?.(n); }
  function endTalk() { const c = conv; if (!c) return; talk(null); click(); c.onClose?.(); }
  // 대사가 막 바뀐 순간의 누르기는 앞 대답을 두 번 누른 것이다
  tapOn(reps, 'button', (b, real) => { if (real && performance.now() - convAt < 220) return; reply(+b.dataset.n); }); tapOn($('.tkSay'), '#tkClose', endTalk);

  /* 대화 기록 창. 커서를 빼앗지 않으므로 popOpen 에 넣지 않는다: 열어 둔 채 걷고, 쓸 때나 Alt 를 누를 때만 커서가 나온다 */
  const self = () => ({ id: G.me?.id, name: G.me?.prof?.name || '', prof: G.me?.prof, me: true }), said = (o, text) => chat.add({ kind: 'npc', who: { id: `npc:${o.name}`, name: o.name || '', img: o.img }, text, quiet: true });
  const chat = createChatlog({ root, G, before: $('#say'), btn: $('#chatBtn'), tapOn,
    press(who) { if (who.me) return on('onMenu', 'pass'); on('onMenu', 'people'); personCard(G.people.get(who.id) || { prof: who.prof, gone: true, avatar: new Avatar(who.prof, { lazy: true }) }, G); },
    onUnread(n) { if (!talkBtn) return; talkBadge.hidden = !n; talkBadge.textContent = n > 99 ? '99+' : n; talkBtn.setAttribute('aria-label', n ? `대화 열기, 새 대화 ${n}개` : '대화 열기'); },
    change(o) { wallsAt = 0; talkBtn?.setAttribute('aria-expanded', String(o)); if (o) for (const li of $('#chatlog').children) li.classList.add('old'); else trimLog(); } });

  /* 글쇠: T 감정 창, J 오늘의 업무, C 대화 기록, 숫자는 감정 창 > 대화 > 할 일 순서로 쓴다 */
  addEventListener('keydown', (e) => {
    if (e.repeat || away(e)) return; const c = e.code, m = /^(?:Digit|Numpad)([0-9])$/.exec(c), used = () => e.preventDefault();
    if (c === 'KeyT') { used(); click(); tray.set($('#emotes').hidden); return; }
    if (c === 'KeyJ') { used(); tasksBtn.click(); return; }
    if (c === 'KeyC') { used(); click(); chat.toggle(); return; }
    if (m && !$('#emotes').hidden) { used(); poses[(+m[1] + 9) % 10]?.b.click(); return; }
    if (conv) { if (m) { used(); reply(+m[1] - 1); } else if (c === 'KeyE' || c === 'KeyF') { used(); reply(repSel); } return; } if (actBox.hidden || !$('#hMenu').hidden) return;
    const n = c === 'KeyE' || c === 'KeyF' ? Math.max(0, slots.findIndex((o) => o?.id === sel)) : m ? +m[1] - 1 : -1; if (n >= 0 && slots[n]) { used(); choose(slots[n]); }
  });

  const press = (b, f) => { b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('down'); f(); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => b.classList.remove('down')); b.addEventListener('click', (e) => { if (e.detail === 0) f(); }); };
  press($('#hJump'), () => on('onJump'));
  /* 손과 주머니: 윗줄은 든 것, 아랫줄은 칸 넷. 터치에서는 윗줄만 보이고 개수 단추로 칸을 편다. 칸과 두 단추는 다시 만들지 않아 글쇠 초점이 남는다 */
  function createBag() {
    const box = $('#hItem'), info = h('div', { className: 'hInfo' }), stowText = h('span'), stowIc = h('i'), stow = h('button', { type: 'button', 'data-k': 'stow' }, stowIc, stowText, h('kbd', { textContent: 'Q' })), count = h('b'), more = h('button', { type: 'button', className: 'hMore', 'data-k': 'more', 'aria-controls': 'hBag' }, count, icon('open')), row = h('div', { id: 'hBag', role: 'group', 'aria-label': '주머니' });
    const cells = Array.from({ length: BAG }, (_, n) => ({ key: '', el: h('button', { type: 'button', 'data-n': n }) })); row.append(...cells.map((x) => x.el)); box.append(h('div', { className: 'hHeld' }, info, stow, more), row); let sum = 0, stowName = '';
    const name = () => more.setAttribute('aria-label', `주머니 ${box.classList.contains('open') ? '접기' : '펴기'}, 물건 ${sum}개`), fold = { get hidden() { return !box.classList.contains('open'); } }, p = { btn: more, box: fold, set(o) { if (o === !fold.hidden && more.hasAttribute('aria-expanded')) return; box.classList.toggle('open', o); more.setAttribute('aria-expanded', String(o)); name(); wallsAt = 0; if (o) for (const q of pops) if (q !== p) q.set(false); } }; pops.push(p); p.set(false);
    tapOn(box, 'button', (b) => { if (b.disabled) return; const k = b.dataset.k; if (k === 'use') useIt(); else if (k === 'drop') putDown(); else if (k === 'stow') { click(); on('onStow'); } else if (k === 'more') { click(); p.set(fold.hidden); } else { p.set(false); on('onSlot', +b.dataset.n); } });
    const pips = (left, max) => h('em', { role: 'img', 'aria-label': `${left}번 남음` }, ...Array.from({ length: max }, (_, n) => h('i', { className: n < left ? 'on' : '' })));
    return function draw(l, n) {
      const e = l[n], v = e?.i || null, it = itemOf(v), word = it && useWord(v), max = USES[it?.k] || 0, left = Math.max(0, Math.min(max, e?.u ?? max)); sum = l.filter(Boolean).length; root.classList.toggle('holding', !!v); useBtn.hidden = !word; useBtn.replaceChildren(...(word ? [icon(USE_ICONS[it.k] || 'star'), h('span', { textContent: word })] : [])); dropBtn.hidden = !v; box.hidden = !sum; wallsAt = 0;
      const small = (text, key, k) => h('button', { type: 'button', 'data-k': k }, text, h('kbd', { textContent: key })); info.replaceChildren(v && it ? itemIcon(v, 72) : icon('five'), h('span', { className: 'nm' }, h('b', { textContent: it?.n || (v ? String(v) : '빈손') }), max > 0 && pips(left, max)), ...(word ? [small(word, 'R', 'use')] : []), ...(v ? [small('내려놓기', 'G', 'drop')] : []));
      const say = v ? '빈손' : '꺼내기'; if (say !== stowName) { stowName = stowText.textContent = say; const ic = icon(v ? 'five' : 'take'); stow.querySelector('svg,i').replaceWith(ic); stow.title = v ? '든 것을 주머니에 넣어요' : '방금 넣은 것을 다시 들어요'; } count.textContent = sum; name();
      cells.forEach((x, k) => { const o = itemOf(l[k]?.i), key = o?.key || '', m = USES[o?.k]; if (x.key !== key) { x.key = key; x.el.replaceChildren(...(o ? [itemIcon(l[k].i, 72)] : [])); } x.el.disabled = !o; x.el.setAttribute('aria-pressed', String(!!o && k === n)); x.el.setAttribute('aria-label', o ? `${o.n}${m ? `, ${l[k].u ?? m}번 남음` : ''}` : '빈 칸'); x.el.title = o ? o.n : ''; });
      if (!sum) p.set(false);
    };
  }
  const useBtn = $('#hUse'), dropBtn = $('#hDrop'), putDown = () => { click(); handlers.onDrop ? on('onDrop') : G.hold?.(null); }, useIt = () => on('onUse'), bag = createBag(); press(useBtn, useIt); press(dropBtn, putDown);

  /* 건네받기: 게임을 막지 않는 쪽지. 여럿이 한꺼번에 건네면 차례로 보여 준다 */
  const offerBox = $('#hOffer'), waiting = []; let offer = null, offerT = 0; tapOn(offerBox, 'button', (b) => { if (offer) settle(offer, b.dataset.how); });
  function nextOffer() {
    clearInterval(offerT); offer = null; let o; while ((o = waiting.shift()) && o.until <= Date.now()); offerBox.hidden = !o; offerBox.replaceChildren(); if (!o) return; offer = o;
    const left = h('small', { 'aria-hidden': 'true' }), bar = h('i', { className: 'bar', 'aria-hidden': 'true', style: `animation-duration:${o.ms}ms;animation-delay:${o.until - o.ms - Date.now()}ms` }), tick = () => { const s = Math.ceil((o.until - Date.now()) / 1000); if (s <= 0) return settle(o, 'onLate'); left.textContent = `${s}초`; };
    offerBox.append(...(o.i ? [itemIcon(o.i, 96)] : []), h('p', {}, o.name && h('strong', { textContent: o.name }), h('span', { textContent: o.text || '' })), left, h('div', { className: 'row' }, h('button', { type: 'button', className: 'main', 'data-how': 'onYes' }, h('kbd', { textContent: 'Y' }), o.yes || '받기'), h('button', { type: 'button', 'data-how': 'onNo' }, h('kbd', { textContent: 'N' }), o.no || '괜찮아요')), bar); tick(); if (offer === o) offerT = setInterval(tick, 250);
  }
  function settle(o, how) { if (offer !== o) { const k = waiting.indexOf(o); if (k >= 0) waiting.splice(k, 1); return; } if (how) o[how]?.(); if (offer === o) nextOffer(); }
  addEventListener('keydown', (e) => { if (!offer || e.repeat || away(e)) return; if (e.code === 'KeyY') { e.preventDefault(); settle(offer, 'onYes'); } else if (e.code === 'KeyN') { e.preventDefault(); settle(offer, 'onNo'); } });

  /* 말하기 */
  const talking = (o) => { root.classList.toggle('talking', o); if (o) closeAll(); };
  msg.maxLength = LIMITS.chat; msg.addEventListener('focus', () => talking(true)); msg.addEventListener('blur', () => talking(false));
  for (const t of ['keydown', 'keyup', 'keypress']) msg.addEventListener(t, (e) => { e.stopPropagation(); if (t === 'keydown' && e.key === 'Escape' && !e.isComposing) msg.blur(); });
  // 한글은 마지막 글자를 짜 맞추는 중에 Enter 가 온다. 글자가 다 맞춰진 뒤에 한 번만 보내고, 비운 칸에 그 글자가 되살아나면 지운다
  const range = createRange({ G, msg, pop, tapOn, isTouch });
  let making = false, waitT = 0, sentM = ''; const sayNow = () => { clearTimeout(waitT); waitT = 0; const m = msg.value.trim().slice(0, LIMITS.chat); if (m && !range.ready()) return; sentM = making ? m : ''; msg.value = ''; if (m) on('onChat', m, range.value); if (!isTouch() || !m) msg.blur(); };
  msg.addEventListener('compositionstart', () => { making = true; sentM = ''; }); msg.addEventListener('compositionend', () => { making = false; if (sentM && msg.value && sentM.endsWith(msg.value.trim())) msg.value = ''; sentM = ''; if (waitT) { clearTimeout(waitT); waitT = setTimeout(sayNow); } });
  $('#say').addEventListener('submit', (e) => { e.preventDefault(); if (waitT) return; if (making) waitT = setTimeout(sayNow, 80); else sayNow(); });
  $('#sayGo').addEventListener('mousedown', (e) => e.preventDefault()); // 누르는 순간 자판이 내려가 버튼이 달아나지 않게
  addEventListener('keydown', (e) => {
    if (root.hidden || isOpen() || document.body.classList.contains('entering') || e.isComposing) return;
    if (e.key === 'Escape') { if (pops.some((p) => !p.box.hidden)) closeAll(); else if (conv) endTalk(); else chat.set(false, { key: chat.pane.contains(document.activeElement) }); }
    if (e.key === 'Enter' && !e.repeat && !/^(BUTTON|INPUT|SELECT|TEXTAREA|A)$/.test(document.activeElement?.tagName || '')) { e.preventDefault(); msg.focus(); }
  });

  /* 감정: 내 캐릭터가 실제로 짓는 모습 + 커스텀 도장(이모티콘) + 커스텀 변신(앞/뒤) */
  const poseBox = $('#hPoses'), stampBox = $('#hStamps'), morphBox = $('#hMorphs'); let shown = '', stkMode = 'stamp';
  const modeStampBtn = $('#hStkModeStamp'), modeChatBtn = $('#hStkModeChat');
  const setStkMode = (m) => {
    stkMode = m === 'chat' ? 'chat' : 'stamp';
    modeStampBtn?.setAttribute('aria-pressed', String(stkMode === 'stamp'));
    modeChatBtn?.setAttribute('aria-pressed', String(stkMode === 'chat'));
    renderCustom();
  };
  modeStampBtn?.addEventListener('click', () => { click(); setStkMode('stamp'); });
  modeChatBtn?.addEventListener('click', () => { click(); setStkMode('chat'); });
  const poses = Object.entries(POSES).map(([k, n], i) => { const c = h('canvas', { width: TILE, height: TILE, 'aria-hidden': 'true' }); return { k, c, b: h('button', { type: 'button', onclick: () => { tray.set(false); on('onPose', k); } }, c, i < 10 && h('kbd', { textContent: String((i + 1) % 10), 'aria-hidden': 'true' }), h('span', { textContent: n })) }; });
  poseBox.append(...poses.map((p) => p.b));
  function renderCustom() {
    const stickers = G.custom?.listStickers() || [];
    const morphs = G.custom?.listMorphs() || [];
    // 도장 모드: 기본 도장 + 커스텀 도장 / 채팅 모드: 커스텀 이모티콘 바로 채팅 전송
    if (stkMode === 'chat') {
      stampBox.replaceChildren(
        ...(stickers.length
          ? stickers.map((s) => h('button', {
              type: 'button', className: 'cStk', title: '채팅으로 이모티콘 보내기',
              onclick: () => {
                tray.set(false);
                if (!range.ready()) return;
                on('onChat', s.tok, range.value);
              },
            }, h('img', { src: s.url, alt: '이모티콘' })))
          : [h('p', { className: 'stkEmpty', textContent: '등록된 이모티콘이 없어요. 위의 [+ 관리]에서 이미지를 올려 보세요!' })]),
      );
    } else {
      stampBox.replaceChildren(
        ...Object.entries(EMOTES).map(([k, t]) => h('button', { type: 'button', className: `s-${k}`, textContent: t, onclick: () => { tray.set(false); on('onEmote', k); } })),
        ...stickers.map((s) => h('button', {
          type: 'button', className: 'cStk', title: '커스텀 도장 띄우기',
          onclick: () => { tray.set(false); on('onEmote', s.slot); },
        }, h('img', { src: s.url, alt: '커스텀 도장' }))),
      );
    }
    // 변신 목록 + 변신 중 실시간 크기/시야 조절 슬라이더
    if (morphBox) {
      const activeM = G.custom?.activeMorph;
      const readyM = morphs.filter((m) => m.ready);
      const scaleBar = activeM ? (() => {
        const cur = G.custom.morphScaleOf(activeM);
        const val = h('b', { textContent: `${cur}%` });
        const rng = h('input', {
          type: 'range', min: MORPH_SCALE.min, max: MORPH_SCALE.max, step: 5, value: cur,
          'aria-label': '변신 크기 조절',
          oninput: () => { const v = G.custom.setMorphScale(activeM, rng.value, { live: true }); val.textContent = `${v}%`; },
          onchange: () => { const v = G.custom.setMorphScale(activeM, rng.value); val.textContent = `${v}%`; },
        });
        return h('div', { className: 'morphScaleHud' },
          h('span', { textContent: '크기·시야' }),
          rng,
          val,
        );
      })() : null;
      morphBox.replaceChildren(
        ...(activeM ? [h('button', { type: 'button', className: 'reset', onclick: () => { tray.set(false); G.custom.morphTo(null); } }, icon('undo'), h('span', { textContent: '원래 모습' }))] : []),
        ...readyM.map((m) => h('button', {
          type: 'button', className: m.active ? 'on' : '',
          onclick: () => { tray.set(false); G.custom.morphTo(m.active ? null : m.slot); },
        }, h('img', { src: m.frontUrl || m.backUrl, alt: m.name }), h('span', { textContent: m.scale !== 100 ? `${m.name} ${m.scale}%` : m.name }))),
        h('button', {
          type: 'button',
          onclick: () => { tray.set(false); G.release?.(); G.custom?.openMorphManager(); },
        }, icon('edit'), h('span', { textContent: readyM.length ? '변신 편집' : '변신 추가' })),
        ...(scaleBar ? [scaleBar] : []),
      );
    }
  }
  $('#hStkEdit')?.addEventListener('click', () => { click(); tray.set(false); G.release?.(); G.custom?.openStickerManager(); });
  $('#hMorphEdit')?.addEventListener('click', () => { click(); tray.set(false); G.release?.(); G.custom?.openMorphManager(); });
  const tray = pop($('#emoBtn'), $('#emotes'), () => {
    renderCustom();
    const a = G.me?.avatar; if (!a || shown === `${a.id}${a.version}`) return; shown = `${a.id}${a.version}`; const todo = poses.slice(), mine = shown;
    const step = () => { const p = todo.shift(); if (!p || shown !== mine) return; const g = p.c.getContext('2d'), { img } = a.get(p.k), f = img.isDoll ? img : figure(a, p.k), side = img.isDoll ? 480 : Math.max(f.width, f.height * 0.66), k = TILE / side; g.clearRect(0, 0, TILE, TILE); g.imageSmoothingQuality = 'high'; g.drawImage(f, (TILE - f.width * k) / 2, img.isDoll ? -36 * k : 2, f.width * k, f.height * k); requestAnimationFrame(step); }; step();
  });
  renderCustom();

  /* 터치 조작: 왼쪽 반 아무 곳이나 누르면 손가락 위치로 조이스틱이 이동(플로팅 조이스틱) */
  let movePad = $('#hMove');
  if (!movePad) { movePad = h('div', { id: 'hMove', 'aria-hidden': 'true' }); root.prepend(movePad); }
  const stick = $('#hStick'), nub = $('#hNub');
  stick.style.pointerEvents = 'none';
  let sid = null, stickSt = null, run = false, last = '0,0';
  const move = (x, y, r) => { const k = `${x.toFixed(2)},${y.toFixed(2)}`; if (k !== last) { last = k; on('onMove', +x.toFixed(3), +y.toFixed(3)); } if (r !== run) { run = r; stick.classList.toggle('run', r); on('onRun', r); } };
  const placeStick = (cx, cy, R) => {
    const hr = root.getBoundingClientRect();
    const x = Math.max(hr.left + R + 8, Math.min(hr.right - R - 8, cx));
    const y = Math.max(hr.top + R + 8, Math.min(hr.bottom - R - 8, cy));
    stick.style.left = `${x - hr.left - R}px`;
    stick.style.top = `${y - hr.top - R}px`;
    stick.style.bottom = 'auto';
    return [x, y];
  };
  const steer = (e) => {
    if (!stickSt) return;
    const R = stickSt.R;
    let ox = e.clientX - stickSt.cx, oy = e.clientY - stickSt.cy;
    if (!stickSt.far && Math.hypot(e.clientX - stickSt.sx, e.clientY - stickSt.sy) >= 7) stickSt.far = true;
    const dist = Math.hypot(ox, oy);
    // 엄지를 링 바깥으로 크게 밀면 중심도 손가락을 따라 부드럽게 이동해 방향 전환이 편함
    const pull = R * 1.15;
    if (dist > pull) {
      const shift = (dist - pull) / dist;
      const [nx, ny] = placeStick(stickSt.cx + ox * shift, stickSt.cy + oy * shift, R);
      stickSt.cx = nx; stickSt.cy = ny;
      ox = e.clientX - nx; oy = e.clientY - ny;
    }
    let dx = ox / R, dy = oy / R;
    const d = Math.hypot(dx, dy), k = d > 1 ? 1 / d : 1;
    dx *= k; dy *= k;
    nub.style.transform = `translate(${dx * R * 0.62}px,${dy * R * 0.62}px)`;
    if (d < 0.14) return move(0, 0, false);
    const m = Math.min(1, d / 0.72) / Math.hypot(dx, dy);
    move(dx * m, -dy * m, d > 0.92);
  };
  const drop = (e) => {
    if (sid === null || (e && e.pointerId !== sid)) return;
    const st = stickSt, isUp = e?.type === 'pointerup';
    sid = null; stickSt = null;
    stick.classList.remove('on');
    stick.style.left = ''; stick.style.top = ''; stick.style.bottom = '';
    nub.style.transform = '';
    move(0, 0, false);
    // 드래그 없이 왼쪽 화면을 짧게 탭한 경우엔 오브젝트/사원 클릭으로 전달
    if (isUp && st && !st.far && performance.now() - st.at <= 320) {
      if (handlers.onTap) on('onTap', e.clientX, e.clientY);
      else $('#view')?.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: e.clientX, clientY: e.clientY }));
    }
  };
  const startStick = (e) => {
    if (sid !== null) return;
    e.preventDefault();
    sid = e.pointerId;
    e.currentTarget?.setPointerCapture?.(sid);
    closeAll(); msg.blur();
    const R = (stick.offsetWidth || 100) / 2;
    const [cx, cy] = placeStick(e.clientX, e.clientY, R);
    stickSt = { sx: e.clientX, sy: e.clientY, cx, cy, R, at: performance.now(), far: false };
    stick.classList.add('on');
    nub.style.transform = '';
  };
  for (const el of [movePad, stick]) {
    el.addEventListener('pointerdown', startStick);
    el.addEventListener('pointermove', (e) => { if (e.pointerId === sid) steer(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, drop);
  }
  addEventListener('blur', () => drop());
  const pad = $('#hLook'); let look = null;
  pad.addEventListener('pointerdown', (e) => { closeAll(); msg.blur(); if (look) return; look = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, at: performance.now(), far: false }; pad.setPointerCapture?.(e.pointerId); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId !== look?.id) return; if (!look.far && Math.hypot(e.clientX - look.sx, e.clientY - look.sy) < 8) return; look.far = true; on('onLook', e.clientX - look.x, e.clientY - look.y); look.x = e.clientX; look.y = e.clientY; });
  pad.addEventListener('pointerup', (e) => { if (e.pointerId !== look?.id) return; const l = look; look = null; if (l.far || performance.now() - l.at > 450) return; if (handlers.onTap) on('onTap', e.clientX, e.clientY); else $('#view')?.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: e.clientX, clientY: e.clientY })); });
  pad.addEventListener('pointercancel', (e) => { if (e.pointerId === look?.id) look = null; });
  $('#view')?.addEventListener('pointerdown', () => { closeAll(); msg.blur(); });
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') touch(); }, true); if (coarse) touch(); else setTasksOpen(innerWidth >= 1000);

  // 위에서 반쯤 잘린 줄은 감춘다
  const trimLog = () => { for (const li of $('#chatlog').children) li.classList.toggle('cut', li.offsetTop < 0); }; addEventListener('resize', trimLog); msg.addEventListener('focus', () => requestAnimationFrame(trimLog));

  let curFloor = '1F', curRoom = '로비', curClock = '';
  const syncMenuMeta = () => { const m = $('#hMenuMeta'); if (m) m.textContent = [curFloor, curRoom, curClock].filter(Boolean).join(' · '); };
  let bt = 0; const banner = $('#banner'), bannerKids = (n, bs) => [h('span', { textContent: n }), ...bs.map((b) => h('button', { type: 'button', textContent: b.text, onclick: () => { if (!b.keep) banner.hidden = true; b.onClick?.(); } }))];
  return {
    setFloor(f, name, room) { curFloor = f; curRoom = room || name || ''; $('#hFloor').textContent = f; $('#hFloorName').textContent = name || ''; $('#hRoom').textContent = curRoom; syncMenuMeta(); renderPeople(); },
    // 할 수 있는 일. list = [{id, label, sub?, quiet?}] 가능성 높은 순. 누르면 handlers.onChoose(id)
    setActions,
    // 대상의 화면 좌표와 붙일 쪽(1 오른쪽, -1 왼쪽). x가 null이면 숨긴다. 터치에서는 쓰지 않는다
    placeActions,
    // 말풍선이 비켜 갈 네모들
    blocks: () => blocks(['#hActs']),
    // 대화 창. {name, dept, img, line, replies:[{text, sub?}], onReply(i), onClose()} null이면 닫는다(onClose는 부르지 않는다)
    talk,
    setPeople(l) { people = [...(l || [])]; renderPeople(); },
    // who: 말한 사원 {id, prof}. 가린 사원의 줄은 나오지 않는다
    log(name, text, sys = false, who = null, r = null) {
      const mine = !!who && who.id === G.me?.id; chat.add(sys ? { kind: 'sys', name, text, who: who && { id: who.id, prof: who.prof } } : { kind: 'say', text, who: mine ? self() : { id: who?.id ?? name, name, prof: who?.prof }, jump: mine, range: r }); if (who && !mine && (G.hidden.has(who.id) || !chat.hears(r))) return;
      const stkUrl = !sys && G.custom?.urlOf(text);
      const bodyNode = stkUrl ? h('img', { className: 'chatStk', src: stkUrl, alt: '이모티콘', draggable: false }) : text;
      const l = $('#chatlog'), li = h('li', { className: `${sys ? 'sys' : ''}${chat.open ? ' old' : ''}`.trim() }, r && rangeTag(r), name && h('b', { textContent: name }), bodyNode); l.append(li); setTimeout(() => li.classList.add('old'), 14000); while (l.children.length > 40) l.firstChild.remove(); trimLog();
    },
    refreshCustom: renderCustom,
    // 간부가 대화 창 밖에서 한 말(헤어지는 인사). 기록에만 남는다
    fitLog() { wallsAt = 0; trimLog(); }, said, refreshChat: () => chat.refresh(), chat,
    toast,
    // buttons: [{text, onClick, keep}] 누르면 배너가 닫힌다(keep이면 그대로)
    banner(n, buttons = [], ms = 0) { clearTimeout(bt); banner.hidden = n == null || n === ''; banner.replaceChildren(...(banner.hidden ? [] : bannerKids(n, buttons))); if (ms) bt = setTimeout(() => { banner.hidden = true; }, ms); },
    setView(n) { view = n; wallsAt = 0; const [t, ic, next] = VIEWS[n]; viewBtn.replaceChildren(icon(ic), h('kbd', { textContent: 'V', 'aria-hidden': 'true' })); viewBtn.setAttribute('aria-label', `시점: ${t}. ${next}으로 바꾸기`); viewBtn.dataset.tip = `${next}으로 바꾸기 (V)`; qView.replaceChildren(icon(ic), h('span', { textContent: `${next} 보기` })); },
    setClock(t) { const e = $('#hClock'); if (e.dataset.t === t) return; e.dataset.t = t; curClock = t; syncMenuMeta(); const m = /^(\d\d:\d\d) (.+)$/.exec(t); e.replaceChildren(...(m ? [h('b', { textContent: m[1] }), ' ', h('small', { textContent: m[2] })] : [t])); },
    setTasks(l) {
      l ||= [];
      const done = l.filter((t) => t.done).length;
      if (l.length && done !== doneN) { if (doneN < 0) peek(9000); else if (done > doneN) peek(6000); doneN = done; }
      tasksBtn.parentElement.hidden = !l.length;
      $('#hTasksN').textContent = `${done}/${l.length}`;
      $('#hTasksBar').replaceChildren(...l.map((_, n) => h('i', { className: n < done ? 'on' : '' })));
      const mkItems = () => l.map((t) => h('li', { className: t.done ? 'done' : '' }, icon(t.done ? 'check' : 'todo'), h('span', { textContent: t.text }), t.done && h('i', { textContent: '완료' })));
      tasks.replaceChildren(...mkItems());
      const mt = $('#hMenuTodo');
      if (mt) { mt.hidden = !l.length; $('#hMenuTasksN').textContent = `${done}/${l.length}`; $('#hMenuTasks').replaceChildren(...mkItems()); }
    },
    // 주머니. l: 칸 넷 {i: 물건 값, u: 남은 횟수} 또는 null, n: 손에 든 칸(-1 빈손). 비었으면 상자도 없다
    setBag: (l, n) => bag(l, n),
    // 손에 든 것 하나만 있을 때. i는 ITEM 키, 올린 물건, 예전처럼 이름. u를 비우면 가득 찬 것으로 본다
    setItem(i, u) { const v = typeof i === 'string' && !ITEMS[i] ? Object.keys(ITEMS).find((k) => ITEMS[k] === i) || i : i || null; bag([v ? { i: v, u } : null, ...Array(BAG - 1).fill(null)], v ? 0 : -1); },
    // 건네받기 쪽지. {name, text, onYes, onNo, onLate?, ms, i?: 물건 그림, yes?, no?} null이면 모두 치운다. 돌려받은 함수를 부르면 그 쪽지만 조용히 치운다
    offer(o) { if (!o) { waiting.length = 0; nextOffer(); return () => {}; } const x = { ...o, ms: o.ms || OFFER_MS }; x.until = Date.now() + x.ms; waiting.push(x); if (!offer) nextOffer(); return () => settle(x); },
    // state: 'on' | 'solo' | 'down'
    setOnline(state, count = 1) { const b = $('#hOnline'); b.replaceChildren(icon(NET[state]?.[0] || 'online'), NET[state]?.[1] || `접속 ${count}명`); setNet(state); $('#hMenuBtn').dataset.state = state; $('#hCount').textContent = state === 'on' ? `${count}명` : ''; },
    show(b) { root.hidden = !b; if (b) { const w = $('#boot'); if (w) w.hidden = true; chat.set(!!G.settings?.chat, { save: false }); } else { chat.set(false, { save: false }); chat.clear(); $('#chatlog').replaceChildren(); closeAll(); drop(); look = null; waiting.length = 0; nextOffer(); talk(null); held = false; later = null; setActions([]); } },
    setLocked(b) { root.classList.toggle('locked', !!b); }, wheel, runPicked() { if (!rolledTo || isTouch()) return false; if (conv) { reply(repSel); return true; } const o = acts.find((q) => q.id === sel); if (!o || actBox.hidden) return false; choose(o); return true; }, talkPick: { get on() { return !!conv && !isTouch(); }, roll(d) { const to = Math.max(0, Math.min(reps.children.length - 1, repSel + d)); rolledTo = true; if (to !== repSel && !answered) { repSel = to; markRep(); click(); } } }, menu: { get on() { return !menu.box.hidden; }, set: (o) => menu.set(o) }, closeAll, get popOpen() { return pops.some((p) => !p.box.hidden); },
  };
}
