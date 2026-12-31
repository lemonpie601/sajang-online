// 사내 방송 채널. 뉴스, 식당, 날씨, 운세, 증시, 발표, 규정집, 홈쇼핑, 업데이트.
// 모두 시각과 접속 정보만으로 정해진다. 채널끼리 같은 값을 쓴다(뉴스가 읽는 날씨와 시세는 그 채널에 나오는 것과 같다).
import { ALL_FLOORS, DEPTS, ITEMS, hash } from '../shared.js';
import { DUTY, NPCS } from '../npc.js';
import { itemCanvas } from '../itemart.js';
import { AMBER, BLUE, H, HAIR, INK, PAPER, RED, SILVER, SOFT, W, dayOf, dot, ease, fill, line, para, pick, rr, rrs, some, star, ticker, txt, unit, wave, wide, wrap } from './kit.js';

const NPC = Object.fromEntries(NPCS.map((n) => [n.id, n])), WEEK = '일월화수목금토', TAU = Math.PI * 2, UP = '#e8483d', DOWN = '#4a8df0';
const p2 = (n) => String(n).padStart(2, '0'), kday = (k) => `${+k.md.slice(0, 2)}월 ${+k.md.slice(3)}일 ${WEEK[k.day]}요일`, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const poly = (g, c, l, lw = 0, s = '#1b1b1d') => { g.beginPath(); for (let i = 0; i < l.length; i += 2) g[i ? 'lineTo' : 'moveTo'](l[i], l[i + 1]); g.closePath(); if (c) { g.fillStyle = c; g.fill(); } if (lw) { g.lineWidth = lw; g.strokeStyle = s; g.stroke(); } };
const oval = (g, c, x, y, a, b, r = 0, lw = 0, s = '#1b1b1d') => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); if (c) { g.fillStyle = c; g.fill(); } if (lw) { g.lineWidth = lw; g.strokeStyle = s; g.stroke(); } };
const arc = (g, c, x, y, r, a, b, lw = 2) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
const at = (g, x, y, k, a, fn) => { g.save(); g.translate(x, y); g.scale(k, k); g.rotate(a); fn(); g.restore(); };
// 삼각형 화살표. d 1 위, -1 아래
const tri = (g, c, x, y, s, d) => poly(g, c, [x - s, y + s * 0.8 * d, x + s, y + s * 0.8 * d, x, y - s * 0.9 * d]);
// 마지막 줄에 한 마디만 남지 않게, 줄 수가 그대로인 가장 좁은 폭을 찾는다
function even(g, s, max, px, w, face) { const n = wrap(g, s, max, px, { w, face }).length; let lo = max / 2, hi = max; if (n < 2) return max; for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (wrap(g, s, m, px, { w, face }).length > n) lo = m; else hi = m; } return hi + 1; }
// 글자가 많거나 조각이 많은 바탕은 key 가 바뀔 때만 다시 그려 둔다. 글자는 흐려지지 않게 밖에서 쓴다
const kept = {}; function layer(g, name, key, paint) { let e = kept[name]; if (!e) { const c = document.createElement('canvas'); c.width = W; c.height = H; e = kept[name] = { c }; } if (e.key !== key) { e.key = key; const q = e.c.getContext('2d'); q.clearRect(0, 0, W, H); q.save(); paint(q); q.restore(); } g.drawImage(e.c, 0, 0, W, H); }
// 간부 그림. (x, y)는 발끝이 아니라 그림 위쪽 가운데, h 는 온몸의 키. low 아래는 가려진다
function body(g, c, id, x, y, h, low = H) { const m = c.img(id); if (!m) return star(g, 'rgba(139,142,150,.35)', x, y + h * 0.3, h * 0.16); const w = h * (m.naturalWidth || m.width) / (m.naturalHeight || m.height); g.save(); g.beginPath(); g.rect(x - w, 0, w * 2, low); g.clip(); g.drawImage(m, x - w / 2, y, w, h); g.restore(); }
// 얼굴만 동그랗게
function face(g, c, id, x, y, r, bg = '#d9dbe0') { dot(g, bg, x, y, r); const m = c.img(id); if (!m) return star(g, SOFT, x, y, r * 0.5); const a = m.naturalWidth || m.width, w = r * 2.16; g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.drawImage(m, x - w / 2, y - r * 1.06, w, w * (m.naturalHeight || m.height) / a); g.restore(); }

/* ── 물건 그림: 100×100 칸, 먹선 있는 면. 손에 드는 물건은 itemart 의 그림을 그대로 쓴다 ── */
const L = '#1b1b1d', DK = 'rgba(20,20,30,.14)';
const THING = {
  salt(g) { rr(g, L, 27, 24, 46, 68, 9); rr(g, '#f7f7f5', 30, 27, 40, 62, 7); fill(g, DK, 60, 28, 9, 60); rr(g, L, 24, 10, 52, 21, 7); rr(g, '#c9ccd3', 27, 13, 46, 15, 5); for (const x of [40, 50, 60]) dot(g, L, x, 20, 2.4); fill(g, '#3f74b8', 30, 46, 40, 24); txt(g, '소금', 50, 58.5, 16, '#fff', { a: 'center', w: 900 }); },
  door(g) { rr(g, L, 21, 4, 58, 92, 3); rr(g, '#a8733f', 24, 7, 52, 86, 1); for (const [y, h] of [[14, 34], [54, 32]]) { rr(g, '#7c5029', 31, y, 38, h, 2); rr(g, '#b8834c', 34, y + 3, 32, h - 6, 1); } dot(g, L, 69, 52, 5.5); dot(g, '#e3b23c', 69, 52, 3.4); g.save(); g.translate(41, 31); g.rotate(-0.5); rr(g, '#efe2c4', -13, -4, 26, 8, 1); rrs(g, L, -13, -4, 26, 8, 1, 1.6); g.restore(); },
  torch(g) { g.translate(50, 50); g.rotate(-0.6); g.translate(-50, -50); poly(g, 'rgba(240,196,70,.55)', [74, 36, 104, 18, 104, 82, 74, 64]); rr(g, L, 4, 37, 50, 26, 5); rr(g, '#33363d', 7, 40, 44, 20, 3); for (const x of [16, 23, 30]) fill(g, '#5b5e66', x, 40, 3, 20); poly(g, '#8b8e96', [52, 38, 72, 27, 72, 73, 52, 62], 3); rr(g, L, 71, 25, 9, 50, 3); fill(g, '#f7df8f', 74, 28, 4, 44); rr(g, '#c8372f', 38, 35, 9, 6, 2); },
  drawer(g) { poly(g, '#6d4a2c', [12, 24, 26, 12, 90, 12, 78, 24], 3); poly(g, '#543719', [78, 24, 90, 12, 90, 80, 78, 92], 3); fill(g, L, 10.5, 22.5, 69, 71); fill(g, '#8a5f38', 13.5, 25.5, 63, 65); for (const y of [30, 61]) { rrs(g, L, 19, y, 52, 25, 2, 2.4); dot(g, L, 45, y + 12.5, 4.6); dot(g, '#c9ccd3', 45, y + 12.5, 2.8); } },
  folder(g) { poly(g, '#2d5f63', [14, 20, 42, 20, 49, 29, 88, 29, 88, 86, 14, 86], 3); poly(g, '#ffffff', [22, 26, 80, 34, 80, 60, 22, 60], 2.4); poly(g, '#3f868c', [10, 40, 92, 40, 86, 88, 14, 88], 3); for (const [x, y] of [[30, 62], [58, 54], [72, 70], [44, 76]]) { g.beginPath(); g.moveTo(x, y - 7); g.quadraticCurveTo(x + 7, y + 2, x, y + 5); g.quadraticCurveTo(x - 7, y + 2, x, y - 7); g.fillStyle = '#d3ecf8'; g.fill(); } },
  marker(g) { const l = [['#d8453a', -0.34], ['#2f7fc1', -0.12], ['#3f9a6b', 0.12], ['#9ea1a8', 0.34]]; for (const [c, a] of l) { g.save(); g.translate(50, 104); g.rotate(a); rr(g, L, -8.5, -84, 17, 78, 5); rr(g, '#f4f4f2', -6, -81, 12, 50, 3); fill(g, c, -6, -58, 12, 16); rr(g, L, -8.5, -97, 17, 32, 5); rr(g, c, -6, -94.5, 12, 27, 3); g.restore(); } },
  tie(g) { poly(g, '#8e2a2a', [38, 6, 62, 6, 57, 24, 43, 24], 3); const b = [43, 24, 57, 24, 69, 74, 50, 96, 31, 74]; poly(g, '#a83232', b); g.save(); g.beginPath(); for (let i = 0; i < b.length; i += 2) g[i ? 'lineTo' : 'moveTo'](b[i], b[i + 1]); g.clip(); for (let y = 30; y < 110; y += 15) line(g, '#e6c9a0', 24, y, 76, y - 24, 4); g.restore(); poly(g, null, b, 3); },
  chair(g) { rr(g, L, 25, 5, 50, 46, 11); rr(g, '#3a3d45', 28, 8, 44, 40, 9); fill(g, 'rgba(255,255,255,.14)', 34, 14, 5, 26); fill(g, L, 46, 50, 8, 12); rr(g, L, 18, 57, 64, 13, 6); rr(g, '#565a64', 21, 60, 58, 7, 4); fill(g, L, 46.5, 69, 7, 14); poly(g, null, [24, 90, 50, 80, 76, 90, 50, 83], 3); for (const x of [23, 50, 77]) dot(g, L, x, 92, 5); },
  glass(g) { poly(g, '#eaf2f5', [28, 16, 72, 16, 54, 50, 72, 84, 28, 84, 46, 50], 3); poly(g, '#e0a43a', [35, 28, 65, 28, 51, 49, 49, 49]); poly(g, '#e0a43a', [32, 82, 50, 66, 68, 82]); line(g, '#e0a43a', 50, 48, 50, 70, 2.4); for (const y of [7, 84]) { rr(g, L, 20, y, 60, 11, 3); rr(g, '#a8733f', 22.5, y + 2.5, 55, 6, 2); } },
  jar(g) { rr(g, L, 24, 25, 52, 68, 13); rr(g, '#dcebf1', 27, 28, 46, 62, 11); rr(g, L, 32, 9, 36, 19, 4); rr(g, '#c99b62', 34.5, 11.5, 31, 14, 3); g.lineCap = 'round'; for (const [x, y, r] of [[52, 45, 7], [44, 60, 6], [56, 73, 6]]) { g.strokeStyle = '#6e97ad'; g.lineWidth = 3; g.beginPath(); g.moveTo(32, y + r); g.lineTo(x, y + r); g.arc(x, y, r, Math.PI / 2, -Math.PI * 0.9, true); g.stroke(); } },
  button(g) { rr(g, L, 15, 8, 70, 84, 9); rr(g, '#c9ccd3', 18, 11, 64, 78, 7); dot(g, L, 50, 46, 26); dot(g, '#f4f4f2', 50, 46, 22.5); poly(g, L, [30, 36, 30, 56, 45, 46]); poly(g, L, [70, 36, 70, 56, 55, 46]); fill(g, L, 48.6, 34, 2.8, 24); txt(g, '닫힘', 50, 81, 12, '#3a3d45', { a: 'center', w: 800 }); },
  sack(g) { poly(g, '#e9dfc8', [20, 22, 80, 22, 86, 88, 74, 94, 26, 94, 14, 88], 3); poly(g, '#d5c7a6', [20, 22, 26, 8, 74, 8, 80, 22], 3); line(g, '#c8372f', 18, 22, 82, 22, 3); txt(g, '쌀', 50, 54, 32, '#c8372f', { a: 'center', w: 900 }); txt(g, '40kg', 50, 80, 13, L, { a: 'center', w: 800 }); },
  sign(g) { fill(g, L, 46, 62, 8, 34); rr(g, L, 30, 90, 40, 7, 3); rr(g, L, 8, 12, 84, 54, 7); rr(g, '#3f74b8', 11, 15, 78, 48, 5); poly(g, '#fff', [22, 32, 52, 32, 52, 22, 78, 39, 52, 56, 52, 46, 22, 46]); },
  plant(g) { for (const [a, k] of [[-1, 0.8], [-0.5, 1], [0, 1.12], [0.5, 1], [1, 0.8]]) { g.save(); g.translate(50, 64); g.rotate(a); oval(g, a ? '#4f8a55' : '#6aa565', 0, -28 * k, 8, 27 * k, 0, 2.6); g.restore(); } poly(g, '#c27a4a', [29, 62, 71, 62, 65, 94, 35, 94], 3); rr(g, L, 25, 56, 50, 12, 3); rr(g, '#d48e5f', 27.5, 58.5, 45, 7, 2); },
};
// 이름으로 물건을 그린다. size 칸의 가운데가 (x, y). itemart 는 Path2D 를 쓰므로 없는 곳(미리 보기 도구)에서는 별로 대신한다
function thing(g, key, x, y, size) { if (THING[key]) return at(g, x - size / 2, y - size / 2, size / 100, 0, () => { g.lineJoin = 'round'; THING[key](g); }); if (typeof Path2D === 'undefined') return star(g, SOFT, x, y, size * 0.3); g.drawImage(itemCanvas(key, 256), x - size / 2, y - size / 2, size, size); }

/* ── 날씨 값: 한국 시각으로 한 시간마다 층의 날씨가 정해진다 ── */
// [그림, 이름, 한마디, 낮은 온도, 높은 온도]
const SKY = {
  RF: [['sun', '맑음', '난간을 닦은 보람이 있음', 19, 24], ['part', '구름 조금', '구름도 쉬는 시간', 17, 22], ['wind', '강한 바람', '결재 서류는 두 손으로', 13, 18], ['cloud', '흐림', '사진은 분수 앞이 밝음', 15, 19], ['sun', '볕 좋음', '벤치 두 자리 비어 있음', 20, 25], ['wind', '산들바람', '화분이 좋아하는 바람', 16, 21], ['part', '갰다 흐렸다', '하늘도 결재 대기 중', 16, 21]],
  night: [['moon', '별 총총', '유리를 닦아 둔 덕', 9, 14], ['moon', '달 밝음', '벤치까지는 불이 필요 없음', 9, 13], ['wind', '밤바람', '오래 있지 말 것', 7, 11], ['cloud', '밤 구름', '별은 구름 뒤에서 근무 중', 9, 13]],
  '4F': [['lock', '관측 불가', '권한이 확인되지 않음'], ['lock', '관측 불가', '보안실이 답변을 거절함'], ['lock', '관측 불가', '문 앞까지는 맑음'], ['lock', '관측 불가', '관측기 반납 요청 중'], ['lock', '관측 불가', '사냥꾼이 이름을 적는 중']],
  '3F': [['fog', '서류 먼지', '책장을 천천히 넘길 것', 20, 22], ['wind', '종이 날림', '문진을 올려 둘 것', 20, 23], ['fog', '정적', '발소리가 멀리 감', 18, 20], ['feather', '깃털 조금', '주워도 그냥 둘 것', 18, 21], ['drop', '습함', '이무기 부장 근무 중', 21, 23], ['cloud', '낮은 목소리', '들려도 못 들은 것으로', 19, 21], ['part', '열람실만 맑음', '나머지는 비공개', 20, 22]],
  '2F': [['rain', '결재 소나기', '도장을 챙길 것', 22, 24], ['hail', '키보드 우박', '크리에이티브팀 부근', 23, 25], ['sun', '회의 뒤 갬', '의자를 넣으면 더 맑음', 22, 25], ['bolt', '마감 번개', '창가부터 대피', 24, 26], ['steam', '커피 안개', '탕비실에서 확산 중', 23, 26], ['cloud', '회의 구름', '오후까지 머무름', 22, 24], ['wind', '복합기 온풍', '종이가 따뜻함', 24, 26]],
  '1F': [['steam', '커피 향 짙음', '카페에서 남동쪽으로', 22, 24], ['sun', '바닥 반짝임', '산신령이 방금 닦음', 21, 24], ['wind', '자동문 바람', '드나들 때마다 한 번', 19, 22], ['rain', '택배 소나기', '상자는 오른쪽으로', 21, 23], ['steam', '밥 짓는 김', '범이 솥을 올림', 24, 26], ['part', '대체로 포근', '소파에서는 졸음 주의', 23, 25], ['cloud', '줄이 긴 구름', '열두 시 정각은 피할 것', 22, 24]],
  B1: [['drop', '바닥 젖음', '두 번 말하게 하지 말 것', 15, 17], ['fog', '지하 안개', '관계자도 잘 안 보임', 14, 16], ['steam', '보일러 훈풍', '여기만 겨울이 없음', 26, 29], ['drop', '물청소 뒤 습함', '돌아가는 것을 권함', 15, 17]],
};
function weather(t) { const h = Math.floor((t + 9 * 3600e3) / 3600e3), dark = h % 24 >= 19 || h % 24 < 6, out = {}; ALL_FLOORS.forEach((f, i) => { const l = f === 'RF' && dark ? SKY.night : SKY[f], v = l[(hash(Math.floor(h / l.length) * 41 + i * 7) + h * (l.length % 2 ? 2 : 1)) % l.length], s = hash(h * 29 + i * 311); out[f] = { icon: v[0], name: v[1], note: v[2], deg: v[3] == null ? null : v[3] + s % (v[4] - v[3] + 1) }; }); return out; }
const crowd = (c) => { const n = {}; for (const f of ALL_FLOORS) n[f] = 0; for (const p of c.people) if (p.f in n) n[p.f]++; return n; };
const busiest = (c) => { const n = crowd(c); return ALL_FLOORS.reduce((a, f) => (n[f] > n[a] ? f : a), 'RF'); };

/* ── 시세 값: 느린 물결부터 잔물결까지 겹쳐서 언제 봐도 앞뒤가 이어진다. 단위는 도장 ── */
// [이름, 기준값, 흔들림, 오를 때, 내릴 때]
const STOCKS = [
  ['믹스커피', 1.24, 0.17, '탕비실에 뜨거운 물이 채워지며 매수세', '아메리카노로 갈아탄 사원이 늘어'],
  ['결재 도장', 10.5, 0.1, '밀린 결재가 한꺼번에 올라오며 강세', '사장 "결재는 내일" 발언에 약세'],
  ['옥상 바람', 3.4, 0.24, '바람 쐬러 나온 사원이 늘어', '난간을 닦는 중이라 거래 한산'],
  ['소금', 5.12, 0.26, '감춘 통을 아직 못 찾아 품귀', '범이 새 통을 찾았다는 소문'],
  ['창가 자리', 42.5, 0.08, '볕이 드는 시간대마다 신고가', '가방만 앉아 있던 자리 정리 매물'],
  ['회의실 의자', 7.7, 0.13, '전원이 의자를 넣어 물량 잠김', '하나가 또 안 들어가 투자 심리 위축'],
  ['분실 우산', 2.35, 0.2, '주인이 나타나지 않아 상승', '비 예보가 없어 관심 저조'],
  ['크림빵', 2.1, 0.18, '편의점 진열대에 두 개 남아', '점심을 든든히 먹은 사원이 많아'],
  ['삼색 볼펜', 0.84, 0.22, '빌려 간 볼펜이 돌아오지 않아', '서랍에서 열한 자루 발견'],
  ['엘리베이터', 8.8, 0.12, '만원 운행이 이어지며 강보합', '계단이 빠르다는 분석 나와'],
  ['웅남 넥타이', 15.6, 0.15, '사장이 매고 나와 급등', '웅남 씨가 더 안 고르겠다고 밝혀'],
  ['쌀 40kg', 22.4, 0.09, '내일 또 온다는 소식에 매수', '이미 네 포대가 쌓여 있어'],
  ['빗자루', 4.2, 0.16, '나무꾼 부장이 한 자루 더 주문', '산신령 부장은 걸레를 선호'],
  ['퇴근', 18, 0.14, '다들 시계를 보기 시작하며 오름세', '방금 회의가 하나 잡혀'],
];
const price = (i, t) => STOCKS[i][1] * Math.exp(STOCKS[i][2] * (0.4 * wave(t / 74e5, i * 7 + 1) + 0.24 * wave(t / 13e5, i * 7 + 2) + 0.12 * wave(t / 19e4, i * 7 + 3) + 0.05 * wave(t / 31e3, i * 7 + 4) + 0.02 * wave(t / 7e3, i * 7 + 5)));
const opened = (t) => dayOf(t) * 864e5 - 9 * 3600e3; // 오늘 0시. 여기서부터 얼마나 올랐는지 센다
const rate = (i, t) => (price(i, t) / price(i, opened(t)) - 1) * 100;
const pct = (v) => `${v > 0 ? '+' : ''}${v.toFixed(2)}%`;

/* ── 식단 값: 날짜마다 점심과 저녁 ── */
const RICE = [['흰쌀밥', '#fdfdfb'], ['흑미밥', '#cdbfce', '#5d4a63'], ['현미밥', '#efe0bd', '#c9ab72'], ['콩나물밥', '#f7f3e4', '#e6cf6c'], ['완두콩밥', '#fbfaf5', '#6fa14f'], ['차조밥', '#f6edcf', '#e0b53c'], ['김치볶음밥', '#e58a4e', '#b9402c'], ['보리밥', '#f2ead6', '#b89a68'], ['옥수수밥', '#fbf8ec', '#efc02f'], ['김가루 비빔밥', '#f5efe2', '#26352c'], ['범의 주먹밥', '#fdfdfb', '#26352c'], ['카레라이스', '#d99a2b', '#c8702b']];
const SOUP = [['미역국', '#7e8f52', '#2f4a32'], ['된장국', '#c0955a', '#f3ead2'], ['소고기뭇국', '#cbb488', '#8a5a3a'], ['김치찌개', '#cf4f2c', '#f0c9a0'], ['콩나물국', '#e2d6a4', '#f6eab0'], ['북엇국', '#ead9ac', '#fff6da'], ['육개장', '#b93b22', '#e8b36a'], ['순두부찌개', '#d4552f', '#fff8ec'], ['떡국', '#ece3cd', '#ffffff'], ['어묵국', '#dcc48e', '#b98a52'], ['감자국', '#dccb95', '#f2dc8a'], ['시래깃국', '#a98a4e', '#53663a'], ['만둣국', '#e6d8b2', '#fbf3e0'], ['유부 우동', '#cfa45c', '#fbf0d2']];
const MAIN = [['불고기', 'strip', '#7a4527', '#a8693c'], ['제육볶음', 'strip', '#b8452a', '#d97b4a'], ['고등어구이', 'fish', '#b98a55', '#4b5a66'], ['삼치구이', 'fish', '#cfa56b', '#5e6d78'], ['계란말이', 'roll', '#f3cf55', '#e39a2f'], ['두부부침', 'cube', '#f2dfae', '#c98f45'], ['동그랑땡', 'disc', '#b97a3e', '#8c5526'], ['닭강정', 'cube', '#c8662a', '#8f3f1a'], ['떡갈비', 'disc', '#7d4526', '#b87343'], ['떡볶이', 'strip', '#d8432a', '#f08055'], ['잡채', 'strand', '#a97a44', '#5c7f3e'], ['생선가스', 'fish', '#d69a45', '#b5752a']];
const SIDE = [['시금치나물', 'leaf', '#3f6f3a', '#5f944c'], ['콩나물무침', 'strand', '#efe0a6', '#e0b93f'], ['오이무침', 'disc', '#a9c777', '#4f7f3a'], ['미역줄기볶음', 'strand', '#3d5c38', '#58804a'], ['애호박전', 'disc', '#e6d488', '#7fa24d'], ['멸치볶음', 'strip', '#b98c55', '#8b6a44'], ['감자조림', 'cube', '#d9a545', '#a8742a'], ['우엉조림', 'strand', '#7c4a26', '#a06a3a'], ['고사리나물', 'strand', '#6d5433', '#8d7146'], ['상추겉절이', 'leaf', '#6f9f48', '#b8482f'], ['단호박찜', 'cube', '#eaa62f', '#4f7a45'], ['메추리알조림', 'ball', '#c99860', '#8f5e33']];
const KIMCHI = [['배추김치', 'leaf', '#d05a36', '#f0c9a0'], ['깍두기', 'cube', '#d8603c', '#f2b694'], ['총각김치', 'strip', '#dd7a50', '#7f9a4c'], ['열무김치', 'leaf', '#6f9a46', '#d2603a'], ['백김치', 'leaf', '#efe8c4', '#c9d08a'], ['단무지', 'disc', '#f4cf3a', '#e0b020'], ['파김치', 'strand', '#7a9a3f', '#c8522f'], ['오이소박이', 'strip', '#7fa24d', '#d2603a']];
const SWEET = [['귤', 'ball', '#ee9430', '#d97c1c'], ['방울토마토', 'ball', '#d6402f', '#4f8a3f'], ['바나나우유', 'cup', '#f6df7f'], ['요구르트', 'cup', '#f4ddc0'], ['식혜', 'cup', '#ead9ae'], ['매실차', 'cup', '#c9b04a'], ['인절미', 'cube', '#e8cf92', '#c9a45a'], ['호두과자', 'ball', '#a86a34', '#7c4a22'], ['포도', 'ball', '#4b4a7c', '#6d6ca0'], ['사과', 'disc', '#f5e8b8', '#c8372f'], ['푸딩', 'cup', '#edc25a'], ['크림빵', 'disc', '#d9964a', '#f3cf93']];
const SAID = [
  ['tiger', '많이 줄까? 벌써 많이 담았어!'], ['mountain', '국물은 흘리지 말거라. 방금 닦았느니라.'], ['seonnam', '천천히 먹어. 회의가 기다리면 돼.'], ['haetae', '식판은 두 손으로 반납하십시오.'], ['sajang', '좋네. 짧게 먹자.'], ['deer', '후식은 한 분당 하나입니다. 두 번 세었습니다.'], ['hunter', '뛰지 마. 국 쏟는다.'], ['woodcutter', '의자 다리 고쳐 놨어. 앉아도 돼.'],
  ['imugi', '남기신 반찬도 적어 두겠습니다.'], ['samjogo', '맛있네. 그게 다야.'], ['bonghwang', '색 조합 좋다! 사진부터 찍어!'], ['ungnam', '형 것도 하나 싸 갈게. 형 못 봤어?'], ['tiger', '소금은 한 꼬집만 넣었어! 내 손으로!'], ['mountain', '범이 간을 보기 전에 떠 두었느니라.'], ['seonnam', '물 먼저 마셔. 커피 말고 물.'], ['deer', '줄은 오른쪽입니다. 왼쪽은 엘리베이터 줄입니다.'],
];
function meals(t) { const d = dayOf(t), s = (l, k, n) => { const q = Math.floor(d / l.length) * 31 + n; return l[(hash(q) + d * (l.length % 5 ? 5 : 7) + k * (1 + hash(q + 700) % (l.length - 1))) % l.length]; };
  return [0, 1].map((k) => { const v = { rice: s(RICE, k, 1), soup: s(SOUP, k, 2), main: s(MAIN, k, 3), side: s(SIDE, k, 4), kimchi: s(KIMCHI, k, 5), sweet: s(SWEET, k, 6), say: SAID[(d * 2 + k) * 5 % SAID.length] }; if (v.rice[0].startsWith('범의')) v.say = ['tiger', '주먹밥은 내가 쥐었어! 소금 조금만 넣었어!']; return v; }); }
const listOf = (m) => [m.rice, m.soup, m.main, m.side, m.kimchi, m.sweet].map((v) => v[0]);

/* ── 사내 뉴스 ── */
// [갈래, 제목, 덧붙임, 옆 화면]. 옆 화면은 물건 이름이거나 @간부
const STORY = [
  ['속보', '회의실 A 의자 하나 또 안 들어가', '전략기획부 "규정은 이미 있다"', 'chair'],
  ['단독', '감춰 둔 소금 통, 여전히 행방 묘연', '산신령 부장 "감춘 것은 나다"', 'salt'],
  ['속보', '범, 쌀 40kg 추가 주문', '도착은 내일, 솥은 오늘 올려', 'sack'],
  ['사회', '로비 문짝, 이번 주도 무사', '나무꾼 부장 "무거운 거 있으면 불러"', 'door'],
  ['단독', '분실 우산 셋, 주인은 한 분', '안내데스크 "성함은 밝히지 않겠습니다"', 'umbrella'],
  ['속보', '사장 "회의 시간 반으로 줄여"', '방법을 정하는 회의는 오후 세 시', '@sajang'],
  ['생활', '믹스커피 물은 종이컵 반까지만', '탕비실 "넘기면 국입니다"', 'mix'],
  ['사회', '엘리베이터 닫힘 버튼 새것으로', '하루 평균 1,204회 눌려', 'button'],
  ['단독', '열지 말라던 서랍 안에 또 서랍', '삼족오 부장은 끝내 답하지 않아', 'drawer'],
  ['문화', '봉황 부장, 새벽에 쓴 가사 회수', '"아침에 다시 읽지 말았어야 했다"', '@bonghwang'],
  ['속보', '휴가 신청서, 3분 만에 통과', '선남 부장 "보자마자 올렸어"', '@seonnam'],
  ['사회', '웅남 씨, 오늘도 정문으로 입장', '방문 목적란에는 한 글자 "형"', '@ungnam'],
  ['기록', '지운 글도 보관 중인 것으로 확인', '이무기 부장 "확인하신 것도 적었습니다"', 'folder'],
  ['속보', '4층 버튼 앞에서 3초 멈춘 사원', '보안실 "봤다"', '@hunter'],
  ['생활', '옥상에서는 서류를 두 손으로', '지난주 결재 한 건이 난간을 넘어', 'doc'],
  ['사회', '복도 우측통행 99일째', '100일 기념행사는 왼쪽에서 열려', 'sign'],
  ['단독', '회의록 세 쪽에 "네"만 41번', '네 쪽부터는 "넵"으로 바뀌어', 'pen'],
  ['생활', '창가 화분에 새잎 두 장', '시설관리부 "물 준 사원을 찾습니다"', 'plant'],
  ['문화', '화이트보드에 "지우지 마시오"만 남아', '그림은 누군가 지운 뒤', 'marker'],
  ['속보', '컵라면 물 붓자마자 회의 소집', '3분 회의로 마무리, 면은 무사', 'noodle'],
  ['사회', '복사기 걸림, 22분 만에 해결', '원인은 지난번에 못 뺀 그 종이', 'doc'],
  ['단독', '보고가 커피 식기 전에 끝나', '창사 이래 세 번째', 'americano'],
  ['생활', '휴게실 곰 인형, 자리 또 옮겨', '본 사람도 옮긴 사람도 없어', 'beardoll'],
  ['문화', '순찰용 손전등, 새 건전지로 교체', '사냥꾼 실장 "밝다"', 'torch'],
  ['사회', '모래시계 회의 도입 첫날', '다섯 번 뒤집은 것으로 집계', 'glass'],
];
const ANCHOR = {
  sajang: ['짧게 했다.', '다음.', '확인은 웅남이한테.'], deer: ['안내데스크에서 전해 드렸습니다.', '자세한 위치는 안내해 드리지 않습니다.', '원고는 두 번 확인했습니다.'], woodcutter: ['이건 내가 안 부쉈어.', '이쁜이 원고가 더 길던데.', '마이크 이거 잡고 해도 돼?'], hunter: ['봤다. 다음.', '제보는 보안실로.', '뛰면서 보지 마.'],
  mountain: ['화면이 뿌옇구나. 끝나고 닦으마.', '들었으면 되었느니라.', '서 있지 말고 앉아서 보거라.'], tiger: ['밥 먹으면서 봐도 돼!', '나 방금 안 틀렸지?', '끝나고 주먹밥 있어!'], seonnam: ['여기까지 듣고 어깨 한 번 펴.', '급한 소식 아니야. 천천히 봐.', '물 마시고 다음 거 보자.'], haetae: ['이상 사실입니다.', '정정할 내용은 없습니다.', '추측은 싣지 않았습니다.'],
  samjogo: ['…….', '출처는 묻지 마.', '원고 뒷면은 안 읽을게.'], imugi: ['방금 보신 것도 기록됩니다.', '원고는 보관실로 갑니다.', '이름은 정확히 읽었습니다.'], bonghwang: ['방금 톤 좋았다! 녹음됐지?', '이 소식 노래로 만들어도 돼?', '화면에 별 하나 더 띄워 줘!'], ungnam: ['형, 나 나온다. 보고 있어?', '외부인이 읽어도 되는 뉴스래.', '형이 써 준 거 아니야. 내가 썼어.'],
};
function told(c, n) { // n 번째 꼭지. 셋 중 하나는 지금 회사의 실제 값이다
  const { t, k, people: l, posts = [] } = c, day = dayOf(t), base = some(STORY, STORY.length, day), still = base[n % base.length]; if (n % 3) return still;
  const m = (n / 3) % 8, w = weather(t), post = (i) => posts?.[i] && ['게시판', posts[i].k, `사내게시판, ${posts[i].name} 사원 글`, '#post', posts[i]];
  if (m === 0) return l.length ? ['출근', `지금 사옥에 ${l.length}명 출근`, `가장 붐비는 곳은 ${busiest(c)}, ${crowd(c)[busiest(c)]}명`, '#count'] : ['출근', '지금 사옥은 조용', '간부들만 근무 중', '#count'];
  if (m === 1) return post(0) || still; if (m === 5) return post(1) || still;
  if (m === 2) return ['날씨', `옥상 ${w.RF.name}, ${w.RF.deg}도`, `2층은 ${w['2F'].name}. ${w['2F'].note}`, '#sky'];
  if (m === 3) { const p = l.length && l[hash(day * 7 + n) % l.length]; return p ? ['인사', `${p.name} 사원, 오늘도 출근`, `${DEPTS[p.dept] || '사장컴퍼니'}${p.gen ? ` ${p.gen}` : ''}. 반갑습니다`, '#hello'] : still; }
  if (m === 4) { let b = 0; STOCKS.forEach((_, i) => { if (rate(i, t) > rate(b, t)) b = i; }); const v = rate(b, t); return ['경제', `${STOCKS[b][0]} ${Math.abs(v).toFixed(1)}% ${v < 0 ? '내려' : '올라'}`, STOCKS[b][v < 0 ? 4 : 3], '#stock', b]; }
  if (m === 6) { const g = k.h < 14 ? 0 : 1, v = meals(t)[g]; return ['식당', `오늘 ${g ? '저녁' : '점심'}은 ${v.soup[0]}에 ${v.main[0]}`, `후식은 ${v.sweet[0]}`, '@tiger']; }
  const who = NPCS.find((v) => v.name === DUTY[k.day]); return ['당직', `오늘 당직은 ${DUTY[k.day]}`, `${who?.dept || '사장컴퍼니'}, 불 켜진 방부터 확인`, `@${who?.id || 'deer'}`];
}
function studio(g) { // 벽의 세로 살과 사옥 창문. 움직이지 않는다
  fill(g, '#14161a'); for (let x = 0; x < W; x += 24) { fill(g, '#1b1e24', x, 0, 13, 400); fill(g, '#22262d', x, 0, 1.5, 400); }
  fill(g, '#0d0f12', 0, 352, W, H - 352); line(g, '#343840', 0, 352, W, 352, 2);
  fill(g, '#23272f', 24, 92, 420, 260); fill(g, '#0f141c', 32, 100, 404, 252); for (let i = 0; i < 9; i++) { const h = 60 + unit(i * 13 + 2) * 150, x = 32 + i * 45; fill(g, '#18202b', x, 352 - h, 41, h); for (let y = 352 - h + 12; y < 340; y += 17) for (let q = 0; q < 3; q++) if (unit(i * 97 + y * 3 + q) > 0.62) fill(g, '#5c6675', x + 6 + q * 11, y, 6, 8); } for (const x of [166, 302]) fill(g, '#23272f', x, 100, 5, 252);
  fill(g, '#2b2f37', 476, 82, 456, 262); fill(g, '#050608', 484, 90, 440, 246);
}
function besides(g, c, s) { // 앵커 옆 화면. 484,90 에서 440×246
  const x = 484, y = 90, w = 440, h = 246, cx = x + w / 2, key = s[3], cap = (v) => { fill(g, 'rgba(11,12,14,.82)', x, y + h - 38, w, 38); txt(g, v, x + 16, y + h - 19, 20, PAPER, { w: 650, cut: w - 32 }); }; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  if (key[0] === '@') { const id = key.slice(1), m = c.img(id); fill(g, '#aeb4bd', x, y, w, h); fill(g, '#9ea5af', x, y, w, 96); if (m) body(g, c, id, cx, y + (id === 'deer' ? 2 : 12), id === 'deer' ? 318 : 360); else star(g, '#d9dbe0', cx, y + 104, 60); cap(`${NPC[id].name} ${NPC[id].dept === NPC[id].name ? '' : NPC[id].dept}`); }
  else if (key === '#count' || key === '#hello') { const n = crowd(c), top = Math.max(4, ...Object.values(n)); fill(g, '#eceeF0', x, y, w, h); txt(g, '층별 출근', x + 20, y + 26, 21, '#3b3e45', { w: 750 }); ALL_FLOORS.filter((f) => f !== 'B1' && f !== '4F').forEach((f, i) => { const yy = y + 66 + i * 45; txt(g, f, x + 20, yy, 24, INK, { w: 850 }); fill(g, '#d3d6db', x + 72, yy - 13, 280, 26); fill(g, INK, x + 72, yy - 13, 280 * n[f] / top, 26); txt(g, `${n[f]}명`, x + w - 20, yy, 23, INK, { a: 'right', w: 800 }); }); }
  else if (key === '#post') { const p = s[4]; fill(g, '#b08a5e', x, y, w, h); g.save(); g.translate(cx, y + h / 2); g.rotate(-0.025); fill(g, 'rgba(0,0,0,.18)', -180, -96, 368, 204); fill(g, '#fbfaf6', -184, -102, 368, 204); dot(g, RED, 0, -90, 8); const q = para(g, p.k, -164, -56, 328, 27, INK, { w: 850, lines: 2, lh: 1.3 }); line(g, '#d5d3cc', -164, -34 + q * 35 - 14, 164, -34 + q * 35 - 14, 1.5); para(g, p.m || '', -164, -34 + q * 35 + 12, 328, 20, '#54565d', { w: 600, lines: q > 1 ? 2 : 3 }); g.restore(); }
  else if (key === '#sky') { const v = weather(c.t); fill(g, '#dfe8ee', x, y, w, h); ['RF', '3F', '2F', '1F'].forEach((f, i) => { const xx = x + 56 + i * 109; if (i) line(g, '#b9c8d2', xx - 54, y + 26, xx - 54, y + h - 26, 1.5); txt(g, f, xx, y + 38, 26, INK, { a: 'center', w: 850 }); sky(g, v[f].icon, xx, y + 108, 1.25, c.t); txt(g, `${v[f].deg}도`, xx, y + 172, 27, INK, { a: 'center', w: 850 }); txt(g, v[f].name, xx, y + 208, 20, '#48525b', { a: 'center', w: 650, max: 102 }); }); }
  else if (key === '#stock') { const i = s[4]; fill(g, '#0c0e13', x, y, w, h); for (let q = 1; q < 5; q++) line(g, '#22262e', x, y + q * 49, x + w, y + q * 49); graph(g, i, c.t, x + 16, y + 76, w - 32, 146, 3600e3 * 5, 72); txt(g, STOCKS[i][0], x + 18, y + 32, 28, PAPER, { w: 850 }); txt(g, price(i, c.t).toFixed(2), x + w - 18, y + 32, 28, rate(i, c.t) < 0 ? DOWN : UP, { a: 'right', w: 850 }); }
  else { fill(g, '#e4e6e9', x, y, w, h); fill(g, '#cfd3d8', x, y + 170, w, 76); oval(g, 'rgba(0,0,0,.14)', cx, y + 196, 92, 12); thing(g, key, cx, y + 108, 178); cap(THING[key] || !ITEMS[key] ? '자료 화면' : `자료 화면: ${ITEMS[key]}`); }
  g.restore();
}
function news(g, t, c) {
  const n = Math.floor(t / 15000), age = t % 15000, s = told({ ...c, t: n * 15000, k: c.k }, n), who = NPCS[hash(Math.floor(t / 3600e3)) % NPCS.length], k = c.k;
  layer(g, 'news', 1, studio); besides(g, c, s); rrs(g, '#5d626c', 484, 90, 440, 246, 1, 1.5);
  body(g, c, who.id, 236, 74 + Math.sin(t / 900) * 1.4, 402, 352);
  poly(g, '#c4c8cf', [40, 336, 432, 336, 452, 352, 20, 352]); fill(g, '#eceef1', 20, 352, 432, 4); fill(g, '#2a2d34', 20, 356, 432, 144); // 데스크가 상반신 아래를 가린다
  const plate = `${who.name} 앵커`, pw = wide(g, plate, 21, 800) + 34; fill(g, '#0b0c0e', 40, 314, pw, 36); rrs(g, SILVER, 40, 314, pw, 36, 1, 1.5); txt(g, plate, 40 + pw / 2, 332.5, 21, PAPER, { a: 'center', w: 800 });
  star(g, PAPER, 46, 43, 13); txt(g, `사옥 뉴스 ${k.h}시`, 68, 43, 31, PAPER, { w: 900, face: 'serif' });
  txt(g, k.hm, W - 32, 43, 31, PAPER, { a: 'right', w: 800 }); const bw = 122; rrs(g, SILVER, W - 142 - bw, 26, bw, 34, 2, 1.5); dot(g, RED, W - 142 - bw + 16, 43, 5); txt(g, '사내 생방송', W - 142 - bw + 26, 43.5, 19, PAPER, { w: 700, max: 88 });
  // 자막: 왼쪽에서 밀려 나오고, 뒤쪽 절반은 앵커의 한마디로 바뀐다
  const o = ease(age / 450), hot = s[0] === '속보' || s[0] === '단독', tw = 116; g.save(); g.beginPath(); g.rect(32, 378, (W - 64) * o, 110); g.clip(); fill(g, '#f6f6f4', 32, 378, W - 64, 64); fill(g, hot ? RED : '#2a2d34', 32, 378, tw, 64); txt(g, s[0], 32 + tw / 2, 411, 34, '#fff', { a: 'center', w: 900 }); txt(g, s[1], 32 + tw + 22, 411, 42, INK, { w: 900, max: W - 64 - tw - 44 });
  fill(g, '#1c1f25', 32, 442, W - 64, 46); const say = age > 8500 && s[3] !== '#hello', l = ANCHOR[who.id]; txt(g, say ? `${who.name}: "${l[n % l.length]}"` : s[2], 54, 465.5, 25, say ? '#c3c7cf' : PAPER, { w: 650, max: W - 110 }); g.restore();
  const w = weather(t), some3 = some(STORY, 5, dayOf(t) + k.h * 97).map((v) => `${v[1]}`);
  ticker(g, [c.people.length ? `현재 출근 ${c.people.length}명` : '지금은 간부들만 근무 중', some3[0], ...(c.posts || []).slice(0, 2).map((p) => `새 글: ${p.k}`), `옥상 ${w.RF.name} ${w.RF.deg}도`, some3[1], `1층 ${w['1F'].name}`, some3[2], some3[3], `오늘 당직 ${DUTY[k.day]}`, some3[4]], t, 500, 40, { bg: '#0b0c0e', col: '#dfe1e5', px: 21, speed: 84, gap: 64 }); line(g, RED, 0, 500, W, 500, 3);
}

/* ── 구내식당: 스테인리스 식판을 위에서 본 모양과 글자판 메뉴 ── */
// 칸 안에 음식 조각을 흩어 놓는다. (x, y) 가운데, a b 반지름, s 는 씨앗
function food(g, kind, x, y, a, b, c1, c2, s) {
  // 해바라기 씨처럼 고르게 놓고 조금만 흩뜨린다
  const u = (i) => unit(s * 101 + i), many = (n, f) => { for (let i = 0; i < n; i++) { const q = i * 2.4 + s, r = Math.sqrt((i + 0.5) / n) * 0.72; f(i, x + Math.cos(q) * r * a + (u(i) - 0.5) * 10, y + Math.sin(q) * r * b + (u(i + 60) - 0.5) * 8); } }; g.save(); g.lineCap = 'round';
  if (kind !== 'ball' && kind !== 'cup' && kind !== 'fish' && kind !== 'roll') oval(g, 'rgba(40,30,20,.13)', x + 3, y + 5, a * 0.86, b * 0.86);
  if (kind === 'strand') { oval(g, c1, x, y, a * 0.66, b * 0.64); many(30, (i, px, py) => { const q = u(i + 300) * TAU; g.strokeStyle = i % 4 ? c1 : c2; g.lineWidth = 5; g.beginPath(); g.moveTo(px - Math.cos(q) * 15, py - Math.sin(q) * 10); g.quadraticCurveTo(px + 9, py - 9, px + Math.cos(q) * 15, py + Math.sin(q) * 10); g.stroke(); if (i % 3 === 0) { g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1.5; g.stroke(); } }); }
  else if (kind === 'leaf') many(24, (i, px, py) => { oval(g, i % 4 ? c1 : c2, px, py, 17, 8, u(i + 300) * 3.1); line(g, 'rgba(0,0,0,.16)', px - 7, py, px + 7, py + 2, 1.5); });
  else if (kind === 'cube') many(13, (i, px, py) => { g.save(); g.translate(px, py); g.rotate(u(i + 300) * 1.5); rr(g, 'rgba(0,0,0,.2)', -12, -10, 27, 25, 4); rr(g, c2, -13, -12, 26, 25, 4); rr(g, c1, -13, -13, 26, 20, 4); g.restore(); });
  else if (kind === 'strip') many(18, (i, px, py) => { g.save(); g.translate(px, py); g.rotate(u(i + 300) * 3.1); rr(g, 'rgba(0,0,0,.2)', -16, -4, 34, 13, 6); rr(g, i % 3 ? c1 : c2, -17, -6, 34, 12, 6); fill(g, 'rgba(255,255,255,.2)', -9, -4, 16, 2); g.restore(); });
  else if (kind === 'disc') { for (const [dx, dy] of [[-0.42, -0.2], [0.34, -0.3], [-0.05, 0.12], [-0.45, 0.42], [0.42, 0.36]]) { const px = x + dx * a, py = y + dy * b, r = Math.min(a, b) * 0.4; dot(g, 'rgba(0,0,0,.18)', px + 2, py + 4, r); dot(g, c2, px, py, r); dot(g, c1, px, py, r * 0.8); for (let i = 0; i < 4; i++) dot(g, c2, px + Math.cos(i * 1.6 + dx) * r * 0.36, py + Math.sin(i * 1.6 + dx) * r * 0.36, 2); } }
  else if (kind === 'ball') { const l = a > 58 ? [[-0.5, -0.3], [0.02, -0.36], [0.5, -0.24], [-0.28, 0.22], [0.26, 0.26]] : [[-0.32, -0.24], [0.34, -0.2], [0, 0.32]]; for (const [dx, dy] of l) { const px = x + dx * a, py = y + dy * b, r = Math.min(a, b) * 0.34; dot(g, 'rgba(0,0,0,.18)', px + 3, py + 4, r); dot(g, c1, px, py, r); dot(g, c2, px, py - r * 0.5, 3); dot(g, 'rgba(255,255,255,.45)', px - r * 0.36, py - r * 0.3, r * 0.2); } }
  else if (kind === 'roll') for (let i = 0; i < 5; i++) { const px = x - a * 0.62 + i * a * 0.31, py = y + (i % 2 ? 6 : -4); oval(g, 'rgba(0,0,0,.16)', px + 3, py + 4, a * 0.21, b * 0.52); oval(g, c1, px, py, a * 0.21, b * 0.52, 0, 2, c2); oval(g, null, px, py, a * 0.11, b * 0.28, 0, 2.5, c2); oval(g, '#e0663a', px, py, 3, 7); }
  else if (kind === 'fish') for (const dy of [-0.34, 0.36]) { g.save(); g.translate(x + dy * 16, y + dy * b); g.rotate(-0.1); oval(g, 'rgba(0,0,0,.18)', 3, 5, a * 0.82, b * 0.37); oval(g, c2, 0, 0, a * 0.82, b * 0.37); oval(g, c1, 0, -4, a * 0.78, b * 0.27); for (const q of [-0.42, -0.1, 0.22]) line(g, 'rgba(70,35,10,.55)', a * q, -b * 0.21, a * (q + 0.14), b * 0.14, 4); g.restore(); }
  else if (kind === 'cup') { const r = Math.min(a, b) * 0.7; dot(g, 'rgba(0,0,0,.18)', x + 3, y + 5, r); dot(g, '#fafaf8', x, y, r); dot(g, c1, x, y, r * 0.82); arc(g, 'rgba(255,255,255,.6)', x, y, r * 0.6, 3.5, 4.8, 4); }
  g.restore();
}
const TRAYTIP = ['식판은 두 손으로', '밥은 더 드립니다', '국자는 제자리에', '후식은 하나씩', '빈 그릇은 왼쪽으로', '뜨거운 국 조심', '물은 셀프입니다', '소금은 따로 없습니다', '젓가락은 짝을 맞춰서', '의자는 넣고 가기', '앞사람과 한 걸음', '남은 국은 따로'];
const CELLS = { main: [54, 92, 172, 150], side: [236, 92, 172, 150], kimchi: [418, 92, 172, 150], rice: [54, 254, 196, 218], sweet: [262, 254, 124, 218], soup: [398, 254, 192, 218] };
function tray(g, m) {
  fill(g, '#dfe3dd'); for (let i = 0; i < 150; i++) dot(g, i % 2 ? '#cfd5cd' : '#ebeee9', unit(i * 3) * 640, unit(i * 3 + 1) * H, 1 + unit(i * 3 + 2) * 2.4); // 상판의 잔무늬
  rr(g, 'rgba(30,35,30,.18)', 34, 72, 584, 430, 30); rr(g, '#aab0b7', 28, 62, 588, 430, 30); rr(g, '#dce0e4', 31, 64, 582, 424, 28); rr(g, '#c6cbd1', 40, 74, 564, 406, 22);
  for (const [k, [x, y, w, h]] of Object.entries(CELLS)) { if (k === 'soup') continue; rr(g, '#8f959d', x, y, w, h, 20); rr(g, '#e6e9ec', x + 1.5, y + 3, w - 3, h - 3, 19); rr(g, '#b4bac1', x + 5, y + 6, w - 10, h - 11, 16); fill(g, 'rgba(255,255,255,.22)', x + w * 0.66, y + 12, 9, h - 24); }
  const mid = (k) => { const [x, y, w, h] = CELLS[k]; return [x + w / 2, y + (h - 34) / 2 + 2, w / 2 - 10, (h - 34) / 2 - 6]; };
  for (const [i, k] of ['main', 'side', 'kimchi', 'sweet'].entries()) { const [, kind, c1, c2] = m[k], [x, y, a, b] = mid(k); food(g, kind, x, y, a, k === 'sweet' ? Math.min(b, 74) : b, c1, c2 || c1, hash(i + m[k][0].length * 31) % 1000); }
  { const [x, y, a, b] = mid('rice'), [n, c1, c2] = m.rice, ball = n.includes('주먹밥'); oval(g, 'rgba(0,0,0,.16)', x + 3, y + 7, a * 0.94, b * 0.9);
    if (ball) for (const [dx, dy] of [[-0.36, -0.22], [0.4, -0.12], [0, 0.4]]) { const px = x + dx * a, py = y + dy * b; poly(g, '#fdfdfb', [px, py - 34, px + 35, py + 25, px - 35, py + 25], 12, '#fdfdfb'); fill(g, c2, px - 13, py + 3, 26, 28); }
    else { oval(g, c1, x, y, a * 0.92, b * 0.86); for (let i = 0; i < 90; i++) { const q = unit(i * 5 + 9) * TAU, r = Math.sqrt(unit(i * 5 + 10)) * 0.8; oval(g, c2 && i % 4 === 0 ? c2 : i % 2 ? 'rgba(255,255,255,.75)' : 'rgba(90,70,30,.10)', x + Math.cos(q) * r * a, y + Math.sin(q) * r * b, c2 && i % 4 === 0 ? 4.6 : 5, 2.8, unit(i * 5 + 11) * 3); } } }
  { const [n, c1, c2] = m.soup, [x, y, a] = [494, 346, 92]; dot(g, 'rgba(30,35,30,.22)', x + 4, y + 7, a + 3); dot(g, '#8f959d', x, y, a + 3); dot(g, '#f0f2f4', x, y, a); dot(g, '#a7adb5', x, y, a - 9); dot(g, c1, x, y, a - 13); arc(g, 'rgba(255,255,255,.35)', x, y, a - 22, 3.4, 4.7, 5); const s = n.length * 13; for (let i = 0; i < 14; i++) { const q = i * 2.4 + s, r = 62 * Math.sqrt((i + 0.6) / 14), px = x + Math.cos(q) * r, py = y + Math.sin(q) * r; oval(g, 'rgba(0,0,0,.12)', px + 1.5, py + 2.5, 14, 8.5, q); oval(g, i % 5 === 4 ? '#6f9a46' : c2, px, py, i % 5 === 4 ? 7 : 14, i % 5 === 4 ? 3.4 : 8.5, q); } }
}
function menu(g, t, c) {
  const k = c.k, d = dayOf(t), now = k.h < 14 ? 0 : 1, two = meals(t), m = two[now], o = two[1 - now], serve = now ? k.h === 18 : k.h === 12; layer(g, 'menu', `${d}|${now}`, (q) => tray(q, m));
  for (const [key, [x, y, w, h]] of Object.entries(CELLS)) { const cx = x + w / 2, s = m[key][0], tw = Math.min(w - 14, wide(g, s, 21, 800) + 20); rr(g, '#ffffff', cx - tw / 2, y + h - 36, tw, 30, 3); txt(g, s, cx, y + h - 20.5, 21, INK, { a: 'center', w: 800, max: tw - 12 }); }
  g.lineCap = 'round'; for (let i = 0; i < 3; i++) for (const [x, y] of [[494, 392], [152, 388]]) { const q = (t / 4200 + i * 0.37 + x / 700) % 1, xx = x + (i - 1) * 34, yy = y - 20 - q * 92, d = Math.sin(q * 5 + i) * 9; g.strokeStyle = `rgba(255,255,255,${(0.42 * Math.sin(q * Math.PI)).toFixed(3)})`; g.lineWidth = 8; g.beginPath(); g.moveTo(xx, yy + 26); g.bezierCurveTo(xx + 13 + d, yy + 10, xx - 13 + d, yy - 8, xx + d * 0.6, yy - 26); g.stroke(); } g.lineCap = 'butt';
  txt(g, `${kday(k)} ${now ? '저녁' : '점심'}`, 44, 36, 28, INK, { w: 850 }); txt(g, serve ? '배식 중' : `${now ? 18 : 12}시 배식`, 604, 37, 23, serve ? RED : '#4d5751', { a: 'right', w: 800 });
  // 글자를 끼우는 검은 메뉴판
  fill(g, '#9aa0a8', 644, 0, W - 644, H); fill(g, '#d3d6db', 646, 0, 3, H); fill(g, '#16171a', 656, 12, 292, 516); for (let y = 30; y < 524; y += 13) line(g, '#1f2125', 656, y, 948, y, 1.5);
  txt(g, '구내식당', 802, 50, 40, PAPER, { a: 'center', w: 900, face: 'serif' }); line(g, '#74777f', 676, 82, 928, 82, 1.5);
  txt(g, now ? '점심에 나간 것' : '저녁 예고', 676, 110, 23, AMBER, { w: 800 }); listOf(o).forEach((v, i) => txt(g, v, 676, 145 + i * 33, 25, i < 2 ? PAPER : '#c3c6cc', { w: i < 2 ? 800 : 650, max: 250 })); txt(g, now ? '12시' : '18시', 928, 110, 23, '#a3a6ad', { a: 'right', w: 700 });
  line(g, '#74777f', 676, 340, 928, 340, 1.5); const [id, say] = m.say; face(g, c, id, 710, 384, 34); txt(g, NPC[id].name, 758, 372, 25, PAPER, { w: 850 }); txt(g, '한 줄 평', 758, 400, 19, '#a3a6ad', { w: 600 }); para(g, say, 676, 442, even(g, say, 256, 24, 700), 24, PAPER, { w: 700, lines: 2, lh: 1.3 });
  txt(g, pick(TRAYTIP, d * 3 + now), 928, 510, 19, '#8b8e96', { a: 'right', w: 600, max: 250 });
}

/* ── 사내 날씨: 사옥 단면이 지도다 ── */
// 날씨 그림. (x, y) 가운데, k 1 이면 가로 60쯤
function sky(g, kind, x, y, k, t) {
  const s = t / 1000, cloud = (cx, cy, q, c = '#ffffff', e = '#5c7180') => { for (const [col, m] of [[e, 2.4], [c, 0]]) { g.fillStyle = col; g.beginPath(); g.arc(cx - 13 * q, cy + 3 * q, 9 * q + m, 0, TAU); g.arc(cx - 1 * q, cy - 5 * q, 13 * q + m, 0, TAU); g.arc(cx + 14 * q, cy + 2 * q, 10 * q + m, 0, TAU); g.rect(cx - 13 * q, cy + 1 * q, 27 * q, 11 * q + m); g.fill(); } };
  const sun = (cx, cy, r) => { for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + s * 0.25; line(g, '#d98a1f', cx + Math.cos(a) * (r + 5), cy + Math.sin(a) * (r + 5), cx + Math.cos(a) * (r + 11), cy + Math.sin(a) * (r + 11), 3.5); } dot(g, '#d98a1f', cx, cy, r + 1.5); dot(g, AMBER, cx, cy, r - 1); };
  g.save(); g.translate(x, y); g.scale(k, k); g.lineCap = 'round';
  if (kind === 'sun') sun(0, 0, 13);
  else if (kind === 'part') { sun(10, -8, 10); cloud(-2 + Math.sin(s * 0.5) * 2, 6, 0.9); }
  else if (kind === 'moon') { dot(g, '#d98a1f', -2, 0, 17); dot(g, '#f2d88a', -2, 0, 14.6); g.fillStyle = '#d98a1f'; for (const [a, b, r] of [[-7, -4, 2.6], [3, 5, 3.2], [2, -7, 1.8]]) dot(g, '#dcb95e', a, b, r); star(g, '#5c7180', 21, -13, 6 + Math.sin(s * 2) * 1.5); star(g, '#5c7180', -25, 10, 5 + Math.sin(s * 2 + 2) * 1.5); }
  else if (kind === 'cloud') { cloud(9 + Math.sin(s * 0.4) * 3, -5, 0.7, '#c9d4dc'); cloud(-3 - Math.sin(s * 0.4) * 2, 4, 1); }
  else if (kind === 'rain' || kind === 'hail' || kind === 'bolt') { cloud(0, -7, 1, kind === 'rain' ? '#ffffff' : '#b9c4cd'); if (kind === 'bolt') { if ((s * 1000) % 2600 > 180) poly(g, AMBER, [2, 5, -9, 18, -1, 18, -5, 30, 10, 13, 2, 13, 8, 5], 1.6, '#a56a10'); } else for (let i = 0; i < 4; i++) { const q = (s * 1.1 + i * 0.27) % 1, px = -15 + i * 10, py = 8 + q * 19; if (kind === 'rain') line(g, BLUE, px + 2, py, px, py + 6, 3); else { fill(g, '#5c7180', px - 4, py - 3, 9, 9); fill(g, '#ffffff', px - 2.4, py - 1.4, 5.8, 5.8); } } }
  else if (kind === 'wind') { g.strokeStyle = '#4c6a80'; g.lineWidth = 3.6; [[-12, 20, 7], [0, 26, 6], [12, 12, 6]].forEach(([yy, w, r], i) => { const d = Math.sin(s * 1.3 + i) * 4; g.beginPath(); g.moveTo(-26 + d, yy); g.lineTo(w - 10 + d, yy); g.arc(w - 10 + d, yy + (i > 1 ? r : -r), r, i > 1 ? -Math.PI / 2 : Math.PI / 2, i > 1 ? Math.PI * 0.8 : -Math.PI * 0.8, i < 2); g.stroke(); }); }
  else if (kind === 'fog') [-13, -4, 5, 14].forEach((yy, i) => { const d = Math.sin(s * 0.6 + i * 1.7) * 6; line(g, i % 2 ? '#8799a6' : '#5c7180', -22 + d + i * 2, yy, 20 + d - (i % 2) * 7, yy, 4.6); });
  else if (kind === 'steam') { rr(g, '#5c7180', -19, 9, 38, 15, 5); rr(g, '#ffffff', -16.6, 11, 33, 10.6, 4); for (let i = 0; i < 3; i++) { const q = Math.sin(s * 1.4 + i) * 3; g.strokeStyle = '#7f93a1'; g.lineWidth = 3.6; g.beginPath(); g.moveTo(-11 + i * 11, 4); g.bezierCurveTo(-18 + i * 11 + q, -4, -4 + i * 11 - q, -12, -11 + i * 11 + q, -21); g.stroke(); } }
  else if (kind === 'drop') for (const [px, py, r, o] of [[-8, 2, 12, 0], [13, 6, 8, 1.4]]) { const yy = py + Math.sin(s * 1.5 + o) * 1.5; g.beginPath(); g.moveTo(px, yy - r * 1.7); g.quadraticCurveTo(px + r * 1.5, yy + r * 0.2, px, yy + r); g.quadraticCurveTo(px - r * 1.5, yy + r * 0.2, px, yy - r * 1.7); g.fillStyle = BLUE; g.fill(); arc(g, 'rgba(255,255,255,.7)', px, yy, r * 0.5, 1.9, 3.1, 2.4); }
  else if (kind === 'feather') { g.rotate(0.6 + Math.sin(s * 1.2) * 0.16); oval(g, '#23262c', 0, -3, 8, 22); line(g, '#e6ebef', 0, -20, 0, 26, 2.2); for (const v of [-10, -2, 6]) { line(g, '#dfe8ee', 0, v, 6, v - 6, 1.6); line(g, '#dfe8ee', 0, v + 3, -6, v - 3, 1.6); } }
  else { arc(g, '#5c7180', 0, -5, 9.5, Math.PI, TAU, 4); line(g, '#5c7180', -9.5, -5, -9.5, 2, 4); line(g, '#5c7180', 9.5, -5, 9.5, 2, 4); rr(g, '#5c7180', -16, 0, 32, 23, 4); dot(g, '#fff', 0, 9, 3.6); fill(g, '#fff', -1.5, 10, 3, 7); }
  g.restore();
}
const YS = { RF: 92, '4F': 156, '3F': 220, '2F': 284, '1F': 348, B1: 412 }, ROW = 64, BX = 32, BW = 610;
function house(g) { // 등압선이 지나는 바탕과 건물 단면
  fill(g, '#dbe5eb'); g.strokeStyle = '#bccbd5'; g.lineWidth = 1.6; for (let i = 0; i < 8; i++) { g.beginPath(); g.ellipse(846, 196, 60 + i * 52, 42 + i * 40, -0.35, 0, TAU); g.stroke(); }
  const gy = YS.B1; fill(g, '#b9b3a8', 0, gy, 664, 78); for (let i = 0; i < 80; i++) { const x = unit(i * 7 + 1) * 660, y = gy + 8 + unit(i * 7 + 2) * 64; line(g, '#a29b8e', x, y, x + 9, y - 4, 2); } fill(g, '#5a5f59', 0, gy - 3, 664, 5);
  fill(g, '#23262c', BX, YS['4F'] - 5, BW, H - YS['4F'] - 45); ['4F', '3F', '2F', '1F', 'B1'].forEach((f, i) => fill(g, f === 'B1' ? '#cfd3d6' : f === '4F' ? '#e3e6e8' : '#fbfbfa', BX + 6, YS[f], BW - 12, ROW - 5));
  // 옥상 화분과 난간
  for (const x of [500, 621]) { fill(g, '#6b5140', x - 8, YS['4F'] - 19, 16, 14); dot(g, '#5f8a55', x, YS['4F'] - 30, 13); dot(g, '#78a368', x - 4, YS['4F'] - 34, 6); } for (let x = BX + 2; x <= BX + BW; x += 19) line(g, '#8d99a2', x, YS['4F'] - 16, x, YS['4F'] - 5, 1.6); line(g, '#8d99a2', BX, YS['4F'] - 16, BX + BW, YS['4F'] - 16, 2.4);
  fill(g, '#23262c', 594, YS['4F'], 5, H - 50 - YS['4F']); fill(g, '#9aa1a8', 599, YS['4F'], 37, H - 50 - YS['4F'] - 1); // 승강기 통로
}
const CASTER = [['mountain', '바람이 차구나. 오래 있지는 말거라.', '구름도 신발 바닥부터 보거라.', '젖은 층은 내가 닦으마.'], ['seonnam', '오늘은 옥상에서 십 분만 쉬어.', '어깨 펴기 좋은 기온이야.', '건조하니까 물 마셔.'], ['deer', '우산은 안내데스크에 있습니다. 세 개입니다.', '4층 날씨는 안내해 드리지 않습니다.', '엘리베이터 안은 종일 맑습니다.'], ['tiger', '밥 먹기 좋은 날씨야!', '솥 근처가 제일 따뜻해!', '내일도 맑대! 내일도 올 거지?'], ['bonghwang', '하늘 색 좋다! 옥상 가서 뭐라도 써 봐!', '번개는 우리 팀 마감이야!', '비 소리 녹음하기 좋은 날인데!'], ['woodcutter', '바람 불면 문짝 잡아. 내가 달았어.', '이쁜이 쪽은 늘 맑아.', '낙엽은 내가 쓸게.']];
const MOOD = (n) => (n > 5 ? '인파 주의' : n > 2 ? '붐빔' : n ? '드문드문' : '한산');
function forecast(g, t, c) {
  const k = c.k, w = weather(t), n = crowd(c), hr = Math.floor(t / 3600e3), who = CASTER[hash(hr) % CASTER.length]; layer(g, 'house', 1, house);
  // 승강기는 7초마다 다른 층으로 간다
  const stop = (i) => ALL_FLOORS[1 + hash(i * 3 + c.seed) % 5], q = Math.floor(t / 7000), y = YS[stop(q - 1)] + (YS[stop(q)] - YS[stop(q - 1)]) * smooth((t % 7000) / 3200); fill(g, '#5b626a', 617, YS['4F'], 1.6, y - YS['4F'] + 6); fill(g, '#23262c', 602, y + 5, 31, ROW - 11); fill(g, '#f1e3b4', 605, y + 8, 12, ROW - 17); fill(g, '#f1e3b4', 618.5, y + 8, 12, ROW - 17);
  for (const f of ALL_FLOORS) {
    const v = w[f], y = YS[f], off = f === '4F', col = off ? '#6d757c' : INK, roof = f === 'RF'; const base = roof ? y - 12 : y; rr(g, off ? '#6d757c' : INK, 46, base + 12, 54, 35, 3); txt(g, f, 73, base + 30.5, 24, '#fff', { a: 'center', w: 850 });
    sky(g, v.icon, 142, base + 30, 0.92, t); txt(g, v.name, 184, base + 20, 27, col, { w: 850, max: 214 }); txt(g, v.note, 184, base + 45, 19, '#4f5961', { w: 600, max: 226 }); txt(g, v.deg == null ? '?' : `${v.deg}도`, 474, base + 31, 27, col, { a: 'right', w: 800 });
    const m = n[f], open = f !== 'B1' && !off; if (open) { txt(g, MOOD(m), 588, base + 17, 19, m > 2 ? RED : '#4f5961', { a: 'right', w: 750 }); for (let i = 0; i < Math.min(m, 5); i++) { const x = 578 - i * 18, by = base + (roof ? 71 : 59), b = Math.sin(t / 700 + i * 2) * 0.8; dot(g, INK, x, by - 21 + b, 5.2); g.fillStyle = INK; g.beginPath(); g.roundRect(x - 6.5, by - 15 + b, 13, 15 - b, [6, 6, 0, 0]); g.fill(); } if (!m) line(g, '#a9b2b8', 540, base + 45, 584, base + 45, 2); } else txt(g, '통제', 588, base + 31, 20, '#6d757c', { a: 'right', w: 750 });
  }
  star(g, INK, 46, 41, 13); txt(g, '사내 날씨', 68, 42, 36, INK, { w: 900, face: 'serif' }); txt(g, `${kday(k)} ${k.h}시 발표`, 640, 44, 23, '#3f4950', { a: 'right', w: 700 });
  // 천천히 도는 두 기단
  const sw = Math.sin(t / 9000) * 14; txt(g, '고', 712 + sw, 106, 44, BLUE, { a: 'center', w: 900 }); txt(g, '졸음 고기압', 712 + sw, 140, 20, BLUE, { a: 'center', w: 750 }); txt(g, '저', 880 - sw * 0.6, 84, 44, RED, { a: 'center', w: 900 }); txt(g, '의욕 저기압', 872 - sw * 0.6, 118, 20, RED, { a: 'center', w: 750 });
  body(g, c, who[0], 806, 158 + Math.sin(t / 1000) * 1.4, 400, 490);
  fill(g, INK, 0, 490, W, 50); const say = who[1 + Math.floor(t / 20000) % 3]; txt(g, `${NPC[who[0]].name} 캐스터`, 32, 516, 22, AMBER, { w: 800 }); const lw = wide(g, `${NPC[who[0]].name} 캐스터`, 22, 800); txt(g, say, 32 + lw + 20, 516, 25, PAPER, { w: 700, max: 560 }); txt(g, `다음 발표 ${(k.h + 1) % 24}시`, W - 32, 516, 21, '#b9bcc3', { a: 'right', w: 650 });
}

/* ── 사내 증시 ── */
// 꺾은선. span 동안의 값을 n 칸으로 잘라 그린다. 칸은 시각에 붙어 있어 선이 떨지 않고 왼쪽으로 흐른다
function graph(g, i, t, x, y, w, h, span, n, axis = null) {
  const step = span / n, last = Math.floor(t / step), l = []; for (let j = last - n; j <= last; j++) l.push([x + w * (1 - (t - j * step) / span), price(i, j * step)]); l.push([x + w, price(i, t)]); let lo = Infinity, hi = -Infinity; for (const [, v] of l) { lo = Math.min(lo, v); hi = Math.max(hi, v); } const pad = (hi - lo) * 0.12 + 0.004; lo -= pad; hi += pad; const Y = (v) => y + h - (v - lo) / (hi - lo) * h, col = price(i, t) < price(i, opened(t)) ? DOWN : UP;
  axis?.(lo, hi, Y); g.save(); g.beginPath(); g.rect(x, y - 6, w + 12, h + 12); g.clip(); g.beginPath(); l.forEach(([a, v], j) => g[j ? 'lineTo' : 'moveTo'](a, Y(v))); g.strokeStyle = col; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke(); g.lineTo(x + w, y + h); g.lineTo(l[0][0], y + h); g.closePath(); g.globalAlpha = 0.14; g.fillStyle = col; g.fill(); g.globalAlpha = 1; g.restore(); const ly = Y(price(i, t)); dot(g, col, x + w, ly, 6); dot(g, '#fff', x + w, ly, 2.6); return ly;
}
function stock(g, t, c) {
  const k = c.k, i = Math.floor(t / 20000) % STOCKS.length, s = STOCKS[i], v = price(i, t), r = rate(i, t), col = r < 0 ? DOWN : UP; fill(g, '#0a0b0e');
  // 지수 줄. 모든 종목의 평균 등락이 지수다
  let sum = 0; for (let j = 0; j < STOCKS.length; j++) sum += rate(j, t); const ix = 1000 * (1 + sum / STOCKS.length / 100), ic = sum < 0 ? DOWN : UP; fill(g, '#15171c', 0, 0, W, 62); txt(g, '사내 증시', 32, 32, 29, PAPER, { w: 900, face: 'serif' }); txt(g, '사옥 종합', 214, 33, 21, '#a9adb6', { w: 700 }); const iw = 312 + txt(g, ix.toFixed(2), 312, 32, 29, ic, { w: 850 }); tri(g, ic, iw + 20, 32, 8, sum < 0 ? -1 : 1); txt(g, `${Math.abs(sum / STOCKS.length).toFixed(2)}%`, iw + 36, 33, 22, ic, { w: 750 }); txt(g, `${k.hm}:${p2(k.s)}`, W - 32, 32, 27, PAPER, { a: 'right', w: 750 }); txt(g, '단위: 도장', 778, 33, 19, '#8b8e96', { a: 'right', w: 600 });
  // 고른 종목
  txt(g, s[0], 32, 102, 40, PAPER, { w: 900 }); const nw = wide(g, s[0], 40, 900); txt(g, `${p2(i + 1)}${p2(hash(i) % 90 + 10)}`, 44 + nw, 106, 20, '#8b8e96', { w: 600 }); txt(g, v.toFixed(2), 592, 100, 50, col, { a: 'right', w: 850 }); const df = v - price(i, opened(t)); const dw = txt(g, `${Math.abs(df).toFixed(2)}   ${pct(r)}`, 592, 139, 22, col, { a: 'right', w: 750 }); tri(g, col, 576 - dw, 138, 7, df < 0 ? -1 : 1); txt(g, '최근 20분', 32, 139, 20, '#8b8e96', { w: 600 });
  const X = 32, Y0 = 164, GW = 500, GH = 268; graph(g, i, t, X, Y0, GW, GH, 1200e3, 100, (lo, hi, Y) => {
    for (let q = 0; q < 5; q++) { const val = lo + (hi - lo) * (0.06 + q * 0.22), y = Y(val); line(g, '#23262d', X, y, X + GW, y); txt(g, val.toFixed(2), 600, y, 19, '#8b8e96', { a: 'right', w: 600 }); } const m5 = 300e3; for (let q = Math.floor(t / m5); q > (t - 1200e3) / m5; q--) { const x = X + GW * (1 - (t - q * m5) / 1200e3), d = new Date(q * m5 + 9 * 3600e3); line(g, '#23262d', x, Y0, x, Y0 + GH); if (x > X + 24 && x < X + GW - 24) txt(g, `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`, x, Y0 + GH + 18, 19, '#8b8e96', { a: 'center', w: 600 }); } for (let q = Math.floor(t / 12e3); q > (t - 1200e3) / 12e3; q--) fill(g, '#262a32', X + GW * (1 - (t - q * 12e3) / 1200e3), Y0 + GH, 3.4, -(6 + unit(q * 7 + i) ** 3 * 44)); rrs(g, '#343840', X, Y0, GW, GH, 0, 1.5); });
  // 호가판. 줄마다 갱신되는 때가 달라 하나씩 깜빡인다
  const TX = 628, TW = 300, page = i < 7 ? 0 : 7; fill(g, '#15171c', TX, 78, TW, 34); txt(g, '종목', TX + 10, 95.5, 19, '#8b8e96', { w: 650 }); txt(g, '현재가', TX + 197, 95.5, 19, '#8b8e96', { a: 'right', w: 650 }); txt(g, '등락', TX + TW - 10, 95.5, 19, '#8b8e96', { a: 'right', w: 650 });
  for (let q = 0; q < 7; q++) { const j = page + q, y = 112 + q * 47, gap = 1700 + hash(j) % 900, u = (t + j * 431) % gap, tt = t - u, a = price(j, tt), b = rate(j, tt), cc = b < 0 ? DOWN : UP; if (j === i) fill(g, '#22262e', TX, y, TW, 47); if (u < 320) fill(g, price(j, tt) < price(j, tt - gap) ? 'rgba(47,111,208,.34)' : 'rgba(210,58,50,.34)', TX + 128, y + 6, 76, 35); txt(g, STOCKS[j][0], TX + 10, y + 24, 22, PAPER, { w: 750, max: 118 }); txt(g, a.toFixed(2), TX + 197, y + 24, 22, cc, { a: 'right', w: 750 }); txt(g, `${b > 0 ? '+' : ''}${b.toFixed(1)}%`, TX + TW - 10, y + 24, 22, cc, { a: 'right', w: 700 }); line(g, '#23262d', TX, y + 47, TX + TW, y + 47); }
  fill(g, '#15171c', 0, 482, W, 58); fill(g, PAPER, 32, 494, 66, 34); txt(g, '시황', 65, 511.5, 22, INK, { a: 'center', w: 850 }); txt(g, `${s[0]}, ${r < 0 ? s[4] : s[3]}`, 116, 511.5, 27, PAPER, { w: 700, max: W - 148 });
}

/* ── 오늘의 운세: 부서가 하나씩 돌아오는 원판 ── */
const LUCK = ['미뤄 둔 결재가 먼저 걸어온다. 앉아서 받으면 된다.', '오전에 적은 메모가 오후의 나를 돕는다.', '엘리베이터가 문을 열고 기다린다. 뛰지 않아도 된다.', '회의가 하나 사라진다. 이유는 묻지 말 것.', '서랍에서 모르는 볼펜이 나온다. 잘 써진다.', '칭찬을 듣는다. 되묻지 말고 받아 적을 것.', '복사기가 한 번에 된다. 급한 인쇄는 오늘 할 것.', '찾던 서류는 이미 손에 들고 있다.', '옥상에서 좋은 생각이 난다. 메모지를 챙길 것.', '누군가 문을 잡아 준다. 걸음을 조금만 서두를 것.', '모르는 내선 번호로 반가운 전화가 온다.', '점심 줄이 짧다. 열두 시 정각만 피할 것.', '이름을 정확히 적으면 일이 하나 줄어든다.', '어제의 실수가 오늘은 선례가 된다.', '의자가 유난히 편하다. 오래 걸리는 일을 먼저 할 것.', '첨부 파일이 붙어 있다. 큰 운이다.', '여섯 시에 일이 정확히 끝난다. 약속을 잡아도 된다.', '창가 자리가 빈다. 먼저 앉는 사람이 임자다.', '택배가 온다. 내 것은 아니지만 간식이 들어 있다.', '건넨 사탕 하나가 협조 공문보다 빠르다.', '세 번째 검토에서 첫 번째 안이 뽑힌다.', '한 층을 걸어 내려가면 좋은 소식과 마주친다.', '보낸 메일을 다시 읽어도 고칠 곳이 없다.', '물어보려던 것을 옆자리에서 먼저 말해 준다.'];
const BEWARE = ['전체 답장 버튼', '반쯤 닫힌 엘리베이터', '"잠깐 시간 돼?"라는 말', '뚜껑 열린 보드 마커', '방금 닦은 로비 바닥', '소금 통을 든 범', '커피 옆의 결재 서류', '끝났다고 한 뒤의 회의', '3층의 닫힌 서랍', '바퀴 하나 빠진 의자', '배터리 3%', '최종이라고 적힌 파일', '복도 모퉁이', '점심 직후의 보고', '켜져 있는 마이크', '"간단한 건데"로 시작하는 말', '4층 버튼', '비밀번호 변경 안내'];
const SPOT = ['옥상 난간 옆 벤치', '2층 탕비실 정수기 앞', '1층 제일 푹신한 소파', '3층 열람실 구석 자리', '실내 정원 두 번째 화분', '복합기 옆 따뜻한 곳', '안내데스크 왼편', '회의실 B 창가', '카페 끝자리', '비상계단 2층과 3층 사이', '편의점 삼각김밥 앞', '옥상정원 분수 앞'];
function fortune(g, t, c) {
  const ids = Object.keys(DEPTS), n = Math.floor(t / 14000), age = t % 14000, i = n % ids.length, id = ids[i], sd = dayOf(t) * 61 + i, o = smooth(age / 900), one = (l, q) => some(l, 6, dayOf(t) * 3 + q)[i], item = one(Object.keys(ITEMS).filter((v) => v !== 'emptycup' && v !== 'wrapper'), 1), l = one(LUCK, 0), cx = 226, cy = 282;
  fill(g, '#0d0f14'); for (let q = 0; q < 46; q++) dot(g, `rgba(201,204,211,${(0.22 + unit(q * 5 + 3) * 0.4).toFixed(2)})`, unit(q * 5) * W, unit(q * 5 + 1) * H, 0.8 + unit(q * 5 + 2) * 1.1);
  // 원판: 바깥 눈금은 천천히 돌고, 안쪽 부서 고리는 차례가 바뀔 때 한 칸 돈다
  dot(g, '#13161d', cx, cy, 196); arc(g, SILVER, cx, cy, 196, 0, TAU, 2); arc(g, '#4a4e58', cx, cy, 176, 0, TAU, 1.2); arc(g, '#4a4e58', cx, cy, 106, 0, TAU, 1.2); const rot = (t / 90000) % TAU; g.beginPath(); for (let q = 0; q < 72; q++) { const a = rot + q * TAU / 72, r = q % 6 ? 188 : 180; g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.lineTo(cx + Math.cos(a) * 196, cy + Math.sin(a) * 196); } g.strokeStyle = '#8b8e96'; g.lineWidth = 1.4; g.stroke();
  const turn = -(n - 1 + o) * TAU / 6; for (let q = 0; q < 6; q++) { const a = turn + q * TAU / 6, x = cx + Math.cos(a) * 141, y = cy + Math.sin(a) * 141, on = q === i, b = a + TAU / 12; line(g, '#4a4e58', cx + Math.cos(b) * 106, cy + Math.sin(b) * 106, cx + Math.cos(b) * 176, cy + Math.sin(b) * 176, 1.2); txt(g, ['전략', '특수', '기록', '창작', '시설', '예비'][q], x, y, on ? 27 : 22, on ? '#fff' : '#7d818b', { a: 'center', w: on ? 900 : 650 }); }
  dot(g, '#f1f1ee', cx, cy, 96); arc(g, '#c9ccd3', cx, cy, 90, 0, TAU, 1.4); thing(g, item, cx, cy, 128 * (0.9 + 0.1 * o)); poly(g, PAPER, [cx + 197, cy, cx + 214, cy - 9, cx + 214, cy + 9]); line(g, SILVER, cx + 214, cy, 470, cy, 1.4); line(g, SILVER, 470, 104, 470, 508, 1.4);
  star(g, SILVER, 46, 43, 13); txt(g, '오늘의 운세', 68, 44, 34, PAPER, { w: 900, face: 'serif' }); txt(g, kday(c.k), W - 32, 46, 23, '#a3a6ad', { a: 'right', w: 650 });
  const X = 498, Q = W - 32 - X, here = c.people.filter((p) => p.dept === id).length; g.globalAlpha = o; txt(g, DEPTS[id], X, 128, 52, PAPER, { w: 900, face: 'serif', max: Q }); if (here) txt(g, `지금 ${here}명 출근`, W - 32, 78, 19, '#a3a6ad', { a: 'right', w: 650 });
  para(g, l, X, 194, even(g, l, Q, 31, 750), 31, PAPER, { w: 750, lines: 3, lh: 1.36 });
  ['결재운', '커피운', '퇴근운'].forEach((s, q) => { const x = X + q * 146, v = 2 + hash(sd * 11 + q) % 4; txt(g, s, x, 294, 21, '#a3a6ad', { w: 650 }); for (let j = 0; j < 5; j++) star(g, j < v ? AMBER : '#363a44', x + 10 + j * 24, 326, 11.5); });
  [['행운의 물건', ITEMS[item]], ['조심할 것', one(BEWARE, 2)], ['좋은 자리', one(SPOT, 5)]].forEach(([a, b], q) => { const y = 392 + q * 46; line(g, HAIR, X, y - 23, W - 32, y - 23); txt(g, a, X, y, 21, '#a3a6ad', { w: 650 }); txt(g, b, X + 124, y, 26, PAPER, { w: 800, max: Q - 124 }); }); g.globalAlpha = 1;
}

/* ── 전략 회의 자료: 의자를 넣자는 말을 하려고 만든 스물한 장 ── */
const G1 = '#c9cdd4', G2 = '#8d939d', G3 = '#eceef1', TX = '#3d4148';
const arrow = (g, c, x0, y0, x1, y1, lw = 5) => { const a = Math.atan2(y1 - y0, x1 - x0), s = lw * 2.6; line(g, c, x0, y0, x1 - Math.cos(a) * s, y1 - Math.sin(a) * s, lw); poly(g, c, [x1, y1, x1 - Math.cos(a - 0.5) * s * 1.3, y1 - Math.sin(a - 0.5) * s * 1.3, x1 - Math.cos(a + 0.5) * s * 1.3, y1 - Math.sin(a + 0.5) * s * 1.3]); };
const note = (g, s, y = 462) => txt(g, s, 48, y, 28, INK, { w: 800, max: W - 96 });
const table = (g, xs, rows, y = 112, h = 58) => rows.forEach((r, i) => { const yy = y + i * h; fill(g, i ? (i % 2 ? '#fff' : '#f5f6f8') : INK, 48, yy, W - 96, h); r.forEach((v, j) => txt(g, v, xs[j], yy + h / 2 + 1, i ? 26 : 22, i ? (j ? TX : INK) : '#fff', { w: i && !j ? 850 : 700 })); line(g, G1, 48, yy + h, W - 48, yy + h); });
// [제목(없으면 머리 줄 없이), 그리기(g, k 자라나는 정도 0~1, c), 발표자가 짚는 곳들]
const DECK = [
  [null, (g, k, c) => { fill(g, INK, 0, 0, W, 14); para(g, '의자를 넣는\n문화에 대하여', 64, 190, 600, 70, INK, { w: 900, face: 'serif', lh: 1.25 }); line(g, INK, 64, 344, 560, 344, 3); txt(g, `${c.k.y}년 ${+c.k.md.slice(0, 2) < 7 ? '상' : '하'}반기 전략 회의`, 64, 382, 30, TX, { w: 750 }); txt(g, '회의 시간 45분, 자료 21장', 64, 424, 24, G2, { w: 650 }); thing(g, 'chair', 762, 270, 300); }, [[420, 190], [560, 276], [760, 250]]],
  ['차례', (g) => ['현황', '원인', '대책', '다음 회의 일정', '차례에 없는 내용'].forEach((s, i) => { const y = 142 + i * 68; txt(g, String(i + 1), 72, y, 46, i === 4 ? BLUE : INK, { w: 900, a: 'center' }); txt(g, s, 122, y, 33, INK, { w: 750 }); const w = wide(g, s, 33, 750); g.setLineDash([3, 9]); line(g, G2, 140 + w, y + 6, 820, y + 6, 2.5); g.setLineDash([]); txt(g, i === 4 ? '?' : `${[3, 10, 14, 21][i]}쪽`, 900, y, 27, TX, { a: 'right', w: 700 }); }), [[260, 142], [300, 278], [420, 414]]],
  ['회의 45분의 사용 내역', (g, k) => { const l = [['화면 연결', 34, INK], ['지난 회의 요약', 27, '#5f656f'], ['다음 회의 잡기', 28, G1], ['본론', 11, BLUE]]; let a = -Math.PI / 2; for (const [s, v, c] of l) { const b = a + v / 100 * TAU * k; g.fillStyle = c; g.beginPath(); g.moveTo(230, 272); g.arc(230, 272, 156, a, b); g.fill(); line(g, '#fff', 230, 272, 230 + Math.cos(b) * 157, 272 + Math.sin(b) * 157, 3); a = b; } l.forEach(([s, v, c], i) => { const y = 150 + i * 70; fill(g, c, 460, y - 15, 30, 30); txt(g, s, 510, y, 30, INK, { w: 750 }); txt(g, `${v}%`, 900, y, 38, c === BLUE ? BLUE : INK, { a: 'right', w: 900 }); line(g, G3, 460, y + 35, 900, y + 35, 2); }); note(g, '본론에는 5분이 쓰였다.'); }, [[880, 150], [190, 170], [880, 360]]],
  ['요일별 의욕', (g, k) => { const l = [['월', 24], ['화', 41], ['수', 46], ['목', 63], ['금', 97], ['토', 0], ['일', 0]]; l.forEach(([s, v], i) => { const x = 90 + i * 116, h = v * 2.6 * k; if (v) { fill(g, i === 4 ? BLUE : G1, x, 398 - h, 76, h); txt(g, String(Math.round(v * k)), x + 38, 398 - h - 20, 28, i === 4 ? BLUE : INK, { a: 'center', w: 850 }); } else txt(g, '휴무', x + 38, 376, 24, G2, { a: 'center', w: 700 }); txt(g, s, x + 38, 422, 26, INK, { a: 'center', w: 800 }); }); line(g, INK, 60, 399, 900, 399, 3); note(g, '금요일 오후 여섯 시에 가장 높다. 원인은 조사하지 않았다.', 468); }, [[130, 330], [470, 250], [590, 150]]],
  ['문서 완성 절차', (g, k, c) => { const p = [['초안', 480, 158], ['최종', 730, 280], ['진짜 최종', 480, 402], ['최종 수정', 230, 280]]; for (let i = 0; i < 4; i++) { const [, x, y] = p[i], [, a, b] = p[(i + 1) % 4], q = 0.32; arrow(g, G2, x + (a - x) * q, y + (b - y) * q, a - (a - x) * q, b - (b - y) * q, 6); } p.forEach(([s, x, y], i) => { const on = Math.floor(c.t / 1500) % 4 === i; fill(g, on ? BLUE : INK, x - 88, y - 32, 176, 64); txt(g, s, x, y + 1, 29, '#fff', { a: 'center', w: 850 }); }); txt(g, '평균 4.5바퀴', 480, 281, 32, INK, { a: 'center', w: 900 }); }, [[480, 158], [730, 280], [480, 402], [230, 280]]],
  ['공유 폴더의 파일 이름', (g) => { table(g, [72, 440, 620], [['파일 이름', '개수', '올린 곳'], ['최종', '12', '전략기획실'], ['최종_수정', '31', '전략기획실'], ['진짜최종', '18', '크리에이티브팀'], ['이게최종', '7', '시설관리부'], ['형이보는거', '1', '외부 관계인']], 108, 54); note(g, '초안은 발견되지 않았다.', 470); }, [[120, 200], [450, 256], [150, 430]]],
  ['업무 분포', (g, k) => { for (const [x, s, c] of [[190, '급한 일', INK], [480, '중요한 일', INK], [770, '지금 하는 일', BLUE]]) { oval(g, c === BLUE ? 'rgba(63,116,184,.16)' : 'rgba(11,12,14,.07)', x, 262, 132 * k, 132 * k, 0, 4, c); txt(g, s, x, 263, 31, c, { a: 'center', w: 850 }); } note(g, '겹치는 부분이 없어 그림이 간단하다.'); }, [[190, 262], [480, 262], [770, 262], [625, 262]]],
  ['회의 장소 비교', (g, k) => { arrow(g, G2, 300, 440, 890, 440, 4); arrow(g, G2, 300, 440, 300, 112, 4); txt(g, '가깝다', 884, 468, 23, TX, { a: 'right', w: 750 }); txt(g, '푹신하다', 284, 126, 23, TX, { a: 'right', w: 750 }); for (const [s, x, y, m] of [['회의실 A', 720, 372, 0], ['회의실 B', 600, 330, 0], ['소규모 회의실', 430, 390, 0], ['옥상 벤치', 370, 236, 0], ['1층 소파', 780, 160, 1]]) { dot(g, m ? BLUE : INK, x, y, 11 * k); txt(g, s, x, y - 27, 24, m ? BLUE : INK, { a: 'center', w: 800 }); } txt(g, '웅남 씨가 앉아 있음', 780, 192, 20, BLUE, { a: 'center', w: 650 }); para(g, '1층 소파는\n대기가 필요', 48, 250, 200, 27, INK, { w: 800 }); }, [[720, 372], [430, 390], [780, 160], [370, 236]]],
  [null, (g, k) => { txt(g, String(Math.round(412 * k)), 48, 230, 260, INK, { w: 900 }); txt(g, '규정집의 쪽수', 560, 270, 34, TX, { w: 750 }); line(g, INK, 48, 366, 912, 366, 3); txt(g, '끝까지 읽은 사람', 48, 420, 34, TX, { w: 750 }); txt(g, '1명', 912, 418, 62, BLUE, { a: 'right', w: 900 }); }, [[240, 230], [660, 270], [860, 420]]],
  ['오전의 집중력', (g, k) => { for (let i = 0; i < 4; i++) { const x = 90 + i * 250; line(g, G3, x, 106, x, 400, 2); txt(g, `${9 + i}시`, x, 423, 24, TX, { a: 'center', w: 750 }); } line(g, INK, 90, 400, 860, 400, 3); g.save(); g.beginPath(); g.rect(80, 96, 790 * k, 320); g.clip(); g.lineWidth = 6; g.lineJoin = 'round'; for (const [c, f] of [[INK, (q) => 1 - q ** 2.6], [BLUE, (q) => 0.08 + 0.9 * q ** 2.2]]) { g.strokeStyle = c; g.beginPath(); for (let i = 0; i <= 40; i++) { const q = i / 40; g[i ? 'lineTo' : 'moveTo'](90 + q * 750, 394 - f(q) * 270); } g.stroke(); } g.restore(); txt(g, '집중력', 200, 166, 27, INK, { w: 850 }); txt(g, '점심 생각', 200, 330, 27, BLUE, { w: 850 }); line(g, G2, 652, 240, 652, 400, 2); txt(g, '11시 15분에 교차', 640, 130, 25, INK, { a: 'center', w: 800 }); note(g, '이후의 결재는 메뉴에 대한 것으로 본다.', 468); }, [[250, 126], [652, 238], [826, 160]]],
  ['결재 단계', (g, k) => { const l = ['사장', '사장의 커피 온도', '부장', '담당', '도장 찾기']; l.forEach((s, i) => { const y = 116 + i * 66, a = 62 + i * 60; poly(g, i === 1 ? BLUE : ['#0b0c0e', '', '#4d525b', '#7d838d', '#a6abb4'][i], [360 - a * k, y + 60, 360 + a * k, y + 60, 360 + (a - 55) * k, y, 360 - (a - 55) * k, y]); const inside = i !== 0 && i !== 1; if (inside) txt(g, s, 360, y + 32, 28, '#fff', { a: 'center', w: 850 }); else { line(g, G2, 366 + a - 27, y + 32, 640, y + 32, 2); txt(g, s, 654, y + 32, 29, i ? BLUE : INK, { w: 850 }); } }); arrow(g, G2, 716, 412, 664, 412, 4); txt(g, '가장 오래 걸림', 728, 413, 25, TX, { w: 750 }); }, [[360, 150], [650, 214], [360, 412]]],
  ['상반기 일정', (g, k) => { const x0 = 300, mw = 100; for (let i = 0; i < 6; i++) { fill(g, i % 2 ? '#fff' : '#f3f4f6', x0 + i * mw, 104, mw, 338); txt(g, `${i + 1}월`, x0 + i * mw + mw / 2, 126, 24, TX, { a: 'center', w: 750 }); } [['계획 세우기', 0, 3.4], ['이름 정하기', 1.1, 3.6], ['계획 고치기', 3.2, 2.2], ['실행', 5.72, 0.22], ['보고서 쓰기', 4.6, 1.4]].forEach(([s, a, w], i) => { const y = 176 + i * 58; txt(g, s, 280, y, 27, i === 3 ? BLUE : INK, { a: 'right', w: 800 }); fill(g, i === 3 ? BLUE : '#4d525b', x0 + a * mw, y - 17, w * mw * k, 34); line(g, G1, 48, y + 29, 900, y + 29); }); note(g, '실행은 6월 넷째 주 목요일 오후에 한다.', 476); }, [[470, 176], [880, 350], [820, 408]]],
  ['아이디어의 이동', (g, k) => { [['떠오른 것', 100, 380], ['회의에서 말한 것', 40, 280], ['결재 올린 것', 12, 170], ['실행한 것', 1, 70]].forEach(([s, v, w], i, l) => { const y = 112 + i * 84, n = l[i + 1]?.[2] ?? 40; poly(g, i === 3 ? BLUE : ['#0b0c0e', '#4d525b', '#8d939d'][i], [260 - w / 2 * k, y, 260 + w / 2 * k, y, 260 + n / 2 * k, y + 76, 260 - n / 2 * k, y + 76]); txt(g, s, 500, y + 38, 30, INK, { w: 750 }); txt(g, String(v), 900, y + 38, 46, i === 3 ? BLUE : INK, { a: 'right', w: 900 }); line(g, G3, 500, y + 78, 900, y + 78, 2); }); txt(g, '나머지 99개는 이무기 부장이 보관하고 있다.', 48, 476, 26, INK, { w: 800 }); }, [[260, 150], [880, 150], [880, 402]]],
  ['개선 전과 후', (g, k) => { const desk = (x) => { fill(g, INK, x - 120, 270, 240, 14); fill(g, INK, x - 112, 284, 10, 116); fill(g, INK, x + 102, 284, 10, 116); }; line(g, G1, 480, 110, 480, 430, 2); txt(g, '전', 72, 132, 34, G2, { w: 900 }); txt(g, '후', 510, 132, 34, BLUE, { w: 900 }); thing(g, 'chair', 392, 330, 142); desk(190); thing(g, 'chair', 872 - 172 * k, 330, 142); desk(700); note(g, '통로가 40cm 넓어졌다. 산신령 부장이 만족했다.', 470); }, [[392, 320], [700, 330], [830, 330]]],
  ['커피와 회의 길이', (g, k) => { arrow(g, G2, 90, 404, 900, 404, 4); arrow(g, G2, 90, 404, 90, 104, 4); txt(g, '커피(잔)', 896, 429, 23, TX, { a: 'right', w: 750 }); txt(g, '회의(분)', 108, 118, 23, TX, { w: 750 }); for (let i = 0; i < 26; i++) { const q = (i + 0.5) / 26, x = 130 + q * 640, y = 366 - q * 184 + (unit(i * 9 + 4) - 0.5) * 90; dot(g, G2, x, y, 8 * k); } line(g, INK, 120, 374, 120 + 660 * k, 374 - 194 * k, 4); dot(g, BLUE, 800, 374, 13 * k); txt(g, '사장', 800, 340, 28, BLUE, { a: 'center', w: 900 }); note(g, '한 명을 빼면 커피 한 잔에 회의가 11분 길어진다.', 468); }, [[300, 330], [620, 230], [800, 374]]],
  ['보고 경로', (g, k) => { const l = ['담당', '팀 회의', '부장', '해태 부장', '사장']; line(g, INK, 100, 330, 100 + 760 * k, 330, 8); g.strokeStyle = BLUE; g.lineWidth = 8; g.beginPath(); g.moveTo(100, 330); g.bezierCurveTo(180, 90, 780, 90, 860, 330); if (k > 0.98) g.stroke(); l.forEach((s, i) => { const x = 100 + i * 190; dot(g, INK, x, 330, 17); dot(g, '#fff', x, 330, 9); txt(g, s, x, 372, 26, INK, { a: 'center', w: 800 }); }); fill(g, '#fff', 398, 126, 164, 48); txt(g, '웅남 씨 경유', 480, 150, 27, BLUE, { a: 'center', w: 850 }); txt(g, '사흘', 480, 294, 30, INK, { a: 'center', w: 900 }); txt(g, '4분', 480, 196, 30, BLUE, { a: 'center', w: 900 }); note(g, '규정에는 위쪽 길이 없다.'); }, [[100, 330], [480, 330], [860, 330], [480, 152]]],
  ['사원 의견 조사', (g, k) => { txt(g, '응답 3명, 전원 전략기획실, 여러 개 고를 수 있음', 48, 122, 22, G2, { w: 650 }); [['의자를 넣는다', 3], ['넣는 것을 본 적이 있다', 1], ['자료가 길다', 2], ['질문이 이상하다', 0]].forEach(([s, v], i) => { const y = 176 + i * 70; txt(g, s, 400, y, 28, INK, { a: 'right', w: 750 }); fill(g, G3, 424, y - 21, 400, 42); fill(g, i ? '#5f656f' : BLUE, 424, y - 21, 400 * v / 3 * k, 42); txt(g, `${v}명`, 912, y, 30, INK, { a: 'right', w: 850 }); }); note(g, '넣는다는 응답이 100%로 나타났다.', 474); }, [[600, 176], [880, 176], [560, 316]]],
  ['역할 분담', (g) => { table(g, [72, 380, 660], [['할 일', '하는 사람', '확인하는 사람'], ['의자 넣기', '앉았던 사람', '해태 부장'], ['의자 세기', '해태 부장', '해태 부장'], ['의자 고치기', '나무꾼 부장', '산신령 부장'], ['의자에 앉기', '모두', '선남 부장']], 112, 64); note(g, '앉는 것도 업무에 넣었다.', 468); }, [[110, 208], [700, 272], [420, 400]]],
  ['예상 질문', (g) => { [['그래서 결론이 무엇입니까.', '다음 장에 있습니다.'], ['그러면 앞의 열여덟 장은 무엇입니까.', '과정입니다.'], ['의자는 몇 개입니까.', '세는 중입니다.']].forEach(([q, a], i) => { const y = 136 + i * 118; txt(g, '문', 64, y, 31, G2, { a: 'center', w: 900 }); txt(g, q, 104, y, 31, INK, { w: 750 }); txt(g, '답', 64, y + 48, 31, BLUE, { a: 'center', w: 900 }); txt(g, a, 104, y + 48, 31, BLUE, { w: 850 }); line(g, G1, 48, y + 84, 912, y + 84); }); }, [[260, 136], [260, 184], [240, 420]]],
  [null, (g, k) => { txt(g, '결론', 64, 118, 32, BLUE, { w: 900 }); para(g, '일어나면\n의자를 넣자.', 64, 226, 640, 88, INK, { w: 900, face: 'serif', lh: 1.28 }); thing(g, 'chair', 770, 290, 250); }, [[300, 226], [420, 338], [770, 290]]],
  [null, (g) => { txt(g, '다음 회의 안내', 64, 118, 46, INK, { w: 900, face: 'serif' }); line(g, INK, 64, 162, 896, 162, 3); [['안건', '이 회의에 대한 평가'], ['장소', '회의실 A'], ['시각', '의자가 다 들어간 뒤'], ['준비물', '이 자료 21장']].forEach(([a, b], i) => { const y = 214 + i * 64; txt(g, a, 64, y, 28, G2, { w: 750 }); txt(g, b, 216, y, 34, INK, { w: 800 }); line(g, G1, 64, y + 32, 896, y + 32); }); }, [[400, 214], [320, 342], [380, 406]]],
];
function slides(g, t, c) {
  const n = Math.floor(t / 12000) % DECK.length, age = t % 12000, [title, draw, way] = DECK[n]; fill(g, '#ffffff'); if (title) { txt(g, title, 48, 53, 38, INK, { w: 900, max: 860 }); line(g, INK, 48, 86, W - 48, 86, 2.5); }
  draw(g, ease(age / 1000), c); star(g, INK, 56, 514, 8); txt(g, '전략기획실', 72, 515, 19, G2, { w: 700 }); txt(g, `${n + 1} / ${DECK.length}`, W - 48, 515, 19, G2, { a: 'right', w: 700 });
  // 발표자의 빨간 점. 짚을 곳을 차례로 옮겨 다니고 손이 조금 떨린다
  if (age > 1600 && age < 11200) { const q = (age - 1600) / 9600 * way.length, i = Math.min(way.length - 1, Math.floor(q)), a = way[Math.max(0, i - 1)], b = way[i], m = smooth((q - i) * 3.4), x = a[0] + (b[0] - a[0]) * m + wave(t / 210, 1) * 6 + wave(t / 900, 3) * 13, y = a[1] + (b[1] - a[1]) * m + wave(t / 230, 2) * 5 + wave(t / 800, 4) * 8; dot(g, 'rgba(226,40,34,.22)', x, y, 12); dot(g, '#e22822', x, y, 5.5); }
}

/* ── 규정집: 해태 부장이 책상에 펼쳐 둔 책 ── */
// [조, 항, 제목, 본문, 여백에 적은 말, 그림]
const RULES = [
  [12, 1, '의자', '회의실에서 일어난 사원은 의자를 넣는다. 의자가 스스로 들어간 사례는 없다.', '사례를 찾으면 신고할 것', 'chair'],
  [12, 3, '남의 의자', '남의 의자를 대신 넣은 사원은 그날 하루 모범 사원으로 본다.', '이튿날 자정에 풀린다', 'chair'],
  [24, 2, '우측통행', '복도에서는 우측으로 통행한다. 산신령 부장이 걸레를 든 때에는 벽에 붙어 선다.', '벽도 방금 닦은 경우 제자리에 선다', 'sign'],
  [31, 1, '닫힘 버튼', '엘리베이터 닫힘 버튼은 한 번 누른다. 열 번 눌러도 한 번으로 센다.', '열한 번째부터는 따로 적는다', 'button'],
  [33, 4, '마지막 한 봉', '마지막 믹스커피를 마신 사원은 새 상자를 뜯는다. 본 사람이 없어도 같다.', '이무기 부장이 보았다', 'mix'],
  [41, 2, '보고 시간', '보고는 사장의 커피가 식기 전에 마친다. 식었는지는 사장이 정한다.', '아이스는 해당 없음', 'americano'],
  [45, 1, '파일 이름', '파일 이름에 최종이라는 말은 한 번만 쓴다. 두 번째 최종부터는 사유서를 붙인다.', '사유서에도 최종을 쓰지 않는다', 'doc'],
  [52, 3, '분실물', '분실물은 30일 동안 보관한다. 나무꾼 부장의 분실물은 기한을 두지 않는다.', '보관함이 부족하여 한 칸 늘림', 'umbrella'],
  [58, 2, '방문 목적', '외부 관계인은 방문 목적을 적는다. "형"이라고만 적은 신청서도 접수한다.', '작년 접수 214건', 'pen'],
  [63, 1, '주먹밥의 간', '사내에서 나누는 주먹밥의 소금은 한 꼬집으로 한다. 범의 손은 꼬집의 기준이 될 수 없다.', '산신령 부장의 요청으로 신설', 'saltyrice'],
  [66, 5, '3층의 서랍', '3층의 서랍은 열지 않는다. 이미 연 사원은 조용히 닫는다.', '무엇을 보았는지 묻지 않는다', 'drawer'],
  [70, 2, '전체 답장', '전체 답장은 전체가 알아야 할 때만 쓴다. "네"는 해당하지 않는다.', '"넵"도 같다', 'doc'],
  [74, 1, '화분', '화분에 말을 거는 시간은 업무로 본다. 대답을 기다리는 시간은 휴식으로 본다.', '대답을 들은 경우 74조 2항을 볼 것', 'plant'],
  [78, 3, '휴가 중 연락', '휴가 중인 사원에게는 급한 일만 묻는다. 급한지는 선남 부장이 정한다.', '급하다고 정해진 일은 아직 없다', 'juice'],
  [81, 2, '지운 기록', '지운 기록도 기록으로 본다. 이 조항을 지우면 지운 사람을 적는다.', '현재 세 명', 'folder'],
  [85, 1, '회의를 줄이는 회의', '회의를 줄이기 위한 회의는 한 번만 연다. 결론이 없으면 줄이지 않은 것으로 본다.', '지금까지 줄어든 회의 0건', 'glass'],
  [87, 2, '생일 휴가', '생일을 맞은 사원은 하루를 쉴 수 있다. 출근한 사원은 모든 축하에 답한다.', '저는 출근했습니다', 'cake'],
  [90, 4, '문', '문은 손잡이로 연다. 문짝을 뗀 사원은 뗀 자리에 그대로 단다.', '이 조항이 생긴 날짜는 비공개', 'door'],
  [93, 1, '화이트보드', '지우지 말라고 적힌 그림은 지우지 않는다. 누가 적었는지는 가리지 않는다.', '전체의 9할이 해당', 'marker'],
  [98, 2, '컵라면', '물을 부은 컵라면이 있는 자리에서는 3분 안에 회의를 시작할 수 없다.', '젓가락을 올린 때부터 센다', 'noodle'],
  [101, 3, '우산', '우산은 가져온 사람이 가져간다. 비가 그친 날에도 같다.', '101조 4항: 나무꾼 부장 예외', 'umbrella'],
  [104, 1, '점심 직후의 고갯짓', '점심 직후에 고개를 끄덕인 사원은 안건에 동의한 것으로 보지 않는다.', '두 번 끄덕여도 같다', 'gimbap'],
  [108, 2, '협조 사탕', '협조를 구할 때 막대사탕을 함께 내밀 수 있다. 받은 사원은 끝까지 듣는다.', '크림빵은 두 건까지', 'candy'],
  [113, 5, '안내데스크의 뿔', '종합안내부장의 뿔은 만지지 않는다. 옷걸이로도 쓰지 않는다.', '코트가 걸린 사례 1건', '@deer'],
  [117, 1, '발소리', '심야에는 자기 발소리를 센다. 넷째 발소리부터는 보안실에서 맡는다.', '셋까지는 본인 것', 'torch'],
  [120, 2, '곰 인형', '휴게실 곰 인형은 참석 인원에 넣지 않는다. 의견을 낸 경우는 따로 정한다.', '정하는 중', 'beardoll'],
  [126, 3, '흥얼거림', '크리에이터부장 앞에서 흥얼거린 노래는 녹음에 동의한 것으로 본다.', '음원 정산은 126조 9항', '@bonghwang'],
  [133, 1, '창가 자리', '창가 자리는 먼저 앉은 사원이 쓴다. 가방은 먼저 앉은 것으로 보지 않는다.', '외투도 같다', 'chair'],
  [138, 6, '넥타이', '형의 넥타이는 형이 고른다. 웅남 씨가 고른 것도 형이 고른 것으로 본다.', '사장 직접 서명', 'tie'],
  [412, 1, '그 밖의 일', '이 규정에 없는 일은 해태 부장에게 묻는다. 대답은 다음 개정판에 싣는다.', '개정판 준비 중', 'book'],
];
const HAETAE = ['읽으셨습니까. 다음 쪽입니다.', '방금 웃으신 것은 적지 않겠습니다.', '예외 신청서는 별책에 있습니다.', '모르셨다면 지금 아셨습니다.', '소리 내어 읽으셔도 됩니다.', '제가 쓴 조항입니다. 바꾸지 않습니다.', '밑줄은 연필로 부탁드립니다.', '어긴 분은 여기 안 계시리라 믿습니다.', '반려 사유는 세 가지입니다.', '사진 촬영은 허용합니다.', '책장은 제가 넘기겠습니다.', '의자는 넣고 오셨습니까.'];
const PG = { l: 330, m: 566, r: 934, t: 52, b: 470 };
function desk(g) { // 초록 벽, 책상, 펼친 책의 종이
  const { l, m, r, t, b } = PG; fill(g, '#24352e'); for (let i = 0; i < 6; i++) rrs(g, '#2d4138', 24 + i * 156, 24, 132, 300, 0, 2.5); fill(g, '#5a3f2a', 0, 438, W, 102); fill(g, '#74533a', 0, 438, W, 6); for (let i = 0; i < 14; i++) line(g, '#503724', unit(i * 3) * W, 456 + i * 6, unit(i * 3) * W + 180, 456 + i * 6, 1.5);
  poly(g, 'rgba(0,0,0,.28)', [l - 4, b + 26, r + 14, b + 26, r + 4, b + 4, l + 6, b + 4]); rr(g, '#1d2a4a', l - 14, t - 8, r - l + 28, b - t + 24, 6); for (let i = 5; i >= 0; i--) { fill(g, i % 2 ? '#d9d5ca' : '#efece3', l - 1.5 * i, t + i * 1.6, r - l + 3 * i, b - t); } fill(g, '#f6f4ec', l, t, r - l, b - t);
  for (let i = 0; i < 9; i++) { fill(g, `rgba(80,70,50,${(0.018 * (9 - i)).toFixed(3)})`, m - 4 * i - 4, t, 4, b - t); fill(g, `rgba(80,70,50,${(0.014 * (9 - i)).toFixed(3)})`, m + 4 * i, t, 4, b - t); } line(g, '#a59f8f', m, t, m, b, 1.5);
}
function page(g, c, r, no, r2, no2) { // 펼친 두 쪽의 글. 넘기는 동안에는 왼쪽이 앞 조항 r, 오른쪽이 새 조항 r2
  const { l, m, r: R, t: T, b } = PG, cx = (l + m) / 2, x = m + 34, w = R - x - 34; txt(g, '사장컴퍼니 규정집', cx, T + 26, 19, '#77705f', { a: 'center', w: 700, face: 'serif' }); line(g, '#bdb6a5', l + 28, T + 46, m - 28, T + 46, 1.5);
  txt(g, `제${r[0]}조`, cx, T + 106, 58, INK, { a: 'center', w: 900, face: 'serif', max: m - l - 44 }); txt(g, `${r[1]}항`, cx, T + 164, 38, INK, { a: 'center', w: 900, face: 'serif' }); if (r[5][0] === '@') { face(g, c, r[5].slice(1), cx, T + 272, 64, '#d8d3c4'); arc(g, INK, cx, T + 272, 64, 0, TAU, 2.5); } else thing(g, r[5], cx, T + 270, 138); txt(g, `- ${no} -`, cx, b - 24, 19, '#77705f', { a: 'center', w: 700, face: 'serif' });
  txt(g, r2[2], x, T + 44, 35, INK, { w: 900, face: 'serif', max: w }); line(g, INK, x, T + 74, x + w, T + 74, 2); const n = para(g, r2[3], x, T + 116, even(g, r2[3], w, 30, 750), 30, '#1d1e22', { w: 750, lh: 1.5, lines: 5 }), y = Math.max(T + 306, T + 116 + n * 45 + 14);
  line(g, '#bdb6a5', x, y - 22, x + w, y - 22, 1.5); txt(g, '비고', x, y + 6, 20, RED, { w: 850 }); para(g, r2[4], x + 48, y + 6, even(g, r2[4], w - 48, 21, 700), 21, '#5b5546', { w: 700, lines: 2, lh: 1.4 }); txt(g, `- ${no2 + 1} -`, m + (R - m) / 2, b - 24, 19, '#77705f', { a: 'center', w: 700, face: 'serif' });
  g.save(); g.translate(R - 60, b - 46); g.rotate(-0.13); g.globalAlpha = 0.85; rrs(g, RED, -30, -30, 60, 60, 3, 3.5); txt(g, '시행', 0, 1, 25, RED, { a: 'center', w: 900, face: 'serif' }); g.restore();
}
function rule(g, t, c) {
  const n = Math.floor(t / 30000), age = t % 30000, l = some(RULES, RULES.length, dayOf(t)), at0 = (i) => l[((i % l.length) + l.length) % l.length], no = (r) => Math.min(410, r[0] - r[0] % 2), { m, r: R, t: T, b } = PG; layer(g, 'desk', 1, desk);
  // 넘어가는 동안 오른쪽 책장이 가운데를 지나 왼쪽에 눕는다. 그때까지 왼쪽에는 앞 조항이 남아 있다
  const q = age < 900 ? smooth(age / 900) : 1, r = at0(q < 1 ? n - 1 : n), r2 = at0(n); page(g, c, r, no(r), r2, no(r2));
  if (q < 1) { const cos = Math.cos(q * Math.PI), wide1 = cos > 0 ? R - m : m - PG.l, x = m + cos * wide1, lift = Math.sin(q * Math.PI) * 26; poly(g, 'rgba(60,50,30,.16)', [m, T, x + 20 * Math.sign(cos), T, x + 20 * Math.sign(cos), b, m, b]); poly(g, '#ebe7db', [m, T, x, T - lift, x, b - lift, m, b], 1.5, '#b7b09e'); }
  body(g, c, 'haetae', 162, 100 + Math.sin(t / 1100) * 1.4, 420, 438); fill(g, '#5a3f2a', 0, 438, 316, 102); fill(g, '#74533a', 0, 438, 316, 6);
  const say = HAETAE[hash(n * 7 + 1) % HAETAE.length], sh = wrap(g, say, even(g, say, 262, 23, 700), 23, { w: 700 }); rr(g, '#f4f4f2', 24, 456, 290, 22 + sh.length * 31, 3); poly(g, '#f4f4f2', [150, 458, 178, 458, 164, 444]); sh.forEach((v, i) => txt(g, v, 38, 456 + 27 + i * 31, 23, INK, { w: 700 }));
}

/* ── 사내 홈쇼핑 ── */
// [이름, 파는 간부, 값, 원래 값, 수량, 그림, 간부의 말 셋, 꼬리말 둘]. 값은 도장 개수
const GOODS = [
  ['감춰 둔 소금 통', 'mountain', 3, 5, 24, 'salt', ['범에게는 말하지 말거라.', '어디 두었는지 나도 잊을 뻔했느니라.', '뚜껑은 단단히 닫아 두었다.'], ['2층 탕비실로는 배송되지 않습니다', '찾은 사람이 없어 새것과 같습니다']],
  ['범의 주먹밥 5kg', 'tiger', 2, 4, 40, 'saltyrice', ['이번엔 소금 진짜 조금만 넣었어!', '5kg 맞아! 한 사람 거야!', '식으면 말해! 또 지어 줄게!'], ['소금량은 범의 기준입니다', '물 한 병을 함께 드립니다']],
  ['고친 문짝', 'woodcutter', 6, 8, 9, 'door', ['새것 같지? 세 번 고쳤어.', '손잡이는 서비스야.', '무거우면 내가 들어다 줄게.'], ['문틀은 따로 구해야 합니다', '설치 기사는 나무꾼 부장입니다']],
  ['순찰용 손전등', 'hunter', 4, 5, 30, 'torch', ['밝다.', '떨어뜨려도 된다. 해 봤다.', '4층은 비추지 마.'], ['건전지 두 개가 들어 있습니다', '켜면 보안실에서 압니다']],
  ['분실 우산 모둠', 'deer', 1, 2, 3, 'umbrella', ['세 점 모두 같은 분의 것입니다.', '주인께서 오시면 방송을 멈춥니다.', '손잡이에 이름이 적혀 있습니다.'], ['우산 세 개 구성입니다', '비 오는 날은 반품이 많습니다']],
  ['규정집 축약판', 'haetae', 5, 7, 50, 'book', ['412쪽을 398쪽으로 줄였습니다.', '줄인 14쪽은 별책으로 드립니다.', '반품 사유는 세 가지입니다. 들으시겠습니까.'], ['별책 14쪽을 함께 드립니다', '밑줄은 연필로 부탁드립니다']],
  ['열지 않는 서랍', 'samjogo', 9, 9, 7, 'drawer', ['…….', '열쇠는 없어. 묻지 마.', '소리가 나도 그냥 둬.'], ['열쇠는 들어 있지 않습니다', '사용법 안내가 없습니다']],
  ['방수 서류철', 'imugi', 3, 4, 36, 'folder', ['젖은 손으로 만지셔도 됩니다. 이건 괜찮습니다.', '구매하신 분은 적어 두겠습니다.', '물속에서 사흘 시험했습니다.'], ['지우개로는 지워지지 않습니다', '이름을 정확히 적어 주십시오']],
  ['가끔 나오는 마커', 'bonghwang', 1, 2, 48, 'marker', ['안 나와? 흔들어 봐!', '네 색 중에 세 색은 확실해!', '일단 화이트보드에 그려 보고 말해!'], ['회색은 원래 회색입니다', '흔들면 세 번까지 나옵니다']],
  ['형이 맬 넥타이', 'ungnam', 5, 6, 12, 'tie', ['우리 형 거랑 같은 거야.', '형한테는 내가 골랐다고 해 줘.', '사는 건 되는데 형 앞에서는 매지 마.'], ['사장 착용 사진은 준비 중입니다', '선물 포장을 권합니다']],
  ['십 분 앉는 의자', 'seonnam', 2, 3, 20, 'chair', ['십 분만 앉았다 가. 아무도 안 물어봐.', '일어나고 싶을 때까지가 십 분이야.', '다 쓰면 넣어 줘. 해태 부장이 좋아해.'], ['시계는 들어 있지 않습니다', '바퀴 다섯 개가 다 있습니다']],
  ['회의용 모래시계', 'sajang', 5, 10, 18, 'glass', ['다 떨어지면 끝이야.', '뒤집지 마.', '설명 끝. 다음.'], ['뒤집으면 보증이 끝납니다', '5분짜리입니다']],
  ['옥상 바람 한 병', 'mountain', 1, 3, 60, 'jar', ['새벽에 담은 것이니라.', '창가에서 열거라. 화분이 좋아한다.', '병은 씻어서 돌려주거라.'], ['열고 나서 3초 동안 쓸 수 있습니다', '빈 병은 도장 반 개로 바꿔 드립니다']],
  ['닫힘 버튼 (중고)', 'deer', 2, 4, 6, 'button', ['정상 작동하던 제품입니다.', '누르셔도 닫히는 것은 없습니다.', '하루 1,204회 눌렸습니다. 튼튼합니다.'], ['엘리베이터는 따로 팝니다', '누르는 소리가 좋습니다']],
  ['내일 오는 쌀 40kg', 'tiger', 8, 10, 15, 'sack', ['내일 온대! 어제도 내일이랬어!', '이거면 이틀은 먹어!', '솥은 빌려줄게!'], ['예약 판매 상품입니다', '4인 기준 두 달분, 범 기준 이틀분']],
  ['새벽에 쓴 가사', 'bonghwang', 1, 1, 1, 'doc', ['아침에 읽으면 안 돼. 밤에 읽어!', '후렴만 네 번이야!', '곡은 아직 없어. 네가 불러 줘!'], ['한 장뿐인 원본입니다', '작가가 도로 사 갈 수 있습니다']],
];
const SPAN = 150000; // 한 물건을 파는 시간
function shop(g, t, c) {
  const n = Math.floor(t / SPAN), age = t % SPAN, l = some(GOODS, GOODS.length, dayOf(t) + 5), v = l[n % l.length], [name, who, cost, was, stock0, art, say, tail] = v, left = SPAN - age, sec = Math.ceil(left / 1000), YEL = '#f3c623';
  // 3초마다 몇 개씩 나간다. 끝나기 조금 전에 다 팔린다. 한 개짜리는 마지막까지 남는다
  let sold = 0, all = 0; const now = Math.floor(age / 3000), steps = Math.floor(SPAN * 0.93 / 3000); for (let i = 1; i <= steps; i++) { const w = unit(n * 131 + i) ** 2; all += w; if (i <= now) sold += w; } const rest = stock0 < 2 ? (now >= steps ? 0 : 1) : Math.max(0, Math.round(stock0 * (1 - sold / all))), out = rest === 0;
  fill(g, '#eef0f1'); fill(g, '#dfe2e5', 0, 0, 600, 330); for (let x = 0; x < 600; x += 75) fill(g, '#d5d9dd', x, 0, 2, 330); fill(g, '#c5cad0', 0, 330, 600, 126); fill(g, '#b7bdc4', 0, 330, 600, 5); // 세트 벽과 바닥
  // 돌아가는 진열대. 무늬가 옆으로 흘러 도는 것처럼 보인다
  const px = 418, py = 382; oval(g, 'rgba(0,0,0,.13)', px, py + 40, 160, 22); fill(g, '#8e959d', px - 146, py, 292, 30); oval(g, '#8e959d', px, py + 30, 146, 25); for (let i = 0; i < 12; i++) { const a = t / 2600 + i * TAU / 12, s = Math.sin(a); if (s > 0) { const x = px + Math.cos(a) * 146, y = py + s * 25; line(g, '#6f767e', x, y + 2, x, y + 28, 2.4); } } oval(g, '#fbfbfa', px, py, 146, 25, 0, 2, '#8e959d');
  const bob = Math.sin(t / 1300) * 0.03; g.save(); g.translate(px, py - 108); g.rotate(bob); thing(g, art, 0, 0, 226); g.restore(); if (was > cost) { g.save(); g.translate(538, 142); g.rotate(0.12); dot(g, RED, 0, 0, 47); txt(g, '도장', 0, -15, 21, '#fff', { a: 'center', w: 800 }); txt(g, `${was - cost}개 할인`, 0, 13, 25, '#fff', { a: 'center', w: 900, max: 78 }); g.restore(); }
  body(g, c, who, 150, 118 + Math.sin(t / 700) * 1.8, 430, 456);
  star(g, INK, 46, 42, 13); txt(g, '사내 홈쇼핑', 68, 43, 34, INK, { w: 900, face: 'serif' }); const nx = l[(n + 1) % l.length][0]; txt(g, `다음 방송: ${nx}`, 580, 45, 20, '#4b5159', { a: 'right', w: 700, max: 290 });
  // 오른쪽 노란 판
  const X = 624, R = 930; fill(g, YEL, 600, 0, 360, 456); const nm = even(g, name, R - X, 40, 900), nl = para(g, name, X, 48, nm, 40, INK, { w: 900, lines: 2, lh: 1.16 }), by = nl > 1 ? 0 : -22; line(g, INK, X, 126 + by, R, 126 + by, 3);
  if (was > cost) { const s = `도장 ${was}개`, w = txt(g, s, X, 157 + by, 27, '#5c4a08', { w: 700 }); line(g, RED, X - 4, 158 + by, X + w + 4, 158 + by, 2.6); } else txt(g, '할인하지 않음', X, 156 + by, 25, '#5c4a08', { w: 700 }); const cw = txt(g, '도장', X, 222 + by, 40, INK, { w: 900 }), nw = txt(g, String(cost), X + cw + 14, 217 + by, 80, INK, { w: 900 }); txt(g, '개', X + cw + nw + 22, 222 + by, 40, INK, { w: 900 });
  fill(g, INK, X, 262, R - X, 78); txt(g, '남은 시간', X + 16, 301, 23, '#cfd2d8', { w: 700 }); txt(g, `${Math.floor(sec / 60)}:${p2(sec % 60)}`, R - 16, 301, 54, sec <= 30 && t % 1000 < 500 ? RED : '#fff', { a: 'right', w: 850 });
  txt(g, '남은 수량', X, 372, 23, INK, { w: 800 }); txt(g, out ? '매진' : `${rest}개`, R, 371, 36, out || rest <= Math.max(1, stock0 * 0.2) ? '#b3231b' : INK, { a: 'right', w: 900 }); fill(g, '#d3a90f', X, 402, R - X, 22); fill(g, INK, X, 402, (R - X) * rest / stock0, 22);
  if (out) { g.save(); g.translate(px, 268); g.rotate(-0.16); rr(g, 'rgba(255,255,255,.9)', -112, -46, 224, 92, 6); rrs(g, RED, -106, -40, 212, 80, 4, 5); txt(g, '매진', 0, 2, 56, RED, { a: 'center', w: 900 }); g.restore(); }
  // 자막: 7초마다 간부의 말과 꼬리말이 번갈아 나온다
  const q = Math.floor(age / 7000), line1 = out ? '성원에 감사드립니다. 다음 방송까지 기다려 주십시오' : q % 3 === 2 ? tail[Math.floor(q / 3) % 2] : say[(q - Math.floor(q / 3)) % 3]; fill(g, INK, 0, 456, W, 84); if (!out && q % 3 !== 2) { txt(g, NPC[who].name, 32, 499, 28, YEL, { w: 850 }); const w = wide(g, NPC[who].name, 28, 850); txt(g, `"${line1}"`, 52 + w, 499, 34, PAPER, { w: 800, max: W - 84 - w }); } else txt(g, line1, 32, 499, 34, PAPER, { w: 800, max: W - 64 });
}

/* ── 업데이트 중 ── */
const TASKS = ['의자 바퀴 방향 맞추기', '회의록에서 "네" 합치기', '엘리베이터 문 닫는 순서 외우기', '소금 통 위치 숨기기', '옥상 바람 압축 풀기', '반려 사유 세 가지 불러오기', '복도 오른쪽 확인', '곰 인형 권한 확인', '4층 건너뛰기', '커피 식는 속도 계산', '최종 파일과 진짜 최종 파일 비교', '규정집 412쪽 넘기기', '3층 서랍 열지 않기', '점심 메뉴 미리 읽기', '분실 우산 주인 찾기', '화분에 물 준 사원 적기', '복합기 달래기', '이무기 부장 승인 기다리기', '업데이트의 업데이트 받기', '진행률 계산 방법 고치기', '남은 시간 어림하기', '방금 지운 파일 다시 찾기', '야근 모드 끄는 법 찾기', '로비 바닥에 광택 넣기', '형 위치 찾기', '사원증 사진 눈 뜨게 하기', '문짝 다시 달기', '마지막 하나 확인', '마지막 하나 다시 확인'];
// 되돌아가는 모양 넷. [초, %] 사이를 잇는다. 99에서 오래 머문다
const FLOW = [[[0, 0], [9, 38], [22, 74], [34, 99], [92, 99], [94, 61], [112, 99], [168, 99], [171, 12], [180, 12]], [[0, 3], [14, 52], [18, 52], [30, 99], [70, 99], [72, 98], [88, 99], [130, 99], [133, 40], [150, 99], [180, 99]], [[0, 7], [20, 45], [40, 91], [46, 99], [120, 99], [121, 100], [124, 100], [126, 1], [150, 58], [180, 80]], [[0, 80], [12, 99], [84, 99], [87, 77], [104, 99], [140, 99], [142, 99], [160, 99], [163, 23], [180, 31]]];
function update(g, t) {
  const cyc = Math.floor(t / 180000), s = (t % 180000) / 1000, l = FLOW[hash(cyc) % 4], j = Math.max(0, l.findIndex(([a], i) => a <= s && (l[i + 1]?.[0] ?? 999) > s)), [a, u] = l[j], [b, w] = l[j + 1] || [a + 1, u], v = u + (w - u) * clamp((s - a) / (b - a), 0, 1), now = Math.floor(v), back = w < u, wait = u === w && u >= 98, X = 96, R = W - 96; fill(g, '#060708');
  star(g, PAPER, X + 13, 92, 15, Math.floor(t / 1000) * Math.PI / 4 + ease((t % 1000) / 500) * Math.PI / 4); txt(g, '업데이트 중', X + 44, 93, 32, PAPER, { w: 700 }); txt(g, `${Math.floor(dayOf(t) / 7) - 2900}.${dayOf(t) % 7}판`, R, 93, 22, '#70747d', { a: 'right', w: 600 });
  const nw = txt(g, String(now), X - 6, 214, 168, PAPER, { w: 600 }); txt(g, '%', X + nw + 8, 240, 72, '#8b8e96', { w: 600 });
  const say = now >= 100 ? '끝났습니다. 확인하는 중입니다' : back ? '처음부터 다시 세는 중입니다' : wait ? ['거의 다 됐습니다', '정말 거의 다 됐습니다', '방금 거의 다 됐습니다'][Math.floor((s - a) / 14) % 3] : `남은 시간 약 ${[3, 4, 3, 5, 2, 41][hash(cyc * 9 + Math.floor(s / 9)) % 6]}분`; txt(g, say, R, 240, 26, '#c9ccd3', { a: 'right', w: 600 });
  fill(g, '#26292f', X, 312, R - X, 4); fill(g, PAPER, X, 311, (R - X) * v / 100, 6);
  // 지금 하는 일과 방금 끝난 일. 한 가지가 5초 걸린다
  const n = Math.floor(t / 5000), f = (t % 5000) / 5000, jobs = some(TASKS, TASKS.length, Math.floor(n / TASKS.length)), prev = some(TASKS, TASKS.length, Math.floor(n / TASKS.length) - 1), job = (i) => { const q = i % TASKS.length; return Math.floor(i / TASKS.length) === Math.floor(n / TASKS.length) ? jobs[q] : prev[q]; }, up = ease(f * 6);
  g.save(); g.beginPath(); g.rect(X, 336, R - X, 118); g.clip(); for (let i = 0; i < 4; i++) { const y = 358 + (i - 1 + up) * 37, col = i ? ['', '#858992', '#646973', '#646973'][i] : PAPER; txt(g, job(n - i), X, y, 25, col, { w: i ? 500 : 700, max: 600 }); txt(g, i ? ['완료', '건너뜀', '완료', '나중에'][hash(n - i) % 4] : '하는 중', R, y, 22, i ? col : '#c9ccd3', { a: 'right', w: 600 }); } g.restore();
  line(g, '#26292f', X, 466, R, 466, 1.5); txt(g, '화면을 끄지 마십시오.', X, 494, 25, PAPER, { w: 700 }); txt(g, '끄면 처음부터 다시 합니다.', R, 494, 22, '#8b8e96', { a: 'right', w: 600 });
}

export default {
  news: { fps: 12, draw: news }, menu: { fps: 6, draw: menu }, weather: { fps: 8, draw: forecast }, fortune: { fps: 8, draw: fortune }, stock: { fps: 6, draw: stock },
  slides: { fps: 10, draw: slides }, rule: { fps: 10, draw: rule }, shop: { fps: 8, draw: shop }, update: { fps: 8, draw: update },
};
