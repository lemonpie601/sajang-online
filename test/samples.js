// phone.html 의 do=phone 이 쓰는 앱마다의 예시. 앱 이름의 함수는 열기 전에, 이름 뒤에 After 가 붙은 함수는 연 뒤에 돈다. (c 게임 창, G 게임, q 주소의 값)
export const SAMPLES = {
  all(c, G) { G.phone.count('camera', 3); },
  // 고른 카메라(a={"cam":"cafe"}) 앞에 사원 셋을 세운다
  async cctv(c, G, q) { const load = (n) => c.eval('(u) => import(u)')(new URL(`js/${n}.js`, c.location.href).href), { CAMS } = await load('cctv'), { planOf } = await load('world/building'), k = CAMS.find((v) => v.id === JSON.parse(q.get('a') || '{}').cam) || CAMS[0], P = planOf(k.f), a = k.yaw * Math.PI / 180; G.net.solo = false; G.net.live = true; [[0, 3.6, 180], [-1, 4.4, 0], [1.1, 4.9, 90]].forEach(([side, far, turn], i) => G.net.emit('join', { p: { ...G.me.prof, id: 'v' + i, name: ['한별', '도윤', '세아'][i], look: { hairBack: i, outfit: i }, f: k.f, x: Math.round((P.x(k.px) + Math.sin(a) * far - Math.cos(a) * side + 40) * 100), y: Math.round((P.z(k.py) + Math.cos(a) * far + Math.sin(a) * side + 40) * 100), z: 0, h: ((k.yaw + turn) % 360 + 360) % 360 } })); },
};
