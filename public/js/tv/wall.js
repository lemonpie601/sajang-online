// 벽 TV에서 바로 나오는 유튜브. 재생기는 3D 그림 안에 넣을 수 없으므로, 3D 그림판(#view) 밑에 깔고 TV 면만 투명하게 뚫어서(materials.js 의 HOLE) 그 자리로 보이게 한다.
// 그래서 앞에 선 사람, 화분 잎, 샌드백, 물건으로 변신한 사원, 유리벽이 모두 3D 그대로 영상을 가린다. 가림을 따로 셈하지 않는다.
// 재생기는 매 프레임 카메라에 맞춰 기울여 TV 면과 똑같이 놓는다. 미니창은 없다. 고개를 돌리거나 벽 뒤에 있으면 거리에 맞는 소리만 이어진다.
import * as THREE from 'three';
import { TVS } from './core.js';
import { h, toast } from '../ui.js';
import { icon } from '../icons.js';
import { HOLE } from '../world/materials.js';
import { createReel } from './reel.js';

const KEY = 'sajang-tv-vol', FIRST = 0.35;                       // 음량을 적어 두는 자리, 처음 음량
const FULL = 2.6, HEAR = 22;                                     // 이 안에서는 정한 음량 그대로, 이보다 멀면 끈다(m)
const PLAIN = 640, SHARP = 960, CALM = 20_000;                  // 재생기의 폭(px). 이 크기를 보고 유튜브가 화질을 고른다(640은 480p, 960은 720p). 끊기지 않고 이만큼(ms) 나오면 선명하게 올린다
const OPEN = 260;                                                // 안내 그림에서 영상으로 바뀌는 시간(ms)
const clamp = (v) => Math.max(0, Math.min(1, v));

// TV 면의 재질: 평소에는 그림판의 그림, 영상이 나오는 동안(uLive 1)에는 뚫린 자리
export function screenMaterial(tex) {
  const m = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, blending: THREE.NoBlending }), live = { value: 0 };
  m.color.setScalar(0.9); m.userData.live = live; m.customProgramCacheKey = () => 'tvscreen';
  m.onBeforeCompile = (q) => { q.uniforms.uLive = live; q.fragmentShader = 'uniform float uLive;\n' + q.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor = vec4(gl_FragColor.rgb * (1. - uLive), 1. - uLive);'); };
  return m;
}

// c: { G, camera, audio, me, space, fl, settings, quality, view, yaw, busy, coarse, gl 3D를 켰나, views, liveTube, over, length, seat }
export function createWall(c) {
  const { G, camera, audio, me, settings, views, liveTube, over } = c, off = new Map(); // off: 이 사원이 끈 영상 {TV: 영상 번호와 시각}
  const keyOf = (y) => `${y.v}@${y.at}`, reel = createReel({ length: (v, n) => now.id && c.length(now.id, v, n) });
  const now = { id: null, v: null, y: null, d: 0, mode: 'off', k: 0 }; // mode: off, wall 벽에 보임, hear 소리만. k: 뚫린 정도(0~1)
  const show = h('div', { className: 'twShow' }, reel.el), under = h('div', { id: 'tvWall', 'aria-hidden': 'true' }, show); show.style.display = 'none';
  if (c.gl) document.body.append(under);

  /* ── 소리 ── */
  let vol = FIRST, muted = false, walled = false, lookedAt = -1e9, ducked = false; const ears = new Set();
  try { const raw = localStorage.getItem(KEY), n = Number(raw); if (raw && n >= 0 && n <= 1) vol = n; } catch { /* 저장소를 못 쓰면 처음 음량 */ }
  const tell = () => { dial(); lookedAt = -1e9; for (const f of ears) f(vol, muted); };
  function setVolume(v) { vol = clamp(Number(v) || 0); if (vol && muted) muted = false; try { localStorage.setItem(KEY, vol.toFixed(2)); } catch { /* 이번만 쓴다 */ } reel.unlock(); tell(); }
  function toggleMute() { muted = !muted; G.sfx?.('ui_click'); if (!muted) { if (!vol) return setVolume(FIRST); reel.unlock(); } tell(); }
  // 가까우면 크게, 멀면 작게, 벽 너머면 더 작게. 설정의 전체 소리도 따른다. 내 음악을 듣는 동안은 조용히 한다
  function loud() {
    const a = clamp(1 - (now.d - FULL) / (HEAR - FULL)) ** 2 * (walled ? 0.35 : 1), whole = clamp((settings.master ?? 0.4) / 0.4), quiet = muted || !!G.music?.state?.playing, n = quiet ? 0 : Math.min(68, Math.round(a * vol * 75 * whole));
    reel.volume(n, !n); duck(n > 2, a);
  }
  function duck(on, a = 0) { if (G.music?.hushed || G.music?.activeBgm || G.pc?.calm) { ducked = false; return; } if (!on && !ducked) return; ducked = on; const m = settings.music ?? 0.5; audio.setVolume({ music: on ? m * Math.max(0.08, 1 - a * 0.9) : m }); }

  /* ── 음량 칸 ── 영상이 나오는 동안 왼쪽에 뜬다 */
  const title = h('span', { className: 'tvHudName' }), mute = h('button', { type: 'button', className: 'tvHudBtn', onclick: toggleMute }), pct = h('b', { className: 'tvHudPct' });
  const range = h('input', { type: 'range', min: 0, max: 100, className: 'tvHudRange', 'aria-label': 'TV 음량', oninput: () => setVolume(range.value / 100) }), tap = h('button', { type: 'button', className: 'tvHudTap', hidden: true, onclick: () => { muted = false; reel.unlock(); tell(); } }, icon('sound'), h('span', { textContent: '눌러서 TV 소리 켜기' }));
  const bar = h('div', { id: 'tvVolHud', hidden: true }, h('div', { className: 'tvHudTop' }, icon('tv'), title, h('button', { type: 'button', className: 'tvHudBtn', 'aria-label': 'TV 영상 끄기', title: '끄기', onclick: shut }, icon('close'))), h('div', { className: 'tvHudRow' }, mute, range, pct), tap);
  function dial() { const n = Math.round(vol * 100), s = muted || !n; range.value = String(n); pct.textContent = muted ? '꺼짐' : `${n}%`; mute.replaceChildren(icon(s ? 'mute' : 'sound')); mute.setAttribute('aria-label', muted ? 'TV 소리 켜기' : 'TV 소리 끄기'); mute.setAttribute('aria-pressed', String(muted)); }
  function shut() { if (!now.id) return; off.set(now.id, keyOf(now.y)); G.sfx?.('ui_click'); stop(); toast('이 TV 영상을 잠시 껐어요. 새 영상이 나오면 다시 켜져요.', 2400); }
  addEventListener('keydown', (e) => { if (now.mode === 'off' || e.ctrlKey || e.metaKey || e.altKey || c.busy() || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return; const d = { Minus: -1, NumpadSubtract: -1, Equal: 1, NumpadAdd: 1, Digit0: 0, Numpad0: 0 }[e.code]; if (d === undefined) return; e.preventDefault(); e.stopPropagation(); if (!d) return toggleMute(); setVolume(Math.round((vol + d * 0.1) * 10) / 10); G.sfx?.('ui_click'); }, true);

  /* ── 자리 ── 재생기의 px 를 TV 면의 m 로, 다시 카메라를 거쳐 화면의 px 로 옮기는 행렬 하나 */
  const P = new THREE.Matrix4(), M = new THREE.Matrix4(), S = new THREE.Matrix4(), q4 = new THREE.Vector4(), at = new THREE.Vector3(), nrm = new THREE.Vector3(), eye = new THREE.Vector3(), dots = [[0.5, 0.5], [0.03, 0.04], [0.97, 0.04], [0.97, 0.96], [0.03, 0.96], [0.5, 0.04], [0.5, 0.96], [0.03, 0.5], [0.97, 0.5]]; let W = 0, H = 0, wrote = '';
  // 720p는 인터넷이 느린 곳에서 자주 멈칫한다. 잘 나올 때만 올리고, 올린 뒤 한 번이라도 멈칫하면 내려서 그대로 둔다
  let sharp = false, weak = false, seen = 0;
  function size() {
    if (sharp && reel.stalls > seen) { sharp = false; weak = true; } else if (!sharp && !weak && !c.coarse && reel.calm > CALM && /mid|high/.test(c.quality())) { sharp = true; seen = reel.stalls; }
    const w = sharp ? SHARP : PLAIN; if (w === W) return; W = w; H = w * 9 / 16; show.style.width = `${W}px`; show.style.height = `${H}px`;
  }
  const put = (t) => { if (t !== wrote) show.style.transform = wrote = t; };
  // 화면에 조금이라도 들어오면 맞춰 놓고 참
  function place(v) {
    nrm.set(0, 0, 1).transformDirection(v.mesh.matrixWorld); eye.copy(camera.position).sub(v.mesh.getWorldPosition(at)); if (eye.dot(nrm) < 0.02) return false;
    P.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(v.mesh.matrixWorld); let seen = false; for (const [u, w] of dots) { q4.set((u - 0.5) * v.w, (0.5 - w) * v.h, 0, 1).applyMatrix4(P); if (q4.w > 0.03 && Math.abs(q4.x) < q4.w && Math.abs(q4.y) < q4.w) { seen = true; break; } } if (!seen) return false;
    const x = innerWidth / 2, y = innerHeight / 2; S.set(v.w / W, 0, 0, -v.w / 2, 0, -v.h / H, 0, v.h / 2, 0, 0, 1, 0, 0, 0, 0, 1); M.set(x, 0, 0, x, 0, -y, 0, y, 0, 0, 1, 0, 0, 0, 0, 1).multiply(P).multiply(S); const e = M.elements;
    put(`matrix3d(${[e[0], e[1], 0, e[3], e[4], e[5], 0, e[7], 0, 0, 1, 0, e[12], e[13], 0, e[15]].map((n) => +n.toFixed(7)).join(',')})`); return true;
  }

  /* ── 어느 TV를 켤까 ── 같은 층의 가장 가까운 것 하나. 두 TV의 가운데에서 이리저리 바뀌지 않게 켜 둔 쪽을 조금 더 가깝게 친다 */
  function pick() {
    const fl = c.fl(); if (!fl || !me.prof || G.pc?.calm) return null; let best = null, bd = HEAR; for (const v of views) { if (v.fl !== fl) continue; const y = liveTube(v.id); if (!y || over(y) || off.get(v.id) === keyOf(y)) continue; const d = v.off.position.distanceTo(camera.position) - (v.id === now.id ? 0.6 : 0); if (d < bd) { bd = d; best = { v, y }; } } return best;
  }
  function mode(m) { if (m === now.mode) return; const was = now.mode; now.mode = m; if (m === 'off' || was === 'off') { bar.hidden = m === 'off'; show.style.display = m === 'off' ? 'none' : ''; if (!bar.parentNode) document.querySelector('.hLeft')?.append(bar); } if (m === 'hear') put('scale(.25)'); } // 안 보일 때는 그림판 밑에 가만히 둔다. 크기를 바꾸면 유튜브가 화질을 다시 골라 멈칫한다
  function stop() { if (!now.id) return; now.id = now.v = now.y = null; mode('off'); reel.run(false); duck(false); c.seat(null); }
  function start({ v, y }) {
    const k = keyOf(y), fresh = now.id !== v.id || now.key !== k; now.v = v; now.y = y; if (!fresh) return reel.load(y); now.id = v.id; now.key = k; now.k = 0; title.textContent = `${TVS[v.id].name}, ${y.k || '유튜브 영상'}`; lookedAt = -1e9; c.seat(v.id); reel.load(y); if (now.id) reel.run(true);
  }
  // 끝났거나 못 틀면 이 영상은 접는다. 다시 켜기를 누르거나 새 영상이 나오면 또 해 본다
  reel.hear((s, why) => { tap.hidden = !reel.hushed; if (!now.id || (s !== 'end' && s !== 'fail')) return; if (s === 'fail') toast(`벽 TV: ${why}`, 4200); off.set(now.id, keyOf(now.y)); stop(); });

  // 매 프레임, 카메라가 자리를 잡은 뒤에 부른다
  let still = 0, lean = false;
  function update(dt = 0) {
    const t = performance.now(), best = pick(); if (!best) { if (now.id) stop(); HOLE.value = 0; lean = false; return; }
    size(); start(best); if (!now.id) { HOLE.value = 0; return; } const v = now.v; camera.updateMatrixWorld(); now.d = v.off.position.distanceTo(camera.position); mode(c.gl && !G.lens && place(v) ? 'wall' : 'hear');
    // 영상이 나오기 시작하면 안내 그림에서 부드럽게 넘어간다
    now.k = now.mode !== 'wall' ? now.k : clamp(now.k + (reel.state === 'play' || (now.k && reel.state !== 'wait') ? 1 : -1) * dt * 1000 / OPEN); HOLE.value = now.mode === 'wall' ? now.k : 0;
    if (t - lookedAt > 120) { lookedAt = t; const s = c.space(), p = v.off.position; walled = !!s?.walled(camera.position.x, camera.position.z, p.x, p.z, p.y); loud(); reel.tick(); }
    // 3인칭으로 가만히 서서 TV를 보면 카메라가 어깨 너머로 비켜서, 내 몸이 화면을 가리지 않는다
    still = me.move ? 0 : still + dt; const dx = p2(v, 'x') - me.pos.x, dz = p2(v, 'z') - me.pos.z, d = Math.hypot(dx, dz) || 1, a = c.yaw(); lean = c.view() === 3 && still > 0.35 && d < 7 && !walled && (-Math.sin(a) * dx - Math.cos(a) * dz) / d > 0.8;
  }
  const p2 = (v, k) => v.off.position[k];
  tell();

  const api = {
    update, stop, setVolume, toggleMute, reel,
    allow(id) { off.delete(id); if (reel.state === 'fail' || reel.state === 'end') reel.kill(); if (muted) { muted = false; tell(); } reel.unlock(); },
    onVolume(f) { ears.add(f); return () => ears.delete(f); },
    // 지금 이 TV가 뚫려 있는 정도. 본 카메라로 그릴 때만 뚫는다(거울, CCTV, 사진에는 안내 그림이 나온다)
    liveOf: (v, cam) => (v === now.v && cam === camera ? HOLE.value : 0),
    get volume() { return vol; }, get muted() { return muted; }, get activeId() { return now.id; }, get mode() { return now.mode; }, get lean() { return lean; },
    covers: (v) => v === now.v && now.mode === 'wall' && now.k >= 1, isOff(id) { const y = liveTube(id); return !!y && off.get(id) === keyOf(y); },
    reset() { off.clear(); muted = false; stop(); HOLE.value = 0; tell(); },
  };
  return api;
}
