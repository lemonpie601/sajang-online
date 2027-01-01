// wrangler dev 대역: 설치 없이 Node 만으로 Worker 와 Durable Object 를 돌린다(시험용). SQLite 는 node:sqlite.
import { registerHooks } from 'node:module';
import { createServer } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args[i + 1]; };
const root = dirname(resolve(opt('--config', './wrangler.jsonc'))), port = Number(opt('--port', 8787)), ip = opt('--ip', '127.0.0.1'), state = resolve(opt('--persist-to', join(root, '.state')));
const vars = {}; args.forEach((a, i) => { if (a === '--var') { const v = args[i + 1], n = v.indexOf(':'); vars[v.slice(0, n)] = v.slice(n + 1); } });

registerHooks({
  resolve: (s, c, next) => (s === 'cloudflare:workers' ? { url: 'cloudflare:workers', shortCircuit: true } : next(s, c)),
  load: (u, c, next) => (u === 'cloudflare:workers' ? { format: 'module', shortCircuit: true, source: 'export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }' } : next(u, c)),
});
crypto.subtle.timingSafeEqual = (a, b) => a.byteLength === b.byteLength && timingSafeEqual(Buffer.from(a), Buffer.from(b));
globalThis.FixedLengthStream = class extends TransformStream { constructor() { super(); } };
globalThis.WebSocketRequestResponsePair = class { constructor(request, response) { this.request = request; this.response = response; } };

/* 웹소켓: 서버 쪽 끝. 소켓이 붙기 전에 보낸 것은 모아 둔다 */
class Peer {
  constructor() { this.readyState = 1; this.queue = []; this.sock = null; this.note = null; }
  serializeAttachment(v) { const t = JSON.stringify(v); if (t.length > 16384) throw new Error('attachment too big'); this.note = t; }
  deserializeAttachment() { return this.note === null ? null : JSON.parse(this.note); }
  frame(op, data) { const n = data.length, head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | op; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b; })(); const all = Buffer.concat([head, data]); if (this.sock) this.sock.write(all); else this.queue.push(all); }
  send(text) { if (this.readyState !== 1) throw new Error('closed'); this.frame(1, Buffer.from(String(text))); }
  close(code = 1000, reason = '') { if (this.readyState >= 2) return; this.readyState = 2; const b = Buffer.alloc(2 + Buffer.byteLength(reason)); b.writeUInt16BE(code); b.write(reason, 2); this.frame(8, b); setTimeout(() => this.sock?.end(), 50); }
  attach(sock, onText, onClose) {
    this.sock = sock; for (const b of this.queue) sock.write(b); this.queue = []; let buf = Buffer.alloc(0), parts = [], done = false;
    const end = () => { if (done) return; done = true; const was = this.readyState; this.readyState = 3; onClose(was); }; sock.on('close', end); sock.on('error', () => sock.destroy());
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      for (;;) {
        if (buf.length < 2) return; const fin = buf[0] & 128, op = buf[0] & 15, masked = buf[1] & 128; let n = buf[1] & 127, at = 2; if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4; } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); at = 10; }
        const key = masked ? buf.subarray(at, at + 4) : null; if (masked) at += 4; if (buf.length < at + n) return; const data = Buffer.from(buf.subarray(at, at + n)); if (key) for (let i = 0; i < n; i++) data[i] ^= key[i & 3]; buf = buf.subarray(at + n);
        if (op === 8) { if (this.readyState === 1) { this.readyState = 2; this.frame(8, data.subarray(0, 2)); } sock.end(); end(); return; } if (op === 9) { this.frame(10, data); continue; } if (op === 10) continue;
        parts.push(data); if (!fin) continue; const all = Buffer.concat(parts); parts = []; onText(op === 2 ? all : all.toString());
      }
    });
  }
}
globalThis.WebSocketPair = class { constructor() { const server = new Peer(); this[0] = { peer: server }; this[1] = server; } };
const NodeResponse = globalThis.Response;
globalThis.Response = class extends NodeResponse { constructor(body, init = {}) { if (init.status === 101) { super(null, { status: 200 }); this.webSocket = init.webSocket; return; } super(body, init); } };

/* Durable Object 의 저장소. 사옥(hq) 하나와 사원마다 하나씩인 사진첩(Box) */
const { default: worker, ...classes } = await import(pathToFileURL(join(root, 'src/worker.js')).href);
const toBind = (v) => (v instanceof ArrayBuffer ? new Uint8Array(v) : v === undefined ? null : typeof v === 'boolean' ? Number(v) : v), fromRow = (r) => { for (const k in r) if (r[k] instanceof Uint8Array) r[k] = r[k].buffer.slice(r[k].byteOffset, r[k].byteOffset + r[k].byteLength); return { ...r }; };
const dbs = [];
function sqlite(kind, name) {
  const dir = join(state, `v3/do/sajangcompany-${kind}`); mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(join(dir, `${name}.sqlite`)); db.exec('PRAGMA journal_mode = WAL'); dbs.push(db);
  const cache = new Map(), indexes = (table) => db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'index' AND tbl_name = ?").get(table)?.n || 0;
  function exec(query, ...a) {
    const ddl = /^\s*(CREATE|ALTER|DROP)/i.test(query); if (ddl) { cache.clear(); db.exec(query); return { toArray: () => [], rowsWritten: 0, rowsRead: 0 }; }
    let s = cache.get(query); if (!s) cache.set(query, s = db.prepare(query)); const w = /^\s*(?:INSERT|REPLACE|UPDATE|DELETE)/i.test(query), before = w ? db.prepare('SELECT total_changes() AS n').get().n : 0, list = s.all(...a.map(toBind)).map(fromRow), changed = w ? db.prepare('SELECT total_changes() AS n').get().n - before : 0;
    const table = /(?:INTO|UPDATE|FROM)\s+(\w+)/i.exec(query)?.[1]; return { toArray: () => list, rowsWritten: changed && changed * (/^\s*(INSERT|DELETE)/i.test(query) && !/INSERT OR REPLACE INTO meta/i.test(query) ? 1 + indexes(table) : 1), rowsRead: Math.max(1, list.length) };
  }
  const empty = async () => { cache.clear(); for (const t of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()) db.exec(`DROP TABLE ${t.name}`); };
  return { deleteAll: empty, sql: { exec, get databaseSize() { return db.prepare('SELECT page_count * page_size AS n FROM pragma_page_count(), pragma_page_size()').get().n; } } };
}
const live = new Set(); let auto = null, alarm = null, alarmT = 0, office = null;
const setAlarm = async (t) => { alarm = Number(t); clearTimeout(alarmT); alarmT = setTimeout(async () => { alarm = null; try { await office.alarm(); } catch (e) { console.error(e); } }, Math.max(0, alarm - Date.now())); alarmT.unref(); };
const ctx = {
  storage: { ...sqlite('Office', 'hq'), getAlarm: async () => alarm, setAlarm, deleteAlarm: async () => { alarm = null; clearTimeout(alarmT); } },
  acceptWebSocket(ws) { live.add(ws); }, getWebSockets: () => [...live].filter((w) => w.readyState < 3), setWebSocketAutoResponse(p) { auto = p; }, waitUntil(p) { Promise.resolve(p).catch(console.error); }, blockConcurrencyWhile: (f) => f(),
};
// 진짜처럼 이름(사원)마다 하나. 부르면 늘 Promise 로 답하고, 주고받는 값은 복사된다
const boxes = new Map(), boxOf = (name) => { let b = boxes.get(name); if (!b) boxes.set(name, b = new classes.Box({ storage: sqlite('Box', name) }, {})); return new Proxy({}, { get: (_, k) => async (...a) => structuredClone(await b[k](...structuredClone(a))) }); };
const env = { ...vars, BOX: { idFromName: (n) => n, get: boxOf }, OFFICE: { idFromName: (n) => n, get: () => ({ fetch: (r) => office.fetch(r) }), getByName: () => ({ fetch: (r) => office.fetch(r) }) }, ASSETS: { fetch: assets } };
office = new classes.Office(ctx, env);

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json' };
async function assets(request) { let p = decodeURIComponent(new URL(request.url).pathname); if (p.endsWith('/')) p += 'index.html'; const file = join(root, 'public', normalize(p)); for (const f of [file, `${file}.html`]) { try { if (statSync(f).isFile()) return new Response(readFileSync(f), { headers: { 'content-type': TYPES[extname(f)] || 'application/octet-stream' } }); } catch { /* 다음 */ } } return new Response('not found', { status: 404 }); }
const first = ['/api/', '/s/'], toWorker = (p) => p === '/ws' || first.some((x) => p.startsWith(x)); // wrangler.jsonc 의 run_worker_first
const asRequest = (req, body) => new Request(`http://${req.headers.host || `${ip}:${port}`}${req.url}`, { method: req.method, headers: Object.entries(req.headers).flatMap(([k, v]) => [].concat(v).map((x) => [k, x])).filter(([k]) => !/^(connection|upgrade|host|transfer-encoding|keep-alive)$/i.test(k) || k === 'upgrade'), body: body?.length ? body : undefined });

const server = createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  try { const r0 = asRequest(req, Buffer.concat(chunks)), r = await (toWorker(new URL(r0.url).pathname) ? worker.fetch(r0, env, ctx) : assets(r0)); const headers = {}; r.headers.forEach((v, k) => { headers[k] = v; }); res.writeHead(r.status, headers); res.end(Buffer.from(await r.arrayBuffer())); } catch (e) { console.error(e); res.destroy(); }
});
server.on('upgrade', async (req, sock) => {
  sock.on('error', () => sock.destroy());
  try {
    const r = await worker.fetch(asRequest(req), env, ctx), ws = r.webSocket?.peer; if (!ws) { const body = Buffer.from(await r.arrayBuffer()); sock.end(`HTTP/1.1 ${r.status} X\r\ncontent-type: application/json\r\ncontent-length: ${body.length}\r\nconnection: close\r\n\r\n${body}`); return; }
    sock.setNoDelay(true); sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`);
    let chain = Promise.resolve(); const run = (f) => { chain = chain.then(f).catch((e) => console.error(e)); };
    ws.attach(sock, (m) => { if (auto && m === auto.request) return ws.send(auto.response); run(() => office.webSocketMessage(ws, m)); }, () => { live.delete(ws); run(() => office.webSocketClose(ws, 1000, '', true)); });
  } catch (e) { console.error(e); sock.destroy(); }
});
server.listen(port, ip, () => console.log(`Ready on http://${ip}:${port}`));
for (const s of ['SIGTERM', 'SIGINT']) process.once(s, () => { for (const db of dbs) { try { db.close(); } catch { /* 이미 닫힘 */ } } process.exit(0); });
