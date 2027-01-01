// 사람 모양 그림자. 2D 캐릭터의 그림을 그대로 바닥에 눕혀, 가장 밝은 전등의 반대쪽으로 드리운다. 발에서 멀어질수록 번지고 옅어진다.
// 전등 사이를 걸으면 그림자가 발밑을 돌아간다. 빛의 쪽은 조명 지도(world/building.js 의 lightmap)의 기울기로 안다.
import * as THREE from 'three';
const geo = new THREE.PlaneGeometry(1, 1, 1, 6); geo.translate(0, 0.5, 0);
const VERT = 'uniform vec3 uAt; uniform vec2 uDir, uSize; uniform float uLen; varying vec2 vUv; void main() { vUv = uv; vec3 w = uAt + vec3(-uDir.y, 0., uDir.x) * position.x * uSize.x * (1. + position.y * .16) + vec3(uDir.x, 0., uDir.y) * (position.y * uLen - .05); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }';
const FRAG = `uniform sampler2D map; uniform float uA, uFoot; varying vec2 vUv;
void main() { float y = max(0., vUv.y - uFoot) / (1. - uFoot), l = 1.6 + y * 3.4, r = .006 + y * .03, s = 0.; for (int i = 0; i < 4; i++) { float a = float(i) * 1.5708 + .5; s += textureLod(map, vUv + r * vec2(cos(a), sin(a) * .7), l).a; } s = s * .1875 + textureLod(map, vUv, l).a * .25;
  float a = s * uA * mix(1., .16, smoothstep(0., 1., y)) * step(uFoot - .04, vUv.y); if (a < .004) discard; gl_FragColor = vec4(.02, .022, .035, a); }`;
export function createFalls(scene) {
  const live = new Map(); let beat = 0;
  const make = () => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -2, uniforms: { map: { value: null }, uA: { value: 0 }, uFoot: { value: 0 }, uLen: { value: 1 }, uAt: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector2(0, 1) }, uSize: { value: new THREE.Vector2(1, 1) } } })); m.frustumCulled = false; m.renderOrder = -4; m.name = 'fall'; scene.add(m); return { m, u: m.material.uniforms, dx: 0, dz: 0, gx: 0, gz: 0, len: 0.95, lx: 1e9, lz: 1e9, lm: null, k: 0, seen: 0, first: true }; };
  const L = (lm, x, z) => { const c = lm.at(x, z); return c[0] + c[1] + c[2]; };
  return {
    // list: 그림자를 드리울 사람 [{b 판, y 발밑 높이}], sun: 바깥이면 햇빛이 오는 쪽
    update(dt, list, lm, outside, sun) {
      beat++; for (const { b, y } of list) {
        const img = b.u.map.value; if (!img || !b.pw) continue; let f = live.get(b); if (!f) live.set(b, (f = make())); f.seen = beat; const p = b.root.position;
        if (outside(p.x, p.z)) {
          let gx = -sun.x, gz = -sun.z; const h = Math.hypot(gx, gz) || 1; f.gx = gx / h * 1.2; f.gz = gz / h * 1.2; f.len = Math.min(1.9, 1.5 * h / Math.max(0.3, sun.y)); f.lm = null;
        } else if (f.lm !== lm || (p.x - f.lx) ** 2 + (p.z - f.lz) ** 2 > 0.0036) {
          let gx = 0, gz = 0; for (const d of [0.55, 1.2]) { gx -= (L(lm, p.x + d, p.z) - L(lm, p.x - d, p.z)) / d; gz -= (L(lm, p.x, p.z + d) - L(lm, p.x, p.z - d)) / d; }
          f.gx = gx * 0.85; f.gz = gz * 0.85; f.len = 0.95; f.lx = p.x; f.lz = p.z; f.lm = lm;
        }
        const t = f.first ? 1 : 1 - Math.exp(-5 * dt); f.dx += (f.gx - f.dx) * t; f.dz += (f.gz - f.dz) * t; const g = Math.hypot(f.dx, f.dz), k = Math.min(1, 0.25 + g * 0.9); f.k += (k - f.k) * t; f.first = false; if (g > 1e-3) f.u.uDir.value.set(f.dx / g, f.dz / g);
        f.u.map.value = img; f.u.uAt.value.set(p.x, y + 0.016, p.z); f.u.uSize.value.set(b.pw * Math.sign(b.flip || 1), 1); f.u.uFoot.value = Math.max(0, Math.min(0.4, -(b.dy || 0) / b.ph)); f.u.uLen.value = b.ph * f.len * (0.45 + 0.4 * f.k); const lift = Math.max(0, p.y - (b.dy || 0) - y); f.u.uA.value = 0.62 * f.k * b.u.uFade.value * Math.max(0, 1 - lift * 1.4); f.m.visible = f.u.uA.value > 0.02;
      }
      for (const [b, f] of live) if (f.seen !== beat) { if (beat - f.seen > 90) { scene.remove(f.m); f.m.material.dispose(); live.delete(b); } else f.m.visible = false; }
    },
    get size() { return live.size; },
  };
}
