// 새해 다짐: 옥상정원 나무에 한 사람이 한 장씩 건다. 다시 쓰면 바뀌고, 비우면 내려간다.
// 목록은 옥상에 있을 때만 서버에서 받고, 나무에는 걸린 장수만큼 종이가 보인다.
import * as THREE from 'three';
import { LIMITS } from './shared.js';
import { store } from './net.js';
import { badge, h, open, toast } from './ui.js';
import { icon } from './icons.js';
const SHOWN = 90;

export function createWishes({ scene, net, me, hidden, audio }) {
  let list = [], paper = null, spot = null, redraw = null; const seen = () => list.filter((n) => !hidden.has(n.by));
  const has = (id) => list.findIndex((n) => n.by === id), drop = (id) => { const i = has(id); if (i >= 0) list.splice(i, 1); };
  const changed = () => { hang(); redraw?.(); };
  net.on('wishes', (m) => { list = m.list; changed(); }); net.on('wish', ({ n }) => { drop(n.by); list.unshift(n); if (n.by !== me.id && !hidden.has(n.by) && spot) audio.play('paper', { x: spot.x, z: spot.z, gain: 0.5 }); changed(); }); net.on('unwish', ({ by }) => { drop(by); changed(); });

  /* ── 나무에 걸린 종이 ── 자리는 번호로 정해서 모두에게 같다 */
  function hang() {
    const n = Math.min(SHOWN, seen().length); if (!spot || !n) { if (paper) paper.visible = false; return; }
    if (!paper) { const g = new THREE.PlaneGeometry(0.16, 0.3); g.translate(0, -0.17, 0); paper = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }), SHOWN); paper.frustumCulled = false; scene.add(paper); const c = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1); for (let i = 0; i < SHOWN; i++) { const a = i * 2.39996, r = 1.5 + ((i * 7) % 11) / 11 * 1.15, y = 2.35 + ((i * 5) % 13) / 13 * 1.35; E.set(0, a + 1.2 + (i % 5) * 0.3, ((i % 7) - 3) * 0.035); M.compose(P.set(Math.cos(a) * r, y, Math.sin(a) * r), Q.setFromEuler(E), S); paper.setMatrixAt(i, M); paper.setColorAt(i, c.set(['#e9e6dc', '#f0dfc0', '#d9e3e6', '#ecd3d0'][i % 4]).multiplyScalar(0.86)); } }
    paper.position.set(spot.x, spot.y || 0, spot.z); paper.count = n; paper.visible = true;
  }

  function send(m) {
    if (!net.solo) return net.send({ t: 'wish', m }); const p = me.prof, n = { by: me.id, name: p.name, dept: p.dept, gen: p.gen, m, at: Date.now() }; store.set({ wish: m || null }); net.emit(m ? 'wish' : 'unwish', m ? { n } : { by: me.id });
  }
  return {
    floor(fl) { spot = null; list = []; const a = fl?.acts.find((q) => q.type === 'wish'); if (a) { spot = a.tree; if (net.solo) { const m = me.prof && store.get().wish; if (m) list = [{ by: me.id, name: me.prof.name, dept: me.prof.dept, gen: me.prof.gen, m, at: Date.now() }]; } else net.send({ t: 'wishes' }); } hang(); },
    open() {
      const mine = () => list.find((n) => n.by === me.id)?.m || '', inp = h('input', { maxLength: LIMITS.wish, value: mine(), placeholder: '예: 마감 하루 전에 끝내기', autocomplete: 'off', enterKeyHint: 'done', 'aria-label': '새해 다짐' }), ul = h('ul', { className: 'ledger' }), btn = h('button', { className: 'main' }, icon('edit'), h('span', { textContent: '걸기' })), off = h('button', { type: 'button', textContent: '내 다짐 내리기', onclick: () => { inp.value = ''; send(''); toast('다짐을 내렸어요.'); } });
      redraw = () => { const l = seen(), m = mine(); btn.lastChild.textContent = m ? '바꾸기' : '걸기'; off.hidden = !m; ul.replaceChildren(...(l.length ? l.map((n) => h('li', {}, h('p', { textContent: n.m }), h('small', { textContent: `${badge(n)} ${n.name}${n.by === me.id ? ', 나' : ''}` }))) : [h('li', { className: 'none', textContent: '아직 걸린 다짐이 없어요. 첫 장을 걸어 주세요.' })])); };
      redraw(); if (!net.solo) net.send({ t: 'wishes' });
      open('새해 다짐 나무', [h('form', { className: 'line stick', onsubmit: (e) => { e.preventDefault(); const m = inp.value.trim(); if (!m) return inp.focus(); if (m === mine()) return; send(m); inp.blur(); audio.play('paper'); toast('나무에 걸었어요.'); } }, inp, btn), ul, h('p', { className: 'note', textContent: '한 사람이 한 장씩 걸어요. 옥상에 온 사원 모두에게 이름과 같이 보여요.' }), h('div', { className: 'row' }, off)], { sound: 'paper', close: () => { redraw = null; } });
    },
  };
}
