// 사옥 도시전설 수집 도감 (12종):
// - 수첩 대신 3D 공포 환경 유도(깜빡이는 붉은 기운 + 공간 음향)로 자연스럽게 이상 현상을 발견하게 한다.
// - 발견 시 팝업으로 몰입을 깨지 않고 짧은 시네마 자막과 음향으로 괴담을 전달한다.
import * as THREE from 'three';

let loreGlowTex = null;
function getLoreGlowTex() {
  if (loreGlowTex) return loreGlowTex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 96;
  const g = cv.getContext('2d');
  const rg = g.createRadialGradient(48, 48, 0, 48, 48, 46);
  rg.addColorStop(0, 'rgba(255,255,255,0.85)');
  rg.addColorStop(0.35, 'rgba(255,255,255,0.32)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, 96, 96);
  loreGlowTex = new THREE.CanvasTexture(cv);
  return loreGlowTex;
}

export const LORE_LIST = [
  {
    id: 'l_lobby_book', floor: '1F', x: 860, z: 660, loc: '1F 안내데스크', nightOnly: false,
    title: '찢긴 첫 페이지',
    text: '"04:04 이서연 야근 연장." 뒷면에 손톱으로 긁힌 글씨 — "아무도 퇴근 도장을 찍어 주지 않는다."',
  },
  {
    id: 'l_mirror_lag', floor: '1F', x: 455, z: 515, loc: '1F 화장실 거울', nightOnly: true,
    title: '0.5초 늦은 거울',
    text: '밤에 고개를 돌리면 거울 속 내가 0.5초 늦게 따라 웃는다. 미화부장도 밤엔 이 거울을 보지 않는다.',
  },
  {
    id: 'l_cafe_cup', floor: '1F', x: 785, z: 295, loc: '1F 사내 카페', nightOnly: false,
    title: '식지 않는 커피',
    text: '새벽마다 주인 없는 뜨거운 아메리카노가 놓여 있다. 컵 홀더 안쪽: "04:04, 설탕 없이."',
  },
  {
    id: 'l_elev_btn', floor: '1F', x: 860, z: 430, loc: '1F 엘리베이터 홀', nightOnly: true,
    title: '없는 B2 버튼',
    text: '도면엔 B1까지만 있다. 하지만 새벽 4시엔 패널 맨 아래 "B2"가 붉게 깜빡인다.',
  },
  {
    id: 'l_copier_404', floor: '2F', x: 1030, z: 490, loc: '2F 복사실', nightOnly: true,
    title: '04:04 출력물',
    text: '전원을 뽑은 복합기에서 새까만 종이가 나온다. 빛에 비추면 수백 번 겹친 한 문장. "퇴근시켜 주세요."',
  },
  {
    id: 'l_meetb_chair', floor: '2F', x: 1120, z: 315, loc: '2F 회의실 B', nightOnly: false,
    title: '늘 빠진 의자',
    text: '매일 정리해도 끝자리 의자 하나가 빠져 있다. 탁자 밑 볼펜 자국 — "안건: B2 영구 폐쇄."',
  },
  {
    id: 'l_strat_memo', floor: '2F', x: 530, z: 315, loc: '2F 전략기획실', nightOnly: false,
    title: '검게 칠한 조직도',
    text: '조직도 맨 아래 검은 마커로 지워진 한 줄. "심야 전산 이관반 — 전원 보류."',
  },
  {
    id: 'l_archive_00', floor: '3F', x: 1085, z: 694, loc: '3F 문서 보관실', nightOnly: false,
    title: 'ERR-0404 빈 파일',
    text: '증명사진 자리에 흑백 실루엣만 남았다. 결재란엔 날짜 대신 "04:04" 도장만 찍혀 있다.',
  },
  {
    id: 'l_3f_window', floor: '3F', x: 540, z: 290, loc: '3F 특수사업부', nightOnly: true,
    title: '3층 창밖 노크',
    text: '난간도 없는 3층 유리창 바깥에서 밤마다 똑, 똑, 똑 세 번 두드리는 소리가 난다.',
  },
  {
    id: 'l_roof_radio', floor: 'RF', x: 884, z: 598, loc: 'RF 옥상 중계기', nightOnly: true,
    title: '심야 주파수',
    text: '밤에 옥상 안테나 근처에서 잡음 너머 목소리가 새어 나온다. "…아직 3층 불이 켜져 있네요…"',
  },
  {
    id: 'l_roof_cat', floor: 'RF', x: 435, z: 425, loc: 'RF 옥상 정원', nightOnly: false,
    title: '밥그릇 옆의 손님',
    text: '고양이는 CCTV에 한 번도 안 찍혔다. 대신 새벽 4시마다 검은 우산을 쓴 누군가가 앉아 있다 사라진다.',
  },
  {
    id: 'l_b2_server', floor: 'B2', x: 935, z: 235, loc: 'B2 침수 서버실', nightOnly: false,
    title: '꺼지지 않는 디스크',
    text: '전원이 끊긴 서버 맨 아래 칸에서 홀로 돌아가는 디스크. "한 명이라도 기억하면 이 기록은 사라지지 않는다."',
  },
];

export function createLore(c) {
  const { h, toast, snd, click, me, G } = c;
  let pane = null;
  let curFl = null;
  let filterFl = 'ALL';
  let cueT = 3.5;
  let cachedLoreLen = -1, cachedFound = new Set();
  const markers = new Map(); // id -> { mesh, x, z, y, def }

  const foundSet = () => {
    const arr = G.quests?.lore || [];
    if (arr.length !== cachedLoreLen) { cachedLoreLen = arr.length; cachedFound = new Set(arr); }
    return cachedFound;
  };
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
    for (const def of LORE_LIST) {
      if (def.floor !== fl.f) continue;
      const x = fl.X(def.x), z = fl.Z(def.z);
      const y = (c.space?.()?.base(x, z) || 0) + 0.03;
      const geo = new THREE.PlaneGeometry(0.92, 0.92);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        map: getLoreGlowTex(),
        color: 0xc81c28,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.name = 'lore-mark';
      fl.group.add(mesh);
      markers.set(def.id, { mesh, x, z, y, def });
    }
  }

  // 발견 시 큰 창을 띄워 몰입을 깨지 않고, 3D 화면 그대로 시네마 자막 + 오싹한 효과음으로 전달
  function inspectLore(def) {
    const isNew = G.quests?.recordLore?.(def.id);
    const eerie = isEerie();
    if (isNew) {
      snd(eerie ? 'horror_stinger' : 'horror_bell', { gain: 0.65 });
      G.quests?.grantPoints?.(45, true);
      G.horror?.flash?.(true, 180);
      const count = foundSet().size;
      if (G.horror?.active) {
        G.horror.subtitle(`괴담 수집 (${count}/${LORE_LIST.length}) · ${def.title}`, def.text, 6200);
      } else {
        toast(`🕯️ [${def.title}] ${def.text} (+45P · ${count}/${LORE_LIST.length})`, 6500);
      }
      const mk = markers.get(def.id);
      if (mk) mk.mesh.visible = false;
      if (pane) openCodex(def.id);
    }
  }

  function openCodex(focusId = null) {
    const floors = ['ALL', '1F', '2F', '3F', 'RF', 'B2'];

    const render = () => {
      const curGot = foundSet();
      const filtered = filterFl === 'ALL' ? LORE_LIST : LORE_LIST.filter((x) => x.floor === filterFl);
      const cards = filtered.map((def) => {
        const unlocked = curGot.has(def.id);
        return h('article', { className: `lrCard${unlocked ? ' on' : ''}${focusId === def.id ? ' hi' : ''}` },
          h('header', {},
            h('span', { className: 'lrFl', textContent: def.floor }),
            h('b', { textContent: unlocked ? def.title : `🔒 미확인 이상 현상` }),
            def.nightOnly && h('em', { className: 'lrNight', textContent: '🌙 심야·공포' }),
          ),
          unlocked
            ? h('p', { textContent: def.text })
            : h('small', { textContent: `${def.loc} 부근 · 붉은 불빛과 소리를 따라가세요` }),
        );
      });

      pane.set(
        h('div', { className: 'lrHead' },
          h('strong', { textContent: `사옥 도시전설 ${curGot.size} / ${LORE_LIST.length}` }),
          h('small', { textContent: isEerie() ? '🌙 붉은 기운과 소리가 새는 곳을 조사하세요.' : '☀️ 일부 괴담은 밤·공포 모드에서만 붉게 나타납니다.' }),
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
        title: '도시전설 도감',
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
      d: () => `${foundSet().size}/${LORE_LIST.length} 수집 · 붉은 기운·소리 추적`,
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
        if (got.has(m.def.id)) continue;
        if (m.def.nightOnly && !eerie) continue;
        put(m.x, m.z, 1.35, {
          id: `lore_${m.def.id}`,
          y: m.y + 0.65,
          label: `🕯️ 이상 현상 조사`,
          run: () => inspectLore(m.def),
          w: 0.55,
        });
      }
    },
    update(dt) {
      const fl = c.fl?.();
      if (!fl) return;
      if (curFl !== fl.f) rebuildMarkers();
      const t = performance.now() / 1000;
      const got = foundSet();
      const eerie = isEerie();
      let nearest = null, bestD = 999;

      for (const m of markers.values()) {
        const active = !got.has(m.def.id) && (!m.def.nightOnly || eerie);
        m.mesh.visible = active;
        if (!active) continue;
        const flicker = Math.sin(t * 6.8 + m.x) * Math.sin(t * 15.2 + m.z) > 0.62 ? 0.12 : 0.36;
        m.mesh.material.opacity = flicker + 0.14 * Math.sin(t * 2.4 + m.x);
        const s = 0.9 + 0.18 * Math.sin(t * 2.1 + m.z);
        m.mesh.scale.set(s, s, 1);
        const d = Math.hypot(m.x - me.pos.x, m.z - me.pos.z);
        if (d < bestD) { bestD = d; nearest = m; }
      }

      // 가장 가까운 미발견 괴담에 방향성 공간 음향 유도 (동적 PointLight 제거로 셰이더 재컴파일 렉 방지)
      if (nearest && bestD < 15 && (cueT -= dt) <= 0) {
        cueT = 5.5 + Math.random() * 3;
        if (bestD > 2.4) {
          c.audio?.play?.(eerie ? 'horror_static' : 'horror_bell', {
            x: nearest.x, z: nearest.z,
            gain: Math.min(0.38, 0.1 + (1 - bestD / 15) * 0.28),
          });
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
