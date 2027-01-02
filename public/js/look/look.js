// 구경거리: 가까이 다가가 들여다보는 전시와 흔적. 카메라가 그 앞으로 다가가고, 휠로 다음 것, E나 클릭으로 만져 본다.
// 자리는 plan.js, 속에 든 것은 층마다의 파일(f1.js 들)에 있다. 층에 들어서기 전(문 앞, 엘리베이터 안)에 모두 지어 두고 그 층이 남아 있는 동안 그대로 둔다.
// 서버로는 아무것도 보내지 않는다. 무엇을 봤는지는 이 기기(sajang-look)에만 남는다.
import * as THREE from 'three';
import { h, isOpen } from '../ui.js';
import { icon } from '../icons.js';
import { sheet } from '../read/read.js';
import { MODE } from '../world/materials.js';
import { Batch } from '../world/batch.js';
import { firstDraw, shaders, textures } from '../world/warm.js';
import { kst, now } from '../time.js';
import { ALL, FILES } from './plan.js';
import { poseOf } from './pose.js';

const DAY0 = Date.UTC(2027, 0, 1) / 864e5; // 달력의 0일
const lim = (v, a, b) => Math.max(a, Math.min(b, v)), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), V = THREE.Vector3;
const KEY = 'sajang-look'; let mem = null; const book = () => { if (!mem) { try { mem = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { mem = {}; } mem.s ||= {}; } return mem; }, save = () => { try { localStorage.setItem(KEY, JSON.stringify(book())); } catch { /* 저장이 안 되는 브라우저에서는 이번에만 기억한다 */ } };
export const seen = (id) => !!book().s[id];
// 층마다 [본 것, 전체]
export const count = (f) => { const l = ALL.filter((s) => s.f === f && !s.off); return [l.filter((s) => seen(s.id)).length, l.length]; };

export function createLook({ G, hud, me, audio, fired, camera, free }) {
  let fl = null, list = [], on = null, idx = 0, tick = 0, cssIn = null, from = null, orbit = { x: 0, y: 0, tx: 0, ty: 0 }, drag = null, near0 = 0.06, eased = 0, still = 0;
  const X1 = new V(1, 0, 0), TILT = new THREE.Quaternion(), p0 = new V(), q0 = new THREE.Quaternion(), T = new V(), P = new V(), Q = new THREE.Quaternion(), files = new Map();

  /* ── 볼 때 쓰는 값. 그리는 함수(make)와 움직이는 부품(run), 글이 함께 받는다 ── */
  const ctx = (e) => ({ THREE, lite: MODE.lite, id: e.id, f: fl?.f, k: kst(), ms: now(), day: Math.floor((now() + 9 * 36e5) / 864e5) - DAY0, seen, count, state: (e.state ||= {}), keep: (book().k ||= {}), save, me, G, toast: (m, t = 2600) => hud.toast(m, t), play: (n, o = {}) => audio.play(n, { x: e.x, z: e.z, ...o }), avatar: () => me.actor?.avatar?.get('idle')?.img || null });
  const file = (n) => { if (!files.has(n)) files.set(n, import(`./${FILES[n] || n}.js`).then((m) => m.default).catch((x) => { files.delete(n); throw x; })); return files.get(n); };

  /* ── 짓기: 층이 열리기 전에 모두 지어 둔다. 눈앞에서 비었다 생기는 일이 없게 치우지 않고, 바꿀 때는 새것을 다 지은 뒤에 갈아 끼운다 ── */
  const mods = new Map(), today = () => Math.floor((now() + 9 * 36e5) / 864e5) - DAY0, keyOf = (e) => `${today()}|${e.spec?.key?.(ctx(e)) ?? ''}`;
  function* make(e) {
    if (!mods.has(e.file)) { let bad = null; file(e.file).then((m) => mods.set(e.file, m), (x) => { bad = x; }); while (!mods.has(e.file)) { if (bad) throw bad; yield 'wait'; } }
    const s = (e.spec = mods.get(e.file)[e.id]); if (!s) throw new Error('없는 구경거리: ' + e.id); const key = keyOf(e), b = new Batch(), c = ctx(e); b.S = s.page || 1024; b.fine = MODE.lite ? 1 : MODE.fine ? 1.5 : 1.2; b.stack = [e.m.clone()]; s.make?.(b, c); yield; const g = yield* b.steps(), R = G.state.renderer; if (R) yield* textures(R, g);
    if (e.gone) return trash(g); const old = e.g; g.name = 'look'; g.visible = !!old?.visible; g.traverse((o) => { if (o.isMesh) o.castShadow = false; }); e.hit = {}; e.n = {}; e.key = key; e.g = g; e.movers = b.movers; e.home.group.add(g); const lg = (e.home.lookGroups ||= []); if (old) { const oi = lg.indexOf(old); if (oi >= 0) lg.splice(oi, 1); } lg.push(g); for (const m of e.movers) { run(e, m, 0); m.r = 9; m.far = false; if (!m.g) continue; const w = new THREE.Box3().setFromObject(m.g); m.r = w.isEmpty() ? 9 : w.getSize(P).length() / 2; } if (old) trash(old);
  }
  const fail = (e, x) => { console.error('구경거리', e.id, x); e.bad = performance.now(); e.job = null; };
  // 한 걸음. 다 됐으면 참
  const nudge = (e) => { try { const r = (e.job ||= make(e)).next(); if (r.done) e.job = null; return r; } catch (x) { fail(e, x); return { done: true }; } };
  // 지금 당장 봐야 하는 것은 5ms 씩 쉬지 않고 짓는다
  const build = (e) => (e.g && !e.job ? undefined : (e.busy ||= new Promise((ok) => { const go = () => { const end = performance.now() + 5; let r; do r = nudge(e); while (!r.done && r.value !== 'wait' && performance.now() < end); r.done ? ok() : setTimeout(go, 0); }; go(); }).finally(() => { e.busy = null; })));
  function prep(x) {
    if (x.looked) return x.looked; const L = (x.looked = { at: performance.now(), done: false, list: (x.looks || []).map((q) => ({ ...q, home: x, m: new THREE.Matrix4().makeRotationY(q.a).setPosition(q.x, q.y, q.z), g: null, movers: [], d: 99, seenAt: -1e9 })) });
    L.job = (function* () { const R = G.state.renderer, c = G.state.camera; G.gfx?.prep?.(x); if (R) yield* textures(R, x.group); for (const e of L.list) if (!e.auto) for (;;) { if (e.g && !e.job) break; /* 먼저 보러 와서 이미 지은 것 */ const r = nudge(e); if (r.done) break; yield r.value; } if (R && fl) yield* shaders(R, x.group, G.state.scene, c); /* 첫 층은 game.js 가 켤 때 짓는다 */ L.done = true; while (fl !== x) yield 'wait'; if (R) yield* firstDraw(R, x.group, G.state.scene, c, [G.state.light.sun, G.state.light.hemi]); })(); return L;
  }
  // ms 만큼 이어서 한다. 층을 기다리는 동안에는 많이, 걸어 다닐 때는 조금씩
  function pump(x, ms) { const L = x?.looked; if (!L?.job) return false; const end = performance.now() + ms; let r; try { do r = L.job.next(); while (!r.done && r.value !== 'wait' && performance.now() < end); } catch (q) { console.error('구경거리 준비', q); r = { done: true }; } if (r.done) { L.job = null; L.done = true; } return r.value !== 'wait' && !r.done; }
  const bake = (b) => { const g = b.steps(); return new Promise((ok, no) => { const go = () => { try { const end = performance.now() + 5; let r; do r = g.next(); while (!r.done && performance.now() < end); r.done ? ok(r.value) : setTimeout(go, 0); } catch (x) { no(x); } }; go(); }); };
  function drop(e) { const g = e.g; e.g = null; e.movers = []; if (g) { const lg = e.home?.lookGroups; if (lg) { const i = lg.indexOf(g); if (i >= 0) lg.splice(i, 1); } trash(g); } }
  function forget(x) { for (const e of x.looked?.list || []) { e.gone = true; e.job = null; drop(e); } x.looked = null; if (x.lookGroups) x.lookGroups.length = 0; }
  function trash(g) { g.parent?.remove(g); g.traverse((o) => { if (o.geometry && !o.geometry.shared) o.geometry.dispose(); if (o.name === 'decal' || o.userData.own) { o.material.map?.dispose(); o.material.dispose(); } }); }
  // run(g, s): moving.js 와 같은 값에 on(지금 보고 있나), i(보고 있는 것의 번호), hit(그 부품을 만진 뒤 지난 초), c(위의 값)를 더했다
  const S = { t: 0, dt: 0, hit: Infinity, n: 0, on: false, i: 0, d: 0, c: null };
  function run(e, m, dt) { const k = m.toy; S.t = (now() / 1000 + 9 * 3600) % 86400; S.dt = dt; S.hit = k && e.hit[k] ? (performance.now() - e.hit[k]) / 1000 : Infinity; S.n = (k && e.n[k]) || 0; S.on = on === e; S.i = S.on ? idx : -1; S.d = e.d || 0; S.c = e.c ||= ctx(e); m.run?.(m.g, S, m); }
  const touch = matchMedia('(pointer: coarse)').matches;
  function update(dt) {
    if (!fl) return; const c = camera.position, t = performance.now(), NEAR = fl.F.roof ? 10 : touch ? 4.2 : 5.5, VIS = fl.F.roof ? 15 : touch ? 5.8 : 8.2, CLOSE = touch ? 2.4 : 2.8; still = me.move ? 0 : still + dt; tick += dt; if (tick > 0.15) {
      tick = 0; const min = Math.floor(now() / 6e4); for (const e of list) {
        e.d = Math.hypot(e.x - c.x, e.z - c.z); if (e.auto || !e.g) continue; if (e === on || e.d < CLOSE || (e.d < VIS && sees(c, e))) e.seenAt = t; e.g.visible = e === on || (e.d < VIS + 1.2 && t - e.seenAt < 1200); // 멀거나 기둥·벽 뒤 전시는 그리지 않는다
        for (const m of e.movers) { if (!m.g) continue; const far = e !== on && m.r / Math.max(0.4, e.d) < 0.012; if (far !== m.far) { m.far = far; m.g.traverse((o) => { if (o.isMesh) o.layers.mask = far ? 0 : 1; }); } } // 멀어서 점만 한 부품은 그리지 않는다
        if (e.c && e.min !== min) { e.min = min; Object.assign(e.c, { k: kst(), ms: now(), day: today() }); }
      }
      // 날짜가 바뀌었거나 그사이 본 것이 늘었으면 새로 짓는다. 걷는 동안에는 하지 않는다
      if (!on && still > 0.6 && !fl.looked?.job && !list.some((e) => e.job)) { const e = list.find((e) => !e.auto && !e.busy && !(e.bad && t - e.bad < 2e4) && (!e.g || e.key !== keyOf(e))); if (e) nudge(e); }
    }
    if (!on && still > 0.3 && !fl.looked?.job) { const e = list.find((e) => e.job && !e.busy); if (e) nudge(e); }
    for (const e of list) if (e.g?.visible && e.movers.length && (e.d < NEAR || e === on)) for (const m of e.movers) if (!m.far) run(e, m, dt);
  }

  // 벽 너머의 것은 그리지 않는다. 가운데와 양옆 세 점 가운데 하나라도 보이면 그린다(유리벽은 지나 본다)
  function sees(c, e) {
    const sp = G.state.space; if (!sp) return true;
    const L = Math.hypot(e.x - c.x, e.z - c.z) || 1, px = -(e.z - c.z) / L * 0.9, pz = (e.x - c.x) / L * 0.9, nx = Math.sin(e.a) * 0.3, nz = Math.cos(e.a) * 0.3;
    for (let s = 0; s < 3; s++) {
      const k = s === 0 ? 0 : s === 1 ? 1 : -1, bx = e.x + nx + px * k, bz = e.z + nz + pz * k, dx = bx - c.x, dz = bz - c.z;
      let hit = false;
      const list = sp.near(Math.min(c.x, bx), Math.min(c.z, bz), Math.max(c.x, bx), Math.max(c.z, bz));
      for (let i = 0; i < list.length; i++) {
        const w = list[i]; if (w.glass || w.top - w.y0 < 2.2 || w.y0 > 0.5) continue;
        const ox = c.x - w.x, oz = c.z - w.z, u = ox * w.cs - oz * w.sn, v = ox * w.sn + oz * w.cs, du = dx * w.cs - dz * w.sn, dv = dx * w.sn + dz * w.cs;
        let t0 = 0, t1 = 1;
        if (du > -1e-9 && du < 1e-9) { if (Math.abs(u) > w.hw) continue; }
        else { const inv = 1 / du; let a = (-w.hw - u) * inv, b = (w.hw - u) * inv; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 >= t1) continue; }
        if (dv > -1e-9 && dv < 1e-9) { if (Math.abs(v) > w.hd) continue; }
        else { const inv = 1 / dv; let a = (-w.hd - v) * inv, b = (w.hd - v) * inv; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 >= t1) continue; }
        if (t0 > 0) { hit = true; break; }
      }
      if (!hit) return true;
    }
    return false;
  }

  /* ── 보는 화면 ── */
  const t = h('h2'), s = h('p'), at = h('output'), btn = (ic, name, fn, cls, text) => h('button', { type: 'button', className: cls || '', 'aria-label': name, title: name, onclick: (ev) => { ev.currentTarget.blur(); fn(); } }, ic && icon(ic), text && h('span', { textContent: text }));
  const prev = btn('back', '앞엣것 보기', () => go(-1), 'lkPrev'), next = btn('back', '다음 것 보기', () => go(1), 'lkNext'), doB = btn(null, '만져 보기', () => act(), 'lkDo main'), redo = btn('undo', '처음대로', () => hand?.reset(), 'lkRedo'), hint = h('small'), dial = h('input', { type: 'range', min: 0, max: 1, step: 0.001, className: 'lkDial', hidden: true, oninput() { dial.style.setProperty('--v', dial.value); dial.on?.(+dial.value); } }), el = h('section', { id: 'look', 'aria-label': '구경거리', hidden: true }, h('div', { className: 'lkCard', 'aria-live': 'polite' }, t, s), dial, h('div', { className: 'lkBar' }, prev, at, next, doB, redo, hint, btn('close', '그만 보기 (Esc)', () => off(), 'lkOff')));
  document.querySelector('#hud').append(el);
  const items = () => on.items, it = () => items()[idx], word = (v) => (typeof v === 'function' ? v(ctx(on)) : v || '');
  let hush = 0; function paint(say) { hush = say ? performance.now() + 4200 : 0; const i = it(), n = items().length, d = i.do; t.textContent = word(i.t) || on.name; s.textContent = say || word(i.s); s.hidden = !s.textContent; prev.hidden = next.hidden = at.hidden = n < 2 || !!i.solo; at.textContent = `${idx + 1}/${n}`; doB.hidden = !d; doB.textContent = d ? word(d.label) || '만져 보기' : ''; redo.hidden = !hand || i.noreset; const coarse = matchMedia('(pointer:coarse)').matches; hint.textContent = hand ? word(i.h) || (coarse ? '두 손가락으로 크게 보기' : '끌어서 움직이기, 빈 곳을 끌면 둘러보기') : coarse ? '' : [n > 1 && '휠로 넘기기', d && 'E로 만지기'].filter(Boolean).join(', '); hand?.stale(); }
  const pose = (i, ox, oy) => poseOf(on.m, i, ox, oy, P, T, Q, innerWidth < innerHeight && !i.tight && !i.cut ? Math.min(i.room || 1, idx ? 1.35 : 1.9) : 1); // 세로로 든 휴대폰에서는 물러난다. 전체를 보는 첫 항목은 더 멀리(room: 뒤에 벽이 나올 때까지)
  // cut: 날아가지 않고 눈을 깜빡이듯 바로 옮겨 간다(망원경 속, 필름 화면). mask: 둥근 구멍으로 들여다보는 그림자
  const veil = h('i', { className: 'lkVeil' }); el.prepend(veil); let snapTo = false, hand = null, pts = new Map(), pinch = 0, mid0 = null; /* hand: 만질 수 있는 구경거리의 손(hand.js) */ const look1 = (i, first) => { el.classList.toggle('round', !!i.mask); if (i.cut || (!first && last?.cut)) { snapTo = true; veil.getAnimations?.().forEach((a) => a.cancel()); veil.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-in' }); } last = i; }; let last = null;
  const lens = {
    cam(dt) {
      if (unsafe()) return off(); hand?.step(dt); const i = it(), room = i.free ?? (hand ? 70 : 24); orbit.x = damp(orbit.x, lim(orbit.tx, -room, room), 9, dt); orbit.y = damp(orbit.y, lim(orbit.ty, -room * 0.6, room * 0.6), 9, dt); let fov = pose(hand && !i.cut ? { ...i, d: (i.d || 0.6) * hand.zoom, at: hand.eye(i) } : i, orbit.x, orbit.y); if (innerWidth < innerHeight) fov = lim(fov * 1.35, 10, 75); if (!hand) Q.multiply(TILT.setFromAxisAngle(X1, -fov * 0.0021)); // 이름표에 가리지 않게 볼 것을 조금 위로
      eased = Math.min(1, eased + dt * 1.9); const k = snapTo ? 1 : 1 - Math.exp(-(2 + eased * 6) * dt); snapTo = false; camera.position.lerp(P, k); camera.quaternion.slerp(Q, k); camera.fov += (fov - camera.fov) * k; camera.updateProjectionMatrix(); me.actor?.show(false); if (!hand && i.live && performance.now() > hush) s.textContent = word(i.s);
    },
    off: () => off(),
  };
  const unsafe = () => { const q = G.state; return G.phone?.on || isOpen() || !!q.chat || !!q.lifts?.riding || !!G.boards?.on || G.floor !== from?.f || me.prof !== from?.prof || me.move > 0 || document.body.classList.contains('entering'); };
  function go(n) { if (!on) return; const l = items().length; if (l < 2) return; idx = (idx + n + l) % l; orbit.tx = orbit.ty = 0; eased = 0.35; hand?.center(); audio.play('page', { gain: 0.35 }); look1(it()); paint(); it().show?.(ctx(on)); }
  function act() { const d = on && it().do; if (!d) return items().length > 1 ? go(1) : undefined; const k = d.k || 'x'; on.hit[k] = performance.now(); on.n[k] = (on.n[k] || 0) + 1; if (d.sfx) audio.play(...[].concat(d.sfx)); const r = d.run?.(ctx(on), on.n[k]); const say = typeof r === 'string' ? r : Array.isArray(d.say) ? d.say[(on.n[k] - 1) % d.say.length] : d.say; if (say !== undefined || r === true) paint(say); }
  async function show(a) {
    const e = list.find((q) => q.act === a); if (!e || on) return; G.release?.(); const f = fl; cssIn ||= sheet(new URL('../../css/look.css', import.meta.url).href, 3000);
    try { await Promise.all([cssIn, e.auto ? auto(e) : build(e)]); } catch { /* 아래에서 알린다 */ } if (!e.g || fl !== f || !me.prof || !free() || G.lens) { if (!e.g) hud.toast('잘 안 보여요. 잠시 뒤에 다시 와 주세요.', 2600); return; }
    on = e; e.g.visible = true; from = { f: G.floor, prof: me.prof }; e.items = typeof e.spec.items === 'function' ? e.spec.items(ctx(e)) : e.spec.items; e.items.forEach(fit); idx = lim(e.spec.first?.(ctx(e)) || 0, 0, e.items.length - 1); orbit = { x: 0, y: 0, tx: 0, ty: 0 }; eased = 0; near0 = camera.near; p0.copy(camera.position); q0.copy(camera.quaternion); const v = camera.fov; G.lend(lens, 1); camera.near = 0.02; camera.position.copy(p0); camera.quaternion.copy(q0); camera.fov = v; hud.setActions([]); hand = e.spec.hand ? e.state.hand : null; pts.clear();
    el.hidden = false; el.classList.toggle('hand', !!hand); document.body.classList.add('looking'); look1(it(), true); paint(); it().show?.(ctx(e)); audio.play('ui_open', { gain: 0.5 }); listen(true); hand?.enter({ camera, it, cursor: (v) => { cv.style.cursor = v; }, text: (v) => { s.textContent = v || word(it().s); s.hidden = !s.textContent; }, paint, go, view: (n) => { if (idx !== n) go(n - idx); }, hit: (k) => { on.hit[k] = performance.now(); on.n[k] = (on.n[k] || 0) + 1; }, blur: (v) => { cv.style.filter = v > 0.3 ? `blur(${v.toFixed(1)}px)` : ''; }, dial: (o) => { dial.hidden = !o; if (!o) return; dial.on = o.on; dial.value = o.v; dial.style.setProperty('--v', o.v); dial.setAttribute('aria-label', o.label); } }); fired('look'); fired('look:' + e.id); if (!e.auto && !seen(e.id)) mark(e);
  }
  function mark(e) { book().s[e.id] = kst().date; save(); const [n, all] = count(fl.f); if (n === all) setTimeout(() => { audio.play('success', { gain: 0.6 }); hud.toast(`${fl.f} 구경거리 ${all}곳을 모두 봤어요.`, 4600); }, 1800); }
  function off() { if (!on) return; const e = on; on = null; listen(false); drag = null; el.hidden = true; document.body.classList.remove('looking'); camera.near = near0; hand?.leave(); hand = null; cv.style.cursor = cv.style.filter = ''; dial.hidden = true; if (G.lens === lens) G.lend(null); e.spec.bye?.(ctx(e)); if (e.auto) drop(e); audio.play('ui_close', { gain: 0.4 }); }

  /* ── 누르고 끌기. 게임의 손보다 먼저 받는다 ── */
  const cv = G.state.renderer?.domElement || document.querySelector('#view'); let roll = 0, rolled = 0;
  const mid = () => { const [a, b] = [...pts.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  const gap = () => { const [a, b] = [...pts.values()]; return Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])); };
  const eat = (ev) => { ev.stopImmediatePropagation(); ev.preventDefault(); };
  const H = [
    [window, 'keydown', (ev) => { if (ev.ctrlKey || ev.metaKey || ev.altKey) return; const c = ev.code; if (c === 'Escape' || c === 'KeyQ') { eat(ev); return off(); } if (hand?.key(c)) return eat(ev); if (c === 'KeyE' || c === 'Enter' || c === 'Space') { if (document.activeElement?.closest?.('#look') && c !== 'KeyE') return ev.stopImmediatePropagation(); eat(ev); return ev.repeat || act(); } if (c === 'ArrowRight' || c === 'ArrowDown') { eat(ev); return go(1); } if (c === 'ArrowLeft' || c === 'ArrowUp') { eat(ev); return go(-1); } }],
    [window, 'wheel', (ev) => { eat(ev); const n = performance.now(), d = (ev.deltaY || ev.deltaX) * (ev.deltaMode ? 33 : 1); if (hand) { if (Math.abs(d) < 3 || n - rolled < 24) return; rolled = n; hand.wheel(d); return; } if (n - rolled > 400 || Math.sign(d) !== Math.sign(roll)) roll = 0; roll += d; if (Math.abs(roll) < 50 || n - rolled < 160) return; rolled = n; go(Math.sign(roll)); roll = 0; }],
    [cv, 'pointerdown', (ev) => { eat(ev); document.activeElement?.blur?.(); if (hand) { pts.set(ev.pointerId, [ev.clientX, ev.clientY]); if (pts.size === 2 && hand.letgo()) { drag = null; pinch = gap(); mid0 = mid(); return; } if (hand.down(ev)) { try { cv.setPointerCapture(ev.pointerId); } catch { /* 없는 손가락 */ } return; } } drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, d: 0, t: performance.now(), ox: orbit.tx, oy: orbit.ty, touch: ev.pointerType !== 'mouse' }; try { cv.setPointerCapture(ev.pointerId); } catch { /* 없는 손가락 */ } }],
    [cv, 'pointermove', (ev) => { ev.stopImmediatePropagation(); if (hand) { if (pts.has(ev.pointerId)) pts.set(ev.pointerId, [ev.clientX, ev.clientY]); if (pinch && pts.size === 2) { const g = gap(); const m = mid(); hand.pinch(pinch / g, m[0], m[1], m[0] - mid0[0], m[1] - mid0[1]); pinch = g; mid0 = m; return; } if (hand.move(ev)) return; } const k = 90 / Math.min(innerWidth, 900); if (drag && drag.id === ev.pointerId) { const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y; drag.d = Math.max(drag.d, Math.hypot(dx, dy)); orbit.tx = drag.ox - dx * k; orbit.ty = drag.oy + dy * k; } else if (!drag && !hand && ev.pointerType === 'mouse') { orbit.tx = (ev.clientX / innerWidth - 0.5) * 16; orbit.ty = (0.5 - ev.clientY / innerHeight) * -9; } }],
    [cv, 'pointerup', (ev) => { ev.stopImmediatePropagation(); pts.delete(ev.pointerId); if (pts.size < 2) pinch = 0; if (hand) { hand.up(ev); drag = null; return; } const g = drag; drag = null; if (g && g.d < 8 && performance.now() - g.t < 500) act(); }],
    [cv, 'pointercancel', (ev) => { ev.stopImmediatePropagation(); pts.delete(ev.pointerId); pinch = 0; hand?.up(ev); drag = null; }],
  ];
  function listen(v) { for (const [o, n, fn] of H) v ? o.addEventListener(n, fn, { capture: true, passive: false }) : o.removeEventListener(n, fn, { capture: true }); }

  // 뒷벽을 뚫고 물러나지 않게: 물러날 자리가 모자라면 다가서고 그만큼 넓게 본다
  function fit(i) { const d = i.d || 0.6, free = (far) => { poseOf(on.m, i, 0, 0, P, T, Q, far); return G.state.space.ray(T.x + (P.x - T.x) * 0.3, T.y, T.z + (P.z - T.z) * 0.3, P.x, P.y, P.z, 0.12, 1.9); }; if (i.cut) return; i.room = Math.max(1, (0.3 + free(1.9) * 0.7) * 1.9 - 0.1); if (d < 0.7) return; const fov = poseOf(on.m, i, 0, 0, P, T, Q), t = G.state.space.ray(T.x + (P.x - T.x) * 0.08, T.y, T.z + (P.z - T.z) * 0.08, P.x, P.y, P.z, 0.12, 1.9); if (t >= 1) return; i.tight = 1; i.d = Math.max(0.4, d * (0.08 + t * 0.92) - 0.06); i.fov = Math.min(74, 2 * Math.atan(Math.tan(fov * Math.PI / 360) * d / i.d) * 180 / Math.PI); }

  /* ── 원래 있던 물건을 곱게 다시 그려 가까이 보기 ── */
  async function auto(e) { const [{ PROPS }, { AUTO }] = await Promise.all([import('../world/props.js'), import('./auto.js')]); const p = e.auto, b = new Batch(); b.S = 2048; b.fine = MODE.lite ? 1.6 : 2.2; b.stack = [e.m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.004))]; e.hit = {}; e.n = {}; PROPS[p.name](b, { ...p.o }); e.spec = { items: AUTO[p.name](p.o, { room: e.room, f: fl.f, h: fl.h }) }; const g = await bake(b); e.movers = []; if (!list.includes(e)) return trash(g); e.g = g; g.name = 'look'; fl.group.add(g); }

  return {
    floor(x) { if (fl === x) return; if (on) off(); const was = fl; fl = x; if (was && MODE.lite) forget(was); list = x ? prep(x).list : []; },
    update, show, off, reset() { off(); }, prep, pump, forget, get on() { return !!on; }, get list() { return list; }, build, get at() { return on && { id: on.id, i: idx }; }, go, act, count, seen,
  };
}
