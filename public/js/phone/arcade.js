// 사내 오락실: 결재 폭탄(30초 타임어택), 커피 타워(원탭 쌓기), 사원 승진 2048
import { h, toast } from '../ui.js';
import { icon } from '../icons.js';

const KEY = 'sajang-arcade-best-v1';
function loadBest() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } }
function saveBest(id, score) {
  const b = loadBest();
  if (score > (b[id] || 0)) { b[id] = score; try { localStorage.setItem(KEY, JSON.stringify(b)); } catch {} return true; }
  return false;
}

// 결재 폭탄 서류 목록: [기안자, 제목, 내용, 승인여부(true=승인, false=반려)]
const DOCS = [
  ['선남 · 복지관리부장', '탕비실 원두 보충 품의', '1층 카페·2층 탕비실 원두 10kg 정기 발주', true],
  ['사슴 · 종합안내부장', '신입 사원증 발급 요청', '5기 신규 입사자 출입증 12매 제작', true],
  ['해태 · 전략기획부장', '주간 업무 보고서 제출', '2층 전략기획실 주간 일정 및 회의록 첨부', true],
  ['산신령 · 시설관리부장', '옥상 화분 급수 점검표', '옥상정원 자동 살수기 정기 점검 완료', true],
  ['이무기 · 기록관리부장', '문서 보관실 습도 관리', '3층 서고 제습기 필터 정기 교체 요청', true],
  ['봉황 · 크리에이터부장', '화이트보드 마카 구매', '2층 크리에이티브팀 보드마카 4색 세트', true],
  ['나무꾼 · 환경미화부장', '로비 대리석 왁스 청소', '야간 영업 종료 후 1층 로비 바닥 광택 작업', true],
  ['사냥꾼 · 보안실장', '출입 게이트 센서 점검', '정문 카드 리더기 인식 속도 개선 작업', true],
  ['사장 · 대표이사', '사내 창립기념일 다과비', '전 직원 조각 케이크 및 음료 제공 승인', true],
  ['범 · 시설관리부', '식당 백미 20kg 발주', '구내식당 일반 식자재 정기 입고 건', true],
  ['해태 · 전략기획부장', '회의실 의자 바퀴 교체', '2층 소회의실 노후 의자 3개 수리', true],
  ['선남 · 복지관리부장', '안마의자 정기 소독', '1층 휴게실 안마의자 위생 점검 완료', true],
  // 반려 서류 (수상하거나 터무니없는 서류)
  ['범 · 시설관리부', '천일염 500kg 긴급 발주', '주먹밥에 넣을 소금이 모자랍니다. 전부 볶음소금으로', false],
  ['웅남 · 외부 관계인', '4층 전 구역 마스터키 발급', '형 커피 심부름 가야 하니까 4층 열쇠 주세요', false],
  ['나무꾼 · 환경미화부장', '로비 문짝 철거 신청서', '문이 좁아서 아예 떼어내고 뚫어 놓으려 합니다', false],
  ['익명 사원', '점심시간 6시간 연장안', '11시~17시 점심시간, 17시 1분 즉시 퇴근', false],
  ['익명 사원', '월급을 짠 주먹밥으로 대체', '전 직원 급여를 범의 주먹밥 300개로 일괄 지급', false],
  ['봉황 · 크리에이터부장', '옥상에 롤러코스터 설치', '아이디어가 안 나와서 360도 루프 하나만 깔게요', false],
  ['삼족오 · 특수사업부장', '백지 위임장 (내용 비공개)', '읽지 말고 그냥 아래에 도장부터 찍어 줘', false],
  ['외부 업체', '사장컴퍼니 상호 변경안', '오늘부터 회사 이름을 “주먹밥컴퍼니”로 변경', false],
  ['익명 사원', '출근 도장 대신 텔레파시', '집에서 마음속으로 출근했다고 생각하면 인정', false],
  ['사냥꾼(사칭)', '전 층 보안카메라 끄기', '오늘 하루 CCTV 전원 전부 차단 요청 (사칭)', false],
  ['익명 사원', '화이트보드 지우개 금지령', '한 번 그린 낙서는 영원히 지우지 못하게 규정화', false],
  ['웅남 · 외부 관계인', '사장실 소파 집으로 배송', '폭신해서 내 방에 두려고요. 착불로 보냅니다', false],
];

const RANKS = {
  2: '예비', 4: '인턴', 8: '사원', 16: '대리', 32: '과장', 64: '차장',
  128: '부장', 256: '실장', 512: '이사', 1024: '전무', 2048: '사장', 4096: '회장',
};

export default function arcade(ctx, arg) {
  const { G, sfx } = ctx;
  let mode = arg?.game || 'menu';
  let cleanup = null;
  const root = h('div', { className: 'arApp' });

  const share = (text) => {
    const clean = String(text || '').trim().slice(0, 80);
    if (!clean) return;
    if (!G.me?.prof || !G.say) return toast('입사한 뒤에 자랑할 수 있어요.');
    G.say(clean, 'near');
    toast('주변 사원들에게 기록을 알렸어요.');
  };

  function setCleanup(fn) {
    if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
    cleanup = fn || null;
  }

  /* ── 메뉴 ── */
  function showMenu() {
    setCleanup(null);
    mode = 'menu';
    ctx.title('오락실');
    const b = loadBest();
    const games = [
      ['stamp', '결재 폭탄', '30초 안에 정상 서류는 승인, 수상한 서류는 반려!', b.stamp ? `최고 ${b.stamp}점` : '도전 전', 'stampgame'],
      ['coffee', '커피 타워', '타이밍 맞춰 커피 컵을 높이 쌓아 올리세요.', b.coffee ? `최고 ${b.coffee}층` : '도전 전', 'cup'],
      ['rank2048', '사원 승진 2048', '예비사원부터 사장까지 합쳐서 승진하세요.', b.rank2048 ? `최고 ${b.rank2048}점` : '도전 전', 'star'],
    ];
    root.replaceChildren(
      h('p', { className: 'note arLead', textContent: '근무 중 잠깐 머리 식히는 사내 미니 오락실이에요. 최고 기록은 이 기기에 저장돼요.' }),
      h('ul', { className: 'arList' },
        ...games.map(([id, name, desc, rec, ic]) =>
          h('li', {},
            h('button', { type: 'button', onclick: () => { sfx('ui_click'); start(id); } },
              h('i', { className: 'arIc' }, icon(ic)),
              h('span', { className: 'arInfo' },
                h('b', { textContent: name }),
                h('small', { textContent: desc }),
              ),
              h('em', { className: 'arRec', textContent: rec }),
            ),
          ),
        ),
      ),
    );
  }

  /* ── 게임 1: 결재 폭탄 ── */
  function runStamp() {
    mode = 'stamp';
    ctx.title('결재 폭탄');
    let score = 0, combo = 0, maxCombo = 0, left = 30.0, done = false, current = null, lastIdx = -1;
    let raf = 0, lastT = performance.now(), stampTimer = 0;

    const timeEl = h('b', { textContent: '30.0초' });
    const scoreEl = h('b', { textContent: '0점' });
    const comboEl = h('span', { className: 'arCombo', textContent: '' });
    const whoEl = h('small');
    const titleEl = h('strong');
    const descEl = h('p');
    const markEl = h('em', { className: 'arMark', hidden: true });
    const card = h('div', { className: 'arDoc' }, h('span', { className: 'arDocTag', textContent: '기안서' }), whoEl, titleEl, descEl, markEl);
    const noBtn = h('button', { type: 'button', className: 'arNo', onclick: () => judge(false) }, icon('close'), '반려 (←)');
    const okBtn = h('button', { type: 'button', className: 'arOk main', onclick: () => judge(true) }, icon('check'), '승인 (→)');
    const resultBox = h('div', { className: 'arOver', hidden: true });

    function nextDoc() {
      let idx;
      do { idx = (Math.random() * DOCS.length) | 0; } while (idx === lastIdx);
      lastIdx = idx;
      current = DOCS[idx];
      whoEl.textContent = current[0];
      titleEl.textContent = current[1];
      descEl.textContent = current[2];
    }

    function flashMark(txt, red) {
      clearTimeout(stampTimer);
      markEl.textContent = txt;
      markEl.className = 'arMark' + (red ? ' bad' : ' ok');
      markEl.hidden = false;
      stampTimer = setTimeout(() => { markEl.hidden = true; }, 220);
    }

    function judge(approve) {
      if (done || !current) return;
      const right = current[3] === approve;
      if (right) {
        combo++;
        if (combo > maxCombo) maxCombo = combo;
        score += 10 + Math.min(20, (combo - 1) * 2);
        sfx('stamp');
        flashMark(approve ? '승인' : '반려', !approve);
      } else {
        combo = 0;
        left = Math.max(0, left - 2.0);
        sfx('door_locked');
        flashMark('오결재 -2초', true);
        card.classList.remove('shake');
        void card.offsetWidth;
        card.classList.add('shake');
      }
      scoreEl.textContent = `${score}점`;
      comboEl.textContent = combo >= 2 ? `${combo} 콤보!` : '';
      if (left <= 0) finish(); else nextDoc();
    }

    function finish() {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      noBtn.disabled = okBtn.disabled = true;
      const isBest = saveBest('stamp', score);
      const best = loadBest().stamp || score;
      sfx('success');
      resultBox.hidden = false;
      resultBox.replaceChildren(
        h('b', { textContent: isBest ? `신기록! ${score}점` : `결재 마감! ${score}점` }),
        h('p', { textContent: `최대 ${maxCombo}콤보 · 최고 기록 ${best}점` }),
        h('div', { className: 'fnRow' },
          h('button', { type: 'button', className: 'main', onclick: () => runStamp() }, '다시 하기'),
          h('button', { type: 'button', onclick: () => share(`[오락실] 결재 폭탄 ${score}점 (${maxCombo}콤보) 달성!`) }, icon('talk'), '자랑하기'),
        ),
      );
    }

    const onKey = (e) => {
      if (done) return;
      if (e.key === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); e.stopPropagation(); judge(false); }
      else if (e.key === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); e.stopPropagation(); judge(true); }
    };
    addEventListener('keydown', onKey, true);

    const loop = (now) => {
      const dt = Math.min(0.1, (now - lastT) / 1000);
      lastT = now;
      if (!done) {
        left = Math.max(0, left - dt);
        timeEl.textContent = `${left.toFixed(1)}초`;
        if (left <= 0) return finish();
        raf = requestAnimationFrame(loop);
      }
    };

    nextDoc();
    raf = requestAnimationFrame(loop);
    root.replaceChildren(
      h('div', { className: 'arHud' }, h('span', {}, '남은 시간 ', timeEl), h('span', {}, '점수 ', scoreEl), comboEl),
      card,
      h('div', { className: 'arBtns' }, noBtn, okBtn),
      resultBox,
    );
    setCleanup(() => { done = true; cancelAnimationFrame(raf); clearTimeout(stampTimer); removeEventListener('keydown', onKey, true); });
  }

  /* ── 게임 2: 커피 타워 ── */
  function runCoffee() {
    mode = 'coffee';
    ctx.title('커피 타워');
    const W = 320, H = 370, BH = 26;
    const cv = h('canvas', { width: W, height: H, className: 'arCanvas' });
    const g = cv.getContext('2d');
    const scoreEl = h('b', { textContent: '0층' });
    const comboEl = h('span', { className: 'arCombo', textContent: '' });
    const overBox = h('div', { className: 'arOver', hidden: true });

    let stack = [{ x: W / 2 - 76, w: 152, c: '#3a342e' }];
    let cur = { x: 20, w: 152, dir: 1, sp: 145 };
    let score = 0, perfect = 0, done = false, raf = 0, lastT = performance.now(), flash = 0, flashTxt = '';
    const CUPS = ['#4a3f37', '#5a4b40', '#3d3733', '#6b5748', '#4e443d', '#7c6553'];

    function drop() {
      if (done) return;
      const top = stack[stack.length - 1];
      const dx = cur.x - top.x;
      if (Math.abs(dx) <= 6) {
        // PERFECT!
        perfect++;
        const nw = Math.min(168, cur.w + (perfect >= 3 ? 6 : 0));
        stack.push({ x: top.x - (nw - cur.w) / 2, w: nw, c: CUPS[stack.length % CUPS.length] });
        flash = 1; flashTxt = perfect > 1 ? `PERFECT ×${perfect}` : 'PERFECT!';
        sfx('success');
      } else {
        perfect = 0;
        const left = Math.max(cur.x, top.x);
        const right = Math.min(cur.x + cur.w, top.x + top.w);
        const nw = right - left;
        if (nw < 12) return endGame();
        stack.push({ x: left, w: nw, c: CUPS[stack.length % CUPS.length] });
        sfx('stamp');
      }
      score = stack.length - 1;
      scoreEl.textContent = `${score}층`;
      comboEl.textContent = perfect >= 2 ? `퍼펙트 ×${perfect}` : '';
      const last = stack[stack.length - 1];
      cur = {
        x: Math.random() < 0.5 ? 10 : W - last.w - 10,
        w: last.w,
        dir: 1,
        sp: Math.min(340, 145 + score * 8),
      };
      if (cur.x > W / 2) cur.dir = -1;
    }

    function endGame() {
      done = true;
      sfx('door_locked');
      const isBest = saveBest('coffee', score);
      const best = loadBest().coffee || score;
      overBox.hidden = false;
      overBox.replaceChildren(
        h('b', { textContent: isBest ? `신기록! ${score}층 돌파!` : `커피 타워 ${score}층!` }),
        h('p', { textContent: `최고 기록 ${best}층` }),
        h('div', { className: 'fnRow' },
          h('button', { type: 'button', className: 'main', onclick: () => runCoffee() }, '다시 쌓기'),
          h('button', { type: 'button', onclick: () => share(`[오락실] 커피 타워 ${score}층까지 쌓았어요!`) }, icon('talk'), '자랑하기'),
        ),
      );
    }

    function draw(now) {
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      if (!done) {
        cur.x += cur.dir * cur.sp * dt;
        if (cur.x <= 6) { cur.x = 6; cur.dir = 1; }
        if (cur.x + cur.w >= W - 6) { cur.x = W - 6 - cur.w; cur.dir = -1; }
      }
      if (flash > 0) flash = Math.max(0, flash - dt * 2.2);

      g.fillStyle = '#0e0f13'; g.fillRect(0, 0, W, H);
      // 은은한 층선 배경
      g.strokeStyle = 'rgba(201,204,211,.08)'; g.lineWidth = 1;
      for (let y = 30; y < H; y += 34) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }

      const camY = Math.max(0, (stack.length - 7) * BH);
      const baseY = H - 28;
      // 쌓인 컵들
      for (let i = 0; i < stack.length; i++) {
        const b = stack[i], y = baseY - (i + 1) * BH + camY;
        if (y > H + BH || y < -BH) continue;
        g.fillStyle = b.c;
        g.fillRect(b.x, y, b.w, BH - 2);
        // 컵 뚜껑 하이라이트
        g.fillStyle = 'rgba(244,244,246,.82)';
        g.fillRect(b.x - 1, y, b.w + 2, 4);
        // 슬리브 띠
        g.fillStyle = 'rgba(255,255,255,.14)';
        g.fillRect(b.x + 2, y + 9, Math.max(0, b.w - 4), 8);
      }
      // 내려놓을 현재 컵
      if (!done) {
        const y = baseY - (stack.length + 1) * BH + camY;
        g.fillStyle = '#c9ccd3';
        g.fillRect(cur.x, y, cur.w, BH - 2);
        g.fillStyle = '#fff';
        g.fillRect(cur.x - 1, y, cur.w + 2, 4);
      }
      if (flash > 0) {
        g.fillStyle = `rgba(255,255,255,${flash.toFixed(2)})`;
        g.font = '800 20px "Noto Serif KR", serif';
        g.textAlign = 'center';
        g.fillText(flashTxt, W / 2, 44 - (1 - flash) * 16);
      }
      raf = requestAnimationFrame(draw);
    }

    cv.addEventListener('pointerdown', (e) => { e.preventDefault(); drop(); });
    const onKey = (e) => {
      if (e.code === 'Space' && !e.repeat) { e.preventDefault(); e.stopPropagation(); drop(); }
    };
    addEventListener('keydown', onKey, true);
    raf = requestAnimationFrame(draw);

    root.replaceChildren(
      h('div', { className: 'arHud' }, h('span', {}, '높이 ', scoreEl), comboEl),
      cv,
      h('p', { className: 'note arHint', textContent: '화면을 누르거나 Space를 눌러 커피를 내려놓으세요.' }),
      overBox,
    );
    setCleanup(() => { done = true; cancelAnimationFrame(raf); removeEventListener('keydown', onKey, true); });
  }

  /* ── 게임 3: 사원 승진 2048 ── */
  function run2048() {
    mode = 'rank2048';
    ctx.title('사원 승진 2048');
    let grid = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    let score = 0, over = false;
    const scoreEl = h('b', { textContent: '0점' });
    const bestEl = h('b', { textContent: `${loadBest().rank2048 || 0}점` });
    const board = h('div', { className: 'ar2048' });
    const overBox = h('div', { className: 'arOver', hidden: true });

    function spawn() {
      const empty = [];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (!grid[r][c]) empty.push([r, c]);
      if (!empty.length) return;
      const [r, c] = empty[(Math.random() * empty.length) | 0];
      grid[r][c] = Math.random() < 0.9 ? 2 : 4;
    }

    function slideLine(line) {
      const arr = line.filter(Boolean);
      let gained = 0;
      for (let i = 0; i < arr.length - 1; i++) {
        if (arr[i] === arr[i + 1]) {
          arr[i] *= 2; gained += arr[i]; arr.splice(i + 1, 1);
        }
      }
      while (arr.length < 4) arr.push(0);
      return [arr, gained];
    }

    function canMove() {
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        const v = grid[r][c];
        if (!v) return true;
        if (r < 3 && grid[r + 1][c] === v) return true;
        if (c < 3 && grid[r][c + 1] === v) return true;
      }
      return false;
    }

    function move(dir) {
      if (over) return;
      const before = JSON.stringify(grid);
      let gained = 0;
      if (dir === 'L' || dir === 'R') {
        for (let r = 0; r < 4; r++) {
          const src = dir === 'R' ? [...grid[r]].reverse() : grid[r];
          const [res, g] = slideLine(src);
          grid[r] = dir === 'R' ? res.reverse() : res;
          gained += g;
        }
      } else {
        for (let c = 0; c < 4; c++) {
          const col = [grid[0][c], grid[1][c], grid[2][c], grid[3][c]];
          const src = dir === 'D' ? col.reverse() : col;
          const [res, g] = slideLine(src);
          const fin = dir === 'D' ? res.reverse() : res;
          for (let r = 0; r < 4; r++) grid[r][c] = fin[r];
          gained += g;
        }
      }
      if (JSON.stringify(grid) === before) return;
      score += gained;
      sfx(gained >= 32 ? 'stamp' : 'ui_click');
      spawn();
      render();
      if (!canMove()) {
        over = true;
        const maxTile = Math.max(...grid.flat());
        const isBest = saveBest('rank2048', score);
        bestEl.textContent = `${loadBest().rank2048 || score}점`;
        sfx('success');
        overBox.hidden = false;
        overBox.replaceChildren(
          h('b', { textContent: isBest ? `신기록! ${RANKS[maxTile] || maxTile} 달성 (${score}점)` : `인사발령 종료! ${RANKS[maxTile] || maxTile}` }),
          h('div', { className: 'fnRow' },
            h('button', { type: 'button', className: 'main', onclick: () => run2048() }, '다시 하기'),
            h('button', { type: 'button', onclick: () => share(`[승진2048] 「${RANKS[maxTile] || maxTile}」까지 승진 (${score}점)!`) }, icon('talk'), '자랑하기'),
          ),
        );
      }
    }

    function render() {
      scoreEl.textContent = `${score}점`;
      const cells = [];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        const v = grid[r][c];
        cells.push(h('div', { className: 'arCell' + (v ? ` v${Math.min(v, 4096)}` : '') },
          v ? h('strong', { textContent: RANKS[v] || String(v) }) : '',
          v ? h('small', { textContent: String(v) }) : '',
        ));
      }
      board.replaceChildren(...cells);
    }

    let touch0 = null;
    board.addEventListener('pointerdown', (e) => { touch0 = [e.clientX, e.clientY]; });
    board.addEventListener('pointerup', (e) => {
      if (!touch0) return;
      const dx = e.clientX - touch0[0], dy = e.clientY - touch0[1];
      touch0 = null;
      if (Math.hypot(dx, dy) < 22) return;
      if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'R' : 'L');
      else move(dy > 0 ? 'D' : 'U');
    });

    const onKey = (e) => {
      const m = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D', KeyA: 'L', KeyD: 'R', KeyW: 'U', KeyS: 'D' }[e.code];
      if (!m) return;
      e.preventDefault(); e.stopPropagation(); move(m);
    };
    addEventListener('keydown', onKey, true);

    spawn(); spawn(); render();
    const pad = h('div', { className: 'arPad' },
      h('button', { type: 'button', onclick: () => move('L') }, '←'),
      h('button', { type: 'button', onclick: () => move('U') }, '↑'),
      h('button', { type: 'button', onclick: () => move('D') }, '↓'),
      h('button', { type: 'button', onclick: () => move('R') }, '→'),
    );
    root.replaceChildren(
      h('div', { className: 'arHud' }, h('span', {}, '점수 ', scoreEl), h('span', {}, '최고 ', bestEl)),
      board,
      pad,
      h('p', { className: 'note arHint', textContent: '밀거나 방향키로 같은 직급을 합쳐 사장까지 승진하세요.' }),
      overBox,
    );
    setCleanup(() => removeEventListener('keydown', onKey, true));
  }

  function start(id) {
    if (id === 'stamp') runStamp();
    else if (id === 'coffee') runCoffee();
    else if (id === 'rank2048') run2048();
    else showMenu();
  }

  start(mode);
  return {
    el: root,
    title: '오락실',
    back() {
      if (mode !== 'menu') { showMenu(); return true; }
      return false;
    },
    close() { setCleanup(null); },
  };
}
