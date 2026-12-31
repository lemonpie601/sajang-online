// 한국 시각 기준
export function kst(ms = Date.now()) {
  const d = new Date(ms + 9 * 3600_000), p = (n) => String(n).padStart(2, '0');
  const h = d.getUTCHours();
  return { y: d.getUTCFullYear(), h, m: d.getUTCMinutes(), s: d.getUTCSeconds(), day: d.getUTCDay(),
    md: `${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`, date: `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`,
    hm: `${p(h)}:${p(d.getUTCMinutes())}`, night: h >= 22 || h < 5 };
}
// 새해 행사: 12월 31일 23시부터 카운트다운, 1월 1일 0시부터 10분간 옥상 불꽃놀이
export function newYear(ms = Date.now()) {
  const k = kst(ms);
  if (k.md === '12-31' && k.h === 23) return { left: 3600 - k.m * 60 - k.s, year: k.y + 1 };
  if (k.md === '01-01' && k.h === 0 && k.m < 10) return { fire: true, year: k.y };
  return null;
}
