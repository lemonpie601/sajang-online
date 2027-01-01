// 1인칭 조준: 마우스를 화면에 붙잡아 두고 움직이는 대로 둘러본다.
// 붙잡기를 거절하는 브라우저에서는 예전처럼 끌어서 본다. 터치는 여기를 거치지 않는다.
// 윈도우의 크롬과 엣지는 마우스를 붙잡은 동안 가끔 한 번에 수백 픽셀을 움직였다고 잘못 알려 준다(포인터 가속과 신호가 잦은 마우스에서 잦다).
// 그래서 가속을 거치지 않은 움직임을 달라고 하고, 안 되는 곳에서는 그냥 붙잡는다. 그래도 섞여 오는 튀는 값은 아래 체로 거른다.
// host: { first() 1인칭인가, free() 커서가 필요한 때인가, look(dx, dy), change(잠김, 내가 풀었나), refused() }

// 튀는 값 거르기. 진짜로 휙 돌리면 앞뒤 값도 같이 크고, 잘못 온 값은 혼자만 크다. 혼자 커 보이는 값은 다음 값이 올 때까지 쥐고 있다가 같은 쪽으로 이어지면 둘 다 쓴다.
// put(dx, dy, 지금, 앞 화면부터 걸린 시간) 이 쓸 값 [dx, dy] 를 돌려준다. 화면이 멈칫한 사이에 모인 움직임은 그만큼 커도 된다
export function sieve() {
  let level = 0, at = -1e9, held = null;
  return {
    clear() { level = 0; at = -1e9; held = null; },
    put(dx, dy, now, gap = 16) {
      const d = Math.hypot(dx, dy), slow = Math.max(1, Math.min(20, gap / 16)); if (!d) return [0, 0]; if (now - at > 120) level = 0; let ox = 0, oy = 0;
      if (held) { const h = held; held = null; if (now - h.at < 120 && d >= h.d * 0.2 && dx * h.dx + dy * h.dy > 0.5 * d * h.d) { ox = h.dx; oy = h.dy; level = Math.max(level, h.d); } }
      if (d > 1400 * slow) return [ox, oy]; if (d > Math.max(60 * slow, level * 4)) { held = { dx, dy, d, at: now }; return [ox, oy]; }
      level = Math.max(d, level * 0.6); at = now; return [ox + dx, oy + dy];
    },
  };
}

export function makeAim(canvas, host) {
  let locked = false, mouse = matchMedia('(any-hover:hover) and (pointer:fine)').matches, bad = 0, off = false, resume = false, mine = false, alt = false, freed = -1e9, asked = false, raw = true, gotRaw = false, tells = false, lockAt = 0, moved = 0, last = 0; const net = sieve();
  const now = () => performance.now(), fail = () => { if (!asked) return; asked = false; if (now() - freed > 1600 && document.hasFocus()) { if (++bad >= 2) { off = true; bad = 0; setTimeout(() => { off = false; }, 20000); } host.refused(off); } };
  // raw: 가속을 거치지 않은 움직임. 못 하는 곳이면 거절하므로 그때부터는 그냥 붙잡는다
  function grab() { const r = raw; gotRaw = r; try { const p = r ? canvas.requestPointerLock({ unadjustedMovement: true }) : canvas.requestPointerLock(); tells = !!p?.catch; p?.catch?.((e) => { if (r && raw && e?.name === 'NotSupportedError') { raw = false; if (asked) grab(); } else fail(); }); } catch { fail(); } }
  function ask() { if (off ||= !canvas.requestPointerLock) return false; if (locked || asked || !mouse || !host.first() || host.free() || alt) return false; asked = true; grab(); return !off; }
  document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === canvas; asked = false; if (l === locked) return; locked = l; if (l) { bad = 0; resume = false; lockAt = now(); net.clear(); } else { freed = now(); if (!mine) resume = false; } host.change(l, mine); mine = false; });
  document.addEventListener('pointerlockerror', () => { if (!tells) fail(); }); // 약속을 돌려주는 브라우저는 그쪽이 까닭까지 알려 준다
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') mouse = true; }, { passive: true }); addEventListener('pointerdown', (e) => { mouse = e.pointerType === 'mouse'; }, { capture: true, passive: true });
  // 막 붙잡은 때의 첫 값은 커서를 가운데로 옮긴 거리가 섞여 온다
  document.addEventListener('mousemove', (e) => { if (!locked) return; const t = now(); if (!moved++ || lockAt) { const fresh = t - lockAt < 200; lockAt = 0; if (fresh) return; } const [x, y] = net.put(e.movementX, e.movementY, t, last ? t - last : 16); if (x || y) host.look(x, y); });
  // 그림판처럼 자리를 통째로 알려 주는 마우스는 raw 로 잡으면 움직임이 오지 않는다. 답답해서 눌러 보면 그냥 붙잡기로 바꾼다
  canvas.addEventListener('pointerdown', () => { if (locked && gotRaw && !moved && now() - lockAt > 3000) { raw = false; letGo(); } });
  const letGo = () => { if (locked) { mine = resume = true; document.exitPointerLock(); } };
  addEventListener('keydown', (e) => { if (e.key === 'Alt' && (locked || alt)) { e.preventDefault(); if (!alt) { alt = true; letGo(); } } });
  addEventListener('keyup', (e) => { if (e.key === 'Alt' && alt) { e.preventDefault(); alt = false; } }); addEventListener('blur', () => { alt = false; });
  return {
    get locked() { return locked; }, get able() { return !off && !!canvas.requestPointerLock && mouse; }, ask,
    // 매 화면마다: 창이나 대화가 열리면 커서를 돌려주고, 닫히면 다시 붙잡는다
    tick() { last = now(); if (locked) { if (!host.first() || host.free()) letGo(); } else if (resume && !alt) { if (!host.first()) resume = false; else if (!host.free()) { resume = false; ask(); } } },
  };
}
