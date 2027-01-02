// 사옥 현장 라이어 게임 / 사옥 현장 마피아 클라이언트
// 1F 실제 사옥 3D 공간 연동:
// - 라이어(사옥현장): 시민에게만 보이는 3D 비밀 장소 금빛 링 · 1층 탐색전 · 3D 인물 [E] 지목 · 라이어 현장 직접 방문 역전
// - 마피아(1F): 3D 로비 긴급 회의 종 · 1층 업무 포인트 4곳(단서 해금) · 3D 사건 현장 감식 · 밤 3D 접근 [E] 능력 사용
import * as THREE from 'three';

const TOPICS = ['사옥현장', '음식', '동물', '직업', '물건', '취미', '여행지'];
const ROLE_KR = { liar: '🎭 라이어', mafia: '🕶️ 마피아', police: '👮 경찰', doctor: '🩺 의사', citizen: '💼 시민' };
const LOBBY_PX = [862, 740];
const SPOT_IDS = new Set(['cafe', 'store', 'lounge', 'library', 'visitor', 'wcM', 'wcF', 'facility', 'board', 'atrium']);

function makeRingMesh(color, rIn, rOut, opacity = 0.55) {
  const g = new THREE.RingGeometry(rIn, rOut, 28);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m);
  mesh.position.y = 0.03;
  return mesh;
}

function makeBellStand() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.86, 14), new THREE.MeshLambertMaterial({ color: '#1b1d24' }));
  base.position.y = 0.43;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.06, 14), new THREE.MeshLambertMaterial({ color: '#c4a24d' }));
  top.position.y = 0.88;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#f2cb57', emissive: '#5a3d08' }));
  dome.position.y = 0.91;
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 8), new THREE.MeshLambertMaterial({ color: '#ff525c', emissive: '#7a1218' }));
  knob.position.y = 1.08;
  g.add(base, top, dome, knob);
  return g;
}

function makeCrimeProp() {
  const g = new THREE.Group();
  const matR = new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide });
  for (const rot of [Math.PI / 4, -Math.PI / 4]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.14), matR);
    strip.rotation.x = -Math.PI / 2;
    strip.rotation.z = rot;
    strip.position.y = 0.035;
    g.add(strip);
  }
  // 사건 현장 떨어진 서류가방
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.30), new THREE.MeshLambertMaterial({ color: '#2b2420' }));
  bag.position.set(0.22, 0.06, -0.12);
  bag.rotation.y = 0.55;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.34, 8), new THREE.MeshLambertMaterial({ color: '#f97316', emissive: '#5c2204' }));
  cone.position.set(-0.55, 0.17, 0.45);
  g.add(bag, cone);
  return g;
}

export function createPartyGame(c) {
  const { h, toast, snd, click, send, net, me, G, scene } = c;
  let st = { ph: 'idle' };
  let pane = null;
  let timerEl = null;
  let revealSecret = true;
  let lastSec = -1;
  let guessDraft = '';

  // 3D 사옥 오브젝트 컨테이너 (1F 활성 게임 중만 표시, 종료 시 전부 정리)
  let pgGroup = null;
  let pulseRings = [];
  let worldFloor = '';
  let lastWorldKey = '';
  let locTick = 0;
  let lastRoomId = '';
  let lastLocX = 1e9, lastLocZ = 1e9;

  function clearWorld() {
    if (!pgGroup) return;
    scene?.remove(pgGroup);
    pgGroup.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
    pgGroup = null;
    pulseRings = [];
    worldFloor = '';
    lastWorldKey = '';
  }

  function worldKey() {
    if (!st.mine || st.ph === 'idle' || st.ph === 'open' || st.ph === 'end') return '';
    return [
      me.f,
      st.mode,
      st.ph,
      st.secretSpot?.id || '',
      (st.doneTasks || []).join(','),
      st.crime ? `${st.crime.victimId}:${st.crime.x.toFixed(1)},${st.crime.z.toFixed(1)}` : '',
    ].join('|');
  }

  function syncWorld() {
    const fl = c.fl?.();
    const key = worldKey();
    if (!key || !fl || fl.f !== '1F') {
      if (pgGroup) clearWorld();
      return;
    }
    if (key === lastWorldKey && worldFloor === fl.f && pgGroup) return;
    clearWorld();
    lastWorldKey = key;
    worldFloor = fl.f;
    pgGroup = new THREE.Group();
    pgGroup.name = 'pgWorld';

    // 1) 1층 로비 중앙 소집/긴급회의 링 (+ 마피아 긴급 회의 종)
    const lx = fl.X(LOBBY_PX[0]), lz = fl.Z(LOBBY_PX[1]);
    const lobbyRing = makeRingMesh(st.mode === 'mafia' ? '#ef4444' : '#f6c959', 1.35, 1.55, 0.52);
    lobbyRing.position.set(lx, 0.03, lz);
    pgGroup.add(lobbyRing);
    pulseRings.push(lobbyRing);
    if (st.mode === 'mafia') {
      const bell = makeBellStand();
      bell.position.set(lx, 0, lz);
      pgGroup.add(bell);
    }

    // 2) 라이어(사옥현장): 시민에게만 비밀 장소에 금빛 3D 표식 표시
    if (st.mode === 'liar' && st.secretSpot) {
      const sx = fl.X(st.secretSpot.px), sz = fl.Z(st.secretSpot.py);
      const ring = makeRingMesh('#fbbf24', 0.95, 1.2, 0.72);
      ring.position.set(sx, 0.04, sz);
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.45, 2.5, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
      );
      pillar.position.set(sx, 1.28, sz);
      pgGroup.add(ring, pillar);
      pulseRings.push(ring);
    }

    // 3) 마피아 낮: 1층 미완료 업무 포인트 3D 청록 링
    if (st.mode === 'mafia' && st.ph === 'discuss' && !st.dead) {
      const doneSet = new Set(st.doneTasks || []);
      for (const t of st.tasks || []) {
        if (doneSet.has(t.id)) continue;
        const tx = fl.X(t.px), tz = fl.Z(t.py);
        const r = makeRingMesh('#38bdf8', 0.72, 0.92, 0.65);
        r.position.set(tx, 0.035, tz);
        pgGroup.add(r);
        pulseRings.push(r);
      }
    }

    // 4) 마피아 3D 사건 현장 (간밤 탈락 위치)
    if (st.mode === 'mafia' && st.crime) {
      const cr = makeCrimeProp();
      cr.position.set(st.crime.x, 0, st.crime.z);
      const ring = makeRingMesh('#ef4444', 1.0, 1.18, 0.62);
      ring.position.set(st.crime.x, 0.032, st.crime.z);
      pgGroup.add(cr, ring);
      pulseRings.push(ring);
    }

    scene?.add(pgGroup);
  }

  function moveToLobby() {
    if (me.f !== '1F') G.go?.('1F');
    const fl = c.fl?.(), S = c.space?.();
    if (!fl || !S || fl.f !== '1F') return;
    const [sx, sz] = S.snap(fl.X(LOBBY_PX[0]) + (Math.random() - 0.5) * 1.4, fl.Z(LOBBY_PX[1]) + 1.5);
    me.pos.set(sx, 0, sz);
    me.vel.set(0, 0, 0);
    c.sendNow?.();
    toast('1층 로비 회의장으로 이동했어요.', 1800);
  }

  function reportLoc(force = false) {
    if (!st.mine || st.ph === 'idle' || st.ph === 'open' || st.ph === 'end' || me.f !== '1F') return;
    const fl = c.fl?.();
    if (!fl) return;
    const rm = fl.roomAt(me.pos.x, me.pos.z);
    const rId = rm?.id || 'lobby';
    const rName = rm?.name || '1층 로비';
    const moved = Math.hypot(me.pos.x - lastLocX, me.pos.z - lastLocZ) > 3.2;
    if (!force && rId === lastRoomId && !moved) return;
    lastRoomId = rId;
    lastLocX = me.pos.x;
    lastLocZ = me.pos.z;
    send({ t: 'pg', k: 'loc', r: rId, n: rName, x: +me.pos.x.toFixed(2), z: +me.pos.z.toFixed(2) });
  }

  function applyNightAtmosphere() {
    const on = st.mine && st.mode === 'mafia' && st.ph === 'night';
    document.body.classList.toggle('pgNight', !!on);
  }

  function updateStatusBar() {
    if (!st || st.ph === 'idle') return c.status('pg', null);
    const label = st.mode === 'mafia' ? '사옥 마피아' : '사옥 라이어';
    const left = Math.max(0, Math.ceil(((st.endsAt || 0) - Date.now()) / 1000));
    if (!st.mine) {
      if (st.ph === 'open') {
        c.status('pg', `🕵️ ${label} 모집 중 (${st.players?.length || 1}명)`, {
          sub: '1층 사옥 현장 추리!',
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
      scout: '🚶 1층 현장 탐색',
      night: `🌙 ${st.day}일차 밤 (1F)`,
      discuss: st.mode === 'mafia' ? `☀️ ${st.day}일차 1F 탐색·토론` : '☀️ 1층 로비 토론',
      vote: `🗳️ 지목 투표 (${st.votedN}/${st.aliveN})`,
      guess: '🎯 라이어 역전 기회',
      end: '게임 종료',
    }[st.ph] || '';
    const subTxt = st.dead ? '관전 중' : (me.f !== '1F' && st.ph !== 'open' ? '⚠️ 1층으로 이동하세요!' : ROLE_KR[st.myRole] || '');
    c.status('pg', `🕵️ ${label} · ${phTxt} (${left}초)`, {
      sub: subTxt,
      hot: st.ph === 'vote' || st.ph === 'night' || st.ph === 'guess' || st.ph === 'scout',
      go: { text: '창 열기', run: openPane },
    });
  }

  function renderPane(note = '') {
    if (!pane) return;
    if (!st || st.ph === 'idle') {
      pane.set(
        h('div', { className: 'pgBox' },
          h('p', { className: 'pgLead', textContent: '1층 사옥 전체를 무대로 뛰며 즐기는 3D 현장 심리전!' }),
          h('div', { className: 'pgModeGrid' },
            h('button', { type: 'button', className: 'main', onclick: () => { click(); send({ t: 'pg', k: 'open', mode: 'liar', topic: '사옥현장' }); } },
              h('b', { textContent: '🏢 사옥 현장 라이어' }),
              h('small', { textContent: '3~12명 · 1층 비밀 장소 탐색 + [E] 지목' }),
            ),
            h('button', { type: 'button', className: 'main', onclick: () => { click(); send({ t: 'pg', k: 'open', mode: 'mafia' }); } },
              h('b', { textContent: '🕶️ 사옥 현장 마피아' }),
              h('small', { textContent: '4~12명 · 1층 업무 단서 · 사건 현장 감식 · 로비 종' }),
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
          h('button', { type: 'button', className: st.mode === 'liar' ? 'on' : '', textContent: '현장 라이어 (3+)', onclick: () => { click(); send({ t: 'pg', k: 'mode', mode: 'liar', topic: st.topic || '사옥현장' }); } }),
          h('button', { type: 'button', className: st.mode === 'mafia' ? 'on' : '', textContent: '현장 마피아 (4+)', onclick: () => { click(); send({ t: 'pg', k: 'mode', mode: 'mafia' }); } }),
        ),
        st.mode === 'liar' && h('div', { className: 'pgTopics' }, ...TOPICS.map((t) =>
          h('button', {
            type: 'button',
            className: (st.topic || '사옥현장') === t ? 'on' : '',
            textContent: t === '사옥현장' ? '🏢 사옥현장 (추천)' : t,
            onclick: () => { click(); send({ t: 'pg', k: 'mode', mode: 'liar', topic: t }); },
          }),
        )),
      ) : null;

      const list = h('div', { className: 'pgMembers' }, ...(st.players || []).map((p) =>
        h('span', { className: p.id === st.host ? 'host' : '' }, p.id === st.host ? `👑 ${p.name}` : p.name),
      ));

      pane.set(
        h('div', { className: 'pgTop' }, h('b', { textContent: st.mode === 'mafia' ? '🕶️ 사옥 현장 마피아 모집' : '🏢 사옥 현장 라이어 모집' }), timerEl),
        cfg,
        list,
        h('p', { className: 'pgNote', textContent: note || `현재 ${st.players.length}명 대기 중 (최소 ${minN}명 · 시작 시 1층 집결)` }),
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

    const secretCard = st.mine && st.myRole ? h('div', { className: `pgSecret ${st.myRole}${revealSecret ? '' : ' blur'}` },
      h('div', { className: 'pgSecHead' },
        h('strong', { textContent: revealSecret ? (ROLE_KR[st.myRole] || st.myRole) : '🔒 역할 숨김 (눌러서 확인)' }),
        h('button', { type: 'button', textContent: revealSecret ? '숨기기' : '보기', onclick: () => { click(); revealSecret = !revealSecret; renderPane(note); } }),
      ),
      revealSecret && h('p', { textContent: st.mySecret }),
      revealSecret && st.policeLog?.length ? h('div', { className: 'pgPolLog' }, ...st.policeLog.map((l) => h('small', { textContent: l }))) : null,
      revealSecret && st.clues?.length ? h('div', { className: 'pgPolLog' }, ...st.clues.map((l) => h('small', { textContent: l }))) : null,
    ) : null;

    // 1층 현장 진행 요약(마피아 업무 / 사건 현장 / 로비 이동)
    let fieldBox = null;
    if (st.mine && st.ph !== 'end') {
      const doneSet = new Set(st.doneTasks || []);
      const taskHint = st.mode === 'mafia' && st.ph === 'discuss' && !st.dead
        ? h('small', { className: 'pgFieldHint', textContent: `📋 1층 업무 ${doneSet.size}/4 (2개 완료 시 CCTV 단서) · ${st.crime ? `🚨 [${st.crime.roomName}] 사건 현장 감식 가능` : '🔔 로비 중앙 종으로 긴급 회의'}` })
        : st.mode === 'liar' && st.ph === 'scout'
          ? h('small', { className: 'pgFieldHint', textContent: st.myRole === 'liar' ? '👀 다른 사원들이 어느 1층 방으로 향하는지 관찰하세요!' : `✨ 1층 [${st.secretSpot?.name}]의 금빛 표식을 확인하되 티 내지 마세요!` })
          : st.mode === 'mafia' && st.ph === 'night'
            ? h('small', { className: 'pgFieldHint', textContent: '🌙 1층에서 대상에게 다가가 [E]를 누르거나 아래에서 지목하세요.' })
            : null;
      fieldBox = h('div', { className: 'pgFieldBar' },
        taskHint,
        h('button', { type: 'button', className: 'pgMoveBtn', textContent: me.f === '1F' ? '🏢 1층 로비 중앙으로' : '🏢 1층 게임 현장으로 이동', onclick: () => { click(); moveToLobby(); } }),
      );
    }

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
    if (st.ph === 'scout' && isHost) {
      extra = h('div', { className: 'cmBtns' },
        h('button', { type: 'button', className: 'main', textContent: '탐색 마치고 바로 토론', onclick: () => { click(); send({ t: 'pg', k: 'skipScout' }); } }),
      );
    } else if (st.ph === 'discuss' && isHost) {
      extra = h('div', { className: 'cmBtns' },
        h('button', { type: 'button', className: 'main', textContent: '토론 마치고 바로 투표', onclick: () => { click(); send({ t: 'pg', k: 'skipDiscuss' }); } }),
      );
    } else if (st.ph === 'guess' && st.myRole === 'liar') {
      const inp = h('input', {
        type: 'text', maxLength: 30, value: guessDraft,
        placeholder: st.isField ? '방 이름 입력 (또는 직접 1층 방에 가서 [E]!)' : '제시어를 정확히 입력하세요!',
        autocomplete: 'off',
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
        h('b', { textContent: `${st.mode === 'mafia' ? `🕶️ 현장 마피아 ${st.day}일차` : `🏢 라이어 [${st.topic}]`}` }),
        timerEl,
      ),
      secretCard,
      fieldBox,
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
      title: '사옥 현장 라이어 · 마피아',
      cls: 'pgPane',
      onClose() { pane = null; },
    });
    renderPane();
  }

  function onPg(m) {
    const prevPh = st.ph;
    st = m || { ph: 'idle' };
    applyNightAtmosphere();
    syncWorld();
    if (st.ev === 'start' && st.mine) {
      revealSecret = true;
      snd('stamp');
      G.fired?.('play:party');
      if (me.f !== '1F') moveToLobby();
      reportLoc(true);
      if (!pane) openPane();
    } else if (st.ev === 'night' && st.mine) {
      snd('switch');
      reportLoc(true);
    } else if (st.ev === 'voted' && st.votedId) {
      c.stamp(st.votedId, '👉 지목!', 2.6);
      snd('stamp');
    } else if (st.ev === 'task' || st.ev === 'clue') {
      snd('success');
      if (st.note) toast(st.note, 4200);
    } else if (st.ev === 'end') {
      snd('success');
      if (st.winners?.includes(me.id)) G.fired?.('play:party_win');
      if (st.note) toast(st.note, 5000);
    } else if (st.ev === 'open' && !st.mine) {
      toast(`🕵️ ${st.by} 사원이 ${st.mode === 'mafia' ? '사옥 현장 마피아' : '사옥 현장 라이어'}를 열었어요! (B → 놀거리)`, 4200);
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
      n: '사옥 현장 라이어 / 마피아',
      d: () => (st.ph === 'open'
        ? `🟢 모집 중 (${st.players?.length || 1}명 · ${st.mode === 'mafia' ? '현장 마피아' : '현장 라이어'})`
        : st.ph !== 'idle'
          ? `진행 중 (${st.mode === 'mafia' ? '현장 마피아' : '현장 라이어'})`
          : '1층 사옥 전체를 누비는 3D 현장 심리 추리전'),
      run() {
        if (st.ph === 'open' && !st.mine) send({ t: 'pg', k: 'join' });
        openPane();
      },
    }],
    state(s) {
      if (s?.pg) onPg(s.pg);
    },
    // 3D 사옥 현장 상호작용 ([E] 키 / 모바일 버튼)
    find(put) {
      if (!st.mine || st.dead || me.f !== '1F') return;
      const fl = c.fl?.();
      if (!fl) return;

      // 1) 마피아 낮: 1층 로비 긴급 회의 종
      if (st.mode === 'mafia' && st.ph === 'discuss') {
        const lx = fl.X(LOBBY_PX[0]), lz = fl.Z(LOBBY_PX[1]);
        put(lx, lz, 2.4, {
          id: 'pg_bell', y: 1.15, w: -0.9,
          label: '🔔 긴급 회의 종 울리기 (투표 소집)',
          run: () => { click(); send({ t: 'pg', k: 'bell' }); },
        });
        // 2) 마피아 낮: 1층 업무 포인트
        const doneSet = new Set(st.doneTasks || []);
        for (const t of st.tasks || []) {
          if (doneSet.has(t.id)) continue;
          const tx = fl.X(t.px), tz = fl.Z(t.py);
          put(tx, tz, 2.3, {
            id: `pg_${t.id}`, y: 1.0, w: -0.8,
            label: `📋 업무 처리: ${t.name}`,
            run: () => { click(); send({ t: 'pg', k: 'task', id: t.id }); },
          });
        }
        // 3) 마피아 낮: 3D 사건 현장 감식
        if (st.crime && !st.crime.inspected) {
          put(st.crime.x, st.crime.z, 2.5, {
            id: 'pg_crime', y: 0.7, w: -1.1,
            label: `🔍 사건 현장 감식 (${st.crime.victimName} 습격 지점)`,
            run: () => { click(); send({ t: 'pg', k: 'inspect' }); },
          });
        }
      }

      // 4) 투표 단계: 3D 사원에게 다가가 직접 [E]로 지목
      if (st.ph === 'vote') {
        const aliveIds = new Set((st.players || []).filter((p) => !p.dead).map((p) => p.id));
        for (const e of c.here(5.5)) {
          if (!aliveIds.has(e.id)) continue;
          put(e.pos.x, e.pos.z, 4.5, {
            id: `pg_v_${e.id}`, y: e.pos.y + 1.35, w: -0.95,
            label: `👉 ${e.prof.name} 사원 지목 투표`,
            run: () => { click(); send({ t: 'pg', k: 'vote', to: e.id }); toast(`${e.prof.name} 사원에게 투표했어요.`, 1800); },
          });
        }
      }

      // 5) 마피아 밤: 1층에서 대상에게 다가가 직접 [E]로 능력 사용
      if (st.mode === 'mafia' && st.ph === 'night' && ['mafia', 'police', 'doctor'].includes(st.myRole)) {
        const aliveIds = new Set((st.players || []).filter((p) => !p.dead).map((p) => p.id));
        const actLabel = { mafia: '🗡️ 습격하기', police: '🔍 조사하기', doctor: '🩺 보호하기' }[st.myRole];
        for (const e of c.here(6.0)) {
          if (!aliveIds.has(e.id)) continue;
          put(e.pos.x, e.pos.z, 5.2, {
            id: `pg_n_${e.id}`, y: e.pos.y + 1.35, w: -1.0,
            label: `${actLabel}: ${e.prof.name}`,
            run: () => { click(); send({ t: 'pg', k: 'night', to: e.id }); },
          });
        }
      }

      // 6) 사옥현장 라이어 역전 기회: 직접 1층 방으로 달려가 [E]로 외치기
      if (st.mode === 'liar' && st.ph === 'guess' && st.myRole === 'liar' && st.isField) {
        const rm = fl.roomAt(me.pos.x, me.pos.z);
        if (rm && SPOT_IDS.has(rm.id)) {
          put(me.pos.x, me.pos.z, 2.0, {
            id: 'pg_spot_guess', y: me.pos.y + 1.2, w: -1.2,
            label: `🎯 여기가 비밀 장소다! (${rm.name})`,
            run: () => { click(); send({ t: 'pg', k: 'spotGuess', spotId: rm.id }); },
          });
        }
      }
    },
    update(dt) {
      if (!st || st.ph === 'idle') return;
      if (st.mine) {
        syncWorld();
        if ((locTick += dt) >= 0.85) {
          locTick = 0;
          reportLoc(false);
        }
        if (pulseRings.length) {
          const s = 1 + 0.06 * Math.sin(performance.now() * 0.004);
          for (let i = 0; i < pulseRings.length; i++) pulseRings[i].scale.set(s, 1, s);
        }
      }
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
      lastRoomId = '';
      clearWorld();
      document.body.classList.remove('pgNight');
      c.status('pg', null);
      pane?.close(true);
      pane = null;
    },
  };
}
