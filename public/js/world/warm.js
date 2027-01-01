// 처음 보이는 순간 멈칫하지 않게, 그림을 그래픽 장치에 올리고 셰이더를 짓고 모양을 보내는 일을 미리 조금씩 한다.
// 모두 나누어 하는 일(generator)이다. 'wait' 를 내놓으면 이번 차례에는 더 할 일이 없다는 뜻이다.
import * as THREE from 'three';
import { MODE } from './materials.js';
const BIT = 30, SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'aoMap', 'emissiveMap', 'alphaMap', 'envMap'];

// 그림판은 점을 먼저 읽어 두고(한 차례) 올리면(다음 차례) 그림판째 올릴 때보다 몇 배 빠르다
function* upload(R, t) {
  if (R.properties.get(t).__version === t.version || !t.version) return; const c = t.image; if (!c?.width) return;
  if (t.isCanvasTexture && t.onUpdate && c.width * c.height > 2e5) { const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data; yield; if (R.properties.get(t).__version === t.version) return; const u = t.onUpdate; t.isDataTexture = true; t.image = { data: new Uint8Array(d.buffer), width: w, height: h }; t.onUpdate = () => { t.onUpdate = null; t.image = { data: null, width: w, height: h }; u(); }; }
  R.initTexture(t); yield;
}
export function* textures(R, group) { const all = new Set(); group.traverse((o) => { for (const m of [].concat(o.material || [])) for (const k of SLOTS) if (m[k]?.isTexture && !m[k].isRenderTargetTexture) all.add(m[k]); }); for (const t of all) yield* upload(R, t); }
export function* shaders(R, group, scene, camera, most = 3000) { let ok = false; const at = performance.now(), end = () => { ok = true; }; R.compileAsync(group, camera, scene).then(end, end); while (!ok && performance.now() - at < most) yield 'wait'; }
// 장면에 들어 있는 것을 화면 밖 점 하나에 몇 개씩 진짜로 그려 본다. 이 뒤로는 고개를 돌려도 새로 보낼 것이 없다
let eye = null; export function* firstDraw(R, group, scene, camera, lights) {
  const list = [], step = MODE.fine ? 16 : 8; group.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) list.push(o); }); if (!eye) { eye = new THREE.PerspectiveCamera(); eye.layers.set(BIT); } for (const l of lights) l.layers.enable(BIT);
  for (let i = 0; i < list.length; i += step) {
    const some = list.slice(i, i + step), was = [], up = new Set(); for (const o of some) { was.push(o.frustumCulled); o.frustumCulled = false; o.layers.enable(BIT); for (let p = o; p && p !== scene; p = p.parent) if (!p.visible) { p.visible = true; up.add(p); } }
    const auto = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; R.setScissor(0, 0, 1, 1); R.setScissorTest(true); eye.position.copy(camera.position); eye.quaternion.copy(camera.quaternion); eye.projectionMatrix.copy(camera.projectionMatrix);
    try { R.render(scene, eye); } finally { R.setScissorTest(false); R.shadowMap.autoUpdate = auto; some.forEach((o, k) => { o.frustumCulled = was[k]; o.layers.disable(BIT); }); for (const p of up) p.visible = false; } yield;
  }
}
