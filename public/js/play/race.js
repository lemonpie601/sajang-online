// 사옥 미니 카트 / 오피스 의자 레이싱 (1F 그랑프리 & 타임어택)
// - 3D 회전 오피스 의자 카트 + 드리프트 슬라이드 & 미니 터보 + 바닥 부스터 패드 + 체크포인트 아치 게이트
// - 혼자 3바퀴 타임어택 & 2~12명 멀티플레이 실시간 그랑프리 + 서버 Top 10 랭킹 보드
import * as THREE from 'three';
import { store } from '../net.js';

const TOTAL_LAPS = 3;
const CHAIR_COLORS = [
  ['사이버 블루', '#38bdf8'],
  ['레이싱 레드', '#ef4444'],
  ['네온 라임', '#22c55e'],
  ['선셋 골드', '#f59e0b'],
  ['로얄 퍼플', '#a855f7'],
  ['핫 핑크', '#ec4899'],
];

// 1F 로비·정문 아트리움 100% 장애물 프리 그랑프리 서킷 (도면 좌표, 8개 체크포인트)
const CIRCUIT = [
  [862, 668, '출발 · 피니시'],
  [520, 668, '서쪽 로비 코너'],
  [494, 868, '서쪽 비상계단 직선'],
  [775, 886, '중앙 게이트 진입'],
  [708, 1085, '아트리움 서쪽 직선'],
  [862, 1188, '정문 아트리움 헤어핀'],
  [1012, 1055, '아트리움 동쪽 복귀'],
  [945, 795, '중앙 로비 라스트 스퍼트'],
];

// 바닥 니트로 부스터 패드 3곳 [x, y, headingDeg]
const BOOST_PADS = [
  [685, 668, -90],  // 서쪽 로비 직선
  [855, 1188, 90],  // 정문 아트리움 남쪽 직선
  [952, 855, 180],  // 중앙 로비 북상 직선
];

const TAU = Math.PI * 2;
const wrap = (a) => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
const fmtMs = (ms) => {
  const m = Math.max(0, Math.round(ms));
  const min = Math.floor(m / 60_000);
  const sec = Math.floor((m % 60_000) / 1000);
  const cs = Math.floor((m % 1000) / 10);
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
};
const CAM_DIR = new THREE.Vector3();

/* ── 3D 회전 오피스 의자 카트 메쉬 생성기 (공유 지오메트리) ── */
let chairGeo = null;
function getChairGeo() {
  if (chairGeo) return chairGeo;
  chairGeo = {
    hub: new THREE.CylinderGeometry(0.05, 0.05, 0.32, 10),
    leg: new THREE.BoxGeometry(0.045, 0.035, 0.36),
    wheel: new THREE.CylinderGeometry(0.045, 0.045, 0.035, 10),
    seat: new THREE.BoxGeometry(0.54, 0.09, 0.52),
    back: new THREE.BoxGeometry(0.5, 0.66, 0.09),
    stripe: new THREE.BoxGeometry(0.14, 0.64, 0.1),
    arm: new THREE.BoxGeometry(0.06, 0.22, 0.38),
    flame: new THREE.ConeGeometry(0.09, 0.44, 8),
    glow: new THREE.RingGeometry(0.28, 0.44, 24),
  };
  chairGeo.wheel.rotateZ(Math.PI / 2);
  chairGeo.flame.rotateX(-Math.PI / 2);
  chairGeo.glow.rotateX(-Math.PI / 2);
  return chairGeo;
}

function buildChairKart(colorHex = '#38bdf8') {
  const g = getChairGeo();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const darkMat = new THREE.MeshLambertMaterial({ color: '#1b1d23' });
  const chromeMat = new THREE.MeshLambertMaterial({ color: '#c4cad6' });
  const accentMat = new THREE.MeshLambertMaterial({ color: colorHex });
  const glowMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
  const flameMat = new THREE.MeshBasicMaterial({ color: '#ffae38', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });

  // 5발 바퀴 베이스
  const base = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    const leg = new THREE.Mesh(g.leg, darkMat);
    leg.position.set(Math.sin(a) * 0.16, 0.07, Math.cos(a) * 0.16);
    leg.rotation.y = a;
    base.add(leg);
    const wh = new THREE.Mesh(g.wheel, chromeMat);
    wh.position.set(Math.sin(a) * 0.32, 0.045, Math.cos(a) * 0.32);
    wh.rotation.y = a;
    base.add(wh);
  }
  const hub = new THREE.Mesh(g.hub, chromeMat);
  hub.position.y = 0.22;
  base.add(hub);
  root.add(base);

  // 시트 & 등받이 (레이싱 버킷 스타일)
  const seat = new THREE.Mesh(g.seat, darkMat);
  seat.position.set(0, 0.41, 0);
  body.add(seat);

  const back = new THREE.Mesh(g.back, darkMat);
  back.position.set(0, 0.76, -0.22);
  back.rotation.x = -0.14;
  body.add(back);

  const stripe = new THREE.Mesh(g.stripe, accentMat);
  stripe.position.set(0, 0.76, -0.225);
  stripe.rotation.x = -0.14;
  body.add(stripe);

  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(g.arm, accentMat);
    arm.position.set(s * 0.28, 0.56, -0.02);
    body.add(arm);
  }

  // 네온 언더글로우 + 듀얼 터보 배기 불꽃
  const glow = new THREE.Mesh(g.glow, glowMat);
  glow.position.y = 0.025;
  root.add(glow);

  const flameL = new THREE.Mesh(g.flame, flameMat);
  flameL.position.set(-0.14, 0.36, -0.44);
  const flameR = new THREE.Mesh(g.flame, flameMat);
  flameR.position.set(0.14, 0.36, -0.44);
  body.add(flameL, flameR);

  return { root, body, base, accentMat, glowMat, flameMat, flameL, flameR, mats: [darkMat, chromeMat, accentMat, glowMat, flameMat] };
}

function disposeChairKart(rig) {
  if (!rig) return;
  rig.root.parent?.remove(rig.root);
  for (const m of rig.mats) m.dispose();
}

/* ── 부스터 패드 텍스처 ── */
let padTex = null;
function getPadTex() {
  if (padTex) return padTex;
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 192;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(12,24,42,0.72)';
  g.fillRect(0, 0, 128, 192);
  g.strokeStyle = '#38e8ff';
  g.lineWidth = 4;
  g.strokeRect(4, 4, 120, 184);
  for (let i = 0; i < 3; i++) {
    const y = 38 + i * 54;
    g.strokeStyle = i === 0 ? '#ffe052' : '#38f2ff';
    g.lineWidth = 11;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(24, y + 26);
    g.lineTo(64, y);
    g.lineTo(104, y + 26);
    g.stroke();
  }
  padTex = new THREE.CanvasTexture(cv);
  padTex.colorSpace = THREE.SRGBColorSpace;
  return padTex;
}

export function createRace(c) {
  const { h, icon, toast, snd, click, send, net, me, people, G } = c;

  let st = { ph: 'idle', top: [] }; // 서버 멀티 그랑프리 상태
  let mode = 'off'; // 'off' | 'solo' | 'mp'
  let phase = 'off'; // 'off' | 'count' | 'go' | 'done'
  let myColor = store.get().raceColor || CHAIR_COLORS[0][1];
  let bestLocalMs = Number(store.get().raceBest) || 0;
  let pane = null;

  // 레이스 물리 상태
  let lap = 1;
  let cpIdx = 1; // 다음 통과해야 할 체크포인트 (0은 출발선, 1부터 시작 → 0 통과 시 랩업!)
  let raceStartAt = 0;
  let countEndsAt = 0;
  let lastCountNum = 4;
  let speed = 0;
  let heading = -Math.PI / 2; // 출발 방향(서쪽)
  let driftDir = 0; // -1 | 0 | 1
  let driftCharge = 0; // 0..1
  let driftHeld = false;
  let gasHeld = false;
  let brakeHeld = false;
  let wheelSteer = 0; // 터치/마우스 핸들 조작값 (-1..+1)
  let wheelVisAngle = 0; // 화면에 보이는 핸들 회전 각도 (deg)
  let wheelPtr = null; // { id, sx, cx, cy }
  let boostT = 0;
  let padCd = 0;
  let sparkT = 0;
  let viewPrev = 0;
  let lastSec = -1;
  let lastFinish = null;

  // 3D 오브젝트 (내 의자, 상대 의자, 체크포인트 게이트, 부스터 패드)
  let myRig = null;
  const peerRigs = new Map(); // id -> { rig, color }
  let gateGroup = null;
  let gateMat = null;
  const padMeshes = [];
  let worldPts = []; // [{ x, z, name }]
  let worldPads = []; // [{ x, z, rot }]

  /* ── 레이싱 전용 HUD ── */
  const hudLap = h('b', { className: 'rcLap', textContent: 'LAP 1/3' });
  const hudRank = h('span', { className: 'rcRank', textContent: 'TIME ATTACK' });
  const hudTime = h('span', { className: 'rcTime', textContent: '00:00.00' });
  const hudArr = h('i', { className: 'rcArr', textContent: '▲' });
  const hudCpName = h('small', { className: 'rcCp', textContent: '서쪽 로비 코너' });
  const hudTop = h('div', { id: 'rcTop', hidden: true },
    hudLap,
    hudRank,
    hudTime,
    h('span', { className: 'rcNav' }, hudArr, hudCpName),
  );

  const hudCount = h('div', { id: 'rcCount', hidden: true });

  const hudSpd = h('b', { className: 'rcSpd', textContent: '0 km/h' });
  const hudGaugeFill = h('i');
  const hudGauge = h('div', { className: 'rcGauge' }, hudGaugeFill);

  // 인터랙티브 레이싱 핸들 SVG (모바일 직접 터치 조향 + PC 키 입력 연동 실시간 회전)
  const wheelSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  wheelSvg.setAttribute('viewBox', '0 0 120 120');
  wheelSvg.setAttribute('class', 'rcWheelSvg');
  wheelSvg.innerHTML = [
    '<circle cx="60" cy="60" r="49" fill="none" stroke="#181b22" stroke-width="15"/>',
    '<circle cx="60" cy="60" r="49" fill="none" stroke="#303644" stroke-width="11"/>',
    '<path class="rcWheelGrip" d="M46 12.8 A49 49 0 0 1 74 12.8" fill="none" stroke="#38bdf8" stroke-width="11.5" stroke-linecap="round"/>',
    '<path d="M18 58 L44 58 M76 58 L102 58 M60 76 L60 104" stroke="#64748b" stroke-width="9" stroke-linecap="round"/>',
    '<path d="M18 58 L44 58 M76 58 L102 58 M60 76 L60 104" stroke="#cbd5e1" stroke-width="3.5" stroke-linecap="round"/>',
    '<circle cx="60" cy="60" r="18" fill="#14171f" stroke="#475569" stroke-width="3"/>',
    '<text x="60" y="64" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="900" font-family="ui-monospace,monospace">SC</text>',
  ].join('');
  const wheelGripEl = wheelSvg.querySelector('.rcWheelGrip');
  const wheelBox = h('div', { className: 'rcWheel', role: 'slider', 'aria-label': '레이싱 핸들', 'aria-valuemin': '-100', 'aria-valuemax': '100', 'aria-valuenow': '0' }, wheelSvg);

  const gasBtn = h('button', { type: 'button', className: 'rcBtn pedal gas' }, '▲ 가속');
  const brakeBtn = h('button', { type: 'button', className: 'rcBtn pedal brake' }, '▼ 후진');
  const driftBtn = h('button', { type: 'button', className: 'rcBtn drift' }, '🔥 드리프트', h('kbd', { textContent: 'Shift' }));
  const quitBtn = h('button', { type: 'button', className: 'rcBtn quit', onclick: () => { click(); quitRace(); } }, '종료');
  const hudBot = h('div', { id: 'rcBot', hidden: true },
    wheelBox,
    h('div', { className: 'rcMeter' }, hudSpd, hudGauge),
    h('div', { className: 'rcPedals' },
      driftBtn,
      brakeBtn,
      gasBtn,
      quitBtn,
    ),
  );

  // 핸들 터치/드래그 조향 (좌우 드래그 + 원형 회전 모두 자연스럽게 반응)
  wheelBox.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const r = wheelBox.getBoundingClientRect();
    wheelPtr = { id: e.pointerId, sx: e.clientX, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    wheelBox.classList.add('grab');
    try { wheelBox.setPointerCapture(e.pointerId); } catch {}
    const dx = e.clientX - wheelPtr.cx;
    if (Math.abs(dx) > 10) wheelSteer = Math.max(-1, Math.min(1, dx / (r.width * 0.45)));
  });
  wheelBox.addEventListener('pointermove', (e) => {
    if (!wheelPtr || e.pointerId !== wheelPtr.id) return;
    e.preventDefault();
    const r = wheelBox.getBoundingClientRect();
    const dxCenter = e.clientX - wheelPtr.cx;
    const dxDrag = e.clientX - wheelPtr.sx;
    // 중심 기준 위치와 드래그 이동량을 자연스럽게 혼합해 한 손가락으로도 정밀 조향
    const raw = (dxDrag * 0.65 + dxCenter * 0.35) / Math.max(36, r.width * 0.42);
    wheelSteer = Math.max(-1, Math.min(1, raw));
  });
  const endWheel = (e) => {
    if (!wheelPtr || (e && e.pointerId !== wheelPtr.id)) return;
    wheelPtr = null;
    wheelSteer = 0;
    wheelBox.classList.remove('grab');
  };
  wheelBox.addEventListener('pointerup', endWheel);
  wheelBox.addEventListener('pointercancel', endWheel);

  const bindHold = (el, set) => {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); set(true); el.classList.add('on'); });
    const off = () => { set(false); el.classList.remove('on'); };
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
  };
  bindHold(driftBtn, (v) => { driftHeld = v; });
  bindHold(gasBtn, (v) => { gasHeld = v; });
  bindHold(brakeBtn, (v) => { brakeHeld = v; });

  function mountHud() {
    const root = document.getElementById('hud') || document.body;
    if (!hudTop.parentElement) root.append(hudTop, hudCount, hudBot);
  }

  function showHud(on) {
    mountHud();
    hudTop.hidden = !on;
    hudBot.hidden = !on;
    document.body.classList.toggle('racing', !!on);
    if (on && wheelGripEl) wheelGripEl.setAttribute('stroke', myColor);
    if (!on) {
      hudCount.hidden = true;
      wheelPtr = null;
      wheelSteer = 0;
      wheelVisAngle = 0;
      driftHeld = gasHeld = brakeHeld = false;
      wheelBox.classList.remove('grab');
      driftBtn.classList.remove('on');
      gasBtn.classList.remove('on');
      brakeBtn.classList.remove('on');
    }
  }

  /* ── 1F 서킷 3D 게이트 & 부스터 패드 배치 ── */
  function clearTrack3D() {
    if (gateGroup) {
      gateGroup.parent?.remove(gateGroup);
      gateGroup.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      gateGroup = null; gateMat = null;
    }
    while (padMeshes.length) {
      const m = padMeshes.pop();
      m.parent?.remove(m);
      m.geometry?.dispose?.();
      m.material?.dispose?.();
    }
  }

  function clearAllRigs() {
    if (myRig) { disposeChairKart(myRig); myRig = null; }
    for (const e of peerRigs.values()) disposeChairKart(e.rig);
    peerRigs.clear();
  }

  function buildTrack3D() {
    clearTrack3D();
    const fl = c.fl();
    if (!fl || fl.f !== '1F') return;

    worldPts = CIRCUIT.map(([px, py, name]) => ({ x: fl.X(px), z: fl.Z(py), name }));
    worldPads = BOOST_PADS.map(([px, py, deg]) => ({ x: fl.X(px), z: fl.Z(py), rot: (deg * Math.PI) / 180 }));

    // 체크포인트 아치 게이트 (동적 이동 재사용)
    gateGroup = new THREE.Group();
    gateMat = new THREE.MeshBasicMaterial({ color: '#38e8ff', transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
    const pilGeo = new THREE.CylinderGeometry(0.08, 0.1, 2.7, 10);
    const barGeo = new THREE.BoxGeometry(3.4, 0.18, 0.14);
    const ringGeo = new THREE.RingGeometry(1.3, 1.65, 28);
    ringGeo.rotateX(-Math.PI / 2);

    const pL = new THREE.Mesh(pilGeo, gateMat); pL.position.set(-1.65, 1.35, 0);
    const pR = new THREE.Mesh(pilGeo, gateMat); pR.position.set(1.65, 1.35, 0);
    const bar = new THREE.Mesh(barGeo, gateMat); bar.position.set(0, 2.65, 0);
    const ring = new THREE.Mesh(ringGeo, gateMat); ring.position.set(0, 0.03, 0);
    gateGroup.add(pL, pR, bar, ring);
    c.scene.add(gateGroup);

    // 바닥 부스터 패드 3개
    const pGeo = new THREE.PlaneGeometry(1.55, 2.25);
    pGeo.rotateX(-Math.PI / 2);
    const pMat = new THREE.MeshBasicMaterial({ map: getPadTex(), transparent: true, opacity: 0.92, depthWrite: false });
    for (const pad of worldPads) {
      const m = new THREE.Mesh(pGeo, pMat);
      m.position.set(pad.x, 0.025, pad.z);
      m.rotation.y = pad.rot;
      c.scene.add(m);
      padMeshes.push(m);
    }

    placeGate();
  }

  function placeGate() {
    if (!gateGroup || !worldPts.length) return;
    const cur = worldPts[cpIdx];
    const prev = worldPts[(cpIdx - 1 + worldPts.length) % worldPts.length];
    gateGroup.position.set(cur.x, 0, cur.z);
    gateGroup.rotation.y = Math.atan2(cur.x - prev.x, cur.z - prev.z);
    const isFinish = cpIdx === 0 && lap === TOTAL_LAPS;
    if (gateMat) gateMat.color.set(isFinish ? '#facc15' : '#38e8ff');
    hudCpName.textContent = isFinish ? '🏁 결승선!' : cur.name;
  }

  /* ── 1F 출발선 배치 및 레이스 시작 ── */
  function placeOnGrid(gridIdx = 0) {
    if (me.f !== '1F') G.go('1F');
    const fl = c.fl();
    if (!fl) return;
    if (me.seat) G.stand?.(true);
    G.boards?.stop?.();
    G.release?.();

    const row = Math.floor(gridIdx / 2);
    const col = gridIdx % 2 === 0 ? -1 : 1;
    const startX = fl.X(CIRCUIT[0][0]) + row * 1.15;
    const startZ = fl.Z(CIRCUIT[0][1]) + col * 0.72;
    const [sx, sz] = c.space().snap(startX, startZ);

    me.pos.set(sx, 0, sz);
    me.vel.set(0, 0, 0);
    me.air = false;
    heading = -Math.PI / 2; // 서쪽(CP 1 방향)
    me.heading = heading;
    G.turn(wrap(heading + Math.PI), -0.18);
    if (!viewPrev) viewPrev = G.state.view;
    G.setView(3);
    G.setPose?.('sit');
    c.sendNow();
  }

  function startSession(isMp, startAtMs = Date.now() + 3400, gridIdx = 0) {
    pane?.close(true);
    pane = null;
    mode = isMp ? 'mp' : 'solo';
    phase = 'count';
    lap = 1;
    cpIdx = 1;
    speed = 0;
    driftDir = 0;
    driftCharge = 0;
    boostT = 0;
    padCd = 0;
    lastFinish = null;
    countEndsAt = startAtMs;
    raceStartAt = startAtMs;
    lastCountNum = 4;

    placeOnGrid(gridIdx);
    buildTrack3D();
    if (myRig) disposeChairKart(myRig);
    myRig = buildChairKart(myColor);
    c.scene.add(myRig.root);

    showHud(true);
    hudLap.textContent = `LAP 1/${TOTAL_LAPS}`;
    hudRank.textContent = isMp ? `1위 / ${st.racers?.length || 2}명` : 'TIME ATTACK';
    hudTime.textContent = '00:00.00';
    updateStatusBar();
  }

  function quitRace(keepPane = false) {
    const wasMp = mode === 'mp';
    mode = 'off';
    phase = 'off';
    speed = 0;
    driftDir = 0;
    driftCharge = 0;
    driftHeld = false;
    boostT = 0;
    clearTrack3D();
    if (myRig) { disposeChairKart(myRig); myRig = null; }
    showHud(false);
    G.setPose?.(null);
    if (viewPrev) { G.setView(viewPrev); viewPrev = 0; }
    if (wasMp && !net.solo) send({ t: 'rc', k: 'leave' });
    if (!keepPane) { pane?.close(true); pane = null; }
    updateStatusBar();
  }

  function onFinishRace() {
    const elapsed = Math.max(1000, Date.now() - raceStartAt);
    phase = 'done';
    boostT = 0;
    speed *= 0.4;
    snd('success', { gain: 0.95 });
    c.marks.burst(me.pos.x, me.pos.y + 1.4, me.pos.z, '★', 18);

    const isPersonalBest = !bestLocalMs || elapsed < bestLocalMs;
    if (isPersonalBest) {
      bestLocalMs = elapsed;
      store.set({ raceBest: elapsed });
    }

    G.fired?.('play:race');
    if (mode === 'solo') {
      const pts = isPersonalBest ? 90 : 50;
      G.quests?.grantPoints?.(pts);
      if (!net.solo) send({ t: 'rc', k: 'solo_fin', ms: elapsed });
      lastFinish = { mode: 'solo', ms: elapsed, isPersonalBest, pts };
      quitRace(true);
      openPane();
    } else {
      send({ t: 'rc', k: 'fin' });
      const rank = Math.max(1, (st.racers || []).filter((r) => r.finAt > 0).length + 1);
      const pts = rank === 1 ? 130 : rank === 2 ? 95 : 65;
      G.quests?.grantPoints?.(pts);
      lastFinish = { mode: 'mp', ms: elapsed, rank, isPersonalBest, pts };
      toast(`🏁 완주! 기록 ${fmtMs(elapsed)} (+${pts}P)`, 4200);
      quitRace(true);
      openPane();
    }
  }

  /* ── 핵심 의자 카트 아케이드 물리 (game.js updateMe 훅) ── */
  function drive(dt, ix, iy, keys, stick, space) {
    const pedalThrottle = (gasHeld ? 1 : 0) - (brakeHeld ? 1 : 0);
    const rawThrottle = pedalThrottle !== 0 ? pedalThrottle : iy;
    const rawSteer = wheelPtr ? wheelSteer : ix;

    // 핸들 시각 회전 (PC 키 입력·모바일 터치 핸들 모두 실시간 연동 + 부스터 미세 진동)
    const targetDeg = Math.max(-1, Math.min(1, rawSteer)) * 96 + (driftDir ? driftDir * 14 : 0);
    wheelVisAngle += (targetDeg - wheelVisAngle) * (1 - Math.exp(-16 * dt));
    const vib = boostT > 0 ? Math.sin(performance.now() * 0.065) * 3.2 : 0;
    wheelSvg.style.transform = `rotate(${(wheelVisAngle + vib).toFixed(1)}deg)`;
    if (wheelGripEl) {
      const col = boostT > 0 ? '#ff5722' : driftCharge >= 0.88 ? '#facc15' : driftDir ? '#38e8ff' : myColor;
      if (wheelGripEl.dataset.c !== col) { wheelGripEl.dataset.c = col; wheelGripEl.setAttribute('stroke', col); }
    }

    if (phase === 'count') {
      me.vel.set(0, 0, 0);
      me.move = 0;
      me.actor?.setPose('sit');
      // 카운트다운 중 가속 누르면 의자 떨림 연출!
      if (myRig) {
        const rev = rawThrottle > 0.2 ? Math.sin(performance.now() * 0.05) * 0.03 : 0;
        myRig.root.position.set(me.pos.x, me.pos.y, me.pos.z);
        myRig.root.rotation.y = heading;
        myRig.body.rotation.z = rev;
      }
      return;
    }

    if (phase !== 'go') return;

    const wantDrift = driftHeld || keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Space') || stick.run;
    const throttle = Math.abs(rawThrottle) > 0.05 ? rawThrottle : 0;
    const steer = Math.abs(rawSteer) > 0.05 ? rawSteer : 0;

    if (boostT > 0) boostT = Math.max(0, boostT - dt);
    if (padCd > 0) padCd = Math.max(0, padCd - dt);

    // 최고 속도 & 가속도
    const maxSpd = boostT > 0 ? 12.6 : 8.6;
    const accel = boostT > 0 ? 22 : 12.5;

    if (throttle > 0) {
      speed = Math.min(maxSpd, speed + throttle * accel * dt);
    } else if (throttle < 0) {
      speed = Math.max(-3.8, speed + throttle * 16 * dt);
    } else {
      // 자연 감속
      const drag = Math.exp(-3.4 * dt);
      speed *= drag;
      if (Math.abs(speed) < 0.08) speed = 0;
    }
    if (boostT > 0 && speed < 10.5) speed = Math.min(maxSpd, speed + 24 * dt);

    // 드리프트 판정 & 미니 터보 충전
    const canDrift = wantDrift && speed > 4.2;
    if (canDrift && (driftDir !== 0 || Math.abs(steer) > 0.18)) {
      if (driftDir === 0) driftDir = Math.sign(steer);
      driftCharge = Math.min(1, driftCharge + dt * 0.72);
      // 드리프트 중에는 방향을 더 깊게 꺾음
      const turnRate = (driftDir * 1.45 + steer * 1.25) * 1.15;
      heading = wrap(heading - turnRate * dt);
      if ((sparkT -= dt) <= 0) {
        sparkT = 0.09;
        c.marks.float(me.pos.x, me.pos.y + 0.18, me.pos.z, driftCharge >= 0.88 ? '✦' : '★');
      }
    } else {
      // 드리프트 해제 → 미니 터보 발동!
      if (driftDir !== 0) {
        if (driftCharge >= 0.88) {
          boostT = Math.max(boostT, 1.55);
          snd('success', { gain: 0.6 });
          c.marks.burst(me.pos.x, me.pos.y + 0.35, me.pos.z, '✦', 8);
        } else if (driftCharge >= 0.42) {
          boostT = Math.max(boostT, 0.85);
          snd('card_swish', { gain: 0.7 });
          c.marks.burst(me.pos.x, me.pos.y + 0.35, me.pos.z, '★', 5);
        }
        driftDir = 0;
        driftCharge = 0;
      }
      // 일반 조향
      const steerFactor = Math.min(1, Math.abs(speed) / 2.2) * (speed < 0 ? -1 : 1);
      heading = wrap(heading - steer * 2.55 * steerFactor * dt);
    }

    // 실제 이동 벡터 (드리프트 시 살짝 옆으로 미끄러지는 느낌!)
    const slip = driftDir * 0.22;
    const moveAng = heading + slip;
    me.vel.x = Math.sin(moveAng) * speed;
    me.vel.z = Math.cos(moveAng) * speed;

    // 충돌 처리 (서브스텝으로 벽 뚫림 방지 + 벽 부딪힘 감속)
    const steps = Math.max(1, Math.ceil((Math.abs(speed) * dt) / 0.12));
    let hitWall = false;
    for (let i = 0; i < steps; i++) {
      const bx = me.pos.x + (me.vel.x * dt) / steps;
      const bz = me.pos.z + (me.vel.z * dt) / steps;
      me.pos.x = bx; me.pos.z = bz;
      if (space.push(me.pos, 0.36)) hitWall = true;
    }
    if (hitWall && Math.abs(speed) > 2.5) {
      speed *= 0.72;
      if (driftDir) { driftDir = 0; driftCharge = 0; }
    }

    me.pos.y = space.ground(me.pos.x, me.pos.z, me.pos.y);
    me.heading = heading - driftDir * 0.26;
    me.move = Math.abs(speed) > 0.4 ? 2 : 0;
    me.actor?.setPose('sit');

    // 부드러운 3인칭 체이스 카메라 자동 추적
    const wantYaw = wrap(heading + Math.PI);
    const curYaw = G.state.yaw;
    const nextYaw = wrap(curYaw + wrap(wantYaw - curYaw) * (1 - Math.exp(-7.5 * dt)));
    G.turn(nextYaw, -0.17);

    // 바닥 부스터 패드 체크
    if (padCd <= 0) {
      for (const pad of worldPads) {
        if (Math.hypot(pad.x - me.pos.x, pad.z - me.pos.z) < 1.35) {
          padCd = 1.0;
          boostT = Math.max(boostT, 1.45);
          snd('pa_chime', { gain: 0.7 });
          c.marks.burst(me.pos.x, me.pos.y + 0.4, me.pos.z, '✦', 9);
          break;
        }
      }
    }

    // 체크포인트 통과 판정
    const tgt = worldPts[cpIdx];
    if (tgt && Math.hypot(tgt.x - me.pos.x, tgt.z - me.pos.z) < 2.65) {
      if (cpIdx === 0) {
        if (lap >= TOTAL_LAPS) {
          onFinishRace();
          return;
        }
        lap += 1;
        cpIdx = 1;
        snd('stamp', { gain: 0.8 });
        toast(lap === TOTAL_LAPS ? '🔥 FINAL LAP!! 마지막 바퀴!' : `🏁 LAP ${lap}/${TOTAL_LAPS}`, 2200);
      } else {
        cpIdx = (cpIdx + 1) % worldPts.length;
        snd('ui_click', { gain: 0.55 });
      }
      hudLap.textContent = `LAP ${lap}/${TOTAL_LAPS}`;
      placeGate();
      if (mode === 'mp' && !net.solo) send({ t: 'rc', k: 'cp', lap, cp: cpIdx === 0 ? CIRCUIT.length : cpIdx });
    }
  }

  /* ── 상태바 & 메뉴 창 ── */
  function updateStatusBar() {
    if (mode !== 'off') {
      c.status('race', `🏎️ 의자 레이싱 · LAP ${lap}/${TOTAL_LAPS}`, {
        sub: mode === 'mp' ? '1F 그랑프리 진행 중' : '1F 타임어택 진행 중',
        hot: lap === TOTAL_LAPS,
        go: { text: '포기', run: () => quitRace() },
      });
      return;
    }
    if (st.ph === 'open') {
      const left = Math.max(0, Math.ceil(((st.endsAt || 0) - Date.now()) / 1000));
      c.status('race', `🏎️ 의자 그랑프리 모집 (${st.n || 1}명 · ${left}초)`, {
        sub: st.mine ? '1F 출발선 대기 중' : '1F 로비 3바퀴 의자 경주!',
        go: st.mine ? { text: '열기', run: openPane } : { text: '참가', run: () => { send({ t: 'rc', k: 'join', c: myColor }); openPane(); } },
      });
      return;
    }
    c.status('race', null);
  }

  function openPane() {
    if (!pane) {
      pane = c.pane({
        key: 'race',
        title: '사옥 의자 레이싱',
        cls: 'rcPane',
        onClose() { pane = null; },
      });
    }
    const topRows = (st.top || []).slice(0, 6);
    const isHost = st.host === me.id;

    const colorPick = h('div', { className: 'rcCols' }, ...CHAIR_COLORS.map(([name, hex]) =>
      h('button', {
        type: 'button',
        className: `rcCol${myColor === hex ? ' on' : ''}`,
        style: `background:${hex}`,
        title: name,
        'aria-label': name,
        onclick: () => {
          click();
          myColor = hex;
          store.set({ raceColor: hex });
          openPane();
        },
      }),
    ));

    const finishBox = lastFinish ? h('div', { className: 'rcResult' },
      h('em', { textContent: lastFinish.mode === 'mp' ? `🏆 ${lastFinish.rank}위 완주!` : (lastFinish.isPersonalBest ? '🔥 개인 신기록!' : '🏁 완주!') }),
      h('strong', { textContent: fmtMs(lastFinish.ms) }),
      h('small', { textContent: `+${lastFinish.pts}P SC 포인트 획득` }),
    ) : null;

    const mpBox = !net.solo && st.ph === 'open' ? h('div', { className: 'rcLobby' },
      h('b', { textContent: `🟢 1F 의자 그랑프리 모집 중 (${st.n || 1}명)` }),
      h('div', { className: 'rcMembers' }, ...(st.racers || []).map((r) => h('span', { textContent: r.name }))),
      h('div', { className: 'cmBtns' },
        st.mine && isHost && h('button', {
          type: 'button', className: 'main', disabled: (st.n || 0) < 2,
          textContent: `바로 출발 (${st.n || 1}명)`,
          onclick: () => { click(); send({ t: 'rc', k: 'start' }); },
        }),
        !st.mine && h('button', {
          type: 'button', className: 'main', textContent: '그랑프리 참가',
          onclick: () => { click(); send({ t: 'rc', k: 'join', c: myColor }); },
        }),
        st.mine && h('button', {
          type: 'button', textContent: '나가기',
          onclick: () => { click(); send({ t: 'rc', k: 'leave' }); },
        }),
      ),
    ) : null;

    const topBox = topRows.length ? h('div', { className: 'rcBoard' },
      h('h4', { textContent: '🏆 1F 사옥 의자 레이싱 TOP 6' }),
      h('ol', {}, ...topRows.map((r, i) => h('li', { className: r.id === me.id ? 'me' : '' },
        h('span', { textContent: `${i + 1}. ${r.name}` }),
        h('b', { textContent: fmtMs(r.ms) }),
      ))),
    ) : null;

    pane.set(
      finishBox,
      h('p', { className: 'rcLead', textContent: '회전 의자를 타고 1층 로비·아트리움 3바퀴를 드리프트로 질주하세요! (Shift 드리프트 → 떼면 미니 터보!)' }),
      h('div', { className: 'rcPickRow' }, h('small', { textContent: '내 의자 색상' }), colorPick),
      bestLocalMs ? h('p', { className: 'rcBest', textContent: `내 최고 기록: ${fmtMs(bestLocalMs)}` }) : null,
      mpBox,
      h('div', { className: 'cmBtns' },
        h('button', { type: 'button', className: 'main', textContent: '⏱️ 혼자 타임어택 (3바퀴)', onclick: () => { click(); startSession(false); } }),
        !net.solo && st.ph === 'idle' && h('button', { type: 'button', textContent: '🏁 멀티 그랑프리 열기', onclick: () => { click(); send({ t: 'rc', k: 'open', c: myColor }); } }),
      ),
      topBox,
    );
  }

  /* ── 서버 동기화 ── */
  function onRc(m) {
    if (!m) return;
    st = m;
    if (m.ev === 'open' && !m.mine) {
      toast(`🏎️ ${m.by} 사원이 1F 의자 그랑프리를 열었어요! (B → 놀거리)`, 4200);
    } else if (m.ev === 'count' && m.mine) {
      startSession(true, m.startAt || Date.now() + 3400, m.gridIdx || 0);
      return;
    } else if (m.ev === 'go' && m.mine && mode === 'mp') {
      phase = 'go';
      raceStartAt = Date.now();
      hudCount.textContent = 'GO!!';
      hudCount.className = 'go';
      hudCount.hidden = false;
      snd('pa_chime', { gain: 0.9 });
      setTimeout(() => { hudCount.hidden = true; }, 850);
    } else if (m.ev === 'end') {
      if (mode === 'mp') quitRace(true);
      if (m.note) toast(m.note, 4800);
    } else if (m.ev === 'solo_saved' && m.isNew) {
      toast(`🏆 사옥 의자 레이싱 서버 신기록 등록! (${fmtMs(m.ms)})`, 4000);
    } else if (m.note && m.mine) {
      toast(m.note, 3200);
    }
    if (pane) openPane();
    updateStatusBar();
  }

  net.on('rc', onRc);

  const bodyApi = {
    drive,
  };

  return {
    isRace: true,
    get body() { return mode !== 'off' ? bodyApi : null; },
    get acts() { return mode !== 'off' ? [] : null; },
    items: [{
      id: 'race',
      icon: 'race',
      n: '사옥 의자 레이싱',
      d: () => (st.ph === 'open' ? `🟢 그랑프리 모집 중 (${st.n || 1}명)` : mode !== 'off' ? `레이싱 중 · LAP ${lap}/${TOTAL_LAPS}` : '1F 로비 드리프트 의자 경주 · 타임어택 & 그랑프리'),
      solo: true,
      run() {
        if (!net.solo) send({ t: 'rc', k: 'top' });
        openPane();
      },
    }],
    state(s) {
      if (s?.rc) onRc(s.rc);
    },
    key(e) {
      if (mode !== 'off' && e.key === 'Escape') { click(); quitRace(); return true; }
      return false;
    },
    update(dt) {
      // 멀티플레이어 상대 레이서 의자 렌더링 (1F에 있는 모든 그랑프리 참가자)
      const activeIds = new Set();
      if ((st.ph === 'count' || st.ph === 'go') && me.f === '1F') {
        for (const r of st.racers || []) {
          if (r.id === me.id) continue;
          const p = people.get(r.id);
          if (!p || p.f !== '1F') continue;
          activeIds.add(r.id);
          let entry = peerRigs.get(r.id);
          if (!entry) {
            const rig = buildChairKart(r.color || '#ef4444');
            c.scene.add(rig.root);
            entry = { rig, color: r.color };
            peerRigs.set(r.id, entry);
          }
          entry.rig.root.position.set(p.pos.x, p.pos.y, p.pos.z);
          entry.rig.root.rotation.y = p.heading || 0;
          entry.rig.base.rotation.y += dt * 4;
        }
      }
      for (const [id, entry] of peerRigs) {
        if (!activeIds.has(id)) { disposeChairKart(entry.rig); peerRigs.delete(id); }
      }

      if (st.ph === 'open' && mode === 'off') {
        const left = Math.max(0, Math.ceil(((st.endsAt || 0) - Date.now()) / 1000));
        if (left !== lastSec) { lastSec = left; updateStatusBar(); }
      }

      if (mode === 'off') return;
      if (me.f !== '1F') { quitRace(); toast('1층을 벗어나 레이싱이 종료됐어요.'); return; }

      // 카운트다운 진행 (솔로 / 멀티)
      if (phase === 'count') {
        const rem = Math.ceil((countEndsAt - Date.now()) / 1000);
        if (rem > 0 && rem !== lastCountNum) {
          lastCountNum = rem;
          hudCount.textContent = String(rem);
          hudCount.className = '';
          hudCount.hidden = false;
          snd('ui_click', { gain: 0.85 });
        } else if (rem <= 0 && mode === 'solo') {
          phase = 'go';
          raceStartAt = Date.now();
          hudCount.textContent = 'GO!!';
          hudCount.className = 'go';
          hudCount.hidden = false;
          snd('pa_chime', { gain: 0.9 });
          setTimeout(() => { hudCount.hidden = true; }, 850);
        }
      }

      // 내 3D 의자 위치·기울기·바퀴 회전·터보 불꽃 애니메이션
      if (myRig) {
        myRig.root.position.set(me.pos.x, me.pos.y, me.pos.z);
        myRig.root.rotation.y = me.heading;
        myRig.body.rotation.z = THREE.MathUtils.lerp(myRig.body.rotation.z, -driftDir * 0.24, 1 - Math.exp(-10 * dt));
        myRig.base.rotation.y += speed * dt * 1.1;
        const fOn = boostT > 0;
        myRig.flameMat.opacity = fOn ? 0.72 + Math.sin(performance.now() * 0.04) * 0.22 : 0;
        const fSc = fOn ? 0.9 + Math.sin(performance.now() * 0.05) * 0.25 : 0.01;
        myRig.flameL.scale.set(1, 1, fSc);
        myRig.flameR.scale.set(1, 1, fSc);
      }

      // 체크포인트 게이트 펄스
      if (gateMat) {
        gateMat.opacity = 0.52 + 0.26 * Math.sin(performance.now() * 0.006);
      }

      // 실시간 HUD 갱신 (속도계, 랩타임, 방향 화살표, 순위, 드리프트 게이지)
      if (phase === 'go') {
        hudTime.textContent = fmtMs(Date.now() - raceStartAt);
      }
      const kmh = Math.round(Math.abs(speed) * 4.8);
      hudSpd.textContent = `${kmh} km/h`;
      const gPct = boostT > 0 ? 100 : Math.round(driftCharge * 100);
      hudGaugeFill.style.width = `${gPct}%`;
      hudGauge.classList.toggle('boost', boostT > 0);
      hudGauge.classList.toggle('super', driftCharge >= 0.88 && boostT <= 0);

      if (mode === 'mp' && st.racers?.length) {
        const idx = st.racers.findIndex((r) => r.id === me.id);
        if (idx >= 0) hudRank.textContent = `${idx + 1}위 / ${st.racers.length}명`;
      }

      const tgt = worldPts[cpIdx];
      if (tgt) {
        const dx = tgt.x - me.pos.x, dz = tgt.z - me.pos.z;
        c.camera.getWorldDirection(CAM_DIR);
        const camYaw = Math.atan2(CAM_DIR.x, CAM_DIR.z);
        const tgtYaw = Math.atan2(dx, dz);
        const deg = ((camYaw - tgtYaw) * 180) / Math.PI;
        hudArr.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      }
    },
    reset() {
      mode = 'off';
      phase = 'off';
      st = { ph: 'idle', top: st.top || [] };
      clearTrack3D();
      clearAllRigs();
      showHud(false);
      c.status('race', null);
      pane?.close(true);
      pane = null;
    },
  };
}
