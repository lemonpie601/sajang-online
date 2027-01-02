// 사내폰/PC '퀘스트' 앱: 일일 업무 보상 · 사내 심부름 수주 · 주간 미션 · 업적/칭호 · 포인트 복지샵
import { h, toast } from '../ui.js';
import { icon } from '../icons.js';
import { status as jobStatus } from '../jobs.js';
import { ACHIEVEMENTS, ERRANDS, PERKS, WEEKLY_QUESTS } from '../quests.js';

export default function questApp(ctx) {
  const { G, sfx } = ctx;
  const Q = G.quests;
  let tab = 'daily'; // 'daily' | 'weekly' | 'ach' | 'shop'

  const ptsVal = h('b');
  const titleVal = h('small');
  const header = h('div', { className: 'qsHead' },
    h('div', { className: 'qsWallet' },
      h('span', { className: 'qsBadge', textContent: 'SC 포인트' }),
      ptsVal,
    ),
    h('div', { className: 'qsTitleBox' },
      h('span', { textContent: '장착 칭호' }),
      titleVal,
    ),
  );

  const tabs = h('div', { className: 'qsTabs' },
    ...[['daily', '일일·심부름'], ['weekly', '주간'], ['ach', '업적·칭호'], ['shop', '복지샵']].map(([k, label]) =>
      h('button', {
        type: 'button',
        'data-tab': k,
        className: tab === k ? 'on' : '',
        textContent: label,
        onclick: () => {
          sfx('ui_click');
          tab = k;
          for (const b of tabs.children) b.classList.toggle('on', b.dataset.tab === k);
          render();
        },
      }),
    ),
  );

  const body = h('div', { className: 'qsBody' });

  function progBar(cur, max) {
    const pct = Math.min(100, Math.round((cur / Math.max(1, max)) * 100));
    return h('div', { className: 'qsBar' }, h('i', { style: `width:${pct}%` }));
  }

  function renderDaily(d) {
    const dailyJobs = G.dailyJobs?.() || [];
    const prog = G.dailyProg?.() || {};
    const doneCount = dailyJobs.filter((j) => jobStatus(j, prog).done).length;
    const allDone = dailyJobs.length > 0 && doneCount === dailyJobs.length;
    const allClaimed = d.dailyClaimed.includes('__all__');

    const dailyCards = dailyJobs.map((j) => {
      const st = jobStatus(j, prog);
      const claimed = d.dailyClaimed.includes(j.id);
      return h('div', { className: `qsCard${st.done ? ' done' : ''}` },
        h('div', { className: 'qsInfo' },
          h('b', { textContent: j.name }),
          h('small', { textContent: st.done ? '완료!' : st.text.replace(`${j.name}: `, '') }),
        ),
        st.done
          ? h('button', {
              type: 'button',
              className: claimed ? 'qsBtn off' : 'qsBtn claim',
              disabled: claimed,
              textContent: claimed ? '수령 완료' : '+35P 받기',
              onclick: () => { if (Q.claimDaily(j.id)) render(); },
            })
          : h('span', { className: 'qsTag', textContent: '+35P' }),
      );
    });

    const bonusRow = h('div', { className: `qsCard bonus${allDone ? ' done' : ''}` },
      h('div', { className: 'qsInfo' },
        h('b', { textContent: `오늘의 업무 올클리어 (${doneCount}/${dailyJobs.length})` }),
        h('small', { textContent: '오늘의 업무를 모두 마치면 추가 포인트를 받아요.' }),
      ),
      allDone
        ? h('button', {
            type: 'button',
            className: allClaimed ? 'qsBtn off' : 'qsBtn claim',
            disabled: allClaimed,
            textContent: allClaimed ? '수령 완료' : '+100P 받기',
            onclick: () => { if (Q.claimDaily('__all__')) render(); },
          })
        : h('span', { className: 'qsTag', textContent: '+100P' }),
    );

    // 진행 중 심부름
    let activeErrandEl = null;
    if (d.errand) {
      const def = ERRANDS.find((e) => e.id === d.errand.id);
      if (def) {
        const idx = def.steps.findIndex((st, i) => (d.errand.prog[i] || 0) < st.n);
        const curSt = def.steps[Math.max(0, idx)];
        const curN = d.errand.prog[Math.max(0, idx)] || 0;
        activeErrandEl = h('div', { className: 'qsCard active' },
          h('div', { className: 'qsInfo' },
            h('b', { textContent: `진행 중 · ${def.name}` }),
            h('small', { textContent: `${curSt.t}${curSt.n > 1 ? ` (${curN}/${curSt.n})` : ''}` }),
            progBar(curN, curSt.n),
          ),
          h('button', {
            type: 'button', className: 'qsBtn quiet', textContent: '포기',
            onclick: () => { sfx('ui_click'); Q.cancelErrand(); render(); },
          }),
        );
      }
    }

    const errandList = ERRANDS.map((e) => {
      const isCur = d.errand?.id === e.id;
      return h('div', { className: `qsCard${isCur ? ' active' : ''}` },
        h('div', { className: 'qsInfo' },
          h('b', {}, h('em', { className: 'qsChip', textContent: e.tag }), ' ', e.name),
          h('small', { textContent: e.steps.map((x) => x.t).join(' → ') }),
        ),
        h('button', {
          type: 'button',
          className: isCur ? 'qsBtn off' : 'qsBtn',
          disabled: isCur,
          textContent: isCur ? '진행 중' : `+${e.pts}P 수주`,
          onclick: () => { sfx('ui_click'); Q.startErrand(e.id); render(); },
        }),
      );
    });

    body.replaceChildren(...[
      h('h3', { className: 'qsSec', textContent: '오늘의 업무 보상' }),
      ...dailyCards,
      bonusRow,
      h('h3', { className: 'qsSec', textContent: `사내 심부름 게시판 (누적 ${d.errandsDone}건 완료)` }),
      activeErrandEl,
      ...errandList,
    ].filter(Boolean));
  }

  function renderWeekly(d) {
    const cards = WEEKLY_QUESTS.map((q) => {
      const cur = Math.min(q.step.n, d.weeklyProg[q.id] || 0);
      const done = cur >= q.step.n;
      const claimed = d.weeklyClaimed.includes(q.id);
      return h('div', { className: `qsCard${done ? ' done' : ''}` },
        h('div', { className: 'qsInfo' },
          h('b', { textContent: q.name }),
          h('small', { textContent: `${q.desc} (${cur}/${q.step.n})` }),
          progBar(cur, q.step.n),
        ),
        done
          ? h('button', {
              type: 'button',
              className: claimed ? 'qsBtn off' : 'qsBtn claim',
              disabled: claimed,
              textContent: claimed ? '수령 완료' : `+${q.pts}P`,
              onclick: () => { if (Q.claimWeekly(q.id)) render(); },
            })
          : h('span', { className: 'qsTag', textContent: `+${q.pts}P` }),
      );
    });
    body.replaceChildren(
      h('p', { className: 'qsSub', textContent: '주간 미션은 매주 월요일 자정(KST)에 초기화돼요.' }),
      ...cards,
    );
  }

  function renderAch(d) {
    const titlePills = d.titles.length
      ? h('div', { className: 'qsTitles' },
          h('button', {
            type: 'button', className: !d.title ? 'on' : '', textContent: '칭호 해제',
            onclick: () => { sfx('ui_click'); Q.equipTitle(''); render(); },
          }),
          ...d.titles.map((t) => h('button', {
            type: 'button',
            className: d.title === t ? 'on' : '',
            textContent: `「${t}」`,
            onclick: () => { sfx('stamp'); Q.equipTitle(t); toast(`칭호 「${t}」을 장착했어요!`); render(); },
          })),
        )
      : h('p', { className: 'qsSub', textContent: '업적을 달성하고 보상을 받으면 칭호가 해금돼요.' });

    const cards = ACHIEVEMENTS.map((a) => {
      const cur = Math.min(a.step.n, d.achProg[a.id] || 0);
      const done = cur >= a.step.n;
      const claimed = d.achClaimed.includes(a.id);
      return h('div', { className: `qsCard${done ? ' done' : ''}` },
        h('div', { className: 'qsInfo' },
          h('b', { textContent: a.name }),
          h('small', { textContent: `${a.desc} (${cur}/${a.step.n}) · 칭호 「${a.title}」` }),
          progBar(cur, a.step.n),
        ),
        done
          ? h('button', {
              type: 'button',
              className: claimed ? 'qsBtn off' : 'qsBtn claim',
              disabled: claimed,
              textContent: claimed ? '완료' : `+${a.pts}P`,
              onclick: () => { if (Q.claimAch(a.id)) render(); },
            })
          : h('span', { className: 'qsTag', textContent: `+${a.pts}P` }),
      );
    });

    body.replaceChildren(
      h('h3', { className: 'qsSec', textContent: `보유 칭호 (${d.titles.length}개)` }),
      titlePills,
      h('h3', { className: 'qsSec', textContent: `사옥 업적 (${d.achClaimed.length}/${ACHIEVEMENTS.length})` }),
      ...cards,
    );
  }

  function renderShop(d) {
    const cards = PERKS.map((p) => h('div', { className: 'qsCard' },
      h('div', { className: 'qsInfo' },
        h('b', { textContent: p.name }),
        h('small', { textContent: p.desc }),
      ),
      h('button', {
        type: 'button',
        className: d.pts >= p.cost ? 'qsBtn claim' : 'qsBtn off',
        disabled: d.pts < p.cost,
        textContent: `${p.cost}P`,
        onclick: () => {
          const r = Q.buyPerk(p.id);
          if (r.error) toast(r.error);
          else render();
        },
      }),
    ));
    body.replaceChildren(
      h('p', { className: 'qsSub', textContent: '퀘스트로 모은 SC 포인트로 사옥 이펙트와 VIP 간식을 바로 사용할 수 있어요.' }),
      ...cards,
    );
  }

  function render() {
    const d = Q.state;
    ptsVal.textContent = `${d.pts.toLocaleString()} P`;
    titleVal.textContent = d.title ? `「${d.title}」` : '없음';
    if (tab === 'daily') renderDaily(d);
    else if (tab === 'weekly') renderWeekly(d);
    else if (tab === 'ach') renderAch(d);
    else renderShop(d);
  }

  render();

  const el = h('div', { className: 'qsRoot' }, header, tabs, body);
  return {
    el,
    title: '사옥 퀘스트',
    acts: [['feed', '사옥피드', () => ctx.go('feed')]],
    on: { quest: () => render() },
  };
}
