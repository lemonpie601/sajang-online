// 사내 음악 앱 & 블루투스 스피커 컨트롤러 (YouTube Data API 차트·음악 검색·재생목록 가져오기 연동)
import { h, toast } from '../ui.js';
import { icon } from '../icons.js';
import { BT_COLORS, OFFICE_TRACKS } from '../music.js';
import { tubeId, tubeListId } from '../tv/core.js';

const mmss = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  const m = Math.floor(s / 60), r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
};

const GENRES = ['Lo-Fi 작업용', '카페 재즈', 'K-POP', '시티팝', '인디 감성', '피아노 BGM'];

let lastSearch = null;   // { q, title, list }
let chartCache = null;   // { at, list }
let musicOnly = true;

export default function music(ctx, arg) {
  const { G, sfx } = ctx;
  const M = G.music;
  if (!M) return { el: h('p', { className: 'note', textContent: '음악 장치를 준비하는 중이에요.' }), title: '음악' };

  let tab = arg?.tab || 'now';
  let alive = true, seekTimer = 0, searching = false, loadingChart = false;

  const nav = h('div', { className: 'fnTabs muTabs', role: 'tablist' });
  const body = h('div', { className: 'fnBody' });
  const root = h('div', { className: 'muApp' }, nav, body);

  const TABS = [
    ['now', '재생'],
    ['find', '차트·검색'],
    ['list', '보관함'],
    ['bt', '스피커'],
  ];

  function renderTabs() {
    const spkN = M.state.speakers.filter((s) => !s.mine && s.f === G.floor).length;
    nav.replaceChildren(...TABS.map(([id, label]) =>
      h('button', {
        type: 'button', role: 'tab', 'aria-selected': String(tab === id),
        onclick: () => { if (tab === id) return; sfx('ui_click'); tab = id; renderTabs(); renderBody(); },
      }, id === 'bt' && spkN ? `${label} (${spkN})` : label),
    ));
  }

  /* ── 1. 지금 재생 ── */
  let progInput = null, progCur = null, progDur = null;
  function renderNow() {
    progInput = progCur = progDur = null;
    const st = M.state, t = st.track || OFFICE_TRACKS[0];
    const joined = st.source === 'join' || st.source === 'auto';
    const joinedSpk = joined ? st.speakers.find((s) => s.id === st.joinedId) : null;
    const ledHex = BT_COLORS[joinedSpk?.c || st.btColor]?.[1] || BT_COLORS.b[1];
    const saved = M.hasTrack(t);

    const art = t.k === 'yt'
      ? h('div', { className: 'muArt yt' + (st.playing ? ' on' : ''), style: `--bt:${ledHex}` },
          h('img', { src: `https://i.ytimg.com/vi/${t.v}/mqdefault.jpg`, alt: '', referrerPolicy: 'no-referrer' }))
      : h('div', { className: 'muDisc' + (st.playing ? ' spin' : ''), style: `--bt:${ledHex}` },
          h('i', { className: 'muHole' }, icon('star')));

    const saveBtn = h('button', {
      type: 'button', className: 'muIconBtn', 'aria-label': saved ? '보관함에서 빼기' : '보관함에 담기',
      'aria-pressed': String(saved),
      onclick: () => {
        if (saved) { M.removeTrack(t.k, t.v); sfx('ui_click'); toast('보관함에서 뺐어요.', 1600); }
        else { M.addTrack(t); sfx('stamp'); toast('보관함에 담았어요.', 1600); }
      },
    }, icon(saved ? 'check' : 'plus'));

    let progEl;
    if (t.k === 'yt') {
      progCur = h('span', { textContent: mmss(st.curSec) });
      progDur = h('span', { textContent: st.durSec ? mmss(st.durSec) : '--:--' });
      progInput = h('input', {
        type: 'range', min: 0, max: Math.max(1, Math.floor(st.durSec || 100)), value: Math.floor(st.curSec || 0),
        disabled: joined || !st.durSec, 'aria-label': '재생 위치',
        onchange: () => M.seek(Number(progInput.value)),
      });
      progEl = h('div', { className: 'muProg' }, progInput, h('div', { className: 'muTimes' }, progCur, progDur));
    } else {
      progEl = h('p', { className: 'muLiveTag', textContent: st.playing ? 'LIVE · 사옥 실시간 연주 중' : '사옥 오리지널 트랙' });
    }

    const repLabel = st.repeat === 'one' ? '1곡 반복' : st.repeat === 'all' ? '전체 반복' : '반복 끔';
    const ctrls = joined
      ? h('div', { className: 'muJoinBar' },
          h('p', { textContent: `${joinedSpk?.name || '사원'}의 블루투스 스피커 ${st.source === 'auto' ? '자동 듣는 중' : '연결됨'}` }),
          h('button', { type: 'button', className: 'main', onclick: () => M.leaveSpeaker() }, icon('close'), st.source === 'auto' ? '이 스피커 음소거' : '스피커 연결 끊기'),
        )
      : h('div', { className: 'muCtrls' },
          h('button', { type: 'button', className: 'muSmall', 'aria-pressed': String(st.shuffle), title: '셔플', onclick: () => { sfx('ui_click'); M.setShuffle(!st.shuffle); } }, '셔플'),
          h('button', { type: 'button', className: 'muStep', 'aria-label': '이전 곡', onclick: () => { sfx('ui_click'); M.next(-1); } }, icon('back')),
          h('button', { type: 'button', className: 'muPlay main', 'aria-label': st.playing ? '일시정지' : '재생', onclick: () => { sfx('ui_click'); M.togglePlay(); } }, icon(st.playing ? 'minus' : 'film')),
          h('button', { type: 'button', className: 'muStep', 'aria-label': '다음 곡', onclick: () => { sfx('ui_click'); M.next(1); } }, icon('go')),
          h('button', { type: 'button', className: 'muSmall', 'aria-pressed': String(st.repeat !== 'off'), title: repLabel, onclick: () => { sfx('ui_click'); M.cycleRepeat(); } }, st.repeat === 'one' ? '1곡' : '반복'),
        );

    const volTxt = h('b', { textContent: `${Math.round(st.vol * 100)}%` });
    const volSlider = h('input', {
      type: 'range', min: 0, max: 100, value: Math.round(st.vol * 100), 'aria-label': '음악 음량',
      oninput: () => { volTxt.textContent = `${volSlider.value}%`; M.setVolume(Number(volSlider.value) / 100); },
    });

    const btBar = h('section', { className: 'fnCard muBtQuick' },
      h('div', { className: 'muBtHead' },
        h('span', {}, icon('bluetooth'), h('b', { textContent: '블루투스 스피커 출력' })),
        h('button', { type: 'button', className: 'muLink', onclick: () => { sfx('ui_click'); tab = 'bt'; renderTabs(); renderBody(); } }, '상세·주변'),
      ),
      h('div', { className: 'muSeg' },
        h('button', { type: 'button', 'aria-pressed': String(st.btMode === 'off' && !joined), onclick: () => M.setBluetooth('off') }, '이어폰'),
        h('button', { type: 'button', 'aria-pressed': String(st.btMode === 'place'), onclick: () => M.setBluetooth('place') }, '앞에 놓기'),
        h('button', { type: 'button', 'aria-pressed': String(st.btMode === 'carry'), onclick: () => M.setBluetooth('carry') }, '휴대'),
      ),
    );

    body.replaceChildren(
      h('section', { className: 'fnCard muNowCard' },
        art,
        h('div', { className: 'muMeta' },
          h('div', {},
            h('strong', { textContent: t.t }),
            h('small', { textContent: t.a || (t.k === 'yt' ? 'YouTube' : '사장컴퍼니') }),
          ),
          saveBtn,
        ),
        progEl,
        ctrls,
        h('div', { className: 'muVol' }, icon('sound'), volSlider, volTxt),
      ),
      btBar,
    );
  }

  /* ── 2. 유튜브 인기 차트 · 검색 · 재생목록 가져오기 ── */
  async function loadChart(force = false) {
    if (G.net?.solo || loadingChart) return;
    if (!force && chartCache && Date.now() - chartCache.at < 30 * 60_000) return;
    loadingChart = true;
    try {
      const { list } = await G.net.api('/api/tube/chart');
      if (Array.isArray(list) && list.length) {
        chartCache = {
          at: Date.now(),
          list: list.map((x) => ({ k: 'yt', v: x.v, t: x.k || '유튜브 음악', a: x.a || '', d: x.d || 0 })),
        };
      }
    } catch { /* 차트 키가 없거나 오프라인이면 조용히 숨긴다 */ } finally {
      loadingChart = false;
      if (alive && tab === 'find') renderFind();
    }
  }

  function renderFind() {
    if (!G.net?.solo && !chartCache && !loadingChart) loadChart();

    const q = h('input', { type: 'search', maxLength: 200, value: lastSearch?.q || '', placeholder: '곡 제목 · 유튜브 영상/재생목록 링크', autocomplete: 'off', spellcheck: false });
    const btn = h('button', { type: 'submit', className: 'main', disabled: searching }, icon('seek'));
    const err = h('p', { className: 'muErr', hidden: true });
    const resHead = h('div', { className: 'muBtHead', hidden: true });
    const resList = h('ul', { className: 'muList' });

    const trackRow = (item, rank = 0) => {
      const saved = M.hasTrack(item);
      const isCur = M.state.track?.k === item.k && M.state.track?.v === item.v && M.state.playing && M.state.source === 'own';
      const sub = [item.a || (item.k === 'yt' ? 'YouTube' : '사옥 음악'), item.d ? mmss(item.d) : ''].filter(Boolean).join(' · ');
      return h('li', { className: isCur ? 'on' : '' },
        h('button', {
          type: 'button', className: 'muRowMain',
          onclick: () => { sfx('ui_click'); M.play(item, 0); tab = 'now'; renderTabs(); renderBody(); },
        },
          rank ? h('em', { className: 'muRank' + (rank <= 3 ? ' top' : ''), textContent: String(rank) }) : null,
          item.k === 'yt'
            ? h('img', { src: `https://i.ytimg.com/vi/${item.v}/default.jpg`, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' })
            : h('i', { className: 'muThumb' }, icon('music')),
          h('span', {}, h('b', { textContent: item.t }), h('small', { textContent: sub })),
        ),
        h('button', {
          type: 'button', className: 'muRowAdd', 'aria-label': saved ? '보관함에 있음' : '보관함에 담기',
          onclick: () => {
            if (saved) { M.removeTrack(item.k, item.v); sfx('ui_click'); }
            else { M.addTrack(item); sfx('stamp'); toast('보관함에 담았어요.', 1500); }
            renderFind();
          },
        }, icon(saved ? 'check' : 'plus')),
      );
    };

    const importAll = (list, playFirst = false) => {
      if (!list?.length) return;
      let added = 0;
      for (const item of [...list].reverse()) if (M.addTrack(item)) added++;
      sfx('stamp');
      toast(added ? `${added}곡을 보관함에 담았어요!` : '이미 보관함에 모두 담겨 있어요.', 2200);
      if (playFirst) { M.play(list[0], 0); tab = 'now'; renderTabs(); renderBody(); }
      else renderFind();
    };

    const fillResults = () => {
      const list = lastSearch?.list || [];
      if (!list.length) { resHead.hidden = true; resList.replaceChildren(); return; }
      resHead.hidden = false;
      resHead.replaceChildren(
        h('h3', { textContent: `${lastSearch.title || '검색 결과'} (${list.length})` }),
        h('button', { type: 'button', className: 'muLink', onclick: () => importAll(list, true) }, '전체 담고 재생'),
      );
      resList.replaceChildren(...list.map((it) => trackRow(it)));
    };

    async function doSearch(presetText) {
      const raw = (presetText ?? q.value).trim();
      if (presetText) q.value = presetText;
      err.hidden = true;
      if (!raw) return;

      // 1) 유튜브 재생목록 링크 (?list=...) 우선 감지 (단, 단일 영상+믹스보다 재생목록 주소일 때)
      const listId = tubeListId(raw);
      const vid = tubeId(raw);
      const isPlaylistUrl = Boolean(listId && (!vid || /\/playlist\b/i.test(raw)));
      if (isPlaylistUrl) {
        if (G.net?.solo) { err.textContent = '재생목록 불러오기는 온라인 사옥에서만 사용할 수 있어요.'; err.hidden = false; return; }
        searching = true; btn.disabled = true;
        resHead.hidden = true;
        resList.replaceChildren(h('li', { className: 'muEmpty', textContent: '유튜브 재생목록을 불러오는 중이에요…' }));
        try {
          const { list } = await G.net.api(`/api/tube/playlist?list=${encodeURIComponent(listId)}`);
          lastSearch = {
            q: raw, title: '유튜브 재생목록',
            list: (Array.isArray(list) ? list : []).map((x) => ({ k: 'yt', v: x.v, t: x.k || '유튜브 음악', a: x.a || '', d: x.d || 0 })),
          };
          sfx('stamp');
        } catch (x) {
          err.textContent = x.message || '재생목록을 불러오지 못했어요.';
          err.hidden = false;
        } finally {
          searching = false;
          if (alive && tab === 'find') { btn.disabled = false; fillResults(); }
        }
        return;
      }

      // 2) 유튜브 단일 영상 링크 -> oEmbed로 즉시 실제 제목/아티스트 조회 후 재생
      if (vid) {
        q.value = '';
        sfx('ui_click');
        searching = true; btn.disabled = true;
        let title = '유튜브 음악', artist = '';
        if (!G.net?.solo) {
          try {
            const info = await G.net.api(`/api/tube/look?v=${encodeURIComponent(vid)}`);
            if (info?.k) title = info.k;
            if (info?.a) artist = info.a;
          } catch { /* 실패해도 바로 재생한다 */ }
        }
        searching = false;
        if (!alive) return;
        M.play({ k: 'yt', v: vid, t: title, a: artist }, 0);
        tab = 'now'; renderTabs(); renderBody();
        return;
      }

      // 3) 키워드 검색 (YouTube Data API v3, 음악 카테고리 우선)
      if (Array.from(raw).length < 2) { err.textContent = '두 글자 이상 적어 주세요.'; err.hidden = false; return; }
      if (G.net?.solo) { err.textContent = '혼자 보기에서는 유튜브 링크를 붙여 넣어 재생해 주세요.'; err.hidden = false; return; }
      searching = true; btn.disabled = true;
      resHead.hidden = true;
      resList.replaceChildren(h('li', { className: 'muEmpty', textContent: '유튜브에서 노래를 찾는 중이에요…' }));
      try {
        const cat = musicOnly ? '&cat=music' : '';
        const { list } = await G.net.api(`/api/tube/find?q=${encodeURIComponent(raw)}${cat}`);
        lastSearch = {
          q: raw, title: `“${raw}” 검색 결과`,
          list: (Array.isArray(list) ? list : []).map((x) => ({ k: 'yt', v: x.v, t: x.k || '유튜브 음악', a: x.a || '', d: x.d || 0 })),
        };
        if (!lastSearch.list.length) { err.textContent = '찾은 노래가 없어요. 다른 검색어나 유튜브 링크를 넣어 보세요.'; err.hidden = false; }
      } catch (x) {
        err.textContent = x.message || '검색하지 못했어요. 유튜브 링크를 직접 붙여 넣어 보세요.';
        err.hidden = false;
      } finally {
        searching = false;
        if (alive && tab === 'find') { btn.disabled = false; fillResults(); }
      }
    }

    const form = h('form', { className: 'fnAdd', onsubmit: (e) => { e.preventDefault(); doSearch(); } }, q, btn);
    const filterRow = h('div', { className: 'muFilterRow' },
      h('button', {
        type: 'button', className: 'muLink', 'aria-pressed': String(musicOnly),
        onclick: () => { sfx('ui_click'); musicOnly = !musicOnly; renderFind(); },
      }, musicOnly ? '음악 카테고리만 ✓' : '전체 영상 검색'),
      h('span', { className: 'muHintTxt', textContent: '재생목록 링크도 붙여넣기 가능' }),
    );
    const genreChips = h('div', { className: 'fnChips' },
      ...GENRES.map((gName) => h('button', { type: 'button', disabled: searching, onclick: () => { sfx('ui_click'); doSearch(gName); } }, gName)),
    );
    fillResults();

    // 한국 유튜브 인기 음악 차트 섹션
    let chartSec = null;
    if (!G.net?.solo) {
      const list = chartCache?.list || [];
      chartSec = h('section', { className: 'fnCard' },
        h('div', { className: 'muBtHead' },
          h('h3', { textContent: '유튜브 인기 음악 차트 TOP 20' }),
          list.length
            ? h('button', { type: 'button', className: 'muLink', onclick: () => importAll(list.slice(0, 10), false) }, 'TOP 10 담기')
            : h('button', { type: 'button', className: 'muLink', disabled: loadingChart, onclick: () => loadChart(true) }, loadingChart ? '불러오는 중' : '새로고침'),
        ),
        h('ul', { className: 'muList' },
          ...(list.length
            ? list.map((it, i) => trackRow(it, i + 1))
            : [h('li', { className: 'muEmpty', textContent: loadingChart ? '인기 음악 차트를 불러오는 중이에요…' : '지금은 차트를 불러올 수 없어요. 검색이나 링크를 이용해 주세요.' })]),
        ),
      );
    }

    body.replaceChildren(
      h('section', { className: 'fnCard' },
        h('h3', { textContent: '유튜브 음악 검색 · 링크 / 재생목록' }),
        form,
        filterRow,
        genreChips,
        err,
        resHead,
        resList,
      ),
      chartSec,
      h('section', { className: 'fnCard' },
        h('h3', { textContent: '사옥 오리지널 트랙 (오프라인 지원)' }),
        h('ul', { className: 'muList' }, ...OFFICE_TRACKS.map((it) => trackRow(it))),
      ),
    );
  }

  /* ── 3. 보관함 (내 플레이리스트) ── */
  function renderList() {
    const list = M.list();
    const rows = list.length
      ? list.map((item) => {
          const isCur = M.state.track?.k === item.k && M.state.track?.v === item.v && M.state.playing && M.state.source === 'own';
          return h('li', { className: isCur ? 'on' : '' },
            h('button', {
              type: 'button', className: 'muRowMain',
              onclick: () => { sfx('ui_click'); M.play(item, 0); tab = 'now'; renderTabs(); renderBody(); },
            },
              item.k === 'yt'
                ? h('img', { src: `https://i.ytimg.com/vi/${item.v}/default.jpg`, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' })
                : h('i', { className: 'muThumb' }, icon('music')),
              h('span', {}, h('b', { textContent: item.t }), h('small', { textContent: item.a || (item.k === 'yt' ? 'YouTube' : '사옥 음악') })),
            ),
            h('button', {
              type: 'button', className: 'muRowAdd', 'aria-label': '삭제',
              onclick: () => { sfx('ui_click'); M.removeTrack(item.k, item.v); },
            }, icon('close')),
          );
        })
      : [h('li', { className: 'muEmpty', textContent: '담아 둔 곡이 없어요. 차트·검색 탭에서 +를 누르거나 유튜브 재생목록 링크를 붙여 넣어 보세요.' })];

    body.replaceChildren(
      h('section', { className: 'fnCard' },
        h('div', { className: 'muBtHead' },
          h('h3', { textContent: `내 플레이리스트 (${list.length}/50)` }),
          list.length > 0 && h('button', { type: 'button', className: 'muLink', onclick: () => { sfx('ui_click'); M.play(list[0], 0); tab = 'now'; renderTabs(); renderBody(); } }, '처음부터 재생'),
        ),
        h('ul', { className: 'muList' }, ...rows),
      ),
    );
  }

  /* ── 4. 블루투스 스피커 ── */
  function renderBt() {
    const st = M.state;
    const myCard = h('section', { className: 'fnCard' },
      h('div', { className: 'muBtHead' },
        h('span', {}, icon('bluetooth'), h('b', { textContent: '내 블루투스 스피커' })),
        h('em', { className: 'muStat' + (st.btMode !== 'off' ? ' on' : ''), textContent: st.btMode === 'place' ? '배치됨' : st.btMode === 'carry' ? '휴대 중' : '꺼짐' }),
      ),
      h('div', { className: 'muSeg' },
        h('button', { type: 'button', 'aria-pressed': String(st.btMode === 'off'), onclick: () => M.setBluetooth('off') }, '꺼짐 (이어폰)'),
        h('button', { type: 'button', 'aria-pressed': String(st.btMode === 'place'), onclick: () => M.setBluetooth('place') }, '앞에 놓기'),
        h('button', { type: 'button', 'aria-pressed': String(st.btMode === 'carry'), onclick: () => M.setBluetooth('carry') }, '휴대하기'),
      ),
      h('div', { className: 'muColors' },
        h('span', { textContent: 'LED 색상' }),
        ...Object.entries(BT_COLORS).map(([k, [label, hex]]) =>
          h('button', {
            type: 'button', className: 'muDot', title: label, 'aria-label': label,
            'aria-pressed': String(st.btColor === k), style: `--c:${hex}`,
            onclick: () => { sfx('ui_click'); M.setColor(k); },
          }),
        ),
      ),
      h('p', { className: 'note', textContent: '스피커를 켜면 3D 사옥에 스피커와 음표가 보이고, 주변 사원에게 가까이 갈수록 자동으로 들려요.' }),
    );

    const others = st.speakers.filter((s) => !s.mine);
    const spkRows = others.length
      ? others.map((s) => {
          const hex = BT_COLORS[s.c]?.[1] || BT_COLORS.b[1];
          const same = s.f === G.floor;
          const distTxt = same && Number.isFinite(s.dist) ? `${s.dist.toFixed(1)}m` : `${s.f}`;
          const stateTxt = s.auto ? '자동 듣는 중' : s.joined ? '연결됨' : s.muted ? '음소거됨' : '';
          return h('li', { className: s.joined ? 'on' : '' },
            h('i', { className: 'muSpkDot', style: `background:${hex}` }),
            h('div', { className: 'muSpkInfo' },
              h('b', { textContent: `${s.name}의 스피커` }),
              h('small', { textContent: `${s.on ? '♪ ' : '⏸ '}${s.t} · ${distTxt}${stateTxt ? ' · ' + stateTxt : ''}` }),
            ),
            h('button', {
              type: 'button', className: s.joined ? '' : 'main',
              onclick: () => (s.joined ? M.leaveSpeaker() : M.joinSpeaker(s.id)),
            }, s.joined ? '음소거' : s.muted ? '다시 듣기' : '같이 듣기'),
          );
        })
      : [h('li', { className: 'muEmpty', textContent: '주변에 켜진 다른 사원의 블루투스 스피커가 없어요.' })];

    body.replaceChildren(
      myCard,
      h('section', { className: 'fnCard' },
        h('div', { className: 'muBtHead' },
          h('h3', { textContent: `주변 블루투스 스피커 (${others.length})` }),
          h('button', {
            type: 'button', className: 'muLink', 'aria-pressed': String(st.autoHear),
            onclick: () => { sfx('ui_click'); M.setAutoHear(!st.autoHear); },
          }, st.autoHear ? '자동 듣기 ON' : '자동 듣기 OFF'),
        ),
        h('ul', { className: 'muSpkList' }, ...spkRows),
      ),
    );
  }

  function renderBody() {
    if (tab === 'now') renderNow();
    else if (tab === 'find') renderFind();
    else if (tab === 'list') renderList();
    else renderBt();
  }

  const unsub = M.onChange(() => {
    if (!alive) return;
    renderTabs();
    if (tab !== 'find') renderBody();
  });

  seekTimer = setInterval(() => {
    if (!alive || tab !== 'now' || !progInput) return;
    const st = M.state;
    if (st.track?.k !== 'yt') return;
    if (st.durSec > 0) {
      progInput.max = Math.floor(st.durSec);
      progInput.disabled = st.source !== 'own';
      progDur.textContent = mmss(st.durSec);
    }
    if (document.activeElement !== progInput) progInput.value = Math.floor(st.curSec || 0);
    progCur.textContent = mmss(st.curSec || 0);
  }, 450);

  renderTabs();
  renderBody();
  return {
    el: root,
    title: '음악 · 블루투스',
    close() { alive = false; clearInterval(seekTimer); unsub(); },
  };
}
