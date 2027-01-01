// 공포 테마 하이퀄리티 엔진: 4종 애니메이션 점프스케어, 듀얼 빔 관성 손전등(F), 3D 부유 먼지, 바디캠 REC + 실시간 ECG 심전도 + EMF,
// 배터리·이성(SAN), 3D 핏자국/손자국/낙서, 복도 환영(직시 시 점프스케어), 3D 카메라 충격 흔들림.
import * as THREE from 'three';
import { MODE, LF } from './world/materials.js';
import { Billboard } from './actor.js';
import { h, isOpen, toast } from './ui.js';
import { icon } from './icons.js';

const V3 = THREE.Vector3;
const COLD_FOG = new THREE.Color('#040509');
const RED_FOG = new THREE.Color('#220408');
const COLD_HEMI = new THREE.Color('#181f30');
const RED_HEMI = new THREE.Color('#7a1218');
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

// 층별 3D 공포 데칼(핏자국 발자국 + 붉은 경고 문구 + 피 묻은 손자국) [px, py, 종류, extra]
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

/* ── 절차적 공포 텍스처 & 데칼 ── */
let printTex = null, dustTex = null, handArt = null, phantomArt = null;
function getPrintTex() {
  if (printTex) return printTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  const shoe = (x, y, s) => {
    g.save(); g.translate(x, y); g.scale(s, 1);
    const rg = g.createRadialGradient(0, -10, 2, 0, -10, 28);
    rg.addColorStop(0, 'rgba(130,10,16,0.88)'); rg.addColorStop(0.7, 'rgba(85,6,10,0.68)'); rg.addColorStop(1, 'rgba(55,4,8,0)');
    g.fillStyle = rg;
    g.beginPath(); g.ellipse(0, -14, 14, 25, 0.08, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(2, 22, 11, 13, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(72,4,9,0.58)';
    for (let i = 0; i < 9; i++) { g.beginPath(); g.arc((Math.random() - 0.5) * 36, (Math.random() - 0.5) * 62, 1.5 + Math.random() * 3.2, 0, Math.PI * 2); g.fill(); }
    g.restore();
  };
  shoe(42, 60, 1); shoe(84, 184, -1);
  printTex = new THREE.CanvasTexture(c);
  printTex.colorSpace = THREE.SRGBColorSpace;
  return printTex;
}

function getDustTex() {
  if (dustTex) return dustTex;
  const c = document.createElement('canvas'); c.width = 32; c.height = 32;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(16, 16, 0, 16, 16, 15);
  rg.addColorStop(0, 'rgba(255,236,214,0.95)'); rg.addColorStop(0.45, 'rgba(220,210,200,0.35)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 32, 32);
  dustTex = new THREE.CanvasTexture(c);
  return dustTex;
}

function getHandArt() {
  if (handArt) return handArt;
  const c = document.createElement('canvas'); c.width = 160; c.height = 192;
  const g = c.getContext('2d');
  g.shadowColor = 'rgba(130,8,14,0.85)'; g.shadowBlur = 10;
  g.fillStyle = 'rgba(148,14,20,0.86)';
  // 손바닥
  g.beginPath(); g.ellipse(80, 118, 30, 34, -0.08, 0, Math.PI * 2); g.fill();
  // 다섯 손가락 + 흘러내리는 자국
  const fingers = [[42, 108, 28, 72, 10], [56, 86, 46, 28, 9], [74, 80, 74, 18, 9.5], [93, 84, 101, 26, 9], [108, 96, 124, 48, 8]];
  g.strokeStyle = 'rgba(148,14,20,0.88)'; g.lineCap = 'round';
  for (const [x1, y1, x2, y2, w] of fingers) { g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
  g.shadowBlur = 0; g.fillStyle = 'rgba(122,10,16,0.68)';
  for (const [x, y, len] of [[60, 144, 34], [78, 148, 42], [95, 142, 26]]) {
    g.fillRect(x, y, 3, len); g.beginPath(); g.arc(x + 1.5, y + len, 2.5, 0, Math.PI * 2); g.fill();
  }
  handArt = c;
  return c;
}

const graffitiCache = new Map();
function makeGraffiti(text) {
  if (graffitiCache.has(text)) return graffitiCache.get(text);
  const c = document.createElement('canvas'); c.width = 400; c.height = 136;
  const g = c.getContext('2d');
  g.shadowColor = 'rgba(205,12,20,0.9)'; g.shadowBlur = 14;
  g.fillStyle = 'rgba(182,16,24,0.94)';
  g.font = '900 36px "Noto Serif KR", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.translate(200, 58); g.rotate(-0.045); g.fillText(text, 0, 0); g.restore();
  // 긁힌 자국 & 핏방울
  g.shadowBlur = 0; g.strokeStyle = 'rgba(140,8,14,0.55)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(42, 74); g.lineTo(358, 66); g.stroke();
  g.fillStyle = 'rgba(148,10,16,0.72)';
  for (let i = 0; i < 12; i++) {
    const x = 52 + i * 27 + ((i * 13) % 9);
    const h0 = 12 + ((i * 19) % 42);
    g.fillRect(x, 68, 2.4, h0);
    g.beginPath(); g.arc(x + 1.2, 68 + h0, 2.3, 0, Math.PI * 2); g.fill();
  }
  graffitiCache.set(text, c);
  return c;
}

function getPhantomArt() {
  if (phantomArt) return phantomArt;
  const c = document.createElement('canvas'); c.width = 224; c.height = 360;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(112, 165, 16, 112, 178, 108);
  gr.addColorStop(0, 'rgba(4,3,7,0.95)'); gr.addColorStop(0.68, 'rgba(12,4,8,0.62)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 224, 360);
  g.fillStyle = '#050509';
  g.beginPath(); g.ellipse(112, 68, 26, 34, -0.1, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(64, 118); g.quadraticCurveTo(112, 92, 160, 118); g.lineTo(176, 342); g.lineTo(48, 342); g.closePath(); g.fill();
  // 비정상적으로 긴 팔
  g.strokeStyle = '#07060b'; g.lineWidth = 14; g.lineCap = 'round';
  g.beginPath(); g.moveTo(68, 134); g.lineTo(46, 268); g.moveTo(156, 134); g.lineTo(178, 268); g.stroke();
  g.shadowColor = '#ff2030'; g.shadowBlur = 16; g.fillStyle = '#fff0f2';
  g.beginPath(); g.ellipse(100, 66, 4.2, 2.6, -0.15, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(124, 66, 4.2, 2.6, 0.15, 0, Math.PI * 2); g.fill();
  phantomArt = c;
  return c;
}

/* ── 4종 60fps 풀스크린 애니메이션 점프스케어 렌더러 ── */
function renderJumpscare(cv, type, u, now) {
  const W = cv.width, H = cv.height, g = cv.getContext('2d');
  const cx = W / 2, cy = H / 2;
  const flash = Math.sin(now * 0.085) > 0.35;
  const jx = (Math.random() - 0.5) * 34 * (1 - u * 0.3);
  const jy = (Math.random() - 0.5) * 28 * (1 - u * 0.3);

  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = flash ? '#1b0408' : '#030204';
  g.fillRect(0, 0, W, H);

  // 아날로그 노이즈 바
  for (let i = 0; i < 18; i++) {
    const y = (Math.random() * H) | 0;
    const h0 = 2 + ((Math.random() * 10) | 0);
    g.fillStyle = i % 3 === 0 ? 'rgba(220,24,36,0.28)' : 'rgba(255,255,255,0.12)';
    g.fillRect(0, y, W, h0);
  }

  if (type === 'face') {
    // 1) 04:04 잔류자 얼굴 돌진
    const sc = 0.62 + Math.pow(Math.min(1, u * 1.45), 0.55) * 1.08;
    const drawFace = (ox, oy, tint, alpha) => {
      g.save();
      g.globalAlpha = alpha;
      g.translate(cx + jx + ox, cy + jy + oy);
      g.rotate((Math.random() - 0.5) * 0.14);
      g.scale(sc, sc);
      // 흩날리는 검은 머리카락/그림자 가닥
      g.strokeStyle = '#060306'; g.lineWidth = 11;
      for (let i = -9; i <= 9; i++) {
        g.beginPath(); g.moveTo(i * 15, -180); g.quadraticCurveTo(i * 22 + (Math.random() - 0.5) * 14, -40, i * 24, 150 + Math.abs(i) * 8); g.stroke();
      }
      // 창백하고 퀭한 얼굴 윤곽
      const rg = g.createRadialGradient(0, -10, 18, 0, 10, 178);
      rg.addColorStop(0, tint || '#dcd3ce'); rg.addColorStop(0.52, '#62565a'); rg.addColorStop(0.84, '#18090d'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.beginPath(); g.ellipse(0, 6, 134, 182, 0, 0, Math.PI * 2); g.fill();
      // 광대뼈 그림자 & 주름
      g.fillStyle = 'rgba(12,4,8,0.65)';
      g.beginPath(); g.ellipse(-74, 34, 24, 52, 0.25, 0, Math.PI * 2); g.ellipse(74, 34, 24, 52, -0.25, 0, Math.PI * 2); g.fill();
      // 깊게 패인 검은 눈구멍 + 번뜩이는 붉은 동공
      g.fillStyle = '#040103';
      g.beginPath(); g.ellipse(-52, -38, 38, 28 + u * 8, -0.16, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(52, -38, 38, 28 + u * 8, 0.16, 0, Math.PI * 2); g.fill();
      g.shadowColor = '#ff1c2a'; g.shadowBlur = 24;
      g.fillStyle = flash ? '#ff3c46' : '#ffffff';
      g.beginPath(); g.arc(-48, -38, 6 + u * 3, 0, Math.PI * 2); g.arc(48, -38, 6 + u * 3, 0, Math.PI * 2); g.fill();
      // 찢어지듯 아래로 늘어난 입
      g.shadowBlur = 0; g.fillStyle = '#050103';
      const jaw = 66 + u * 44;
      g.beginPath(); g.ellipse(0, 88, 52 + u * 10, jaw, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(190,18,28,0.75)'; g.lineWidth = 4; g.stroke();
      // 거친 치아 실루엣
      g.fillStyle = 'rgba(215,205,195,0.68)';
      for (let t = -32; t <= 32; t += 11) {
        g.fillRect(t - 3, 88 - jaw + 8, 6, 15);
        g.fillRect(t - 3, 88 + jaw - 23, 6, 14);
      }
      g.restore();
    };
    drawFace(-9, 0, '#e84852', 0.42);
    drawFace(9, 0, '#5ad0e6', 0.36);
    drawFace(0, 0, '#ddd2cc', 0.96);
  } else if (type === 'mirror') {
    // 2) 깨진 거울 속 눈 + 유리창에 찍힌 두 손바닥
    const sc = 0.85 + u * 0.38;
    g.save();
    g.translate(cx + jx * 0.7, cy + jy * 0.7);
    g.scale(sc, sc);
    // 창백한 두 손바닥
    const palm = (px, py, flip) => {
      g.save(); g.translate(px, py); g.scale(flip, 1);
      g.fillStyle = 'rgba(205,198,200,0.42)';
      g.beginPath(); g.ellipse(0, 40, 46, 56, 0.1, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(205,198,200,0.48)'; g.lineWidth = 17; g.lineCap = 'round';
      for (const [x1, y1, x2, y2] of [[-38, 12, -56, -54], [-18, -8, -26, -98], [4, -12, 8, -108], [26, -4, 42, -92], [44, 24, 72, -32]]) {
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      }
      g.restore();
    };
    palm(-175, 45, 1); palm(175, 45, -1);
    // 거울 정중앙 거대한 핏발 선 두 눈
    for (const sx of [-78, 78]) {
      g.fillStyle = '#e8dedc';
      g.beginPath(); g.ellipse(sx, -16, 54, 34, sx < 0 ? -0.06 : 0.06, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#c81c28'; g.lineWidth = 2.5;
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        g.beginPath(); g.moveTo(sx + Math.cos(ang) * 48, -16 + Math.sin(ang) * 28); g.lineTo(sx + Math.cos(ang) * 24, -16 + Math.sin(ang) * 16); g.stroke();
      }
      g.fillStyle = '#070204';
      g.beginPath(); g.arc(sx, -16, 15, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ff323d';
      g.beginPath(); g.arc(sx, -16, 5.5, 0, Math.PI * 2); g.fill();
    }
    // 방사형 깨진 유리 금
    g.strokeStyle = 'rgba(240,248,255,0.88)'; g.lineWidth = 3;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.12;
      g.beginPath(); g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * 130, Math.sin(a) * 110);
      g.lineTo(Math.cos(a + 0.08) * 340, Math.sin(a + 0.08) * 280);
      g.stroke();
    }
    g.restore();
    g.fillStyle = 'rgba(230,36,46,0.85)'; g.font = '900 34px "Noto Serif KR", serif'; g.textAlign = 'center';
    g.fillText('거울을 보지 마', cx + jx * 0.4, H - 54);
  } else if (type === 'hands') {
    // 3) 사방에서 덮치는 어둠 속 수많은 손
    const reach = Math.min(1, u * 1.55);
    g.fillStyle = flash ? 'rgba(180,18,26,0.42)' : 'rgba(12,4,6,0.85)';
    g.fillRect(0, 0, W, H);
    const total = 16;
    for (let i = 0; i < total; i++) {
      const a = (i / total) * Math.PI * 2 + Math.sin(i * 3) * 0.12;
      const dist = (1 - reach) * 340 + 55 + Math.sin(now * 0.04 + i) * 14;
      const hx = cx + Math.cos(a) * dist + jx * 0.4;
      const hy = cy + Math.sin(a) * dist * 0.78 + jy * 0.4;
      g.save(); g.translate(hx, hy); g.rotate(a + Math.PI);
      g.fillStyle = '#050306'; g.strokeStyle = 'rgba(180,22,30,0.42)'; g.lineWidth = 2;
      g.fillRect(-260, -18, 250, 36);
      // 뻗은 다섯 손톱/손가락
      for (let f = -2; f <= 2; f++) {
        g.beginPath(); g.moveTo(-10, f * 7); g.lineTo(54 - Math.abs(f) * 8, f * 14);
        g.lineWidth = 8; g.strokeStyle = '#050306'; g.lineCap = 'round'; g.stroke();
      }
      g.restore();
    }
    // 중앙의 붉은 눈빛
    g.shadowColor = '#ff2430'; g.shadowBlur = 22; g.fillStyle = '#fff0f2';
    g.beginPath(); g.arc(cx - 28 + jx * 0.3, cy + jy * 0.3, 6, 0, Math.PI * 2); g.arc(cx + 28 + jx * 0.3, cy + jy * 0.3, 6, 0, Math.PI * 2); g.fill();
  } else {
    // 4) 'static': 04:04 방송 전파 납치 + 네거티브 실루엣
    for (let y = 0; y < H; y += 8) {
      for (let x = 0; x < W; x += 24) {
        const v = (Math.random() * 220) | 0;
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(x, y, 24, 8);
      }
    }
    g.fillStyle = 'rgba(8,2,4,0.62)'; g.fillRect(0, 0, W, H);
    // 거대 검은 실루엣 + 04:04 텍스트
    g.fillStyle = '#040205';
    g.beginPath(); g.ellipse(cx + jx, cy - 30 + jy, 118, 146, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(cx + jx, cy + 210 + jy, 240, 170, 0, 0, Math.PI * 2); g.fill();
    g.shadowColor = '#ff1c2a'; g.shadowBlur = 28; g.fillStyle = '#fff';
    g.beginPath(); g.arc(cx - 42 + jx, cy - 42 + jy, 11, 0, Math.PI * 2); g.arc(cx + 42 + jx, cy - 42 + jy, 11, 0, Math.PI * 2); g.fill();
    g.fillStyle = flash ? '#ff3844' : '#ffffff';
    g.font = '900 72px monospace'; g.textAlign = 'center';
    g.fillText('04:04', cx - jx * 0.5, cy + 160);
    g.font = '900 28px "Noto Serif KR", serif';
    g.fillText('SC-00-0404 · 퇴근 불가', cx + jx * 0.3, cy + 212);
  }

  // 강한 어두운 외곽 비네트
  const vg = g.createRadialGradient(cx, cy, W * 0.16, cx, cy, W * 0.65);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.86)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
}

export function createHorror({ scene, camera, light, audio, me, fl, space, onChange }) {
  // 듀얼 빔 3D 손전등 (선명한 중심 코어 + 부드러운 외곽 확산) + 내 주변 빛 + 비상 적색등
  const spot = new THREE.SpotLight('#fff2d6', 0, 24, 0.38, 0.64, 1.25);
  const spill = new THREE.SpotLight('#ffd8a8', 0, 16, 0.78, 0.92, 1.5);
  const target = new THREE.Object3D();
  spot.target = target;
  spill.target = target;
  const glow = new THREE.PointLight('#ffdca8', 0, 5.2, 1.6);
  const alertLight = new THREE.PointLight('#d91c1c', 0, 16, 1.45);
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
  const moteMat = new THREE.PointsMaterial({ size: 0.065, map: getDustTex(), transparent: true, opacity: 0.26, depthWrite: false, blending: THREE.AdditiveBlending, color: '#e6d8cc' });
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

  // 화면 오버레이 (비네트, 4모서리 뷰파인더, 심장박동 테두리, 바디캠 REC + ECG + EMF, 환각, 풀스크린 점프스케어 캔버스, 글리치, 자막)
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

  // 바디캠 REC 상단 상태바 + 실시간 ECG 파형 + EMF
  const ecgCv = document.createElement('canvas');
  ecgCv.className = 'hcEcg';
  ecgCv.width = 72;
  ecgCv.height = 20;
  const ecgCtx = ecgCv.getContext('2d');
  const ecgBuf = new Float32Array(72);

  const camTime = h('span', { className: 'hcTime', textContent: '04:04:00' });
  const camZone = h('span', { className: 'hcZone', textContent: 'CAM-1F' });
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
  const fx = h('div', { id: 'horrorFx', 'aria-hidden': 'true', hidden: true }, vig, corners, pulse, camBar, hallu, jumpCv, glitch, sub);
  document.body.append(fx);

  // 손전등 HUD 단추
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
  let trauma = 0;       // 0~1: 3D 카메라 충격 흔들림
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
  let lampMul = 0.16;
  let jumpState = null; // { type, t, dur }
  let lastJumpAt = 0;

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
    b.u.uFade.value = 0.88;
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
    fx.hidden = !active;
    spot.visible = spill.visible = glow.visible = alertLight.visible = motes.visible = active;
    if (active) {
      torch = true;
      battery = 100;
      sanity = 100;
      trauma = 0;
      camera.getWorldDirection(AIM_DIR);
      nextFlicker = 7 + Math.random() * 9;
      nextSpook = 14 + Math.random() * 14;
      nextPhantom = 16 + Math.random() * 16;
      beatT = 0.5;
      buildDecor();
    } else {
      alertLv = 0; tension = 0; emfLv = 1; trauma = 0; blackoutT = 0; flickerT = 0; hardcore = false;
      jumpState = null;
      clearDecor();
      sub.hidden = true; hallu.hidden = true; jumpCv.hidden = true;
      clearTimeout(subTimer); clearTimeout(glitchTimer); clearTimeout(halluTimer);
      glitch.classList.remove('on', 'red');
      fx.classList.remove('lowSan');
      pulse.style.setProperty('--p', '0');
      if (scene.fog) { scene.fog.color.set('#ffffff'); scene.fog.near = 400; scene.fog.far = 900; }
    }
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

  // 4종 풀스크린 애니메이션 점프스케어 ('face' | 'mirror' | 'hands' | 'static')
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
      scene.fog.near = roof ? 4.0 : 1.3;
      scene.fog.far = roof ? 31 : 13.8;
    }
    scene.background = TMP_COL.clone();
    scene.environmentIntensity = MODE.lite ? 0 : 0.065;
    light.sun.intensity = roof ? 0.28 : 0.065;
    light.sun.color.set(alertLv > 0.3 ? '#8c2b2b' : '#435170');
    TMP_COL.copy(COLD_HEMI).lerp(RED_HEMI, alertLv * 0.75);
    light.hemi.color.copy(TMP_COL);
    light.hemi.groundColor.set('#07080d');
    light.hemi.intensity = (MODE.lite ? 0.31 : 0.13) + alertLv * 0.08;
    if (decorFloor !== fl()?.f) buildDecor();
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

    // 풀스크린 60fps 점프스케어 프레임 갱신
    if (jumpState) {
      jumpState.t += dt;
      if (jumpState.t >= jumpState.dur) {
        jumpState = null;
        jumpCv.hidden = true;
      } else {
        renderJumpscare(jumpCv, jumpState.type, jumpState.t / jumpState.dur, performance.now());
      }
    }

    // 배터리 & 이성(SAN)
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
      fx.classList.toggle('lowSan', sanity < 45);
    } else {
      battery = 100; sanity = 100;
      fx.classList.remove('lowSan');
    }

    // 무작위 형광등 깜빡임, 등 뒤 노크/문 쾅/삐걱임/숨소리/환각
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

    // 형광등 깜빡임 & 암전
    let flk = 1;
    if (blackoutT > 0) flk = 0.05;
    else if (flickerT > 0 && !reduced()) flk = Math.sin(phaseT * 60) * Math.sin(phaseT * 23) > -0.15 ? 1 : 0.18;
    const redPulse = alertLv > 0 ? (0.5 + 0.5 * Math.sin(phaseT * 3.8)) * alertLv : 0;
    lampMul = (0.15 + redPulse * 0.08) * flk;
    if (light) LF.uLFk.value = (light.lampGain || 1.8) * lampMul;

    // 듀얼 빔 관성 손전등
    let beamK = torch ? 1 : 0;
    if (beamK && blackoutT > 0) beamK = 0.12;
    else if (beamK && storyOn && battery < 22) {
      beamK = 0.45 + 0.35 * (battery / 22);
      if (!reduced() && Math.sin(phaseT * 43) * Math.cos(phaseT * 17) > 0.45) beamK *= 0.2;
    } else if (beamK && tension > 0.3 && !reduced()) {
      const jitter = Math.sin(phaseT * (34 + tension * 38)) * Math.cos(phaseT * 19);
      if (jitter > 0.62 - tension * 0.36) beamK = 0.16;
    }

    camera.getWorldDirection(CAM_DIR);
    AIM_DIR.lerp(CAM_DIR, 1 - Math.exp(-15 * dt)).normalize();
    spot.position.copy(camera.position);
    spill.position.copy(camera.position);
    target.position.copy(camera.position).addScaledVector(AIM_DIR, 10);
    target.updateMatrixWorld();
    spot.intensity = beamK * (MODE.lite ? 2.8 : 19.0);
    spill.intensity = beamK * (MODE.lite ? 1.1 : 5.6);
    glow.position.set(me.pos.x, me.pos.y + 1.38, me.pos.z);
    glow.intensity = (torch ? 1.45 : 0.28) * (blackoutT > 0 ? 0.2 : 1) * (MODE.lite ? 0.45 : 1);

    alertLight.position.set(me.pos.x, me.pos.y + 2.4, me.pos.z);
    alertLight.intensity = redPulse * (MODE.lite ? 1.2 : 6.4);

    // 3D 부유 먼지 입자 (플레이어 주변 10m 래핑)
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
    moteMat.opacity = torch ? 0.28 : 0.1;

    if (scene.fog) {
      TMP_COL.copy(COLD_FOG).lerp(RED_FOG, redPulse * 0.78);
      scene.fog.color.copy(TMP_COL);
      scene.background?.copy?.(TMP_COL);
    }

    // 3D 공포 데칼 & 복도 환영 (손전등으로 직시하면 점프스케어 또는 소멸!)
    for (const b of decalBills) {
      const u = b.userData;
      b.u.tint.value.setRGB(0.88, 0.24, 0.24);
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
          jumpscare(Math.random() < 0.5 ? 'static' : 'hands', { dur: 0.56 });
          showHallucination('여기 있었구나');
        } else if (phantom.seenT > 0.5) {
          flash(false, 200);
        }
        phantom.b.dispose();
        phantom = null;
      } else {
        const baseY = Math.max(0, space?.()?.base(phantom.x, phantom.z) || 0);
        phantom.b.u.uSway.value = Math.sin(phaseT * 4.8) * 0.06;
        phantom.b.u.tint.value.setRGB(0.88, 0.76, 0.8);
        phantom.b.place(phantom.x, baseY, phantom.z, camera.position.x, camera.position.z);
      }
    }

    // 심장박동 & 붉은 테두리 맥동
    const sanStress = storyOn ? Math.max(0, (50 - sanity) / 50) * 0.45 : 0;
    const pulseLv = Math.max(tension, redPulse * 0.45, sanStress);
    const bpm = Math.round(68 + tension * 102 + alertLv * 18 + sanStress * 24 + trauma * 30 + Math.sin(phaseT * 2.1) * 3);
    drawEcg(dt, bpm);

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

    // 바디캠 상단 텍스트 (4Hz)
    if ((camTick += dt) >= 0.25) {
      camTick = 0;
      const sec = Math.floor(phaseT) % 60;
      const emf = Math.max(emfLv, phantom ? 3 : 1, tension > 0.7 ? 5 : tension > 0.4 ? 4 : tension > 0.15 ? 3 : alertLv > 0.5 ? 2 : 1);
      camTime.textContent = `04:04:${String(sec).padStart(2, '0')}`;
      camZone.textContent = `CAM-${fl()?.f || '1F'}`;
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

  // 3D 카메라 충격/호흡 흔들림 (game.js updateCam 직후 호출)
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
    const base = blackoutT > 0 ? 0.06 : 0.18;
    let boost = 0;
    const dx = x - camera.position.x;
    const dz = z - camera.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 3.6) boost += (1 - dist / 3.6) * (torch ? 0.48 : 0.18);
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
    const red = alertLv > 0 ? (0.5 + 0.5 * Math.sin(phaseT * 3.8)) * alertLv * 0.3 : 0;
    out[0] = Math.min(1.06, base + boost + red);
    out[1] = Math.min(1.02, base * 0.95 + boost * 0.94);
    out[2] = Math.min(1.04, base * 1.08 + boost * 0.86);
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
