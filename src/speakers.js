// 블루투스 스피커: 사원이 사옥에 놓거나 들고 다니며 트는 음악 상태를 메모리에 두고 같은 사옥에 알린다.
// 저장소(SQLite)에 쓰지 않아 무료 플랜 쓰기 한도를 쓰지 않는다. 퇴근하면 자동으로 사라진다.
import { clean } from './text.js';

const KINDS = new Set(['bgm', 'yt']);
const BGMS = new Set(['lobby', 'elevator', 'roof', 'night']);
const MODES = new Set(['place', 'carry']);
const COLORS = new Set(['b', 'w', 'p', 'g', 'y']);
const YT_RE = /^[\w-]{11}$/;

const clampInt = (v, lo, hi) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : 0);

export const SPEAKER_RATES = { spk: [14, 5000] };

export class Speakers {
  constructor(office) {
    this.o = office;
    this.map = new Map(); // userId -> speaker state
  }

  list() {
    return [...this.map.values()];
  }

  listJson() {
    return JSON.stringify(this.list());
  }

  remove(id) {
    if (!this.map.delete(id)) return;
    this.o.broadcast({ t: 'spk', id, off: 1 });
  }

  // 휴대 모드 스피커는 주인이 층을 옮길 때 같이 따라간다
  movedFloor(a) {
    const s = this.map.get(a.id);
    if (!s || s.m !== 'carry' || s.f === a.f) return;
    s.f = a.f;
    this.o.broadcast({ t: 'spk', s });
  }

  set(ws, a, msg) {
    if (msg.off) return this.remove(a.id);
    const k = typeof msg.k === 'string' && KINDS.has(msg.k) ? msg.k : null;
    const m = typeof msg.m === 'string' && MODES.has(msg.m) ? msg.m : 'place';
    const v = typeof msg.v === 'string' ? msg.v.trim() : '';
    if (!k) return;
    if (k === 'bgm' && !BGMS.has(v)) return;
    if (k === 'yt' && !YT_RE.test(v)) return;

    const prev = this.map.get(a.id);
    const name = this.o.profiles.get(a.id)?.name || prev?.name || '사원';
    const s = {
      id: a.id,
      name,
      f: m === 'place' && prev?.m === 'place' && msg.keep ? prev.f : a.f,
      m,
      x: m === 'place' ? (msg.keep && prev?.m === 'place' ? prev.x : clampInt(msg.x, 0, 8000)) : a.x,
      y: m === 'place' ? (msg.keep && prev?.m === 'place' ? prev.y : clampInt(msg.y, 0, 8000)) : a.y,
      z: m === 'place' ? (msg.keep && prev?.m === 'place' ? prev.z : clampInt(msg.z, -400, 800)) : (a.z || 0),
      k,
      v,
      t: clean(msg.ti || '', 80) || (k === 'bgm' ? '사옥 라운지 음악' : '유튜브 음악'),
      a: clean(msg.ar || '', 50),
      c: typeof msg.c === 'string' && COLORS.has(msg.c) ? msg.c : (prev?.c || 'b'),
      on: msg.on ? 1 : 0,
      p: Number.isFinite(msg.p) ? Math.max(0, Math.min(43_200, Math.round(msg.p * 10) / 10)) : 0,
      at: Date.now(),
    };
    this.map.set(a.id, s);
    this.o.broadcast({ t: 'spk', s });
  }
}

export const SPEAKER_HANDLERS = {
  spk(ws, a, msg) {
    this.speakers.set(ws, a, msg);
  },
};
