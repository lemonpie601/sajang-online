// 가리키는 데: 누르지 않고 움직일 때의 자리까지 알아야 하는 구경거리가 쓴다. enter 에서 listen(), leave 에서 stop()
import { THREE } from './kit.js';
const ray = new THREE.Raycaster(), inv = new THREE.Matrix4(), N = new THREE.Vector3(), UP = [0, 1, 0];
export function pointer(H) {
  const P = {
    x: 0, y: 0, touch: false, moved: false, o: new THREE.Vector3(), d: new THREE.Vector3(0, -1, 0),
    see(e) { P.x = e.clientX; P.y = e.clientY; P.touch = e.pointerType !== 'mouse'; P.moved = true; },
    listen() { P.stop(); P.moved = false; for (const n of ['pointermove', 'pointerdown', 'pointerup']) addEventListener(n, P.see, true); },
    stop() { for (const n of ['pointermove', 'pointerdown', 'pointerup']) removeEventListener(n, P.see, true); },
    // 화면의 (dx, dy)px 옆을 지나는 빛을 이 구경거리의 좌표로
    aim(dx = 0, dy = 0) { const cam = H.c.G.state.camera; cam.updateMatrixWorld(); H.root.updateMatrixWorld(true); ray.setFromCamera({ x: (P.x + dx) / innerWidth * 2 - 1, y: 1 - (P.y + dy) / innerHeight * 2 }, cam); inv.copy(H.root.matrixWorld).invert(); P.o.copy(ray.ray.origin).applyMatrix4(inv); P.d.copy(ray.ray.direction).transformDirection(inv); return P; },
    // 점 at 을 지나고 n 을 보는 면과 만나는 데
    hit(at, n = UP, dx = 0, dy = 0) { P.aim(dx, dy); N.set(...n); const k = P.d.dot(N); if (Math.abs(k) < 1e-4) return null; const s = ((at[0] - P.o.x) * N.x + (at[1] - P.o.y) * N.y + (at[2] - P.o.z) * N.z) / k; return s > 0 ? P.o.clone().addScaledVector(P.d, s) : null; },
  };
  return P;
}
export const coarse = () => matchMedia('(pointer:coarse)').matches;
