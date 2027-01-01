// 숨바꼭질(물건 변신): 숨는 사원은 사옥 물건으로 변신해 숨고, 술래는 의심되는 물건을 클릭하거나 F로 확인해 잡는다.
import * as THREE from 'three';
import { HIDE_PROPS } from '../shared.js';
import { Batch } from '../world/batch.js';
import { PROPS } from '../world/props.js';

const MARK = '술래';
const RULES = [
  '숨는 사원은 사옥 물건으로 변신해 숨어요. X로 물건을 바꾸거나 주변 물건을 복사할 수 있어요.',
  'R로 45°씩 돌려 벽에 딱 맞출 수 있고, 찾는 중에는 F로 도발 소리를 낼 수 있어요.',
  '술래는 의심되는 물건을 클릭하거나 F로 확인해요. 진짜 물건을 짚으면 2초 쉬어야 해요.',
  '잡힌 사원도 술래가 돼요. 술래는 CCTV를 볼 수 없고, 종료 1분 전부터 층별 인원이 보여요.',
];
const NO = {
  often: '숨바꼭질은 2분에 한 번 부를 수 있어요.',
  late: '지금은 낄 수 없어요. 다음 판에 낄 수 있어요.',
  full: '자리가 다 찼어요. 다음 판에 낄 수 있어요.',
  few: '두 명부터 시작할 수 있어요.',
  far: '조금 더 가까이 다가가서 확인해 주세요.',
};
const FLOORS = ['RF', '4F', '3F', '2F', '1F', 'B1'];
const floorName = (f) => ({ RF: '옥상', B1: '지하 1층' }[f] || f.replace('F', '층'));
const clock = (s) => (s < 60 ? `${s}초` : `${Math.floor(s / 60)}분${s % 60 ? ` ${s % 60}초` : ''}`);
const PROP_MAP = new Map(HIDE_PROPS);
const PROP_LABEL = (k) => PROP_MAP.get(k) || '물건';
const PROP_OPTS = {
  officeChair: { col: '#1d1e21' },
  armchair: { col: '#48614b' },
  plantPot: { h: 1.4, kind: 1 },
  beanbag: { col: '#af5e49' },
  boxPile: { seed: 3 },
  a4Stack: { n: 4 },
  cart: { kind: 'docs', seed: 2 },
  cones: { n: 1, seed: 1 },
};
const TAUNT_SFX = ['chat_pop', 'emote_joy', 'jump', 'pa_chime'];

const protoCache = new Map();
function getProto(key) {
  if (protoCache.has(key)) return protoCache.get(key);
  const fn = PROPS[key];
  if (!fn) return null;
  const b = new Batch();
  fn(b, { ...(PROP_OPTS[key] || {}) });
  const g = b.build();
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = false;
      o.receiveShadow = true;
    }
  });
  protoCache.set(key, g);
  return g;
}

export function createHide(c) {
  const { h, icon, net, me, people, scene, camera } = c;
  let g = null; // 지금 판 {id, in: 내가 꼈나, ph, until, n, then} 끼었으면 {host, who, it: Set, fl}
  let skip = 0, was = null, row = null, x = null, card = null, blind = null, rest = 0, t = 0, st = 0, checkedAt = 0, missUntil = 0, morphUntil = 0, tauntUntil = 0, nearProp = null;
  const props = new Map(); // id -> propKey
  const active = new Map(); // id -> { key, g, ph }
  const centerRay = new THREE.Raycaster(), centerNdc = new THREE.Vector2(0, 0);

  const say = (k, more = {}) => c.send({ t: 'hide', k, ...more });
  const left = () => Math.max(0, Math.ceil((g.until - Date.now()) / 1000));
  const seeker = () => !!g?.in && g.it.has(me.id);
  const hider = () => !!g?.in && !g.it.has(me.id) && (g.ph === 'hide' || g.ph === 'seek');
  const names = (l) => l.map((id) => c.nameOf(id)).join(', ');
  const hiding = () => g.who.filter((id) => !g.it.has(id));

  /* ── 3D 변신 물건 관리 ── */
  function attachMesh(id, key) {
    const old = active.get(id);
    if (old && old.key === key) return old;
    if (old) scene.remove(old.g);
    const proto = getProto(key);
    if (!proto) return null;
    const grp = proto.clone();
    grp.name = 'hideProp';
    grp.userData.hideId = id;
    grp.traverse((o) => { o.userData.hideId = id; });
    scene.add(grp);
    const rec = { key, g: grp, ph: Math.random() * 6 };
    active.set(id, rec);
    return rec;
  }

  function removeMesh(id) {
    const old = active.get(id);
    if (old) { scene.remove(old.g); active.delete(id); }
    const e = c.who(id);
    if (e) e.disguise = null;
  }

  function applyProps(obj) {
    const next = new Map(Object.entries(obj || {}));
    const hadMe = props.has(me.id);
    for (const id of [...props.keys()]) if (!next.has(id)) { props.delete(id); removeMesh(id); }
    for (const [id, key] of next) {
      if (!PROP_MAP.has(key)) continue;
      const changed = props.get(id) !== key;
      props.set(id, key);
      const e = c.who(id);
      if (e) e.disguise = key;
      if (changed && e?.pos && (id === me.id || e.f === me.f)) c.marks.burst(e.pos.x, e.pos.y + 0.5, e.pos.z, '★', 5);
    }
    if (!hadMe && props.has(me.id) && c.G.state.view === 1) c.G.setView(3);
  }

  function syncMeshes(dt) {
    for (const [id, key] of props) {
      const e = c.who(id);
      if (!e) { const a = active.get(id); if (a) a.g.visible = false; continue; }
      e.disguise = key;
      const vis = id === me.id || (e.f === me.f && !c.hidden.has(id));
      const a = attachMesh(id, key);
      if (!a) continue;
      a.g.visible = vis;
      if (!vis) continue;
      const moving = e.move === 1 || e.move === 2;
      let hop = 0, sq = 1, tilt = 0;
      if (moving) {
        a.ph += dt * (e.move === 2 ? 14 : 9.5);
        hop = Math.abs(Math.sin(a.ph)) * (e.move === 2 ? 0.08 : 0.045);
        sq = 1 + Math.sin(a.ph * 2) * 0.04;
        tilt = Math.sin(a.ph) * 0.05;
      }
      a.g.position.set(e.pos.x, e.pos.y + hop, e.pos.z);
      a.g.rotation.set(0, e.heading || 0, tilt);
      a.g.scale.set(2 - sq, sq, 2 - sq);
    }
    for (const id of [...active.keys()]) if (!props.has(id)) removeMesh(id);
  }

  /* ── 숨는 사원 전용 변신 조작 바 ── */
  const bar = h('div', { id: 'hideBar', hidden: true });
  const barTag = h('span', { className: 'hbTag' });
  const barPick = h('button', { type: 'button', onclick: () => { c.click(); openPropPicker(); } }, icon('dice'), h('span', { textContent: '물건 바꾸기' }), h('kbd', { textContent: 'X', 'aria-hidden': 'true' }));
  const barCopy = h('button', { type: 'button', hidden: true, onclick: () => { c.click(); if (nearProp) morphTo(nearProp); } }, icon('copy'), h('span', { textContent: '복사' }));
  const barRot = h('button', { type: 'button', onclick: () => { c.click(); rotateProp(); } }, icon('flip'), h('span', { textContent: '45° 회전' }), h('kbd', { textContent: 'R', 'aria-hidden': 'true' }));
  const barTaunt = h('button', { type: 'button', hidden: true, onclick: () => { c.click(); doTaunt(); } }, icon('sound'), h('span', { textContent: '도발' }), h('kbd', { textContent: 'F', 'aria-hidden': 'true' }));
  bar.append(barTag, barPick, barCopy, barRot, barTaunt);
  document.querySelector('#hud')?.append(bar);

  function updateBar() {
    const showBar = hider() && props.has(me.id);
    bar.hidden = !showBar;
    if (!showBar) return;
    const myProp = props.get(me.id);
    barTag.textContent = `${PROP_LABEL(myProp)} 변신 중`;
    const mWait = Math.ceil((morphUntil - Date.now()) / 1000);
    barPick.disabled = mWait > 0;
    barPick.querySelector('span').textContent = mWait > 0 ? `물건 (${mWait}초)` : '물건 바꾸기';
    barCopy.hidden = !nearProp || nearProp === myProp;
    if (!barCopy.hidden) {
      barCopy.disabled = mWait > 0;
      barCopy.querySelector('span').textContent = `${PROP_LABEL(nearProp)} 복사`;
    }
    const showTaunt = g.ph === 'seek';
    barTaunt.hidden = !showTaunt;
    if (showTaunt) {
      const tWait = Math.ceil((tauntUntil - Date.now()) / 1000);
      barTaunt.disabled = tWait > 0;
      barTaunt.querySelector('span').textContent = tWait > 0 ? `도발 (${tWait}초)` : '도발';
    }
  }

  function findNearProp() {
    const fl = c.fl?.();
    if (!fl?.placed) return null;
    let best = null, bd = 2.4;
    for (const p of fl.placed) {
      if (!PROP_MAP.has(p.name)) continue;
      const d = Math.hypot(p.x - me.pos.x, p.z - me.pos.z);
      if (d < bd) { bd = d; best = p.name; }
    }
    return best;
  }

  function morphTo(prop) {
    if (!hider()) return;
    if (morphUntil > Date.now()) return c.toast(`${Math.ceil((morphUntil - Date.now()) / 1000)}초 뒤에 바꿀 수 있어요.`);
    say('morph', { prop });
  }

  function rotateProp() {
    if (!hider()) return;
    const step = Math.PI / 4;
    me.heading = Math.round((me.heading + step) / step) * step;
    c.sendNow();
  }

  function doTaunt() {
    if (!hider() || g?.ph !== 'seek') return;
    if (tauntUntil > Date.now()) return;
    say('taunt');
  }

  function openPropPicker() {
    if (!hider()) return;
    const cur = props.get(me.id);
    const grid = h('div', { className: 'hideProps' }, ...HIDE_PROPS.map(([k, label]) => h('button', {
      type: 'button',
      className: k === cur ? 'on' : '',
      onclick: () => { c.click(); morphTo(k); shut(); },
    }, label)));
    open('변신할 물건 고르기', [
      h('p', { className: 'plNote', textContent: g.ph === 'hide' ? '숨는 동안에는 자유롭게 바꿀 수 있어요.' : '찾는 중에는 8초마다 한 번 바꿀 수 있어요.' }),
      grid,
      h('div', { className: 'plBtns' }, btn('랜덤 변신', () => { morphTo('rand'); shut(); }, true), btn('닫기', shut)),
    ]);
  }

  /* ── 술래의 의심 물건 확인 ── */
  function checkAt(hitId, wx, wz) {
    if (g?.ph !== 'seek' || !seeker()) return;
    const now = Date.now();
    if (now < missUntil) return c.toast(`${Math.max(1, Math.ceil((missUntil - now) / 1000))}초 뒤에 다시 확인할 수 있어요.`, 1200);
    if (now - checkedAt < 350) return;
    checkedAt = now;
    c.sendNow();
    if (hitId && !g.it.has(hitId)) {
      c.send({ t: 'hidec', id: hitId });
    } else {
      c.send({ t: 'hidec', px: c.enc(wx), pz: c.enc(wz) });
    }
  }

  function checkRay(ray) {
    if (g?.ph !== 'seek' || !seeker()) return false;
    // 1. 변신한 사원의 3D 물건 우선 판정
    const targets = [];
    for (const [id, a] of active) if (id !== me.id && !g.it.has(id) && a.g.visible) targets.push(a.g);
    const propHit = targets.length ? ray.intersectObjects(targets, true)[0] : null;
    if (propHit && Math.hypot(propHit.point.x - me.pos.x, propHit.point.z - me.pos.z) <= 3.1) {
      const sp = c.space?.();
      if (!sp || sp.ray(camera.position.x, camera.position.y, camera.position.z, propHit.point.x, propHit.point.y + 0.15, propHit.point.z, 0, 1.5) > 0.92) {
        checkAt(propHit.object.userData.hideId || null, propHit.point.x, propHit.point.z);
        return true;
      }
    }
    // 2. 실제 사옥 가구/물건 클릭 판정 (진짜 물건이면 서버가 miss 응답)
    const fl = c.fl?.();
    if (fl?.group) {
      const hits = ray.intersectObjects(fl.group.children, true);
      const hit = hits.find((h) => !h.object.name?.startsWith('floor-') && h.object.name !== 'decal' && h.point.y >= 0.04 && h.point.y <= 2.3);
      if (hit && Math.hypot(hit.point.x - me.pos.x, hit.point.z - me.pos.z) <= 3.1) {
        checkAt(null, hit.point.x, hit.point.z);
        return true;
      }
    }
    return false;
  }

  function checkFront() {
    if (g?.ph !== 'seek' || !seeker()) return;
    centerRay.setFromCamera(centerNdc, camera);
    if (checkRay(centerRay)) return;
    // 조준에 안 걸리면 바로 앞 1.2m 자리 확인
    const fx = me.pos.x + Math.sin(me.heading) * 1.2;
    const fz = me.pos.z + Math.cos(me.heading) * 1.2;
    checkAt(null, fx, fz);
  }

  /* ── 진행 줄 ── */
  function line(text, o) {
    c.status('hide', text, o); if (text == null) { row = null; return; }
    if (!row?.isConnected) { row = document.querySelector('#plLines').lastElementChild; row.append(x = h('button', { type: 'button', className: 'hideX', 'aria-label': '숨바꼭질 알림 치우기', onclick: () => { c.click(); if (g) skip = g.id; line(null); } }, icon('close'))); } x.hidden = !!g?.in;
  }
  function paint() {
    updateBar();
    if (!g) return; const s = left(), n = g.in ? g.who.length : g.n;
    if (!g.in) {
      if (g.id === skip) return; const go = { text: '끼기', run: () => say('in') };
      if (g.ph === 'open') line(`숨바꼭질 모집 ${n}명, ${s}초`, { go }); else if (g.ph === 'hide') line(`숨바꼭질 숨는 중, ${s}초`, { sub: '물건으로 변신해 숨어요! 아직 낄 수 있어요.', go }); else line('숨바꼭질 하는 중', { sub: '다음 판에 낄 수 있어요.' }); return;
    }
    const see = { text: '보기', run: show }, it = seeker(), hid = hiding().length;
    if (g.ph === 'open') line(`숨바꼭질 모집 ${n}명, ${s}초`, { go: g.host === me.id && n > 1 ? { text: '바로 시작', run: () => say('go') } : see });
    else if (g.ph === 'hide') line(it ? `술래예요, ${s}초` : `숨으세요 (${PROP_LABEL(props.get(me.id))}), ${s}초`, { sub: it ? '다른 사원들이 물건으로 변신해 숨고 있어요.' : `술래: ${names([...g.it])}`, go: it ? null : { text: '물건', run: openPropPicker }, hot: true });
    else if (it) {
      const mWait = Math.ceil((missUntil - Date.now()) / 1000);
      const sub = g.fl ? `숨은 사원: ${FLOORS.filter((f) => g.fl[f]).map((f) => `${floorName(f)} ${g.fl[f]}명`).join(', ') || '없음'}` : `숨은 물건 ${hid}명 · 의심 물건을 클릭하거나 F로 확인`;
      line(`찾으세요, ${clock(s)}`, { sub, go: { text: mWait > 0 ? `대기 ${mWait}초` : '물건 확인', run: checkFront }, hot: true });
    } else {
      line(`들키지 마세요 (${PROP_LABEL(props.get(me.id))}), ${clock(s)}`, { sub: `숨은 사원 ${hid}명, 술래 ${g.it.size}명`, go: see, hot: false });
    }
    if (card?.live) { card.say.textContent = g.ph === 'open' ? `${n}명 모였어요. ${s}초 뒤에 시작해요.` : g.ph === 'hide' ? `${s}초 뒤에 찾기 시작해요.` : `${clock(s)} 남았어요.`; card.who.textContent = g.ph === 'open' ? names(g.who) : `술래: ${names([...g.it])}`; if (card.go) card.go.hidden = g.ph !== 'open' || g.host !== me.id || n < 2; }
    if (blind && blind.n.textContent !== String(s)) { blind.n.textContent = String(s); if (s <= 5) c.snd('ui_click'); }
  }

  /* 작은 창: 부르기 전, 모으는 중과 하는 중, 결과 */
  const shut = () => { card?.close(true); card = null; }, open = (title, body, more = {}) => { shut(); const p = (card = c.pane({ key: 'hide', title, cls: 'plHide', body, onClose: () => { if (card === p) card = null; } })); return Object.assign(p, more); };
  const rules = () => h('ul', { className: 'hideRules' }, ...RULES.map((r) => h('li', { textContent: r })), me.prof?.rank === 'trainee' && h('li', { textContent: '예비사원은 1층에서 숨어요.' })), btn = (text, run, main) => h('button', { type: 'button', className: main ? 'main' : '', textContent: text, onclick: () => { c.click(); run(); } });
  function setup() { open('숨바꼭질 (물건 변신)', [h('p', { className: 'plNote', textContent: '접속한 사원 모두에게 알려요. 40초 동안 모으고, 두 명부터 할 수 있어요.' }), rules(), h('div', { className: 'plBtns' }, btn('사원 부르기', () => say('open'), true))]); }
  function show() { const s = h('p', { className: 'plSay' }), w = h('p', { className: 'plNote hideWho' }), go = btn('바로 시작', () => say('go'), true); open('숨바꼭질', [s, w, rules(), h('div', { className: 'plBtns' }, go, btn('빠지기', off))], { live: true, say: s, who: w, go }); paint(); }
  function off() { if (!g?.in) return shut(); say('off'); skip = g.id; g = { id: g.id, ph: g.ph, until: g.until, n: g.who.length - 1, then: 180_000 }; clear(); line(null); c.toast('숨바꼭질에서 빠졌어요.'); }
  function clear() {
    shut(); unblind(); bar.hidden = true; missUntil = morphUntil = tauntUntil = 0; nearProp = null;
    for (const id of [...active.keys()]) removeMesh(id);
    props.clear();
    for (const e of [me, ...people.values()]) { e.disguise = null; if (e.stamp === MARK) e.stT = 0; }
  }

  /* 술래가 세는 동안의 화면 */
  function cover() { if (blind) return; const n = h('p', { className: 'hideN' }), more = [...g.it].filter((id) => id !== me.id); shut(); blind = c.pane({ key: 'hideBlind', title: '술래', cls: 'hideBlind', body: [h('p', { className: 'plSay big', textContent: '술래가 됐어요' }), n, h('p', { className: 'plNote', textContent: more.length ? `물건으로 변신해 숨을 때까지 기다려요. 같이 찾을 술래: ${names(more)}` : '모두 물건으로 변신해 숨을 때까지 기다려요.' }), h('div', { className: 'plBtns' }, btn('빠지기', off))] }); blind.n = n; }
  function unblind() { blind?.close(true); blind = null; }

  function mine(m) {
    const old = g?.in && g.id === m.g ? g : null, had = !!old?.it.has(me.id); g = { id: m.g, in: true, ph: m.ph, until: Date.now() + m.ms, host: m.host, who: m.who, it: new Set(m.it), fl: old?.fl }; const it = seeker(); was = null;
    applyProps(m.props);
    if (m.ph === 'open') { if (!old) { c.snd('ui_open'); show(); } }
    else if (m.ph === 'hide') {
      if (it) { if (!had) c.snd('emote_surprise'); cover(); }
      else if (old?.ph !== 'hide') { shut(); c.snd('ui_open'); c.toast(`${PROP_LABEL(props.get(me.id))}으로 변신했어요! X로 물건을 바꾸고 숨으세요.`, 4200); }
    }
    else if (old?.ph !== 'seek') { unblind(); shut(); c.snd('pa_chime', { gain: 0.7 }); c.toast(it ? '의심되는 물건을 클릭하거나 F로 확인해 찾아내세요!' : '술래가 찾기 시작했어요. 들키지 않게 조용히 숨으세요!', 4000); }
    else if (it && !had) { c.snd('emote_surprise'); c.toast('술래가 빠져서 새 술래로 뽑혔어요.'); }
    st = 9; paint();
  }
  function other(m) { if (g?.in) clear(); g = { id: m.g, ph: m.ph, until: Date.now() + m.ms, n: m.n, then: m.then || 0 }; paint(); }
  function got(m) {
    if (!g?.in) return;
    g.it.add(m.id); g.until = Date.now() + m.ms; if (m.fl) g.fl = m.fl;
    props.delete(m.id); removeMesh(m.id);
    const e = c.who(m.id), a = c.nameOf(m.by), b = c.nameOf(m.id), what = m.prop ? `(${PROP_LABEL(m.prop)})` : '';
    c.hud.log('숨바꼭질', `${a} 사원이 ${b} 사원${what}을 찾아냈어요!`, true);
    if (e?.pos && (m.id === me.id || (e.f === me.f && !c.hidden.has(m.id)))) c.marks.burst(e.pos.x, e.pos.y + 1.1, e.pos.z, '★', 11);
    if (m.id === me.id) { c.snd('emote_surprise'); c.toast(`${a} 사원에게 들켰어요!${hiding().length ? ' 이제 술래가 되어 찾아요!' : ''}`); }
    else if (m.by === me.id) { c.snd('clap'); c.toast(`${b} 사원${what}을 찾아냈어요!`); }
    else c.snd('chat_pop');
    st = 9; paint();
  }
  function end(m) {
    const old = g; g = null; clear(); line(null); if (!old?.in || !m.why) return; if (m.ph === 'open') { c.snd('ui_close'); return c.toast('같이 할 사원이 없어서 접었어요.'); }
    const win = m.win.includes(me.id), text = m.why === 'time' ? (win ? '끝까지 들키지 않았어요!' : `${m.win.length}명이 끝까지 숨었어요.`) : m.why === 'all' ? '숨은 물건을 모두 찾아냈어요!' : '남은 사원이 모자라서 끝났어요.', again = btn('한 판 더', () => say('open'), true); rest = Date.now() + m.rest;
    open('숨바꼭질 결과', [h('p', { className: 'plSay big', textContent: text }), m.win.length > 0 && h('h2', { textContent: '끝까지 숨은 사원' }), m.win.length > 0 && h('p', { className: 'hideWho', textContent: names(m.win) }), m.got.length > 0 && h('h2', { textContent: '술래가 찾은 사원 수' }), m.got.length > 0 && h('ol', { className: 'hideGot' }, ...m.got.map(([id, n]) => h('li', { className: id === me.id ? 'me' : '' }, h('span', { textContent: c.nameOf(id) }), h('b', { textContent: `${n}명` })))), h('div', { className: 'plBtns' }, again, btn('닫기', shut))].filter(Boolean), { again }); wait();
    c.snd(win || m.why === 'all' ? 'success' : 'clap'); c.hud.log('숨바꼭질', text, true); c.fired(win ? 'win' : 'play');
  }
  function wait() { const b = card?.again; if (!b) return; const s = Math.ceil((rest - Date.now()) / 1000); b.disabled = s > 0; b.textContent = s > 0 ? `${s}초 뒤에 한 판 더` : '한 판 더'; if (s <= 0) card.again = null; }

  net.on('hide', (m) => {
    if (m.k === 'me') mine(m);
    else if (m.k === 'on') other(m);
    else if (m.k === 'got') got(m);
    else if (m.k === 'end') end(m);
    else if (m.k === 'morph') {
      if (!g?.in || !PROP_MAP.has(m.prop)) return;
      props.set(m.id, m.prop);
      const e = c.who(m.id);
      if (e) {
        e.disguise = m.prop;
        if (m.id === me.id || e.f === me.f) c.marks.burst(e.pos.x, e.pos.y + 0.5, e.pos.z, '★', 6);
      }
      if (m.id === me.id) {
        if (g.ph === 'seek') morphUntil = Date.now() + 8000;
        c.snd('ui_click');
        c.toast(`${PROP_LABEL(m.prop)}으로 변신했어요!`, 1800);
      }
      paint();
    } else if (m.k === 'taunt') {
      if (m.id === me.id) tauntUntil = Date.now() + 8000;
      if (m.f === me.f) {
        const wx = c.dec(m.x), wz = c.dec(m.y), wy = (m.z || 0) / 100;
        c.snd(TAUNT_SFX[m.s % TAUNT_SFX.length] || 'chat_pop', { x: wx, z: wz, gain: 0.9 });
        c.marks.burst(wx, wy + 0.85, wz, '♪', 4);
      }
      paint();
    } else if (m.k === 'miss') {
      missUntil = Date.now() + (m.ms || 2000);
      c.snd('door_locked', { gain: 0.55 });
      if (Number.isFinite(m.px) && Number.isFinite(m.pz)) c.marks.float(c.dec(m.px), me.pos.y + 0.9, c.dec(m.pz), '?');
      c.toast('그건 진짜 물건이에요!', 1500);
      paint();
    } else if (m.k === 'at') {
      if (g?.in) { g.until = Date.now() + m.ms; if (m.fl) { if (!g.fl) c.toast('이제 층마다 몇 명이 숨어 있는지 보여요.'); g.fl = m.fl; } paint(); }
    } else if (m.k === 'no') {
      c.snd(m.why === 'far' ? 'ui_click' : 'door_locked', { gain: 0.6 });
      if (m.why === 'rest') c.toast(`조금 전에 끝났어요. ${Math.max(1, Math.ceil(m.ms / 1000))}초 뒤에 부를 수 있어요.`);
      else if (m.why === 'morph') { morphUntil = Date.now() + (m.ms || 1000); c.toast(`${Math.max(1, Math.ceil((m.ms || 1000) / 1000))}초 뒤에 물건을 바꿀 수 있어요.`, 1400); }
      else if (m.why === 'taunt') { tauntUntil = Date.now() + (m.ms || 1000); }
      else if (m.why === 'cool') { missUntil = Date.now() + (m.ms || 1000); }
      else c.toast(NO[m.why] || NO.late);
    }
  });

  return {
    get seeking() { return seeker() && g.ph !== 'open' ? left() + (g.ph === 'hide' ? 180 : 0) || 1 : 0; },
    items: [{ id: 'hide', icon: 'seek', n: '숨바꼭질 (물건 변신)', d: () => (!g ? '물건으로 변신해서 숨고 찾기' : g.in ? '지금 하고 있어요' : g.ph === 'seek' ? '하는 중이에요. 다음 판에 낄 수 있어요' : `${g.n}명이 모였어요. 지금 낄 수 있어요`), run() { if (g?.in) show(); else if (!g) setup(); else if (g.ph === 'seek') c.toast(NO.late); else say('in'); } }],
    state(s) { const m = s.hide; if (was === me.id && m?.k !== 'me') c.toast('연결이 끊긴 사이에 숨바꼭질에서 빠졌어요.'); was = null; if (m?.k === 'me') mine(m); else if (m) other(m); },
    reset() { if (g?.in) was = me.id; g = null; clear(); line(null); },
    tap: checkRay,
    key(e) {
      if (hider()) {
        if (e.code === 'KeyX') { openPropPicker(); return true; }
        if (e.code === 'KeyR') { rotateProp(); return true; }
        if (e.code === 'KeyF' && g.ph === 'seek') { doTaunt(); return true; }
      } else if (g?.ph === 'seek' && seeker() && e.code === 'KeyF') {
        checkFront(); return true;
      }
      return false;
    },
    update(dt) {
      if (props.size || active.size) syncMeshes(dt);
      if ((t += dt) < 0.25) return; const d = t; t = 0; wait();
      if (!g) return;
      const over = Date.now() - g.until;
      if (!g.in && over > 0) { if (g.ph === 'hide') { g.ph = 'seek'; g.until += g.then; } else if (over > 8000) { g = null; return line(null); } }
      nearProp = hider() ? findNearProp() : null;
      if (g.in && g.ph !== 'open' && (st += d) >= 2) { st = 0; for (const id of g.it) { const e = c.who(id); if (e && e.f === me.f && !c.hidden.has(id) && !(e.stT > 0 && e.stamp !== MARK)) c.stamp(id, MARK, 3); } }
      paint();
    },
  };
}
