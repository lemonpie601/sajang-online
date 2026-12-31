// CCTV 로 보는 다른 층에 지금 있는 것들: 화이트보드의 그림, 내려놓은 물건, 사원이 손에 든 것, 꺼 둔 불과 화면.
// 물건과 불은 서버가 모든 층의 것을 늘 알려 주므로(put, gone, hold, sw) 따로 묻지 않는다. 그림은 cam 을 켤 때 한 번 받고, 그다음은 바뀐 것만 온다.
import * as THREE from 'three';
import { Billboard } from './actor.js';
import { BOARDS, Board, face } from './boardcore.js';
import { savedSolo, sheet, unsheet } from './boards.js';
import { itemOf } from './shared.js';
import { MODE } from './world/materials.js';

// net, hidden 은 게임의 것. IA 는 물건(interact.js), cast 는 다른 층 화면에만 서는 것들의 묶음, eye 는 CCTV 카메라
export function createSet({ net, hidden, IA, cast, eye }) {
  const views = new Map(), lying = new Map(), ball = new THREE.Sphere(); let floor = null, fl = null, light = null, lit = false; // floor: 보는 층, fl: 지어 둔 그 층
  const lightAt = (x, z) => light(x, z), redraw = (v) => { if (!v?.ink) return; v.ink.redraw(v.bd.list); v.dirty = true; };
  function view(id) { let v = views.get(id); if (!v) views.set(id, (v = { bd: new Board(id), at: -1e9, dirty: false, ink: null })); return v; }
  function load(id, saved) { const v = view(id); try { v.bd.load(saved); } catch { /* 읽을 수 없는 그림은 빈 판으로 */ } redraw(v); }
  const wipe = () => { for (const v of views.values()) unsheet(v); views.clear(); };

  const on = (t, f) => net.on(t, (m) => { if (floor && BOARDS[m.b]?.f === floor) f(m, views.get(m.b)); });
  on('wb', (m) => load(m.b, { who: m.who.map(([id]) => id), l: m.l }));
  on('wbs', (m, v) => {
    if (m.c !== undefined) { v = view(m.b); const abs = v.bd.fit(m.p); if (!abs) return; const st = v.bd.add({ s: m.s, by: m.id, c: m.c, w: m.w }, abs); v.ink?.more(st, null, v.bd.list); } else { const st = v?.bd.find(m.s), abs = st && v.bd.fit(m.p); if (!abs) return; const from = { i: st.p.length, x: st.x, y: st.y }; v.bd.extend(st, abs); v.ink?.more(st, from, v.bd.list); } v.dirty = true;
  });
  on('wbd', (m, v) => { const s = new Set(m.s); if (v?.bd.drop((st) => s.has(st.s)).length) redraw(v); });
  on('wbc', (m, v) => { if (v?.bd.drop(() => true).length) redraw(v); });
  net.on('cam', (m) => { if (m.f === floor) wipe(); }); net.on('sw', (m) => { if (m.f === floor) lit = false; });

  // 물건 그림 하나. key 가 같으면 다시 만들지 않는다
  function stuff(b, i, prof) { const key = itemOf(i)?.key; if (b && b.key === key) return b; b?.dispose(); if (!key) return null; b = new Billboard(cast); b.key = key; IA.art(b, i, prof); return b; }
  return {
    // 어느 층을 보나. 같은 층의 다른 카메라로 바꾸는 동안에는 그대로 둔다
    watch(f) { if (f === floor) return; wipe(); for (const b of lying.values()) b.dispose(); lying.clear(); floor = f; fl = null; if (f && net.solo) for (const [id, saved] of Object.entries(savedSolo())) if (BOARDS[id]?.f === f) load(id, saved); },
    // 한 장을 그리기 전에 맞춘다. cone 은 카메라에 보이는 범위, tint 는 그 자리의 빛
    update(x, cone, tint) {
      light = tint; if (fl !== x) { for (const v of views.values()) unsheet(v); fl = x; lit = false; } if (!lit) { lit = true; IA.fit(x); for (const v of views.values()) v.dirty = true; }
      for (const q of x.boards) { const v = views.get(q.id); if (!v?.bd.list.length || v.ink) continue; const p = q.m.elements; ball.center.set(p[12], p[13], p[14]); ball.radius = q.w / 2 + 0.3; if (!cone.intersectsSphere(ball)) continue; Object.assign(v, { m: q.m, size: face(q.w), fl: x }); sheet(v, { hidden, lite: MODE.lite, lightAt }); redraw(v); break; } // 큰 그림은 시간이 걸리므로 한 번에 하나씩
      const near = []; for (const e of IA.drops.values()) if (e.d.f === x.f) { ball.center.set(e.x, e.y + 0.2, e.z); ball.radius = 0.4; if (cone.intersectsSphere(ball)) near.push([ball.center.distanceToSquared(eye.position), e]); }
      near.sort((a, b) => a[0] - b[0]); near.length = Math.min(near.length, MODE.lite ? 12 : 30); const keep = new Set(near.map(([, e]) => e.d.id)); for (const [id, b] of lying) if (!keep.has(id)) { b.dispose(); lying.delete(id); }
      for (const [, e] of near) { const b = stuff(lying.get(e.d.id), e.d.i); if (!b) continue; lying.set(e.d.id, b); b.u.tint.value.setRGB(...tint(e.x, e.z)); b.place(e.x, e.y, e.z, eye.position.x, eye.position.z); }
    },
    // 사원 q {a, hand} 의 손에 e.i 를 쥐여 준다. 자리는 interact.js 의 hands 와 같다
    hold(q, e) {
      const h = (q.hand = stuff(q.hand, e.i, e.prof)); if (!h) return; const a = q.a, dx = eye.position.x - a.pos.x, dz = eye.position.z - a.pos.z, l = Math.hypot(dx, dz) || 1, s = 0.27 * a.flipTo * (a.isBack ? -1 : 1), z = a.isBack ? -0.05 : 0.07;
      h.u.tint.value.copy(a.u.tint.value); h.u.uSway.value = a.u.uSway.value; h.place(a.pos.x + (dz * s + dx * z) / l, a.pos.y + (e.pose === 'sit' ? 0.62 : 0.55) + a.u.uHop.value, a.pos.z + (dz * z - dx * s) / l, eye.position.x, eye.position.z); h.shadow.visible = false;
    },
  };
}
