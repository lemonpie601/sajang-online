// phone.html 의 do=phone 이 쓰는 앱마다의 예시. 앱 이름의 함수는 열기 전에, 이름 뒤에 After 가 붙은 함수는 연 뒤에 돈다. (c 게임 창, G 게임, q 주소의 값)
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
  all(c, G) { G.phone.count('camera', 3); },
  // 트위터: 접속 중인 동료 둘(하나는 핸들이 없다)과 명함첩의 동료 둘, 내 핸들. x=empty 동료가 없음, x=long 글자 수를 넘김
  async x(c, G, q) {
    const mode = q.get('x'); if (mode === 'empty') return; const P = (id, name, dept, gen, handle) => ({ id, name, dept, gen, handle, no: '', motto: '', rank: 'staff', look: {}, sp: {} }), { keepCard } = await c.eval('(u) => import(u)')(new URL('js/daily.js', c.location.href).href);
    G.me.prof.handle = 'sample_me'; for (const p of [P('xa', '한별', 'strategy', '3기', 'sample_one'), P('xb', '도윤', 'records', '1기', '')]) G.net.emit('join', { p: { ...p, f: '2F', x: 4000, y: 4000, z: 0, h: 0 } });
    for (const p of [P('xc', '세아', 'creative', '예비', 'sample_four'), P('xd', '이름이아주긴사원입니다', 'creative', '5기', 'sample_long_id1')]) keepCard(p);
  },
  xAfter(c, G, q) { if (q.get('x') === 'long') setTimeout(() => { const t = c.document.querySelector('.xNew textarea'); t.value = '오늘 옥상정원에서 본 하늘이 정말 예뻤어요. '.repeat(8); t.dispatchEvent(new c.Event('input')); }, 400); },
  // 문자. crowd 와 같이 쓴다: phone.html?do=phone:texts&crowd  대화는 a={"to":"x0"}, 받을 사람은 a={"pick":true}. bad 를 붙이면 보내지 못한 말도 보인다
  texts(c, G) { if (G.net.solo) return; const now = Date.now(), p = (id) => G.people.get(id).prof; G.net.emit('dms', { l: [{ p: p('x0'), me: 0, m: '그럼 3시에 카페에서 만나요', at: now - 4 * 6e4, n: 2 }, { p: p('x1'), me: 1, m: '종이는 제가 채워 둘게요', at: now - 95 * 6e4, n: 0 }, { p: { ...p('x2'), id: 'y1', name: '이름이아주긴사원입니다' }, me: 0, m: '빌려 간 서류철은 퇴근 전에 돌려주세요.\n표지에 붙은 번호까지 맞는지 한 번만 더 봐 주세요', at: now - 26 * 36e5, n: 120 }, { p: p('x3'), me: 1, m: '네', at: now - 9 * 864e5, n: 0 }] }); },
  textsAfter(c, G, q) {
    const id = JSON.parse(q.get('a') || '{}').to, t = Date.now(), ago = (m) => t - m * 6e4; if (!id || G.net.solo) return;
    G.net.emit('dmo', { id, p: G.people.get(id)?.prof, r: ago(5), l: id !== 'x0' ? [] : [[0, '어제 회의 자료 봤어요?', ago(1500)], [1, '네 방금 다 읽었어요', ago(1496)], [1, '3쪽 표에 숫자 하나가 빠진 것 같아요', ago(1495)], [0, '아 고칠게요', ago(1490)], [0, '좋은 아침이에요', ago(42)], [0, '오늘 옥상에서 점심 먹을래요?\n김밥 사 갈게요', ago(41)], [0, '아니면 카페도 좋아요', ago(40.5)], [1, '좋아요', ago(30)], [1, '햇빛이 세면 안쪽 자리로 가요. 저번에 그쪽 의자가 하나 흔들리던데 시설관리부에 말해 두었으니 지금은 괜찮을 거예요', ago(29)], [0, 'https://example.com/a/very/long/address/without/any/space/0123456789abcdefghijklmnopqrstuvwxyz', ago(12)], [1, 'ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ', ago(6)]] });
    if (q.has('bad')) { G.inbox.send(id, '이 말은 못 갔어요'); G.net.emit('error', { code: 'dm', to: id, q: G.inbox.get(id).l.at(-1).q, message: '문자를 너무 빨리 보내고 있어요. 잠시 뒤에 보내 주세요.' }); }
  },
  // 사진첩. one 을 붙이면 한 장 보기, empty 를 붙이면 빈 사진첩. 예: do=phone:album&one
  async album(c, G, q) {
    const P = await load(c, 'phone/photos'); await P.clear(); if (q.has('empty')) return; const places = [['RF', '옥상정원'], ['1F', '로비'], ['1F', '카페'], ['2F', '크리에이티브팀']];
    let at = Date.UTC(2026, 11, 31, 5, 10); for (const [i, v] of (await shots(c, G)).reverse().entries()) { const [floor, room] = places[i % 4]; SAMPLES.last = await P.add(v, { floor, room, at: (at += 47 * 6e4) }); }
  },
  albumAfter(c, G, q) { if (q.has('one')) G.phone.open('album', { id: SAMPLES.last.id }); },
  // 뷰파인더. self 앞카메라, poses 동작 줄 펴기, ratio=1:1 비율, zoom=2 확대, shot 한 장 찍은 뒤. 3D를 못 켜는 브라우저(bg)에서도 단추 배치는 보인다
  async cameraAfter(c, G, q) {
    await nap(500); if (!G.finder?.on) { const { createViewfinder } = await load(c, 'phone/viewfinder'); G.phone.close(); (G.finder ||= createViewfinder(G)).open(); } const el = c.document.querySelector('#vf'), press = (s) => el.querySelector(s).click();
    if (q.has('self')) G.finder.flip(true); if (q.has('poses')) press('.vfPose'); if (q.get('ratio')) for (let i = 0; i < 3 && el.querySelector('.vfSet button').textContent !== q.get('ratio'); i++) press('.vfSet button'); for (let z = 1; z < +(q.get('zoom') || 1); z += 0.5) press('.vfZoom button:last-child'); if (q.has('shot')) { await nap(800); G.finder.shoot(); }
  },
};
