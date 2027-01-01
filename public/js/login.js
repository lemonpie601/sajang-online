// 로그인 창과 아이디 만들기 창. 아이디를 만들면 어느 기기에서든 아이디와 비밀번호로 쓰던 사원이 된다.
// 로그인 아이디는 명함의 X 아이디와 다르고 남에게 보이지 않는다
import { LOGIN_RE, PASS, passProblem } from './shared.js';
import { store } from './net.js';
import { close, h, open, resume, toast } from './ui.js';
import { copyText } from './inapp.js';
import { begin } from './records.js';
import { icon } from './icons.js';
const para = (textContent, className = 'note') => h('p', { className, textContent }), foot = (...k) => h('div', { className: 'row foot' }, ...k), btn = (textContent, onclick, className = '') => h('button', { type: 'button', textContent, onclick, className });
const warn = (textContent) => h('p', { className: 'warn' }, icon('lock'), h('span', { textContent })), steps = (...l) => h('ol', { className: 'steps' }, ...l.filter(Boolean).map((textContent) => h('li', { textContent })));
const row = (ic, text, onclick, end = 'go') => h('li', {}, h('button', { type: 'button', onclick }, icon(ic), h('span', { textContent: text }), icon(end)));
export const OTHER = '다른 곳에서 쓰는 비밀번호는 쓰지 마세요. X 비밀번호는 묻지 않아요.';

// 비밀번호 칸 오른쪽의 눈 단추. 누르면 친 글자가 보인다
export function eye(input) {
  const b = h('button', { type: 'button', className: 'eye', onclick: () => { const on = input.type === 'password'; input.type = on ? 'text' : 'password'; b.replaceChildren(icon(on ? 'eyeoff' : 'view1')); b.setAttribute('aria-label', on ? '비밀번호 가리기' : '비밀번호 보기'); b.setAttribute('aria-pressed', String(on)); input.focus({ preventScroll: true }); } }, icon('view1'));
  b.setAttribute('aria-label', '비밀번호 보기'); return b;
}
const idField = (value = '') => h('input', { value, name: 'username', autocomplete: 'username', autocapitalize: 'none', spellcheck: false, maxLength: 40, placeholder: '영문 소문자, 숫자, 밑줄' });
const pwField = (kind, placeholder = '') => h('input', { type: 'password', name: 'password', autocomplete: kind, autocapitalize: 'none', spellcheck: false, maxLength: 200, placeholder });
const field = (label, input, ...more) => (input.setAttribute('aria-label', label), h('label', { className: 'field' }, label, more.length ? h('span', { className: 'pw' }, input, ...more) : input));
export const idProblem = (id) => (LOGIN_RE.test(id.trim().toLowerCase()) ? '' : '아이디는 영문 소문자, 숫자, 밑줄로 4~20자예요.');

// 보내는 동안 단추를 막고, 안 되면 까닭을 그 자리에 적는다. check 는 보내기 전에 볼 것 [글, 칸]
function form(kids, label, { check, send, second }) {
  const msg = h('p', { className: 'err', role: 'alert', hidden: true }), ok = h('button', { className: 'main', textContent: label }); let busy = false; const say = (t) => { msg.hidden = !t; msg.textContent = t || ''; };
  const el = h('form', { className: 'loginForm', noValidate: true, onsubmit: async (e) => { e.preventDefault(); if (busy) return; const [bad, at] = check() || []; say(bad); if (bad) return at.focus(); busy = ok.disabled = true; ok.textContent = '확인하는 중'; try { await send(); } catch (x) { say(x.message); } finally { busy = ok.disabled = false; ok.textContent = label; } } }, ...kids, msg, foot(ok, second));
  return { el, say };
}

/* ── 로그인 ── go(아이디, 비밀번호): 들어가기. byCode: 이어 하기 코드로 들어가기. text: 창을 연 까닭 */
export function login(go, { id = '', text = '', byCode } = {}) {
  const who = idField(id), pw = pwField('current-password'); who.placeholder = '';
  const f = form([field('아이디', who), field('비밀번호', pw, eye(pw))], '들어가기', { check: () => (!who.value.trim() ? ['아이디를 적어 주세요.', who] : !pw.value ? ['비밀번호를 적어 주세요.', pw] : null), send: () => go(who.value.trim(), pw.value) });
  open('로그인', [para(text || '아이디와 비밀번호를 치면 쓰던 사원으로 들어가요.', ''), f.el,
    h('ul', { className: 'links' }, row('lock', '비밀번호를 잊었어요', () => lost(go, { id, byCode })), byCode && row('copy', '이어 하기 코드로 들어가기', () => resume(byCode)))], { kind: 'login' });
  (id ? pw : who).focus();
}
function lost(go, o) {
  open('비밀번호를 잊었어요', [para('비밀번호는 아무도 볼 수 없게 저장해서 찾아 줄 수는 없고, 새로 정할 수 있어요.', ''),
    steps('내 사원으로 들어가 있는 다른 기기가 있으면, 그 기기의 설정에서 로그인 아이디와 비밀번호를 열고 새로 정해요.', '전에 복사해 둔 이어 하기 코드가 있으면, 코드로 들어온 다음 새로 정해요.', '둘 다 없으면 관리자에게 사원 이름을 알려 주세요. 새 비밀번호를 만들어 줘요.'),
    foot(btn('로그인으로', () => login(go, o), 'main'))]);
}

/* ── 아이디와 비밀번호 ── 들어와 있는 사원의 것 */
export const accountLabel = () => (store.get().login ? '로그인 아이디와 비밀번호' : '아이디 만들기 (다른 기기에서 이어 하기)');
export function account(G, done) {
  const id = store.get().login; if (!id) return make(G, done);
  open('로그인 아이디와 비밀번호', [h('dl', { className: 'loginId' }, h('dt', { textContent: '내 아이디' }), h('dd', { textContent: id })), steps('새 기기의 첫 화면에서 로그인을 눌러요.', '아이디와 비밀번호를 치면 이 사원으로 들어가요.'), para('근무일지, 명함첩, 사진첩도 따라와요. 쓰던 기기는 로그아웃되지 않지만, 사옥에는 한 번에 한 기기로만 서 있을 수 있어요.'),
    h('ul', { className: 'links' }, row('lock', '비밀번호 바꾸기', () => change(G)), row('exit', '다른 기기 모두 로그아웃', () => others(G)), row('copy', '이어 하기 코드 복사', () => copyCode(G), 'copy'))]);
}
const copyCode = async (G) => toast(await copyText(G.net.token) ? '코드를 복사했어요. 이 코드로도 들어올 수 있으니 다른 사람에게 보내지 마세요.' : '복사하지 못했어요. 브라우저의 클립보드 권한을 확인해 주세요.');
const keep = (G, r) => { if (r.token) G.net.token = r.token; store.set({ ...(r.token ? { token: r.token } : {}), ...(r.login ? { login: r.login } : {}) }); };

function make(G, done) {
  const who = idField(), pw = pwField('new-password', `${PASS.min}글자 이상`);
  const f = form([field('아이디', who), field('비밀번호', pw, eye(pw)), warn(OTHER)], '만들기', { check: () => { const id = who.value.trim().toLowerCase(), a = idProblem(id), b = passProblem(pw.value, id); return a ? [a, who] : b ? [b, pw] : null; }, second: btn('코드로 옮기기', () => codeWay(G)), send: async () => { const r = await G.net.api('/api/login', { method: 'PUT', body: { id: who.value, pw: pw.value } }); keep(G, r); begin(); G.sfx?.('success'); account(G); toast(`${r.login} 아이디를 만들었어요.`); done?.(); } });
  open('아이디 만들기', [para('만들어 두면 어느 기기에서든 아이디와 비밀번호로 이 사원이 돼요. 근무일지, 명함첩, 사진첩도 서버에 올려 두고 따라와요. 모두 나만 볼 수 있어요.', ''), f.el], { kind: 'login' }); who.focus();
}
function change(G) {
  const who = idField(store.get().login), pw = pwField('new-password', `${PASS.min}글자 이상`); who.hidden = true; who.readOnly = true;
  const f = form([who, field('새 비밀번호', pw, eye(pw)), warn(OTHER)], '바꾸기', { check: () => { const b = passProblem(pw.value, store.get().login); return b ? [b, pw] : null; }, second: btn('그만두기', () => account(G)), send: async () => { keep(G, await G.net.api('/api/login', { method: 'PUT', body: { pw: pw.value } })); G.sfx?.('success'); account(G); toast('비밀번호를 바꿨어요. 다른 기기는 모두 로그아웃됐어요.'); } });
  open('비밀번호 바꾸기', [para('지금 비밀번호를 잊었어도 여기서 새로 정할 수 있어요. 바꾸면 이 기기만 남고 다른 기기는 모두 로그아웃돼요. 전에 복사한 이어 하기 코드도 못 쓰게 돼요.', ''), f.el], { kind: 'login' }); pw.focus();
}
function others(G) {
  const f = form([], '모두 로그아웃', { check: () => null, second: btn('그만두기', () => account(G)), send: async () => { keep(G, await G.net.api('/api/login/others', { method: 'POST' })); account(G); toast('이 기기만 남기고 모두 로그아웃했어요.'); } });
  open('다른 기기 모두 로그아웃', [para('이 기기만 남기고 모두 로그아웃해요. 전에 복사한 이어 하기 코드도 못 쓰게 돼요. 다른 기기에서는 아이디와 비밀번호로 다시 들어올 수 있어요.', ''), f.el], { kind: 'login' });
}
// 아이디 없이 코드로 옮기기. 예전부터 쓰던 길이다
function codeWay(G) {
  open('코드로 옮기기', [steps('아래 단추로 코드를 복사해요.', '새 기기의 첫 화면에서 로그인을 누르고 "이어 하기 코드로 들어가기"를 골라요.', '코드를 붙여 넣고 들어가요.'), warn('코드를 아는 사람은 내 캐릭터로 들어올 수 있어요. 다른 사람에게 보내지 마세요.'), foot(h('button', { type: 'button', className: 'main', onclick: () => { copyCode(G); close(); } }, icon('copy'), '코드 복사'), btn('아이디 만들기', () => account(G)))]);
}
