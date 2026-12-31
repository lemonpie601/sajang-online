// 도장 찍기의 서류 더미와 채점. 화면과 서버가 같은 씨앗으로 같은 서류를 만들고 같은 셈으로 점수를 낸다.
import { DEPTS } from '../shared.js';

export const TIME = 40_000;
export const LEAD = 3000; // 첫 규칙을 읽는 시간
export const STEP = 15_000; // 규칙이 하나씩 느는 사이
export const HOLD = 800; // 틀리면 멈추는 시간
export const GAP = 200; // 서류가 나오고 이만큼은 지나야 찍을 수 있다
export const MAX = 200;
const QUICK = 330; // 서류 하나에 드는 시간이 평균 이보다 짧으면 사람이 아니다

const TITLES = [
  '간식 보충 요청서', '회의실 의자 이동 건', '퇴근 시간 준수 확인서', '복사기 달래기 협조문', '회의를 줄이기 위한 회의 건',
  '사라진 볼펜 수색 요청서', '화분 물 주기 순번표', '점심 메뉴 결정 위임장', '엘리베이터 버튼 한 번만 누르기', '냉장고 이름표 부착 협조문',
  '월요일 연기 건의서', '의자 바퀴 소음 보고서', '포스트잇 접착력 조사서', '회의실 온도 합의서', '낮잠 5분 사용 신청서',
  '커피 농도 통일안', '모니터 받침 높이 조정 건', '슬리퍼 소리 완화 계획서', '단체 사진 재촬영 요청서', '형광등 깜빡임 관찰 일지',
];
const FAKES = ['낮잠기획실', '특수간식부', '기록망각실', '크리에이티브탕', '시설관람부', '예비사장', '전략퇴근실', '칼퇴관리부'];
const NAMES = Object.values(DEPTS);
const DAY = 86_400_000;
const md = (day) => {
  const d = new Date(day * DAY);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
};
// 한국 날짜를 1970년부터 센 날수
export const dayOf = (ms) => Math.floor((ms + 9 * 3600_000) / DAY);

// rule 화면에 적는 규칙, why 틀렸을 때 알려 주는 말
export const RULES = {
  sign: { rule: () => '서명이 비면', why: '서명이 비어 있어요' },
  date: { rule: (day) => `${md(day)}이 아니면`, why: '날짜가 오늘이 아니에요' },
  dept: { rule: () => '없는 부서면', why: '우리 회사에 없는 부서예요' },
  count: { rule: () => '100개를 넘으면', why: '100개를 넘었어요' },
};

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 이 판에 차례로 나올 규칙 셋
export function rulesOf(seed) {
  const r = rng(seed);
  const l = Object.keys(RULES);
  for (let i = l.length - 1; i > 0; i -= 1) {
    const k = Math.floor(r() * (i + 1));
    [l[i], l[k]] = [l[k], l[i]];
  }
  return l.slice(0, 3);
}

export const levelAt = (ms) => Math.min(3, 1 + Math.floor(ms / STEP));

// i 번째 서류. 아직 나오지 않은 규칙은 어기지 않는다
export function cardOf(seed, day, i, level) {
  const r = rng(seed ^ Math.imul(i + 1, 0x9e3779b1));
  const pick = (l) => l[Math.floor(r() * l.length)];
  const c = { title: pick(TITLES), dept: pick(NAMES), date: md(day), n: 1 + Math.floor(r() * 100), sign: 1 + Math.floor(r() * 5), bad: null };
  if (r() < 0.48) {
    // 새로 는 규칙이 묻히지 않게 조금 더 자주 나온다
    const rules = rulesOf(seed).slice(0, level);
    c.bad = r() < 0.3 ? rules[level - 1] : pick(rules);
    if (c.bad === 'sign') c.sign = 0;
    else if (c.bad === 'date') c.date = md(day + pick([-30, -10, -7, -1, 1, 2, 10, 30]));
    else if (c.bad === 'dept') c.dept = pick(FAKES);
    else c.n = 101 + Math.floor(r() ** 2 * 300);
  }
  return c;
}

// 한 판의 셈. at 은 지금 서류가 나온 때(시작부터 ms)
export function begin(seed, day) {
  return { seed, day, i: 0, at: 0, score: 0, streak: 0, best: 0, right: 0, card: cardOf(seed, day, 0, 1), level: 1 };
}

// ms 에 승인(ok)이나 반려를 찍는다. 찍을 수 없는 때면 null, 아니면 {ok 맞음, bonus, why}
export function press(g, ms, ok) {
  if (!(ms >= g.at + GAP && ms <= TIME) || g.i >= MAX) return null;
  const { bad } = g.card;
  const right = ok === !bad;
  let bonus = 0;
  if (right) {
    g.streak += 1;
    g.right += 1;
    bonus = g.streak % 5 ? 0 : 1;
    g.score += 1 + bonus;
    g.best = Math.max(g.best, g.streak);
  } else g.streak = 0;
  g.i += 1;
  g.at = ms + (right ? 0 : HOLD);
  g.level = levelAt(g.at);
  g.card = cardOf(g.seed, g.day, g.i, g.level);
  return { ok: right, bonus, why: right ? '' : bad ? RULES[bad].why : '문제없는 서류였어요' };
}

// 화면이 보낸 것: 찍은 것마다 (시작부터의 ms) * 2 + (승인이면 1). 말이 안 되면 null
export function grade(seed, day, list) {
  if (!Array.isArray(list) || list.length > MAX) return null;
  const g = begin(seed, day);
  for (const v of list) {
    if (!Number.isInteger(v) || v < 0 || !press(g, v >> 1, (v & 1) === 1)) return null;
  }
  return list.length >= 12 && list[list.length - 1] / 2 / list.length < QUICK ? null : g;
}
