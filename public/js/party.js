// 새해맞이와 밤 불꽃놀이: 새해 카운트다운은 서버 시각으로 맞추고, 밤에는 옥상에서 언제든 불꽃놀이를 쏘아 올릴 수 있다.
import * as THREE from 'three';
import { Fireworks, glow } from './effects.js';
import { createWishes } from './wishes.js';
import { newYear } from './time.js';
import { Billboard } from './actor.js';
import { itemCanvas } from './itemart.js';
const ROOF = 'RF', MAX = 520, G = 2.6, COOL = 2000, SHOW_SEC = 45;

export function createParty({ scene, camera, audio, net, me, people, hidden, marks, pose, lite, night, toast }) {
  const fire = new Fireworks(scene), box = document.querySelector('#count'), num = document.querySelector('#countN'), sub = document.querySelector('#countT');
  const wishes = createWishes({ scene, net, me, hidden, audio }); let shown = null, last = 0, heard = 0, stand = null, sparks = null, carry = 0, showUntil = 0, showStart = 0, lastFire = 0;

  /* ── 숫자판 ── */
  function show(n, text = '') {
    const key = `${n}${text}`; if (shown === key) return; shown = key;
    if (n === null) { try { box.hidePopover?.(); } catch {} box.hidden = true; return; }
    num.textContent = n; sub.textContent = text; box.className = text ? 'year' : ''; box.hidden = false;
    if (box.showPopover) { try { if (!box.matches(':popover-open')) box.showPopover(); } catch {} } // 창이 떠 있어도 그 위에
    if (!text) { num.style.animation = 'none'; void num.offsetWidth; num.style.animation = ''; }
  }
  let baked = false;
  const bake = () => { if (!baked) baked = audio.ahead?.(['count_tick', 'count_zero', 'hooray', 'firework_launch', 'firework_burst']) ?? true; };
  function count(ny) {
    if (!baked && (ny?.rest < 150_000 || ny?.fire)) bake();
    if (ny?.rest > 0 && ny.rest <= 10_000) { const n = Math.ceil(ny.rest / 1000); if (shown !== `${n}`) { show(n); audio.play('count_tick', { gain: 0.9, rate: n <= 3 ? 1.12 : 1 }); } return; }
    if (ny?.fire && ny.since < 6000) { if (shown !== `${ny.year}새해 복 많이 받으세요`) { show(ny.year, '새해 복 많이 받으세요'); if (ny.since < 2500) { audio.play('count_zero'); audio.play('hooray', { gain: me.f === ROOF ? 0.9 : 0.5 }); } } return; }
    if (shown !== null) show(null);
  }

  /* ── 스파클러 ── 옥상의 밤에는 든 사람마다 불꽃이 튄다. 점 묶음 하나로 모두를 그린다 */
  function make() {
    const cap = lite() ? 220 : MAX, g = new THREE.BufferGeometry(), pos = new Float32Array(cap * 3).fill(-99), col = new Float32Array(cap * 3); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.PointsMaterial({ map: glow(), size: 0.11, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }), p = new THREE.Points(g, m); p.frustumCulled = false; scene.add(p); sparks = { cap, g, pos, col, p, v: new Float32Array(cap * 3), t: new Float32Array(cap), life: new Float32Array(cap), next: 0, live: 0 };
  }
  const tips = [];
  function sparkle(dt) {
    tips.length = 0; if (me.f === ROOF && night()) for (const e of [me, ...people.values()]) if (e.i === 'sparkler' && e.f === ROOF && e.hand?.root.visible && !(e !== me && hidden.has(e.id))) tips.push(e);
    if (!tips.length && !sparks?.live) { if (sparks) sparks.p.visible = false; return; } if (!sparks) make(); const s = sparks; s.p.visible = true;
    // 사람이 많으면 한 사람 몫을 줄여서 점의 수를 넘기지 않는다
    if (tips.length) { carry += Math.min(tips.length * 60, s.cap / 0.42) * dt; for (; carry >= 1; carry--) { const e = tips[(Math.random() * tips.length) | 0], r = e.hand.root.position, k = s.next = (s.next + 1) % s.cap, j = k * 3, u = Math.random() * 2 - 1, a = Math.random() * 6.283, q = Math.sqrt(1 - u * u), v = 0.35 + Math.random() * 0.95, h = (e.hand.ph || 0.4) * (e.hand.scale || 1) * 0.72; if (s.life[k] > 0) s.live--; s.pos[j] = r.x; s.pos[j + 1] = r.y + h; s.pos[j + 2] = r.z; s.v[j] = q * Math.cos(a) * v; s.v[j + 1] = u * v + 0.35; s.v[j + 2] = q * Math.sin(a) * v; s.t[k] = 0; s.life[k] = 0.2 + Math.random() * 0.4; s.live++; } }
    for (let k = 0; k < s.cap; k++) { if (!(s.life[k] > 0)) continue; const j = k * 3; if ((s.t[k] += dt) >= s.life[k]) { s.life[k] = 0; s.live--; s.pos[j + 1] = -99; s.col[j] = s.col[j + 1] = s.col[j + 2] = 0; continue; } s.v[j + 1] -= G * dt; for (let i = 0; i < 3; i++) s.pos[j + i] += s.v[j + i] * dt; const f = 1 - s.t[k] / s.life[k]; s.col[j] = f; s.col[j + 1] = f * (0.55 + 0.4 * f); s.col[j + 2] = f * f * 0.65; }
    s.g.attributes.position.needsUpdate = s.g.attributes.color.needsUpdate = true;
  }
  // 받아 가는 자리에 꽂혀 있는 스파클러 몇 개
  function stock(fl) { for (const b of stand || []) b.dispose(); stand = null; const a = fl?.f === ROOF && fl.acts.find((q) => q.take); if (!a) return; stand = [-0.17, 0, 0.17].map((d, i) => { const b = new Billboard(scene), cv = itemCanvas('sparkler', 256), put = () => { if (b.mat) b.image(cv, 256 / 0.46, 1); }; put(); if (!cv.ready) cv.onready = put; b.at = [a.x + d, (a.top || 0.6) - 0.04 + (i === 1 ? 0.05 : 0), a.z]; b.show(true); b.shadow.visible = false; return b; }); }

  /* ── 밤 불꽃놀이 및 환호 ── */
  const manual = () => night() && performance.now() < showUntil;
  const isNewYear = (now) => !!newYear(now)?.fire;
  const open = () => me.f === ROOF && (isNewYear() || manual());
  const canFire = () => me.f === ROOF && night();
  const launchSound = () => audio.play('firework_launch', { gain: 0.42 });
  function volley(n = 2) {
    bake();
    fire.shoot(launchSound);
    for (let i = 1; i < n; i++) setTimeout(() => { if (me.f === ROOF && (isNewYear() || manual())) fire.shoot(launchSound); }, i * 240);
  }
  function launch(sec = SHOW_SEC) {
    if (!canFire()) return false;
    const t = performance.now();
    if (t - lastFire < 1200) return false;
    lastFire = t;
    const was = manual() || isNewYear();
    if (!manual()) showStart = t;
    showUntil = t + Math.max(15, Math.min(180, sec)) * 1000;
    volley(lite() ? 1 : 2);
    if (!net.solo) net.send({ t: 'do', k: 'firework', n: Math.min(999, sec) });
    toast?.(was ? '밤하늘에 불꽃을 더 쏘아 올렸어요!' : '밤하늘에 불꽃놀이를 시작했어요!', 2600);
    return true;
  }
  function heardFire(e, sec = SHOW_SEC) {
    if (me.f !== ROOF || !night()) return;
    const t = performance.now(), was = manual() || isNewYear();
    if (!manual()) showStart = t;
    showUntil = Math.max(showUntil, t + Math.max(15, Math.min(180, sec || SHOW_SEC)) * 1000);
    volley(1);
    if (!was && e?.prof?.name) toast?.(`${e.prof.name} 사원이 옥상에서 불꽃놀이를 쏘아 올렸어요!`, 3200);
  }
  function stopFire() { showUntil = 0; }
  function fx(e) { const p = e.pos; for (const [k, n] of [['★', 6], ['♪', 3]]) marks.burst(p.x, p.y + 1.5, p.z, k, lite() ? n >> 1 : n); const t = performance.now(); if (e === me || t - heard > 420) { heard = t; audio.play('hooray', { x: p.x, z: p.z, gain: e === me ? 0.55 : 0.4, rate: 0.94 + Math.random() * 0.14 }); } }
  return {
    floor(fl) { stock(fl); wishes.floor(fl); }, wishes,
    get open() { return open(); },
    get canFire() { return canFire(); },
    get manual() { return manual() && !isNewYear(); },
    get since() { const ny = newYear(); if (ny?.fire) return ny.since; return manual() ? Math.max(0, performance.now() - showStart) : null; },
    launch, heardFire, stopFire,
    cheer() { const t = performance.now(); if (!open() || t - last < (people.size > 40 ? COOL * 2 : COOL)) return; last = t; if (!me.seat && me.pose !== 'joy') pose('joy'); fx(me); net.send({ t: 'do', k: 'hooray', n: 0 }); },
    heard(e) { if (me.f === ROOF) fx(e); },
    update(dt, now, inside) {
      const ny = newYear(now); if (inside) count(ny); else if (shown !== null) show(null);
      if (!night() && showUntil) showUntil = 0;
      const onManual = manual(), firing = (Boolean(ny?.fire) || onManual) && me.f === ROOF;
      fire.update(dt, firing, camera, () => audio.play('firework_burst', { gain: 0.7 }), launchSound, { lite: lite(), rush: Boolean(ny?.fire && ny.since < 25_000) || (onManual && performance.now() - showStart < 4500) });
      if (stand) for (const b of stand) { b.u.tint.value.setRGB(1, 1, 1); b.place(...b.at, camera.position.x, camera.position.z); } sparkle(dt);
    },
  };
}
