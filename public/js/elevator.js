// 엘리베이터 두 대. 어디에 있고 문이 얼마나 열렸는지는 liftcore.js 가 시각으로 셈하고, 여기서는 그대로 보여 주고 나를 태우고 내린다.
// 서버가 있으면 서버의 상태를 모두가 함께 보고, 혼자 보기이거나 연결이 끊긴 동안에는 같은 규칙으로 여기서 돌린다.
import * as THREE from 'three';
import { Batch } from './world/batch.js';
import { Bank, CLOSING, IDLE, MOVE, OPEN, OPENING, ORDER, T, doorOf, full, posOf } from './liftcore.js';
import { CAB, FONT, planOf } from './world/building.js';
import { mirrorMesh } from './world/mirror.js';
export { ORDER };
const HP = Math.PI / 2, W2 = CAB.w / 2, D2 = CAB.d / 2, PAN = ['RF', '4F', '3F', '2F', '1F', 'B1'], LEAF = 0.315;
function cabMesh() {
  const b = new Batch(), WD = 'gloss:#1b1b1e', MT = 'metal:#b9bcbf', BR = 'chrome:#d4d7da'; b.box('marbleDark', CAB.w + 0.1, 0.05, CAB.d + 0.1, 0, -0.05, 0); b.box('paint:#e9eaec', CAB.w + 0.1, 0.05, CAB.d + 0.1, 0, CAB.h, 0); b.box('paint:#d3d5d8', CAB.w - 0.3, 0.05, CAB.d - 0.3, 0, CAB.h - 0.09, 0, { r: 0.01 }); for (const x of [-0.45, 0.45]) b.box('glow:#fbf8f2', 0.5, 0.012, CAB.d - 0.7, x, CAB.h - 0.1, 0, { r: 0.004 });
  for (const s of [-1, 1]) { b.box(MT, 0.05, CAB.h, CAB.d, s * (W2 + 0.025), 0, 0); for (const z of [-0.68, 0, 0.68]) { b.box(WD, 0.012, 0.92, 0.6, s * (W2 - 0.006), 0.1, z, { r: 0.004 }); if (s > 0 || z) b.box(WD, 0.012, 1.1, 0.6, s * (W2 - 0.006), 1.14, z, { r: 0.004 }); } b.box(BR, 0.016, 0.02, CAB.d - 0.1, s * (W2 - 0.008), 1.06, 0); b.cyl(BR, 0.019, 0.019, CAB.d - 0.5, s * (W2 - 0.07), 0.9 - (CAB.d - 0.5) / 2, 0, { rx: HP, seg: 12 }); for (const z of [-0.6, 0.6]) b.box(BR, 0.07, 0.02, 0.03, s * (W2 - 0.035), 0.89, z); b.box('rubber:#2c2c2e', 0.02, 0.09, CAB.d, s * (W2 - 0.01), 0, 0); }
  b.box('metal:#7e8286', 0.006, 1.1, 0.86, -(W2 - 0.006), 1.14, 0); b.box(BR, 0.012, 1.14, 0.03, -(W2 - 0.012), 1.12, 0.45); b.box(BR, 0.012, 1.14, 0.03, -(W2 - 0.012), 1.12, -0.45);
  const rw = (CAB.w - CAB.door) / 2; for (const s of [-1, 1]) { for (const q of [-1, 1]) b.box(MT, rw, CAB.h, 0.05, q * (W2 - rw / 2), 0, s * D2); b.box(MT, CAB.door, CAB.h - 2.12, 0.05, 0, 2.12, s * D2); b.box('metal:#7e8286', CAB.door, 0.012, 0.09, 0, 0, s * (D2 + 0.03)); }
  b.at(W2 - 0.012, 1.5, 0, -HP, () => b.decal(0.34, 0.46, (g, w, h) => { g.fillStyle = '#17171a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c9ccd0'; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#f3f3f1'; g.textAlign = 'center'; g.font = `900 ${h * 0.09}px "Noto Serif KR", serif`; g.fillText('승강기 이용 안내', w / 2, h * 0.17, w * 0.8); g.font = `600 ${h * 0.055}px ${FONT}`; ['뛰지 않습니다', '문에 기대지 않습니다', '4층을 누르지 않습니다', '음료는 뚜껑을 닫고 탑니다', '문이 닫힐 때 손을 넣지 않습니다'].forEach((t, i) => g.fillText(`${i + 1}. ${t}`, w / 2, h * (0.32 + i * 0.12), w * 0.82)); }, 0, 0, 0.001, { ppm: 900 }));
  const grp = b.build(); grp.traverse((o) => { o.castShadow = false; }); return grp;
}
function panelMesh(w, h, x) { const b = new Batch(); b.box('metal:#c3c6c9', w, h, 0.032, 0, 0, 0); b.box('metal:#9da1a4', 0.012, h, 0.036, x * (w / 2 - 0.006), 0, 0); const g = b.build(); g.traverse((o) => { o.castShadow = false; }); return g; }
class Screen { // 숫자 표시기
  constructor(w, h, pw, ph) { this.c = document.createElement('canvas'); this.c.width = pw; this.c.height = ph; this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false })); this.key = ''; }
  draw(key, fn) { if (key === this.key) return; this.key = key; fn(this.c.getContext('2d'), this.c.width, this.c.height); this.tex.needsUpdate = true; }
}
const drawText = (text) => (g, w, h) => { g.fillStyle = '#0b0b0d'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffb3a8'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `900 ${h * 0.56}px ${FONT}`; g.fillText(text, w / 2, h * 0.54); };
const drawFloor = (label, dir) => (g, w, h) => { g.fillStyle = '#0b0b0d'; g.fillRect(0, 0, w, h); g.fillStyle = '#f5f6f8'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `900 ${h * 0.62}px ${FONT}`; g.fillText(label, w * 0.58, h * 0.54); if (dir) { g.beginPath(); const y = h / 2, s = h * 0.17, x = w * 0.17; g.moveTo(x - s, y + s * dir * 0.8); g.lineTo(x + s, y + s * dir * 0.8); g.lineTo(x, y - s * dir); g.fill(); } };

// 층마다 두 칸이 서는 자리(칸 한가운데). 아직 짓지 않은 층도 도면만으로 안다
const spots = new Map(); export function cabAt(f, i) { if (!spots.has(f)) { const P = planOf(f), { shaft } = P.F, z = P.z(shaft.at) - (shaft.door === 'S' ? 1 : -1) * (0.22 + CAB.d / 2); spots.set(f, shaft.cabs.map((v) => ({ x: P.x(v), z }))); } return spots.get(f)[i]; }
const SILENT = 3000; // 서버에 말했는데 이만큼 답이 없으면 여기서 먼저 움직인다

export class Lifts {
  // host: {audio, me 내 자리, inCab(), rides() 탈 수 있는 사원인가, locked(f), deny(f), prepare(f), ready(f), changeFloor(f, 칸), eject(칸, 까닭), refreshColliders(), send(메시지), live() 서버와 이어져 있나, clock() 지금 시각}
  constructor(scene, host) {
    this.scene = scene; this.host = host; this.bank = new Bank(); this.mine = null; this.lag = Infinity; this.asked = null; const base = cabMesh(), cabs = [base.clone(), base];
    this.cars = [0, 1].map((i) => { const g = cabs[i], car = { i, g, b: this.bank.cars[i], door: 0, side: 1, was: IDLE, panels: [] }; for (const s of [-1, 1]) for (const q of [-1, 1]) { const p = panelMesh(LEAF * 2, 2.16, -q); p.position.set(q * LEAF, 0, s * (D2 + 0.045)); g.add(p); car.panels.push({ p, q, s }); }
      const mir = mirrorMesh(0.86, 1.1, 'lift'); mir.position.set(-(W2 - 0.0105), 1.69, 0); mir.rotation.y = HP; g.add(mir); car.mirror = mir; car.cop = new Screen(0.24, 0.72, 240, 720); for (const s of [-1, 1]) { const m = s > 0 ? car.cop.mesh : car.cop.mesh.clone(); m.position.set(s * (W2 - 0.21), 1.22, s * (D2 - 0.028)); m.rotation.y = s > 0 ? Math.PI : 0; m.userData.cop = car; g.add(m); } car.ind = new Screen(0.42, 0.15, 256, 92); for (const s of [-1, 1]) { const m = s > 0 ? car.ind.mesh : car.ind.mesh.clone(); m.position.set(0, 2.26, s * (D2 - 0.028)); m.rotation.y = s > 0 ? Math.PI : 0; g.add(m); } scene.add(g); return car; });
  }
  // 층마다 한 번: 승강장 문과 층수판, 부른 단추의 불. CCTV 가 다른 층을 비출 때도 쓴다
  land(fl) {
    if (fl.landing) return; fl.landing = fl.cabs.map((c) => { const g = new THREE.Group(), panels = []; for (const q of [-1, 1]) { const p = panelMesh(CAB.door / 2, 2.2, -q); p.position.set(q * CAB.door / 4, 0, 0); g.add(p); panels.push({ p, q }); } g.position.set(c.x, 0, c.front - c.side * 0.13); const s = new Screen(0.5, 0.17, 256, 88); s.mesh.position.set(0, 2.42, c.side * 0.155); if (c.side < 0) s.mesh.rotation.y = Math.PI; g.add(s.mesh); fl.group.add(g); return { panels, s }; });
    const [a, b] = fl.cabs, n = ORDER.indexOf(fl.f), mat = new THREE.MeshBasicMaterial({ color: '#ffd98a', toneMapped: false }); fl.callLamps = [[1.265, n < 5], [1.115, n > 1]].filter(([, on]) => on).map(([y]) => { const m = new THREE.Mesh(new THREE.RingGeometry(0.027, 0.04, 28), mat); m.position.set((a.x + b.x) / 2, y, a.front + a.side * 0.03); if (a.side < 0) m.rotation.y = Math.PI; m.visible = false; fl.group.add(m); return m; });
  }
  setFloor(fl) { this.fl = fl; this.fi = ORDER.indexOf(fl.f); this.land(fl); for (const c of this.cars) { const q = fl.cabs[c.i]; c.g.position.set(q.x, 0, q.z); c.side = q.side; this.shut(c); } }
  shut(c) { for (const { p, q, s } of c.panels) p.position.x = q * (LEAF + (s === c.side ? c.door : 0) * CAB.door / 2 * 0.98); }
  now() { const t = this.host.clock(); return this.host.live() && (this.lag < 0 || this.lag > 500) && this.lag < Infinity ? t - this.lag : t; }
  // 서버가 알려 준 상태. n 은 서버의 시각이라 이 기기의 시계가 틀린 만큼도 여기서 바로잡는다
  load({ n, l }, first) { if (first) this.lag = Infinity; this.lag = Math.min(this.lag, this.host.clock() - n); this.bank.load(l); this.asked = null; }
  // 처음 자리로. 서버가 없거나 다른 사원으로 들어올 때
  reset() { this.bank.load(new Bank().snap()); this.mine = this.asked = this.later = null; this.lag = Infinity; for (const c of this.cars) { c.door = 0; c.was = IDLE; } this.quiet(); this.host.refreshColliders(); }
  // 내가 어느 칸 안에 있는지
  inside(p) { for (const c of this.cars) { const q = this.fl.cabs[c.i]; if (Math.abs(p.x - q.x) < W2 && Math.abs(p.z - q.z) < D2 + 0.02) return c; } return null; }
  // 지금 이 층에 서 있는 칸인가
  here(c) { return c.b.p !== MOVE && c.b.f === this.fi; }
  open(c) { return this.here(c) && c.door > 0.12; }
  // 움직이고 있거나, 아직 새 층이 준비되지 않아 문이 닫혀 있는 내 칸
  get riding() { const c = this.mine === null ? null : this.cars[this.mine]; return c && !this.here(c) ? c : null; }
  play(n, c, o = {}) { const q = this.fl.cabs[c.i]; this.host.audio.play(n, { x: q.x, z: q.z + q.side * D2, ...o }); }
  // 서버에 말한다. 이어져 있지 않으면 바로, 답이 없으면 조금 뒤에 여기서 한다
  ask(m, fn) { if (!this.host.live()) return fn(this.now()); this.host.send({ t: 'lift', ...m }); this.asked ||= { at: performance.now(), l: [] }; this.asked.l.push(fn); }
  // 복도에서 부르기
  call() { if (this.host.disabled?.()) { this.host.audio.play('elevator_denied'); return 'off'; } const f = this.fi; this.called = { f, at: performance.now() }; this.ask({ k: 'call' }, (t) => this.bank.call(f, t)); return this.cars.some((c) => this.open(c)) ? 'open' : 'coming'; }
  // 부른 칸이 오는 중이면 그 칸이 지금 있는 층
  coming() { if (this.host.disabled?.() || !this.bank.waits(this.fi)) return null; const b = 1 << this.fi, l = this.cars.filter((c) => c.b.call & b || (c.b.p === MOVE && c.b.to === this.fi)); return l[0] ? this.label(l[0]) : null; }
  label(c) { return ORDER[Math.max(0, Math.min(5, Math.round(posOf(c.b, this.now()))))]; }
  // 안에서 층 단추 누르기
  pick(c, f) { if (this.host.disabled?.()) { this.host.audio.play('elevator_denied'); return false; } if (this.host.locked(f)) { this.host.audio.play('elevator_denied'); this.host.deny(f); c.flash = [f, 1.2]; return false; } this.host.audio.play('elevator_button'); if (this.mine !== c.i) return false; const t = ORDER.indexOf(f); c.press = [t, 1.5]; if (!this.host.live()) this.later = f; this.ask({ k: 'go', c: c.i, f }, (now) => this.bank.go(c.i, t, now)); return true; }
  hold(c, open) { if (this.host.disabled?.()) { this.host.audio.play('elevator_denied'); return false; } this.host.audio.play('elevator_button'); if (this.mine === c.i) this.ask({ k: open ? 'open' : 'close', c: c.i }, (now) => this.bank[open ? 'open' : 'close'](c.i, now)); return true; }
  colliders() { const out = [], off = !!this.host.disabled?.(); for (const c of this.cars) { const q = this.fl.cabs[c.i], on = (x, z, hw, hd) => out.push({ x, z, hw, hd, ry: 0, y0: 0, h: 5 }); on(q.x - W2 - 0.1, q.z, 0.1, D2 + 0.1); on(q.x + W2 + 0.1, q.z, 0.1, D2 + 0.1); on(q.x, q.z - q.side * (D2 + 0.1), W2, 0.1); const rw = (CAB.w - CAB.door) / 2; for (const s of [-1, 1]) on(q.x + s * (W2 - rw / 2), q.z + q.side * (D2 + 0.12), rw / 2, 0.13); if (off || !(this.here(c) && c.door > 0.55)) on(q.x, q.z + q.side * (D2 + 0.12), CAB.door / 2, 0.12); } return out; }
  // 서버가 태워 주지 않았다
  refused({ c, why }) { if (this.mine === c) { this.mine = null; if (this.host.inCab()?.i === c) this.host.eject(this.cars[c], why); } }
  // 다시 이어졌다. 타고 있었으면 서버에도 다시 태우고, 끊긴 동안 누른 층도 전한다
  again() { const c = this.mine, f = this.later; this.later = null; if (c === null) return; this.host.send({ t: 'lift', k: 'in', c, back: 1 }); if (f && ORDER.indexOf(f) !== this.fi) this.host.send({ t: 'lift', k: 'go', c, f }); }
  quiet() { this.hum?.stop(0.4); this.hum = null; }
  update(dt, me) {
    const now = this.now(), off = !!this.host.disabled?.(); this.bank.sync(now); let changed = off !== !!this._wasOff; this._wasOff = off; if (this.asked && performance.now() - this.asked.at > SILENT) { const { l } = this.asked; this.asked = null; for (const f of l) f(now); }
    this.ride(now, me, off);
    for (const c of this.cars) {
      const { b } = c, here = this.here(c), was = c.door > 0.55, mine = this.mine === c.i, want = off ? 0 : here ? doorOf(b, now) : 0; c.door = want > c.door ? Math.min(want, c.door + dt * 1200 / T.open) : Math.max(want, c.door - dt * 1500 / T.close);
      if (b.p !== c.was) { if (!off && here && (b.p === OPENING || (b.p === OPEN && c.was !== OPENING))) { if (c.was === MOVE) this.play(b.dir >= 0 ? 'elevator_ding_up' : 'elevator_ding_down', c); this.play('elevator_door_open', c, { rate: 1.4 }); } if (!off && here && b.p === CLOSING) this.play('elevator_door_close', c, { rate: 1.4 }); if (!off && mine && b.p === MOVE) { this.host.audio.play('elevator_start'); this.quiet(); this.hum = this.host.audio.loop('elevator_hum', { gain: 0.9 }); } if (c.was === MOVE && this.hum && mine) { this.quiet(); this.host.audio.play('elevator_stop'); } c.was = b.p; } c.target = b.p === MOVE ? b.to : b.f;
      this.shut(c); if (was !== c.door > 0.55) changed = true; for (const k of ['flash', 'press']) if (c[k] && (c[k][1] -= dt) <= 0) c[k] = null;
      const L = this.fl.landing[c.i], open = off ? 0 : here ? c.door : 0; for (const { p, q: s } of L.panels) p.position.x = s * (CAB.door / 4 + open * CAB.door / 2 * 0.98); const lab = this.label(c), dir = b.p === MOVE ? Math.sign(b.to - b.f) : 0, packed = full(b) && open > 0; L.s.draw(off ? 'off' : packed ? 'full' : lab + dir, off ? drawText('정전') : packed ? drawText('만원') : drawFloor(lab, dir)); c.ind.draw(off ? 'off' : lab + dir, off ? drawText('정전') : drawFloor(lab, dir)); c.g.visible = open > 0 || mine || this.host.inCab() === c; this.cop(c, lab, dir);
    }
    if (this.mine === null) this.quiet(); const wait = !off && (this.bank.waits(this.fi) || (this.called?.f === this.fi && performance.now() - this.called.at < 900 && !this.cars.some((c) => this.open(c)))); for (const m of this.fl.callLamps) m.visible = wait;
    if (changed) this.host.refreshColliders();
  }
  // 내가 타고 내리는 일. 칸에 들어서면 탄 것이고, 문이 닫히면 칸이 가는 대로 간다
  ride(now, me, off = false) {
    const inC = this.host.inCab(), H = this.host;
    if (off) {
      if (this.mine !== null) { const i = this.mine; this.mine = null; if (H.live()) H.send({ t: 'lift', k: 'out', c: i }); else this.bank.count(i, 0, now); }
      if (inC) H.eject(inC, 'horror');
      return;
    }
    if (inC && this.mine !== inC.i) { if (this.here(inC) && H.rides()) { if (full(inC.b) && H.live()) return H.eject(inC, 'full'); this.mine = inC.i; if (H.live()) H.send({ t: 'lift', k: 'in', c: inC.i }); else this.bank.count(inC.i, 1, now); } else if (!this.here(inC) || inC.b.p === IDLE || (inC.b.p === CLOSING && inC.door < 0.4)) return H.eject(inC, H.rides() ? 'away' : 'rank'); }
    else if (!inC && this.mine !== null) { const i = this.mine; this.mine = null; if (H.live()) H.send({ t: 'lift', k: 'out', c: i }); else this.bank.count(i, 0, now); }
    // 문이 닫히는 자리에 서 있으면 다시 열린다
    if (!(this.stuck > performance.now())) for (const c of this.cars) if (c.b.p === CLOSING && this.here(c)) { const q = this.fl.cabs[c.i]; if (Math.abs(me.x - q.x) < CAB.door / 2 + 0.1 && Math.abs(me.z - q.front) < 0.42) { this.stuck = performance.now() + 500; if (H.live()) H.send({ t: 'lift', k: 'hold', c: c.i }); else this.bank.block(c.i, now); } }
    if (this.mine === null) return; const c = this.cars[this.mine], { b } = c, to = b.p === MOVE && Math.abs(posOf(b, now) - b.f) > Math.abs(b.to - b.f) / 2 ? b.to : b.f, f = ORDER[to]; if (b.p === MOVE && !H.locked(ORDER[b.to])) H.prepare(ORDER[b.to]);
    if (to !== this.fi && !H.locked(f)) { H.prepare(f); if (H.ready(f)) { H.changeFloor(f, c); H.refreshColliders(); } }
  }
  cop(c, lab, dir) { const { b } = c, lit = PAN.filter((f) => { const i = ORDER.indexOf(f); return b.go & (1 << i) || (b.p === MOVE && !b.q && b.to === i && this.mine === c.i) || c.press?.[0] === i; }), fl = c.flash?.[0] || '', crowd = full(b); c.lit = lit; c.cop.draw(`${lab}${dir}${lit}${fl}${crowd}`, (g, w, h) => { g.fillStyle = '#a9adb1'; g.fillRect(0, 0, w, h); g.fillStyle = '#0b0b0d'; g.fillRect(24, 22, w - 48, 92); g.save(); g.translate(24, 22); (crowd && !dir ? drawText('만원') : drawFloor(lab, dir))(g, w - 48, 92); g.restore(); PAN.forEach((f, i) => { const y = 176 + i * 76, on = lit.includes(f), no = this.host.locked(f), red = fl === f; g.beginPath(); g.arc(w / 2, y, 30, 0, 7); g.fillStyle = red ? '#d23b30' : on ? '#ffd98a' : '#f4f5f6'; g.fill(); g.lineWidth = 5; g.strokeStyle = on ? '#ffffff' : '#2a2b2e'; g.stroke(); g.fillStyle = red ? '#fff' : no ? '#8d9194' : '#0c0c0e'; g.font = `900 32px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(f, w / 2, y + 2); }); g.font = `900 24px ${FONT}`; for (const [x, t] of [[70, '◀▶'], [170, '▶◀']]) { g.beginPath(); g.arc(x, 660, 28, 0, 7); g.fillStyle = '#f2f3f3'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#2a2b2e'; g.stroke(); g.fillStyle = '#0c0c0e'; g.fillText(t, x, 662); } }); }
  // 단추판을 직접 눌렀을 때 (uv → 단추)
  tap(c, uv) { if (this.host.disabled?.()) return null; const x = uv.x * 240, y = (1 - uv.y) * 720; for (let i = 0; i < 6; i++) if (Math.hypot(x - 120, y - (176 + i * 76)) < 38) return this.pick(c, PAN[i]); if (Math.hypot(x - 70, y - 660) < 34) return this.hold(c, true); if (Math.hypot(x - 170, y - 660) < 34) return this.hold(c, false); return null; }
  copMeshes(c) { return c.g.children.filter((m) => m.userData.cop); }
  // 다른 사원의 자리. 탄 사람(e.lc)은 층이 아니라 칸에 속한다: 같은 칸이면 늘 보이고, 밖에서는 이 층에 문이 열렸을 때만 보인다
  floorOf(e) { if (e.lc == null) return e.sf; const c = this.cars[e.lc]; return this.mine === e.lc || this.open(c) ? this.fl.f : 'lift'; }
  // sf 층의 좌표로 온 탄 사람의 자리를 지금 층의 같은 칸으로 옮기는 거리
  shift(i, from, to) { const a = cabAt(from, i), b = cabAt(to, i); return [b.x - a.x, b.z - a.z]; }
}
