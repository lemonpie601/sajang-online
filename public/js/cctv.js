// CCTV: 천장 구석에 달린 카메라로 사옥을 작은 화면에 본다. 켜 둔 동안에만 초당 몇 장씩 그린다.
// 그림판을 따로 두지 않는다. 한 장면을 그리기 직전에 게임 화면의 왼쪽 아래에 작게 그려서 옮겨 담고, 곧바로 그 위에 원래 장면이 덮인다.
// 다른 층은 엘리베이터가 쓰는 것과 같은 층 창고(지금 층 + 하나)를 빌린다. 그래서 켜 두어도 그래픽 메모리가 층을 오갈 때보다 늘지 않는다.
import * as THREE from 'three';
import { Actor } from './actor.js';
import { newFrame } from './avatar.js';
import { Npcs } from './npcs.js';
import { ORDER } from './elevator.js';
import { createSet } from './cctvset.js';
import { planOf } from './world/building.js';
import { LF, MODE } from './world/materials.js';
import { canEnter } from './shared.js';

// 카메라: [id, 이름, 다는 자리 x, y(도면의 픽셀), 보는 쪽(도, 0 아래 90 오른쪽), 내려다보는 각도]. 화장실, 휴게실, 청소 도구실, 닫힌 층에는 없다. 화이트보드가 있는 방에서는 판의 앞면이 보이는 쪽에 단다
const PLAN = {
  '1F': [['gate', '정문', 1262, 1244, 232], ['desk', '안내데스크', 712, 972, 306], ['cafe', '카페', 942, 425, 222], ['store', '편의점', 343, 168, 45], ['board', '게시판 앞', 343, 682, 138]],
  '2F': [['strategy', '전략기획실', 620, 166, 335, 24], ['creative', '크리에이티브팀', 1230, 471, 228, 24], ['hall2', '중앙 복도', 461, 785, 126], ['meetA', '회의실 A', 344, 815, 46], ['meetB', '회의실 B', 1493, 815, 302]],
  '3F': [['special', '특수사업부', 341, 179, 48], ['records', '기록관리실', 1495, 474, 228], ['hall3', '중앙 복도', 597, 774, 128], ['archive', '문서 보관실', 1291, 951, 250], ['reading', '자료 열람실', 1119, 707, 118]],
  RF: [['garden', '옥상정원', 485, 710, 135], ['bench', '정원 벤치', 1318, 311, 262], ['yard', '승강장 앞', 1340, 710, 236]],
};
export const CAMS = Object.entries(PLAN).flatMap(([f, l]) => l.map(([id, name, px, py, yaw, tilt = 25]) => ({ id, f, name, px, py, yaw, tilt })));
export const camsOf = (rank) => CAMS.filter((c) => canEnter(rank, c.f));

const PIC = [480, 270], WALK = [0, 2.35, 4.7, 0], TELL_MS = 700;

// host: 게임의 {장면, 그리개, 조명, 하늘, 간부, 엘리베이터, 반사, 물건(IA), 서버, 나, 사원들, 지어 둔 층(built)…}. things() 는 내 층에 놓인 물건 그림, now() 는 지금의 {ph, night, view, lamp, mood}, shut() 은 술래라 CCTV 가 닫혀 있나
export function createCctv(host) {
  const { scene, renderer, light, sky, npcs, lifts, reflect, net, me, people, hidden, built } = host, V3 = THREE.Vector3;
  const eye = new THREE.PerspectiveCamera(62, PIC[0] / PIC[1], 0.08, 260), cast = new THREE.Group(), others = new Npcs(cast), set = createSet({ net, hidden, IA: host.IA, cast, eye }), folk = new Map(); // folk: 다른 층 화면에 나오는 사원들 {id: {a 사람, hand 손에 든 것}}
  let on = null, last = 0, told = null, toldAt = 0, home = null, cost = 0, ready = null, state = '';
  const say = (s) => { if (on && s !== state) { state = s; on.state?.(s); } };

  /* ── 서버에 어느 층을 보고 있는지 알린다. 내 층은 이미 다 받고 있다 ── */
  function tell(now, force) {
    if (net.solo) return; if (me.f !== home) { home = me.f; told = null; } // 층을 옮기면 서버가 잊는다
    const want = on && !document.hidden && !host.shut() && on.cam.f !== me.f ? on.cam.f : null; if (want === told || !net.live || (!force && now - toldAt < TELL_MS)) return; if (want || told) net.send({ t: 'cam', f: want }); told = want; toldAt = now;
  }
  net.on('cam', ({ f, l }) => { for (const [id, x, y, z, h, a, s] of l || []) { const e = people.get(id); if (!e) continue; e.f = f; host.setAt(e, { x, y, z, h }, true); e.pose = a; e.s = s ?? null; e.move = 0; folk.get(id)?.a.pos.copy(e.pos); } });
  net.on('welcome', () => { told = null; toldAt = 0; }); net.on('down', () => { told = null; });
  document.addEventListener('visibilitychange', () => tell(performance.now(), true));

  /* ── 보기 시작하고 그만두기 ── canvas 는 앱의 2D 그림판, state(말) 은 wait 여는 중 | live 나오는 중 | off 3D 를 못 그림 | shut 숨바꼭질의 술래라 닫힘 */
  function open(canvas, id, tellState) {
    const cam = CAMS.find((c) => c.id === id) || CAMS[0], my = { canvas, g: canvas.getContext('2d', { alpha: false }), cam, state: tellState }; if (on?.cam.f !== cam.f) clear(); on = my; state = ''; last = 0; ready = null; aim(cam); set.watch(host.shut() || cam.f === me.f ? null : cam.f); canvas.width = PIC[0]; canvas.height = PIC[1]; say(host.shut() ? 'shut' : renderer ? 'wait' : 'off'); tell(performance.now(), true);
    return { cam, close() { if (on !== my) return; on = null; clear(); tell(performance.now(), true); }, count: () => count(cam.f) };
  }
  const bye = (q) => { q.a.dispose(); q.hand?.dispose(); };
  function clear() { set.watch(null); for (const q of folk.values()) bye(q); folk.clear(); for (const e of others.list) e.b.dispose(); others.list = []; others.fl = null; }
  const count = (f) => [...people.values()].filter((e) => e.f === f && !hidden.has(e.id)).length + (me.prof && me.f === f ? 1 : 0);
  function aim(c) { const P = planOf(c.f), a = c.yaw * Math.PI / 180, t = c.tilt * Math.PI / 180, x = P.x(c.px), z = P.z(c.py), y = P.F.h - 0.32; eye.position.set(x, y, z); eye.lookAt(x + Math.sin(a) * Math.cos(t), y - Math.sin(t), z + Math.cos(a) * Math.cos(t)); eye.updateMatrixWorld(); }

  /* ── 한 프레임을 시작할 때마다 부른다. 때가 되었으면 한 장 그린다 ── */
  function tick() {
    if (!on) { if (told) tell(performance.now()); return; } const now = performance.now(), f = on.cam.f; tell(now); if (host.shut()) { if (state !== 'shut') { clear(); on.g.fillRect(0, 0, ...PIC); say('shut'); } return; } if (state === 'shut') say(renderer ? 'wait' : 'off'); set.watch(f === me.f ? null : f); if (!renderer) return;
    if (!on.canvas.isConnected) { if (on.seen) { on = null; clear(); } return; } on.seen = true; let x = built.get(f);
    if (!x) { say('wait'); ready = null; if (!lifts.riding) host.prepare(f); return; } // 엘리베이터가 움직이는 동안에는 그 층이 먼저다
    const gap = Math.max(MODE.lite ? 480 : 205, cost * 7), age = Math.min(0.6, (now - last) / 1000); if (now - last < gap) return;
    if (f !== me.f && ready !== x) { if (on.warm !== x) { on.warm = x; lifts.land(x); const my = on, done = () => { if (on === my) ready = x; }; Promise.race([renderer.compileAsync(x.group, eye, scene).catch(() => {}), new Promise((ok) => setTimeout(ok, 2500))]).then(done, done); } return; }
    last = now; const t0 = performance.now(); if (f !== me.f) there(x, age); else { if (others.fl || folk.size) clear(); here(); } const ms = performance.now() - t0; cost = cost ? cost * 0.8 + ms * 0.2 : ms; stats.ms = cost; stats.n++; say('live');
  }
  const stats = { ms: 0, n: 0 };

  // 게임 화면 구석에 작게 그려서 앱의 그림판으로 옮긴다
  function shoot() {
    const el = renderer.domElement, pr = renderer.getPixelRatio(), k = Math.min(1, el.width / PIC[0], el.height / PIC[1]), w = Math.floor(PIC[0] * k), h = Math.floor(PIC[1] * k), v = renderer.getViewport(new THREE.Vector4()); for (const m of reflect?.meshes || []) if (m.material.userData.refl) m.material.userData.refl.value = 0;
    renderer.setViewport(0, 0, w / pr, h / pr); renderer.setScissor(0, 0, w / pr, h / pr); renderer.setScissorTest(true); renderer.render(scene, eye); renderer.setScissorTest(false); renderer.setViewport(v);
    on.g.drawImage(el, 0, el.height - h, w, h, 0, 0, PIC[0], PIC[1]);
  }
  // 그림 한 장짜리 사람을 카메라 쪽으로 돌려 세운다
  const face = (b) => { const p = b.root.position; b.root.rotation.set(0, Math.atan2(eye.position.x - p.x, eye.position.z - p.z), 0); };

  // 내가 있는 층: 지금 장면을 그대로 쓴다. 바꾼 것은 되돌리거나, 뒤이어 도는 갱신이 다시 맞춘다
  function here() {
    const back = [], hide = (o) => { if (o.visible) { o.visible = false; back.push(() => { o.visible = true; }); } }, turn = (b) => { const r = b.root.rotation.clone(); face(b); back.push(() => b.root.rotation.copy(r)); };
    for (const e of [me, ...people.values()]) { const a = e.actor; if (!a || (e !== me && !a.root.visible)) continue; const was = [a.root.visible, a.isBack, a.flip, a.flipTo, a.u.uFade.value], c = a.u.tint.value, y = a.shadow.position.y - 0.012; a.show(true); a.u.uFade.value = 1; a.update(0, eye.position, y, [c.r, c.g, c.b]); a.mesh.scale.x = Math.abs(a.mesh.scale.x) * a.aim; back.push(() => { [, a.isBack, a.flip, a.flipTo, a.u.uFade.value] = was; a.show(was[0]); });
      if (e.hand?.root.visible) if (e === me && host.now().view === 1) hide(e.hand.root); else turn(e.hand); }
    for (const e of npcs.list) if (e.ok) { const u = e.b.u.uFade, k = u.value; u.value = 1; back.push(() => { u.value = k; }); turn(e.b); } for (const b of host.things()) turn(b);
    if (MODE.lite) for (const o of scene.children) if (o.isGroup) o.traverse((m) => { if (m.isMesh && !m.visible && m.name !== 'screen-off' && m.geometry?.boundingSphere) { m.visible = true; back.push(() => { m.visible = false; }); } });
    try { shoot(); } finally { for (const f of back.reverse()) f(); }
  }

  // 다른 층: 층 그림, 전등 빛, 하늘을 잠깐 바꿔 끼우고 그 층 사람만 세운다
  function there(x, dt) {
    x.used = performance.now(); const { ph, night, lamp, mood } = host.now(), F = x.F, roof = !!F.roof, tint = tintOf(x, ph, night); crowd(x, dt, tint);
    const s = light.sun, h = light.hemi, sh = s.shadow, sc = sh.camera, keep = { env: scene.environment, ei: scene.environmentIntensity, bg: scene.background, p: s.position.clone(), c: s.color.clone(), i: s.intensity, hc: h.color.clone(), hg: h.groundColor.clone(), hi: h.intensity, g: light.lampGain, need: sh.needsUpdate, rNeed: renderer.shadowMap.needsUpdate, si: sh.intensity, box: [sc.left, sc.right, sc.top, sc.bottom], lf: LF.uLF.value, r: LF.uLFr.value.clone(), k: LF.uLFk.value, h: LF.uLFh.value };
    const off = scene.children.filter((o) => o.visible && !o.isLight && o !== sky.group && o !== s.target); for (const o of off) o.visible = false;
    let unlend = null; try {
      light.set({ night, outdoor: roof, basement: !!F.basement, w: x.w, d: x.d }); if (!roof) { h.color.set(mood.color); h.intensity = (night ? 0.28 : 0.5) * mood.hemi + (MODE.lite ? 0.75 : 0); } sh.needsUpdate = false; renderer.shadowMap.needsUpdate = false; sh.intensity = 0; // 그림자는 내 층의 것이라 쓰지 않는다
      LF.uLF.value = x.lightmap.tex; LF.uLFr.value.set(...x.lightmap.rect); LF.uLFh.value = x.h; LF.uLFk.value = light.lampGain * (roof || F.basement ? 1 : lamp); for (const m of x.group.children) if (m.material?.userData.refl) m.material.userData.refl.value = 0; unlend = host.shade?.(x);
      sky.set(ph, host.UP[x.f], true); scene.background = new THREE.Color('#9fb4c6'); x.group.visible = true; scene.add(x.group, cast); shoot();
    } finally {
      scene.remove(x.group, cast); for (const o of off) o.visible = true; scene.environment = keep.env; scene.environmentIntensity = keep.ei; scene.background = keep.bg; s.position.copy(keep.p); s.color.copy(keep.c); s.intensity = keep.i; h.color.copy(keep.hc); h.groundColor.copy(keep.hg); h.intensity = keep.hi; light.lampGain = keep.g; sh.needsUpdate = keep.need; renderer.shadowMap.needsUpdate = keep.rNeed; sh.intensity = keep.si; [sc.left, sc.right, sc.top, sc.bottom] = keep.box; sc.updateProjectionMatrix();
      LF.uLF.value = keep.lf; LF.uLFr.value.copy(keep.r); LF.uLFk.value = keep.k; LF.uLFh.value = keep.h; unlend?.(); sky.set(ph, host.UP[me.f], me.f !== 'B1');
    }
  }
  // 자리의 빛을 사람 그림에도 준다 (game.js 의 lightAt 과 같은 셈, 다른 층용)
  const tintOf = (x, ph, night) => (px, pz) => { const [r, g, b] = x.lightmap.at(px, pz), out = (!!x.F.roof && !/evhall|storage/.test(x.roomAt(px, pz)?.id || '')) || (x.f === '1F' && pz > x.d / 2), base = out ? (night ? [0.36, 0.4, 0.56] : ph === 'dusk' ? [0.86, 0.72, 0.68] : [1, 1, 1]) : night ? [0.5, 0.48, 0.47] : [0.66, 0.65, 0.64], k = night ? 0.62 : 0.5; return [Math.min(1.04, base[0] + r * k), Math.min(1.03, base[1] + g * k), Math.min(1.02, base[2] + b * k)]; };
  const cone = new THREE.Frustum(), mat = new THREE.Matrix4(), ball = new THREE.Sphere(new V3(), 0.9);
  function crowd(x, dt, tint) {
    newFrame(); if (others.fl !== x) others.setFloor(x, x.space); others.update(dt, Date.now(), eye.position, tint); cone.setFromProjectionMatrix(mat.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)); set.update(x, cone, tint);
    const now = performance.now(), list = []; for (const e of people.values()) if (e.f === x.f && !hidden.has(e.id)) { const v = (now - e.at) / 1000 < 1.4 ? WALK[e.move] * dt : 0; if (v) { const nx = e.to.x + Math.sin(e.hTo) * v, nz = e.to.z + Math.cos(e.hTo) * v; if (x.space.ray(e.to.x, 0.9, e.to.z, nx, 0.9, nz, 0.1, 0.5) >= 1) { e.to.x = nx; e.to.z = nz; } } if (e.s != null && x.seats[e.s]) { host.seatAt(e.to, x.seats[e.s]); e.hTo = x.seats[e.s].h; } ball.center.set(e.to.x, e.to.y + 0.8, e.to.z); if (cone.intersectsSphere(ball)) list.push([ball.center.distanceToSquared(eye.position), e]); }
    list.sort((a, b) => a[0] - b[0]); list.length = Math.min(list.length, MODE.lite ? 6 : 10); const keep = new Set(list.map(([, e]) => e.id)); for (const [id, q] of folk) if (!keep.has(id)) { bye(q); folk.delete(id); }
    for (const [, e] of list) {
      let q = folk.get(e.id); if (!q) { q = { a: new Actor(cast, e.prof, { k: 0.34, lazy: true }) }; q.a.cctv = true; q.a.pos.copy(e.to); q.a.heading = q.a.lastH = e.hTo; folk.set(e.id, q); } const a = q.a, k = a.pos.distanceTo(e.to) > 4 ? 1 : 1 - Math.exp(-8 * dt); a.pos.lerp(e.to, k); let d = e.hTo - a.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); a.heading += d * (1 - Math.exp(-10 * dt)); a.move = e.move && now - e.at > 2400 ? 0 : e.move; a.setPose(e.pose); a.show(true);
      e.pos.copy(a.pos); a.update(dt, eye.position, e.s != null ? a.pos.y : Math.min(a.pos.y, x.space.ground(a.pos.x, a.pos.z, a.pos.y + 0.1)), tint(a.pos.x, a.pos.z)); set.hold(q, e);
    }
  }
  return { open, tick, count, stats, get floor() { return on?.cam.f ?? null; }, reset() { on = null; clear(); told = null; },
    // 카메라 때문에만 짓고 있는 층. 엘리베이터나 계단이 부른 층보다 뒤로 미룬다
    get spy() { const f = on?.cam.f; return f && f !== me.f && !(lifts.riding && ORDER[lifts.riding.target] === f) ? f : null; } };
}
