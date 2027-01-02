// 벽 TV 실시간 유튜브 재생기:
// - 벽에 걸린 3D TV 화면 4꼭짓점에 유튜브 재생기를 실시간으로 투영한다.
// - 미니창(PiP) 없이, 고개를 돌리거나 벽 뒤에 있을 때는 화면에 뜨지 않고 거리감 있는 TV 소리만 자연스럽게 이어진다.
// - 전용 TV 볼륨 슬라이더(로컬 저장)로 블루투스처럼 음량을 조절할 수 있다.
import * as THREE from 'three';
import { TVS } from './core.js';
import { HOST, NO, ready } from './watch.js';
import { createFrontGL } from './frontgl.js';
import { h, toast } from '../ui.js';
import { icon } from '../icons.js';
import { now as clock } from '../time.js';

const W = 640, H = 360;
const VOL_KEY = 'sajang-tv-vol';
const NEAR_FULL = 2.6;  // 이 안에서는 설정 음량 100%(m)
const MAX_HEAR = 22.0;  // 이 밖에서는 자동 종료(m)
const MAX_WALL = 22.0;  // 벽 투영 최대 거리(m)
const DRIFT = 3.2;      // 동기화 허용 오차(초)
const OCCL_MS = 75;     // 시야 가림 검사 간격(ms)

// 4꼭짓점 (0,0)-(W,0)-(W,H)-(0,H) -> (x0,y0)-(x1,y1)-(x2,y2)-(x3,y3) 정확 투영 호모그래피 (할당 0)
export function quadMatrix3d(w, h0, x0, y0, x1, y1, x2, y2, x3, y3) {
  const dx1 = x1 - x2, dy1 = y1 - y2;
  const dx2 = x3 - x2, dy2 = y3 - y2;
  const dx3 = x0 - x1 + x2 - x3, dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-4) return null;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const b0 = (dx1 * dy3 - dx3 * dy1) / det;
  const a = (x1 - x0 + g * x1) / w;
  const d = (y1 - y0 + g * y1) / w;
  const c0 = g / w;
  const b = (x3 - x0 + b0 * x3) / h0;
  const e = (y3 - y0 + b0 * y3) / h0;
  const f0 = b0 / h0;
  if (!Number.isFinite(a + b + d + e + c0 + f0)) return null;
  return `matrix3d(${a.toFixed(6)},${d.toFixed(6)},0,${c0.toFixed(8)},${b.toFixed(6)},${e.toFixed(6)},0,${f0.toFixed(8)},0,0,1,0,${x0.toFixed(2)},${y0.toFixed(2)},0,1)`;
}

export function createWallTube(c) {
  const { G, camera, audio, space, fl, views, liveTube, over, length, sayWatch } = c;
  const dlgEl = document.querySelector('#dlg');

  let tvVol = 0.35;
  try {
    const raw = localStorage.getItem(VOL_KEY), saved = Number(raw);
    if (raw && Number.isFinite(saved) && saved >= 0 && saved <= 1) tvVol = saved; // 처음 온 사원은 저장된 것이 없다(null). 0으로 읽지 않게
  } catch {}

  const volListeners = new Set();
  const notifyVol = () => {
    const pct = Math.round(tvVol * 100);
    hudRange.value = String(pct);
    hudPct.textContent = muted ? '음소거' : `${pct}%`;
    for (const fn of volListeners) try { fn(tvVol, muted); } catch {}
  };

  function setVolume(v) {
    tvVol = Math.max(0, Math.min(1, Number(v)));
    if (tvVol > 0 && muted) { muted = false; updateMuteIcon(); }
    try { localStorage.setItem(VOL_KEY, tvVol.toFixed(2)); } catch {}
    lastVol = -1;
    notifyVol();
  }

  // 단일 지속형 DOM: 벽 TV 투영(wall)과 소리만 이어지는 백그라운드(hear)만 전환 (미니창 없음)
  const slot = h('div', { className: 'twLiveSlot' });
  const unblockBtn = h('button', { type: 'button', className: 'twLiveTap', hidden: true, onclick: () => unlockPlay() }, icon('film'), h('span', { textContent: '탭해서 TV 소리 켜기' }));
  const frame = h('div', { className: 'twLiveFrame' }, slot);
  const box = h('div', { className: 'twLiveBox' }, frame, unblockBtn);
  const wrap = h('div', { id: 'tvWall', hidden: true }, box);
  // TV 앞에 선 NPC·사원을 영상 위에 그대로 합성해 투과도 가림도 없이 자연스럽게 보이게 한다
  let frontCv = h('canvas', { id: 'tvFront', hidden: true });
  let frontGL = null, glTried = false, frontClip = '';
  let frontCtx = null, frontW = 0, frontH = 0;
  let tintCv = null, tintCtx = null;
  let viewEl = null;

  // TV 재생 중 왼쪽 HUD에 뜨는 TV 볼륨 조절 바
  const hudTitle = h('span', { className: 'tvHudName' });
  const hudMute = h('button', { type: 'button', className: 'tvHudBtn', 'aria-label': 'TV 음소거', onclick: () => toggleMute() }, icon('sound'));
  const hudRange = h('input', {
    type: 'range', min: 0, max: 100, value: Math.round(tvVol * 100), className: 'tvHudRange', 'aria-label': 'TV 음량',
    oninput: () => setVolume(Number(hudRange.value) / 100),
  });
  const hudPct = h('b', { className: 'tvHudPct', textContent: `${Math.round(tvVol * 100)}%` });
  const hudClose = h('button', { type: 'button', className: 'tvHudBtn', 'aria-label': 'TV 끄기', onclick: () => dismissCurrent() }, icon('close'));
  const hudBar = h('div', { id: 'tvVolHud', hidden: true },
    h('div', { className: 'tvHudTop' }, icon('tv'), hudTitle, hudClose),
    h('div', { className: 'tvHudRow' }, hudMute, hudRange, hudPct),
  );
  let leftEl = null;

  function mount() {
    if (!wrap.parentNode) {
      viewEl ||= document.querySelector('#view');
      if (viewEl) viewEl.after(wrap);
      else document.body.append(wrap);
    }
    if (frontCv.parentNode !== wrap.parentNode) wrap.after(frontCv);
    leftEl ||= document.querySelector('.hLeft');
    if (leftEl && hudBar.parentNode !== leftEl) leftEl.append(hudBar);
  }

  function resetFrontCanvas() {
    const next = h('canvas', { id: 'tvFront', hidden: true });
    if (frontCv.parentNode) frontCv.replaceWith(next);
    frontCv = next;
    frontCtx = null;
    frontW = frontH = 0;
    frontClip = '';
  }

  let player = null, ytReady = false, ytLoading = false;
  let activeId = null, activeVid = null, activeAt = 0, activeY = null;
  let mode = 'off'; // 'off' | 'wall' | 'hear'
  let muted = false;
  const dismissed = new Map(); // tvId -> `${v}@${at}` (영상 바뀌면 자동 해제)
  let toldLen = false, needsTap = false, hushed = false, ducked = false; // hushed: 브라우저가 소리를 막아서 그림만 나오는 중
  let lastVol = -1, lastDriftAt = 0, lastOcclAt = 0, occlClear = false, lastWalled = false;
  const occlCam = new THREE.Vector3(1e9, 1e9, 1e9);
  const lastQuad = new Float64Array(8);

  // 재사용 벡터 (매 프레임 GC 0)
  const C = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(), N = new THREE.Vector3();
  const D = new THREE.Vector3(), V = new THREE.Vector3();
  const P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), P2 = new THREE.Vector3(), P3 = new THREE.Vector3();
  const CORNERS = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const PTS = Array.from({ length: 5 }, () => new THREE.Vector3());
  const SX = new Float64Array(4), SY = new Float64Array(4);
  const frontList = [], mvPool = [], gridPool = [], COLS_2D = 4, ROWS = 16, MV = new THREE.Matrix4(); // ROWS: actor.js 의 판이 세로로 나뉜 수와 같다

  const keyOf = (y) => `${y.v}@${y.at}`;
  const placeSec = (y) => Math.max(0, (clock() - y.at) / 1000);

  function setDuck(on, att = 0) {
    if (G.music?.hushed || G.music?.activeBgm || G.pc?.calm) { ducked = false; return; }
    if (!on) {
      if (!ducked) return;
      ducked = false;
      audio.setVolume({ music: G.settings?.music ?? 0.5 });
      return;
    }
    ducked = true;
    const base = G.settings?.music ?? 0.5;
    audio.setVolume({ music: base * Math.max(0.08, 1 - att * 0.9) });
  }

  function updateMuteIcon() {
    hudMute.replaceChildren(icon(muted ? 'eyeoff' : 'sound'));
    hudMute.setAttribute('aria-pressed', String(muted));
    hudMute.setAttribute('aria-label', muted ? 'TV 소리 켜기' : 'TV 음소거');
    notifyVol();
  }

  function toggleMute() {
    muted = !muted;
    if (!muted && !tvVol) setVolume(0.35); // 0%인 채로 소리 켜기를 누르면 아무 소리도 안 나던 것
    G.sfx?.('ui_click');
    lastVol = -1;
    updateMuteIcon();
    if (!muted && player && ytReady) {
      try { player.unMute?.(); player.playVideo?.(); } catch {}
    }
  }

  // 브라우저가 소리 나는 영상을 막으면(아이폰 등) 소리 없이 그림부터 튼다. 단추를 누르거나 게임을 만지면 소리를 켠다
  function hush() {
    if (!activeY || !player || !ytReady) return;
    needsTap = hushed = true;
    unblockBtn.hidden = false;
    try { player.mute?.(); player.playVideo?.(); } catch {}
  }
  let tried = 0;
  const touched = () => { if (hushed && tried < 2) { tried++; unlockPlay(); } };
  for (const t of ['pointerup', 'keydown']) addEventListener(t, touched, { capture: true, passive: true });

  function unlockPlay() {
    needsTap = hushed = false;
    unblockBtn.hidden = true;
    muted = false;
    updateMuteIcon();
    if (player && ytReady) {
      try {
        player.unMute?.();
        if (activeY) player.seekTo?.(placeSec(activeY), true);
        player.playVideo?.();
      } catch {}
      setTimeout(() => { try { if (activeY && player.getPlayerState?.() === 2) hush(); } catch {} }, 900); // 그래도 막혀서 멈췄으면 그림만이라도 이어 간다
    }
    lastVol = -1;
  }

  function dismissCurrent() {
    if (!activeId || !activeY) return;
    dismissed.set(activeId, keyOf(activeY));
    G.sfx?.('ui_click');
    stop();
    toast('이 TV 영상을 잠시 껐어요. 새 영상이 나오면 다시 켜져요.', 2400);
  }

  function allow(id) {
    dismissed.delete(id);
    muted = false;
    updateMuteIcon();
    lastVol = -1;
    if (player && ytReady) {
      try { player.unMute?.(); player.playVideo?.(); } catch {}
    }
  }

  function setMode(next) {
    if (next === mode) return;
    mode = next;
    wrap.hidden = next === 'off';
    wrap.dataset.mode = next;
    hudBar.hidden = next === 'off';
    if (next !== 'wall') {
      box.style.transform = '';
      lastQuad.fill(NaN);
      frontCv.hidden = true;
    }
    if (activeId) {
      hudTitle.textContent = `${TVS[activeId]?.name || 'TV'} · ${activeY?.k || '유튜브'}`;
    }
  }

  function stop() {
    const hadId = activeId;
    activeId = activeVid = activeY = null;
    activeAt = 0;
    toldLen = false;
    needsTap = hushed = false;
    tried = 0;
    unblockBtn.hidden = true;
    lastVol = -1;
    setMode('off');
    setDuck(false);
    frontGL?.clearTextures();
    if (player && ytReady) {
      try { player.pauseVideo?.(); } catch {}
    }
    if (hadId) sayWatch?.(null);
  }

  const hideCaptions = (p) => {
    try { p?.unloadModule?.('captions'); p?.unloadModule?.('cc'); p?.setOption?.('captions', 'track', {}); } catch {}
  };

  function startVideo(id, y) {
    mount();
    const same = activeId === id && activeVid === y.v && activeAt === y.at;
    activeId = id; activeVid = y.v; activeAt = y.at; activeY = y;
    const name = `${TVS[id]?.name || 'TV'} · ${y.k || '유튜브'}`;
    if (hudTitle.textContent !== name) hudTitle.textContent = name;
    if (same) return;
    toldLen = false;
    needsTap = false;
    tried = 0;
    unblockBtn.hidden = true;
    lastVol = -1;
    lastDriftAt = performance.now();
    sayWatch?.(id);

    const p = Math.floor(placeSec(y));
    if (player && ytReady) {
      try {
        player.loadVideoById({ videoId: y.v, startSeconds: p });
        hideCaptions(player);
        if (!muted && !hushed) player.unMute?.();
        setTimeout(() => checkBlocked(y), 2400);
        return;
      } catch {}
    }
    if (ytLoading) return;
    ytLoading = true;
    const spot = h('div');
    slot.replaceChildren(spot);
    ready().then((YT) => {
      ytLoading = false;
      if (!activeY) return;
      const want = activeY;
      player = new YT.Player(spot, {
        host: HOST, width: String(W), height: String(H), videoId: want.v,
        playerVars: { autoplay: 1, playsinline: 1, rel: 0, controls: 0, modestbranding: 1, iv_load_policy: 3, cc_load_policy: 0, start: Math.floor(placeSec(want)), origin: location.origin },
        events: {
          onReady() {
            ytReady = true;
            hideCaptions(player);
            if (!activeY) { try { player.pauseVideo?.(); } catch {} return; }
            if (activeY.v !== want.v) {
              player.loadVideoById({ videoId: activeY.v, startSeconds: Math.floor(placeSec(activeY)) });
            } else {
              player.playVideo?.();
            }
            lastVol = -1;
            setTimeout(() => checkBlocked(activeY), 2400);
          },
          onApiChange() {
            hideCaptions(player);
          },
          onStateChange(e) {
            if (!activeY) return;
            if (e.data === 1) {
              hideCaptions(player);
              needsTap = hushed;
              unblockBtn.hidden = !hushed;
              lastVol = -1;
              if (!toldLen && !activeY.n) {
                try {
                  const isLive = !!player.getVideoData?.()?.isLive;
                  const d = Math.ceil(player.getDuration?.() || 0);
                  if (d > 0 && !isLive) { toldLen = true; length?.(activeId, activeY.v, Math.min(d, 43_200)); }
                } catch {}
              }
            } else if (e.data === 0) {
              if (activeId) dismissed.set(activeId, keyOf(activeY)); // 서버 시각보다 조금 먼저 끝나면 끝부분을 다시 틀던 것
              stop();
            }
          },
          onAutoplayBlocked: hush,
          onError(e) {
            const msg = NO[e.data];
            if (msg) toast(`벽 TV: ${msg}`, 3200);
            if (activeId && activeY) dismissed.set(activeId, keyOf(activeY));
            stop();
          },
        },
      });
    }).catch(() => {
      ytLoading = false;
      // 광고를 막는 확장 프로그램 등으로 재생기를 못 받았다. 그냥 두면 프레임마다 다시 받으려 하므로, 다시 켜기를 누르거나 새 영상이 나올 때만 또 해 본다
      if (activeId) { toast('벽 TV: 유튜브 재생기를 받지 못했어요. 광고를 막는 확장 프로그램이 있다면 잠깐 꺼 보세요.', 4200); dismissed.set(activeId, keyOf(activeY)); }
      stop();
    });
  }

  function checkBlocked(y) {
    if (!activeY || activeY !== y || !player || !ytReady) return;
    try {
      const st = player.getPlayerState?.();
      if (st !== 1 && st !== 3) {
        needsTap = true;
        unblockBtn.hidden = false;
      }
    } catch {}
  }

  // 벽·기둥·높은 가구 가림 검사 (벽 뒤 비침 0, 앉아서 볼 때 소파·의자·책상 등 낮은 가구는 통과)
  function checkWallOcclusion(view, S) {
    const now = performance.now();
    const moved = camera.position.distanceToSquared(occlCam) > 0.004;
    if (!moved && now - lastOcclAt < OCCL_MS) return occlClear;
    lastOcclAt = now;
    occlCam.copy(camera.position);

    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    lastWalled = S.walled(cx, cz, C.x, C.z, C.y);
    if (lastWalled) return (occlClear = false);

    const hw = view.w * 0.42, hh = view.h * 0.40;
    PTS[1].copy(C).addScaledVector(R, -hw).addScaledVector(U, hh).addScaledVector(N, 0.12);
    PTS[2].copy(C).addScaledVector(R, hw).addScaledVector(U, hh).addScaledVector(N, 0.12);
    PTS[3].copy(C).addScaledVector(R, hw).addScaledVector(U, -hh).addScaledVector(N, 0.12);
    PTS[4].copy(C).addScaledVector(R, -hw).addScaledVector(U, -hh).addScaledVector(N, 0.12);
    for (let i = 1; i < 5; i++) if (S.walled(cx, cz, PTS[i].x, PTS[i].z, PTS[i].y)) return (occlClear = false);

    // 샌드백, 기둥처럼 높은 물건은 적어 두었다가 그 모양만큼만 영상을 오려 낸다(coverOf)
    tall.length = 0;
    const x0 = Math.min(cx, PTS[1].x, PTS[2].x), x1 = Math.max(cx, PTS[1].x, PTS[2].x), z0 = Math.min(cz, PTS[1].z, PTS[2].z), z1 = Math.max(cz, PTS[1].z, PTS[2].z);
    for (const o of S.near(x0, z0, x1, z1)) if (!o.wall && o.top >= 1.55 && o.y0 < C.y + view.h / 2) tall.push(o);
    return (occlClear = true);
  }

  /* ── 높은 물건에 가린 자리 ── 물건의 네모 기둥을 카메라에서 TV 면으로 비춘 그림자를 재생기의 px 로 구한다 */
  const tall = [], BOX = Array.from({ length: 16 }, () => new THREE.Vector3()); // 바닥 둘레 n개, 그 위로 꼭대기 둘레 n개
  const SQUARE = [[-1, -1], [1, -1], [1, 1], [-1, 1]], ROUND = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4) * 0.78, Math.sin(i * Math.PI / 4) * 0.78]); // 샌드백, 스탠드처럼 가는 것은 둥글고, 부딪히는 네모보다 조금 가늘고 높다
  const hull = (l) => { // 점들을 감싸는 볼록한 테두리
    l.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = (q) => { const o = []; for (const p of q) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (p[1] - o.at(-2)[1]) - (o.at(-1)[1] - o.at(-2)[1]) * (p[0] - o.at(-2)[0]) <= 0) o.pop(); o.push(p); } o.pop(); return o; };
    return [...half(l), ...half([...l].reverse())];
  };
  const inside = (l) => { // 화면(0~W, 0~H) 밖은 잘라 낸다
    for (const [k, lim, sign] of [[0, 0, 1], [0, W, -1], [1, 0, 1], [1, H, -1]]) { const o = []; for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length], da = (a[k] - lim) * sign, db = (b[k] - lim) * sign; if (da >= 0) o.push(a); if (da * db < 0) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } l = o; if (l.length < 3) return []; }
    return l;
  };
  const areaOf = (l) => { let a = 0; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };
  let clipNow = '';
  const setClip = (t) => { if (t !== clipNow) box.style.clipPath = clipNow = t; };
  // 가린 비율(0~1)을 돌려주고, 가린 만큼 재생기를 오려 낸다
  function coverOf(view) {
    if (!tall.length) { setClip(''); return 0; }
    const eye = D.dot(N), lim = eye - 0.06; let polys = [];
    for (const o of tall) {
      const thin = o.hw < 0.3 && Math.abs(o.hw - o.hd) < 0.03, ring = thin ? ROUND : SQUARE, n = ring.length; let far = false;
      for (let i = 0; i < n * 2; i++) { const u = ring[i % n][0] * o.hw, v = ring[i % n][1] * o.hd, q = BOX[i].set(o.x + u * o.cs + v * o.sn, i < n ? Math.max(0, o.y0) : o.top + (thin ? 0.13 : 0), o.z - u * o.sn + v * o.cs).sub(C), f = q.dot(N); if (f > 0.05) far = true; if (f < 0) q.addScaledVector(N, -f); }
      if (!far) continue; const pts = [], add = (q, f) => { const t = eye / (eye - f), x = D.dot(R) + (q.dot(R) - D.dot(R)) * t, y = D.dot(U) + (q.dot(U) - D.dot(U)) * t; pts.push([(x / view.w + 0.5) * W, (0.5 - y / view.h) * H]); };
      for (let i = 0; i < n * 3; i++) { const a = i % n, k = (a + 1) % n, p = BOX[i < n ? a : a + n], q = BOX[i < n ? k : i < n * 2 ? k + n : a], fa = p.dot(N), fb = q.dot(N); if (fa <= lim) add(p, fa); if (fb <= lim) add(q, fb); if ((fa - lim) * (fb - lim) < 0) add(V.lerpVectors(p, q, (lim - fa) / (fb - fa)), lim); }
      if (pts.length < 3) continue; const l = inside(hull(pts)); if (l.length > 2) polys.push(l);
    }
    for (let i = 0; i < polys.length; i++) for (let j = i + 1; j < polys.length; j++) { const lo = (l, k) => Math.min(...l.map((p) => p[k])), hi = (l, k) => Math.max(...l.map((p) => p[k])), a = polys[i], b = polys[j]; if (lo(a, 0) < hi(b, 0) && hi(a, 0) > lo(b, 0) && lo(a, 1) < hi(b, 1) && hi(a, 1) > lo(b, 1)) { polys[i] = hull([...a, ...b]); polys.splice(j, 1); j = i; } } // 겹친 것은 하나로
    let sum = 0; for (const l of polys) sum += areaOf(l);
    setClip(polys.length ? `path(evenodd,"M0 0H${W}V${H}H0Z${polys.map((l) => `M${l.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}Z`).join('')}")` : ''); return sum / (W * H);
  }

  // TV 앞에 선 NPC·다른 사원·내 3인칭 캐릭터를 TV 사각형 영역 안에서만 영상 위에 합성한다
  function collectBillboard(b, minX, minY, maxX, maxY, tvFarZ, vw, vh) {
    if (!b || !b.root?.visible || !b.mesh || !b.img || !b.pw || !b.ph) return;
    const img = b.img;
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (!iw || !ih || img.complete === false) return;
    const fade = b.u?.uFade?.value ?? 1;
    if (fade <= 0.02) return;

    const sc = b.scale || 1, ph = Math.abs(b.ph) * sc;
    const bp = b.root.position;
    const midY = bp.y + ph * 0.5;
    const actorFront = (bp.x - C.x) * N.x + (midY - C.y) * N.y + (bp.z - C.z) * N.z;
    if (actorFront <= -0.04) return;

    b.root.updateMatrixWorld(true);
    const u = (k) => b.u?.[k]?.value || 0, t = u('uT'), still = 1 - u('uWalk'), br = Math.sin(t * 2.1) * 0.5 + 0.5, sq = u('uSquash'), droop = u('uDroop'), sit = u('uSit');
    const ky = 1 + 0.012 * br * still + sq, kx = 0.5 * (1 - 0.008 * br * still - sq * 0.6), bow = u('uSway') + Math.sin(t * 1.3) * 0.006 + droop * Math.sin(t * 1.1) * 0.012, lean = u('uLean'), jit = Math.sin(t * 46) * u('uShake') * 0.012, hop = u('uHop');
    MV.multiplyMatrices(camera.matrixWorldInverse, b.mesh.matrixWorld);

    // 4개 샘플 행(머리·가슴·허리·발)으로 화면 영역과 카메라 앞 여부를 빠르게 판정한다
    let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9, zSum = 0, zCnt = 0;
    for (let s = 0; s <= 3; s++) {
      const y = 1 - s / 3, up = y * y, k = Math.max(0, Math.min(1, (0.37 - y) / 0.18));
      const ox = up * bow + y * lean + jit, oy = y * ky - droop * up * 0.06 + hop, oz = sit * k * k * (3 - 2 * k) * 0.4;
      P0.set(ox - kx, oy, oz).applyMatrix4(MV);
      P1.set(ox + kx, oy, oz).applyMatrix4(MV);
      if (P0.z >= -0.08 || P1.z >= -0.08) continue;
      zSum += (P0.z + P1.z) * 0.5;
      zCnt++;
      P0.applyMatrix4(camera.projectionMatrix);
      P1.applyMatrix4(camera.projectionMatrix);
      const xl = (P0.x * 0.5 + 0.5) * vw, yl = (-P0.y * 0.5 + 0.5) * vh;
      const xr = (P1.x * 0.5 + 0.5) * vw, yr = (-P1.y * 0.5 + 0.5) * vh;
      bx0 = Math.min(bx0, xl, xr); bx1 = Math.max(bx1, xl, xr);
      by0 = Math.min(by0, yl, yr); by1 = Math.max(by1, yl, yr);
    }
    if (!zCnt) return;
    const viewZ = zSum / zCnt;
    if (viewZ <= tvFarZ) return;
    if (bx1 < minX - 16 || bx0 > maxX + 16 || by1 < minY - 16 || by0 > maxY + 16) return;

    const mv = (mvPool[frontList.length] ||= new Float32Array(16));
    mv.set(MV.elements);
    const tint = b.u?.tint?.value;
    frontList.push({ b, img, iw, ih, fade, tint, viewZ, mv, ky, kx, bow, lean, jit, hop, droop, sit });
  }

  // WebGL2를 못 쓰는 환경(소프트웨어 렌더 등)용 2D 삼각형 분할 폴백: 원근 어긋남·가로띠 끊김 방지
  function drawTri2D(ctx, src, sx0, sy0, sx1, sy1, sx2, sy2, dx0, dy0, dx1, dy1, dx2, dy2) {
    const det = (sx1 - sx0) * (sy2 - sy0) - (sx2 - sx0) * (sy1 - sy0);
    if (Math.abs(det) < 1e-4) return;
    const cx = (dx0 + dx1 + dx2) / 3, cy = (dy0 + dy1 + dy2) / 3;
    const pad = (x, y) => { const vx = x - cx, vy = y - cy, l = Math.hypot(vx, vy) || 1; return [x + vx / l * 0.45, y + vy / l * 0.45]; };
    const [p0x, p0y] = pad(dx0, dy0), [p1x, p1y] = pad(dx1, dy1), [p2x, p2y] = pad(dx2, dy2);
    const a = ((dx1 - dx0) * (sy2 - sy0) - (dx2 - dx0) * (sy1 - sy0)) / det;
    const b = ((dy1 - dy0) * (sy2 - sy0) - (dy2 - dy0) * (sy1 - sy0)) / det;
    const c = ((sx1 - sx0) * (dx2 - dx0) - (sx2 - sx0) * (dx1 - dx0)) / det;
    const d = ((sx1 - sx0) * (dy2 - dy0) - (sx2 - sx0) * (dy1 - dy0)) / det;
    const e = dx0 - a * sx0 - c * sy0;
    const f = dy0 - b * sx0 - d * sy0;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p0x, p0y);
    ctx.lineTo(p1x, p1y);
    ctx.lineTo(p2x, p2y);
    ctx.closePath();
    ctx.clip();
    ctx.transform(a, b, c, d, e, f);
    ctx.drawImage(src, 0, 0);
    ctx.restore();
  }

  function renderFront2D(bx, by, bx2, by2, bw, bh, vw, vh, dpr, pw, ph) {
    if (frontClip) { frontCv.style.clipPath = frontClip = ''; }
    frontCtx ||= frontCv.getContext('2d');
    if (!frontCtx) return;

    frontCtx.setTransform(1, 0, 0, 1, 0, 0);
    frontCtx.clearRect(0, 0, pw, ph);
    frontCtx.save();
    frontCtx.scale(dpr, dpr);
    frontCtx.beginPath();
    frontCtx.moveTo(SX[0] - bx, SY[0] - by);
    frontCtx.lineTo(SX[1] - bx, SY[1] - by);
    frontCtx.lineTo(SX[2] - bx, SY[2] - by);
    frontCtx.lineTo(SX[3] - bx, SY[3] - by);
    frontCtx.closePath();
    frontCtx.clip();

    const cols = COLS_2D, stride = cols + 1;
    for (let i = 0; i < frontList.length; i++) {
      const it = frontList[i];
      let src = it.img;
      const lum = it.tint ? Math.pow(Math.max(0.05, Math.min(1, (it.tint.r + it.tint.g + it.tint.b) / 3)), 0.45) : 1;
      if (lum < 0.93) {
        tintCv ||= document.createElement('canvas');
        tintCtx ||= tintCv.getContext('2d');
        const tw = Math.min(512, it.iw), th = Math.max(1, Math.round(it.ih * (tw / it.iw)));
        if (tintCv.width !== tw || tintCv.height !== th) { tintCv.width = tw; tintCv.height = th; }
        tintCtx.globalCompositeOperation = 'source-over';
        tintCtx.clearRect(0, 0, tw, th);
        tintCtx.drawImage(it.img, 0, 0, it.iw, it.ih, 0, 0, tw, th);
        tintCtx.globalCompositeOperation = 'source-atop';
        tintCtx.fillStyle = `rgba(0,0,0,${(1 - lum).toFixed(2)})`;
        tintCtx.fillRect(0, 0, tw, th);
        src = tintCv;
      }
      const sw = src === tintCv ? src.width : it.iw, sh = src === tintCv ? src.height : it.ih;
      const grid = (gridPool[i] ||= new Float64Array(stride * (ROWS + 1) * 2));
      MV.fromArray(it.mv);
      let validRows = 0;
      for (let r = 0; r <= ROWS; r++) {
        const y = 1 - r / ROWS, up = y * y, k = Math.max(0, Math.min(1, (0.37 - y) / 0.18));
        const ox = up * it.bow + y * it.lean + it.jit, oy = y * it.ky - it.droop * up * 0.06 + it.hop, oz = it.sit * k * k * (3 - 2 * k) * 0.4;
        let ok = true;
        for (let c = 0; c <= cols; c++) {
          const lx = ox + (c / cols * 2 - 1) * it.kx;
          P0.set(lx, oy, oz).applyMatrix4(MV);
          if (P0.z >= -0.08) { ok = false; break; }
          P0.applyMatrix4(camera.projectionMatrix);
          const idx = (r * stride + c) * 2;
          grid[idx] = (P0.x * 0.5 + 0.5) * vw - bx;
          grid[idx + 1] = (-P0.y * 0.5 + 0.5) * vh - by;
        }
        if (!ok) break;
        validRows = r;
      }
      if (validRows < 1) continue;
      frontCtx.globalAlpha = it.fade;
      const dw = sw / cols, dh = sh / ROWS;
      for (let r = 0; r < validRows; r++) {
        for (let c = 0; c < cols; c++) {
          const i00 = (r * stride + c) * 2, i10 = i00 + 2, i01 = i00 + stride * 2, i11 = i01 + 2;
          const x00 = grid[i00], y00 = grid[i00 + 1], x10 = grid[i10], y10 = grid[i10 + 1];
          const x01 = grid[i01], y01 = grid[i01 + 1], x11 = grid[i11], y11 = grid[i11 + 1];
          if (Math.max(x00, x10, x01, x11) < -1 || Math.min(x00, x10, x01, x11) > bw + 1 ||
              Math.max(y00, y10, y01, y11) < -1 || Math.min(y00, y10, y01, y11) > bh + 1) continue;
          const u0 = c * dw, u1 = u0 + dw, v0 = r * dh, v1 = v0 + dh;
          drawTri2D(frontCtx, src, u0, v0, u1, v0, u0, v1, x00, y00, x10, y10, x01, y01);
          drawTri2D(frontCtx, src, u1, v0, u1, v1, u0, v1, x10, y10, x11, y11, x01, y01);
        }
      }
    }
    frontCtx.restore();
  }

  function renderFrontActors(minX, minY, maxX, maxY, tvFarZ, vw, vh) {
    frontList.length = 0;
    const st = G.state;
    const npcs = st?.npcs?.list;
    if (npcs) {
      for (let i = 0; i < npcs.length; i++) {
        if (npcs[i].ok) collectBillboard(npcs[i].b, minX, minY, maxX, maxY, tvFarZ, vw, vh);
      }
    }
    const curF = G.me?.f;
    if (G.people && curF) {
      for (const e of G.people.values()) {
        if (e.f === curF && !e.disguise) collectBillboard(e.actor, minX, minY, maxX, maxY, tvFarZ, vw, vh);
      }
    }
    if (st?.view !== 1 && G.me?.actor && !G.me.disguise) {
      collectBillboard(G.me.actor, minX, minY, maxX, maxY, tvFarZ, vw, vh);
    }

    if (!frontList.length) {
      frontCv.hidden = true;
      return;
    }

    const bx = Math.max(0, Math.floor(minX) - 1), by = Math.max(0, Math.floor(minY) - 1);
    const bx2 = Math.min(Math.ceil(vw), Math.ceil(maxX) + 1), by2 = Math.min(Math.ceil(vh), Math.ceil(maxY) + 1);
    const bw = bx2 - bx, bh = by2 - by;
    if (bw < 2 || bh < 2) { frontCv.hidden = true; return; }

    if (!glTried) {
      glTried = true;
      frontGL = createFrontGL(frontCv, () => {
        frontGL = null;
        resetFrontCanvas();
      });
      if (!frontGL) resetFrontCanvas();
    }

    const dpr = Math.min(devicePixelRatio || 1, frontGL ? 2 : 1.5);
    const pw = Math.max(1, Math.round(bw * dpr)), ph = Math.max(1, Math.round(bh * dpr));
    if (frontW !== pw || frontH !== ph) {
      frontCv.width = frontW = pw;
      frontCv.height = frontH = ph;
    }
    frontCv.style.width = `${bw}px`;
    frontCv.style.height = `${bh}px`;
    frontCv.style.transform = `translate3d(${bx}px,${by}px,0)`;
    frontCv.hidden = false;

    if (frontList.length > 1) frontList.sort((a, b) => a.viewZ - b.viewZ);

    if (frontGL && !frontGL.lost) {
      const poly = `polygon(${(SX[0] - bx).toFixed(2)}px ${(SY[0] - by).toFixed(2)}px,${(SX[1] - bx).toFixed(2)}px ${(SY[1] - by).toFixed(2)}px,${(SX[2] - bx).toFixed(2)}px ${(SY[2] - by).toFixed(2)}px,${(SX[3] - bx).toFixed(2)}px ${(SY[3] - by).toFixed(2)}px)`;
      if (frontClip !== poly) frontCv.style.clipPath = frontClip = poly;
      if (frontGL.render(frontList, camera, bx, by, bw, bh, vw, vh, pw, ph)) return;
      frontGL = null;
      resetFrontCanvas();
      frontCv.width = frontW = pw;
      frontCv.height = frontH = ph;
      frontCv.style.width = `${bw}px`;
      frontCv.style.height = `${bh}px`;
      frontCv.style.transform = `translate3d(${bx}px,${by}px,0)`;
      frontCv.hidden = false;
    }

    renderFront2D(bx, by, bx2, by2, bw, bh, vw, vh, dpr, pw, ph);
  }

  // 3D TV 4꼭짓점을 화면 픽셀로 투영하고 호모그래피 계산
  function projectWall(view, S) {
    const rect = viewEl?.getBoundingClientRect();
    const vw = rect?.width || innerWidth, vh = rect?.height || innerHeight;
    if (vw < 240 || vh < 180) return false;
    if (dlgEl?.open || G.lens || (G.phone?.on && vw < 700)) return false;

    const q = view.off;
    C.copy(q.position);
    R.set(1, 0, 0).applyQuaternion(q.quaternion);
    U.set(0, 1, 0).applyQuaternion(q.quaternion);
    N.set(0, 0, 1).applyQuaternion(q.quaternion);

    D.subVectors(camera.position, C);
    const dist = D.length();
    const front = D.dot(N);
    if (dist > MAX_WALL || front <= 0.08 || front / (dist || 1) < 0.1) {
      lastWalled = S ? S.walled(camera.position.x, camera.position.z, C.x, C.z, C.y) : false;
      return false;
    }

    const hw = Math.max(0.05, view.w / 2 - 0.008), hh = Math.max(0.05, view.h / 2 - 0.008);
    CORNERS[0].copy(C).addScaledVector(R, -hw).addScaledVector(U, hh).addScaledVector(N, 0.008);
    CORNERS[1].copy(C).addScaledVector(R, hw).addScaledVector(U, hh).addScaledVector(N, 0.008);
    CORNERS[2].copy(C).addScaledVector(R, hw).addScaledVector(U, -hh).addScaledVector(N, 0.008);
    CORNERS[3].copy(C).addScaledVector(R, -hw).addScaledVector(U, -hh).addScaledVector(N, 0.008);

    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, tvFarZ = 0;
    for (let i = 0; i < 4; i++) {
      V.copy(CORNERS[i]).applyMatrix4(camera.matrixWorldInverse);
      if (V.z > -0.08) return false;
      if (V.z < tvFarZ) tvFarZ = V.z;
      V.copy(CORNERS[i]).project(camera);
      const px = (V.x * 0.5 + 0.5) * vw;
      const py = (-V.y * 0.5 + 0.5) * vh;
      SX[i] = px; SY[i] = py;
      if (px < minX) minX = px; if (px > maxX) maxX = px;
      if (py < minY) minY = py; if (py > maxY) maxY = py;
    }

    const visW = Math.min(maxX, vw) - Math.max(minX, 0);
    const visH = Math.min(maxY, vh) - Math.max(minY, 0);
    if (visW < 28 || visH < 18) return false;

    const cross = (SX[1] - SX[0]) * (SY[3] - SY[0]) - (SY[1] - SY[0]) * (SX[3] - SX[0]);
    if (cross <= 0) return false;
    const topW = Math.hypot(SX[1] - SX[0], SY[1] - SY[0]);
    const botW = Math.hypot(SX[2] - SX[3], SY[2] - SY[3]);
    const leftH = Math.hypot(SX[3] - SX[0], SY[3] - SY[0]);
    const rightH = Math.hypot(SX[2] - SX[1], SY[2] - SY[1]);
    if (Math.max(topW, botW) < 32 || Math.max(leftH, rightH) < 18) return false;

    if (S && !checkWallOcclusion(view, S)) return false;
    if (coverOf(view) > 0.9) return false;

    let diff = 0;
    for (let i = 0; i < 4; i++) {
      diff = Math.max(diff, Math.abs(SX[i] - lastQuad[i * 2]), Math.abs(SY[i] - lastQuad[i * 2 + 1]));
    }
    if (mode !== 'wall' || diff >= 0.15) {
      const mat = quadMatrix3d(W, H, SX[0], SY[0], SX[1], SY[1], SX[2], SY[2], SX[3], SY[3]);
      if (!mat) return false;
      for (let i = 0; i < 4; i++) { lastQuad[i * 2] = SX[i]; lastQuad[i * 2 + 1] = SY[i]; }
      setMode('wall');
      box.style.transform = mat;
    }

    renderFrontActors(minX, minY, maxX, maxY, tvFarZ, vw, vh);
    return true;
  }

  function update() {
    if (document.hidden) return;
    const curFl = fl();
    if (!curFl || !G.me?.prof || G.pc?.calm || (dlgEl?.open && dlgEl.classList.contains('tw'))) {
      if (activeId) stop();
      return;
    }

    let bestView = null, bestY = null, bestDist = MAX_HEAR;
    let t = 0;
    for (const v of views) {
      if (v.fl !== curFl) continue;
      const y = liveTube(v.id);
      if (!y) continue;
      t ||= clock();
      if (over(y, t) || dismissed.get(v.id) === keyOf(y)) continue;
      const d = v.off.position.distanceTo(camera.position) - (v.id === activeId ? 0.6 : 0); // 두 TV의 가운데에서 이리저리 바뀌지 않게
      if (d < bestDist) { bestDist = d; bestView = v; bestY = y; }
    }

    if (!bestView) {
      if (activeId) stop();
      return;
    }

    camera.updateMatrixWorld();
    startVideo(bestView.id, bestY);

    const S = space();
    const onWall = projectWall(bestView, S);
    if (!onWall) {
      // 미니창 없이 화면에서 숨기고 거리감 있는 소리만 자연스럽게 이어 간다
      if (S) lastWalled = S.walled(camera.position.x, camera.position.z, bestView.off.position.x, bestView.off.position.z, bestView.off.position.y);
      setMode('hear');
    }

    // 거리 기반 공간 음량 + 전용 TV 볼륨 슬라이더(tvVol) 반영
    bestDist = bestView.off.position.distanceTo(camera.position);
    const u = Math.max(0, Math.min(1, 1 - (bestDist - NEAR_FULL) / (MAX_HEAR - NEAR_FULL)));
    let att = u * u;
    if (!onWall && lastWalled) att *= 0.35;

    const musicBusy = Boolean(G.music?.state?.playing);
    const whole = Math.min(1, Math.max(0, (G.settings?.master ?? 0.4) / 0.4)); // 설정의 전체 소리를 줄이거나 끄면 TV도 따른다. 처음 값(40%)에서는 그대로
    const vol = muted || hushed || musicBusy ? 0 : Math.min(68, Math.round(att * tvVol * 75 * whole));

    if (player && ytReady && Math.abs(vol - lastVol) >= 1) {
      lastVol = vol;
      try {
        if (vol === 0) player.mute?.();
        else { player.unMute?.(); player.setVolume?.(vol); }
      } catch {}
    }
    setDuck(vol > 2, att);

    const now = performance.now();
    if (player && ytReady && now - lastDriftAt > 5000) {
      lastDriftAt = now;
      try {
        if (player.getPlayerState?.() === 1 && !player.getVideoData?.()?.isLive) {
          const want = placeSec(bestY), cur = player.getCurrentTime?.() || 0;
          if (Math.abs(cur - want) > DRIFT) player.seekTo(want, true);
        }
      } catch {}
    }
  }

  function reset() {
    dismissed.clear();
    muted = false;
    updateMuteIcon();
    stop();
  }

  return {
    update, reset, stop, allow, toggleMute, setVolume,
    onVolume(fn) { volListeners.add(fn); return () => volListeners.delete(fn); },
    get volume() { return tvVol; },
    get activeId() { return activeId; },
    get mode() { return mode; },
    get muted() { return muted; },
    covers(id) { return activeId === id && mode === 'wall'; },
    isOff(id) { const y = liveTube(id); return !!y && dismissed.get(id) === keyOf(y); },
  };
}
