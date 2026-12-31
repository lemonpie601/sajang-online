// 한 층의 서랍과 상자에 물건을 나눈다. 날짜로 정하므로 같은 날에는 모두가 같은 자리에서 같은 것을 찾고, 자정이 지나면 바뀐다.
// 한 층에 같은 물건은 하나뿐이다. 맨 밑에 깔리는 것(deep)은 그 자리들 가운데 하나에만 있다.
import { BLANKS, DOCS, POOLS, THINGS } from './things.js';

const rng = (s) => { let t = s >>> 0; return () => { t = (t + 0x6d2b79f5) | 0; let r = Math.imul(t ^ (t >>> 15), t | 1); r ^= r + Math.imul(r ^ (r >>> 7), r | 61); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
export const seeded = (s) => rng(hash(s));
const mix = (l, r) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const BIG = new Set(['folder', 'doc', 'envkraft', 'level', 'tin', 'workglove', 'glove', 'brush']), DEEP = new Set(Object.values(POOLS).flatMap((p) => p.deep));
// 아무 데서나 나올 만한 것. 편지와 쪽지, 금고에 든 것은 제자리에서만 나온다
const COMMON = Object.keys(THINGS).filter((k) => !DEEP.has(k) && !THINGS[k].letter && !POOLS.safe_special.all.includes(k) && !POOLS.safe_sec.all.includes(k) && k !== 'memo_empty');
const SIZE = { drawer: [4, 6], carton: [6, 7], locker: [4, 6], cabinet: [6, 7], mail: [9, 9] };

// acts: 그 층의 여는 자리들, day: '2026-12-31' 같은 날짜. 돌려주는 값: 자리(사물함은 `자리:칸`) => {ids, deep:[ids], docs}
export function deal(acts, f, day) {
  const r = seeded(`${day} ${f}`), out = new Map(), used = new Set(), bins = [];
  for (const a of acts) if (a.kind === 'files') out.set(a.key, null); else for (let i = 0; i < (a.kind === 'locker' ? a.n : 1); i++) { const p = Array.isArray(a.pool) ? a.pool[i] : a.pool, b = { key: a.kind === 'locker' ? `${a.key}:${i}` : a.key, k: a.kind, p, ids: [], deep: [] }; bins.push(b); out.set(b.key, b); }
  for (const p of new Set(bins.map((b) => b.p).filter(Boolean))) { const l = bins.filter((b) => b.p === p); for (const d of POOLS[p].deep) if (!used.has(d)) { l[(r() * l.length) | 0].deep.push(d); used.add(d); } }
  const fits = (b, id) => !used.has(id) && !(BIG.has(THINGS[id].art) && b.ids.some((i) => BIG.has(THINGS[i].art))), put = (b, id) => { b.ids.push(id); used.add(id); };
  const bags = new Map(); for (const b of bins) if (b.p && !bags.has(b.p)) bags.set(b.p, mix(POOLS[b.p].all, r));
  for (const b of bins) { const [lo, hi] = SIZE[b.k] || [4, 4]; b.max = b.k === 'mail' ? 9 - b.deep.length : b.p === 'lk_7' || b.k === 'safe' ? POOLS[b.p].all.length : lo + ((r() * (hi - lo + 1)) | 0); }
  for (let go = true, n = 0; go && n < 12; n++) { go = false; for (const b of bins) { if (b.ids.length >= b.max || !b.p) continue; const bag = bags.get(b.p), i = bag.findIndex((id) => fits(b, id)); if (i >= 0) { put(b, bag.splice(i, 1)[0]); go = true; } } }
  const rest = mix(COMMON, r); for (let go = true, n = 0; go && n < 12; n++) { go = false; for (const b of bins) { if (b.ids.length >= b.max || b.p === 'lk_7' || b.k === 'safe' || b.k === 'mail') continue; const i = rest.findIndex((id) => fits(b, id)); if (i >= 0) { put(b, rest.splice(i, 1)[0]); go = true; } } }
  const cabs = [...out.keys()].filter((k) => !out.get(k)), docs = mix(Object.keys(DOCS), r), blanks = mix(BLANKS, r); let d = 0, e = 0;
  for (const k of cabs) out.set(k, { key: k, k: 'files', docs: mix([...Array.from({ length: Math.min(5, Math.max(4, Math.floor(16 / cabs.length))) }, () => docs[d++ % 16]), ...Array.from({ length: 2 }, () => blanks[e++ % blanks.length])], r) });
  return out;
}
