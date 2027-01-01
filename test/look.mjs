// 구경거리 자리표와 속이 맞는지: node test/look.mjs (1초)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const three = new URL('../public/vendor/three.module.min.js', import.meta.url).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? next(three, c) : next(s, c)) });
globalThis.document ??= { createElement: () => ({ getContext: () => null, style: {} }), fonts: { ready: Promise.resolve() } };

const { ALL, FILES } = await import('../public/js/look/plan.js');
const { PROPS } = await import('../public/js/world/props.js');
const { FLOORS } = await import('../public/js/world/layout.js');
const { NOTES, place } = await import('../public/js/world/notes.js');

assert.equal(new Set(ALL.map((s) => s.id)).size, ALL.length, '같은 id 가 두 번 나온다');
for (const s of ALL) {
  const [x0, y0, x1, y1] = FLOORS[s.f].b, [x, y] = s.at, file = FILES[s.file || s.f], set = (await import(`../public/js/look/${file}.js`)).default;
  assert.ok(x > x0 && x < x1 && y > y0 && y < y1, `${s.id}: 층 밖에 있다`);
  assert.ok(PROPS[s.base?.[0] || 'none'], `${s.id}: 없는 받침 ${s.base?.[0]}`);
  assert.ok(s.name && set[s.id], `${s.id}: ${file}.js 에 없다`);
  assert.ok(typeof set[s.id].items === 'function' || set[s.id].items?.length, `${s.id}: 항목이 없다`);
}
for (const [t, l] of Object.entries(NOTES)) {
  const c = place(l, 2, 1, 1, t, () => 0.5);
  assert.equal(c.length, l.length, `${t}: 빠진 쪽지가 있다`);
  for (const q of c) assert.ok(Math.abs(q.x) + q.w / 2 <= 1.001, `${t}: 쪽지가 판 밖으로 나간다`);
}
console.log(`구경거리 ${ALL.length}곳, 게시판 ${Object.keys(NOTES).length}개 모두 맞다`);
