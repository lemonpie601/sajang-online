// 간부(NPC). 시각만으로 자리가 정해져서 서버 없이도 모두에게 같은 곳에 보인다.
import { NPCS } from './npc.js';
import { hash } from './shared.js';
import { kst } from './time.js';
import { Billboard, damp } from './actor.js';
import { NPC_ART } from './config.js';
const SLOT = 600_000, SPEED = 1.45, OFF = { '1F': [310, 128], '2F': [307, 133], '3F': [304, 136], RF: [305, 142], '4F': [300, 150], B1: [305, 150], B2: [305, 150] };
const imgs = new Map(); const img = (id) => { if (!imgs.has(id)) { const i = new Image(); i.crossOrigin = 'anonymous'; i.src = `assets/npc/${id}.webp`; imgs.set(id, i); } return imgs.get(id); };
export function npcLines(n, now) { const k = kst(now), l = []; if (k.md === n.birth) l.push(...n.bday); if (k.night && n.late.length) l.push(...n.late); return [...l, ...n.lines]; }
export function npcMutter(n, i, now) { const p = now + i * 6700, k = Math.floor(p / 50_000); if (p % 50_000 > 5000) return null; const l = npcLines(n, now); return l[hash(k * 13 + i) % l.length]; }
// 10분마다 누가 어디 있을지 정한다. 한 층에 몰리거나 서로 붙어 서지 않게 순서대로 고른다
const MAX = { '1F': 4, '2F': 4, '3F': 3, RF: 4 }, plans = new Map();
function planOf(slot) {
  if (plans.has(slot)) return plans.get(slot); const { night } = kst(slot * SLOT + 1000), out = [], n = {}; NPCS.forEach((q, i) => { const list = night ? q.night : q.spots; if (!list) return out.push(null); const at = hash(slot * 37 + i * 101) % list.length; let pick = null; for (const [more, gap] of [[0, 150], [2, 150], [2, 70], [99, 70], [99, 0]]) for (let k = 0; k < list.length && !pick; k++) { const s = list[(at + k) % list.length]; if ((n[s[0]] || 0) >= (MAX[s[0]] || 3) + more && list.length > 1) continue; if (out.some((o) => o && o[0] === s[0] && Math.hypot(o[1] - s[1], o[2] - s[2]) < gap)) continue; pick = s; } // 자리가 없으면 조금씩 너그럽게. 쉬는 날이 아니면 누구든 사옥 어딘가에 있다
    if (pick) n[pick[0]] = (n[pick[0]] || 0) + 1; out.push(pick); });
  if (plans.size > 4) plans.clear(); plans.set(slot, out); return out;
}
export class Npcs {
  constructor(scene) { this.scene = scene; this.list = []; }
  setFloor(fl, space) { for (const e of this.list) e.b.dispose(); this.list = []; this.fl = fl; this.space = space; this.slot = -1; }
  // 의자, 문, 물건 앞, 엘리베이터 버튼 앞, 계단과 통로 한가운데를 피해 벽 쪽에 선다
  stand(x, z) {
    const k = `${x.toFixed(1)},${z.toFixed(1)}`; this.fl.stands ||= new Map(); if (this.fl.stands.has(k)) return this.fl.stands.get(k); const g = this.space.nav(), [ci, cj] = this.space.cell(...this.space.snap(x, z)), F = this.fl, R0 = F.roomAt(...this.space.snap(x, z)); let best = this.space.snap(x, z), bs = 1e9;
    for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) { const a = ci + i, b = cj + j; if (a < 1 || b < 1 || a >= g.W - 1 || b >= g.D - 1 || g.b[b * g.W + a]) continue; const px = (a + 0.5) * g.s - g.hw, pz = (b + 0.5) * g.s - g.hd; if (F.roomAt(px, pz) !== R0) continue; let s = Math.hypot(i, j) * g.s * 0.55; for (const q of F.seats) { const d = Math.hypot(q.x - px, q.z - pz); if (d < 1.1) s += (1.1 - d) * 6; } for (const q of F.acts) { const d = Math.hypot(q.x - px, q.z - pz), m = q.type === 'call' ? 3 : 1.2; if (d < m) s += (m - d) * 6; } for (const q of F.doors) { const d = Math.hypot(q.x - px, q.z - pz); if (d < 2) s += (2 - d) * 6; } for (const q of F.cabs) { const d = Math.hypot(q.x - px, q.front - pz); if (d < 2.4) s += (2.4 - d) * 6; }
      let wall = 0; for (const [u, v] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) if (g.b[(b + v) * g.W + a + u]) wall++; s -= Math.min(2, wall) * 0.6; if (s < bs) { bs = s; best = [px, pz]; } }
    this.fl.stands.set(k, best); return best;
  }
  plan(now) {
    const slot = Math.floor(now / SLOT); if (slot === this.slot) return; this.slot = slot; const keep = new Map(this.list.map((e) => [e.npc.id, e])), f = this.fl.f, at = (s, id) => { const x = this.fl.X(s[1] + OFF[f][0]), z = this.fl.Z(s[2] + OFF[f][1]); return id === 'deer' ? [x, z] : this.stand(x, z); }; this.list = [];
    NPCS.forEach((n, i) => { const cur = planOf(slot)[i]; if (!cur || cur[0] !== f) return; const prev = planOf(slot - 1)[i], b = at(cur, n.id), c = this.fl.cabs[i % 2], a = prev && prev[0] === f ? at(prev, n.id) : [c.x, c.front + c.side * 0.7]; let pts = [b], len = 0; if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.3 && now - slot * SLOT < 60_000) { pts = this.space.path(...a, ...b); let p = a; for (const q of pts) { len += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; } } let e = keep.get(n.id); if (!e) { e = { npc: n, i, b: new Billboard(this.scene), say: null }; e.b.show(false); } keep.delete(n.id); Object.assign(e, { from: a, pts, len, x: b[0], z: b[1] }); this.list.push(e); });
    for (const e of keep.values()) e.b.dispose();
  }
  update(dt, now, cam, light, hide = false) {
    this.plan(now); const t = (now - this.slot * SLOT) / 1000;
    if (hide) { for (const e of this.list) e.b.show(false); return; }
    for (const e of this.list) {
      const im = img(e.npc.id); if (!e.ok && (im.complete ?? true) && (im.naturalWidth || im.width)) { e.ok = true; e.b.image(im, im.naturalHeight / (e.npc.id === 'deer' || e.npc.id === 'mountain' ? 1.86 : 1.74), 0.985); } if (!e.ok || !NPC_ART) { e.b.show(false); continue; }
      let d = t * SPEED, x = e.pts[e.pts.length - 1][0], z = e.pts[e.pts.length - 1][1], mv = false, vx = 0; if (d < e.len) { let p = e.from; for (const q of e.pts) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d <= l) { const k = l ? d / l : 0; x = p[0] + (q[0] - p[0]) * k; z = p[1] + (q[1] - p[1]) * k; mv = true; const dx = (q[0] - p[0]) / (l || 1), dz = (q[1] - p[1]) / (l || 1), tx = cam.x - x, tz = cam.z - z, tl = Math.hypot(tx, tz) || 1; vx = (dx * tz - dz * tx) / tl; break; } d -= l; p = q; } }
      e.x = x; e.z = z; e.moving = mv; const u = e.b.u, b = e.b; b.t += dt; u.uT.value = b.t; e.ph = (e.ph || 0) + dt * 8.6; u.uPh.value = e.ph; const w = (u.uWalk.value = damp(u.uWalk.value, mv ? 1 : 0, 8, dt)); u.uLeg.value = w; u.uHop.value = Math.abs(Math.sin(e.ph)) * 0.05 * w; u.uSquash.value = (Math.abs(Math.sin(e.ph)) - 0.6) * 0.05 * w + (e.nod > 0 ? Math.sin(e.nod * 12) * 0.03 : 0); if (e.nod > 0) e.nod -= dt; u.uSway.value = Math.sin(e.ph) * 0.03 * w; b.flip = damp(b.flip, Math.abs(vx) > 0.3 ? -Math.sign(vx) : 1, 10, dt) || 0.1; u.tint.value.setRGB(...light(x, z)); b.show(true); b.place(x, this.space.base(x, z), z, cam.x, cam.z);
    }
  }
}
export { NPCS, planOf };
