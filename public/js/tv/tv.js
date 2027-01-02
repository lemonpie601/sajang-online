// 벽 화면(TV): 서버가 정한 상태를 받아 두고, 지금 눈에 보이는 화면에만 채널 그림을 그려 올린다.
// 목록과 규칙은 core.js, 그리는 도구는 kit.js, 채널 그림은 work.js fun.js calm.js, 고르는 창은 remote.js, 유튜브 창은 watch.js 에 있다.
// 층을 처음 볼 때 채널 그림 파일을 받고, 사진은 그 화면에 나올 차례가 되어서야 받는다. 서버가 없으면(혼자 보기) 이 창 안에서만 바뀐다.
import * as THREE from 'three';
import { CHANNELS, TV, TVS, channelNow, fresh, photoNow, tubeId } from './core.js';
import { H, INK, PAPER, SILVER, SOFT, W, fill, rr, rrs, star, txt, wide } from './kit.js';
import { createWallTube } from './walltube.js';
import { Avatar } from '../avatar.js';
import { figure, toast } from '../ui.js';
import { kst, now as clock } from '../time.js';
const SIZE = { lite: 512, low: 512, mid: 640, high: 960 }, CAP = { lite: 4, low: 6, mid: 8, high: 12 }; // 품질마다 그림판의 폭과 초당 장수
const KEYS = Object.keys(CHANNELS), IDS = Object.keys(TVS), FADE = 320, TAG = 3400, AFTER = 60_000; // 채널이 바뀔 때 밝아지는 시간, 채널 이름표가 떠 있는 시간, 영상이 끝난 뒤 다른 화면으로 넘어가기까지(ms)
const blank = (s) => ({ s, on: 1, c: TVS[s].c, at: 0, by: null, name: '', p: null, m: '', mb: null, mn: '', l: [], y: null });

// c: { G, camera, net, me, people, hidden, audio, fired, built, quality(), soft, space(), fl(), sendNow() }
export function createTv(c) {
  const { G, camera, net, me, people, hidden, audio, fired } = c, all = new Map(IDS.map((s) => [s, blank(s)])), views = new Set(), watching = new Map(); // watching: 유튜브 창을 연 사원 {id: {n 화면 차례, at}}
  let set = null, asked = null, screen = null, mine = null; // 채널 그림들, 받는 중인 약속, 열려 있는 리모컨, 내가 보고 있는 유튜브

  /* ── 채널 그림 ── */
  function load() { return (asked ||= Promise.all([import('./work.js'), import('./fun.js'), import('./calm.js')]).then((l) => { set = Object.assign({}, ...l.map((m) => m.default)); poke(); return set; }).catch((e) => { asked = null; throw e; })); }
  const poke = () => { for (const v of views) v.due = 0; };
  const npcs = new Map(), npc = (n) => { let e = npcs.get(n); if (!e) { e = new Image(); e.onload = () => { e.ok = true; poke(); }; e.src = `assets/npc/${n}.webp`; npcs.set(n, e); } return e.ok ? e : null; };

  /* ── 사진 ── 나올 차례가 된 것만 받는다. 볼 수 없다고 한 사진(gone)은 다시 묻지 않는다 */
  const shots = new Map();
  function shot(p) {
    if (!p) return null; if (p.img) return p.img; let e = shots.get(p.id); if (e) { shots.delete(p.id); shots.set(p.id, e); if (e.img || e.busy || e.gone || performance.now() < e.again) return e.img; } else shots.set(p.id, (e = { img: null }));
    e.busy = true; fetch(`/api/tv/${p.id}`, { headers: { Authorization: `Bearer ${net.token}` } }).then(async (r) => { if (!r.ok) { e.gone = r.status === 404 || r.status === 403; throw 0; } const b = await createImageBitmap(await r.blob()), v = document.createElement('canvas'); v.width = b.width; v.height = b.height; v.getContext('2d').drawImage(b, 0, 0); b.close?.(); e.img = v; poke(); screen?.changed(); }).catch(() => { e.again = performance.now() + 15_000; }).finally(() => { e.busy = false; });
    while (shots.size > 14) { const [k, o] = shots.entries().next().value; if (o.img) o.img.width = o.img.height = 1; shots.delete(k); } return null;
  }

  /* ── 지금 무엇이 나오나 ── 내가 가린 사원의 것은 내 화면에서만 뺀다 */
  function shown(s) { const st = all.get(s), t = clock(), out = { ...st, l: st.l.filter((p) => !hidden.has(p.by) && fresh(p, t)) }; if (hidden.has(st.mb)) out.m = out.mn = ''; if (st.y && hidden.has(st.y.by)) out.y = null; return out; }
  const over = (y, t) => (y.n ? t > y.at + y.n * 1000 : t > y.at + 6 * 3.6e6);
  function what(s, sh, t) { if (sh.c === 'tube' && (!sh.y || (over(sh.y, t) && t > sh.y.at + sh.y.n * 1000 + AFTER)) || sh.c === 'led' && !sh.m && sh.mb) return channelNow(s, { ...sh, c: 'auto' }, t); return channelNow(s, sh, t); }

  // 채널에 넘기는 사옥의 지금 모습. 사람과 글은 1초에 한 번만 다시 모은다
  let folk = [], notes = [], folkAt = -1e9; const spare = new Map();
  function gather() {
    const t = performance.now(); if (t - folkAt < 1000) return; folkAt = t; const one = (p, f) => ({ id: p.id, name: p.name, dept: p.dept, gen: p.gen, f });
    folk = [...(me.prof ? [one(me.prof, me.f)] : []), ...[...people.values()].filter((e) => !hidden.has(e.id)).map((e) => one(e.prof, e.f))].sort((a, b) => (a.id < b.id ? -1 : 1)); notes = (G.posts?.list || []).slice(0, 6).map(({ id, name, dept, gen, k, m, at }) => ({ id, name, dept, gen, k, m, at }));
  }
  let postsAt = -1e9; const askPosts = () => { if (performance.now() - postsAt < 60_000 || !me.prof) return; postsAt = performance.now(); G.posts?.open(); };
  // 사원의 캐릭터 그림. 옆에 있는 사원은 이미 받아 둔 것을 쓰고, 다른 층의 사원만 따로 받는다
  function body(id, state) {
    const e = id === me.prof?.id ? me : people.get(id), p = e?.prof; if (!p || hidden.has(id)) return null; let a = e === me ? me.avatar : e.avatar || e.actor?.avatar;
    if (!a) { a = spare.get(id); if (!a) { a = new Avatar(p, { k: 0.5, lazy: true }); spare.set(id, a); while (spare.size > 6) { const [k, o] = spare.entries().next().value; o.dispose(); spare.delete(k); } } else { spare.delete(id); spare.set(id, a); } }
    const r = a.get(state); if (r.own) return figure(a, state); return a.custom && a.images.size ? null : r.img;
  }
  function scene(s, sh, ch, t, more = {}) {
    gather(); if (ch === 'posts' || ch === 'news') askPosts(); const f = TVS[s].f, k = IDS.indexOf(s), out = { t, k: kst(t), id: s, name: TVS[s].name, seed: k + 1, lite: c.quality() === 'lite', people: folk, here: folk.filter((p) => p.f === f), posts: notes, img: npc, figure: body, photo: null, led: sh.m ? { m: sh.m, name: sh.mn } : null, tube: null, ...more };
    if (ch === 'photos' && !more.photo) { const n = photoNow(sh, sh.l, t); if (n) { const p = sh.l[n.i]; if (TV.each - n.age < 4000 && sh.l.length > 1) shot(sh.l[(n.i + 1) % sh.l.length]); out.photo = { ...p, n: sh.l.length, i: n.i, age: n.age, img: shot(p) }; } }
    if (ch === 'tube' && sh.y) out.tube = { ...sh.y, watch: viewers(s) }; return out;
  }
  // 그림판 하나에 그린다. 벽 화면과 리모컨의 작은 화면이 같이 쓴다. o: { ch 채널, more 채널에 넘길 값, tag 이름표, dim 어두움 }
  const broken = new Set();
  function paint(cv, s, { ch, more, tag = false, dim = 0 } = {}) {
    const g = (cv.g2 ||= cv.getContext('2d', { alpha: false })), t = clock(), sh = shown(s), k = ch || what(s, sh, t), d = set?.[k]; g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); g.globalAlpha = 1;
    if (!d) { fill(g, INK); star(g, SILVER, W / 2, H / 2, 34, t / 900); if (!set) load().catch(() => {}); return k; }
    g.save(); try { d.draw(g, t, scene(s, sh, k, t, more)); } catch (e) { if (!broken.has(k)) { broken.add(k); console.error('벽 화면', k, e); } g.restore(); g.save(); fill(g, INK); star(g, SILVER, W / 2, H / 2, 34); } g.restore(); g.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); g.globalAlpha = 1;
    if (tag && t - sh.at < TAG && t >= sh.at - 500) label(g, sh); if (dim > 0) { g.globalAlpha = Math.min(1, dim); fill(g, '#000'); g.globalAlpha = 1; } return k;
  }
  // 채널을 바꾸면 오른쪽 위에 잠깐 뜨는 번호와 이름
  function label(g, sh) { const n = String(KEYS.indexOf(sh.c)).padStart(2, '0'), a = CHANNELS[sh.c][0], b = sh.name && !hidden.has(sh.by) ? `${sh.name} 사원` : '', w = Math.max(wide(g, a, 30, 900, 'serif'), b ? wide(g, b, 20, 600) : 0) + 122, x = W - 30 - w; rr(g, '#050506', x, 26, w, 84, 4); rrs(g, SILVER, x + 4, 30, w - 8, 76, 3, 1.5); txt(g, n, x + 22, 69, 46, PAPER, { w: 800 }); txt(g, a, x + 96, b ? 56 : 69, 30, PAPER, { w: 900, face: 'serif' }); if (b) txt(g, b, x + 96, 88, 20, SOFT, { w: 600 }); }

  /* ── 벽에 붙이기 ── 층을 볼 때(CCTV 로 볼 때도) 부른다 */
  let lastPaint = 0;
  function attach(fl) {
    for (const q of fl.tvs || []) { if (!TVS[q.id] || [...views].some((v) => v.off === q.off)) continue;
      const hi = !c.soft && c.quality() === 'high', cv = document.createElement('canvas'), wpx = c.soft ? 512 : SIZE[c.quality()] || 640; cv.width = wpx; cv.height = Math.round(wpx * H / W); const g = (cv.g2 = cv.getContext('2d', { alpha: false })); g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height); const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = hi ? 4 : 1; if (!hi) { tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; }
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(q.w, q.h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); mesh.material.color.setScalar(0.9); mesh.name = 'screen-on'; mesh.position.copy(q.off.position); mesh.quaternion.copy(q.off.quaternion);
      const v = { id: q.id, fl, w: q.w, h: q.h, cv, tex, mesh, off: q.off, seen: -1e9, due: 0, ch: null, turn: -1e9, on: null }; mesh.onBeforeRender = () => { v.seen = performance.now(); }; fl.group.add(mesh); views.add(v); power(v, all.get(q.id).on); }
  }
  function power(v, on) { v.on = on; v.mesh.visible = !!on; v.off.visible = !on; v.due = 0; v.ch = null; }
  function drop(v) { v.fl.group.remove(v.mesh); v.mesh.geometry.dispose(); v.mesh.material.dispose(); v.tex.dispose(); v.cv.width = v.cv.height = 1; views.delete(v); }
  // 한 화면(프레임)에 하나만, 가장 늦은 것부터 그린다. 멀리 있으면 드문드문, 보이지 않으면 그리지 않는다
  function update() {
    wall.update();
    const now = performance.now(), q = c.quality(), gap = c.soft ? 160 : q === 'high' ? 60 : 120;
    if (now - lastPaint < gap) return;
    const t = clock(), cap = c.soft ? 4 : CAP[q] || 8; let best = null, bestFar = 0;
    for (const v of views) {
      if (v.fl !== c.fl() && c.built.get(v.fl.f) !== v.fl) { drop(v); continue; } const st = all.get(v.id); if (v.on !== st.on) power(v, st.on); if (!st.on || now - v.seen > 300) continue; if (wall.covers(v.id) && v.turn > 0) continue; const far = v.mesh.position.distanceTo(camera.position); if (far > 22 && v.turn > 0) continue; const ch = what(v.id, shown(v.id), t); if (ch !== v.ch) { v.ch = ch; v.turn = now; v.due = 0; }
      if (now >= v.due && (!best || v.due < best.due)) { best = v; bestFar = far; }
    }
    if (!best) return; lastPaint = now; const d = set?.[best.ch], age = now - best.turn, slow = bestFar > 11 ? 4 : bestFar > 6 ? 2 : 1, tag = t - all.get(best.id).at < TAG + 400; paint(best.cv, best.id, { tag: true, dim: 1 - age / FADE }); best.tex.needsUpdate = true;
    best.due = now + (age < FADE + 80 ? 70 : !d ? 200 : Math.min(tag ? 450 : 1e9, (d.fps ? 1000 / Math.min(d.fps, cap) : d.every || 1000) * slow));
  }

  /* ── 서버에서 온 소식 ── */
  function take(v, quiet) {
    const was = all.get(v?.s); if (!was) return; const st = { ...blank(v.s), ...v, l: (v.l || []).map((p) => (Array.isArray(p) ? { id: p[0], by: p[1], name: p[2], dept: p[3], w: p[4], h: p[5], at: p[6] } : p)) }; all.set(v.s, st); for (const q of views) if (q.id === v.s) q.due = 0;
    if (!quiet && TVS[v.s].f === me.f && (st.on !== was.on || st.at !== was.at)) { const q = [...views].find((x) => x.id === v.s && x.fl === c.fl()); if (q) audio.play('switch', { x: q.mesh.position.x, z: q.mesh.position.z, gain: 0.6 }); }
    if (screen?.id === v.s) screen.changed(); if (mine?.id === v.s) mine.changed(shown(v.s));
  }
  net.on('welcome', (m) => { for (const v of m.tv || []) take(v, true); watching.clear(); if (mine) say(1); }); net.on('tv', (m) => take(m));
  // 유튜브 창을 연 사원의 수. 같은 층에만 들리고, 20초마다 다시 알려서 늦게 온 사원도 안다
  net.on('do', ({ id, k, n }) => { if (k === 'tubeon') watching.set(id, { n, at: performance.now() }); else if (k === 'tubeoff') watching.delete(id); }); net.on('leave', ({ id }) => watching.delete(id));
  const viewers = (s) => { const n = IDS.indexOf(s), t = performance.now(); let k = mine?.id === s || wall.activeId === s ? 1 : 0; for (const [id, w] of watching) if (w.n === n && t - w.at < 45_000 && people.get(id)?.f === TVS[s].f) k++; return k; };
  let sayT = 0, wallIdSent = null;
  function say(on) { clearInterval(sayT); const id = mine?.id || wallIdSent; if (!id) return; const n = IDS.indexOf(id), tell = () => !net.solo && net.send({ t: 'do', k: 'tubeon', n }); if (on) { tell(); sayT = setInterval(tell, 20_000); } else if (!net.solo) net.send({ t: 'do', k: 'tubeoff', n }); }
  const liveTube = (id) => { const st = all.get(id); return st?.on && st.c === 'tube' && st.y && !hidden.has(st.y.by) ? st.y : null; };
  const wall = createWallTube({ G, camera, audio, space: c.space, fl: c.fl, views, liveTube, over, length: (s, v, n) => tv.length(s, v, n), sayWatch: (id) => { if (wallIdSent === id) return; if (wallIdSent && !mine) say(0); wallIdSent = id; if (id && !mine) say(1); } });

  /* ── 바꾸기 ── */
  const spot = (s) => { const v = [...views].find((x) => x.id === s && x.fl === c.fl()); return v ? v.mesh.position : null; };
  const near = (s) => { const q = spot(s); return !!q && Math.hypot(q.x - me.pos.x, q.z - me.pos.z) < TV.reach / 100 - 0.2; };
  function ready(s) { if (!near(s)) { toast('화면 앞으로 가까이 가 주세요.'); return false; } if (!net.solo && !net.live) { toast('연결이 끊겨서 잠깐 바꿀 수 없어요.'); return false; } c.sendNow(); return true; }
  // 혼자 보기: 서버가 하는 일을 이 창에서만 한다
  function alone(s, change) { const st = all.get(s); take({ ...st, ...change, ...(change.c ? { on: 1, at: clock(), by: me.id, name: me.prof.name } : {}) }); }
  const cutAlone = (s, k) => alone(s, { ...(k === 'led' ? { m: '', mb: null, mn: '' } : { y: null }), ...(all.get(s).c === k ? { c: 'auto' } : {}) });

  const tv = {
    attach, update, load, paint, shown, what: (s) => what(s, shown(s), clock()), near, viewers, over: (y) => over(y, clock()), views,
    floor(fl) { attach(fl); }, number: (k) => KEYS.indexOf(k), has: (k) => !!set?.[k], get ready() { return !!set; }, shot, npc,
    tune(s, ch, more = {}) { if (!ready(s)) return false; fired('tv'); if (net.solo) alone(s, { c: ch, p: more.p || null, ...(more.m === undefined ? {} : { m: more.m, mb: more.m ? me.id : null, mn: more.m ? me.prof.name : '' }) }); else net.send({ t: 'tv', s, c: ch, ...more }); return true; },
    power(s) { if (!ready(s)) return; const on = all.get(s).on ? 0 : 1; if (net.solo) alone(s, { on }); else net.send({ t: 'tv', s, on }); },
    // 내 것 내리기: 사진 번호 또는 화면의 글(led)과 영상(tube)
    remove(p) { if (net.solo) { for (const [s, st] of all) if (st.l.some((x) => x.id === p)) alone(s, { l: st.l.filter((x) => x.id !== p) }); } else net.send({ t: 'tvx', p }); }, clear(s, k) { net.solo ? cutAlone(s, k) : net.send({ t: 'tvx', s, k }); },
    // 사진 올리기. shotOf 는 phone/pics.js 의 shrink 가 준 { blob, w, h }
    async post(s, { blob, w, h }) {
      if (!ready(s)) return false; fired('tv'); if (net.solo) { const img = await createImageBitmap(blob), st = all.get(s), id = `solo${Date.now()}`; alone(s, { c: 'photos', p: id, l: [...st.l, { id, by: me.id, name: me.prof.name, dept: me.prof.dept, w, h, at: clock(), img }].slice(-TV.mine) }); return true; }
      const f = new FormData(); f.append('s', s); f.append('w', w); f.append('h', h); f.append('img', blob, 'tv.jpg'); await net.api('/api/tv', { method: 'POST', body: f }); return true;
    },
    async play(s, url) {
      if (!ready(s)) return false; fired('tv');
      if (net.solo) { const v = tubeId(url); if (!v) throw new Error('유튜브 영상 주소를 확인해 주세요.'); alone(s, { c: 'tube', y: { v, k: '유튜브 영상', a: '', at: clock(), n: 0, by: me.id, name: me.prof.name } }); return true; }
      await net.api('/api/tube', { method: 'POST', body: { s, url } }); return true;
    },
    allowWall: (s) => wall.allow(s), toggleMute: () => wall.toggleMute(), setVolume: (v) => wall.setVolume(v), onVolume: (fn) => wall.onVolume(fn), get wallVolume() { return wall.volume; }, get wallMuted() { return wall.muted; }, get wallId() { return wall.activeId; },
    async report(by, reason, what) { await net.api('/api/report', { method: 'POST', body: { id: by, reason, ...what } }); G.hide(by, true); poke(); screen?.changed(); },
    // 리모컨 창과 유튜브 창
    async open(s) { try { const m = await import('./remote.js'); load().catch(() => {}); if (me.prof && near(s)) m.open(tv, G, s, (x) => { screen = x; }); } catch (e) { console.error(e); toast('리모컨을 열지 못했어요. 잠시 뒤에 다시 해 주세요.'); } },
    async watch(s) { const y = shown(s).y; if (!y) return; try { const m = await import('./watch.js'); m.open(tv, G, s, (x) => { if (!x) say(0); mine = x; if (x) say(1); }); } catch (e) { console.error(e); toast('영상 창을 열지 못했어요. 잠시 뒤에 다시 해 주세요.'); } },
    length(s, v, n) { if (!net.solo) net.send({ t: 'tvlen', s, v, n }); },
    // 할 일: 영상이 나오는 화면이 보이면 같이 보기, 의자에 앉아서도 리모컨
    find(put, seated) {
      const p = me.pos, t = clock(); for (const v of views) { if (v.fl !== c.fl() || !all.get(v.id).on) continue; const q = v.mesh.position, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d > 9 || d < 0.1) continue; const sh = shown(v.id), y = sh.c === 'tube' && sh.y && !over(sh.y, t), sit = seated && d < TV.reach / 100 - 0.2; if (!y && !sit) continue; const k = 1 - 0.35 / d; if (c.space().ray(p.x, p.y + 1.35, p.z, p.x + dx * k, p.y + 1.35, p.z + dz * k, 0, 1.9) < 1 || c.space().walled(p.x, p.z, q.x, q.z)) continue;
        const at = [p.x + dx / d * 0.3, p.z + dz / d * 0.3];
        if (y && (wall.activeId === v.id || wall.isOff(v.id))) {
          const live = wall.activeId === v.id;
          put(...at, 1, { id: 'tube', turn: -1, y: p.y + 1.35, label: !live ? '벽 TV 영상 다시 켜기' : wall.muted ? 'TV 소리 켜기' : 'TV 소리 음소거', w: seated ? -0.6 : 0.4, run: () => (live ? wall.toggleMute() : wall.allow(v.id)) });
        }
        if (sit) put(...at, 1, { id: 'tvr', turn: -1, y: p.y + 1.35, label: 'TV 리모컨 들기', w: 0.5, run: () => tv.open(v.id) }); }
    },
    reset() { wall.reset(); for (const s of IDS) all.set(s, blank(s)); for (const e of shots.values()) if (e.img) e.img.width = e.img.height = 1; shots.clear(); for (const a of spare.values()) a.dispose(); spare.clear(); watching.clear(); folkAt = postsAt = -1e9; poke(); },
  };
  // 창과 채널 파일은 처음 쓸 때 받는데, 노는 사이에 새 버전이 올라오면 먼저 받은 파일과 짝이 안 맞는다. 들어온 뒤에 미리 받아 둔다
  setTimeout(() => { load().catch(() => {}); for (const f of [import('./remote.js'), import('./watch.js')]) f.catch(() => {}); }, 4000);
  return tv;
}
