// 유튜브 같이 보기: 진짜 재생기는 벽이 아니라 이 창에서 나온다. 유튜브 규칙대로 재생기 위에는 아무것도 겹치지 않게 하고, 대화는 옆(폰은 아래)에 둔다.
// 모두가 같은 장면을 보도록 서버 시각으로 자리를 맞춘다. 창을 닫으면 재생기도 없앤다. 보는 동안 3D 는 쉰다.
import { TVS } from './core.js';
import { close, h, open as openWindow, use } from '../ui.js';
import { icon } from '../icons.js';
import { LIMITS, RANGES } from '../shared.js';
import { now as clock } from '../time.js';
import { newTab } from '../inapp.js';
export const HOST = 'https://www.youtube-nocookie.com', NO = { 2: '주소가 잘못된 영상이에요.', 5: '이 브라우저에서는 이 영상을 틀 수 없어요.', 100: '지워졌거나 비공개로 바뀐 영상이에요.', 101: '이 영상은 유튜브 밖에서 볼 수 없어요. 유튜브에서 보기로 열어 주세요.', 150: '이 영상은 유튜브 밖에서 볼 수 없어요. 유튜브에서 보기로 열어 주세요.', 153: '이 브라우저가 어디서 왔는지 알려 주지 않아서 유튜브가 막았어요.' };
const DRIFT = 2.5;
let api = null; // 재생기 부품은 처음 볼 때 한 번만 받는다
export function ready() {
  return (api ||= new Promise((ok, no) => {
    if (window.YT?.Player) return ok(window.YT); const t = setTimeout(() => no(new Error('늦음')), 15_000), was = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { was?.(); clearTimeout(t); ok(window.YT); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { clearTimeout(t); s.remove(); no(new Error('막힘')); }; document.head.append(s);
  }).catch((e) => { api = null; throw e; }));
}
const mmss = (s) => { s = Math.max(0, Math.floor(s)); const m = Math.floor(s / 60), p = (n) => String(n).padStart(2, '0'); return m >= 60 ? `${Math.floor(m / 60)}:${p(m % 60)}:${p(s % 60)}` : `${m}:${p(s % 60)}`; };

export function open(tv, G, id, bind) {
  use(G); const me = G.me.prof; let y = tv.shown(id).y, player = null, alive = true, first = true, told = false, over = false;
  const spot = h('div'), stage = h('div', { className: 'twStage' }, spot), title = h('b'), who = h('small'), hint = h('p', { className: 'twHint', role: 'status' }), at = h('span', { className: 'twAt' }), log = h('div', { className: 'twLog', role: 'log', 'aria-live': 'polite', 'aria-label': '대화' }, h('p', { className: 'note', textContent: '여기서 하는 말은 같은 층 사원에게 들려요.' }));
  const say = h('input', { type: 'text', maxLength: LIMITS.chat, placeholder: '같이 보면서 한마디', autocomplete: 'off', enterKeyHint: 'send', 'aria-label': '하고 싶은 말' }), sync = h('button', { type: 'button', onclick: () => { G.sfx?.('ui_click'); catchUp(true); } }, icon('flip'), '지금 장면으로'), out = h('button', { type: 'button', className: 'quiet', onclick: () => newTab(`https://www.youtube.com/watch?v=${y?.v}`) }, icon('out'), '유튜브에서 보기'), exit = h('button', { type: 'button', className: 'twExit', onclick: close }, icon('close'), '닫기');
  const line = (name, text, r, own) => { const end = log.scrollHeight - log.scrollTop - log.clientHeight < 40; log.append(h('p', { className: own ? 'me' : '' }, h('b', { textContent: name }), r && r !== 'floor' ? h('small', { textContent: RANGES[r] }) : null, h('span', { textContent: text }))); while (log.children.length > 120) log.children[1].remove(); if (end || own) log.scrollTop = log.scrollHeight; };
  const heard = (e) => { const m = e.detail, p = G.people.get(m.id); if (!p || G.hidden.has(m.id) || G.settings.chatOff?.includes(m.r)) return; line(p.prof.name, m.m, m.r); }; G.net.addEventListener('chat', heard);
  const box = h('div', { className: 'twBox' }, h('div', { className: 'twMain' }, stage, h('div', { className: 'twInfo' }, h('p', {}, title, who), h('div', { className: 'row' }, at, sync, out, exit)), hint), h('div', { className: 'twSide' }, log, h('form', { className: 'twSay', onsubmit: (e) => { e.preventDefault(); const m = say.value.trim().slice(0, LIMITS.chat); if (!m) return; say.value = ''; G.say(m, 'floor'); line(me.name, m, 'floor', true); } }, say, h('button', { type: 'submit', 'aria-label': '보내기' }, icon('send')))));

  const place = () => (clock() - y.at) / 1000, live = () => { try { return !!player?.getVideoData?.()?.isLive; } catch { return false; } };
  function names() { title.textContent = y.k || '유튜브 영상'; who.textContent = [y.a, y.name && `${y.name} 사원이 틀었어요`].filter(Boolean).join(', '); }
  const note = (t) => { hint.textContent = t || ''; };
  // 모두가 보는 자리로 옮긴다. 멈춰 두고 보는 사람은 건드리지 않고, 단추를 눌렀을 때만 다시 튼다
  function catchUp(go) { if (!player?.seekTo || !y || live()) return; const p = place(); if (Math.abs((player.getCurrentTime?.() || 0) - p) > DRIFT) player.seekTo(p, true); if (go) player.playVideo?.(); }
  function ended(t) { over = true; note(t); sync.disabled = true; }
  const hideCaptions = () => { try { player?.unloadModule?.('captions'); player?.unloadModule?.('cc'); player?.setOption?.('captions', 'track', {}); } catch {} };
  function start() {
    over = false; told = false; first = true; sync.disabled = false; names(); note(''); const v = y.v, p = Math.floor(place());
    if (y.n && p >= y.n) return ended('이 영상은 끝났어요. 리모컨으로 다음 영상을 틀 수 있어요.'); if (player?.loadVideoById) { player.loadVideoById({ videoId: v, startSeconds: Math.max(0, p) }); hideCaptions(); return; }
    ready().then((YT) => {
      if (!alive || player) return; player = new YT.Player(spot, { host: HOST, width: '100%', height: '100%', videoId: v, playerVars: { autoplay: 1, playsinline: 1, rel: 0, iv_load_policy: 3, cc_load_policy: 0, start: Math.max(0, p), origin: location.origin },
        events: { onReady() { if (!alive) return; hideCaptions(); if (y.v !== v) return start(); player.playVideo(); setTimeout(() => { if (alive && first && !over) note('영상 가운데의 재생 단추를 눌러 주세요. 지금 장면부터 이어져요.'); }, 2600); }, onApiChange: hideCaptions, onStateChange: (e) => moved(e.data), onError: (e) => { ended(NO[e.data] || '영상을 틀지 못했어요.'); } } });
    }).catch(() => { if (alive) ended('유튜브 재생기를 받지 못했어요. 광고나 추적을 막는 확장 프로그램이 있다면 잠깐 꺼 보세요.'); });
  }
  function moved(s) {
    if (s === 1) { hideCaptions(); if (first) { first = false; catchUp(); } note(''); if (!told && !y.n) { const d = Math.ceil(player.getDuration?.() || 0); if (d > 0 && !live()) { told = true; tv.length(id, y.v, Math.min(d, 43_200)); } } } else if (s === 0) ended('영상이 끝났어요. 리모컨으로 다음 영상을 틀 수 있어요.'); else if (s === 2) first = true; // 멈췄다가 다시 틀면 모두의 자리로
  }
  function tick() { if (!y) return; const n = tv.viewers(id), t = place(); at.textContent = `${over ? '' : `${mmss(t)}${y.n ? ` / ${mmss(y.n)}` : ''}, `}${n}명이 보는 중`; }
  // 벽 화면이 바뀌었다: 다른 영상이면 이어서 틀고, 다른 채널이면 멈춘다
  function changed(s) { const was = y?.v, wasAt = y?.at; if (s.on && s.c === 'tube' && s.y) { y = s.y; names(); if (y.v !== was || y.at !== wasAt) start(); return; } if (over) return; try { player?.pauseVideo?.(); } catch { /* 아직 안 뜬 재생기 */ } ended(s.on ? `${s.name || '다른'} 사원이 화면을 다른 채널로 바꿨어요.` : '화면이 꺼졌어요.'); }

  const still = G.still, hush = () => { G.audio.setVolume({ music: 0, ambient: 0 }); }; bind({ id, changed }); hush(); document.body.classList.add('watching');
  openWindow(`${TVS[id].name} TV, 같이 보기`, box, { kind: 'tw dark', close: () => {
    alive = false; clearInterval(timer); G.net.removeEventListener('chat', heard); try { player?.destroy?.(); } catch { /* 이미 없다 */ } stage.replaceChildren(); G.still = still; document.body.classList.remove('watching'); G.audio.setVolume({ music: G.settings.music, ambient: G.settings.ambient }); bind(null);
  } }); G.still = true; const timer = setInterval(tick, 1000); tick(); start();
}
