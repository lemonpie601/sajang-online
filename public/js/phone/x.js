// 트위터: 올릴 글을 미리 적어 X 의 글쓰기 창으로 넘기고, 공식 계정과 동료의 계정을 새 창으로 연다. 올리는 것은 본인이 X 에서 한다(X API 는 쓰지 않는다)
// 다른 앱이 글을 채워 부를 때: G.phone.open('x', { text })
import { h, badge, xUrl } from '../ui.js';
import { icon } from '../icons.js';
import { cards } from '../daily.js';
import { LINKS, HASHTAG } from '../notices.js';

const MAX = 280, LINK = 23, TAG = `#${HASHTAG}`; let draft = '', used = null; // 쓰던 글은 앱을 닫았다 열어도 남는다(새로고침 전까지). used 는 이미 채워 넣은 arg
// X 가 세는 법: 영문과 숫자, 라틴 문자는 1, 한글이나 그림 문자는 2, 주소는 길이와 상관없이 23
const LIGHT = (c) => c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247);
const letters = globalThis.Intl?.Segmenter ? (s) => [...new Intl.Segmenter('ko', { granularity: 'grapheme' }).segment(s)].map((x) => x.segment) : (s) => [...s];
export function weigh(text) {
  let n = 0; const rest = text.normalize('NFC').replace(/https?:\/\/[^\s가-힣]+/g, () => { n += LINK; return ''; });
  for (const g of letters(rest)) n += /\p{Extended_Pictographic}/u.test(g) ? 2 : [...g].reduce((a, c) => a + (LIGHT(c.codePointAt(0)) ? 1 : 2), 0); return n;
}
// 지금 있는 동료부터, 그다음 명함을 받은 동료. 가린 사원과 나는 빼고 한 사람은 한 번만(다시 입사하면 id 가 바뀌므로 핸들로도 본다)
function mates(G) {
  const key = (p) => `@${(p.handle || '').toLowerCase()}`, seen = new Set(G.me.prof ? [G.me.prof.id, key(G.me.prof)] : []), out = [], put = (p, on) => { if (!p?.handle || seen.has(p.id) || seen.has(key(p))) return; seen.add(p.id).add(key(p)); if (!G.hidden.has(p.id)) out.push({ p, on }); };
  for (const e of G.people.values()) put(e.prof, true); for (const p of cards()) put(p, false); return out;
}

export default function x({ G }, arg) {
  if (typeof arg?.text === 'string' && arg !== used) { draft = arg.text; used = arg; }
  const area = h('textarea', { rows: 4, value: draft, placeholder: '무슨 일이 있었나요?', 'aria-label': '올릴 글', 'aria-describedby': 'xLeft' }), tag = h('input', { type: 'checkbox', checked: G.settings.xTag !== false }), left = h('p', { id: 'xLeft', className: 'xLeft' }), post = h('a', { className: 'xPost main', target: '_blank', rel: 'noopener' }, icon('x'), 'X에서 올리기');
  // 글에 이미 적은 해시태그는 다시 붙이지 않는다
  const full = () => { const t = area.value.trim(); return tag.checked && !new RegExp(`${TAG}(?![\\p{L}\\p{N}_])`, 'u').test(t) ? `${t}${t ? '\n' : ''}${TAG}` : t; };
  const sync = () => {
    draft = area.value; const t = full(), n = weigh(t), over = n - MAX, ok = !!area.value.trim() && over <= 0; left.classList.toggle('over', over > 0); left.textContent = over > 0 ? `${n}/${MAX}, ${over}만큼 줄여 주세요` : `${n}/${MAX}`;
    if (ok) { post.href = `https://x.com/intent/post?text=${encodeURIComponent(t)}`; post.removeAttribute('aria-disabled'); } else { post.removeAttribute('href'); post.setAttribute('aria-disabled', 'true'); }
  };
  area.addEventListener('input', sync); tag.addEventListener('change', () => { G.setSetting('xTag', tag.checked); sync(); });
  const row = (url, name, small, end) => h('li', {}, h('a', { href: url, target: '_blank', rel: 'noopener' }, h('span', { className: 't' }, h('b', { textContent: name }), h('small', { textContent: small })), h('span', { className: 's' }, end && h('em', { textContent: end }), icon('out'))));
  const list = h('ul', { className: 'dvList' }), none = h('p', { className: 'note' }), mine = h('ul', { className: 'dvList' }), at = (p) => `${badge(p)} @${p.handle}`;
  let shown = null; function fill() {
    const l = mates(G), now = JSON.stringify(l.map(({ p, on }) => [p.id, p.name, at(p), on])); if (now === shown) return; shown = now; list.replaceChildren(...l.map(({ p, on }) => row(xUrl(p.handle), p.name, at(p), on && '접속 중'))); list.hidden = !l.length; none.hidden = !!l.length;
    none.textContent = G.net.solo ? '혼자 보는 중이라 다른 사원이 없어요. 명함첩에 있는 사원은 여기에 나와요.' : '접속 중이거나 명함첩에 있는 사원 가운데 X 아이디를 적은 사원이 아직 없어요.';
  }
  const official = LINKS.filter((l) => new URL(l.url).hostname === 'x.com'), me = G.me.prof; if (me?.handle) mine.append(row(xUrl(me.handle), '내 프로필', `@${me.handle}`));
  sync(); fill(); const t = setInterval(fill, 5000); // 들고 나는 사원을 맞춘다
  return {
    el: h('div', { className: 'xApp' },
      h('section', { className: 'xNew' }, area, h('div', { className: 'xOpt' }, h('label', {}, tag, h('span', { textContent: TAG })), left), post, h('p', { className: 'note', textContent: '글이 채워진 X 창이 열려요. 올리기는 거기서 직접 눌러 주세요.' })),
      h('section', {}, h('h3', { textContent: '사장컴퍼니 공식 계정' }), h('ul', { className: 'dvList' }, ...official.map((l) => row(l.url, l.name, '@' + new URL(l.url).pathname.slice(1))))),
      h('section', {}, h('h3', { textContent: '동료 사원' }), me?.handle && mine, list, none)),
    close: () => clearInterval(t),
  };
}
