// 공포 테마 풀 엔진: 정전·안개·3D 손전등(F)·배터리·이성(SAN)·바디캠 REC·3D 핏자국/낙서·복도 환영·점프스케어·환청.
import * as THREE from 'three';
import { MODE, LF } from './world/materials.js';
import { Billboard } from './actor.js';
import { h, isOpen, toast } from './ui.js';
import { icon } from './icons.js';

const V3 = THREE.Vector3;
const COLD_FOG = new THREE.Color('#05060a');
const RED_FOG = new THREE.Color('#1f0508');
const COLD_HEMI = new THREE.Color('#191f2e');
const RED_HEMI = new THREE.Color('#751319');
const TMP_COL = new THREE.Color();
const CAM_DIR = new V3();
const TO_PT = new V3();

const typing = () => /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const HALLUCINATIONS = [
  '뒤돌아보지 마',
  '04:04',
  '아직 퇴근 시간이 아니야',
  '거울 속 그림자가 늦게 움직였다',
  '누군가 등 뒤에 서 있다',
  'SC-00-0404',
  '엘리베이터를 타지 마',
  '네 이름을 불러도 대답하지 마',
];

// 층별 3D 공포 데칼(핏자국 발자국 + 붉은 경고 문구) 위치 [px, py, 종류, 텍스트/각도]
const FLOOR_DECALS = {
  '1F': [
    [862, 860, 'prints', 0], [862, 740, 'prints', 0], [660, 620, 'prints', 90],
    [705, 505, 'wall', '거울 속을 보지 마'], [862, 650, 'wall', '04:04 퇴근 불가'],
    [1220, 825, 'wall', '뒤돌아보지 마'], [460, 640, 'wall', '아직 여기 있어'],
  ],
  '2F': [
    [890, 730, 'prints', 90], [680, 730, 'prints', 90], [560, 520, 'prints', 0],
    [730, 560, 'wall', '거울이 늦게 따라온다'], [470, 740, 'wall', '손전등을 꺼라'],
    [1020, 740, 'wall', 'SC-00-0404'],
  ],
  '3F': [
    [860, 725, 'prints', 90], [680, 510, 'prints', 0], [1040, 520, 'prints', 0],
    [1090, 694, 'wall', '실물 확인 불가'], [860, 705, 'wall', '내 기록을 보지 마'],
    [590, 505, 'wall', '04:04'],
  ],
  RF: [
    [895, 640, 'prints', 0], [1100, 390, 'prints', 90],
    [895, 675, 'wall', '돌아가지 마'], [1310, 260, 'wall', '404V'],
  ],
};

/* ── 절차적 공포 텍스처/캔버스 ── */
let printTex = null;
function getPrintTex() {
  if (printTex) return printTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  const shoe = (x, y, s) => {
    g.save(); g.translate(x, y); g.scale(s, 1);
    g.fillStyle = 'rgba(118,12,18,0.78)';
    g.beginPath(); g.ellipse(0, -14, 13, 24, 0.08, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(2, 22, 10, 12, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(65,5,9,0.5)';
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 55, 2 + Math.random() * 3, 0, Math.PI * 2); g.fill(); }
    g.restore();
  };
  shoe(44, 62, 1);
  shoe(84, 184, -1);
  printTex = new THREE.CanvasTexture(c);
  printTex.colorSpace = THREE.SRGBColorSpace;
  return printTex;
}

const graffitiCache = new Map();
function makeGraffiti(text) {
  if (graffitiCache.has(text)) return graffitiCache.get(text);
  const c = document.createElement('canvas'); c.width = 360; c.height = 120;
  const g = c.getContext('2d');
  g.shadowColor = 'rgba(190,14,22,0.85)'; g.shadowBlur = 12;
  g.fillStyle = 'rgba(176,18,26,0.92)';
  g.font = '900 34px "Noto Serif KR", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.translate(180, 56); g.rotate(-0.04); g.fillText(text, 0, 0); g.restore();
  // 흘러내리는 붉은 자국
  g.shadowBlur = 0; g.fillStyle = 'rgba(145,12,18,0.68)';
  for (let i = 0; i < 9; i++) {
    const x = 60 + i * 30 + ((i * 13) % 11);
    const h0 = 10 + ((i * 17) % 34);
    g.fillRect(x, 66, 2.5, h0);
    g.beginPath(); g.arc(x + 1.2, 66 + h0, 2.2, 0, Math.PI * 2); g.fill();
  }
  graffitiCache.set(text, c);
  return c;
}

let phantomArt = null;
function getPhantomArt() {
  if (phantomArt) return phantomArt;
  const c = document.createElement('canvas'); c.width = 192; c.height = 320;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(96, 150, 14, 96, 160, 92);
  gr.addColorStop(0, 'rgba(5,4,8,0.92)'); gr.addColorStop(0.7, 'rgba(10,5,9,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 192, 320);
  g.fillStyle = '#06060a';
  g.beginPath(); g.ellipse(96, 62, 24, 30, -0.08, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(58, 108); g.quadraticCurveTo(96, 86, 134, 108); g.lineTo(146, 305); g.lineTo(46, 305); g.closePath(); g.fill();
  g.shadowColor = '#ff2c38'; g.shadowBlur = 12; g.fillStyle = '#ffe2e4';
  g.beginPath(); g.arc(86, 60, 3.2, 0, Math.PI * 2); g.arc(106, 60, 3.2, 0, Math.PI * 2); g.fill();
  phantomArt = c;
  return c;
}

function drawJumpscareCanvas(cv) {
  cv.width = 512; cv.height = 512;
  const g = cv.getContext('2d');
  g.fillStyle = '#050204'; g.fillRect(0, 0, 512, 512);
  // 붉은 정적 줄무늬
  for (let y = 0; y < 512; y += 6) {
    g.fillStyle = y % 12 === 0 ? 'rgba(180,18,26,0.28)' : 'rgba(255,255,255,0.06)';
    g.fillRect(0, y, 512, 2);
  }
  // 일그러진 창백한 얼굴 실루엣
  const rg = g.createRadialGradient(256, 245, 24, 256, 256, 210);
  rg.addColorStop(0, '#c8beb8'); rg.addColorStop(0.55, '#544a4c'); rg.addColorStop(0.85, '#15080b'); rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg;
  g.beginPath(); g.ellipse(256, 246, 152, 206, 0, 0, Math.PI * 2); g.fill();
  // 검게 패인 눈구멍 + 빛나는 붉은 동공
  g.fillStyle = '#060305';
  g.beginPath(); g.ellipse(194, 205, 42, 30, -0.14, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(318, 205, 42, 30, 0.14, 0, Math.PI * 2); g.fill();
  g.shadowColor = '#ff222e'; g.shadowBlur = 26; g.fillStyle = '#fff0f2';
  g.beginPath(); g.arc(198, 205, 9, 0, Math.PI * 2); g.arc(314, 205, 9, 0, Math.PI * 2); g.fill();
  // 찢어진 듯 크게 벌어진 입
  g.shadowBlur = 0; g.fillStyle = '#070204';
  g.beginPath(); g.ellipse(256, 344, 58, 76, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(180,20,28,0.65)'; g.lineWidth = 4; g.stroke();
  // 04:04 노이즈 텍스트
  g.fillStyle = 'rgba(225,38,48,0.75)'; g.font = '900 32px monospace'; g.textAlign = 'center';
  g.fillText('SC-00-0404', 256, 466);
}

export function createHorror({ scene, camera, light, audio, me, fl, space, onChange }) {
  // 3D 손전등(카메라 시선) + 내 주변 은은한 빛 + 비상 적색등
  const spot = new THREE.SpotLight('#fff0d2', 0, 23, 0.48, 0.68, 1.3);
  const target = new THREE.Object3D();
  spot.target = target;
  const glow = new THREE.PointLight('#ffdca8', 0, 5.2, 1.6);
  const alertLight = new THREE.PointLight('#d91c1c', 0, 15, 1.45);
  spot.visible = glow.visible = alertLight.visible = false;
  scene.add(spot, target, glow, alertLight);

  // 3D 공포 데칼 & 환영 컨테이너
  const decorGroup = new THREE.Group();
  scene.add(decorGroup);
  const decalBills = [];
  let decorFloor = '';
  let phantom = null; // { b, x, z, seenT, ttl }

  // 화면 오버레이 (비네트, 바디캠 REC HUD, 심장박동 테두리, 환각 텍스트, 점프스케어, 글리치, 스토리 자막)
  const vig = h('div', { className: 'hVig' });
  const pulse = h('div', { className: 'hPulse' });
  const glitch = h('div', { className: 'hGlitch' });
  const hallu = h('div', { className: 'hHallu', hidden: true });
  const jumpCv = document.createElement('canvas');
  jumpCv.className = 'hJump';
  drawJumpscareCanvas(jumpCv);
  jumpCv.hidden = true;

  // 바디캠 REC 상단 상태바
  const camTime = h('span', { className: 'hcTime', textContent: '04:04:00' });
  const camZone = h('span', { className: 'hcZone', textContent: 'CAM-1F' });
  const camBpm = h('span', { className: 'hcBpm', textContent: '♥ 72' });
  const camBat = h('span', { className: 'hcBat', textContent: 'BAT 100%' });
  const camSan = h('span', { className: 'hcSan', textContent: 'SAN 100%' });
  const camBar = h('div', { className: 'hCam' },
    h('span', { className: 'hcRec' }, h('i'), 'REC'),
    camTime,
    camZone,
    camBpm,
    camBat,
    camSan,
  );

  const subWho = h('b');
  const subTxt = h('span');
  const sub = h('div', { className: 'hSub', hidden: true }, subWho, subTxt);
  const fx = h('div', { id: 'horrorFx', 'aria-hidden': 'true', hidden: true }, vig, pulse, camBar, hallu, jumpCv, glitch, sub);
  document.body.append(fx);

  // 손전등 HUD 단추 (공포 모드일 때만 왼쪽 위에 표시)
  const torchLabel = h('span', { textContent: '손전등 켜짐' });
  const torchBtn = h('button', {
    type: 'button',
    id: 'hTorchBtn',
    hidden: true,
    'aria-pressed': 'true',
    onclick: () => toggleTorch(),
  }, icon('torch'), torchLabel, h('kbd', { textContent: 'F', 'aria-hidden': 'true' }));
  document.querySelector('.hLeft')?.append(torchBtn);

  let themeOn = false;
  let storyOn = false;
  let hardcore = false;
  let active = false;
  let torch = true;
  let battery = 100;     // 0~100 (방탈출 스토리 진행 중에만 소모, 끄면 충전)
  let sanity = 100;      // 0~100 (이성)
  let alertLv = 0;       // 0~1 비상 적색등
  let tension = 0;       // 0~1 잔류자 근접 긴장도
  let blackoutT = 0;
  let flickerT = 0;
  let nextFlicker = 12;
  let nextSpook = 20;
  let nextPhantom = 26;
  let beatT = 0;
  let camTick = 0;
  let subTimer = 0;
  let glitchTimer = 0;
  let jumpTimer = 0;
  let halluTimer = 0;
  let phaseT = 0;
  let lampMul = 0.17;

  function clearDecor() {
    for (const b of decalBills) b.dispose();
    decalBills.length = 0;
    while (decorGroup.children.length) {
      const m = decorGroup.children.pop();
      m.geometry?.dispose?.();
      m.material?.dispose?.();
    }
    if (phantom?.b) phantom.b.dispose();
    phantom = null;
    decorFloor = '';
  }

  function buildDecor() {
    clearDecor();
    const curFl = fl(), S = space?.();
    if (!active || !curFl || !S) return;
    decorFloor = curFl.f;
    const list = FLOOR_DECALS[decorFloor] || [];
    const pGeo = new THREE.PlaneGeometry(0.68, 1.32);
    pGeo.rotateX(-Math.PI / 2);
    const pMat = new THREE.MeshBasicMaterial({ map: getPrintTex(), transparent: true, depthWrite: false, opacity: 0.72, polygonOffset: true, polygonOffsetFactor: -2 });
    let usedPrint = false;
    for (const [px, py, kind, extra] of list) {
      const [sx, sz] = S.snap(curFl.X(px), curFl.Z(py));
      const baseY = Math.max(0, S.base(sx, sz));
      if (kind === 'prints') {
        const m = new THREE.Mesh(pGeo, pMat);
        m.position.set(sx, baseY + 0.016, sz);
        m.rotation.y = (extra || 0) * Math.PI / 180;
        decorGroup.add(m);
        usedPrint = true;
      } else if (kind === 'wall') {
        const b = new Billboard(scene);
        const cv = makeGraffiti(extra);
        b.image(cv, cv.height / 0.42);
        b.u.uFade.value = 0.82;
        b.show(true);
        b.userData = { x: sx, y: baseY + 1.18, z: sz };
        decalBills.push(b);
      }
    }
    if (!usedPrint) { pGeo.dispose(); pMat.dispose(); }
  }

  function spawnPhantom() {
    const curFl = fl(), S = space?.();
    if (!active || !curFl || !S || phantom) return;
    camera.getWorldDirection(CAM_DIR);
    // 플레이어 시선 앞~측면 9~13m 어둠 속에 잠시 실루엣 출현
    const spread = (Math.random() - 0.5) * 1.1;
    const ang = Math.atan2(CAM_DIR.x, CAM_DIR.z) + spread;
    const dist = 9.5 + Math.random() * 4;
    const [sx, sz] = S.snap(me.pos.x + Math.sin(ang) * dist, me.pos.z + Math.cos(ang) * dist);
    if (Math.hypot(sx - me.pos.x, sz - me.pos.z) < 6.5) return;
    const b = new Billboard(scene);
    const art = getPhantomArt();
    b.image(art, art.height / 1.85);
    b.u.uFade.value = 0.85;
    b.show(true);
    phantom = { b, x: sx, z: sz, seenT: 0, ttl: 10 };
  }

  function syncTorchUi() {
    torchBtn.hidden = !active;
    torchBtn.setAttribute('aria-pressed', String(torch));
    torchBtn.classList.toggle('off', !torch);
    torchBtn.classList.toggle('low', storyOn && battery <= 22);
    torchLabel.textContent = storyOn
      ? (torch ? `손전등 ${Math.round(battery)}%` : `손전등 꺼짐 (${Math.round(battery)}%)`)
      : (torch ? '손전등 켜짐' : '손전등 꺼짐');
  }

  function applyActive() {
    const next = themeOn || storyOn;
    if (next === active) { syncTorchUi(); return; }
    active = next;
    document.documentElement.classList.toggle('horror', active);
    fx.hidden = !active;
    spot.visible = glow.visible = alertLight.visible = active;
    if (active) {
      torch = true;
      battery = 100;
      sanity = 100;
      nextFlicker = 8 + Math.random() * 10;
      nextSpook = 16 + Math.random() * 16;
      nextPhantom = 20 + Math.random() * 18;
      beatT = 0.5;
      buildDecor();
    } else {
      alertLv = 0;
      tension = 0;
      blackoutT = 0;
      flickerT = 0;
      hardcore = false;
      clearDecor();
      sub.hidden = true;
      hallu.hidden = true;
      jumpCv.hidden = true;
      clearTimeout(subTimer);
      clearTimeout(glitchTimer);
      clearTimeout(jumpTimer);
      clearTimeout(halluTimer);
      glitch.classList.remove('on', 'red');
      fx.classList.remove('lowSan');
      pulse.style.setProperty('--p', '0');
      if (scene.fog) {
        scene.fog.color.set('#ffffff');
        scene.fog.near = 400;
        scene.fog.far = 900;
      }
    }
    syncTorchUi();
    onChange?.(active);
  }

  function toggleTorch(force) {
    if (!active) return;
    const next = force === undefined ? !torch : !!force;
    if (next && storyOn && battery < 3) {
      audio.play('switch', { gain: 0.5 });
      toast('손전등 배터리가 다 닳았어요! 잠시 꺼두면 충전돼요.', 2400);
      return;
    }
    if (next === torch) return;
    torch = next;
    audio.play('switch', { gain: 0.9 });
    syncTorchUi();
  }

  addEventListener('keydown', (e) => {
    if (!active || e.repeat || e.code !== 'KeyF') return;
    if (e.ctrlKey || e.metaKey || e.altKey || typing() || isOpen() || document.body.classList.contains('entering')) return;
    if (document.querySelector('#hud')?.hidden) return;
    e.preventDefault();
    toggleTorch();
  });

  function subtitle(speaker, text, ms = 5200) {
    clearTimeout(subTimer);
    if (!text) { sub.hidden = true; return; }
    subWho.textContent = speaker || '';
    subWho.hidden = !speaker;
    subTxt.textContent = text;
    sub.hidden = false;
    sub.classList.remove('in');
    void sub.offsetWidth;
    sub.classList.add('in');
    subTimer = setTimeout(() => { sub.hidden = true; }, ms);
  }

  function flash(red = false, ms = 320) {
    if (!active) return;
    clearTimeout(glitchTimer);
    glitch.classList.toggle('red', !!red);
    glitch.classList.add('on');
    glitchTimer = setTimeout(() => { glitch.classList.remove('on', 'red'); }, reduced() ? 140 : ms);
  }

  function showHallucination(text) {
    if (!active) return;
    clearTimeout(halluTimer);
    hallu.textContent = text || HALLUCINATIONS[(Math.random() * HALLUCINATIONS.length) | 0];
    hallu.style.left = `${18 + Math.random() * 64}%`;
    hallu.style.top = `${22 + Math.random() * 52}%`;
    hallu.hidden = false;
    hallu.classList.remove('on');
    void hallu.offsetWidth;
    hallu.classList.add('on');
    halluTimer = setTimeout(() => { hallu.hidden = true; }, 1650);
  }

  function jumpscare(ms = 420) {
    if (!active) return;
    audio.play('horror_scream', { gain: 0.85 });
    flash(true, ms + 120);
    if (reduced()) return;
    clearTimeout(jumpTimer);
    jumpCv.hidden = false;
    jumpCv.classList.remove('on');
    void jumpCv.offsetWidth;
    jumpCv.classList.add('on');
    jumpTimer = setTimeout(() => { jumpCv.hidden = true; jumpCv.classList.remove('on'); }, ms);
  }

  function scare(text, { speaker = '', blackout = 0.55, red = true, ms = 4800, jump = false } = {}) {
    if (!active) return;
    if (jump) jumpscare(420);
    else { audio.play('horror_stinger', { gain: 0.85 }); flash(red, 420); }
    blackoutT = Math.max(blackoutT, blackout);
    if (storyOn) sanity = Math.max(10, sanity - (jump ? 16 : 7));
    if (text) subtitle(speaker, text, ms);
  }

  function flicker(sec = 1.1) {
    if (!active) return;
    flickerT = Math.max(flickerT, sec);
    audio.play('horror_flicker', { gain: 0.65 });
  }

  function dress() {
    if (!active || !light) return;
    const F = fl()?.F;
    const roof = !!F?.roof;
    if (scene.fog) {
      TMP_COL.copy(COLD_FOG).lerp(RED_FOG, alertLv * 0.68);
      scene.fog.color.copy(TMP_COL);
      scene.fog.near = roof ? 4.2 : 1.4;
      scene.fog.far = roof ? 32 : 14.2;
    }
    scene.background = TMP_COL.clone();
    scene.environmentIntensity = MODE.lite ? 0 : 0.07;
    light.sun.intensity = roof ? 0.3 : 0.07;
    light.sun.color.set(alertLv > 0.3 ? '#8c2b2b' : '#435170');
    TMP_COL.copy(COLD_HEMI).lerp(RED_HEMI, alertLv * 0.72);
    light.hemi.color.copy(TMP_COL);
    light.hemi.groundColor.set('#08090e');
    light.hemi.intensity = (MODE.lite ? 0.32 : 0.14) + alertLv * 0.08;
    if (decorFloor !== fl()?.f) buildDecor();
  }

  function update(dt) {
    if (!active) return;
    phaseT += dt;
    if (blackoutT > 0) blackoutT = Math.max(0, blackoutT - dt);
    if (flickerT > 0) flickerT = Math.max(0, flickerT - dt);
    if (fl() && decorFloor !== fl().f) buildDecor();

    // 배터리 & 이성(SAN) 계산 (방탈출 스토리 진행 시 활성화)
    if (storyOn) {
      const drain = hardcore ? 2.4 : 1.25;
      const charge = hardcore ? 3.8 : 5.2;
      if (torch) {
        battery = Math.max(0, battery - drain * dt);
        if (battery <= 0.1) {
          torch = false;
          audio.play('horror_flicker', { gain: 0.8 });
          toast('손전등 배터리가 방전됐어요! 잠시 기다리면 회복돼요.', 3000);
          syncTorchUi();
        }
      } else {
        battery = Math.min(100, battery + charge * dt);
      }
      const sanRate = tension > 0.25 ? -(4 + tension * 8) * (hardcore ? 1.35 : 1)
        : !torch ? -(hardcore ? 2.4 : 1.2)
        : 2.2;
      sanity = Math.max(5, Math.min(100, sanity + sanRate * dt));
      fx.classList.toggle('lowSan', sanity < 45);
    } else {
      battery = 100;
      sanity = 100;
      fx.classList.remove('lowSan');
    }

    // 무작위 형광등 깜빡임, 등 뒤 노크/삐걱임/숨소리/환각
    if ((nextFlicker -= dt) <= 0) {
      nextFlicker = (hardcore ? 9 : 14) + Math.random() * 16;
      if (!reduced()) flicker(0.45 + Math.random() * 0.65);
    }
    if ((nextSpook -= dt) <= 0) {
      const lowSan = storyOn && sanity < 55;
      nextSpook = (lowSan ? 10 : 22) + Math.random() * (lowSan ? 14 : 24);
      const ang = Math.random() * Math.PI * 2;
      const dist = 3.5 + Math.random() * 5;
      const sx = me.pos.x + Math.cos(ang) * dist, sz = me.pos.z + Math.sin(ang) * dist;
      const roll = Math.random();
      if (roll < 0.28) audio.play('horror_knock', { x: sx, z: sz, gain: 0.72 });
      else if (roll < 0.52) audio.play('horror_whisper', { x: sx, z: sz, gain: 0.55 });
      else if (roll < 0.74) audio.play('horror_creak', { x: sx, z: sz, gain: 0.65 });
      else audio.play('horror_breath', { x: sx, z: sz, gain: 0.55 });
      if (lowSan || Math.random() < 0.35) showHallucination();
    }
    if ((nextPhantom -= dt) <= 0) {
      nextPhantom = (hardcore ? 18 : 28) + Math.random() * 24;
      spawnPhantom();
    }

    // 형광등 깜빡임 및 암전 계수
    let flk = 1;
    if (blackoutT > 0) flk = 0.06;
    else if (flickerT > 0 && !reduced()) flk = Math.sin(phaseT * 60) * Math.sin(phaseT * 23) > -0.15 ? 1 : 0.2;
    const redPulse = alertLv > 0 ? (0.5 + 0.5 * Math.sin(phaseT * 3.8)) * alertLv : 0;
    lampMul = (0.16 + redPulse * 0.08) * flk;
    if (light) LF.uLFk.value = (light.lampGain || 1.8) * lampMul;

    // 손전등 빔 (저배터리/고긴장 시 떨림)
    let beamK = torch ? 1 : 0;
    if (beamK && blackoutT > 0) beamK = 0.14;
    else if (beamK && storyOn && battery < 22) {
      beamK = 0.45 + 0.35 * (battery / 22);
      if (!reduced() && Math.sin(phaseT * 43) * Math.cos(phaseT * 17) > 0.45) beamK *= 0.22;
    } else if (beamK && tension > 0.32 && !reduced()) {
      const jitter = Math.sin(phaseT * (34 + tension * 38)) * Math.cos(phaseT * 19);
      if (jitter > 0.62 - tension * 0.36) beamK = 0.18;
    }

    camera.getWorldDirection(CAM_DIR);
    spot.position.copy(camera.position);
    target.position.copy(camera.position).addScaledVector(CAM_DIR, 10);
    target.updateMatrixWorld();
    spot.intensity = beamK * (MODE.lite ? 2.6 : 16.0);
    glow.position.set(me.pos.x, me.pos.y + 1.38, me.pos.z);
    glow.intensity = (torch ? 1.5 : 0.3) * (blackoutT > 0 ? 0.22 : 1) * (MODE.lite ? 0.45 : 1);

    alertLight.position.set(me.pos.x, me.pos.y + 2.4, me.pos.z);
    alertLight.intensity = redPulse * (MODE.lite ? 1.2 : 6.0);

    if (scene.fog) {
      TMP_COL.copy(COLD_FOG).lerp(RED_FOG, redPulse * 0.75);
      scene.fog.color.copy(TMP_COL);
      scene.background?.copy?.(TMP_COL);
    }

    // 3D 공포 벽면 낙서 & 환영 업데이트
    for (const b of decalBills) {
      const u = b.userData;
      b.u.tint.value.setRGB(0.85, 0.25, 0.25);
      b.place(u.x, u.y, u.z, camera.position.x, camera.position.z);
    }
    if (phantom) {
      phantom.ttl -= dt;
      const dx = phantom.x - camera.position.x, dz = phantom.z - camera.position.z;
      const d = Math.hypot(dx, dz) || 1;
      const dot = (dx / d) * CAM_DIR.x + (dz / d) * CAM_DIR.z;
      if (torch && dot > 0.78 && d < 15) {
        if (phantom.seenT === 0) audio.play('horror_static', { gain: 0.55 });
        phantom.seenT += dt;
      }
      if (phantom.ttl <= 0 || phantom.seenT > 0.55 || d < 3.5) {
        if (phantom.seenT > 0.55) flash(false, 180);
        phantom.b.dispose();
        phantom = null;
      } else {
        const baseY = Math.max(0, space?.()?.base(phantom.x, phantom.z) || 0);
        phantom.b.u.uSway.value = Math.sin(phaseT * 4.5) * 0.05;
        phantom.b.u.tint.value.setRGB(0.85, 0.75, 0.78);
        phantom.b.place(phantom.x, baseY, phantom.z, camera.position.x, camera.position.z);
      }
    }

    // 심장박동 사운드 + 붉은 테두리 맥동
    const sanStress = storyOn ? Math.max(0, (50 - sanity) / 50) * 0.45 : 0;
    const pulseLv = Math.max(tension, redPulse * 0.45, sanStress);
    if (pulseLv > 0.08) {
      const beatWave = 0.5 + 0.5 * Math.sin(phaseT * (4.2 + tension * 6.8));
      pulse.style.setProperty('--p', (pulseLv * (0.35 + 0.65 * beatWave)).toFixed(3));
      if (tension > 0.18 || sanStress > 0.25) {
        if ((beatT -= dt) <= 0) {
          beatT = Math.max(0.38, 1.2 - Math.max(tension, sanStress) * 0.8);
          audio.play('horror_heartbeat', { gain: 0.35 + Math.max(tension, sanStress) * 0.65 });
        }
      }
    } else {
      pulse.style.setProperty('--p', '0');
    }

    // 바디캠 REC 상단 정보 갱신 (약 4Hz)
    if ((camTick += dt) >= 0.25) {
      camTick = 0;
      const sec = Math.floor(phaseT) % 60;
      const bpm = Math.round(68 + tension * 98 + alertLv * 18 + sanStress * 24 + Math.sin(phaseT * 2.1) * 3);
      camTime.textContent = `04:04:${String(sec).padStart(2, '0')}`;
      camZone.textContent = `CAM-${fl()?.f || '1F'}`;
      camBpm.textContent = `♥ ${bpm}`;
      camBpm.classList.toggle('hot', bpm >= 115);
      camBat.hidden = !storyOn;
      camSan.hidden = !storyOn;
      if (storyOn) {
        camBat.textContent = `BAT ${Math.round(battery)}%`;
        camBat.classList.toggle('low', battery <= 22);
        camSan.textContent = `SAN ${Math.round(sanity)}%`;
        camSan.classList.toggle('low', sanity <= 45);
        syncTorchUi();
      }
    }
  }

  function tintActor(out, x, z) {
    if (!active) return false;
    const base = blackoutT > 0 ? 0.07 : 0.19;
    let boost = 0;
    const dx = x - camera.position.x;
    const dz = z - camera.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 3.6) boost += (1 - dist / 3.6) * (torch ? 0.46 : 0.18);
    if (torch && blackoutT <= 0 && dist < 17) {
      camera.getWorldDirection(CAM_DIR);
      const len = Math.max(0.01, dist);
      TO_PT.set(dx / len, 0, dz / len);
      const dot = TO_PT.x * CAM_DIR.x + TO_PT.z * CAM_DIR.z;
      if (dot > 0.68) {
        const cone = Math.min(1, (dot - 0.68) / 0.24);
        const fall = Math.max(0, 1 - dist / 17);
        const batK = storyOn && battery < 22 ? 0.5 + 0.5 * (battery / 22) : 1;
        boost += cone * fall * 0.94 * batK;
      }
    }
    const red = alertLv > 0 ? (0.5 + 0.5 * Math.sin(phaseT * 3.8)) * alertLv * 0.3 : 0;
    out[0] = Math.min(1.06, base + boost + red);
    out[1] = Math.min(1.02, base * 0.95 + boost * 0.94);
    out[2] = Math.min(1.04, base * 1.08 + boost * 0.86);
    return true;
  }

  return {
    get active() { return active; },
    get torch() { return torch; },
    get themeOn() { return themeOn; },
    get storyOn() { return storyOn; },
    get battery() { return battery; },
    get sanity() { return sanity; },
    setTheme(on) { themeOn = !!on; applyActive(); },
    setStory(on, { hard = false } = {}) {
      storyOn = !!on;
      hardcore = !!hard;
      if (storyOn) { battery = 100; sanity = 100; }
      applyActive();
    },
    charge(amount = 35) { battery = Math.min(100, battery + amount); syncTorchUi(); },
    calm(amount = 22) { sanity = Math.min(100, sanity + amount); },
    setAlert(v) { alertLv = Math.max(0, Math.min(1, v || 0)); if (active) dress(); },
    setTension(v) { tension = Math.max(0, Math.min(1, v || 0)); },
    toggleTorch,
    flicker,
    flash,
    jumpscare,
    hallucinate: showHallucination,
    scare,
    subtitle,
    dress,
    update,
    tintActor,
    reset() { storyOn = false; hardcore = false; alertLv = 0; tension = 0; blackoutT = 0; flickerT = 0; applyActive(); },
  };
}
