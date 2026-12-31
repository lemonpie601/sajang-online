// 사람이 일하고 쉬는 흔적을 놓는 자리. 형식은 layout.js 의 props 와 같다: [이름, x, y, 각도, 옵션]. 좌표도 같은 도면 픽셀이다.
// 가구는 layout.js, 그 위와 사이를 채우는 것은 여기. 도면의 물건을 다 놓은 뒤에 놓으므로 의자 번호가 밀리지 않는다.
// 비워 두는 곳: 문과 엘리베이터 앞, 카드 단말기, 전등 스위치, 화이트보드 앞, 로봇 청소기 길, 옥상 가운데, 간부가 서는 자리(npc.js).
// 책상 섬(deskCluster)에는 방에 맞는 살림과 의자에 걸친 옷이 저절로 놓인다(DESKS, building.js).
import { FLOORS } from './layout.js';

const C = { ceil: 1 };
export const LIFE = {
  '1F': [
    // 로비: 벽
    ['directory', 540, 416, 0, { f: '1F' }], ['art', 697, 594, -90, { k: 0, w: 0.9, h: 1.2, y: 1.1, frame: 'metal:#c4c8cd' }], ['banner', 1030, 494, 90, { t: '정상운영', s: '어제도 오늘도', k: 0, y: 0.7, h: 2.1 }], ['banner', 1030, 526, 90, { t: '직원먼저', s: 'EMPLOYEE FIRST', bg: '#f4f3ef', fg: '#17181b', k: 2, y: 0.7, h: 2.1 }],
    ['wallText', 1166, 416, 0, { t: '오늘도 정상적으로\n운영 중입니다', w: 3, h: 0.86, y: 2.05 }], ['mailSlots', 1206, 423, 0, { seed: 3 }], ['parcels', 1148, 426, 0, { n: 7, seed: 4, w: 1.1, bags: 1 }],
    ['poster', 1231, 878, -90, { k: 2, w: 0.5, frame: 1 }], ['corkBoard', 1372, 648, 0, { w: 2, h: 1, y: 1.12, seed: 5, t: '사원 소식' }], ['posters', 1356, 710, 180, { l: [12, 5, 18], w: 0.44, y: 1.2 }], ['evacMap', 1478, 648, 0, { f: '1F', at: [1470, 660] }], ['coatHooks', 1438, 648, 0, { w: 1.2, seed: 1 }],
    ['posters', 395, 697, 180, { l: [6, 13, 9, 17], w: 0.44, y: 1.2 }],
    // 로비: 바닥과 천장
    ['bench', 598, 500, 180, { w: 2 }], ['plantBox', 598, 521, 0, { w: 2, h: 1, seed: 21 }], ['bench', 598, 542, 0, { w: 2 }], ['highTable', 1160, 556, 0, { w: 1.8, seed: 3, kind: 'cafe', top: 'timber:#2b2b2e' }],
    ['console', 736, 623, 0, { w: 1.05, seed: 1 }], ['console', 992, 623, 0, { w: 1.05, seed: 2, kind: 'gift' }],
    ['xBanner', 722, 894, 180, { k: 18, ry: 0.15 }], ['xBanner', 1000, 894, 180, { k: 11, ry: -0.15 }], ['hangSign', 598, 610, 0, { ...C, w: 2.5, drop: 0.5, t: [['←', '화장실·게시판'], ['↑', '편의점·카페'], ['→', '엘리베이터']] }], ['hangSign', 1160, 640, 0, { ...C, w: 2.5, drop: 0.5, t: [['←', '엘리베이터'], ['↑', '휴게실·열람실'], ['→', '방문객 대기실']] }],
    ['plantBox', 603, 716, 0, { w: 2.4, h: 0.86, seed: 41, col: '#2b2b2e' }], ['plantBox', 1110, 716, 0, { w: 2.4, h: 0.86, seed: 42, col: '#2b2b2e' }], ['plantPot', 1048, 896, 0, { h: 1.5, kind: 1 }], ['plantPot', 676, 896, 0, { h: 1.5, kind: 1 }],
    ['bags', 1164, 742, 0, { l: [['suit', 0, 0, '#3d4f66', 0.3], ['paper', 0.38, 0.08, '#e9e8e4', -0.2]] }],
    // 편의점
    ['posters', 412, 392, 180, { l: [9, 13], w: 0.46, y: 1.15 }], ['wallText', 440, 153, 0, { t: '배가 고프면 회의도 길어집니다', w: 3.4, h: 0.3, y: 2.62, col: '#33594c' }], ['cart', 527, 397, 180, { kind: 'docs', seed: 6 }], ['bunting', 455, 298, 0, { ...C, l: 5.6, pal: ['#47644e', '#f4f3ef', '#d8a13c'] }], ['parcels', 340, 167, 0, { n: 3, seed: 9, w: 0.6, bags: 0 }],
    // 카페
    ['art', 637, 246, 90, { k: 7, w: 1.5, h: 1, y: 1.4, frame: 'timber:#84593c' }], ['wallPlanter', 637, 318, 90, { w: 1.3, y: 2.0, seed: 2 }], ['wallShelf', 957, 258, -90, { w: 1.5, kind: 'cups', seed: 4, y: 1.5, n: 2 }], ['corkBoard', 870, 440, 180, { w: 1.7, h: 0.9, y: 1.4, seed: 8, t: '카페 단골 게시판' }], ['photoLine', 777, 440, 180, { w: 2.6, y: 2.3, n: 9, seed: 3 }], ['sconce', 722, 440, 180, { y: 1.8 }], ['sconce', 925, 440, 180, { y: 1.8 }],
    ['bench', 790, 431, 180, { w: 2.1, col: '#824c2f' }], ['cafeTable', 783, 337, 12, { seed: 4 }], ['lanterns', 866, 396, 0, { ...C }], ['hangPlant', 655, 178, 0, { ...C, seed: 2 }], ['hangPlant', 940, 182, 0, { ...C, seed: 3, drop: 0.55 }], ['xBanner', 652, 395, 90, { k: 9, w: 0.5 }],
    // 휴게실
    ['art', 1100, 153, 0, { k: 6, w: 1.2, h: 0.9, y: 1.3 }], ['wallShelf', 1262, 153, 0, { w: 1.5, kind: 'mix', seed: 6, y: 1.55 }], ['photoLine', 1305, 318, -90, { w: 2.4, y: 2.0, n: 8, seed: 5 }], ['art', 1305, 206, -90, { k: 2, w: 1.1, h: 0.8, y: 1.3, frame: 'timber:#84593c' }], ['corkBoard', 1165, 416, 180, { w: 2.3, h: 0.95, y: 1.2, seed: 12, t: '아무 말 게시판' }],
    ['cart', 1036, 168, 0, { kind: 'tea', seed: 2, col: 'metal:#b8935a' }], ['bags', 1055, 200, 0, { l: [['back', 0, 0, '#5b7a94', 0.4], ['tote', 0.02, 0.34, '#d9d0ba', 1.2]] }], ['airPurifier', 972, 338, 90],
    // 자료 열람실
    ['wallText', 1305, 262, 90, { t: '조용히,\n넘기는 소리만', w: 2.2, h: 0.8, y: 1.55, col: '#2f3b30' }], ['posters', 1305, 338, 90, { l: [15], w: 0.44, y: 1.1, frame: 1 }], ['cart', 1326, 206, 90, { kind: 'books', seed: 8, col: 'timber:#5b3d2a' }], ['stepStool', 1482, 208, -90], ['photoLine', 1345, 412, 180, { w: 1.4, y: 1.9, n: 5, seed: 8, lights: false }],
    // 방문객 대기실
    ['rug', 1407, 584, 0, { w: 3.4, d: 2.1, col: '#8f866f' }], ['art', 1425, 648, 180, { k: 4, w: 1.9, h: 0.85, y: 1.35 }], ['posters', 1308, 546, 90, { l: [7, 3], w: 0.46, frame: 1, y: 1.2 }], ['console', 1346, 421, 0, { w: 1.3, seed: 5, m: 'timber:#5b3d2a' }], ['certs', 1510, 614, -90, { n: 4, cols: 2, y: 1.2 }], ['orchid', 1391, 586, 0, { up: 0.4, h: 0.42, seed: 4, white: true, t: '환영합니다' }],
    // 화장실
    ['art', 400, 484, 180, { k: 3, w: 0.7, h: 0.5, y: 1.35 }], ['art', 442, 484, 180, { k: 1, w: 0.7, h: 0.5, y: 1.35, seed: 2 }], ['art', 400, 574, 180, { k: 6, w: 0.7, h: 0.5, y: 1.35, seed: 3 }], ['art', 442, 574, 180, { k: 5, w: 0.7, h: 0.5, y: 1.35, seed: 4 }],
    // 관리실
    ['coatHooks', 1405, 848, -90, { w: 1.1, seed: 3, pal: ['#4e5e6d', '#c98a2c', '#2b2c30'] }], ['clipboards', 1405, 766, -90, { n: 3, y: 1.35 }], ['hazard', 1231, 884, 90, { k: 4, y: 1.5 }], ['waterRack', 1392, 766, -90], ['cones', 1352, 900, 180, { n: 2, seed: 2 }], ['posters', 1385, 916, 180, { l: [4], w: 0.42, y: 1.3 }],
  ],
  '2F': [
    // 복도
    ['posters', 446, 757, 90, { l: [19, 1, 10], w: 0.46, frame: 1 }], ['corkBoard', 1384, 736, -90, { w: 2.2, h: 1.05, y: 1.05, seed: 21, t: '2층 알림', frame: 'paint:#1d1e21', felt: '#8b8d92' }], ['wallText', 866, 800, 180, { t: '2F', s: '일반업무 구역', w: 2, h: 1.35, y: 0.95 }], ['art', 780, 800, 180, { k: 3, w: 1.15, h: 0.8, y: 1.2 }], ['art', 951, 800, 180, { k: 5, w: 1.15, h: 0.8, y: 1.2 }], ['posters', 1080, 800, 180, { l: [0, 8], w: 0.46, frame: 1 }],
    ['wallText', 721, 636, -90, { t: '보고는 짧게,\n점심은 길게', w: 2.2, h: 0.8, y: 1.4, col: '#e9ebee' }], ['directory', 1070, 582, 90, { f: '2F', y: 1.0 }], ['posters', 810, 518, 180, { l: [16, 5, 14], w: 0.44, gap: 0.3, frame: 'metal:#c4c8cd' }], ['posters', 985, 518, 180, { l: [2, 7, 12], w: 0.44, gap: 0.3, frame: 'metal:#c4c8cd' }], ['evacMap', 452, 738, 90, { f: '2F', at: [460, 738], y: 2.0 }],
    ['console', 752, 694, 0, { w: 1, seed: 7 }], ['console', 1038, 694, 0, { w: 1, seed: 8, kind: 'plants' }], ['hangSign', 895, 742, 0, { ...C, w: 2.9, t: [['←', '전략기획실·회의실 A'], ['→', '크리에이티브팀·회의실 B']] }],
    ['rug', 566, 634, 0, { w: 3.4, d: 2.5, col: '#4a4b50' }], ['armchair', 534, 610, 60, { col: '#33486a' }], ['armchair', 602, 612, -55, { col: '#a9a294' }], ['sideTable', 567, 606, 0], ['armchair', 566, 668, 180, { col: '#6b6e74' }], ['highTable', 1238, 628, 0, { w: 1.9, seed: 5 }], ['bags', 1290, 640, 0, { l: [['back', 0, 0, '#af5e49', -0.5]] }], ['a4Stack', 1106, 666, 90, { n: 3 }],
    // 전략기획실
    ['wallCal', 877, 188, -90, { w: 0.62, y: 1.25, seed: 2 }], ['planBoard', 877, 398, -90, { w: 1.7, h: 1, y: 1.15, seed: 3 }], ['highTable', 418, 308, 90, { w: 1.9, seed: 7 }], ['airPurifier', 482, 168, 0], ['a4Stack', 795, 166, 0, { n: 5, seed: 2 }], ['rug', 836, 262, 90, { w: 2.6, d: 1.7, col: '#54627b' }], ['beanbag', 838, 228, -90, { col: '#33486a' }], ['beanbag', 834, 274, -80, { col: '#8b8d92' }], ['posters', 355, 486, 180, { l: [8], w: 0.46, y: 1.2 }], ['wallText', 329, 310, 90, { t: '이번 분기도 어떻게든', w: 5.2, h: 0.34, y: 2.45, col: '#3f4c69' }], ['bags', 512, 172, 0, { l: [['suit', 0, 0, '#2b2c30', 0.1], ['paper', 0.34, 0.02, '#33594c', 0.4]] }],
    // 크리에이티브팀
    ['corkBoard', 1437, 486, 180, { w: 3, h: 1.25, y: 1.12, seed: 41, kind: 'art', t: '지금 만드는 것', felt: '#d9d0ba' }], ['easel', 1476, 446, 0, { ry: 2.6 }], ['swatches', 1390, 464, 0], ['swatches', 1410, 470, 0, { seed: 4 }], ['tripod', 1446, 408, 0, { kind: 'cam', ry: 0.6 }], ['tripod', 1408, 424, 0, { kind: 'light', ry: 1.0 }], ['highTable', 1424, 300, 90, { w: 1.9, seed: 9, top: 'timber:#d3b48c' }], ['posters', 1457, 151, 0, { l: [19], w: 0.56, frame: 1, y: 1.15 }], ['beanbag', 985, 262, 90, { col: '#b48b40' }], ['beanbag', 990, 314, 60, { col: '#af5e49' }],
    ['bunting', 1192, 245, 90, { ...C, l: 4.4, pal: ['#af5e49', '#f4f3ef', '#b48b40', '#345455'] }], ['lanterns', 1192, 330, 0, { ...C }], ['hangPlant', 1330, 322, 0, { ...C, seed: 5 }], ['hangPlant', 1010, 322, 0, { ...C, seed: 6 }], ['photoLine', 945, 192, 90, { w: 1.9, y: 2.1, n: 7, seed: 7 }], ['wallText', 1508, 310, -90, { t: '엉뚱할수록 좋음', w: 4.2, h: 0.4, y: 2.42, col: '#b3634b' }],
    // 회의실 A
    ['certs', 329, 895, 90, { n: 6, cols: 3, y: 1.35, w: 0.4 }], ['planBoard', 396, 800, 0, { w: 2.2, h: 1.1, y: 1.15, seed: 6, dark: true }], ['art', 515, 988, 180, { k: 4, w: 1.6, h: 0.8, y: 1.3 }], ['projector', 511, 905, 90, { ...C }], ['bags', 350, 972, 90, { l: [['suit', 0, 0, '#5b7a94', 0]] }],
    // 탕비실
    ['corkBoard', 893, 988, 180, { w: 1.7, h: 0.95, y: 1.32, seed: 14, t: '설거지 당번' }], ['wallShelf', 962, 908, -90, { w: 1.1, kind: 'cups', seed: 9, y: 1.6 }], ['waterRack', 951, 952, -90], ['posters', 693, 912, 90, { l: [9], w: 0.42, y: 1.35 }], ['lanterns', 868, 925, 0, { ...C, l: [[0, 0.7, 0.2]] }], ['photoLine', 787, 988, 180, { w: 2.3, y: 2.72, n: 8, seed: 4 }], ['bags', 838, 975, 0, { l: [['paper', 0, 0, '#e9e8e4', 0.2], ['paper', 0.27, 0.03, '#33594c', -0.3]] }],
    // 공용 복합기
    ['wallShelf', 962, 890, 90, { w: 1.8, kind: 'office', seed: 6, y: 1.55 }], ['posters', 1062, 800, 0, { l: [8, 1], w: 0.42, y: 1.2 }], ['a4Stack', 1085, 846, -90, { n: 6, seed: 3 }], ['corkBoard', 1101, 926, -90, { w: 1.2, h: 0.8, y: 1.3, seed: 17, kind: 'safe' }], ['waste', 1000, 975, 0],
    // 회의실 B
    ['corkBoard', 1437, 800, 0, { w: 2.6, h: 1.1, y: 1.12, seed: 19, kind: 'strat', felt: '#d9cfb6' }], ['art', 1508, 895, -90, { k: 0, w: 1.8, h: 0.75, y: 1.8 }], ['tops', 1495, 895, -90, { up: 1.5, w: 2.4, kind: 'trophy', seed: 2 }], ['projector', 1318, 905, 90, { ...C }], ['posters', 1101, 840, 90, { l: [1], w: 0.46, y: 1.15, frame: 1 }], ['xBanner', 1118, 964, 60, { k: 19 }],
  ],
  '3F': [
    // 복도
    ['hangSign', 861, 738, 0, { ...C, w: 2.9, t: [['←', '특수사업부·회의실'], ['→', '기록관리실·열람실']] }], ['directory', 1100, 642, -90, { f: '3F', y: 1.22 }], ['evacMap', 501, 727, 0, { f: '3F', at: [510, 742], y: 1.35 }],
    ['wallText', 696, 494, 0, { t: '소문은 1층에서,\n기록은 3층에서', w: 1.7, h: 0.66, y: 1.5, col: '#33363b' }], ['cart', 676, 503, 0, { kind: 'docs', seed: 11 }], ['armchair', 707, 545, -90, { col: '#5e333b' }], ['armchair', 707, 652, -90, { col: '#4a4d52' }],
    ['wallText', 816, 785, 180, { t: '3F', s: '특수사업·기록 구역', w: 2, h: 1.3, y: 1.05 }], ['feltTiles', 910, 785, 180, { nx: 5, ny: 4, s: 0.33, y: 1.15, seed: 5, pal: ['#2b2c30', '#d9d9d6', '#8b8d92', '#5e333b', '#5c5d3d'] }],
    ['poster', 532, 785, 180, { k: 5, w: 0.56, y: 1.15, frame: 1 }], ['posters', 1152, 727, 0, { l: [16, 4, 11], w: 0.44, gap: 0.3, frame: 'metal:#c4c8cd' }], ['corkBoard', 1252, 785, 180, { w: 1.9, h: 1, y: 1.1, seed: 31, t: '3층 알림', frame: 'paint:#1d1e21', felt: '#7e5258' }],
    ['console', 888, 477, 0, { w: 1.4, seed: 4, kind: 'plants' }], ['art', 888, 471, 0, { k: 1, w: 1.3, h: 0.8, y: 1.35, seed: 1 }], ['art', 966, 493, 0, { k: 2, w: 1.1, h: 0.8, y: 1.3, seed: 3 }],
    // 특수사업부
    ['caseBoard', 617, 262, 0, { w: 1.5, seed: 5 }], ['hangSign', 617, 336, 0, { ...C, w: 1.9, t: [['←', '현장 조'], ['→', '서류 조']] }], ['gearRack', 690, 180, 0, { w: 1.4, seed: 2 }], ['clipboards', 515, 169, 0, { n: 5, kind: 'case', y: 1.5 }], ['hazard', 845, 169, 0, { k: 5, y: 1.6, w: 0.4 }],
    ['coatHooks', 358, 169, 0, { w: 1.2, y: 1.7, seed: 7, pal: ['#2b2c30', '#3f4a3a', '#6f5a48'] }], ['bags', 352, 186, 0, { l: [['gym', 0, 0, '#2b2c30', 0.2], ['back', 0.5, -0.05, '#4a3a3c', -0.4]] }],
    ['highTable', 408, 322, 0, { w: 1.9, seed: 12, top: 'timber:#2b2b2e' }], ['tops', 339, 250, 90, { up: 2.1, w: 2.2, kind: 'office', seed: 3 }], ['tops', 339, 420, 90, { up: 2.1, w: 2.0, kind: 'gear', seed: 5 }], ['lockers', 373, 476, 180, { n: 3, h: 1.85, col: '#4a4d52' }],
    ['poster', 552, 486, 180, { k: 14, w: 0.58, y: 1.45, frame: 1 }], ['corkBoard', 677, 486, 180, { w: 0.7, h: 0.8, y: 1.5, seed: 3, kind: 'case', t: '해결', frame: 'paint:#2b2c30' }], ['corkBoard', 734, 486, 180, { w: 2.1, h: 1.1, y: 1.45, seed: 9, kind: 'case', t: '미해결', felt: '#8f7355', frame: 'paint:#2b2c30' }], ['wallText', 809, 486, 180, { t: '오늘도\n별일 없었음', s: '기록상으로는', w: 1.8, h: 0.95, y: 1.55, col: '#5e333b' }],
    ['rug', 812, 315, 90, { w: 3.4, d: 1.8, col: '#3a3c41' }], ['armchair', 808, 272, 0, { col: '#3a2e2a', mat: 'leather' }], ['armchair', 808, 358, 180, { col: '#3a2e2a', mat: 'leather' }], ['coffeeTable', 808, 315, 90, { w: 1.0, d: 0.55 }], ['floorLamp', 840, 236, 0], ['tops', 876, 250, -90, { up: 2.1, w: 2.2, kind: 'office', seed: 8 }],
    // 기록관리실
    ['cabinetLow', 1123, 300, -90, { w: 2.6, col: '#6d5240', items: false }], ['cabinetLow', 1138, 300, 90, { w: 2.6, col: '#6d5240', items: false }], ['tops', 1130, 318, 90, { up: 0.9, w: 1.3, kind: 'office', seed: 2 }], ['orchid', 1130, 268, 90, { up: 0.9, h: 0.6, seed: 6, t: '무사히 보존' }],
    ['ceilingFan', 1130, 372, 0, { ...C }], ['hangSign', 1040, 446, 0, { ...C, w: 1.9, t: [['←', '서가 ㄱ~ㅎ'], ['→', '열람 신청']] }],
    ['clipboards', 954, 420.6, 0, { n: 2, kind: 'rec', y: 1.3 }], ['clipboards', 1054, 420.6, 0, { n: 2, kind: 'rec', y: 1.3, seed: 2 }], ['cart', 1092, 444, 0, { kind: 'books', seed: 12, col: 'timber:#5b3d2a' }], ['stepStool', 906, 318, 90, { col: 'timber:#5b3d2a' }], ['poster', 924, 169, 0, { k: 15, w: 0.52, y: 1.1, frame: 1 }],
    ['wallText', 1098, 169, 0, { t: '적지 않으면\n없던 일이 됩니다', w: 2.2, h: 0.8, y: 1.5, col: '#4a3a2a' }], ['wallShelf', 1190, 169, 0, { w: 1.9, kind: 'books', seed: 5, y: 1.65 }], ['corkBoard', 1282, 169, 0, { w: 2.1, h: 0.95, y: 1.35, seed: 23, kind: 'rec', t: '반납 연체', felt: '#c9bfa0' }], ['copier', 1353, 188, 0],
    ['coatHooks', 1124, 486, 180, { w: 1.5, seed: 4, pal: ['#8a8d92', '#7d6a50', '#6c6e48', '#a9a294'] }], ['planBoard', 1232, 486, 180, { w: 2.4, h: 1, y: 1.4, seed: 12, heads: ['들어옴', '읽는 중', '보관'], pal: ['#c6dca0', '#f2dd74', '#f4f3ef'] }], ['tops', 1192, 474, 180, { up: 1.05, w: 1, kind: 'plants', seed: 4 }],
    ['pendant', 1360, 398, 0, { h: 1.05, y: 3.05, col: '#3e4030' }], ['pendant', 1424, 398, 0, { h: 1.05, y: 3.05, col: '#3e4030' }], ['armchair', 1414, 222, 20, { col: '#714b36', mat: 'leather' }], ['sideTable', 1386, 214, 0], ['tops', 1497, 324, -90, { up: 2.1, w: 5, kind: 'office', seed: 11 }],
    // 소규모 회의실
    ['wallText', 330, 630, 90, { t: '셋이면 회의,\n넷이면 회식', w: 2.3, h: 0.95, y: 1.5, col: '#ecebe6' }], ['art', 465, 719, 180, { k: 1, w: 2.2, h: 0.85, y: 1.35, seed: 4 }], ['sconce', 402, 719, 180, { y: 1.65 }], ['sconce', 528, 719, 180, { y: 1.65 }],
    ['feltTiles', 579, 650, -90, { nx: 5, ny: 3, s: 0.34, y: 1.2, seed: 8, pal: ['#2b2c30', '#cfc6b9', '#8b8d92', '#4a4d52'] }], ['cart', 350, 553, 0, { kind: 'tea', seed: 5, col: 'metal:#b8935a' }], ['tops', 339, 648, 90, { up: 0.9, w: 0.7, kind: 'cups', seed: 3 }], ['bags', 372, 706, 180, { l: [['suit', 0, 0, '#2b2c30', 0.1], ['tote', 0.42, 0, '#d9d0ba', 0.3]] }],
    // 자료 열람실
    ['rug', 1206, 572, 0, { w: 3.2, d: 2, col: '#8f866f' }], ['beanbag', 1177, 562, 20, { col: '#5c5d3d' }], ['beanbag', 1237, 562, -20, { col: '#6f5a48' }], ['sideTable', 1206, 554, 0], ['floorLamp', 1148, 546, 0],
    ['wallShelf', 1186, 536, 0, { w: 1.7, kind: 'books', seed: 8, y: 1.6, m: 'timber:#5b3d2a' }], ['wallText', 1240, 719, 180, { t: '책을 베고 자지 마시오', s: '두께 4cm 이하는 예외', w: 3.2, h: 0.62, y: 1.55, col: '#4a3a2a' }], ['posters', 1107, 646, 90, { l: [16, 6], w: 0.46, y: 1.15, frame: 1 }],
    ['art', 1380, 719, 180, { k: 6, w: 1.2, h: 0.85, y: 1.3, seed: 5, frame: 'timber:#5b3d2a' }], ['cart', 1462, 554, 0, { kind: 'books', seed: 14, col: 'timber:#84593c' }], ['stepStool', 1476, 704, 180], ['hangPlant', 1122, 612, 0, { ...C, seed: 7 }], ['hangPlant', 1478, 706, 0, { ...C, seed: 8, drop: 0.5 }],
    // 문서 보관실
    ['corkBoard', 528, 795, 0, { w: 1.2, h: 0.8, y: 1.3, seed: 33, t: '분실물', frame: 'paint:#2b2c30' }], ['bags', 512, 807, 0, { l: [['back', 0, 0, '#5b7a94', 0.3], ['paper', 0.36, 0.02, '#e9e8e4', -0.2], ['tote', 0.7, 0, '#d9d0ba', 0.2]] }], ['umbrellaStand', 562, 804, 0],
    ['corkBoard', 716, 795, 0, { w: 2.4, h: 1.05, y: 1.1, seed: 27, kind: 'rec', t: '보관 기한 지남', felt: '#b9b08e' }], ['clipboards', 800, 795, 0, { n: 4, kind: 'rec', y: 1.3, seed: 1 }], ['wallShelf', 888, 795, 0, { w: 1.6, kind: 'office', seed: 13, y: 1.6 }], ['wallText', 1010, 795, 0, { t: '버리기 전에\n한 번 더 읽어 보세요', w: 2.8, h: 0.9, y: 1.45, col: '#4a3a2a' }], ['hazard', 1100, 795, 0, { k: 1, y: 1.5, w: 0.4 }],
    ['parcels', 716, 803, 0, { n: 9, seed: 6, w: 1.9, bags: 0 }], ['a4Stack', 806, 802, 0, { n: 5, seed: 5 }], ['cart', 1004, 804, 0, { kind: 'docs', seed: 15 }], ['ladder', 1096, 809, 0], ['wallShelf', 1244, 795, 0, { w: 2.2, kind: 'office', seed: 9, y: 1.35, n: 2 }], ['stepStool', 1240, 806, 0],
    ['tops', 640, 893, 180, { up: 1.3, w: 3, kind: 'office', seed: 14 }], ['tops', 888, 893, 180, { up: 1.3, w: 3.4, kind: 'mix', seed: 15 }], ['tops', 1130, 893, 180, { up: 1.3, w: 3.8, kind: 'office', seed: 16 }],
    ['hangSign', 640, 842, 90, { ...C, w: 1.2, t: [['←', '계약·총무']] }], ['hangSign', 888, 842, 90, { ...C, w: 1.2, t: [['←', '사건 종결']] }], ['hangSign', 1130, 842, 90, { ...C, w: 1.2, t: [['←', '아직 모름']] }],
    ['wallText', 895, 961, 180, { t: '찾으시는 서류는 늘 맨 아래 칸에 있습니다', w: 5.4, h: 0.32, y: 1.75, col: '#4a3a2a' }], ['poster', 670, 961, 180, { k: 17, w: 0.5, y: 1.35, frame: 1 }], ['art', 1120, 961, 180, { k: 3, w: 1.1, h: 0.75, y: 1.45, seed: 6 }], ['poster', 1258, 961, 180, { k: 13, w: 0.46, y: 1.35 }],
  ],
  '4F': [
    // 중앙 복도: 승강기 둘레의 대리석과 문 사이의 벽
    ['wallText', 645, 552, -90, { t: '사장님도\n엘리베이터는\n기다립니다', w: 1.9, h: 1.14, y: 1.25, col: '#e9ebee' }], ['art', 950, 552, 90, { k: 5, w: 1.5, h: 1, y: 1.2, frame: 'metal:#c4c8cd' }], ['wallText', 815, 479, 0, { t: '문은 늘 열려 있습니다', s: '카드가 있으면', w: 2.9, h: 0.62, y: 1.45, px: 320 }],
    ['art', 700, 520, 180, { k: 6, w: 0.95, h: 0.95, y: 1.15, frame: 'metal:#c4c8cd' }], ['art', 798, 520, 180, { k: 1, w: 0.95, h: 0.95, y: 1.15, frame: 'metal:#c4c8cd' }], ['art', 896, 520, 180, { k: 7, w: 0.95, h: 0.95, y: 1.15, frame: 'metal:#c4c8cd' }], ['sconce', 749, 520, 180, { y: 1.55 }], ['sconce', 847, 520, 180, { y: 1.55 }],
    ['directory', 640, 797, 180, { f: '4F' }], ['console', 700, 788, 180, { w: 1.15, seed: 12 }], ['console', 900, 788, 180, { w: 1.15, seed: 14, kind: 'gift' }], ['sconce', 752, 797, 180, { y: 1.55 }], ['sconce', 848, 797, 180, { y: 1.55 }], ['posters', 975, 797, 180, { l: [14], w: 0.5, y: 1.2, frame: 1 }],
    ['hangSign', 800, 738, 0, { ...C, w: 2.9, t: [['←', '사장실·보안관리실'], ['→', '임원회의실·비서실']] }], ['evacMap', 466, 733, 0, { f: '4F', at: [466, 742], y: 1.3 }], ['posters', 487, 797, 180, { l: [5], w: 0.5, y: 1.15, frame: 1 }],
    ['art', 1052, 655, -90, { k: 3, w: 1.5, h: 0.95, y: 1.2 }], ['rug', 1005, 647, 90, { w: 1.9, d: 1.5, col: '#8b8d92' }], ['bags', 1043, 608, -90, { l: [['suit', 0, 0, '#2b2c30', 0.1]] }],
    ['art', 1153, 733, 0, { k: 0, w: 2.2, h: 1.0, y: 1.2 }], ['certs', 1166, 797, 180, { n: 6, cols: 3, y: 1.25, col: 'metal:#b8935a' }],
    // 사장실
    ['cabinetLow', 485, 178, 0, { w: 2, h: 0.5, d: 0.36, items: false }], ['orchid', 464, 178, 0, { up: 0.5, h: 0.52, seed: 3, t: '축 연임' }], ['orchid', 506, 178, 0, { up: 0.5, h: 0.56, seed: 6, white: true, t: '늘 정상 운영', col: '#2b2c30' }],
    ['rug', 490, 414, 0, { w: 4.6, d: 2.4, col: '#3a3c41' }], ['art', 490, 479, 180, { k: 4, w: 2.6, h: 1.1, y: 1.38, frame: 'metal:#b8935a' }], ['console', 490, 471, 180, { w: 1.8, seed: 21, m: 'timber:#3e2a1d' }], ['sconce', 425, 479, 180, { y: 1.65, col: 'metal:#b8935a' }], ['sconce', 555, 479, 180, { y: 1.65, col: 'metal:#b8935a' }],
    ['wallText', 372, 479, 180, { t: '사장도 퇴근합니다\n가끔은', w: 2.1, h: 0.66, y: 1.5, col: '#cdb27a' }], ['airPurifier', 316, 398, 90], ['certs', 657, 386, -90, { n: 4, cols: 2, y: 1.4, w: 0.36, col: 'metal:#b8935a' }], ['coatHooks', 657, 440, -90, { w: 0.9, seed: 1, pal: ['#2b2c30', '#6f5a48'] }], ['bags', 645, 412, -90, { l: [['suit', 0, 0, '#5b3d2a', 0.1]] }], ['art', 657, 242, -90, { k: 6, w: 0.85, h: 0.85, y: 1.4, seed: 2 }],
    // 접견실
    ['art', 657, 312, 90, { k: 5, w: 2.8, h: 1.05, y: 1.4 }], ['sconce', 657, 252, 90, { y: 1.65 }], ['sconce', 657, 372, 90, { y: 1.65 }], ['console', 664, 312, 90, { w: 1.4, seed: 31, kind: 'gift', m: 'timber:#3e2a1d' }],
    ['art', 971, 274, -90, { k: 2, w: 0.85, h: 1.15, y: 1.35, seed: 1 }], ['art', 971, 312, -90, { k: 2, w: 0.85, h: 1.15, y: 1.35, seed: 4 }], ['art', 971, 350, -90, { k: 2, w: 0.85, h: 1.15, y: 1.35, seed: 7 }], ['cart', 960, 400, -90, { kind: 'tea', seed: 7, col: 'metal:#b8935a' }], ['airPurifier', 957, 245, -90],
    ['sideTable', 814, 394, 0], ['orchid', 836, 180, 0, { up: 0.9, h: 0.5, seed: 12, white: true, t: '환영합니다' }], ['lanterns', 814, 312, 90, { ...C, l: [[0, 0.5, 0.17], [0.46, 0.76, 0.13], [-0.44, 0.64, 0.15]] }],
    // 임원회의실
    ['rug', 1197, 325, 0, { w: 8.8, d: 3.7, col: '#a19a8a' }], ['planBoard', 1120, 479, 180, { w: 2.6, h: 1.15, y: 1.35, seed: 9, dark: true, heads: ['안건', '논의 중', '다음 회의로'] }], ['art', 1262, 479, 180, { k: 3, w: 2, h: 0.95, y: 1.42, seed: 2 }], ['armchair', 1235, 455, 180, { col: '#2b2c30', mat: 'leather' }], ['armchair', 1290, 455, 180, { col: '#2b2c30', mat: 'leather' }], ['sideTable', 1262, 458, 180], ['certs', 1350, 479, 180, { n: 6, cols: 3, y: 1.4 }], ['wallClock', 1186, 479, 180],
    ['coatHooks', 971, 430, 90, { w: 1.2, seed: 6, pal: ['#2b2c30', '#8a8d92', '#2b2c30', '#6f5a48', '#33486a'] }], ['tops', 983, 345, 90, { up: 2.1, w: 2.2, kind: 'mix', seed: 8 }], ['lanterns', 1197, 325, 0, { ...C, l: [-2.6, -1.3, 0, 1.3, 2.6].map((x) => [x, 0.55, 0.12]) }],
    // 보안관리실
    ['coatHooks', 301, 574, 90, { w: 1.2, seed: 2, pal: ['#26303c', '#2b2c30', '#3c4a5a'] }], ['gearRack', 313, 702, 90, { w: 0.95, seed: 4 }], ['clipboards', 503, 534, 0, { n: 3, y: 1.35, seed: 1 }], ['corkBoard', 425, 733, 180, { w: 1.8, h: 0.95, y: 1.3, seed: 23, kind: 'safe', t: '순찰 기록', felt: '#8b8d92', frame: 'paint:#1d1e21' }],
    ['wallText', 503, 733, 180, { t: '이상 없음', s: '어제도 이상 없음', w: 1.7, h: 0.6, y: 1.6, col: '#e9ebee', px: 360 }], ['tops', 480, 720, 180, { up: 1.05, w: 1.3, kind: 'gear', seed: 3 }], ['planBoard', 549, 668, -90, { w: 1.7, h: 1, y: 1.15, seed: 13, dark: true, heads: ['순찰 전', '순찰 중', '이상 없음'] }], ['bags', 321, 603, 90, { l: [['gym', 0, 0, '#2b2c30', 0.1]] }], ['airPurifier', 536, 718, -90],
    // 비서 업무공간
    ['corkBoard', 1116, 534, 0, { w: 1.9, h: 1, y: 1.15, seed: 31, kind: 'strat', t: '이번 주 일정', felt: '#d9cfb6' }], ['wallCal', 1168, 534, 0, { w: 0.52, y: 1.3, seed: 3 }], ['wallText', 1306, 534, 0, { t: '전화는 세 번 울리기 전에,\n커피는 세 잔이 되기 전에', w: 2.9, h: 0.66, y: 1.5, col: '#325b4f' }], ['posters', 1402, 534, 0, { l: [9], w: 0.42, y: 1.35 }], ['parcels', 1120, 543, 0, { n: 7, seed: 12, w: 1.2, bags: 1 }],
    ['coatHooks', 1052, 668, 90, { w: 1.2, seed: 5, pal: ['#33594c', '#cdbb9a', '#2b2c30', '#7b3b38'] }], ['console', 1086, 724, 180, { w: 1.1, seed: 16, kind: 'gift' }], ['posters', 1086, 733, 180, { l: [17], w: 0.5, y: 1.4, frame: 'metal:#c4c8cd' }], ['cabinetLow', 1225, 723, 180, { w: 1.2, h: 0.7, d: 0.36, items: false }], ['orchid', 1215, 723, 180, { up: 0.7, h: 0.55, seed: 15, t: '축 승진' }], ['tops', 1237, 723, 180, { up: 0.7, w: 0.5, kind: 'gift', seed: 2 }],
    ['art', 1225, 733, 180, { k: 6, w: 0.8, h: 0.8, y: 1.45, seed: 5 }], ['certs', 1312, 733, 180, { n: 3, cols: 3, y: 1.25, w: 0.4 }], ['photoLine', 1312, 733, 180, { w: 2.3, y: 2.15, n: 8, seed: 6 }], ['tops', 1409, 628, -90, { up: 1.3, w: 1.5, kind: 'office', seed: 9 }], ['art', 1424, 620, -90, { k: 1, w: 1.6, h: 0.8, y: 1.8, seed: 3 }], ['hangPlant', 1225, 590, 0, { ...C, seed: 7 }], ['airPurifier', 1345, 545, 0],
    // 경영지원실
    ['clipboards', 430, 824, 90, { n: 3, y: 1.4, kind: 'strat' }], ['art', 487, 797, 0, { k: 1, w: 1.5, h: 0.85, y: 1.2, seed: 6 }], ['planBoard', 672, 797, 0, { w: 2.6, h: 1.1, y: 1.15, seed: 17, heads: ['기안', '검토', '결재'] }], ['wallText', 808, 797, 0, { t: '영수증 없는 지출은\n추억일 뿐입니다', w: 3, h: 0.86, y: 1.5, col: '#325b4f' }], ['corkBoard', 945, 797, 0, { w: 2.5, h: 1.1, y: 1.12, seed: 27, t: '영수증 찾습니다', felt: '#8b8d92', frame: 'paint:#1d1e21' }],
    ['console', 808, 806, 0, { w: 1.5, seed: 23, kind: 'mix' }], ['cart', 730, 808, 0, { kind: 'docs', seed: 9 }], ['posters', 1118, 797, 0, { l: [8, 16], w: 0.44, y: 1.15, frame: 1 }], ['wallShelf', 1190, 797, 0, { w: 1.3, kind: 'office', seed: 15, y: 1.55 }], ['airPurifier', 1236, 826, -90],
    ['highTable', 735, 915, 90, { w: 1.7, stools: 2, seed: 13, top: 'timber:#2b2b2e' }], ['partition', 955, 918, 90, { w: 1.6, seed: 6, kind: 'strat', felt: '#2f5045' }], ['a4Stack', 702, 1002, 180, { n: 5, seed: 4 }], ['art', 635, 1014, 180, { k: 4, w: 1.9, h: 0.85, y: 1.25, seed: 3 }], ['certs', 1055, 1014, 180, { n: 4, cols: 2, y: 1.25, w: 0.42 }], ['bags', 1088, 1001, 180, { l: [['tote', 0, 0, '#d9d0ba', 0.3], ['paper', 0.34, 0, '#33594c', -0.2]] }],
  ],
  B1: [
    // 서비스 복도: 북쪽 벽
    ['bicycle', 462, 577, 0], ['posters', 462, 568, 0, { l: [3, 9], w: 0.46, y: 1.3 }], ['hazard', 380, 568, 0, { k: 0, y: 1.6 }], ['poster', 632, 568, 0, { k: 4, w: 0.5, frame: 1 }], ['corkBoard', 700, 568, 0, { w: 1.8, h: 0.95, y: 1.25, seed: 33, kind: 'safe', t: '지하 소식', frame: 'paint:#1d1e21', felt: '#8b8d92' }], ['wallText', 789, 568, 0, { t: 'B1', w: 1.5, h: 0.86, y: 1.42, col: '#e0b13c' }], ['wallText', 789, 568, 0, { t: '해는 1층부터 뜹니다', w: 2.1, h: 0.24, y: 1.14, col: '#ffffff' }],
    ['posters', 955, 568, 0, { l: [10, 12], w: 0.46, y: 1.2 }], ['sofa', 1040, 580, 0, { w: 1.7, seats: 2, col: '#6b5545', cushion: ['#b48b40', '#4e5e6d'] }], ['art', 1040, 568, 0, { k: 3, w: 1.2, h: 0.75, y: 1.3 }], ['sideTable', 1081, 577, 0],
    ['wallText', 1366, 568, 0, { t: '서두르지 않아도\n지하는 그대로 있습니다', w: 3.2, h: 0.76, y: 1.4, col: '#ffffff' }], ['evacMap', 1460, 568, 0, { f: 'B1', at: [1460, 580] }], ['console', 1296, 575, 0, { w: 1.4, kind: 'mix', seed: 9, m: 'timber:#84593c' }], ['poster', 1284, 568, 0, { k: 13, w: 0.4, y: 1.35 }], ['a4Stack', 1385, 574, 0, { n: 5, seed: 4 }],
    // 서비스 복도: 남쪽 벽
    ['hazard', 488, 660, 180, { k: 3 }], ['hazard', 505, 660, 180, { k: 4 }], ['clipboards', 655, 688, 90, { n: 3, y: 1.25, seed: 1 }], ['hazard', 919, 688, -90, { k: 2 }], ['posters', 696, 707, 180, { l: [0, 17], w: 0.46, frame: 1 }], ['posters', 880, 707, 180, { l: [18, 19], w: 0.46, frame: 1 }],
    ['corkBoard', 1082, 660, 180, { w: 2.2, h: 1, y: 1.1, seed: 34, kind: 'safe', t: '이번 주 점검', felt: '#8b8d92', frame: 'paint:#1d1e21' }], ['spool', 1150, 650, 0, { col: '#2b2c30' }], ['spool', 1170, 652, 90, { r: 0.28, col: '#a9622f' }], ['posters', 1215, 660, 180, { l: [16, 7], w: 0.46, frame: 1 }], ['ladder', 1352, 647, 180], ['cones', 1335, 652, 0, { n: 1 }], ['poster', 1466, 660, 180, { k: 5, w: 0.5, frame: 1 }],
    // 승강장
    ['directory', 880, 717, 0, { f: 'B1', y: 1.25 }], ['art', 696, 717, 0, { k: 4, w: 1.5, h: 0.75, y: 1.4 }], ['poster', 655, 738, 90, { k: 11, w: 0.5, frame: 1, y: 1.3 }], ['evacMap', 919, 738, -90, { f: 'B1', at: [905, 738], y: 1.35 }],
    // 기계실
    ['clipboards', 612, 700, -90, { n: 3, y: 1.3, seed: 2 }], ['gearRack', 605, 757, -90, { w: 1.3, seed: 2 }], ['hazard', 500, 670, 0, { k: 5 }], ['cart', 491, 778, 90, { kind: 'tool', seed: 3, col: 'paint:#b8322f' }],
    // 전산 서버실: 늘 추운 방이라 두꺼운 옷이 걸려 있다
    ['coatHooks', 332, 455, 90, { w: 1.7, seed: 3, pal: ['#2f4a6a', '#2b2c30', '#c98a2c', '#8a8d92'] }], ['highTable', 363, 512, 90, { w: 1.3, stools: 2, seed: 11 }], ['wallText', 430, 558, 180, { t: '껐다 켜면 대체로 됩니다', w: 4.6, h: 0.34, y: 2.35, col: '#3a4f66' }], ['posters', 430, 558, 180, { l: [2, 1], w: 0.46, y: 1.35 }], ['corkBoard', 690, 558, 180, { w: 1.9, h: 0.9, y: 1.35, seed: 35, kind: 'safe', t: '서버실 일지', felt: '#8b8d92', frame: 'paint:#1d1e21' }],
    ['clipboards', 766, 372, -90, { n: 3, y: 1.35, seed: 3 }], ['poster', 766, 430, -90, { k: 14, w: 0.5, frame: 1, y: 1.3 }], ['hazard', 766, 535, -90, { k: 5 }], ['spool', 748, 186, 0, { r: 0.3, col: '#2f5c7f' }],
    // 물품 창고
    ['highTable', 935, 455, 0, { w: 1.8, stools: 2, seed: 12, top: 'timber:#a98a5c' }], ['wallText', 985, 558, 180, { t: '가져간 만큼 적어 주세요', w: 4.2, h: 0.34, y: 2.35, col: '#e0b13c' }], ['clipboards', 935, 558, 180, { n: 3, y: 1.25, seed: 2 }], ['posters', 1000, 558, 180, { l: [8], w: 0.46, y: 1.15 }], ['a4Stack', 803, 550, 180, { n: 6, seed: 5 }], ['poster', 815, 558, 180, { k: 6, w: 0.46 }],
    ['boxPile', 1000, 362, 90, { seed: 17 }], ['safetyStripe', 962, 366, 0, { w: 3.5, d: 1.8, frame: true }], ['ladder', 832, 338, 90], ['stepStool', 1010, 250, 90, { col: 'paint:#e0a526' }], ['hazard', 776, 240, 90, { k: 1 }], ['clipboards', 776, 300, 90, { n: 3, y: 1.3 }], ['waterRack', 782, 350, 90],
    // 사내 기록물 보관창고
    ['wallText', 1290, 173, 0, { t: '버린 줄 알았던 것은 대개 여기 있습니다', w: 6.6, h: 0.38, y: 2.4, col: '#ffffff' }], ['highTable', 1262, 500, 0, { w: 1.9, stools: 2, seed: 13, top: 'timber:#84593c' }], ['corkBoard', 1258, 558, 180, { w: 1.8, h: 1, y: 1.15, seed: 36, kind: 'rec', t: '찾는 중' }], ['posters', 1115, 558, 180, { l: [14], w: 0.46, y: 1.2, frame: 1 }], ['hazard', 1360, 558, 180, { k: 1, y: 1.55 }],
    ['cart', 1104, 528, 90, { kind: 'books', seed: 5 }], ['ladder', 1452, 365, -90], ['lockers', 1118, 184, 0, { n: 4, col: '#7a8994' }], ['stepStool', 1158, 186, 0], ['tops', 1245, 291, 0, { up: 1.3, w: 2.4, kind: 'office', seed: 2 }], ['tops', 1355, 291, 180, { up: 1.3, w: 1.6, kind: 'books', seed: 3 }], ['tops', 1262, 431, 0, { up: 1.3, w: 2, kind: 'mix', seed: 4 }], ['tops', 1360, 431, 180, { up: 1.3, w: 1.6, kind: 'office', seed: 6 }],
    ['rug', 1452, 525, 0, { w: 2, d: 1.7, col: '#6b6a5c' }], ['armchair', 1462, 535, 180, { col: '#7e5a44' }], ['floorLamp', 1489, 549, 180], ['sideTable', 1432, 540, 0], ['poster', 1462, 558, 180, { k: 15, w: 0.46, y: 1.2 }],
    // 시설관리실
    ['sofa', 1092, 684, 0, { w: 1.8, seats: 2, col: '#4b4a46', cushion: ['#e0b13c', '#4e5e6d'] }], ['sideTable', 1053, 682, 0], ['corkBoard', 1092, 670, 0, { w: 1.9, h: 0.95, y: 1.3, seed: 37, kind: 'safe', t: '시설팀 게시판' }], ['wallText', 1190, 670, 0, { t: '조용하면 저희가 일한 겁니다', w: 5, h: 0.36, y: 2.45, col: '#3a4f66' }], ['highTable', 1205, 792, 0, { w: 2.2, d: 0.8, stools: 4, seed: 15, top: 'timber:#a98a5c' }], ['partition', 1098, 800, 90, { w: 1.7, kind: 'safe', seed: 3 }],
    ['coatHooks', 1360, 715, -90, { w: 1.3, seed: 6, pal: ['#c98a2c', '#4e5e6d', '#2b2c30'] }], ['gearRack', 1353, 818, -90, { w: 1.2, seed: 4 }], ['cones', 1348, 893, 90, { n: 3, seed: 5 }], ['cart', 1322, 735, 25, { kind: 'tool', seed: 6, col: 'paint:#b8322f' }], ['ladder', 1296, 926, 90], ['spool', 1330, 928, 0, { r: 0.3, col: '#a9622f' }],
    ['planBoard', 1010, 940, 180, { w: 2.4, h: 1, y: 1.6, seed: 9, heads: ['점검할 것', '고치는 중', '이상 없음'] }], ['tops', 1010, 929, 180, { up: 1.3, w: 2, kind: 'gear', seed: 5 }], ['wallShelf', 1210, 940, 180, { w: 2.2, kind: 'gear', seed: 8, y: 1.6, m: 'metal:#8d9093' }], ['posters', 1318, 940, 180, { l: [9], w: 0.46, y: 1.35 }], ['clipboards', 929, 765, 90, { n: 4, y: 1.35 }], ['wallCal', 929, 812, 90, { w: 0.5, y: 1.4, seed: 4 }],
  ],
  RF: [
    // 서쪽 데크: 텃밭, 그림 그리는 자리, 누워 쉬는 자리
    ['veggieBox', 480, 250, 0, { w: 1.9, seed: 1 }], ['veggieBox', 480, 300, 0, { w: 1.9, seed: 2 }], ['gardenKit', 470, 335, 0], ['easel', 560, 262, 0, { k: 4, seed: 3, ry: 0.5 }], ['barStool', 574, 284, 0, { h: 0.5, col: '#2b2c30' }],
    ['deckChair', 520, 470, -90], ['deckChair', 520, 520, -90, { col: '#d8a13c', stripe: '#f4f3ef' }], ['sideTable', 512, 495, 0], ['slippers', 492, 470, 0, { col: '#6b6e74', ry: 1.4 }], ['coolBox', 540, 552, 20],
    ['catHouse', 487, 815, 90], ['plantBox', 444, 711, 180, { w: 1.6, h: 0.9, seed: 36 }],
    // 동쪽 모서리: 난간 앞 전망 자리
    ['telescope', 1464, 660, 0, { ry: 1.3 }], ['bench', 1420, 708, 180, { w: 2 }], ['wallText', 1420, 717, 180, { t: '하늘은 결재 없이\n보셔도 됩니다', w: 2.8, h: 0.85, y: 1.45, col: '#ffffff' }],
    // 흡연 구역
    ['wallText', 1420, 308, 0, { t: '연기는 짧게,\n숨은 길게', w: 2.3, h: 0.85, y: 1.5, col: '#2f3b30' }], ['plantBox', 1420, 318, 0, { w: 1.9, h: 0.9, seed: 31 }], ['plantBox', 1186, 384, 90, { w: 1.5, h: 0.9, seed: 32 }], ['plantBox', 1186, 520, 90, { w: 1.5, h: 0.9, seed: 33 }], ['parkBench', 1418, 470, -90], ['tops', 1356, 356, 0, { up: 1.07, w: 0.6, kind: 'cups', seed: 5 }],
    // 승강장과 그 바깥벽
    ['directory', 767, 723, 90, { f: 'RF' }], ['umbrellaStand', 775, 698, 0], ['bench', 1044, 828, 90, { w: 1.4 }], ['poster', 1037, 828, 90, { k: 3, w: 0.5, frame: 1, y: 1.25 }], ['plantBox', 750, 835, -90, { w: 2, h: 0.95, seed: 34 }], ['wallText', 757, 835, -90, { t: 'RF', w: 1.5, h: 0.86, y: 1.72, col: '#ffffff' }], ['wallText', 757, 835, -90, { t: '바람은 무료입니다', w: 1.9, h: 0.24, y: 1.42, col: '#ffffff' }],
    // 동남쪽
    ['plantBox', 1342, 818, -90, { w: 1.6, h: 0.9, seed: 35 }], ['tripod', 1100, 866, 0, { kind: 'cam', ry: 0.5 }], ['patioTable', 1215, 775, 45, { parasol: true, cloth: '#2b2c30' }], ['tops', 1215, 782, 0, { up: 0.745, w: 0.4, kind: 'cups', seed: 7 }],
    // 창고
    ['wallShelf', 1420, 298, 180, { w: 1.8, kind: 'gear', seed: 9, y: 1.5 }], ['clipboards', 1332, 200, 90, { n: 2, y: 1.35 }], ['coatHooks', 1484, 215, -90, { w: 1.1, seed: 2 }], ['hazard', 1375, 298, 180, { k: 1 }], ['stepStool', 1435, 284, 180, { col: 'paint:#e0a526' }],
  ],
};
// 방마다 책상 살림의 종류
const KIND = { strategy: 'strat', creative: 'art', special: 'case', records: 'rec', secr: 'secr', mgmt: 'mgmt', fac: 'safe' };
// 책상 섬마다 [이름, x, y, 각도, 옵션]
export const DESKS = Object.fromEntries(Object.entries(FLOORS).map(([f, F]) => [f, F.props.filter((p) => p[0] === 'deskCluster').map(([, x, y, deg = 0, o = {}]) => { const r = F.rooms.find((q) => x > q.r[0] && x < q.r[2] && y > q.r[1] && y < q.r[3]); return ['deskLife', x, y, deg, { kind: KIND[r?.id] || 'strat', seed: o.seed || 1 }]; })]));
