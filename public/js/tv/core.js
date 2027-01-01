// 벽 화면(TV)의 목록과 규칙. 서버와 브라우저가 함께 쓴다(3D와 DOM 은 모른다).
// 화면마다의 상태는 { on, c 채널, at 바꾼 때, by 바꾼 사원, p 먼저 보여 줄 사진, m 전광판 글, l 사진들, y 유튜브 영상 } 이고 서버가 정한다.
// 무엇이 나오는지는 상태와 서버 시각만으로 정해져서, 모두가 같은 순간에 같은 화면을 본다.
import { FLOORS } from '../world/layout.js';
import { hash } from '../shared.js';
const WIDTH_M = 34;

// 도면에서 id 가 붙은 벽 화면. x, y 는 서버가 쓰는 위치 단위(cm), w 는 화면 폭(m)
export const TVS = {};
for (const [f, F] of Object.entries(FLOORS)) for (const [name, px, py, , o] of F.props) {
  if (name !== 'wallScreen' || !o?.id) continue; const [x0, y0, x1, y1] = F.b, S = WIDTH_M / (x1 - x0), cm = (v) => Math.round((v + 40) * 100);
  TVS[o.id] = { f, name: F.rooms.find(({ r }) => px > r[0] && px < r[2] && py > r[1] && py < r[3]).name, x: cm((px - (x0 + x1) / 2) * S), y: cm((py - (y0 + y1) / 2) * S), w: o.w || 2, c: o.c || 'auto' };
}
export const isTv = (id) => typeof id === 'string' && Object.hasOwn(TVS, id);

// 묶음 이름과 채널. [이름, 묶음, 한 줄 설명]. 차례가 채널 번호다
export const GROUPS = { all: '전체', work: '회사 소식', staff: '사원', fun: '사내 방송', calm: '쉬는 화면' };
export const CHANNELS = {
  auto: ['알아서 돌리기', 'all', '여러 화면이 차례로 나와요'],
  photos: ['사원 사진', 'staff', '사원들이 올린 사진'],
  led: ['전광판', 'staff', '한마디가 흘러가요'],
  tube: ['유튜브', 'staff', '링크를 붙여 같이 봐요'],
  best: ['이 순간의 사원', 'staff', '지금 출근한 사원 가운데 한 명'],
  gym: ['사원 체조', 'staff', '출근한 사원들이 따라 해요'],
  live: ['출근 현황', 'work', '층마다 지금 몇 명인지'],
  jobs: ['오늘의 업무', 'work', '부서마다 오늘 할 일'],
  posts: ['사내게시판', 'work', '새로 올라온 글'],
  notice: ['회사 공지', 'work', '새 소식'],
  clock: ['사내 시계', 'work', '지금 시각과 다음 방송'],
  cal: ['이달의 달력', 'work', '오늘과 간부 생일'],
  dash: ['운영 현황', 'work', '이번 주 숫자'],
  news: ['사내 뉴스', 'fun', '방금 들어온 소식'],
  menu: ['구내식당', 'fun', '오늘의 메뉴'],
  weather: ['사내 날씨', 'fun', '층마다의 오늘 날씨'],
  fortune: ['오늘의 운세', 'fun', '부서마다의 운'],
  stock: ['사내 증시', 'fun', '믹스커피가 오르는 중'],
  slides: ['전략 회의 자료', 'fun', '저절로 넘어가는 발표'],
  rule: ['규정집', 'fun', '해태 부장의 오늘의 조항'],
  shop: ['사내 홈쇼핑', 'fun', '마감이 임박했어요'],
  update: ['업데이트 중', 'fun', '끄지 마십시오'],
  saver: ['별 화면보호기', 'calm', '모서리에 닿는 순간'],
  fish: ['어항', 'calm', '물고기가 지나가요'],
  fire: ['벽난로', 'calm', '타닥타닥'],
  rain: ['비 오는 창', 'calm', '창밖에 비가 와요'],
  city: ['밤 열차', 'calm', '차창 밖의 도시'],
  sky: ['별똥별', 'calm', '가끔 하나씩 떨어져요'],
  pong: ['탁구', 'calm', '부서 대항전'],
  bars: ['화면 조정', 'calm', '정규 방송을 기다리는 중'],
};
export const isChannel = (c) => typeof c === 'string' && Object.hasOwn(CHANNELS, c);

// each 사진 한 장이 머무는 시간, turn 알아서 돌리기가 한 채널에 머무는 시간(ms). mine 한 화면에 한 사원이 올려 두는 사진, keep 한 화면의 사진, days 내려가는 날, reach 바꿀 수 있는 거리(cm), led 전광판 글자 수
export const TV = { each: 12_000, turn: 40_000, mine: 3, keep: 12, days: 3, reach: 500, led: 30, perMin: 4, perDay: 20 };
// 유튜브: gap 한 사원이 다음 영상을 틀기까지(ms), perDay 하루에 트는 영상, finds 한 사원의 하루 검색, all 사옥 전체의 하루 검색(구글이 주는 100번에서 조금 남긴다)
export const TUBE = { gap: 20_000, perDay: 40, finds: 8, all: 90 };
// 유튜브 주소에서 영상 번호를 꺼낸다. 번호만 적어도 된다. 아니면 null
export function tubeId(text) {
  const s = String(text ?? '').trim(); if (/^[\w-]{11}$/.test(s)) return s; let u; try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, ''), path = u.pathname.split('/').filter(Boolean); let v = null;
  if (host === 'youtu.be') v = path[0]; else if (host === 'youtube.com' || host === 'youtube-nocookie.com') v = path[0] === 'watch' ? u.searchParams.get('v') : /^(shorts|live|embed|v)$/.test(path[0]) ? path[1] : null;
  return /^[\w-]{11}$/.test(v || '') ? v : null;
}
// 유튜브 재생목록 주소에서 list 번호를 꺼낸다
export function tubeListId(text) {
  const s = String(text ?? '').trim(); let u; try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  if (host !== 'youtube.com' && host !== 'youtube-nocookie.com' && host !== 'youtu.be') return null;
  const id = u.searchParams.get('list') || '';
  return /^[A-Za-z0-9_-]{10,64}$/.test(id) ? id : null;
}
export const fresh = (p, now) => now - p.at < TV.days * 86_400_000;

// 알아서 돌리기의 차례. 화면마다 시작하는 자리가 달라 옆 화면과 겹치지 않는다. 사진과 전광판은 올린 것이 있을 때만 끼운다
const ROUND = ['live', 'news', 'menu', 'saver', 'jobs', 'photos', 'weather', 'best', 'stock', 'posts', 'fish', 'rule', 'gym', 'clock', 'led', 'slides', 'shop', 'photos', 'fortune', 'city', 'notice', 'update'];
export function channelNow(id, st, now) {
  if (st.c !== 'auto') return st.c; const l = ROUND.filter((c) => (c !== 'photos' || st.l?.length) && (c !== 'led' || st.m)), k = Object.keys(TVS).indexOf(id);
  return l[(Math.floor(now / TV.turn) + hash(k + 11) % l.length) % l.length];
}
// 지금 나올 사진의 자리. 사진 채널로 바꾼 때부터 p 를 첫 장으로 센다
export function photoNow(st, list, now) {
  if (!list.length) return null; const from = Math.max(0, list.findIndex((p) => p.id === st.p)), base = st.c === 'photos' ? st.at : 0, n = Math.floor(Math.max(0, now - base) / TV.each);
  return { i: ((st.c === 'photos' ? from : 0) + n) % list.length, age: Math.max(0, now - base) % TV.each };
}
