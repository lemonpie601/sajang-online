// 사원이 적은 글 다듬기. 제어문자와 글자 방향 뒤집기 문자를 지우고 글자 수 기준으로 자른다.
const STRIP = /[\p{Cc}\u2028\u2029\u202A-\u202E\u2066-\u2069\u200B\uFEFF]/gu;
const cut = (s, max) => Array.from(s).slice(0, max).join('').trim();

export function clean(value, max) {
  if (typeof value !== 'string') return '';
  return cut(value.replace(STRIP, '').trim(), max);
}

// 줄바꿈을 남기는 것. \r 은 위에서 지워지므로 \r\n 은 \n 이 된다. 빈 줄은 잇달아 하나까지(칸만 띄운 줄도 빈 줄이다).
export function cleanLines(value, max, lines) {
  if (typeof value !== 'string') return '';
  const all = value.replace(STRIP, (c) => (c === '\n' ? c : '')).split('\n').map((l) => l.trimEnd());
  const s = all.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return cut(s.split('\n').slice(0, lines).join('\n'), max);
}
