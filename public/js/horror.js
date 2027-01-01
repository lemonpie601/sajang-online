// 실사 공포 테마 엔진: 광학 손전등 렌즈 쿠키 + 듀얼 빔 관성 손전등(F), WebGL 시네마 색보정/색수차/ISO 노이즈,
// 픽셀 조명 기반 실사 4종 60fps 점프스케어, 3D 부유 먼지, 바디캠 REC + 실시간 ECG + EMF, 배터리·이성(SAN), 실사 데칼/환영, 카메라 흔들림.
import * as THREE from 'three';
import { MODE, LF } from './world/materials.js';
import { Billboard } from './actor.js';
import { h, isOpen, toast } from './ui.js';
import { icon } from './icons.js';

const V3 = THREE.Vector3;
const COLD_FOG = new THREE.Color('#040508');
const RED_FOG = new THREE.Color('#1d0407');
const COLD_HEMI = new THREE.Color('#161c2a');
const RED_HEMI = new THREE.Color('#6a1216');
const TMP_COL = new THREE.Color();
const CAM_DIR = new V3();
const AIM_DIR = new V3(0, 0, -1);
const TO_PT = new V3();

const typing = () => /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const SCARE_KEY = 'sajang-scare-lv';

const HALLUCINATIONS = [
  '뒤돌아보지 마',
  '04:04',
  '아직 퇴근 시간이 아니야',
  '거울 속 그림자가 늦게 움직였다',
  '누군가 등 뒤에 서 있다',
  'SC-00-0404',
  '엘리베이터를 타지 마',
  '네 이름을 불러도 대답하지 마',
  '나를 두고 가지 마',
];

const FLOOR_DECALS = {
  '1F': [
    [862, 860, 'prints', 0], [862, 740, 'prints', 0], [660, 620, 'prints', 90],
    [705, 505, 'wall', '거울 속을 보지 마'], [862, 650, 'wall', '04:04 퇴근 불가'],
    [1220, 825, 'wall', '뒤돌아보지 마'], [460, 640, 'wall', '아직 여기 있어'],
    [955, 430, 'hand', 0], [520, 520, 'hand', 0],
  ],
  '2F': [
    [890, 730, 'prints', 90], [680, 730, 'prints', 90], [560, 520, 'prints', 0],
    [730, 560, 'wall', '거울이 늦게 따라온다'], [470, 740, 'wall', '손전등을 꺼라'],
    [1020, 740, 'wall', 'SC-00-0404'], [835, 505, 'hand', 0],
  ],
  '3F': [
    [860, 725, 'prints', 90], [680, 510, 'prints', 0], [1040, 520, 'prints', 0],
    [1090, 694, 'wall', '실물 확인 불가'], [860, 705, 'wall', '내 기록을 보지 마'],
    [590, 505, 'wall', '04:04'], [888, 792, 'hand', 0],
  ],
  RF: [
    [895, 640, 'prints', 0], [1100, 390, 'prints', 90],
    [895, 675, 'wall', '돌아가지 마'], [1310, 260, 'wall', '404V'], [1335, 290, 'hand', 0],
  ],
};

/* ── 결정적 해시 & 유기적 fbm 노이즈 (실사 질감/피부/먼지/균열 합성) ── */
const hash2 = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x, y) {
  return vnoise(x, y) * 0.55 + vnoise(x * 2.13 + 7.1, y * 2.13 + 3.4) * 0.28 + vnoise(x * 4.31 + 1.9, y * 4.31 + 9.2) * 0.17;
}

/* ── 실사 광학 손전등 렌즈 프로젝션 쿠키 텍스처 ── */
let torchCookie = null;
function getTorchCookie() {
  if (torchCookie) return torchCookie;
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), id = g.createImageData(N, N), d = id.data;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = (x / (N - 1)) * 2 - 1, dy = (y / (N - 1)) * 2 - 1, r = Math.hypot(dx, dy);
      if (r >= 1) { const i = (y * N + x) * 4; d[i + 3] = 255; continue; }
      // 실제 반사경 손전등: 뜨거운 LED 코어 + 부드러운 외곽 확산 + 미세한 동심원 반사링
      const core = Math.exp(-r * r * 7.2);
      const mid = Math.exp(-r * r * 2.2) * 0.55;
      const ring = Math.exp(-Math.pow((r - 0.72) / 0.055, 2)) * 0.16;
      const edge = Math.max(0, 1 - Math.pow(r, 4.2));
      const speck = 0.94 + 0.12 * vnoise(x * 0.12, y * 0.12);
      const v = Math.min(1, (core + mid + ring) * edge * speck);
      // 중심은 따뜻한 5000K 백색, 가장자리는 살짝 차가운 렌즈 색수차
      const i = (y * N + x) * 4;
      d[i] = Math.round(Math.min(1, v * (1.03 - r * 0.07)) * 255);
      d[i + 1] = Math.round(Math.min(1, v * (0.98 - r * 0.03)) * 255);
      d[i + 2] = Math.round(Math.min(1, v * (0.9 + r * 0.14)) * 255);
      d[i + 3] = 255;
    }
  }
  g.putImageData(id, 0, 0);
  torchCookie = new THREE.CanvasTexture(c);
  torchCookie.colorSpace = THREE.SRGBColorSpace;
  return torchCookie;
}

/* ── 실사 3D 데칼: 구두 밑창 핏자국, 번진 벽면 손자국, 긁힌 낙서, 흐릿한 복도 환영 ── */
let printTex = null, dustTex = null, handArt = null, phantomArt = null;
function getPrintTex() {
  if (printTex) return printTex;
  const c = document.createElement('canvas'); c.width = 160; c.height = 320;
  const g = c.getContext('2d');
  const boot = (cx, cy, s) => {
    g.save(); g.translate(cx, cy); g.scale(s, 1);
    // 앞굽 + 뒤꿈치 실사 러그 패턴
    const fillDark = (a) => `rgba(68,9,12,${a})`;
    g.fillStyle = fillDark(0.76);
    g.beginPath(); g.ellipse(0, -18, 17, 30, 0.07, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.roundRect(-13, 18, 26, 22, 7); g.fill();
    // 밑창 홈(트레드) 파내기
    g.globalCompositeOperation = 'destination-out';
    for (let y = -42; y <= 6; y += 8) g.fillRect(-20, y, 40, 2.6);
    g.fillRect(-16, 25, 32, 2.4); g.fillRect(-16, 33, 32, 2.4);
    g.globalCompositeOperation = 'source-over';
    // 번진 젖은 끌림 자국 & 산화 암적색 테두리
    g.fillStyle = 'rgba(42,5,7,0.44)';
    g.beginPath(); g.ellipse(2, -14, 15, 27, 0.07, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 18; i++) {
      const a = hash2(i, cx) * Math.PI * 2, rad = 12 + hash2(cy, i) * 26;
      g.fillStyle = `rgba(56,7,10,${0.25 + hash2(i, i) * 0.45})`;
      g.beginPath(); g.arc(Math.cos(a) * rad, Math.sin(a) * rad * 1.3, 1 + hash2(i + 3, cy) * 2.5, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  };
  boot(52, 78, 1); boot(106, 230, -1);
  printTex = new THREE.CanvasTexture(c);
  printTex.colorSpace = THREE.SRGBColorSpace;
  return printTex;
}

function getDustTex() {
  if (dustTex) return dustTex;
  const c = document.createElement('canvas'); c.width = 32; c.height = 32;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(16, 16, 0, 16, 16, 15);
  rg.addColorStop(0, 'rgba(245,235,222,0.88)'); rg.addColorStop(0.42, 'rgba(195,190,185,0.28)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 32, 32);
  dustTex = new THREE.CanvasTexture(c);
  return dustTex;
}

function getHandArt() {
  if (handArt) return handArt;
  const c = document.createElement('canvas'); c.width = 192; c.height = 240;
  const g = c.getContext('2d');
  // 벽을 짚고 미끄러진 듯한 실사 암적색 손자국
  const blot = (x, y, rx, ry, rot, a) => {
    g.save(); g.translate(x, y); g.rotate(rot);
    const rg = g.createRadialGradient(0, 0, 1, 0, 0, Math.max(rx, ry));
    rg.addColorStop(0, `rgba(64,7,10,${a})`); rg.addColorStop(0.7, `rgba(96,12,16,${a * 0.78})`); rg.addColorStop(1, 'rgba(55,6,8,0)');
    g.fillStyle = rg; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  };
  blot(88, 132, 32, 34, -0.1, 0.85); blot(104, 146, 22, 24, 0.15, 0.72);
  // 마디가 나뉜 다섯 손가락 + 아래로 끌린 번짐
  const fs = [
    [[54, 126], [42, 102], [32, 82]],
    [[68, 102], [60, 68], [54, 38]],
    [[88, 96], [86, 58], [86, 24]],
    [[108, 102], [114, 66], [118, 36]],
    [[122, 118], [134, 88], [142, 62]],
  ];
  for (const segs of fs) {
    for (let i = 0; i < segs.length; i++) {
      const [x, y] = segs[i];
      blot(x, y, 7.5 - i * 0.9, 13 - i * 1.4, (x - 88) * 0.004, 0.82 - i * 0.08);
      // 손가락이 아래로 미끄러진 핏줄기
      g.fillStyle = 'rgba(72,8,11,0.34)';
      g.fillRect(x - 2.5, y, 5, 22 + i * 10);
    }
  }
  // 손바닥 중앙 빈 틈(아치)
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = 'rgba(0,0,0,0.52)';
  g.beginPath(); g.ellipse(90, 130, 12, 14, -0.1, 0, Math.PI * 2); g.fill();
  g.globalCompositeOperation = 'source-over';
  handArt = c;
  return c;
}

const graffitiCache = new Map();
function makeGraffiti(text) {
  if (graffitiCache.has(text)) return graffitiCache.get(text);
  const c = document.createElement('canvas'); c.width = 420; c.height = 140;
  const g = c.getContext('2d');
  // 네온 발광 없이 벽에 거칠게 문질러 쓴 듯한 건조 혈흔/목탄 필체
  g.font = '700 34px "Noto Serif KR", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let p = 0; p < 3; p++) {
    g.save();
    g.translate(210 + (p - 1) * 1.2, 56 + (p - 1) * 0.9);
    g.rotate(-0.04 + (p - 1) * 0.006);
    g.fillStyle = p === 0 ? 'rgba(42,6,8,0.55)' : p === 1 ? 'rgba(104,13,17,0.82)' : 'rgba(74,9,12,0.45)';
    g.fillText(text, 0, 0);
    g.restore();
  }
  // 벽면 미세 얼룩 & 자연스럽게 마른 방울
  g.fillStyle = 'rgba(78,9,12,0.58)';
  for (let i = 0; i < 10; i++) {
    const x = 68 + i * 31 + ((i * 11) % 13), h0 = 8 + ((i * 17) % 34);
    g.fillRect(x, 66, 1.8, h0);
    g.beginPath(); g.arc(x + 0.9, 66 + h0, 1.7, 0, Math.PI * 2); g.fill();
  }
  // 거친 페인트/석고 벗겨짐 노이즈 마스크
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 240; i++) {
    g.fillStyle = `rgba(0,0,0,${0.15 + hash2(i, text.length) * 0.45})`;
    g.fillRect(hash2(i * 3, 1) * 420, hash2(1, i * 5) * 140, 2 + hash2(i, 7) * 5, 1.5 + hash2(i, 9) * 3);
  }
  g.globalCompositeOperation = 'source-over';
  graffitiCache.set(text, c);
  return c;
}

function getPhantomArt() {
  if (phantomArt) return phantomArt;
  // 실사 야간투시/어둠 속 사람 실루엣 (만화식 빨간 점 대신 플래시 반사 창백한 안광)
  const W = 224, H = 384, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), id = g.createImageData(W, H), d = id.data;
  for (let y = 0; y < H; y++) {
    const ny = y / H;
    for (let x = 0; x < W; x++) {
      const nx = (x / W) * 2 - 1;
      // 약간 기운 머리 + 좁아지는 목 + 코트 어깨와 밑단
      const hx = nx - 0.04, hy = (ny - 0.16) / 0.095;
      const head = 1 - Math.hypot(hx / 0.22, hy);
      const neck = 1 - Math.max(Math.abs(nx - 0.02) / 0.11, Math.abs(ny - 0.26) / 0.04);
      const coatW = ny < 0.27 ? 0 : 0.42 + (ny - 0.27) * 0.22 + Math.sin(ny * 14) * 0.02;
      const body = ny >= 0.27 && ny < 0.94 ? 1 - Math.abs(nx) / coatW : -1;
      const shape = Math.max(head, neck, body);
      const n = fbm(x * 0.045, y * 0.045);
      const mask = Math.max(0, Math.min(1, (shape + (n - 0.5) * 0.16) * 7.5)) * (ny > 0.78 ? Math.max(0, 1 - (ny - 0.78) / 0.18) : 1);
      if (mask <= 0.01) continue;
      // 젖은 검은 모직 코트 음영 + 미세한 외곽 림라이트
      const rim = Math.max(0, 1 - shape * 3.2) * 0.16;
      const fold = 0.04 + n * 0.07 + rim;
      let r = fold * 0.92, gr = fold * 0.95, b = fold * 1.05;
      // 플래시에 살짝 반사되는 창백한 눈동자 반사광
      const eL = Math.hypot((nx + 0.055) * 18, (ny - 0.155) * 34);
      const eR = Math.hypot((nx - 0.095) * 18, (ny - 0.16) * 34);
      const eye = Math.max(Math.exp(-eL * eL * 1.8), Math.exp(-eR * eR * 1.8));
      if (eye > 0.02) { r += eye * 0.72; gr += eye * 0.76; b += eye * 0.78; }
      const i = (y * W + x) * 4;
      d[i] = Math.min(255, Math.round(r * 255));
      d[i + 1] = Math.min(255, Math.round(gr * 255));
      d[i + 2] = Math.min(255, Math.round(b * 255));
      d[i + 3] = Math.min(255, Math.round(mask * 238));
    }
  }
  g.putImageData(id, 0, 0);
  phantomArt = c;
  return c;
}

/* ── 실사 4종 점프스케어 프리베이크 (3D 해부학 높이맵 + 플래시 직사광 + 피부/유리/적외선 질감) ── */
const scareFrames = {};
function bakeFaceScare() {
  if (scareFrames.face) return scareFrames.face;
  const W = 420, H = 360, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), id = g.createImageData(W, H), d = id.data;
  // 해부학적 얼굴 높이 함수 (광대, 콧대, 깊이 패인 안와, 턱, 찢어진 입)
  const faceH = (x, y) => {
    const oval = 1 - (x * x / 0.30 + y * y / 0.62);
    if (oval <= 0) return 0;
    let h0 = Math.pow(oval, 0.55) * 0.85;
    // 이마 & 광대뼈 돌출
    h0 += Math.exp(-((y + 0.34) ** 2) / 0.06 - (x * x) / 0.16) * 0.22;
    h0 += Math.exp(-((y - 0.05) ** 2) / 0.032 - ((Math.abs(x) - 0.27) ** 2) / 0.025) * 0.24;
    // 콧대 & 콧방울
    h0 += Math.exp(-(x * x) / 0.008 - ((y - 0.02) ** 2) / 0.045) * 0.32;
    // 깊이 패인 눈구멍 (안와 함몰)
    const sL = Math.exp(-(((x + 0.18) ** 2) / 0.015 + ((y + 0.13) ** 2) / 0.01));
    const sR = Math.exp(-(((x - 0.18) ** 2) / 0.015 + ((y + 0.13) ** 2) / 0.01));
    h0 -= (sL + sR) * 0.58;
    // 움푹 패인 볼 & 관자놀이
    h0 -= Math.exp(-(((Math.abs(x) - 0.31) ** 2) / 0.018 + ((y - 0.26) ** 2) / 0.032)) * 0.28;
    // 아래로 길게 벌어진 검은 입구멍
    const mouth = Math.exp(-((x * x) / 0.032 + ((y - 0.38) ** 2) / 0.042));
    h0 -= mouth * 0.95;
    return h0;
  };
  const eps = 0.006;
  for (let py = 0; py < H; py++) {
    const y = (py / H) * 2 - 1;
    for (let px = 0; px < W; px++) {
      const x = ((px / W) * 2 - 1) * (W / H);
      const n = fbm(px * 0.045, py * 0.045);
      const fine = vnoise(px * 0.26, py * 0.26);
      const h0 = faceH(x, y);
      let r = 0.012, gr = 0.013, b = 0.016;

      if (h0 > 0.02) {
        // 법선 벡터 기반 카메라 플래시 직사광 (정면 약간 위에서 강하게 내리꽂는 플래시)
        const hx = (faceH(x + eps, y) - faceH(x - eps, y)) / (2 * eps);
        const hy = (faceH(x, y + eps) - faceH(x, y - eps)) / (2 * eps);
        const len = Math.hypot(hx, hy, 1);
        const nx = -hx / len, ny = -hy / len, nz = 1 / len;
        const flash = Math.max(0, nx * 0.08 + ny * -0.18 + nz * 0.98);
        const rim = Math.pow(1 - nz, 2.2) * 0.14;
        // 핏기 없고 얼룩진 창백한 사체 피부톤 + 미세 모공 노이즈
        const skin = Math.pow(flash, 1.85) * (0.78 + n * 0.28) * (0.9 + fine * 0.16) + rim;
        const bruise = Math.max(0, fbm(px * 0.028 + 11, py * 0.028 + 5) - 0.52) * 0.7;
        r = skin * (0.76 - bruise * 0.35);
        gr = skin * (0.74 - bruise * 0.42);
        b = skin * (0.73 - bruise * 0.3);

        // 눈구멍 암부 & 젖은 흰자/동공 플래시 반사광
        const dL = Math.hypot((x + 0.18) * 1.15, (y + 0.13) * 1.85);
        const dR = Math.hypot((x - 0.18) * 1.15, (y + 0.13) * 1.85);
        const dEye = Math.min(dL, dR);
        if (dEye < 0.145) {
          const sock = Math.max(0, (dEye - 0.085) / 0.06);
          r *= sock * 0.25; gr *= sock * 0.24; b *= sock * 0.26;
          if (dEye < 0.088) {
            // 창백하고 충혈된 흰자 + 짙은 동공 + 날카로운 흰색 플래시 캐치라이트
            const sclera = Math.max(0, 1 - dEye / 0.088);
            const pupil = dEye < 0.036 ? 0.05 : 1;
            const vein = dEye > 0.04 ? Math.max(0, vnoise(px * 0.22, py * 0.22) - 0.55) * 0.5 : 0;
            r = (0.48 + vein) * sclera * pupil;
            gr = (0.45 - vein * 0.3) * sclera * pupil;
            b = (0.44 - vein * 0.3) * sclera * pupil;
            const spL = Math.hypot((x + 0.168) * 28, (y + 0.142) * 28);
            const spR = Math.hypot((x - 0.192) * 28, (y + 0.142) * 28);
            const spec = Math.max(Math.exp(-spL * spL), Math.exp(-spR * spR));
            r += spec * 0.95; gr += spec * 0.96; b += spec * 0.98;
          }
        }

        // 깊이 벌어진 검은 입 안쪽 + 흐릿한 윗니 그림자
        const dMouth = Math.hypot(x / 0.18, (y - 0.38) / 0.21);
        if (dMouth < 1.0) {
          const mEdge = Math.pow(dMouth, 2.5);
          r *= mEdge * 0.18; gr *= mEdge * 0.12; b *= mEdge * 0.13;
          if (dMouth < 0.82 && y > 0.2 && y < 0.27) {
            const tooth = (Math.sin(x * 115) * 0.5 + 0.5) * Math.max(0, 1 - Math.abs(x) / 0.14);
            r += tooth * 0.28; gr += tooth * 0.26; b += tooth * 0.23;
          }
        }
      }

      // 젖어서 얼굴 양옆과 이마에 엉겨 붙은 검은 머리카락 가닥
      const hairBand = Math.abs(x) > 0.36 || y < -0.52;
      const strand = vnoise(x * 38 + Math.sin(y * 7) * 1.4, y * 4.5);
      if ((hairBand && strand > 0.34) || (y < -0.25 && Math.abs(x) > 0.2 && strand > 0.62)) {
        const hk = 0.08 + (1 - strand) * 0.14;
        r *= hk; gr *= hk; b *= hk;
      }

      // 고감도 카메라 센서 입자 + 암부 비네트
      const vig = Math.max(0, 1 - (x * x + y * y) * 0.52);
      const grain = (hash2(px, py) - 0.5) * 0.07;
      const i = (py * W + px) * 4;
      d[i] = Math.max(0, Math.min(255, Math.round((r * vig + grain) * 255)));
      d[i + 1] = Math.max(0, Math.min(255, Math.round((gr * vig + grain) * 255)));
      d[i + 2] = Math.max(0, Math.min(255, Math.round((b * vig + grain) * 255)));
      d[i + 3] = 255;
    }
  }
  g.putImageData(id, 0, 0);
  scareFrames.face = c;
  return c;
}

function bakeMirrorScare() {
  if (scareFrames.mirror) return scareFrames.mirror;
  const W = 420, H = 360, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  // 어둡고 김 서린 욕실 거울 바탕 + 배후 실사 얼굴의 희미한 반사
  g.fillStyle = '#090c10'; g.fillRect(0, 0, W, H);
  g.save(); g.globalAlpha = 0.65; g.drawImage(bakeFaceScare(), 20, -10, W - 40, H + 20); g.restore();
  // 김 서림 안개 레이어
  const id = g.getImageData(0, 0, W, H), d = id.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const f = fbm(x * 0.025, y * 0.025), i = (y * W + x) * 4;
    const mist = f * 38;
    d[i] = Math.min(255, d[i] * 0.85 + mist * 0.88);
    d[i + 1] = Math.min(255, d[i + 1] * 0.9 + mist * 0.95);
    d[i + 2] = Math.min(255, d[i + 2] * 0.96 + mist * 1.05);
  }
  g.putImageData(id, 0, 0);
  // 유리에 꾹 눌린 두 손바닥 자국
  const hArt = getHandArt();
  g.save(); g.globalAlpha = 0.72; g.filter = 'grayscale(0.6) brightness(1.4)';
  g.drawImage(hArt, 18, 95, 130, 165);
  g.translate(W, 0); g.scale(-1, 1);
  g.drawImage(hArt, 18, 95, 130, 165);
  g.restore();
  // 실사 유리 파열 균열 (이중 반사선 + 꺾인 가지 균열)
  const cx = W * 0.52, cy = H * 0.44;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + hash2(i, 4) * 0.22;
    let x = cx, y = cy;
    for (let s = 0; s < 5; s++) {
      const len = 26 + hash2(i, s) * 52, ang = a + (hash2(s, i) - 0.5) * 0.28;
      const nx = x + Math.cos(ang) * len, ny = y + Math.sin(ang) * len;
      g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = 2.6 - s * 0.35;
      g.beginPath(); g.moveTo(x + 1.5, y + 1.5); g.lineTo(nx + 1.5, ny + 1.5); g.stroke();
      g.strokeStyle = 'rgba(220,236,248,0.88)'; g.lineWidth = 1.6 - s * 0.22;
      g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      x = nx; y = ny;
    }
  }
  scareFrames.mirror = c;
  return c;
}

function bakeHandsScare() {
  if (scareFrames.hands) return scareFrames.hands;
  const W = 420, H = 360, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#030305'; g.fillRect(0, 0, W, H);
  // 중앙 어둠 속 흐릿한 얼굴
  g.save(); g.globalAlpha = 0.52; g.drawImage(bakeFaceScare(), 60, 28, W - 120, H - 56); g.restore();
  // 사방에서 플래시 빛 속으로 뻗어 들어오는 창백하고 사실적인 손가락들
  const total = 14;
  for (let i = 0; i < total; i++) {
    const a = (i / total) * Math.PI * 2 + (hash2(i, 9) - 0.5) * 0.2;
    const dist = 74 + hash2(i, 3) * 34;
    const hx = W / 2 + Math.cos(a) * dist, hy = H / 2 + Math.sin(a) * dist * 0.85;
    g.save(); g.translate(hx, hy); g.rotate(a + Math.PI);
    // 팔목 & 손등 입체 그라데이션
    const ag = g.createLinearGradient(-180, 0, 48, 0);
    ag.addColorStop(0, '#040406'); ag.addColorStop(0.55, '#2b2829'); ag.addColorStop(0.88, '#8d8580'); ag.addColorStop(1, '#544a48');
    g.fillStyle = ag;
    g.beginPath(); g.roundRect(-190, -18, 200, 36, 12); g.fill();
    for (let f = -2; f <= 2; f++) {
      const flen = 56 - Math.abs(f) * 8;
      const fg = g.createLinearGradient(0, f * 7, flen, f * 12);
      fg.addColorStop(0, '#6a625e'); fg.addColorStop(0.7, '#a89f99'); fg.addColorStop(1, '#3a2b2a');
      g.strokeStyle = fg; g.lineWidth = 8.5 - Math.abs(f) * 0.6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, f * 6.5); g.quadraticCurveTo(flen * 0.5, f * 10, flen, f * 13); g.stroke();
      // 어두운 손톱 끝
      g.fillStyle = '#1b1416'; g.beginPath(); g.arc(flen, f * 13, 3.2, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
  scareFrames.hands = c;
  return c;
}

function bakeStaticScare() {
  if (scareFrames.static) return scareFrames.static;
  const W = 420, H = 360, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  // 실제 적외선(IR) CCTV 야간투시 배경 + 과노출된 잔류자 초근접
  g.fillStyle = '#070a09'; g.fillRect(0, 0, W, H);
  // 복도 소실점 원근선
  g.strokeStyle = 'rgba(130,155,140,0.16)'; g.lineWidth = 1.5;
  for (const [x1, y1, x2, y2] of [[0, 0, 165, 130], [W, 0, 255, 130], [0, H, 165, 250], [W, H, 255, 250]]) {
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  }
  g.save();
  g.filter = 'grayscale(1) contrast(1.65) brightness(1.08)';
  g.drawImage(bakeFaceScare(), 10, 0, W - 20, H);
  g.restore();
  // 적외선 CCTV 특유의 차가운 녹회색 톤 + OSD 텍스트
  g.fillStyle = 'rgba(42,72,56,0.22)'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(235,245,238,0.88)'; g.font = '700 18px monospace';
  g.fillText('CH-04  CORRIDOR  IR-NIGHT', 18, 30);
  g.fillText('2027-01-01  04:04:04', 18, H - 20);
  g.fillStyle = 'rgba(235,62,68,0.9)'; g.font = '900 22px monospace';
  g.fillText('SIGNAL HIJACK // SC-00-0404', 18, H - 46);
  scareFrames.static = c;
  return c;
}

function renderJumpscare(cv, type, u, now) {
  const W = cv.width, H = cv.height, g = cv.getContext('2d');
  const src = type === 'mirror' ? bakeMirrorScare() : type === 'hands' ? bakeHandsScare() : type === 'static' ? bakeStaticScare() : bakeFaceScare();
  const lunge = 0.92 + Math.pow(Math.min(1, u * 1.45), 0.5) * 0.56;
  const shake = (1 - u * 0.35) * 24;
  const jx = (Math.random() - 0.5) * shake;
  const jy = (Math.random() - 0.5) * shake;
  const rot = (Math.random() - 0.5) * 0.065;

  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#020203';
  g.fillRect(0, 0, W, H);

  // 모션 블러 잔상 + 주 실사 프레임 돌진
  const drawLayer = (sc, ox, oy, alpha, comp = 'source-over') => {
    g.save();
    g.globalAlpha = alpha;
    g.globalCompositeOperation = comp;
    g.translate(W / 2 + ox, H / 2 + oy);
    g.rotate(rot);
    g.scale(sc, sc);
    g.drawImage(src, -W / 2, -H / 2, W, H);
    g.restore();
  };
  drawLayer(lunge * 1.07, jx * 1.4, jy * 1.4, 0.32);
  drawLayer(lunge, jx, jy, 0.98);
  // 미세 RGB 색수차 분리 (카메라 충격 광학 왜곡)
  drawLayer(lunge * 1.015, jx - 7, jy, 0.2, 'screen');

  // 카메라 플래시 과노출 스트로보 (초반 0.14초 강한 백색 플래시 → 암전 깜빡임)
  if (u < 0.12) {
    g.fillStyle = `rgba(255,248,242,${(1 - u / 0.12) * 0.62})`;
    g.fillRect(0, 0, W, H);
  } else if (Math.sin(now * 0.095) > 0.65) {
    g.fillStyle = type === 'static' ? 'rgba(215,235,220,0.16)' : 'rgba(170,16,22,0.22)';
    g.fillRect(0, 0, W, H);
  }

  // 아날로그 테이프 찢김 슬라이스 (2~3줄만 자연스럽게)
  for (let i = 0; i < 4; i++) {
    const sy = (Math.random() * H) | 0, sh = 4 + ((Math.random() * 14) | 0);
    const sx = (Math.random() - 0.5) * 44;
    g.drawImage(cv, 0, sy, W, sh, sx, sy, W, sh);
  }
}

export function createHorror({ scene, camera, light, audio, me, fl, space, fx, onChange }) {
  // 실사 광학 렌즈 쿠키 손전등(중심 코어) + 부드러운 외곽 확산 + 근거리 바운스 + 비상 적색등
  const spot = new THREE.SpotLight('#fff4e2', 0, 26, 0.44, 0.62, 1.25);
  if (!MODE.lite) spot.map = getTorchCookie();
  const spill = new THREE.SpotLight('#ffe2bd', 0, 17, 0.84, 0.94, 1.55);
  const target = new THREE.Object3D();
  spot.target = target;
  spill.target = target;
  const glow = new THREE.PointLight('#ffe4c2', 0, 4.8, 1.7);
  const alertLight = new THREE.PointLight('#b8181c', 0, 16, 1.5);
  spot.visible = spill.visible = glow.visible = alertLight.visible = false;
  scene.add(spot, spill, target, glow, alertLight);

  // 어둠 속 부유 먼지 입자 (90개, 단일 draw call)
  const MOTE_N = 90;
  const motePos = new Float32Array(MOTE_N * 3);
  const moteSeed = new Float32Array(MOTE_N);
  for (let i = 0; i < MOTE_N; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 10;
    motePos[i * 3 + 1] = 0.25 + Math.random() * 2.5;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 10;
    moteSeed[i] = Math.random() * 6.28;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({ size: 0.055, map: getDustTex(), transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, color: '#dfd5cb' });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  motes.visible = false;
  scene.add(motes);

  // 3D 공포 데칼 & 환영 컨테이너
  const decorGroup = new THREE.Group();
  scene.add(decorGroup);
  const decalBills = [];
  let decorFloor = '';
  let phantom = null;

  // 화면 오버레이
  const vig = h('div', { className: 'hVig' });
  const corners = h('div', { className: 'hFrame' }, h('i'), h('i'), h('i'), h('i'));
  const pulse = h('div', { className: 'hPulse' });
  const glitch = h('div', { className: 'hGlitch' });
  const hallu = h('div', { className: 'hHallu', hidden: true });
  const jumpCv = document.createElement('canvas');
  jumpCv.className = 'hJump';
  jumpCv.width = 720;
  jumpCv.height = 540;
  jumpCv.hidden = true;

  // 바디캠 REC 상단 상태바 + 실시간 ECG + EMF
  const ecgCv = document.createElement('canvas');
  ecgCv.className = 'hcEcg';
  ecgCv.width = 72;
  ecgCv.height = 20;
  const ecgCtx = ecgCv.getContext('2d');
  const ecgBuf = new Float32Array(72);

  const camTime = h('span', { className: 'hcTime', textContent: '04:04:00' });
  const camZone = h('span', { className: 'hcZone', textContent: 'AXON-1F' });
  const camBpm = h('span', { className: 'hcBpm', textContent: '♥ 72' });
  const camEmf = h('span', { className: 'hcEmf', textContent: 'EMF 1' });
  const camBat = h('span', { className: 'hcBat', textContent: 'BAT 100%' });
  const camSan = h('span', { className: 'hcSan', textContent: 'SAN 100%' });
  const camBar = h('div', { className: 'hCam' },
    h('span', { className: 'hcRec' }, h('i'), 'REC'),
    camTime,
    camZone,
    ecgCv,
    camBpm,
    camEmf,
    camBat,
    camSan,
  );

  const subWho = h('b');
  const subTxt = h('span');
  const sub = h('div', { className: 'hSub', hidden: true }, subWho, subTxt);
  const fxEl = h('div', { id: 'horrorFx', 'aria-hidden': 'true', hidden: true }, vig, corners, pulse, camBar, hallu, jumpCv, glitch, sub);
  document.body.append(fxEl);

  const torchLabel = h('span', { textContent: '손전등 켜짐' });
  const torchBtn = h('button', {
    type: 'button',
    id: 'hTorchBtn',
    hidden: true,
    'aria-pressed': 'true',
    onclick: () => toggleTorch(),
  }, icon('torch'), torchLabel, h('kbd', { textContent: 'F', 'aria-hidden': 'true' }));
  document.querySelector('.hLeft')?.append(torchBtn);

  let scareMode = 'full';
  try { const sv = localStorage.getItem(SCARE_KEY); if (sv === 'full' || sv === 'mild' || sv === 'off') scareMode = sv; } catch {}

  let themeOn = false;
  let storyOn = false;
  let hardcore = false;
  let active = false;
  let torch = true;
  let battery = 100;
  let sanity = 100;
  let alertLv = 0;
  let tension = 0;
  let emfLv = 1;
  let trauma = 0;
  let blackoutT = 0;
  let flickerT = 0;
  let nextFlicker = 12;
  let nextSpook = 18;
  let nextPhantom = 22;
  let beatT = 0;
  let camTick = 0;
  let ecgPhase = 0;
  let subTimer = 0;
  let glitchTimer = 0;
  let halluTimer = 0;
  let phaseT = 0;
  let lampMul = 0.14;
  let jumpState = null;
  let lastJumpAt = 0;

  function syncShader(stress = 0) {
    const post = fx?.();
    const hasWebGlFx = !!(active && post?.on);
    document.documentElement.classList.toggle('horror-fx', hasWebGlFx);
    document.documentElement.classList.toggle('horror-stress', active && stress > 0.35);
    if (post?.m?.last?.uniforms?.uHor) {
      post.m.last.uniforms.uHor.value.set(active ? 1 : 0, active ? stress : 0, phaseT);
    }
  }

  function clearDecor() {
    for (const b of decalBills) b.dispose();
    decalBills.length = 0;
    while (decorGroup.children.length) {
      const m = decorGroup.children.pop();
      m.geometry?.dispose?.();
      m.material?.dispose?.();
    }
    if (phantom?.b) phantom.b.dispose();
    phantom = null;
    decorFloor = '';
  }

  function buildDecor() {
    clearDecor();
    const curFl = fl(), S = space?.();
    if (!active || !curFl || !S) return;
    decorFloor = curFl.f;
    const list = FLOOR_DECALS[decorFloor] || [];
    const pGeo = new THREE.PlaneGeometry(0.68, 1.32);
    pGeo.rotateX(-Math.PI / 2);
    const pMat = new THREE.MeshBasicMaterial({ map: getPrintTex(), transparent: true, depthWrite: false, opacity: 0.78, polygonOffset: true, polygonOffsetFactor: -2 });
    let usedPrint = false;
    for (const [px, py, kind, extra] of list) {
      const [sx, sz] = S.snap(curFl.X(px), curFl.Z(py));
      const baseY = Math.max(0, S.base(sx, sz));
      if (kind === 'prints') {
        const m = new THREE.Mesh(pGeo, pMat);
        m.position.set(sx, baseY + 0.016, sz);
        m.rotation.y = (extra || 0) * Math.PI / 180;
        decorGroup.add(m);
        usedPrint = true;
      } else if (kind === 'wall' || kind === 'hand') {
        const b = new Billboard(scene);
        const cv = kind === 'hand' ? getHandArt() : makeGraffiti(extra);
        b.image(cv, cv.height / (kind === 'hand' ? 0.36 : 0.44));
        b.u.uFade.value = 0.85;
        b.show(true);
        b.userData = { x: sx, y: baseY + (kind === 'hand' ? 1.05 : 1.22), z: sz };
        decalBills.push(b);
      }
    }
    if (!usedPrint) { pGeo.dispose(); pMat.dispose(); }
  }

  function spawnPhantom() {
    const curFl = fl(), S = space?.();
    if (!active || !curFl || !S || phantom) return;
    camera.getWorldDirection(CAM_DIR);
    const spread = (Math.random() - 0.5) * 1.05;
    const ang = Math.atan2(CAM_DIR.x, CAM_DIR.z) + spread;
    const dist = 9 + Math.random() * 4;
    const [sx, sz] = S.snap(me.pos.x + Math.sin(ang) * dist, me.pos.z + Math.cos(ang) * dist);
    if (Math.hypot(sx - me.pos.x, sz - me.pos.z) < 6.2) return;
    const b = new Billboard(scene);
    const art = getPhantomArt();
    b.image(art, art.height / 1.88);
    b.u.uFade.value = 0.86;
    b.show(true);
    phantom = { b, x: sx, z: sz, seenT: 0, ttl: 10, willJump: Math.random() < 0.48 };
  }

  function syncTorchUi() {
    torchBtn.hidden = !active;
    torchBtn.setAttribute('aria-pressed', String(torch));
    torchBtn.classList.toggle('off', !torch);
    torchBtn.classList.toggle('low', storyOn && battery <= 22);
    torchLabel.textContent = storyOn
      ? (torch ? `손전등 ${Math.round(battery)}%` : `손전등 꺼짐 (${Math.round(battery)}%)`)
      : (torch ? '손전등 켜짐' : '손전등 꺼짐');
  }

  function applyActive() {
    const next = themeOn || storyOn;
    if (next === active) { syncTorchUi(); return; }
    active = next;
    document.documentElement.classList.toggle('horror', active);
    fxEl.hidden = !active;
    spot.visible = spill.visible = glow.visible = alertLight.visible = motes.visible = active;
    if (active) {
      torch = true; battery = 100; sanity = 100; trauma = 0;
      camera.getWorldDirection(AIM_DIR);
      nextFlicker = 7 + Math.random() * 9;
      nextSpook = 14 + Math.random() * 14;
      nextPhantom = 16 + Math.random() * 16;
      beatT = 0.5;
      buildDecor();
      // 첫 점프스케어 때 프레임 드랍이 없도록 유휴 시간에 실사 페이스 미리 베이크
      setTimeout(() => { if (active) bakeFaceScare(); }, 350);
    } else {
      alertLv = 0; tension = 0; emfLv = 1; trauma = 0; blackoutT = 0; flickerT = 0; hardcore = false;
      jumpState = null;
      clearDecor();
      sub.hidden = true; hallu.hidden = true; jumpCv.hidden = true;
      clearTimeout(subTimer); clearTimeout(glitchTimer); clearTimeout(halluTimer);
      glitch.classList.remove('on', 'red');
      fxEl.classList.remove('lowSan');
      pulse.style.setProperty('--p', '0');
      if (scene.fog) { scene.fog.color.set('#ffffff'); scene.fog.near = 400; scene.fog.far = 900; }
    }
    syncShader(0);
    syncTorchUi();
    onChange?.(active);
  }

  function toggleTorch(force) {
    if (!active) return;
    const next = force === undefined ? !torch : !!force;
    if (next && storyOn && battery < 3) {
      audio.play('switch', { gain: 0.5 });
      toast('손전등 배터리가 다 닳았어요! 잠시 꺼두면 충전돼요.', 2400);
      return;
    }
    if (next === torch) return;
    torch = next;
    audio.play('switch', { gain: 0.9 });
    syncTorchUi();
  }

  addEventListener('keydown', (e) => {
    if (!active || e.repeat || e.code !== 'KeyF') return;
    if (e.ctrlKey || e.metaKey || e.altKey || typing() || isOpen() || document.body.classList.contains('entering')) return;
    if (document.querySelector('#hud')?.hidden) return;
    e.preventDefault();
    toggleTorch();
  });

  function subtitle(speaker, text, ms = 5200) {
    clearTimeout(subTimer);
    if (!text) { sub.hidden = true; return; }
    subWho.textContent = speaker || '';
    subWho.hidden = !speaker;
    subTxt.textContent = text;
    sub.hidden = false;
    sub.classList.remove('in');
    void sub.offsetWidth;
    sub.classList.add('in');
    subTimer = setTimeout(() => { sub.hidden = true; }, ms);
  }

  function flash(red = false, ms = 320) {
    if (!active) return;
    clearTimeout(glitchTimer);
    glitch.classList.toggle('red', !!red);
    glitch.classList.add('on');
    glitchTimer = setTimeout(() => { glitch.classList.remove('on', 'red'); }, reduced() ? 140 : ms);
  }

  function showHallucination(text) {
    if (!active) return;
    clearTimeout(halluTimer);
    hallu.textContent = text || HALLUCINATIONS[(Math.random() * HALLUCINATIONS.length) | 0];
    hallu.style.left = `${18 + Math.random() * 64}%`;
    hallu.style.top = `${22 + Math.random() * 52}%`;
    hallu.hidden = false;
    hallu.classList.remove('on');
    void hallu.offsetWidth;
    hallu.classList.add('on');
    halluTimer = setTimeout(() => { hallu.hidden = true; }, 1650);
  }

  function jumpscare(type = 'face', { force = false, dur = 0.68 } = {}) {
    if (!active && !force) return;
    const now = performance.now();
    if (!force && now - lastJumpAt < 3800) return;
    lastJumpAt = now;

    if (scareMode === 'off' && !force) {
      flash(true, 260);
      audio.play('horror_stinger', { gain: 0.45 });
      return;
    }

    trauma = Math.min(1, trauma + (scareMode === 'mild' ? 0.45 : 0.95));
    if (type === 'mirror') {
      audio.play('horror_glass', { gain: 0.95 });
      setTimeout(() => audio.play('horror_scream', { gain: scareMode === 'mild' ? 0.45 : 0.8 }), 90);
    } else if (type === 'hands') {
      audio.play('horror_slam', { gain: 1.0 });
      audio.play('horror_scream', { gain: scareMode === 'mild' ? 0.45 : 0.82 });
    } else if (type === 'static') {
      audio.play('horror_hijack', { gain: 0.92 });
      audio.play('horror_stinger', { gain: 0.72 });
    } else {
      audio.play('horror_scream', { gain: scareMode === 'mild' ? 0.5 : 0.95 });
      audio.play('horror_slam', { gain: 0.85 });
    }

    flash(true, Math.round(dur * 1000) + 120);
    if (scareMode === 'mild' || reduced()) return;
    if (storyOn) sanity = Math.max(8, sanity - 14);
    jumpState = { type, t: 0, dur };
    jumpCv.hidden = false;
    renderJumpscare(jumpCv, type, 0.02, now);
  }

  function scare(text, { speaker = '', blackout = 0.55, red = true, ms = 4800, jump = false } = {}) {
    if (!active) return;
    if (jump) jumpscare(typeof jump === 'string' ? jump : 'face');
    else {
      audio.play('horror_stinger', { gain: 0.85 });
      flash(red, 420);
      trauma = Math.min(1, trauma + 0.45);
    }
    blackoutT = Math.max(blackoutT, blackout);
    if (storyOn && !jump) sanity = Math.max(10, sanity - 7);
    if (text) subtitle(speaker, text, ms);
  }

  function flicker(sec = 1.1) {
    if (!active) return;
    flickerT = Math.max(flickerT, sec);
    audio.play('horror_flicker', { gain: 0.65 });
  }

  function dress() {
    if (!active || !light) return;
    const F = fl()?.F;
    const roof = !!F?.roof;
    if (scene.fog) {
      TMP_COL.copy(COLD_FOG).lerp(RED_FOG, alertLv * 0.7);
      scene.fog.color.copy(TMP_COL);
      scene.fog.near = roof ? 3.8 : 1.15;
      scene.fog.far = roof ? 30 : 13.2;
    }
    scene.background = TMP_COL.clone();
    scene.environmentIntensity = MODE.lite ? 0 : 0.055;
    light.sun.intensity = roof ? 0.25 : 0.055;
    light.sun.color.set(alertLv > 0.3 ? '#802424' : '#3d4c6b');
    TMP_COL.copy(COLD_HEMI).lerp(RED_HEMI, alertLv * 0.72);
    light.hemi.color.copy(TMP_COL);
    light.hemi.groundColor.set('#05060a');
    light.hemi.intensity = (MODE.lite ? 0.29 : 0.115) + alertLv * 0.07;
    if (decorFloor !== fl()?.f) buildDecor();
    syncShader(Math.max(tension, alertLv * 0.4));
  }

  function drawEcg(dt, bpm) {
    const rate = bpm / 60;
    ecgPhase += dt * rate;
    const p = ecgPhase % 1;
    let v = 0;
    if (p > 0.08 && p < 0.16) v = Math.sin(((p - 0.08) / 0.08) * Math.PI) * 0.22;
    else if (p >= 0.22 && p < 0.26) v = -0.25;
    else if (p >= 0.26 && p < 0.31) v = 0.95;
    else if (p >= 0.31 && p < 0.36) v = -0.45;
    else if (p >= 0.44 && p < 0.58) v = Math.sin(((p - 0.44) / 0.14) * Math.PI) * 0.32;
    ecgBuf.copyWithin(0, 1);
    ecgBuf[ecgBuf.length - 1] = v;

    ecgCtx.clearRect(0, 0, 72, 20);
    ecgCtx.strokeStyle = bpm >= 120 ? '#ff424e' : bpm >= 95 ? '#f2b84b' : '#57d88a';
    ecgCtx.lineWidth = 1.6;
    ecgCtx.beginPath();
    for (let i = 0; i < 72; i++) {
      const y = 11 - ecgBuf[i] * 8.5;
      if (i === 0) ecgCtx.moveTo(i, y); else ecgCtx.lineTo(i, y);
    }
    ecgCtx.stroke();
  }

  function update(dt) {
    if (!active) return;
    phaseT += dt;
    if (blackoutT > 0) blackoutT = Math.max(0, blackoutT - dt);
    if (flickerT > 0) flickerT = Math.max(0, flickerT - dt);
    if (trauma > 0) trauma = Math.max(0, trauma - dt * 1.45);
    if (fl() && decorFloor !== fl().f) buildDecor();

    if (jumpState) {
      jumpState.t += dt;
      if (jumpState.t >= jumpState.dur) {
        jumpState = null;
        jumpCv.hidden = true;
      } else {
        renderJumpscare(jumpCv, jumpState.type, jumpState.t / jumpState.dur, performance.now());
      }
    }

    if (storyOn) {
      const drain = hardcore ? 2.4 : 1.25;
      const charge = hardcore ? 3.8 : 5.2;
      if (torch) {
        battery = Math.max(0, battery - drain * dt);
        if (battery <= 0.1) {
          torch = false;
          audio.play('horror_flicker', { gain: 0.8 });
          toast('손전등 배터리가 방전됐어요! 잠시 기다리면 회복돼요.', 3000);
          syncTorchUi();
        }
      } else {
        battery = Math.min(100, battery + charge * dt);
      }
      const sanRate = tension > 0.25 ? -(4 + tension * 8) * (hardcore ? 1.35 : 1)
        : !torch ? -(hardcore ? 2.4 : 1.2)
        : 2.2;
      sanity = Math.max(5, Math.min(100, sanity + sanRate * dt));
      fxEl.classList.toggle('lowSan', sanity < 45);
    } else {
      battery = 100; sanity = 100;
      fxEl.classList.remove('lowSan');
    }

    if ((nextFlicker -= dt) <= 0) {
      nextFlicker = (hardcore ? 8 : 13) + Math.random() * 15;
      if (!reduced()) flicker(0.45 + Math.random() * 0.65);
    }
    if ((nextSpook -= dt) <= 0) {
      const lowSan = storyOn && sanity < 55;
      nextSpook = (lowSan ? 9 : 19) + Math.random() * (lowSan ? 13 : 22);
      const ang = Math.random() * Math.PI * 2;
      const dist = 3.2 + Math.random() * 5;
      const sx = me.pos.x + Math.cos(ang) * dist, sz = me.pos.z + Math.sin(ang) * dist;
      const roll = Math.random();
      if (roll < 0.24) audio.play('horror_knock', { x: sx, z: sz, gain: 0.78 });
      else if (roll < 0.44) audio.play('horror_whisper', { x: sx, z: sz, gain: 0.6 });
      else if (roll < 0.62) audio.play('horror_creak', { x: sx, z: sz, gain: 0.68 });
      else if (roll < 0.80) audio.play('horror_breath', { x: sx, z: sz, gain: 0.6 });
      else { audio.play('horror_slam', { x: sx, z: sz, gain: 0.75 }); trauma = Math.min(1, trauma + 0.35); }
      if (lowSan || Math.random() < 0.38) showHallucination();
    }
    if ((nextPhantom -= dt) <= 0) {
      nextPhantom = (hardcore ? 16 : 25) + Math.random() * 20;
      spawnPhantom();
    }

    let flk = 1;
    if (blackoutT > 0) flk = 0.04;
    else if (flickerT > 0 && !reduced()) flk = Math.sin(phaseT * 60) * Math.sin(phaseT * 23) > -0.15 ? 1 : 0.16;
    const redPulse = alertLv > 0 ? (0.5 + 0.5 * Math.sin(phaseT * 3.8)) * alertLv : 0;
    lampMul = (0.13 + redPulse * 0.07) * flk;
    if (light) LF.uLFk.value = (light.lampGain || 1.8) * lampMul;

    let beamK = torch ? 1 : 0;
    if (beamK && blackoutT > 0) beamK = 0.1;
    else if (beamK && storyOn && battery < 22) {
      beamK = 0.45 + 0.35 * (battery / 22);
      if (!reduced() && Math.sin(phaseT * 43) * Math.cos(phaseT * 17) > 0.45) beamK *= 0.2;
    } else if (beamK && tension > 0.3 && !reduced()) {
      const jitter = Math.sin(phaseT * (34 + tension * 38)) * Math.cos(phaseT * 19);
      if (jitter > 0.62 - tension * 0.36) beamK = 0.15;
    }

    camera.getWorldDirection(CAM_DIR);
    AIM_DIR.lerp(CAM_DIR, 1 - Math.exp(-15 * dt)).normalize();
    spot.position.copy(camera.position);
    spill.position.copy(camera.position);
    target.position.copy(camera.position).addScaledVector(AIM_DIR, 10);
    target.updateMatrixWorld();
    spot.intensity = beamK * (MODE.lite ? 3.2 : 24.0);
    spill.intensity = beamK * (MODE.lite ? 1.0 : 5.2);
    glow.position.set(me.pos.x, me.pos.y + 1.38, me.pos.z);
    glow.intensity = (torch ? 1.35 : 0.24) * (blackoutT > 0 ? 0.2 : 1) * (MODE.lite ? 0.42 : 1);

    alertLight.position.set(me.pos.x, me.pos.y + 2.4, me.pos.z);
    alertLight.intensity = redPulse * (MODE.lite ? 1.2 : 6.0);

    const pa = moteGeo.attributes.position.array;
    for (let i = 0; i < MOTE_N; i++) {
      const ix = i * 3;
      pa[ix] += Math.sin(phaseT * 0.5 + moteSeed[i]) * 0.08 * dt;
      pa[ix + 1] += 0.045 * dt;
      pa[ix + 2] += Math.cos(phaseT * 0.45 + moteSeed[i]) * 0.08 * dt;
      if (pa[ix] - me.pos.x > 5) pa[ix] -= 10; else if (pa[ix] - me.pos.x < -5) pa[ix] += 10;
      if (pa[ix + 2] - me.pos.z > 5) pa[ix + 2] -= 10; else if (pa[ix + 2] - me.pos.z < -5) pa[ix + 2] += 10;
      if (pa[ix + 1] > me.pos.y + 2.8) pa[ix + 1] = me.pos.y + 0.15;
    }
    moteGeo.attributes.position.needsUpdate = true;
    moteMat.opacity = torch ? 0.25 : 0.08;

    if (scene.fog) {
      TMP_COL.copy(COLD_FOG).lerp(RED_FOG, redPulse * 0.78);
      scene.fog.color.copy(TMP_COL);
      scene.background?.copy?.(TMP_COL);
    }

    for (const b of decalBills) {
      const u = b.userData;
      b.u.tint.value.setRGB(0.84, 0.36, 0.36);
      b.place(u.x, u.y, u.z, camera.position.x, camera.position.z);
    }
    if (phantom) {
      phantom.ttl -= dt;
      const dx = phantom.x - camera.position.x, dz = phantom.z - camera.position.z;
      const d = Math.hypot(dx, dz) || 1;
      const dot = (dx / d) * CAM_DIR.x + (dz / d) * CAM_DIR.z;
      if (torch && dot > 0.78 && d < 15) {
        if (phantom.seenT === 0) audio.play('horror_static', { gain: 0.65 });
        phantom.seenT += dt;
      }
      if (phantom.ttl <= 0 || phantom.seenT > 0.5 || d < 3.4) {
        if (phantom.seenT > 0.5 && phantom.willJump) {
          jumpscare(Math.random() < 0.5 ? 'static' : 'hands', { dur: 0.62 });
          showHallucination('여기 있었구나');
        } else if (phantom.seenT > 0.5) {
          flash(false, 200);
        }
        phantom.b.dispose();
        phantom = null;
      } else {
        const baseY = Math.max(0, space?.()?.base(phantom.x, phantom.z) || 0);
        phantom.b.u.uSway.value = Math.sin(phaseT * 4.5) * 0.045;
        phantom.b.u.tint.value.setRGB(0.88, 0.85, 0.88);
        phantom.b.place(phantom.x, baseY, phantom.z, camera.position.x, camera.position.z);
      }
    }

    const sanStress = storyOn ? Math.max(0, (50 - sanity) / 50) * 0.45 : 0;
    const pulseLv = Math.max(tension, redPulse * 0.45, sanStress);
    const bpm = Math.round(68 + tension * 102 + alertLv * 18 + sanStress * 24 + trauma * 30 + Math.sin(phaseT * 2.1) * 3);
    drawEcg(dt, bpm);
    syncShader(Math.min(1, Math.max(tension, sanStress, trauma * 0.85)));

    if (pulseLv > 0.08) {
      const beatWave = 0.5 + 0.5 * Math.sin(phaseT * (4.2 + tension * 6.8));
      pulse.style.setProperty('--p', (pulseLv * (0.35 + 0.65 * beatWave)).toFixed(3));
      if (tension > 0.18 || sanStress > 0.25) {
        if ((beatT -= dt) <= 0) {
          beatT = Math.max(0.36, 1.18 - Math.max(tension, sanStress) * 0.8);
          audio.play('horror_heartbeat', { gain: 0.35 + Math.max(tension, sanStress) * 0.65 });
        }
      }
    } else {
      pulse.style.setProperty('--p', '0');
    }

    if ((camTick += dt) >= 0.25) {
      camTick = 0;
      const sec = Math.floor(phaseT) % 60;
      const emf = Math.max(emfLv, phantom ? 3 : 1, tension > 0.7 ? 5 : tension > 0.4 ? 4 : tension > 0.15 ? 3 : alertLv > 0.5 ? 2 : 1);
      camTime.textContent = `04:04:${String(sec).padStart(2, '0')}`;
      camZone.textContent = `AXON-${fl()?.f || '1F'}`;
      camBpm.textContent = `♥ ${bpm}`;
      camBpm.classList.toggle('hot', bpm >= 115);
      camEmf.textContent = emf >= 5 ? 'EMF 5!' : `EMF ${emf}`;
      camEmf.classList.toggle('hot', emf >= 4);
      camBat.hidden = !storyOn;
      camSan.hidden = !storyOn;
      if (storyOn) {
        camBat.textContent = `BAT ${Math.round(battery)}%`;
        camBat.classList.toggle('low', battery <= 22);
        camSan.textContent = `SAN ${Math.round(sanity)}%`;
        camSan.classList.toggle('low', sanity <= 45);
        syncTorchUi();
      }
    }
  }

  function applyCamera(cam) {
    if (!active || reduced()) return;
    const tr = trauma * trauma;
    const sway = (storyOn && sanity < 50 ? (50 - sanity) / 50 * 0.012 : 0) + tension * 0.014;
    if (tr > 0.002) {
      cam.rotation.z += (Math.random() - 0.5) * 0.16 * tr;
      cam.position.x += (Math.random() - 0.5) * 0.09 * tr;
      cam.position.y += (Math.random() - 0.5) * 0.07 * tr;
    } else if (sway > 0.001) {
      cam.rotation.z += Math.sin(phaseT * 2.7) * sway;
    }
  }

  function tintActor(out, x, z) {
    if (!active) return false;
    const base = blackoutT > 0 ? 0.05 : 0.16;
    let boost = 0;
    const dx = x - camera.position.x;
    const dz = z - camera.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 3.6) boost += (1 - dist / 3.6) * (torch ? 0.45 : 0.16);
    if (torch && blackoutT <= 0 && dist < 18) {
      const len = Math.max(0.01, dist);
      TO_PT.set(dx / len, 0, dz / len);
      const dot = TO_PT.x * AIM_DIR.x + TO_PT.z * AIM_DIR.z;
      if (dot > 0.66) {
        const cone = Math.min(1, (dot - 0.66) / 0.25);
        const fall = Math.max(0, 1 - dist / 18);
        const batK = storyOn && battery < 22 ? 0.5 + 0.5 * (battery / 22) : 1;
        boost += cone * fall * 0.96 * batK;
      }
    }
    const red = alertLv > 0 ? (0.5 + 0.5 * Math.sin(phaseT * 3.8)) * alertLv * 0.28 : 0;
    out[0] = Math.min(1.06, base + boost + red);
    out[1] = Math.min(1.02, base * 0.95 + boost * 0.94);
    out[2] = Math.min(1.04, base * 1.08 + boost * 0.87);
    return true;
  }

  return {
    get active() { return active; },
    get torch() { return torch; },
    get themeOn() { return themeOn; },
    get storyOn() { return storyOn; },
    get battery() { return battery; },
    get sanity() { return sanity; },
    get scareMode() { return scareMode; },
    setScareMode(m) {
      if (m !== 'full' && m !== 'mild' && m !== 'off') return;
      scareMode = m;
      try { localStorage.setItem(SCARE_KEY, m); } catch {}
    },
    setTheme(on) { themeOn = !!on; applyActive(); },
    setStory(on, { hard = false } = {}) {
      storyOn = !!on;
      hardcore = !!hard;
      if (storyOn) { battery = 100; sanity = 100; }
      applyActive();
    },
    charge(amount = 35) { battery = Math.min(100, battery + amount); syncTorchUi(); },
    calm(amount = 22) { sanity = Math.min(100, sanity + amount); },
    setAlert(v) { alertLv = Math.max(0, Math.min(1, v || 0)); if (active) dress(); },
    setTension(v) { tension = Math.max(0, Math.min(1, v || 0)); },
    setEmf(v) { emfLv = Math.max(1, Math.min(5, v | 0)); },
    addTrauma(v = 0.4) { trauma = Math.min(1, trauma + v); },
    toggleTorch,
    flicker,
    flash,
    jumpscare,
    hallucinate: showHallucination,
    scare,
    subtitle,
    dress,
    update,
    applyCamera,
    tintActor,
    reset() { storyOn = false; hardcore = false; alertLv = 0; tension = 0; emfLv = 1; trauma = 0; blackoutT = 0; flickerT = 0; jumpState = null; applyActive(); },
  };
}
