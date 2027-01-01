// 공포 모드 전용 3D 사옥 노후화/폐허화 빌더:
// 1) 천장 모서리 & 문틀/엘리베이터 3D 거미줄 (배치 병합)
// 2) 벽면 균열·곰팡이·천장 누수 물때·페인트 벗겨짐 (실제 벽면 자동 부착)
// 3) 바닥 먼지 오염·금 간 타일·흩어진 낡은 사내 서류
// 4) 기존 사옥 재질(대리석·벽·바닥·천장·가구)의 먼지/변색/거칠기 노후화 및 원상복구
import * as THREE from 'three';
import { MODE, allMaterials } from './world/materials.js';

const hash2 = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
const fbm = (x, y) => vnoise(x, y) * 0.56 + vnoise(x * 2.1 + 5.2, y * 2.1 + 3.7) * 0.28 + vnoise(x * 4.3 + 1.4, y * 4.3 + 8.9) * 0.16;

/* ── 1. 실사 텍스처 생성 (최초 1회 캐시) ── */
let texCornerWeb = null, texDrapeWeb = null, texWallDecay = null, texFloorGrime = null, texPapers = null;

function getCobwebCornerTex() {
  if (texCornerWeb) return texCornerWeb;
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  // 양쪽 벽면(좌/우 상단)과 천장(상단)에 팽팽하게 걸려 중앙 아래로 처지는 먼지 낀 3D 모서리 거미줄
  const ox = N * 0.5, oy = 12;
  const cg = g.createRadialGradient(ox, 28, 10, ox, 64, 240);
  cg.addColorStop(0, 'rgba(218,215,206,0.48)'); cg.addColorStop(0.42, 'rgba(186,182,174,0.18)'); cg.addColorStop(1, 'rgba(160,160,155,0)');
  g.fillStyle = cg; g.fillRect(0, 0, N, N);

  const spokes = [];
  const count = 13;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1); // 0(오른쪽 벽) ~ 1(왼쪽 벽)
    const a = 0.08 + t * (Math.PI - 0.16) + (hash2(i, 3) - 0.5) * 0.05;
    // 중앙은 길게 처지고 양쪽 벽 방향은 벽에 단단히 고정
    const len = 235 + Math.sin(t * Math.PI) * 185 + hash2(i, 7) * 55;
    spokes.push([a, len]);
    g.strokeStyle = `rgba(224,220,212,${0.34 + hash2(i, 1) * 0.28})`;
    g.lineWidth = 1.15 + hash2(i, 2) * 0.9;
    g.beginPath(); g.moveTo(ox, oy);
    const mx = ox + Math.cos(a) * len * 0.52 + (hash2(i, 9) - 0.5) * 12;
    const my = oy + Math.sin(a) * len * 0.52 + 10;
    g.quadraticCurveTo(mx, my, ox + Math.cos(a) * len, oy + Math.sin(a) * len);
    g.stroke();
  }
  // 처지는 동심원 거미줄 가닥 (군데군데 낡아서 찢어진 표현)
  for (let r = 30; r < 415; r += 20 + (r * 0.045)) {
    for (let i = 0; i < spokes.length - 1; i++) {
      if (hash2(r, i) < 0.15) continue;
      const [a1, l1] = spokes[i], [a2, l2] = spokes[i + 1];
      if (r > l1 * 0.96 || r > l2 * 0.96) continue;
      const x1 = ox + Math.cos(a1) * r, y1 = oy + Math.sin(a1) * r;
      const x2 = ox + Math.cos(a2) * r, y2 = oy + Math.sin(a2) * r;
      const sag = 8 + r * 0.068;
      const mx = (x1 + x2) * 0.5 + (hash2(i, r) - 0.5) * 5;
      const my = (y1 + y2) * 0.5 + sag;
      g.strokeStyle = `rgba(220,216,208,${Math.max(0.15, 0.48 - r / 920)})`;
      g.lineWidth = 0.85 + hash2(r, i + 4) * 0.85;
      g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(mx, my, x2, y2); g.stroke();
    }
  }
  // 양쪽 상단 벽 접합부 먼지 뭉침 & 아래로 늘어진 가닥
  for (let i = 0; i < 48; i++) {
    const a = 0.1 + hash2(i, 12) * (Math.PI - 0.2), r = 28 + hash2(i, 19) * 310;
    const px = ox + Math.cos(a) * r, py = oy + Math.sin(a) * r;
    g.fillStyle = `rgba(198,194,186,${0.18 + hash2(i, 21) * 0.28})`;
    g.beginPath(); g.arc(px, py, 1.4 + hash2(i, 23) * 3.5, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 14; i++) {
    const x = 44 + hash2(i, 31) * (N - 88), y0 = 18 + hash2(i, 33) * 160, len = 55 + hash2(i, 37) * 135;
    g.strokeStyle = 'rgba(212,208,200,0.24)'; g.lineWidth = 0.85;
    g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + (hash2(i, 41) - 0.5) * 26, y0 + len * 0.5, x + (hash2(i, 43) - 0.5) * 16, y0 + len); g.stroke();
  }
  texCornerWeb = new THREE.CanvasTexture(c);
  texCornerWeb.colorSpace = THREE.SRGBColorSpace;
  return texCornerWeb;
}

function getCobwebDrapeTex() {
  if (texDrapeWeb) return texDrapeWeb;
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  // 문틀 위 양쪽 구석에서 처져 내려오는 찢긴 거미줄 커튼
  for (const side of [0, 1]) {
    const ox = side ? W - 12 : 12, dir = side ? -1 : 1;
    const cg = g.createRadialGradient(ox, 10, 4, ox + dir * 70, 38, 195);
    cg.addColorStop(0, 'rgba(215,212,204,0.44)'); cg.addColorStop(0.5, 'rgba(182,178,170,0.14)'); cg.addColorStop(1, 'rgba(160,160,155,0)');
    g.fillStyle = cg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 8; i++) {
      const a = 0.08 + (i / 7) * 1.15, len = 140 + hash2(i + side * 9, 5) * 140;
      const ex = ox + dir * Math.cos(a) * len, ey = Math.sin(a) * len;
      g.strokeStyle = `rgba(222,218,210,${0.28 + hash2(i, side) * 0.25})`;
      g.lineWidth = 1.0 + hash2(i, 8) * 0.8;
      g.beginPath(); g.moveTo(ox, 6); g.quadraticCurveTo((ox + ex) * 0.5, ey * 0.65 + 16, ex, ey); g.stroke();
    }
    for (let r = 28; r < 220; r += 22) {
      g.strokeStyle = `rgba(215,212,204,${Math.max(0.12, 0.42 - r / 520)})`;
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(ox + dir * r, 4);
      g.quadraticCurveTo(ox + dir * r * 0.62, r * 0.58 + 18, ox, Math.min(H - 12, r * 0.86));
      g.stroke();
    }
  }
  // 중앙 상단을 가로질러 길게 늘어진 먼지 실 가닥
  for (let i = 0; i < 7; i++) {
    const y1 = 4 + i * 7, sag = 24 + i * 16 + hash2(i, 14) * 24;
    g.strokeStyle = `rgba(214,210,202,${0.26 - i * 0.025})`; g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(20, y1); g.quadraticCurveTo(W * 0.5 + (hash2(i, 17) - 0.5) * 80, sag, W - 20, y1 + 4); g.stroke();
  }
  texDrapeWeb = new THREE.CanvasTexture(c);
  texDrapeWeb.colorSpace = THREE.SRGBColorSpace;
  return texDrapeWeb;
}

function getWallDecayTex() {
  if (texWallDecay) return texWallDecay;
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), id = g.createImageData(N, N), d = id.data;
  // 1) 상단 천장 누수 물때 + 하단 습기 곰팡이 + 페인트 벗겨진 얼룩
  for (let y = 0; y < N; y++) {
    const ny = y / N;
    for (let x = 0; x < N; x++) {
      const nx = x / N;
      const edgeFade = Math.sin(nx * Math.PI);
      const n1 = fbm(nx * 6.5, ny * 6.5);
      const streak = fbm(nx * 24, ny * 3.2);
      // 위에서 흘러내리는 누수 얼룩
      const topDrip = Math.max(0, 1 - ny / (0.28 + streak * 0.44)) * Math.max(0, n1 - 0.32) * 1.45;
      // 바닥 걸레받이에서 피어오르는 검은/녹회색 곰팡이
      const botMold = Math.max(0, 1 - (1 - ny) / (0.22 + n1 * 0.36)) * Math.max(0, fbm(nx * 11 + 4, ny * 11) - 0.36) * 1.65;
      // 벽 중앙 벗겨진 페인트 / 습기 얼룩
      const patch = Math.max(0, fbm(nx * 5.2 + 9, ny * 5.2 + 2) - 0.56) * 1.35 * Math.sin(ny * Math.PI);
      const a = Math.min(0.82, (topDrip + botMold + patch) * edgeFade);
      if (a <= 0.01) continue;
      const i = (y * N + x) * 4;
      const isMold = botMold > topDrip;
      const br = 0.12 + n1 * 0.14;
      d[i] = Math.round((isMold ? br * 0.72 : br * 1.18) * 255);
      d[i + 1] = Math.round((isMold ? br * 0.85 : br * 0.96) * 255);
      d[i + 2] = Math.round((isMold ? br * 0.68 : br * 0.72) * 255);
      d[i + 3] = Math.round(a * 215);
    }
  }
  g.putImageData(id, 0, 0);

  // 2) 날카롭게 갈라진 석고/콘크리트 벽면 균열 (어두운 틈 + 밝은 박리 테두리)
  const crack = (x0, y0, ang, steps, width) => {
    let x = x0, y = y0, a = ang;
    for (let s = 0; s < steps; s++) {
      const len = 14 + hash2(x0 + s, y0) * 24;
      a += (hash2(s, x0 * 0.1) - 0.5) * 0.62;
      const nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len;
      g.strokeStyle = 'rgba(210,204,192,0.22)'; g.lineWidth = width + 1.2;
      g.beginPath(); g.moveTo(x + 1, y + 1); g.lineTo(nx + 1, ny + 1); g.stroke();
      g.strokeStyle = 'rgba(14,13,12,0.84)'; g.lineWidth = width;
      g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      if (s > 1 && width > 1.2 && hash2(s * 7, y0) > 0.55) {
        crack(nx, ny, a + (hash2(s, 9) > 0.5 ? 0.58 : -0.58), Math.max(2, steps - s - 2), width * 0.6);
      }
      x = nx; y = ny;
    }
  };
  crack(145, 36, 1.35, 11, 2.5);
  crack(370, 95, 1.85, 9, 2.1);
  crack(235, 480, -1.45, 8, 1.9);

  texWallDecay = new THREE.CanvasTexture(c);
  texWallDecay.colorSpace = THREE.SRGBColorSpace;
  return texWallDecay;
}

function getFloorGrimeTex() {
  if (texFloorGrime) return texFloorGrime;
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), id = g.createImageData(N, N), d = id.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (x / N) * 2 - 1, dy = (y / N) * 2 - 1, r = Math.hypot(dx, dy);
    if (r >= 1) continue;
    const n = fbm(x * 0.04, y * 0.04);
    const a = Math.max(0, (1 - r * r) * (n - 0.28) * 1.15);
    const i = (y * N + x) * 4;
    const v = 22 + n * 38;
    d[i] = Math.round(v * 1.05); d[i + 1] = Math.round(v * 0.98); d[i + 2] = Math.round(v * 0.88);
    d[i + 3] = Math.round(Math.min(0.68, a) * 255);
  }
  g.putImageData(id, 0, 0);
  // 금 간 바닥 타일 선
  let x = 44, y = 76;
  g.strokeStyle = 'rgba(10,10,12,0.72)'; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(x, y);
  for (let i = 0; i < 8; i++) { x += 18 + hash2(i, 3) * 14; y += (hash2(i, 5) - 0.35) * 28; g.lineTo(x, y); }
  g.stroke();
  texFloorGrime = new THREE.CanvasTexture(c);
  texFloorGrime.colorSpace = THREE.SRGBColorSpace;
  return texFloorGrime;
}

function getPapersTex() {
  if (texPapers) return texPapers;
  // 2x2 흩어진 낡은 사내 서류 아틀라스 (4종)
  const W = 512, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const sheets = [
    [16, 16, '#cec2aa', true, false],
    [272, 16, '#c4b89f', false, true],
    [16, 272, '#d4c9b2', false, false],
    [272, 272, '#bdb198', true, true],
  ];
  for (const [ox, oy, base, stamp, stain] of sheets) {
    g.save(); g.translate(ox + 112, oy + 112); g.rotate((hash2(ox, oy) - 0.5) * 0.14);
    g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
    const gr = g.createLinearGradient(-74, -98, 74, 98);
    gr.addColorStop(0, base); gr.addColorStop(1, '#988c75');
    g.fillStyle = gr; g.fillRect(-74, -98, 148, 196);
    g.shadowBlur = 0; g.shadowOffsetY = 0;
    // 접힌 구김 음영
    g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(-74, 0, 148, 98);
    // 인쇄된 글줄
    g.fillStyle = 'rgba(42,38,34,0.62)';
    g.fillRect(-54, -76, 72, 7);
    for (let y = -54; y <= 66; y += 13) g.fillRect(-54, y, 82 + ((y * 13) & 27), 3.2);
    if (stamp) {
      g.strokeStyle = 'rgba(138,24,28,0.68)'; g.lineWidth = 2.5; g.strokeRect(12, -80, 44, 22);
      g.fillStyle = 'rgba(138,24,28,0.72)'; g.font = '800 11px sans-serif'; g.fillText('기밀', 22, -65);
    }
    if (stain) {
      g.strokeStyle = 'rgba(84,52,26,0.42)'; g.lineWidth = 4;
      g.beginPath(); g.arc(24, 34, 24, 0, Math.PI * 2); g.stroke();
    }
    g.restore();
  }
  texPapers = new THREE.CanvasTexture(c);
  texPapers.colorSpace = THREE.SRGBColorSpace;
  return texPapers;
}

/* ── 2. 사각형 배치 병합기 (수십 개 거미줄/균열/서류를 1번의 draw call로!) ── */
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
  build(tex, { doubleSide = true, opacity = 1, roughness = 0.94, alphaTest = 0.03 } = {}) {
    if (!this.P.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    const opt = {
      map: tex, transparent: true, opacity, alphaTest, depthWrite: false,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    };
    const mat = MODE.lite ? new THREE.MeshLambertMaterial(opt) : new THREE.MeshStandardMaterial({ ...opt, roughness, metalness: 0 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 1;
    mesh.frustumCulled = false;
    return mesh;
  }
}

/* ── 3. 층별 3D 거미줄 + 벽 균열/곰팡이 + 바닥 오염/서류 자동 배치 ── */
export function buildFloorDecay(group, curFl, S) {
  if (!curFl || !S) return;
  const F = curFl.F, X = curFl.X, Z = curFl.Z;
  const cornerWebs = new QuadBatch();
  const drapeWebs = new QuadBatch();
  const wallDecay = new QuadBatch();
  const floorGrime = new QuadBatch();
  const papers = new QuadBatch();
  const seedBase = F.title ? F.title.charCodeAt(0) : 1;

  // A) 모든 실내 방의 천장 구석에 3D 거미줄 배치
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
      if (hash2(ri * 7 + ci, seedBase) < 0.22) continue;
      const [bx, bz, sx, szDir, ry] = corners[ci];
      const sz = 1.05 + hash2(ci, ri + 11) * 0.55;
      const inset = 0.1 + sz * 0.355;
      const cx = bx + sx * inset, cz = bz + szDir * inset;
      const ceilH = Math.min(curFl.high(cx, cz), 3.6);
      cornerWebs.add(cx, ceilH - sz * 0.5, cz, sz, sz, 0, ry, 0);
    }
  }

  // B) 모든 문틀 상단 & 엘리베이터 입구 위 찢긴 거미줄 커튼 배치
  for (const d of curFl.doors || []) {
    if (d.kind === 'stall' || d.kind === 'gate') continue;
    const ry = d.ax === 'x' ? 0 : Math.PI / 2;
    const span = Math.max(0.95, Math.min(2.4, (d.w || 1.0) + 0.14));
    drapeWebs.add(d.x, 1.98, d.z, span, 0.58, 0, ry, 0);
  }
  for (const c of curFl.cabs || []) {
    drapeWebs.add(c.x, 2.12, c.front, 1.45, 0.56, 0, 0, 0);
  }

  // C) 실제 벽면을 따라 균열·누수 물때·곰팡이 패치 부착
  if (!F.roof) {
    for (let wi = 0; wi < F.walls.length; wi++) {
      const [x0, y0, x1, y1, o = {}] = F.walls[wi];
      if (o.hall) continue;
      const ax = y0 === y1 ? 'x' : 'z';
      const T = ax === 'x' ? X : Z;
      const c = ax === 'x' ? Z(y0) : X(x0);
      const t = o.ext ? 0.3 : 0.16;
      const A = T(ax === 'x' ? x0 : y0), E = T(ax === 'x' ? x1 : y1);
      const ops = (o.ops || []).map((q) => [T(q[1]), T(q[2])]).sort((p, q) => p[0] - q[0]);
      // 문·창문 사이 빈 벽 구간 추출
      let cur = A;
      const spans = [];
      for (const [oa, oe] of ops) { if (oa - cur > 1.7) spans.push([cur, oa]); cur = Math.max(cur, oe); }
      if (E - cur > 1.7) spans.push([cur, E]);

      for (let si = 0; si < spans.length; si++) {
        const [sa, se] = spans[si];
        const segLen = se - sa;
        const n = Math.min(3, Math.floor(segLen / 2.8) + (hash2(wi, si) > 0.35 ? 1 : 0));
        for (let k = 0; k < n; k++) {
          const u = sa + ((k + 0.5) / n) * segLen + (hash2(wi + k, si + 3) - 0.5) * 0.4;
          const pw = Math.min(segLen - 0.35, 1.55 + hash2(k, wi) * 0.95);
          if (pw < 1.1) continue;
          const sides = o.ext ? [-1, 1] : (hash2(wi, k + 9) > 0.45 ? [-1, 1] : [hash2(k, wi + 2) > 0.5 ? 1 : -1]);
          for (const sd of sides) {
            const wx = ax === 'x' ? u : c + sd * (t * 0.5 + 0.014);
            const wz = ax === 'x' ? c + sd * (t * 0.5 + 0.014) : u;
            const probeX = ax === 'x' ? u : c + sd * (t * 0.5 + 0.35);
            const probeZ = ax === 'x' ? c + sd * (t * 0.5 + 0.35) : u;
            const rm = curFl.roomAt(probeX, probeZ);
            if (!rm || rm.open || rm.stair) continue;
            const wallH = Math.min(curFl.high(probeX, probeZ), 3.25);
            const ry = ax === 'x' ? (sd > 0 ? 0 : Math.PI) : (sd > 0 ? Math.PI / 2 : -Math.PI / 2);
            const flipU = hash2(wi + sd, k) > 0.5;
            wallDecay.add(wx, wallH * 0.5, wz, pw, wallH - 0.04, 0, ry, 0, flipU ? 1 : 0, 0, flipU ? 0 : 1, 1);
          }
        }
      }
    }
  }

  // D) 바닥 먼지/물때/금 간 타일 + 흩어진 낡은 사내 서류
  const [bx0, by0, bx1, by1] = F.b;
  const maxY = F.hall ? F.hall.south - 40 : by1 - 20;
  for (let i = 0; i < 34; i++) {
    const px = bx0 + 30 + hash2(i, seedBase + 21) * (bx1 - bx0 - 60);
    const py = by0 + 30 + hash2(seedBase + 31, i) * (maxY - by0 - 60);
    const [sx, sz] = S.snap(X(px), Z(py));
    const rm = curFl.roomAt(sx, sz);
    if (!rm || rm.stair) continue;
    const baseY = Math.max(0, S.base(sx, sz));
    const szm = 1.15 + hash2(i, 41) * 1.4;
    floorGrime.add(sx, baseY + 0.013, sz, szm, szm, -Math.PI / 2, 0, hash2(i, 43) * Math.PI * 2);
  }

  const paperCount = F.roof ? 18 : 68;
  for (let i = 0; i < paperCount; i++) {
    const px = bx0 + 25 + hash2(i * 3, seedBase + 53) * (bx1 - bx0 - 50);
    const py = by0 + 25 + hash2(seedBase + 67, i * 3) * (maxY - by0 - 50);
    const [sx, sz] = S.snap(X(px), Z(py));
    const rm = curFl.roomAt(sx, sz);
    if (!rm || rm.stair) continue;
    const baseY = Math.max(0, S.base(sx, sz));
    // 2x2 아틀라스 중 한 장 선택
    const q = i & 3, u0 = (q & 1) * 0.5, v0 = (q >> 1) * 0.5;
    const pw = 0.23 + hash2(i, 71) * 0.08;
    const ph = pw * 1.32;
    papers.add(sx, baseY + 0.016, sz, pw, ph, -Math.PI / 2, 0, hash2(i, 79) * Math.PI * 2, u0, v0, u0 + 0.5, v0 + 0.5);
  }

  for (const m of [
    cornerWebs.build(getCobwebCornerTex(), { opacity: 0.9, roughness: 0.92 }),
    drapeWebs.build(getCobwebDrapeTex(), { opacity: 0.88, roughness: 0.92 }),
    wallDecay.build(getWallDecayTex(), { doubleSide: false, opacity: 0.9, roughness: 0.96 }),
    floorGrime.build(getFloorGrimeTex(), { doubleSide: false, opacity: 0.82, roughness: 0.95 }),
    papers.build(getPapersTex(), { doubleSide: false, opacity: 0.96, roughness: 0.92 }),
  ]) {
    if (m) group.add(m);
  }
}

/* ── 4. 기존 건물 재질(벽·바닥·천장·가구) 낡음/먼지 톤 적용 및 원상복구 ── */
const SKIP_MAT = /^(glow|bulb|glass|mirror|leaf|stem)/;
const savedMats = new Map(); // Material -> { color, roughness, env }

function collectMats(curFl) {
  const out = new Set();
  for (const m of allMaterials()) out.add(m);
  curFl?.group?.traverse?.((o) => {
    if (!o.isMesh || !o.material) return;
    if (o.name?.startsWith('floor-')) {
      for (const m of [].concat(o.material)) out.add(m);
    }
  });
  return out;
}

export function applyBuildingAge(active, curFl) {
  if (!active) {
    for (const [m, orig] of savedMats) {
      if (m.color && orig.color !== null) m.color.setHex(orig.color);
      if ('roughness' in m && orig.roughness !== null) m.roughness = orig.roughness;
      if ('envMapIntensity' in m && orig.env !== null) m.envMapIntensity = orig.env;
    }
    savedMats.clear();
    return;
  }

  for (const m of collectMats(curFl)) {
    if (!m || !m.color || SKIP_MAT.test(m.name || '')) continue;
    if (!savedMats.has(m)) {
      savedMats.set(m, {
        color: m.color.getHex(),
        roughness: 'roughness' in m ? m.roughness : null,
        env: 'envMapIntensity' in m ? m.envMapIntensity : null,
      });
    }
    const orig = savedMats.get(m);
    // 깔끔한 흰 대리석/석고/천장은 누렇게 낡고 먼지 낀 색감으로, 유광 표면은 거칠고 탁하게
    const lightWall = /^(plaster|marble|tile|ceil|paint|gloss)/.test(m.name || '');
    m.color.setHex(orig.color).multiply(new THREE.Color(lightWall ? '#b8b1a2' : '#c2bdb2'));
    if (orig.roughness !== null) m.roughness = Math.min(0.97, orig.roughness + 0.22);
    if (orig.env !== null) m.envMapIntensity = orig.env * 0.36;
  }
}
