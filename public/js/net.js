// 서버와의 연결. 서버가 없으면(정적 미리보기) solo 상태로 혼자 돌아다닐 수 있다.
const KEY = 'sajang-online';
export const store = {
  get() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } },
  set(patch) { const v = { ...this.get(), ...patch }; try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} return v; },
  clear() { try { localStorage.removeItem(KEY); } catch {} },
};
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
    ws.onopen = () => { ws.send(JSON.stringify({ t: 'hello', token: this.token, b: 1, ...this.where() })); };
    const one = (m) => { if (m.t === 'welcome') { this.tries = 0; this.live = true; } if (m.t === 'kick') this.stop = true; this.emit(m.t, m); };
    ws.onmessage = (e) => { if (e.data === 'pong' || this.ws !== ws) return; let m; try { m = JSON.parse(e.data); } catch { return; } for (const x of Array.isArray(m) ? m : [m]) one(x); };
    ws.onclose = () => { if (this.ws !== ws) return; this.live = false; clearInterval(this.beat); if (this.stop) return; this.emit('down', {}); this.timer = setTimeout(() => this.connect(this.where), Math.min(15000, 800 * 2 ** this.tries++)); };
    clearInterval(this.beat); this.beat = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 40000);
  }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  close() { this.stop = true; this.ws?.close(); }
}
