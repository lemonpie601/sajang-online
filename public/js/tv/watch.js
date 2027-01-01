// 영상 크게 보기: 벽 TV에서 나오던 재생기(reel.js)를 이 창으로 옮겨 온다. 재생기 위에는 아무것도 겹치지 않고, 대화는 옆(폰은 아래)에 둔다.
// 창을 닫으면 재생기는 벽으로 돌아간다. 보는 동안 3D 는 쉰다.
import { TVS } from './core.js';
import { close, h, open as openWindow, use } from '../ui.js';
import { icon } from '../icons.js';
import { LIMITS, RANGES } from '../shared.js';
import { now as clock } from '../time.js';
import { newTab } from '../inapp.js';
import { HOST, NO, ready } from './reel.js';
export { HOST, NO, ready }; // 사내 컴퓨터의 유튜브 창도 같은 것을 쓴다
const mmss = (s) => { s = Math.max(0, Math.floor(s)); const m = Math.floor(s / 60), p = (n) => String(n).padStart(2, '0'); return m >= 60 ? `${Math.floor(m / 60)}:${p(m % 60)}:${p(s % 60)}` : `${m}:${p(s % 60)}`; };

export function open(tv, G, id, bind) {
  use(G); const me = G.me.prof; let y = tv.shown(id).y, over = false;
  const stage = h('div', { className: 'twStage' }), title = h('b'), who = h('small'), hint = h('p', { className: 'twHint', role: 'status' }), at = h('span', { className: 'twAt' }), log = h('div', { className: 'twLog', role: 'log', 'aria-live': 'polite', 'aria-label': '대화' }, h('p', { className: 'note', textContent: '여기서 하는 말은 같은 층 사원에게 들려요.' }));
  const say = h('input', { type: 'text', maxLength: LIMITS.chat, placeholder: '같이 보면서 한마디', autocomplete: 'off', enterKeyHint: 'send', 'aria-label': '하고 싶은 말' }), sync = h('button', { type: 'button', onclick: () => { G.sfx?.('ui_click'); reel.now(); } }, icon('flip'), '지금 장면으로'), out = h('button', { type: 'button', className: 'quiet', onclick: () => newTab(`https://www.youtube.com/watch?v=${y?.v}`) }, icon('out'), '유튜브에서 보기'), exit = h('button', { type: 'button', className: 'twExit', onclick: close }, icon('close'), '닫기');
  const line = (name, text, r, own) => { const end = log.scrollHeight - log.scrollTop - log.clientHeight < 40; log.append(h('p', { className: own ? 'me' : '' }, h('b', { textContent: name }), r && r !== 'floor' ? h('small', { textContent: RANGES[r] }) : null, h('span', { textContent: text }))); while (log.children.length > 120) log.children[1].remove(); if (end || own) log.scrollTop = log.scrollHeight; };
  const heard = (e) => { const m = e.detail, p = G.people.get(m.id); if (!p || G.hidden.has(m.id) || G.settings.chatOff?.includes(m.r)) return; line(p.prof.name, m.m, m.r); }; G.net.addEventListener('chat', heard);
  const box = h('div', { className: 'twBox' }, h('div', { className: 'twMain' }, stage, h('div', { className: 'twInfo' }, h('p', {}, title, who), h('div', { className: 'row' }, at, sync, out, exit)), hint), h('div', { className: 'twSide' }, log, h('form', { className: 'twSay', onsubmit: (e) => { e.preventDefault(); const m = say.value.trim().slice(0, LIMITS.chat); if (!m) return; say.value = ''; G.say(m, 'floor'); line(me.name, m, 'floor', true); } }, say, h('button', { type: 'submit', 'aria-label': '보내기' }, icon('send')))));

  const reel = tv.wall.reel, place = () => (clock() - y.at) / 1000;
  function names() { title.textContent = y.k || '유튜브 영상'; who.textContent = [y.a, y.name && `${y.name} 사원이 틀었어요`].filter(Boolean).join(', '); }
  const note = (t) => { hint.textContent = t || ''; };
  function ended(t) { over = true; note(t); sync.disabled = true; }
  function start() { over = false; sync.disabled = false; names(); note(''); reel.load(y); reel.run(true); heard2(reel.state, reel.why); }
  function heard2(s, why) { if (s === 'play') { over = false; sync.disabled = false; note(reel.hushed ? '화면을 한 번 누르면 소리가 나요.' : ''); } else if (s === 'end') ended('영상이 끝났어요. 리모컨으로 다음 영상을 틀 수 있어요.'); else if (s === 'fail') ended(why); else if (reel.stuck) note('영상 가운데의 재생 단추를 눌러 주세요. 지금 장면부터 이어져요.'); }
  function tick() { if (!y) return; const n = tv.viewers(id), t = place(); at.textContent = `${over ? '' : `${mmss(t)}${y.n ? ` / ${mmss(y.n)}` : ''}, `}${n}명이 보는 중`; }
  // 벽 화면이 바뀌었다: 다른 영상이면 이어서 틀고, 다른 채널이면 멈춘다
  function changed(s) { const was = y?.v, wasAt = y?.at; if (s.on && s.c === 'tube' && s.y) { y = s.y; names(); if (y.v !== was || y.at !== wasAt) start(); return; } if (over) return; reel.run(false); ended(s.on ? `${s.name || '다른'} 사원이 화면을 다른 채널로 바꿨어요.` : '화면이 꺼졌어요.'); }

  tv.wall.lend(true); const still = G.still, hush = () => { G.audio.setVolume({ music: 0, ambient: 0 }); }; bind({ id, changed }); hush(); document.body.classList.add('watching');
  openWindow(`${TVS[id].name} TV, 크게 보기`, box, { kind: 'tw dark', close: () => {
    clearInterval(timer); G.net.removeEventListener('chat', heard); G.still = still; document.body.classList.remove('watching'); G.audio.setVolume({ music: G.settings.music, ambient: G.settings.ambient }); bind(null); tv.wall.lend(false);
  } }); reel.home(stage); reel.hear(heard2); reel.volume(100 * Math.min(1, (G.settings.tv ?? 0.8) * (G.settings.master ?? 0.8) * 1.25), G.settings.tv === 0); G.still = true; const timer = setInterval(() => { tick(); reel.tick(); }, 1000); tick(); start();
}
