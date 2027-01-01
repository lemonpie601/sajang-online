// 손이 닿는지. 할 일이 있는 자리에서 가장 가까운 가구를 찾아 두고, 그 가구의 가장자리까지 잰다.
const local = (c, x, z) => { const dx = x - c.x, dz = z - c.z; return [dx * c.cs - dz * c.sn, dx * c.sn + dz * c.cs]; }, world = (c, u, v) => [c.x + u * c.cs + v * c.sn, c.z - u * c.sn + v * c.cs], lim = (v, m) => Math.max(-m, Math.min(m, v));
const edge = (c, x, z) => { const [u, v] = local(c, x, z), a = lim(u, c.hw), b = lim(v, c.hd); return [Math.hypot(u - a, v - b), ...world(c, a, b)]; };
export const ARM = 0.95, KEEP = 0.22; // 몸 한가운데에서 가구 끝까지(m), 한번 뜬 것을 놓을 때 더 봐주는 거리
// 층을 열 때 한 번: 할 일마다 붙어 있는 가구
export function bind(space, acts) { for (const a of acts) { let best = null, bd = 1.05; for (const c of space.near(a.x - 1.1, a.z - 1.1, a.x + 1.1, a.z + 1.1)) { if (c.y0 > 1.9 || c.top < 0.3) continue; const [d] = edge(c, a.x, a.z), tall = c.hw > 2.5 || c.hd > 2.5 ? 0.12 : 0; if (d + tall < bd) { bd = d + tall; best = c; } } a.on = best; if (best) { const [, x, z] = edge(best, a.x, a.z); a.at = [x, z]; } else a.at = [a.x, a.z]; } }
// 사람에게 가장 가까운 그 가구의 끝. 긴 카운터는 할 일이 있는 데서 옆으로 0.6m까지만 친다
export function spotOf(a, p) { if (!a.on) return a.at; const [, x, z] = edge(a.on, p.x, p.z), dx = x - a.at[0], dz = z - a.at[1], d = Math.hypot(dx, dz), w = a.type === 'draw' || a.type === 'board' ? 0.9 : 0.6; return d <= w ? [x, z] : [a.at[0] + dx / d * w, a.at[1] + dz / d * w]; }
// far: 닿는 거리, turn: 얼마나 마주 봐야 하는지(1 정면, 0 옆). low: 사이에 낮은 가구가 있어도 안 됨. front: 그 일을 하러 서는 앞쪽 자리. 벽에 걸린 것은 벽 뒤에서도 벽까지는 가깝기 때문에, 앞쪽까지 벽이 없는지를 따로 본다
export function reaches(space, p, fx, fz, x, z, { far = ARM, turn = 0.3, low = false, over = 0, front = null } = {}) {
  const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d > Math.max(far, over)) return -1; if (d > 0.34 && (dx * fx + dz * fz) / d < turn) return -1; if (front ? space.walled(p.x, p.z, front[0], front[1]) : space.walled(p.x, p.z, x, z)) return -1;
  if (d > 0.3) { const k = Math.max(0, 1 - 0.1 / d), tx = p.x + dx * k, tz = p.z + dz * k; if (space.ray(p.x, p.y + 1.3, p.z, tx, p.y + 1.3, tz, 0, 1.9) < 1) return -1; if (low || (over && d > far)) { const t = space.ray(p.x, p.y + 0.55, p.z, tx, p.y + 0.55, tz); if (low && t * d < d - 0.3) return -1; if (over && d > far && t === 1) return -1; } } return d;
}
