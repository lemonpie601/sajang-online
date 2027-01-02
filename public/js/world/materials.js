// 재질 창고. 이름은 '종류' 또는 '종류:#색'. 색은 꼭짓점 색으로 들어가서 같은 종류끼리는 한 번에 그려진다.
import * as THREE from 'three';
import { TEX, LEAF, makeCanvas, TEX_OPT } from './textures.js';

// tex: textures.js 의 그림, r 거칠기, m 금속성, n 요철 세기, env 반사 세기
const KINDS = {
  // 바닥
  marble: { tex: 'marble', r: 1, env: 1.05 }, marbleDark: { tex: 'marbleDark', r: 1, env: 1.7 }, marbleGreen: { tex: 'marbleGreen', r: 1, env: 1.6 }, terrazzo: { tex: 'terrazzo', r: 0.35 },
  tileWhite: { tex: 'tileWhite', r: 1 }, tileWall: { tex: 'tileWall', r: 1 }, tileGreen: { tex: 'tileGreen', r: 1, env: 1.7 }, tileBlack: { tex: 'tileBlack', r: 1, env: 1.4 }, tileGrey: { tex: 'tileGrey', r: 1 }, tileCheck: { tex: 'tileCheck', r: 0.3 }, raised: { tex: 'raised', r: 1 },
  wood: { tex: 'wood', r: 1 }, woodDark: { tex: 'woodDark', r: 1, env: 1.4 }, deck: { tex: 'deck', r: 1 },
  carpetGrey: { tex: 'carpetGrey', r: 1, env: 0.4 }, carpetNavy: { tex: 'carpetNavy', r: 1, env: 0.4 }, carpetWine: { tex: 'carpetWine', r: 1, env: 0.4 }, carpetGreen: { tex: 'carpetGreen', r: 1, env: 0.4 }, carpetWarm: { tex: 'carpetWarm', r: 1, env: 0.4 }, carpetEmerald: { tex: 'carpetEmerald', r: 1, env: 0.4 }, carpetOlive: { tex: 'carpetOlive', r: 1, env: 0.4 }, carpetTeal: { tex: 'carpetTeal', r: 1, env: 0.4 }, carpetSlate: { tex: 'carpetSlate', r: 1, env: 0.4 },
  concrete: { tex: 'concrete', r: 1 }, concreteFloor: { tex: 'concreteFloor', r: 1 }, epoxy: { tex: 'epoxy', r: 1 }, asphalt: { tex: 'asphalt', r: 1 }, pavement: { tex: 'pavement', r: 1 }, grass: { tex: 'grass', r: 1, env: 0.4 }, brick: { tex: 'brick', r: 1 },
  ceil: { tex: 'ceilGrid', r: 1, env: 0.6 },
  // 색을 입히는 것들 (흰 바탕 그림)
  plaster: { tex: 'plaster', r: 1, env: 0.6, n: 0.26 },   // 벽
  paint: { r: 0.55 },        // 무광 도장, 라미네이트
  gloss: { r: 0.16, env: 1.1 },   // 유광 도장, 도기, 코팅
  plastic: { r: 0.42 },
  metal: { tex: 'brushed', r: 0.4, m: 1, env: 1.3 },  // 브러시드 금속
  chrome: { r: 0.08, m: 1, env: 1.3 },
  fabric: { tex: 'weave', r: 1, env: 0.4 },
  leather: { tex: 'leather', r: 0.88, env: 1.5 },
  timber: { tex: 'woodGrain', r: 0.5, env: 1.25 },   // 가구용 나무. 예: timber:#2f2f32
  paper: { r: 0.9, env: 0.5 },
  rubber: { r: 0.85, env: 0.4 },
  soil: { tex: 'concrete', r: 1, env: 0.3 },
  mirror: { r: 0.03, m: 1, env: 1.5 },
  // 스스로 빛나는 것
  glow: { glow: 1 }, glowSoft: { glow: 0.55 },
  bulb: { glow: 1 }, bulbSoft: { glow: 0.55 },   // 방 스위치로 켜고 끄는 전등 (building.js 의 setLight)
  // 비치는 것
  glass: { glass: 0.1 }, glassDark: { glass: 0.5 }, frost: { glass: 0.72 },
  // 잎
  stem: { thin: 1, r: 0.55 }, leafBig: { leaf: 1 }, leafBush: { leaf: 1 }, leafTree: { leaf: 1 }, leafGrass: { leaf: 1 }, leafFlower: { leaf: 1 },
};
// rgb = 전등 빛의 제곱근, a = 주변광 배율(불 끈 방은 낮다).
// 층마다 미리 계산한 '조명 지도'. 위에서 본 평면에 전등 빛을 벽에 막히게 칠해 두고, 모든 재질이 제 자리의 빛을 읽는다.
// 빛 번짐을 그릴 때만 1. 스스로 빛나는 재질이 투명도 자리에 제 밝기를 적는다 (fx.js)
export const GLOW = { value: 0 };
const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
export const LF = { uLF: { value: blank }, uLFr: { value: new THREE.Vector4(0, 0, 1, 1) }, uLFk: { value: 1 }, uLFh: { value: 3 }, uGi: { value: 0 }, uSunD: { value: blank }, uSunM: { value: new THREE.Matrix4() }, uSunC: { value: new THREE.Vector3() }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uFl: { value: blank }, uFlB: { value: new THREE.Vector4(0, 0, 1, 1) }, uFlK: { value: 0 }, uNear: { value: new THREE.Vector4() } }; // uNear: 3인칭에서 보는 사람의 가슴 자리와 켬(w)
Object.defineProperty(LF, 'none', { value: blank });
// 창으로 드는 햇빛이 이 자리에 닿는 만큼 (world/shade.js). 여러 군데를 재서 가장자리를 부드럽게 한다
export const SUN = `uniform sampler2D uSunD; uniform mat4 uSunM; uniform vec3 uSunC; uniform vec3 uSunV;
float sunAt(vec3 w) { vec3 p = (uSunM * vec4(w, 1.)).xyz * .5 + .5; if (p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1. || p.z > 1.) return 0.; p.z -= .0016; float t = 1. / float(textureSize(uSunD, 0).x), s = 0., a = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837))));
  for (int i = 0; i < SUNTAPS; i++) { float r = sqrt((float(i) + .5) / float(SUNTAPS)) * SUNBLUR * t, q = a + float(i) * 2.39996; s += step(p.z, textureLod(uSunD, p.xy + r * vec2(cos(q), sin(q)), 0.).r); } return s / float(SUNTAPS); }
`, sunTaps = () => (MODE.lite ? '#define SUNTAPS 2\n#define SUNBLUR 1.1\n' : MODE.fine ? '#define SUNTAPS 7\n#define SUNBLUR 3.4\n' : '#define SUNTAPS 2\n#define SUNBLUR 2.0\n');
export function patchLight(m, even, floor) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, LF); s.vertexShader = 'varying vec3 vWp; varying vec3 vWn;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.)).xyz; vWn = normalize(mat3(modelMatrix) * objectNormal);');
    let f = (floor ? '' : sunTaps() + SUN + 'uniform sampler2D uFl; uniform vec4 uFlB; uniform float uFlK;\n') + 'varying vec3 vWp; varying vec3 vWn; uniform sampler2D uLF; uniform vec4 uLFr; uniform float uLFk; uniform float uLFh; uniform float uGi;\n' + s.fragmentShader;
    // 잎은 카메라를 막지 않아서, 카메라와 캐릭터 사이에 낀 잎만 점점이 비워 캐릭터가 보이게 한다
    if (even) f = 'uniform vec4 uNear;\n' + f.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
    if (uNear.w > 0.) { vec3 ab = uNear.xyz - cameraPosition; float nt = clamp(dot(vWp - cameraPosition, ab) / max(dot(ab, ab), .01), 0., .8), nd = distance(vWp, cameraPosition + ab * nt); if (nd < .95 && fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837)))) >= smoothstep(.6, .95, nd)) discard; }`);
    f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    { vec3 wn = vWn; vec2 q = (vWp.xz + wn.xz * 0.28 - uLFr.xy) / uLFr.zw; vec4 lf = texture2D(uLF, q); vec3 L = lf.rgb * lf.rgb; reflectedLight.directDiffuse *= lf.a; reflectedLight.directSpecular *= lf.a; reflectedLight.indirectDiffuse *= lf.a; reflectedLight.indirectSpecular *= lf.a; float up = clamp(vWp.y / uLFh, 0., 1.2); float side = 0.62 + 0.38 * wn.y; if (wn.y < -0.5) side = 0.95 * min(up, 1.); reflectedLight.indirectDiffuse += L * uLFk * side * mix(0.78, 1.12, up) * BRDF_Lambert(diffuseColor.rgb);
      ${floor ? 'if (uGi > 0.) reflectedLight.indirectDiffuse += L * uLFk * 0.24 * uGi * BRDF_Lambert(diffuseColor.rgb);' : 'if (uGi > 0.) { float bUp = smoothstep(-.6, .85, -wn.y); float wSide = 1. - abs(wn.y); vec3 giCol = L * uLFk * (0.2 + 0.32 * bUp) + uSunC * (0.042 + 0.055 * wSide + 0.075 * bUp) * mix(1., 0.35, clamp(vWp.y / max(uLFh, 1.), 0., 1.)); reflectedLight.indirectDiffuse += giCol * uGi * BRDF_Lambert(diffuseColor.rgb); }\n      if (uFlK > 0. && vWp.y > -.05) { vec2 fq = (vWp.xz + wn.xz * .1 - uFlB.xy) / uFlB.zw; float fo = .2 + .8 * smoothstep(.02, .8, textureLod(uFl, vec2(fq.x, 1. - fq.y), 1.).r); fo = mix(1., fo, wn.y > .8 ? smoothstep(.1, .05, vWp.y) : smoothstep(1.1, 0., vWp.y) * .8); reflectedLight.indirectDiffuse *= fo; reflectedLight.directDiffuse *= mix(1., fo, .6); reflectedLight.indirectSpecular *= mix(1., fo, .5); }\n      float sd = dot(wn, uSunV); if (uSunC.x > 0. && sd > 0.) reflectedLight.directDiffuse += sunAt(vWp + wn * .02) * smoothstep(0., .12, sd) * sd * uSunC * BRDF_Lambert(diffuseColor.rgb);'} }`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => (floor ? 'lfg' : even ? 'lfe' : 'lf'); return m;
}
// 저사양에는 비침이 없어서 거울이 회색 판으로 보인다. 방이 흐릿하게 비친 듯한 작은 그림을 대신 쓴다
const sheen = () => {
  const n = 128, c = makeCanvas(n), g = c.getContext('2d'), v = g.createLinearGradient(0, 0, 0, n); for (const [a, k] of [[0, '#f2f5f6'], [0.22, '#d5dbde'], [0.6, '#b9c1c5'], [0.62, '#8e979b'], [1, '#7b8488']]) v.addColorStop(a, k); g.fillStyle = v; g.fillRect(0, 0, n, n);
  for (const [x, w, a] of [[20, 15, 0.34], [42, 5, 0.26], [88, 9, 0.2]]) for (const o of [-n, 0, n]) { g.fillStyle = `rgba(255,255,255,${a})`; g.beginPath(); g.moveTo(x + o + 34, 0); g.lineTo(x + o + 34 + w, 0); g.lineTo(x + o - 34 + w, n); g.lineTo(x + o - 34, n); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return { map: t };
};
const texCache = new Map(), matCache = new Map();
const tex = (name, leaf) => { const k = name; if (!texCache.has(k)) { TEX_OPT.size = MODE.lite ? 256 : 512; TEX_OPT.lite = MODE.lite; texCache.set(k, (leaf ? LEAF : TEX)[name]()); } return texCache.get(k); };

export const parseMat = (name) => { const i = name.indexOf(':'); return i < 0 ? [name, null] : [name.slice(0, i), name.slice(i + 1)]; };
// 그래픽 장치가 없거나 약한 컴퓨터용. 요철과 반사를 빼고 가장 단순한 재질로 그린다. 방을 짓기 전에 정해야 한다.
export const MODE = { lite: false, fine: false };
export function material(kind) {
  if (matCache.has(kind)) return matCache.get(kind);
  const s = KINDS[kind]; if (!s) throw new Error('없는 재질: ' + kind); let m;
  if (s.glow) { m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); m.userData.glow = s.glow; m.onBeforeCompile = (q) => { q.uniforms.uGlow = GLOW; q.fragmentShader = 'uniform float uGlow;\n' + q.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = 1. - uGlow;'); }; m.customProgramCacheKey = () => 'glow'; }
  else if (MODE.lite) {
    const t = s.leaf ? tex(kind, true) : s.tex ? tex(s.tex) : kind === 'mirror' ? sheen() : {}, o = { vertexColors: true, map: t.map || null };
    if (s.leaf) { o.alphaTest = 0.45; o.side = THREE.DoubleSide; } if (s.glass) { o.transparent = true; o.opacity = s.glass; o.depthWrite = false; o.side = THREE.DoubleSide; }
    m = new THREE.MeshLambertMaterial(o); if (!s.glass || kind === 'frost') patchLight(m, Boolean(s.leaf)); if (s.leaf) m.userData.even = true;
  }
  else if (s.leaf) { const t = tex(kind, true); m = MODE.fine ? new THREE.MeshStandardMaterial({ map: t.map, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.5 }) : new THREE.MeshLambertMaterial({ map: t.map, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide }); m.userData.even = true; patchLight(m, true); }
  else if (s.glass) { m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: s.glass, roughness: kind === 'frost' ? 0.6 : 0.04, metalness: 0, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide }); }
  else if (!MODE.fine && (kind === 'paper' || kind === 'rubber' || kind === 'soil' || kind === 'ceil')) {
    const t = s.tex ? tex(s.tex) : {};
    m = new THREE.MeshLambertMaterial({ vertexColors: true, map: t.map || null }); patchLight(m, false);
  }
  else {
    const t = s.tex ? tex(s.tex) : {};
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: s.r, metalness: s.m || 0, envMapIntensity: s.env ?? 0.85, ...t }); if (t.normalMap && s.n) m.normalScale.setScalar(s.n); patchLight(m, Boolean(s.thin));
  }
  m.name = kind; matCache.set(kind, m); return m;
}
// 저사양에서는 그림 없는 재질(유광, 플라스틱, 크롬, 종이, 고무)이 모두 똑같이 그려진다. 한 덩어리로 묶어 그리는 횟수를 줄인다
// 손잡이처럼 작은 금속과 화분 흙도 결이 안 보이니 같이 묶는다. 돌려주는 수는 원래 그림의 평균 밝기
export const drawKind = (kind, r) => { const s = KINDS[kind]; if (kind === 'glowSoft') return ['glow', s.glow]; if (!s || s.leaf || s.glass || s.glow || kind === 'mirror' || kind === 'paint') return [kind, 1]; if (!s.tex) return ['paint', 1]; return kind === 'metal' && r < 0.5 ? ['paint', 0.889] : kind === 'soil' ? ['paint', 0.374] : [kind, 1]; };
export const isGlass = (kind) => Boolean(KINDS[kind]?.glass);
export const isGlow = (kind) => Boolean(KINDS[kind]?.glow);
export const allMaterials = () => matCache.values();
export const KIND_NAMES = Object.keys(KINDS);
