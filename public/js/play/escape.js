// 공포 스토리 + 방탈출: 《04:04 야근 기록 — 사옥 봉쇄》
// 정식사원(1F→2F→3F→RF→1F)과 예비사원(1F 전용 루트) 모두 완주 가능. 온라인/혼자 보기 모두 지원.
import { Billboard } from '../actor.js';
import { canEnter } from '../shared.js';

const FLOOR_NAME = { '1F': '1층', '2F': '2층', '3F': '3층', RF: '옥상' };
const FUSE_NAME = { r: '적색(R)', b: '청색(B)', y: '황색(Y)' };
const FUSE_SHORT = { r: '적', b: '청', y: '황' };
const VOLT_SETS = [
  { target: 404, vals: [220, 110, 74, 40], hint: '40V 보조선은 합선 위험이 있어 반드시 꺼 두어야 한다.' },
  { target: 404, vals: [180, 124, 100, 60], hint: '60V 냉각선은 끊어져 있으니 나머지 주전원만 올려야 한다.' },
  { target: 404, vals: [240, 96, 68, 44], hint: '44V 예비선은 접지 불량이라 반드시 내려 두어야 한다.' },
];

/* ── 절차적 3D 단서/장치/잔류자 캔버스 그림 ── */
const artCache = new Map();
function makeArt(kind) {
  if (artCache.has(kind)) return artCache.get(kind);
  const c = document.createElement('canvas');
  c.width = kind === 'stalker' ? 256 : 160;
  c.height = kind === 'stalker' ? 384 : 160;
  const g = c.getContext('2d');
  if (kind === 'note') {
    g.shadowColor = 'rgba(220,50,58,.75)'; g.shadowBlur = 18;
    g.fillStyle = '#efe2c6'; g.translate(80, 82); g.rotate(-0.08);
    g.fillRect(-42, -52, 84, 104);
    g.shadowBlur = 0; g.strokeStyle = '#6f2326'; g.lineWidth = 3; g.strokeRect(-42, -52, 84, 104);
    g.fillStyle = '#b8242b'; g.fillRect(-14, -60, 28, 14);
    g.strokeStyle = '#332824'; g.lineWidth = 4;
    for (let y = -28; y <= 24; y += 15) { g.beginPath(); g.moveTo(-28, y); g.lineTo(26 - (y % 10), y); g.stroke(); }
    g.fillStyle = 'rgba(176,22,30,.55)'; g.beginPath(); g.arc(22, 26, 13, 0, Math.PI * 2); g.fill();
  } else if (kind === 'lock') {
    g.shadowColor = 'rgba(235,64,72,.8)'; g.shadowBlur = 20;
    g.fillStyle = '#1b1d24'; g.fillRect(26, 22, 108, 116);
    g.shadowBlur = 0; g.strokeStyle = '#c83a42'; g.lineWidth = 4; g.strokeRect(26, 22, 108, 116);
    g.fillStyle = '#090a0d'; g.fillRect(38, 34, 84, 24);
    g.fillStyle = '#f25c64'; g.font = '900 16px monospace'; g.textAlign = 'center'; g.fillText('LOCK', 80, 52);
    g.fillStyle = '#363945';
    for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) g.fillRect(42 + q * 28, 70 + r * 20, 20, 13);
  } else if (kind === 'power') {
    g.shadowColor = 'rgba(240,180,55,.8)'; g.shadowBlur = 20;
    g.fillStyle = '#202229'; g.fillRect(26, 18, 108, 124);
    g.shadowBlur = 0; g.strokeStyle = '#e2ad3b'; g.lineWidth = 4; g.strokeRect(26, 18, 108, 124);
    g.fillStyle = '#e8b33c';
    g.beginPath(); g.moveTo(86, 36); g.lineTo(58, 84); g.lineTo(78, 84); g.lineTo(70, 124); g.lineTo(104, 74); g.lineTo(84, 74); g.closePath(); g.fill();
  } else if (kind === 'gate') {
    g.shadowColor = 'rgba(235,70,76,.85)'; g.shadowBlur = 22;
    g.fillStyle = '#14151b'; g.fillRect(24, 28, 112, 104);
    g.shadowBlur = 0; g.strokeStyle = '#f0ca72'; g.lineWidth = 4; g.strokeRect(24, 28, 112, 104);
    g.fillStyle = '#f0ca72'; g.font = '900 18px sans-serif'; g.textAlign = 'center'; g.fillText('EXIT', 80, 66);
    g.fillStyle = '#eb5961'; g.font = '700 14px monospace'; g.fillText('00-0404', 80, 98);
  } else if (kind === 'stalker') {
    // 어둠 속에서 일렁이는 '04:04 잔류자' 그림자 실루엣
    const gr = g.createRadialGradient(128, 185, 22, 128, 195, 118);
    gr.addColorStop(0, 'rgba(6,5,10,0.96)'); gr.addColorStop(0.65, 'rgba(12,6,10,0.72)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 384);
    g.fillStyle = '#07070b';
    // 머리 + 구부정한 어깨 + 긴 코트 실루엣
    g.beginPath(); g.ellipse(128, 76, 34, 42, 0.04, 0, Math.PI * 2); g.fill();
    g.beginPath();
    g.moveTo(74, 134); g.quadraticCurveTo(128, 106, 182, 134);
    g.lineTo(194, 348); g.lineTo(160, 372); g.lineTo(140, 350); g.lineTo(116, 372); g.lineTo(62, 348);
    g.closePath(); g.fill();
    // 미세하게 찢어진 노이즈 선
    g.fillStyle = 'rgba(210,32,44,0.22)';
    for (let y = 52; y < 340; y += 22) g.fillRect(72 + ((y * 7) % 24), y, 88 - ((y * 5) % 34), 3);
    // 창백하게 빛나는 두 눈
    g.shadowColor = '#ff3842'; g.shadowBlur = 16;
    g.fillStyle = '#ffd7d9';
    g.beginPath(); g.ellipse(114, 72, 6, 3.2, -0.1, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(142, 72, 6, 3.2, 0.1, 0, Math.PI * 2); g.fill();
    // 낡은 사원증 줄과 붉은 태그
    g.shadowBlur = 0; g.strokeStyle = 'rgba(180,45,52,0.55)'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(112, 118); g.lineTo(128, 178); g.lineTo(144, 118); g.stroke();
    g.fillStyle = 'rgba(218,200,175,0.6)'; g.fillRect(117, 178, 22, 30);
    g.fillStyle = '#b8242b'; g.fillRect(117, 178, 22, 7);
  }
  artCache.set(kind, c);
  return c;
}

function makeSeed() {
  const n2 = String(11 + ((Math.random() * 78) | 0));
  const code1 = '04' + n2;
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (let i = digits.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [digits[i], digits[j]] = [digits[j], digits[i]]; }
  const code2 = digits.slice(0, 3).join('');
  const fuses = ['r', 'b', 'y'];
  for (let i = fuses.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [fuses[i], fuses[j]] = [fuses[j], fuses[i]]; }
  const volt = VOLT_SETS[(Math.random() * VOLT_SETS.length) | 0];
  return { code1, n2, code2, d1: code2[0], d2: code2[1], d3: code2[2], fuses, volt };
}

function buildScenario(fullBuilding, s) {
  const f2 = fullBuilding ? '2F' : '1F';
  const f3 = fullBuilding ? '3F' : '1F';
  const f4 = fullBuilding ? 'RF' : '1F';
  const pos = fullBuilding ? {
    c1a: ['1F', 615, 1078, '1층 정문 안내 데스크'],
    c1b: ['1F', 417, 625, '1층 사내 게시판 앞'],
    c1c: ['1F', 950, 442, '1층 청소 도구실 안'],
    p1: ['1F', 1268, 802, '1층 관리실 배전반'],
    c2a: ['2F', 420, 445, '2층 전략기획실 칠판 옆'],
    c2b: ['2F', 765, 920, '2층 탕비실 냉장고 옆'],
    p2: ['2F', 510, 845, '2층 회의실 A 탁자 앞'],
    c3a: ['3F', 888, 845, '3층 문서 보관실 안쪽'],
    c3b: ['3F', 1005, 320, '3층 기록관리실 책장 골목'],
    p3: ['3F', 805, 200, '3층 특수사업부 보안 금고'],
    c4a: ['RF', 875, 560, '옥상정원 나무 옆'],
    p4: ['RF', 1385, 240, '옥상 창고 비상 발전기'],
    p5: ['1F', 862, 955, '1층 정문 출입 게이트'],
  } : {
    c1a: ['1F', 615, 1078, '1층 정문 안내 데스크'],
    c1b: ['1F', 417, 625, '1층 사내 게시판 앞'],
    c1c: ['1F', 950, 442, '1층 청소 도구실 안'],
    p1: ['1F', 1268, 802, '1층 관리실 배전반'],
    c2a: ['1F', 1388, 330, '1층 자료 열람실 책상 옆'],
    c2b: ['1F', 1131, 330, '1층 휴게실 소파 앞'],
    p2: ['1F', 1407, 510, '1층 방문객 대기실'],
    c3a: ['1F', 480, 355, '1층 사내 편의점 안쪽'],
    c3b: ['1F', 795, 315, '1층 사내 카페 테이블'],
    p3: ['1F', 530, 505, '1층 화장실 앞 복도 비상함'],
    c4a: ['1F', 610, 700, '1층 로비 서쪽 라운지'],
    p4: ['1F', 1320, 880, '1층 관리실 비상 발전 단자'],
    p5: ['1F', 862, 955, '1층 정문 출입 게이트'],
  };

  const nodes = [
    // Chapter 1: 1F 봉쇄
    {
      id: 'c1a', ch: 1, kind: 'note', pos: pos.c1a,
      label: '당직 일지 #04 조사하기',
      title: '당직 일지 #04',
      text: `새벽 04:04 정전과 동시에 전 층 출입이 잠겼다. 1층 관리실 배전반에서 보안 락을 풀어야 한다. 앞 두 자리는 [${pos.c1b[3]}], 뒤 두 자리는 [${pos.c1c[3]}]에 적어 두었다.`,
      sub: ['당직 일지', '보안 해제 코드가 게시판과 청소 도구실에 나뉘어 적혀 있다…'],
    },
    {
      id: 'c1b', ch: 1, kind: 'note', pos: pos.c1b,
      label: '피 묻은 공지 쪽지 읽기',
      title: '공지판 아래 쪽지',
      text: `봉쇄 해제 코드 앞 두 자리: [ 04 ] — "그 사원이 마지막으로 출근을 찍은 시각, 04시 04분."`,
      sub: ['단서 발견', '보안 코드 앞 두 자리는 04… 나머지 두 자리는 청소 도구실에 있다.'],
    },
    {
      id: 'c1c', ch: 1, kind: 'note', pos: pos.c1c,
      label: '찢어진 사원증 조각 줍기',
      title: '찢어진 사원증 뒷면',
      text: `봉쇄 해제 코드 뒤 두 자리: [ ${s.n2} ] — "관리실 배전반에 4자리를 입력하라. 절대 뒤를 돌아보지 마라."`,
      sub: ['단서 발견', `보안 코드 뒷자리는 ${s.n2}! 이제 관리실 배전반으로 가자.`],
      scare: '…왜 아직도 퇴근을 안 했어…?',
    },
    {
      id: 'p1', ch: 1, kind: 'lock', pos: pos.p1,
      label: '관리실 보안 배전반 열기',
      puzzle: 'keypad4',
      title: '1층 관리실 보안 배전반',
      desc: '4자리 보안 해제 코드를 입력해 내부 층 봉쇄를 해제하세요.',
    },

    // Chapter 2: 2층의 빈 자리
    {
      id: 'c2a', ch: 2, kind: 'note', pos: pos.c2a,
      label: '찢어진 야근 회의록 읽기',
      title: '찢어진 야근 회의록',
      text: `사옥 심야 수칙 — ① 거울 속 그림자가 늦게 따라와도 말 걸지 말 것(${s.d1}) ② 04:04엔 엘리베이터에서 뒤돌지 말 것(${s.d2}). 만약 복도에서 '잔류자'를 마주치면 즉시 손전등(F)을 끄고 숨어라!`,
      sub: ['야근 회의록', `규칙 1(${s.d1}), 규칙 2(${s.d2})… 손전등을 끄면 잔류자를 따돌릴 수 있다.`],
    },
    {
      id: 'c2b', ch: 2, kind: 'note', pos: pos.c2b,
      label: '젖은 영수증 메모 조사하기',
      title: '젖은 영수증 뒷면',
      text: `심야 수칙 ③ 누군가 네 이름을 불러도 대답하지 말 것(${s.d3}). 세 가지 수칙의 숫자를 순서대로 [${pos.p2[3]}]의 검은 서류 가방 자물쇠에 맞춰라.`,
      sub: ['단서 발견', `세 번째 수칙의 숫자는 ${s.d3}. 이제 [${pos.p2[3]}]의 가방을 열어보자.`],
    },
    {
      id: 'p2', ch: 2, kind: 'lock', pos: pos.p2,
      label: '잠긴 검은 서류 가방 열기',
      puzzle: 'keypad3',
      title: '잠긴 검은 서류 가방',
      desc: '심야 수칙 ①→②→③에 적힌 3자리 숫자를 입력하세요.',
    },

    // Chapter 3: 기록관리실의 진실
    {
      id: 'c3a', ch: 3, kind: 'note', pos: pos.c3a,
      label: '폐기된 0기 인사 기록 읽기',
      title: '기밀: 제0기 사원 인사 기록',
      text: `사번 SC-00-0404. 사옥 완공 직전 야근하다 정전으로 기록이 누락되어, 시스템상 수년째 '근무 중'으로 남아 있다. 0기 사원증을 찾아 정문에서 퇴근 처리를 해야 봉쇄가 완전히 풀린다. (첫 번째 퓨즈: ${FUSE_NAME[s.fuses[0]]})`,
      sub: ['진실의 조각', '0기 사원은 아직 퇴근 처리를 받지 못해 사옥에 묶여 있다…'],
      scare: '…내 사원증… 제발… 퇴근 시켜 줘…',
    },
    {
      id: 'c3b', ch: 3, kind: 'note', pos: pos.c3b,
      label: '비상 회로 복구 매뉴얼 읽기',
      title: '특수 금고 회로 매뉴얼',
      text: `[${pos.p3[3]}] 해제 순서: 1단계 ${FUSE_NAME[s.fuses[0]]} → 2단계 ${FUSE_NAME[s.fuses[1]]} → 3단계 ${FUSE_NAME[s.fuses[2]]}. 금고 안에 예비 퓨즈와 0기 사원증이 들어 있다.`,
      sub: ['회로 매뉴얼', `퓨즈 순서: ${s.fuses.map((k) => FUSE_SHORT[k]).join(' → ')}. [${pos.p3[3]}]로 향하자.`],
    },
    {
      id: 'p3', ch: 3, kind: 'lock', pos: pos.p3,
      label: `${pos.p3[3]} 열기`,
      puzzle: 'fuses',
      title: pos.p3[3],
      desc: '회로 매뉴얼의 순서대로 3색 퓨즈 버튼을 차례로 누르세요.',
    },

    // Chapter 4: 옥상의 비상 전원
    {
      id: 'c4a', ch: 4, kind: 'note', pos: pos.c4a,
      label: '바람에 날린 점검표 읽기',
      title: '비상 발전기 점검표',
      text: `정문 게이트 비상 전원을 복구하려면 발전기 전압을 정확히 [ ${s.volt.target}V ]로 맞춰야 한다. 주의: ${s.volt.hint}`,
      sub: ['발전기 점검표', `목표 전압은 정확히 ${s.volt.target}V! [${pos.p4[3]}]에서 차단기를 올리자.`],
    },
    {
      id: 'p4', ch: 4, kind: 'power', pos: pos.p4,
      label: `${pos.p4[3]} 가동하기`,
      puzzle: 'breakers',
      title: pos.p4[3],
      desc: `차단기를 조합해 정확히 ${s.volt.target}V를 맞춘 뒤 전원을 투입하세요.`,
    },

    // Chapter 5: 마지막 퇴근
    {
      id: 'p5', ch: 5, kind: 'gate', pos: pos.p5,
      label: '0기 사원증 태그 (퇴근 처리 및 탈출)',
      puzzle: 'escape',
      title: '1층 정문 출입 게이트',
    },
  ];

  const goals = {
    1: { floor: '1F', title: 'CHAPTER 1 · 봉쇄된 로비', goal: `1층 안내 데스크·게시판·청소 도구실에서 코드를 찾아 [${pos.p1[3]}] 해제` },
    2: { floor: f2, title: 'CHAPTER 2 · 심야 수칙', goal: `${FLOOR_NAME[f2]}에서 심야 수칙 3자리를 모아 [${pos.p2[3]}] 열기` },
    3: { floor: f3, title: 'CHAPTER 3 · 제0기 잔류자', goal: `${FLOOR_NAME[f3]}에서 기록과 회로 순서를 찾아 [${pos.p3[3]}] 열기` },
    4: { floor: f4, title: 'CHAPTER 4 · 비상 전원', goal: `${FLOOR_NAME[f4]}에서 점검표를 확인하고 [${pos.p4[3]}] 가동` },
    5: { floor: '1F', title: 'FINAL · 마지막 퇴근', goal: '1층 정문 출입 게이트에서 0기 사원증을 태그해 탈출!' },
  };
  return { nodes, goals, fullBuilding };
}

const fmtTime = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export function createEscape(c) {
  const { h, me, net } = c;
  const horror = () => c.G.horror;
  const props = new Map(); // id -> { node, b, x, y, z }
  let active = false, ch = 1, seed = null, scen = null, found = new Set(), inv = [], startAt = 0, encounters = 0, floor = null, pane = null, sparkT = 0, cleared = null;
  let stalker = null; // { b, x, z, cd, hideT, active, floor, hitCd }
  let padVal = '', fuseVal = [], brkState = [false, false, false, false], padOk = false;

  function clearProps() {
    for (const e of props.values()) e.b.dispose();
    props.clear();
  }
  function clearStalker() {
    if (stalker?.b) stalker.b.dispose();
    stalker = null;
    horror()?.setTension(0);
  }

  function stand() {
    clearProps();
    if (!active || !scen || !c.fl() || !me.prof) return;
    floor = me.f;
    const fl = c.fl(), S = c.space();
    for (const node of scen.nodes) {
      if (node.ch !== ch) continue;
      if (node.pos[0] !== floor) continue;
      if (!node.puzzle && found.has(node.id)) continue;
      const rawX = fl.X(node.pos[1]), rawZ = fl.Z(node.pos[2]);
      const [sx, sz] = S.snap(rawX, rawZ);
      const b = new Billboard(c.scene);
      const img = makeArt(node.kind);
      const tall = node.kind === 'note' ? 0.44 : 0.62;
      b.image(img, img.height / tall);
      b.u.uT.value = 0;
      b.show(true);
      const base = S.base(sx, sz);
      props.set(node.id, { node, b, x: sx, y: Math.max(0, base) + (node.kind === 'note' ? 0.55 : 0.45), z: sz });
    }
  }

  function updateStatus() {
    if (!active || !scen) {
      c.status('escape', null);
      return;
    }
    const g = scen.goals[ch];
    const hintFloor = g.floor === me.f ? '지금 이 층' : `${FLOOR_NAME[g.floor]}으로 이동`;
    c.status('escape', `${g.title} (${hintFloor})`, {
      sub: g.goal,
      hot: ch >= 3,
      go: { text: '수첩', run: openDossier },
    });
  }

  function spawnStalker() {
    if (!active || !c.fl() || !c.space()) return;
    const S = c.space();
    let best = null, bestD = 0;
    for (let i = 0; i < 16; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 11 + Math.random() * 6;
      const [sx, sz] = S.snap(me.pos.x + Math.cos(ang) * dist, me.pos.z + Math.sin(ang) * dist);
      const d = Math.hypot(sx - me.pos.x, sz - me.pos.z);
      if (d > bestD && d > 8.5) { bestD = d; best = [sx, sz]; }
    }
    if (!best) return;
    clearStalker();
    const b = new Billboard(c.scene);
    const img = makeArt('stalker');
    b.image(img, img.height / 1.92);
    b.show(true);
    stalker = { b, x: best[0], z: best[1], cd: 0, hideT: 0, active: true, floor: me.f, hitCd: 0 };
    horror()?.flicker(1.1);
    horror()?.subtitle('???', '…어둠 속에서 누군가의 발소리가 가까워진다… (F로 손전등을 끄고 숨을 수 있어요)', 5200);
  }

  function startRun() {
    if (!me.prof) return;
    seed = makeSeed();
    scen = buildScenario(canEnter(me.prof.rank, '2F'), seed);
    active = true;
    cleared = null;
    ch = 1;
    found = new Set();
    inv = [];
    startAt = Date.now();
    encounters = 0;
    floor = null;
    clearStalker();
    horror()?.setStory(true);
    horror()?.setAlert(0.25);
    horror()?.scare('새벽 04:04. 미등록 사원 감지. 사옥 전체를 봉쇄합니다.', { speaker: '사내 비상 방송', blackout: 0.7, red: true, ms: 6200 });
    c.audio.play('horror_alarm', { gain: 0.55 });
    stand();
    updateStatus();
    openDossier();
  }

  function stopRun(keepTheme = false) {
    active = false;
    scen = null;
    clearProps();
    clearStalker();
    c.status('escape', null);
    horror()?.setAlert(0);
    horror()?.setStory(false);
    if (keepTheme) c.G.setSetting('theme', 'horror');
    pane?.close(true);
    pane = null;
  }

  function advance(nextCh, item, msg, alert = 0.25) {
    if (item && !inv.includes(item)) inv.push(item);
    ch = nextCh;
    horror()?.setAlert(alert);
    c.audio.play('horror_unlock', { gain: 0.9 });
    c.marks.burst(me.pos.x, me.pos.y + 1.4, me.pos.z, '★', 8);
    c.toast(msg, 4600);
    pane?.close(true);
    pane = null;
    stand();
    updateStatus();
    if (ch === 2) {
      horror()?.subtitle('사내 비상 방송', '1층 내부 봉쇄가 해제되었습니다… 하지만 위층에서 이상 기척이 감지됩니다.', 5600);
    } else if (ch === 3) {
      horror()?.scare('…기록실에 들어오지 마… 내 기록을 보지 마…', { speaker: '04:04 잔류자', blackout: 0.55, red: true, ms: 5400 });
    } else if (ch === 4) {
      horror()?.scare('경고! 0기 사원증이 회수되었습니다. 잔류자가 접근하고 있습니다!', { speaker: '비상 경보', blackout: 0.65, red: true, ms: 5800 });
      c.audio.play('horror_alarm', { gain: 0.65 });
      setTimeout(() => { if (active && ch === 4) spawnStalker(); }, 2500);
    } else if (ch === 5) {
      horror()?.flicker(1.4);
      c.audio.play('horror_alarm', { gain: 0.7 });
      horror()?.subtitle('비상 전원 복구', '전력이 돌아왔다! 지금 1층 정문 출입 게이트로 내려가 0기 사원증을 태그하자!', 6500);
    }
  }

  function finishEscape() {
    const elapsed = Date.now() - startAt;
    const rank = encounters === 0 && elapsed < 420_000 ? 'S' : encounters <= 2 ? 'A' : 'B';
    cleared = { elapsed, encounters, clues: found.size, rank };
    active = false;
    clearProps();
    clearStalker();
    c.status('escape', null);
    horror()?.setAlert(0);
    horror()?.flash(false, 500);
    c.audio.play('success', { gain: 0.95 });
    c.marks.burst(me.pos.x, me.pos.y + 1.5, me.pos.z, '★', 14);
    horror()?.subtitle('제0기 사원 (SC-00-0404)', '…고마워. 드디어 퇴근할 수 있게 됐어.', 6200);
    c.hud.log('심야 사옥 탈출', `사옥 봉쇄를 해제하고 탈출했습니다! (기록 ${fmtTime(elapsed)} · 랭크 ${rank})`, true);
    setTimeout(() => {
      horror()?.setStory(false);
      openEnding();
    }, 1800);
  }

  /* ── 단서 조사 & 퍼즐 UI ── */
  function inspectNode(node) {
    if (!node.puzzle) {
      found.add(node.id);
      c.audio.play('page', { gain: 0.9 });
      stand();
      updateStatus();
      if (node.scare) {
        horror()?.scare(node.scare, { speaker: '04:04 잔류자', blackout: 0.45, red: true, ms: 5200 });
      } else if (node.sub) {
        horror()?.subtitle(node.sub[0], node.sub[1], 5200);
      }
      openMemo(node);
      return;
    }
    if (node.puzzle === 'escape') {
      finishEscape();
      return;
    }
    openPuzzle(node);
  }

  function openMemo(node) {
    pane = c.pane({
      key: 'escape',
      title: `단서 · ${node.title}`,
      cls: 'plHorror',
      body: [
        h('span', { className: 'hrBadge', textContent: `CHAPTER ${node.ch} · ${node.pos[3]}` }),
        h('div', { className: 'hrCard' }, h('b', { textContent: node.title }), h('p', { textContent: node.text })),
        h('div', { className: 'plBtns' },
          h('button', { type: 'button', onclick: openDossier }, '사건 수첩'),
          h('button', { type: 'button', className: 'main', onclick: () => { pane?.close(); } }, '확인'),
        ),
      ],
      onClose: () => { pane = null; },
    });
  }

  function openPuzzle(node) {
    padVal = '';
    padOk = false;
    fuseVal = [];
    brkState = [false, false, false, false];
    const render = () => {
      const kids = [
        h('span', { className: 'hrBadge', textContent: node.pos[3] }),
        h('p', { className: 'plNote', textContent: node.desc }),
      ];

      if (node.puzzle === 'keypad4' || node.puzzle === 'keypad3') {
        const len = node.puzzle === 'keypad4' ? 4 : 3;
        const ans = node.puzzle === 'keypad4' ? seed.code1 : seed.code2;
        const shown = padVal.padEnd(len, '_').split('').join(' ');
        const check = () => {
          if (padVal === ans) {
            padOk = true;
            render();
            setTimeout(() => {
              if (!active) return;
              if (node.puzzle === 'keypad4') advance(2, '비상 마스터 키카드', '1층 내부 봉쇄가 해제되었어요! 비상 마스터 키카드를 얻었습니다.', 0.2);
              else advance(3, '3층 기록실 열쇠', '서류 가방이 열렸어요! 3층 기록실 열쇠를 얻었습니다.', 0.35);
            }, 420);
          } else {
            c.audio.play('error', { gain: 0.9 });
            horror()?.flash(true, 220);
            c.toast('암호가 틀렸어요. 사건 수첩의 단서를 확인해 보세요.', 2800);
            padVal = '';
            render();
          }
        };
        const push = (d) => {
          if (padOk || padVal.length >= len) return;
          c.audio.play('ui_click');
          padVal += d;
          render();
          if (padVal.length === len) setTimeout(check, 160);
        };
        kids.push(
          h('div', { className: `hrScreen${padOk ? ' ok' : ''}`, textContent: padOk ? 'UNLOCKED' : shown }),
          h('div', { className: 'hrPad' },
            ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => h('button', { type: 'button', textContent: d, onclick: () => push(d) })),
            h('button', { type: 'button', textContent: '지움', onclick: () => { c.audio.play('ui_click'); padVal = padVal.slice(0, -1); render(); } }),
            h('button', { type: 'button', textContent: '0', onclick: () => push('0') }),
            h('button', { type: 'button', className: 'go', textContent: '확인', onclick: check }),
          ),
        );
      } else if (node.puzzle === 'fuses') {
        const tapFuse = (k) => {
          if (fuseVal.includes(k) || fuseVal.length >= 3) return;
          c.audio.play('switch', { gain: 0.9 });
          fuseVal.push(k);
          render();
          if (fuseVal.length === 3) {
            if (fuseVal.join('') === seed.fuses.join('')) {
              setTimeout(() => {
                if (!active) return;
                inv.push('예비 퓨즈 모듈');
                advance(4, '0기 사원증 (SC-00-0404)', '금고가 열렸어요! 예비 퓨즈 모듈과 0기 사원증을 챙겼습니다!', 0.6);
              }, 350);
            } else {
              setTimeout(() => {
                c.audio.play('error', { gain: 0.9 });
                horror()?.flash(true, 260);
                c.toast('회로 순서가 맞지 않아 차단됐어요. 다시 시도해 보세요.', 3000);
                fuseVal = [];
                render();
              }, 260);
            }
          }
        };
        kids.push(
          h('div', { className: 'hrFuseSeq' },
            ...[0, 1, 2].map((i) => {
              const k = fuseVal[i];
              return h('div', { className: `hrSlot ${k || ''}`, textContent: k ? FUSE_SHORT[k] : String(i + 1) });
            }),
          ),
          h('div', { className: 'hrFuses' },
            ...['r', 'b', 'y'].map((k) => h('button', { type: 'button', className: k, textContent: FUSE_NAME[k], onclick: () => tapFuse(k) })),
          ),
          h('div', { className: 'plBtns' }, h('button', { type: 'button', onclick: () => { c.audio.play('ui_click'); fuseVal = []; render(); } }, '순서 다시 놓기')),
        );
      } else if (node.puzzle === 'breakers') {
        const sum = seed.volt.vals.reduce((acc, v, i) => acc + (brkState[i] ? v : 0), 0);
        const ok = sum === seed.volt.target;
        kids.push(
          h('div', { className: `hrVolt${ok ? ' ok' : ''}` },
            h('span', { textContent: `목표 전압 ${seed.volt.target}V` }),
            h('b', { textContent: `${sum}V` }),
          ),
          h('div', { className: 'hrBreakers' },
            ...seed.volt.vals.map((v, i) => h('button', {
              type: 'button',
              className: brkState[i] ? 'on' : '',
              onclick: () => { c.audio.play('switch', { gain: 0.95 }); brkState[i] = !brkState[i]; render(); },
            }, h('b', { textContent: `+${v}V` }), h('small', { textContent: brkState[i] ? 'ON (투입)' : 'OFF (차단)' }))),
          ),
          h('div', { className: 'plBtns' },
            h('button', {
              type: 'button',
              className: 'main',
              onclick: () => {
                if (ok) {
                  advance(5, '비상 전원 복구 완료', '옥상 비상 발전기가 가동됐어요! 1층 정문 게이트로 내려가 탈출하세요!', 0.85);
                } else {
                  c.audio.play('error', { gain: 0.9 });
                  horror()?.flicker(0.6);
                  c.toast(`현재 ${sum}V예요. 정확히 ${seed.volt.target}V로 맞춰야 해요.`, 2800);
                }
              },
            }, '전원 투입하기'),
          ),
        );
      }

      kids.push(h('div', { className: 'plBtns' }, h('button', { type: 'button', onclick: openDossier }, '사건 수첩 보기')));
      if (pane) pane.set(...kids);
    };

    pane = c.pane({ key: 'escape', title: node.title, cls: 'plHorror', body: [], onClose: () => { pane = null; } });
    render();
  }

  function openDossier() {
    const H = horror();
    if (!active) {
      const themeOn = !!H?.themeOn;
      pane = c.pane({
        key: 'escape',
        title: '심야 사옥 탈출 · 공포 테마',
        cls: 'plHorror',
        body: [
          h('span', { className: 'hrBadge', textContent: 'HORROR STORY + ESCAPE ROOM' }),
          h('div', { className: 'hrCard goal' },
            h('b', { textContent: '《04:04 야근 기록 — 사옥 봉쇄》' }),
            h('p', { textContent: '새벽 4시 4분, 전 층이 정전되고 정문 게이트가 붉게 잠겼습니다. 손전등(F) 하나에 의지해 사옥 곳곳의 단서를 모아 암호와 회로를 풀고, 어둠 속 잔류자를 피해 탈출하세요.' }),
            h('small', { textContent: canEnter(me.prof?.rank, '2F') ? '정식사원 코스: 1F → 2F → 3F → 옥상 → 1F 정문 탈출 (5챕터)' : '예비사원 코스: 1층 전 구역 탐색 → 1F 정문 탈출 (5챕터)' }),
          ),
          h('div', { className: 'plBtns' },
            h('button', { type: 'button', className: 'main', onclick: startRun }, '방탈출 스토리 시작'),
          ),
          h('div', { className: 'hrCard' },
            h('b', { textContent: '자유 공포 분위기 모드' }),
            h('p', { textContent: '스토리 없이 어둠·안개·손전등(F)·형광등 깜빡임·공포 BGM만 켜고 친구들과 숨바꼭질이나 공포 상황극을 할 수도 있어요.' }),
            h('div', { className: 'plBtns' },
              h('button', {
                type: 'button',
                onclick: () => {
                  c.G.setSetting('theme', themeOn ? 'auto' : 'horror');
                  c.toast(themeOn ? '공포 테마를 끄고 일반 조명으로 돌아왔어요.' : '공포 테마를 켰어요. F 키로 손전등을 끄고 켤 수 있어요.', 3600);
                  openDossier();
                },
              }, themeOn ? '공포 분위기 끄기' : '공포 분위기만 켜기'),
            ),
          ),
        ],
        onClose: () => { pane = null; },
      });
      return;
    }

    const g = scen.goals[ch];
    const clues = scen.nodes.filter((n) => !n.puzzle && n.ch <= ch);
    pane = c.pane({
      key: 'escape',
      title: `사건 수첩 · CH.${ch}/5`,
      cls: 'plHorror',
      body: [
        h('div', { className: 'hrCard goal' },
          h('b', { textContent: g.title }),
          h('p', { textContent: g.goal }),
          h('small', { textContent: `목표 위치: ${FLOOR_NAME[g.floor]} · 손전등 토글: F 키` }),
        ),
        h('div', { className: 'hrStats' },
          h('div', {}, h('span', { textContent: '경과 시간' }), h('b', { textContent: fmtTime(Date.now() - startAt) })),
          h('div', {}, h('span', { textContent: '발견 단서' }), h('b', { textContent: `${found.size}/8` })),
          h('div', {}, h('span', { textContent: '잔류자 조우' }), h('b', { textContent: `${encounters}회` })),
        ),
        inv.length ? h('div', { className: 'hrInv' }, ...inv.map((it) => h('span', { textContent: it }))) : '',
        h('ul', { className: 'hrClues' },
          ...clues.map((n) => {
            const ok = found.has(n.id);
            return h('li', { className: ok ? 'on' : 'off' },
              h('b', { textContent: ok ? n.title : `미발견 단서 · ${n.pos[3]}` }),
              h('p', { textContent: ok ? n.text : `${n.pos[3]} 근처를 손전등으로 비춰 조사해 보세요.` }),
            );
          }),
        ),
        h('div', { className: 'plBtns' },
          !net.solo ? h('button', {
            type: 'button',
            onclick: () => {
              c.G.say?.('심야 사옥 탈출(공포 방탈출) 같이 할 사람! B 눌러서 시작해요!', 'floor');
              c.toast('같은 층 사원들에게 같이 하자고 알렸어요.', 2800);
            },
          }, '동료 부르기') : '',
          h('button', { type: 'button', onclick: () => { H?.toggleTorch(); } }, H?.torch ? '손전등 끄기 (F)' : '손전등 켜기 (F)'),
          h('button', { type: 'button', onclick: () => stopRun(false) }, '중단하기'),
        ),
      ].filter(Boolean),
      onClose: () => { pane = null; },
    });
  }

  function openEnding() {
    if (!cleared) return;
    pane = c.pane({
      key: 'escape',
      title: '탈출 완료 · 04:04 사건 보고서',
      cls: 'plHorror',
      body: [
        h('div', { className: 'hrRank' },
          h('em', { textContent: cleared.rank }),
          h('b', { textContent: '사옥 봉쇄 해제 및 탈출 성공!' }),
          h('p', { textContent: '제0기 사원(SC-00-0404)의 퇴근 처리가 완료되며 새벽 정전이 풀렸습니다.' }),
        ),
        h('div', { className: 'hrStats' },
          h('div', {}, h('span', { textContent: '탈출 시간' }), h('b', { textContent: fmtTime(cleared.elapsed) })),
          h('div', {}, h('span', { textContent: '발견 단서' }), h('b', { textContent: `${cleared.clues}/8` })),
          h('div', {}, h('span', { textContent: '잔류자 조우' }), h('b', { textContent: `${cleared.encounters}회` })),
        ),
        h('div', { className: 'plBtns' },
          h('button', { type: 'button', className: 'main', onclick: startRun }, '새 암호로 다시 도전'),
          h('button', { type: 'button', onclick: () => { pane?.close(); } }, '일상으로 돌아가기'),
        ),
      ],
      onClose: () => { pane = null; },
    });
  }

  /* ── 잔류자 AI 업데이트 ── */
  function updateStalker(dt) {
    const H = horror();
    if (!active || ch < 3 || !c.fl() || !c.space()) {
      H?.setTension(0);
      return;
    }
    if (!stalker) {
      stalker = { b: null, x: 0, z: 0, cd: ch >= 4 ? 12 : 20, hideT: 0, active: false, floor: me.f, hitCd: 0 };
    }
    if (stalker.floor !== me.f) {
      clearStalker();
      stalker = { b: null, x: 0, z: 0, cd: ch >= 4 ? 9 : 16, hideT: 0, active: false, floor: me.f, hitCd: 0 };
      return;
    }
    if (!stalker.active) {
      H?.setTension(0);
      if ((stalker.cd -= dt) <= 0) spawnStalker();
      return;
    }
    if (stalker.hitCd > 0) stalker.hitCd -= dt;
    const dx = me.pos.x - stalker.x, dz = me.pos.z - stalker.z;
    const d = Math.hypot(dx, dz) || 0.01;
    const torchOn = !!H?.torch;
    const detectRange = torchOn ? 14 : 3.8;
    const speed = ch >= 5 ? 2.15 : ch === 4 ? 1.85 : 1.55;

    if (d < detectRange) {
      stalker.hideT = 0;
      const step = Math.min(d, speed * dt);
      const nx = stalker.x + (dx / d) * step;
      const nz = stalker.z + (dz / d) * step;
      const [sx, sz] = c.space().snap(nx, nz);
      stalker.x = sx;
      stalker.z = sz;
    } else {
      // 손전등을 끄고 거리를 유지하면 3.2초 후 시야를 잃고 사라진다
      stalker.hideT += dt;
      if (stalker.hideT > 3.2) {
        clearStalker();
        stalker = { b: null, x: 0, z: 0, cd: 20 + Math.random() * 12, hideT: 0, active: false, floor: me.f, hitCd: 0 };
        H?.subtitle('', '…발소리가 멀어지며 어둠 속으로 사라졌다.', 3200);
        return;
      }
    }

    // 3D 빌보드 위치 & 긴장도 반영
    const b = stalker.b;
    const base = c.space().base(stalker.x, stalker.z);
    b.t += dt;
    b.u.uT.value = b.t;
    b.u.uSway.value = Math.sin(b.t * 3.1) * 0.06;
    b.u.uFade.value = d > 13 ? Math.max(0.25, 1 - (d - 13) / 6) : 0.94;
    b.u.tint.value.setRGB(...c.lightAt(stalker.x, stalker.z));
    b.place(stalker.x, Math.max(0, base), stalker.z, c.camera.position.x, c.camera.position.z);

    const ten = Math.max(0, Math.min(1, 1 - (d - 1.5) / 11));
    H?.setTension(ten);

    // 접촉 시 공포 연출 (진행도는 유지!)
    if (d < 1.15 && stalker.hitCd <= 0) {
      encounters++;
      H?.scare('…찾았다… 왜 도망쳐…?', { speaker: '04:04 잔류자', blackout: 0.95, red: true, ms: 4200 });
      const pushX = me.pos.x + (dx / d) * 2.6;
      const pushZ = me.pos.z + (dz / d) * 2.6;
      const [px, pz] = c.space().snap(pushX, pushZ);
      me.pos.x = px;
      me.pos.z = pz;
      clearStalker();
      stalker = { b: null, x: 0, z: 0, cd: 22, hideT: 0, active: false, floor: me.f, hitCd: 3 };
    }
  }

  return {
    items: [{
      id: 'escape',
      icon: 'horror',
      n: '심야 사옥 탈출',
      alone: true,
      solo: true,
      d() { return active ? `진행 중 · 챕터 ${ch}/5 (수첩 열기)` : '공포 스토리 + 방탈출 · 공포 테마'; },
      run: openDossier,
    }],
    find(put) {
      if (!active) return;
      for (const e of props.values()) {
        if (Math.abs(e.y - me.pos.y) < 2.2) {
          put(e.x, e.z, 2.0, {
            id: `esc_${e.node.id}`,
            y: e.y + 0.25,
            label: e.node.label,
            run: () => inspectNode(e.node),
            w: -0.6,
          });
        }
      }
    },
    update(dt) {
      if (!active || !me.prof || !c.fl()) return;
      if (floor !== me.f) { stand(); updateStatus(); }
      const t = performance.now() / 1000;
      let near = null, nd = 7;
      for (const e of props.values()) {
        const bob = Math.sin(t * 2.4 + e.x) * 0.05;
        e.b.u.tint.value.setRGB(1, 0.92, 0.88);
        e.b.place(e.x, e.y + bob, e.z, c.camera.position.x, c.camera.position.z);
        const d = Math.hypot(e.x - me.pos.x, e.z - me.pos.z);
        if (d < nd) { nd = d; near = e; }
      }
      if ((sparkT -= dt) <= 0 && near) {
        sparkT = 3.2;
        c.marks.add(near.x, near.y + 0.42, near.z, near.node.puzzle ? '!' : '★', 0, 0.22, 0, 1.2, 0.16);
      }
      updateStalker(dt);
    },
    key(e) {
      if (e.key === 'Escape' && pane) { c.click(); pane.close(); return true; }
      return false;
    },
    reset() {
      active = false;
      scen = null;
      clearProps();
      clearStalker();
      c.status('escape', null);
      pane?.close(true);
      pane = null;
    },
  };
}
