// 글룸헤이븐 스타일 육각 타일 던전 크롤러 데이터 (TRPG 전술 보드게임)
// - 육각 좌표계(Axial q, r) 수학 · 최단 경로(BFS) · 시야(LOS)
// - 4종 비대칭 영웅 클래스 × 각 8장 상단/하단 분할 전술 카드(총 32장)
// - 9종 몬스터(일반·정예·3대 보스) + 고유 몬스터 행동 카드 덱
// - 5개 연속 스토리 시나리오(다중 방 · 문 개방 · 함정 · 보물상자 · 제단) + 여관 로드 이벤트 8종 + 상점 장비 6종

export const HEX_DIRS = [
  [1, 0], [1, -1], [0, -1],
  [-1, 0], [-1, 1], [0, 1],
];

export const hexKey = (q, r) => `${q},${r}`;
export const parseHex = (k) => k.split(',').map(Number);

export function hexDist(q1, r1, q2, r2) {
  const dq = q1 - q2, dr = r1 - r2;
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}

export function hexNeighbors(q, r) {
  return HEX_DIRS.map(([dq, dr]) => [q + dq, r + dr]);
}

// 육각 타일 BFS 최단 경로 / 도달 가능 칸 계산
export function reachableHexes(startQ, startR, steps, canPass, canStop) {
  const visited = new Map([[hexKey(startQ, startR), 0]]);
  const q = [[startQ, startR, 0]];
  const out = [];
  while (q.length) {
    const [cq, cr, d] = q.shift();
    if (d > 0 && canStop(cq, cr)) out.push([cq, cr, d]);
    if (d >= steps) continue;
    for (const [nq, nr] of hexNeighbors(cq, cr)) {
      const k = hexKey(nq, nr);
      if (visited.has(k)) continue;
      if (!canPass(nq, nr)) continue;
      visited.set(k, d + 1);
      q.push([nq, nr, d + 1]);
    }
  }
  return out;
}

export function bfsNextStep(fromQ, fromR, goalQ, goalR, maxSteps, canPass, canStop) {
  if (fromQ === goalQ && fromR === goalR) return [fromQ, fromR];
  const startK = hexKey(fromQ, fromR);
  const parent = new Map([[startK, null]]);
  const dist = new Map([[startK, 0]]);
  const q = [[fromQ, fromR]];
  let best = [fromQ, fromR];
  let bestD = hexDist(fromQ, fromR, goalQ, goalR);
  let bestSteps = 0;

  while (q.length) {
    const [cq, cr] = q.shift();
    const ck = hexKey(cq, cr);
    const cd = dist.get(ck);
    if (cd > 0 && cd <= maxSteps && canStop(cq, cr)) {
      const hd = hexDist(cq, cr, goalQ, goalR);
      if (hd < bestD || (hd === bestD && cd < bestSteps)) {
        bestD = hd;
        best = [cq, cr];
        bestSteps = cd;
      }
    }
    if (cd >= maxSteps + 6) continue;
    for (const [nq, nr] of hexNeighbors(cq, cr)) {
      const nk = hexKey(nq, nr);
      if (parent.has(nk)) continue;
      if (nq === goalQ && nr === goalR) {
        parent.set(nk, ck);
        dist.set(nk, cd + 1);
        // 역추적해 maxSteps 이내 마지막 정지 가능 칸 반환
        const path = [];
        let cur = ck;
        while (cur && cur !== startK) { path.push(parseHex(cur)); cur = parent.get(cur); }
        path.reverse();
        let pick = [fromQ, fromR];
        for (let i = 0; i < Math.min(maxSteps, path.length); i++) {
          if (canStop(path[i][0], path[i][1])) pick = path[i];
        }
        return pick;
      }
      if (!canPass(nq, nr)) continue;
      parent.set(nk, ck);
      dist.set(nk, cd + 1);
      q.push([nq, nr]);
    }
  }
  return best;
}

/* ── 원소 & 상점 장비 ── */
export const ELEMENTS = {
  fire: { id: 'fire', ic: '🔥', name: '불' },
  ice:  { id: 'ice',  ic: '❄️', name: '얼음' },
  bolt: { id: 'bolt', ic: '⚡', name: '번개' },
  dark: { id: 'dark', ic: '🌑', name: '어둠' },
};

export const SHOP_ITEMS = [
  { id: 'boots',  ic: '🥾', name: '신속의 장화',   cost: 20, desc: '내 턴 이동력 +2 (시나리오당 1회)' },
  { id: 'potion', ic: '🧪', name: '치유 물약',     cost: 15, desc: '즉시 HP +4 회복 (시나리오당 1회)' },
  { id: 'sword',  ic: '⚔️', name: '강철 장검',     cost: 25, desc: '이번 공격 피해 +2 (시나리오당 1회)' },
  { id: 'shield', ic: '🛡️', name: '견고한 방패',   cost: 25, desc: '이번 라운드 방패 +2 (시나리오당 1회)' },
  { id: 'cloak',  ic: '🧥', name: '그림자 망토',   cost: 30, desc: '이번 라운드 은신 — 적 공격 대상 제외 (1회)' },
  { id: 'ring',   ic: '💍', name: '원소의 반지',   cost: 30, desc: '즉시 원하는 원소 4종 모두 충전! (1회)' },
];

/* ── 공격 보정 덱 (글룸헤이븐 표준 20장) ── */
export function makeModifierDeck() {
  const deck = [
    { v: 0, t: '+0' }, { v: 0, t: '+0' }, { v: 0, t: '+0' }, { v: 0, t: '+0' }, { v: 0, t: '+0' }, { v: 0, t: '+0' },
    { v: 1, t: '+1' }, { v: 1, t: '+1' }, { v: 1, t: '+1' }, { v: 1, t: '+1' }, { v: 1, t: '+1' },
    { v: -1, t: '-1' }, { v: -1, t: '-1' }, { v: -1, t: '-1' }, { v: -1, t: '-1' }, { v: -1, t: '-1' },
    { v: 2, t: '+2' }, { v: -2, t: '-2' },
    { mul: 2, t: '×2 치명타!', reshuffle: true },
    { mul: 0, t: '∅ 빗나감!', reshuffle: true },
  ];
  return shuffle(deck);
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ── 4종 영웅 클래스 + 각 8장 상단/하단 분할 전술 카드 ── */
export const CLASSES = {
  guardian: {
    id: 'guardian', ic: '🛡️', name: '철갑 수호자', color: '#f59e0b', maxHp: 13,
    desc: '높은 체력과 방패·기절·밀치기로 전선을 지키는 근접 탱커',
    cards: [
      { id: 'g1', name: '방패 돌진', init: 15,
        top: { type: 'attack', val: 3, range: 1, status: 'stun', label: '공격 3 · 💫 기절' },
        bot: { type: 'move', val: 3, shield: 1, label: '이동 3 · 🛡️ 방패 1' } },
      { id: 'g2', name: '대지 분쇄', init: 32,
        top: { type: 'attack', val: 4, range: 1, aoe: 'adj', burn: true, label: '인접 모든 적 공격 4 🔥소각' },
        bot: { type: 'move', val: 4, label: '이동 4' } },
      { id: 'g3', name: '철벽 수호', init: 18,
        top: { type: 'self', shield: 2, heal: 2, label: '🛡️ 방패 2 · 💚 치유 2' },
        bot: { type: 'move', val: 2, shield: 1, label: '이동 2 · 🛡️ 방패 1' } },
      { id: 'g4', name: '강철 일격', init: 44,
        top: { type: 'attack', val: 4, range: 1, elem: 'fire', label: '공격 4 · 🔥불 주입' },
        bot: { type: 'move', val: 3, label: '이동 3' } },
      { id: 'g5', name: '도약 강타', init: 27,
        top: { type: 'attack', val: 3, range: 1, push: 1, label: '공격 3 · 밀치기 1' },
        bot: { type: 'move', val: 3, jump: true, label: '이동 3 (🪽도약)' } },
      { id: 'g6', name: '투창 던지기', init: 51,
        top: { type: 'attack', val: 3, range: 3, label: '공격 3 · 사거리 3' },
        bot: { type: 'move', val: 3, heal: 1, label: '이동 3 · 💚 자가치유 1' } },
      { id: 'g7', name: '전장의 함성', init: 22,
        top: { type: 'buff', strengthen: true, heal: 2, label: '아군 전원 ✨강화 · 자가치유 2' },
        bot: { type: 'move', val: 4, label: '이동 4' } },
      { id: 'g8', name: '심판의 철퇴', init: 64,
        top: { type: 'attack', val: 5, range: 1, consume: 'fire', bonus: 2, burn: true, label: '공격 5 (🔥소비 시 +2) 🔥소각' },
        bot: { type: 'loot', range: 1, move: 2, label: '이동 2 · 주변 보물 루팅' } },
    ],
  },
  rogue: {
    id: 'rogue', ic: '🗡️', name: '그림자 암살자', color: '#38bdf8', maxHp: 9,
    desc: '최속 이니셔티브·고립 적 암살·맹독·도약 기동력의 암살자',
    cards: [
      { id: 'r1', name: '급소 찌르기', init: 8,
        top: { type: 'attack', val: 3, range: 1, flank: 2, label: '공격 3 (아군 인접 적 +2)' },
        bot: { type: 'move', val: 4, label: '이동 4' } },
      { id: 'r2', name: '독니 투척', init: 14,
        top: { type: 'attack', val: 2, range: 3, status: 'poison', elem: 'dark', label: '공격 2 · 사거리 3 · 🩸독 · 🌑어둠' },
        bot: { type: 'move', val: 3, jump: true, label: '이동 3 (🪽도약)' } },
      { id: 'r3', name: '연막 도약', init: 11,
        top: { type: 'self', invisible: true, strengthen: true, label: '🧥 은신 · ✨ 강화' },
        bot: { type: 'move', val: 5, jump: true, label: '이동 5 (🪽도약)' } },
      { id: 'r4', name: '그림자 처형', init: 24,
        top: { type: 'attack', val: 5, range: 1, consume: 'dark', bonus: 3, burn: true, label: '공격 5 (🌑소비 시 +3) 🔥소각' },
        bot: { type: 'move', val: 3, label: '이동 3' } },
      { id: 'r5', name: '쌍단검 난무', init: 19,
        top: { type: 'attack', val: 3, range: 1, targets: 2, label: '공격 3 · 대상 2명' },
        bot: { type: 'move', val: 3, label: '이동 3' } },
      { id: 'r6', name: '암습의 표식', init: 30,
        top: { type: 'attack', val: 3, range: 2, status: 'immobilize', label: '공격 3 · 사거리 2 · 🕸️속박' },
        bot: { type: 'loot', range: 1, move: 3, label: '이동 3 · 주변 루팅' } },
      { id: 'r7', name: '빠른 약탈', init: 36,
        top: { type: 'attack', val: 4, range: 1, flank: 2, label: '공격 4 (고립/협공 +2)' },
        bot: { type: 'move', val: 4, label: '이동 4' } },
      { id: 'r8', name: '칼날 폭풍', init: 42,
        top: { type: 'attack', val: 4, range: 2, aoe: 'adj', burn: true, label: '주변 모든 적 공격 4 · 🩸독 🔥소각', status: 'poison' },
        bot: { type: 'self', heal: 3, move: 2, label: '이동 2 · 💚 자가치유 3' } },
    ],
  },
  mage: {
    id: 'mage', ic: '🔥', name: '비전 원소술사', color: '#a855f7', maxHp: 8,
    desc: '불·얼음·번개 원소 공명과 광역 마법·소각 카드 회수의 마법사',
    cards: [
      { id: 'm1', name: '화염구', init: 28,
        top: { type: 'attack', val: 3, range: 3, aoe: 'blast', elem: 'fire', burn: true, label: '사거리 3 폭발 공격 3 · 🔥불 🔥소각' },
        bot: { type: 'move', val: 3, label: '이동 3' } },
      { id: 'm2', name: '서리 창', init: 20,
        top: { type: 'attack', val: 3, range: 3, status: 'immobilize', elem: 'ice', label: '공격 3 · 사거리 3 · 🕸️속박 · ❄️얼음' },
        bot: { type: 'move', val: 3, label: '이동 3' } },
      { id: 'm3', name: '연쇄 번개', init: 35,
        top: { type: 'attack', val: 3, range: 3, targets: 2, elem: 'bolt', label: '공격 3 · 사거리 3 · 대상 2 · ⚡번개' },
        bot: { type: 'move', val: 2, shield: 1, label: '이동 2 · 🛡️ 방패 1' } },
      { id: 'm4', name: '원소 폭발', init: 46,
        top: { type: 'attack', val: 4, range: 3, consume: 'fire', bonus: 2, label: '공격 4 · 사거리 3 (🔥소비 시 +2)' },
        bot: { type: 'move', val: 4, jump: true, label: '이동 4 (🪽순간이동)' } },
      { id: 'm5', name: '마력 회복 (에테르)', init: 80,
        top: { type: 'recover', burn: true, label: '✨ 소각된 내 카드 전부 손패 회수! 🔥소각' },
        bot: { type: 'self', heal: 3, label: '💚 치유 3' } },
      { id: 'm6', name: '혹한의 파동', init: 25,
        top: { type: 'attack', val: 3, range: 3, consume: 'ice', bonus: 2, status: 'stun', label: '공격 3 · 사거리 3 (❄️소비 시 +2·💫기절)' },
        bot: { type: 'move', val: 3, label: '이동 3' } },
      { id: 'm7', name: '번개 폭풍', init: 52,
        top: { type: 'attack', val: 4, range: 3, consume: 'bolt', bonus: 2, targets: 2, burn: true, label: '공격 4 · 대상 2 (⚡소비 시 +2) 🔥소각' },
        bot: { type: 'move', val: 3, label: '이동 3' } },
      { id: 'm8', name: '비전 화살', init: 38,
        top: { type: 'attack', val: 3, range: 4, label: '공격 3 · 사거리 4' },
        bot: { type: 'loot', range: 1, move: 2, label: '이동 2 · 주변 루팅' } },
    ],
  },
  cleric: {
    id: 'cleric', ic: '✨', name: '성역 치유사', color: '#34d399', maxHp: 10,
    desc: '아군 광역 치유·축복·원거리 성광·함정 지원의 만능 서포터',
    cards: [
      { id: 'c1', name: '성스러운 빛', init: 16,
        top: { type: 'healAlly', val: 4, range: 3, label: '아군 1명 💚치유 4 (사거리 3)' },
        bot: { type: 'move', val: 3, label: '이동 3' } },
      { id: 'c2', name: '심판의 광선', init: 33,
        top: { type: 'attack', val: 3, range: 3, elem: 'bolt', label: '공격 3 · 사거리 3 · ⚡번개' },
        bot: { type: 'move', val: 3, heal: 1, label: '이동 3 · 💚 자가치유 1' } },
      { id: 'c3', name: '축복의 성가', init: 21,
        top: { type: 'buff', heal: 3, strengthen: true, label: '모든 아군 💚치유 3 · ✨강화' },
        bot: { type: 'move', val: 2, shield: 1, label: '이동 2 · 🛡️ 방패 1' } },
      { id: 'c4', name: '정화의 불꽃', init: 40,
        top: { type: 'attack', val: 4, range: 3, status: 'poison', elem: 'fire', label: '공격 4 · 사거리 3 · 🩸약화 · 🔥불' },
        bot: { type: 'move', val: 4, label: '이동 4' } },
      { id: 'c5', name: '기적의 손길', init: 12,
        top: { type: 'healAlly', val: 6, range: 3, burn: true, label: '아군 1명 💚치유 6 · 상태이상 해제 🔥소각' },
        bot: { type: 'move', val: 3, jump: true, label: '이동 3 (🪽도약)' } },
      { id: 'c6', name: '성역의 방벽', init: 26,
        top: { type: 'attack', val: 3, range: 2, status: 'stun', label: '공격 3 · 사거리 2 · 💫기절' },
        bot: { type: 'self', shield: 2, move: 2, label: '이동 2 · 🛡️ 방패 2' } },
      { id: 'c7', name: '천상의 징벌', init: 55,
        top: { type: 'attack', val: 5, range: 3, aoe: 'blast', burn: true, label: '사거리 3 성광 폭발 공격 5 🔥소각' },
        bot: { type: 'move', val: 3, label: '이동 3' } },
      { id: 'c8', name: '보급의 축복', init: 48,
        top: { type: 'attack', val: 3, range: 3, label: '공격 3 · 사거리 3' },
        bot: { type: 'loot', range: 1, move: 2, label: '이동 2 · 주변 루팅' } },
    ],
  },
};

/* ── 9종 몬스터 + 고유 행동 카드 덱 ── */
export const MONSTERS = {
  bandit: {
    id: 'bandit', ic: '🪓', name: '산적 경비병', hp: 6, move: 2, atk: 2, range: 1, shield: 0, gold: 8, xp: 6,
    deck: [
      { init: 30, move: 2, atk: 2, label: '이동 2 · 공격 2' },
      { init: 15, move: 1, atk: 2, shield: 1, label: '🛡️방패 1 · 이동 1 · 공격 2' },
      { init: 50, move: 3, atk: 3, label: '돌진! 이동 3 · 공격 3' },
      { init: 70, move: 0, atk: 3, shield: 2, label: '🛡️방패 2 · 강타 3' },
    ],
  },
  archer: {
    id: 'archer', ic: '🏹', name: '산적 궁수', hp: 5, move: 2, atk: 2, range: 3, shield: 0, gold: 9, xp: 7,
    deck: [
      { init: 29, move: 2, atk: 2, range: 3, label: '이동 2 · 원거리 공격 2 (사거리 3)' },
      { init: 44, move: 1, atk: 3, range: 4, label: '조준 사격! 공격 3 (사거리 4)' },
      { init: 16, move: 2, atk: 2, range: 3, status: 'poison', label: '독화살! 공격 2 · 🩸독' },
      { init: 56, move: 0, atk: 3, range: 3, label: '연속 사격! 공격 3' },
    ],
  },
  skeleton: {
    id: 'skeleton', ic: '💀', name: '해골 전사', hp: 7, move: 2, atk: 3, range: 1, shield: 1, gold: 10, xp: 8,
    deck: [
      { init: 45, move: 2, atk: 3, label: '이동 2 · 공격 3' },
      { init: 20, move: 1, atk: 2, shield: 2, label: '🛡️방패 2 · 공격 2' },
      { init: 64, move: 3, atk: 4, label: '뼈칼 강타! 이동 3 · 공격 4' },
      { init: 35, move: 2, atk: 2, heal: 2, label: '💚자가치유 2 · 이동 2 · 공격 2' },
    ],
  },
  spider: {
    id: 'spider', ic: '🕷️', name: '지하 독거미', hp: 6, move: 3, atk: 2, range: 1, shield: 0, gold: 9, xp: 7,
    deck: [
      { init: 13, move: 3, atk: 2, status: 'poison', label: '기습! 이동 3 · 공격 2 · 🩸독' },
      { init: 26, move: 2, atk: 2, status: 'immobilize', label: '거미줄! 이동 2 · 공격 2 · 🕸️속박' },
      { init: 40, move: 3, atk: 3, label: '이동 3 · 공격 3' },
    ],
  },
  golem: {
    id: 'golem', ic: '🗿', name: '고대 돌 골렘', hp: 11, move: 1, atk: 4, range: 1, shield: 1, gold: 14, xp: 11,
    deck: [
      { init: 65, move: 1, atk: 4, label: '육중한 강타! 이동 1 · 공격 4' },
      { init: 82, move: 2, atk: 5, label: '지진 강타! 이동 2 · 공격 5' },
      { init: 38, move: 0, atk: 3, shield: 2, heal: 2, label: '🛡️방패 2 · 💚재생 2 · 공격 3' },
    ],
  },
  flame: {
    id: 'flame', ic: '🔥', name: '화염 정령', hp: 7, move: 2, atk: 3, range: 2, shield: 1, gold: 12, xp: 10,
    deck: [
      { init: 24, move: 2, atk: 3, range: 2, elem: 'fire', label: '불꽃탄! 공격 3 (사거리 2) · 🔥불' },
      { init: 49, move: 1, atk: 4, range: 2, label: '화염 분출! 공격 4 (사거리 2)' },
      { init: 18, move: 3, atk: 2, shield: 2, label: '🛡️화염막 2 · 이동 3 · 공격 2' },
    ],
  },
  necro: {
    id: 'necro', ic: '🧙', name: '보스 · 강령술사 발록', boss: true, hp: 18, move: 2, atk: 4, range: 3, shield: 1, gold: 30, xp: 24,
    deck: [
      { init: 36, move: 1, atk: 3, range: 3, summon: 'skeleton', label: '💀 해골 소환! · 어둠 화살 3' },
      { init: 22, move: 2, atk: 4, range: 3, status: 'poison', label: '저주의 창! 공격 4 · 🩸독' },
      { init: 58, move: 0, atk: 3, range: 4, heal: 3, label: '💚생명 흡수 3 · 원거리 공격 3' },
      { init: 42, move: 2, atk: 4, range: 2, elem: 'dark', label: '어둠 파동! 공격 4 · 🌑어둠' },
    ],
  },
  alchemist: {
    id: 'alchemist', ic: '⚗️', name: '보스 · 타락한 대연금술사', boss: true, hp: 20, move: 2, atk: 4, range: 3, shield: 1, gold: 35, xp: 28,
    deck: [
      { init: 28, move: 2, atk: 4, range: 3, elem: 'fire', label: '화염 플라스크! 공격 4 · 🔥불' },
      { init: 44, move: 1, atk: 3, range: 3, summon: 'flame', label: '🔥 화염 정령 소환! · 공격 3' },
      { init: 19, move: 2, atk: 3, range: 3, status: 'poison', shield: 2, label: '🛡️연금 장벽 2 · 독가스 공격 3' },
      { init: 60, move: 1, atk: 5, range: 3, label: '불안정 폭발! 공격 5' },
    ],
  },
  overlord: {
    id: 'overlord', ic: '👑', name: '최종 보스 · 망각의 군주', boss: true, hp: 26, move: 2, atk: 5, range: 3, shield: 1, gold: 50, xp: 40,
    deck: [
      { init: 25, move: 2, atk: 5, range: 2, elem: 'dark', label: '망각의 일격! 공격 5 · 🌑어둠' },
      { init: 40, move: 1, atk: 4, range: 3, summon: 'skeleton', label: '💀 근위 해골 소환! · 공격 4' },
      { init: 16, move: 2, atk: 4, range: 3, status: 'immobilize', shield: 2, label: '🛡️왕의 권능(방패 2) · 🕸️속박 공격 4' },
      { init: 55, move: 1, atk: 5, range: 3, heal: 3, label: '💚어둠 회복 3 · 왕좌의 심판 5' },
    ],
  },
};

/* ── 방 육각 타일 생성 도우미 ── */
function rectRoom(q0, r0, w, h, roomId) {
  const out = [];
  for (let r = r0; r < r0 + h; r++) {
    for (let q = q0; q < q0 + w; q++) {
      out.push({ q, r, room: roomId, t: 'floor' });
    }
  }
  return out;
}

function buildMap(rooms, specials = []) {
  const map = new Map();
  for (const list of rooms) {
    for (const c of list) map.set(hexKey(c.q, c.r), c);
  }
  for (const s of specials) {
    const k = hexKey(s.q, s.r);
    const prev = map.get(k) || { q: s.q, r: s.r, room: s.room ?? 0, t: 'floor' };
    map.set(k, { ...prev, ...s });
  }
  return [...map.values()];
}

/* ── 5개 연속 스토리 캠페인 시나리오 (다중 방 + 문 개방 + 함정 + 보물 + 보스!) ── */
export const SCENARIOS = [
  {
    id: 1,
    tag: '제1장 · 검은 지하 묘지',
    title: '봉인된 입구의 산적단',
    goal: '모든 적을 처치하고 숨겨진 문서를 확보하라!',
    intro: '사옥 외곽에서 의문의 의뢰를 받은 원정대. 사라진 고문서를 훔쳐 달아난 산적단이 버려진 검은 지하 묘지에 숨어들었다. 첫 번째 방의 보초를 뚫고 안쪽 석실의 문을 열어라!',
    outro: '산적단을 제압하고 제단 위에서 검은 인장이 찍힌 봉인 지도를 발견했다. 안쪽 납골당에서 차가운 강령술의 기운이 새어 나온다…',
    rewardGold: 25, rewardXp: 20,
    starts: [[0, 2], [0, 3], [1, 3], [0, 1]],
    cells: buildMap(
      [rectRoom(0, 0, 5, 4, 0), rectRoom(6, 0, 4, 4, 1)],
      [
        { q: 5, r: 1, room: 0, t: 'door', opens: 1, story: '🚪 육중한 석문이 열리자 납골당 안쪽에서 해골 전사와 궁수가 깨어났다!' },
        { q: 2, r: 1, room: 0, t: 'obs' },
        { q: 3, r: 2, room: 0, t: 'trap', dmg: 2 },
        { q: 4, r: 0, room: 0, t: 'chest', gold: 15 },
        { q: 7, r: 2, room: 1, t: 'obs' },
        { q: 8, r: 1, room: 1, t: 'shrine', heal: 3 },
        { q: 9, r: 0, room: 1, t: 'chest', gold: 20 },
      ],
    ),
    spawns: [
      { room: 0, kind: 'bandit', q: 3, r: 0 },
      { room: 0, kind: 'bandit', q: 4, r: 2 },
      { room: 0, kind: 'archer', q: 4, r: 3 },
      { room: 1, kind: 'skeleton', q: 7, r: 1 },
      { room: 1, kind: 'archer', q: 8, r: 3 },
      { room: 1, kind: 'bandit', q: 9, r: 2, elite: true },
    ],
  },
  {
    id: 2,
    tag: '제2장 · 속삭이는 납골당',
    title: '강령술사 발록의 의식',
    goal: '보스 [강령술사 발록]을 처치하고 의식을 중단시켜라!',
    goalKind: 'boss',
    intro: '납골당 깊숙한 곳, 강령술사 발록이 훔친 봉인 문서로 고대 언데드를 깨우고 있다. 앞쪽 회랑을 뚫고 의식의 방으로 진입해 발록을 쓰러뜨려라!',
    outro: '발록이 무너지며 남긴 검은 수정이 붉게 빛나며 지하 수로 방향을 가리킨다. 배후에는 더 거대한 음모가 도사리고 있다…',
    rewardGold: 35, rewardXp: 28,
    starts: [[0, 1], [0, 2], [1, 2], [1, 1]],
    cells: buildMap(
      [rectRoom(0, 0, 4, 4, 0), rectRoom(5, 0, 5, 4, 1)],
      [
        { q: 4, r: 1, room: 0, t: 'door', opens: 1, story: '🚪 의식의 문이 열렸다! 제단 한가운데서 보스 [강령술사 발록]이 지팡이를 치켜든다!' },
        { q: 2, r: 1, room: 0, t: 'trap', dmg: 2 },
        { q: 2, r: 3, room: 0, t: 'shrine', heal: 3 },
        { q: 6, r: 0, room: 1, t: 'obs' },
        { q: 6, r: 3, room: 1, t: 'obs' },
        { q: 7, r: 2, room: 1, t: 'trap', dmg: 3 },
        { q: 9, r: 3, room: 1, t: 'chest', gold: 25 },
      ],
    ),
    spawns: [
      { room: 0, kind: 'skeleton', q: 3, r: 0 },
      { room: 0, kind: 'spider', q: 3, r: 2 },
      { room: 1, kind: 'skeleton', q: 6, r: 1 },
      { room: 1, kind: 'archer', q: 8, r: 0 },
      { room: 1, kind: 'necro', q: 8, r: 2, elite: true },
    ],
  },
  {
    id: 3,
    tag: '제3장 · 침수된 고대 수로',
    title: '독거미와 돌 골렘의 방벽',
    goal: '수로의 모든 수호자를 쓰러뜨리고 붉은 탑으로 가는 길을 열어라!',
    intro: '수백 년간 물에 잠겨 있던 고대 수로. 독거미 떼와 깨어난 고대 돌 골렘이 침입자를 가로막고 있다. 함정과 기둥을 활용해 돌파하라!',
    outro: '마지막 골렘이 쓰러지자 수문이 열리며 붉은 탑의 지하 통로가 모습을 드러냈다!',
    rewardGold: 40, rewardXp: 32,
    starts: [[0, 1], [0, 2], [0, 3], [1, 2]],
    cells: buildMap(
      [rectRoom(0, 0, 4, 4, 0), rectRoom(5, 0, 4, 4, 1), rectRoom(5, 5, 4, 3, 2)],
      [
        { q: 4, r: 2, room: 0, t: 'door', opens: 1, story: '🚪 수로 갑문이 열리며 육중한 돌 골렘이 깨어났다!' },
        { q: 6, r: 4, room: 1, t: 'door', opens: 2, story: '🚪 안쪽 저수조에서 정예 골렘과 화염 정령이 앞을 막는다!' },
        { q: 2, r: 0, room: 0, t: 'obs' },
        { q: 2, r: 2, room: 0, t: 'trap', dmg: 2 },
        { q: 6, r: 1, room: 1, t: 'obs' },
        { q: 8, r: 0, room: 1, t: 'shrine', heal: 4 },
        { q: 8, r: 3, room: 1, t: 'chest', gold: 20 },
        { q: 7, r: 6, room: 2, t: 'trap', dmg: 3 },
        { q: 8, r: 7, room: 2, t: 'chest', gold: 30 },
      ],
    ),
    spawns: [
      { room: 0, kind: 'spider', q: 3, r: 1 },
      { room: 0, kind: 'spider', q: 3, r: 3 },
      { room: 1, kind: 'golem', q: 7, r: 2 },
      { room: 1, kind: 'archer', q: 8, r: 1 },
      { room: 2, kind: 'golem', q: 6, r: 6, elite: true },
      { room: 2, kind: 'flame', q: 8, r: 5 },
    ],
  },
  {
    id: 4,
    tag: '제4장 · 붉은 탑의 연금술실',
    title: '타락한 대연금술사',
    goal: '보스 [타락한 대연금술사]를 처치하고 왕좌의 열쇠를 빼앗아라!',
    goalKind: 'boss',
    intro: '불꽃과 유황 냄새가 진동하는 붉은 탑의 최상층. 타락한 대연금술사가 검은 수정을 녹여 불멸의 군단을 만들고 있다.',
    outro: '대연금술사의 지팡이가 부러지며 황금 열쇠가 굴러 떨어졌다. 이제 남은 곳은 단 하나 — 망각의 왕좌뿐이다!',
    rewardGold: 45, rewardXp: 36,
    starts: [[0, 1], [0, 2], [1, 1], [1, 2]],
    cells: buildMap(
      [rectRoom(0, 0, 4, 4, 0), rectRoom(5, 0, 5, 4, 1)],
      [
        { q: 4, r: 2, room: 0, t: 'door', opens: 1, story: '🚪 뜨거운 열기와 함께 연금술실 문이 열렸다! [타락한 대연금술사]가 플라스크를 꺼내 든다!' },
        { q: 2, r: 0, room: 0, t: 'trap', dmg: 3 },
        { q: 3, r: 3, room: 0, t: 'shrine', heal: 4 },
        { q: 6, r: 1, room: 1, t: 'obs' },
        { q: 7, r: 2, room: 1, t: 'trap', dmg: 3 },
        { q: 9, r: 0, room: 1, t: 'chest', gold: 30 },
      ],
    ),
    spawns: [
      { room: 0, kind: 'flame', q: 3, r: 1 },
      { room: 0, kind: 'golem', q: 3, r: 2 },
      { room: 1, kind: 'flame', q: 6, r: 3 },
      { room: 1, kind: 'skeleton', q: 7, r: 0 },
      { room: 1, kind: 'alchemist', q: 8, r: 2, elite: true },
    ],
  },
  {
    id: 5,
    tag: '최종장 · 망각의 왕좌',
    title: '고대 군주와의 결전',
    goal: '최종 보스 [망각의 군주]를 쓰러뜨리고 캠페인을 완결하라!',
    goalKind: 'boss',
    intro: '황금 열쇠로 대문을 열자 어둠이 깔린 거대한 왕좌의 방이 펼쳐졌다. 천 년의 잠에서 깨어난 [망각의 군주]가 원정대를 내려다본다. 모든 카드와 원소를 쏟아부어 최후의 승리를 쟁취하라!',
    outro: '망각의 군주가 빛 속으로 흩어지며 저주가 완전히 풀렸다! 원정대의 이름은 전설의 연대기에 영원히 기록될 것이다.',
    rewardGold: 80, rewardXp: 60,
    starts: [[0, 1], [0, 2], [0, 3], [1, 2]],
    cells: buildMap(
      [rectRoom(0, 0, 4, 4, 0), rectRoom(5, 0, 5, 5, 1)],
      [
        { q: 4, r: 2, room: 0, t: 'door', opens: 1, story: '👑 왕좌의 대문이 열렸다!! [망각의 군주]가 어둠의 왕좌에서 일어선다!' },
        { q: 2, r: 1, room: 0, t: 'shrine', heal: 4 },
        { q: 6, r: 1, room: 1, t: 'obs' },
        { q: 6, r: 3, room: 1, t: 'obs' },
        { q: 7, r: 2, room: 1, t: 'trap', dmg: 3 },
        { q: 9, r: 4, room: 1, t: 'chest', gold: 40 },
      ],
    ),
    spawns: [
      { room: 0, kind: 'skeleton', q: 3, r: 1 },
      { room: 0, kind: 'flame', q: 3, r: 3 },
      { room: 1, kind: 'golem', q: 6, r: 2 },
      { room: 1, kind: 'archer', q: 8, r: 0 },
      { room: 1, kind: 'overlord', q: 8, r: 2, elite: true },
    ],
  },
];

/* ── 시나리오 사이 여관·로드 스토리 이벤트 (8종) ── */
export const ROAD_EVENTS = [
  {
    id: 're1', title: '안개 낀 길가의 떠돌이 상인',
    text: '다음 던전으로 향하는 길목, 낡은 마차의 상인이 의문의 보따리를 내민다. "골드 15만 주면 아주 귀한 비약을 드리지."',
    choices: [
      { id: 'a', label: '파티 전원 15G 지불하고 비약 마시기 (다음 전투 시작 시 ✨강화 + HP +2)',
        fx: { gold: -15, startBuff: 'strengthen', bonusHp: 2, msg: '따뜻한 기운이 온몸에 퍼졌다! 다음 전투에서 강화 상태로 시작한다.' } },
      { id: 'b', label: '정중히 거절하고 길가의 약초를 채집한다 (+10G)',
        fx: { gold: 10, msg: '약초를 팔아 소소한 여비를 마련했다 (전원 +10G).' } },
    ],
  },
  {
    id: 're2', title: '무너진 성소의 촛불',
    text: '길가 폐허가 된 작은 성소에서 꺼져 가는 푸른 촛불을 발견했다.',
    choices: [
      { id: 'a', label: '촛불을 다시 밝히고 축복을 빈다 (전원 +15 XP · 다음 전투 🛡️방패 1)',
        fx: { xp: 15, startBuff: 'shield', msg: '성소의 온기가 갑옷에 깃들었다! (+15 XP, 다음 전투 1라운드 방패 1).' } },
      { id: 'b', label: '제단 아래 숨겨진 공물함을 확인한다 (+20G)',
        fx: { gold: 20, msg: '오래된 금화 주머니를 챙겼다 (전원 +20G).' } },
    ],
  },
  {
    id: 're3', title: '여관의 노련한 용병단장',
    text: '야영지 여관에서 은퇴한 용병단장이 원정대의 지도를 보며 전술 조언을 건네려 한다.',
    choices: [
      { id: 'a', label: '술을 대접하고 던전 함정 정보를 듣는다 (-10G · 전원 +25 XP)',
        fx: { gold: -10, xp: 25, msg: '귀중한 실전 노하우를 전수받았다! (전원 +25 XP).' } },
      { id: 'b', label: '팔씨름 내기로 여비 벌기 (+15G)',
        fx: { gold: 15, msg: '여관 손님들의 환호 속에 내기에서 이겼다! (전원 +15G).' } },
    ],
  },
  {
    id: 're4', title: '밤하늘의 원소 유성우',
    text: '야영지 위로 네 가지 빛깔의 유성이 쏟아지며 대기에 마력이 가득 찼다.',
    choices: [
      { id: 'a', label: '명상으로 마력을 흡수한다 (다음 전투 모든 원소 충전!)',
        fx: { startElems: true, xp: 12, msg: '불·얼음·번개·어둠 원소가 가득 찬 상태로 다음 던전에 진입한다!' } },
      { id: 'b', label: '떨어진 운석 조각을 수집해 대장간에 판다 (+25G)',
        fx: { gold: 25, msg: '대장장이가 운석 조각을 비싼 값에 사들였다 (전원 +25G).' } },
    ],
  },
];
