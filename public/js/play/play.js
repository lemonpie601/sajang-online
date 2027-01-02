// 놀거리: 단추(B)와 고르는 판, 게임마다의 작은 창과 진행 줄. 게임 하나는 파일 하나이고 아래 GAMES 에 넣는다.
// 게임(create*(c))이 돌려주는 것: items 판에 나오는 줄 [{id, icon, n, d, near?, run(e)}], state(s) 들어온 직후 서버가 알려 준 것,
//   reset() 연결이 끊김, find(put) 지금 할 수 있는 일, update(dt), 모두 없어도 된다
import { h, isOpen, toast } from '../ui.js';
import { icon } from '../icons.js';
import { POSES } from '../shared.js';
import { store } from '../net.js';
import { createRps } from './rps.js';
import { createLadder } from './ladder.js';
import { createHide } from './hide.js';
import { createOmok } from './omok.js';
import { createStamp } from './stamp.js';
import { createHunt } from './hunt.js';
import { createEscape } from './escape.js';
import { createCatchmind } from './catchmind.js';
import { createPartyGame } from './party_game.js';
import { createLore } from './lore.js';
import { createRace } from './race.js';
import { createBoardGame } from './boardgame.js';

const GAMES = [createBoardGame, createRps, createLadder, createOmok, createHide, createRace, createCatchmind, createPartyGame, createHunt, createStamp, createEscape, createLore];
const MOVES = ['wave', 'clap', 'bow', 'cheer', 'dance'], REACH = 6;
const typing = () => /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
const NO = { far: (n) => `${n} 사원이 멀리 있어요. 가까이에서 다시 해 보세요.`, busy: (n) => `${n} 사원은 지금 다른 판을 하고 있어요.`, often: () => '조금 쉬었다가 다시 물어보세요.', no: (n) => `${n} 사원이 다음에 하자고 했어요.`, late: (n) => `${n} 사원이 대답하지 않았어요.` };

export function createPlay(x) {
  const { G, hud, net, me, people, hidden, audio, marks, fired } = x, root = document.querySelector('#hud'), games = [];
  const snd = (n, o) => audio.play(n, o), click = () => snd('ui_click'), who = (id) => (id === me.id ? me : people.get(id)), nameOf = (id) => who(id)?.prof?.name || '사원';
  const dist = (e) => Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z), here = (max = REACH) => [...people.values()].filter((e) => e.f === me.f && !hidden.has(e.id) && Math.abs(e.pos.y - me.pos.y) < 1.8 && dist(e) <= max).sort((a, b) => dist(a) - dist(b));

  /* 단추와 진행 줄: 왼쪽 위, 오늘의 업무 아래 */
  const btn = h('button', { type: 'button', id: 'plBtn', 'aria-controls': 'plMenu', 'aria-expanded': 'false', onclick: () => { click(); toggle(); } }, icon('play'), h('span', { textContent: '놀거리' }), h('kbd', { textContent: 'B', 'aria-hidden': 'true' })), lines = h('div', { id: 'plLines', 'aria-live': 'polite' }), rows = new Map();
  document.querySelector('.hLeft').append(btn, lines);
  // 진행 줄 하나. text 가 null 이면 치운다. go: {text, run} 오른쪽 단추
  function status(key, text, { sub = '', go = null, hot = false } = {}) {
    let r = rows.get(key); if (text == null) { r?.el.remove(); rows.delete(key); return; }
    if (!r) { const b = h('b'), s = h('small'), g = h('button', { type: 'button', onclick: () => { click(); r.run?.(); } }); r = { el: h('div', { className: 'plLine' }, h('p', {}, b, s), g), b, s, g }; rows.set(key, r); lines.append(r.el); }
    if (r.b.textContent !== text) r.b.textContent = text; if (r.s.textContent !== sub) r.s.textContent = sub; r.s.hidden = !sub; r.run = go?.run; r.g.hidden = !go; if (go && r.g.textContent !== go.text) r.g.textContent = go.text; r.el.classList.toggle('hot', hot);
  }

  /* 작은 창. 게임을 막지 않아서 열어 둔 채 걸을 수 있다. 같은 key 는 하나만 열린다. free 면 1인칭에서도 커서가 나온다 */
  const panes = new Map();
  function pane({ key, title, cls = '', body = [], onClose, free = true }) {
    panes.get(key)?.close(true); const t = h('b', { textContent: title }), box = h('div', { className: 'plBody' }, ...body), el = h('section', { className: `plPane ${cls}`, 'aria-label': title }, h('header', {}, t, h('button', { type: 'button', 'aria-label': '닫기', onclick: () => { click(); p.close(); } }, icon('close'))), box);
    const p = { key, el, body: box, free, title(s) { t.textContent = s; }, set(...kids) { box.replaceChildren(...kids.filter((k) => k != null && k !== false && k !== '')); }, close(quiet) { if (panes.get(key) !== p) return; panes.delete(key); el.remove(); root.classList.toggle('playing', panes.size > 0); if (!quiet) onClose?.(); } };
    panes.set(key, p); menu(false); root.append(el); root.classList.add('playing'); return p;
  }

  /* 판 */
  const box = h('section', { id: 'plMenu', className: 'plPane', 'aria-label': '놀거리', hidden: true }); root.append(box); let picking = null;
  const row = (o, run) => h('button', { type: 'button', className: 'plRow', 'data-id': o.id, disabled: !!o.off, onclick: run }, icon(o.icon), h('span', {}, h('b', { textContent: o.n }), h('small', { textContent: (typeof o.d === 'function' ? o.d() : o.d) || '' })), icon('go'));
  function draw() {
    const head = (t, back) => h('header', {}, back && h('button', { type: 'button', 'aria-label': '뒤로', onclick: () => { click(); picking = null; draw(); } }, icon('back')), h('b', { textContent: t }), h('button', { type: 'button', 'aria-label': '닫기', onclick: () => { click(); menu(false); } }, icon('close')));
    if (picking) { const l = here(); if (!l.length) { picking = null; return draw(); } box.replaceChildren(head(`${picking.n}: 누구와 할까요?`, true), h('div', { className: 'plBody' }, ...l.slice(0, 12).map((e) => h('button', { type: 'button', className: 'plRow', onclick: () => { click(); const p = picking; menu(false); p.run(e); } }, icon('person'), h('span', {}, h('b', { textContent: e.prof.name }), h('small', { textContent: `${Math.max(1, Math.round(dist(e)))}m 앞` })), icon('go'))))); return; }
    const items = games.flatMap((g) => g.items || []), near = here(), pick = (o) => () => { click(); if (net.solo && !o.solo) return toast('혼자 보기 모드에서는 할 수 없어요.'); if (!net.solo && !net.live && !o.solo) return toast('연결된 다음에 할 수 있어요.'); if (!o.near) { menu(false); return o.run(); } const l = here(); if (!l.length) return toast('가까이에 다른 사원이 없어요. 6m 안으로 다가가 보세요.'); if (l.length === 1) { menu(false); return o.run(l[0]); } picking = o; draw(); };
    box.replaceChildren(head('놀거리'), h('div', { className: 'plBody' },
      h('div', { className: 'plMoves' }, ...MOVES.map((k) => h('button', { type: 'button', 'data-pose': k, onclick: () => { menu(false); G.setPose(k); } }, POSES[k])), h('button', { type: 'button', 'data-pose': 'five', onclick: () => { menu(false); five(); } }, '하이파이브')),
      h('h2', {}, '같이', h('small', { textContent: near.length ? `옆에 ${near.length}명` : '옆에 아무도 없어요' })), ...items.filter((o) => !o.alone).map((o) => row(o, pick(o))), h('h2', { textContent: '혼자' }), ...items.filter((o) => o.alone).map((o) => row(o, pick(o))),
      h('label', { className: 'plMute' }, h('input', { type: 'checkbox', checked: muted(), onchange: (e) => { store.set({ noPlay: e.target.checked }); } }), '옆 사원이 한 판 하자고 묻는 창 받지 않기')));
  }
  const muted = () => !!store.get().noPlay;
  function menu(on) { if (box.hidden === !on) return; box.hidden = !on; btn.setAttribute('aria-expanded', String(on)); picking = null; if (on) draw(); }
  const toggle = () => { if (!me.prof || isOpen()) return; menu(box.hidden); };
  function five() { const e = here(3.6)[0]; if (net.solo) return toast('혼자 보기 모드에서는 할 수 없어요.'); if (!e) return toast('손이 닿는 곳에 다른 사원이 없어요.'); G.cheer(e.id, 'five'); }
  const away = (e) => root.hidden || isOpen() || typing() || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || document.body.classList.contains('entering');
  addEventListener('keydown', (e) => {
    if (e.repeat || away(e)) return; if (e.code === 'KeyB' && !G.boards?.on) { e.preventDefault(); click(); return toggle(); }
    if (e.key === 'Escape' && !box.hidden) { e.stopImmediatePropagation(); return menu(false); }
    if (!box.hidden) { const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code), l = m && [...box.querySelectorAll('.plRow,.plMoves button')][+m[1] - 1]; if (m) { e.stopImmediatePropagation(); e.preventDefault(); l?.click(); } return; }
    for (const g of games) if (g.key?.(e)) { e.stopImmediatePropagation(); e.preventDefault(); return; }
  }, true);
  document.querySelector('#view').addEventListener('pointerdown', () => menu(false)); document.querySelector('#hLook').addEventListener('pointerdown', () => menu(false)); document.querySelector('#hMove')?.addEventListener('pointerdown', () => menu(false));

  /* 한 판 하자고 묻기. 가린 사원과 받지 않기로 한 때에는 조용히 사양한다 */
  function asked({ from, ms }, text, say) { const e = people.get(from); if (!e || hidden.has(from) || muted()) return say(false); snd('chat_pop'); return hud.offer({ name: e.prof.name, text, yes: '할래요', no: '다음에', ms: ms - 800, onYes: () => say(true), onNo: () => say(false) }); }
  const refused = (m) => toast((NO[m.why] || NO.late)(nameOf(m.id)));

  /* 머리 위 도장 글자와 잠깐 짓는 동작 */
  const stamp = (id, text, s = 3) => { const e = who(id); if (e) { e.stamp = text; e.stT = s; } }, gest = (e, k, s = 1) => { if (e) e.gest = { k, t: s }; };
  net.on('cheer', ({ id, to, k }) => { if (k !== 'five' || hidden.has(id)) return; for (const e of [who(id), who(to)]) if (e && !e.seat && e.s == null) gest(e, 'five', 0.9); });

  const c = { ...x, h, icon, toast, snd, click, who, nameOf, dist, here, status, pane, asked, refused, stamp, gest, menu, send: (m) => net.send(m), get floor() { return me.f; } };
  for (const make of GAMES) { try { games.push(make(c)); } catch (e) { console.error(e); } }
  const each = (k, ...a) => { for (const g of games) if (g[k]) try { g[k](...a); } catch (e) { if (!g.bad) { g.bad = 1; console.error(e); } } };
  net.on('welcome', () => { each('reset'); net.send({ t: 'pl' }); }); net.on('pl', (m) => each('state', m)); net.on('down', () => each('reset'));
  const hide = games.find((g) => g.fakes);
  const race = games.find((g) => g.isRace);
  return {
    // 물건 숨바꼭질(hide.js) · 의자 레이싱(race.js)이 몸과 할 일과 길을 바꾸는 것
    get body() { return race?.body || hide?.body || null; }, get acts() { return race?.acts || hide?.acts || null; }, solids: () => hide?.solids() || [], movers: () => hide?.movers() || [], poke: (x, y) => !!hide?.poke(x, y), tags: (tag) => hide?.tags(tag),
    // 명함에서 바로 묻기
    ask(id, to) { const e = people.get(to); if (!e) return toast('방금 자리를 떠났어요.'); if (dist(e) > REACH) return toast('조금 더 가까이 가야 해요.'); games.flatMap((g) => g.items || []).find((o) => o.id === id)?.run(e); },
    get open() { return !box.hidden || [...panes.values()].some((p) => p.free) || games.some((g) => g.modalOpen); }, menu, toggle, games, c,
    // 숨바꼭질의 술래라서 CCTV 가 닫혀 있을 시간(초). 술래가 아니면 0
    get seeking() { return games.find((g) => g.seeking)?.seeking || 0; },
    // 가까이에서 춤추거나 손뼉 치는 사원이 있으면 따라 할 수 있다 (공포 모드에서는 생략)
    find(put) { if (!G.horror?.active) for (const e of here(3.2)) if (['dance', 'clap', 'cheer', 'wave', 'bow'].includes(e.pose) && me.pose !== e.pose) { put(e.pos.x, e.pos.z, 2.6, { over: 3.2, turn: 0, id: 'j' + e.id, label: `${e.prof.name} 사원과 같이 ${{ dance: '춤추기', clap: '박수 치기', cheer: '만세 하기', wave: '손 흔들기', bow: '인사하기' }[e.pose]}`, y: 1.25, w: -0.1, run: () => G.setPose(e.pose) }); break; } each('find', put); },
    stopEscape() { each('stopEscape'); },
    update(dt) { for (const e of [me, ...people.values()]) if (e.gest && (e.gest.t -= dt) <= 0) e.gest = null; each('update', dt); },
    reset() { menu(false); for (const p of [...panes.values()]) p.close(true); for (const k of [...rows.keys()]) status(k, null); each('reset'); },
  };
}
