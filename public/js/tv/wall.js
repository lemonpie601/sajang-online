// 벽 TV에서 진짜로 나오는 유튜브. 재생기는 3D 그림 안에 넣을 수 없어서, 캔버스 위의 재생기를 카메라에 맞춰 기울여 TV 화면 자리에 꼭 맞춘다.
// 유튜브 규칙: 재생기 앞에 아무것도 겹치지 않는다, 절반 넘게 보일 때만 저절로 튼다, 보이지 않는 재생기로 소리만 내지 않는다, 한 번에 하나만.
// 그래서 TV가 벽이나 가구에 가리거나 등 뒤에 있으면 구석의 작은 화면(mini)으로 옮기고, 앞을 지나는 사람은 흐리게, 겹치는 단추는 잠깐 숨긴다.
import * as THREE from 'three';
import { h, toast } from '../ui.js';
import { icon } from '../icons.js';
import { createReel } from './reel.js';
const NEAR = 8, FAR = 10.5, FULL = 2.2; // 이 안에 들어오면 켜고, 이보다 멀어지면 끈다. FULL 안에서는 제 소리(m)
const COLS = 7, ROWS = 5, SIZE = { lite: 640, low: 640 }; // 얼마나 보이는지 재는 점, 재생기의 폭(px)
const FADE = ['.hSign', '.hTools', '#hNet', '.hTodo', '#hItem', '#plBtn', '#plLines', '#chatlog', '#say', '#hStick', '.hThumbs', '#hActs', '#hTick', '#hCross', '#tbVol', '#banner', '#count']; // 겹치면 숨기는 것
const POPS = ['#hMenu', '#phone', '#emotes', '#hChat', '#hTalk', '#hOffer', '.plPane:not([hidden])', '#ranges', '#hTasks', '#phPing']; // 겹치면 영상이 비켜 가는 것

// c: { G, camera, me, people, hidden, npcs, audio, space, fl, busy, aim, coarse, view, yaw, settings, quality }
export function createWall(c, tv) {
  const { G, camera, me, people, audio, settings } = c, $ = (q) => document.querySelector(q), coarse = c.coarse;
  const reel = createReel({ length: (v, n) => now.id && tv.length(now.id, v, n) }), show = h('div', { className: 'tbShow' }), name = h('b'), box = h('div', { id: 'tube', hidden: true }, show);
  const bar = h('div', { className: 'tbBar' }, name, h('button', { type: 'button', 'aria-label': '크게 보기', title: '크게 보기', onclick: () => { G.sfx('ui_click'); tv.watch(now.id); } }, icon('max')), h('button', { type: 'button', 'aria-label': '작은 화면 끄기', title: '끄기', onclick: () => { G.sfx('ui_click'); now.shut = true; } }, icon('close'))); box.append(bar); document.body.append(box); reel.home(show);
  // now: 지금 켜 둔 TV. mode '' 안 보임, 'wall' 벽, 'mini' 구석. met: 이 영상을 벽에서 한 번 보았다, shut: 작은 화면을 껐다, lent: 크게 보기 창이 빌려 갔다
  const now = { id: null, v: null, mode: '', met: '', shut: false, lent: false, out: 0, clear: true, gone: 0, pops: false, rect: null, ducked: false, lean: false };
  const P = new THREE.Matrix4(), M = new THREE.Matrix4(), S = new THREE.Matrix4(), q4 = new THREE.Vector4(), a3 = new THREE.Vector3(), nrm = new THREE.Vector3(), dirs = new THREE.Vector3(); let size = 960, tall = 540, polled = -1e9, looked = -1e9, rays = -1e9, said = null, killed = 0;
  const wide = () => SIZE[c.quality()] || 960;

  /* ── TV 화면 자리 ── 재생기의 px 를 TV 면의 m 로, 다시 카메라를 거쳐 화면의 px 로 옮기는 행렬 하나 */
  function project(v) {
    camera.updateMatrixWorld(); P.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(v.mesh.matrixWorld); const W = innerWidth / 2, H = innerHeight / 2;
    S.set(v.w / size, 0, 0, -v.w / 2, 0, -v.h / tall, 0, v.h / 2, 0, 0, 1, 0, 0, 0, 0, 1); M.set(W, 0, 0, W, 0, -H, 0, H, 0, 0, 1, 0, 0, 0, 0, 1).multiply(P).multiply(S); const e = M.elements;
    return [e[0], e[1], 0, e[3], e[4], e[5], 0, e[7], 0, 0, 1, 0, e[12], e[13], 0, e[15]];
  }
  // 몇 군데의 점으로 화면에 드는 만큼(in 0~1)과 덮는 네모(rect)를 잰다
  const dots = []; for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) dots.push([0.02 + 0.96 * i / (COLS - 1), 0.03 + 0.94 * j / (ROWS - 1)]);
  const world = (v, u, w, out = a3) => out.set((u - 0.5) * v.w, (0.5 - w) * v.h, 0.02).applyMatrix4(v.mesh.matrixWorld);
  function measure(v) {
    nrm.set(0, 0, 1).transformDirection(v.mesh.matrixWorld); dirs.copy(camera.position).sub(v.mesh.getWorldPosition(a3)); const face = dirs.dot(nrm) / (dirs.length() || 1); let k = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const W = innerWidth, H = innerHeight;
    for (const [u, w] of dots) { q4.set((u - 0.5) * v.w, (0.5 - w) * v.h, 0, 1).applyMatrix4(P); if (q4.w < 0.05) continue; const x = (q4.x / q4.w + 1) / 2 * W, y = (1 - q4.y / q4.w) / 2 * H; if (x > 0 && x < W && y > 0 && y < H) k++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { face, in: k / dots.length, rect: k ? [Math.max(0, x0), Math.max(0, y0), Math.min(W, x1), Math.min(H, y1)] : null };
  }
  // 벽, 기둥, 가구가 가리나. 화면 안의 점만 본다
  function open(v) { const s = c.space(), p = camera.position; for (let i = 0; i < dots.length; i += 2) { world(v, ...dots[i]); q4.set(a3.x, a3.y, a3.z, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix); if (q4.w < 0.05 || Math.abs(q4.x) > q4.w || Math.abs(q4.y) > q4.w) continue; if (s.ray(p.x, p.y, p.z, a3.x, a3.y, a3.z) < 0.97) return false; } return true; }

  /* ── 어느 TV를 켤까 ── 같은 방의 가장 가까운 것 하나 */
  function pick() {
    if (!me.prof || settings.tvVideo === false || now.lent) return null; let best = null, bd = 1e9;
    for (const v of tv.views) { if (v.fl !== c.fl() || v.fl.f !== me.f) continue; const sh = tv.shown(v.id); if (!sh.on || tv.what(v.id) !== 'tube' || !sh.y || tv.over(sh.y) || failed === `${sh.y.v}${sh.y.at}`) continue; v.mesh.getWorldPosition(a3); nrm.set(0, 0, 1).transformDirection(v.mesh.matrixWorld); const dx = me.pos.x - a3.x, dz = me.pos.z - a3.z, d = Math.hypot(dx, dz) - (now.v === v ? 0.6 : 0); if (d > (now.v === v ? FAR : NEAR) || dx * nrm.x + dz * nrm.z < 0.05 || d >= bd) continue; if (c.space().walled(me.pos.x, me.pos.z, a3.x + nrm.x * 0.1, a3.z + nrm.z * 0.1)) continue; best = { v, y: sh.y, d: Math.hypot(dx, dz) }; bd = d; }
    return best;
  }
  let failed = '';
  const hit = (a, b) => a && b && a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1], rectOf = (e) => { if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return r.width && r.height ? [r.left, r.top, r.right, r.bottom] : null; };
  const pops = () => { const out = POPS.map((q) => rectOf($(q))).filter(Boolean); if ($('#say')?.contains(document.activeElement)) out.push(rectOf($('#say'))); return out.filter(Boolean); };
  // 작은 화면의 자리. 200px 보다 작아지지 않게, 열린 창이 있는 쪽은 피한다
  function corner() {
    const W = innerWidth, H = innerHeight, flat = H < 520, w = Math.round(Math.min(W - 24, flat || coarse ? 356 : Math.max(356, Math.min(426, W * 0.3)))), hh = Math.max(200, Math.round(w * 9 / 16)), y = flat ? 8 : (rectOf($('.hTools'))?.[3] || 64) + 10, full = hh + 44, l = pops(), list = flat ? [[(W - w) / 2, y], [12, y], [W - w - 12, y]] : [[W - w - 12, y], [12, y], [12, H - full - 76], [W - w - 12, H - full - 12]];
    for (const [x, t] of list) { const r = [x, t, x + w, t + full]; if (t > 0 && !l.some((q) => hit(q, r))) return { x: Math.round(x), y: Math.round(t), w, h: hh }; } return null;
  }

  /* ── 모양 ── */
  let wrote = '', drawn = '';
  function layout(w, hh) { if (size === w && tall === hh && show.style.width) return; size = w; tall = hh; show.style.width = `${w}px`; show.style.height = `${hh}px`; }
  function dress(mode) {
    if (mode === drawn) return; drawn = mode; wrote = ''; box.hidden = !mode; box.className = mode; document.body.classList.toggle('tbMini', mode === 'mini'); now.mode = mode; if (mode !== 'wall') { clearHud(); document.body.classList.remove('tbLow'); } for (const v of tv.views) v.cover = mode === 'wall' && v === now.v; if (mode === 'wall') looked = -1e9;
  }
  const put = (t) => { if (t !== wrote) show.style.transform = wrote = t; };
  const faded = new Set(); function clearHud() { for (const e of faded) e.classList.remove('tbOff'); faded.clear(); }
  function hud(rect) { for (const q of FADE) { const e = $(q); if (!e) continue; const o = hit(rectOf(e), rect) && !(q === '#say' && e.contains(document.activeElement)); if (o === faded.has(e)) continue; e.classList.toggle('tbOff', !!o); o ? faded.add(e) : faded.delete(e); } }
  // TV 앞에 선 사람은 흐려진다. 내 캐릭터도 같다
  const veil = new WeakMap(), foot = new THREE.Vector3();
  function bodies(v, rect, dt) {
    const far = v ? camera.position.distanceTo(v.mesh.getWorldPosition(a3)) : 0, one = (b) => {
      if (!b?.root?.visible) return; const p = b.root.position; let o = false; if (rect) { const d = camera.position.distanceTo(p); if (d < far + 0.4 && d > 0.3) { foot.set(p.x, p.y + 0.85, p.z).applyMatrix4(camera.matrixWorldInverse); if (foot.z < -0.2) { const k = innerHeight / 2 * camera.projectionMatrix.elements[5] / -foot.z, x = innerWidth / 2 + foot.x * k, y = innerHeight / 2 - foot.y * k; o = hit([x - 0.34 * k, y - 0.85 * k, x + 0.34 * k, y + 0.85 * k], rect); } } }
      const was = veil.get(b) ?? 1; if (!o && was >= 0.995) return; const t = was + ((o ? 0.14 : 1) - was) * (1 - Math.exp(-9 * dt)); veil.set(b, t); const u = b.u?.uFade; if (u) u.value = Math.min(u.value, t);
    };
    if (me.actor) one(me.actor); for (const e of people.values()) one(e.actor); for (const n of c.npcs.list) one(n.b);
  }
  // 영상이 나오는 동안 사옥의 음악은 쉬고 주변 소리는 줄인다
  function duck(o) { if (o === now.ducked && (!o || audio._vol?.music === 0)) return; now.ducked = o; audio.setVolume(o ? { music: 0, ambient: (settings.ambient ?? 0.7) * 0.35 } : { music: settings.music, ambient: settings.ambient }); }

  /* ── 소리 크기 ── 가까이 가면 커지고 멀어지면 작아진다 */
  const gain = (d) => (d <= FULL ? 1 : Math.max(0.04, (1 - (d - FULL) / (FAR - FULL)) ** 1.7)), level = () => settings.tv ?? 0.8;
  const bars = Array.from({ length: 5 }, () => h('i')), mute = h('button', { type: 'button', className: 'spk', onclick: () => step(0) }), tell = h('span', { className: 'say', role: 'status' }), vol = h('div', { id: 'tbVol', role: 'group', 'aria-label': 'TV 소리', hidden: true }, h('button', { type: 'button', 'aria-label': 'TV 소리 작게', onclick: () => step(-1) }, icon('minus'), h('kbd', { textContent: '-' })), mute, h('button', { type: 'button', 'aria-label': 'TV 소리 크게', onclick: () => step(1) }, icon('plus'), h('kbd', { textContent: '=' })), tell); $('#hud').append(vol); let hush = 0.8, until = 0;
  function dial() { const v = level(), n = Math.round(v * 5); mute.replaceChildren(icon(v ? 'sound' : 'mute'), h('span', { className: 'bars' }, ...bars), h('kbd', { textContent: '0' })); bars.forEach((b, i) => b.classList.toggle('on', i < n || (!n && v > 0 && !i))); mute.setAttribute('aria-label', v ? `TV 소리 ${Math.round(v * 100)}. 누르면 꺼요` : 'TV 소리 꺼짐. 누르면 켜요'); }
  function step(d) { const v = level(); let t = d ? Math.round(Math.max(0, Math.min(1, v + d * 0.2)) * 5) / 5 : v ? 0 : hush || 0.6; if (v) hush = v; G.setSetting('tv', t); dial(); looked = -1e9; until = performance.now() + 2600; if (t) audio.play('ui_click'); }
  addEventListener('keydown', (e) => { if (!now.mode || e.ctrlKey || e.metaKey || e.altKey || c.busy() || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return; const d = { Minus: -1, NumpadSubtract: -1, Equal: 1, NumpadAdd: 1, Digit0: 0, Numpad0: 0 }[e.code]; if (d === undefined) return; e.preventDefault(); e.stopPropagation(); step(d); }, true);

  // 다른 탭으로 가면 쉰다(안 보이는 재생기로 소리만 내지 않는다). 작은 화면을 누르면 글쇠가 재생기로 가 버리므로 바로 되찾는다
  document.addEventListener('visibilitychange', () => { if (document.hidden) reel.run(false); else if (now.lent) reel.run(true); });
  addEventListener('blur', () => { const f = reel.frame(); if (f && now.mode) setTimeout(() => { if (document.activeElement === f) { f.blur(); focus(); } }); });

  /* ── 매 프레임 ── */
  let mini = null, found = null;
  function update(dt) {
    const t = performance.now(); if (now.lent) { if (now.mode) dress(''); if (!vol.hidden) vol.hidden = true; return bodies(null, null, dt); }
    if (t - polled > 160) { polled = t; found = document.hidden ? null : pick(); const key = found && `${found.v.id}${found.y.v}${found.y.at}`; if (found) { now.gone = 0; now.v = found.v; now.id = found.v.id; now.d = found.d; if (now.key !== key) { now.key = key; now.shut = false; if (now.met !== key) now.met = ''; } } else if (!now.gone) now.gone = t; }
    const v = found?.v, held = c.busy() || !!G.lens || G.boards?.on || G.pc?.on; if (!v || held) { if (now.mode) dress(''); reel.run(false); duck(false); if (!found && now.gone && t - now.gone > 20_000 && reel.alive) reel.kill(); now.lean = false; if (!vol.hidden) vol.hidden = true; panelOn = ''; if (said && !v) { said = null; tv.seat(null); } return bodies(null, null, dt); }
    // 벽에서 잘 보이나
    layout(now.mode === 'mini' && mini ? mini.w : wide(), now.mode === 'mini' && mini ? mini.h : wide() * 9 / 16); const m = project(v), q = measure(v); if (t - rays > 100) { rays = t; now.clear = q.face > 0.06 && q.in > 0 && open(v); now.pops = pops().some((r) => hit(r, q.rect)); } now.rect = q.rect;
    const good = q.face > 0.06 && q.in >= 0.5 && now.clear && !now.pops, ok = reel.state !== 'end' && reel.state !== 'fail'; if (good) now.out = 0; else if (!now.out) now.out = t; if (good && !now.met) { now.met = now.key; now.shut = false; }
    if (now.met) { reel.load(found.y); reel.tick(); if (reel.state === 'fail') { failed = `${found.y.v}${found.y.at}`; toast(reel.why); } }
    const late = now.out && t - now.out > (now.clear && !now.pops ? 260 : 0), want = !now.met || !ok ? '' : good || (now.mode === 'wall' && !late) ? 'wall' : now.shut ? '' : 'mini';
    if (want === 'mini' && (now.mode !== 'mini' || t - looked > 250)) mini = corner(); const mode = want === 'mini' && !mini ? '' : want; if (good) now.shut = false;
    if (mode !== now.mode) { dress(mode); if (mode === 'mini') name.textContent = found.y.k || '유튜브 영상'; }
    if (mode === 'wall') { if (size !== wide()) { layout(wide(), wide() * 9 / 16); project(v).forEach((x, i) => { m[i] = x; }); } put(`matrix3d(${m.map((x) => +x.toFixed(6)).join(',')})`); } else if (mode === 'mini') { layout(mini.w, mini.h); put(`translate(${mini.x}px,${mini.y}px)`); const b = `translate(${mini.x}px,${mini.y + mini.h}px)`; if (bar.style.transform !== b) { bar.style.transform = b; bar.style.width = `${mini.w}px`; } }
    reel.run(!!mode); const sing = !!mode && (reel.state === 'play' || reel.state === 'wait'); duck(sing); if (mode && said !== v.id) { said = v.id; tv.seat(v.id); } else if (!mode && said) { said = null; tv.seat(null); }
    now.lean = c.view() === 3 && !!now.met && ok && ahead(v); bodies(v, mode === 'wall' ? q.rect : null, dt);
    if (t - looked > 250) { looked = t; const k = level() * (settings.master ?? 0.8); reel.volume(100 * Math.min(1, k * 1.25) * gain(now.d), !level()); const r = mode === 'wall' ? q.rect : mode ? [mini.x, mini.y, mini.x + mini.w, mini.y + mini.h + 44] : null; document.body.classList.toggle('tbLow', !!hit(r, [innerWidth / 2 - 210, 50, innerWidth / 2 + 210, innerWidth < 560 ? 340 : 170])); show.classList.toggle('tap', mode === 'wall' && reel.stuck && coarse); if (mode === 'wall' && q.rect) hud(q.rect); panel(mode, t); }
  }
  // 3인칭에서 TV 쪽을 보고 있으면 카메라가 어깨 너머로 비켜서, 내 몸이 TV를 가리지 않는다
  function ahead(v) { v.mesh.getWorldPosition(a3); const dx = a3.x - me.pos.x, dz = a3.z - me.pos.z, d = Math.hypot(dx, dz) || 1, y = c.yaw(); return (-Math.sin(y) * dx - Math.cos(y) * dz) / d > 0.72; }
  let panelOn = '';
  function panel(mode, t) { const msg = reel.stuck ? 'TV를 한 번 눌러 주세요' : reel.hushed ? '화면을 한 번 누르면 소리가 나요' : reel.state === 'hold' ? '영상을 멈춰 두었어요' : ''; if (mode && !panelOn) { until = t + 6000; dial(); } panelOn = mode; if (tell.textContent !== msg) tell.textContent = msg; const o = !!mode && (coarse || t < until || !!msg); if (vol.hidden === o) vol.hidden = !o; }

  return {
    reel, now, update, box: show,
    get lean() { return now.lean; }, get on() { return !!now.mode; },
    // 누른 곳이 벽의 영상인가
    hit: (x, y) => now.mode === 'wall' && !!now.rect && x > now.rect[0] && x < now.rect[2] && y > now.rect[1] && y < now.rect[3],
    lend(o) { now.lent = o; if (o) { dress(''); duck(false); now.lean = false; said = null; } else { reel.home(show); reel.hear(null); polled = -1e9; } },
    reset() { dress(''); duck(false); reel.kill(); now.v = now.id = null; now.met = now.key = ''; found = null; if (said) { said = null; tv.seat(null); } },
  };
}
