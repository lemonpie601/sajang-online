// 여닫는 소품 시험: node test/open.mjs (서버 없이 몇 초)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FLOORS } from '../public/js/world/layout.js';
import { ITEMS } from '../public/js/shared.js';
import { withOpens } from '../public/js/open/spots.js';
import { deal } from '../public/js/open/deal.js';
import { DOCS, POOLS, THINGS } from '../public/js/open/things.js';

const has = (id) => fs.existsSync(new URL(`../public/open/${id}.txt`, import.meta.url));
const ART = Object.assign({}, ...(await Promise.all([1, 2, 3].map((n) => import(`../public/js/open/art${n}.js`)))).map((m) => m.default));

for (const [id, t] of Object.entries(THINGS)) {
  assert.ok(ART[t.art], `${id}: 그림 ${t.art}`); assert.ok(t.n && t.say, `${id}: 이름과 말`);
  if (t.letter) assert.ok(has(t.letter), `${id}: 글 ${t.letter}`); if (t.take) assert.ok(ITEMS[t.take], `${id}: 주머니 ${t.take}`);
  for (const i of t.in || []) assert.ok(THINGS[i], `${id}: 속 ${i}`);
}
for (const [p, { all, deep }] of Object.entries(POOLS)) for (const i of [...all, ...deep]) assert.ok(THINGS[i], `${p}: ${i}`);
for (const d of Object.keys(DOCS)) assert.ok(has(d), `서류 ${d}`);
console.log(`ok   물건 ${Object.keys(THINGS).length}개의 그림과 글이 모두 있다`);

const open = (f, F) => {
  const roomAt = (x, y) => F.rooms.find(({ r: [a, b, c, d] }) => x >= a && x <= c && y >= b && y <= d), fl = { f, F, acts: F.acts.map((a) => ({ ...a })), X: (x) => x, Z: (z) => z, roomAt };
  const job = withOpens((function* () { return fl; })()); let r; do r = job.next(); while (!r.done);
  return fl.acts.filter((a) => a.type === 'open');
};
let spots = 0;
for (const [f, F] of Object.entries(FLOORS)) {
  const acts = open(f, F); spots += acts.length; assert.equal(new Set(acts.map((a) => a.key)).size, acts.length, `${f}: 자리 이름이 겹친다`);
  for (let d = 0; d < 40; d++) {
    const day = new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10), bins = deal(acts, f, day), got = [...bins.values()].flatMap((b) => (b.docs ? [] : [...b.ids, ...b.deep]));
    assert.equal(new Set(got).size, got.length, `${f} ${day}: 같은 물건이 둘`);
    for (const [k, b] of bins) assert.ok(b.docs ? b.docs.length : b.ids.length, `${f} ${day}: ${k} 이 비었다`);
    assert.deepEqual([...deal(acts, f, day)], [...bins], `${f} ${day}: 볼 때마다 다르다`);
  }
}
console.log(`ok   여는 자리 ${spots}곳에 마흔 날 동안 겹치지 않게 나뉜다`);
