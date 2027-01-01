// TV 리모컨: 화면 앞에서 여는 창. 왼쪽은 지금 나오는 화면, 오른쪽은 채널 고르기, 사진 올리기, 전광판 쓰기, 유튜브 틀기 가운데 하나.
// 바꾸는 일은 모두 tv.js 를 거치고, 서버가 바꿨다고 알려 주면(changed) 다시 그린다.
import { CHANNELS, GROUPS, TV, TVS, tubeId } from './core.js';
import { close as closeWindow, h, open as openWindow, toast, use } from '../ui.js';
import { icon } from '../icons.js';
import { now as clock } from '../time.js';
import { newTab } from '../inapp.js';
import * as album from '../phone/photos.js';
import { load, ready } from '../records.js';
import { shrink } from '../phone/pics.js';
const REASONS = ['부적절한 사진이나 글', '욕설이나 괴롭힘', '남의 사진을 허락 없이 올림', '다른 사람 사칭'];
const btn = (ic, text, onclick, className = '') => h('button', { type: 'button', className, onclick }, ic && icon(ic), text);
const len = (s) => Array.from(s).length, ago = (at) => { const m = Math.floor((clock() - at) / 60000); return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : `${Math.floor(m / 1440)}일 전`; };
let tab = 'all', canFind = null; // 마지막에 본 묶음, 유튜브 검색이 되는 서버인가

export function open(tv, G, id, bind) {
  use(G); const me = G.me.prof, staff = me.rank === 'staff', mine = (by) => by === me.id; let over = null, page = null, alive = true, loop = 0, thumbs = [], urls = [];
  const sfx = (n = 'ui_click') => G.sfx?.(n), st = () => tv.shown(id);

  /* ── 지금 나오는 화면 ── */
  const cv = h('canvas', { width: 640, height: 360, role: 'img' }), off = h('p', { className: 'tvOff', textContent: '화면이 꺼져 있어요' }), now = h('b'), by = h('small'), own = h('div', { className: 'tvOwn' });
  const pow = btn('power', '', () => { sfx('switch'); tv.power(id); }, 'tvPow'), acts = h('div', { className: 'tvActs' }, ...(staff ? [btn('image', '내 사진 올리기', () => { sfx(); photos(); }, 'main'), btn('pen', '전광판 쓰기', () => { sfx(); led(); }), btn('film', '유튜브 틀기', () => { sfx(); tube(); })].filter(Boolean) : [h('p', { className: 'note', textContent: '사진과 글은 정식 사원만 올릴 수 있어요. 채널은 누구나 바꿀 수 있어요.' })]));
  const volPct = h('b', { textContent: tv.wallMuted ? '음소거' : `${Math.round(tv.wallVolume * 100)}%` });
  const volInput = h('input', {
    type: 'range', min: 0, max: 100, value: Math.round(tv.wallVolume * 100), 'aria-label': 'TV 음량',
    oninput: () => tv.setVolume(Number(volInput.value) / 100),
  });
  const volMute = h('button', { type: 'button', className: 'tvVolMute', 'aria-label': 'TV 음소거', onclick: () => tv.toggleMute() }, icon(tv.wallMuted ? 'eyeoff' : 'sound'));
  const unsubVol = tv.onVolume((v, m) => {
    volInput.value = String(Math.round(v * 100));
    volPct.textContent = m ? '음소거' : `${Math.round(v * 100)}%`;
    volMute.replaceChildren(icon(m ? 'eyeoff' : 'sound'));
    volMute.setAttribute('aria-pressed', String(m));
  });
  const volRow = h('div', { className: 'tvVolBox' }, volMute, volInput, volPct);
  const left = h('div', { className: 'tvLeft' }, h('div', { className: 'tvSet' }, cv, off), h('div', { className: 'tvNow' }, h('p', {}, now, by), pow), volRow, own, acts), right = h('div', { className: 'tvRight' });
  function status() {
    const s = st(), c = tv.what(id), auto = s.c === 'auto'; left.classList.toggle('off', !s.on); off.hidden = !!s.on; now.textContent = CHANNELS[auto ? c : s.c][0]; by.textContent = !s.on ? '' : auto ? '알아서 돌리는 중이에요' : s.name ? `${s.name} 사원이 틀었어요` : ''; pow.lastChild.textContent = s.on ? '끄기' : '켜기'; cv.setAttribute('aria-label', `지금 나오는 화면: ${now.textContent}`);
    const say = c === 'led' && s.m ? { k: 'led', by: s.mb, name: s.mn, t: '전광판 글' } : c === 'tube' && s.y ? { k: 'tube', by: s.y.by, name: s.y.name, t: '영상' } : null, l = [];
    if (s.on && c === 'tube' && s.y && !tv.over(s.y)) l.push(btn('sound', tv.wallId === id && !tv.wallMuted ? '벽 TV에서 보는 중' : '벽 TV로 보기', () => { sfx(); tv.allowWall(id); closeWindow(); }, 'main'));
    if (say) l.push(mine(say.by) ? btn('trash', `내 ${say.t} 내리기`, () => { sfx('paper'); tv.clear(id, say.k); }, 'quiet') : !G.net.solo && btn('flag', `${say.t} 신고`, () => report(say.by, say.name, `이 ${say.t}`, { tvs: id, tvk: say.k }), 'quiet')); own.replaceChildren(...l.filter(Boolean)); own.hidden = !l.length;
  }
  function draw() { if (!alive) return; const s = st(); if (s.on || over) tv.paint(cv, id, over || {}); off.hidden = !!(s.on || over); }

  /* ── 오른쪽 ── */
  function show(name, el, { back = home, on = null } = {}) { for (const u of urls) URL.revokeObjectURL(u); urls = []; over = null; thumbs = []; page = { name, on }; right.className = `tvRight is-${name}`; right.replaceChildren(...[].concat(el)); right.scrollTop = 0; if (back) right.querySelector('.tvBack button')?.focus({ preventScroll: true }); }
  const top = (title, back = home) => h('header', { className: 'tvBack' }, h('button', { type: 'button', 'aria-label': '뒤로', onclick: () => { sfx(); back(); } }, icon('back')), h('h3', { textContent: title }));

  // 채널 고르기
  function home() {
    const grid = h('ul', { className: 'tvGrid' }), tabs = h('div', { className: 'tvTabs', role: 'tablist', 'aria-label': '채널 묶음' }, ...Object.entries(GROUPS).map(([k, n]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === tab), textContent: n, onclick: (e) => { sfx(); tab = k; for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-selected', String(b === e.currentTarget)); fillGrid(); } })));
    function fillGrid() {
      thumbs = []; grid.replaceChildren(...Object.entries(CHANNELS).filter(([k, [, g]]) => (tab === 'all' || g === tab) && (k !== 'tube' || (st().y && !G.net.solo))).map(([k, [n, , d]]) => { const c = h('canvas', { width: 256, height: 144 }), b = h('button', { type: 'button', title: d, 'data-c': k, onclick: () => pick(k) }, k === 'auto' ? h('span', { className: 'tvAuto' }, icon('flip')) : c, h('span', { className: 'n' }, h('i', { textContent: String(tv.number(k)).padStart(2, '0') }), n)); if (k !== 'auto') thumbs.push({ c, k, done: false }); return h('li', {}, b); })); mark();
    }
    const mark = () => { const s = st(); for (const b of grid.querySelectorAll('button')) b.setAttribute('aria-pressed', String(!!s.on && b.dataset.c === s.c)); };
    const pick = (k) => { if (tv.tune(id, k)) sfx('switch'); }; show('home', [tabs, grid], { back: null, on: mark }); page.refill = fillGrid; fillGrid();
  }

  // 사진: 걸린 사진들과 새로 올리기
  function photos() {
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { const f = file.files[0]; file.value = ''; if (f) check(f); } }), hung = h('ul', { className: 'tvHung' }), hungT = h('h4'), mineT = h('h4', { textContent: '사내폰 사진첩에서' }), grid = h('ul', { className: 'tvAlb' });
    const list = () => { const s = st(); hungT.textContent = s.l.length ? `이 화면에 걸린 사진 ${s.l.length}장` : '이 화면에는 아직 사진이 없어요'; hung.replaceChildren(...s.l.map((p) => { const c = h('canvas', { width: 160, height: 90 }); thumbs = thumbs.filter((x) => x.p !== p.id); thumbs.push({ c, p: p.id, photo: p, done: false }); return h('li', {}, h('button', { type: 'button', 'aria-label': `${p.name} 사원의 사진을 지금 보기`, title: '지금 보기', onclick: () => { if (tv.tune(id, 'photos', { p: p.id })) sfx('switch'); } }, c), h('p', {}, h('b', { textContent: p.name || '퇴근한 사원' }), h('small', { textContent: ago(p.at) })), mine(p.by) ? h('button', { type: 'button', className: 'quiet', onclick: () => { sfx('paper'); tv.remove(p.id); } }, '내리기') : !G.net.solo && h('button', { type: 'button', className: 'quiet', onclick: () => report(p.by, p.name, '이 사진', { tv: p.id }) }, '신고')); })); };
    show('photos', [top('내 사진 올리기'), h('div', { className: 'tvFrom' }, btn('image', '내 기기에서 고르기', () => { sfx(); file.click(); }, 'main'), file), h('p', { className: 'note', textContent: `이 화면에 걸면 사옥의 모든 사원이 봐요. 한 화면에 ${TV.mine}장까지, ${TV.days}일 뒤에 저절로 내려가요. 사진에 든 위치 정보는 지우고 올려요.` }), mineT, grid, hungT, hung], { on: list }); list();
    Promise.resolve(ready()).then(() => album.list()).then(async (l) => { l = l.slice(0, 24); await load(l); l = l.filter((p) => p.blob); if (page?.name !== 'photos') return; if (!l.length) { grid.replaceWith(h('p', { className: 'note', textContent: '사진첩이 비어 있어요. 사내폰의 카메라로 찍은 사진이 여기 나와요.' })); return; } grid.replaceChildren(...l.map((p) => { const u = URL.createObjectURL(p.blob); urls.push(u); return h('li', {}, h('button', { type: 'button', 'aria-label': `${p.floor || ''} ${p.room || ''} 사진 고르기`, onclick: () => { sfx(); check(p.blob); } }, h('img', { src: u, alt: '', loading: 'lazy', decoding: 'async' }))); })); }).catch(() => {});
  }
  // 고른 사진이 화면에 어떻게 나오는지 보고 올린다
  async function check(blob) {
    let s; try { s = await shrink(blob); } catch (x) { sfx('error'); return toast(x.message); } if (!alive) return; const b = await createImageBitmap(s.blob), img = document.createElement('canvas'); img.width = b.width; img.height = b.height; img.getContext('2d').drawImage(b, 0, 0); b.close?.(); URL.revokeObjectURL(s.url);
    const send = btn('image', '이 화면에 걸기', async () => { send.disabled = again.disabled = true; send.lastChild.textContent = '올리는 중이에요'; try { if (!(await tv.post(id, s))) throw 0; sfx('stamp'); toast('모두의 화면에 걸었어요.'); if (alive) { tab = 'all'; home(); } } catch (x) { if (x) { toast(x.message); sfx('error'); } send.disabled = again.disabled = false; send.lastChild.textContent = '이 화면에 걸기'; } }, 'main'), again = btn(null, '다른 사진 고르기', () => { sfx(); photos(); });
    show('check', [top('이렇게 나와요', photos), h('p', { textContent: `${TVS[id].name} 화면에 이 사진이 나와요. 사원 이름도 같이 보여요.` }), h('p', { className: 'note', textContent: '다른 사원이나 다른 사람이 나온 사진이면 먼저 물어봐 주세요. 신고가 쌓이면 가려져요.' }), h('div', { className: 'row foot' }, send, again)]);
    const at = clock(); over = { ch: 'photos', more: { photo: { n: 1, i: 0, age: 2000, img, w: s.w, h: s.h, name: me.name, dept: me.dept, at } } }; send.focus({ preventScroll: true });
  }

  // 전광판
  function led() {
    const s = st(), inp = h('input', { type: 'text', value: mine(s.mb) ? s.m : '', placeholder: '예: 다섯 시에 옥상에서 만나요', autocomplete: 'off', enterKeyHint: 'send', 'aria-label': '전광판에 쓸 말', oninput: () => { if (len(inp.value) > TV.led) inp.value = Array.from(inp.value).slice(0, TV.led).join(''); sync(); } }), left0 = h('span', { className: 'tvLen' }), send = h('button', { type: 'submit', className: 'main' }, icon('send'), '전광판에 띄우기');
    const sync = () => { const m = inp.value.trim(); left0.textContent = `${len(inp.value)}/${TV.led}`; send.disabled = !m; over = { ch: 'led', more: { led: m ? { m, name: me.name } : null } }; };
    show('led', [top('전광판 쓰기'), h('form', { className: 'tvForm', onsubmit: (e) => { e.preventDefault(); const m = inp.value.trim(); if (m && tv.tune(id, 'led', { m })) { sfx('stamp'); home(); } } }, h('label', { className: 'field' }, '흘려보낼 한마디', inp), left0, send), h('p', { className: 'note', textContent: '모든 사원의 화면에 이름과 함께 흘러요. 다른 사원이 새로 쓰면 바뀌어요.' })]); sync(); inp.focus();
  }

  // 유튜브: 링크를 붙이거나(열쇠가 있는 서버면) 찾아서 튼다
  function tube() {
    const url = h('input', { type: 'text', inputMode: 'url', placeholder: 'https://youtu.be/…', autocomplete: 'off', spellcheck: false, 'aria-label': '유튜브 영상 주소' }), go = h('button', { type: 'submit', className: 'main' }, icon('film'), '틀기'), msg = h('p', { className: 'err', role: 'alert', hidden: true }), list = h('ul', { className: 'tvFound' }), find = h('input', { type: 'search', maxLength: 60, placeholder: '노래나 영상 제목', 'aria-label': '유튜브에서 찾기', enterKeyHint: 'search' }), look = h('button', { type: 'submit' }, '찾기');
    const err = (t) => { msg.textContent = t || ''; msg.hidden = !t; if (t) sfx('error'); }, busy = (o) => { for (const b of [go, look, ...list.querySelectorAll('button')]) b.disabled = o; };
    const play = async (u) => { if (!tubeId(u)) return err('유튜브 영상의 주소를 그대로 붙여 주세요. 공유 단추를 누르면 복사할 수 있어요.'); err(''); busy(true); try { if (await tv.play(id, u)) { sfx('switch'); tv.allowWall(id); if (alive) { closeWindow(); toast('벽 TV에서 바로 재생돼요!', 2400); } } } catch (x) { err(x.message); } busy(false); };
    const search = async () => { const q = find.value.trim(); if (len(q) < 2) return err('두 글자 넘게 적어 주세요.'); err(''); busy(true); list.replaceChildren(h('li', { className: 'note', textContent: '찾는 중이에요' })); try { const { list: l } = await G.net.api(`/api/tube/find?q=${encodeURIComponent(q)}`); list.replaceChildren(...(l.length ? l.map((v) => h('li', {}, h('button', { type: 'button', onclick: () => play(v.v) }, h('img', { src: `https://i.ytimg.com/vi/${v.v}/mqdefault.jpg`, alt: '', loading: 'lazy' }), h('span', {}, h('b', { textContent: v.k }), h('small', { textContent: v.a }))))) : [h('li', { className: 'note', textContent: '찾은 영상이 없어요. 다른 말로 찾아보세요.' })])); } catch (x) { list.replaceChildren(); err(x.message); } busy(false); };
    const finder = h('form', { className: 'tvForm find', hidden: !canFind, onsubmit: (e) => { e.preventDefault(); search(); } }, h('label', { className: 'field' }, '유튜브에서 찾기', find), look);
    show('tube', [top('유튜브 틀기'), h('form', { className: 'tvForm', onsubmit: (e) => { e.preventDefault(); play(url.value); } }, h('label', { className: 'field' }, '영상 주소 붙이기', url), go), msg, finder, list, h('p', { className: 'note' }, '벽에 걸린 TV 화면에서 바로 재생되고, 같은 층 사원들이 같은 장면을 함께 봐요. 영상은 유튜브 재생기로 나오고 ', h('a', { href: 'https://www.youtube.com/t/terms', onclick: (e) => { e.preventDefault(); newTab(e.currentTarget.href); } }, '유튜브 이용약관'), '과 ', h('a', { href: 'https://policies.google.com/privacy', onclick: (e) => { e.preventDefault(); newTab(e.currentTarget.href); } }, 'Google 개인정보처리방침'), '이 적용돼요.')]); url.focus();
    if (canFind === null) fetch('/api/config', { cache: 'no-store' }).then((r) => r.json()).then((c) => { canFind = !!c.tube; finder.hidden = !canFind; }).catch(() => {});
  }

  // 신고하면 그 사원을 내 화면에서 바로 가린다
  function report(byId, name, thing, what) {
    const from = page?.name === 'photos' ? photos : home, why = h('select', {}, ...REASONS.map((t) => new Option(t, t))), send = h('button', { type: 'button', className: 'main', textContent: '신고 보내기', onclick: async () => { send.disabled = true; try { await tv.report(byId, why.value, what); toast('신고했어요. 내 화면에서는 바로 가려 둘게요.'); if (alive) from(); } catch (x) { toast(x.message); sfx('error'); send.disabled = false; } } });
    show('report', [top('신고하기', from), h('p', { textContent: `${name || '이'} 사원이 올린 ${thing}을 신고할까요? 신고하면 이 사원은 내 화면에서 가려지고, 여러 명이 신고하면 모두에게 가려져요.` }), h('label', { className: 'field' }, '이유', why), h('div', { className: 'row foot' }, send, btn(null, '그만두기', () => { sfx(); from(); }))]);
  }

  /* ── 열고 닫기 ── 작은 그림은 한 번에 하나씩 그려서 창이 바로 열린다. 다 그린 뒤에는 돌아가며 새로 그려 살아 있게 한다 */
  let n = 0, k = 0; const lite = G.settings.quality === 'lite';
  function tick() {
    if (!alive) return; if (n++ % (lite ? 2 : 1) === 0) draw(); let t = thumbs.find((x) => !x.done && (!x.photo || tv.shot(x.photo))); if (!t && !lite && tv.ready && thumbs.length && n % 6 === 0) t = thumbs[k++ % thumbs.length]; const end = performance.now() + 9;
    while (t && tv.ready) { const p = t.photo; tv.paint(t.c, id, p ? { ch: 'photos', more: { photo: { ...p, n: 1, i: 0, age: 2000, img: tv.shot(p) } } } : { ch: t.k }); t.done = true; if (performance.now() > end) break; t = thumbs.find((x) => !x.done && (!x.photo || tv.shot(x.photo))); }
    if (n % 10 === 0) status();
  }
  bind({ id, changed() { if (!alive) return; status(); page?.on?.(); if (page?.name === 'home' && !!st().y !== !!right.querySelector('[data-c=tube]') && (tab === 'all' || tab === 'staff')) page.refill(); } });
  openWindow(`${TVS[id].name} TV`, h('div', { className: 'tvBox' }, left, right), { kind: 'tv dark', close: () => { alive = false; unsubVol(); clearInterval(loop); for (const u of urls) URL.revokeObjectURL(u); bind(null); } }); home(); status(); draw(); loop = setInterval(tick, 100); tv.load().then(() => { if (alive) { draw(); tick(); } }, () => alive && toast('채널 그림을 받지 못했어요. 잠시 뒤에 다시 열어 주세요.'));
}
