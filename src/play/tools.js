// 놀거리들이 함께 쓰는 것
// 0 이상 n 미만의 정수. 화면이 맞힐 수 없게 crypto 를 쓴다
export const dice = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;

export function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const k = dice(i + 1);
    [out[i], out[k]] = [out[k], out[i]];
  }
  return out;
}

export const apart = (a, b) => (a.f === b.f && Math.abs(a.z - b.z) <= 200 ? Math.hypot(a.x - b.x, a.y - b.y) : Infinity);

// 옆 사원에게 한 판 하자고 묻기. 한 사람이 한 번에 한 명에게만 묻고, ms 가 지나면 없던 일이 된다.
// 묻는 화면에는 {t, k:'ask', from, ms}, 안 된 까닭은 물은 쪽에 {t, k:'no', id, why} (far 멀다, busy 놀이 중, often 자주 물음, no 사양, late 대답 없음)
export class Invites {
  constructor(office, t, { ms = 20_000, reach = 600, busy = () => false } = {}) {
    Object.assign(this, { o: office, t, ms, reach, busy, map: new Map() }); // map: {물은 사람: {to, timer}}
  }

  no(id, about, why) {
    const p = this.o.online.get(id);
    if (p) this.o.send(p.ws, { t: this.t, k: 'no', id: about, why });
  }

  ask(ws, a, to) {
    this.drop(a.id);
    const p = this.o.neighbor(a, to);
    if (!p || apart(a, p.a) > this.reach) return this.no(a.id, to, 'far');
    if (this.busy(a.id)) return undefined;
    if (this.busy(to)) return this.no(a.id, to, 'busy');
    if (this.o.tooMany(`ask:${this.t}:${a.id}:${to}`, 3)) return this.no(a.id, to, 'often');
    this.map.set(a.id, { to, timer: setTimeout(() => {
      this.map.delete(a.id);
      this.no(a.id, to, 'late');
    }, this.ms + 500) });
    this.o.send(p.ws, { t: this.t, k: 'ask', from: a.id, ms: this.ms });
    return undefined;
  }

  // from 이 물은 것에 a 가 답했다. 둘이 한 판 할 수 있으면 물은 쪽의 {ws, a}
  answer(ws, a, from, ok) {
    const q = typeof from === 'string' ? this.map.get(from) : null;
    if (!q || q.to !== a.id) {
      if (ok === true) this.no(a.id, from, 'late');
      return null;
    }
    this.drop(from);
    if (ok !== true) {
      this.no(from, a.id, 'no');
      return null;
    }
    const p = this.o.neighbor(a, from);
    const why = !p ? 'far' : this.busy(from) || this.busy(a.id) ? 'busy' : null;
    if (why) {
      this.no(from, a.id, why);
      this.no(a.id, from, why);
      return null;
    }
    return p;
  }

  drop(from) {
    clearTimeout(this.map.get(from)?.timer);
    this.map.delete(from);
  }

  left(a) {
    this.drop(a.id);
    for (const [from, q] of this.map) {
      if (q.to !== a.id) continue;
      this.drop(from);
      this.no(from, a.id, 'far');
    }
  }
}
