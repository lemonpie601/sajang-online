// 벽 화면을 그리는 도구. 채널은 모두 960×540 좌표로 그리고, 실제 그림판의 크기는 tv.js 가 맞춘다.
// 검정과 흰색이 바탕이고 색은 한 화면에 한둘만 쓴다.
import { hash } from '../shared.js';
export const W = 960, H = 540;
export const INK = '#0b0c0e', PAPER = '#f4f4f2', SILVER = '#c9ccd3', SOFT = '#8b8e96', HAIR = '#2b2d33', RED = '#c8372f', AMBER = '#e0a43a', GREEN = '#3f9a6b', BLUE = '#3f74b8', CORAL = '#c27a4a';
const SANS = '"Pretendard Variable",Pretendard,"Apple SD Gothic Neo","Malgun Gothic",sans-serif', SERIF = '"Noto Serif KR","Apple SD Gothic Neo",serif', CAPS = 'Cinzel,"Noto Serif KR",serif';
export const font = (px, w = 700, face = '') => `${w} ${px}px ${face === 'serif' ? SERIF : face === 'caps' ? CAPS : SANS}`;
export const fill = (g, c, x = 0, y = 0, w = W, h = H) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
export const rr = (g, c, x, y, w, h, r = 8) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
export const rrs = (g, c, x, y, w, h, r = 8, lw = 1.5) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.roundRect(x, y, w, h, r); g.stroke(); };
export const line = (g, c, x0, y0, x1, y1, lw = 1) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
export const dot = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
// 글 한 줄. y 는 글자의 가운데. o: { w 굵기, a 정렬(left center right), max 넘으면 줄이는 폭, cut 넘으면 …로 자르는 폭, face 'serif' | 'caps' }. 그린 폭을 돌려준다
export function txt(g, s, x, y, px, col = PAPER, o = {}) {
  s = String(s ?? ''); g.font = font(px, o.w, o.face); g.fillStyle = col; g.textAlign = o.a || 'left'; g.textBaseline = 'middle'; let w = g.measureText(s).width;
  if (o.cut && w > o.cut) { const l = [...s]; while (l.length && g.measureText(l.join('') + '…').width > o.cut) l.pop(); s = l.join('').trimEnd() + '…'; w = g.measureText(s).width; }
  if (o.max && w > o.max) { g.font = font(px * o.max / w, o.w, o.face); w = o.max; } g.fillText(s, x, y); return w;
}
export const wide = (g, s, px, w, face) => { g.font = font(px, w, face); return g.measureText(s).width; };
// 폭에 맞춰 줄을 나눈다. 띄어쓰기에서 나누고, 한 마디가 폭보다 길면 글자에서 나눈다. lines 줄을 넘으면 마지막 줄을 …로 끝낸다
export function wrap(g, s, max, px, { w, face, lines = 9 } = {}) {
  g.font = font(px, w, face); const out = [], fits = (v) => g.measureText(v).width <= max;
  for (const part of String(s).split('\n')) { let cur = ''; for (let word of part.split(' ')) { if (fits(cur ? `${cur} ${word}` : word)) { cur = cur ? `${cur} ${word}` : word; continue; } if (cur) { out.push(cur); cur = ''; } while (!fits(word)) { const l = [...word]; let n = l.length; while (n > 1 && !fits(l.slice(0, n).join(''))) n--; out.push(l.slice(0, n).join('')); word = l.slice(n).join(''); if (n >= l.length) break; } cur = word; } out.push(cur); }
  if (out.length > lines) { out.length = lines; let l = [...out[lines - 1]]; while (l.length && !fits(l.join('') + '…')) l.pop(); out[lines - 1] = l.join('').trimEnd() + '…'; } return out;
}
// 여러 줄. 첫 줄의 가운데가 y. 그린 줄 수를 돌려준다
export function para(g, s, x, y, max, px, col, { lh = 1.45, ...o } = {}) { const l = wrap(g, s, max, px, o); l.forEach((v, i) => txt(g, v, x, y + i * px * lh, px, col, { ...o, max: undefined })); return l.length; }
// 회사의 네 갈래 별
export function star(g, c, x, y, r, a = 0) { g.fillStyle = c; g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); for (let i = 0; i < 8; i++) { const q = i * Math.PI / 4, k = i % 2 ? r * 0.27 : r; g[i ? 'lineTo' : 'moveTo'](Math.sin(q) * k, -Math.cos(q) * k); } g.closePath(); g.fill(); g.restore(); }
// 채널의 머리 줄(높이 76): 별, 제목, 오른쪽에 작은 글. 회사 소식과 사내 방송이 같이 쓴다. light 면 흰 바탕에 검은 글
export function head(g, title, right = '', light = false) { const a = light ? INK : PAPER, b = light ? '#d6d7da' : HAIR; star(g, light ? INK : SILVER, 44, 39, 11); txt(g, title, 66, 39, 29, a, { w: 900, face: 'serif' }); if (right) txt(g, right, W - 36, 40, 19, light ? '#5b5c63' : SOFT, { a: 'right', w: 600 }); line(g, b, 32, 76, W - 32, 76, 1.5); }
// 아래로 흘러가는 한 줄. items 를 이어 붙여 왼쪽으로 민다. y 는 띠의 위, h 높이, speed 초당 px
export function ticker(g, items, t, y, h, { bg = RED, col = '#fff', px = 23, speed = 90, gap = 70 } = {}) {
  fill(g, bg, 0, y, W, h); g.save(); g.beginPath(); g.rect(0, y, W, h); g.clip(); const ws = items.map((s) => wide(g, s, px, 650) + gap), all = ws.reduce((a, b) => a + b, 0) || 1; let x = -((t / 1000 * speed) % all);
  while (x < W) { for (let i = 0; i < items.length && x < W; i++) { if (x + ws[i] > 0) txt(g, items[i], x, y + h / 2, px, col, { w: 650 }); x += ws[i]; } } g.restore();
}
// 그림을 상자 안에 넣는다. fit 'contain' 전부 보이게 | 'cover' 꽉 차게
export function pic(g, img, x, y, w, h, fit = 'contain', ay = 0.5) { const a = img.naturalWidth || img.width, b = img.naturalHeight || img.height; if (!a || !b) return; const k = fit === 'cover' ? Math.max(w / a, h / b) : Math.min(w / a, h / b), dw = a * k, dh = b * k; g.save(); if (fit === 'cover') { g.beginPath(); g.rect(x, y, w, h); g.clip(); } g.drawImage(img, x + (w - dw) / 2, y + (h - dh) * ay, dw, dh); g.restore(); }

/* 시각만으로 모두에게 같은 값을 뽑는다. Math.random 은 쓰지 않는다 */
export const dayOf = (t) => Math.floor((t + 9 * 3600e3) / 864e5); // 한국 날짜 번호
export const pick = (list, n) => list[hash(n) % list.length];
export const unit = (n) => hash(n) / 4294967296; // 0 이상 1 미만
// 겹치지 않게 n개
export function some(list, n, seed) { const l = [...list], out = []; for (let i = 0; i < n && l.length; i++) out.push(l.splice(hash(seed * 131 + i * 7) % l.length, 1)[0]); return out; }
// 부드럽게 흔들리는 값(-1~1). x 가 이어지면 값도 이어진다
export function wave(x, seed = 0) { const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f), a = unit(i * 73 + seed * 997 + 5) * 2 - 1, b = unit((i + 1) * 73 + seed * 997 + 5) * 2 - 1; return a + (b - a) * s; }
export const ease = (k) => { k = Math.max(0, Math.min(1, k)); return 1 - (1 - k) ** 3; };
// 벽에 튕기며 오가는 값(0~max)
export const bounce = (v, max) => { const m = ((v % (max * 2)) + max * 2) % (max * 2); return m > max ? max * 2 - m : m; };
