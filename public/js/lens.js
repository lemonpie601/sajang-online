// 한 번에 보이는 범위. 세로로 든 폰은 위아래 각도만 정하면 좌우가 너무 좁아서, 좌우 각도를 정해 두고 위아래를 거기에 맞춘다.
// 각도만 키우면 가장자리가 늘어나 보이므로 위아래에 한도를 두고, 3인칭은 카메라를 더 뒤로 빼서 나눠 넓힌다
const lim = (v, a, b) => Math.max(a, Math.min(b, v)), D = Math.PI / 180;
//            좌우 각도(1인칭, 3인칭)  위아래 한도   가로 화면의 위아래 각도  뒤로 빼는 정도(세로, 가로로 든 폰)
const SPAN = { near: { h: [41, 37], top: [78, 72], v: [60, 52], far: [1, 1] }, mid: { h: [56, 46], top: [95, 82], v: [68, 58], far: [1.35, 1.15] }, wide: { h: [66, 54], top: [104, 92], v: [78, 68], far: [1.6, 1.35] } };
export const SPANS = [['near', '좁게'], ['mid', '보통'], ['wide', '넓게']];
// view 1은 1인칭. hand: 손에 드는 기기. 돌려주는 값은 위아래 각도(도)와 3인칭 거리의 배수
export function lensOf(view, w, h, span = 'mid', hand = false) {
  const s = SPAN[span] || SPAN.mid, n = view === 1 ? 0 : 1, a = w / h, tall = lim((1 - a) / 0.5, 0, 1);
  return { fov: lim(Math.atan(Math.tan(s.h[n] * D / 2) / a) * 2 / D, s.v[n], s.top[n]), far: a < 1 ? 1 + (s.far[0] - 1) * tall : hand && h <= 520 ? s.far[1] : 1 };
}
