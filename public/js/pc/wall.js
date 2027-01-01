// 배경 바꾸기 앱과 바탕화면 그림. 그려 둔 것은 코드로 그린 SVG 라 받을 파일이 없고, 내 사진과 그림판 그림은 이 브라우저에만 남긴다
//   hang(요소) 지금 배경을 깐다  keepWall(그림판) 내 그림을 배경으로 정한다
import { h, toast } from '../ui.js';
import { icon } from '../icons.js';
import { store } from '../net.js';
import * as photos from '../phone/photos.js';
import { load, ready } from '../records.js';

const W = 1600, H = 900, MINE = () => `sajang-pcwall:${store.card}`, held = new Map(); // held: 저장하지 못한 그림은 창을 닫을 때까지만
const star = (x, y, r, more = 'fill="#dfe1e7"') => `<path d="M${x} ${y - r}Q${x + r * 0.1} ${y - r * 0.1} ${x + r} ${y}Q${x + r * 0.1} ${y + r * 0.1} ${x} ${y + r}Q${x - r * 0.1} ${y + r * 0.1} ${x - r} ${y}Q${x - r * 0.1} ${y - r * 0.1} ${x} ${y - r}Z" ${more}/>`;
// 늘 같은 자리에 찍히는 점들
const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
// 창밖에서 본 사옥. 다섯 층과 옥상 정원, 그 뒤의 도시. sky 위아래 하늘, far 먼 건물, body 사옥, lit 불 켜진 창, dim 꺼진 창, moon 달이나 해
function scene({ sky, far, body, lit, dim, moon, dots, ground }) {
  const r = dice(77), o = [], FL = 104, X = 930, B = 800, TOP = B - FL * 5; if (dots) for (let i = 0; i < 110; i++) { const s = r(); o.push(s > 0.93 ? star(r() * W, r() * 430, 5 + r() * 6, `fill="${dots}" opacity=".8"`) : `<circle cx="${(r() * W).toFixed(1)}" cy="${(r() * 520).toFixed(1)}" r="${(0.6 + s).toFixed(1)}" fill="${dots}" opacity="${(0.25 + r() * 0.6).toFixed(2)}"/>`); }
  o.push(`<circle cx="470" cy="215" r="62" fill="${moon}"/>`); for (let x = -20, k = 0; x < W; k++) { const w = 60 + r() * 90, t = 90 + r() * 210; o.push(`<path d="M${x.toFixed(0)} ${B}v${(-t).toFixed(0)}h${w.toFixed(0)}v${t.toFixed(0)}z" fill="${far}" opacity="${k % 2 ? 0.75 : 1}"/>`); x += w * 0.92; }
  o.push(`<path d="M0 ${B - 2}h${W}v${H - B + 2}H0z" fill="${ground}"/><path d="M0 ${B - 1}h${W}" stroke="${body[1]}" stroke-width="2"/>`);
  for (const [tx, tr] of [[X + 46, 30], [X + 104, 22], [X + 352, 34], [X + 408, 24]]) o.push(`<path d="M${tx} ${TOP}v-20" stroke="${body[1]}" stroke-width="4"/><circle cx="${tx}" cy="${TOP - 24 - tr * 0.6}" r="${tr}" fill="${body[0]}" stroke="${body[1]}" stroke-width="2"/>`);
  o.push(`<path d="M${X + 190} ${TOP}v-46h92v46z" fill="${body[0]}" stroke="${body[1]}" stroke-width="2"/>${star(X + 236, TOP - 86, 34, `fill="none" stroke="${body[1]}" stroke-width="2.5"`)}<path d="M${X} ${B}V${TOP}h460V${B}z" fill="${body[0]}" stroke="${body[1]}" stroke-width="2.500"/>`);
  for (let f = 0; f < 5; f++) { const y = TOP + f * FL; o.push(`<path d="M${X} ${y + FL}h460" stroke="${body[1]}" stroke-width="1.500"/>`); if (f === 4) { for (let i = 0; i < 6; i++) o.push(`<rect x="${X + 22 + i * 70}" y="${y + 18}" width="62" height="86" fill="${i === 2 || i === 3 ? lit[0] : lit[1]}" opacity="${i === 2 || i === 3 ? 1 : 0.55}"/>`); continue; } for (let i = 0; i < 9; i++) { const on = r(); o.push(`<rect x="${X + 20 + i * 48}" y="${y + 24}" width="36" height="56" rx="1" fill="${on > 0.62 ? lit[on > 0.9 ? 1 : 0] : dim}"${on > 0.62 ? '' : ' opacity=".9"'}/>`); } }
  return `<defs><linearGradient id="s" x2="0" y2="1">${sky.map((c, i) => `<stop offset="${i / (sky.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient></defs><rect width="${W}" height="${H}" fill="url(#s)"/>${o.join('')}`;
}
function enamel() {
  const cx = 1040, cy = 450, o = []; for (let i = 0; i < 9; i++) o.push(`<circle cx="${cx}" cy="${cy}" r="${120 + i * i * 9 + i * 44}" fill="none" stroke="#c9ccd3" stroke-width="${i % 3 ? 0.7 : 1.5}" opacity="${(0.5 - i * 0.045).toFixed(2)}"/>`);
  for (let a = 0; a < 48; a++) { const t = (a * Math.PI) / 24, r0 = a % 4 ? 322 : 300, r1 = 348; o.push(`<path d="M${(cx + Math.cos(t) * r0).toFixed(1)} ${(cy + Math.sin(t) * r0).toFixed(1)}L${(cx + Math.cos(t) * r1).toFixed(1)} ${(cy + Math.sin(t) * r1).toFixed(1)}" stroke="#c9ccd3" stroke-width="1.200" opacity=".55"/>`); }
  return `<defs><radialGradient id="g" cx=".65" cy=".5" r=".75"><stop stop-color="#2c2e36"/><stop offset=".55" stop-color="#15161a"/><stop offset="1" stop-color="#0a0a0d"/></radialGradient><linearGradient id="m" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".5" stop-color="#8f939e"/><stop offset="1" stop-color="#eceef2"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>${o.join('')}${star(cx, cy, 238, 'fill="none" stroke="#c9ccd3" stroke-width="1.200" opacity=".7"')}${star(cx, cy, 196, 'fill="url(#m)"')}${star(cx + 300, cy - 250, 26)}${star(cx - 330, cy + 236, 18)}${star(cx + 372, cy + 180, 12)}`;
}
function tiles() {
  const o = []; for (let y = 0; y < 8; y++) for (let x = 0; x < 13; x++) { const cx = x * 128 + 32, cy = y * 128 + 2; o.push(`<path d="M${cx} ${cy - 64}L${cx + 64} ${cy}L${cx} ${cy + 64}L${cx - 64} ${cy}Z" fill="none" stroke="#c9ccd3" stroke-width="1" opacity=".34"/>${star(cx, cy, (x + y) % 2 ? 11 : 20, `fill="${(x + y) % 2 ? '#8d909b' : '#cfd2d9'}" opacity=".75"`)}`); } return `<defs><linearGradient id="d" x2="1" y2="1"><stop stop-color="#1d1e24"/><stop offset="1" stop-color="#0c0c10"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#d)"/>${o.join('')}`;
}
function paper() {
  const o = []; for (let x = 40; x < W; x += 40) o.push(`<path d="M${x} 0V${H}" stroke="#cfd0d4" stroke-width="${x % 200 ? 0.6 : 1.2}"/>`); for (let y = 40; y < H; y += 40) o.push(`<path d="M0 ${y}H${W}" stroke="#cfd0d4" stroke-width="${y % 200 ? 0.6 : 1.2}"/>`);
  return `<rect width="${W}" height="${H}" fill="#f1f1ee"/>${o.join('')}${star(1100, 450, 250, 'fill="#17181c"')}${star(1100, 450, 284, 'fill="none" stroke="#17181c" stroke-width="1.500"')}${star(1370, 210, 34, 'fill="#8C2F2B"')}`;
}
const NIGHT = { sky: ['#070912', '#131829', '#2a2f45'], far: '#141828', body: ['#0c0d12', '#8e93a3'], lit: ['#f2d9a0', '#cfe0ea'], dim: '#1d2130', moon: '#e9eaee', dots: '#e6e9f2', ground: '#090a0f' }, DAWN = { sky: ['#5d6b86', '#b79aa4', '#ecc9b4'], far: '#8c8193', body: ['#24252c', '#d9d2d4'], lit: ['#ffe7c2', '#f4d3c4'], dim: '#4a4b58', moon: '#fbeadb', dots: '', ground: '#33333c' };
export const WALLS = { enamel: ['검은 에나멜', enamel], night: ['밤의 사옥', () => scene(NIGHT)], dawn: ['새벽의 사옥', () => scene(DAWN)], tiles: ['별 무늬', tiles], paper: ['모눈종이', paper, true] };
const urls = new Map(), urlOf = (k) => { if (!urls.has(k)) urls.set(k, `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${WALLS[k][1]()}</svg>`)}`); return urls.get(k); };
const mine = () => { try { return held.get(MINE()) || localStorage.getItem(MINE()); } catch { return held.get(MINE()) || null; } }, now = () => { const k = store.get().pcWall; return k === 'mine' && mine() ? 'mine' : WALLS[k] ? k : 'enamel'; };
export function hang(el) { const k = now(); el.style.backgroundImage = `url("${k === 'mine' ? mine() : urlOf(k)}")`; el.classList.toggle('bright', !!WALLS[k]?.[2]); }
export function keepWall(c) {
  const k = Math.min(1, 1440 / c.width, 900 / c.height), d = document.createElement('canvas'); d.width = Math.round(c.width * k); d.height = Math.round(c.height * k); const g = d.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, d.width, d.height); g.drawImage(c, 0, 0, d.width, d.height); const u = d.toDataURL('image/jpeg', 0.82);
  held.delete(MINE()); try { localStorage.setItem(MINE(), u); } catch { held.set(MINE(), u); } store.set({ pcWall: 'mine' });
}

export default async function wall({ G, sfx }) {
  const made = []; let on = true; const pick = (k) => { store.set({ pcWall: k }); sfx('ui_click'); G.pc.paper(); mark(); }, grid = h('ul', { className: 'pwGrid' }), mark = () => { const k = now(); for (const b of grid.querySelectorAll('[data-k]')) b.setAttribute('aria-pressed', String(b.dataset.k === k)); };
  const cell = (k, name, url) => h('li', {}, h('button', { type: 'button', 'data-k': k, onclick: () => pick(k) }, h('i', { style: `background-image:url("${url}")` }), h('span', { textContent: name }))), fill = () => { grid.replaceChildren(...Object.keys(WALLS).map((k) => cell(k, WALLS[k][0], urlOf(k))), ...(mine() ? [cell('mine', '내 그림', mine())] : [])); mark(); }; fill();
  const shots = h('ul', { className: 'pwGrid' }), note = h('p', { className: 'note', textContent: '사내폰으로 찍은 사진과 그림판에서 그린 그림도 배경으로 쓸 수 있어요.' });
  await ready(); const list = (await photos.list().catch(() => [])).filter((p) => p.kind !== 'video').slice(0, 12); load(list, () => {}, () => on).catch(() => {}).then(() => { if (!on) return; for (const p of list) { if (!p.blob) continue; const u = URL.createObjectURL(p.blob); made.push(u); shots.append(h('li', {}, h('button', { type: 'button', 'aria-label': `${p.room || p.floor || ''} 사진을 배경으로`, onclick: async () => { const b = await createImageBitmap(p.blob).catch(() => null); if (!b) return toast('이 사진은 열 수 없어요.'); const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; c.getContext('2d').drawImage(b, 0, 0); b.close?.(); sfx('ui_click'); G.pc.wall(c); fill(); } }, h('i', { style: `background-image:url("${u}")` }), h('span', { textContent: p.room || p.floor || '사진' })))); } });
  return { el: h('div', { className: 'pw' }, grid, h('h3', {}, icon('image'), '내 사진첩에서'), shots, note), close() { on = false; for (const u of made) URL.revokeObjectURL(u); } };
}
