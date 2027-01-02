// 릴레이 캐치마인드 클라이언트 (놀거리 메뉴 + 실시간 공유 캔버스 + 채팅 자동 정답 연동)
const COLORS = ['#17181b', '#d93829', '#e67e22', '#f1c40f', '#2ecc71', '#2e86de', '#8e44ad', '#ffffff'];
const SIZES = [4, 9, 18];
const CW = 560, CH = 336;

export function createCatchmind(c) {
  const { h, icon, toast, snd, click, send, net, me, G } = c;
  let st = { ph: 'idle' };
  let pane = null;
  let cv = null, ctx2d = null;
  let color = COLORS[0], width = SIZES[1], drawing = false, lastX = 0, lastY = 0;
  let lastNormX = -99, lastNormY = -99;
  let batch = null, batchTimer = 0; // { c, w, cont, pts: [] } — 50ms 단위로 묶어 전송해 WS 폭주(튕김) 방지
  let localStrokes = [];
  let lastSec = -1;
  let guessLog = [];
  let timerEl = null, noteEl = null, logEl = null;

  const isDrawer = () => st.ph === 'draw' && st.drawer === me.id;

  function dropBatch() {
    if (batchTimer) { clearTimeout(batchTimer); batchTimer = 0; }
    batch = null;
  }

  function flushBatch() {
    if (batchTimer) { clearTimeout(batchTimer); batchTimer = 0; }
    if (!batch || batch.pts.length < 2) { batch = null; return; }
    const b = batch;
    batch = null;
    if (isDrawer()) {
      send({ t: 'cmd', op: 'p', c: b.c, w: b.w, cont: b.cont, pts: b.pts });
    }
  }

  function queuePoint(nx, ny, isStart) {
    if (!isStart && Math.hypot(nx - lastNormX, ny - lastNormY) < 4) return;
    lastNormX = nx; lastNormY = ny;
    if (localStrokes.length < 4200) {
      localStrokes.push(isStart ? [1, nx, ny, color, width] : [2, nx, ny]);
    }
    if (isStart) {
      if (batch) flushBatch();
      batch = { c: color, w: width, cont: 0, pts: [nx, ny] };
    } else {
      if (!batch) batch = { c: color, w: width, cont: 1, pts: [nx, ny] };
      else batch.pts.push(nx, ny);
    }
    if (batch.pts.length >= 64) {
      flushBatch();
    } else if (!batchTimer) {
      batchTimer = setTimeout(flushBatch, 55);
    }
  }

  function clearCanvas() {
    if (!ctx2d) return;
    ctx2d.fillStyle = '#faf9f5';
    ctx2d.fillRect(0, 0, CW, CH);
  }

  function drawOp(op, nx, ny, col, w) {
    if (!ctx2d) return;
    const x = (nx / 1000) * CW;
    const y = (ny / 1000) * CH;
    if (op === 'c') { localStrokes = []; return clearCanvas(); }
    if (op === 's') {
      ctx2d.strokeStyle = col || '#17181b';
      ctx2d.lineWidth = w || 6;
      ctx2d.lineCap = 'round';
      ctx2d.lineJoin = 'round';
      ctx2d.beginPath();
      ctx2d.moveTo(x, y);
      ctx2d.lineTo(x + 0.1, y + 0.1);
      ctx2d.stroke();
      lastX = x; lastY = y;
    } else if (op === 'm') {
      ctx2d.beginPath();
      ctx2d.moveTo(lastX, lastY);
      ctx2d.lineTo(x, y);
      ctx2d.stroke();
      lastX = x; lastY = y;
    }
  }

  function drawPacket(m) {
    if (!m) return;
    if (m.op === 'c') { localStrokes = []; clearCanvas(); return; }
    if (m.op === 'p' && Array.isArray(m.pts)) {
      if (m.c) ctx2d && (ctx2d.strokeStyle = m.c);
      if (m.w) ctx2d && (ctx2d.lineWidth = m.w);
      if (ctx2d) { ctx2d.lineCap = 'round'; ctx2d.lineJoin = 'round'; }
      for (let i = 0; i + 1 < m.pts.length; i += 2) {
        const isStart = i === 0 && !m.cont;
        const nx = m.pts[i], ny = m.pts[i + 1];
        if (localStrokes.length < 4200) localStrokes.push(isStart ? [1, nx, ny, m.c, m.w] : [2, nx, ny]);
        drawOp(isStart ? 's' : 'm', nx, ny, m.c, m.w);
      }
      return;
    }
    if (m.op === 's' || m.op === 'm') {
      if (localStrokes.length < 4200) localStrokes.push(m.op === 's' ? [1, m.x, m.y, m.c, m.w] : [2, m.x, m.y]);
      drawOp(m.op, m.x, m.y, m.c, m.w);
    }
  }

  function replayStrokes(list) {
    clearCanvas();
    if (!Array.isArray(list)) return;
    for (const it of list) {
      if (it[0] === 1) drawOp('s', it[1], it[2], it[3], it[4]);
      else if (it[0] === 2) drawOp('m', it[1], it[2]);
    }
  }

  function toNorm(e) {
    const r = cv.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1000, Math.round(((e.clientX - r.left) / r.width) * 1000))),
      Math.max(0, Math.min(1000, Math.round(((e.clientY - r.top) / r.height) * 1000))),
    ];
  }

  function renderLog() {
    if (!logEl) return;
    logEl.replaceChildren(...guessLog.slice(-6).map((g) =>
      h('li', {}, h('b', { textContent: g.by }), ' ', h('span', { textContent: g.m })),
    ));
    logEl.scrollTop = logEl.scrollHeight;
  }

  function updateStatusBar() {
    if (!st || st.ph === 'idle') return c.status('cm', null);
    if (!st.mine) {
      if (st.ph === 'open') {
        c.status('cm', `🎨 캐치마인드 모집 중 (${st.players?.length || 1}명)`, {
          sub: '같이 그림 맞히기 한 판!',
          go: { text: '참가', run: () => { send({ t: 'cm', k: 'join' }); openPane(); } },
        });
      } else {
        c.status('cm', null);
      }
      return;
    }
    const left = Math.max(0, Math.ceil(((st.endsAt || 0) - Date.now()) / 1000));
    if (st.ph === 'open') {
      c.status('cm', `🎨 캐치마인드 대기 (${st.players.length}명 · ${left}초)`, {
        sub: st.host === me.id ? '시작을 누르면 바로 시작돼요' : '곧 시작해요',
        go: { text: '열기', run: openPane },
      });
    } else if (st.ph === 'draw') {
      const role = isDrawer() ? `내 차례 · 제시어 [${st.word}]` : `${st.drawerName} 그리는 중 · ${st.hint}`;
      c.status('cm', `🎨 캐치마인드 R${st.round}/${st.maxRounds} (${left}초)`, {
        sub: role,
        hot: left <= 12,
        go: { text: '보드 열기', run: openPane },
      });
    } else {
      c.status('cm', `🎨 캐치마인드 R${st.round}/${st.maxRounds}`, {
        sub: st.word ? `정답: ${st.word}` : '결과 집계 중',
        go: { text: '보기', run: openPane },
      });
    }
  }

  function renderPane(note = '') {
    if (!pane) return;
    if (!st || st.ph === 'idle') {
      pane.set(
        h('div', { className: 'cmIdle' },
          h('p', { textContent: '화이트보드 릴레이 캐치마인드! 돌아가며 60초 안에 그림을 그리고, 채팅이나 입력창으로 정답을 맞혀요.' }),
          h('div', { className: 'cmBtns' },
            h('button', { type: 'button', className: 'main', textContent: '방 열기 (2~12명)', onclick: () => { click(); send({ t: 'cm', k: 'open', rounds: 6 }); } }),
          ),
        ),
      );
      return;
    }

    const scoreChips = h('div', { className: 'cmScores' }, ...(st.players || []).map((p) =>
      h('span', { className: `cmChip${p.id === st.drawer ? ' draw' : ''}${p.id === me.id ? ' me' : ''}` },
        h('b', { textContent: p.name }),
        h('em', { textContent: `${p.score}점` }),
      ),
    ));

    if (st.ph === 'open') {
      const isHost = st.host === me.id;
      pane.set(
        scoreChips,
        h('p', { className: 'cmNote', textContent: note || '같은 사옥 사원들이 참가할 수 있어요. 2명 이상 모이면 시작하세요!' }),
        h('div', { className: 'cmBtns' },
          st.mine && isHost && h('button', {
            type: 'button', className: 'main',
            disabled: (st.players?.length || 0) < 2,
            textContent: `게임 시작 (${st.players.length}명)`,
            onclick: () => { click(); send({ t: 'cm', k: 'start' }); },
          }),
          !st.mine && h('button', {
            type: 'button', className: 'main', textContent: '참가하기',
            onclick: () => { click(); send({ t: 'cm', k: 'join' }); },
          }),
          st.mine && h('button', {
            type: 'button', textContent: '나가기',
            onclick: () => { click(); send({ t: 'cm', k: 'leave' }); pane?.close(true); pane = null; },
          }),
        ),
      );
      return;
    }

    // 진행 화면 (draw / between / end)
    timerEl = h('b', { className: 'cmTimer', textContent: `${Math.max(0, Math.ceil(((st.endsAt || 0) - Date.now()) / 1000))}초` });
    const promptBox = isDrawer()
      ? h('div', { className: 'cmPrompt mine' }, h('small', { textContent: `내 출제 차례 · ${st.cat}` }), h('strong', { textContent: st.word }))
      : h('div', { className: 'cmPrompt' },
          h('small', { textContent: st.ph === 'draw' ? `${st.drawerName} 사원이 그리는 중${st.cat ? ` · 주제 [${st.cat}]` : ''}` : '라운드 결과' }),
          h('strong', { textContent: st.ph === 'draw' ? `${st.hint} (${st.len}글자)` : (st.word || '종료') }),
        );

    const topBar = h('div', { className: 'cmTop' },
      h('span', { className: 'cmRnd', textContent: `R${st.round}/${st.maxRounds}` }),
      promptBox,
      timerEl,
    );

    if (!cv) {
      cv = h('canvas', { className: 'cmCanvas', width: CW, height: CH });
      ctx2d = cv.getContext('2d');
      clearCanvas();
      cv.addEventListener('pointerdown', (e) => {
        if (!isDrawer()) return;
        e.preventDefault();
        try { cv.setPointerCapture(e.pointerId); } catch {}
        drawing = true;
        const [nx, ny] = toNorm(e);
        drawOp('s', nx, ny, color, width);
        queuePoint(nx, ny, true);
      });
      cv.addEventListener('pointermove', (e) => {
        if (!drawing || !isDrawer()) return;
        const [nx, ny] = toNorm(e);
        drawOp('m', nx, ny);
        queuePoint(nx, ny, false);
      });
      const stopDraw = () => { if (drawing) { drawing = false; flushBatch(); } };
      cv.addEventListener('pointerup', stopDraw);
      cv.addEventListener('pointercancel', stopDraw);
    }
    cv.classList.toggle('canDraw', isDrawer());
    if (localStrokes.length) replayStrokes(localStrokes);
    else if (st.strokes?.length) replayStrokes(st.strokes);

    let tools = null;
    if (isDrawer()) {
      const colBtns = COLORS.map((col) => {
        const b = h('button', {
          type: 'button',
          className: `cmCol${color === col ? ' on' : ''}`,
          style: `background:${col}`,
          'aria-label': col === '#ffffff' ? '지우개' : col,
          onclick: () => {
            color = col;
            for (const x of colBtns) x.classList.toggle('on', x === b);
          },
        });
        return b;
      });
      const szBtns = SIZES.map((sz, i) => {
        const b = h('button', {
          type: 'button',
          className: width === sz ? 'on' : '',
          textContent: ['얇게', '보통', '굵게'][i],
          onclick: () => {
            width = sz;
            for (const x of szBtns) x.classList.toggle('on', x === b);
          },
        });
        return b;
      });
      tools = h('div', { className: 'cmTools' },
        h('div', { className: 'cmCols' }, ...colBtns),
        h('div', { className: 'cmSizes' }, ...szBtns),
        h('button', { type: 'button', className: 'cmAct', textContent: '지우기', onclick: () => { click(); dropBatch(); localStrokes = []; clearCanvas(); send({ t: 'cm', k: 'clear' }); } }),
        h('button', { type: 'button', className: 'cmAct', textContent: '패스', onclick: () => { click(); dropBatch(); send({ t: 'cm', k: 'skip' }); } }),
      );
    }

    noteEl = h('p', { className: 'cmNote', textContent: note || (isDrawer() ? '그림을 그려 주세요! 정답자는 일반 채팅으로 입력해도 인정돼요.' : '정답을 아래 칸이나 일반 채팅에 입력해 보세요!') });

    let guessForm = null;
    if (st.ph === 'draw' && st.mine && !isDrawer()) {
      const inp = h('input', { type: 'text', maxLength: 30, placeholder: '정답 입력 (일반 채팅도 자동 인식!)', autocomplete: 'off' });
      guessForm = h('form', {
        className: 'cmGuess',
        onsubmit: (e) => {
          e.preventDefault();
          const v = inp.value.trim();
          if (!v) return;
          send({ t: 'cm', k: 'guess', m: v });
          inp.value = '';
        },
      }, inp, h('button', { type: 'submit', className: 'main', textContent: '제출' }));
    }

    logEl = h('ul', { className: 'cmLog' });
    renderLog();

    pane.set(
      topBar,
      scoreChips,
      cv,
      tools,
      noteEl,
      guessForm,
      logEl,
      h('div', { className: 'cmFoot' },
        h('button', { type: 'button', textContent: '나가기', onclick: () => { click(); send({ t: 'cm', k: 'leave' }); pane?.close(true); pane = null; } }),
      ),
    );
  }

  function openPane() {
    if (pane) return renderPane();
    pane = c.pane({
      key: 'catchmind',
      title: '릴레이 캐치마인드',
      cls: 'cmPane',
      onClose() { if (drawing) { drawing = false; flushBatch(); } pane = null; cv = null; ctx2d = null; },
    });
    renderPane();
  }

  function onCm(m) {
    const prevPh = st.ph;
    const prevRound = st.round;
    st = m || { ph: 'idle' };
    if (st.ev === 'round' && st.round !== prevRound) {
      dropBatch();
      drawing = false;
      guessLog = [];
      localStrokes = [];
      clearCanvas();
      if (st.mine) {
        snd('pen');
        G.fired?.('play:cm');
      }
    } else if (Array.isArray(st.strokes) && !localStrokes.length && st.strokes.length) {
      localStrokes = st.strokes.slice();
    }
    if (st.ev === 'hit') {
      dropBatch(); drawing = false;
      snd('success');
      if (st.winner === me.id || st.drawer === me.id) G.fired?.('play:cm_ok');
      if (st.note) toast(st.note, 3800);
    } else if (st.ev === 'end') {
      dropBatch(); drawing = false;
      snd('success');
      if (st.note) toast(st.note, 4500);
    } else if (st.ev === 'open' && !st.mine) {
      toast(`🎨 ${st.by} 사원이 릴레이 캐치마인드를 열었어요! (B → 놀거리)`, 4200);
    } else if (st.note && st.mine) {
      toast(st.note, 3200);
    }
    if (st.mine && prevPh === 'idle' && st.ph !== 'idle' && !pane) openPane();
    else if (pane) renderPane(st.note || '');
    updateStatusBar();
  }

  net.on('cm', onCm);
  net.on('cmd', (m) => { if (st.mine) drawPacket(m); });
  net.on('cmg', (m) => {
    if (!st.mine) return;
    guessLog.push({ by: m.by, m: m.m });
    if (guessLog.length > 12) guessLog.shift();
    renderLog();
  });

  return {
    items: [{
      id: 'catchmind',
      icon: 'sketch',
      n: '릴레이 캐치마인드',
      d: () => (st.ph === 'open' ? `🟢 모집 중 (${st.players?.length || 1}명)` : st.ph === 'draw' ? `진행 중 · R${st.round}/${st.maxRounds}` : '60초 릴레이 그림 맞히기 · 채팅 정답 연동'),
      run() {
        if (st.ph === 'idle' || st.ph === 'end') {
          send({ t: 'cm', k: 'open', rounds: 6 });
        } else if (!st.mine) {
          send({ t: 'cm', k: 'join' });
        }
        openPane();
      },
    }],
    state(s) {
      if (s?.cm) onCm(s.cm);
    },
    update() {
      if (!st || st.ph === 'idle') return;
      const left = Math.max(0, Math.ceil(((st.endsAt || 0) - Date.now()) / 1000));
      if (left === lastSec) return;
      lastSec = left;
      if (timerEl) timerEl.textContent = `${left}초`;
      updateStatusBar();
    },
    reset() {
      dropBatch();
      drawing = false;
      localStrokes = [];
      lastSec = -1;
      st = { ph: 'idle' };
      guessLog = [];
      c.status('cm', null);
      pane?.close(true);
      pane = null;
      cv = null; ctx2d = null;
    },
  };
}
