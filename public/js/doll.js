// 기본 종이인형 캐릭터: 캔버스 2D만으로 그리는 SD 캐릭터 + 커스터마이즈 데이터
// 모든 그림은 코드로 직접 그린 오리지널 (외부 이미지 없음)

export const DOLL_W = 512, DOLL_H = 768;
export const DOLL_STATES = ['idle', 'walk1', 'walk2', 'run', 'back', 'backwalk1', 'backwalk2', 'jump', 'sit', 'joy', 'sad', 'angry', 'surprise', 'shy', 'sleep', 'dance', 'bow', 'wave'];

// ───────── 파츠 목록 ─────────
const opts = (...a) => a.map((label, v) => ({ v, label }));
const DARKS = ['#212227', '#2b2e3a', '#3a3f52', '#4a3b3a', '#2f4a44', '#28406b', '#6b2f3c', '#5a4a78', '#6f7685', '#a88d6c', '#d9cdb8', '#e9e9ee', '#c9808f', '#7fa3c7', '#8fae8b'];
const HAIRS = ['#35303c', '#4a3230', '#6d4632', '#96643f', '#c08a52', '#e6c07a', '#f3e6cf', '#d9dbe6', '#8d93a6', '#a33c36', '#e0744f', '#e88fa8', '#9a78c9', '#4c6fb8', '#5fb0c4', '#5d9a72'];
export const LOOK_PARTS = [
  { key: 'skin', label: '피부', type: 'color', palette: ['#fff0e6', '#ffe3d1', '#f9d3b8', '#efbd98', '#d99f76', '#b97b54', '#8f5a3c', '#643d2b'] },
  { key: 'bangs', label: '앞머리', type: 'choice', options: opts('옆가르마', '내린 앞머리', '넘긴 머리', '곱슬', '가운데 가르마', '삐죽 머리', '아주 짧게', '일자 앞머리', '한쪽 가림') },
  { key: 'hairBack', label: '뒷머리', type: 'choice', options: opts('짧게', '단발', '긴 생머리', '포니테일', '당고', '긴 웨이브', '양갈래', '울프컷') },
  { key: 'hairColor', label: '머리색', type: 'color', palette: HAIRS },
  { key: 'hairTone', label: '투톤 염색', type: 'choice', options: opts('없음', '끝부분', '안쪽', '브리지') },
  { key: 'toneColor', label: '투톤 색', type: 'color', palette: HAIRS },
  { key: 'eyes', label: '눈매', type: 'choice', options: opts('동그란 눈', '올라간 눈', '처진 눈', '나른한 눈', '또렷한 눈', '초롱초롱', '작은 눈동자') },
  { key: 'eyeColor', label: '눈동자 색', type: 'color', palette: ['#6b4433', '#3b3340', '#a9743a', '#d59a2e', '#4d8a5c', '#3f8f9c', '#3f6fc0', '#7b5bbd', '#b8485a', '#d9799a', '#8a93a5'] },
  { key: 'brows', label: '눈썹', type: 'choice', options: opts('부드러운', '일자', '가는 아치', '진한') },
  { key: 'mouth', label: '입', type: 'choice', options: opts('미소', '무표정', '고양이 입', '송곳니') },
  { key: 'face', label: '얼굴 포인트', type: 'choice', options: opts('없음', '주근깨', '점', '홍조', '반창고') },
  { key: 'glasses', label: '안경', type: 'choice', options: opts('없음', '동그란 안경', '네모 안경', '반무테', '선글라스') },
  { key: 'outfit', label: '옷', type: 'choice', options: opts('정장', '셔츠', '조끼', '걷은 셔츠', '롱코트', '가디건', '후드티', '치마 정장', '멜빵', '더블 정장') },
  { key: 'outfitColor', label: '옷 색', type: 'color', palette: DARKS },
  { key: 'shirtColor', label: '셔츠 색', type: 'color', palette: ['#fbfbff', '#f3ead9', '#d5e4f5', '#f6d9df', '#d9ead8', '#d8d2ea', '#8c93a3', '#34363f'] },
  { key: 'tieColor', label: '넥타이 색', type: 'color', palette: ['#1c1c20', '#a5303a', '#2f4f9a', '#2f7058', '#c99a35', '#6d4a94', '#d77a94', '#7a828f'] },
  { key: 'bottom', label: '하의', type: 'choice', options: opts('바지', '주름치마', '반바지', '통바지') },
  { key: 'bottomColor', label: '하의 색', type: 'color', palette: DARKS },
  { key: 'shoes', label: '신발', type: 'choice', options: opts('구두', '운동화', '부츠', '로퍼') },
  { key: 'shoeColor', label: '신발 색', type: 'color', palette: ['#1f1f23', '#5a3626', '#8c5a38', '#f1f1f4', '#a5303a', '#2f4f9a', '#6f7685'] },
  { key: 'hat', label: '머리 장식', type: 'choice', options: opts('없음', '고양이 귀', '토끼 귀', '베레모', '헤드폰', '리본', '캡 모자', '작은 왕관', '천사 고리') },
  { key: 'hatColor', label: '장식 색', type: 'color', palette: ['#2b2e3a', '#f4f1ee', '#a5303a', '#e88fa8', '#e2b23c', '#3f6fc0', '#4d8a5c', '#7b5bbd', '#96643f'] },
  { key: 'item', label: '소지품', type: 'choice', options: opts('없음', '사원증', '토트백', '태블릿', '커피') },
  { key: 'body', label: '체형', type: 'choice', options: opts('슬림', '보통') },
];

const DEFAULTS = {
  skin: '#ffe3d1', bangs: 0, hairBack: 0, hairColor: '#35303c', hairTone: 0, toneColor: '#8d93a6', eyes: 0, eyeColor: '#6b4433', brows: 0, mouth: 0, face: 0, glasses: 0,
  outfit: 0, outfitColor: '#212227', shirtColor: '#fbfbff', tieColor: '#1c1c20', bottom: 0, bottomColor: '#212227', shoes: 0, shoeColor: '#1f1f23', hat: 0, hatColor: '#2b2e3a', item: 0, body: 0,
};
export const defaultLook = () => ({ ...DEFAULTS });
export const cleanLook = (obj) => {
  const o = obj && typeof obj === 'object' ? obj : {}, r = {};
  for (const p of LOOK_PARTS) {
    const v = Object.prototype.hasOwnProperty.call(o, p.key) ? o[p.key] : undefined;
    if (p.type === 'color') r[p.key] = typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : DEFAULTS[p.key];
    else r[p.key] = Number.isInteger(v) && p.options.some((q) => q.v === v) ? v : DEFAULTS[p.key];
  }
  if (typeof o.dir === 'string' && /^[lfr-]{1,24}$/.test(o.dir)) r.dir = o.dir; // 올린 그림이 보는 쪽 (rear.js)
  if (typeof o.adj === 'string' && o.adj.length <= 360 && /^([a-z0-9]{2,10}:\d{2,3},-?\d{1,3},-?\d{1,3}(;|$))*$/.test(o.adj)) r.adj = o.adj; // 올린 그림 개별 크기·위치 (rear.js)
  return r;
};
export const randomLook = (rnd = Math.random) => {
  const r = {}, pick = (a) => a[Math.min(a.length - 1, Math.floor(rnd() * a.length))];
  for (const p of LOOK_PARTS) r[p.key] = p.type === 'color' ? pick(p.palette) : pick(p.options).v;
  // 너무 어수선하지 않게 확률 조정
  if (rnd() < 0.45) r.hairColor = pick(HAIRS.slice(0, 6));
  if (rnd() < 0.55) r.hairTone = 0;
  if (rnd() < 0.5) r.glasses = 0;
  if (rnd() < 0.45) r.hat = 0;
  if (rnd() < 0.4) r.face = 0;
  // 회사 색이 흑백이라 검은 정장, 흰 셔츠, 검은 넥타이가 가장 흔하다
  if (rnd() < 0.55) r.outfitColor = pick(['#212227', '#212227', '#6f7685', '#e9e9ee']);
  if (rnd() < 0.5) r.tieColor = '#1c1c20';
  if (rnd() < 0.6) r.shirtColor = '#fbfbff';
  if (rnd() < 0.6) r.bottomColor = r.outfitColor;
  return r;
};

// ───────── 색 도구 ─────────
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hex = (a) => '#' + a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => v + (q[i] - v) * t)); };
const mul = (a, k) => hex(rgb(a).map((v) => v * k));
const rgba = (h, a) => { const p = rgb(h); return `rgba(${p[0]},${p[1]},${p[2]},${a})`; };
const vivid = (h, k) => { const p = rgb(h), m = (p[0] + p[1] + p[2]) / 3; return hex(p.map((v) => m + (v - m) * k)); };
const lum = (h) => { const p = rgb(h); return (p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11) / 255; };
const toneCache = new Map();
function tones(h) {
  let t = toneCache.get(h);
  if (t) return t;
  const l = lum(h);
  t = {
    b: h, l,
    s: mix(mul(h, 0.72 + 0.17 * l), '#4a4488', 0.15),
    s2: mix(mul(h, 0.52 + 0.2 * l), '#38306a', 0.2),
    h: mix(h, '#ffffff', l < 0.3 ? 0.17 : 0.34),
    h2: mix(h, '#ffffff', l < 0.3 ? 0.34 : 0.62),
    lap: mix(h, '#ffffff', l < 0.3 ? 0.11 : 0.15),
    ln: mix(mul(h, 0.3), '#17101f', 0.62),
    in: l < 0.25 ? mix(mul(h, 0.3), '#0c0a14', 0.5) : mix(mul(h, 0.42), '#2a1c33', 0.45),
  };
  if (toneCache.size > 300) toneCache.clear();
  toneCache.set(h, t);
  return t;
}
// 머리카락: 어두운 색은 푸른 윤기, 밝은 색은 따뜻한 그림자
function hairTones(h) {
  const t = tones(h), l = t.l;
  return { ...t, s: mix(mul(vivid(h, 1.15), 0.7 + 0.12 * l), '#5a3470', 0.14), h: l < 0.25 ? mix(h, '#8d9be0', 0.4) : mix(h, '#fff4e4', 0.42), h2: l < 0.25 ? mix(h, '#c9d4ff', 0.62) : mix(h, '#ffffff', 0.72), in: l < 0.25 ? '#120e18' : mix(mul(vivid(h, 1.2), 0.42), '#3a1c30', 0.35) };
}
function skinTones(h) {
  const l = lum(h);
  return { b: h, l, s: mix(mul(h, 0.9), '#d4544e', l > 0.6 ? 0.2 : 0.14), s2: mix(mul(h, 0.8), '#a83e48', 0.22), h: mix(h, '#ffffff', 0.5), h2: '#ffffff', ln: mix(mul(h, 0.36), '#431a1e', 0.5), in: mix(mul(h, 0.55), '#8a3030', 0.4) };
}

// ───────── 그리기 도구 ─────────
let c = null;      // 현재 컨텍스트
let W = false;     // true면 흰 스티커 테두리만 그리는 단계
const EDGE = 7;    // 흰 테두리 두께
const WHITE = '#ffffff';
const TAU = Math.PI * 2, D = Math.PI / 180;
const lerp = (a, b, t) => a + (b - a) * t;

const pathCache = new Map();
function parse(s) {
  let r = pathCache.get(s);
  if (r) return r;
  r = [];
  for (const m of s.matchAll(/([MLCQZ])([^MLCQZ]*)/g)) r.push([m[1], (m[2].match(/-?\d*\.?\d+/g) || []).map(Number)]);
  if (pathCache.size > 900) pathCache.clear();
  pathCache.set(s, r);
  return r;
}
function trace(p) {
  c.beginPath();
  addPath(p);
}
function addPath(p) {
  if (typeof p === 'function') return p();
  for (const [k, a] of parse(p)) {
    if (k === 'M') c.moveTo(a[0], a[1]);
    else if (k === 'L') for (let i = 0; i < a.length; i += 2) c.lineTo(a[i], a[i + 1]);
    else if (k === 'C') for (let i = 0; i < a.length; i += 6) c.bezierCurveTo(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5]);
    else if (k === 'Q') for (let i = 0; i < a.length; i += 4) c.quadraticCurveTo(a[i], a[i + 1], a[i + 2], a[i + 3]);
    else c.closePath();
  }
}
// 면 + 외곽선. 채움을 살짝 왼쪽 위로 밀어 오른쪽 아래 선이 굵어지게 한다
function shape(p, t, { lw = 3.2, line = t.ln, stroke = p, fill = t.b, in: inner, noLine = false } = {}) {
  if (W) {
    trace(p); c.fillStyle = WHITE; c.strokeStyle = WHITE; c.lineWidth = (lw + EDGE) * 2 - 2; c.fill(); c.stroke();
    return;
  }
  if (!noLine) { trace(stroke); c.strokeStyle = line; c.lineWidth = lw * 2; c.stroke(); }
  c.save();
  if (!noLine) c.translate(-0.55, -0.6);
  trace(p); c.fillStyle = fill; c.fill();
  if (inner) { c.clip(); inner(); }
  c.restore();
}
const flat = (p, col) => { if (W) return; trace(p); c.fillStyle = col; c.fill(); };
const ell = (x, y, rx, ry, col, rot = 0) => { if (W) return; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fillStyle = col; c.fill(); };
// 붓선: 양 끝이 가늘어지는 선. pts = 2차(6개) 또는 3차(8개) 베지어
function brush(pts, w, col, a = 0, b = 0, peak = 0.5) {
  if (W) return;
  const n = 11, L = [], R = [], cu = pts.length === 8;
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    let x, y, dx, dy;
    if (cu) {
      x = u * u * u * pts[0] + 3 * u * u * t * pts[2] + 3 * u * t * t * pts[4] + t * t * t * pts[6];
      y = u * u * u * pts[1] + 3 * u * u * t * pts[3] + 3 * u * t * t * pts[5] + t * t * t * pts[7];
      dx = u * u * (pts[2] - pts[0]) + 2 * u * t * (pts[4] - pts[2]) + t * t * (pts[6] - pts[4]);
      dy = u * u * (pts[3] - pts[1]) + 2 * u * t * (pts[5] - pts[3]) + t * t * (pts[7] - pts[5]);
    } else {
      x = u * u * pts[0] + 2 * u * t * pts[2] + t * t * pts[4];
      y = u * u * pts[1] + 2 * u * t * pts[3] + t * t * pts[5];
      dx = u * (pts[2] - pts[0]) + t * (pts[4] - pts[2]);
      dy = u * (pts[3] - pts[1]) + t * (pts[5] - pts[3]);
    }
    const d = Math.hypot(dx, dy) || 1;
    const k = t < peak ? a + (1 - a) * Math.sin((t / peak) * Math.PI / 2) : b + (1 - b) * Math.sin(((1 - t) / (1 - peak)) * Math.PI / 2);
    const h = (w * k) / 2;
    L.push(x - (dy / d) * h, y + (dx / d) * h);
    R.push(x + (dy / d) * h, y - (dx / d) * h);
  }
  c.beginPath(); c.moveTo(L[0], L[1]);
  for (let i = 2; i < L.length; i += 2) c.lineTo(L[i], L[i + 1]);
  for (let i = R.length - 2; i >= 0; i -= 2) c.lineTo(R[i], R[i + 1]);
  c.closePath(); c.fillStyle = col; c.fill();
  if (a > 0.5) { c.beginPath(); c.arc(pts[0], pts[1], w * a / 2, 0, TAU); c.fill(); }
  if (b > 0.5) { c.beginPath(); c.arc(pts[pts.length - 2], pts[pts.length - 1], w * b / 2, 0, TAU); c.fill(); }
}
// 둥근 막대들의 합집합 (손가락, 곱슬머리 등) segs = [x0,y0,x1,y1,w]
function blobs(segs, t, lw = 2.8, extra = null) {
  const run = (add, col) => {
    c.strokeStyle = col; c.fillStyle = col;
    for (const s of segs) {
      if (s.length === 3) { c.beginPath(); c.arc(s[0], s[1], s[2] + add / 2, 0, TAU); c.fill(); continue; }
      c.lineWidth = s[4] + add; c.beginPath(); c.moveTo(s[0], s[1]);
      if (s.length > 5) c.quadraticCurveTo(s[5], s[6], s[2], s[3]); else c.lineTo(s[2], s[3]);
      c.stroke();
    }
    if (extra) { trace(extra); c.lineWidth = add; if (add > 0) c.stroke(); c.fill(); }
  };
  if (W) return run((lw + EDGE) * 2 - 2, WHITE);
  run(lw * 2, t.ln); c.save(); c.translate(-0.4, -0.5); run(0, t.b); c.restore();
}
const at = (x, y, rot, f, sx = 1, sy = 1) => { c.save(); c.translate(x, y); if (rot) c.rotate(rot); if (sx !== 1 || sy !== 1) c.scale(sx, sy); f(); c.restore(); };

// 관절 뼈대: 어깨-팔꿈치-손목을 부드럽게 이은 중심선
function bone(p0, p1, p2, soft = 0.5) {
  const pts = [], a = [lerp(p1[0], p0[0], soft), lerp(p1[1], p0[1], soft)], b = [lerp(p1[0], p2[0], soft), lerp(p1[1], p2[1], soft)];
  for (let i = 0; i < 4; i++) pts.push([lerp(p0[0], a[0], i / 4), lerp(p0[1], a[1], i / 4)]);
  for (let i = 0; i <= 8; i++) { const t = i / 8, u = 1 - t; pts.push([u * u * a[0] + 2 * u * t * p1[0] + t * t * b[0], u * u * a[1] + 2 * u * t * p1[1] + t * t * b[1]]); }
  for (let i = 1; i <= 4; i++) pts.push([lerp(b[0], p2[0], i / 4), lerp(b[1], p2[1], i / 4)]);
  let len = 0; const S = [0];
  for (let i = 1; i < pts.length; i++) { len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); S.push(len); }
  const at = (t) => {
    const s = t * len; let i = 1; while (i < S.length - 1 && S[i] < s) i++;
    const k = (s - S[i - 1]) / (S[i] - S[i - 1] || 1), p = pts[i - 1], q = pts[i], e = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 2, 0)];
    const dx = lerp(q[0] - o[0], e[0] - p[0], k), dy = lerp(q[1] - o[1], e[1] - p[1], k), d = Math.hypot(dx, dy) || 1;
    return { x: lerp(p[0], q[0], k), y: lerp(p[1], q[1], k), nx: -dy / d, ny: dx / d };
  };
  return { at, len };
}
const smooth = (P, first) => {
  if (first) c.moveTo(P[0][0], P[0][1]); else c.lineTo(P[0][0], P[0][1]);
  for (let i = 1; i < P.length - 1; i++) c.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2);
  c.lineTo(P[P.length - 1][0], P[P.length - 1][1]);
};
// 뼈대를 따라가는 천/살. ws = [[t,반폭]...]
function tube(b, t0, t1, ws, t, { lw = 3.2, capped = false, bulge = 3, fill, shade = true, extra, round = 0, outer = 0 } = {}) {
  const width = (u) => { let i = 1; while (i < ws.length - 1 && ws[i][0] < u) i++; const p = ws[i - 1], q = ws[i], k = Math.max(0, Math.min(1, (u - p[0]) / (q[0] - p[0]))); const w = lerp(p[1], q[1], k * k * (3 - 2 * k)); if (!round || u >= round) return w; const z = 1 - (u + 0.012) / (round + 0.012); return w * Math.sqrt(Math.max(0, 1 - z * z)); };
  const N = round ? 16 : 12, A = [], B = [], M = [];
  let sg = 0;
  for (let i = 0; i <= N; i++) {
    const u = round && i < 5 ? lerp(t0, t1, [0, 0.014, 0.045, 0.1, 0.165][i]) : lerp(t0, t1, i / N), p = b.at(u), w = width(u);
    A.push([p.x + p.nx * w, p.y + p.ny * w]); B.push([p.x - p.nx * w, p.y - p.ny * w]);
    sg += p.nx * 0.8 + p.ny * 0.6;
    M.push([p, w]);
  }
  const Br = [...B].reverse(), e = b.at(t1), ex = e.ny * bulge, ey = -e.nx * bulge;
  const body = () => { smooth(A, true); c.quadraticCurveTo(e.x + ex * 2, e.y + ey * 2, Br[0][0], Br[0][1]); smooth(Br); c.closePath(); };
  const k0 = Math.abs(outer) > 1 ? 2 : 1, cA = outer < 0 ? k0 : 5, cB = outer > 0 ? k0 : 5, A2 = outer ? A.slice(cA) : A, Br2 = outer ? Br.slice(0, Br.length - cB) : Br;
  const line = capped ? body : () => { smooth(A2, true); c.quadraticCurveTo(e.x + ex * 2, e.y + ey * 2, Br[0][0], Br[0][1]); smooth(Br2); };
  shape(body, t, {
    lw, stroke: line, fill: fill || t.b, in: () => {
      if (shade) {
        const s = sg > 0 ? 1 : -1; // 빛은 왼쪽 위에서
        const I = M.map(([p, w], i) => [p.x + p.nx * w * s * (0.42 + 0.1 * Math.sin(i * 1.3)), p.y + p.ny * w * s * (0.42 + 0.1 * Math.sin(i * 1.3))]);
        c.beginPath(); smooth(I, true); smooth(M.map(([p, w]) => [p.x + p.nx * w * s * 1.4, p.y + p.ny * w * s * 1.4]).reverse()); c.closePath(); c.fillStyle = t.s; c.fill();
      }
      if (extra) extra();
    },
  });
}

// ───────── 머리카락 데이터 (목 관절이 원점, 턱 y=-8, 눈 y=-84, 정수리 y=-240) ─────────
const DOME = 'C 126,-176 86,-243 0,-243 C -86,-243 -126,-176 ';
// 앞머리: s 시작점, e 끝점, f = [끝x,끝y,골x,골y]..., p = 가르마
const part = (x) => `C 128,-176 92,-247 ${x + 13},-247 Q ${x + 2},-247 ${x},-237 Q ${x - 3},-246 ${x - 12},-246 C ${x < 0 ? -92 : -70},-243 -128,-176 `;
const BANGS = [
  { p: [-38, -236], s: [-109, -116], e: [109, -116], f: [[-108, -30, -84, -100], [-86, -84, -66, -146], [-72, -114, -38, -190], [18, -112, 21, -150], [54, -98, 56, -142], [80, -84, 82, -108], [110, -28]], top: part(-38) },
  { p: [4, -238], s: [-109, -116], e: [109, -116], f: [[-108, -32, -84, -104], [-78, -94, -68, -140], [-56, -106, -44, -148], [-24, -109, -12, -150], [2, -114, 16, -150], [40, -105, 46, -146], [70, -100, 74, -138], [88, -86, 84, -104], [109, -34]] },
  { p: [70, -262], s: [-104, -110], e: [106, -110], f: [[-99, -66, -90, -130], [-78, -152, -62, -174], [-34, -176, -20, -184], [14, -178, 46, -178], [66, -118, 74, -160], [84, -146, 92, -124], [101, -64]], top: 'C 130,-170 118,-250 42,-264 C -30,-274 -92,-248 -106,-198 C -113,-168 -110,-134 ', back: 1 },
  { curly: 1, p: [0, -236], s: [-109, -112], e: [109, -112] },
  { p: [0, -237], s: [-109, -116], e: [109, -116], f: [[-108, -18, -84, -90], [-82, -66, -72, -114], [-64, -108, 0, -198], [62, -106, 72, -114], [82, -62, 84, -88], [109, -20]], top: part(0) },
  { p: [-6, -238], s: [-108, -116], e: [108, -116], f: [[-114, -42, -92, -106], [-86, -80, -72, -138], [-58, -106, -44, -150], [-28, -112, -14, -154], [16, -100, 26, -150], [58, -103, 62, -142], [90, -80, 90, -110], [115, -46]], spikes: [[134, -166, 112, -184], [130, -230, 82, -224], [80, -280, 32, -247], [6, -288, -20, -247], [-68, -274, -68, -230], [-124, -232, -104, -186], [-128, -160]] },
  { buzz: 1, p: [0, -230], s: [-99, -112], e: [99, -112], f: [[-95, -84, -87, -132], [-80, -150, -62, -170], [-20, -180, 0, -178], [34, -180, 62, -170], [80, -150, 87, -132], [95, -84]], top: 'C 107,-178 72,-231 0,-231 C -72,-231 -107,-178 ' },
  { p: [0, -240], s: [-110, -116], e: [110, -116], f: [[-114, -2, -86, 2], [-80, -100, -76, -110], [-52, -106, -48, -114], [-22, -105, -18, -113], [10, -105, 14, -113], [42, -106, 46, -114], [78, -108, 82, -100], [88, 2, 88, 2], [114, -2]], blunt: 1 },
  { p: [56, -236], s: [-109, -116], e: [109, -116], f: [[-112, -14, -98, -66], [-88, -22, -70, -66], [-52, -34, -34, -92], [-10, -78, 4, -124], [22, -112, 56, -186], [84, -92, 90, -122], [107, -26]], top: part(56) },
];
// 뒷머리: d = 전체 윤곽(뒤에서 본 모습 기준), v = 머릿결 골, y = 투톤 범위
const TOP = 'C 126,-176 86,-243 0,-243 C -86,-243 -126,-176 -108,-120 Z';
const TOPL = 'C 108,-186 84,-243 0,-243 C -84,-243 -108,-186 -110,-120 Z';
const SHORT = { d: 'M-108,-120 C-113,-88 -108,-64 -97,-46 C-92,-52 -90,-56 -86,-60 C-82,-46 -72,-36 -58,-28 C-55,-36 -50,-42 -44,-46 C-36,-32 -18,-24 -2,-23 C-2,-32 2,-38 8,-43 C20,-31 38,-27 54,-29 C53,-38 57,-46 64,-52 C74,-45 86,-44 99,-48 C108,-64 113,-88 108,-120 ' + TOP, v: [[-86, -60], [-44, -46], [8, -43], [64, -52]], y: [-130, -30] };
const TIED = { d: 'M-108,-120 C-110,-88 -100,-62 -80,-44 C-50,-22 -20,-16 0,-16 C24,-16 52,-24 80,-44 C100,-62 110,-88 108,-120 ' + TOP, v: [], y: [-400, -390], tied: 1 };
const BACKS = [
  SHORT,
  { d: 'M-110,-120 C-114,-88 -136,-44 -122,-6 C-116,2 -104,8 -92,8 C-92,2 -88,-4 -84,-8 C-74,6 -52,14 -34,14 C-34,6 -32,0 -28,-4 C-14,10 8,16 28,14 C26,6 28,-2 32,-6 C46,8 70,14 92,8 C92,2 94,-4 96,-10 C104,2 112,4 122,-4 C136,-44 114,-88 110,-120 ' + TOPL, v: [[-84, -8], [-28, -4], [32, -6], [96, -10]], y: [-90, 10] },
  { d: 'M-110,-120 C-114,-60 -126,20 -124,132 C-114,142 -104,146 -94,146 C-94,136 -92,128 -90,120 C-78,142 -58,154 -38,156 C-38,144 -36,134 -32,126 C-16,146 6,158 26,156 C26,144 28,134 32,124 C46,142 66,150 86,148 C86,138 90,128 94,120 C102,132 112,138 122,132 C126,20 114,-60 110,-120 ' + TOPL, v: [[-90, 120], [-32, 126], [32, 124], [94, 120]], y: [-20, 150] },
  { ...TIED, tail: 1 },
  { ...TIED, bun: 1 },
  { d: 'M-110,-120 C-114,-92 -122,-64 -132,-36 C-146,-8 -124,20 -138,50 C-150,78 -130,96 -128,120 C-114,130 -100,128 -90,118 C-88,110 -90,104 -86,98 C-78,124 -56,140 -34,138 C-38,126 -34,116 -28,108 C-14,132 12,142 32,136 C28,124 32,114 38,106 C50,128 72,134 90,124 C88,114 90,106 94,100 C104,118 120,122 130,112 C136,92 146,76 136,50 C126,20 146,-8 132,-36 C122,-64 114,-92 110,-120 ' + TOPL, v: [[-86, 98], [-28, 108], [38, 106], [94, 100]], y: [-30, 130], wavy: 1 },
  { ...TIED, twin: 1 },
  { d: 'M-110,-120 C-114,-94 -124,-68 -140,-52 C-128,-50 -122,-54 -116,-58 C-118,-32 -122,-8 -138,8 C-120,14 -106,6 -96,-6 C-94,16 -86,34 -72,48 C-66,34 -58,22 -50,14 C-40,34 -20,52 0,56 C0,40 6,26 14,16 C26,36 46,48 66,50 C64,34 74,14 94,-6 C104,8 120,14 140,8 C124,-8 118,-32 116,-58 C122,-54 130,-50 142,-54 C124,-68 114,-94 110,-120 ' + TOPL, v: [[-96, -6], [-50, 14], [14, 16], [94, -6], [-116, -58], [116, -58]], y: [-70, 50] },
];

let L = null, K = null; // 현재 외형, 색 묶음

const proj = (x, th, R = 124) => R * Math.sin(Math.asin(Math.max(-0.97, Math.min(0.97, x / R))) + th);

// 머릿결 색 입히기 (투톤)
function hairFill(y0, y1) {
  if (L.hairTone !== 1) return;
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, rgba(K.tone.b, 0)); g.addColorStop(0.75, rgba(K.tone.b, 0.95));
  c.fillStyle = g; c.fillRect(-260, y0, 520, 700);
}
// 윤기 띠
function shine(cy, wid, curve, tn, skip = 999) {
  const up = [9, 15, 10, 17, 12, 14, 8], dn = [15, 24, 17, 28, 20, 25, 13], n = up.length;
  const Y = (x) => cy + (x / wid) * (x / wid) * curve;
  for (const [a, b] of [[-wid, Math.min(wid, skip - 9)], [Math.max(-wid, skip + 9), wid]]) {
    if (b - a < 20) continue;
    const m = Math.max(3, Math.round(((b - a) / (2 * wid)) * n)), st = (b - a) / m;
    c.beginPath(); c.moveTo(a, Y(a));
    for (let i = 0; i < m; i++) { const x = a + i * st, k = Math.sin(((i + 0.5) / m) * Math.PI) * 0.5 + 0.5; c.quadraticCurveTo(x + st * 0.35, Y(x) - up[i % n] * k, x + st * 0.62, Y(x + st * 0.6) - up[i % n] * k); c.quadraticCurveTo(x + st * 0.8, Y(x + st) - 2, x + st, Y(x + st) - 1); }
    for (let i = m - 1; i >= 0; i--) { const x = a + i * st, k = Math.sin(((i + 0.5) / m) * Math.PI) * 0.6 + 0.4; c.quadraticCurveTo(x + st * 0.72, Y(x + st) + dn[(i + 3) % n] * k * 0.7, x + st * 0.42, Y(x + st * 0.4) + dn[(i + 3) % n] * k); c.quadraticCurveTo(x + st * 0.3, Y(x) + 5, x, Y(x) + 2); }
    c.closePath(); c.fillStyle = rgba(tn.h, 0.85); c.fill();
  }
}

const CURL_F = [[-104, -62, 17], [-110, -92, 21], [-106, -128, 24], [-88, -166, 27], [-62, -198, 29], [-26, -214, 31], [14, -216, 31], [52, -204, 30], [84, -174, 28], [104, -134, 25], [110, -96, 21], [104, -64, 17], [-78, -128, 20], [-52, -142, 22], [-22, -138, 21], [10, -144, 23], [40, -138, 21], [70, -130, 21], [0, -180, 40], [-46, -176, 34], [46, -174, 34], [-66, -160, 23], [-34, -176, 25], [2, -180, 26], [38, -174, 25], [68, -156, 22]];
function curls(list, tn) {
  blobs(list, tn, 3);
  if (W) return;
  for (let i = 0; i < list.length; i++) {
    const [x, y, r] = list[i];
    if (r > 32) continue;
    const s = i % 2 ? -1 : 1;
    brush([x + r * 0.78, y - r * 0.3, x + r * 0.85, y + r * 0.8, x - r * 0.3, y + r * 0.78], r * 0.42, tn.s, 0, 0);
    brush([x - s * r * 0.8, y + r * 0.1, x - s * r * 0.5, y + r * 1.15, x + s * r * 0.45, y + r * 0.72], 2.8, tn.in, 0, 0);
    brush([x + s * r * 0.45, y + r * 0.72, x + s * r * 0.95, y + r * 0.1, x + s * r * 0.3, y - r * 0.18], 2.5, tn.in, 0.5, 0);
    brush([x - r * 0.62, y - r * 0.1, x - r * 0.5, y - r * 0.68, x + r * 0.15, y - r * 0.66], r * 0.26, i % 3 ? tn.h : tn.h2, 0, 0);
  }
}

function bangsPath(def, th, dy, mode) {
  const X = (x) => proj(x, th, 132), Y = (y) => y + dy * Math.max(0, Math.min(1, (y + 243) / 100));
  return () => {
    let [x, y] = def.s;
    c.moveTo(x, y);
    const F = def.f;
    for (let i = 0; i < F.length; i++) {
      const [tx, ty, vx = def.e[0], vy = def.e[1]] = F[i];
      const a = X(x), b = i ? Y(y) : y, tX = X(tx), tY = Y(ty), vX = i === F.length - 1 ? vx : X(vx), vY = i === F.length - 1 ? vy : Y(vy);
      if (def.blunt && i > 0 && i < F.length - 1) { c.lineTo(X(x + (tx - x) * 0.12), Y(ty - 2)); c.lineTo(tX, tY); c.lineTo(vX, vY); } else {
        const s = Math.sign(tx - (x + vx) / 2 || 1);
        c.bezierCurveTo(lerp(a, tX, 0.02) - s * 3, lerp(b, tY, 0.45), lerp(a, tX, 0.45) - s * 3, lerp(b, tY, 0.84), tX, tY);
        c.bezierCurveTo(lerp(tX, vX, 0.3) + s, lerp(tY, vY, 0.28), lerp(tX, vX, 0.86), lerp(tY, vY, 0.55), vX, vY);
      }
      x = vx; y = vy;
    }
    if (mode === 'low') return;
    if (def.spikes) {
      let px = def.e[0], py = def.e[1];
      for (const [tx, ty, vx = def.s[0], vy = def.s[1]] of def.spikes) {
        c.quadraticCurveTo(lerp(px, tx, 0.62), lerp(py, ty, 0.3), tx, ty);
        c.quadraticCurveTo(lerp(tx, vx, 0.55), lerp(ty, vy, 0.75), vx, vy);
        px = vx; py = vy;
      }
    } else addPath((def.top || DOME) + def.s.join(','));
    c.closePath();
  };
}
function drawBangs(th, pitch) {
  let def = BANGS[L.bangs]; const H = K.hair;
  if (def.spikes && (L.hat === 3 || L.hat === 6)) def = { ...def, spikes: null }; // 모자를 쓰면 삐죽한 윗머리는 눌린다
  if (def.curly) {
    curls(CURL_F.map(([x, y, r]) => [proj(x, th * 0.8, 150), y + pitch * 0.5 * (y > -160 ? 1 : 0.2), r]), H);
    return;
  }
  const X = (x) => proj(x, th, 132), Y = (y) => y + pitch * 0.8 * Math.max(0, Math.min(1, (y + 243) / 100));
  const path = bangsPath(def, th, pitch * 0.8);
  const P = [X(def.p[0]) + 0, def.p[1] + pitch * 0.25];
  shape(path, H, {
    lw: 3.4, in: () => {
      hairFill(-150 + pitch, -30 + pitch);
      if (def.buzz) {
        const g = c.createLinearGradient(0, -168, 0, -92); g.addColorStop(0, rgba(K.skin.s, 0)); g.addColorStop(1, rgba(K.skin.s, 0.8)); c.fillStyle = g; c.fillRect(-120, -168, 240, 90);
        flat('M60,-235 C104,-200 112,-150 104,-90 L130,-90 L130,-235 Z', rgba(H.s, 0.7));
        for (let i = 0; i < 17; i++) { const x = -72 + i * 9, y = -184 - 12 * Math.cos(x / 60) - (i % 2) * 11; brush([x, y, x * 1.02, y - 6, x * 1.05 + 2, y - 11], 2.4, i % 3 === 0 ? H.h : H.s2, 0, 0); }
        brush([-62, -196, -30, -222, 16, -220], 7, H.h, 0, 0);
        return;
      }
      const F = def.f;
      // 가닥마다 그림자와 밝은 면
      let vx = def.s[0], vy = def.s[1];
      for (let i = 0; i < F.length; i++) {
        const [tx, ty, nx = def.e[0], ny = def.e[1]] = F[i];
        const x0 = X(vx), y0 = Y(vy), tX = X(tx), tY = Y(ty), x1 = X(nx), y1 = Y(ny);
        if (L.hairTone === 3 && (i === 1 || i === F.length - 3)) {
          c.beginPath(); c.moveTo(P[0], P[1]); c.quadraticCurveTo(lerp(x0, P[0], 0.2), lerp(y0, P[1], 0.6), x0, y0); c.quadraticCurveTo(lerp(x0, tX, 0.05), lerp(y0, tY, 0.7), tX, tY + 3); c.quadraticCurveTo(lerp(tX, x1, 0.75), lerp(tY, y1, 0.5), x1, y1); c.quadraticCurveTo(lerp(x1, P[0], 0.2), lerp(y1, P[1], 0.6), P[0], P[1]); c.fillStyle = K.tone.b; c.fill();
        }
        // 오른쪽 면 그림자
        const mx = lerp(x1, P[0], 0.24), my = lerp(y1, P[1], 0.6), lw = Math.min(26, Math.abs(x1 - x0) * 0.5 + 4);
        c.beginPath(); c.moveTo(tX, tY + 4);
        c.bezierCurveTo(lerp(tX, x1, 0.3) - lw * 0.55, lerp(tY, y1, 0.6), x1 - lw, lerp(y1, my, 0.35), mx, my);
        c.quadraticCurveTo(x1 + 3, lerp(y1, my, 0.4), x1 + 2, y1); c.quadraticCurveTo(lerp(tX, x1, 0.9), lerp(tY, y1, 0.5), tX, tY + 4);
        c.fillStyle = L.hairTone === 1 ? rgba(H.s2, 0.4) : L.hairTone === 3 ? rgba(H.s2, 0.5) : H.s; c.fill();
        vx = nx; vy = ny;
      }
      if (L.hairTone !== 1) { const g = c.createLinearGradient(0, -150 + pitch, 0, -70 + pitch); g.addColorStop(0, 'rgba(255,170,140,0)'); g.addColorStop(1, H.l < 0.25 ? 'rgba(150,120,190,.2)' : 'rgba(255,190,160,.24)'); c.fillStyle = g; c.fillRect(-150, -150 + pitch, 300, 200); }
      // 가장자리 그늘
      flat('M96,-250 C128,-190 124,-120 100,-20 L150,-20 L150,-250 Z', rgba(H.s2, 0.45));
      if (!def.back) { brush([P[0], P[1] - 4, P[0] + 6, P[1] + 20, P[0] + 4, P[1] + 46], 9, H.s, 0.6, 0, 0.2); }
      if (def.back) {
        for (const [a, b, d, e, f2, g] of [[-84, -146, -104, -210, -30, -244], [-52, -174, -60, -224, 14, -250], [-10, -182, -6, -226, 52, -248], [32, -178, 46, -216, 82, -226], [64, -164, 86, -190, 102, -190]]) { brush([a, b, d, e, f2, g], 3, H.in, 0.2, 0, 0.3); brush([a + 10, b - 4, d + 12, e + 4, f2 + 6, g + 6], 7, H.s, 0, 0, 0.3); }
        brush([-88, -186, -72, -232, -10, -248], 11, H.h, 0, 0); brush([-44, -204, -26, -234, 26, -246], 9, H.h2, 0, 0); brush([14, -208, 34, -230, 66, -232], 8, H.h, 0, 0);
      } else {
        for (const s of [-1, 1]) { brush([P[0] + s * 4, P[1] + 4, s * 74, -232, s * 104, -148], 2.2, H.in, 0, 0); brush([P[0] + s * 8, P[1] + 14, s * 52, -216, s * 78, -150], 1.8, rgba(H.in, 0.8), 0, 0); }
        shine(-186 + pitch * 0.35, 92, 40, H, P[0] + 4);
      }
      if (def.spikes) for (const [a, b, d, e] of def.spikes) if (d !== undefined) { brush([d, e, d * 0.8, e + 14, d * 0.55, e + 34], 3, H.in, 0.7, 0, 0.12); brush([a * 0.97, b + 8, lerp(a, d, 0.5) * 0.95, lerp(b, e, 0.5) + 14, d * 0.8, e + 26], 8, H.s, 0, 0); }
      // 골에서 가르마로 이어지는 결
      for (let i = 0; i < F.length - 1; i++) {
        const vX = X(F[i][2]), vY = Y(F[i][3]);
        if (!def.back) brush([vX, vY - 1, lerp(vX, P[0], 0.12), lerp(vY, P[1], 0.62), lerp(vX, P[0], 0.7), lerp(vY, P[1], 0.86)], def.blunt && i > 0 && i < F.length - 2 ? 2.2 : 3.4, H.in, 0.75, 0, 0.12);
        const tX = X(F[i][0]), tY = Y(F[i][1]);
        if (!def.blunt && !def.back) brush([lerp(tX, vX, 0.25), lerp(tY, vY, 0.3), lerp(tX, P[0], 0.06) + 3, lerp(tY, P[1], 0.3), lerp(tX, P[0], 0.2), lerp(tY, P[1], 0.52)], 1.7, rgba(H.in, 0.75), 0, 0);
      }
    },
  });
  if (L.bangs === 1) { // 삐친 잔머리
    if (L.hat === 0) shape('M-6,-238 C-14,-258 -2,-272 22,-272 C10,-264 8,-252 12,-240 Z', H, { lw: 3, stroke: 'M-6,-238 C-14,-258 -2,-272 22,-272 C10,-264 8,-252 12,-240' });
  }
}

// 묶은 머리 한 갈래
function tailShape(d, strands, tn, y0, y1) {
  shape(d, tn, { lw: 3.4, in: () => { hairFill(y0, y1); for (const s of strands) brush(s.slice(0, 8), (s[8] || 9) * 1.5, tn.s, 0.3, 0, 0.6); for (const s of strands) brush(s.slice(0, 8).map((v, i) => v - (i % 2 ? 0 : 6)), 2.8, tn.in, 0.2, 0, 0.6); } });
}
function twinTail(s) {
  const H = K.hair;
  at(0, 0, 0, () => {
    tailShape('M88,-172 C120,-196 158,-178 168,-136 C180,-84 158,-40 176,8 C160,8 150,2 144,-6 C146,14 140,28 128,40 C120,22 106,4 104,-26 C100,-66 112,-104 96,-146 Z', [[120, -176, 146, -130, 128, -60, 142, -4, 12], [104, -168, 128, -120, 112, -60, 126, 26, 8]], H, -110, 30);
    if (!W) { brush([128, -168, 154, -140, 152, -92], 8, H.h, 0, 0); brush([146, -150, 162, -120, 158, -84], 4, H.h2, 0, 0); }
    blobs([[92, -172, 98, -146, 13]], K.hatc, 2.6);
  }, s, 1);
}
function drawBackHair(view) {
  const def = BACKS[L.hairBack], behind = view === 'back', H = !behind && L.hairTone === 2 ? K.tone : K.hair;
  if (BANGS[L.bangs].buzz && !behind) { c.translate(0, -112); c.scale(0.925, 0.91); c.translate(0, 112); }
  if (behind && L.hairBack === 0) { c.translate(0, -243); c.scale(1.02, 1.09); c.translate(0, 243); }
  const curly = L.bangs === 3 && (L.hairBack === 0 || def.tied);
  if (def.tail && !behind) tailShape('M30,-222 C70,-262 138,-236 154,-176 C168,-122 148,-70 166,-16 C150,-18 142,-24 136,-32 C138,-14 134,0 122,12 C108,-18 96,-60 102,-104 C104,-140 90,-170 40,-190 Z', [[70, -232, 134, -196, 112, -100, 134, -30, 14], [60, -218, 112, -180, 100, -90, 118, -4, 9]], H, -140, 10);
  if (def.bun && !behind) bun(0, -250, H);
  if (def.twin && !behind) { twinTail(-1); twinTail(1); }
  if (curly) curls((behind ? [[0, -150, 60], [-50, -110, 46], [50, -110, 46], [0, -90, 50]] : []).concat([[-98, -58, 19], [-84, -40, 18], [-60, -28, 19], [-30, -20, 19], [2, -18, 20], [34, -20, 19], [62, -28, 19], [86, -40, 18], [98, -58, 19], [-108, -90, 22], [108, -90, 22], [-106, -128, 24], [106, -128, 24], [-88, -166, 27], [88, -170, 27], [-60, -198, 29], [58, -202, 30], [-24, -214, 31], [18, -216, 31]], behind ? [[-60, -150, 27], [-20, -168, 28], [24, -166, 28], [62, -146, 27], [-72, -108, 26], [-34, -122, 27], [6, -120, 27], [44, -110, 26], [78, -100, 24], [-54, -70, 25], [-16, -78, 26], [24, -72, 25], [60, -66, 24]] : []), H);
  else shape(def.d, H, {
    lw: 3.4, in: () => {
      hairFill(def.y[0], def.y[1]);
      if (!behind) {
        const low = Math.max(30, def.v.length ? def.v[0][1] : 0), g = c.createLinearGradient(0, -20, 0, low + 20);
        g.addColorStop(0, rgba(H.s2, 0.85)); g.addColorStop(1, rgba(H.s2, 0)); c.fillStyle = g; c.fillRect(-200, -300, 400, 520);
        for (const s of [-1, 1]) {
          const wob = def.wavy ? 12 : 0;
          brush([s * 118, -96, s * (124 + wob), -30, s * (116 - wob), low * 0.5, s * 110, low], 13, rgba(H.b, 0.9), 0, 0, 0.6);
          brush([s * 100, -70, s * (104 + wob), 0, s * (92 - wob), low * 0.5, s * 92, low], 3, H.in, 0, 0.7, 0.8);
          brush([s * 78, -20, s * (84 + wob), 20, s * (70 - wob), low * 0.6, s * 74, low], 9, H.s, 0, 0.5, 0.8);
          if (low > 60) { brush([s * 110, -10, s * (115 + wob), 30, s * (108 - wob), 60, s * 106, low - 14], 2, H.in, 0, 0); brush([s * 119, 10, s * 122, 34, s * 119, 62], 5, H.h, 0, 0); }
        }
        return;
      }
      const C = [6, -206];
      for (const [vx, vy] of def.v) {
        const wob = def.wavy ? 14 : 0;
        brush([vx, vy, vx + 6 - wob, lerp(vy, -100, 0.5), vx * 1.12 + wob, -150, lerp(vx, C[0], 0.55), -196], 15, H.s, 0.7, 0, 0.12);
        brush([vx, vy, vx * 1.02 - wob, lerp(vy, -100, 0.5), vx * 1.12 + wob, -150, lerp(vx, C[0], 0.6), -200], 3.4, H.in, 0.7, 0, 0.12);
      }
      const low = def.v.length ? Math.max(...def.v.map((v) => v[1])) : -60;
      if (def.tied) {
        const T = def.bun ? [0, -196] : def.twin ? null : [0, -176];
        for (const s of [-1, 1]) for (const [a, b, w] of [[98, -96, 3], [70, -52, 3], [30, -24, 2.6], [104, -150, 2.6]]) { const q = T || [s * 88, -156]; brush([s * a, b, s * a * 0.7 + q[0] * 0.3, lerp(b, q[1], 0.3), q[0] + s * 8, q[1] + 10], w, H.in, 0.3, 0); }
        if (def.twin) brush([0, -240, 6, -130, 0, -18], 3.4, H.in, 0.4, 0.4);
      } else for (let i = 0; i < 6; i++) { const x = -88 + i * 35; brush([x * 0.95, low - 14 - (i % 2) * 20, x * 1.12, -140, lerp(x, C[0], 0.55), -186], 1.9, rgba(H.in, 0.75), 0, 0); }
      if (low > 60) for (const [x, w] of [[-104, 7], [-62, 9], [2, 10], [62, 8]]) brush([x, low - 150, x + (def.wavy ? 16 : 4), low - 90, x - (def.wavy ? 12 : 0), low - 40], w, rgba(H.h, 0.6), 0, 0);
      flat('M92,-250 C134,-190 118,-80 106,180 L170,180 L170,-250 Z', rgba(H.s2, 0.45));
      brush([C[0] - 2, C[1] - 6, C[0] + 14, C[1] - 4, C[0] + 6, C[1] + 12], 3, H.in, 0, 0);
      shine(-168, 88, 34, H);
    },
  });
  if (behind) {
    if (def.tail) { tailShape('M-16,-196 C-58,-160 -52,-80 -44,-20 C-40,20 -52,52 -38,84 C-30,78 -26,72 -22,64 C-16,84 -4,98 12,106 C12,92 14,82 18,72 C28,80 38,82 48,80 C38,46 52,10 50,-30 C50,-90 52,-162 18,-196 Z', [[-6, -186, -36, -120, -10, -20, -24, 62, 13], [10, -186, 34, -120, 10, -20, 16, 70, 13]], H, -40, 90); if (!W) { brush([-30, -140, -42, -100, -36, -50], 9, H.h, 0, 0); brush([16, -150, 28, -110, 26, -70], 6, H.h2, 0, 0); } blobs([[-16, -186, 16, -186, 15]], K.hatc, 2.8); }
    if (def.bun) bun(0, -226, H);
    if (def.twin) { twinTail(-1); twinTail(1); }
  }
}
function bun(x, y, H) {
  at(x, y, 0, () => shape('M-40,8 C-46,-22 -22,-42 2,-42 C28,-42 46,-20 40,8 C34,26 18,30 0,30 C-18,30 -34,26 -40,8 Z', H, { lw: 3.4, in: () => { hairFill(-20, 40); flat('M44,-30 C40,10 10,24 -36,18 L-30,40 L60,40 Z', H.s); brush([-32, 10, -20, -30, 22, -30], 2.8, H.in, 0, 0); brush([-22, 22, 24, 18, 26, -20], 2.8, H.in, 0, 0); brush([-8, 2, 6, -14, 14, 0], 2.4, H.in, 0, 0); brush([-26, -12, -14, -30, 6, -34], 7, H.h, 0, 0); } }));
}

// ───────── 얼굴 ─────────
// hw 반폭, top/bot 위아래, iy/oy 안쪽/바깥 끝 높이, ir 눈동자 크기, k 속눈썹 두께
const EYES = [
  { hw: 24, top: -29, bot: 23, iy: 3, oy: 0, ir: 1, k: 1 },
  { hw: 25, top: -25, bot: 19, iy: 8, oy: -8, ir: 0.93, k: 1.15 },
  { hw: 25, top: -26, bot: 21, iy: -3, oy: 7, ir: 0.96, k: 0.95 },
  { hw: 25, top: -16, bot: 20, iy: 0, oy: 2, ir: 0.95, k: 1.25, crease: 1 },
  { hw: 26, top: -23, bot: 16, iy: 5, oy: -3, ir: 0.88, k: 1.35 },
  { hw: 25, top: -32, bot: 25, iy: 3, oy: 1, ir: 1.12, k: 1, sp: 1 },
  { hw: 25, top: -25, bot: 19, iy: 5, oy: -4, ir: 0.7, k: 1.1 },
];
const LASH = '#2a1a24';
// s: 1 오른쪽 눈(바깥이 +x), -1 왼쪽 눈
function eye(x, y, s, sx, mode, gx, gy, flatLash) {
  if (W) return;
  const e = { ...EYES[L.eyes] }, col = K.eye;
  c.save(); c.translate(x, y); c.scale(sx * 1.1, 1.12);
  const br = (p, w, a = 0, b = 0, k = 0.5) => brush(p.map((v, i) => (i % 2 ? v : v * s)), w, LASH, a, b, k);
  if (mode === 'happy') { br([-25, 9, -14, -20, 12, -22, 26, 6], 7.5, 0.25, 0.3, 0.6); br([25, 5, 30, 4, 34, -1], 4, 0.5, 0); c.restore(); return; }
  if (mode === 'closed') { br([-24, 2, -12, 17, 12, 17, 26, 0], 6.5, 0.2, 0.3, 0.65); if (!flatLash) { br([19, 9, 25, 13, 28, 18], 3.2, 0.6, 0); br([9, 13, 13, 18, 14, 23], 2.8, 0.6, 0); br([24, 2, 31, 4, 35, 2], 3.6, 0.6, 0); } c.restore(); return; }
  if (mode === 'wide') { e.top = Math.min(e.top, -29) - 4; e.bot += 3; e.ir *= 0.74; }
  if (mode === 'angry') { e.iy += 6; e.top *= 0.78; e.oy -= 4; }
  if (mode === 'sad') { e.top *= 0.86; e.oy += 6; e.iy -= 5; }
  const { hw, top, bot, iy, oy } = e;
  const tilt = mode === 'angry' ? 9 : mode === 'sad' ? -6 : 0;
  const up1 = [-hw + 3, top * 1.12 + tilt], up2 = [hw - 9, top * 1.22 - tilt * 0.4], lo2 = [hw - 2, bot * 1.05], lo1 = [-hw + 7, bot * 1.22];
  const X = (v) => v * s;
  c.beginPath(); c.moveTo(X(-hw), iy); c.bezierCurveTo(X(up1[0]), up1[1], X(up2[0]), up2[1], X(hw), oy); c.bezierCurveTo(X(lo2[0]), lo2[1], X(lo1[0]), lo1[1], X(-hw), iy); c.closePath();
  c.fillStyle = '#fffdfd'; c.fill();
  c.save(); c.clip();
  // 눈동자
  const rx = 19.2 * e.ir, ry = 24 * e.ir, ix = gx - s * 1.5, iyy = gy + (top + bot) * 0.36 + 1;
  const g = c.createLinearGradient(0, iyy - ry, 0, iyy + ry);
  g.addColorStop(0, col.d); g.addColorStop(0.42, col.b); g.addColorStop(1, col.l);
  ell(ix, iyy, rx + 1.6, ry + 1.6, col.r);
  c.beginPath(); c.ellipse(ix, iyy, rx, ry, 0, 0, TAU); c.fillStyle = g; c.fill();
  ell(ix, iyy + ry * 0.55, rx * 0.66, ry * 0.32, rgba(col.l2, 0.75));
  ell(ix, iyy - 1, rx * 0.44, ry * 0.45, col.p);
  // 눈꺼풀 그늘
  c.beginPath(); c.moveTo(X(-hw - 2), iy - 4); c.bezierCurveTo(X(up1[0]), up1[1] + 13, X(up2[0]), up2[1] + 14, X(hw + 2), oy); c.lineTo(X(hw + 6), -60); c.lineTo(X(-hw - 6), -60); c.closePath(); c.fillStyle = 'rgba(70,50,100,.26)'; c.fill();
  c.restore();
  // 반짝임 (좌우 같은 방향)
  const hl = mode === 'wide' ? 0.75 : 1, hy = Math.max(top * 0.42, iyy - ry * 0.5);
  ell(ix - rx * 0.36, hy, 6.4 * hl, 7.6 * hl, WHITE, 0.2);
  ell(ix + rx * 0.42, iyy + ry * 0.4, 3.2 * hl, 3.8 * hl, 'rgba(255,255,255,.92)');
  if (e.sp || mode === 'spark') { ell(ix + rx * 0.45, hy + 2, 2.4, 2.8, WHITE); ell(ix - rx * 0.4, iyy + ry * 0.55, 2.2, 2.4, WHITE); }
  if (mode === 'sad') { ell(ix, iyy + ry * 0.75, rx * 0.8, 4, 'rgba(255,255,255,.75)'); }
  // 윗속눈썹
  const th = 6.2 * e.k;
  c.beginPath(); c.moveTo(X(-hw - 1), iy + 1); c.bezierCurveTo(X(up1[0] + 1), up1[1] + 1, X(up2[0]), up2[1] + 2, X(hw - 1), oy + 3);
  c.quadraticCurveTo(X(hw + 5), oy - 1, X(hw + 9), oy - 6 + (oy > 4 ? 4 : 0)); c.quadraticCurveTo(X(hw + 4), oy - 6, X(hw + 1), oy - 8);
  c.bezierCurveTo(X(up2[0] + 2), up2[1] - th * 1.15, X(up1[0] - 1), up1[1] - th * 0.7, X(-hw - 1), iy + 1); c.closePath(); c.fillStyle = LASH; c.fill();
  // 아래 속눈썹, 쌍꺼풀
  brush([X(hw - 1), oy + 2, X(hw - 3), bot * 0.8, X(hw - 16), bot * 0.94], 2.6, rgba(LASH, 0.85), 0.5, 0, 0.3);
  brush([X(-hw + 8), bot * 0.86, X(0), bot * 1.05, X(hw - 16), bot * 0.94], 1.5, K.skin.in, 0, 0);
  brush([X(-hw + 8), top - 5 + tilt, X(4), top * 1.05 - 10, X(hw + 1), oy - 17], e.crease ? 2.4 : 1.8, K.skin.in, 0, 0);
  c.restore();
}
function brow(x, y, s, sx, inn, out) {
  if (W) return;
  const col = K.brow, B = L.brows;
  c.save(); c.translate(x, y); c.scale(s * sx, 1);
  if (B === 0) brush([-19, 2 + inn, 2, -9 + (inn + out) / 2, 23, 2 + out], 6, col, 0.5, 0, 0.35);
  else if (B === 1) brush([-20, inn, 0, -2 + (inn + out) / 2, 22, -1 + out], 7, col, 0.7, 0.35, 0.4);
  else if (B === 2) brush([-19, 1 + inn, 6, -14 + (inn + out) / 2, 25, 2 + out], 3.6, col, 0.4, 0, 0.4);
  else brush([-21, 5 + inn, 8, -10 + (inn + out) / 2, 26, -1 + out], 9.5, col, 0.55, 0, 0.35);
  c.restore();
}
function mouth(x, y, m) {
  if (W) return;
  const ln = K.mouth, dark = '#7c2836';
  c.save(); c.translate(x, y);
  const open = (d, tongue) => { trace(d); c.lineWidth = 5; c.strokeStyle = ln; c.stroke(); c.fillStyle = dark; c.fill(); c.save(); c.clip(); if (tongue) ell(tongue[0], tongue[1], tongue[2], tongue[3], '#f08080'); c.restore(); };
  if (m === 'base') {
    if (L.mouth === 0) { brush([-13, -2, 0, 9, 13, -2], 3.6, ln, 0.3, 0.3); brush([-4, 9, 0, 10, 4, 9], 1.8, K.skin.in, 0, 0); } else if (L.mouth === 1) { brush([-10, 1, 0, 0, 10, 1], 3.4, ln, 0.4, 0.4); brush([-4, 8, 0, 9, 4, 8], 1.8, K.skin.in, 0, 0); } else if (L.mouth === 2) { brush([-15, -3, -9, 8, 0, 0], 3.4, ln, 0.4, 0.6); brush([0, 0, 9, 8, 15, -3], 3.4, ln, 0.6, 0.4); } else { brush([-13, -2, 0, 8, 14, -4], 3.6, ln, 0.3, 0.3); trace('M5,3 L8,11 L12,0 Z'); c.fillStyle = WHITE; c.fill(); c.strokeStyle = ln; c.lineWidth = 1.6; c.stroke(); }
  } else if (m === 'big') { open('M-23,-6 C-12,-2 12,-2 23,-6 C24,14 12,26 0,26 C-12,26 -24,14 -23,-6 Z', [0, 24, 14, 10]); c.save(); trace('M-23,-6 C-12,-2 12,-2 23,-6 L20,1 C8,4 -8,4 -20,1 Z'); c.fillStyle = WHITE; c.fill(); c.restore(); } else if (m === 'open') { open('M-13,-4 C-6,-1 6,-1 13,-4 C13,8 7,13 0,13 C-7,13 -13,8 -13,-4 Z', [0, 13, 8, 5]); } else if (m === 'o') { open('M-7,2 C-7,-8 7,-8 7,2 C8,14 -8,14 -7,2 Z', [0, 11, 5, 4]); } else if (m === 'wavy') { brush([-14, 3, -8, -5, -2, 1], 3.4, ln, 0.4, 0.7); brush([-2, 1, 4, 7, 8, 1], 3.4, ln, 0.7, 0.6); brush([8, 1, 11, -3, 15, 2], 3.2, ln, 0.6, 0.3); } else if (m === 'frown') { brush([-14, 6, 0, -8, 14, 6], 3.8, ln, 0.3, 0.3); brush([-5, 11, 0, 9, 5, 11], 1.8, K.skin.in, 0, 0); } else if (m === 'pout') { brush([-13, 6, -5, -9, 0, 0], 4.4, ln, 0.4, 0.8); brush([0, 0, 6, -9, 14, 6], 4.4, ln, 0.8, 0.4); brush([-5, 11, 0, 9, 5, 11], 2, K.skin.in, 0, 0); } else if (m === 'sleep') { open('M-7,0 C-5,-5 5,-5 7,0 C6,7 -6,7 -7,0 Z'); } else if (m === 'soft') { brush([-8, 0, 0, 5, 8, 0], 3.2, ln, 0.3, 0.3); }
  c.restore();
}
function blush(x, y, k, sx = 1) {
  if (W) return;
  c.save(); c.translate(x, y); c.scale(1.35 * sx, 1);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 19);
  const col = K.skin.l > 0.5 ? '#ff6f73' : '#d8484a';
  g.addColorStop(0, rgba(col, 0.62 * k)); g.addColorStop(0.55, rgba(col, 0.34 * k)); g.addColorStop(1, rgba(col, 0));
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 19, 0, TAU); c.fill(); c.restore();
  if (k > 0.75) for (let i = -1; i < 2; i++) brush([x + i * 8 + 3, y - 5, x + i * 8, y, x + i * 8 - 3, y + 5], 2.2, rgba('#c8403f', 0.75), 0.4, 0.2);
}
function glasses(xl, xr, y, sl, sr, frameOnly = false) {
  const g = L.glasses, col = g === 4 ? '#1c1c24' : g === 1 ? '#6b4a35' : '#2a2a34';
  if (!g || W) return;
  const lens = (x, s, sx) => {
    c.save(); c.translate(x, y); c.scale(s * sx, 1);
    const d = g === 1 ? null : g === 4 ? 'M-34,-20 C-14,-25 16,-25 36,-21 C40,0 30,25 6,26 C-18,27 -34,12 -34,-20 Z' : 'M-31,-22 C-12,-26 16,-26 33,-23 C37,-10 35,14 28,23 C12,28 -14,28 -27,23 C-33,12 -34,-10 -31,-22 Z';
    c.beginPath(); if (d) addPath(d); else c.ellipse(1, 1, 33, 32, 0, 0, TAU);
    if (!frameOnly) {
    c.fillStyle = g === 4 ? 'rgba(28,28,40,.9)' : 'rgba(210,232,255,.1)'; c.fill();
    c.save(); c.clip(); c.fillStyle = g === 4 ? 'rgba(150,160,200,.35)' : 'rgba(255,255,255,.24)'; c.scale(s, 1); trace('M-16,-34 L-4,-34 L-24,34 L-36,34 Z'); c.fill(); trace('M2,-34 L7,-34 L-13,34 L-18,34 Z'); c.fill(); c.restore();
    }
    c.beginPath(); if (d) addPath(d); else c.ellipse(1, 1, 33, 32, 0, 0, TAU);
    c.strokeStyle = col; c.lineWidth = 4;
    if (g === 3) { c.lineWidth = 1.4; c.strokeStyle = rgba(col, 0.55); c.stroke(); trace('M-32,-8 C-33,-14 -32,-20 -31,-22 C-12,-26 16,-26 33,-23 C35,-18 35,-12 35,-6'); c.strokeStyle = col; c.lineWidth = 5.5; }
    c.stroke();
    brush([34, -10, 44, -12, 60, -14], 4.4, col, 0.8, 0.6);
    c.restore();
  };
  lens(xl, -1, sl); lens(xr, 1, sr);
  brush([xl + 31 * sl, y - 5, (xl + xr) / 2, y - 14, xr - 31 * sr, y - 5], 4.6, col, 0.8, 0.8);
}

function ear(s, th) {
  const x = s * 97 + (s > 0 ? -th * 40 : -th * 34), S = K.skin;
  at(x, -84, 0, () => shape('M-8,-20 C4,-34 24,-28 23,-8 C22,8 10,22 -8,18 Z', S, { lw: 3, in: () => { flat('M2,-14 C10,-18 16,-14 15,-6 C14,2 8,10 2,8 Z', S.s); brush([2, -14, 14, -18, 13, 0], 2.2, S.in, 0, 0); } }), s, 1);
}
function facePath(th) {
  const q = th * 62;
  return `M-98,-118 C-100,-74 ${-90 + q * 0.2},-46 ${-60 + q * 0.5},-25 C${-40 + q * 0.7},-12 ${-16 + q},-6 ${q},-6 C${16 + q},-6 ${40 + q * 0.6},-12 ${60 + q * 0.2},-25 C${90 - q * 0.15},-46 ${100 - q * 0.2},-74 98,-118 C102,-190 58,-222 0,-222 C-58,-222 -102,-190 -98,-118 Z`;
}

// 표정표: [눈, 눈썹안쪽, 눈썹바깥, 입, 홍조, 시선x, 시선y]
const FACE = {
  idle: ['open', 0, 0, 'base', 0, 0, 0], walk: ['open', 0, 0, 'base', 0, 2.5, 0], run: ['open', 5, -3, 'open', 0.4, 3, 0], jump: ['spark', -5, -4, 'big', 0.5, 0, -3],
  sit: ['open', -1, 0, 'base', 0, 0, 1], joy: ['happy', -7, -4, 'big', 0.9, 0, 0], sad: ['sad', -9, 7, 'frown', 0.3, 0, 5], angry: ['angry', 11, -5, 'pout', 0.8, 0, 0],
  surprise: ['wide', -12, -9, 'o', 0, 0, 0], shy: ['sad', -6, 3, 'wavy', 1.25, 5, 4], sleep: ['closed', -2, 3, 'sleep', 0.45, 0, 0], dance: ['spark', -5, -3, 'open', 0.5, 2, 0],
  bow: ['closed', -1, 2, 'soft', 0.2, 0, 0], wave: ['open', -5, -2, 'open', 0.45, 0, 0],
  clap: ['happy', -5, -3, 'open', 0.6, 0, 0], cheer: ['happy', -9, -6, 'big', 0.9, 0, -3], five: ['spark', -5, -4, 'big', 0.5, 3, 0],
};

function drawHeadFront(p, F, blink) {
  const S = K.skin, th = (p.turn || 0) * 0.21, pit = p.pitch || 0;
  if (!(th > 0.12)) ear(1, th);
  if (!(th < -0.12)) ear(-1, th);
  const puff = p.puff ? 7 : 0;
  const fp = facePath(th), eyeX = (x) => proj(x, th, 108), ey = -82 + pit;
  const xl = eyeX(-46.5 + pit * 0.2), xr = eyeX(46.5 - pit * 0.2), sl = Math.cos(Math.asin(xl / 108)) / 0.909, sr = Math.cos(Math.asin(xr / 108)) / 0.909, mx = eyeX(0), my = Math.min(-17, -35 + pit * 0.8);
  if (puff) blobs([[-68, -50, 28], [68, -50, 28]], S, 3);
  shape(fp, S, {
    lw: 3.2, in: () => {
      // 앞머리 그림자
      const def = BANGS[L.bangs];
      c.save(); c.translate(3, 13);
      if (def.curly) { c.fillStyle = S.s; for (const [x, y, r] of CURL_F) { c.beginPath(); c.arc(proj(x, th * 0.8, 150), y + pit * 0.5, r + 1, 0, TAU); c.fill(); } } else { c.beginPath(); bangsPath(def, th, pit * 0.8)(); c.fillStyle = S.s; c.fill(); }
      c.restore();
      flat('M104,-130 C98,-70 74,-34 30,-14 C60,-20 110,-30 120,-130 Z', S.s);
      flat('M-34,-14 C-14,-9 14,-9 34,-14 L30,4 L-30,4 Z', rgba(S.s, 0.7));
      const bl = Math.max(F[4], L.face === 3 ? 0.95 : 0.34);
      blush(eyeX(-68), -50 + pit * 0.9, bl, sl); blush(eyeX(68), -50 + pit * 0.9, bl, sr);
    },
  });
  if (W) { hat('front', th, pit, 0); drawBangs(th, pit); return; }
  if (puff) { ell(-70, -56, 13, 9, rgba(S.h, 0.5));  }
  // 얼굴 포인트
  if (L.face === 1) for (const [x, y] of [[-76, -54], [-66, -60], [-58, -52], [-68, -47], [58, -52], [66, -60], [76, -54], [68, -47], [-6, -58], [6, -60]]) ell(eyeX(x), y + pit, 2, 1.7, rgba(S.in, 0.75));
  if (L.face === 2) ell(eyeX(58), -50 + pit, 2.7, 2.7, '#4a2a2a');
  if (L.face === 4) at(eyeX(66), -46 + pit, -0.3, () => { shape('M-15,-6 C-19,-6 -19,6 -15,6 L15,6 C19,6 19,-6 15,-6 Z', tones('#f3cfa6'), { lw: 1.7 }); flat('M-6,-5.5 L6,-5.5 L6,5.5 L-6,5.5 Z', '#e2b083'); for (const a of [-2.4, 2.4]) for (const b of [-2, 2]) ell(a, b, 0.9, 0.9, '#b97f52'); });
  // 코, 입
  brush([mx + th * 30 - 2, -57 + pit, mx + th * 34 + 3, -54 + pit, mx + th * 30, -51 + pit], 2.8, S.in, 0, 0);
  ell(mx + th * 30 - 3, -62 + pit, 2, 2.6, rgba('#ffffff', 0.55));
  const mode = blink && F[0] !== 'happy' ? 'closed' : F[0];
  mouth(mx + th * 14, my, F[3]);
  eye(xl, ey, -1, sl, mode, F[5], F[6], pit > 20); eye(xr, ey, 1, sr, mode, F[5], F[6], pit > 20);
  if (F[0] === 'sad' && p.tears) for (const [x, k] of [[xl - 10, 1], [xr + 10, 1]]) { shape(`M${x - 6},-60 C${x - 9},-44 ${x - 11},-34 ${x - 4},-28 C${x + 6},-26 ${x + 9},-36 ${x + 5},-46 C${x + 3},-54 ${x + 3},-58 ${x + 4},-61 Z`, TEAR, { lw: 1.8 }); ell(x - 3, -36, 2, 4, WHITE); }
  const by = -127 + pit;
  brow(eyeX(-45), by, -1, sl, F[1], F[2]); brow(eyeX(45), by, 1, sr, F[1], F[2]);
  glasses(xl, xr, ey, sl, sr);
  if (p.bubble) at(mx + 25, -47 + pit, -0.12, () => { shape('M-19,-9 C-14,-24 18,-24 20,-2 C20,20 -10,20 -16,0 Z', { b: 'rgba(205,236,255,.88)', ln: '#5a9cc8' }, { lw: 2 }); ell(-4, -9, 3.6, 5, 'rgba(255,255,255,.95)', 0.5); ell(9, 8, 3, 2.2, 'rgba(255,255,255,.7)'); });
  hat('front', th, pit, 0);
  drawBangs(th, pit);
  // 앞머리 위로 비쳐 보이는 눈썹
  if (L.glasses) { c.save(); c.globalAlpha = L.glasses === 4 ? 0.5 : 0.38; glasses(xl, xr, ey, sl, sr, true); c.restore(); }
  c.save(); c.globalAlpha = 0.5; brow(eyeX(-45), by, -1, sl, F[1], F[2]); brow(eyeX(45), by, 1, sr, F[1], F[2]); c.restore();
}
const TEAR = { b: '#c5ecff', s: '#8fcdf2', ln: '#4f95c8' };

function drawHeadBack(p) {
  ear(1, 0); ear(-1, 0);
  shape(facePath(0), K.skin, { lw: 3.2 });
  hat('back', 0, 0, 0);
  if (L.bangs === 5 && L.hat !== 3 && L.hat !== 6) shape(() => { const d = BANGS[5]; c.moveTo(-108, -112); let px = 108, py = -112; c.lineTo(px, py); for (const [tx, ty, vx = -108, vy = -112] of d.spikes) { c.quadraticCurveTo(lerp(px, tx, 0.62), lerp(py, ty, 0.3), tx, ty); c.quadraticCurveTo(lerp(tx, vx, 0.55), lerp(ty, vy, 0.75), vx, vy); px = vx; py = vy; } c.closePath(); }, K.hair, { lw: 3.4 });
  drawBackHair('back');
}

// ───────── 머리 장식 (layer 0 머리카락 뒤, 1 위) ─────────
function hat(view, th, pit, layer) {
  const h = L.hat, T = K.hatc, bk = view === 'back';
  if (!h) return;
  c.save(); c.translate(th * 26, pit * 0.35);
  const both = (f) => { f(); c.save(); c.scale(-1, 1); f(); c.restore(); };
  if (layer === 0) {
    if (h === 1) both(() => { shape('M36,-226 C46,-262 66,-288 86,-298 C104,-276 114,-232 108,-182 C84,-190 54,-204 36,-226 Z', T, { lw: 3.4, in: () => { flat('M104,-300 C100,-250 100,-210 90,-180 L130,-180 L130,-300 Z', T.s); if (!bk) flat('M56,-226 C64,-252 76,-270 86,-280 C96,-258 100,-230 96,-204 Z', '#f2a7ad'); if (!bk) { brush([58, -222, 66, -236, 74, -240], 5, T.h, 0.5, 0); brush([70, -212, 78, -228, 84, -236], 5, T.h, 0.5, 0); } } }); });
    if (h === 2) {
      const e = 'M-18,0 C-34,-40 -34,-88 -10,-112 C0,-120 10,-116 18,-104 C34,-78 32,-36 18,0 Z', ii = 'M-9,-8 C-20,-42 -20,-78 -6,-98 C2,-104 8,-100 12,-92 C22,-72 20,-36 9,-8 Z';
      at(-46, -214, -0.12, () => shape(e, T, { lw: 3.4, in: () => { if (!bk) flat(ii, '#f4b4ba'); else flat('M8,-120 C14,-70 12,-30 4,0 L40,0 L40,-120 Z', T.s); } }));
      at(46, -214, 0.12, () => { shape(e, T, { lw: 3.4, in: () => { if (!bk) flat(ii, '#f4b4ba'); else flat('M8,-120 C14,-70 12,-30 4,0 L40,0 L40,-120 Z', T.s); } }); });
    }
    c.restore(); return;
  }
  if (h === 3) at(0, -218, -0.12, () => {
    shape('M-100,10 C-134,-6 -122,-46 -66,-58 C-10,-72 70,-66 112,-34 C142,-10 126,18 94,18 C40,4 -46,2 -100,10 Z', T, { lw: 3.4, in: () => { flat('M140,-40 C100,0 20,-6 -100,-2 L-100,40 L150,40 Z', T.s); brush([-88, -26, -50, -48, 10, -50], 10, T.h, 0, 0); brush([20, -46, 64, -34, 88, -8], 2.4, T.in, 0, 0); } });
    shape('M-92,0 C-40,-10 40,-8 88,8 C92,14 92,20 88,24 C40,10 -40,8 -92,16 C-96,12 -96,4 -92,0 Z', T, { lw: 2.8, fill: T.s });
    shape('M-8,-62 C-10,-74 -2,-82 6,-82 C10,-78 4,-72 6,-62 Z', T, { lw: 2.8 });
  });
  if (h === 4) {
    shape('M-122,-120 C-132,-210 -74,-262 0,-262 C74,-264 134,-212 124,-118 L110,-118 C116,-196 68,-246 0,-246 C-68,-246 -116,-196 -110,-118 Z', T, { lw: 3.2 });
    if (!W) brush([-104, -196, -66, -250, 0, -253], 6, T.h2, 0, 0);
    both(() => { shape('M96,-128 C112,-134 134,-122 136,-90 C136,-60 118,-46 100,-50 C94,-52 92,-60 92,-90 C92,-116 92,-126 96,-128 Z', T, { lw: 3.2, in: () => { flat('M124,-140 C126,-100 120,-60 92,-52 L140,-40 L140,-140 Z', T.s); brush([102, -118, 98, -90, 102, -62], 5, T.h, 0.3, 0.3); } }); });
  }
  if (h === 5) {
    const bow = () => {
      shape('M-6,0 C-22,-26 -56,-30 -62,-18 C-66,-4 -64,14 -58,22 C-44,28 -20,18 -6,4 Z', T, { lw: 3, in: () => { flat('M-70,10 C-40,12 -20,8 0,0 L0,40 L-70,40 Z', T.s); brush([-10, 0, -28, -6, -42, -4], 2.6, T.in, 0.4, 0); } });
      shape('M6,0 C22,-26 56,-30 62,-18 C66,-4 64,14 58,22 C44,28 20,18 6,4 Z', T, { lw: 3, in: () => { flat('M70,6 C40,10 20,8 0,0 L0,40 L70,40 Z', T.s); brush([10, 0, 28, -6, 42, -4], 2.6, T.in, 0.4, 0); } });
      shape('M-11,-11 C-4,-15 4,-15 11,-11 C14,-3 14,7 11,13 C4,17 -4,17 -11,13 C-14,7 -14,-3 -11,-11 Z', T, { lw: 2.8, in: () => brush([-6, -6, -2, -9, 4, -8], 4, T.h2, 0.3, 0) });
    };
    if (bk) at(0, -204, 0, bow, 1.15, 1.15); else at(66, -208, 0.42, bow);
  }
  if (h === 6) {
    shape('M-112,-168 C-116,-224 -70,-264 0,-264 C70,-264 116,-224 112,-168 C60,-186 -60,-186 -112,-168 Z', T, { lw: 3.4, in: () => { flat('M120,-250 C108,-200 70,-186 -20,-192 L-20,-150 L130,-150 Z', T.s); brush([0, -264, -4, -226, 0, -186], 2.4, T.in, 0.5, 0.5); brush([-40, -258, -70, -222, -70, -180], 2.2, T.in, 0, 0.4); brush([40, -258, 70, -222, 70, -180], 2.2, T.in, 0, 0.4); brush([-84, -206, -70, -236, -38, -250], 9, T.h, 0, 0); } });
    blobs([[-6, -265, 6, -265, 8]], T, 2.6);
    if (bk) shape('M-32,-180 C-26,-206 26,-206 32,-180 C20,-184 -20,-184 -32,-180 Z', K.hair, { lw: 2.8 });
    else { shape('M-108,-170 C-60,-198 60,-198 108,-170 C124,-160 128,-148 118,-146 C60,-164 -60,-164 -118,-146 C-128,-148 -124,-160 -108,-170 Z', T, { lw: 3.4, in: () => { flat('M-130,-156 C-60,-176 60,-176 130,-156 L130,-140 L-130,-140 Z', T.s); brush([-80, -176, -30, -190, 40, -186], 5, T.h, 0, 0); } }); at(0, -212, 0, () => { shape('M-17,-14 L17,-14 C19,0 12,12 0,17 C-12,12 -19,0 -17,-14 Z', tones(T.l > 0.6 ? '#2b2e3a' : '#f4f1ee'), { lw: 2.2 }); brush([-8, -4, -2, 6, 0, 6], 3.4, T.b, 0.6, 0.8); brush([0, 6, 4, 2, 9, -7], 3.4, T.b, 0.8, 0.6); }); }
  }
  if (h === 7) at(bk ? 0 : 30, -238, bk ? 0 : 0.14, () => {
    const G = L.hatColor === '#2b2e3a' ? tones('#e8b93e') : T;
    shape('M-38,10 C-42,-10 -46,-26 -48,-38 C-38,-32 -28,-26 -22,-22 C-16,-34 -8,-46 0,-54 C8,-46 16,-34 22,-22 C28,-26 38,-32 48,-38 C46,-26 42,-10 38,10 C20,18 -20,18 -38,10 Z', G, { lw: 3.2, in: () => { flat('M54,-60 C30,-10 10,0 -44,2 L-44,30 L54,30 Z', G.s); brush([-34, -14, -30, -4, -28, 6], 5, G.h2, 0, 0); brush([-37, 2, 0, 10, 37, 2], 2.2, G.in, 0.5, 0.5); } });
    blobs([[-48, -40, 4], [0, -57, 5], [48, -40, 4]], G, 2.4); ell(0, -10, 6, 7.5, '#a5303a'); ell(-2, -13, 2, 2.4, '#ffd9d9');
  });
  if (h === 8) at(0, -290, 0, () => {
    const G = tones(L.hatColor === '#2b2e3a' ? '#f6cf55' : L.hatColor);
    const ring = (w, col) => { c.beginPath(); c.ellipse(0, 0, 62, 15, 0, 0, TAU); c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
    if (W) ring(10 + 2 * EDGE + 5, WHITE); else { ring(15, G.ln); ring(9.5, G.b); c.beginPath(); c.ellipse(0, 0, 63, 15, 0, 2.6, 5.2); c.lineWidth = 4; c.strokeStyle = G.h2; c.stroke(); }
  });
  c.restore();
}

// ───────── 손 (손목 원점, +y 손끝, 엄지 +x) ─────────
function hand(type, back) {
  const S = K.skin;
  if (type === 'open') {
    blobs([[-6, 16, -15, 33, 8.5], [-1, 18, -5, 40, 8.8], [4, 18, 6, 39, 8.6], [8, 15, 16, 32, 8], [8, 6, 21, 15, 9], [0, -4, 0, 10, 17]], S, 2.7, 'M-11,2 C-14,12 -11,22 -4,24 C4,26 12,22 13,14 C13,6 10,0 8,-2 Z');
    if (!W && !back) { brush([9, 8, 3, 10, 2, 18], 1.9, S.in, 0, 0); ell(-3, 15, 5, 4, rgba(S.s, 0.8)); }
    return;
  }
  if (type === 'fist') {
    shape('M-9,-6 C-15,2 -17,14 -13,22 C-8,29 8,30 14,23 C19,16 18,4 10,-6 Z', S, { lw: 2.8, in: () => flat('M20,-4 C16,14 4,22 -14,20 L-10,36 L24,34 Z', S.s) });
    if (!W) for (const x of [-6, 0, 6]) brush([x, 16, x + 0.6, 21, x, 26], 2, S.in, 0.4, 0);
    blobs([[12, 6, 3, 14, 8.5]], S, 2.3);
    return;
  }
  if (type === 'flat') { // 볼에 댄 손
    blobs([[-8, 12, -9, 31, 8.4], [-1, 13, -1, 35, 8.6], [6, 12, 6, 32, 8.2], [10, 6, 17, 18, 8.6], [0, -4, 0, 10, 18]], S, 2.6, 'M-12,2 C-14,12 -12,20 0,22 C10,22 13,14 12,4 Z');
    return;
  }
  if (type === 'grip') {
    shape('M-9,-6 C-16,2 -17,16 -11,22 C-4,27 10,26 15,20 C18,12 16,2 9,-6 Z', S, { lw: 2.8, in: () => flat('M20,0 C12,14 0,20 -14,18 L-10,36 L24,34 Z', S.s) });
    if (!W) for (const y of [7, 13, 19]) brush([-14, y, -6, y + 2, 2, y], 1.9, S.in, 0.3, 0);
    return;
  }
  // 편하게 내린 손
  shape('M-9,-6 C-14,4 -16,14 -13,23 C-11,32 -4,37 3,35 C10,32 12,24 12,16 C13,8 12,0 9,-6 Z', S, { lw: 2.8, in: () => { flat('M16,-4 C10,10 8,24 -2,38 L20,38 Z', S.s); } });
  if (!W) { brush([-6, 22, -6, 28, -3, 33], 1.9, S.in, 0, 0.3); brush([1, 22, 2, 28, 3, 33], 1.9, S.in, 0, 0.3); }
  shape('M8,0 C14,4 17,12 14,20 C12,23 8,22 7,18 C7,12 5,8 3,4 Z', S, { lw: 2.4, stroke: 'M9,0 C14,4 17,12 14,20 C12,23 8,22 7,18 C7,13 6,10 4,7' });
}

// ───────── 옷 ─────────
const JACKETS = { 0: 1, 4: 1, 7: 1, 9: 1 };
function drawArm(J, side, spec, front, back) {
  // J: 어깨점, spec: 각도 [위팔, 아래팔] 또는 {to, bend}
  const s = side, U = 60, F = 54;
  if (K.held && K.held.item > 2 && K.held.side === s && ((Array.isArray(spec) && Math.abs(spec[0]) < 38) || back)) spec = { to: K.held.item === 3 ? [-34, -92] : [-40, -84], bend: -1, hand: 'grip' };
  let a1, a2;
  if (Array.isArray(spec)) { a1 = spec[0] * D; a2 = spec[1] * D; } else {
    const dx = spec.to[0] - J[0], dy = spec.to[1] - J[1], d = Math.max(26, Math.min(U + F - 1, Math.hypot(dx, dy)));
    const base = Math.atan2(dx, dy), k = Math.acos((U * U + d * d - F * F) / (2 * U * d));
    a1 = base + spec.bend * k; const ex = J[0] + Math.sin(a1) * U, ey = J[1] + Math.cos(a1) * U, h = Math.hypot(dx, dy) || 1;
    a2 = Math.atan2(J[0] + (dx / h) * d - ex, J[1] + (dy / h) * d - ey);
  }
  const E = [J[0] + Math.sin(a1) * U, J[1] + Math.cos(a1) * U], H = [E[0] + Math.sin(a2) * F, E[1] + Math.cos(a2) * F];
  const J0 = [J[0] - Math.sin(a1) * 15, J[1] - Math.cos(a1) * 15], b = bone(J0, E, H, 0.55), o = L.outfit, bodyW = K.bw;
  const type = spec.hand || (spec[2]) || 'rest', flip = (spec.flip || spec[3]) ? -1 : 1, ha = -(spec.ha !== undefined ? spec.ha * D : a2);
  const holding = K.held && K.held.side === s, up = Math.cos(a1) < 0.3; // up: 팔을 든 자세
  const drawHand = () => at(H[0], H[1], ha, () => {
    if (holding && K.held.item === 4) cup(ha * -s * flip);
    hand(holding && K.held.item > 2 ? 'grip' : type, back);
  }, -s * flip * 1.12, 1.12);
  const wS = (k) => [[0, 21 * bodyW * k], [0.5, 17 * bodyW * k], [1, 15 * k]];
  const folds = (T, wide = 1) => () => {
    const m = b.at(0.5), q = b.at(0.62), bend = Math.sin(a2 - a1);
    const sg = bend > 0 ? -1 : 1;
    if (Math.abs(bend) > 0.35) for (const [p, k] of [[m, 13], [q, 10]]) brush([p.x + p.nx * 18 * sg * wide * -1, p.y + p.ny * 18 * sg * wide * -1, p.x - p.nx * 4 * sg, p.y - p.ny * 4 * sg, p.x + p.nx * (k - 10) * sg, p.y + p.ny * (k - 10) * sg + 2], 2.6, T.in, 0.5, 0, 0.3);
    else { const p = b.at(0.52); brush([p.x + p.nx * 16, p.y + p.ny * 16, p.x + 2, p.y + 3, p.x - p.nx * 2, p.y + 1], 2.4, T.in, 0.5, 0, 0.3); const r = b.at(0.6); brush([r.x - r.nx * 16, r.y - r.ny * 16, r.x, r.y + 3, r.x + r.nx * 3, r.y], 2.2, T.in, 0.5, 0, 0.3); }
    const h0 = b.at(0.18), h1 = b.at(0.42), sd = h0.nx * 0.8 + h0.ny * 0.6 > 0 ? -1 : 1;
    brush([h0.x + h0.nx * 11 * sd, h0.y + h0.ny * 11 * sd, (h0.x + h1.x) / 2 + h0.nx * 12 * sd, (h0.y + h1.y) / 2 + h0.ny * 12 * sd, h1.x + h1.nx * 9 * sd, h1.y + h1.ny * 9 * sd], 4.5, T.h, 0, 0);
  };
  drawHand();
  if (o === 3) { // 걷은 소매
    tube(b, 0.3, 1.02, [[0, 14], [1, 11]], K.skin, { lw: 2.9 });
    tube(b, 0, 0.56, [[0, 21 * bodyW], [1, 19]], K.shirt, { round: 0.17, outer: up ? -2 * s : s, extra: folds(K.shirt) });
    tube(b, 0.47, 0.64, [[0, 19], [1, 18.5]], K.shirt, { capped: true, lw: 2.8 });
  } else if (JACKETS[o]) {
    tube(b, 0.8, 1.0, [[0, 13.5], [1, 13]], K.shirt, { lw: 2.6, capped: true });
    const k = o === 4 ? 1.13 : 1;
    tube(b, 0, 0.93, wS(k), K.main, { round: 0.17, outer: up ? -2 * s : s, extra: folds(K.main) });
    if (!W && o !== 4) { const p = b.at(0.86); for (const i of [0, 1]) { const q = b.at(0.86 - i * 0.07); ell(q.x + p.nx * s * 9, q.y + p.ny * s * 9, 2, 2, K.main.h2); } }
    if (o === 4) tube(b, 0.8, 0.94, [[0, 18.5], [1, 18.5]], K.main, { lw: 2.6, capped: true });
  } else if (o === 5 || o === 6) {
    tube(b, 0, 0.92, [[0, 22 * bodyW], [0.5, 19], [0.85, 18], [1, 16]], K.main, { round: 0.17, outer: up ? -2 * s : s, extra: folds(K.main) });
    tube(b, 0.85, 1.0, [[0, 15], [1, 13]], K.main, { lw: 2.7, capped: true, extra: () => { const p = b.at(0.86), q = b.at(1); for (const i of [-8, -3, 2, 7]) brush([p.x + p.nx * i, p.y + p.ny * i, (p.x + q.x) / 2 + p.nx * i, (p.y + q.y) / 2 + p.ny * i, q.x + q.nx * i, q.y + q.ny * i], 1.6, K.main.in, 0.5, 0.5); } });
  } else {
    tube(b, 0, 0.9, [[0, 21 * bodyW], [0.5, 17], [0.85, 16], [1, 14]], K.shirt, { round: 0.17, outer: up ? -2 * s : s, extra: folds(K.shirt) });
    tube(b, 0.83, 1.0, [[0, 14.5], [1, 14]], K.shirt, { lw: 2.6, capped: true });
    if (!W) { const p = b.at(0.92); ell(p.x + p.nx * 5 * s, p.y + p.ny * 5 * s, 1.9, 1.9, K.shirt.s2); }
  }
  if (holding && K.held.item === 3) at(H[0], H[1], 0, tablet);
  return H;
}
function cup(rot) {
  at(0, 12, -rot, () => {
    const T = tones('#f6f0e6');
    shape('M-17,-34 L17,-34 L13,24 C6,28 -6,28 -13,24 Z', T, { lw: 2.8, in: () => { flat('M8,-40 L6,34 L30,34 L30,-40 Z', T.s); flat('M-20,-16 L20,-16 L18,8 L-18,8 Z', '#b98457'); flat('M9,-16 L20,-16 L18,8 L7,8 Z', '#946540'); } });
    shape('M-20,-42 C-10,-46 10,-46 20,-42 L20,-33 C10,-30 -10,-30 -20,-33 Z', tones('#4a3a36'), { lw: 2.6 });
  });
}
function tablet() {
  const s = K.held.side;
  at(-s * 4, 0, -s * 0.12, () => {
    shape('M-30,-44 C-32,-48 -28,-50 -25,-50 L25,-50 C29,-50 32,-48 32,-44 L32,34 C32,38 29,40 25,40 L-25,40 C-29,40 -32,38 -32,34 Z', tones('#3a3f4c'), { lw: 3 });
    if (W) return;
    if (K.back) return;
    flat('M-26,-44 L26,-44 L26,34 L-26,34 Z', '#e8f1fb'); flat('M-26,-44 L26,-44 L26,-32 L-26,-32 Z', '#5a86c8');
    for (const [y, w, col] of [[-24, 34, '#a9bdd6'], [-16, 40, '#c5d3e5'], [-8, 26, '#c5d3e5']]) flat(`M-20,${y} L${-20 + w},${y} L${-20 + w},${y + 4} L-20,${y + 4} Z`, col);
    for (const [x, h, col] of [[-18, 12, '#7fb08a'], [-7, 22, '#e0a94f'], [4, 16, '#d9799a'], [15, 27, '#5a86c8']]) flat(`M${x},30 L${x},${30 - h} L${x + 7},${30 - h} L${x + 7},30 Z`, col);
    flat('M4,-50 L16,-50 L-10,40 L-24,40 Z', 'rgba(255,255,255,.3)');
  });
  at(0, 6, 0, () => blobs([[-s * 26, 4, -s * 14, 2, 8], [-s * 27, 13, -s * 15, 12, 8], [-s * 26, 22, -s * 16, 21, 7.5]], K.skin, 2.3));
}
function drawTie(loose = 0, end = -52) {
  const T = K.tie;
  shape(`M-6,${-160 + loose} C-9,-130 -13,-100 -14,${end - 18} L0,${end} L14,${end - 18} C13,-100 9,-130 6,${-160 + loose} Z`, T, { lw: 2.7, in: () => { flat(`M3,-170 C6,-120 5,-90 3,${end} L24,${end} L24,-170 Z`, T.s); brush([-7, -128, -9, -106, -9, -84], 3.6, T.h, 0, 0); brush([-4, -154 + loose, 0, -146, 1, -134], 2, T.in, 0.4, 0); } });
  shape(`M-10,${-178 + loose} C-4,${-181 + loose} 4,${-181 + loose} 10,${-178 + loose} C11,${-172 + loose} 8,${-164 + loose} 7,${-159 + loose} C3,${-156 + loose} -3,${-156 + loose} -7,${-159 + loose} C-8,${-164 + loose} -11,${-172 + loose} -10,${-178 + loose} Z`, T, { lw: 2.7, in: () => { flat(`M4,-184 L2,-150 L16,-150 L16,-184 Z`, T.s); brush([-6, -174 + loose, -2, -176 + loose, 2, -175 + loose], 3, T.h, 0, 0); } });
}
function collar(loose = 0) {
  const T = K.shirt;
  for (const s of [-1, 1]) at(0, 0, 0, () => shape(`M-20,-192 C-27,-186 -31,-178 -32,-168 L-17,${-154 + loose} L-2,${-178 + loose} C-8,-182 -14,-187 -20,-192 Z`, T, { lw: 2.6, in: () => flat('M-34,-166 L-18,-152 L-10,-168 C-18,-164 -26,-168 -30,-176 Z', T.s) }), s, 1);
}
const TORSO = 'M-22,-189 C-36,-185 -50,-181 -58,-170 C-62,-150 -56,-108 -52,-86 C-52,-62 -54,-46 -55,-26 C-30,-20 30,-20 55,-26 C54,-46 52,-62 52,-86 C56,-108 62,-150 58,-170 C50,-181 36,-185 22,-189 Z';
function shirtBody() {
  const T = K.shirt;
  shape(TORSO, T, { in: () => {
    flat('M34,-190 C40,-140 30,-90 34,-10 L80,-10 L80,-190 Z', T.s);
    flat('M-40,-190 C-20,-166 20,-166 40,-190 L40,-178 C24,-156 -16,-158 -40,-176 Z', T.s);
    brush([-54, -40, -36, -48, -22, -42], 2.4, T.in, 0, 0); brush([50, -48, 34, -58, 22, -52], 2.4, T.in, 0, 0); brush([-52, -86, -42, -80, -36, -82], 2.2, T.in, 0.4, 0); brush([52, -90, 42, -82, 34, -84], 2.2, T.in, 0.4, 0);
    if (!K.back) { brush([1, -170, 2, -100, 0, -24], 1.9, T.in, 0.5, 0.5); }
  } });
}
function pelvis(T, sit) {
  // 바지 허리
  const y = sit ? 0 : 20;
  shape(`M-53,-34 C-56,-18 -58,0 -56,${y} C-30,${y + 8} 30,${y + 8} 56,${y} C58,0 56,-18 53,-34 C30,-28 -30,-28 -53,-34 Z`, T, { stroke: `M-56,4 C-57,-10 -56,-20 -53,-34 C-30,-28 30,-28 53,-34 C56,-20 57,-10 56,4`, in: () => {
    flat('M30,-40 C34,-10 28,10 26,40 L70,40 L70,-40 Z', T.s);
    if (!K.back) { if (!sit) brush([0, -28, 3, -8, 0, 22], 2.4, T.in, 0.5, 0.3); brush([-46, -24, -42, -10, -52, 0], 2.2, T.in, 0.3, 0); brush([46, -24, 42, -10, 52, 0], 2.2, T.in, 0.3, 0); } else { brush([0, -28, -1, 0, 0, 24], 2.6, T.in, 0.5, 0.3); for (const s of [-1, 1]) brush([s * 38, -14, s * 26, -12, s * 16, -14], 2.4, T.in, 0.4, 0.4); }
  } });
}
function belt() {
  const T = tones('#3a2a26');
  shape('M-54,-37 C-30,-31 30,-31 54,-37 L55,-26 C30,-20 -30,-20 -55,-26 Z', T, { lw: 2.6 });
  if (!K.back) shape('M-9,-34 L9,-34 L9,-20 L-9,-20 Z', tones('#d8bb6a'), { lw: 2.2, in: () => flat('M-4,-30 L5,-30 L5,-24 L-4,-24 Z', '#3a2a26') });
}

function jacket(kind) {
  // kind 0 싱글, 9 더블, 7 짧은 재킷, 4 코트 안쪽
  const T = K.main, tx = K.tx, hem = kind === 7 ? -10 : 14, vy = kind === 9 ? -98 : -88, bk = K.back;
  const wst = kind === 7 ? 47 : 53, hw = kind === 7 ? 60 : 64;
  const outer = `C-36,-187 -50,-183 -60,-172 C-64,-150 -${wst + 4},-108 -${wst},-84 C-${wst + 2},-56 -${hw - 3},-30 -${hw},${hem}`;
  const outerR = `C${hw - 3},-30 ${wst + 2},-56 ${wst},-84 C${wst + 4},-108 64,-150 60,-172 C50,-183 36,-187`;
  if (bk) {
    shape(`M-22,-192 ${outer} C-30,${hem + 9} 30,${hem + 9} ${hw},${hem} ${outerR} 22,-192 Z`, T, { in: () => {
      flat('M30,-200 C40,-130 26,-80 38,40 L90,40 L90,-200 Z', T.s); brush([0, -184, 2, -90, 0, -22], 2.4, T.in, 0.4, 0.4); brush([0, -30, 3, -10, 6, 26], 3.4, T.in, 0.6, 0.8);
      brush([-52, -82, -36, -74, -20, -80], 2.6, T.in, 0.4, 0); brush([52, -82, 36, -74, 20, -80], 2.6, T.in, 0.4, 0); brush([-50, -150, -44, -120, -42, -96], 7, T.h, 0, 0);
    } });
    shape('M-26,-192 C-14,-184 14,-184 26,-192 L30,-178 C14,-170 -14,-170 -30,-178 Z', T, { lw: 2.8, fill: T.lap });
    return;
  }
  const cx = tx + (kind === 9 ? 14 : 2);
  shape(`M-22,-192 ${outer} C-40,${hem + 8} -20,${hem + 9} ${cx - 12},${hem + 8} C${cx - 4},${hem - 10} ${cx},${hem - 40} ${cx},-62 C${cx + 2},${hem - 40} ${cx + 6},${hem - 10} ${cx + 16},${hem + 8} C30,${hem + 9} 46,${hem + 7} ${hw},${hem} ${outerR} 22,-192 L${tx},${vy} Z`, T, { in: () => {
    flat('M34,-200 C46,-150 34,-100 40,-70 C44,-40 40,0 34,40 L90,40 L90,-200 Z', T.s);
    flat(`M${cx},-70 C${cx + 4},-40 ${cx + 8},-10 ${cx + 20},${hem + 14} L${cx + 34},${hem + 14} C${cx + 16},-20 ${cx + 12},-50 ${cx},-70 Z`, T.s);
    brush([-52, -88, -36, -80, -18, -86], 2.6, T.in, 0.5, 0); brush([-50, -78, -40, -72, -28, -74], 2, T.in, 0.5, 0); brush([52, -88, 36, -80, 20, -86], 2.6, T.in, 0.5, 0);
    brush([-54, -152, -50, -126, -46, -104], 7, T.h, 0, 0); brush([-50, -50, -54, -26, -54, 0], 6, T.h, 0, 0);
    brush([cx, vy + 8, cx + 1, -70, cx, -60], 2.8, T.in, 0.6, 0.6);
    // 주머니
    for (const s of [-1, 1]) { const x = s * 39 + tx * 0.5; trace(`M${x - 13},-38 L${x + 13},-38 L${x + 13},-29 C${x + 6},-27 ${x - 6},-27 ${x - 13},-29 Z`); c.fillStyle = T.lap; c.fill(); c.strokeStyle = T.in; c.lineWidth = 2; c.stroke(); }
    brush([30 + tx * 0.6, -128, 38, -130, 48, -132], 3.4, T.in, 0.7, 0.7);
  } });
  if (kind === 9 && !W) brush([tx - 1, vy, cx - 4, vy + 14, cx, vy + 34], 2.8, T.in, 0.6, 0.3);
  // 깃
  for (const s of [-1, 1]) {
    const peak = kind === 9, w = peak ? 50 : 42;
    c.save(); c.scale(s, 1); const t2 = tx * s;
    shape(`M-22,-194 C-30,-184 -34,-176 -36,-166 L-${w},${peak ? -164 : -150} L-${w - 9},-142 C-28,-122 -14,-102 ${t2 + (s < 0 && peak ? 8 : 0)},${vy} C-8,-116 -16,-150 -17,-176 Z`, T, { lw: 2.7, fill: T.lap, in: () => { flat(`M-${w + 2},-150 L-${w - 9},-138 C-28,-118 -12,-98 ${t2 + 4},${vy + 4} L${t2 - 2},${vy - 14} C-14,-112 -24,-130 -34,-146 Z`, T.b); } });
    if (!W) brush([-36, -166, -30, -160, -25, -158], 2.4, T.in, 0.6, 0.2);
    c.restore();
  }
  if (!W) {
    const B = tones(mix(T.b, T.l < 0.3 ? '#8a8fa3' : '#1c1a28', 0.45));
    const btn = (x, y) => { ell(x, y, 4.3, 4.3, T.ln); ell(x - 0.4, y - 0.4, 3.2, 3.2, B.b); ell(x - 1.2, y - 1.4, 1.1, 1.1, B.h2); };
    if (kind === 9) for (const y of [-80, -58, -36]) { btn(tx - 15, y); btn(tx + 13, y); } else { btn(cx - 5, -78); btn(cx - 5, -56); }
  }
}
function vest() {
  const T = K.main, tx = K.tx;
  if (K.back) return shape('M-22,-192 C-36,-188 -46,-184 -50,-176 C-42,-150 -48,-130 -56,-120 C-54,-100 -52,-60 -56,-24 C-30,-16 30,-16 56,-24 C52,-60 54,-100 56,-120 C48,-130 42,-150 50,-176 C46,-184 36,-188 22,-192 C10,-186 -10,-186 -22,-192 Z', T, { in: () => { flat('M28,-200 L34,0 L80,0 L80,-200 Z', T.s); brush([0, -186, 2, -100, 0, -20], 2.4, T.in, 0.4, 0.4); brush([-26, -62, 0, -56, 26, -62], 5, T.h, 0.6, 0.6); } });
  shape(`M-22,-192 C-36,-188 -46,-184 -50,-176 C-42,-150 -48,-130 -56,-120 C-54,-100 -52,-60 -56,-30 C-44,-22 -28,-18 -14,-12 L${tx},-24 L${14 + tx * 0.3},-12 C28,-18 44,-22 56,-30 C52,-60 54,-100 56,-120 C48,-130 42,-150 50,-176 C46,-184 36,-188 22,-192 L${tx},-112 Z`, T, { in: () => { flat('M32,-200 C40,-120 30,-60 36,0 L80,0 L80,-200 Z', T.s); brush([tx, -114, tx + 1, -70, tx, -24], 2.6, T.in, 0.6, 0.6); brush([-44, -166, -38, -146, -44, -122], 5, T.h, 0, 0); for (const s of [-1, 1]) brush([s * 44, -58, s * 34, -56, s * 22, -52], 3, T.in, 0.6, 0.4); brush([-52, -90, -40, -84, -30, -86], 2.3, T.in, 0.4, 0); } });
  if (!W) for (const y of [-102, -80, -58, -36]) { ell(tx - 5, y, 3.6, 3.6, T.ln); ell(tx - 5.4, y - 0.5, 2.6, 2.6, T.h2); }
}
function cardigan() {
  const T = K.main, tx = K.tx;
  if (K.back) return shape('M-22,-192 C-36,-187 -50,-183 -60,-172 C-64,-150 -58,-60 -62,-4 C-30,4 30,4 62,-4 C58,-60 64,-150 60,-172 C50,-183 36,-187 22,-192 C10,-186 -10,-186 -22,-192 Z', T, { in: () => { flat('M30,-200 L38,20 L90,20 L90,-200 Z', T.s); brush([-62, -18, 0, -10, 62, -18], 2.6, T.in, 0.6, 0.6); ribs(-60, 60, -14, 2, T); } });
  shape(`M-22,-192 C-36,-187 -50,-183 -60,-172 C-64,-150 -56,-60 -62,-6 C-44,2 -24,4 ${tx - 2},3 L${tx + 2},3 C24,4 44,2 62,-6 C56,-60 64,-150 60,-172 C50,-183 36,-187 22,-192 L${tx},-104 Z`, T, { in: () => {
    flat('M36,-200 C46,-120 34,-60 42,20 L90,20 L90,-200 Z', T.s);
    brush([-24, -190, -20, -140, tx - 9, -100], 2.4, T.in, 0.5, 0.5); brush([24, -190, 20, -140, tx + 9, -100], 2.4, T.in, 0.5, 0.5); brush([tx - 9, -100, tx - 9, -50, tx - 9, 4], 2.2, T.in, 0.6, 0.6); brush([tx + 9, -100, tx + 9, -50, tx + 9, 4], 2.2, T.in, 0.6, 0.6); brush([tx, -104, tx + 1, -50, tx, 4], 2, T.in, 0.5, 0.5);
    brush([-61, -20, -30, -13, tx - 9, -12], 2.3, T.in, 0.6, 0.6); brush([61, -20, 30, -13, tx + 9, -12], 2.3, T.in, 0.6, 0.6); ribs(-58, tx - 12, -15, 2, T); ribs(tx + 14, 58, -15, 2, T);
    for (const s of [-1, 1]) { const x = s * 36; trace(`M${x - 13},-58 L${x + 13},-58 L${x + 12},-32 C${x},-29 ${x},-29 ${x - 12},-32 Z`); c.strokeStyle = T.in; c.lineWidth = 2; c.stroke(); brush([x - 13, -53, x, -52, x + 13, -53], 1.7, T.in, 0.6, 0.6); }
    brush([-52, -152, -50, -124, -46, -96], 7, T.h, 0, 0);
  } });
  if (!W) for (const y of [-88, -64, -40, -16]) { ell(tx, y, 4.4, 4.4, T.ln); ell(tx - 0.4, y - 0.5, 3.3, 3.3, mix(T.b, T.l > 0.5 ? '#6b4433' : '#f3ead9', 0.6)); }
}
const ribs = (x0, x1, y0, y1, T) => { for (let x = x0 + 4; x < x1; x += 7) brush([x, y0, x, (y0 + y1) / 2, x, y1], 1.5, rgba(T.in, 0.7), 0.4, 0.4); };
function hoodie() {
  const T = K.main, tx = K.tx, bk = K.back;
  shape('M-24,-190 C-38,-187 -52,-183 -61,-172 C-66,-150 -64,-60 -65,-10 C-62,2 -58,6 -54,8 C-30,14 30,14 54,8 C58,6 62,2 65,-10 C64,-60 66,-150 61,-172 C52,-183 38,-187 24,-190 Z', T, { in: () => {
    flat('M38,-200 C48,-120 36,-60 44,30 L90,30 L90,-200 Z', T.s); brush([-66, -14, 0, -4, 66, -14], 2.6, T.in, 0.7, 0.7); ribs(-58, 58, -8, 10, T); brush([-54, -150, -54, -120, -50, -94], 7, T.h, 0, 0);
    if (!bk) { trace('M-34,-16 L-40,-34 C-34,-48 -28,-58 -22,-62 L22,-62 C28,-58 34,-48 40,-34 L34,-16 Z'); c.fillStyle = rgba(T.s, 0.6); c.fill(); c.strokeStyle = T.in; c.lineWidth = 2.4; c.stroke(); brush([-52, -92, -40, -84, -30, -88], 2.4, T.in, 0.5, 0); }
  } });
  if (bk) shape('M-44,-190 C-62,-160 -40,-112 0,-104 C40,-112 62,-160 44,-190 C20,-178 -20,-178 -44,-190 Z', T, { lw: 3, in: () => { flat('M10,-190 C44,-170 30,-120 0,-104 L70,-100 L70,-190 Z', T.s); brush([-30, -178, 0, -160, 30, -178], 3, T.in, 0, 0); } });
  else {
    shape(`M-34,-196 C-52,-186 -52,-164 -36,-150 C-22,-140 -8,-136 ${tx},-134 C8,-136 22,-140 36,-150 C52,-164 52,-186 34,-196 L24,-192 C22,-176 12,-164 ${tx},-158 C-12,-164 -22,-176 -24,-192 Z`, T, { lw: 3, in: () => { flat(`M-50,-170 C-30,-148 30,-148 54,-176 L54,-130 L-50,-130 Z`, T.s); brush([-38, -186, -42, -172, -32, -160], 5, T.h, 0, 0); } });
    if (!W) for (const s of [-1, 1]) { brush([tx + s * 13, -146, tx + s * 17, -124, tx + s * 14, -104], 4.2, '#2a2430', 0.8, 0.8); brush([tx + s * 13, -146, tx + s * 17, -124, tx + s * 14, -104], 2.4, '#f6f2ea', 0.8, 0.8); }
  }
}
function suspenders() {
  const T = K.main;
  if (W) return;
  const bx = (p) => { brush(p, 14, T.ln, 0.95, 0.95); brush(p, 9.4, T.b, 0.95, 0.95); brush(p.map((v, i) => (i % 2 ? v : v - 2)), 2, T.h, 0.5, 0.5); };
  if (K.back) { bx([-34, -178, -20, -120, 0, -92]); bx([34, -178, 20, -120, 0, -92]); bx([0, -92, 0, -60, 0, -36]); return; }
  for (const s of [-1, 1]) { bx([s * 31, -180, s * 31 + K.tx * 0.6, -110, s * 27, -38]); const x = s * 27; trace(`M${x - 7},-50 L${x + 7},-50 L${x + 6},-34 L${x - 6},-34 Z`); c.fillStyle = '#d8bb6a'; c.fill(); c.strokeStyle = '#4a3420'; c.lineWidth = 2; c.stroke(); }
}
function coat(P) {
  // 긴 코트: 앞이 열려 있고 안에 정장
  const T = K.main, tx = K.tx, bk = K.back, h = P.sit ? 46 : 92, sw = (P.lean || 0) * -0.9;
  const o = `C-38,-189 -52,-184 -62,-172 C-66,-150 -62,-104 -59,-80 C-62,-30 -72,40 ${-80 + sw},${h}`, r = `C72,40 62,-30 59,-80 C62,-104 66,-150 62,-172 C52,-184 38,-189`;
  if (bk) {
    shape(`M-24,-194 ${o} C-40,${h + 13} 40,${h + 13} ${80 + sw},${h} ${r} 24,-194 Z`, T, { in: () => { flat(`M30,-200 C44,-100 34,0 50,${h + 30} L110,${h + 30} L110,-200 Z`, T.s); brush([0, -184, 2, -100, 0, -40], 2.4, T.in, 0.4, 0.4); brush([0, -10, 2, 40, 4, h + 12], 3.8, T.in, 0.4, 0.9); brush([-34, -40, -40, 10, -46, h], 2.4, T.in, 0, 0.3); brush([-52, -150, -48, -110, -48, -90], 8, T.h, 0, 0); } });
    shape('M-57,-84 C-30,-76 30,-76 57,-84 L58,-68 C30,-60 -30,-60 -58,-68 Z', T, { lw: 2.6, fill: T.h });
    shape('M-30,-196 C-14,-186 14,-186 30,-196 L42,-170 C16,-158 -16,-158 -42,-170 Z', T, { lw: 2.9, fill: T.h });
    return;
  }
  // 옆자락 두 장
  for (const s of [-1, 1]) {
    c.save(); c.scale(s, 1); const t2 = tx * s;
    shape(`M-22,-194 ${s < 0 ? o.replace(`${-80 + sw},${h}`, `${-80 - sw},${h}`) : o} C-60,${h + 8} -40,${h + 10} -20,${h + 6} C-22,30 -24,-20 ${-22 + t2 * 0.5},-70 C-26,-110 -26,-150 -16,-186 Z`, T, { in: () => {
      if (s < 0) flat(`M-52,-200 C-60,-100 -40,0 -44,${h + 20} L-100,${h + 20} L-100,-200 Z`, T.s); else { brush([-58, -150, -52, -110, -52, -84], 8, T.h, 0, 0); brush([-58, -40, -66, 10, -70, 60], 7, T.h, 0, 0); }
      brush([-58, -78, -46, -70, -34, -76], 2.6, T.in, 0.5, 0); brush([-42, -10, -46, 40, -44, h], 2.4, T.in, 0, 0.3);
      trace('M-58,-34 L-36,-40 L-34,-29 L-57,-23 Z'); c.fillStyle = T.h; c.fill(); c.strokeStyle = T.in; c.lineWidth = 2.1; c.stroke();
    } });
    shape(`M-20,-198 C-34,-188 -42,-178 -45,-166 L-56,-152 L-44,-140 C-38,-112 -30,-88 ${-23 + t2 * 0.4},-66 C-26,-110 -24,-150 -16,-182 Z`, T, { lw: 2.8, fill: T.lap, in: () => flat('M-60,-150 L-44,-136 C-38,-108 -30,-84 -20,-62 L-26,-94 C-32,-116 -36,-130 -50,-150 Z', T.b) });
    if (!W) { brush([-45, -166, -38, -160, -32, -158], 2.4, T.in, 0.6, 0.2); for (const y of [-52, -26]) { ell(-31, y, 4.2, 4.2, T.ln); ell(-31.5, y - 0.6, 3, 3, T.h2); } }
    c.restore();
  }
}
function skirt(kind, P, T) {
  const sit = P.sit, h = sit ? 44 : 58, fl = (P.flare || 0) + (sit ? 0 : 0), sw = (P.sway || 0), w = (kind === 'pencil' ? (sit ? 60 : 54) : 70) + fl;
  if (kind === 'pencil') {
    shape(`M-50,-40 C-58,-14 -60,16 ${-w + sw},${h} C-30,${h + 9} 30,${h + 9} ${w + sw},${h} C60,16 58,-14 50,-40 Z`, T, { in: () => { flat(`M26,-50 C36,0 32,30 ${30 + sw},${h + 20} L90,${h + 20} L90,-50 Z`, T.s); brush([18, h - 18, 20, h, 22 + sw, h + 10], 3, T.in, 0.2, 0.8); brush([-46, 0, -34, 8, -24, 4], 2.4, T.in, 0.4, 0); brush([-44, -20, -50, 10, -48, 40], 6, T.h, 0, 0); } });
    return;
  }
  const n = 7, e = (i) => lerp(-w, w, i / n) + sw, y = (i) => h + 8 * Math.sin((i / n) * Math.PI);
  shape(() => { c.moveTo(-50, -40); c.quadraticCurveTo(-58, 6, e(0), y(0)); for (let i = 1; i <= n; i++) { c.quadraticCurveTo((e(i - 1) + e(i)) / 2 + 2, y(i - 0.5) + 6, e(i), y(i) - 1); } c.quadraticCurveTo(58, 6, 50, -40); c.closePath(); }, T, { in: () => {
    for (let i = 1; i < n; i++) { const x0 = lerp(-46, 46, i / n); c.beginPath(); c.moveTo(x0, -40); c.quadraticCurveTo(lerp(x0, e(i), 0.4), 0, e(i), y(i) + 6); c.lineTo(e(i) + 10, y(i) + 8); c.quadraticCurveTo(lerp(x0, e(i), 0.5) + 6, 0, x0, -40); c.fillStyle = T.s; c.fill(); brush([x0, -40, lerp(x0, e(i), 0.4), 0, e(i), y(i) + 2], 2.5, T.in, 0.3, 0.8); }
    flat(`M44,-40 C50,0 60,30 ${w + sw},${h + 12} L120,${h + 12} L120,-40 Z`, rgba(T.s2, 0.4));
  } });
}

// 앉았을 때 무릎을 덮는 치마
function lap(kind) {
  const T = K.bot, w = kind === 'pencil' ? 62 : 74;
  shape(`M-50,-16 C-62,-10 -${w + 2},14 -${w},40 C-${w - 20},52 -20,50 0,46 C20,50 ${w - 20},52 ${w},40 C${w + 2},14 62,-10 50,-16 C20,-6 -20,-6 -50,-16 Z`, T, { in: () => {
    flat('M-80,30 C-40,42 40,42 80,30 L80,60 L-80,60 Z', T.s); flat('M44,-20 C60,0 58,30 50,60 L90,60 L90,-20 Z', T.s);
    if (kind !== 'pencil') for (const x of [-48, -28, -9, 10, 29, 48]) brush([x * 0.72, -10, x * 1.1, 10, x * 1.22, 48], 2.5, T.in, 0.2, 0.8); else { brush([-6, -8, 2, 14, 0, 46], 2.6, T.in, 0, 0.6); }
    brush([-42, 2, -34, -4, -20, 0], 6, T.h, 0, 0);
  } });
}

// ───────── 다리 ─────────
function shoe(view, t0) {
  const T = K.shoe, k = L.shoes, sole = tones(k === 1 ? '#f4f4f6' : T.l < 0.3 ? '#4a3a34' : '#2c2430');
  if (view === 'side') {
    shape(k === 2 ? 'M-15,-34 L14,-34 C13,-18 15,-4 20,0 C30,3 38,8 39,16 L38,20 L-17,20 C-19,4 -16,-14 -15,-34 Z' : 'M-14,-6 C-4,-2 6,-2 12,-7 C16,2 25,4 33,8 C39,11 41,16 39,20 L-16,20 C-19,12 -17,2 -14,-6 Z', T, { lw: 3, in: () => { flat('M-24,12 C0,16 20,14 44,10 L44,26 L-24,26 Z', T.s); brush([18, 4, 26, 6, 32, 11], 5, T.h2, 0.2, 0); if (k === 1) { brush([6, 0, 12, 4, 14, 8], 3, sole.b, 0.6, 0.6); brush([13, 2, 18, 6, 19, 10], 3, sole.b, 0.6, 0.6); } if (k === 0) brush([20, 5, 18, 12, 20, 18], 2, T.in, 0.3, 0.3); if (k === 3) brush([2, 1, 12, 8, 24, 7], 3, T.in, 0.5, 0.5); if (k === 2) brush([-14, -26, 0, -23, 13, -26], 2.2, T.in, 0.5, 0.5); } });
    shape('M-17,18 L39,18 C40,21 39,24 37,24 L4,24 L2,22 L-5,22 L-6,24 L-17,24 Z', sole, { lw: 2.4 });
    return;
  }
  if (view === 'back') {
    shape(k === 2 ? 'M-15,-34 L15,-34 C15,-14 17,4 16,19 L-16,19 C-17,4 -15,-14 -15,-34 Z' : 'M-13,-6 C-6,-2 6,-2 13,-6 C17,4 18,12 16,19 L-16,19 C-18,12 -17,4 -13,-6 Z', T, { lw: 3, in: () => { flat('M4,-40 L6,30 L30,30 L30,-40 Z', T.s); brush([0, -4, 1, 6, 0, 18], 2.2, T.in, 0.5, 0.5); } });
    shape('M-16,17 L16,17 L16,24 L-16,24 Z', sole, { lw: 2.4 });
    return;
  }
  if (view === 'sole') { // 들린 발바닥
    shape('M-14,-8 C-18,8 -20,26 -12,34 C-6,40 6,40 12,34 C20,26 18,8 14,-8 Z', T, { lw: 3 });
    shape('M-12,2 C-16,14 -16,26 -10,31 C-4,36 4,36 10,31 C16,26 16,14 12,2 C6,-3 -6,-3 -12,2 Z', sole, { lw: 2.3, in: () => { brush([-13, 14, 0, 17, 13, 14], 2.4, sole.in, 0.5, 0.5); flat('M-16,-4 L16,-4 L16,12 L-16,12 Z', rgba(sole.s, 0.8)); } });
    return;
  }
  if (view === 'point') { // 앞으로 뻗은 발(발끝 아래)
    shape('M-14,-8 C-18,8 -20,22 -14,31 C-8,38 8,38 14,31 C20,22 18,8 14,-8 Z', T, { lw: 3, in: () => { flat('M6,-10 C10,10 8,30 0,40 L30,40 L30,-10 Z', T.s); brush([-10, 16, -8, 26, -2, 30], 4, T.h2, 0, 0); } });
    return;
  }
  // 정면: 발끝이 살짝 바깥
  shape(k === 2 ? 'M-15,-34 L15,-34 C15,-16 16,-2 21,5 C27,11 29,16 27,20 L-17,20 C-19,8 -15,-12 -15,-34 Z' : 'M-14,-7 C-6,-2 6,-2 14,-7 C17,1 23,5 26,11 C28,15 28,18 27,20 L-17,20 C-19,12 -18,2 -14,-7 Z', T, { lw: 3, in: () => {
    flat('M-24,12 C-4,17 14,15 34,9 L34,26 L-24,26 Z', T.s); brush([4, 6, 12, 6, 18, 11], 5, T.h2, 0.2, 0);
    if (k === 0) { brush([-13, 7, 4, 1, 20, 9], 2, T.in, 0.3, 0.3); for (const y of [-1, 3]) brush([-4, y, 2, y + 1.5, 8, y - 0.5], 1.8, T.in, 0.5, 0.5); }
    if (k === 1) { for (const y of [-1, 4]) brush([-6, y, 2, y + 2, 9, y], 2.8, '#ffffff', 0.7, 0.7); flat('M-20,11 C-8,7 14,8 30,14 L30,24 L-20,24 Z', sole.b); }
    if (k === 3) { brush([-12, 4, 2, 9, 16, 4], 4.6, T.in, 0.6, 0.6); brush([-12, 3, 2, 8, 16, 3], 2.4, T.h, 0.6, 0.6); }
    if (k === 2) { brush([-14, -27, 0, -23, 15, -27], 2.2, T.in, 0.5, 0.5); for (const y of [-16, -8, 0]) brush([-6, y, 1, y + 2, 8, y], 1.9, T.in, 0.5, 0.5); }
  } });
  shape('M-18,18 L28,18 C29,21 28,24 26,24 L-16,24 C-18,24 -19,21 -18,18 Z', sole, { lw: 2.4 });
}
function drawLeg(J, spec, side) {
  const [a, b0, l1 = 1, l2 = 1, view = 'front', fa = 0] = spec, T1 = 84 * l1, S1 = 85 * l2;
  const N = [J[0] + Math.sin(a * D) * T1, J[1] + Math.cos(a * D) * T1], A = [N[0] + Math.sin(b0 * D) * S1, N[1] + Math.cos(b0 * D) * S1];
  if (spec.sit) { N[0] = J[0] + side * 17; N[1] = J[1] + 22; A[0] = J[0] + side * 17; A[1] = J[1] + 86; }
  const b = spec.sit ? bone([J[0] + side * 9, J[1] + (K.bottom === 1 || K.bottom === 'pencil' ? 8 : -26)], N, A, 0.5) : bone(J, N, A, 0.45), T = K.bot, bt = K.bottom, sit = spec.sit;
  const wide = bt === 3, bend = Math.sin((b0 - a) * D);
  const drawShoe = () => at(A[0], A[1], -fa * D, () => shoe(view), view === 'side' ? 1 : side, 1);
  const bare = bt === 1 || bt === 2 || bt === 'pencil';
  if (!wide) { if (!(L.shoes === 2 && !bare)) drawShoe(); }
  if (bare) {
    tube(b, 0, 1, [[0, 22 * K.bw], [0.5, sit ? 21 : 16], [0.78, 15], [1, 11]], K.skin, { lw: 3, extra: () => { const p = b.at(0.5); brush([p.x - 7, p.y + 1, p.x, p.y + 5, p.x + 6, p.y + 1], 2, K.skin.in, 0, 0); } });
    const sock = bt === 2 ? tones('#f6f6fa') : K.sock, st = bt === 2 ? 0.8 : 0.6;
    tube(b, st, 1, [[0, 17], [st, 16], [0.8, 15.3], [1, 11.8]], sock, { lw: 2.9, capped: true, extra: () => { const p = b.at(st + 0.05); brush([p.x - p.nx * 16, p.y - p.ny * 16, p.x, p.y + 3, p.x + p.nx * 16, p.y + p.ny * 16], 1.8, sock.in, 0.4, 0.4); } });
    if (bt === 2) tube(b, 0, sit ? 0.5 : 0.46, [[0, 30 * K.bw], [0.5, sit ? 29 : 26]], T, { bulge: 4, extra: () => { const p = b.at(0.41); brush([p.x - p.nx * 26, p.y - p.ny * 26, p.x, p.y + 4, p.x + p.nx * 26, p.y + p.ny * 26], 2.2, T.in, 0.5, 0.5); } });
    if (L.shoes === 2) drawShoe();
    return A;
  }
  if (wide) drawShoe();
  const ws = wide ? [[0, 29 * K.bw], [0.5, sit ? 32 : 27], [1, 27]] : [[0, 27 * K.bw], [0.5, sit ? 28 : 21], [1, 16.5]];
  if (sit) ws.splice(0, 9, [0, 31 * K.bw], [0.42, 31 * K.bw], [0.75, wide ? 29 : 21], [1, wide ? 29 : 17]);
  if (L.shoes === 2 && !wide) { drawShoe(); }
  tube(b, 0, L.shoes === 2 && !wide ? 0.86 : wide ? 1.06 : 0.99, ws, T, { bulge: 2.5, round: sit ? 0.24 : 0, capped: sit, extra: () => {
    const p = b.at(0.5), q = b.at(0.9), r = b.at(0.96), sg = bend > 0 ? 1 : -1;
    if (sit) { flat(`M${J[0] - 40},${J[1] + 24} C${J[0]},${J[1] + 36} ${J[0] + 30},${J[1] + 34} ${J[0] + 60},${J[1] + 20} L${J[0] + 70},${J[1] + 110} L${J[0] - 70},${J[1] + 110} L${J[0] - 70},${J[1] + 24} Z`, T.s); brush([N[0] - 24, J[1] + 22, N[0], J[1] + 36, N[0] + 22, J[1] + 22], 2.8, T.in, 0, 0); brush([N[0] - 18, J[1] - 8, N[0] - 8, J[1] - 20, N[0] + 8, J[1] - 20], 9, T.h, 0, 0); brush([N[0] - 16, J[1] + 44, N[0] - 4, J[1] + 50, N[0] + 8, J[1] + 45], 2.4, T.in, 0.3, 0); } else if (Math.abs(bend) > 0.25) for (const [u, w] of [[0.46, 15], [0.56, 10]]) { const m = b.at(u); brush([m.x + m.nx * 23 * sg, m.y + m.ny * 23 * sg, m.x + m.nx * 6 * sg, m.y + m.ny * 6 * sg + 2, m.x - m.nx * (w - 12) * sg, m.y - m.ny * (w - 12) * sg], 2.6, T.in, 0.5, 0, 0.3); }
    if (!wide) { brush([q.x - q.nx * 17, q.y - q.ny * 17, q.x, q.y + 5, q.x + q.nx * 6, q.y + q.ny * 6], 2.4, T.in, 0.5, 0, 0.3); brush([r.x + r.nx * 17, r.y + r.ny * 17, r.x, r.y + 4, r.x - r.nx * 4, r.y - r.ny * 4], 2.2, T.in, 0.5, 0, 0.3); }
    const c0 = b.at(0.2), c1 = b.at(0.5), c2 = b.at(0.95), k = -5;
    if (!sit) brush([c0.x + k, c0.y, c1.x + k * 1.2, c1.y, c2.x + k * 0.6, c2.y], 2.6, T.h, 0, 0.3);
  } });
  return A;
}

// ───────── 자세 ─────────
// arm: [위팔각, 아래팔각, 손모양, 엄지뒤집기] 0=아래, +는 화면 오른쪽 / leg: [허벅지각, 정강이각, 길이비, 길이비, 신발방향, 발각도]
function pose(state, frame) {
  const f = frame ? 1 : 0;
  switch (state) {
    case 'walk1': return { face: 'walk', turn: 1, lean: 3, hipW: 17, aL: [-30, -14], aR: [26, 58], lL: [27, 12, 1, 1, 'side', -10], lR: [-16, -46, 1, 1, 'side', -34], side: 1, sway: -5, flare: 4 };
    case 'walk2': return { face: 'walk', turn: 1, lean: 3, hipW: 17, aL: [28, 62], aR: [-32, -12], lL: [-18, -48, 1, 1, 'side', -34], lR: [25, 10, 1, 1, 'side', -10], side: 1, sway: -5, flare: 4 };
    case 'run': return f ? { face: 'run', turn: 1, lean: 13, hipW: 17, aL: [44, 124, 'fist'], aR: [-58, 24, 'fist'], lL: [-26, -92, 1, 1, 'side', -78], lR: [58, -4, 1, 1, 'side', -4], side: 1, headRot: -6, sway: -14, flare: 14 }
      : { face: 'run', turn: 1, lean: 13, hipW: 17, aL: [-58, 22, 'fist'], aR: [44, 124, 'fist'], lL: [60, -4, 1, 1, 'side', -4], lR: [-26, -92, 1, 1, 'side', -78], side: 1, headRot: -6, sway: -14, flare: 14 };
    case 'back': return { back: 1, aL: [-11, -3], aR: [11, 3], lL: [-4, 0, 1, 1, 'back'], lR: [4, 0, 1, 1, 'back'] };
    case 'backwalk1': return { back: 1, lean: -1.5, headRot: 1, aL: [-20, 8], aR: [15, -14, 'rest'], lL: [-3, 1, 1, 1, 'back'], lR: [7, -2, 0.92, 0.66, 'sole'], flare: 3 };
    case 'backwalk2': return { back: 1, lean: 1.5, headRot: -1, aL: [-15, 14, 'rest'], aR: [20, -8], lL: [-7, 2, 0.92, 0.66, 'sole'], lR: [3, -1, 1, 1, 'back'], flare: 3 };
    case 'jump': return { face: 'jump', lean: -4, headRot: 3, aL: [-122, -158, 'open', 1], aR: [126, 152, 'open', 1], lL: [-34, 34, 0.86, 0.86, 'point', 12], lR: [30, -40, 0.9, 0.7, 'point', -30], flare: 16, over: 1 };
    case 'sit': return { face: 'sit', sit: 1, headRot: 2, aL: { to: [-42, -38], bend: -1 }, aR: { to: [42, -38], bend: 1 }, lL: Object.assign([-32, 3, 0.4, 0.95, 'front'], { sit: 1 }), lR: Object.assign([32, -3, 0.4, 0.95, 'front'], { sit: 1 }) };
    case 'joy': return { face: 'joy', headRot: f ? -5 : 4, lean: f ? 2 : -2, aL: [-134, -160, 'open', 1], aR: [134, 160, 'open', 1], lL: [-9, 2], lR: [9, -2], flare: 5, over: 1, fx: 'joy' };
    case 'sad': return { face: 'sad', headRot: 5, headDy: 13, pitch: 13, shrug: -5, tears: 1, aL: [-5, 5], aR: { to: [54, -206], bend: -1, hand: 'fist', ha: -150, over: 1 }, lL: [-1, 3], lR: [1, -3], fx: 'sad' };
    case 'angry': return { face: 'angry', puff: 1, headRot: -3, headDy: 3, shrug: 6, aL: [-46, 18, 'fist'], aR: [46, -18, 'fist'], lL: [-13, -4], lR: [13, 4], fx: 'angry' };
    case 'surprise': return { face: 'surprise', headRot: -3, headDy: -5, lean: -2, shrug: 5, aL: [-66, -152, 'open', 1], aR: [66, 152, 'open', 1], lL: [-7, 7], lR: [7, -7], over: 1, fx: 'surprise' };
    case 'shy': return { face: 'shy', headRot: 6, headDy: 5, pitch: 4, over: 1, aL: { to: [-72, -196], bend: 1, hand: 'flat', ha: 164 }, aR: { to: [76, -192], bend: -1, hand: 'flat', ha: -164 }, lL: [4, 5], lR: [-2, -7], fx: 'shy' };
    case 'sleep': return { face: 'sleep', headRot: 13, headDy: 12, pitch: 9, shrug: -4, lean: 2, aL: [-5, 3], aR: [8, 0], lL: [-3, 0], lR: [3, 0], bubble: 1, fx: 'sleep' };
    case 'dance': return { mirror: f, face: 'dance', turn: 0.5, lean: -8, headRot: 13, aL: { to: [-52, -40], bend: -1, hand: 'fist' }, aR: Object.assign([106, 146, 'open', 1], { over: 1 }), lL: [-10, 6], lR: [44, -12, 1, 0.92, 'side', 14], flare: 12, sway: 6, fx: 'dance' };
    case 'bow': return { face: 'bow', squash: 0.8, headDy: 88, pitch: 34, headK: 1.05, over: 0, shrug: 0, aL: { to: [-9, -46], bend: -1, hand: 'flat', ha: 38 }, aR: { to: [13, -52], bend: 1, hand: 'flat', ha: -42 }, lL: [-2, 1], lR: [2, -1], bow: 1 };
    case 'wave': return { face: 'wave', headRot: 5, lean: -1.5, aL: [-11, -3], aR: f ? [98, 172, 'open', 1] : [94, 140, 'open', 1], lL: [-4, 0], lR: [4, 0], over: 1, fx: 'wave' };
    case 'clap': return { face: 'clap', headRot: f ? -2 : 2, over: 1, aL: { to: [f ? -8 : -36, -118], bend: -1, hand: 'flat', ha: 150, over: 1 }, aR: { to: [f ? 10 : 38, -118], bend: 1, hand: 'flat', ha: -150, over: 1 }, lL: [-4, 0], lR: [4, 0] };
    case 'cheer': return { face: 'cheer', headRot: f ? -3 : 3, headDy: -3, aL: f ? [-150, -176, 'open', 1] : [-120, -150, 'open', 1], aR: f ? [150, 176, 'open', 1] : [120, 150, 'open', 1], lL: [-10, 4], lR: [10, -4], flare: 8, over: 1, fx: 'joy' };
    case 'five': return { face: 'five', turn: 0.6, lean: 5, headRot: -3, aL: [-24, -8], aR: [128, 158, 'open', 1], lL: [-12, 2], lR: [12, -4], over: 1, flare: 6 };
    default: return { face: 'idle', headRot: 0, aL: [-12, -2], aR: [12, 2], lL: [-4, 0], lR: [4, 0] };
  }
}

// ───────── 소지품 ─────────
function lanyard(P) {
  const T = tones('#3f6fc0'), x = K.tx + (P.lean || 0) * -0.8;
  if (!W) for (const s of [-1, 1]) { const p = [s * 26, -186, s * 22, -140, x, -104]; brush(p, 7.6, T.ln, 0.9, 0.9); brush(p, 4.6, T.b, 0.9, 0.9); }
  at(x, -104, (P.lean || 0) * -0.03, () => {
    blobs([[0, -2, 0, 5, 5]], tones('#b9bfca'), 1.8);
    shape('M-20,8 C-20,5 -18,4 -16,4 L16,4 C18,4 20,5 20,8 L20,56 C20,59 18,60 16,60 L-16,60 C-18,60 -20,59 -20,56 Z', tones('#ffffff'), { lw: 2.6, line: '#2b2e3a', in: () => {
      flat('M-24,0 L24,0 L24,16 L-24,16 Z', T.b); flat('M-10,20 L10,20 L10,42 L-10,42 Z', '#cfdcee'); ell(0, 28, 4.6, 5, K.hair.b); ell(0, 30, 3.6, 4, K.skin.b); ell(0, 42, 8, 7, K.main.b); flat('M-13,46 L13,46 L13,49 L-13,49 Z', '#9aa3b4'); flat('M-9,52 L9,52 L9,54.5 L-9,54.5 Z', '#c2c9d6');
    } });
  });
}
function tote(H) {
  // 어깨에 멘 천가방
  const T = tones('#e9dcc0'), s = K.held.side, x = s * 94, y = -62;
  at(x, y, s * -0.06, () => shape('M-33,0 C-10,4 10,4 33,0 L37,72 C12,79 -12,79 -37,72 Z', T, { lw: 3, in: () => { flat('M14,-6 C18,30 12,60 16,90 L50,90 L50,-6 Z', T.s); brush([-32, 8, 0, 12, 33, 8], 1.9, T.in, 0.5, 0.5); at(0, 40, 0, () => { c.strokeStyle = '#a5303a'; c.lineWidth = 3; trace('M-13,-9 L13,-9 L13,11 L-13,11 Z M-5,-9 C-5,-16 5,-16 5,-9 M-13,0 L13,0'); c.stroke(); }); brush([-28, 30, -22, 44, -28, 62], 2, T.in, 0, 0); } }));
}

function strap() {
  const T = tones('#e9dcc0'), s = K.held.side;
  if (!W) for (const d of [1, 0]) { const p = [s * 40, -181, s * (66 + d * 5), -178, s * (78 + d * 8), -110, s * (d ? 110 : 82), -56]; brush(p, 8.4, T.ln, 0.9, 0.9); brush(p, 5, d ? T.s : T.b, 0.9, 0.9); }
}

// ───────── 효과 ─────────
function star(x, y, r, col, ln) {
  const d = () => { c.moveTo(x, y - r); c.quadraticCurveTo(x + r * 0.18, y - r * 0.18, x + r, y); c.quadraticCurveTo(x + r * 0.18, y + r * 0.18, x, y + r); c.quadraticCurveTo(x - r * 0.18, y + r * 0.18, x - r, y); c.quadraticCurveTo(x - r * 0.18, y - r * 0.18, x, y - r); c.closePath(); };
  shape(d, { b: col, ln }, { lw: 2.2 });
}
function effects(fx, hx, hy, frame) {
  const heart = (x, y, k, r = 0) => at(x, y, r, () => shape('M0,12 C-22,-2 -16,-18 -6,-16 C-2,-15 0,-11 0,-9 C0,-11 2,-15 6,-16 C16,-18 22,-2 0,12 Z', tones('#f4899c'), { lw: 2.3, in: () => ell(-7, -9, 2.6, 3.2, '#ffe1e6') }), k, k);
  const note = (x, y, k, r) => at(x, y, r, () => { const T = tones('#5a6fc4'); blobs([[-9, 12, 6.5], [-3, 11, -3, -16, 4], [-3, -16, 9, -9, 5, 6, -16]], T, 2.3); }, k, k);
  if (fx === 'joy') { star(66, 196, 15, '#ffd95c', '#8a5a1a'); star(452, 238, 12, '#ffd95c', '#8a5a1a'); star(90, 330, 9, '#ff9fb0', '#8a3040'); star(436, 344, 13, '#8fd3f0', '#2f6a8a'); }
  if (fx === 'dance') { note(446, 196, 1.35, 0.15); note(82, 226, 1.15, -0.25); star(60, 330, 10, '#ffd95c', '#8a5a1a'); }
  if (fx === 'shy') { heart(414, 208, 1.1, 0.25); heart(442, 262, 0.72, 0.1); }
  if (fx === 'angry') {
    const R = tones('#e2483f');
    at(hx + 104, hy - 208, 0.1, () => { for (let i = 0; i < 4; i++) at(0, 0, i * Math.PI / 2, () => { const p = [5, -21, 5, -5, 21, -5]; if (W) { c.beginPath(); c.moveTo(5, -21); c.quadraticCurveTo(5, -5, 21, -5); c.lineWidth = 9 + EDGE * 2; c.strokeStyle = WHITE; c.stroke(); } else { brush(p, 10.5, R.ln, 0.8, 0.8); brush(p, 6, R.b, 0.8, 0.8); } }); });
    const S = { b: '#ffffff', ln: '#8b93a8' };
    blobs([[hx - 126, hy - 176, 10], [hx - 141, hy - 187, 12], [hx - 154, hy - 172, 9]], S, 2.4);
  }
  if (fx === 'surprise') { const R = tones('#f2b431'); for (const [x, y, r] of [[-54, -286, -0.32], [0, -296, 0], [54, -286, 0.32]]) at(hx + x, hy + y, r, () => blobs([[0, -13, 0, 9, 8]], R, 2.4)); }
  if (fx === 'sad') { const B = { b: '#b9d6f2', ln: '#5f8fc0' }; for (const [x, y, k] of [[-128, -196, 1], [-142, -158, 0.7]]) at(hx + x, hy + y, 0.2, () => shape('M0,-14 C5,-4 9,1 8,7 C6,15 -6,15 -8,7 C-9,1 -5,-4 0,-14 Z', B, { lw: 2.2 }), k, k); }
  if (fx === 'sleep') {
    const zz = (x, y, k) => at(x, y, -0.12, () => { const d = 'M-11,-12 L11,-12 L-11,12 L11,12'; if (W) { trace(d); c.lineWidth = (8 + 2 * EDGE) / 1; c.strokeStyle = WHITE; c.stroke(); } else { trace(d); c.lineWidth = 10; c.strokeStyle = '#33456f'; c.stroke(); trace(d); c.lineWidth = 5; c.strokeStyle = '#9db7ee'; c.stroke(); } }, k, k);
    zz(410, 214, 0.8); zz(440, 172, 1.05); zz(472, 120, 1.3);
  }
  if (fx === 'wave') for (const [x, y, k] of [[436, 238, 1], [454, 232, 1.4]]) { // 손 흔드는 선
    const xx = x + (frame ? 6 : 0); c.beginPath(); c.moveTo(xx, y); c.quadraticCurveTo(xx + 9 * k, y + 13 * k, xx + 4 * k, y + 32 * k); c.lineWidth = W ? 5 + EDGE * 2 : 5; c.strokeStyle = W ? WHITE : '#6f7a94'; c.stroke();
  }
}

// ───────── 전체 조립 ─────────
function render(P, blink, frame) {
  const bw = K.bw, F = FACE[P.face] || FACE.idle, lean = (P.lean || 0) * D, back = !!P.back;
  const hipX = P.hipW || 25;
  // 발바닥이 752에 닿도록 골반 높이를 정한다
  const reach = (l) => { if (l.sit) return 110; const [a, b, l1 = 1, l2 = 1, v = 'front', fa = 0] = l; const toe = v === 'side' ? Math.max(0, Math.sin(fa * -D)) * 36 : 0; return Math.cos(a * D) * 84 * l1 + Math.cos(b * D) * 85 * l2 + (v === 'point' ? 34 : v === 'sole' ? 30 : 24 * Math.max(0.25, Math.cos(fa * D)) + toe); };
  const rA = reach(P.lL), rB = reach(P.lR), py = 752 - Math.max(rA, rB), px = 256 - (P.lean || 0) * 2.2;
  const cs = Math.cos(lean), sn = Math.sin(lean), sq = P.squash || 1;
  const toW = (x, y) => [px + x * cs - y * sq * sn, py + x * sn + y * sq * cs];
  const neck = toW(0, -190), shr = P.shrug || 0;
  const inTorso = (f) => { c.save(); c.translate(px, py); c.rotate(lean); c.scale(1, sq); f(); c.restore(); };
  const headRot = (P.headRot || 0) * D + lean * 0.35, hk = (P.headK || 1) * 1.03;
  const inHead = (f) => { c.save(); c.translate(neck[0], neck[1] + (P.headDy || 0)); c.rotate(headRot); if (hk !== 1) c.scale(hk, hk); f(); c.restore(); };
  const bt = K.bottom, skirted = bt === 1 || bt === 'pencil';
  const legL = () => drawLeg([px - hipX * bw, py], P.lL, -1), legR = () => drawLeg([px + hipX * bw, py], P.lR, 1);
  const shW = P.side ? 48 : 55;
  const armL = () => inTorso(() => drawArm([-shW * bw, -160 - shr], -1, P.aL, !P.side, back)), armR = () => inTorso(() => drawArm([(P.side ? 46 : 55) * bw, -160 - shr], 1, P.aR, !P.side, back));

  if (!back) inHead(() => { drawBackHair('front'); });
  if (P.sit) { /* 앉은 다리는 몸통 위에 그린다 */ } else if (P.side) { armR(); legR(); legL(); } else if (P.back && P.lL[4] === 'sole') { legR(); legL(); } else if (P.back) { legL(); legR(); } else { legL(); legR(); }
  if (K.held && K.held.item > 2 && back) armL(); // 앞에 든 물건은 등 뒤에서 가려진다
  // 목
  inTorso(() => at(0, 0, 0, () => shape('M-17,-212 C-16,-194 -19,-186 -26,-180 L26,-180 C19,-186 16,-194 17,-212 Z', K.skin, { lw: 3, stroke: 'M-17,-212 C-16,-194 -19,-186 -26,-180 M26,-180 C19,-186 16,-194 17,-212', in: () => flat('M-30,-210 L30,-210 L30,-190 C10,-178 -10,-180 -30,-192 Z', K.skin.s2) })));
  inTorso(() => {
    c.save(); c.scale(bw, 1);
    const o = L.outfit;
    if (!skirted) pelvis(K.bot, P.sit);
    if (skirted) skirt(bt === 'pencil' ? 'pencil' : 'pleat', P, K.bot);
    shirtBody();
    if (!back) { c.save(); c.translate(K.tx, 0); if (o === 6) { collar(4); } else { drawTie(o === 3 ? 9 : 0, o === 1 || o === 3 || o === 8 ? -46 : -62); collar(o === 3 ? 7 : 0); } c.restore(); }
    if (o === 1 || o === 3 || o === 8) { belt(); }
    if (o === 8) { suspenders(); if (!back) { c.save(); c.translate(K.tx, 0); collar(); c.restore(); } }
    if (o === 2) vest();
    if (o === 5) cardigan();
    if (o === 6) hoodie();
    if (o === 0 || o === 7 || o === 9) jacket(o);
    if (o === 4) { if (!back) jacket(0); coat(P); }
    if (back && (o === 1 || o === 3 || o === 8)) shape('M-24,-194 C-12,-186 12,-186 24,-194 L30,-178 C12,-168 -12,-168 -30,-178 Z', K.shirt, { lw: 2.7 });
    if (L.item === 1 && !back) lanyard(P);
    c.restore();
  });
  if (P.sit) { legL(); legR(); if (skirted) inTorso(() => { c.save(); c.scale(bw, 1); lap(bt); c.restore(); }); }
  if (K.held && K.held.item === 2 && K.held.side < 0) inTorso(tote);
  const ovL = P.over || P.aL.over, ovR = P.over || P.aR.over;
  const front = K.held && K.held.item > 2 && back;
  if (!ovL && !front) armL();
  if (!ovR && !P.side) armR();
  if (K.held && K.held.item === 2) inTorso(strap);
  inHead(() => {
    if (back) drawHeadBack(P); else drawHeadFront(P, F, blink);
    hat(back ? 'back' : 'front', back ? 0 : (P.turn || 0) * 0.21, P.pitch || 0, 1);
  });
  if (ovL) armL();
  if (ovR && !P.side) armR();
  if (P.fx) effects(P.fx, neck[0], neck[1] + (P.headDy || 0), frame);
}

export function drawDoll(ctx, look, state, { frame = 0, blink = false } = {}) {
  L = cleanLook(look);
  const P = pose(state, frame), eyeC = L.eyeColor;
  const hairT = hairTones(L.hairColor);
  K = {
    skin: skinTones(L.skin), hair: hairT, tone: hairTones(L.toneColor), main: tones(L.outfitColor), shirt: tones(L.shirtColor), tie: tones(L.tieColor), shoe: tones(L.shoeColor), hatc: tones(L.hatColor), sock: tones('#34363f'),
    eye: { b: eyeC, d: mix(mul(eyeC, 0.42), '#1c1030', 0.4), l: mix(vivid(mul(eyeC, 1.5), 1.5), '#ffd9a8', 0.22), l2: mix(vivid(mul(eyeC, 1.7), 1.4), '#fff2cc', 0.5), r: mix(mul(eyeC, 0.35), '#1a0f22', 0.55), p: mix(mul(eyeC, 0.2), '#150c1c', 0.6) },
    brow: mix(mul(L.hairColor, lum(L.hairColor) > 0.6 ? 0.62 : 0.72), '#3a2228', 0.35), mouth: mix(mul(L.skin, 0.34), '#7a1f2a', 0.45),
    bw: L.body ? 1.02 : 0.92, tx: (P.turn || 0) * 7, back: !!P.back, bottom: L.outfit === 7 ? 'pencil' : L.bottom, bot: tones(L.outfit === 7 ? L.outfitColor : L.bottomColor), held: L.item >= 2 && !(L.item > 2 && ['shy', 'bow', 'dance'].includes(state)) ? { item: L.item, side: L.item === 2 ? -1 : -1 } : null,
  };
  const prev = c;
  c = ctx;
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round'; c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  if (P.mirror) { c.translate(DOLL_W, 0); c.scale(-1, 1); }
  try {
    W = true; render(P, blink, frame);
    W = false; render(P, blink, frame);
  } finally { W = false; c.restore(); c = prev; }
}
