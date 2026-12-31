// 사다리타기: 무엇을 정할지 적고 열면 둘레의 사원이 낀다. 사다리는 서버가 만들고 화면은 따라 그린다.
const IDEAS = ['커피 타 올 사람', '먼저 말 걸 사람', '춤출 사람', '오늘의 반장'], INKS = ['#f4f4f6', '#f2b632', '#6db7ea', '#e0526e', '#7fcf8f', '#c9a6ff', '#ff9d5c', '#9aa0a6'];
export function createLadder(c) {
  const { h, net, me, hidden } = c, invites = new Map(); let p = null, now = null, raf = 0; // now: 내가 낀 사다리 {id, m, who, until}
  const quit = () => { if (now) c.send({ t: 'lad', k: 'off' }); now = null; c.status('lad', null); };
  function setup() {
    const inp = h('input', { type: 'text', maxLength: 20, placeholder: '무엇을 정할까요?', 'aria-label': '무엇을 정할까요?', value: IDEAS[0], enterKeyHint: 'done' }); let w = 1; const n = h('b', { textContent: '1명' }), step = (d) => { w = Math.max(1, Math.min(7, w + d)); n.textContent = `${w}명`; c.click(); };
    for (const t of ['keydown', 'keyup', 'keypress']) inp.addEventListener(t, (e) => { e.stopPropagation(); if (t === 'keydown' && e.key === 'Escape') inp.blur(); });
    p = c.pane({ key: 'lad', title: '사다리타기', cls: 'plLad', body: [h('p', { className: 'plNote', textContent: '둘레 9m 안의 사원에게 알려요. 20초 뒤에 저절로 시작해요.' }), inp, h('div', { className: 'plChips' }, ...IDEAS.map((t) => h('button', { type: 'button', textContent: t, onclick: () => { inp.value = t; c.click(); } }))), h('div', { className: 'plStep' }, h('span', { textContent: '걸리는 사람' }), h('button', { type: 'button', 'aria-label': '줄이기', textContent: '−', onclick: () => step(-1) }), n, h('button', { type: 'button', 'aria-label': '늘리기', textContent: '+', onclick: () => step(1) })), h('div', { className: 'plBtns' }, h('button', { type: 'button', className: 'main', textContent: '사다리 열기', onclick: () => { const m = inp.value.trim(); if (!m) return inp.focus(); c.click(); c.send({ t: 'lad', k: 'open', m, w }); } }))] });
  }
  const names = () => now.who.map((id) => c.nameOf(id)).join(', ');
  function wait() {
    if (!now) return; const mine = now.id === me.id, s = Math.max(0, Math.ceil((now.until - Date.now()) / 1000)); c.status('lad', `사다리타기 ${now.who.length}명`, { sub: `${now.m}  ${s}초 뒤 시작`, go: mine ? { text: '바로 시작', run: () => c.send({ t: 'lad', k: 'go' }) } : { text: '빠지기', run: quit } });
    if (p?.wait) { p.wait.textContent = `${s}초 뒤 시작`; p.list.textContent = names(); return; }
    const w = h('p', { className: 'plSay', textContent: `${s}초 뒤 시작` }), l = h('p', { className: 'plNote', textContent: names() }); p = c.pane({ key: 'lad', title: now.m, cls: 'plLad', free: mine, body: [w, l, h('div', { className: 'plBtns' }, mine && h('button', { type: 'button', className: 'main', textContent: '바로 시작', onclick: () => { c.click(); c.send({ t: 'lad', k: 'go' }); } }), h('button', { type: 'button', textContent: mine ? '그만두기' : '빠지기', onclick: () => { c.click(); quit(); p?.close(true); p = null; } }))] }); p.wait = w; p.list = l;
  }
  function run(m) {
    cancelAnimationFrame(raf); const n = m.who.length, cv = h('canvas', { width: 720, height: 640, role: 'img', 'aria-label': '사다리' }), g = cv.getContext('2d'), X = (i) => 720 * (i + 0.5) / n, top = 74, bot = 566, dy = (bot - top) / (m.rows.length + 1), Y = (r) => top + dy * (r + 1);
    const paths = m.who.map((_, i) => { let at = i; const q = [[X(at), top]]; m.rows.forEach((r, k) => { const to = r[at] ? at + 1 : r[at - 1] ? at - 1 : at; if (to !== at) { q.push([X(at), Y(k)], [X(to), Y(k)]); at = to; } }); q.push([X(at), bot]); let len = 0; const seg = q.slice(1).map((b, j) => { const d = Math.hypot(b[0] - q[j][0], b[1] - q[j][1]); len += d; return d; }); return { q, seg, len, end: at }; });
    const say = h('p', { className: 'plSay', textContent: '두근두근' }); p?.close(true); p = c.pane({ key: 'lad', title: m.m, cls: 'plLad wide', free: false, body: [cv, say], onClose: () => cancelAnimationFrame(raf) }); const mine = p; c.snd('ui_open'); const t0 = performance.now(), T = 4200; let told = false;
    const text = (s, x, y, on) => { g.font = `${on ? 800 : 600} ${n > 5 ? 22 : 26}px "Pretendard Variable",Pretendard,sans-serif`; g.textAlign = 'center'; const w = 720 / n - 8; while (s.length > 1 && g.measureText(s).width > w) s = s.slice(0, -1); g.fillText(s, x, y); };
    const frame = () => {
      const k = Math.min(1, (performance.now() - t0) / T); g.clearRect(0, 0, 720, 640); g.lineCap = 'round'; g.lineWidth = 5; g.strokeStyle = '#5e6069'; g.beginPath(); for (let i = 0; i < n; i++) { g.moveTo(X(i), top); g.lineTo(X(i), bot); } m.rows.forEach((r, q) => r.forEach((on, i) => { if (on) { g.moveTo(X(i), Y(q)); g.lineTo(X(i + 1), Y(q)); } })); g.stroke();
      paths.forEach((a, i) => { let left = a.len * k; g.strokeStyle = INKS[i % INKS.length]; g.lineWidth = m.who[i][0] === me.id ? 11 : 7; g.beginPath(); g.moveTo(...a.q[0]); let [x, y] = a.q[0]; a.seg.every((d, j) => { const [bx, by] = a.q[j + 1], f = d ? Math.min(1, left / d) : 1; x = a.q[j][0] + (bx - a.q[j][0]) * f; y = a.q[j][1] + (by - a.q[j][1]) * f; g.lineTo(x, y); left -= d; return left > 0; }); g.stroke(); g.fillStyle = INKS[i % INKS.length]; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); text(m.who[i][1] || '사원', X(i), 48, m.who[i][0] === me.id); });
      for (let i = 0; i < n; i++) { const hit = m.win.includes(i); g.fillStyle = k < 1 ? '#a9abb3' : hit ? '#f2b632' : '#5e6069'; text(k < 1 ? '?' : hit ? '당첨' : '통과', X(i), 610, k >= 1 && hit); }
      if (k < 1) { raf = requestAnimationFrame(frame); return; } if (told) return; told = true; finish(m, say); setTimeout(() => { if (p === mine) { p.close(true); p = null; } }, 9000);
    }; frame();
  }
  function finish(m, say) {
    const l = m.hit.map((id) => m.who.find((w) => w[0] === id)?.[1] || c.nameOf(id)).join(', '), text = `${m.m}: ${l}`; if (say) { say.textContent = text; say.classList.add('big'); } c.hud.log('사다리타기', text, true); c.snd(m.hit.includes(me.id) ? 'emote_surprise' : 'clap'); for (const id of m.hit) { const e = c.who(id); if (!e || hidden.has(id)) continue; c.stamp(id, '당첨', 5); if (e.f === me.f) c.marks.burst(e.pos.x, e.pos.y + 1.5, e.pos.z, '★', 9); } if (m.who.some((w) => w[0] === me.id)) c.fired('play');
  }
  net.on('lad', (m) => {
    if (m.k === 'open') { if (hidden.has(m.id)) return; if (m.id === me.id) { now = { id: m.id, m: m.m, who: [me.id], until: Date.now() + m.ms }; p?.close(true); p = null; return wait(); } if (now) return; invites.get(m.id)?.(); const off = c.asked({ from: m.id, ms: m.ms }, `사다리를 탈래요? ${m.m}`, (ok) => { invites.delete(m.id); if (ok) { now = { id: m.id, m: m.m, who: [m.id, me.id], until: Date.now() + 1000 }; now.until = until; c.send({ t: 'lad', k: 'in', id: m.id }); } }), until = Date.now() + m.ms; if (off) invites.set(m.id, off); }
    else if (m.k === 'who') { if (!m.who.includes(me.id)) return; if (now?.id !== m.id) return; now.who = m.who; wait(); }
    else if (m.k === 'run') { invites.get(m.id)?.(); invites.delete(m.id); if (now?.id === m.id) { now = null; c.status('lad', null); } if (hidden.has(m.id)) return; if (m.who.some((w) => w[0] === me.id)) run(m); else setTimeout(() => finish(m), 4200); }
    else if (m.k === 'off') { invites.get(m.id)?.(); invites.delete(m.id); if (now?.id !== m.id) return; now = null; c.status('lad', null); p?.close(true); p = null; c.toast(m.why === 'few' ? '같이 탈 사원이 없어서 사다리를 접었어요.' : '사다리를 연 사원이 접었어요.'); }
    else if (m.k === 'no') { now = null; c.status('lad', null); c.toast({ late: '사다리가 이미 끝났어요.', far: '너무 멀어서 낄 수 없어요.', full: '자리가 다 찼어요.', busy: '이미 다른 사다리에 끼어 있어요.', often: '조금 쉬었다가 다시 열어 주세요.' }[m.why] || '지금은 낄 수 없어요.'); }
  });
  let t = 0; return { items: [{ id: 'lad', icon: 'ladder', n: '사다리타기', d: '둘레 사원들과 누가 걸리나', run() { if (!now) return setup(); p?.close(true); p = null; wait(); } }], update(dt) { if (now && (t += dt) > 0.5) { t = 0; wait(); } }, reset() { now = null; for (const f of invites.values()) f(); invites.clear(); c.status('lad', null); p?.close(true); p = null; } };
}
