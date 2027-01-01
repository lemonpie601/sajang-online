// 공포 스토리 + 방탈출 풀버전: 《04:04 야근 기록 — 사옥 봉쇄》
// 혼자 하기 & 실시간 온라인 협동(Co-op), 보통/하드코어 난이도, 비밀 일기 3장, 예비 건전지, 거울 이상 현상, 3가지 멀티 엔딩 지원.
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
const MIRRORS = { '1F': [697, 503], '2F': [721, 560], '3F': [1104, 694] };

/* ── 실사 질감 3D 단서/비밀일기/건전지/장치/잔류자 캔버스 ── */
const artCache = new Map();
const h2 = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
function grain(g, w, h, amp = 14) {
  const id = g.getImageData(0, 0, w, h), d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 12) continue;
    const n = (h2((i >> 2) % w, (i >> 2) / w | 0) - 0.5) * amp;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  g.putImageData(id, 0, 0);
}
function makeArt(kind) {
  if (artCache.has(kind)) return artCache.get(kind);
  const c = document.createElement('canvas');
  c.width = kind === 'stalker' ? 320 : 192;
  c.height = kind === 'stalker' ? 480 : 192;
  const g = c.getContext('2d');
  if (kind !== 'stalker') g.scale(192 / 160, 192 / 160);
  if (kind === 'note' || kind === 'secret') {
    const sec = kind === 'secret';
    g.save(); g.translate(80, 82); g.rotate(sec ? 0.05 : -0.06);
    g.shadowColor = 'rgba(0,0,0,0.72)'; g.shadowBlur = 14; g.shadowOffsetY = 5;
    const pg = g.createLinearGradient(-44, -56, 44, 56);
    if (sec) { pg.addColorStop(0, '#302521'); pg.addColorStop(0.5, '#221917'); pg.addColorStop(1, '#140e0d'); }
    else { pg.addColorStop(0, '#ddd2be'); pg.addColorStop(0.55, '#c7b89d'); pg.addColorStop(1, '#9e8e74'); }
    g.fillStyle = pg; g.fillRect(-42, -52, 84, 104);
    g.shadowBlur = 0; g.shadowOffsetY = 0;
    // 종이 접힌 자국(대각선 명암) + 테두리 마모
    g.fillStyle = sec ? 'rgba(255,220,170,0.06)' : 'rgba(255,255,255,0.16)';
    g.beginPath(); g.moveTo(-42, -4); g.lineTo(42, -10); g.lineTo(42, -52); g.lineTo(-42, -52); g.closePath(); g.fill();
    g.strokeStyle = sec ? 'rgba(186,144,78,0.65)' : 'rgba(82,66,48,0.55)'; g.lineWidth = 1.6; g.strokeRect(-42, -52, 84, 104);
    // 반투명 스카치테이프
    g.fillStyle = 'rgba(222,216,196,0.44)'; g.fillRect(-16, -58, 32, 13);
    // 물얼룩 / 마른 핏자국
    const st = g.createRadialGradient(20, 26, 2, 20, 26, 18);
    st.addColorStop(0, 'rgba(72,10,12,0.72)'); st.addColorStop(0.7, 'rgba(88,16,18,0.34)'); st.addColorStop(1, 'rgba(72,10,12,0)');
    g.fillStyle = st; g.beginPath(); g.arc(20, 26, 18, 0, Math.PI * 2); g.fill();
    if (sec) {
      g.strokeStyle = 'rgba(196,158,92,0.45)'; g.lineWidth = 1; g.strokeRect(-35, -45, 70, 90);
      g.fillStyle = '#d6b67c'; g.font = '700 15px "Noto Serif KR", serif'; g.textAlign = 'center'; g.fillText('0기 기록', 0, -10);
      g.fillStyle = '#b4343a'; g.font = '700 11px monospace'; g.fillText('SC-00-0404', 0, 18);
    } else {
      g.strokeStyle = 'rgba(38,32,28,0.76)'; g.lineWidth = 2.2;
      for (let y = -30; y <= 28; y += 11) {
        g.beginPath(); g.moveTo(-30, y); g.quadraticCurveTo(-2, y + (y % 4) - 1.5, 28 - ((y * 7) & 11), y + 0.5); g.stroke();
      }
    }
    g.restore();
    grain(g, 192, 192, 16);
  } else if (kind === 'battery') {
    // 원통형 리튬 산업용 배터리 실사 셰이딩
    g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 12; g.shadowOffsetY = 4;
    const cyl = g.createLinearGradient(52, 0, 108, 0);
    cyl.addColorStop(0, '#14171a'); cyl.addColorStop(0.28, '#2d3538'); cyl.addColorStop(0.52, '#445255'); cyl.addColorStop(0.82, '#1d2224'); cyl.addColorStop(1, '#0c0e10');
    g.fillStyle = cyl; g.beginPath(); g.roundRect(52, 34, 56, 98, 5); g.fill();
    g.shadowBlur = 0; g.shadowOffsetY = 0;
    // 상단 금속 단자 & 구리 띠
    const cap = g.createLinearGradient(64, 0, 96, 0);
    cap.addColorStop(0, '#6a7076'); cap.addColorStop(0.45, '#d6dce2'); cap.addColorStop(1, '#4c5258');
    g.fillStyle = cap; g.fillRect(66, 22, 28, 12);
    const cu = g.createLinearGradient(52, 0, 108, 0);
    cu.addColorStop(0, '#5a3a1e'); cu.addColorStop(0.42, '#c88c48'); cu.addColorStop(1, '#3d2412');
    g.fillStyle = cu; g.fillRect(52, 34, 56, 22);
    g.fillStyle = '#c9d6d0'; g.font = '800 18px monospace'; g.textAlign = 'center'; g.fillText('+', 80, 50);
    g.fillStyle = '#92b8a4'; g.font = '700 11px monospace'; g.fillText('CR123A', 80, 90);
    g.fillStyle = 'rgba(255,255,255,0.45)'; g.font = '700 10px monospace'; g.fillText('3.0V', 80, 108);
    grain(g, 192, 192, 12);
  } else if (kind === 'lock' || kind === 'power' || kind === 'gate') {
    // 브러시드 다크 스틸 함체 + 나사 머리 + 매트 백라이트 LCD
    g.shadowColor = 'rgba(0,0,0,0.78)'; g.shadowBlur = 16; g.shadowOffsetY = 5;
    const met = g.createLinearGradient(22, 18, 138, 142);
    met.addColorStop(0, '#363a42'); met.addColorStop(0.45, '#22252b'); met.addColorStop(1, '#121418');
    g.fillStyle = met; g.beginPath(); g.roundRect(24, 18, 112, 124, 6); g.fill();
    g.shadowBlur = 0; g.shadowOffsetY = 0;
    g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 1.5; g.strokeRect(25, 19, 110, 122);
    // 모서리 볼트 4개
    for (const [bx, by] of [[33, 27], [127, 27], [33, 133], [127, 133]]) {
      g.fillStyle = '#555a64'; g.beginPath(); g.arc(bx, by, 3.2, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#181a1f'; g.lineWidth = 1; g.beginPath(); g.moveTo(bx - 2, by); g.lineTo(bx + 2, by); g.stroke();
    }
    if (kind === 'lock') {
      g.fillStyle = '#080b0a'; g.fillRect(38, 34, 84, 24);
      g.strokeStyle = 'rgba(180,45,50,0.5)'; g.lineWidth = 1; g.strokeRect(38, 34, 84, 24);
      g.fillStyle = '#cf3e45'; g.font = '700 13px monospace'; g.textAlign = 'center'; g.fillText('LOCKED', 80, 50);
      for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) {
        g.fillStyle = '#2d313a'; g.fillRect(42 + q * 28, 69 + r * 20, 20, 13);
        g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(42 + q * 28, 69 + r * 20, 20, 2);
      }
    } else if (kind === 'power') {
      // 노랑/검정 안전 사선 경고 띠 + 차단기 레버
      g.fillStyle = '#9a7422'; g.fillRect(36, 30, 88, 12);
      g.fillStyle = '#141518'; for (let x = 36; x < 120; x += 14) g.fillRect(x, 30, 7, 12);
      g.fillStyle = '#0c0e11'; g.fillRect(42, 52, 76, 66);
      for (let i = 0; i < 4; i++) {
        g.fillStyle = '#262a32'; g.fillRect(48 + i * 17, 60, 12, 48);
        g.fillStyle = i === 1 ? '#b83238' : '#7a808c'; g.fillRect(49 + i * 17, 74, 10, 16);
      }
    } else {
      g.fillStyle = '#080b0d'; g.fillRect(36, 34, 88, 52);
      g.fillStyle = '#c8a454'; g.font = '800 16px monospace'; g.textAlign = 'center'; g.fillText('GATE EXIT', 80, 57);
      g.fillStyle = '#c9434b'; g.font = '700 12px monospace'; g.fillText('SC-00-0404', 80, 76);
      g.fillStyle = '#1e222a'; g.fillRect(46, 98, 68, 22);
      g.fillStyle = '#cf3b42'; g.beginPath(); g.arc(58, 109, 4, 0, Math.PI * 2); g.fill();
    }
    grain(g, 192, 192, 14);
  } else if (kind === 'stalker') {
    // 실사 야간 플래시에 포착된 04:04 잔류자 (어두운 젖은 모직 정장 주름 + 창백하고 퀭한 얼굴 + 플래시 눈 반사광 + 실제 낡은 사원증)
    const W = 320, H = 480, id = g.createImageData(W, H), d = id.data;
    const vn = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      const a = h2(ix, iy), b = h2(ix + 1, iy), c2 = h2(ix, iy + 1), e = h2(ix + 1, iy + 1);
      return a + (b - a) * ux + (c2 - a) * uy + (a - b - c2 + e) * ux * uy;
    };
    const fbm2 = (x, y) => vn(x, y) * 0.58 + vn(x * 2.2 + 5, y * 2.2 + 2) * 0.28 + vn(x * 4.5 + 1, y * 4.5 + 8) * 0.14;
    for (let y = 0; y < H; y++) {
      const ny = y / H;
      for (let x = 0; x < W; x++) {
        const nx = (x / W) * 2 - 1;
        // 약간 오른쪽으로 꺾인 머리 + 좁은 목 + 정장 어깨·긴 코트
        const hx = (nx - 0.06) * Math.cos(0.14) + (ny - 0.165) * Math.sin(0.14);
        const hy = -(nx - 0.06) * Math.sin(0.14) + (ny - 0.165) * Math.cos(0.14);
        const head = 1 - Math.hypot(hx / 0.21, hy / 0.102);
        const neck = 1 - Math.max(Math.abs(nx - 0.03) / 0.095, Math.abs(ny - 0.27) / 0.045);
        const sh = ny >= 0.27 && ny < 0.94 ? 1 - Math.abs(nx) / (0.44 + (ny - 0.27) * 0.14 + Math.sin(ny * 20) * 0.015) : -1;
        // 길게 늘어진 양팔
        const armL = ny >= 0.32 && ny < 0.78 ? 1 - Math.abs(nx + 0.45 + (ny - 0.32) * 0.22) / 0.095 : -1;
        const armR = ny >= 0.32 && ny < 0.78 ? 1 - Math.abs(nx - 0.45 - (ny - 0.32) * 0.22) / 0.095 : -1;
        const shape = Math.max(head, neck, sh, armL, armR);
        const n = fbm2(x * 0.035, y * 0.035);
        const mask = Math.max(0, Math.min(1, (shape + (n - 0.5) * 0.11) * 9.5)) * (ny > 0.82 ? Math.max(0, 1 - (ny - 0.82) / 0.14) : 1);
        if (mask <= 0.01) continue;

        // 젖은 검은 모직 코트 음영 (주름 + 어깨 림라이트)
        const crease = Math.sin(nx * 18 + n * 4) * 0.025;
        const rim = Math.max(0, 1 - shape * 3.8) * 0.14;
        let r = 0.042 + n * 0.055 + crease + rim;
        let gr = 0.044 + n * 0.056 + crease + rim;
        let b = 0.050 + n * 0.062 + crease + rim * 1.15;

        // 창백하고 퀭한 얼굴 영역 (안와 암부 + 플래시 반사 창백한 눈동자 + 벌어진 입 그림자)
        if (head > 0.14) {
          const skin = Math.min(1, (head - 0.14) * 2.4) * (0.28 + n * 0.16);
          r = r * 0.45 + skin * 0.86;
          gr = gr * 0.45 + skin * 0.82;
          b = b * 0.45 + skin * 0.78;
          const eL = Math.hypot((hx + 0.075) * 14, (hy + 0.008) * 26);
          const eR = Math.hypot((hx - 0.075) * 14, (hy + 0.008) * 26);
          const sock = Math.min(eL, eR);
          if (sock < 0.75) { r *= 0.18; gr *= 0.16; b *= 0.18; }
          const glint = Math.max(Math.exp(-eL * eL * 8.5), Math.exp(-eR * eR * 8.5));
          if (glint > 0.02) { r += glint * 0.88; gr += glint * 0.85; b += glint * 0.82; }
          const mouth = Math.hypot(hx * 11, (hy - 0.048) * 18);
          if (mouth < 0.65) { r *= 0.12; gr *= 0.1; b *= 0.11; }
        }

        // 가슴 중앙의 흰 셔츠 깃 & 낡은 사원증 태그
        if (ny > 0.29 && ny < 0.44 && Math.abs(nx) < (0.44 - ny) * 0.9) {
          r += 0.18; gr += 0.18; b += 0.19;
        }
        if (ny > 0.46 && ny < 0.545 && Math.abs(nx) < 0.085) {
          const topBar = ny < 0.48;
          r = topBar ? 0.45 : 0.62;
          gr = topBar ? 0.08 : 0.58;
          b = topBar ? 0.1 : 0.52;
        }

        const i = (y * W + x) * 4;
        d[i] = Math.max(0, Math.min(255, Math.round(r * 255)));
        d[i + 1] = Math.max(0, Math.min(255, Math.round(gr * 255)));
        d[i + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
        d[i + 3] = Math.max(0, Math.min(255, Math.round(mask * 248)));
      }
    }
    g.putImageData(id, 0, 0);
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
  const voltIdx = (Math.random() * VOLT_SETS.length) | 0;
  return { code1, n2, code2, d1: code2[0], d2: code2[1], d3: code2[2], fuses, voltIdx };
}

function buildScenario(fullBuilding, rawSeed) {
  const s = { ...rawSeed, volt: VOLT_SETS[rawSeed.voltIdx || 0] || VOLT_SETS[0] };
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
    sec1: ['1F', 530, 470, '1층 화장실 복도 거울 근처'],
    sec2: ['2F', 748, 560, '2층 복도 거울 앞'],
    sec3: ['3F', 1340, 620, '3층 자료 열람실 안쪽'],
    bat1: ['1F', 485, 285, '1층 사내 편의점'],
    bat2: ['2F', 895, 895, '2층 탕비실'],
    bat3: ['3F', 860, 745, '3층 중앙 복도'],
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
    sec1: ['1F', 530, 470, '1층 화장실 복도 근처'],
    sec2: ['1F', 1215, 220, '1층 휴게실 구석'],
    sec3: ['1F', 1460, 240, '1층 자료 열람실 창가'],
    bat1: ['1F', 485, 285, '1층 사내 편의점'],
    bat2: ['1F', 860, 360, '1층 사내 카페'],
    bat3: ['1F', 1110, 760, '1층 로비 동쪽 라운지'],
  };

  const nodes = [
    // Chapter 1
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
      jump: 'hands',
    },
    {
      id: 'p1', ch: 1, kind: 'lock', pos: pos.p1,
      label: '관리실 보안 배전반 열기',
      puzzle: 'keypad4',
      title: '1층 관리실 보안 배전반',
      desc: '4자리 보안 해제 코드를 입력해 내부 층 봉쇄를 해제하세요.',
    },

    // Chapter 2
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

    // Chapter 3
    {
      id: 'c3a', ch: 3, kind: 'note', pos: pos.c3a,
      label: '폐기된 0기 인사 기록 읽기',
      title: '기밀: 제0기 사원 인사 기록',
      text: `사번 SC-00-0404. 사옥 완공 직전 야근하다 정전으로 기록이 누락되어, 시스템상 수년째 '근무 중'으로 남아 있다. 0기 사원증을 찾아 정문에서 퇴근 처리를 해야 봉쇄가 완전히 풀린다. (첫 번째 퓨즈: ${FUSE_NAME[s.fuses[0]]})`,
      sub: ['진실의 조각', '0기 사원은 아직 퇴근 처리를 받지 못해 사옥에 묶여 있다…'],
      scare: '…내 사원증… 제발… 퇴근 시켜 줘…',
      jump: 'static',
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

    // Chapter 4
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

    // Chapter 5
    {
      id: 'p5', ch: 5, kind: 'gate', pos: pos.p5,
      label: '1층 정문 게이트 최종 조작',
      puzzle: 'escape',
      title: '1층 정문 출입 게이트',
    },

    // 숨겨진 0기 비밀 일기 3장 (전 챕터 상시 탐색 가능 — 3장 모두 찾으면 TRUE ENDING 해금!)
    {
      id: 'sec1', ch: 0, secret: true, kind: 'secret', pos: pos.sec1,
      label: '숨겨진 0기 비밀 일기 #1 읽기',
      title: '비밀 일기 #1 · 04:04의 거울',
      text: '"정전이 나고 1층 거울 앞에 섰을 때 알았다. 내 그림자는 이미 퇴근을 포기하고 건물에 스며들어 버렸다는 걸. 혹시 이 일기를 본 후배가 있다면… 내 진짜 사번을 기억해 줘."',
      sub: ['비밀 일기 (1/3)', '진실에 한 걸음 더 가까워졌다…'],
      scare: '거울 속을 보지 말라고 했는데…',
      jump: 'mirror',
    },
    {
      id: 'sec2', ch: 0, secret: true, kind: 'secret', pos: pos.sec2,
      label: '숨겨진 0기 비밀 일기 #2 읽기',
      title: '비밀 일기 #2 · 잊혀진 출근부',
      text: '"다들 내가 퇴사한 줄 안다. 하지만 나는 마지막 야근 보고서를 올린 뒤 정문 게이트 앞에서 쓰러졌을 뿐이다. 누군가 대신 퇴근 태그를 찍어 주면, 이 새벽도 끝날 텐데…"',
      sub: ['비밀 일기 (2/3)', '0기 사원은 원한이 아니라 퇴근을 기다리고 있었다…'],
    },
    {
      id: 'sec3', ch: 0, secret: true, kind: 'secret', pos: pos.sec3,
      label: '숨겨진 0기 비밀 일기 #3 읽기',
      title: '비밀 일기 #3 · 새벽의 약속',
      text: '"고마워, 끝까지 내 기록을 읽어 줘서. 정문 게이트에 내 사원증을 태그해 주면… 이제 정말 편히 쉴 수 있을 것 같아. 절대 혼자 도망치는 비상 레버만은 당기지 마."',
      sub: ['비밀 일기 (3/3)', '모든 진실을 모았다! 정문에서 진정한 엔딩을 맞이할 수 있다.'],
    },

    // 예비 건전지 팩 (배터리 +45%, 이성 +15% 회복)
    { id: 'bat1', ch: 0, battery: true, kind: 'battery', pos: pos.bat1, label: '예비 건전지 줍기 (+45%)' },
    { id: 'bat2', ch: 0, battery: true, kind: 'battery', pos: pos.bat2, label: '예비 건전지 줍기 (+45%)' },
    { id: 'bat3', ch: 0, battery: true, kind: 'battery', pos: pos.bat3, label: '예비 건전지 줍기 (+45%)' },
  ];

  const goals = {
    1: { floor: '1F', title: 'CHAPTER 1 · 봉쇄된 로비', goal: `1층 안내 데스크·게시판·청소 도구실에서 코드를 찾아 [${pos.p1[3]}] 해제` },
    2: { floor: f2, title: 'CHAPTER 2 · 심야 수칙', goal: `${FLOOR_NAME[f2]}에서 심야 수칙 3자리를 모아 [${pos.p2[3]}] 열기` },
    3: { floor: f3, title: 'CHAPTER 3 · 제0기 잔류자', goal: `${FLOOR_NAME[f3]}에서 기록과 회로 순서를 찾아 [${pos.p3[3]}] 열기` },
    4: { floor: f4, title: 'CHAPTER 4 · 비상 전원', goal: `${FLOOR_NAME[f4]}에서 점검표를 확인하고 [${pos.p4[3]}] 가동` },
    5: { floor: '1F', title: 'FINAL · 마지막 퇴근', goal: '1층 정문 출입 게이트에서 최종 선택(퇴근 처리 또는 강제 탈출)!' },
  };
  return { nodes, goals, fullBuilding, seed: s };
}

const fmtTime = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export function createEscape(c) {
  const { h, me, net } = c;
  const horror = () => c.G.horror;
  const props = new Map();
  let active = false, coop = false, hard = false, wantHard = false;
  let ch = 1, seed = null, scen = null, found = new Set(), secrets = new Set(), batsUsed = new Set(), mirrorsDone = new Set();
  let inv = [], members = [], startAt = 0, encounters = 0, floor = null, pane = null, sparkT = 0, cleared = null;
  let coopLive = null; // 서버에 열려 있는 협동 판 요약 { live, n, ch, hard, members }
  let stalker = null;
  let padVal = '', fuseVal = [], brkState = [false, false, false, false], padOk = false, wrongN = 0;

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
      if (node.pos[0] !== floor) continue;
      if (node.secret) { if (secrets.has(node.id)) continue; }
      else if (node.battery) { if (batsUsed.has(node.id)) continue; }
      else {
        if (node.ch !== ch) continue;
        if (!node.puzzle && found.has(node.id)) continue;
      }
      const rawX = fl.X(node.pos[1]), rawZ = fl.Z(node.pos[2]);
      const [sx, sz] = S.snap(rawX, rawZ);
      const b = new Billboard(c.scene);
      const img = makeArt(node.kind);
      const tall = node.battery ? 0.36 : (node.kind === 'note' || node.kind === 'secret') ? 0.44 : 0.62;
      b.image(img, img.height / tall);
      b.u.uT.value = 0;
      b.show(true);
      const base = S.base(sx, sz);
      props.set(node.id, { node, b, x: sx, y: Math.max(0, base) + (node.battery ? 0.35 : 0.52), z: sz });
    }
  }

  function updateStatus() {
    if (!active || !scen) {
      c.status('escape', null);
      return;
    }
    const g = scen.goals[ch];
    const hintFloor = g.floor === me.f ? '지금 이 층' : `${FLOOR_NAME[g.floor]}으로 이동`;
    const tag = `${coop ? `협동 ${members.length}명 · ` : ''}${hard ? '하드 · ' : ''}${hintFloor}`;
    c.status('escape', `${g.title} (${tag})`, {
      sub: g.goal,
      hot: ch >= 3 || hard,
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
    b.image(img, img.height / 1.94);
    b.show(true);
    stalker = { b, x: best[0], z: best[1], cd: 0, hideT: 0, active: true, floor: me.f, hitCd: 0, stepT: 0.4 };
    horror()?.flicker(1.2);
    c.audio.play('horror_bell', { gain: 0.55 });
    horror()?.subtitle('???', '…어둠 속에서 누군가의 발소리가 가까워진다… (F로 손전등을 끄고 숨으세요!)', 5200);
  }

  function beginLocal({ isCoop, runSeed, isHard, isFull, startTime, initCh = 1, initFound = [], initSecrets = [], initInv = [], initEnc = 0, initMembers = [] }) {
    seed = runSeed;
    hard = !!isHard;
    coop = !!isCoop;
    scen = buildScenario(isFull, seed);
    active = true;
    cleared = null;
    ch = initCh;
    found = new Set(initFound);
    secrets = new Set(initSecrets);
    batsUsed = new Set();
    mirrorsDone = new Set();
    inv = [...initInv];
    members = [...initMembers];
    startAt = startTime || Date.now();
    encounters = initEnc || 0;
    floor = null;
    clearStalker();
    horror()?.setStory(true, { hard });
    horror()?.setAlert(ch >= 5 ? 0.85 : ch >= 4 ? 0.6 : 0.25);
    horror()?.scare(
      isCoop ? `새벽 04:04. 동료들과 함께 사옥에 갇혔습니다. (${hard ? '하드코어' : '보통'})` : `새벽 04:04. 미등록 사원 감지. 사옥 전체를 봉쇄합니다. (${hard ? '하드코어' : '보통'})`,
      { speaker: '사내 비상 방송', blackout: 0.7, red: true, ms: 6000 },
    );
    c.audio.play('horror_alarm', { gain: 0.55 });
    stand();
    updateStatus();
    openDossier();
  }

  function startSolo() {
    if (!me.prof) return;
    beginLocal({
      isCoop: false,
      runSeed: makeSeed(),
      isHard: wantHard,
      isFull: canEnter(me.prof.rank, '2F'),
      startTime: Date.now(),
    });
  }

  function startCoop() {
    if (!me.prof || net.solo) return startSolo();
    net.send({ t: 'esc', k: 'start', hard: wantHard, full: canEnter(me.prof.rank, '2F') });
  }

  function joinCoop() {
    if (!me.prof || net.solo) return;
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
    pane?.close(true);
    pane = null;
  }

  function onChapterUp(nextCh, item, msg, alert, by = null) {
    if (item) for (const it of [].concat(item)) if (!inv.includes(it)) inv.push(it);
    ch = nextCh;
    horror()?.setAlert(alert);
    horror()?.calm(24);
    horror()?.charge(20);
    c.audio.play('horror_unlock', { gain: 0.9 });
    c.marks.burst(me.pos.x, me.pos.y + 1.4, me.pos.z, '★', 8);
    c.toast(by ? `[협동] ${by} 사원: ${msg}` : msg, 4800);
    if (pane && !pane.el.querySelector('.hrRank')) { pane.close(true); pane = null; }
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
      c.audio.play('horror_alarm', { gain: 0.72 });
      horror()?.subtitle('비상 전원 복구', '전력이 돌아왔다! 지금 1층 정문 출입 게이트로 내려가 마지막 선택을 내리자!', 6500);
    }
  }

  function advance(nextCh, items, msg, alert = 0.25) {
    if (coop && !net.solo) {
      net.send({ t: 'esc', k: 'solve', ch, items: [].concat(items).filter(Boolean) });
      return;
    }
    onChapterUp(nextCh, items, msg, alert);
  }

  function showEndingResult({ ending, elapsed, enc, clues, secCount, isHard, partyMembers = [] }) {
    let rank = 'B';
    if (ending === 'true' && isHard && enc === 0) rank = 'S+';
    else if ((ending === 'true' && enc <= 1) || (ending !== 'bad' && enc === 0 && elapsed < 420_000)) rank = 'S';
    else if (ending !== 'bad' && enc <= 2) rank = 'A';
    cleared = { ending, elapsed, encounters: enc, clues, secrets: secCount, rank, hard: isHard, members: partyMembers };
    active = false;
    coop = false;
    clearProps();
    clearStalker();
    c.status('escape', null);
    horror()?.setAlert(0);

    if (ending === 'bad') {
      horror()?.jumpscare('face', { force: true, dur: 0.85 });
      horror()?.subtitle('SC-00-0404', '…나를 두고 혼자 도망쳤구나. 이제 네 사원증 번호를 봐…', 6500);
      c.hud.log('심야 사옥 탈출', `DARK ENDING · 남겨진 자의 자리 (${fmtTime(elapsed)} · 랭크 ${rank})`, true);
    } else if (ending === 'true') {
      horror()?.flash(false, 520);
      c.audio.play('success', { gain: 1 });
      c.marks.burst(me.pos.x, me.pos.y + 1.5, me.pos.z, '★', 18);
      horror()?.subtitle('제0기 사원 (진실의 기록자)', '…내 일기까지 모두 읽어 줬구나. 고마워. 이제 정말 새벽이 밝아 온다.', 6800);
      c.hud.log('심야 사옥 탈출', `TRUE ENDING · 새벽의 첫 출근! (${fmtTime(elapsed)} · 랭크 ${rank})`, true);
    } else {
      horror()?.flash(false, 500);
      c.audio.play('success', { gain: 0.95 });
      c.marks.burst(me.pos.x, me.pos.y + 1.5, me.pos.z, '★', 14);
      horror()?.subtitle('제0기 사원 (SC-00-0404)', '…고마워. 드디어 퇴근할 수 있게 됐어.', 6200);
      c.hud.log('심야 사옥 탈출', `NORMAL ENDING · 04:04 퇴근 완료 (${fmtTime(elapsed)} · 랭크 ${rank})`, true);
    }

    setTimeout(() => {
      horror()?.setStory(false);
      openEnding();
    }, 2000);
  }

  function chooseEnding(ending) {
    if (coop && !net.solo) {
      net.send({ t: 'esc', k: 'finish', ending });
      return;
    }
    showEndingResult({
      ending,
      elapsed: Date.now() - startAt,
      enc: encounters,
      clues: found.size,
      secCount: secrets.size,
      isHard: hard,
    });
  }

  /* ── 서버 협동 동기화 수신 ── */
  const CHAPTER_MSG = {
    2: ['1층 내부 봉쇄를 해제했습니다!', 0.2],
    3: ['검은 서류 가방을 열었습니다!', 0.35],
    4: ['특수 금고에서 0기 사원증을 회수했습니다!', 0.6],
    5: ['옥상 비상 발전기를 가동했습니다!', 0.85],
  };

  function handleEsc(m) {
    if (!m) return;
    if (m.err) c.toast(m.err, 3200);
    coopLive = m.live ? { live: true, n: m.n || 0, ch: m.ch || 1, hard: !!m.hard, members: m.members || [] } : null;

    if (m.ev === 'finish') {
      if (active && coop) {
        showEndingResult({
          ending: m.ending,
          elapsed: m.elapsed,
          enc: m.enc,
          clues: m.clues,
          secCount: m.secrets,
          isHard: m.hard,
          partyMembers: m.members || [],
        });
      }
      return;
    }

    if (!m.live) {
      if (active && coop) {
        active = false; coop = false; scen = null; clearProps(); clearStalker();
        c.status('escape', null); horror()?.setAlert(0); horror()?.setStory(false);
      }
      if (pane && !active) openDossier();
      return;
    }

    if (m.mine) {
      members = m.members || [];
      if (!active || !coop) {
        beginLocal({
          isCoop: true,
          runSeed: m.seed,
          isHard: m.hard,
          isFull: m.full && canEnter(me.prof?.rank, '2F'),
          startTime: m.startAt,
          initCh: m.ch,
          initFound: m.found || [],
          initSecrets: m.secrets || [],
          initInv: m.inv || [],
          initEnc: m.enc || 0,
          initMembers: members,
        });
        return;
      }
      found = new Set(m.found || []);
      secrets = new Set(m.secrets || []);
      inv = [...(m.inv || [])];
      encounters = m.enc || 0;
      if (m.ev === 'join' && m.by) c.toast(`[협동] ${m.by} 사원이 공포 방탈출에 합류했어요!`, 3200);
      else if (m.ev === 'left' && m.by) c.toast(`[협동] ${m.by} 사원이 방탈출에서 나갔어요.`, 2600);
      else if ((m.ev === 'clue' || m.ev === 'secret') && m.by) {
        const node = scen?.nodes.find((n) => n.id === m.id);
        if (m.by !== me.prof?.name) {
          c.audio.play('page', { gain: 0.6 });
          c.toast(`[협동] ${m.by} 사원이 '${node?.title || '단서'}'을(를) 찾았어요!`, 3600);
        }
        stand();
      } else if (m.ev === 'solve' && m.ch > ch) {
        const [msg, al] = CHAPTER_MSG[m.ch] || ['다음 단계로 진행했습니다!', 0.4];
        onChapterUp(m.ch, null, msg, al, m.by);
      } else if (m.ev === 'enc' && m.by && m.by !== me.prof?.name) {
        c.audio.play('horror_static', { gain: 0.65 });
        horror()?.subtitle('협동 무전 경보', `⚠ ${m.by} 사원이 ${FLOOR_NAME[m.floor] || m.floor}에서 잔류자와 조우했습니다!`, 4600);
      } else if (m.ev === 'ping' && m.by) {
        c.audio.play('chat_pop', { gain: 0.75 });
        horror()?.subtitle('생존자 무전', `📡 ${m.by}: "${FLOOR_NAME[m.floor] || m.floor} ${m.room || ''}에 있어요! 여기로 모여요!"`, 4800);
      }
      updateStatus();
      if (pane && pane.el.querySelector('.hrParty')) openDossier();
    } else if (pane && !active) {
      openDossier();
    }
  }
  net.on('esc', handleEsc);

  /* ── 단서 조사 & 퍼즐 UI ── */
  function inspectNode(node) {
    if (node.battery) {
      batsUsed.add(node.id);
      horror()?.charge(45);
      horror()?.calm(15);
      c.audio.play('switch', { gain: 0.9 });
      c.marks.burst(me.pos.x, me.pos.y + 1.3, me.pos.z, '★', 5);
      c.toast('예비 건전지를 교체했어요! (배터리 +45%, 이성 +15%)', 3200);
      stand();
      return;
    }
    if (!node.puzzle) {
      if (node.secret) secrets.add(node.id);
      else found.add(node.id);
      horror()?.charge(15);
      horror()?.calm(12);
      c.audio.play(node.secret ? 'horror_bell' : 'page', { gain: 0.85 });
      if (coop && !net.solo) net.send({ t: 'esc', k: 'clue', id: node.id });
      stand();
      updateStatus();
      if (node.scare) {
        horror()?.scare(node.scare, { speaker: '04:04 잔류자', blackout: 0.5, red: true, ms: 5200, jump: node.jump || false });
      } else if (node.sub) {
        horror()?.subtitle(node.sub[0], node.sub[1], 5200);
      }
      openMemo(node);
      return;
    }
    if (node.puzzle === 'escape') {
      openFinalChoice();
      return;
    }
    openPuzzle(node);
  }

  function openMemo(node) {
    pane = c.pane({
      key: 'escape',
      title: `${node.secret ? '비밀 일기' : '단서'} · ${node.title}`,
      cls: 'plHorror',
      body: [
        h('span', { className: `hrBadge${node.secret ? ' sec' : ''}`, textContent: node.secret ? `SECRET ${secrets.size}/3 · ${node.pos[3]}` : `CHAPTER ${node.ch} · ${node.pos[3]}` }),
        h('div', { className: 'hrCard' }, h('b', { textContent: node.title }), h('p', { textContent: node.text })),
        h('div', { className: 'plBtns' },
          h('button', { type: 'button', onclick: openDossier }, '사건 수첩'),
          h('button', { type: 'button', className: 'main', onclick: () => { pane?.close(); } }, '확인'),
        ),
      ],
      onClose: () => { pane = null; },
    });
  }

  function openFinalChoice() {
    const canTrue = secrets.size >= 3;
    pane = c.pane({
      key: 'escape',
      title: '최종 선택 · 1층 정문 게이트',
      cls: 'plHorror',
      body: [
        h('span', { className: 'hrBadge', textContent: 'FINAL CHOICE · 멀티 엔딩 분기' }),
        h('div', { className: 'hrCard goal' },
          h('b', { textContent: '정문 게이트 비상 전원이 켜졌다.' }),
          h('p', { textContent: '등 뒤에서 잔류자의 발소리가 다가온다. 손에는 『0기 사원증 (SC-00-0404)』이 들려 있다. 어떻게 탈출할까?' }),
        ),
        h('div', { className: 'hrChoice' },
          h('button', {
            type: 'button',
            className: canTrue ? 'true' : '',
            onclick: () => chooseEnding(canTrue ? 'true' : 'normal'),
          },
          h('b', { textContent: canTrue ? '★ 0기 사원증 태그 + 기록 복원 (TRUE ENDING)' : '0기 사원증 태그 — 함께 퇴근 처리하기' }),
          h('small', { textContent: canTrue ? '비밀 일기 3장을 모두 모았습니다! 제0기 사원의 진짜 퇴근을 완료합니다.' : `제0기 사원의 퇴근 처리를 마치고 봉쇄를 해제합니다. (비밀 일기 ${secrets.size}/3)` })),
          h('button', {
            type: 'button',
            className: 'dark',
            onclick: () => chooseEnding('bad'),
          },
          h('b', { textContent: '비상 수동 레버 당기기 — 혼자 강제 탈출' }),
          h('small', { textContent: '0기 사원증을 버려두고 비상 레버로 문만 강제로 연다… (DARK ENDING)' })),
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
    const s = scen.seed;
    const render = () => {
      const kids = [
        h('span', { className: 'hrBadge', textContent: node.pos[3] }),
        h('p', { className: 'plNote', textContent: node.desc }),
      ];

      if (node.puzzle === 'keypad4' || node.puzzle === 'keypad3') {
        const len = node.puzzle === 'keypad4' ? 4 : 3;
        const ans = node.puzzle === 'keypad4' ? s.code1 : s.code2;
        const shown = padVal.padEnd(len, '_').split('').join(' ');
        const check = () => {
          if (padVal === ans) {
            padOk = true;
            render();
            setTimeout(() => {
              if (!active) return;
              if (node.puzzle === 'keypad4') advance(2, ['비상 마스터 키카드'], '1층 내부 봉쇄가 해제되었어요! 비상 마스터 키카드를 얻었습니다.', 0.2);
              else advance(3, ['3층 기록실 열쇠'], '서류 가방이 열렸어요! 3층 기록실 열쇠를 얻었습니다.', 0.35);
            }, 380);
          } else {
            wrongN++;
            c.audio.play('error', { gain: 0.9 });
            if (wrongN >= 2) { wrongN = 0; horror()?.jumpscare('static', { dur: 0.58 }); }
            else horror()?.flash(true, 220);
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
            if (fuseVal.join('') === s.fuses.join('')) {
              setTimeout(() => {
                if (!active) return;
                advance(4, ['예비 퓨즈 모듈', '0기 사원증 (SC-00-0404)'], '금고가 열렸어요! 예비 퓨즈 모듈과 0기 사원증을 챙겼습니다!', 0.6);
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
        const sum = s.volt.vals.reduce((acc, v, i) => acc + (brkState[i] ? v : 0), 0);
        const ok = sum === s.volt.target;
        kids.push(
          h('div', { className: `hrVolt${ok ? ' ok' : ''}` },
            h('span', { textContent: `목표 전압 ${s.volt.target}V` }),
            h('b', { textContent: `${sum}V` }),
          ),
          h('div', { className: 'hrBreakers' },
            ...s.volt.vals.map((v, i) => h('button', {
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
                  advance(5, ['비상 전원 복구 완료'], '옥상 비상 발전기가 가동됐어요! 1층 정문 게이트로 내려가 탈출하세요!', 0.85);
                } else {
                  c.audio.play('error', { gain: 0.9 });
                  horror()?.flicker(0.6);
                  c.toast(`현재 ${sum}V예요. 정확히 ${s.volt.target}V로 맞춰야 해요.`, 2800);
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
          h('span', { className: 'hrBadge', textContent: 'HORROR STORY + CO-OP ESCAPE' }),
          !net.solo && coopLive?.live ? h('div', { className: 'hrCard coop' },
            h('b', { textContent: `🟢 사옥 협동 방탈출 진행 중 (${coopLive.n}명 · CH.${coopLive.ch}/5)` }),
            h('p', { textContent: `참가 사원: ${(coopLive.members || []).map((m) => m.name).join(', ') || '사원들'}` }),
            h('div', { className: 'plBtns' }, h('button', { type: 'button', className: 'main', onclick: joinCoop }, '협동 파티 바로 합류')),
          ) : '',
          h('div', { className: 'hrCard goal' },
            h('b', { textContent: '《04:04 야근 기록 — 사옥 봉쇄》' }),
            h('p', { textContent: '새벽 04:04, 정전된 사옥에서 손전등(F) 배터리와 이성(SAN)을 관리하며 5챕터 암호·회로를 풀고 잔류자를 피해 탈출하세요. 숨겨진 0기 비밀 일기 3장을 모두 찾으면 진엔딩이 열립니다.' }),
            h('div', { className: 'hrMode' },
              h('button', { type: 'button', className: !wantHard ? 'on' : '', onclick: () => { wantHard = false; openDossier(); } }, '보통 (야근)'),
              h('button', { type: 'button', className: wantHard ? 'on' : '', onclick: () => { wantHard = true; openDossier(); } }, '하드코어 (04:04)'),
            ),
            h('small', { textContent: wantHard ? '하드코어: 배터리 빠른 소모 · CH.2부터 잔류자 출몰 · S+ 랭크 해금' : (canEnter(me.prof?.rank, '2F') ? '정식사원 코스: 1F → 2F → 3F → 옥상 → 1F 탈출 (3가지 멀티 엔딩)' : '예비사원 코스: 1층 전 구역 탐색 → 1F 정문 탈출 (3가지 멀티 엔딩)') }),
          ),
          h('div', { className: 'plBtns' },
            !net.solo ? h('button', { type: 'button', className: 'main', onclick: startCoop }, '동료와 협동 시작') : '',
            h('button', { type: 'button', className: net.solo ? 'main' : '', onclick: startSolo }, '혼자 방탈출 시작'),
          ),
          h('div', { className: 'hrCard' },
            h('b', { textContent: '점프스케어 & 자유 공포 테마' }),
            h('p', { textContent: '4종 점프스케어(잔류자 돌진·깨지는 거울·어둠 속 손·전파 납치) 강도를 고르거나, 스토리 없이 공포 분위기만 켜고 숨바꼭질을 할 수 있어요.' }),
            h('div', { className: 'hrMode three' },
              ...[['full', '점프스케어 강함'], ['mild', '약하게'], ['off', '끄기']].map(([m, n]) => h('button', {
                type: 'button',
                className: (H?.scareMode || 'full') === m ? 'on' : '',
                onclick: () => { H?.setScareMode(m); openDossier(); },
              }, n)),
            ),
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
    const clues = scen.nodes.filter((n) => !n.puzzle && !n.battery && !n.secret && n.ch <= ch);
    const secNodes = scen.nodes.filter((n) => n.secret);
    pane = c.pane({
      key: 'escape',
      title: `사건 수첩 · CH.${ch}/5${hard ? ' (HARD)' : ''}`,
      cls: 'plHorror',
      body: [
        coop ? h('div', { className: 'hrParty' }, ...members.map((m) => h('span', { textContent: m.name }))) : '',
        h('div', { className: 'hrCard goal' },
          h('b', { textContent: g.title }),
          h('p', { textContent: g.goal }),
          h('small', { textContent: `목표 위치: ${FLOOR_NAME[g.floor]} · 비밀 일기 ${secrets.size}/3 · 손전등: F` }),
        ),
        h('div', { className: 'hrStats' },
          h('div', {}, h('span', { textContent: '경과 시간' }), h('b', { textContent: fmtTime(Date.now() - startAt) })),
          h('div', {}, h('span', { textContent: '단서 / 비밀' }), h('b', { textContent: `${found.size}/8 · ${secrets.size}/3` })),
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
          ...secNodes.map((n) => {
            const ok = secrets.has(n.id);
            return h('li', { className: `sec ${ok ? 'on' : 'off'}` },
              h('b', { textContent: ok ? n.title : `비밀 일기 (진엔딩 단서) · ${n.pos[3]}` }),
              h('p', { textContent: ok ? n.text : '어둠 속 어딘가에 0기 사원의 비밀 일기가 숨겨져 있다…' }),
            );
          }),
        ),
        h('div', { className: 'plBtns' }, ...[
          coop && !net.solo ? h('button', {
            type: 'button',
            onclick: () => {
              const rName = c.fl()?.roomAt(me.pos.x, me.pos.z)?.name || '';
              net.send({ t: 'esc', k: 'ping', floor: me.f, room: rName });
            },
          }, '📡 위치 무전') : (!net.solo ? h('button', {
            type: 'button',
            onclick: () => {
              c.G.say?.('심야 사옥 탈출(공포 방탈출) 같이 할 사람! B 눌러서 합류해요!', 'floor');
              c.toast('같은 층 사원들에게 같이 하자고 알렸어요.', 2800);
            },
          }, '동료 부르기') : null),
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
      true: ['true', 'TRUE ENDING · 새벽의 첫 출근', '비밀 일기 3장과 사원증 기록이 모두 복원되며 제0기 사원이 완전히 안식을 찾았습니다. 특별 칭호 [진실의 기록자]를 획득했습니다!'],
      normal: ['normal', 'NORMAL ENDING · 04:04 퇴근 완료', '제0기 사원(SC-00-0404)의 퇴근 처리가 완료되며 새벽 정전이 풀렸습니다. (비밀 일기 3장을 모두 찾으면 진엔딩이 열립니다)'],
      bad: ['bad', 'DARK ENDING · 남겨진 자의 자리', '정문을 강제로 열고 빠져나왔지만, 손에 들린 내 사원증 번호가 어느새 SC-00-0404로 바뀌어 있었다…'],
    };
    const [cls, title, desc] = META[cleared.ending] || META.normal;
    pane = c.pane({
      key: 'escape',
      title: '사건 보고서 · 04:04',
      cls: 'plHorror',
      body: [
        h('div', { className: `hrRank ${cls}` },
          h('em', { textContent: cleared.rank }),
          h('b', { textContent: title }),
          h('p', { textContent: desc }),
        ),
        cleared.members?.length > 1 ? h('div', { className: 'hrParty' }, ...cleared.members.map((m) => h('span', { textContent: m.name }))) : '',
        h('div', { className: 'hrStats' },
          h('div', {}, h('span', { textContent: '탈출 시간' }), h('b', { textContent: fmtTime(cleared.elapsed) })),
          h('div', {}, h('span', { textContent: '단서 / 비밀' }), h('b', { textContent: `${cleared.clues}/8 · ${cleared.secrets}/3` })),
          h('div', {}, h('span', { textContent: '잔류자 조우' }), h('b', { textContent: `${cleared.encounters}회` })),
        ),
        h('div', { className: 'plBtns' },
          h('button', { type: 'button', className: 'main', onclick: openDossier }, '다시 도전하기'),
          h('button', { type: 'button', onclick: () => { pane?.close(); } }, '일상으로 돌아가기'),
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
    const d = Math.hypot(me.pos.x - curFl.X(mp[0]), me.pos.z - curFl.Z(mp[1]));
    if (d < 2.2) {
      mirrorsDone.add(curFl.f);
      c.audio.play('horror_whisper', { gain: 0.7 });
      horror()?.subtitle('거울 이상 현상', '거울 속 네 그림자가 반 박자 늦게 고개를 돌렸다…', 3800);
      setTimeout(() => {
        if (!active) return;
        horror()?.jumpscare('mirror', { dur: 0.72 });
        horror()?.hallucinate('거울을 보지 마');
      }, 480);
    }
  }

  function updateStalker(dt) {
    const H = horror();
    const minCh = hard ? 2 : 3;
    if (!active || ch < minCh || !c.fl() || !c.space()) {
      H?.setTension(0);
      return;
    }
    if (!stalker) {
      stalker = { b: null, x: 0, z: 0, cd: (ch >= 4 ? 10 : 18) * (hard ? 0.65 : 1), hideT: 0, active: false, floor: me.f, hitCd: 0 };
    }
    if (stalker.floor !== me.f) {
      clearStalker();
      stalker = { b: null, x: 0, z: 0, cd: (ch >= 4 ? 8 : 14) * (hard ? 0.7 : 1), hideT: 0, active: false, floor: me.f, hitCd: 0 };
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
    const detectRange = torchOn ? (hard ? 17 : 14) : (hard ? 4.8 : 3.6);
    const speed = (ch >= 5 ? 2.2 : ch === 4 ? 1.9 : 1.55) * (hard ? 1.2 : 1);

    if (d < detectRange) {
      stalker.hideT = 0;
      const step = Math.min(d, speed * dt);
      const [sx, sz] = c.space().snap(stalker.x + (dx / d) * step, stalker.z + (dz / d) * step);
      stalker.x = sx;
      stalker.z = sz;
      if ((stalker.stepT -= dt) <= 0) {
        stalker.stepT = Math.max(0.32, 0.72 - (1 - Math.min(1, d / 14)) * 0.34);
        c.audio.play('horror_stomp', { x: stalker.x, z: stalker.z, gain: Math.min(1, 0.35 + (1 - d / 16) * 0.7) });
      }
    } else {
      stalker.hideT += dt;
      if (stalker.hideT > (hard ? 4.2 : 3.1)) {
        clearStalker();
        stalker = { b: null, x: 0, z: 0, cd: (hard ? 14 : 22) + Math.random() * 10, hideT: 0, active: false, floor: me.f, hitCd: 0 };
        H?.subtitle('', '…발소리가 멀어지며 어둠 속으로 사라졌다.', 3200);
        return;
      }
    }

    const b = stalker.b;
    const base = c.space().base(stalker.x, stalker.z);
    b.t += dt;
    b.u.uT.value = b.t;
    b.u.uSway.value = Math.sin(b.t * 3.4) * 0.065;
    b.u.uFade.value = d > 13 ? Math.max(0.25, 1 - (d - 13) / 6) : 0.96;
    b.u.tint.value.setRGB(...c.lightAt(stalker.x, stalker.z));
    b.place(stalker.x, Math.max(0, base), stalker.z, c.camera.position.x, c.camera.position.z);

    const ten = Math.max(0, Math.min(1, 1 - (d - 1.5) / 11));
    H?.setTension(ten);

    if (d < 1.18 && stalker.hitCd <= 0) {
      encounters++;
      if (coop && !net.solo) net.send({ t: 'esc', k: 'enc', floor: me.f });
      H?.scare('…찾았다… 왜 도망쳐…?', { speaker: '04:04 잔류자', blackout: 0.95, red: true, ms: 4200, jump: 'face' });
      const [px, pz] = c.space().snap(me.pos.x + (dx / d) * 2.8, me.pos.z + (dz / d) * 2.8);
      me.pos.x = px;
      me.pos.z = pz;
      clearStalker();
      stalker = { b: null, x: 0, z: 0, cd: hard ? 16 : 22, hideT: 0, active: false, floor: me.f, hitCd: 3 };
    }
  }

  return {
    items: [{
      id: 'escape',
      icon: 'horror',
      n: '심야 사옥 탈출',
      alone: true,
      solo: true,
      d() {
        if (active) return `진행 중 · CH.${ch}/5${coop ? ` (협동 ${members.length}명)` : ''}`;
        if (!net.solo && coopLive?.live) return `협동 진행 중 (${coopLive.n}명 · CH.${coopLive.ch}/5) · 바로 합류`;
        return '공포 스토리 + 협동 방탈출 · 3가지 엔딩';
      },
      run: openDossier,
    }],
    state(s) {
      if (s.esc) handleEsc(s.esc);
    },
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
      let near = null, nd = 7, secNear = 99;
      for (const e of props.values()) {
        const bob = Math.sin(t * 2.4 + e.x) * 0.05;
        e.b.u.tint.value.setRGB(1, e.node.battery ? 1 : 0.92, e.node.secret ? 0.78 : 0.88);
        e.b.place(e.x, e.y + bob, e.z, c.camera.position.x, c.camera.position.z);
        const d = Math.hypot(e.x - me.pos.x, e.z - me.pos.z);
        if (d < nd) { nd = d; near = e; }
        if (e.node.secret && d < secNear) secNear = d;
      }
      horror()?.setEmf(secNear < 4.5 ? 4 : secNear < 9 ? 3 : 1);
      if ((sparkT -= dt) <= 0 && near) {
        sparkT = 3.2;
        c.marks.add(near.x, near.y + 0.42, near.z, near.node.puzzle ? '!' : near.node.battery ? '+' : '★', 0, 0.22, 0, 1.2, 0.16);
      }
      checkMirror();
      updateStalker(dt);
    },
    key(e) {
      if (e.key === 'Escape' && pane) { c.click(); pane.close(); return true; }
      return false;
    },
    reset() {
      active = false;
      coop = false;
      scen = null;
      coopLive = null;
      clearProps();
      clearStalker();
      c.status('escape', null);
      pane?.close(true);
      pane = null;
    },
  };
}
