// 사원증 화면: 두 번째 방문부터 이 브라우저에 있는 사원증을 골라 찍고 들어간다. 그동안 뒤에서는 3D 사옥을 짓는다.
// 차례: 고른다 → 사원증이 리더기로 간다 → 불이 켜진다 → 문 두 짝이 열리고 진짜 3D 정문이 보인다
import { signOut, store } from './net.js';
import * as db from './localdb.js';
import { clear as clearPhotos } from './phone/photos.js';
import { finish } from './records.js';
import { Avatar } from './avatar.js';
import { DEPTS } from './shared.js';
import { paperUrl } from './cardtap.js';
import { icon } from './icons.js';
import { copyText } from './inapp.js';
import { badge, close as closeDlg, h, isOpen, open as openDlg, portrait, toast } from './ui.js';
const $ = (s) => document.querySelector(s), STRAIGHT = 'sajang-straight', never = () => new Promise(() => {});
const T = { fly: 440, read: 420, still: 550, doors: 860 };

/* 설정 때문에 다시 열 때처럼 하던 일을 잇는 새로고침은 사원증 화면을 건너뛴다. 한 번만 */
export function again() { try { sessionStorage.setItem(STRAIGHT, store.card); } catch {} location.reload(); return never(); }
export function isAgain() { try { const v = sessionStorage.getItem(STRAIGHT); sessionStorage.removeItem(STRAIGHT); return !!v && v === store.card; } catch { return false; } }

/* host: { recall() 고른 사원을 불러온다, enter(사원) 닫힌 문 뒤에서 사옥에 세운다, opened(찍은 뒤 지난 시간), ready() 3D가 다 됐나, world() 다 될 때까지, register(돌아갈 곳이 있나), login(), sfx(이름), unlock() } */
export function setupGate(host) {
  const root = $('#gate'), list = $('#gCards'), reader = $('#gReader'), sayEl = $('#gSay'), go = $('#gGo'), more = $('#gMore'), out = $('#gOut'), still = matchMedia('(prefers-reduced-motion: reduce)');
  let cards = [], items = new Map(), busy = false, taking = false, skipped = false, wake = null, t0 = 0, stage = '사옥을 짓고 있어요', waiting = false, online = false, turn = 0;
  const api = { on: false, shut: false, hold: '', open, pass: () => pick(cards[0]?.id, true), tap: (id) => pick(id), say: (text) => say(text, 'bad'), served(on) { online = on; more.hidden = !on; for (const i of items.values()) i.tag(); }, stage(text) { stage = text; if (waiting) say(`확인했어요. ${stage}`); } };
  const say = (text, lamp = '') => { sayEl.textContent = text; reader.dataset.lamp = lamp; };
  const ask = () => say(taking ? '뺄 사원증을 골라 주세요' : cards.length > 1 ? '출근할 사원증을 골라 주세요' : '사원증을 찍어 주세요');
  const wait = (ms) => (skipped ? Promise.resolve() : new Promise((ok) => { const id = setTimeout(done, ms); function done() { clearTimeout(id); wake = null; ok(); } wake = done; })), frame = () => new Promise((ok) => requestAnimationFrame(() => ok()));
  const skip = () => { skipped = true; wake?.(); };

  /* 사원증 한 장. 올린 사원증 그림이 있으면 자르거나 덧그리지 않고 그대로, 없으면 이 게임의 카드 */
  function face(p) {
    const url = paperUrl(p, 'photo'), pic = h('span', { className: 'gPhoto' }), doll = () => pic.replaceChildren(portrait(new Avatar(p), 320, 400));
    if (url) pic.append(h('img', { src: url, alt: '', onerror: doll })); else doll();
    return h('span', { className: 'gFace' }, h('span', { className: 'gCo' }, icon('star'), '온라인 사옥'), pic, h('b', { textContent: p.name }), h('span', { className: 'gDept', textContent: p.rank === 'trainee' ? DEPTS.trainee : badge(p) }), h('span', { className: p.no ? 'gNo' : 'gNo none', textContent: p.no || '사번 없음' }));
  }
  function item(c) {
    const p = c.profile, btn = h('button', { type: 'button', className: 'gCard', 'aria-label': `${p.name} 사원증, ${p.rank === 'trainee' ? DEPTS.trainee : badge(p)}`, onclick: () => (taking ? remove(c) : pick(c.id)) }), cap = h('p', { className: 'gCap', 'aria-hidden': 'true' }), li = h('li', {}, btn, cap);
    const fill = (q) => { const url = paperUrl(q, 'card'), plain = () => { btn.replaceChildren(face(q)); cap.replaceChildren(); }; if (!url) return plain(); btn.replaceChildren(h('img', { className: 'gPic', src: url, alt: '', draggable: false, onerror: plain })); cap.replaceChildren(h('b', { textContent: q.name }), h('span', { textContent: q.rank === 'trainee' ? DEPTS.trainee : badge(q) })); };
    const tag = () => { if (online && p.id === 'me' && !li.querySelector('.gOnly')) cap.append(h('span', { className: 'gOnly', textContent: '혼자 둘러보는 사원증' })); }; // 서버가 있어도 이 사원은 이 브라우저에만 있다
    if (p.id === 'me') { const my = turn; db.withSprites(p, c.id).then((q) => { if (my === turn) { fill(q); tag(); } }); } else fill(p); // 서버 없이 만든 사원의 그림은 이 브라우저에서 꺼내 온다
    items.set(c.id, { li, btn, tag }); tag(); return li;
  }
  function render() { turn++; cards = store.list(); items = new Map(); taking = false; list.replaceChildren(...cards.map(item)); go.hidden = cards.length !== 1; mode(); }
  function mode() { root.classList.toggle('taking', taking); out.textContent = taking ? '그만두기' : '사원증 빼기'; out.setAttribute('aria-pressed', String(taking)); ask(); }
  const focus = (id) => { const e = go.hidden ? items.get(id)?.btn || items.values().next().value?.btn : go; e?.focus({ preventScroll: true }); };

  function open({ text = '' } = {}) {
    render(); if (!cards.length) return false; api.on = api.shut = true; busy = waiting = false; root.className = 'dark'; root.hidden = false; document.body.classList.add('entering'); const b = $('#boot'); if (b) b.hidden = true;
    if (text) say(text, 'bad'); list.scrollLeft = 0; focus(cards[0].id); return true;
  }
  function hide() { root.hidden = true; root.className = 'dark'; list.replaceChildren(); items.clear(); api.on = api.shut = busy = waiting = false; document.body.classList.remove('entering'); }

  /* 찍기 */
  // 목록은 옆으로 밀리는 상자라 밖으로 나가면 잘린다. 고른 한 장만 화면에 고정해서 리더기까지 보낸다
  function fly({ li, btn }) {
    const a = btn.getBoundingClientRect(), b = $('#gPad').getBoundingClientRect(); li.style.cssText = `width:${li.offsetWidth}px;height:${li.offsetHeight}px`; btn.style.cssText = `position:fixed;left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px;z-index:3`; void btn.offsetWidth;
    const k = Math.min(1, (b.height * 2.6) / (a.height || 1)); btn.style.transform = `translate(${(b.left + b.width / 2 - a.left - a.width / 2).toFixed(1)}px,${(b.top + b.height * 0.3 - a.top - (a.height * (1 - k)) / 2).toFixed(1)}px) scale(${k.toFixed(3)})`;
  }
  const land = ({ li, btn }) => { btn.style.transform = ''; const id = turn; setTimeout(() => { if (id === turn && !busy) li.style.cssText = btn.style.cssText = ''; }, 460); };
  async function pick(id, quick = false) {
    const it = items.get(id); if (!api.on || busy || !it) return; busy = true; skipped = quick; t0 = performance.now(); host.unlock?.(); const calm = still.matches;
    const fail = (e) => { busy = waiting = false; root.classList.remove('go'); it.li.classList.remove('sel'); land(it); say(e?.message || '들어가지 못했어요. 다시 찍어 주세요.', 'bad'); host.sfx?.('badge_denied'); focus(id); };
    if (!store.use(id)) { if (!store.list().some((c) => c.id === id)) { busy = false; if (!open({ text: '이 브라우저에서 뺀 사원증이에요.' })) { hide(); host.register(false); } return; } return fail(new Error('이 브라우저의 저장 공간이 모자라 사원증을 바꾸지 못했어요.')); }
    const name = cards.find((c) => c.id === id).profile.name, got = host.recall().then((p) => ({ p }), (e) => ({ e })); root.classList.add('go'); it.li.classList.add('sel');
    say('확인하는 중이에요'); if (!calm && !skipped) { host.sfx?.('card_swish'); fly(it); await wait(T.fly); }
    const { p, e } = await got; if (e) return fail(e);
    say(`${p.name || name} 사원, 들어오세요`, 'on'); host.sfx?.('badge_ok'); if (api.hold === 'reader') await never(); await wait(calm ? T.still : T.read);
    if (!host.ready()) { waiting = true; say(`확인했어요. ${stage}`, 'on'); await host.world(); waiting = false; say(`${p.name || name} 사원, 들어오세요`, 'on'); }
    try { host.enter(p); } catch (x) { console.error(x); return fail(new Error('사옥을 여는 데 실패했어요. 새로고침해 주세요.')); }
    api.shut = false; if (!calm && !skipped) { await frame(); await frame(); if (!skipped) { host.sfx?.('elevator_door_open'); root.classList.add('open'); if (api.hold === 'doors') await never(); await wait(T.doors); } }
    hide(); host.opened(performance.now() - t0);
  }

  /* 빼기: 서버의 사원은 그대로 두고 이 브라우저에서만 잊는다. 로그인한 기기면 로그아웃이다. 서버 없이 만든 사원은 여기에만 있으므로 정말로 사라진다 */
  function remove(c) {
    const n = c.profile.name, solo = c.profile.id === 'me', id = c.login, para = (textContent, className = '') => h('p', { className, textContent });
    const copy = async () => { toast(await copyText(c.token) ? '코드를 복사했어요. 다른 사람에게 보내지 마세요.' : '복사하지 못했어요. 브라우저의 클립보드 권한을 확인해 주세요.'); };
    // 로그인한 사원의 기록은 먼저 서버에 마저 올린다. 못 올린 것이 있으면 알리고 한 번 더 묻는다
    let sure = !id; const warn = h('p', { className: 'err', role: 'alert', hidden: true });
    const yes = async (e) => { const b = e.currentTarget; b.disabled = true; if (!sure) { const was = b.textContent; b.textContent = '기록을 올리는 중'; const why = await finish(c.id); if (!b.isConnected) return; if (why) { sure = true; warn.hidden = false; warn.textContent = `${why} 지금 빼면 아직 올리지 못한 기록은 사라져요.`; b.textContent = '그래도 빼기'; b.disabled = false; return; } b.textContent = was; } if (c.token) signOut(c.token); store.drop(c.id); if (solo) await db.clearSprites(c.id); await clearPhotos(c.id); closeDlg(); if (open()) toast(`${n} 사원증을 뺐어요.`); else { hide(); host.register(false); } };
    openDlg('사원증 빼기', [
      para(solo ? `${n} 사원은 이 브라우저에만 저장돼 있어요. 빼면 캐릭터와 올린 그림, 근무일지, 명함첩, 사진첩이 모두 사라지고 되돌릴 수 없어요.` : `${n} 사원증을 이 브라우저에서만 빼요. 퇴사가 아니라서 캐릭터와 올린 그림은 서버에 그대로 있어요.`, 'lead'),
      id && para(`다시 출근할 때는 ${id} 아이디와 비밀번호로 로그인하면 돼요. 근무일지와 명함첩, 사진첩은 서버에 올려 두고 이 브라우저에서만 지워요. 로그인하면 다시 따라와요.`, 'note'),
      !solo && !id && para('다시 출근하려면 이어 하기 코드가 있어야 해요. 코드를 잃어버리면 이 사원으로 다시 들어올 수 없으니 먼저 복사해 두세요. 근무일지와 명함첩, 사진첩은 이 브라우저에만 있어서 함께 사라져요.', 'note'),
      !solo && !id && h('div', { className: 'row' }, h('button', { type: 'button', onclick: copy }, icon('copy'), '이어 하기 코드 복사')),
      warn, h('div', { className: 'row foot' }, h('button', { type: 'button', className: 'main', textContent: '그대로 두기', onclick: closeDlg }), h('button', { type: 'button', textContent: solo ? '모두 지우고 빼기' : id ? '로그아웃하고 빼기' : '이 브라우저에서 빼기', onclick: yes }))], { close: () => { if (api.on && !busy) focus(c.id); } });
  }

  go.addEventListener('click', () => pick(cards[0]?.id));
  out.addEventListener('click', () => { if (busy) return; if (cards.length === 1) return remove(cards[0]); taking = !taking; mode(); });
  $('#gNew').addEventListener('click', () => { if (busy) return; hide(); host.register(true); }); more.addEventListener('click', () => { if (!busy) host.login(); });
  /* 움직이는 동안 아무 데나 누르거나 아무 키나 치면 건너뛴다. 그 키가 게임에 들어가지 않게 여기서 멈춘다 */
  root.addEventListener('pointerdown', () => { if (busy) skip(); });
  addEventListener('keydown', (e) => {
    if (!api.on || isOpen() || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return; const press = e.key === 'Enter' || e.key === ' ' || e.code === 'Space', at = document.activeElement, btns = [...items.values()].map((i) => i.btn), i = btns.indexOf(at), d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (busy) { if (e.key === 'Tab') return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) skip(); return; }
    if (press) { if (e.repeat) return e.preventDefault(); if (at && root.contains(at) && at.tagName === 'BUTTON') return; e.preventDefault(); e.stopImmediatePropagation(); if (!taking) pick(cards[0]?.id); return; }
    if (d && btns.length > 1) { e.preventDefault(); const b = btns[i < 0 ? 0 : (i + d + btns.length) % btns.length]; b.focus({ preventScroll: true }); b.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: still.matches ? 'auto' : 'smooth' }); } else if (e.key === 'Escape' && taking) { taking = false; mode(); }
  }, true);
  api.served(store.list().some((c) => c.token)); return api;
}
