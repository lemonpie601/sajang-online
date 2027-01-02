// 공포 모드 전용 3D 사옥 실사 노후화/폐허화 빌더:
// 1) 천장 모서리 & 문틀/엘리베이터 실사 3D 거미줄 (배치 병합)
// 2) 실사 벽면 균열·곰팡이·박리 데칼 (실제 벽면 자동 부착)
// 3) 실사 바닥 오염/균열 & 흩어진 낡은 사내 서류
// 4) 기존 사옥 표면(벽·대리석/타일 바닥·천장·카펫·목재·콘크리트)을 실사 노후 텍스처로 전환 및 원상복구
import * as THREE from 'three';
import { MODE, allMaterials } from './world/materials.js';
import { face as boardFace } from './boardcore.js';

const hash2 = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
const isMobile = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/* ── 1. 실사 에셋 지연 로드 & 캐시 (공포 모드 켜질 때만 로드) ── */
const loader = new THREE.TextureLoader();
const decalTexCache = new Map();
const surfaceTexCache = new Map();

const DECAL_FILES = {
  cornerWeb: 'assets/horror/cobweb_corner.png',
  drapeWeb: 'assets/horror/cobweb_drape.png',
  wallDecay: 'assets/horror/wall_decay.png',
  floorGrime: 'assets/horror/floor_grime.png',
  papers: 'assets/horror/papers_aged.png',
};

const SURFACE_SPECS = {
  wall:     ['assets/horror/wall_aged.jpg',     0.42, 0.42],
  floor:    ['assets/horror/floor_aged.jpg',    0.48, 0.48],
  ceil:     ['assets/horror/ceil_aged.jpg',     0.83, 0.83],
  carpet:   ['assets/horror/carpet_aged.jpg',   0.62, 0.62],
  wood:     ['assets/horror/wood_aged.jpg',     0.62, 0.62],
  concrete: ['assets/horror/concrete_aged.jpg', 0.45, 0.45],
};

function getDecalTex(key) {
  if (decalTexCache.has(key)) return decalTexCache.get(key);
  const t = loader.load(DECAL_FILES[key]);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = MODE.lite || isMobile ? 1 : 2;
  decalTexCache.set(key, t);
  return t;
}

function getSurfaceTex(key) {
  if (surfaceTexCache.has(key)) return surfaceTexCache.get(key);
  const [url, rx, ry] = SURFACE_SPECS[key];
  const t = loader.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = MODE.lite || isMobile ? 1 : 2;
  surfaceTexCache.set(key, t);
  return t;
}

export function preloadDecayAssets() {
  const skipHeavy = MODE.lite || isMobile;
  for (const k of Object.keys(DECAL_FILES)) {
    if (skipHeavy && (k === 'wallDecay' || k === 'floorGrime')) continue;
    getDecalTex(k);
  }
  for (const k of Object.keys(SURFACE_SPECS)) getSurfaceTex(k);
}

/* ── 2. 사각형 배치 병합기 (수십~백여 개 거미줄/균열/서류를 1번의 draw call로!) ── */
const Q_V = new THREE.Vector3(), Q_N = new THREE.Vector3(), Q_E = new THREE.Euler(), Q_Q = new THREE.Quaternion();
class QuadBatch {
  constructor() { this.P = []; this.N = []; this.U = []; }
  add(cx, cy, cz, w, h, rx = 0, ry = 0, rz = 0, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
    Q_E.set(rx, ry, rz, 'YXZ'); Q_Q.setFromEuler(Q_E);
    Q_N.set(0, 0, 1).applyQuaternion(Q_Q);
    const hw = w * 0.5, hh = h * 0.5;
    const pts = [[-hw, -hh, u0, v0], [hw, -hh, u1, v0], [hw, hh, u1, v1], [-hw, -hh, u0, v0], [hw, hh, u1, v1], [-hw, hh, u0, v1]];
    for (const [lx, ly, u, v] of pts) {
      Q_V.set(lx, ly, 0).applyQuaternion(Q_Q);
      this.P.push(cx + Q_V.x, cy + Q_V.y, cz + Q_V.z);
      this.N.push(Q_N.x, Q_N.y, Q_N.z);
      this.U.push(u, v);
    }
  }
  build(tex, { doubleSide = true, opacity = 1, alphaTest = 0.02, cutout = false } = {}) {
    if (!this.P.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    geo.computeBoundingSphere();
    const opt = {
      map: tex,
      transparent: !cutout,
      opacity: cutout ? 1 : opacity,
      alphaTest: cutout ? Math.max(0.35, alphaTest) : alphaTest,
      depthWrite: cutout,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    };
    // Lambert 재질 + 프러스텀 컬링 활성화로 공포 모드 GPU 필레이트 부하 절감
    const mat = new THREE.MeshLambertMaterial(opt);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = cutout ? 0 : 1;
    mesh.frustumCulled = true;
    return mesh;
  }
}

/* ── 3. 층별 실사 3D 거미줄 + 벽 균열/곰팡이 + 바닥 오염/서류 자동 배치 ── */
export function buildFloorDecay(group, curFl, S) {
  if (!curFl || !S) return;
  const F = curFl.F, X = curFl.X, Z = curFl.Z;
  const cornerWebs = new QuadBatch();
  const drapeWebs = new QuadBatch();
  const wallDecay = new QuadBatch();
  const floorGrime = new QuadBatch();
  const papers = new QuadBatch();
  const seedBase = F.title ? F.title.charCodeAt(0) : 1;

  const skipHeavy = MODE.lite || isMobile;
  const webSkip = skipHeavy ? 0.56 : 0.34;
  // A) 모든 실내 방의 천장 구석에 실사 3D 거미줄 배치 (양쪽 벽면과 천장에 밀착)
  for (let ri = 0; ri < F.rooms.length; ri++) {
    const r = F.rooms[ri];
    if (r.open || r.stair) continue;
    const x0 = X(r.r[0]), z0 = Z(r.r[1]), x1 = X(r.r[2]), z1 = Z(r.r[3]);
    if (Math.abs(x1 - x0) < 2.2 || Math.abs(z1 - z0) < 2.2) continue;
    const corners = [
      [x0, z0, 1, 1, Math.PI * 0.25],
      [x1, z0, -1, 1, -Math.PI * 0.25],
      [x1, z1, -1, -1, -Math.PI * 0.75],
      [x0, z1, 1, -1, Math.PI * 0.75],
    ];
    for (let ci = 0; ci < corners.length; ci++) {
      if (hash2(ri * 7 + ci, seedBase) < webSkip) continue;
      const [bx, bz, sx, szDir, ry] = corners[ci];
      const sz = 1.08 + hash2(ci, ri + 11) * 0.56;
      const inset = 0.1 + sz * 0.355;
      const cx = bx + sx * inset, cz = bz + szDir * inset;
      const ceilH = Math.min(curFl.high(cx, cz), 3.6);
      cornerWebs.add(cx, ceilH - sz * 0.5, cz, sz, sz, 0, ry, 0);
    }
  }

  // B) 모든 문틀 상단 & 엘리베이터 입구 위 실사 거미줄 커튼 배치
  for (let di = 0; di < (curFl.doors || []).length; di++) {
    const d = curFl.doors[di];
    if (d.kind === 'stall' || d.kind === 'gate') continue;
    if (skipHeavy && (di & 1)) continue;
    const ry = d.ax === 'x' ? 0 : Math.PI / 2;
    const span = Math.max(0.98, Math.min(2.4, (d.w || 1.0) + 0.16));
    drapeWebs.add(d.x, 1.96, d.z, span, 0.64, 0, ry, 0);
  }
  for (const c of curFl.cabs || []) {
    drapeWebs.add(c.x, 2.1, c.front, 1.48, 0.62, 0, 0, 0);
  }

  // C) 실제 벽면을 따라 실사 균열·박리·곰팡이 패치 부착 (모바일/저사양은 이미 교체된 노후 벽 텍스처로 대체해 대형 투명 오버드로 제거)
  if (!F.roof && !skipHeavy) {
    for (let wi = 0; wi < F.walls.length; wi++) {
      const [x0, y0, x1, y1, o = {}] = F.walls[wi];
      if (o.hall) continue;
      const ax = y0 === y1 ? 'x' : 'z';
      const T = ax === 'x' ? X : Z;
      const c = ax === 'x' ? Z(y0) : X(x0);
      const t = o.ext ? 0.3 : 0.16;
      const A = T(ax === 'x' ? x0 : y0), E = T(ax === 'x' ? x1 : y1);
      const ops = (o.ops || []).map((q) => [T(q[1]), T(q[2])]).sort((p, q) => p[0] - q[0]);
      let cur = A;
      const spans = [];
      for (const [oa, oe] of ops) { if (oa - cur > 2.2) spans.push([cur, oa]); cur = Math.max(cur, oe); }
      if (E - cur > 2.2) spans.push([cur, E]);

      for (let si = 0; si < spans.length; si++) {
        const [sa, se] = spans[si];
        const segLen = se - sa;
        const n = Math.min(2, Math.floor(segLen / 4.6) + (hash2(wi, si) > 0.58 ? 1 : 0));
        for (let k = 0; k < n; k++) {
          const u = sa + ((k + 0.5) / n) * segLen + (hash2(wi + k, si + 3) - 0.5) * 0.4;
          const pw = Math.min(segLen - 0.35, 1.5 + hash2(k, wi) * 0.8);
          if (pw < 1.1) continue;
          const sd = hash2(k, wi + 2) > 0.5 ? 1 : -1;
          const wx = ax === 'x' ? u : c + sd * (t * 0.5 + 0.014);
          const wz = ax === 'x' ? c + sd * (t * 0.5 + 0.014) : u;
          const probeX = ax === 'x' ? u : c + sd * (t * 0.5 + 0.35);
          const probeZ = ax === 'x' ? c + sd * (t * 0.5 + 0.35) : u;
          const rm = curFl.roomAt(probeX, probeZ);
          if (!rm || rm.open || rm.stair) continue;
          const wallH = Math.min(curFl.high(probeX, probeZ), 3.25);
          const ry = ax === 'x' ? (sd > 0 ? 0 : Math.PI) : (sd > 0 ? Math.PI / 2 : -Math.PI / 2);
          const flipU = hash2(wi + sd, k) > 0.5;
          wallDecay.add(wx, wallH * 0.48, wz, pw, wallH - 0.14, 0, ry, 0, flipU ? 1 : 0, 0, flipU ? 0 : 1, 1);
        }
      }
    }
  }

  // D) 실사 바닥 오염/균열 패치 + 흩어진 낡은 사내 서류 (서류는 불투명 컷아웃으로 Early-Z 활용)
  const [bx0, by0, bx1, by1] = F.b;
  const maxY = F.hall ? F.hall.south - 40 : by1 - 20;
  if (!skipHeavy) {
    for (let i = 0; i < 16; i++) {
      const px = bx0 + 30 + hash2(i, seedBase + 21) * (bx1 - bx0 - 60);
      const py = by0 + 30 + hash2(seedBase + 31, i) * (maxY - by0 - 60);
      const [sx, sz] = S.snap(X(px), Z(py));
      const rm = curFl.roomAt(sx, sz);
      if (!rm || rm.stair) continue;
      const baseY = Math.max(0, S.base(sx, sz));
      const szm = 1.2 + hash2(i, 41) * 1.2;
      floorGrime.add(sx, baseY + 0.013, sz, szm, szm, -Math.PI / 2, 0, hash2(i, 43) * Math.PI * 2);
    }
  }

  const paperCount = F.roof ? 12 : skipHeavy ? 24 : 44;
  for (let i = 0; i < paperCount; i++) {
    const px = bx0 + 25 + hash2(i * 3, seedBase + 53) * (bx1 - bx0 - 50);
    const py = by0 + 25 + hash2(seedBase + 67, i * 3) * (maxY - by0 - 50);
    const [sx, sz] = S.snap(X(px), Z(py));
    const rm = curFl.roomAt(sx, sz);
    if (!rm || rm.stair) continue;
    const baseY = Math.max(0, S.base(sx, sz));
    const q = i & 3, u0 = (q & 1) * 0.5, v0 = (q >> 1) * 0.5;
    const pw = 0.24 + hash2(i, 71) * 0.08;
    const ph = pw * 1.32;
    papers.add(sx, baseY + 0.016, sz, pw, ph, -Math.PI / 2, 0, hash2(i, 79) * Math.PI * 2, u0, v0, u0 + 0.5, v0 + 0.5);
  }

  for (const m of [
    cornerWebs.build(getDecalTex('cornerWeb'), { opacity: 0.94 }),
    drapeWebs.build(getDecalTex('drapeWeb'), { opacity: 0.92 }),
    !skipHeavy ? wallDecay.build(getDecalTex('wallDecay'), { doubleSide: false, opacity: 0.92 }) : null,
    !skipHeavy ? floorGrime.build(getDecalTex('floorGrime'), { doubleSide: false, opacity: 0.86 }) : null,
    papers.build(getDecalTex('papers'), { doubleSide: false, cutout: true, alphaTest: 0.36 }),
  ]) {
    if (m) group.add(m);
  }

  // E) 층 내 모든 화이트보드를 낡고 섬뜩한 공포 낙서/봉쇄 기록 보드로 교체
  for (let bi = 0; bi < (curFl.boards || []).length; bi++) {
    const bd = curFl.boards[bi];
    const [bw, bh] = boardFace(bd.w || 1.6);
    const tex = getHorrorBoardTex((bi + seedBase) % 3);
    const geo = new THREE.PlaneGeometry(bw, bh);
    const opt = { map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };
    const mat = new THREE.MeshLambertMaterial(opt);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.applyMatrix4(bd.m);
    mesh.translateZ(0.006);
    group.add(mesh);
  }
}

/* ── 3-B. 공포 모드 화이트보드 3종 (얼룩·지워진 마커 자국·기괴한 기록/낙서) ── */
const horrorBoardCache = new Map();
function getHorrorBoardTex(variant) {
  if (horrorBoardCache.has(variant)) return horrorBoardCache.get(variant);
  const W = 768, H = 480, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  // 1) 누렇게 변색되고 지우개 때가 얼룩진 오래된 화이트보드 바탕
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#c8c4b8'); bg.addColorStop(0.5, '#b6b1a4'); bg.addColorStop(1, '#9d988c');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);

  // 지우개로 문질러 남은 어두운 얼룩 & 세로 물때
  for (let i = 0; i < 48; i++) {
    const x = hash2(i, variant + 1) * W, y = hash2(variant + 2, i) * H;
    const rx = 38 + hash2(i, 9) * 110, ry = 18 + hash2(i, 13) * 55;
    const rg = g.createRadialGradient(x, y, 2, x, y, rx);
    rg.addColorStop(0, `rgba(34,32,28,${0.06 + hash2(i, 17) * 0.12})`);
    rg.addColorStop(1, 'rgba(34,32,28,0)');
    g.fillStyle = rg;
    g.save(); g.translate(x, y); g.scale(1, ry / rx); g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill(); g.restore();
  }
  // 가장자리 곰팡이/그을음 비네트
  const eg = g.createRadialGradient(W * 0.5, H * 0.5, H * 0.25, W * 0.5, H * 0.5, W * 0.62);
  eg.addColorStop(0, 'rgba(0,0,0,0)'); eg.addColorStop(1, 'rgba(28,24,20,0.48)');
  g.fillStyle = eg; g.fillRect(0, 0, W, H);

  const scribble = (txt, x, y, size, col, rot = 0, bold = 700) => {
    g.save(); g.translate(x, y); g.rotate(rot);
    const scary = size >= 28 || /rgba\((128|132|134|136|138|142|148)/.test(col);
    g.font = scary ? `400 ${Math.round(size * 1.45)}px "East Sea Dokdo", "Noto Serif KR", serif` : `${bold} ${size}px "Gowun Batang", "Noto Serif KR", serif`;
    g.fillStyle = col; g.fillText(txt, 0, 0);
    g.restore();
  };
  const crossOut = (x0, y0, x1, y1, col = 'rgba(128,18,22,0.82)', lw = 3.5) => {
    g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.beginPath(); g.moveTo(x0 + 4, y0 + 7); g.lineTo(x1 - 3, y1 - 5); g.stroke();
  };
  const drip = (x, y, len, col = 'rgba(110,14,18,0.68)') => {
    g.fillStyle = col; g.fillRect(x, y, 2.2, len);
    g.beginPath(); g.arc(x + 1.1, y + len, 2.3, 0, Math.PI * 2); g.fill();
  };

  if (variant === 0) {
    // 변형 0: 04:04 야근 잔류자 명단 (전원 빨간 줄로 지워짐) + 붉은 경고
    scribble('04:04 야근 잔류 현황', 44, 68, 34, 'rgba(26,24,22,0.82)', -0.015, 900);
    g.strokeStyle = 'rgba(30,28,26,0.55)'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(38, 84); g.lineTo(430, 80); g.stroke();
    const names = ['사장 — 부재', '해태 — 연락 두절', '사냥꾼 — 응답 없음', '이무기 — 기록 말소', '나무꾼 — 사라짐', 'ERR-0404 — 아직 여기'];
    names.forEach((nm, i) => {
      const y = 132 + i * 44;
      const last = i === names.length - 1;
      scribble(nm, 52, y, 23, last ? 'rgba(138,16,20,0.92)' : 'rgba(32,30,28,0.74)', (i % 2 ? 0.01 : -0.01));
      if (!last) crossOut(46, y - 8, 330, y - 4);
    });
    // 오른쪽 거대한 붉은 낙서 + 원
    g.strokeStyle = 'rgba(132,16,20,0.82)'; g.lineWidth = 5;
    g.beginPath(); g.ellipse(575, 165, 118, 62, -0.08, 0, Math.PI * 2); g.stroke();
    scribble('04:04', 492, 184, 62, 'rgba(136,14,18,0.92)', -0.06, 900);
    drip(530, 192, 64); drip(618, 188, 92); drip(662, 190, 48);
    scribble('엘리베이터 타지 마', 435, 305, 30, 'rgba(128,16,20,0.88)', 0.04, 900);
    scribble('거울 뒤를 보지 마', 448, 360, 26, 'rgba(28,26,24,0.78)', -0.03, 700);
    scribble('퇴근 불가', 495, 428, 38, 'rgba(142,14,18,0.9)', -0.04, 900);
    drip(564, 432, 36);
  } else if (variant === 1) {
    // 변형 1: 공포 탈출 메모 + 날짜 빗금 + 반복된 "뒤돌아보지 마"
    for (let i = 0; i < 6; i++) {
      scribble('뒤돌아보지 마', 36 + (i % 2) * 24, 72 + i * 56, 26 + (i === 3 ? 14 : 0),
        i === 3 ? 'rgba(142,14,18,0.94)' : `rgba(34,28,26,${0.42 + i * 0.09})`, (i - 2.5) * 0.025, 900);
    }
    drip(120, 246, 86); drip(258, 244, 58);
    // 오른쪽: 갇힌 일수 빗금 (||||) + 경고 도식
    g.strokeStyle = 'rgba(28,26,24,0.72)'; g.lineWidth = 3.2;
    for (let g0 = 0; g0 < 6; g0++) {
      const bx = 435 + (g0 % 3) * 96, by = 78 + Math.floor(g0 / 3) * 76;
      for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(bx + k * 14, by); g.lineTo(bx + k * 14 - 3, by + 44); g.stroke(); }
      g.strokeStyle = 'rgba(132,16,20,0.82)';
      g.beginPath(); g.moveTo(bx - 8, by + 36); g.lineTo(bx + 54, by + 6); g.stroke();
      g.strokeStyle = 'rgba(28,26,24,0.72)';
    }
    scribble('1F → 2F → 3F → RF', 432, 274, 24, 'rgba(30,28,26,0.82)', -0.02, 700);
    scribble('4F 절대 금지', 446, 332, 34, 'rgba(138,14,18,0.92)', 0.03, 900);
    scribble('손전등 꺼지면 끝', 426, 404, 28, 'rgba(28,26,24,0.82)', -0.02, 900);
    drip(584, 338, 72);
  } else {
    // 변형 2: 긴급 봉쇄 지침 (붉게 찢어 그음) + 응시하는 눈 스케치
    scribble('[사옥 비상 봉쇄 지침]', 42, 64, 30, 'rgba(30,28,26,0.8)', 0, 900);
    crossOut(36, 54, 368, 56, 'rgba(138,16,20,0.86)', 4.5);
    scribble('전원 복구 불가', 52, 126, 26, 'rgba(32,30,28,0.78)', -0.01);
    scribble('모든 부서장 행방불명', 52, 174, 25, 'rgba(134,16,20,0.88)', 0.015, 900);
    scribble('이름을 불러도 대답하지 마', 48, 232, 24, 'rgba(30,28,26,0.8)', -0.02);
    scribble('누군가 등 뒤에 서 있다', 48, 308, 32, 'rgba(142,14,18,0.94)', 0.025, 900);
    drip(142, 316, 94); drip(308, 314, 62);
    scribble('나를 두고 가지 마', 74, 412, 30, 'rgba(26,24,22,0.76)', -0.03, 700);
    // 오른쪽 거친 목탄/마커로 그린 응시하는 눈
    g.save(); g.translate(585, 228);
    g.strokeStyle = 'rgba(24,22,20,0.86)'; g.lineWidth = 4;
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      g.moveTo(-115 + k * 2, 0);
      g.quadraticCurveTo(0, -78 + k * 5, 115 - k * 2, 0);
      g.quadraticCurveTo(0, 78 - k * 5, -115 + k * 2, 0);
      g.stroke();
    }
    g.fillStyle = 'rgba(22,20,18,0.88)';
    g.beginPath(); g.arc(0, 0, 34, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(148,16,20,0.85)';
    g.beginPath(); g.arc(0, 0, 14, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(225,220,210,0.75)';
    g.beginPath(); g.arc(-10, -10, 5, 0, Math.PI * 2); g.fill();
    g.restore();
    drip(584, 266, 112);
    scribble('보고 있다', 515, 372, 32, 'rgba(138,14,18,0.9)', -0.05, 900);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = MODE.lite || isMobile ? 1 : 2;
  horrorBoardCache.set(variant, tex);
  return tex;
}

/* ── 4. 기존 건물 표면 재질 → 실사 노후 텍스처 스왑 + 조명/데칼 정전 감쇠 및 원상복구 ── */
const SKIP_MAT = /^(glass|leaf|stem)/;
const GLOW_MAT = /^(glow|bulb)/;
const savedMats = new Map(); // Material -> { color, roughness, env, map, kind }
let lampMats = []; // glow/decalBasic 전용 캐시 (매 프레임 120+ 재질 순회 제거)
let lastDimFlk = -1, lastDimRed = -1;

function surfaceKeyFor(name = '') {
  if (/^(plaster|tileWall|tileGreen)$/.test(name)) return 'wall';
  if (/^(marble|marbleDark|marbleGreen|terrazzo|tileWhite|tileGrey|tileBlack|tileCheck|raised)$/.test(name)) return 'floor';
  if (name === 'ceil') return 'ceil';
  if (name.startsWith('carpet')) return 'carpet';
  if (/^(wood|woodDark|deck|timber)$/.test(name)) return 'wood';
  if (/^(concrete|concreteFloor|epoxy|asphalt|pavement|brick)$/.test(name)) return 'concrete';
  return null;
}

function tintFor(name = '') {
  if (/^(marbleDark|marbleGreen|tileBlack)$/.test(name)) return '#525254';
  if (name === 'woodDark') return '#766b60';
  if (name.startsWith('carpet')) return '#8f8b84';
  if (/^(plaster|marble|tileWhite|tileWall|ceil|paint|gloss)$/.test(name)) return '#c4beb2';
  return '#bab4a8';
}

function collectMats(curFl) {
  const out = new Map(); // Material -> tag ('std' | 'glow' | 'decalBasic' | 'decalStd')
  for (const m of allMaterials()) {
    if (!m || !m.color || SKIP_MAT.test(m.name || '')) continue;
    out.set(m, GLOW_MAT.test(m.name || '') ? 'glow' : 'std');
  }
  curFl?.group?.traverse?.((o) => {
    if (!o.isMesh || !o.material) return;
    const isFloor = o.name?.startsWith('floor-');
    const isDecal = o.name === 'decal';
    for (const m of [].concat(o.material)) {
      if (!m || !m.color || out.has(m) || SKIP_MAT.test(m.name || '')) continue;
      if (isFloor) out.set(m, 'std');
      else if (isDecal) out.set(m, m.isMeshBasicMaterial ? 'decalBasic' : 'decalStd');
      else if (m.isMeshBasicMaterial && !m.userData?.keepBright) out.set(m, 'decalBasic');
    }
  });
  return out;
}

const LAMP_COL = new THREE.Color();
export function setLampDim(flk = 1, redPulse = 0) {
  if (!lampMats.length) return;
  if (Math.abs(flk - lastDimFlk) < 0.015 && Math.abs(redPulse - lastDimRed) < 0.015) return;
  lastDimFlk = flk; lastDimRed = redPulse;
  // 공포 모드 정전/깜빡임에 맞춰 천장 조명바(glow/bulb)와 발광 데칼 밝기만 빠르게 동기화
  const base = 0.08 + flk * 0.09;
  const k = 0.09 + flk * 0.07;
  for (let i = 0; i < lampMats.length; i++) {
    const [m, orig] = lampMats[i];
    LAMP_COL.setHex(orig.color);
    if (orig.kind === 'glow') {
      m.color.setRGB(
        LAMP_COL.r * (base + redPulse * 0.22),
        LAMP_COL.g * (base * 0.92),
        LAMP_COL.b * (base * 0.98),
      );
    } else {
      m.color.setRGB(LAMP_COL.r * k, LAMP_COL.g * k, LAMP_COL.b * k);
    }
  }
}

export function applyBuildingAge(active, curFl) {
  lastDimFlk = -1; lastDimRed = -1;
  if (!active) {
    for (const [m, orig] of savedMats) {
      if (m.color && orig.color !== null) m.color.setHex(orig.color);
      if ('roughness' in m && orig.roughness !== null) m.roughness = orig.roughness;
      if ('envMapIntensity' in m && orig.env !== null) m.envMapIntensity = orig.env;
      if (orig.map !== undefined && m.map !== orig.map) m.map = orig.map;
    }
    savedMats.clear();
    lampMats = [];
    return;
  }

  for (const [m, kind] of collectMats(curFl)) {
    if (!savedMats.has(m)) {
      const entry = {
        color: m.color.getHex(),
        roughness: 'roughness' in m ? m.roughness : null,
        env: 'envMapIntensity' in m ? m.envMapIntensity : null,
        map: m.map,
        kind,
      };
      savedMats.set(m, entry);
      if (kind === 'glow' || kind === 'decalBasic') lampMats.push([m, entry]);
    }
    const orig = savedMats.get(m);
    if (kind === 'glow') {
      m.color.setHex(orig.color).multiplyScalar(0.14);
    } else if (kind === 'decalBasic') {
      // 자판기/미니어처 창/발광 표지판: 정전 시 희미한 대기등 수준으로 감쇠
      m.color.setHex(orig.color).multiplyScalar(0.14);
    } else if (kind === 'decalStd') {
      // 벽 액자/포스터 등 일반 데칼: 먼지 낀 어두운 톤으로 감쇠 (손전등 빛에는 반응)
      m.color.setHex(orig.color).multiply(new THREE.Color('#8e897f'));
      if (orig.roughness !== null) m.roughness = Math.min(0.96, orig.roughness + 0.3);
      if (orig.env !== null) m.envMapIntensity = orig.env * 0.25;
    } else {
      // 이미 map을 가진 표면 재질만 실사 노후 텍스처로 즉시 교체 (셰이더 재컴파일 0ms)
      const sk = orig.map ? surfaceKeyFor(m.name || '') : null;
      if (sk) m.map = getSurfaceTex(sk);
      m.color.setHex(orig.color).multiply(new THREE.Color(tintFor(m.name || '')));
      if (orig.roughness !== null) m.roughness = Math.min(0.97, orig.roughness + 0.24);
      if (orig.env !== null) m.envMapIntensity = orig.env * 0.34;
    }
  }
}
