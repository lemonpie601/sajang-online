// 그림을 더 진짜처럼 보이게 하는 것들을 한데 모은다: 거울, 부드러운 그늘과 햇빛, 사람 그림자, 바닥 반사, 빛 번짐. 화질마다 무엇을 얼마나 할지도 여기서만 정한다.
// 거울은 늘 비친다. 나머지는 설정의 '실감 그래픽'(settings.real)을 따른다. 느려지면 ease() 가 무거운 것부터 하나씩 끈다.
import * as THREE from 'three';
import { createMirrors } from './world/mirror.js';
import { Shade } from './world/shade.js';
import { MODE } from './world/materials.js';
import { createFalls } from './falls.js';
import { Fx } from './fx.js';
import { kst } from './time.js';

const MIRROR = { lite: { max: 224, k: 0.35, gap: 140, ms: 0, far: 14 }, low: { max: 256, k: 0.45, gap: 110, ms: 0, far: 16 }, mid: { max: 384, k: 0.55, gap: 80, ms: 0, far: 20 }, high: { max: 640, k: 0.8, gap: 28, ms: 0, far: 30 } }, FALLS = { lite: 4, low: 8, mid: 12, high: 30 };
export function createGfx(host) {
  const { renderer, scene, camera, settings, light, me, people, npcs, reflect, space } = host, mirrors = createMirrors(host), shade = renderer && new Shade(renderer), falls = createFalls(scene), fx = renderer && new Fx(renderer), touch = matchMedia('(pointer: coarse)').matches, sunDir = new THREE.Vector3(); let fl = null, look = 0, shadeSkip = 0, busyFrame = false; if (shade) shade.touch = touch;
  const real = () => !!settings.real;
  // 화면 전체에 드는 효과. 2 전부, 1 빛 번짐과 색만, 0 없음. 폰과 낮은 화질에서는 쓰지 않는다
  const level = () => (real() && !touch && (settings.quality === 'mid' || settings.quality === 'high') ? Math.max(0, 2 - (settings.ease || 0)) : 0);
  // 사람 그림자. 1인칭에서도 내 발밑의 그림자는 보인다
  const who = []; function cast(dt) {
    who.length = 0; if (!fl) return; if (real() && !fl.F.roof) {
      const add = (b, y) => { if (y < 1e6) who.push({ b, y, d: b.root.position.distanceToSquared(camera.position) }); }; if (me.actor?.img && !me.disguise) add(me.actor, me.air ? Math.min(me.gy ?? 0, me.pos.y) : me.seat ? Infinity : me.pos.y);
      for (const e of people.values()) if (e.actor?.root.visible && e.f === me.f && e.s == null) add(e.actor, e.actor.shadow.position.y - 0.012); for (const n of npcs.list) if (n.ok && n.b.img) add(n.b, n.b.shadow.position.y - 0.012); who.sort((a, b) => a.d - b.d); who.length = Math.min(who.length, FALLS[settings.quality]);
    }
    sunDir.copy(host.light.sun.position).normalize();
    falls.update(dt, who, fl.lightmap, (x, z) => fl.f === '1F' && z > fl.d / 2, sunDir);
  }
  return {
    mirrors, shade, falls, fx,
    get level() { return level(); }, get busy() { return !!shade?.job; },
    apply() {
      const n = level(), q = settings.quality, ease = settings.ease || 0, mq = ease >= 2 ? 'lite' : ease === 1 && q === 'high' ? 'mid' : ease === 1 && q === 'mid' ? 'low' : q;
      mirrors.set({ ...MIRROR[mq], off: settings.mirror === false });
      if (shade) shade.on = real();
      if (reflect) { reflect.wide = q === 'high' ? 560 : 320; reflect.gap = q === 'high' ? 24 : 80; reflect.on = q === 'high' && ease < 2 && real(); }
      if (fx) { const on = n > 0 && (q === 'high' || ease === 0), ao = q === 'high' && n > 1, ms = q === 'high' ? 4 : 0; fx.setTaps(q === 'high' ? 7 : 5); if (!on || ao !== fx.ao || ms !== fx.ms) fx.dispose(); fx.on = on; fx.ao = ao; fx.ms = ms; }
    },
    prep(f) { reflect?.prep(f); },
    floor(f, cars) { fl = f; mirrors.floor(fl, cars); },
    // 층을 옮기거나 시간대가 바뀔 때. 그늘을 이 층과 이 시각에 맞춘다. 햇빛과 그늘이 살도록 고르게 깔린 빛은 조금 낮춘다
    dress(ph) { if (!shade || !fl) return; shade.on = real(); const k = kst(); shade.floor(fl, ph, k.h + k.m / 60); if (real() && !fl.F.roof) { const day = ph === 'day'; light.lampGain *= day ? 0.82 : 0.88; light.sun.intensity *= 0.72; scene.environmentIntensity *= day ? 0.86 : 0.92; } },
    tick(dt) { const ranMirror = !!mirrors.tick(dt); let ranShade = false; if (shade?.job && !ranMirror) { const pace = !MODE.fine && shade.job.q.worn; if (!pace || (++shadeSkip & 1) === 0) ranShade = !!shade.tick(1); } busyFrame = ranMirror || ranShade; if (reflect && --look < 0) { look = 8; reflect.look(camera, space()); } },
    before(dt) { if (light) cast(dt); }, // 3D를 못 켜는 브라우저에는 빛이 없다
    draw() { reflect.render(camera, busyFrame); if (fx?.on) fx.render(scene, camera); else renderer.render(scene, camera); },
    // 느릴 때 무거운 것부터 하나 끈다. 껐으면 참
    ease() { if (!level()) return false; settings.ease = (settings.ease || 0) + 1; this.apply(); return true; },
    lend: (x) => shade?.lend(x),
  };
}
