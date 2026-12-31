// 화면 점검용 놀거리 예시: phone.html?do=play:이름&crowd&bg. 서버가 보내는 것을 흉내 낸다
export function openPlay(G, what = '', step = () => {}) {
  const me = G.me.id, E = (t, m) => G.net.emit(t, { t, ...m }), item = (id) => G.play.games.flatMap((g) => g.items || []).find((o) => o.id === id), run = (id) => item(id).run();
  const g5 = { g: 5, ms: 31000, host: me, who: [me, 'x0', 'x1', 'x2', 'x3'] }, rows = [[1, 0, 1, 0], [0, 1, 0, 0], [1, 0, 0, 1], [0, 0, 1, 0], [0, 1, 0, 1], [1, 0, 1, 0], [0, 1, 0, 0], [0, 0, 0, 1], [1, 0, 1, 0]];
  const board = () => { const b = Array(225).fill(0); [112, 113, 97, 98, 127, 128, 142, 84, 99, 114, 126, 111].forEach((at, i) => { b[at] = (i % 2) + 1; }); return b.join(''); };
  ({
    '': () => G.play.menu(true),
    rps: () => E('rps', { k: 'go', with: 'x0', n: 1, ms: 60000 }),
    rpsend: () => { E('rps', { k: 'go', with: 'x0', n: 1, ms: 60000 }); E('rps', { k: 'end', ids: [me, 'x0'], h: [1, 0], w: me, again: 0 }); },
    ask: () => E('rps', { k: 'ask', from: 'x0', ms: 20000 }),
    lad: () => run('lad'),
    ladwait: () => { E('lad', { k: 'open', id: me, m: '커피 타 올 사람', w: 1, ms: 20000 }); E('lad', { k: 'who', id: me, who: [me, 'x0', 'x1'] }); },
    ladrun: () => E('lad', { k: 'run', id: 'x0', m: '커피 타 올 사람', who: [[me, '버튼'], ['x0', '초코'], ['x1', '민트'], ['x2', '라임'], ['x3', '이름이아주긴사원입니다']], rows, win: [2], hit: ['x1'] }),
    hide: () => run('hide'),
    hideopen: () => E('hide', { k: 'on', ph: 'open', n: 3, g: 4, ms: 25000 }),
    hidewait: () => E('hide', { k: 'me', ph: 'open', it: [], ...g5 }),
    hideit: () => E('hide', { k: 'me', ph: 'hide', it: [me], ...g5 }),
    hideseek: () => { E('hide', { k: 'me', ph: 'seek', it: [me, 'x3'], ...g5 }); E('hide', { k: 'at', ms: 52000, fl: { '1F': 2, '3F': 1 } }); },
    hideend: () => { E('hide', { k: 'me', ph: 'seek', it: [me, 'x3'], ...g5 }); E('hide', { k: 'end', why: 'time', ph: 'seek', rest: 15000, win: ['x0', 'x1'], got: [[me, 1], ['x3', 0]] }); },
    omok: () => E('omk', { k: 'go', g: 3, ids: [me, 'x0'], b: board(), n: 12, last: 111, ms: 33000 }),
    omokend: () => { E('omk', { k: 'go', g: 3, ids: [me, 'x0'], b: board(), n: 12, last: 111, ms: 33000 }); E('omk', { k: 'end', g: 3, ids: [me, 'x0'], w: me, why: 'five', line: [84, 98, 112, 126, 140] }); },
    stamp: () => run('stamp'),
    stampgo: () => { run('stamp'); E('stp', { k: 'go', s: 12345, d: Math.floor((Date.now() + 324e5) / 864e5) }); },
    hunt: () => { E('hunt', { day: '2026-12-31', mask: 5, n: 12, top: [{ id: 'x0', name: '초코' }, { id: 'x1', name: '민트' }], left: 9e6 }); run('hunt'); },
    huntdone: () => { E('hunt', { day: '2026-12-31', mask: 31, n: 13, top: [{ id: 'x0', name: '초코' }, { id: 'x1', name: '민트' }, { id: me, name: '버튼' }], left: 9e6 }); run('hunt'); },
  })[what]?.(); step(6);
}
