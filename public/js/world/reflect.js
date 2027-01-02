// 매끈한 바닥에 비치는 방. 바닥 아래에서 올려다본 장면을 작게 그려 바닥에 겹친다. 비칠 바닥이 눈앞에 없으면 그리지 않는다.
// 화면에 그릴 때와 같은 색과 같은 재질로 담는다(isXRRenderTarget). 재질을 새로 짓지 않아서 켜는 순간 멈칫하지 않는다. 바닥에 섞기 전에 장면 밝기로 되돌린다(raw).
import * as THREE from 'three';
import { MODE } from './materials.js';
const SHINY = /^floor-(marble|marbleDark|terrazzo|epoxy|woodDark|wood|tileCheck|tileBlack|tileGrey|tileWhite)$/, SKIP_REFL = /^(decal|leafBig|leafBush|leafGrass|leafFlower|paper|rubber|soil|stem)$/, AMT = { 'floor-marble': 0.6, 'floor-marbleDark': 0.62, 'floor-terrazzo': 0.25, 'floor-epoxy': 0.35, 'floor-woodDark': 0.26, 'floor-wood': 0.16, 'floor-tileCheck': 0.3, 'floor-tileBlack': 0.34, 'floor-tileGrey': 0.2, 'floor-tileWhite': 0.24 };
const FRAG = `if (uAmt > 0.) { vec3 v = normalize(vViewPosition); float f = pow(1. - clamp(dot(normalize(vNormal), v), 0., 1.), 3.); vec2 q = vRf.xy / vRf.w + (normal.xy - vNormal.xy) * .03; vec3 rc = textureLod(uRt, q, .9).rgb * .55 + textureLod(uRt, q, 2.6).rgb * .45; rc = pow(rc, vec3(2.2)); rc = .82 * rc / (1. - .89 * rc * rc * rc); outgoingLight = mix(outgoingLight, rc, uAmt * mix(.26, 1., f)); }\n#include <opaque_fragment>`;
export class Reflect {
  constructor(r, scene) { this.r = r; this.scene = scene; this.on = false; this.wide = 640; this.gap = 32; this.idleGap = 180; this.cam = new THREE.PerspectiveCamera(); this.rt = new THREE.WebGLRenderTarget(64, 64, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.rt.isXRRenderTarget = true; this.rt.texture.internalFormat = 'RGBA8'; this.u = { uRt: { value: this.rt.texture }, uRm: { value: new THREE.Matrix4() } }; this.meshes = []; this.near = true; this.w = this.h = 512; this._f = new THREE.Vector3(); this._up = new THREE.Vector3(); this._n = new THREE.Vector3(0, 1, 0); this._cp = new THREE.Vector3(); this._cq = new THREE.Quaternion(); this._pe = [0, 0, 0, 0]; this._at = 0; this._fl = null; this._has = false; }
  size(w, h) { this.w = w; this.h = h; const k = this.on ? Math.min(1, this.wide / w) : 0; this.rt.setSize(Math.max(64, w * k | 0), Math.max(64, h * k | 0)); this._has = false; }
  prep(fl) {
    if (!fl || MODE.lite) return [];
    const list = fl.group.children.filter((m) => SHINY.test(m.name)); for (const m of list) { const M = m.material; if (M.userData.refl) continue; const base = M.onBeforeCompile, amt = { value: 0 }; M.userData.refl = amt; amt.max = AMT[m.name];
      M.onBeforeCompile = (s, r) => { base(s, r); Object.assign(s.uniforms, this.u, { uAmt: amt }); s.vertexShader = 'varying vec4 vRf; uniform mat4 uRm;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvRf = uRm * modelMatrix * vec4(transformed, 1.);'); s.fragmentShader = ('varying vec4 vRf; uniform sampler2D uRt; uniform float uAmt;\n' + s.fragmentShader).replace('#include <opaque_fragment>', FRAG); }; M.customProgramCacheKey = () => 'lffloor-r'; M.needsUpdate = true; }
    return list;
  }
  floor(fl) { this.fl = fl; this._has = false; this.meshes = this.prep(fl); this.skip = []; if (fl) for (const m of fl.group.children) if (m.isMesh && SKIP_REFL.test(m.name)) this.skip.push(m); }
  // 화면의 여러 점에서 바닥으로 선을 내려, 가려지지 않은 매끈한 바닥이 하나라도 있는지 본다
  look(cam, space) {
    if (!this.on || !this.meshes.length) return; const o = cam.position, v = this.v ||= new THREE.Vector3(), shiny = (x, z) => { const r = this.fl.roomAt(x, z); return !r || SHINY.test('floor-' + r.f); }; this.near = shiny(o.x, o.z); if (this.near) return;
    for (const y of [-0.9, -0.55, -0.25, -0.05]) for (const x of [-0.9, -0.45, 0, 0.45, 0.9]) { v.set(x, y, 0.5).unproject(cam).sub(o); if (v.y > -1e-3) continue; const t = -o.y / v.y, px = o.x + v.x * t, pz = o.z + v.z * t; if (Math.hypot(v.x * t, v.z * t) > 22 || !shiny(px, pz)) continue; if (space.ray(o.x, o.y, o.z, px, 0.05, pz, 0, 1.9) > 0.98) { this.near = true; return; } }
  }
  render(cam, busy = false) {
    const go = this.on && this.near && this.meshes.length && cam.position.y > 0.05; for (const m of this.meshes) m.material.userData.refl.value = go ? m.material.userData.refl.max : 0; if (!go) { this._has = false; return; }
    if (busy && this._has && this._fl === this.fl) return;
    const now = performance.now(), pe = cam.projectionMatrix.elements, p = cam.position, cq = cam.quaternion;
    const projDiff = Math.abs(pe[0] - this._pe[0]) > 1e-4 || Math.abs(pe[5] - this._pe[1]) > 1e-4 || Math.abs(pe[8] - this._pe[2]) > 1e-4 || Math.abs(pe[9] - this._pe[3]) > 1e-4;
    if (this._has && this._fl === this.fl && !projDiff) {
      const d2 = this._cp.distanceToSquared(p), dot = Math.abs(this._cq.dot(cq));
      // 순간이동급 큰 변화(3m 이상 이동 또는 23도 이상 급회전)가 아니면 항상 gap 주기를 지켜 로비 뚝뚝 끊김 방지
      const snap = d2 > 9 || dot < 0.92;
      if (!snap) {
        const moved = d2 > 1e-4 || dot < 0.99999;
        if (now - this._at < (moved ? this.gap : this.idleGap)) return;
      }
    }
    this._at = now; this._fl = this.fl; this._has = true; this._cp.copy(p); this._cq.copy(cq); this._pe[0] = pe[0]; this._pe[1] = pe[5]; this._pe[2] = pe[8]; this._pe[3] = pe[9];
    const c = this.cam, f = this._f.set(0, 0, -1).applyQuaternion(cq), up = this._up.set(0, 1, 0).applyQuaternion(cq); c.position.set(p.x, -p.y, p.z); c.up.set(-up.x, up.y, -up.z); c.lookAt(p.x + f.x, -p.y - f.y, p.z + f.z); c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrix.elements[9] *= -1; /* 사내폰 카메라처럼 화면 가운데가 비켜난 그림은 거울 속에서 반대로 비킨다 */ c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    this.u.uRm.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // 바닥 밑에 있는 것은 자른다. 자르는 면을 카메라의 앞면으로 눕히는 방법이라 재질을 새로 짓지 않는다
    const pl = (this.pl ||= new THREE.Plane()), q = (this.q ||= new THREE.Vector4()), k = (this.k ||= new THREE.Vector4()); pl.set(this._n, -0.004).applyMatrix4(c.matrixWorldInverse); k.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const e = c.projectionMatrix.elements; q.set((Math.sign(k.x) + e[8]) / e[0], (Math.sign(k.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); k.multiplyScalar(2 / k.dot(q)); e[2] = k.x; e[6] = k.y; e[10] = k.z + 1; e[14] = k.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    // 흐릿한 바닥 반사에는 작은 전시 소품·데칼·잎사귀를 빼서 2·3층 드로우콜과 삼각형 부담을 크게 줄인다
    const hidden = [];
    for (const m of this.meshes) m.visible = false;
    for (const m of this.skip || []) if (m.visible) { m.visible = false; hidden.push(m); }
    for (const g of this.fl?.lookGroups || []) if (g.visible) { g.visible = false; hidden.push(g); }
    const au = this.r.shadowMap.autoUpdate, t = this.r.getRenderTarget(); this.r.shadowMap.autoUpdate = false; this.r.setRenderTarget(this.rt); this.r.clear(); this.r.render(this.scene, c); this.r.setRenderTarget(t); this.r.shadowMap.autoUpdate = au;
    for (const m of this.meshes) m.visible = true;
    for (const o of hidden) o.visible = true;
  }
}
