// 구경거리를 켠 화면. do=look:1F:sugar, v=2 는 몇 번째 보기인지
export async function openLook(c, G, act, q, step) {
  const [, f = '1F', id = 'sugar'] = act.split(':'); if (G.floor !== f) { G.prepare(f); for (let i = 0; i < 4000 && !G.ready(f); i++) step(1); G.go(f); } step(20);
  const e = G.look.list.find((x) => x.id === id); if (!e) return; G.me.pos.set(e.x + Math.sin(e.a) * 0.9, 0, e.z + Math.cos(e.a) * 0.9); step(20); await G.look.show(e.act);
  const v = +(q.get('v') || 0); setTimeout(() => { if (v) e.state.hand?.view(v); step(60); }, 600);
}
