// 책 읽기. 지금 펼친 책(a.r)만 알고, 같은 층과 그 층을 CCTV 로 보는 사원에게 알린다. 걷거나 층을 옮기거나 다시 접속하면 덮은 것이다.
import { READS } from '../public/js/read/titles.js';

export const READ_RATES = { read: [6, 4000] };

export function setRead(office, ws, a, i) {
  if ((a.r ?? null) === i) return;
  a.r = i;
  office.save(ws, a);
  office.broadcast({ t: 'read', id: a.id, i }, { floor: a.f, except: ws, cams: true });
}

// office.js 의 HANDLERS 에 그대로 펼쳐 넣는다. this 는 Office
export const READ_HANDLERS = {
  read(ws, a, msg) {
    setRead(this, ws, a, typeof msg.i === 'string' && Object.hasOwn(READS, msg.i) ? msg.i : null);
  },
};
