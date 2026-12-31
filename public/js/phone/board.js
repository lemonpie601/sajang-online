// 사내게시판: 위에 회사 공지와 공식 채널, 아래에 사원들이 쓴 글. 글은 ../posts.js 가 들고 있고 여기서는 그리기만 한다.
// arg 가 없으면 목록, { id } 글 하나, { write: 1 } 글쓰기. 넓은 컴퓨터 화면에서는 왼쪽에 목록, 오른쪽에 글이나 글쓰기를 같이 둔다
import { badge, h, toast } from '../ui.js';
import { icon } from '../icons.js';
import { kst } from '../time.js';
import { LIMITS } from '../shared.js';
import { NOTICES } from '../notices.js';
import { LINES, size, tidyBody, tidyTitle } from '../posts.js';
import { channels, notices } from './notice.js';

const WIDE = '(min-width:900px),(min-width:760px) and (max-height:520px)'; // 두 단이 들어가는 너비(눕힌 폰은 메뉴가 위로 가서 조금 좁아도 된다)
const PINNED = 3; // 목록 위에 붙여 두는 공지 수. 나머지는 회사 공지에서 본다
const REASONS = ['욕설이나 괴롭힘', '부적절한 글', '다른 사람 사칭', '광고나 도배'];
let n = 0; // 입력칸마다 다른 id
const blank = (ic, title, text, ...more) => h('div', { className: 'blank' }, icon(ic), h('strong', { textContent: title }), h('p', { textContent: text }), ...more);
const button = (ic, text, onclick, className = '') => h('button', { type: 'button', className, onclick }, icon(ic), h('span', { textContent: text }));
// 목록에는 짧게(오늘은 시각, 아니면 날짜), 글에는 다 적는다
function when(at, long) { const k = kst(at), now = kst(), [, mo, d] = k.date.split('-').map(Number), y = k.y === now.y ? '' : k.y; return long ? `${y && `${y}년 `}${mo}월 ${d}일 ${k.hm}` : k.date === now.date ? k.hm : `${y && `${y}.`}${mo}.${d}`; }
const time = (at, long) => h('time', { dateTime: new Date(at).toISOString(), textContent: when(at, long) });

/* ── 목록 ── picked(): 오른쪽에 펴 둔 글의 번호, bar: 제목 줄에 글쓰기 단추를 둔다(컴퓨터) */
function listing({ G, go }, { pick, write, picked = () => 0, bar = false }) {
  const P = G.posts, rows = new Map(), ul = h('ul', { className: 'dvList' }), say = h('p', { className: 'ptSay', role: 'status' }), hole = h('div'), more = h('button', { type: 'button', onclick: () => P.older() });
  const pen = bar && P.canWrite && button('edit', '글쓰기', write);
  const el = h('div', { className: 'ptAll' },
    h('div', { className: 'ptPin' }, notices(PINNED), NOTICES.length > PINNED && button('go', `지난 공지 ${NOTICES.length - PINNED}개 더 보기`, () => go('notice'), 'quiet'), channels()),
    h('div', { className: 'ptHead' }, h('h3', { textContent: '사원들이 쓴 글' }), pen), !P.canWrite && h('p', { className: 'note', textContent: '글은 정식사원만 쓸 수 있어요.' }), say, ul, hole, h('div', { className: 'ptMore' }, more));
  function row({ id, at }) {
    const title = h('b'), who = h('small'), press = h('button', { type: 'button', onclick: () => pick(id) }, h('span', { className: 't' }, title, who), h('span', { className: 's' }, time(at))), li = h('li', {}, press); li.dataset.id = id;
    return { li, paint(p) { title.replaceChildren(...(P.fresh.has(id) ? [icon('star'), h('span', { className: 'vh', textContent: '새 글 ' })] : []), p.k); who.textContent = `${badge(p)} ${p.name}`; press.setAttribute('aria-current', String(picked() === id)); } };
  }
  let shown = ''; // 빈 자리에 지금 그려 둔 것. 같으면 다시 그리지 않는다
  function draw() {
    P.look(); const l = P.list, ids = new Set(l.map((p) => p.id)), box = el.closest('.ptCol,.dvView'), top = box?.getBoundingClientRect().top;
    // 위에 새 글이 끼어도 보고 있던 줄은 제자리에 둔다: 보이는 첫 줄이 밀린 만큼 같이 내린다
    const keep = box && [...ul.children].find((li) => ids.has(+li.dataset.id) && li.getBoundingClientRect().bottom > top), y = keep?.getBoundingClientRect().top;
    for (const [id, { li }] of rows) if (!ids.has(id)) { li.remove(); rows.delete(id); }
    l.forEach((p, i) => { if (!rows.has(p.id)) rows.set(p.id, row(p)); const { li, paint } = rows.get(p.id); if (ul.children[i] !== li) ul.insertBefore(li, ul.children[i] || null); paint(p); });
    const s = P.state, wait = s === 'loading' || s === 'idle';
    say.textContent = G.net.solo ? '혼자 보기라서 글이 이 브라우저에만 저장돼요.' : !l.length ? '' : s === 'offline' ? '연결이 끊겨 있어요. 이어지면 새 글을 다시 가져와요.' : s === 'error' ? '새 글을 가져오지 못했어요.' : ''; say.hidden = !say.textContent;
    const now = l.length ? (s === 'error' ? 'again' : '') : wait ? 'wait' : s === 'ready' && P.more ? '' : s;
    if (now !== shown) { shown = now; const retry = () => button('undo', '다시 가져오기', () => P.load()); hole.replaceChildren(...{ '': [], again: [retry()], wait: [h('p', { className: 'dvWait', role: 'status', textContent: '글을 가져오는 중이에요' })], ready: [blank('board', '아직 올라온 글이 없어요', P.canWrite ? '첫 글을 써 보세요.' : '글이 올라오면 여기에서 볼 수 있어요.')], offline: [blank('alone', '연결이 끊겨 있어요', '이어지면 글을 다시 가져올게요.')], error: [blank('warn', '글을 가져오지 못했어요', '잠시 뒤에 다시 눌러 주세요.', retry())] }[now]); }
    more.hidden = !P.more || wait; more.disabled = P.tail === 'loading'; more.textContent = P.tail === 'loading' ? '가져오는 중이에요' : P.tail === 'error' ? '가져오지 못했어요. 다시 누르기' : '더 보기';
    if (pen) pen.lastChild.textContent = P.draft.k || P.draft.m ? '이어 쓰기' : '글쓰기';
    if (keep) box.scrollTop += keep.getBoundingClientRect().top - y;
  }
  draw(); return { el, draw, reveal: (id) => rows.get(id)?.li.scrollIntoView({ block: 'nearest' }) };
}

/* ── 글 하나 ── gone(): 지웠거나 가려서 더 볼 것이 없다 */
function reading({ G, sfx }, id, gone) {
  const P = G.posts, el = h('article', { className: 'ptRead' }), who = h('b'), team = h('span'), acts = h('div', { className: 'ptDo' }); let shown = '', leaving = false, timer = 0; P.fresh.delete(id);
  function draw() {
    if (leaving) return; const p = P.find(id), now = p ? 'post' : P.state === 'loading' || P.state === 'idle' ? 'wait' : 'gone'; if (p) { who.textContent = p.name; team.textContent = badge(p); }
    if (now === shown) return; shown = now;
    if (now === 'wait') return el.replaceChildren(h('p', { className: 'dvWait', role: 'status', textContent: '글을 가져오는 중이에요' }));
    if (now === 'gone') return el.replaceChildren(blank('board', '볼 수 없는 글이에요', '지워졌거나 연결이 끊겨 있어요.', button('back', '목록으로', gone)));
    el.replaceChildren(h('h3', { textContent: p.k }), h('p', { className: 'ptBy' }, who, team, time(p.at, true)), h('div', { className: 'ptBody', textContent: p.m }), acts); usual(p);
  }
  function usual(p) { acts.className = 'ptDo'; acts.replaceChildren(...(P.mine(p) ? [eraser()] : [!G.net.solo && button('flag', '신고', () => report(p), 'quiet'), button('eyeoff', '이 사원 가리기', () => { leaving = true; G.hide(p.by, true); toast(`${p.name} 사원을 가렸어요. 설정에서 다시 보이게 할 수 있어요.`); gone(); }, 'quiet')].filter(Boolean))); }
  // 한 번 누르면 묻고, 4초 안에 한 번 더 누르면 지운다
  function eraser() {
    let sure = false; const text = h('span'), b = h('button', { type: 'button', onclick: press }, icon('trash'), text), calm = () => { sure = false; b.classList.remove('main'); text.textContent = '지우기'; }; calm();
    async function press() { clearTimeout(timer); if (!sure) { sure = true; b.classList.add('main'); text.textContent = '한 번 더 누르면 지워요'; timer = setTimeout(calm, 4000); return; } b.disabled = leaving = true; text.textContent = '지우는 중이에요'; if (await P.remove(id)) { sfx('plastic_rustle'); return gone(); } leaving = b.disabled = false; calm(); toast('글을 지우지 못했어요. 잠시 뒤에 다시 눌러 주세요.'); sfx('error'); draw(); }
    return b;
  }
  function report(p) {
    const sel = h('select', {}, ...REASONS.map((t) => new Option(t, t))), send = h('button', { type: 'button', className: 'main', textContent: '신고 보내기', onclick: async () => { send.disabled = leaving = true; try { await P.report(p, sel.value); toast('신고했어요. 내 화면에서는 바로 가려 둘게요.'); gone(); } catch (x) { send.disabled = leaving = false; toast(x.message); sfx('error'); } } });
    acts.className = 'ptAsk'; acts.replaceChildren(h('p', { textContent: `${p.name} 사원의 이 글을 신고할까요? 신고하면 이 사원은 내 화면에서 가려져요.` }), h('label', { className: 'field' }, '이유', sel), h('div', { className: 'row' }, send, h('button', { type: 'button', textContent: '그만두기', onclick: () => usual(p) }))); acts.scrollIntoView({ block: 'nearest' }); sel.focus();
  }
  draw(); return { el, draw, close: () => clearTimeout(timer) };
}

/* ── 글쓰기 ── 쓰던 글은 posts.js 가 들고 있어서 앱을 닫아도 남는다. done(글): 올라갔다, quit(): 그만 쓴다(컴퓨터에서만) */
function writing({ G, sfx }, done, quit) {
  const P = G.posts, err = h('p', { className: 'err', role: 'alert', hidden: true }), tell = (t) => { err.hidden = !t; err.textContent = t || ''; }; let busy = false, over = false;
  const field = (tag, key, name, max, tidy, props) => { const left = h('span'), e = h(tag, { id: `pt-${key}-${++n}`, value: P.draft[key], ...props, oninput: () => { P.draft[key] = e.value; tell(''); count(); } }); let text = '', bad = '';
    const count = () => { text = tidy(e.value); const c = max - size(text), lines = text.split('\n').length; bad = c < 0 ? `${-c}자 넘었어요` : lines > LINES ? `${LINES}줄까지 쓸 수 있어요` : ''; left.textContent = bad || `${c}자 남음`; left.className = bad ? 'over' : ''; }; count();
    return { e, lab: h('p', { className: 'ptLab' }, h('label', { htmlFor: e.id, textContent: name }), left), get bad() { return !text ? `${name}을 적어 주세요.` : bad && `${name}이 길어요. 조금 줄여 주세요.`; } }; };
  const k = field('input', 'k', '제목', LIMITS.postTitle, tidyTitle, { autocomplete: 'off', enterKeyHint: 'next', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); m.e.focus(); } } }), m = field('textarea', 'm', '내용', LIMITS.post, tidyBody, { rows: 5 });
  const text = h('span'), ok = h('button', { className: 'main' }, icon('send'), text), lock = (on) => { busy = on; k.e.readOnly = m.e.readOnly = ok.disabled = on; text.textContent = on ? '올리는 중이에요' : '올리기'; }; lock(false);
  const finish = (p) => { if (over) return; over = true; sfx('stamp'); done(p); };
  async function send(e) {
    e.preventDefault(); if (busy) return; const f = [k, m].find((x) => x.bad); if (f) { tell(f.bad); sfx('error'); return f.e.focus(); }
    tell(''); lock(true); const r = await P.write(); if (over) return; if (r.p) return finish(r.p); lock(false); tell(r.told ? '쓰던 글은 그대로 있어요.' : `${r.error} 쓰던 글은 그대로 있어요.`); if (!r.told) sfx('error');
  }
  const el = h('form', { className: 'ptWrite', onsubmit: send }, k.lab, k.e, m.lab, m.e, err, h('div', { className: 'row' }, ok, quit && h('button', { type: 'button', textContent: '나중에 쓰기', onclick: quit })), h('p', { className: 'note', textContent: G.net.solo ? '혼자 보기라서 이 브라우저에만 저장돼요.' : '접속한 사원 모두에게 보여요. 이름과 부서가 같이 적혀요.' }));
  return { el, focus: () => (k.e.value ? m : k).e.focus({ preventScroll: true }), draw: (what) => { if (what?.sent) finish(what.sent); }, close: () => { over = true; } };
}

export default function board(ctx, arg) {
  const { G, wide, go, back } = ctx, P = G.posts, mq = matchMedia(WIDE); P.open();
  if (!wide || !mq.matches) {
    // 창을 넓히면 두 단으로 다시 그린다
    const grow = () => go('board', arg, { replace: true }); if (wide) mq.addEventListener('change', grow); const end = (s) => () => { mq.removeEventListener('change', grow); s.close?.(); };
    if (arg?.write && P.canWrite) { const s = writing(ctx, (p) => go('board', { id: p.id }, { replace: true })); return { el: s.el, title: '글쓰기', fixed: true, focus: s.focus, on: { posts: s.draw }, close: end(s) }; }
    if (arg?.id) { const s = reading(ctx, arg.id, back); return { el: s.el, on: { posts: s.draw }, close: end(s) }; }
    const s = listing(ctx, { pick: (id) => go('board', { id }), write: () => go('board', { write: 1 }) }); return { el: s.el, acts: [P.canWrite && ['edit', P.draft.k || P.draft.m ? '이어 쓰기' : '글쓰기', () => go('board', { write: 1 })]], on: { posts: s.draw }, close: end(s) };
  }
  // 두 단. 오른쪽만 갈아 끼우고 왼쪽 목록은 그대로 둔다
  let cur = arg?.id || (arg?.write && P.canWrite) ? arg : null, right = null; const pane = h('section', { className: 'ptCol', 'aria-label': '고른 글' });
  const list = listing(ctx, { bar: true, picked: () => cur?.id, pick: (id) => show({ id }), write: () => { show({ write: 1 }); right.focus(); } });
  function show(to) {
    right?.close(); cur = to; right = !to ? null : to.write ? writing(ctx, (p) => { show({ id: p.id }); list.reveal(p.id); }, () => show(null)) : reading(ctx, to.id, () => show(null));
    pane.replaceChildren(right?.el || blank('board', '읽을 글을 골라 주세요', '고른 글이 여기에 펼쳐져요.')); pane.scrollTop = 0; list.draw();
  }
  show(cur); const fold = () => { go('board', undefined, { replace: true }); if (cur) go('board', cur); }; mq.addEventListener('change', fold);
  return { el: h('div', { className: 'ptTwo' }, h('div', { className: 'ptCol' }, list.el), pane), fixed: true, on: { posts(what) { right?.draw(what); list.draw(); } }, close() { mq.removeEventListener('change', fold); right?.close(); } };
}
