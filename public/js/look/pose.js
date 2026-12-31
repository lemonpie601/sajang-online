// 보는 자리: at 볼 점, d 거리, az 옆으로 도는 각(도, 0 이 정면), el 위에서 내려다보는 각(도), fov. 모두 그 구경거리를 놓은 자리 기준
import * as THREE from 'three';
const UP = new THREE.Vector3(0, 1, 0), M4 = new THREE.Matrix4();
export function poseOf(m, i, ox, oy, P, T, Q, far = 1) {
  const az = ((i.az || 0) + ox) * Math.PI / 180, e = Math.max(-80, Math.min(88, (i.el ?? 12) + oy)) * Math.PI / 180, d = (i.d || 0.6) * far;
  T.set(...(i.at || [0, 1, 0])); P.set(T.x + Math.sin(az) * Math.cos(e) * d, T.y + Math.sin(e) * d, T.z + Math.cos(az) * Math.cos(e) * d); T.applyMatrix4(m); P.applyMatrix4(m); M4.lookAt(P, T, UP); Q.setFromRotationMatrix(M4); return i.fov || 40;
}
