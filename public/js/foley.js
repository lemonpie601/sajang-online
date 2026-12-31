// 먹고 마시는 소리: 물건마다, 순간마다 다른 녹음을 고른다. 파일은 그 물건을 처음 들 때 받아 두고, 아직 없으면 합성한 소리(sip, bite)로 대신한다.
import { USES, itemOf } from './shared.js';
// 소리 묶음마다 파일별로 진짜 소리가 나는 순간(초). 손이 입에 닿는 때에 맞춘다
export const TAKES = {ahh: [0.09, 0.15, 0.19, 0.17], bite_crisp: [0.05, 0.06, 0.07, 0.05], bite_soft: [0.18, 0.09, 0.1], bottle_cap: [0.04, 0.03, 0.03, 0.03], can_open: [0.0, 0.0, 0.69, 0.0], candy_click: [0.03, 0.03, 0.02, 0.03], chew_crisp: [0.04, 0.14, 0.03, 0.09], chew_soft: [0.09, 0.44, 0.57, 0.05], cone_bite: [0.11, 0.1, 0.13, 0.17], cup_down: [0.0, 0.0, 0.01], fork_plate: [0.02, 0.03, 0.03, 0.02], gulp_cold: [0.28, 0.38, 0.31, 0.45], ice_cup: [0.17, 0.19, 0.1, 0.27], lid_peel: [0.63, 0.63, 0.28], noodle_slurp: [0.2, 0.18, 0.16, 0.22], sip_hot: [0.34, 0.39, 0.41, 0.38], straw_end: [0.13, 0.14, 0.24, 0.16], straw_sip: [0.18, 0.11, 0.37, 0.29], swallow: [0.12, 0.32, 0.19, 0.08], wrap_crumple: [0.05, 0.06, 0.05, 0.24], wrap_open: [0.22, 0.21, 0.37, 0.66]};
const DB = { sip_hot: -27, gulp_cold: -27, straw_sip: -28, straw_end: -27, swallow: -30, ahh: -31, chew_crisp: -29, chew_soft: -31, noodle_slurp: -25, can_open: -24, ice_cup: -29, candy_click: -29, bottle_cap: -28, fork_plate: -29, cup_down: -27, wrap_open: -27, wrap_crumple: -28, lid_peel: -27 }, dbOf = (s) => DB[s] ?? -26;
const HOT = ['americano', 'latte', 'cocoa', 'mix', 'tea'], CUP = [...HOT, 'juice'], WRAP = ['gimbap', 'saltyrice', 'bread', 'candy'], MOUTH = 0.3; // 손이 입에 닿는 때
// i 를 쓸 때 나는 소리들 [묶음, 언제, 크기]. left: 쓰기 전에 남은 횟수
export function script(i, left) {
  const it = itemOf(i); if (!it) return []; const max = USES[it.k] || 1, first = left >= max, last = left <= 1, out = [], add = (s, t = MOUTH, g = 1) => out.push([s, t, g]); let end = 1.6;
  if (it.k === 'drink') {
    if (HOT.includes(i)) { add('sip_hot'); if (last || Math.random() < 0.4) add('ahh', 1.75, 0.8); end = last ? 2.7 : 1.9; }
    else if (i === 'cola') { if (first) add('can_open', 0); add('gulp_cold', first ? 1.15 : MOUTH); if (last) add('ahh', 1.6, 0.8); end = 2.4; }
    else if (i === 'juice' || i === 'milk') { if (i === 'juice' && (first || Math.random() < 0.3)) add('ice_cup', 0.02, 0.7); add(last ? 'straw_end' : 'straw_sip', MOUTH + 0.05); }
    else { if (first && i === 'water') add('bottle_cap', 0); add('gulp_cold', first && i === 'water' ? 0.45 : MOUTH); }
    if (last && CUP.includes(i)) add('cup_down', end);
  } else if (it.k === 'food') {
    const open = first && WRAP.includes(i) ? 0.75 : 0; if (open) add('wrap_open', 0.12); const t = MOUTH + open;
    if (i === 'gimbap' || i === 'saltyrice') { add('bite_crisp', t); add('chew_crisp', t + 0.42, 0.9); }
    else if (i === 'noodle') { const p = first ? 0.8 : 0; if (first) add('lid_peel', 0.5); add('noodle_slurp', t + p); add('swallow', t + p + 1.5, 0.9); }
    else if (i === 'icecream') add('cone_bite', t); else if (i === 'candy') { add('candy_click', t); if (Math.random() < 0.5) add('candy_click', t + 0.5, 0.7); }
    else { const c = i === 'cake' ? 0.35 : 0; if (c) add('fork_plate', 0.02); add('bite_soft', t + c); add('chew_soft', t + c + 0.5, 0.9); }
    if (last && WRAP.includes(i)) add('wrap_crumple', t + 1.7, 0.8);
  } return out;
}
const BITE = /^(sip_hot|gulp_cold|straw_|bite_|noodle_slurp|cone_bite|candy_click)/;
const setsOf = (i) => [...new Set([99, 2, 1, 2, 1].flatMap((n) => script(i, n).map(([s]) => s)))];
export function createFoley(audio) {
  const got = new Map(), last = new Map(), url = (s, n) => `sounds/${s}_${n + 1}.mp3`;
  const load = (s) => { let e = got.get(s); if (e) return e; e = { ok: [], n: 0 }; got.set(s, e); TAKES[s].forEach(async (at, n) => { try { const r = await fetch(url(s, n)); if (!r.ok) throw 0; const b = await audio.decode(await r.arrayBuffer(), dbOf(s)); if (b) e.ok.push({ ...b, at, n }); } catch { if (++e.n === TAKES[s].length) setTimeout(() => got.delete(s), 30000); } }); return e; };
  const take = (s) => { const l = load(s).ok; if (!l.length) return null; let q = l[Math.random() * l.length | 0]; if (l.length > 1 && q.n === last.get(s)) q = l[(l.indexOf(q) + 1) % l.length]; last.set(s, q.n); return q; };
  return {
    warm(i) { if (audio.unlocked) for (const s of setsOf(i)) load(s); }, one(s, pos, gain = 1) { const q = take(s); if (!q) return false; audio.record(q, { ...pos, at: 0, gain }); return true; },
    // 한 번 먹거나 마시는 소리. 봉지나 뚜껑을 먼저 여느라 손이 늦게 올라가는 시간(초)을 돌려준다. 하나도 준비되지 않았으면 false: 합성한 소리를 쓴다
    use(i, left, pos) { const l0 = script(i, left), l = l0.map(([s, t, g]) => [take(s), t, g]); if (!l.some(([q]) => q)) return false; const k = 0.95 + Math.random() * 0.1; for (const [q, t, g] of l) if (q) audio.record(q, { ...pos, at: t - q.at, gain: g * (0.9 + Math.random() * 0.2), rate: k }); return Math.max(0, (l0.find(([s]) => BITE.test(s))?.[1] ?? MOUTH) - MOUTH); },
  };
}
