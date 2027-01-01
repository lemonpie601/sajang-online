// 서버와의 연결. 서버가 없으면(정적 미리보기) solo 상태로 혼자 돌아다닐 수 있다.
// 저장: 마지막에 쓴 사원증의 상태(사원 정보, 토큰, 근무일지, 명함첩...)는 KEY 에, 이 브라우저의 다른 사원증은 KEY:card:<id> 에 통째로 둔다.
// 창을 여러 개 열어 서로 다른 사원증으로 출근해도 창마다 제 사원증(mine)만 읽고 쓴다. 사원증이 하나이던 때의 저장에는 card 가 없고, 그대로 'me' 로 친다.
const KEY = 'sajang-online', AT = `${KEY}:card:`, TAB = 'sajang-card', DEVICE = ['settings', 'view', 'aimed'];
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }, wipe = (k) => { try { localStorage.removeItem(k); } catch {} };
const idOf = (s) => s.card || 'me', real = (s) => !!s.profile && (!!s.token || s.profile.id === 'me'); // 들어갈 수 있는 사원증인가. 서버 없이 만든 사원의 id 는 'me'
const device = (s) => Object.fromEntries(DEVICE.filter((k) => s[k] !== undefined).map((k) => [k, s[k]])); // 사람이 아니라 기기에 맞춘 값은 사원증을 바꿔도 따라간다
let mine = null; try { mine = sessionStorage.getItem(TAB); } catch { /* 저장소를 못 쓰면 마지막에 쓴 사원증으로 */ }
if (!mine || (idOf(read(KEY)) !== mine && !real(read(AT + mine)))) mine = idOf(read(KEY));
const at = (id) => (idOf(read(KEY)) === id ? KEY : AT + id);
export const store = {
  get card() { return mine; },
  get(id = mine) { return read(at(id)); },
  set(patch, id = mine) { const k = at(id), was = read(k), v = { ...was, ...patch }; if (k === KEY || Object.keys(was).length) write(k, v); return v; }, // 다른 창에서 뺀 사원증을 되살리지 않는다
  clear() { this.drop(mine); },
  // 이 브라우저의 사원증. 최근에 쓴 것부터
  list() {
    const live = read(KEY), out = new Map(), put = (id, s) => { if (real(s) && !out.has(id)) out.set(id, { id, profile: s.profile, token: s.token || null, login: s.login || '', seen: s.seen || 0 }); }; put(idOf(live), live);
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(AT)) put(k.slice(AT.length), read(k)); } } catch {} return [...out.values()].sort((a, b) => b.seen - a.seen);
  },
  // 이 사원증으로 바꾼다. 쓰던 것을 먼저 챙겨 두고, 챙기지 못하면 바꾸지 않는다
  use(id) {
    const live = read(KEY), cur = idOf(live); if (cur !== id) { const next = read(AT + id), keep = device({ ...live, ...read(at(mine)) }); if (!real(next) || (real(live) && !write(AT + cur, live)) || !write(KEY, { ...next, ...keep, card: id })) return false; wipe(AT + id); }
    if (!real(read(KEY))) return false; mine = id; return true;
  },
  // 새 사원이 쓸 빈 사원증. 사원증이 하나도 없으면 있는 자리를 그대로 쓴다
  fresh() {
    const live = read(KEY), cur = idOf(live); if (!this.list().length) { mine = cur; return true; } const id = `c${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`, keep = device({ ...live, ...read(at(mine)) });
    if ((real(live) && !write(AT + cur, live)) || !write(KEY, { ...keep, card: id })) return false; mine = id; return true;
  },
  // 이 브라우저에서 뺀다. mine 은 그대로 두어, 창이 닫히기 전에 남은 기록이 다른 사원증에 섞이지 않게 한다
  drop(id) { const live = read(KEY); if (idOf(live) !== id) return wipe(AT + id); const next = this.list().find((c) => c.id !== id); if (!next) return wipe(KEY); if (write(KEY, { ...read(AT + next.id), ...device(live), card: next.id })) wipe(AT + next.id); },
  // 이 창이 이 사원증으로 출근했다. 새로고침해도 이 사원증이다
  pin() { this.set({ seen: Date.now() }); try { sessionStorage.setItem(TAB, mine); } catch {} },
};
// 로그인해서 받은 이 기기의 토큰을 서버에서도 없앤다. 못 알려도 빼는 일은 그대로 한다
export const signOut = (token) => fetch('/api/login', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` }, keepalive: true }).catch(() => {});
export class Net extends EventTarget {
  constructor() { super(); this.solo = false; this.ws = null; this.tries = 0; this.token = store.get().token || null; }
  emit(t, d) { this.dispatchEvent(new CustomEvent(t, { detail: d })); }
  on(t, f) { this.addEventListener(t, (e) => f(e.detail)); }
  async probe() {
    try { const r = await fetch('/api/config', { signal: AbortSignal.timeout(5000) }); if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) throw 0; return await r.json(); }
    catch { this.solo = true; return { needCode: false, online: 0 }; }
  }
  async api(path, { method = 'GET', body, headers = {} } = {}) {
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (body && !(body instanceof FormData) && !(body instanceof Blob)) { body = JSON.stringify(body); headers['content-type'] = 'application/json'; }
    if (body instanceof Blob) headers['content-type'] = body.type;
    let r; try { r = await fetch(path, { method, body, headers }); } catch { throw Object.assign(new Error('서버에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요.'), { offline: true }); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.message || '요청을 처리하지 못했어요. 다시 해 주세요.'), { code: j.error, status: r.status }); return j;
  }
  connect(where) {
    this.where = where; this.stop = false; clearTimeout(this.timer);
    const ws = (this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`));
    ws.onopen = () => { ws.send(JSON.stringify({ t: 'hello', token: this.token, b: 1, g: 1, ...this.where() })); };
    const one = (m) => { if (m.t === 'welcome') { this.tries = 0; this.live = true; } if (m.t === 'kick') this.stop = true; this.emit(m.t, m); };
    ws.onmessage = (e) => { if (e.data === 'pong' || this.ws !== ws) return; let m; try { m = JSON.parse(e.data); } catch { return; } for (const x of Array.isArray(m) ? m : [m]) one(x); };
    ws.onclose = () => { if (this.ws !== ws) return; this.live = false; clearInterval(this.beat); if (this.stop) return; this.emit('down', {}); this.timer = setTimeout(() => this.connect(this.where), Math.min(15000, 800 * 2 ** this.tries++)); };
    clearInterval(this.beat); this.beat = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 40000);
  }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  // 끊은 뒤에 늦게 온 소식이나 다시 잇기 예약이 다음 사원증에 섞이지 않게 모두 놓는다
  close() { const ws = this.ws; this.stop = true; this.live = false; this.ws = null; clearTimeout(this.timer); clearInterval(this.beat); ws?.close(); }
}
