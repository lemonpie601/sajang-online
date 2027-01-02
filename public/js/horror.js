// 실사 공포 테마 엔진: 광학 손전등 렌즈 쿠키 + 듀얼 빔 관성 손전등(F), WebGL 시네마 색보정/색수차/ISO 노이즈,
// 픽셀 조명 기반 실사 4종 60fps 점프스케어, 3D 부유 먼지, 바디캠 REC + 실시간 ECG + EMF, 배터리·이성(SAN), 실사 데칼/환영, 카메라 흔들림.
import * as THREE from 'three';
import { MODE, LF } from './world/materials.js';
import { Billboard } from './actor.js';
import { applyBuildingAge, buildFloorDecay, preloadDecayAssets, setLampDim } from './horror_decay.js';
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
const BRIGHT_KEY = 'sajang-horror-bright';

const HALLUCINATIONS = [
  '뒤돌아보지 마',
  '04:04',
  '아직 퇴근 시간이 아니야',
  '거울 속 그림자가 늦게 움직였다',
  '누군가 등 뒤에 서 있다',
  'ERR-0404',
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
    [1020, 740, 'wall', 'ERR-0404'], [835, 505, 'hand', 0],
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
  B2: [
    [520, 600, 'prints', 90], [820, 600, 'prints', 90], [1120, 600, 'prints', 90],
    [560, 360, 'prints', 0], [920, 350, 'prints', 0], [1280, 360, 'prints', 180],
    [1140, 780, 'prints', 90], [560, 760, 'prints', 0],
    [600, 545, 'wall', '여긴 지워진 층이다'], [960, 545, 'wall', '04:04 이서연'],
    [1290, 545, 'wall', '문을 닫지 마'], [1240, 230, 'wall', 'ERR-0404'],
    [560, 240, 'wall', '우리를 잊었어'], [1040, 880, 'wall', '나가지 못해'],
    [760, 545, 'hand', 0], [1145, 390, 'hand', 0], [565, 710, 'hand', 0],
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

/* ── 실사 3D 데칼: 사진 기반 부츠 핏자국, 벽면 손자국, 긁힌 낙서 ── */
const texLoader = new THREE.TextureLoader();
let printTex = null, handTex = null, dustTex = null, phantomArt = null;
const isMobileDev = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
function getPrintTex() {
  if (printTex) return printTex;
  printTex = texLoader.load('assets/horror/blood_prints.png');
  printTex.colorSpace = THREE.SRGBColorSpace;
  printTex.anisotropy = MODE.lite || isMobileDev ? 1 : 2;
  return printTex;
}
function getHandTex() {
  if (handTex) return handTex;
  handTex = texLoader.load('assets/horror/blood_hand.png');
  handTex.colorSpace = THREE.SRGBColorSpace;
  handTex.anisotropy = MODE.lite || isMobileDev ? 1 : 2;
  return handTex;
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

const graffitiCache = new Map();
function makeGraffiti(text) {
  if (graffitiCache.has(text)) return graffitiCache.get(text);
  const c = document.createElement('canvas'); c.width = 420; c.height = 140;
  const g = c.getContext('2d');
  // 네온 발광 없이 벽에 거칠게 문질러 쓴 듯한 공포 붓글씨 혈흔 필체
  g.font = '400 56px "East Sea Dokdo", "Noto Serif KR", serif';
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
const graffitiTexCache = new Map();
function getGraffitiTex(text) {
  if (graffitiTexCache.has(text)) return graffitiTexCache.get(text);
  const t = new THREE.CanvasTexture(makeGraffiti(text));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = MODE.lite || isMobileDev ? 1 : 2;
  graffitiTexCache.set(text, t);
  return t;
}

// 벽면 손자국/낙서가 공중에 뜨지 않도록 가장 가까운 실제 실내 벽면에 납작하게 밀착시키는 좌표 계산기
function snapToWall(curFl, rawX, rawZ, halfW = 0.25) {
  const F = curFl?.F;
  if (!F) return null;
  const X = curFl.X, Z = curFl.Z;
  const rawRm = curFl.roomAt(rawX, rawZ);
  const sh = F.shaft?.r ? [X(F.shaft.r[0]), Z(F.shaft.r[1]), X(F.shaft.r[2]), Z(F.shaft.r[3])] : null;
  const inShaft = (x, z) => !!sh && x > sh[0] && x < sh[2] && z > sh[1] && z < sh[3];
  let best = null, bestScore = 12.25; // 최대 3.5m 이내 벽면에만 부착 (벽 없으면 공중에 띄우지 않음)
  for (const [x0, y0, x1, y1, o = {}] of F.walls || []) {
    if (o.hall) continue;
    const ax = y0 === y1 ? 'x' : 'z';
    const T = ax === 'x' ? X : Z;
    const c = ax === 'x' ? Z(y0) : X(x0);
    const t = o.ext ? 0.3 : 0.16;
    const A = T(ax === 'x' ? x0 : y0), E = T(ax === 'x' ? x1 : y1);
    const ops = (o.ops || []).map((q) => [T(q[1]), T(q[2])]).sort((p, q) => p[0] - q[0]);
    let cur = A;
    const spans = [];
    for (const [oa, oe] of ops) { if (oa - cur > halfW * 2 + 0.14) spans.push([cur, oa]); cur = Math.max(cur, oe); }
    if (E - cur > halfW * 2 + 0.14) spans.push([cur, E]);
    for (const [sa, se] of spans) {
      const target = ax === 'x' ? rawX : rawZ;
      const u = Math.max(sa + halfW + 0.07, Math.min(se - halfW - 0.07, target));
      const perp = (ax === 'x' ? rawZ : rawX) - c;
      const sides = perp >= 0 ? [1, -1] : [-1, 1];
      for (const sd of sides) {
        const probeX = ax === 'x' ? u : c + sd * (t * 0.5 + 0.32);
        const probeZ = ax === 'x' ? c + sd * (t * 0.5 + 0.32) : u;
        if (inShaft(probeX, probeZ)) continue;
        const rm = curFl.roomAt(probeX, probeZ);
        if (!rm || rm.open || rm.stair) continue;
        const wx = ax === 'x' ? u : c + sd * (t * 0.5 + 0.018);
        const wz = ax === 'x' ? c + sd * (t * 0.5 + 0.018) : u;
        const d2 = (wx - rawX) ** 2 + (wz - rawZ) ** 2;
        if (d2 >= 12.25) continue;
        // 원래 좌표가 속한 방/복도 쪽 벽면을 우선 선택
        const sameRoom = rawRm && !rawRm.open && rm.id === rawRm.id;
        const score = d2 + (sameRoom ? 0 : 2.2);
        if (score < bestScore) {
          bestScore = score;
          const ry = ax === 'x' ? (sd > 0 ? 0 : Math.PI) : (sd > 0 ? Math.PI / 2 : -Math.PI / 2);
          best = { x: wx, z: wz, ry };
        }
      }
    }
  }
  return best;
}

/* ── 실사 공포 이미지 에셋 지연 로드 (공포 모드 켜질 때만 1회 로드) ── */
const IMG_PATHS = {
  stalker: 'assets/horror/ghost_stalker.png',
  hand: 'assets/horror/blood_hand.png',
  face: 'assets/horror/scare_face.jpg',
  mirror: 'assets/horror/scare_mirror.jpg',
  hands: 'assets/horror/scare_hands.jpg',
};
const loadedImgs = {};
const assetWaiters = new Map();
const bakedScares = {}; // key -> { normal: Canvas, ir: Canvas } (필터·리사이즈를 로드 시 1회만 사전 베이킹)
let stalkerCanvas = null, handCanvas = null;

function bakeScareCanvas(img, ir = false) {
  const W = 480, H = 360;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#020203';
  g.fillRect(0, 0, W, H);
  const ratio = img.naturalWidth / Math.max(1, img.naturalHeight), cr = W / H;
  const dw = ratio > cr ? H * ratio : W, dh = ratio > cr ? H : W / ratio;
  try { g.filter = ir ? 'grayscale(1) contrast(1.52) brightness(1.06)' : 'contrast(1.18) saturate(0.82)'; } catch {}
  g.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  try { g.filter = 'none'; } catch {}
  if (ir) {
    g.fillStyle = 'rgba(28,62,42,0.28)';
    g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(232,245,236,0.9)'; g.font = '700 15px monospace';
    g.fillText('CH-04  CORRIDOR  IR-NIGHT', 18, 28);
    g.fillText('2027-01-01  04:04:04', 18, H - 18);
    g.fillStyle = 'rgba(240,56,64,0.92)'; g.font = '900 18px monospace';
    g.fillText('SIGNAL HIJACK // ERR-0404', 18, H - 42);
  }
  return c;
}

function loadAsset(key, onReady) {
  const cur = loadedImgs[key];
  if (cur && cur.complete && cur.naturalWidth > 0) {
    onReady?.(key === 'stalker' ? stalkerCanvas : key === 'hand' ? handCanvas : cur);
    return cur;
  }
  if (onReady) {
    if (!assetWaiters.has(key)) assetWaiters.set(key, []);
    assetWaiters.get(key).push(onReady);
  }
  if (cur) return cur;
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    loadedImgs[key] = img;
    let payload = img;
    if (key === 'stalker' || key === 'hand') {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || 360;
      c.height = img.naturalHeight || 480;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      if (key === 'stalker') stalkerCanvas = c; else handCanvas = c;
      payload = c;
    } else if (key === 'face' || key === 'mirror' || key === 'hands') {
      // 점프스케어 순간 필터 연산·디코딩 프리징 방지를 위해 로드 직후 저용량 비트맵으로 사전 베이킹
      bakedScares[key] = { normal: bakeScareCanvas(img, false), ir: key === 'face' ? bakeScareCanvas(img, true) : null };
    }
    const list = assetWaiters.get(key);
    if (list) { assetWaiters.delete(key); for (const fn of list) fn(payload); }
  };
  img.src = IMG_PATHS[key];
  loadedImgs[key] = img;
  return img;
}
function preloadHorrorAssets() {
  for (const k of Object.keys(IMG_PATHS)) loadAsset(k);
  preloadDecayAssets();
}
export function getStalkerImage() {
  loadAsset('stalker');
  return stalkerCanvas;
}

function getPhantomArt() {
  if (stalkerCanvas) return stalkerCanvas;
  loadAsset('stalker');
  if (phantomArt) return phantomArt;
  // 로딩 직전 0.1초용 최소 폴백 실루엣
  const c = document.createElement('canvas'); c.width = 128; c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(10,10,14,0.85)'; g.beginPath(); g.ellipse(64, 38, 16, 20, 0, 0, Math.PI * 2); g.fill();
  g.fillRect(36, 62, 56, 120);
  phantomArt = c;
  return c;
}

function renderJumpscare(cv, type, u, now) {
  const W = cv.width, H = cv.height, g = cv.getContext('2d');
  const key = type === 'mirror' ? 'mirror' : type === 'hands' ? 'hands' : 'face';
  const isIr = type === 'static';
  let src = bakedScares[key]?.[isIr ? 'ir' : 'normal'];
  if (!src) {
    const img = loadAsset(key);
    if (img && img.complete && img.naturalWidth > 0) {
      bakedScares[key] ||= { normal: bakeScareCanvas(img, false), ir: null };
      if (isIr && !bakedScares[key].ir) bakedScares[key].ir = bakeScareCanvas(img, true);
      src = bakedScares[key][isIr ? 'ir' : 'normal'];
    }
  }
  const lunge = 0.98 + Math.pow(Math.min(1, u * 1.4), 0.5) * 0.36;
  const shake = (1 - u * 0.32) * 18;
  const jx = (Math.random() - 0.5) * shake;
  const jy = (Math.random() - 0.5) * shake;
  const rot = (Math.random() - 0.5) * 0.05;

  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#020203';
  g.fillRect(0, 0, W, H);

  if (src) {
    // 런타임 ctx.filter·자기 자신 drawImage(cv) 리드백 완전 제거 → 사전 베이크 비트맵 고속 블릿
    g.save();
    g.translate(W / 2 + jx, H / 2 + jy);
    g.rotate(rot);
    g.scale(lunge, lunge);
    g.drawImage(src, -W / 2, -H / 2, W, H);
    g.restore();

    // 원본 비트맵에서 직접 2개 슬라이스만 잘라 테이프 찢김 효과 (self-blit 0회)
    for (let i = 0; i < 2; i++) {
      const sy = (Math.random() * (H - 18)) | 0, sh = 6 + ((Math.random() * 14) | 0);
      const sx = (Math.random() - 0.5) * 32;
      g.drawImage(src, 0, sy, W, sh, sx, sy, W, sh);
    }

    if (isIr) {
      g.fillStyle = 'rgba(235,255,240,0.16)';
      for (let i = 0; i < 5; i++) g.fillRect(0, (Math.random() * H) | 0, W, 2 + ((Math.random() * 4) | 0));
    }
  }

  // 초반 0.11초 강한 바디캠 플래시 과노출
  if (u < 0.11) {
    g.fillStyle = `rgba(255,248,242,${(1 - u / 0.11) * 0.65})`;
    g.fillRect(0, 0, W, H);
  } else if (Math.sin(now * 0.095) > 0.68) {
    g.fillStyle = isIr ? 'rgba(210,235,218,0.15)' : 'rgba(165,14,20,0.18)';
    g.fillRect(0, 0, W, H);
  }
}

export function createHorror({ scene, camera, light, renderer, audio, me, fl, space, fx, net, people, hidden, view, onChange, onExit, onBright }) {
  // 단일 소프트 손전등 + 근거리 바운스 (프로젝션 쿠키 텍스처 및 동료 동적 SpotLight 제거로 픽셀당 셰이더 비용·재컴파일 렉 대폭 절감)
  const spot = new THREE.SpotLight('#fff4e2', 0, 26, 0.52, 0.78, 1.32);
  const target = new THREE.Object3D();
  spot.target = target;
  const glow = new THREE.PointLight('#ffe4c2', 0, 5.2, 1.65);
  spot.visible = glow.visible = false;
  scene.add(spot, target, glow);

  // 멀티플레이 공포 손전등: 다른 사원들의 3D 손전등 + 볼류메트릭 빛 원뿔 (추가 동적 SpotLight 없이 가볍게 렌더)
  const isMobile = isMobileDev;
  const peerSpots = [];
  let beamTex = null, lensTex = null, torchRes = null;
  function getTorchRes() {
    if (torchRes) return torchRes;
    const bc = document.createElement('canvas'); bc.width = 64; bc.height = 256;
    const bg = bc.getContext('2d');
    const gr = bg.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, 'rgba(255,244,218,0.34)');
    gr.addColorStop(0.22, 'rgba(255,236,198,0.16)');
    gr.addColorStop(0.65, 'rgba(255,226,178,0.045)');
    gr.addColorStop(1, 'rgba(255,220,170,0)');
    bg.fillStyle = gr; bg.fillRect(0, 0, 64, 256);
    beamTex = new THREE.CanvasTexture(bc);
    beamTex.colorSpace = THREE.SRGBColorSpace;

    const lc = document.createElement('canvas'); lc.width = lc.height = 64;
    const lg = lc.getContext('2d');
    const lgr = lg.createRadialGradient(32, 32, 1, 32, 32, 30);
    lgr.addColorStop(0, 'rgba(255,252,240,0.95)');
    lgr.addColorStop(0.35, 'rgba(255,236,196,0.45)');
    lgr.addColorStop(1, 'rgba(255,220,165,0)');
    lg.fillStyle = lgr; lg.fillRect(0, 0, 64, 64);
    lensTex = new THREE.CanvasTexture(lc);
    lensTex.colorSpace = THREE.SRGBColorSpace;

    const bodyGeo = new THREE.CylinderGeometry(0.022, 0.018, 0.22, 8);
    bodyGeo.rotateX(Math.PI / 2);
    const headGeo = new THREE.CylinderGeometry(0.032, 0.023, 0.05, 8);
    headGeo.rotateX(Math.PI / 2);
    headGeo.translate(0, 0, 0.12);
    const lensGeo = new THREE.CircleGeometry(0.027, 10);
    lensGeo.translate(0, 0, 0.146);
    const coneGeo = new THREE.ConeGeometry(0.92, 1, 14, 1, true);
    coneGeo.rotateX(-Math.PI / 2); // 꼭짓점(0,0,-0.5) → 입구(0,0,+0.5)
    coneGeo.translate(0, 0, 0.5);  // 꼭짓점이 원점(0,0,0), +Z 방향으로 길이 1 뻗음

    torchRes = {
      bodyGeo, headGeo, lensGeo, coneGeo,
      bodyMat: new THREE.MeshLambertMaterial({ color: '#1b1d22', emissive: '#0a0b0e' }),
      headMat: new THREE.MeshLambertMaterial({ color: '#2b2e36', emissive: '#14161c' }),
      lensMat: new THREE.MeshBasicMaterial({ color: '#fff7e4' }),
      coneMat: new THREE.MeshBasicMaterial({
        map: beamTex, transparent: true, opacity: 0.78, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      }),
      haloMat: new THREE.SpriteMaterial({
        map: lensTex, transparent: true, opacity: 0.85, depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    };
    return torchRes;
  }
  function makeTorchRig() {
    const r = getTorchRes();
    const root = new THREE.Group();
    root.visible = false;
    const body = new THREE.Mesh(r.bodyGeo, r.bodyMat);
    const head = new THREE.Mesh(r.headGeo, r.headMat);
    const lens = new THREE.Mesh(r.lensGeo, r.lensMat);
    const cone = new THREE.Mesh(r.coneGeo, r.coneMat);
    cone.position.z = 0.145;
    cone.renderOrder = 3;
    const halo = new THREE.Sprite(r.haloMat);
    halo.position.z = 0.155;
    halo.scale.set(0.24, 0.24, 1);
    halo.renderOrder = 4;
    for (const m of [body, head, lens, cone, halo]) { m.frustumCulled = false; root.add(m); }
    scene.add(root);
    return { root, cone, halo };
  }
  const peerRigs = new Map();
  let selfRig = null;
  const peerBeams = []; // [{ x, y, z, dx, dz }] 현재 같은 층에서 손전등을 켠 동료 목록

  function hidePeerTorches() {
    peerBeams.length = 0;
    for (const p of peerSpots) { p.sp.visible = false; p.sp.intensity = 0; }
    for (const q of peerRigs.values()) q.root.visible = false;
    if (selfRig) selfRig.root.visible = false;
  }

  function syncTorchNet() {
    const want = active && torch ? 1 : 0;
    if ((me.fl || 0) === want) return;
    me.fl = want;
    if (net && !net.solo) net.send({ t: 'fl', on: want });
  }

  if (net) {
    const later = (fn) => (m) => queueMicrotask(() => fn(m));
    const putFl = (id, on) => { const e = people?.get(id); if (e) e.fl = on ? 1 : 0; };
    net.on('fl', (m) => putFl(m.id, m.on));
    net.on('join', later((m) => putFl(m.p?.id, m.p?.fl)));
    net.on('floor', later((m) => putFl(m.id, m.fl)));
    net.on('welcome', later((m) => {
      for (const p of m.people || []) putFl(p.id, p.fl);
      if (active && torch && !net.solo) { me.fl = 1; net.send({ t: 'fl', on: 1 }); }
    }));
  }

  // 어둠 속 부유 먼지 입자 (단일 draw call, 모바일 16 / PC 36, 3프레임마다 갱신)
  const MOTE_N = MODE.lite || isMobile ? 16 : 36;
  let moteTick = 0;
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
  jumpCv.width = 480;
  jumpCv.height = 360;
  jumpCv.hidden = true;

  // 바디캠 REC 상단 상태바 + 실시간 ECG + EMF
  const ecgCv = document.createElement('canvas');
  ecgCv.className = 'hcEcg';
  ecgCv.width = 72;
  ecgCv.height = 20;
  const ecgCtx = ecgCv.getContext('2d');
  const ecgBuf = new Float32Array(72);

  const camRecTxt = h('span', { textContent: 'REC' });
  const camTime = h('span', { className: 'hcTime', textContent: '04:04:00' });
  const camZone = h('span', { className: 'hcZone', textContent: 'AXON-1F' });
  const camBpm = h('span', { className: 'hcBpm', textContent: '♥ 72' });
  const camEmf = h('span', { className: 'hcEmf', textContent: 'EMF 1' });
  const camBat = h('span', { className: 'hcBat', textContent: 'BAT 100%' });
  const camSan = h('span', { className: 'hcSan', textContent: 'SAN 100%' });
  const camBar = h('div', { className: 'hCam' },
    h('span', { className: 'hcRec' }, h('i'), camRecTxt),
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
  const titleTag = h('em');
  const titleMain = h('strong');
  const titleSub = h('p');
  const titleCard = h('div', { className: 'hTitle', hidden: true }, titleTag, titleMain, titleSub);
  const fxEl = h('div', { id: 'horrorFx', 'aria-hidden': 'true', hidden: true }, vig, corners, pulse, camBar, hallu, titleCard, jumpCv, glitch, sub);
  document.body.append(fxEl);

  const torchLabel = h('span', { textContent: '손전등 켜짐' });
  const torchBtn = h('button', {
    type: 'button',
    id: 'hTorchBtn',
    hidden: true,
    'aria-pressed': 'true',
    onclick: () => toggleTorch(),
  }, icon('torch'), torchLabel, h('kbd', { textContent: 'F', 'aria-hidden': 'true' }));
  const exitBtn = h('button', {
    type: 'button',
    id: 'hExitBtn',
    hidden: true,
    onclick: () => { audio.play('ui_click'); onExit?.(); },
  }, icon('close'), h('span', { textContent: '공포 끄기' }));
  let brightness = 1;
  try {
    const bv = parseFloat(localStorage.getItem(BRIGHT_KEY));
    if (Number.isFinite(bv)) brightness = Math.max(0.5, Math.min(2, bv));
  } catch {}
  const brightOut = h('output', { textContent: `${Math.round(brightness * 100)}%` });
  const brightRange = h('input', {
    type: 'range',
    min: '0.5',
    max: '2',
    step: '0.05',
    value: String(brightness),
    'aria-label': '공포 화면 밝기',
    oninput: () => setBrightness(+brightRange.value),
    onchange: () => audio.play('ui_click'),
  });
  const brightBar = h('label', { id: 'hBrightBar', hidden: true, title: '공포 화면 밝기 조절 (어두우면 오른쪽으로 밀어 주세요)' },
    h('span', { className: 'hbLbl', textContent: '☀ 밝기' }),
    brightRange,
    brightOut,
  );
  for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'click']) {
    brightBar.addEventListener(ev, (e) => e.stopPropagation());
  }
  document.querySelector('.hLeft')?.append(torchBtn, brightBar, exitBtn);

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
  let silenceT = 0;
  let nextSilence = 24;
  let nextWatcher = 20;
  let nextDoorCreak = 26;
  let nextAnomaly = 24; // 빈 방 전화벨 · 벽 너머 발소리 · 이름 부르기 등 심리적 이상 현상
  let paceGhost = null; // { x, z, dx, dz, left, t } 벽 너머를 걸어가는 보이지 않는 발소리
  let phantomRing = null; // { x, z, left, t } 다가가면 뚝 멈추는 빈 방 내선전화/종소리
  let watcher = null; // 시야 가장자리에만 서 있다가 돌아보면 0.12초 만에 사라지는 응시자
  let walkDur = 0;
  let wasMoving = false;
  let echoStepAt = 0;
  let echoStepCd = 0;
  let hudAnomalyT = 0;
  let hudAnomalyKind = 0;
  let nextHudAnomaly = 18;
  let fovShift = 0;
  let beatT = 0;
  let camTick = 0;
  let ecgTick = 0;
  let ecgPhase = 0;
  let subTimer = 0;
  let seqTimers = [];
  let titleTimer = 0;
  let glitchTimer = 0;
  let halluTimer = 0;
  let phaseT = 0;
  let lampMul = 0.14;
  let jumpState = null;
  let lastJumpAt = 0;

  function syncBrightCss() {
    const root = document.documentElement;
    if (!active) {
      root.style.removeProperty('--h-br');
      root.style.removeProperty('--h-vig');
      return;
    }
    const lift = Math.max(0, brightness - 1);
    const dark = Math.max(0, 1 - brightness) * 2;
    const cssBr = 1 + lift * 0.68 - dark * 0.24;
    const cssVig = 1 - lift * 0.56;
    root.style.setProperty('--h-br', cssBr.toFixed(3));
    root.style.setProperty('--h-vig', Math.max(0.35, cssVig).toFixed(3));
  }

  function setBrightness(v, silent = false) {
    const next = Math.max(0.5, Math.min(2, Math.round((+v || 1) * 20) / 20));
    brightness = next;
    brightRange.value = String(next);
    brightOut.textContent = `${Math.round(next * 100)}%`;
    try { localStorage.setItem(BRIGHT_KEY, String(next)); } catch {}
    syncBrightCss();
    if (active) dress();
    if (!silent) onBright?.(next);
  }

  let lastHorFx = null, lastHorStress = null, lastLowSan = false, lastPulse = -1;
  function syncShader(stress = 0) {
    const post = fx?.();
    const hasWebGlFx = !!(active && post?.on);
    const stressOn = active && stress > 0.35;
    if (lastHorFx !== hasWebGlFx) {
      lastHorFx = hasWebGlFx;
      document.documentElement.classList.toggle('horror-fx', hasWebGlFx);
    }
    if (lastHorStress !== stressOn) {
      lastHorStress = stressOn;
      document.documentElement.classList.toggle('horror-stress', stressOn);
    }
    if (post?.m?.last?.uniforms?.uHor) {
      post.m.last.uniforms.uHor.value.set(active ? 1 : 0, active ? stress : 0, phaseT);
    }
    if (post?.m?.last?.uniforms?.uHbr) {
      post.m.last.uniforms.uHbr.value = active ? brightness : 1;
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
    if (watcher?.b) watcher.b.dispose();
    watcher = null;
    decorFloor = '';
  }

  function buildDecor() {
    clearDecor();
    const curFl = fl(), S = space?.();
    if (!active || !curFl || !S) return;
    decorFloor = curFl.f;
    const list = FLOOR_DECALS[decorFloor] || [];
    const pGeo = new THREE.PlaneGeometry(0.42, 0.64);
    pGeo.rotateX(-Math.PI / 2);
    const pOpt = { map: getPrintTex(), transparent: true, alphaTest: 0.02, depthWrite: false, opacity: 0.84, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 };
    const pMat = new THREE.MeshLambertMaterial(pOpt);
    const hGeo = new THREE.PlaneGeometry(0.24, 0.32);
    const hOpt = { map: getHandTex(), transparent: true, alphaTest: 0.02, depthWrite: false, opacity: 0.86, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 };
    const hMat = new THREE.MeshLambertMaterial(hOpt);
    let usedPrint = false, usedHand = false;
    for (const [px, py, kind, extra] of list) {
      const rawX = curFl.X(px), rawZ = curFl.Z(py);
      if (kind === 'prints') {
        const [sx, sz] = S.snap(rawX, rawZ);
        const baseY = Math.max(0, S.base(sx, sz));
        const m = new THREE.Mesh(pGeo, pMat);
        m.position.set(sx, baseY + 0.004, sz);
        m.rotation.y = (extra || 0) * Math.PI / 180;
        m.renderOrder = 1;
        decorGroup.add(m);
        usedPrint = true;
      } else if (kind === 'hand') {
        // 피 묻은 손자국: 공중 부유 Billboard 제거 → 가장 가까운 실제 벽면(몰딩 위)에 납작하게 밀착
        const w = snapToWall(curFl, rawX, rawZ, 0.16);
        if (!w) continue;
        const m = new THREE.Mesh(hGeo, hMat);
        m.position.set(w.x, 1.48 + (hash2(px, py) - 0.5) * 0.22, w.z);
        m.rotation.y = w.ry;
        m.rotation.z = (hash2(py, px) - 0.5) * 0.24;
        m.renderOrder = 2;
        decorGroup.add(m);
        usedHand = true;
      } else if (kind === 'wall') {
        // 벽면 혈흔 낙서: 가장 가까운 실제 벽면(몰딩 위)에 납작하게 밀착
        const w = snapToWall(curFl, rawX, rawZ, 0.48);
        if (!w) continue;
        const gOpt = { map: getGraffitiTex(extra), transparent: true, alphaTest: 0.02, depthWrite: false, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 };
        const gMat = new THREE.MeshLambertMaterial(gOpt);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.31), gMat);
        m.position.set(w.x, 1.54 + (hash2(px, py) - 0.5) * 0.2, w.z);
        m.rotation.y = w.ry;
        m.renderOrder = 2;
        decorGroup.add(m);
      }
    }
    if (!usedPrint) { pGeo.dispose(); pMat.dispose(); }
    if (!usedHand) { hGeo.dispose(); hMat.dispose(); }
    // 3D 거미줄 + 벽 균열/곰팡이/물때 + 바닥 먼지/흩어진 낡은 서류 + 건물 재질 노후화 적용
    buildFloorDecay(decorGroup, curFl, S);
    applyBuildingAge(true, curFl);
  }

  function spawnPhantom() {
    const curFl = fl(), S = space?.();
    if (!active || !curFl || !S || phantom) return;
    camera.getWorldDirection(CAM_DIR);
    // 복도 정면~약간 측면 어둠 끝에 서서 플레이어를 응시 — 눈을 돌리면 다가오고, 비추면 얼어붙다 깜빡임 속으로 사라진다(갑툭튀 없음)
    const spread = (Math.random() - 0.5) * 0.85;
    const ang = Math.atan2(CAM_DIR.x, CAM_DIR.z) + spread;
    const dist = 10 + Math.random() * 4.5;
    const [sx, sz] = S.snap(me.pos.x + Math.sin(ang) * dist, me.pos.z + Math.cos(ang) * dist);
    if (Math.hypot(sx - me.pos.x, sz - me.pos.z) < 6.8) return;
    const b = new Billboard(scene);
    const art = getPhantomArt();
    b.image(art, art.height / 1.88);
    b.u.uFade.value = 0.88;
    b.show(true);
    phantom = { b, x: sx, z: sz, seenT: 0, ttl: 15, stepT: 0.7 };
  }

  // 빈 방에서 들리는 보이지 않는 존재의 활동 (전화벨/벽 너머 발소리/이름 속삭임)
  function triggerOfficeAnomaly() {
    const S = space?.();
    if (!active || !S) return;
    camera.getWorldDirection(CAM_DIR);
    const roll = Math.random();
    if (roll < 0.34 && !paceGhost) {
      // A) 벽 너머/인접 복도를 천천히 가로지르는 발소리 (스테레오 패닝으로 지나가는 느낌)
      const side = Math.random() < 0.5 ? 1 : -1;
      const sx = me.pos.x + (-CAM_DIR.z * side * 5.2) + CAM_DIR.x * 2.5;
      const sz = me.pos.z + (CAM_DIR.x * side * 5.2) + CAM_DIR.z * 2.5;
      const [px, pz] = S.snap(sx, sz);
      paceGhost = { x: px, z: pz, dx: -CAM_DIR.x * 0.95, dz: -CAM_DIR.z * 0.95, left: 4 + ((Math.random() * 3) | 0), t: 0.1 };
    } else if (roll < 0.66 && !phantomRing) {
      // B) 어두운 빈 사무실에서 울리는 신호음 — 가까이 가면 뚝 멈춘다
      const ang = Math.atan2(CAM_DIR.x, CAM_DIR.z) + (Math.random() - 0.5) * 2.2;
      const dist = 7.5 + Math.random() * 5;
      const [rx, rz] = S.snap(me.pos.x + Math.sin(ang) * dist, me.pos.z + Math.cos(ang) * dist);
      if (Math.hypot(rx - me.pos.x, rz - me.pos.z) > 5.5) {
        phantomRing = { x: rx, z: rz, left: 3, t: 0.05 };
      }
    } else {
      // C) 귓가 바로 뒤에서 내 이름을 부르는 나지막한 속삭임 (비명·갑툭튀 없이 심리적 소름)
      const side = Math.random() < 0.5 ? 1 : -1;
      const wx = me.pos.x + (-CAM_DIR.z * side * 0.85) - CAM_DIR.x * 0.7;
      const wz = me.pos.z + (CAM_DIR.x * side * 0.85) - CAM_DIR.z * 0.7;
      audio.play('horror_whisper', { x: wx, z: wz, gain: 0.65 });
      const nm = me.prof?.name;
      showHallucination(nm ? `${nm}… 뒤돌아보지 마` : '방금 네 이름 부르지 않았어?');
    }
  }

  // 등 뒤 닫힌 문이 혼자 끼이익 열리거나, 방금 지나온 열린 문이 쾅 닫히는 기이한 현상
  function creakBehindDoor() {
    const curFl = fl();
    if (!curFl?.doors?.length) return;
    camera.getWorldDirection(CAM_DIR);
    for (const d of curFl.doors) {
      if (d.kind === 'gate' || d.kind === 'stall') continue;
      const dx = d.x - me.pos.x, dz = d.z - me.pos.z, dist = Math.hypot(dx, dz);
      if (dist < 2.4 || dist > 10) continue;
      const dot = (dx / dist) * CAM_DIR.x + (dz / dist) * CAM_DIR.z;
      if (dot > -0.1) continue; // 등 뒤 문만 선택
      if (d.open > 0.45) {
        d.open = 0;
        audio.play('horror_slam', { x: d.x, z: d.z, gain: 0.62 });
      } else {
        d.open = 0.42;
        audio.play('horror_creak', { x: d.x, z: d.z, gain: 0.72 });
      }
      return;
    }
  }

  // 시야 가장자리(38~54도 옆) 어둠 속에만 서 있다가 쳐다보면 소리 없이 사라지는 응시자
  function spawnWatcher() {
    const curFl = fl(), S = space?.();
    if (!active || !curFl || !S || watcher || phantom) return;
    camera.getWorldDirection(CAM_DIR);
    const side = Math.random() < 0.5 ? 1 : -1;
    const ang = Math.atan2(CAM_DIR.x, CAM_DIR.z) + side * (0.64 + Math.random() * 0.28);
    const dist = 6.2 + Math.random() * 3.8;
    const [sx, sz] = S.snap(me.pos.x + Math.sin(ang) * dist, me.pos.z + Math.cos(ang) * dist);
    if (Math.hypot(sx - me.pos.x, sz - me.pos.z) < 4.5) return;
    const b = new Billboard(scene);
    const art = getPhantomArt();
    b.image(art, art.height / 1.9);
    b.u.uFade.value = 0.72;
    b.show(true);
    b.shadow.visible = false;
    watcher = { b, x: sx, z: sz, ttl: 9, fadeOut: 0 };
  }

  function syncTorchUi() {
    torchBtn.hidden = !active;
    brightBar.hidden = !active;
    exitBtn.hidden = !active;
    torchBtn.setAttribute('aria-pressed', String(torch));
    torchBtn.classList.toggle('off', !torch);
    torchBtn.classList.toggle('low', storyOn && battery <= 22);
    torchLabel.textContent = storyOn
      ? (torch ? `손전등 ${Math.round(battery)}%` : `손전등 꺼짐 (${Math.round(battery)}%)`)
      : (torch ? '손전등 켜짐' : '손전등 꺼짐');
    syncTorchNet();
  }

  function applyActive() {
    const next = themeOn || storyOn;
    if (next === active) { syncTorchUi(); return; }
    active = next;
    document.documentElement.classList.toggle('horror', active);
    fxEl.hidden = !active;
    spot.visible = glow.visible = motes.visible = active;
    if (active) {
      torch = true; battery = 100; sanity = 100; trauma = 0;
      camera.getWorldDirection(AIM_DIR);
      nextFlicker = 7 + Math.random() * 9;
      nextSpook = 14 + Math.random() * 14;
      nextPhantom = 16 + Math.random() * 16;
      silenceT = 0; nextSilence = 20 + Math.random() * 16;
      nextWatcher = 14 + Math.random() * 14;
      nextDoorCreak = 20 + Math.random() * 16;
      nextAnomaly = 18 + Math.random() * 16;
      paceGhost = null; phantomRing = null;
      walkDur = 0; wasMoving = false; echoStepAt = 0; echoStepCd = 8;
      hudAnomalyT = 0; nextHudAnomaly = 15 + Math.random() * 14;
      fovShift = 0;
      beatT = 0.5;
      audio.setMusicDip?.(1, 0.4);
      // 공포 점프스케어·효과음 버퍼를 워커에서 미리 구워 갑툭튀 순간 메인 스레드 프리징 방지
      audio.ahead?.([
        'horror_scream', 'horror_slam', 'horror_glass', 'horror_hijack', 'horror_stinger',
        'horror_static', 'horror_heartbeat', 'horror_flicker', 'horror_breath', 'horror_whisper',
        'horror_knock', 'horror_creak', 'horror_drip', 'horror_echo_step', 'horror_tinnitus', 'horror_alarm',
      ]);
      buildDecor();
      preloadHorrorAssets();
    } else {
      alertLv = 0; tension = 0; emfLv = 1; trauma = 0; blackoutT = 0; flickerT = 0; hardcore = false;
      silenceT = 0; hudAnomalyT = 0; fovShift = 0; paceGhost = null; phantomRing = null;
      audio.setMusicDip?.(1, 0.3);
      jumpState = null;
      clearDecor();
      hidePeerTorches();
      applyBuildingAge(false, fl());
      sub.hidden = true; hallu.hidden = true; titleCard.hidden = true; jumpCv.hidden = true;
      clearTimeout(subTimer); clearTimeout(titleTimer); clearTimeout(glitchTimer); clearTimeout(halluTimer);
      for (const id of seqTimers) clearTimeout(id); seqTimers.length = 0;
      glitch.classList.remove('on', 'red');
      fxEl.classList.remove('lowSan');
      lastLowSan = false;
      lastPulse = 0;
      pulse.style.opacity = '0';
      if (scene.fog) { scene.fog.color.set('#ffffff'); scene.fog.near = 400; scene.fog.far = 900; }
    }
    syncBrightCss();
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

  function clearSeq() {
    for (const id of seqTimers) clearTimeout(id);
    seqTimers.length = 0;
  }

  function subtitle(speaker, text, ms = 5400, keepSeq = false) {
    if (!keepSeq) clearSeq();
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

  // 여러 줄 스토리 대사를 화면 하단 중앙 고정 자막바에 차례로 이어서 출력
  function dialogue(lines) {
    clearSeq();
    if (!lines?.length) return;
    let at = 0;
    for (let i = 0; i < lines.length; i++) {
      const [speaker, text, ms = 4200] = lines[i];
      const delay = at;
      at += ms + 280;
      const run = () => { if (active) subtitle(speaker, text, ms, true); };
      if (delay === 0) run();
      else seqTimers.push(setTimeout(run, delay));
    }
  }

  function chapterTitle(tag, title, desc = '') {
    if (!active) return;
    clearTimeout(titleTimer);
    titleTag.textContent = tag || '';
    titleMain.textContent = title || '';
    titleSub.textContent = desc || '';
    titleSub.hidden = !desc;
    titleCard.hidden = false;
    titleCard.classList.remove('on');
    void titleCard.offsetWidth;
    titleCard.classList.add('on');
    titleTimer = setTimeout(() => { titleCard.hidden = true; }, 2950);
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
    // 화면 사방에 흩어지지 않고 시선 상단 중앙 주변(±2%)으로만 고정 떨림 출력
    hallu.style.left = `${48 + Math.random() * 4}%`;
    hallu.style.top = `${19.5 + Math.random() * 3}%`;
    hallu.hidden = false;
    hallu.classList.remove('on');
    void hallu.offsetWidth;
    hallu.classList.add('on');
    halluTimer = setTimeout(() => { hallu.hidden = true; }, 1900);
  }

  function jumpscare(type = 'face', { force = false, dur = 0.68 } = {}) {
    if (!active && !force) return;
    const now = performance.now();
    // 갑툭튀 남발 방지: 최소 38초 쿨타임 (정말 잡혔을 때만 희소하고 강렬하게 발동)
    if (!force && now - lastJumpAt < 38000) {
      flash(true, 280);
      trauma = Math.min(1, trauma + 0.55);
      audio.play('horror_slam', { gain: 0.85 });
      return;
    }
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
    const b = brightness;
    const extra = Math.max(0, b - 1);
    if (scene.fog) {
      TMP_COL.copy(COLD_FOG).lerp(RED_FOG, alertLv * 0.7);
      if (extra > 0) TMP_COL.offsetHSL(0, 0, extra * 0.045);
      scene.fog.color.copy(TMP_COL);
      scene.fog.near = (roof ? 3.8 : 1.15) * (0.85 + 0.15 * b + extra * 0.45);
      scene.fog.far = (roof ? 30 : 13.2) * (0.78 + 0.22 * b + extra * 0.58);
    }
    if (scene.background?.isColor) scene.background.copy(TMP_COL);
    else scene.background = TMP_COL.clone();
    scene.environmentIntensity = MODE.lite ? 0 : 0.055 * (0.25 + 0.75 * b + extra * 1.45);
    // WebGL 후처리가 꺼진 모바일/저사양에서는 느린 CSS filter 대신 exposure로 부드럽게 밝기 연동
    const post = fx?.();
    if (renderer && !post?.on) {
      const dark = Math.max(0, 1 - b) * 2;
      renderer.toneMappingExposure = 0.92 + extra * 0.56 - dark * 0.16;
    }
    light.sun.intensity = (roof ? 0.25 : 0.055) * (0.55 + 0.45 * b + extra * 0.85);
    light.sun.color.set(alertLv > 0.3 ? '#802424' : '#3d4c6b');
    TMP_COL.copy(COLD_HEMI).lerp(RED_HEMI, alertLv * 0.72);
    light.hemi.color.copy(TMP_COL);
    light.hemi.groundColor.set(extra > 0.25 ? '#121622' : '#05060a');
    light.hemi.intensity = (MODE.lite ? 0.29 : 0.115) * (0.55 + 0.45 * b + extra * 1.65) + alertLv * 0.07;
    syncBrightCss();
    if (decorFloor !== fl()?.f) buildDecor();
    if (camera) {
      const wantFar = roof ? 58 : Math.round(Math.max(20, (scene.fog?.far || 14) * 1.45));
      if (camera.far !== wantFar) { camera.far = wantFar; camera.updateProjectionMatrix(); }
    }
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
      jumpState.acc = (jumpState.acc || 0) + dt;
      if (jumpState.t >= jumpState.dur) {
        jumpState = null;
        jumpCv.hidden = true;
      } else if (jumpState.acc >= 0.033) {
        jumpState.acc = 0;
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
      const low = sanity < 45;
      if (low !== lastLowSan) { lastLowSan = low; fxEl.classList.toggle('lowSan', low); }
    } else {
      battery = 100; sanity = 100;
      if (lastLowSan) { lastLowSan = false; fxEl.classList.remove('lowSan'); }
    }

    // ── 1) 정적(Dead Silence) 주기: BGM이 서서히 꺼지며 숨 막히는 무음 + 가느다란 이명 ──
    if (silenceT > 0) {
      silenceT -= dt;
      if (silenceT <= 0) {
        silenceT = 0;
        nextSilence = 26 + Math.random() * 22;
        audio.setMusicDip?.(1, 3.0);
      }
    } else if ((nextSilence -= dt) <= 0) {
      silenceT = 11 + Math.random() * 8;
      audio.setMusicDip?.(0, 2.4);
      audio.play('horror_tinnitus', { gain: 0.42 });
      if (Math.random() < 0.65) spawnWatcher();
    }

    // ── 2) 걷다가 멈춘 직후 0.45~0.65초 뒤 등 뒤에서 "한 발짝 더" 들리는 기이한 발소리 ──
    if (echoStepCd > 0) echoStepCd -= dt;
    const movingNow = me.move === 1 || me.move === 2;
    if (movingNow) {
      walkDur += dt;
    } else {
      if (wasMoving && walkDur >= 1.0 && echoStepCd <= 0 && Math.random() < (silenceT > 0 ? 0.62 : 0.36)) {
        echoStepAt = 0.42 + Math.random() * 0.24;
        echoStepCd = silenceT > 0 ? 12 : 19;
      }
      walkDur = 0;
    }
    wasMoving = movingNow;
    if (echoStepAt > 0) {
      echoStepAt -= dt;
      if (echoStepAt <= 0) {
        camera.getWorldDirection(CAM_DIR);
        const bx = me.pos.x - CAM_DIR.x * 1.65 + (Math.random() - 0.5) * 0.4;
        const bz = me.pos.z - CAM_DIR.z * 1.65 + (Math.random() - 0.5) * 0.4;
        audio.play('horror_echo_step', { x: bx, z: bz, gain: silenceT > 0 ? 0.88 : 0.68 });
        if (Math.random() < 0.45) showHallucination('방금 한 발짝 더 들리지 않았어?');
      }
    }

    // ── 3) 시야 구석 응시자 & 등 뒤 혼자 삐걱이는 문 & 바디캠 미세 이상 ──
    if ((nextWatcher -= dt) <= 0) {
      nextWatcher = (silenceT > 0 ? 14 : 24) + Math.random() * 18;
      spawnWatcher();
    }
    if ((nextDoorCreak -= dt) <= 0) {
      nextDoorCreak = (silenceT > 0 ? 15 : 26) + Math.random() * 18;
      creakBehindDoor();
    }
    if ((nextAnomaly -= dt) <= 0) {
      nextAnomaly = (silenceT > 0 ? 16 : 26) + Math.random() * 18;
      triggerOfficeAnomaly();
    }
    if (paceGhost) {
      paceGhost.t -= dt;
      if (paceGhost.t <= 0) {
        paceGhost.t = 0.68 + Math.random() * 0.22;
        paceGhost.x += paceGhost.dx;
        paceGhost.z += paceGhost.dz;
        audio.play('horror_stomp', { x: paceGhost.x, z: paceGhost.z, gain: 0.58 });
        if (--paceGhost.left <= 0) paceGhost = null;
      }
    }
    if (phantomRing) {
      const rd = Math.hypot(phantomRing.x - me.pos.x, phantomRing.z - me.pos.z);
      if (rd < 4.2) {
        // 가까이 다가가면 뚝 끊기는 섬뜩한 정적
        phantomRing = null;
        audio.play('switch', { gain: 0.5 });
      } else {
        phantomRing.t -= dt;
        if (phantomRing.t <= 0) {
          phantomRing.t = 2.6;
          audio.play('horror_bell', { x: phantomRing.x, z: phantomRing.z, gain: 0.55 });
          if (--phantomRing.left <= 0) phantomRing = null;
        }
      }
    }
    if (hudAnomalyT > 0) hudAnomalyT -= dt;
    else if ((nextHudAnomaly -= dt) <= 0) {
      nextHudAnomaly = 15 + Math.random() * 16;
      hudAnomalyT = 2.4 + Math.random() * 1.6;
      hudAnomalyKind = (Math.random() * 4) | 0;
    }

    if ((nextFlicker -= dt) <= 0) {
      nextFlicker = (hardcore ? 8 : 13) + Math.random() * 15;
      if (!reduced()) flicker(0.45 + Math.random() * 0.65);
    }
    if ((nextSpook -= dt) <= 0) {
      const lowSan = storyOn && sanity < 55;
      nextSpook = (lowSan ? 9 : silenceT > 0 ? 11 : 19) + Math.random() * (lowSan ? 12 : 18);
      // 정적 중에는 큰 쾅 소리 대신 귓가 바로 옆(좌/우) 숨소리·속삭임·물방울 등 섬뜩한 소음 위주
      const sideSign = Math.random() < 0.5 ? 1 : -1;
      const sx = silenceT > 0
        ? me.pos.x + (-CAM_DIR.z * sideSign * 0.95) - CAM_DIR.x * 0.6
        : me.pos.x + Math.cos(Math.random() * Math.PI * 2) * (3.2 + Math.random() * 5);
      const sz = silenceT > 0
        ? me.pos.z + (CAM_DIR.x * sideSign * 0.95) - CAM_DIR.z * 0.6
        : me.pos.z + Math.sin(Math.random() * Math.PI * 2) * (3.2 + Math.random() * 5);
      const roll = Math.random();
      if (silenceT > 0) {
        if (roll < 0.34) audio.play('horror_breath', { x: sx, z: sz, gain: 0.72 });
        else if (roll < 0.64) audio.play('horror_whisper', { x: sx, z: sz, gain: 0.58 });
        else if (roll < 0.86) audio.play('horror_drip', { x: sx, z: sz, gain: 0.78 });
        else audio.play('horror_knock', { x: sx, z: sz, gain: 0.55 });
      } else {
        if (roll < 0.2) audio.play('horror_knock', { x: sx, z: sz, gain: 0.78 });
        else if (roll < 0.38) audio.play('horror_whisper', { x: sx, z: sz, gain: 0.6 });
        else if (roll < 0.54) audio.play('horror_creak', { x: sx, z: sz, gain: 0.68 });
        else if (roll < 0.70) audio.play('horror_drip', { x: sx, z: sz, gain: 0.72 });
        else if (roll < 0.85) audio.play('horror_breath', { x: sx, z: sz, gain: 0.6 });
        else { audio.play('horror_slam', { x: sx, z: sz, gain: 0.75 }); trauma = Math.min(1, trauma + 0.35); }
      }
      if (lowSan || Math.random() < 0.32) showHallucination();
    }
    if ((nextPhantom -= dt) <= 0) {
      nextPhantom = (hardcore ? 16 : 25) + Math.random() * 20;
      spawnPhantom();
    }

    let flk = 1;
    if (blackoutT > 0) flk = 0.04;
    else if (flickerT > 0 && !reduced()) flk = Math.sin(phaseT * 60) * Math.sin(phaseT * 23) > -0.15 ? 1 : 0.16;
    const redPulse = alertLv > 0 ? (0.5 + 0.5 * Math.sin(phaseT * 3.8)) * alertLv : 0;
    const br = brightness;
    const brExtra = Math.max(0, br - 1);
    lampMul = (0.13 * (0.6 + 0.4 * br + brExtra * 1.35) + redPulse * 0.07) * flk;
    if (light) LF.uLFk.value = (light.lampGain || 1.8) * lampMul;
    setLampDim(flk, redPulse);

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
    target.position.copy(camera.position).addScaledVector(AIM_DIR, 10);
    target.updateMatrixWorld();
    spot.intensity = beamK * (MODE.lite ? 3.8 : 27.5) * (0.72 + 0.28 * br + brExtra * 0.4);
    glow.position.set(me.pos.x, me.pos.y + 1.38, me.pos.z);
    glow.intensity = (torch ? 1.55 : 0.26) * (0.6 + 0.4 * br + brExtra * 0.95) * (blackoutT > 0 ? 0.2 : 1) * (MODE.lite ? 0.45 : 1);

    // 다른 사원들(및 3인칭 본인)의 3D 손전등 + 볼류메트릭 빛줄기 + 근거리 실시간 스포트라이트
    {
      const S = space?.();
      const showSelf = view?.() === 3 && beamK > 0.05 && me.actor?.root.visible && !me.disguise;
      if (showSelf) {
        selfRig ||= makeTorchRig();
        const ax = AIM_DIR.x, az = AIM_DIR.z, al = Math.hypot(ax, az) || 1;
        const fx0 = ax / al, fz0 = az / al, rx = -fz0, rz = fx0;
        const hy = me.pos.y + (me.pose === 'sit' ? 0.78 : 1.04) + (me.actor.u?.uHop?.value || 0);
        const hx = me.pos.x + rx * 0.24 + fx0 * 0.16;
        const hz = me.pos.z + rz * 0.24 + fz0 * 0.16;
        selfRig.root.visible = true;
        selfRig.root.position.set(hx, hy, hz);
        selfRig.root.lookAt(hx + AIM_DIR.x * 4, hy + AIM_DIR.y * 4, hz + AIM_DIR.z * 4);
        const len = S ? Math.max(0.55, Math.min(4.8, S.ray(hx, hy, hz, hx + AIM_DIR.x * 4.8, hy + AIM_DIR.y * 4.8, hz + AIM_DIR.z * 4.8, 0, 1.5) * 4.8)) : 4.4;
        selfRig.cone.scale.set(0.75, 0.75, len);
      } else if (selfRig) {
        selfRig.root.visible = false;
      }

      peerBeams.length = 0;
      const litPeers = [];
      if (people) {
        for (const e of people.values()) {
          const ok = e.fl && e.f === me.f && !hidden?.has(e.id) && !e.disguise && e.actor?.root.visible;
          if (!ok) {
            const q = peerRigs.get(e);
            if (q) q.root.visible = false;
            continue;
          }
          const dx = Math.sin(e.heading || 0), dz = Math.cos(e.heading || 0);
          const rx = -dz, rz = dx;
          const hy = e.pos.y + (e.pose === 'sit' ? 0.78 : 1.04) + (e.actor.u?.uHop?.value || 0);
          const hx = e.pos.x + rx * 0.24 + dx * 0.16;
          const hz = e.pos.z + rz * 0.24 + dz * 0.16;
          let q = peerRigs.get(e);
          if (!q) { q = makeTorchRig(); peerRigs.set(e, q); }
          q.root.visible = true;
          q.root.position.set(hx, hy, hz);
          q.root.lookAt(hx + dx * 5, hy - 0.18, hz + dz * 5);
          const hit = S ? S.ray(hx, hy, hz, hx + dx * 5.2, hy - 0.15, hz + dz * 5.2, 0, 1.5) : 1;
          const beamLen = Math.max(0.55, Math.min(5.2, hit * 5.2));
          q.cone.scale.set(0.95, 0.95, beamLen);
          const d2 = (e.pos.x - me.pos.x) ** 2 + (e.pos.z - me.pos.z) ** 2;
          if (d2 < 324) {
            const item = { x: hx, y: hy, z: hz, dx, dz, d2 };
            peerBeams.push(item);
            litPeers.push(item);
          }
        }
        // 떠난 사원의 리그는 정리
        for (const [e, q] of peerRigs) {
          if (!people.has(e.id)) { q.root.parent?.remove(q.root); peerRigs.delete(e); }
        }
      }
      litPeers.sort((a, b) => a.d2 - b.d2);
      const peerPow = (MODE.lite ? 2.4 : 15.5) * (0.72 + 0.28 * br + brExtra * 0.32) * (blackoutT > 0 ? 0.18 : 1);
      for (let i = 0; i < peerSpots.length; i++) {
        const slot = peerSpots[i], p = litPeers[i];
        if (p) {
          slot.sp.visible = true;
          slot.sp.position.set(p.x, p.y, p.z);
          slot.tg.position.set(p.x + p.dx * 8, p.y - 0.3, p.z + p.dz * 8);
          slot.tg.updateMatrixWorld();
          slot.sp.intensity = peerPow;
        } else {
          slot.sp.visible = false;
          slot.sp.intensity = 0;
        }
      }
    }

    if ((++moteTick % 3) === 0) {
      const mdt = dt * 3;
      const pa = moteGeo.attributes.position.array;
      for (let i = 0; i < MOTE_N; i++) {
        const ix = i * 3;
        pa[ix] += Math.sin(phaseT * 0.5 + moteSeed[i]) * 0.08 * mdt;
        pa[ix + 1] += 0.045 * mdt;
        pa[ix + 2] += Math.cos(phaseT * 0.45 + moteSeed[i]) * 0.08 * mdt;
        if (pa[ix] - me.pos.x > 5) pa[ix] -= 10; else if (pa[ix] - me.pos.x < -5) pa[ix] += 10;
        if (pa[ix + 2] - me.pos.z > 5) pa[ix + 2] -= 10; else if (pa[ix + 2] - me.pos.z < -5) pa[ix + 2] += 10;
        if (pa[ix + 1] > me.pos.y + 2.8) pa[ix + 1] = me.pos.y + 0.15;
      }
      moteGeo.attributes.position.needsUpdate = true;
    }
    moteMat.opacity = torch ? 0.25 : 0.08;

    if (scene.fog) {
      TMP_COL.copy(COLD_FOG).lerp(RED_FOG, redPulse * 0.78);
      scene.fog.color.copy(TMP_COL);
      scene.background?.copy?.(TMP_COL);
    }

    const dLit = [0, 0, 0];
    for (const b of decalBills) {
      const u = b.userData;
      tintActor(dLit, u.x, u.z);
      b.u.tint.value.setRGB(dLit[0], dLit[1] * 0.92, dLit[2] * 0.92);
      b.place(u.x, u.y, u.z, camera.position.x, camera.position.z);
      b.shadow.visible = false;
    }
    if (watcher) {
      watcher.ttl -= dt;
      const dx = watcher.x - camera.position.x, dz = watcher.z - camera.position.z;
      const d = Math.hypot(dx, dz) || 1;
      const dot = (dx / d) * CAM_DIR.x + (dz / d) * CAM_DIR.z;
      // 시야를 직접 돌리는 순간(dot > 0.86) 소리 없이 스르륵 사라지며 기묘한 이질감을 남김
      if (dot > 0.86 && watcher.fadeOut === 0) {
        watcher.fadeOut = 0.001;
        audio.play('horror_breath', { x: watcher.x, z: watcher.z, gain: 0.36 });
      }
      if (watcher.fadeOut > 0) watcher.fadeOut += dt * 7.5;
      if (watcher.ttl <= 0 || watcher.fadeOut >= 1 || d < 2.8) {
        watcher.b.dispose();
        watcher = null;
      } else {
        if (stalkerCanvas && watcher.b.img !== stalkerCanvas) watcher.b.image(stalkerCanvas, stalkerCanvas.height / 1.9);
        const baseY = Math.max(0, space?.()?.base(watcher.x, watcher.z) || 0);
        tintActor(dLit, watcher.x, watcher.z);
        watcher.b.u.uFade.value = (1 - watcher.fadeOut) * 0.72;
        watcher.b.u.tint.value.setRGB(Math.max(0.022, dLit[0] * 0.8), Math.max(0.022, dLit[1] * 0.8), Math.max(0.026, dLit[2] * 0.85));
        watcher.b.place(watcher.x, baseY, watcher.z, camera.position.x, camera.position.z);
        watcher.b.shadow.visible = false;
      }
    }
    if (phantom) {
      phantom.ttl -= dt;
      const dx = phantom.x - camera.position.x, dz = phantom.z - camera.position.z;
      const d = Math.hypot(dx, dz) || 1;
      const dot = (dx / d) * CAM_DIR.x + (dz / d) * CAM_DIR.z;
      const lit = torch && dot > 0.72 && d < 16;
      if (lit) {
        // 비추면 그 자리에 얼어붙어 노려보다가 짧은 정전 깜빡임과 함께 흔적 없이 사라짐 (갑툭튀 없음)
        if (phantom.seenT === 0) audio.play('horror_static', { gain: 0.52 });
        phantom.seenT += dt;
      } else if (dot < 0.35 && d > 2.8) {
        // 고개를 돌린 사이에만 조용히 한 발씩 다가오는 '우는 천사'형 공포 연출
        const S = space?.();
        const nx = phantom.x - (dx / d) * 1.45 * dt;
        const nz = phantom.z - (dz / d) * 1.45 * dt;
        if (S) { const [sx, sz] = S.snap(nx, nz); phantom.x = sx; phantom.z = sz; }
        else { phantom.x = nx; phantom.z = nz; }
        if ((phantom.stepT -= dt) <= 0) {
          phantom.stepT = 0.75 + Math.random() * 0.3;
          audio.play('horror_echo_step', { x: phantom.x, z: phantom.z, gain: 0.55 });
        }
      }
      if (phantom.ttl <= 0 || phantom.seenT > 0.95 || d < 3.0) {
        if (d < 3.0) {
          // 등 뒤 코앞까지 다가왔을 때: 비명 대신 목덜미 숨소리 + 짧은 암전
          audio.play('horror_breath', { x: phantom.x, z: phantom.z, gain: 0.9 });
          blackoutT = Math.max(blackoutT, 1.3);
          flicker(0.75);
          const nm = me.prof?.name;
          showHallucination(nm ? `${nm}… 바로 뒤에 있어` : '바로 뒤에 있어');
        } else if (phantom.seenT > 0.95) {
          flicker(0.35);
          flash(false, 160);
        }
        phantom.b.dispose();
        phantom = null;
      } else {
        if (stalkerCanvas && phantom.b.img !== stalkerCanvas) phantom.b.image(stalkerCanvas, stalkerCanvas.height / 1.88);
        const baseY = Math.max(0, space?.()?.base(phantom.x, phantom.z) || 0);
        phantom.b.u.uSway.value = lit ? 0 : Math.sin(phaseT * 3.8) * 0.035;
        tintActor(dLit, phantom.x, phantom.z);
        phantom.b.u.tint.value.setRGB(Math.max(0.014, dLit[0]), Math.max(0.014, dLit[1] * 0.96), Math.max(0.018, dLit[2] * 1.02));
        phantom.b.place(phantom.x, baseY, phantom.z, camera.position.x, camera.position.z);
      }
    }

    const sanStress = storyOn ? Math.max(0, (50 - sanity) / 50) * 0.45 : 0;
    const pulseLv = Math.max(tension, redPulse * 0.45, sanStress);
    const bpm = Math.round(68 + tension * 102 + alertLv * 18 + sanStress * 24 + trauma * 30 + Math.sin(phaseT * 2.1) * 3);
    if ((ecgTick += dt) >= 0.1) {
      const edt = ecgTick; ecgTick = 0;
      if (innerWidth > 559) drawEcg(edt, bpm);
    }
    syncShader(Math.min(1, Math.max(tension, sanStress, trauma * 0.85)));

    if (pulseLv > 0.08) {
      const beatWave = 0.5 + 0.5 * Math.sin(phaseT * (4.2 + tension * 6.8));
      const nextP = pulseLv * (0.35 + 0.65 * beatWave);
      if (Math.abs(nextP - lastPulse) > 0.03) {
        lastPulse = nextP;
        pulse.style.opacity = nextP.toFixed(2);
      }
      if (tension > 0.18 || sanStress > 0.25) {
        if ((beatT -= dt) <= 0) {
          beatT = Math.max(0.36, 1.18 - Math.max(tension, sanStress) * 0.8);
          audio.play('horror_heartbeat', { gain: 0.35 + Math.max(tension, sanStress) * 0.65 });
        }
      }
    } else if (lastPulse !== 0) {
      lastPulse = 0;
      pulse.style.opacity = '0';
    }

    if ((camTick += dt) >= 0.25) {
      camTick = 0;
      const sec = Math.floor(phaseT) % 60;
      const emf = Math.max(emfLv, phantom || watcher ? 3 : 1, tension > 0.7 ? 5 : tension > 0.4 ? 4 : tension > 0.15 ? 3 : alertLv > 0.5 ? 2 : 1);
      // 정적/이상 현상 구간에서는 바디캠 시계가 거꾸로 흐르거나 문구가 미세하게 어긋나는 심리적 이질감 연출
      camRecTxt.textContent = hudAnomalyT > 0 && hudAnomalyKind === 3 ? 'WATCHING' : 'REC';
      if (hudAnomalyT > 0 && hudAnomalyKind === 0) {
        camTime.textContent = `04:04:${String((60 - sec) % 60).padStart(2, '0')}`;
        camZone.textContent = `AXON-${fl()?.f || '1F'}`;
      } else if (hudAnomalyT > 0 && hudAnomalyKind === 1) {
        camTime.textContent = '04:04:04';
        camZone.textContent = silenceT > 0 ? 'BEHIND-YOU' : '4F-SEALED';
      } else {
        camTime.textContent = `04:04:${String(sec).padStart(2, '0')}`;
        camZone.textContent = `AXON-${fl()?.f || '1F'}`;
      }
      camBpm.textContent = hudAnomalyT > 0 && hudAnomalyKind === 2 ? '♥ 00' : `♥ ${bpm}`;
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
    const silent = silenceT > 0 ? 0.009 : watcher ? 0.005 : 0;
    const sway = (storyOn && sanity < 50 ? (50 - sanity) / 50 * 0.012 : 0) + tension * 0.014 + silent;
    if (tr > 0.002) {
      cam.rotation.z += (Math.random() - 0.5) * 0.16 * tr;
      cam.position.x += (Math.random() - 0.5) * 0.09 * tr;
      cam.position.y += (Math.random() - 0.5) * 0.07 * tr;
    } else if (sway > 0.001) {
      cam.rotation.z += Math.sin(phaseT * (silenceT > 0 ? 1.35 : 2.7)) * sway;
    }
  }

  function tintActor(out, x, z) {
    if (!active) return false;
    // actor.js 셰이더는 선형 색공간에서 tint를 곱한 뒤 sRGB 감마(pow 1/2.2)를 적용하므로
    // 어둠 기본값을 실제 선형 밝기(0.016 ≈ 화면상 15% 어두운 실루엣)로 맞추고 사용자 공포 밝기에 연동
    const brExtra = Math.max(0, brightness - 1);
    const base = blackoutT > 0 ? 0.003 : 0.016 * (0.55 + 0.45 * brightness + brExtra * 2.6);
    let boost = 0;
    const dx = x - camera.position.x;
    const dz = z - camera.position.z;
    const dist = Math.hypot(dx, dz);
    const S = space?.();
    // 시야 원뿔·근접광 밖의 대상은 비싼 S.ray 벽면 레이캐스트를 전면 생략
    let inCone = false, coneDot = 0;
    if (torch && blackoutT <= 0 && dist < 17) {
      const len = Math.max(0.01, dist);
      coneDot = (dx / len) * AIM_DIR.x + (dz / len) * AIM_DIR.z;
      inCone = coneDot > 0.72;
    }
    if (inCone || dist < 2.5) {
      const clear = dist < 1.3 || !S || S.ray(camera.position.x, Math.max(0.8, camera.position.y), camera.position.z, x, 1.1, z, 0, 1.65) > 0.94;
      if (clear) {
        if (dist < 2.5) boost += (1 - dist / 2.5) * (torch ? 0.068 : 0.012);
        if (inCone) {
          const cone = Math.pow(Math.min(1, (coneDot - 0.72) / 0.22), 1.65);
          const fall = Math.pow(Math.max(0, 1 - dist / 17), 1.5);
          const batK = storyOn && battery < 22 ? 0.45 + 0.55 * (battery / 22) : 1;
          boost += cone * fall * 1.12 * batK;
        }
      }
    }
    // 다른 사원이 비추는 손전등도 캐릭터와 이름표를 실제로 밝힌다
    for (let i = 0; i < peerBeams.length && i < 6; i++) {
      const p = peerBeams[i];
      const pdx = x - p.x, pdz = z - p.z, pdist = Math.hypot(pdx, pdz);
      if (pdist > 14) continue;
      if (pdist < 1.8) boost += (1 - pdist / 1.8) * 0.18;
      else {
        const pdot = (pdx / pdist) * p.dx + (pdz / pdist) * p.dz;
        if (pdot > 0.74) {
          const pClear = !S || S.ray(p.x, Math.max(0.8, p.y), p.z, x, 1.1, z, 0, 1.65) > 0.94;
          if (pClear) {
            const pCone = Math.pow(Math.min(1, (pdot - 0.74) / 0.22), 1.6);
            const pFall = Math.pow(Math.max(0, 1 - pdist / 14), 1.5);
            boost += pCone * pFall * 0.88 * (blackoutT > 0 ? 0.2 : 1);
          }
        }
      }
    }
    const red = alertLv > 0 ? (0.5 + 0.5 * Math.sin(phaseT * 3.8)) * alertLv * 0.14 : 0;
    out[0] = Math.min(1.06, base + boost + red);
    out[1] = Math.min(1.02, base * 0.94 + boost * 0.93);
    out[2] = Math.min(1.04, base * 1.12 + boost * 0.86);
    return true;
  }

  function lightLevel(x, z) {
    if (!active) return 1;
    // 이름표 가시성용 고속 계산 (tags.js 자체 가림 레이캐스트와 중복되는 S.ray 호출 제거)
    const brExtra = Math.max(0, brightness - 1);
    const base = blackoutT > 0 ? 0.003 : 0.016 * (0.55 + 0.45 * brightness + brExtra * 2.6);
    let boost = 0;
    const dx = x - camera.position.x, dz = z - camera.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 2.5) boost += (1 - dist / 2.5) * (torch ? 0.068 : 0.012);
    if (torch && blackoutT <= 0 && dist < 17) {
      const len = Math.max(0.01, dist);
      const dot = (dx / len) * AIM_DIR.x + (dz / len) * AIM_DIR.z;
      if (dot > 0.72) {
        const cone = Math.pow(Math.min(1, (dot - 0.72) / 0.22), 1.65);
        const fall = Math.pow(Math.max(0, 1 - dist / 17), 1.5);
        boost += cone * fall * 1.12;
      }
    }
    for (let i = 0; i < peerBeams.length && i < 6; i++) {
      const p = peerBeams[i];
      const pdx = x - p.x, pdz = z - p.z, pdist = Math.hypot(pdx, pdz);
      if (pdist > 14) continue;
      if (pdist < 1.8) boost += (1 - pdist / 1.8) * 0.18;
      else {
        const pdot = (pdx / pdist) * p.dx + (pdz / pdist) * p.dz;
        if (pdot > 0.74) boost += Math.pow(Math.min(1, (pdot - 0.74) / 0.22), 1.6) * Math.pow(Math.max(0, 1 - pdist / 14), 1.5) * 0.88;
      }
    }
    return Math.max(0, Math.min(1, (base + boost - 0.022) * 3.2));
  }

  return {
    get active() { return active; },
    get jumping() { return !!jumpState; },
    get torch() { return torch; },
    get themeOn() { return themeOn; },
    get storyOn() { return storyOn; },
    get battery() { return battery; },
    get sanity() { return sanity; },
    get scareMode() { return scareMode; },
    get brightness() { return brightness; },
    setBrightness,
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
    charge(amount = 35) { battery = Math.max(0, Math.min(100, battery + amount)); syncTorchUi(); },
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
    dialogue,
    chapterTitle,
    dress,
    update,
    applyCamera,
    tintActor,
    lightLevel,
    reset() { themeOn = false; storyOn = false; hardcore = false; alertLv = 0; tension = 0; emfLv = 1; trauma = 0; blackoutT = 0; flickerT = 0; jumpState = null; hidePeerTorches(); me.fl = 0; if (people) for (const e of people.values()) e.fl = 0; applyActive(); },
  };
}
