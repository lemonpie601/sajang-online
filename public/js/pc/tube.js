// 유튜브 창: 혼자 보는 것이라 벽의 TV 와 이어지지 않고, 아무에게도 알리지 않는다. 재생기는 유튜브의 것을 그대로 쓰고 위에 아무것도 겹치지 않는다(창이 늘 맨 위에 있다).
// 찾기는 TV 리모컨과 같은 서버 길을 쓰므로 하루에 찾을 수 있는 수도 TV 와 합쳐서 센다. 주소를 붙이면 세지 않는다.
// 본 영상과 담아 둔 영상은 이 브라우저의 사원증(store.pcTube)에만: { seen: [{v, k 제목, a 채널}], kept: [...] }
import { h } from '../ui.js';
import { icon } from '../icons.js';
import { store } from '../net.js';
import { newTab } from '../inapp.js';
import { HOST, NO, ready } from '../tv/watch.js';
import { TUBE, tubeId } from '../tv/core.js';

const SEEN = 12, KEPT = 40, ok = (l) => (Array.isArray(l) ? l : []).filter((x) => /^[\w-]{11}$/.test(x?.v || ''));
let canFind = null, last = null; // last: 마지막으로 찾은 말과 결과. 창을 닫았다 열어도 다시 찾지 않게
export default function tube({ G, sfx }, arg) {
  const card = store.card, mine = ok(store.get(card).pcTube?.seen), kept = ok(store.get(card).pcTube?.kept), save = () => store.set({ pcTube: { seen: mine, kept } }, card);
  let on = true, player = null, now = null, tab = last ? 'found' : kept.length ? 'kept' : 'seen', quiet = false;

  const q = h('input', { type: 'search', maxLength: 200, placeholder: '찾을 말이나 유튜브 주소', 'aria-label': '찾을 말이나 유튜브 주소', autocomplete: 'off', spellcheck: false, enterKeyHint: 'search', value: last?.q || '' }), go = h('button', { type: 'submit', className: 'main' }, icon('seek'), h('span', { textContent: '찾기' }));
  const err = h('p', { className: 'err', role: 'alert', hidden: true }), fail = (t) => { err.textContent = t || ''; err.hidden = !t; if (t) sfx('error'); };
  const stage = h('div', { className: 'ytStage' }), title = h('b'), who = h('small'), star = h('button', { type: 'button', onclick: () => keep(now) }), out = h('button', { type: 'button', onclick: () => { player?.pauseVideo?.(); newTab(`https://www.youtube.com/watch?v=${now.v}`); } }, icon('out'), h('span', { textContent: '유튜브에서 보기' }));
  const main = h('div', { className: 'ytMain', hidden: true }, stage, h('div', { className: 'ytInfo' }, h('p', {}, title, who), star, out));
  const tabs = h('div', { className: 'ytTabs', role: 'group', 'aria-label': '영상 목록' }), list = h('ul', { className: 'ytList' }), side = h('div', { className: 'ytSide' }, tabs, list);
  const el = h('div', { className: 'yt' }, h('form', { className: 'ytFind', onsubmit: (e) => { e.preventDefault(); find(); } }, q, go), err, h('div', { className: 'ytBody' }, main, side));

  /* 목록 */
  const TABS = [['found', '찾은 영상'], ['kept', '담아 둔 영상'], ['seen', '본 영상']], of = (k) => (k === 'found' ? last?.list || [] : k === 'kept' ? kept : mine);
  function fill() {
    tabs.replaceChildren(...TABS.filter(([k]) => k !== 'found' || last).map(([k, name]) => h('button', { type: 'button', 'aria-pressed': String(k === tab), onclick: () => { tab = k; sfx('ui_click'); fill(); } }, name)));
    const l = of(tab), empty = tab === 'found' ? '찾은 영상이 없어요. 다른 말로 찾아보세요.' : tab === 'kept' ? '영상을 보다가 담아 두기를 누르면 여기 모여요.' : '위 칸에 노래나 영상 제목을 쓰고 찾아보세요. 유튜브 주소를 붙여도 돼요.';
    list.replaceChildren(...(l.length ? l.map((x) => h('li', { className: x.v === now?.v ? 'on' : '' }, h('button', { type: 'button', onclick: () => { sfx('ui_click'); play(x); } }, h('img', { src: `https://i.ytimg.com/vi/${x.v}/mqdefault.jpg`, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }), h('span', {}, h('b', { textContent: x.k || '유튜브 영상' }), h('small', { textContent: x.a || '' }))))) : [h('li', { className: 'note', textContent: empty })]));
  }
  function keep(x) { const i = kept.findIndex((y) => y.v === x.v); if (i >= 0) kept.splice(i, 1); else { kept.unshift({ v: x.v, k: x.k, a: x.a }); kept.length = Math.min(kept.length, KEPT); } sfx(i >= 0 ? 'ui_click' : 'stamp'); save(); info(); if (tab === 'kept') fill(); }
  function info() { title.textContent = now.k || '유튜브 영상'; who.textContent = now.a || ''; const has = kept.some((y) => y.v === now.v); star.replaceChildren(icon(has ? 'check' : 'star'), h('span', { textContent: has ? '담아 뒀어요' : '담아 두기' })); star.setAttribute('aria-pressed', String(has)); }

  async function find() {
    const s = q.value.trim(), id = tubeId(s); fail(''); if (id) { q.value = ''; return play({ v: id, k: '', a: '' }); } if (/^https?:|youtu\.?be/i.test(s)) return fail('유튜브 영상의 주소를 그대로 붙여 주세요. 공유 단추를 누르면 복사할 수 있어요.');
    if (Array.from(s).length < 2) return fail('두 글자 넘게 적어 주세요.'); if (canFind === false) return fail('지금은 주소를 붙여서만 볼 수 있어요.'); if (last?.q === s) { tab = 'found'; return fill(); }
    go.disabled = true; list.replaceChildren(h('li', { className: 'note', textContent: '찾는 중이에요' }));
    try { const { list: l } = await G.net.api(`/api/tube/find?q=${encodeURIComponent(s)}`); last = { q: s, list: ok(l) }; tab = 'found'; } catch (x) { if (on) fail(x.message); } if (!on) return; go.disabled = false; fill();
  }

  /* 재생 */
  // 영상이 나오는 동안 사옥의 음악과 소리는 낮추고 뒤의 3D 도 쉰다
  function hush(o) { if (o === quiet) return; quiet = o; G.pc.calm = o; G.audio.setVolume(o ? { music: 0, ambient: 0 } : { music: G.settings.music, ambient: G.settings.ambient }); }
  function seen() {
    try { const d = player.getVideoData?.(); if (d?.video_id === now.v && d.title) { now = { v: now.v, k: d.title.slice(0, 100), a: (d.author || '').slice(0, 60) }; info(); } } catch { /* 제목을 못 읽으면 그대로 둔다 */ }
    const i = mine.findIndex((y) => y.v === now.v); if (i >= 0) mine.splice(i, 1); mine.unshift({ ...now }); mine.length = Math.min(mine.length, SEEN); save(); if (tab === 'seen') fill();
  }
  function play(x) {
    now = { v: x.v, k: x.k, a: x.a }; main.hidden = false; el.classList.add('playing'); fail(''); info(); fill(); if (player?.loadVideoById) return player.loadVideoById(x.v); if (player) return; const spot = h('div'); stage.replaceChildren(spot); player = {};
    ready().then((YT) => {
      if (!on) return; const want = now.v; player = new YT.Player(spot, { host: HOST, width: '100%', height: '100%', videoId: want, playerVars: { autoplay: 1, playsinline: 1, rel: 0, origin: location.origin },
        events: { onReady() { if (on && now.v !== want) player.loadVideoById(now.v); else player.playVideo?.(); }, onStateChange(e) { if (!on) return; hush(e.data === 1 || e.data === 3); if (e.data === 1) seen(); }, onError(e) { hush(false); fail(NO[e.data] || '영상을 틀지 못했어요.'); } } });
    }).catch(() => { player = null; if (on) { main.hidden = true; el.classList.remove('playing'); fail('유튜브 재생기를 받지 못했어요. 광고나 추적을 막는 확장 프로그램이 있다면 잠깐 꺼 보세요.'); } });
  }

  const note = h('p', { className: 'note' }, `찾기는 하루에 ${TUBE.finds}번까지 할 수 있고 TV에서 찾은 것과 합쳐서 세요. 영상에는 `, h('a', { href: 'https://www.youtube.com/t/terms', onclick: (e) => { e.preventDefault(); newTab(e.currentTarget.href); } }, '유튜브 이용약관'), '과 ', h('a', { href: 'https://policies.google.com/privacy', onclick: (e) => { e.preventDefault(); newTab(e.currentTarget.href); } }, 'Google 개인정보처리방침'), '이 적용돼요.'); side.append(note); fill();
  if (canFind === null) { if (G.net.solo) canFind = false; else fetch('/api/config', { cache: 'no-store' }).then((r) => r.json()).then((c) => { canFind = !!c.tube; }).catch(() => {}); } if (arg?.v) play(arg);
  return { el, fixed: true, focus: () => q.focus({ preventScroll: true }), on: { rest() { try { player?.pauseVideo?.(); } catch { /* 아직 안 뜬 재생기 */ } hush(false); } }, close() { on = false; hush(false); try { player?.destroy?.(); } catch { /* 이미 없다 */ } player = null; stage.replaceChildren(); } };
}
