// 서버와 브라우저가 함께 쓰는 값. 여기만 고치면 양쪽에 같이 적용된다.
import { READS } from './read/titles.js';
export const DEPTS = {
  strategy: '전략기획실',
  special: '특수사업부',
  records: '기록관리실',
  creative: '크리에이티브팀',
  facility: '시설관리부',
  trainee: '예비사원',
};
export const GENS = ['1기', '2기', '3기', '4기', '5기', '스태프', '예비'];
export const OPEN_FLOORS = ['1F', '2F', '3F', 'RF'];
export const ALL_FLOORS = ['RF', '4F', '3F', '2F', '1F', 'B1', 'B2'];
export const HORROR_FLOOR = 'B2';
// 손에 드는 물건. k: drink 마심 | food 먹음 | thing 그냥 듦 | trash 다 쓴 것. 마시거나 먹을 수 있는 횟수는 USES
export const ITEM = {
  americano: ['아메리카노', 'drink'], latte: ['카페라테', 'drink'], cocoa: ['핫초코', 'drink'], mix: ['믹스커피', 'drink'], tea: ['녹차', 'drink'],
  water: ['생수', 'drink'], cola: ['콜라', 'drink'], juice: ['오렌지주스', 'drink'], milk: ['바나나우유', 'drink'],
  gimbap: ['삼각김밥', 'food'], saltyrice: ['짠 주먹밥', 'food'], bread: ['크림빵', 'food'], cake: ['조각 케이크', 'food'], noodle: ['컵라면', 'food'], icecream: ['아이스크림', 'food'], candy: ['막대사탕', 'food'],
  doc: ['결재 서류', 'thing'], book: ['책', 'thing'], pen: ['볼펜', 'thing'], stamp: ['결재 도장', 'thing'], box: ['택배 상자', 'thing'], umbrella: ['우산', 'thing'], flower: ['꽃 한 송이', 'thing'], beardoll: ['곰 인형', 'thing'], sparkler: ['스파클러', 'thing'],
  emptycup: ['빈 컵', 'trash'], wrapper: ['빈 봉지', 'trash'],
};
export const ITEMS = Object.fromEntries(Object.entries(ITEM).map(([k, v]) => [k, v[0]]));
for (const [k, n] of Object.entries(READS)) ITEM[k] = [n, 'thing']; // 펼쳐 읽는 책. 들고 다니고 건넬 수 있다. 무작위로 뽑거나 고르는 목록(ITEMS)에는 넣지 않는다
ITEM.redchair = ['작은 빨간 의자', 'thing']; // 여섯 번째 방(look/model.js)에서만 얻는다
export const USES = { drink: 4, food: 3 };
export const LEFTOVER = { drink: 'emptycup', food: 'wrapper' };
// 사원이 올린 물건 그림 자리. 든 물건 값 i 는 ITEM 키(문자열)거나 {o:주인 id, s:'thing1', v:버전, n:이름, k:종류}
export const THINGS = ['thing1', 'thing2', 'thing3', 'thing4'];
export const THING_KINDS = { thing: '그냥 물건', drink: '마실 것', food: '먹을 것' };
export const itemOf = (i) => (!i ? null : typeof i === 'string' ? (ITEM[i] ? { key: i, n: ITEM[i][0], k: ITEM[i][1], url: null } : null) : { key: `${i.o}/${i.s}/${i.v}`, n: i.n, k: i.k, url: `/api/sprite/${i.o}/${i.s}?v=${i.v}` });
// 바닥이나 책상에 내려놓은 물건: 한 사람 5개, 한 층 40개, 30분이 지나면 사라진다
export const DROPS = { mine: 5, floor: 40, ttl: 30 * 60_000 };
// 주머니. 칸은 넷이고 손에 든 것도 그중 한 칸을 쓴다. l: [[i, u] 또는 null], n: 든 칸(-1 빈손)
export const BAG = 4;
// 저장해 둔 주머니를 읽는다. 모르는 물건은 버리고 횟수는 넘치지 않게 자른다. alive(i): 올린 물건의 그림이 아직 있나
export function readBag(raw, alive) {
  const l = Array.from({ length: BAG }, (_, k) => {
    const [i, u] = Array.isArray(raw?.l?.[k]) ? raw.l[k] : [], it = itemOf(i), max = USES[it?.k] || 0;
    if (!it || (typeof i === 'object' && !(THINGS.includes(i.s) && THING_KINDS[i.k] && typeof i.n === 'string' && alive(i)))) return null;
    return max && !(u >= 1) ? [LEFTOVER[it.k], 0] : [i, max && Math.min(max, Math.floor(u))]; // 다 마신 채 저장됐으면 빈 컵
  });
  return { l, n: Number.isInteger(raw?.n) && l[raw.n] ? raw.n : -1 };
}
export const OFFER_MS = 20_000;
// 신분 서류 그림
export const PAPERS = { photo: '증명사진', card: '사원증' };
export const NO_RE = /^[A-Z]{1,4}(-\d{1,4}){1,3}$/;   // 사번. 예: SC-05-002
// 말하기 범위. near 는 같은 층에서 NEAR(cm) 안에 있는 사원만 듣는다. 듣는 사람은 서버가 고른다. 전체는 한 사람이 ALL_GAP(ms)에 한 번
export const RANGES = { near: '주변', floor: '같은 층', all: '전체' };
export const NEAR = 600;
export const ALL_GAP = 8000;
export const EMOTES = { ok: '승인', no: '반려', hi: '안녕', off: '퇴근', over: '야근', what: '?', love: '♥', clap: '짝짝' };
// 커스텀 이모티콘(도장·채팅·문자 공용 12칸) 및 커스텀 변신(앞/뒤 이미지 4칸)
export const STICKERS = ['emo1', 'emo2', 'emo3', 'emo4', 'emo5', 'emo6', 'emo7', 'emo8', 'emo9', 'emo10', 'emo11', 'emo12'];
export const MORPHS = ['morph1', 'morph2', 'morph3', 'morph4'];
export const MORPH_SLOTS = MORPHS.flatMap((k) => [`${k}f`, `${k}b`]);
export const MORPH_SCALE = { min: 25, max: 180, def: 100 };
export const STICKER_RE = /^\[emo:([a-z0-9]{10}|local)\/(emo(?:[1-9]|1[0-2]))\/(\d{1,6})\]$/;
export function stickerUrl(tok, localSrc) {
  const m = typeof tok === 'string' && STICKER_RE.exec(tok.trim());
  if (!m) return null;
  if (m[1] === 'local') return localSrc?.[m[2]] || null;
  return `/api/sprite/${m[1]}/${m[2]}?v=${m[3]}`;
}
export const LIMITS = { name: 12, motto: 30, chat: 80, thing: 12, no: 16, note: 100, wish: 40, visit: 40, text: 200, groupName: 24, postTitle: 30, post: 500, mailTitle: 40, mail: 1000, comment: 200, spriteBytes: 300 * 1024, shareBytes: 180 * 1024, picBytes: 160 * 1024, videoBytes: 8 * 1024 * 1024 };
export const GROUPS = { maxMembers: 50, kept: 80, perUser: 20 };
// 사내게시판. page 한 번에 받는 글, keep 모두 합쳐 남기는 글, mine 한 사람 글, gap 다시 쓰기까지(ms), day 하루에 쓰는 글, comments 글당 댓글 수, cGap 댓글 간격(ms), cDay 하루 댓글 수
export const POSTS = { page: 20, keep: 200, mine: 30, gap: 20_000, day: 10, comments: 80, cGap: 5000, cDay: 60 };
export const eul = (w) => w + (((w.charCodeAt(w.length - 1) - 0xac00) % 28) ? '을' : '를');
export const HANDLE_RE = /^[A-Za-z0-9_]{1,15}$/;
// 사진첩. local 아이디가 없을 때 이 브라우저에 두는 장수, max 아이디가 있을 때 서버에 두는 장수. bytes 서버에 올리는 한 장의 크기, batch 한 번에 주고받는 장수, drop 한 번에 지우는 장수
export const ALBUM = { local: 60, max: 120, bytes: 250_000, batch: 8, drop: 200 };
// 로그인 아이디. 명함에 적는 X 아이디와 다르고 남에게 보이지 않는다
export const LOGIN_RE = /^[a-z0-9_]{4,20}$/;
export const PASS = { min: 8, max: 64 };
const RUNS = ['01234567890', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'], EASY = /^(pass(word|w0rd)|p@ssw0rd|passw0rd|qwer(ty)?|asdf|zxcv|abcd?|1q2w3e4r(5t)?|1qaz2wsx|q1w2e3r4|iloveyou|sajang(company)?|사장컴퍼니|admin|test)$/;
// 비밀번호로 쓸 수 없는 까닭. 괜찮으면 빈 글. 화면과 서버가 같이 본다
export function passProblem(pw, id = '') {
  const n = typeof pw === 'string' ? Array.from(pw).length : 0;
  if (n < PASS.min) return `비밀번호는 ${PASS.min}글자 이상으로 해 주세요.`;
  if (n > PASS.max) return `비밀번호는 ${PASS.max}글자까지예요.`;
  const low = pw.toLowerCase(), word = low.replace(/[^a-z가-힣@]*$/, ''), run = (s) => s.length > 3 && RUNS.some((r) => r.includes(s) || [...r].reverse().join('').includes(s)), rest = low.slice(word.length).replace(/[^0-9]/g, '');
  if (id && low.includes(id)) return '비밀번호에 아이디를 넣지 말아 주세요.';
  if (new Set(low).size < 4 || run(low) || EASY.test(low) || ((EASY.test(word) || run(word)) && (!rest || run(rest) || rest.length < 5))) return '너무 쉬운 비밀번호예요. 다른 것으로 해 주세요.';
  return '';
}

// 사원이 있는 곳을 글로. 물건 숨바꼭질을 하며 숨은 사원은 서버가 층 대신 HIDE 라고만 알려 준다
export const placeOf = (f) => (f === 'HIDE' ? '숨바꼭질 중' : f);

export const canEnter = (rank, floor) =>
  floor === 'B2' ? true : rank === 'staff' ? OPEN_FLOORS.includes(floor) : floor === '1F';

// 시각만으로 모두에게 같은 값을 뽑을 때 쓴다 (간부 자리 등)
export function hash(n) {
  let h = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

// 캐릭터 그림을 올릴 수 있는 동작들. need=1 은 있으면 가장 좋은 기본 그림.
export const SPRITES = {
  idle: '서 있기', walk1: '걷기 1', walk2: '걷기 2', run: '달리기', back: '뒷모습', jump: '점프', sit: '앉기',
  joy: '기쁨', sad: '슬픔', angry: '화남', surprise: '놀람', shy: '부끄러움', sleep: '졸림', dance: '춤',
};
export const MOVES = { 0: '멈춤', 1: '걷기', 2: '달리기', 3: '점프' };
// 표정/자세. 누르면 그 상태로 있다가 움직이면 풀린다.
export const POSES = { sit: '앉기', joy: '기쁨', sad: '슬픔', angry: '화남', surprise: '놀람', shy: '부끄러움', sleep: '졸림', dance: '춤', bow: '인사', wave: '손 흔들기', clap: '박수', cheer: '만세' };
// 걸어 다니는 그림 묶음(GET /api/pack/:id?v=packKey)의 버전 표. 바뀌면 새로 받는다
export const packKey = (sp = {}) => Object.keys(SPRITES).filter((k) => sp[k]).map((k) => `${k}${sp[k]}`).join('.');
