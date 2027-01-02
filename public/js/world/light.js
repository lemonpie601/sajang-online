// 조명과 반사용 환경. 실내는 천장 조명, 옥상은 하늘.
import * as THREE from 'three';
import { MODE } from './materials.js';
export function envScene(night, outdoor) {
  const s = new THREE.Scene(), add = (c, k, w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); s.add(m); };
  if (outdoor) { const g = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(night ? '#1a2a5c' : '#6fa3dc') }, b: { value: new THREE.Color(night ? '#6f7698' : '#e8edf2') }, c: { value: new THREE.Color(night ? '#3a3b44' : '#87888b') } }, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform vec3 a,b,c;void main(){gl_FragColor=vec4(p.y>0.?mix(b,a,pow(p.y,.5)):mix(b,c,min(1.,-p.y*6.)),1.);}' })); s.add(g); return s; }
  add('#b4b5b8', night ? 0.35 : 0.62, 16, 0.1, 12, 0, 5, 0); add('#85868a', 0.4, 16, 0.1, 12, 0, -1.5, 0); add('#c8c9cc', 0.42, 0.1, 7, 12, -8, 1.5, 0); add('#c8c9cc', 0.42, 0.1, 7, 12, 8, 1.5, 0); add('#c4c5c8', 0.42, 16, 7, 0.1, 0, 1.5, -6); add('#c4c5c8', 0.42, 16, 7, 0.1, 0, 1.5, 6);
  // 검은 돌과 은색 금속에 맺히는 세로 빛줄기
  for (const s of [-1, 1]) { add('#17181b', 0.5, 0.1, 2.1, 12, s * 7.85, -0.4, 0); add('#17181b', 0.5, 16, 2.1, 0.1, 0, -0.4, s * 5.85); }
  for (const x of [-5, -1.5, 2, 5.5]) add('#ffffff', night ? 1.5 : 2.2, 0.35, 5, 0.05, x, 2, -5.9); for (const z of [-3, 1, 4.5]) for (const s of [-1, 1]) add('#ffffff', night ? 1.3 : 1.9, 0.05, 4.6, 0.3, s * 7.9, 2, z);
  for (let x = -6; x <= 6; x += 3) for (let z = -4; z <= 4; z += 4) add(night ? '#fff4e6' : '#fffaf4', 7, 1.1, 0.05, 1.1, x, 4.8, z);
  for (let x = -6; x <= 6; x += 4) add(night ? '#2a3b63' : '#dfeaf6', night ? 0.8 : 3.2, 1.8, 2.6, 0.1, x, 2, 5.9);
  return s;
}
export class Lighting {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; this.pm = new THREE.PMREMGenerator(renderer); this.cache = new Map();
    this.hemi = new THREE.HemisphereLight('#ffffff', '#85868a', 1); this.sun = new THREE.DirectionalLight('#fff4e2', 1); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 4; scene.add(this.hemi, this.sun, this.sun.target);
  }
  setShadowSize(n) { const s = this.sun.shadow; if (s.mapSize.x === n) return; s.mapSize.set(n, n); s.map?.dispose(); s.map = null; s.needsUpdate = true; this.r.shadowMap.needsUpdate = true; }
  // opt = {night, outdoor, w, d}
  set({ night = false, outdoor = false, basement = false, w = 32, d = 22 }) {
    const k = `${night}|${outdoor}`; if (!this.cache.has(k)) this.cache.set(k, this.pm.fromScene(envScene(night, outdoor), 0.03).texture); this.scene.environment = this.cache.get(k); this.scene.environmentIntensity = outdoor ? (night ? 1.25 : 0.9) : night ? 0.56 : 0.64;
    const c = this.sun.shadow.camera; const R = Math.hypot(w, d) / 2 + 1; c.left = -R; c.right = R; c.top = R; c.bottom = -R; c.near = 1; c.far = 60; c.updateProjectionMatrix();
    if (outdoor) { this.sun.position.set(night ? -9 : 12, 22, night ? -8 : 9); this.sun.color.set(night ? '#b4c4ee' : '#fff3e0'); this.sun.intensity = night ? 1.5 : 3; this.hemi.color.set(night ? '#7c8cbc' : '#d3e2f5'); this.hemi.groundColor.set(night ? '#4a4a55' : '#85868a'); this.hemi.intensity = night ? 1.5 : 1; this.lampGain = night ? 6.5 : 0.9; }
    else { this.sun.position.set(3.2, 24, 4.6); this.sun.color.set(basement ? '#eef3ff' : night ? '#fff2e4' : '#fffaf3'); this.sun.intensity = night ? 0.9 : 1.1; this.lampGain = night ? 2.4 : 1.85; this.hemi.color.set(basement ? '#e8eef5' : night ? '#fff6ea' : '#fbfcff'); this.hemi.groundColor.set('#8f9094'); this.hemi.intensity = night ? 0.34 : 0.5; }
    if (MODE.lite) { this.scene.environment = null; this.hemi.intensity += outdoor ? 1.1 : 0.75; } this.sun.shadow.autoUpdate = false; this.sun.shadow.needsUpdate = true; this.r.shadowMap.needsUpdate = true;
  }
  refresh() { this.sun.shadow.needsUpdate = true; this.r.shadowMap.needsUpdate = true; }
}
export function setupRenderer(r) { r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.96; r.shadowMap.enabled = true; r.shadowMap.autoUpdate = false; r.shadowMap.type = THREE.PCFShadowMap; }
