// 사옥 대서사시: 황금 사원증 원정대 (28칸 8x8 대형 스토리 보드게임 클라이언트)
// 1~6인 온라인 멀티플레이 + 솔로/AI NPC 동료 완벽 지원
const JOB_ORDER = ['planner', 'creative', 'security', 'special'];
const ROUND_PRESETS = [
  [6, '⚡ 단편 (6R · ~10분)'],
  [10, '📖 표준 스토리 (10R · ~20분)'],
  [16, '👑 대서사시 (16R · ~35분)'],
];

// 28칸 순환 보드 → 8x8 CSS Grid 좌표 (row, col: 1..8)
function tileGridPos(i) {
  if (i <= 7) return [8, 8 - i];        // 아래줄 오른쪽→왼쪽 (0..7)
  if (i <= 13) return [8 - (i - 7), 1]; // 왼쪽줄 아래→위 (8..13)
  if (i <= 21) return [1, 1 + (i - 14)]; // 윗줄 왼쪽→오른쪽 (14..21)
  return [2 + (i - 22), 8];             // 오른쪽줄 위→아래 (22..27)
}

export function createBoardGame(c) {
  const { h, toast, snd, click, send, net, me, G } = c;
  let st = { ph: 'idle' };
  let overlay = null;
  let timerEl = null;
  let lastSec = -1;
  let open = false;
  let exactPick = false;
  let inspectTile = null;

  function ensureOverlay() {
    if (overlay) return overlay;
    overlay = h('div', { id: 'bgOverlay', hidden: true, role: 'dialog', 'aria-label': '사옥 대서사시 보드게임' });
    document.body.append(overlay);
    return overlay;
  }

  function showBoard(on) {
    open = !!on;
    const el = ensureOverlay();
    el.hidden = !open;
    if (open) render();
    updateStatus();
  }

  function updateStatus() {
    if (!st || st.ph === 'idle') return c.status('bg', null);
    const left = Math.max(0, Math.ceil(((st.endsAt || 0) - Date.now()) / 1000));
    if (!st.mine) {
      if (st.ph === 'open') {
        c.status('bg', `🎲 사옥 대서사시 모집 중 (${st.players?.length || 1}/6명)`, {
          sub: '28칸 스토리 보드게임 · 한 판 어때요?',
          go: { text: '참가', run: () => { send({ t: 'bg', k: 'join' }); showBoard(true); } },
        });
      } else {
        c.status('bg', null);
      }
      return;
    }
    if (open) {
      c.status('bg', null);
      return;
    }
    const myTurn = st.ph === 'play' && st.turnId === me.id;
    const head = st.ph === 'open'
      ? `🎲 보드게임 대기실 (${st.players?.length || 1}명)`
      : st.ph === 'end'
        ? '🏆 보드게임 종료!'
        : `🎲 보드게임 · ${st.round}/${st.maxRounds}R${myTurn ? ' · 내 차례!' : ` · ${st.turnName} 턴`}`;
    c.status('bg', head, {
      sub: st.ph === 'play' ? `${st.chapter?.tag || ''} (${left}초)` : '눌러서 게임판 열기',
      hot: myTurn,
      go: { text: '판 열기', run: () => showBoard(true) },
    });
  }

  function renderLobby() {
    const isHost = st.host === me.id;
    const myP = (st.players || []).find((p) => p.id === me.id);
    const jobs = st.jobs || {};
    const players = st.players || [];

    const roundSel = isHost ? h('div', { className: 'bgSegRow' }, ...ROUND_PRESETS.map(([n, label]) =>
      h('button', {
        type: 'button',
        className: st.maxRounds === n ? 'on' : '',
        textContent: label,
        onclick: () => { click(); send({ t: 'bg', k: 'rounds', rounds: n }); },
      }),
    )) : h('p', { className: 'bgSub', textContent: `설정된 캠페인 길이: ${st.maxRounds}라운드` });

    const jobCards = h('div', { className: 'bgJobGrid' }, ...JOB_ORDER.map((jid) => {
      const j = jobs[jid];
      if (!j) return null;
      const picked = myP?.job === jid;
      return h('button', {
        type: 'button',
        className: `bgJobCard${picked ? ' on' : ''}`,
        disabled: !st.mine,
        onclick: () => { click(); send({ t: 'bg', k: 'job', job: jid }); },
      },
        h('b', { textContent: `${j.ic} ${j.name}` }),
        h('small', { textContent: j.desc }),
      );
    }));

    const roster = h('div', { className: 'bgRoster' }, ...players.map((p) => {
      const j = jobs[p.job];
      return h('div', { className: `bgRosterItem${p.id === me.id ? ' me' : ''}` },
        h('i', { className: 'bgDot', style: `background:${p.color}` }),
        h('b', { textContent: `${p.id === st.host ? '👑 ' : ''}${p.name}` }),
        h('span', { textContent: j ? `${j.ic} ${j.name}` : '' }),
      );
    }));

    return h('div', { className: 'bgLobby' },
      h('div', { className: 'bgLobbyHead' },
        h('em', { textContent: 'THE SAJANG CHRONICLE · 28-SPACE STORY BOARD GAME' }),
        h('h2', { textContent: '🎲 사옥 대서사시: 황금 사원증 원정대' }),
        h('p', { textContent: '3막 스토리 캠페인 · 18종 분기 사건 · 14개 사옥 거점 인수/증축/M&A · 10종 전략 카드. 혼자서도 AI 사원들과 바로 플레이할 수 있어요!' }),
      ),
      h('div', { className: 'bgLobbySec' }, h('h3', { textContent: '캠페인 길이' }), roundSel),
      h('div', { className: 'bgLobbySec' }, h('h3', { textContent: '내 사원 직업 선택 (패시브 능력)' }), jobCards),
      h('div', { className: 'bgLobbySec' },
        h('div', { className: 'bgRosterHead' },
          h('h3', { textContent: `참가자 (${players.length}/6명)` }),
          isHost && h('div', { className: 'bgAiBtns' },
            h('button', { type: 'button', disabled: players.length >= 6, textContent: '+ AI 사원 추가', onclick: () => { click(); send({ t: 'bg', k: 'addAi' }); } }),
            players.some((p) => p.ai) && h('button', { type: 'button', textContent: '- AI 제거', onclick: () => { click(); send({ t: 'bg', k: 'remAi' }); } }),
          ),
        ),
        roster,
      ),
      h('div', { className: 'bgLobbyFoot' },
        st.mine && isHost && h('button', {
          type: 'button',
          className: 'main bgStartBtn',
          disabled: players.length < 2,
          textContent: players.length < 2 ? '참가자 2명 이상 필요 (+ AI 추가 가능)' : `🎲 원정 시작! (${players.length}명 · ${st.maxRounds}라운드)`,
          onclick: () => { click(); send({ t: 'bg', k: 'start' }); },
        }),
        !st.mine && h('button', { type: 'button', className: 'main bgStartBtn', textContent: '참가하기', onclick: () => { click(); send({ t: 'bg', k: 'join' }); } }),
        st.mine && h('button', { type: 'button', className: 'bgLeaveBtn', textContent: '방 나가기', onclick: () => { click(); send({ t: 'bg', k: 'leave' }); showBoard(false); } }),
      ),
    );
  }

  function renderCenterStage() {
    const myTurn = st.ph === 'play' && st.turnId === me.id;
    const ch = st.chapter || {};
    const meP = (st.players || []).find((p) => p.id === me.id);
    const pd = st.pending;

    timerEl = h('span', { className: 'bgTimer', textContent: `${Math.max(0, Math.ceil(((st.endsAt || 0) - Date.now()) / 1000))}s` });

    const topBar = h('div', { className: 'bgStageTop' },
      h('div', { className: 'bgChapBadge' },
        h('em', { textContent: ch.tag || '제1막' }),
        h('strong', { textContent: ch.title || '황금 사원증 원정대' }),
      ),
      h('div', { className: 'bgMetaPills' },
        h('span', { textContent: `${st.round}/${st.maxRounds}R` }),
        h('span', { className: 'jp', textContent: `🎁 잭팟 ${st.jackpot}만` }),
        timerEl,
      ),
    );

    // 엔딩 화면
    if (st.ph === 'end' && st.ending) {
      const end = st.ending;
      return h('div', { className: 'bgCenter' },
        topBar,
        h('div', { className: 'bgEnding' },
          h('em', { textContent: 'FINAL SHAREHOLDER VERDICT' }),
          h('h3', { textContent: end.title }),
          h('p', { textContent: end.epilogue }),
          h('ol', { className: 'bgRankList' }, ...(end.ranked || []).map((r, idx) =>
            h('li', { className: idx === 0 ? 'win' : '' },
              h('b', { textContent: `${idx + 1}위 · ${r.name}` }),
              h('span', { textContent: `기업가치 ${r.worth.toLocaleString()}만 (현금 ${r.cash}만 · 거점 ${r.props} · 평판 ${r.rep})` }),
            ),
          )),
          h('div', { className: 'bgActBtns' },
            h('button', { type: 'button', className: 'main', textContent: '새 보드게임 열기', onclick: () => { click(); send({ t: 'bg', k: 'open', rounds: st.maxRounds }); } }),
            h('button', { type: 'button', textContent: '창 닫기', onclick: () => { click(); showBoard(false); } }),
          ),
        ),
      );
    }

    // 타일 클릭 정보 미리보기
    let tilePopup = null;
    if (inspectTile != null && st.tiles?.[inspectTile]) {
      const t = st.tiles[inspectTile];
      const o = st.owners?.[inspectTile];
      const ownerP = o ? (st.players || []).find((p) => p.id === o.id) : null;
      tilePopup = h('div', { className: 'bgInspect' },
        h('b', { textContent: `${t.ic} ${t.name}${o ? ` (Lv.${o.lv} · ${ownerP?.name || ''})` : ''}` }),
        h('small', { textContent: t.t === 'prop' ? `인수가 ${t.price}만 · 통행료 ${t.toll.join(' / ')}만` : (t.desc || '') }),
        h('button', { type: 'button', textContent: '×', onclick: () => { inspectTile = null; render(); } }),
      );
    }

    // 주사위 결과 표시
    const diceEl = st.lastDice ? h('div', { className: 'bgDiceStrip' },
      h('span', { textContent: `${(st.players || []).find((p) => p.id === st.lastDice.by)?.name || ''}의 주사위` }),
      ...st.lastDice.vals.map((v) => h('b', { className: 'bgDie', textContent: String(v) })),
      st.lastDice.vals.length > 1 && h('em', { textContent: `= ${st.lastDice.sum}칸` }),
    ) : null;

    // 중앙 액션 카드
    let actionCard = null;
    if (myTurn && st.turnStep === 'story' && pd?.kind === 'story') {
      const s = pd.story;
      actionCard = h('div', { className: 'bgStoryCard' },
        h('em', { textContent: `📖 ${s.tag}` }),
        h('h4', { textContent: s.title }),
        h('p', { textContent: s.text }),
        h('div', { className: 'bgChoices' }, ...s.choices.map((chOpt) =>
          h('button', {
            type: 'button',
            className: chOpt.kind === 'roll' ? 'risk' : 'safe',
            onclick: () => { click(); send({ t: 'bg', k: 'story', choice: chOpt.id }); },
          }, chOpt.label),
        )),
      );
    } else if (myTurn && st.turnStep === 'action' && pd) {
      if (pd.kind === 'buy') {
        actionCard = h('div', { className: 'bgActionCard' },
          h('h4', { textContent: `🏢 [${pd.name}] 빈 거점 발견!` }),
          h('p', { textContent: `${pd.cost}만원으로 인수하시겠습니까? (구역 독점 시 통행료 1.65배!)` }),
          h('div', { className: 'bgActBtns' },
            h('button', { type: 'button', className: 'main', textContent: `인수하기 (-${pd.cost}만)`, onclick: () => { click(); send({ t: 'bg', k: 'buy', yes: true }); } }),
            h('button', { type: 'button', textContent: '넘기기', onclick: () => { click(); send({ t: 'bg', k: 'buy', yes: false }); } }),
          ),
        );
      } else if (pd.kind === 'upgrade') {
        actionCard = h('div', { className: 'bgActionCard' },
          h('h4', { textContent: `⭐ [${pd.name}] Lv.${pd.nextLv} 증축 가능!` }),
          h('p', { textContent: `${pd.cost}만원으로 증축${pd.nextLv === 3 ? ' (Lv.3 랜드마크: 적대적 인수 불가!)' : ''}하시겠습니까?` }),
          h('div', { className: 'bgActBtns' },
            h('button', { type: 'button', className: 'main', textContent: `증축하기 (-${pd.cost}만)`, onclick: () => { click(); send({ t: 'bg', k: 'upgrade', yes: true }); } }),
            h('button', { type: 'button', textContent: '보류', onclick: () => { click(); send({ t: 'bg', k: 'upgrade', yes: false }); } }),
          ),
        );
      } else if (pd.kind === 'ma') {
        actionCard = h('div', { className: 'bgActionCard hot' },
          h('h4', { textContent: `🔥 [${pd.name}] 적대적 인수(M&A) 찬스!` }),
          h('p', { textContent: `${pd.ownerName}의 Lv.${pd.lv} 거점을 ${pd.cost}만원으로 빼앗을 수 있어요!` }),
          h('div', { className: 'bgActBtns' },
            h('button', { type: 'button', className: 'main', textContent: `적대적 인수! (-${pd.cost}만)`, onclick: () => { click(); send({ t: 'bg', k: 'ma', yes: true }); } }),
            h('button', { type: 'button', textContent: '그냥 지나가기', onclick: () => { click(); send({ t: 'bg', k: 'ma', yes: false }); } }),
          ),
        );
      }
    } else if (myTurn && st.turnStep === 'roll') {
      if (meP?.jail > 0) {
        actionCard = h('div', { className: 'bgActionCard hot' },
          h('h4', { textContent: `🌙 야근 감옥 수감 중 (남은 ${meP.jail}턴)` }),
          h('p', { textContent: '주사위 더블이 나오거나 150만원 대휴비·야근 면제권으로 즉시 복귀할 수 있어요.' }),
          h('div', { className: 'bgActBtns' },
            h('button', { type: 'button', className: 'main', textContent: '🎲 더블 탈출 도전', onclick: () => { click(); send({ t: 'bg', k: 'roll' }); } }),
            meP.cash >= 150 && h('button', { type: 'button', textContent: '💸 150만원 납부', onclick: () => { click(); send({ t: 'bg', k: 'bail' }); } }),
            meP.cards?.includes('bail') && h('button', { type: 'button', textContent: '☕ 면제권 사용', onclick: () => { click(); send({ t: 'bg', k: 'card', id: 'bail' }); } }),
          ),
        );
      } else {
        actionCard = h('div', { className: 'bgRollBox' },
          h('p', { className: 'bgTurnMsg', textContent: meP?.doubleNext ? '⚡ 더블 주사위 장전 완료! 굴려 주세요!' : '내 차례입니다! 오른쪽 손패 카드를 쓰거나 주사위를 굴리세요.' }),
          h('button', {
            type: 'button',
            className: 'main bgRollBtn',
            onclick: () => { snd('dice_roll'); send({ t: 'bg', k: 'roll' }); },
          }, meP?.doubleNext ? '🎲🎲 더블 주사위 굴리기!' : '🎲 주사위 굴리기'),
        );
      }
    } else {
      const waitTxt = pd?.kind === 'story'
        ? `📖 ${st.turnName} 사원이 [${pd.story?.title}] 선택지를 고민 중…`
        : `⏳ ${st.turnName} 사원의 차례 진행 중…`;
      actionCard = h('div', { className: 'bgWaitCard' },
        h('b', { textContent: waitTxt }),
        h('p', { textContent: ch.story || '' }),
      );
    }

    const logUl = h('ul', { className: 'bgLog' }, ...(st.log || []).slice().reverse().map((item) =>
      h('li', {}, h('em', { textContent: `${item.r}R` }), h('span', { textContent: item.t })),
    ));

    return h('div', { className: 'bgCenter' },
      topBar,
      tilePopup,
      diceEl,
      actionCard,
      logUl,
    );
  }

  function renderBoardPlay() {
    const tiles = st.tiles || [];
    const players = st.players || [];
    const owners = st.owners || {};
    const meP = players.find((p) => p.id === me.id);
    const jobs = st.jobs || {};
    const cardsMeta = st.cardsMeta || {};
    const myTurnRoll = st.ph === 'play' && st.turnId === me.id && st.turnStep === 'roll';

    // 8x8 보드 타일
    const tileEls = tiles.map((t) => {
      const [row, col] = tileGridPos(t.i);
      const o = owners[t.i];
      const here = players.filter((p) => p.pos === t.i);
      const isCorner = t.i % 7 === 0;
      const stars = o ? (o.lv === 3 ? '👑' : '★'.repeat(o.lv)) : '';
      return h('button', {
        type: 'button',
        className: `bgTile t-${t.t}${isCorner ? ' corner' : ''}${here.some((p) => p.id === st.turnId) ? ' cur' : ''}`,
        style: `grid-row:${row};grid-column:${col};${o ? `--own:${o.color}` : ''}`,
        onclick: () => { inspectTile = inspectTile === t.i ? null : t.i; render(); },
      },
        t.col && h('i', { className: 'bgBar', style: `background:${t.col}` }),
        h('span', { className: 'bgTic', textContent: t.ic }),
        h('b', { className: 'bgTnm', textContent: t.name }),
        t.price && h('small', { className: 'bgTpr', textContent: o ? stars : `${t.price}` }),
        here.length > 0 && h('div', { className: 'bgTokens' }, ...here.map((p) =>
          h('span', {
            className: `bgTok${p.id === st.turnId ? ' turn' : ''}${p.id === me.id ? ' me' : ''}`,
            style: `background:${p.color}`,
            title: p.name,
            textContent: p.name.slice(0, 1),
          }),
        )),
      );
    });

    const boardGrid = h('div', { className: 'bgGrid' }, ...tileEls, renderCenterStage());

    // 우측/하단 사원 현황 + 내 전략 카드 손패
    const pCards = h('div', { className: 'bgPlayers' }, ...players.map((p) => {
      const j = jobs[p.job];
      const isTurn = p.id === st.turnId && st.ph === 'play';
      const flags = [
        p.shield > 0 && `🛡️${p.shield}`,
        p.jail > 0 && `🌙${p.jail}`,
        p.doubleNext && '⚡',
        p.maHalf && '💼½',
        p.slowNext && '🔥-2',
      ].filter(Boolean).join(' ');
      return h('div', { className: `bgPcard${isTurn ? ' turn' : ''}${p.id === me.id ? ' me' : ''}` },
        h('div', { className: 'bgPtop' },
          h('i', { className: 'bgDot', style: `background:${p.color}` }),
          h('b', { textContent: `${p.rank === 1 ? '👑 ' : `#${p.rank} `}${p.name}` }),
          h('small', { textContent: j ? j.ic : '' }),
        ),
        h('div', { className: 'bgPstats' },
          h('span', { textContent: `💵 ${p.cash}만` }),
          h('span', { textContent: `⭐ 평판 ${p.rep}` }),
          h('span', { textContent: `🏢 ${p.props}` }),
          h('span', { className: 'worth', textContent: `가치 ${p.worth}만` }),
        ),
        flags && h('div', { className: 'bgPflags', textContent: flags }),
      );
    }));

    const hand = meP ? h('div', { className: 'bgHand' },
      h('h4', { textContent: `🃏 내 전략 카드 (${(meP.cards || []).length}/5)` }),
      !(meP.cards || []).length
        ? h('p', { className: 'bgHandEmpty', textContent: '비밀 카드 칸이나 스토리 이벤트에서 전략 카드를 얻을 수 있어요.' })
        : h('div', { className: 'bgHandList' }, ...(meP.cards || []).map((cid, idx) => {
          const cm = cardsMeta[cid];
          if (!cm) return null;
          const canUse = myTurnRoll && (cid === 'bail' ? meP.jail > 0 : meP.jail === 0);
          if (cid === 'exact' && exactPick && canUse) {
            return h('div', { className: 'bgCardPick' },
              h('b', { textContent: '🎯 이동할 칸수 선택:' }),
              h('div', { className: 'bgExactNums' }, ...[1, 2, 3, 4, 5, 6].map((n) =>
                h('button', { type: 'button', textContent: String(n), onclick: () => { click(); exactPick = false; send({ t: 'bg', k: 'card', id: 'exact', param: n }); } }),
              )),
              h('button', { type: 'button', className: 'cancel', textContent: '취소', onclick: () => { exactPick = false; render(); } }),
            );
          }
          return h('button', {
            type: 'button',
            className: `bgCardBtn${canUse ? ' usable' : ''}`,
            disabled: !canUse,
            onclick: () => {
              snd('card_swish');
              if (cid === 'exact') { exactPick = true; render(); return; }
              send({ t: 'bg', k: 'card', id: cid });
            },
          },
            h('b', { textContent: `${cm.ic} ${cm.name}` }),
            h('small', { textContent: cm.desc }),
          );
        })),
    ) : null;

    return h('div', { className: 'bgPlayLayout' },
      boardGrid,
      h('aside', { className: 'bgSide' },
        h('div', { className: 'bgSideHead' },
          h('b', { textContent: '참가 사원 현황' }),
          st.mine && h('button', { type: 'button', className: 'bgExitSm', textContent: '기권', onclick: () => { click(); send({ t: 'bg', k: 'leave' }); showBoard(false); } }),
        ),
        pCards,
        hand,
      ),
    );
  }

  function render() {
    if (!open || !overlay) return;
    let body;
    if (!st || st.ph === 'idle') {
      body = h('div', { className: 'bgEmpty' },
        h('h2', { textContent: '🎲 사옥 대서사시: 황금 사원증 원정대' }),
        h('p', { textContent: '28칸 대형 사옥 보드 · 3막 스토리 캠페인 · 18종 분기 사건 · 10종 전략 카드 · AI 동료 지원!' }),
        h('button', {
          type: 'button',
          className: 'main bgStartBtn',
          textContent: '🎲 새 보드게임 방 열기',
          onclick: () => { click(); send({ t: 'bg', k: 'open', rounds: 10 }); },
        }),
      );
    } else if (st.ph === 'open') {
      body = renderLobby();
    } else {
      body = renderBoardPlay();
    }

    overlay.replaceChildren(
      h('div', { className: 'bgModal' },
        h('header', { className: 'bgHeader' },
          h('b', { textContent: '🎲 사옥 대서사시: 황금 사원증 원정대' }),
          h('div', { className: 'bgHeadBtns' },
            h('button', { type: 'button', textContent: '사옥 보기 (접기)', onclick: () => { click(); showBoard(false); } }),
          ),
        ),
        h('div', { className: 'bgBody' }, body),
      ),
    );
  }

  function onBg(m) {
    const prevPh = st.ph;
    const prevTurn = st.turnId;
    st = m || { ph: 'idle' };
    exactPick = false;

    if (st.ev === 'start' && st.mine) {
      snd('stamp');
      G.fired?.('play:boardgame');
      showBoard(true);
    } else if (st.ev === 'turn' && st.mine && st.turnId === me.id && prevTurn !== me.id) {
      snd('chat_pop');
      if (!open) toast('🎲 보드게임 내 차례가 되었어요!', 3000);
    } else if (st.ev === 'story' && st.mine && st.turnId === me.id) {
      snd('paper');
    } else if (st.ev === 'end') {
      snd('success');
      if (st.ending?.winner?.id === me.id) G.fired?.('play:boardgame_win');
      if (st.note) toast(st.note, 5200);
    } else if (st.ev === 'open' && !st.mine) {
      toast(`🎲 ${st.by} 사원이 [사옥 대서사시 보드게임]을 열었어요! (B → 놀거리)`, 4200);
    } else if (st.note && st.mine) {
      toast(st.note, 3400);
    }

    if (st.mine && prevPh === 'idle' && st.ph !== 'idle' && !open) showBoard(true);
    else if (open) render();
    updateStatus();
  }

  net.on('bg', onBg);

  return {
    items: [{
      id: 'boardgame',
      icon: 'dice',
      n: '사옥 대서사시 보드게임',
      d: () => (st.ph === 'open'
        ? `🟢 대기실 모집 중 (${st.players?.length || 1}/6명)`
        : st.ph === 'play'
          ? `진행 중 (${st.round}/${st.maxRounds}R · ${st.chapter?.tag || ''})`
          : '28칸 대형 스토리 보드게임 · 1~6인 / AI 지원'),
      run() {
        if (net.solo) return toast('온라인 연결 후 플레이할 수 있어요.');
        if (st.ph === 'open' && !st.mine) send({ t: 'bg', k: 'join' });
        else if (st.ph === 'idle') send({ t: 'bg', k: 'open', rounds: 10 });
        showBoard(true);
      },
    }],
    state(s) {
      if (s?.bg) onBg(s.bg);
    },
    get modalOpen() { return open; },
    key(e) {
      if (e.key === 'Escape' && open) { showBoard(false); return true; }
      return false;
    },
    update() {
      if (!st || st.ph === 'idle') return;
      const left = Math.max(0, Math.ceil(((st.endsAt || 0) - Date.now()) / 1000));
      if (left === lastSec) return;
      lastSec = left;
      if (timerEl) timerEl.textContent = `${left}s`;
      if (!open) updateStatus();
    },
    reset() {
      st = { ph: 'idle' };
      lastSec = -1;
      exactPick = false;
      inspectTile = null;
      showBoard(false);
      c.status('bg', null);
    },
  };
}
