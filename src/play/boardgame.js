// 사옥 대서사시: 황금 사원증 원정대 (28칸 대형 스토리 보드게임 · 1~6인 / 멀티 + 사내 NPC AI 지원)
// - 3막 스토리 캠페인(출범 → 심야 감사 → 최후의 주주총회) + 18종 분기 스토리 이벤트(선택지 + 주사위 판정)
// - 14개 사옥 거점(5개 구역 독점 시너지 · 3단계 랜드마크 증축 · 적대적 M&A 인수)
// - 4종 비대칭 직업 + 10종 전략 카드 + 복지 잭팟 + 5종 멀티 엔딩
import { clean } from '../text.js';

const MAX_PLAYERS = 6;
const START_CASH = 1500; // 단위: 만원
const SALARY_BASE = 300;
const TURN_MS = 65_000;
const OPEN_MS = 180_000;

const COLORS = ['#f59e0b', '#38bdf8', '#f43f5e', '#34d399', '#a78bfa', '#fb923c'];
const AI_ROSTER = [
  { name: '해태', job: 'planner' },
  { name: '이무기', job: 'security' },
  { name: '사냥꾼', job: 'special' },
  { name: '나무꾼', job: 'creative' },
  { name: '까치', job: 'planner' },
];

export const JOBS = {
  planner:  { id: 'planner',  ic: '💼', name: '전략기획가', desc: '거점 인수·증축 비용 20% 할인' },
  creative: { id: 'creative', ic: '🎨', name: '크리에이티브', desc: '스토리 판정 주사위 +1 · 평판 획득 1.3배' },
  security: { id: 'security', ic: '🛡️', name: '보안관제팀', desc: '상대 통행료 25% 경감 · 비상 감사 1회 자동 방어' },
  special:  { id: 'special',  ic: '⚡', name: '특수사업부', desc: '전략 카드 2장 시작 · 2턴마다 무료 카드 1장' },
};

export const TILES = [
  { i: 0,  t: 'start',  name: '출근 게이트',   ic: '🚪', desc: '통과 +300만 · 도착 +450만' },
  { i: 1,  t: 'prop',   name: '사내 편의점',   ic: '🏪', g: '1F', col: '#10b981', price: 140, toll: [40, 110, 240, 420] },
  { i: 2,  t: 'story',  name: '사옥 사건',     ic: '📖', desc: '분기 스토리 이벤트 발생' },
  { i: 3,  t: 'prop',   name: '사내 카페',     ic: '☕', g: '1F', col: '#10b981', price: 160, toll: [45, 125, 270, 460] },
  { i: 4,  t: 'prop',   name: '자료 열람실',   ic: '📚', g: '1F', col: '#10b981', price: 180, toll: [55, 145, 310, 520] },
  { i: 5,  t: 'card',   name: '비밀 카드',     ic: '🃏', desc: '전략 카드 1장 획득' },
  { i: 6,  t: 'tax',    name: '사내 복지세',   ic: '💰', amt: 120, desc: '120만원 → 복지 잭팟 적립' },
  { i: 7,  t: 'jail',   name: '야근 감옥',     ic: '🌙', desc: '구금 시 더블·면제권·150만으로 탈출' },
  { i: 8,  t: 'prop',   name: '전략기획실',    ic: '📊', g: '2F', col: '#3b82f6', price: 220, toll: [70, 180, 380, 640] },
  { i: 9,  t: 'story',  name: '사옥 사건',     ic: '📖', desc: '분기 스토리 이벤트 발생' },
  { i: 10, t: 'prop',   name: '크리에이티브팀', ic: '🎨', g: '2F', col: '#3b82f6', price: 240, toll: [75, 195, 410, 690] },
  { i: 11, t: 'prop',   name: '대회의실 A',    ic: '🏛️', g: '2F', col: '#3b82f6', price: 260, toll: [85, 215, 450, 750] },
  { i: 12, t: 'card',   name: '비밀 카드',     ic: '🃏', desc: '전략 카드 1장 획득' },
  { i: 13, t: 'prop',   name: '옥상 정원',     ic: '🌿', g: 'SP', col: '#a855f7', price: 300, toll: [95, 230, 480, 820], repBonus: 6 },
  { i: 14, t: 'jackpot', name: '복지 잭팟',    ic: '🎁', desc: '누적된 사내 복지 잭팟 전액 획득!' },
  { i: 15, t: 'prop',   name: '문서 보관실',   ic: '📁', g: '3F', col: '#e11d48', price: 280, toll: [90, 235, 490, 820] },
  { i: 16, t: 'story',  name: '사옥 사건',     ic: '📖', desc: '분기 스토리 이벤트 발생' },
  { i: 17, t: 'prop',   name: '보안 관제실',   ic: '🖥️', g: '3F', col: '#e11d48', price: 300, toll: [100, 255, 530, 880] },
  { i: 18, t: 'prop',   name: '특수사업부',    ic: '⚡', g: '3F', col: '#e11d48', price: 320, toll: [110, 275, 570, 940] },
  { i: 19, t: 'card',   name: '비밀 카드',     ic: '🃏', desc: '전략 카드 1장 획득' },
  { i: 20, t: 'div',    name: '분기 배당',     ic: '📈', desc: '보유 거점당 +85만원 배당!' },
  { i: 21, t: 'audit',  name: '비상 감사',     ic: '🚨', desc: '즉시 야근 감옥 호출!' },
  { i: 22, t: 'prop',   name: '임원 라운지',   ic: '🛋️', g: '4F', col: '#f59e0b', price: 360, toll: [130, 320, 660, 1080] },
  { i: 23, t: 'story',  name: '사옥 사건',     ic: '📖', desc: '분기 스토리 이벤트 발생' },
  { i: 24, t: 'prop',   name: '비서실',        ic: '🗂️', g: '4F', col: '#f59e0b', price: 390, toll: [145, 350, 720, 1180] },
  { i: 25, t: 'card',   name: '비밀 카드',     ic: '🃏', desc: '전략 카드 1장 획득' },
  { i: 26, t: 'prop',   name: '지하 발전실',   ic: '⚙️', g: 'SP', col: '#a855f7', price: 340, toll: [120, 290, 600, 980], repBonus: 5 },
  { i: 27, t: 'prop',   name: '사장실',        ic: '👑', g: '4F', col: '#f59e0b', price: 450, toll: [175, 420, 860, 1400] },
];

export const CARDS = {
  double:   { id: 'double',   ic: '⚡', name: '더블 주사위',   desc: '이번 턴 주사위 2개를 합산해 이동!' },
  exact:    { id: 'exact',    ic: '🎯', name: '정밀 이동',     desc: '1~6칸 중 원하는 칸수를 정확히 이동!' },
  shield:   { id: 'shield',   ic: '🛡️', name: '감사 방어권',   desc: '다음 통행료·벌금 1회 완전 면제 (자동 발동)' },
  maCoupon: { id: 'maCoupon', ic: '💼', name: 'M&A 반값권',   desc: '이번 턴 적대적 인수/거점 인수 50% 할인' },
  dividend: { id: 'dividend', ic: '📈', name: '사내 주식 급등', desc: '즉시 보유 거점당 +120만 (최소 +180만)' },
  rumor:    { id: 'rumor',    ic: '🔥', name: '사내 루머',     desc: '선두 경쟁자 평판 -18 · 다음 이동 -2칸' },
  swap:     { id: 'swap',     ic: '🔄', name: '자리 바꾸기',   desc: '선두 경쟁자와 보드 위치를 즉시 교환!' },
  bail:     { id: 'bail',     ic: '☕', name: '야근 면제권',   desc: '야근 감옥 즉시 탈출 (또는 비상 감사 방어)' },
  bonus:    { id: 'bonus',    ic: '🎁', name: '특별 상여금',   desc: '즉시 현금 +240만 · 평판 +12 획득' },
  shuffle:  { id: 'shuffle',  ic: '🌪️', name: '부서 개편',     desc: '모든 사원을 1~3칸 랜덤 재배치!' },
};
const CARD_IDS = Object.keys(CARDS);

const CHAPTERS = [
  { act: 1, tag: '제1막 · 출범', title: '황금 사원증 원정대', tollMul: 1.0, salary: 300,
    story: '창립 기념일 아침, 사장이 전 사원에게 선언했다. "정해진 날이 끝나면 가장 높은 기업 가치를 증명한 자에게 차기 본부장 자리와 황금 사원증을 수여한다!"' },
  { act: 2, tag: '제2막 · 심야 감사', title: '권력 다툼과 비밀 거래', tollMul: 1.25, salary: 340,
    story: '사옥 전역에 심야 감사 경보가 울렸다! 거점 통행료가 25% 치솟고, 부서 간 적대적 인수(M&A)와 비밀 루머가 본격화된다.' },
  { act: 3, tag: '제3막 · 주주총회', title: '최후의 본부장 결전', tollMul: 1.5, salary: 400,
    story: '마감 시계가 울린다! 최종 주주총회를 앞두고 통행료가 1.5배로 폭등하고 복지 잭팟이 두 배로 부풀어 올랐다. 마지막 한 수로 판을 뒤집어라!' },
];

// 18종 분기 스토리 이벤트 (선택지 + 주사위 판정 + 평판/자산/카드 결과)
const STORIES = [
  {
    id: 's1', tag: '심야 복사실', title: '미결재 투자 기획서',
    text: '밤 11시 복사실 트레이에 기밀 도장이 찍힌 신규 사업 투자안이 놓여 있다. 결재란은 아직 비어 있다.',
    choices: [
      { id: 'a', label: '비밀리에 선행 투자 (주사위 4+ 대박)', kind: 'roll', dc: 4,
        ok: { cash: 360, rep: 18, msg: '투자 대성공! 차기 에이스로 소문이 퍼졌다 (+360만, 평판 +18).' },
        fail: { cash: -180, rep: -10, tax: 180, msg: '감사팀에 덜미가 잡혀 과태료를 냈다 (-180만, 평판 -10).' } },
      { id: 'b', label: '정직하게 원작성자에게 반환', kind: 'safe',
        ok: { cash: 110, rep: 22, msg: '깊은 신뢰를 얻고 소정의 사례금을 받았다 (+110만, 평판 +22).' } },
    ],
  },
  {
    id: 's2', tag: '1층 사내 카페', title: '전설의 원두 시음회',
    text: '사내 카페 바리스타가 임원진 전용 비밀 블렌드를 슬쩍 건네며 품평을 부탁한다.',
    choices: [
      { id: 'a', label: '임원진에게 직접 프레젠테이션 (주사위 3+)', kind: 'roll', dc: 3,
        ok: { cash: 220, rep: 24, msg: '임원진이 극찬했다! 복지 예산이 배정됐다 (+220만, 평판 +24).' },
        fail: { cash: -90, rep: -5, msg: '너무 쓰다는 혹평을 듣고 커피값만 냈다 (-90만).' } },
      { id: 'b', label: '조용히 동료들과 나눠 마시기', kind: 'safe',
        ok: { rep: 16, card: 1, msg: '사내 인맥이 넓어지며 비밀 정보 카드를 얻었다 (평판 +16, 카드 +1).' } },
    ],
  },
  {
    id: 's3', tag: '엘리베이터 정전', title: '사장과 단둘이 10분',
    text: '엘리베이터가 2층과 3층 사이에서 잠시 멈췄다. 옆에 서 있던 사장이 "자네, 요즘 사옥에서 가장 유망한 부서가 어딘가?"라고 묻는다.',
    choices: [
      { id: 'a', label: '과감한 사옥 혁신안 직언 (주사위 4+)', kind: 'roll', dc: 4,
        ok: { cash: 320, rep: 30, msg: '사장이 크게 웃으며 즉석 특별 포상을 내렸다 (+320만, 평판 +30).' },
        fail: { cash: -120, rep: -8, msg: '준비 부족을 들켜 잔소리를 들었다 (-120만, 평판 -8).' } },
      { id: 'b', label: '안전하게 분기 실적 보고', kind: 'safe',
        ok: { cash: 150, rep: 12, msg: '무난하지만 탄탄한 인상을 남겼다 (+150만, 평판 +12).' } },
    ],
  },
  {
    id: 's4', tag: '옥상 정원', title: '길고양이 사원증 사건',
    text: '옥상 정원 벤치 밑에서 누군가 잃어버린 임원용 보안 키와 길고양이를 동시에 발견했다.',
    choices: [
      { id: 'a', label: '보안 키를 즉시 비서실에 반납', kind: 'safe',
        ok: { cash: 180, rep: 18, msg: '비서실에서 감사 인사와 포상금을 건넸다 (+180만, 평판 +18).' } },
      { id: 'b', label: '고양이에게 츄르 주고 사내 SNS에 올리기 (주사위 3+)', kind: 'roll', dc: 3,
        ok: { cash: 140, rep: 34, msg: '사내 SNS 역대 최다 좋아요 달성! (+140만, 평판 +34).' },
        fail: { cash: -60, rep: 8, msg: '간식값만 나갔지만 사내 호감도는 조금 올랐다 (-60만, 평판 +8).' } },
    ],
  },
  {
    id: 's5', tag: '3층 문서 보관실', title: '먼지 쌓인 창립 주권',
    text: '캐비닛 뒤편에서 오래된 사내 스톡옵션 증서를 발견했다. 아직 유효할지도 모른다.',
    choices: [
      { id: 'a', label: '법무팀에 권리 행사 청구 (주사위 4+)', kind: 'roll', dc: 4,
        ok: { cash: 420, rep: 12, msg: '유효한 창립 스톡옵션이었다! 거액 배당 (+420만, 평판 +12).' },
        fail: { cash: -140, rep: -6, tax: 140, msg: '만료된 증서라 행정 수수료만 물었다 (-140만).' } },
      { id: 'b', label: '사옥 박물관 기증', kind: 'safe',
        ok: { rep: 28, card: 1, msg: '창립 기념 공로상을 받았다! (평판 +28, 전략 카드 +1).' } },
    ],
  },
  {
    id: 's6', tag: '사내 편의점', title: '한정판 야식 독점 찬스',
    text: '편의점에 딱 10개 들어온 전설의 야식 도시락을 발견했다. 야근 중인 부서들이 간절히 찾고 있다.',
    choices: [
      { id: 'a', label: '전부 사서 부서들에 선물 돌리기 (-120만)', kind: 'safe',
        ok: { cash: -120, rep: 38, card: 1, msg: '전 부서의 영웅이 되었다! (평판 +38, 전략 카드 +1).' } },
      { id: 'b', label: '경매로 되팔기 (주사위 3+)', kind: 'roll', dc: 3,
        ok: { cash: 260, rep: -8, msg: '짭짤한 차익을 남겼지만 약간의 눈총을 받았다 (+260만, 평판 -8).' },
        fail: { cash: -100, rep: -15, msg: '불공정 거래로 신고당했다 (-100만, 평판 -15).' } },
    ],
  },
  {
    id: 's7', tag: '대회의실 A', title: '갑작스러운 해외 바이어 화상회의',
    text: '담당 팀장이 지각한 사이 해외 바이어가 먼저 접속했다. 누군가 지금 마이크를 잡아야 한다!',
    choices: [
      { id: 'a', label: '즉흥 영어 프레젠테이션 돌입 (주사위 4+)', kind: 'roll', dc: 4,
        ok: { cash: 380, rep: 26, msg: '계약 성사! 사옥 전체에 이름이 울려 퍼졌다 (+380만, 평판 +26).' },
        fail: { cash: -150, rep: -12, msg: '버벅대다 계약을 놓쳤다 (-150만, 평판 -12).' } },
      { id: 'b', label: '재치 있게 10분 아이스브레이킹으로 시간 벌기', kind: 'safe',
        ok: { cash: 130, rep: 15, msg: '무사히 팀장에게 바통을 넘겼다 (+130만, 평판 +15).' } },
    ],
  },
  {
    id: 's8', tag: '보안 관제실', title: '수상한 야간 접속 로그',
    text: '관제실 모니터에 정체불명의 외부 IP가 사옥 서버를 두드리는 경고등이 깜빡인다.',
    choices: [
      { id: 'a', label: '직접 역추적 방화벽 가동 (주사위 4+)', kind: 'roll', dc: 4,
        ok: { cash: 300, rep: 24, card: 1, msg: '해킹을 완벽히 차단해 보안 포상을 받았다 (+300만, 평판 +24, 카드 +1).' },
        fail: { cash: -160, rep: -8, tax: 160, msg: '오탐지로 사내 와이파이를 10분 끊어 버렸다 (-160만).' } },
      { id: 'b', label: '메뉴얼대로 관제팀에 즉시 에스컬레이션', kind: 'safe',
        ok: { cash: 100, rep: 16, msg: '침착한 대응으로 칭찬을 받았다 (+100만, 평판 +16).' } },
    ],
  },
  {
    id: 's9', tag: '사내 게시판', title: '익명 제보함의 비밀',
    text: '누군가 사내 게시판 뒤에 경쟁 부서의 약점이 담긴 메모를 붙여 두었다.',
    choices: [
      { id: 'a', label: '비밀 정보 카드로 확보하기', kind: 'safe',
        ok: { card: 2, rep: -6, msg: '유용한 전략 카드 2장을 손에 넣었다 (카드 +2, 평판 -6).' } },
      { id: 'b', label: '비방 글은 즉시 떼어내고 공정 경쟁 선언', kind: 'safe',
        ok: { cash: 120, rep: 26, msg: '깨끗한 사내 문화를 지킨 공로가 인정됐다 (+120만, 평판 +26).' } },
    ],
  },
  {
    id: 's10', tag: '지하 비상 발전실', title: '전력 피크 절감 프로젝트',
    text: '사옥 전력 소비가 치솟고 있다. 발전실 제어반을 조정하면 막대한 운영비를 아낄 수 있다.',
    choices: [
      { id: 'a', label: '고효율 모드 수동 튜닝 (주사위 3+)', kind: 'roll', dc: 3,
        ok: { cash: 280, rep: 18, msg: '전기료 30% 절감 성공! 인센티브 지급 (+280만, 평판 +18).' },
        fail: { cash: -130, rep: -6, tax: 130, msg: '차단기가 내려가 복구 비용이 청구됐다 (-130만).' } },
      { id: 'b', label: '안전 점검표만 작성하고 복귀', kind: 'safe',
        ok: { cash: 110, rep: 10, msg: '성실한 시설 관리 수당을 받았다 (+110만, 평판 +10).' } },
    ],
  },
  {
    id: 's11', tag: '임원 라운지', title: '비공개 M&A 만찬 초대',
    text: '임원 라운지에서 열리는 비공개 전략 만찬에 빈 자리가 하나 생겼다.',
    choices: [
      { id: 'a', label: '참가비 150만 내고 핵심 인맥 확보', kind: 'safe',
        ok: { cash: -150, rep: 42, card: 1, msg: '핵심 임원들과 독대했다! (평판 +42, 전략 카드 +1).' } },
      { id: 'b', label: '초대권을 다른 사원에게 양보하고 정보 듣기', kind: 'safe',
        ok: { cash: 190, rep: 10, msg: '고마워한 동료가 투자 팁과 사례금을 건넸다 (+190만, 평판 +10).' } },
    ],
  },
  {
    id: 's12', tag: '사옥 로비', title: '신입사원 멘토링 데이',
    text: '신입사원들이 길을 잃고 로비에서 두리번거리고 있다.',
    choices: [
      { id: 'a', label: '직접 사옥 투어 가이드 자청', kind: 'safe',
        ok: { cash: 120, rep: 25, msg: '최고의 선배로 뽑혔다! (+120만, 평판 +25).' } },
      { id: 'b', label: '빠르게 핵심 단축 경로만 알려주고 업무 집중 (주사위 3+)', kind: 'roll', dc: 3,
        ok: { cash: 250, rep: 12, msg: '효율의 달인! 밀린 실적까지 완수했다 (+250만, 평판 +12).' },
        fail: { cash: -70, rep: -4, msg: '서두르다 보고서 오타가 났다 (-70만).' } },
    ],
  },
  {
    id: 's13', tag: '전략기획실', title: '사내 신사업 아이디어 경연',
    text: '상금 400만원이 걸린 사내 아이디어 공모전 마감이 10분 남았다!',
    choices: [
      { id: 'a', label: '밤샘 기획안으로 대상 도전! (주사위 5+)', kind: 'roll', dc: 5,
        ok: { cash: 460, rep: 32, msg: '만장일치 대상 수상! 전설이 되었다 (+460만, 평판 +32).' },
        fail: { cash: -110, rep: 6, msg: '아쉽게 탈락했지만 도전 정신은 인정받았다 (-110만, 평판 +6).' } },
      { id: 'b', label: '탄탄한 실무 개선안으로 장려상 노리기', kind: 'safe',
        ok: { cash: 170, rep: 14, msg: '깔끔하게 장려상과 상금을 챙겼다 (+170만, 평판 +14).' } },
    ],
  },
  {
    id: 's14', tag: '특수사업부', title: '의문의 프로토타입 테스트',
    text: '특수사업부 책상 위에 반짝이는 신형 사내 웨어러블 시제품이 놓여 있다.',
    choices: [
      { id: 'a', label: '직접 착용하고 실전 테스트 (주사위 3+)', kind: 'roll', dc: 3,
        ok: { cash: 240, rep: 18, card: 1, msg: '테스트 대성공! 시제품 보너스와 카드 획득 (+240만, 평판 +18, 카드 +1).' },
        fail: { cash: -120, rep: -6, msg: '과열로 수리비만 물었다 (-120만).' } },
      { id: 'b', label: '데이터 분석 리포트만 제출', kind: 'safe',
        ok: { cash: 140, rep: 14, msg: '안정적인 연구 보조금을 받았다 (+140만, 평판 +14).' } },
    ],
  },
  {
    id: 's15', tag: '자료 열람실', title: '경쟁사 동향 보고서 해독',
    text: '열람실 서고에서 암호처럼 적힌 시장 분석 자료를 찾아냈다.',
    choices: [
      { id: 'a', label: '핵심만 추려 전략 카드로 변환', kind: 'safe',
        ok: { card: 2, rep: 8, msg: '실전 전략 카드 2장을 확보했다! (카드 +2, 평판 +8).' } },
      { id: 'b', label: '경영진 브리핑으로 승부 (주사위 4+)', kind: 'roll', dc: 4,
        ok: { cash: 340, rep: 22, msg: '정확한 예측으로 거액 성과급을 받았다 (+340만, 평판 +22).' },
        fail: { cash: -100, rep: -8, msg: '해석이 빗나가 민망해졌다 (-100만, 평판 -8).' } },
    ],
  },
  {
    id: 's16', tag: '정문 앞 광장', title: '사옥 앞 푸드트럭 축제',
    text: '점심시간 정문 앞에 인기 푸드트럭이 열렸다. 전 사원이 몰려들고 있다.',
    choices: [
      { id: 'a', label: '골든벨 울리기! (-140만 · 평판 대폭발)', kind: 'safe',
        ok: { cash: -140, rep: 45, msg: '사옥 인기 투표 1위 등극! (현금 -140만, 평판 +45).' } },
      { id: 'b', label: '쿠폰 이벤트 참여 (주사위 3+)', kind: 'roll', dc: 3,
        ok: { cash: 220, rep: 14, msg: '1등 상품권에 당첨됐다! (+220만, 평판 +14).' },
        fail: { cash: 40, rep: 6, msg: '참가상 커피 쿠폰을 받았다 (+40만, 평판 +6).' } },
    ],
  },
  {
    id: 's17', tag: '비서실', title: '사장님 긴급 일정 조율',
    text: '사장님의 두 가지 중요 미팅이 겹쳐 비서실이 패닉에 빠졌다.',
    choices: [
      { id: 'a', label: '직접 셔틀 동선과 의전을 재설계 (주사위 4+)', kind: 'roll', dc: 4,
        ok: { cash: 350, rep: 28, msg: '완벽한 일정 소화! 사장의 신임이 급상승했다 (+350만, 평판 +28).' },
        fail: { cash: -120, rep: -10, msg: '동선이 꼬여 진땀을 뺐다 (-120만, 평판 -10).' } },
      { id: 'b', label: '차분히 화상 미팅으로 한 건 전환', kind: 'safe',
        ok: { cash: 150, rep: 16, msg: '현명한 판단으로 위기를 넘겼다 (+150만, 평판 +16).' } },
    ],
  },
  {
    id: 's18', tag: '사옥 옥상', title: '황금 사원증의 소문',
    text: '해 질 녘 옥상에서 베테랑 간부가 다가와 "진짜 승자는 현금만 쥐고 있지 않는다"며 의미심장한 조언을 건넨다.',
    choices: [
      { id: 'a', label: '조언을 새겨 듣고 전략 카드 뽑기', kind: 'safe',
        ok: { card: 1, rep: 22, cash: 90, msg: '새로운 통찰을 얻었다 (+90만, 평판 +22, 전략 카드 +1).' } },
      { id: 'b', label: '즉시 과감한 베팅으로 기세 몰기 (주사위 4+)', kind: 'roll', dc: 4,
        ok: { cash: 400, rep: 20, msg: '승부사 기질이 통했다! (+400만, 평판 +20).' },
        fail: { cash: -180, rep: -6, tax: 180, msg: '과욕이 화를 불렀다 (-180만).' } },
    ],
  },
];

function rand(n) { return (Math.random() * n) | 0; }
function roll1() { return 1 + rand(6); }
function drawCardId() { return CARD_IDS[rand(CARD_IDS.length)]; }

export class BoardGame {
  static rates = { bg: [28, 4000] };

  constructor(play) {
    this.o = play.o;
    this.g = null;
  }

  nameOf(id) {
    const p = this.g?.players.find((x) => x.id === id);
    if (p) return p.name;
    return this.o.online.get(id)?.a?.name || this.o.userById?.(id)?.name || '사원';
  }

  clearTimers() {
    if (!this.g) return;
    clearTimeout(this.g.timer);
    clearTimeout(this.g.aiTimer);
    this.g.timer = null;
    this.g.aiTimer = null;
  }

  chapterOf(g = this.g) {
    if (!g) return CHAPTERS[0];
    const r = Math.max(1, g.round);
    const t1 = Math.max(2, Math.ceil(g.maxRounds / 3));
    const t2 = Math.max(t1 + 2, Math.ceil((g.maxRounds * 2) / 3));
    if (r <= t1) return CHAPTERS[0];
    if (r <= t2) return CHAPTERS[1];
    return CHAPTERS[2];
  }

  netWorth(p, g = this.g) {
    let propVal = 0;
    for (const [ti, o] of Object.entries(g.owners)) {
      if (o.id === p.id) {
        const tile = TILES[+ti];
        propVal += Math.round(tile.price * (1 + o.lv * 0.55));
      }
    }
    return Math.round(p.cash + propVal + Math.max(0, p.rep) * 14);
  }

  ownedCount(pid, g = this.g) {
    let n = 0;
    for (const o of Object.values(g.owners)) if (o.id === pid) n++;
    return n;
  }

  hasMonopoly(pid, group, g = this.g) {
    if (!group) return false;
    const same = TILES.filter((t) => t.g === group);
    return same.length > 0 && same.every((t) => g.owners[t.i]?.id === pid);
  }

  costOf(p, base, half = false) {
    let k = p.job === 'planner' ? 0.8 : 1;
    if (half) k *= 0.5;
    return Math.max(40, Math.round(base * k));
  }

  tollOf(tile, ownerObj, visitor, g = this.g) {
    const ch = this.chapterOf(g);
    let amt = tile.toll[Math.min(3, ownerObj.lv)] || tile.toll[0];
    if (this.hasMonopoly(ownerObj.id, tile.g, g)) amt = Math.round(amt * 1.65);
    amt = Math.round(amt * ch.tollMul);
    if (visitor.job === 'security') amt = Math.round(amt * 0.75);
    return Math.max(20, amt);
  }

  addLog(text) {
    if (!this.g) return;
    this.g.log.push({ r: this.g.round, t: text });
    if (this.g.log.length > 36) this.g.log.shift();
  }

  snap(forId) {
    const g = this.g;
    if (!g) return { ph: 'idle' };
    const mine = !!forId && g.players.some((p) => p.id === forId && !p.ai);
    const cur = g.players[g.turn] || null;
    const ch = this.chapterOf(g);
    const ranks = [...g.players]
      .map((p) => ({ id: p.id, worth: this.netWorth(p, g) }))
      .sort((a, b) => b.worth - a.worth);

    return {
      ph: g.ph,
      host: g.host,
      mine,
      round: g.round,
      maxRounds: g.maxRounds,
      chapter: ch,
      jackpot: g.jackpot,
      turnId: cur?.id || '',
      turnName: cur?.name || '',
      turnStep: g.step, // 'roll' | 'action' | 'story' | 'done'
      lastDice: g.lastDice,
      owners: g.owners,
      pending: g.pending, // { kind: 'buy'|'upgrade'|'ma'|'story'|'jail', ... }
      endsAt: g.endsAt || 0,
      log: g.log.slice(-14),
      ending: g.ph === 'end' ? g.ending : null,
      tiles: g.ph !== 'idle' ? TILES : undefined,
      jobs: JOBS,
      cardsMeta: CARDS,
      players: g.players.map((p) => {
        const isMe = p.id === forId;
        const rk = ranks.findIndex((x) => x.id === p.id) + 1;
        return {
          id: p.id,
          name: p.name,
          ai: !!p.ai,
          color: p.color,
          job: p.job,
          pos: p.pos,
          cash: p.cash,
          rep: p.rep,
          worth: this.netWorth(p, g),
          rank: rk,
          jail: p.jail,
          shield: p.shield,
          maHalf: p.maHalf,
          doubleNext: p.doubleNext,
          slowNext: p.slowNext,
          props: this.ownedCount(p.id, g),
          cardCount: p.cards.length,
          cards: isMe ? p.cards : undefined,
        };
      }),
    };
  }

  broadcast(extra = {}, toAllOffice = false) {
    const g = this.g;
    for (const [id, peer] of this.o.online) {
      if (!toAllOffice && (!g || !g.players.some((p) => p.id === id))) continue;
      this.o.send(peer.ws, { t: 'bg', ...this.snap(id), ...extra });
    }
  }

  state(ws, a) {
    return this.snap(a.id);
  }

  left(a) {
    const g = this.g;
    if (!g) return;
    const idx = g.players.findIndex((p) => p.id === a.id);
    if (idx < 0) return;
    if (g.ph === 'open') {
      g.players.splice(idx, 1);
      const humans = g.players.filter((p) => !p.ai);
      if (!humans.length) return this.endAll();
      if (g.host === a.id) g.host = humans[0].id;
      this.broadcast({ ev: 'left', by: a.name }, true);
      return;
    }
    // 진행 중 퇴장 시 AI가 이어서 플레이 (다른 참가자 게임이 끊기지 않도록!)
    const p = g.players[idx];
    p.ai = true;
    p.name = `${p.name}(AI)`;
    this.addLog(`${p.name} 사원이 자리를 비워 AI 대리 진행으로 전환됐어요.`);
    const humans = g.players.filter((x) => !x.ai);
    if (!humans.length) return this.endAll();
    if (g.host === a.id) g.host = humans[0].id;
    this.broadcast({ ev: 'aiTakeover' });
    if (g.players[g.turn]?.id === p.id) this.scheduleAi();
  }

  endAll(note = '') {
    if (!this.g) return;
    this.clearTimers();
    this.g = null;
    for (const peer of this.o.online.values()) {
      this.o.send(peer.ws, { t: 'bg', ph: 'idle', ...(note ? { note } : {}) });
    }
  }

  startGame() {
    const g = this.g;
    if (!g || g.players.length < 2) return;
    this.clearTimers();
    g.ph = 'play';
    g.round = 1;
    g.turn = 0;
    g.step = 'roll';
    g.jackpot = 250;
    g.owners = {};
    g.pending = null;
    g.lastDice = null;
    g.usedStories = new Set();
    g.log = [];
    g.lastChapter = 1;

    for (let i = 0; i < g.players.length; i++) {
      const p = g.players[i];
      p.pos = 0;
      p.cash = START_CASH;
      p.rep = 20;
      p.jail = 0;
      p.shield = 0;
      p.auditSafe = p.job === 'security' ? 1 : 0;
      p.maHalf = false;
      p.doubleNext = false;
      p.slowNext = false;
      p.turnsTaken = 0;
      p.color = COLORS[i % COLORS.length];
      p.cards = p.job === 'special' ? [drawCardId(), drawCardId()] : [drawCardId()];
    }

    const ch = this.chapterOf(g);
    this.addLog(`📖 ${ch.tag} — ${ch.title} 시작! (${g.players.length}명 · ${g.maxRounds}라운드)`);
    this.beginTurn(true);
  }

  beginTurn(isStart = false) {
    const g = this.g;
    if (!g || g.ph !== 'play') return;
    this.clearTimers();
    const p = g.players[g.turn];
    p.turnsTaken = (p.turnsTaken || 0) + 1;
    p.maHalf = false;
    g.pending = null;
    g.step = 'roll';
    g.endsAt = Date.now() + TURN_MS;

    // 옥상 정원 / 지하 발전실 보유 패시브 평판
    for (const [ti, o] of Object.entries(g.owners)) {
      if (o.id === p.id && TILES[+ti].repBonus) p.rep += TILES[+ti].repBonus;
    }
    // 특수사업부: 매 2턴마다 무료 카드 1장
    if (p.job === 'special' && p.turnsTaken > 1 && p.turnsTaken % 2 === 1 && p.cards.length < 5) {
      const cid = drawCardId();
      p.cards.push(cid);
      this.addLog(`⚡ ${p.name} 특수사업부 보너스: [${CARDS[cid].name}] 획득!`);
    }

    if (p.jail > 0) {
      g.pending = { kind: 'jail', turns: p.jail, hasBail: p.cards.includes('bail') };
    }

    this.broadcast({ ev: isStart ? 'start' : 'turn', note: isStart ? '황금 사원증 원정대가 출범했습니다!' : '' }, isStart);

    if (p.ai) {
      this.scheduleAi();
    } else {
      g.timer = setTimeout(() => {
        if (this.g === g && g.ph === 'play' && g.players[g.turn]?.id === p.id) {
          this.autoResolveTurn();
        }
      }, TURN_MS);
    }
  }

  scheduleAi() {
    const g = this.g;
    if (!g || g.ph !== 'play') return;
    clearTimeout(g.aiTimer);
    g.aiTimer = setTimeout(() => {
      if (this.g !== g || g.ph !== 'play') return;
      const p = g.players[g.turn];
      if (!p?.ai) return;
      this.runAiStep(p);
    }, 950);
  }

  runAiStep(p) {
    const g = this.g;
    if (!g) return;
    if (g.step === 'roll') {
      if (p.jail > 0) {
        if (p.cards.includes('bail')) return this.useCard(p, 'bail');
        if (p.cash >= 400) return this.payBail(p);
        return this.rollDice(p);
      }
      // AI 가끔 유리한 카드 사용
      if (p.cards.length && Math.random() < 0.45) {
        const good = p.cards.find((c) => ['bonus', 'dividend', 'double', 'shield', 'rumor'].includes(c));
        if (good) {
          this.useCard(p, good);
          if (this.g !== g || g.ph !== 'play') return;
        }
      }
      this.rollDice(p);
      return;
    }
    if (g.step === 'story' && g.pending?.kind === 'story') {
      const ch = g.pending.story.choices;
      const pick = p.job === 'creative' || Math.random() < 0.55 ? ch[0] : ch[ch.length - 1];
      this.resolveStoryChoice(p, pick.id);
      return;
    }
    if (g.step === 'action' && g.pending) {
      const pd = g.pending;
      if (pd.kind === 'buy' && p.cash >= pd.cost + 180) return this.actBuy(p, true);
      if (pd.kind === 'upgrade' && p.cash >= pd.cost + 240) return this.actUpgrade(p, true);
      if (pd.kind === 'ma' && p.cash >= pd.cost + 320 && Math.random() < 0.65) return this.actTakeover(p, true);
      return this.nextTurn();
    }
    this.nextTurn();
  }

  autoResolveTurn() {
    const g = this.g;
    if (!g || g.ph !== 'play') return;
    const p = g.players[g.turn];
    if (g.step === 'roll') {
      this.rollDice(p);
      if (g.step !== 'roll') {
        setTimeout(() => { if (this.g === g && g.players[g.turn]?.id === p.id) this.autoResolveTurn(); }, 900);
      }
    } else if (g.step === 'story' && g.pending?.story) {
      this.resolveStoryChoice(p, g.pending.story.choices[g.pending.story.choices.length - 1].id);
    } else {
      this.nextTurn();
    }
  }

  payBail(p) {
    const g = this.g;
    if (!g || p.jail <= 0 || p.cash < 150) return;
    p.cash -= 150;
    g.jackpot += 150;
    p.jail = 0;
    g.pending = null;
    this.addLog(`💸 ${p.name} 사원이 야근 대휴비 150만원을 내고 즉시 복귀!`);
    this.broadcast({ ev: 'bail' });
    if (p.ai) this.scheduleAi();
  }

  useCard(p, cardId, param = 0) {
    const g = this.g;
    if (!g || g.step !== 'roll') return;
    const idx = p.cards.indexOf(cardId);
    if (idx < 0) return;
    const meta = CARDS[cardId];
    if (!meta) return;

    if (cardId === 'bail') {
      if (p.jail <= 0) return;
      p.cards.splice(idx, 1);
      p.jail = 0;
      g.pending = null;
      this.addLog(`☕ ${p.name}: [야근 면제권] 사용! 즉시 야근 감옥 탈출!`);
      this.broadcast({ ev: 'card' });
      if (p.ai) this.scheduleAi();
      return;
    }

    if (p.jail > 0) return;
    p.cards.splice(idx, 1);

    if (cardId === 'double') {
      p.doubleNext = true;
      this.addLog(`⚡ ${p.name}: [더블 주사위] 장전!`);
    } else if (cardId === 'exact') {
      const steps = Math.max(1, Math.min(6, (+param | 0) || 3));
      this.addLog(`🎯 ${p.name}: [정밀 이동]으로 정확히 ${steps}칸 전진!`);
      this.movePlayer(p, steps, [steps]);
      return;
    } else if (cardId === 'shield') {
      p.shield += 1;
      this.addLog(`🛡️ ${p.name}: [감사 방어권] 활성화 (다음 통행료·벌금 면제).`);
    } else if (cardId === 'maCoupon') {
      p.maHalf = true;
      this.addLog(`💼 ${p.name}: [M&A 반값권] 활성화!`);
    } else if (cardId === 'dividend') {
      const gain = Math.max(180, this.ownedCount(p.id) * 120);
      p.cash += gain;
      this.addLog(`📈 ${p.name}: [사내 주식 급등]으로 +${gain}만원 배당!`);
    } else if (cardId === 'bonus') {
      const repAdd = p.job === 'creative' ? 16 : 12;
      p.cash += 240;
      p.rep += repAdd;
      this.addLog(`🎁 ${p.name}: [특별 상여금] +240만원 · 평판 +${repAdd}!`);
    } else if (cardId === 'rumor') {
      const target = [...g.players].filter((x) => x.id !== p.id).sort((a, b) => this.netWorth(b) - this.netWorth(a))[0];
      if (target) {
        target.rep = Math.max(0, target.rep - 18);
        target.slowNext = true;
        this.addLog(`🔥 ${p.name}: ${target.name}에게 [사내 루머] 투척! (평판 -18, 다음 이동 -2칸)`);
      }
    } else if (cardId === 'swap') {
      const target = [...g.players].filter((x) => x.id !== p.id).sort((a, b) => this.netWorth(b) - this.netWorth(a))[0];
      if (target) {
        const tmp = p.pos;
        p.pos = target.pos;
        target.pos = tmp;
        this.addLog(`🔄 ${p.name}: 선두 ${target.name} 사원과 사옥 위치를 맞바꿨다!`);
      }
    } else if (cardId === 'shuffle') {
      for (const q of g.players) {
        if (q.jail > 0) continue;
        q.pos = (q.pos + 1 + rand(3)) % TILES.length;
      }
      this.addLog(`🌪️ ${p.name}: [부서 개편] 발동! 모든 사원이 재배치됐다!`);
    }

    this.broadcast({ ev: 'card' });
  }

  rollDice(p) {
    const g = this.g;
    if (!g || g.step !== 'roll') return;
    const ch = this.chapterOf(g);

    if (p.jail > 0) {
      const d1 = roll1(), d2 = roll1();
      g.lastDice = { by: p.id, vals: [d1, d2], sum: d1 + d2 };
      if (d1 === d2) {
        p.jail = 0;
        g.pending = null;
        this.addLog(`🎲 ${p.name}: 더블(${d1}+${d2})! 야근 감옥 탈출!`);
        this.movePlayer(p, d1 + d2, [d1, d2]);
      } else {
        p.jail -= 1;
        this.addLog(`🌙 ${p.name}: 야근 탈출 실패 (${d1}, ${d2}) — 남은 야근 ${p.jail}턴.`);
        this.nextTurn();
      }
      return;
    }

    const vals = p.doubleNext ? [roll1(), roll1()] : [roll1()];
    p.doubleNext = false;
    let steps = vals.reduce((a, b) => a + b, 0);
    if (p.slowNext) {
      steps = Math.max(1, steps - 2);
      p.slowNext = false;
      this.addLog(`🔥 ${p.name} 루머 여파로 이동 -2칸!`);
    }
    this.movePlayer(p, steps, vals);
  }

  movePlayer(p, steps, vals) {
    const g = this.g;
    const ch = this.chapterOf(g);
    const prev = p.pos;
    const next = (prev + steps) % TILES.length;
    const passedStart = prev + steps >= TILES.length;
    p.pos = next;
    g.lastDice = { by: p.id, vals, sum: steps };

    if (passedStart) {
      const bonus = next === 0 ? Math.round(ch.salary * 1.5) : ch.salary;
      p.cash += bonus;
      this.addLog(`🚪 ${p.name}: 출근 게이트 ${next === 0 ? '정확히 도착' : '통과'}! 월급 +${bonus}만원.`);
    }

    const tile = TILES[next];
    this.landOn(p, tile);
  }

  landOn(p, tile) {
    const g = this.g;
    const ch = this.chapterOf(g);

    if (tile.t === 'start' || tile.t === 'jail') {
      if (tile.t === 'jail') this.addLog(`🌙 ${p.name}: 야근 감옥 면회 방문 (무사 통과).`);
      return this.nextTurn();
    }

    if (tile.t === 'tax') {
      if (p.shield > 0) {
        p.shield -= 1;
        this.addLog(`🛡️ ${p.name}: [감사 방어권]으로 복지세 ${tile.amt}만원 면제!`);
      } else {
        const pay = Math.min(p.cash, tile.amt);
        p.cash -= pay;
        g.jackpot += pay;
        this.addLog(`💰 ${p.name}: 사내 복지세 -${pay}만원 납부 (잭팟 ${g.jackpot}만원).`);
      }
      return this.nextTurn();
    }

    if (tile.t === 'jackpot') {
      const mul = ch.act === 3 ? 2 : 1;
      const win = g.jackpot * mul;
      p.cash += win;
      g.jackpot = 200;
      this.addLog(`🎁 ${p.name}: 사옥 복지 잭팟 대당첨!! +${win}만원 독식!`);
      return this.nextTurn();
    }

    if (tile.t === 'div') {
      const cnt = this.ownedCount(p.id);
      const gain = Math.max(120, cnt * 85 + Math.round(p.rep * 2));
      p.cash += gain;
      this.addLog(`📈 ${p.name}: 분기 배당 수령 +${gain}만원 (거점 ${cnt}곳).`);
      return this.nextTurn();
    }

    if (tile.t === 'audit') {
      if (p.auditSafe > 0) {
        p.auditSafe -= 1;
        this.addLog(`🛡️ ${p.name}: 보안관제팀 패시브로 비상 감사 호출을 무효화했다!`);
        return this.nextTurn();
      }
      if (p.cards.includes('bail')) {
        p.cards.splice(p.cards.indexOf('bail'), 1);
        this.addLog(`☕ ${p.name}: [야근 면제권] 자동 발동으로 비상 감사를 빠져나왔다!`);
        return this.nextTurn();
      }
      p.pos = 7;
      p.jail = 2;
      this.addLog(`🚨 ${p.name}: 비상 감사 호출! 야근 감옥(2턴)으로 이동!`);
      return this.nextTurn();
    }

    if (tile.t === 'card') {
      if (p.cards.length >= 5) {
        p.cash += 120;
        this.addLog(`🃏 ${p.name}: 카드가 가득 차 현금 보너스 +120만원 수령.`);
      } else {
        const cid = drawCardId();
        p.cards.push(cid);
        this.addLog(`🃏 ${p.name}: 비밀 전략 카드 [${CARDS[cid].name}] 획득!`);
      }
      return this.nextTurn();
    }

    if (tile.t === 'story') {
      const pool = STORIES.filter((s) => !g.usedStories.has(s.id));
      const list = pool.length ? pool : STORIES;
      const story = list[rand(list.length)];
      g.usedStories.add(story.id);
      g.step = 'story';
      g.pending = { kind: 'story', tile: tile.i, story };
      this.addLog(`📖 ${p.name}: [${story.title}] 스토리 사건 발생!`);
      this.broadcast({ ev: 'story' });
      if (p.ai) this.scheduleAi();
      return;
    }

    if (tile.t === 'prop') {
      const o = g.owners[tile.i];
      if (!o) {
        const cost = this.costOf(p, tile.price, p.maHalf);
        if (p.cash >= cost) {
          g.step = 'action';
          g.pending = { kind: 'buy', tile: tile.i, name: tile.name, cost };
          this.broadcast({ ev: 'land' });
          if (p.ai) this.scheduleAi();
          return;
        }
        this.addLog(`${p.name}: [${tile.name}] 도착 (인수 자금 부족).`);
        return this.nextTurn();
      }

      if (o.id === p.id) {
        if (o.lv < 3) {
          const upCost = this.costOf(p, Math.round(tile.price * (0.65 + o.lv * 0.25)), p.maHalf);
          if (p.cash >= upCost) {
            g.step = 'action';
            g.pending = { kind: 'upgrade', tile: tile.i, name: tile.name, lv: o.lv, nextLv: o.lv + 1, cost: upCost };
            this.broadcast({ ev: 'land' });
            if (p.ai) this.scheduleAi();
            return;
          }
        }
        this.addLog(`${p.name}: 본인 거점 [${tile.name} Lv.${o.lv}] 시찰.`);
        return this.nextTurn();
      }

      // 남의 거점: 통행료 납부 + Lv.3 미만이면 적대적 인수(M&A) 선택 가능!
      const ownerPlayer = g.players.find((x) => x.id === o.id);
      const toll = this.tollOf(tile, o, p, g);
      if (p.shield > 0) {
        p.shield -= 1;
        this.addLog(`🛡️ ${p.name}: [감사 방어권]으로 ${ownerPlayer?.name || '상대'}의 [${tile.name}] 통행료 ${toll}만 면제!`);
      } else {
        const paid = Math.min(p.cash, toll);
        p.cash -= paid;
        if (ownerPlayer) ownerPlayer.cash += paid;
        this.addLog(`💸 ${p.name} → ${ownerPlayer?.name || '상대'}: [${tile.name}] 이용료 ${paid}만원 지급.`);
      }

      if (o.lv < 3) {
        const maCost = this.costOf(p, Math.round(tile.price * (1.35 + o.lv * 0.45)), p.maHalf);
        if (p.cash >= maCost) {
          g.step = 'action';
          g.pending = { kind: 'ma', tile: tile.i, name: tile.name, ownerName: ownerPlayer?.name || '상대', lv: o.lv, cost: maCost };
          this.broadcast({ ev: 'land' });
          if (p.ai) this.scheduleAi();
          return;
        }
      }
      return this.nextTurn();
    }

    this.nextTurn();
  }

  resolveStoryChoice(p, choiceId) {
    const g = this.g;
    if (!g || g.step !== 'story' || g.pending?.kind !== 'story') return;
    const story = g.pending.story;
    const ch = story.choices.find((x) => x.id === choiceId) || story.choices[0];
    let res = ch.ok;
    let rollInfo = '';
    if (ch.kind === 'roll') {
      const r = roll1();
      const bonus = p.job === 'creative' ? 1 : 0;
      const tot = r + bonus;
      const ok = tot >= ch.dc;
      res = ok ? ch.ok : ch.fail;
      rollInfo = ` (판정 🎲${r}${bonus ? '+1' : ''}/${ch.dc} → ${ok ? '성공' : '실패'})`;
    }

    if (res.cash) {
      if (res.cash < 0 && p.shield > 0) {
        p.shield -= 1;
        this.addLog(`🛡️ ${p.name}: [감사 방어권]으로 손실 방어!`);
      } else {
        const delta = res.cash < 0 ? -Math.min(p.cash, -res.cash) : res.cash;
        p.cash += delta;
        if (res.tax && delta < 0) g.jackpot += -delta;
      }
    }
    if (res.rep) {
      const mul = res.rep > 0 && p.job === 'creative' ? 1.3 : 1;
      p.rep = Math.max(0, Math.round(p.rep + res.rep * mul));
    }
    if (res.card) {
      for (let i = 0; i < res.card && p.cards.length < 5; i++) p.cards.push(drawCardId());
    }

    this.addLog(`📖 ${p.name} [${story.title}]${rollInfo}: ${res.msg}`);
    this.nextTurn();
  }

  actBuy(p, yes) {
    const g = this.g;
    if (!g || g.step !== 'action' || g.pending?.kind !== 'buy') return;
    const { tile: ti, name, cost } = g.pending;
    if (yes && p.cash >= cost && !g.owners[ti]) {
      p.cash -= cost;
      p.rep += 8;
      g.owners[ti] = { id: p.id, lv: 1, color: p.color };
      const mono = this.hasMonopoly(p.id, TILES[ti].g, g);
      this.addLog(`🏢 ${p.name}: [${name}] 인수 완료! (-${cost}만${mono ? ' · 🌟 구역 독점 달성!' : ''})`);
    } else {
      this.addLog(`${p.name}: [${name}] 인수를 보류했다.`);
    }
    this.nextTurn();
  }

  actUpgrade(p, yes) {
    const g = this.g;
    if (!g || g.step !== 'action' || g.pending?.kind !== 'upgrade') return;
    const { tile: ti, name, nextLv, cost } = g.pending;
    const o = g.owners[ti];
    if (yes && o && o.id === p.id && p.cash >= cost && o.lv < 3) {
      p.cash -= cost;
      o.lv = nextLv;
      p.rep += nextLv === 3 ? 20 : 10;
      this.addLog(`⭐ ${p.name}: [${name}] Lv.${nextLv}${nextLv === 3 ? ' 랜드마크 완공!' : ' 증축!'} (-${cost}만)`);
    }
    this.nextTurn();
  }

  actTakeover(p, yes) {
    const g = this.g;
    if (!g || g.step !== 'action' || g.pending?.kind !== 'ma') return;
    const { tile: ti, name, cost } = g.pending;
    const o = g.owners[ti];
    if (yes && o && o.id !== p.id && o.lv < 3 && p.cash >= cost) {
      const prevOwner = g.players.find((x) => x.id === o.id);
      p.cash -= cost;
      if (prevOwner) prevOwner.cash += Math.round(cost * 0.65);
      o.id = p.id;
      o.color = p.color;
      p.rep += 12;
      this.addLog(`🔥 ${p.name}: [${name}] 적대적 인수(M&A) 성공!! (-${cost}만)`);
    }
    this.nextTurn();
  }

  nextTurn() {
    const g = this.g;
    if (!g || g.ph !== 'play') return;
    g.pending = null;
    g.turn = (g.turn + 1) % g.players.length;
    if (g.turn === 0) {
      g.round += 1;
      if (g.round > g.maxRounds) {
        this.finishGame();
        return;
      }
      const ch = this.chapterOf(g);
      if (ch.act !== g.lastChapter) {
        g.lastChapter = ch.act;
        this.addLog(`📣 ${ch.tag} — ${ch.title}! ${ch.story}`);
      }
    }
    this.beginTurn(false);
  }

  finishGame() {
    const g = this.g;
    if (!g) return;
    this.clearTimers();
    g.ph = 'end';
    g.step = 'done';
    g.pending = null;
    g.endsAt = Date.now() + 25_000;

    const ranked = [...g.players]
      .map((p) => ({
        id: p.id, name: p.name, job: p.job, cash: p.cash, rep: p.rep,
        props: this.ownedCount(p.id, g), worth: this.netWorth(p, g),
      }))
      .sort((a, b) => b.worth - a.worth);

    const w = ranked[0];
    let title = '👑 황금 사원증의 주인 · 차기 본부장';
    let epilogue = `${w.name} 사원이 총 기업 가치 ${w.worth.toLocaleString()}만원으로 최후의 주주총회를 제패했다! 사장은 직접 황금 사원증을 목에 걸어 주며 사옥의 미래를 맡겼다.`;
    if (w.rep >= 150) {
      title = '🌟 사옥의 전설 · 만장일치 영웅 본부장';
      epilogue = `돈보다 신뢰를 택한 ${w.name} 사원(평판 ${w.rep})! 전 부서 사원들의 기립 박수 속에 사옥 역사상 최고의 지도자로 추대되었다.`;
    } else if (w.props >= 5) {
      title = '🏢 사옥의 부동산 제왕 · 거점 지배자';
      epilogue = `사옥 핵심 거점 ${w.props}곳을 장악한 ${w.name} 사원! 이제 사옥 어디를 걸어도 그의 부서 깃발이 휘날린다.`;
    } else if (w.cash >= 2600) {
      title = '💎 은둔의 현금 거물 · 전략 투자가';
      epilogue = `막대한 현금 유동성(${w.cash.toLocaleString()}만원)으로 주주총회를 뒤흔든 ${w.name} 사원! 사옥의 새로운 실세로 등극했다.`;
    }

    g.ending = { title, epilogue, winner: w, ranked };
    this.addLog(`🏆 게임 종료! 우승: ${w.name} (${w.worth.toLocaleString()}만원) — ${title}`);
    this.broadcast({ ev: 'end', note: `🏆 우승: ${w.name} 사원! (${title})` }, true);

    g.timer = setTimeout(() => {
      if (this.g === g) this.endAll();
    }, 25_000);
  }

  bg(ws, a, msg) {
    const k = typeof msg?.k === 'string' ? msg.k : '';

    if (k === 'open') {
      if (this.g && this.g.ph !== 'end') {
        if (this.g.ph === 'open' && !this.g.players.some((p) => p.id === a.id) && this.g.players.length < MAX_PLAYERS) {
          this.g.players.push({ id: a.id, name: a.name, ai: false, job: 'planner', color: COLORS[this.g.players.length % COLORS.length], pos: 0, cash: START_CASH, rep: 20, jail: 0, shield: 0, cards: [] });
          this.broadcast({ ev: 'join', by: a.name }, true);
        } else {
          this.o.send(ws, { t: 'bg', ...this.snap(a.id) });
        }
        return;
      }
      const maxRounds = [6, 10, 16].includes(+msg.rounds) ? +msg.rounds : 10;
      this.g = {
        ph: 'open',
        host: a.id,
        maxRounds,
        round: 0,
        turn: 0,
        step: 'roll',
        jackpot: 250,
        owners: {},
        pending: null,
        lastDice: null,
        usedStories: new Set(),
        ending: null,
        log: [],
        endsAt: Date.now() + OPEN_MS,
        timer: null,
        aiTimer: null,
        players: [{ id: a.id, name: a.name, ai: false, job: 'planner', color: COLORS[0], pos: 0, cash: START_CASH, rep: 20, jail: 0, shield: 0, cards: [] }],
      };
      this.g.timer = setTimeout(() => {
        if (this.g?.ph === 'open') this.endAll('보드게임 대기 시간이 만료됐어요.');
      }, OPEN_MS);
      this.broadcast({ ev: 'open', by: a.name }, true);
      return;
    }

    const g = this.g;
    if (!g) {
      this.o.send(ws, { t: 'bg', ph: 'idle' });
      return;
    }

    if (k === 'join') {
      if (g.ph !== 'open') return this.o.send(ws, { t: 'bg', ...this.snap(a.id), note: '이미 보드게임이 진행 중이에요.' });
      if (!g.players.some((p) => p.id === a.id)) {
        if (g.players.length >= MAX_PLAYERS) return this.o.send(ws, { t: 'bg', ...this.snap(a.id), note: '최대 6명까지 참가할 수 있어요.' });
        g.players.push({ id: a.id, name: a.name, ai: false, job: 'planner', color: COLORS[g.players.length % COLORS.length], pos: 0, cash: START_CASH, rep: 20, jail: 0, shield: 0, cards: [] });
        this.broadcast({ ev: 'join', by: a.name }, true);
      } else {
        this.o.send(ws, { t: 'bg', ...this.snap(a.id) });
      }
      return;
    }

    if (k === 'job') {
      if (g.ph !== 'open' || !JOBS[msg.job]) return;
      const p = g.players.find((x) => x.id === a.id);
      if (!p) return;
      p.job = msg.job;
      this.broadcast({ ev: 'cfg' }, true);
      return;
    }

    if (k === 'rounds') {
      if (g.ph !== 'open' || g.host !== a.id) return;
      if ([6, 10, 16].includes(+msg.rounds)) g.maxRounds = +msg.rounds;
      this.broadcast({ ev: 'cfg' }, true);
      return;
    }

    if (k === 'addAi') {
      if (g.ph !== 'open' || g.host !== a.id || g.players.length >= MAX_PLAYERS) return;
      const used = new Set(g.players.map((x) => x.name));
      const pick = AI_ROSTER.find((x) => !used.has(`${x.name}(AI)`)) || { name: `인턴${g.players.length}`, job: 'creative' };
      g.players.push({
        id: `ai_${Date.now()}_${g.players.length}`,
        name: `${pick.name}(AI)`,
        ai: true,
        job: pick.job,
        color: COLORS[g.players.length % COLORS.length],
        pos: 0, cash: START_CASH, rep: 20, jail: 0, shield: 0, cards: [],
      });
      this.broadcast({ ev: 'cfg' }, true);
      return;
    }

    if (k === 'remAi') {
      if (g.ph !== 'open' || g.host !== a.id) return;
      const idx = [...g.players].reverse().findIndex((x) => x.ai);
      if (idx < 0) return;
      g.players.splice(g.players.length - 1 - idx, 1);
      this.broadcast({ ev: 'cfg' }, true);
      return;
    }

    if (k === 'start') {
      if (g.ph !== 'open' || g.host !== a.id) return;
      if (g.players.length < 2) {
        return this.o.send(ws, { t: 'bg', ...this.snap(a.id), note: '최소 2명이 필요해요! 혼자라면 [+ AI 사원 추가]를 눌러 바로 시작해 보세요.' });
      }
      this.startGame();
      return;
    }

    if (k === 'leave') {
      this.left(a);
      return;
    }

    // 아래는 진행 중 내 턴 전용 액션
    if (g.ph !== 'play') return;
    const cur = g.players[g.turn];
    if (!cur || cur.id !== a.id || cur.ai) return;

    if (k === 'roll') return this.rollDice(cur);
    if (k === 'bail') return this.payBail(cur);
    if (k === 'card') return this.useCard(cur, msg.id, msg.param);
    if (k === 'story') return this.resolveStoryChoice(cur, msg.choice);
    if (k === 'buy') return this.actBuy(cur, !!msg.yes);
    if (k === 'upgrade') return this.actUpgrade(cur, !!msg.yes);
    if (k === 'ma') return this.actTakeover(cur, !!msg.yes);
    if (k === 'skip') return this.nextTurn();
  }
}
