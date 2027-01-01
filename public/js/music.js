// 음악 플레이어 엔진 & 3D 블루투스 스피커 (멀티플레이어 실시간 공유 + 거리 기반 공간 음량)
import * as THREE from 'three';
import { store } from './net.js';
import { h, toast } from './ui.js';
import { icon } from './icons.js';
import { HOST, NO, ready } from './tv/watch.js';
import { now as clock } from './time.js';

export const OFFICE_TRACKS = [
  { k: 'bgm', v: 'lobby', t: '로비 라운지 재즈', a: '사장컴퍼니 로비 쿼텟' },
  { k: 'bgm', v: 'elevator', t: '엘리베이터 보사노바', a: '승강기 1·2호기 앙상블' },
  { k: 'bgm', v: 'roof', t: '옥상 정원 패드', a: '옥상 바람 프로젝트' },
  { k: 'bgm', v: 'night', t: '야근하는 밤 Lo-Fi', a: '자정 잔업 클럽' },
];

export const BT_COLORS = {
  b: ['아이스 블루', '#38bdf8'],
  w: ['실버 화이트', '#e2e8f0'],
  p: ['네온 핑크', '#f472b6'],
  g: ['에메랄드', '#34d399'],
  y: ['선셋 골드', '#fbbf24'],
};

const MAX_LIST = 50;
const MAX_PLYS = 12;
const NEAR_FULL = 2.2;  // 이 안에서는 최대 음량(m)
const MAX_HEAR = 16.0;  // 이 밖에서는 음량 0(m)
const DRIFT = 3.0;      // 동기화 허용 오차(초)
const YT_RE = /^[\w-]{11}$/;

const okTrack = (x) => {
  if (!x || typeof x !== 'object') return false;
  if (x.k === 'bgm') return OFFICE_TRACKS.some((o) => o.v === x.v);
  if (x.k === 'yt') return YT_RE.test(x.v || '');
  return false;
};

let shared = null;
function speakerAssets() {
  if (shared) return shared;
  shared = {
    geo: {
      base: new THREE.CylinderGeometry(0.088, 0.094, 0.024, 14),
      body: new THREE.CylinderGeometry(0.082, 0.085, 0.165, 14),
      top: new THREE.CylinderGeometry(0.084, 0.082, 0.02, 14),
      led: new THREE.TorusGeometry(0.068, 0.0085, 8, 20),
      wave: new THREE.RingGeometry(0.11, 0.135, 24),
    },
    mat: {
      base: new THREE.MeshLambertMaterial({ color: '#14151a', emissive: '#06070a' }),
      body: new THREE.MeshLambertMaterial({ color: '#2b2e37', emissive: '#0b0c10' }),
      top: new THREE.MeshLambertMaterial({ color: '#1b1d24', emissive: '#08090c' }),
    },
  };
  shared.geo.led.rotateX(Math.PI / 2);
  shared.geo.wave.rotateX(-Math.PI / 2);
  return shared;
}

function makeSpeakerRig(colorHex) {
  const { geo, mat } = speakerAssets();
  const root = new THREE.Group();
  root.visible = false;
  const base = new THREE.Mesh(geo.base, mat.base); base.position.y = 0.012;
  const body = new THREE.Mesh(geo.body, mat.body); body.position.y = 0.106;
  const top = new THREE.Mesh(geo.top, mat.top); top.position.y = 0.198;
  const ledMat = new THREE.MeshBasicMaterial({ color: colorHex });
  const led = new THREE.Mesh(geo.led, ledMat); led.position.y = 0.21;
  const waveMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide });
  const wave = new THREE.Mesh(geo.wave, waveMat); wave.position.y = 0.02;
  for (const m of [base, body, top, led, wave]) { m.frustumCulled = false; root.add(m); }
  return { root, led, ledMat, wave, waveMat, t: 0, noteT: 0 };
}

export function createMusic({ G, scene, camera, audio, net, me, people, hidden, marks, hud, space, enc, dec }) {
  const listeners = new Set();
  const emit = () => { for (const fn of listeners) try { fn(); } catch {} renderMini(); };

  const AUTO_KEY = 'sajang-bt-auto';
  let autoHear = true;
  try { if (localStorage.getItem(AUTO_KEY) === '0') autoHear = false; } catch {}
  const mutedIds = new Set();

  // 상태
  let track = OFFICE_TRACKS[0];
  let playing = false;
  let source = 'own'; // 'own' | 'join' | 'auto'
  let joinedId = null;
  let btMode = 'off'; // 'off' | 'place' | 'carry'
  let btColor = 'b';
  let vol = 0.35;
  let shuffle = false;
  let repeat = 'all'; // 'all' | 'one' | 'off'
  let activePlyId = 'default';
  let targetPlyId = 'default';
  let curSec = 0, durSec = 0;
  let lastYtErr = '';
  const ytGain = (g) => Math.round(Math.max(0, Math.min(1, g)) * 65);
  const isRemote = () => source === 'join' || source === 'auto';

  // 모든 활성 블루투스 스피커 (내 것 포함): id -> state
  const speakers = new Map();
  const rigs = new Map();

  // 숨은 지속형 YouTube 재생기 (폰을 닫고 걸어 다녀도 음악이 이어진다)
  let deckEl = null, player = null, ytLoading = false, ytReady = false, ytWant = null, ytHushed = false, bgmOwned = false;

  function ensureDeck() {
    if (deckEl) return deckEl;
    deckEl = h('div', { id: 'musicDeck', 'aria-hidden': 'true' });
    document.body.append(deckEl);
    return deckEl;
  }

  const cleanTrack = (t) => ({
    k: t.k, v: t.v,
    t: String(t.t || (t.k === 'bgm' ? '사옥 음악' : '유튜브 음악')).slice(0, 80),
    a: String(t.a || '').slice(0, 50),
    ...(t.d > 0 ? { d: Math.floor(t.d) } : {}),
  });

  function loadPlaylists() {
    const data = store.get();
    if (Array.isArray(data.musicPlys) && data.musicPlys.length) {
      const plys = data.musicPlys
        .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
        .slice(0, MAX_PLYS)
        .map((p) => ({
          id: p.id,
          name: p.name.trim().slice(0, 20) || '플레이리스트',
          tracks: Array.isArray(p.tracks) ? p.tracks.filter(okTrack).slice(0, MAX_LIST).map(cleanTrack) : [],
        }));
      if (plys.length) return plys;
    }
    // 기존 단일 보관함(musicList) 자동 이전
    const legacy = Array.isArray(data.musicList) ? data.musicList.filter(okTrack).slice(0, MAX_LIST).map(cleanTrack) : [];
    return [{ id: 'default', name: '기본 보관함', tracks: legacy }];
  }

  function savePlaylists(plys) {
    const safe = plys.slice(0, MAX_PLYS);
    if (!safe.some((p) => p.id === activePlyId)) activePlyId = safe[0]?.id || 'default';
    if (!safe.some((p) => p.id === targetPlyId)) targetPlyId = safe[0]?.id || 'default';
    store.set({ musicPlys: safe, musicList: safe[0]?.tracks || [] });
    emit();
  }

  function getPlaylist(id = targetPlyId) {
    const plys = loadPlaylists();
    return plys.find((p) => p.id === id) || plys[0];
  }

  function createPlaylist(name, initialTracks = []) {
    const plys = loadPlaylists();
    if (plys.length >= MAX_PLYS) return null;
    const cleanName = String(name || '').trim().slice(0, 20) || `플레이리스트 ${plys.length + 1}`;
    const id = 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const tracks = [];
    for (const t of initialTracks) {
      if (!okTrack(t) || tracks.length >= MAX_LIST) continue;
      if (!tracks.some((x) => x.k === t.k && x.v === t.v)) tracks.push(cleanTrack(t));
    }
    plys.push({ id, name: cleanName, tracks });
    targetPlyId = id;
    savePlaylists(plys);
    return id;
  }

  function renamePlaylist(id, name) {
    const cleanName = String(name || '').trim().slice(0, 20);
    if (!cleanName) return false;
    const plys = loadPlaylists();
    const p = plys.find((x) => x.id === id);
    if (!p) return false;
    p.name = cleanName;
    savePlaylists(plys);
    return true;
  }

  function deletePlaylist(id) {
    const plys = loadPlaylists();
    if (plys.length <= 1) return false;
    const nextPlys = plys.filter((x) => x.id !== id);
    if (nextPlys.length === plys.length) return false;
    savePlaylists(nextPlys);
    return true;
  }

  function loadList(plyId = targetPlyId) {
    return getPlaylist(plyId)?.tracks || [];
  }

  function addTrack(t, plyId = targetPlyId) {
    if (!okTrack(t)) return false;
    const plys = loadPlaylists();
    const p = plys.find((x) => x.id === plyId) || plys[0];
    if (p.tracks.some((x) => x.k === t.k && x.v === t.v)) return false;
    if (p.tracks.length >= MAX_LIST) return false;
    p.tracks.push(cleanTrack(t));
    savePlaylists(plys);
    return true;
  }

  function removeTrack(k, v, plyId = targetPlyId) {
    const plys = loadPlaylists();
    const p = plys.find((x) => x.id === plyId) || plys[0];
    p.tracks = p.tracks.filter((x) => !(x.k === k && x.v === v));
    savePlaylists(plys);
  }

  function moveTrack(plyId, index, delta) {
    const plys = loadPlaylists();
    const p = plys.find((x) => x.id === plyId) || plys[0];
    const to = index + delta;
    if (index < 0 || index >= p.tracks.length || to < 0 || to >= p.tracks.length) return false;
    const [item] = p.tracks.splice(index, 1);
    p.tracks.splice(to, 0, item);
    savePlaylists(plys);
    return true;
  }

  function hasTrack(t, plyId = targetPlyId) {
    if (!t) return false;
    return loadList(plyId).some((x) => x.k === t.k && x.v === t.v);
  }

  function setTargetPlaylist(id) {
    const plys = loadPlaylists();
    if (plys.some((p) => p.id === id)) { targetPlyId = id; emit(); }
  }

  function playPlaylist(plyId, startIndex = 0, { speakerMode = null } = {}) {
    const p = getPlaylist(plyId);
    if (!p || !p.tracks.length) return false;
    activePlyId = p.id;
    targetPlyId = p.id;
    const idx = Math.max(0, Math.min(p.tracks.length - 1, startIndex));
    if (speakerMode && ['place', 'carry'].includes(speakerMode)) {
      btMode = speakerMode;
      play(p.tracks[idx], 0);
      pushSpeaker(false);
      G.sfx?.('badge_ok');
      toast(`「${p.name}」을(를) 블루투스 스피커로 쭉 재생해요!`, 2600);
      emit();
      return true;
    }
    play(p.tracks[idx], 0);
    return true;
  }

  // 오디오 충돌 방지: 유튜브 음악 재생 시 사옥 기본 BGM을 일시 음소거
  function setYtHush(on) {
    if (on === ytHushed) return;
    ytHushed = on;
    if (on) {
      bgmOwned = false;
      audio.setVolume({ music: 0 });
    } else {
      audio.setVolume({ music: G.settings?.music ?? 0.6 });
      G.radio?.refresh?.();
    }
  }

  function stopYt() {
    ytWant = null;
    if (player && ytReady) {
      try { player.pauseVideo?.(); } catch {}
    }
    setYtHush(false);
  }

  function stopBgmOverride() {
    if (!bgmOwned) return;
    bgmOwned = false;
    audio.setVolume({ music: G.settings?.music ?? 0.6 });
    G.radio?.refresh?.();
  }

  function startYt(videoId, startSec = 0) {
    stopBgmOverride();
    lastYtErr = '';
    ytWant = { v: videoId, p: Math.max(0, startSec) };
    setYtHush(true);
    const initG = currentGain();
    if (player && ytReady) {
      try {
        player.setVolume?.(ytGain(initG));
        player.loadVideoById({ videoId, startSeconds: Math.max(0, Math.floor(startSec)) });
        return;
      } catch {}
    }
    if (ytLoading) return;
    ytLoading = true;
    const host = ensureDeck(), spot = h('div');
    host.replaceChildren(spot);
    ready().then((YT) => {
      ytLoading = false;
      if (!ytWant) return;
      const w = ytWant;
      player = new YT.Player(spot, {
        host: HOST, width: '200', height: '112', videoId: w.v,
        playerVars: { autoplay: 1, playsinline: 1, rel: 0, start: Math.max(0, Math.floor(w.p)), origin: location.origin },
        events: {
          onReady() {
            ytReady = true;
            player.setVolume?.(ytGain(currentGain()));
            if (ytWant && ytWant.v !== w.v) {
              player.loadVideoById({ videoId: ytWant.v, startSeconds: Math.max(0, Math.floor(ytWant.p)) });
            } else if (playing) {
              player.playVideo?.();
            }
          },
          onStateChange(e) {
            if (e.data === 1) {
              // 실제 제목 보완
              try {
                const d = player.getVideoData?.();
                if (d?.video_id === track?.v && d.title && source === 'own' && (!track.t || track.t === '유튜브 음악')) {
                  track = { ...track, t: d.title.slice(0, 80), a: (d.author || '').slice(0, 50) };
                  if (btMode !== 'off') pushSpeaker(true);
                }
              } catch {}
              emit();
            } else if (e.data === 0) {
              // 곡 종료
              if (source === 'own') onTrackEnded();
            }
          },
          onError(e) {
            lastYtErr = NO[e.data] || '이 곡은 재생할 수 없어요.';
            playing = false;
            setYtHush(false);
            toast(lastYtErr, 3600);
            emit();
          },
        },
      });
    }).catch(() => {
      ytLoading = false;
      playing = false;
      setYtHush(false);
      lastYtErr = '유튜브 재생기를 불러오지 못했어요.';
      toast(lastYtErr, 3600);
      emit();
    });
  }

  function startBgm(ch) {
    stopYt();
    audio.unlock?.();
    bgmOwned = true;
    audio.setMusic(ch);
    audio.setVolume({ music: (G.settings?.music ?? 0.6) * currentGain() });
  }

  function queueList() {
    const active = getPlaylist(activePlyId);
    if (active?.tracks.length) return active.tracks;
    const any = loadPlaylists().find((p) => p.tracks.length);
    return any ? any.tracks : OFFICE_TRACKS;
  }

  function onTrackEnded() {
    if (repeat === 'one' && track) return play(track, 0);
    const list = queueList();
    if (!list.length) { playing = false; setYtHush(false); emit(); return; }
    const idx = list.findIndex((x) => x.k === track?.k && x.v === track?.v);
    if (shuffle && list.length > 1) {
      let n;
      do { n = (Math.random() * list.length) | 0; } while (n === idx);
      return play(list[n], 0);
    }
    const nextIdx = idx + 1;
    if (nextIdx >= list.length) {
      if (repeat === 'all') return play(list[0], 0);
      playing = false; setYtHush(false); if (btMode !== 'off') pushSpeaker(true); emit();
      return;
    }
    play(list[nextIdx], 0);
  }

  /* ── 내 음악 재생 제어 ── */
  function play(t = track, startSec = 0) {
    if (!t || !okTrack(t)) return;
    if (isRemote()) { source = 'own'; joinedId = null; }
    track = { k: t.k, v: t.v, t: t.t || (t.k === 'bgm' ? '사옥 음악' : '유튜브 음악'), a: t.a || '' };
    playing = true;
    curSec = startSec;
    durSec = 0;
    if (track.k === 'bgm') startBgm(track.v);
    else startYt(track.v, startSec);
    if (btMode !== 'off') pushSpeaker(true);
    emit();
  }

  function togglePlay() {
    if (isRemote()) return leaveSpeaker();
    if (!track) return play(OFFICE_TRACKS[0], 0);
    if (playing) {
      playing = false;
      if (track.k === 'yt') {
        try { curSec = player?.getCurrentTime?.() || curSec; player?.pauseVideo?.(); } catch {}
        setYtHush(false);
      } else {
        stopBgmOverride();
      }
      if (btMode !== 'off') pushSpeaker(true);
      emit();
    } else {
      play(track, track.k === 'yt' ? curSec : 0);
    }
  }

  function stop() {
    source = 'own';
    joinedId = null;
    playing = false;
    curSec = 0;
    stopYt();
    stopBgmOverride();
    if (btMode !== 'off') setBluetooth('off');
    emit();
  }

  function next(stepDir = 1) {
    const list = queueList();
    if (!list.length) return;
    const idx = list.findIndex((x) => x.k === track?.k && x.v === track?.v);
    if (shuffle && list.length > 1) {
      let n;
      do { n = (Math.random() * list.length) | 0; } while (n === idx);
      return play(list[n], 0);
    }
    const ni = idx < 0 ? 0 : (idx + stepDir + list.length) % list.length;
    play(list[ni], 0);
  }

  function seek(sec) {
    if (source !== 'own' || track?.k !== 'yt' || !player || !ytReady) return;
    const s = Math.max(0, Math.min(durSec || 43200, sec));
    curSec = s;
    try { player.seekTo(s, true); } catch {}
    if (btMode !== 'off') pushSpeaker(true);
    emit();
  }

  function setVolume(v) {
    vol = Math.max(0, Math.min(1, Number(v)));
    applyAudioGain();
    emit();
  }

  function setColor(c) {
    if (!BT_COLORS[c]) return;
    btColor = c;
    if (btMode !== 'off') pushSpeaker(true);
    emit();
  }

  /* ── 블루투스 스피커 놓기 / 휴대 / 끄기 ── */
  function frontSpot() {
    const p = me.pos, fx = Math.sin(me.heading), fz = Math.cos(me.heading), S = space();
    if (!S) return [p.x + fx * 0.5, p.y, p.z + fz * 0.5, false];
    for (let d = 0.42; d < 1.25; d += 0.12) {
      const x = p.x + fx * d, z = p.z + fz * d, y = S.top(x, z, p.y + 1.35);
      if (y > p.y + 0.3) {
        if (S.ray(p.x, y + 0.08, p.z, x, y + 0.08, z) < 1) break;
        return [x + fx * 0.06, y, z + fz * 0.06, true];
      }
      if (S.ray(p.x, p.y + 0.5, p.z, x, p.y + 0.5, z) < 1) break;
    }
    const k = S.ray(p.x, p.y + 0.2, p.z, p.x + fx * 0.75, p.y + 0.2, p.z + fz * 0.75, 0.06);
    const d = Math.min(0.58, 0.75 * k - 0.06);
    const x = p.x + fx * Math.max(0.15, d), z = p.z + fz * Math.max(0.15, d);
    return [x, S.ground(x, z, p.y), z, false];
  }

  function pushSpeaker(keepPos = false) {
    if (!me.prof) return;
    if (btMode === 'off') {
      speakers.delete(me.id);
      dropRig(me.id);
      if (!net.solo) net.send({ t: 'spk', off: 1 });
      return;
    }
    if (!track) track = OFFICE_TRACKS[0];
    let posSec = curSec;
    if (track.k === 'yt' && player && ytReady) {
      try { posSec = player.getCurrentTime?.() || curSec; } catch {}
    }
    const prev = speakers.get(me.id);
    let x = enc(me.pos.x), y = enc(me.pos.z), z = Math.round(me.pos.y * 100), f = me.f;
    if (btMode === 'place') {
      if (keepPos && prev?.m === 'place') { x = prev.x; y = prev.y; z = prev.z; f = prev.f; }
      else {
        const s = frontSpot();
        x = enc(s[0]); y = enc(s[2]); z = Math.round(s[1] * 100);
      }
    }
    const state = {
      id: me.id, name: me.prof.name, f, m: btMode, x, y, z,
      k: track.k, v: track.v, t: track.t, a: track.a, c: btColor,
      on: playing ? 1 : 0, p: Math.round(posSec * 10) / 10, at: clock(),
    };
    speakers.set(me.id, state);
    if (!net.solo) {
      net.send({
        t: 'spk', m: btMode, x, y, z, keep: keepPos ? 1 : 0,
        k: track.k, v: track.v, ti: track.t, ar: track.a, c: btColor,
        on: playing ? 1 : 0, p: state.p,
      });
    }
  }

  function setBluetooth(mode) {
    if (!['off', 'place', 'carry'].includes(mode)) return;
    if (isRemote() && mode !== 'off') { source = 'own'; joinedId = null; }
    btMode = mode;
    if (mode === 'off') {
      pushSpeaker(false);
      toast('블루투스 스피커를 껐어요. 이어폰으로 전환합니다.', 2200);
    } else {
      if (!playing) play(track || OFFICE_TRACKS[0], curSec);
      else pushSpeaker(false);
      G.sfx?.('badge_ok');
      toast(mode === 'place' ? '블루투스 스피커를 앞에 놓았어요!' : '블루투스 스피커를 휴대 모드로 켰어요!', 2400);
    }
    applyAudioGain();
    emit();
  }

  function setAutoHear(on) {
    autoHear = !!on;
    try { localStorage.setItem(AUTO_KEY, autoHear ? '1' : '0'); } catch {}
    if (!autoHear && source === 'auto') releaseAuto();
    if (autoHear) mutedIds.clear();
    emit();
  }

  /* ── 다른 사원의 블루투스 스피커 연결해서 같이 듣기 / 자동 듣기 ── */
  function joinSpeaker(id) {
    const s = speakers.get(id);
    if (!s || id === me.id) return;
    mutedIds.delete(id);
    if (btMode !== 'off') { btMode = 'off'; pushSpeaker(false); }
    source = 'join';
    joinedId = id;
    syncJoined(s, true);
    G.sfx?.('badge_ok');
    toast(`${s.name} 사원의 블루투스 스피커에 연결했어요!`, 2600);
    emit();
  }

  function releaseAuto() {
    if (source !== 'auto') return;
    source = 'own';
    joinedId = null;
    playing = false;
    stopYt();
    stopBgmOverride();
    emit();
  }

  function leaveSpeaker(quiet = false) {
    if (!isRemote()) return;
    const prevId = joinedId;
    const prevName = speakers.get(prevId)?.name;
    const wasAuto = source === 'auto';
    if (!quiet && prevId) mutedIds.add(prevId);
    source = 'own';
    joinedId = null;
    playing = false;
    stopYt();
    stopBgmOverride();
    if (!quiet) {
      G.sfx?.('ui_click');
      toast(wasAuto && prevName ? `${prevName} 사원의 스피커를 음소거했어요.` : '블루투스 스피커 연결을 끊었어요.', 2200);
    }
    emit();
  }

  function syncJoined(s, force = false) {
    if (!s || !isRemote() || joinedId !== s.id) return;
    const sameTrack = track && track.k === s.k && track.v === s.v;
    track = { k: s.k, v: s.v, t: s.t, a: s.a };
    playing = !!s.on;
    if (!s.on) {
      if (source === 'auto') return releaseAuto();
      if (s.k === 'yt') { try { player?.pauseVideo?.(); } catch {} setYtHush(false); }
      else stopBgmOverride();
      emit();
      return;
    }
    if (s.k === 'bgm') {
      startBgm(s.v);
    } else {
      const elapsed = Math.max(0, (clock() - (s.at || clock())) / 1000);
      const wantSec = (s.p || 0) + elapsed;
      if (!sameTrack || force) {
        startYt(s.v, wantSec);
      } else if (player && ytReady) {
        try {
          const cur = player.getCurrentTime?.() || 0;
          if (Math.abs(cur - wantSec) > DRIFT) player.seekTo(wantSec, true);
          player.playVideo?.();
          setYtHush(true);
        } catch {}
      }
    }
    lastGain = -1;
    applyAudioGain();
    emit();
  }

  // 가까이 있는 재생 중인 블루투스 스피커를 자동으로 듣는다
  function scanNearby() {
    if (!me.prof || G.pc?.calm) { if (source === 'auto') releaseAuto(); return; }
    if (source === 'join') return;
    if (source === 'own' && (playing || btMode !== 'off')) return;
    if (!autoHear) { if (source === 'auto') releaseAuto(); return; }

    let best = null, bestDist = MAX_HEAR;
    let curDist = Infinity;
    for (const [id, s] of speakers) {
      if (id === me.id || !s.on || s.f !== me.f || hidden.has(id) || mutedIds.has(id)) continue;
      const p = speakerPos(s);
      if (!p) continue;
      const d = Math.hypot(p.x - camera.position.x, p.z - camera.position.z);
      if (id === joinedId) curDist = d;
      if (d < bestDist) { bestDist = d; best = s; }
    }

    if (source === 'auto') {
      const cur = speakers.get(joinedId);
      if (!cur || !cur.on || cur.f !== me.f || hidden.has(joinedId) || mutedIds.has(joinedId) || curDist > MAX_HEAR + 0.8) {
        if (best) { joinedId = best.id; syncJoined(best, true); }
        else releaseAuto();
        return;
      }
      if (best && best.id !== joinedId && bestDist + 1.5 < curDist) {
        joinedId = best.id;
        syncJoined(best, true);
      }
      return;
    }

    if (best) {
      source = 'auto';
      joinedId = best.id;
      syncJoined(best, true);
    }
  }

  /* ── 스피커 3D 위치 및 거리 계산 ── */
  const P = new THREE.Vector3();
  function speakerPos(s, out = P, nowMs = performance.now()) {
    if (s.m === 'carry') {
      const owner = s.id === me.id ? me : people.get(s.id);
      if (!owner) return null;
      const h = owner.heading ?? 0;
      const rx = -Math.cos(h), rz = Math.sin(h);
      const bob = owner.move ? Math.sin(nowMs * 0.008) * 0.03 : Math.sin(nowMs * 0.0025) * 0.015;
      out.set(owner.pos.x + rx * 0.42, owner.pos.y + 0.58 + bob, owner.pos.z + rz * 0.42);
      return out;
    }
    out.set(dec(s.x), (s.z || 0) / 100, dec(s.y));
    return out;
  }

  function attenuationFor(s) {
    if (!s) return 1;
    if (s.f !== me.f) return 0;
    const p = speakerPos(s);
    if (!p) return 0;
    const d = Math.hypot(p.x - camera.position.x, p.z - camera.position.z);
    if (d <= NEAR_FULL) return 1;
    if (d >= MAX_HEAR) return 0;
    const u = 1 - (d - NEAR_FULL) / (MAX_HEAR - NEAR_FULL);
    return u * u;
  }

  function currentGain() {
    let att = 1;
    if (isRemote()) att = attenuationFor(speakers.get(joinedId));
    else if (btMode === 'place') att = attenuationFor(speakers.get(me.id));
    return Math.max(0, Math.min(1, vol * att));
  }

  let lastGain = -1;
  function applyAudioGain() {
    if (!playing) return;
    const g = currentGain();
    if (Math.abs(g - lastGain) < 0.015) return;
    lastGain = g;
    if (track?.k === 'yt' && player && ytReady) {
      try { player.setVolume?.(ytGain(g)); } catch {}
    } else if (track?.k === 'bgm' && bgmOwned) {
      audio.setVolume({ music: (G.settings?.music ?? 0.6) * g });
    }
  }

  function dropRig(id) {
    const r = rigs.get(id);
    if (!r) return;
    r.root.parent?.remove(r.root);
    r.ledMat.dispose();
    r.waveMat.dispose();
    rigs.delete(id);
  }

  /* ── 매 프레임 3D 스피커 렌더 + 공간 음량 갱신 ── */
  let tickAcc = 0;
  function update(dt) {
    tickAcc += dt;
    if (speakers.size || rigs.size) {
      const nowMs = performance.now();
      const mine = speakers.get(me.id);
      if (mine && mine.m === 'carry' && mine.f !== me.f) { mine.f = me.f; }

      for (const [id, s] of speakers) {
        if (id !== me.id && hidden.has(id)) {
          const r = rigs.get(id);
          if (r) r.root.visible = false;
          continue;
        }
        const sameFloor = s.f === me.f;
        const pos = sameFloor ? speakerPos(s, P, nowMs) : null;
        if (!pos) {
          const r = rigs.get(id);
          if (r) r.root.visible = false;
          continue;
        }
        let r = rigs.get(id);
        const hex = BT_COLORS[s.c]?.[1] || BT_COLORS.b[1];
        if (!r) {
          r = makeSpeakerRig(hex);
          r.hex = hex;
          scene?.add(r.root);
          rigs.set(id, r);
        } else {
          if (scene && r.root.parent !== scene) scene.add(r.root);
          if (r.hex !== hex) { r.hex = hex; r.ledMat.color.set(hex); r.waveMat.color.set(hex); }
        }
        r.root.visible = true;
        r.root.position.copy(pos);
        r.t += dt;
        if (s.on) {
          const pulse = 0.72 + Math.sin(r.t * 6.5) * 0.28;
          r.led.scale.setScalar(0.96 + pulse * 0.08);
          const w = (r.t * 0.9) % 1;
          r.wave.visible = true;
          r.wave.scale.setScalar(1 + w * 2.6);
          r.waveMat.opacity = (1 - w) * 0.42;
          if ((r.noteT += dt) > 1.25) {
            r.noteT = 0;
            marks?.float?.(pos.x + (Math.random() - 0.5) * 0.12, pos.y + 0.28, pos.z + (Math.random() - 0.5) * 0.12, Math.random() < 0.5 ? '♪' : '♫');
          }
        } else {
          r.led.scale.setScalar(0.92);
          r.wave.visible = false;
        }
      }
      if (rigs.size > speakers.size) {
        for (const id of [...rigs.keys()]) if (!speakers.has(id)) dropRig(id);
      }
    }

    if (tickAcc >= 0.2) {
      tickAcc = 0;
      if (speakers.size || source === 'auto') scanNearby();
      if (playing) {
        lastGain = -1;
        applyAudioGain();
        if (track?.k === 'yt' && player && ytReady) {
          try {
            const c = player.getCurrentTime?.(), d = player.getDuration?.();
            if (Number.isFinite(c)) curSec = c;
            if (Number.isFinite(d) && d > 0) durSec = d;
          } catch {}
        }
      }
    }
  }

  /* ── 3D 이름표 & 상호작용 ── */
  function tags(tag) {
    if (!speakers.size) return;
    for (const [id, s] of speakers) {
      if (s.f !== me.f || (id !== me.id && hidden.has(id))) continue;
      const pos = speakerPos(s);
      if (!pos) continue;
      if (Math.hypot(pos.x - me.pos.x, pos.z - me.pos.z) > 9) continue;
      const prefix = s.on ? '♪ ' : '⏸ ';
      tag('spk:' + id, pos.x, pos.y + 0.4, pos.z, prefix + s.t, `${s.name}의 블루투스 스피커`, '', '');
    }
  }

  function find(put) {
    if (!speakers.size) return;
    for (const [id, s] of speakers) {
      if (s.f !== me.f || (id !== me.id && hidden.has(id))) continue;
      const pos = speakerPos(s);
      if (!pos) continue;
      if (id === me.id) {
        if (s.m !== 'place') continue;
        put(pos.x, pos.z, 1.5, { id: 'spk:cfg', y: pos.y + 0.25, label: '내 블루투스 스피커 조작', run: () => G.phone?.open('music', { tab: 'bt' }), w: -0.15 });
        put(pos.x, pos.z, 1.5, { id: 'spk:off', y: pos.y + 0.25, label: '블루투스 스피커 끄기', run: () => setBluetooth('off'), w: 0.2 });
      } else {
        const hearing = isRemote() && joinedId === id;
        const muted = mutedIds.has(id);
        put(pos.x, pos.z, 1.8, {
          id: 'spk:' + id, y: pos.y + 0.25,
          label: hearing ? `${s.name} 스피커 음소거` : muted ? `${s.name} 스피커 다시 듣기` : `${s.name} 스피커 같이 듣기`,
          run: () => (hearing ? leaveSpeaker() : joinSpeaker(id)),
          w: -0.2,
        });
      }
    }
  }

  /* ── HUD 초소형 미니 플레이어 (음악 재생 중 폰을 닫아도 표시) ── */
  const miniTitle = h('span', { className: 'mpTitle' });
  const miniBtn = h('button', { type: 'button', className: 'mpAct', 'aria-label': '재생/일시정지', onclick: (e) => { e.stopPropagation(); togglePlay(); } });
  const miniEl = h('div', { id: 'musicMini', hidden: true, onclick: () => G.phone?.open('music', { tab: isRemote() ? 'bt' : 'now' }) },
    h('i', { className: 'mpIc' }, icon('music')),
    miniTitle,
    miniBtn,
  );
  let leftEl = null;
  function mountMini() {
    leftEl ||= document.querySelector('.hLeft');
    if (leftEl && miniEl.parentNode !== leftEl) leftEl.append(miniEl);
  }
  function renderMini() {
    mountMini();
    const show = (playing || btMode !== 'off' || isRemote()) && Boolean(me.prof);
    miniEl.hidden = !show;
    if (!show) return;
    const prefix = source === 'auto' ? '주변 · ' : source === 'join' ? 'BT · ' : btMode !== 'off' ? '스피커 · ' : '';
    miniTitle.textContent = `${prefix}${track?.t || '음악'}`;
    miniEl.classList.toggle('playing', playing);
    miniBtn.replaceChildren(icon(isRemote() ? 'close' : playing ? 'minus' : 'film'));
    miniBtn.setAttribute('aria-label', isRemote() ? '스피커 음소거' : playing ? '일시정지' : '재생');
  }

  /* ── 네트워크 동기화 ── */
  net.on('welcome', (m) => {
    const myId = m.id || me.id;
    for (const id of [...speakers.keys()]) if (id !== myId) { speakers.delete(id); dropRig(id); }
    for (const s of m.spks || []) if (s?.id && s.id !== myId) speakers.set(s.id, s);
    if (btMode !== 'off') setTimeout(() => pushSpeaker(true), 0);
    emit();
  });
  net.on('spk', (m) => {
    if (m.off) {
      speakers.delete(m.id);
      dropRig(m.id);
      if (isRemote() && joinedId === m.id) leaveSpeaker(true);
      emit();
      return;
    }
    if (!m.s?.id) return;
    speakers.set(m.s.id, m.s);
    if (isRemote() && joinedId === m.s.id) syncJoined(m.s, false);
    emit();
  });
  net.on('leave', ({ id }) => {
    if (speakers.delete(id)) {
      dropRig(id);
      mutedIds.delete(id);
      if (isRemote() && joinedId === id) leaveSpeaker(true);
      emit();
    }
  });

  function nearbySpeakers() {
    const out = [];
    for (const [id, s] of speakers) {
      if (id !== me.id && hidden.has(id)) continue;
      const same = s.f === me.f;
      const p = same ? speakerPos(s) : null;
      const dist = p ? Math.hypot(p.x - me.pos.x, p.z - me.pos.z) : Infinity;
      out.push({ ...s, dist, mine: id === me.id, joined: isRemote() && joinedId === id, auto: source === 'auto' && joinedId === id, muted: mutedIds.has(id) });
    }
    return out.sort((a, b) => (a.mine ? -1 : b.mine ? 1 : a.dist - b.dist));
  }

  function reset() {
    source = 'own'; joinedId = null; playing = false; btMode = 'off'; curSec = 0; durSec = 0;
    mutedIds.clear();
    stopYt(); stopBgmOverride();
    for (const id of [...rigs.keys()]) dropRig(id);
    speakers.clear();
    miniEl.hidden = true;
    emit();
  }

  return {
    get state() {
      const plys = loadPlaylists();
      const activePly = plys.find((p) => p.id === activePlyId) || plys[0];
      const targetPly = plys.find((p) => p.id === targetPlyId) || plys[0];
      return {
        track, playing, source, joinedId, btMode, btColor, vol, shuffle, repeat, autoHear,
        activePlyId: activePly?.id || 'default',
        activePlyName: activePly?.name || '기본 보관함',
        targetPlyId: targetPly?.id || 'default',
        queue: queueList(),
        curSec, durSec, lastYtErr, speakers: nearbySpeakers(),
      };
    },
    get activeBgm() { return bgmOwned && playing && track?.k === 'bgm' ? track.v : null; },
    get hushed() { return ytHushed; },
    playlists: loadPlaylists, createPlaylist, renamePlaylist, deletePlaylist, setTargetPlaylist, playPlaylist,
    list: loadList, addTrack, removeTrack, moveTrack, hasTrack,
    play, togglePlay, stop, next, seek, setVolume, setColor, setAutoHear,
    setShuffle: (b) => { shuffle = !!b; emit(); },
    cycleRepeat: () => { repeat = repeat === 'all' ? 'one' : repeat === 'one' ? 'off' : 'all'; emit(); },
    setBluetooth, joinSpeaker, leaveSpeaker,
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    update, tags, find, reset,
  };
}
