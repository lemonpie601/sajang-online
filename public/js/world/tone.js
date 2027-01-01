// 색 맞추기. 물건마다 따로 적힌 색을 방의 색 한 벌로 모은다: 흑백 바탕 + 나무 한 가지 + 방의 색 하나.
// 물건 코드의 색을 일일이 고치지 않고, 쌓을 때(batch.js 의 geo 와 decal) 한 번 거른다. 밝기는 지키고 채도와 색조만 옮긴다.
// 방의 색은 [색조(OKLCH 각도), 채도 한도]. 그 색조에서 벗어난 색은 채도를 OFF 까지 낮춘다.
export const HUE = {
  hall: [155, 0.03], forest: [158, 0.042], navy: [258, 0.045], coral: [42, 0.062], teal: [222, 0.034], mustard: [78, 0.045], wine: [14, 0.05], olive: [118, 0.032], emerald: [162, 0.042], slate: [245, 0.026], safety: [82, 0.05], deck: [150, 0.05],
};
const OFF = 0.02, GOODS = 0.07; // 방의 색이 아닌 것, 상품처럼 알록달록해야 하는 것의 채도 한도
// 눈에 띄어야 안전한 것은 그대로 둔다: 소화기, 비상구, 화재 경보, 작은 빨간 의자
export const RAW = new Set(['extinguisher', 'fireAlarm', 'exitSign', 'evacMap', 'cctv', 'elecPanel', 'veggieBox', 'gardenBed', 'fishTank']);
const KEEP = new Set(['#c8352c']), SHOPS = /store|vending|snackShelf|iceFreezer|cafeBack|trophy/i;

/* ── 색 셈: #rrggbb ↔ OKLCH ── */
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), gam = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);
const toLch = (h) => { if (h.length === 4) h = '#' + [1, 2, 3].map((i) => h[i] + h[i]).join(''); const n = parseInt(h.slice(1), 16), r = lin((n >> 16) / 255), g = lin(((n >> 8) & 255) / 255), b = lin((n & 255) / 255), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b), A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s; return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360]; };
const toHex = (L, C, H) => { const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3; return '#' + [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => Math.round(Math.max(0, Math.min(1, gam(v))) * 255).toString(16).padStart(2, '0')).join(''); };
const gap = (a, b) => Math.abs(((a - b + 540) % 360) - 180), soft = (c, cap) => cap * (1 - Math.exp(-c / cap * 1.15));

// 나무는 검은 나무, 호두, 참나무 셋뿐. 색조와 채도를 하나로 모으고 밝기만 셋 가까이로 당긴다
const wood = (L, C) => { if (L < 0.33 || C < 0.012) return [L, C * 0.6, 62]; const to = L < 0.6 ? 0.43 : 0.735; return [to + (L - to) * 0.45, L < 0.6 ? 0.032 : 0.038, 64]; };

const memo = new Map();
// 방의 색 한 벌. 돌려주는 함수는 (재질 종류, '#색') => '#색'. loose 가 크면 덜 낮춘다(가까이 들여다보는 전시)
export function toneOf(pal = 'hall', loose = 1) {
  const id = pal + loose; if (memo.has(id)) return memo.get(id); const [hue, cap0] = HUE[pal] || HUE.hall, cap = cap0 * loose, off = OFF * (loose > 1 ? loose * 1.6 : 1), seen = new Map();
  const f = (kind, hex, goods) => {
    if (!hex || hex[0] !== '#' || KEEP.has(hex) || kind.startsWith('glow') || kind.startsWith('bulb')) return hex; const key = kind + hex + (goods ? 1 : 0); let r = seen.get(key); if (r) return r; let [L, C, H] = toLch(hex);
    if (kind === 'timber') { [L, C, H] = wood(L, C); if (pal === 'hall' && L < 0.6) { L = 0.27 + (L - 0.43) * 0.3; C = 0.008; } } // 흑백 로비와 복도에서는 짙은 나무가 검은 나무가 된다
    else if (kind.startsWith('leaf')) { C *= 0.72; H += (142 - H) * 0.25; L *= 0.97; } else if (kind === 'metal' || kind === 'chrome') { if (C > 0.02 && !goods) { C = 0.014; H = 82; L = Math.min(L, 0.74); } }
    else if (C > 0.036 && (kind === 'fabric' || kind === 'leather')) { H = hue; C = cap; } // 방석, 의자, 소파처럼 색을 내는 천은 방의 색을 입는다
    else if (C > 0.012) C = goods ? soft(C, GOODS) : gap(H, hue) < 42 ? soft(C, cap) : soft(C, off); r = toHex(L, C, H); seen.set(key, r); return r;
  };
  f.pal = pal; f.hue = hue; f.k = loose; memo.set(id, f); return f;
}
// 벽과 문, 제 색이어야 하는 것: 나무만 맞춘다. 벽 색은 layout.js 의 WALLS 에 적힌 대로
export const woodOnly = Object.assign((kind, hex) => (kind === 'timber' ? toneOf('forest')(kind, hex) : hex), { hue: 155, k: 9, raw: true });
export const isGoods = (name) => SHOPS.test(name);

/* ── 그림판(포스터, 책등, 화면, 표지) ── */
// 채도가 센 점만 낮춘다. 회색에 가까운 점은 건드리지 않아서 글자와 종이는 그대로다
const hsvHue = (r, g, b, mx, d) => (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60, okToHsv = (h) => (h < 30 ? h * 0.3 : h < 110 ? 9 + (h - 30) * 0.6 : h < 150 ? 57 + (h - 110) * 1.5 : h < 200 ? 117 + (h - 150) * 1.0 : h < 265 ? 167 + (h - 200) * 0.9 : 226 + (h - 265));
export function gradePixels(d, tone, goods) {
  const near = okToHsv(tone.hue), k = tone.k, on = 95 * k, off = (goods ? 95 : 58) * k; for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2], mx = r > g ? (r > b ? r : b) : g > b ? g : b, mn = r < g ? (r < b ? r : b) : g < b ? g : b, s = mx - mn; if (s < 26) continue; const h = hsvHue(r, g, b, mx, s), cap = gap(h, near) < 38 ? on : off, t = cap * (1 - Math.exp(-s / cap)) / s; if (t > 0.97) continue; const y = r * 0.3 + g * 0.59 + b * 0.11; d[i] = y + (r - y) * t; d[i + 1] = y + (g - y) * t; d[i + 2] = y + (b - y) * t; }
}
