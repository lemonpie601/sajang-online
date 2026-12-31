// 대리석 바닥 반사. 화질 '높음'에서만 켠다. 바닥 아래에서 올려다본 장면을 작게 그려 바닥에 겹친다.
import * as THREE from 'three';
import { MODE } from './materials.js';
const SHINY = /^floor-(marble|marbleDark|terrazzo|epoxy|woodDark|tileCheck)$/, AMT = { 'floor-marble': 0.5, 'floor-marbleDark': 0.62, 'floor-terrazzo': 0.25, 'floor-epoxy': 0.35, 'floor-woodDark': 0.2, 'floor-tileCheck': 0.3 };
export class Reflect {
  constructor(r, scene) { this.r = r; this.scene = scene; this.on = false; this.cam = new THREE.PerspectiveCamera(); this.rt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.u = { uRt: { value: this.rt.texture }, uRm: { value: new THREE.Matrix4() } }; this.meshes = []; }
  size(w, h) { const k = Math.min(1, 900 / w); this.rt.setSize(Math.max(64, w * k | 0), Math.max(64, h * k | 0)); }
  floor(fl) {
    if (MODE.lite) { this.meshes = []; return; }
    this.meshes = fl.group.children.filter((m) => SHINY.test(m.name)); for (const m of this.meshes) { const M = m.material; if (M.userData.refl) continue; const base = M.onBeforeCompile, amt = { value: 0 }; M.userData.refl = amt; amt.max = AMT[m.name];
      M.onBeforeCompile = (s, r) => { base(s, r); Object.assign(s.uniforms, this.u, { uAmt: amt }); s.vertexShader = 'varying vec4 vRf; uniform mat4 uRm;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvRf = uRm * modelMatrix * vec4(transformed, 1.);'); s.fragmentShader = ('varying vec4 vRf; uniform sampler2D uRt; uniform float uAmt;\n' + s.fragmentShader).replace('#include <opaque_fragment>', `if (uAmt > 0.) { vec3 v = normalize(vViewPosition); float f = pow(1. - clamp(dot(normalize(vNormal), v), 0., 1.), 3.); vec2 q = vRf.xy / vRf.w + (normal.xy - vNormal.xy) * .03; vec3 rc = textureLod(uRt, q, 1.6).rgb * .6 + textureLod(uRt, q, 3.4).rgb * .4; outgoingLight = mix(outgoingLight, rc, uAmt * mix(.28, 1., f)); }\n#include <opaque_fragment>`); }; M.customProgramCacheKey = () => 'lffloor-r'; M.needsUpdate = true; }
  }
  render(cam) {
    const go = this.on && this.meshes.length && cam.position.y > 0.05; for (const m of this.meshes) m.material.userData.refl.value = go ? m.material.userData.refl.max : 0; if (!go) return;
    const c = this.cam, p = cam.position, f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); c.position.set(p.x, -p.y, p.z); c.up.set(up.x, -up.y, up.z).negate(); c.up.set(-up.x, up.y, -up.z); c.lookAt(p.x + f.x, -p.y - f.y, p.z + f.z); c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrix.elements[9] *= -1; /* 사내폰 카메라처럼 화면 가운데가 비켜난 그림은 거울 속에서 반대로 비킨다 */ c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld();
    this.u.uRm.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); for (const m of this.meshes) m.visible = false; const au = this.r.shadowMap.autoUpdate, t = this.r.getRenderTarget(), clip = this.r.clippingPlanes; this.r.shadowMap.autoUpdate = false; this.r.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.005)]; this.r.setRenderTarget(this.rt); this.r.clear(); this.r.render(this.scene, c); this.r.setRenderTarget(t); this.r.clippingPlanes = clip; this.r.shadowMap.autoUpdate = au; for (const m of this.meshes) m.visible = true;
  }
}
