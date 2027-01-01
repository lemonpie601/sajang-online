// 숨바꼭질에서 변할 수 있는 물건. 서버와 화면이 함께 쓴다.
// 한 줄: [가구 이름(world/props), 부르는 이름, 도면에서 고를 때 맞춰 볼 값, 바닥을 차지하는 가로 세로, 높이(m), 방의 색(도면에 없을 때)]
// 화면은 그 층 도면에서 같은 가구를 찾아 색과 모양을 그대로 베낀다(fakes.js). 층에 실제로 있는 것만 넣어야 진짜와 섞인다.
// 너무 작거나 커서 불리하거나 유리한 것, 움직이는 부품이 있는 것은 뺐다.
const POT = (kind, h, w = 0.4) => ['plantPot', '화분', { kind }, w, w, h], CHAIR = (col, pal) => ['officeChair', '사무용 의자', { col }, 0.52, 0.52, 1, pal];
const LOW = { table: ['sideTable', '작은 탁자', {}, 0.48, 0.48, 0.6], bin: ['restBin', '휴지통', {}, 0.32, 0.32, 0.6], air: ['airPurifier', '공기청정기', {}, 0.32, 0.32, 0.76], water: ['waterRack', '생수 묶음', {}, 0.66, 0.44, 1.08], cool: ['waterCooler', '정수기', {}, 0.42, 0.4, 1.45], step: ['stepStool', '디딤대', {}, 0.42, 0.44, 0.46], umb: ['umbrellaStand', '우산꽂이', {}, 0.34, 0.34, 0.88], lamp: ['floorLamp', '스탠드', {}, 0.38, 0.38, 1.59], copier: ['copier', '복합기', {}, 0.98, 0.72, 1.2], bins: ['trashBins', '분리수거함', {}, 1.22, 0.42, 0.9] };
export const FORMS = {
  '1F': [
    POT(0, 2.25), POT(3, 1.85), POT(1, 2.2), CHAIR('#1d1e21', 'hall'), ['armchair', '안락의자', {}, 0.78, 0.76, 0.8], LOW.table, ['stanchion', '안내 봉', {}, 0.35, 0.35, 1, 'hall'], LOW.umb, LOW.lamp,
    ['basketStack', '장바구니', {}, 0.44, 0.33, 0.58], ['barStool', '높은 의자', {}, 0.36, 0.36, 0.69], ['magazineRack', '잡지꽂이', {}, 0.8, 0.36, 1.35], LOW.cool, LOW.bin, ['parcels', '택배 상자', { n: 3 }, 0.62, 0.38, 0.5], ['cart', '수레', { kind: 'docs' }, 0.8, 0.42, 0.97], LOW.air, LOW.step, LOW.water, ['cones', '안전 고깔', {}, 0.7, 0.42, 0.55], ['xBanner', '배너', {}, 0.58, 0.42, 1.66, 'hall'], ['vending', '자판기', { kind: 0 }, 0.98, 0.78, 1.83],
  ],
  '2F': [
    POT(0, 1.83), POT(2, 1.4), POT(3, 1.6), CHAIR('#3c4a64', 'navy'), CHAIR('#af5e49', 'coral'), ['armchair', '안락의자', {}, 0.78, 0.76, 0.8], LOW.table, ['coatRack', '옷걸이', {}, 0.5, 0.5, 1.8], LOW.cool, ['waterPurifier', '정수기', {}, 0.37, 0.38, 1.16], LOW.bin, LOW.copier,
    ['boxPile', '상자 더미', {}, 1.18, 0.95, 1.05], ['a4Stack', '복사지 상자', { n: 5 }, 0.66, 0.44, 0.73], ['a4Stack', '복사지 상자', { n: 3 }, 0.66, 0.44, 0.48], LOW.air, ['beanbag', '자루 의자', {}, 0.84, 0.84, 0.78], ['easel', '이젤', {}, 0.62, 0.6, 1.75], ['tripod', '촬영 조명', { kind: 'light' }, 0.55, 0.55, 1.85], LOW.water, ['xBanner', '배너', {}, 0.58, 0.42, 1.66], LOW.bins,
  ],
  '3F': [
    POT(2, 1.53), POT(0, 1.72), POT(1, 1.8), ['safe', '금고', {}, 0.56, 0.56, 0.77], ['cart', '서류 수레', { kind: 'docs' }, 0.8, 0.42, 0.97], ['cart', '책 수레', { kind: 'books' }, 0.8, 0.42, 1.07], ['armchair', '안락의자', {}, 0.78, 0.76, 0.8], LOW.lamp, LOW.step, LOW.copier, LOW.table,
    ['beanbag', '자루 의자', {}, 0.84, 0.84, 0.78], LOW.umb, ['a4Stack', '복사지 상자', {}, 0.66, 0.44, 0.74], ['ladder', '사다리', {}, 0.5, 0.62, 1.52], ['coffeeTable', '낮은 탁자', { w: 1 }, 1, 0.55, 0.48], ['lockers', '사물함', { n: 3 }, 1.02, 0.5, 1.85], LOW.bins,
  ],
  RF: [
    ['crate', '나무 상자', { s: 0.62 }, 0.62, 0.62, 0.62], ['crate', '나무 상자', { s: 0.7 }, 0.7, 0.7, 0.7], ['boxPile', '상자 더미', {}, 1.18, 0.95, 1.02], ['ashtray', '재떨이', {}, 0.28, 0.28, 0.87], ['acUnit', '실외기', {}, 0.98, 0.5, 1.3], ['ventCap', '환기구', {}, 0.6, 0.6, 0.82], ['easel', '이젤', {}, 0.62, 0.6, 1.75], ['barStool', '둥근 의자', {}, 0.36, 0.36, 0.5], ['deckChair', '휴양 의자', {}, 0.6, 0.86, 0.9],
    LOW.table, ['coolBox', '아이스박스', {}, 0.62, 0.38, 0.44], ['catHouse', '고양이 집', {}, 0.66, 0.54, 0.6], LOW.umb, ['tripod', '삼각대', {}, 0.55, 0.55, 1.5], LOW.step, ['vending', '자판기', {}, 0.98, 0.78, 1.83], LOW.bins,
  ],
};
export const ARENAS = Object.keys(FORMS);
// 찌를 때 물건의 반지름으로 치는 것(cm)
export const sizeOf = (f, i) => { const q = FORMS[f]?.[i]; return q ? Math.round(Math.max(q[3], q[4]) * 50) : 40; };
