// 구경거리가 어디에 있나. 층을 지을 때 받침과 할 일만 놓고, 속에 든 것은 가까이 갔을 때 look.js 가 짓는다.
// 한 줄: { id, f 층, at: [x, y, 각도](도면 픽셀), base: [받침, 옵션](world/props_show.js), name 이름, label 할 일, d 앞으로 떨어진 만큼(m), up 바닥에서 올린 높이(m), file 속이 든 파일 }
// 받침이 'none' 이면 이미 있는 가구 위나 벽에 얹는다. off: 1 이면 층을 다 봤는지 셀 때 넣지 않는다.
import { S1 } from './plan1.js';
import { S2 } from './plan2.js';
import { S3 } from './plan3.js';
import { SR } from './planr.js';

export const FILES = { '1F': 'f1', '2F': 'f2', '3F': 'f3', RF: 'fr', mini: 'mini', model: 'model' };
export const SHOWS = { '1F': S1, '2F': S2, '3F': S3, RF: SR };
export const ALL = Object.entries(SHOWS).flatMap(([f, l]) => l.map((s) => ({ ...s, f })));
// 도면을 지을 때 가구와 함께 놓을 줄로 바꾼다 (building.js)
export const bases = (f) => (SHOWS[f] || []).map((s) => [s.base?.[0] || 'none', s.at[0], s.at[1], s.at[2] || 0, { ...(s.base?.[1] || {}), ...(s.up ? { up: s.up } : {}), show: s.id }]);

// 벽에 걸린 것들은 저절로 들여다볼 수 있다. 곱게 다시 그려 보여 주므로 글자가 또렷하다
const AUTO = {
  posters: '포스터 보기', poster: '포스터 보기', art: '그림 보기', frame: '액자 보기', corkBoard: '게시판 들여다보기', planBoard: '일정판 들여다보기', certs: '상장 보기', photoLine: '사진 보기', directory: '층별 안내 보기', clipboards: '점검표 들여다보기', wallCal: '달력 보기', xBanner: '배너 보기', caseBoard: '사건판 들여다보기',
};
export function* withLooks(job) {
  const fl = yield* job, out = (fl.looks = []);
  for (const p of fl.placed) {
    const s = p.o.show && SHOWS[fl.f].find((q) => q.id === p.o.show), a = !s && AUTO[p.name]; if (!s && !a) continue; const d = s ? s.d ?? 0.5 : 0.3, x = p.x + Math.sin(p.a) * d, z = p.z + Math.cos(p.a) * d;
    if (a && (p.o.y || 0) > 2) continue; const act = { type: 'look', r: 1.2, label: s ? s.label || `${s.name} 들여다보기` : a, x, z, auto: !s }; fl.acts.push(act);
    out.push({ id: s ? s.id : `${fl.f}:${out.length}`, name: s ? s.name : a.replace(/ (들여다)?보기$/, ''), file: s?.file || fl.f, act, auto: s ? null : p, x: p.x, z: p.z, y: p.y, a: p.a, room: fl.roomAt(x, z)?.name || '' });
  }
  return fl;
}
