// 사옥의 컴퓨터가 어디에 있나. 도면에는 책상만 있고 모니터 자리는 물건 코드가 정한다. 숫자를 베껴 두면 책상을 고칠 때 어긋나므로,
// 그 책상의 코드를 한 번 더 돌려 빛나는 화면이 놓인 자리만 받아 적는다. 그림과 부딪힘은 버린다.
import * as THREE from 'three';
import { Batch } from './world/batch.js';
import { PALS } from './world/layout.js';
import { PROPS } from './world/props.js';
import { APPS } from './phone/apps.js';

// 화면이 놓일 수 있는 가구. 벽걸이 화면, 자판기, 계산대도 빛나지만 컴퓨터가 아니라서 넣지 않는다
const DESKS = new Set(['deskCluster', 'deskSingle', 'deskBoss', 'receptionDesk', 'readingDesk', 'meetingTable', 'secDesk', 'cctvWall']);
const WATCH = new Set(['facility', 'sec']); // CCTV 를 보는 방
const FRONT = 0.25; // 화면에서 앉은 사람 쪽으로 이만큼 앞(자판이 있는 데)을 할 일의 자리로 친다

const QUAD = new THREE.PlaneGeometry(1, 1);
class Eye extends Batch {
  constructor() { super(); this.pages = [{ glow: 0, geos: [] }, { glow: 1, geos: [] }]; }
  // 물건 코드의 도장(stamp)은 그림을 한 장 만들었다가 빼고, 원하는 자리에 다시 붙인다. 그래서 다 끝난 뒤에 남은 것을 본다
  decal(w, h, draw, x = 0, y = 0, z = 0, o = {}) { this.pages[o.glow ? 1 : 0].geos.push({ g: QUAD, m: this.top.clone().multiply(new THREE.Matrix4().makeRotationY(o.ry || 0).setPosition(x, y, z)) }); return this; }
}
for (const k of ['geo', 'box', 'cyl', 'ball', 'ring', 'lathe', 'tube', 'extrude', 'plane', 'dyn']) Eye.prototype[k] = function () { return this; };

// 가구 하나에 놓인 컴퓨터들 [{x, z 화면 자리, nx, nz 화면이 보는 쪽}]. 한 사람이 쓰는 모니터 두세 대는 하나로 친다
function screensOf(name, o, x, z, ry) {
  const b = new Eye(), out = []; b.at(x, 0, z, ry, () => PROPS[name](b, o));
  const all = b.pages[1].geos.map(({ m }) => { const p = new THREE.Vector3().setFromMatrixPosition(m), n = new THREE.Vector3(0, 0, 1).transformDirection(m), l = Math.hypot(n.x, n.z); return { x: p.x, z: p.z, nx: n.x / l, nz: n.z / l }; });
  while (all.length) {
    const set = [all.pop()], sum = (k) => set.reduce((a, s) => a + s[k], 0);
    for (const s of set) for (let i = all.length - 1; i >= 0; i--) if (Math.hypot(all[i].x - s.x, all[i].z - s.z) < 0.66 && all[i].nx * s.nx + all[i].nz * s.nz > 0.5) set.push(...all.splice(i, 1));
    const l = Math.hypot(sum('nx'), sum('nz')); out.push({ x: sum('x') / set.length, z: sum('z') / set.length, nx: sum('nx') / l, nz: sum('nz') / l });
  }
  return out;
}
// 층을 짓는 일(buildSteps)에 이어 붙인다. 가구 하나에 몇 ms 가 들어서 똑같이 나눠 하고, 한번 찾은 자리는 층을 다시 지을 때 그대로 쓴다.
// 누구의 컴퓨터도 아니라서 이름에 주인을 적지 않는다
const known = new Map();
export function* withComputers(job) {
  const fl = yield* job; let l = known.get(fl.f);
  if (!l) {
    l = []; for (const [name, px, py, deg = 0, o = {}] of fl.F.props) {
      if (!DESKS.has(name)) continue; yield; const x = fl.X(px), z = fl.Z(py), room = fl.roomAt(x, z), cctv = WATCH.has(room?.id) && !!APPS.cctv;
      for (const s of screensOf(name, { ...PALS[room?.pal]?.[name], ...o }, x, z, deg * Math.PI / 180)) l.push({ type: 'pc', label: cctv ? 'CCTV 모니터 보기' : name === 'meetingTable' ? '노트북 켜기' : '컴퓨터 켜기', app: cctv ? 'cctv' : undefined, x: s.x + s.nx * FRONT, z: s.z + s.nz * FRONT });
    }
    known.set(fl.f, l);
  }
  fl.acts.push(...l.map((a) => ({ ...a }))); return fl;
}
// 붙은 책상에서는 옆 컴퓨터에도 손이 닿는다. 가장 가까운 한 대만 권한다
export function nearestPc(acts, p) { let best = null, bd = 4; for (const a of acts) if (a.type === 'pc') { const d = (a.x - p.x) ** 2 + (a.z - p.z) ** 2; if (d < bd) { bd = d; best = a; } } return best; }
