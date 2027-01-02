// 글룸헤이븐: 망각의 지하성 — 육각 타일 TRPG 전술 던전 크롤러 클라이언트
// 1~4인 온라인 협동 + AI 동료 지원 · 5장 연속 캠페인 · 카드 상/하단 전술 조합 · SVG 헥스 보드

const CLASS_ORDER = ['guardian', 'rogue', 'mage', 'cleric'];
const ELEM_META = [
  ['fire', '🔥', '불'],
  ['ice', '❄️', '얼음'],
  ['bolt', '⚡', '번개'],
  ['dark', '🌑', '어둠'],
];
const HEX_SIZE = 34;
const SQRT3 = Math.sqrt(3);
const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}, children = []) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'textContent') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, String(v));
  }
  for (const ch of children) if (ch) el.append(ch);
  return el;
}

function hexToPx(q, r) {
  return [HEX_SIZE * SQRT3 * (q + r / 2), HEX_SIZE * 1.5 * r];
}

function hexPoints(cx, cy, rad = HEX_SIZE - 1.5) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30);
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function elemBadge(id) {
  const m = ELEM_META.find((e) => e[0] === id);
  return m ? `${m[1]}${m[2]}` : id;
}

export function createBoardGame(c) {
  const { h, toast, snd, click, send, net, me, G } = c;
  let st = { ph: 'idle' };
  let overlay = null;
  let timerEl = null;
  let lastSec = -1;
  let open = false;
  let planPick = []; // 계획 단계에서 고른 카드 ID 최대 2장 ([0]이 이니셔티브)
  let inspectText = '';
  let showDiscard = false;

  function ensureOverlay() {
    if (overlay) return overlay;
    overlay = h('div', { id: 'bgOverlay', hidden: true, role: 'dialog', 'aria-label': '글룸헤이븐: 망각의 지하성 보드게임' });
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

  function getMeHero() {
    return (st.heroes || []).find((x) => x.id === me.id && !x.ai) || null;
  }

  function getCardDef(clsId, cid) {
    return st.classes?.[clsId]?.cards?.find((x) => x.id === cid) || null;
  }

  function isMyTurn() {
    return st.ph === 'turn' && st.curSlot?.kind === 'hero' && st.curSlot.id === me.id;
  }

  function updateStatus() {
    if (!st || st.ph === 'idle') return c.status('bg', null);
    const left = Math.max(0, Math.ceil(((st.endsAt || 0) - Date.now()) / 1000));
    if (!st.mine) {
      if (st.ph === 'open') {
        c.status('bg', `⚔️ 글룸헤이븐 원정대 모집 중 (${st.heroes?.length || 1}/4명)`, {
          sub: '육각 타일 TRPG 던전 크롤러 · 같이 모험할까요?',
          go: { text: '참가', run: () => { send({ t: 'bg', k: 'join' }); showBoard(true); } },
        });
      } else {
        c.status('bg', null);
      }
      return;
    }
    if (open) return c.status('bg', null);
    const meH = getMeHero();
    const hot = (st.ph === 'plan' && meH && !meH.exhausted && !meH.planned) || isMyTurn();
    const head = st.ph === 'open'
      ? `⚔️ 던전 원정 대기실 (${st.heroes?.length || 1}/4명)`
      : st.ph === 'camp'
        ? `🏕️ 야영지 정비 (${st.scenario?.tag || ''})`
        : st.ph === 'end'
          ? (st.win ? '👑 던전 캠페인 클리어!' : '💀 원정대 후퇴')
          : `⚔️ ${st.scenario?.tag || '던전'} · R${st.round}${isMyTurn() ? ' · 내 차례!' : st.ph === 'plan' ? ' · 카드 선택' : ''}`;
    c.status('bg', head, {
      sub: st.ph === 'plan' || st.ph === 'turn' ? `${st.scenario?.title || ''} (${left}초)` : '눌러서 던전 보드 열기',
      hot,
      go: { text: '보드 열기', run: () => showBoard(true) },
    });
  }

  /* ── 1. 로비 화면 ── */
  function renderLobby() {
    const isHost = st.host === me.id;
    const myH = getMeHero();
    const classes = st.classes || {};
    const heroes = st.heroes || [];
    const scenarios = st.scenarios || [];

    const scenList = h('div', { className: 'ghScenGrid' }, ...scenarios.map((sc, i) =>
      h('button', {
        type: 'button',
        className: `ghScenBtn${st.scenIdx === i ? ' on' : ''}`,
        disabled: !isHost,
        onclick: () => { click(); send({ t: 'bg', k: 'scen', scen: sc.id }); },
      },
        h('em', { textContent: sc.tag }),
        h('b', { textContent: sc.title }),
      ),
    ));

    const classGrid = h('div', { className: 'ghClassGrid' }, ...CLASS_ORDER.map((cid) => {
      const cls = classes[cid];
      if (!cls) return null;
      const picked = myH?.cls === cid;
      const sig = cls.cards.slice(0, 3).map((x) => `${x.name}(${x.init})`).join(' · ');
      return h('button', {
        type: 'button',
        className: `ghClassCard${picked ? ' on' : ''}`,
        style: `--cls-c:${cls.color}`,
        disabled: !st.mine,
        onclick: () => { click(); send({ t: 'bg', k: 'cls', cls: cid }); },
      },
        h('div', { className: 'ghClassTop' },
          h('span', { className: 'ghClassIc', textContent: cls.ic }),
          h('div', null,
            h('b', { textContent: cls.name }),
            h('small', { textContent: `HP ${cls.maxHp} · 고유 카드 ${cls.cards.length}장` }),
          ),
        ),
        h('p', { className: 'ghClassDesc', textContent: cls.desc }),
        h('div', { className: 'ghClassSig', textContent: `대표 카드: ${sig}` }),
      );
    }));

    const roster = h('div', { className: 'ghRoster' }, ...heroes.map((u) => {
      const cls = classes[u.cls];
      return h('div', { className: `ghRosterItem${u.id === me.id ? ' me' : ''}` },
        h('i', { className: 'ghDot', style: `background:${u.color}` }),
        h('b', { textContent: `${u.id === st.host ? '👑 ' : ''}${u.name}` }),
        h('span', { textContent: cls ? `${cls.ic} ${cls.name} (HP ${cls.maxHp})` : '' }),
      );
    }));

    return h('div', { className: 'ghLobby' },
      h('div', { className: 'ghLobbyHero' },
        h('em', { textContent: 'GLOOMHAVEN-INSPIRED TACTICAL HEX DUNGEON CRAWLER · 5-CHAPTER CAMPAIGN' }),
        h('h2', { textContent: '⚔️ 글룸헤이븐: 망각의 지하성' }),
        h('p', { textContent: '육각 타일 던전에서 매 라운드 행동 카드 2장을 골라 이니셔티브와 상단·하단 전술을 조합하는 정통 협동 보드게임! 혼자서도 AI 동료와 5장 연속 스토리를 공략할 수 있어요.' }),
        h('div', { className: 'ghRulePills' },
          h('span', { textContent: '🃏 상단/하단 2카드 전술' }),
          h('span', { textContent: '🎲 20장 공격 보정 덱' }),
          h('span', { textContent: '🔥❄️⚡🌑 4원소 공명' }),
          h('span', { textContent: '🚪 숨겨진 방 개방' }),
          h('span', { textContent: '🏕️ 야영지 이벤트 & 상점' }),
        ),
      ),
      h('div', { className: 'ghLobbySec' },
        h('h3', { textContent: `시작 시나리오 선택 ${isHost ? '(호스트)' : ''}` }),
        scenList,
      ),
      h('div', { className: 'ghLobbySec' },
        h('h3', { textContent: '내 영웅 클래스 선택 (고유 8장 카드 덱)' }),
        classGrid,
      ),
      h('div', { className: 'ghLobbySec' },
        h('div', { className: 'ghSecHead' },
          h('h3', { textContent: `원정대 파티 (${heroes.length}/4명)` }),
          isHost ? h('div', { className: 'ghAiBtns' },
            h('button', {
              type: 'button',
              disabled: heroes.length >= 4,
              onclick: () => { click(); send({ t: 'bg', k: 'addAi' }); },
              textContent: '+ AI 동료 추가',
            }),
            h('button', {
              type: 'button',
              disabled: !heroes.some((u) => u.ai),
              onclick: () => { click(); send({ t: 'bg', k: 'remAi' }); },
              textContent: '- AI 제거',
            }),
          ) : null,
        ),
        roster,
      ),
      h('div', { className: 'ghLobbyFoot' },
        !st.mine ? h('button', {
          type: 'button', className: 'ghBtn pri',
          onclick: () => { click(); send({ t: 'bg', k: 'join' }); },
          textContent: '⚔️ 원정대 참가하기',
        }) : null,
        isHost ? h('button', {
          type: 'button', className: 'ghBtn pri',
          onclick: () => { click(); send({ t: 'bg', k: 'start' }); },
          textContent: heroes.length === 1 ? '⚔️ 단독 출정 (1인 시작)' : `⚔️ ${heroes.length}인 원정대 던전 출정!`,
        }) : (st.mine ? h('span', { className: 'ghWait', textContent: '호스트가 원정을 시작하길 기다리는 중…' }) : null),
        st.mine ? h('button', {
          type: 'button', className: 'ghBtn',
          onclick: () => { click(); send({ t: 'bg', k: 'leave' }); showBoard(false); },
          textContent: '파티 나가기',
        }) : null,
      ),
    );
  }

  /* ── 2. SVG 육각 타일 던전 맵 ── */
  function renderHexMap() {
    const cells = st.cells || [];
    const heroes = (st.heroes || []).filter((u) => !u.exhausted);
    const monsters = (st.monsters || []).filter((m) => m.hp > 0);
    const aimSet = new Set(st.aim?.hexes || []);
    const aimType = st.aim?.act?.type || '';
    const activeHeroId = st.curSlot?.kind === 'hero' ? st.curSlot.id : null;
    const activeMonKind = st.curSlot?.kind === 'mon' ? st.curSlot.id : null;

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const coords = cells.map((cell) => {
      const [x, y] = hexToPx(cell.q, cell.r);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      return { cell, x, y };
    });
    if (!coords.length) { minX = -100; maxX = 100; minY = -100; maxY = 100; }
    const padX = HEX_SIZE * 1.45;
    const padY = HEX_SIZE * 1.55;
    const vb = `${(minX - padX).toFixed(1)} ${(minY - padY).toFixed(1)} ${(maxX - minX + padX * 2).toFixed(1)} ${(maxY - minY + padY * 2).toFixed(1)}`;

    const onCellClick = (q, r, info) => {
      const key = `${q},${r}`;
      if (st.aim && aimSet.has(key)) {
        click();
        send({ t: 'bg', k: 'hex', q, r });
      } else if (info) {
        inspectText = info;
        render();
      }
    };

    const defs = svgEl('defs', {}, [
      svgEl('radialGradient', { id: 'ghFloorGrad', cx: '45%', cy: '35%', r: '70%' }, [
        svgEl('stop', { offset: '0%', 'stop-color': '#2b3347' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#1a202e' }),
      ]),
      svgEl('radialGradient', { id: 'ghObsGrad', cx: '40%', cy: '35%', r: '68%' }, [
        svgEl('stop', { offset: '0%', 'stop-color': '#141720' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#090b10' }),
      ]),
      svgEl('radialGradient', { id: 'ghDoorGrad', cx: '50%', cy: '50%', r: '65%' }, [
        svgEl('stop', { offset: '0%', 'stop-color': '#6e4e18' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#35250c' }),
      ]),
    ]);

    const tileGroup = svgEl('g', { class: 'ghHexTiles' });
    for (const { cell, x, y } of coords) {
      const key = `${cell.q},${cell.r}`;
      const isAim = aimSet.has(key);
      let fill = 'url(#ghFloorGrad)';
      let stroke = '#3b4764';
      let glyph = '';
      let info = `타일 (${cell.q},${cell.r}) · 방 ${cell.room + 1}`;

      if (cell.t === 'obs') {
        fill = 'url(#ghObsGrad)';
        stroke = '#232838';
        glyph = '🪨';
        info = '바위 장애물 (이동 불가 · 도약으로 통과 가능)';
      } else if (cell.t === 'door') {
        if (!cell.opened) {
          fill = 'url(#ghDoorGrad)';
          stroke = '#f5c04f';
          glyph = '🚪';
          info = '닫힌 던전 문 (이동해서 밟으면 다음 방과 스토리가 열립니다!)';
        } else {
          stroke = '#8f7236';
          glyph = '▫️';
          info = '열린 통로';
        }
      } else if (cell.t === 'trap' && !cell.used) {
        fill = '#3c1e24';
        stroke = '#d9534f';
        glyph = '⚠️';
        info = `가시 함정 (밟거나 밀쳐지면 피해 ${cell.dmg || 2})`;
      } else if (cell.t === 'chest' && !cell.used) {
        fill = '#352c18';
        stroke = '#e8b948';
        glyph = '🧰';
        info = `보물 상자 (밟으면 +${cell.gold || 15}G · +8 XP)`;
      } else if (cell.t === 'shrine' && !cell.used) {
        fill = '#18362a';
        stroke = '#3dd68c';
        glyph = '💚';
        info = `치유 제단 (밟으면 HP +${cell.heal || 3} · 독 해제)`;
      }

      const cls = `ghHex${isAim ? ` aim aim-${aimType}` : ''}${cell.t === 'door' && !cell.opened ? ' doorClosed' : ''}`;
      const g = svgEl('g', {
        class: cls,
        onclick: () => onCellClick(cell.q, cell.r, info),
      }, [
        svgEl('polygon', {
          points: hexPoints(x, y),
          fill,
          stroke,
          'stroke-width': isAim ? 2.8 : (cell.t === 'door' && !cell.opened ? 2.2 : 1.3),
        }),
        glyph ? svgEl('text', {
          x, y: y + 6, 'text-anchor': 'middle', 'font-size': cell.t === 'door' && !cell.opened ? '18' : '15',
          'pointer-events': 'none', textContent: glyph,
        }) : null,
      ]);

      if (isAim) {
        g.append(svgEl('polygon', {
          class: 'ghAimRing',
          points: hexPoints(x, y, HEX_SIZE - 4.5),
          fill: aimType === 'attack' ? 'rgba(239,68,68,0.28)' : aimType === 'healAlly' ? 'rgba(52,211,153,0.28)' : 'rgba(59,130,246,0.28)',
          stroke: aimType === 'attack' ? '#ff6b6b' : aimType === 'healAlly' ? '#4ade80' : '#60a5fa',
          'stroke-width': 2.2,
          'pointer-events': 'none',
        }));
      }
      tileGroup.append(g);
    }

    // 유닛(영웅 + 몬스터) 렌더링
    const unitGroup = svgEl('g', { class: 'ghHexUnits' });

    for (const m of monsters) {
      const [x, y] = hexToPx(m.q, m.r);
      const key = `${m.q},${m.r}`;
      const isAim = aimSet.has(key);
      const isActive = activeMonKind === m.kind;
      const pct = Math.max(0, Math.min(1, m.hp / Math.max(1, m.maxHp)));
      const slot = (st.order || []).find((o) => o.kind === 'mon' && o.id === m.kind);
      const sh = (m.baseShield || 0) + (m.shield || 0);
      const statuses = [
        sh > 0 ? `🛡️${sh}` : '',
        m.poison ? '🩸' : '',
        m.stun ? '💫' : '',
        m.immobilize ? '🕸️' : '',
      ].filter(Boolean).join('');
      const info = `${m.ic} ${m.name}${m.boss ? ' [BOSS]' : m.elite ? ' [정예]' : ''} · HP ${m.hp}/${m.maxHp}${sh ? ` · 방패 ${sh}` : ''}${slot ? ` · 이번 행동: [${slot.init}] ${slot.label}` : ''}`;

      const mg = svgEl('g', {
        class: `ghUnit ghMon${isAim ? ' targetable' : ''}${isActive ? ' active' : ''}`,
        onclick: () => onCellClick(m.q, m.r, info),
      }, [
        isActive ? svgEl('circle', { cx: x, cy: y, r: 22, fill: 'none', stroke: '#f87171', 'stroke-width': 2.5, 'stroke-dasharray': '5 3' }) : null,
        svgEl('circle', {
          cx: x, cy: y - 2, r: m.boss ? 19 : 16,
          fill: m.boss ? '#45122b' : m.elite ? '#3b1e10' : '#2a161b',
          stroke: isAim ? '#ff5555' : (m.boss ? '#f43f5e' : m.elite ? '#f59e0b' : '#b91c1c'),
          'stroke-width': m.boss || isAim ? 2.6 : 1.8,
        }),
        svgEl('text', { x, y: y + 4, 'text-anchor': 'middle', 'font-size': m.boss ? '18' : '16', 'pointer-events': 'none', textContent: m.ic }),
        // HP 바
        svgEl('rect', { x: x - 18, y: y + 14, width: 36, height: 6, rx: 3, fill: '#0b0e16', stroke: '#334155', 'stroke-width': 0.8 }),
        svgEl('rect', { x: x - 17, y: y + 15, width: Math.max(2, 34 * pct), height: 4, rx: 2, fill: m.boss ? '#f43f5e' : '#ef4444' }),
        svgEl('text', { x, y: y + 27, 'text-anchor': 'middle', 'font-size': '8.5', fill: '#fecaca', 'font-weight': '700', 'pointer-events': 'none', textContent: `${m.hp}/${m.maxHp}` }),
        statuses ? svgEl('text', { x, y: y - 19, 'text-anchor': 'middle', 'font-size': '9.5', 'pointer-events': 'none', textContent: statuses }) : null,
      ]);
      unitGroup.append(mg);
    }

    for (const u of heroes) {
      const [x, y] = hexToPx(u.q, u.r);
      const key = `${u.q},${u.r}`;
      const isAim = aimSet.has(key);
      const isActive = activeHeroId === u.id;
      const pct = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));
      const statuses = [
        u.shield > 0 ? `🛡️${u.shield}` : '',
        u.invisible ? '🧥' : '',
        u.strengthen ? '✨' : '',
        u.poison ? '🩸' : '',
        u.stun ? '💫' : '',
        u.immobilize ? '🕸️' : '',
      ].filter(Boolean).join('');
      const info = `${u.ic} ${u.name} (Lv.${u.level}) · HP ${u.hp}/${u.maxHp} · 손패 ${u.handCount} · 버림 ${u.discardCount} · 골드 ${u.gold}G`;

      const hg = svgEl('g', {
        class: `ghUnit ghHero${isAim ? ' targetable' : ''}${isActive ? ' active' : ''}`,
        onclick: () => onCellClick(u.q, u.r, info),
      }, [
        isActive ? svgEl('circle', { cx: x, cy: y - 2, r: 22, fill: 'none', stroke: '#fbbf24', 'stroke-width': 2.8, 'stroke-dasharray': '6 3' }) : null,
        svgEl('circle', {
          cx: x, cy: y - 2, r: 16.5,
          fill: '#111827',
          stroke: isAim ? '#4ade80' : (isActive ? '#fbbf24' : u.color),
          'stroke-width': isActive || isAim ? 2.8 : 2.2,
        }),
        svgEl('text', { x, y: y + 4, 'text-anchor': 'middle', 'font-size': '16', 'pointer-events': 'none', textContent: u.ic }),
        svgEl('rect', { x: x - 18, y: y + 14, width: 36, height: 6, rx: 3, fill: '#0b0e16', stroke: '#334155', 'stroke-width': 0.8 }),
        svgEl('rect', { x: x - 17, y: y + 15, width: Math.max(2, 34 * pct), height: 4, rx: 2, fill: '#22c55e' }),
        svgEl('text', { x, y: y + 27, 'text-anchor': 'middle', 'font-size': '8.5', fill: '#e2e8f0', 'font-weight': '700', 'pointer-events': 'none', textContent: u.name.slice(0, 6) }),
        statuses ? svgEl('text', { x, y: y - 20, 'text-anchor': 'middle', 'font-size': '9.5', 'pointer-events': 'none', textContent: statuses }) : null,
      ]);
      unitGroup.append(hg);
    }

    const svg = svgEl('svg', { class: 'ghHexSvg', viewBox: vb, preserveAspectRatio: 'xMidYMid meet' }, [defs, tileGroup, unitGroup]);

    // 조준 안내 배너
    let aimBanner = null;
    if (st.aim) {
      const msg = aimType === 'move'
        ? '🗺️ 보드의 파란 육각 타일을 클릭해 이동하세요!'
        : aimType === 'healAlly'
          ? '💚 보드의 초록 육각 타일(아군)을 클릭해 치유하세요!'
          : `⚔️ 보드의 붉은 적을 클릭해 공격하세요! (남은 대상 ${st.aim.targetsLeft}명)`;
      aimBanner = h('div', { className: `ghAimBanner type-${aimType}` },
        h('span', { textContent: msg }),
        h('button', { type: 'button', textContent: '선택 취소', onclick: () => { click(); send({ t: 'bg', k: 'cancelAim' }); } }),
      );
    }

    return h('div', { className: 'ghMapWrap' },
      aimBanner,
      inspectText ? h('div', { className: 'ghInspectBar' },
        h('span', { textContent: inspectText }),
        h('button', { type: 'button', textContent: '✕', onclick: () => { inspectText = ''; render(); } }),
      ) : null,
      svg,
      h('div', { className: 'ghMapLegend' },
        h('span', { textContent: '🚪 문(밟아서 개방)' }),
        h('span', { textContent: '⚠️ 함정' }),
        h('span', { textContent: '🧰 보물' }),
        h('span', { textContent: '💚 제단' }),
        h('span', { textContent: '🪨 장애물' }),
      ),
    );
  }

  /* ── 3. 상단 이니셔티브 & 원소 공명 바 ── */
  function renderTopHud() {
    const elems = st.elements || {};
    const left = Math.max(0, Math.ceil(((st.endsAt || 0) - Date.now()) / 1000));
    timerEl = h('span', { className: 'ghTimer', textContent: `${left}s` });

    const elemStrip = h('div', { className: 'ghElems', title: '원소 공명: 강함/약함 상태일 때 원소 소비 스킬이 대폭 강화됩니다' },
      ...ELEM_META.map(([id, ic, nm]) => {
        const lv = elems[id] || 0;
        return h('span', {
          className: `ghElem lv${lv}`,
          title: `${nm}: ${lv === 2 ? '강함(소비 가능)' : lv === 1 ? '약함(소비 가능)' : '없음'}`,
          textContent: `${ic}${lv === 2 ? '강' : lv === 1 ? '약' : ''}`,
        });
      }),
    );

    const orderStrip = st.ph === 'turn' && st.order?.length
      ? h('div', { className: 'ghOrderStrip' },
        ...st.order.map((o, idx) => h('div', {
          className: `ghOrderChip ${o.kind}${idx === st.orderIdx ? ' now' : ''}${idx < st.orderIdx ? ' done' : ''}`,
          title: o.label ? `${o.name}: ${o.label}` : o.name,
        },
          h('b', { className: 'ghInitNum', textContent: String(o.init) }),
          h('span', { textContent: `${o.ic} ${o.name}` }),
          o.label ? h('small', { textContent: o.label }) : (o.longRest ? h('small', { textContent: '긴 휴식' }) : null),
        )),
      )
      : h('div', { className: 'ghOrderHint', textContent: st.ph === 'plan' ? '🃏 카드 계획 단계 — 모든 원정대원이 이번 라운드에 쓸 카드 2장을 동시에 선택합니다 (첫 카드가 행동 순서!)' : '' });

    return h('div', { className: 'ghTopHud' },
      h('div', { className: 'ghHudRow1' },
        h('div', { className: 'ghScenMeta' },
          h('span', { className: 'ghRoundTag', textContent: `R${st.round}` }),
          h('b', { textContent: `${st.scenario?.tag || ''} · ${st.scenario?.title || ''}` }),
          h('small', { textContent: `목표: ${st.scenario?.goal || ''}` }),
        ),
        h('div', { className: 'ghHudRight' },
          elemStrip,
          st.ph === 'plan' || st.ph === 'turn' ? timerEl : null,
        ),
      ),
      orderStrip,
    );
  }

  /* ── 4. 하단 글룸헤이븐 분할 행동 카드 트레이 ── */
  function renderCardHalfMeta(act) {
    const tags = [];
    if (act.burn) tags.push('🔥소각');
    if (act.elem) tags.push(`${elemBadge(act.elem)} 충전`);
    if (act.consume) tags.push(`${elemBadge(act.consume)} 소비`);
    return tags.length ? h('div', { className: 'ghHalfTags' }, ...tags.map((t) => h('span', { textContent: t }))) : null;
  }

  function renderActionTray() {
    const meH = getMeHero();
    if (!meH) return h('div', { className: 'ghTrayEmpty', textContent: '관전 모드로 던전 전투를 지켜보고 있습니다.' });
    if (meH.exhausted) return h('div', { className: 'ghTrayEmpty', textContent: '💀 탈진 상태입니다. 동료들이 시나리오를 클리어할 때까지 응원해 주세요!' });

    // A) 계획 단계 (손패에서 2장 선택 또는 긴 휴식)
    if (st.ph === 'plan') {
      if (meH.planned) {
        return h('div', { className: 'ghTrayWait' },
          h('b', { textContent: meH.longRest ? '🏕️ 긴 휴식을 선택했습니다.' : '✅ 행동 카드 2장을 제출했습니다!' }),
          h('small', { textContent: '다른 원정대원들의 선택이 끝나면 이니셔티브 순서대로 라운드가 시작됩니다.' }),
        );
      }

      const handIds = meH.hand || [];
      planPick = planPick.filter((id) => handIds.includes(id));
      const canLongRest = (meH.discardCount || 0) >= 2;
      const needRest = handIds.length < 2;
      const leadCard = planPick[0] ? getCardDef(meH.cls, planPick[0]) : null;

      return h('div', { className: 'ghTray' },
        h('div', { className: 'ghTrayBar' },
          h('div', { className: 'ghTrayInfo' },
            h('b', { textContent: needRest ? '손패가 2장 미만입니다 — 긴 휴식으로 카드를 회수하세요!' : `🃏 이번 라운드에 사용할 카드 2장 선택 (${planPick.length}/2)` }),
            h('small', {
              textContent: leadCard
                ? `선두 이니셔티브: [${leadCard.init}] ${leadCard.name} · 손패 ${meH.handCount} / 버림 ${meH.discardCount} / 소각 ${meH.burnedCount}`
                : `첫 번째 고른 카드의 숫자가 행동 순서(낮을수록 먼저!) · 손패 ${meH.handCount} / 버림 ${meH.discardCount} / 소각 ${meH.burnedCount}`,
            }),
          ),
          h('div', { className: 'ghTrayBtns' },
            h('button', {
              type: 'button',
              className: 'ghBtn pri',
              disabled: planPick.length !== 2,
              onclick: () => {
                click();
                snd('card_swish');
                const chosen = [...planPick];
                planPick = [];
                send({ t: 'bg', k: 'pick', cards: chosen });
              },
              textContent: '⚔️ 카드 2장 확정',
            }),
            h('button', {
              type: 'button',
              className: `ghBtn${needRest ? ' warn' : ''}`,
              disabled: !canLongRest,
              title: '버린 카드 중 1장을 소각하고 나머지를 전부 손패로 회수 + HP +2 회복 + 아이템 재충전 (이니셔티브 99)',
              onclick: () => { click(); planPick = []; send({ t: 'bg', k: 'longRest' }); },
              textContent: `🏕️ 긴 휴식 (버림 ${meH.discardCount})`,
            }),
            meH.discardCount > 0 ? h('button', {
              type: 'button',
              className: 'ghBtn sm',
              onclick: () => { click(); showDiscard = !showDiscard; render(); },
              textContent: showDiscard ? '버린 카드 닫기' : `버린 카드 보기 (${meH.discardCount})`,
            }) : null,
          ),
        ),
        showDiscard && meH.discard?.length ? h('div', { className: 'ghDiscardBar' },
          h('small', { textContent: `버린 더미: ${meH.discard.map((id) => getCardDef(meH.cls, id)?.name || id).join(', ')}` }),
        ) : null,
        h('div', { className: 'ghHandGrid' }, ...handIds.map((cid) => {
          const card = getCardDef(meH.cls, cid);
          if (!card) return null;
          const idx = planPick.indexOf(cid);
          return h('button', {
            type: 'button',
            className: `ghSplitCard${idx >= 0 ? ' picked' : ''}${idx === 0 ? ' lead' : ''}`,
            onclick: () => {
              click();
              if (idx >= 0) planPick.splice(idx, 1);
              else if (planPick.length < 2) planPick.push(cid);
              else planPick = [planPick[1], cid];
              render();
            },
          },
            h('div', { className: 'ghCardHead' },
              h('span', { className: 'ghCardInit', textContent: String(card.init) }),
              h('b', { textContent: card.name }),
              idx >= 0 ? h('em', { className: 'ghPickOrder', textContent: idx === 0 ? '1번(선두)' : '2번' }) : null,
            ),
            h('div', { className: 'ghCardHalf top' },
              h('span', { className: 'ghHalfLbl', textContent: '상단' }),
              h('p', { textContent: card.top.label }),
              renderCardHalfMeta(card.top),
            ),
            h('div', { className: 'ghCardHalf bot' },
              h('span', { className: 'ghHalfLbl', textContent: '하단' }),
              h('p', { textContent: card.bot.label }),
              renderCardHalfMeta(card.bot),
            ),
          );
        })),
      );
    }

    // B) 턴 단계
    if (st.ph === 'turn') {
      if (!isMyTurn()) {
        const who = st.curSlot ? `${st.curSlot.ic} ${st.curSlot.name}` : '다음 유닛';
        return h('div', { className: 'ghTrayWait' },
          h('b', { textContent: `⏳ ${who}의 차례가 진행 중입니다…` }),
          st.curSlot?.label ? h('small', { textContent: `몬스터 행동 카드: [${st.curSlot.init}] ${st.curSlot.label}` }) : null,
        );
      }

      const used = st.turnUsed || { topCard: null, botCard: null, burned: [] };
      const picked = meH.picked || [];
      const aim = st.aim;
      const items = (meH.items || []).map((id) => (st.shop || []).find((x) => x.id === id)).filter(Boolean);

      return h('div', { className: 'ghTray myTurn' },
        h('div', { className: 'ghTrayBar' },
          h('div', { className: 'ghTrayInfo' },
            h('b', { textContent: '⚔️ 내 차례! 한 카드의 [상단] + 다른 카드의 [하단]을 조합해 실행하세요' }),
            h('small', {
              textContent: `상단: ${used.topCard ? '완료' : '미사용'} · 하단: ${used.botCard ? '완료' : '미사용'} (또는 언제든 기본 공격 2 / 기본 이동 2 사용 가능)`,
            }),
          ),
          h('div', { className: 'ghTrayBtns' },
            ...items.map((it) => {
              const spent = (meH.usedItems || []).includes(it.id);
              return h('button', {
                type: 'button',
                className: `ghBtn sm item${spent ? ' spent' : ''}`,
                disabled: spent,
                title: `${it.name}: ${it.desc}`,
                onclick: () => { click(); snd('switch'); send({ t: 'bg', k: 'item', id: it.id }); },
                textContent: `${it.ic} ${it.name}`,
              });
            }),
            h('button', {
              type: 'button',
              className: 'ghBtn warn',
              onclick: () => { click(); send({ t: 'bg', k: 'endTurn' }); },
              textContent: '턴 종료 →',
            }),
          ),
        ),
        h('div', { className: 'ghPlayPair' }, ...picked.map((cid) => {
          const card = getCardDef(meH.cls, cid);
          if (!card) return null;
          const topDisabled = !!used.topCard || used.botCard === cid;
          const botDisabled = !!used.botCard || used.topCard === cid;
          const topAiming = aim?.cardId === cid && aim?.half === 'top';
          const botAiming = aim?.cardId === cid && aim?.half === 'bot';

          return h('div', { className: 'ghPlayCard' },
            h('div', { className: 'ghCardHead' },
              h('span', { className: 'ghCardInit', textContent: String(card.init) }),
              h('b', { textContent: card.name }),
            ),
            h('div', { className: `ghPlayHalf top${used.topCard === cid ? ' used' : ''}${topAiming ? ' aiming' : ''}` },
              h('button', {
                type: 'button',
                className: 'ghHalfMain',
                disabled: topDisabled,
                onclick: () => { click(); send({ t: 'bg', k: 'prep', cardId: cid, half: 'top', basic: false }); },
              },
                h('span', { className: 'ghHalfLbl', textContent: '상단 행동' }),
                h('strong', { textContent: card.top.label }),
                renderCardHalfMeta(card.top),
              ),
              h('button', {
                type: 'button',
                className: 'ghBasicBtn',
                disabled: topDisabled,
                title: '상단 행동 대신 기본 근접 공격 2 실행',
                onclick: () => { click(); send({ t: 'bg', k: 'prep', cardId: cid, half: 'top', basic: true }); },
                textContent: '기본 ⚔️2',
              }),
            ),
            h('div', { className: `ghPlayHalf bot${used.botCard === cid ? ' used' : ''}${botAiming ? ' aiming' : ''}` },
              h('button', {
                type: 'button',
                className: 'ghHalfMain',
                disabled: botDisabled,
                onclick: () => { click(); send({ t: 'bg', k: 'prep', cardId: cid, half: 'bot', basic: false }); },
              },
                h('span', { className: 'ghHalfLbl', textContent: '하단 행동' }),
                h('strong', { textContent: card.bot.label }),
                renderCardHalfMeta(card.bot),
              ),
              h('button', {
                type: 'button',
                className: 'ghBasicBtn',
                disabled: botDisabled,
                title: '하단 행동 대신 기본 이동 2 실행',
                onclick: () => { click(); send({ t: 'bg', k: 'prep', cardId: cid, half: 'bot', basic: true }); },
                textContent: '기본 👣2',
              }),
            ),
          );
        })),
      );
    }

    return null;
  }

  /* ── 5. 우측 사이드바 (스토리 · 파티 상태 · 전투 로그) ── */
  function renderSidebar() {
    const heroes = st.heroes || [];
    const logs = [...(st.log || [])].reverse();

    return h('aside', { className: 'ghSide' },
      h('div', { className: 'ghStoryBox' },
        h('em', { textContent: '📜 던전 연대기' }),
        h('p', { textContent: st.storyBanner || '' }),
      ),
      h('div', { className: 'ghPartyBox' },
        h('h4', { textContent: '원정대 현황' }),
        ...heroes.map((u) => {
          const pct = Math.max(0, Math.min(100, Math.round((u.hp / Math.max(1, u.maxHp)) * 100)));
          const active = st.curSlot?.kind === 'hero' && st.curSlot.id === u.id;
          return h('div', { className: `ghHeroRow${active ? ' active' : ''}${u.exhausted ? ' dead' : ''}` },
            h('div', { className: 'ghHeroHead' },
              h('span', { textContent: `${u.ic} ${u.name}` }),
              h('em', { textContent: u.exhausted ? '탈진' : `Lv.${u.level} · ${u.gold}G` }),
            ),
            h('div', { className: 'ghHpBar' },
              h('div', { className: 'ghHpFill', style: `width:${pct}%;background:${u.color}` }),
              h('span', { textContent: `HP ${u.hp}/${u.maxHp}` }),
            ),
            h('div', { className: 'ghHeroMeta' },
              h('span', { textContent: `🃏 손패 ${u.handCount} · 버림 ${u.discardCount} · 소각 ${u.burnedCount}` }),
              st.ph === 'plan' && !u.exhausted ? h('b', { className: u.planned ? 'ok' : 'wait', textContent: u.planned ? '✓ 준비' : '선택 중' }) : null,
            ),
          );
        }),
      ),
      h('div', { className: 'ghLogBox' },
        h('h4', { textContent: '전투 기록' }),
        h('div', { className: 'ghLogList' }, ...logs.map((l) =>
          h('div', { className: 'ghLogItem' },
            h('em', { textContent: `R${l.r}` }),
            h('span', { textContent: l.t }),
          ),
        )),
      ),
    );
  }

  /* ── 6. 야영지 (로드 스토리 이벤트 + 장비 상점 + 다음 시나리오) ── */
  function renderCamp() {
    const isHost = st.host === me.id;
    const meH = getMeHero();
    const ev = st.roadEvent;
    const shop = st.shop || [];
    const nextSc = (st.scenarios || [])[st.scenIdx + 1];

    return h('div', { className: 'ghCamp' },
      h('div', { className: 'ghCampHead' },
        h('em', { textContent: `🏕️ ${st.scenario?.tag || ''} 클리어 · 야영지 정비` }),
        h('h2', { textContent: `${st.scenario?.title || ''} 정복 완료!` }),
        h('p', { textContent: st.storyBanner || '' }),
      ),
      ev ? h('div', { className: 'ghRoadCard' },
        h('em', { textContent: '📜 여정 이벤트 (ROAD EVENT)' }),
        h('h3', { textContent: ev.title }),
        h('p', { textContent: ev.text || ev.desc || '' }),
        ev.resolved
          ? h('div', { className: 'ghRoadDone', textContent: `✅ 결과: ${ev.resolved}` })
          : h('div', { className: 'ghRoadChoices' }, ...ev.choices.map((ch) =>
            h('button', {
              type: 'button',
              className: 'ghBtn',
              disabled: !isHost,
              onclick: () => { click(); snd('paper'); send({ t: 'bg', k: 'road', choice: ch.id }); },
              textContent: ch.label,
            }),
          )),
        !ev.resolved && !isHost ? h('small', { className: 'ghWait', textContent: '호스트가 여정 이벤트 선택지를 고르고 있습니다…' }) : null,
      ) : null,
      h('div', { className: 'ghShopSec' },
        h('div', { className: 'ghSecHead' },
          h('h3', { textContent: '🛒 원정대 장비 상점 (시나리오당 1회 사용 · 긴 휴식 시 재충전)' }),
          meH ? h('b', { className: 'ghGoldPill', textContent: `내 보유 골드: 💰 ${meH.gold}G · Lv.${meH.level} (${meH.xp} XP)` }) : null,
        ),
        h('div', { className: 'ghShopGrid' }, ...shop.map((it) => {
          const owned = meH?.items?.includes(it.id);
          const canBuy = meH && !owned && meH.gold >= it.cost;
          return h('div', { className: `ghShopItem${owned ? ' owned' : ''}` },
            h('div', { className: 'ghShopTop' },
              h('b', { textContent: `${it.ic} ${it.name}` }),
              h('span', { textContent: owned ? '보유 중' : `${it.cost}G` }),
            ),
            h('p', { textContent: it.desc }),
            h('button', {
              type: 'button',
              className: `ghBtn sm${canBuy ? ' pri' : ''}`,
              disabled: !canBuy,
              onclick: () => { click(); snd('stamp'); send({ t: 'bg', k: 'shop', id: it.id }); },
              textContent: owned ? '✓ 장착 완료' : (canBuy ? '구매하기' : '골드 부족'),
            }),
          );
        })),
      ),
      h('div', { className: 'ghCampFoot' },
        isHost ? h('button', {
          type: 'button',
          className: 'ghBtn pri',
          onclick: () => { click(); snd('stamp'); send({ t: 'bg', k: 'nextScen' }); },
          textContent: nextSc ? `🗺️ 다음 장 출정: ${nextSc.tag} ${nextSc.title} →` : '🗺️ 다음 시나리오 출정 →',
        }) : h('span', { className: 'ghWait', textContent: '장비를 정비하세요! 호스트가 다음 장으로 출정할 수 있습니다.' }),
      ),
    );
  }

  /* ── 7. 엔딩 화면 ── */
  function renderEnd() {
    const isHost = st.host === me.id;
    const heroes = st.heroes || [];
    return h('div', { className: 'ghEnd' },
      h('div', { className: `ghEndCard${st.win ? ' win' : ' lose'}` },
        h('em', { textContent: st.win ? 'CAMPAIGN VICTORY' : 'PARTY EXHAUSTED' }),
        h('h2', { textContent: st.win ? '👑 망각의 지하성 완전 정복!' : `💀 ${st.scenario?.tag || ''} 원정 실패` }),
        h('p', { textContent: st.storyBanner || '' }),
        h('div', { className: 'ghEndStats' }, ...heroes.map((u) =>
          h('div', { className: 'ghEndHero' },
            h('b', { textContent: `${u.ic} ${u.name}` }),
            h('span', { textContent: `Lv.${u.level} · ${u.xp} XP · 💰 ${u.gold}G · 장비 ${u.items?.length || 0}개` }),
          ),
        )),
        h('div', { className: 'ghEndBtns' },
          !st.win && isHost ? h('button', {
            type: 'button', className: 'ghBtn pri',
            onclick: () => { click(); send({ t: 'bg', k: 'retry' }); },
            textContent: '🔄 이 시나리오 재도전 (골드·XP 유지)',
          }) : null,
          h('button', {
            type: 'button', className: st.win ? 'ghBtn pri' : 'ghBtn',
            onclick: () => { click(); send({ t: 'bg', k: 'open', scen: 1 }); },
            textContent: '⚔️ 새 캠페인 열기',
          }),
          h('button', {
            type: 'button', className: 'ghBtn',
            onclick: () => { click(); showBoard(false); },
            textContent: '창 닫기',
          }),
        ),
      ),
    );
  }

  /* ── 메인 렌더러 ── */
  function render() {
    if (!overlay || !open) return;
    timerEl = null;
    let body;

    if (!st || st.ph === 'idle') {
      body = h('div', { className: 'ghIdle' },
        h('h2', { textContent: '⚔️ 글룸헤이븐: 망각의 지하성' }),
        h('p', { textContent: '육각 타일 던전과 행동 카드 전술로 즐기는 정통 협동 TRPG 보드게임입니다.' }),
        h('button', {
          type: 'button', className: 'ghBtn pri',
          onclick: () => { click(); send({ t: 'bg', k: 'open', scen: 1 }); },
          textContent: '⚔️ 새 던전 원정대 모집 열기',
        }),
      );
    } else if (st.ph === 'open') {
      body = renderLobby();
    } else if (st.ph === 'camp') {
      body = renderCamp();
    } else if (st.ph === 'end') {
      body = renderEnd();
    } else {
      body = h('div', { className: 'ghArena' },
        renderTopHud(),
        h('div', { className: 'ghMainGrid' },
          h('div', { className: 'ghBoardCol' },
            renderHexMap(),
            renderActionTray(),
          ),
          renderSidebar(),
        ),
      );
    }

    overlay.replaceChildren(
      h('div', { className: 'ghModal' },
        h('header', { className: 'ghHeader' },
          h('b', { textContent: '⚔️ 글룸헤이븐: 망각의 지하성' }),
          h('div', { className: 'ghHeadBtns' },
            st.ph !== 'idle' && st.ph !== 'open' && st.mine ? h('button', {
              type: 'button',
              textContent: '원정 포기',
              onclick: () => { click(); send({ t: 'bg', k: 'leave' }); showBoard(false); },
            }) : null,
            h('button', { type: 'button', textContent: '사옥 보기 (접기)', onclick: () => { click(); showBoard(false); } }),
          ),
        ),
        h('div', { className: 'ghBody' }, body),
      ),
    );
  }

  function onBg(m) {
    const prevPh = st.ph;
    const prevCur = st.curSlot?.id;
    st = m || { ph: 'idle' };

    if (st.ph !== 'plan') planPick = [];
    if (st.ev === 'start' && st.mine) {
      snd('stamp');
      G.fired?.('play:boardgame');
      showBoard(true);
    } else if (st.ev === 'hit') {
      snd('dice_roll');
    } else if (st.ev === 'turn' && isMyTurn() && prevCur !== me.id) {
      snd('chat_pop');
      if (!open) toast('⚔️ 던전 보드게임 내 차례가 되었어요!', 3000);
    } else if (st.ev === 'plan' && prevPh !== 'plan' && st.mine) {
      snd('card_swish');
    } else if (st.ev === 'camp') {
      snd('success');
      if (st.note) toast(st.note, 4500);
    } else if (st.ev === 'end') {
      snd(st.win ? 'success' : 'error');
      if (st.win && st.mine) G.fired?.('play:boardgame_win');
      if (st.note) toast(st.note, 5200);
    } else if (st.ev === 'open' && !st.mine) {
      toast(`⚔️ ${st.by} 사원이 [글룸헤이븐: 망각의 지하성] 원정대를 열었어요! (B → 놀거리)`, 4200);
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
      n: '글룸헤이븐: 망각의 지하성',
      d: () => (st.ph === 'open'
        ? `🟢 원정대 모집 중 (${st.heroes?.length || 1}/4명)`
        : st.ph === 'plan' || st.ph === 'turn'
          ? `진행 중 (${st.scenario?.tag || ''} · R${st.round})`
          : st.ph === 'camp'
            ? `🏕️ 야영지 정비 중 (${st.scenario?.tag || ''})`
            : '육각 타일 TRPG 던전 크롤러 · 5장 캠페인 · 1~4인/AI'),
      run() {
        if (net.solo) return toast('온라인 연결 후 플레이할 수 있어요.');
        if (st.ph === 'open' && !st.mine) send({ t: 'bg', k: 'join' });
        else if (st.ph === 'idle') send({ t: 'bg', k: 'open', scen: 1 });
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
      planPick = [];
      inspectText = '';
      showDiscard = false;
      showBoard(false);
      c.status('bg', null);
    },
  };
}
