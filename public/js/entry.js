// 입사 신청서: 처음 들어올 때와 내용을 고칠 때 같이 쓴다
import { DEPTS, GENS, HANDLE_RE, NO_RE, PAPERS, SPRITES, THINGS, THING_KINDS, passProblem } from './shared.js';
import { DEF_ADJ, adjOf, dirOf, guessDir, setAdj, setDir } from './rear.js';
import { LOOK_PARTS, defaultLook, randomLook, cleanLook, drawDoll } from './doll.js';
import { Avatar } from './avatar.js';
import { store } from './net.js';
import { drawFit, h, profileForm, seg, thingForm, toast } from './ui.js';
import * as studio from './studio.js';
import * as db from './localdb.js';
import { icon } from './icons.js';
import { eye, idProblem } from './login.js';
const $ = (s) => document.querySelector(s), mk = (w, ht) => { const c = document.createElement('canvas'); c.width = w; c.height = ht; return c; };
const STATES = Object.keys(SPRITES), still = matchMedia('(prefers-reduced-motion: reduce)');

/* ── 꾸미기 묶음과 견본 자르는 자리 [x, y, 한 변, 동작] ── */
const GROUPS = [
  ['face', '얼굴', ['skin', 'eyes', 'eyeColor', 'brows', 'mouth', 'face']],
  ['hair', '머리', ['bangs', 'hairBack', 'hairColor', 'hairTone', 'toneColor']],
  ['wear', '옷', ['outfit', 'outfitColor', 'shirtColor', 'tieColor', 'bottom', 'bottomColor', 'shoes', 'shoeColor', 'body']],
  ['prop', '소품', ['glasses', 'hat', 'hatColor', 'item']],
];
const CROP = { eyes: [156, 212, 200], brows: [160, 190, 192], mouth: [196, 298, 120], face: [150, 225, 212], bangs: [108, 84, 296], hairBack: [76, 80, 360, 'back'], hairTone: [96, 88, 320], glasses: [146, 196, 220], outfit: [106, 340, 300], bottom: [126, 506, 260], shoes: [176, 612, 160], hat: [86, 30, 340], item: [106, 335, 300], body: [-84, 92, 680] };
const PART = Object.fromEntries(LOOK_PARTS.map((p) => [p.key, p]));
// 지금 모습에서는 바꿔도 티가 안 나는 항목은 숨긴다
const IDLE_PART = { toneColor: (l) => !l.hairTone, hatColor: (l) => !l.hat, bottom: (l) => l.outfit === 7, bottomColor: (l) => l.outfit === 7, tieColor: (l) => l.outfit === 6 };

/* ── 미리보기 동작 ── */
const POSE_BTNS = [['idle', '서 있기'], ['walk', '걷기'], ['run', '달리기'], ['back', '뒷모습'], ['jump', '점프'], ['sit', '앉기'], ['joy', '기쁨'], ['sad', '슬픔'], ['angry', '화남'], ['surprise', '놀람'], ['shy', '부끄러움'], ['sleep', '졸림'], ['dance', '춤'], ['bow', '인사']];
const poseOf = (state) => (/^walk/.test(state) ? 'walk' : state);
// t초일 때 무엇을 어떻게 그릴지. own: 올린 그림이면 몸을 더 크게 움직인다
function act(pose, t, own) {
  const m = { state: pose, frame: 0, dx: 0, dy: 0, rot: 0, sx: 1, sy: 1 + Math.sin(t * 2.3) * 0.007 }, S = Math.sin, hop = (f) => Math.abs(S(t * Math.PI * f));
  if (pose === 'walk') { m.state = Math.floor(t * 2.6) % 2 ? 'walk2' : 'walk1'; m.dy = -hop(2.6) * 9; m.rot = S(t * Math.PI * 2.6) * (own ? 0.045 : 0.012); m.sy = 1; }
  else if (pose === 'run') { m.frame = Math.floor(t * 4.4) % 2; m.dy = -hop(4.4) * 18; m.rot = own ? 0.06 + S(t * Math.PI * 4.4) * 0.04 : 0; m.sy = 1; }
  else if (pose === 'jump') { const c = (t % 1.5) / 1.5; if (c < 0.12) { m.state = 'idle'; m.sy = 1 - S((c / 0.12) * Math.PI) * 0.07; } else if (c < 0.62) m.dy = -S(((c - 0.12) / 0.5) * Math.PI) * 105; else { m.state = 'idle'; if (c < 0.74) m.sy = 1 - S(((c - 0.62) / 0.12) * Math.PI) * 0.06; } }
  else if (pose === 'joy') { m.frame = Math.floor(t * 2.4) % 2; m.dy = -hop(2.4) * 14; }
  else if (pose === 'angry') m.dx = S(t * 40) * 1.6;
  else if (pose === 'surprise') { const c = t % 2.4; if (c < 0.3) m.dy = -S((c / 0.3) * Math.PI) * 34; }
  else if (pose === 'shy') m.rot = S(t * 2) * 0.022;
  else if (pose === 'sleep') { m.rot = S(t * 1.1) * 0.02; m.frame = Math.floor(t) % 2; }
  else if (pose === 'dance') { m.frame = Math.floor(t * 2) % 2; m.dy = -hop(4) * 9; m.rot = S(t * Math.PI * 2) * (own ? 0.07 : 0.02); }
  else if (pose === 'bow') { const c = t % 2.6; if (c > 1.7) m.state = 'idle'; else if (own) { m.rot = S(Math.min(1, c / 0.4) * Math.PI / 2) * 0.16; m.sy = 0.96; } }
  return m;
}

/* ── 파일 이름으로 동작 찾기 ── */
const en = (w) => `(?:^|[^a-z])(?:${w})(?![a-z])`;
const NAMES = [
  ['card', `사원증|신분증|명찰|출입증|${en('id ?card|employee ?card|card|badge')}`], ['photo', `증명|증사|여권사진|${en('id ?photo|head ?shot')}`],
  ['joy', `기쁨|기뻐|기쁜|행복|웃는|웃음|신남|${en('joy|joyful|happy|smile|smiling|laugh|glad')}`], ['sad', `슬픔|슬퍼|슬픈|우는|우울|울음|눈물|${en('sad|cry|crying|tears?')}`], ['angry', `화남|화난|화나|분노|${en('angry|anger|mad|rage')}`],
  ['surprise', `놀람|놀란|놀라|${en('surprised?|shock|shocked')}`], ['shy', `부끄|수줍|${en('shy|blush|embarrassed')}`], ['sleep', `졸림|졸린|졸려|잠|자는|${en('sleep|sleepy|sleeping|doze|tired')}`], ['dance', `춤|댄스|${en('dance|dancing')}`],
  ['back', `뒷|뒤|후면|${en('back|rear|behind')}`], ['jump', `점프|뛰어오|${en('jump|jumping|hop')}`], ['run', `달리|달려|뛰기|뛰는|${en('run|running|dash')}`], ['walk', `걷|걸음|걸어|${en('walk|walking')}`], ['sit', `앉|${en('sit|sitting|seated')}`],
  ['idle', `서기|서있|서 있|기본|정면|대기|스탠딩|${en('idle|stand|standing|default|normal|front|base')}`],
  ['photo', `프로필|얼굴사진|${en('photo(?!_\\d{4}-)|portrait|profile')}`],
].map(([k, r]) => [k, new RegExp(r)]);
export function stateFromName(name = '') {
  const s = name.normalize('NFC').replace(/\.[a-z0-9]{1,5}$/i, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/\bid[_-](?=card|photo)/, 'id '), hit = NAMES.find(([, r]) => r.test(s))?.[0];
  return hit === 'walk' ? (/(?:걷기|걸음|walk(?:ing)?)[^0-9a-z]*0*2(?!\d)|[^a-z]b$|오른/.test(s) ? 'walk2' : 'walk1') : hit || null;
}

const isPic = (f) => /^image\/(png|jpeg|webp)$/.test(f.type) || (!f.type && /\.(png|jpe?g|webp)$/i.test(f.name || ''));
const loadImg = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
const asData = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('그림을 저장하지 못했어요.')); r.readAsDataURL(blob); });

export function setupEntry({ net, needCode, onDone, onLogin }) {
  const root = $('#entry'), form = $('#entryForm'), file = $('#file'), F = form.elements;
  let edit = null, back = null, joined = null, look = defaultLook(), group = 'face', tab = 'info', pose = 'idle', sel = 'idle', target = null, busy = false, finished = [], openId = 0;
  const pics = new Map(); // 새로 올린 그림 {raw, alpha, mode, tol, zoom, py, c, b, solid}
  let kept = new Map(), gone = new Set(), frames = new Map(), frameBase = null, base = null, sent = new Set(), asking = [], fit = '';
  // 증명사진, 사원증, 물건: 캐릭터와 따로 다룬다. ex 새로 올린 그림, exKept 전에 올린 그림, meta 물건 이름과 종류
  let ex = new Map(), exKept = new Map(), exGone = new Set(), meta = {}, metaNew = false, peek = null, aim = null, thingAt = null; const exOf = (k) => ex.get(k) || (exGone.has(k) ? null : exKept.get(k)) || null, isPaper = (k) => k in PAPERS;
  const view = new Avatar({ id: 'preview', look, sp: {} });

  $('#f-dept').append(...Object.entries(DEPTS).filter(([k]) => k !== 'trainee').map(([k, v]) => new Option(v, k)));
  $('#f-gen').append(...GENS.filter((g) => g !== '예비').map((g) => new Option(g, g))); $('#f-dept').value = 'creative'; $('#f-gen').value = '5기';
  const err = (m) => { const e = $('#entryErr'); e.hidden = !m; e.textContent = m || ''; }, prog = (m) => { $('#entryProg').textContent = m || ''; };
  const val = (n) => F[n].value, staff = () => val('rank') === 'staff';
  const sync = () => { document.querySelectorAll('#entry .staffOnly').forEach((e) => { e.hidden = !staff(); }); $('#codeRow').hidden = !(needCode && staff() && edit?.rank !== 'staff' && joined?.profile.rank !== 'staff'); };
  form.addEventListener('change', (e) => { if (e.target.name === 'rank') sync(); });

  /* 탭 */
  const TABS = ['info', 'pics', 'look'];
  function setTab(k) { tab = k; for (const t of TABS) { const b = $(`#tab-${t}`); b.setAttribute('aria-selected', String(t === k)); b.tabIndex = t === k ? 0 : -1; $(`#pane-${t}`).hidden = t !== k; } if (k !== 'pics') peek = null; if (k === 'look') renderLook(); note(); }
  TABS.forEach((t, i) => { const b = $(`#tab-${t}`); b.addEventListener('click', () => setTab(t)); b.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); const n = TABS[(i + d + 3) % 3]; setTab(n); $(`#tab-${n}`).focus(); } }); });

  $('#goPics').addEventListener('click', () => { setTab('pics'); $('#pane-pics').scrollTop = 0; $('#tab-pics').focus(); });

  /* ── 미리보기 ── */
  const cv = $('#stage'), g = cv.getContext('2d'), doll = mk(512, 768), dg = doll.getContext('2d'); let dollKey = '', loop = 0, t0 = 0, drawn = '', drag = null, adjLock = 0, lastFlip = 1;
  const hasPics = () => frames.size > 0 || [...kept.keys()].some((k) => !gone.has(k));
  const showDoll = () => tab === 'look' || !hasPics();
  const canDrag = () => tab === 'pics' && !showDoll() && !peek && !!picOf(sel);
  const note = () => { const n = $('#stageNote'), on = tab === 'look' && hasPics(); n.hidden = !on; if (on) n.textContent = '사옥에서는 올린 그림이 보여요. 비우면 이 캐릭터로 다녀요.'; drawn = ''; angles.hidden = showDoll(); cv.classList.toggle('canDrag', canDrag()); };
  const poseBtns = POSE_BTNS.map(([k, n]) => h('button', { type: 'button', textContent: n, 'aria-pressed': String(k === pose), onclick: () => setPose(k) })); $('#poses').append(...poseBtns);
  function setPose(k) { pose = k; peek = null; t0 = performance.now(); drawn = ''; poseBtns.forEach((b, i) => { const on = POSE_BTNS[i][0] === k; b.setAttribute('aria-pressed', String(on)); if (on) b.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: still.matches ? 'auto' : 'smooth' }); }); cv.classList.toggle('canDrag', canDrag()); }
  // 올린 그림을 앞, 옆, 뒤에서 본다. 옆에서는 실제로 왔다 갔다 걸어서 거꾸로 걷지 않는지 보인다
  let angle = 'front'; const angles = seg([['front', '앞'], ['side', '옆'], ['back', '뒤']], angle, (v) => { angle = v; if (v !== 'front') setPose('walk'); drawn = ''; }, '보는 쪽'); angles.id = 'angle'; angles.hidden = true; $('.booth').append(angles);
  // 증명사진과 사원증은 벽에 붙여 놓고 본다
  function showPaper(i, W, H, dpr) { const w = i.naturalWidth || i.width, ht = i.naturalHeight || i.height, k = Math.min((W - 48 * dpr) / w, (H - 48 * dpr) / ht), x = (W - w * k) / 2, y = (H - ht * k) / 2; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#d9dce2'; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x + 4 * dpr, y + 5 * dpr, w * k, ht * k); g.imageSmoothingQuality = 'high'; g.drawImage(i, x, y, w * k, ht * k); drawn = ''; }
  function stage(now) {
    const w = cv.clientWidth, ht = cv.clientHeight; if (!w || !ht) return; const dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(w * dpr), H = Math.round(ht * dpr); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; drawn = ''; }
    const paper = peek && exOf(peek); if (paper) return showPaper(paper, W, H, dpr);
    const t = (now - t0) / 1000, own = !showDoll(), tuning = own && tab === 'pics' && (drag || now < adjLock), m = act(pose, still.matches ? (pose === 'jump' ? 0.55 : 0.4) : t, own); if (still.matches) Object.assign(m, { dx: 0, rot: 0, sy: 1, dy: pose === 'jump' ? m.dy : 0 });
    if (tuning && picOf(sel)) { m.state = sel; if (drag || angle === 'front') Object.assign(m, { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1 }); }
    const blink = !still.matches && t % 3.7 > 3.57;
    let flip = 1, img = doll, top = 105, foot = 752, mid = 256, tall = 655, adj = DEF_ADJ; // 기본 캐릭터 그림 속 정수리, 발, 중심
    if (own) { const from = angle === 'back' && /^(idle|walk1|walk2|run|jump|sit)$/.test(m.state) ? m.state : null, r = view.get(m.state, m.frame, false, from); img = r.img; if (r.own) { adj = r.adj || DEF_ADJ; const f = refH(), q = r.k || 1, ih = img.naturalHeight || img.height; foot = ih - 6 * q; mid = (img.naturalWidth || img.width) / 2; tall = (f || ih / q - 12) * q; top = foot - tall; if (angle === 'side') { const u = still.matches || drag ? 0.25 : (t / 7) % 1, go = u < 0.5 ? 1 : -1; if (!still.matches && !drag) m.dx += (u < 0.5 ? u * 4 - 1 : 3 - u * 4) * Math.max(0, (W / 2 - 56 * dpr) / ((H * 0.74) / tall)); flip = r.dir === 'f' ? 1 : r.dir === 'l' ? -go : go; } } }
    lastFlip = flip;
    if (img === doll || img.isDoll) { const k = `${JSON.stringify(look)}${m.state}${m.frame}${blink}`; if (k !== dollKey) { dollKey = k; dg.clearRect(0, 0, 512, 768); drawDoll(dg, look, m.state, { frame: m.frame, blink }); } img = doll; }
    if (still.matches) { const k = `${W}${H}${dollKey}${pose}${tab}${view.version}${own}${angle}${look.dir || ''}${look.adj || ''}${tuning ? sel : ''}`; if (k === drawn) return; drawn = k; }
    // 증명사진 부스: 흰 벽, 키 재는 눈금, 바닥선
    const ground = H * 0.885, cm = (H * 0.74) / 170, y = (v) => ground - v * cm; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#eef0f3'; g.fillRect(0, 0, W, H); g.fillStyle = '#d9dce2'; g.fillRect(0, ground, W, H - ground); g.fillStyle = '#a9adb5'; g.fillRect(0, ground, W, Math.max(1, dpr));
    g.textBaseline = 'middle'; g.font = `600 ${Math.max(11, Math.min(15, ht / 32)) * dpr}px Cinzel,"Pretendard Variable",sans-serif`;
    for (let v = 10; v <= 190; v += 5) { const big = v % 50 === 0, ten = v % 10 === 0; if (y(v) < 6 * dpr) break; g.fillStyle = big ? '#c9ccd3' : '#e3e5ea'; if (ten) g.fillRect(0, Math.round(y(v)), W, Math.max(1, big ? dpr * 1.5 : dpr)); g.fillStyle = big ? '#3a3b42' : '#8b8e97'; g.fillRect(0, Math.round(y(v)), (big ? 22 : ten ? 14 : 8) * dpr, Math.max(1, dpr)); if (big) { g.textAlign = 'left'; g.fillText(String(v), 27 * dpr, y(v)); } }
    const sc = own ? adj.s / 100 : 1, m2px = (170 / 1.58) * cm, ox = own ? (adj.x / 100) * 0.8 * m2px * (flip < 0 ? -1 : 1) : 0, oy = own ? (adj.y / 100) * 0.8 * m2px : 0;
    const k = (170 * cm) / tall, x = W / 2 + m.dx * k, lift = Math.max(0.55, 1 + m.dy / 260);
    g.fillStyle = 'rgba(17,17,17,.13)'; g.beginPath(); g.ellipse(W / 2, ground + 7 * cm, 30 * cm * lift, 5 * cm * lift, 0, 0, 7); g.fill();
    g.save(); g.translate(x + ox, ground + 7 * cm - oy + m.dy * k * (own ? tall / 655 : 1)); g.rotate(m.rot); g.scale(k * sc * m.sx * flip, k * sc * m.sy); g.imageSmoothingQuality = 'high'; g.drawImage(img, -mid, -foot); g.restore();
  }
  const tick = (now) => { if (!loop) return; try { stage(now); } finally { loop = requestAnimationFrame(tick); } };
  const run = (on) => { cancelAnimationFrame(loop); loop = on ? requestAnimationFrame(tick) : 0; };
  // 올린 그림을 아바타에 바로 꽂아 준다
  function feed() {
    view.look = look; view.dirs = look.dir || ''; view.adjs = look.adj || ''; view.images.clear();
    for (const [k, i] of kept) if (!gone.has(k)) view.images.set(k, { v: 1, img: i, ok: true });
    for (const [k, c] of frames) view.images.set(k, { v: 1, img: c, ok: true });
    view.version++; note(); $('#picsClear').hidden = !hasPics(); angles.hidden = showDoll(); paintSlots(); paintExtras();
  }
  const refH = () => frameBase?.figH || base?.figH || 0;

  /* ── 꾸미기 ── */
  const rows = $('#lookRows'); let cells = [], queue = [], qid = 0;
  $('#lookGroups').replaceWith(Object.assign(seg(GROUPS.map(([k, n]) => [k, n]), group, (k) => { group = k; renderLook(true); }, '꾸밀 곳'), { id: 'lookGroups' }));
  let builtFor = '';
  function renderLook(force) {
    if (builtFor !== group || force) {
      builtFor = group; cells = []; const parts = GROUPS.find(([k]) => k === group)[2].map((k) => PART[k]);
      rows.replaceChildren(...parts.map((p) => {
        const set = (v) => { look = { ...look, [p.key]: v }; changed(); };
        const kids = p.type === 'color' ? p.palette.map((c, i) => { const b = h('button', { type: 'button', className: 'swatch', style: `background:${c}`, 'aria-label': `${p.label} ${i + 1}번`, onclick: () => set(c) }); cells.push({ p, v: c, b }); return b; })
          : p.options.map((o) => { const c = mk(120, 120), b = h('button', { type: 'button', className: 'thumb', onclick: () => set(o.v) }, c, h('span', { textContent: o.label })); cells.push({ p, v: o.v, b, c }); return b; });
        if (p.type === 'color') { const inp = h('input', { type: 'color', value: look[p.key], 'aria-label': `${p.label} 직접 고르기`, oninput: (e) => set(e.target.value.toLowerCase()) }); const l = h('label', { className: 'swatch own' }, inp, h('span', { textContent: '직접' })); cells.push({ p, own: inp, b: l }); kids.push(l); }
        const s = h('section', { className: p.type === 'color' ? 'lookRow colors' : 'lookRow' }, h('h3', { textContent: p.label }), h('div', { className: 'choices', role: 'group', 'aria-label': p.label }, ...kids)); cells.push({ p, row: s }); return s;
      })); rows.scrollTop = 0; $('#pane-look').scrollTop = 0;
    }
    changed();
  }
  function changed() {
    view.look = look; drawn = ''; if (tab !== 'look') return;
    for (const c of cells) {
      if (c.row) c.row.hidden = !!IDLE_PART[c.p.key]?.(look);
      else if (c.own) { const used = !c.p.palette.includes(look[c.p.key]); c.b.classList.toggle('on', used); c.b.style.background = used ? look[c.p.key] : ''; if (document.activeElement !== c.own) c.own.value = look[c.p.key]; }
      else c.b.setAttribute('aria-pressed', String(look[c.p.key] === c.v));
    }
    // 견본은 몇 개씩 나눠 그려서 손이 끊기지 않게 한다
    queue = cells.filter((c) => c.c && !IDLE_PART[c.p.key]?.(look)); if (!qid) qid = requestAnimationFrame(paintThumbs);
  }
  function paintThumbs() {
    qid = 0; const until = performance.now() + 9;
    while (queue.length) { const { p, v, c } = queue.shift(), [x, y, s, st = 'idle'] = CROP[p.key], q = c.getContext('2d'), k = c.width / s; q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, c.width, c.height); q.setTransform(k, 0, 0, k, -x * k, -y * k); drawDoll(q, { ...look, [p.key]: v }, st); if (performance.now() > until) break; }
    if (queue.length) qid = requestAnimationFrame(paintThumbs);
  }
  $('#lookRandom').addEventListener('click', () => { look = { ...randomLook(), ...(look.dir && { dir: look.dir }), ...(look.adj && { adj: look.adj }) }; changed(); }); $('#lookReset').addEventListener('click', () => { look = { ...cleanLook(edit?.look || defaultLook()), ...(look.dir && { dir: look.dir }), ...(look.adj && { adj: look.adj }) }; changed(); });

  /* ── 그림 올리기 ── */
  const slots = new Map(STATES.map((k) => {
    const c = mk(144, 144), text = h('span', { textContent: SPRITES[k] }), pick = h('button', { type: 'button', className: 'pick', onclick: () => tapSlot(k) }, c, icon('plus'), text), clear = h('button', { type: 'button', className: 'clear', title: '비우기', 'aria-label': `${SPRITES[k]} 그림 비우기`, hidden: true, onclick: () => { drop(k); } }, icon('close'));
    const li = h('li', {}, pick, clear); li.addEventListener('dragover', (e) => { e.preventDefault(); li.classList.add('over'); }); li.addEventListener('dragleave', () => li.classList.remove('over')); li.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); li.classList.remove('over'); take([...e.dataTransfer.files], k); });
    return [k, { li, c, pick, clear }];
  })); $('#slots').append(...[...slots.values()].map((s) => s.li));
  /* 증명사진과 사원증 칸 */
  const paperSlots = Object.entries(PAPERS).map(([k, label]) => {
    const c = mk(240, 320), pick = h('button', { type: 'button', className: 'pick', onclick: () => tapSlot(k) }, c, icon('plus'), h('span', { textContent: label })), change = h('button', { type: 'button', textContent: '바꾸기', 'aria-label': `${label} 바꾸기`, onclick: () => choose(k) }), clear = h('button', { type: 'button', textContent: '비우기', 'aria-label': `${label} 비우기`, onclick: () => { dropExtra(k); } }), row = h('div', { className: 'two', hidden: true }, change, clear), li = h('li', {}, pick, row);
    onDrop(li, (l) => take(l, k)); $('#papers').append(li); return { k, label, c, pick, row, li };
  });
  function onDrop(el, f) { el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('over'); }); el.addEventListener('dragleave', () => el.classList.remove('over')); el.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); el.classList.remove('over'); root.classList.remove('over'); f([...e.dataTransfer.files]); }); }
  function dropExtra(k) { ex.delete(k); if (exKept.has(k)) exGone.add(k); if (peek === k) peek = null; paintExtras(); }
  function putPaper(k, raw) { ex.set(k, raw); sent.delete(k); peek = k; paintExtras(); }
  /* 내 물건 칸 */
  const thingSlots = THINGS.map((k, i) => { const c = mk(144, 144), text = h('span', {}), pick = h('button', { type: 'button', className: 'pick', 'aria-expanded': 'false', onclick: () => editThing(thingAt === k ? null : k) }, c, icon('plus'), text), li = h('li', {}, pick); onDrop(li, ([f]) => { if (!f) return; editThing(k); thingUi.take(f); }); $('#thingSlots').append(li); return { k, i, c, text, pick, li }; }); let thingUi = null;
  function editThing(k) {
    thingAt = k; const box = $('#thingEdit'); box.hidden = !k; box.replaceChildren(); thingUi = null; paintExtras(); if (!k) return; const had = !!exOf(k);
    thingUi = thingForm({ slot: k, pic: exOf(k), meta: meta[k], onChange: (v) => { if (v.c) { ex.set(k, v.c); sent.delete(k); } meta[k] = { n: v.n, k: v.k }; metaNew = true; paintExtras(); } });
    box.append(thingUi.el, h('div', { className: 'row' }, h('button', { type: 'button', textContent: '다 했어요', onclick: () => editThing(null) }), h('button', { type: 'button', className: 'quiet', textContent: had ? '이 물건 지우기' : '이 칸 비우기', onclick: () => { dropExtra(k); delete meta[k]; metaNew = true; editThing(null); } }))); box.scrollIntoView?.({ block: 'nearest' });
  }
  const paintPic = (c, i) => { c.getContext('2d').clearRect(0, 0, c.width, c.height); if (i) drawFit(c, i, 6); };
  function paintExtras() {
    drawn = ''; for (const { k, label, c, pick, row, li } of paperSlots) { const i = exOf(k); paintPic(c, i); li.classList.toggle('full', !!i); li.classList.toggle('sel', peek === k); row.hidden = !i; pick.setAttribute('aria-label', `${label}${i ? ' 크게 보기' : ' 올리기'}`); }
    for (const { k, i, c, text, pick, li } of thingSlots) { const img = exOf(k); paintPic(c, img); li.classList.toggle('full', !!img); li.classList.toggle('sel', thingAt === k); text.textContent = img ? meta[k]?.n || `물건 ${i + 1}` : '물건 올리기'; pick.setAttribute('aria-expanded', String(thingAt === k)); }
    $('#thingN').textContent = `${THINGS.filter(exOf).length}/${THINGS.length}`;
    cv.classList.toggle('canDrag', canDrag());
  }
  const picOf = (k) => frames.get(k) || (gone.has(k) ? null : kept.get(k)) || null;
  function paintSlots() {
    for (const [k, s] of slots) {
      const i = picOf(k), q = s.c.getContext('2d'); q.clearRect(0, 0, 144, 144); s.li.classList.toggle('full', !!i); s.li.classList.toggle('sel', k === sel); s.clear.hidden = !i; s.pick.setAttribute('aria-label', `${SPRITES[k]}${i ? ', 그림 있음' : ' 그림 올리기'}`);
      if (i) { const w = i.naturalWidth || i.width, ht = i.naturalHeight || i.height, z = Math.min(140 / w, 140 / ht); q.imageSmoothingQuality = 'high'; q.drawImage(i, 72 - (w * z) / 2, 142 - ht * z, w * z, ht * z); }
    } tools();
  }
  function syncAdjUi() {
    const has = !!picOf(sel), box = $('#adjBox'); box.hidden = !has; cv.classList.toggle('canDrag', canDrag()); if (!has) return;
    const a = adjOf(look.adj, sel); $('#adjS').value = a.s; $('#adjX').value = a.x; $('#adjY').value = a.y;
    $('#adjSv').textContent = `${a.s}%`; $('#adjXv').textContent = a.x > 0 ? `+${a.x}` : String(a.x); $('#adjYv').textContent = a.y > 0 ? `+${a.y}` : String(a.y);
    $('#adjReset').disabled = a.s === 100 && a.x === 0 && a.y === 0;
    $('#adjAll').hidden = STATES.filter((k) => picOf(k)).length < 2;
    fills();
  }
  function applyAdj(val, all = false) {
    let a = look.adj || '';
    if (all) { for (const k of STATES) if (picOf(k)) a = setAdj(a, k, val); }
    else a = setAdj(a, sel, val);
    look = { ...look }; if (a) look.adj = a; else delete look.adj;
    if (sel !== 'back' && angle === 'back') { angle = 'front'; angles.querySelector('[value=front]').checked = true; }
    view.look = look; view.adjs = look.adj || ''; view.version++; drawn = ''; adjLock = performance.now() + 1400; syncAdjUi();
  }
  function tools() {
    const p = pics.get(sel), box = $('#cutTools'); box.hidden = !picOf(sel) && !p; cv.classList.toggle('canDrag', canDrag()); if (box.hidden) return; $('#cutTitle').textContent = SPRITES[sel]; const flat = p && !p.alpha;
    $('#cutMode').hidden = !flat; $('#tolRow').hidden = !(flat && p.mode === 'cut'); $('#zoomRow').hidden = $('#posRow').hidden = !(flat && p.mode === 'photo'); $('#cutAll').hidden = !flat || [...pics.values()].filter((x) => !x.alpha).length < 2;
    { const i = picOf(sel), now = dirOf(look.dir, sel) || (i && guessDir(i)) || 'r'; dirSeg.hidden = !i || sel === 'back'; dirSeg.querySelectorAll('input').forEach((x) => { x.checked = x.value === now; }); }
    if (flat) { form.querySelector(`[name=cut][value=${p.mode}]`).checked = true; $('#tol').value = p.tol; $('#pz').value = p.zoom; $('#py').value = p.py; }
    syncAdjUi(); if (flat) fills();
  }
  const auto = new Set(); // 이미 따로 고른 그림. 처음 고른 쪽은 아직 안 고른 다른 그림에도 같이 쓴다
  const dirSeg = h('div', { className: 'field', id: 'dirRow' }, '그림이 보는 쪽', seg([['l', '왼쪽'], ['f', '정면'], ['r', '오른쪽']], 'r', (v) => { let d = setDir(look.dir, sel, v); for (const k of STATES) if (k !== 'back' && picOf(k) && !dirOf(look.dir, k) && !auto.has(k)) d = setDir(d, k, v); auto.add(sel); look = { ...look, dir: d }; view.dirs = look.dir; angle = 'side'; angles.querySelector('[value=side]').checked = true; setPose(poseOf(sel)); }, '그림이 보는 쪽'), h('small', { textContent: '왼쪽 미리보기에서 앞으로 걷는지 보면서 골라 주세요. 거꾸로 걸으면 반대쪽을 누르면 돼요.' })); $('#cutTitle').after(dirSeg);
  function choose(k) { target = aim = k; file.multiple = !k; file.click(); }
  function tapSlot(k) {
    if (asking.length) { const a = asking.shift(); if (isPaper(k)) putPaper(k, a.raw); else { put(k, a.raw); select(k); } return ask(); }
    if (isPaper(k)) { if (!exOf(k)) return choose(k); peek = peek === k ? null : k; return paintExtras(); }
    select(k); if (!picOf(k) && !pics.has(k)) choose(k);
  }
  function select(k) { sel = k; setPose(poseOf(k)); paintSlots(); paintExtras(); }
  function drop(k) { pics.delete(k); if (kept.has(k)) gone.add(k); if (look.adj) { const a = setAdj(look.adj, k, DEF_ADJ); look = { ...look }; if (a) look.adj = a; else delete look.adj; } sel = k; compose(); }
  $('#picsMany').addEventListener('click', () => choose(null)); $('#picChange').addEventListener('click', () => choose(sel));
  $('#picsClear').addEventListener('click', () => { pics.clear(); for (const k of kept.keys()) gone.add(k); if (look.adj) { look = { ...look }; delete look.adj; } compose(); });
  file.addEventListener('change', () => { const l = [...file.files]; file.value = ''; take(l, target); });
  function cut(p) { // 배경을 지우거나 사진 카드로 만든다
    if (p.alpha) p.c = p.raw; else if (p.mode === 'cut') { p.c = studio.removeBackground(p.raw, p.tol); p.c.fit = p.raw.fit; } else p.c = studio.photoCard(studio.cropPhoto(p.raw, { x: 0.5, y: p.py, scale: p.zoom }));
    p.solid = !p.alpha && p.mode === 'photo'; p.b = studio.bounds(p.c); p.stamp = {};
    if (!p.b) throw new Error(p.alpha ? '그림이 모두 투명해요. 다른 그림을 골라 주세요.' : '그림이 전부 지워졌어요. 지우는 정도를 줄여 주세요.');
  }
  function put(k, raw) { const alpha = studio.hasAlpha(raw), last = [...pics.values()].filter((p) => !p.alpha).pop(), p = { raw, alpha, mode: last?.mode || 'cut', tol: last?.tol ?? 30, zoom: 1, py: 0.3 }; pics.set(k, p); sent.delete(k); try { cut(p); err(''); } catch (e) { err(e.message); } compose(); }
  // 동작마다 키가 달라지지 않게 한 벌로 맞춘다
  function compose() {
    const list = [...pics].filter(([, p]) => p.b).map(([key, p]) => ({ key, c: p.c, b: p.b, solid: p.solid })), stay = [...kept.keys()].some((k) => !gone.has(k) && !pics.has(k));
    try { const r = studio.frameSet(list, stay ? base : null); frames = r.map; frameBase = list.length ? r.base : null; const c = [...frames.values()][0], now = c ? `${c.width}x${c.height}:${r.base.k}` : ''; if (now !== fit) { fit = now; for (const k of STATES) sent.delete(k); } } catch (e) { err(e.message); }
    feed();
  }
  const fills = () => { for (const id of ['#tol', '#pz', '#py', '#adjS', '#adjX', '#adjY']) { const e = $(id); e.style.setProperty('--v', `${((e.value - e.min) / (e.max - e.min)) * 100}%`); } };
  const redo = () => { const p = pics.get(sel); if (!p || p.alpha) return; p.mode = form.querySelector('[name=cut]:checked')?.value || 'cut'; p.tol = +$('#tol').value; p.zoom = +$('#pz').value; p.py = +$('#py').value; sent.delete(sel); try { cut(p); err(''); } catch (e) { err(e.message); } compose(); };
  for (const id of ['#tol', '#pz', '#py']) { let r = 0; $(id).addEventListener('input', () => { cancelAnimationFrame(r); r = requestAnimationFrame(redo); }); }
  const readAdj = () => ({ s: +$('#adjS').value, x: +$('#adjX').value, y: +$('#adjY').value });
  for (const [id, key, def] of [['#adjS', 's', 100], ['#adjX', 'x', 0], ['#adjY', 'y', 0]]) {
    $(id).addEventListener('input', () => applyAdj(readAdj()));
    $(id).addEventListener('dblclick', () => applyAdj({ ...readAdj(), [key]: def }));
  }
  $('#adjReset').addEventListener('click', () => applyAdj(DEF_ADJ));
  $('#adjAll').addEventListener('click', () => { applyAdj(readAdj(), true); toast('모든 동작에 같은 크기와 위치를 적용했어요.'); });
  cv.addEventListener('pointerdown', (e) => {
    if (!canDrag() || e.button > 0) return;
    const a = adjOf(look.adj, sel);
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, s: a.s, x: a.x, y: a.y, flip: lastFlip < 0 ? -1 : 1 };
    cv.classList.add('dragging'); cv.setPointerCapture?.(e.pointerId);
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const ht = cv.clientHeight || 1, m2px = (ht * 0.74) / 1.58, step = 100 / (0.8 * m2px);
    applyAdj({ s: drag.s, x: drag.x + (e.clientX - drag.x0) * step * drag.flip, y: drag.y - (e.clientY - drag.y0) * step });
  });
  const endDrag = (e) => { if (!drag || (e && e.pointerId !== drag.id)) return; drag = null; cv.classList.remove('dragging'); };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
  form.querySelectorAll('[name=cut]').forEach((r) => r.addEventListener('change', redo));
  $('#cutAll').addEventListener('click', () => { const s = pics.get(sel); for (const [k, p] of pics) if (p !== s && !p.alpha) { Object.assign(p, { mode: s.mode, tol: s.tol, zoom: s.zoom, py: s.py }); sent.delete(k); try { cut(p); } catch { /* 이 그림만 그대로 둔다 */ } } compose(); toast('같은 방법으로 다듬었어요.'); });
  // 이름으로 못 알아본 그림은 어느 칸인지 물어본다
  function ask() { const a = asking[0]; $('#ask').hidden = !a; if (!a) return; $('#askText').textContent = '이 그림은 어디에 쓸까요? 아래에서 칸을 눌러 주세요.'; $('#askLeft').textContent = `${a.name}${asking.length > 1 ? `, 남은 그림 ${asking.length}장` : ''}`; const q = $('#askPic').getContext('2d'), z = Math.min(96 / a.raw.width, 96 / a.raw.height); q.clearRect(0, 0, 96, 96); q.drawImage(a.raw, 48 - (a.raw.width * z) / 2, 48 - (a.raw.height * z) / 2, a.raw.width * z, a.raw.height * z); $('#ask').scrollIntoView?.({ block: 'nearest' }); }
  $('#askSkip').addEventListener('click', () => { asking.shift(); ask(); });
  async function take(files, slot = null) {
    files = files.filter(Boolean); if (!files.length || busy) return; const good = files.filter(isPic); if (!good.length) return err('PNG, JPG, WEBP 그림만 올릴 수 있어요.');
    if (tab !== 'pics') setTab('pics'); err(''); const say = $('#picsBusy'), used = new Set(), fails = [], id = openId; let first = null, n = 0;
    for (const f of good) {
      say.hidden = false; say.textContent = good.length > 1 ? `그림 ${++n}/${good.length} 여는 중` : '그림 여는 중'; await new Promise((r) => setTimeout(r));
      let raw; try { raw = await studio.loadUpload(f); } catch (e) { fails.push(good.length > 1 ? `${f.name}: ${e.message}` : e.message); continue; } if (id !== openId) return;
      let k = good.length === 1 && slot ? slot : stateFromName(f.name); if (k === 'walk1' && used.has(k)) k = 'walk2'; if (used.has(k)) k = null;
      if (!k && good.length === 1 && !slot && !picOf('idle') && studio.hasAlpha(raw)) k = 'idle'; // 배경이 투명하면 캐릭터 그림이다
      if (!k && slot && !used.has(slot)) k = slot;
      if (!k) { asking.push({ raw, name: f.name || '붙여 넣은 그림' }); continue; } used.add(k); if (isPaper(k)) { putPaper(k, raw); continue; } first ||= k; put(k, raw);
    }
    say.hidden = true; aim = null; if (first) select(used.has('idle') ? 'idle' : first); ask(); if (fails.length) err(fails.join(' '));
  }
  root.addEventListener('dragover', (e) => { e.preventDefault(); root.classList.add('over'); }); root.addEventListener('dragleave', (e) => { if (!root.contains(e.relatedTarget)) root.classList.remove('over'); });
  root.addEventListener('drop', (e) => { e.preventDefault(); root.classList.remove('over'); take([...(e.dataTransfer?.files || [])]); });
  addEventListener('paste', (e) => { if (root.hidden) return; const l = [...(e.clipboardData?.files || [])].filter(isPic); if (l.length) { e.preventDefault(); if (thingUi && l.length === 1) return thingUi.take(l[0]); take(l, tab === 'pics' && l.length === 1 ? aim : null); } });

  /* ── 내기 ── */
  function finish(res) {
    const was = edit, id = openId; form.classList.add('stamped'); prog('');
    return new Promise((ok) => setTimeout(() => { if (id === openId) { close(); onDone(res, !!was); } ok(); }, still.matches ? 450 : 900));
  }
  async function submit() {
    const name = val('name').trim(), handle = val('handle').trim().replace(/^.*(?:x|twitter)\.com\//i, '').replace(/^@/, '').replace(/[/?].*$/, ''), rank = val('rank');
    const bad = (n, m) => { setTab('info'); err(m); F[n].focus(); };
    if (!name) return bad('name', '이름을 적어 주세요.'); if (handle && !HANDLE_RE.test(handle)) return bad('handle', 'X 아이디는 영문, 숫자, 밑줄만 쓸 수 있어요.');
    const no = val('no').trim().toUpperCase(); F.no.value = no; if (no && !NO_RE.test(no)) return bad('no', '사번은 SC-05-002처럼 영문과 숫자를 줄표로 이어 적어 주세요.');
    if (!$('#codeRow').hidden && !val('code').trim()) return bad('code', '입장 코드를 적어 주세요.');
    const lid = val('lid').trim().toLowerCase(), lpw = val('lpw'), own = !$('#idBox').hidden && !!(lid || lpw);
    if (own) { const a = lid ? idProblem(lid) : '아이디도 적어 주세요. 로그인을 나중에 만들려면 비밀번호를 비워 주세요.', b = passProblem(lpw, lid); if (a) return bad('lid', a); if (b) return bad('lpw', b); }
    const p = { name, handle, rank, dept: rank === 'staff' ? val('dept') : 'trainee', gen: rank === 'staff' ? val('gen') : '예비', motto: val('motto').trim(), no };
    const things = Object.fromEntries(THINGS.filter((k) => exOf(k) || (edit?.sp?.[k] && !exGone.has(k))).map((k) => [k, { n: meta[k]?.n || `물건 ${THINGS.indexOf(k) + 1}`, k: THING_KINDS[meta[k]?.k] ? meta[k].k : 'thing' }]));
    const fresh = new Map([...frames].filter(([k]) => !sent.has(k))); let blobs = new Map();
    if (fresh.size) { prog('그림을 다듬는 중'); blobs = await studio.exportSet(fresh, (i, n) => prog(`그림 ${i}/${n} 다듬는 중`)); }
    for (const [k, c] of ex) if (!sent.has(k)) { prog('그림을 다듬는 중'); blobs.set(k, await studio.exportPaper(c)); }
    if (net.solo) {
      const src = {}, sp = {}; for (const [k, u] of Object.entries(edit?.src || {})) if (!gone.has(k) && !exGone.has(k)) src[k] = u; for (const [k, b] of blobs) src[k] = await asData(b); for (const k of Object.keys(src)) sp[k] = blobs.has(k) ? (edit?.sp?.[k] || 0) + 1 : edit?.sp?.[k] || 1;
      const profile = { id: 'me', ...p, look, things, sp }; store.set({ profile }); if (!(await db.setSprites(src)) && Object.keys(src).length) toast('이 브라우저에는 그림을 저장할 수 없어서, 창을 닫으면 그림이 사라져요.', 7000);
      keepBase(); return finish({ profile: { ...profile, src: db.asSrc(src) } });
    }
    // 물건 설명은 그 자리에 그림이 있어야 받아 준다. 새 물건은 그림을 올린 다음 한 번 더 보낸다
    const made = edit || joined, there = (k) => (edit?.sp?.[k] && !exGone.has(k)) || sent.has(k), late = metaNew && THINGS.some((k) => blobs.has(k)), fd = profileForm({ ...p, look, things: Object.fromEntries(Object.entries(things).filter(([k]) => there(k))) }); if (made && !metaNew) fd.delete('things'); if (val('code').trim()) fd.append('code', val('code').trim()); if (own && !made) { fd.append('lid', lid); fd.append('lpw', lpw); }
    prog('신청서 내는 중'); const r = await net.api(made ? '/api/me' : '/api/join', { method: made ? 'PUT' : 'POST', body: fd });
    if (!made) { net.token = r.token; joined = r; store.set({ token: r.token, profile: r.profile, login: r.login || '' }); $('#idBox').hidden = true; F.lpw.value = ''; } // 그림을 올리다 끊겨도 입사는 남는다
    let profile = r.profile; const keep = (x) => { profile = x.profile; if (joined) joined.profile = profile; }; finished = [profile];
    try {
      for (const k of gone) if (kept.has(k) && !blobs.has(k)) { keep(await net.api(`/api/sprite/${k}`, { method: 'DELETE' })); kept.delete(k); gone.delete(k); }
      for (const k of [...exGone]) if (exKept.has(k) && !blobs.has(k)) { keep(await net.api(`/api/sprite/${k}`, { method: 'DELETE' })); exKept.delete(k); exGone.delete(k); }
      let i = 0; for (const [k, b] of blobs) { prog(`그림 ${++i}/${blobs.size} 올리는 중`); keep(await net.api(`/api/sprite/${k}`, { method: 'PUT', body: b })); sent.add(k); }
      if (late) keep(await net.api('/api/me', { method: 'PUT', body: profileForm({ ...p, look, things }) }));
    } catch (x) { finished = [profile]; if (!edit || sent.size) $('#entrySkip').hidden = false; throw new Error(`그림을 다 올리지 못했어요. ${x.message} 한 번 더 누르면 남은 것부터 올려요.`); }
    keepBase(); return finish({ ...(joined ? { token: joined.token } : {}), profile });
  }
  // 나중에 같은 크기로 그린 동작을 더 올려도 키가 맞게 기준을 적어 둔다
  const keepBase = () => { if (frameBase && frames.size) store.set({ spriteBase: frameBase }); };
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); if (busy) return; busy = true; err(''); const go = $('#entryGo'); go.disabled = $('#entryCancel').disabled = $('#resume').disabled = true; form.classList.add('sending'); $('#entrySkip').hidden = true;
    try { await submit(); } catch (x) { err(x.message); } finally { busy = false; go.disabled = $('#entryCancel').disabled = $('#resume').disabled = false; form.classList.remove('sending'); prog(''); }
  });
  $('#entrySkip').addEventListener('click', () => { keepBase(); finish({ ...(joined ? { token: joined.token } : {}), profile: finished[0] }); });
  $('#entryCancel').addEventListener('click', () => { const b = back; close(); b?.(); }); $('#resume').addEventListener('click', onLogin); $('#f-lpw').after(eye($('#f-lpw')));

  async function loadKept(p) { // 전에 올린 그림
    const id = openId, all = await Promise.all(Object.entries(p.sp || {}).map(async ([k, v]) => [k, await loadImg(p.src?.[k] || `/api/sprite/${p.id}/${k}?v=${v}`)])); if (id !== openId) return;
    exKept = new Map(all.filter(([k, i]) => i && !(k in SPRITES))); kept = new Map(all.filter(([k, i]) => i && k in SPRITES)); const [k0, i] = [...kept].find(([k]) => k === 'idle') || [...kept][0] || [];
    if (i) { const w = i.naturalWidth || i.width, ht = i.naturalHeight || i.height, c = mk(w, ht); c.getContext('2d').drawImage(i, 0, 0); const b = studio.bounds(c), s = store.get().spriteBase; if (b) base = s?.H === ht ? { ...s, H: ht } : { figH: b.h, H: ht, size: '-', k: 1, cx: 0, real: 0, from: k0 }; }
    compose();
  }
  function close() { openId++; root.hidden = true; document.body.classList.remove('entering'); form.classList.remove('stamped'); run(false); drag = null; adjLock = 0; cv.classList.remove('dragging', 'canDrag'); asking = []; pics.clear(); frames = new Map(); ex.clear(); }
  setTab('info'); sync();
  return {
    // profile이 있으면 고치기, 없으면 새 입사. at: 처음 펼 탭 'info' | 'pics' | 'look'. goBack: 새 입사를 그만두면 돌아갈 곳(사원증 화면)
    open(profile = null, at = null, goBack = null) {
      openId++; back = goBack; ex = new Map(); exKept = new Map(); exGone = new Set(); meta = structuredClone(profile?.things || {}); metaNew = false; peek = aim = null; editThing(null); $('#thingBox').open = false; edit = profile || null; joined = null; look = cleanLook(edit?.look || defaultLook()); pics.clear(); kept = new Map(); gone = new Set(); frames = new Map(); frameBase = base = null; sent = new Set(); asking = []; sel = 'idle'; ask();
      $('#entryCancel').hidden = !edit && !back; $('#entryCancel').textContent = edit ? '그만두기' : '사원증 화면으로'; $('#resume').hidden = !!edit || !!back || net.solo; $('#entryLead').hidden = !!edit; $('#entryTitle').textContent = edit ? '사원 정보 고치기' : '입사 신청서'; $('#entryGo').textContent = edit ? '고쳐서 내기' : '입사하기'; $('#entrySkip').hidden = true; err(''); prog('');
      if (edit) { for (const k of ['name', 'handle', 'motto', 'no']) F[k].value = edit[k] || ''; form.querySelector(`[name=rank][value=${edit.rank === 'trainee' ? 'trainee' : 'staff'}]`).checked = true; if (edit.rank !== 'trainee') { F.dept.value = edit.dept; F.gen.value = edit.gen; } F.code.value = ''; }
      else { for (const k of ['name', 'handle', 'motto', 'no', 'code', 'lid', 'lpw']) F[k].value = ''; form.querySelector('[name=rank][value=staff]').checked = true; F.dept.value = 'creative'; F.gen.value = '5기'; } // 앞 사원의 정보가 남지 않게
      $('#idBox').hidden = !!edit || net.solo; F.lpw.type = 'password'; sync(); setTab(at || (edit ? 'pics' : 'info')); $('#goPics').hidden = !!edit; setPose('idle'); feed(); if (edit) loadKept(edit);
      root.hidden = false; document.body.classList.add('entering'); const w = $('#boot'); if (w) w.hidden = true; form.classList.remove('stamped'); run(true);
    },
    close,
  };
}
