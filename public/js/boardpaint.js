// 화이트보드 그림 그리기. 배경은 비워 두어 3D 판의 빛이 그대로 비친다. 지우개는 그린 사원 자신의 선만 지운다.
import { INKS, NIBS, RUB, TALL } from './boardcore.js';
const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c.getContext('2d', { willReadFrequently: true }), c]; }; // 그래픽 메모리를 쓰지 않게 CPU 에 둔다
export class Ink {
  // k: 좌표 1 이 몇 픽셀인가. hide(by): 그 사원의 그림을 감출까
  constructor(W, k = 0.5, hide = () => false) { this.k = k; this.hide = hide; this.w = Math.round(W * k); this.h = Math.round(TALL * k); [this.g, this.cv] = make(this.w, this.h); this.pool = []; }
  // 선이 닿는 네모 [왼, 위, 오른, 아래](픽셀). 늘어난 만큼만 다시 잰다
  box(st) { const b = (st.bb ||= { n: 0, x: 0, y: 0, r: [1e9, 1e9, -1e9, -1e9] }), { p } = st, r = b.r; for (; b.n < p.length; b.n += 2) { b.x += p[b.n]; b.y += p[b.n + 1]; r[0] = Math.min(r[0], b.x); r[1] = Math.min(r[1], b.y); r[2] = Math.max(r[2], b.x); r[3] = Math.max(r[3], b.y); } return this.grow(r, st.w); }
  grow(r, w) { const o = NIBS[w] / 2 + 3, { k } = this; return [Math.max(0, Math.floor((r[0] - o) * k)), Math.max(0, Math.floor((r[1] - o) * k)), Math.min(this.w, Math.ceil((r[2] + o) * k)), Math.min(this.h, Math.ceil((r[3] + o) * k))]; }
  // 선 하나. from 부터 이어서 그릴 수 있다: {i:몇 번째 숫자부터, x, y:그 앞 점}
  line(g, st, from) {
    const { k } = this, { p } = st; let i = from?.i || 2, x = from ? from.x : p[0], y = from ? from.y : p[1]; g.lineCap = g.lineJoin = 'round'; g.lineWidth = NIBS[st.w] * k; g.strokeStyle = g.fillStyle = st.c === RUB ? '#000' : INKS[st.c][0]; g.beginPath();
    if (i >= p.length) { g.arc(x * k, y * k, g.lineWidth / 2, 0, 7); g.fill(); } else { g.moveTo(x * k, y * k); for (; i < p.length; i += 2) g.lineTo((x += p[i]) * k, (y += p[i + 1]) * k); g.stroke(); }
  }
  // 막 늘어난 부분만 그린다. 지우개면 그 둘레를 다시 그린다
  more(st, from, list) {
    if (this.hide(st.by)) return; if (st.c !== RUB) return this.line(this.g, st, from); if (!from) return this.redraw(list, this.box(st)); const r = [from.x, from.y, from.x, from.y]; let { x, y } = from; for (let i = from.i; i < st.p.length; i += 2) { x += st.p[i]; y += st.p[i + 1]; r[0] = Math.min(r[0], x); r[1] = Math.min(r[1], y); r[2] = Math.max(r[2], x); r[3] = Math.max(r[3], y); } this.redraw(list, this.grow(r, st.w));
  }
  // r(픽셀) 안을 처음부터 다시 그린다
  redraw(list, r = [0, 0, this.w, this.h]) {
    const [x, y] = r, w = r[2] - x, h = r[3] - y, { g } = this; if (w <= 0 || h <= 0) return; const L = list.filter((st) => { if (this.hide(st.by)) return false; const b = this.box(st); return b[0] < r[2] && b[2] > x && b[1] < r[3] && b[3] > y; }), alone = L.every((st) => st.by === L[0].by), clip = (q) => { q.save(); q.beginPath(); q.rect(x, y, w, h); q.clip(); q.clearRect(x, y, w, h); return q; };
    clip(g); if (alone || !L.some((st) => st.c === RUB)) { for (const st of L) { g.globalCompositeOperation = st.c === RUB ? 'destination-out' : 'source-over'; this.line(g, st); } g.restore(); return; }
    // 여럿이 그렸고 지우개도 썼을 때: 맨 위 선부터 거꾸로, 그린 사원의 지우개 자국(mask)을 뺀 것을 아래에 끼워 넣는다
    let used = 0; const spare = () => clip(this.pool[used++] ||= make(this.w, this.h)[0]), mask = new Map(), tmp = spare();
    for (let i = L.length - 1; i >= 0;) { const st = L[i]; if (st.c === RUB) { let m = mask.get(st.by); if (!m) mask.set(st.by, m = spare()); this.line(m, st); i--; continue; }
      let j = i; while (j && L[j - 1].by === st.by && L[j - 1].c !== RUB) j--; const m = mask.get(st.by); g.globalCompositeOperation = 'destination-over'; if (m) { let q = [1e9, 1e9, 0, 0]; for (let k = j; k <= i; k++) { const b = this.box(L[k]); q = [Math.min(q[0], b[0]), Math.min(q[1], b[1]), Math.max(q[2], b[2]), Math.max(q[3], b[3])]; } q = [Math.max(q[0], x), Math.max(q[1], y)].concat(Math.min(q[2], r[2]) - Math.max(q[0], x), Math.min(q[3], r[3]) - Math.max(q[1], y)); // 이 선들이 닿는 곳만 옮긴다
        tmp.globalCompositeOperation = 'source-over'; tmp.clearRect(...q); for (let k = j; k <= i; k++) this.line(tmp, L[k]); tmp.globalCompositeOperation = 'destination-out'; tmp.drawImage(m.canvas, ...q, ...q); g.drawImage(tmp.canvas, ...q, ...q); } else for (let k = i; k >= j; k--) this.line(g, L[k]); i = j - 1; }
    for (let i = 0; i < used; i++) this.pool[i].restore(); g.restore();
  }
}
