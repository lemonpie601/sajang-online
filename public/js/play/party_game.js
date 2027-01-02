// 사옥 라이어 게임 / 마피아 클라이언트 (비밀 역할 카드 + 투표 + 마피아 밤 소등 연출)
const TOPICS = ['', '음식', '사옥공간', '동물', '직업', '물건', '취미', '여행지'];
const ROLE_KR = { liar: '🎭 라이어', mafia: '🕶️ 마피아', police: '👮 경찰', doctor: '🩺 의사', citizen: '💼 시민' };

export function createPartyGame(c) {
  const { h, toast, snd, click, send, net, me, G } = c;
  let st = { ph: 'idle' };
  let pane = null;
  let timerEl = null;
  let revealSecret = true;
  let lastSec = -1;
  let guessDraft = '';

  function applyNightAtmosphere() {
    const on = st.mine && st.mode === 'mafia' && st.ph === 'night';
    document.body.classList.toggle('pgNight', !!on);
  }

  function updateStatusBar() {
    if (!st || st.ph === 'idle') return c.status('pg', null);
    const label = st.mode === 'mafia' ? '사옥 마피아' : '라이어 게임';
    const left = Math.max(0, Math.ceil(((st.endsAt || 0) - Date.now()) / 1000));
    if (!st.mine) {
      if (st.ph === 'open') {
        c.status('pg', `🕵️ ${label} 모집 중 (${st.players?.length || 1}명)`, {
          sub: '회의실 추리 한 판!',
          go: { text: '참가', run: () => { send({ t: 'pg', k: 'join' }); openPane(); } },
        });
      } else {
        c.status('pg', null);
      }
      return;
    }
    const phTxt = {
      open: `대기 중 (${st.players.length}명)`,
      role: '비밀 역할 확인',
      night: `🌙 ${st.day}일차 밤`,
      discuss: `☀️ ${st.mode === 'mafia' ? `${st.day}일차 ` : ''}토론`,
      vote: `🗳️ 투표 (${st.votedN}/${st.aliveN})`,
      guess: '🎯 라이어 역전 기회',
      end: '게임 종료',
    }[st.ph] || '';
    c.status('pg', `🕵️ ${label} · ${phTxt} (${left}초)`, {
      sub: st.dead ? '관전 중' : ROLE_KR[st.myRole] || '',
      hot: st.ph === 'vote' || st.ph === 'night' || st.ph === 'guess',
      go: { text: '창 열기', run: openPane },
    });
  }

  function renderPane(note = '') {
    if (!pane) return;
    if (!st || st.ph === 'idle') {
      pane.set(
        h('div', { className: 'pgBox' },
          h('p', { className: 'pgLead', textContent: '사옥 회의실에서 즐기는 심리 추리 게임! 모드를 골라 방을 열어 보세요.' }),
          h('div', { className: 'pgModeGrid' },
            h('button', { type: 'button', className: 'main', onclick: () => { click(); send({ t: 'pg', k: 'open', mode: 'liar' }); } },
              h('b', { textContent: '🎭 사옥 라이어 게임' }),
              h('small', { textContent: '3~12명 · 주제 속 거짓말쟁이 찾기' }),
            ),
            h('button', { type: 'button', className: 'main', onclick: () => { click(); send({ t: 'pg', k: 'open', mode: 'mafia' }); } },
              h('b', { textContent: '🕶️ 사옥 마피아' }),
              h('small', { textContent: '4~12명 · 밤 소등·경찰·의사 심리전' }),
            ),
          ),
        ),
      );
      return;
    }

    const isHost = st.host === me.id;
    const minN = st.mode === 'mafia' ? 4 : 3;
    timerEl = h('b', { className: 'pgTimer', textContent: `${Math.max(0, Math.ceil(((st.endsAt || 0) - Date.now()) / 1000))}초` });

    if (st.ph === 'open') {
      const cfg = isHost ? h('div', { className: 'pgCfg' },
        h('div', { className: 'pgSeg' },
          h('button', { type: 'button', className: st.mode === 'liar' ? 'on' : '', textContent: '라이어 (3+)', onclick: () => { click(); send({ t: 'pg', k: 'mode', mode: 'liar', topic: st.topic }); } }),
          h('button', { type: 'button', className: st.mode === 'mafia' ? 'on' : '', textContent: '마피아 (4+)', onclick: () => { click(); send({ t: 'pg', k: 'mode', mode: 'mafia' }); } }),
        ),
        st.mode === 'liar' && h('div', { className: 'pgTopics' }, ...TOPICS.map((t) =>
          h('button', {
            type: 'button',
            className: (st.topic || '') === t ? 'on' : '',
            textContent: t || '랜덤 주제',
            onclick: () => { click(); send({ t: 'pg', k: 'mode', mode: 'liar', topic: t }); },
          }),
        )),
      ) : null;

      const list = h('div', { className: 'pgMembers' }, ...(st.players || []).map((p) =>
        h('span', { className: p.id === st.host ? 'host' : '' }, p.id === st.host ? `👑 ${p.name}` : p.name),
      ));

      pane.set(
        h('div', { className: 'pgTop' }, h('b', { textContent: st.mode === 'mafia' ? '🕶️ 사옥 마피아 모집' : '🎭 라이어 게임 모집' }), timerEl),
        cfg,
        list,
        h('p', { className: 'pgNote', textContent: note || `현재 ${st.players.length}명 대기 중 (최소 ${minN}명 필요)` }),
        h('div', { className: 'cmBtns' },
          st.mine && isHost && h('button', {
            type: 'button', className: 'main', disabled: st.players.length < minN,
            textContent: `게임 시작 (${st.players.length}/${minN}+)`,
            onclick: () => { click(); send({ t: 'pg', k: 'start' }); },
          }),
          !st.mine && h('button', { type: 'button', className: 'main', textContent: '참가하기', onclick: () => { click(); send({ t: 'pg', k: 'join' }); } }),
          st.mine && h('button', { type: 'button', textContent: '나가기', onclick: () => { click(); send({ t: 'pg', k: 'leave' }); pane?.close(true); pane = null; } }),
        ),
      );
      return;
    }

    // 진행 화면
    const secretCard = st.mine && st.myRole ? h('div', { className: `pgSecret ${st.myRole}${revealSecret ? '' : ' blur'}` },
      h('div', { className: 'pgSecHead' },
        h('strong', { textContent: revealSecret ? (ROLE_KR[st.myRole] || st.myRole) : '🔒 역할 숨김 (눌러서 확인)' }),
        h('button', { type: 'button', textContent: revealSecret ? '숨기기' : '보기', onclick: () => { click(); revealSecret = !revealSecret; renderPane(note); } }),
      ),
      revealSecret && h('p', { textContent: st.mySecret }),
      revealSecret && st.policeLog?.length ? h('div', { className: 'pgPolLog' }, ...st.policeLog.map((l) => h('small', { textContent: l }))) : null,
    ) : null;

    const canVote = st.mine && !st.dead && st.ph === 'vote';
    const canNight = st.mine && !st.dead && st.ph === 'night' && st.mode === 'mafia' && ['mafia', 'police', 'doctor'].includes(st.myRole);
    const nightLabel = { mafia: '습격', police: '조사', doctor: '보호' }[st.myRole] || '';

    const grid = h('div', { className: 'pgGrid' }, ...(st.players || []).map((p) => {
      const picked = (canVote && st.myVote === p.id) || (canNight && st.myNight === p.id);
      const disabled = p.dead || (!canVote && !canNight) || (canNight && st.myRole === 'mafia' && p.id === me.id);
      return h('button', {
        type: 'button',
        className: `pgPlayer${p.dead ? ' dead' : ''}${picked ? ' picked' : ''}`,
        disabled,
        onclick: () => {
          click();
          if (canVote) send({ t: 'pg', k: 'vote', to: p.id });
          else if (canNight) send({ t: 'pg', k: 'night', to: p.id });
        },
      },
        h('b', { textContent: p.name }),
        p.dead && h('em', { textContent: '탈락' }),
        !p.dead && p.votes > 0 && h('em', { className: 'vt', textContent: `${p.votes}표` }),
        st.ph === 'end' && p.role && h('small', { textContent: ROLE_KR[p.role] || p.role }),
        canNight && !p.dead && !disabled && h('small', { textContent: picked ? `✓ ${nightLabel} 선택` : `${nightLabel} 지목` }),
      );
    }));

    let extra = null;
    if (st.ph === 'discuss' && isHost) {
      extra = h('div', { className: 'cmBtns' },
        h('button', { type: 'button', className: 'main', textContent: '토론 마치고 바로 투표', onclick: () => { click(); send({ t: 'pg', k: 'skipDiscuss' }); } }),
      );
    } else if (st.ph === 'guess' && st.myRole === 'liar') {
      const inp = h('input', {
        type: 'text', maxLength: 30, value: guessDraft, placeholder: '제시어를 정확히 입력하세요!', autocomplete: 'off',
        oninput: () => { guessDraft = inp.value; },
      });
      extra = h('form', {
        className: 'cmGuess',
        onsubmit: (e) => {
          e.preventDefault();
          const v = inp.value.trim();
          if (!v) return;
          guessDraft = '';
          send({ t: 'pg', k: 'guess', m: v });
        },
      }, inp, h('button', { type: 'submit', className: 'main', textContent: '정답 외치기' }));
    }

    const logs = h('ul', { className: 'pgLog' }, ...(st.log || []).map((line) => h('li', { textContent: line })));

    pane.set(
      h('div', { className: 'pgTop' },
        h('b', { textContent: `${st.mode === 'mafia' ? `🕶️ 마피아 ${st.day}일차` : `🎭 라이어 [${st.topic}]`}` }),
        timerEl,
      ),
      secretCard,
      note && h('p', { className: 'pgNote', textContent: note }),
      grid,
      extra,
      logs,
      h('div', { className: 'cmFoot' },
        h('button', { type: 'button', textContent: '나가기', onclick: () => { click(); send({ t: 'pg', k: 'leave' }); pane?.close(true); pane = null; } }),
      ),
    );
  }

  function openPane() {
    if (pane) return renderPane();
    pane = c.pane({
      key: 'partygame',
      title: '사옥 라이어 · 마피아',
      cls: 'pgPane',
      onClose() { pane = null; },
    });
    renderPane();
  }

  function onPg(m) {
    const prevPh = st.ph;
    st = m || { ph: 'idle' };
    applyNightAtmosphere();
    if (st.ev === 'start' && st.mine) {
      revealSecret = true;
      snd('stamp');
      G.fired?.('play:party');
      if (!pane) openPane();
    } else if (st.ev === 'night' && st.mine) {
      snd('switch');
    } else if (st.ev === 'end') {
      snd('success');
      if (st.winners?.includes(me.id)) G.fired?.('play:party_win');
      if (st.note) toast(st.note, 5000);
    } else if (st.ev === 'open' && !st.mine) {
      toast(`🕵️ ${st.by} 사원이 ${st.mode === 'mafia' ? '사옥 마피아' : '라이어 게임'}을 열었어요! (B → 놀거리)`, 4200);
    } else if (st.note && st.mine) {
      toast(st.note, 3600);
    }
    if (st.mine && prevPh === 'idle' && st.ph !== 'idle' && !pane) openPane();
    else if (pane) renderPane(st.note || '');
    updateStatusBar();
  }

  net.on('pg', onPg);

  return {
    items: [{
      id: 'partygame',
      icon: 'liar',
      n: '사옥 라이어 / 마피아',
      d: () => (st.ph === 'open' ? `🟢 모집 중 (${st.players?.length || 1}명 · ${st.mode === 'mafia' ? '마피아' : '라이어'})` : st.ph !== 'idle' ? `진행 중 (${st.mode === 'mafia' ? '마피아' : '라이어'})` : '회의실 심리 추리 게임 · 밤 소등 연출'),
      run() {
        if (st.ph === 'open' && !st.mine) send({ t: 'pg', k: 'join' });
        openPane();
      },
    }],
    state(s) {
      if (s?.pg) onPg(s.pg);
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
      st = { ph: 'idle' };
      lastSec = -1;
      guessDraft = '';
      document.body.classList.remove('pgNight');
      c.status('pg', null);
      pane?.close(true);
      pane = null;
    },
  };
}
