// 공포 테마 분위기 엔진: 정전·안개·3D 손전등(F)·형광등 깜빡임·비상 적색등·심장박동·글리치·자막.
// 설정에서 '공포' 테마를 고르거나, 놀거리의 '심야 사옥 탈출'을 켜면 동작한다.
import * as THREE from 'three';
import { MODE, LF } from './world/materials.js';
import { h, isOpen, toast } from './ui.js';
import { icon } from './icons.js';

const V3 = THREE.Vector3;
const COLD_FOG = new THREE.Color('#06070c');
const RED_FOG = new THREE.Color('#1c0608');
const COLD_HEMI = new THREE.Color('#1c2233');
const RED_HEMI = new THREE.Color('#6b1418');
const TMP_COL = new THREE.Color();
const CAM_DIR = new V3();
const TO_PT = new V3();

const typing = () => /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createHorror({ scene, camera, light, audio, me, fl, onChange }) {
  // 3D 손전등(카메라 시선) + 내 주변 은은한 빛 + 비상 적색등
  const spot = new THREE.SpotLight('#fff0d2', 0, 23, 0.48, 0.68, 1.3);
  const target = new THREE.Object3D();
  spot.target = target;
  const glow = new THREE.PointLight('#ffdca8', 0, 5.2, 1.6);
  const alertLight = new THREE.PointLight('#d91c1c', 0, 14, 1.5);
  spot.visible = glow.visible = alertLight.visible = false;
  scene.add(spot, target, glow, alertLight);

  // 화면 오버레이 (비네트, VHS 노이즈, 심장박동 붉은 테두리, 글리치 플래시, 스토리 자막)
  const vig = h('div', { className: 'hVig' });
  const pulse = h('div', { className: 'hPulse' });
  const glitch = h('div', { className: 'hGlitch' });
  const subWho = h('b');
  const subTxt = h('span');
  const sub = h('div', { className: 'hSub', hidden: true }, subWho, subTxt);
  const fx = h('div', { id: 'horrorFx', 'aria-hidden': 'true', hidden: true }, vig, pulse, glitch, sub);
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

  let themeOn = false;   // 설정에서 '공포' 테마 선택 여부
  let storyOn = false;   // 방탈출 스토리 진행 여부
  let active = false;
  let torch = true;
  let alertLv = 0;       // 0~1: 비상 경보 적색등 세기
  let tension = 0;       // 0~1: 잔류자 근접 긴장도
  let blackoutT = 0;     // 암전 남은 시간(초)
  let flickerT = 0;      // 형광등 깜빡임 남은 시간(초)
  let nextFlicker = 14;  // 다음 무작위 깜빡임까지(초)
  let nextWhisper = 34;  // 다음 으스스한 속삭임까지(초)
  let beatT = 0;         // 다음 심장박동까지(초)
  let subTimer = 0;
  let glitchTimer = 0;
  let phaseT = 0;
  let lampMul = 0.18;

  function syncTorchUi() {
    torchBtn.hidden = !active;
    torchBtn.setAttribute('aria-pressed', String(torch));
    torchBtn.classList.toggle('off', !torch);
    torchLabel.textContent = torch ? '손전등 켜짐' : '손전등 꺼짐';
  }

  function applyActive() {
    const next = themeOn || storyOn;
    if (next === active) return;
    active = next;
    document.documentElement.classList.toggle('horror', active);
    fx.hidden = !active;
    spot.visible = glow.visible = alertLight.visible = active;
    if (active) {
      torch = true;
      nextFlicker = 9 + Math.random() * 11;
      nextWhisper = 24 + Math.random() * 24;
      beatT = 0.5;
    } else {
      alertLv = 0;
      tension = 0;
      blackoutT = 0;
      flickerT = 0;
      sub.hidden = true;
      clearTimeout(subTimer);
      clearTimeout(glitchTimer);
      glitch.classList.remove('on', 'red');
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
    if (next === torch) return;
    torch = next;
    audio.play('switch', { gain: 0.9 });
    syncTorchUi();
  }

  // F 키로 손전등 켜기/끄기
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

  function scare(text, { speaker = '', blackout = 0.55, red = true, ms = 4800 } = {}) {
    if (!active) return;
    audio.play('horror_stinger', { gain: 0.85 });
    blackoutT = Math.max(blackoutT, blackout);
    flash(red, 420);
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
      TMP_COL.copy(COLD_FOG).lerp(RED_FOG, alertLv * 0.65);
      scene.fog.color.copy(TMP_COL);
      scene.fog.near = roof ? 4.5 : 1.5;
      scene.fog.far = roof ? 34 : 15;
    }
    scene.background = TMP_COL.clone();
    scene.environmentIntensity = MODE.lite ? 0 : 0.08;
    light.sun.intensity = roof ? 0.32 : 0.08;
    light.sun.color.set(alertLv > 0.3 ? '#8c2b2b' : '#4a5a7a');
    TMP_COL.copy(COLD_HEMI).lerp(RED_HEMI, alertLv * 0.7);
    light.hemi.color.copy(TMP_COL);
    light.hemi.groundColor.set('#0a0b10');
    light.hemi.intensity = (MODE.lite ? 0.34 : 0.16) + alertLv * 0.08;
  }

  function update(dt) {
    if (!active) return;
    phaseT += dt;
    if (blackoutT > 0) blackoutT = Math.max(0, blackoutT - dt);
    if (flickerT > 0) flickerT = Math.max(0, flickerT - dt);

    // 무작위 형광등 깜빡임 & 원거리 속삭임
    if ((nextFlicker -= dt) <= 0) {
      nextFlicker = 14 + Math.random() * 18;
      if (!reduced()) flicker(0.45 + Math.random() * 0.55);
    }
    if ((nextWhisper -= dt) <= 0) {
      nextWhisper = 28 + Math.random() * 34;
      const ang = Math.random() * Math.PI * 2;
      const dist = 5 + Math.random() * 5;
      audio.play('horror_whisper', { x: me.pos.x + Math.cos(ang) * dist, z: me.pos.z + Math.sin(ang) * dist, gain: 0.48 });
    }

    // 형광등 깜빡임 및 암전 계수
    let flk = 1;
    if (blackoutT > 0) {
      flk = 0.08;
    } else if (flickerT > 0 && !reduced()) {
      flk = Math.sin(phaseT * 58) * Math.sin(phaseT * 23) > -0.15 ? 1 : 0.22;
    }
    const redPulse = alertLv > 0 ? (0.5 + 0.5 * Math.sin(phaseT * 3.6)) * alertLv : 0;
    lampMul = (0.17 + redPulse * 0.08) * flk;
    if (light) LF.uLFk.value = (light.lampGain || 1.8) * lampMul;

    // 손전등 빔 위치와 방향 (긴장도가 높으면 손전등도 떨림)
    let beamK = torch ? 1 : 0;
    if (beamK && blackoutT > 0) beamK = 0.15;
    else if (beamK && tension > 0.35 && !reduced()) {
      const jitter = Math.sin(phaseT * (32 + tension * 36)) * Math.cos(phaseT * 19);
      if (jitter > 0.65 - tension * 0.35) beamK = 0.2;
    }

    camera.getWorldDirection(CAM_DIR);
    spot.position.copy(camera.position);
    target.position.copy(camera.position).addScaledVector(CAM_DIR, 10);
    target.updateMatrixWorld();
    spot.intensity = beamK * (MODE.lite ? 2.6 : 15.5);
    glow.position.set(me.pos.x, me.pos.y + 1.38, me.pos.z);
    glow.intensity = (torch ? 1.55 : 0.32) * (blackoutT > 0 ? 0.25 : 1) * (MODE.lite ? 0.45 : 1);

    alertLight.position.set(me.pos.x, me.pos.y + 2.4, me.pos.z);
    alertLight.intensity = redPulse * (MODE.lite ? 1.2 : 5.5);

    if (scene.fog) {
      TMP_COL.copy(COLD_FOG).lerp(RED_FOG, redPulse * 0.72);
      scene.fog.color.copy(TMP_COL);
      scene.background?.copy?.(TMP_COL);
    }

    // 심장박동 사운드 + 붉은 테두리 맥동
    const pulseLv = Math.max(tension, redPulse * 0.45);
    if (pulseLv > 0.08) {
      const beatWave = 0.5 + 0.5 * Math.sin(phaseT * (4.2 + tension * 6.5));
      pulse.style.setProperty('--p', (pulseLv * (0.35 + 0.65 * beatWave)).toFixed(3));
      if (tension > 0.2) {
        if ((beatT -= dt) <= 0) {
          beatT = Math.max(0.42, 1.25 - tension * 0.8);
          audio.play('horror_heartbeat', { gain: 0.35 + tension * 0.65 });
        }
      }
    } else {
      pulse.style.setProperty('--p', '0');
    }
  }

  // 캐릭터/NPC/물건이 어둠 속에 녹아들고, 손전등이 비출 때만 또렷하게 드러난다
  function tintActor(out, x, z) {
    if (!active) return false;
    const base = blackoutT > 0 ? 0.08 : 0.21;
    let boost = 0;
    const dx = x - camera.position.x;
    const dz = z - camera.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 3.6) boost += (1 - dist / 3.6) * (torch ? 0.48 : 0.2);
    if (torch && blackoutT <= 0 && dist < 17) {
      camera.getWorldDirection(CAM_DIR);
      const len = Math.max(0.01, dist);
      TO_PT.set(dx / len, 0, dz / len);
      const dot = TO_PT.x * CAM_DIR.x + TO_PT.z * CAM_DIR.z;
      if (dot > 0.68) {
        const cone = Math.min(1, (dot - 0.68) / 0.24);
        const fall = Math.max(0, 1 - dist / 17);
        boost += cone * fall * 0.92;
      }
    }
    const red = alertLv > 0 ? (0.5 + 0.5 * Math.sin(phaseT * 3.6)) * alertLv * 0.28 : 0;
    out[0] = Math.min(1.06, base + boost + red);
    out[1] = Math.min(1.02, base * 0.96 + boost * 0.94);
    out[2] = Math.min(1.04, base * 1.08 + boost * 0.86);
    return true;
  }

  return {
    get active() { return active; },
    get torch() { return torch; },
    get themeOn() { return themeOn; },
    get storyOn() { return storyOn; },
    setTheme(on) { themeOn = !!on; applyActive(); },
    setStory(on) { storyOn = !!on; applyActive(); },
    setAlert(v) { alertLv = Math.max(0, Math.min(1, v || 0)); if (active) dress(); },
    setTension(v) { tension = Math.max(0, Math.min(1, v || 0)); },
    toggleTorch,
    flicker,
    flash,
    scare,
    subtitle,
    dress,
    update,
    tintActor,
    reset() { storyOn = false; alertLv = 0; tension = 0; blackoutT = 0; flickerT = 0; applyActive(); },
    info() { toast(torch ? '손전등이 켜져 있어요. F로 끄고 숨을 수 있어요.' : '손전등이 꺼져 있어요. F로 다시 켤 수 있어요.'); },
  };
}
