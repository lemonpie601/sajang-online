// 운세·뽑기: 오늘의 사내 운세, 점심·간식 룰렛, 주사위·동전·제비뽑기
import { h, toast } from '../ui.js';
import { icon } from '../icons.js';
import { kst } from '../time.js';
import { NPCS } from '../npc.js';
import { ITEM, hash } from '../shared.js';

const KEY = 'sajang-fortune-v1';
const PRESETS = {
  점심: ['김치찌개', '돈가스', '제육볶음', '초밥', '국밥', '파스타', '쌀국수', '햄버거'],
  음료: ['아메리카노', '카페라테', '바닐라라테', '녹차라테', '핫초코', '오렌지주스', '바나나우유', '믹스커피'],
  야근: ['칼퇴 승인!', '30분만 더', '커피 한 잔 후 퇴근', '사장님 눈치 보기', '오늘 야근 당첨', '선남에게 휴가 신청'],
  간식: ['삼각김밥', '크림빵', '조각 케이크', '컵라면', '아이스크림', '막대사탕', '짠 주먹밥'],
};
const GRADES = [
  ['대길', 92, '결재가 한 번에 통과하고 탕비실에 맛있는 간식이 남아 있는 날이에요.'],
  ['길', 81, '마주치는 사원마다 반갑게 인사해 줄 기분 좋은 하루예요.'],
  ['중길', 70, '무난하고 평온한 근무 날. 점심 메뉴만 잘 고르면 완벽해요.'],
  ['소길', 60, '작은 행운이 복도 모퉁이에 숨어 있어요. 잠깐 산책해 보세요.'],
  ['평', 50, '큰 사건 없이 조용히 흘러가는 날. 커피 한 잔으로 리듬을 잡아 보세요.'],
  ['주의', 38, '서류 오타와 소금 과다 주먹밥을 조심하세요. 서두르지 않으면 괜찮아요.'],
];
const PLACES = [
  '1F 로비 안내데스크', '1F 사내 카페 창가', '1F 편의점 앞', '1F 휴게실 소파',
  '2F 전략기획실 회의탁자', '2F 크리에이티브팀 화이트보드 앞', '2F 탕비실 커피머신 앞',
  '3F 자료 열람실 책장 사이', '3F 특수사업부 복도', 'RF 옥상정원 벤치',
];
const COLORS = ['은빛 실버', '에나멜 블랙', '크림 아이보리', '에스프레소 브라운', '옥상 스카이', '안개 그레이', '딥 그린', '버건디 와인'];
const ADVICE = {
  sajang: '회의는 짧게, 커피는 뜨거울 때 마셔. 오늘 운 괜찮네.',
  deer: '출입증을 바르게 패용하시면 오늘 하루 모든 문이 순조롭게 열릴 것입니다.',
  woodcutter: '무거운 일 있으면 혼자 들지 말고 불러. 오늘 바닥은 안 부술게.',
  hunter: '4층 근처만 얼씬거리지 않으면 오늘 하루 무사 통과다.',
  mountain: '옥상 바람을 한 번 쐬고 내려오거라. 머리가 맑아질 것이니라.',
  tiger: '오늘 주먹밥은 진짜 소금 조금만 넣었어! 배고프면 꼭 들러!',
  seonnam: '어깨 힘 빼고 물 한 잔 마셔. 오늘은 쉬엄쉬엄해도 충분해.',
  haetae: '규정대로만 처리하면 반려될 일이 없습니다. 근무일지 잊지 마십시오.',
  samjogo: '……그 서랍만 안 열면 오늘은 꽤 괜찮은 날이야.',
  imugi: '오늘 남긴 작은 메모 하나가 나중에 귀한 기록이 될 것입니다.',
  bonghwang: '아이디어가 솟는 날이야! 화이트보드에 뭐라도 한 줄 그려 봐!',
  ungnam: '형 만나러 가다가 마주치면 인사해! 오늘 기분 좋거든!',
};
const FOOD_KEYS = Object.keys(ITEM).filter((k) => ITEM[k][1] !== 'trash' && k.length < 12);
const SLICES = ['#272930', '#1c1e24', '#31343e', '#22242b', '#3a3d49', '#25272e', '#2f323c', '#1e2027', '#353844', '#2a2c35'];

function strHash(s) {
  let v = 2166136261;
  for (let i = 0; i < s.length; i++) { v ^= s.charCodeAt(i); v = Math.imul(v, 16777619); }
  return hash(v >>> 0);
}
function loadSaved() {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; }
}
function saveData(d) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {}
}

export default function fortune(ctx, arg) {
  const { G, sfx } = ctx;
  let tab = arg?.tab || 'luck';
  let raf = 0, alive = true;
  const saved = loadSaved();
  let items = Array.isArray(saved.items) && saved.items.length >= 2 ? saved.items.slice(0, 10) : [...PRESETS.점심];
  let wheelAngle = 0, spinning = false, lastResult = '';

  const sayShare = (text) => {
    const clean = String(text || '').trim().slice(0, 80);
    if (!clean) return;
    if (!G.me?.prof || !G.say) return toast('입사한 뒤에 말할 수 있어요.');
    G.say(clean, 'near');
    toast('주변 사원들에게 말했어요.');
  };

  const nav = h('div', { className: 'fnTabs', role: 'tablist' });
  const body = h('div', { className: 'fnBody' });
  const root = h('div', { className: 'fnApp' }, nav, body);

  const TABS = [
    ['luck', '오늘의 운세'],
    ['wheel', '룰렛 뽑기'],
    ['dice', '주사위·동전'],
  ];

  function renderTabs() {
    nav.replaceChildren(...TABS.map(([id, label]) =>
      h('button', {
        type: 'button', role: 'tab', 'aria-selected': String(tab === id),
        onclick: () => { if (tab === id) return; sfx('ui_click'); tab = id; stopAnim(); renderTabs(); renderBody(); },
      }, label),
    ));
  }

  function stopAnim() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    spinning = false;
  }

  /* ── 1. 오늘의 사내 운세 ── */
  function renderLuck(bonusSeed = 0) {
    const k = kst(), name = G.me?.prof?.name || '사원';
    const seed = strHash(`${name}|${k.date}|${bonusSeed}`);
    const gIdx = seed % GRADES.length;
    const [grade, baseScore, summary] = GRADES[gIdx];
    const score = Math.max(25, Math.min(100, baseScore + ((hash(seed + 7) % 15) - 6)));
    const npc = NPCS[hash(seed + 13) % NPCS.length];
    const place = PLACES[hash(seed + 29) % PLACES.length];
    const itemKey = FOOD_KEYS[hash(seed + 41) % FOOD_KEYS.length];
    const itemName = ITEM[itemKey]?.[0] || '아메리카노';
    const color = COLORS[hash(seed + 53) % COLORS.length];
    const num = (hash(seed + 71) % 99) + 1;

    const pic = h('img', { src: `assets/npc/${npc.id}.webp`, alt: npc.name, className: 'fnNpcPic' });
    pic.onerror = () => { pic.hidden = true; };

    const card = h('section', { className: 'fnCard fnLuckCard' },
      h('div', { className: 'fnLuckTop' },
        h('span', { className: 'fnDate', textContent: `${k.date}${bonusSeed ? ' · 번외' : ' · 오늘의 운세'}` }),
        h('b', { className: 'fnGrade' + (grade === '주의' ? ' warn' : ''), textContent: grade }),
      ),
      h('div', { className: 'fnMeter' },
        h('span', { textContent: `행운 지수 ${score}%` }),
        h('div', { className: 'fnBar' }, h('i', { style: `width:${score}%` })),
      ),
      h('p', { className: 'fnSummary', textContent: summary }),
      h('dl', { className: 'fnGrid' },
        h('div', {}, h('dt', { textContent: '행운의 장소' }), h('dd', { textContent: place })),
        h('div', {}, h('dt', { textContent: '행운의 물건' }), h('dd', { textContent: itemName })),
        h('div', {}, h('dt', { textContent: '행운의 색' }), h('dd', { textContent: color })),
        h('div', {}, h('dt', { textContent: '행운의 번호' }), h('dd', { textContent: String(num) })),
      ),
      h('div', { className: 'fnNpc' },
        pic,
        h('div', {},
          h('strong', { textContent: `${npc.name} ${npc.dept}의 한마디` }),
          h('p', { textContent: `“${ADVICE[npc.id] || npc.lines[0]}”` }),
        ),
      ),
    );

    const shareText = `[사내운세] 오늘 운세 「${grade}」(${score}%) · 행운의 물건: ${itemName} · ${npc.name} 추천!`;
    const row = h('div', { className: 'fnRow' },
      h('button', { type: 'button', className: 'main', onclick: () => sayShare(shareText) }, icon('talk'), '주변에 자랑하기'),
      h('button', { type: 'button', onclick: () => { sfx('card_swish'); renderLuck(bonusSeed + 1); } }, icon('dice'), '번외 뽑기'),
    );
    body.replaceChildren(card, row);
  }

  /* ── 2. 점심·간식 룰렛 ── */
  function renderWheel() {
    const cv = h('canvas', { width: 520, height: 520, className: 'fnWheelCv' });
    const res = h('p', { className: 'fnResult', textContent: lastResult || '돌려 보기를 눌러 골라 보세요.' });
    const shareBtn = h('button', { type: 'button', hidden: !lastResult, onclick: () => sayShare(`[룰렛 결과] 「${lastResult}」 당첨!`) }, icon('talk'), '결과 말하기');
    const spinBtn = h('button', { type: 'button', className: 'main' }, icon('star'), '돌려 보기');

    function drawWheel() {
      const g = cv.getContext('2d'), W = cv.width, cx = W / 2, cy = W / 2, r = W * 0.45;
      g.clearRect(0, 0, W, W);
      const n = items.length, step = (Math.PI * 2) / n;
      for (let i = 0; i < n; i++) {
        const a0 = wheelAngle + i * step - Math.PI / 2, a1 = a0 + step;
        g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, a0, a1); g.closePath();
        g.fillStyle = SLICES[i % SLICES.length]; g.fill();
        g.strokeStyle = 'rgba(201,204,211,.35)'; g.lineWidth = 2; g.stroke();
        g.save(); g.translate(cx, cy); g.rotate(a0 + step / 2);
        g.fillStyle = '#f4f4f6'; g.font = `700 ${n > 7 ? 20 : 23}px Pretendard, sans-serif`;
        g.textAlign = 'right'; g.textBaseline = 'middle';
        const label = items[i].length > 8 ? items[i].slice(0, 7) + '…' : items[i];
        g.fillText(label, r - 20, 0);
        g.restore();
      }
      // 바깥 은색 테두리
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
      g.strokeStyle = '#c9ccd3'; g.lineWidth = 4; g.stroke();
      // 가운데 버튼
      g.beginPath(); g.arc(cx, cy, 34, 0, Math.PI * 2);
      g.fillStyle = '#111114'; g.fill();
      g.strokeStyle = '#c9ccd3'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#f4f4f6'; g.font = '900 18px "Noto Serif KR", serif';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('★', cx, cy + 1);
      // 위쪽 화살표
      g.beginPath(); g.moveTo(cx, 20); g.lineTo(cx - 15, 2); g.lineTo(cx + 15, 2); g.closePath();
      g.fillStyle = '#fff'; g.fill();
    }

    function spin() {
      if (spinning || items.length < 2) return;
      spinning = true; spinBtn.disabled = true; shareBtn.hidden = true;
      res.textContent = '돌아가는 중…';
      sfx('ui_open');
      const start = wheelAngle;
      const total = Math.PI * 2 * (5 + Math.random() * 4) + Math.random() * Math.PI * 2;
      const dur = 3200 + Math.random() * 700, t0 = performance.now();
      let lastIdx = -1;
      const step = (Math.PI * 2) / items.length;
      const loop = (now) => {
        if (!alive) return;
        const u = Math.min(1, (now - t0) / dur);
        const ease = 1 - Math.pow(1 - u, 3.6);
        wheelAngle = start + total * ease;
        drawWheel();
        const norm = (((-wheelAngle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const idx = Math.floor(norm / step) % items.length;
        if (idx !== lastIdx) { lastIdx = idx; if (u < 0.97) sfx('ui_click'); }
        if (u < 1) { raf = requestAnimationFrame(loop); return; }
        raf = 0; spinning = false; spinBtn.disabled = false;
        lastResult = items[idx];
        res.textContent = `당첨: ${lastResult}`;
        shareBtn.hidden = false;
        sfx('success');
      };
      raf = requestAnimationFrame(loop);
    }
    spinBtn.onclick = spin;

    const presets = h('div', { className: 'fnChips' },
      ...Object.keys(PRESETS).map((k) =>
        h('button', {
          type: 'button', onclick: () => {
            if (spinning) return;
            sfx('ui_click'); items = [...PRESETS[k]]; lastResult = '';
            saveData({ ...loadSaved(), items }); renderWheel();
          },
        }, k),
      ),
    );

    const addInput = h('input', { type: 'text', maxLength: 14, placeholder: '항목 직접 추가 (최대 10개)', autocomplete: 'off' });
    const addForm = h('form', {
      className: 'fnAdd', onsubmit: (e) => {
        e.preventDefault(); if (spinning) return;
        const v = addInput.value.trim(); if (!v) return;
        if (items.length >= 10) return toast('항목은 10개까지 넣을 수 있어요.');
        items.push(v); addInput.value = '';
        saveData({ ...loadSaved(), items }); sfx('ui_click'); renderWheel();
      },
    }, addInput, h('button', { type: 'submit', 'aria-label': '추가' }, icon('plus')));

    const tags = h('ul', { className: 'fnTags' },
      ...items.map((it, i) =>
        h('li', {},
          h('span', { textContent: it }),
          h('button', {
            type: 'button', 'aria-label': `${it} 지우기`,
            onclick: () => {
              if (spinning) return;
              if (items.length <= 2) return toast('최소 2개는 남아 있어야 해요.');
              items.splice(i, 1); saveData({ ...loadSaved(), items }); sfx('ui_click'); renderWheel();
            },
          }, icon('close')),
        ),
      ),
    );

    body.replaceChildren(
      h('div', { className: 'fnWheelWrap' }, cv, res, h('div', { className: 'fnRow' }, spinBtn, shareBtn)),
      h('div', { className: 'fnCard' },
        h('h3', { textContent: '빠른 프리셋' }), presets,
        h('h3', { textContent: `항목 (${items.length}/10)` }), addForm, tags,
      ),
    );
    drawWheel();
  }

  /* ── 3. 주사위·동전·제비뽑기 ── */
  function renderDice() {
    let diceN = 2, lastMsg = '';
    const stage = h('div', { className: 'fnDiceStage' }, h('span', { className: 'fnBig', textContent: '🎲' }));
    const out = h('p', { className: 'fnResult', textContent: '주사위나 동전을 굴려 보세요.' });
    const shareBtn = h('button', { type: 'button', hidden: true, onclick: () => sayShare(lastMsg) }, icon('talk'), '결과 말하기');
    const PIPS = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

    function rollDice() {
      sfx('ui_open');
      let ticks = 0;
      const run = () => {
        if (!alive) return;
        const vals = Array.from({ length: diceN }, () => 1 + ((Math.random() * 6) | 0));
        stage.replaceChildren(...vals.map((v) => h('span', { className: 'fnDie' + (ticks < 8 ? ' roll' : ''), textContent: PIPS[v] })));
        if (++ticks < 9) { setTimeout(run, 55); return; }
        sfx('stamp');
        const sum = vals.reduce((a, b) => a + b, 0);
        out.textContent = diceN === 1 ? `주사위 결과: ${vals[0]}` : `주사위: ${vals.join(' + ')} = ${sum}`;
        lastMsg = `[주사위] ${diceN === 1 ? `${vals[0]} 나옴!` : `${vals.join(' + ')} = ${sum}!`}`;
        shareBtn.hidden = false;
      };
      run();
    }

    function flipCoin() {
      sfx('ui_open');
      let ticks = 0;
      const run = () => {
        if (!alive) return;
        const heads = ticks % 2 === 0;
        stage.replaceChildren(h('span', { className: 'fnCoin' + (ticks < 8 ? ' flip' : ''), textContent: heads ? '★' : 'SC' }));
        if (++ticks < 9) { setTimeout(run, 60); return; }
        const win = Math.random() < 0.5;
        stage.replaceChildren(h('span', { className: 'fnCoin', textContent: win ? '★' : 'SC' }));
        sfx('badge_ok');
        const face = win ? '앞면 (별 ★)' : '뒷면 (사옥 SC)';
        out.textContent = `동전 결과: ${face}`;
        lastMsg = `[동전 던지기] ${face}!`;
        shareBtn.hidden = false;
      };
      run();
    }

    let poolN = 4;
    const poolLabel = h('b', { textContent: `${poolN}명 중 1명` });
    function drawLot() {
      sfx('ui_open');
      const pick = 1 + ((Math.random() * poolN) | 0);
      stage.replaceChildren(h('span', { className: 'fnCoin', textContent: `${pick}번` }));
      sfx('success');
      out.textContent = `${poolN}명 중 ${pick}번 당첨!`;
      lastMsg = `[제비뽑기] ${poolN}명 중 ${pick}번 당첨!`;
      shareBtn.hidden = false;
    }

    const modeBtn = h('button', {
      type: 'button', onclick: () => {
        sfx('ui_click'); diceN = diceN === 2 ? 1 : 2; modeBtn.textContent = `주사위 ${diceN}개`;
      },
    }, '주사위 2개');

    body.replaceChildren(
      h('section', { className: 'fnCard fnCenter' },
        stage, out,
        h('div', { className: 'fnRow' },
          h('button', { type: 'button', className: 'main', onclick: rollDice }, icon('dice'), '주사위 굴리기'),
          modeBtn,
        ),
        h('div', { className: 'fnRow' },
          h('button', { type: 'button', onclick: flipCoin }, icon('star'), '동전 던지기'),
          shareBtn,
        ),
      ),
      h('section', { className: 'fnCard' },
        h('h3', { textContent: '즉석 제비뽑기' }),
        h('div', { className: 'fnStep' },
          h('button', { type: 'button', 'aria-label': '인원 줄이기', onclick: () => { sfx('ui_click'); poolN = Math.max(2, poolN - 1); poolLabel.textContent = `${poolN}명 중 1명`; } }, icon('minus')),
          poolLabel,
          h('button', { type: 'button', 'aria-label': '인원 늘리기', onclick: () => { sfx('ui_click'); poolN = Math.min(20, poolN + 1); poolLabel.textContent = `${poolN}명 중 1명`; } }, icon('plus')),
        ),
        h('button', { type: 'button', className: 'main fnFull', onclick: drawLot }, '제비 뽑기'),
      ),
    );
  }

  function renderBody() {
    if (tab === 'luck') renderLuck(0);
    else if (tab === 'wheel') renderWheel();
    else renderDice();
  }

  renderTabs();
  renderBody();
  return {
    el: root,
    title: '운세·뽑기',
    close() { alive = false; stopAnim(); },
  };
}
