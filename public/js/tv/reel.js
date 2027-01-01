// 벽 TV(wall.js)가 쓰는 유튜브 재생기 하나. TV가 여러 대여도 재생기는 하나라서 소리가 겹치지 않는다.
// 모두가 같은 장면을 보도록 서버 시각으로 자리를 맞추고, 받느라 늦어진 만큼은 다음에 미리 앞으로 간다.
import { now as clock } from '../time.js';
import { HOST, NO, ready } from './watch.js';
export const BLOCKED = '유튜브 재생기를 받지 못했어요. 광고나 추적을 막는 확장 프로그램이 있다면 잠깐 꺼 보세요.';
const NEAR = 3, FAR = 10, GAP = 8000; // 이만큼(초) 어긋나면 빠르기로 따라잡고, 더 벌어지면 건너뛴다. 다시 건너뛰기까지(ms)

// length(v, n): 영상의 길이를 알게 되었다. 상태(state): wait 기다림, play 나오는 중, hold 본 사람이 멈춤, rest 우리가 멈춤, end 끝남, fail 못 틂(why)
export function createReel({ length }) {
  const el = document.createElement('div'); el.className = 'reel';
  let p = null, up = false, y = null, on = true, vol = 100, mute = false, hushed = false, tried = 0, state = 'wait', why = '', born = 0, fixed = -1e9, tries = 0, lead = 2, jumped = true, rate = 1, since = 0, stalls = 0, told = null, heard = () => {}, turn = 0;
  const go = (s, w = '') => { if (s === state && w === why) return; state = s; why = w; heard(s, w); };
  const place = () => (clock() - y.at) / 1000, done = () => !!y?.n && place() >= y.n, call = (f, ...a) => { try { return p?.[f]?.(...a); } catch { return undefined; } };
  const live = () => !!call('getVideoData')?.isLive, plain = () => { call('unloadModule', 'captions'); call('unloadModule', 'cc'); call('setOption', 'captions', 'track', {}); }; // 자막은 띄우지 않는다
  function sound() { if (!up) return; if (mute || hushed) return call('mute'); call('unMute'); call('setVolume', vol); }
  function pace(r) { if (r === rate) return; rate = r; call('setPlaybackRate', r); }
  // 받는 데 걸리는 만큼(lead) 앞에서 튼다. 막 고른 영상은 처음부터 본다
  function start() { born = performance.now(); fixed = -1e9; tries = 0; jumped = true; pace(1); if (done()) return go('end'); go('wait'); const d = place(), at = Math.max(0, Math.floor(d > 8 ? d + lead : d)); if (up) { call('loadVideoById', { videoId: y.v, startSeconds: at }); sound(); if (!on) call('pauseVideo'); return; } if (!p) make(at); }
  function make(at) {
    const my = ++turn, spot = document.createElement('div'); el.replaceChildren(spot); p = {};
    ready().then((YT) => {
      if (my !== turn || !y) return; const v = y.v;
      p = new YT.Player(spot, { host: HOST, width: '100%', height: '100%', videoId: v, playerVars: { autoplay: 1, playsinline: 1, rel: 0, controls: 0, disablekb: 1, iv_load_policy: 3, cc_load_policy: 0, start: at, origin: location.origin }, events: {
        onApiChange() { if (my === turn) plain(); },
        onReady() { if (my !== turn) return; up = true; plain(); born = performance.now(); const f = frame(); if (f) f.tabIndex = -1; if (y.v !== v) return start(); sound(); call(on ? 'playVideo' : 'pauseVideo'); },
        onStateChange: (e) => my === turn && moved(e.data), onAutoplayBlocked() { if (my === turn) hush(); }, onError(e) { if (my === turn) go('fail', NO[e.data] || '영상을 틀지 못했어요.'); },
      } });
    }).catch(() => { if (my === turn) { p = null; go('fail', BLOCKED); } });
  }
  const frame = () => el.querySelector('iframe');
  function moved(s) {
    if (s === 3 && since && !jumped) stalls++; if (s !== 1) since = 0; else since ||= performance.now();
    if (s === 1) { plain(); go('play'); if (told !== y.v && !y.n) { const d = Math.ceil(call('getDuration') || 0); if (d > 0 && !live()) { told = y.v; length(y.v, Math.min(d, 43_200)); } } catchUp(); } else if (s === 0) go('end'); else if (s === 2) go(on ? 'hold' : 'rest');
  }
  // 모두가 보는 자리에 맞춘다. 건너뛰면 영상을 다시 받느라 몇 초 멈추므로, 조금 늦으면 1.25배로 따라잡는다. 많이 늦었을 때만 건너뛰고, 그때 받느라 늦은 만큼을 배워 다음에는 그만큼 앞으로 간다.
  // 받는 중(3)에는 건드리지 않는다. 광고가 나오는 동안에는 옮겨지지 않으므로 몇 번 해 보고 안 되면 드물게만 다시 한다
  function catchUp(force) {
    if (!up || !y) return; if (live()) { jumped = false; return; } const s = call('getPlayerState'); if (!force && s === 3) return;
    const t = performance.now(), d = place(), now = call('getCurrentTime') || 0, late = d - now, far = Math.abs(late);
    if (jumped && s === 1) { jumped = false; if (far < FAR * 2) lead = Math.max(.5, Math.min(5, lead + late * .7)); }
    if (far < (rate === 1 ? NEAR : .5)) { tries = 0; return pace(1); }
    if (!force && far < FAR) { const ahead = (call('getVideoLoadedFraction') || 0) * (call('getDuration') || 0) - now; return pace(late < 0 ? .75 : ahead > (rate > 1 ? 2 : 6) ? 1.25 : 1); }
    if (!force && t - fixed < GAP * (tries > 3 ? 4 : 1)) return; pace(1); fixed = t; tries++; jumped = true; call('seekTo', d + lead, true);
  }
  // 브라우저가 소리 나는 영상을 막으면(아이폰 등) 소리 없이 먼저 튼다. 게임을 한 번 만지면 소리를 켜 보고, 그래도 막히면 그림만 이어 간다
  function hush() { hushed = true; call('mute'); call('playVideo'); born = performance.now(); heard(state, why); }
  function unlock() { if (!hushed || !up) return; hushed = false; sound(); call('playVideo'); setTimeout(() => { if (up && on && (state === 'hold' || (!mute && vol > 0 && call('isMuted') === true))) hush(); }, 900); heard(state, why); }
  function touched() { if (hushed && up && tried < 2) { tried++; unlock(); } }
  for (const t of ['pointerup', 'keydown']) addEventListener(t, touched, { capture: true, passive: true });
  return {
    el, get state() { return state; }, get why() { return why; }, get hushed() { return hushed; }, unlock, get video() { return y; }, get alive() { return !!p; }, frame,
    get stalls() { return stalls; }, get calm() { return since ? performance.now() - since : 0; }, // 나오다가 끊긴 횟수, 끊기지 않고 나온 시간(ms)
    hear(f) { heard = f || (() => {}); },
    load(n) { const same = y && y.v === n.v && y.at === n.at; y = n; if (!same || (!p && state !== 'fail' && state !== 'end')) { on = true; start(); } },
    // 우리가 멈추고 이어 트는 것. 이어 틀 때는 그 사이에 흘러간 만큼 뒤로 간다
    run(o) { if (o === on) return; on = o; if (!up || state === 'fail' || state === 'end') return; if (!o) return call('pauseVideo'); if (done()) return go('end'); catchUp(true); call('playVideo'); },
    volume(v, m) { v = Math.max(0, Math.min(100, Math.round(v))); if (v === vol && m === mute) return; vol = v; mute = m; sound(); },
    tick() { if (!up || !on || !y) return; if (state === 'play') catchUp(); else if (state === 'wait' && performance.now() - born > 7000 && [-1, 5].includes(call('getPlayerState'))) hush(); },
    kill() { turn++; try { p?.destroy?.(); } catch { /* 이미 없다 */ } p = null; up = hushed = false; y = null; state = 'wait'; why = ''; el.replaceChildren(); },
  };
}
