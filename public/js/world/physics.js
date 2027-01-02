// 부딪힘, 발밑 높이, 시야 막힘, 길 찾기. 전부 위에서 본 평면 위의 네모(기울 수 있음)로 계산한다.
const CELL = 2, key = (i, j) => i * 4096 + j;
const prep = (c) => {
  const cs = Math.cos(c.ry), sn = Math.sin(c.ry), ex = Math.abs(cs) * c.hw + Math.abs(sn) * c.hd, ez = Math.abs(sn) * c.hw + Math.abs(cs) * c.hd; return { ...c, cs, sn, x0: c.x - ex, x1: c.x + ex, z0: c.z - ez, z1: c.z + ez, y0: c.y0 < 0.02 ? -9 : c.y0, top: c.y0 + c.h }; // 바닥에 닿은 것은 아래로도 이어진 셈(내려가는 계단 벽)
};
export class Space {
  constructor(floor) {
    this.f = floor; this.grid = new Map(); this.extra = []; this.list = floor.colliders.map(prep); this._near = []; this._q = 0;
    for (const c of this.list) for (let i = Math.floor(c.x0 / CELL); i <= Math.floor(c.x1 / CELL); i++) for (let j = Math.floor(c.z0 / CELL); j <= Math.floor(c.z1 / CELL); j++) { const k = key(i, j); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(c); }
  }
  setExtra(list) { this.extra = list.map(prep); }
  near(x0, z0, x1, z1) {
    const out = this._near, q = ++this._q; out.length = 0;
    for (let i = 0; i < this.extra.length; i++) { const c = this.extra[i]; c._q = q; out.push(c); }
    const i0 = Math.floor(x0 / CELL), i1 = Math.floor(x1 / CELL), j0 = Math.floor(z0 / CELL), j1 = Math.floor(z1 / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const cell = this.grid.get(key(i, j)); if (!cell) continue; for (let k = 0; k < cell.length; k++) { const c = cell[k]; if (c._q !== q) { c._q = q; out.push(c); } } }
    return out;
  }
  // 계단 높이. 계단이 아니면 0
  base(x, z) { for (const r of this.f.ramps) if (x >= r.x0 - 0.05 && x <= r.x1 + 0.05 && z >= r.z0 && z <= r.zEnd + 0.3) return z >= r.z1 ? r.y1 : r.y0 + (r.y1 - r.y0) * (z - r.z0) / (r.z1 - r.z0); return 0; }
  // 지금 높이 y 에서 밟을 수 있는 가장 높은 면 (가구 위에도 올라설 수 있다)
  ground(x, z, y) { let g = this.base(x, z); for (const c of this.near(x, z, x, z)) { if (c.top > y + 0.3 || c.top <= g || c.top > 2.2) continue; const dx = x - c.x, dz = z - c.z, u = dx * c.cs - dz * c.sn, v = dx * c.sn + dz * c.cs; if (Math.abs(u) < c.hw + 0.06 && Math.abs(v) < c.hd + 0.06) g = c.top; } return g; }
  // 물건을 올려놓을 면: 그 자리에서 maxY 아래 가장 높은 윗면
  top(x, z, maxY) { let g = this.base(x, z); for (const c of this.near(x, z, x, z)) { if (c.top <= g) continue; const dx = x - c.x, dz = z - c.z, u = dx * c.cs - dz * c.sn, v = dx * c.sn + dz * c.cs; if (Math.abs(u) < c.hw && Math.abs(v) < c.hd) { if (c.top > maxY) return -1; g = c.top; } } return g; }
  // 원(반지름 r)을 벽 밖으로 밀어낸다
  push(p, r, tall = 1.5) {
    let hit = false;
    for (let k = 0; k < 4; k++) { let moved = false; for (const c of this.near(p.x - r, p.z - r, p.x + r, p.z + r)) { if (p.y >= c.top - 0.28 || p.y + tall <= c.y0) continue; const dx = p.x - c.x, dz = p.z - c.z, u = dx * c.cs - dz * c.sn, v = dx * c.sn + dz * c.cs, cu = Math.max(-c.hw, Math.min(c.hw, u)), cv = Math.max(-c.hd, Math.min(c.hd, v)); let du = u - cu, dv = v - cv, d = Math.hypot(du, dv);
      if (d >= r) continue; let nu, nv, m; if (d > 1e-5) { nu = du / d; nv = dv / d; m = r - d; } else { const a = c.hw - Math.abs(u), b = c.hd - Math.abs(v); if (a < b) { nu = Math.sign(u) || 1; nv = 0; m = a + r; } else { nu = 0; nv = Math.sign(v) || 1; m = b + r; } }
      p.x += (nu * c.cs + nv * c.sn) * m; p.z += (-nu * c.sn + nv * c.cs) * m; moved = hit = true; } if (!moved) break; }
    return hit;
  }
  // a에서 b로 보는 선이 막히는 비율(0~1). 안 막히면 1. pad 만큼 두껍게 본다
  ray(ax, ay, az, bx, by, bz, pad = 0, minTop = 0) {
    let best = 1; const dx = bx - ax, dz = bz - az;
    for (const c of this.near(Math.min(ax, bx) - pad, Math.min(az, bz) - pad, Math.max(ax, bx) + pad, Math.max(az, bz) + pad)) { if (c.top < minTop) continue;
      const ox = ax - c.x, oz = az - c.z, u = ox * c.cs - oz * c.sn, v = ox * c.sn + oz * c.cs, du = dx * c.cs - dz * c.sn, dv = dx * c.sn + dz * c.cs; let t0 = 0, t1 = best, ok = true; for (const [p, d, h] of [[u, du, c.hw + pad], [v, dv, c.hd + pad]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(p) > h) { ok = false; break; } } else { let a = (-h - p) / d, b = (h - p) / d; if (a > b) [a, b] = [b, a]; if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) { ok = false; break; } } }
      if (!ok || t0 <= 0) continue; const y = ay + (by - ay) * t0; if (y < c.top + pad && y > c.y0 - pad) best = t0; }
    return best;
  }

  // a와 b 사이에 벽(유리벽, 잠긴 문도)이 있나. 가구는 세지 않는다. 벽에 걸린 것은 b 가 벽 면에 닿아 있으므로 끝 3cm 는 보지 않는다
  walled(ax, az, bx, bz, y = 1.3, opaqueOnly = false) {
    const L = Math.hypot(bx - ax, bz - az), k = L > 0.03 ? 1 - 0.03 / L : 0, dx = (bx - ax) * k, dz = (bz - az) * k; if (!k) return false;
    for (const c of this.near(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz))) { if (!c.wall || (opaqueOnly && c.glass) || y < c.y0 || y > c.top) continue; const ox = ax - c.x, oz = az - c.z, u = ox * c.cs - oz * c.sn, v = ox * c.sn + oz * c.cs, du = dx * c.cs - dz * c.sn, dv = dx * c.sn + dz * c.cs; let t0 = 0, t1 = 1; for (const [p, d, h] of [[u, du, c.hw], [v, dv, c.hd]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(p) > h) t0 = 2; } else { const a = (-h - p) / d, e = (h - p) / d; t0 = Math.max(t0, Math.min(a, e)); t1 = Math.min(t1, Math.max(a, e)); } } if (t0 < t1) return true; }
    return false;
  }

  /* 간부가 걷는 길. 모든 접속자가 같은 도면으로 계산해서 같은 길이 나온다 */
  nav() {
    if (this.g) return this.g; const s = 0.3, W = Math.ceil(this.f.w / s), D = Math.ceil(this.f.d / s), b = new Uint8Array(W * D), hw = this.f.w / 2, hd = this.f.d / 2, R = 0.27;
    for (const c of this.list) { if (c.y0 > 1.2 || c.top < 0.25) continue; for (let i = Math.max(0, Math.floor((c.x0 - R + hw) / s)); i <= Math.min(W - 1, Math.floor((c.x1 + R + hw) / s)); i++) for (let j = Math.max(0, Math.floor((c.z0 - R + hd) / s)); j <= Math.min(D - 1, Math.floor((c.z1 + R + hd) / s)); j++) { const x = (i + 0.5) * s - hw - c.x, z = (j + 0.5) * s - hd - c.z, u = Math.abs(x * c.cs - z * c.sn) - c.hw, v = Math.abs(x * c.sn + z * c.cs) - c.hd; if (Math.max(u, v) < R) b[j * W + i] = 1; } }
    for (const r of this.f.ramps) for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) { const x = (i + 0.5) * s - hw, z = (j + 0.5) * s - hd; if (x > r.x0 - 0.2 && x < r.x1 + 0.2 && z > r.z0 - 0.2) if (z < r.zEnd + 0.3) b[j * W + i] = 1; }
    return (this.g = { s, W, D, b, hw, hd });
  }
  cell(x, z) { const g = this.nav(); return [Math.floor((x + g.hw) / g.s), Math.floor((z + g.hd) / g.s)]; }
  // 가장 가까운 걸을 수 있는 자리
  snap(x, z) { const g = this.nav(), [ci, cj] = this.cell(x, z); for (let r = 0; r < 24; r++) { let best = null, bd = 1e9; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const a = ci + i, b = cj + j; if (a < 0 || b < 0 || a >= g.W || b >= g.D || g.b[b * g.W + a]) continue; const d = i * i + j * j; if (d < bd) { bd = d; best = [a, b]; } } if (best) return r === 0 ? [x, z] : [(best[0] + 0.5) * g.s - g.hw, (best[1] + 0.5) * g.s - g.hd]; } return [x, z]; }
  path(x0, z0, x1, z1) {
    const g = this.nav(), n = g.W * g.D, [si, sj] = this.cell(...this.snap(x0, z0)), [ti, tj] = this.cell(...this.snap(x1, z1)), S = sj * g.W + si, T = tj * g.W + ti, cost = new Float32Array(n).fill(1e9), from = new Int32Array(n).fill(-1), heap = [[0, S]]; cost[S] = 0; const H = (k) => { const a = Math.abs((k % g.W) - ti), b = Math.abs(((k / g.W) | 0) - tj); return Math.max(a, b) + 0.414 * Math.min(a, b); };
    const up = (v) => { heap.push(v); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i; const a = i * 2 + 1, b = a + 1; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return r; };
    while (heap.length) { const [, k] = pop(); if (k === T) break; const x = k % g.W, y = (k / g.W) | 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { if (!i && !j) continue; const a = x + i, b = y + j; if (a < 0 || b < 0 || a >= g.W || b >= g.D) continue; const q = b * g.W + a; if (g.b[q] || (i && j && (g.b[y * g.W + a] || g.b[b * g.W + x]))) continue; const c = cost[k] + (i && j ? 1.414 : 1); if (c < cost[q] - 1e-6) { cost[q] = c; from[q] = k; up([c + H(q), q]); } } }
    if (cost[T] > 1e8) return [[x1, z1]]; const cells = []; for (let k = T; k !== -1; k = from[k]) cells.push([(k % g.W + 0.5) * g.s - g.hw, (((k / g.W) | 0) + 0.5) * g.s - g.hd]); cells.reverse(); cells[0] = [x0, z0];
    const clear = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(d / 0.12); for (let i = 0; i <= m; i++) { const [p, q] = this.cell(a[0] + (b[0] - a[0]) * i / m, a[1] + (b[1] - a[1]) * i / m); if (g.b[q * g.W + p]) return false; } return true; }; const out = [cells[0]]; let i = 0; while (i < cells.length - 1) { let j = cells.length - 1; while (j > i + 1 && !clear(cells[i], cells[j])) j--; out.push(cells[j]); i = j; } return out.slice(1);
  }
}
