// 사옥의 모든 소리. 파일 없이 전부 계산해서 만든다.
// 구조: 1) 합성 도구(Kit) 2) 소리별 레시피 3) 울림(잔향) 4) 재생기(GameAudio) 5) 배경 음악
// 소리는 처음 필요할 때 한 번 버퍼로 구워 두고(가능하면 Worker 에서) 재생할 때마다 변주를 고른다.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, u) => a + (b - a) * u;
const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

/* ================= 1. 합성 도구 ================= */

class Kit {
  constructor(sr, sec, seed, circ = false) {
    this.sr = sr;
    this.n = Math.max(1, Math.round(sr * sec));
    this.sec = this.n / sr;
    this.circ = circ; // 끊김 없이 도는 버퍼면 true (끝과 처음이 이어진다)
    this.s = (seed >>> 0) || 1;
  }
  r() { // 빠른 난수 (mulberry32)
    let t = (this.s = (this.s + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  rnd(a, b) { return a + (b - a) * this.r(); }
  jit(v, p) { return v * (1 + (this.r() * 2 - 1) * p); }
  pick(a) { return a[(this.r() * a.length) | 0]; }
  buf(sec) { return new Float32Array(sec ? Math.max(1, Math.round(sec * this.sr)) : this.n); }
  white(sec) { const o = this.buf(sec); for (let i = 0; i < o.length; i++) o[i] = this.r() * 2 - 1; return o; }
  pink(sec) {
    const o = this.white(sec); let a = 0, b = 0, c = 0;
    const L = o.length, w = this.circ ? Math.min(L, 4096) : 0;
    for (let j = -w; j < L; j++) {
      const i = j < 0 ? j + L : j, x = this.circ ? (this._w ??= this.white(sec))[i % this._w.length] : o[i];
      a = 0.99765 * a + x * 0.099046; b = 0.963 * b + x * 0.2965164; c = 0.57 * c + x * 1.0526913;
      if (j >= 0) o[i] = (a + b + c + x * 0.1848) * 0.25;
    }
    this._w = undefined;
    return o;
  }
  // 고정 필터 (RBJ). 제자리에서 바꾼다.
  bq(x, type, f, q = 0.707, db = 0) {
    const w = (TAU * clamp(f, 10, this.sr * 0.46)) / this.sr, cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q);
    let b0, b1, b2, a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al;
    if (type === 'lp') { b1 = 1 - cs; b0 = b2 = b1 / 2; }
    else if (type === 'hp') { b1 = -(1 + cs); b0 = b2 = -b1 / 2; }
    else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; }
    else { const A = 10 ** (db / 40); b0 = 1 + al * A; b1 = a1; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; } // pk
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    const L = x.length, warm = this.circ ? Math.min(L, this.sr | 0) : 0;
    for (let i = L - warm; i < L; i++) { const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; }
    for (let i = 0; i < L; i++) { const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
    return x;
  }
  // 주파수가 움직이는 필터. f(t) 를 받는다.
  svf(x, type, fFn, q = 1) {
    const L = x.length, sr = this.sr, k = 1 / q; let s1 = 0, s2 = 0, g = 0, a1 = 0, a2 = 0;
    const warm = this.circ ? Math.min(L, sr >> 1) : 0;
    for (let j = -warm; j < L; j++) {
      const i = j < 0 ? j + L : j;
      if (!(i & 31) || j === -warm) { g = Math.tan((Math.PI * clamp(fFn(i / sr), 15, sr * 0.45)) / sr); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; }
      const v0 = x[i], v3 = v0 - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + g * v1;
      s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
      if (j >= 0) x[i] = type === 'lp' ? v2 : type === 'bp' ? v1 * k : v0 - k * v1 - v2;
    }
    return x;
  }
  // 점들로 만든 음량 곡선. 오를 때는 부드럽게, 내릴 때는 지수로.
  static env(pts) {
    return (t) => {
      if (t <= pts[0][0]) return pts[0][1];
      for (let i = 1; i < pts.length; i++) if (t < pts[i][0]) {
        const [t0, a] = pts[i - 1], [t1, b] = pts[i], u = (t - t0) / (t1 - t0);
        return b >= a ? a + (b - a) * u * u * (3 - 2 * u) : a + ((b - a) * (1 - Math.exp(-4.2 * u))) / 0.985;
      }
      return pts[pts.length - 1][1];
    };
  }
  mul(x, fn) {
    if (Array.isArray(fn)) fn = Kit.env(fn);
    const sr = this.sr; let a = fn(0);
    for (let i = 0; i < x.length; i += 16) {
      const b = fn((i + 16) / sr), e = Math.min(16, x.length - i);
      for (let j = 0; j < e; j++) x[i + j] *= a + ((b - a) * j) / 16;
      a = b;
    }
    return x;
  }
  gain(x, g) { for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
  rms(x) { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return Math.sqrt(s / x.length) || 1e-9; }
  norm(x, r = 1) { return this.gain(x, r / this.rms(x)); }
  add(out, x, t = 0, g = 1) {
    let j = Math.round(t * this.sr); const n = out.length;
    if (this.circ) { j = ((j % n) + n) % n; for (let i = 0; i < x.length; i++) { out[j] += x[i] * g; if (++j >= n) j = 0; } }
    else for (let i = Math.max(0, -j); i < x.length && i + j < n; i++) out[i + j] += x[i] * g;
    return out;
  }
  // 두드려서 울리는 물체. list: [주파수, 사라지는 시간(초), 세기]. contact 가 짧을수록 단단하다.
  hit(out, t0, g, contact, list, { grit = 0, fj = 0.03, dj = 0.2 } = {}) {
    const sr = this.sr, m = Math.max(3, Math.round(contact * 0.55 * sr)), ex = new Float32Array(m);
    let sum = 0;
    for (let i = 0; i < m; i++) { ex[i] = 0.5 - 0.5 * Math.cos((TAU * (i + 0.5)) / m); sum += ex[i]; }
    for (let i = 0; i < m; i++) ex[i] = (ex[i] / sum) * (1 + grit * (this.r() * 2 - 1) * 2);
    const n = out.length, j0 = Math.round(t0 * sr);
    for (const [f0, d0, a0] of list) {
      const f = this.jit(f0, fj), d = this.jit(d0, dj), a = this.jit(a0, 0.15) * g;
      if (f > sr * 0.45) continue;
      const w = (TAU * f) / sr, r = Math.exp(-6.9 / (d * sr)), c = 2 * r * Math.cos(w), r2 = r * r, b = Math.sin(w) * a;
      const len = Math.min(m + Math.ceil(d * sr * 1.15), this.circ ? n : n - j0);
      let y1 = 0, y2 = 0, j = this.circ ? ((j0 % n) + n) % n : j0;
      for (let i = 0; i < len; i++) {
        const y = (i < m ? ex[i] * b : 0) + c * y1 - r2 * y2; y2 = y1; y1 = y;
        if (j >= 0) out[j] += y;
        if (++j >= n) { if (!this.circ) break; j = 0; }
      }
    }
    return out;
  }
  // 더하기 합성. f, amp 는 숫자 또는 구간 안 시간 함수. harm: [[배음, 세기]]
  tone(out, t0, dur, f, amp, harm = [[1, 1]]) {
    const sr = this.sr, n = out.length, L = Math.round(dur * sr), j0 = Math.round(t0 * sr);
    const F = typeof f === 'function' ? f : () => f, A = typeof amp === 'function' ? amp : Array.isArray(amp) ? Kit.env(amp) : () => amp;
    const ph = harm.map((h) => (h[2] ?? 0) * TAU); let f0 = F(0), a0 = A(0);
    for (let i = 0; i < L; i += 32) {
      const f1 = F((i + 32) / sr), a1 = A((i + 32) / sr), e = Math.min(32, L - i);
      for (let h = 0; h < harm.length; h++) {
        const m = harm[h][0], g = harm[h][1]; let p = ph[h];
        if (f0 * m < sr * 0.45 && (a0 || a1)) for (let q = 0; q < e; q++) {
          const u = q / 32; let j = j0 + i + q;
          if (this.circ) j %= n; else if (j >= n) break;
          if (j >= 0) out[j] += Math.sin(p) * g * (a0 + (a1 - a0) * u);
          p += (TAU * m * (f0 + (f1 - f0) * u)) / sr;
        }
        ph[h] = p % TAU;
      }
      f0 = f1; a0 = a1;
    }
    return out;
  }
  // 톱니파 (성대, 모터의 거친 소리)
  saw(dur, f, amp, pw = 0) {
    const sr = this.sr, o = this.buf(dur), F = typeof f === 'function' ? f : () => f, A = typeof amp === 'function' ? amp : Array.isArray(amp) ? Kit.env(amp) : () => amp;
    let p = this.r(), dt = 0, a = 0;
    const blep = (x) => { if (x < dt) { x /= dt; return x + x - x * x - 1; } if (x > 1 - dt) { x = (x - 1) / dt; return x * x + x + x + 1; } return 0; };
    for (let i = 0; i < o.length; i++) {
      if (!(i & 15)) { dt = F(i / sr) / sr; a = A(i / sr); }
      let y = 2 * p - 1 - blep(p);
      if (pw) { const q = (p + pw) % 1; y -= 2 * q - 1 - blep(q); }
      o[i] = y * a; p += dt; if (p >= 1) p -= 1;
    }
    return o;
  }
  // 불규칙하게 흩뿌리기 (rate: 초당 개수)
  scatter(t0, t1, rate, fn) {
    const R = typeof rate === 'function' ? rate : () => rate;
    let t = t0;
    for (let guard = 0; guard < 20000; guard++) {
      const v = R(t);
      if (v < 0.5) { t += 0.02; if (t >= t1) return; continue; }
      t += -Math.log(1 - this.r()) / v;
      if (t >= t1) return;
      fn(t, (t - t0) / (t1 - t0));
    }
  }
  // 물방울: 음이 살짝 올라가며 사라지는 짧은 사인파들
  bubbles(out, t0, t1, rate, fmin, fmax, amp) {
    const sr = this.sr, n = out.length, A = typeof amp === 'function' ? amp : () => amp;
    this.scatter(t0, t1, rate, (t) => {
      const f = fmin * (fmax / fmin) ** this.r(), d = 0.012 + (9 / f) * this.rnd(0.7, 1.6), g = A(t) * this.r() ** 1.5 * Math.sqrt(fmin / f) * 1.4;
      const L = (d * 1.1 * sr) | 0, rise = this.rnd(0.05, 0.5), at = 0.0012 * sr; let p = 0, j = Math.round(t * sr);
      const dec = Math.exp(-6.9 / (d * sr)); let e = g;
      for (let i = 0; i < L; i++, j++) {
        if (j >= n) { if (!this.circ) break; j -= n; }
        out[j] += Math.sin(p) * e * (i < at ? i / at : 1); e *= dec;
        p += (TAU * f * (1 + (rise * i) / L)) / sr;
      }
    });
    return out;
  }
  // 삐걱: 붙었다 미끄러지는 마찰을 울림통에 통과시킨다
  creak(out, t0, dur, f0, f1, g, body, irregular = 0.18) {
    let t = 0;
    while (t < dur) {
      const u = t / dur;
      this.hit(out, t0 + t, g * Math.sin(Math.PI * u) ** 0.7 * this.rnd(0.6, 1), 0.0006, body, { fj: 0.008, dj: 0.1, grit: 0.4 });
      t += (1 / lerp(f0, f1, u)) * this.rnd(1 - irregular, 1 + irregular);
    }
    return out;
  }
  // 필터 하나 걸린 잡음 덩어리
  puff(out, t0, dur, g, type, f, q, env, src = 'white') {
    const x = this[src](dur);
    if (typeof f === 'function') this.svf(x, type, f, q); else this.bq(x, type, f, q);
    this.norm(x, g);
    this.mul(x, env ?? [[0, 0], [dur * 0.2, 1], [dur, 0]]);
    return this.add(out, x, t0);
  }
  clip(x, d) { const k = Math.tanh(d); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * d) / k; return x; }
  // 작은 스피커에서 나는 소리처럼
  speaker(x, lo = 350, hi = 5200, peak = 1700) { this.bq(x, 'hp', lo, 0.8); this.bq(x, 'pk', peak, 1.6, 5); return this.bq(x, 'lp', hi, 0.8); }
}
const E = Kit.env;

/* ================= 2. 레시피 ================= */
// R[이름] = { d:길이, v:변주 수, db:목표 크기, sr, loop, dry, j:재생 속도 흔들림, f(k) }

const R = {};
const def = (name, d, db, f, o = {}) => { R[name] = { d, db, f, v: 2, j: 0.02, sr: 44100, ...o }; };

/* ---- 발소리 ---- */
// 뒤꿈치, 앞꿈치, 신발 끌림 세 겹
function step(k, { heel, contact, toe = 0.45, gap = 0.085, grit = 0.2, scuff, thump = [85, 0.05, 0.5], tc = 0.005 }) {
  const o = k.buf(), t = 0.004, g2 = k.jit(gap, 0.18);
  k.hit(o, t, 1, tc, [thump], { grit: 0.1 });
  k.hit(o, t, 1, contact, heel, { grit });
  k.hit(o, t + g2, toe * 0.7, tc * 1.2, [thump]);
  k.hit(o, t + g2, k.jit(toe, 0.3), contact * 1.7, heel.map(([f, d, a]) => [f * 1.07, d * 0.8, a]), { grit });
  if (scuff) {
    const [g, type, f, q, len] = scuff;
    k.puff(o, t, len, g, type, k.jit(f, 0.12), q, [[0, 0], [0.006, 1], [g2 * 0.7, 0.25], [g2 + 0.012, 0.8], [len, 0]]);
  }
  return o;
}
const S5 = { v: 5, j: 0.05 };
def('step_marble', 0.32, -23, (k) => {
  const o = step(k, { contact: 0.0005, grit: 0.3, thump: [128, 0.055, 0.5],
    heel: [[410, 0.05, 0.35], [930, 0.045, 0.6], [1480, 0.04, 0.55], [2350, 0.03, 0.4], [3700, 0.018, 0.25]], scuff: [0.02, 'bp', 3800, 0.7, 0.17] });
  return o;
}, S5);
def('step_tile', 0.3, -24, (k) => step(k, { contact: 0.00035, grit: 0.3, gap: 0.075, thump: [170, 0.035, 0.35],
  heel: [[760, 0.03, 0.3], [1650, 0.035, 0.5], [2750, 0.035, 0.55], [4300, 0.025, 0.4], [6400, 0.014, 0.22]], scuff: [0.028, 'bp', 5200, 0.8, 0.14] }), S5);
def('step_carpet', 0.34, -31, (k) => step(k, { contact: 0.004, grit: 0.7, tc: 0.012, gap: 0.095, thump: [92, 0.05, 0.4],
  heel: [[165, 0.04, 0.5], [290, 0.028, 0.4], [520, 0.014, 0.2]], scuff: [0.05, 'bp', 850, 0.5, 0.2] }), S5);
def('step_wood', 0.36, -23, (k) => {
  const o = step(k, { contact: 0.0009, grit: 0.3, thump: [112, 0.07, 0.35],
    heel: [[196, 0.07, 0.5], [318, 0.07, 0.6], [492, 0.06, 0.6], [735, 0.05, 0.55], [1240, 0.03, 0.45], [2100, 0.016, 0.35]], scuff: [0.02, 'bp', 2200, 0.7, 0.17] });
  if (k.r() < 0.35) k.creak(o, 0.06, 0.12, 95, 60, 0.05, [[420, 0.02, 1], [910, 0.015, 0.7]]); // 가끔 마루가 삐걱
  return o;
}, S5);
def('step_concrete', 0.32, -25, (k) => {
  const o = step(k, { contact: 0.0012, grit: 0.8, thump: [128, 0.035, 0.6], heel: [[340, 0.022, 0.5], [880, 0.016, 0.45], [1900, 0.01, 0.4]], scuff: [0.045, 'bp', 2400, 0.5, 0.19] });
  k.scatter(0.004, 0.17, 260, (t, u) => k.hit(o, t, 0.12 * (1 - u) * k.r(), 0.0002, [[k.rnd(2200, 5500), 0.004, 1]])); // 모래 밟힘
  return o;
}, S5);
def('step_deck', 0.42, -23, (k) => {
  const o = step(k, { contact: 0.0015, grit: 0.35, thump: [88, 0.11, 0.5], toe: 0.55, gap: 0.095,
    heel: [[138, 0.13, 0.55], [221, 0.13, 0.75], [357, 0.1, 0.65], [585, 0.05, 0.4], [990, 0.025, 0.3], [1700, 0.012, 0.2]], scuff: [0.032, 'bp', 1500, 0.6, 0.19] });
  k.hit(o, k.rnd(0.03, 0.05), 0.22, 0.001, [[290, 0.05, 1], [640, 0.03, 0.6]]); // 판자가 들썩
  return o;
}, S5);
def('step_metal', 0.6, -23, (k) => {
  const o = step(k, { contact: 0.0006, grit: 0.4, thump: [98, 0.09, 0.6],
    heel: [[212, 0.25, 0.35], [347, 0.32, 0.4], [561, 0.34, 0.4], [893, 0.3, 0.42], [1433, 0.24, 0.42], [2210, 0.18, 0.4], [3480, 0.12, 0.32], [5300, 0.06, 0.2]], scuff: [0.012, 'bp', 4200, 0.8, 0.15] });
  k.scatter(0.03, 0.2, 40, (t, u) => k.hit(o, t, 0.08 * (1 - u), 0.0003, [[k.rnd(1500, 3000), 0.03, 1]]));
  return o;
}, S5);
def('step_grass', 0.36, -28, (k) => {
  const o = k.buf(), g2 = k.rnd(0.08, 0.12);
  k.hit(o, 0.004, 0.16, 0.012, [[95, 0.045, 1], [170, 0.03, 0.6]]); k.hit(o, g2, 0.09, 0.012, [[105, 0.04, 1], [180, 0.03, 0.6]]);
  const e = E([[0, 0], [0.02, 1], [g2 * 0.8, 0.3], [g2 + 0.03, 0.9], [0.3, 0]]);
  k.scatter(0.003, 0.3, (t) => 900 * e(t) + 20, (t) => k.hit(o, t, 0.16 * k.r() ** 2 * e(t), 0.00025, [[k.rnd(1800, 7500), k.rnd(0.003, 0.009), 1]])); // 풀잎 하나하나
  k.puff(o, 0.003, 0.3, 0.03, 'bp', 3400, 0.5, e);
  return o;
}, S5);
def('jump', 0.4, -27, (k) => {
  const o = k.buf();
  k.puff(o, 0.002, 0.09, 0.05, 'bp', 1400, 0.6, [[0, 0], [0.008, 1], [0.09, 0]]);
  k.hit(o, 0.003, 0.5, 0.008, [[105, 0.05, 1], [230, 0.03, 0.5]], { grit: 0.4 });
  k.puff(o, 0.05, 0.32, 0.09, 'bp', (t) => 500 + 1900 * smooth(t / 0.2), 0.9, [[0, 0], [0.09, 1], [0.32, 0]]);
  return o;
}, { v: 3, j: 0.05 });
def('land', 0.42, -21, (k) => {
  const o = k.buf(), g = k.rnd(0.018, 0.035);
  for (const [t, a] of [[0.004, 1], [g, 0.8]]) k.hit(o, t, a, 0.004, [[84, 0.09, 0.7], [142, 0.07, 0.75], [310, 0.045, 0.6], [760, 0.025, 0.4], [1500, 0.012, 0.25]], { grit: 0.5 });
  k.puff(o, 0.004, 0.07, 0.07, 'bp', 1700, 0.5, [[0, 0], [0.004, 1], [0.07, 0]]);
  k.puff(o, 0.05, 0.3, 0.035, 'bp', 1100, 0.6, [[0, 0], [0.05, 1], [0.3, 0]]);
  return o;
}, { v: 3, j: 0.05 });

/* ---- 문 ---- */
const LATCH = [[640, 0.03, 0.45], [1240, 0.03, 0.4], [1820, 0.045, 0.6], [2960, 0.04, 0.6], [4350, 0.03, 0.45], [6100, 0.018, 0.25]];
const PANEL = [[78, 0.16, 0.6], [124, 0.15, 0.75], [205, 0.12, 0.75], [334, 0.09, 0.6], [560, 0.06, 0.45], [920, 0.035, 0.32], [1550, 0.018, 0.2]];
const HANDLE = [[1130, 0.05, 0.3], [2240, 0.07, 0.5], [3580, 0.05, 0.4], [5200, 0.03, 0.25]];
function latch(k, o, t, g = 1) { // 걸쇠: 철컥 두 겹
  k.hit(o, t, 0.5 * g, 0.0003, LATCH, { grit: 0.4 });
  k.hit(o, t + k.rnd(0.018, 0.03), 0.85 * g, 0.0004, LATCH, { grit: 0.4 });
  k.hit(o, t + 0.022, 0.5 * g, 0.002, [[210, 0.04, 1], [430, 0.03, 0.6]]);
}
def('door_open', 1.15, -23, (k) => {
  const o = k.buf();
  k.hit(o, 0.004, 0.14, 0.0005, HANDLE); // 손잡이를 잡고
  k.puff(o, 0.02, 0.12, 0.02, 'bp', 2800, 1.5); // 돌리면
  latch(k, o, 0.11, 0.5);
  k.hit(o, 0.16, 0.32, 0.005, PANEL);
  k.creak(o, 0.24, k.rnd(0.3, 0.5), k.rnd(60, 85), k.rnd(32, 50), 0.05, [[390, 0.03, 0.8], [870, 0.02, 0.8], [1650, 0.012, 0.5]]);
  k.puff(o, 0.14, 0.9, 0.035, 'lp', (t) => 300 + 700 * smooth(t / 0.4) * (1 - t / 1.1), 0.7, [[0, 0], [0.3, 1], [0.9, 0]], 'pink');
  k.hit(o, 0.36, 0.1, 0.0006, HANDLE); // 손잡이가 돌아온다
  return o;
});
def('door_close', 1.0, -19, (k) => {
  const o = k.buf(), t = 0.3;
  k.puff(o, 0.002, 0.34, 0.05, 'lp', (u) => 260 + 900 * smooth(u / 0.3), 0.7, [[0, 0], [0.27, 1], [0.34, 0]], 'pink');
  k.creak(o, 0.04, 0.2, 45, 70, 0.025, [[430, 0.03, 0.8], [960, 0.02, 0.8]]);
  k.hit(o, t, 1.1, 0.004, PANEL, { grit: 0.3 });
  k.puff(o, t, 0.12, 0.12, 'lp', 700, 0.7, [[0, 0], [0.004, 1], [0.12, 0]]);
  latch(k, o, t + 0.012, 0.55);
  k.scatter(t + 0.05, t + 0.25, 28, (x, u) => k.hit(o, x, 0.12 * (1 - u), 0.001, [[260, 0.04, 1], [1400, 0.02, 0.5]])); // 문틀 떨림
  return o;
});
def('door_locked', 0.72, -23, (k) => {
  const o = k.buf(); let t = 0.004;
  for (let i = 0; i < 2 + (k.r() < 0.4); i++) { // 덜컥덜컥
    k.hit(o, t, 0.4, 0.0005, HANDLE); k.hit(o, t + 0.03, 0.6, 0.0025, PANEL.slice(1), { grit: 0.3 });
    k.hit(o, t + 0.034, 0.5, 0.0004, LATCH); k.hit(o, t + k.rnd(0.075, 0.095), 0.35, 0.0006, LATCH); k.hit(o, t + 0.09, 0.3, 0.003, PANEL.slice(1));
    t += k.rnd(0.17, 0.21);
  }
  return o;
}, { v: 3 });
// 모터 + 레일 + 진동. 자동문과 승강기 문이 같이 쓴다. v(t) 는 0..1 속도
function slide(k, o, t0, dur, v, { base, span, whine, roll, rollQ = 0.8, rattle, body, seed = 0.5, air = 0.3 }) {
  const m = k.buf(dur);
  k.tone(m, 0, dur, (t) => base + span * v(t), (t) => 0.1 * v(t) ** 0.7, [[1, 1], [2, 0.8, 0.1], [3, 0.55, 0.3], [4, 0.3, 0.6], [6, 0.22, 0.2], [whine, 0.16], [whine * 1.503, 0.07]]);
  const wob = k.rnd(7, 11);
  k.mul(m, (t) => 1 + 0.18 * Math.sin(TAU * wob * t));
  k.add(o, m, t0);
  roll.forEach((f, i) => { // 바퀴 구르는 소리
    const x = k.pink(dur); k.svf(x, 'bp', (t) => f * (0.75 + 0.35 * v(t)), rollQ); k.norm(x, i ? 0.075 : 0.12); k.mul(x, (t) => v(t) ** 0.8 * (0.85 + 0.15 * Math.sin(TAU * (3 + i) * t))); k.add(o, x, t0);
  });
  k.puff(o, t0, dur, 0.03 * air, 'bp', (t) => 900 + 1800 * v(t), 0.6, (t) => v(t) ** 1.4);
  if (rattle) k.scatter(0, dur, (t) => rattle * v(t), (t) => k.hit(o, t0 + t, 0.1 * k.r() * v(t), 0.0008, body, { fj: 0.08 }));
}
const glide = (dur, up, down, creep = 0) => (t) => { // 사다리꼴 속도 + 마지막에 천천히
  if (t <= 0 || t >= dur) return 0;
  const a = smooth(t / up), b = smooth((dur - creep - t) / down);
  return Math.max(a * b, creep ? 0.16 * a * smooth((dur - t) / 0.08) : 0);
};
def('autodoor_open', 1.6, -26, (k) => {
  const o = k.buf(), d = 1.28;
  k.hit(o, 0.004, 0.3, 0.001, [[310, 0.03, 0.6], [1250, 0.02, 0.4]]); // 센서 릴레이
  k.puff(o, 0.03, 0.12, 0.05, 'bp', 900, 0.7); // 고무 패킹이 떨어진다
  slide(k, o, 0.05, d, glide(d, 0.35, 0.45, 0.12), { base: 62, span: 88, whine: 7.1, roll: [310, 760], rattle: 14, body: [[520, 0.02, 0.8], [1900, 0.015, 0.4]], air: 1.3 });
  k.hit(o, 0.05 + d, 0.42, 0.008, [[88, 0.1, 1], [190, 0.07, 0.6], [410, 0.04, 0.25]]);
  return o;
});
def('autodoor_close', 1.75, -26, (k) => {
  const o = k.buf(), d = 1.42;
  k.hit(o, 0.004, 0.2, 0.001, [[330, 0.03, 0.6], [1150, 0.02, 0.4]]);
  slide(k, o, 0.02, d, glide(d, 0.4, 0.5, 0.2), { base: 58, span: 76, whine: 7.1, roll: [290, 700], rattle: 12, body: [[520, 0.02, 0.8], [1900, 0.015, 0.4]], air: 1.2 });
  const t = 0.02 + d; // 유리 두 장이 고무를 사이에 두고 만난다
  k.hit(o, t, 0.75, 0.01, [[76, 0.12, 1.2], [152, 0.1, 0.8], [287, 0.06, 0.4]]);
  k.hit(o, t + 0.004, 0.08, 0.0012, [[1380, 0.12, 0.5], [2170, 0.09, 0.35]]);
  k.puff(o, t - 0.03, 0.14, 0.06, 'lp', 900, 0.7);
  return o;
});
const STALL = [[164, 0.08, 1], [271, 0.09, 0.9], [433, 0.07, 0.6], [702, 0.05, 0.4], [1180, 0.03, 0.25]];
def('stall_latch', 0.4, -23, (k) => {
  const o = k.buf(), L = k.rnd(0.07, 0.11);
  k.puff(o, 0.004, L, 0.13, 'bp', (t) => 2600 + 1500 * (t / L), 2.2, [[0, 0], [0.02, 0.8], [L * 0.9, 1], [L, 0]]);
  k.scatter(0.004, L, 160, (t) => k.hit(o, t, 0.12 * k.r(), 0.0002, [[3100, 0.012, 1], [4700, 0.01, 0.6]]));
  k.hit(o, L, 0.6, 0.0004, LATCH, { grit: 0.3 }); k.hit(o, L + 0.002, 0.45, 0.0015, STALL);
  k.hit(o, L + 0.045, 0.14, 0.0005, LATCH);
  return o;
}, { v: 3 });
def('stall_open', 0.95, -25, (k) => {
  const o = k.buf(), L = 0.08;
  k.puff(o, 0.004, L, 0.1, 'bp', (t) => 4000 - 1300 * (t / L), 2.2, [[0, 0], [0.01, 1], [L, 0]]);
  k.hit(o, L, 0.45, 0.0004, LATCH); k.hit(o, L + 0.002, 0.35, 0.0015, STALL);
  k.creak(o, 0.17, k.rnd(0.32, 0.46), k.rnd(210, 260), k.rnd(290, 380), 0.05, [[1240, 0.012, 1], [2480, 0.01, 0.7], [3900, 0.006, 0.35]], 0.06); // 얇은 경첩
  k.puff(o, 0.15, 0.5, 0.02, 'lp', 700, 0.7, undefined, 'pink');
  k.hit(o, 0.62, 0.22, 0.004, STALL); k.hit(o, 0.7, 0.08, 0.004, STALL);
  return o;
});

/* ---- 승강기 ---- */
const PLASTIC = [[520, 0.02, 0.4], [1180, 0.022, 0.6], [2360, 0.016, 0.5], [4150, 0.01, 0.35]];
function press(k, o, t, g = 1, gap = k.rnd(0.075, 0.11)) { // 누르고 떼는 두 번의 딸깍
  k.hit(o, t, 0.8 * g, 0.0004, PLASTIC, { grit: 0.3 }); k.hit(o, t, 0.45 * g, 0.003, [[185, 0.03, 1]]);
  k.hit(o, t + gap, 0.42 * g, 0.0003, PLASTIC.map(([f, d, a]) => [f * 1.16, d, a]), { grit: 0.3 });
}
def('elevator_call', 0.5, -24, (k) => {
  const o = k.buf(); press(k, o, 0.004);
  k.hit(o, 0.028, 0.16, 0.0004, [[2900, 0.02, 1], [5200, 0.012, 0.5]]); // 안쪽 릴레이
  k.tone(o, 0.03, 0.3, 988, [[0, 0], [0.012, 0.09], [0.1, 0.07], [0.3, 0]], [[1, 1], [2, 0.18], [3, 0.07]]);
  return o;
}, { v: 3, j: 0.008 });
def('elevator_button', 0.34, -25, (k) => {
  const o = k.buf(); press(k, o, 0.004, 1, 0.09);
  k.tone(o, 0.012, 0.16, 1319, [[0, 0], [0.006, 0.1], [0.06, 0.07], [0.16, 0]], [[1, 1], [2, 0.14], [3, 0.05]]);
  return o;
}, { v: 3, j: 0.008 });
// 금속 막대 차임. 살짝 어긋난 두 울림이 맥놀이를 만든다.
function chime(k, o, t, f, g, d) {
  k.hit(o, t, g, 0.0006, [[f, d, 1], [f * 1.0019, d * 0.85, 0.55], [f * 2.002, d * 0.5, 0.26], [f * 2.756, d * 0.38, 0.34], [f * 5.404, d * 0.14, 0.2]], { fj: 0, dj: 0.04 });
  k.hit(o, t, g * 0.16, 0.0005, [[f * 0.5, 0.12, 0.5], [3300, 0.012, 0.5]]); // 망치 닿는 소리
}
def('elevator_ding_up', 2.6, -21, (k) => { const o = k.buf(); chime(k, o, 0.004, mtof(79), 0.5, 1.5); chime(k, o, 0.36, mtof(84), 0.5, 2.1); return o; }, { v: 1, j: 0.001 });
def('elevator_ding_down', 2.7, -21, (k) => { const o = k.buf(); chime(k, o, 0.004, mtof(84), 0.5, 1.4); chime(k, o, 0.4, mtof(77), 0.55, 2.2); return o; }, { v: 1, j: 0.001 });
const CAR = [[98, 0.11, 0.5], [163, 0.13, 0.7], [287, 0.12, 0.65], [476, 0.1, 0.5], [815, 0.07, 0.38], [1390, 0.045, 0.26], [2300, 0.025, 0.15]];
const RELAY = [[340, 0.03, 0.5], [780, 0.03, 0.6], [1640, 0.025, 0.5], [3100, 0.015, 0.35]];
function carDoor(k, open) {
  const o = k.buf(), d = open ? 2.05 : 2.35, t0 = open ? 0.14 : 0.08;
  k.hit(o, 0.004, 0.5, 0.0006, RELAY, { grit: 0.3 });
  if (open) { k.hit(o, 0.07, 0.75, 0.002, CAR, { grit: 0.3 }); k.hit(o, 0.085, 0.3, 0.0005, LATCH); } // 잠금이 풀린다
  const v = open ? glide(d, 0.5, 0.75, 0.22) : glide(d, 0.55, 0.85, 0.35);
  slide(k, o, t0, d, v, { base: 41, span: 74, whine: 11.3, roll: [165, 430, 1050], rattle: 26, body: [[196, 0.05, 0.8], [412, 0.05, 0.6], [1050, 0.03, 0.25], [2300, 0.02, 0.12]], air: 0.7 });
  let pos = 0; // 레일 이음매를 지날 때마다 덜컹
  for (let t = 0, nx = 0.17; t < d; t += 0.004) { pos += v(t) * 0.004; if (pos > nx) { nx += k.rnd(0.24, 0.32); k.hit(o, t0 + t, 0.22 * v(t), 0.003, CAR); k.hit(o, t0 + t + 0.035, 0.14 * v(t), 0.003, CAR); } }
  k.puff(o, t0, d, 0.012, 'bp', 3300, 2, (t) => v(t) * (0.6 + 0.4 * Math.sin(TAU * 2.3 * t))); // 문턱 마찰
  const e = t0 + d;
  if (open) { k.hit(o, e, 0.7, 0.006, CAR); k.hit(o, e + 0.07, 0.18, 0.005, CAR); }
  else { // 두 짝이 만나고 잠긴다
    k.hit(o, e, 1.25, 0.005, CAR, { grit: 0.3 }); k.puff(o, e - 0.02, 0.16, 0.08, 'lp', 500, 0.7, [[0, 0], [0.02, 1], [0.16, 0]]);
    k.hit(o, e + 0.09, 0.4, 0.0006, LATCH); k.hit(o, e + 0.13, 0.55, 0.0007, RELAY, { grit: 0.3 });
  }
  return o;
}
def('elevator_door_open', 2.75, -23, (k) => carDoor(k, true));
def('elevator_door_close', 2.95, -23, (k) => carDoor(k, false));
const HUM = [[1, 0.35], [2, 0.7], [3, 0.6], [4, 0.85], [6, 0.55], [8, 0.4], [12, 0.2], [19, 0.1]];
function carRun(k, o, d, v, g = 0.1) {
  k.tone(o, 0, d, (t) => 14 + 46 * v(t), (t) => g * v(t) ** 0.6, HUM);
  k.tone(o, 0, d, (t) => 180 + 560 * v(t), (t) => g * 0.3 * v(t) ** 0.5 * (1 - 0.5 * v(t)), [[1, 1], [2.01, 0.4]]); // 인버터
  const x = k.pink(d); k.svf(x, 'lp', (t) => 120 + 380 * v(t), 0.8); k.norm(x, g * 1.1); k.mul(x, v); k.add(o, x);
}
def('elevator_start', 2.4, -25, (k) => {
  const o = k.buf(), v = (t) => smooth((t - 0.22) / 1.7) * smooth((2.4 - t) / 0.45);
  k.hit(o, 0.004, 0.45, 0.0007, RELAY); k.hit(o, 0.12, 1.1, 0.004, CAR, { grit: 0.3 }); k.hit(o, 0.17, 0.35, 0.002, CAR); // 브레이크 해제
  carRun(k, o, 2.4, v);
  k.creak(o, 0.35, 0.4, 34, 52, 0.07, [[236, 0.05, 1], [540, 0.03, 0.6]]); // 로프가 당겨진다
  k.scatter(0.6, 2.1, 9, (t) => k.hit(o, t, 0.07 * k.r(), 0.0008, [[620, 0.04, 1], [1480, 0.03, 0.5]]));
  return o;
});
def('elevator_stop', 2.3, -25, (k) => {
  const o = k.buf(), v = (t) => smooth(t / 0.3) * (1 - smooth(t / 1.55)) * 1.15;
  carRun(k, o, 1.7, (t) => Math.max(0, v(t)), 0.13);
  k.hit(o, 1.56, 1.1, 0.005, CAR, { grit: 0.3 }); k.hit(o, 1.61, 0.45, 0.0007, RELAY); // 브레이크
  k.hit(o, 1.76, 0.3, 0.007, CAR); k.hit(o, 1.92, 0.12, 0.007, CAR); // 살짝 출렁
  k.creak(o, 1.6, 0.22, 48, 30, 0.05, [[262, 0.05, 1], [610, 0.03, 0.5]]);
  return o;
});
const BUZZ = [[1, 1], [3, 0.33], [5, 0.2], [7, 0.13], [9, 0.08], [2, 0.12]];
def('elevator_denied', 0.62, -25, (k) => {
  const o = k.buf();
  for (const t of [0.012, 0.24]) k.tone(o, t, 0.17, 311, [[0, 0], [0.008, 0.2], [0.13, 0.18], [0.17, 0]], BUZZ);
  k.speaker(o, 260, 3600, 1100); k.hit(o, 0.003, 0.3, 0.0004, PLASTIC);
  return o;
}, { v: 1, j: 0.004 });

/* ---- 출입증 ---- */
const PIEZO = [[1, 1], [2, 0.22], [3, 0.3], [5, 0.08]];
def('badge_ok', 0.62, -25, (k) => {
  const o = k.buf();
  k.tone(o, 0.03, 0.075, 1760, [[0, 0], [0.004, 0.25], [0.06, 0.23], [0.075, 0]], PIEZO);
  k.tone(o, 0.115, 0.13, 2349, [[0, 0], [0.004, 0.25], [0.1, 0.22], [0.13, 0]], PIEZO);
  k.speaker(o, 600, 7500, 2400);
  k.hit(o, 0.003, 0.35, 0.001, PLASTIC); // 카드가 닿는 소리
  k.hit(o, 0.27, 0.65, 0.0006, RELAY); k.hit(o, 0.29, 0.55, 0.002, [[150, 0.06, 1], [320, 0.05, 0.6]]); k.hit(o, 0.33, 0.3, 0.0005, LATCH); // 자석 잠금 풀림
  return o;
}, { j: 0.004 });
def('badge_denied', 0.66, -25, (k) => {
  const o = k.buf();
  for (let i = 0; i < 3; i++) k.tone(o, 0.03 + i * 0.165, 0.11, 587 - i * 8, [[0, 0], [0.004, 0.25], [0.09, 0.22], [0.11, 0]], BUZZ);
  k.speaker(o, 450, 5000, 1900); k.hit(o, 0.003, 0.35, 0.001, PLASTIC);
  return o;
}, { v: 1, j: 0.004 });

/* ---- 화장실 ---- */
def('toilet_flush', 6.2, -20, (k) => {
  const o = k.buf(), r = E([[0.12, 0], [0.42, 1], [1.8, 0.95], [3.0, 0.42], [4.2, 0.12], [6.1, 0]]);
  k.hit(o, 0.01, 0.5, 0.002, [[240, 0.05, 1], [610, 0.04, 0.6], [1500, 0.02, 0.4]]); k.hit(o, 0.16, 0.25, 0.002, [[280, 0.05, 1], [720, 0.03, 0.6]]); // 레버
  const a = k.pink(); k.svf(a, 'bp', (t) => 520 + 420 * Math.sin(t * 1.7) * Math.exp(-t * 0.4) + 160 * Math.sin(t * 9.1), 0.7); k.norm(a, 0.2); k.add(o, k.mul(a, r));
  const b = k.white(); k.svf(b, 'bp', (t) => 1500 + 900 * smooth((t - 0.2) / 0.7) - 700 * smooth((t - 2) / 1.6), 0.6); k.norm(b, 0.13); k.add(o, k.mul(b, r));
  k.bubbles(o, 0.25, 3.6, (t) => 190 * r(t), 260, 1900, (t) => 0.13 * r(t));
  // 물이 빨려 들어가는 꾸르륵
  const g = k.pink(); k.svf(g, 'bp', (t) => 210 + 90 * Math.sin(TAU * (5 + t * 2.2) * t * 0.5) + 130 * smooth((t - 2.2) / 1.4), 5); k.norm(g, 0.3);
  k.add(o, k.mul(g, (t) => E([[1.7, 0], [2.4, 1], [3.3, 0.9], [3.9, 0]])(t) * (0.55 + 0.45 * Math.sin(TAU * (6 + 1.5 * t) * t))));
  k.bubbles(o, 2.4, 4.3, (t) => 46 * (1 - smooth((t - 3.2) / 1.1)), 130, 480, 0.32);
  // 물탱크 다시 차는 소리
  const h = k.white(); k.svf(h, 'bp', (t) => 2300 + 500 * smooth((t - 3) / 3), 1.4); k.norm(h, 0.028); k.add(o, k.mul(h, [[1.5, 0], [3, 1], [5.2, 0.9], [6.15, 0]]));
  return o;
});
def('faucet', 2.9, -26, (k) => {
  const o = k.buf(), e = E([[0.05, 0], [0.22, 1], [2.05, 0.95], [2.3, 0]]);
  k.creak(o, 0.01, 0.1, 160, 220, 0.03, [[1900, 0.01, 1], [3300, 0.008, 0.6]], 0.1);
  k.puff(o, 0, 2.9, 0.09, 'bp', 2500, 0.45, e); // 물줄기
  k.puff(o, 0, 2.9, 0.06, 'bp', (t) => 620 + 90 * Math.sin(5.3 * t) + 60 * Math.sin(13 * t), 2.6, e, 'pink'); // 세면대 울림
  k.bubbles(o, 0.1, 2.25, (t) => 420 * e(t), 700, 5200, 0.07); k.bubbles(o, 0.1, 2.3, (t) => 45 * e(t), 330, 900, 0.12);
  for (const t of [2.42, 2.63, 2.8]) k.bubbles(o, t, t + 0.02, 160, 900, 1700, 0.13); // 똑, 똑
  return o;
});
def('hand_dryer', 3.6, -18, (k) => {
  const o = k.buf(), v = E([[0.02, 0], [0.75, 1], [2.7, 1], [3.55, 0]]), up = (t) => (t < 2.7 ? 1 - Math.exp(-t * 5) : Math.exp(-(t - 2.7) * 2.2));
  k.hit(o, 0.004, 0.3, 0.0006, RELAY);
  const m = k.saw(3.6, (t) => 70 + 360 * up(t), (t) => 0.1 * v(t)); k.bq(m, 'bp', 1150, 0.6); k.add(o, m, 0, 1.4);
  k.tone(o, 0, 3.6, (t) => 70 + 360 * up(t), (t) => 0.035 * v(t), [[1, 1], [2, 0.7], [7, 0.5], [9, 0.3], [14, 0.16]]);
  const a = k.white(); k.svf(a, 'lp', (t) => 500 + 5200 * v(t), 0.7); k.bq(a, 'hp', 260, 0.7); k.bq(a, 'pk', 820, 2.5, 8); k.bq(a, 'pk', 1750, 3, 7); k.bq(a, 'pk', 3100, 3, 4);
  k.norm(a, 0.2); k.mul(a, (t) => v(t) ** 1.5 * (1 + 0.1 * Math.sin(TAU * 11 * t))); k.add(o, a);
  return o;
});

/* ---- 카페, 편의점 ---- */
def('coffee_grind', 2.8, -21, (k) => {
  const o = k.buf(), v = E([[0.02, 0], [0.16, 1], [2.3, 1], [2.75, 0]]), load = E([[0.1, 0], [0.25, 1], [1.5, 0.9], [2.2, 0.08], [2.75, 0]]);
  const f = (t) => (96 + 34 * (1 - load(t))) * (0.25 + 0.75 * v(t));
  k.hit(o, 0.004, 0.4, 0.0006, RELAY);
  const m = k.saw(2.8, (t) => f(t) * 1.0 + 2 * Math.sin(40 * t), (t) => 0.22 * v(t)); k.bq(m, 'bp', 620, 0.5); k.add(o, m);
  k.tone(o, 0, 2.8, f, (t) => 0.05 * v(t), [[1, 1], [2, 0.9], [4, 0.6], [11, 0.4], [22, 0.2]]);
  k.puff(o, 0, 2.8, 0.05, 'bp', 1900, 0.6, (t) => v(t) * (0.4 + 0.6 * load(t)));
  k.scatter(0.08, 2.6, (t) => 420 * load(t) + 6 * v(t), (t) => k.hit(o, t, 0.5 * k.r() ** 2.5, 0.0004, [[k.rnd(600, 1500), 0.008, 1], [k.rnd(1700, 3800), 0.006, 0.8]])); // 원두 부서지는 소리
  return o;
});
def('coffee_pour', 2.7, -27, (k) => {
  const o = k.buf(), e = E([[0.02, 0], [0.2, 1], [2.0, 0.85], [2.35, 0]]), fill = (t) => 520 * 2.3 ** clamp(t / 2.3, 0, 1); // 찰수록 소리가 높아진다
  const a = k.white(); k.svf(a, 'bp', fill, 3.2); k.norm(a, 0.09); k.add(o, k.mul(a, (t) => e(t) * (0.8 + 0.2 * Math.sin(31 * t + Math.sin(17 * t)))));
  k.puff(o, 0, 2.7, 0.025, 'bp', 4200, 0.6, e);
  for (let i = 0; i < 23; i++) { const t = 0.05 + i * 0.1; k.bubbles(o, t, t + 0.1, 130 * e(t), fill(t) * 0.7, fill(t) * 2.4, 0.12); }
  k.bubbles(o, 2.3, 2.6, 14, 1000, 1900, 0.12);
  return o;
});
const CUP = [[1870, 0.16, 0.8], [2960, 0.13, 0.55], [4420, 0.1, 0.5], [6350, 0.06, 0.3], [8900, 0.03, 0.15]];
def('cup', 0.55, -25, (k) => {
  const o = k.buf(); let t = 0.004, g = 0.8, dt = k.rnd(0.055, 0.08);
  k.hit(o, t, 0.6, 0.002, [[330, 0.04, 1], [720, 0.03, 0.6]]); // 받침 밑 탁자
  for (let i = 0; i < 4; i++) { k.hit(o, t, g, 0.0003, CUP, { fj: 0.01 }); k.hit(o, t, g * 0.4, 0.0004, CUP.map(([f, d, a]) => [f * 1.31, d * 0.6, a]), { fj: 0.01 }); t += dt; dt *= 0.62; g *= 0.42; }
  return o;
}, { v: 4, j: 0.06 });
def('fridge_open', 1.0, -25, (k) => {
  const o = k.buf();
  k.hit(o, 0.05, 0.3, 0.005, [[110, 0.05, 0.7], [190, 0.05, 0.8], [420, 0.03, 0.4]]);
  k.puff(o, 0.004, 0.09, 0.07, 'bp', (t) => 500 + 9000 * t, 1.2, [[0, 0], [0.05, 0.7], [0.07, 1], [0.09, 0]]); // 자석 패킹이 쩍
  k.puff(o, 0.05, 0.3, 0.06, 'bp', 1500, 0.6, [[0, 0], [0.02, 1], [0.3, 0]]);
  k.scatter(0.15, 0.75, 16, (t, u) => k.hit(o, t, 0.2 * k.r() * (1 - u), 0.0004, [[k.rnd(2100, 2700), 0.07, 1], [k.rnd(3900, 5100), 0.05, 0.6], [980, 0.03, 0.4]])); // 병 부딪힘
  k.puff(o, 0.1, 0.85, 0.022, 'lp', 420, 0.7, undefined, 'pink');
  return o;
});
def('register_beep', 0.4, -24, (k) => {
  const o = k.buf();
  k.tone(o, 0.012, 0.12, (t) => 1975 - 30 * Math.exp(-t * 90), [[0, 0], [0.003, 0.3], [0.1, 0.27], [0.12, 0]], PIEZO);
  k.speaker(o, 700, 7000, 2100);
  k.hit(o, 0.003, 0.3, 0.0006, PLASTIC); k.hit(o, 0.17, 0.16, 0.0008, PLASTIC); // 스캐너를 들었다 놓는다
  k.puff(o, 0.13, 0.2, 0.012, 'bp', 3200, 0.8);
  return o;
}, { j: 0.004 });
def('plastic_rustle', 0.85, -27, (k) => {
  const o = k.buf(), c = [0, 0, 0, 0].map(() => [k.rnd(0.03, 0.68), k.rnd(0.04, 0.12), k.rnd(0.4, 1)]);
  const e = (t) => c.reduce((s, [a, w, g]) => s + g * Math.exp(-(((t - a) / w) ** 2)), 0.06) * smooth((0.83 - t) / 0.1);
  k.scatter(0.003, 0.82, (t) => 1100 * e(t), (t) => { const p = k.r() ** 5; k.hit(o, t, (0.06 + 0.9 * p) * Math.min(1, e(t) + 0.2), 0.00015, [[k.rnd(1900, 4200), k.rnd(0.003, 0.012), 1], [k.rnd(4500, 9800), k.rnd(0.002, 0.007), 1]]); });
  k.puff(o, 0.003, 0.82, 0.02, 'hp', 3600, 0.6, e);
  return o;
}, { v: 3, j: 0.05 });

/* ---- 먹고 마시고 손으로 하는 것 ---- */
def('sip', 0.95, -28, (k) => {
  const o = k.buf(), g = [[0.36, k.rnd(150, 190)], [0.6, k.rnd(140, 175)]];
  k.puff(o, 0.02, 0.26, 0.05, 'bp', (t) => 1500 + 1500 * (t / 0.26), 1.6, (t) => Math.sin(Math.PI * clamp(t / 0.26, 0, 1)) * (0.6 + 0.4 * Math.sin(TAU * 34 * t)));
  for (const [t, f] of g) { k.tone(o, t, 0.1, (u) => f + 130 * smooth(u / 0.08), [[0, 0], [0.015, 0.2], [0.1, 0]], [[1, 1], [2, 0.3]]); k.hit(o, t + 0.01, 0.12, 0.003, [[420, 0.018, 1], [860, 0.01, 0.4]]); }
  k.puff(o, 0.76, 0.16, 0.012, 'bp', 1100, 0.6, [[0, 0], [0.04, 1], [0.16, 0]]); return o;
}, { v: 3, j: 0.06 });
def('bite', 0.8, -26, (k) => {
  const o = k.buf(); for (const [t, g] of [[0.03, 1], [0.27, 0.5], [0.47, 0.42], [0.65, 0.3]]) { k.puff(o, t, 0.075, 0.12 * g, 'bp', k.rnd(1300, 2100), 0.8, [[0, 0], [0.008, 1], [0.075, 0]]); k.scatter(t, t + 0.06, 240, (u) => k.hit(o, u, 0.24 * g * k.r() ** 2, 0.0004, [[k.rnd(1200, 3400), 0.004, 1]])); k.hit(o, t, 0.12 * g, 0.004, [[230, 0.02, 1]]); } return o;
}, { v: 3, j: 0.07 });
def('clap', 0.5, -22, (k) => { const o = k.buf(); k.puff(o, 0.01, 0.16, 0.34, 'bp', 1250, 0.7, [[0, 0], [0.002, 1], [0.02, 0.4], [0.16, 0]]); k.hit(o, 0.01, 0.5, 0.001, [[880, 0.012, 1], [1500, 0.008, 0.7], [2600, 0.005, 0.4]]); return o; }, { v: 3, j: 0.05 });
def('clink', 1.1, -25, (k) => { const o = k.buf(), f = k.rnd(2050, 2400); for (const [t, g] of [[0.01, 1], [0.05, 0.35]]) k.hit(o, t, 0.4 * g, 0.0003, [[f, 0.3, 1], [f * 2.32, 0.17, 0.6], [f * 3.9, 0.08, 0.4], [f * 1.02, 0.26, 0.5]]); return o; }, { v: 2, j: 0.03 });
def('can_drop', 1.5, -23, (k) => { const o = k.buf(), C = [[310, 0.05, 1], [690, 0.04, 0.8], [1480, 0.03, 0.6], [2900, 0.02, 0.3]]; k.hit(o, 0.02, 0.25, 0.002, [[1800, 0.01, 1], [3200, 0.006, 0.5]]); for (const [t, g] of [[0.42, 0.5], [0.62, 0.8], [0.78, 1], [0.92, 0.45], [1.02, 0.2]]) { k.hit(o, t, 0.6 * g, 0.0012, C); k.puff(o, t, 0.08, 0.05 * g, 'lp', 420, 0.7, [[0, 1], [0.08, 0]]); } return o; }, { v: 2, j: 0.04 });

def('pa_chime', 4.2, -22, (k) => { const o = k.buf(); [76, 72, 74, 67].forEach((n, i) => chime(k, o, 0.02 + i * 0.52, mtof(n), 0.42, 2.0)); return o; }, { v: 1, j: 0.001 });

/* ---- 사무실 ---- */
const DESK = [[121, 0.07, 0.6], [208, 0.075, 0.8], [342, 0.065, 0.7], [575, 0.045, 0.5], [1010, 0.026, 0.4], [1900, 0.014, 0.25]];
def('copier', 3.7, -25, (k) => {
  const o = k.buf();
  k.hit(o, 0.004, 0.5, 0.0006, RELAY); k.hit(o, 0.1, 0.5, 0.003, DESK);
  k.puff(o, 0, 3.7, 0.03, 'bp', 520, 0.6, [[0.05, 0], [0.5, 1], [3.1, 1], [3.65, 0]], 'pink'); // 팬
  const scan = (t) => (t < 1.15 ? 330 + 230 * smooth(t / 0.18) : 330 + 420 * smooth((t - 1.2) / 0.1)), sa = E([[0, 0], [0.12, 1], [1.05, 1], [1.17, 0.05], [1.3, 1], [1.62, 1], [1.72, 0]]);
  k.tone(o, 0.2, 1.75, scan, (t) => 0.045 * sa(t), [[1, 1], [2, 0.6], [3, 0.5], [5, 0.25], [7, 0.12]]); // 스캔 헤드 갔다가 돌아오기
  k.puff(o, 0.2, 1.75, 0.03, 'bp', (t) => scan(t) * 4, 1.5, sa);
  k.hit(o, 1.36, 0.3, 0.002, DESK); k.hit(o, 1.92, 0.4, 0.002, DESK);
  for (const t of [1.55, 2.45]) { // 종이가 끌려 들어가고 나온다
    k.hit(o, t, 0.4, 0.001, RELAY);
    k.tone(o, t, 0.75, 196, [[0, 0], [0.06, 0.05], [0.6, 0.05], [0.75, 0]], [[1, 1], [2, 0.8], [3, 0.6], [6, 0.35], [9, 0.2]]);
    k.puff(o, t + 0.05, 0.6, 0.075, 'bp', (u) => 1500 + 2600 * (u / 0.6), 0.9, (u) => Math.sin(Math.PI * clamp(u / 0.6, 0, 1)) * (0.7 + 0.3 * Math.sin(TAU * 24 * u)));
    k.puff(o, t + 0.62, 0.12, 0.09, 'bp', 2400, 0.6, [[0, 0], [0.01, 1], [0.12, 0]]); k.hit(o, t + 0.63, 0.3, 0.003, DESK);
  }
  return o;
});
function flutter(k, o, t0, d, g, f0, f1) {
  const w = k.rnd(28, 46);
  k.puff(o, t0, d, g, 'bp', (t) => lerp(f0, f1, Math.sin((Math.PI * t) / d) ** 2), 0.8, (t) => Math.sin(Math.PI * clamp(t / d, 0, 1)) ** 1.5 * (0.65 + 0.35 * Math.sin(TAU * w * t + 3 * Math.sin(20 * t))));
  k.scatter(t0, t0 + d, 160, (t, u) => k.hit(o, t, g * 3.2 * k.r() ** 3 * Math.sin(Math.PI * u), 0.0003, [[k.rnd(900, 2100), 0.006, 1], [k.rnd(2600, 6000), 0.004, 0.8]]));
}
def('paper', 0.55, -27, (k) => {
  const o = k.buf(), d = k.rnd(0.24, 0.32); flutter(k, o, 0.01, d, 0.1, 1700, 5200);
  k.puff(o, d + 0.02, 0.16, 0.05, 'bp', 2100, 0.6, [[0, 0], [0.012, 1], [0.16, 0]]); k.hit(o, d + 0.025, 0.12, 0.004, DESK);
  return o;
}, { v: 4, j: 0.06 });
def('stamp', 0.5, -21, (k) => {
  const o = k.buf();
  k.puff(o, 0.002, 0.07, 0.02, 'bp', 1500, 0.8);
  k.hit(o, 0.07, 1.2, 0.0035, DESK, { grit: 0.4 }); k.hit(o, 0.071, 0.35, 0.0006, [[880, 0.025, 1], [1720, 0.016, 0.6]]);
  k.puff(o, 0.07, 0.05, 0.12, 'lp', 900, 0.7, [[0, 0], [0.003, 1], [0.05, 0]]);
  k.scatter(0.1, 0.22, 30, (t, u) => k.hit(o, t, 0.08 * (1 - u), 0.001, [[1450, 0.01, 1], [2900, 0.008, 0.6]])); // 서랍 속 물건 떨림
  k.puff(o, 0.25, 0.05, 0.04, 'bp', (t) => 900 + 24000 * t, 2); k.hit(o, 0.29, 0.1, 0.0007, [[1300, 0.012, 1]]); // 쩍 떼기
  return o;
}, { v: 3 });
def('keyboard', 1.0, -28, (k) => {
  const o = k.buf(); let t = 0.006;
  while (t < 0.86) {
    const big = k.r() < 0.14, p = k.rnd(0.9, 1.12), g = k.rnd(0.55, 1) * (big ? 1.4 : 1);
    const body = [[(big ? 260 : 390) * p, 0.018, 0.7], [880 * p, 0.014, 0.6], [1900 * p, 0.012, 0.6], [3450 * p, 0.009, 0.45], [5600 * p, 0.006, 0.25]];
    k.hit(o, t, 0.16 * g, 0.0002, body.slice(2)); k.hit(o, t + 0.012, g, 0.0006, body, { grit: 0.5 }); k.hit(o, t + k.rnd(0.06, 0.085), 0.4 * g, 0.0004, body.map(([f, d, a]) => [f * 1.22, d, a]), { grit: 0.4 });
    t += k.r() < 0.18 ? k.rnd(0.18, 0.26) : k.rnd(0.075, 0.145);
  }
  return o;
}, { v: 4, j: 0.04 });
def('pen', 0.95, -30, (k) => {
  const o = k.buf(); let t = 0.004;
  while (t < 0.84) {
    const d = k.rnd(0.05, 0.14), f = k.rnd(2300, 3900), up = k.rnd(0.7, 1.35);
    k.hit(o, t, 0.16, 0.001, DESK.slice(2)); // 톡 닿고
    k.puff(o, t, d, k.rnd(0.05, 0.1), 'bp', (u) => f * lerp(1, up, u / d), 1.3, (u) => Math.sin(Math.PI * clamp(u / d, 0, 1)) ** 0.6);
    k.puff(o, t, d, 0.025, 'bp', 620, 1.4, (u) => Math.sin(Math.PI * clamp(u / d, 0, 1)));
    t += d + k.rnd(0.01, 0.06);
  }
  return o;
}, { v: 3, j: 0.05 });
def('chair', 0.95, -27, (k) => {
  const o = k.buf();
  k.creak(o, 0.02, k.rnd(0.18, 0.3), k.rnd(70, 110), k.rnd(120, 170), 0.09, [[520, 0.02, 1], [1130, 0.016, 0.8], [2350, 0.01, 0.4]], 0.1);
  k.puff(o, 0.18, 0.62, 0.05, 'bp', 340, 0.8, (t) => Math.sin(Math.PI * clamp(t / 0.62, 0, 1)) * (0.7 + 0.3 * Math.sin(TAU * 19 * t)), 'pink'); // 바퀴
  k.scatter(0.2, 0.75, 34, (t) => k.hit(o, t, 0.12 * k.r(), 0.0015, [[290, 0.03, 1], [760, 0.02, 0.6]]));
  k.hit(o, 0.05, 0.3, 0.006, [[110, 0.07, 1], [240, 0.05, 0.6]]); k.puff(o, 0.03, 0.3, 0.025, 'bp', 1700, 0.5);
  return o;
}, { v: 3, j: 0.05 });
def('sofa', 0.95, -26, (k) => {
  const o = k.buf();
  k.hit(o, 0.004, 0.8, 0.03, [[80, 0.1, 0.6], [135, 0.08, 0.6]]); k.puff(o, 0.002, 0.2, 0.13, 'lp', 420, 0.7, [[0, 0], [0.025, 1], [0.2, 0]]);
  k.puff(o, 0.06, 0.8, 0.04, 'bp', (t) => 1500 - 900 * smooth(t / 0.7), 0.7, [[0, 0], [0.12, 1], [0.8, 0]]); // 쿠션에서 바람이 빠진다
  k.creak(o, 0.1, 0.28, 48, 85, 0.05, [[310, 0.02, 1], [690, 0.016, 0.7], [1500, 0.01, 0.4]], 0.25); // 가죽
  return o;
}, { v: 3, j: 0.05 });
def('switch', 0.2, -25, (k) => {
  const o = k.buf(); k.puff(o, 0.002, 0.02, 0.02, 'bp', 2600, 1);
  k.hit(o, 0.016, 0.9, 0.0003, PLASTIC, { grit: 0.3 }); k.hit(o, 0.018, 0.5, 0.002, [[240, 0.035, 1], [470, 0.025, 0.7]]); k.hit(o, 0.03, 0.3, 0.0003, PLASTIC);
  return o;
}, { v: 3, j: 0.04 });
def('page', 0.46, -28, (k) => { // 책장 한 장 넘기기: 들리고, 휘고, 눕는다
  const o = k.buf(), d = k.rnd(0.2, 0.27); flutter(k, o, 0.012, d, 0.075, 1300, 4300); k.puff(o, 0.004, 0.05, 0.03, 'bp', 3600, 0.9, [[0, 0], [0.008, 1], [0.05, 0]]);
  k.puff(o, d + 0.03, 0.14, 0.05, 'bp', 1500, 0.6, [[0, 0], [0.014, 1], [0.14, 0]]); k.hit(o, d + 0.04, 0.14, 0.004, DESK); return o;
}, { v: 5, j: 0.06 });
def('cover', 0.62, -25, (k) => { // 단단한 표지를 열거나 덮기
  const o = k.buf(); k.creak(o, 0.01, k.rnd(0.1, 0.16), 90, 150, 0.03, [[620, 0.012, 1], [1400, 0.01, 0.6]], 0.2); flutter(k, o, 0.08, 0.2, 0.045, 1100, 3000);
  k.hit(o, 0.33, 0.6, 0.006, DESK, { grit: 0.3 }); k.puff(o, 0.325, 0.12, 0.08, 'lp', 1100, 0.7, [[0, 0], [0.01, 1], [0.12, 0]]); return o;
}, { v: 3, j: 0.05 });
def('book_out', 0.5, -26, (k) => { // 책장에서 빼기: 옆 책과 스치고 툭
  const o = k.buf(); k.puff(o, 0.004, 0.24, 0.07, 'bp', (t) => 900 + 5200 * t, 0.9, [[0, 0], [0.05, 1], [0.2, 0.5], [0.24, 0]]); k.hit(o, 0.25, 0.5, 0.004, DESK, { grit: 0.3 }); k.hit(o, 0.3, 0.22, 0.004, DESK); return o;
}, { v: 3, j: 0.06 });
def('book', 0.8, -24, (k) => {
  const o = k.buf(); flutter(k, o, 0.01, 0.2, 0.06, 1200, 3600); flutter(k, o, 0.17, 0.18, 0.05, 1500, 4200);
  k.hit(o, 0.44, 0.9, 0.006, DESK, { grit: 0.4 }); k.puff(o, 0.43, 0.16, 0.11, 'lp', 1300, 0.7, [[0, 0], [0.012, 1], [0.16, 0]]);
  return o;
}, { v: 3, j: 0.04 });

/* ---- 화면 소리 ---- */
const UI = { dry: true, j: 0.012 };
const wood = (k, o, t, m, g, d = 0.16) => { const f = mtof(m); k.hit(o, t, g, 0.0006, [[f, d, 1], [f * 3.93, d * 0.3, 0.28], [f * 9.2, d * 0.1, 0.1]], { fj: 0.001, dj: 0.05 }); }; // 마림바 막대
def('ui_click', 0.12, -29, (k) => { const o = k.buf(); wood(k, o, 0.002, 84, 0.6, 0.05); k.hit(o, 0.002, 0.3, 0.0004, PLASTIC); return o; }, { ...UI, v: 3 });
def('ui_open', 0.36, -28, (k) => { const o = k.buf(); k.puff(o, 0.002, 0.2, 0.03, 'bp', (t) => 900 + 7000 * t, 1); wood(k, o, 0.004, 74, 0.5, 0.18); wood(k, o, 0.07, 81, 0.5, 0.25); return o; }, UI);
def('ui_close', 0.34, -29, (k) => { const o = k.buf(); k.puff(o, 0.002, 0.18, 0.03, 'bp', (t) => 2300 - 7500 * t, 1); wood(k, o, 0.004, 81, 0.45, 0.14); wood(k, o, 0.07, 74, 0.5, 0.2); return o; }, UI);
def('success', 1.1, -25, (k) => { const o = k.buf(); [76, 80, 83, 88].forEach((m, i) => { wood(k, o, 0.004 + i * 0.085, m, 0.5, 0.35 + i * 0.08); chime(k, o, 0.004 + i * 0.085, mtof(m), 0.09, 0.8); }); return o; }, { ...UI, v: 1, j: 0.002 });
def('error', 0.5, -26, (k) => { const o = k.buf(); wood(k, o, 0.004, 63, 0.7, 0.16); wood(k, o, 0.13, 58, 0.8, 0.28); k.hit(o, 0.004, 0.3, 0.004, DESK); k.hit(o, 0.13, 0.35, 0.004, DESK); return o; }, { ...UI, v: 1, j: 0.004 });
def('chat_pop', 0.22, -27, (k) => {
  const o = k.buf(), a = k.rnd(380, 450);
  k.tone(o, 0.003, 0.11, (t) => a * (1 + 1.5 * smooth(t / 0.06)), [[0, 0], [0.004, 0.5], [0.05, 0.35], [0.11, 0]], [[1, 1], [2, 0.12]]); // 뽁
  k.hit(o, 0.003, 0.2, 0.0006, [[900, 0.012, 1], [2500, 0.006, 0.6]]); k.puff(o, 0.003, 0.03, 0.03, 'bp', 2200, 1);
  return o;
}, { v: 4, j: 0.05 });

/* ---- 공포 테마 / 방탈출 소리 ---- */
def('horror_heartbeat', 0.9, -18, (k) => {
  const o = k.buf();
  k.tone(o, 0.01, 0.22, (t) => 68 * Math.exp(-t * 4.5) + 34, [[0, 0], [0.018, 1], [0.09, 0.45], [0.22, 0]], [[1, 1], [2, 0.22]]);
  k.tone(o, 0.26, 0.24, (t) => 58 * Math.exp(-t * 5) + 30, [[0, 0], [0.018, 0.78], [0.09, 0.35], [0.24, 0]], [[1, 1], [2, 0.18]]);
  return o;
}, { dry: true, v: 2, j: 0.03 });
def('horror_flicker', 0.35, -24, (k) => {
  const o = k.buf();
  k.puff(o, 0.002, 0.08, 0.18, 'bp', 2800, 2.2, [[0, 0], [0.01, 1], [0.04, 0.2], [0.08, 0]]);
  k.puff(o, 0.12, 0.14, 0.14, 'bp', 4100, 3, [[0, 0], [0.015, 0.9], [0.07, 0.3], [0.14, 0]]);
  k.tone(o, 0.004, 0.3, () => 120, [[0, 0], [0.02, 0.22], [0.1, 0.04], [0.14, 0.25], [0.3, 0]], [[1, 1], [2, 0.6], [3, 0.35]]);
  return o;
}, { v: 3, j: 0.06 });
def('horror_stinger', 2.2, -16, (k) => {
  const o = k.buf();
  // 저음 불협화음(단2도 + 증4도) 충격음 + 금속성 잔향
  for (const [f, g] of [[55, 0.5], [58.27, 0.45], [77.78, 0.35], [233, 0.22], [247, 0.22]]) {
    k.tone(o, 0.005, 2.1, (t) => f * (1 - 0.018 * smooth(t / 1.8)), [[0, 0], [0.025, g], [0.55, g * 0.65], [2.1, 0]], [[1, 1], [2, 0.45], [3, 0.22]]);
  }
  k.puff(o, 0.004, 0.9, 0.22, 'bp', (t) => 1800 - 1200 * smooth(t / 0.8), 1.6, [[0, 0], [0.03, 1], [0.9, 0]]);
  return o;
}, { dry: true, v: 2, j: 0.02 });
def('horror_whisper', 1.4, -23, (k) => {
  const o = k.buf();
  k.puff(o, 0.02, 0.65, 0.24, 'bp', (t) => 1200 + 900 * Math.sin(t * 7), 4.5, [[0, 0], [0.15, 0.8], [0.45, 1], [0.65, 0]]);
  k.puff(o, 0.58, 0.72, 0.2, 'bp', (t) => 1600 - 650 * smooth(t / 0.7), 5.2, [[0, 0], [0.14, 0.9], [0.5, 0.5], [0.72, 0]]);
  return o;
}, { v: 3, j: 0.08 });
def('horror_unlock', 0.95, -21, (k) => {
  const o = k.buf();
  k.hit(o, 0.01, 0.9, 0.002, [[220, 0.08, 1], [540, 0.06, 0.7], [1180, 0.04, 0.5]], { grit: 0.35 });
  k.hit(o, 0.17, 0.8, 0.001, [[310, 0.12, 1], [760, 0.08, 0.6], [1640, 0.05, 0.4]]);
  chime(k, o, 0.28, mtof(69), 0.16, 0.65); chime(k, o, 0.44, mtof(72), 0.14, 0.5);
  return o;
}, { dry: true, v: 2, j: 0.02 });
def('horror_alarm', 1.5, -23, (k) => {
  const o = k.buf();
  k.tone(o, 0.02, 0.62, (t) => 420 + 60 * Math.sin(t * 6), [[0, 0], [0.06, 0.45], [0.45, 0.4], [0.62, 0]], [[1, 1], [2, 0.35], [3, 0.15]]);
  k.tone(o, 0.78, 0.65, (t) => 360 + 50 * Math.sin(t * 6), [[0, 0], [0.06, 0.4], [0.48, 0.35], [0.65, 0]], [[1, 1], [2, 0.3], [3, 0.12]]);
  return o;
}, { dry: true, v: 1, j: 0.01 });
def('horror_knock', 1.35, -19, (k) => {
  const o = k.buf();
  for (const [t, g] of [[0.04, 0.95], [0.42, 0.88], [0.84, 1.0]]) {
    k.hit(o, t, g, 0.004, [[95, 0.09, 1], [190, 0.06, 0.75], [340, 0.035, 0.4]], { grit: 0.28 });
    k.puff(o, t, 0.06, 0.12 * g, 'lp', 620, 0.8);
  }
  return o;
}, { v: 3, j: 0.05 });
def('horror_creak', 1.25, -22, (k) => {
  const o = k.buf();
  k.creak(o, 0.03, 0.95, 34, 68, 0.09, [[260, 0.04, 1], [590, 0.03, 0.8], [1220, 0.018, 0.45]], 0.35);
  return o;
}, { v: 3, j: 0.07 });
def('horror_scream', 1.9, -15, (k) => {
  const o = k.buf();
  // 날카로운 금속 마찰음 + 공포 비명 합성
  for (const [f, g] of [[490, 0.38], [520, 0.35], [988, 0.26], [1045, 0.22], [112, 0.42]]) {
    k.tone(o, 0.01, 1.75, (t) => f * (1 + 0.09 * Math.sin(t * 28) - 0.16 * smooth(t / 1.6)), [[0, 0], [0.04, g], [0.42, g * 0.8], [1.75, 0]], [[1, 1], [2, 0.55], [3, 0.32]]);
  }
  k.puff(o, 0.005, 1.2, 0.32, 'bp', (t) => 2400 - 1100 * smooth(t / 1.1), 1.9, [[0, 0], [0.03, 1], [0.6, 0.5], [1.2, 0]]);
  return o;
}, { dry: true, v: 2, j: 0.03 });
def('horror_static', 0.65, -20, (k) => {
  const o = k.buf();
  k.puff(o, 0.004, 0.58, 0.28, 'bp', (t) => 3200 + 1800 * Math.sin(t * 45), 0.7, [[0, 0], [0.02, 1], [0.4, 0.75], [0.58, 0]]);
  k.tone(o, 0.004, 0.56, () => 60, [[0, 0], [0.02, 0.25], [0.56, 0]], [[1, 1], [3, 0.4]]);
  return o;
}, { dry: true, v: 2, j: 0.05 });
def('horror_breath', 1.1, -21, (k) => {
  const o = k.buf();
  k.puff(o, 0.02, 0.92, 0.26, 'bp', (t) => 780 + 520 * Math.sin(t * 3.2), 2.4, [[0, 0], [0.22, 0.95], [0.65, 0.7], [0.92, 0]]);
  return o;
}, { v: 2, j: 0.06 });
def('horror_bell', 2.4, -20, (k) => {
  const o = k.buf();
  chime(k, o, 0.02, mtof(52), 0.38, 2.2);
  chime(k, o, 0.06, mtof(53), 0.24, 2.0); // 으스스한 반음 충돌 종소리
  return o;
}, { dry: true, v: 1, j: 0.01 });
def('horror_glass', 1.35, -16, (k) => {
  const o = k.buf();
  // 거울/유리 파열음 + 흩어지는 파편
  k.puff(o, 0.002, 0.16, 0.38, 'hp', 2200, 0.7, [[0, 0], [0.008, 1], [0.16, 0]]);
  k.scatter(0.01, 0.95, 22, (t, u) => {
    const f = k.rnd(2100, 6400);
    k.hit(o, t, 0.22 * (1 - u * 0.6), 0.0003, [[f, 0.045, 1], [f * 1.41, 0.025, 0.55], [f * 2.13, 0.012, 0.3]]);
  });
  k.tone(o, 0.005, 0.4, (t) => 140 * Math.exp(-t * 9), [[0, 0], [0.01, 0.5], [0.4, 0]], [[1, 1]]);
  return o;
}, { dry: true, v: 2, j: 0.04 });
def('horror_slam', 0.95, -14, (k) => {
  const o = k.buf();
  // 등 뒤에서 문이 쾅 닫히는 묵직한 저음 충격
  k.tone(o, 0.002, 0.48, (t) => 92 * Math.exp(-t * 7.5) + 28, [[0, 0], [0.008, 1], [0.14, 0.5], [0.48, 0]], [[1, 1], [2, 0.4]]);
  k.hit(o, 0.004, 1.0, 0.002, [[135, 0.12, 1], [290, 0.07, 0.65], [640, 0.035, 0.35]], { grit: 0.45 });
  k.puff(o, 0.003, 0.26, 0.32, 'lp', 900, 0.9, [[0, 0], [0.01, 1], [0.26, 0]]);
  return o;
}, { v: 2, j: 0.04 });
def('horror_hijack', 1.4, -16, (k) => {
  const o = k.buf();
  // 방송 전파 납치 고주파 삐— + 아날로그 치직
  k.tone(o, 0.01, 1.25, (t) => (t < 0.35 ? 1680 : 1240) + 45 * Math.sin(t * 62), [[0, 0], [0.02, 0.32], [0.95, 0.28], [1.25, 0]], [[1, 1], [2, 0.28]]);
  k.tone(o, 0.01, 1.25, () => 62, [[0, 0], [0.02, 0.45], [1.25, 0]], [[1, 1], [3, 0.45]]);
  k.puff(o, 0.005, 1.3, 0.36, 'bp', (t) => 2600 + 1600 * Math.sin(t * 38), 0.8, [[0, 0], [0.02, 1], [1.1, 0.6], [1.3, 0]]);
  return o;
}, { dry: true, v: 2, j: 0.03 });
def('horror_stomp', 0.42, -18, (k) => {
  const o = k.buf();
  // 잔류자의 무겁고 축축한 발소리 (3D 공간 음향)
  k.tone(o, 0.003, 0.22, (t) => 78 * Math.exp(-t * 9) + 32, [[0, 0], [0.012, 0.95], [0.22, 0]], [[1, 1], [2, 0.25]]);
  k.puff(o, 0.008, 0.14, 0.18, 'bp', 950, 1.4, [[0, 0], [0.02, 1], [0.14, 0]]);
  return o;
}, { v: 3, j: 0.06 });
def('horror_drip', 0.48, -22, (k) => {
  const o = k.buf();
  // 낡은 천장에서 울리는 물방울 낙수 소리
  const f = k.rnd(780, 1180);
  k.tone(o, 0.004, 0.09, (t) => f * (1 + 0.95 * smooth(t / 0.065)), [[0, 0], [0.006, 0.72], [0.045, 0.25], [0.09, 0]], [[1, 1], [2, 0.12]]);
  k.tone(o, 0.13, 0.12, (t) => f * 0.92 * (1 + 0.6 * smooth(t / 0.08)), [[0, 0], [0.008, 0.2], [0.12, 0]], [[1, 1]]);
  return o;
}, { v: 4, j: 0.08 });
def('horror_tinnitus', 3.6, -28, (k) => {
  const o = k.buf();
  // 숨 막히는 정적 속에서 스멀스멀 올라오는 가느다란 이명 + 58Hz 저주파 정전 험
  k.tone(o, 0, 3.6, 3920, [[0, 0], [0.9, 0.34], [2.4, 0.32], [3.6, 0]], [[1, 1], [1.0014, 0.45]]);
  k.tone(o, 0, 3.6, 58, [[0, 0], [0.7, 0.26], [2.6, 0.24], [3.6, 0]], [[1, 1], [2, 0.18]]);
  return o;
}, { dry: true, v: 2, j: 0.02 });
def('horror_echo_step', 0.42, -20, (k) => {
  const o = k.buf();
  // 걷다가 멈춘 직후 등 뒤 어둠에서 한 발짝 더 들리는 젖은 구두 발자국
  k.tone(o, 0.004, 0.14, (t) => 96 * Math.exp(-t * 14) + 38, [[0, 0], [0.008, 0.85], [0.14, 0]], [[1, 1], [2, 0.22]]);
  k.puff(o, 0.006, 0.1, 0.24, 'bp', 1450, 1.5, [[0, 0], [0.015, 0.9], [0.1, 0]]);
  k.tone(o, 0.09, 0.11, (t) => 84 * Math.exp(-t * 16) + 34, [[0, 0], [0.007, 0.55], [0.11, 0]], [[1, 1]]);
  return o;
}, { v: 3, j: 0.05 });

/* ---- 감정 표현 ---- */
function glint(k, o, t, m, g, d = 0.5) { const f = mtof(m); k.hit(o, t, g, 0.0004, [[f, d, 1], [f * 1.003, d * 0.8, 0.5], [f * 2.74, d * 0.4, 0.3], [f * 5.2, d * 0.15, 0.12]], { fj: 0.0008, dj: 0.1 }); }
def('emote_joy', 1.3, -24, (k) => {
  const o = k.buf(); [72, 76, 79, 84, 88].forEach((m, i) => { wood(k, o, 0.004 + i * 0.07, m, 0.6, 0.3); if (i > 1) glint(k, o, 0.01 + i * 0.07, m + 12, 0.12, 0.6); });
  k.scatter(0.38, 0.9, 16, (t, u) => glint(k, o, t, k.pick([96, 98, 100, 103, 105]), 0.09 * (1 - u), 0.35));
  return o;
});
// 입 모양이 바뀌는 "와" 소리
function wah(k, o, t, d, f, g, open) { const x = k.saw(d, (u) => f(u) * (1 + 0.012 * Math.sin(TAU * 5.6 * u) * smooth((u - 0.12) / 0.2)), [[0, 0], [0.04, 1], [d * 0.7, 0.8], [d, 0]]); k.svf(x, 'lp', (u) => 420 + 1500 * open(u), 2.2); k.bq(x, 'hp', 150, 0.7); k.add(o, x, t, g); }
def('emote_sad', 1.75, -25, (k) => {
  const o = k.buf(); // 뚜우- 뚜우우우
  [[0.005, 0.36, 57], [0.4, 0.36, 56], [0.8, 0.92, 55]].forEach(([t, d, m], i) => wah(k, o, t, d, (u) => mtof(m) * (1 - (i === 2 ? 0.1 * smooth((u - 0.25) / 0.65) : 0.01)), 0.3, (u) => Math.sin(Math.PI * clamp(u / d, 0, 1)) ** 1.3));
  return o;
}, { v: 1, j: 0.01 });
def('emote_angry', 1.05, -22, (k) => {
  const o = k.buf(); // 쿵쿵 발 구르고 김 뿜기
  for (const t of [0.004, 0.17]) { k.hit(o, t, 1, 0.004, [[88, 0.1, 0.8], [165, 0.09, 0.9], [330, 0.06, 0.6], [700, 0.03, 0.35]], { grit: 0.5 }); wah(k, o, t, 0.13, () => 98, 0.25, () => 0.25); }
  k.puff(o, 0.34, 0.62, 0.17, 'bp', (t) => 2600 + 2200 * smooth(t / 0.15) - 1400 * smooth((t - 0.2) / 0.4), 0.9, [[0, 0], [0.03, 1], [0.25, 0.7], [0.62, 0]]);
  wah(k, o, 0.33, 0.45, (u) => 104 - 24 * u, 0.22, (u) => 0.35 - 0.4 * u);
  return o;
});
def('emote_surprise', 0.8, -24, (k) => {
  const o = k.buf(); // 휘익 딱!
  k.tone(o, 0.004, 0.24, (t) => 480 * 4.2 ** smooth(t / 0.22), [[0, 0], [0.03, 0.22], [0.19, 0.3], [0.24, 0]], [[1, 1], [2, 0.1], [3, 0.04]]);
  k.puff(o, 0.004, 0.24, 0.05, 'bp', (t) => 480 * 4.2 ** smooth(t / 0.22), 6);
  k.hit(o, 0.26, 0.9, 0.0007, [[1090, 0.05, 1], [1610, 0.04, 0.7], [2900, 0.02, 0.35]]); glint(k, o, 0.27, 91, 0.3, 0.5); glint(k, o, 0.27, 98, 0.2, 0.5);
  return o;
});
def('emote_shy', 1.3, -27, (k) => {
  const o = k.buf(); [[0.004, 83], [0.13, 80], [0.26, 85], [0.52, 88]].forEach(([t, m], i) => { glint(k, o, t, m, 0.32 - i * 0.03, 0.75); wood(k, o, t, m - 12, 0.12, 0.2); });
  k.puff(o, 0.2, 0.6, 0.012, 'bp', (t) => 1500 + 1800 * t, 1.4); // 후끈
  return o;
}, { v: 1 });
def('emote_sleep', 2.9, -27, (k) => {
  const o = k.buf(); // 드르렁... 푸우
  const a = k.saw(1.15, (t) => 52 + 9 * Math.sin(3 * t), [[0, 0], [0.5, 1], [1.0, 0.7], [1.15, 0]], 0.2); k.bq(a, 'bp', 480, 1.2); k.add(o, a, 0.02, 0.35);
  k.puff(o, 0.02, 1.15, 0.1, 'bp', (t) => 480 + 420 * smooth(t), 1.5, (t) => E([[0, 0], [0.6, 1], [1.15, 0]])(t) * (0.5 + 0.5 * Math.max(0, Math.sin(TAU * 26 * t))));
  k.puff(o, 1.45, 1.3, 0.06, 'bp', (t) => 1500 - 700 * smooth(t / 1.2), 1.6, [[0, 0], [0.12, 1], [1.3, 0]]);
  k.tone(o, 1.5, 1.1, (t) => 1180 - 420 * smooth(t / 1.0) + 14 * Math.sin(34 * t), [[0, 0], [0.2, 0.05], [0.7, 0.035], [1.1, 0]], [[1, 1], [2, 0.06]]);
  return o;
});
const KICK = (k, o, t, g) => { k.tone(o, t, 0.22, (u) => 52 + 170 * Math.exp(-u * 26), [[0, 0], [0.002, 0.9 * g], [0.22, 0]]); k.hit(o, t, 0.2 * g, 0.0008, [[1700, 0.008, 1]]); };
const HAT = (k, o, t, g, d = 0.05) => k.puff(o, t, d, g, 'hp', 7200, 0.9, [[0, 0], [0.001, 1], [d, 0]]);
const SNR = (k, o, t, g) => { k.hit(o, t, 0.5 * g, 0.001, [[188, 0.09, 1], [331, 0.06, 0.6]]); k.puff(o, t, 0.16, 0.22 * g, 'bp', 3000, 0.5, [[0, 0], [0.001, 1], [0.16, 0]]); };
def('emote_dance', 2.05, -21, (k) => {
  const o = k.buf(), s = 0.121; // 120 박자쯤의 한 마디
  [0, 3, 8, 10].forEach((i) => KICK(k, o, 0.004 + i * s, 0.8)); [4, 12].forEach((i) => SNR(k, o, 0.004 + i * s, 0.8));
  for (let i = 0; i < 16; i += i % 4 === 2 ? 1 : 2) HAT(k, o, 0.004 + i * s, i % 4 === 2 ? 0.2 : 0.14, i % 4 === 2 ? 0.09 : 0.04);
  [[0, 45], [3, 45], [6, 48], [8, 50], [11, 50], [14, 43]].forEach(([i, m]) => { const x = k.saw(0.2, mtof(m), [[0, 0], [0.005, 1], [0.12, 0.6], [0.2, 0]], 0.5); k.svf(x, 'lp', (t) => 250 + 1100 * Math.exp(-t * 18), 1.6); k.add(o, x, 0.004 + i * s, 0.32); });
  [[0, [69, 72, 76]], [6, [69, 74, 77]], [10, [71, 74, 79]]].forEach(([i, c]) => c.forEach((m) => wood(k, o, 0.004 + i * s, m, 0.18, 0.22)));
  return o;
}, { v: 1, j: 0.004 });
def('emote_wave', 0.75, -26, (k) => {
  const o = k.buf();
  for (const t of [0.004, 0.2]) k.puff(o, t, 0.18, 0.045, 'bp', (u) => 900 + 1600 * Math.sin((Math.PI * u) / 0.18), 1.1);
  wood(k, o, 0.02, 79, 0.45, 0.25); wood(k, o, 0.2, 76, 0.4, 0.2); wood(k, o, 0.31, 84, 0.45, 0.32); glint(k, o, 0.31, 96, 0.06, 0.4);
  return o;
});

// 몸짓: 손뼉 여러 번, 만세
def('emote_clap', 1.5, -23, (k) => {
  const o = k.buf();
  [0.004, 0.2, 0.39, 0.57, 0.77, 0.96, 1.15].forEach((t, i) => { const g = i % 2 ? 0.75 : 1; k.puff(o, t, 0.13, 0.3 * g, 'bp', 1250 + (i % 3) * 130, 0.7, [[0, 0], [0.002, 1], [0.02, 0.35], [0.13, 0]]); k.hit(o, t, 0.4 * g, 0.001, [[880 + i * 17, 0.012, 1], [1500, 0.008, 0.6]]); });
  return o;
}, { v: 2, j: 0.01 });
def('emote_cheer', 1.2, -24, (k) => {
  const o = k.buf();
  [[0, 67], [0.12, 72], [0.24, 76], [0.36, 79], [0.52, 84]].forEach(([t, m]) => { wood(k, o, 0.004 + t, m, 0.5, 0.3); }); glint(k, o, 0.5, 96, 0.08, 0.5); k.puff(o, 0.36, 0.5, 0.05, 'bp', 2400, 0.6);
  return o;
});

/* ---- 그 밖 ---- */
def('camera_shutter', 0.16, -24, (k) => {
  const o = k.buf();
  // 스마트폰 셔터: 가볍고 또렷한 2단 '찰-칵'
  k.hit(o, 0.004, 0.72, 0.00035, [[680, 0.011, 0.35], [1480, 0.014, 0.75], [2950, 0.012, 0.85], [5200, 0.009, 0.65], [7800, 0.006, 0.35]], { grit: 0.35, fj: 0.015 });
  k.puff(o, 0.004, 0.022, 0.14, 'bp', 4200, 0.9, [[0, 0], [0.0015, 1], [0.022, 0]]);
  k.hit(o, 0.042, 0.88, 0.0003, [[820, 0.012, 0.32], [1860, 0.015, 0.8], [3650, 0.013, 0.9], [6100, 0.01, 0.65], [8600, 0.007, 0.35]], { grit: 0.35, fj: 0.015 });
  k.puff(o, 0.042, 0.028, 0.15, 'bp', 4800, 0.95, [[0, 0], [0.0015, 1], [0.028, 0]]);
  return o;
}, { v: 2, j: 0.015 });
def('card_swish', 0.36, -26, (k) => {
  const o = k.buf();
  k.puff(o, 0.003, 0.24, 0.14, 'bp', (t) => 1300 + 4600 * smooth(t / 0.13) - 2400 * smooth((t - 0.13) / 0.1), 1.1, [[0, 0], [0.1, 1], [0.24, 0]]);
  k.hit(o, 0.19, 0.4, 0.0006, [[1500, 0.012, 1], [3100, 0.01, 0.8], [620, 0.02, 0.6]], { grit: 0.5 }); k.puff(o, 0.19, 0.1, 0.05, 'bp', 2600, 0.8, [[0, 0], [0.004, 1], [0.1, 0]]);
  return o;
}, { v: 3, j: 0.06 });
def('sparkle', 1.4, -27, (k) => {
  const o = k.buf(), sc = [84, 86, 88, 91, 93, 96, 98, 100, 103, 105, 108];
  for (let i = 0; i < 13; i++) glint(k, o, 0.004 + i * 0.052 + k.rnd(0, 0.03), sc[clamp(Math.round(i * 0.8 + k.rnd(-1.4, 1.4)), 0, 10)], k.rnd(0.12, 0.3) * (1 - i * 0.03), k.rnd(0.3, 0.6));
  k.puff(o, 0, 1.2, 0.007, 'hp', 7000, 0.7, [[0, 0], [0.4, 1], [1.2, 0]]);
  return o;
}, { v: 3, j: 0.02 });
def('firework_launch', 1.7, -22, (k) => {
  const o = k.buf(), w = k.rnd(8, 13), f = (t) => 620 + 1500 * smooth(t / 1.4) - 260 * smooth((t - 1.2) / 0.5) + 40 * Math.sin(TAU * w * t);
  k.hit(o, 0.004, 1.3, 0.006, [[74, 0.13, 0.9], [130, 0.11, 0.9], [270, 0.07, 0.6], [560, 0.04, 0.35]], { grit: 0.6 }); k.puff(o, 0.004, 0.2, 0.2, 'lp', 800, 0.7, [[0, 0], [0.006, 1], [0.2, 0]]);
  const e = E([[0.03, 0], [0.25, 0.8], [1.1, 1], [1.66, 0]]);
  k.tone(o, 0, 1.7, f, (t) => 0.09 * e(t), [[1, 1], [2.003, 0.22], [3.01, 0.08]]); k.puff(o, 0, 1.7, 0.09, 'bp', f, 5, e);
  k.puff(o, 0, 1.7, 0.035, 'bp', 2700, 0.5, e);
  k.scatter(0.1, 1.5, 60, (t) => k.hit(o, t, 0.12 * k.r() ** 2, 0.0004, [[k.rnd(900, 3500), 0.008, 1]]));
  return o;
}, { v: 3, j: 0.07 });
def('firework_burst', 3.9, -15, (k) => {
  const o = k.buf();
  k.tone(o, 0.003, 0.7, (t) => 46 + 130 * Math.exp(-t * 11), [[0, 0], [0.003, 0.7], [0.7, 0]], [[1, 1], [2, 0.5], [3, 0.2]]);
  k.puff(o, 0.002, 0.07, 0.6, 'lp', 5200, 0.7, [[0, 0], [0.0015, 1], [0.07, 0]]); // 쩍
  const b = k.white(3.4); k.svf(b, 'lp', (t) => 160 + 2300 * Math.exp(-t * 7), 0.7); k.norm(b, 0.55); k.add(o, k.mul(b, [[0, 0], [0.004, 1], [0.35, 0.34], [1.2, 0.12], [3.4, 0]]), 0.002); // 쿠우웅
  for (const [t, g] of [[k.rnd(0.24, 0.34), 0.22], [k.rnd(0.52, 0.7), 0.12]]) k.puff(o, t, 0.9, g, 'lp', 420, 0.7, [[0, 0], [0.03, 1], [0.9, 0]], 'pink'); // 건물에 부딪혀 돌아온다
  const c = k.buf(); // 자글자글
  k.scatter(0.42, 3.0, (t) => 240 * Math.exp(-(((t - 1.0) / 0.75) ** 2)), (t) => { k.hit(c, t, 1.6 * k.r() ** 3, 0.00025, [[k.rnd(1300, 3200), 0.009, 1], [k.rnd(3600, 7800), 0.006, 0.8]], { grit: 0.8 }); });
  k.puff(c, 0.35, 2.6, 0.03, 'bp', 4600, 0.6, [[0, 0], [0.5, 1], [2.6, 0]]);
  k.add(o, c, 0, 0.6);
  return o;
}, { v: 3, j: 0.08 });

/* ---- 움직이는 물건과 만지는 물건 (moving.js, props_c.js) ---- */
def('clock_tick', 0.1, -39, (k) => { // 벽시계 초침. 얇은 플라스틱 안에서 톱니가 한 칸
  const o = k.buf(); k.hit(o, 0.002, 0.7, 0.0003, [[2450, 0.007, 1], [4100, 0.005, 0.7], [6900, 0.003, 0.35], [980, 0.012, 0.35]], { grit: 0.4 }); k.hit(o, 0.019, 0.22, 0.0003, [[3100, 0.005, 1], [1500, 0.008, 0.4]]); return o;
}, { v: 4, j: 0.03, dry: true });
def('pendulum_tock', 0.3, -34, (k) => { // 괘종시계. 나무 통이 같이 울린다
  const o = k.buf(); k.hit(o, 0.003, 0.7, 0.0008, [[176, 0.09, 0.7], [352, 0.06, 0.8], [690, 0.035, 0.6], [1380, 0.018, 0.5], [2900, 0.008, 0.35]], { grit: 0.2 }); k.hit(o, 0.03, 0.16, 0.0004, [[2300, 0.008, 1], [900, 0.02, 0.6]]); return o;
}, { v: 2, j: 0.012 });
def('clock_chime', 4.2, -21, (k) => { // 정각의 종 한 번. 긴 쇠막대를 가죽 망치로
  const o = k.buf(), f = 233; k.hit(o, 0.004, 0.5, 0.003, [[f, 3.6, 1], [f * 1.003, 3.1, 0.6], [f * 2.02, 2.2, 0.55], [f * 2.76, 1.6, 0.42], [f * 4.1, 0.9, 0.22], [f * 5.42, 0.5, 0.16]], { fj: 0, dj: 0.03 }); k.hit(o, 0.004, 0.14, 0.004, [[118, 0.12, 1], [260, 0.06, 0.6]]); return o;
}, { v: 1, j: 0.002, sr: 32000 });
def('desk_bell', 2.0, -23, (k) => { // 안내 데스크의 종: 딸깍 누르고 땡
  const o = k.buf(), f = k.jit(2140, 0.004); k.hit(o, 0.003, 0.18, 0.0008, [[620, 0.012, 1], [1500, 0.008, 0.6]]); k.hit(o, 0.016, 0.6, 0.0002, [[f, 1.7, 1], [f * 1.0024, 1.4, 0.7], [f * 2.41, 0.8, 0.5], [f * 3.94, 0.4, 0.34], [f * 5.2, 0.2, 0.2]], { fj: 0, dj: 0.05 }); return o;
}, { v: 2, j: 0.003 });
def('gong', 7.2, -18, (k) => { // 채가 닿고, 낮은 울림이 먼저, 쇳소리는 조금 늦게 피어오른다
  const o = k.buf(), f = 82, L = [[1, 9.2, 1], [1.006, 8.4, 0.7], [1.52, 7, 0.6], [2.03, 6.6, 0.62], [2.49, 5.2, 0.5], [3.02, 4.4, 0.42], [3.61, 3.6, 0.36]];
  k.hit(o, 0.004, 0.75, 0.009, L.map(([m, d, a]) => [f * m, d, a]), { fj: 0.002, dj: 0.04 }); k.hit(o, 0.004, 0.35, 0.006, [[61, 0.16, 1], [140, 0.08, 0.6]]);
  for (let i = 0; i < 22; i++) { const g = f * (4 + i * 0.83) * k.rnd(0.985, 1.015), d = k.rnd(1.6, 3.2) * (1 - i / 34); k.tone(o, 0.02, 4.6, g, [[0, 0], [k.rnd(0.12, 0.4), 0.034 * (1 - i / 30)], [0.4 + d, 0.008], [4.6, 0]], [[1, 1, k.r()]]); }
  return o;
}, { v: 1, j: 0.004, sr: 32000 });
def('cradle_clack', 0.16, -30, (k) => { const o = k.buf(); k.hit(o, 0.002, 0.7, 0.00012, [[3350, 0.03, 1], [5480, 0.022, 0.75], [8200, 0.013, 0.5], [11800, 0.007, 0.25]], { fj: 0.012 }); return o; }, { v: 4, j: 0.012 }); // 쇠구슬 딱
def('bag_thud', 0.5, -18, (k) => { // 샌드백: 묵직한 속, 가죽 겉
  const o = k.buf(); k.hit(o, 0.004, 0.95, 0.011, [[58, 0.15, 1], [92, 0.11, 0.9], [171, 0.06, 0.55], [330, 0.03, 0.3]], { grit: 0.35 }); k.puff(o, 0.003, 0.06, 0.2, 'bp', k.jit(1150, 0.15), 0.8, [[0, 0], [0.003, 1], [0.06, 0]]); k.puff(o, 0.01, 0.22, 0.07, 'lp', 520, 0.7, [[0, 1], [0.22, 0]], 'pink');
  k.scatter(0.1, 0.42, 26, (t, u) => k.hit(o, t, 0.035 * (1 - u), 0.0008, [[k.rnd(700, 1300), 0.02, 1], [k.rnd(1900, 2600), 0.012, 0.5]])); return o; // 받침 용수철
}, { v: 3, j: 0.05 });
def('lucky_coin', 1.0, -26, (k) => { const o = k.buf(); for (const [t, f, g] of [[0.006, 3180, 1], [0.1, 3960, 0.8], [0.17, 3420, 0.35], [0.22, 4310, 0.22]]) k.hit(o, t, 0.5 * g, 0.00015, [[f, 0.42, 1], [f * 1.51, 0.28, 0.6], [f * 2.32, 0.14, 0.4]], { fj: 0.004 }); return o; }, { v: 2, j: 0.02 });
def('globe_spin', 2.6, -33, (k) => { // 축에 기름이 조금 마른 지구본
  const o = k.buf(), w = (t) => 5.2 * Math.exp(-t * 0.75); let p = 0; k.puff(o, 0.003, 2.5, 0.05, 'bp', (t) => 480 + 900 * Math.exp(-t * 1.1), 0.9, [[0, 0], [0.05, 1], [1.2, 0.35], [2.5, 0]], 'pink'); k.hit(o, 0.004, 0.14, 0.004, [[260, 0.03, 1], [610, 0.02, 0.6]]);
  for (let t = 0.05; t < 2.4; t += 1 / Math.max(0.9, w(t))) k.hit(o, t, 0.05 * Math.exp(-t * 0.7) * (p++ % 2 ? 0.6 : 1), 0.0012, [[1240, 0.02, 1], [2100, 0.012, 0.6]]); return o;
}, { v: 2, j: 0.04 });
def('fish_food', 1.1, -31, (k) => { const o = k.buf(); k.puff(o, 0.004, 0.16, 0.04, 'hp', 4200, 0.8, [[0, 0], [0.03, 1], [0.16, 0]]); k.bubbles(o, 0.12, 0.9, (t) => 26 * Math.exp(-t * 2), 620, 2100, 0.16); return o; }, { v: 3, j: 0.05 }); // 먹이가 후드득, 뻐끔
def('vacuum_beep', 0.95, -25, (k) => { const o = k.buf(); [[0.01, 1320, 0.11], [0.17, 1320, 0.11], [0.36, 1760, 0.3]].forEach(([t, f, d]) => k.tone(o, t, d, f, [[0, 0], [0.004, 0.26], [d - 0.03, 0.2], [d, 0]], PIEZO)); return k.speaker(o, 600, 6500, 2300); }, { v: 1, j: 0.003 });

// 새해: 초를 세는 소리, 자정의 종, 여럿이 지르는 와아
def('count_tick', 0.9, -17, (k) => { const o = k.buf(); wood(k, o, 0.004, 76, 0.9, 0.3); chime(k, o, 0.004, mtof(88), 0.22, 0.8); return o; }, { v: 1, j: 0.001 });
def('count_zero', 4.6, -15, (k) => { const o = k.buf(); [60, 67, 72, 76, 79, 84].forEach((n, i) => chime(k, o, 0.004 + i * 0.045, mtof(n), 0.42, 4)); return o; }, { v: 1, j: 0.001 });
def('hooray', 2.3, -20, (k) => {
  const o = k.buf(), F = [[780, 130, 1], [1180, 160, 0.7], [2700, 260, 0.22]];
  for (let q = 0; q < 11; q++) {
    const f0 = q % 3 ? k.rnd(230, 390) : k.rnd(140, 210), t0 = k.rnd(0.005, 0.16), d = k.rnd(1.3, 2.05), w = k.rnd(4.5, 6.5), p = k.rnd(0, 6), harm = [];
    for (let n = 1; n * f0 < 3400; n++) { let a = 0; for (const [c, b, g] of F) a += g / (1 + ((n * f0 - c) / b) ** 2); harm.push([n, a / n ** 0.35]); }
    k.tone(o, t0, d, (t) => f0 * (0.84 + 0.2 * smooth(t / 0.28) - 0.12 * smooth((t - d * 0.55) / (d * 0.45))) * (1 + 0.012 * Math.sin(w * 6.28 * t + p)), [[0, 0], [0.07, 0.09], [d * 0.5, 0.075], [d, 0]], harm);
  }
  k.puff(o, 0.02, 2.1, 0.06, 'bp', 1500, 0.6, [[0, 0], [0.12, 1], [1.1, 0.6], [2.1, 0]]);
  return o;
}, { v: 3, j: 0.05 });

/* ---- 뒤지고 여는 손: 서랍, 사물함, 금고, 작은 물건 ---- */
const RUNNER = [[265, 0.05, 0.6], [540, 0.06, 0.7], [1120, 0.05, 0.55], [2150, 0.035, 0.35], [3600, 0.02, 0.18]]; // 서랍 레일과 얇은 철 상자
const SHEET = [[118, 0.24, 0.5], [187, 0.34, 0.65], [306, 0.36, 0.65], [498, 0.3, 0.5], [845, 0.22, 0.4], [1370, 0.15, 0.3], [2280, 0.09, 0.2], [3600, 0.045, 0.11]]; // 사물함 철판
const SAFE = [[64, 0.2, 0.8], [103, 0.2, 0.9], [171, 0.15, 0.75], [288, 0.12, 0.6], [540, 0.08, 0.42], [1130, 0.05, 0.25]]; // 두꺼운 쇳덩이
const BOLT = [[420, 0.06, 0.6], [930, 0.08, 0.65], [1710, 0.06, 0.45], [2840, 0.035, 0.26]]; // 금고 빗장
const CAB = [[196, 0.06, 0.7], [338, 0.055, 0.75], [605, 0.04, 0.55], [1080, 0.024, 0.4], [1900, 0.013, 0.22]]; // 얇은 나무 문짝
const FLAP = [[132, 0.05, 0.9], [236, 0.04, 0.8], [430, 0.025, 0.5], [820, 0.013, 0.3]]; // 골판지
const BITS = [PLASTIC, [[1620, 0.035, 0.7], [2780, 0.028, 0.5], [4200, 0.014, 0.22]], [[480, 0.03, 0.9], [1130, 0.02, 0.6], [2050, 0.01, 0.3]]]; // 잡동사니: 플라스틱, 쇠, 나무
const bit = (k, o, t, g) => { const p = k.rnd(0.82, 1.2); k.hit(o, t, g, 0.0006, k.pick(BITS).map(([f, d, a]) => [f * p, d, a]), { grit: 0.3 }); };
function rail(k, o, t0, d, g, v) { // 레일 위로 작은 바퀴가 구른다. v(t) 는 0..1 속도
  const w = k.rnd(15, 21);
  k.puff(o, t0, d, 0.1 * g, 'bp', (t) => 240 + 260 * v(t), 0.9, (t) => v(t) * (0.8 + 0.2 * Math.sin(TAU * w * t)), 'pink');
  k.puff(o, t0, d, 0.035 * g, 'bp', (t) => 1000 + 1400 * v(t), 0.9, (t) => v(t) ** 1.3);
  k.scatter(0, d, (t) => 95 * v(t), (t) => k.hit(o, t0 + t, 0.14 * g * k.r() * v(t), 0.0008, RUNNER.slice(1), { fj: 0.08 }));
}
def('drawer_open', 0.9, -22, (k) => {
  const o = k.buf(), d = k.rnd(0.4, 0.48), e = 0.07 + d; let t = e + 0.02;
  k.hit(o, 0.004, 0.24, 0.0005, HANDLE); k.hit(o, 0.045, 0.3, 0.0008, RUNNER, { grit: 0.3 }); // 손잡이 딸깍, 걸린 데가 풀린다
  rail(k, o, 0.06, d, 1, (u) => smooth(u / 0.12) * (0.5 + 0.5 * smooth(u / d)) * smooth((d - u) / 0.03));
  k.hit(o, e, 0.75, 0.003, DESK); k.hit(o, e + 0.002, 0.35, 0.0012, RUNNER, { grit: 0.3 }); // 끝에서 툭
  for (let i = 0, g = 0.26; i < 6; i++, g *= 0.72) { bit(k, o, t, g * k.rnd(0.6, 1)); t += k.rnd(0.018, 0.045); } // 안의 물건이 앞으로 쏠린다
  return o;
}, { v: 3, j: 0.04 });
def('drawer_shut', 0.7, -20, (k) => {
  const o = k.buf(), d = k.rnd(0.24, 0.3), e = 0.01 + d;
  rail(k, o, 0.006, d, 0.9, (u) => smooth(u / 0.07) * (0.6 + 0.4 * smooth(u / d)) * smooth((d - u) / 0.012));
  k.hit(o, e, 0.85, 0.0032, [[92, 0.13, 0.7], ...DESK], { grit: 0.3 }); k.hit(o, e + 0.003, 0.62, 0.0009, RUNNER, { grit: 0.3 }); // 텅
  k.puff(o, e, 0.11, 0.09, 'lp', 620, 0.7, [[0, 0], [0.004, 1], [0.11, 0]]);
  for (let i = 0, t = e + 0.03; i < 3; i++) { bit(k, o, t, 0.13 * 0.65 ** i); t += k.rnd(0.03, 0.055); }
  k.hit(o, e + 0.085, 0.16, 0.004, DESK); return o; // 살짝 되튄다
}, { v: 3, j: 0.04 });
def('carton_open', 0.95, -24, (k) => {
  const o = k.buf(), L = k.rnd(0.17, 0.23);
  k.puff(o, 0.004, L, 0.085, 'bp', (t) => 1500 + 1700 * (t / L), 1.1, (t) => smooth(t / 0.015) * smooth((L - t) / 0.02) * (0.65 + 0.35 * Math.sin(TAU * 52 * t + 2 * Math.sin(31 * t)))); // 테이프가 찌익
  k.scatter(0.004, L, 380, (t) => k.hit(o, t, 0.2 * k.r() ** 2, 0.0003, [[k.rnd(1300, 3600), 0.005, 1], [640, 0.008, 0.4]]));
  for (const [t, g] of [[L + k.rnd(0.12, 0.16), 1], [L + k.rnd(0.38, 0.44), 0.85]]) { // 날개가 젖혀지며 퍽
    k.puff(o, t - 0.09, 0.1, 0.045 * g, 'bp', (u) => 700 + 6000 * u, 0.7, [[0, 0], [0.08, 1], [0.1, 0]]);
    k.hit(o, t, 0.75 * g, 0.004, FLAP, { grit: 0.6 }); k.puff(o, t, 0.13, 0.13 * g, 'bp', k.jit(760, 0.12), 0.5, [[0, 0], [0.005, 1], [0.13, 0]]);
    k.scatter(t, t + 0.12, 90, (u, q) => k.hit(o, u, 0.1 * g * (1 - q) * k.r(), 0.0005, [[k.rnd(700, 2200), 0.006, 1]]));
  }
  return o;
}, { v: 3, j: 0.05 });
def('locker_open', 1.0, -21, (k) => {
  const o = k.buf(), w = k.rnd(8.5, 11);
  k.hit(o, 0.004, 0.2, 0.0005, HANDLE); latch(k, o, 0.035, 0.75); k.hit(o, 0.062, 0.4, 0.0025, SHEET, { grit: 0.3 }); // 철컥
  const s = k.buf(); k.hit(s, 0.075, 0.5, 0.012, [[118, 0.7, 1], [187, 0.75, 0.8], [306, 0.6, 0.4], [498, 0.4, 0.18]]); k.add(o, k.mul(s, (t) => 0.55 + 0.45 * Math.sin(TAU * w * t))); // 철판이 웅웅 떤다
  k.creak(o, 0.2, k.rnd(0.36, 0.46), k.rnd(230, 270), k.rnd(330, 400), 0.085, [[1060, 0.014, 1], [2110, 0.01, 0.55], [3150, 0.006, 0.2]], 0.05); // 경첩 삐
  k.puff(o, 0.12, 0.6, 0.02, 'lp', 600, 0.7, [[0, 0], [0.2, 1], [0.6, 0]], 'pink');
  k.hit(o, 0.7, 0.13, 0.004, SHEET); return o;
}, { v: 3, j: 0.04 });
def('locker_shut', 0.8, -18, (k) => {
  const o = k.buf(), t = 0.09;
  k.puff(o, 0.002, 0.1, 0.03, 'lp', (u) => 300 + 6000 * u, 0.7, [[0, 0], [0.085, 1], [0.1, 0]], 'pink');
  k.hit(o, t, 0.95, 0.0014, SHEET, { grit: 0.4 }); k.hit(o, t, 0.4, 0.005, [[84, 0.1, 1], [150, 0.08, 0.7]]); k.puff(o, t, 0.07, 0.09, 'lp', 1100, 0.7, [[0, 0], [0.003, 1], [0.07, 0]]); // 텅
  latch(k, o, t + 0.012, 0.4); k.hit(o, t + k.rnd(0.06, 0.08), 0.3, 0.002, SHEET, { grit: 0.3 });
  k.scatter(t + 0.05, t + 0.32, 42, (x, u) => k.hit(o, x, 0.11 * (1 - u) * k.r(), 0.0009, SHEET.slice(3, 7), { fj: 0.05 })); return o; // 얇은 철판이 자르르
}, { v: 3, j: 0.04 });
const magnet = (k, o, t, g) => { k.hit(o, t, 0.55 * g, 0.0005, [[1350, 0.012, 0.6], [2600, 0.01, 0.5], [3900, 0.006, 0.25]]); k.hit(o, t + 0.002, 0.6 * g, 0.0018, CAB); }; // 자석 걸쇠 톡
def('cabinet_open', 0.75, -24, (k) => {
  const o = k.buf(), a = k.rnd(0.2, 0.26);
  for (const [t, g] of [[0.006, 1], [a, 0.8]]) { // 두 짝을 차례로
    magnet(k, o, t, g); k.creak(o, t + 0.05, k.rnd(0.2, 0.28), k.rnd(75, 100), k.rnd(45, 62), 0.055 * g, [[460, 0.02, 1], [930, 0.015, 0.7], [1700, 0.008, 0.3]], 0.2);
    k.puff(o, t + 0.02, 0.32, 0.016 * g, 'bp', 520, 0.6, undefined, 'pink');
  }
  k.hit(o, a + 0.3, 0.12, 0.004, CAB); return o;
}, { v: 3, j: 0.05 });
def('cabinet_shut', 0.5, -22, (k) => {
  const o = k.buf();
  for (const [t, g] of [[0.03, 0.9], [0.03 + k.rnd(0.14, 0.18), 1]]) { k.puff(o, t - 0.026, 0.03, 0.02, 'lp', 900, 0.7, [[0, 0], [0.025, 1], [0.03, 0]], 'pink'); k.hit(o, t, 0.6 * g, 0.0017, [[118, 0.07, 0.45], ...CAB], { grit: 0.3 }); magnet(k, o, t + 0.006, 0.6 * g); } // 톡 톡
  return o;
}, { v: 2, j: 0.05 });
def('folder_flip', 0.3, -27, (k) => {
  const o = k.buf(), d = k.rnd(0.09, 0.12);
  k.puff(o, 0.003, d, 0.035, 'bp', (t) => 1900 + 1600 * (t / d), 1.8, [[0, 0], [0.02, 1], [d, 0]]);
  k.scatter(0.003, d, 85, (t) => k.hit(o, t, 0.09 * k.rnd(0.3, 1), 0.0004, [[k.rnd(1700, 2300), 0.02, 1], [k.rnd(3000, 3900), 0.014, 0.5]])); // 고리가 레일을 스친다
  flutter(k, o, 0.02, 0.15, 0.045, 700, 2200);
  k.hit(o, d + 0.045, 0.34, 0.004, FLAP, { grit: 0.5 }); k.puff(o, d + 0.04, 0.09, 0.055, 'bp', 1050, 0.6, [[0, 0], [0.008, 1], [0.09, 0]]); return o; // 두꺼운 종이가 선다
}, { v: 5, j: 0.06 });
def('dial_click', 0.09, -28, (k) => { // 톱니 한 칸
  const o = k.buf(); k.hit(o, 0.002, 0.14, 0.0004, [[1900, 0.006, 1]]); k.hit(o, 0.011, 0.8, 0.0004, [[610, 0.014, 0.6], [1240, 0.013, 0.7], [2350, 0.01, 0.55], [3800, 0.006, 0.3]], { grit: 0.3 }); k.hit(o, 0.011, 0.3, 0.0025, [[190, 0.025, 1]]); return o;
}, { v: 4, j: 0.03 });
def('safe_stuck', 0.55, -21, (k) => {
  const o = k.buf(); let t = 0.02;
  k.hit(o, 0.003, 0.14, 0.0006, HANDLE);
  for (const g of [1, 0.85]) { k.hit(o, t, 0.65 * g, 0.0026, SAFE, { grit: 0.3 }); k.hit(o, t + 0.004, 0.62 * g, 0.0008, BOLT, { grit: 0.3 }); k.hit(o, t + k.rnd(0.055, 0.07), 0.3 * g, 0.001, BOLT); t += k.rnd(0.2, 0.23); } // 덜컥, 덜컥
  return o;
}, { v: 2, j: 0.03 });
def('safe_open', 1.6, -20, (k) => {
  const o = k.buf();
  for (let i = 0; i < 5; i++) k.hit(o, 0.004 + i * 0.045, 0.1 + i * 0.02, 0.0008, BOLT, { fj: 0.05 }); // 손잡이가 돌고
  k.puff(o, 0.01, 0.25, 0.03, 'bp', 780, 1.2, [[0, 0], [0.2, 1], [0.25, 0]]);
  k.hit(o, 0.27, 0.7, 0.0024, SAFE, { grit: 0.3 }); k.hit(o, 0.27, 0.6, 0.0008, BOLT, { grit: 0.3 }); k.hit(o, 0.33, 0.7, 0.0009, BOLT, { grit: 0.3 }); k.hit(o, 0.333, 0.5, 0.003, SAFE); // 빗장이 빠진다
  k.puff(o, 0.42, 1.15, 0.12, 'lp', (t) => 130 + 170 * Math.sin(Math.PI * clamp(t / 1.15, 0, 1)), 0.9, [[0, 0], [0.4, 1], [0.8, 0.6], [1.15, 0]], 'pink'); // 무거운 문이 천천히
  k.creak(o, 0.5, 0.78, 26, 17, 0.1, [[172, 0.06, 0.9], [395, 0.045, 0.8], [820, 0.03, 0.55], [1450, 0.015, 0.25]], 0.22);
  k.hit(o, 1.33, 0.22, 0.012, SAFE.slice(0, 4)); return o;
}, { v: 1, j: 0.01 });
def('rummage', 0.4, -27, (k) => {
  const o = k.buf(), d = k.rnd(0.14, 0.2); let t = k.rnd(0.03, 0.07);
  k.puff(o, 0.003, d, 0.05, 'bp', k.jit(1150, 0.25), 0.7, [[0, 0], [d * 0.35, 1], [d, 0]]); k.puff(o, 0.003, d, 0.03, 'bp', 330, 1, undefined, 'pink'); // 나무 바닥을 끈다
  for (let i = 0, n = 3 + ((k.r() * 3) | 0); i < n; i++) { bit(k, o, t, k.rnd(0.25, 0.6) * (1 - i * 0.13)); t += k.rnd(0.022, 0.065); } // 달각
  k.hit(o, d, 0.16, 0.003, DESK.slice(1)); return o;
}, { v: 6, j: 0.07 });
def('pick_up', 0.22, -28, (k) => {
  const o = k.buf(), d = k.rnd(0.05, 0.075); k.puff(o, 0.003, d, 0.06, 'bp', k.jit(1900, 0.2), 0.8, [[0, 0], [d * 0.6, 1], [d, 0]]);
  bit(k, o, d, 0.32); k.hit(o, d, 0.2, 0.002, DESK.slice(1)); k.puff(o, d + 0.01, 0.1, 0.012, 'bp', 1300, 0.7, [[0, 1], [0.1, 0]]); return o;
}, { v: 5, j: 0.07 });
def('put_down', 0.24, -26, (k) => {
  const o = k.buf(), g = k.rnd(0.028, 0.045); k.hit(o, 0.004, 0.5, 0.0014, DESK.slice(1), { grit: 0.3 }); bit(k, o, 0.004, 0.34); k.hit(o, 0.004 + g, 0.24, 0.0022, DESK.slice(1)); bit(k, o, 0.004 + g, 0.09); return o;
}, { v: 5, j: 0.07 });
def('drip', 0.5, -25, (k) => { // 퐁당
  const o = k.buf(), f = k.rnd(360, 430); k.hit(o, 0.003, 0.4, 0.002, [[f, 0.03, 1], [f * 2.3, 0.014, 0.4]]); k.puff(o, 0.003, 0.07, 0.05, 'bp', 2300, 0.8, [[0, 0], [0.004, 1], [0.07, 0]]);
  for (const [t, g, r] of [[0.055, 0.5, 1], [0.14, 0.22, 1.25]]) { const n = Math.round(0.07 * k.sr), s0 = Math.round(t * k.sr); let ph = 0; for (let i = 0; i < n && s0 + i < o.length; i++) { const u = i / n; ph += TAU * f * r * (1.1 + 1.5 * u * u) / k.sr; o[s0 + i] += Math.sin(ph) * g * 0.5 * Math.sin(Math.PI * Math.min(1, u * 6) / 2) * (1 - u) ** 1.6; } } return o;
}, { v: 4, j: 0.05 });
// 만지는 구경거리: 작은 물건이 부딪히는 소리. 무엇으로 만들었나에 따라 (look/hand.js)
const tap = (n, d, db, list, c, o = {}) => def(n, d, db, (k) => { const b = k.buf(); k.hit(b, 0.002, 0.8, c, list, { grit: o.grit ?? 0.25, fj: 0.06 }); if (o.body) k.hit(b, 0.002, o.body, 0.0022, DESK.slice(1)); if (o.again && k.r() < 0.6) k.hit(b, k.rnd(0.03, 0.06), 0.16, c, list, { fj: 0.06 }); return b; }, { v: 5, j: 0.06 });
tap('tap_wood', 0.16, -25, [[510, 0.026, 0.6], [1080, 0.024, 0.85], [1930, 0.018, 0.6], [3200, 0.01, 0.35]], 0.0006, { body: 0.3, again: 1 });
tap('tap_stone', 0.12, -27, [[1450, 0.009, 0.5], [2650, 0.011, 0.8], [4500, 0.009, 0.6], [7100, 0.005, 0.35]], 0.0003, { body: 0.16, grit: 0.5 });
tap('tap_glass', 0.4, -28, [[2080, 0.1, 1], [4650, 0.07, 0.6], [7700, 0.035, 0.3]], 0.0003, { body: 0.12 });
tap('tap_metal', 0.42, -28, [[1640, 0.08, 0.7], [3170, 0.1, 0.8], [5350, 0.06, 0.5], [8100, 0.035, 0.25]], 0.0003, { body: 0.14, again: 1 });
tap('tap_plastic', 0.12, -26, PLASTIC, 0.0007, { body: 0.2 });
tap('tap_cup', 0.3, -26, [[960, 0.045, 0.6], [1730, 0.06, 1], [3640, 0.035, 0.5], [5900, 0.02, 0.25]], 0.0005, { body: 0.3 });
def('tap_paper', 0.2, -29, (k) => { const o = k.buf(); k.puff(o, 0.002, 0.09, 0.05, 'bp', k.jit(1700, 0.2), 0.7, [[0, 0], [0.004, 1], [0.09, 0]]); k.hit(o, 0.003, 0.3, 0.003, DESK.slice(1)); return o; }, { v: 5, j: 0.06 });
def('tap_soft', 0.2, -27, (k) => { const o = k.buf(); k.puff(o, 0.002, 0.12, 0.3, 'lp', k.jit(420, 0.2), 0.7, [[0, 0], [0.006, 1], [0.12, 0]], 'pink'); k.hit(o, 0.003, 0.22, 0.006, [[95, 0.04, 1], [170, 0.03, 0.6]]); return o; }, { v: 5, j: 0.06 });
def('unfold', 0.8, -28, (k) => {
  const o = k.buf(), c = [0.09, 0.32, 0.54].slice(0, k.r() < 0.35 ? 2 : 3).map((t) => [t + k.rnd(-0.03, 0.04), k.rnd(0.035, 0.055), k.rnd(0.65, 1)]);
  const e = (t) => c.reduce((s, [a, w, g]) => s + g * Math.exp(-(((t - a) / w) ** 2)), 0.05) * smooth((0.78 - t) / 0.12); // 접힌 데마다 한 번
  k.scatter(0.003, 0.78, (t) => 620 * e(t), (t) => k.hit(o, t, (0.05 + 0.5 * k.r() ** 4) * Math.min(1, e(t) + 0.1), 0.0003, [[k.rnd(850, 2100), 0.007, 1], [k.rnd(2400, 5200), 0.004, 0.6]]));
  k.puff(o, 0.003, 0.78, 0.045, 'bp', 1900, 0.5, e); for (const [t, , g] of c) k.hit(o, t, 0.07 * g, 0.004, FLAP); return o;
}, { v: 4, j: 0.06 });
def('pen_click', 0.12, -28, (k) => { // 누르고, 걸린다
  const o = k.buf(), t = k.rnd(0.032, 0.042), P = [[1480, 0.012, 0.6], [2650, 0.011, 0.55], [4100, 0.007, 0.3], [720, 0.012, 0.4]];
  k.hit(o, 0.003, 0.4, 0.0004, P, { grit: 0.3 }); k.hit(o, t, 0.8, 0.0003, P.map(([f, d, a]) => [f * 1.12, d * 1.2, a]), { grit: 0.3 }); k.hit(o, t, 0.12, 0.0005, [[3300, 0.03, 1]]); return o; // 속 용수철
}, { v: 4, j: 0.05 });
def('staple', 0.32, -24, (k) => {
  const o = k.buf(); k.hit(o, 0.003, 0.2, 0.0008, RUNNER); k.puff(o, 0.01, 0.05, 0.03, 'bp', 1500, 1.4);
  k.hit(o, 0.062, 0.85, 0.0007, [[230, 0.04, 0.6], [510, 0.035, 0.6], [1180, 0.03, 0.6], [2240, 0.022, 0.45], [3700, 0.012, 0.24]], { grit: 0.5 }); k.hit(o, 0.063, 0.32, 0.003, DESK); k.puff(o, 0.062, 0.035, 0.11, 'bp', 2100, 0.7, [[0, 0], [0.002, 1], [0.035, 0]]); // 찰
  k.hit(o, k.rnd(0.15, 0.175), 0.42, 0.0007, RUNNER.map(([f, d, a]) => [f * 1.2, d, a]), { grit: 0.3 }); return o; // 칵
}, { v: 3, j: 0.05 });
def('calc_key', 0.14, -29, (k) => {
  const o = k.buf(); k.tone(o, 0.018, 0.075, 1568, [[0, 0], [0.004, 0.06], [0.055, 0.05], [0.075, 0]], [[1, 1], [2, 0.15], [3, 0.1]]); k.speaker(o, 500, 5000, 1700);
  k.hit(o, 0.003, 0.5, 0.0035, [[210, 0.025, 1], [430, 0.02, 0.8], [900, 0.01, 0.4]], { grit: 0.4 }); k.hit(o, 0.085, 0.16, 0.003, [[290, 0.02, 1], [610, 0.012, 0.6]]); return o; // 말랑한 고무
}, { v: 3, j: 0.02 });
def('torch_click', 0.12, -26, (k) => { // 통 속이 빈 손전등
  const o = k.buf(); k.puff(o, 0.002, 0.018, 0.03, 'bp', 1800, 1); k.hit(o, 0.016, 0.8, 0.0005, [[640, 0.022, 0.7], [1310, 0.018, 0.65], [2450, 0.012, 0.45], [3900, 0.007, 0.22]], { grit: 0.3 }); k.hit(o, 0.017, 0.45, 0.002, [[270, 0.035, 1], [455, 0.03, 0.6]]); k.hit(o, 0.034, 0.22, 0.0005, PLASTIC); return o;
}, { v: 2, j: 0.04 });
def('snow_shake', 1.6, -28, (k) => {
  const o = k.buf(), c = [0.1, 0.33, 0.56, 0.78], e = (t) => c.reduce((s, a, i) => s + (1 - i * 0.14) * Math.exp(-(((t - a) / 0.07) ** 2)), 0) + 0.1 * smooth(t / 0.1) * smooth((1.35 - t) / 0.5);
  k.puff(o, 0, 1.4, 0.07, 'bp', (t) => 420 + 520 * e(t), 1.6, e, 'pink'); k.bubbles(o, 0.02, 1.25, (t) => 95 * e(t), 420, 1700, (t) => 0.16 * Math.min(1, e(t) + 0.15)); // 물이 찰랑
  for (const t of c) k.hit(o, t + k.rnd(0, 0.03), 0.13, 0.0008, [[1180, 0.05, 1], [2070, 0.04, 0.5], [3300, 0.02, 0.2]]); // 유리에 톡
  for (let i = 0, t = 0.62; i < 5; i++) { glint(k, o, t, k.pick([91, 93, 96, 98, 100]), 0.06 * (1 - i * 0.12), 0.38); t += k.rnd(0.09, 0.16); } // 반짝이가 내려앉는다
  return o;
}, { v: 2, j: 0.03 });
def('music_box', 9, -25, (k) => { // 직접 지은 여덟 마디 왈츠. 끝 음(으뜸음)은 울리지 않고 태엽이 선다
  const o = k.buf(), T = [], comb = (t, m, g) => { const f = mtof(m), d = 1.9 - (m - 57) * 0.028; k.hit(o, t, g, 0.0009, [[f, d, 1], [f * 2.003, d * 0.45, 0.13], [f * 3.02, d * 0.2, 0.05], [Math.min(f * 6.27, 6900), 0.035, 0.07]], { fj: 0.0006, dj: 0.05 }); k.hit(o, t, g * 0.09, 0.0008, [[1900, 0.012, 1]]); };
  for (let i = 0, t = 0.01; i < 15; i++) { k.hit(o, t, 0.13 * (0.7 + 0.3 * Math.sin(i * 1.3)), 0.0006, [[880, 0.012, 0.8], [1750, 0.012, 0.7], [2900, 0.007, 0.35]], { grit: 0.3 }); t += i === 7 ? 0.1 : 0.036; } // 태엽 드르륵, 드르륵
  for (let b = 0, t = 0.92; b < 22; b++) { T.push(t); t += 0.255 + 0.05 * (b / 21) + 0.3 * (b / 21) ** 3.2; } // 점점 느려진다
  const at = (b) => lerp(T[b | 0], T[(b | 0) + 1], b % 1);
  for (const [b, m] of [[0, 78], [1, 76], [1.5, 78], [2, 83], [3, 81], [5, 74], [6, 79], [7, 78], [7.5, 79], [8, 86], [9, 85], [10.5, 83], [11, 81], [12, 78], [13, 81], [13.5, 88], [14, 86], [15, 83], [16.5, 79], [17, 83], [18, 81], [19, 79], [20, 76]]) comb(at(b) + k.rnd(0, 0.006), m, 0.34);
  [62, 69, 66, 59, 66, 62, 67, 71, 74, 57, 64, 61, 66, 69, 74, 64, 71, 67, 57, 67, 61].forEach((m, b) => comb(T[b] + k.rnd(0, 0.008), m, b % 3 ? 0.13 : 0.2));
  for (let b = 0; b < 21; b += 0.5) k.hit(o, at(b) + 0.02, 0.012, 0.0008, [[1300, 0.01, 1], [2500, 0.006, 0.5]]); // 속 톱니
  k.hit(o, T[21] - 0.12, 0.05, 0.0012, [[620, 0.02, 1], [1500, 0.012, 0.6]]); return o; // 마지막 음 앞에서 틱, 선다
}, { v: 1, j: 0.001, sr: 32000 });
def('dice_roll', 0.9, -24, (k) => {
  const o = k.buf(), D = [[1720, 0.014, 0.6], [2900, 0.011, 0.5], [4500, 0.006, 0.25]];
  for (const t0 of [0.005, k.rnd(0.025, 0.06)]) { // 두 개가 따로 튄다
    let t = t0, g = 0.75, gap = k.rnd(0.1, 0.13); const p = k.rnd(0.9, 1.12);
    while (t < 0.74 && g > 0.03) { k.hit(o, t, g * 0.95, 0.0004, D.map(([f, d, a]) => [f * p, d, a]), { grit: 0.3, fj: 0.06 }); k.hit(o, t, g * 0.5, 0.0013, DESK.slice(1), { fj: 0.05 }); t += gap * k.rnd(0.75, 1.15); gap = Math.max(0.028, gap * 0.84); g *= k.rnd(0.74, 0.88); } // 구르다 잦아든다
  }
  return o;
}, { v: 4, j: 0.05 });
def('robot_walk', 2.4, -26, (k) => {
  const o = k.buf(), S = [0.42, 0.97, 1.54], v = (t) => smooth(t / 0.08) * (1 - 0.35 * smooth((t - 1.2) / 0.7)) * smooth((2.02 - t) / 0.25), G = [[760, 0.012, 0.7], [1580, 0.012, 0.6], [2700, 0.008, 0.3]]; let i = 0;
  for (let t = 0.006; t < 2.0; t += 1 / (13 + 25 * v(t))) k.hit(o, t, (0.05 + 0.1 * v(t)) * (i++ % 4 ? 0.7 : 1), 0.0006, G, { fj: 0.04, grit: 0.3 }); // 태엽 드르륵
  k.puff(o, 0, 2.1, 0.022, 'bp', (t) => 420 + 380 * v(t), 1.6, (t) => v(t) * (0.75 + 0.25 * Math.sin(TAU * 9 * t)), 'pink');
  S.forEach((t, n) => { k.hit(o, t, 0.8 - n * 0.06, 0.0013, CAB, { grit: 0.2 }); k.hit(o, t, 0.34, 0.0006, [[980, 0.025, 0.7], [1900, 0.02, 0.5], [3100, 0.01, 0.2]]); k.hit(o, t + 0.07, 0.14, 0.0015, CAB); }); // 톡, 톡, 톡
  k.hit(o, 2.07, 0.13, 0.001, G); return o;
}, { v: 2, j: 0.03 });
def('camera_jam', 1.5, -24, (k) => {
  const o = k.buf(), M = [[1, 1], [2, 0.7], [3, 0.5], [5, 0.28], [7, 0.12]];
  for (const [t, p] of [[0.004, 1], [0.085, 1.18]]) { k.hit(o, t, 0.75, 0.0009, [[290 * p, 0.03, 0.8], [780 * p, 0.025, 0.7], [1900 * p, 0.018, 0.5], [3900 * p, 0.01, 0.28]], { grit: 0.6 }); k.puff(o, t, 0.05, 0.09, 'bp', 2600, 0.7, [[0, 0], [0.003, 1], [0.05, 0]]); } // 찰칵
  k.tone(o, 0.24, 0.36, (t) => 150 + 190 * smooth(t / 0.09) - 130 * smooth((t - 0.27) / 0.09), [[0, 0], [0.04, 0.075], [0.28, 0.08], [0.36, 0]], M); // 사진을 밀어내다
  k.puff(o, 0.27, 0.32, 0.05, 'bp', (t) => 1200 + 2300 * t, 0.9, [[0, 0], [0.06, 1], [0.28, 0.9], [0.32, 0]]);
  for (const [t, g] of [[0.59, 1], [0.8, 0.85], [1.0, 0.7]]) { // 걸려서 끙끙댄다
    k.hit(o, t, 0.36 * g, 0.0015, [[340, 0.03, 0.9], [820, 0.025, 0.7], [1850, 0.012, 0.35]], { grit: 0.4 });
    k.tone(o, t + 0.01, 0.17, (u) => 205 - 85 * smooth(u / 0.15) + 9 * Math.sin(TAU * 31 * u), [[0, 0], [0.02, 0.075 * g], [0.1, 0.06 * g], [0.17, 0]], M);
  }
  k.hit(o, 1.23, 0.24, 0.0008, RELAY); return o;
}, { v: 1, j: 0.01 });
def('flip_phone', 0.6, -25, (k) => {
  const o = k.buf(); [[0.2, 988], [0.36, 1319]].forEach(([t, f]) => k.tone(o, t, 0.11, f, [[0, 0], [0.005, 0.12], [0.07, 0.09], [0.11, 0]], [[1, 1], [2, 0.2], [3, 0.12]])); k.speaker(o, 500, 5200, 1700); // 버튼음 둘
  k.puff(o, 0.002, 0.04, 0.03, 'bp', 1700, 0.8); k.hit(o, 0.036, 0.8, 0.0006, PLASTIC, { grit: 0.3 }); k.hit(o, 0.037, 0.45, 0.002, [[310, 0.03, 1], [620, 0.022, 0.7]]); k.hit(o, 0.058, 0.2, 0.0005, PLASTIC); // 딱
  for (const t of [0.196, 0.356]) k.hit(o, t, 0.13, 0.0012, PLASTIC); return o;
}, { v: 2, j: 0.01 });
def('tape_pull', 1.3, -24, (k) => {
  const o = k.buf(), a = k.rnd(0.4, 0.46), b = a + 0.13, L = k.rnd(0.4, 0.46), e = b + L, S = [[1240, 0.02, 0.8], [2300, 0.018, 0.6], [3600, 0.01, 0.28]];
  k.puff(o, 0.004, a, 0.06, 'bp', (t) => 1100 + 1300 * smooth(t / a), 1.3, (t) => smooth(t / 0.07) * smooth((a - t) / 0.06)); k.scatter(0.01, a, 75, (t) => k.hit(o, t, 0.09 * k.r(), 0.0005, S)); // 쭉 뽑고
  k.hit(o, a + 0.02, 0.18, 0.002, [[330, 0.05, 1], [560, 0.05, 0.7]]); // 철띠가 휘청
  k.puff(o, b, L, 0.11, 'bp', (t) => 1300 + 1500 * smooth(t / L), 0.9, (t) => smooth(t / 0.05) * (0.55 + 0.45 * (t / L)) * smooth((L - t) / 0.012)); // 촤르륵
  k.scatter(b, e, (t) => 70 + 230 * ((t - b) / L), (t, u) => k.hit(o, t, 0.2 * k.r() * (0.4 + 0.6 * u), 0.0004, S, { fj: 0.07 }));
  k.hit(o, e, 0.85, 0.0008, PLASTIC, { grit: 0.4 }); k.hit(o, e, 0.6, 0.0025, [[230, 0.04, 1], [430, 0.035, 0.8]]); k.hit(o, e + 0.03, 0.2, 0.0008, S); return o; // 딱
}, { v: 3, j: 0.04 });
def('sand_flip', 2.2, -29, (k) => {
  const o = k.buf(), t = k.rnd(0.2, 0.25), e = E([[0.02, 0], [0.4, 1], [1.4, 0.75], [2.16, 0]]);
  k.hit(o, 0.004, 0.22, 0.002, CAB); k.puff(o, 0.03, 0.18, 0.018, 'bp', 1500, 0.6); k.hit(o, t, 0.6, 0.002, CAB, { grit: 0.2 }); k.hit(o, t + 0.035, 0.18, 0.002, CAB); // 뒤집어 톡
  const s = k.white(); k.svf(s, 'bp', (u) => 3300 + 350 * Math.sin(5.1 * u) + 200 * Math.sin(12.7 * u), 0.7); k.norm(s, 0.042); k.add(o, k.mul(s, (u) => e(u - t + 0.05) * smooth((2.17 - u) / 0.7))); // 모래가 스르르
  k.scatter(t + 0.08, 2.1, (u) => 230 * smooth((2.12 - u) / 0.7), (u) => k.hit(o, u, 0.05 * k.r() ** 2, 0.0003, [[k.rnd(1900, 4600), 0.004, 1]])); return o;
}, { v: 2, j: 0.04 });
def('bulb_shake', 0.6, -29, (k) => {
  const o = k.buf(); let s = 0.015;
  for (let i = 0; i < 3; i++) { // 세 번 흔든다
    k.puff(o, Math.max(0, s - 0.012), 0.09, 0.012, 'bp', 900, 0.7);
    for (let n = 0, t = s; n < 3 + ((k.r() * 2) | 0); n++) { const f = k.rnd(2500, 3100); k.hit(o, t, 0.34 * k.rnd(0.4, 1) * 0.72 ** n * (1 - i * 0.12), 0.0003, [[f, 0.045, 0.8], [f * 1.63, 0.03, 0.4], [1420, 0.035, 0.35], [f * 2.4, 0.01, 0.12]]); t += k.rnd(0.014, 0.034); } // 필라멘트 잘그락
    s += k.rnd(0.15, 0.175);
  }
  return o;
}, { v: 3, j: 0.05 });
def('ball_bounce', 0.9, -23, (k) => {
  const o = k.buf(); let t = 0.005, gap = k.rnd(0.27, 0.3), g = 1;
  for (let i = 0; i < 5; i++) { // 통, 통, 통, 그리고 잦아든다
    k.hit(o, t, 0.75 * g, 0.0042, [[136, 0.09, 0.8], [214, 0.08, 0.85], [365, 0.05, 0.75], [640, 0.03, 0.5]], { fj: 0.015 }); k.tone(o, t, 0.09, (u) => 215 + 75 * Math.exp(-u * 45), [[0, 0], [0.004, 0.22 * g], [0.09, 0]]); k.puff(o, t, 0.025, 0.035 * g, 'bp', 1300, 0.7, [[0, 0], [0.003, 1], [0.025, 0]]);
    t += gap; gap *= 0.7; g *= i < 2 ? 0.72 : 0.5;
  }
  return o;
}, { v: 3, j: 0.05 });
def('cassette_play', 3.0, -25, (k) => {
  const o = k.buf(), N = [[0.62, 57], [1.12, 62], [1.6, 60]], wow = (t) => 1 + 0.011 * Math.sin(TAU * 0.9 * t) + 0.004 * Math.sin(TAU * 6.7 * t); // 늘어진 테이프
  const m = (t) => N.reduce((p, [a, n], i) => (i ? lerp(p, n, smooth((t - a + 0.05) / 0.11)) : n), 57), e = (t) => smooth((t - 0.6) / 0.12) * smooth((2.75 - t) / 0.75) * (1 - 0.45 * Math.exp(-(((t - 1.09) / 0.04) ** 2)) - 0.3 * Math.exp(-(((t - 1.58) / 0.04) ** 2)));
  const x = k.saw(3, (t) => mtof(m(t)) * wow(t) * (1 + 0.009 * Math.sin(TAU * 5.1 * t) * smooth((t - 1.75) / 0.4)), (t) => e(t)); // 입을 다문 흥얼거림
  k.bq(x, 'lp', 520, 0.8); k.bq(x, 'pk', 270, 1.6, 7); k.bq(x, 'pk', 1050, 3, 6); k.bq(x, 'lp', 2400, 0.7); k.norm(x, 0.13); k.add(o, x);
  k.puff(o, 0.5, 2.3, 0.006, 'bp', 1100, 0.8, (t) => e(t + 0.5) + 0.4 * Math.exp(-(((t - 0.04) / 0.05) ** 2))); // 숨
  k.speaker(o, 170, 4200, 900); const h = E([[0.14, 0], [0.34, 1], [2.2, 0.9], [2.95, 0]]);
  k.puff(o, 0, 3, 0.02, 'bp', 3600, 0.45, h); k.puff(o, 0, 3, 0.018, 'bp', 240, 0.8, (t) => h(t) * (0.8 + 0.2 * Math.sin(TAU * 4.4 * t)), 'pink'); // 테이프 잡음, 모터
  k.hit(o, 0.004, 0.3, 0.002, PLASTIC); k.hit(o, 0.05, 0.62, 0.0022, [[185, 0.05, 1], [390, 0.045, 0.8], [840, 0.03, 0.5]], { grit: 0.3 }); k.hit(o, 0.051, 0.38, 0.0006, PLASTIC, { grit: 0.3 }); return o; // 덜컥
}, { v: 1, j: 0.004 });
def('watch_click', 0.12, -27, (k) => { // 용두를 누르고 뗀다
  const o = k.buf(), W = [[1350, 0.018, 0.55], [2420, 0.02, 0.7], [3850, 0.013, 0.42], [5600, 0.006, 0.18]]; k.hit(o, 0.003, 0.85, 0.0003, W, { grit: 0.2 }); k.hit(o, 0.003, 0.2, 0.002, [[340, 0.02, 1]]); k.hit(o, k.rnd(0.048, 0.06), 0.26, 0.0003, W.map(([f, d, a]) => [f * 1.1, d * 0.8, a])); return o;
}, { v: 3, j: 0.03 });
def('compass_spin', 0.8, -30, (k) => {
  const o = k.buf(); let t = 0.006, i = 0;
  while (t < 0.55) { const u = t / 0.55; k.hit(o, t, 0.2 * (1 - 0.72 * u) * (i++ % 2 ? 0.65 : 1), 0.0004, [[2250, 0.03, 1], [3480, 0.02, 0.45], [1130, 0.02, 0.35]], { fj: 0.02 }); t += lerp(0.034, 0.115, u ** 1.3) * k.rnd(0.9, 1.1); } // 바늘이 떨다 선다
  k.puff(o, 0.003, 0.5, 0.008, 'bp', 1600, 1.4, [[0, 0], [0.05, 1], [0.5, 0]]);
  k.hit(o, 0.63, 0.42, 0.0009, [[720, 0.03, 0.8], [1540, 0.028, 0.6], [2680, 0.016, 0.28]]); k.hit(o, 0.63, 0.25, 0.0025, [[290, 0.03, 1]]); return o; // 뚜껑 톡
}, { v: 2, j: 0.04 });
def('tin_open', 0.6, -23, (k) => {
  const o = k.buf(), t = k.rnd(0.2, 0.24), C = [[430, 0.09, 0.7], [790, 0.11, 0.65], [1360, 0.08, 0.45], [2240, 0.05, 0.26]];
  k.creak(o, 0.006, t - 0.02, 95, 190, 0.16, [[700, 0.014, 1], [1480, 0.012, 0.7], [2500, 0.006, 0.3]], 0.2); k.puff(o, 0.004, t, 0.025, 'bp', 1900, 1, [[0, 0], [t * 0.8, 1], [t, 0]]); // 빡빡하게 돌다가
  k.tone(o, t, 0.12, (u) => 190 + 210 * Math.exp(-u * 38), [[0, 0], [0.003, 0.6], [0.12, 0]], [[1, 1], [2, 0.25]]); k.puff(o, t, 0.06, 0.13, 'bp', 1000, 0.6, [[0, 0], [0.003, 1], [0.06, 0]]); k.hit(o, t + 0.002, 0.4, 0.001, C, { grit: 0.3 }); // 뻥
  k.hit(o, t + k.rnd(0.085, 0.11), 0.16, 0.001, C); return o;
}, { v: 2, j: 0.04 });
def('ribbon', 0.7, -29, (k) => { // 매듭이 풀리고 천이 미끄러진다
  const o = k.buf(), a = k.rnd(0.22, 0.28), b = k.rnd(0.36, 0.41), w = k.rnd(17, 24);
  k.puff(o, 0.004, a, 0.06, 'bp', (t) => 1300 + 1500 * smooth(t / a), 0.8, (t) => Math.sin(Math.PI * clamp(t / a, 0, 1)) * (0.8 + 0.2 * Math.sin(TAU * w * t))); // 스륵
  k.puff(o, a * 0.8, b, 0.07, 'bp', (t) => 2300 - 1200 * smooth(t / b), 0.6, (t) => Math.sin(Math.PI * clamp(t / b, 0, 1)) ** 1.4); k.puff(o, a * 0.8, b, 0.035, 'bp', 480, 0.7, undefined, 'pink');
  k.scatter(0.01, a + b * 0.7, 110, (t) => k.hit(o, t, 0.02 * k.r(), 0.0008, [[k.rnd(900, 2300), 0.006, 1]])); k.hit(o, a + b * 0.75, 0.05, 0.012, [[150, 0.04, 1], [260, 0.03, 0.6]]); return o;
}, { v: 3, j: 0.06 });

/* ---- 계속 도는 소리 (배음 주파수는 길이에 딱 맞게) ---- */
const LOOP = { loop: true, v: 1, j: 0 };
const fit = (k, f) => Math.max(1, Math.round(f * k.sec)) / k.sec; // 버퍼 안에 정수 번 들어가게
const hum = (k, o, f, list, am) => { f = fit(k, f); k.tone(o, 0, k.sec, f, am ?? 1, list.map(([m, a]) => [m, a, k.r()])); };
const bed = (k, src, g, ...flt) => { const x = k[src](); for (const f of flt) k.bq(x, ...f); return k.norm(x, g); };
const lfo = (k, cyc, a, b) => { const p = k.r() * TAU, w = (TAU * cyc) / k.sec; return (t) => a + b * Math.sin(w * t + p); };
def('elevator_hum', 7, -27, (k) => {
  const o = k.buf(), a = lfo(k, 5, 0.1, 0.012);
  hum(k, o, 60, HUM, a);
  hum(k, o, 61.4, [[2, 0.4], [4, 0.3]], 0.1); hum(k, o, 742, [[1, 0.1], [2, 0.03]], lfo(k, 9, 0.1, 0.04));
  k.add(o, bed(k, 'pink', 0.12, ['lp', 520, 0.8], ['pk', 210, 2, 6]));
  const x = bed(k, 'white', 0.02, ['bp', 1500, 0.6]), s = lfo(k, 11, 0.7, 0.3); k.add(o, k.mul(x, s));
  k.scatter(0, 7, 5, (t) => { const g = 0.12 * k.r() ** 2; for (let i = 0; i < 3; i++) k.hit(o, t + i * k.rnd(0.02, 0.035), g * 0.6 ** i, 0.0006, [[540, 0.05, 1], [1320, 0.04, 0.7], [2750, 0.02, 0.4]]); }); // 덜덜
  for (const t of [1.3, 4.7]) { k.hit(o, t, 0.16, 0.004, CAR); k.hit(o, t + 0.06, 0.1, 0.004, CAR); } // 레일 이음매
  return o;
}, { ...LOOP, sr: 22050 });
def('server_hum', 8, -26, (k) => {
  const o = k.buf();
  k.add(o, bed(k, 'pink', 0.2, ['hp', 160, 0.7], ['lp', 3800, 0.6], ['pk', 480, 1.4, 5], ['pk', 1250, 2, 3]));
  [[231, 0.03], [236.5, 0.026], [318, 0.02], [322, 0.017]].forEach(([f, g]) => hum(k, o, f, [[1, 1], [2, 0.6], [3, 0.35], [5, 0.2], [7, 0.12]], lfo(k, 2 + ((k.r() * 4) | 0), g, g * 0.4))); // 팬 날개 여러 대
  hum(k, o, 60, [[1, 0.6], [2, 1], [4, 0.4]], 0.035); hum(k, o, 3120, [[1, 1]], 0.0035);
  k.scatter(0, 8, 3, (t) => { const n = 2 + ((k.r() * 5) | 0), g = k.rnd(0.02, 0.06); for (let i = 0; i < n; i++) k.hit(o, t + i * k.rnd(0.02, 0.05), g, 0.0005, [[1750, 0.01, 1], [3900, 0.006, 0.7]]); }); // 디스크 틱틱
  return o;
}, { ...LOOP, sr: 22050 });
def('fridge_hum', 6, -30, (k) => {
  const o = k.buf();
  hum(k, o, 60, [[1, 0.5], [2, 1], [3, 0.35], [4, 0.6], [5, 0.2], [6, 0.32], [8, 0.2], [10, 0.12], [14, 0.07]], lfo(k, 6 * 29, 0.1, 0.018)); // 압축기
  hum(k, o, 58.6, [[2, 0.5], [4, 0.25]], 0.07);
  k.add(o, bed(k, 'pink', 0.06, ['lp', 900, 0.7], ['pk', 330, 2, 5]));
  k.bubbles(o, 1, 2.2, 14, 350, 900, 0.03); k.bubbles(o, 4, 4.7, 12, 350, 800, 0.025); // 냉매 흐르는 소리
  return o;
}, { ...LOOP, sr: 22050 });
def('fluorescent', 5, -36, (k) => {
  const o = k.buf(), h = [];
  for (let i = 1; i <= 24; i++) h.push([i, (i & 1 ? 0.7 : 1) / (1 + Math.abs(i - 5) * 0.32)]);
  hum(k, o, 120, h, lfo(k, 3, 0.05, 0.006)); k.bq(o, 'hp', 170, 0.7);
  k.add(o, bed(k, 'white', 0.025, ['bp', 3900, 1.1])); // 안정기 지직
  k.scatter(0, 5, 1.6, (t) => k.hit(o, t, 0.12 * k.r(), 0.0003, [[2700, 0.01, 1], [5200, 0.006, 0.6]]));
  return o;
}, { ...LOOP, sr: 22050 });
def('hvac', 7, -30, (k) => { // 천장 공조: 방의 바탕 소리
  const o = bed(k, 'pink', 0.2, ['hp', 70, 0.7], ['lp', 700, 0.5], ['pk', 190, 1.5, 4], ['pk', 420, 3, 3]);
  k.mul(o, lfo(k, 3, 1, 0.07)); hum(k, o, 118, [[1, 1], [2, 0.4]], 0.018); k.add(o, bed(k, 'white', 0.02, ['bp', 1900, 0.5]));
  return o;
}, { ...LOOP, sr: 22050 });
const stereo = (f) => (k) => { const c = [f(k, 0), f(k, 1)]; return c; };
def('wind', 13, -27, (k) => {
  const p = [1, 2, 3, 5, 8].map((c) => [c, k.r() * TAU]), gust = (t) => clamp(0.5 + p.reduce((s, [c, h]) => s + (0.3 / Math.sqrt(c)) * Math.sin((TAU * c * t) / 13 + h), 0), 0.06, 1.4);
  return stereo((q, side) => {
    const g = (t) => gust((t + side * 0.35) % 13), o = q.buf();
    const a = q.pink(); q.svf(a, 'lp', (t) => 170 + 520 * g(t), 0.8); q.bq(a, 'hp', 55, 0.7); q.norm(a, 0.2); q.add(o, q.mul(a, g));
    const b = q.white(); q.svf(b, 'bp', (t) => 480 + 620 * g(t), 5); q.norm(b, 0.035); q.add(o, q.mul(b, (t) => g(t) ** 2)); // 난간에 스치는 휘파람
    const c = q.white(); q.bq(c, 'bp', 4200, 0.5); q.norm(c, 0.03); q.add(o, q.mul(c, (t) => g(t) ** 2)); // 나뭇잎
    return o;
  })(k);
}, { ...LOOP, sr: 22050 });
def('city', 16, -30, (k) => {
  const L = k.buf(), Rr = k.buf(), base = () => bed(k, 'pink', 0.12, ['lp', 420, 0.6], ['hp', 45, 0.7], ['pk', 95, 1, 4]);
  k.add(L, base()); k.add(Rr, base());
  for (let i = 0; i < 9; i++) { // 멀리 지나가는 차
    const t0 = (i / 9) * 16 + k.rnd(-0.6, 0.6), d = k.rnd(3, 5.5), dir = k.r() < 0.5, f = k.rnd(380, 900), g = k.rnd(0.05, 0.13), kk = new Kit(k.sr, d, (k.r() * 1e9) | 0), x = kk.pink();
    kk.svf(x, 'bp', (t) => f * (1.12 - 0.24 * smooth(t / d)), 0.7); kk.norm(x, g); kk.mul(x, (t) => Math.sin(Math.PI * clamp(t / d, 0, 1)) ** 2.5);
    kk.tone(x, 0, d, (t) => (f / 7) * (1.06 - 0.12 * smooth(t / d)), (t) => g * 0.25 * Math.sin(Math.PI * clamp(t / d, 0, 1)) ** 3, [[1, 1], [2, 0.7], [3, 0.4]]);
    const y = x.slice(), pan = (t) => (dir ? t / d : 1 - t / d); kk.mul(x, (t) => 1 - 0.75 * pan(t)); kk.mul(y, (t) => 0.25 + 0.75 * pan(t)); k.add(L, x, t0); k.add(Rr, y, t0);
  }
  for (const [t, d, s] of [[5.1, 0.22, 0.4], [5.42, 0.4, 0.4], [12.6, 0.35, 0.8]]) for (const [o, g] of [[L, 1 - s], [Rr, s]]) k.tone(o, t, d + 0.15, 1, [[0, 0], [0.03, 0.012 * g * 2], [d, 0.01 * g * 2], [d + 0.15, 0]], [[392, 1], [494, 0.9], [784, 0.4], [988, 0.3], [1176, 0.15]]); // 아주 먼 경적
  return [L, Rr];
}, { ...LOOP, sr: 22050 });
def('birds', 14, -21, (k) => {
  const L = k.buf(), Rr = k.buf();
  const chirp = (t, d, f0, f1, g, pan, curve = 0) => { const F = (u) => f0 * (f1 / f0) ** (u / d) * (1 + curve * Math.sin((Math.PI * u) / d)), A = (u) => g * Math.sin(Math.PI * clamp(u / d, 0, 1)) ** 0.8; k.tone(L, t, d, F, (u) => A(u) * (1 - pan), [[1, 1], [2, 0.06]]); k.tone(Rr, t, d, F, (u) => A(u) * pan, [[1, 1], [2, 0.06]]); };
  for (let i = 0; i < 9; i++) { // 참새 짹짹
    const t = (i / 9) * 14 + k.rnd(0, 0.9), p = k.rnd(0.1, 0.9), g = k.rnd(0.12, 0.4), n = 2 + ((k.r() * 5) | 0), f = k.rnd(3600, 4700); let u = t;
    for (let j = 0; j < n; j++) { chirp(u, k.rnd(0.04, 0.07), f * k.rnd(0.95, 1.05), f * k.rnd(0.7, 0.85), g, p, 0.18); chirp(u + 0.045, 0.03, f * 1.15, f * 0.95, g * 0.5, p); u += k.rnd(0.13, 0.24); }
  }
  for (const [t0, p, f] of [[2.2, 0.25, 3300], [9.3, 0.8, 3050]]) for (let j = 0; j < 4; j++) { chirp(t0 + j * 0.42, 0.13, f * 1.3, f * 1.27, 0.2, p); chirp(t0 + 0.17 + j * 0.42, 0.17, f, f * 0.98, 0.22, p); } // 박새
  for (const [t0, p] of [[6.4, 0.55], [12.2, 0.35]]) for (let j = 0; j < 11; j++) chirp(t0 + j * 0.052, 0.042, k.rnd(2300, 2700) + j * 60, 3500 - j * 50, 0.13 * Math.sin((Math.PI * (j + 1)) / 12), p, 0.2); // 떨리는 노래
  return [L, Rr];
}, { ...LOOP, sr: 32000 });
def('crickets', 9, -25, (k) => {
  const L = k.buf(), Rr = k.buf();
  for (const [f, rate, p, g, pul] of [[4350, 1.5, 0.2, 0.3, 3], [4620, 1.78, 0.75, 0.22, 3], [3980, 1.11, 0.5, 0.14, 4], [5150, 2.2, 0.9, 0.07, 2]]) {
    const n = Math.round(rate * 9);
    for (let i = 0; i < n; i++) {
      if (k.r() < 0.12) continue;
      const t = (i + k.rnd(-0.03, 0.03)) * (9 / n), a = g * k.rnd(0.75, 1);
      for (let j = 0; j < pul; j++) { const ev = [[0, 0], [0.007, 1], [0.016, 0.6], [0.024, 0]], e = E(ev), f2 = (u) => f * (1.012 - 0.9 * u); k.tone(L, t + 1 + j * 0.037, 0.024, f2, (u) => e(u) * a * (1 - p), [[1, 1], [2, 0.08]]); k.tone(Rr, t + 1 + j * 0.037, 0.024, f2, (u) => e(u) * a * p, [[1, 1], [2, 0.08]]); }
    }
  }
  const bedN = () => { const x = bed(k, 'white', 0.02, ['bp', 5600, 3]), w = 45; return k.mul(x, (t) => 0.6 + 0.4 * Math.sin((TAU * Math.round(w * 9) * t) / 9)); }; // 풀숲 전체의 자르르
  k.add(L, bedN()); k.add(Rr, bedN());
  return [L, Rr];
}, { ...LOOP, sr: 32000 });
// 말이 아닌 웅성거림: 목소리 높이와 입 모양만 무작위로 바뀐다
const VOW = [[700, 1200, 2500], [450, 1900, 2550], [320, 2250, 2900], [480, 880, 2400], [350, 780, 2250], [560, 1500, 2450]];
def('cafe_murmur', 12, -29, (k) => {
  const L = k.buf(), Rr = k.buf();
  for (let v = 0; v < 11; v++) {
    const base = v % 2 ? k.rnd(175, 235) : k.rnd(95, 135), p = k.rnd(0.12, 0.88), far = k.rnd(0.35, 1); let t = k.rnd(0, 3); const end = t + 12 - 0.6;
    while (t < end) {
      const len = k.rnd(0.9, 2.6), kk = new Kit(k.sr, len, (k.r() * 1e9) | 0), syl = []; let u = 0;
      while (u < len) { const d = kk.rnd(0.11, 0.25); syl.push([u, d, kk.pick(VOW), kk.rnd(0.5, 1), kk.rnd(-2, 3)]); u += d; }
      const at = (x) => { let i = 0; while (i < syl.length - 1 && syl[i + 1][0] <= x) i++; return i; };
      const form = (n) => (x) => { const i = at(x), s = syl[i], nx = syl[i + 1] ?? s; return lerp(s[2][n], nx[2][n], smooth((x - s[0]) / s[1])); };
      const s = kk.saw(len, (x) => base * 2 ** ((syl[at(x)][4] - (3 * x) / len) / 12) * (1 + 0.01 * Math.sin(31 * x)), (x) => { const q = syl[at(x)]; return q[3] * Math.sin(Math.PI * clamp((x - q[0]) / q[1], 0, 1)) ** 0.6 * smooth(x / 0.05) * smooth((len - x) / 0.2); });
      const nz = kk.white(); kk.mul(nz, (x) => { const q = syl[at(x)]; return x - q[0] < 0.045 ? 0.12 * q[3] : 0.02; }); kk.bq(nz, 'hp', 2200, 0.7);
      const y = kk.buf(); [0.8, 0.9, 0.55].forEach((g, n) => { const c = s.slice(); kk.svf(c, 'bp', form(n), 6 + n * 2); kk.add(y, c, 0, g); }); kk.add(y, nz, 0, 0.4);
      k.add(L, y, t, far * (1 - p)); k.add(Rr, y, t, far * p); t += len + k.rnd(0.25, 1.6);
    }
  }
  for (const c of [L, Rr]) { k.bq(c, 'lp', 2400, 0.6); k.bq(c, 'hp', 160, 0.7); k.norm(c, 0.1); k.add(c, bed(k, 'pink', 0.022, ['bp', 480, 0.5])); }
  k.scatter(0, 12, 0.7, (t) => { const g = 0.06 * k.r(), q = k.r(); k.hit(L, t, g * q, 0.0004, CUP.slice(0, 3)); k.hit(Rr, t, g * (1 - q), 0.0004, CUP.slice(0, 3)); }); // 멀리 찻잔
  return [L, Rr];
}, { ...LOOP, sr: 22050 });
def('vacuum_hum', 4, -33, (k) => { // 로봇 청소기: 작은 모터와 바람, 바닥을 쓰는 솔
  const o = bed(k, 'pink', 0.09, ['bp', 1350, 0.7], ['pk', 2600, 2.5, 4]); hum(k, o, 232, [[1, 1], [2, 0.5], [3, 0.2], [5, 0.14]], lfo(k, 6, 0.022, 0.003));
  k.add(o, k.mul(bed(k, 'white', 0.02, ['hp', 3800, 0.7]), lfo(k, 22, 0.6, 0.4))); return o;
}, { ...LOOP, sr: 22050 });
def('printer_idle', 6, -34, (k) => {
  const o = bed(k, 'pink', 0.1, ['bp', 620, 0.6], ['pk', 1150, 3, 5]);
  hum(k, o, 142, [[1, 0.6], [2, 1], [3, 0.4], [5, 0.3], [7, 0.12]], lfo(k, 7, 0.022, 0.005)); hum(k, o, 2060, [[1, 1]], 0.0025);
  for (const t of [0.9, 1.02, 3.8]) k.hit(o, t, 0.1, 0.0008, RELAY); k.puff(o, 3.85, 0.4, 0.025, 'bp', 900, 1.5, (t) => Math.sin(Math.PI * clamp(t / 0.4, 0, 1)) * (0.6 + 0.4 * Math.sin(TAU * 40 * t))); // 가끔 헤드 정리
  return o;
}, { ...LOOP, sr: 22050 });
def('water', 7, -28, (k) => {
  const mk = () => { const o = bed(k, 'white', 0.05, ['bp', 1700, 0.4]); k.mul(o, lfo(k, 9, 1, 0.15)); k.add(o, bed(k, 'pink', 0.035, ['bp', 480, 1.2])); return o; };
  const L = mk(), Rr = mk();
  for (const o of [L, Rr]) { k.bubbles(o, 0, 7, 210, 600, 4200, 0.09); k.bubbles(o, 0, 7, 22, 280, 700, 0.12); }
  return [L, Rr];
}, { ...LOOP, sr: 32000 });

export const SOUNDS = Object.keys(R).filter((n) => n !== 'hvac');
export const LOOPS = SOUNDS.filter((n) => R[n].loop);

/* ---- 음악용 악기 (목록에는 내보내지 않는다) ---- */
const inst = (name, d, db, f, o = {}) => def('_' + name, d, db, f, { v: 1, j: 0, sr: 32000, ...o });
for (const m of [48, 60, 72]) {
  inst('ep' + m, 3.4, -20, (k) => { // 전기 피아노: FM 두 쌍 + 톡 하는 타건
    const o = k.buf(), f = mtof(m), sr = k.sr, dk = 1.1 + (72 - m) * 0.02; let p = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / sr, a = Math.min(1, t / 0.004), e = Math.exp(-t / (dk * 0.75)), idx = (0.5 + 1.15 * Math.exp(-t * 3.2)) * (m > 65 ? 0.6 : 1); p = TAU * f * t;
      o[i] = a * (e * (Math.sin(p + idx * Math.sin(p)) + 0.35 * Math.sin(p * 1.0016 + 0.25 * Math.sin(p * 2))) + 0.07 * Math.exp(-t * 11) * Math.sin(p * 7.02 > 0 && f * 7 < 12000 ? p * 7.02 : p));
    }
    k.hit(o, 0.001, 0.12, 0.002, [[180, 0.04, 1], [900, 0.015, 0.6]]); return k.bq(o, 'lp', 3600, 0.6);
  });
  inst('pad' + m, 11, -24, (k) => { // 느린 패드
    const o = k.buf(), f = mtof(m), e = [[0, 0], [2.8, 1], [6.5, 0.9], [10.9, 0]];
    for (const c of [-0.0045, 0, 0.0052]) k.add(o, k.saw(11, (t) => f * (1 + c + 0.0012 * Math.sin(t * (2 + c * 90))), 0.3));
    k.svf(o, 'lp', (t) => 380 + 420 * smooth(t / 5) - 300 * smooth((t - 5) / 5), 0.8); k.tone(o, 0, 11, f, 0.25); k.add(o, k.gain(k.bq(k.white(), 'bp', f * 4, 2), 0.02)); return k.mul(o, e);
  });
}
for (const m of [50, 62, 74]) inst('gt' + m, 1.9, -20, (k) => { // 나일론 기타: 줄 모형
  const o = k.buf(), P = k.sr / mtof(m) - 0.5, N = Math.floor(P), fr = P - N, d = new Float32Array(N + 2); const ex = k.white(0.1); k.bq(ex, 'lp', 1500 + m * 14, 0.7);
  const pk = 0.22; let av = 0; for (let i = 0; i < N + 2; i++) { const u = (i % N) / N, w = (x) => (x < pk ? x / pk : (1 - x) / (1 - pk)); d[i] = w(u) - w((u + 0.31) % 1) * 0.6 + ex[i + 200] * 0.35; av += d[i]; } for (let i = 0; i < N + 2; i++) d[i] -= av / (N + 2);
  let j = 0, lp = 0; const M = N + 2, dec = 0.9965 - (m - 50) * 0.00008;
  for (let i = 0; i < o.length; i++) { const a = d[(j + M - N) % M], b = d[(j + M - N - 1 + M) % M], y = a * (1 - fr) + b * fr; const v = 0.5 * (y + lp) * dec; lp = y; d[j] = v; o[i] = y; j = (j + 1) % M; }
  k.bq(o, 'pk', 210, 1.2, 4); k.bq(o, 'hp', 70, 0.7); return k.mul(o, [[0, 0], [0.002, 1], [1.2, 0.8], [1.88, 0]]);
});
inst('bs36', 1.6, -20, (k) => { const o = k.buf(); k.tone(o, 0.002, 1.55, (t) => mtof(36) * (1 + 0.012 * Math.exp(-t * 30)), [[0, 0], [0.008, 0.8], [0.4, 0.42], [1.55, 0]], [[1, 1], [2, 0.55], [3, 0.2], [4, 0.08]]); k.hit(o, 0.002, 0.2, 0.003, [[260, 0.04, 1], [700, 0.02, 0.5]]); return o; });
inst('vb76', 2.6, -22, (k) => { const o = k.buf(), f = mtof(76); k.hit(o, 0.002, 0.7, 0.0018, [[f, 2.2, 1], [f * 3.98, 0.5, 0.16], [f * 10.1, 0.08, 0.05]], { fj: 0, dj: 0 }); return k.mul(o, (t) => 1 + 0.16 * Math.sin(TAU * 4.6 * t)); });
inst('shk', 0.12, -30, (k) => k.puff(k.buf(), 0.002, 0.1, 0.2, 'bp', 6500, 0.9, [[0, 0], [0.025, 1], [0.1, 0]]));
inst('rim', 0.12, -28, (k) => k.hit(k.buf(), 0.002, 0.8, 0.0005, [[1720, 0.03, 1], [2650, 0.02, 0.6], [480, 0.03, 0.4]]));
inst('brs', 0.34, -32, (k) => k.puff(k.buf(), 0.002, 0.32, 0.2, 'bp', 4200, 0.5, [[0, 0], [0.05, 1], [0.32, 0]]));

/* ---- 마무리: 크기 맞추기, 직류 제거, 양끝 다듬기 ---- */
function loudness(k, chans) { // 귀 특성을 대충 반영한 100ms 최대 크기
  let best = 0; const w = Math.round(k.sr * 0.1), h = w >> 1;
  const f = chans.map((c) => { const y = c.slice(); k.bq(y, 'hp', 150, 0.6); k.bq(y, 'pk', 2800, 0.6, 4); return y; }), n = f[0].length;
  let sum = 0;
  for (let i = 0; i === 0 || i + w <= n; i += h) { let s = 0; for (const c of f) for (let j = i; j < Math.min(n, i + w); j++) s += c[j] * c[j]; s /= w * f.length; sum = Math.max(sum, s); }
  best = Math.sqrt(sum); return best || 1e-6;
}
export function bake(name, seed) {
  const r = R[name]; if (!r) return null;
  const k = new Kit(r.sr, r.d, seed, !!r.loop); let ch = r.f(k); if (!Array.isArray(ch)) ch = [ch];
  for (const c of ch) k.bq(c, 'hp', 24, 0.7);
  if (r.loop) { // 정수 주기라 직류만 빼면 된다
    for (const c of ch) { let m = 0; for (let i = 0; i < c.length; i++) m += c[i]; m /= c.length; for (let i = 0; i < c.length; i++) c[i] -= m; }
  }
  let g = 10 ** (r.db / 20) / loudness(k, ch), pk = 0;
  for (const c of ch) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > pk) pk = a; }
  if (pk * g > 0.85) g = 0.85 / pk;
  for (const c of ch) k.gain(c, g);
  if (!r.loop) for (const c of ch) {
    const a = Math.round(k.sr * 0.0008), z = Math.round(k.sr * Math.min(0.03, r.d * 0.12)), n = c.length;
    for (let i = 0; i < a; i++) c[i] *= i / a;
    for (let i = 0; i < z; i++) c[n - 1 - i] *= smooth(i / z);
  }
  return { sr: r.sr, ch };
}
export const _recipes = R; // 시험용

/* ---- Worker 로 불렸을 때: 부탁받은 소리를 구워서 돌려준다 ---- */
const WNAME = 'sajang-audio-bake';
if (typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope && self.name === WNAME) {
  self.onmessage = (e) => {
    const { id, name, seed } = e.data ?? {};
    try { const b = bake(name, seed); self.postMessage({ id, ...b }, b.ch.map((c) => c.buffer)); } catch { self.postMessage({ id }); }
  };
}

/* ================= 3. 울림 ================= */
// t: 잔향 길이, pre: 첫 반사까지, size: 초기 반사가 퍼지는 시간, damp: 높은 소리가 빨리 죽는 정도, wet: 섞는 양
const ROOMS = {
  lobby: { t: 2.0, pre: 0.02, size: 0.075, damp: 0.45, wet: 0.62, amb: { hvac: [0.5], city: [0.16, 420], cafe_murmur: [0.13, 900] } },
  hall: { t: 1.25, pre: 0.008, size: 0.04, damp: 0.5, wet: 0.5, amb: { hvac: [0.5], fluorescent: [0.22] } },
  office: { t: 0.45, pre: 0.004, size: 0.025, damp: 0.75, wet: 0.21, amb: { hvac: [0.6], fluorescent: [0.25], cafe_murmur: [0.05, 700] } },
  small: { t: 0.32, pre: 0.002, size: 0.012, damp: 0.6, wet: 0.24, amb: { hvac: [0.42], fluorescent: [0.3] } },
  tile: { t: 1.0, pre: 0.003, size: 0.018, damp: 0.18, wet: 0.72, amb: { hvac: [0.62], fluorescent: [0.3], water: [0.035, 1100] } },
  server: { t: 0.55, pre: 0.003, size: 0.02, damp: 0.55, wet: 0.26, amb: { server_hum: [0.75], hvac: [0.35] } },
  outdoor: { t: 0.5, pre: 0.035, size: 0.12, damp: 0.8, wet: 0.07, amb: { wind: [0.5], city: [0.7] } },
  cabin: { t: 0.2, pre: 0.001, size: 0.007, damp: 0.35, wet: 0.42, amb: { hvac: [0.45], fluorescent: [0.14] } },
};
function makeIR(ctx, r) {
  const sr = ctx.sampleRate, n = Math.ceil(sr * (r.pre + r.t * 1.05)), b = ctx.createBuffer(2, n, sr), k = new Kit(sr, 0.01, Math.round(r.t * 1000 + r.size * 77777));
  for (let c = 0; c < 2; c++) {
    const d = new Float32Array(n), p = Math.round(r.pre * sr); let lp = 0, hp = 0, e = 0;
    const onset = Math.max(1, r.size * sr);
    for (let i = p; i < n; i++) { // 뒤로 갈수록 어두워지는 잡음 꼬리
      const t = (i - p) / sr, a = clamp(0.95 - r.damp * 0.55 - r.damp * 0.4 * Math.min(1, t / (r.t * 0.6)), 0.06, 1);
      lp += a * ((k.r() * 2 - 1) * Math.exp((-6.9 * t) / r.t) * Math.min(1, 0.15 + (i - p) / onset) - lp); hp += 0.02 * (lp - hp); d[i] = lp - hp;
    }
    for (let i = 0; i < 9; i++) { const j = p + Math.round(sr * r.size * ((i + k.r()) / 9)), g = (k.r() < 0.5 ? -1 : 1) * 1.9 * (1 - i / 11); for (let q = 0; q < 6 && j + q < n; q++) d[j + q] += g * [0.2, 0.6, 1, 0.6, 0.25, 0.1][q]; } // 벽에서 바로 튀어오는 반사
    let s = 0; const z = Math.round(sr * 0.02); for (let i = 0; i < n; i++) { if (n - i < z) d[i] *= (n - i) / z; s += d[i] * d[i]; }
    s = 1 / Math.sqrt(s); for (let i = 0; i < n; i++) d[i] *= s;
    b.getChannelData(c).set(d);
  }
  return b;
}

/* ================= 4. 재생기 ================= */
const FAR = 18, NEAR = 1.6, CAP = 32;
const AMB = new Set(['server_hum', 'fridge_hum', 'fluorescent', 'wind', 'city', 'birds', 'crickets', 'cafe_murmur', 'printer_idle', 'water', 'hvac']);
const FIRST = ['step_marble', 'ui_click', 'ui_open', 'ui_close', 'chat_pop', 'elevator_call', 'elevator_button', 'elevator_ding_up', 'elevator_ding_down', 'elevator_door_open', 'elevator_door_close', 'elevator_start', 'elevator_stop', 'autodoor_open', 'autodoor_close', 'door_open', 'door_close'];
const quiet = (f) => { try { return f(); } catch { return undefined; } };

export class GameAudio {
  constructor(opts = {}) {
    opts = opts ?? {};
    this._given = opts.context ?? null;
    this._seed = (num(opts.seed, Math.random() * 2 ** 31) >>> 0) || 1;
    this._useWorker = opts.worker !== false && !opts.context;
    this._warmUp = opts.prewarm ?? !opts.context;
    this.ctx = null; this._ready = false;
    this._vol = { master: 0.85, sfx: 0.9, ambient: 0.7, music: 0.5 };
    this._ear = { x: 0, z: 0, yaw: 0 }; this._earAt = -1;
    this._room = null; this._roomOpt = {}; this._music = null; this._musicKind = null;
    this._bank = new Map(); this._voices = new Set(); this._loops = new Set(); this._amb = new Map(); this._rev = new Map(); this._jobs = new Map(); this._job = 0;
  }
  get unlocked() { return this._ready; }

  // 손가락이나 마우스 입력 안에서 부른다. 여러 번 불러도 된다.
  unlock() {
    quiet(() => {
      if (!this.ctx) {
        const G = globalThis, C = G.AudioContext || G.webkitAudioContext;
        const ctx = this._given ?? (C ? new C({ latencyHint: 'interactive' }) : null); if (!ctx) return;
        this.ctx = ctx; this._off = typeof ctx.startRendering === 'function';
        this._build(); this._ready = true; this._wokeAt = Date.now();
        this._startWorker();
        if (!this._off && !this._given) G.document?.addEventListener?.('visibilitychange', () => { if (!G.document.hidden) this._wake(); });
        this._applyRoom(true); this._refresh(true);
        if (this._musicKind) this._startMusic(this._musicKind);
        if (this._warmUp) this._prewarm();
      }
      if (!this._off) this._wake();
    });
  }
  _wake() {
    quiet(() => { const c = this.ctx; if (!c || c.state === 'running' || c.state === 'closed') return; this._wokeAt = Date.now(); c.resume?.()?.catch?.(() => {}); const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0); });
  }
  // 멈춰 있는 동안 쌓인 소리가 한꺼번에 터지지 않게
  _live() { return this._ready && (this._off || this.ctx.state === 'running' || Date.now() - this._wokeAt < 700); }

  _g(v, to) { const g = this.ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  _to(p, v, tc = 0.04, at = this.ctx.currentTime) { p.setTargetAtTime(v, at, Math.max(0.001, tc)); }
  _build() {
    const c = this.ctx, v = this._vol;
    // 끝단: 압축기 -> 되돌림 -> 부드러운 한계 곡선
    const clip = c.createWaveShaper(), N = 2049, cv = new Float32Array(N);
    for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 2 - 1, a = Math.abs(x); cv[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.26 * Math.tanh((a - 0.7) / 0.26)); }
    clip.curve = cv; clip.connect(c.destination);
    const back = this._g(0.9, clip), comp = c.createDynamicsCompressor();
    comp.threshold.value = -11; comp.knee.value = 8; comp.ratio.value = 10; comp.attack.value = 0.002; comp.release.value = 0.18; comp.connect(back);
    this._master = this._g(v.master ** 2, comp);
    this._sfx = this._g(v.sfx ** 2, this._master); this._ambBus = this._g(v.ambient ** 2 * 1.6, this._master); this._musBus = this._g(v.music ** 2 * 2.6, this._master); this._musDip = this._g(1, this._musBus);
    this._send = this._g(v.sfx ** 2); this._musSend = this._g(0.18); this._musBus.connect(this._musSend); this._musSend.connect(this._send);
  }
  setVolume(o = {}) {
    for (const key of ['master', 'sfx', 'ambient', 'music']) { const x = num(o?.[key], null); if (x !== null) this._vol[key] = clamp(x, 0, 1); }
    if (!this._ready) return;
    quiet(() => { const v = this._vol; this._to(this._master.gain, v.master ** 2, 0.06); this._to(this._sfx.gain, v.sfx ** 2, 0.06); this._to(this._send.gain, v.sfx ** 2, 0.06); this._to(this._ambBus.gain, v.ambient ** 2 * 1.6, 0.06); this._to(this._musBus.gain, v.music ** 2 * 2.6, 0.06); });
  }

  /* ---- 소리 굽기 ---- */
  _startWorker() {
    if (!this._useWorker || typeof Worker === 'undefined') return;
    quiet(() => {
      const w = new Worker(new URL(import.meta.url), { type: 'module', name: WNAME });
      const dead = () => { this._worker = null; w.terminate?.(); const j = [...this._jobs.values()]; this._jobs.clear(); j.forEach((f) => f(null)); };
      w.onerror = dead; w.onmessageerror = dead;
      w.onmessage = (e) => { const f = this._jobs.get(e.data?.id); this._jobs.delete(e.data?.id); f?.(e.data?.ch ? e.data : null); };
      this._worker = w;
    });
  }
  _slot(name) { let s = this._bank.get(name); if (!s) this._bank.set(name, (s = { b: [], last: -1, wait: null })); return s; }
  _store(name, i, d) {
    const s = this._slot(name); if (s.b[i]) return s.b[i];
    const b = this.ctx.createBuffer(d.ch.length, d.ch[0].length, d.sr); d.ch.forEach((c, q) => b.getChannelData(q).set(c)); return (s.b[i] = b);
  }
  _seedOf(name, i) { let h = this._seed ^ (i * 7919); for (let q = 0; q < name.length; q++) h = Math.imul(h ^ name.charCodeAt(q), 16777619); return h >>> 0; }
  _now(name, i) { return this._slot(name).b[i] ?? this._store(name, i, bake(name, this._seedOf(name, i))); }
  // 일꾼에게 맡긴다. 일꾼이 없으면 잠깐 틈을 내서 직접 굽는다.
  _later(name, i) {
    const s = this._slot(name); if (s.b[i]) return Promise.resolve(s.b[i]);
    const key = (s.wait ??= {}); if (key[i]) return key[i];
    return (key[i] = new Promise((ok) => {
      const self_ = () => ok(quiet(() => this._now(name, i)) ?? null);
      if (!this._worker) { setTimeout(self_, 0); return; }
      const id = ++this._job; this._jobs.set(id, (d) => (d ? ok(quiet(() => this._store(name, i, d)) ?? null) : self_()));
      try { this._worker.postMessage({ id, name, seed: this._seedOf(name, i) }); } catch { this._jobs.delete(id); self_(); }
    }));
  }
  // 정해진 순간에 늦지 않게 긴 소리를 미리 구워 둔다
  ahead(names) { if (this._ready) for (const n of names) if (R[n]) for (let i = 0; i < R[n].v; i++) this._later(n, i); return this._ready; }
  async _prewarm() {
    const list = []; const rest = Object.keys(R).filter((n) => !R[n].loop && n[0] !== '_');
    for (const n of FIRST) list.push([n, 0]);
    for (let i = 0; i < 5; i++) for (const n of rest) if (i < R[n].v && (i < 2 ? R[n].d * (i + 1) < 3 : R[n].d < 0.5)) list.push([n, i]); // 긴 소리는 쓸 때 굽는다
    for (const [n, i] of list) { await this._later(n, i); if (!this._worker) await new Promise((r) => setTimeout(r, 60)); }
  }
  _variant(name) { // 방금 난 것과 같은 변주는 피하고, 이미 구운 것을 먼저 쓴다
    const s = this._slot(name), n = R[name].v; let i = (Math.random() * n) | 0; if (n > 1 && i === s.last) i = (i + 1) % n;
    if (!s.b[i] && this._worker) { const have = []; for (let q = 0; q < n; q++) if (s.b[q] && (q !== s.last || n === 1)) have.push(q); if (have.length) { this._later(name, i); i = have[(Math.random() * have.length) | 0]; } }
    s.last = i; return this._now(name, i);
  }

  /* ---- 위치 ---- */
  _spot(x, z) {
    const e = this._ear, dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz);
    if (d >= FAR) return { g: 0, pan: 0, lp: 1500, wet: 0, d };
    const s = Math.sin(e.yaw), c = Math.cos(e.yaw), right = dx * c - dz * s, front = -dx * s - dz * c;
    const edge = smooth((FAR - d) / 6), g = (d <= NEAR ? 1 : NEAR / (NEAR + 0.9 * (d - NEAR))) * edge, u = d > 0.001 ? 1 / d : 0;
    const behind = d > 0.5 ? clamp(-front * u, 0, 1) : 0;
    return { g, d, pan: clamp(right * u * Math.min(1, d / 1.2), -1, 1) * 0.85, lp: 16000 * 0.86 ** Math.max(0, d - 1) * (1 - 0.35 * behind) + 900, wet: 0.8 * Math.sqrt(g) * edge };
  }
  _panner() {
    const c = this.ctx;
    if (typeof c.createStereoPanner === 'function') { const p = c.createStereoPanner(); return { node: p, set: (v, now) => (now ? (p.pan.value = v) : this._to(p.pan, v, 0.04)) }; }
    const p = c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'linear'; p.rolloffFactor = 0; // 옛 사파리
    return { node: p, set: (v) => p.setPosition(v, 0, -Math.sqrt(Math.max(0.0001, 1 - v * v))) };
  }
  setListener(x, z, yaw) {
    const e = this._ear, nx = num(x, e.x), nz = num(z, e.z), ny = num(yaw, e.yaw);
    if (Math.abs(nx - e.x) + Math.abs(nz - e.z) < 0.02 && Math.abs(ny - e.yaw) < 0.01) return;
    e.x = nx; e.z = nz; e.yaw = ny; if (this._ready) this._refresh();
  }
  _refresh(force) { // 1초에 20번까지만 다시 계산
    const now = Date.now();
    if (!force && now - this._earAt < 50 && !this._off) { this._earT ??= setTimeout(() => { this._earT = null; this._refresh(true); }, 50); return; }
    this._earAt = now;
    quiet(() => { for (const v of this._voices) if (v.pos) this._place(v); for (const h of this._loops) this._loopRange(h); });
  }
  _place(v, now) {
    const s = this._spot(v.pos.x, v.pos.z), g = v.gain * s.g; v.level = g;
    if (now) { v.amp.gain.value = g; v.lp.frequency.value = s.lp; if (v.snd) v.snd.gain.value = v.gain * s.wet; v.pan.set(s.pan, true); }
    else { this._to(v.amp.gain, g); this._to(v.lp.frequency, s.lp); if (v.snd) this._to(v.snd.gain, v.gain * s.wet); v.pan.set(s.pan); }
  }

  /* ---- 목소리 하나 ---- */
  _voice(name, buf, { pos, gain, rate, loop, bus, wet, fadeIn = 0, lp, at = 0 }) {
    const c = this.ctx, t = c.currentTime;
    while (this._voices.size >= CAP) { // 오래되고 작은 소리부터 뺀다
      let worst = null, ws = Infinity;
      for (const v of this._voices) { const w = (v.level + 0.01) * v.loud * (v.loop ? 6 : 1) / (1 + (t - v.t) * 1.5); if (w < ws) { ws = w; worst = v; } }
      this._voices.delete(worst); this._kill(worst, 0.03); worst.onEvict?.();
    }
    const v = { name, t, gain, pos, loop, level: gain, loud: 10 ** (((R[name]?.db ?? -27) + 40) / 20) };
    const src = (v.src = c.createBufferSource()); src.buffer = buf; src.playbackRate.value = rate; if (loop) src.loop = true;
    const fade = (v.fade = c.createGain()), amp = (v.amp = c.createGain());
    if (fadeIn) { fade.gain.setValueAtTime(0, t); fade.gain.setTargetAtTime(1, t, fadeIn / 4); } else fade.gain.value = 1;
    src.connect(fade); v.nodes = [src, fade, amp];
    if (wet && bus !== this._ambBus) { v.snd = c.createGain(); v.nodes.push(v.snd); fade.connect(v.snd); v.snd.connect(this._send); }
    if (pos) {
      v.lp = c.createBiquadFilter(); v.lp.type = 'lowpass'; v.lp.Q.value = 0.4; v.pan = this._panner(); v.nodes.push(v.lp, v.pan.node);
      fade.connect(v.lp); v.lp.connect(amp); amp.connect(v.pan.node); v.pan.node.connect(bus); this._place(v, true);
    } else {
      amp.gain.value = gain * 0.8; if (v.snd) v.snd.gain.value = gain * 0.8;
      if (lp) { v.lp = c.createBiquadFilter(); v.lp.type = 'lowpass'; v.lp.Q.value = 0.4; v.lp.frequency.value = lp; v.nodes.push(v.lp); fade.connect(v.lp); v.lp.connect(amp); } else fade.connect(amp);
      amp.connect(bus);
    }
    src.onended = () => { this._voices.delete(v); for (const n of v.nodes) quiet(() => n.disconnect()); src.onended = null; };
    if (loop) src.start(t, Math.random() * buf.duration); else src.start(t + Math.max(0, at), Math.max(0, -at));
    this._voices.add(v); return v;
  }
  _kill(v, fade = 0.3) {
    if (!v || v.dead) return; v.dead = true;
    quiet(() => { const t = this.ctx.currentTime, f = Math.max(0.012, fade); this._to(v.fade.gain, 0, f / 5, t); v.src.stop(t + f * 1.4 + 0.01); });
  }

  play(name, opts) {
    try {
      const r = R[name]; if (!r || typeof name !== 'string' || name[0] === '_') return undefined;
      if (r.loop) return this.loop(name, opts);
      if (!this._live()) return undefined;
      const o = opts ?? {}, x = num(o.x, null), z = num(o.z, null), pos = x !== null && z !== null ? { x, z } : null;
      const gain = clamp(num(o.gain, 1), 0, 4); if (gain <= 0) return undefined;
      if (pos && this._spot(x, z).g <= 0.0005) return undefined; // 너무 멀다
      const rate = clamp(num(o.rate, 1), 0.25, 4) * (1 + (Math.random() * 2 - 1) * r.j);
      this._voice(name, this._variant(name), { pos, gain: gain * (r.j ? 1 + (Math.random() - 0.5) * 0.16 : 1), rate, bus: this._sfx, wet: !r.dry });
    } catch { /* 소리 때문에 게임이 멈추면 안 된다 */ }
    return undefined;
  }

  // 녹음한 소리(foley.js). 풀면서 크기를 다른 소리에 맞춘다
  async decode(data, db = -27) { const c = this.ctx; if (!c) return null; const b = await c.decodeAudioData(data), ch = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i)); return { b, g: Math.min(8, 10 ** (db / 20) / Math.max(1e-4, loudness(new Kit(b.sampleRate, 0.01, 1), ch))) }; }
  record({ b, g }, { x, z, gain = 1, rate = 1, at = 0 } = {}) { quiet(() => { if (!this._live()) return; const pos = num(x, null) !== null && num(z, null) !== null ? { x, z } : null; if (pos && this._spot(x, z).g <= 0.0005) return; this._voice('record', b, { pos, gain: clamp(gain * g, 0, 8), rate, bus: this._sfx, wet: true, at }); }); }

  // 계속 도는 소리. unlock 전에 불러도 기억해 두었다가 켜지면 시작한다.
  loop(name, opts) {
    const o = opts ?? {}, r = R[name], x = num(o.x, null), z = num(o.z, null);
    const h = { name, gain: clamp(num(o.gain, 1), 0, 4), rate: clamp(num(o.rate, 1), 0.25, 4), pos: x !== null && z !== null ? { x, z } : null, v: null, dead: false, lp: num(o._lp, 0), fadeIn: num(o._fade, 0.25), bus: o._amb ? 1 : 0 };
    const handle = {
      stop: (fade = 0.3) => { if (h.dead) return; h.dead = true; this._loops.delete(h); if (h.v) this._kill(h.v, clamp(num(fade, 0.3), 0, 20)); h.v = null; },
      set: (p) => {
        if (h.dead || !p) return;
        const nx = num(p.x, h.pos?.x ?? null), nz = num(p.z, h.pos?.z ?? null), had = !!h.pos;
        h.gain = clamp(num(p.gain, h.gain), 0, 4); h.rate = clamp(num(p.rate, h.rate), 0.25, 4); if (nx !== null && nz !== null) h.pos = { x: nx, z: nz };
        if (!this._ready) return;
        quiet(() => {
          if (h.v && !had && h.pos) { this._kill(h.v, 0.1); h.v = null; }
          const v = h.v; if (v) { v.gain = h.gain; v.pos = h.pos; this._to(v.src.playbackRate, h.rate, 0.08); if (v.pos) this._place(v); else { v.level = h.gain; this._to(v.amp.gain, h.gain * 0.8, 0.06); if (v.snd) this._to(v.snd.gain, h.gain * 0.8, 0.06); } }
          this._loopRange(h);
        });
      },
    };
    if (!r?.loop) { h.dead = true; return handle; }
    this._loops.add(h); if (this._ready) quiet(() => this._loopRange(h));
    return handle;
  }
  // 멀어지면 잠깐 끄고 가까워지면 다시 켠다
  _loopRange(h) {
    if (h.dead) return;
    const d = h.pos ? Math.hypot(h.pos.x - this._ear.x, h.pos.z - this._ear.z) : 0;
    if (h.v) { if (d > FAR + 1.5) { this._kill(h.v, 0.2); h.v = null; } return; }
    if (d >= FAR || h.wait || h.gain <= 0) return;
    const go = (buf) => { h.wait = false; if (!buf || h.dead || h.v || !this._ready) return; quiet(() => { h.v = this._voice(h.name, buf, { pos: h.pos, gain: h.gain, rate: h.rate, loop: true, bus: AMB.has(h.name) ? this._ambBus : this._sfx, wet: true, fadeIn: h.fadeIn, lp: h.lp }); h.v.onEvict = () => { h.v = null; }; }); };
    const have = this._slot(h.name).b[0];
    if (have || this._off || !this._worker) go(have ?? this._now(h.name, 0)); else { h.wait = true; this._later(h.name, 0).then(go); }
  }

  /* ---- 방 ---- */
  // night 를 주지 않으면 한국 시각으로 새와 귀뚜라미를 고른다
  setRoom(kind, opts) {
    if (!ROOMS[kind]) return;
    const night = opts?.night ?? (() => { const h = new Date(Date.now() + 9 * 3600e3).getUTCHours(); return h >= 19 || h < 6; })();
    const horror = !!opts?.horror;
    if (this._room === kind && this._roomOpt.night === night && !!this._roomOpt.horror === horror) return;
    this._room = kind; this._roomOpt = { night, horror }; if (this._ready) quiet(() => this._applyRoom(false));
  }
  _applyRoom(first) {
    const c = this.ctx, t = c.currentTime, kind = this._room ?? 'office', r = ROOMS[kind];
    if (this._revOn !== kind) {
      let v = this._rev.get(kind);
      if (!v) { const cv = c.createConvolver(); cv.normalize = false; cv.buffer = makeIR(c, r); v = { cv, out: this._g(0, this._master) }; cv.connect(v.out); this._rev.set(kind, v); }
      clearTimeout(v.off); if (!v.on) { this._send.connect(v.cv); v.on = true; }
      if (first) v.out.gain.setValueAtTime(r.wet, t); else this._to(v.out.gain, r.wet, 0.12);
      const old = this._rev.get(this._revOn);
      if (old) { this._to(old.out.gain, 0, 0.18); if (!this._off) old.off = setTimeout(() => { if (this._revOn !== kind || old.on) quiet(() => { if (old !== this._rev.get(this._revOn)) { this._send.disconnect(old.cv); old.on = false; } }); }, 1600); }
      this._revOn = kind;
    }
    if (!this._room) return;
    // 공포 모드에서는 일반 사무실 배경음(카페·에어컨·새소리)을 모두 끊어 숨 막히는 정적을 만든다
    const want = this._roomOpt.horror ? {} : { ...r.amb };
    if (!this._roomOpt.horror && kind === 'outdoor') want[this._roomOpt.night ? 'crickets' : 'birds'] = [this._roomOpt.night ? 0.5 : 0.55];
    for (const [n, a] of [...this._amb]) if (!want[n] || (want[n][1] ?? 0) !== a.lp) { a.h.stop(1.6); this._amb.delete(n); }
    for (const [n, [g, lp = 0]] of Object.entries(want)) { const a = this._amb.get(n); if (a) a.h.set({ gain: g }); else this._amb.set(n, { lp, h: this.loop(n, { gain: g, _lp: lp, _fade: first ? 0.8 : 1.6 }) }); }
  }

  /* ================= 5. 배경 음악 ================= */
  setMusicDip(mul = 1, sec = 2.0) {
    if (!this._ready || !this._musDip) return;
    quiet(() => this._to(this._musDip.gain, clamp(mul, 0, 1), Math.max(0.05, sec * 0.35)));
  }
  setMusic(kind) {
    kind = STYLES[kind] ? kind : null; if (kind === this._musicKind) return;
    this._musicKind = kind; if (this._ready) quiet(() => { this._stopMusic(); if (kind) this._startMusic(kind); });
  }
  _stopMusic() {
    const m = this._music; if (!m) return; this._music = null; m.dead = true; clearInterval(m.tick);
    const t = this.ctx.currentTime; this._to(m.out.gain, 0, 0.35, t);
    for (const s of m.live) quiet(() => s.stop(t + 2));
    if (m.media) {
      const b = m.media;
      this._to(m.out.gain, 0, 0.16, t);
      setTimeout(() => quiet(() => { if (this._music?.media !== b) { b.el.pause(); b.el.currentTime = 0; } b.src.disconnect(m.out); m.out.disconnect(); }), 700);
    } else if (!this._off) setTimeout(() => quiet(() => m.out.disconnect()), 2400);
  }
  _startMusic(kind) {
    const c = this.ctx, st = STYLES[kind], m = (this._music = { kind, st, live: new Set(), out: this._g(0, this._musDip || this._musBus), t: c.currentTime + 0.25, bar: 0, s: { key: 0, prev: null, mel: null }, dead: false });
    m.out.gain.setValueAtTime(0, c.currentTime);
    // 공포 테마는 무료 CC0 오디오 트랙(horror_bgm.mp3)을 우선 루프 재생하고, 실패 시 합성 공포 드론으로 자동 폴백
    if (kind === 'horror' && !this._off && typeof Audio === 'function') {
      try {
        if (!this._horrorBgm) {
          const el = new Audio('assets/horror/horror_bgm.mp3');
          el.loop = true; el.preload = 'auto'; el.crossOrigin = 'anonymous';
          const src = c.createMediaElementSource(el);
          this._horrorBgm = { el, src };
        }
        const b = this._horrorBgm;
        m.media = b;
        b.src.connect(m.out);
        this._to(m.out.gain, 0.56, 1.3);
        const p = b.el.play();
        if (p?.catch) p.catch(() => {
          if (m.dead) return;
          m.media = null;
          quiet(() => b.src.disconnect(m.out));
          this._startSynthMusic(m);
        });
        return;
      } catch {
        // 미디어 요소 생성 실패 시 합성 드론으로 폴백
      }
    }
    this._startSynthMusic(m);
  }
  _startSynthMusic(m) {
    const c = this.ctx, st = m.st;
    this._to(m.out.gain, st.lv, 0.8); m.s.key = pickOf(st.keys);
    const begin = () => {
      if (m.dead) return; m.t = Math.max(m.t, c.currentTime + 0.1);
      const pump = () => quiet(() => {
        if (!this._off && c.state !== 'running') return;
        const until = this._off ? c.length / c.sampleRate : c.currentTime + 1.6; if (m.t < c.currentTime) m.t = c.currentTime + 0.1; // 탭이 잠들었다 깬 경우
        while (m.t < until && !m.dead) { m.t += st.bar(m.s, (i, n, at, g, len) => this._note(m, i, n, m.t + at, g, len), m.bar++); }
      });
      pump(); if (!this._off) m.tick = setInterval(pump, 300);
    };
    const need = Object.keys(R).filter((n) => n[0] === '_' && st.uses.some((u) => n.startsWith('_' + u)));
    if (this._off) begin(); else Promise.all(need.map((n) => this._later(n, 0))).then(begin);
  }
  _note(m, i, n, at, g, len) {
    const c = this.ctx, roots = { ep: [48, 60, 72], pad: [48, 60, 72], gt: [50, 62, 74], bs: [36], vb: [76] }[i];
    let name = '_' + i, rate = 1; if (roots) { const q = roots.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a)); name += q; rate = 2 ** ((n - q) / 12); } else rate = 1 + (Math.random() - 0.5) * 0.08;
    const b = this._slot(name).b[0] ?? this._now(name, 0), s = c.createBufferSource(), a = c.createGain(), T = Math.max(at + (Math.random() - 0.5) * 0.012, c.currentTime);
    s.buffer = b; s.playbackRate.value = rate; a.gain.setValueAtTime(g * (0.88 + Math.random() * 0.24), T); s.connect(a); let pan = null;
    if (typeof c.createStereoPanner === 'function') { pan = c.createStereoPanner(); pan.pan.value = { ep: ((n % 12) - 6) * 0.04, gt: -0.22, vb: 0.25, shk: 0.35, rim: -0.3, brs: 0.2, pad: ((n % 7) - 3) * 0.12 }[i] ?? 0; a.connect(pan); pan.connect(m.out); } else a.connect(m.out);
    s.start(T); if (len) { a.gain.setTargetAtTime(0, T + len, 0.09); s.stop(T + len + 0.7); }
    m.live.add(s); s.onended = () => { m.live.delete(s); quiet(() => { s.disconnect(); a.disconnect(); pan?.disconnect(); }); };
  }
  // 길이(초). 문 애니메이션을 소리에 맞출 때 쓴다.
  duration(name) { return R[name]?.d ?? 0; }
  // 동영상 녹화용 마스터 오디오 스트림
  stream() {
    if (!this._ready || !this.ctx || !this._master || typeof this.ctx.createMediaStreamDestination !== 'function') return null;
    if (!this._tap) {
      this._tap = this.ctx.createMediaStreamDestination();
      this._master.connect(this._tap);
    }
    return this._tap.stream;
  }
}

/* ---- 음악 규칙: 코드 길 + 가까운 자리바꿈 + 즉흥 가락. 정해진 곡은 없다 ---- */
const pickOf = (a) => a[(Math.random() * a.length) | 0], odds = (p) => Math.random() < p;
const Q = { maj9: [4, 7, 11, 14], m9: [3, 7, 10, 14], dom: [4, 9, 10, 14], six: [4, 7, 9, 14], alt: [4, 8, 10, 13], sus: [5, 7, 10, 14], m11: [3, 5, 10, 14] };
const SC = { maj9: [0, 2, 4, 7, 9, 11], m9: [0, 2, 3, 5, 7, 10], dom: [0, 2, 4, 7, 9, 10], six: [0, 2, 4, 7, 9], alt: [0, 1, 4, 8, 10], sus: [0, 2, 5, 7, 9, 10], m11: [0, 2, 3, 5, 7, 10] };
function chordWalk(s, map, start) { s.at = s.at === undefined ? start : pickOf(map[s.at][2]); const [deg, q] = map[s.at]; return { root: (s.key + deg) % 12, q }; }
function voicing(s, c, lo, hi) { // 앞 코드와 손가락이 가장 덜 움직이는 자리
  let best = null, bs = 1e9; const iv = Q[c.q];
  for (let inv = 0; inv < 4; inv++) for (let oct = 36; oct <= 72; oct += 12) {
    const n = iv.map((x, i) => c.root + oct + (x % 12) + (i < inv ? 12 : 0)).sort((a, b) => a - b); if (n[0] < lo || n[3] > hi) continue;
    const mid = (n[0] + n[1] + n[2] + n[3]) / 4, w = Math.abs(mid - (s.prev ?? (lo + hi) / 2)) + (n[1] - n[0] < 2 ? 1.5 : 0) + (n[3] - n[0] > 16 ? 3 : 0) + Math.random(); if (w < bs) { bs = w; best = n; }
  }
  best ??= iv.map((x) => c.root + 48 + x); s.prev = (best[0] + best[1] + best[2] + best[3]) / 4; return best;
}
function melody(s, c, lo, hi, leap = 2) { // 코드 음계 안에서 한 걸음씩
  const p = []; for (let m = lo; m <= hi; m++) if (SC[c.q].includes((((m - c.root) % 12) + 12) % 12)) p.push(m);
  let i = s.mel === null ? (p.length / 2) | 0 : p.reduce((b, m, q) => (Math.abs(m - s.mel) < Math.abs(p[b] - s.mel) ? q : b), 0);
  i += pickOf([-2, -1, -1, 1, 1, 2]) * (odds(0.12) ? leap : 1); i = i < 0 ? 1 : i >= p.length ? p.length - 2 : i; return (s.mel = p[i]);
}
const low = (r, base = 36) => { let m = base + ((r - base) % 12 + 12) % 12; return m > base + 9 ? m - 12 : m; };
const JAZZ = { I: [0, 'maj9', ['vi', 'IV', 'ii', 'iii']], vi: [9, 'm9', ['ii', 'IV', 'bVI']], ii: [2, 'm9', ['V', 'V', 'Vs']], V: [7, 'dom', ['I', 'I', 'iii']], Vs: [7, 'sus', ['V', 'I']], IV: [5, 'maj9', ['iii', 'iv', 'ii']], iv: [5, 'm9', ['I', 'iii']], iii: [4, 'm9', ['VIa', 'vi']], VIa: [9, 'alt', ['ii']], bVI: [8, 'maj9', ['Vs', 'V']] };
const BOSSA = { I: [0, 'six', ['II', 'ii', 'bii']], II: [2, 'dom', ['ii', 'iv']], ii: [2, 'm9', ['V']], V: [7, 'dom', ['I', 'I', 'iii']], iii: [4, 'm9', ['VIa']], VIa: [9, 'alt', ['ii']], iv: [5, 'm9', ['bVII', 'I']], bVII: [10, 'dom', ['I']], bii: [1, 'maj9', ['ii', 'I']] };
const AIR = { a: [0, 'maj9', ['b', 'c', 'd']], b: [5, 'maj9', ['a', 'd', 'c']], c: [9, 'm11', ['b', 'd']], d: [7, 'sus', ['a', 'c']] };
const DUSK = { a: [0, 'm9', ['b', 'c', 'd']], b: [8, 'maj9', ['c', 'd']], c: [5, 'm9', ['a', 'd', 'b']], d: [10, 'sus', ['a', 'b']] };
const STYLES = {
  lobby: { lv: 1, keys: [0, 3, 5, 8, 10], uses: ['ep', 'bs', 'brs', 'vb'], bar(s, n, i) { // 느린 라운지: 전기 피아노
    const b = 60 / 69, sw = (x) => (Math.floor(x) + (x % 1 ? 0.64 : 0)) * b, c = chordWalk(s, JAZZ, 'I'), v = voicing(s, c, 51, 74);
    v.forEach((m, q) => n('ep', m, q * 0.018, 0.17, b * 2.6)); if (odds(0.55)) { const at = pickOf([2.5, 3, 3.5]); v.slice(1).forEach((m) => n('ep', m, sw(at), 0.1, b * 0.8)); }
    n('bs', low(c.root), 0, 0.13, b * 1.8); if (odds(0.6)) n('bs', low(c.root) + pickOf([7, 7, -5]), sw(pickOf([2, 2.5])), 0.1, b * 1.2);
    if (i > 1) for (const q of [1, 3]) n('brs', 0, q * b, 0.16);
    if (i > 1 && odds(0.62)) { let at = pickOf([0.5, 1, 1.5]); const k = 2 + ((Math.random() * 4) | 0), ins = i % 16 > 8 ? 'vb' : 'ep'; for (let q = 0; q < k && at < 4; q++) { n(ins, melody(s, c, 70, 86), sw(at), 0.2, b * 1.3); at += pickOf([0.5, 0.5, 1, 1.5]); } }
    return 4 * b;
  } },
  elevator: { lv: 0.75, keys: [0, 2, 5, 7, 9], uses: ['gt', 'bs', 'shk', 'rim', 'vb'], bar(s, n, i) { // 가벼운 보사 두 마디씩
    const e = 60 / 122 / 2, c = chordWalk(s, BOSSA, 'I'), v = voicing(s, c, 52, 72), pat = i % 2 ? [1, 4, 7, 10, 14] : [0, 3, 6, 10, 13];
    pat.forEach((q) => v.forEach((m, z) => n('gt', m, q * e + z * 0.006, 0.12, e * (q % 3 ? 1.1 : 1.9))));
    const r = low(c.root); [[0, r], [3, r + 7], [4, r + 7], [7, r], [8, r], [11, r + 7], [12, r + 7]].forEach(([q, m]) => n('bs', m > 48 ? m - 12 : m, q * e, q % 4 ? 0.06 : 0.11, e * 2.6));
    for (let q = 0; q < 16; q++) n('shk', 0, q * e, q % 2 ? 0.1 : 0.18); (i % 2 ? [2, 5, 8, 11, 14] : [0, 3, 6, 10, 12]).forEach((q) => n('rim', 0, q * e, 0.12));
    if (i > 0 && odds(0.75)) { let at = pickOf([0, 1, 2, 3]); while (at < 14) { n('vb', melody(s, c, 69, 86, 3), at * e, 0.3, e * 3); at += pickOf([1, 2, 2, 3, 3, 5]); } }
    return 16 * e;
  } },
  roof: { lv: 1.35, keys: [0, 2, 7, 9], uses: ['pad', 'ep', 'vb'], bar(s, n) { // 듬성듬성한 패드
    const c = chordWalk(s, AIR, 'a'), v = voicing(s, c, 50, 74); n('pad', low(c.root, 43), 0, 0.16); v.forEach((m, q) => n('pad', m, q * 0.35, 0.17));
    let at = 1.5 + Math.random() * 2; while (at < 7) { if (odds(0.7)) { const m = melody(s, c, 72, 88); n(odds(0.5) ? 'ep' : 'vb', m, at, 0.12); if (odds(0.3)) n('ep', m, at + 0.75, 0.05); } at += 0.8 + Math.random() * 2.2; }
    return 7.6;
  } },
  night: { lv: 1.35, keys: [9, 0, 2, 4], uses: ['pad', 'ep'], bar(s, n) { // 야근하는 밤
    const c = chordWalk(s, DUSK, 'a'), v = voicing(s, c, 48, 70); n('pad', low(c.root, 41), 0, 0.2); v.slice(0, 3).forEach((m, q) => n('pad', m, 0.3 + q * 0.4, 0.15));
    const a = [...v, v[1] + 12]; let at = 0.9; for (let q = 0; q < 5; q++) { if (odds(0.72)) n('ep', a[odds(0.8) ? q : (Math.random() * 5) | 0], at, 0.12); at += pickOf([0.55, 0.55, 1.1]); }
    if (odds(0.4)) n('ep', melody(s, c, 69, 81), 5.2, 0.09);
    return 8.2;
  } },
  horror: { lv: 1.15, keys: [1, 4, 6, 9], uses: ['pad', 'bs', 'ep'], bar(s, n, i) { // 새벽 04:04 정전 사옥: 저음 드론 + 불협화음 단음
    const r = 36 + (s.key % 6);
    n('bs', r, 0, 0.18, 6.4);
    n('pad', r + 12, 0.4, 0.14, 5.8);
    if (odds(0.65)) n('pad', r + pickOf([13, 18, 19]), 1.6, 0.09, 4.6); // 단2도·증4도 긴장음
    if (odds(0.55)) {
      const base = r + 36 + pickOf([0, 1, 3, 6, 7]);
      n('ep', base, 2.2 + Math.random() * 1.4, 0.08, 2.8);
      if (odds(0.5)) n('ep', base + pickOf([-1, 1, 6]), 4.4 + Math.random() * 1.2, 0.06, 2.4);
    }
    if (i % 3 === 2 && odds(0.45)) n('bs', r + 1, 5.2, 0.11, 2.6);
    return 7.4;
  } },
};
for (const o of [R, ROOMS, STYLES]) Object.setPrototypeOf(o, null); // "constructor" 같은 이름이 걸리지 않게
