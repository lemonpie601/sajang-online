// 공포 스토리 + 멀티 협동 방탈출 8챕터 장편: 《제0기: 04:04의 사원들》
// - 바닥/책상 밀착 실물 3D 소품(일기장·카세트 녹음기·고압 퓨즈·배터리팩·보안 단말기)
// - 중앙 고정 시네마틱 대사 시퀀스 & 챕터 타이틀 카드
// - 공포 전용 3D 맵 B2(제0기 폐쇄 지하 기록동) 연계 & 4종 멀티 엔딩
import * as THREE from 'three';
import { Billboard } from '../actor.js';
import { canEnter } from '../shared.js';
import { getStalkerImage } from '../horror.js';
import { buildHorrorProp, disposeHorrorProp } from './escape_props.js';

const FLOOR_NAME = { '1F': '1층 로비·시설', '2F': '2층 일반업무', '3F': '3층 기록관리', RF: '옥상층', B2: 'B2 제0기 폐쇄 지하동' };
const FUSE_NAME = { r: '적색(R)', b: '청색(B)', y: '황색(Y)' };
const VOLTS = [
  { target: 404, vals: [180, 124, 100, 76], hint: '비상 중계기 정격 전압은 사건 시각과 동일한 404V.' },
  { target: 360, vals: [150, 120, 90, 60], hint: '옥상 비상 안테나 가동 전압은 정확히 360V.' },
  { target: 440, vals: [200, 140, 100, 80], hint: '지하 봉쇄 해제 송신 전압은 정확히 440V.' },
];
const MIRRORS = {
  '1F': [430, 505],
  '2F': [730, 560],
  '3F': [860, 710],
  B2: [1455, 330],
};

function makeSeed() {
  const n2 = String(11 + ((Math.random() * 78) | 0));
  const code1 = '04' + n2;
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (let i = digits.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [digits[i], digits[j]] = [digits[j], digits[i]];
  }
  const code2 = digits.slice(0, 3).join('');
  const code4 = `${digits[3]}${digits[4]}04`;
  const code6 = `04${digits[5]}${digits[6]}`;
  const fuses = ['r', 'b', 'y'];
  for (let i = fuses.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [fuses[i], fuses[j]] = [fuses[j], fuses[i]];
  }
  const fuses2 = ['y', 'r', 'b'];
  for (let i = fuses2.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [fuses2[i], fuses2[j]] = [fuses2[j], fuses2[i]];
  }
  const voltIdx = (Math.random() * VOLTS.length) | 0;
  return { code1, n2, code2, d1: code2[0], d2: code2[1], d3: code2[2], code4, code6, fuses, fuses2, voltIdx };
}

function makeStalkerFallback() {
  const img = getStalkerImage();
  if (img) return img;
  const c = document.createElement('canvas'); c.width = 160; c.height = 240;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(10,10,14,0.88)';
  g.beginPath(); g.ellipse(80, 44, 18, 22, 0, 0, Math.PI * 2); g.fill();
  g.fillRect(46, 70, 68, 160);
  return c;
}

function buildScenario(full, seed) {
  const { code1, n2, code2, d1, d2, d3, code4, code6, fuses, fuses2, voltIdx } = seed;
  const v = VOLTS[voltIdx] || VOLTS[0];
  const fTxt1 = fuses.map((k, i) => `${i + 1}번 ${FUSE_NAME[k]}`).join(' → ');
  const fTxt2 = fuses2.map((k, i) => `${i + 1}번 ${FUSE_NAME[k]}`).join(' → ');

  // 정식사원(1F→2F→3F→RF→B2) / 예비사원(1F→B2) 모두 공포 전용 맵 B2에서 후반 6~8챕터 진행!
  const p = full ? {
    c1: ['1F', 862, 650, '1F 로비 안내데스크'],
    c2: ['1F', 1315, 815, '1F 관리실'],
    p1: ['1F', 600, 610, '1F 로비 봉쇄 단말기'],
    c3: ['2F', 530, 315, '2F 전략기획실'],
    c4: ['2F', 1120, 315, '2F 회의실'],
    p2: ['2F', 890, 730, '2F 복도 보안 금고'],
    c5: ['2F', 735, 575, '2F 거울 복도'],
    c6: ['3F', 540, 290, '3F 특수사업부'],
    p3: ['3F', 860, 725, '3F 서고 릴레이 단말기'],
    c7: ['3F', 1110, 320, '3F 기록관리실'],
    c8: ['3F', 1085, 694, '3F 문서 보관실'],
    p4: ['3F', 680, 515, '3F 인사기록 복호화 단말기'],
    c9: ['RF', 1375, 225, 'RF 옥상 창고'],
    p5: ['RF', 884, 598, 'RF 옥상 비상 중계기'],
    sec1: ['1F', 1395, 290, '1F 자료 열람실 구석'],
    sec2: ['2F', 1245, 645, '2F 동쪽 복도 끝'],
    sec3: ['RF', 435, 425, 'RF 옥상 정원 벤치 옆'],
    bat1: ['1F', 495, 260, '1F 편의점'],
    bat2: ['2F', 490, 740, '2F 서쪽 계단 앞'],
    bat3: ['3F', 475, 725, '3F 서쪽 복도'],
    bat4: ['RF', 1240, 535, 'RF 흡연 구역'],
  } : {
    c1: ['1F', 862, 650, '1F 로비 안내데스크'],
    c2: ['1F', 1315, 815, '1F 관리실'],
    p1: ['1F', 600, 610, '1F 로비 봉쇄 단말기'],
    c3: ['1F', 790, 295, '1F 사내 카페'],
    c4: ['1F', 1135, 295, '1F 휴게실'],
    p2: ['1F', 1015, 625, '1F 로비 동쪽 보안 금고'],
    c5: ['1F', 455, 515, '1F 화장실 거울 앞'],
    c6: ['1F', 1410, 535, '1F 방문객 대기실'],
    p3: ['1F', 1225, 620, '1F 관리구역 릴레이 단말기'],
    c7: ['1F', 1395, 290, '1F 자료 열람실'],
    c8: ['1F', 445, 255, '1F 편의점 창고 쪽'],
    p4: ['1F', 735, 625, '1F 인사기록 복호화 단말기'],
    c9: ['1F', 1280, 795, '1F 관리실 배전반 옆'],
    p5: ['1F', 862, 745, '1F 비상 중계 배전함'],
    sec1: ['1F', 1455, 215, '1F 열람실 구석'],
    sec2: ['1F', 645, 365, '1F 카페 구석'],
    sec3: ['1F', 1270, 885, '1F 관리실 안쪽'],
    bat1: ['1F', 495, 260, '1F 편의점'],
    bat2: ['1F', 1150, 210, '1F 휴게실'],
    bat3: ['1F', 1435, 605, '1F 대기실'],
    bat4: ['1F', 560, 700, '1F 서쪽 계단 앞'],
  };

  // 후반 6~8챕터는 정식/예비사원 모두 공포 전용 맵 B2(제0기 폐쇄 지하 기록동)에서 진행!
  const b2 = {
    c10: ['B2', 495, 315, 'B2 제0기 격리 서고'],
    c11: ['B2', 1125, 835, 'B2 지하 격리 숙직실'],
    p6:  ['B2', 715, 595, 'B2 서고 구역 봉쇄 단말기'],
    c12: ['B2', 935, 235, 'B2 침수 서버실 안쪽'],
    c13: ['B2', 1210, 895, 'B2 숙직실 작업대'],
    p7:  ['B2', 562, 735, 'B2 비상 발전실 고압 패널'],
    p8:  ['B2', 1310, 250, 'B2 04:04 관제실 최종 봉인 콘솔'],
    sec4: ['B2', 390, 225, 'B2 격리 서고 최심부'],
    bat5: ['B2', 825, 595, 'B2 폐쇄 지하 통로'],
    bat6: ['B2', 1310, 740, 'B2 숙직실 사물함 앞'],
  };

  const goals = {
    1: {
      floor: '1F', tag: 'CH.01', title: '04:04 — 정전',
      goal: '1F 안내데스크 · 관리실 단서 → 로비 단말기 해제',
      intro: [
        ['04:04', '전 구역 정전. 붉은 불빛이 깜빡이는 곳부터 조사하자.'],
      ],
    },
    2: {
      floor: p.c3[0], tag: 'CH.02', title: '지워진 야근 대장',
      goal: `${p.c3[3]} · ${p.c4[3]} 단서 → 보안 금고 해제`,
      intro: [
        ['카세트 #1', '"2019년 4월 4일… 제 이름이 야근 대장에서 지워졌어요…"'],
      ],
    },
    3: {
      floor: p.c5[0], tag: 'CH.03', title: '거울 속 반사',
      goal: `${p.c5[3]} · ${p.c6[3]} 배선표 → 서고 릴레이 복구`,
      intro: [
        ['속삭임', '…거울 뒤를 봐. 네 뒤에 누가 서 있는지…'],
      ],
    },
    4: {
      floor: p.c7[0], tag: 'CH.04', title: '금지된 서고',
      goal: `${p.c7[3]} · ${p.c8[3]} → 인사기록 복호화`,
      intro: [
        ['카세트 #2', '"…문 밖에서 철문을 잠갔어요… 제발 열어주세요…"'],
      ],
    },
    5: {
      floor: p.c9[0], tag: 'CH.05', title: '끊어진 구조 신호',
      goal: `${p.c9[3]} 전압 확인 → ${p.p5[3]} 차단기 맞추기`,
      intro: [
        ['비상 방송', '도면에 없는 지하 2층(B2)… 봉쇄 해제 신호가 필요하다.'],
      ],
    },
    6: {
      floor: 'B2', tag: 'CH.06', title: 'B2 폐쇄 지하동',
      goal: 'B2 격리 서고 · 숙직실 단서 → 발전실 철문 해제',
      intro: [
        ['이서연', '…드디어 여기까지 내려와 줬구나. 오래 기다렸어…'],
      ],
    },
    7: {
      floor: 'B2', tag: 'CH.07', title: '어둠 속 발전실',
      goal: 'B2 서버실 · 숙직실 고압 퓨즈 2개 → 발전실 복구',
      intro: [
        ['경고', '발소리가 가까워진다! 들키면 F로 손전등을 끄고 숨어라.'],
      ],
    },
    8: {
      floor: 'B2', tag: 'FINAL', title: '04:04 관제실',
      goal: 'B2 04:04 관제실 최종 콘솔에서 결말 선택',
      intro: [
        ['이서연', '…내 이름을 지운 채로 나갈 거야, 아니면 기억해 줄래?'],
      ],
    },
  };

  const nodes = [
    // CH.1
    {
      id: 'c1', ch: 1, kind: 'note', pos: p.c1, label: '피 묻은 당직 일지 조사', title: '당직 일지 · 04:04',
      text: `당직자 메모 마지막 줄이 붉게 번져 있다. "04:04 정각, 전 부서장 호출 불응. 엘리베이터 정지. 1층 로비 봉쇄 코드 앞자리는 사건 시각 그대로 [04]. 뒷자리는 관리실 녹음기에 남김."`,
      script: [
        ['당직 일지', '03:58 — 지하 2층에서 노크 소리가 올라온다. 도면엔 지하 2층이 없는데.'],
        ['당직 일지', '04:04 — 모든 부서장님이 한순간에 사라졌다. 봉쇄 코드 앞자리는 [04].'],
      ],
      say: ['내면', '봉쇄 코드 앞 두 자리는 [04]… 관리실에 남겨진 녹음기를 찾아보자.'],
    },
    {
      id: 'c2', ch: 1, kind: 'tape', pos: p.c2, label: '카세트 녹음기 #1 재생', title: '카세트 #1 · 2019.04.04',
      text: `지지직거리는 테이프 속에서 숨 가쁜 여성의 목소리가 들린다. "…전기가 끊겼어요… 봉쇄 코드 뒷 두 자리는 [${n2}]… 제발 누가 와주세요…"`,
      script: [
        ['이서연 (녹음)', '"치직— 여기는 제0기 신입사원 이서연입니다. 야근 중에 전원이 나갔어요."'],
        ['이서연 (녹음)', '"1층 봉쇄 해제 뒷번호는 [' + n2 + ']번이에요… 그런데 아무도 대답을 안 해요…"'],
      ],
      say: ['이서연 (녹음)', `…봉쇄 코드 뒷자리는 [${n2}]… 합치면 [${code1}]이야. 로비 단말기로 가자.`],
    },
    {
      id: 'p1', ch: 1, kind: 'lock', pos: p.p1, puzzle: 'keypad1', code: code1, need: ['c1', 'c2'],
      label: '1F 로비 봉쇄 단말기 조작', title: '1F 내부 봉쇄 보안 단말기',
      hint: '당직 일지의 앞 두 자리(04) + 관리실 카세트 #1의 뒷 두 자리를 입력하세요.',
      reward: '1F 봉쇄 해제 카드',
    },

    // CH.2
    {
      id: 'c3', ch: 2, kind: 'note', pos: p.c3, label: '찢긴 2019년 야근 대장 조사', title: '2019.04.04 야근 승인서',
      text: `붉은 펜으로 난도질된 결재 서류. "제0기 전산 이관 작업: 이서연(SC-00-0404)". 하단 여백에 급히 적힌 숫자: [첫 번째: ${d1}] [두 번째: ${d2}].`,
      script: [
        ['야근 승인서', '2019년 4월 4일 심야 서버 이관 작업 — 단독 투입: 제0기 이서연.'],
        ['붉은 메모', '상부 지시: 본 문서 및 관련 출입 기록 전량 파기. 금고 앞번호 [' + d1 + '], [' + d2 + '].'],
      ],
      say: ['내면', `금고 앞 두 자리는 [${d1}], [${d2}]… 회사가 일부러 기록을 파기하려 했던 거야.`],
    },
    {
      id: 'c4', ch: 2, kind: 'tape', pos: p.c4, label: '카세트 녹음기 #2 재생', title: '카세트 #2 · 마지막 교신',
      text: `테이프에서 날카로운 긁힘 소리가 난다. "…부서장님? 문 밖에 계시죠…? 왜 안 열어주세요…? 보안 금고 마지막 숫자는 [${d3}]…"`,
      script: [
        ['이서연 (녹음)', '"…밖에 누구 계시죠? 발소리 들렸어요! 여기 아직 사람 있어요!"'],
        ['미상의 목소리', '"…서버실 화재 번지기 전에 격벽 닫아. 0기 명단은 오늘부로 없는 걸로 한다."'],
        ['이서연 (녹음)', '"안 돼요! 금고 마지막 번호는 [' + d3 + ']… 누가 이 테이프를 들으면…"'],
      ],
      say: ['내면', `금고 마지막 숫자는 [${d3}]. 세 자리 [${code2}]로 보안 금고를 열 수 있어…!`],
      scare: true,
    },
    {
      id: 'p2', ch: 2, kind: 'lock', pos: p.p2, puzzle: 'keypad2', code: code2, need: ['c3', 'c4'],
      label: '보안 금고 열기', title: '3자리 기밀 보안 금고',
      hint: '야근 승인서(첫째·둘째 자리)와 카세트 #2(셋째 자리)를 순서대로 입력하세요.',
      reward: '지워진 출입 로그 USB',
    },

    // CH.3
    {
      id: 'c5', ch: 3, kind: 'note', pos: p.c5, label: '거울 앞 깨진 사원증 조사', title: '깨진 제0기 사원증 케이스',
      text: `거울 아래 떨어져 있던 사원증. 사진 부분이 손톱으로 깊게 긁혀 있고 뒷면에 쓰여 있다. "거울은 진짜 모습을 기억한다. 회사는 나를 0기로 지웠지만."`,
      script: [
        ['사원증 뒷면', '소속: 제0기 기록전산팀 · 사번: SC-00-0404 · 성명: 이서연.'],
        ['손톱 자국', '입사일 2019.01.02 / 퇴사일 — 기록 없음.'],
      ],
      say: ['이서연', '…내 얼굴이 어떻게 생겼었는지… 이젠 나도 기억이 안 나…'],
      scare: true,
    },
    {
      id: 'c6', ch: 3, kind: 'note', pos: p.c6, label: '보안실 릴레이 배선표 조사', title: '3색 서고 릴레이 배선표',
      text: `기름때가 묻은 회로 도면. "기록관리실 철문 잠금 해제 릴레이 투입 순서: [${fTxt1}]. 순서가 틀리면 경보가 울리며 잔류자가 몰려옴."`,
      script: [
        ['회로 점검표', '기록실 비상 잠금 해제 순서: ' + fTxt1 + '.'],
        ['주의', '오투입 시 과전류 스파크 및 위치 노출.'],
      ],
      say: ['내면', `릴레이 투입 순서는 [${fTxt1}]. 서고 단말기로 가서 회로를 복구하자.`],
    },
    {
      id: 'p3', ch: 3, kind: 'panel', pos: p.p3, puzzle: 'fuses1', seq: fuses, need: ['c5', 'c6'],
      label: '서고 릴레이 단말기 조작', title: '3색 서고 릴레이 회로',
      hint: '보안실 배선표에 적힌 순서대로 3색 릴레이를 정확히 투입하세요.',
      reward: '제0기 서고 마스터키',
    },

    // CH.4
    {
      id: 'c7', ch: 4, kind: 'note', pos: p.c7, label: '봉인된 0기 인사파일 조사', title: '봉인 문서 · 제0기 폐기 보고',
      text: `검은 먹으로 절반이 지워진 기밀 보고서. "2019.04.04 지하 2층(B2) 격리 폐쇄. 복호화 앞번호 [${code4.slice(0, 2)}], 사건 분(分) [04]."`,
      script: [
        ['기밀 보고서', '사건번호 2019-0404: 지하 2층 전산실 봉쇄 결정 및 건축 도면 영구 삭제.'],
        ['기밀 보고서', '잔류 인원 SC-00-0404 처리: "전산상 미입사 처리". 복호화 키 [' + code4 + '].'],
      ],
      say: ['내면', `지하 2층 자체를 도면에서 없애 버렸어… 복호화 코드는 [${code4}]다.`],
    },
    {
      id: 'c8', ch: 4, kind: 'tape', pos: p.c8, label: '카세트 녹음기 #3 재생', title: '카세트 #3 · 끊어진 숨소리',
      text: `축축한 물방울 소리 뒤로 약한 숨소리가 들린다. "…지하 2층 관제실이에요… 비상 안테나만 복구하면 지하 문이 열린대요… 누가 꼭 내려와 줘요…"`,
      script: [
        ['이서연 (녹음)', '"…물소리가 계속 들려요. 춥고… 손전등 배터리가 다 닳았어요…"'],
        ['이서연 (녹음)', '"옥상 비상 중계기 전압만 맞추면 지하 2층 봉쇄가 풀린다고 적혀 있었어요… 제발…"'],
      ],
      say: ['내면', '복호화 단말기에 코드를 입력하고 지하 2층 봉쇄를 풀 방법을 찾자.'],
      scare: true,
    },
    {
      id: 'p4', ch: 4, kind: 'lock', pos: p.p4, puzzle: 'keypad4', code: code4, need: ['c7', 'c8'],
      label: '인사기록 복호화 단말기 조작', title: '0기 인사기록 복호화 단말기',
      hint: '봉인된 0기 인사파일에 기록된 4자리 복호화 코드를 입력하세요.',
      reward: 'B2 봉쇄 해제 좌표',
    },

    // CH.5
    {
      id: 'c9', ch: 5, kind: 'note', pos: p.c9, label: '비상 중계기 점검표 조사', title: '비상 송신 전압 점검표',
      text: `젖은 점검표에 굵게 밑줄이 쳐져 있다. "${v.hint} 4개 차단기 조합으로 정확히 ${v.target}V를 맞출 것."`,
      script: [
        ['시설 점검표', v.hint],
        ['시설 점검표', '송신 성공 시 1층 비상계단 하부 B2(제0기 폐쇄 지하동) 전자 빗장이 해제된다.'],
      ],
      say: ['내면', `목표 전압은 정확히 ${v.target}V! 비상 중계기 차단기를 맞추면 B2 문이 열린다.`],
    },
    {
      id: 'p5', ch: 5, kind: 'panel', pos: p.p5, puzzle: 'breakers', target: v.target, vals: v.vals, need: ['c9'],
      label: '비상 중계기 전압 차단기 조작', title: '비상 중계기 전압 배전함',
      hint: `차단기를 조합해 목표 전압 ${v.target}V를 정확히 맞추세요.`,
      reward: 'B2 지하 봉쇄 해제 권한',
    },

    // CH.6 — 공포 전용 맵 B2(제0기 폐쇄 지하 기록동)
    {
      id: 'c10', ch: 6, kind: 'note', pos: b2.c10, label: '격리 서고의 출근부 조사', title: 'B2 마지막 출근부',
      text: `곰팡이가 핀 2019년 출근부. 같은 날짜가 수십 장에 걸쳐 반복해서 적혀 있다. "2019.04.04 — 출근. 퇴근란 비어 있음. 서고 철문 코드 앞자리 [04], 뒷자리 [${code6.slice(2)}]."`,
      script: [
        ['B2 출근부', '4월 4일. 퇴근하지 못했다. 4월 4일. 아직 어둡다. 4월 4일. 아무도 오지 않는다.'],
        ['B2 출근부', '서고 구역 봉쇄 코드: [' + code6 + '].'],
      ],
      say: ['내면', `여기 갇혀서 매일 4월 4일을 적고 있었어… 서고 단말기 코드는 [${code6}]다.`],
    },
    {
      id: 'c11', ch: 6, kind: 'tape', pos: b2.c11, label: '카세트 녹음기 #4 재생', title: '카세트 #4 · 숙직실의 마지막 기록',
      text: `떨리는 목소리가 이어진다. "…발전기 퓨즈 두 개가 끊어졌어요… 하나는 침수 서버실 안쪽, 하나는 숙직실 작업대 위에 예비품이 있어요… 배선 순서는 [${fTxt2}]…"`,
      script: [
        ['이서연 (녹음)', '"…여긴 이제 산소가 부족한 것 같아요. 관제실 컴퓨터만 켜면 내 퇴근 기록을 찍을 수 있는데…"'],
        ['이서연 (녹음)', '"침수 서버실과 숙직실 작업대에 고압 퓨즈가 있어요. 발전실 순서는 ' + fTxt2 + '…"'],
      ],
      say: ['이서연 (녹음)', `…서고 단말기([${code6}])를 열면 발전실 구역으로 갈 수 있어…`],
      scare: true,
    },
    {
      id: 'p6', ch: 6, kind: 'lock', pos: b2.p6, puzzle: 'keypad6', code: code6, need: ['c10', 'c11'],
      label: 'B2 서고 구역 단말기 조작', title: 'B2 발전실 구역 봉쇄 단말기',
      hint: 'B2 마지막 출근부에 적힌 4자리 코드(04 + 뒷 두 자리)를 입력하세요.',
      reward: 'B2 비상 발전실 열쇠',
    },

    // CH.7 — B2 퓨즈 회수 & 지하 추격전
    {
      id: 'c12', ch: 7, kind: 'fuse', pos: b2.c12, label: '고압 퓨즈 A 회수', title: '산업용 고압 퓨즈 A (서버실)',
      text: `침수된 서버랙 사이 바닥에서 묵직한 유리·황동 고압 퓨즈를 회수했다. 등 뒤 어둠 속에서 젖은 발소리가 빨라진다…!`,
      script: [
        ['획득', '침수 서버실에서 [고압 퓨즈 A]를 회수했다.'],
        ['내면', '등 뒤에서 소리가 가까워진다…! 숙직실 작업대의 두 번째 퓨즈도 빨리 챙기자!'],
      ],
      say: ['내면', '고압 퓨즈 A 확보! 이제 숙직실 작업대의 고압 퓨즈 B를 찾자.'],
      scare: true,
    },
    {
      id: 'c13', ch: 7, kind: 'fuse', pos: b2.c13, label: '고압 퓨즈 B 회수', title: '산업용 고압 퓨즈 B (숙직실)',
      text: `숙직실 작업대 위에서 예비 고압 퓨즈 B를 챙겼다. 옆에 붉게 휘갈겨진 배선 순서: [${fTxt2}].`,
      script: [
        ['획득', '숙직실 작업대에서 [고압 퓨즈 B]를 회수했다.'],
        ['메모', '발전실 3색 고압 퓨즈 투입 순서: ' + fTxt2 + '.'],
      ],
      say: ['내면', `퓨즈 2개 모두 확보했다! 비상 발전실 패널에 [${fTxt2}] 순서로 꽂아 전력을 올리자!`],
    },
    {
      id: 'p7', ch: 7, kind: 'panel', pos: b2.p7, puzzle: 'fuses2', seq: fuses2, need: ['c12', 'c13'],
      label: 'B2 비상 발전실 고압 패널 복구', title: 'B2 비상 발전실 고압 퓨즈 패널',
      hint: '카세트 #4와 숙직실 메모에 적힌 순서대로 3색 퓨즈를 투입하세요.',
      reward: '04:04 관제실 주전원',
    },

    // CH.8 — 최종 결말 (B2 04:04 관제실)
    {
      id: 'p8', ch: 8, kind: 'gate', pos: b2.p8, puzzle: 'ending', need: [],
      label: '04:04 관제실 최종 봉인 콘솔 조작', title: 'SC-00-0404 최종 봉인 콘솔',
      hint: '제0기 사원 이서연의 기록과 봉쇄의 운명을 결정하세요.',
    },

    // 숨겨진 제0기 비밀 일기 4장 (4장 모두 모으면 TRUE ENDING 해금!)
    {
      id: 'sec1', ch: 0, secret: true, kind: 'secret', pos: p.sec1, label: '제0기 비밀 일기 #1 읽기', title: '비밀 일기 #1 · 첫 출근의 기억',
      text: `"2019년 1월 2일. 드디어 사장컴퍼니에 입사했다. 0기라는 이름이 조금 낯설었지만, 밤늦게까지 일해도 보람찼다. 언젠가 내 이름도 정식 사원 명부에 오르겠지."`,
      say: ['비밀 일기 #1', '…이서연도 우리와 똑같이 설레는 마음으로 첫 출근을 했던 사원이었어.'],
    },
    {
      id: 'sec2', ch: 0, secret: true, kind: 'secret', pos: p.sec2, label: '제0기 비밀 일기 #2 읽기', title: '비밀 일기 #2 · 사라진 층',
      text: `"2019년 3월 29일. 이상하다. 오늘 새 사옥 안내도에서 우리가 일하는 지하 2층이 통째로 빠져 있었다. 물어보니 '임시 공간이라 그렇다'고만 했다."`,
      say: ['비밀 일기 #2', '…회사는 처음부터 지하 2층의 존재를 숨기고 있었던 건가.'],
    },
    {
      id: 'sec3', ch: 0, secret: true, kind: 'secret', pos: p.sec3, label: '제0기 비밀 일기 #3 읽기', title: '비밀 일기 #3 · 4월 4일 새벽',
      text: `"2019년 4월 4일 04:02. 서버실에서 연기가 난다. 대피하려는데 비상계단 철문이 밖에서 잠겼다. 인터폰 너머로 '외부에 알려지면 안 된다'는 목소리가 들렸다."`,
      say: ['비밀 일기 #3', '…사고가 아니었어. 은폐를 위해 문을 잠가 버린 거야…!'],
    },
    {
      id: 'sec4', ch: 0, secret: true, kind: 'secret', pos: b2.sec4, label: '제0기 비밀 일기 #4 읽기', title: '비밀 일기 #4 · 마지막 소원',
      text: `"04:04. 난 누군가를 해치고 싶지 않아. 그저 내 사원증에 '퇴근' 도장 하나만 찍어 줘. 그리고 세상에 내 이름, 이서연이 여기 있었다고 전해 줘."`,
      say: ['이서연', '…그것만 기억해 준다면… 이제 나도 편히 퇴근할 수 있을 것 같아…'],
    },

    // 비상용 전술 배터리 팩 6개 (바닥/책상 밀착)
    { id: 'bat1', ch: 0, battery: true, kind: 'battery', pos: p.bat1, label: '비상 배터리 팩 회수', title: '비상 배터리 팩' },
    { id: 'bat2', ch: 0, battery: true, kind: 'battery', pos: p.bat2, label: '비상 배터리 팩 회수', title: '비상 배터리 팩' },
    { id: 'bat3', ch: 0, battery: true, kind: 'battery', pos: p.bat3, label: '비상 배터리 팩 회수', title: '비상 배터리 팩' },
    { id: 'bat4', ch: 0, battery: true, kind: 'battery', pos: p.bat4, label: '비상 배터리 팩 회수', title: '비상 배터리 팩' },
    { id: 'bat5', ch: 0, battery: true, kind: 'battery', pos: b2.bat5, label: '비상 배터리 팩 회수', title: '비상 배터리 팩' },
    { id: 'bat6', ch: 0, battery: true, kind: 'battery', pos: b2.bat6, label: '비상 배터리 팩 회수', title: '비상 배터리 팩' },
  ];

  return { full, seed, goals, nodes };
}

function fmtTime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createEscape(c) {
  const { h, me, net } = c;
  const horror = () => c.G.horror;

  let active = false;
  let coop = false;
  let hard = false;
  let wantHard = false;
  let scen = null;
  let ch = 1;
  let startAt = 0;
  let encounters = 0;
  let members = [];
  let coopLive = { live: false };
  const trappedMap = new Map(); // id -> { id, name, floor, until }
  let trappedUntil = 0;
  let leverCd = 0;
  const found = new Set();
  const secrets = new Set();
  const batsUsed = new Set();
  const inv = [];
  const props = new Map(); // id -> { node, mesh, x, y, z }
  const mirrorsDone = new Set();
  let floor = '';
  let pane = null;
  let stalker = null;
  let cleared = null;
  let beaconLight = null, beaconPool = null, beaconNodeId = null, cueT = 2.5, introEl = null;

  function clearBeacon() {
    if (beaconLight) { beaconLight.parent?.remove(beaconLight); beaconLight = null; }
    if (beaconPool) {
      beaconPool.parent?.remove(beaconPool);
      beaconPool.geometry?.dispose();
      beaconPool.material?.dispose();
      beaconPool = null;
    }
    beaconNodeId = null;
  }

  function clearProps() {
    clearBeacon();
    for (const e of props.values()) {
      c.scene.remove(e.mesh);
      disposeHorrorProp(e.mesh);
    }
    props.clear();
  }

  // 지금 층에서 가장 먼저 가야 할 목표 소품(미발견 단서 → 퍼즐)을 고르고 붉은 비상등 공포 기운을 건다
  function syncBeacon() {
    clearBeacon();
    if (!active || !scen || !props.size) return;
    const chClue = [...props.values()].find((e) => !e.node.secret && !e.node.battery && !e.node.puzzle && e.node.ch === ch);
    const chPuzzle = [...props.values()].find((e) => e.node.puzzle && e.node.ch === ch);
    const target = chClue || chPuzzle;
    if (!target) return;
    beaconNodeId = target.node.id;
    beaconLight = new THREE.PointLight('#e01a28', 2.4, 11.5, 1.65);
    beaconLight.position.set(target.x, target.y + 1.15, target.z);
    c.scene.add(beaconLight);

    const geo = new THREE.RingGeometry(0.18, 0.44, 24);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xb81420, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false });
    beaconPool = new THREE.Mesh(geo, mat);
    beaconPool.position.set(target.x, target.y + 0.025, target.z);
    c.scene.add(beaconPool);
  }

  // 현재 챕터에서 확보한 핵심 암호/배선만 1초 만에 읽히게 요약
  function codeHint(forCh = ch) {
    if (!scen) return '';
    const sd = scen.seed;
    if (forCh === 1) return `1F 코드: ${found.has('c1') ? '04' : '??'}${found.has('c2') ? sd.n2 : '??'}`;
    if (forCh === 2) return `금고: ${found.has('c3') ? `${sd.d1}·${sd.d2}` : '?·?'}·${found.has('c4') ? sd.d3 : '?'}`;
    if (forCh === 3) return found.has('c6') ? `릴레이: ${sd.fuses.map((k) => k.toUpperCase()).join(' → ')}` : '릴레이 순서 미확인';
    if (forCh === 4) return found.has('c7') ? `복호화: ${sd.code4}` : '복호화 코드 미확인';
    if (forCh === 5) return found.has('c9') ? `목표 전압: ${(VOLTS[sd.voltIdx] || VOLTS[0]).target}V` : '전압 미확인';
    if (forCh === 6) return found.has('c10') ? `B2 코드: ${sd.code6}` : 'B2 코드 미확인';
    if (forCh === 7) return `퓨즈 ${found.has('c12') ? 'A✓' : 'A?'}/${found.has('c13') ? 'B✓' : 'B?'}${found.has('c11') || found.has('c13') ? ` · ${sd.fuses2.map((k) => k.toUpperCase()).join('→')}` : ''}`;
    if (forCh === 8) return `비밀 일기 ${secrets.size}/4`;
    return '';
  }

  // 풀스크린 시네마틱 공포 인트로 (스토리 방향 + 환경 단서 안내, 언제든 건너뛰기 가능)
  function playIntro(onDone) {
    introEl?.remove();
    let ended = false;
    const timers = [];
    const finish = () => {
      if (ended) return;
      ended = true;
      for (const t of timers) clearTimeout(t);
      removeEventListener('keydown', onKey, true);
      introEl?.classList.add('out');
      const el = introEl;
      introEl = null;
      setTimeout(() => el?.remove(), 420);
      onDone?.();
    };
    const onKey = (e) => {
      if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        finish();
      }
    };
    addEventListener('keydown', onKey, true);

    const stage = h('div', { className: 'hrIntroStage' });
    const skip = h('button', { type: 'button', className: 'hrIntroSkip', textContent: '건너뛰기 ▸', onclick: finish });
    introEl = h('div', { id: 'hrIntro', role: 'dialog', 'aria-label': '공포 스토리 인트로' }, stage, skip);
    document.body.append(introEl);

    const show = (kids) => {
      stage.classList.remove('in');
      void stage.offsetWidth;
      stage.replaceChildren(...kids);
      stage.classList.add('in');
    };

    // Scene 1: 04:03 → 04:04 정전
    c.audio.play('horror_bell', { gain: 0.72 });
    show([
      h('div', { className: 'hrInClock', textContent: '04:03' }),
      h('p', { className: 'hrInSub', textContent: '사장컴퍼니 심야 야근 중…' }),
    ]);
    timers.push(setTimeout(() => {
      c.audio.play('horror_flicker', { gain: 0.8 });
      const clk = stage.querySelector('.hrInClock');
      const sub = stage.querySelector('.hrInSub');
      if (clk) { clk.textContent = '04:04'; clk.classList.add('red'); }
      if (sub) sub.textContent = '전 구역 정전. 엘리베이터 정지. 모든 부서장이 사라졌다.';
    }, 1150));

    // Scene 2: 지워진 제0기 사원증
    timers.push(setTimeout(() => {
      c.audio.play('horror_static', { gain: 0.55 });
      show([
        h('div', { className: 'hrInCard' },
          h('em', { textContent: 'DELETED RECORD · 2019.04.04' }),
          h('strong', { textContent: 'SC-00-0404 · 이서연' }),
          h('span', { textContent: '소속: 제0기 기록전산팀 · 상태: [퇴근 기록 없음]' }),
        ),
        h('p', { className: 'hrInQuote', textContent: '"…나를 여기 가둔 채 퇴근해 버렸어…"' }),
      ]);
    }, 3100));

    // Scene 3: 명확한 스토리 방향 3단계
    timers.push(setTimeout(() => {
      show([
        h('em', { className: 'hrInEyebrow', textContent: 'STORY OBJECTIVE' }),
        h('h2', { className: 'hrInTitle', textContent: '제0기: 04:04의 사원들' }),
        h('div', { className: 'hrInFlow' },
          h('span', {}, h('b', { textContent: '1. 추적' }), h('small', { textContent: '1F~RF의 단서 확보' })),
          h('i', { textContent: '→' }),
          h('span', {}, h('b', { textContent: '2. 봉쇄 해제' }), h('small', { textContent: '지하 2층(B2) 진입' })),
          h('i', { textContent: '→' }),
          h('span', {}, h('b', { textContent: '3. 탈출' }), h('small', { textContent: '04:04의 진실 선택' })),
        ),
      ]);
    }, 6100));

    // Scene 4: 직관적 공포 유도 가이드
    timers.push(setTimeout(() => {
      c.audio.play('horror_bell', { gain: 0.5 });
      show([
        h('p', { className: 'hrInTip red', textContent: '붉은 불빛이 깜빡이고 소리가 새는 곳으로 가세요.' }),
        h('p', { className: 'hrInTip', textContent: '발소리가 들리면 F(손전등)를 끄고 숨으세요.' }),
      ]);
    }, 9000));

    timers.push(setTimeout(finish, 11400));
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
    for (let i = 0; i < scen.nodes.length; i++) {
      const node = scen.nodes[i];
      if (node.pos[0] !== floor) continue;
      if (node.secret) { if (secrets.has(node.id)) continue; }
      else if (node.battery) { if (batsUsed.has(node.id)) continue; }
      else {
        if (node.ch !== ch) continue;
        if (!node.puzzle && found.has(node.id)) continue;
      }
      const rawX = fl.X(node.pos[1]), rawZ = fl.Z(node.pos[2]);
      const [sx, sz] = S.snap(rawX, rawZ);
      const isStand = node.kind === 'lock' || node.kind === 'panel' || node.kind === 'gate';
      // 작은 소품은 근처 책상 위가 있으면 책상 위에, 아니면 바닥에 정확히 밀착 배치 (공중 부유 제로!)
      const base = Math.max(0, S.base(sx, sz));
      const topY = !isStand ? S.top(sx, sz, base + 1.25) : base;
      const py = !isStand && topY > base + 0.35 && topY < base + 1.15 ? topY : base;
      const mesh = buildHorrorProp(node.kind, i + 1);
      mesh.position.set(sx, py, sz);
      c.scene.add(mesh);
      props.set(node.id, { node, mesh, x: sx, y: py, z: sz });
    }
    syncBeacon();
  }

  function updateStatus() {
    if (!active || !scen) {
      c.status('escape', null);
      return;
    }
    const g = scen.goals[ch];
    const hint = codeHint();
    const where = g.floor === me.f ? '붉은 불빛을 따라가세요' : `${FLOOR_NAME[g.floor]}으로 이동`;
    c.status('escape', `${g.tag} · ${g.title}${coop ? ` (${members.length}인)` : ''}`, {
      sub: `${hint ? `${hint} · ` : ''}${where}`,
      hot: ch >= 5 || hard,
      go: { text: '상황판', run: openDossier },
    });
  }

  function spawnStalker() {
    if (!active || !c.fl() || !c.space()) return;
    const S = c.space();
    let best = null, bestD = 0;
    for (let i = 0; i < 18; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = me.f === 'B2' ? 9 + Math.random() * 5 : 11 + Math.random() * 6;
      const [sx, sz] = S.snap(me.pos.x + Math.cos(ang) * dist, me.pos.z + Math.sin(ang) * dist);
      const d = Math.hypot(sx - me.pos.x, sz - me.pos.z);
      if (d > bestD && d > 7.5) { bestD = d; best = [sx, sz]; }
    }
    if (!best) return;
    clearStalker();
    const b = new Billboard(c.scene);
    const img = makeStalkerFallback();
    b.image(img, img.height / 1.94);
    b.show(true);
    stalker = { b, x: best[0], z: best[1], cd: 0, hideT: 0, active: true, floor: me.f, hitCd: 0, stepT: 0.4 };
    horror()?.flicker(1.2);
    c.audio.play('horror_bell', { gain: 0.55 });
    horror()?.subtitle('경고', '어둠 속에서 젖은 발소리가 다가온다… F 키로 손전등을 끄고 숨을 죽여라!', 5200);
  }

  function applyRun({ seed, full, isCoop, isHard, initCh = 1, initFound = [], initSecrets = [], initInv = [], initEnc = 0, initStart = Date.now(), initMembers = [] }) {
    active = true;
    coop = isCoop;
    hard = isHard;
    scen = buildScenario(full, seed);
    ch = initCh;
    startAt = initStart;
    encounters = initEnc;
    members = initMembers;
    cleared = null;
    found.clear(); for (const x of initFound) found.add(x);
    secrets.clear(); for (const x of initSecrets) secrets.add(x);
    batsUsed.clear();
    inv.length = 0; for (const x of initInv) inv.push(x);
    mirrorsDone.clear();
    clearStalker();
    horror()?.setStory(true, { hard });
    horror()?.setAlert(ch >= 7 ? 0.8 : ch >= 5 ? 0.48 : ch >= 3 ? 0.2 : 0);
    pane?.close(true);
    pane = null;
    stand();
    updateStatus();
    const g = scen.goals[ch];
    if (initCh === 1 && !initFound.length) {
      playIntro(() => {
        if (!active) return;
        horror()?.chapterTitle(g.tag, g.title, g.goal);
        setTimeout(() => { if (active) horror()?.dialogue(g.intro); }, 1500);
      });
    } else {
      c.audio.play('horror_bell', { gain: 0.72 });
      horror()?.chapterTitle(g.tag, g.title, g.goal);
      setTimeout(() => { if (active) horror()?.dialogue(g.intro); }, 1400);
    }
  }

  function startSolo() {
    if (!me.prof) return;
    applyRun({
      seed: makeSeed(),
      full: canEnter(me.prof.rank, '2F'),
      isCoop: false,
      isHard: wantHard,
      initMembers: [{ id: me.id, name: me.prof.name }],
    });
  }

  function startCoop() {
    if (!me.prof || net.solo) return startSolo();
    if (!net.live) return c.toast('서버와 연결 중이에요. 잠시 후 다시 눌러 주세요.', 2800);
    net.send({ t: 'esc', k: 'start', hard: wantHard, full: canEnter(me.prof.rank, '2F') });
  }

  function joinCoop() {
    if (!me.prof || net.solo) return;
    if (!net.live) return c.toast('서버와 연결 중이에요. 잠시 후 다시 눌러 주세요.', 2800);
    net.send({ t: 'esc', k: 'join' });
  }

  function stopRun(keepTheme = false) {
    if (coop && !net.solo) net.send({ t: 'esc', k: 'leave' });
    active = false;
    coop = false;
    scen = null;
    clearProps();
    clearStalker();
    c.status('escape', null);
    horror()?.setAlert(0);
    horror()?.setStory(false);
    if (keepTheme) c.G.setSetting('theme', 'horror');
    else if (c.G.settings?.theme === 'horror' || horror()?.themeOn) c.G.setSetting('theme', 'auto');
    pane?.close(true);
    pane = null;
  }

  function onChapterUp(nextCh, item, msg, alert, by = null) {
    if (item) for (const it of [].concat(item)) if (!inv.includes(it)) inv.push(it);
    ch = nextCh;
    horror()?.setAlert(alert);
    horror()?.calm(22);
    horror()?.charge(20);
    c.G.fired?.('horror:step');
    c.audio.play('horror_unlock', { gain: 0.9 });
    if (pane && !pane.el.querySelector('.hrRank')) { pane.close(true); pane = null; }
    stand();
    updateStatus();
    const g = scen?.goals[ch];
    if (g) {
      horror()?.chapterTitle(g.tag, g.title, by ? `[협동 · ${by}] ${msg}` : g.goal);
      setTimeout(() => { if (active && ch === nextCh) horror()?.dialogue(g.intro); }, 1800);
    }
    if (ch === 4 || ch === 7) {
      c.audio.play('horror_alarm', { gain: 0.65 });
      setTimeout(() => { if (active && ch === nextCh) spawnStalker(); }, 3200);
    }
  }

  function computeRank(elapsed, ending) {
    const min = elapsed / 60000;
    if (ending === 'bad') return 'C';
    if (ending === 'true' && hard && encounters === 0 && min <= 18) return 'S+';
    if (ending === 'true' && min <= 25) return 'S';
    if (ending === 'sac' && encounters <= 2) return 'S';
    if (encounters <= 1 && min <= 20) return 'A';
    return 'B';
  }

  function finishRun(ending, serverRes = null) {
    const elapsed = serverRes?.elapsed ?? (Date.now() - startAt);
    const enc = serverRes?.enc ?? encounters;
    const clueN = serverRes?.clues ?? found.size;
    const secN = serverRes?.secrets ?? secrets.size;
    const rank = computeRank(elapsed, ending);
    cleared = { ending, elapsed, encounters: enc, clues: clueN, secrets: secN, rank, members: serverRes?.members || members };

    active = false;
    coop = false;
    scen = null;
    clearProps();
    clearStalker();
    c.status('escape', null);
    horror()?.setAlert(0);

    if (ending === 'bad') {
      horror()?.jumpscare('face', { force: true, dur: 0.78 });
      horror()?.dialogue([
        ['???', '강제로 문을 열었지만… 거울에 비친 내 사원증 번호가 SC-00-0404로 바뀌어 있다.', 5000],
        ['이서연', '…고마워. 이제 네가 여기 남아 주는 거구나…', 5200],
      ]);
      setTimeout(() => openEnding(), 1100);
    } else if (ending === 'true') {
      c.audio.play('horror_unlock', { gain: 1 });
      horror()?.setStory(false);
      horror()?.dialogue([
        ['이서연 (SC-00-0404)', '…내 이름과 기록을 전부 되찾아 줬구나. 8년 만의 첫 퇴근이야.', 4800],
        ['비상 방송', 'SC-00-0404 이서연 사원 — 정상 퇴근 처리 완료. 전 층 봉쇄가 해제됩니다.', 5200],
      ]);
      openEnding();
    } else if (ending === 'sac') {
      c.audio.play('horror_bell', { gain: 0.85 });
      horror()?.setStory(false);
      horror()?.dialogue([
        ['내면', '안쪽에서 봉쇄 레버를 당겼다. 1층 문이 열리고 동료들이 빠져나가는 소리가 들린다…', 5000],
        ['이서연', '…혼자 두지 않아 줘서 고마워. 이제 어둠이 덜 무서울 것 같아.', 5000],
      ]);
      openEnding();
    } else {
      c.audio.play('horror_unlock', { gain: 0.9 });
      horror()?.setStory(false);
      horror()?.dialogue([
        ['비상 방송', 'SC-00-0404 퇴근 기록 승인. 사옥 주전원이 복구되었습니다.', 5000],
      ]);
      openEnding();
    }
  }

  function handleServer(m) {
    coopLive = m.live ? { live: true, n: m.n, ch: m.ch, hard: m.hard, members: m.members || [] } : { live: false };
    if (m.err) { c.toast(m.err, 3200); return; }

    if (m.ev === 'finish') {
      if (active || coop) finishRun(m.ending, m);
      return;
    }
    if (!m.live) {
      if (coop) {
        active = false; coop = false; scen = null;
        clearProps(); clearStalker();
        c.status('escape', null); horror()?.setAlert(0); horror()?.setStory(false);
        pane?.close(true); pane = null;
      }
      return;
    }

    if (m.mine) {
      members = m.members || [];
      if (!active || !coop) {
        applyRun({
          seed: m.seed, full: m.full, isCoop: true, isHard: m.hard,
          initCh: m.ch, initFound: m.found || [], initSecrets: m.secrets || [],
          initInv: m.inv || [], initEnc: m.enc || 0, initStart: m.startAt || Date.now(),
          initMembers: members,
        });
      } else {
        if (m.found) for (const x of m.found) found.add(x);
        if (m.secrets) for (const x of m.secrets) secrets.add(x);
        if (m.inv) { inv.length = 0; for (const x of m.inv) inv.push(x); }
        if (typeof m.enc === 'number') encounters = m.enc;
        trappedMap.clear();
        if (Array.isArray(m.trapped)) for (const t of m.trapped) trappedMap.set(t.id, t);
        if (!trappedMap.has(me.id)) trappedUntil = 0;
        if (m.ev === 'clue' && m.by && m.by !== me.prof?.name) {
          c.audio.play('paper', { gain: 0.65 });
          horror()?.subtitle('협동 무전', `${m.by} 사원이 단서를 확보했습니다. 사건 수첩에 기록됨.`, 3600);
          stand();
        } else if (m.ev === 'secret' && m.by && m.by !== me.prof?.name) {
          c.audio.play('horror_bell', { gain: 0.6 });
          horror()?.subtitle('협동 무전', `${m.by} 사원이 [제0기 비밀 일기]를 발견했습니다! (${secrets.size}/4)`, 4200);
          stand();
        } else if (m.ev === 'solve' && m.ch > ch) {
          const alert = m.ch >= 7 ? 0.8 : m.ch >= 5 ? 0.48 : m.ch >= 3 ? 0.2 : 0;
          onChapterUp(m.ch, null, `CH.${m.ch} 단계가 열렸습니다!`, alert, m.by);
        } else if (m.ev === 'trap') {
          if (m.victim === me.id) {
            trappedUntil = m.until || (Date.now() + 14_000);
          } else {
            c.audio.play('horror_alarm', { gain: 0.65 });
            horror()?.subtitle('🚨 긴급 구조 요청', `${m.by} 사원이 ${FLOOR_NAME[m.floor] || m.floor}에서 어둠에 붙잡혔습니다! 다가가 손전등으로 비춰 구하세요!`, 5500);
          }
        } else if (m.ev === 'rescue') {
          if (m.victim === me.id) {
            trappedUntil = 0;
            horror()?.calm(40);
            horror()?.charge(30);
            c.audio.play('horror_unlock', { gain: 0.9 });
            horror()?.subtitle('🔦 구조됨!', `${m.by} 사원의 손전등 불빛이 어둠을 흩어 구출해 주었습니다!`, 4600);
          } else {
            c.audio.play('horror_unlock', { gain: 0.7 });
            horror()?.subtitle('🔦 협동 구조 성공', `${m.by} 사원이 ${m.victimName} 사원을 구출했습니다!`, 4200);
          }
          if (m.by === me.prof?.name) c.G.fired?.('horror:step');
        } else if (m.ev === 'lever') {
          horror()?.charge(25);
          horror()?.calm(20);
          c.audio.play('switch', { gain: 0.75 });
          horror()?.subtitle('⚡ 협동 비상 전력', `${m.by} 사원이 비상 레버를 당겨 팀 전원 손전등 배터리를 +25% 충전했습니다!`, 4200);
        } else if (m.ev === 'enc' && m.by !== me.prof?.name) {
          horror()?.subtitle('협동 경보', `${m.by} 사원이 ${FLOOR_NAME[m.floor] || m.floor}에서 잔류자와 조우했습니다!`, 4200);
          c.audio.play('horror_stinger', { gain: 0.55 });
        } else if (m.ev === 'ping' && m.by !== me.prof?.name) {
          c.audio.play('horror_static', { gain: 0.45 });
          horror()?.subtitle('📡 무전기', `${m.by}: "${FLOOR_NAME[m.floor] || m.floor} ${m.room || ''}에 있다. 합류해!"`, 4600);
        } else if (m.ev === 'join' && m.by !== me.prof?.name) {
          horror()?.subtitle('협동 합류', `${m.by} 사원이 심야 사옥 탈출에 합류했습니다.`, 3400);
        }
        updateStatus();
      }
    } else if (m.ev === 'start' && m.by !== me.prof?.name) {
      c.toast(`🕯️ ${m.by} 사원이 공포 협동 방탈출을 시작했어요! (B → 심야 사옥 탈출에서 합류)`, 5200);
    }
  }

  function recordClue(node) {
    if (node.secret) {
      if (!secrets.has(node.id)) {
        secrets.add(node.id);
        c.audio.play('horror_bell', { gain: 0.65 });
        horror()?.calm(14);
        if (coop && !net.solo) net.send({ t: 'esc', k: 'clue', id: node.id });
      }
    } else if (!found.has(node.id)) {
      found.add(node.id);
      if (coop && !net.solo) net.send({ t: 'esc', k: 'clue', id: node.id });
    }
    stand();
  }

  function solveChapter(expectedCh, reward, msg, alert) {
    if (coop && !net.solo) {
      net.send({ t: 'esc', k: 'solve', ch: expectedCh, items: reward ? [reward] : [] });
    } else {
      onChapterUp(expectedCh + 1, reward, msg, alert);
    }
  }

  function inspectNode(node) {
    if (!active || !scen) return;
    c.audio.play(node.puzzle ? 'ui_click' : node.kind === 'tape' ? 'horror_static' : node.kind === 'fuse' ? 'switch' : 'paper', { gain: 0.8 });

    if (node.battery) {
      batsUsed.add(node.id);
      horror()?.charge(55);
      c.audio.play('horror_unlock', { gain: 0.65 });
      horror()?.subtitle('보급품 회수', '비상용 전술 배터리 팩을 교체했다. (손전등 배터리 +55%)', 3400);
      stand();
      return;
    }

    if (!node.puzzle) {
      const first = node.secret ? !secrets.has(node.id) : !found.has(node.id);
      recordClue(node);
      updateStatus();
      if (node.say) horror()?.subtitle(node.say[0], node.say[1], 5200);
      else horror()?.subtitle(node.title, node.text, 5200);
      if (first) c.toast(`🔎 ${node.title} 확보 · ${codeHint()}`, 4200);
      if (first && node.scare) {
        setTimeout(() => {
          if (!active) return;
          if (Math.random() < 0.55) horror()?.jumpscare(node.kind === 'tape' ? 'static' : 'hands', { dur: 0.58 });
          else horror()?.scare('…누군가 바로 등 뒤에서 숨을 쉬고 있다…', { speaker: '???', blackout: 0.45, red: true, ms: 4200 });
          if (hard && !stalker && Math.random() < 0.55) spawnStalker();
        }, 700);
      }
      return;
    }

    const missing = (node.need || []).filter((id) => !found.has(id));
    if (node.puzzle === 'ending') return openEndingChoice();
    if (node.puzzle === 'keypad1' || node.puzzle === 'keypad2' || node.puzzle === 'keypad4' || node.puzzle === 'keypad6') return openKeypad(node, missing);
    if (node.puzzle === 'fuses1' || node.puzzle === 'fuses2') return openFuses(node, missing);
    if (node.puzzle === 'breakers') return openBreakers(node, missing);
  }

  function openKeypad(node, missing) {
    let val = '';
    const maxLen = node.code.length;
    const render = () => {
      if (!pane) return;
      pane.set(
        h('span', { className: 'hrBadge', textContent: `CHAPTER 0${node.ch} · 보안 단말기` }),
        h('div', { className: 'hrCard' },
          h('b', { textContent: codeHint(node.ch) }),
          h('small', { textContent: missing.length ? `붉은 불빛이 깜빡이는 단서 ${missing.length}곳을 먼저 찾으세요.` : '확보한 코드를 입력하세요.' }),
        ),
        h('div', { className: 'hrScreen', textContent: val.padEnd(maxLen, '·') }),
        h('div', { className: 'hrPad' },
          ...['1', '2', '3', '4', '5', '6', '7', '8', '9', '지움', '0', '확인'].map((k) => h('button', {
            type: 'button',
            className: k === '확인' ? 'go' : '',
            onclick: () => {
              c.audio.play('ui_click', { gain: 0.7 });
              if (k === '지움') { val = val.slice(0, -1); render(); return; }
              if (k === '확인') {
                if (val === node.code) {
                  const alert = node.ch >= 6 ? 0.72 : node.ch >= 4 ? 0.42 : 0.16;
                  solveChapter(node.ch, node.reward, `${node.title} 해제 완료!`, alert);
                } else {
                  c.audio.play('horror_alarm', { gain: 0.6 });
                  horror()?.flash(true, 340);
                  horror()?.addTrauma(0.45);
                  horror()?.subtitle('경고', '암호 불일치! 경보음이 어둠 속으로 울려 퍼졌다…', 3400);
                  val = '';
                  render();
                }
                return;
              }
              if (val.length < maxLen) { val += k; render(); }
            },
          }, k)),
        ),
      );
    };
    pane = c.pane({ key: 'escape', title: node.title, cls: 'plHorror', body: [], onClose: () => { pane = null; } });
    render();
  }

  function openFuses(node, missing) {
    let seq = [];
    const render = () => {
      if (!pane) return;
      pane.set(
        h('span', { className: 'hrBadge', textContent: `CHAPTER 0${node.ch} · 3색 퓨즈 회로` }),
        h('div', { className: 'hrCard' },
          h('b', { textContent: codeHint(node.ch) }),
          h('small', { textContent: missing.length ? `먼저 붉은 불빛이 있는 부품/단서를 찾으세요. (${missing.length}개 남음)` : '확보한 순서대로 투입하세요.' }),
        ),
        h('div', { className: 'hrFuseSeq' },
          ...[0, 1, 2].map((i) => h('div', { className: `hrSlot ${seq[i] || ''}`, textContent: seq[i] ? seq[i].toUpperCase() : String(i + 1) })),
        ),
        h('div', { className: 'hrFuses' },
          ...[['r', '적색 (R)'], ['b', '청색 (B)'], ['y', '황색 (Y)']].map(([k, name]) => h('button', {
            type: 'button',
            className: k,
            disabled: seq.includes(k) || (node.ch === 7 && missing.length > 0),
            onclick: () => {
              c.audio.play('switch', { gain: 0.9 });
              seq.push(k);
              if (seq.length === 3) {
                if (seq.join('') === node.seq.join('')) {
                  solveChapter(node.ch, node.reward, `${node.title} 복구 완료!`, node.ch === 7 ? 0.85 : 0.3);
                  return;
                }
                c.audio.play('horror_flicker', { gain: 0.95 });
                horror()?.flicker(1.1);
                horror()?.jumpscare('static', { dur: 0.52 });
                horror()?.subtitle('과전류', '회로 순서가 틀렸다! 스파크와 함께 암전이 덮친다…', 3600);
                seq = [];
              }
              render();
            },
          }, name)),
        ),
        h('div', { className: 'plBtns' }, h('button', { type: 'button', onclick: () => { seq = []; render(); } }, '순서 초기화')),
      );
    };
    pane = c.pane({ key: 'escape', title: node.title, cls: 'plHorror', body: [], onClose: () => { pane = null; } });
    render();
  }

  function openBreakers(node, missing) {
    const on = [false, false, false, false];
    const render = () => {
      if (!pane) return;
      const sum = node.vals.reduce((acc, v, i) => acc + (on[i] ? v : 0), 0);
      const ok = sum === node.target;
      pane.set(
        h('span', { className: 'hrBadge', textContent: 'CHAPTER 05 · 비상 송신기 배전함' }),
        h('div', { className: 'hrCard' },
          h('p', { textContent: node.hint }),
          missing.length ? h('small', { textContent: '점검표를 먼저 확인하면 목표 전압을 알 수 있습니다.' }) : h('small', { textContent: `목표 전압: ${node.target}V` }),
        ),
        h('div', { className: `hrVolt ${ok ? 'ok' : ''}` },
          h('span', { textContent: '현재 출력 전압' }),
          h('b', { textContent: `${sum} V` }),
        ),
        h('div', { className: 'hrBreakers' },
          ...node.vals.map((v, i) => h('button', {
            type: 'button',
            className: on[i] ? 'on' : '',
            onclick: () => {
              on[i] = !on[i];
              c.audio.play('switch', { gain: 0.9 });
              render();
            },
          }, h('b', { textContent: `${v}V` }), h('small', { textContent: on[i] ? 'ON' : 'OFF' }))),
        ),
        h('div', { className: 'plBtns' },
          h('button', {
            type: 'button',
            className: 'main',
            onclick: () => {
              if (sum === node.target) {
                solveChapter(5, node.reward, '지하 2층(B2) 봉쇄 해제 완료!', 0.62);
              } else {
                c.audio.play('horror_alarm', { gain: 0.65 });
                horror()?.flash(true, 320);
                horror()?.subtitle('전압 불일치', `현재 ${sum}V — 정확한 목표 전압을 맞춰야 지하 봉쇄가 풀린다.`, 3200);
              }
            },
          }, '지하 봉쇄 해제 신호 송신'),
        ),
      );
    };
    pane = c.pane({ key: 'escape', title: node.title, cls: 'plHorror', body: [], onClose: () => { pane = null; } });
    render();
  }

  function openEndingChoice() {
    const canTrue = secrets.size >= 4;
    const pick = (ending) => {
      if (coop && !net.solo) net.send({ t: 'esc', k: 'finish', ending });
      else finishRun(ending);
    };
    pane = c.pane({
      key: 'escape',
      title: 'FINAL · SC-00-0404 최종 콘솔',
      cls: 'plHorror',
      body: [
        h('span', { className: 'hrBadge', textContent: 'CHAPTER 08 · 마지막 선택' }),
        h('div', { className: 'hrScript' },
          h('p', {}, h('em', { textContent: '[이서연]' }), '"여기까지 내려와 줬구나… 내 기록이 지워진 날부터 시간은 계속 04:04에 멈춰 있었어."'),
          h('p', {}, h('em', { textContent: '[단말기]' }), `발견한 비밀 일기: ${secrets.size}/4장 · 잔류자 조우: ${encounters}회`),
        ),
        h('div', { className: 'hrChoice' },
          canTrue ? h('button', { type: 'button', className: 'true', onclick: () => pick('true') },
            h('b', { textContent: '★ [TRUE] 이서연의 기록·비밀 일기 4장 전면 복원 & 공표' }),
            h('small', { textContent: '지워진 제0기 사원의 이름을 되찾아 주고 사옥의 저주를 완전히 끝낸다.' }),
          ) : h('button', { type: 'button', disabled: true },
            h('b', { textContent: `🔒 [TRUE 잠김] 제0기 비밀 일기 ${secrets.size}/4장 수집 필요` }),
            h('small', { textContent: '1F·2F·RF·B2에 숨겨진 0기 비밀 일기 4장을 모두 찾으면 진엔딩이 열립니다.' }),
          ),
          h('button', { type: 'button', onclick: () => pick('normal') },
            h('b', { textContent: '[NORMAL] SC-00-0404 정상 퇴근 승인 후 지상 복귀' }),
            h('small', { textContent: '이서연의 마지막 퇴근 도장을 찍고 봉쇄를 해제해 지상으로 올라간다.' }),
          ),
          h('button', { type: 'button', onclick: () => pick('sac') },
            h('b', { textContent: '[SACRIFICE] 안쪽에서 수동 레버를 잡아 동료들을 먼저 대피시킨다' }),
            h('small', { textContent: '지하 2층에 남아 이서연의 마지막 밤을 지켜 준다.' }),
          ),
          h('button', { type: 'button', className: 'dark', onclick: () => pick('bad') },
            h('b', { textContent: '[DARK] 기록을 덮어쓰고 강제 비상 탈출' }),
            h('small', { textContent: '진실을 외면한 채 혼자서라도 문을 뜯고 도망친다…' }),
          ),
        ),
      ],
      onClose: () => { pane = null; },
    });
  }

  function openDossier() {
    const H = horror();
    const brightControl = () => {
      const cur = H?.brightness ?? c.G.settings?.horrorBright ?? 1;
      const out = h('output', { textContent: `${Math.round(cur * 100)}%` });
      const inp = h('input', {
        type: 'range',
        min: '0.5',
        max: '2',
        step: '0.05',
        value: String(cur),
        'aria-label': '공포 화면 밝기',
        oninput: () => { const v = +inp.value; out.textContent = `${Math.round(v * 100)}%`; c.G.setSetting('horrorBright', v); },
      });
      return h('label', { className: 'hrBright' }, h('span', { textContent: '☀ 공포 밝기' }), inp, out);
    };
    if (!active) {
      const themeOn = !!H?.themeOn;
      pane = c.pane({
        key: 'escape',
        title: '제0기: 04:04의 사원들',
        cls: 'plHorror',
        body: [
          h('span', { className: 'hrBadge', textContent: '8-CHAPTER K-HORROR + DEDICATED B2 MAP' }),
          !net.solo && coopLive?.live ? h('div', { className: 'hrCard coop' },
            h('b', { textContent: `🟢 협동 방탈출 진행 중 (${coopLive.n}명 · CH.${coopLive.ch}/8)` }),
            h('p', { textContent: `참가 사원: ${(coopLive.members || []).map((m) => m.name).join(', ') || '사원들'}` }),
            h('div', { className: 'plBtns' }, h('button', { type: 'button', className: 'main', onclick: joinCoop }, '협동 파티 합류')),
          ) : '',
          h('div', { className: 'hrCard goal' },
            h('b', { textContent: '《제0기: 04:04의 사원들》' }),
            h('p', { textContent: '정전된 사옥에서 붉은 불빛과 소리를 따라 제0기의 흔적을 추적하고, 봉쇄된 지하 2층(B2)에서 탈출하세요.' }),
            h('div', { className: 'hrMode' },
              h('button', { type: 'button', className: !wantHard ? 'on' : '', onclick: () => { wantHard = false; openDossier(); } }, '보통'),
              h('button', { type: 'button', className: wantHard ? 'on' : '', onclick: () => { wantHard = true; openDossier(); } }, '하드코어'),
            ),
          ),
          h('div', { className: 'plBtns' },
            !net.solo ? h('button', { type: 'button', className: 'main', onclick: startCoop }, '동료와 협동 시작') : '',
            h('button', { type: 'button', className: net.solo ? 'main' : '', onclick: startSolo }, '혼자 시작'),
            h('button', { type: 'button', onclick: () => { pane?.close(); playIntro(); } }, '인트로 보기'),
          ),
          h('div', { className: 'hrCard' },
            h('b', { textContent: 'B2 공포 맵 · 환경 설정' }),
            h('div', { className: 'plBtns' },
              h('button', {
                type: 'button',
                className: 'hrMapBtn',
                onclick: () => { pane?.close(); c.G.enterHorrorMap?.(); },
              }, me.f === 'B2' ? 'B2 중앙으로 이동' : '🚪 B2 폐쇄 지하동 바로 입장'),
            ),
            h('div', { className: 'hrMode three' },
              ...[['full', '점프스케어 강함'], ['mild', '약하게'], ['off', '끄기']].map(([m, n]) => h('button', {
                type: 'button',
                className: (H?.scareMode || 'full') === m ? 'on' : '',
                onclick: () => { H?.setScareMode(m); openDossier(); },
              }, n)),
            ),
            brightControl(),
            h('div', { className: 'plBtns' },
              h('button', {
                type: 'button',
                onclick: () => {
                  c.G.setSetting('theme', themeOn ? 'auto' : 'horror');
                  c.toast(themeOn ? '공포 테마를 끄고 일반 조명으로 돌아왔어요.' : '공포 테마를 켰어요. F 키로 손전등을 끄고 켤 수 있어요.', 3600);
                  openDossier();
                },
              }, themeOn ? '공포 분위기 끄기' : '공포 분위기만 켜기'),
              h('button', {
                type: 'button',
                onclick: () => {
                  const types = ['face', 'mirror', 'hands', 'static'];
                  const pick = types[(Math.random() * types.length) | 0];
                  if (!H?.active) { c.G.setSetting('theme', 'horror'); }
                  setTimeout(() => H?.jumpscare(pick, { force: true, dur: 0.72 }), 80);
                },
              }, '점프스케어 테스트'),
            ),
          ),
        ].filter(Boolean),
        onClose: () => { pane = null; },
      });
      return;
    }

    const g = scen.goals[ch];
    pane = c.pane({
      key: 'escape',
      title: `상황판 · ${g.tag}`,
      cls: 'plHorror',
      body: [
        coop ? h('div', { className: 'hrParty' }, ...members.map((m) => h('span', { textContent: m.name }))) : '',
        h('div', { className: 'hrCard goal' },
          h('b', { textContent: g.title }),
          h('p', { textContent: g.goal }),
          h('div', { className: 'hrCodeChip', textContent: codeHint() || '붉은 불빛이 깜빡이는 곳을 조사하세요' }),
          h('small', { textContent: `${FLOOR_NAME[g.floor]} · 비밀 일기 ${secrets.size}/4 · 손전등 F` }),
        ),
        ch >= 6 && me.f !== 'B2' ? h('div', { className: 'plBtns' },
          h('button', { type: 'button', className: 'hrMapBtn', onclick: () => { pane?.close(); c.G.enterHorrorMap?.(); } }, '🚪 B2 폐쇄 지하동으로 내려가기'),
        ) : '',
        brightControl(),
        h('div', { className: 'plBtns' }, ...[
          coop && !net.solo ? h('button', {
            type: 'button',
            onclick: () => {
              const rName = c.fl()?.roomAt(me.pos.x, me.pos.z)?.name || '';
              net.send({ t: 'esc', k: 'ping', floor: me.f, room: rName });
            },
          }, '📡 무전') : null,
          coop && !net.solo ? h('button', {
            type: 'button',
            disabled: leverCd > 0,
            onclick: () => {
              if (leverCd > 0) return;
              leverCd = 30;
              net.send({ t: 'esc', k: 'lever', floor: me.f });
              openDossier();
            },
          }, leverCd > 0 ? `⚡ 전력 (${Math.ceil(leverCd)}초)` : '⚡ 팀 배터리 +25%') : null,
          h('button', { type: 'button', onclick: () => { H?.toggleTorch(); openDossier(); } }, H?.torch ? '손전등 끄기' : '손전등 켜기'),
          h('button', { type: 'button', onclick: () => stopRun(false) }, '중단'),
        ].filter(Boolean)),
      ].filter(Boolean),
      onClose: () => { pane = null; },
    });
  }

  function openEnding() {
    if (!cleared) return;
    const META = {
      true: ['true', 'TRUE ENDING · 지워진 이름의 복원', '비밀 일기 4장과 0기 인사 기록이 모두 복원되며 제0기 사원 이서연(SC-00-0404)이 8년 만에 안식을 찾았습니다. 특별 칭호 [진실의 기록자]를 획득했습니다!'],
      sac: ['true', 'SACRIFICE ENDING · 봉쇄의 계승자', '지하 2층에 남아 수동 레버를 붙든 덕분에 동료들은 모두 무사히 사옥을 빠져나갔습니다. 어둠 속에서 이서연의 미소가 희미하게 번진다.'],
      normal: ['normal', 'NORMAL ENDING · 04:04 퇴근 완료', 'SC-00-0404의 퇴근 도장이 찍히며 사옥 봉쇄가 풀렸습니다. (비밀 일기 4장을 모두 모으면 진엔딩이 열립니다)'],
      bad: ['bad', 'DARK ENDING · 남겨진 자의 자리', '진실을 외면한 채 빠져나왔지만, 손에 들린 내 사원증 번호가 어느새 SC-00-0404로 덮어쓰여 있었다…'],
    };
    const [cls, title, desc] = META[cleared.ending] || META.normal;
    pane = c.pane({
      key: 'escape',
      title: '사건 보고서 · SC-00-0404',
      cls: 'plHorror',
      body: [
        h('div', { className: `hrRank ${cls}` },
          h('em', { textContent: cleared.rank }),
          h('b', { textContent: title }),
          h('p', { textContent: desc }),
        ),
        cleared.members?.length > 1 ? h('div', { className: 'hrParty' }, ...cleared.members.map((m) => h('span', { textContent: m.name }))) : '',
        h('div', { className: 'hrStats' },
          h('div', {}, h('span', { textContent: '클리어 시간' }), h('b', { textContent: fmtTime(cleared.elapsed) })),
          h('div', {}, h('span', { textContent: '기록 / 일기' }), h('b', { textContent: `${cleared.clues}/13 · ${cleared.secrets}/4` })),
          h('div', {}, h('span', { textContent: '잔류자 조우' }), h('b', { textContent: `${cleared.encounters}회` })),
        ),
        h('div', { className: 'plBtns' },
          h('button', { type: 'button', className: 'main', onclick: openDossier }, '다시 도전하기'),
          h('button', { type: 'button', onclick: () => { pane?.close(); if (c.G.settings?.theme === 'horror' || horror()?.active) c.G.setSetting('theme', 'auto'); } }, '일상으로 돌아가기'),
        ),
      ].filter(Boolean),
      onClose: () => { pane = null; },
    });
  }

  /* ── 거울 이상 현상 & 잔류자 AI ── */
  function checkMirror() {
    const curFl = c.fl();
    if (!active || !curFl || mirrorsDone.has(curFl.f)) return;
    const mp = MIRRORS[curFl.f];
    if (!mp) return;
    const mx = curFl.X(mp[0]), mz = curFl.Z(mp[1]);
    if (Math.hypot(mx - me.pos.x, mz - me.pos.z) < 2.5) {
      mirrorsDone.add(curFl.f);
      horror()?.scare('…거울 속 네 그림자가 반 박자 늦게 고개를 돌렸다…', { speaker: '거울 이상 현상', blackout: 0.45, red: false, ms: 4600, jump: 'mirror' });
      horror()?.hallucinate('거울 뒤를 보지 마');
    }
  }

  function updateStalker(dt) {
    if (!active) return;
    const canSpawn = (hard && ch >= 2) || ch >= 4 || me.f === 'B2';
    if (!stalker) {
      if (canSpawn && Math.random() < dt * (me.f === 'B2' ? 0.048 : hard ? 0.038 : 0.024)) spawnStalker();
      return;
    }
    if (stalker.floor !== me.f) { clearStalker(); return; }
    if (stalker.hitCd > 0) stalker.hitCd -= dt;

    const H = horror();
    const dx = me.pos.x - stalker.x, dz = me.pos.z - stalker.z;
    const dist = Math.hypot(dx, dz) || 0.01;
    const quiet = !H?.torch && !me.move;
    const speed = quiet ? 0.48 : (hard || me.f === 'B2' ? 2.15 : 1.72) + (H?.torch ? 0.34 : 0);

    if (quiet && dist > 3.2) {
      stalker.hideT += dt;
      if (stalker.hideT > 4.2) {
        H?.subtitle('안도', '…젖은 발소리가 어둠 속으로 멀어졌다…', 3400);
        H?.calm(12);
        clearStalker();
        return;
      }
    } else {
      stalker.hideT = Math.max(0, stalker.hideT - dt * 2);
      const nx = stalker.x + (dx / dist) * speed * dt;
      const nz = stalker.z + (dz / dist) * speed * dt;
      const [sx, sz] = c.space().snap(nx, nz);
      stalker.x = sx; stalker.z = sz;
      if ((stalker.stepT -= dt) <= 0) {
        stalker.stepT = Math.max(0.26, 0.72 - Math.max(0, 1 - dist / 14) * 0.4);
        c.audio.play('horror_stomp', { x: stalker.x, z: stalker.z, gain: Math.min(1, 0.25 + (1 - Math.min(1, dist / 16)) * 0.75) });
      }
    }

    const base = Math.max(0, c.space()?.base(stalker.x, stalker.z) || 0);
    const b = stalker.b;
    const liveImg = getStalkerImage();
    if (liveImg && b.img !== liveImg) b.image(liveImg, liveImg.height / 1.94);
    b.t += dt;
    b.u.uT.value = b.t;
    b.u.uSway.value = Math.sin(b.t * 4.2) * 0.04;
    b.u.tint.value.setRGB(...c.lightAt(stalker.x, stalker.z));
    b.place(stalker.x, base, stalker.z, c.camera.position.x, c.camera.position.z);

    const t = Math.max(0, Math.min(1, 1 - (dist - 1.4) / 13));
    H?.setTension(t);

    if (dist < 1.35 && stalker.hitCd <= 0) {
      stalker.hitCd = 6;
      if (coop && !net.solo && members.length >= 2) {
        trappedUntil = Date.now() + 14_000;
        net.send({ t: 'esc', k: 'trap', floor: me.f });
        H?.scare('…붙잡았다… 동료가 빛을 비춰 주지 않으면 영원히 여기 남는 거야…', { speaker: '이서연 (어둠 속박 · 14초)', blackout: 0.85, red: true, ms: 5500, jump: 'hands' });
        clearStalker();
      } else {
        encounters++;
        if (coop && !net.solo) net.send({ t: 'esc', k: 'enc', floor: me.f });
        H?.scare('…찾았다. 이제 나랑 같이 남는 거야…', { speaker: '이서연 (SC-00-0404)', blackout: 1.0, red: true, ms: 5000, jump: 'face' });
        H?.hallucinate('뒤돌아보지 마');
        clearStalker();
      }
    }
  }

  net.on('esc', handleServer);

  return {
    items: [{
      id: 'escape',
      icon: 'horror',
      n: '제0기: 04:04의 사원들',
      d: () => {
        if (active) return `진행 중 · CH.${ch}/8${coop ? ` (협동 ${members.length}명)` : ''}`;
        if (!net.solo && coopLive?.live) return `🟢 협동 진행 중 (${coopLive.n}명 · CH.${coopLive.ch}/8)`;
        return horror()?.themeOn ? '공포 모드 ON · 8챕터 스토리 & B2 전용 맵' : '8챕터 공포 방탈출 · B2 폐쇄 지하동';
      },
      solo: true,
      alone: true,
      run: openDossier,
    }],
    state(s) {
      if (s?.esc || s?.escape) handleServer(s.esc || s.escape);
    },
    on: {
      esc(m) { handleServer(m); },
    },
    find(put) {
      if (!active) return;
      if (coop && trappedMap.size) {
        for (const [vid, info] of trappedMap) {
          if (vid === me.id || info.floor !== me.f) continue;
          const ally = c.people.get(vid);
          if (!ally || ally.f !== me.f) continue;
          put(ally.pos.x, ally.pos.z, 4.5, {
            id: `esc_rescue_${vid}`,
            y: ally.pos.y + 1.15,
            label: horror()?.torch ? `🔦 ${info.name} 사원 손전등으로 구출하기` : `🔦 손전등 켜고 ${info.name} 사원 구출하기`,
            run: () => {
              if (!horror()?.torch) horror()?.toggleTorch?.();
              net.send({ t: 'esc', k: 'rescue', to: vid });
            },
            w: -1.2,
          });
        }
      }
      for (const e of props.values()) {
        if (Math.abs(e.y - me.pos.y) < 2.2) {
          put(e.x, e.z, 2.0, {
            id: `esc_${e.node.id}`,
            y: e.y + (e.mesh.userData.height || 0.35),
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
      let targetNear = 99;
      for (const e of props.values()) {
        // 바닥·책상에 고정된 실물 3D 소품의 미세 LED 맥동만 갱신
        const leds = e.mesh.userData.leds;
        if (leds?.length) {
          const w = 0.5 + 0.5 * Math.sin(t * 3.1 + e.x * 1.7);
          for (const ld of leds) if ('emissiveIntensity' in ld.m) ld.m.emissiveIntensity = ld.base + ld.pulse * w;
        }
        const d = Math.hypot(e.x - me.pos.x, e.z - me.pos.z);
        if ((e.node.id === beaconNodeId || e.node.secret) && d < targetNear) targetNear = d;
      }
      // 목표 지점의 붉은 비상등 깜빡임 & 방향성 공간 음향 유도 (공포 기운이 짙은 곳이 곧 다음 길!)
      if (beaconLight && beaconNodeId) {
        const tgt = props.get(beaconNodeId);
        const flicker = Math.sin(t * 7.3) * Math.sin(t * 19.1) > 0.68 ? 0.35 : 0.85 + 0.35 * Math.sin(t * 3.4);
        beaconLight.intensity = 2.6 * flicker;
        if (beaconPool) {
          beaconPool.material.opacity = 0.16 + 0.24 * flicker;
          const sc = 0.92 + 0.16 * Math.sin(t * 2.6);
          beaconPool.scale.set(sc, sc, 1);
        }
        if (tgt && (cueT -= dt) <= 0) {
          const d = Math.hypot(tgt.x - me.pos.x, tgt.z - me.pos.z);
          cueT = 4.6 + Math.random() * 2.4;
          if (d > 3.2 && d < 24) {
            const sfxName = tgt.node.kind === 'tape' || tgt.node.puzzle ? 'horror_static' : 'horror_bell';
            c.audio.play(sfxName, { x: tgt.x, z: tgt.z, gain: Math.min(0.55, 0.16 + (1 - d / 24) * 0.4) });
          }
        }
      }
      horror()?.setEmf(targetNear < 3.6 ? 4 : targetNear < 8.5 ? 3 : targetNear < 15 ? 2 : 1);
      if (trappedUntil > 0 && Date.now() >= trappedUntil) {
        trappedUntil = 0;
        encounters++;
        if (coop && !net.solo) net.send({ t: 'esc', k: 'untrap' });
        horror()?.scare('…시간이 다 됐다. 어둠이 네 발목을 할퀴고 지나갔다…', { speaker: '이서연', blackout: 0.7, red: true, ms: 3800, jump: 'face' });
      }
      if (leverCd > 0) leverCd = Math.max(0, leverCd - dt);
      checkMirror();
      updateStalker(dt);
    },
    key(e) {
      if (e.key === 'Escape' && pane) { c.click(); pane.close(); return true; }
      return false;
    },
    stopEscape() {
      if (active) stopRun(false);
      else horror()?.setStory(false);
    },
    reset() {
      introEl?.remove();
      introEl = null;
      active = false;
      coop = false;
      scen = null;
      clearProps();
      clearStalker();
      c.status('escape', null);
      horror()?.setStory(false);
      pane?.close(true);
      pane = null;
    },
  };
}
