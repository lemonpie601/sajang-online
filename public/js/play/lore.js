// 사옥 도시전설 수집 도감 (12종): 낮에는 평범한 사옥 곳곳이 밤이나 공포 모드가 되면 기묘한 괴담 흔적으로 변한다.
// 수집 기록은 G.quests.recordLore(id)를 통해 사원증별로 영구 저장되며 업적·칭호와 연동된다.
import * as THREE from 'three';

export const LORE_LIST = [
  {
    id: 'l_lobby_book', floor: '1F', x: 860, z: 660, loc: '1F 로비 안내데스크', nightOnly: false,
    title: '사라진 첫 페이지의 방명록',
    dayHint: '안내데스크 구석에 낡은 검은색 방명록이 놓여 있다.',
    hint: '1층 로비 안내데스크 근처를 살펴보세요. (언제든 조사 가능)',
    text: '2019년 4월 3일 밤 11시 58분, "SC-00-0404 이서연 — 야근 연장"이라는 서명이 적혀 있다. 그 다음 페이지는 찢어져 있고, 종이 뒷면에 손톱으로 긁은 듯한 글씨가 남아 있다. "아무도 퇴근 도장을 찍어 주지 않는다."',
  },
  {
    id: 'l_mirror_lag', floor: '1F', x: 455, z: 515, loc: '1F 화장실 거울 앞', nightOnly: true,
    title: '0.5초 늦게 웃는 거울',
    dayHint: '낮에는 평범한 화장실 거울이다. 밤이나 공포 모드에 다시 와 보자.',
    hint: '1층 화장실 거울 앞 — 밤 또는 공포 모드에서만 나타납니다.',
    text: '심야에 1층 화장실 거울을 오래 들여다보면, 고개를 돌렸을 때 거울 속 인물이 0.5초 늦게 따라 움직인다는 소문이 있다. 환경미화부장도 밤에는 이 거울을 닦지 않고 천으로 덮어 둔다고 한다.',
  },
  {
    id: 'l_cafe_cup', floor: '1F', x: 785, z: 295, loc: '1F 사내 카페 구석', nightOnly: false,
    title: '식지 않는 아메리카노',
    dayHint: '카페 구석 자리에 주인 없는 종이컵이 놓여 있다.',
    hint: '1층 사내 카페 구석 자리를 조사해 보세요. (언제든 조사 가능)',
    text: '새벽마다 아무도 주문하지 않은 뜨거운 아메리카노 한 잔이 카페 구석 탁자에 놓여 있다. 컵 홀더 안쪽에는 매번 같은 문장이 적혀 있다. "새벽 4시 4분, 설탕 없이."',
  },
  {
    id: 'l_elev_btn', floor: '1F', x: 860, z: 430, loc: '1F 엘리베이터 홀', nightOnly: true,
    title: '지하 2층 버튼의 진실',
    dayHint: '엘리베이터 층수판은 B1까지만 적혀 있다. 밤이나 공포 모드에 자세히 보자.',
    hint: '1층 엘리베이터 홀 앞 — 밤 또는 공포 모드에서만 나타납니다.',
    text: '사옥 공식 도면에는 지하 1층까지만 존재한다. 하지만 새벽 4시가 넘으면 엘리베이터 패널 맨 아래에 희미한 붉은 불빛과 함께 "B2"가 잠시 깜빡인다는 목격담이 사내 익명 게시판에 올라왔다… 글은 10분 만에 삭제됐다.',
  },
  {
    id: 'l_copier_404', floor: '2F', x: 1030, z: 490, loc: '2F 복사실 근처', nightOnly: true,
    title: '04:04 자동 출력물',
    dayHint: '낮에는 조용한 복사실이다. 밤이나 공포 모드에 다시 확인해 보자.',
    hint: '2층 복사실 부근 — 밤 또는 공포 모드에서만 나타납니다.',
    text: '전원을 뽑아 둔 복합기에서 새벽 4시 4분마다 까맣게 칠해진 A4 용지 한 장이 출력된다. 빛에 비춰 보면 수백 번 겹쳐 적힌 "퇴근시켜 주세요"라는 문장이 보인다.',
  },
  {
    id: 'l_meetb_chair', floor: '2F', x: 1120, z: 315, loc: '2F 회의실 B', nightOnly: false,
    title: '회의실 B의 빈 의자',
    dayHint: '회의실 탁자 끝 의자 하나가 늘 뒤로 밀려 있다.',
    hint: '2층 회의실 B 탁자 근처를 조사해 보세요. (언제든 조사 가능)',
    text: '아무리 바르게 넣어 두어도 다음 날 아침이면 꼭 한 자리의 의자만 살짝 빠져 있다. 그 자리 바로 앞 탁자 밑에는 작은 볼펜 자국으로 "오늘 회의 안건: 제0기 폐기"라고 새겨져 있다.',
  },
  {
    id: 'l_strat_memo', floor: '2F', x: 530, z: 315, loc: '2F 전략기획실', nightOnly: false,
    title: '찢긴 조직도',
    dayHint: '전략기획실 책상 틈에 오래된 조직도 조각이 끼어 있다.',
    hint: '2층 전략기획실 안쪽을 살펴보세요. (언제든 조사 가능)',
    text: '현재 사옥 조직도는 1기부터 시작한다. 하지만 오래된 인쇄물 구석에는 희미하게 "제0기 시범 운영팀 (전원 보류)"라는 항목이 검은 마커로 덧칠되어 있다.',
  },
  {
    id: 'l_archive_00', floor: '3F', x: 1085, z: 694, loc: '3F 문서 보관실', nightOnly: false,
    title: '사번 SC-00-0404의 빈 파일',
    dayHint: '문서 보관실 서가 아래쪽에 잠금 스티커가 뜯긴 폴더가 있다.',
    hint: '3층 문서 보관실 안쪽을 조사해 보세요. (언제든 조사 가능)',
    text: '인사 파일 안은 텅 비어 있고, 증명사진이 붙어 있던 자리에 흑백 실루엣 자국만 남았다. 담당자 결재란에는 날짜 대신 "04:04"만 도장으로 찍혀 있다.',
  },
  {
    id: 'l_3f_window', floor: '3F', x: 540, z: 290, loc: '3F 특수사업부 창가', nightOnly: true,
    title: '3층 창밖을 두드리는 소리',
    dayHint: '낮에는 탁 트인 창문이다. 밤이나 공포 모드에 다시 와 보자.',
    hint: '3층 특수사업부 안쪽 — 밤 또는 공포 모드에서만 나타납니다.',
    text: '비가 오지 않는 밤에도 3층 창유리 바깥쪽에서 똑, 똑, 똑 세 번 두드리는 소리가 들린다. 바깥에는 난간도, 발 디딜 곳도 없다.',
  },
  {
    id: 'l_roof_radio', floor: 'RF', x: 884, z: 598, loc: 'RF 옥상 중계기 부근', nightOnly: true,
    title: '옥상 안테나의 심야 주파수',
    dayHint: '낮에는 바람 소리만 들린다. 밤이나 공포 모드에 귀를 기울여 보자.',
    hint: '옥상(RF) 중계기 부근 — 밤 또는 공포 모드에서만 나타납니다.',
    text: '밤에 옥상 안테나 근처에서 사내폰 라디오를 켜면, 잡음 사이로 오래된 카세트 테이프가 되감기는 소리와 함께 여성의 목소리가 들린다. "…아직 3층 불이 켜져 있네요…"',
  },
  {
    id: 'l_roof_cat', floor: 'RF', x: 435, z: 425, loc: 'RF 옥상 휴게 공간', nightOnly: false,
    title: '고양이 휴게실의 손님',
    dayHint: '옥상 구석에 누군가 남겨 둔 작은 쪽지가 바람에 흔들린다.',
    hint: '옥상(RF) 정원 벤치 부근을 살펴보세요. (언제든 조사 가능)',
    text: '"옥상 고양이 집 밥그릇은 매일 비어 있는데, CCTV에는 고양이가 찍힌 적이 한 번도 없다. 대신 새벽 4시마다 검은 우산을 쓴 사람이 밥그릇 옆에 잠깐 앉았다가 사라진다."',
  },
  {
    id: 'l_b2_server', floor: 'B2', x: 935, z: 235, loc: 'B2 침수 서버실', nightOnly: false,
    title: '꺼지지 않는 지하 2층의 기록',
    dayHint: '전원이 끊긴 서버 랙에서 붉은 LED 하나가 숨 쉬듯 깜빡인다.',
    hint: '공포 전용 맵 [B2 폐쇄 지하 기록동] 침수 서버실에서 발견할 수 있습니다.',
    text: '물기가 스며든 서버 랙 맨 아래 칸에는 단 하나의 하드디스크만 아직도 돌아가고 있다. 라벨에는 이렇게 적혀 있다. "기억해 주는 사람이 한 명이라도 남으면, 제0기는 사라지지 않는다."',
  },
];

export function createLore(c) {
  const { h, toast, snd, click, me, G } = c;
  let pane = null;
  let curFl = null;
  let filterFl = 'ALL';
  const markers = new Map(); // id -> { mesh, x, z, y, def }

  const foundSet = () => new Set(G.quests?.lore || []);
  const isEerie = () => !!(G.night || G.horror?.active);

  function clearMarkers() {
    for (const m of markers.values()) {
      m.mesh.parent?.remove(m.mesh);
      m.mesh.geometry?.dispose();
      m.mesh.material?.dispose();
    }
    markers.clear();
  }

  function rebuildMarkers() {
    clearMarkers();
    const fl = c.fl?.();
    curFl = fl?.f || null;
    if (!fl || !c.scene) return;
    const got = foundSet();
    for (const def of LORE_LIST) {
      if (def.floor !== fl.f) continue;
      const x = fl.X(def.x), z = fl.Z(def.z);
      const y = (c.space?.()?.base(x, z) || 0) + 0.04;
      const geo = new THREE.RingGeometry(0.11, 0.17, 16);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: got.has(def.id) ? 0x6ea8fe : 0xd93838,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.name = 'lore-mark';
      fl.group.add(mesh);
      markers.set(def.id, { mesh, x, z, y, def });
    }
  }

  function inspectLore(def) {
    const got = foundSet();
    const eerie = isEerie();
    if (def.nightOnly && !eerie && !got.has(def.id)) {
      snd('ui_click');
      toast(`🕯️ ${def.dayHint}`, 4200);
      return;
    }
    const isNew = G.quests?.recordLore?.(def.id);
    if (isNew) {
      snd(eerie ? 'horror_bell' : 'stamp');
      G.quests?.grantPoints?.(45, true);
      toast(`📖 도시전설 해금! 「${def.title}」 (${foundSet().size}/${LORE_LIST.length} · +45P)`, 4800);
      const mk = markers.get(def.id);
      if (mk) mk.mesh.material.color.setHex(0x6ea8fe);
    } else {
      snd('paper');
    }
    openCodex(def.id);
  }

  function openCodex(focusId = null) {
    const got = foundSet();
    const floors = ['ALL', '1F', '2F', '3F', 'RF', 'B2'];

    const render = () => {
      const curGot = foundSet();
      const filtered = filterFl === 'ALL' ? LORE_LIST : LORE_LIST.filter((x) => x.floor === filterFl);
      const cards = filtered.map((def) => {
        const unlocked = curGot.has(def.id);
        return h('article', { className: `lrCard${unlocked ? ' on' : ''}${focusId === def.id ? ' hi' : ''}` },
          h('header', {},
            h('span', { className: 'lrFl', textContent: def.floor }),
            h('b', { textContent: unlocked ? def.title : '??? (미발견 괴담)' }),
            def.nightOnly && h('em', { className: 'lrNight', textContent: '🌙 심야·공포' }),
          ),
          h('p', { textContent: unlocked ? def.text : def.hint }),
          h('small', { textContent: `위치: ${def.loc}` }),
        );
      });

      pane.set(
        h('div', { className: 'lrHead' },
          h('strong', { textContent: `수집률 ${curGot.size} / ${LORE_LIST.length}` }),
          h('small', { textContent: isEerie() ? '🌙 현재 심야/공포 — 모든 이상 현상 출현 중!' : '☀️ 현재 낮 — 심야 괴담은 밤·공포 모드에서 나타나요.' }),
        ),
        h('div', { className: 'lrTabs' }, ...floors.map((f) =>
          h('button', {
            type: 'button',
            className: filterFl === f ? 'on' : '',
            textContent: f === 'ALL' ? '전체' : f,
            onclick: () => { click(); filterFl = f; render(); },
          }),
        )),
        h('div', { className: 'lrList' }, ...cards),
      );
    };

    if (!pane) {
      pane = c.pane({
        key: 'lore',
        title: '사옥 도시전설 도감',
        cls: 'lrPane',
        onClose() { pane = null; },
      });
    }
    render();
  }

  return {
    items: [{
      id: 'lore',
      icon: 'lore',
      n: '사옥 도시전설 도감',
      d: () => `수집 ${foundSet().size}/${LORE_LIST.length} · 밤·공포 모드 이상 현상 추적`,
      solo: true,
      alone: true,
      run: () => openCodex(),
    }],
    find(put) {
      const fl = c.fl?.();
      if (!fl) return;
      const got = foundSet();
      const eerie = isEerie();
      for (const m of markers.values()) {
        if (Math.abs(m.y - me.pos.y) > 2.2) continue;
        // 이미 수집한 도시전설은 도감(B)에서 다시 읽을 수 있으므로 3D 바닥 상호작용은 더 이상 띄우지 않는다
        if (got.has(m.def.id)) continue;
        // 심야·공포 전용 괴담은 낮에 방해되지 않게 조건이 맞을 때만 띄운다
        if (m.def.nightOnly && !eerie) continue;
        put(m.x, m.z, 1.35, {
          id: `lore_${m.def.id}`,
          y: m.y + 0.65,
          label: `🕯️ 이상 현상 조사 (${m.def.loc})`,
          run: () => inspectLore(m.def),
          w: 0.55,
        });
      }
    },
    update() {
      const fl = c.fl?.();
      if (!fl) return;
      if (curFl !== fl.f) rebuildMarkers();
      const t = performance.now() / 1000;
      const got = foundSet();
      const eerie = isEerie();
      for (const m of markers.values()) {
        const unlocked = got.has(m.def.id);
        const show = !unlocked && (!m.def.nightOnly || eerie);
        m.mesh.visible = show;
        if (show) {
          m.mesh.material.opacity = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2.6 + m.x));
          const s = 0.92 + 0.14 * Math.sin(t * 2.2 + m.z);
          m.mesh.scale.set(s, s, 1);
        }
      }
    },
    reset() {
      clearMarkers();
      curFl = null;
      pane?.close(true);
      pane = null;
    },
  };
}
