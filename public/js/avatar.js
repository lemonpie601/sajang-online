// 한 사원의 그림 묶음. 올린 그림이 있으면 그것을, 없으면 기본 캐릭터를 그려서 준다.
import { drawDoll, DOLL_W, DOLL_H, cleanLook, defaultLook } from './doll.js';
import { SPRITES, packKey } from './shared.js';
import { ADJ_RE, DIR_RE, adjOf, dirOf, guessDir, rearOf } from './rear.js';
export { DOLL_W, DOLL_H };
// 그림이 없는 동작은 앞에서부터 차례로 대신할 그림을 찾는다
const FALLBACK = { idle: [], walk1: ['idle'], walk2: ['walk1', 'idle'], run: ['walk1', 'idle'], back: ['idle'], backwalk1: ['back', 'idle'], backwalk2: ['back', 'idle'], jump: ['run', 'idle'], sit: ['idle'], joy: ['idle'], sad: ['idle'], angry: ['idle'], surprise: ['idle'], shy: ['joy', 'idle'], sleep: ['sad', 'idle'], dance: ['joy', 'idle'], bow: ['idle'], wave: ['joy', 'idle'], clap: ['joy', 'idle'], cheer: ['joy', 'idle'], five: ['wave', 'joy', 'idle'] };
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const dolls = new Map(); let bytes = 0, budget = 2; // 같은 모습은 한 번만 그린다. 오래 안 쓴 것부터 버린다
const small = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, MAX = (small ? 50 : 130) * 1048576;
export const newFrame = () => { budget = 2; if (++beat % 20 === 0) tidy(performance.now()); }; // 한 화면에 새로 그리는 캐릭터 그림은 두 장까지
function doll(a, state, frame, blink, k) {
  const h = Math.round(DOLL_H * k), w = Math.round(DOLL_W * k), key = `${a.lookKey}|${state}|${frame}|${blink ? 1 : 0}|${h}`; let c = dolls.get(key); if (c) { dolls.delete(key); dolls.set(key, c); a.last = c; return c; }
  if (budget <= 0 && a.last && a.lazy) return a.last; budget--; c = mk(w, h); const g = c.getContext('2d'); if (k < 1) { g.scale(k, k); g.clearRect = () => {}; } drawDoll(g, a.look, state, { frame, blink }); c.isDoll = true; c.dollK = k; dolls.set(key, c); bytes += w * h * 4;
  while (bytes > MAX && dolls.size > 8) { const [q, o] = dolls.entries().next().value; dolls.delete(q); bytes -= o.width * o.height * 4; } a.last = c; return c;
}
/* 올린 그림: 사람마다 한 번에 받아 두고, 그 동작이 필요할 때 푼다 */
const packs = new Map(); // 주소 → Promise<{상태: Blob}>
export async function readPack(url) { const r = await fetch(url); if (!r.ok) throw new Error('그림 없음'); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), out = {}; let at = 4 + n; for (const [k, mime, len] of head) { out[k] = new Blob([new Uint8Array(b, at, len)], { type: mime }); at += len; } return out; }
const queue = []; let busy = 0; // 한꺼번에 네 사람까지만 받는다
function pack(url) { let p = packs.get(url); if (p) return p; p = new Promise((ok, no) => { const go = () => { busy++; readPack(url).then(ok, (e) => { packs.delete(url); no(e); }).finally(() => { busy--; queue.shift()?.(); }); }; busy < 4 ? go() : queue.push(go); }); packs.set(url, p); if (packs.size > 260) packs.delete(packs.keys().next().value); return p; }
/* 다른 사원은 작은 그림(키 420)으로 두고, 화면에서 크게 보이는 가까운 몇 사람만 저장된 크기 그대로 푼다.
   people: 한 번에 크게 푸는 사람 수, bytes: 큰 그림에 쓰는 메모리(그림판과 3D 그림을 합친 어림값). game.js 가 품질에 맞춰 정한다 */
const SMALL = 420, BIG = 900, MINE = small ? 640 : BIG, hot = new Set(), bigs = new Set(); let beat = 0, held = 0, opening = 0;
export const sharp = { people: 8, bytes: 140 * 1048576, drop: null, get stats() { return { people: hot.size, pics: bigs.size, mb: Math.round(held / 1048576) }; } };
const cost = (c) => c.width * c.height * 4 * 2.34;
export function setSharp(q) { const [n, mb] = small ? { lite: [3, 32], low: [4, 48], mid: [6, 72], high: [8, 96] }[q] : { lite: [4, 64], low: [6, 96], mid: [9, 150], high: [14, 240] }[q]; sharp.people = n; sharp.bytes = mb * 1048576; }
function tidy(now) { for (const a of [...hot]) if (now - a.near.at > 1500) a.focus(false); for (const b of [...bigs]) if (now - b.e.used > 12000) b.a.shrink(b.e); while (held > sharp.bytes && bigs.size) { let o = null; for (const b of bigs) if (!o || b.e.used < o.e.used) o = b; if (now - o.e.used < 200) break; o.a.shrink(o.e); } }
const decode = async (blob, tall) => { const b = await createImageBitmap(blob), q = Math.min(1, tall / b.height), c = mk(Math.max(1, Math.round(b.width * q)), Math.max(1, Math.round(b.height * q))), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, c.width, c.height); c.q = q; c.full = b.height; b.close(); return c; }; // 크기와 상관없이 꼭 캔버스에 옮긴다. ImageBitmap을 그대로 3D 그림으로 쓰면 위아래가 뒤집힌다
export class Avatar {
  // profile: {id, look, sp, src?}  src: 서버가 없을 때 쓰는 {상태: 주소}. far 가 참이면 작게 그린다
  constructor(profile, { k = 1, lazy = false } = {}) { this.images = new Map(); this.version = 0; this.k = k; this.lazy = lazy; this.near = { px: 0, at: 0 }; this.hd = false; this.update(profile); }
  update(p) {
    this.look = cleanLook(p.look || defaultLook()); this.lookKey = JSON.stringify(this.look); this.dirs = DIR_RE.test(p.look?.dir || '') ? p.look.dir : ''; this.adjs = typeof p.look?.adj === 'string' && p.look.adj.length <= 360 && ADJ_RE.test(p.look.adj) ? p.look.adj : ''; this.id = p.id; const sp = Object.fromEntries(Object.entries(p.sp || {}).filter(([k]) => k in SPRITES)); // 증명사진, 사원증, 물건은 걸어 다니는 모습이 아니다
    for (const k of [...this.images.keys()]) if (!sp[k] || this.images.get(k).v !== sp[k] || p.src) { this.free(this.images.get(k)); this.images.delete(k); }
    for (const [k, v] of Object.entries(sp)) if (!this.images.has(k)) this.images.set(k, { v, img: null, ok: false }); this.p = { id: p.id, src: p.src, key: packKey(sp) }; this.custom = Object.keys(sp).length > 0; this.version++; this.started = false; if (!this.lazy) this.start();
  }
  start() { if (this.started) return; this.started = true; if (!this.lazy) for (const k of this.images.keys()) this.load(k); else for (const k of ['idle', 'walk1', 'walk2', 'back']) if (this.images.has(k)) this.load(k); if (!this.images.has('idle') && this.images.size) this.load(this.images.keys().next().value); }
  load(k) {
    const e = this.images.get(k); if (!e || e.ok || e.busy) return; e.busy = true; const { id, src, key } = this.p, done = (img) => { e.busy = false; if (this.images.get(k) !== e) return img.close?.(); e.img = img; e.ok = true; e.at = Date.now(); this.version++; }, fail = () => { if (this.images.get(k) === e) { this.images.delete(k); this.version++; } };
    if (src?.[k]) { const i = new Image(); i.onload = () => done(i); i.onerror = fail; i.src = src[k]; return; }
    pack(`/api/pack/${id}?v=${encodeURIComponent(key)}`).then(async (m) => (m[k] ? done(await decode(m[k], this.lazy ? SMALL : MINE)) : fail())).catch(fail);
  }
  // 화면에서 키가 몇 점(px)으로 보이는지 매 화면 알려 준다. 커지면 큰 그림으로, 작아지면 작은 그림으로. 경계에서 왔다 갔다 하지 않게 사이를 띄운다
  seen(px) {
    const n = this.near, own = this.custom ? SMALL * 0.95 : 640 * this.k; n.px = px; n.at = performance.now(); if (this.hd) { if (px < own * 0.8) this.focus(false); return; } if (px < own * 1.04) return;
    if (hot.size >= sharp.people) { let far = null; for (const a of hot) if (!far || a.near.px < far.near.px) far = a; if (!far || far.near.px * 1.25 > px) return; far.focus(false); } this.focus(true);
  }
  focus(on) { if (this.hd === on) return; this.hd = on; if (on) hot.add(this); else { hot.delete(this); for (const e of this.images.values()) this.shrink(e); } }
  // 지금 쓰는 동작만 크게 푼다. 다 풀릴 때까지는 작은 그림을 그대로 쓰고, 한 번에 바꿔 끼운다
  grow(k, e) {
    e.used = performance.now(); if (e.sm || e.growing || e.dud || opening > 1 || held > sharp.bytes || !(e.img.full > e.img.height * 1.1)) return; e.growing = true; opening++;
    pack(`/api/pack/${this.p.id}?v=${encodeURIComponent(this.p.key)}`).then((m) => decode(m[k], BIG)).then((c) => { if (!this.hd || this.images.get(k) !== e) { c.width = c.height = 0; return; } c.like = e.img; e.sm = e.img; e.backSm = e.back; e.back = null; e.img = c; const b = { a: this, e, n: cost(c) }; e.big = b; bigs.add(b); held += b.n; this.version++; }).catch(() => { e.dud = true; }).finally(() => { e.growing = false; opening--; });
  }
  shrink(e) { if (!e.sm) return; const old = [e.img, e.back]; e.img = e.sm; e.back = e.backSm; e.sm = e.backSm = null; bigs.delete(e.big); held -= e.big.n; e.big = null; this.version++; setTimeout(() => { for (const c of old) if (c) { sharp.drop?.(c); c.width = c.height = 0; } }, 700); }
  free(e) { if (!e) return; this.shrink(e); e.img?.close?.(); if (e.back) e.back.width = e.back.height = 0; }
  // 그림이 보는 쪽: 고른 값, 없으면 짐작, 그것도 없으면 오른쪽
  dir(state, img) { return dirOf(this.dirs, state) || guessDir(img) || 'r'; }
  adj(state) { return adjOf(this.adjs, state); }
  // 올린 그림이 하나라도 있으면 기본 캐릭터와 섞지 않는다. 결과: {img, state(실제로 쓰인 그림 이름), own(올린 그림인지)}
  // behind 에 앞모습 동작 이름을 주면 뒤에서 본 모습을 찾는다. 뒷모습 그림이 없으면 그 동작 그림의 뒷면을 만든다
  get(state, frame = 0, blink = false, behind = null) {
    if (this.images.size && behind) { const b = this.images.get('back'), own = behind === 'jump' || behind === 'sit' ? this.images.get(behind) : null; if (!this.started) this.start(); if (b && !b.ok) this.load('back'); if (b?.ok && !own) { if (this.hd) this.grow('back', b); return { img: b.img, q: b.img.q, state: 'back', own: true, dir: this.dir('back', b.img) === 'l' ? 'l' : 'r', adj: this.adj('back') }; } const r = this.get(behind); if (!r.own) return r; const e = this.images.get(r.state); if (!e?.ok) return r; return { ...r, img: (e.back ||= rearOf(e.img, e.sm ? BIG : 560)), k: e.back.height / (e.img.naturalHeight || e.img.height), rear: true }; }
    if (this.images.size) { if (!this.started) this.start(); let hit = null; for (const s of [state, ...(FALLBACK[state] || []), 'idle', ...this.images.keys()]) { const e = this.images.get(s); if (!e) continue; if (e.ok) { if (this.hd) this.grow(s, e); hit = { img: e.img, q: e.img.q, state: s, own: true, dir: this.dir(s, e.img), adj: this.adj(s) }; break; } this.load(s); } if (hit) return hit; }
    return { img: doll(this, state, frame, blink, this.hd ? 1 : this.k), state, own: false };
  }
  dispose() { this.focus(false); for (const e of this.images.values()) this.free(e); this.images.clear(); this.last = null; }
}
