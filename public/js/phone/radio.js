// 사내 라디오: 사옥 배경음악 튜너, 효과음 사운드보드, 미니 전자피아노
import { h } from '../ui.js';
import { icon } from '../icons.js';

const CHANNELS = [
  ['auto', '자동 (장소 따라)', '층과 시간대에 맞춰 사옥 기본 음악이 흘러요.'],
  ['lobby', '로비 라운지 재즈', '느긋한 전기 피아노와 비브라폰 라운지 선율'],
  ['elevator', '엘리베이터 보사노바', '어디서나 듣는 경쾌한 보사노바 리듬'],
  ['roof', '옥상 정원 패드', '바람 부는 옥상의 잔잔하고 맑은 코드'],
  ['night', '야근하는 밤', '늦은 밤 잔업 감성의 차분한 야간 코드'],
  ['off', '라디오 끄기', '배경음악을 잠시 꺼 두고 사옥 소리만 들어요.'],
];

const PADS = [
  ['결재 도장', 'stamp'],
  ['사내 방송', 'pa_chime'],
  ['엘리베이터', 'elevator_call'],
  ['팡파르', 'success'],
  ['사원증 삑', 'badge_ok'],
  ['셔터 찰칵', 'camera_shutter'],
  ['채팅 팝', 'chat_pop'],
  ['점프 퐁', 'jump'],
];

const KEYS = [
  { n: 0, label: '도', key: 'a', sharp: false },
  { n: 1, label: '도#', key: 'w', sharp: true },
  { n: 2, label: '레', key: 's', sharp: false },
  { n: 3, label: '레#', key: 'e', sharp: true },
  { n: 4, label: '미', key: 'd', sharp: false },
  { n: 5, label: '파', key: 'f', sharp: false },
  { n: 6, label: '파#', key: 't', sharp: true },
  { n: 7, label: '솔', key: 'g', sharp: false },
  { n: 8, label: '솔#', key: 'y', sharp: true },
  { n: 9, label: '라', key: 'h', sharp: false },
  { n: 10, label: '라#', key: 'u', sharp: true },
  { n: 11, label: '시', key: 'j', sharp: false },
  { n: 12, label: '도', key: 'k', sharp: false },
];

export default function radio(ctx, arg) {
  const { G, sfx } = ctx;
  let tab = arg?.tab || 'bgm';
  let octave = 0, alive = true, jingleTimers = [];

  const nav = h('div', { className: 'fnTabs', role: 'tablist' });
  const body = h('div', { className: 'fnBody' });
  const root = h('div', { className: 'raApp' }, nav, body);

  const TABS = [
    ['bgm', '사내 BGM'],
    ['pad', '피아노·효과음'],
  ];

  let keyCleanup = null;
  function clearKeys() {
    if (keyCleanup) { keyCleanup(); keyCleanup = null; }
    for (const id of jingleTimers) clearTimeout(id);
    jingleTimers = [];
  }

  function playNote(semitone) {
    G.audio?.unlock?.();
    const c = G.audio?.ctx;
    if (!c) return;
    const midi = 60 + octave * 12 + semitone;
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const now = c.currentTime;
    const dest = G.audio._sfx || c.destination;
    const gain = dest === c.destination ? Math.max(0.02, Math.min(0.32, (G.settings?.master ?? 0.8) * (G.settings?.sfx ?? 0.85) * 0.24)) : 0.26;

    const o1 = c.createOscillator(), o2 = c.createOscillator();
    const lp = c.createBiquadFilter(), env = c.createGain();
    o1.type = 'triangle'; o1.frequency.setValueAtTime(freq, now);
    o2.type = 'sine'; o2.frequency.setValueAtTime(freq * 2, now);
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(freq * 4.5, now);
    lp.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.4), now + 0.45);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gain, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    const g2 = c.createGain(); g2.gain.value = 0.22;
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(env); env.connect(dest);
    o1.start(now); o2.start(now);
    o1.stop(now + 0.75); o2.stop(now + 0.75);
  }

  function renderTabs() {
    nav.replaceChildren(...TABS.map(([id, label]) =>
      h('button', {
        type: 'button', role: 'tab', 'aria-selected': String(tab === id),
        onclick: () => { if (tab === id) return; sfx('ui_click'); tab = id; clearKeys(); renderTabs(); renderBody(); },
      }, label),
    ));
  }

  /* ── 1. 사내 BGM 튜너 ── */
  function renderBgm() {
    const cur = G.radio?.ch || 'auto';
    const playing = cur !== 'off' && (G.settings?.music ?? 0.6) > 0;
    const eq = h('div', { className: 'raEq' + (playing ? ' on' : '') },
      h('i'), h('i'), h('i'), h('i'), h('i'),
    );
    const curName = CHANNELS.find((c) => c[0] === cur)?.[1] || '자동';
    const vol = Math.round((G.settings?.music ?? 0.6) * 100);
    const volTxt = h('b', { textContent: `${vol}%` });
    const slider = h('input', {
      type: 'range', min: 0, max: 100, value: vol, 'aria-label': '배경음악 음량',
      oninput: () => {
        const v = Number(slider.value);
        volTxt.textContent = `${v}%`;
        G.setSetting?.('music', v / 100);
        eq.classList.toggle('on', (G.radio?.ch || 'auto') !== 'off' && v > 0);
      },
    });

    const list = h('ul', { className: 'raChList' },
      ...CHANNELS.map(([id, name, desc]) =>
        h('li', {},
          h('button', {
            type: 'button', 'aria-pressed': String(cur === id),
            onclick: () => {
              G.audio?.unlock?.();
              sfx('switch');
              G.radio?.set(id);
              renderBgm();
            },
          },
            h('span', {},
              h('b', { textContent: name }),
              h('small', { textContent: desc }),
            ),
            cur === id ? icon('check') : icon('radio'),
          ),
        ),
      ),
    );

    body.replaceChildren(
      h('section', { className: 'fnCard raNow' },
        eq,
        h('div', {},
          h('small', { textContent: 'NOW TUNED' }),
          h('strong', { textContent: curName }),
        ),
      ),
      h('section', { className: 'fnCard' },
        h('div', { className: 'raVolHead' }, h('span', { textContent: '배경음악 음량' }), volTxt),
        slider,
      ),
      list,
    );
  }

  /* ── 2. 사운드보드 & 미니 전자피아노 ── */
  function renderPad() {
    const octLabel = h('b', { textContent: `옥타브 ${4 + octave}` });
    const keyBtns = new Map();

    const trigger = (semi) => {
      playNote(semi);
      const b = keyBtns.get(semi);
      if (b) {
        b.classList.add('hit');
        setTimeout(() => b.classList.remove('hit'), 160);
      }
    };

    const whites = h('div', { className: 'raWhites' });
    const blacks = h('div', { className: 'raBlacks' });
    const BLACK_POS = { 1: 1, 3: 2, 6: 4, 8: 5, 10: 6 };

    for (const k of KEYS) {
      const btn = h('button', {
        type: 'button',
        className: k.sharp ? 'raBlack' : 'raWhite',
        'aria-label': k.label,
        onpointerdown: (e) => { e.preventDefault(); trigger(k.n); },
      }, h('span', { textContent: k.sharp ? '' : k.label }));
      keyBtns.set(k.n, btn);
      if (k.sharp) {
        btn.style.left = `calc(${BLACK_POS[k.n]} * (100% / 8) - 13px)`;
        blacks.append(btn);
      } else {
        whites.append(btn);
      }
    }

    const playJingle = () => {
      for (const id of jingleTimers) clearTimeout(id);
      jingleTimers = [];
      // 사장컴퍼니 사내 차임 멜로디
      const seq = [[0, 0], [4, 170], [7, 340], [12, 520], [9, 760], [7, 940], [12, 1140]];
      for (const [semi, delay] of seq) {
        jingleTimers.push(setTimeout(() => { if (alive) trigger(semi); }, delay));
      }
    };

    const onKey = (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const hit = KEYS.find((k) => k.key === e.key.toLowerCase());
      if (!hit) return;
      e.preventDefault(); e.stopPropagation();
      trigger(hit.n);
    };
    addEventListener('keydown', onKey, true);
    keyCleanup = () => removeEventListener('keydown', onKey, true);

    const pads = h('div', { className: 'raPads' },
      ...PADS.map(([label, name]) =>
        h('button', {
          type: 'button',
          onclick: () => { G.audio?.unlock?.(); sfx(name); },
        }, label),
      ),
    );

    body.replaceChildren(
      h('section', { className: 'fnCard' },
        h('div', { className: 'raPianoHead' },
          h('h3', { textContent: '미니 전자피아노' }),
          h('div', { className: 'raOct' },
            h('button', { type: 'button', 'aria-label': '옥타브 내리기', onclick: () => { sfx('ui_click'); octave = Math.max(-1, octave - 1); octLabel.textContent = `옥타브 ${4 + octave}`; } }, icon('minus')),
            octLabel,
            h('button', { type: 'button', 'aria-label': '옥타브 올리기', onclick: () => { sfx('ui_click'); octave = Math.min(1, octave + 1); octLabel.textContent = `옥타브 ${4 + octave}`; } }, icon('plus')),
          ),
        ),
        h('div', { className: 'raPiano' }, whites, blacks),
        h('div', { className: 'fnRow raPianoFoot' },
          h('button', { type: 'button', className: 'main', onclick: playJingle }, icon('star'), '사옥 차임 연주'),
        ),
        h('p', { className: 'note', textContent: '키보드 A~K(검은 건반 W·E·T·Y·U)로도 바로 연주할 수 있어요.' }),
      ),
      h('section', { className: 'fnCard' },
        h('h3', { textContent: '사옥 효과음 패드' }),
        pads,
      ),
    );
  }

  function renderBody() {
    if (tab === 'bgm') renderBgm();
    else renderPad();
  }

  renderTabs();
  renderBody();
  return {
    el: root,
    title: '사내 라디오',
    close() { alive = false; clearKeys(); },
  };
}
