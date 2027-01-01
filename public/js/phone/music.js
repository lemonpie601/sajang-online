// 사내 음악 앱 & 블루투스 스피커 컨트롤러 (멀티 플레이리스트 · YouTube 차트/검색/재생목록 가져오기)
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
  let creatingPly = false, renamingPly = false;

  const nav = h('div', { className: 'fnTabs muTabs', role: 'tablist' });
  const body = h('div', { className: 'fnBody' });
  const root = h('div', { className: 'muApp' }, nav, body);

  const TABS = [
    ['now', '재생'],
    ['find', '차트·검색'],
    ['list', '플레이리스트'],
    ['bt', '스피커'],
  ];

  function renderTabs() {
    const spkN = M.state.speakers.filter((s) => !s.mine && s.f === G.floor).length;
    nav.replaceChildren(...TABS.map(([id, label]) =>
      h('button', {
        type: 'button', role: 'tab', 'aria-selected': String(tab === id),
        onclick: () => { if (tab === id) return; sfx('ui_click'); tab = id; creatingPly = renamingPly = false; renderTabs(); renderBody(); },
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
    const saved = M.hasTrack(t, st.targetPlyId);

    const art = t.k === 'yt'
      ? h('div', { className: 'muArt yt' + (st.playing ? ' on' : ''), style: `--bt:${ledHex}` },
          h('img', { src: `https://i.ytimg.com/vi/${t.v}/mqdefault.jpg`, alt: '', referrerPolicy: 'no-referrer' }))
      : h('div', { className: 'muDisc' + (st.playing ? ' spin' : ''), style: `--bt:${ledHex}` },
          h('i', { className: 'muHole' }, icon('star')));

    const saveBtn = h('button', {
      type: 'button', className: 'muIconBtn', 'aria-label': saved ? '플레이리스트에서 빼기' : '플레이리스트에 담기',
      'aria-pressed': String(saved),
      onclick: () => {
        if (saved) { M.removeTrack(t.k, t.v, st.targetPlyId); sfx('ui_click'); toast('플레이리스트에서 뺐어요.', 1600); }
        else { M.addTrack(t, st.targetPlyId); sfx('stamp'); toast('플레이리스트에 담았어요.', 1600); }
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

    // 재생 대기열 미리보기 (내 음악일 때)
    let upNextEl = null;
    if (!joined && st.queue?.length) {
      const curIdx = st.queue.findIndex((x) => x.k === t.k && x.v === t.v);
      const qCount = st.queue.length;
      const startI = curIdx >= 0 ? Math.max(0, Math.min(curIdx, qCount - 6)) : 0;
      const preview = st.queue.slice(startI, startI + 6);
      upNextEl = h('section', { className: 'fnCard' },
        h('div', { className: 'muBtHead' },
          h('h3', { textContent: `재생 목록 · ${st.activePlyName} (${curIdx >= 0 ? `${curIdx + 1}/${qCount}` : qCount})` }),
          h('button', { type: 'button', className: 'muLink', onclick: () => { sfx('ui_click'); tab = 'list'; renderTabs(); renderBody(); } }, '편집'),
        ),
        h('ul', { className: 'muList' },
          ...preview.map((item, k) => {
            const i = startI + k;
            const on = item.k === t.k && item.v === t.v;
            return h('li', { className: on ? 'on' : '' },
              h('button', {
                type: 'button', className: 'muRowMain',
                onclick: () => { sfx('ui_click'); M.playPlaylist(st.activePlyId, i); },
              },
                h('em', { className: 'muRank' + (on ? ' top' : ''), textContent: on && st.playing ? '▶' : String(i + 1) }),
                h('span', {}, h('b', { textContent: item.t }), h('small', { textContent: item.a || (item.k === 'yt' ? 'YouTube' : '사옥 음악') })),
              ),
            );
          }),
        ),
      );
    }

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
      upNextEl,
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

    const plys = M.playlists();
    const targetId = M.state.targetPlyId;
    const targetPly = plys.find((p) => p.id === targetId) || plys[0];

    const q = h('input', { type: 'search', maxLength: 200, value: lastSearch?.q || '', placeholder: '곡 제목 · 유튜브 영상/재생목록 링크', autocomplete: 'off', spellcheck: false });
    const btn = h('button', { type: 'submit', className: 'main', disabled: searching }, icon('seek'));
    const err = h('p', { className: 'muErr', hidden: true });
    const resHead = h('div', { className: 'muBtHead', hidden: true });
    const resList = h('ul', { className: 'muList' });

    const trackRow = (item, rank = 0) => {
      const saved = M.hasTrack(item, targetId);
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
          type: 'button', className: 'muRowAdd', 'aria-label': saved ? '플레이리스트에서 빼기' : '플레이리스트에 담기',
          onclick: () => {
            if (saved) { M.removeTrack(item.k, item.v, targetId); sfx('ui_click'); }
            else {
              const ok = M.addTrack(item, targetId);
              sfx(ok ? 'stamp' : 'ui_click');
              toast(ok ? `「${targetPly.name}」에 담았어요.` : '이 플레이리스트가 꽉 찼어요(최대 50곡).', 1600);
            }
            renderFind();
          },
        }, icon(saved ? 'check' : 'plus')),
      );
    };

    const importAll = (list, { playFirst = false, asNew = '' } = {}) => {
      if (!list?.length) return;
      let dstId = targetId, dstName = targetPly.name;
      if (asNew) {
        const nid = M.createPlaylist(asNew, list);
        if (nid) {
          dstId = nid; dstName = asNew;
          sfx('stamp');
          toast(`새 플리 「${dstName}」(${list.length}곡)을 만들었어요!`, 2400);
          if (playFirst) { M.playPlaylist(dstId, 0); tab = 'now'; renderTabs(); renderBody(); }
          else { tab = 'list'; renderTabs(); renderBody(); }
          return;
        }
      }
      let added = 0;
      for (const item of list) if (M.addTrack(item, dstId)) added++;
      sfx('stamp');
      toast(added ? `「${dstName}」에 ${added}곡을 담았어요!` : `이미 「${dstName}」에 모두 담겨 있어요.`, 2200);
      if (playFirst) { M.playPlaylist(dstId, 0); tab = 'now'; renderTabs(); renderBody(); }
      else renderFind();
    };

    const fillResults = () => {
      const list = lastSearch?.list || [];
      if (!list.length) { resHead.hidden = true; resList.replaceChildren(); return; }
      resHead.hidden = false;
      resHead.replaceChildren(
        h('h3', { textContent: `${lastSearch.title || '검색 결과'} (${list.length})` }),
        h('button', {
          type: 'button', className: 'muLink',
          onclick: () => importAll(list, { playFirst: true, asNew: lastSearch.asNew || '' }),
        }, lastSearch.asNew ? '새 플리로 쭉 틀기' : '담고 쭉 틀기'),
      );
      resList.replaceChildren(...list.map((it) => trackRow(it)));
    };

    async function doSearch(presetText) {
      const raw = (presetText ?? q.value).trim();
      if (presetText) q.value = presetText;
      err.hidden = true;
      if (!raw) return;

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
            q: raw, title: '유튜브 재생목록', asNew: `가져온 플리`,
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

      if (Array.from(raw).length < 2) { err.textContent = '두 글자 이상 적어 주세요.'; err.hidden = false; return; }
      if (G.net?.solo) { err.textContent = '혼자 보기에서는 유튜브 링크를 붙여 넣어 재생해 주세요.'; err.hidden = false; return; }
      searching = true; btn.disabled = true;
      resHead.hidden = true;
      resList.replaceChildren(h('li', { className: 'muEmpty', textContent: '유튜브에서 노래를 찾는 중이에요…' }));
      try {
        const cat = musicOnly ? '&cat=music' : '';
        const { list } = await G.net.api(`/api/tube/find?q=${encodeURIComponent(raw)}${cat}`);
        lastSearch = {
          q: raw, title: `“${raw}” 검색 결과`, asNew: '',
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
    const plySel = h('select', {
      className: 'muSelect', 'aria-label': '곡을 담을 플레이리스트',
      onchange: () => { sfx('ui_click'); M.setTargetPlaylist(plySel.value); renderFind(); },
    }, ...plys.map((p) => { const opt = new Option(`${p.name} (${p.tracks.length})`, p.id); opt.selected = p.id === targetId; return opt; }));

    const filterRow = h('div', { className: 'muFilterRow' },
      h('button', {
        type: 'button', className: 'muLink', 'aria-pressed': String(musicOnly),
        onclick: () => { sfx('ui_click'); musicOnly = !musicOnly; renderFind(); },
      }, musicOnly ? '음악만 ✓' : '전체 영상'),
      h('label', { className: 'muPickPly' }, h('span', { textContent: '담을 플리' }), plySel),
    );
    const genreChips = h('div', { className: 'fnChips' },
      ...GENRES.map((gName) => h('button', { type: 'button', disabled: searching, onclick: () => { sfx('ui_click'); doSearch(gName); } }, gName)),
    );
    fillResults();

    let chartSec = null;
    if (!G.net?.solo) {
      const list = chartCache?.list || [];
      chartSec = h('section', { className: 'fnCard' },
        h('div', { className: 'muBtHead' },
          h('h3', { textContent: '유튜브 인기 음악 차트 TOP 20' }),
          list.length
            ? h('button', { type: 'button', className: 'muLink', onclick: () => importAll(list.slice(0, 10), { playFirst: true }) }, 'TOP 10 쭉 틀기')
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

  /* ── 3. 내 플레이리스트 (여러 플리 생성·순서 변경·쭉 틀기) ── */
  function renderList() {
    const plys = M.playlists();
    const st = M.state;
    const cur = plys.find((p) => p.id === st.targetPlyId) || plys[0];

    // 플리 탭 칩 목록 + 새 플리 만들기
    const plyChips = h('div', { className: 'fnChips muPlyChips' },
      ...plys.map((p) =>
        h('button', {
          type: 'button',
          'aria-pressed': String(p.id === cur.id),
          onclick: () => { sfx('ui_click'); creatingPly = renamingPly = false; M.setTargetPlaylist(p.id); },
        }, `${p.name} (${p.tracks.length})`),
      ),
      plys.length < 12 && h('button', {
        type: 'button', className: 'muNewPly',
        onclick: () => { sfx('ui_click'); renamingPly = false; creatingPly = !creatingPly; renderList(); },
      }, icon('plus'), '새 플리'),
    );

    let formBox = null;
    if (creatingPly) {
      const inp = h('input', { type: 'text', maxLength: 20, placeholder: '새 플레이리스트 이름 (예: 노동요)', autocomplete: 'off' });
      formBox = h('form', {
        className: 'fnAdd',
        onsubmit: (e) => {
          e.preventDefault();
          const name = inp.value.trim();
          if (!name) return;
          creatingPly = false;
          M.createPlaylist(name);
          sfx('stamp');
          toast(`「${name}」 플레이리스트를 만들었어요!`, 1800);
        },
      }, inp, h('button', { type: 'submit', className: 'main', 'aria-label': '만들기' }, icon('check')));
      setTimeout(() => inp.focus({ preventScroll: true }), 0);
    } else if (renamingPly) {
      const inp = h('input', { type: 'text', maxLength: 20, value: cur.name, placeholder: '플레이리스트 이름', autocomplete: 'off' });
      formBox = h('form', {
        className: 'fnAdd',
        onsubmit: (e) => {
          e.preventDefault();
          const name = inp.value.trim();
          if (!name) return;
          renamingPly = false;
          M.renamePlaylist(cur.id, name);
          sfx('ui_click');
        },
      }, inp, h('button', { type: 'submit', className: 'main', 'aria-label': '저장' }, icon('check')));
      setTimeout(() => inp.focus({ preventScroll: true }), 0);
    }

    const totalSec = cur.tracks.reduce((a, b) => a + (b.d || 0), 0);
    const tracks = cur.tracks;
    const rows = tracks.length
      ? tracks.map((item, idx) => {
          const isCur = st.track?.k === item.k && st.track?.v === item.v && st.playing && st.source === 'own' && st.activePlyId === cur.id;
          const sub = [item.a || (item.k === 'yt' ? 'YouTube' : '사옥 음악'), item.d ? mmss(item.d) : ''].filter(Boolean).join(' · ');
          return h('li', { className: isCur ? 'on' : '' },
            h('button', {
              type: 'button', className: 'muRowMain',
              onclick: () => { sfx('ui_click'); M.playPlaylist(cur.id, idx); tab = 'now'; renderTabs(); renderBody(); },
            },
              h('em', { className: 'muRank' + (isCur ? ' top' : ''), textContent: isCur ? '▶' : String(idx + 1) }),
              item.k === 'yt'
                ? h('img', { src: `https://i.ytimg.com/vi/${item.v}/default.jpg`, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' })
                : h('i', { className: 'muThumb' }, icon('music')),
              h('span', {}, h('b', { textContent: item.t }), h('small', { textContent: sub })),
            ),
            h('div', { className: 'muOrder' },
              h('button', { type: 'button', disabled: idx === 0, 'aria-label': '위로', onclick: () => { sfx('ui_click'); M.moveTrack(cur.id, idx, -1); } }, '↑'),
              h('button', { type: 'button', disabled: idx === tracks.length - 1, 'aria-label': '아래로', onclick: () => { sfx('ui_click'); M.moveTrack(cur.id, idx, 1); } }, '↓'),
            ),
            h('button', {
              type: 'button', className: 'muRowAdd', 'aria-label': '삭제',
              onclick: () => { sfx('ui_click'); M.removeTrack(item.k, item.v, cur.id); },
            }, icon('close')),
          );
        })
      : [h('li', { className: 'muEmpty', textContent: '이 플레이리스트가 비어 있어요. 차트·검색 탭에서 곡 옆 +를 눌러 담아 보세요.' })];

    body.replaceChildren(
      h('section', { className: 'fnCard' },
        h('div', { className: 'muBtHead' },
          h('h3', { textContent: `내 플레이리스트 (${plys.length}/12)` }),
          h('div', { className: 'muMiniActs' },
            h('button', { type: 'button', className: 'muLink', onclick: () => { sfx('ui_click'); creatingPly = false; renamingPly = !renamingPly; renderList(); } }, '이름'),
            plys.length > 1 && h('button', {
              type: 'button', className: 'muLink muDel',
              onclick: () => { sfx('ui_click'); M.deletePlaylist(cur.id); toast(`「${cur.name}」을(를) 지웠어요.`, 1800); },
            }, '삭제'),
          ),
        ),
        plyChips,
        formBox,
      ),
      h('section', { className: 'fnCard' },
        h('div', { className: 'muBtHead' },
          h('h3', { textContent: `${cur.name} · ${tracks.length}곡${totalSec ? ` (${mmss(totalSec)})` : ''}` }),
        ),
        tracks.length > 0 && h('div', { className: 'fnRow' },
          h('button', {
            type: 'button', className: 'main',
            onclick: () => { sfx('ui_click'); M.playPlaylist(cur.id, 0); tab = 'now'; renderTabs(); renderBody(); },
          }, icon('film'), '쭉 틀기'),
          h('button', {
            type: 'button',
            onclick: () => { M.playPlaylist(cur.id, 0, { speakerMode: st.btMode === 'carry' ? 'carry' : 'place' }); tab = 'now'; renderTabs(); renderBody(); },
          }, icon('bluetooth'), '스피커로 쭉 틀기'),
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
