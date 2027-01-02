// 물건 숨바꼭질: 한 층에서 한 판. 숨는 사원은 사옥의 물건으로 변해 자리를 고정하고, 술래는 수상한 물건을 찌른다. 진짜를 찌르면 목숨이 깎인다.
// 술래와 물건을 정하고 맞았는지 보는 것은 서버다(src/play/hide.js). 여기서는 내 물건을 움직이고, 가운데 조준점이 가리키는 것을 찌른다.
// 안 낀 사원에게는 치울 수 있는 진행 줄 하나와, 같은 층이면 놓인 물건이 보인다.
import { canEnter, eul } from '../shared.js';
import { close as shutDialog } from '../ui.js';
import { createFakes } from './fakes.js';
import { ARENAS, FORMS } from './forms.js';
import { groundOf } from './ground.js';

const TAUNT = ['chat_pop', 'emote_joy', 'jump', 'pa_chime'], LIVES = 5, REACH = 2.3, VEIL = 'HIDE', FREE = 30, QUICK = 1.12, TAU = Math.PI * 2;
const RULES = ['숨는 사원은 물건 네 가지 중에 골라 변해요. 40초 안에 자리를 잡고 고정하세요.', '술래는 숨는 동안 물건 자리를 외워요. 그다음 3분 동안 수상한 물건을 찔러요.', '진짜 물건을 찌르면 술래의 목숨이 하나 줄어요. 마지막 30초에는 줄지 않아요.', '잡히면 숨은 쪽에서 구경해요. 45초마다 숨은 물건이 부스럭거리고, 도발을 누르면 술래를 놀리는 소리가 나요.'];
const NO = { often: '숨바꼭질은 2분에 한 번 부를 수 있어요.', late: '지금은 낄 수 없어요. 다음 판에 낄 수 있어요.', full: '자리가 다 찼어요. 다음 판에 낄 수 있어요.', few: '두 명부터 시작할 수 있어요.', far: '조금 더 가까이 가야 해요.', floor: '예비사원은 1층에서 하는 판에만 낄 수 있어요.', door: '문이나 엘리베이터 앞에는 설 수 없어요.', wall: '여기에는 숨을 수 없어요.', away: '다른 층으로 가서 숨바꼭질에서 빠졌어요.' };
const tail = (w) => { const k = (w.charCodeAt(w.length - 1) - 0xac00) % 28; return { eun: w + (k > 0 ? '은' : '는'), ro: w + (k > 0 && k !== 8 ? '으로' : '로') }; }; // 은/는, 으로/로
const floorName = (f) => ({ RF: '옥상', B1: '지하 1층' }[f] || f.replace('F', '층')), clock = (s) => (s < 60 ? `${s}초` : `${Math.floor(s / 60)}분${s % 60 ? ` ${s % 60}초` : ''}`), wrap = (a) => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
// 90도 가까이에서는 딱 맞춰 선다. 진짜 가구는 대개 벽과 나란하다
const square = (a) => { const q = Math.round(a / (Math.PI / 2)) * Math.PI / 2; return Math.abs(wrap(a - q)) < 0.14 ? q : a; };

export function createHide(c) {
  const { G, h, icon, net, me, people } = c, touch = () => document.querySelector('#hud').classList.contains('touch'), fakes = createFakes(c);
  let g = null; // 지금 판 {id, in: 내가 꼈나, ph, f, until, n, then} 끼었으면 {host, who, it: Map(술래→목숨), out: Set}
  let my = null; // 내가 변한 물건 {n, o: 종류, deal, swap, lock, turn: 더 돌린 각도, mesh, k}
  let names = new Map(), list = null; // names {물건 번호: 사원}, 숨은 쪽만 안다. list: 층을 아직 안 열어서 미뤄 둔 물건 목록
  let skip = 0, was = null, row = null, x = null, card = null, rest = 0, t = 0, st = 0, poked = 0, home = null, aimAt = null, view0 = 0, last = null, twin = -1, taunted = 0; // twin: 바로 옆에 있어서 따라 할 수 있는 물건의 종류
  const say = (k, more) => c.send({ t: 'hide', k, ...more }), left = () => Math.max(0, Math.ceil((g.until - Date.now()) / 1000)), role = () => (!g?.in || g.ph === 'open' ? null : g.it.has(me.id) ? 'it' : g.out.has(me.id) ? 'out' : 'hid'), nms = (l) => l.map((id) => c.nameOf(id)).join(', '), hiding = () => g.who.filter((id) => !g.it.has(id) && !g.out.has(id)), formOf = (f, i) => FORMS[f]?.[i]?.[1] || '물건';

  /* 진행 줄. 안 낀 사원은 오른쪽 끝의 단추로 이 판이 끝날 때까지 치워 둔다 */
  function line(text, o) {
    c.status('hide', text, o); if (text == null) { row = null; return; }
    if (!row?.isConnected) { row = document.querySelector('#plLines').lastElementChild; row.append(x = h('button', { type: 'button', className: 'hideX', 'aria-label': '숨바꼭질 알림 치우기', onclick: () => { c.click(); if (g) skip = g.id; line(null); } }, icon('close'))); } x.hidden = !!g?.in;
  }
  function paint() {
    if (!g) return; const s = left(), n = g.in ? g.who.length : g.n, at = floorName(g.f);
    if (!g.in) {
      if (g.id === skip) return; const go = canEnter(me.prof?.rank, g.f) ? { text: '끼기', run: () => say('in') } : null;
      if (g.ph === 'open') line(`${at} 숨바꼭질 모집 ${n}명, ${s}초`, { go }); else if (g.ph === 'hide') line(`${at} 숨바꼭질 숨는 중, ${s}초`, { sub: '아직 낄 수 있어요.', go }); else line(`${at}에서 숨바꼭질 하는 중`, { sub: '다음 판에 낄 수 있어요.' }); return;
    }
    const see = { text: '보기', run: show }, r = role(), hid = g.ph === 'open' ? 0 : hiding().length;
    if (g.ph === 'open') line(`${at} 숨바꼭질 모집 ${n}명, ${s}초`, { go: g.host === me.id && n > 1 ? { text: '바로 시작', run: () => say('go') } : see });
    else if (g.ph === 'hide') line(r === 'it' ? `술래예요, ${s}초` : `숨으세요, ${s}초`, { sub: r === 'it' ? '물건 자리를 외워 두세요. 숨는 사원은 안 보여요.' : `술래: ${nms([...g.it.keys()])}`, go: see, hot: true });
    else line(`${{ it: '찾으세요', hid: '들키지 마세요', out: '구경하는 중' }[r]}, ${clock(s)}`, { sub: `숨은 사원 ${hid}명, 술래 ${g.it.size}명${s <= FREE ? '. 이제 목숨이 줄지 않아요' : ''}`, go: see, hot: r !== 'out' });
    if (card?.live) { card.say.textContent = g.ph === 'open' ? `${n}명 모였어요. ${s}초 뒤에 ${at}에서 시작해요.` : g.ph === 'hide' ? `${s}초 뒤에 찾기 시작해요.` : `${clock(s)} 남았어요.`; card.who.textContent = g.ph === 'open' ? nms(g.who) : `술래: ${nms([...g.it.keys()])}`; if (card.go) card.go.hidden = g.ph !== 'open' || g.host !== me.id || n < 2; }
    if (g.ph === 'hide' && s <= 5 && s !== last) c.snd('ui_click'); last = s; pad();
  }

  /* 작은 창: 부르기 전, 모으는 중과 하는 중, 결과 */
  const shut = () => { card?.close(true); card = null; }, open = (title, body, more = {}) => { shut(); const p = (card = c.pane({ key: 'hide', title, cls: 'plHide', body, onClose: () => { if (card === p) card = null; } })); return Object.assign(p, more); };
  const rules = () => h('ul', { className: 'hideRules' }, ...RULES.map((r) => h('li', { textContent: r }))), btn = (text, run, main) => h('button', { type: 'button', className: main ? 'main' : '', textContent: text, onclick: () => { c.click(); run(); } });
  function setup() {
    const can = ARENAS.filter((f) => canEnter(me.prof.rank, f)); let f = can.includes(me.f) ? me.f : can[0]; const bs = can.map((k) => h('button', { type: 'button', textContent: floorName(k), 'aria-pressed': String(k === f), onclick: () => { c.click(); f = k; for (const [i, b] of bs.entries()) b.setAttribute('aria-pressed', String(can[i] === f)); } }));
    open('물건 숨바꼭질', [h('p', { className: 'plNote', textContent: '접속한 사원 모두에게 알려요. 40초 동안 모으고, 두 명부터 할 수 있어요. 한 판은 한 층에서만 해요.' }), h('div', { className: 'hideFloors', role: 'group', 'aria-label': '할 층' }, ...bs), rules(), h('div', { className: 'plBtns' }, btn('사원 부르기', () => say('open', { f }), true))]);
  }
  function show() { const s = h('p', { className: 'plSay' }), w = h('p', { className: 'plNote hideWho' }), go = btn('바로 시작', () => say('go'), true); open('물건 숨바꼭질', [s, w, rules(), h('div', { className: 'plBtns' }, go, btn('빠지기', off))], { live: true, say: s, who: w, go }); paint(); }
  function off() { if (!g?.in) return shut(); say('off'); skip = g.id; const on = g.ph !== 'open'; g = { id: g.id, ph: g.ph, f: g.f, until: g.until, n: g.who.length - 1, then: 180_000 }; clear(on); line(null); c.toast('숨바꼭질에서 빠졌어요.'); }
  // 판에서 나온다. keep 이면 놓인 물건은 그대로 둔다
  function clear(keep) { shut(); drop(); bar.hidden = pick.hidden = true; root.classList.remove('hiding', 'seeking'); if (view0) { G.setView(view0); view0 = 0; } home = null; names.clear(); if (!keep) { list = null; fakes.open(null); } for (const e of [me, ...people.values()]) if (e.stamp === '술래') e.stT = 0; }

  /* 내 물건 */
  function drop() { if (my?.mesh) fakes.root.remove(my.mesh); my = null; me.disguise = false; fakes.skip = null; }
  function wear(m) {
    const old = my, same = old?.o === m.o && old.mesh; my = { ...m, turn: old?.turn || 0, lock: !!m.lock, mesh: same ? old.mesh : null, k: same ? old.k : null, set: old?.set }; me.disguise = true; fakes.skip = m.n; if (fakes.all.has(m.n)) fakes.cut([m.n]); if (!same && old?.mesh) fakes.root.remove(old.mesh);
    if (old && !same) { c.snd('card_swish'); c.marks.burst(me.pos.x, me.pos.y + 0.6, me.pos.z, '★', 6); if (g.ph === 'seek') c.toast(`${tail(formOf(g.f, m.o)).ro} 바뀌었어요. 다시 고정하세요.`); } body(); cards();
  }
  function body() { if (my && !my.mesh && fakes.floor === me.f && g?.f === me.f) { my.k = fakes.kind(g.f, my.o); my.mesh = fakes.clone(g.f, my.o); fakes.root.add(my.mesh); } }
  const spin = () => square(wrap(G.state.yaw + my.turn));
  function lock(on) {
    if (!my || (on && me.f !== g.f)) return; if (!on) { my.lock = false; c.snd('ui_close'); c.send({ t: 'hidel', on: 0 }); return pad(); }
    const X = c.enc(me.pos.x), Y = c.enc(me.pos.z), q = groundOf(g.f); if (!q.ok(X, Y)) return c.toast(NO.wall); if (q.door(X, Y)) return c.toast(NO.door);
    my.lock = true; my.set = spin(); me.vel.set(0, 0, 0); c.snd('stamp', { gain: 0.5 }); c.send({ t: 'hidel', on: 1, x: X, y: Y, z: Math.max(0, Math.round(me.pos.y * 100)), h: Math.round(my.set * 180 / Math.PI + 360) % 360 }); pad();
  }

  /* 화면 아래의 단추: 숨은 쪽은 고정과 돌리기, 술래는 목숨과 찌르기 */
  const root = document.querySelector('#hud'), kbd = (k) => h('kbd', { textContent: k, 'aria-hidden': 'true' }), pick = h('div', { className: 'hidePick', hidden: true, role: 'group', 'aria-label': '변할 물건 고르기' });
  const bLock = h('button', { type: 'button', className: 'main', onclick: () => lock(!my?.lock) }), bTurn = h('button', { type: 'button', onclick: () => turn() }, '돌리기', kbd('R')), bSwap = h('button', { type: 'button', onclick: () => swap() }, '다른 물건으로', kbd('X')), bTwin = h('button', { type: 'button', className: 'twin', hidden: true, onclick: () => copy() }), bTaunt = h('button', { type: 'button', onclick: () => taunt() }, '도발', kbd('F')), bPoke = h('button', { type: 'button', className: 'main', onclick: () => poke() }, '찌르기', kbd('E')), hearts = h('p', { className: 'hideLives' });
  const bar = h('section', { id: 'hideBar', hidden: true, 'aria-label': '숨바꼭질' }, hearts, h('div', { className: 'hideBtns' }, bLock, bTurn, bTwin, bSwap, bTaunt, bPoke)), dot = h('i', { id: 'hideAim', 'aria-hidden': 'true' }), pen = h('i', { id: 'hidePen', 'aria-hidden': 'true' }); root.append(pick, bar, dot, pen);
  pen.innerHTML = '<svg viewBox="0 0 120 200"><path d="M52 24 60 2l8 22z" fill="#c9ccd3"/><path d="M50 24h20l6 120H44z" fill="#f4f4f6" stroke="#1b1b1d" stroke-width="3"/><path d="M50 24h20l2 30H48z" fill="#1b1b1d"/><path d="M44 144h32l4 56H40z" fill="#1b1b1d"/><path d="M78 60v60" stroke="#c9ccd3" stroke-width="5" stroke-linecap="round"/></svg>';
  const label = (b, text, k) => { if (b.dataset.t !== text) { b.dataset.t = text; b.replaceChildren(text, kbd(k)); } };
  function pad() {
    const r = role(); bar.hidden = !r || r === 'out'; root.classList.toggle('hiding', r === 'hid'); root.classList.toggle('seeking', r === 'it' && g.ph === 'seek'); if (bar.hidden) { pick.hidden = true; return; }
    const hid = r === 'hid'; bLock.hidden = bTurn.hidden = !hid; if (hid) { label(bLock, my?.lock ? '고정 풀기' : '자리 고정', 'E'); bTurn.hidden = !!my?.lock; } bTaunt.hidden = !hid || g.ph !== 'seek'; bTaunt.disabled = Date.now() < taunted; bTwin.hidden = !hid || twin < 0 || !my || my.lock || (g.ph === 'seek' && !(my.swap > 0 || my.deal.length)); if (!bTwin.hidden && bTwin.dataset.t !== String(twin)) { bTwin.dataset.t = twin; bTwin.setAttribute('aria-label', `옆의 ${formOf(g.f, twin)} 따라 하기`); bTwin.replaceChildren(h('b', { textContent: `옆의 ${formOf(g.f, twin)}` }), ' 따라 하기', kbd('G')); } bSwap.hidden = !(hid && g.ph === 'seek' && my?.swap > 0 && !my.deal.length); bPoke.hidden = hid || g.ph !== 'seek'; bPoke.classList.toggle('on', !!aimAt); hearts.hidden = hid;
    if (!hid) { const hp = g.it.get(me.id), k = `${hp}${left() <= FREE && g.ph === 'seek'}`; if (hearts.dataset.k !== k) { hearts.dataset.k = k; hearts.setAttribute('aria-label', `목숨 ${hp}개`); hearts.replaceChildren(...Array.from({ length: LIVES }, (_, i) => h('i', { className: i < hp ? 'on' : '' }))); hearts.classList.toggle('free', k.endsWith('true')); } }
  }
  function cards() {
    const l = my?.deal || [], key = `${g?.f}|${l}|${my?.o}`; pick.hidden = !l.length; if (pick.dataset.k === key) return; pick.dataset.k = key;
    pick.replaceChildren(...l.map((i, n) => { const cv = h('canvas', { width: 132, height: 132 }); setTimeout(() => { if (cv.isConnected && fakes.floor === g?.f) cv.getContext('2d').drawImage(fakes.picture(g.f, i), 0, 0); }, 60 + n * 50); return h('button', { type: 'button', 'aria-pressed': String(i === my.o), onclick: () => wearing(n) }, cv, h('span', { textContent: formOf(g.f, i) }), kbd(n + 1)); }));
  }
  const wearing = (n) => { if (my?.deal[n] === undefined || (my.deal[n] === my.o && g.ph === 'hide')) return; c.click(); c.sendNow(); c.send({ t: 'hidef', i: n }); }, turn = () => { if (!my || my.lock) return; my.turn = wrap(my.turn + Math.PI / 4); c.click(); }, swap = () => { if (!my?.swap) return; c.click(); c.send({ t: 'hidef', k: 'deal' }); };
  const copy = () => { if (bTwin.hidden) return; c.click(); c.sendNow(); c.send({ t: 'hidef', k: 'copy', o: twin }); }, taunt = () => { if (bTaunt.hidden || Date.now() < taunted) return; taunted = Date.now() + 8000; say('taunt'); pad(); setTimeout(pad, 8050); };
  // 바로 옆에 놓인 사옥 물건 가운데 변할 수 있는 것. 지금 내 모습과 같은 것은 뺀다
  function beside() { const fl = c.fl(); if (!my || my.lock || fl?.f !== g.f || me.f !== g.f) return -1; let best = -1, d = 2.2; for (const p of fl.placed) { const q = Math.hypot(p.x - me.pos.x, p.z - me.pos.z); if (q >= d || Math.abs(p.y - me.pos.y) > 1) continue; const i = FORMS[g.f].findIndex(([name, , m]) => name === p.name && Object.entries(m).every(([a, v]) => p.o[a] === v)); if (i >= 0 && i !== my.o) { d = q; best = i; } } return best; }

  /* 판의 진행 */
  // 그 층으로 간다. 다른 층에 있거나, 엘리베이터나 계단처럼 숨바꼭질을 하지 않는 자리에 있으면 복도로 옮긴다
  function gather() {
    shutDialog(); G.boards?.stop?.(); G.release(); if (me.seat) G.stand(true); const q = groundOf(g.f); if (me.f === g.f && !c.inCab?.() && q.ok(c.enc(me.pos.x), c.enc(me.pos.z))) return arrive();
    const mix = [...me.id].reduce((a, b) => (a * 31 + b.charCodeAt(0)) >>> 0, 7), spots = q.spawn.slice(0, 40); me.vel.set(0, 0, 0); me.air = false; const go = (i) => { const [X, Y] = spots[(mix + i * 7) % spots.length]; me.pos.set(c.dec(X), 0, c.dec(Y)); }; go(0); G.go(g.f);
    for (let i = 0; i < 20; i++) { const p = me.pos.clone(); c.space().push(p, 0.3); if (Math.hypot(p.x - me.pos.x, p.z - me.pos.z) < 0.05) break; go(i + 1); } c.sendNow(); arrive();
  }
  function arrive() { home = me.pos.clone(); fakes.open(me.f); if (list) { fakes.set(list, true); list = null; } body(); cards(); }
  function mine(m) {
    const old = g?.in && g.id === m.g ? g : null, r0 = old ? role() : null; g = { id: m.g, in: true, ph: m.ph, f: m.f, until: Date.now() + m.ms, host: m.host, who: m.who, it: new Map(m.it), out: new Set(m.out) }; const r = role(); was = null;
    if (m.ph === 'open') { G.prepare(g.f); if (!old) { c.snd('ui_open'); show(); } return sum(); }
    if (r !== r0) { // 맡은 일이 정해졌거나 바뀌었다
      shut(); if (!view0) view0 = G.state.view; if (r !== 'hid') drop(); G.setView(r === 'it' ? 1 : 3); if (!r0) gather();
      if (r === 'it') { c.snd('emote_surprise'); c.toast(g.ph === 'hide' ? '술래가 됐어요! 40초 동안 돌아다니며 물건 자리를 외워 두세요.' : r0 ? '술래가 빠져서 새 술래로 뽑혔어요.' : '술래예요. 수상한 물건을 찔러 보세요.', 5000); } else if (r === 'hid') { c.snd('ui_open'); c.toast('물건으로 변했어요! 골라서 자리를 잡고 고정하세요.', 5000); }
    }
    if (m.ph === 'seek' && old?.ph === 'hide') { shut(); c.snd('pa_chime', { gain: 0.7 }); c.toast(r === 'it' ? '이제 찾으세요! 수상한 물건을 찔러 보세요.' : my?.lock ? '술래가 찾기 시작했어요.' : '술래가 찾기 시작했어요. 얼른 고정하세요!', 4000); }
    sum();
  }
  const sum = () => { st = 9; paint(); };
  function other(m) { if (g?.in) clear(true); g = { id: m.g, ph: m.ph, f: m.f, until: Date.now() + m.ms, n: m.n, then: m.then || 0 }; paint(); }
  function got(m) {
    if (!g?.in) return; g.out.add(m.id); if (g.it.has(m.by)) g.it.set(m.by, m.hp); g.until = Date.now() + m.ms; const a = c.nameOf(m.by), b = c.nameOf(m.id), o = formOf(g.f, m.o); c.hud.log('숨바꼭질', `${a} 사원이 ${eul(o)} 찔러 ${b} 사원을 찾았어요.`, true);
    if (m.id === me.id) { const p = me.pos; drop(); cards(); c.marks.burst(p.x, p.y + 1, p.z, '★', 10); c.snd('emote_surprise'); c.toast(`${a} 사원에게 들켰어요! 이제 구경하세요. 술래에게는 안 보여요.`, 5000); } else if (m.by === me.id) { c.snd('success'); c.toast(`${tail(o).eun} ${b} 사원이었어요! 목숨도 하나 돌아왔어요.`); } else c.snd('chat_pop');
    sum();
  }
  function miss(m) {
    if (!g?.in) return; const mineToo = m.id === me.id; if (m.hp > 0) g.it.set(m.id, m.hp); else { g.it.delete(m.id); g.out.add(m.id); }
    if (mineToo) { c.snd('elevator_denied', { gain: 0.5 }); bar.classList.remove('hurt'); void bar.offsetWidth; bar.classList.add('hurt'); if (m.hp > 0) c.toast(m.free ? '진짜 물건이었어요.' : `진짜 물건이었어요. 목숨이 ${m.hp}개 남았어요.`, 2200); else { c.toast('목숨을 다 썼어요. 이제 숨은 쪽에서 구경하세요.', 5000); G.setView(3); } } else if (m.hp <= 0) c.hud.log('숨바꼭질', `${c.nameOf(m.id)} 술래가 목숨을 다 썼어요.`, true); else if (role() !== 'it') c.snd('ui_click', { gain: 0.5 });
    sum();
  }
  function end(m) {
    const old = g; g = null; clear(); line(null); if (!old?.in || !m.why) return; if (m.ph === 'open') { c.snd('ui_close'); return c.toast('같이 할 사원이 없어서 접었어요.'); }
    const hid = m.win.some(([id]) => id === me.id), it = m.got.some(([id]) => id === me.id), won = m.why === 'all' ? it : m.why !== 'few' && !it, text = { all: '술래가 모두 찾았어요!', time: `${m.win.length}명이 끝까지 숨었어요!`, dead: '술래가 목숨을 다 썼어요. 숨은 쪽이 이겼어요!', few: '남은 사원이 모자라서 끝났어요.' }[m.why], again = btn('한 판 더', () => say('open', { f: old.f }), true); rest = Date.now() + m.rest;
    open('숨바꼭질 결과', [h('p', { className: 'plSay big', textContent: hid ? '끝까지 들키지 않았어요!' : text }), m.win.length > 0 && h('h2', { textContent: '끝까지 숨은 사원' }), m.win.length > 0 && h('p', { className: 'hideWho', textContent: m.win.map(([id, o]) => `${c.nameOf(id)}(${formOf(old.f, o)})`).join(', ') }), m.got.length > 0 && h('h2', { textContent: '술래가 찾은 사원 수' }), m.got.length > 0 && h('ol', { className: 'hideGot' }, ...m.got.map(([id, n]) => h('li', { className: id === me.id ? 'me' : '' }, h('span', { textContent: c.nameOf(id) }), h('b', { textContent: `${n}명` })))), h('div', { className: 'plBtns' }, again, btn('닫기', shut))].filter(Boolean), { again }); wait();
    c.snd(won ? 'success' : 'clap'); c.hud.log('숨바꼭질', text, true); c.fired(won ? 'win' : 'play');
  }
  // 판이 끝나고 잠깐 쉬는 동안에는 '한 판 더' 를 누를 수 없다
  function wait() { const b = card?.again; if (!b) return; const s = Math.ceil((rest - Date.now()) / 1000); b.disabled = s > 0; b.textContent = s > 0 ? `${s}초 뒤에 한 판 더` : '한 판 더'; if (s <= 0) card.again = null; }

  /* 찌르기: 조준점에서 나간 선이 처음 닿는 것. 벽에 막히면 아무것도 아니다 */
  function look(sx = 0, sy = 0) {
    const cam = c.camera, o = cam.position, d = o.clone().set(sx, sy, 0.5).unproject(cam).sub(o).normalize(), eye = { x: me.pos.x, y: me.pos.y + 1.4, z: me.pos.z }, from = Math.max(0, (eye.x - o.x) * d.x + (eye.y - o.y) * d.y + (eye.z - o.z) * d.z), L = from + REACH + 1.4, ex = o.x + d.x * L, ez = o.z + d.z * L; let best = null, bt = L;
    for (const q of c.space().near(Math.min(o.x, ex) - 0.2, Math.min(o.z, ez) - 0.2, Math.max(o.x, ex) + 0.2, Math.max(o.z, ez) + 0.2)) {
      const wall = q.wall || q.h > 2.6, pad = wall ? 0 : q.hw < 0.3 && q.hd < 0.3 ? 0.14 : 0.05, ox = o.x - q.x, oz = o.z - q.z, u = ox * q.cs - oz * q.sn, v = ox * q.sn + oz * q.cs, du = d.x * q.cs - d.z * q.sn, dv = d.x * q.sn + d.z * q.cs, y1 = q.fake || !wall ? q.top + 0.1 : q.top; let a = from, b = bt, ok = true;
      for (const [p, s, lo, hi] of [[u, du, -q.hw - pad, q.hw + pad], [v, dv, -q.hd - pad, q.hd + pad], [o.y, d.y, Math.max(q.y0, -1), y1]]) { if (Math.abs(s) < 1e-9) { if (p < lo || p > hi) { ok = false; break; } } else { let m = (lo - p) / s, n = (hi - p) / s; if (m > n) [m, n] = [n, m]; if (m > a) a = m; if (n < b) b = n; if (a > b) { ok = false; break; } } } if (ok && a < bt) { bt = a; best = { q, wall }; }
    }
    if (!best || best.wall) return null; const p = { x: o.x + d.x * bt, y: o.y + d.y * bt, z: o.z + d.z * bt }; return Math.hypot(p.x - eye.x, p.z - eye.z) > REACH ? null : { ...p, n: best.q.fake || 0 };
  }
  function poke(sx, sy) {
    if (role() !== 'it' || g.ph !== 'seek') return false; const now = performance.now(); if (now - poked < 560) return true; poked = now; const to = look(sx, sy); pen.classList.remove('go'); void pen.offsetWidth; pen.classList.add('go'); c.gest(me, 'five', 0.35); c.snd('card_swish', { gain: 0.5 }); if (!to) { c.snd('ui_click', { gain: 0.4 }); return true; }
    c.marks.burst(to.x, to.y, to.z, '★', 3); c.sendNow(); c.send({ t: 'hidec', ...(to.n ? { n: to.n } : { o: 1 }) }); return true;
  }

  /* 서버가 알려 주는 물건 */
  function put(m) {
    if (m.jab) { const e = people.get(m.jab); if (e && e.f === me.f) { c.gest(e, 'five', 0.35); c.snd('card_swish', { x: e.pos.x, z: e.pos.z, gain: 0.6 }); } return; }
    if (m.tau) { const [X, Y, Z, n] = m.tau, px = c.dec(X), pz = c.dec(Y); if (me.f !== m.f) return; c.snd(TAUNT[n] || TAUNT[0], { x: px, z: pz, gain: 0.9 }); c.marks.burst(px, Z / 100 + 0.9, pz, '♪', 4); return; }
    if (m.who) { names = new Map(m.who); return; }
    if (m.rus) { for (const [X, Y] of m.rus) { const px = c.dec(X), pz = c.dec(Y), d = Math.hypot(px - me.pos.x, pz - me.pos.z); if (me.f !== m.f || d > 14) continue; c.snd('plastic_rustle', { x: px, z: pz, gain: 0.9 }); if (d < 9) c.marks.float(px, 0.9, pz, '♪'); } if (role() === 'it') c.toast('어디선가 부스럭 소리가 났어요.', 2000); return; }
    if (m.all) { if (me.f !== m.f || !c.fl()) { list = m.l; return; } fakes.open(m.f); fakes.set(m.l, true); body(); return; }
    if (fakes.floor !== m.f) { if (list && m.l) list.push(...m.l); if (list && m.x) list = list.filter((q) => !m.x.includes(q[0])); if (list && m.m) for (const q of m.m) { const e = list.find((k) => k[0] === q[0]); if (e) [, e[2], e[3], e[4], e[5]] = q; } return; }
    if (m.x) for (const e of fakes.cut(m.x)) if (me.f === m.f) { c.marks.burst(e.pos.x, e.pos.y + 0.7, e.pos.z, '★', m.pop ? 10 : 5); if (m.pop) c.snd('sparkle', { x: e.pos.x, z: e.pos.z }); } if (m.l) fakes.set(m.l); if (m.m) fakes.move(m.m);
  }
  net.on('hidep', put);
  net.on('hide', (m) => {
    if (m.k === 'me') mine(m); else if (m.k === 'you') { if (g?.in) { wear(m); pad(); } } else if (m.k === 'on') other(m); else if (m.k === 'got') got(m); else if (m.k === 'miss') miss(m); else if (m.k === 'end') end(m); else if (m.k === 'at') { if (g?.in) { g.until = Date.now() + m.ms; paint(); } }
    else if (m.k === 'no') { if (/^(door|wall)$/.test(m.why) && my) { my.lock = false; pad(); } if (m.why === 'away' && g?.in) { clear(true); g = { id: g.id, ph: g.ph, f: g.f, until: g.until, n: g.who.length - 1, then: 180_000 }; paint(); } c.snd(m.why === 'far' ? 'ui_click' : 'door_locked', { gain: 0.6 }); c.toast(m.why === 'rest' ? `조금 전에 끝났어요. ${Math.max(1, Math.ceil(m.ms / 1000))}초 뒤에 부를 수 있어요.` : NO[m.why] || NO.late); }
  });

  /* game.js 가 묻는 것 */
  const shape = { // 변한 동안의 몸. 물건의 긴 쪽을 따라 몇 번 밀어 벽에 나란히 붙을 수 있게 한다
    get held() { return !!my?.lock; }, k: QUICK,
    push(space) { const q = FORMS[g.f][my.o], w = q[3] / 2, d = q[4] / 2, r = Math.max(0.1, Math.min(w, d)), run = Math.max(0, Math.max(w, d) - r), a = spin() + (w >= d ? 0 : Math.PI / 2), ux = Math.cos(a), uz = -Math.sin(a), tall = q[5]; for (let n = 0; n < 2; n++) for (const s of run > 0.05 ? [0, -run, run] : [0]) { const p = { x: me.pos.x + ux * s, y: me.pos.y, z: me.pos.z + uz * s }, x0 = p.x, z0 = p.z; if (space.push(p, r, tall)) { me.pos.x += p.x - x0; me.pos.z += p.z - z0; } } },
  };
  return {
    // 술래인 동안 CCTV 가 닫혀 있을 시간(초). 술래가 아니면 0. 숨는 동안이면 찾는 3분을 더한다
    get seeking() { return role() === 'it' ? left() + (g.ph === 'hide' ? 180 : 0) || 1 : 0; },
    get body() { return my ? shape : null; }, get acts() { return role() ? [] : null; }, solids: () => { if (!fakes.floor) return []; const q = groundOf(fakes.floor); return fakes.solids((p) => q.door(c.enc(p.x), c.enc(p.z))); }, movers: () => fakes.movers(), poke, fakes,
    tags(tag) { if (!names.size || fakes.floor !== me.f || (role() !== 'hid' && role() !== 'out')) return; for (const e of fakes.all.values()) { const id = names.get(e.n); if (id && id !== me.id) tag('hd' + e.n, e.pos.x, e.pos.y + e.k.form[5] + 0.12, e.pos.z, c.nameOf(id), ''); } },
    items: [{ id: 'hide', icon: 'seek', n: '물건 숨바꼭질', d: () => (!g ? '사옥 물건으로 변해서 숨기' : g.in ? '지금 하고 있어요' : g.ph === 'seek' ? '하는 중이에요. 다음 판에 낄 수 있어요' : `${floorName(g.f)}에 ${g.n}명이 모였어요`), run() { if (g?.in) show(); else if (!g) setup(); else if (g.ph === 'seek') c.toast(NO.late); else say('in'); } }],
    state(s) { const m = s.hide; if (was === me.id && m?.k !== 'me') c.toast('연결이 끊긴 사이에 숨바꼭질에서 빠졌어요.'); was = null; if (!m) return; if (m.p) names = new Map(m.p); if (m.l) put({ f: m.f, all: 1, l: m.l }); if (m.k === 'me') { mine(m); if (m.you) { wear(m.you); pad(); } } else other(m); },
    reset() { if (g?.in) was = me.id; g = null; clear(); line(null); },
    key(e) {
      const r = role(); if (!r) return false; const k = e.code; if (r === 'hid') { if (k === 'KeyE') lock(!my?.lock); else if (k === 'KeyR') turn(); else if (k === 'KeyF') taunt(); else if (k === 'KeyG') copy(); else if (k === 'KeyX') { if (!bSwap.hidden) swap(); } else if (k === 'KeyV') c.toast('변한 동안에는 물건이 보이게 뒤에서 봐요.'); else { const m = /^(?:Digit|Numpad)([1-4])$/.exec(k); if (!m || pick.hidden) return false; wearing(+m[1] - 1); } return true; }
      if (r === 'it' && (k === 'KeyE' || k === 'KeyF')) { if (g.ph === 'seek') poke(); return true; } return false;
    },
    update(dt) {
      if (g && g.ph !== 'open' && c.fl()) { // 그 층에 들어왔거나 나갔다
        if (me.f === g.f && fakes.floor !== me.f && list) { fakes.open(me.f); fakes.set(list, true); list = null; body(); } else if (me.f !== g.f && fakes.floor && !g.in) fakes.open(null);
      }
      fakes.update(dt); const r = role();
      if (r && me.f === g.f) { const q = groundOf(g.f); home ||= me.pos.clone(); if (q.ok(c.enc(me.pos.x), c.enc(me.pos.z))) home.copy(me.pos); else if (q.ok(c.enc(me.pos.x), c.enc(home.z))) me.pos.z = home.z; else if (q.ok(c.enc(home.x), c.enc(me.pos.z))) me.pos.x = home.x; else { me.pos.x = home.x; me.pos.z = home.z; } } // 하는 자리 밖(계단, 엘리베이터)으로는 못 나간다
      if (my?.mesh) { const a = my.lock ? my.set ?? (my.set = spin()) : spin(); me.spin = a; my.mesh.position.copy(me.pos); my.mesh.rotation.y = a; }
      if ((t += dt) < 0.12) return; const d = t; t = 0; if (my) { const i = beside(); if (i !== twin) { twin = i; pad(); } } if (r === 'it' && g.ph === 'seek') { const a = look(); if (!a !== !aimAt) { aimAt = a; dot.classList.toggle('on', !!a); pad(); } else aimAt = a; }
      if ((st += d) < 0.25) return; const e = st; st = 0; wait(); if (!g) return; const over = Date.now() - g.until;
      if (!g.in && over > 0) { if (g.ph === 'hide') { g.ph = 'seek'; g.until += g.then; } else if (over > 8000) { g = null; fakes.open(null); return line(null); } } // 끝났다는 소식을 놓쳐도 줄이 남지 않게
      if (g.in && g.ph !== 'open' && (g.mark = (g.mark || 0) + e) >= 2) { g.mark = 0; for (const id of g.it.keys()) { const p = c.who(id); if (p && p !== me && p.f === me.f && !c.hidden.has(id) && !(p.stT > 0 && p.stamp !== '술래')) c.stamp(id, '술래', 3); } }
      paint();
    },
  };
}
