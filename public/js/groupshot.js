// 새해 단체 사진: 옥상에 모인 사원들을 앞에서 한 장에 담는다. 카메라도 사진도 내 화면에만 있다
import { kst } from './time.js';
import { h, open, toast } from './ui.js';
import { tweetRow } from './tweet.js';
import * as photos from './phone/photos.js';
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), NEAR = 9;

export function createGroupShot({ G, camera, me, people, hidden }) {
  let on = false;
  // 모인 사람들의 한가운데와, 거기서 막히지 않고 불꽃 쪽(북쪽)을 등지고 볼 수 있는 자리를 찾는다
  function place(list) {
    let x = 0, z = 0; for (const e of list) { x += e.pos.x; z += e.pos.z; } x /= list.length; z /= list.length; const S = G.state.space, d0 = Math.min(8, 4.4 + list.length * 0.07); let best = null;
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, sx = Math.sin(a), cz = Math.cos(a), k = S.ray(x, 2, z, x + sx * d0, 2, z + cz * d0, 0.35), d = d0 * k - 0.3, s = d + cz * 1.6; if (d > 2.4 && (!best || s > best.s)) best = { s, x: x + sx * d, z: z + cz * d }; }
    return best && { ...best, tx: x, tz: z };
  }
  async function shoot() {
    if (on || G.lens || G.phone.on || G.boards.on || !G.me.prof) return; const list = [me, ...[...people.values()].filter((e) => e.f === me.f && e.actor && !hidden.has(e.id) && Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z) < NEAR)], p = place(list); if (!p) return toast('여기는 좁아서 다 같이 담을 수 없어요. 넓은 데로 나와서 찍어 주세요.');
    on = true; const prof = G.me.prof, was = list.map((e) => [e, e.hTo, e.heading]), tall = innerHeight > innerWidth; G.release();
    // 찍는 동안 모두 카메라를 본다. 가까이 있어 얼굴만 크게 나올 사원은 비켜 준다
    const cam = () => { camera.position.set(p.x, 2.35, p.z); camera.fov = tall ? 66 : 54; camera.updateProjectionMatrix(); camera.lookAt(p.tx, 1.95, p.tz); for (const [e] of was) { const a = Math.atan2(p.x - e.pos.x, p.z - e.pos.z), near = Math.hypot(p.x - e.pos.x, p.z - e.pos.z) < 1.5; if (e === me) me.heading = a; else e.hTo = e.heading = a; if (e.actor) { e.actor.show(e === me || !near); } } };
    G.lend({ cam, off() {} }, 3); let c = null; try { toast(`${list.length}명을 담을게요. 하나, 둘, 셋!`, 1700); await wait(1700); if (G.me.prof === prof && me.f === 'RF') { const W = innerWidth, H = innerHeight, r = 4 / 3, w = Math.min(W, H * r), q = tall ? { w: W, h: Math.min(H, W * r) } : { w, h: w / r }; c = G.snap({ x: (W - q.w) / 2, y: (H - q.h) / 2, ...q }); } } finally { for (const [e, to, hd] of was) { if (e === me) me.heading = hd; else { e.hTo = to; } } G.lend(null); on = false; }
    if (!c) return toast('지금은 찍을 수 없어요.'); caption(c, list.length); photos.add(c, { floor: 'RF', room: '새해 단체 사진' }).catch(() => {});
    c.className = 'shot'; open('새해 단체 사진', [h('div', { className: 'desk' }, c), h('p', { className: 'note', textContent: '사내폰 사진첩에도 넣어 두었어요.' }), tweetRow(G, { get: () => c, kind: 'photo', text: () => `${kst().y}년 새해, 온라인 사옥 옥상에서 ${list.length}명이 함께했습니다.\n#사장컴퍼니` })], { wide: true, sound: null });
  }
  function caption(c, n) { const g = c.getContext('2d'), s = c.width / 900, H = 58 * s; g.fillStyle = 'rgba(13,13,16,.82)'; g.fillRect(0, c.height - H, c.width, H); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.font = `900 ${26 * s}px "Noto Serif KR",serif`; g.fillText(`${kst().y} 새해 옥상, ${n}명`, 22 * s, c.height - H / 2); g.font = `600 ${17 * s}px Pretendard,sans-serif`; g.textAlign = 'right'; g.fillStyle = '#c9ccd3'; g.fillText('온라인 사옥, 비공식 팬 사이트', c.width - 22 * s, c.height - H / 2); }
  return { shoot, get on() { return on; } };
}
