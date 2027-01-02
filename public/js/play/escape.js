// 공포 생존·추격 4막 액션 탈출: 《04:04 심야 탈출》
// - 상단 실시간 공포 나침반(방향 화살표 + 거리 + 다음 층 계단 자동 안내)
// - ACT 1: 1F 정전 차단기 3개 (타이밍 게이지 미니게임 · 실패 시 즉시 추격)
// - ACT 2: 마스터키 2개 확보 +「붉은 시선」숨참기(Z)/소등(F) 생존 이벤트
// - ACT 3: B2 폐쇄 지하동 퓨즈 3개 → 발전기 복구 + [X] 섬광 스턴 반격
// - ACT 4: 45초 붉은 사이렌 대탈출 (B2 비상 탈출구 전력 질주)
import * as THREE from 'three';
import { Billboard } from '../actor.js';
import { canEnter } from '../shared.js';
import { getStalkerImage } from '../horror.js';
import { buildHorrorProp, disposeHorrorProp } from './escape_props.js';

const FLOOR_NAME = { '1F': '1층', '2F': '2층', '3F': '3층', RF: '옥상', B2: 'B2 지하동' };
const FLOOR_ORDER = { B2: 0, B1: 1, '1F': 2, '2F': 3, '3F': 4, '4F': 5, RF: 6 };
const MIRRORS = { '1F': [430, 505], '2F': [730, 560], '3F': [860, 710], B2: [1455, 330] };
const CAM_DIR = new THREE.Vector3();

let softGlowTex = null;
function getSoftGlowTex() {
  if (softGlowTex) return softGlowTex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const rg = g.createRadialGradient(64, 64, 0, 64, 64, 62);
  rg.addColorStop(0, 'rgba(255,255,255,0.95)');
  rg.addColorStop(0.28, 'rgba(255,255,255,0.45)');
  rg.addColorStop(0.62, 'rgba(255,255,255,0.12)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, 128, 128);
  softGlowTex = new THREE.CanvasTexture(cv);
  return softGlowTex;
}

function makeStalkerFallback() {
  const img = getStalkerImage();
  if (img) return img;
  const cv = document.createElement('canvas');
  cv.width = 160; cv.height = 240;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(10,10,14,0.9)';
  g.beginPath(); g.ellipse(80, 44, 18, 22, 0, 0, Math.PI * 2); g.fill();
  g.fillRect(46, 70, 68, 160);
  return cv;
}

function buildWorld(full) {
  const keyFloor = full ? '2F' : '1F';
  const k1 = full ? ['2F', 862, 445, '2F 전략기획실', -90] : ['1F', 342, 300, '1F 편의점', 90];
  const k2 = full ? ['2F', 1205, 814, '2F 회의실 B', 0] : ['1F', 1320, 396, '1F 열람실', 180];

  const acts = {
    1: { tag: 'ACT 1', title: '04:04 정전', goal: '1F 차단기 3개 복구 (타이밍을 맞춰 올리세요)' },
    2: { tag: 'ACT 2', title: '붉은 시선', goal: `${FLOOR_NAME[keyFloor]} 마스터키 2개 확보 (붉은 시선 시 숨참기 Z)` },
    3: { tag: 'ACT 3', title: 'B2 지하 추격전', goal: 'B2 퓨즈 3개 회수 → 발전기 가동 (X 섬광으로 반격!)' },
    4: { tag: 'FINAL', title: '45초 대탈출', goal: '사이렌이 울린다! B2 동쪽 비상 탈출구로 뛰어라!' },
  };

  const nodes = [
    // ACT 1 — 1F 차단기 3개 (전부 실제 벽면·배전반 옆에 밀착 배치, 로비 한가운데 배치 제거)
    { id: 'b1', act: 1, type: 'breaker', kind: 'panel', pos: ['1F', 1244, 795, '1F 관리실 차단기', 90], label: '⚡ 관리실 차단기 복구' },
    { id: 'b2', act: 1, type: 'breaker', kind: 'panel', pos: ['1F', 647, 360, '1F 카페 벽면 차단기', 90], label: '⚡ 카페 차단기 복구' },
    { id: 'b3', act: 1, type: 'breaker', kind: 'panel', pos: ['1F', 448, 790, '1F 서쪽 계단 옆 차단기', 90], label: '⚡ 서쪽 계단 옆 차단기 복구' },

    // ACT 2 — 마스터키 2개 (실제 방 벽면 배치)
    { id: 'k1', act: 2, type: 'key', kind: 'lock', pos: k1, label: '🔑 지하 봉쇄 마스터키 A 확보' },
    { id: 'k2', act: 2, type: 'key', kind: 'lock', pos: k2, label: '🔑 지하 봉쇄 마스터키 B 확보' },

    // ACT 3 — B2 퓨즈 3개 + 비상 발전기 (벽면/작업대 밀착)
    { id: 'f1', act: 3, type: 'fuse', kind: 'fuse', pos: ['B2', 415, 200, 'B2 격리 서고 퓨즈', 0], label: '🔌 고압 퓨즈 #1 회수 (격리 서고)' },
    { id: 'f2', act: 3, type: 'fuse', kind: 'fuse', pos: ['B2', 942, 192, 'B2 침수 서버실 퓨즈', 0], label: '🔌 고압 퓨즈 #2 회수 (침수 서버실)' },
    { id: 'f3', act: 3, type: 'fuse', kind: 'fuse', pos: ['B2', 1210, 912, 'B2 숙직실 퓨즈', 180], label: '🔌 고압 퓨즈 #3 회수 (숙직실)' },
    { id: 'gen', act: 3, type: 'generator', kind: 'panel', pos: ['B2', 502, 745, 'B2 비상 발전기', 90], label: '⚡ 비상 발전기 가동 (퓨즈 투입)' },

    // ACT 4 — B2 최종 비상 탈출구 (동쪽 비상계단 출입문 바로 앞)
    { id: 'exit', act: 4, type: 'exit', kind: 'gate', pos: ['B2', 1405, 646, 'B2 동쪽 비상 탈출구', 180], label: '🚪 비상 탈출구 열기 (탈출!)' },

    // 전술 배터리 팩 (벽면·탁자 밀착)
    { id: 'bat1', act: 0, type: 'battery', kind: 'battery', pos: ['1F', 1296, 628, '1F 자판기 옆', -90], label: '🔋 비상 배터리 팩 (+45%)' },
    { id: 'bat2', act: 0, type: 'battery', kind: 'battery', pos: full ? ['2F', 1106, 642, '2F 동쪽 복도', 90] : ['1F', 1131, 280, '1F 휴게실 탁자', 0], label: '🔋 비상 배터리 팩 (+45%)' },
    { id: 'bat3', act: 0, type: 'battery', kind: 'battery', pos: ['B2', 788, 556, 'B2 중앙 통로', 0], label: '🔋 비상 배터리 팩 (+45%)' },
    { id: 'bat4', act: 0, type: 'battery', kind: 'battery', pos: ['B2', 1265, 556, 'B2 동쪽 통로', 0], label: '🔋 비상 배터리 팩 (+45%)' },
  ];

  return { full, keyFloor, acts, nodes };
}

function fmtTime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createEscape(c) {
  const { h, me, net } = c;
  const horror = () => c.G.horror;

  let active = false;
  let coop = false;
  let hard = false;
  let wantHard = false;
  let world = null;
  let act = 1;
  let startAt = 0;
  let escapeEndsAt = 0;
  let encounters = 0;
  let stuns = 0;
  let rescues = 0;
  let members = [];
  let coopLive = { live: false };
  let lobbyMode = null; // null | 'solo' | 'coop'
  let lobbyHost = '';
  let lobbyChat = [];
  let lobbyDraft = '';
  let countAt = 0;
  let countEl = null;
  let countRaf = 0;
  let lastCountTick = 4;
  const QUICK_SIGNALS = ['준비됐어요!', '잠시만요!', '하드코어 ㄱㄱ', '손전등 ON'];

  const done = new Set();
  const batsUsed = new Set();
  const props = new Map(); // id -> { node, mesh, x, y, z }
  const trappedMap = new Map();
  const mirrorsDone = new Set();

  let trappedUntil = 0;
  let floor = '';
  let pane = null;
  let stalker = null;
  let banishT = 0;
  let stunCd = 0;
  let breath = 100;
  let holdingBreath = false;
  let breathExhausted = false;
  let gaze = null; // { phase: 'warn'|'sweep', t, dur, caught }
  let nextGazeT = 18;
  let sirenTick = 0;
  let cleared = null;

  let beaconLed = null;
  let beaconPool = null;
  let beaconNodeId = null;
  let cueT = 2.0;
  let introEl = null;
  let timingCleanup = null;

  /* ── 상단 공포 나침반 + 하단 생존 액션 바 (붉은 기척은 배너·게이지 없이 감각 연출로만 전달) ── */
  const compArrow = h('span', { className: 'hcArr', textContent: '▲' });
  const compAct = h('em', { className: 'hcAct', textContent: 'ACT 1' });
  const compTxt = h('b', { className: 'hcTxt', textContent: '목표 탐색 중' });
  const compDist = h('span', { className: 'hcDist', textContent: '--m' });
  const compTimer = h('span', { className: 'hcTimer', hidden: true, textContent: '45.0s' });
  const compEl = h('div', { id: 'hrCompass', hidden: true },
    compAct,
    h('span', { className: 'hcDial' }, compArrow),
    compTxt,
    compDist,
    compTimer,
  );

  const clearGazeFx = () => {
    document.documentElement.classList.remove('hrGazeWarn', 'hrGazeSweep');
    c.audio.setMusicDip?.(1, 1.8);
    if (!stalker) horror()?.setTension(0);
    if (active) horror()?.setAlert(act === 4 ? 1 : act === 3 ? 0.35 : act === 2 ? 0.12 : 0);
  };

  const stunLbl = h('span', { textContent: '⚡ 섬광' });
  const stunBtn = h('button', {
    type: 'button',
    className: 'hrActBtn stun',
    onclick: () => triggerStun(),
  }, stunLbl, h('kbd', { textContent: 'X' }));

  const breathLbl = h('span', { textContent: '🫁 숨참기' });
  const breathFill = h('i', { className: 'hrBfill' });
  const breathBtn = h('button', {
    type: 'button',
    className: 'hrActBtn breath',
  }, breathFill, breathLbl, h('kbd', { textContent: 'Z' }));

  const b2Btn = h('button', {
    type: 'button',
    className: 'hrActBtn b2',
    hidden: true,
    onclick: () => { c.G.enterHorrorMap?.(); },
  }, '🚪 B2 진입');

  const actionBar = h('div', { id: 'hrActionBar', hidden: true }, stunBtn, breathBtn, b2Btn);

  function setBreathHold(on) {
    if (!active) { holdingBreath = false; return; }
    if (on && breathExhausted) return;
    holdingBreath = !!on;
    breathBtn.classList.toggle('on', holdingBreath);
  }

  breathBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); setBreathHold(true); });
  breathBtn.addEventListener('pointerup', () => setBreathHold(false));
  breathBtn.addEventListener('pointercancel', () => setBreathHold(false));
  breathBtn.addEventListener('pointerleave', () => setBreathHold(false));

  function ensureHudMounted() {
    const hud = document.getElementById('hud') || document.body;
    if (!compEl.parentElement) hud.append(compEl, actionBar);
  }

  function showHud(on) {
    ensureHudMounted();
    compEl.hidden = !on;
    actionBar.hidden = !on;
    if (!on) {
      b2Btn.hidden = true;
      compTimer.hidden = true;
      compEl.classList.remove('siren', 'stairs');
      document.documentElement.classList.remove('hrSiren', 'hrBreath', 'hrGazeWarn', 'hrGazeSweep');
    }
  }

  function typingNow() {
    return /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  }

  addEventListener('keydown', (e) => {
    if (!active || typingNow() || pane) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyX' && !e.repeat) {
      e.preventDefault();
      triggerStun();
    } else if (e.code === 'KeyZ' && !e.repeat) {
      e.preventDefault();
      setBreathHold(true);
    }
  });
  addEventListener('keyup', (e) => {
    if (e.code === 'KeyZ') setBreathHold(false);
  });
  addEventListener('blur', () => setBreathHold(false));

  /* ── 3D 비콘 & 소품 관리 ── */
  function clearBeacon() {
    if (beaconLed) {
      beaconLed.parent?.remove(beaconLed);
      beaconLed.material?.dispose();
      beaconLed = null;
    }
    if (beaconPool) {
      beaconPool.parent?.remove(beaconPool);
      beaconPool.geometry?.dispose();
      beaconPool.material?.dispose();
      beaconPool = null;
    }
    beaconNodeId = null;
  }

  function clearProps() {
    clearBeacon();
    for (const e of props.values()) {
      c.scene.remove(e.mesh);
      disposeHorrorProp(e.mesh);
    }
    props.clear();
  }

  function clearStalker() {
    if (stalker?.b) stalker.b.dispose();
    stalker = null;
    horror()?.setTension(0);
  }

  function isNodeAvailable(node) {
    if (node.type === 'battery') return !batsUsed.has(node.id);
    if (node.act !== act) return false;
    if (done.has(node.id)) return false;
    if (node.type === 'generator') return done.has('f1') && done.has('f2') && done.has('f3');
    return true;
  }

  function syncBeacon() {
    clearBeacon();
    if (!active || !world || !props.size) return;
    // 현재 층의 가장 가까운 핵심 목표를 비콘으로 지정
    let best = null, bestD = Infinity;
    for (const e of props.values()) {
      if (e.node.type === 'battery') continue;
      const d = Math.hypot(e.x - me.pos.x, e.z - me.pos.z);
      if (d < bestD) { bestD = d; best = e; }
    }
    if (!best) return;
    beaconNodeId = best.node.id;
    const isExit = best.node.type === 'exit';
    const col = isExit ? 0x34e88a : 0xd8202c;
    const tex = getSoftGlowTex();

    // 기기 위 작은 비상 LED 잔광 + 바닥에 부드럽게 번지는 빛 (하드 엣지 원뿔/링 제거)
    const ledMat = new THREE.SpriteMaterial({
      map: tex,
      color: col,
      transparent: true,
      opacity: isExit ? 0.65 : 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    beaconLed = new THREE.Sprite(ledMat);
    const ledH = best.mesh.userData.height || 0.72;
    beaconLed.position.set(best.x, best.y + ledH, best.z);
    beaconLed.scale.set(isExit ? 0.65 : 0.42, isExit ? 0.65 : 0.42, 1);
    c.scene.add(beaconLed);

    const geo = new THREE.PlaneGeometry(isExit ? 2.4 : 1.75, isExit ? 2.4 : 1.75);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: col,
      transparent: true,
      opacity: isExit ? 0.34 : 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    beaconPool = new THREE.Mesh(geo, mat);
    beaconPool.position.set(best.x, best.y + 0.02, best.z);
    c.scene.add(beaconPool);
  }

  function stand() {
    clearProps();
    if (!active || !world || !c.fl() || !me.prof) return;
    floor = me.f;
    const fl = c.fl(), S = c.space();
    for (let i = 0; i < world.nodes.length; i++) {
      const node = world.nodes[i];
      if (node.pos[0] !== floor) continue;
      if (!isNodeAvailable(node)) continue;
      const rawX = fl.X(node.pos[1]), rawZ = fl.Z(node.pos[2]);
      const [sx, sz] = S.snap(rawX, rawZ);
      const isStand = node.kind === 'lock' || node.kind === 'panel' || node.kind === 'gate';
      const base = Math.max(0, S.base(sx, sz));
      const topY = !isStand ? S.top(sx, sz, base + 1.25) : base;
      const py = !isStand && topY > base + 0.35 && topY < base + 1.15 ? topY : base;
      const mesh = buildHorrorProp(node.kind, i + 1);
      mesh.position.set(sx, py, sz);
      if (node.pos[4]) mesh.rotation.y = (node.pos[4] * Math.PI) / 180;
      c.scene.add(mesh);
      props.set(node.id, { node, mesh, x: sx, y: py, z: sz });
    }
    syncBeacon();
  }

  function actProgressText() {
    if (act === 1) {
      const n = ['b1', 'b2', 'b3'].filter((id) => done.has(id)).length;
      return `차단기 ${n}/3`;
    }
    if (act === 2) {
      const n = ['k1', 'k2'].filter((id) => done.has(id)).length;
      return `마스터키 ${n}/2`;
    }
    if (act === 3) {
      const n = ['f1', 'f2', 'f3'].filter((id) => done.has(id)).length;
      return n < 3 ? `B2 퓨즈 ${n}/3` : 'B2 비상 발전기 가동!';
    }
    return '45초 사이렌 대탈출!';
  }

  function updateStatus() {
    if (!active || !world) {
      if (lobbyMode === 'coop' || (!net.solo && coopLive?.live && coopLive.ph === 'lobby')) {
        const n = lobbyMode === 'coop' ? members.length : (coopLive.n || 1);
        c.status('escape', `🔴 공포 탈출 대기실 (${n}명)`, {
          sub: lobbyMode === 'coop' ? '출발 대기 중 · 장비 점검' : '동료들이 대기실에서 기다려요',
          hot: true,
          go: lobbyMode === 'coop'
            ? { text: '대기실', run: openDossier }
            : { text: '입장', run: () => { joinCoop(); } },
        });
        return;
      }
      if (lobbyMode === 'solo') {
        c.status('escape', '🔴 공포 탈출 대기실 (혼자)', {
          sub: '밝기·깜놀 강도 확인 후 작전 개시',
          go: { text: '대기실', run: openDossier },
        });
        return;
      }
      c.status('escape', null);
      return;
    }
    const a = world.acts[act];
    b2Btn.hidden = !(act >= 3 && me.f !== 'B2');
    c.status('escape', `${a.tag} · ${a.title}${coop ? ` (${members.length}인)` : ''}`, {
      sub: actProgressText(),
      hot: act >= 3 || hard,
      go: { text: '상황판', run: openDossier },
    });
  }

  /* ── 실시간 공포 나침반 계산 (같은 층 목표 OR 다음 층 비상계단 자동 안내) ── */
  function getCompassTarget() {
    const fl = c.fl();
    if (!active || !world || !fl) return null;

    // 1. 현재 층에 수행 가능한 목표가 있으면 가장 가까운 목표로!
    let bestProp = null, bestD = Infinity;
    for (const e of props.values()) {
      if (e.node.type === 'battery') continue;
      const d = Math.hypot(e.x - me.pos.x, e.z - me.pos.z);
      if (d < bestD) { bestD = d; bestProp = e; }
    }
    if (bestProp) {
      return { x: bestProp.x, z: bestProp.z, label: `${bestProp.node.pos[3]} · ${actProgressText()}`, stairs: false };
    }

    // 2. 현재 Act의 목표가 다른 층에 있으면 → 가장 가까운 비상계단으로 자동 안내!
    const nextNode = world.nodes.find((n) => isNodeAvailable(n) && n.type !== 'battery');
    if (!nextNode) return null;
    const wantFloor = nextNode.pos[0];
    const curOrd = FLOOR_ORDER[me.f] ?? 2;
    const wantOrd = FLOOR_ORDER[wantFloor] ?? 2;
    const wantDir = wantOrd > curOrd ? 1 : -1;

    const stairs = fl.stairs || [];
    const matching = stairs.filter((s) => s.dir === wantDir);
    const pool = matching.length ? matching : stairs;
    if (pool.length) {
      let bestS = pool[0], sd = Infinity;
      for (const s of pool) {
        const d = Math.hypot(s.cx - me.pos.x, s.z1 - me.pos.z);
        if (d < sd) { sd = d; bestS = s; }
      }
      const arrow = wantDir > 0 ? '▲' : '▼';
      return { x: bestS.cx, z: bestS.z1, label: `${arrow} ${FLOOR_NAME[wantFloor]} 계단으로`, stairs: true };
    }
    return { x: me.pos.x, z: me.pos.z, label: `${FLOOR_NAME[wantFloor]}으로 이동`, stairs: true };
  }

  function updateCompass() {
    if (!active || !world) return;
    const tgt = getCompassTarget();
    compAct.textContent = world.acts[act]?.tag || `ACT ${act}`;
    compEl.classList.toggle('siren', act === 4);
    if (!tgt) {
      compTxt.textContent = actProgressText();
      compDist.textContent = '';
      return;
    }
    const dx = tgt.x - me.pos.x;
    const dz = tgt.z - me.pos.z;
    const dist = Math.hypot(dx, dz);
    c.camera.getWorldDirection(CAM_DIR);
    const camYaw = Math.atan2(CAM_DIR.x, CAM_DIR.z);
    const tgtYaw = Math.atan2(dx, dz);
    const deg = ((camYaw - tgtYaw) * 180) / Math.PI;
    compArrow.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    compTxt.textContent = tgt.label;
    compDist.textContent = `${Math.max(1, Math.round(dist))}m`;
    compEl.classList.toggle('stairs', !!tgt.stairs);

    if (act === 4 && escapeEndsAt > 0) {
      const left = Math.max(0, (escapeEndsAt - Date.now()) / 1000);
      compTimer.hidden = false;
      compTimer.textContent = `⏱ ${left.toFixed(1)}s`;
      compTimer.classList.toggle('urg', left <= 12);
    } else {
      compTimer.hidden = true;
    }
  }

  /* ── 짧은 3비트 시네마틱 인트로 (5.5초 · 스킵 가능) ── */
  function playIntro(onDone) {
    introEl?.remove();
    let ended = false;
    const timers = [];
    const finish = () => {
      if (ended) return;
      ended = true;
      for (const t of timers) clearTimeout(t);
      removeEventListener('keydown', onKey, true);
      introEl?.classList.add('out');
      const el = introEl;
      introEl = null;
      setTimeout(() => el?.remove(), 360);
      onDone?.();
    };
    const onKey = (e) => {
      if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        finish();
      }
    };
    addEventListener('keydown', onKey, true);

    const stage = h('div', { className: 'hrIntroStage' });
    const skip = h('button', { type: 'button', className: 'hrIntroSkip', textContent: '바로 시작 ▸', onclick: finish });
    introEl = h('div', { id: 'hrIntro', role: 'dialog', 'aria-label': '공포 탈출 인트로' }, stage, skip);
    document.body.append(introEl);

    const show = (kids) => {
      stage.classList.remove('in');
      void stage.offsetWidth;
      stage.replaceChildren(...kids);
      stage.classList.add('in');
    };

    c.audio.play('horror_bell', { gain: 0.72 });
    show([
      h('div', { className: 'hrInClock red', textContent: '04:04' }),
      h('p', { className: 'hrInSub', textContent: '전 구역 정전. 비상 봉쇄 가동. 누군가 복도를 걷고 있다.' }),
    ]);

    timers.push(setTimeout(() => {
      c.audio.play('horror_flicker', { gain: 0.7 });
      show([
        h('em', { className: 'hrInEyebrow', textContent: '4-ACT SURVIVAL ESCAPE' }),
        h('h2', { className: 'hrInTitle', textContent: '04:04 심야 탈출' }),
        h('div', { className: 'hrInFlow' },
          h('span', {}, h('b', { textContent: '1. 차단기' }), h('small', { textContent: '타이밍 복구' })),
          h('i', { textContent: '→' }),
          h('span', {}, h('b', { textContent: '2. 마스터키' }), h('small', { textContent: '숨참기 생존' })),
          h('i', { textContent: '→' }),
          h('span', {}, h('b', { textContent: '3. B2 발전' }), h('small', { textContent: '섬광 반격' })),
          h('i', { textContent: '→' }),
          h('span', {}, h('b', { textContent: '4. 45초 탈출' }), h('small', { textContent: '전력 질주' })),
        ),
      ]);
    }, 2000));

    timers.push(setTimeout(() => {
      show([
        h('p', { className: 'hrInTip red', textContent: '상단 나침반 화살표만 따라가면 절대 길을 잃지 않습니다.' }),
        h('p', { className: 'hrInTip', textContent: '⚡ [X] 섬광으로 귀신 기절 · 🫁 [Z] 숨참기로 붉은 시선 회피' }),
      ]);
    }, 4100));

    timers.push(setTimeout(finish, 6000));
  }

  /* ── 섬광 반격 ([X] / HUD 버튼) ── */
  function triggerStun() {
    if (!active) return;
    const H = horror();
    if (stunCd > 0) {
      c.toast(`⚡ 섬광 재충전 중 (${Math.ceil(stunCd)}초)`, 1400);
      return;
    }
    if ((H?.battery ?? 100) < 18) {
      c.toast('배터리가 부족해요! (18% 이상 필요 · 손전등을 끄거나 배터리를 주우세요)', 2200);
      return;
    }
    stunCd = hard ? 15 : 12;
    H?.charge(-18);
    H?.flash(false, 260);
    c.audio.play('horror_flicker', { gain: 0.95 });

    // 귀신이 같은 층 16m 이내에 있으면 즉시 8초 기절·퇴치!
    if (stalker && stalker.floor === me.f) {
      const dist = Math.hypot(stalker.x - me.pos.x, stalker.z - me.pos.z);
      if (dist <= 16) {
        stuns++;
        banishT = hard ? 6.5 : 8.5;
        clearStalker();
        c.audio.play('horror_stinger', { gain: 0.85 });
        H?.calm(16);
        H?.subtitle('⚡ 섬광 명중!', `잔류자가 비명을 지르며 어둠 속으로 물러났다! (${Math.round(banishT)}초 안전)`, 3400);
        if (coop && !net.solo) net.send({ t: 'esc', k: 'stun' });
        return;
      }
    }
    // 붉은 기척이 다가올 때 섬광을 쏘면 시선을 잠깐 흩트림
    if (gaze && gaze.phase === 'warn') {
      gaze = null;
      clearGazeFx();
      nextGazeT = 20 + Math.random() * 8;
      c.audio.play('horror_stinger', { gain: 0.55 });
      return;
    }
    c.toast('⚡ 섬광 발사! (가까이 온 귀신에게 맞추면 8초간 퇴치할 수 있어요)', 2200);
  }

  /* ── 귀신(잔류자) 추격 AI ── */
  function spawnStalker(forced = false, behind = false) {
    if (!active || !c.fl() || !c.space()) return;
    if (!forced && banishT > 0) return;
    const S = c.space();
    let best = null, bestD = 0;
    c.camera.getWorldDirection(CAM_DIR);
    for (let i = 0; i < 18; i++) {
      const baseAng = behind ? Math.atan2(-CAM_DIR.z, -CAM_DIR.x) + (Math.random() - 0.5) * 1.1 : Math.random() * Math.PI * 2;
      const dist = act === 4 ? 7.5 + Math.random() * 4 : me.f === 'B2' ? 9 + Math.random() * 4.5 : 10.5 + Math.random() * 5.5;
      const [sx, sz] = S.snap(me.pos.x + Math.cos(baseAng) * dist, me.pos.z + Math.sin(baseAng) * dist);
      const d = Math.hypot(sx - me.pos.x, sz - me.pos.z);
      if (d > bestD && d > 6.5) { bestD = d; best = [sx, sz]; }
    }
    if (!best) return;
    clearStalker();
    const b = new Billboard(c.scene);
    const img = makeStalkerFallback();
    b.image(img, img.height / 1.94);
    b.show(true);
    stalker = { b, x: best[0], z: best[1], hideT: 0, floor: me.f, hitCd: 0, stepT: 0.35 };
    horror()?.flicker(0.95);
    c.audio.play('horror_bell', { gain: 0.6 });
    horror()?.subtitle('', '…등 뒤에서 발소리가 빨라진다…', 2600);
  }

  function updateStalker(dt) {
    if (!active) return;
    if (banishT > 0) { banishT = Math.max(0, banishT - dt); return; }
    const canAuto = act >= 3 || (act === 2 && hard) || me.f === 'B2';
    if (!stalker) {
      const rate = act === 4 ? 0.22 : me.f === 'B2' ? 0.065 : hard ? 0.045 : 0.028;
      if (canAuto && !pane && Math.random() < dt * rate) spawnStalker(false, act === 4);
      return;
    }
    if (stalker.floor !== me.f) { clearStalker(); return; }
    if (stalker.hitCd > 0) stalker.hitCd -= dt;

    const H = horror();
    const dx = me.pos.x - stalker.x, dz = me.pos.z - stalker.z;
    const dist = Math.hypot(dx, dz) || 0.01;
    const quiet = !me.move && (holdingBreath || !H?.torch) && act !== 4;
    const sprinting = me.move === 2;
    const baseSpd = act === 4 ? (hard ? 2.85 : 2.5) : me.f === 'B2' ? (hard ? 2.45 : 2.1) : (hard ? 2.2 : 1.85);
    const speed = quiet ? (dist < 5.2 ? 0.3 : 0.44) : baseSpd + (H?.torch ? 0.22 : 0) + (sprinting ? 0.32 : 0);

    if (quiet && dist > 2.4) {
      stalker.hideT += dt * (holdingBreath ? 1.9 : 1.15);
      // 지근거리(5.5m 이내) 대치 중에는 거친 숨소리가 코앞에서 들려 극도의 긴장감 형성
      if (dist < 5.8 && (stalker.breathT = (stalker.breathT || 0) - dt) <= 0) {
        stalker.breathT = 1.6;
        c.audio.play('horror_breath', { x: stalker.x, z: stalker.z, gain: 0.78 });
      }
      if (stalker.hideT > 3.4) {
        H?.subtitle('', '…발소리가 어둠 너머로 멀어졌다…', 2400);
        H?.calm(16);
        clearStalker();
        return;
      }
    } else {
      stalker.hideT = Math.max(0, stalker.hideT - dt * 2.2);
      const nx = stalker.x + (dx / dist) * speed * dt;
      const nz = stalker.z + (dz / dist) * speed * dt;
      const [sx, sz] = c.space().snap(nx, nz);
      stalker.x = sx; stalker.z = sz;
      if ((stalker.stepT -= dt) <= 0) {
        stalker.stepT = Math.max(0.22, 0.65 - Math.max(0, 1 - dist / 14) * 0.38);
        c.audio.play('horror_stomp', { x: stalker.x, z: stalker.z, gain: Math.min(1, 0.28 + (1 - Math.min(1, dist / 16)) * 0.72) });
      }
    }

    const base = Math.max(0, c.space()?.base(stalker.x, stalker.z) || 0);
    const b = stalker.b;
    const liveImg = getStalkerImage();
    if (liveImg && b.img !== liveImg) b.image(liveImg, liveImg.height / 1.94);
    b.t += dt;
    b.u.uT.value = b.t;
    b.u.uSway.value = Math.sin(b.t * 4.6) * 0.045;
    b.u.tint.value.setRGB(...c.lightAt(stalker.x, stalker.z));
    b.place(stalker.x, base, stalker.z, c.camera.position.x, c.camera.position.z);

    H?.setTension(Math.max(0, Math.min(1, 1 - (dist - 1.3) / 13)));

    if (dist < 1.35 && stalker.hitCd <= 0) {
      stalker.hitCd = 7;
      if (coop && !net.solo && members.length >= 2) {
        trappedUntil = Date.now() + 14_000;
        net.send({ t: 'esc', k: 'trap', floor: me.f });
        H?.charge(-25);
        if (H?.torch) H.toggleTorch(false);
        H?.scare('붙잡혔다! 동료가 손전등을 비춰 구해 줘야 한다! (14초)', { speaker: '어둠 속박', blackout: 2.2, red: true, ms: 4600, jump: 'hands' });
        clearStalker();
      } else {
        encounters++;
        if (coop && !net.solo) net.send({ t: 'esc', k: 'enc', floor: me.f });
        // 실제로 붙잡혔을 때의 체감 패널티: 손전등 강제 쇼트(배터리 -30% + 암전) + 물리적 후퇴/끌려감
        H?.charge(-30);
        if (H?.torch) H.toggleTorch(false);
        if (act === 4 && escapeEndsAt > 0) {
          escapeEndsAt = Math.max(Date.now() + 3000, escapeEndsAt - 5000);
          H?.scare('어깨를 움켜잡혀 5초를 빼앗겼다! 손전등이 꺼졌다!', { speaker: '', blackout: 2.4, red: true, ms: 3200, jump: 'face' });
        } else if (encounters >= 2 && c.fl()?.start && c.space()) {
          const [rx, rz] = c.space().snap(...c.fl().start);
          me.pos.set(rx, 0, rz);
          me.vel.set(0, 0, 0);
          c.G.turn?.(Math.random() * Math.PI * 2, 0.08);
          H?.scare('어둠 속으로 끌려갔다… 손전등이 고장 나고 입구로 내동댕이쳐졌다.', { speaker: '', blackout: 3.6, red: true, ms: 3800, jump: 'face' });
        } else {
          if (c.space()) {
            const [bx, bz] = c.space().snap(me.pos.x + (dx / dist) * 2.2, me.pos.z + (dz / dist) * 2.2);
            me.pos.x = bx; me.pos.z = bz;
          }
          c.G.turn?.(Math.atan2(stalker.x - me.pos.x, stalker.z - me.pos.z), 0.06);
          H?.scare('차가운 손에 붙잡혀 손전등이 쇼트 났다! (배터리 -30%)', { speaker: '', blackout: 3.2, red: true, ms: 3400, jump: 'face' });
        }
        banishT = 6.5;
        clearStalker();
      }
    }
  }

  /* ── 「붉은 기척 (Red Gaze)」 무자막·무게이지 감각 생존 이벤트 (ACT 2 & ACT 3) ──
     배너·카운트다운 바 없이 정적·이명·전등 깜빡임·붉은 안개·발소리/숨소리만으로 긴장감을 전달한다. */
  function updateGaze(dt) {
    if (!active || (act !== 2 && act !== 3)) {
      if (gaze) { gaze = null; clearGazeFx(); }
      return;
    }
    if (pane || trappedUntil > 0) return;

    const H = horror();
    if (!gaze) {
      if ((nextGazeT -= dt) <= 0) {
        gaze = {
          phase: 'warn',
          t: 0,
          dur: (hard ? 2.4 : 3.0) + Math.random() * 1.1,
          caught: false,
          step2: false,
          whispered: false,
          lastAlert: -1,
        };
        document.documentElement.classList.add('hrGazeWarn');
        c.audio.setMusicDip?.(0.1, 1.3);
        c.audio.play('horror_tinnitus', { gain: 0.45 });
        c.audio.play('horror_bell', { gain: 0.48 });
        H?.flicker(1.15);
      }
      return;
    }

    gaze.t += dt;
    const u = Math.min(1, gaze.t / gaze.dur);

    if (gaze.phase === 'warn') {
      // 다가오는 전조: 붉은 안개와 심박이 서서히 조여들고, 중간에 속삭임/깜빡임이 한 번 더 스침
      if (!stalker) H?.setTension(0.22 + u * 0.45);
      const wantA = Math.round((0.18 + u * 0.44) * 10) / 10;
      if (wantA !== gaze.lastAlert) { gaze.lastAlert = wantA; H?.setAlert(wantA); }
      if (!gaze.whispered && u > 0.48) {
        gaze.whispered = true;
        c.audio.play('horror_whisper', { gain: 0.52 });
        H?.flicker(0.6);
      }
      if (gaze.t >= gaze.dur) {
        gaze = {
          phase: 'sweep',
          t: 0,
          dur: (hard ? 3.2 : 2.9) + Math.random() * 1.3,
          caught: false,
          step2: false,
          lastAlert: 0.85,
        };
        document.documentElement.classList.remove('hrGazeWarn');
        document.documentElement.classList.add('hrGazeSweep');
        c.audio.play('horror_stomp', { gain: 0.88 });
        c.audio.play('horror_breath', { gain: 0.72 });
        H?.setAlert(0.85);
        if (!stalker) H?.setTension(0.86);
      }
    } else {
      // 훑고 지나가는 순간: 바로 옆을 지나는 발소리와 숨소리만 들린다
      if (!gaze.step2 && gaze.t >= gaze.dur * 0.48) {
        gaze.step2 = true;
        c.audio.play('horror_stomp', { gain: 0.7 });
        c.audio.play('horror_static', { gain: 0.35 });
      }
      const safe = !me.move && (holdingBreath || !H?.torch);
      if (!safe && !gaze.caught && gaze.t > 0.35) {
        gaze.caught = true;
        gaze = null;
        clearGazeFx();
        nextGazeT = (hard ? 18 : 24) + Math.random() * 8;
        encounters++;
        if (coop && !net.solo) net.send({ t: 'esc', k: 'enc', floor: me.f });
        // 붉은 기척에 들키면 갑툭튀 대신 손전등 강제 암전(-20%) + 추격자가 암흑 속에서 달려듦
        H?.charge(-20);
        if (H?.torch) H.toggleTorch(false);
        c.audio.play('horror_slam', { gain: 0.88 });
        H?.flash(true, 340);
        H?.scare('', { blackout: 2.6, red: true, jump: false });
        spawnStalker(true, true);
        return;
      }

      if (gaze.t >= gaze.dur) {
        gaze = null;
        clearGazeFx();
        nextGazeT = (hard ? 19 : 25) + Math.random() * 10;
        c.audio.play('horror_breath', { gain: 0.25 });
        H?.calm(15);
      }
    }
  }

  /* ── 타이밍 게이지 미니게임 (ACT 1 차단기 & ACT 3 발전기) ── */
  function openTimingGame(node) {
    pane?.close(true);
    timingCleanup?.();
    timingCleanup = null;

    const isGen = node.type === 'generator';
    const zoneW = isGen ? (hard ? 15 : 21) : (hard ? 18 : 25);
    const zoneStart = 28 + Math.random() * (44 - zoneW);
    const speed = isGen ? (hard ? 1.55 : 1.25) : (hard ? 1.35 : 1.02); // 왕복 속도
    let pos = 0;
    let dir = 1;
    let raf = 0;
    let last = performance.now();
    let ended = false;

    const zoneEl = h('div', { className: 'hrTzone' });
    zoneEl.style.left = `${zoneStart}%`;
    zoneEl.style.width = `${zoneW}%`;
    const needleEl = h('div', { className: 'hrTneedle' });
    const trackEl = h('div', { className: 'hrTtrack' }, zoneEl, needleEl);
    const msgEl = h('p', { className: 'hrTmsg', textContent: '초록 구간에 바늘이 들어올 때 [Space] 또는 아래 버튼을 누르세요!' });

    const cleanup = () => {
      cancelAnimationFrame(raf);
      removeEventListener('keydown', onKey, true);
      timingCleanup = null;
    };

    const hit = () => {
      if (ended) return;
      const inZone = pos >= zoneStart && pos <= zoneStart + zoneW;
      if (inZone) {
        ended = true;
        cleanup();
        trackEl.classList.add('ok');
        msgEl.textContent = isGen ? '⚡ 비상 발전기 가동 완료! 사이렌이 울린다!!' : '⚡ 차단기 복구 성공!';
        c.audio.play('horror_unlock', { gain: 0.9 });
        setTimeout(() => {
          pane?.close(true);
          pane = null;
          completeNode(node);
        }, 320);
      } else {
        ended = true;
        cleanup();
        trackEl.classList.add('fail');
        msgEl.textContent = '💥 합선!! 큰 소리에 귀신이 이쪽으로 달려온다!!';
        c.audio.play('horror_alarm', { gain: 0.9 });
        horror()?.flash(true, 380);
        horror()?.addTrauma(0.5);
        setTimeout(() => {
          pane?.close(true);
          pane = null;
          spawnStalker(true, false);
        }, 550);
      }
    };

    const onKey = (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        hit();
      } else if (e.code === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        ended = true;
        cleanup();
        pane?.close(true);
        pane = null;
      }
    };

    const loop = (now) => {
      if (ended) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      pos += dir * speed * 100 * dt;
      if (pos >= 100) { pos = 100; dir = -1; }
      else if (pos <= 0) { pos = 0; dir = 1; }
      needleEl.style.left = `${pos.toFixed(2)}%`;
      raf = requestAnimationFrame(loop);
    };

    addEventListener('keydown', onKey, true);
    timingCleanup = cleanup;
    raf = requestAnimationFrame(loop);

    pane = c.pane({
      key: 'escape',
      title: isGen ? '⚡ B2 비상 발전기 점화' : `⚡ ${node.pos[3]}`,
      cls: 'plHorror',
      body: [
        h('div', { className: 'hrTiming' },
          trackEl,
          msgEl,
          h('button', { type: 'button', className: 'hrHitBtn', onclick: hit }, isGen ? '⚡ 발전기 가동! (Space)' : '⚡ 지금 올리기! (Space)'),
        ),
      ],
      onClose: () => { ended = true; cleanup(); pane = null; },
    });
  }

  /* ── 목표 완료 & 막(ACT) 전환 ── */
  function advanceAct(nextAct, by = null) {
    if (!active || !world || nextAct <= act || nextAct > 4) return;
    act = nextAct;
    if (act === 4) {
      if (!escapeEndsAt) escapeEndsAt = Date.now() + (hard ? 38_000 : 48_000);
      document.documentElement.classList.add('hrSiren');
      sirenTick = 0.2;
      c.audio.play('horror_alarm', { gain: 1 });
      horror()?.setAlert(0.95);
    } else {
      horror()?.setAlert(act === 3 ? 0.55 : 0.28);
    }
    horror()?.calm(25);
    horror()?.charge(25);
    c.G.fired?.('horror:step');
    c.audio.play('horror_unlock', { gain: 0.92 });
    stand();
    updateStatus();

    const a = world.acts[act];
    horror()?.chapterTitle(a.tag, a.title, by ? `[협동 · ${by}] ${a.goal}` : a.goal);

    if (act === 2) {
      nextGazeT = 9;
      horror()?.subtitle('ACT 2 시작', `나침반을 따라 ${FLOOR_NAME[world.keyFloor]} 마스터키 2개를 확보하세요! 붉은 시선이 오면 [Z] 숨참기!`, 5000);
    } else if (act === 3) {
      nextGazeT = 14;
      horror()?.subtitle('B2 봉쇄 해제!', '하단 [🚪 B2 진입] 버튼 또는 1F 비상계단 아래로 B2 지하동에 들어가세요!', 5500);
    } else if (act === 4) {
      banishT = 0;
      setTimeout(() => { if (active && act === 4) spawnStalker(true, true); }, 1800);
      horror()?.subtitle('🚨 45초 대탈출!', '비상등이 켜졌다! 상단 나침반을 따라 B2 동쪽 비상 탈출구로 전력 질주!', 5000);
    }
  }

  function checkActProgression() {
    if (!active || !world) return;
    if (act === 1 && done.has('b1') && done.has('b2') && done.has('b3')) {
      if (coop && !net.solo) net.send({ t: 'esc', k: 'act', act: 2 });
      else advanceAct(2);
    } else if (act === 2 && done.has('k1') && done.has('k2')) {
      if (coop && !net.solo) net.send({ t: 'esc', k: 'act', act: 3 });
      else advanceAct(3);
    } else if (act === 3 && done.has('gen')) {
      if (coop && !net.solo) net.send({ t: 'esc', k: 'act', act: 4 });
      else advanceAct(4);
    }
  }

  function completeNode(node) {
    if (!active || !world) return;
    if (done.has(node.id)) return;
    done.add(node.id);
    if (coop && !net.solo) net.send({ t: 'esc', k: 'node', id: node.id });
    stand();
    updateStatus();

    if (node.type === 'breaker') {
      const n = ['b1', 'b2', 'b3'].filter((id) => done.has(id)).length;
      if (n === 1) horror()?.subtitle('차단기 1/3', '전력이 일부 돌아왔다. 나침반을 따라 다음 차단기로!', 3000);
      else if (n === 2) {
        horror()?.flicker(1.4);
        horror()?.subtitle('⚠️ 차단기 2/3 — 불이 꺼졌다!', '어둠 속에서 무언가 깨어났다! [X] 섬광으로 반격하거나 피해라!', 4200);
        setTimeout(() => { if (active && act === 1) spawnStalker(true, false); }, 1100);
      }
    } else if (node.type === 'key') {
      const n = ['k1', 'k2'].filter((id) => done.has(id)).length;
      c.audio.play('horror_unlock', { gain: 0.78 });
      horror()?.subtitle(`마스터키 ${n}/2 확보`, n === 1 ? '하나 더 남았다! 붉은 시선을 조심하며 나침반으로 이동!' : '마스터키 2개 확보 완료!', 3200);
    } else if (node.type === 'fuse') {
      const n = ['f1', 'f2', 'f3'].filter((id) => done.has(id)).length;
      c.audio.play('stamp', { gain: 0.85 });
      if (n === 2) spawnStalker(false, true);
      horror()?.subtitle(`고압 퓨즈 ${n}/3 회수`, n < 3 ? '나침반을 따라 남은 퓨즈를 모으세요!' : '퓨즈 3개 모두 확보! B2 비상 발전실로 가세요!', 3400);
    }
    checkActProgression();
  }

  function inspectNode(node) {
    if (!active || !world) return;
    if (node.type === 'battery') {
      batsUsed.add(node.id);
      c.audio.play('switch', { gain: 0.9 });
      horror()?.charge(45);
      c.toast('🔋 비상 배터리 회수! 손전등 +45%', 2400);
      stand();
      return;
    }
    if (node.type === 'breaker' || node.type === 'generator') {
      openTimingGame(node);
      return;
    }
    if (node.type === 'key' || node.type === 'fuse') {
      completeNode(node);
      return;
    }
    if (node.type === 'exit') {
      if (coop && !net.solo) net.send({ t: 'esc', k: 'finish', win: true });
      else finishRun(true);
    }
  }

  /* ── 시작 / 종료 / 결과 ── */
  function computeRank(win, elapsed) {
    if (!win) return 'F';
    const min = elapsed / 60000;
    if (hard && encounters === 0 && min <= 8) return 'S+';
    if (encounters <= 1 && min <= 10) return 'S';
    if (encounters <= 3) return 'A';
    return 'B';
  }

  function finishRun(win, serverRes = null) {
    const elapsed = serverRes?.elapsed ?? (Date.now() - startAt);
    const enc = serverRes?.enc ?? encounters;
    const stunN = serverRes?.stuns ?? stuns;
    const rescN = serverRes?.rescues ?? rescues;
    const rank = computeRank(win, elapsed);
    const pts = win ? (rank === 'S+' ? 250 : rank === 'S' ? 200 : rank === 'A' ? 160 : 120) : 30;
    cleared = { win, elapsed, encounters: enc, stuns: stunN, rescues: rescN, rank, pts, members: serverRes?.members || members };

    timingCleanup?.();
    active = false;
    coop = false;
    world = null;
    gaze = null;
    escapeEndsAt = 0;
    setBreathHold(false);
    clearProps();
    clearStalker();
    showHud(false);
    c.status('escape', null);
    horror()?.setAlert(0);

    if (win) {
      c.audio.play('success', { gain: 0.95 });
      horror()?.setStory(false);
      c.G.quests?.grantPoints?.(pts);
      c.G.fired?.('horror:step');
      openEnding();
    } else {
      horror()?.jumpscare('face', { force: true, dur: 0.78 });
      horror()?.subtitle('탈출 실패', '제한 시간이 끝나며 비상 철문이 굳게 닫혔다…', 4200);
      setTimeout(() => openEnding(), 950);
    }
  }

  function applyRun({ full, isCoop, isHard, initAct = 1, initDone = [], initEnc = 0, initStuns = 0, initRescues = 0, initStart = Date.now(), initEscapeEnds = 0, initMembers = [] }) {
    timingCleanup?.();
    active = true;
    coop = isCoop;
    hard = isHard;
    world = buildWorld(full);
    act = initAct;
    startAt = initStart;
    escapeEndsAt = initEscapeEnds || 0;
    encounters = initEnc;
    stuns = initStuns;
    rescues = initRescues;
    members = initMembers;
    cleared = null;
    done.clear(); for (const x of initDone) done.add(x);
    batsUsed.clear();
    mirrorsDone.clear();
    trappedMap.clear();
    trappedUntil = 0;
    banishT = 0;
    stunCd = 0;
    breath = 100;
    breathExhausted = false;
    setBreathHold(false);
    gaze = null;
    nextGazeT = 16;
    clearStalker();

    horror()?.setStory(true, { hard });
    horror()?.setAlert(act === 4 ? 0.95 : act === 3 ? 0.55 : act === 2 ? 0.28 : 0.08);
    if (act === 4) document.documentElement.classList.add('hrSiren');
    pane?.close(true);
    pane = null;

    showHud(true);
    stand();
    updateStatus();
    updateCompass();

    const a = world.acts[act];
    if (initAct === 1 && !initDone.length) {
      playIntro(() => {
        if (!active) return;
        horror()?.chapterTitle(a.tag, a.title, a.goal);
      });
    } else {
      c.audio.play('horror_bell', { gain: 0.7 });
      horror()?.chapterTitle(a.tag, a.title, a.goal);
    }
  }

  function clearCountdown() {
    cancelAnimationFrame(countRaf);
    countRaf = 0;
    countAt = 0;
    lastCountTick = 4;
    countEl?.remove();
    countEl = null;
  }

  function runCountdown(targetMs, onZero = null) {
    clearCountdown();
    pane?.close(true);
    pane = null;
    countAt = targetMs;
    lastCountTick = 4;
    const numEl = h('strong', { textContent: '3' });
    const subEl = h('p', { textContent: '전 구역 전원이 곧 차단됩니다…' });
    countEl = h('div', { id: 'hrLobbyCount', role: 'status' },
      h('em', { textContent: '04:04 BLACKOUT IN' }),
      numEl,
      subEl,
    );
    document.body.append(countEl);
    c.audio.play('horror_bell', { gain: 0.78 });

    const step = () => {
      if (!countEl) return;
      const rem = Math.ceil((countAt - Date.now()) / 1000);
      if (rem > 0) {
        if (rem !== lastCountTick) {
          lastCountTick = rem;
          numEl.textContent = String(rem);
          numEl.classList.remove('pop');
          void numEl.offsetWidth;
          numEl.classList.add('pop');
          c.audio.play('horror_bell', { gain: 0.65 });
        }
        countRaf = requestAnimationFrame(step);
      } else {
        numEl.textContent = '04:04';
        numEl.classList.add('red');
        subEl.textContent = '정전. 작전을 시작합니다.';
        c.audio.play('horror_flicker', { gain: 0.9 });
        const el = countEl;
        countEl = null;
        countRaf = 0;
        setTimeout(() => el?.remove(), 420);
        onZero?.();
      }
    };
    countRaf = requestAnimationFrame(step);
  }

  function enterSoloLobby() {
    if (!me.prof) return;
    lobbyMode = 'solo';
    lobbyHost = me.id;
    members = [{ id: me.id, name: me.prof.name, host: true, ready: true }];
    lobbyChat = [];
    updateStatus();
    openDossier();
  }

  function openCoopLobby() {
    if (!me.prof || net.solo) return enterSoloLobby();
    if (!net.live) return c.toast('서버와 연결 중이에요. 잠시 후 다시 눌러 주세요.', 2800);
    net.send({ t: 'esc', k: 'open', hard: wantHard, full: canEnter(me.prof.rank, '2F') });
  }

  function leaveLobby() {
    const wasCoop = lobbyMode === 'coop';
    clearCountdown();
    lobbyMode = null;
    lobbyChat = [];
    lobbyDraft = '';
    if (wasCoop && !net.solo) net.send({ t: 'esc', k: 'leave' });
    pane?.close(true);
    pane = null;
    updateStatus();
  }

  function startSolo() {
    if (!me.prof) return;
    lobbyMode = null;
    runCountdown(Date.now() + 3100, () => {
      applyRun({
        full: canEnter(me.prof.rank, '2F'),
        isCoop: false,
        isHard: wantHard,
        initMembers: [{ id: me.id, name: me.prof.name }],
      });
    });
  }

  function startCoopGo() {
    if (!me.prof || net.solo) return startSolo();
    if (!net.live) return c.toast('서버와 연결 중이에요.', 2400);
    net.send({ t: 'esc', k: 'go' });
  }

  function joinCoop() {
    if (!me.prof || net.solo) return;
    if (!net.live) return c.toast('서버와 연결 중이에요. 잠시 후 다시 눌러 주세요.', 2800);
    net.send({ t: 'esc', k: 'join' });
  }

  function stopRun(keepTheme = false) {
    if ((coop || lobbyMode === 'coop') && !net.solo) net.send({ t: 'esc', k: 'leave' });
    clearCountdown();
    timingCleanup?.();
    active = false;
    coop = false;
    lobbyMode = null;
    world = null;
    gaze = null;
    escapeEndsAt = 0;
    setBreathHold(false);
    clearProps();
    clearStalker();
    showHud(false);
    c.status('escape', null);
    horror()?.setAlert(0);
    horror()?.setStory(false);
    if (keepTheme) c.G.setSetting('theme', 'horror');
    else if (c.G.settings?.theme === 'horror' || horror()?.themeOn) c.G.setSetting('theme', 'auto');
    pane?.close(true);
    pane = null;
    updateStatus();
  }

  /* ── 협동 서버 동기화 (전용 대기실 + 카운트다운 + 4막 진행) ── */
  function handleServer(m) {
    if (!m) return;
    if (m.err) c.toast(m.err, 3200);
    coopLive = m.live ? { live: true, ph: m.ph || 'play', host: m.host, n: m.n, act: m.act, hard: m.hard, members: m.members || [] } : { live: false };

    if (!m.live) {
      trappedMap.clear();
      trappedUntil = 0;
      clearCountdown();
      if (lobbyMode === 'coop') {
        lobbyMode = null;
        if (pane) openDossier();
      }
      if (coop && active) {
        if (m.ev === 'finish') finishRun(m.win !== false, m);
        else { stopRun(false); c.toast('협동 공포 탈출이 종료됐어요.', 2600); }
      } else {
        updateStatus();
      }
      return;
    }

    if (!m.mine) {
      if (m.ev === 'open') c.toast(`🔴 ${m.by} 사원이 공포 탈출 대기실을 열었어요! (B → 놀거리)`, 4200);
      if (pane && !active && !lobbyMode) openDossier();
      updateStatus();
      return;
    }

    members = m.members || [];
    lobbyHost = m.host || '';
    if (Array.isArray(m.chat)) lobbyChat = m.chat;

    // 1) 전용 대기실 단계
    if (m.ph === 'lobby') {
      lobbyMode = 'coop';
      wantHard = !!m.hard;
      updateStatus();
      if (m.ev === 'open' || m.ev === 'join' || pane) openDossier();
      return;
    }

    // 2) 3-2-1 정전 카운트다운 단계
    if (m.ph === 'count') {
      lobbyMode = 'coop';
      wantHard = !!m.hard;
      if (m.ev === 'count' || !countEl) runCountdown(m.countAt || Date.now() + 3100);
      return;
    }

    // 3) 본 게임 진행 단계 ('play')
    clearCountdown();
    lobbyMode = null;
    trappedMap.clear();
    for (const tr of m.trapped || []) trappedMap.set(tr.id, tr);

    if (!active || !coop) {
      applyRun({
        full: m.full,
        isCoop: true,
        isHard: !!m.hard,
        initAct: m.act || 1,
        initDone: m.done || [],
        initEnc: m.enc || 0,
        initStuns: m.stuns || 0,
        initRescues: m.rescues || 0,
        initStart: m.startAt || Date.now(),
        initEscapeEnds: m.escapeEndsAt || 0,
        initMembers: members,
      });
      return;
    }

    if (Array.isArray(m.done)) {
      for (const id of m.done) done.add(id);
    }
    if (m.escapeEndsAt) escapeEndsAt = m.escapeEndsAt;
    if (typeof m.enc === 'number') encounters = m.enc;
    if (typeof m.stuns === 'number') stuns = m.stuns;
    if (typeof m.rescues === 'number') rescues = m.rescues;

    if (m.ev === 'act' && m.act > act) {
      advanceAct(m.act, m.by);
    } else if (m.ev === 'node') {
      stand();
      updateStatus();
      if (m.by && m.by !== me.prof?.name) c.toast(`🤝 ${m.by} 님이 목표를 완료했어요! (${actProgressText()})`, 2600);
    } else if (m.ev === 'stun') {
      banishT = Math.max(banishT, 6);
      clearStalker();
      if (m.by !== me.prof?.name) c.toast(`⚡ ${m.by} 님이 섬광으로 귀신을 기절시켰어요!`, 2600);
    } else if (m.ev === 'trap') {
      if (m.victim !== me.id) {
        c.audio.play('horror_alarm', { gain: 0.72 });
        c.toast(`🆘 ${m.by} 님이 ${FLOOR_NAME[m.floor] || m.floor}에서 잡혔어요! 손전등으로 구출하세요!`, 5000);
      }
    } else if (m.ev === 'rescue') {
      if (m.victim === me.id) {
        trappedUntil = 0;
        horror()?.calm(26);
        horror()?.subtitle('구출 성공!', `${m.by} 사원의 손전등 빛이 어둠을 찢고 당신을 구해 냈다!`, 3600);
      } else {
        c.toast(`🔦 ${m.by} 님이 ${m.victimName || '동료'} 님을 구출했어요!`, 3200);
      }
    } else if (m.ev === 'join' || m.ev === 'left') {
      updateStatus();
    }
  }

  /* ── 시작 메뉴 / 전용 공포 대기실 / 상황판 / 결과 창 ── */
  function brightControl() {
    const H = horror();
    const cur = H?.brightness ?? 1;
    const out = h('output', { textContent: `${Math.round(cur * 100)}%` });
    const inp = h('input', {
      type: 'range', min: '0.5', max: '2', step: '0.05', value: String(cur),
      oninput: () => { const v = +inp.value; H?.setBrightness(v); out.textContent = `${Math.round(v * 100)}%`; },
    });
    return h('label', { className: 'hrBright' }, h('span', { textContent: '☀ 화면 밝기' }), inp, out);
  }

  function renderWaitingRoom() {
    const H = horror();
    const isCoopLobby = lobbyMode === 'coop';
    const isHost = !isCoopLobby || lobbyHost === me.id;
    const sm = H?.scareMode || 'full';
    const myMem = members.find((x) => x.id === me.id);
    const myReady = !!myMem?.ready;
    const readyCount = members.filter((x) => x.ready).length;

    const rosterEl = h('div', { className: 'hrRoster' },
      h('div', { className: 'hrRosterHead' },
        h('span', { textContent: isCoopLobby ? `참가 대원 (${members.length}/16명)` : '개인 작전 준비' }),
        h('em', { textContent: isCoopLobby ? `준비 완료 ${readyCount}/${members.length}` : '✓ 장비 점검 완료' }),
      ),
      h('ul', { className: 'hrRosterList' }, ...members.map((m) =>
        h('li', { className: `${m.ready ? 'ok' : ''}${m.id === me.id ? ' me' : ''}` },
          h('b', { textContent: `${m.host ? '👑 ' : ''}${m.name}` }),
          h('span', { className: m.ready ? 'tag ok' : 'tag', textContent: m.host ? '방장' : m.ready ? '✓ 준비' : '대기 중' }),
        ),
      )),
    );

    const diffRow = isHost
      ? h('div', { className: 'hrMode' },
          h('button', {
            type: 'button', className: !wantHard ? 'on' : '',
            onclick: () => {
              wantHard = false;
              if (isCoopLobby && !net.solo) net.send({ t: 'esc', k: 'cfg', hard: false });
              else openDossier();
            },
          }, '표준 모드'),
          h('button', {
            type: 'button', className: wantHard ? 'on' : '',
            onclick: () => {
              wantHard = true;
              if (isCoopLobby && !net.solo) net.send({ t: 'esc', k: 'cfg', hard: true });
              else openDossier();
            },
          }, '하드코어'),
        )
      : h('div', { className: 'hrSyncDiff' },
          h('span', { textContent: '방 난이도' }),
          h('b', { className: wantHard ? 'hard' : '', textContent: wantHard ? '🔥 하드코어' : '표준 모드' }),
        );

    let chatBox = null;
    if (isCoopLobby) {
      const logUl = h('ul', { className: 'hrLobbyLog' }, ...lobbyChat.slice(-8).map((c0) =>
        h('li', { className: c0.sys ? 'sys' : '' },
          !c0.sys && h('b', { textContent: c0.by }),
          h('span', { textContent: c0.m }),
        ),
      ));
      const inp = h('input', {
        type: 'text', maxLength: 55, value: lobbyDraft, placeholder: '대기실 한마디…', autocomplete: 'off',
        oninput: () => { lobbyDraft = inp.value; },
      });
      const form = h('form', {
        className: 'hrLobbyForm',
        onsubmit: (e) => {
          e.preventDefault();
          const v = inp.value.trim();
          if (!v) return;
          lobbyDraft = '';
          inp.value = '';
          net.send({ t: 'esc', k: 'say', m: v });
        },
      }, inp, h('button', { type: 'submit', textContent: '전송' }));

      chatBox = h('div', { className: 'hrLobbyChat' },
        h('div', { className: 'hrQuickRow' }, ...QUICK_SIGNALS.map((sig) =>
          h('button', { type: 'button', textContent: sig, onclick: () => net.send({ t: 'esc', k: 'say', m: sig }) }),
        )),
        logUl,
        form,
      );
      queueMicrotask(() => { logUl.scrollTop = logUl.scrollHeight; });
    }

    const startLabel = isCoopLobby
      ? (readyCount === members.length ? `🔦 전원 투입 · 작전 개시 (${members.length}명)` : `🔦 작전 개시 (준비 ${readyCount}/${members.length})`)
      : '🔦 전원 차단 · 작전 개시';

    pane = c.pane({
      key: 'escape',
      title: isCoopLobby ? '04:04 공포 협동 대기실' : '04:04 공포 작전 대기실',
      cls: 'plHorror hrLobbyPane',
      body: [
        h('div', { className: 'hrCard goal' },
          h('b', { textContent: '작전 브리핑 · 4막 심야 대탈출' }),
          h('p', { textContent: '① 1F 차단기 3개 → ② 마스터키 & 숨참기(Z) → ③ B2 퓨즈 & 섬광(X) → ④ 45초 대탈출' }),
          h('small', { textContent: '출발 전 화면 밝기와 깜놀 강도를 미리 맞춰 두세요.' }),
        ),
        rosterEl,
        diffRow,
        h('div', { className: 'hrMode three' },
          h('button', { type: 'button', className: sm === 'full' ? 'on' : '', onclick: () => { H?.setScareMode('full'); openDossier(); } }, '깜놀 최대'),
          h('button', { type: 'button', className: sm === 'mild' ? 'on' : '', onclick: () => { H?.setScareMode('mild'); openDossier(); } }, '약하게'),
          h('button', { type: 'button', className: sm === 'off' ? 'on' : '', onclick: () => { H?.setScareMode('off'); openDossier(); } }, '깜놀 끄기'),
        ),
        brightControl(),
        chatBox,
        h('div', { className: 'plBtns' },
          isHost
            ? h('button', { type: 'button', className: 'main hrGoBtn', onclick: () => (isCoopLobby ? startCoopGo() : startSolo()) }, startLabel)
            : h('button', {
                type: 'button',
                className: myReady ? 'hrReadyBtn on' : 'main hrReadyBtn',
                onclick: () => net.send({ t: 'esc', k: 'ready' }),
              }, myReady ? '✓ 준비 완료 (취소)' : '✓ 준비 완료'),
          h('button', { type: 'button', className: 'stop', onclick: leaveLobby }, '나가기'),
        ),
      ].filter(Boolean),
      onClose: () => { pane = null; },
    });
  }

  function openDossier() {
    pane?.close(true);
    const H = horror();

    if (!active && lobbyMode) {
      renderWaitingRoom();
      return;
    }

    if (!active) {
      const themeOn = !!H?.themeOn;
      const hasLobby = !net.solo && coopLive?.live && coopLive.ph === 'lobby';
      const hasLive = !net.solo && coopLive?.live && coopLive.ph !== 'lobby';
      pane = c.pane({
        key: 'escape',
        title: '04:04 심야 탈출',
        cls: 'plHorror',
        body: [
          h('div', { className: 'hrCard goal' },
            h('b', { textContent: '4막 액션·생존 공포 탈출' }),
            h('p', { textContent: '전용 대기실에서 장비·밝기·동료 준비를 마친 뒤 동시에 정전 작전에 투입됩니다.' }),
            h('small', { textContent: '🧭 상단 나침반 자동 안내 · ⚡ [X] 섬광 기절 · 🫁 [Z] 숨참기' }),
          ),
          hasLobby ? h('div', { className: 'hrCard coop' },
            h('span', { className: 'hrBadge coop', textContent: `🔴 공포 대기실 열림 · ${coopLive.n}명 대기 중 (${coopLive.hard ? '하드코어' : '표준'})` }),
            h('div', { className: 'plBtns' },
              h('button', { type: 'button', className: 'main', onclick: joinCoop }, '🚪 협동 대기실 입장하기'),
            ),
          ) : '',
          hasLive ? h('div', { className: 'hrCard coop' },
            h('span', { className: 'hrBadge coop', textContent: `🟢 협동 진행 중 · ${coopLive.n}명 · ACT ${coopLive.act}/4` }),
            h('div', { className: 'plBtns' },
              h('button', { type: 'button', className: 'main', onclick: joinCoop }, '중도 합류하기'),
            ),
          ) : '',
          h('div', { className: 'plBtns' },
            !net.solo && !hasLobby && !hasLive ? h('button', { type: 'button', className: 'main', onclick: openCoopLobby }, '🚪 협동 대기실 열기') : '',
            h('button', { type: 'button', className: (net.solo || hasLobby || hasLive) ? '' : '', onclick: enterSoloLobby }, '🔦 혼자 대기실 들어가기'),
          ),
          h('div', { className: 'hrMiniBtns' },
            h('button', { type: 'button', onclick: () => { pane?.close(); c.G.enterHorrorMap?.(); } }, '🚪 B2 맵 구경'),
            h('button', {
              type: 'button',
              onclick: () => {
                c.G.setSetting('theme', themeOn ? 'auto' : 'horror');
                openDossier();
              },
            }, themeOn ? '공포 분위기 끄기' : '공포 분위기만 켜기'),
          ),
        ].filter(Boolean),
        onClose: () => { pane = null; },
      });
      return;
    }

    const a = world.acts[act];
    pane = c.pane({
      key: 'escape',
      title: `상황판 · ${a.tag}`,
      cls: 'plHorror',
      body: [
        coop ? h('div', { className: 'hrParty' }, ...members.map((m) => h('span', { textContent: m.name }))) : '',
        h('div', { className: 'hrCard goal' },
          h('b', { textContent: `${a.title} (${actProgressText()})` }),
          h('p', { textContent: a.goal }),
          h('small', { textContent: '⚡ [X] 섬광 기절 · 🫁 [Z] 숨참기 · 🔦 [F] 손전등' }),
        ),
        act >= 3 && me.f !== 'B2' ? h('div', { className: 'plBtns' },
          h('button', { type: 'button', className: 'hrMapBtn', onclick: () => { pane?.close(); c.G.enterHorrorMap?.(); } }, '🚪 B2 폐쇄 지하동 바로 진입'),
        ) : '',
        brightControl(),
        h('div', { className: 'hrMiniBtns' },
          h('button', { type: 'button', onclick: () => { H?.toggleTorch(); openDossier(); } }, H?.torch ? '손전등 끄기' : '손전등 켜기'),
          h('button', { type: 'button', className: 'stop', onclick: () => stopRun(false) }, '중단'),
        ),
      ].filter(Boolean),
      onClose: () => { pane = null; },
    });
  }

  function openEnding() {
    if (!cleared) return;
    pane?.close(true);
    pane = c.pane({
      key: 'escape',
      title: cleared.win ? '탈출 성공!' : '탈출 실패',
      cls: 'plHorror',
      body: [
        h('div', { className: `hrRank ${cleared.win ? 'true' : 'bad'}` },
          h('em', { textContent: cleared.rank }),
          h('b', { textContent: cleared.win ? '04:04 심야 대탈출 성공!' : '비상 철문이 닫혀 버렸다…' }),
          h('p', { textContent: cleared.win ? `살아서 B2 비상 탈출구를 통과했습니다! (+${cleared.pts}P 지급)` : '제한 시간 안에 탈출구에 닿지 못했습니다. 다시 도전해 보세요!' }),
        ),
        cleared.members?.length > 1 ? h('div', { className: 'hrParty' }, ...cleared.members.map((m) => h('span', { textContent: m.name }))) : '',
        h('div', { className: 'hrStats' },
          h('div', {}, h('span', { textContent: '소요 시간' }), h('b', { textContent: fmtTime(cleared.elapsed) })),
          h('div', {}, h('span', { textContent: '섬광 반격' }), h('b', { textContent: `${cleared.stuns}회` })),
          h('div', {}, h('span', { textContent: '귀신 조우' }), h('b', { textContent: `${cleared.encounters}회` })),
        ),
        h('div', { className: 'plBtns' },
          h('button', { type: 'button', className: 'main', onclick: startSolo }, '바로 다시 도전'),
          h('button', { type: 'button', onclick: () => { pane?.close(); if (c.G.settings?.theme === 'horror' || horror()?.active) c.G.setSetting('theme', 'auto'); } }, '일상으로 돌아가기'),
        ),
      ].filter(Boolean),
      onClose: () => { pane = null; },
    });
  }

  function checkMirror() {
    const curFl = c.fl();
    if (!active || !curFl || mirrorsDone.has(curFl.f)) return;
    const mp = MIRRORS[curFl.f];
    if (!mp) return;
    const mx = curFl.X(mp[0]), mz = curFl.Z(mp[1]);
    if (Math.hypot(mx - me.pos.x, mz - me.pos.z) < 2.4) {
      mirrorsDone.add(curFl.f);
      // 냅다 갑툭튀 대신 서늘한 유리 균열음 + 조명 깜빡임 + 귓가 속삭임의 심리적 이상 현상
      c.audio.play('horror_glass', { x: mx, z: mz, gain: 0.42 });
      c.audio.play('horror_whisper', { x: mx, z: mz, gain: 0.62 });
      horror()?.flicker(0.95);
      horror()?.subtitle('', '…거울 속 그림자가 반 박자 늦게 고개를 돌렸다…', 3400);
    }
  }

  net.on('esc', handleServer);

  let lastStunSec = -1, lastBreathPct = -1, lastBreathTired = false, lastBreathOn = false;
  return {
    items: [{
      id: 'escape',
      icon: 'horror',
      n: '04:04 심야 탈출',
      d: () => {
        if (active) return `진행 중 · ACT ${act}/4 (${actProgressText()})${coop ? ` · ${members.length}인` : ''}`;
        if (lobbyMode) return `🔴 공포 대기실 참여 중 (${members.length}명)`;
        if (!net.solo && coopLive?.live && coopLive.ph === 'lobby') return `🔴 공포 대기실 모집 중 (${coopLive.n}명)`;
        if (!net.solo && coopLive?.live) return `🟢 협동 진행 중 (${coopLive.n}명 · ACT ${coopLive.act}/4)`;
        return '전용 대기실 · 4막 액션 공포 탈출';
      },
      solo: true,
      alone: true,
      run: openDossier,
    }],
    state(s) {
      if (s?.esc || s?.escape) handleServer(s.esc || s.escape);
    },
    on: {
      esc(m) { handleServer(m); },
    },
    find(put) {
      if (!active) return;
      if (coop && trappedMap.size) {
        for (const [vid, info] of trappedMap) {
          if (vid === me.id || info.floor !== me.f) continue;
          const ally = c.people.get(vid);
          if (!ally || ally.f !== me.f) continue;
          put(ally.pos.x, ally.pos.z, 4.5, {
            id: `esc_rescue_${vid}`,
            y: ally.pos.y + 1.15,
            label: `🔦 ${info.name} 사원 구출하기`,
            run: () => {
              if (!horror()?.torch) horror()?.toggleTorch?.();
              net.send({ t: 'esc', k: 'rescue', to: vid });
            },
            w: -1.2,
          });
        }
      }
      for (const e of props.values()) {
        if (Math.abs(e.y - me.pos.y) < 2.2) {
          put(e.x, e.z, e.node.type === 'exit' ? 2.6 : 2.1, {
            id: `esc_${e.node.id}`,
            y: e.y + (e.mesh.userData.height || 0.35),
            label: e.node.label,
            run: () => inspectNode(e.node),
            w: -0.7,
          });
        }
      }
    },
    update(dt) {
      if (!active || !me.prof || !c.fl()) return;
      if (floor !== me.f) { stand(); updateStatus(); }

      // 섬광 쿨타임 & 숨참기 게이지 갱신 (변경 시에만 DOM 갱신)
      if (stunCd > 0) stunCd = Math.max(0, stunCd - dt);
      const stunSec = stunCd > 0 ? Math.ceil(stunCd) : 0;
      if (stunSec !== lastStunSec) {
        lastStunSec = stunSec;
        stunBtn.classList.toggle('cd', stunSec > 0);
        stunLbl.textContent = stunSec > 0 ? `⚡ ${stunSec}s` : '⚡ 섬광';
      }

      if (holdingBreath && !breathExhausted) {
        breath = Math.max(0, breath - dt * 15); // ~6.6초 유지
        if (breath <= 0.1) {
          breathExhausted = true;
          setBreathHold(false);
          c.audio.play('horror_breath', { gain: 0.85 });
          c.toast('숨이 차올라 더는 참을 수 없어요!', 1600);
        }
      } else {
        breath = Math.min(100, breath + dt * 20);
        if (breathExhausted && breath >= 35) breathExhausted = false;
      }
      const bPct = Math.round(breath);
      if (bPct !== lastBreathPct) { lastBreathPct = bPct; breathFill.style.width = `${bPct}%`; }
      if (breathExhausted !== lastBreathTired) { lastBreathTired = breathExhausted; breathBtn.classList.toggle('tired', breathExhausted); }
      if (holdingBreath !== lastBreathOn) { lastBreathOn = holdingBreath; document.documentElement.classList.toggle('hrBreath', holdingBreath); }

      // ACT 4 사이렌 카운트다운 & 주기 알람
      if (act === 4 && escapeEndsAt > 0) {
        if ((sirenTick -= dt) <= 0) {
          sirenTick = 3.2;
          c.audio.play('horror_alarm', { gain: 0.52 });
        }
        if (Date.now() >= escapeEndsAt) {
          if (coop && !net.solo) net.send({ t: 'esc', k: 'finish', win: false });
          else finishRun(false);
          return;
        }
      }

      // 3D 소품 LED & 비콘 불빛 + 공간 음향 유도
      const t = performance.now() / 1000;
      let targetNear = 99;
      for (const e of props.values()) {
        const leds = e.mesh.userData.leds;
        if (leds?.length) {
          const w = 0.5 + 0.5 * Math.sin(t * 3.4 + e.x * 1.7);
          for (const ld of leds) if ('emissiveIntensity' in ld.m) ld.m.emissiveIntensity = ld.base + ld.pulse * w;
        }
        if (e.node.type !== 'battery') {
          const d = Math.hypot(e.x - me.pos.x, e.z - me.pos.z);
          if (d < targetNear) targetNear = d;
        }
      }

      if (beaconLed && beaconNodeId) {
        const tgt = props.get(beaconNodeId);
        const flicker = Math.sin(t * 7.3) * Math.sin(t * 19.1) > 0.68 ? 0.28 : 0.8 + 0.25 * Math.sin(t * 3.4);
        const isExit = tgt?.node.type === 'exit';
        beaconLed.material.opacity = (isExit ? 0.65 : 0.5) * flicker;
        if (beaconPool) {
          beaconPool.material.opacity = (isExit ? 0.34 : 0.22) * flicker;
        }
        if (tgt && (cueT -= dt) <= 0) {
          const d = Math.hypot(tgt.x - me.pos.x, tgt.z - me.pos.z);
          cueT = 4.2 + Math.random() * 2.0;
          if (d > 3 && d < 26) {
            c.audio.play(tgt.node.type === 'exit' ? 'horror_bell' : 'horror_static', {
              x: tgt.x, z: tgt.z, gain: Math.min(0.55, 0.18 + (1 - d / 26) * 0.38),
            });
          }
        }
      }

      horror()?.setEmf(targetNear < 3.6 ? 4 : targetNear < 8.5 ? 3 : targetNear < 15 ? 2 : 1);

      if (trappedUntil > 0 && Date.now() >= trappedUntil) {
        trappedUntil = 0;
        encounters++;
        if (coop && !net.solo) net.send({ t: 'esc', k: 'untrap' });
        horror()?.charge(-20);
        horror()?.scare('어둠이 발목을 할퀴고 지나갔다…', { speaker: '', blackout: 1.8, red: true, ms: 3000, jump: false });
      }

      updateCompass();
      updateGaze(dt);
      checkMirror();
      updateStalker(dt);
    },
    key(e) {
      if (e.key === 'Escape' && pane) { c.click(); pane.close(); return true; }
      return false;
    },
    stopEscape() {
      if (active) stopRun(false);
      else horror()?.setStory(false);
    },
    reset() {
      clearCountdown();
      timingCleanup?.();
      introEl?.remove();
      introEl = null;
      active = false;
      coop = false;
      lobbyMode = null;
      lobbyChat = [];
      lobbyDraft = '';
      world = null;
      gaze = null;
      escapeEndsAt = 0;
      setBreathHold(false);
      clearProps();
      clearStalker();
      showHud(false);
      c.status('escape', null);
      horror()?.setStory(false);
      pane?.close(true);
      pane = null;
    },
  };
}
