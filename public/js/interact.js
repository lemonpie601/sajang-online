// 물건 집기, 내려놓기, 건네기, 마시기, 앉기, 방 안 기계들. 결과는 서버가 정하고 화면은 따라간다.
import * as THREE from 'three';
import { Billboard, wrap } from './actor.js';
import { itemCanvas } from './itemart.js';
import { BAG, DROPS, LEFTOVER, OFFER_MS, THINGS, USES, eul, itemOf, readBag } from './shared.js';
import { store } from './net.js';
import * as daily from './daily.js';
import { createFoley } from './foley.js';
import { READS, jobKey } from './read/titles.js';
// 손에 들었을 때의 키(m)
const SIZE = { box: 0.42, umbrella: 0.62, sparkler: 0.42, flower: 0.4, doc: 0.33, book: 0.28, beardoll: 0.32, noodle: 0.24, cake: 0.22, bread: 0.2, pen: 0.19, stamp: 0.18, wrapper: 0.17, candy: 0.25, icecream: 0.25 }, sizeOf = (i) => (typeof i === 'string' ? SIZE[i] || 0.23 : 0.36);
const cm = (v) => Math.max(0, Math.min(8000, Math.round((v + 40) * 100))), m = (v) => v / 100 - 40, rand = (a) => a[Math.floor(Math.random() * a.length)];
const HOT = /^(americano|latte|cocoa|mix|tea|noodle)$/;
const USE = { doc: ['paper', '결재란이 아직 비어 있다.'], book: ['book', '책장을 넘겼다. 밑줄이 많다.'], pen: ['pen', '손등에 할 일을 적었다.'], stamp: ['stamp', '쾅. 승인.'], box: ['plastic_rustle', '흔들어 보니 달그락거린다.'], umbrella: ['autodoor_open', '실내에서는 접어 두는 편이 좋다.'], flower: ['emote_shy', '향기를 맡았다.'], beardoll: ['sofa', '폭신하다.'], sparkler: ['sparkle', '반짝인다.'] };

export function createInteract(c) {
  const { scene, camera, audio, hud, net, me, people, marks, lightAt, fired } = c, drops = new Map(), offs = {}; let source = null, making = null, nextId = 1, dead = null;
  const foley = createFoley(audio);
  const snd = (n, p, o = {}) => audio.play(n, p ? { x: p.x, z: p.z, ...o } : o), name = (i) => itemOf(i)?.n || '물건', who = (id) => (id === me.id ? me : people.get(id));

  /* ── 손에 든 물건 ── */
  function setHand(e, i, u) {
    if (i && itemOf(i)?.key !== itemOf(e.i)?.key) foley.warm(i); e.i = i || null; e.u = u ?? USES[itemOf(i)?.k] ?? 0; const key = itemOf(i)?.key; if (e.hand && e.hand.key !== key) { e.hand.dispose(); e.hand = null; }
    if (i && !e.hand) { const b = (e.hand = new Billboard(scene)); b.key = key; b.show(false); art(b, i, e.prof); } }
  function art(b, i, prof) { const cv = itemCanvas(i, 256, typeof i === 'object' && i && i.o === me.prof?.id ? me.prof.src : prof?.src); b.image(cv, 256 / sizeOf(i), 1); b.u.uT.value = 0; if (!cv.ready) cv.onready = () => { if (b.mat) b.image(itemCanvas(i, 256), 256 / sizeOf(i), 1); }; }
  const act = (e, k) => { e.acting = { k, t: 0 }; }, V = new THREE.Vector3(), R = new THREE.Vector3();
  function handOne(e, dt, view) {
    const h = e.hand; if (e.acting && (e.acting.t += dt) > 1.05) e.acting = null; if (!h) return; if (e.wb || e.rd || e.ph || e.disguise) { h.show(false); return; } const first = e === me && view === 1, a = e.actor; if (!a || (!first && !a.root.visible)) { h.show(false); return; } h.show(true); h.shadow.visible = false; h.t += dt;
    const t = e.acting ? Math.sin(Math.max(0, Math.min(1, e.acting.t / 1.05)) * Math.PI) : 0, up = Math.min(1, t * 1.5), k = e.acting?.k; h.scale = 1; h.u.tint.value.setRGB(...lightAt(e.pos.x, e.pos.z)); if (first) { // 1인칭: 화면 오른쪽 아래, 마실 때는 입 쪽으로
      const bob = me.move ? Math.sin(a.ph0) * 0.012 : 0; V.set(0.27 - up * (k === 'use' ? 0.2 : 0.08), -0.36 + up * (k === 'use' ? 0.16 : 0.2) + bob, -0.62).applyQuaternion(camera.quaternion).add(camera.position); h.scale = 0.62; h.root.position.copy(V); h.root.quaternion.copy(camera.quaternion); h.mesh.scale.set(h.pw * 0.62, h.ph * 0.62, 1); h.mat.depthTest = false; h.mesh.renderOrder = 50; h.u.tint.value.multiplyScalar(1.02); return; }
    h.mat.depthTest = true; h.mesh.renderOrder = 0; const sc = e.disguise ? 1 : (a.morphScale ?? 1), itemSc = Math.max(0.45, Math.min(1.4, 0.25 + 0.75 * sc)), sit = e.pose === 'sit' || e.s != null; h.scale = itemSc; const dx = camera.position.x - e.pos.x, dz = camera.position.z - e.pos.z, l = Math.hypot(dx, dz) || 1; R.set(dz / l, 0, -dx / l); const side = a.isBack ? -1 : 1, f = a.flipTo * side, off = 0.27 * sc * f * (1 - up * (k === 'use' ? 0.86 : -0.35)), z = (a.isBack ? -0.05 : 0.07) * Math.max(0.6, sc), baseY = sit ? (sc <= 0.65 ? 0.22 * sc : 0.62 * sc) : 0.55 * sc, y = e.pos.y + baseY + up * (k === 'use' ? 0.42 : 0.5) * sc + a.u.uHop.value * sc; h.place(e.pos.x + R.x * off + dx / l * z, y, e.pos.z + R.z * off + dz / l * z, camera.position.x, camera.position.z); h.shadow.visible = false; h.u.uSway.value = a.u.uSway.value;
    if (HOT.test(e.i) && (e.steam = (e.steam || 0) + dt) > 0.7) { e.steam = 0; marks.add(h.root.position.x, y + 0.24 * itemSc, h.root.position.z, 'steam', 0, 0.22, 0, 1.2, 0.16 * itemSc); }
  }
  function hands(dt, view) {
    handOne(me, dt, view);
    for (const e of people.values()) if (e.hand || e.acting) handOne(e, dt, view);
  }

  /* ── 주머니 ── 칸은 넷이고 손에 든 것도 그중 한 칸이다. l: {i, u} 또는 null, n: 든 칸(-1 빈손)
     온라인에서는 서버의 bag 이 정답이고, 칸을 바꾸는 것만 먼저 보여 준 뒤 take 로 알린다. 혼자 보기에서는 사원증마다 이 브라우저에 남긴다 */
  let l = Array(BAG).fill(null), n = -1, last = 0, srv = -1, wish = null, due = 0, q = 0, sentAt = 0, roomy = -1e9, roll = 0, rolled = 0;
  const cell = ([i, u]) => ({ i, u }), full = () => l.every(Boolean), free = () => l.indexOf(null), keep = () => { if (net.solo && me.prof) store.set({ bag: { l: l.map((e) => e && [e.i, e.u]), n } }); };
  function wear(k) { n = l[k] ? k : -1; if (n >= 0) last = n; setHand(me, l[n]?.i, l[n]?.u); hud.setBag(l, n); }
  function load(b) { l = (b?.l || Array(BAG).fill(null)).map((e) => e && cell(e)); srv = b?.n ?? -1; wear(srv); }
  // 들어온 직후. 혼자 보기면 두고 간 주머니를 찾아온다
  function enter() { clearTimeout(due); due = 0; wish = null; last = 0; load(net.solo ? readBag(store.get().bag, (i) => i.o === me.prof.id && me.prof.sp?.[i.s] === i.v) : null); }
  // k번 칸을 손에 든다. -1 은 빈손. 휠을 굴리는 동안 칸마다 알리지 않게 조금 모아서 보낸다
  function take(k) { if (!me.prof || k === n || (k >= 0 && !l[k])) return; wear(k); snd('plastic_rustle', null, { gain: 0.25 }); if (typeof me.i === 'string') fired('item:' + jobKey(me.i)); if (net.solo) return keep(); wish = k; clearTimeout(due); due = setTimeout(flush, 140); }
  // 미뤄 둔 take 를 보낸다. 손에 든 것으로 하는 일을 서버에 알리기 전에 반드시 부른다
  function flush() { if (!due) return; clearTimeout(due); due = 0; sentAt = performance.now(); net.send({ t: 'take', n: wish, q: ++q }); }
  const slot = (k) => take(k === n ? -1 : k), toggle = () => { if (n >= 0) return take(-1); const k = l[last] ? last : l.findIndex(Boolean); if (k < 0) return hud.toast('주머니가 비어 있어요.', 1800); take(k); };
  // 1인칭에서 휠: 빈손을 포함해 차례로 바꾼다. 트랙패드는 조금씩 여러 번 오므로 모아서 한 칸으로 친다
  function wheel(e) { const now = performance.now(), d = e.deltaY * (e.deltaMode ? 33 : 1); if (now - rolled > 400 || Math.sign(d) !== Math.sign(roll)) roll = 0; roll += d; if (Math.abs(roll) < 50 || now - rolled < 90) return; const s = Math.sign(roll), ring = [-1, ...l.keys()].filter((k) => k < 0 || l[k]); roll = 0; rolled = now; if (ring.length > 1) take(ring[(ring.indexOf(n) + s + ring.length) % ring.length]); }
  // 새로 하나를 얻을 자리. 네 칸이 다 찼으면 예전처럼 들고 있던 것을 내려놓는다
  function room() { if (!full()) return true; const was = me.i; if (was && drop(true)) { roomy = performance.now(); hud.toast(`주머니가 꽉 차서 ${eul(name(was))} 내려놓았어요.`, 2600); return true; } if (!was || !c.inCab()) hud.toast('주머니가 꽉 찼어요. 하나 비우고 다시 해 주세요.', 2600); return false; }
  const own = (i) => l.findIndex((e) => typeof e?.i === 'object' && e.i.o === i.o && e.i.s === i.s);
  // 혼자 보기에서 새 물건을 손에 든다. 이미 가진 내 물건이면 그 칸을 새것으로 바꾼다
  function gain(i, u) { let k = typeof i === 'object' ? own(i) : -1; if (k < 0) k = free(); if (k < 0) return; const it = itemOf(i); if (USES[it.k] && !(u > 0)) { i = LEFTOVER[it.k]; u = 0; } l[k] = { i, u }; wear(k); keep(); news(i); }
  function news(i) { const it = itemOf(i); if (!it || it.k === 'trash') return; daily.addTo('items', name(i)); fired('item'); if (typeof i === 'string') fired('item:' + jobKey(i)); if (performance.now() - roomy > 1200) hud.toast(`${eul(name(i))} 들었어요.`, 2200); snd('plastic_rustle', null, { gain: 0.4 }); }
  function hold(i) {
    if (!i) { if (!net.solo) { flush(); return void net.send({ t: 'hold', i: null }); } if (n >= 0) l[n] = null; wear(-1); return keep(); }
    const p = me.prof, mine = THINGS.includes(i); if (mine && !p.sp?.[i]) return; const v = mine ? { o: p.id, s: i, v: p.sp[i], n: '물건', k: 'thing', ...p.things?.[i] } : i; if (!(mine && own(v) >= 0) && !room()) return;
    if (net.solo) return gain(v, USES[itemOf(v)?.k] || 0); flush(); net.send({ t: 'hold', i });
  }
  // 내 물건의 그림이나 이름을 고쳤을 때(혼자 보기). 지운 것은 주머니에서도 사라진다
  function refit() { const p = me.prof; if (!net.solo || !p) return; let hit = false; l = l.map((e) => { if (typeof e?.i !== 'object' || !e) return e; const { s } = e.i, t = p.things?.[s] || {}, i = { ...e.i, v: p.sp?.[s], ...t }; if (i.v === e.i.v && i.n === e.i.n && i.k === e.i.k) return e; hit = true; return i.v ? { i, u: i.k === e.i.k ? e.u : USES[i.k] || 0 } : null; }); if (hit) { wear(n); keep(); } }
  function useFx(e) { const it = itemOf(e.i); if (!it) return; act(e, 'use'); const p = e === me ? null : e.pos; if (it.k === 'drink' || it.k === 'food') { const at = p ? { x: p.x, z: p.z } : {}; const wait = foley.use(e.i, e.u, at); if (wait === false) snd(it.k === 'drink' ? 'sip' : 'bite', p); else e.acting.t = -wait; } else { const [s] = USE[e.i] || ['emote_joy']; snd(s, p, { gain: 0.7 }); const y = e.pos.y + 1.3, k = { flower: '♥', sparkler: '★', stamp: '★' }[e.i] || (typeof e.i === 'object' ? '★' : null); if (e.i === 'sparkler') marks.burst(e.pos.x, y, e.pos.z, '★', 14); else if (k) for (let n = 0; n < 4; n++) marks.float(e.pos.x, y, e.pos.z, k); if (e.i === 'stamp') { e.stamp = '승인'; e.stT = 2.5; } } }
  function use() {
    const it = itemOf(me.i); if (!it) return hud.toast('손에 든 것이 없어요.'); if (me.acting) return; if (READS[me.i]) return c.read(me.i); if (it.k === 'trash') return hud.toast('다 썼다. 쓰레기통에 버리자.'); if (it.k === 'thing') { useFx(me); net.send({ t: 'do', k: 'use', n: 0 }); fired('use'); const s = USE[me.i]; return hud.toast(s ? s[1] : `${eul(it.n)} 높이 들어 보였다.`, 2600); }
    if (!net.solo) { flush(); return void net.send({ t: 'use' }); } useFx(me); used(me, me.u - 1); if (!me.u) after(l[n]); keep();
  }
  // 다 쓴 것은 그 칸에서 바로 빈 컵이나 봉지가 된다. 그사이 다른 것을 꺼내 들었어도
  const after = (e) => setTimeout(() => { const k = l.indexOf(e); if (k < 0) return; l[k] = { i: LEFTOVER[itemOf(e.i).k], u: 0 }; wear(n); keep(); }, 900);
  function used(e, u) { if (e !== me) { e.u = u; return; } const k = net.solo ? n : srv; if (!l[k]) return; l[k].u = u; if (k === n) { me.u = u; hud.setBag(l, n); fired(itemOf(me.i).k); if (!u) hud.toast(itemOf(me.i).k === 'drink' ? '다 마셨다. 속이 든든하다.' : '다 먹었다. 잘 먹었습니다.', 2600); } }

  /* ── 내려놓고 집기 ── */
  function spot() { // 앞에 책상이 있으면 그 위, 아니면 바닥
    const p = me.pos, fx = Math.sin(me.heading), fz = Math.cos(me.heading), S = c.space(); for (let d = 0.4; d < 1.15; d += 0.12) { const x = p.x + fx * d, z = p.z + fz * d, y = S.top(x, z, p.y + 1.35); if (y > p.y + 0.3) { if (S.ray(p.x, y + 0.08, p.z, x, y + 0.08, z) < 1) return null; const nx = x + fx * 0.07, nz = z + fz * 0.07, ny = S.top(nx, nz, p.y + 1.35); return Math.abs(ny - y) < 0.03 ? [nx, ny, nz, true] : [x, y, z, true]; } if (S.ray(p.x, p.y + 0.5, p.z, x, p.y + 0.5, z) < 1) break; }
    const k = S.ray(p.x, p.y + 0.2, p.z, p.x + fx * 0.7, p.y + 0.2, p.z + fz * 0.7, 0.05), d = Math.min(0.5, 0.7 * k - 0.05); return [p.x + fx * Math.max(0, d), S.ground(p.x + fx * d, p.z + fz * d, p.y), p.z + fz * Math.max(0, d), false]; }
  function drop(quiet) { // 내려놓았으면(온라인은 내려놓겠다고 보냈으면) true
    if (!me.i) return false; if (c.inCab()) { hud.toast('엘리베이터에 두고 내리면 안 돼요.'); return false; } if (me.air) return false; const s = spot() || [me.pos.x, me.pos.y, me.pos.z]; fired('drop'); { const rm = c.room(); if (rm && typeof me.i === 'string') fired(`drop:${rm.id}:${jobKey(me.i)}`); } if (!quiet) hud.toast(`${eul(name(me.i))} ${s[3] ? '올려놓았어요' : '내려놓았어요'}.`, 2200);
    const d = { x: cm(s[0]), y: cm(s[2]), z: Math.round(s[1] * 100), h: 0 }; if (!net.solo) { flush(); c.sendNow(); net.send({ t: 'drop', ...d }); return true; } put({ ...d, id: nextId++, f: me.f, i: me.i, u: me.u, by: me.id, at: Date.now() }); l[n] = null; wear(-1); keep(); const old = [...drops.values()].filter((x) => x.d.f === me.f); if (old.length > DROPS.floor) gone(old[0].d.id); return true;
  }
  function put(d, quiet) { if (drops.has(d.id)) gone(d.id); const e = { d, x: m(d.x), z: m(d.y), y: d.z / 100, b: null }; drops.set(d.id, e); show(e); if (!quiet && d.f === me.f && !(/cup|americano|latte|cocoa|mix|tea|juice/.test(d.i) && foley.one('cup_down', e, 0.9))) snd(/cup|americano|latte|cocoa|mix|tea/.test(d.i) ? 'cup' : 'plastic_rustle', e, { gain: 0.7 }); }
  function show(e) { const on = e.d.f === me.f; if (on && !e.b) { e.b = new Billboard(scene); art(e.b, e.d.i); e.b.show(true); } else if (!on && e.b) { e.b.dispose(); e.b = null; } }
  function gone(id) { const e = drops.get(id); if (!e) return; e.b?.dispose(); drops.delete(id); return e; }
  function pick(e) { if (!room()) return; const d = e.d; if (!net.solo) { flush(); c.sendNow(); return net.send({ t: 'pick', d: d.id }); } gone(d.id); gain(d.i, d.u); fired('pick'); }

  /* ── 건네기 ── */
  const offer = (to, kind) => { const e = people.get(to); if (!e) return hud.toast('방금 자리를 떠났어요.'); if (net.solo) return; flush(); c.sendNow(); net.send({ t: 'offer', to, kind }); act(me, 'give'); hud.toast(`${e.prof.name} 사원에게 ${kind === 'card' ? '명함을' : eul(name(me.i))} 내밀었어요. 대답을 기다려요.`); }, live = new Map();
  function offered({ from, kind, i }, until = Date.now() + OFFER_MS - 800) { const e = people.get(from); if (!e || c.hidden.has(from)) return net.send({ t: 'answer', from, kind, ok: false }); live.get(from)?.(); act(e, 'give'); snd(kind === 'card' ? 'card_swish' : 'chat_pop'); const say = (ok) => net.send({ t: 'answer', from, kind, ok }); live.set(from, hud.offer({ name: e.prof.name, text: kind === 'card' ? '명함을 내밀었어요.' : `${eul(name(i))} 건넸어요.${full() ? (me.i ? ' 주머니가 꽉 차서, 받으면 들고 있던 것은 내려놓아요.' : ' 주머니가 꽉 차서 하나 비워야 받을 수 있어요.') : ''}`, i, ms: until - Date.now(), onYes() { live.delete(from); if (kind !== 'item') return say(true); if (room()) { flush(); return say(true); } if (until - Date.now() > 1500) offered({ from, kind, i }, until); }, onNo() { live.delete(from); say(false); }, onLate() { live.delete(from); } })); }
  function gave({ from, to, kind, i }) { const mine = from === me.id, o = people.get(mine ? to : from); act(who(from) || me, 'give'); if (kind === 'item') { snd('plastic_rustle'); hud.toast(mine ? `${o?.prof.name || '사원'} 사원이 ${eul(name(i))} 받았어요.` : `${o?.prof.name || '사원'} 사원에게 ${eul(name(i))} 받았어요.`); if (mine) { daily.bump('given'); fired('give'); } if (o) c.met(o.prof); } else if (mine) { fired('card'); if (o) c.met(o.prof); hud.toast(`${o?.prof.name || '사원'} 사원이 명함을 받았어요.`); } }
  const refused = ({ id, kind }) => hud.toast(`${people.get(id)?.prof.name || '사원'} 사원이 ${kind === 'card' ? '명함을' : '물건을'} 정중히 사양했어요.`);
  function cheer(to, k) { const e = people.get(to); if (!e) return; if (Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z) > 3.8) return hud.toast('조금 더 가까이 가야 해요.'); c.sendNow(); net.send({ t: 'cheer', to, k }); }
  function cheered({ id, to, k }) { const a = who(id), b = who(to); if (!a || !b || c.hidden.has(id)) return; act(a, k); act(b, k); for (const [x, y] of [[a, b], [b, a]]) if (!x.seat) { const h = Math.atan2(y.pos.x - x.pos.x, y.pos.z - x.pos.z); if (x === me && me.move) continue; x.heading = x.hTo = h; } const x = (a.pos.x + b.pos.x) / 2, z = (a.pos.z + b.pos.z) / 2, y = a.pos.y + 1.35; setTimeout(() => { snd(k === 'toast' ? 'clink' : 'clap', { x, z }); marks.burst(x, y, z, '★', 8); }, 330); if (b === me) hud.toast(`${a.prof.name} 사원과 ${k === 'toast' ? '건배' : '하이파이브'}했어요.`); if (a === me || b === me) { fired(k); c.met((a === me ? b : a).prof); } }

  /* ── 방 안 물건 ── */
  // 만드는 데 시간이 걸리는 것: 그동안 김이 나고 소리가 난다
  function make(a, i) { if (making) return hud.toast('아직 만드는 중이에요.'); const vend = a.type === 'vend', ms = vend ? 1900 : 2700; if (full() && !me.i) return room(); making = a; hud.toast(vend ? `${eul(name(i))} 골랐다. 덜컹.` : `${eul(name(i))} 만드는 중이에요.`, ms); play(a); const n = c.floor().acts.indexOf(a), f = me.f, p = me.prof; if (n >= 0) net.send({ t: 'do', k: 'act', n }); setTimeout(() => { making = null; if (me.prof !== p) return; if (me.f !== f || Math.hypot(me.pos.x - a.x, me.pos.z - a.z) > 4) return hud.toast('자리를 비운 사이 다른 사원이 가져갔다.'); hold(i); }, ms); }
  // 나와 남이 똑같이 보고 듣는 연출
  function play(a, e = me) {
    const at = { x: a.x, z: a.z }, puff = (k, n, gap, y, up, sz) => { for (let q = 0; q < n; q++) setTimeout(() => marks.add(a.x + (Math.random() - 0.5) * 0.3, y, a.z + (Math.random() - 0.5) * 0.3, k, (Math.random() - 0.5) * 0.15, up, 0, 1.1, sz), q * gap); };
    switch (a.type) { case 'toy': c.toy?.(a, e); break; case 'coffee': snd('coffee_grind', at); setTimeout(() => snd('coffee_pour', at), 1100); puff('steam', 12, 190, 1.15, 0.4, 0.26); break; case 'vend': snd('register_beep', at); setTimeout(() => snd('can_drop', at), 500); break; case 'plant': snd('faucet', at); puff('drop', 14, 110, 1.05, -0.5, 0.11); break; case 'printer': snd('copier', at); for (let q = 0; q < 3; q++) setTimeout(() => marks.add(a.x, 1.05, a.z, 'paper', (Math.random() - 0.5) * 0.7, 0.55, (Math.random() - 0.5) * 0.7, 1.6, 0.3), 1300 + q * 450); break; case 'trash': snd('plastic_rustle', at); break; case 'open': if (e !== me) act(e, 'give'); snd(a.sfx, at); break; default: if (a.sfx) snd(a.sfx, at); }
  }
  const tell = (a) => { const n = c.floor().acts.indexOf(a); play(a); if (n >= 0) net.send({ t: 'do', k: 'act', n }); };
  function did({ id, k, n }) { const e = people.get(id); if (!e || c.hidden.has(id)) return; const fl = c.floor(); if (k === 'use') return useFx(e); if (k === 'hooray') return c.hooray?.(e); if (k === 'firework') return c.firework?.(e, n); if (k === 'act' && fl.acts[n]) return play(fl.acts[n], e); }
  function flip(s) { const off = (offs[me.f] ||= new Set()), on = off.has(s.n) ? 1 : 0; fired('light'); net.solo ? sw({ f: me.f, n: s.n, on }) : net.send({ t: 'sw', n: s.n, on }); }
  function sw({ f, n, on }) { const o = (offs[f] ||= new Set()), was = o.has(n); on ? o.delete(n) : o.add(n); if (f !== me.f || was === !on) return; const fl = c.floor(); fl.setLight?.(n, !!on); const s = fl.switches?.find((q) => q.n === n); if (s) snd('switch', { x: s.px, z: s.pz }); }

  /* ── 의자 ── */
  const taken = (n) => [...people.values()].some((e) => e.f === me.f && e.s === n);

  /* ── 할 수 있는 일 모으기 ── */
  function find(add, seated) {
    for (const e of drops.values()) if (e.b && Math.abs(e.y - me.pos.y) < 1.6) add(e.x, e.z, 1.05, { id: 'd' + e.d.id, turn: 0, y: e.y + 0.2, label: `${name(e.d.i)} 집기`, run: () => pick(e), w: -0.35 }); for (const s of c.floor().switches || []) add(s.x, s.z, 0.75, { id: 's' + s.n, y: 1.3, label: s.label, run: () => flip(s), w: 0.35 });
    if (seated) return; let best = null, bd = 1.15; c.floor().seats.forEach((s, n) => { const d = Math.hypot(s.x - me.pos.x, s.z - me.pos.z); if (d < bd && Math.abs(s.y - me.pos.y) < 1.2 && !taken(n)) { bd = d; best = { ...s, n }; } }); if (best) add(best.x, best.z, 0.92, { id: 'seat', turn: 0.15, y: best.y + 0.25, label: '앉기', run: () => c.sit(best), w: 0.2 });
  }
  let toyed = 0; // 만지는 물건은 서버가 1초에 다섯 번까지만 옮겨 주니 그보다 천천히
  function doing(a, open) { // 처리했으면 true
    switch (a.type) { case 'toy': { const now = performance.now(); if (now - toyed < 280) return true; toyed = now; tell(a); if (a.toast) hud.toast(typeof a.toast === 'string' ? a.toast : rand(a.toast), 2400); return true; }
      case 'trash': if (!me.i) return true; tell(a); hud.toast(`${eul(name(me.i))} 버렸다.`, 2200); hold(null); fired('trash'); return true;
      case 'tv': c.tv(a.tv); return true;
      case 'open': c.open(a, () => { act(me, 'give'); tell(a); }); return true;
      case 'plant': tell(a); hud.toast(rand(['잎이 조금 고개를 들었다.', '흙이 물을 꿀꺽 마셨다.', '나무꾼이 보면 좋아할 것이다.']), 2600); fired('plant'); return true; case 'printer': tell(a); hud.toast('따끈한 종이가 나온다.', 2600); setTimeout(() => hold('doc'), 2300); return true; case 'coffee': case 'vend': case 'items': if (a.take) { if (l.some((e) => e?.i === a.items[0])) { hud.toast('주머니에 이미 하나 있어요. 꺼내서 들어 보세요.', 2600); return true; } snd(a.sfx, a); hold(a.items[0]); return true; } source = a; open(); return true;
    } return false;
  }
  // 꺼 둔 불과 화면을 층에 맞춘다. CCTV 로 보는 다른 층에도 쓴다
  function fit(fl) { for (const s of fl.switches || []) fl.setLight?.(s.n, !offs[fl.f]?.has(s.n)); c.fitTv(fl); }
  return {
    drops, art, fit, hold(i) { const a = source; source = null; if (i && a && (a.type === 'coffee' || a.type === 'vend') && !THINGS.includes(i)) return make(a, i); hold(i); }, closeSource() { source = null; }, setHand, enter, got(i, u) { load({ l: [i ? [i, u] : null, null, null, null], n: 0 }); if (i) news(i); }, slot, toggle, wheel, refit, get full() { return full(); }, use, drop: () => drop(), pick, offer, cheer, find, doing, hands, taken, act,
    floor() { for (const e of drops.values()) show(e); fit(c.floor()); },
    update(dt, view) { hands(dt, view); for (const e of drops.values()) if (e.b) { e.b.u.tint.value.setRGB(...lightAt(e.x, e.z)); e.b.place(e.x, e.y, e.z, camera.position.x, camera.position.z); if (HOT.test(e.d.i) && Math.random() < dt * 0.7) marks.add(e.x, e.y + 0.25, e.z, 'steam', 0, 0.2, 0, 1.2, 0.15); } },
    tags(tag) { for (const e of drops.values()) if (e.b && typeof e.d.i === 'object' && Math.hypot(e.x - me.pos.x, e.z - me.pos.z) < 2.6) tag('i:' + e.d.id, e.x, e.y + 0.42, e.z, name(e.d.i), ''); },
    drop1: gone, leave(e) { e.hand?.dispose(); e.hand = null; }, reset() { for (const id of [...drops.keys()]) gone(id); },
    welcome(m) { this.reset(); for (const d of m.drops || []) put(d, true); for (const f of Object.keys(offs)) offs[f] = new Set(); for (const [f, l] of Object.entries(m.off || {})) offs[f] = new Set(l); const w = wish; clearTimeout(due); due = 0; wish = null; load(m.bag); this.floor(); if (w !== null) take(w); }, // 끊긴 사이에 바꾼 손은 다시 알린다
    // 내 주머니가 바뀌었다. got 은 새로 얻었다는 표시. 방금 내가 바꾼 칸을 서버가 아직 모르면(q) 손은 내 것을 따른다
    on: { bag(m) { if (!me.prof) return; if (!due && (m.q === q || performance.now() - sentAt > 3000)) wish = null; l = m.l.map((e) => e && cell(e)); srv = m.n; wear(wish !== null && (wish < 0 || l[wish]) ? wish : srv); if (m.got) news(l[srv]?.i); },
      use(m) { const e = who(m.id); if (!e) return; useFx(e); used(e, m.u); }, put: (m) => put(m.d), gone(m) { const e = gone(m.d); if (e && m.id) { const p = who(m.id); if (p) act(p, 'give'); if (e.d.f === me.f) snd('plastic_rustle', e, { gain: 0.5 }); if (m.id === me.id) fired('pick'); } }, offer: offered, gave, refused, cheer: cheered, do: did, sw },
  };
}
