// 3D 사옥 속에 서 있는 2D 캐릭터. 그림 한 장을 잘게 나눈 판으로 만들어 숨쉬고, 걷고, 뛰고, 앉고, 감정에 맞춰 휘어지게 한다.
import * as THREE from 'three';
import { Avatar, sharp } from './avatar.js';
import { LF, SUN, sunTaps } from './world/materials.js';
const TAU = Math.PI * 2, wrap = (a) => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; }, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export { wrap, damp };
export const BODY = 1.58; // 캐릭터 키(m)
const plane = new THREE.PlaneGeometry(1, 1, 10, 16); plane.translate(0, 0.5, 0);
const shadowTex = () => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(0,0,0,.62)'); r.addColorStop(0.45, 'rgba(0,0,0,.34)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); };
let SH = null; const shGeo = new THREE.PlaneGeometry(1, 1); shGeo.rotateX(-Math.PI / 2);

// 그림 → 텍스처. 한동안 안 쓰면 비운다
const texs = new Map();
function texOf(img) { let t = texs.get(img); if (!t) { const x = new THREE.CanvasTexture(img); x.premultiplyAlpha = true; x.anisotropy = 4; x.generateMipmaps = true; x.minFilter = THREE.LinearMipmapLinearFilter; t = { tex: x, at: 0 }; texs.set(img, t); } t.at = performance.now(); return t.tex; }
sharp.drop = (img) => { const t = texs.get(img); if (t) { t.tex.dispose(); texs.delete(img); } };
// 거리 1m 에서 1m 가 화면의 몇 점인지, 카메라가 보는 쪽. game.js 가 매 화면 맞춘다
export const lens = { k: 0, x: 0, z: 0 };
export function setLens(cam, tall) { const e = cam.matrixWorld.elements; lens.k = tall / (2 * Math.tan(cam.fov * Math.PI / 360)); lens.x = -e[8]; lens.z = -e[10]; }
export function sweepTextures(now = performance.now()) { for (const [k, t] of texs) if (now - t.at > 25000) { t.tex.dispose(); texs.delete(k); } }

// 투명하지 않은 부분의 위아래. 크기를 맞출 때 쓴다
const boxes = new WeakMap();
function bodyBox(img) { let b = boxes.get(img); if (b) return b; if (img.like) { const s = bodyBox(img.like); b = { w: img.width, h: img.height, top: s.top, bot: s.bot }; boxes.set(img, b); return b; } const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, 96 / h), c = document.createElement('canvas'); c.width = Math.max(1, w * k | 0); c.height = Math.max(1, h * k | 0); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, c.width, c.height); let y0 = c.height, y1 = 0; try { const d = g.getImageData(0, 0, c.width, c.height).data; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 40) { if (y < y0) y0 = y; if (y > y1) y1 = y; } } catch { y0 = 0; y1 = c.height; } if (y1 <= y0) { y0 = 0; y1 = c.height - 1; } b = { w, h, top: y0 / c.height, bot: (y1 + 1) / c.height }; boxes.set(img, b); return b; }

const VERT = `uniform float uT, uWalk, uPh, uLean, uSquash, uSway, uDroop, uShake, uHop, uLeg, uSit; varying vec2 vUv; varying float vY; varying vec3 vW;
#include <fog_pars_vertex>
void main() {
  vUv = uv; vec3 p = position; float y = p.y; vY = y;
  float br = sin(uT * 2.1) * .5 + .5; p.y *= 1. + .012 * br * (1. - uWalk) + uSquash; p.x *= 1. - .008 * br * (1. - uWalk) - uSquash * .6;
  float up = y * y; p.x += up * (uSway + sin(uT * 1.3) * .006) + y * uLean;
  p.y -= uDroop * up * .06; p.x += uDroop * sin(uT * 1.1) * .012 * up;
  float s = sign(p.x + .0001), low = 1. - smoothstep(.02, .34, y); p.y += low * uLeg * max(0., sin(uPh + (s > 0. ? 3.1416 : 0.))) * .075; p.x += low * uLeg * sin(uPh) * s * .05;
  p.x += sin(uT * 46.) * uShake * .012; p.y += uHop; p.z += uSit * (1. - smoothstep(.19, .37, y)) * .4;
  vW = (modelMatrix * vec4(p, 1.)).xyz; vec4 mvPosition = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRAG = `uniform sampler2D map; uniform vec3 tint; uniform float uFade; varying vec2 vUv; varying float vY; varying vec3 vW;
${SUN}
#include <fog_pars_fragment>
vec3 lin(vec3 c) { return c * (c * (c * .305306 + .682171) + .012523); }
void main() {
  // 가장자리만 둘레를 같이 읽어 계단을 누그러뜨린다. 그림은 투명도를 곱해 둔 채라서 다시 나누면 테두리에 밝거나 어두운 줄이 생기지 않는다
  vec4 c = texture2D(map, vUv); vec2 dx = dFdx(vUv), dy = dFdy(vUv);
  if (c.a < .996) { vec2 t = .7 / vec2(textureSize(map, 0)), s = vec2(t.x, -t.y); c = c * .2 + .2 * (textureGrad(map, vUv + t, dx, dy) + textureGrad(map, vUv - t, dx, dy) + textureGrad(map, vUv + s, dx, dy) + textureGrad(map, vUv - s, dx, dy)); }
  float a = clamp((c.a - .44) / max(fwidth(c.a), .36) + .5, 0., 1.) * uFade; if (a < .01) discard; vec3 col = lin(clamp(c.rgb / max(c.a, .004), 0., 1.)); vec3 li = tint; if (uSunC.x > 0.) li += uSunC * .06 * sunAt(vW); // 창가에서는 햇빛이 몸에도 든다
  gl_FragColor = vec4(col * li * mix(.86, 1., smoothstep(0., .35, vY)), a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
export class Billboard {
  constructor(scene) {
    this.scene = scene; this.root = new THREE.Group(); this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: sunTaps() + FRAG, transparent: true, side: THREE.DoubleSide, uniforms: { uSunD: LF.uSunD, uSunM: LF.uSunM, uSunC: LF.uSunC, uSunV: LF.uSunV, map: { value: null }, tint: { value: new THREE.Color(1, 1, 1) }, uFade: { value: 1 }, ...Object.fromEntries(['uT', 'uWalk', 'uPh', 'uLean', 'uSquash', 'uSway', 'uDroop', 'uShake', 'uHop', 'uLeg', 'uSit'].map((k) => [k, { value: 0 }])) } }); this.u = this.mat.uniforms;
    this.mesh = new THREE.Mesh(plane, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -2; this.root.add(this.mesh); SH ||= new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }); this.shadow = new THREE.Mesh(shGeo, SH.clone()); this.shadow.renderOrder = -3; scene.add(this.root, this.shadow); this.flip = 1; this.flipTo = 1; this.t = Math.random() * 10;
  }
  image(img, pxPerM, feet) { this.img = img; this.u.map.value = texOf(img); const b = bodyBox(img); this.pw = b.w / pxPerM; this.ph = b.h / pxPerM; this.dy = -(1 - (feet ?? b.bot)) * this.ph; }
  place(x, y, z, camX, camZ, groundY = y) { const sc = this.scale || 1; this.root.position.set(x, y + (this.dy || 0) * sc, z); this.root.rotation.y = Math.atan2(camX - x, camZ - z); this.mesh.position.set((this.offX || 0) * Math.sign(this.flip || 1) * sc, (this.offY || 0) * sc, 0); this.mesh.scale.set((this.pw || 1) * this.flip * sc, (this.ph || 1) * sc, 1); const h = Math.max(0, y - groundY), s = Math.max(0.25, 1 - h * 0.35) * Math.min(0.95, 0.4 + (this.pw || 1) * 0.38) * sc; this.shadow.position.set(x, groundY + 0.012, z); this.shadow.scale.set(s, 1, s * 0.8); this.shadow.material.opacity = Math.max(0.15, 1 - h * 0.5) * this.u.uFade.value; }
  show(v) { this.root.visible = this.shadow.visible = v; }
  dispose() { this.scene.remove(this.root, this.shadow); this.mat.dispose(); this.shadow.material.dispose(); }
}

// 자세별 움직임. 그림이 한 장뿐이어도 감정이 보이게 한다
const MOOD = {
  joy: (t) => { const p = Math.abs(Math.sin(t * 5.2)); return { hop: p * 0.12, squash: (p - 0.5) * 0.07, sway: Math.sin(t * 5.2) * 0.05 }; },
  sad: () => ({ droop: 1.6, squash: -0.02 }), angry: (t) => ({ shake: 0.6 + 0.4 * Math.sin(t * 3), squash: Math.sin(t * 9) * 0.012, lean: 0.03 }),
  surprise: (t, k) => ({ hop: Math.max(0, Math.sin(Math.min(k * 7, Math.PI))) * 0.16, squash: Math.exp(-k * 5) * 0.12, shake: Math.exp(-k * 3) }), shy: (t) => ({ sway: Math.sin(t * 2.4) * 0.06, squash: -0.015 }),
  sleep: (t) => ({ droop: 1.2 + Math.sin(t * 1.1) * 0.5, squash: Math.sin(t * 1.1) * 0.014, sway: Math.sin(t * 0.55) * 0.04 }), dance: (t) => ({ hop: Math.abs(Math.sin(t * 6)) * 0.07, sway: Math.sin(t * 6) * 0.12, squash: Math.sin(t * 12) * 0.03, lean: Math.sin(t * 3) * 0.06 }),
  bow: (t, k) => { const e = Math.min(1, k * 3) * (k < 1.6 ? 1 : Math.max(0, 1 - (k - 1.6) * 2)); return { squash: -0.1 * e, droop: 2.4 * e }; }, wave: (t) => ({ sway: Math.sin(t * 7) * 0.035, hop: Math.abs(Math.sin(t * 3.5)) * 0.02 }), clap: (t) => ({ squash: Math.abs(Math.sin(t * 10.7)) * 0.03 }), cheer: (t) => { const p = Math.abs(Math.sin(t * 4.6)); return { hop: p * 0.2, squash: (p - 0.5) * 0.09 }; }, five: (t, k) => ({ hop: Math.max(0, Math.sin(Math.min(k * 5, Math.PI))) * 0.1, lean: 0.05 }), sit: () => ({ squash: -0.004 }),
};
export const MOOD_MARK = { joy: '♪', sad: 'tear', angry: 'vein', surprise: '!', shy: '♥', sleep: 'z', dance: '♬', wave: null, bow: null, sit: null, clap: '♪', cheer: '★' };

// 사원 한 명: 그림 고르기 + 움직임
export class Actor extends Billboard {
  constructor(scene, prof, opt) { super(scene); this.avatar = new Avatar(prof, opt); this.morph = null; this.morphKey = ''; this.pos = new THREE.Vector3(); this.heading = 0; this.move = 0; this.pose = null; this.poseT = 0; this.vy = 0; this.ph0 = 0; this.blinkAt = 2 + Math.random() * 3; this.w = 0; this.run = 0; this.lag = 0; this.lastH = 0; }
  setMorph(m) { this.morph = m && (m.front || m.back) ? m : null; this.morphKey = this.morph ? (this.morph.key || 'm') : ''; this.av = -1; }
  get morphScale() { return this.morph ? Math.max(0.25, Math.min(1.8, this.morph.scale || 1)) : 1; }
  setPose(p) { if (this.pose === p) return; this.pose = p; this.poseT = 0; }
  update(dt, cam, ground, light) {
    this.t += dt; this.poseT += dt; const u = this.u, moving = this.move === 1 || this.move === 2, air = this.move === 3; this.w = damp(this.w, moving ? 1 : 0, 12, dt); this.run = damp(this.run, this.move === 2 ? 1 : 0, 8, dt); const rate = 8.2 + this.run * 5.2; if (moving) this.ph0 += dt * rate; const step = Math.sin(this.ph0);
    // 바라보는 방향과 카메라의 각도로 앞/옆/뒤 그림을 고른다
    const toCam = Math.atan2(cam.x - this.pos.x, cam.z - this.pos.z), d = wrap(this.heading - toCam), ad = Math.abs(d); this.isBack = this.isBack ? ad > 1.75 : ad > 2.05; if (ad > 0.3 && ad < Math.PI - 0.3) this.flipTo = d > 0 ? 1 : -1;     this.blinkAt -= dt; if (this.blinkAt < -0.13) this.blinkAt = 2 + Math.random() * 4; const blink = this.blinkAt < 0; let want, frame = 0;
    if (air) want = this.isBack ? 'backwalk1' : 'jump'; else if (moving) { const a = step > 0; if (this.isBack) want = a ? 'backwalk1' : 'backwalk2'; else if (this.move === 2) { want = 'run'; frame = a ? 0 : 1; } else want = a ? 'walk1' : 'walk2'; } else if (this.pose) { want = this.pose; frame = (this.poseT * (this.pose === 'dance' ? 2.6 : 3.4) | 0) % 2; if (this.pose === 'sit' && this.isBack) want = 'back'; } else want = this.isBack ? 'back' : 'idle';
    // 올린 그림은 뒤에서 볼 때 그 동작의 뒷면을 쓴다. 서서 하는 감정 표현은 보는 사람 쪽을 향한다
    const behind = this.isBack && (moving || air || !this.pose || this.pose === 'sit') ? (air ? 'jump' : moving ? (this.move === 2 ? 'run' : step > 0 ? 'walk1' : 'walk2') : this.pose || 'idle') : null; if (behind) want = this.avatar.custom ? behind : want;
    if (dt > 0 && lens.k && !this.cctv && this.avatar.lazy) { const x = this.pos.x - cam.x, z = this.pos.z - cam.z, l = Math.max(0.5, Math.hypot(x, z)); this.avatar.seen(BODY * lens.k / l * (x * lens.x + z * lens.z > -0.3 ? 1 : 0.7)); }
    const mf = this.morph;
    let got, to, still;
    if (mf && (mf.front || mf.back)) {
      const wantBack = this.isBack && !!mf.back;
      const mImg = wantBack ? mf.back : (mf.front || mf.back);
      got = { img: mImg, own: true, state: wantBack ? 'back' : 'idle', dir: 'r' };
      to = (this.aim = this.flipTo);
      this.flip = damp(this.flip, to, 16, dt); if (Math.abs(this.flip) < 0.08) this.flip = 0.08 * to;
      still = true;
      if (this.img) texOf(this.img);
      const msc = Math.max(0.25, Math.min(1.8, mf.scale || 1));
      const mk = `${this.morphKey}|${wantBack ? 'b' : 'f'}|${Math.round(msc * 100)}`;
      if (mImg !== this.img || this.adjKey !== mk) {
        this.adjKey = mk;
        const refImg = mf.front || mf.back;
        const b = bodyBox(refImg);
        const hPx = Math.max(1, (b.bot - b.top) * b.h);
        this.image(mImg, hPx / (BODY * msc));
        this.offX = this.offY = 0;
      }
    } else {
      got = this.avatar.get(want, frame, blink && !this.isBack, behind);
      to = (this.aim = got.own ? (got.dir === 'f' ? (got.rear ? -1 : 1) : got.dir === 'l' ? -this.flipTo : this.flipTo) : this.flipTo);
      this.flip = damp(this.flip, to, 16, dt); if (Math.abs(this.flip) < 0.08) this.flip = 0.08 * to;
      still = got.own && got.state !== want && !(want === 'run' && /^walk/.test(got.state));
      if (this.img) texOf(this.img);
      const adj = got.own && got.adj ? got.adj : null, adjKey = adj ? `${adj.s},${adj.x},${adj.y}` : '';
      if (got.img !== this.img || this.av !== this.avatar.version || this.adjKey !== adjKey) { this.av = this.avatar.version; this.adjKey = adjKey; if (got.own) { const idle = this.avatar.get('idle').img, b = bodyBox(idle), sc = (adj?.s || 100) / 100; this.image(got.img, (b.bot - b.top) * b.h / (idle.q || 1) * (got.q || 1) * (got.k || 1) / (BODY * sc)); this.offX = ((adj?.x || 0) / 100) * 0.8; this.offY = ((adj?.y || 0) / 100) * 0.8; } else { this.image(got.img, 400 * (got.img.dollK || 1), 752 / 768); this.offX = this.offY = 0; } }
    }
    // 움직임 합치기
    const m = this.pose && !moving && !air ? MOOD[this.pose]?.(this.poseT, this.poseT) || {} : {}, gain = got.own ? 1 : 0.45, bob = Math.abs(step); u.uT.value = this.t; u.uWalk.value = this.w; u.uPh.value = this.ph0; u.uLeg.value = damp(u.uLeg.value, moving && still ? 1 : 0, 10, dt);
    const turn = wrap(this.heading - this.lastH) / Math.max(dt, 0.001); this.lastH = this.heading; this.lag = damp(this.lag, Math.max(-1, Math.min(1, turn * 0.05)), 6, dt);
    u.uSquash.value = damp(u.uSquash.value, (m.squash || 0) + (moving ? (bob - 0.6) * 0.045 * (0.6 + this.run) : 0) + (air ? Math.max(-0.05, Math.min(0.1, this.vy * 0.018)) : 0) + (this.land > 0 ? -0.13 * this.land : 0), 24, dt); if (this.land > 0) this.land = Math.max(0, this.land - dt * 5);
    u.uSway.value = damp(u.uSway.value, (m.sway || 0) + (moving ? step * 0.03 * gain * this.flipTo : 0) - this.lag * 0.06, 14, dt); u.uLean.value = damp(u.uLean.value, (m.lean || 0) + (moving && !this.isBack && ad > 0.5 ? 0.02 + this.run * 0.09 : 0), 9, dt); u.uDroop.value = damp(u.uDroop.value, m.droop || 0, 6, dt); u.uShake.value = damp(u.uShake.value, m.shake || 0, 12, dt); u.uHop.value = damp(u.uHop.value, (m.hop || 0) + (moving ? bob * (0.035 + this.run * 0.045) * (got.own ? 1.2 : 0.8) : 0), 26, dt);
    const msc = this.morphScale, smallSit = !!this.morph && msc <= 0.65;
    this.dip = damp(this.dip || 0, this.pose === 'sit' && this.isBack && !moving && got.state !== 'sit' && !smallSit ? 0.3 * Math.min(1, msc) : 0, 20, dt); u.tint.value.setRGB(...light); { const f = this.pose === 'sit' && !this.isBack && !moving && !smallSit ? 0.34 : 0; u.uSit.value = damp(u.uSit.value, f ? Math.min(1, msc) : 0, 20, dt); this.out = damp(this.out || 0, f ? 0.06 * Math.min(1, msc) : 0, 20, dt); } const cl = Math.hypot(cam.x - this.pos.x, cam.z - this.pos.z) || 1, ox = (cam.x - this.pos.x) / cl * this.out, oz = (cam.z - this.pos.z) / cl * this.out; this.place(this.pos.x + ox, this.pos.y - this.dip, this.pos.z + oz, cam.x, cam.z, ground);
  }
  dispose() { this.avatar.dispose(); super.dispose(); }
}
export { Avatar, bodyBox };
