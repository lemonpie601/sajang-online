// 그림을 더 진짜처럼 보이게 하는 그래픽 파이프라인:
// Shadow Mapping → PBR → GI(간접광) → SSR(바닥 반사) → Post-Processing(Tone Mapping, Bloom, 색보정) → SSAO / Volumetric(빛줄기·대기 산란).
// 설정의 '필터'(off / low / mid / high)에 따라 단계별로 적용하고, 느려지면 ease() 가 무거운 단계부터 자동으로 낮춘다.
import * as THREE from 'three';
import { createMirrors } from './world/mirror.js';
import { Shade } from './world/shade.js';
import { LF, MODE } from './world/materials.js';
import { createFalls } from './falls.js';
import { Fx } from './fx.js';
import { kst } from './time.js';

const MIRROR = { lite: { max: 200, k: 0.32, gap: 180, ms: 0, far: 13 }, low: { max: 240, k: 0.42, gap: 140, ms: 0, far: 15 }, mid: { max: 384, k: 0.55, gap: 95, ms: 0, far: 19 }, high: { max: 640, k: 0.8, gap: 32, ms: 0, far: 28 } }, FALLS = { lite: 4, low: 6, mid: 8, high: 20 };
const ORDER = ['off', 'low', 'mid', 'high'];
const FILTERS = {
  off:  { fx: false, ao: false, aoTaps: 4, aoK: 0,    bloom: 0,    vig: 0,    vol: false, volTaps: 0, rays: 0,    scatter: 0,    giScreen: 0,    giWorld: 0,    sharp: 0,    reflect: false, reflWide: 256, reflGap: 90, shade: false, shadowSize: 512,  pbrEnv: 0.92, fallsMul: 0.45, exposure: 0.97, fog: 0 },
  low:  { fx: true,  ao: false, aoTaps: 4, aoK: 0,    bloom: 0.18, vig: 0.45, vol: false, volTaps: 0, rays: 0,    scatter: 0.08, giScreen: 0.04, giWorld: 0.34, sharp: 0.30, reflect: false, reflWide: 256, reflGap: 90, shade: true,  shadowSize: 1024, pbrEnv: 1.12, fallsMul: 0.85, exposure: 0.98, fog: 0 },
  mid:  { fx: true,  ao: true,  aoTaps: 4, aoK: 0.82, bloom: 0.28, vig: 0.72, vol: true,  volTaps: 5, rays: 0.15, scatter: 0.14, giScreen: 0.08, giWorld: 0.46, sharp: 0.42, reflect: true,  reflWide: 256, reflGap: 120, shade: true,  shadowSize: 1024, pbrEnv: 1.22, fallsMul: 1.0,  exposure: 0.98, fog: 0.18 },
  high: { fx: true,  ao: true,  aoTaps: 6, aoK: 1.05, bloom: 0.38, vig: 0.88, vol: true,  volTaps: 8, rays: 0.24, scatter: 0.24, giScreen: 0.13, giWorld: 0.66, sharp: 0.48, reflect: true,  reflWide: 384, reflGap: 55,  shade: true,  shadowSize: 2048, pbrEnv: 1.36, fallsMul: 1.4,  exposure: 0.99, fog: 0.32 },
};
const GRADES = {
  off:  [0, 0, 0],
  low:  [0.22, 0.06, 0.04],
  mid:  [0.34, 0.10, 0.07],
  high: [0.42, 0.14, 0.10],
};
const VOL_PAL = {
  day:   { ray: [1.00, 0.90, 0.74], fog: [0.82, 0.87, 0.94], sceneFog: '#cfd8e4' },
  dusk:  { ray: [1.00, 0.68, 0.44], fog: [0.74, 0.56, 0.48], sceneFog: '#a87d6d' },
  night: { ray: [0.58, 0.72, 1.00], fog: [0.10, 0.14, 0.24], sceneFog: '#111726' },
};

export function createGfx(host) {
  const { renderer, scene, camera, settings, light, me, people, npcs, reflect, space, isHorror } = host, mirrors = createMirrors(host), shade = renderer && new Shade(renderer), falls = createFalls(scene), fx = renderer && new Fx(renderer), touch = matchMedia('(pointer: coarse)').matches, sunDir = new THREE.Vector3(); let fl = null, look = 0, shadeSkip = 0, busyFrame = false, curPh = 'day'; if (shade) shade.touch = touch;
  const pickFilter = () => {
    const raw = ORDER.includes(settings.filter) ? settings.filter : (settings.real === false ? 'off' : touch ? 'low' : 'mid');
    const idx = Math.max(0, ORDER.indexOf(raw) - (settings.ease || 0));
    return ORDER[idx];
  };
  const spec = () => FILTERS[pickFilter()];
  const real = () => settings.real !== false && pickFilter() !== 'off';
  const level = () => ORDER.indexOf(pickFilter());
  // 사람 그림자. 1인칭에서도 내 발밑의 그림자는 보인다
  const who = []; function cast(dt) {
    who.length = 0; if (!fl) return; const sp = spec();
    if (real() && !fl.F.roof && !isHorror?.() && sp.fallsMul > 0) {
      const maxD2 = touch ? 169 : 225;
      const add = (b, y) => { if (y < 1e6) { const d = b.root.position.distanceToSquared(camera.position); if (d < maxD2) who.push({ b, y, d }); } }; if (me.actor?.img && !me.disguise) add(me.actor, me.air ? Math.min(me.gy ?? 0, me.pos.y) : me.seat ? Infinity : me.pos.y);
      for (const e of people.values()) if (e.actor?.root.visible && e.f === me.f && e.s == null) add(e.actor, e.actor.shadow.position.y - 0.012); for (const n of npcs.list) if (n.ok && n.b.img) add(n.b, n.b.shadow.position.y - 0.012); who.sort((a, b) => a.d - b.d); const cap = Math.round(FALLS[settings.quality] * sp.fallsMul * (touch ? 0.65 : 1)); who.length = Math.min(who.length, Math.max(2, cap));
    }
    sunDir.copy(shade?.sun?.dir || host.light.sun.position).normalize();
    falls.update(dt, who, fl.lightmap, (x, z) => fl.f === '1F' && z > fl.d / 2, sunDir);
  }
  return {
    mirrors, shade, falls, fx,
    get level() { return level(); }, get filter() { return pickFilter(); }, get shadowSize() { return spec().shadowSize; }, get busy() { return !!shade?.job; },
    apply() {
      const name = pickFilter(), sp = FILTERS[name], q = settings.quality, ease = settings.ease || 0, mq = ease >= 2 ? 'lite' : ease === 1 && q === 'high' ? 'mid' : ease === 1 && q === 'mid' ? 'low' : q;
      const mOpt = MIRROR[mq];
      mirrors.set({ ...mOpt, max: touch ? Math.min(mOpt.max, 256) : mOpt.max, gap: touch ? Math.max(mOpt.gap, 160) : mOpt.gap, off: settings.mirror === false });
      if (renderer) renderer.toneMappingExposure = sp.exposure;
      const horrorOn = !!isHorror?.();
      LF.uGi.value = horrorOn ? sp.giWorld * 0.14 : sp.giWorld;
      if (shade) shade.on = real() && sp.shade && !horrorOn;
      if (reflect) {
        // 모바일에서는 '높음' 필터에서만 평면 바닥 반사(장면 2회 렌더)를 켜고, '보통'까지는 PBR 환경 반사로 60fps 매끄럽게 유지
        const allowRefl = !MODE.lite && sp.reflect && settings.real !== false && !horrorOn && (!touch || name === 'high');
        reflect.wide = touch ? 192 : sp.reflWide;
        reflect.gap = touch ? 160 : sp.reflGap;
        reflect.idleGap = touch ? 520 : 420;
        reflect.on = allowRefl;
      }
      if (fx) {
        // 모바일 '가벼움'은 네이티브 MSAA + 512px PBR + GI + 동적 그림자로 선명하게 유지하면서 FBO 후처리를 생략해 발열을 대폭 절감
        const on = sp.fx && (!touch || name !== 'low');
        const ao = on && sp.ao;
        const vol = on && sp.vol;
        const hi = name === 'high';
        const ms = on && !touch && q !== 'lite' ? (hi ? 4 : 2) : 0;
        const aoTaps = touch ? Math.min(hi ? 5 : 4, sp.aoTaps) : sp.aoTaps;
        const volTaps = vol ? (touch ? Math.min(hi ? 5 : 4, sp.volTaps) : sp.volTaps) : 0;
        fx.setTaps(aoTaps);
        fx.setVolTaps(volTaps);
        fx.setParams({ ao: ao ? sp.aoK : 0, bloom: sp.bloom, vig: sp.vig, rays: vol ? sp.rays : 0, scatter: vol ? sp.scatter : 0, gi: sp.giScreen, sharp: sp.sharp, grade: GRADES[name] });
        if (!on || ao !== fx.ao || vol !== fx.vol || hi !== fx.hi || ms !== fx.ms) fx.dispose();
        fx.on = on; fx.ao = ao; fx.vol = vol; fx.hi = hi; fx.ms = ms;
      }
    },
    prep(f) { reflect?.prep(f); },
    floor(f, cars) { fl = f; mirrors.floor(fl, cars); },
    // 층을 옮기거나 시간대가 바뀔 때: 그림자(Shade)·PBR 반사·GI 간접광·대기 안개(Volumetric Fog) 동기화
    dress(ph, horrorOn = false) {
      curPh = ph === 'dusk' || ph === 'night' ? ph : 'day';
      const sp = spec();
      LF.uGi.value = horrorOn ? sp.giWorld * 0.14 : sp.giWorld;
      if (!horrorOn && scene.fog) {
        const roof = !!fl?.F?.roof;
        if (sp.fog > 0) {
          const pal = VOL_PAL[curPh] || VOL_PAL.day;
          scene.fog.color.set(pal.sceneFog);
          scene.fog.near = roof ? 28 : 26;
          scene.fog.far = (roof ? 175 : 135) / (0.75 + sp.fog * 0.45);
        } else {
          scene.fog.color.set('#ffffff');
          scene.fog.near = 400;
          scene.fog.far = 900;
        }
      }
      if (!horrorOn && !MODE.lite && scene.environment) {
        scene.environmentIntensity *= sp.pbrEnv;
      }
      if (!shade || !fl) return;
      shade.on = real() && sp.shade && !horrorOn;
      if (reflect) reflect.on = !MODE.lite && sp.reflect && settings.real !== false && !horrorOn && (!touch || pickFilter() === 'high');
      if (horrorOn) return;
      const k = kst();
      shade.floor(fl, ph, k.h + k.m / 60);
      if (shade.on && !fl.F.roof && !horrorOn) {
        const day = ph === 'day';
        light.lampGain *= day ? 0.82 : 0.88;
        light.sun.intensity *= 0.72;
        scene.environmentIntensity *= day ? 0.86 : 0.92;
      }
    },
    tick(dt) { const hor = !!isHorror?.(); const ranMirror = !!mirrors.tick(dt); let ranShade = false; if (!hor && shade?.job && !ranMirror) { const mod = touch ? 3 : !MODE.fine ? 2 : 1; if (mod === 1 || (++shadeSkip % mod) === 0) ranShade = !!shade.tick(1); } busyFrame = ranMirror || ranShade; if (!hor && reflect && --look < 0) { look = 8; reflect.look(camera, space()); } },
    before(dt) { if (light) cast(dt); }, // 3D를 못 켜는 브라우저에는 빛이 없다
    draw() {
      if (!isHorror?.()) reflect.render(camera, busyFrame);
      if (fx?.on) {
        const pal = VOL_PAL[curPh] || VOL_PAL.day;
        sunDir.copy(shade?.sun?.dir || light.sun.position).normalize();
        fx.setLight(camera, sunDir, pal.ray, pal.fog);
        fx.render(scene, camera);
      } else {
        renderer.render(scene, camera);
      }
    },
    // 느릴 때 무거운 필터 단계부터 자동으로 한 칸씩 낮춘다
    ease() { if (level() <= 0) return false; settings.ease = (settings.ease || 0) + 1; this.apply(); return true; },
    lend: (x) => shade?.lend(x),
  };
}
