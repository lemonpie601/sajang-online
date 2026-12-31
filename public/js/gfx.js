// 그림을 더 진짜처럼 보이게 하는 것들을 한데 모은다. 화질마다 무엇을 얼마나 할지도 여기서만 정한다.
import { createMirrors } from './world/mirror.js';

const MIRROR = { lite: { max: 384, k: 0.5, gap: 90, ms: 0 }, low: { max: 512, k: 0.7, gap: 40, ms: 0 }, mid: { max: 1024, k: 1, gap: 0, ms: 4 }, high: { max: 1280, k: 1, gap: 0, ms: 4 } };
export function createGfx(host) {
  const mirrors = createMirrors(host);
  return {
    mirrors,
    apply() { mirrors.set(MIRROR[host.settings.quality]); },
    floor(fl, cars) { mirrors.floor(fl, cars); },
    tick(dt) { mirrors.tick(dt); },
  };
}
