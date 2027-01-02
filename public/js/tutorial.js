// 처음 입장 시 단계별 시각 튜토리얼 + 모바일 세로 화면 "가로 모드 지원" 애니메이션 스프라이트 안내
import { h, isOpen } from './ui.js';

const TUT_KEY = 'sajang-tut-v1';
const ROT_KEY = 'sajang-rot-hint-off';

function svgEl(markup) {
  const wrap = document.createElement('div');
  wrap.className = 'tutArt';
  wrap.innerHTML = markup;
  return wrap;
}

/* 각 단계별 애니메이션 스프라이트 SVG */
const ART = {
  moveTouch: `<svg viewBox="0 0 220 118" aria-hidden="true">
    <rect x="14" y="10" width="192" height="98" rx="14" fill="#11131a" stroke="rgba(255,255,255,.22)" stroke-width="1.5"/>
    <line x1="110" y1="16" x2="110" y2="102" stroke="rgba(255,255,255,.14)" stroke-dasharray="4 4"/>
    <g class="taStick">
      <circle cx="62" cy="64" r="24" fill="rgba(255,255,255,.06)" stroke="rgba(240,214,158,.65)" stroke-width="1.5"/>
      <circle class="taNub" cx="62" cy="64" r="10" fill="#f3d59b"/>
    </g>
    <g class="taLook">
      <path d="M142 58 Q164 42 184 58" fill="none" stroke="#8fc4ff" stroke-width="2.5" stroke-linecap="round"/>
      <circle class="taDot" cx="164" cy="54" r="7" fill="#a8d3ff"/>
    </g>
    <text x="62" y="99" text-anchor="middle" fill="#d8dce6" font-size="9.5" font-weight="700">왼쪽 어디든 이동</text>
    <text x="160" y="99" text-anchor="middle" fill="#a8d3ff" font-size="9.5" font-weight="700">오른쪽 둘러보기</text>
  </svg>`,

  movePc: `<svg viewBox="0 0 220 118" aria-hidden="true">
    <g transform="translate(26,24)" fill="#161922" stroke="rgba(255,255,255,.32)" stroke-width="1.4">
      <rect class="taKey" x="28" y="0" width="24" height="24" rx="5"/><text x="40" y="16" text-anchor="middle" fill="#f5f6f8" stroke="none" font-size="11" font-weight="800">W</text>
      <rect x="0" y="28" width="24" height="24" rx="5"/><text x="12" y="44" text-anchor="middle" fill="#cfd3de" stroke="none" font-size="11" font-weight="700">A</text>
      <rect x="28" y="28" width="24" height="24" rx="5"/><text x="40" y="44" text-anchor="middle" fill="#cfd3de" stroke="none" font-size="11" font-weight="700">S</text>
      <rect x="56" y="28" width="24" height="24" rx="5"/><text x="68" y="44" text-anchor="middle" fill="#cfd3de" stroke="none" font-size="11" font-weight="700">D</text>
    </g>
    <g class="taMouse" transform="translate(138,20)">
      <rect x="0" y="0" width="44" height="62" rx="22" fill="#161922" stroke="rgba(168,211,255,.65)" stroke-width="1.6"/>
      <line x1="22" y1="2" x2="22" y2="24" stroke="rgba(255,255,255,.28)"/>
      <rect x="19" y="10" width="6" height="12" rx="3" fill="#8fc4ff"/>
    </g>
    <text x="110" y="106" text-anchor="middle" fill="#cfd4df" font-size="10" font-weight="600">WASD 이동 · 마우스 시점 · V 1인칭/3인칭</text>
  </svg>`,

  rotate: `<svg viewBox="0 0 220 118" aria-hidden="true">
    <path class="taArc" d="M150 30 A44 44 0 0 1 168 74" fill="none" stroke="#f3d59b" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="4 3"/>
    <polygon points="171,78 161,72 170,67" fill="#f3d59b"/>
    <path class="taArc" d="M70 88 A44 44 0 0 1 52 44" fill="none" stroke="#8fc4ff" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="4 3"/>
    <polygon points="49,40 59,46 50,51" fill="#8fc4ff"/>
    <g class="taPhone">
      <rect x="86" y="20" width="48" height="78" rx="9" fill="#171b24" stroke="#eef1f6" stroke-width="2"/>
      <rect x="92" y="29" width="36" height="58" rx="3" fill="#23314a"/>
      <circle cx="110" cy="54" r="10" fill="rgba(243,213,155,.3)" stroke="#f3d59b" stroke-width="1.4"/>
      <rect x="103" y="24" width="14" height="2.4" rx="1.2" fill="rgba(255,255,255,.45)"/>
      <circle cx="110" cy="92" r="2.2" fill="rgba(255,255,255,.5)"/>
    </g>
  </svg>`,

  phone: `<svg viewBox="0 0 220 118" aria-hidden="true">
    <g transform="translate(82,12)">
      <rect x="0" y="0" width="56" height="94" rx="11" fill="#141720" stroke="#dfe4ee" stroke-width="1.8"/>
      <rect x="6" y="10" width="44" height="72" rx="4" fill="#1c2333"/>
      <rect x="11" y="18" width="14" height="14" rx="4" fill="#5998f5"/>
      <rect x="31" y="18" width="14" height="14" rx="4" fill="#f0b65c"/>
      <rect x="11" y="38" width="14" height="14" rx="4" fill="#54c48a"/>
      <rect x="31" y="38" width="14" height="14" rx="4" fill="#e56b78"/>
      <rect x="11" y="58" width="34" height="14" rx="4" fill="rgba(255,255,255,.12)"/>
    </g>
    <g class="taFloat">
      <rect x="20" y="30" width="50" height="24" rx="10" fill="#232938" stroke="rgba(255,255,255,.26)"/>
      <text x="45" y="45" text-anchor="middle" fill="#eef2fa" font-size="9.5" font-weight="700">안녕!</text>
    </g>
    <g class="taFloat2">
      <rect x="150" y="54" width="54" height="24" rx="10" fill="#2a2232" stroke="rgba(243,213,155,.45)"/>
      <text x="177" y="69" text-anchor="middle" fill="#f7dfa8" font-size="9.5" font-weight="700">명함 교환</text>
    </g>
  </svg>`,

  play: `<svg viewBox="0 0 220 118" aria-hidden="true">
    <rect x="28" y="18" width="66" height="82" rx="8" fill="#151923" stroke="rgba(255,255,255,.26)" stroke-width="1.5"/>
    <text x="61" y="36" text-anchor="middle" fill="#f3d59b" font-size="11" font-weight="800">1F ~ RF</text>
    <rect x="38" y="46" width="20" height="44" rx="2" fill="#242b3b"/>
    <rect x="64" y="46" width="20" height="44" rx="2" fill="#242b3b"/>
    <g transform="translate(114,24)">
      <rect x="0" y="0" width="80" height="32" rx="8" fill="#1d2433" stroke="rgba(143,196,255,.42)"/>
      <text x="40" y="20" text-anchor="middle" fill="#b8d9ff" font-size="10.5" font-weight="700">숨바꼭질 · 오목</text>
      <rect x="0" y="40" width="80" height="32" rx="8" fill="#231c29" stroke="rgba(243,213,155,.42)"/>
      <text x="40" y="60" text-anchor="middle" fill="#f6dca3" font-size="10.5" font-weight="700">TV · 음악 · 보드</text>
    </g>
  </svg>`,

  horror: `<svg viewBox="0 0 220 118" aria-hidden="true">
    <rect x="14" y="10" width="192" height="98" rx="12" fill="#08070b" stroke="rgba(218,56,64,.55)" stroke-width="1.5"/>
    <polygon class="taBeam" points="56,64 196,24 196,102" fill="url(#tBeam)"/>
    <defs><linearGradient id="tBeam" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#ffe7b0" stop-opacity=".55"/><stop offset="100%" stop-color="#ffe7b0" stop-opacity="0"/></linearGradient></defs>
    <rect x="30" y="57" width="28" height="14" rx="4" fill="#3a3d46" stroke="#c8ccd6" stroke-width="1.2"/>
    <text x="146" y="52" text-anchor="middle" fill="#ff5a62" font-size="12" font-weight="800" letter-spacing="2">04:04</text>
    <text x="146" y="72" text-anchor="middle" fill="#d9d1c8" font-size="9.5">손전등(F) · 밝기 조절</text>
  </svg>`,
};

function buildSteps(touch) {
  return [
    touch
      ? {
          tag: 'STEP 1 · 이동과 시점',
          title: '왼쪽 어디든 끌어 이동해요',
          art: ART.moveTouch,
          desc: '화면 왼쪽 절반 아무 곳에나 손가락을 대면 조이스틱이 그 자리로 따라와요. 끝까지 밀면 달리고, 오른쪽 화면을 끌면 둘러봐요.',
          tips: ['짧게 탭하면 사원·물건과 상호작용할 수 있어요.', '오른쪽 위 버튼에서 1인칭 ↔ 3인칭을 바꿀 수 있어요.'],
        }
      : {
          tag: 'STEP 1 · 이동과 시점',
          title: 'WASD로 걷고 마우스로 둘러봐요',
          art: ART.movePc,
          desc: 'WASD(또는 방향키)로 사옥을 걷고 Shift로 달려요. V 키로 1인칭·3인칭을 전환하고, 별표가 가리키는 사물이나 사원을 E 키·클릭으로 조작해요.',
          tips: ['가까이 있는 상호작용은 숫자키 1~4로도 바로 고를 수 있어요.', '휠로 3인칭 카메라 거리를 조절할 수 있어요.'],
        },
    touch
      ? {
          tag: 'STEP 2 · 가로 모드 & 그래픽',
          title: '가로로 돌려 더 넓게 보세요!',
          art: ART.rotate,
          desc: '세로 화면은 물론 가로 모드도 완벽하게 지원해요. 휴대폰을 옆으로 눕히면 사옥과 채팅, 조이스틱이 훨씬 여유롭게 배치돼요.',
          tips: ['발열이 느껴지면 설정 → 필터에서 가벼움·필터 없음으로 조절해 보세요.', '공유 → 홈 화면에 추가를 쓰면 주소창 없는 전체화면으로 즐길 수 있어요.'],
        }
      : {
          tag: 'STEP 2 · 화면 & 그래픽 필터',
          title: '내 기기에 맞는 필터를 골라요',
          art: ART.rotate,
          desc: '메뉴(M) → 설정 → 필터에서 그림자·PBR 반사·GI 간접광·바닥 반사(SSR)·SSAO·빛줄기 효과를 4단계로 조절할 수 있어요.',
          tips: ['필터 없음 / 가벼움 / 보통 / 높음 중 원하는 대로 즉시 바꿀 수 있어요.', '오른쪽 위 전체화면 버튼으로 몰입감 있게 볼 수 있어요.'],
        },
    {
      tag: 'STEP 3 · 소통 & 사내폰',
      title: '사원들과 인사하고 사내폰을 써요',
      art: ART.phone,
      desc: '채팅(Enter)으로 주변·같은 층·전체 사원과 대화하고, 사원을 눌러 명함이나 물건을 건넬 수 있어요. 사내폰(P)에서는 셀카·동영상·단톡방·블루투스 음악·TV 재생까지 모두 가능해요.',
      tips: ['T 키(또는 감정 버튼)로 앉기·춤·인사 등 다양한 동작을 취할 수 있어요.', '화이트보드에 다 함께 그림을 그리거나 방명록·사내 게시판도 이용해 보세요.'],
    },
    {
      tag: 'STEP 4 · 사옥 탐험 & 놀거리',
      title: '층마다 숨은 공간과 미니게임이 있어요',
      art: ART.play,
      desc: '1층 로비·카페부터 2·3·4층 부서, 옥상 불꽃놀이까지 엘리베이터와 계단으로 자유롭게 오갈 수 있어요. 놀거리(B)에서 숨바꼭질·오목·보물찾기·도장 찍기를 동료들과 즐겨 보세요.',
      tips: ['사원증 태그 게이트를 지나 로비 안내데스크와 각 부서장 NPC에게 말을 걸어 보세요.', '옥상(RF)에서는 밤에 언제든 불꽃놀이를 쏠 수 있어요.'],
    },
    {
      tag: 'STEP 5 · 심야 공포 & 방탈출',
      title: '《04:04 — 말소된 야근자》에 도전해요',
      art: ART.horror,
      desc: '놀거리(B)의 심야 사옥 탈출이나 설정 → 테마 → 공포를 켜면 사옥이 정전된 공포 모드로 바뀌어요. 전용 맵 B2 폐쇄 지하동까지 이어지는 8챕터 스토리를 즐길 수 있어요.',
      tips: ['어두우면 왼쪽 상단 [☀ 밝기] 슬라이더로 시야를 편하게 올릴 수 있어요.', '언제든 [공포 끄기] 버튼 한 번으로 일반 사옥으로 돌아올 수 있어요.'],
    },
  ];
}

export function createTutorial({ touch, sfx, onToast }) {
  let root = null;
  let stepIdx = 0;
  let steps = [];
  let keyFn = null;
  let rotEl = null;
  let rotTimer = 0;
  let rotShown = false;

  function markDone() {
    try { localStorage.setItem(TUT_KEY, '1'); } catch {}
  }

  function close(done = true) {
    if (done) markDone();
    if (keyFn) { removeEventListener('keydown', keyFn); keyFn = null; }
    root?.remove();
    root = null;
    if (done && touch() && innerHeight > innerWidth) setTimeout(() => showRotateHint(), 900);
  }

  function render() {
    if (!root) return;
    const s = steps[stepIdx];
    const last = stepIdx === steps.length - 1;
    const card = root.querySelector('.tutCard');
    card.replaceChildren(
      h('div', { className: 'tutHead' },
        h('span', { className: 'tutTag', textContent: s.tag }),
        h('button', { type: 'button', className: 'tutSkip', textContent: '건너뛰기', onclick: () => { sfx?.('ui_click'); close(true); } }),
      ),
      svgEl(s.art),
      h('h2', { textContent: s.title }),
      h('p', { className: 'tutDesc', textContent: s.desc }),
      h('ul', { className: 'tutTips' }, ...s.tips.map((t) => h('li', { textContent: t }))),
      h('div', { className: 'tutFoot' },
        h('div', { className: 'tutDots', 'aria-label': `${stepIdx + 1} / ${steps.length}` },
          ...steps.map((_, i) => h('button', {
            type: 'button',
            className: i === stepIdx ? 'on' : '',
            'aria-label': `${i + 1}단계`,
            onclick: () => { sfx?.('ui_click'); stepIdx = i; render(); },
          })),
        ),
        h('div', { className: 'tutBtns' },
          stepIdx > 0 ? h('button', { type: 'button', className: 'sub', textContent: '이전', onclick: () => { sfx?.('ui_click'); stepIdx--; render(); } }) : '',
          h('button', {
            type: 'button',
            className: 'main',
            textContent: last ? '사옥 둘러보기 시작!' : '다음',
            onclick: () => { sfx?.('ui_click'); if (last) close(true); else { stepIdx++; render(); } },
          }),
        ),
      ),
    );
  }

  function open(force = false) {
    if (!force) {
      try { if (localStorage.getItem(TUT_KEY)) return false; } catch {}
    }
    if (root) return true;
    steps = buildSteps(!!touch());
    stepIdx = 0;
    const card = h('div', { className: 'tutCard' });
    root = h('div', { id: 'tutOverlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': '온라인 사옥 튜토리얼' }, card);
    root.addEventListener('click', (e) => { if (e.target === root) { sfx?.('ui_click'); close(true); } });
    // 좌우 스와이프로 단계 넘기기
    let sx = 0;
    card.addEventListener('pointerdown', (e) => { sx = e.clientX; });
    card.addEventListener('pointerup', (e) => {
      const dx = e.clientX - sx;
      if (Math.abs(dx) < 52) return;
      if (dx < 0 && stepIdx < steps.length - 1) { sfx?.('ui_click'); stepIdx++; render(); }
      else if (dx > 0 && stepIdx > 0) { sfx?.('ui_click'); stepIdx--; render(); }
    });
    keyFn = (e) => {
      if (!root) return;
      if (e.key === 'Escape') { e.preventDefault(); close(true); }
      else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); if (stepIdx < steps.length - 1) { stepIdx++; render(); } else close(true); }
      else if (e.key === 'ArrowLeft' && stepIdx > 0) { e.preventDefault(); stepIdx--; render(); }
    };
    addEventListener('keydown', keyFn);
    document.body.append(root);
    render();
    return true;
  }

  /* 모바일 세로 화면 전용: "가로 모드도 가능해요!" 회전 폰 스프라이트 배지 */
  function hideRotateHint(forever = false) {
    clearTimeout(rotTimer);
    if (forever) { try { localStorage.setItem(ROT_KEY, '1'); } catch {} }
    if (!rotEl) return;
    rotEl.classList.add('out');
    const el = rotEl; rotEl = null;
    setTimeout(() => el.remove(), 220);
  }

  function showRotateHint() {
    if (!touch() || rotShown || innerWidth >= innerHeight) return;
    try { if (localStorage.getItem(ROT_KEY)) return; } catch {}
    if (root || isOpen()) return;
    rotShown = true;
    const sp = document.createElement('div');
    sp.className = 'rotSprite';
    sp.innerHTML = `<svg viewBox="0 0 46 46" aria-hidden="true">
      <path class="rsArc" d="M33 10 A15 15 0 0 1 38 25" fill="none" stroke="#f3d59b" stroke-width="2.2" stroke-linecap="round"/>
      <polygon points="39,28 33,24 38,21" fill="#f3d59b"/>
      <g class="rsPhone">
        <rect x="14" y="8" width="18" height="30" rx="4" fill="#181c26" stroke="#eef1f6" stroke-width="1.8"/>
        <rect x="16.5" y="12.5" width="13" height="20.5" rx="1.5" fill="#2c4166"/>
        <circle cx="23" cy="35.3" r="1.2" fill="#cfd5e2"/>
      </g>
    </svg>`;
    rotEl = h('div', { id: 'rotHint', role: 'status' },
      sp,
      h('div', { className: 'rotTxt' },
        h('b', { textContent: '가로 모드도 가능해요!' }),
        h('span', { textContent: '폰을 옆으로 돌리면 더 넓게 볼 수 있어요' }),
      ),
      h('button', { type: 'button', className: 'rotClose', 'aria-label': '안내 닫기', textContent: '×', onclick: (e) => { e.stopPropagation(); sfx?.('ui_click'); hideRotateHint(true); } }),
    );
    rotEl.addEventListener('click', () => hideRotateHint(false));
    document.body.append(rotEl);
    rotTimer = setTimeout(() => hideRotateHint(false), 9500);
  }

  let wasPortrait = innerHeight > innerWidth;
  function onResize() {
    const isPortrait = innerHeight > innerWidth;
    if (wasPortrait && !isPortrait && touch()) {
      if (rotEl) {
        hideRotateHint(false);
        onToast?.('가로 모드로 전환됐어요! 더 넓게 둘러보세요.', 2600);
      }
    }
    wasPortrait = isPortrait;
  }
  addEventListener('resize', onResize);
  addEventListener('orientationchange', () => setTimeout(onResize, 180));

  return {
    open,
    close,
    showRotateHint,
    get isOpen() { return !!root; },
    hasSeen() { try { return !!localStorage.getItem(TUT_KEY); } catch { return false; } },
  };
}
