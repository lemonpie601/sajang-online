// 사람 위의 이름표와 말풍선. 말풍선은 가까우면 얼굴 옆, 멀거나 옆이 막히면 머리 위에 뜬다(둘 다 막히면 턱 밑).
// 머리 위에 뜰 때는 이름표가 말풍선 위로 올라가서, 꼬리와 사람 사이에 아무것도 없다.
// 말풍선은 화면 밖으로 나가지 않고, 얼굴과 가운데 조준점, 화면의 단추들, 다른 말풍선을 비켜 앉는다.
// 몸통과 꼬리는 길 하나로 그린다. 꼬리는 짧고, 몸통의 곧은 변에서만 나와 입 쪽으로 조금 기운다.
// 자리를 고른 뒤에는 그 자리가 많이 나빠질 때만 옮기고, 옮길 때도 미끄러지듯 가서 걷는 동안 떨지 않는다.
// host: { camera, space() 벽, view() 시점, blocks() 비켜 갈 화면 단추들의 네모 [x0, y0, x1, y1] }
import { Vector3 } from 'three';
const lim = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v)), EDGE = 10, ROUND = 11, TAIL = 13, BASE = 23;
const UP = /^[Ulr]/, side = (at) => (UP.test(at) ? 'U' : at[0]); // l r 은 머리 위에서 옆으로 비낀 자리
// 네모(x, y, w, h)가 비켜야 할 네모들과 얼마나 겹치나. 살짝만 닿아도 조금은 나쁘다
const clash = (x, y, w, h, boxes) => { let c = 0; for (const b of boxes) { const a = Math.min(x + w, b[2]) - Math.max(x, b[0]), d = Math.min(y + h, b[3]) - Math.max(y, b[1]); if (a > 0 && d > 0) c += b[4] * (0.25 + Math.min(0.75, 2 * a * d / (w * h))); } return c; };
// 말풍선 하나의 자리. t: { face {x, y, r}, head 머리 위, nh 이름표 높이, name 이름표 네모, w, h, near, at 지금 자리 이름 }. 돌려주는 것: { x, y, at, cost }
export function seat(t, boxes, W, H) {
  const { face: f, w, h, nh } = t, gap = TAIL + 3, up = W < 620 ? 50 : 115, /* 좁은 화면은 얼굴 옆이 모자라다 */ left = t.at ? null : f.x < W / 2 + 1, lean = (v) => (left === null || v ? 0 : 26), top = t.head - 7 - h - nh, aside = t.name ? [...boxes, t.name] : boxes, out = [];
  for (const [k, x, y, c] of [['L', f.x - f.r - gap - w, f.y - h * 0.62, lean(left) + (t.near ? 0 : 46)], ['R', f.x + f.r + gap, f.y - h * 0.62, lean(!left) + (t.near ? 0 : 46)], ['U', f.x - w / 2, top, t.near ? up : 0], ['l', f.x + 30 - w, top, t.near ? up + 8 : 9], ['r', f.x - 30, top, t.near ? up + 8 : 9], ['D', f.x - w / 2, f.y + f.r + gap, 165]])
    for (const n of [0, -1, 1, -2, 2]) { const u = UP.test(k), m = u ? nh : 0; if ((u && n > 0) || (k === 'D' && n < 0)) continue; const y1 = y + n * (h * 0.55 + 12), px = lim(x, EDGE, W - EDGE - w), py = lim(y1, EDGE, H - EDGE - h - m), at = k + n; out.push({ x: px, y: py + m, at, cost: c + Math.hypot(px - x, py - y) * 0.7 + clash(px, py, w, h + m, u ? boxes : aside) - (at === t.at ? 110 : 0) }); }
  return out.reduce((a, b) => (b.cost < a.cost ? b : a));
}
// 꼬리가 나올 변과 자리. was 는 지금 변: 경계에서 왔다 갔다 하지 않게 조금 더 지킨다. 돌려주는 것: { e 변(t r b l), p 그 변의 왼쪽이나 위에서 잰 자리, v 기울기 }
export function tailOf(x, y, w, h, f, was) {
  const mx = f.x, my = f.y + f.r * 0.3, ox = Math.max(x - mx, mx - x - w), oy = Math.max(y - my, my - y - h), keep = was === 'l' || was === 'r' ? 26 : was ? -26 : 0, e = ox + keep > oy ? (mx < x + w / 2 ? 'l' : 'r') : my < y + h / 2 ? 't' : 'b', len = e === 'l' || e === 'r' ? h : w, to = e === 'l' || e === 'r' ? my - y : mx - x, m = ROUND + BASE / 2 + 1, p = len < m * 2 ? len / 2 : lim(to, m, len - m);
  return { e, p, v: lim((to - p) * 0.3, -9, 9) };
}
// 몸통과 꼬리를 잇는 길 하나. 꼬리 뿌리는 변에서 부드럽게 일어나고 끝은 둥글다
export function shape(w, h, { e, p, v }) {
  const r = Math.min(ROUND, h / 2), f = (n) => n.toFixed(1), len = e === 't' || e === 'b' ? w : h, b = Math.min(BASE, len - r * 2) / 2, flip = e === 'b' || e === 'l', at = flip ? len - p : p, k = at + (flip ? -v : v), L = TAIL;
  const P = { t: (u, o) => [u, -o], r: (u, o) => [w + o, u], b: (u, o) => [w - u, h + o], l: (u, o) => [-o, h - u] }, go = (q, u, o) => P[q](u, o).map(f).join(' ');
  const edge = (q, n) => (q === e ? `L${go(q, at - b, 0)}C${go(q, at - b * 0.4, 0)} ${go(q, k - 4.6, L * 0.5)} ${go(q, k - 2.3, L - 2)}Q${go(q, k, L + 1.4)} ${go(q, k + 2.3, L - 2)}C${go(q, k + 4.6, L * 0.5)} ${go(q, at + b * 0.4, 0)} ${go(q, at + b, 0)}` : '') + `L${go(q, n - r, 0)}`, turn = (q) => `A${f(r)} ${f(r)} 0 0 1 ${go(q, r, 0)}`;
  return `M${go('t', r, 0)}${edge('t', w)}${turn('r')}${edge('r', h)}${turn('b')}${edge('b', w)}${turn('l')}${edge('l', h)}${turn('t')}Z`;
}

export function makeTags(root, host) {
  const all = new Map(), pt = new Vector3(), talk = [], { camera } = host, NS = 'http://www.w3.org/2000/svg', el = (n, c) => Object.assign(document.createElement(n), { className: c }); let time = 0, blocks = [], blocksAt = -1, vw = innerWidth, vh = innerHeight;
  addEventListener('resize', () => { vw = innerWidth; vh = innerHeight; blocksAt = -1; });
  const show = (t, k, e, on) => { if (t[k] !== on) { t[k] = on; e.style.display = on ? '' : 'none'; } }, put = (t, k, e, v) => { if (t[k] !== v) { t[k] = v; e.style.transform = v; } };
  function make(key, npc) {
    const box = el('div', npc ? 'tag npc' : 'tag'), n = el('span', 'nm'), s = el('b', 'stamp'), b = el('p', 'bub'), say = el('span', ''), svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path'); svg.setAttribute('aria-hidden', 'true'); svg.append(path); b.append(svg, say); box.append(s, n); root.append(box, b); b.hidden = s.hidden = true;
    const t = { box, n, s, b, say, path, tail: null, sw: 0, m: '', st: '', nm: null, los: 0, clear: false, lost: 0, at: '', since: 0, ox: null, oy: 0, face: { x: 0, y: 0, r: 0 } }; all.set(key, t); return t;
  }
  function place(dt) {
    const W = vw, H = vh; if (time - blocksAt > 0.9 || blocksAt < 0) { blocksAt = time; blocks = host.blocks().map((b) => [...b.slice(0, 4), 900]); } const boxes = [...blocks]; if (host.view() === 1) boxes.push([W / 2 - 42, H / 2 - 42, W / 2 + 42, H / 2 + 42, 900]);
    for (const t of all.values()) if (t.vis || t.says) { const f = t.face; t.name = t.vis && t.nm ? [t.nx - 40, t.ny - t.tall, t.nx + 40, t.ny, 320] : null; if (t.nm && f.r > 9 && t.d < 9) boxes.push([f.x - f.r * 0.74, f.y - f.r * 0.5, f.x + f.r * 0.74, f.y + f.r * 0.8, t.says ? 700 : 240]); if (t.name && !t.says) boxes.push(t.name); }
    for (const [i, t] of talk.entries()) {
      show(t, 'sv', t.b, true); if (!t.w) { t.w = t.b.offsetWidth || 120; t.h = t.b.offsetHeight || 36; } const s = lim(6.4 / (t.d + 1.5), 0.78, 1), w = t.w * s, h = t.h * s, f = t.face, o = { face: f, head: t.head, nh: t.vis ? t.tall : 0, name: t.name, w, h, near: t.near, at: t.at }; const avoid = [...boxes, ...talk.slice(i + 1).filter((u) => u.name && !u.up).map((u) => u.name)]; let q = seat(o, avoid, W, H);
      if (q.at !== t.at) { if (t.at && time - t.since < 0.5) q = hold(o, avoid, W, H, t.at) || q; if (q.at !== t.at) { if (side(q.at) !== side(t.at)) { t.ox = null; if (t.at) blink(t.b); } t.at = q.at; t.since = time; } } // 반대쪽으로 갈 때 얼굴 위를 지나가지 않고 그 자리에서 다시 뜬다
      const dx = q.x - f.x, dy = q.y - f.y, fresh = t.ox === null; t.up = UP.test(t.at); if (fresh) { t.ox = dx; t.oy = dy; } else { const e = 1 - Math.exp(-11 * dt); t.ox += (dx - t.ox) * e; t.oy += (dy - t.oy) * e; } const x = lim(f.x + t.ox, EDGE, W - EDGE - w), y = lim(f.y + t.oy, EDGE, H - EDGE - h); t.ox = x - f.x; t.oy = y - f.y; t.bx = x + w / 2; t.by = y - 4;
      put(t, 'btr', t.b, `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${s.toFixed(3)})`);
      // 꼬리. 길은 줄이기 전 크기로 그리고 선만 거꾸로 굵게 해서, 멀어져도 선 굵기가 같다
      const a = tailOf(x / s, y / s, t.w, t.h, { x: f.x / s, y: f.y / s, r: f.r / s }, fresh ? '' : t.tail?.e), c = t.tail; if (!fresh && c && c.e === a.e) { const e = 1 - Math.exp(-13 * dt); a.p = c.p + (a.p - c.p) * e; a.v = c.v + (a.v - c.v) * e; } t.tail = a; const line = shape(t.w, t.h, a); if (t.line !== line) { t.line = line; t.path.setAttribute('d', line); } const thick = (1.5 / s).toFixed(2); if (t.thick !== thick) { t.thick = thick; t.path.setAttribute('stroke-width', thick); }
      if (t.zi !== i) t.b.style.zIndex = 60 - (t.zi = i); boxes.push([x - 5, y - 5 - (t.up ? o.nh : 0), x + w + 5, y + h + 5, 800]); if (!t.up && t.name) boxes.push(t.name);
    }
  }
  return {
    // 매 화면마다, 보일 만한 사람마다 한 번. y 는 머리 바로 위
    tag(key, x, y, z, name, sub, say, stamp, npc) {
      const t = all.get(key) || make(key, npc), c = camera.position, W = vw, H = vh; t.seen = true; say ||= ''; stamp ||= '';
      const nm = name + (sub ? `\n${sub}` : ''); if (t.nm !== nm) { t.nm = nm; t.nh = 0; t.n.replaceChildren(...(npc ? [Object.assign(el('em', ''), { textContent: 'NPC' })] : []), name, ...(sub ? [Object.assign(el('small', ''), { textContent: sub })] : [])); }
      if (t.st !== stamp) {
        t.st = stamp; t.nh = 0;
        const stUrl = stamp && host.sticker?.(stamp);
        t.s.classList.toggle('custom', !!stUrl);
        if (stUrl) {
          const im = Object.assign(el('img', 'stImg'), { src: stUrl, alt: '도장', draggable: false });
          im.onload = () => { t.nh = 0; };
          t.s.replaceChildren(im);
        } else {
          t.s.textContent = stamp;
        }
        t.s.hidden = !stamp;
      }
      if (t.m !== say) {
        if (!t.m || !say) { t.ox = null; t.at = ''; }
        t.m = say; t.w = 0;
        const sayUrl = say && host.sticker?.(say);
        t.b.classList.toggle('isStk', !!sayUrl);
        if (sayUrl) {
          const im = Object.assign(el('img', 'bubImg'), { src: sayUrl, alt: '이모티콘', draggable: false });
          im.onload = () => { t.w = 0; };
          t.say.replaceChildren(im);
        } else if (say) {
          t.say.textContent = say;
        }
        t.b.hidden = !say;
      }
      pt.set(x, y, z); const d = pt.distanceTo(c); pt.project(camera); const px = (pt.x + 1) / 2 * W, py = (1 - pt.y) / 2 * H, k = H / 2 / Math.tan(camera.fov * Math.PI / 360) / Math.max(0.25, pt.set(x, y, z).applyMatrix4(camera.matrixWorldInverse).z * -1), ahead = pt.z < -0.05;
      const inside = ahead && px > -W * 0.05 && px < W * 1.05 && py < H * 1.1; let vis = inside && py > -H * 0.1 && d < (say ? 16 : 11), says = !!say && d < 16 && inside && py > -H * (d < 2.5 ? 0.9 : 0.1);
      const dim = host.dim ? host.dim(x, z) : 1;
      if ((vis || says) && t.los <= time) { t.los = time + 0.25; const ok = host.space().ray(c.x, c.y, c.z, x, y - 0.3, z, 0, 1.7) > 0.97; t.lost = ok ? 0 : t.lost + 1; t.clear = ok || (t.clear && !!say && t.lost < 3); } vis &&= t.clear && (dim > 0.06 || says || d < 2.2); says &&= t.clear; // 말하는 동안 기둥 하나를 스치고 지나갈 때는 깜빡이지 않는다
      show(t, 'vis', t.box, vis); t.says = says; if (!vis && !says) { show(t, 'sv', t.b, false); t.ox = null; return; }
      const op = dim < 0.99 ? Math.max(says ? 0.55 : 0.16, dim).toFixed(2) : '';
      if (t.op !== op) { t.op = op; t.box.style.opacity = op; }
      const sc = lim(5.2 / (d + 1.5), 0.72, 1.05); t.d = d; if (vis && !t.nh) t.nh = t.box.offsetHeight || 24; const ny = d < 3.2 && py > -H * 0.05 ? Math.max(py, t.nh * sc + 6) : py; // 코앞에 서도 이름은 읽힌다
      t.sc = sc; t.nx = px; t.ny = ny; t.head = py; t.tall = name || stamp ? t.nh * sc + 4 : 0;
      const f = t.face; f.r = Math.min(k * 0.37, W * 0.24, H * 0.34); f.x = px; f.y = py + k * 0.46; t.near = d < (t.near ? 4.6 : 3.9);
    },
    // 이름표를 다 놓은 다음 한 번. 말풍선은 가까운 사람부터 자리를 잡는다
    finish(dt) {
      time += dt; talk.length = 0; for (const [k, t] of all) { if (!t.seen) { t.box.remove(); t.b.remove(); all.delete(k); } else if (t.says) talk.push(t); t.seen = false; } if (talk.length) { talk.sort((a, b) => a.d - b.d); place(dt); }
      for (const t of all.values()) if (t.vis) { const o = t.says && t.up ? 1 : 0; t.sw = t.ox === null && !o ? 0 : t.sw + (o - t.sw) * (1 - Math.exp(-16 * dt)); if (t.sw < 0.004) t.sw = 0; const x = t.sw ? t.nx + (t.bx - t.nx) * t.sw : t.nx, y = t.sw ? t.ny + (t.by - t.ny) * t.sw : t.ny; if (t.lx !== undefined && Math.abs(x - t.lx) < 0.05 && Math.abs(y - t.ly) < 0.05 && Math.abs(t.sc - t.ls) < 0.0015) continue; t.lx = x; t.ly = y; t.ls = t.sc; put(t, 'tr', t.box, `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%) scale(${t.sc.toFixed(3)})`); }
    },
    get all() { return all; },
  };
}
const blink = (e) => e.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 130, easing: 'ease-out' });
// 막 옮겨 앉은 자리는 잠깐은 지킨다
function hold(o, boxes, W, H, at) { const q = seat({ ...o, at }, boxes.map((b) => [...b.slice(0, 4), b[4] * 0.3]), W, H); return q.at === at ? q : null; }
