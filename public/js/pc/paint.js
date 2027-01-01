// 그림판: 960x600 흰 종이 한 장. 연필, 붓, 지우개, 물감통, 선과 도형, 그리고 종이에 찍는 도장. 창을 닫아도 그림은 이번에 접속해 있는 동안 그대로 있다(kept)
// 종이 위에 투명한 판(over)을 하나 겹쳐, 놓기 전의 도형과 도장을 거기에 그린다. 되돌리기는 바뀐 네모만 색이 이어지는 길이로 줄여(pack) 들고 있는다
import { h, toast } from '../ui.js';
import { icon } from '../icons.js';
import { store } from '../net.js';
import { saveImage } from '../tweet.js';
import * as photos from '../phone/photos.js';

export const W = 960, H = 600, STEPS = 10;
const INKS = [['#111114', '검정'], ['#55565d', '짙은 회색'], ['#9a9ca4', '회색'], ['#d5d6da', '옅은 회색'], ['#ffffff', '하양'], ['#b23a34', '도장 빨강'], ['#c98456', '벽돌색'], ['#cfae55', '겨자색'], ['#7d9a72', '풀색'], ['#5b8aa6', '물색'], ['#3a4a73', '남색'], ['#94708f', '자주색']];
const THIN = [2, 5, 10, 18], TOOLS = { pen: ['연필', 'edit', THIN], brush: ['붓', 'brush', [10, 20, 36, 60]], rub: ['지우개', 'eraser', [16, 34, 64, 110]], fill: ['물감통', 'bucket'], line: ['직선', 'line', THIN], rect: ['네모', 'rect', THIN], oval: ['동그라미', 'oval', THIN] };
const NIBS = ['가늘게', '보통', '굵게', '아주 굵게'], FREE = new Set(['pen', 'brush', 'rub']), TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ── 도장 ── 가운데가 0, 반지름 100 인 자리에 그린다. 색은 고른 색 그대로 */
const spark = (g, x, y, r, k = 0.13) => { g.moveTo(x, y - r); g.quadraticCurveTo(x + r * k, y - r * k, x + r, y); g.quadraticCurveTo(x + r * k, y + r * k, x, y + r); g.quadraticCurveTo(x - r * k, y + r * k, x - r, y); g.quadraticCurveTo(x - r * k, y - r * k, x, y - r); g.closePath(); }, disc = (g, x, y, r, back) => { g.moveTo(x + r, y); g.arc(x, y, r, 0, back ? -TAU : TAU, !!back); g.closePath(); }, egg = (g, x, y, a, b, t) => { g.moveTo(x + a * Math.cos(t), y + a * Math.sin(t)); g.ellipse(x, y, a, b, t, 0, TAU); g.closePath(); };
export const STAMPS = {
  star: ['별', (g) => { spark(g, 0, 0, 98); g.fill(); }],
  heart: ['하트', (g) => { g.moveTo(0, 86); g.bezierCurveTo(-128, 2, -84, -98, 0, -42); g.bezierCurveTo(84, -98, 128, 2, 0, 86); g.fill(); }],
  seal: ['결재', (g) => { g.lineWidth = 9; disc(g, 0, 0, 92); g.stroke(); g.beginPath(); g.lineWidth = 3.5; disc(g, 0, 0, 79); g.stroke(); g.font = '900 64px "Noto Serif KR","Apple SD Gothic Neo","Malgun Gothic",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('결재', 0, 3); }],
  paw: ['발바닥', (g) => { g.moveTo(0, 0); g.bezierCurveTo(38, 0, 70, 46, 48, 74); g.bezierCurveTo(32, 92, 14, 74, 0, 74); g.bezierCurveTo(-14, 74, -32, 92, -48, 74); g.bezierCurveTo(-70, 46, -38, 0, 0, 0); for (const s of [-1, 1]) { egg(g, 68 * s, -12, 19, 27, 0.5 * s); egg(g, 27 * s, -54, 21, 30, 0.14 * s); } g.fill(); }],
  cloud: ['구름', (g) => { disc(g, -50, 18, 38); disc(g, -8, -14, 50); disc(g, 50, 14, 40); g.rect(-50, 14, 100, 42); disc(g, 4, 20, 36); g.fill(); }],
  sparkle: ['반짝이', (g) => { spark(g, -18, 14, 76, 0.1); spark(g, 58, -58, 38, 0.1); spark(g, 62, 64, 26, 0.1); g.fill(); }],
  flower: ['꽃', (g) => { disc(g, 0, 0, 44); for (let i = 0; i < 5; i++) { const a = -TAU / 4 + (i * TAU) / 5; disc(g, Math.cos(a) * 57, Math.sin(a) * 57, 35); } disc(g, 0, 0, 19, true); g.fill(); }],
};
const SPAN = [28, 46, 74, 116]; // 도장의 반지름
export function stamp(g, kind, x, y, r, tilt, ink) { g.save(); g.translate(x, y); g.rotate(tilt); g.scale(r / 100, r / 100); g.fillStyle = g.strokeStyle = ink; g.beginPath(); STAMPS[kind][1](g); g.restore(); }

/* ── 점으로 하는 일 ── 점 하나는 32비트 숫자 하나(ABGR) */
export const word = (hex) => { const n = parseInt(hex.slice(1), 16); return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; };
// 네모 안을 [길이, 색, 길이, 색...] 으로 줄인다. 그림은 거의 같은 색이 이어져서 수십 분의 일이 된다
export function pack(px, stride, [x, y, w, t]) {
  const each = (f) => { let c = px[y * stride + x], n = 0; for (let j = 0; j < t; j++) for (let i = (y + j) * stride + x, e = i + w; i < e; i++) { if (px[i] === c) n++; else { f(n, c); c = px[i]; n = 1; } } f(n, c); };
  let k = 0; each(() => { k += 2; }); const runs = new Uint32Array(k); k = 0; each((n, c) => { runs[k++] = n; runs[k++] = c; }); return { x, y, w, h: t, runs };
}
export function unpack({ w, h: t, runs }) { const px = new Uint32Array(w * t); for (let k = 0, i = 0; k < runs.length; k += 2) px.fill(runs[k + 1], i, (i += runs[k])); return px; }
// 이어진 같은 색을 ink 로 채우고 바뀐 네모를 돌려준다. 선 가장자리의 흐린 점은 선이 섞인 만큼만 물들여 하얀 테가 남지 않는다
export function flood(px, w, t, x, y, ink, tol = 48) {
  const from = px[y * w + x]; if (from === ink) return null; const part = (p, s) => (p >>> s) & 255, off = (p) => (p === from ? 0 : Math.max(Math.abs(part(p, 0) - part(from, 0)), Math.abs(part(p, 8) - part(from, 8)), Math.abs(part(p, 16) - part(from, 16))));
  const seen = new Uint8Array(w * t), like = (i) => !seen[i] && off(px[i]) <= tol, todo = [y * w + x], last = w * (t - 1); let x0 = x, x1 = x, y0 = y, y1 = y;
  while (todo.length) {
    let i = todo.pop(); if (!like(i)) continue; const row = i - (i % w), end = row + w; while (i > row && like(i - 1)) i--; x0 = Math.min(x0, i - row); y0 = Math.min(y0, row / w); y1 = Math.max(y1, row / w); let a = false, b = false;
    for (; i < end && like(i); i++) { seen[i] = 1; if (i >= w) { const u = like(i - w); if (u && !a) todo.push(i - w); a = u; } if (i < last) { const d = like(i + w); if (d && !b) todo.push(i + w); b = d; } } x1 = Math.max(x1, i - 1 - row);
  }
  const edge = [], tone = []; // 먼저 다 재고 나서 칠한다
  for (let j = Math.max(0, y0 - 1); j <= Math.min(t - 1, y1 + 1); j++) for (let i = Math.max(0, x0 - 1); i <= Math.min(w - 1, x1 + 1); i++) {
    const n = j * w + i; if (seen[n] || !((i && seen[n - 1]) || (i < w - 1 && seen[n + 1]) || (j && seen[n - w]) || (j < t - 1 && seen[n + w]))) continue;
    const d = off(px[n]); let far = d; for (let b = Math.max(0, j - 1); b <= Math.min(t - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(w - 1, i + 1); a++) far = Math.max(far, off(px[b * w + a])); const k = 1 - d / far; if (k <= 0) continue;
    let p = 255 << 24; for (const s of [0, 8, 16]) p |= clamp(Math.round(part(px[n], s) + (part(ink, s) - part(from, s)) * k), 0, 255) << s; edge.push(n); tone.push(p >>> 0);
  }
  for (let n = 0; n < seen.length; n++) if (seen[n]) px[n] = ink; edge.forEach((n, i) => { px[n] = tone[i]; }); return [x0 - 1, y0 - 1, x1 + 2, y1 + 2];
}

const sheet = (opt) => { const c = h('canvas', { width: W, height: H }); return [c, c.getContext('2d', opt)]; };
let kept = null; // { card, cv, g, undo, redo, tool, ink, mix, size }
function fresh() { const [cv, g] = sheet({ alpha: false, willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); return { card: store.card, cv, g, undo: [], redo: [], tool: 'pen', ink: INKS[0][0], mix: '#6b5b8c', size: 1 }; } // 점을 자주 읽으니 그래픽 메모리를 쓰지 않는다

export default function paint({ G, sfx }) {
  const S = kept?.card === store.card ? kept : (kept = fresh()), { cv, g } = S, [over, top] = sheet(); let act = null, carry = null, hauled = false, shown = false, keyed = false, kx = W / 2, ky = H / 2, tilt = 0, drew = FREE.has(S.tool) && S.tool !== 'rub' ? S.tool : 'pen';
  const isStamp = () => !!STAMPS[S.tool], wide = () => TOOLS[S.tool]?.[2]?.[S.size] || 0, roll = () => { tilt = (Math.random() - 0.5) * 0.3; }, sync = () => { back.disabled = !S.undo.length; again.disabled = !S.redo.length; }; roll();

  /* 되돌리기 */
  const shot = () => new Uint32Array(g.getImageData(0, 0, W, H).data.buffer);
  function keep(before, [x0, y0, x1, y1]) { const x = clamp(Math.floor(x0), 0, W), y = clamp(Math.floor(y0), 0, H), w = clamp(Math.ceil(x1), 0, W) - x, t = clamp(Math.ceil(y1), 0, H) - y; if (w <= 0 || t <= 0) return; S.undo.push(pack(before, W, [x, y, w, t])); if (S.undo.length > STEPS) S.undo.shift(); S.redo.length = 0; sync(); }
  function swap(from, to) {
    if (act || !from.length) return; const p = from.pop(), now = new Uint32Array(g.getImageData(p.x, p.y, p.w, p.h).data.buffer); to.push({ ...pack(now, p.w, [0, 0, p.w, p.h]), x: p.x, y: p.y });
    g.putImageData(new ImageData(new Uint8ClampedArray(unpack(p).buffer), p.w, p.h), p.x, p.y); sync(); sfx('page');
  }

  /* 그리기. 마우스, 손가락, 글쇠가 모두 begin, go, end 를 쓴다 */
  const grow = (x, y, r) => { const b = act.box; b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], y - r); b[2] = Math.max(b[2], x + r); b[3] = Math.max(b[3], y + r); };
  const dot = (x, y, w) => { g.beginPath(); g.arc(x, y, w / 2, 0, TAU); g.fill(); grow(x, y, w / 2 + 2); };
  function begin(x, y, by, { pressure = 0, pen = false, at = 0 } = {}) {
    if (act) return; const t = S.tool, free = FREE.has(t);
    if (t === 'fill') { if (x < 0 || y < 0 || x >= W || y >= H) return; const img = g.getImageData(0, 0, W, H), px = new Uint32Array(img.data.buffer), before = px.slice(), box = flood(px, W, H, x | 0, y | 0, word(S.ink)); if (box) { g.putImageData(img, 0, 0); keep(before, box); sfx('put_down'); } return; }
    act = { t, by, x, y, lx: x, ly: y, mx: x, my: y, ex: x, ey: y, at, w: 0, far: false, box: [1e9, 1e9, -1e9, -1e9], before: free ? shot() : null };
    if (free) { g.lineCap = g.lineJoin = 'round'; g.fillStyle = g.strokeStyle = t === 'rub' ? '#fff' : S.ink; act.w = wide() * (t === 'brush' ? (pen ? clamp(pressure * 1.5, 0.2, 1.3) : 0.55) : 1); dot(x, y, act.w); }
    see(x, y);
  }
  // 점과 점의 가운데를 잇는 곡선이라 빨리 그어도 꺾이지 않는다. 붓은 빠를수록 가늘고, 펜이면 누르는 힘을 따른다
  function go(x, y, { shift = false, pressure = 0, pen = false, at = 0 } = {}) {
    if (!act) return; act.ex = x; act.ey = y; act.shift = shift; if (Math.hypot(x - act.x, y - act.y) > 3) act.far = true; if (!FREE.has(act.t)) return; const d = Math.hypot(x - act.lx, y - act.ly); if (d < 0.8) return;
    const { lx, ly, mx, my } = act, nx = (lx + x) / 2, ny = (ly + y) / 2, r = wide(); let w = r;
    if (act.t === 'brush') { const v = d / Math.max(4, at - act.at), goal = r * (pen ? clamp(pressure * 1.5, 0.15, 1.3) : clamp(1.12 - v * 0.16, 0.3, 1.1)); w = act.w + (goal - act.w) * 0.3; taper(mx, my, lx, ly, nx, ny, act.w, w); } else { g.lineWidth = r; g.beginPath(); g.moveTo(mx, my); g.quadraticCurveTo(lx, ly, nx, ny); g.stroke(); }
    for (const [a, b] of [[lx, ly], [nx, ny]]) grow(a, b, Math.max(w, act.w) / 2 + 2); Object.assign(act, { lx: x, ly: y, mx: nx, my: ny, w, at });
  }
  function taper(x0, y0, cx, cy, x1, y1, w0, w1) {
    const n = clamp(Math.ceil((Math.hypot(cx - x0, cy - y0) + Math.hypot(x1 - cx, y1 - cy)) / Math.max(2, Math.min(w0, w1) * 0.4)), 1, 28); let px = x0, py = y0;
    for (let i = 1; i <= n; i++) { const k = i / n, q = 1 - k, x = q * q * x0 + 2 * q * k * cx + k * k * x1, y = q * q * y0 + 2 * q * k * cy + k * k * y1; g.lineWidth = Math.max(0.6, w0 + (w1 - w0) * k); g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke(); px = x; py = y; }
  }
  // 도형 하나. shift 를 누르면 반듯하게
  function shape(q) {
    let { x, y, ex, ey } = act; if (act.shift) { const dx = ex - x, dy = ey - y; if (act.t === 'line') { const a = Math.round(Math.atan2(dy, dx) / (TAU / 8)) * (TAU / 8), l = Math.hypot(dx, dy); ex = x + Math.cos(a) * l; ey = y + Math.sin(a) * l; } else { const s = Math.max(Math.abs(dx), Math.abs(dy)); ex = x + (dx < 0 ? -s : s); ey = y + (dy < 0 ? -s : s); } }
    q.strokeStyle = S.ink; q.lineWidth = wide(); q.lineCap = 'round'; q.lineJoin = act.t === 'rect' ? 'miter' : 'round'; q.beginPath(); if (act.t === 'line') { q.moveTo(x, y); q.lineTo(ex, ey); } else if (act.t === 'rect') q.rect(Math.min(x, ex), Math.min(y, ey), Math.abs(ex - x), Math.abs(ey - y)); else q.ellipse((x + ex) / 2, (y + ey) / 2, Math.abs(ex - x) / 2, Math.abs(ey - y) / 2, 0, 0, TAU); q.stroke(); const r = wide() + 2; return [Math.min(x, ex) - r, Math.min(y, ey) - r, Math.max(x, ex) + r, Math.max(y, ey) + r];
  }
  function end(drop) {
    if (!act) return; const a = act;
    if (FREE.has(a.t)) { if (a.far) { if (a.t === 'brush') taper(a.mx, a.my, (a.mx + a.lx) / 2, (a.my + a.ly) / 2, a.lx, a.ly, a.w, a.w * 0.3); else { g.lineWidth = wide(); g.beginPath(); g.moveTo(a.mx, a.my); g.lineTo(a.lx, a.ly); g.stroke(); } grow(a.lx, a.ly, a.w / 2 + 2); } act = null; keep(a.before, a.box); }
    else if (drop) act = null;
    else if (STAMPS[a.t]) { act = null; press(a.t, a.ex, a.ey); }
    else if (a.far) { const before = shot(), box = shape(g); act = null; keep(before, box); } else act = null;
  }
  function press(kind, x, y) { const before = shot(), r = SPAN[S.size]; stamp(g, kind, x, y, r, tilt, S.ink); keep(before, [x - r * 1.5, y - r * 1.5, x + r * 1.5, y + r * 1.5]); roll(); sfx('stamp'); }

  /* 겹친 판: 놓기 전의 도형, 따라다니는 도장, 지우개와 붓의 크기, 글쇠로 그릴 때의 자리 */
  function see(x, y) {
    if (shown) { top.clearRect(0, 0, W, H); shown = false; } if (x === undefined) return; const t = act?.t || S.tool;
    if (STAMPS[t]) { top.globalAlpha = act ? 0.92 : 0.5; stamp(top, t, x, y, SPAN[S.size] * (act ? 1.06 : 1), tilt, S.ink); top.globalAlpha = 1; shown = true; } else if (act && !FREE.has(t)) { shape(top); shown = true; }
    if ((t === 'rub' || t === 'brush') && !(act && t === 'brush')) { const r = wide() / 2; for (const [c, k] of [['#fff', 1], ['#111', 0]]) { top.strokeStyle = c; top.lineWidth = 1.5; top.beginPath(); top.arc(x, y, r + k * 1.5, 0, TAU); top.stroke(); } shown = true; }
    if (keyed) { for (const [c, w] of [['#fff', 5], ['#111', 2]]) { top.strokeStyle = c; top.lineWidth = w; top.beginPath(); top.moveTo(x - 16, y); top.lineTo(x + 16, y); top.moveTo(x, y - 16); top.lineTo(x, y + 16); top.stroke(); } shown = true; }
  }
  const spot = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) * W) / (r.width || 1), ((e.clientY - r.top) * H) / (r.height || 1)]; }, how = (e) => ({ shift: e.shiftKey, pressure: e.pressure, pen: e.pointerType === 'pen', at: e.timeStamp });
  const stage = h('div', { className: 'pmPaintStage' }, cv, over);
  const onDown = (e) => { if (e.button || act) return; e.preventDefault(); cv.focus({ preventScroll: true }); keyed = false; try { cv.setPointerCapture(e.pointerId); } catch { /* 이미 뗀 손가락 */ } begin(...spot(e), e.pointerId, how(e)); };
  const onMove = (e) => { if (act) { if (act.by !== e.pointerId) return; const l = FREE.has(act.t) ? e.getCoalescedEvents?.() : null; for (const q of l?.length ? l : [e]) go(...spot(q), how(q)); see(...spot(e)); } else if (e.pointerType !== 'touch') { keyed = false; see(...spot(e)); } };
  const onUp = (e) => { if (act?.by !== e.pointerId) return; if (e.type === 'pointerup') go(...spot(e), how(e)); end(e.type !== 'pointerup'); e.pointerType === 'touch' || e.type !== 'pointerup' ? see() : see(...spot(e)); };
  // 글쇠: 화살표로 옮기고 스페이스로 대고 뗀다
  const onKey = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], k = e.shiftKey ? 40 : 10;
    if (d) { keyed = true; kx = clamp(kx + d[0] * k, 0, W - 1); ky = clamp(ky + d[1] * k, 0, H - 1); if (act?.by === 'key') go(kx, ky, { at: e.timeStamp }); }
    else if (e.key === ' ' || e.key === 'Enter') { if (!e.repeat) { keyed = true; if (act?.by === 'key') end(); else { begin(kx, ky, 'key', { at: e.timeStamp }); if (isStamp()) end(); } } }
    else if (e.key === 'Escape' && act?.by === 'key') end(true); else return;
    e.preventDefault(); e.stopPropagation(); see(kx, ky);
  };
  const off = new AbortController(), on = (t, f) => cv.addEventListener(t, f, { signal: off.signal }); // 종이는 다음에 열 때 다시 쓰므로 듣던 것을 떼어 낸다
  on('pointerdown', onDown); on('pointermove', onMove); on('pointerup', onUp); on('pointercancel', onUp); on('pointerleave', () => { if (!act) see(); }); on('keydown', onKey); on('blur', () => { if (act?.by === 'key') end(); keyed = false; if (!act) see(); });
  cv.className = 'pmPaintPaper'; cv.tabIndex = 0; cv.setAttribute('role', 'application'); cv.setAttribute('aria-label', '그림 종이. 화살표로 옮기고 스페이스로 그려요'); over.className = 'pmPaintOver'; over.setAttribute('aria-hidden', 'true');

  /* 도구와 색 */
  const B = new Map(), tap = (key, ic, name, run, extra = {}, ...more) => { const b = h('button', { type: 'button', title: name, 'aria-label': name, onclick: run, ...extra }, ic ? icon(ic) : null, ...more); if (key) B.set(key, b); return b; };
  const mark = (v, l) => { for (const k of l) B.get(k).setAttribute('aria-pressed', String(k === v)); }, tools = Object.keys(TOOLS), stamps = Object.keys(STAMPS);
  function pick(t, quiet) { end(true); S.tool = t; if (t !== 'rub' && !STAMPS[t]) drew = t; mark(t, [...tools, ...stamps]); stage.classList.toggle('bare', t === 'rub' || t === 'brush' || !!STAMPS[t]); for (let i = 0; i < 4; i++) B.get(`n${i}`).disabled = t === 'fill'; see(); if (!quiet) sfx('ui_click'); }
  const hue = () => { mark(S.ink, INKS.map(([k]) => k)); mix.classList.toggle('on', !INKS.some(([k]) => k === S.ink)); };
  function color(c, quiet) { S.ink = c; hue(); if (S.tool === 'rub') pick(drew, true); if (!quiet) sfx('ui_click'); } // 지우개를 들고 색을 고르면 쓰던 연필이나 붓으로 돌아간다
  function nib(i, quiet) { S.size = i; mark(`n${i}`, [0, 1, 2, 3].map((k) => `n${k}`)); see(); if (!quiet) sfx('ui_click'); }
  const face = (k) => { const c = h('canvas', { width: 64, height: 64 }), q = c.getContext('2d'), draw = () => { q.clearRect(0, 0, 64, 64); stamp(q, k, 32, 32, 29, 0, '#f4f4f6'); }; draw(); return [c, draw]; }, faces = Object.fromEntries(stamps.map((k) => [k, face(k)]));
  document.fonts?.load?.('900 64px "Noto Serif KR"', '결재').then(() => faces.seal[1]()).catch(() => {});
  const ball = h('i', { className: 'pmPaintBall' }), well = h('input', { type: 'color', value: S.mix, 'aria-label': '다른 색 고르기', oninput: () => { S.mix = well.value; ball.style.setProperty('--c', S.mix); color(S.mix, true); }, onclick: () => color(S.mix, true) }), mix = h('label', { className: 'pmPaintMix', title: '다른 색 고르기' }, ball, h('span', { textContent: '다른 색' }), well); ball.style.setProperty('--c', S.mix);
  const back = tap('', 'undo', '되돌리기', () => swap(S.undo, S.redo)), again = tap('', 'undo', '다시 하기', () => swap(S.redo, S.undo), { className: 'flip' }), wipe = tap('', 'trash', '모두 지우기', () => sure(true));
  const label = (ic, text, run) => h('button', { type: 'button', onclick: run }, icon(ic), h('span', { textContent: text }));
  const album = label('image', '사진첩에 넣기', async () => { album.disabled = true; try { const p = await photos.add(cv, { floor: '', room: '그림판' }); sfx('camera_shutter'); toast(p.kept ? '사진첩에 넣었어요.' : '사진첩에 넣었어요. 이 브라우저에는 저장할 수 없어서 창을 닫으면 사라져요.'); } catch (x) { toast(x.message); sfx('error'); } album.disabled = false; });
  // 바탕화면에는 사본을 넘긴다. 이어서 그려도 깔아 둔 그림은 그대로다
  const wall = typeof G.pc?.wall === 'function' && label('pc', '배경으로 쓰기', async () => { const [c, q] = sheet(); q.drawImage(cv, 0, 0); wall.disabled = true; try { if (await G.pc.wall(c) !== false) { toast('바탕화면에 깔았어요.'); sfx('success'); } } catch (x) { toast(x.message); sfx('error'); } wall.disabled = false; });
  const acts = h('div', { className: 'pmPaintActs' }, album, wall, label('save', '그림 저장', () => { sfx('ui_click'); saveImage(cv, 'paint'); }));
  const yes = h('button', { type: 'button', className: 'main', textContent: '지우기', onclick: () => { const before = shot(); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); keep(before, [0, 0, W, H]); sure(false, true); sfx('paper'); } }), ask = h('div', { className: 'pmPaintAsk', role: 'alertdialog', 'aria-label': '모두 지우기', hidden: true }, h('p', { textContent: '그림을 모두 지울까요?' }), yes, h('button', { type: 'button', textContent: '그만두기', onclick: () => sure(false) }));
  function sure(o, done) { if (o === !ask.hidden) return; end(true); ask.hidden = !o; acts.hidden = o; if (!done) sfx('ui_click'); (o ? yes : wipe).focus({ preventScroll: true }); }

  /* 도장은 종이까지 끌고 가서 놓아도 찍힌다 */
  const ghost = h('div', { className: 'pmPaintCarry', hidden: true }), tray = h('div', { className: 'pmPaintSet stamps', role: 'group', 'aria-label': '도장', onpointerdown: (e) => { const k = stamps.find((s) => B.get(s).contains(e.target)); hauled = false; if (!k || e.button || carry || act) return; carry = { k, id: e.pointerId, x: e.clientX, y: e.clientY, on: false }; try { B.get(k).setPointerCapture(e.pointerId); } catch { /* 이미 뗀 손가락 */ } }, onpointermove: haul, onpointerup: drop, onpointercancel: drop }, ...stamps.map((k) => tap(k, '', `${STAMPS[k][0]} 도장`, (e) => { if (!hauled || !e.detail) pick(k); hauled = false; }, {}, faces[k][0])));
  const inside = ([x, y]) => x >= 0 && y >= 0 && x <= W && y <= H;
  function haul(e) {
    if (carry?.id !== e.pointerId) return; if (!carry.on) { if (Math.hypot(e.clientX - carry.x, e.clientY - carry.y) < 8) return; carry.on = hauled = true; pick(carry.k); keyed = false; const c = faces[carry.k][0], t = h('canvas', { width: 64, height: 64 }); t.getContext('2d').drawImage(c, 0, 0); ghost.replaceChildren(t); }
    const p = spot(e), o = inside(p); ghost.hidden = o; if (o) return see(...p); see(); const r = el.getBoundingClientRect(), k = el.offsetWidth / r.width || 1; ghost.style.translate = `${(e.clientX - r.left) * k}px ${(e.clientY - r.top) * k}px`;
  }
  function drop(e) { if (carry?.id !== e.pointerId) return; const c = carry; carry = null; ghost.hidden = true; if (!c.on) return; const p = spot(e); if (e.type === 'pointerup' && inside(p)) press(c.k, ...p); see(); }

  const set = (cls, name, ...kids) => h('div', { className: `pmPaintSet ${cls}`, role: 'group', 'aria-label': name }, ...kids);
  const el = h('div', { className: 'pmPaint', onkeydown: (e) => { if (!(e.ctrlKey || e.metaKey) || e.altKey || !['KeyZ', 'KeyY'].includes(e.code)) return; e.preventDefault(); e.stopPropagation(); e.code === 'KeyY' || e.shiftKey ? swap(S.redo, S.undo) : swap(S.undo, S.redo); } }, h('div', { className: 'pmPaintIn' }, stage,
    h('div', { className: 'pmPaintL' }, set('tools', '도구', ...tools.map((k) => tap(k, TOOLS[k][1], TOOLS[k][0], () => pick(k)))), set('nibs', '굵기', ...NIBS.map((n, i) => tap(`n${i}`, '', n, () => nib(i), {}, h('i', { className: `nib n${i}` }))))),
    h('div', { className: 'pmPaintR' }, tray, set('edit', '고치기', back, again, wipe)),
    h('div', { className: 'pmPaintInks', role: 'group', 'aria-label': '색' }, ...INKS.map(([c, n]) => { const b = tap(c, '', n, () => color(c), {}, h('i', { className: 'pmPaintBall' })); b.firstChild.style.setProperty('--c', c); return b; }), mix), acts, ask), ghost);
  nib(S.size, true); pick(S.tool, true); hue(); sync();
  return { fixed: true, el, back() { if (!ask.hidden) { sure(false); return true; } }, close() { end(true); see(); off.abort(); } };
}
