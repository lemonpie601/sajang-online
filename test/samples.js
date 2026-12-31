// phone.html 의 do=phone 과 do=pc 가 쓰는 앱마다의 예시. 앱 이름의 함수는 열기 전에, 이름 뒤에 After 가 붙은 함수는 연 뒤에 돈다. (c 게임 창, G 게임, q 주소의 값)
const load = (c, n) => c.eval('(u) => import(u)')(new URL(`js/${n}.js`, c.location.href).href);
export const SAMPLES = {
  all(c, G) { G.phone.count('camera', 3); },

  // 사내게시판: 서버 흉내를 내서 목록, 더 보기, 쓰기, 지우기가 다 된다. 20초 안에 두 번 올리면 거절한다
  board(c, G, q) {
    const mode = q.get('board') || ''; if (mode === 'trainee') G.me.prof.rank = 'trainee'; G.posts.reset(); if (q.has('draft')) Object.assign(G.posts.draft, { k: '토요일 산책 같이 가실 분', m: '이번 주 토요일 오후 두 시에\n로비에서 모여요.' }); if (mode === 'solo') return;
    const net = G.net, me = G.me.prof, soon = (f) => setTimeout(f, 120); net.solo = false; if (mode === 'off') { net.live = false; return; } net.live = true;
    let list = mode === 'empty' ? [] : Array.from({ length: 26 }, (_, i) => { const id = 26 - i, [k, m] = WORDS[i % WORDS.length], w = i === 3 ? [me.name, me.dept, me.gen, me.id] : WHO[i % WHO.length]; return { id, by: w[3] || 's' + (i % WHO.length), name: w[0], dept: w[1], gen: w[2], k, m, at: Date.now() - i * i * 47 * 6e4 - 4 * 6e4 }; }), at = 0;
    net.send = (m) => {
      if (m.t === 'posts' && mode !== 'wait' && mode !== 'error') soon(() => { const l = list.filter((p) => !m.b || p.id < m.b); net.emit('posts', { list: l.slice(0, 20), more: l.length > 20 ? 1 : 0, b: m.b || null }); });
      if (m.t === 'post') soon(() => { if (Date.now() - at < 20000) return net.emit('error', { code: 'post', message: '글은 20초에 한 번 쓸 수 있어요.', q: m.q }); at = Date.now(); const p = { id: (list[0]?.id || 0) + 1, by: me.id, name: me.name, dept: me.dept, gen: me.gen, k: m.k, m: m.m, at }; list = [p, ...list]; net.emit('post', { p, q: m.q }); });
      if (m.t === 'unpost') soon(() => { list = list.filter((p) => p.id !== m.id); net.emit('unpost', { ids: [m.id] }); });
    };
  },
  async boardAfter(c, G, q) { for (const t of (q.get('press') || '').split(',').filter(Boolean)) { await new Promise((ok) => setTimeout(ok, 500)); [...c.document.querySelectorAll('#phone button, #dlg button')].find((b) => b.offsetParent && (b.textContent + (b.getAttribute('aria-label') || '')).includes(t))?.click(); } },

  async log(c) { Object.assign((await load(c, 'daily')).today(), { in: '09:02', minutes: 134, rooms: ['1F 로비', '1F 사내 카페', '2F 크리에이티브팀', 'RF 옥상정원'], jobs: ['카페에서 음료 받기', '화이트보드에 그리기', '다른 사원에게 명함 건네기'], met: ['한별', '도윤'], items: ['카페라테', '결재 서류'], cards: 2, given: 1, memo: '라테가 맛있었다' }); },
};
const WHO = [['한별', 'strategy', '3기'], ['이름이아주긴사원입니다', 'creative', '5기'], ['도윤', 'records', '1기'], ['세아', 'special', '4기'], ['모카', 'creative', '스태프']];
const WORDS = [
  ['3층 책장 정리했어요', '기록관리실 두 번째 책장의 서류철을 연도순으로 다시 꽂았습니다.\n빌려 가신 분은 원래 칸에 돌려놓아 주세요.\n\n빈 칸에는 이번 주 안에 이름표를 붙일게요.'],
  ['카페 핫초코 마셔 보신 분 계신가요? 많이 단지 궁금해요', '어제부터 고민하고 있어요. 라테보다 많이 달면 저는 못 마실 것 같아요.'],
  ['우산을 찾습니다', '검은색 긴 우산이고 손잡이에 은색 별 스티커가 붙어 있어요.\n어제 저녁 1층 우산꽂이에 두었는데 오늘 보니 없네요.\n보신 분은 전략기획실로 알려 주세요.'],
  ['점심 같이 드실 분', '열두 시 십 분에 로비에서 출발해요.'],
  ['옥상 화분에 물 줬습니다', '오른쪽 끝 화분은 흙이 많이 말라 있었어요. 내일은 다른 분이 한 번 더 봐 주세요.'],
  ['회의실 B 화이트보드', '왼쪽 아래 그림은 아직 쓰는 중이니 지우지 말아 주세요. 금요일에 지우겠습니다.'],
  ['엘리베이터에서 인사해 주신 분께', '짐이 많아서 제대로 인사를 못 드렸어요. 문 잡아 주셔서 고맙습니다.'],
];
