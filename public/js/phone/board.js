// 사내게시판: 위에 회사 공지와 공식 채널, 아래에 사원들이 쓴 글·하트·댓글. 글은 ../posts.js 가 들고 있고 여기서는 그리기만 한다.
// arg 가 없으면 목록, { id } 글 하나, { write: 1 } 글쓰기. 넓은 컴퓨터 화면에서는 왼쪽에 목록, 오른쪽에 글이나 글쓰기를 같이 둔다
import { badge, h, toast } from '../ui.js';
import { icon } from '../icons.js';
import { kst } from '../time.js';
import { LIMITS } from '../shared.js';
import { NOTICES } from '../notices.js';
import { COMMENT_LINES, LINES, size, tidyBody, tidyTitle } from '../posts.js';
import { channels, notices } from './notice.js';

const WIDE = '(min-width:900px),(min-width:760px) and (max-height:520px)'; // 두 단이 들어가는 너비(눕힌 폰은 메뉴가 위로 가서 조금 좁아도 된다)
const PINNED = 3; // 목록 위에 붙여 두는 공지 수. 나머지는 회사 공지에서 본다
const REASONS = ['욕설이나 괴롭힘', '부적절한 글', '다른 사람 사칭', '광고나 도배'];
const touch = () => !!document.querySelector('#hud')?.classList.contains('touch');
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
    h('div', { className: 'ptHead' }, h('h3', { textContent: '사원들이 쓴 글' }), pen), !P.canWrite && h('p', { className: 'note', textContent: '글은 정식사원만 쓸 수 있어요. 하트와 댓글은 누구나 남길 수 있어요.' }), say, ul, hole, h('div', { className: 'ptMore' }, more));
  function row({ id, at }) {
    const title = h('b'), who = h('small'), meta = h('span', { className: 'ptStats' }), press = h('button', { type: 'button', onclick: () => pick(id) }, h('span', { className: 't' }, title, who), h('span', { className: 's' }, time(at), meta)), li = h('li', {}, press); li.dataset.id = id;
    return {
      li,
      paint(p) {
        title.replaceChildren(...(P.fresh.has(id) ? [icon('star'), h('span', { className: 'vh', textContent: '새 글 ' })] : []), p.k);
        who.textContent = `${badge(p)} ${p.name}`;
        const stats = [];
        if (p.lk) stats.push(h('span', { className: `ptStat${p.me ? ' on' : ''}` }, icon('heartFill'), String(p.lk)));
        if (p.cm) stats.push(h('span', { className: 'ptStat' }, icon('talk'), String(p.cm)));
        meta.replaceChildren(...stats);
        meta.hidden = !stats.length;
        press.setAttribute('aria-current', String(picked() === id));
      },
    };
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

/* ── 글 하나 + 하트 + 댓글 ── gone(): 지웠거나 가려서 더 볼 것이 없다 */
function reading({ G, sfx }, id, gone) {
  const P = G.posts, el = h('article', { className: 'ptRead' }), scroll = h('div', { className: 'ptScroll' }), who = h('b'), team = h('span'), acts = h('div', { className: 'ptDo' });
  const cmtWrap = h('section', { className: 'ptCmts', 'aria-label': '댓글' }), cmtHead = h('h4'), cmtList = h('ul', { className: 'ptCmtList' }), cmtNote = h('p', { className: 'ptCmtNote' });
  const cmtInput = h('textarea', { rows: 1, maxLength: LIMITS.comment, placeholder: '댓글 남기기', 'aria-label': '댓글 남기기', autocomplete: 'off' });
  const cmtLeft = h('span', { className: 'ptCmtLeft', hidden: true }), cmtErr = h('p', { className: 'err', role: 'alert', hidden: true });
  const cmtSend = h('button', { type: 'submit', className: 'main', 'aria-label': '댓글 등록' }, icon('send'));
  const cmtForm = h('form', { className: 'ptCmtForm' }, cmtInput, cmtSend);
  const cmtBar = h('div', { className: 'ptCmtBar' }, cmtErr, cmtLeft, cmtForm);
  cmtWrap.append(cmtHead, cmtList, cmtNote);

  // 하트 단추는 글 본문 아래 액션 줄에 고정해 두고, 숫자만 실시간으로 갈아 끼운다
  const heartIc = h('span', { className: 'ptHeartIc' }), heartN = h('span');
  const heartBtn = h('button', {
    type: 'button',
    className: 'ptHeart',
    onclick: () => {
      if (!G.net.solo && !G.net.live) return toast('연결이 끊겨 있어요.');
      const on = P.like(id);
      sfx(on ? 'chat_pop' : 'ui_click');
    },
  }, heartIc, heartN);

  let shown = '', leaving = false, timer = 0, cBusy = false, asking = false, cSig = '';
  const timers = new Set();
  const clearAll = () => { clearTimeout(timer); for (const t of timers) clearTimeout(t); timers.clear(); };
  P.fresh.delete(id);

  function syncHeart(p) {
    const liked = !!p.me;
    heartBtn.classList.toggle('liked', liked);
    heartBtn.setAttribute('aria-pressed', String(liked));
    heartBtn.setAttribute('aria-label', liked ? `하트 취소 (${p.lk || 0})` : `하트 누르기 (${p.lk || 0})`);
    heartIc.replaceChildren(icon(liked ? 'heartFill' : 'heart'));
    heartN.textContent = p.lk ? String(p.lk) : '하트';
  }

  function syncComments(p) {
    const { list, state } = P.commentsOf(id);
    const total = list.length || p.cm || 0;
    cmtHead.textContent = total ? `댓글 ${total}` : '댓글';
    const sig = `${state}|${P.mine(p) ? 1 : 0}|${list.map((c) => `${c.id}:${c.name}:${c.dept}:${c.gen}`).join(',')}`;
    if (sig === cSig) return;
    cSig = sig;
    if (state === 'loading' && !list.length) {
      cmtList.replaceChildren();
      cmtNote.textContent = '댓글을 불러오는 중이에요.';
      cmtNote.hidden = false;
      return;
    }
    if (state === 'error' && !list.length) {
      cmtList.replaceChildren();
      cmtNote.replaceChildren('댓글을 불러오지 못했어요. ', h('button', { type: 'button', className: 'quiet', textContent: '다시 보기', onclick: () => P.loadComments(id, true) }));
      cmtNote.hidden = false;
      return;
    }
    if (!list.length) {
      cmtList.replaceChildren();
      cmtNote.textContent = '아직 댓글이 없어요. 첫 댓글을 남겨 보세요.';
      cmtNote.hidden = false;
      return;
    }
    cmtNote.hidden = true;
    const myId = G.me?.prof?.id;
    const canDel = (c) => c.by === myId || P.mine(p);
    cmtList.replaceChildren(...list.map((c) => {
      const side = [];
      if (canDel(c)) {
        let sure = false, t = 0;
        const b = h('button', {
          type: 'button',
          className: 'ptCmtAct',
          textContent: '삭제',
          onclick: () => {
            clearTimeout(t);
            if (!sure) {
              sure = true; b.textContent = '한 번 더'; b.classList.add('warn');
              t = setTimeout(() => { sure = false; b.textContent = '삭제'; b.classList.remove('warn'); }, 3500);
              timers.add(t);
              return;
            }
            if (P.removeComment(id, c.id)) sfx('plastic_rustle');
            else toast('연결이 끊겨 있어요.');
          },
        });
        side.push(b);
      } else if (!G.net.solo) {
        side.push(h('button', { type: 'button', className: 'ptCmtAct', textContent: '신고', onclick: () => reportCmt(c, p) }));
      }
      return h('li', { className: 'ptCmt' },
        h('div', { className: 'ptCmtTop' }, h('b', { textContent: c.name }), h('span', { textContent: badge(c) }), time(c.at), ...side),
        h('p', { className: 'ptCmtBody', textContent: c.m }));
    }));
  }

  function reportCmt(c, p) {
    asking = true;
    const sel = h('select', {}, ...REASONS.map((t) => new Option(t, t)));
    const send = h('button', {
      type: 'button',
      className: 'main',
      textContent: '신고 보내기',
      onclick: async () => {
        send.disabled = true;
        try {
          await P.reportComment(c, sel.value);
          asking = false;
          toast('신고했어요. 내 화면에서는 이 사원의 글과 댓글을 가려 둘게요.');
          usual(p);
          draw();
        } catch (x) { send.disabled = false; toast(x.message); sfx('error'); }
      },
    });
    acts.className = 'ptAsk';
    acts.replaceChildren(
      h('p', { textContent: `${c.name} 사원의 댓글을 신고할까요? 신고하면 이 사원은 내 화면에서 가려져요.` }),
      h('label', { className: 'field' }, '이유', sel),
      h('div', { className: 'row' }, send, h('button', { type: 'button', textContent: '그만두기', onclick: () => { asking = false; usual(p); } })),
    );
    acts.scrollIntoView({ block: 'nearest' });
    sel.focus();
  }

  function fitCmt() {
    cmtInput.style.height = 'auto';
    cmtInput.style.height = `${Math.min(110, cmtInput.scrollHeight + 2)}px`;
    const len = size(tidyBody(cmtInput.value));
    cmtLeft.hidden = len < LIMITS.comment - 40;
    cmtLeft.textContent = `${Math.max(0, LIMITS.comment - len)}자 남음`;
  }
  async function submitCmt(e) {
    e?.preventDefault();
    if (cBusy) return;
    const raw = cmtInput.value, m = tidyBody(raw);
    if (!m) { cmtErr.hidden = false; cmtErr.textContent = '댓글 내용을 적어 주세요.'; return cmtInput.focus(); }
    if (size(m) > LIMITS.comment) { cmtErr.hidden = false; cmtErr.textContent = `댓글은 ${LIMITS.comment}자까지 쓸 수 있어요.`; return; }
    if (m.split('\n').length > COMMENT_LINES) { cmtErr.hidden = false; cmtErr.textContent = `댓글은 ${COMMENT_LINES}줄까지 쓸 수 있어요.`; return; }
    cmtErr.hidden = true;
    cBusy = true; cmtSend.disabled = true; cmtInput.readOnly = true;
    const res = await P.comment(id, raw);
    cBusy = false; cmtSend.disabled = false; cmtInput.readOnly = false;
    if (res.error) { cmtErr.hidden = false; cmtErr.textContent = res.error; sfx('error'); return; }
    cmtInput.value = ''; fitCmt(); sfx('chat_pop');
    scroll.scrollTop = scroll.scrollHeight;
    if (!touch()) cmtInput.focus({ preventScroll: true });
  }
  cmtInput.addEventListener('input', () => { cmtErr.hidden = true; fitCmt(); });
  cmtInput.addEventListener('focus', () => G.release?.());
  cmtInput.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
    if (e.shiftKey || touch() || e.isComposing) return;
    e.preventDefault();
    if (!e.repeat) submitCmt();
  });
  cmtForm.addEventListener('submit', submitCmt);

  function draw() {
    if (leaving) return;
    const p = P.find(id), now = p ? 'post' : P.state === 'loading' || P.state === 'idle' ? 'wait' : 'gone';
    if (p) { who.textContent = p.name; team.textContent = badge(p); }
    if (now === shown) {
      if (p) { syncHeart(p); syncComments(p); }
      return;
    }
    shown = now;
    if (now === 'wait') return el.replaceChildren(h('div', { className: 'ptScroll' }, h('p', { className: 'dvWait', role: 'status', textContent: '글을 가져오는 중이에요' })));
    if (now === 'gone') return el.replaceChildren(h('div', { className: 'ptScroll' }, blank('board', '볼 수 없는 글이에요', '지워졌거나 연결이 끊겨 있어요.', button('back', '목록으로', gone))));
    scroll.replaceChildren(h('h3', { textContent: p.k }), h('p', { className: 'ptBy' }, who, team, time(p.at, true)), h('div', { className: 'ptBody', textContent: p.m }), acts, cmtWrap);
    el.replaceChildren(scroll, cmtBar);
    usual(p);
    syncHeart(p);
    P.loadComments(id);
    syncComments(p);
  }
  function usual(p) {
    if (asking) return;
    acts.className = 'ptDo';
    const right = P.mine(p)
      ? [eraser()]
      : [!G.net.solo && button('flag', '신고', () => report(p), 'quiet'), button('eyeoff', '이 사원 가리기', () => { leaving = true; G.hide(p.by, true); toast(`${p.name} 사원을 가렸어요. 설정에서 다시 보이게 할 수 있어요.`); gone(); }, 'quiet')].filter(Boolean);
    acts.replaceChildren(heartBtn, h('div', { className: 'ptDoEnd' }, ...right));
  }
  // 한 번 누르면 묻고, 4초 안에 한 번 더 누르면 지운다
  function eraser() {
    let sure = false; const text = h('span'), b = h('button', { type: 'button', onclick: press }, icon('trash'), text), calm = () => { sure = false; b.classList.remove('main'); text.textContent = '지우기'; }; calm();
    async function press() { clearTimeout(timer); if (!sure) { sure = true; b.classList.add('main'); text.textContent = '한 번 더 누르면 지워요'; timer = setTimeout(calm, 4000); return; } b.disabled = leaving = true; text.textContent = '지우는 중이에요'; if (await P.remove(id)) { sfx('plastic_rustle'); return gone(); } leaving = b.disabled = false; calm(); toast('글을 지우지 못했어요. 잠시 뒤에 다시 눌러 주세요.'); sfx('error'); draw(); }
    return b;
  }
  function report(p) {
    asking = true;
    const sel = h('select', {}, ...REASONS.map((t) => new Option(t, t))), send = h('button', { type: 'button', className: 'main', textContent: '신고 보내기', onclick: async () => { send.disabled = leaving = true; try { await P.report(p, sel.value); toast('신고했어요. 내 화면에서는 바로 가려 둘게요.'); gone(); } catch (x) { send.disabled = leaving = false; toast(x.message); sfx('error'); } } });
    acts.className = 'ptAsk'; acts.replaceChildren(h('p', { textContent: `${p.name} 사원의 이 글을 신고할까요? 신고하면 이 사원은 내 화면에서 가려져요.` }), h('label', { className: 'field' }, '이유', sel), h('div', { className: 'row' }, send, h('button', { type: 'button', textContent: '그만두기', onclick: () => { asking = false; usual(p); } }))); acts.scrollIntoView({ block: 'nearest' }); sel.focus();
  }
  draw(); return { el, draw, close: clearAll };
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
    if (arg?.id) { const s = reading(ctx, arg.id, back); return { el: s.el, fixed: true, on: { posts: s.draw }, close: end(s) }; }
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
