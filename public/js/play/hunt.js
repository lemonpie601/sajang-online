// 보물찾기: 날마다 새 자리에 숨는 잃어버린 물건 다섯 개. 어디인지는 날짜로 정해지고(spots.js), 주웠는지는 서버가 확인한다.
import { Billboard } from '../actor.js';
import { store } from '../net.js';
import { canEnter, eul } from '../shared.js';
import { kst } from '../time.js';
import { LOST, PICK, PLAN, spotsOf } from './spots.js';

const FLOOR = { '1F': '1층', '2F': '2층', '3F': '3층', RF: '옥상' }, LINE = '#1b1b1d', NUM = ['', '한', '두', '세', '네', '다섯'];

/* 물건 그림: 100x100 칸 */
const CLIP = 'M-7 14V-14A7 7 0 0 1 7 -14V16A10 10 0 0 1 -13 16V-8', KEY = 'M0 -9A9 9 0 1 1 -.1 -9ZM-3 8H3V40H-3ZM3 27H11V33H3ZM3 35H9V40H3Z', GLOVE = 'M34 66V34C34 27 42 27 42 34V20C42 13 51 13 51 20V16C51 9 60 9 60 16V21C60 14 69 14 69 21V30C69 24 77 24 77 30V54C77 60 75 64 73 68Z';
const DRAW = {
  clip(g, k) { for (const [x, y, a, c] of [[33, 36, -0.9, '#c9ccd3'], [66, 33, 0.7, '#f2b632'], [30, 63, 0.35, '#c9ccd3'], [71, 62, -0.45, '#c9ccd3'], [50, 54, 1.5, '#e8e9ed']]) k.at(x, y, a, 1.2, () => { k.l(CLIP, 7, LINE); k.l(CLIP, 3.6, c); }); },
  keys(g, k) { for (const [x, a, c] of [[46, 0.5, '#d8b04a'], [56, -0.35, '#c9ccd3']]) k.at(x, 48, a, 1.08, () => k.p(KEY, c, 2.8, 'evenodd')); k.l('M50 10A16 16 0 1 1 49.9 10Z', 8, LINE); k.l('M50 10A16 16 0 1 1 49.9 10Z', 3.8, '#e8e9ed'); k.at(33, 34, 0.5, 1, () => { k.p('M-8 0L0 -7L8 0V26H-8Z', '#ffffff', 2.8); k.l('M-4 9H4M-4 15H4', 2, '#a9abb3'); }); },
  glove(g, k) { k.p('M34 62C24 58 14 48 12 40C11 33 19 30 23 36C26 41 30 44 35 46Z', '#5f7896'); k.p(GLOVE, '#5f7896'); k.f('M66 30H77V54C77 60 75 64 73 68H62C66 58 67 44 66 30Z', 'rgba(20,20,30,.16)'); k.l('M42 34V42M51 21V40M60 21V40M69 30V42', 2.4); k.p('M31 66H76V90H31Z', '#e8e9ed'); k.l('M39 68V88M47 68V88M55 68V88M63 68V88M70 68V88', 2.2, '#a9abb3'); k.l('M39 36V48', 3.2, 'rgba(255,255,255,.4)'); },
  strap(g, k) { const s = 'M50 50C26 38 18 8 48 7C80 7 76 36 50 50Z'; k.l(s, 10, LINE); k.l(s, 5.4, '#4d5a72'); k.p('M45 46H55V58H45Z', '#c9ccd3', 2.8); k.p('M28 57H72V94H28Z', '#ffffff'); k.f('M28 57H72V64H28Z', '#1b1b1d'); k.p('M34 70H47V87H34Z', '#e1e2e6', 2.2); k.l('M53 74H66M53 82H62', 2.6, '#c3c5cc'); },
  badge(g, k) { const s = 'M50 7L62 35L93 38L70 58L77 88L50 72L23 88L30 58L7 38L38 35Z'; k.p(s, '#f2b632', 5); k.f('M50 11V70L26 84L32 58L11 40L39 37Z', 'rgba(255,255,255,.26)'); k.l('M50 27L56 42L71 43.5L60 53L63.500 67L50 59.500L36.500 67L40 53L29 43.500L44 42Z', 2.4, '#a56f0c'); },
};
function art(kind, px) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = cv.height = px; g.scale(px / 100, px / 100); g.lineJoin = g.lineCap = 'round';
  const l = (d, w = 3.2, col = LINE) => { g.lineWidth = w; g.strokeStyle = col; g.stroke(new Path2D(d)); }, f = (d, col, rule = 'nonzero') => { g.fillStyle = col; g.fill(new Path2D(d), rule); };
  DRAW[kind](g, { l, f, p(d, col, w, rule) { f(d, col, rule); l(d, w); }, at(x, y, a, s, fn) { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); fn(); g.restore(); } }); return cv;
}

export function createHunt(c) {
  const { h, me, net } = c, up = new Map(), arts = new Map(); // up: 지금 층에 세워 둔 물건 {번호: {s, b, x, y, z}}
  let day = null, mask = 0, n = 0, top = [], due = 0, wait = 0, look = 0, spark = 0, floor = null, p = null;
  const has = (s) => (mask >> s.n) & 1, goals = () => (day && me.prof ? spotsOf(day).filter((s) => canEnter(me.prof.rank, s.f)) : []), left = () => goals().filter((s) => !has(s)).length;

  /* ── 세워 두기 ── */
  function clear() { for (const e of up.values()) e.b.dispose(); up.clear(); }
  function stand() {
    if (!me.prof || !c.fl()) return; floor = me.f; const S = c.space(); for (const [k, e] of up) if (e.s.f !== floor || has(e.s)) { e.b.dispose(); up.delete(k); }
    for (const s of goals()) { if (s.f !== floor || has(s) || up.has(s.n)) continue; if (!arts.has(s.k)) arts.set(s.k, art(s.k, 192)); const b = new Billboard(c.scene), x = c.dec(s.x), z = c.dec(s.y), t = S.top(x, z, s.z / 100 + 0.35); b.image(arts.get(s.k), 192 / LOST[s.k][1]); b.u.uT.value = 0; b.show(true); up.set(s.n, { s, b, x, z, y: t >= 0 && Math.abs(t - s.z / 100) < 0.3 ? t : s.z / 100 }); } // 탁자 높이가 조금 바뀌어도 그 위에 선다
  }

  /* ── 오늘의 것 ── */
  function set(m) { const was = day, on = mask; if (m.day !== day) clear(); day = m.day; mask = m.mask; n = m.n || 0; top = m.top || []; if (m.left) due = performance.now() + m.left + 500 + Math.random() * 4000; stand(); draw(); if (was && was !== day && (p || on)) c.toast('새 날이에요. 보물이 새 자리에 숨었어요.', 3600); } // 자정에 모두가 한꺼번에 묻지 않게 조금씩 흩는다
  function take(s) {
    if (performance.now() < wait || has(s)) return; if (!net.solo) { wait = performance.now() + 1200; c.sendNow(); return void c.send({ t: 'hunt', n: s.n, d: day }); }
    mask |= 1 << s.n; store.set({ hunt: { day, mask } }); stand(); got(s);
  }
  function got(s) {
    const all = goals(), k = all.filter(has).length, x = c.dec(s.x), z = c.dec(s.y); c.snd('sparkle', { x, z }); c.marks.burst(x, s.z / 100 + 0.2, z, '★', 7); if (!me.seat && !me.air) c.gest(me, 'bow', 0.6); c.fired('play'); draw();
    if (k < all.length) return c.toast(`${eul(s.name)} 주웠어요. 이제 ${all.length - k}개 남았어요.`, 3200);
    const text = `오늘의 보물 ${NUM[k]} 개를 모두 찾았어요.`; c.toast(text, 4200); c.hud.log('보물찾기', text, true); setTimeout(() => { if (!day || !me.prof) return; c.snd('success'); c.marks.burst(me.pos.x, me.pos.y + 1.5, me.pos.z, '★', 10); open(); }, 700);
  }
  net.on('hunt', (m) => { wait = 0; if (m.no !== undefined) return c.toast('손이 닿지 않아요. 조금 더 다가가 보세요.'); set(m); if (m.got !== undefined) got(spotsOf(day)[m.got]); });

  /* ── 창 ── */
  function row(s) {
    const on = has(s), pic = on ? art(s.k, 112) : h('span', { textContent: '?', 'aria-hidden': 'true' }); if (on) pic.setAttribute('aria-hidden', 'true');
    return h('li', { className: on ? 'on' : '' }, h('i', { className: 'huPic' }, pic), h('div', {}, h('b', {}, FLOOR[s.f], on ? h('em', { textContent: s.name }) : s.f === me.f ? h('small', { textContent: '지금 이 층' }) : ''), h(on ? 's' : 'p', { textContent: s.hint })));
  }
  function body() {
    const all = goals(); if (!all.length) return [h('p', { className: 'plNote', textContent: '오늘의 보물을 불러오고 있어요.' })]; const done = !left(), names = top.filter((t) => !c.hidden.has(t.id)).map((t) => t.name);
    return [
      done ? h('div', { className: 'huDone' }, h('p', {}, h('b', { textContent: '주인을 기다리던 물건을 모두 찾아 주셨어요.' }), h('small', { textContent: '내일은 또 다른 곳에 숨어요.' })), h('i', { className: 'huSeal' }, h('span', { textContent: '분실물 대장' }), h('b', { textContent: '회수 완료' }), h('span', { textContent: day.replaceAll('-', '. ') }))) : h('p', { className: 'plNote', textContent: `누군가 잃어버린 물건 ${NUM[all.length]} 개가 날마다 새 자리에 숨어요. 모두에게 같은 자리예요.` }),
      h('ol', { className: 'huList' }, ...all.map(row)), all.length < PLAN.length ? h('p', { className: 'plNote', textContent: '예비사원은 1층에서 두 개를 찾아요.' }) : '',
      net.solo ? '' : h('div', { className: 'huFirst' }, h('p', {}, h('span', { textContent: '다섯 개를 모두 찾은 사원' }), h('b', { textContent: `${n}명` })), names.length ? h('p', {}, h('span', { textContent: '가장 먼저' }), h('b', { textContent: names.join(', ') })) : ''),
    ].filter(Boolean);
  }
  const title = () => { const k = goals().length; return k ? `보물찾기 ${k - left()}/${k}` : '보물찾기'; };
  function draw() { if (!p) return; p.title(title()); p.set(...body()); }
  function open() { p = c.pane({ key: 'hunt', title: title(), cls: 'plHunt', body: body(), onClose: () => { p = null; } }); }
  const shut = () => { p?.close(true); p = null; };

  // 서버 없이 볼 때에는 이 브라우저에 남긴 것을 읽는다
  function solo() { const today = kst().date; if (today === day) return; const s = store.get().hunt; set({ day: today, mask: s?.day === today && Number.isInteger(s.mask) ? s.mask & 31 : 0 }); }
  return {
    items: [{ id: 'hunt', icon: 'hunt', n: '보물찾기', alone: true, solo: true, d() { const k = goals().length, l = left(); return !k || l === k ? '날마다 새로 숨는 잃어버린 물건' : l ? `오늘 ${k}개 가운데 ${k - l}개를 찾았어요` : '오늘 것은 모두 찾았어요'; }, run: open }],
    state(s) { if (s.hunt) set(s.hunt); },
    find(put) { for (const e of up.values()) if (Math.abs(e.y - me.pos.y) < 1.6) put(e.x, e.z, PICK, { id: `hunt${e.s.n}`, y: e.y + 0.15, label: `${e.s.name} 줍기`, run: () => take(e.s), w: -0.45 }); },
    update(dt) {
      if (!me.prof || !c.fl()) return; if ((look -= dt) <= 0) { look = 1; if (net.solo) solo(); else if (day && performance.now() > due) { due = performance.now() + 30_000; c.send({ t: 'hunt' }); } }
      if (day && floor !== me.f) { stand(); draw(); } if (!up.size) return; let near = null, nd = 6;
      for (const e of up.values()) { e.b.u.tint.value.setRGB(...c.lightAt(e.x, e.z)); e.b.place(e.x, e.y, e.z, c.camera.position.x, c.camera.position.z); const d = Math.hypot(e.x - me.pos.x, e.z - me.pos.z); if (d < nd) { nd = d; near = e; } }
      if ((spark -= dt) > 0 || !near) return; spark = 8; for (const [k, s] of [[0, 0.15], [260, 0.1]]) setTimeout(() => { if (up.get(near.s.n) === near) c.marks.add(near.x + (Math.random() - 0.5) * 0.2, near.y + 0.3, near.z + (Math.random() - 0.5) * 0.12, '★', 0, 0.2, 0, 1.3, s); }, k);
    },
    key(e) { if (e.key !== 'Escape' || !p) return false; c.click(); shut(); return true; },
    reset() { shut(); clear(); day = floor = null; mask = n = due = wait = spark = look = 0; top = []; },
  };
}
