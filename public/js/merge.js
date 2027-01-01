// 두 기기에서 따로 쌓인 근무일지와 명함첩을 합친다. base 는 마지막으로 서버와 맞았을 때의 것, mine 은 이 기기, theirs 는 서버.
// 셋을 견주므로 둘 다 남고, 이미 센 것을 두 번 세지 않고, 지운 명함이 되살아나지 않는다. base 가 없으면(처음 맞출 때) 둘을 그대로 더한다
const SUMS = ['minutes', 'cards', 'chats', 'given'], LISTS = ['rooms', 'items', 'jobs', 'met'], MEMO = 40, CARDS = 300;
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// 명함 한 장의 지문. base 에는 명함을 통째로 두지 않고 [사원, 지문]만 적는다
const mark = (c) => { let n = 2166136261; for (const ch of JSON.stringify(c)) n = Math.imul(n ^ ch.codePointAt(0), 16777619); return (n >>> 0).toString(36); };
export const marks = (cards = []) => cards.map((c) => [c.id, mark(c)]);

export function mergeLog(base, mine, theirs) {
  if (!theirs?.date) return mine; if (!mine?.date || same(mine, base)) return theirs; if (same(theirs, base)) return mine;
  if (mine.date !== theirs.date) return mine.date > theirs.date ? mine : theirs; // 일지는 오늘 것만 있다
  const b = base?.date === mine.date ? base : {}, out = { ...theirs, ...mine }, n = (v) => Number(v) || 0, one = (k) => (mine[k] === (b[k] || '') ? theirs[k] : mine[k]);
  for (const k of SUMS) out[k] = Math.max(0, n(theirs[k]) + n(mine[k]) - n(b[k])); for (const k of LISTS) out[k] = [...new Set([...(theirs[k] || []), ...(mine[k] || [])])];
  if (mine.clocked || theirs.clocked) out.clocked = true; out.in = !mine.clocked === !theirs.clocked ? [mine.in, theirs.in].sort()[0] : (mine.clocked ? mine : theirs).in; // 출근은 정문에서 처음 찍은 시각
  out.out = one('out'); out.memo = one('memo'); if (mine.memo && theirs.memo && mine.memo !== theirs.memo && ![mine.memo, theirs.memo].includes(b.memo)) { const both = `${theirs.memo} / ${mine.memo}`; out.memo = both.length <= MEMO ? both : mine.memo; }
  out.prog = {}; for (const id of new Set([...Object.keys(theirs.prog || {}), ...Object.keys(mine.prog || {})])) { const [p, q] = [theirs.prog?.[id] || [], mine.prog?.[id] || []]; out.prog[id] = Array.from({ length: Math.max(p.length, q.length) }, (_, i) => Math.max(n(p[i]), n(q[i]))); }
  return out;
}
export function mergeCards(base = [], mine = [], theirs = []) {
  if (same(marks(mine), base)) return theirs; if (same(marks(theirs), base)) return mine;
  const was = new Map(base), T = new Map(theirs.map((c) => [c.id, c])), M = new Set(mine.map((c) => c.id)), kept = (c) => was.has(c.id) && was.get(c.id) === mark(c), out = [];
  for (const c of mine) { const t = T.get(c.id); if (!t) { if (!kept(c)) out.push(c); } else out.push(kept(c) ? t : kept(t) || !(t.at > c.at) ? c : t); } // 한쪽에만 없는 명함은, 전부터 있던 그대로면 지운 것이고 아니면 새로 받은 것이다
  for (const t of theirs) if (!M.has(t.id) && !kept(t)) out.push(t);
  return out.map((c, i) => [c, i]).sort(([a, i], [b, j]) => (a.at === b.at ? i - j : a.at < b.at ? 1 : -1)).map(([c]) => c).slice(0, CARDS);
}
