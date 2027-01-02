// 게임 본체: 화면, 조작, 시점, 문, 할 일, 온라인을 하나로 묶는다.
import { makeAim } from './aim.js';
import { makeTags } from './tags.js';
import { createKeypick } from './keypick.js';
import { ARM, KEEP, bind, reaches, spotOf } from './reach.js';
import * as THREE from 'three';
import { buildSteps, stepSound, CAB } from './world/building.js';
import { Lighting, setupRenderer } from './world/light.js';
import { LF, MODE } from './world/materials.js';
import { Sky, phase } from './world/sky.js';
import { Space } from './world/physics.js';
import { Actor, Billboard, MOOD_MARK, setLens, sweepTextures, wrap, damp } from './actor.js';
import { Lifts, ORDER } from './elevator.js';
import { Npcs, npcMutter } from './npcs.js';
import { TALK } from './talk.js';
import { GameAudio } from './audio.js';
import { Net, store } from './net.js';
import { setupEntry } from './entry.js';
import { createHud } from './hud.js';
import { watchKeyboard } from './softkey.js';
import { setupInApp } from './inapp.js';
import { createTutorial } from './tutorial.js';
import { createCustomFx } from './customfx.js';
import { withSprites, clearSprites } from './localdb.js';
import * as photos from './phone/photos.js';
import { EMOTES, POSES, RANGES, OPEN_FLOORS, STICKERS, STICKER_RE, canEnter, eul, itemOf } from './shared.js';
import { kst, newYear, now as clock, tuneClock } from './time.js';
import { LOGO } from './config.js';
import * as daily from './daily.js';
import * as records from './records.js';
import * as ui from './ui.js';
import { Reflect } from './world/reflect.js';
import { Marks } from './effects.js';
import { createParty } from './party.js';
import { createGroupShot } from './groupshot.js';
import { advance, daysJobs, status } from './jobs.js';
import { broadcast, period } from './pa.js';
import { showCard } from './cardtap.js';
import { createInteract } from './interact.js';
import { createMoving } from './moving.js';
import { createGfx } from './gfx.js';
import { createBoards } from './boards.js';
import { hydrate } from './icons.js';
import { newFrame, setSharp } from './avatar.js';
import { LAMP } from './world/hall.js';
import { again, isAgain, setupGate } from './gate.js';
import { watchUpdates } from './update_check.js';
import { lensOf } from './lens.js';
import { createHorror } from './horror.js';
import { createWeather } from './weather.js';
import { account, login } from './login.js';
import { createPhone } from './phone/phone.js';
import { createPhoneProp } from './phone/prop.js';
import { createMusic } from './music.js';
import { createPosts } from './posts.js';
import { createFeed } from './feed.js';
import { createQuests } from './quests.js';
import { createMailbox } from './pc/mailbox.js';
import { createPc } from './pc.js';
import { nearestPc, withComputers } from './pcspots.js';
import { createCctv } from './cctv.js';
import { createPlay } from './play/play.js';
import { createRead } from './read/read.js';
import { withReads } from './read/spots.js';
import { READS } from './read/titles.js';
import { createOpen } from './open/open.js';
import { withOpens } from './open/spots.js';
import { createLook } from './look/look.js';
import { withLooks } from './look/plan.js';
import { createTv } from './tv/tv.js';

hydrate();
const $ = (s) => document.querySelector(s), rand = (a) => a[Math.floor(Math.random() * a.length)], V3 = THREE.Vector3, UP = { B2: 0, B1: 0, '1F': 0, '2F': 3.6, '3F': 7.2, '4F': 10.8, RF: 14.4 };
const enc = (v) => Math.max(0, Math.min(8000, Math.round((v + 40) * 100))), dec = (v) => v / 100 - 40, deg = (h) => ((Math.round(h * 180 / Math.PI) % 360) + 360) % 360, rad = (d) => wrap(d * Math.PI / 180);
const coarse = matchMedia('(pointer: coarse)').matches, saved = store.get();
const settings = { ...ui.defaultSettings(), quality: 'mid', filter: coarse ? 'low' : 'mid', ...(saved.settings || {}), ease: 0 };
// 이전 버전에서 모바일 기본값이 low 로 저장만 됐고 사용자가 직접 고른 적(picked)이 없다면 선명한 mid 로 자연스럽게 승격
if (coarse && !settings.picked && settings.quality === 'low') settings.quality = 'mid';
// fine 은 스스로 낮추는 해상도 배율, tired 는 그림자를 끈 상태, soft 는 그래픽 장치 없이 그리는 브라우저
let fine = 1, tired = false, soft = false; const plain = () => settings.quality === 'low' || settings.quality === 'lite';
const net = new Net(), audio = new GameAudio();

/* ---------- 화면 ---------- */
const canvas = $('#view'), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.06, 420); let renderer = null;
try { const g = document.createElement('canvas').getContext('webgl2'), x = g?.getExtension('WEBGL_debug_renderer_info'); if (g) soft = /basic render|swiftshader|llvmpipe|software/i.test(String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER))); g?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* 알 수 없으면 보통으로 */ }
// 그래픽 장치가 멈춰 화면을 잃은 적이 있으면(최근 30분) 더 가볍게 시작한다
const HURT = 'sajang-hurt'; let hurt = { n: 0, at: 0 }; try { hurt = { ...hurt, ...JSON.parse(sessionStorage.getItem(HURT) || '{}') }; if (Date.now() - hurt.at > 1.8e6) hurt = { n: 0, at: 0 }; } catch { /* 저장소를 못 쓰면 처음처럼 */ }
{ if (soft && !settings.picked) { settings.quality = 'lite'; settings.filter = 'off'; } if (hurt.n && !settings.picked) settings.quality = hurt.n > 1 ? 'lite' : 'low'; MODE.lite = settings.quality === 'lite'; MODE.fine = settings.quality === 'high'; if (soft) { fine = 0.6; document.documentElement.classList.add('soft'); } }
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !soft && settings.quality !== 'lite', powerPreference: coarse ? 'default' : 'high-performance' }); setupRenderer(renderer); } catch (e) { console.warn('3D를 켤 수 없음', e); }
const light = renderer && new Lighting(renderer, scene), sky = new Sky(scene), npcs = new Npcs(scene), marks = new Marks(scene), reflect = renderer && new Reflect(renderer, scene); scene.fog = new THREE.Fog('#ffffff', 400, 900);
// 그래픽 장치가 멈추면 크롬은 그림판을 하얗게 비운다. 있던 자리를 적어 두고 가벼운 설정으로 스스로 다시 연다. 거듭되면 멈추고 알려 준다
function lost(e) {
  e?.preventDefault(); if (lost.on) return; lost.on = true; G.still = true; hurt = { n: hurt.n + 1, at: Date.now(), f: me.f, x: me.pos.x, z: me.pos.z, on: !!me.prof }; try { sessionStorage.setItem(HURT, JSON.stringify(hurt)); } catch { /* 자리는 잃어도 다시 열 수는 있다 */ }
  const auto = hurt.n < 3, box = document.createElement('div'); box.id = 'lost'; box.setAttribute('role', 'alert'); const p = document.createElement('p'), b = document.createElement('button'); p.textContent = auto ? '그래픽 장치가 잠깐 멈췄어요. 가볍게 다시 열고 있어요.' : '그래픽 장치가 자꾸 멈춰요. 크롬을 껐다 켠 뒤 다시 들어와 주세요. 설정의 그래픽 품질을 낮추면 덜 멈춰요.'; b.type = 'button'; b.textContent = '다시 열기'; b.onclick = () => location.reload(); box.append(p, b); document.body.append(box); if (auto) setTimeout(() => location.reload(), 1600);
}
canvas.addEventListener('webglcontextlost', lost);
const DOTS = coarse ? { lite: 0.82e6, low: 1.2e6, mid: 1.55e6, high: 2.15e6 } : { lite: 1.35e6, low: 2.15e6, mid: 3.4e6, high: 5.5e6 }; // 품질마다 그림판에 쓰는 점의 수
const farOf = () => (horror?.active ? (fl?.F?.roof ? 58 : Math.round(Math.max(20, (scene.fog?.far || 14) * 1.45))) : fl?.F?.basement ? 85 : coarse ? 280 : 380);
function resize() { const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.fov = baseFov(); camera.far = farOf(); camera.updateProjectionMatrix(); if (!renderer) return; const dprCap = coarse ? { lite: 1.15, low: 1.45, mid: 1.65, high: 2.0 }[settings.quality] : { lite: 1.1, low: 1.5, mid: 2, high: 2 }[settings.quality]; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, dprCap, Math.sqrt(DOTS[settings.quality] / (w * h))) * fine); renderer.setSize(w, h, false); reflect.size(w, h); }
const lensNow = () => lensOf(view, innerWidth, innerHeight, settings.span, coarse), baseFov = () => lensNow().fov;
let view = [1, 3].includes(saved.view) ? saved.view : 3, yaw = 0, pitch = -0.12, dist = 3.6, shownDist = 3.6; addEventListener('resize', resize); addEventListener('orientationchange', () => { requestAnimationFrame(resize); setTimeout(resize, 200); });

let tight = false; const R = 0.24, SEAT_DROP = 0.43; // 몸 반지름, 앉은 그림의 엉덩이 높이
/* ---------- 상태 ---------- */
const me = { id: 'me', prof: null, f: '1F', pos: new V3(), vel: new V3(), y: 0, vy: 0, air: false, heading: Math.PI, move: 0, pose: null, seat: null, s: null, i: null, u: 0, actor: null, avatar: null }, people = new Map(), hidden = new Set(saved.hidden || []), keys = new Set(), stick = { x: 0, y: 0, run: false };
let fl = null, space = null, lifts = null, room = null, paused = true, loops = [], time = 0, night = false, ph = 'day', stepAt = 0, lastSend = 0, tapped = false, transit = 0, kicked = false;
const logoReady = LOGO ? new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.crossOrigin = 'anonymous'; i.src = 'assets/logo_symbol.png'; /* 그린 판의 색을 읽어 고치므로 다른 주소에서 와도 읽을 수 있게 */ }) : Promise.resolve(null); let logo = null;

const G = (window.SAJANG = {
  met(p) { daily.addTo('met', p.name); },
  net, settings, hidden, people, get me() { return me; }, get floor() { return me.f; }, get night() { return night; }, sfx: (n) => audio.play(n), audio,
  setSetting(k, v) { settings[k] = v; if (k === 'quality') { settings.picked = true; fine = 1; tired = false; } if (k === 'quality' || k === 'filter' || k === 'real' || k === 'mirror') settings.ease = 0; store.set({ settings }); if (k === 'quality' && (v === 'lite') !== MODE.lite) return again(); if (['master', 'sfx', 'ambient', 'music'].includes(k)) audio.setVolume({ [k]: v }); if (k === 'theme') { horror?.setTheme(v === 'horror'); if (v !== 'horror') { G.play?.stopEscape?.(); horror?.setStory(false); } theme(true); refreshClock(); } if (k === 'weather') { weather?.setMode(v); if (fl) dress(); refreshClock(); } if (k === 'horrorBright') horror?.setBrightness(v, true); if (k === 'quality' || k === 'filter') { applyQuality(); if (fl) dress(); } if (k === 'real') { gfx.apply(); resize(); dress(); } if (k === 'mirror') gfx.apply(); if (k === 'span') { camera.fov = baseFov(); camera.updateProjectionMatrix(); } },
  hold: (i) => IA.hold(i), offer: (to, kind) => IA.offer(to, kind), cheer: (to, k) => IA.cheer(to, k),
  onProfile(p) { Object.assign(me.prof, p); me.actor?.avatar.update(me.prof); refreshPeople(); IA.refit(); },
  hide(id, on) { on ? hidden.add(id) : hidden.delete(id); store.set({ hidden: [...hidden] }); hud.refreshChat(); boards.refresh(); G.posts.refresh(); G.feed?.refresh(); G.mail.refresh(); }, unhideAll() { hidden.clear(); store.set({ hidden: [] }); hud.refreshChat(); boards.refresh(); G.posts.refresh(); G.feed?.refresh(); G.mail.refresh(); },
  edit() { release(); entry.open(me.prof); }, swap() { if (fading) return; if (lifts.riding) return hud.toast('엘리베이터에서 내린 뒤에 바꿀 수 있어요.'); if (!store.list().length) return hud.toast('이 브라우저는 사원증을 저장하지 못해서 바꿔 들어올 수 없어요.'); endChat(); ui.close(); records.flush(); records.stop(); net.close(); leaveWorld(); hud.banner(null); prepare('1F'); lobby.open(); }, get gate() { return lobby; }, async quit() { try { if (!net.solo) await net.api('/api/me', { method: 'DELETE' }); records.stop(); net.close(); await clearSprites(); await photos.clear(); store.clear(); location.reload(); } catch (x) { hud.toast(x.message); } },
  askNotes() { net.solo ? net.emit('notes', { list: store.get().notes || [] }) : net.send({ t: 'notes' }); },
  sendNote(m) { fired('note'); if (net.solo) { const p = me.prof, n = { id: Date.now(), name: p.name, dept: p.dept, gen: p.gen, m, at: Date.now() }; store.set({ notes: [n, ...(store.get().notes || [])].slice(0, 100) }); net.emit('note', { n }); } else net.send({ t: 'note', m }); },
  fired: (k) => fired(k), dailyJobs: () => todays, dailyProg: () => daily.today().prog, marks, get hud() { return hud; },
  pickDrop: (e) => IA.pick(e), IA: null, boards: null, phone: null, lens: null, lend, snap, turn(y, p) { yaw = wrap(y); pitch = p; }, release() { release(); }, sit, stand, tap, step, get state() { return { built, fl, space, lifts, view, yaw, pitch, room, choices, chat, paused, npcs, camera, scene, renderer, light }; }, setView, look(dx, dy) { look(dx, dy); }, keys, tick: () => step(1 / 60), go: changeFloor, enterHorrorMap, prepare, ready, choose, talkTo, setPose, jump,
});
let horror = null;
function applyQuality() { if (!renderer) return; setSharp(settings.quality); const fOff = settings.filter === 'off', sh = settings.quality !== 'lite' && !tired && !fOff && !horror?.active; renderer.shadowMap.enabled = sh; light.sun.castShadow = sh; const shCap = coarse ? 1024 : 2048; light.setShadowSize(Math.min(shCap, Math.max(settings.quality === 'high' ? 2048 : 1024, gfx?.shadowSize || 1024))); scene.traverse((o) => { for (const m of [].concat(o.material || [])) m.needsUpdate = true; }); light.refresh(); gfx.apply(); resize(); }
function theme(force) { const k = kst(), m = settings.theme, isH = m === 'horror' || !!horror?.active, n = isH ? 'horror' : m === 'night' ? 'night' : m === 'day' ? 'day' : phase(k.h); if (n === ph && !force) return; ph = n; night = n === 'night' || n === 'horror'; ui.applyTheme(night); if (fl) dress(); }

/* ---------- 층 짓기와 바꾸기 ---------- */
const built = new Map(), jobs = new Map();
function prepare(f) { if (!built.has(f) && !jobs.has(f)) jobs.set(f, withLooks(withOpens(withReads(withComputers(buildSteps(f, { logo })), (i) => READS[i])))); } function ready(f) { const x = built.get(f); if (!x) return false; const l = G.look?.prep(x); return !l || l.done || performance.now() - l.at > 5000; } // 구경거리까지 지어 둔 뒤에 문을 연다
function prewarmNext() { if (!me.prof || plain() || soft || fading || jobs.size || G.gfx?.busy) return; const next = me.f === '1F' ? '2F' : me.f === '2F' ? '3F' : null; if (next && canEnter(me.prof.rank, next) && !built.has(next)) prepare(next); }
function work(ms) { if ([...jobs.keys()].every((k) => k === G.cctv?.spy)) { const x = [...built.values()].find((x) => x.looked?.job && (x === fl ? !G.gfx?.busy : !x.looked.done)); if (x && G.look.pump(x, x === fl && x.looked.done && !paused && !lifts?.riding ? 2 : ms)) return; } const spy = G.cctv?.spy, [f, job] = (spy && jobs.has(spy) ? [...jobs].find(([k]) => k !== spy) || (lifts.riding ? null : [spy, jobs.get(spy)]) : jobs.entries().next().value) || []; if (!job) return; /* CCTV 로만 보는 층은 맨 뒤 */ const end = performance.now() + ms; let r; do r = job.next(); while (!r.done && performance.now() < end); if (r.done) { jobs.delete(f); const x = r.value; x.space = new Space(x); bind(x.space, x.acts); x.used = performance.now(); G.gfx?.prep(x); built.set(f, x); evict(f); } }
function evict(keep) { const max = coarse ? 1 : settings.quality === 'high' ? 3 : 2; while (built.size > max) { const [k, x] = [...built].filter(([k]) => k !== keep && k !== me.f).sort((a, b) => a[1].used - b[1].used)[0] || []; if (!k) return; built.delete(k); G.look?.forget(x); x.group.traverse((o) => { if (o.geometry && !o.geometry.shared) o.geometry.dispose(); if (o.name === 'decal') { o.material.map?.dispose(); o.material.dispose(); } else if (o.name.startsWith('floor-')) { o.material.aoMap?.dispose(); o.material.dispose(); } }); x.lightmap.tex.dispose(); x.shade?.dispose(); } }
function dress() { if (!renderer) return; const F = fl.F, hor = !!horror?.active; light.set({ night, outdoor: !!F.roof, basement: !!F.basement, w: fl.w, d: fl.d }); LF.uLF.value = fl.lightmap.tex; LF.uLFr.value.set(...fl.lightmap.rect); LF.uLFh.value = fl.h; if (!hor) LF.uLFk.value = light.lampGain * (F.roof || F.basement ? 1 : lamp); relight(); sky.set(ph, UP[fl.f], hor ? !!F.roof : fl.f !== 'B1' && fl.f !== 'B2'); if (scene.background?.isColor) scene.background.set(fl.f === 'B1' || fl.f === 'B2' ? '#08090c' : hor ? '#040508' : ph === 'night' ? '#0a1230' : ph === 'dusk' ? '#3b4a86' : '#9fb4c6'); else scene.background = new THREE.Color(fl.f === 'B1' || fl.f === 'B2' ? '#08090c' : hor ? '#040508' : ph === 'night' ? '#0a1230' : ph === 'dusk' ? '#3b4a86' : '#9fb4c6'); reflect.floor(fl); gfx.dress(ph === 'horror' ? 'night' : ph, hor); weather?.dress(ph, fl, sky); horror?.dress(); if (camera) { const nf = farOf(); if (camera.far !== nf) { camera.far = nf; camera.updateProjectionMatrix(); } } if (audio.amb) audio.setRoom(audio.amb, { night, horror: hor }); music(); }
function useFloor(f) {
  if (!built.has(f)) { prepare(f); while (!built.has(f)) work(50); } if (fl) scene.remove(fl.group); fl = built.get(f); fl.used = performance.now(); space = fl.space; scene.add(fl.group); for (const e of people.values()) if (e.lc != null && me.f !== f) { const [x, z] = lifts.shift(e.lc, me.f, f); e.to.x += x; e.to.z += z; e.pos.x += x; e.pos.z += z; } me.f = f; me.landed = false; lifts.setFloor(fl); refreshColliders(); npcs.setFloor(fl, space); IA.floor(); moving.floor(fl); gfx.floor(fl, lifts.cars.map((c) => c.mirror)); party.floor(fl); weather?.floor(fl); dress(); marks.clear();
  if (camera) { camera.far = farOf(); camera.updateProjectionMatrix(); }
  boards.floor(fl); G.tv.floor(fl); G.look.floor(fl);
  for (const l of loops) l.stop(0.5); loops = []; const L = { server: ['server_hum', 0.5], fan: ['server_hum', 0.35], generator: ['server_hum', 0.8], hum: ['fridge_hum', 0.5] }; for (const s of fl.sounds.slice(0, 7)) { const [n, g] = L[s.name] || []; if (n) loops.push(audio.loop(n, { x: s.x, z: s.z, gain: g })); } for (const r of fl.F.rooms) if (r.sound === 'cafe') loops.push(audio.loop('cafe_murmur', { x: fl.X((r.r[0] + r.r[2]) / 2), z: fl.Z((r.r[1] + r.r[3]) / 2), gain: 0.7 }));
  room = undefined; hud.setFloor(f, fl.F.title, ''); refreshPeople(); for (const e of people.values()) if (e.f === f) e.snap = true;
}
function refreshColliders() {
  const gates = (fl?.doors || []).filter((d) => d.kind === 'gate' && d.open < 0.45).map((d) => (
    d.ax === 'x'
      ? { x: d.x, z: d.z, hw: d.w / 2 + 0.04, hd: 0.06, y0: 0, h: 1.35, ry: 0 }
      : { x: d.x, z: d.z, hw: 0.06, hd: d.w / 2 + 0.04, y0: 0, h: 1.35, ry: 0 }
  ));
  space?.setExtra([...lifts.colliders(), ...gates, ...(G.play?.solids() || [])]);
}
// 층을 옮긴다. cab: 타고 온 엘리베이터 칸, stair: {room, dir}
function changeFloor(f, cab, stair) {
  const old = fl, q0 = cab && old.cabs[cab.i]; useFloor(f); if (cab) { const q = fl.cabs[cab.i]; me.pos.x += q.x - q0.x; me.pos.z += q.z - q0.z; }
  else if (stair) { const s = fl.stairs.find((x) => x.room === stair.room && x.dir === -stair.dir); me.pos.set(s.cx, s.y, Math.max(s.ze + 0.35, s.z1 - 1.8)); yaw = 0; me.heading = Math.PI; me.vel.set(0, 0, 0); me.landed = true; }
  net.send({ t: 'floor', f, ...(cab ? { c: cab.i } : {}), x: enc(me.pos.x), y: enc(me.pos.z), z: Math.round(me.pos.y * 100), h: deg(me.heading) }); boards.ask(); sent.a = -1; me.pose = null; me.actor.setPose(null); me.seat = null; snapCam(); daily.today(); fired('floor:' + f);
}
const LOCKED = { '4F': '4층은 권한자 전용입니다. 권한이 확인되지 않습니다.', B1: '지하 1층은 관계자 외 출입 제한입니다.' }, deny = (f) => { hud.toast(OPEN_FLOORS.includes(f) ? '예비사원은 1층까지 이용할 수 있습니다.' : LOCKED[f] || LOCKED['4F'], 4000); };
function enterHorrorMap() {
  if (!me.prof) return;
  if (!horror?.active) G.setSetting('theme', 'horror');
  if (me.f === 'B2') {
    const [sx, sz] = space.snap(...fl.start);
    me.pos.set(sx, 0, sz); me.vel.set(0, 0, 0); snapCam();
    return;
  }
  prepare('B2');
  fade(() => {
    changeFloor('B2');
    const [sx, sz] = space.snap(...fl.start);
    me.pos.set(sx, 0, sz); me.vel.set(0, 0, 0); yaw = Math.PI; me.heading = 0; snapCam();
    horror?.chapterTitle('SEALED FLOOR // B2', '폐쇄 지하 기록동', '사옥 도면에서 지워진 지하 2층. 비상계단으로 1층 복귀 가능.');
  }, 'B2');
}
function takeStairs(s) {
  // 공포 모드에서는 1F 비상계단 아래로 전용 공포 맵(B2) 진입, B2에서 위로 올라가면 1F 복귀
  if (me.f === 'B2' && s.dir > 0) {
    prepare('1F');
    fade(() => { changeFloor('1F', null, s); fired('stairs'); }, '1F');
    transit = 1.5;
    return;
  }
  if (me.f === '1F' && s.dir < 0 && horror?.active) {
    prepare('B2');
    fade(() => {
      changeFloor('B2', null, s);
      fired('stairs');
      horror?.chapterTitle('SEALED FLOOR // B2', '폐쇄 지하 기록동', '녹슨 철문 너머 차가운 지하 습기가 밀려온다…');
    }, 'B2');
    transit = 1.5;
    return;
  }
  const i = ORDER.indexOf(me.f); let j = i + s.dir; const skipped = []; while (ORDER[j] && !canEnter(me.prof.rank, ORDER[j])) { skipped.push(ORDER[j]); j += s.dir; } if (!ORDER[j]) { transit = 2.5; audio.play('door_locked'); deny(skipped[0] || me.f); return; } const target = ORDER[j]; prepare(target); fade(() => { changeFloor(target, null, s); fired('stairs'); if (skipped.length) hud.toast(`${skipped[0].replace('F', '층')} 문은 잠겨 있어서 그대로 지나쳤다.`, 4500); }, target); transit = 1.5;
}
const fader = $('#fade'); let fading = false; function fade(fn, waitFloor) { if (fading) return; fading = true; fader.classList.add('on'); setTimeout(() => { const go = () => { fn(); requestAnimationFrame(() => setTimeout(() => { fader.classList.remove('on'); fading = false; }, 120)); }; if (!waitFloor || ready(waitFloor)) return go(); const t0 = performance.now(); const pump = () => { work(12); if (ready(waitFloor) || (built.has(waitFloor) && performance.now() - t0 > 1200)) return go(); requestAnimationFrame(pump); }; requestAnimationFrame(pump); }, 260); }

/* ---------- 조작 ---------- */
watchKeyboard({ onChange: () => { try { hud.fitLog(); } catch { /* 아직 화면이 다 만들어지지 않음 */ } } });
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || ''), busy = () => paused || ui.isOpen() || !!G.tutorial?.isOpen || document.body.classList.contains('entering');
const release = () => { keys.clear(); stick.x = stick.y = 0; };
// 아이폰은 손가락을 뗄 때만 소리를 켤 수 있고, 전화가 오거나 앱을 옮겨 다니면 소리가 다시 멈춘다
for (const t of ['touchend', 'click']) addEventListener(t, () => { if (audio.unlocked || me.prof) audio.unlock(); }, { capture: true, passive: true });
addEventListener('keydown', (e) => { audio.unlock(); if (busy() || typing() || e.ctrlKey || e.metaKey || e.altKey) return; const c = e.code; if (/^(Key[WASD]|Arrow|Shift|Space)/.test(c)) { keys.add(c); if (c === 'Space' || c.startsWith('Arrow')) e.preventDefault(); if (c === 'Space' && !e.repeat) jump(); return; } if (e.repeat) return; if (c === 'KeyR') IA.use(); else if (c === 'KeyG') IA.drop(); else if (c === 'KeyQ') IA.toggle(); else if (c === 'KeyV') setView(view === 1 ? 3 : 1); });
// 뗀 글쇠는 말하기 칸이나 폰 안에서 떼더라도 꼭 받는다. 놓치면 걷기가 눌린 채로 남아 다른 글쇠까지 엉뚱한 쪽으로 간다
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.key === 'Meta') release(); }, true); addEventListener('focusin', () => { if (typing()) release(); }); addEventListener('blur', release); document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
// 1인칭은 화면을 잡고 끄는 느낌(왼쪽으로 끌면 오른쪽을 본다). 3인칭은 끄는 쪽으로 시점이 돈다. 설정은 시점마다의 기본값을 뒤집는다
function look(dx, dy) { const k = 0.0042 * settings.sens * (settings.invertDrag ? -1 : 1) * (view === 1 ? 1 : -1); yaw = wrap(yaw + dx * k); pitch = Math.max(-1.25, Math.min(1.1, pitch + dy * k * 0.8)); }
// 1인칭에서 마우스를 붙잡았을 때: 왼쪽으로 움직이면 왼쪽, 위로 움직이면 위를 본다
const aim = makeAim(canvas, { first: () => view === 1 && !!me.prof, free: () => busy() || typing() || !!chat || hud.popOpen || boards.on || phone.on || !!G.lens || G.play.open, look(dx, dy) { const k = 0.0022 * (settings.sensFps ?? 1); yaw = wrap(yaw - dx * k); pitch = Math.max(-1.25, Math.min(1.1, pitch - dy * k * (settings.invertY ? -1 : 1))); },
  change(on, mine) { hud.setLocked(on); choices = []; hud.setActions([]); if (on) { if (!store.get().aimed) { store.set({ aimed: 1 }); hud.toast('마우스를 움직이면 둘러봐요. 별이 가리키는 것을 클릭하거나 E로 골라요. 커서는 Alt나 Esc로 꺼내요.', 7000); } } else if (!mine && view === 1 && !busy()) hud.toast('화면을 클릭하면 다시 둘러봐요.', 2600); },
  refused(off) { hud.toast(off ? '이 브라우저는 마우스를 붙잡지 못해요. 화면을 끌어서 둘러보세요.' : '화면을 한 번 클릭하면 마우스로 둘러봐요.', 4000); } });
let drag = null; canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => { audio.unlock(); document.activeElement?.blur?.(); if (busy()) return; if (aim.locked) { if (e.button === 0) shoot(); return; } if (view === 1 && e.pointerType === 'mouse' && aim.able && !chat && aim.ask()) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, d: 0, t: performance.now() }; try { canvas.setPointerCapture(e.pointerId); } catch {} document.body.classList.add('grab'); });
canvas.addEventListener('pointermove', (e) => { if (!drag || drag.id !== e.pointerId) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.d += Math.abs(dx) + Math.abs(dy); look(dx, dy); });
const drop = (e) => { if (!drag || drag.id !== e.pointerId) return; const t = drag; drag = null; document.body.classList.remove('grab'); if (e.type === 'pointerup' && t.d < 7 && performance.now() - t.t < 450) { if (e.pointerType !== 'mouse' || busy() || !hud.runPicked()) tap(e.clientX, e.clientY); } }; canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (!busy() && !boards.on && hud.wheel(e)) return; if (view === 1) { if (!busy() && !boards.on) IA.wheel(e); return; } dist = Math.max(1.3, Math.min(7, dist * (1 + Math.sign(e.deltaY) * 0.12))); }, { passive: false });
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function tap(x, y) {
  if (busy() || G.lens) return; ndc.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); if (G.play.acts) return void G.play.poke(ndc.x, ndc.y); ray.setFromCamera(ndc, camera); const car = inCab(); if (car) { const hit = ray.intersectObjects(lifts.copMeshes(car))[0]; if (hit && lifts.tap(car, hit.uv) !== null) return; }
  if (horror?.active) return;
  const list = []; for (const e of IA.drops.values()) if (e.b) list.push([e.b.mesh, () => { if (Math.hypot(e.x - me.pos.x, e.z - me.pos.z) < 2.4) G.pickDrop(e); else hud.toast('조금 더 가까이 가야 해요.'); }]); for (const e of people.values()) if (e.actor && e.actor.root.visible && !e.disguise) list.push([e.actor.mesh, () => openPerson(e)]); for (const n of npcs.list) if (n.ok) list.push([n.b.mesh, () => { if (Math.hypot(n.x - me.pos.x, n.z - me.pos.z) < 3.4) talkTo(n); else hud.toast('조금 더 가까이 가야 해요.', 1800); }]);
  let best = null; for (const [m, fn] of list) { const h = ray.intersectObject(m)[0]; if (h && h.distance < 14 && (!best || h.distance < best.d)) best = { d: h.distance, p: h.point, fn }; } if (best && space.ray(camera.position.x, camera.position.y, camera.position.z, best.p.x, best.p.y, best.p.z, 0, 1.5) > 0.96) best.fn();
}
// 조준점이 가리키는 것을 한다. 가까이 할 일이 없으면 그 자리의 사람이나 엘리베이터 버튼을 누른 것으로 본다
function shoot() { if (G.play.poke()) return; if (hud.runPicked()) return; const a = choices.find((c) => !/^(up|cop)/.test(c.id)); if (a) choose(a.id); else tap(innerWidth / 2, innerHeight / 2); }
function setView(n) { if (G.play?.body && n !== 3) return; view = n; if (n === 2 && fl && me.prof) roomyYaw(); if (n !== 2) store.set({ view: n }); hud.setView(n); camera.fov = baseFov(); camera.updateProjectionMatrix(); if (n === 1) pitch = Math.max(-0.4, Math.min(0.4, pitch)); snapCam(); audio.play('ui_click'); fired('view'); if (n === 1) aim.ask(); }
function jump() { if (busy() || me.air) return; if (boards.on) return boards.stop(); if (me.seat) return stand(); setPose(null); me.vy = 4.6; me.air = true; audio.play('jump', { gain: 0.6 }); }
function setPose(k, seat) { if (k === me.pose && !seat) k = me.seat ? 'sit' : null; me.pose = k; me.actor?.setPose(k); net.send({ t: 'pose', a: k, ...(me.seat && k ? { s: me.seat.n } : {}) }); if (k && k !== 'sit') { audio.play('emote_' + k); fired('pose'); } if (view === 1 && k && k !== 'sit') hud.toast('3인칭으로 바꾸면 표정이 보여요.', 2500); }
function stand(quiet) { const s = me.seat; if (!s) return; me.seat = null; let [x, z] = s.back; if (Math.hypot(x - s.x, z - s.z) > 1.6 || !clearAt(x, z)) for (let i = 0; i < 24; i++) { const a = s.h + (i >> 1) * (i % 2 ? 1 : -1) * 0.55, d = 0.55 + (i / 8 | 0) * 0.3; if (clearAt(s.x + Math.sin(a) * d, s.z + Math.cos(a) * d)) { x = s.x + Math.sin(a) * d; z = s.z + Math.cos(a) * d; break; } } me.pos.x = x; me.pos.z = z; me.pos.y = space.ground(x, z, 0.3); setPose(null); if (!quiet) audio.play('chair', { gain: 0.5 }); }
const clearAt = (x, z) => { const q = { x, y: 0, z }; space.push(q, R); return Math.hypot(q.x - x, q.z - z) < 0.02; };
// 고른 의자에 누가 있으면 조용히 바로 옆 빈 의자에 앉는다. 누구의 자리도 아니다
function sit(s) {
  if (me.seat) return; if (IA.taken(s.n)) { let best = null, bd = 3.2; fl.seats.forEach((q, n) => { const d = Math.hypot(q.x - s.x, q.z - s.z); if (n !== s.n && d < bd && Math.abs(q.y - s.y) < 0.4 && !IA.taken(n) && space.ray(me.pos.x, 1.2, me.pos.z, q.x, 1.2, q.z, 0, 1.6) >= 0.99) { bd = d; best = { ...q, n }; } }); if (!best) return; s = best; }
  me.vel.set(0, 0, 0); me.seat = { ...s, back: [me.pos.x, me.pos.z] }; seatAt(me.pos, s, me.disguise ? 1 : (me.actor?.morphScale ?? 1)); me.heading = s.h; yaw = wrap(s.h + Math.PI + (view === 3 ? 0.6 : 0)); if (view === 2) roomyYaw(); setPose('sit', true); audio.play(s.y > 0.455 ? 'chair' : 'sofa', { x: s.x, z: s.z }); fired('sit');
}
// 얼굴을 마주 보는 카메라(고를 수는 없다): 얼굴 앞이 막혀 있으면 덜 막힌 옆쪽으로 카메라를 돌린다
function roomyYaw() { let best = 0, bd = -1; for (const o of [0, 0.5, -0.5, 0.9, -0.9, 1.3, -1.3]) { const a = me.heading + Math.PI + o, t = space.ray(me.pos.x, me.pos.y + 1.2, me.pos.z, me.pos.x - Math.sin(a) * 2.6, me.pos.y + 1.45, me.pos.z - Math.cos(a) * 2.6, 0.14); if (t > bd + 0.12) { bd = t; best = o; } if (t > 0.92) break; } yaw = wrap(me.heading + Math.PI + best); }
const seatAt = (p, s, sc = 1) => {
  const onTop = sc <= 0.65;
  const drop = onTop ? 0 : Math.min(s.y, SEAT_DROP * Math.min(1.15, sc));
  const fwd = onTop ? 0.02 : 0.14;
  p.set(s.x + Math.sin(s.h) * fwd, s.y - drop, s.z + Math.cos(s.h) * fwd);
};

/* ---------- 할 일 ---------- */
// 화이트보드: 판 앞으로 다가서고(stepUp), 그만두면 카메라를 돌려준다(away)
const boards = (G.boards = createBoards({ G, scene, camera, canvas, net, me, people, hidden, audio, fired, lightAt, hud: { toast: (...a) => hud.toast(...a), offer: (o) => hud.offer(o), get popOpen() { return hud.popOpen; } }, lite: plain, space: () => space, sendNow: () => send(Date.now(), true),
  stepUp(x, z, h) { if (me.seat) stand(true); if (me.pose) setPose(null); const q = { x, y: me.pos.y, z }; space.push(q, R); me.pos.x = q.x; me.pos.z = q.z; me.vel.set(0, 0, 0); me.move = 0; me.heading = h; yaw = wrap(h + Math.PI); pitch = -0.05; }, away() { if (view === 2 && space) roomyYaw(); camera.fov = baseFov(); camera.updateProjectionMatrix(); snapCam(); } }));
const inCab = () => (fl && me.prof ? lifts.inside(me.pos) : null);
// 지금 할 수 있는 일을 가까운 순서로 모은다. 할 일이 없으면 아무것도 안 보인다
let choices = [];
function findActs() {
  if (G.play.acts) return G.play.acts;
  const hMode = !!horror?.active;
  const p = me.pos, c = inCab(), cop = !hMode && c && lifts.mine === c.i ? [['cop', '층 버튼 누르기', () => panel(c)], ...(lifts.here(c) ? [lifts.open(c) ? ['cop1', '문 열어 두기', () => lifts.hold(c, true)] : ['cop1', '문 열기', () => lifts.hold(c, true)]] : []), ...(lifts.open(c) ? [['cop2', '문 닫기', () => lifts.hold(c, false)]] : [])].map(([id, label, run]) => ({ id, label, x: p.x, z: p.z, y: 1.3, run })) : []; if (hud.busy) return cop.slice(0, 1);
  // 팔이 닿고, 마주 보고, 사이에 막힌 것이 없는 것만. 이미 떠 있던 것은 조금 더 봐주고, 터치는 조금 넉넉하게 본다. 붙잡은 1인칭은 조준점이 정한다
  const list = [], was = new Set(choices.map((q) => q.id)), fx = view === 1 ? -Math.sin(yaw) : Math.sin(me.heading), fz = view === 1 ? -Math.cos(yaw) : Math.cos(me.heading), lax = coarse ? 0.15 : 0, put = (x, z, far, o) => { if (Math.abs(x - p.x) > 2.6 || Math.abs(z - p.z) > 2.6) return; const k = (was.has(o.id) ? KEEP : 0) + lax, d = reaches(space, p, fx, fz, x, z, { far: far + k, turn: aim.locked ? -1 : (o.turn ?? 0.3) - k, low: o.low, over: o.over ? o.over + k : 0, front: o.front }); if (d < 0) return; list.push({ y: 1.05, ...o, x, z, s: d - 0.5 * (d > 0.05 ? ((x - p.x) * fx + (z - p.z) * fz) / d : 1) + (o.w || 0) }); };
  // 엘리베이터 부르기는 사람이 몰려도 누를 수 있게 한 걸음 더 멀리서, 늘 맨 앞에 뜬다
  // 출입 게이트: 닫혀 있는 가장 가까운 통로 하나에 '사원증 찍기' 표시. 걷는 쪽의 오른손 기둥에 뜬다
  if (!c && fl.F.hall && Math.abs(p.z - fl.Z(fl.F.hall.gate)) < 2.1) {
    let g = null, near = 2.05; for (const d of fl.doors) { if (d.kind !== 'gate') continue; const q = Math.hypot(d.x - p.x, d.z - p.z); if (d.open > 0.45 && d.mine && gateIn(d, p, 2)) { g = null; break; } if (q < near && d.open < 0.45 && d.unlockedUntil <= time) { near = q; g = d; } } // 이미 열린 통로 앞에서는 옆 통로를 권하지 않는다
    if (g) put(g.x + (p.z > g.z ? 0.2 : -0.2), g.z, 2, { id: 'gate:' + g.id, label: '사원증 찍기', y: 1.05, turn: -0.25, w: -1.1, run: () => openGate(g) });
  }
  const pc = c || hMode ? null : nearestPc(fl.acts, p);
  if (!c && !hMode) fl.acts.forEach((a, i) => {
    const need = a.type === 'pc' ? a === pc : a.type === 'trash' ? me.i : a.type === 'plant' ? todays.some((j) => /^화분/.test(status(j, daily.today().prog).text.split(': ')[1] || '')) : true;
    if (need) put(...spotOf(a, p), a.on ? (a.type === 'call' || a.type === 'tv' ? 1.5 : a.type === 'draw' ? 1.25 : a.type === 'pc' && me.seat ? 1.15 : ARM) : 0.8, { id: 'a' + i, low: true, front: [a.x, a.z], label: a.type === 'call' && lifts.coming() ? `엘리베이터 오는 중, 지금 ${lifts.coming()}` : a.label, run: () => doing(a), w: a.type === 'trash' ? (itemOf(me.i).k === 'trash' ? -0.4 : 0.6) : a.type === 'tv' ? 0.3 : a.type === 'call' ? -1 : a.type === 'look' ? (a.auto ? 0.3 : -0.1) : -0.25 });
  });
  if (!c) {
    G.play.find(put);
    if (!hMode) { IA.find(put, me.seat); G.tv.find(put, me.seat); G.music.find(put); }
  }
  if (!hMode) {
    for (const n of npcs.list) if (n.ok && !n.moving) { put(n.x, n.z, 1.35, { over: 2.1, id: 'n' + n.npc.id, label: `${n.npc.name}에게 말 걸기`, y: 1.25, run: () => talkTo(n) }); if (me.i && itemOf(me.i).k !== 'trash') put(n.x, n.z, 1.3, { over: 2, id: 'g' + n.npc.id, label: `${n.npc.name}에게 ${itemOf(me.i).n} 건네기`, y: 1.25, run: () => giveNpc(n), w: 0.12 }); }
    for (const e of people.values()) if (e.f === me.f && e.actor && !e.disguise && !hidden.has(e.id)) { put(e.pos.x, e.pos.z, 1.35, { over: 2, id: 'p' + e.id, label: `${e.prof.name} 사원 명함 보기`, y: 1.25, run: () => openPerson(e), w: 0.05 }); if (me.i && itemOf(me.i).k !== 'trash') put(e.pos.x, e.pos.z, 1.3, { over: 2, id: 'q' + e.id, label: `${e.prof.name} 사원에게 ${itemOf(me.i).n} 건네기`, y: 1.25, run: () => IA.offer(e.id, 'item'), w: 0.1 }); }
  }
  // 밤 옥상에서는 언제든 불꽃놀이를 쏠 수 있다. 공포 모드에서는 비활성
  const outRoof = !hMode && party.canFire && (!room || room.open);
  const baseP = { x: p.x, z: p.z, y: p.y + 1.2 };
  const fireAct = outRoof && { ...baseP, id: 'fire', label: party.open ? '불꽃놀이 더 쏘기' : '불꽃놀이 쏘기', run: () => party.launch() };
  const stopAct = outRoof && party.manual && { ...baseP, id: 'firestop', label: '불꽃놀이 끄기', run: () => party.stopFire() };
  const joy = party.open && { ...baseP, id: 'cheer', label: '다 같이 환호하기', run: () => party.cheer() };
  const grpAct = party.open && renderer && (party.manual || party.since > 15_000) && { ...baseP, id: 'group', label: '단체 사진 찍기', run: () => group.shoot() };
  const all = [fireAct, joy, grpAct, stopAct].filter(Boolean), first = !!joy && !party.manual && party.since < 90_000, cap = (l, n) => (first ? [...all, ...l] : [...l.slice(0, n - all.length), ...all]).slice(0, n);
  if (c) return [...cop, ...(aim.locked ? aimed(list) : list.sort((a, b) => a.s - b.s))].slice(0, 6); // 엘리베이터 안에서는 버튼이 먼저, 그다음이 같이 탄 사원
  if (aim.locked) return cap(aimed(list), 5); list.sort((a, b) => a.s - b.s); if (me.seat) { // 컴퓨터 앞에 앉으면 켜기가 먼저다. 일어나기는 걷기만 해도 된다
    list.unshift({ id: 'up', label: '일어나기', x: p.x, z: p.z, y: p.y + 1.2, run: () => stand() }); const j = pc ? list.findIndex((q) => q.id === 'a' + fl.acts.indexOf(pc)) : -1; if (j > 0) list.unshift(...list.splice(j, 1));
  } return cap(list, 9);
}
// 1인칭에서 붙잡은 동안에는 조준점 가까이에 있는 것만 남긴다
const sight = new THREE.Vector3(); function aimed(list) {
  camera.getWorldDirection(sight); const c = camera.position, out = []; for (const a of list) { const x = a.x - c.x, y = a.y - c.y, z = a.z - c.z, t = x * sight.x + y * sight.y + z * sight.z; if (t < 0.05 && Math.hypot(x, z) > 0.12) continue; const k = Math.max(0, t), dy = y - sight.y * k, off = Math.hypot(x - sight.x * k, z - sight.z * k, dy * 0.45); if (off < 0.62) { a.s = off + (a.w || 0) * 0.3; out.push(a); } }
  out.sort((a, b) => a.s - b.s); const l = out.filter((a) => a.s < out[0].s + 0.32); if (me.seat) l.push({ id: 'up', label: '일어나기', x: me.pos.x, z: me.pos.z, y: me.pos.y + 1.2, run: () => stand() }); return l.slice(0, 4);
}
function choose(id) { if (busy()) return; const a = choices.find((q) => q.id === id); if (!a) return; a.run(); choices = []; hud.setActions([]); }
function placeChoices() { if (!choices.length || document.body.classList.contains('entering')) return; if (aim.locked) return hud.placeActions(innerWidth / 2, innerHeight / 2, 1); const a = choices[0]; pt.set(a.x, a.y, a.z).project(camera); if (a.id === 'up' || /^cop/.test(a.id) || a.id === 'cheer' || a.id === 'group' || a.id === 'fire' || a.id === 'firestop' || pt.z > 1) pt.set(0.12, 0, 0); hud.placeActions(Math.max(-0.92, Math.min(0.92, pt.x)) * innerWidth / 2 + innerWidth / 2, (1 - Math.max(-0.8, Math.min(0.85, pt.y))) / 2 * innerHeight, pt.x >= -0.05 ? 1 : -1); }
function doing(a) {
  const at = { x: a.x, z: a.z }, z = { name: room?.name || fl.F.title, act: a }; fired('act:' + a.type); if (IA.doing(a, () => { release(); ui.items(z, G); })) return; if (a.sfx) audio.play(a.sfx, at); if (a.type === 'call') { if (horror?.active) { audio.play('elevator_denied', at); hud.toast('정전으로 엘리베이터가 멈춰 있어요. 비상계단을 이용하세요.', 3000); return; } audio.play('elevator_call', at); lifts.call(); prewarmNext(); return; }
  release(); if (a.type === 'exit') { daily.clockOut(); ui.dayLog(G, { leaving: true }); } else ({ board: () => G.pc.open('board'), pc: () => G.pc.open(a.app), pass: ui.pass, log: ui.dayLog, cards: ui.cardBinder, notes: ui.notes, draw: () => boards.start(a.board), wish: () => party.wishes.open(), read: () => G.read.shelf(a), look: () => G.look.show(a) })[a.type]?.(G);
}
const panel = (c) => { if (horror?.active) return hud.toast('정전으로 엘리베이터가 작동하지 않아요.', 2600); release(); ui.elevator(G, { floors: [...ORDER].reverse().map((f) => ({ f, name: TITLES[f][0], rooms: TITLES[f][1], locked: canEnter(me.prof.rank, f) ? null : OPEN_FLOORS.includes(f) ? '예비사원은 1층까지 이용할 수 있습니다.' : LOCKED[f], here: f === me.f && lifts.here(c), lit: !!c.lit?.includes(f) })), onPick: (f) => { ui.close(); lifts.pick(c, f); } }); };
// 엘리베이터가 나를 두고 갈 때: 문 앞에 세운다. 누구도 칸이 없는 자리에 남지 않는다
let putOut = 0; function eject(c, why) { const q = fl.cabs[c.i]; me.pos.set(q.x + Math.max(-0.4, Math.min(0.4, me.pos.x - q.x)), 0, q.front + q.side * 0.75); me.vel.set(0, 0, 0); me.air = false; snapCam(); if (putOut > time) return; putOut = time + 3; audio.play('elevator_denied', { gain: 0.6 }); hud.toast({ full: '만원이에요. 다음 엘리베이터를 타거나 계단으로 가세요.', rank: '예비사원은 1층까지라서 문이 닫히기 전에 내렸어요.', horror: '정전으로 엘리베이터 운행이 중단됐어요. 비상계단을 이용하세요.' }[why] || '엘리베이터가 막 떠났어요.', 4000); }
const TITLES = { RF: ['옥상층', '옥상정원, 휴게 벤치'], '4F': ['경영진 구역', '권한자 전용'], '3F': ['특수사업부, 기록관리실', '문서 보관실, 자료 열람실'], '2F': ['일반업무 구역', '전략기획실, 크리에이티브팀'], '1F': ['공용시설', '로비, 카페, 편의점, 휴게실'], B1: ['지하 시설', '관계자 외 출입 제한'], B2: ['폐쇄 지하 기록동', '공포 전용 봉쇄 구역'] };
// 간부(NPC)와 이야기하기. 대답을 고르면 다음 말이 달라진다
let chat = null; const visits = new Map();
function talkTo(n) {
  const T = TALK[n.npc.id]; if (!T) return; release(); const v = visits.get(n.npc.id) ?? Math.floor(Math.random() * T.start.length); visits.set(n.npc.id, v + 1); chat = { n, T }; n.nod = 0.5; audio.play('chat_pop', { x: n.x, z: n.z }); const h = Math.atan2(n.x - me.pos.x, n.z - me.pos.z); if (!me.seat) me.heading = h; fired('npc'); fired('npc:' + n.npc.id); node(T.start[v % T.start.length], true);
}
function speak(line, replies) { const { n } = chat, my = chat; n.say = { m: line, t: 7 }; n.nod = 0.35; hud.talk({ name: n.npc.name, dept: n.npc.dept, img: n.b.img, line, replies: replies.map(([text, , sub]) => ({ text, sub })), onReply(i) { if (chat !== my) return; audio.play('ui_click'); const to = replies[i][1]; if (typeof to === 'function') to(); else if (to) node(to); else endChat(); }, onClose: () => { chat = null; } }); }
function node(id, first) { const { T } = chat, q = T.nodes[id]; if (!q) return endChat(); const r = q.r.map(([t, to]) => [t, to]); if (first) { r.push(['오늘 할 일 있어요?', askWork]); if (me.i && itemOf(me.i).k !== 'trash') r.push([`${itemOf(me.i).n} 드릴게요`, () => { const n = chat.n; giveNpc(n); }]); } speak(q.say, r); }
function askWork() { const { T } = chat, d = daily.today(), j = todays.map((q) => status(q, d.prog)).find((q) => !q.done); speak(j ? T.work.replace('{job}', j.text.split(': ').pop()) : T.nowork, [['다녀올게요', null], ['다른 얘기도 해요', T.start[(visits.get(chat.n.npc.id) || 0) % T.start.length]]]); }
function endChat() { if (!chat) return; const { n, T } = chat; n.say = { m: T.bye, t: 4 }; chat = null; hud.said({ name: n.npc.name, img: n.b.img }, T.bye); hud.talk(null); }
function giveNpc(n) { const it = itemOf(me.i), i = me.i, T = TALK[n.npc.id]; if (!it) return; IA.act(me, 'give'); IA.hold(null); audio.play('plastic_rustle', { x: n.x, z: n.z }); marks.burst(n.x, 1.6, n.z, '♥', 5); daily.bump('given'); fired(`npc:${n.npc.id}:${typeof i === 'string' ? i : 'thing'}`); chat = { n, T }; speak(T.gift[it.k] || T.gift.thing, [['맛있게 드세요', null], ['또 올게요', null]].slice(it.k === 'thing' ? 1 : 0)); }
const openPerson = (e) => { if (horror?.active) return hud.toast('공포 모드에서는 명함을 열 수 없어요.', 2200); release(); ui.personCard(e, G); };

/* 오늘의 업무: 부서와 날짜마다 다르다 */
let todays = [], jobDay = ''; function planJobs() { todays = daysJobs(me.prof, net.solo); jobDay = `${daily.today().date}${me.prof.dept}${me.prof.rank}`; showJobs(); }
const showJobs = () => hud.setTasks(todays.map((j) => status(j, daily.today().prog)));
function fired(k) {
  if (!me.prof) return;
  G.quests?.fire(k);
  if (!todays.length) return; const d = daily.today(); if (jobDay !== `${d.date}${me.prof.dept}${me.prof.rank}`) planJobs(); const l = advance(todays, d.prog, k); if (!l.length) return; for (const { job, step, done, last } of l) if (done) { d.jobs.push(job.name); audio.play('stamp'); const n = todays.filter((j) => status(j, d.prog).done).length; hud.toast(n === todays.length ? '오늘의 업무를 전부 처리했어요! 퀘스트 앱에서 보상을 받아 보세요.' : `업무 처리: ${job.name} (${n}/${todays.length})`, 4600); if (n === todays.length) setTimeout(() => audio.play('success'), 400); marks.burst(me.pos.x, me.pos.y + 1.4, me.pos.z, '★', 9); } else if (last) { audio.play('pen'); hud.toast(`다음: ${job.steps[step + 1].t}`, 4200); } daily.touch(); showJobs(); G.quests?.refresh?.();
}

/* 사내 방송과 시간대 조명 */
let mood = period(), heard = ''; function announce() {
  const b = broadcast(), p = period(); if (p.name !== mood.name) { mood = p; lampTo = p.k; relight(); } if (!b || b.key === heard || !me.prof || paused) return; heard = b.key; audio.play('pa_chime', { gain: 0.8 }); setTimeout(() => { hud.banner(`사내 방송  ${b.text}`, [], 11000); hud.log('사내 방송', b.text, true); }, 1500);
}
let lamp = mood.k, lampTo = mood.k; function relight() { if (!light || !fl || fl.F.roof || horror?.active) return; light.hemi.color.set(mood.color); light.hemi.intensity = (night ? 0.28 : 0.5) * mood.hemi + (MODE.lite ? 0.75 : 0); }
function dimmer(dt) { if (Math.abs(lamp - lampTo) > 0.002) lamp = damp(lamp, lampTo, 1.2, dt); if (light && !horror?.active) LF.uLFk.value = light.lampGain * (fl.F.roof || fl.F.basement ? 1 : lamp); }

/* ---------- 문 ---------- */
const doorWho = [];
// 게이트: 사원증을 찍은 통로만 열린다. 통로 안에 누가 있으면 닫히지 않으므로 날개에 끼거나 갇히지 않는다
const gateIn = (d, p, long = 0.95) => (p.y || 0) < 1.2 && Math.abs(p.x - d.x) < d.w / 2 + 0.13 && Math.abs(p.z - d.z) < long;
let gateSide = 0, bumpAt = 0, bumpFor = 0;
function openGate(d) {
  const into = me.pos.z > d.z; d.dir = into ? 1 : -1; d.unlockedUntil = time + 5; d.mine = true; d.no = 0;
  audio.play('autodoor_open', { x: d.x, z: d.z, gain: 0.7 }); if (into && !tapped) gate(true); else tapCard(into ? '출입이 확인되었습니다' : '퇴장 확인되었습니다');
}
// 날개 앞에서 계속 밀고 있으면 사원증부터 찍으라고 알린다
function nudgeGate(dt) {
  const d = fl.doors.find((g) => g.kind === 'gate' && g.open < 0.45 && gateIn(g, me.pos, 0.55)); if (!d || Math.hypot(me.vel.x, me.vel.z) < 0.3 || Math.sign(me.pos.z - d.z) !== -Math.sign(me.vel.z)) { bumpFor = 0; return; }
  bumpFor += dt; if (bumpFor < 0.35 || bumpAt > time) return; bumpAt = time + 6; d.no = time + 1.1; audio.play('badge_denied', { gain: 0.7 }); hud.toast(coarse ? '사원증 찍기를 누르면 게이트가 열려요.' : '사원증을 찍어 주세요. E를 누르면 게이트가 열려요.', 3200);
}
function updateDoors(dt) {
  doorWho.length = 0; doorWho.push(me.pos);
  for (const e of people.values()) if (e.f === me.f && e.actor) doorWho.push(e.pos);
  if (!horror?.active) for (const n of npcs.list) if (n.moving) doorWho.push(n); for (const q of G.play.movers()) doorWho.push(q);
  let gateColChanged = false;
  for (const d of fl.doors) {
    if (d.kind === 'gate') {
      const holdingMe = d.open > 0.3 && gateIn(d, me.pos); let other = G.play.acts && gateIn(d, me.pos, 1.35) ? me.pos : null; /* 숨바꼭질을 하는 동안에는 찍지 않아도 열린다 */ for (let i = 1; i < doorWho.length; i++) if (gateIn(d, doorWho[i], d.want ? 1.15 : 1.35)) { other = doorWho[i]; break; } // 다른 사원과 간부는 다가오면 열린다
      if (d.mine && !holdingMe && d.open > 0.9 && Math.sign(me.pos.z - d.z) === -d.dir) { d.mine = false; d.unlockedUntil = Math.min(d.unlockedUntil, time + 0.5); } // 지나갔으면 곧 닫는다
      const w = d.unlockedUntil > time || holdingMe || other ? 1 : 0; if (w !== d.want) { d.want = w; if (w && d.unlockedUntil <= time && other) { if (d.open < 0.05) d.dir = other.z > d.z ? 1 : -1; audio.play('autodoor_open', { x: d.x, z: d.z, gain: 0.4 }); } else if (!w) audio.play('autodoor_close', { x: d.x, z: d.z, gain: 0.45 }); }
      d.lamp(w ? LAMP.go : d.no > time ? LAMP.no : LAMP.idle);
      if (Math.abs(d.open - d.want) >= 0.001) { const shut = d.open < 0.45; d.open = Math.max(0, Math.min(1, d.open + (d.want ? dt / 0.35 : -dt / 0.5))); if (shut !== (d.open < 0.45)) gateColChanged = true; d.swing(d.open * d.open * (3 - 2 * d.open), d.dir || 1); }
      continue;
    }
    const r = d.kind === 'auto' ? 2.3 : d.kind === 'stall' ? 0.95 : 1.25; let near = null; if (!d.lock) for (const p of doorWho) if ((p.y || 0) < 1.2 && Math.hypot(p.x - d.x, p.z - d.z) < r + (d.want ? 0.35 : 0)) { near = p; break; } else ; else if (Math.hypot(me.pos.x - d.x, me.pos.z - d.z) < 0.8 && !(d.told > time)) { d.told = time + 6; audio.play('door_locked', d); hud.toast(d.lock); }
    const w = near ? 1 : 0; if (w !== d.want) { d.want = w; const S = { auto: ['autodoor_open', 'autodoor_close'], stall: ['stall_open', 'stall_latch'] }[d.kind] || ['door_open', 'door_close']; if (w) { audio.play(S[0], d); if (d.kind !== 'auto') { const l = d.leaves[0], front = d.ax === 'x' ? near.z - d.z : near.x - d.x; d.dir = l.only || (d.ax === 'x' ? (front > 0 ? 1 : -1) : (front > 0 ? 1 : -1)); } if (d.card && near === me.pos) { const side = Math.sign(d.ax === 'x' ? near.z - d.z : near.x - d.x); if (side === (d.hall || side) && !(d.grace > time)) tapCard(); d.grace = time + 8; } } else if (d.open > 0.4) setTimeout(() => audio.play(S[1], d), d.kind === 'auto' ? 0 : 260); }
    if (Math.abs(d.open - d.want) < 0.001) continue; d.open = Math.max(0, Math.min(1, d.open + (d.want ? dt / (d.kind === 'auto' ? 0.9 : 0.42) : -dt / (d.kind === 'auto' ? 1.1 : 0.6)))); const e = d.open * d.open * (3 - 2 * d.open);
    for (const l of d.leaves) if (d.kind === 'auto') { const s = -l.sign * l.lw * 0.93 * e; if (d.ax === 'x') l.hinge.position.x = l.pos.x + s; else l.hinge.position.z = l.pos.z + s; } else l.hinge.rotation.y = l.base + (d.dir || 1) * l.sign * 1.5 * e;
  }
  if (gateColChanged) refreshColliders();
  // 어떻게 지나갔든(뛰어넘거나 앞사람을 따라 들어가도) 게이트 안쪽으로 들어서면 출근이 남는다
  const line = fl.F.hall && fl.Z(fl.F.hall.gate), side = line === undefined ? 0 : Math.sign(me.pos.z - line); if (side) { nudgeGate(dt); if (side < 0 && gateSide > 0 && !tapped) gate(true); } gateSide = side;
}
// 사원증 찍기: 등록한 사원증 그림이 있으면 그 그림이 나온다
function tapCard(text) { audio.play('badge_ok'); showCard(me.prof, text); }
function gate(instant) { const who = me.prof; tapped = true; const run = () => { if (me.prof !== who) return; const first = daily.clockIn(); tapCard(`${kst().hm} ${first ? '출근' : '다시 입장'}`); fired('clock'); if (first) setTimeout(() => me.prof === who && hud.toast(`${who.name} 사원, 출근이 기록되었습니다. 지금은 ${mood.name}입니다.`, 4200), 1500); }; instant ? run() : setTimeout(run, 350); }
G.leave = () => { audio.play('badge_ok'); showCard(me.prof, `${daily.today().out} 퇴근`); fade(() => { if (me.f !== '1F') changeFloor('1F'); me.seat = null; setPose(null); me.pos.set(fl.start[0], 0, fl.d / 2 + 2.2); me.vel.set(0, 0, 0); me.heading = 0; yaw = Math.PI; tapped = false; snapCam(); hud.toast('수고하셨습니다. 조심히 들어가십시오.', 5000); }); };

/* ---------- 나 움직이기 ---------- */

function updateMe(dt) {
  let ix = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + stick.x, iy = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) + stick.y; if (view === 2) ix = -ix; /* 카메라가 마주 보므로 화면의 오른쪽은 캐릭터의 왼쪽이다 */ if (busy() || fading) ix = iy = 0; const len = Math.hypot(ix, iy); if (len > 1) { ix /= len; iy /= len; }
  if (me.seat) { if (len > 0.3) stand(); else { seatAt(me.pos, me.seat, me.disguise ? 1 : (me.actor?.morphScale ?? 1)); me.move = 0; return; } } const B = G.play.body; if (B?.held) { me.vel.set(0, 0, 0); me.move = 0; return; }
  if (B?.drive) { B.drive(dt, ix, iy, keys, stick, space, yaw); return; }
  if (boards.on && len > 0.3) boards.stop(); // 걸으면 그리기를 그만둔다
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || stick.run, sp = (run ? 4.7 : 2.35) * (B?.k || 1) * Math.min(1, len || 0), fx = -Math.sin(yaw), fz = -Math.cos(yaw), tx = (fx * iy - fz * ix) * sp, tz = (fz * iy + fx * ix) * sp, k = me.air ? 3 : 14; me.vel.x = damp(me.vel.x, tx, k, dt); me.vel.z = damp(me.vel.z, tz, k, dt);
  if (len > 0.05 && me.pose) setPose(null);
  const v = Math.hypot(me.vel.x, me.vel.z), n = Math.max(1, Math.ceil(v * dt / 0.1)); for (let i = 0; i < n; i++) { me.pos.x += me.vel.x * dt / n; me.pos.z += me.vel.z * dt / n; B ? B.push(space) : space.push(me.pos, R); }
  const g = space.ground(me.pos.x, me.pos.z, me.pos.y); me.gy = g; if (me.air) { me.vy -= 13.5 * dt; me.pos.y += me.vy * dt; if (me.pos.y <= g && me.vy < 0) { me.pos.y = g; me.air = false; me.actor.land = Math.min(1, -me.vy * 0.16); me.vy = 0; audio.play('land', { gain: 0.6 }); audio.play(stepOf(), { gain: 0.8 }); } } else if (g < me.pos.y - 0.32) { me.air = true; me.vy = 0; } else me.pos.y = damp(me.pos.y, g, 18, dt);
  if (v > 0.25 && len > 0.05) { const h = Math.atan2(me.vel.x, me.vel.z); me.heading = wrap(me.heading + wrap(h - me.heading) * (1 - Math.exp(-14 * dt))); }
  else if (horror?.active && horror.torch && !me.seat) { const h = wrap(yaw + Math.PI); me.heading = wrap(me.heading + wrap(h - me.heading) * (1 - Math.exp(-10 * dt))); }
  me.move = me.air ? 3 : v > 0.35 && len > 0.05 ? (v > 3.2 ? 2 : 1) : 0;
  if (!me.air && me.move) { stepAt += v * dt; if (stepAt > (me.move === 2 ? 1.15 : 0.72)) { stepAt = 0; audio.play(stepOf(), { gain: me.move === 2 ? 1 : 0.62 }); } }
  if (me.landed && Math.abs(me.pos.y) < 1.1) me.landed = false; if (transit > 0) transit -= dt; else if (!me.landed) for (const s of fl.stairs) if (me.pos.x > s.x0 && me.pos.x < s.x1 && me.pos.z > s.ze + 0.35 && Math.abs(me.pos.y - s.y) < 0.3) { takeStairs(s); break; }
}
const stepOf = () => (inCab() ? 'step_marble' : me.gy > 0.25 && !fl.ramps.some((r) => me.pos.x > r.x0 && me.pos.x < r.x1 && me.pos.z > r.z0 && me.pos.z < r.zEnd) ? 'step_wood' : room?.stair ? 'step_concrete' : room ? stepSound(room.f) : 'step_concrete');
// 자리마다 다른 빛을 캐릭터에도 준다 (배열 재사용으로 프레임당 GC 제거)
const _lit = [0, 0, 0];
function lightAt(x, z) {
  if (horror?.tintActor(_lit, x, z)) return _lit;
  const lm = fl.lightmap.at(x, z), o = !!fl.F.roof && !room?.id?.match(/evhall|storage/), out = o || (fl.f === '1F' && z > fl.d / 2), k = night ? 0.62 : 0.5;
  let br, bg, bb;
  if (out) { if (night) { br = 0.36; bg = 0.4; bb = 0.56; } else if (ph === 'dusk') { br = 0.86; bg = 0.72; bb = 0.68; } else { br = 1; bg = 1; bb = 1; } }
  else if (night) { br = 0.5; bg = 0.48; bb = 0.47; } else { br = 0.66; bg = 0.65; bb = 0.64; }
  _lit[0] = Math.min(1.04, br + lm[0] * k); _lit[1] = Math.min(1.03, bg + lm[1] * k); _lit[2] = Math.min(1.02, bb + lm[2] * k);
  return _lit;
}

/* ---------- 카메라 ---------- */
const camTo = new V3(), pivot = new V3(); let camSnap = true, shoulder = 0.3, sway = 0, camScale = 1; const snapCam = () => { camSnap = true; };
function updateCam(dt) {
  const p = me.pos, cp = Math.cos(pitch), fx = -Math.sin(yaw) * cp, fy = Math.sin(pitch), fz = -Math.cos(yaw) * cp;
  const wantScale = me.disguise ? 1 : (me.actor?.morphScale ?? 1);
  camScale = camSnap ? wantScale : damp(camScale, wantScale, 10, dt);
  const sitY = me.seat ? (camScale <= 0.65 ? 0 : -0.12) : 0;
  const bob = settings.shake ? Math.sin(me.actor.ph0 * 2) * (view === 1 ? 0.018 : 0.006) * Math.min(1.2, camScale) * (sway = damp(sway, me.move && me.move < 3 ? 1 : 0, 9, dt)) : 0, shake = settings.shake && lifts.riding ? (Math.random() - 0.5) * 0.004 : 0;
  const car = view === 3 ? inCab() : null, fov = baseFov() + (car ? 11 : 0); if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = camSnap ? fov : Math.abs(camera.fov - fov) < 0.4 ? fov : damp(camera.fov, fov, 7, dt); camera.updateProjectionMatrix(); }
  // 엘리베이터 안은 좁아서, 보는 쪽 반대편 천장 구석에서 다 같이 내려다본다
  if (car) {
    const q = fl.cabs[car.i], bx = Math.sin(yaw), bz = Math.cos(yaw), m = (CAB.w / 2 - 0.15) / Math.max(Math.abs(bx), Math.abs(bz)), k = camSnap ? 1 : 1 - Math.exp(-9 * dt); camTo.set(q.x + bx * m, 1.95, q.z + bz * m); camera.position.lerp(camTo, k); camera.position.y += shake; camera.lookAt(q.x - bx * 0.5, 1.02 + pitch * 1.3, q.z - bz * 0.5); camSnap = tight = false; shownDist = 1.2; me.actor.show(!me.disguise);
    if (me.actor) me.actor.u.uFade.value = damp(me.actor.u.uFade.value, Math.hypot(me.pos.x - camera.position.x, me.pos.z - camera.position.z) < 0.55 ? 0.25 : 1, 9, dt);
    for (const e of people.values()) if (e.actor) e.actor.u.uFade.value = damp(e.actor.u.uFade.value, Math.hypot(e.pos.x - camera.position.x, e.pos.z - camera.position.z) < 0.55 ? 0.25 : 1, 9, dt); return;
  }
  const open = room?.open || (!room && me.f === '1F') || (fl.F.roof && !room);
  const ceilMe = inCab() ? CAB.h - 0.16 : room?.stair ? 5.2 : open ? 99 : fl.high(p.x, p.z) - 0.14;
  if (view === 1) { const eyeH = Math.max(0.24, (1.4 + sitY) * camScale); const y = Math.min(ceilMe, p.y + eyeH + bob); camera.position.set(p.x, y + shake, p.z); camera.lookAt(p.x + fx, y + fy + shake, p.z + fz); me.actor.show(false); for (const n of npcs.list) n.b.u.uFade.value = 1; const cab = !!inCab(); for (const e of people.values()) if (e.actor) e.actor.u.uFade.value = cab && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < 0.5 ? 0.3 : 1; /* 코앞에 붙은 얼굴이 화면을 다 가리지 않게 */ return; }
  const pivH = Math.max(0.22, (1.22 + sitY) * camScale);
  pivot.set(p.x, Math.min(ceilMe - 0.06, p.y + pivH + bob), p.z); shoulder = damp(shoulder, view === 3 ? (chat ? 0.85 : 0.3) * Math.max(0.5, Math.min(1.25, camScale)) : 0, 5, dt); pivot.x += Math.cos(yaw) * shoulder; pivot.z -= Math.sin(yaw) * shoulder; { const q = space.ray(p.x, pivot.y, p.z, pivot.x, pivot.y, pivot.z, 0.16); if (q < 1) { pivot.x = p.x + (pivot.x - p.x) * q; pivot.z = p.z + (pivot.z - p.z) * q; } } const s = view === 2 ? 1 : -1, distK = 0.52 + 0.48 * camScale, D = (view === 2 ? Math.min(dist, 2.7) : dist * lensNow().far) * distK, vy = view === 2 ? 0.1 - fy * 0.9 : -fy; camTo.set(pivot.x + fx * s * D, pivot.y + (view === 2 ? vy * D * 0.6 : vy * D) + (view === 3 ? 0.12 * Math.min(1.2, camScale) : 0), pivot.z + fz * s * D);
  camTo.y = Math.max(camTo.y, space.base(camTo.x, camTo.z) + Math.min(0.3, 0.12 + 0.18 * camScale)); // 계단을 내려갈 때 뒤쪽 바닥에 묻히지 않게 (작은 변신 시 낮은 시야 허용)
  LF.uNear.value.set(p.x, p.y + Math.max(0.22, (1 + sitY) * camScale), p.z, me.disguise ? 0 : 1);
  // 벽 뒤로 카메라가 나가지 않게 당긴다
  let t = space.ray(pivot.x, pivot.y, pivot.z, camTo.x, camTo.y, camTo.z, 0.14); if (t * D < 1.2) for (const up of [0.45, 0.9]) { const q = space.ray(pivot.x, pivot.y + 0.25, pivot.z, camTo.x, camTo.y + up, camTo.z, 0.12); if (q > t + 0.2) { camTo.y += up; t = q; break; } } const top = inCab() ? CAB.h - 0.2 : room?.stair ? 5.2 : open ? 99 : fl.high(camTo.x, camTo.z) - 0.14, bot = space.base(camTo.x, camTo.z) + Math.min(0.16, 0.08 + 0.08 * camScale); if (camTo.y > top) t = Math.min(t, (top - pivot.y) / (camTo.y - pivot.y)); if (camTo.y < bot) t = Math.min(t, (bot - pivot.y) / (camTo.y - pivot.y)); t = Math.max(0.05, t); const want = D * t;
  // 계단이나 문틈처럼 뒤에 자리가 없으면 뒤통수로 화면을 채우지 않고 잠깐 눈높이로 본다. 자리가 나면 돌아온다
  const tightLim = (tight ? 1.25 : 0.9) * Math.min(1, distK);
  tight = view === 3 && want < tightLim; if (tight) { shownDist = 0.3; camSnap = false; camera.position.set(p.x, Math.min(ceilMe, p.y + Math.max(0.24, (1.42 + sitY) * camScale) + bob + shake), p.z); camera.lookAt(p.x + fx, camera.position.y + fy, p.z + fz); } else {
   shownDist = camSnap || want < shownDist ? want : damp(shownDist, want, 5, dt); camSnap = false; camera.position.lerpVectors(pivot, camTo, Math.min(1, shownDist / D)); camera.position.y += shake; camera.lookAt(pivot.x, pivot.y + (view === 3 ? 0.1 * Math.min(1.2, camScale) : 0.02 * camScale), pivot.z); }
  const cut = Math.min(2.2, Math.hypot(camera.position.x - p.x, camera.position.z - p.z) - 0.3);
  const fadeBody = (b) => { if (!b?.root.visible) return; const q = b.root.position; b.u.uFade.value = damp(b.u.uFade.value, Math.hypot(q.x - camera.position.x, q.z - camera.position.z) < cut ? 0 : 1, 9, dt); };
  for (const n of npcs.list) fadeBody(n.b); for (const e of people.values()) fadeBody(e.actor);
  const minShow = 0.75 * Math.min(1, 0.5 + 0.5 * camScale);
  me.actor.show(!me.disguise && !tight && shownDist > minShow); me.actor.u.uFade.value = Math.min(1, Math.max(0, (shownDist - minShow) / 0.2));
}

/* ---------- 다른 사원 ---------- */
function putPerson(p) { let e = people.get(p.id); if (!e) { e = { id: p.id, prof: p, pos: new V3(), to: new V3(), heading: 0, hTo: 0, move: 0, pose: null, s: null, i: null, u: 0, f: p.f || '1F', sf: p.f || '1F', lc: null, at: 0, go: 0 }; people.set(p.id, e); } Object.assign(e.prof, p); return e; }
// 엘리베이터에 탄 사람은 그 사람의 층(sf) 좌표로 온다. 지금 층의 같은 칸 자리로 옮겨 둔다
function setAt(e, m, snap) { e.to.set(dec(m.x), (m.z || 0) / 100, dec(m.y)); if (e.lc != null && e.sf !== me.f) { const [x, z] = lifts.shift(e.lc, e.sf, me.f); e.to.x += x; e.to.z += z; } e.at = performance.now(); e.go = 0; if (m.h !== undefined && m.h !== null) e.hTo = rad(m.h); if (snap) { e.pos.copy(e.to); e.heading = e.hTo; } }
// 층, 탄 칸, 자세, 자리를 한꺼번에 맞춘다 (welcome, join, floor, ride)
function settle(e, m, snap) { e.sf = m.f; e.lc = m.lc ?? null; e.f = e.lc === null ? m.f : lifts.floorOf(e); e.pose = m.a ?? null; e.s = m.s ?? null; e.move = 0; setAt(e, m, snap); }
// 서버는 방향이 바뀔 때만 알려 준다. 그 사이는 걷던 방향과 속도로 이어 그린다
const SPEED = [0, 2.35, 4.7, 0], CROWD = { lite: 14, low: 22, mid: 45, high: 90 }, nearPeople = [];
function updatePeople(dt, cam) {
  if (renderer) setLens(camera, renderer.domElement.height);
  const near = nearPeople, now = performance.now(); near.length = 0; for (const e of people.values()) if (e.f === me.f && !hidden.has(e.id)) { e.d2 = (e.pos.x - cam.x) ** 2 + (e.pos.z - cam.z) ** 2; near.push(e); } near.sort((a, b) => a.d2 - b.d2); const max = CROWD[settings.quality]; crowd = near.length;
  for (const e of people.values()) if (e.actor && (e.f !== me.f || hidden.has(e.id))) { e.actor.dispose(); e.actor = null; IA.leave(e); e.avatar = null; }
  for (let i = 0; i < near.length; i++) {
    const e = near[i], age = (now - e.at) / 1000, moving = (e.move === 1 || e.move === 2) && age < 2.4; if (moving && age < 1.3) { const v = SPEED[e.move] * dt, x = e.to.x + Math.sin(e.hTo) * v, z = e.to.z + Math.cos(e.hTo) * v; if ((e.go += v) < 6 && space.ray(e.to.x, 0.9, e.to.z, x + Math.sin(e.hTo) * 0.2, 0.9, z + Math.cos(e.hTo) * 0.2, 0, 0.5) >= 1) { e.to.x = x; e.to.z = z; const b = space.base(x, z); if (b) e.to.y = b; } }
    if (e.s != null && fl.seats[e.s]) { const s = fl.seats[e.s]; seatAt(e.to, s, e.disguise ? 1 : (e.actor?.morphScale ?? 1)); e.hTo = s.h; }
    if (e.snap || e.pos.distanceTo(e.to) > 4) { e.pos.copy(e.to); e.snap = false; } const k = 1 - Math.exp(-(e.move === 2 ? 10 : 8) * dt); e.pos.x += (e.to.x - e.pos.x) * k; e.pos.z += (e.to.z - e.pos.z) * k; e.pos.y += (e.to.y - e.pos.y) * (1 - Math.exp(-14 * dt)); e.heading = wrap(e.heading + wrap(e.hTo - e.heading) * (1 - Math.exp(-10 * dt)));
    if (i >= max + (e.actor?.root.visible ? 3 : 0)) { e.actor?.show(false); continue; } if (!e.actor) { if (made >= 3) continue; made++; e.actor = new Actor(scene, e.prof, { k: near.length > 30 ? 0.34 : 0.5, lazy: true }); e.avatar = e.actor.avatar; e.actor.setPose(e.pose); IA.setHand(e, e.i, e.u); if (e.mf) G.custom?.syncRemote?.(e); }
    const a = e.actor; a.show(!e.disguise); a.pos.copy(e.pos); a.heading = e.heading; a.move = e.move && age > 2.4 ? 0 : e.move; a.setPose(e.gest?.k || e.pose); const lodN = coarse ? 10 : 24; if (i > lodN && (tick + i) % 2) { a.pos.copy(e.pos); a.place(e.pos.x, e.pos.y, e.pos.z, cam.x, cam.z, e.pos.y); continue; } const eSc = e.disguise ? 1 : (a.morphScale ?? 1); a.update(i > lodN ? dt * 2 : dt, cam, e.s != null ? (eSc <= 0.65 && fl.seats[e.s] ? fl.seats[e.s].y : e.pos.y + SEAT_DROP - 0.43) : Math.min(e.pos.y, space.ground(e.pos.x, e.pos.z, e.pos.y + 0.1)), lightAt(e.pos.x, e.pos.z)); if (moving && i < 6) { e.st = (e.st || 0) + dt * (a.move === 2 ? 4.2 : 3); if (e.st > 1) { e.st = 0; audio.play('step_carpet', { x: e.pos.x, z: e.pos.z, gain: 0.5 }); } }
  }
}
let crowd = 0, made = 0;
function refreshPeople() { const n = people.size + (me.prof ? 1 : 0); hud.setPeople([...(me.prof ? [{ id: me.prof.id, prof: me.prof, f: me.f }] : []), ...[...people.values()].map((e) => ({ id: e.id, prof: e.prof, f: e.lc == null ? e.f : e.sf }))]); hud.setOnline(net.solo ? 'solo' : net.live ? 'on' : 'down', n); }

/* ---------- 이름표와 말풍선 ---------- */
const pt = new V3(), tags = makeTags($('#tags'), { camera, space: () => space, view: () => view, blocks: () => hud.blocks(), dim: (x, z) => (horror?.active ? horror.lightLevel(x, z) : 1), sticker: (tok) => G.custom?.urlOf(tok) }), tag = tags.tag; G.tags = tags;
function updateTags(dt) {
  camera.updateMatrixWorld(); // 그리기 전이라 앞 화면의 카메라가 남아 있다. 돌아볼 때 이름표가 한 박자 늦게 따라오지 않게
  const live = (e) => { if (e.sayT > 0) e.sayT -= dt; if (e.stT > 0) e.stT -= dt; return [e.sayT > 0 ? e.say : '', e.stT > 0 ? e.stamp : '']; }, top = (a) => { const sc = a.disguise ? 1 : (a.actor?.morphScale ?? 1); return a.pos.y + (a.seat || a.s != null ? 1.5 : 1.72) * sc + (sc < 0.7 ? 0.12 : 0); }; for (const e of people.values()) if (e.actor) { const [m, s] = live(e); if (e.disguise) continue; if (e.d2 < 130 || m) tag(e.id, e.pos.x, top(e), e.pos.z, e.prof.name, ui.badge(e.prof), m, s); } if (view !== 1) { const [m, s] = live(me); if ((m || s) && !me.disguise) tag('me', me.pos.x, top(me) + 0.04, me.pos.z, '', '', m, s); } else live(me);
  const now = Date.now(); if (!horror?.active) for (const n of npcs.list) { if (!n.ok) continue; if (n.say && (n.say.t -= dt) <= 0) n.say = null; const m = chat?.n === n ? '' : n.say?.m || (Math.hypot(n.x - me.pos.x, n.z - me.pos.z) < 6 && !n.moving && chat?.n !== n ? npcMutter(n.npc, n.i, now) : '') || ''; tag('n:' + n.npc.id, n.x, (n.b.ph || 1.7) + 0.1, n.z, n.npc.name, n.npc.dept, m, '', true); }
  for (const t of [IA, G.read, G.music, G.play]) t.tags((k, x, y, z, n, q) => tag(k, x, y, z, n, q, '', ''));
  tags.finish(dt);
}

/* ---------- 한 걸음 ---------- */
let tick = 0, movingFrame = false;
let sub = false; function step(dt) {
  if (!fl) return; dt = Math.min(dt, 0.05); time += dt; tick++; aim.tick(); made = 0; newFrame(); if (!sub && (paused || lifts.riding || fading || !movingFrame)) work(paused ? 14 : lifts.riding ? 8 : fading ? 10 : 2.0); if (!sub && !G.still) { G.cctv.tick(); gfx.tick(dt); } const now = clock();
  if (!paused) {
    updateMe(dt); lifts.update(dt, me.pos); updateDoors(dt); const r = fl.roomAt(me.pos.x, me.pos.z) , q = inCab(); if (r !== room) { room = r; const nm = r ? r.name : '정문 앞'; hud.setFloor(me.f, fl.F.title, nm); if (r && !r.stair && !/hall|roof/.test(r.id)) daily.addTo('rooms', `${me.f} ${nm}`); if (r) fired('room:' + r.id); if (r?.stair) prewarmNext(); } const amb = q ? 'cabin' : room ? (room.stair ? 'hall' : room.amb) : 'outdoor'; if (amb !== audio.amb) { audio.amb = amb; audio.setRoom(amb, { night, horror: !!horror?.active }); music(); }
    if (tick % (coarse ? 9 : 6) === 0) { choices = busy() || chat || boards.on || G.lens ? [] : findActs(); hud.setActions(choices.map(({ id, label }) => ({ id, label }))); if (chat && Math.hypot(chat.n.x - me.pos.x, chat.n.z - me.pos.z) > 3.6) endChat(); const w = lifts.called; if (w && w.f === me.f && !w.told && performance.now() - w.at > 15_000) { w.told = true; if (lifts.coming() && !q) hud.toast('엘리베이터가 붐벼요. 바로 옆 계단이 더 빠를 수 있어요.', 4500); } } send(now);
  }
  if (me.actor) { LF.uNear.value.w = 0; boards.on ? boards.cam(dt) : G.lens ? G.lens.cam(dt) : updateCam(dt); if (!boards.on && !G.lens) horror?.applyCamera(camera); const a = me.actor; a.pos.copy(me.pos); a.heading = me.heading; a.move = me.move; a.vy = me.vy; a.setPose(me.gest?.k || me.pose); const vis = a.root.visible; const meSc = me.disguise ? 1 : (a.morphScale ?? 1); a.update(dt, camera.position, me.air ? Math.min(me.gy ?? 0, me.pos.y) : me.seat ? (meSc <= 0.65 ? me.seat.y : 0) : me.pos.y, lightAt(me.pos.x, me.pos.z)); a.show(vis && !me.disguise); } else orbit(dt);
  for (const e of people.values()) if (e.lc != null) e.f = lifts.floorOf(e); updatePeople(dt, camera.position); npcs.update(dt, now, camera.position, lightAt, !!horror?.active); IA.update(dt, G.lens ? 2 : view); moving.update(dt); boards.update(dt); G.play.update(dt); G.read.update(dt, G.lens ? 2 : view); G.phProp.update(dt, G.lens ? 2 : view); G.music.update(dt); G.look.update(dt); if (!sub) { G.tv.update(); updateTags(dt); if (!paused) placeChoices(); } dimmer(dt); horror?.update(dt); weather?.update(dt); moodMarks(dt); marks.update(dt, camera); party.update(dt, now, !!me.prof && !paused); audio.setListener(camera.position.x, camera.position.z, yaw + (view === 2 ? Math.PI : 0)); if (tick % 600 === 0) sweepTextures(); if (!sub && !(tick % 60 && behind())) { gfx.before(dt); draw(); }
}
// 책이나 서랍을 들여다보는 동안 뒤의 3D 는 멈춘 그림으로 둔다. 그래야 책장이 부드럽게 넘어간다
const DLG = document.querySelector('#dlg'), behind = () => DLG.open && DLG.classList.contains('read');
// 멀리 있는 잔소품(잎사귀·데칼·종이·고무 등)은 방 너머로 보이지 않을 거리에서 숨겨 2·3층 가구 밀집 구역의 드로우콜을 아낀다
const SMALL = new Set(['leafBig', 'leafBush', 'leafGrass', 'leafFlower', 'decal', 'paper', 'rubber', 'soil', 'stem']); let far = null; const MID = new V3();
function thin() { const hor = !!horror?.active; if (!fl) return; if (MODE.fine && !hor) { if (far?.hor) { for (const o of far.list) o.visible = true; far.hor = false; far.at = null; } return; } if (far?.fl !== fl) { far = { fl, list: [] }; fl.group.traverse((o) => { if (o.isMesh && SMALL.has(o.name) && o.geometry.boundingSphere?.radius < 8.5) far.list.push(o); }); } const p = camera.position; if (far.at && far.hor === hor && far.at.distanceToSquared(p) < 0.75) return; (far.at ||= new V3()).copy(p); far.hor = hor; const lim = hor ? Math.min(coarse ? 13 : 16, (scene.fog?.far || 14) + 1.5) : MODE.lite ? 14 : coarse ? 16 : 19, wallMin = hor ? 5.2 : coarse ? 6.5 : 7.5, indoor = !fl.F.roof && !!space; for (const o of far.list) { const b = o.geometry.boundingSphere; const d = p.distanceTo(MID.copy(b.center).applyMatrix4(o.matrixWorld)) - b.radius; o.visible = d < lim && !(indoor && b.radius < 4.5 && d > wallMin && space.walled(p.x, p.z, MID.x, MID.z, 1.3, true)); } }
// 컴퓨터를 켠 동안 뒤에 어둡게 비치는 사옥은 가끔만 그린다. CCTV 를 그린 프레임은 구석에 그 그림이 남으므로 꼭 덮는다
let shot = 0; function draw() { if (!renderer || G.still || horror?.jumping || (lobby.shut && tick > 4)) return; if (G.pc.on) { const n = G.cctv.stats.n; if (tick % (G.pc.calm ? 20 : 4) && n === shot) return; shot = n; } thin(); gfx.draw(); G.lens?.afterDraw?.(); }
// 사내폰 카메라(phone/viewfinder.js)가 켜져 있는 동안 시점을 빌려 준다. n: 1 뒷카메라, 2 앞카메라. 카메라 자리는 l.cam(dt) 이 정하고, 저장해 둔 시점은 그대로다
let lent = 0; function lend(l, n) { if (l && !G.lens) lent = view; const was = G.lens; G.lens = l; if (l) view = n; else if (was) { view = lent; if (view === 2 && space && me.prof) roomyYaw(); camera.clearViewOffset(); camera.fov = baseFov(); camera.updateProjectionMatrix(); snapCam(); } }
// 화면의 네모(px)만 그림판에 꽉 차게 그려 옮긴다. 렌더 타깃을 새로 만들지 않고, 그림판은 그 품질에서 쓰던 점의 수까지만 잠깐 키운다
function snap({ x, y, w, h }) {
  if (!renderer || !fl || lost.on) return null; const v = { x: 0, y: 0 }; if (camera.view?.enabled) { v.x = camera.view.offsetX; v.y = camera.view.offsetY; } const k = Math.min(1600 / Math.max(w, h), Math.sqrt(DOTS[settings.quality] / (w * h))), pr = renderer.getPixelRatio(), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  camera.setViewOffset(innerWidth, innerHeight, v.x + x, v.y + y, w, h); renderer.setSize((c.width + 0.5) / pr, (c.height + 0.5) / pr, false); gfx.draw(); c.getContext('2d').drawImage(renderer.domElement, 0, 0);
  camera.setViewOffset(innerWidth, innerHeight, v.x, v.y, innerWidth, innerHeight); renderer.setSize(innerWidth, innerHeight, false); draw(); audio.play('camera_shutter'); fired('photo'); if (room) fired('photo:' + room.id); if (fl.F.roof) fired('photo:roof'); return c;
}
let orb = 0; function orbit(dt) { orb += dt * 0.05; const x = Math.sin(orb) * 3, z = fl.d / 2 - 3.6; camera.position.set(x, 1.9, z); camera.lookAt(x * 0.2, 1.35, 0); }
// 감정 표시(음표, 눈물, 하트...)를 머리 위로 띄운다
let moodT = 0; function moodMarks(dt) { if ((moodT += dt) < 0.55) return; moodT = 0; const emit = (e) => { const g = MOOD_MARK[e.pose]; if (g && e.actor?.root.visible && (e.actor.avatar.custom || Math.random() < 0.5)) marks.float(e.pos.x, e.pos.y + 1.45, e.pos.z, g); }; emit(me); for (const e of people.values()) emit(e); }
// 방향이나 속도가 바뀌면 바로, 곧게 걷는 동안은 띄엄띄엄 보낸다. 사람이 많을수록 더 아낀다
let sent = { x: 0, z: 0, h: 0, a: 0, y: 0 };
function send(now, force) {
  if (net.solo) return; const p = me.pos, a = me.move, gap = now - lastSend, h = me.disguise ? me.spin || 0 : a === 1 || a === 2 ? Math.atan2(me.vel.x, me.vel.z) : me.heading, beat = people.size > 120 ? 1000 : people.size > 40 ? 700 : 450; if (!force) { if (me.seat) return; if (gap < 90) return; const turn = Math.abs(wrap(h - sent.h)), off = Math.hypot(p.x - sent.x, p.z - sent.z); if (a === sent.a && !(a ? turn > 0.21 && gap > 160 || gap > beat : turn > 0.35 && gap > 300 || off > 0.05 && gap > 200 || Math.abs(p.y - sent.y) > 0.05)) return; }
  lastSend = now; sent = { x: p.x, z: p.z, y: p.y, h, a }; net.send({ t: 'move', x: enc(p.x), y: enc(p.z), z: Math.max(-400, Math.min(800, Math.round(p.y * 100))), h: deg(h), a: force && me.pose ? 0 : a });
}
const party = (G.party = createParty({ scene, camera, audio, net, me, people, hidden, marks, pose: (k) => setPose(k), lite: plain, night: () => night || !!newYear(), toast: (m, ms) => hud.toast(m, ms) })), group = createGroupShot({ G, camera, me, people, hidden });
let radioCh = 'auto';
G.radio = { get ch() { return radioCh; }, set(ch) { radioCh = ch || 'auto'; music(); }, refresh: () => music() };
function music() { if (horror?.active) return audio.setMusic('horror'); if (G.music?.activeBgm) return audio.setMusic(G.music.activeBgm); if (radioCh !== 'auto') return audio.setMusic(radioCh === 'off' ? null : radioCh); audio.setMusic(audio.amb === 'cabin' ? 'elevator' : fl?.F.roof ? (night ? 'night' : 'roof') : night ? 'night' : me.f === '1F' || me.f === '4F' ? 'lobby' : null); }

/* ---------- 화면 표시 ---------- */
const hud = createHud(G, {
  onChat: (G.say = (m, r) => { me.say = m; me.sayT = 6; hud.log(me.prof.name, m, false, me, r); net.send({ t: 'chat', m, r }); if (r === 'near' && !net.solo && ![...people.values()].some((e) => e.f === me.f && e.pos.distanceTo(me.pos) < 7)) hud.toast('주변에 듣는 사원이 없어요.', 2200); daily.bump('chats'); audio.play('chat_pop', { gain: 0.6 }); }), onEmote(k) { const isStk = STICKERS.includes(k); const val = isStk ? G.custom?.stickerToken(k) : EMOTES[k]; if (!val) return; me.stamp = val; me.stT = isStk ? 3.5 : 3; net.send({ t: 'emote', e: k }); audio.play('stamp', { gain: 0.6 }); }, onPose: (k) => { if (!busy()) setPose(k); }, onView: setView, onChoose: choose, onJump: jump,
  onMenu(n) { release(); ({ pass: () => ui.pass(G), cards: () => ui.cardBinder(G), log: () => ui.dayLog(G), settings: () => ui.settings(G), tutorial: () => tutorial.open(true), keys: () => ui.keys(G), edit: () => G.edit(), swap: () => G.swap(), things: () => ui.myThings(G), people() {} })[n]?.(); }, onMove(x, y) { stick.x = x; stick.y = y; if (!busy() && Math.hypot(x, y) > 0.96) { stick.run = true; } else if (Math.hypot(x, y) < 0.8) stick.run = false; audio.unlock(); }, onLook: (dx, dy) => { if (!busy()) look(dx * 1.25, dy * 1.25); }, onRun(b) { stick.run = b; }, onTap: (x, y) => tap(x, y), onUse: () => { if (!busy()) IA.use(); }, onDrop: () => { if (!busy()) IA.drop(); }, onSlot: (n) => { if (!busy()) IA.slot(n); }, onStow: () => { if (!busy()) IA.toggle(); },
});
const phone = (G.phone = createPhone(G)); G.custom = createCustomFx({ G, net, me, people, hidden, audio, marks }); G.custom.onChange(() => hud.refreshCustom?.()); const tutorial = (G.tutorial = createTutorial({ touch: () => coarse || $('#hud')?.classList.contains('touch'), sfx: G.sfx, onToast: (m, ms) => hud.toast(m, ms) })); horror = G.horror = createHorror({ scene, camera, light, renderer, audio, me, fl: () => fl, space: () => space, fx: () => G.gfx?.fx, net, people, hidden, view: () => view, onChange: (on) => { if (on) endChat(); boards.setHorror(on); if (renderer && light) { const sh = !on && settings.quality !== 'lite' && !tired && settings.filter !== 'off'; renderer.shadowMap.enabled = sh; light.sun.castShadow = sh; if (!on) { light.refresh(); gfx?.apply(); } } theme(true); if (!on && me.f === 'B2') { prepare('1F'); fade(() => { changeFloor('1F'); const [sx, sz] = space.snap(...fl.start); me.pos.set(sx, 0, sz); snapCam(); }, '1F'); } }, onExit: () => { G.setSetting('theme', 'auto'); hud.toast('공포 모드를 끄고 일반 사옥으로 돌아왔어요.', 2800); }, onBright: (v) => { settings.horrorBright = v; store.set({ settings }); } }); if (settings.horrorBright != null) horror.setBrightness(settings.horrorBright, true); if (settings.theme === 'horror') horror.setTheme(true); G.phProp = createPhoneProp({ G, net, me, people, hidden, audio, scene, camera, lightAt }); G.music = createMusic({ G, scene, camera, audio, net, me, people, hidden, marks, hud, space: () => space, enc, dec }); G.posts = createPosts(G); G.feed = createFeed(G); G.quests = createQuests(G); G.mail = createMailbox(G); G.pc = createPc(G);
const gfx = (G.gfx = createGfx({ scene, renderer, camera, settings, light, sky, reflect, npcs, me, people, hidden, lightAt, space: () => space, isHorror: () => !!horror?.active, things: () => [...IA.drops.values()].flatMap((e) => e.b || []) }));
const weather = (G.weather = createWeather({ scene, camera, light, audio, fl: () => fl, me, isHorror: () => !!horror?.active, clock }));
weather.setMode(settings.weather || 'auto');
const moving = createMoving({ audio, marks, me, people, camera, now: clock });
const IA = (G.IA = createInteract({ read: (i) => G.read.open(i), open: (a, told) => G.open.show(a, told), scene, camera, audio, hud, net, me, people, hidden, marks, lightAt, fired, inCab, sit, toy: (a, e) => moving.touch(a, e), space: () => space, floor: () => fl, sendNow: () => send(Date.now(), true), room: () => room, met: (p) => G.met(p), hooray: (e) => G.party.heard(e), firework: (e, n) => G.party.heardFire(e, n), tv: (id) => { release(); G.tv.open(id); }, fitTv: (x) => G.tv.attach(x) }));
lifts = new Lifts(scene, { audio, inCab, disabled: () => !!horror?.active, rides: () => me.prof?.rank === 'staff', locked: (f) => !me.prof || !canEnter(me.prof.rank, f), deny, prepare, ready, changeFloor: (f, c) => { changeFloor(f, c); fired('lift'); }, eject, refreshColliders, send: (m) => net.send(m), live: () => !net.solo && net.live, clock });
G.read = createRead({ G, hud, net, me, people, hidden, audio, scene, camera, lightAt, fired, free: () => !!me.prof && !paused && !fading && !boards.on });
G.look = createLook({ G, hud, me, audio, fired, camera, free: () => !!me.prof && !paused && !fading && !boards.on });
G.open = createOpen({ G, hud, me, audio, fired, free: () => !!me.prof && !paused && !fading && !boards.on });
G.play = createPlay({ G, hud, net, me, people, hidden, audio, marks, fired, scene, camera, lightAt, enc, dec, sendNow: () => send(Date.now(), true), space: () => space, fl: () => fl, inCab, remesh: refreshColliders, light: () => light, renderer: () => renderer });
G.tv = createTv({ G, camera, net, me, people, hidden, audio, fired, built, soft, quality: () => settings.quality, space: () => space, fl: () => fl, sendNow: () => send(Date.now(), true) });
// 글쇠로 메뉴와 창 고르기. 다른 글쇠 처리(놀이, 폰)를 먼저 보게 맨 뒤에 둔다
G.pick = createKeypick({ root: $('#hud'), menu: hud.menu, talk: hud.talkPick, closeAll: () => hud.closeAll(), locked: () => aim.locked, ready: () => !!me.prof && !paused && !boards.on, click: (gain) => audio.play('ui_click', { gain: gain || 1 }), chat: { get open() { return hud.chat.open; }, scroll(d) { const l = document.querySelector('.hcList:not([hidden])'); l?.scrollBy({ top: d * l.clientHeight * 0.7 }); } } });
G.cctv = createCctv({ shade: (x) => gfx.lend(x), scene, renderer, light, sky, npcs, lifts, reflect, net, me, people, hidden, built, prepare, seatAt, setAt, UP, IA, things: () => [...IA.drops.values()].flatMap((e) => e.b || []), now: () => ({ ph, night, view, lamp, mood }), shut: () => G.play.seeking > 0 });

/* ---------- 서버에서 온 소식 ---------- */
const given = new Set(), P = (id) => people.get(id);
watchUpdates({ net, reload: () => again() });
net.on('welcome', (m) => { hud.banner(null); if (m.rec) records.hello(m.rec); for (const [id, e] of people) if (!m.people.some((p) => p.id === id)) { e.actor?.dispose(); IA.leave(e); boards.leave(e); people.delete(id); } me.id = m.id; Object.assign(me.prof, m.me); if (m.lifts) { lifts.load(m.lifts, true); lifts.again(); } me.actor.avatar.update(me.prof); store.set({ profile: m.me }); hud.refreshCustom?.(); for (const p of m.people) { const { f, x, y, z, h, a, i, u, s, d, r, ph, fl, mf, lc, ...prof } = p, e = putPerson(prof); settle(e, p, true); IA.setHand(e, i, u); } const held = me.i, mine = held && (typeof held === 'string' ? held : held.o === me.id ? held.s : null); IA.welcome(m); if (!m.bag && mine && mine !== 'emptycup' && mine !== 'wrapper') net.send({ t: 'hold', i: mine }); if (me.seat) setPose('sit', true); else if (me.pose) setPose(me.pose, true); refreshPeople(); sent.a = -1; });
net.on('join', ({ p }) => { const { f, x, y, z, h, a, i, u, s, d, r, ph, fl, mf, lc, ...prof } = p, e = putPerson(prof); settle(e, p, true); IA.setHand(e, i, u); hud.log('', `${p.name} 출근`, true, e); refreshPeople(); });
net.on('leave', ({ id }) => { const e = P(id); if (!e) return; hud.log('', `${e.prof.name} 퇴근`, true, e); e.actor?.dispose(); IA.leave(e); boards.leave(e); people.delete(id); refreshPeople(); });
net.on('moves', (m) => { for (const [id, x, y, z, h, a] of m.l) { const e = P(id); if (!e) continue; setAt(e, { x, y, z, h }); if (a) { e.pose = null; e.s = null; } e.move = a; } });
net.on('pose', (m) => { const e = P(m.id); if (!e) return; e.pose = m.a; e.s = m.s ?? null; if (m.a) e.move = 0; if (e.s === null && m.a === null) e.to.y = Math.max(0, e.to.y); if (m.a && e.f === me.f && !hidden.has(e.id) && m.a !== 'sit') audio.play('emote_' + m.a, { x: e.pos.x, z: e.pos.z }); });
net.on('floor', (m) => { const e = P(m.id); if (!e) return; const along = e.lc !== null && e.lc === (m.lc ?? null) && e.lc === lifts.mine; settle(e, m, !along); refreshPeople(); });
net.on('ride', (m) => { const e = P(m.id); if (e) settle(e, m, m.f !== me.f); });
net.on('lifts', (m) => lifts.load(m));
net.on('lift', (m) => { if (m.k === 'no') return lifts.refused(m); if (m.k === 'go' && lifts.mine === m.c) hud.toast(`${P(m.id)?.prof.name || '다른'} 사원이 ${m.f} 버튼을 눌렀어요.`, 2500); });
net.on('chat', (m) => { const e = P(m.id); if (!e || hidden.has(m.id)) return; const here = e.f === me.f; if (here) { if (e.pos.distanceTo(me.pos) < 6) G.met(e.prof); e.say = m.m; e.sayT = 6; } hud.log(e.prof.name, m.m, false, e, RANGES[m.r] ? m.r : 'floor'); if (hud.chat.hears(m.r)) audio.play('chat_pop', here ? { x: e.pos.x, z: e.pos.z } : { gain: 0.35 }); });
net.on('emote', (m) => { const e = P(m.id); if (e && !hidden.has(m.id)) { const isStk = typeof m.e === 'string' && STICKER_RE.test(m.e); e.stamp = isStk ? m.e : (EMOTES[m.e] || ''); e.stT = isStk ? 3.5 : 3; audio.play('stamp', { x: e.pos.x, z: e.pos.z, gain: 0.5 }); } });
net.on('hold', (m) => { if (m.id === me.id) return IA.got(m.i, m.u); const e = P(m.id); if (e) { if (e.actor) IA.setHand(e, m.i, m.u); else { e.i = m.i; e.u = m.u; } } });
for (const [k, f] of Object.entries(IA.on)) net.on(k, f);
net.on('profile', ({ p }) => { if (p.id === me.id) { Object.assign(me.prof, p); me.actor?.avatar.update(me.prof); refreshPeople(); return; } const e = P(p.id); if (e) { Object.assign(e.prof, p); e.actor?.avatar.update(e.prof); refreshPeople(); } });
net.on('give', (m) => { if (hidden.has(m.from)) return; G.met(m.p); const isNew = daily.keepCard(m.p), had = given.has(m.from); audio.play('card_swish'); hud.log('', `${m.p.name} 사원의 명함을 받았어요`, true, { id: m.from, prof: m.p }); hud.toast(isNew ? `${m.p.name} 사원의 명함을 명함첩에 넣었어요.` : `${m.p.name} 사원이 새 명함을 건넸어요.`); if (P(m.from) && !had) { given.add(m.from); hud.banner(`${m.p.name} 사원에게 내 명함도 건넬까요?`, [{ text: '건네기', onClick: () => G.offer(m.from, 'card') }, { text: '나중에', onClick() {} }]); } });
net.on('error', (m) => { if (m.code === 'seat') { const s = me.seat; if (s) { stand(true); const e = [...people.values()].find((q) => q.f === me.f && q.s === s.n); if (e || !busySeat.has(s.n)) { busySeat.add(s.n); setTimeout(() => busySeat.delete(s.n), 1500); sit(s); } } return; } if (m.code === 'auth') { const s = store.get(); if (s.token && s.token !== net.token) { net.token = s.token; return connect(); } net.close(); records.stop(); if (!s.login) store.set({ token: null, profile: null }); else records.wipe().then(daily.forget); net.token = null; leaveWorld(); if (!lobby.open()) entry.open(null); else if (s.login) { lobby.say('이 기기는 로그아웃됐어요.'); return logIn({ id: s.login, text: OUT }); } } else if (['banned', 'full', 'rate'].includes(m.code)) { net.stop = m.code !== 'rate'; hud.banner(m.message); } hud.toast(m.message); });
net.on('down', () => { hud.banner('연결이 끊겨서 다시 잇고 있어요.'); refreshPeople(); });
net.on('kick', (m) => { kicked = true; hud.banner(m.message, [{ text: '여기서 다시 들어가기', onClick: () => { kicked = false; connect(); } }]); });
// 다른 기기에서 쌓은 기록이 들어왔다
records.setupRecords(net, () => { daily.forget(); if (me.prof) planJobs(); });
const busySeat = new Set(), taken0 = IA.taken; IA.taken = (n) => busySeat.has(n) || taken0(n);
const connect = () => net.connect(() => ({ f: me.f, x: enc(me.pos.x), y: enc(me.pos.z), z: Math.round(me.pos.y * 100), h: deg(me.heading) }));

/* ---------- 들어오고 나가기 ---------- */
function leaveWorld() { paused = true; G.lens?.off(); phone.reset(); G.phProp.reset(); G.custom?.reset(); G.music.reset(); G.posts.reset(); G.feed?.reset(); G.quests?.reset(); G.mail.reset(); G.play.reset(); horror?.reset(); G.read.reset(); G.open.reset(); G.look.reset(); G.cctv.reset(); G.tv.reset(); boards.reset(); for (const e of people.values()) { e.actor?.dispose(); IA.leave(e); boards.leave(e); } people.clear(); IA.reset(); IA.leave(me); me.actor?.dispose(); me.actor = null; me.prof = null; hud.show(false); }
function enter(profile, first) {
  store.pin(); me.prof = profile; me.id = profile.id; me.actor?.dispose(); me.actor = new Actor(scene, profile); me.avatar = me.actor.avatar; IA.setHand(me, null); me.seat = null; me.pose = null; if (me.f !== '1F' || !fl) useFloor('1F');
  const [x] = fl.start; me.pos.set(x + (Math.random() * 2 - 1) * 1.2, 0, fl.d / 2 + 1.9 + Math.random() * 0.8); me.vel.set(0, 0, 0); yaw = 0; pitch = -0.08; me.heading = Math.PI; tapped = false; paused = false; room = undefined; snapCam(); daily.today(); hud.show(true); hud.setView(view); IA.enter(); planJobs(); refreshPeople(); lifts.reset();
  G.mail.start(); if (!net.solo) connect(); if (!first) tellId(profile); if (!lobby.on) grab();
  if (first || !tutorial.hasSeen()) {
    setTimeout(() => { if (me.prof === profile && !paused) tutorial.open(false); }, 950);
  } else if (coarse) {
    setTimeout(() => { if (me.prof === profile && !paused) tutorial.showRotateHint(); }, 1800);
  }
  if (soft && renderer) setTimeout(() => hud.banner('크롬의 그래픽 가속이 꺼져 있어 가볍게 그리고 있어요. 크롬 설정의 시스템에서 그래픽 가속 사용을 켜고 다시 시작하면 훨씬 부드러워요.', [], 15000), 7500); if (!renderer) hud.banner(hurt.n ? '크롬이 3D를 잠깐 막아 두었어요. 크롬을 완전히 껐다 켠 뒤 다시 들어와 주세요.' : '이 브라우저에서는 3D 화면을 켤 수 없어요. 크롬이나 사파리 최신 버전에서 다시 열어 주세요.');
}
// 아이디 없이 다니던 사원에게 사원증마다 한 번만 알린다
function tellId(profile) { if (net.solo || store.get().login || store.get().askedId) return; setTimeout(() => { if (me.prof !== profile || net.solo || store.get().login || !$('#banner').hidden) return; store.set({ askedId: 1 }); hud.banner('아이디를 만들어 두면 다른 기기에서도 아이디와 비밀번호로 들어올 수 있어요.', [{ text: '만들기', onClick: () => { release(); ui.use(G); account(G); } }, { text: '나중에' }]); }, 15000); }
// 1인칭이면 마우스를 붙잡는다. 방금(age ms 전) 누른 것이 있으면 그 손짓으로 바로, 아니면 클릭해 달라고 알려 준다
function grab(age = Infinity) { if (view === 1 && aim.able && !(age < 4000 && aim.ask())) hud.toast('화면을 클릭하면 마우스로 둘러봐요.', 4000); }
// 해상도(fine)를 몰래 떨어뜨려 화면이 갑자기 흐려지지 않도록 해상도는 항상 1.0 고정 유지.
// 그림자/조명 굽기(gfx.busy)가 끝난 뒤에도 4초 이상 지속적으로 심각하게 느릴 때만(18fps 미만) 무거운 후처리만 한 단계 완화한다.
let slowN = 0, slowT = 0, slowStreak = 0, warm = 0; function adapt(dt, cap = 0.016, quiet = false) {
  if (paused || quiet || !renderer || dt > 1.5 || jobs.size || gfx?.busy || (warm += dt) < 6.0) { slowN = slowT = 0; return; }
  slowN++; slowT += dt; if (slowT < 2.2) return;
  const avg = slowT / slowN; slowN = slowT = 0;
  const hardT = Math.max(0.055, cap * 2.5);
  if (avg < hardT) { slowStreak = 0; return; }
  if (++slowStreak < 2) return;
  slowStreak = 0;
  if (gfx.ease()) { resize(); return; }
  if (!tired && settings.quality !== 'lite') { tired = true; applyQuality(); }
  else if (!G.toldSlow) { G.toldSlow = true; hud.toast('화면이 느리면 설정에서 필터나 그래픽 품질을 낮춰 보세요.', 7000); }
}
// 멈추기 전에 있던 층과 자리로 돌려보낸다
function comeBack() { const { f, x, z } = hurt; hurt.on = false; try { sessionStorage.setItem(HURT, JSON.stringify(hurt)); } catch { /* 다음에도 여기로 올 뿐이다 */ } hud.toast('다시 열었어요. 가벼운 그림으로 보여 드릴게요.', 5000); if (f && f !== me.f && canEnter(me.prof.rank, f)) changeFloor(f); if (f === me.f && Number.isFinite(x) && Number.isFinite(z)) { const [a, b] = space.snap(x, z); me.pos.set(a, 0, b); snapCam(); } }
let last = 0, lastAct = 0, prevX = 0, prevZ = 0, prevYaw = 0, prevPitch = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const dt = last ? (t - last) / 1000 : 0.016;
  if (document.hidden || lost.on) { last = t; return; }
  // VSync 끊김(judder) 방지: 조작 중엔 PC 무제한(네이티브 VSync), 모바일은 60Hz 정박자(120Hz 폰만 60fps로 절반 제한)
  // 완전 정지(2.5초 이상)일 때만 모바일 30fps, 설정/사내폰 창이 화면을 덮었을 때만 16~30fps로 발열 절감
  const moved = me.move || me.air || Math.abs(me.pos.x - prevX) > 0.001 || Math.abs(me.pos.z - prevZ) > 0.001 || Math.abs(yaw - prevYaw) > 0.0005 || Math.abs(pitch - prevPitch) > 0.0005 || boards.on || !!G.lens || lifts?.riding;
  movingFrame = !!moved;
  if (moved) { lastAct = t; prevX = me.pos.x; prevZ = me.pos.z; prevYaw = yaw; prevPitch = pitch; }
  const idle = t - lastAct > 4000;
  const modal = ui.isOpen() || phone?.on || tutorial?.isOpen || paused;
  // 60Hz 모바일 VSync(16.67ms) 지터로 프레임이 건너뛰지 않도록 0.011s로 설정(120Hz는 60Hz로 깔끔하게 반감)
  const minDt = coarse
    ? (modal ? 0.058 : idle ? 0.028 : 0.011)
    : (modal ? 0.030 : 0);
  if (last && minDt > 0 && dt < minDt) return;
  last = t;
  adapt(dt, Math.max(0.016, minDt), idle || modal);
  try { if (dt > 0.05 && dt < 1.5) { const n = Math.min(2, Math.ceil(dt / 0.05)), st = G.still; G.still = sub = true; for (let i = 1; i < n; i++) step(dt / n); G.still = st; sub = false; step(dt / n); } else step(dt); } catch (e) { if (!frame.err) { frame.err = 1; console.error(e); } }
}
function refreshClock() {
  const k = kst(), ny = newYear();
  const wx = horror?.active ? '' : ` · ${weather.icon} ${weather.label}`;
  hud.setClock(ny?.left ? `${String(Math.floor(ny.left / 60)).padStart(2, '0')}:${String(ny.left % 60).padStart(2, '0')} 새해까지` : `${k.hm} ${mood.name}${wx}`);
  return { k, ny };
}
setInterval(() => { announce(); const { k, ny } = refreshClock(); if (k.s === 0) { theme(); if (weather?.tickAuto() && fl) dress(); } if (me.prof && ny?.left && ny.left <= 600 && ny.left > 30 && !G.toldNY) { G.toldNY = true; hud.toast(`${Math.ceil(ny.left / 60)}분 뒤면 새해예요. 옥상에서 스파클러 들고 같이 봐요.`, 9000); } if (ny?.fire && ny.since > 6000 && !G.cheered && me.prof) { G.cheered = true; hud.toast(me.f === 'RF' ? '불꽃은 10분 동안 터져요. 다 같이 환호해 봐요.' : canEnter(me.prof.rank, 'RF') ? '옥상에서 10분 동안 불꽃놀이를 해요.' : `${ny.year}년입니다. 새해 복 많이 받으십시오.`, 9000); } }, 1000);
setInterval(() => { if (me.prof && !document.hidden) daily.bump('minutes'); }, 60_000);

/* ---------- 켜기 ---------- */
// 이 브라우저에 사원증이 있으면 사원증 화면부터 보여 주고, 고르는 동안 뒤에서 서버를 확인하고 1층을 짓는다
let served = false, opened3d; const world = new Promise((ok) => { opened3d = ok; });
const lobby = setupGate({ sfx: G.sfx, unlock: () => audio.unlock(), ready: () => !!G.booted && ready('1F'), async world() { await world; while (!ready('1F')) await new Promise((ok) => setTimeout(ok, 60)); }, recall,
  enter(p) { enter(p, false); paused = true; }, opened(age) { paused = false; grab(age); if (!tutorial.hasSeen()) setTimeout(() => { if (me.prof && !paused) tutorial.open(false); }, 650); else if (coarse) setTimeout(() => { if (me.prof && !paused) tutorial.showRotateHint(); }, 1200); }, login: () => logIn(), // 문이 다 열릴 때까지 정문의 자동문과 출근 기록은 기다린다
  async register(back) { await hired; net.solo = !served; net.token = null; hidden.clear(); store.fresh(); entry.open(null, null, back ? () => lobby.open() : null); } });
// 고른 사원증의 사원. 서버 없이 만든 사원은 서버가 있어도 혼자 보기로 들어간다. 토큰은 사원증마다 다르고, 바꿀 때마다 그 사원증의 것으로 갈아 끼운다
async function recall() {
  await hired; const s = store.get(), p = s.profile; net.token = s.token || null; net.solo = !served || p.id === 'me'; hidden.clear(); for (const i of s.hidden || []) hidden.add(i); daily.forget(); if (p.id === 'me') return withSprites(p);
  if (!served) { net.solo = false; await net.probe(); if (net.solo) throw new Error('서버에 연결하지 못했어요. 잠시 뒤에 다시 찍어 주세요.'); return again(); }
  try {
    const r = await net.api('/api/me'); store.set({ login: r.login || '' }); if (r.login) { const first = !store.get().sync && !r.rec?.[0]; await records.hello(r.rec); daily.forget(); if (first) setTimeout(() => me.prof && hud.toast('이제 근무일지, 명함첩, 사진첩도 로그인한 기기로 따라와요. 나만 볼 수 있어요.', 7000), 9000); } return r.profile;
  } catch (x) { if (x.status === 401 && s.login) { records.stop(); await records.wipe(); daily.forget(); setTimeout(() => logIn({ id: s.login, text: OUT })); throw new Error('이 기기는 로그아웃됐어요.'); } throw x.status === 401 ? new Error('더는 쓸 수 없는 사원증이에요. 퇴사했거나 지워진 사원이에요.') : x; }
}
// 로그인하거나 이어 하기 코드로 들어온 사원도 사원증 한 장이 된다. 이미 있는 사원이면 그 사원증을 쓴다
const OUT = '이 기기는 로그아웃됐어요. 비밀번호를 치면 다시 들어가요.';
function adopt({ token, profile, login = '' }) {
  const old = store.list().find((c) => c.profile.id === profile.id); if (!(old ? store.use(old.id) : store.fresh())) throw new Error('이 브라우저의 저장 공간이 모자라 사원증을 넣지 못했어요.'); store.set({ token, profile, login, seen: Date.now() }); net.token = token; ui.close(); entry.close(); lobby.open();
}
function logIn(o) { ui.use(G); login(async (id, pw) => { await hired; if (!served) throw new Error('서버에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요.'); adopt(await net.api('/api/login', { method: 'POST', body: { id, pw } })); lobby.tap(store.card); }, { byCode: takeCode, ...o }); }
async function takeCode(code) {
    await hired; const was = net.token; net.token = code; let profile, login; try { ({ profile, login } = await net.api('/api/me')); } catch (x) { net.token = was; throw x.status === 401 ? new Error('맞는 코드가 아니에요. 다시 확인해 주세요.') : x; }
    adopt({ token: code, profile, login }); hud.toast(`${profile.name} 사원증을 넣었어요.`);
}
setupInApp(); const straight = isAgain() || hurt.on; theme(true); if (!straight) lobby.open(); const waited = lobby.on;
let entry = null; const hired = net.probe().then((cfg) => { served = !net.solo; if (served) tuneClock(); lobby.served(served); entry = setupEntry({ net, needCode: cfg.needCode, onLogin: () => logIn(),
  async onDone(res, edited) { if (res.token) net.token = res.token; audio.unlock(); if (edited && me.prof) { Object.assign(me.prof, res.profile); if (res.profile.src) me.prof.src = res.profile.src; me.actor.avatar.update(me.prof); refreshPeople(); hud.toast('출입증을 새로 뽑았어요.'); return; } if (!G.booted) { const b = $('#boot'); if (b) b.hidden = false; await world; } daily.forget(); enter(res.profile, true); } }); });
await hired; logo = await logoReady; const boot = $('#bootMsg'); prepare('1F'); { let n = 0; await new Promise((ok) => { const go = () => { work(24); if (boot) boot.textContent = `사옥 문을 여는 중이에요${'.'.repeat(n++ / 6 % 4 | 0)}`; ready('1F') ? ok() : setTimeout(go, 0); }; go(); }); }
useFloor('1F'); audio.setVolume(settings); applyQuality(); setView.silent = true; resize();
if (renderer) { if (boot) boot.textContent = '조명을 켜는 중이에요'; lobby.stage('조명을 켜고 있어요'); const [x] = fl.start; camera.position.set(x, 1.6, fl.d / 2 + 5); camera.lookAt(x, 1.4, 0); await Promise.race([renderer.compileAsync(scene, camera).catch(() => {}), new Promise((ok) => setTimeout(ok, 20000))]); }
$('#boot')?.remove(); if (!waited) { const known = store.list().some((c) => c.id === store.card); try { if (known) { enter(await recall(), false); if (hurt.on) comeBack(); } else entry.open(null); } catch (x) { if (!lobby.open({ text: x.message })) entry.open(null); } }
requestAnimationFrame(frame); G.booted = true; opened3d();
