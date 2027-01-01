// 메일함: 왼쪽에 받은 메일과 보낸 메일, 오른쪽에 편지 한 장. 창이 좁으면(폰도) 목록과 편지를 번갈아 보여 준다. 받아 두는 일은 mailbox.js 가 한다.
// 간부들의 메일에는 짧은 답장을 고르는 단추가 있고, 결재에는 도장을 끌어다 찍는다. 여는 법: { id 메일 } 그 편지부터, { to 사원 } 그 사원에게 쓰기
import { badge, h, toast } from '../ui.js';
import { icon } from '../icons.js';
import { kst } from '../time.js';
import { picOf } from '../chatlog.js';
import { contactsOf } from '../phone/texts.js';
import { PHONE } from '../phone/apps.js';
import { LINES, MAX, size, tidyBody, tidyTitle } from './mailbox.js';

const TWO = 640, REASONS = ['욕설이나 괴롭힘', '부적절한 내용', '다른 사람 사칭', '광고나 도배'], SEAL = { ok: '승인', no: '반려' };
const when = (at) => { const k = kst(at), n = kst(); return k.date === n.date ? k.hm : k.y === n.y ? `${+k.md.slice(0, 2)}월 ${+k.md.slice(3)}일` : `${k.y}.${+k.md.slice(0, 2)}.${+k.md.slice(3)}`; }, full = (at) => { const k = kst(at); return `${k.y}년 ${+k.md.slice(0, 2)}월 ${+k.md.slice(3)}일 ${k.hm}`; };
const face = (p) => (p.npc ? h('i', { className: 'mlFace npc', style: `background-image:url(assets/npc/${p.id}.webp)`, 'aria-hidden': 'true' }) : h('span', { className: 'mlFace' }, picOf({ id: p.id, prof: { ...p, look: p.look || {}, sp: p.sp || {} } })));
const nameOf = (p) => [p.name || '퇴사한 사원', p.npc && h('em', { className: 'mlNpc', textContent: 'NPC' })], jobOf = (p) => (p.npc ? p.dept : badge(p)), btn = (ic, text, onclick, className = '') => h('button', { type: 'button', className, title: text, 'aria-label': text, onclick }, icon(ic), h('span', { textContent: text }));
const blank = (ic, title, text) => h('div', { className: 'blank' }, icon(ic), h('strong', { textContent: title }), h('p', { textContent: text }));
const mark = (kind, [x, y], now) => h('i', { className: `mlMark ${kind}${now ? ' now' : ''}`, style: `left:${(x * 100).toFixed(1)}%;top:${(y * 100).toFixed(1)}%;rotate:${((x * 37 + y * 53) % 1 * 24 - 12).toFixed(1)}deg`, textContent: SEAL[kind], role: 'img', 'aria-label': `${SEAL[kind]} 도장` });

export default function mailApp({ G, sfx, mq, title, wide, go: open }, arg) {
  const M = G.mail, two = mq(TWO); let box = false, sel = null, at = 'list', on = true, drawn = '', grab = null, hit = 0; two.addEventListener('change', () => {}); // 너비를 계속 재게
  const tabs = h('div', { className: 'mlTabs', role: 'group', 'aria-label': '메일함' }), list = h('ul', { className: 'mlList' }), pane = h('div', { className: 'mlPane' });
  const el = h('div', { className: 'ml' }, h('div', { className: 'mlSide' }, h('div', { className: 'mlTop' }, tabs, btn('edit', '쓰기', () => { sfx('ui_click'); write(); }, 'main')), list), pane);
  const go = (to) => { at = to; el.dataset.at = to; title(to === 'write' ? '메일 쓰기' : '메일함'); };

  /* ── 목록 ── */
  function fill() {
    const n = M.list(false).filter((x) => !x.r).length; tabs.replaceChildren(...[[false, '받은 메일'], [true, '보낸 메일']].map(([o, name]) => h('button', { type: 'button', 'aria-pressed': String(o === box), onclick: () => { if (box === o) return; box = o; sfx('ui_click'); fill(); list.scrollTop = 0; } }, name, !o && n > 0 && h('b', { className: 'dvCount', textContent: String(n) }))));
    const l = M.list(box), y = list.scrollTop, held = list.contains(document.activeElement) && document.activeElement.dataset.id;
    list.replaceChildren(...l.map((x) => h('li', {}, h('button', { type: 'button', 'data-id': x.id, className: !box && !x.r ? 'new' : '', 'aria-current': String(x.id === sel && at !== 'write'), onclick: () => { sfx('paper'); show(x.id); } }, face(x.p), h('span', { className: 't' }, h('span', {}, h('b', {}, ...nameOf(x.p)), h('time', { textContent: when(x.at) })), h('strong', { textContent: x.k }), h('small', { textContent: box ? (x.r ? '상대가 읽었어요' : '아직 안 읽었어요') : x.g }))))));
    if (!l.length) list.append(h('li', { className: 'note', textContent: box ? (M.solo ? '지금은 혼자 보기라서 보낸 메일이 없어요.' : M.ready ? '보낸 메일이 없어요.' : '가져오는 중이에요') : '받은 메일이 없어요.' })); else if (!box && !M.ready) list.append(h('li', { className: 'note', textContent: M.live ? '사원들의 메일을 가져오는 중이에요' : '연결이 끊겨서 간부들의 메일만 보여요.' }));
    list.scrollTop = y; if (held) list.querySelector(`[data-id="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
  }

  /* ── 편지 한 장 ── */
  function show(id) {
    let x = M.find(id); if (!x) { sel = null; if (at === 'read') go('list'); fill(); return rest(); }
    M.read(x); x = M.find(id); const first = sel !== id || at !== 'read'; sel = id; go('read'); const key = JSON.stringify([id, x.m === undefined, x.a, !!x.back, x.s, x.r]); if (!first && key === drawn) return; drawn = key;
    const { L } = x, y = pane.scrollTop, mine = L && x.a !== undefined ? (L.seal ? null : L.say[x.a]?.[1]) : null, by = x.out ? G.me.prof : x.p, signer = h('p', { className: 'mlSign' }, jobOf(by) !== by.name && h('small', { textContent: jobOf(by) }), by.name || '');
    const text = h('div', { className: 'mlText', textContent: x.m ?? '가져오는 중이에요' }); if (x.m === undefined) text.classList.add('wait');
    const paper = h('article', { className: 'mlPaper' }, h('p', { className: 'mlCrest', 'aria-hidden': 'true' }, icon('star'), '사내 메일'), L?.seal && h('div', { className: 'mlBox' }, h('span', { textContent: x.p.name }), h('span', { textContent: '확인' }), h('i', { className: 'mlSeat', textContent: x.p.name }), h('i', { className: 'mlSeat here' })),
      h('h3', { textContent: L ? L.k : x.k }), h('div', { className: 'mlFrom' }, face(x.p), h('p', {}, h('b', {}, x.out && h('small', { textContent: '받는 사원' }), ...nameOf(x.p)), h('span', { textContent: jobOf(x.p) })), h('time', { textContent: full(x.from || x.at) })), text, L?.app && btn('go', L.app[1], () => { sfx('ui_click'); G.pc.on ? G.pc.open(L.app[0]) : PHONE.includes(L.app[0]) ? open(L.app[0]) : toast('사무실 컴퓨터에서 열 수 있어요.'); }, 'mlOpen'), x.m !== undefined && signer, x.s && mark(x.a, x.s, Date.now() - hit < 700));
    const tail = []; if (L && x.a !== undefined) { if (mine) tail.push(h('div', { className: 'mlMine' }, h('small', { textContent: '내 답장' }), h('p', { textContent: mine }))); tail.push(x.back ? h('div', { className: 'mlBack' }, face(x.p), h('div', {}, h('b', { textContent: x.p.name }), h('p', { textContent: M.answerOf(L, x.a) }))) : h('div', { className: 'mlBack wait', role: 'status' }, face(x.p), h('div', {}, h('b', { textContent: x.p.name }), h('p', { textContent: '답장을 쓰고 있어요' })))); }
    else if (L?.seal) tail.push(tray(x, paper)); else if (L) tail.push(h('div', { className: 'mlSay', role: 'group', 'aria-label': '짧은 답장' }, h('small', { textContent: '답장' }), ...L.say.map(([name], i) => h('button', { type: 'button', textContent: name, onclick: () => { sfx('ui_click'); M.answer(x.id, i); } }))));
    const acts = h('div', { className: 'mlActs' }, btn('back', '목록', back, 'mlUp')); usual(acts, x);
    pane.replaceChildren(acts, h('div', { className: 'mlDesk' }, paper, ...tail)); pane.scrollTop = first ? 0 : y; if (!first && tail.length && x.a !== undefined) pane.scrollTop = pane.scrollHeight; fill(); if (first && !two.matches) pane.querySelector('.mlUp').focus({ preventScroll: true });
  }
  function usual(acts, x) {
    const person = !x.p.npc && x.p.name; acts.classList.remove('ask'); acts.replaceChildren(acts.firstChild, h('span', { className: 'gap' }), ...[
      person && !M.solo && btn('send', x.out ? '또 쓰기' : '답장', () => { sfx('ui_click'); write(x.p, x.out ? '' : /^답장: /.test(x.k) ? x.k : `답장: ${x.k}`); }), person && !x.out && btn('flag', '신고', () => accuse(acts, x), 'quiet'),
      person && !x.out && btn('eyeoff', '가리기', () => { G.hide(x.p.id, true); toast(`${x.p.name} 사원을 가렸어요. 설정에서 다시 보이게 할 수 있어요.`); show(x.id); }, 'quiet'), btn('trash', '지우기', () => bin(acts, x), 'quiet')].filter(Boolean));
  }
  function ask(acts, x, text, label, run, extra) { const yes = h('button', { type: 'button', className: 'main', textContent: label, onclick: () => run(yes) }); acts.classList.add('ask'); acts.replaceChildren(acts.firstChild, h('p', { textContent: text }), ...(extra ? [extra] : []), yes, h('button', { type: 'button', textContent: '그만두기', onclick: () => usual(acts, x) })); (extra?.querySelector('select') || yes).focus(); }
  const bin = (acts, x) => ask(acts, x, x.p.npc ? '이 메일을 지울까요?' : '내 메일함에서만 지워져요. 지울까요?', '지우기', () => { if (!M.remove(x)) return toast('연결이 끊겨 있어요. 다시 이어지면 지워 주세요.'); sfx('paper'); toast('메일을 지웠어요.'); });
  function accuse(acts, x) { const why = h('select', { 'aria-label': '이유' }, ...REASONS.map((t) => new Option(t, t))); ask(acts, x, '신고하면 관리자가 이 메일을 읽고, 이 사원은 내 화면에서 가려져요.', '신고 보내기', async (b) => { b.disabled = true; try { await M.report(x, why.value); toast('신고했어요. 내 화면에서는 바로 가려 둘게요.'); show(x.id); } catch (e) { b.disabled = false; toast(e.message); sfx('error'); } }, h('label', { className: 'mlWhy' }, why)); }

  /* ── 결재 도장 ── 종이 위로 끌어다 놓은 자리에 찍힌다. 그냥 누르면 확인 칸에 찍힌다 */
  function tray(x, paper) {
    const stamp = (kind, px, py) => { const r = paper.getBoundingClientRect(), v = [Math.min(0.94, Math.max(0.06, (px - r.left) / r.width)), Math.min(0.96, Math.max(0.04, (py - r.top) / r.height))].map((n) => +n.toFixed(3)); hit = Date.now(); sfx('stamp'); M.answer(x.id, kind, v); };
    const one = (kind) => {
      const b = h('button', { type: 'button', className: `mlStamp ${kind}`, 'aria-label': `${SEAL[kind]} 도장 찍기` }, h('i'), h('span', { textContent: SEAL[kind] })); let d = null, ate = false;
      const quit = () => { grab = null; d?.ghost?.remove(); b.classList.remove('up'); paper.classList.remove('over'); d = null; };
      b.addEventListener('click', () => { if (ate) { ate = false; return; } const r = paper.querySelector('.mlSeat.here').getBoundingClientRect(); stamp(kind, r.left + r.width / 2, r.top + r.height / 2); });
      b.addEventListener('pointerdown', (e) => { if (e.button) return; ate = false; d = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { b.setPointerCapture(e.pointerId); } catch { /* 이미 뗀 손가락 */ } });
      b.addEventListener('pointermove', (e) => {
        if (!d || e.pointerId !== d.id) return; if (!d.ghost) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return; d.ghost = h('div', { className: `mlGhost ${kind}`, 'aria-hidden': 'true' }, h('i'), h('b', { textContent: SEAL[kind] })); el.append(d.ghost); b.classList.add('up'); grab = quit; sfx('pick_up'); }
        const o = el.getBoundingClientRect(), r = paper.getBoundingClientRect(); d.ghost.style.translate = `${e.clientX - o.left}px ${e.clientY - o.top}px`; d.in = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; paper.classList.toggle('over', d.in);
      });
      const up = (e) => { if (!d || e.pointerId !== d.id) return; const { ghost, in: hit } = d; quit(); if (!ghost) return; ate = true; setTimeout(() => { ate = false; }); if (hit && e.type === 'pointerup') stamp(kind, e.clientX, e.clientY); else sfx('put_down'); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); return b;
    };
    return h('div', { className: 'mlTray' }, one('ok'), one('no'), h('small', { textContent: '도장을 종이 위로 끌어다 찍어요' }));
  }
  // 아무것도 고르지 않았을 때의 오른쪽
  function rest() { if (at !== 'list') return; drawn = ''; pane.replaceChildren(blank('mail', '읽을 메일을 골라 주세요', M.unread() ? `안 읽은 메일이 ${M.unread()}통 있어요.` : '새 메일은 모두 읽었어요.')); }

  /* ── 쓰기 ── */
  function write(to, k) {
    if (to) { const d = M.draft; if (d.p?.id !== to.id || !d.m.trim()) M.draft = { p: to, k: size(k || '') > MAX.k ? Array.from(k).slice(0, MAX.k).join('') : k || '', m: d.p?.id === to.id ? d.m : '' }; }
    go('write'); drawn = ''; fill(); const d = M.draft, up = btn('back', '목록', back, 'mlUp');
    if (M.solo) return pane.replaceChildren(h('div', { className: 'mlActs' }, up), blank('alone', '온라인에서만 쓸 수 있어요', '지금은 혼자 보기라서 메일을 받을 사원이 없어요. 간부들의 메일에는 답장할 수 있어요.'));
    const who = h('div', { className: 'mlWho' }), err = h('p', { className: 'err', role: 'alert', hidden: true }), left = h('small'), fail = (t) => { err.textContent = t || ''; err.hidden = !t; if (t) sfx('error'); };
    const name = h('input', { type: 'text', className: 'mlK', maxLength: MAX.k * 2, placeholder: '제목', 'aria-label': '제목', autocomplete: 'off', value: d.k, oninput: () => { d.k = name.value; count(); } }), body = h('textarea', { className: 'mlM', placeholder: '내용', 'aria-label': '내용', value: d.m, oninput: () => { d.m = body.value; count(); } });
    const send = h('button', { type: 'submit', className: 'main' }, icon('send'), h('span', { textContent: '보내기' })), form = h('form', { className: 'mlPaper mlWrite', onsubmit: (e) => { e.preventDefault(); post(); } }, h('p', { className: 'mlCrest', 'aria-hidden': 'true' }, icon('star'), '사내 메일'), who, name, body, h('p', { className: 'mlSign' }, h('small', { textContent: badge(G.me.prof) }), G.me.prof.name));
    function count() { const n = size(tidyBody(d.m)), t = size(tidyTitle(d.k)), rows = tidyBody(d.m).split('\n').length; left.textContent = t > MAX.k ? `제목은 ${MAX.k}자까지예요` : rows > LINES ? `${LINES}줄까지예요` : `${n}/${MAX.m}`; left.classList.toggle('over', n > MAX.m || t > MAX.k || rows > LINES); fail(''); }
    function pick() {
      if (d.p) { who.replaceChildren(h('small', { textContent: '받는 사원' }), h('button', { type: 'button', className: 'mlTo', title: '다른 사원 고르기', onclick: () => { d.p = null; pick(); who.querySelector('input').focus(); } }, face(d.p), h('b', { textContent: d.p.name }), h('span', { textContent: jobOf(d.p) }), icon('close'))); return; }
      const { on: here, off } = contactsOf(G), rows = [...here.map((v) => [v.p, '접속 중']), ...off.map((v) => [v.p, '명함첩'])], found = h('ul', { className: 'mlFound' }), q = h('input', { type: 'search', placeholder: '이름으로 찾기', 'aria-label': '받는 사원 이름으로 찾기', autocomplete: 'off', spellcheck: false, oninput: () => seek(), onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); found.querySelector('button')?.click(); } } });
      const seek = () => { const w = q.value.trim().toLowerCase(), l = rows.filter(([p]) => p.name.toLowerCase().includes(w)).slice(0, 40); found.replaceChildren(...(l.length ? l.map(([p, s]) => h('li', {}, h('button', { type: 'button', onclick: () => { d.p = p; sfx('ui_click'); pick(); (d.k ? body : name).focus({ preventScroll: true }); } }, face(p), h('b', { textContent: p.name }), h('span', { textContent: badge(p) }), h('small', { textContent: s })))) : [h('li', { className: 'note', textContent: rows.length ? '그런 이름의 사원이 없어요.' : '지금 접속한 다른 사원이 없고 명함첩도 비어 있어요.' })])); };
      who.replaceChildren(h('small', { textContent: '받는 사원' }), q, found); seek();
    }
    async function post() {
      if (!d.p) { fail('받는 사원을 골라 주세요.'); return who.querySelector('input')?.focus(); } if (!tidyTitle(d.k)) { fail('제목을 적어 주세요.'); return name.focus(); } if (!tidyBody(d.m)) { fail('내용을 적어 주세요.'); return body.focus(); } if (left.classList.contains('over')) { fail('조금만 줄여 주세요.'); return body.focus(); }
      send.disabled = true; send.lastChild.textContent = '보내는 중'; const r = await M.send(); if (!on) return; send.disabled = false; send.lastChild.textContent = '보내기'; if (r.error) { if (r.told) return sfx('error'); return fail(r.error); }
      toast(`${r.x.p.name} 사원에게 보냈어요.`); sfx('card_swish'); if (at !== 'write') return fill(); box = true; sel = null; if (two.matches) show(r.x.id); else { go('list'); fill(); rest(); }
    }
    pane.replaceChildren(h('div', { className: 'mlActs' }, up, h('span', { className: 'gap' }), left, btn('trash', '비우기', () => { M.draft = null; sfx('paper'); write(); }, 'quiet'), send), err, h('div', { className: 'mlDesk' }, form)); pane.scrollTop = 0; send.setAttribute('form', (form.id = 'mlForm')); send.onclick = (e) => { e.preventDefault(); post(); }; pick(); count();
    if (two.matches || wide) (d.p ? (d.k ? body : name) : who.querySelector('input')).focus({ preventScroll: true });
  }

  function back() { if (at === 'list') return false; const id = sel; sel = null; go('list'); fill(); rest(); if (!two.matches) list.querySelector(`[data-id="${CSS.escape(String(id))}"]`)?.focus({ preventScroll: true }); return true; }
  go('list'); M.open(); fill(); if (arg?.to) write(arg.to); else if (arg?.id && M.find(arg.id)) show(arg.id); else rest();
  let want = arg?.id && !sel ? arg.id : null; // 알림을 눌러 왔는데 목록이 아직이면 온 뒤에 연다
  return {
    el, fixed: true, back: () => !two.matches && back(), close() { on = false; grab?.(); two.removeEventListener('change'); },
    on: { mail(w) { if (!on) return; fill(); if (want && M.find(want)) { const id = want; want = null; return show(id); } if (at === 'read' && !grab) { if (w.late && w.id === sel && M.find(sel)?.m === undefined) { const t = pane.querySelector('.mlText'); if (t) t.textContent = '메일을 가져오지 못했어요. 잠시 뒤에 다시 눌러 주세요.'; drawn = ''; } else show(sel); } else if (at === 'list') rest(); } },
  };
}
