// 벽 TV 실시간 유튜브 재생기:
// - 벽에 걸린 3D TV 화면 4꼭짓점에 유튜브 재생기를 실시간으로 투영한다.
// - 미니창(PiP) 없이, 고개를 돌리거나 벽 뒤에 있을 때는 화면에 뜨지 않고 거리감 있는 TV 소리만 자연스럽게 이어진다.
// - 전용 TV 볼륨 슬라이더(로컬 저장)로 블루투스처럼 음량을 조절할 수 있다.
import * as THREE from 'three';
import { TVS } from './core.js';
import { HOST, NO, ready } from './watch.js';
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
    const saved = Number(localStorage.getItem(VOL_KEY));
    if (Number.isFinite(saved) && saved >= 0 && saved <= 1) tvVol = saved;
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
      const view = document.querySelector('#view');
      if (view) view.after(wrap);
      else document.body.append(wrap);
    }
    leftEl ||= document.querySelector('.hLeft');
    if (leftEl && hudBar.parentNode !== leftEl) leftEl.append(hudBar);
  }

  let player = null, ytReady = false, ytLoading = false;
  let activeId = null, activeVid = null, activeAt = 0, activeY = null;
  let mode = 'off'; // 'off' | 'wall' | 'hear'
  let muted = false;
  const dismissed = new Map(); // tvId -> `${v}@${at}` (영상 바뀌면 자동 해제)
  let toldLen = false, needsTap = false, ducked = false;
  let lastVol = -1, lastDriftAt = 0, lastOcclAt = 0, occlClear = false, lastWalled = false;
  const occlCam = new THREE.Vector3(1e9, 1e9, 1e9);
  const lastQuad = new Float64Array(8);

  // 재사용 벡터 (매 프레임 GC 0)
  const C = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(), N = new THREE.Vector3();
  const D = new THREE.Vector3(), V = new THREE.Vector3(), A = new THREE.Vector3();
  const CORNERS = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const PTS = Array.from({ length: 9 }, () => new THREE.Vector3());
  const SX = new Float64Array(4), SY = new Float64Array(4);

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
    G.sfx?.('ui_click');
    lastVol = -1;
    updateMuteIcon();
    if (!muted && player && ytReady) {
      try { player.unMute?.(); player.playVideo?.(); } catch {}
    }
  }

  function unlockPlay() {
    needsTap = false;
    unblockBtn.hidden = true;
    muted = false;
    updateMuteIcon();
    if (player && ytReady) {
      try {
        player.unMute?.();
        if (activeY) player.seekTo?.(placeSec(activeY), true);
        player.playVideo?.();
      } catch {}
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
    needsTap = false;
    unblockBtn.hidden = true;
    lastVol = -1;
    setMode('off');
    setDuck(false);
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
    hudTitle.textContent = `${TVS[id]?.name || 'TV'} · ${y.k || '유튜브'}`;
    if (same) return;
    toldLen = false;
    needsTap = false;
    unblockBtn.hidden = true;
    lastVol = -1;
    lastDriftAt = performance.now();
    sayWatch?.(id);

    const p = Math.floor(placeSec(y));
    if (player && ytReady) {
      try {
        player.loadVideoById({ videoId: y.v, startSeconds: p });
        hideCaptions(player);
        if (!muted) player.unMute?.();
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
              needsTap = false;
              unblockBtn.hidden = true;
              lastVol = -1;
              if (!toldLen && !activeY.n) {
                try {
                  const isLive = !!player.getVideoData?.()?.isLive;
                  const d = Math.ceil(player.getDuration?.() || 0);
                  if (d > 0 && !isLive) { toldLen = true; length?.(activeId, activeY.v, Math.min(d, 43_200)); }
                } catch {}
              }
            } else if (e.data === 0) {
              stop();
            }
          },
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

  // 벽·기둥·높은 가구 가림 검사 (벽 뒤·기둥·파티션 비침 0, 시선 아래 낮은 가구는 통과)
  function checkWallOcclusion(view, S) {
    const now = performance.now();
    const moved = camera.position.distanceToSquared(occlCam) > 0.004;
    if (!moved && now - lastOcclAt < OCCL_MS) return occlClear;
    lastOcclAt = now;
    occlCam.copy(camera.position);

    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    lastWalled = S.walled(cx, cz, C.x, C.z, C.y);
    if (lastWalled) return (occlClear = false);

    const hw = view.w * 0.47, hh = view.h * 0.45;
    PTS[0].copy(C).addScaledVector(N, 0.12);
    PTS[1].copy(C).addScaledVector(R, -hw).addScaledVector(U, hh).addScaledVector(N, 0.12);
    PTS[2].copy(C).addScaledVector(R, hw).addScaledVector(U, hh).addScaledVector(N, 0.12);
    PTS[3].copy(C).addScaledVector(R, hw).addScaledVector(U, -hh).addScaledVector(N, 0.12);
    PTS[4].copy(C).addScaledVector(R, -hw).addScaledVector(U, -hh).addScaledVector(N, 0.12);
    PTS[5].copy(C).addScaledVector(R, -hw).addScaledVector(N, 0.12);
    PTS[6].copy(C).addScaledVector(R, hw).addScaledVector(N, 0.12);
    PTS[7].copy(C).addScaledVector(U, hh).addScaledVector(N, 0.12);
    PTS[8].copy(C).addScaledVector(U, -hh).addScaledVector(N, 0.12);

    for (let i = 0; i < 9; i++) {
      const p = PTS[i];
      if (S.walled(cx, cz, p.x, p.z, p.y) || S.ray(cx, cy, cz, p.x, p.y, p.z, 0.02, 0.55) < 0.985) {
        return (occlClear = false);
      }
    }
    return (occlClear = true);
  }

  // TV 앞에 선 NPC·다른 사원·내 3인칭 캐릭터가 화면을 가리면 투과되지 않게 숨긴다
  function billboardBlocks(b, minX, minY, maxX, maxY, tvFarZ, vw, vh) {
    if (!b || !b.root?.visible || !b.pw || !b.ph) return false;
    const sc = b.scale || 1, pw = Math.abs(b.pw) * sc, ph = Math.abs(b.ph) * sc;
    const bp = b.root.position;
    const midY = bp.y + ph * 0.5;
    // TV 벽면보다 앞쪽에 있어야 가릴 수 있다
    const actorFront = (bp.x - C.x) * N.x + (midY - C.y) * N.y + (bp.z - C.z) * N.z;
    if (actorFront <= -0.04) return false;

    V.set(bp.x, midY, bp.z).applyMatrix4(camera.matrixWorldInverse);
    const midZ = V.z;
    V.set(bp.x, bp.y + ph * 0.85, bp.z).applyMatrix4(camera.matrixWorldInverse);
    const headZ = V.z;
    if ((midZ >= -0.05 && headZ >= -0.05) || (midZ <= tvFarZ && headZ <= tvFarZ)) return false;

    const dx = camera.position.x - bp.x, dz = camera.position.z - bp.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.28) return true;
    const rx = dz / len, rz = -dx / len;
    const hw = Math.max(0.28, pw * 0.44);
    const y0 = bp.y + ph * 0.04, y1 = bp.y + ph * 0.99;

    let ax0 = 1e9, ax1 = -1e9, ay0 = 1e9, ay1 = -1e9, inFront = 0;
    for (let i = 0; i < 4; i++) {
      const sx = i === 0 || i === 3 ? -hw : hw;
      const sy = i < 2 ? y1 : y0;
      A.set(bp.x + rx * sx, sy, bp.z + rz * sx);
      V.copy(A).applyMatrix4(camera.matrixWorldInverse);
      if (V.z >= -0.05) continue;
      inFront++;
      V.copy(A).project(camera);
      const px = (V.x * 0.5 + 0.5) * vw;
      const py = (-V.y * 0.5 + 0.5) * vh;
      if (px < ax0) ax0 = px; if (px > ax1) ax1 = px;
      if (py < ay0) ay0 = py; if (py > ay1) ay1 = py;
    }
    if (!inFront) return false;
    if (inFront < 4) return len < 1.2;
    return ax1 + 8 > minX && ax0 - 8 < maxX && ay1 + 8 > minY && ay0 - 8 < maxY;
  }

  function checkActorOcclusion(minX, minY, maxX, maxY, tvFarZ, vw, vh) {
    const st = G.state;
    const npcs = st?.npcs?.list;
    if (npcs) {
      for (let i = 0; i < npcs.length; i++) {
        const n = npcs[i];
        if (n.ok && billboardBlocks(n.b, minX, minY, maxX, maxY, tvFarZ, vw, vh)) return true;
      }
    }
    const curF = G.me?.f;
    if (G.people && curF) {
      for (const e of G.people.values()) {
        if (e.f === curF && !e.disguise && billboardBlocks(e.actor, minX, minY, maxX, maxY, tvFarZ, vw, vh)) return true;
      }
    }
    if (st?.view !== 1 && G.me?.actor && !G.me.disguise) {
      if (billboardBlocks(G.me.actor, minX, minY, maxX, maxY, tvFarZ, vw, vh)) return true;
    }
    return false;
  }

  // 3D TV 4꼭짓점을 화면 픽셀로 투영하고 호모그래피 계산
  function projectWall(view, S) {
    const vw = innerWidth, vh = innerHeight;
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
    if (checkActorOcclusion(minX, minY, maxX, maxY, tvFarZ, vw, vh)) return false;

    let diff = 0;
    for (let i = 0; i < 4; i++) {
      diff = Math.max(diff, Math.abs(SX[i] - lastQuad[i * 2]), Math.abs(SY[i] - lastQuad[i * 2 + 1]));
    }
    if (mode === 'wall' && diff < 0.15) return true;

    const mat = quadMatrix3d(W, H, SX[0], SY[0], SX[1], SY[1], SX[2], SY[2], SX[3], SY[3]);
    if (!mat) return false;
    for (let i = 0; i < 4; i++) { lastQuad[i * 2] = SX[i]; lastQuad[i * 2 + 1] = SY[i]; }
    setMode('wall');
    box.style.transform = mat;
    return true;
  }

  function update() {
    if (document.hidden) return;
    const curFl = fl();
    if (!curFl || !G.me?.prof || G.pc?.calm || dlgEl?.classList.contains('tw')) {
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
      const d = v.off.position.distanceTo(camera.position);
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
    const u = Math.max(0, Math.min(1, 1 - (bestDist - NEAR_FULL) / (MAX_HEAR - NEAR_FULL)));
    let att = u * u;
    if (!onWall && lastWalled) att *= 0.35;

    const musicBusy = Boolean(G.music?.state?.playing);
    const vol = muted || musicBusy ? 0 : Math.min(68, Math.round(att * tvVol * 75));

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
  };
}
