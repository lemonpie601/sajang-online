// 1인칭 조준: 마우스를 화면에 붙잡아 두고 움직이는 대로 둘러본다.
// 붙잡기를 거절하는 브라우저에서는 예전처럼 끌어서 본다. 터치는 여기를 거치지 않는다.
// host: { first() 1인칭인가, free() 커서가 필요한 때인가, look(dx, dy), change(잠김, 내가 풀었나), refused() }
export function makeAim(canvas, host) {
  let locked = false, mouse = matchMedia('(any-hover:hover) and (pointer:fine)').matches, bad = 0, off = false, resume = false, mine = false, alt = false, freed = -1e9, asked = false;
  const now = () => performance.now(), fail = () => { if (!asked) return; asked = false; if (now() - freed > 1600 && document.hasFocus()) { if (++bad >= 2) { off = true; bad = 0; setTimeout(() => { off = false; }, 20000); } host.refused(off); } };
  function ask() { if (off ||= !canvas.requestPointerLock) return false; if (locked || asked || !mouse || !host.first() || host.free() || alt) return false; asked = true; try { const p = canvas.requestPointerLock(); p?.catch?.(fail); } catch { fail(); } return !off; }
  document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === canvas; asked = false; if (l === locked) return; locked = l; if (l) { bad = 0; resume = false; } else { freed = now(); if (!mine) resume = false; } host.change(l, mine); mine = false; });
  document.addEventListener('pointerlockerror', fail);
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') mouse = true; }, { passive: true }); addEventListener('pointerdown', (e) => { mouse = e.pointerType === 'mouse'; }, { capture: true, passive: true });
  // 크롬이 가끔 한 번에 수천 픽셀을 움직였다고 알려 준다. 그 값은 버린다
  document.addEventListener('mousemove', (e) => { if (locked && Math.abs(e.movementX) < 600 && Math.abs(e.movementY) < 600) host.look(e.movementX, e.movementY); });
  const letGo = () => { if (locked) { mine = resume = true; document.exitPointerLock(); } };
  addEventListener('keydown', (e) => { if (e.key === 'Alt' && (locked || alt)) { e.preventDefault(); if (!alt) { alt = true; letGo(); } } });
  addEventListener('keyup', (e) => { if (e.key === 'Alt' && alt) { e.preventDefault(); alt = false; } }); addEventListener('blur', () => { alt = false; });
  return {
    get locked() { return locked; }, get able() { return !off && !!canvas.requestPointerLock && mouse; }, ask,
    // 매 화면마다: 창이나 대화가 열리면 커서를 돌려주고, 닫히면 다시 붙잡는다
    tick() { if (locked) { if (!host.first() || host.free()) letGo(); } else if (resume && !alt) { if (!host.first()) resume = false; else if (!host.free()) { resume = false; ask(); } } },
  };
}
