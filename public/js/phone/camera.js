// 카메라: 폰을 넣고 지금 보이는 장면을 찍는다
import { h } from '../ui.js';
export default function camera({ G, exit }) {
  const shoot = () => { exit(); setTimeout(() => G.pic(), 60); };
  return { el: h('div', { className: 'phSnap' }, h('p', { textContent: '지금 보고 있는 장면을 찍어요. 시점을 먼저 맞춰 주세요.' }), h('button', { type: 'button', className: 'main', textContent: '찍기', onclick: shoot })) };
}
