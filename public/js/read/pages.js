// 책의 글(public/read/*.txt)을 화면에 놓을 조각으로 바꾸고, 쪽에 맞게 나눈다. 글 쓰는 법은 docs/SPEC.md 의 '책과 잡지'
import { ITEM_PICS, svgPic } from './pics.js';
import { drawItem } from '../itemart.js';
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k) => k != null)); return e; };
// 쪽지를 쓴 사람마다의 종이 색
const SLIP = { 해태: '#d5deee', 산신령: '#d6e4cf', 범: '#f5d3a2', 사장: '#dcdcdf', 삼족오: '#1c1c22', 이무기: '#cfd9d4', 봉황: '#f6d6d0', 선남: '#e2eadb', 사냥꾼: '#cdd2da', 나무꾼: '#e6d2b3', 사슴: '#e9e1d0', 웅남: '#f3e3ef' };
const NPC = new Set(['sajang', 'deer', 'woodcutter', 'hunter', 'mountain', 'tiger', 'seonnam', 'haetae', 'samjogo', 'imugi', 'bonghwang', 'ungnam']);

/* ── 글을 조각으로 ── */
export function parse(src) {
  const out = [], lines = src.replace(/\r/g, '').split('\n'); let p = [], rows = null;
  const flush = () => { if (p.length) { out.push({ t: 'p', s: p.join(' ') }); p = []; } if (rows) { out.push({ t: 'table', rows }); rows = null; } };
  for (const raw of lines) {
    const l = raw.trim(); let m;
    if (l.startsWith('|')) { if (p.length) flush(); (rows ||= []).push(l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim())); continue; } if (rows) flush();
    if (!l) { flush(); continue; }
    const add = (o) => { flush(); out.push(o); };
    if (/^={3,}$/.test(l)) add({ t: 'break' }); else if (/^-{3,}$/.test(l)) add({ t: 'rule' });
    else if ((m = /^##\s+(.*)/.exec(l))) add({ t: 'h3', s: m[1] }); else if ((m = /^#\s+(.*)/.exec(l))) add({ t: 'h2', s: m[1] }); else if ((m = /^\^\s*(.*)/.exec(l))) add({ t: 'brow', s: m[1] });
    else if ((m = /^>\s*(.*)/.exec(l))) add({ t: 'pull', s: m[1] }); else if ((m = /^~\s+(.*)/.exec(l))) add({ t: 'small', s: m[1] });
    else if ((m = /^-\s+(.*)/.exec(l))) add({ t: 'li', s: m[1] }); else if ((m = /^(\d+)\.\s+(.*)/.exec(l))) add({ t: 'num', n: m[1], s: m[2] });
    else if ((m = /^\[(그림|사진|메모|낙서|도장|가운데|빈줄)(?::([^\]]+))?\]\s*(.*)/.exec(l))) add({ t: { 그림: 'pic', 사진: 'photo', 메모: 'memo', 낙서: 'scrawl', 도장: 'stamp', 가운데: 'mid', 빈줄: 'lines' }[m[1]], a: m[2], s: m[3] });
    else p.push(l);
  }
  flush(); while (out.at(-1)?.t === 'break') out.pop(); return out;
}
// 문장 안의 표시: **굵게** ==형광펜== ~~그은 말~~
export function inline(s) {
  const f = document.createDocumentFragment(); for (const q of s.split(/(\*\*.+?\*\*|==.+?==|~~.+?~~)/)) { if (!q) continue; const k = q.slice(0, 2), tag = q.length > 4 && { '**': 'b', '==': 'mark', '~~': 's' }[k]; if (tag && q.endsWith(k)) { const e = document.createElement(tag); e.append(inline(q.slice(2, -2))); f.append(e); } else f.append(q); } return f;
}
const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) | 0; return Math.abs(h); };
const tilt = (s, k) => ((hash(s) % 100) / 100 - 0.5) * k;
// 조각 하나를 화면 요소로. jot(칸 번호, 줄 수) 는 직접 적을 수 있는 줄을 준다
export function build(b, n, jot) {
  switch (b.t) {
    case 'h2': return el('h3', 'bT', inline(b.s)); case 'h3': return el('h4', 'bT2', inline(b.s)); case 'brow': return el('p', 'bBrow', el('span', '', inline(b.s))); case 'rule': return el('hr', 'bRule');
    case 'p': return el('p', 'bP', inline(b.s)); case 'pull': return el('blockquote', 'bPull', inline(b.s)); case 'small': return el('p', 'bSm', inline(b.s)); case 'mid': return el('p', 'bMid', inline(b.s));
    case 'li': return el('p', 'bLi', inline(b.s)); case 'num': return el('p', 'bLi n', el('i', '', `${b.n}`), inline(b.s));
    case 'table': { const [head, ...rows] = b.rows, tr = (r, c) => el('tr', '', ...r.map((x) => el(c, '', inline(x)))), t = el('table', `bTb c${head.length}`); if (!b.cont) t.append(el('thead', '', tr(head, 'th'))); t.append(el('tbody', '', ...rows.map((r) => tr([...r, ...Array(Math.max(0, head.length - r.length)).fill('')], 'td')))); return t; }
    case 'pic': { const f = el('figure', 'bPic'); if (ITEM_PICS.has(b.a)) { const c = document.createElement('canvas'); c.width = c.height = 220; drawItem(c.getContext('2d'), b.a, 220); f.append(c); } else f.append(svgPic(b.a) || svgPic('box') || ''); if (b.s) f.append(el('figcaption', '', inline(b.s))); return f; }
    case 'photo': { const f = el('figure', 'bPhoto'), w = el('div', ''); if (NPC.has(b.a)) { const i = new Image(); i.alt = ''; i.src = `assets/npc/${b.a}.webp`; w.append(i); } f.append(w); if (b.s) f.append(el('figcaption', '', inline(b.s))); return f; }
    case 'memo': { const e = el('div', 'bMemo', el('p', '', inline(b.s))); if (b.a) e.append(el('span', '', b.a)); const c = SLIP[b.a]; if (c) e.style.setProperty('--slip', c); if (b.a === '삼족오') e.classList.add('dk'); e.style.setProperty('--a', `${tilt(b.s, 3.2).toFixed(2)}deg`); e.style.setProperty('--x', `${tilt(b.s + 'x', 1.6).toFixed(2)}em`); return e; }
    case 'scrawl': { const e = el('p', 'bPen', inline(b.s)); e.style.setProperty('--a', `${(-1.4 + tilt(b.s, 2.4)).toFixed(2)}deg`); return e; }
    case 'stamp': { const e = el('p', 'bStamp', el('b', '', b.a || '확인'), b.s ? el('span', '', b.s) : null); e.style.setProperty('--a', `${(-7 + tilt(b.a + b.s, 9)).toFixed(2)}deg`); return e; }
    case 'lines': return jot(n, Math.max(1, Math.min(8, +b.s || 2)));
  } return el('span');
}

/* ── 쪽 나누기 ── */
const HEAD = new Set(['h2', 'h3', 'brow']);
const even = (s) => { let out = s; for (const k of ['**', '==', '~~']) if (out.split(k).length % 2 === 0) out += k; return out; };
const reopen = (a, b) => { for (const k of ['**', '==', '~~']) if (a.split(k).length % 2 === 0) b = k + b; return b; };
// box 는 한 쪽 크기의 보이지 않는 자리. 조각을 하나씩 넣어 보고 넘치면 다음 쪽으로 넘긴다
// 돌려주는 값: 쪽마다 {nodes, from(첫 조각의 번호), solo(가운데 놓을 글뿐인 쪽), k(글씨 크기 배율)}
// 새 쪽에서 시작하는 묶음(===)마다 나누고, 끝에 몇 줄만 남으면 글씨를 조금 줄여 앞쪽에 담는다
export function paginate(blocks, box, jot) {
  const out = [], runs = [[]]; blocks.forEach((b, i) => { runs.at(-1).push([b, i]); if (b.t === 'break') runs.push([]); });
  const left = (p) => { box.replaceChildren(...p.nodes); const e = p.nodes.at(-1).getBoundingClientRect().bottom - box.getBoundingClientRect().top; return e / box.clientHeight; };
  for (const run of runs) { if (!run.length) continue; box.style.setProperty('--k', 1); let best = cutRun(run, box, jot); if (best.length > 1 && !best.at(-1).solo && left(best.at(-1)) < 0.34) for (const k of [0.97, 0.94, 0.91]) { box.style.setProperty('--k', k); const t = cutRun(run, box, jot); if (t.length < best.length) { best = t.map((p) => ({ ...p, k })); break; } } out.push(...best); }
  box.style.removeProperty('--k'); box.replaceChildren(); return out;
}
function cutRun(run, box, jot) {
  const pages = []; let cur = []; const fits = () => box.scrollHeight <= box.clientHeight + 1;
  const flush = (hard) => { let carry = []; while (!hard && cur.length > 1 && HEAD.has(cur.at(-1).b.t)) carry.unshift(cur.pop()); if (cur.length) pages.push({ nodes: cur.map((c) => c.e), from: cur[0].i, solo: cur.every((c) => ['mid', 'lines', 'pic', 'small', 'rule', 'scrawl'].includes(c.b.t)) && cur.some((c) => c.b.t === 'mid') }); box.replaceChildren(...carry.map((c) => c.e)); cur = carry; };
  const put = (b, i) => { const e = build(b, i, jot); box.append(e); if (fits()) { cur.push({ b, e, i }); return true; } e.remove(); return false; };
  const split = (b, i) => { // 긴 문단은 낱말 사이에서, 표는 줄 사이에서 나눈다
    if (b.t === 'p') { const w = b.s.split(' '); let lo = 0, hi = w.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1, e = build({ t: 'p', s: even(w.slice(0, mid).join(' ')) }, i, jot); box.append(e); const ok = fits(); e.remove(); if (ok) lo = mid; else hi = mid - 1; } if (lo < 6 || w.length - lo < 3) return null; const a = w.slice(0, lo).join(' '); return [{ t: 'p', s: even(a) }, { t: 'p', s: reopen(a, w.slice(lo).join(' ')) }]; }
    if (b.t === 'table' && b.rows.length > 4) { for (let n = b.rows.length - 2; n >= 3; n--) { const e = build({ ...b, rows: b.rows.slice(0, n) }, i, jot); box.append(e); const ok = fits(); e.remove(); if (ok) return [{ ...b, rows: b.rows.slice(0, n) }, { ...b, rows: [b.rows[0], ...b.rows.slice(n)] }]; } }
    return null; };
  box.replaceChildren();
  run.forEach(([b, i]) => {
    if (b.t === 'break') return flush(true); let rest = b; for (let guard = 0; rest && guard < 12; guard++) {
      if (put(rest, i)) return; const cut = split(rest, i); if (cut) { put(cut[0], i); flush(); rest = cut[1]; continue; }
      if (cur.length && !cur.every((c) => HEAD.has(c.b.t))) { flush(); continue; } const e = build(rest, i, jot); box.append(e); cur.push({ b: rest, e, i }); flush(); return; // 혼자서도 넘치면 그대로 둔다
    }
  });
  flush(true); if (cur.length) { pages.push({ nodes: cur.map((c) => c.e), from: cur[0].i }); cur = []; } box.replaceChildren(); return pages;
}
