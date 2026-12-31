// 시계: 기기마다 시각이 몇 초씩 달라도 모두가 같은 순간을 보게 서버 시계에 맞춘다
let off = 0; export const now = () => Date.now() + off;
// 가장 빨리 돌아온 대답을 믿는다. 서버가 없으면 기기 시계 그대로
export async function tuneClock(tries = 3) {
  let best = Infinity; for (let i = 0; i < tries; i++) try { const a = performance.now(), r = await fetch('/api/config', { cache: 'no-store', signal: AbortSignal.timeout(4000) }), t = (await r.json()).now, trip = performance.now() - a; if (Number.isFinite(t) && trip < best) { best = trip; off = Math.round(t + trip / 2 - Date.now()); } } catch { /* 다음 번에 */ } return off;
}
// 한국 시각 기준
export function kst(ms = now()) {
  const d = new Date(ms + 9 * 3600_000), p = (n) => String(n).padStart(2, '0');
  const h = d.getUTCHours();
  return { y: d.getUTCFullYear(), h, m: d.getUTCMinutes(), s: d.getUTCSeconds(), day: d.getUTCDay(),
    md: `${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`, date: `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`,
    hm: `${p(h)}:${p(d.getUTCMinutes())}`, night: h >= 22 || h < 5 };
}
// 새해 행사: 12월 31일 23시부터 카운트다운, 1월 1일 0시부터 10분간 옥상 불꽃놀이
// rest 자정까지 남은 ms, since 자정부터 지난 ms
export function newYear(ms = now()) {
  const k = kst(ms);
  if (k.md === '12-31' && k.h === 23) { const left = 3600 - k.m * 60 - k.s; return { left, rest: left * 1000 - (((ms % 1000) + 1000) % 1000), year: k.y + 1 }; }
  if (k.md === '01-01' && k.h === 0 && k.m < 10) return { fire: true, since: (k.m * 60 + k.s) * 1000 + (((ms % 1000) + 1000) % 1000), year: k.y };
  return null;
}
