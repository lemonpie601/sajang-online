// 책 속에 들어가는 작은 그림. 100x100 칸 안의 선 그림이고, 화면에는 SVG 로, 표지와 손에 든 책에는 캔버스로 그린다.
// 한 획 = [길, 채움(없으면 0), 선 굵기(기본 2.6)]. 채움 1 은 종이색, 2 는 옅은 회색, 3 은 먹색
const ring = (x, y, r) => `M${x} ${y - r}A${r} ${r} 0 1 1 ${x - 0.01} ${y - r}Z`;
export const PICS = {
  pot: [['M49 55C44 38 33 27 19 27C21 42 32 53 49 55Z', 2], ['M51 55C55 33 67 21 82 21C82 40 70 53 51 55Z', 1], ['M50 56C45 38 46 20 51 8C60 22 58 42 50 56Z', 1], ['M50 56V34M46 52C40 45 34 39 28 34M54 51C60 42 67 34 74 28', 0, 1.6], ['M24 55H76V64H24Z', 1], ['M28 64H72L66 92H34Z', 1], ['M62 64H72L66 92H58Z', 2, 0]],
  copier: [['M14 40H86V90H14Z', 1], ['M18 26H80L86 40H14Z', 2], ['M22 18H72L76 26H20Z', 1], ['M62 46H80V54H62Z', 3], ['M66 50H70M73 50H76', 0, 1.6], ['M14 64H86M14 77H86', 0, 2], ['M42 70.5H58M42 83.5H58', 0, 3], ['M20 46H54V58L20 60Z', 1, 2], ['M25 50H48M25 54H42', 0, 1.4]],
  broom: [['M78 6L48 54', 0, 7], ['M40 48L60 60L54 68L34 56Z', 3], ['M34 56L54 68L40 94L12 78Z', 1], ['M39 60L22 83M45 64L30 89M50 67L37 92', 0, 1.5], ['M66 88C70 84 76 84 80 88M72 80C75 77 79 77 82 80', 0, 1.8]],
  lift: [['M16 8H84V94H16Z', 2], ['M24 26H76V94H24Z', 1], ['M50 26V94', 0], ['M36 12H64V21H36Z', 3], ['M46 18.5L50 14L54 18.5', 0, 1.6], ['M30 36V84M70 36V84', 0, 1.2]],
  stairs: [['M10 90V74H28V58H46V42H64V26H90V90Z', 1], ['M28 74V90M46 58V90M64 42V90', 0, 1.2], ['M12 60L60 14M12 60V74M36 37V58M60 14V26', 0, 2.2]],
  chair: [['M30 10H64V46H30Z', 2], ['M26 50H72V60H26Z', 1], ['M47 60V74M28 84L47 74L70 84M47 74V86', 0, 3], [ring(28, 88, 4), 3, 1], [ring(47, 90, 4), 3, 1], [ring(70, 88, 4), 3, 1]],
  sofa: [['M16 56V40C16 30 22 26 30 26H70C78 26 84 30 84 40V56Z', 2], ['M18 56H82V78H18Z', 1], ['M7 48C7 42 19 42 19 48V80H7Z', 1], ['M81 48C81 42 93 42 93 48V80H81Z', 1], ['M50 56V78M50 28V54M20 80V88M80 80V88', 0, 2]],
  clock: [[ring(50, 50, 38), 1, 3.4], [ring(50, 50, 31), 1, 1.2], ['M50 50V28M50 50L66 58', 0, 3.4], ['M50 22V26M50 74V78M22 50H26M74 50H78', 0, 2.2], [ring(50, 50, 2.6), 3, 1]],
  key: [[ring(30, 32, 19), 1, 3], [ring(30, 32, 8), 2, 2.4], ['M43 46L84 87M70 73L79 64M78 81L87 72', 0, 5]],
  drawer: [['M12 12H88V34H12Z', 1], ['M8 40H92V80H8Z', 1, 3], ['M14 34H86L92 40H8Z', 3, 1], ['M42 58H58V64H42Z', 2], ['M12 80V92M88 80V92', 0, 3.4], ['M42 21H58', 0, 3.4], ['M22 38L30 32H46L42 38Z', 1, 1.6]],
  salt: [['M32 38H68L74 90H26Z', 1], ['M32 38C32 16 68 16 68 38Z', 2], ['M42 27H42.1M50 23H50.1M58 27H58.1M46 32H46.1M54 32H54.1', 0, 3.6], ['M35 54H65V74H35Z', 1, 2], ['M41 64H59', 0, 2]],
  moon: [['M60 10A40 40 0 1 0 90 62A33 33 0 0 1 60 10Z', 1, 3], ['M78 14L81 23L90 26L81 29L78 38L75 29L66 26L75 23Z', 3, 1], ['M34 44A5 5 0 1 0 34.1 44Z M46 66A7 7 0 1 0 46.1 66Z', 2, 1.4]],
  door: [['M22 8H78V94H22Z', 3, 2], ['M22 8L58 18V104L22 94Z', 1], ['M50 58V64', 0, 4], ['M30 24L50 29V50L30 46Z M30 58L50 63V88L30 82Z', 0, 1.4]],
  feather: [['M82 8C48 10 22 38 26 72C54 74 80 48 82 8Z', 3, 1], ['M14 92L66 26', 0, 2.4], ['M34 66L30 54M42 56L38 40M50 46L49 30M40 62L56 62M50 50L68 46', 0, 1]],
  horn: [['M50 92V70M50 70C30 66 20 46 22 18M22 44C14 40 9 33 8 24M27 56C36 48 39 37 36 26M50 70C70 66 80 46 78 18M78 44C86 40 91 33 92 24M73 56C64 48 61 37 64 26', 0, 6]],
  glove: [['M34 78V58C26 54 19 46 17 37C22 32 29 36 35 45V20C35 13 44 13 44 20V40V12C44 5 53 5 53 12V40V17C53 10 62 10 62 17V44V28C62 21 71 21 71 28V58C71 68 68 74 65 78Z', 1, 3], ['M31 78H68V93H31Z', 2, 3], ['M38 82V89M45 82V89M52 82V89M59 82V89', 0, 1.4], ['M46 12L50 9M46 16L52 12', 0, 1.6]],
  knob: [['M32 8H68V92H32Z', 2, 3], [ring(50, 38, 17), 1, 3.4], ['M40 32C43 27 48 25 53 26', 0, 2.2], [ring(50, 70, 4), 3, 1], ['M50 72V80', 0, 4]],
  sign: [['M50 52V94M36 94H64', 0, 4], ['M10 14H90V54H10Z', 3, 2], ['M24 34H68M58 24L70 34L58 44', 0, 4, 1]],
  bear: [['M50 46C70 46 80 62 76 76C71 92 29 92 24 76C20 62 30 46 50 46Z', 3, 1], ...[[16, 48, 6.5], [30, 30, 8], [50, 23, 8.5], [70, 30, 8], [84, 48, 6.5]].map(([x, y, r]) => [ring(x, y, r), 3, 1])],
  paw: [['M50 52C64 52 74 64 71 74C68 86 58 80 50 80C42 80 32 86 29 74C26 64 36 52 50 52Z', 3, 1], ...[[21, 52, 8], [38, 32, 9], [62, 32, 9], [79, 52, 8]].map(([x, y, r]) => [ring(x, y, r), 3, 1])],
};
// 물건 그림(itemart.js)에 있는 이름. 이쪽은 색이 있다
export const ITEM_PICS = new Set(['americano', 'latte', 'cocoa', 'mix', 'tea', 'water', 'cola', 'juice', 'milk', 'gimbap', 'saltyrice', 'bread', 'cake', 'noodle', 'icecream', 'candy', 'doc', 'book', 'pen', 'stamp', 'box', 'umbrella', 'flower', 'beardoll', 'emptycup', 'wrapper']);
const FILL = (ink, paper, mid) => [null, paper, mid, ink];
export function drawPic(g, name, x, y, size, { ink = '#17171a', paper = '#ffffff', mid = '#d6d6db', turn = 0, line = 1 } = {}) {
  const l = PICS[name]; if (!l) return; const F = FILL(ink, paper, mid); g.save(); g.translate(x, y); g.rotate(turn); g.scale(size / 100, size / 100); g.translate(-50, -50); g.lineJoin = g.lineCap = 'round';
  for (const [d, f, w = 2.6, inv] of l) { const p = new Path2D(d); if (f) { g.fillStyle = F[f]; g.fill(p); } if (w) { g.lineWidth = w * line; g.strokeStyle = inv ? paper : ink; g.stroke(p); } } g.restore();
}
const NS = 'http://www.w3.org/2000/svg';
export function svgPic(name) {
  const l = PICS[name]; if (!l) return null; const s = document.createElementNS(NS, 'svg'), F = [null, 'var(--paper,#fff)', 'var(--mid,#d9d9de)', 'currentColor']; s.setAttribute('viewBox', '0 0 100 104'); s.setAttribute('aria-hidden', 'true');
  for (const [d, f, w = 2.6, inv] of l) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', f ? F[f] : 'none'); if (w) { p.setAttribute('stroke', inv ? F[1] : 'currentColor'); p.setAttribute('stroke-width', w); p.setAttribute('stroke-linejoin', 'round'); p.setAttribute('stroke-linecap', 'round'); } s.append(p); } return s;
}
