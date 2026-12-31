// phone.html 의 do=phone 이 쓰는 앱마다의 예시. 앱 이름의 함수는 열기 전에, 이름 뒤에 After 가 붙은 함수는 연 뒤에 돈다. (c 게임 창, G 게임, q 주소의 값)
export const SAMPLES = {
  all(c, G) { G.phone.count('camera', 3); },
  // 트위터: 접속 중인 동료 둘(하나는 핸들이 없다)과 명함첩의 동료 둘, 내 핸들. x=empty 동료가 없음, x=long 글자 수를 넘김
  async x(c, G, q) {
    const mode = q.get('x'); if (mode === 'empty') return; const P = (id, name, dept, gen, handle) => ({ id, name, dept, gen, handle, no: '', motto: '', rank: 'staff', look: {}, sp: {} }), { keepCard } = await c.eval('(u) => import(u)')(new URL('js/daily.js', c.location.href).href);
    G.me.prof.handle = 'sample_me'; for (const p of [P('xa', '한별', 'strategy', '3기', 'sample_one'), P('xb', '도윤', 'records', '1기', '')]) G.net.emit('join', { p: { ...p, f: '2F', x: 4000, y: 4000, z: 0, h: 0 } });
    for (const p of [P('xc', '세아', 'creative', '예비', 'sample_four'), P('xd', '이름이아주긴사원입니다', 'creative', '5기', 'sample_long_id1')]) keepCard(p);
  },
  xAfter(c, G, q) { if (q.get('x') === 'long') setTimeout(() => { const t = c.document.querySelector('.xNew textarea'); t.value = '오늘 옥상정원에서 본 하늘이 정말 예뻤어요. '.repeat(8); t.dispatchEvent(new c.Event('input')); }, 400); },
};
