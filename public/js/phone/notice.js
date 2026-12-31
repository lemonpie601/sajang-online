// 회사 공지: ../notices.js 에 적은 공지와 공식 채널. 사내게시판 맨 위에도 같은 조각을 쓴다
import { h } from '../ui.js';
import { icon } from '../icons.js';
import { LINKS, NOTICES } from '../notices.js';

const link = (url, ...kids) => h('a', { href: url, target: '_blank', rel: 'noopener' }, ...kids, icon('out'));
// 공지 줄. n 은 보여 줄 수(새것부터)
export const notices = (n = NOTICES.length) => h('ul', { className: 'ptNote' }, ...NOTICES.slice(0, n).map((x) => h('li', {}, link(x.url, h('em', { textContent: '공지' }), h('span', { textContent: x.text }), h('time', { textContent: x.date })))));
export const channels = () => h('ul', { className: 'ptLinks' }, ...LINKS.map((l) => h('li', {}, link(l.url, h('span', { textContent: l.name })))));

export default function notice() {
  return { el: h('div', { className: 'ptAllNote' }, h('h3', { textContent: '공지' }), NOTICES.length ? notices() : h('p', { className: 'note', textContent: '지금은 올라온 공지가 없어요.' }), h('h3', { textContent: '사장컴퍼니 공식 채널' }), channels(), h('p', { className: 'note', textContent: '누르면 새 창에서 열려요.' })) };
}
