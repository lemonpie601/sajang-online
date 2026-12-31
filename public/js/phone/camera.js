// 카메라: 폰을 넣고 게임 화면을 뷰파인더로 바꾼다. 찍는 일은 viewfinder.js 가 한다
import { h } from '../ui.js';
import { icon } from '../icons.js';
import { createViewfinder } from './viewfinder.js';
const why = (G) => { const s = G.state; return !s.renderer ? ['이 브라우저에서는 찍을 수 없어요', '3D 화면을 켤 수 있는 크롬이나 사파리 최신 버전에서 다시 열어 주세요.'] : s.lifts.riding ? ['엘리베이터가 움직이는 중이에요', '문이 열린 뒤에 카메라를 다시 열어 주세요.'] : s.chat ? ['대화하는 중이에요', '대화를 마친 뒤에 카메라를 다시 열어 주세요.'] : null; };
export default function camera({ G, home, exit }) {
  const no = why(G); if (no) return { el: h('div', { className: 'blank' }, icon('camera'), h('strong', { textContent: no[0] }), h('p', { textContent: no[1] })) };
  home(); exit(); (G.finder ||= createViewfinder(G)).open(); return { el: h('div') };
}
