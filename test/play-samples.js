// 화면 점검용 놀거리 예시: phone.html?do=play:이름&crowd&bg. 서버가 보내는 것을 흉내 낸다
export function openPlay(G, what = '', step = () => {}) {
  const me = G.me.id, E = (t, m) => G.net.emit(t, { t, ...m }), item = (id) => G.play.games.flatMap((g) => g.items || []).find((o) => o.id === id), run = (id) => item(id).run();
  const g5 = { g: 5, ms: 31000, host: me, who: [me, 'x0', 'x1', 'x2', 'x3'] }, rows = [[1, 0, 1, 0], [0, 1, 0, 0], [1, 0, 0, 1], [0, 0, 1, 0], [0, 1, 0, 1], [1, 0, 1, 0], [0, 1, 0, 0], [0, 0, 0, 1], [1, 0, 1, 0]];
  // 물건 숨바꼭질 한 판. what 뒤에 @종류 번호, @종류@자리 번호를 붙여 내 물건과 설 자리를 정한다: do=play:hidelock@4@30
  const [, form = 2, place = 30] = what.split('@').map(Number), foe = 'x2';
  async function prop(ph, it, { lock = 0, deal = ph === 'hide', out = [], ms = 31000 } = {}) {
    const [{ FORMS }, { groundOf }, { STANDS }] = await Promise.all([import('../public/js/play/forms.js'), import('../public/js/play/ground.js'), import('../src/play/stands.js')]), f = '2F', all = FORMS[f], spots = groundOf(f).spawn, mine = !(me in it) && !out.includes(me);
    const l = STANDS[f].map(([x, y, deg, half], i) => { const fit = [...all.keys()].filter((k) => all[k][3] * 50 <= half), o = fit[(i * 7) % fit.length], r = deg * Math.PI / 180, off = all[o][4] * 50 + 4; return [1000 + i, o, Math.round(x + Math.sin(r) * off), Math.round(y + Math.cos(r) * off), 0, deg]; });
    const hid = ['x0', 'x1', 'x3'].map((id, i) => [id, [2000 + i, [5, 11, 0][i], ...spots[place + 4 + i * 3], 0, i * 90]]);
    G.prepare(f); while (!G.ready(f)) step(1); G.me.f === f || G.go(f); G.me.pos.set(spots[place][0] / 100 - 40, 0, spots[place][1] / 100 - 40);
    E('hide', { k: 'me', ph, f, it: Object.entries(it), out, ...g5, ms });
    if (mine) E('hide', { k: 'you', n: 3000, o: form, deal: deal ? [form, 7, 12, 16] : [], swap: 1, lock });
    E('hidep', { f, all: 1, l: [...l, ...(me in it && ph === 'hide' ? [] : hid.map(([, q]) => q))] }); if (!(me in it)) E('hidep', { f, who: [...hid.map(([id, q]) => [q[0], id]), ...(mine ? [[3000, me]] : [])] });
    G.play.fakes = G.play.games.find((g) => g.fakes)?.fakes; step(20);
  }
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
    hideopen: () => E('hide', { k: 'on', ph: 'open', f: '2F', n: 3, g: 4, ms: 25000 }),
    hidewait: () => E('hide', { k: 'me', ph: 'open', f: '2F', it: [], out: [], ...g5 }),
    hidehid: () => prop('hide', { [foe]: 5 }), // 변한 직후, 물건 고르기
    hidelock: () => prop('seek', { [foe]: 4 }, { lock: 1 }), // 고정하고 숨은 모습
    hideswap: () => prop('seek', { [foe]: 4 }, { deal: true }),
    hideit: () => prop('hide', { [me]: 5 }),
    hideseek: () => prop('seek', { [me]: 3 }),
    hidefree: () => prop('seek', { [me]: 2 }, { ms: 22000 }),
    hideout: () => prop('seek', { [foe]: 4 }, { out: [me] }), // 잡혀서 구경하는 모습
    hideend: () => { prop('seek', { [me]: 3 }); setTimeout(() => E('hide', { k: 'end', why: 'time', ph: 'seek', rest: 15000, win: [['x0', 3], ['x1', 9]], got: [[me, 1], ['x3', 0]] }), 1500); },
    omok: () => E('omk', { k: 'go', g: 3, ids: [me, 'x0'], b: board(), n: 12, last: 111, ms: 33000 }),
    omokend: () => { E('omk', { k: 'go', g: 3, ids: [me, 'x0'], b: board(), n: 12, last: 111, ms: 33000 }); E('omk', { k: 'end', g: 3, ids: [me, 'x0'], w: me, why: 'five', line: [84, 98, 112, 126, 140] }); },
    stamp: () => run('stamp'),
    stampgo: () => { run('stamp'); E('stp', { k: 'go', s: 12345, d: Math.floor((Date.now() + 324e5) / 864e5) }); },
    hunt: () => { E('hunt', { day: '2026-12-31', mask: 5, n: 12, top: [{ id: 'x0', name: '초코' }, { id: 'x1', name: '민트' }], left: 9e6 }); run('hunt'); },
    huntdone: () => { E('hunt', { day: '2026-12-31', mask: 31, n: 13, top: [{ id: 'x0', name: '초코' }, { id: 'x1', name: '민트' }, { id: me, name: '버튼' }], left: 9e6 }); run('hunt'); },
  })[what.split('@')[0]]?.(); step(6);
}
