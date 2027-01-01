// test/phone.html 의 do=login:이름. 로그인 창과 아이디 만들기 창의 모습들. do=entry, do=gate 에 online 을 붙이면 서버가 있을 때의 모습이다
const load = (c, n) => c.eval('(u) => import(u)')(new URL(`js/${n}.js`, c.location.href).href);
export async function openLogin(c, G, name) {
  const { store } = await load(c, 'net'), L = await load(c, 'login'), d = c.document, no = async () => { throw new Error('아이디나 비밀번호가 맞지 않아요.'); }; G.net.solo = false; G.net.api = async (p, o) => ({ login: 'moka_01' });
  const press = (t) => [...d.querySelectorAll('#dlgBody button')].find((b) => b.textContent.includes(t)).click(), type = (...v) => [...d.querySelectorAll('.loginForm input:not([hidden])')].forEach((e, i) => { e.value = v[i] ?? ''; });
  if (!name || name === 'bad' || name === 'lost') { L.login(no, { byCode: no }); if (name === 'bad') { type('moka_01', '달빛 아래 커피'); d.querySelector('.loginForm').requestSubmit(); } if (name === 'lost') press('잊었어요'); return; }
  store.set({ login: name === 'make' ? '' : 'moka_01' }); L.account(G); if (name === 'make') type('moka_01', '달빛 아래 커피'); if (name === 'change') press('바꾸기'); if (name === 'others') press('모두 로그아웃');
}
