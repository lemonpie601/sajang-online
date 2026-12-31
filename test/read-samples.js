// 책 읽는 화면 예시. do=read:r_mag1 책을 펼친 모습(p=3 그만큼 넘긴 자리, half=0.4 넘기다 멈춘 모습, bag 주머니에서 꺼낸 것), do=shelf:0 그 층의 책장(n 번째)을 연 모습(f=3F 층, sel=2 고른 책), do=reader: 남이 들고 읽는 모습(v=1 1인칭)
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
export async function openRead(c, G, act, q, step) {
  try {
    const [kind, arg = ''] = act.split(':'), f = q.get('f');
    if (f && f !== G.floor) { G.prepare(f); while (!G.ready(f)) step(1); G.go(f); }
    const spots = G.state.fl.acts.filter((a) => a.type === 'read');
    if (kind === 'shelf') { const a = spots.filter((s) => s.ids.length > 1)[+arg || 0]; await G.read.shelf(a); for (let i = 0; i < 40 && !G.read.shelfView; i++) await wait(100); if (q.has('sel')) { await wait(300); G.read.shelfView.select(+q.get('sel')); } return; }
    if (kind === 'reader') { const names = ['초코', '민트', '라임']; names.forEach((name, i) => G.net.emit('join', { p: { ...G.me.prof, id: 'r' + i, name, f: G.floor, r: ['r_mag1', 'r_ghost', 'r_salt'][i], x: Math.round((G.me.pos.x - 1.4 + i * 1.4 + 40) * 100), y: Math.round((G.me.pos.z - 1.6 + 40) * 100), z: 0, h: 0 } })); step(5); G.setView(+(q.get('v') || 3)); setInterval(() => G.net.emit('do', { id: 'r1', k: 'page', n: 0 }), 2500); return; }
    G.read.open(arg || 'r_mag1', q.has('bag') ? 'bag' : 'shelf'); for (let i = 0; i < 80 && !(G.read.reader?.at > 0); i++) await wait(100); await wait(200);
    const r = G.read.reader, p = +(q.get('p') || 0); if (p) { const u = c.document.querySelector('.rdRuler'); u.value = p; u.dispatchEvent(new c.Event('change')); await wait(900); }
    if (q.has('half')) { const s = c.document.querySelector('.rdStage'), R = s.getBoundingClientRect(), ev = (t, x) => s.dispatchEvent(new c.PointerEvent(t, { pointerId: 7, clientX: x, clientY: R.top + R.height / 2, bubbles: true })), w = c.document.querySelector('.rdBook').offsetWidth / (r.single ? 1 : 2); ev('pointerdown', R.right - 60); ev('pointermove', R.right - 90); await wait(30); ev('pointermove', R.right - 60 - w * (r.single ? 1.05 : 1.7) * +q.get('half')); }
  } catch (e) { const p = document.createElement('pre'); p.textContent = `${act}: ${e.stack}`; document.body.prepend(p); }
}
