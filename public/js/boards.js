// 사옥의 화이트보드: 지금 층의 판마다 그림과 텍스처를 두고, 서버와 주고받고, 그리는 사원의 손에 펜을 쥐여 준다.
// 펜을 쥐고 그리는 화면(카메라, 손가락, 도구)은 boardpen.js 에 있다. 서버가 없으면 그림을 이 브라우저에 남긴다.
import * as THREE from 'three';
import { ASK_MS, BATCH_NUMS, BOARDS, Board, RUB, SOLO_CAP, STROKE_NUMS, TALL, face, steps, thin } from './boardcore.js';
import { Ink } from './boardpaint.js';
import { Billboard, damp } from './actor.js';
import { itemCanvas } from './itemart.js';
import { createPen } from './boardpen.js';
const SOLO = 'sajang-boards', UPLOAD = 100, SEND = 160, PEN = 0.24; // 텍스처를 올리는 간격과 보내는 간격(ms), 펜 크기(m)
export const savedSolo = () => { try { return JSON.parse(localStorage.getItem(SOLO)) || {}; } catch { return {}; } };

// 판 v {bd, m, size, fl} 에 그림 한 장을 붙인다. CCTV 로 보는 다른 층의 판도 이것을 쓴다(cctvset.js).
// 텍스처는 그 층에 있을 때, 그림이 있는 판에만 만든다. 보이는 동안 0.1초에 한 번까지만 올린다
export function sheet(v, { hidden, lite: half, lightAt }) {
  v.ink = new Ink(v.bd.W, 0.5, (by) => hidden.has(by)); const src = half ? document.createElement('canvas') : v.ink.cv; if (half) { src.width = v.ink.w >> 1; src.height = v.ink.h >> 1; }
  const tex = (v.tex = new THREE.CanvasTexture(src)); tex.colorSpace = THREE.SRGBColorSpace; tex.premultiplyAlpha = true; tex.anisotropy = 4; const mesh = (v.mesh = new THREE.Mesh(new THREE.PlaneGeometry(...v.size), new THREE.MeshBasicMaterial({ map: tex, transparent: true, premultipliedAlpha: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1 }))); mesh.name = 'ink'; mesh.applyMatrix4(v.m); mesh.translateZ(0.004); v.fl.group.add(mesh);
  mesh.onBeforeRender = () => { const now = performance.now(); if (!v.dirty || now - v.at < UPLOAD) return; v.at = now; v.dirty = false; if (half) { const g = src.getContext('2d'); g.clearRect(0, 0, src.width, src.height); g.drawImage(v.ink.cv, 0, 0, src.width, src.height); } mesh.material.color.setRGB(...lightAt(mesh.position.x, mesh.position.z)); tex.needsUpdate = true; };
}
export function unsheet(v) { if (!v.ink) return; v.fl.group.remove(v.mesh); v.mesh.geometry.dispose(); v.mesh.material.dispose(); v.tex.dispose(); v.ink = v.tex = v.mesh = null; }

// c: { G, scene, camera, canvas, net, me, people, hidden, hud, audio, fired, lightAt, lite(), floor(), space(), sendNow(), stepUp(x, z, h), away() }
export function createBoards(c) {
  const { scene, camera, net, me, people, hidden, hud, audio, fired } = c, cur = new Map(), names = new Map(), cards = new Map(); let cv0 = null, soloT = 0, askedAt = -1e9, toldOld = false, horrorOn = false;
  const mine = () => me.id, nameOf = (id) => (id === me.id ? me.prof?.name : people.get(id)?.prof.name || names.get(id)) || (id ? '퇴근한 사원' : '예전에 그린 그림');

  /* ── 판과 텍스처 ── */
  function show(v) { if (!v.ink) { sheet(v, { hidden, lite: c.lite(), lightAt: c.lightAt }); repaint(v); } if (v.mesh) v.mesh.visible = !horrorOn; return v; }
  const hide = unsheet;
  function repaint(v) { if (!v.ink) return; v.ink.redraw(v.bd.list); v.dirty = true; }
  // 뺀 선들이 있던 자리만 다시 그린다
  function erase(v, gone) { if (!v.ink || !gone.length) return; const r = [1e9, 1e9, 0, 0]; for (const st of gone) { const b = v.ink.box(st); r[0] = Math.min(r[0], b[0]); r[1] = Math.min(r[1], b[1]); r[2] = Math.max(r[2], b[2]); r[3] = Math.max(r[3], b[3]); } v.ink.redraw(v.bd.list, r); v.dirty = true; }
  // 선을 잇고 늘어난 만큼 그린다. 이어 붙인 자리에 생긴 작은 매듭은 손을 멈추면 한 번 다시 그려 없앤다
  const wet = new Map(); function dry() { const t = performance.now(); for (const [st, w] of wet) if (t - w.at > 500) { wet.delete(st); if (!st.gone && w.v.ink && cur.get(w.v.id) === w.v) erase(w.v, [st]); } }
  function grow(v, st, abs) { const from = { i: st.p.length, x: st.x, y: st.y }; v.bd.extend(st, abs); show(v).ink.more(st, from, v.bd.list); v.dirty = true; wet.set(st, { v, at: performance.now() }); }
  function begin(v, st, abs) { const n = v.bd.add(st, abs); show(v).ink.more(n, null, v.bd.list); v.dirty = true; return n; }

  // 층이 바뀌었다. 앞 층의 텍스처는 버리고, 새 층의 그림은 서버(ask)나 이 브라우저에서 가져온다
  function floor(fl) {
    pen.stop(true); for (const v of cur.values()) hide(v); cur.clear(); names.clear(); const keep = net.solo ? savedSolo() : null;
    for (const { id, m, w } of fl.boards) { const v = { id, m, fl, size: face(w), bd: new Board(id), at: -1e9, dirty: false, ink: null }; cur.set(id, v); if (keep?.[id]) { try { v.bd.load(keep[id]); } catch { /* 읽을 수 없는 그림은 빈 판으로 */ } if (v.bd.list.length) show(v); } }
  }
  const ask = () => { if (!net.solo && net.live) { askedAt = performance.now(); net.send({ t: 'wb' }); } };
  function keepSolo() { clearTimeout(soloT); soloT = 0; const all = savedSolo(); for (const v of cur.values()) if (v.bd.list.length) all[v.id] = v.bd.pack(); else delete all[v.id]; try { localStorage.setItem(SOLO, JSON.stringify(all)); } catch { /* 저장 공간이 없으면 이번에만 보인다 */ } }
  const soloLater = () => { soloT ||= setTimeout(keepSolo, 1200); }; addEventListener('pagehide', () => soloT && keepSolo());

  /* ── 내가 긋는 선 ── 화면에는 바로 그리고, 조금씩 모아 점을 덜어 낸 뒤 보낸다 */
  let now = null, count = 0; const waiting = new Map(); // 번호를 못 받은 선 {n: {v, st}}
  const alone = () => { for (const e of people.values()) if (e.f === me.f) return false; return true; };
  function down(v, ink, nib, x, y) {
    if (!net.solo && !net.live) { hud.toast('연결이 끊겨서 잠깐 그릴 수 없어요.', 2200); return false; } count++; now = { v, n: count, sent: 0, x, y, at: performance.now(), st: null }; now.st = begin(v, { by: mine(), c: ink, w: nib, ...(net.solo ? {} : { s: 1e12 + count }) }, [x, y]); if (!net.solo) waiting.set(count, { v, st: now.st }); snd(v); return true;
  }
  function move(x, y) { if (!now) return; const { st, v } = now; if (st.gone) { now = null; return; } if (Math.hypot(x - st.x, y - st.y) < 5) return; grow(v, st, [x, y]); if (st.p.length - now.sent >= BATCH_NUMS - 8) flush(); if (st.p.length > STROKE_NUMS - BATCH_NUMS) { const { c: ink, w } = st; up(); down(v, ink, w, x, y); } }
  // 아직 안 보낸 점을 덜어 내고 그 자리를 덜어 낸 것으로 바꾼다. 그래야 서버에 남는 선과 같아진다
  function flush() {
    if (!now) return; const { v, st, n, sent } = now; if (st.gone) { now = null; return; } if (st.p.length === sent) return; const raw = []; let { x, y } = now; for (let i = sent; i < st.p.length; i += 2) { x = i ? x + st.p[i] : st.p[0]; y = i ? y + st.p[i + 1] : st.p[1]; raw.push(x, y); }
    const all = thin(sent ? [now.x, now.y, ...raw] : raw), abs = sent ? all.slice(2) : all; v.bd.nums -= raw.length; st.p.length = sent; if (!sent) { st.p.push(abs[0], abs[1]); [st.x, st.y] = abs; v.bd.nums += 2; } else { st.x = now.x; st.y = now.y; } v.bd.extend(st, sent ? abs : abs.slice(2)); st.bb = null;
    if (!net.solo) net.send({ t: 'wbs', n, ...(sent ? {} : { b: v.id, c: st.c, w: st.w }), p: steps(abs) }); now.sent = st.p.length; now.x = st.x; now.y = st.y; now.at = performance.now(); if (st.c !== RUB) fired('draw'); if (net.solo) { erase(v, v.bd.trim(SOLO_CAP)); soloLater(); }
  }
  const up = () => { flush(); now = null; };
  // 두 손가락으로 확대하려던 것이면 막 시작한 선을 없던 일로 한다
  function cancel() { if (!now) return; const { v, st, n, sent } = now; if (sent) return up(); now = null; waiting.delete(n); erase(v, v.bd.drop((q) => q === st)); }
  function undo(v) { up(); const last = v.bd.lastOf(mine()); if (!last) return hud.toast('되돌릴 내 그림이 없어요.', 2000); if (!net.solo) return net.send({ t: 'wbu' }); erase(v, v.bd.drop((st) => st === last)); soloLater(); }
  function wipe(v) { up(); if (!net.solo) return net.send({ t: 'wbw' }); v.bd.drop(() => true); repaint(v); soloLater(); }
  let sndAt = 0; const snd = (v, gain = 0.35) => { const t = performance.now(); if (t - sndAt < 700) return; sndAt = t; audio.play('pen', { x: v.m.elements[12], z: v.m.elements[14], gain }); };

  /* ── 서버에서 온 소식 ── */
  const on = (t, f) => net.on(t, (m) => { const v = cur.get(m.b); if (v || m.b === undefined || m.b === null) f(m, v); });
  on('wb', (m, v) => { if (!v) return; for (const [id, n] of m.who) names.set(id, n); for (const [n, w] of waiting) if (w.v === v) waiting.delete(n); if (now?.v === v) now = null; v.bd.load({ who: m.who.map(([id]) => id), l: m.l }); if (v.bd.list.length || pen.on === v) show(v); repaint(v); });
  on('wbs', (m, v) => {
    if (!v) return; let st; if (m.c !== undefined) { const abs = v.bd.fit(m.p); if (!abs) return; st = begin(v, { s: m.s, by: m.id, c: m.c, w: m.w }, abs); } else { st = v.bd.find(m.s); const abs = st && v.bd.fit(m.p); if (!abs) return; grow(v, st, abs); }
    if (hidden.has(st.by)) return; const e = people.get(st.by); if (e) { e.tip = { v, x: st.x, y: st.y, at: performance.now(), rub: st.c === RUB }; if (pen.on === v) pen.tip(st.by, e.prof.name, st); } snd(v, 0.25);
  });
  on('wbk', (m) => { const w = waiting.get(m.n); if (!w) return; waiting.delete(m.n); w.st.s = m.s; w.v.bd.list.sort((a, b) => a.s - b.s); });
  on('wbx', (m) => { const w = waiting.get(m.n); waiting.delete(m.n); if (now?.n === m.n) now = null; if (w) erase(w.v, w.v.bd.drop((st) => st === w.st)); if (performance.now() - askedAt > 3500) ask(); });
  on('wbd', (m, v) => { if (!v) return; const s = new Set(m.s); erase(v, v.bd.drop((st) => s.has(st.s))); if (m.old && pen.on === v && !toldOld) { toldOld = true; hud.toast('판에 자리가 모자라서 가장 오래된 선부터 지워지고 있어요.', 4500); } });
  on('wbc', (m, v) => { closeCard(m.id); if (!v) return; const had = v.bd.list.length; v.bd.drop(() => true); if (now?.v === v) now = null; repaint(v); if (had && (pen.on === v || m.id === mine() || m.by === mine())) hud.toast(m.by ? `${nameOf(m.by)} 사원이 좋다고 해서 ${BOARDS[v.id].name} 화이트보드를 지웠어요.` : `${BOARDS[v.id].name} 화이트보드를 지웠어요.`, 3600); });
  // 전부 지워도 되는지 묻기
  const closeCard = (id) => { cards.get(id)?.(); cards.delete(id); };
  on('wbq', (m) => {
    if (m.id === mine()) return hud.toast(`다른 사원이 그린 그림이 있어서 옆 사원 ${m.n}명에게 물어봤어요. 한 명이 좋다고 하면 지워져요.`, 5500); if (hidden.has(m.id)) return; closeCard(m.id); audio.play('chat_pop'); const say = (ok) => { cards.delete(m.id); net.send({ t: 'wby', from: m.id, b: m.b, ok }); };
    cards.set(m.id, hud.offer({ name: nameOf(m.id), text: `${BOARDS[m.b].name} 화이트보드를 전부 지우자고 해요.`, yes: '지워요', no: '그대로 둬요', ms: ASK_MS - 1000, onYes: () => say(true), onNo: () => say(false), onLate: () => cards.delete(m.id) }));
  });
  on('wbn', (m) => { closeCard(m.id); if (m.id === mine() && m.by) hud.toast(`${nameOf(m.by)} 사원이 그대로 두자고 해요.`, 3000); });
  net.on('wbat', (m) => { if (m.id !== mine()) { const e = people.get(m.id); if (e) { e.wb = m.b; e.tip = null; } return; } if (m.b || !pen.on) return; pen.stop(true); hud.toast(m.no === 'far' ? '화이트보드에서 너무 멀어졌어요.' : '지금은 화이트보드에 그릴 수 없어요.', 3500); });
  net.on('welcome', (m) => { for (const p of m.people) { const e = people.get(p.id); if (e) e.wb = p.d || null; } waiting.clear(); now = null; ask(); if (pen.on) { c.sendNow(); net.send({ t: 'wbat', b: pen.on.id }); } });
  net.on('join', ({ p }) => { const e = people.get(p.id); if (e) e.wb = p.d || null; }); net.on('floor', (m) => { const e = people.get(m.id); if (e) { e.wb = m.d || null; e.tip = null; } }); net.on('down', () => { waiting.clear(); now = null; });

  /* ── 남이 쥔 펜 ── 긋는 동안은 펜 끝이 선을 따라가고, 쉬는 동안은 손 옆에 있다 */
  const P = new THREE.Vector3(), Q = new THREE.Vector3(); // 자리와 화면 오른쪽
  function pens(dt) {
    for (const e of people.values()) {
      const v = e.wb && e.f === me.f && !hidden.has(e.id) && e.actor?.root.visible ? cur.get(e.wb) : null; if (!v) { if (e.pen) { e.pen.dispose(); e.pen = null; } continue; } const t = e.tip?.v === v && performance.now() - e.tip.at < 1500 ? e.tip : null; let b = e.pen; if (!b) { b = e.pen = new Billboard(scene); cv0 ||= itemCanvas('pen', 256); b.image(cv0, 256 / PEN, 1); b.u.uT.value = 0; b.shadow.visible = false; b.pos = null; }
      if (t) P.set((t.x / v.bd.W - 0.5) * v.size[0], (0.5 - t.y / TALL) * v.size[1], 0.05).applyMatrix4(v.m); else P.set(Math.sin(e.heading) * 0.2 + Math.cos(e.heading) * -0.3, 0.92, Math.cos(e.heading) * 0.2 + Math.sin(e.heading) * 0.3).add(e.pos);
      if (!b.pos) b.pos = P.clone(); for (const k of 'xyz') b.pos[k] = damp(b.pos[k], P[k], 14, dt); Q.set(1, 0, 0).applyQuaternion(camera.quaternion); b.u.tint.value.setRGB(...c.lightAt(e.pos.x, e.pos.z)); b.place(b.pos.x + Q.x * PEN * 0.3, b.pos.y - PEN * 0.16, b.pos.z + Q.z * PEN * 0.3, camera.position.x, camera.position.z); b.shadow.visible = false;
    }
  }

  const pen = createPen({ ...c, cur, show, down, move, up, cancel, undo, wipe, nameOf, mine, get busy() { return !!now; } });
  return {
    floor, ask, get on() { return !!pen.on; }, start(id) { if (horrorOn) return; const v = cur.get(id); if (v && !pen.on) pen.start(show(v)); }, stop: () => pen.stop(), cam: (dt) => pen.cam(dt),
    setHorror(on) { horrorOn = !!on; if (horrorOn) pen.stop(true); for (const v of cur.values()) if (v.mesh) v.mesh.visible = !horrorOn; },
    leave(e) { e.pen?.dispose(); e.pen = null; }, refresh() { for (const v of cur.values()) repaint(v); }, reset() { pen.stop(true); if (soloT) keepSolo(); },
    update(dt) { if (now && performance.now() - now.at > (net.solo || alone() ? 700 : SEND)) flush(); dry(); pens(dt); }, views: cur,
  };
}
