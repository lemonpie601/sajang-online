// 사내 컴퓨터의 마우스 포인터. 그림으로 그려 CSS 커서로 쓰므로 진짜 마우스와 똑같이 빠르다. 누를 수 있는 것 위에서는 꼬리에 별이 켜진다
// 어두운 바탕과 흰 종이 위에서 모두 보이게 흰 화살에 검은 테두리를 두른다
const SIZE = 32, TIP = [4, 3];
function draw(k, lit) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = SIZE * k; g.scale(k, k); g.lineJoin = 'round';
  const arrow = new Path2D('M4 3L23.5 12.3L14.6 15.1L10.6 23.6Z'), star = new Path2D('M23 15.6Q23.9 22.100 30.4 23Q23.9 23.900 23 30.400Q22.100 23.900 15.600 23Q22.100 22.100 23 15.600Z');
  g.strokeStyle = '#08080a'; g.lineWidth = 3.4; g.stroke(arrow); if (lit) { g.lineWidth = 3; g.stroke(star); } g.fillStyle = '#fff'; g.fill(arrow); g.strokeStyle = '#fff'; g.lineWidth = 0.8; g.stroke(arrow); if (lit) { g.fillStyle = '#fff'; g.fill(star); } return c.toDataURL();
}
let made = null;
const value = (lit, last) => { const at = `${TIP.join(' ')}, ${last}`, sharp = `image-set(url(${draw(1, lit)}) 1x, url(${draw(2, lit)}) 2x) ${at}`; return CSS.supports('cursor', sharp) ? sharp : `url(${draw(1, lit)}) ${at}`; };
export function pointers(el) { try { made ||= [value(false, 'default'), value(true, 'pointer')]; } catch { return; } el.style.setProperty('--cur', made[0]); el.style.setProperty('--curGo', made[1]); }
