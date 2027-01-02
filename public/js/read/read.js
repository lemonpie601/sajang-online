// 책과 잡지. 책장 앞에서 고르기(shelf.js), 펼쳐 읽기(reader.js), 다른 사원이 들고 읽는 모습을 묶는다.
// 읽는 화면과 글은 처음 펼칠 때 받아 온다. 서버에는 지금 무엇을 읽는지만 보낸다: {t:'read', i:책 또는 null}, 쪽을 넘길 때 {t:'do', k:'page'}
// 바깥에서: G.read.shelf(할 일)  open(책)  on  update  tags  reset
import * as THREE from 'three';
import { Billboard } from '../actor.js';
import { close, h, open as openWindow, use } from '../ui.js';
import { store } from '../net.js';
import { READS } from './titles.js';
import { openBook, readyCover } from './cover.js';

export const FONTS = ['gowun-batang@5', 'nanum-pen-script@5'].map((n) => `https://cdn.jsdelivr.net/npm/@fontsource/${n}/400.css`);
export const sheet = (href, ms) => new Promise((ok) => { const l = h('link', { rel: 'stylesheet', href }), end = () => ok(l); l.onload = l.onerror = end; document.head.append(l); setTimeout(end, ms); });

// 누르던 단추가 꺼지거나 사라지면 글쇠가 창 밖으로 샌다. 창이 열려 있는 동안에는 보고 있는 화면으로 돌려준다. box: 화면을 담은 칸, on: 열려 있나
export const keysTo = (box, on) => addEventListener('keydown', (e) => {
  const root = box(); if (!on() || !root || root.contains(e.target) || e.ctrlKey || e.metaKey || e.altKey) return; root.focus({ preventScroll: true });
  const k = new KeyboardEvent('keydown', { code: e.code, key: e.key, repeat: e.repeat, shiftKey: e.shiftKey, bubbles: true, cancelable: true }); e.stopImmediatePropagation(); if (!root.dispatchEvent(k)) e.preventDefault();
}, true);

export function createRead(c) {
  const { G, hud, net, me, people, hidden, audio, scene, camera, lightAt, fired } = c, hold = h('div', { className: 'rdHold' }), books = new Map(), V = new THREE.Vector3(); let on = false, mods = null, reader = null, shelf = null, back = null, turnAt = 0, my = 0;
  hold.style.cssText = 'display:flex;flex:1;min-width:0;height:100%';
  const sfx = (n, gain = 1) => audio.play(n, { gain }), lite = () => (document.documentElement.classList.contains('soft') ? 'soft' : ['lite', 'low'].includes(G.settings.quality)), dead = (e) => hidden.has(e.id);
  const visitApi = {
    load() {
      if (net.solo) return reader?.setVisits(store.get().visits || []);
      if (net.live) net.send({ t: 'visits' });
    },
    write(m) {
      if (net.solo) {
        const p = me.prof || {};
        const n = { id: Date.now(), by: me.id || 'me', name: p.name || '나', dept: p.dept || '', gen: p.gen || '', rank: p.rank || 'staff', m, at: Date.now() };
        const next = [n, ...(store.get().visits || [])].slice(0, 100);
        store.set({ visits: next });
        reader?.addVisit(n);
        return true;
      }
      if (!net.live) return false;
      net.send({ t: 'visit', m });
      return true;
    },
    remove(id) {
      if (net.solo) {
        const next = (store.get().visits || []).filter((v) => v.id !== id);
        store.set({ visits: next });
        reader?.dropVisit(id);
        return;
      }
      if (net.live) net.send({ t: 'unvisit', id });
    },
    meId: () => me.prof?.id || me.id || '',
    hidden: (uid) => hidden.has(uid),
    solo: () => net.solo,
  };
  const load = () => (mods ||= Promise.all([import('./reader.js'), import('./shelf.js'), sheet(new URL('../../css/read.css', import.meta.url).href, 4000), ...FONTS.map((u) => sheet(u, 1500))]).then(([r, s]) => {
    reader = r.createReader({ sfx, lite, visit: visitApi, turned() { const now = performance.now(); if (now - turnAt > 700 && !net.solo) { turnAt = now; net.send({ t: 'do', k: 'page', n: 0 }); } }, take(id) { if (G.IA.full && !me.i) { hud.toast('주머니가 꽉 찼어요. 하나 비우고 다시 해 주세요.', 2600); return false; } G.hold(id); return true; } });
    shelf = s.createShelf({ sfx, who: (id) => [...people.values()].filter((e) => e.rd === id && e.f === me.f && !dead(e)).map((e) => e.prof.name) });
  }).catch((e) => { mods = null; throw e; }));
  keysTo(() => hold.firstChild, () => on);
  // 지금 읽는 책을 모두에게 알린다. 자리만 어두워지고 남들에게는 펼친 책이 보인다
  function tell(id) { if ((me.rd || null) === id) return; me.rd = id; if (!net.solo) net.send({ t: 'read', i: id }); }
  function off() { on = false; my++; back = null; reader?.reset(); shelf?.reset(); hold.replaceChildren(); tell(null); }
  async function start() { G.release?.(); use(G); const n = ++my; try { await load(); } catch { hud.toast('책을 펼치지 못했어요. 새로고침한 뒤 다시 해 주세요.', 4000); return false; } if (n !== my || !G.me.prof || !c.free()) return false; if (!on) { openWindow('책과 잡지', hold, { kind: 'read', sound: null, close: off }); on = true; } return true; }
  function browse(at) { hold.replaceChildren(shelf.root); tell(null); shelf.show({ ...back, at, done(id) { if (id) page(id, 'shelf'); else close(); } }); }
  function page(id, from) { hold.replaceChildren(reader.root); tell(id); fired('read'); reader.open(id, { from, done(was) { if (was === 'shelf' && back) browse(id); else close(); } }); }
  async function open(id, from = 'bag') { if (!READS[id] || !(await start())) return; back = null; page(id, from); }
  async function browseAt(a) { if (a.ids.length === 1) return open(a.ids[0], 'desk'); if (!(await start())) return; back = { name: a.name, ids: a.ids, face: a.face, wood: a.wood }; sfx('paper', 0.4); browse(); }

  /* ── 들고 읽는 모습 ── */
  function dropBook(e) { const q = books.get(e); if (q) { q.b.dispose(); books.delete(e); } }
  function bookOf(e) { let q = books.get(e); if (q && q.id !== e.rd) { dropBook(e); q = null; } if (!q) { q = { id: e.rd, b: new Billboard(scene), t: 0 }; q.b.show(false); const { b, id } = q, draw = () => { if (books.get(e) === q) b.image(openBook(id), 256 / 0.46, 1); }; books.set(e, q); draw(); readyCover(id).then(draw); } return q; }
  function update(dt, view) {
    for (const e of [me, ...people.values()]) {
      const a = e.actor; if (!e.rd || !a) { if (books.has(e)) dropBook(e); continue; } const q = bookOf(e), b = q.b, show = a.root.visible && !(e === me && view === 1) && !(e.f && e.f !== me.f); b.show(show); if (!show) continue; b.shadow.visible = false; b.t += dt; q.t = Math.max(0, q.t - dt * 2.4);
      const sc = e.disguise ? 1 : (a.morphScale ?? 1), sit = e.pose === 'sit' || e.s != null; b.scale = Math.max(0.45, Math.min(1.4, 0.25 + 0.75 * sc)); const dx = camera.position.x - e.pos.x, dz = camera.position.z - e.pos.z, l = Math.hypot(dx, dz) || 1, z = (a.isBack ? -0.12 : 0.15) * Math.max(0.6, sc), baseY = sit ? (sc <= 0.65 ? 0.22 * sc : 0.56 * sc) : 0.5 * sc, y = e.pos.y + baseY + a.u.uHop.value * sc + Math.sin(b.t * 1.7) * 0.006; b.flip = 1 - 0.1 * Math.sin(Math.PI * q.t); b.u.tint.value.setRGB(...lightAt(e.pos.x, e.pos.z)); b.u.uFade.value = a.u.uFade.value; b.place(e.pos.x + dx / l * z, y, e.pos.z + dz / l * z, camera.position.x, camera.position.z); b.shadow.visible = false;
    }
    for (const e of books.keys()) if (e !== me && people.get(e.id) !== e) dropBook(e);
  }
  const tags = (tag) => { for (const e of people.values()) if (e.rd && e.actor && !dead(e) && e.f === me.f && Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z) < 3.2) tag('r:' + e.id, e.pos.x, e.pos.y + (e.s != null ? 0.55 : 0.46), e.pos.z, `${READS[e.rd]} 읽는 중`, ''); };

  // 사람 정보를 game.js 가 먼저 고친 뒤에 읽는다
  const later = (f) => (m) => setTimeout(f, 0, m), set = (id, i) => { const e = people.get(id); if (e) e.rd = READS[i] ? i : null; };
  net.on('read', (m) => { const e = people.get(m.id); if (!e) return; e.rd = READS[m.i] ? m.i : null; if (e.f === me.f && !dead(e)) audio.play(m.i ? 'paper' : 'book', { x: e.pos.x, z: e.pos.z, gain: 0.35 }); });
  net.on('do', (m) => { if (m.k !== 'page') return; const e = people.get(m.id), q = e && books.get(e); if (!q || dead(e)) return; q.t = 1; audio.play('page', { x: e.pos.x, z: e.pos.z, gain: 0.5 }); });
  net.on('floor', later((m) => set(m.id, m.r))); net.on('join', later((m) => set(m.p.id, m.p.r)));
  net.on('welcome', later((m) => { for (const p of m.people) set(p.id, p.r); if (me.rd && !net.solo) net.send({ t: 'read', i: me.rd }); }));
  net.on('visits', (m) => reader?.setVisits(m.list || []));
  net.on('visit', (m) => { if (m.n) reader?.addVisit(m.n); });
  net.on('unvisit', (m) => reader?.dropVisit(m.id));
  net.on('error', (m) => { if (m.code === 'visit') reader?.visitError(m.message); });
  return { shelf: browseAt, open, update, tags, get on() { return on; }, get reader() { return reader; }, get shelfView() { return shelf; }, reset() { if (on) close(); me.rd = null; for (const e of [...books.keys()]) dropBook(e); for (const e of people.values()) e.rd = null; } };
}
