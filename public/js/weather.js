// 사옥 날씨 시스템: 자동(한국 시각 2시간 단위 · 계절 가중치 동기화) + 수동 선택
// 맑음 / 흐림 / 비 / 폭풍우 / 눈 / 벚꽃
// - 단일 드로우콜(LineSegments / Points), 프레임당 메모리 할당 0
// - 실내(1F~4F 본관·로비, RF 창고·승강장·계단실, B1·B2 지하)로 절대 비·눈이 들어오지 않음
// - 옥상·정문 밖에서는 직접 맞고, 실내 창밖으로는 떨어지는 빗줄기·눈송이·벚꽃잎이 보임
// - 폭풍우 시 원거리 번개 섬광 + 천둥, WebAudio 빗소리/바람 소리(실외 선명·실내 잔잔·지하 무음)
import * as THREE from 'three';

export const WEATHERS = {
  clear: {
    id: 'clear', name: '맑음', ic: '☀️',
    sun: 1.0, hemi: 1.0, env: 1.0, stars: 1,
    skyTint: null, fog: 0,
  },
  cloudy: {
    id: 'cloudy', name: '흐림', ic: '☁️',
    sun: 0.70, hemi: 0.90, env: 0.85, stars: 0.12,
    skyTint: { day: '#b8c3ce', dusk: '#9c8f9a', night: '#64708c' },
    fog: 0.34, fogColor: { day: '#c4cdd6', dusk: '#8f7e88', night: '#121829' },
  },
  rain: {
    id: 'rain', name: '비', ic: '🌧️',
    sun: 0.56, hemi: 0.80, env: 0.76, stars: 0,
    skyTint: { day: '#8da0b3', dusk: '#746a7d', night: '#4c5a78' },
    fog: 0.54, fogColor: { day: '#9fafbe', dusk: '#6a6274', night: '#0d1424' },
    rain: 1.0, rainSound: 0.72,
  },
  storm: {
    id: 'storm', name: '폭풍우', ic: '⛈️',
    sun: 0.42, hemi: 0.68, env: 0.64, stars: 0,
    skyTint: { day: '#6a798b', dusk: '#544e66', night: '#3a4663' },
    fog: 0.72, fogColor: { day: '#798a9b', dusk: '#4d485c', night: '#090e1c' },
    rain: 1.55, thunder: 1, rainSound: 1.0,
  },
  snow: {
    id: 'snow', name: '눈', ic: '❄️',
    sun: 0.85, hemi: 1.06, env: 0.94, stars: 0.25,
    skyTint: { day: '#dde6f2', dusk: '#c4b8c8', night: '#7e90b5' },
    fog: 0.44, fogColor: { day: '#dce6f0', dusk: '#aba0b4', night: '#1b243b' },
    snow: 1.0, windSound: 0.34,
  },
  blossom: {
    id: 'blossom', name: '벚꽃', ic: '🌸',
    sun: 1.02, hemi: 1.04, env: 1.02, stars: 0.85,
    skyTint: { day: '#fff5f7', dusk: '#ffe8ee', night: '#e8e0f0' },
    fog: 0.08, fogColor: { day: '#f0e4e8', dusk: '#c89a9e', night: '#161b2e' },
    petal: 1.0, windSound: 0.16,
  },
};

export const WEATHER_OPTIONS = [
  ['auto', '자동'],
  ['clear', '☀️ 맑음'],
  ['cloudy', '☁️ 흐림'],
  ['rain', '🌧️ 비'],
  ['storm', '⛈️ 폭풍우'],
  ['snow', '❄️ 눈'],
  ['blossom', '🌸 벚꽃'],
];

// 계절별 확률표 (모든 접속자가 서버 통신 없이 같은 날씨를 보도록 한국 시각 2시간 슬롯 해시 사용)
const SEASON_TABLE = {
  spring: [['clear', 0.34], ['blossom', 0.26], ['cloudy', 0.18], ['rain', 0.17], ['storm', 0.05]],
  summer: [['clear', 0.34], ['cloudy', 0.18], ['rain', 0.28], ['storm', 0.16], ['blossom', 0.04]],
  autumn: [['clear', 0.44], ['cloudy', 0.24], ['rain', 0.18], ['storm', 0.06], ['blossom', 0.08]],
  winter: [['clear', 0.34], ['snow', 0.34], ['cloudy', 0.20], ['rain', 0.09], ['storm', 0.03]],
};

export function autoWeather(nowMs = Date.now()) {
  const kstMs = nowMs + 9 * 3600_000;
  const d = new Date(kstMs);
  const m = d.getUTCMonth() + 1;
  const season = m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
  const slot = Math.floor(kstMs / (2 * 3600_000));
  let h = Math.imul((slot ^ 0x9e3779b1) | 0, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  const u = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  let acc = 0;
  for (const [id, p] of SEASON_TABLE[season]) {
    acc += p;
    if (u < acc) return id;
  }
  return 'clear';
}

function makeSpriteTex(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  if (kind === 'snow') {
    const gr = g.createRadialGradient(16, 16, 1, 16, 16, 14);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.55, 'rgba(242,248,255,0.85)');
    gr.addColorStop(1, 'rgba(242,248,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
  } else {
    // 벚꽃잎 실루엣
    g.save();
    g.translate(16, 16);
    g.rotate(-0.35);
    const gr = g.createLinearGradient(0, -12, 0, 12);
    gr.addColorStop(0, '#ffd4e3');
    gr.addColorStop(0.55, '#ffafc9');
    gr.addColorStop(1, '#fff0f5');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, -11);
    g.bezierCurveTo(9, -9, 10, 4, 2, 11);
    g.lineTo(0, 7);
    g.lineTo(-2, 11);
    g.bezierCurveTo(-10, 4, -9, -9, 0, -11);
    g.closePath();
    g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 층별 실내 금지 박스 계산 (여기에선 빗줄기·눈송이·꽃잎이 절대 생성되거나 통과하지 않음)
function computeIndoorBoxes(fl) {
  if (!fl || fl.F.basement) return null; // 지하: 전체 차단
  const boxes = [];
  const F = fl.F;
  const pad = 0.42;
  const addRect = (r, extra = pad) => {
    const x0 = Math.min(fl.X(r[0]), fl.X(r[2])) - extra;
    const x1 = Math.max(fl.X(r[0]), fl.X(r[2])) + extra;
    const z0 = Math.min(fl.Z(r[1]), fl.Z(r[3])) - extra;
    const z1 = Math.max(fl.Z(r[1]), fl.Z(r[3])) + extra;
    boxes.push([x0, z0, x1, z1]);
  };
  if (F.roof) {
    // 옥상: 지붕 덮인 4개 실(창고, 서/동 비상계단, 승강장+샤프트)만 차단
    for (const r of F.rooms) {
      if (r.open) continue;
      if (r.id === 'evhall' && F.shaft?.r) {
        addRect([Math.min(r.r[0], F.shaft.r[0]), Math.min(r.r[1], F.shaft.r[1]), Math.max(r.r[2], F.shaft.r[2]), Math.max(r.r[3], F.shaft.r[3])]);
      } else {
        addRect(r.r);
      }
    }
    if (F.shaft?.r) addRect(F.shaft.r);
  } else {
    // 1F~4F: 본관 전체 + 1F 돌출 정문 로비(atrium)
    addRect(F.b);
    if (F.hall?.rects) {
      for (const hr of F.hall.rects) addRect(hr);
    }
  }
  return boxes;
}

export function createWeather({ scene, camera, light, audio, fl: getFl, me, isHorror, clock = () => Date.now() }) {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const RAIN_N = coarse ? 260 : 480;
  const FLAKE_N = coarse ? 190 : 360;

  let mode = 'auto';
  let curId = autoWeather(clock());
  let curPh = 'day';
  let curFl = null;
  let indoorBoxes = null;
  let outerBounds = { x0: -17.5, x1: 17.5, z0: -11.5, z1: 11.5 };
  let baseSun = 1;
  let time = 0;

  // 번개 상태
  let nextBolt = 11 + Math.random() * 11;
  let boltAge = 99;
  let thunderDelay = -1;
  let flashEl = null;
  const ensureFlashEl = () => {
    if (flashEl) return flashEl;
    if (typeof document === 'undefined') return null;
    flashEl = document.getElementById('wxFlash');
    if (!flashEl) {
      flashEl = document.createElement('div');
      flashEl.id = 'wxFlash';
      flashEl.setAttribute('aria-hidden', 'true');
      document.body.appendChild(flashEl);
    }
    return flashEl;
  };

  /* ── 3D 비(LineSegments, 1 드로우콜) ── */
  const rainPos = new Float32Array(RAIN_N * 6);
  const rainData = new Float32Array(RAIN_N * 5); // x, y, z, vy, len
  const rainGeo = new THREE.BufferGeometry();
  const rainAttr = new THREE.BufferAttribute(rainPos, 3);
  rainAttr.setUsage(THREE.DynamicDrawUsage);
  rainGeo.setAttribute('position', rainAttr);
  const rainMat = new THREE.LineBasicMaterial({
    color: '#c8dff6',
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    fog: false,
  });
  const rainMesh = new THREE.LineSegments(rainGeo, rainMat);
  rainMesh.frustumCulled = false;
  rainMesh.visible = false;
  rainMesh.renderOrder = 2;
  scene.add(rainMesh);

  /* ── 3D 눈 / 벚꽃잎(Points, 1 드로우콜) ── */
  const flakePos = new Float32Array(FLAKE_N * 3);
  const flakeData = new Float32Array(FLAKE_N * 6); // x, y, z, vy, phase, amp
  const flakeGeo = new THREE.BufferGeometry();
  const flakeAttr = new THREE.BufferAttribute(flakePos, 3);
  flakeAttr.setUsage(THREE.DynamicDrawUsage);
  flakeGeo.setAttribute('position', flakeAttr);
  let snowTex = null, petalTex = null;
  const flakeMat = new THREE.PointsMaterial({
    color: '#ffffff',
    size: 0.16,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    fog: false,
    sizeAttenuation: true,
  });
  const flakeMesh = new THREE.Points(flakeGeo, flakeMat);
  flakeMesh.frustumCulled = false;
  flakeMesh.visible = false;
  flakeMesh.renderOrder = 2;
  scene.add(flakeMesh);

  /* ── 실내 여부 판별 ── */
  const isIndoor = (x, z) => {
    if (!indoorBoxes) return true;
    for (let i = 0; i < indoorBoxes.length; i++) {
      const b = indoorBoxes[i];
      if (x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3]) return true;
    }
    return false;
  };

  // 카메라 주변 실외 좌표 샘플링 (실내 창밖 둘레에도 항상 골고루 분포)
  let tmpX = 0, tmpZ = 0;
  function pickOutdoorXZ(isRoof) {
    const cx = camera ? camera.position.x : 0;
    const cz = camera ? camera.position.z : 0;
    const R = isRoof ? 23 : 27;
    for (let tries = 0; tries < 7; tries++) {
      const x = cx + (Math.random() * 2 - 1) * R;
      const z = cz + (Math.random() * 2 - 1) * R;
      if (!isIndoor(x, z)) {
        tmpX = x;
        tmpZ = z;
        return;
      }
    }
    // 7번 안에 실내만 걸렸으면 건물 외벽 바깥 둘레에 즉시 배치 (창문 밖으로 항상 보임)
    const b = outerBounds;
    const band = 0.6 + Math.random() * 11.5;
    const side = (Math.random() * 4) | 0;
    if (side === 0) {
      tmpX = b.x0 - band;
      tmpZ = b.z0 - 8 + Math.random() * (b.z1 - b.z0 + 16);
    } else if (side === 1) {
      tmpX = b.x1 + band;
      tmpZ = b.z0 - 8 + Math.random() * (b.z1 - b.z0 + 16);
    } else if (side === 2) {
      tmpX = b.x0 - 8 + Math.random() * (b.x1 - b.x0 + 16);
      tmpZ = b.z0 - band;
    } else {
      tmpX = b.x0 - 8 + Math.random() * (b.x1 - b.x0 + 16);
      tmpZ = b.z1 + band;
    }
    if (isIndoor(tmpX, tmpZ)) {
      tmpZ = b.z1 + 1.2 + Math.random() * 9;
    }
  }

  function spawnRain(i, randY, storm) {
    const isRoof = !!curFl?.F?.roof;
    pickOutdoorXZ(isRoof);
    const yMin = isRoof ? -0.1 : -0.8;
    const yMax = isRoof ? 13.5 : 11.5;
    const k = i * 5;
    rainData[k] = tmpX;
    rainData[k + 1] = randY ? yMin + Math.random() * (yMax - yMin) : yMax + Math.random() * 2.5;
    rainData[k + 2] = tmpZ;
    rainData[k + 3] = storm ? -(21 + Math.random() * 8) : -(15 + Math.random() * 6);
    rainData[k + 4] = storm ? 0.78 + Math.random() * 0.42 : 0.48 + Math.random() * 0.30;
  }

  function spawnFlake(i, randY, isPetal) {
    const isRoof = !!curFl?.F?.roof;
    pickOutdoorXZ(isRoof);
    const yMin = isRoof ? 0.05 : -0.8;
    const yMax = isRoof ? 12.5 : 10.5;
    const k = i * 6;
    flakeData[k] = tmpX;
    flakeData[k + 1] = randY ? yMin + Math.random() * (yMax - yMin) : yMax + Math.random() * 2.0;
    flakeData[k + 2] = tmpZ;
    flakeData[k + 3] = isPetal ? -(0.85 + Math.random() * 0.75) : -(1.05 + Math.random() * 0.95);
    flakeData[k + 4] = Math.random() * Math.PI * 2;
    flakeData[k + 5] = isPetal ? 0.7 + Math.random() * 0.9 : 0.35 + Math.random() * 0.55;
  }

  function resetParticles() {
    const spec = WEATHERS[curId] || WEATHERS.clear;
    if (spec.rain) {
      const storm = !!spec.thunder;
      for (let i = 0; i < RAIN_N; i++) spawnRain(i, true, storm);
    } else if (spec.snow || spec.petal) {
      const isPetal = !!spec.petal;
      for (let i = 0; i < FLAKE_N; i++) spawnFlake(i, true, isPetal);
    }
  }

  /* ── WebAudio 빗소리·바람소리 & 천둥 합성 ── */
  let ambNode = null; // { src, lp, gain }
  let audioTimer = 0;
  function ensureAmbAudio() {
    if (ambNode || !audio?.ctx || !audio?._ambBus) return ambNode;
    try {
      const c = audio.ctx;
      const sr = c.sampleRate;
      const len = sr * 3;
      const buf = c.createBuffer(1, len, sr);
      const d = buf.getChannelData(0);
      // 부드러운 핑크 노이즈 루프 (끝부분 크로스페이드)
      let a = 0, b = 0, e = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        a = 0.996 * a + w * 0.085;
        b = 0.955 * b + w * 0.28;
        e = 0.58 * e + w * 0.95;
        d[i] = (a + b + e + w * 0.14) * 0.22;
      }
      const fade = Math.min(2048, len >> 4);
      for (let i = 0; i < fade; i++) {
        const u = i / fade;
        d[len - fade + i] = d[len - fade + i] * (1 - u) + d[i] * u;
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1200;
      lp.Q.value = 0.5;
      const gain = c.createGain();
      gain.gain.value = 0;
      src.connect(lp);
      lp.connect(gain);
      gain.connect(audio._ambBus);
      src.start();
      ambNode = { src, lp, gain };
    } catch {
      ambNode = null;
    }
    return ambNode;
  }

  function updateAudio(dt, active) {
    if ((audioTimer += dt) < 0.22) return;
    audioTimer = 0;
    const spec = WEATHERS[curId] || WEATHERS.clear;
    const wantRain = active && (spec.rainSound || 0);
    const wantWind = active && (spec.windSound || 0);
    if (!wantRain && !wantWind) {
      if (ambNode && audio?.ctx) {
        try { ambNode.gain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.25); } catch {}
      }
      return;
    }
    const n = ensureAmbAudio();
    if (!n || !audio?.ctx) return;
    const p = me?.pos;
    const outdoor = p ? !isIndoor(p.x, p.z) : !!curFl?.F?.roof;
    let targetGain = 0;
    let targetFreq = 900;
    if (wantRain) {
      targetGain = outdoor ? 0.21 * wantRain : 0.08 * wantRain;
      targetFreq = outdoor ? (spec.thunder ? 4200 : 3200) : (spec.thunder ? 760 : 580);
    } else if (wantWind) {
      targetGain = outdoor ? 0.14 * wantWind : 0.025 * wantWind;
      targetFreq = outdoor ? 680 : 340;
    }
    try {
      const t = audio.ctx.currentTime;
      n.gain.gain.setTargetAtTime(targetGain, t, 0.28);
      n.lp.frequency.setTargetAtTime(targetFreq, t, 0.28);
    } catch {}
  }

  function playThunder(outdoor) {
    if (!audio?.ctx || !audio?._sfx) return;
    try {
      const c = audio.ctx;
      if (c.state !== 'running') return;
      const sr = c.sampleRate;
      const dur = 2.8 + Math.random() * 1.4;
      const len = Math.floor(sr * dur);
      const buf = c.createBuffer(1, len, sr);
      const d = buf.getChannelData(0);
      let b0 = 0, b1 = 0;
      for (let i = 0; i < len; i++) {
        const u = i / len;
        const w = Math.random() * 2 - 1;
        b0 = 0.985 * b0 + w * 0.18;
        b1 = 0.94 * b1 + b0 * 0.35;
        const env = u < 0.04 ? u / 0.04 : Math.exp(-3.1 * (u - 0.04)) * (0.78 + 0.22 * Math.sin(u * 29));
        d[i] = b1 * env;
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      const t = c.currentTime;
      lp.frequency.setValueAtTime(outdoor ? 220 : 120, t);
      lp.frequency.exponentialRampToValueAtTime(42, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(outdoor ? 0.52 : 0.26, t);
      src.connect(lp);
      lp.connect(g);
      g.connect(audio._sfx);
      src.start(t);
      src.onended = () => { try { src.disconnect(); lp.disconnect(); g.disconnect(); } catch {} };
    } catch {}
  }

  /* ── 조명 · 하늘 · 안개 연동 ── */
  const fogCol = new THREE.Color();
  function dress(ph, flObj, skyObj) {
    curPh = ph === 'dusk' || ph === 'night' || ph === 'horror' ? ph : 'day';
    if (flObj) curFl = flObj;
    const f = curFl || getFl?.();
    const horrorOn = !!isHorror?.() || curPh === 'horror';
    const spec = WEATHERS[curId] || WEATHERS.clear;

    // 하늘 돔 색조 & 밤하늘 별 밝기 복구/적용
    if (skyObj?.group) {
      const dome = skyObj.group.children[0];
      const stars = skyObj.group.children[1]?.isPoints ? skyObj.group.children[1] : null;
      if (dome?.material?.color) {
        const tint = !horrorOn && spec.skyTint ? spec.skyTint[curPh] : null;
        dome.material.color.set(tint || '#ffffff');
      }
      if (stars?.material) {
        stars.visible = horrorOn ? true : (spec.stars ?? 1) > 0.01;
        stars.material.opacity = horrorOn ? 1 : (spec.stars ?? 1);
      }
    }

    if (horrorOn || !f || f.F.basement) {
      baseSun = light?.sun?.intensity ?? 1;
      if (flashEl) flashEl.style.opacity = '0';
      return;
    }

    // 실외(옥상)는 날씨 조명 영향을 온전히, 실내는 창밖 빛 감쇠만 부드럽게
    const roof = !!f.F.roof;
    const k = roof ? 1.0 : 0.45;
    if (light?.sun) {
      light.sun.intensity *= 1 + (spec.sun - 1) * k;
      baseSun = light.sun.intensity;
    }
    if (light?.hemi) {
      light.hemi.intensity *= 1 + (spec.hemi - 1) * k;
    }
    if (scene.environment) {
      scene.environmentIntensity *= 1 + (spec.env - 1) * k;
    }

    // 비/눈/흐림 대기 안개 & 하늘 배경색 조화
    if (spec.fog > 0 && spec.fogColor?.[curPh]) {
      fogCol.set(spec.fogColor[curPh]);
      if (scene.background?.isColor) {
        scene.background.lerp(fogCol, Math.min(0.85, spec.fog * 0.9));
      }
      if (scene.fog) {
        const wNear = roof ? 14 : 26;
        const wFar = (roof ? 128 : 155) / (0.65 + spec.fog * 0.72);
        if (scene.fog.far > 300) {
          scene.fog.color.copy(fogCol);
          scene.fog.near = wNear;
          scene.fog.far = wFar;
        } else {
          scene.fog.color.lerp(fogCol, Math.min(0.82, spec.fog * 0.85));
          scene.fog.near = Math.min(scene.fog.near, wNear);
          scene.fog.far = Math.min(scene.fog.far, wFar);
        }
      }
    }

    // 빗줄기·눈송이 색감을 낮/노을/밤에 맞춤
    if (spec.rain) {
      const col = curPh === 'night' ? '#8eaed4' : curPh === 'dusk' ? '#c8b8c4' : '#d2e2f2';
      rainMat.color.set(col);
      rainMat.opacity = spec.thunder ? (curPh === 'night' ? 0.44 : 0.50) : (curPh === 'night' ? 0.34 : 0.42);
    } else if (spec.snow) {
      if (!snowTex) snowTex = makeSpriteTex('snow');
      flakeMat.map = snowTex;
      flakeMat.size = coarse ? 0.17 : 0.15;
      flakeMat.opacity = curPh === 'night' ? 0.86 : 0.92;
      flakeMat.color.set(curPh === 'dusk' ? '#ffece6' : '#ffffff');
      flakeMat.needsUpdate = true;
    } else if (spec.petal) {
      if (!petalTex) petalTex = makeSpriteTex('petal');
      flakeMat.map = petalTex;
      flakeMat.size = coarse ? 0.21 : 0.18;
      flakeMat.opacity = curPh === 'night' ? 0.80 : 0.94;
      flakeMat.color.set(curPh === 'night' ? '#e8c4d4' : '#ffffff');
      flakeMat.needsUpdate = true;
    }
  }

  function floor(flObj) {
    curFl = flObj;
    indoorBoxes = computeIndoorBoxes(flObj);
    if (indoorBoxes && indoorBoxes.length) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const b of indoorBoxes) {
        if (b[0] < x0) x0 = b[0];
        if (b[2] > x1) x1 = b[2];
        if (b[1] < z0) z0 = b[1];
        if (b[3] > z1) z1 = b[3];
      }
      outerBounds = { x0, x1, z0, z1 };
    }
    resetParticles();
  }

  function setMode(nextMode) {
    const valid = nextMode === 'auto' || !!WEATHERS[nextMode];
    mode = valid ? nextMode : 'auto';
    const nextId = mode === 'auto' ? autoWeather(clock()) : mode;
    const changed = nextId !== curId;
    curId = nextId;
    if (changed) {
      boltAge = 99;
      thunderDelay = -1;
      resetParticles();
    }
    return changed;
  }

  function tickAuto() {
    if (mode !== 'auto') return false;
    const nextId = autoWeather(clock());
    if (nextId === curId) return false;
    curId = nextId;
    boltAge = 99;
    thunderDelay = -1;
    resetParticles();
    return true;
  }

  function update(dt) {
    const f = curFl || getFl?.();
    const horrorOn = !!isHorror?.() || curPh === 'horror';
    const active = !!f && !f.F.basement && !horrorOn;
    const spec = WEATHERS[curId] || WEATHERS.clear;

    updateAudio(dt, active);

    if (!active || (!spec.rain && !spec.snow && !spec.petal)) {
      rainMesh.visible = false;
      flakeMesh.visible = false;
      if (flashEl && boltAge < 5) {
        flashEl.style.opacity = '0';
        boltAge = 99;
      }
      return;
    }

    time += dt;
    const isRoof = !!f.F.roof;
    const yMin = isRoof ? -0.1 : -0.8;
    const cx = camera ? camera.position.x : 0;
    const cz = camera ? camera.position.z : 0;
    const maxD = isRoof ? 27 : 34;

    if (spec.rain) {
      rainMesh.visible = true;
      flakeMesh.visible = false;
      const storm = !!spec.thunder;
      const gust = storm ? Math.sin(time * 0.9) * 1.1 : Math.sin(time * 0.5) * 0.35;
      const vx = (storm ? -4.2 : -1.35) + gust;
      const vz = (storm ? -2.2 : -0.75) + gust * 0.45;
      const invLen = storm ? 0.036 : 0.032;

      for (let i = 0; i < RAIN_N; i++) {
        const k = i * 5;
        let x = rainData[k] + vx * dt;
        let y = rainData[k + 1] + rainData[k + 3] * dt;
        let z = rainData[k + 2] + vz * dt;
        if (y < yMin || Math.abs(x - cx) > maxD || Math.abs(z - cz) > maxD || isIndoor(x, z)) {
          spawnRain(i, false, storm);
          x = rainData[k];
          y = rainData[k + 1];
          z = rainData[k + 2];
        } else {
          rainData[k] = x;
          rainData[k + 1] = y;
          rainData[k + 2] = z;
        }
        const len = rainData[k + 4];
        const s = i * 6;
        rainPos[s] = x;
        rainPos[s + 1] = y;
        rainPos[s + 2] = z;
        rainPos[s + 3] = x - vx * invLen * len;
        rainPos[s + 4] = y + len;
        rainPos[s + 5] = z - vz * invLen * len;
      }
      rainAttr.needsUpdate = true;

      // 폭풍우 번개 & 천둥
      if (storm) {
        nextBolt -= dt;
        if (nextBolt <= 0) {
          boltAge = 0;
          thunderDelay = 0.55 + Math.random() * 0.85;
          nextBolt = 11 + Math.random() * 14;
        }
        if (boltAge < 1.2) {
          boltAge += dt;
          // 짧은 이중 섬광
          const p1 = boltAge < 0.09 ? 1 - boltAge / 0.09 : 0;
          const p2 = boltAge > 0.14 && boltAge < 0.42 ? Math.exp(-(boltAge - 0.14) * 9.5) * 0.72 : 0;
          const fPow = Math.max(p1, p2);
          if (light?.sun) light.sun.intensity = baseSun + fPow * (isRoof ? 2.6 : 1.15);
          const el = ensureFlashEl();
          if (el) {
            const outNow = me?.pos ? !isIndoor(me.pos.x, me.pos.z) : isRoof;
            el.style.opacity = fPow > 0.01 ? (fPow * (outNow ? 0.24 : 0.09)).toFixed(3) : '0';
          }
        } else if (light?.sun && Math.abs(light.sun.intensity - baseSun) > 0.01) {
          light.sun.intensity = baseSun;
          if (flashEl) flashEl.style.opacity = '0';
        }
        if (thunderDelay > 0) {
          thunderDelay -= dt;
          if (thunderDelay <= 0) {
            const outNow = me?.pos ? !isIndoor(me.pos.x, me.pos.z) : isRoof;
            playThunder(outNow);
          }
        }
      }
    } else {
      rainMesh.visible = false;
      flakeMesh.visible = true;
      const isPetal = !!spec.petal;
      if (isPetal) {
        if (!petalTex) petalTex = makeSpriteTex('petal');
        if (flakeMat.map !== petalTex) { flakeMat.map = petalTex; flakeMat.needsUpdate = true; }
      } else {
        if (!snowTex) snowTex = makeSpriteTex('snow');
        if (flakeMat.map !== snowTex) { flakeMat.map = snowTex; flakeMat.needsUpdate = true; }
      }
      const baseVx = isPetal ? -1.15 : -0.35;
      const baseVz = isPetal ? -0.58 : -0.18;
      const freq = isPetal ? 2.15 : 1.35;

      for (let i = 0; i < FLAKE_N; i++) {
        const k = i * 6;
        const ph = flakeData[k + 4];
        const amp = flakeData[k + 5];
        const swayX = Math.sin(time * freq + ph) * amp;
        const swayZ = Math.cos(time * (freq * 0.82) + ph * 1.3) * amp * 0.7;
        let x = flakeData[k] + (baseVx + swayX) * dt;
        let y = flakeData[k + 1] + flakeData[k + 3] * dt;
        let z = flakeData[k + 2] + (baseVz + swayZ) * dt;
        if (y < yMin || Math.abs(x - cx) > maxD || Math.abs(z - cz) > maxD || isIndoor(x, z)) {
          spawnFlake(i, false, isPetal);
          x = flakeData[k];
          y = flakeData[k + 1];
          z = flakeData[k + 2];
        } else {
          flakeData[k] = x;
          flakeData[k + 1] = y;
          flakeData[k + 2] = z;
        }
        const s = i * 3;
        flakePos[s] = x;
        flakePos[s + 1] = y;
        flakePos[s + 2] = z;
      }
      flakeAttr.needsUpdate = true;
    }
  }

  function dispose() {
    scene.remove(rainMesh, flakeMesh);
    rainGeo.dispose();
    rainMat.dispose();
    flakeGeo.dispose();
    flakeMat.dispose();
    snowTex?.dispose();
    petalTex?.dispose();
    if (ambNode) {
      try { ambNode.src.stop(); ambNode.src.disconnect(); ambNode.lp.disconnect(); ambNode.gain.disconnect(); } catch {}
      ambNode = null;
    }
    if (flashEl) flashEl.style.opacity = '0';
  }

  return {
    setMode,
    tickAuto,
    floor,
    dress,
    update,
    dispose,
    get mode() { return mode; },
    get current() { return curId; },
    get spec() { return WEATHERS[curId] || WEATHERS.clear; },
    get label() { return (WEATHERS[curId] || WEATHERS.clear).name; },
    get icon() { return (WEATHERS[curId] || WEATHERS.clear).ic; },
  };
}
