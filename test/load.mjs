// 여럿이 접속했을 때의 부하를 잰다: npm run load (5분쯤. 일부만: LOAD_ONLY=60,220 npm run load, 묶음을 못 받는 예전 화면: LOAD_OLD=1)
// 가입 제한은 IP마다라서 사람마다 다른 cf-connecting-ip 를 보낸다. 배포된 곳에서는 Cloudflare 가 이 헤더를 덮어쓰므로 통하지 않는다.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { SPRITES } from '../public/js/shared.js';
import { devServer, sleep } from './dev.mjs';

const PORT = Number(process.env.LOAD_PORT) || 8798;
const SECONDS = Number(process.env.LOAD_SECONDS) || 20;
const FLOORS = ['1F', '2F', '3F', 'RF'];
const SCENARIOS = [
  { name: '60명 한 층', n: 60, floors: 1 },
  { name: '220명 네 층', n: 220, floors: 4 },
  { name: '220명 한 층', n: 220, floors: 1 },
  { name: '400명 네 층', n: 400, floors: 4 },
  { name: '400명 한 층', n: 400, floors: 1 },
];
const SPAN = 8000; // 보낸 시각(ms)을 x 좌표(0~7999)에 실어 보내 지연을 잰다

if (isMainThread) await main();
else client();

// ---------- 접속자 흉내(워커 스레드) ----------

function client() {
  let bots = [];
  let stat;
  const reset = () => { stat = { sent: {}, got: {}, bytes: 0, frames: 0, delay: new Uint32Array(SPAN), errors: {}, closed: 0, lag: 0 }; };
  reset();
  const chance = (perSecond) => Math.random() < perSecond / 20; // 50ms 마다 부른다
  const send = (b, m) => {
    b.ws.send(JSON.stringify(m));
    stat.sent[m.t] = (stat.sent[m.t] || 0) + 1;
  };
  const move = (b, a) => {
    b.sentAt = Date.now();
    send(b, { t: 'move', x: b.sentAt % SPAN, y: b.y, z: 0, h: b.h, a });
  };

  const open = (who) => new Promise((resolve, reject) => {
    const from = performance.now();
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
    const b = { ...who, ws, y: Math.floor(Math.random() * 8000), h: 0, sentAt: 0, walking: false };
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', token: who.token, f: who.f, x: 1, y: b.y, z: 0, h: 0, ...(process.env.LOAD_OLD ? {} : { b: 1 }) }));
    ws.onerror = () => reject(new Error('접속 실패'));
    ws.onclose = () => { b.gone = true; stat.closed += 1; };
    ws.onmessage = ({ data }) => {
      stat.frames += 1;
      stat.bytes += Buffer.byteLength(data);
      for (const m of [JSON.parse(data)].flat()) read(m, data);
    };
    const read = (m, data) => {
      stat.got[m.t] = (stat.got[m.t] || 0) + 1;
      if (m.t === 'moves') {
        const now = Date.now();
        for (const l of m.l) stat.delay[(((now - l[1]) % SPAN) + SPAN) % SPAN] += 1;
      } else if (m.t === 'welcome') {
        bots.push(b);
        resolve({ ms: performance.now() - from, bytes: Buffer.byteLength(data), zip: ws.extensions });
      } else if (m.t === 'error') stat.errors[m.code] = (stat.errors[m.code] || 0) + 1;
    };
  });

  // 화면과 같은 규칙: 걷는 동안 방향이 바뀔 때와 0.45초마다, 멈출 때 한 번.
  let last = performance.now();
  const act = () => {
    const now = Date.now();
    stat.lag = Math.max(stat.lag, performance.now() - last - 50);
    last = performance.now();
    for (const b of bots) {
      if (b.gone) continue;
      if (b.walker) {
        if (b.walking && chance(1 / 6)) { b.walking = false; move(b, 0); }
        else if (!b.walking && chance(1 / 2)) { b.walking = true; move(b, 1); }
        else if (b.walking && (chance(1) || now - b.sentAt >= 450)) {
          b.h = Math.floor(Math.random() * 360);
          b.y = Math.floor(Math.random() * 8000);
          move(b, Math.random() < 0.3 ? 2 : 1);
        }
      } else if (chance(1 / 20)) {
        const a = Math.random() < 0.5 ? 'sit' : 'joy';
        send(b, { t: 'pose', a, ...(a === 'sit' ? { s: Math.floor(Math.random() * 300) } : {}) });
      }
      if (chance(1 / 40)) send(b, { t: 'chat', m: '오늘 점심은 무엇을 먹을까요' });
      if (chance(1 / 60)) send(b, { t: 'emote', e: 'hi' });
      if (chance(1 / 40)) send(b, { t: 'hold', i: 'americano' });
      if (chance(1 / 20)) send(b, { t: 'use' });
      if (chance(1 / 120)) send(b, { t: 'drop', x: b.sentAt % SPAN || 1, y: b.y, z: 0, h: 0 });
      if (chance(1 / 40)) send(b, { t: 'do', k: 'act', n: 1 });
      if (b.f === '2F' && chance(1 / 30)) send(b, { t: 'draw', c: '#000000', w: 4, p: Array.from({ length: 40 }, () => 300) });
    }
  };
  let timer;
  const jobs = {
    async open({ list }) {
      const logins = [];
      const queue = [...list];
      await Promise.all([1, 2, 3, 4].map(async () => { while (queue.length) logins.push(await open(queue.shift())); }));
      return { logins };
    },
    act() { last = performance.now(); timer = setInterval(act, 50); },
    reset,
    stat: () => ({ ...stat, bots: bots.length }),
    async close() {
      clearInterval(timer);
      for (const b of bots) b.ws.close();
      bots = [];
      await sleep(500);
    },
  };
  parentPort.on('message', async ({ job, ...args }) => {
    try {
      parentPort.postMessage({ ok: await jobs[job](args) });
    } catch (err) {
      parentPort.postMessage({ fail: String(err) });
    }
  });
}

// ---------- 재기 ----------

async function main() {
  const ADMIN = 'load-admin-key';
  const dev = await devServer(PORT);
  const threads = Array.from({ length: 2 }, () => new Worker(new URL(import.meta.url), { workerData }));
  const ask = (thread, job, args = {}) => new Promise((resolve, reject) => {
    thread.once('message', (m) => (m.fail ? reject(new Error(m.fail)) : resolve(m.ok)));
    thread.postMessage({ job, ...args });
  });
  const all = (job, args) => Promise.all(threads.map((t, i) => ask(t, job, args?.(i))));
  const usage = async () => (await fetch(`${dev.base}/api/admin/usage`, { headers: { 'x-admin-key': ADMIN } })).json();
  const pooled = async (count, width, fn) => {
    let next = 0;
    await Promise.all(Array.from({ length: width }, async () => { while (next < count) await fn(next++); }));
  };
  // 이 시험이 띄운 workerd 들의 CPU 시간(초)과 메모리(MB). 하나는 wrangler 의 중계용이고, 바쁜 쪽이 우리 서버다.
  const processes = () => {
    const pids = execFileSync('ps', ['-eo', 'pid,pgid,comm']).toString().trim().split('\n').slice(1).map((l) => l.trim().split(/\s+/))
      .filter(([, group, name]) => Number(group) === dev.group && name === 'workerd').map(([pid]) => pid);
    return pids.map((pid) => {
      const f = readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' ');
      return { pid, cpu: (Number(f[11]) + Number(f[12])) / 100, mb: Math.round((Number(f[21]) * 4096) / 1e6) };
    });
  };
  const sum = (list, key) => list.reduce((s, x) => s + x[key], 0);
  const merge = (list) => {
    const out = {};
    for (const o of list) for (const [k, v] of Object.entries(o)) out[k] = (out[k] || 0) + v;
    return out;
  };
  const total = (o) => Object.values(o).reduce((s, v) => s + v, 0);
  const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];

  try {
    await dev.start([`ADMIN_KEY:${ADMIN}`]);
    const only = process.env.LOAD_ONLY?.split(',').map(Number);
    const scenarios = SCENARIOS.filter((s) => !only || only.includes(s.n));
    const N = Math.max(...scenarios.map((s) => s.n)) + 10;

    const look = JSON.stringify(Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`part${String.fromCharCode(97 + i)}`, i % 3 ? i : '#a1b2c3'])));
    const image = new Uint8Array(25_000).map(() => Math.random() * 256);
    image.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const people = [];
    await pooled(N, 16, async (i) => {
      const body = new FormData();
      for (const [k, v] of Object.entries({ name: `사원${i}`, handle: `load_${i}`, dept: 'creative', gen: '5기', rank: 'staff', motto: '오늘도 무사히 퇴근하자', no: `SC-05-${i}`, look })) body.set(k, v);
      const res = await fetch(`${dev.base}/api/join`, { method: 'POST', body, headers: { 'cf-connecting-ip': `10.9.${i >> 8}.${i & 255}` } });
      const { token, profile, message } = await res.json();
      if (!token) throw new Error(`가입 실패: ${message}`);
      people[i] = { token, id: profile.id, pics: i % 5 < 3 };
      if (people[i].pics) {
        for (const s of Object.keys(SPRITES)) await fetch(`${dev.base}/api/sprite/${s}`, { method: 'PUT', body: image, headers: { authorization: `Bearer ${token}`, 'content-type': 'image/png' } });
      }
    });
    const ready = await usage();
    console.log(`${cpus().length}코어, 사원 ${N}명 가입(60%는 그림 14장). 쓴 행 ${ready.written}, 읽은 행 ${ready.read}, 저장소 ${(ready.stored / 1e6).toFixed(0)}MB\n`);

    const table = [];
    for (const { name, n, floors } of scenarios) {
      const bots = people.slice(0, n).map((p, i) => ({ token: p.token, f: FLOORS[i % floors], walker: i % 10 < 6 }));
      const u0 = await usage();
      const p0 = processes();
      const from = performance.now();
      await all('open', (i) => ({ list: bots.filter((_, k) => k % threads.length === i) }));
      const storm = (performance.now() - from) / 1000;
      const stormCpu = Math.max(...processes().map((p, i) => p.cpu - p0[i].cpu));
      const u1 = await usage();
      await all('act');
      await sleep(3000);

      await all('reset');
      const p1 = processes();
      const u2 = await usage();
      const at = performance.now();
      await sleep(SECONDS * 1000);
      const seconds = (performance.now() - at) / 1000;
      const stats = await all('stat');
      const p2 = processes();
      const u3 = await usage();

      // 다 모인 뒤에 한 명씩 더 들어온다.
      const { logins } = await ask(threads[0], 'open', { list: people.slice(N - 10).map((p) => ({ token: p.token, f: FLOORS[0] })) });
      await all('close');
      await sleep(1500);
      const left = (await usage()).online;

      const sent = merge(stats.map((s) => s.sent));
      const got = merge(stats.map((s) => s.got));
      const delay = [];
      let count = 0;
      const merged = stats[0].delay.map((v, i) => v + stats[1].delay[i]);
      const samples = merged.reduce((s, v) => s + v, 0);
      const goals = [0.5, 0.95, 0.99, 1].map((q) => samples * q);
      merged.forEach((v, ms) => {
        count += v;
        while (delay.length < 4 && v && count >= goals[delay.length]) delay.push(ms);
      });
      const cpu = p2.map((p, i) => ({ busy: ((p.cpu - p1[i].cpu) / seconds) * 100, mb: p.mb })).sort((a, b) => b.busy - a.busy);
      const waits = logins.map((l) => l.ms).sort((a, b) => a - b);
      const row = {
        상황: name,
        '클라→서버 msg/s': (total(sent) / seconds).toFixed(0),
        '1인당 보냄/s': (total(sent) / seconds / n).toFixed(2),
        '걷는 사람 move/s': (sent.move / seconds / (n * 0.6)).toFixed(2),
        '1인당 받음 msg/s': (total(got) / seconds / n).toFixed(1),
        '1인당 받음 묶음/s': (sum(stats, 'frames') / seconds / n).toFixed(1),
        '1인당 받음 KB/s': (sum(stats, 'bytes') / seconds / n / 1000).toFixed(1),
        '지연 p50/p95/p99/최대 ms': delay.join(' / '),
        '서버 CPU %': cpu[0].busy.toFixed(0),
        '중계 CPU %': cpu[1]?.busy.toFixed(0) ?? '-',
        '서버 메모리 MB': cpu[0].mb,
        '전원 접속 s (CPU s)': `${storm.toFixed(1)} (${stormCpu.toFixed(2)})`,
        '접속당 읽은/쓴 행': `${((u1.read - u0.read) / n).toFixed(1)} / ${((u1.written - u0.written) / n).toFixed(2)}`,
        '더 들어올 때 welcome ms p50/최대': `${quantile(waits, 0.5).toFixed(0)} / ${waits.at(-1).toFixed(0)}`,
        'welcome KB': (logins[0].bytes / 1000).toFixed(0),
        압축: logins[0].zip || '없음',
        '분당 읽은/쓴 행': `${(((u3.read - u2.read) / seconds) * 60).toFixed(0)} / ${(((u3.written - u2.written) / seconds) * 60).toFixed(0)}`,
        오류: JSON.stringify(merge(stats.map((s) => s.errors))),
        '끊김': sum(stats, 'closed'),
        '남은 접속': left,
        '시험기 지연 최대 ms': Math.max(...stats.map((s) => s.lag)).toFixed(0),
      };
      table.push(row);
      console.log(name);
      for (const [k, v] of Object.entries(row).slice(1)) console.log(`  ${k}: ${v}`);
      console.log(`  보낸 종류: ${JSON.stringify(sent)}\n  받은 종류: ${JSON.stringify(got)}\n`);
    }

    // 첫 방문: 서로의 그림 묶음 받기
    const owners = people.filter((p) => p.pics);
    const times = [];
    let bytes = 0;
    let bad = 0;
    const u0 = await usage();
    const p0 = processes();
    const from = performance.now();
    await pooled(3000, 60, async (i) => {
      const at = performance.now();
      const res = await fetch(`${dev.base}/api/pack/${owners[i % owners.length].id}?v=x`);
      const { byteLength } = await res.arrayBuffer();
      bytes += byteLength;
      if (!res.ok) bad += 1;
      times.push(performance.now() - at);
    });
    const took = (performance.now() - from) / 1000;
    times.sort((a, b) => a - b);
    const u1 = await usage();
    const p1 = processes();
    console.log(`그림 묶음 3000번(동시 60, 하나 ${(bytes / 3000 / 1000).toFixed(0)}KB): 초당 ${(3000 / took).toFixed(0)}번, p50 ${quantile(times, 0.5).toFixed(0)}ms p99 ${quantile(times, 0.99).toFixed(0)}ms, `
      + `한 번에 읽은 행 ${((u1.read - u0.read) / 3000).toFixed(1)}, 서버 CPU ${(Math.max(...p1.map((p, i) => p.cpu - p0[i].cpu)) / 3).toFixed(2)}ms, 메모리 ${Math.max(...p1.map((p) => p.mb))}MB, 실패 ${bad}`);
    const errors = dev.log.split('\n').filter((l) => /\[ERROR\]|Uncaught|exceeded/i.test(l));
    console.log(`서버 오류 기록 ${errors.length}줄${errors.length ? `\n${errors.slice(0, 5).join('\n')}` : ''}`);
    if (process.env.LOAD_JSON) console.log(JSON.stringify(table));
  } finally {
    await Promise.all(threads.map((t) => t.terminate()));
    await dev.close();
  }
}
