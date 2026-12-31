// 그림 작업실: 올린 자캐 그림을 다듬고, 동작별 그림의 크기를 맞추고, 공유 이미지를 그린다.
import { LIMITS, ALL_FLOORS, canEnter } from './shared.js';
import { png8, canPng8 } from './png8.js';

const MAX_FILE = 20 * 1024 * 1024;
const MAX_SIDE = 900;
const SPRITE_H = 880; // 올리는 그림의 최대 높이와 너비
const SET_BYTES = 1_100_000; // 한 사람의 그림 한 벌. 넘으면 예전 높이(640)까지만 줄여 본다
const SPRITE_W = 900;
const PAD = 6;
const W = 1200;
const H = 675;
const SANS = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", "Noto Sans CJK KR", sans-serif';
const SERIF = '"Noto Serif KR", "Noto Serif CJK KR", "Nanum Myeongjo", AppleMyungjo, Batang, serif';
const FLOOR_NAMES = { RF: '옥상층', '4F': '경영진', '3F': '특수사업', '2F': '일반업무', '1F': '공용시설', B1: '지하시설' };

/* ---------- 캔버스 기본 ---------- */

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function context(c, opts) {
  const ctx = c.getContext('2d', opts);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

// 크게 줄일 때는 절반씩 줄여야 선이 덜 깨진다.
function resize(src, w, h) {
  let cur = src;
  let cw = src.width;
  let ch = src.height;
  while (cw > w * 2 && ch > h * 2) {
    cw = Math.ceil(cw / 2);
    ch = Math.ceil(ch / 2);
    const step = makeCanvas(cw, ch);
    context(step).drawImage(cur, 0, 0, cw, ch);
    cur = step;
  }
  const out = makeCanvas(w, h);
  context(out).drawImage(cur, 0, 0, out.width, out.height);
  return out;
}

function fitWithin(src, maxW, maxH) {
  const k = Math.min(1, maxW / src.width, maxH / src.height);
  return resize(src, src.width * k, src.height * k);
}

const blobOf = (canvas, type, quality) =>
  new Promise((ok, fail) =>
    canvas.toBlob((b) => (b ? ok(b) : fail(new Error('그림을 저장하지 못했어요.'))), type, quality));

/* ---------- 올리기와 다듬기 ---------- */

export async function loadUpload(file) {
  if (!file) throw new Error('그림 파일을 골라 주세요.');
  const okType = /^image\/(png|jpeg|webp)$/.test(file.type) ||
    (!file.type && /\.(png|jpe?g|webp)$/i.test(file.name || ''));
  if (!okType) throw new Error('PNG, JPG, WEBP 그림만 올릴 수 있어요.');
  if (file.size > MAX_FILE) throw new Error('그림이 너무 커요. 20MB 이하로 올려 주세요.');
  let bmp;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('그림을 열 수 없어요. 파일이 깨지지 않았는지 확인해 주세요.');
  }
  const out = fitWithin(bmp, MAX_SIDE, MAX_SIDE);
  out.fit = out.width / bmp.width; // 원본에서 줄인 비율
  bmp.close();
  return out;
}

export function hasAlpha(canvas) {
  const { width: w, height: h } = canvas;
  const d = context(canvas, { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const clear = (x, y) => (d[(y * w + x) * 4 + 3] < 128 ? 1 : 0);
  let edge = 0;
  let edgeN = 0;
  for (let x = 0; x < w; x++) {
    edge += clear(x, 0) + clear(x, h - 1);
    edgeN += 2;
  }
  for (let y = 0; y < h; y++) {
    edge += clear(0, y) + clear(w - 1, y);
    edgeN += 2;
  }
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 40000)));
  let all = 0;
  let allN = 0;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      all += clear(x, y);
      allN++;
    }
  }
  return edge / edgeN >= 0.02 || all / allN >= 0.03;
}

// 네 변에서 흔한 색만 배경의 출발점으로 삼는다. 아래쪽에 잘려 닿은 옷자락까지 지우지 않기 위해서다.
function borderSeeds(d, w, h, seedT) {
  const list = [];
  for (let x = 0; x < w; x++) list.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) list.push(y * w, y * w + w - 1);
  const key = (p) => ((d[p * 4] >> 3) << 10) | ((d[p * 4 + 1] >> 3) << 5) | (d[p * 4 + 2] >> 3);
  const hist = new Map();
  for (const p of list) hist.set(key(p), (hist.get(key(p)) || 0) + 1);
  const bins = [...hist.keys()];
  const good = new Set();
  const r2 = (seedT / 8) ** 2;
  for (const a of bins) {
    let sum = 0;
    for (const b of bins) {
      const dr = (a >> 10) - (b >> 10);
      const dg = ((a >> 5) & 31) - ((b >> 5) & 31);
      const db = (a & 31) - (b & 31);
      if (dr * dr + dg * dg + db * db <= r2) sum += hist.get(b);
    }
    if (sum >= list.length * 0.12) good.add(a);
  }
  return good.size ? list.filter((p) => good.has(key(p))) : list;
}

export function removeBackground(canvas, tolerance = 30) {
  const { width: w, height: h } = canvas;
  const n = w * h;
  const out = makeCanvas(w, h);
  const ctx = context(out, { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const tol = Math.min(100, Math.max(0, Number(tolerance) || 0));
  const seedT = 12 + tol * 1.2;
  const localT = 6 + tol * 0.3;
  const seedT2 = seedT * seedT;
  const localT2 = localT * localT;

  const bg = new Uint8Array(n);
  const origin = new Int32Array(n); // 이 픽셀까지 번져 온 출발점의 색
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  for (const p of borderSeeds(d, w, h, seedT)) {
    if (bg[p]) continue;
    bg[p] = 1;
    origin[p] = (d[p * 4] << 16) | (d[p * 4 + 1] << 8) | d[p * 4 + 2];
    queue[tail++] = p;
  }

  const visit = (q, p) => {
    if (bg[q]) return;
    const i = q * 4;
    const j = p * 4;
    const o = origin[p];
    if (d[i + 3] >= 16) {
      let r = d[i] - d[j];
      let g = d[i + 1] - d[j + 1];
      let b = d[i + 2] - d[j + 2];
      if (r * r + g * g + b * b > localT2) return;
      r = d[i] - (o >> 16);
      g = d[i + 1] - ((o >> 8) & 255);
      b = d[i + 2] - (o & 255);
      if (r * r + g * g + b * b > seedT2) return;
    }
    bg[q] = 1;
    origin[q] = o;
    queue[tail++] = q;
  };
  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    if (x > 0) visit(p - 1, p);
    if (x < w - 1) visit(p + 1, p);
    if (p >= w) visit(p - w, p);
    if (p < n - w) visit(p + w, p);
  }

  // 경계 2px: 배경색이 섞인 만큼 투명하게 하고, 섞인 배경색은 빼서 테두리 잔상을 줄인다.
  const ring = new Uint8Array(n);
  const near = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1];
  for (let pass = 1; pass <= 2; pass++) {
    for (let p = 0; p < n; p++) {
      if (bg[p] || ring[p]) continue;
      const x = p % w;
      let from = -1;
      for (let k = 0; k < 8; k++) {
        const q = p + near[k];
        if (q < 0 || q >= n || Math.abs((q % w) - x) > 1) continue;
        if (pass === 1 ? bg[q] : ring[q] === 1) {
          from = q;
          break;
        }
      }
      if (from < 0) continue;
      ring[p] = pass;
      const o = origin[from];
      origin[p] = o;
      const i = p * 4;
      const br = o >> 16;
      const bgG = (o >> 8) & 255;
      const bb = o & 255;
      const dist = Math.hypot(d[i] - br, d[i + 1] - bgG, d[i + 2] - bb);
      let a = Math.min(1, dist / (seedT * (pass === 1 ? 2.2 : 1.4)));
      a = Math.max(pass === 1 ? 0.2 : 0.65, a);
      if (a >= 1) continue;
      d[i] = (d[i] - (1 - a) * br) / a;
      d[i + 1] = (d[i + 1] - (1 - a) * bgG) / a;
      d[i + 2] = (d[i + 2] - (1 - a) * bb) / a;
      d[i + 3] *= a;
    }
  }
  for (let p = 0; p < n; p++) if (bg[p]) d[p * 4 + 3] = 0;
  ctx.putImageData(img, 0, 0);
  return out;
}

// 투명하지 않은 부분의 범위. 전부 투명하면 null
export function bounds(canvas) {
  const { width: w, height: h } = canvas;
  const d = context(canvas, { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] <= 8) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

function mustBounds(canvas) {
  const b = bounds(canvas);
  if (!b) throw new Error('그림이 모두 투명해요. 배경 지우기 강도를 낮춰 보세요.');
  return b;
}

export function trim(canvas, pad = PAD) {
  const b = mustBounds(canvas);
  const out = makeCanvas(b.w + pad * 2, b.h + pad * 2);
  context(out).drawImage(canvas, b.x, b.y, b.w, b.h, pad, pad, b.w, b.h);
  return out;
}

// x, y: 잘라낼 창의 중심(원본에 대한 0~1 비율). scale: 1이면 cover, 클수록 확대.
export function cropPhoto(canvas, { x = 0.5, y = 0.4, scale = 1 } = {}) {
  const k = Math.max(480 / canvas.width, 640 / canvas.height) * Math.max(1, scale || 1);
  const sw = 480 / k;
  const sh = 640 / k;
  const sx = Math.min(canvas.width - sw, Math.max(0, x * canvas.width - sw / 2));
  const sy = Math.min(canvas.height - sh, Math.max(0, y * canvas.height - sh / 2));
  const out = makeCanvas(480, 640);
  context(out).drawImage(canvas, sx, sy, sw, sh, 0, 0, 480, 640);
  return out;
}

// 배경을 지우지 않은 사진은 흰 테를 두른 사진 카드로 만든다.
export function photoCard(canvas) {
  const out = makeCanvas(canvas.width + 40, canvas.height + 40);
  const ctx = context(out);
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.fillStyle = '#fff';
  ctx.fillRect(4, 4, out.width - 8, out.height - 8);
  ctx.drawImage(canvas, 20, 20);
  return out;
}

// 동작별 그림을 한 벌로 맞춘다. 결과는 모두 같은 크기의 캔버스이고 발이 맨 아래(여백 6px)에 온다.
// 원본 크기가 서로 같으면 그린 비율과 좌우 중심을 그대로 두고, 다르면 서 있는 키에 맞춘다.
// pics: [{key, c: 다듬은 캔버스, b?: bounds 결과, solid?: 사진 카드}]
// base: 이미 올려 둔 그림의 기준(앞서 돌려받은 base). 있으면 그 크기에 맞춘다.
export function frameSet(pics, base = null) {
  if (!pics.length) return { map: new Map(), base };
  const list = pics.map((p) => ({ ...p, b: p.b || mustBounds(p.c), size: p.solid ? '' : `${p.c.width}x${p.c.height}` }));
  const lead = list.find((p) => p.key === 'idle') || list[0];
  const center = (b) => b.x + b.w / 2;
  const ref = base || { figH: lead.b.h, H: 0, size: lead.size, k: 1, cx: center(lead.b), real: lead.b.h / (lead.c.fit || 1) };
  let half = 0;
  let H = ref.H;
  for (const p of list) {
    const same = p.size && p.size === ref.size;
    let tall = ref.figH;
    if (!same && p.key === 'sit') { // 앉은 그림을 선 키만큼 늘리면 거인이 된다
      const r = ref.real ? p.b.h / (p.c.fit || 1) / ref.real : 0;
      tall *= r > 0.55 && r <= 1 ? r : 0.85;
    }
    p.k = same ? ref.k : tall / p.b.h;
    p.cx = same ? ref.cx : center(p.b);
    half = Math.max(half, (p.cx - p.b.x) * p.k, (p.b.x + p.b.w - p.cx) * p.k);
    H = Math.max(H, p.b.h * p.k + PAD * 2);
  }
  const W = half * 2 + PAD * 2;
  const s = base ? 1 : Math.min(1, (SPRITE_H - PAD) / H, SPRITE_W / W);
  const map = new Map();
  for (const p of list) {
    const out = makeCanvas(W * s, H * s);
    const k = p.k * s;
    context(out).drawImage(p.c, p.b.x, p.b.y, p.b.w, p.b.h, out.width / 2 + (p.b.x - p.cx) * k, out.height - PAD - p.b.h * k, p.b.w * k, p.b.h * k);
    map.set(p.key, out);
  }
  return { map, base: { ...ref, figH: ref.figH * s, H: map.get(lead.key).height, k: ref.k * s } };
}

async function encode(canvas, flat) {
  for (const q of [0.92, 0.84, 0.74, 0.62]) {
    let blob = await blobOf(canvas, 'image/webp', q);
    if (blob.type !== 'image/webp') blob = await blobOf(canvas, flat ? 'image/jpeg' : 'image/png', q); // 사파리
    if (blob.size <= LIMITS.spriteBytes) return blob;
    if (blob.type !== 'image/png') continue;
    for (const n of canPng8() ? [256, 144] : []) if ((blob = await png8(canvas, n)).size <= LIMITS.spriteBytes) return blob;
    break;
  }
  return null;
}

// 한 벌을 파일로. 하나라도 용량을 넘으면 전부 같은 비율로 줄여 키가 어긋나지 않게 한다.
export async function exportSet(map, onStep) {
  for (let k = 1; ; k *= 0.85) {
    const out = new Map();
    for (const [key, c] of map) {
      const blob = await encode(k === 1 ? c : resize(c, c.width * k, c.height * k));
      if (!blob) break;
      out.set(key, blob);
      onStep?.(out.size, map.size);
    }
    if (out.size === map.size) {
      const tall = Math.max(...[...map.values()].map((c) => c.height)) * k;
      if (tall <= 650 || [...out.values()].reduce((n, b) => n + b.size, 0) <= SET_BYTES) return out;
    }
    if (k < 0.12) throw new Error('그림 용량을 줄이지 못했어요. 다른 그림으로 올려 주세요.');
  }
}

export const exportAvatar = async (canvas) => (await exportSet(new Map([['idle', canvas]]))).get('idle');

const clearPixels = (canvas) => {
  const d = context(canvas, { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
  return false;
};

// 증명사진과 사원증: 자르거나 지우지 않고 올린 그대로 파일로 만든다.
export async function exportPaper(canvas) {
  const flat = !clearPixels(canvas);
  for (let k = 1; k > 0.2; k *= 0.85) {
    const blob = await encode(k === 1 ? canvas : resize(canvas, canvas.width * k, canvas.height * k), flat);
    if (blob) return blob;
  }
  throw new Error('그림 용량을 줄이지 못했어요. 다른 그림으로 올려 주세요.');
}

// 물건 그림: 배경을 지웠으면 여백을 자르고, 큰 그림은 줄인다.
export function thingPicture(raw, { cut = true, tolerance = 30 } = {}) {
  const c = hasAlpha(raw) ? trim(raw) : cut ? trim(removeBackground(raw, tolerance)) : raw;
  return fitWithin(c, 512, 512);
}

// 트윗 링크의 그림. X의 큰 카드에 맞게 가로 1200까지 줄인다. 직접 붙이는 그림은 크게(big) 만든다
export async function toBlob(canvas, { big = false } = {}) {
  const max = big ? 4 * 1024 * 1024 : LIMITS.shareBytes, k = big ? 1 : Math.min(1, 1200 / canvas.width, 1600 / canvas.height);
  let cur = makeCanvas(Math.round(canvas.width * k), Math.round(canvas.height * k));
  const ctx = context(cur);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, cur.width, cur.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, cur.width, cur.height);
  for (;;) {
    let blob;
    for (const q of [0.92, 0.85, 0.76, 0.66]) {
      blob = await blobOf(cur, 'image/jpeg', q);
      if (blob.size <= max) return blob;
    }
    if (cur.width <= 200) return blob;
    cur = resize(cur, cur.width * 0.85, cur.height * 0.85);
  }
}

/* ---------- 글꼴 ---------- */

const SAMPLE = '온라인 사옥 출입증 근무일지 부서 기수 아이디 한마디 허가 당직 확인 비공식 팬 사이트 0123456789 ABCDEFGR @_';

async function loadFonts(extra = '') {
  if (typeof document === 'undefined' || !document.fonts) return;
  const text = SAMPLE + extra;
  const fonts = [
    ...[400, 600, 700, 800].map((w) => `${w} 32px "Pretendard Variable"`),
    ...[700, 900].map((w) => `${w} 32px "Noto Serif KR"`),
  ];
  const all = Promise.allSettled(fonts.map((f) => document.fonts.load(f, text)));
  await Promise.race([all, new Promise((ok) => setTimeout(ok, 4000))]);
}

export async function ready() {
  await loadFonts();
}

/* ---------- 그리기 도구 ---------- */

let logoPromise;
function loadLogo() {
  logoPromise ||= new Promise((ok) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => {
      logoPromise = undefined;
      ok(null);
    };
    img.src = new URL('../assets/logo_symbol.png', import.meta.url).href;
  });
  return logoPromise;
}

const theme = (night) => (night ? { paper: '#0C0C0D', ink: '#F6F6F7', line: '#8E8E94' } : { paper: '#FFFFFF', ink: '#111111', line: '#8E8E94' });
const SIDE = { paper: '#0C0C0D', ink: '#FFFFFF', line: '#8E8E94' }; // 왼쪽 안내판은 낮에도 검다
const LIGHT = { paper: '#ECECEE', ink: '#111111', line: '#8E8E94' }; // 검은 바탕에서 캐릭터가 서는 밝은 벽

function sheet(night) {
  const c = makeCanvas(W, H);
  const ctx = context(c);
  const t = theme(night);
  ctx.fillStyle = t.paper;
  ctx.fillRect(0, 0, W, H);
  return { c, ctx, t };
}

const font = (size, weight, serif) => `${weight} ${size}px ${serif ? SERIF : SANS}`;

function line(ctx, x1, y1, x2, y2, width = 1.5, color) {
  const was = ctx.strokeStyle;
  if (color) ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = was;
}

// 한 줄. 칸보다 길면 글자를 줄인다.
function text(ctx, str, x, y, { size, weight = 700, serif = false, max = Infinity, align = 'left', color }) {
  ctx.save();
  ctx.font = font(size, weight, serif);
  const wide = ctx.measureText(str).width;
  if (wide > max) ctx.font = font((size * max) / wide, weight, serif);
  ctx.textAlign = align;
  if (color) ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  const used = Math.min(wide, max);
  ctx.restore();
  return used;
}

// 띄어쓰기를 우선해서 줄바꿈. 긴 낱말만 글자 단위로 자른다.
function breakLines(ctx, str, max) {
  const lines = [];
  let cur = '';
  for (const word of str.split(/\s+/).filter(Boolean)) {
    const joined = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(joined).width <= max) {
      cur = joined;
      continue;
    }
    if (cur) lines.push(cur);
    cur = '';
    for (const ch of word) {
      if (cur && ctx.measureText(cur + ch).width > max) {
        lines.push(cur);
        cur = '';
      }
      cur += ch;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// 칸 안에 세로 가운데 정렬로 여러 줄. 넘치면 글자를 줄인다.
function paragraph(ctx, str, x, top, w, h, { size, weight = 600, lines: maxLines = 2 }) {
  ctx.save();
  let s = size;
  let rows;
  for (;;) {
    ctx.font = font(s, weight);
    rows = breakLines(ctx, str, w);
    if ((rows.length <= maxLines && rows.length * s * 1.25 <= h) || s <= 12) break;
    s -= 1;
  }
  const lh = s * 1.25;
  let y = top + (h - rows.length * lh) / 2 + lh / 2;
  ctx.textBaseline = 'middle';
  for (const row of rows) {
    ctx.fillText(row, x, y);
    y += lh;
  }
  ctx.restore();
}

// 이름: 한 줄로 충분히 크면 한 줄, 아니면 두 줄.
function bigName(ctx, name, x, top, w, h, one, two) {
  ctx.save();
  ctx.font = font(one, 900, true);
  const fit1 = Math.min(one, (one * w) / ctx.measureText(name).width);
  let rows = [name];
  let size = fit1;
  const chars = Array.from(name);
  if (fit1 < one * 0.78 && chars.length > 3) {
    const spaces = chars.map((c, i) => (c === ' ' ? i : -1)).filter((i) => i > 0);
    const mid = chars.length / 2;
    const at = spaces.length
      ? spaces.reduce((a, b) => (Math.abs(b - mid) < Math.abs(a - mid) ? b : a))
      : Math.ceil(mid);
    const split = [chars.slice(0, at).join('').trim(), chars.slice(at).join('').trim()];
    const widest = Math.max(...split.map((r) => ctx.measureText(r).width));
    const fit2 = Math.min(two, (one * w) / widest);
    if (fit2 > fit1) {
      rows = split;
      size = fit2;
    }
  }
  ctx.font = font(size, 900, true);
  ctx.textBaseline = 'middle';
  const lh = size * 1.14;
  let y = top + (h - rows.length * lh) / 2 + lh / 2;
  for (const row of rows) {
    ctx.fillText(row, x, y);
    y += lh;
  }
  ctx.restore();
}

function hatch(ctx, x, y, w, h, gap = 7) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let k = -h; k < w; k += gap) {
    ctx.moveTo(x + k, y + h);
    ctx.lineTo(x + k + h, y);
  }
  ctx.stroke();
  ctx.restore();
}

async function sideColumn(ctx, page, rank) {
  const t = SIDE;
  const logo = await loadLogo();
  ctx.fillStyle = page.paper === SIDE.paper ? '#1A1A1C' : t.paper;
  ctx.fillRect(0, 0, 250, H);
  const back = ctx.fillStyle;
  ctx.fillStyle = ctx.strokeStyle = t.ink;
  if (logo) {
    const h = 78;
    const w = (logo.width / logo.height) * h;
    const tint = makeCanvas(w * 2, h * 2);
    const tc = context(tint);
    tc.drawImage(logo, 0, 0, tint.width, tint.height);
    tc.globalCompositeOperation = 'source-in';
    tc.fillStyle = t.ink;
    tc.fillRect(0, 0, tint.width, tint.height);
    ctx.drawImage(tint, 125 - w / 2, 22, w, h);
  }
  text(ctx, 'SAJANG', 125, 134, { size: 34, weight: 900, serif: true, align: 'center', max: 200 });
  text(ctx, 'COMPANY', 125, 170, { size: 34, weight: 900, serif: true, align: 'center', max: 200 });
  line(ctx, 24, 190, 226, 190, 1.5, t.line);
  text(ctx, '온라인 사옥', 125, 222, { size: 22, weight: 800, align: 'center' });
  line(ctx, 24, 238, 226, 238, 1.5, t.line);

  ALL_FLOORS.forEach((floor, i) => {
    const y = 250 + i * 56;
    const open = canEnter(rank, floor);
    ctx.lineWidth = 2;
    if (open) {
      ctx.fillRect(24, y, 62, 44);
    } else {
      hatch(ctx, 24, y, 62, 44);
      ctx.fillStyle = back;
      ctx.fillRect(36, y + 9, 38, 26);
      ctx.fillStyle = t.ink;
    }
    ctx.strokeRect(24, y, 62, 44);
    text(ctx, floor, 55, y + 31, { size: 25, weight: 900, serif: true, align: 'center', color: open ? t.paper : t.ink });
    text(ctx, FLOOR_NAMES[floor], 98, y + 30, { size: 22, weight: open ? 800 : 400, max: 128 });
    line(ctx, 24, y + 50, 226, y + 50, 1, '#55555A');
  });

  ctx.fillRect(24, 604, 18, 14);
  text(ctx, '출입 가능', 48, 617, { size: 15, weight: 600 });
  hatch(ctx, 130, 604, 18, 14, 5);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(130, 604, 18, 14);
  text(ctx, '통제 구역', 154, 617, { size: 15, weight: 600 });
  ctx.fillStyle = ctx.strokeStyle = page.ink;
  line(ctx, 250, 0, 250, H, 1.5, page.line);
}

function footer(ctx) {
  text(ctx, '비공식 팬 사이트', 1172, 662, { size: 17, weight: 600, align: 'right' });
}

// 아바타는 비율을 지켜 바닥에 세우고, 발밑에 아크릴 받침을 둔다.
function standee(ctx, img, cx, floorY, maxW, maxH) {
  const iw = img?.naturalWidth || img?.width || 0;
  const ih = img?.naturalHeight || img?.height || 0;
  const k = iw && ih ? Math.min(maxW / iw, maxH / ih) : 0;
  const w = iw * k;
  const h = ih * k;
  const baseW = Math.min(maxW + 20, Math.max(120, w * 0.85));
  ctx.lineWidth = 2;
  for (const dy of [0, 7]) {
    ctx.beginPath();
    ctx.ellipse(cx, floorY + dy, baseW / 2, 13, 0, dy ? 0 : -Math.PI, Math.PI);
    ctx.stroke();
  }
  line(ctx, cx - baseW / 2, floorY, cx - baseW / 2, floorY + 7, 2);
  line(ctx, cx + baseW / 2, floorY, cx + baseW / 2, floorY + 7, 2);
  if (k) ctx.drawImage(img, cx - w / 2, floorY + 3 - h, w, h);
  else text(ctx, '그림 없음', cx, floorY - 60, { size: 24, weight: 600, align: 'center' });
}

// 평면도의 방 한 칸: 굵은 벽, 창, 기둥, 왼쪽 벽의 여닫이문.
function room(ctx, t, x, y, w, h) {
  ctx.lineWidth = 11;
  ctx.strokeRect(x, y, w, h);

  for (const wx of [x + w * 0.17, x + w * 0.59]) {
    const ww = w * 0.24;
    ctx.fillStyle = t.paper;
    ctx.fillRect(wx, y - 7, ww, 14);
    ctx.fillStyle = t.ink;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(wx, y - 6, ww, 12);
    line(ctx, wx, y, wx + ww, y, 1.5);
  }

  const dy = y + 44;
  const door = 66;
  ctx.fillStyle = t.paper;
  ctx.fillRect(x - 8, dy, 16, door);
  ctx.fillStyle = t.ink;
  line(ctx, x - 6, dy, x + 6, dy, 3);
  line(ctx, x - 6, dy + door, x + 6, dy + door, 3);
  line(ctx, x, dy + door, x + door, dy + door, 3);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, dy + door, door, -Math.PI / 2, 0);
  ctx.stroke();

  for (const [px, py] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
    ctx.fillStyle = t.paper;
    ctx.fillRect(px - 10, py - 10, 20, 20);
    ctx.fillStyle = t.ink;
    ctx.lineWidth = 3;
    ctx.strokeRect(px - 10, py - 10, 20, 20);
  }
}

// 도장. 낮에는 검은 잉크, 밤에는 흰 잉크로 찍는다.
function stamp(ctx, t, cx, cy, angle, draw) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.strokeStyle = ctx.fillStyle = t.ink;
  draw((path, outer) => {
    ctx.save();
    ctx.fillStyle = t.paper;
    path(outer + 5);
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = 5;
    path(outer);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    path(outer - 8);
    ctx.stroke();
  });
  ctx.restore();
}

// 증명사진: 자르지 않고 칸 안에 넣어 가는 은색 테를 두른다.
function idPhoto(ctx, t, img, x, y, w, h) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const k = Math.min(w / iw, h / ih);
  const pw = iw * k;
  const ph = ih * k;
  const px = x + (w - pw) / 2;
  const py = y + (h - ph) / 2;
  ctx.drawImage(img, px, py, pw, ph);
  ctx.save();
  ctx.strokeStyle = t.line;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(px, py, pw, ph);
  ctx.strokeRect(px - 8, py - 8, pw + 16, ph + 16);
  ctx.restore();
}

function dateString(v) {
  if (v === undefined || v === null || v === '') return '';
  if (typeof v === 'string' && !v.includes('T')) return v;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/* ---------- 출입증 ---------- */

export async function renderPass(profile, avatarImg, { deptName = '', serial = '', issuedAt, night = false, photo = null } = {}) {
  const name = String(profile?.name || '이름 없음');
  const gen = String(profile?.gen || '');
  const handle = String(profile?.handle || '');
  const motto = String(profile?.motto || '');
  const no = String(profile?.no || '');
  await loadFonts(name + deptName + gen + handle + motto + serial + no + '사번');

  const { c, ctx, t } = sheet(night);
  ctx.fillStyle = ctx.strokeStyle = t.ink;
  await sideColumn(ctx, t, profile?.rank);

  text(ctx, '온라인 사옥 출입증', 280, 70, { size: 48, weight: 900, serif: true, max: 880 });
  line(ctx, 280, 90, 1172, 90, 3);

  if (photo) idPhoto(ctx, t, photo, 290, 122, 412, 506);
  else {
    const wall = night ? LIGHT : t;
    ctx.fillStyle = wall.paper;
    ctx.fillRect(278, 110, 436, 530);
    ctx.fillStyle = ctx.strokeStyle = wall.ink;
    room(ctx, wall, 290, 122, 412, 506);
    standee(ctx, avatarImg, 496, 596, 366, 444);
    ctx.fillStyle = ctx.strokeStyle = t.ink;
  }

  const x = 738;
  const right = 1172;
  const vx = 836;
  const vw = right - vx;
  bigName(ctx, name, x, 102, right - x, 190, 112, 82);
  line(ctx, x, 298, right, 298, 3);

  const label = (s, y) => text(ctx, s, x, y, { size: 21, weight: 600 });
  label('부서', 343);
  text(ctx, deptName || '소속 없음', vx, 354, { size: 52, weight: 800, max: vw });
  line(ctx, x, 374, right, 374, 1.5, t.line);
  label('기수', 409);
  text(ctx, gen || '없음', vx, 412, { size: 32, weight: 700, max: vw });
  line(ctx, x, 426, right, 426, 1.5, t.line);
  label('아이디', 461);
  text(ctx, handle ? `@${handle}` : '없음', vx, 464, { size: 31, weight: 700, max: vw });
  line(ctx, x, 478, right, 478, 1.5, t.line);
  label('한마디', 517);
  if (motto) paragraph(ctx, motto, vx, 481, vw, 60, { size: 26 });
  else text(ctx, '없음', vx, 520, { size: 26, weight: 600 });
  line(ctx, x, 544, right, 544, 3);

  label(no ? '사번' : '일련번호', 577);
  text(ctx, no || String(serial), vx, 578, { size: 24, weight: 700, max: 196 });
  label('발급일', 613);
  text(ctx, dateString(issuedAt ?? Date.now()), vx, 614, { size: 24, weight: 700, max: 196 });

  stamp(ctx, t, 1112, 591, -0.14, (ring) => {
    ring((s) => {
      ctx.beginPath();
      ctx.rect(-s, -s, s * 2, s * 2);
    }, 44);
    text(ctx, '출입', 0, -3, { size: 31, weight: 900, serif: true, align: 'center', max: 74 });
    text(ctx, '허가', 0, 30, { size: 31, weight: 900, serif: true, align: 'center', max: 74 });
  });

  footer(ctx);
  return c;
}

/* ---------- 근무일지 ---------- */

function longDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '');
  if (!m) return s || '';
  const day = '일월화수목금토'[new Date(+m[1], +m[2] - 1, +m[3]).getDay()];
  return `${+m[1]}년 ${+m[2]}월 ${+m[3]}일 ${day}요일`;
}

function duration(min) {
  const m = Math.max(0, Math.round(Number(min) || 0));
  if (m < 60) return `${m}분`;
  return m % 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m / 60}시간`;
}

export async function renderLog(profile, avatarImg, log = {}, { deptName = '', night = false } = {}) {
  const name = String(profile?.name || '이름 없음');
  const gen = String(profile?.gen || '');
  const rooms = (log.rooms || []).slice(0, 6).join(', ') || '없음';
  const items = (log.items || []).join(', ') || '없음';
  const jobs = (log.jobs || []).join(', ') || '오늘은 둘러보기만 했다';
  const met = (log.met || []).length ? `${log.met.length}명 (${log.met.slice(-4).join(', ')}${log.met.length > 4 ? ' 외' : ''})` : '없음';
  const memo = String(log.memo || '');
  const duty = String(log.duty || '');
  await loadFonts(name + deptName + gen + rooms + jobs + met + items + memo + duty + '년월일요시간분장번없음');

  const { c, ctx, t } = sheet(night);
  ctx.fillStyle = ctx.strokeStyle = t.ink;
  await sideColumn(ctx, t, profile?.rank);

  const used = text(ctx, '근무일지', 280, 72, { size: 52, weight: 900, serif: true });
  text(ctx, longDate(log.date), 280 + used + 24, 70, { size: 28, weight: 700, max: 880 - 280 - used - 24 });
  line(ctx, 280, 92, 1172, 92, 3);

  const x = 280;
  const right = 878;
  const lw = 148;
  const vx = x + lw + 18;
  const vw = right - vx - 14;
  const rows = [
    ['출퇴근', `${log.in || '기록 없음'}${log.out ? ` 부터 ${log.out} 까지` : ' 출근'}, ${duration(log.minutes)}`, 62, 28, 1],
    ['처리한 업무', jobs, 98, 28, 3],
    ['다닌 곳', rooms, 78, 27, 2],
    ['만난 사원', met, 70, 28, 2],
    ['건넨 것', `명함 ${Number(log.cards) || 0}장, 물건 ${Number(log.given) || 0}개`, 56, 28],
    ['챙긴 물건', items, 68, 27, 2],
  ];
  let y = 112;
  line(ctx, x, y, right, y, 3);
  for (const [label, value, h, size, lines] of rows) {
    text(ctx, label, x + lw / 2, y + h / 2 + 8, { size: 23, weight: 700, align: 'center' });
    paragraph(ctx, value, vx, y, vw, h, { size: size || 32, weight: 800, lines });
    y += h;
    line(ctx, x, y, right, y, 1.5, t.line);
  }
  line(ctx, x, y, right, y, 3);
  line(ctx, x, 112, x, y, 3);
  line(ctx, x + lw, 112, x + lw, y, 1.5, t.line);
  line(ctx, right, 112, right, y, 3);

  const memoTop = y + 14;
  const memoH = 638 - memoTop;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, memoTop, right - x, memoH);
  line(ctx, x + lw, memoTop, x + lw, memoTop + memoH, 1.5, t.line);
  text(ctx, '한마디', x + lw / 2, memoTop + memoH / 2 + 8, { size: 23, weight: 700, align: 'center' });
  if (memo) paragraph(ctx, memo, vx, memoTop + 4, vw, memoH - 8, { size: 28, weight: 700 });

  const rx = 904;
  const rw = 1172 - rx;
  bigName(ctx, name, rx, 108, rw, 130, 68, 54);
  text(ctx, deptName || '소속 없음', rx, 278, { size: 40, weight: 800, max: rw });
  if (gen) text(ctx, gen, rx, 312, { size: 24, weight: 600, max: rw });
  line(ctx, rx, 328, 1172, 328, 3);

  if (night) {
    ctx.fillStyle = LIGHT.paper;
    ctx.fillRect(rx, 340, 164, 298);
    ctx.fillStyle = ctx.strokeStyle = LIGHT.ink;
  }
  standee(ctx, avatarImg, 984, 614, night ? 140 : 160, 262);
  ctx.fillStyle = ctx.strokeStyle = t.ink;

  stamp(ctx, t, 1121, 588, -0.14, (ring) => {
    ring((r) => {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
    }, 51);
    text(ctx, '당직', 0, -19, { size: 15, weight: 800, align: 'center' });
    text(ctx, duty || '근무', 0, 11, { size: 28, weight: 900, serif: true, align: 'center', max: 74 });
    text(ctx, '확인', 0, 32, { size: 15, weight: 800, align: 'center' });
  });

  footer(ctx);
  return c;
}
