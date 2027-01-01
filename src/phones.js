// 사내폰과 카메라·셀카봉을 들고 있는 모습(a.ph)을 같은 층과 CCTV 에 알린다.
// p: 사내폰 보기 | c: 뒷카메라 | s: 셀카봉 | r: 뒷카메라 녹화 | v: 셀카봉 녹화 | null: 안 듦
const PHONES = new Set(['p', 'c', 's', 'r', 'v']);

export const PHONE_RATES = { ph: [12, 4000] };

export function setPhone(office, ws, a, v) {
  if ((a.ph ?? null) === v) return;
  a.ph = v;
  office.save(ws, a);
  office.broadcast({ t: 'ph', id: a.id, v }, { floor: a.f, except: ws, cams: true });
}

// office.js 의 HANDLERS 에 그대로 펼쳐 넣는다. this 는 Office
export const PHONE_HANDLERS = {
  ph(ws, a, msg) {
    setPhone(this, ws, a, typeof msg.v === 'string' && PHONES.has(msg.v) ? msg.v : null);
  },
};
