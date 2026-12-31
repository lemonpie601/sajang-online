// 벽 화면의 회사 소식과 사원 채널. 게임이 실제로 아는 것(접속한 사원, 올린 사진, 게시판 글, 방송 시각)으로 그린다.
// 채널마다 다른 물건으로 보이게 짠다: 전광판, 잡지 표지, 체조 방송, 서류철, 코르크판, 역의 시각표, 벽걸이 달력.
import { W, H, INK, PAPER, SILVER, SOFT, HAIR, RED, AMBER, CORAL, fill, rr, rrs, line, dot, txt, wide, wrap, para, star, pic, dayOf, unit, ease } from './kit.js';
import { TV, TVS } from './core.js';
import { DEPTS, ALL_FLOORS, OPEN_FLOORS, hash } from '../shared.js';
import { NPCS, DUTY } from '../npc.js';
import { NOTICES } from '../notices.js';
import { BROADCASTS, period } from '../pa.js';
import { daysJobs } from '../jobs.js';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const kept = {}; // 바뀌지 않는 바탕. 글자는 넣지 않는다(글꼴이 늦게 오면 엉뚱한 글꼴로 굳는다)
const once = (k, w, h, paint) => { if (!kept[k]) { kept[k] = mk(w, h); paint(kept[k].getContext('2d')); } return kept[k]; };
const deptOf = (p) => DEPTS[p?.dept] || '', DAYS = '일월화수목금토', mon = (k) => +k.md.slice(0, 2), date = (k) => +k.md.slice(3), size = (i) => [i.naturalWidth || i.width, i.naturalHeight || i.height];
const ago = (t, at) => { const m = Math.floor((t - at) / 60e3); return !at || m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : `${Math.floor(m / 1440)}일 전`; };
// n 번째에 나올 것. 한 바퀴를 다 돌 때까지 같은 것이 두 번 나오지 않는다. step 은 목록 길이와 서로소
const turnOf = (list, n, step) => list[(((n % list.length) * step + hash(Math.floor(n / list.length) + 41)) % list.length)];
const sinceKey = (id) => { let h = 7; for (const ch of String(id)) h = hash(h * 31 + ch.codePointAt(0)); return h; };

/* 사원 그림 */
// (x, y)는 발밑의 가운데, h 는 그림의 키. dy 뜬 높이, a 기울기, sx sy 늘이기
function stand(g, img, x, y, h, { dy = 0, a = 0, sx = 1, sy = 1 } = {}) { const [iw, ih] = size(img); if (!iw || !ih) return; const q = Math.min(h / ih, h / iw); g.save(); g.translate(x, y - dy); if (a) g.rotate(a); g.scale(sx, sy); g.drawImage(img, -iw * q / 2, -ih * q, iw * q, ih * q); g.restore(); }
// 그림이 아직 없을 때의 사람 모양
function shade(g, col, x, y, h) { g.fillStyle = col; g.beginPath(); g.arc(x, y - h * 0.72, h * 0.18, 0, Math.PI * 2); g.fill(); g.beginPath(); g.roundRect(x - h * 0.2, y - h * 0.51, h * 0.4, h * 0.51, [h * 0.17, h * 0.17, 0, 0]); g.fill(); }

/* ---------- 사원 사진 ---------- */
const backs = new WeakMap(); // 사진 → 흐린 바탕. 사진이 버려지면 함께 사라진다
function backOf(img) {
  let c = backs.get(img); if (c) return c; let a = mk(32, 18), q = a.getContext('2d'); q.imageSmoothingQuality = 'high'; pic(q, img, 0, 0, 32, 18, 'cover');
  for (const [w, h] of [[96, 54], [240, 135]]) { c = mk(w, h); q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(a, 0, 0, w, h); a = c; } fill(q, 'rgba(8,9,11,.62)', 0, 0, 240, 135); backs.set(img, c); return c;
}
const photos = { fps: 8, draw(g, t, c) {
  const p = c.photo; if (!p) return emptyFrame(g); const [iw, ih] = p.img ? size(p.img) : [p.w || 4, p.h || 3], slim = iw / ih < 0.68, age = Math.max(0, p.age || 0);
  fill(g, INK); if (p.img) g.drawImage(backOf(p.img), 0, 0, W, H);
  // 옆이 넓게 남는 세로 사진은 화면 높이를 다 쓰고, 아니면 이름 줄 위에 놓는다. 이름이 사진을 가리지 않는다
  const [y, h] = slim ? [18, 504] : [22, 430], k = Math.min((W - 64) / iw, h / ih), w1 = iw * k, h1 = ih * k, x1 = (W - w1) / 2, e = ease(age / 600), y1 = y + (h - h1) / 2 + (1 - e) * 20;
  g.globalAlpha = e; fill(g, 'rgba(0,0,0,.35)', x1 + 5, y1 + 7, w1, h1); if (p.img) g.drawImage(p.img, x1, y1, w1, h1); else { fill(g, '#17191d', x1, y1, w1, h1); star(g, HAIR, W / 2, y1 + h1 / 2, 34); } g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; g.strokeRect(x1 - 0.5, y1 - 0.5, w1 + 1, h1 + 1);
  const side = Math.min(300, x1 - 60), note = [p.dept in DEPTS ? DEPTS[p.dept] : p.dept, ago(t, p.at)].filter(Boolean); if (slim) { txt(g, p.name, 36, 446, 34, '#fff', { w: 800, max: side }); note.forEach((s, i) => txt(g, s, 36, 484 + i * 27, 21, SILVER, { w: 600, max: side })); } else { const w = txt(g, p.name, 36, 498, 34, '#fff', { w: 800, max: 360 }); txt(g, note.join(', '), 52 + w, 500, 21, SILVER, { w: 600 }); } g.globalAlpha = 1;
  if (p.n > 1) { let x = W - 36; for (let i = p.n - 1; i >= 0; i--) if (i === p.i) { rr(g, 'rgba(255,255,255,.28)', x - 40, 495, 40, 8, 4); rr(g, '#fff', x - 40, 495, Math.max(8, 40 * Math.min(1, age / TV.each)), 8, 4); x -= 51; } else { dot(g, 'rgba(255,255,255,.42)', x - 4, 499, 4); x -= 19; } }
} };
function emptyFrame(g) {
  fill(g, '#cfccc3'); fill(g, '#bdb9ae', 0, 496, W, 44); fill(g, '#a9a498', 0, 494, W, 3); const x = 218, y = 62, w = 524, h = 356; g.strokeStyle = '#8a867b'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 130, y); g.lineTo(W / 2, 20); g.lineTo(x + w - 130, y); g.stroke(); dot(g, '#5b584f', W / 2, 20, 6);
  fill(g, 'rgba(60,54,40,.22)', x + 9, y + 12, w, h); fill(g, '#1c1b1a', x, y, w, h); g.strokeStyle = '#4a4743'; g.lineWidth = 1.5; for (const [a, b, p, q] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]]) { g.beginPath(); g.moveTo(x + a, y + b); g.lineTo(x + a + p * 24, y + b + q * 24); g.stroke(); } g.strokeRect(x + 6, y + 6, w - 12, h - 12);
  fill(g, '#f7f5ef', x + 24, y + 24, w - 48, h - 48); g.strokeStyle = '#d3cec1'; g.strokeRect(x + 58, y + 58, w - 116, h - 116); star(g, '#c9c4b6', W / 2, y + 122, 26); txt(g, '아직 올라온 사진이 없어요.', W / 2, y + 192, 30, '#2a2926', { a: 'center', w: 800, max: 390 }); txt(g, '리모컨에서 첫 사진을 올려 보세요.', W / 2, y + 236, 23, '#6b675d', { a: 'center', w: 600, max: 390 });
  fill(g, 'rgba(60,54,40,.2)', 393, 445, 180, 36); fill(g, '#f7f5ef', 390, 441, 180, 36); txt(g, '작가 모집 중', W / 2, 460, 20, '#2a2926', { a: 'center', w: 700 });
}

/* ---------- 전광판 ---------- */
const PITCH = 7, COLS = 128, ROWS = 54, TALL = 34, strips = new Map(); // 점 사이, 가로세로 점의 수, 글 띠의 높이(점)
const DIGIT = { 0: 'ehjlphe', 1: '4c4444e', 2: 'eh1248v', 3: 'v2421he', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe', 7: 'v124888', 8: 'ehhehhe', 9: 'ehhf12c', ':': '0440440', '-': '000v000' }; // 5×7 점 글자. 한 줄이 32진수 한 자리
const SLOGANS = ['오늘도 정상적으로 운영 중입니다', '보고할 사항 없음', '직원이 먼저입니다', '회의는 짧게, 점심은 길게', '복도에서는 우측통행', '결재는 내일도 됩니다', '화분에 물은 주셨습니까', '의자는 넣고 나와 주십시오', '커피 식기 전에 돌아오겠습니다', '빈방의 불은 꺼 주십시오', '4층은 안 됩니다', '스테이플러 심은 총무함에 있습니다', '웃으면서 반려합니다', '문은 살살 닫아 주십시오', '오늘 할 일은 오늘 정하겠습니다', '엘리베이터는 내리신 다음에 타 주십시오'];
// 글을 작은 그림판에 그려 켜진 점만 남긴 띠. 한 점이 그림 한 점이라 메모리가 작고, 화면에는 키워서 구멍 뚫린 판을 덮는다
function stripOf(text) {
  const key = `${document.fonts?.status}|${text}`; let c = strips.get(key); if (c) return c; const px = 30, m = mk(8, 8).getContext('2d'), w = Math.min(4000, Math.ceil(wide(m, text, px, 600)) + 2); c = mk(w, TALL); const q = c.getContext('2d', { willReadFrequently: true }); txt(q, text, 1, TALL / 2 + 1, px, '#fff', { w: 600, max: w - 2 });
  const d = q.getImageData(0, 0, w, TALL), v = d.data; for (let i = 0; i < v.length; i += 4) { const on = v[i + 3] > 128; v[i] = 255; v[i + 1] = 158; v[i + 2] = 38; v[i + 3] = on ? 255 : 0; } q.putImageData(d, 0, 0); if (strips.size > 7) strips.delete(strips.keys().next().value); strips.set(key, c); return c;
}
const led = { fps: 12, draw(g, t, c) {
  const X = 32, Y = 34, bw = COLS * PITCH, bh = ROWS * PITCH, m = c.led?.m ? c.led : null, n = Math.floor(t / 60e3), text = m ? m.m : [0, 1, 2].map((i) => turnOf(SLOGANS, n * 3 + i, 7)).join('  ★  ');
  fill(g, '#2a2c31'); fill(g, '#3b3e45', 0, 0, W, 4); fill(g, '#141518', X - 10, Y - 10, bw + 20, bh + 20); fill(g, '#241604', X, Y, bw, bh);
  // 진짜 전광판처럼 점 한 칸씩 옮긴다. 1초에 24칸
  const s = stripOf(text), gap = m ? 40 : 64, all = s.width + gap, off = Math.floor(t / 1000 * 12) * 2 % all, top = 15; g.save(); g.beginPath(); g.rect(X, Y, bw, bh); g.clip(); g.imageSmoothingEnabled = false;
  for (let x = -off; x < COLS; x += all) { const a = Math.max(0, -x), w = Math.min(s.width - a, COLS - Math.max(0, x)); if (w > 0) g.drawImage(s, a, 0, w, TALL, X + Math.max(0, x) * PITCH, Y + top * PITCH, w * PITCH, TALL * PITCH); }
  const put = (str, x, col) => { g.fillStyle = col; for (const ch of str) { const r = DIGIT[ch]; for (let y = 0; y < 7; y++) { const v = parseInt(r[y], 32); for (let i = 0; i < 5; i++) if (v >> (4 - i) & 1) g.fillRect(X + (x + i) * PITCH, Y + (3 + y) * PITCH, PITCH, PITCH); } x += 6; } }, two = (v) => String(v).padStart(2, '0');
  put(c.k.md, 3, '#ff9e26'); put(`${two(c.k.h)}:${two(c.k.m)}:${two(c.k.s)}`, COLS - 50, '#ff4a2e'); g.restore();
  g.drawImage(once('dots', bw, bh, (q) => { fill(q, '#060504', 0, 0, bw, bh); q.globalCompositeOperation = 'destination-out'; q.beginPath(); for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const a = (x + 0.5) * PITCH, b = (y + 0.5) * PITCH; q.moveTo(a + 2.95, b); q.arc(a, b, 2.95, 0, Math.PI * 2); } q.fill(); }), X, Y);
  for (const [x, y] of [[14, 14], [W - 14, 14], [14, H - 14], [W - 14, H - 14]]) { dot(g, '#565a62', x, y, 5); line(g, '#24262a', x - 3, y - 3, x + 3, y + 3, 1.5); }
  const y = 484; txt(g, m ? '이 말을 올린 사원' : '사장컴퍼니', 40, y, 22, m ? '#9b9ea6' : SILVER, m ? { w: 600 } : { w: 900, face: 'serif' }); if (m) txt(g, m.name, 226, y, 30, '#fff', { w: 800, max: 330 }); txt(g, m ? '한마디 전광판' : '리모컨에서 한마디를 올릴 수 있어요', W - 40, y, 20, '#9b9ea6', { a: 'right', w: 600 });
} };

/* ---------- 이 순간의 사원 ---------- */
const AWARDS = [['오늘의 수분 섭취상', '오늘 물을 가장 많이 마신 것 같습니다.'], ['복도 우측통행상', '해태 부장이 말없이 고개를 끄덕였습니다.'], ['문 조용히 닫기상', '닫힌 줄도 몰랐습니다.'], ['엘리베이터 양보상', '다음 걸 타겠다고 먼저 말할 것 같습니다.'], ['화분이 따르는 사원상', '지나가면 잎이 그쪽으로 기웁니다.'], ['서류 모서리 맞춤상', '스테이플러 심이 늘 45도입니다.'], ['인사 성공률 1위상', '눈이 마주치면 열에 열은 인사합니다.'], ['회의실 의자 제자리상', '다음 회의가 1분 빨리 시작됐습니다.'], ['종이컵 아껴 쓰기상', '아침에 쓰던 컵을 아직 들고 있습니다.'], ['빌린 볼펜 반납상', '볼펜이 주인에게 돌아갔습니다. 3년 만입니다.'], ['점심 메뉴 결정상', '3초 만에 골랐고 모두 따라갔습니다.'], ['발소리 단정상', '사냥꾼 실장이 돌아보지 않았습니다.'], ['빈방 소등상', '전기 계량기가 한 칸 쉬었습니다.'], ['믹스커피 황금비율상', '봉지로 젓지 않았습니다.'], ['창가 자리 관리상', '해가 드는 시각을 분 단위로 압니다.'], ['회의 일찍 끝내기상', '"이상입니다"를 제때 말했습니다.'], ['복사기와 화해한 사원상', '오늘은 용지가 한 번도 안 걸렸습니다.'], ['우산 하나 더 챙김상', '비는 안 왔지만 다들 든든했습니다.'], ['파일 이름 정리상', '제목에 "최종"이 한 번만 나옵니다.'],
  ['분리수거 모범상', '나무꾼 부장이 병 라벨을 보고 감탄했습니다.'], ['계단 이용상', '두 층쯤은 걸어서 갈 것 같습니다.'], ['사원증 앞면상', '사원증이 언제나 앞을 보고 있습니다.'], ['과자 봉지 넓게 뜯기상', '옆자리까지 손이 닿았습니다.'], ['책 제자리상', '이무기 부장이 대출 장부를 덮었습니다.'], ['택배 대신 받아 주기상', '받는 사람 이름을 한 번에 읽었습니다.'], ['휴지심 교체상', '아무도 못 봤지만 회사는 압니다.'], ['스트레칭 시범상', '옆자리 세 명이 따라 했습니다.'], ['옥상 바람 감상상', '5분 서 있다가 제시간에 내려왔습니다.'], ['이면지 활용상', '뒷면에도 빈틈이 없습니다.'], ['조용한 자판상', '타자 소리가 빗소리 같았습니다.'], ['길 안내상', '탕비실까지 같이 걸어가 주었습니다.'], ['칭찬 먼저 하기상', '오늘만 세 번 들렸습니다.'], ['사원증 한 번에 찍기상', '정문이 망설이지 않고 열렸습니다.'], ['주먹밥 시식상', '범이 하나 더 쥐여 주었습니다.'], ['깨끗한 난간상', '산신령 부장이 두 번 확인했습니다.'], ['안내데스크 단골상', '사슴 부장이 이름을 외웠습니다.'], ['휴가 계획상', '선남 부장이 바로 올려 주기로 했습니다.'], ['콧노래 음정상', '봉황 부장이 녹음하고 싶어 합니다.'], ['서랍 정리상', '삼족오 부장이 열어 보지 않았습니다.'], ['결재판 살살 놓기상', '책상에 닿는 소리가 안 났습니다.']];
const COVERS = [['#a23a2a', '#fff', '#f1c9bf'], ['#28493d', '#fff', '#bcd2c7'], ['#dca93a', INK, '#5b430f'], ['#22374f', '#fff', '#b9c8da'], ['#dcd8cd', INK, '#5c594f']];
const TEASERS = ['특집, 스테이플러 심은 어디로 가나', '독점, 4층 앞까지 다녀온 사원', '부록, 접으면 결재판이 되는 표지', '기획, 탕비실 숟가락의 행방', '연재, 산신령의 난간 닦기 9회', '비교, 1층 커피와 2층 커피', '취재, 복사기가 쉬는 시간', '상담, 회의가 길어질 때', '화보, 옥상정원의 오후', '실험, 의자 바퀴는 몇 개가 굴러야 하나', '지도, 콘센트가 있는 자리', '낱말풀이, "검토해 보겠습니다"'];
function chair(g, x, y, s, col, back) { g.save(); g.translate(x, y); g.scale(s, s); rr(g, back, -62, -250, 124, 128, 20); rr(g, col, -52, -240, 104, 108, 14); fill(g, back, -7, -126, 14, 30); rr(g, back, -84, -102, 168, 30, 14); rr(g, col, -78, -108, 156, 22, 11); for (const q of [-1, 1]) { fill(g, back, q * 84 - 5, -164, 10, 70); rr(g, back, q * 84 - 20, -174, 40, 14, 7); } fill(g, back, -6, -74, 12, 44); g.strokeStyle = back; g.lineWidth = 11; g.lineCap = 'round'; for (const q of [-66, -24, 24, 66]) { g.beginPath(); g.moveTo(0, -34); g.lineTo(q, -14); g.stroke(); dot(g, back, q, -7, 9); } g.restore(); g.lineCap = 'butt'; }
const best = { fps: 8, draw(g, t, c) {
  const n = Math.floor(t / 60e3), [bg, ink, soft] = COVERS[(n + hash(Math.floor(n / 5))) % 5], age = t % 60e3, f = age % 1200 / 1200, k = c.k;
  // 사원이 들고 나도 되도록 같은 얼굴이 1분을 채우게, 번호마다 점수를 매겨 가장 높은 사원을 고른다
  let who = null, top = -1; for (const p of c.people) { const v = hash(sinceKey(p.id) + n * 977); if (v > top) { top = v; who = p; } }
  fill(g, bg); txt(g, '이 순간의 사원', W / 2, 84, 150, ink, { a: 'center', w: 900, face: 'serif', max: 890 }); line(g, soft, 36, 160, W - 36, 160, 1.5); txt(g, `${k.y}년 ${mon(k)}월 ${date(k)}일 ${k.h}시 ${k.m}분호, 1분마다 발행`, 36, 182, 20, soft, { w: 700, max: 430 });
  const X = 632; if (who) {
    const [award, why] = turnOf(AWARDS, n, 11), beat = Math.floor(age / 1200) % 6, st = ['joy', 'joy', 'idle', 'cheer', 'idle', 'idle'][beat], img = c.figure?.(who.id, st) || c.figure?.(who.id, 'idle'), up = (1 - ease(age / 700)) * 90, hop = st === 'idle' ? 0 : Math.abs(Math.sin(f * Math.PI * 2)) * 12;
    if (img) stand(g, img, X, 540 + up, 456, { dy: hop }); else shade(g, soft, X, 540 + up, 360);
    const px = wide(g, award, 60, 900, 'serif') > 420 ? 54 : 60, l = wrap(g, award, 420, px, { w: 900, face: 'serif', lines: 2 }); l.forEach((s, i) => txt(g, s, 36, 238 + i * 62, px, ink, { w: 900, face: 'serif' })); para(g, why, 36, 232 + l.length * 62, 400, 26, ink, { w: 600, lines: 2, lh: 1.4 });
    txt(g, who.name, 36, 458, 50, ink, { w: 900, max: 420 }); txt(g, `${deptOf(who)} ${who.gen || ''}`, 36, 504, 24, soft, { w: 700, max: 420 });
  } else { chair(g, X, 520, 1.25, soft, ink); para(g, '표지 모델을 찾습니다', 36, 250, 380, 54, ink, { w: 900, face: 'serif', lines: 2, lh: 1.2 }); para(g, '지금은 의자만 출근했습니다. 앉으시면 1분 안에 표지가 나옵니다.', 36, 386, 390, 26, ink, { w: 600, lines: 3 }); }
  para(g, turnOf(TEASERS, n, 5), 812, 236, 118, 22, ink, { w: 800, lines: 5, lh: 1.35 });
  rr(g, '#fff', 812, 438, 116, 72, 0); let x = 822; for (let i = 0; x < 916; i++) { const w = 1.5 + hash(n * 61 + i) % 4; if (i % 2 === 0) fill(g, INK, x, 446, Math.min(w, 918 - x), 34); x += w; } txt(g, '믹스커피 1봉', 870, 495, 19, INK, { a: 'center', w: 700, max: 100 }); fill(g, ink, 0, H - 6, W * age / 60e3, 6);
} };

/* ---------- 사원 체조 ---------- */
// [이름, 말해 주는 요령, 움직임]
const MOVES = [['결재판 들기', '두 팔을 머리 위로. 도장 칸이 위로 갑니다.', 'up'], ['서류 털기', '손목에 힘을 빼고 먼지만 텁니다.', 'shake'], ['의자 밀어 넣기', '한 걸음 옆으로. 소리는 안 나게.', 'side'], ['복도 우측통행', '오른쪽으로 붙었다가 제자리로.', 'right'], ['엘리베이터 기다리기', '제자리에서 발꿈치만 듭니다.', 'heel'], ['스테이플러 누르기', '무릎을 굽혀 지그시 누릅니다.', 'press'], ['모니터에서 멀어지기', '등을 펴고 조금만 더 멀어집니다.', 'lean'], ['전화 돌려 주기', '담당자 쪽으로 몸을 기울입니다.', 'tilt'], ['화분에 물 주기', '기울였다가 넘치기 전에 멈춥니다.', 'lean'], ['머그컵 헹구기', '어깨로 작은 원을 그립니다.', 'shake'], ['제자리 출근', '정문을 지난 사람처럼 걷습니다.', 'march'], ['도장 찍기', '쿵 하고 번지지 않게 딛습니다.', 'press'], ['창문 열기', '팔을 크게 벌리고 숨을 쉽니다.', 'up'], ['명함 건네기', '허리를 굽히고 두 손으로.', 'bow'], ['회의 끝난 기분', '아무렇게나 움직여도 됩니다.', 'dance'], ['퇴근하는 척하기', '돌아섰다가 다시 자리로.', 'back'], ['서랍 닫기', '허리로 살짝 밉니다. 왼쪽, 오른쪽.', 'tilt'], ['택배 상자 들기', '무릎부터 굽히고 천천히 듭니다.', 'press'], ['옆자리와 박수', '손뼉은 크게, 말은 작게.', 'clap'], ['오늘도 수고했어요', '만세. 옆 사람도 봐 주세요.', 'up']];
const COUNT = ['하나', '둘', '셋', '넷'], BEAT = 600, S1 = Math.sin;
// 박자 q(0~3)와 그 안의 흐름 f(0~1)로 정하는 자세: [동작 그림, { 옆으로, 위로, 기울기, 늘이기 }]
const POSE = {
  up: (q, p) => [q % 2 ? 'idle' : 'cheer', { dy: q % 2 ? 0 : p * 26 }], shake: (q, p, f) => [q % 2 ? 'joy' : 'dance', { a: S1(f * Math.PI * 4) * 0.05, dy: p * 6 }], side: (q, p, f) => { const l = [0, 1, 0, -1], a = l[q], b = l[(q + 1) % 4]; return [q % 2 ? 'joy' : 'idle', { dx: (a + (b - a) * ease(f * 1.6)) * 30, dy: p * 14 }]; },
  right: (q, p, f) => { const l = [0, 0.5, 1, 1], a = l[q], b = [0.5, 1, 1, 0][q]; return [q % 2 ? 'walk2' : 'walk1', { dx: (a + (b - a) * f) * 44 - 22, dy: p * 6 }]; }, heel: (q, p) => ['idle', { dy: p * 12, sy: 1 + p * 0.02 }], press: (q, p) => [q === 3 ? 'joy' : 'idle', { sy: 1 - p * 0.13, sx: 1 + p * 0.06 }], lean: (q, p) => ['idle', { a: -0.13 * p, dx: -6 * p }],
  tilt: (q, p) => [q > 1 ? 'joy' : 'idle', { a: (q % 2 ? 0.15 : -0.15) * p, dx: (q % 2 ? 10 : -10) * p }], march: (q, p) => [q % 2 ? 'walk2' : 'walk1', { dy: p * 14 }], bow: (q, p) => [q < 2 ? 'bow' : 'idle', q < 2 ? { sy: 1 - p * 0.06 } : { dy: p * 6 }], dance: (q, p, f) => [q % 2 ? 'cheer' : 'dance', { a: S1(f * Math.PI * 2) * 0.07, dy: p * 22 }], back: (q, p) => [q < 2 ? 'back' : 'joy', { dy: p * 10, sx: 1 - 0.1 * p }], clap: (q, p) => ['clap', { dy: p * 10, dx: (q % 2 ? -8 : 8) * p }],
};
const gym = { fps: 12, draw(g, t, c) {
  const b = Math.floor(t / BEAT), f = t % BEAT / BEAT, n = Math.floor(b / 16), q = b % 4, [name, how, kind] = turnOf(MOVES, n, 7), next = turnOf(MOVES, n + 1, 7)[0], p = Math.sin(f * Math.PI);
  fill(g, '#ebe7dc'); fill(g, '#d9d3c3', 0, 372, W, 6); fill(g, '#cda06c', 0, 378, W, 162); for (let i = 0; i < 5; i++) line(g, '#bd8f5b', 0, 396 + i * i * 8, W, 396 + i * i * 8, 1.5); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4; g.beginPath(); g.ellipse(W / 2, 470, 452, 52, 0, 0, Math.PI * 2); g.stroke();
  txt(g, COUNT[q], 704, 158 + (1 - ease(f * 3)) * 10, 250, RED, { a: 'center', w: 900, max: 440 });
  const tw = txt(g, '사원 체조', 40, 46, 24, '#6a6455', { w: 800, face: 'serif' }); txt(g, `다음은 ${next}`, 56 + tw, 47, 21, '#857d69', { w: 700, max: 280 }); txt(g, name, 40, 94, 50, INK, { w: 900, max: 410 }); txt(g, how, 40, 146, 26, '#3f3b32', { w: 600, max: 430 }); for (let i = 0; i < 16; i++) fill(g, i <= b % 16 ? INK : '#c9c2b0', 40 + i * 15 + Math.floor(i / 4) * 8, i % 4 ? 188 : 180, 11, i % 4 ? 10 : 18);
  // 여섯 명이 넘으면 동작이 바뀔 때마다 다음 사원들이 나온다. 아무도 없으면 간부들이 선다
  const l = c.here || [], at = l.length > 6 ? n * 6 % l.length : 0, crew = l.length ? [...l, ...l].slice(at, at + Math.min(6, l.length)) : [0, 1, 2, 3, 4].map((i) => NPCS[(n * 5 + i) % NPCS.length]), gap = Math.min(170, 860 / crew.length), long = crew.some((m) => [...m.name].length > 7) /* 긴 이름이 있으면 이름을 두 줄로 엇갈려 줄이지 않고 적는다 */, h = crew.length > 4 ? 262 : 286, [st, o] = POSE[kind](q, p, f);
  crew.forEach((m, i) => {
    const x = W / 2 + (i - (crew.length - 1) / 2) * gap, X = x + (o.dx || 0), Y = 486 - (i % 2) * 10, s = 1 - Math.min(0.35, (o.dy || 0) / 90); g.fillStyle = 'rgba(70,44,16,.24)'; g.beginPath(); g.ellipse(X, Y - 3, 48 * s, 9 * s, 0, 0, Math.PI * 2); g.fill();
    const img = l.length ? c.figure?.(m.id, st) || c.figure?.(m.id, 'idle') : c.img?.(m.id); if (img) stand(g, img, X, Y, l.length ? h : h * 0.86, o); else shade(g, '#8d7a5c', X, Y - (o.dy || 0), h * 0.8); txt(g, m.name, x, long && i % 2 ? 527 : long ? 506 : 512, 20, '#3a2a14', { a: 'center', w: 800, max: long ? gap * 1.7 : gap - 12 });
  });
} };

/* ---------- 출근 현황 ---------- */
const live = { fps: 5, draw(g, t, c) {
  const BG = '#0d1116', WALL = '#1a2028', L = '#58616d', all = c.people, by = (f) => all.filter((p) => p.f === f).length, here = TVS[c.id]?.f, x0 = 116, w = 350, rh = 60, y0 = 106; fill(g, BG);
  txt(g, '출근 현황', 36, 50, 34, PAPER, { w: 900, face: 'serif' }); txt(g, `${c.k.h}시 ${c.k.m}분`, 536, 52, 22, SOFT, { a: 'right', w: 700 }); if (here) { star(g, AMBER, 46, 88, 9); txt(g, '이 화면이 있는 층', 62, 89, 19, SOFT, { w: 600 }); }
  ALL_FLOORS.forEach((f, i) => {
    const y = y0 + i * rh, open = OPEN_FLOORS.includes(f), n = by(f), roof = f === 'RF', cut = f === 'B1'; if (!roof) { fill(g, cut ? '#12161b' : WALL, x0, y, w, rh); line(g, L, cut ? 36 : x0, y, cut ? 536 : x0 + w, y, cut ? 2.5 : 1.5); } if (f === here) star(g, AMBER, x0 - 18, y + rh / 2 + 3, 10);
    txt(g, roof ? '옥상' : f === 'B1' ? 'B1' : `${f[0]}층`, 36, y + rh / 2 + 4, 26, open ? PAPER : '#69717c', { w: 800 });
    if (roof) { line(g, L, x0 + 4, y + 32, x0 + w - 4, y + 32, 2); for (let k = 0; k <= 12; k++) line(g, L, x0 + 4 + k * (w - 8) / 12, y + 32, x0 + 4 + k * (w - 8) / 12, y + rh, 1.5); }
    if (open) for (let k = 0; k < 8; k++) { const x = x0 + 14 + k * 41, on = k < n; if (roof) { if (on) shade(g, AMBER, x + 17, y + rh, 48); continue; } fill(g, on ? AMBER : '#232b35', x, y + 10, 34, 42); if (on) shade(g, '#2a1c05', x + 17, y + 52, 38); }
    else txt(g, cut ? '비공개' : '출입 통제', x0 + 13, y + rh / 2 + 1, 20, '#69717c', { w: 600 });
    if (open) txt(g, `${n}명`, 536, y + rh / 2 + 3, 26, n ? '#fff' : '#69717c', { a: 'right', w: 800 });
  }); line(g, L, x0, y0 + rh, x0, y0 + rh * 6, 1.5); line(g, L, x0 + w, y0 + rh, x0 + w, y0 + rh * 6, 1.5);
  const X = 584, big = txt(g, all.length, X, 112, 168, '#fff', { w: 900 }); txt(g, '명이', X + big + 16, 100, 32, SILVER, { w: 700 }); txt(g, '근무 중', X + big + 16, 142, 32, SILVER, { w: 700 });
  const ks = Object.keys(DEPTS), ns = ks.map((k) => all.filter((p) => p.dept === k).length), max = Math.max(3, ...ns); ks.forEach((k, i) => { const y = 232 + i * 41, bw = 150 * ns[i] / max; txt(g, DEPTS[k], X, y, 21, ns[i] ? PAPER : '#7c848f', { w: 700, max: 142 }); line(g, '#39424d', X + 154, y - 13, X + 154, y + 13, 1.5); if (bw) rr(g, SILVER, X + 155, y - 9, bw, 18, [0, 4, 4, 0]); txt(g, ns[i], X + 164 + bw, y + 1, 22, ns[i] ? '#fff' : '#7c848f', { w: 800 }); });
  line(g, '#2a323c', 36, 480, W - 36, 480, 1.5); if (!all.length) return void txt(g, '아직 아무도 없습니다. 불은 켜 두었습니다.', 36, 508, 24, SILVER, { w: 600 });
  const page = Math.floor(t / 7000), many = all.length > 3, l = many ? [0, 1, 2].map((i) => all[(page * 3 + i) % all.length]) : all; g.globalAlpha = many ? Math.min(1, t % 7000 / 800, (7000 - t % 7000) / 600) : 1; l.forEach((p, i) => { const x = 36 + i * 300, w1 = txt(g, p.name, x, 508, 25, '#fff', { w: 800, max: 170 }); txt(g, deptOf(p), x + w1 + 12, 509, 19, SOFT, { w: 600, max: 268 - w1 }); }); g.globalAlpha = 1;
} };

/* ---------- 오늘의 업무 ---------- */
const TEAMS = Object.keys(DEPTS).filter((k) => k !== 'trainee'), PAGE = 10e3, HEADS = { strategy: '해태', special: '삼족오', records: '이무기', creative: '봉황', facility: '산신령' };
const jobs = { every: 1000, draw(g, t, c) {
  const i = Math.floor(t / PAGE) % TEAMS.length, dept = TEAMS[i], l = daysJobs({ rank: 'staff', dept }, false, t), own = l.slice(0, 2), both = l.slice(2); fill(g, '#3a3530'); for (let y = 60; y < H; y += 120) line(g, '#322d29', 0, y, W, y, 2);
  rr(g, '#a98a55', 38, 26, 760, 506, 8); rr(g, '#cfae74', 30, 20, 760, 506, 8);
  TEAMS.forEach((k, j) => { const on = j === i, y = 44 + j * 92; rr(g, on ? '#fbfaf5' : ['#c9a86c', '#bf9d61'][j % 2], on ? 740 : 780, y, on ? 192 : 146, 80, [0, 10, 10, 0]); txt(g, DEPTS[k], on ? 918 : 914, y + 41, on ? 23 : 20, on ? INK : '#4d3b1a', { a: 'right', w: on ? 900 : 700, max: on ? 136 : 120 }); });
  fill(g, '#e9e5d8', 56, 40, 724, 474); fill(g, '#fbfaf5', 50, 34, 724, 474); for (const x of [340, 484]) { dot(g, '#e2ddcd', x, 48, 7); } rr(g, '#8f949c', 336, 40, 152, 10, 5); dot(g, '#6d727a', 340, 45, 8); dot(g, '#6d727a', 484, 45, 8);
  txt(g, '오늘의 업무', 78, 88, 40, INK, { w: 900, face: 'serif' }); txt(g, `${mon(c.k)}월 ${date(c.k)}일 ${DAYS[c.k.day]}요일, ${DEPTS[dept]}`, 80, 130, 22, '#5b574c', { w: 700 });
  // 결재 칸. 사장 칸은 언제나 내일이다
  ['담당', '부장', '사장'].forEach((s, j) => { const x = 506 + j * 82; g.strokeStyle = '#8d8877'; g.lineWidth = 1.5; g.strokeRect(x, 64, 82, 28); g.strokeRect(x, 92, 82, 62); txt(g, s, x + 41, 79, 19, '#5b574c', { a: 'center', w: 700 }); }); star(g, RED, 547, 123, 20, 0.2); g.strokeStyle = RED; g.lineWidth = 2.5; g.beginPath(); g.arc(629, 123, 25, 0, Math.PI * 2); g.stroke(); txt(g, HEADS[dept], 629, 124, 20, RED, { a: 'center', w: 900, face: 'serif', max: 42 }); txt(g, '내일', 711, 124, 24, '#6f7787', { a: 'center', w: 700 });
  own.forEach((j, r) => { const y = 176 + r * 118; line(g, INK, 78, y, 750, y, r ? 1 : 2.5); txt(g, `${r + 1}`, 80, y + 38, 34, '#a79f8b', { w: 900, face: 'serif' }); para(g, j.name, 114, y + 38, 210, 31, INK, { w: 900, lines: 2, lh: 1.25 }); j.steps.forEach((s, q) => { const Y = y + (j.steps.length > 2 ? 26 : 38) + q * 34; g.strokeStyle = '#8d8877'; g.lineWidth = 2; g.strokeRect(346, Y - 9, 17, 17); txt(g, s.t + (s.n > 1 ? ` ${s.n}번` : ''), 376, Y, 23, '#2e2c27', { w: 600, max: 376 }); }); });
  line(g, INK, 78, 412, 750, 412, 1); txt(g, '모두 함께', 80, 440, 22, '#8a5a2a', { w: 800 }); both.forEach((j, r) => { const y = 440 + r * 36, w = txt(g, j.name, 190, y, 24, INK, { w: 800 }); txt(g, `${j.steps[0].t}${j.steps[0].n > 1 ? ` ${j.steps[0].n}번` : ''}`, 204 + w, y, 21, '#5b574c', { w: 600, max: 546 - w }); });
} };

/* ---------- 사내게시판 ---------- */
const cork = () => once('cork', W, H, (g) => { fill(g, '#b88a58'); for (let i = 0; i < 2400; i++) { g.fillStyle = ['#a67846', '#c99c69', '#9a6c3c', '#d2a776'][hash(i) % 4]; const s = 1.5 + hash(i + 9000) % 4; g.fillRect(hash(i * 3 + 1) % W, hash(i * 5 + 2) % H, s, s * 0.7 + 0.6); } fill(g, '#5d4127', 0, 0, W, 18); fill(g, '#5d4127', 0, H - 18, W, 18); fill(g, '#5d4127', 0, 0, 18, H); fill(g, '#5d4127', W - 18, 0, 18, H); fill(g, 'rgba(0,0,0,.2)', 18, 18, W - 36, 7); fill(g, '#7a5836', 0, 0, W, 4); });
const pin = (g, col, x, y) => { g.fillStyle = 'rgba(40,24,8,.3)'; g.beginPath(); g.ellipse(x + 7, y + 9, 12, 7, 0.6, 0, Math.PI * 2); g.fill(); dot(g, col, x, y, 12); dot(g, 'rgba(255,255,255,.5)', x - 4, y - 4, 3.5); };
function sheet(g, x, y, w, h, a, col, draw) { g.save(); g.translate(x, y); g.rotate(a); fill(g, 'rgba(50,30,10,.28)', -w / 2 + 6, 9, w, h); fill(g, col, -w / 2, 0, w, h); draw?.(); g.restore(); }
const plate = (g, s) => { rr(g, '#e8e3d6', 44, 42, 178, 48, 4); rrs(g, '#8f8877', 49, 47, 168, 38, 3, 1.5); txt(g, s, 133, 67, 25, INK, { a: 'center', w: 900, face: 'serif', max: 154 }); };
const posts = { every: 1000, draw(g, t, c) {
  const l = c.posts || [], n = l.length; g.drawImage(cork(), 0, 0);
  if (!n) { plate(g, '사내게시판'); [[300, 120, RED], [690, 96, '#33588a'], [812, 300, '#e8e3d6'], [180, 380, '#33588a'], [742, 446, RED]].forEach(([x, y, k]) => pin(g, k, x, y)); sheet(g, 480, 180, 400, 190, -0.02, '#fbf8ee', () => { txt(g, '아직 붙은 글이 없습니다.', 0, 80, 31, INK, { a: 'center', w: 800, max: 350 }); txt(g, '압정은 넉넉합니다.', 0, 128, 24, '#5b574c', { a: 'center', w: 600 }); }); return pin(g, RED, 480, 192); }
  const i = Math.floor(t / 12e3) % n, p = l[i], s = hash(Number(p.id) || sinceKey(p.id)), col = ['#fdfbf3', '#fbf3c4', '#f1f4f6'][s % 3], a = ((s >>> 4) % 100 / 100 - 0.5) * 0.05;
  // 앞뒤 글은 종이 끝만 보인다
  if (n > 1) sheet(g, 158, 176, 250, 300, -0.09, '#e6dfca', () => { for (let k = 0; k < 6; k++) fill(g, '#cfc6ac', -98, 60 + k * 34, 60 + k * 17 % 40, 5); }); if (n > 2) sheet(g, 836, 96, 200, 320, 0.08, '#dfe4e6', () => { for (let k = 0; k < 7; k++) fill(g, '#c0c8cc', 48, 52 + k * 34, 24 + k * 13 % 20, 5); });
  plate(g, '사내게시판'); if (n > 1) { rr(g, '#e8e3d6', 96, 104, 74, 34, 4); txt(g, `${i + 1} / ${n}`, 133, 122, 20, INK, { a: 'center', w: 800, max: 64 }); } sheet(g, 556, 54, 640, 432, a, col, () => {
    const x = -278, k = wrap(g, p.k || '제목 없음', 556, 42, { w: 900, lines: 2 }); const y = 66 + (k.length - 1) * 52, y0 = y + (k.length > 1 ? 60 : 78), room = Math.min(6, Math.floor((350 - y0) / 36) + 1); if (s % 3 !== 1) for (let q = 0; q < room; q++) line(g, '#dcd9cc', x, y0 + 19 + q * 36, 278, y0 + 19 + q * 36, 1); k.forEach((v, q) => txt(g, v, x, 66 + q * 52, 42, INK, { w: 900 }));
    para(g, p.m || '', x, y0, 556, 26, '#33312b', { w: 600, lines: room, lh: 36 / 26 }); line(g, INK, x, 374, 278, 374, 1.5); const w = txt(g, p.name, x, 402, 26, INK, { w: 800, max: 260 }); txt(g, `${deptOf(p)} ${p.gen || ''}`, x + w + 12, 403, 20, '#6b675b', { w: 600, max: 420 - w }); txt(g, ago(t, p.at), 278, 403, 20, '#6b675b', { a: 'right', w: 600 });
  }); pin(g, [RED, '#33588a', '#2f6b4d'][(s >>> 9) % 3], 556, 70);
} };

/* ---------- 회사 공지 ---------- */
const notice = { every: 1000, draw(g, t, c) {
  const l = NOTICES.slice(0, 8), i = Math.floor(t / 12e3) % (l.length || 1), n = l[i]; fill(g, INK); if (!n) return void txt(g, '오늘은 공지가 없습니다.', W / 2, H / 2, 44, PAPER, { a: 'center', w: 900, face: 'serif' }); const [m, d] = n.date.split('.');
  fill(g, PAPER, 0, 0, 286, H); txt(g, m, 143, 152, 200, INK, { a: 'center', w: 900, face: 'serif', max: 236 }); line(g, INK, 44, 270, 242, 270, 3); txt(g, d, 143, 378, 200, INK, { a: 'center', w: 900, face: 'serif', max: 236 }); txt(g, '회사 공지', 143, 500, 24, INK, { a: 'center', w: 800 });
  // 짧으면 크게, 길면 줄여서 네 줄 안에
  let px = 76, s = []; for (; px > 40; px -= 6) { s = wrap(g, n.text, 580, px, { w: 900, face: 'serif' }); if (s.length * px * 1.36 < 340) break; } s = s.slice(0, 6); const y0 = 262 - (s.length - 1) * px * 0.68; s.forEach((v, q) => txt(g, v, 334, y0 + q * px * 1.36, px, '#fff', { w: 900, face: 'serif' }));
  star(g, SILVER, 350, 54, 16); txt(g, i ? '지난 소식' : '새 소식', 376, 55, 24, SILVER, { w: 700 }); txt(g, '지난 공지는 사내 컴퓨터에도 있습니다', 334, 500, 21, SOFT, { w: 600 }); l.forEach((_, q) => fill(g, q === i ? '#fff' : '#3a3d44', W - 36 - (l.length - q) * 34, 497, 26, 5));
} };

/* ---------- 사내 시계 ---------- */
// 넘어가는 숫자판 하나. 바뀐 뒤 0.3초 동안 위쪽 판이 접혀 내려온다
function flap(g, now, was, f, x, y, w, h, px) {
  const half = (s, top, sc = 1) => { g.save(); g.beginPath(); g.rect(x, top ? y : y + h / 2, w, h / 2); g.clip(); g.translate(0, y + h / 2); g.scale(1, sc); rr(g, top ? '#25272c' : '#1b1d21', x, -h / 2, w, h, 10); txt(g, s, x + w / 2, h * 0.02, px, '#f6f6f3', { a: 'center', w: 800 }); if (sc < 1) fill(g, `rgba(0,0,0,${(1 - sc) * 0.5})`, x, -h / 2, w, h); g.restore(); };
  half(now, true); half(was !== now && f < 1 ? was : now, false); if (was !== now && f < 1) { if (f < 0.5) half(was, true, 1 - f * 2); else half(now, false, f * 2 - 1); } fill(g, '#08090a', x, y + h / 2 - 1.5, w, 3); fill(g, '#5a5e66', x - 3, y + h / 2 - 9, 6, 18); fill(g, '#5a5e66', x + w - 3, y + h / 2 - 9, 6, 18);
}
const CALLS = Object.keys(BROADCASTS).sort().map((s) => [s, +s.slice(0, 2) * 60 + +s.slice(3), BROADCASTS[s].split('.')[0]]); // 방송의 첫 문장이 시각표의 이름이 된다
const clock = { fps: 8, draw(g, t, c) {
  const two = (v) => String(v).padStart(2, '0'), at = (ms) => { const s = Math.floor(ms / 1000 + 32400) % 86400; return two(Math.floor(s / 3600)) + two(Math.floor(s / 60) % 60) + two(s % 60); }, now = at(t), was = at(t - 1000), f = t % 1000 / 300, k = c.k; fill(g, '#101114'); fill(g, '#33363c', 0, 0, W, 6);
  txt(g, `${k.y}년 ${mon(k)}월 ${date(k)}일 ${DAYS[k.day]}요일`, 40, 42, 25, SILVER, { w: 700 }); txt(g, `지금은 ${period(t).name}`, W - 40, 42, 25, AMBER, { a: 'right', w: 800 });
  for (let i = 0; i < 6; i++) flap(g, now[i], was[i], f, 40 + i * 134 + Math.floor(i / 2) * 41, 74, 128, 200, 178); for (const x of [327, 636]) for (const y of [146, 202]) rr(g, SILVER, x, y, 14, 14, 3);
  const m = k.h * 60 + k.m, list = [...CALLS.filter((b) => b[1] > m), ...CALLS.map((b) => [b[0], b[1] + 1440, b[2]])].slice(0, 3); ['시각', '다음 방송', '남은 시간'].forEach((s, i) => txt(g, s, [40, 190, W - 40][i], 316, 20, SOFT, { w: 700, a: i === 2 ? 'right' : 'left' }));
  list.forEach(([hm, at, s], i) => { const y = 340 + i * 60, r = at - m, left = r < 60 ? (r === 1 ? '곧 시작' : `${r}분`) : `${Math.floor(r / 60)}시간${r % 60 ? ` ${r % 60}분` : ''}`; fill(g, i ? '#191b1f' : '#25272c', 32, y, W - 64, 54); fill(g, '#0a0b0c', 32, y + 26, W - 64, 1.5); txt(g, hm, 48, y + 28, 31, i ? SILVER : AMBER, { w: 800 }); txt(g, s, 190, y + 28, 28, i ? SILVER : '#fff', { w: 700, max: 510 }); txt(g, left, W - 48, y + 28, 26, i ? SILVER : AMBER, { a: 'right', w: 800, max: 190 }); });
} };

/* ---------- 이달의 달력 ---------- */
// 날짜가 해마다 같은 공휴일만. 설, 추석, 부처님 오신 날은 해마다 달라서 적지 않는다
const HOLIDAYS = { '01-01': '새해 첫날', '03-01': '삼일절', '05-01': '노동절', '05-05': '어린이날', '06-06': '현충일', '07-17': '제헌절', '08-15': '광복절', '10-03': '개천절', '10-09': '한글날', '12-25': '성탄절' };
const MONTHS = ['새 수첩은 2월까지 갑니다.', '짧은 달입니다. 회의도 짧게.', '창문을 열어도 되는 달입니다.', '화분을 옥상으로 옮기는 달입니다.', '쉬는 날부터 세어 봅시다.', '반팔 셔츠 결재가 났습니다.', '우산은 제자리에 꽂아 주십시오.', '얼음은 한 사람에 한 컵입니다.', '창가 자리가 다시 인기입니다.', '옥상에서 도시락 먹는 달입니다.', '무릎 담요가 돌아왔습니다.', '내년 달력이 벌써 왔습니다.'];
const cal = { every: 5000, draw(g, t, c) {
  const k = c.k, y = k.y, m = mon(k), today = date(k), first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), last = new Date(Date.UTC(y, m, 0)).getUTCDate(), rows = Math.ceil((first + last) / 7), key = (d) => `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  fill(g, '#8d9196'); fill(g, 'rgba(0,0,0,.25)', 30, 32, W - 48, H - 40); fill(g, '#fbfbf8', 22, 24, W - 48, H - 42); fill(g, '#20242b', 22, 24, 268, H - 42); for (let i = 0; i < 23; i++) { const x = 50 + i * 38.4; dot(g, '#5f6368', x, 38, 5); rr(g, '#d9dce0', x - 3, 10, 6, 30, 3); }
  txt(g, y, 48, 88, 26, SILVER, { w: 700 }); const mw = txt(g, m, 44, 172, 150, '#fff', { w: 900, face: 'serif', max: 170 }); txt(g, '월', 56 + mw, 212, 34, '#fff', { w: 900, face: 'serif' }); para(g, MONTHS[m - 1], 48, 274, 220, 23, SILVER, { w: 600, lines: 2, lh: 1.4 });
  const marks = [...NPCS.filter((n) => n.birth.slice(0, 2) === key(1).slice(0, 2)).map((n) => [+n.birth.slice(3), `${n.name} 생일`]), ...Object.entries(HOLIDAYS).filter(([d]) => d.slice(0, 2) === key(1).slice(0, 2)).map(([d, s]) => [+d.slice(3), s, 1])].sort((a, b) => a[0] - b[0]); line(g, '#474d57', 48, 336, 264, 336, 1.5);
  marks.slice(0, 4).forEach(([d, s, red], i) => { txt(g, d, 78, 362 + i * 31, 24, red ? '#ff8d80' : AMBER, { a: 'right', w: 800 }); txt(g, s, 92, 362 + i * 31, 22, '#fff', { w: 700, max: 176 }); }); if (!marks.length) txt(g, '표시할 날이 없습니다.', 48, 364, 21, SILVER, { w: 600 }); txt(g, `오늘 당직 ${DUTY[k.day]}`, 48, 496, 21, SILVER, { w: 700, max: 220 });
  const X = 308, Y = 60, cw = 87, ch = (506 - Y - 40) / rows; [...DAYS].forEach((d, i) => txt(g, d, X + cw * (i + 0.5), Y + 18, 22, i ? '#5d6067' : RED, { a: 'center', w: 800 })); line(g, INK, X, Y + 38, X + cw * 7, Y + 38, 2);
  for (let d = 1; d <= last; d++) {
    const n = first + d - 1, x = X + n % 7 * cw, yy = Y + 40 + Math.floor(n / 7) * ch, on = d === today, hol = HOLIDAYS[key(d)], who = NPCS.find((v) => v.birth === key(d)), red = n % 7 === 0 || hol; if (n % 7 === 0 && n) line(g, '#d9dad6', X, yy, X + cw * 7, yy, 1); if (n >= 7 && d === 8 - first) line(g, '#d9dad6', X, yy, X + cw * 7, yy, 1);
    if (on) { fill(g, INK, x + 2, yy + 2, cw - 4, ch - 4); star(g, AMBER, x + cw - 22, yy + 22, 14); } txt(g, d, x + 12, yy + 23, 28, on ? '#fff' : red ? RED : d < today ? '#a6a8ab' : INK, { w: 800 });
    const face = who && c.img?.(who.id); if (face) { const [iw, ih] = size(face), s = Math.min(ch - 24, 46), w = s * iw / (ih * 0.6); g.drawImage(face, 0, 0, iw, ih * 0.6, x + cw - w - 4, yy + ch - s - 3, w, s); } if (who && !face) txt(g, who.name, x + 12, yy + ch - 16, 19, on ? '#fff' : INK, { w: 700, max: cw - 18 }); else if (hol && !who) txt(g, hol, x + 12, yy + ch - 16, 19, on ? '#ff8d80' : RED, { w: 700, max: cw - 18 });
  }
} };

/* ---------- 운영 현황 ---------- */
const DAY = 864e5, visits = (wk, i) => 38 + hash(wk * 11 + i * 3 + 1) % 45, heat = (d, h) => 22.6 + unit(d) * 0.8 + Math.sin(h * 0.262 - 2.3) * 1.5 + Math.sin(h * 1.1 + unit(d + 7) * 6) * 0.25;
const dash = { every: 5000, draw(g, t, c) {
  const d = dayOf(t), wk = Math.floor((d + 3) / 7), wd = (d + 3) % 7, k = c.k, r = (i, a, b) => a + hash(wk * 17 + i) % (b - a + 1), DIM = '#62656b', GRID = '#d9dcda'; fill(g, '#eef0ee'); fill(g, INK, 0, 0, W, 10);
  txt(g, '이번 주 운영 현황', 36, 52, 36, INK, { w: 900, face: 'serif' }); txt(g, `${mon(k)}월 ${Math.ceil(date(k) / 7)}주, ${DAYS[k.day]}요일 ${k.hm} 기준`, W - 36, 54, 21, DIM, { a: 'right', w: 600 }); line(g, INK, 36, 84, W - 36, 84, 2);
  txt(g, '지금 근무 중', 36, 112, 22, DIM, { w: 700 }); const bw = txt(g, c.people.length, 34, 172, 92, CORAL, { w: 900 }); txt(g, '명', 44 + bw, 188, 34, INK, { w: 800 }); [['출근율', r(1, 96, 100), '%'], ['민원 처리', r(2, 28, 63), '건'], ['믹스커피', r(3, 180, 420), '봉'], ['가동 설비', '정상', '']].forEach(([a, v, u], i) => { const x = 262 + i * 172; line(g, '#b9bdbb', x - 22, 104, x - 22, 212, 1.5); txt(g, a, x, 112, 22, DIM, { w: 700 }); const w = txt(g, v, x, 172, 52, INK, { w: 800 }); txt(g, u, x + w + 5, 180, 26, INK, { w: 700 }); }); line(g, '#b9bdbb', 36, 230, W - 36, 230, 1.5);
  // 요일별 방문객. 지난주를 옅게 깔고 이번 주는 오늘까지만 세운다
  txt(g, '요일별 방문객', 36, 260, 24, INK, { w: 800 }); fill(g, '#c3c8c6', 250, 252, 16, 16); txt(g, '지난주', 272, 261, 19, DIM, { w: 600 }); fill(g, INK, 346, 252, 16, 16); txt(g, '이번 주', 368, 261, 19, DIM, { w: 600 }); const base = 488, bh = (v) => v / 84 * 172;
  for (let i = 0; i < 5; i++) { const x = 44 + i * 82, a = visits(wk - 1, i), b = visits(wk, i), on = i <= wd; rr(g, '#c3c8c6', x, base - bh(a), 26, bh(a), [4, 4, 0, 0]); if (on) { rr(g, INK, x + 28, base - bh(b), 28, bh(b), [4, 4, 0, 0]); txt(g, b, x + 42, base - bh(b) - 14, 20, INK, { a: 'center', w: 800 }); } txt(g, '월화수목금'[i], x + 28, 508, 21, i === wd ? INK : DIM, { a: 'center', w: i === wd ? 900 : 600 }); } line(g, INK, 36, base, 446, base, 1.5);
  // 설비 온도. 하루를 넓게 두고 지금까지만 긋는다
  const x0 = 520, x1 = W - 40, X = (h) => x0 + (x1 - x0) * h / 24, Y = (v) => 482 - (v - 20) / 6 * 180, hour = k.h + k.m / 60; txt(g, '오늘 설비 온도', 490, 260, 24, INK, { w: 800 }); [20, 22, 24, 26].forEach((v) => { line(g, GRID, x0, Y(v), x1, Y(v), 1.5); txt(g, v, x0 - 14, Y(v), 19, DIM, { a: 'right', w: 600 }); }); [0, 6, 12, 18, 24].forEach((h) => txt(g, `${h}시`, X(h), 508, 19, DIM, { a: h === 24 ? 'right' : h ? 'center' : 'left', w: 600 }));
  g.strokeStyle = CORAL; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); for (let h = 0; h < hour; h += 0.5) g[h ? 'lineTo' : 'moveTo'](X(h), Y(heat(d, h))); const v = heat(d, hour), px = X(hour), py = Y(v); g.lineTo(px, py); g.stroke(); dot(g, '#eef0ee', px, py, 10); dot(g, CORAL, px, py, 7); txt(g, `${v.toFixed(1)}도`, hour > 20 ? px - 12 : px + 14, hour > 20 ? py + 28 : py - 22, 26, INK, { a: hour > 20 ? 'right' : 'left', w: 800 });
} };

/* ---------- 유튜브 ---------- */
// 영상은 다른 창에서 나온다. 여기에는 필름과 영사기만 그린다
const mmss = (s) => { s = Math.max(0, Math.floor(s)); const p = (v) => String(v).padStart(2, '0'); return s < 3600 ? `${Math.floor(s / 60)}:${p(s % 60)}` : `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
function reel(g, x, y, r, a) { dot(g, '#0a0a0b', x, y, r); g.strokeStyle = '#9a9689'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, r - 3, 0, Math.PI * 2); g.stroke(); dot(g, '#3a382f', x, y, r * 0.86); for (let i = 0; i < 5; i++) { const q = a + i * Math.PI * 0.4; dot(g, '#0f0f11', x + Math.sin(q) * r * 0.53, y - Math.cos(q) * r * 0.53, r * 0.21); } dot(g, '#9a9689', x, y, r * 0.15); dot(g, '#0f0f11', x + Math.sin(a) * r * 0.06, y - Math.cos(a) * r * 0.06, r * 0.05); }
const tube = { fps: 10, draw(g, t, c) {
  const v = c.tube, CREAM = '#efe6cf', MUTE = '#a59e8a', sec = v ? (t - v.at) / 1000 : 0, end = !!v && v.n > 0 && sec >= v.n, run = v && !end; fill(g, '#131214');
  // 필름 띠. 상영 중에만 흐른다
  const roll = run ? t * 0.05 % 160 : 0; fill(g, '#050506', 0, 0, W, 86); for (let x = -160 + roll; x < W; x += 160) { rr(g, '#2b2823', x + 8, 20, 144, 46, 5); for (let i = 0; i < 5; i++) { rr(g, CREAM, x + 10 + i * 32, 5, 14, 9, 2); rr(g, CREAM, x + 10 + i * 32, 72, 14, 9, 2); } }
  const a = run ? t * 0.0011 % (Math.PI * 2) : 0.3; line(g, '#5d584b', 829, 163, 926, 312, 4); reel(g, 760, 232, 98, a); reel(g, 882, 356, 62, a * 1.0 + 0.7); rr(g, '#2a2824', 668, 372, 154, 92, 8); rr(g, '#3b382f', 640, 396, 34, 44, 4); dot(g, run ? '#f3d58a' : '#5d584b', 646, 418, 13); rr(g, '#1f1d1a', 700, 464, 90, 14, 3); star(g, '#8e8875', 745, 418, 17);
  if (!v) { para(g, '아직 튼 영상이 없어요.', 40, 214, 580, 52, CREAM, { w: 900, lines: 2, lh: 1.25 }); para(g, '리모컨에 유튜브 주소를 붙이면\n여기서 다 같이 볼 수 있어요.', 40, 300, 560, 27, MUTE, { w: 600, lines: 3 }); return; }
  if (end) { txt(g, '상영이 끝났습니다', 40, 186, 58, CREAM, { w: 900, face: 'serif', max: 570 }); txt(g, '방금 본 영상', 40, 270, 22, MUTE, { w: 700 }); const n = para(g, v.k, 40, 312, 570, 32, CREAM, { w: 700, lines: 2, lh: 1.35 }); txt(g, `${v.name} 사원이 틀었습니다`, 40, 312 + n * 43, 24, MUTE, { w: 600, max: 560 }); txt(g, '리모컨에서 다음 영상을 골라 주세요', 40, 500, 24, CREAM, { w: 700 }); return; }
  txt(g, v.watch > 1 ? `${v.watch}명이 함께 보는 중` : '함께 보는 중', 40, 132, 28, AMBER, { w: 800 }); const l = wrap(g, v.k, 580, 50, { w: 900, lines: 2 }); l.forEach((s, i) => txt(g, s, 40, 196 + i * 64, 50, '#fff', { w: 900 })); const y = 196 + l.length * 64 - 4; txt(g, v.a, 40, y, 27, CREAM, { w: 700, cut: 570 }); txt(g, `${v.name} 사원이 틀었습니다`, 40, y + 42, 23, MUTE, { w: 600, max: 560 });
  if (v.n) { const k = Math.min(1, sec / v.n); rr(g, '#38352d', 40, 446, 560, 10, 5); rr(g, CREAM, 40, 446, Math.max(10, 560 * k), 10, 5); dot(g, '#fff', 40 + 560 * k, 451, 11); } const w = txt(g, mmss(sec), 40, 498, 30, '#fff', { w: 800 }); if (v.n) txt(g, `/ ${mmss(v.n)}`, 52 + w, 499, 24, MUTE, { w: 600 }); txt(g, '화면 앞에서 같이 볼 수 있어요', W - 36, 502, 23, CREAM, { a: 'right', w: 700 });
} };

export default { photos, led, best, gym, live, jobs, posts, notice, clock, cal, dash, tube };
