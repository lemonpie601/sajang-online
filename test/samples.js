// phone.html 의 do=phone 이 쓰는 앱마다의 예시(do=pc 도 같다). 앱 이름의 함수는 열기 전에, 이름 뒤에 After 가 붙은 함수는 연 뒤에 돈다. (c 게임 창, G 게임, q 주소의 값)
const load = (c, n) => c.eval('(u) => import(u)')(new URL(`js/${n}.js`, c.location.href).href), nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
// 사옥 배경 그림을 여러 비율로 잘라 만든 사진. 셀카처럼 내 캐릭터를 얹은 것도 섞는다
async function shots(c, G) {
  const { figure } = await load(c, 'ui'), bg = new Image(); bg.crossOrigin = 'anonymous'; bg.src = 'bg.jpg'; await bg.decode(); const W = bg.width, H = bg.height;
  return [[900, 1200, 0.1, 'joy'], [1200, 900, 0.3], [1000, 1000, 0.6, 'wave'], [900, 1200, 0.75], [1200, 900, 0.05, 'idle'], [900, 1200, 0.45], [1000, 1000, 0.2]].map(([w, h, at, pose]) => {
    const v = c.document.createElement('canvas'); v.width = w; v.height = h; const g = v.getContext('2d'), k = Math.max(w / W, h / H) * 1.15; g.drawImage(bg, -(W * k - w) * at, -(H * k - h) * 0.6, W * k, H * k);
    if (pose) { const f = figure(G.me.avatar, pose), s = h * 1.15 / f.height; g.drawImage(f, (w - f.width * s) / 2, h * 0.3, f.width * s, f.height * s); } return v;
  });
}
export const SAMPLES = {
  // ring 을 붙이면 화면을 연 뒤에 문자 알림이 내려온다
  all(c, G, q) { G.phone.count('camera', 3); if (q.has('ring')) for (const t of [1500, 7000, 12500]) setTimeout(() => G.phone.ring({ app: 'texts', arg: { to: 'x0' }, title: '초코', text: '오늘 옥상에서 점심 먹을래요?' }), t); },
  // 문자. crowd 와 같이 쓴다: phone.html?do=phone:texts&crowd  대화는 a={"to":"x0"}, 받을 사람은 a={"pick":true}. bad 를 붙이면 보내지 못한 말도 보인다
  texts(c, G) { if (G.net.solo) return; const now = Date.now(), p = (id) => G.people.get(id).prof; G.net.emit('dms', { l: [{ p: p('x0'), me: 0, m: '그럼 3시에 카페에서 만나요', at: now - 4 * 6e4, n: 2 }, { p: p('x1'), me: 1, m: '종이는 제가 채워 둘게요', at: now - 95 * 6e4, n: 0 }, { p: { ...p('x2'), id: 'y1', name: '이름이아주긴사원입니다' }, me: 0, m: '빌려 간 서류철은 퇴근 전에 돌려주세요.\n표지에 붙은 번호까지 맞는지 한 번만 더 봐 주세요', at: now - 26 * 36e5, n: 120 }, { p: p('x3'), me: 1, m: '네', at: now - 9 * 864e5, n: 0 }] }); },
  // pic 을 붙이면 사진이 오간 대화, clip 을 더하면 붙여 놓은 사진, from 을 더하면 고르는 줄, big 을 더하면 크게 보기
  async textsAfter(c, G, q) {
    const id = JSON.parse(q.get('a') || '{}').to, t = Date.now(), ago = (m) => t - m * 6e4; if (!id || G.net.solo) return;
    G.net.emit('dmo', { id, p: G.people.get(id)?.prof, r: ago(5), l: id !== 'x0' ? [] : [[0, '어제 회의 자료 봤어요?', ago(1500)], [1, '네 방금 다 읽었어요', ago(1496)], [1, '3쪽 표에 숫자 하나가 빠진 것 같아요', ago(1495)], [0, '아 고칠게요', ago(1490)], [0, '좋은 아침이에요', ago(42)], [0, '오늘 옥상에서 점심 먹을래요?\n김밥 사 갈게요', ago(41)], [0, '아니면 카페도 좋아요', ago(40.5)], [1, '좋아요', ago(30)], [1, '햇빛이 세면 안쪽 자리로 가요. 저번에 그쪽 의자가 하나 흔들리던데 시설관리부에 말해 두었으니 지금은 괜찮을 거예요', ago(29)], [0, 'https://example.com/a/very/long/address/without/any/space/0123456789abcdefghijklmnopqrstuvwxyz', ago(12)], [1, 'ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ', ago(6)]] });
    if (q.has('pic')) {
      const { shrink } = await load(c, 'phone/pics'), P = []; for (const v of (await shots(c, G)).slice(0, 4)) P.push(await shrink(await new Promise((ok) => v.toBlob(ok, 'image/jpeg', 0.9)))); P.slice(1).forEach((p, i) => G.inbox.pics.keep(`p${i}`, p.blob, p.url));
      const x = (i) => [`p${i}`, P[i + 1].w, P[i + 1].h], net = c.fetch; c.fetch = (u, o) => (/\/api\/pic\//.test(u) ? Promise.resolve(new c.Response('{"error":"pic_old","message":"기간이 지난 사진이에요."}', { status: 404 })) : net.call(c, u, o));
      G.net.emit('dmo', { id, p: G.people.get(id)?.prof, r: ago(5), l: [[0, '', ago(3000), ['old', 1200, 900]], [0, '지난달에 찍은 거예요', ago(2999)], [1, '', ago(40), x(0)], [0, '와 여기 어디예요?', ago(39)], [0, '저도 하나 찍었어요', ago(20), x(1)], [1, '같이 찍을 걸 그랬네요', ago(6)]] });
      if (q.has('clip')) G.inbox.clips.set(id, P[0]); if (q.has('clip')) G.phone.open('texts', { to: id }); if (q.has('from')) setTimeout(() => c.document.querySelector('.txPlus').click(), 300); if (q.has('big')) setTimeout(() => [...c.document.querySelectorAll('.txPic:enabled')].at(-1).click(), 300);
    }
    if (q.has('bad')) { G.inbox.send(id, '이 말은 못 갔어요'); G.net.emit('error', { code: 'dm', to: id, q: G.inbox.get(id).l.at(-1).q, message: '문자를 너무 빨리 보내고 있어요. 잠시 뒤에 보내 주세요.' }); }
  },
  // 사진첩. one 을 붙이면 한 장 보기, empty 를 붙이면 빈 사진첩, login 을 붙이면 아이디가 있는 사원의 것(다른 기기에서 찍어 아직 못 받은 사진 두 장이 섞인다). 예: do=phone:album&one
  async album(c, G, q) {
    const P = await load(c, 'phone/photos'); await P.clear(); if (q.has('empty')) return; const places = [['RF', '옥상정원'], ['1F', '로비'], ['1F', '카페'], ['2F', '크리에이티브팀']];
    let at = Date.UTC(2026, 11, 31, 5, 10); for (const [i, v] of (await shots(c, G)).reverse().entries()) { const [floor, room] = places[i % 4]; SAMPLES.last = await P.add(v, { floor, room, at: (at += 47 * 6e4) }); }
    if (q.has('login')) { const { store } = await load(c, 'net'); store.set({ login: 'moka_01', album: { v: 1, del: [], list: [1, 4].map((n) => [SAMPLES.last.at - n * 47 * 6e4 - 6e4, '1F', '로비', 900, 1200]) } }); }
  },
  albumAfter(c, G, q) { if (q.has('one')) G.phone.open('album', { id: SAMPLES.last.id }); },
  // 뷰파인더. self 앞카메라, poses 동작 줄 펴기, ratio=1:1 비율, zoom=2 확대, shot 한 장 찍은 뒤. 3D를 못 켜는 브라우저(bg)에서도 단추 배치는 보인다
  async cameraAfter(c, G, q) {
    await nap(500); if (!G.finder?.on) { const { createViewfinder } = await load(c, 'phone/viewfinder'); G.phone.close(); (G.finder ||= createViewfinder(G)).open(); } const el = c.document.querySelector('#vf'), press = (s) => el.querySelector(s).click();
    if (q.has('self')) G.finder.flip(true); if (q.has('poses')) press('.vfPose'); if (q.get('ratio')) for (let i = 0; i < 3 && el.querySelector('.vfSet button').textContent !== q.get('ratio'); i++) press('.vfSet button'); for (let z = 1; z < +(q.get('zoom') || 1); z += 0.5) press('.vfZoom button:last-child'); if (q.has('shot')) { await nap(800); G.finder.shoot(); }
  },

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

  // 메일함: 서버 흉내를 내서 사원들의 메일도 주고받는다. 간부들의 메일은 흉내 없이 진짜로 온다. crowd 와 같이 쓴다: do=pc:mail&crowd  a={"id":1} 그 메일부터, solo 를 붙이면 혼자 보기, slow 본문이 안 온다
  mail(c, G, q) {
    if (q.has('solo')) return; const net = G.net, me = G.me.prof, P = [...G.people.values()].map((e) => e.prof).slice(0, 4), soon = (f) => setTimeout(f, 150); net.solo = false; net.live = true; if (!P.length) return;
    const T = [['옥상 사진 보내 드려요', '아까 찍은 사진은 게시판에 올려 뒀어요.\n\n다음에는 밤에도 한번 가 봐요. 별이 잘 보인대요.'], ['회의실 예약 바꿨습니다', '2층 회의실 B를 3시에서 4시로 옮겼어요.\n혹시 안 되는 분은 답장 주세요.'], ['인수인계 문서 제목이 아주아주 길어서 한 줄에 다 안 들어가는 메일', '제목이 길 때 어떻게 보이는지 보려고요.']];
    let n = 100; const inn = T.map(([k, m], i) => ({ id: i + 1, p: P[i % P.length], k, m, g: m.replace(/\s+/g, ' ').slice(0, 60), at: Date.now() - (i * 190 + 12) * 6e4, r: i ? 1 : 0 })), out = [{ id: 50, p: P[0], k: '라테 잘 마셨어요', m: '고마워요! 다음에는 제가 살게요.', g: '고마워요! 다음에는 제가 살게요.', at: Date.now() - 4e6, r: 1 }], bare = ({ m, ...x }) => x;
    net.send = (x) => {
      if (x.t === 'mails') soon(() => net.emit('mails', { in: inn.map(bare), out: out.map(bare) })); if (x.t === 'mailo' && !q.has('slow')) soon(() => net.emit('mailo', { id: x.id, m: [...inn, ...out].find((y) => y.id === x.id).m }));
      if (x.t === 'mail') soon(() => (/거절/.test(x.k) ? net.emit('error', { code: 'mail', message: '메일은 10초에 한 통 보낼 수 있어요. 조금 뒤에 보내 주세요.', q: x.q }) : net.emit('mail', { me: 1, id: ++n, p: P.find((p) => p.id === x.to), k: x.k, m: x.m, at: Date.now(), q: x.q }))); if (x.t === 'mailx') soon(() => net.emit('mailx', { ids: [x.id] }));
    };
    if (q.has('ring')) setTimeout(() => net.emit('mail', { me: 0, id: 90, p: P[1], k: '점심 메뉴 정했어요?', g: '저는 국밥이요', at: Date.now() }), 2500); void me;
  },
  async log(c) { Object.assign((await load(c, 'daily')).today(), { in: '09:02', minutes: 134, rooms: ['1F 로비', '1F 사내 카페', '2F 크리에이티브팀', 'RF 옥상정원'], jobs: ['카페에서 음료 받기', '화이트보드에 그리기', '다른 사원에게 명함 건네기'], met: ['한별', '도윤'], items: ['카페라테', '결재 서류'], cards: 2, given: 1, memo: '라테가 맛있었다' }); },

  // 고른 카메라(a={"cam":"cafe"}) 앞에 사원 셋을 세운다
  async cctv(c, G, q) { const load = (n) => c.eval('(u) => import(u)')(new URL(`js/${n}.js`, c.location.href).href), { CAMS } = await load('cctv'), { planOf } = await load('world/building'), k = CAMS.find((v) => v.id === JSON.parse(q.get('a') || '{}').cam) || CAMS[0], P = planOf(k.f), a = k.yaw * Math.PI / 180; G.net.solo = false; G.net.live = true; [[0, 3.6, 180], [-1, 4.4, 0], [1.1, 4.9, 90]].forEach(([side, far, turn], i) => G.net.emit('join', { p: { ...G.me.prof, id: 'v' + i, name: ['한별', '도윤', '세아'][i], look: { hairBack: i, outfit: i }, f: k.f, x: Math.round((P.x(k.px) + Math.sin(a) * far - Math.cos(a) * side + 40) * 100), y: Math.round((P.z(k.py) + Math.cos(a) * far + Math.sin(a) * side + 40) * 100), z: 0, h: ((k.yaw + turn) % 360 + 360) % 360 } })); },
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
