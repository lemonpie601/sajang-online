// 움직이는 부품 돌리기. 스스로 움직이는 것은 서버에 맞춘 시계(now)로만 자리를 정해서, 아무 말도 주고받지 않아도 모두가 같은 모습을 본다.
// 만지는 것(할 일 type:'toy')은 '누가 몇 번 할 일을 했다'는 do 하나로 끝난다. 그 뒤의 흔들림은 저마다 계산한다.
const DAY = 86400, KST = 9 * 3600;
export function createMoving({ audio, marks, me, people, camera, now }) {
  let list = []; const hums = new Set();
  // run(g, s) 에 건네는 값. 프레임마다 새로 만들지 않고 이 하나를 고쳐 쓴다.
  // t 한국 시각으로 자정부터 지난 초(소수), hit 마지막으로 만진 뒤 지난 초(없으면 Infinity), fresh 방금 만져서 이번이 첫 프레임, n 만진 횟수,
  // d 카메라까지, x z 부품 자리, by 만진 사람이 서 있던 곳, act 이어진 할 일
  const s = { t: 0, dt: 0, hit: Infinity, fresh: false, n: 0, d: 0, x: 0, z: 0, by: null, act: null, audio, marks, me, people, camera };
  const hush = (m) => { m.loop?.stop(0.4); m.loop = null; hums.delete(m); };
  // 가까이 가야 들리는 잔잔한 소리: 부품 옵션 hum:{name, gain, r}
  const hum = (m, d) => { const h = m.hum; if (!m.loop && d < h.r) { m.loop = audio.loop(h.name, { x: m.x, z: m.z, gain: h.gain, rate: h.rate }); hums.add(m); } else if (m.loop && d > h.r + 1.5) hush(m); else if (m.loop && s.t - (m.told || 0) > 0.1) { m.told = s.t; m.loop.set({ x: m.x, z: m.z, gain: h.gain }); } else if (m.told > s.t) m.told = 0; };
  return {
    floor(fl) { for (const m of hums) hush(m); list = (fl.movers || []).filter((m) => m.run); for (const m of list) { m.n ??= 0; m.seen = m.n; m.at ??= 0; if (m.toy) m.act ??= fl.acts.find((a) => a.type === 'toy' && a.toy === m.toy) || null; } },
    update(dt) {
      const ms = now(), c = camera.position; s.t = (ms / 1000 + KST) % DAY; s.dt = dt;
      for (const m of list) {
        const d = Math.hypot(m.x - c.x, m.z - c.z); if (d > m.r) { if (m.loop) hush(m); continue; } if (m.hum) hum(m, d);
        s.d = d; s.x = m.x; s.z = m.z; s.n = m.n; s.by = m.by; s.act = m.act; s.hit = m.n ? Math.max(0, (ms - m.at) / 1000) : Infinity; s.fresh = m.n !== m.seen && s.hit < 0.6; m.seen = m.n; m.run(m.g, s, m);
      }
    },
    touch(act, who) { const p = who?.pos; for (const m of list) if (m.act === act) { m.n++; m.at = now(); m.by = p ? { x: p.x, z: p.z } : null; } },
  };
}
