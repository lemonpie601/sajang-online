// 사람 위의 이름표와 말풍선. 이름표는 머리 위에 두고, 말풍선은 가까우면 얼굴 옆, 멀면 이름표 위에 둔다(둘 다 막히면 턱 밑).
// 말풍선은 화면 밖으로 나가지 않고, 얼굴과 가운데 조준점, 화면의 단추들, 다른 말풍선을 비켜 앉는다. 꼬리는 늘 말한 사람을 가리킨다.
// 자리를 고른 뒤에는 그 자리가 많이 나빠질 때만 옮기고, 옮길 때도 미끄러지듯 가서 걷는 동안 떨지 않는다.
// host: { camera, space() 벽, view() 시점, blocks() 비켜 갈 화면 단추들의 네모 [x0, y0, x1, y1] }
import { Vector3 } from 'three';
const lim = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v)), EDGE = 10, TAIL = 20;
// 네모(x, y, w, h)가 비켜야 할 네모들과 얼마나 겹치나. 살짝만 닿아도 조금은 나쁘다
const UP = /^[Ulr]/, side = (at) => (UP.test(at) ? 'U' : at[0]); // l r 은 이름표 위에서 옆으로 비낀 자리
const clash = (x, y, w, h, boxes) => { let c = 0; for (const b of boxes) { const a = Math.min(x + w, b[2]) - Math.max(x, b[0]), d = Math.min(y + h, b[3]) - Math.max(y, b[1]); if (a > 0 && d > 0) c += b[4] * (0.25 + Math.min(0.75, 2 * a * d / (w * h))); } return c; };
// 말풍선 하나의 자리. t: { face {x, y, r}, top 이름표 윗선, w, h, near, at 지금 자리 이름 }. 돌려주는 것: { x, y, at, cost }
export function seat(t, boxes, W, H) {
  const { face: f, w, h } = t, gap = 14, up = W < 620 ? 50 : 115, /* 좁은 화면은 얼굴 옆이 모자라다 */ left = t.at ? null : f.x < W / 2 + 1, lean = (v) => (left === null || v ? 0 : 26), out = []; for (const [k, x, y, c] of [['L', f.x - f.r - gap - w, f.y - h * 0.62, lean(left) + (t.near ? 0 : 46)], ['R', f.x + f.r + gap, f.y - h * 0.62, lean(!left) + (t.near ? 0 : 46)], ['U', f.x - w / 2, t.top - h - 9, t.near ? up : 0], ['l', f.x + 26 - w, t.top - h - 9, t.near ? up + 8 : 9], ['r', f.x - 26, t.top - h - 9, t.near ? up + 8 : 9], ['D', f.x - w / 2, f.y + f.r + 14, 165]])
    for (const n of [0, -1, 1, -2, 2]) { if ((UP.test(k) && n > 0) || (k === 'D' && n < 0)) continue; const y1 = y + n * (h * 0.55 + 12), px = lim(x, EDGE, W - EDGE - w), py = lim(y1, EDGE, H - EDGE - h), at = k + n; out.push({ x: px, y: py, at, cost: c + Math.hypot(px - x, py - y) * 0.7 + clash(px, py, w, h, boxes) - (at === t.at ? 110 : 0) }); }
  return out.reduce((a, b) => (b.cost < a.cost ? b : a));
}
// 꼬리: 풍선 테두리에서 말한 사람 쪽으로. 얼굴이 풍선 밑에 들어가면 null
export function tailOf(x, y, w, h, f) {
  const mx = f.x, my = f.y + f.r * 0.25; if (mx > x && mx < x + w && my > y && my < y + h) return null; const ox = Math.max(x - mx, mx - x - w), oy = Math.max(y - my, my - y - h), beside = ox > 0 && ox >= oy * 0.8, ex = beside ? (mx <= x ? x : x + w) : lim(mx, x + 16, x + w - 16), ey = beside ? lim(my, y + 14, y + h - 14) : my < y ? y : y + h;
  return { x: ex - x, y: ey - y, a: Math.atan2(my - ey, mx - ex), len: lim(Math.hypot(mx - ex, my - ey) - f.r * 0.95, 9, 44) };
}

export function makeTags(root, host) {
  const all = new Map(), pt = new Vector3(), talk = [], { camera } = host, el = (n, c) => Object.assign(document.createElement(n), { className: c }); let time = 0, blocks = [], blocksAt = -1;
  const show = (t, k, e, on) => { if (t[k] !== on) { t[k] = on; e.style.display = on ? '' : 'none'; } }, put = (t, k, e, v) => { if (t[k] !== v) { t[k] = v; e.style.transform = v; } };
  function make(key, npc) {
    const box = el('div', npc ? 'tag npc' : 'tag'), n = el('span', 'nm'), s = el('b', 'stamp'), b = el('p', 'bub'), say = el('span', ''), tail = el('i', ''); tail.setAttribute('aria-hidden', 'true'); b.append(tail, say); box.append(s, n); root.append(box, b); b.hidden = s.hidden = true;
    const t = { box, n, s, b, say, tail, m: '', st: '', nm: null, los: 0, clear: false, lost: 0, at: '', since: 0, ox: null, oy: 0, face: { x: 0, y: 0, r: 0 } }; all.set(key, t); return t;
  }
  return {
    // 매 화면마다, 보일 만한 사람마다 한 번. y 는 머리 바로 위
    tag(key, x, y, z, name, sub, say, stamp, npc) {
      const t = all.get(key) || make(key, npc), c = camera.position, W = innerWidth, H = innerHeight; t.seen = true; say ||= ''; stamp ||= '';
      const nm = name + (sub ? `\n${sub}` : ''); if (t.nm !== nm) { t.nm = nm; t.nh = 0; t.n.replaceChildren(...(npc ? [Object.assign(el('em', ''), { textContent: 'NPC' })] : []), name, ...(sub ? [Object.assign(el('small', ''), { textContent: sub })] : [])); } if (t.st !== stamp) { t.st = stamp; t.nh = 0; t.s.textContent = stamp; t.s.hidden = !stamp; }
      if (t.m !== say) { if (!t.m || !say) { t.ox = null; t.at = ''; } t.m = say; t.w = 0; if (say) t.say.textContent = say; t.b.hidden = !say; }
      pt.set(x, y, z); const d = pt.distanceTo(c); pt.project(camera); const px = (pt.x + 1) / 2 * W, py = (1 - pt.y) / 2 * H, k = H / 2 / Math.tan(camera.fov * Math.PI / 360) / Math.max(0.25, pt.set(x, y, z).applyMatrix4(camera.matrixWorldInverse).z * -1), ahead = pt.z < -0.05;
      const inside = ahead && px > -W * 0.05 && px < W * 1.05 && py < H * 1.1; let vis = inside && py > -H * 0.1 && d < (say ? 16 : 11), says = !!say && d < 16 && inside && py > -H * (d < 2.5 ? 0.9 : 0.1);
      if ((vis || says) && t.los <= time) { t.los = time + 0.25; const ok = host.space().ray(c.x, c.y, c.z, x, y - 0.3, z, 0, 1.7) > 0.97; t.lost = ok ? 0 : t.lost + 1; t.clear = ok || (t.clear && !!say && t.lost < 3); } vis &&= t.clear; says &&= t.clear; // 말하는 동안 기둥 하나를 스치고 지나갈 때는 깜빡이지 않는다
      show(t, 'vis', t.box, vis); t.says = says; if (!vis && !says) { show(t, 'sv', t.b, false); t.ox = null; return; }
      const sc = lim(5.2 / (d + 1.5), 0.72, 1.05); t.d = d; if (vis && !t.nh) t.nh = t.box.offsetHeight || 24; const ny = d < 3.2 && py > -H * 0.05 ? Math.max(py, t.nh * sc + 6) : py; // 코앞에 서도 이름은 읽힌다
      if (vis) put(t, 'tr', t.box, `translate(${px.toFixed(1)}px,${ny.toFixed(1)}px) translate(-50%,-100%) scale(${sc.toFixed(3)})`);
      const f = t.face; f.r = Math.min(k * 0.37, W * 0.24, H * 0.34); f.x = px; f.y = py + k * 0.46; t.top = vis ? ny - (name || stamp ? t.nh * sc : 0) : py; t.near = d < (t.near ? 4.6 : 3.9);
    },
    // 이름표를 다 놓은 다음 한 번. 말풍선은 가까운 사람부터 자리를 잡는다
    finish(dt) {
      time += dt; talk.length = 0; for (const [k, t] of all) { if (!t.seen) { t.box.remove(); t.b.remove(); all.delete(k); } else if (t.says) talk.push(t); t.seen = false; } if (!talk.length) return; talk.sort((a, b) => a.d - b.d);
      const W = innerWidth, H = innerHeight; if (time - blocksAt > 0.4 || blocksAt < 0) { blocksAt = time; blocks = host.blocks().map((b) => [...b.slice(0, 4), 900]); } const boxes = [...blocks]; if (host.view() === 1) boxes.push([W / 2 - 42, H / 2 - 42, W / 2 + 42, H / 2 + 42, 900]);
      for (const t of all.values()) if (t.vis || t.says) { const f = t.face; if (t.nm && f.r > 9 && t.d < 9) boxes.push([f.x - f.r * 0.74, f.y - f.r * 0.5, f.x + f.r * 0.74, f.y + f.r * 0.8, t.says ? 700 : 240]); if (t.vis && t.nm) boxes.push([f.x - 40, t.top, f.x + 40, t.top + t.nh * 0.8, 320]); } for (const [i, t] of talk.entries()) {
        show(t, 'sv', t.b, true); if (!t.w) { t.w = t.b.offsetWidth || 120; t.h = t.b.offsetHeight || 36; } const s = lim(6.4 / (t.d + 1.5), 0.78, 1), w = t.w * s, h = t.h * s, f = t.face, o = { face: f, top: t.top, w, h, near: t.near, at: t.at }; let q = seat(o, boxes, W, H);
        if (q.at !== t.at) { if (t.at && time - t.since < 0.5) q = hold(o, boxes, W, H, t.at) || q; if (q.at !== t.at) { if (side(q.at) !== side(t.at)) { t.ox = null; if (t.at) blink(t.say); } t.at = q.at; t.since = time; } } // 반대쪽으로 갈 때 얼굴 위를 지나가지 않고 그 자리에서 다시 뜬다
        const dx = q.x - f.x, dy = q.y - f.y; if (t.ox === null) { t.ox = dx; t.oy = dy; } else { const e = 1 - Math.exp(-11 * dt); t.ox += (dx - t.ox) * e; t.oy += (dy - t.oy) * e; } const x = lim(f.x + t.ox, EDGE, W - EDGE - w), y = lim(f.y + t.oy, EDGE, H - EDGE - h); t.ox = x - f.x; t.oy = y - f.y;
        put(t, 'btr', t.b, `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${s.toFixed(3)})`); const a = tailOf(x, y, w, h, UP.test(t.at) && t.at.length === 2 ? { x: f.x, y: t.top, r: 0 } : f); show(t, 'tv', t.tail, !!a); if (a) put(t, 'ttr', t.tail, `translate(${(a.x / s).toFixed(1)}px,${(a.y / s).toFixed(1)}px) rotate(${a.a.toFixed(3)}rad) scaleX(${(a.len / s / TAIL).toFixed(3)})`);
        if (t.zi !== i) t.b.style.zIndex = 60 - (t.zi = i); boxes.push([x - 5, y - 5, x + w + 5, y + h + 5, 800]);
      }
    },
    get all() { return all; },
  };
}
const blink = (e) => e.parentElement.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 130, easing: 'ease-out' });
// 막 옮겨 앉은 자리는 잠깐은 지킨다
function hold(o, boxes, W, H, at) { const q = seat({ ...o, at }, boxes.map((b) => [...b.slice(0, 4), b[4] * 0.3]), W, H); return q.at === at ? q : null; }
