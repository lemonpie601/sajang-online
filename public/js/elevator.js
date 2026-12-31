// 엘리베이터 두 대. 부르고, 문이 열리고, 타고, 단추를 누르고, 올라가고, 내린다.
import * as THREE from 'three';
import { Batch } from './world/batch.js';
import { CAB, FONT } from './world/building.js';
export const ORDER = ['B1', '1F', '2F', '3F', '4F', 'RF'];
const HP = Math.PI / 2, W2 = CAB.w / 2, D2 = CAB.d / 2, PAN = ['RF', '4F', '3F', '2F', '1F', 'B1'], LEAF = 0.315;
function cabMesh() {
  const b = new Batch(), WD = 'gloss:#1b1b1e', MT = 'metal:#b9bcbf', BR = 'chrome:#d4d7da'; b.box('marbleDark', CAB.w + 0.1, 0.05, CAB.d + 0.1, 0, -0.05, 0); b.box('paint:#e9eaec', CAB.w + 0.1, 0.05, CAB.d + 0.1, 0, CAB.h, 0); b.box('paint:#d3d5d8', CAB.w - 0.3, 0.05, CAB.d - 0.3, 0, CAB.h - 0.09, 0, { r: 0.01 }); for (const x of [-0.45, 0.45]) b.box('glow:#fbf8f2', 0.5, 0.012, CAB.d - 0.7, x, CAB.h - 0.1, 0, { r: 0.004 });
  for (const s of [-1, 1]) { b.box(MT, 0.05, CAB.h, CAB.d, s * (W2 + 0.025), 0, 0); for (const z of [-0.68, 0, 0.68]) { b.box(WD, 0.012, 0.92, 0.6, s * (W2 - 0.006), 0.1, z, { r: 0.004 }); if (s > 0 || z) b.box(WD, 0.012, 1.1, 0.6, s * (W2 - 0.006), 1.14, z, { r: 0.004 }); } b.box(BR, 0.016, 0.02, CAB.d - 0.1, s * (W2 - 0.008), 1.06, 0); b.cyl(BR, 0.019, 0.019, CAB.d - 0.5, s * (W2 - 0.07), 0.9 - (CAB.d - 0.5) / 2, 0, { rx: HP, seg: 12 }); for (const z of [-0.6, 0.6]) b.box(BR, 0.07, 0.02, 0.03, s * (W2 - 0.035), 0.89, z); b.box('rubber:#2c2c2e', 0.02, 0.09, CAB.d, s * (W2 - 0.01), 0, 0); }
  b.box('chrome:#e4e8ea', 0.008, 1.1, 0.86, -(W2 - 0.012), 1.14, 0, { r: 0.002 }); b.box(BR, 0.012, 1.14, 0.03, -(W2 - 0.012), 1.12, 0.45); b.box(BR, 0.012, 1.14, 0.03, -(W2 - 0.012), 1.12, -0.45);
  const rw = (CAB.w - CAB.door) / 2; for (const s of [-1, 1]) { for (const q of [-1, 1]) b.box(MT, rw, CAB.h, 0.05, q * (W2 - rw / 2), 0, s * D2); b.box(MT, CAB.door, CAB.h - 2.12, 0.05, 0, 2.12, s * D2); b.box('metal:#7e8286', CAB.door, 0.012, 0.09, 0, 0, s * (D2 + 0.03)); }
  b.at(W2 - 0.012, 1.5, 0, -HP, () => b.decal(0.34, 0.46, (g, w, h) => { g.fillStyle = '#17171a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c9ccd0'; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#f3f3f1'; g.textAlign = 'center'; g.font = `900 ${h * 0.09}px "Noto Serif KR", serif`; g.fillText('승강기 이용 안내', w / 2, h * 0.17, w * 0.8); g.font = `600 ${h * 0.055}px ${FONT}`; ['뛰지 않습니다', '문에 기대지 않습니다', '4층을 누르지 않습니다', '음료는 뚜껑을 닫고 탑니다', '문이 닫힐 때 손을 넣지 않습니다'].forEach((t, i) => g.fillText(`${i + 1}. ${t}`, w / 2, h * (0.32 + i * 0.12), w * 0.82)); }, 0, 0, 0.001, { ppm: 900 }));
  const grp = b.build(); grp.traverse((o) => { o.castShadow = false; }); return grp;
}
function panelMesh(w, h, x) { const b = new Batch(); b.box('metal:#c3c6c9', w, h, 0.032, 0, 0, 0); b.box('metal:#9da1a4', 0.012, h, 0.036, x * (w / 2 - 0.006), 0, 0); const g = b.build(); g.traverse((o) => { o.castShadow = false; }); return g; }
class Screen { // 숫자 표시기
  constructor(w, h, pw, ph) { this.c = document.createElement('canvas'); this.c.width = pw; this.c.height = ph; this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false })); this.key = ''; }
  draw(key, fn) { if (key === this.key) return; this.key = key; fn(this.c.getContext('2d'), this.c.width, this.c.height); this.tex.needsUpdate = true; }
}
const drawFloor = (label, dir) => (g, w, h) => { g.fillStyle = '#0b0b0d'; g.fillRect(0, 0, w, h); g.fillStyle = '#f5f6f8'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `900 ${h * 0.62}px ${FONT}`; g.fillText(label, w * 0.58, h * 0.54); if (dir) { g.beginPath(); const y = h / 2, s = h * 0.17, x = w * 0.17; g.moveTo(x - s, y + s * dir * 0.8); g.lineTo(x + s, y + s * dir * 0.8); g.lineTo(x, y - s * dir); g.fill(); } };

export class Lifts {
  // host: {audio, me, now floor f, canGo(f), changeFloor(f, cab), locked(f), others()}
  constructor(scene, host) {
    this.scene = scene; this.host = host; const base = cabMesh(), cabs = [base.clone(), base];
    this.cars = [0, 1].map((i) => { const g = cabs[i], car = { i, g, at: i ? 3 : 1, pos: i ? 3 : 1, state: 'idle', door: 0, side: 1, t: 0, target: null, calls: [], panels: [], copC: null }; for (const s of [-1, 1]) for (const q of [-1, 1]) { const p = panelMesh(LEAF * 2, 2.16, -q); p.position.set(q * LEAF, 0, s * (D2 + 0.045)); g.add(p); car.panels.push({ p, q, s }); }
      car.cop = new Screen(0.24, 0.72, 240, 720); for (const s of [-1, 1]) { const m = s > 0 ? car.cop.mesh : car.cop.mesh.clone(); m.position.set(s * (W2 - 0.21), 1.22, s * (D2 - 0.028)); m.rotation.y = s > 0 ? Math.PI : 0; m.userData.cop = car; g.add(m); } car.ind = new Screen(0.42, 0.15, 256, 92); for (const s of [-1, 1]) { const m = s > 0 ? car.ind.mesh : car.ind.mesh.clone(); m.position.set(0, 2.26, s * (D2 - 0.028)); m.rotation.y = s > 0 ? Math.PI : 0; g.add(m); } scene.add(g); return car; });
  }
  // 층마다 한 번: 승강장 문과 층수판. CCTV 가 다른 층을 비출 때도 쓴다
  land(fl) { if (!fl.landing) { fl.landing = fl.cabs.map((c) => { const g = new THREE.Group(), panels = []; for (const q of [-1, 1]) { const p = panelMesh(CAB.door / 2, 2.2, -q); p.position.set(q * CAB.door / 4, 0, 0); g.add(p); panels.push({ p, q }); } g.position.set(c.x, 0, c.front - c.side * 0.13); const s = new Screen(0.5, 0.17, 256, 88); s.mesh.position.set(0, 2.42, c.side * 0.155); if (c.side < 0) s.mesh.rotation.y = Math.PI; g.add(s.mesh); fl.group.add(g); return { panels, s }; }); } }
  setFloor(fl) {
    this.fl = fl; this.fi = ORDER.indexOf(fl.f); this.land(fl);
    this.cars.forEach((c) => { const q = fl.cabs[c.i]; c.g.position.set(q.x, 0, q.z); c.side = q.side; this.shut(c); });
  }
  shut(c) { for (const { p, q, s } of c.panels) p.position.x = q * (LEAF + (s === c.side ? c.door : 0) * CAB.door / 2 * 0.98); }
  // 내가 어느 칸 안에 있는지
  inside(p) { for (const c of this.cars) { const q = this.fl.cabs[c.i]; if (Math.abs(p.x - q.x) < W2 && Math.abs(p.z - q.z) < D2 + 0.02) return c; } return null; }
  here(c) { return c.at === this.fi && (c.state === 'idle' || c.state === 'opening' || c.state === 'open' || c.state === 'closing'); }
  play(n, c, o = {}) { const q = this.fl.cabs[c.i]; this.host.audio.play(n, { x: q.x, z: q.z + q.side * D2, ...o }); }
  // 복도에서 부르기
  call() {
    if (this.cars.some((c) => this.here(c) && c.state !== 'idle' && c.state !== 'closing')) return 'open'; const near = this.cars.filter((c) => this.here(c)); if (near[0]) { this.open(near[0]); return 'open'; }
    if (this.cars.some((c) => c.state === 'moving' && c.target === this.fi)) return 'coming'; const free = this.cars.filter((c) => c.state !== 'moving' && this.riding !== c).sort((a, b) => Math.abs(a.at - this.fi) - Math.abs(b.at - this.fi))[0]; if (!free) return 'busy'; this.go(free, this.fi); return 'coming';
  }
  open(c) { if (c.state === 'open') { c.t = 0; return; } if (c.state === 'opening') return; c.state = 'opening'; this.play('elevator_door_open', c); }
  close(c) { if (c.state === 'open' || c.state === 'opening') { c.state = 'closing'; this.play('elevator_door_close', c); } }
  // 안에서 층 단추 누르기
  pick(c, f) { const t = ORDER.indexOf(f); if (this.host.locked(f)) { this.host.audio.play('elevator_denied'); this.host.deny(f); c.flash = [f, 1.2]; return false; } this.host.audio.play('elevator_button'); if (t === c.at && c.state !== 'moving') { this.open(c); return true; } if (c.state === 'moving') return false; c.next = t; if (c.state === 'idle') this.go(c, t); else this.close(c); return true; }
  go(c, t) { c.next = null; c.target = t; c.state = 'moving'; c.t = 0; c.from = c.pos; c.dur = 1.6 + Math.abs(t - c.pos) * 1.35; c.swapped = false; if (this.host.inCab() === c) { this.riding = c; this.host.audio.play('elevator_start'); this.hum = this.host.audio.loop('elevator_hum', { gain: 0.9 }); this.host.prepare(ORDER[t]); } }
  colliders() { const out = []; for (const c of this.cars) { const q = this.fl.cabs[c.i], on = (x, z, hw, hd) => out.push({ x, z, hw, hd, ry: 0, y0: 0, h: 5 }); on(q.x - W2 - 0.1, q.z, 0.1, D2 + 0.1); on(q.x + W2 + 0.1, q.z, 0.1, D2 + 0.1); on(q.x, q.z - q.side * (D2 + 0.1), W2, 0.1); const rw = (CAB.w - CAB.door) / 2; for (const s of [-1, 1]) on(q.x + s * (W2 - rw / 2), q.z + q.side * (D2 + 0.12), rw / 2, 0.13); if (!(this.here(c) && c.door > 0.55)) on(q.x, q.z + q.side * (D2 + 0.12), CAB.door / 2, 0.12); } return out; }
  update(dt, me) {
    const inC = this.host.inCab(); let changed = false;
    for (const c of this.cars) {
      const q = this.fl.cabs[c.i], was = c.door > 0.55; c.t += dt;
      if (c.state === 'opening') { c.door = Math.min(1, c.door + dt / 1.9); if (c.door === 1) { c.state = 'open'; c.t = 0; } }
      else if (c.state === 'closing') { const inWay = [me, ...this.host.others()].some((p) => p && Math.abs(p.x - q.x) < CAB.door / 2 + 0.2 && Math.abs(p.z - q.front) < 0.42); if (inWay && c.door > 0.15) { c.state = 'opening'; this.play('elevator_door_open', c); } else { c.door = Math.max(0, c.door - dt / 2.2); if (c.door === 0) { c.state = 'idle'; c.t = 0; if (c.next != null && c.next !== c.at) this.go(c, c.next); else c.next = null; } } }
      else if (c.state === 'open') { if (c.t > (c.next != null ? 0.4 : inC === c ? 9 : 5.5)) this.close(c); }
      else if (c.state === 'moving') {
        const k = Math.min(1, c.t / c.dur), e = k * k * (3 - 2 * k); c.pos = c.from + (c.target - c.from) * e; c.at = Math.round(c.pos); const mine = this.riding === c; if (mine && !c.swapped && k > 0.5) { if (this.host.ready(ORDER[c.target])) { c.swapped = true; const t = c.target; this.host.changeFloor(ORDER[t], c); changed = true; } else c.t = c.dur * 0.5; }
        if (k >= 1 && (!mine || c.swapped)) { c.pos = c.at = c.target; c.state = 'idle'; c.t = 0; const dir = c.target - c.from; c.target = null; if (mine) { this.hum?.stop(0.4); this.hum = null; this.host.audio.play('elevator_stop'); this.riding = null; } if (c.at === this.fi) { this.play(dir >= 0 ? 'elevator_ding_up' : 'elevator_ding_down', c); this.open(c); } }
      } else if (c.next != null) { if (c.next !== c.at) this.go(c, c.next); else c.next = null; }
      this.shut(c); if (was !== c.door > 0.55) changed = true; if (c.flash) { c.flash[1] -= dt; if (c.flash[1] <= 0) c.flash = null; }
      const L = this.fl.landing[c.i], open = this.here(c) ? c.door : 0; for (const { p, q: s } of L.panels) p.position.x = s * (CAB.door / 4 + open * CAB.door / 2 * 0.98); const lab = ORDER[Math.max(0, Math.min(5, Math.round(c.pos)))], dir = c.state === 'moving' ? Math.sign(c.target - c.from) : 0; L.s.draw(lab + dir, drawFloor(lab, dir)); c.ind.draw(lab + dir, drawFloor(lab, dir)); c.g.visible = open > 0 || inC === c || this.riding === c; this.cop(c, lab, dir);
    }
    if (changed) this.host.refreshColliders();
  }
  cop(c, lab, dir) { const lit = c.state === 'moving' ? c.target : c.next, fl = c.flash?.[0] || ''; c.cop.draw(`${lab}${dir}${lit}${fl}`, (g, w, h) => { g.fillStyle = '#a9adb1'; g.fillRect(0, 0, w, h); g.fillStyle = '#0b0b0d'; g.fillRect(24, 22, w - 48, 92); g.save(); g.translate(24, 22); drawFloor(lab, dir)(g, w - 48, 92); g.restore(); PAN.forEach((f, i) => { const y = 176 + i * 76, on = ORDER[lit] === f, no = this.host.locked(f), red = fl === f; g.beginPath(); g.arc(w / 2, y, 30, 0, 7); g.fillStyle = red ? '#d23b30' : on ? '#ffd98a' : '#f4f5f6'; g.fill(); g.lineWidth = 5; g.strokeStyle = on ? '#ffffff' : '#2a2b2e'; g.stroke(); g.fillStyle = red ? '#fff' : no ? '#8d9194' : '#0c0c0e'; g.font = `900 32px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(f, w / 2, y + 2); }); g.font = `900 24px ${FONT}`; for (const [x, t] of [[70, '◀▶'], [170, '▶◀']]) { g.beginPath(); g.arc(x, 660, 28, 0, 7); g.fillStyle = '#f2f3f3'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#2a2b2e'; g.stroke(); g.fillStyle = '#0c0c0e'; g.fillText(t, x, 662); } }); }
  // 단추판을 직접 눌렀을 때 (uv → 단추)
  tap(c, uv) { const x = uv.x * 240, y = (1 - uv.y) * 720; for (let i = 0; i < 6; i++) if (Math.hypot(x - 120, y - (176 + i * 76)) < 38) return this.pick(c, PAN[i]); if (Math.hypot(x - 70, y - 660) < 34) { this.host.audio.play('elevator_button'); this.open(c); return true; } if (Math.hypot(x - 170, y - 660) < 34) { this.host.audio.play('elevator_button'); this.close(c); return true; } return null; }
  copMeshes(c) { return c.g.children.filter((m) => m.userData.cop); }
  // 다른 사원이 엘리베이터로 이 층에 도착했을 때 문을 열어 준다
  arrive(x, z) { const i = this.fl.cabs.findIndex((q) => Math.abs(x - q.x) < W2 && Math.abs(z - q.z) < D2); if (i < 0) return; const c = this.cars[i]; if (this.riding === c || c.state === 'moving' && this.host.inCab() === c) return; if (this.host.inCab() === c) return; c.at = c.pos = this.fi; c.target = c.next = null; if (c.state === 'moving') c.state = 'idle'; if (c.state === 'idle') { this.play('elevator_ding_up', c); this.open(c); } }
}
