// 숨바꼭질의 변한 물건을 3D 로 세운다. 그 층 도면에 있는 같은 가구를 찾아 같은 색, 같은 모양으로 다시 짓고, 부딪히는 영역과 바닥의 그늘까지 똑같이 준다.
// 물건마다 번호(n)만 있고 누구인지는 모른다.
import * as THREE from 'three';
import { Batch } from '../world/batch.js';
import { MODE } from '../world/materials.js';
import { PROPS } from '../world/props.js';
import { isGoods, toneOf } from '../world/tone.js';
import { FORMS } from './forms.js';

const SMALL = new Set(['leafBig', 'leafBush', 'leafGrass', 'leafFlower', 'decal']), TAU = Math.PI * 2, wrap = (a) => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };

// 바닥의 그늘: building.js 의 aoTexture 와 같은 방법으로, 이 물건의 것만 그려서 바닥에 곱한다
function shade(cols) {
  const M = 0.5, hx = Math.max(...cols.map((q) => Math.abs(q.x) + Math.max(q.hw, q.hd))) + M, hz = Math.max(...cols.map((q) => Math.abs(q.z) + Math.max(q.hw, q.hd))) + M, k = MODE.fine ? 34 : MODE.lite ? 18 : 24, rings = MODE.fine ? 8 : 5, c = document.createElement('canvas'); c.width = Math.ceil(hx * 2 * k); c.height = Math.ceil(hz * 2 * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.setTransform(k, 0, 0, k, hx * k, hz * k);
  for (const q of cols) { if (q.y0 > 0.35) continue; const tall = Math.min(1, q.h / 1.2); g.save(); g.translate(q.x, q.z); g.rotate(-q.ry); for (let i = rings - 1; i >= 0; i--) { const s = i * 7 / (rings - 1), e = 0.03 + s * s * 0.0085; g.fillStyle = `rgba(14,14,14,${Math.min(0.45, (0.05 + 0.055 * tall) * 8 / rings)})`; g.beginPath(); g.roundRect(-q.hw - e, -q.hd - e, (q.hw + e) * 2, (q.hd + e) * 2, Math.min(e, q.hw + e, q.hd + e)); g.fill(); } g.restore(); }
  const t = new THREE.CanvasTexture(c), geo = new THREE.PlaneGeometry(hx * 2, hz * 2); geo.rotateX(-Math.PI / 2); geo.shared = true; const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); m.position.y = 0.004; m.renderOrder = -4; m.name = 'ao'; return m;
}

export function createFakes(c) {
  const { scene, me, camera, audio } = c, root = new THREE.Group(), kinds = new Map(), all = new Map(), pics = new Map(); root.name = 'fakes'; let on = null, far = 0, stir = 0; // on: 지금 세워 둔 층
  const cloneOf = (k) => { const g = k.group.clone(); g.traverse((o) => { if (o.isMesh) o.matrixAutoUpdate = true; }); return g; };

  // 종류 하나: {group, cols: 물건 기준의 부딪히는 영역, form}. 처음 쓸 때 한 번 짓는다
  function kind(f, i) {
    const key = `${f}:${i}`; if (kinds.has(key)) return kinds.get(key); const form = FORMS[f][i], [name, , m, , , , pal] = form, fl = c.fl(), p = fl?.f === f ? fl.placed.find((q) => q.name === name && Object.entries(m).every(([a, v]) => q.o[a] === v)) : null, b = new Batch();
    b.S = 1024; b.goods = isGoods(name); b.tone = toneOf(p ? fl.roomAt(p.x, p.z)?.pal || (fl.F.roof ? 'deck' : 'hall') : pal || 'hall'); const o = { ...(p?.o || m) }; delete o.blank; PROPS[name](b, o); const group = b.build(); group.traverse((x) => { if (x.geometry) x.geometry.shared = true; }); const k = { group, form, cols: b.colliders }; group.add(shade(b.colliders)); kinds.set(key, k); return k;
  }
  const pose = (e) => { e.g.position.copy(e.pos); e.g.rotation.y = e.h; };
  // 벽 같은 것과 부딪히는 영역을 지금 자리로 옮긴다
  const solid = (k, x, y, z, h, n) => k.cols.map((q) => { const cs = Math.cos(h), sn = Math.sin(h); return { ...q, x: x + q.x * cs + q.z * sn, z: z - q.x * sn + q.z * cs, ry: q.ry + h, y0: y + q.y0, fake: n }; });

  function add([n, i, x, y, z, h]) {
    drop(n); const k = kind(on, i), g = cloneOf(k), e = { n, i, k, g, pos: new THREE.Vector3(c.dec(x), z / 100, c.dec(y)), to: new THREE.Vector3(c.dec(x), z / 100, c.dec(y)), h: h * Math.PI / 180, hTo: h * Math.PI / 180, at: -9, go: 0, snd: 0 }; pose(e); root.add(g); all.set(n, e); return e;
  }
  function drop(n) { const e = all.get(n); if (!e) return null; root.remove(e.g); all.delete(n); return e; }
  const settle = () => { c.remesh(); c.light()?.refresh(); };

  return {
    root, all, kind, clone: (f, i) => cloneOf(kind(f, i)), skip: null, // skip: 내가 변한 번호. 그것은 hide.js 가 내 자리에 직접 그린다
    get floor() { return on; },
    // 층을 열거나(f) 걷는다(null)
    open(f) { if (on === f) return; for (const n of [...all.keys()]) drop(n); on = f; if (f) scene.add(root); else { scene.remove(root); for (const k of kinds.values()) k.group.traverse((o) => { if (o.name === 'decal' || o.name === 'ao') { o.material.map?.dispose(); o.material.dispose(); } o.geometry?.dispose(); }); kinds.clear(); } settle(); },
    set(l, whole) { if (!on) return; if (whole) { const keep = new Set(l.map((q) => q[0])); for (const n of [...all.keys()]) if (!keep.has(n)) drop(n); } for (const q of l) if (q[0] !== this.skip) add(q); settle(); },
    move(l) { const now = performance.now() / 1000; for (const [n, x, y, z, h] of l) { const e = all.get(n); if (!e) continue; e.to.set(c.dec(x), z / 100, c.dec(y)); e.hTo = h * Math.PI / 180; e.at = now; } },
    cut(l) { const out = l.map(drop).filter(Boolean); settle(); return out; },
    // 문 앞에 선 것은 지나갈 수 있게 부딪히지 않는다
    solids(door) { const out = []; if (on && on === me.f) for (const e of all.values()) if (!door(e.pos)) out.push(...solid(e.k, e.pos.x, e.pos.y, e.pos.z, e.h, e.n)); return out; },
    // 지금 움직이는 것들의 자리. 문은 사람이 지나갈 때처럼 열린다
    *movers() { const now = performance.now() / 1000; if (on === me.f) for (const e of all.values()) if (now - e.at < 1.2) yield e.pos; },
    update(dt) {
      if (!on) return; root.visible = on === me.f; if (!root.visible) return; const now = performance.now() / 1000; let busy = false;
      for (const e of all.values()) {
        const d = e.pos.distanceTo(e.to), a = wrap(e.hTo - e.h); if (d > 0.002 || Math.abs(a) > 0.004) { const k = d > 4 ? 1 : 1 - Math.exp(-10 * dt); e.pos.lerp(e.to, k); e.h += a * k; pose(e); busy = e.stale = true; if (d > 0.04 && (e.snd -= dt) <= 0) { e.snd = 0.55 + Math.random() * 0.3; audio.play('chair', { x: e.pos.x, z: e.pos.z, gain: 0.22 }); } }
        const ao = e.ao ||= e.g.getObjectByName('ao'); ao.visible = e.pos.y < 0.05 || now - e.at > 1.5;
      }
      if (busy) stir = 0.25; if (stir > 0 && (far -= dt) <= 0) { far = 0.2; settle(); if (!busy) stir = 0; } if (stir > 0) stir -= dt;
      if (MODE.lite) for (const e of all.values()) { const near = e.pos.distanceToSquared(camera.position) < 256; if (near === e.near) continue; e.near = near; e.g.traverse((o) => { if (SMALL.has(o.name)) o.visible = near; }); }
    },
    // 고르는 칸에 넣을 작은 그림. 한 종류에 한 번만 찍는다
    picture(f, i) {
      const key = `${f}:${i}`; if (pics.has(key)) return pics.get(key); const r = c.renderer(), W = 132, cv = document.createElement('canvas'); cv.width = cv.height = W; if (!r) return cv;
      const g = cloneOf(kind(f, i)), s = new THREE.Scene(), box = new THREE.Box3().setFromObject(g), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), R = Math.max(size.y, size.x * 0.9, size.z * 0.9, 0.5) * 0.62, cam = new THREE.OrthographicCamera(-R, R, R, -R, 0.1, 20), rt = new THREE.WebGLRenderTarget(W, W, { samples: 4 }), px = new Uint8Array(W * W * 4); g.getObjectByName('ao').visible = false;
      const at = me.pos; g.position.set(at.x, 0, at.z); s.add(g, new THREE.HemisphereLight('#ffffff', '#8d8f96', 2.1)); const sun = new THREE.DirectionalLight('#ffffff', 1.7); sun.position.set(at.x + 2, 4, at.z + 3); sun.target.position.set(at.x, 0, at.z); s.add(sun, sun.target); cam.position.set(at.x + mid.x + 3, mid.y + 2.2, at.z + mid.z + 5); cam.lookAt(at.x + mid.x, mid.y, at.z + mid.z);
      const was = r.getRenderTarget(), col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(), auto = r.autoClear, sh = r.shadowMap.autoUpdate; try { r.shadowMap.autoUpdate = false; r.setRenderTarget(rt); r.setClearColor('#000000', 0); r.autoClear = true; r.clear(); r.render(s, cam); r.readRenderTargetPixels(rt, 0, 0, W, W, px); } catch (e) { console.warn(e); } finally { r.setRenderTarget(was); r.setClearColor(col, al); r.autoClear = auto; r.shadowMap.autoUpdate = sh; rt.dispose(); }
      const x = cv.getContext('2d'), im = x.createImageData(W, W), G = (v) => { v /= 255; return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); }; for (let j = 0; j < W; j++) for (let q = 0; q < W; q++) { const a = ((W - 1 - j) * W + q) * 4, o = (j * W + q) * 4; for (let n = 0; n < 3; n++) im.data[o + n] = G(px[a + n]); im.data[o + 3] = px[a + 3]; } x.putImageData(im, 0, 0); pics.set(key, cv); return cv;
    },
  };
}
