// 공포 방탈출 전용 3D 실물 소품 빌더 (공중에 뜨는 2D 스프라이트 없이 바닥·책상 위에 물리적으로 밀착 배치)
import * as THREE from 'three';
import { MODE } from '../world/materials.js';

const texLoader = new THREE.TextureLoader();
let paperTex = null;
function getPaperTex() {
  if (!paperTex) {
    paperTex = texLoader.load('assets/horror/papers_aged.png');
    paperTex.colorSpace = THREE.SRGBColorSpace;
  }
  return paperTex;
}

const mat = (color, { rough = 0.85, metal = 0.05, emissive = null, ei = 0, map = null, transparent = false } = {}) => {
  const o = { color, map, transparent };
  if (MODE.lite) return new THREE.MeshLambertMaterial(emissive ? { ...o, emissive, emissiveIntensity: ei } : o);
  return new THREE.MeshStandardMaterial({
    ...o, roughness: rough, metalness: metal,
    ...(emissive ? { emissive, emissiveIntensity: ei } : {}),
  });
};

const addBox = (g, w, h, d, x, y, z, m, ry = 0) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y + h * 0.5, z);
  mesh.rotation.y = ry;
  g.add(mesh);
  return mesh;
};

const addCyl = (g, rt, rb, h, x, y, z, m, rx = 0, rz = 0) => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 10), m);
  mesh.position.set(x, y + h * 0.5, z);
  mesh.rotation.set(rx, 0, rz);
  g.add(mesh);
  return mesh;
};

// 소품 종류: 'note' | 'tape' | 'secret' | 'fuse' | 'battery' | 'lock' | 'panel' | 'gate'
export function buildHorrorProp(kind, seed = 1) {
  const g = new THREE.Group();
  const leds = [];
  const rotY = ((seed * 1.618) % 1) * Math.PI * 2;

  if (kind === 'note') {
    // 낡은 서류철 + 흩어진 피 묻은 종이 + 만년필 (바닥/책상에 납작하게 밀착)
    const folder = mat('#4e3b2c', { rough: 0.92 });
    const page = mat('#cfc3aa', { rough: 0.94, map: getPaperTex() });
    const blood = mat('#520b0f', { rough: 0.58 });
    const pen = mat('#1d1e22', { rough: 0.4, metal: 0.5 });
    addBox(g, 0.34, 0.016, 0.26, 0, 0, 0, folder, 0.08);
    addBox(g, 0.28, 0.008, 0.22, 0.02, 0.016, -0.01, page, -0.05);
    addBox(g, 0.26, 0.006, 0.2, -0.03, 0.024, 0.03, page, 0.14);
    addBox(g, 0.09, 0.003, 0.07, 0.06, 0.03, 0.04, blood, 0.3);
    addCyl(g, 0.006, 0.005, 0.16, -0.14, 0.006, 0.06, pen, Math.PI / 2, 0.4);
    // 어둠 속에서 아주 가까이 다가갔을 때 미세하게 반사되는 황동 클립
    const clip = addBox(g, 0.032, 0.01, 0.018, -0.08, 0.03, -0.07, mat('#b89a56', { rough: 0.45, metal: 0.7, emissive: '#6a4814', ei: 0.35 }), 0.2);
    leds.push({ m: clip.material, base: 0.35, pulse: 0.15 });
    g.rotation.y = rotY;
  } else if (kind === 'tape') {
    // 낡은 아날로그 카세트 녹음기 (바닥/책상 밀착 + 미세하게 깜빡이는 붉은 REC LED)
    const body = mat('#1d1f24', { rough: 0.65, metal: 0.35 });
    const trim = mat('#3c4048', { rough: 0.5, metal: 0.6 });
    const spool = mat('#8a867c', { rough: 0.7 });
    const ledMat = mat('#ff2c36', { rough: 0.3, emissive: '#ff1e2a', ei: 1.4 });
    addBox(g, 0.24, 0.065, 0.16, 0, 0, 0, body);
    addBox(g, 0.15, 0.012, 0.09, -0.02, 0.065, -0.01, trim);
    addCyl(g, 0.022, 0.022, 0.014, -0.055, 0.072, -0.01, spool);
    addCyl(g, 0.022, 0.022, 0.014, 0.015, 0.072, -0.01, spool);
    addBox(g, 0.045, 0.018, 0.032, 0.085, 0.065, 0.035, trim);
    addBox(g, 0.016, 0.012, 0.016, 0.085, 0.068, -0.042, ledMat);
    leds.push({ m: ledMat, base: 1.2, pulse: 0.9 });
    g.rotation.y = rotY;
  } else if (kind === 'secret') {
    // 제0기 가죽 양장 비밀 일기장 (피 얼룩 + 붉은 가름끈 + 금장 잠금쇠)
    const cover = mat('#351115', { rough: 0.82 });
    const pages = mat('#cbbca0', { rough: 0.95 });
    const clasp = mat('#c8a24a', { rough: 0.35, metal: 0.85, emissive: '#8f5d12', ei: 0.55 });
    const ribbon = mat('#8c141c', { rough: 0.85 });
    addBox(g, 0.24, 0.046, 0.32, 0, 0, 0, cover);
    addBox(g, 0.225, 0.034, 0.3, 0.008, 0.006, 0, pages);
    addBox(g, 0.242, 0.008, 0.322, 0, 0.042, 0, cover);
    addBox(g, 0.026, 0.028, 0.042, 0.12, 0.012, 0, clasp);
    addBox(g, 0.016, 0.005, 0.12, 0.02, 0.004, 0.2, ribbon, 0.22);
    leds.push({ m: clasp, base: 0.5, pulse: 0.35 });
    g.rotation.y = rotY;
  } else if (kind === 'fuse') {
    // 산업용 고압 유리·황동 퓨즈 실린더 (바닥/작업대 위 밀착)
    const brass = mat('#b99242', { rough: 0.35, metal: 0.88 });
    const glass = mat('#c4d4d8', { rough: 0.15, metal: 0.1, transparent: true });
    const core = mat('#ff8a38', { rough: 0.3, emissive: '#e05818', ei: 0.95 });
    const holder = new THREE.Group();
    addCyl(holder, 0.036, 0.036, 0.06, 0, 0, 0, brass);
    addCyl(holder, 0.03, 0.03, 0.16, 0, 0.06, 0, glass);
    addCyl(holder, 0.009, 0.009, 0.16, 0, 0.06, 0, core);
    addCyl(holder, 0.036, 0.036, 0.06, 0, 0.22, 0, brass);
    holder.rotation.z = Math.PI / 2;
    holder.position.set(0.14, 0.036, 0);
    g.add(holder);
    leds.push({ m: core, base: 0.85, pulse: 0.55 });
    g.rotation.y = rotY;
  } else if (kind === 'battery') {
    // 비상용 전술 배터리 팩 (바닥/책상 위 밀착 + 녹색 잔량 LED)
    const shell = mat('#222723', { rough: 0.62, metal: 0.4 });
    const cap = mat('#4e524e', { rough: 0.4, metal: 0.7 });
    const ledMat = mat('#34e87a', { rough: 0.25, emissive: '#22c962', ei: 1.25 });
    addBox(g, 0.14, 0.11, 0.22, 0, 0, 0, shell);
    addBox(g, 0.145, 0.022, 0.04, 0, 0.11, -0.065, cap);
    addBox(g, 0.145, 0.022, 0.04, 0, 0.11, 0.065, cap);
    addBox(g, 0.055, 0.012, 0.018, 0, 0.112, 0, ledMat);
    leds.push({ m: ledMat, base: 1.1, pulse: 0.5 });
    g.rotation.y = rotY;
  } else {
    // 'lock' | 'panel' | 'gate': 바닥에 고정된 녹슨 철제 보안 단말기 / 봉쇄 콘솔 스탠드
    const isGate = kind === 'gate';
    const steel = mat(isGate ? '#251e20' : '#262a2e', { rough: 0.74, metal: 0.55 });
    const rust = mat('#463128', { rough: 0.88, metal: 0.3 });
    const scrCol = isGate ? '#ff2c38' : kind === 'panel' ? '#f0a63a' : '#e6424c';
    const scrMat = mat(scrCol, { rough: 0.3, emissive: scrCol, ei: isGate ? 1.35 : 0.95 });
    // 묵직한 바닥 받침 + 강철 기둥 + 비스듬한 단말 헤드
    addBox(g, 0.46, 0.05, 0.38, 0, 0, 0, rust);
    addBox(g, 0.14, 0.78, 0.12, 0, 0.05, 0, steel);
    const head = new THREE.Group();
    head.position.set(0, 0.92, 0.04);
    head.rotation.x = -0.35;
    addBox(head, 0.42, 0.32, 0.14, 0, -0.16, 0, steel);
    addBox(head, 0.32, 0.14, 0.012, 0, -0.02, 0.072, scrMat);
    addBox(head, 0.28, 0.09, 0.014, 0, -0.13, 0.072, rust);
    g.add(head);
    leds.push({ m: scrMat, base: isGate ? 1.2 : 0.85, pulse: 0.65 });
    if (!MODE.lite) {
      const pt = new THREE.PointLight(scrCol, isGate ? 1.2 : 0.65, isGate ? 3.2 : 2.1, 1.8);
      pt.position.set(0, 1.05, 0.18);
      g.add(pt);
    }
  }

  g.userData.leds = leds;
  g.userData.height = kind === 'lock' || kind === 'panel' || kind === 'gate' ? 1.15 : 0.28;
  return g;
}

export function disposeHorrorProp(g) {
  if (!g) return;
  g.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      for (const m of [].concat(o.material)) {
        // 공유 paperTex는 dispose하지 않는다
        if (m.map && m.map !== paperTex) m.map.dispose();
        m.dispose();
      }
    }
  });
}
