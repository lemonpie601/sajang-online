// 어느 책장에 무엇이 꽂혀 있나. 도면의 가구를 보고 정하므로 책장을 옮기거나 더해도 따라간다.
// 방마다 책장이 놓인 차례대로 아래 목록을 하나씩 쓰고, 책장이 더 많으면 처음부터 다시 쓴다.
const SHELF = {
  '1F library': [['r_broom', 'r_desk', 'r_ten', 'r_ghost'], ['r_newbie', 'r_meet', 'r_drawer', 'r_record'], ['r_mag1', 'r_mag2', 'r_pot', 'r_rules', 'r_copier']],
  '2F strategy': [['r_rules', 'r_reject', 'r_minutes'], ['r_minutes', 'r_reject', 'r_loan'], ['r_rules', 'r_meet', 'r_newbie', 'r_ten']],
  '2F creative': [['r_mag1', 'r_mag2', 'r_lyrics', 'r_pot'], ['r_board', 'r_lyrics', 'r_drawer', 'r_ghost'], ['r_ideas', 'r_board']],
  '2F meetB': [['r_minutes', 'r_board', 'r_meet', 'r_lift']],
  '3F special': [['r_case', 'r_patrol'], ['r_case', 'r_lift'], ['r_patrol', 'r_case', 'r_lost'], ['r_case', 'r_reject'], ['r_lift', 'r_garden']],
  '3F records': [['r_lost', 'r_loan', 'r_visit'], ['r_record', 'r_drawer', 'r_ghost', 'r_broom'], ['r_lift', 'r_garden', 'r_salt'], ['r_newbie', 'r_desk', 'r_ten', 'r_record'], ['r_mag1', 'r_mag2', 'r_pot', 'r_lyrics'], ['r_minutes', 'r_reject', 'r_ideas'], ['r_rules', 'r_copier', 'r_board', 'r_meet'], ['r_patrol', 'r_case', 'r_visit'], ['r_drawer', 'r_ghost', 'r_broom', 'r_desk', 'r_ten'], ['r_loan', 'r_lost', 'r_lift', 'r_garden']],
  '3F reading': [['r_drawer', 'r_record', 'r_ghost', 'r_ten'], ['r_broom', 'r_meet', 'r_desk', 'r_newbie']],
  '3F archive': [['r_lost', 'r_visit', 'r_salt'], ['r_case', 'r_patrol', 'r_lift', 'r_garden']],
};
const RACK = { '1F lounge': ['r_mag2', 'r_mag1', 'r_pot', 'r_zine'], '1F visitor': ['r_newbie', 'r_mag1', 'r_mag2'] }, ANY = ['r_rules', 'r_newbie', 'r_mag1', 'r_mag2'];
// 한 권만 놓인 자리: 가구 이름과 방으로 찾고, 뒤의 둘은 가구에서 옆과 앞으로 떨어진 만큼이다
const ONE = [['1F lobby', 'receptionDesk', 'r_visit', -0.36, 1], ['2F pantry', 'kitchenCounter', 'r_salt'], ['2F copier', 'copier', 'r_copier'], ['3F reading', 'readingDesk', 'r_loan', 0, 0.3]];
const KIND = { books: '책장 살펴보기', binders: '서류철 살펴보기', boxes: '보관 상자 살펴보기' };

// 층을 짓는 일에 이어 붙인다. title: 책 이름을 돌려주는 함수
export function* withReads(job, title) {
  const fl = yield* job, seen = {}; fl.acts.push(...fl.F.props.flatMap(([name, px, py, deg = 0, o = {}]) => {
    const x = fl.X(px), z = fl.Z(py), room = fl.roomAt(x, z), at = `${fl.f} ${room?.id}`, a = deg * Math.PI / 180, front = (d, w = 0) => ({ x: x + Math.sin(a) * d + Math.cos(a) * w, z: z + Math.cos(a) * d - Math.sin(a) * w });
    if (name === 'bookshelf') { const l = SHELF[at], n = (seen[at] = (seen[at] || 0) + 1) - 1; return [{ type: 'read', label: KIND[o.kind] || KIND.books, name: room?.name || '책장', ids: l ? l[n % l.length] : ANY, wood: o.wood, ...front(0.22) }]; }
    if (name === 'magazineRack') return [{ type: 'read', label: '잡지 고르기', name: `${room?.name || ''} 잡지꽂이`, ids: RACK[at] || RACK['1F visitor'], face: 1, ...front(0.2) }];
    const one = ONE.find(([r, p]) => r === at && p === name); return one ? [{ type: 'read', label: `${title(one[2])} 펼치기`, name: room.name, ids: [one[2]], ...front(one[4] ?? 0.35, one[3]) }] : [];
  })); return fl;
}
