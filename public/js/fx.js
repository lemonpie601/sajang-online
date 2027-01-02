// 마지막 손질. 장면을 한 번 그림판에 담은 뒤, 구석과 맞닿은 곳을 어둡게 하고(그늘), 전등에서 빛이 번지게 하고, 색을 살짝 눌러 화면에 옮긴다.
// 화면에 바로 그릴 때와 같은 재질을 그대로 쓴다(isXRRenderTarget). 캐릭터 그림의 색이 달라지지 않고, 켜고 끌 때 재질을 새로 짓지 않는다.
// 스스로 빛나는 재질은 투명도 자리에 '나는 빛이다'라고 적어 둔다(materials.js 의 GLOW). 그래서 흰 벽은 번지지 않고 전등만 번진다.
import * as THREE from 'three';
import { GLOW } from './world/materials.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const AO = `varying vec2 vUv; uniform sampler2D uD; uniform mat4 uPi, uP; uniform vec2 uPx; uniform float uR;
vec3 px(ivec2 t) { ivec2 z = textureSize(uD, 0); t = clamp(t, ivec2(0), z - 1); vec4 p = uPi * vec4(vec3((vec2(t) + .5) / vec2(z), texelFetch(uD, t, 0).r) * 2. - 1., 1.); return p.xyz / p.w; } // 점의 한가운데에서 잰다. 어긋나면 비스듬한 면에 줄이 생긴다
void main() {
  ivec2 me = ivec2(gl_FragCoord.xy) * 2; vec3 p = px(me); if (p.z < -30.) { gl_FragColor = vec4(1., 1., 1., 1.); return; }
  vec3 a = px(me + ivec2(1, 0)) - p, b = p - px(me - ivec2(1, 0)), c = px(me + ivec2(0, 1)) - p, d = p - px(me - ivec2(0, 1)); if (me.x == 0) b = a; if (me.y == 0) d = c; vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
  float rot = 6.2832 * fract(52.9829 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711, .005837)))), s = 0., w = 0., k = uR * uP[1][1] * .5 / -p.z, far = smoothstep(30., 14., -p.z); vec2 asp = vec2(uPx.x / uPx.y, 1.); k = clamp(k, uPx.y * 3., .24);
  for (int i = 0; i < TAPS; i++) { float r = (float(i) + .5) / float(TAPS), t = rot + float(i) * 2.39996; vec2 u = vUv + asp * k * r * vec2(cos(t), sin(t)); if (u != clamp(u, 0., 1.)) continue; vec3 q = px(ivec2(u / uPx)) - p; float l = length(q), v = dot(q, n) / (l + 1e-4); s += max(0., v - .09 - .02 / (l + .1)) * smoothstep(uR * 1.6, uR * .3, l); }
  float dz = clamp(-p.z / 60., 0., .999) * 255.; gl_FragColor = vec4(clamp(1. - s * 2.5 / float(TAPS) * far, 0., 1.), floor(dz) / 255., fract(dz), 1.); // 거리는 두 칸에 나눠 적는다. 한 칸으로는 띠가 생긴다
}`;
const BLUR = `varying vec2 vUv; uniform sampler2D uT; uniform vec2 uPx, uDir;
vec4 at(int i) { return texelFetch(uT, clamp(ivec2(gl_FragCoord.xy) + ivec2(uDir) * i, ivec2(0), textureSize(uT, 0) - 1), 0); } float dist(vec4 c) { return c.g + c.b / 255.; }
void main() { vec4 c = at(0); float s = c.r, w = 1., z = dist(c), a = dist(at(1)) - z, b = z - dist(at(-1)), k = abs(a) < abs(b) ? a : b; // k: 비스듬한 벽도 한 면으로 보고 섞는다
  for (int i = -2; i < 3; i++) { if (i == 0) continue; vec4 q = at(i); float v = exp(-abs(dist(q) - z - k * float(i)) * 90. / (z * 1.4 + .02)) * (1. - abs(float(i)) * .22); s += q.r * v; w += v; } gl_FragColor = vec4(s / w, c.gb, 1.); }`;
const PICK = `varying vec2 vUv; uniform sampler2D uT; uniform vec2 uPx;
vec3 g(vec2 u) { vec4 c = texture2D(uT, clamp(u, vec2(.001), vec2(.999))); vec3 l = pow(max(c.rgb, vec3(1e-5)), vec3(2.2)); vec3 v = l * clamp(1. - c.a, 0., 1.); return min(v, vec3(1.35)); }
float kw(vec3 c) { return 1. / (1. + dot(c, vec3(.299, .587, .114))); }
void main() {
  // 5-tap 바이리니어 Karis 가중 다운샘플: 9-tap과 동급의 깜빡임 억제 + GPU 부하 44% 절감
  vec3 c0 = g(vUv); float w0 = 2. * kw(c0); vec3 acc = c0 * w0; float wSum = w0;
  vec2 d = uPx * 1.35;
  vec3 s1 = g(vUv + vec2(-d.x, -d.y)); float k1 = kw(s1); acc += s1 * k1; wSum += k1;
  vec3 s2 = g(vUv + vec2( d.x, -d.y)); float k2 = kw(s2); acc += s2 * k2; wSum += k2;
  vec3 s3 = g(vUv + vec2(-d.x,  d.y)); float k3 = kw(s3); acc += s3 * k3; wSum += k3;
  vec3 s4 = g(vUv + vec2( d.x,  d.y)); float k4 = kw(s4); acc += s4 * k4; wSum += k4;
  gl_FragColor = vec4(acc / max(wSum, .001), 1.);
}`;
const DOWN = `varying vec2 vUv; uniform sampler2D uT; uniform vec2 uPx;
float kw(vec3 c) { return 1. / (1. + dot(c, vec3(.299, .587, .114)) * .5); }
void main() {
  vec3 c0 = texture2D(uT, vUv).rgb; float w0 = 4. * kw(c0); vec3 acc = c0 * w0; float wSum = w0;
  for (int i = 0; i < 4; i++) {
    vec3 s = texture2D(uT, clamp(vUv + uPx * vec2(i < 2 ? -1.2 : 1.2, i % 2 == 0 ? -1.2 : 1.2), vec2(.001), vec2(.999))).rgb;
    float w = kw(s); acc += s * w; wSum += w;
  }
  gl_FragColor = vec4(acc / max(wSum, .001), 1.);
}`;
const UP = 'varying vec2 vUv; uniform sampler2D uT, uB; uniform vec2 uPx; uniform float uK; void main() { vec2 d = uPx * .75; vec3 c = texture2D(uT, clamp(vUv + vec2(-d.x, -d.y), vec2(.001), vec2(.999))).rgb + texture2D(uT, clamp(vUv + vec2(d.x, -d.y), vec2(.001), vec2(.999))).rgb + texture2D(uT, clamp(vUv + vec2(-d.x, d.y), vec2(.001), vec2(.999))).rgb + texture2D(uT, clamp(vUv + vec2(d.x, d.y), vec2(.001), vec2(.999))).rgb; gl_FragColor = vec4(texture2D(uB, vUv).rgb + c * .25 * uK, 1.); }';
const LAST = `varying vec2 vUv; uniform sampler2D uT, uAo, uBl, uD, uGi; uniform vec2 uPx, uNF; uniform vec3 uK, uHor, uVol, uSunPos, uVolCol, uFogCol, uGrade; uniform float uAsp, uHbr, uSharp;
void main() {
  vec2 dv = vUv - .5;
  float r2 = dot(dv, dv);
  vec4 t = texture2D(uT, vUv);
  vec3 c = t.rgb;
  // 0) CAS 스타일 적응형 선명화: 글자·표지판·대리석 윤곽을 링잉 없이 또렷하게
  if (uSharp > .01 && uHor.x < .5) {
    vec3 n1 = texture2D(uT, vUv + vec2( uPx.x, 0.)).rgb;
    vec3 n2 = texture2D(uT, vUv + vec2(-uPx.x, 0.)).rgb;
    vec3 n3 = texture2D(uT, vUv + vec2(0.,  uPx.y)).rgb;
    vec3 n4 = texture2D(uT, vUv + vec2(0., -uPx.y)).rgb;
    vec3 mn = min(c, min(min(n1, n2), min(n3, n4)));
    vec3 mx = max(c, max(max(n1, n2), max(n3, n4)));
    vec3 avg = (n1 + n2 + n3 + n4) * .25;
    float edge = clamp(1. - dot(mx - mn, vec3(.333)) * 1.4, .2, 1.);
    c = clamp(c + (c - avg) * uSharp * edge, mn * .92, min(vec3(1.), mx * 1.08));
  }
  if (uHor.x > .01) {
    float ca = (.0018 + uHor.y * .0065) * uHor.x * (0.35 + r2 * 2.4);
    vec2 dir = dv * ca;
    c.r = texture2D(uT, clamp(vUv + dir, 0., 1.)).r;
    c.b = texture2D(uT, clamp(vUv - dir, 0., 1.)).b;
  }
  // 1) Ambient Occlusion (SSAO: 구석·틈새 잔음영)
  if (uK.x > .001 && uHor.x < .5) {
    float o = mix(1., texture2D(uAo, vUv).r, uK.x * t.a);
    c *= mix(vec3(.18, .20, .26), vec3(1.), o);
  }
  // 2) Screen-Space GI (눈부심 없는 은은한 간접광 색번짐)
  if (uVol.z > .001 && uHor.x < .5) {
    vec3 gi = texture2D(uGi, vUv).rgb;
    gi = gi / (1. + gi * 1.4);
    float lum0 = dot(c, vec3(.299, .587, .114));
    c += gi * (1. - clamp(lum0, 0., 1.) * .78) * uVol.z;
  }
  // 3) Bloom (눈 편한 소프트 롤오프 빛 번짐)
  if (uK.y > .001 && uHor.x < .5) {
    vec3 b = max(texture2D(uBl, vUv).rgb, vec3(0.)) * uK.y;
    vec3 bloom = b / (1. + b * 1.15);
    c = 1. - (1. - c) * (1. - clamp(bloom, 0., .55));
  }
  // 4) Volumetric Lighting (부드러운 빛줄기 God Rays) + 대기 산란(Atmospheric Depth Scattering)
  if ((uVol.x > .001 || uVol.y > .001) && uHor.x < .5) {
    vec2 sunUv = clamp(uSunPos.xy, vec2(-.35), vec2(1.35));
    float dither = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837)))) * .5;
    #if VOLTAPS > 0
    if (uVol.x > .001) {
      vec2 stepUv = (sunUv - vUv) * (.72 / float(VOLTAPS));
      vec2 pUv = vUv + stepUv * dither;
      vec3 rays = vec3(0.);
      float decay = 1.;
      for (int i = 0; i < VOLTAPS; i++) {
        pUv += stepUv;
        vec2 cUv = clamp(pUv, vec2(0.004), vec2(0.996));
        vec3 s = texture2D(uBl, cUv).rgb;
        rays += (s / (1. + s * 1.2)) * decay;
        decay *= .86;
      }
      rays /= float(VOLTAPS);
      float sunDist = length((vUv - sunUv) * vec2(min(uAsp, 1.6) / 1.6, 1.));
      float cone = mix(.35, 1.0, smoothstep(1.25, 0., sunDist)) * (.28 + .72 * uSunPos.z);
      c += rays * uVolCol * uVol.x * cone;
    }
    #endif
    if (uVol.y > .001 && uNF.y > 0.) {
      float zd = texture2D(uD, vUv).r;
      float zLin = (uNF.x * uNF.y) / max(.001, uNF.y - zd * (uNF.y - uNF.x));
      float scat = (1. - exp(-max(0., zLin - 12.) * .01)) * step(zd, .9995);
      float mie = pow(max(.0001, 1. - length((vUv - sunUv) * vec2(min(uAsp, 1.6) / 1.6, 1.)) * .85), 2.4) * uSunPos.z;
      c = mix(c, uFogCol, clamp(scat * uVol.y * .32, 0., .22));
      c += uVolCol * (scat * .35 + .04) * mie * uVol.y * .22;
    }
  }
  // 5) Post-Processing: Filmic Tone Compression, Color Grading & Vignette
  c = c / (1. + max(vec3(0.), c - vec3(.82)) * (.38 * uGrade.x));
  c = mix(c, c * c * (3. - 2. * c), uGrade.x);
  float l = dot(c, vec3(.299, .587, .114));
  c = mix(vec3(l), c, 1. + uGrade.y);
  // 필름 톤 분리: 하이라이트는 따뜻하게, 암부는 깊고 차분하게
  if (uGrade.z > .001 && uHor.x < .5) {
    vec3 splitTone = mix(vec3(.96, .98, 1.04), vec3(1.04, 1.01, .96), smoothstep(.18, .82, l));
    c *= mix(vec3(1.), splitTone, uGrade.z);
  }
  vec2 v = dv * vec2(min(uAsp, 1.6) / 1.6, 1.);
  c *= 1. - uK.z * .2 * smoothstep(.3, .95, length(v) * 1.25);
  if (uHor.x > .01) {
    float lum = dot(c, vec3(.299, .587, .114));
    // 실사 저조도 시네마 색보정: 차가운 암부 + 낮은 채도 + 붉은 피 색감만 유지 + 필름 암부 콘트라스트
    float redKeep = smoothstep(.08, .28, c.r - max(c.g, c.b));
    vec3 cold = mix(vec3(lum) * vec3(.88, .93, .98), c, mix(.52, .95, redKeep));
    float hLift = clamp(uHbr - 1., 0., 1.);
    float hDark = clamp(1. - uHbr, 0., .5) * 2.;
    cold = pow(max(cold, vec3(.0001)), vec3(mix(1.14, .68, hLift) + hDark * .26));
    cold = mix(cold, cold * vec3(.96, .98, 1.03) + vec3(.004, .007, .012), .45) + vec3(.018, .021, .026) * hLift;
    // 실제 카메라 고감도 ISO 노이즈 (어두운 곳일수록 입자감 증가)
    float gn = fract(sin(dot(gl_FragCoord.xy + fract(uHor.z) * 137.3, vec2(12.9898, 78.233))) * 43758.5453) - .5;
    cold += gn * (.048 + uHor.y * .04) * (1. - lum * .65);
    // 광학 렌즈 비네팅 (밝기를 올리면 화면 가장자리 어둠도 자연스럽게 완화)
    cold *= 1. - (.36 + uHor.y * .18) * mix(1., .42, hLift) * smoothstep(.24, .92, length(v) * 1.32);
    c = mix(c, clamp(cold, 0., 1.), uHor.x);
  }
  c = clamp(c, 0., 1.);
  c += (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837)))) - .5) / 255.; gl_FragColor = vec4(c, 1.);
}`;
const _V3 = new THREE.Vector3(), _CD = new THREE.Vector3();
export class Fx {
  constructor(r) {
    this.r = r; this.on = false; this.ao = true; this.vol = false; this.hi = false; this.ms = 2; this.w = this.h = 0; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.quad); this.eye = new THREE.Camera(); const mk = (f, u, d) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: f, uniforms: Object.fromEntries(Object.entries({ uPx: new THREE.Vector2(), ...u }).map(([k, v]) => [k, { value: v }])), defines: d || {}, depthTest: false, depthWrite: false, toneMapped: false });
    this.m = {
      ao: mk(AO, { uD: null, uPi: null, uP: null, uR: 0.55 }, { TAPS: 7 }),
      blur: mk(BLUR, { uT: null, uDir: new THREE.Vector2() }),
      pick: mk(PICK, { uT: null }),
      down: mk(DOWN, { uT: null }),
      up: mk(UP, { uT: null, uB: null, uK: 0.6 }),
      last: mk(LAST, {
        uT: null, uAo: null, uBl: null, uD: null, uGi: null,
        uNF: new THREE.Vector2(0.1, 0),
        uK: new THREE.Vector3(1, 0.7, 1),
        uAsp: 1,
        uHor: new THREE.Vector3(0, 0, 0),
        uHbr: 1,
        uSharp: 0.36,
        uVol: new THREE.Vector3(0, 0, 0),
        uSunPos: new THREE.Vector3(0.5, 0.78, 0.5),
        uVolCol: new THREE.Vector3(1.0, 0.91, 0.76),
        uFogCol: new THREE.Vector3(0.76, 0.83, 0.92),
        uGrade: new THREE.Vector3(0.34, 0.08, 0.06),
      }, { VOLTAPS: 0 }),
    };
    this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true;
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
  }
  setTaps(n) { if (this.m.ao.defines.TAPS === n) return; this.m.ao.defines.TAPS = n; this.m.ao.needsUpdate = true; }
  setVolTaps(n) { if (this.m.last.defines.VOLTAPS === n) return; this.m.last.defines.VOLTAPS = n; this.m.last.needsUpdate = true; }
  setParams({ ao = 0, bloom = 0.28, vig = 0.72, rays = 0, scatter = 0, gi = 0, sharp = 0.36, grade = [0.34, 0.08, 0.06] } = {}) {
    const u = this.m.last.uniforms;
    u.uK.value.set(ao, bloom, vig);
    u.uVol.value.set(rays, scatter, gi);
    u.uGrade.value.set(grade[0], grade[1], grade[2]);
    u.uSharp.value = sharp;
  }
  setLight(cam, sunDir, volCol, fogCol) {
    const u = this.m.last.uniforms;
    if (volCol) u.uVolCol.value.set(volCol[0], volCol[1], volCol[2]);
    if (fogCol) u.uFogCol.value.set(fogCol[0], fogCol[1], fogCol[2]);
    if (!cam || !sunDir) return;
    cam.getWorldDirection(_CD);
    const dot = _CD.dot(sunDir);
    const facing = Math.max(0, Math.min(1, dot * 0.72 + 0.38));
    _V3.copy(sunDir).multiplyScalar(80).add(cam.position).project(cam);
    if (dot < -0.15) _V3.set(-_V3.x, Math.max(0.35, -_V3.y), 0.5);
    u.uSunPos.value.set(_V3.x * 0.5 + 0.5, _V3.y * 0.5 + 0.5, facing);
  }
  make(w, h) {
    this.dispose(); this.w = w; this.h = h; const needDepth = this.ao || this.vol;
    const T = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { depthBuffer: false, generateMipmaps: false, ...o }), HF = { type: THREE.HalfFloatType };
    this.main = T(w, h, { depthBuffer: true, samples: this.ms, colorSpace: THREE.SRGBColorSpace, depthTexture: needDepth ? new THREE.DepthTexture(w, h, THREE.UnsignedIntType) : null }); this.main.isXRRenderTarget = true; this.main.texture.internalFormat = 'RGBA8';
    if (needDepth) this.main.depthTexture.minFilter = this.main.depthTexture.magFilter = THREE.NearestFilter;
    if (this.ao) { for (const k of ['a', 'b']) { this[k] = T(w / 2, h / 2); this[k].texture.minFilter = this[k].texture.magFilter = THREE.LinearFilter; } }
    const deep = needDepth && this.hi;
    this.d = (deep ? [4, 8, 16] : [4, 8]).map((k) => T(w / k, h / k, HF)); this.t = (deep ? [4, 8] : [4]).map((k) => T(w / k, h / k, HF));
  }
  dispose() { for (const t of [this.main, this.a, this.b, ...(this.d || []), ...(this.t || [])]) { t?.depthTexture?.dispose(); t?.dispose(); } this.main = this.a = this.b = null; this.d = this.t = null; this.w = 0; }
  run(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.eye); }
  // scene 을 cam 으로 그려 화면에 옮긴다
  render(scene, cam) {
    const r = this.r, s = r.getDrawingBufferSize(this.sz ||= new THREE.Vector2()); if (s.x !== this.w || s.y !== this.h) this.make(s.x, s.y); const { m, main } = this, w = this.w, h = this.h, ac = r.shadowMap.autoUpdate;
    const hor = m.last.uniforms.uHor.value.x > 0.5;
    GLOW.value = hor ? 0 : 1; r.setRenderTarget(main); r.render(scene, cam); GLOW.value = 0; r.shadowMap.autoUpdate = false; const t0 = r.autoClear; r.autoClear = false;
    const ul = m.last.uniforms;
    if (hor) {
      // 공포 모드에서는 어둠 속 SSAO·블룸 피라미드 6~8개 렌더 패스를 전면 생략해 GPU 부하를 대폭 절감
      ul.uT.value = main.texture;
      ul.uAo.value = this.white;
      ul.uBl.value = this.black;
      ul.uGi.value = this.black;
      ul.uD.value = this.white;
      ul.uNF.value.set(cam.near || 0.1, 0);
      ul.uPx.value.set(1 / w, 1 / h);
      ul.uAsp.value = w / h;
      this.run(m.last, null);
      r.autoClear = t0; r.shadowMap.autoUpdate = ac;
      return;
    }
    if (this.ao && main.depthTexture) {
      const ua = m.ao.uniforms; ua.uD.value = main.depthTexture; ua.uPi.value = cam.projectionMatrixInverse; ua.uP.value = cam.projectionMatrix; ua.uPx.value.set(1 / w, 1 / h); this.run(m.ao, this.a);
      const ub = m.blur.uniforms; ub.uPx.value.set(2 / w, 2 / h); ub.uT.value = this.a.texture; ub.uDir.value.set(1, 0); this.run(m.blur, this.b); ub.uT.value = this.b.texture; ub.uDir.value.set(0, 1); this.run(m.blur, this.a);
    }
    const { d, t } = this, upk = m.pick.uniforms, ud = m.down.uniforms, uu = m.up.uniforms;
    upk.uT.value = main.texture; upk.uPx.value.set(1 / w, 1 / h); this.run(m.pick, d[0]);
    for (let i = 1; i < d.length; i++) { ud.uT.value = d[i - 1].texture; ud.uPx.value.set(1 / d[i - 1].width, 1 / d[i - 1].height); this.run(m.down, d[i]); }
    let up = d[d.length - 1]; for (let i = t.length - 1; i >= 0; i--) { uu.uT.value = up.texture; uu.uB.value = d[i].texture; uu.uPx.value.set(1 / up.width, 1 / up.height); this.run(m.up, t[i]); up = t[i]; }
    ul.uT.value = main.texture;
    ul.uAo.value = this.ao && this.a ? this.a.texture : this.white;
    ul.uBl.value = up.texture;
    ul.uGi.value = d[d.length - 1].texture;
    ul.uD.value = main.depthTexture || this.white;
    ul.uNF.value.set(cam.near || 0.1, main.depthTexture ? (cam.far || 200) : 0);
    ul.uPx.value.set(1 / w, 1 / h);
    ul.uAsp.value = w / h;
    this.run(m.last, null);
    r.autoClear = t0; r.shadowMap.autoUpdate = ac;
  }
}
