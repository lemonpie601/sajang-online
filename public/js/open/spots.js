// 무엇을 열 수 있나. 도면과 살림(life.js)의 가구를 보고 정하므로 옮기거나 더해도 따라간다. 안에 든 것은 deal.js 가 나눈다.
import { LIFE } from '../world/life.js';

// 가구마다 여는 방법. k: 여는 화면의 모양, sfx: 옆 사원에게도 들리는 소리, d: 가구 가운데에서 앞으로 떨어진 만큼
const KIND = {
  deskCluster: { k: 'drawer', label: '책상 서랍 열기', name: '책상 서랍', sfx: 'drawer_open' }, console: { k: 'drawer', label: '탁자 서랍 열기', name: '탁자 서랍', sfx: 'drawer_open', d: 0.26 }, partsDrawers: { k: 'drawer', label: '부품 서랍 열기', name: '부품 서랍', sfx: 'drawer_open', d: 0.3 },
  boxPile: { k: 'carton', label: '상자 열기', name: '상자', sfx: 'carton_open', d: 0.58 }, parcels: { k: 'carton', label: '택배 상자 열기', name: '택배 상자', sfx: 'carton_open', d: 0.28 }, lockers: { k: 'locker', label: '사물함 열기', name: '사물함', sfx: 'locker_open', d: 0.34 },
  cabinetLow: { k: 'cabinet', label: '장식장 열기', name: '장식장', sfx: 'cabinet_open', d: 0.32 }, fileCabinet: { k: 'files', label: '서류함 열기', name: '서류함', sfx: 'drawer_open', d: 0.42 }, safe: { k: 'safe', label: '금고 살펴보기', name: '금고', sfx: 'safe_open', d: 0.4 }, mailSlots: { k: 'mail', label: '우편함 들여다보기', name: '부서 우편함', sfx: 'paper', d: 0.28 },
};
// 방과 가구에 어울리는 것(things.js 의 POOLS). 사물함은 칸마다 하나씩. 없으면 아무 데나 있을 만한 것이 나온다
const POOL = {
  '1F lobby console': 'console', '1F visitor console': 'console', '1F lobby parcels': 'parcel', '1F lobby mailSlots': 'mail', '1F facility lockers': ['lk_1', 'lk_2', 'lk_3'], '1F facility partsDrawers': 'parts',
  '2F strategy deskCluster': 'desk_strat', '2F creative deskCluster': 'desk_creative', '2F meetA cabinetLow': 'cab_meet', '2F copier cabinetLow': 'cab_copier', '2F copier boxPile': 'parcel', '2F hall console': 'console',
  '3F special deskCluster': 'desk_special', '3F special safe': 'safe_special', '3F records deskCluster': 'desk_records', '3F meet cabinetLow': 'cab_meet', '3F reading cabinetLow': 'cab_reading', '3F archive parcels': 'box_store',
  '4F sec lockers': ['lk_5', 'lk_6', 'lk_7', 'lk_8'], '4F sec safe': 'safe_sec', '4F secr deskCluster': 'desk_secr', '4F mgmt deskCluster': 'desk_mgmt', '4F recep cabinetLow': 'cab_guest', '4F secr parcels': 'parcel', '4F hall console': 'console',
  'B1 fac deskCluster': 'desk_fac', 'B1 fac partsDrawers': 'parts', 'B1 store boxPile': 'box_store', 'B1 supply boxPile': 'parcel', 'RF storage boxPile': 'box_roof',
};
const NAME = { '3F reading cabinetLow': '주인을 찾습니다', '3F archive parcels': '보관 상자', 'B1 store boxPile': '보관 상자', '1F lobby console': '로비 탁자 서랍' };
const CODE = { safe_special: { code: '412', hint: '번호를 적은 쪽지가 이 방 책상 서랍 어딘가에 깔려 있다고 한다.' }, safe_sec: { code: '120', hint: '번호를 자꾸 잊는 사람이 옆 사물함에 셈을 적어 두었다고 한다.' } };
const HALF = new Set(['3F archive fileCabinet', 'B1 store fileCabinet']), SKIP = new Set(['1F store parcels']); // 등을 맞댄 서류함은 한 줄 건너 하나만. 편의점 상자는 계산대 뒤라 닿지 않는다

export function* withOpens(job) {
  const fl = yield* job, seen = {}; let n = 0; const key = () => `${fl.f}:${n++}`, add = (o) => fl.acts.push({ type: 'open', key: key(), ...o }); for (const a of fl.acts) if (a.type === 'open') a.key = key(); // 도면에 적어 둔 자리
  for (const [name, px, py, deg = 0, o = {}] of [...fl.F.props, ...(LIFE[fl.f] || [])]) {
    const K = KIND[name]; if (!K) continue; const x = fl.X(px), z = fl.Z(py), room = fl.roomAt(x, z), at = `${fl.f} ${room?.id} ${name}`, a = deg * Math.PI / 180, i = (seen[at] = (seen[at] || 0) + 1) - 1; if (SKIP.has(at) || (HALF.has(at) && i % 2)) continue;
    const front = (d, w = 0) => ({ x: x + Math.sin(a) * d + Math.cos(a) * w, z: z + Math.cos(a) * d - Math.sin(a) * w }), base = { kind: K.k, label: at === '3F archive parcels' ? '보관 상자 열기' : K.label, name: NAME[at] || `${room?.name || ''} ${K.name}`.trim(), sfx: K.sfx, pool: POOL[at] || null };
    if (name === 'deskCluster') { for (const [w, d] of i % 2 ? [[-0.26, 0.76], [0.26, -0.76]] : [[1.14, 0.76], [-1.14, -0.76]]) add({ ...base, ...front(d, w) }); continue; } // 마주 앉은 두 자리에 하나씩
    add({ ...base, ...front(K.d), ...(name === 'lockers' ? { n: o.n || 4, col: o.col } : name === 'cabinetLow' ? { wood: o.col } : name === 'console' ? { wood: o.m?.split(':')[1] } : name === 'fileCabinet' ? { col: o.col } : {}), ...(CODE[base.pool] || {}) });
  }
  return fl;
}
