// 공포 모드 전용 3D 사옥 실사 노후화/폐허화 빌더:
// 1) 천장 모서리 & 문틀/엘리베이터 실사 3D 거미줄 (배치 병합)
// 2) 실사 벽면 균열·곰팡이·박리 데칼 (실제 벽면 자동 부착)
// 3) 실사 바닥 오염/균열 & 흩어진 낡은 사내 서류
// 4) 기존 사옥 표면(벽·대리석/타일 바닥·천장·카펫·목재·콘크리트)을 실사 노후 텍스처로 전환 및 원상복구
import * as THREE from 'three';
import { MODE, allMaterials } from './world/materials.js';

const hash2 = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };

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
  t.anisotropy = MODE.lite ? 2 : 6;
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
  t.anisotropy = MODE.lite ? 2 : 6;
  surfaceTexCache.set(key, t);
  return t;
}

export function preloadDecayAssets() {
  for (const k of Object.keys(DECAL_FILES)) getDecalTex(k);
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
  build(tex, { doubleSide = true, opacity = 1, roughness = 0.94, alphaTest = 0.02 } = {}) {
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
      if (hash2(ri * 7 + ci, seedBase) < 0.2) continue;
      const [bx, bz, sx, szDir, ry] = corners[ci];
      const sz = 1.08 + hash2(ci, ri + 11) * 0.56;
      const inset = 0.1 + sz * 0.355;
      const cx = bx + sx * inset, cz = bz + szDir * inset;
      const ceilH = Math.min(curFl.high(cx, cz), 3.6);
      cornerWebs.add(cx, ceilH - sz * 0.5, cz, sz, sz, 0, ry, 0);
    }
  }

  // B) 모든 문틀 상단 & 엘리베이터 입구 위 실사 거미줄 커튼 배치
  for (const d of curFl.doors || []) {
    if (d.kind === 'stall' || d.kind === 'gate') continue;
    const ry = d.ax === 'x' ? 0 : Math.PI / 2;
    const span = Math.max(0.98, Math.min(2.4, (d.w || 1.0) + 0.16));
    drapeWebs.add(d.x, 1.96, d.z, span, 0.64, 0, ry, 0);
  }
  for (const c of curFl.cabs || []) {
    drapeWebs.add(c.x, 2.1, c.front, 1.48, 0.62, 0, 0, 0);
  }

  // C) 실제 벽면을 따라 실사 균열·박리·곰팡이 패치 부착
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
          const pw = Math.min(segLen - 0.35, 1.65 + hash2(k, wi) * 0.95);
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
            wallDecay.add(wx, wallH * 0.48, wz, pw, wallH - 0.14, 0, ry, 0, flipU ? 1 : 0, 0, flipU ? 0 : 1, 1);
          }
        }
      }
    }
  }

  // D) 실사 바닥 오염/균열 패치 + 흩어진 낡은 사내 서류
  const [bx0, by0, bx1, by1] = F.b;
  const maxY = F.hall ? F.hall.south - 40 : by1 - 20;
  for (let i = 0; i < 36; i++) {
    const px = bx0 + 30 + hash2(i, seedBase + 21) * (bx1 - bx0 - 60);
    const py = by0 + 30 + hash2(seedBase + 31, i) * (maxY - by0 - 60);
    const [sx, sz] = S.snap(X(px), Z(py));
    const rm = curFl.roomAt(sx, sz);
    if (!rm || rm.stair) continue;
    const baseY = Math.max(0, S.base(sx, sz));
    const szm = 1.25 + hash2(i, 41) * 1.45;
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
    const q = i & 3, u0 = (q & 1) * 0.5, v0 = (q >> 1) * 0.5;
    const pw = 0.24 + hash2(i, 71) * 0.08;
    const ph = pw * 1.32;
    papers.add(sx, baseY + 0.016, sz, pw, ph, -Math.PI / 2, 0, hash2(i, 79) * Math.PI * 2, u0, v0, u0 + 0.5, v0 + 0.5);
  }

  for (const m of [
    cornerWebs.build(getDecalTex('cornerWeb'), { opacity: 0.94, roughness: 0.9 }),
    drapeWebs.build(getDecalTex('drapeWeb'), { opacity: 0.92, roughness: 0.9 }),
    wallDecay.build(getDecalTex('wallDecay'), { doubleSide: false, opacity: 0.92, roughness: 0.96 }),
    floorGrime.build(getDecalTex('floorGrime'), { doubleSide: false, opacity: 0.86, roughness: 0.95 }),
    papers.build(getDecalTex('papers'), { doubleSide: false, opacity: 0.98, roughness: 0.92, alphaTest: 0.08 }),
  ]) {
    if (m) group.add(m);
  }
}

/* ── 4. 기존 건물 표면 재질 → 실사 노후 텍스처 스왑 + 조명/데칼 정전 감쇠 및 원상복구 ── */
const SKIP_MAT = /^(glass|mirror|leaf|stem)/;
const GLOW_MAT = /^(glow|bulb)/;
const savedMats = new Map(); // Material -> { color, roughness, env, map, kind }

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
  // 공포 모드 정전/깜빡임에 맞춰 천장 조명바(glow/bulb)와 발광 데칼 밝기 동기화
  const base = 0.08 + flk * 0.09;
  for (const [m, orig] of savedMats) {
    if (orig.kind === 'glow') {
      LAMP_COL.setHex(orig.color);
      m.color.setRGB(
        LAMP_COL.r * (base + redPulse * 0.22),
        LAMP_COL.g * (base * 0.92),
        LAMP_COL.b * (base * 0.98),
      );
    } else if (orig.kind === 'decalBasic') {
      const k = 0.09 + flk * 0.07;
      LAMP_COL.setHex(orig.color);
      m.color.setRGB(LAMP_COL.r * k, LAMP_COL.g * k, LAMP_COL.b * k);
    }
  }
}

export function applyBuildingAge(active, curFl) {
  if (!active) {
    for (const [m, orig] of savedMats) {
      if (m.color && orig.color !== null) m.color.setHex(orig.color);
      if ('roughness' in m && orig.roughness !== null) m.roughness = orig.roughness;
      if ('envMapIntensity' in m && orig.env !== null) m.envMapIntensity = orig.env;
      if (orig.map !== undefined && m.map !== orig.map) m.map = orig.map;
    }
    savedMats.clear();
    return;
  }

  for (const [m, kind] of collectMats(curFl)) {
    if (!savedMats.has(m)) {
      savedMats.set(m, {
        color: m.color.getHex(),
        roughness: 'roughness' in m ? m.roughness : null,
        env: 'envMapIntensity' in m ? m.envMapIntensity : null,
        map: m.map,
        kind,
      });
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
