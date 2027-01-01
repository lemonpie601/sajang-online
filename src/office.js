import { DurableObject } from 'cloudflare:workers';
import {
  ALBUM, DEPTS, GENS, ITEM, USES, LEFTOVER, THINGS, THING_KINDS, DROPS, OFFER_MS, PAPERS, NO_RE, EMOTES, SPRITES, MOVES, POSES,
  LIMITS, HANDLE_RE, RANGES, NEAR, ALL_GAP, canEnter, itemOf, packKey, passProblem, readBag,
} from '../public/js/shared.js';
import { pack, unpack } from '../public/js/pack.js';
import { BOARDS, isBoard } from '../public/js/boardcore.js';
import { isTv } from '../public/js/tv/core.js';
import { BOARD_HANDLERS, BOARD_RATES, Boards } from './boards.js';
import { LIFT_HANDLERS, LIFT_RATES, Lifts } from './lifts.js';
import { Logins, loginKey } from './login.js';
import { POST_HANDLERS, POST_RATES, Posts } from './posts.js';
import { clean } from './text.js';
import { TEXT_HANDLERS, TEXT_RATES, Texts } from './texts.js';
import { PLAY_HANDLERS, PLAY_RATES, Play } from './play/index.js';
import { PIC_BYTES, Pics, isPid, side } from './pics.js';
import { TV_HANDLERS, TV_RATES, Tvs } from './tv.js';
import { READ_HANDLERS, READ_RATES, setRead } from './reads.js';
import { Records } from './records.js';

const MAX_PEOPLE = 500;
const MAX_SOCKETS = 600; // 인증 전 접속 포함
const TICK_MS = 120; // 움직임과 방송을 모아 보내는 간격
const TIDY_MS = 5000; // 메모리에 모은 것(위치, 화이트보드, 벽 화면, 문자, 쓰기 횟수)을 저장하는 간격. 갑자기 꺼지면 이만큼 잃을 수 있다
const BAG_MS = 30_000; // 주머니는 이만큼 모았다가 저장한다. 홀짝일 때마다 쓰면 하루 쓰기 한도를 먹는다
const BAGS_PER_DAY = 300; // 한 사람의 주머니를 하루에 저장하는 횟수. 넘으면 서버가 깨어 있는 동안만 기억한다
const PENDING_PER_IP = 10; // 같은 IP에서 인증을 안 마친 접속
const HELLO_MS = 10_000;
const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const JOIN_PER_HOUR = 20;
const ADMIN_FAILS_PER_MIN = 10;
const SPRITES_PER_MIN = 40;
const SHARES_PER_MIN = 20;
const PROFILES_PER_MIN = 30;
const HELLOS_PER_MIN = 20;
const LOGINS_PER_HOUR = 20; // 한 사원이 로그인하거나 비밀번호를 바꾸는 횟수
const SPRITES_PER_DAY = 400;
const RECORDS_PER_MIN = 30; // 근무일지와 명함첩을 올리거나 받는 횟수
const RECORDS_PER_DAY = 600;
const ALBUM_PER_MIN = 60; // 사진첩의 묶음을 올리거나 받는 횟수
const PHOTOS_PER_DAY = 300; // 한 사원이 하루에 사진첩에 올리는 사진
const DROPS_PER_DAY = 200;
const MESSAGES_PER_DAY = 150_000; // 한 사람이 무료 플랜의 하루 요청 수를 다 쓰지 못하게
const DROPS_PER_MIN = 20; // 저장소에 쓰는 일이라 다시 접속해도 이어서 센다
const REPORTS_PER_MIN = 10;
const FORM_BYTES = 16 * 1024;
const RECORD_BYTES = 3_200_000; // 한글은 한 글자에 3바이트라 records.js 의 글자 수보다 넉넉히
const STORAGE_MAX = 900_000_000; // 이보다 차면 그림을 더 받지 않는다(무료 플랜은 객체 하나에 1GB)
// 무료 플랜은 하루(UTC, 한국 시각 오전 9시에 바뀜) 10만 행까지 쓸 수 있고, 넘으면 서버가 아예 켜지지 않는다.
const WRITES_FUN = 50_000; // 이만큼 쓰면 화이트보드, 게시판, 기록, 문자, 내려놓기, 벽 화면의 사진과 글을 막는다
const WRITES_MAX = 70_000; // 이만큼 쓰면 가입, 프로필, 그림, 공유, 신고도 막는다
// 나머지 3만 행은 접속(알람)과 관리자 몫. 알람은 10초에 한 번까지라 저장까지 합쳐 하루 2만 6천 행을 넘지 않는다.
const REPORTS_TO_HIDE = 3;
// 트윗에 붙은 그림. 한 장이 180KB까지라 모두 합쳐 400MB를 넘지 않는다. 다 차면 사옥에서 가장 오래된 것부터 지운다
const SHARES_KEPT = 30;
const SHARES_ALL = 2200; // 220명이 열 장씩
const NOTES_KEPT = 100;
const NOTE_GAP = 30_000;
const WISHES_KEPT = 300; // 새해 다짐
const REACH = 300; // 물건을 내려놓고 집을 수 있는 거리(cm)
const CHEER_REACH = 400;
const SWITCHES = 40; // 한 층의 전등 스위치 수
const ALL_PER_10S = 40; // 전체 말하기는 사옥을 통틀어 10초에 이만큼까지
const SEATS = 300; // 의자 번호 범위
const CHEERS = ['toast', 'five'];
// 그림을 올릴 수 있는 자리 전부: 동작, 신분 서류, 물건
const SLOTS = { ...SPRITES, ...PAPERS, ...Object.fromEntries(THINGS.map((k) => [k, '물건'])) };
const RATES = {
  move: [12, 1000], pose: [4, 1000], chat: [5, 10_000], emote: [3, 1000],
  take: [12, 1000], cheer: [2, 1000], sw: [3, 1000], offer: [4, 5000], // offer 는 상대 화면에 창을 띄운다
  wishes: [3, 10_000], wish: [3, 5000],
  notes: [3, 10_000], // 저장된 것을 통째로 읽으므로 더 엄하게
  cam: [6, 5000],
  ...BOARD_RATES,
  ...LIFT_RATES,
  ...POST_RATES,
  ...TEXT_RATES,
  ...PLAY_RATES,
  ...TV_RATES,
  ...READ_RATES,
};
const RATE_DEFAULT = [5, 1000];
const FLOOD = [250, 5000]; // 종류와 상관없이 이만큼 쏟아지면 끊는다
const SHARE_TITLES = { pass: '출입증', log: '근무일지', photo: '사옥 사진' };

const ERRORS = {
  bad_request: [400, '요청을 확인해 주세요.'],
  pic_old: [404, '기간이 지난 사진이에요.'],
  pic_off: [403, '볼 수 없는 사진이에요.'],
  name: [400, '이름을 입력해 주세요.'],
  handle: [400, 'X 아이디는 영문, 숫자, 밑줄로 15자까지예요.'],
  handle_taken: [409, '이미 등록된 X 아이디예요.'],
  dept: [400, '부서를 골라 주세요.'],
  gen: [400, '기수를 골라 주세요.'],
  rank: [400, '직급을 골라 주세요.'],
  look: [400, '캐릭터 꾸미기 값을 확인해 주세요.'],
  no: [400, '사번은 SC-05-002처럼 적어 주세요.'],
  things: [400, '물건 이름과 종류를 확인해 주세요.'],
  code: [403, '입사 코드가 맞지 않아요.'],
  login: [401, '아이디나 비밀번호가 맞지 않아요.'],
  login_id: [400, '아이디는 영문 소문자, 숫자, 밑줄로 4~20자예요.'],
  login_pw: [400, '비밀번호를 다시 확인해 주세요.'],
  login_taken: [409, '이미 쓰는 아이디예요. 다른 아이디로 해 주세요.'],
  login_wait: [429, '여러 번 틀려서 잠시 막혔어요. 한 시간 뒤에 다시 해 주세요.'],
  login_busy: [503, '지금 로그인이 몰렸어요. 잠시 뒤에 다시 눌러 주세요.'],
  image: [400, 'PNG, JPG, WEBP 그림만 올릴 수 있어요.'],
  too_large: [413, '파일이 너무 커요.'],
  storage: [507, '지금은 그림을 더 받을 수 없어요.'],
  records_id: [403, '아이디를 만든 사원만 기록을 서버에 둘 수 있어요.'],
  records_old: [409, '다른 기기에서 바뀐 기록이 있어요.'],
  album_all: [507, '지금은 사진을 서버에 더 올릴 수 없어요.'],
  rate: [429, '잠시 후 다시 시도해 주세요.'],
  budget: [429, '오늘은 더 저장할 수 없어요. 오전 9시가 지나면 다시 돼요.'],
  auth: [401, '사원증을 다시 확인해 주세요.'],
  banned: [403, '이용이 제한된 계정이에요.'],
  not_found: [404, '찾을 수 없어요.'],
  admin_off: [503, '관리자 기능이 꺼져 있어요.'],
  admin_key: [401, '관리자 키가 맞지 않아요.'],
  origin: [403, '허용되지 않은 접속이에요.'],
  full: [503, '지금은 사옥이 가득 찼어요.'],
  server: [500, '잠시 문제가 생겼어요.'],
};

class Fail extends Error {
  constructor(code, text) {
    super(code);
    this.code = code;
    this.text = text; // 정해진 문장 대신 보일 것
  }
}

const BASE_HEADERS = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin' };

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { ...BASE_HEADERS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

const failJson = (code, text) => {
  const [status, message] = ERRORS[code] || ERRORS.server;
  return json({ error: code, message: text || message }, status);
};

const imageResponse = (buf, mime, cache) => new Response(buf, {
  headers: {
    ...BASE_HEADERS,
    'content-type': mime,
    'content-security-policy': "default-src 'none'",
    'cache-control': cache,
  },
});

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
const sha256Hex = async (text) => hex(await sha256(text));

async function sameSecret(a, b) {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  return crypto.subtle.timingSafeEqual(x, y);
}

const newToken = async () => {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  return { token, hash: await sha256Hex(token) };
};

const ID_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';
const randomId = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => ID_CHARS[b % 36]).join('');

const PASS_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789'; // 헷갈리는 글자(i l o 0 1)를 뺀 31자
const randomPass = (n) => [...crypto.getRandomValues(new Uint32Array(n))].map((b) => PASS_CHARS[b % PASS_CHARS.length]).join('');

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const clampInt = (v, max, min = 0) => Math.min(max, Math.max(min, Math.round(v)));
const coord = (v) => (Number.isFinite(v) ? clampInt(v, 8000) : null);
const height = (v) => (Number.isFinite(v) ? clampInt(v, 800, -400) : 0);
const heading = (v) => (Number.isFinite(v) ? ((Math.round(v) % 360) + 360) % 360 : null);
// ['hi'] 같은 값이 문자열로 바뀌어 통과하지 않게 자료형까지 본다.
const isKey = (table, key) => typeof key === 'string' && Object.hasOwn(table, key);

// IPv6는 한 사람이 /64 대역을 통째로 쓰므로 앞 네 마디까지만 본다.
function ipKey(ip) {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head, tail] = ip.split('::');
  const left = head.split(':');
  if (tail === undefined) return left.slice(0, 4).join(':');
  const right = tail ? tail.split(':') : [];
  return [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right].slice(0, 4).join(':');
}

function sniff(bytes) {
  const at = (offset, sig) => sig.every((b, i) => bytes[offset + i] === b);
  if (at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (at(0, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50])) return 'image/webp';
  return null;
}

// Content-Length 를 믿지 않고 읽으면서 크기를 제한한다.
async function readBody(request, max) {
  if (Number(request.headers.get('content-length')) > max) throw new Fail('too_large');
  const chunks = [];
  let size = 0;
  if (request.body) {
    for await (const chunk of request.body) {
      size += chunk.byteLength;
      if (size > max) throw new Fail('too_large');
      chunks.push(chunk);
    }
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function readForm(request, max = FORM_BYTES) {
  const body = await readBody(request, max);
  try {
    return await new Response(body, { headers: { 'content-type': request.headers.get('content-type') || '' } }).formData();
  } catch {
    throw new Fail('bad_request');
  }
}

// 폼에 든 사진 한 장. 화면이 새로 그려 보낸 JPEG 만 받는다
async function readPic(form) {
  const file = form.get('img');
  const [w, h] = [side(form.get('w')), side(form.get('h'))];
  const img = file instanceof Blob ? new Uint8Array(await file.arrayBuffer()) : null;
  if (!img || !w || !h || sniff(img) !== 'image/jpeg') throw new Fail('image');
  if (img.byteLength > PIC_BYTES) throw new Fail('too_large');
  return { img, w, h };
}

async function readJson(request, max = 4096) {
  const body = await readBody(request, max);
  try {
    const data = JSON.parse(new TextDecoder().decode(body));
    if (data && typeof data === 'object') return data;
  } catch { /* 아래에서 처리 */ }
  throw new Fail('bad_request');
}

// 기본 캐릭터 꾸미기 값. 평평한 객체만 받아 다시 만든 JSON 문자열을 돌려준다.
function parseLook(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Fail('look');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Fail('look');
  const entries = Object.entries(data);
  const ok = entries.length <= 25 && entries.every(([k, v]) => /^[a-zA-Z]{1,12}$/.test(k)
    && (k === 'dir' ? /^[lfr-]{1,24}$/.test(v) : typeof v === 'string' ? /^#[0-9a-fA-F]{6}$/.test(v) : Number.isInteger(v) && v >= 0 && v <= 99));
  if (!ok) throw new Fail('look');
  return JSON.stringify(data);
}

// 올린 물건 설명. 모르는 자리나 종류가 있으면 거부하고 {자리: {n, k}} JSON 문자열을 돌려준다.
function parseThings(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Fail('things');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Fail('things');
  const out = {};
  for (const [slot, v] of Object.entries(data)) {
    if (!THINGS.includes(slot) || typeof v?.n !== 'string' || !isKey(THING_KINDS, v.k)) throw new Fail('things');
    out[slot] = { n: clean(v.n, LIMITS.thing) || THING_NAME, k: v.k };
  }
  return JSON.stringify(out);
}

const THING_NAME = '물건'; // 이름을 안 적은 물건
const isShotAt = (v) => Number.isSafeInteger(v) && v > 1_600_000_000_000 && v < 4_000_000_000_000; // 사진을 찍은 시각(ms)
const near = (a, b, max) => Math.hypot(a.x - b.x, a.y - b.y) <= max && Math.abs(a.z - b.z) <= max;

const PROFILE_COLS = 'id, name, handle, dept, gen, rank, motto, no, look, things, sp, hidden, banned';

const toProfile = (u) => ({
  id: u.id,
  name: u.name,
  handle: u.handle,
  dept: u.dept,
  gen: u.gen,
  rank: u.rank,
  motto: u.motto,
  no: u.no,
  look: JSON.parse(u.look),
  things: u.hidden || u.banned ? {} : JSON.parse(u.things),
  sp: u.hidden || u.banned ? {} : JSON.parse(u.sp),
});

const toDrop = (d) => ({ id: d.id, f: d.f, x: d.x, y: d.y, z: d.z, h: d.h, i: JSON.parse(d.i), u: d.u, by: d.by_id, at: d.at });
// 주머니(아래 setHand 의 설명). 든 것까지 합친 모양 {l: [[i, u] 또는 null, 네 칸], n}
const bagOf = (a) => ({ l: a.g.map((e, k) => (k === a.n ? [a.i, a.u] : e)), n: a.n });
const bagText = (a) => (a.i || a.g.some(Boolean) ? JSON.stringify(bagOf(a)) : '');
const freeSlot = (a) => a.g.findIndex((e, k) => !e && k !== a.n);
// 든 것을 제 칸에 넣는다. 바로 뒤에 setHand 로 손을 정해야 한다.
function stow(a) {
  if (a.n >= 0) a.g[a.n] = [a.i, a.u];
  a.n = -1;
}
const today = () => Math.floor(Date.now() / DAY); // 무료 플랜 한도와 같은 UTC 날짜

const place = (a) => ({ f: a.f, x: a.x, y: a.y, z: a.z, h: a.h, a: a.p, ...(a.s == null ? {} : { s: a.s }), ...(a.d ? { d: a.d } : {}), ...(a.r ? { r: a.r } : {}), ...(a.lc == null ? {} : { lc: a.lc }) });

function parseFields(form, current) {
  const get = (key) => {
    const v = form.get(key);
    return typeof v === 'string' ? v : null;
  };
  const pick = (key, max) => (get(key) === null && current ? current[key] : clean(get(key) ?? '', max));
  const name = pick('name', LIMITS.name);
  if (!name) throw new Fail('name');
  const handle = get('handle') === null && current ? current.handle : clean(get('handle') ?? '', 40).replace(/^@/, '');
  if (handle && !HANDLE_RE.test(handle)) throw new Fail('handle');
  const dept = get('dept') ?? current?.dept;
  if (!Object.hasOwn(DEPTS, dept)) throw new Fail('dept');
  const gen = get('gen') ?? current?.gen;
  if (!GENS.includes(gen)) throw new Fail('gen');
  const rank = get('rank') ?? current?.rank;
  if (rank !== 'staff' && rank !== 'trainee') throw new Fail('rank');
  const look = get('look') === null ? current?.look ?? '{}' : parseLook(get('look'));
  const things = get('things') === null ? current?.things ?? '{}' : parseThings(get('things'));
  const no = get('no') === null && current ? current.no : clean(get('no') ?? '', 40).toUpperCase();
  if (no && (no.length > LIMITS.no || !NO_RE.test(no))) throw new Fail('no');
  return { name, handle, dept, gen, rank, motto: pick('motto', LIMITS.motto), no, look, things };
}

export class Office extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.hits = new Map(); // 분당 횟수 제한. 메모리에만 둔다.
    this.floods = new WeakMap();
    this.off = new Map(); // 층마다 꺼진 전등 스위치 번호. 잠들면 모두 켜진 것으로 돌아간다.
    this.states = new WeakMap(); // 접속 상태(attachment)의 사본. 방송마다 전원 것을 다시 풀지 않으려고 둔다.
    this.rates = new WeakMap(); // 접속마다 메시지 종류별 횟수
    this.online = new Map(); // 인증을 마친 접속 {id: {ws, a}}
    this.dirty = new Set(); // 위치가 바뀌었지만 attachment 에 아직 안 적은 접속
    this.moves = new Map(); // 곧 보낼 움직임 {층: {id: [id, x, y, z, h, a]}}
    this.outbox = new Map(); // 묶음을 받는 접속(hello 의 b)에 곧 보낼 메시지들 {ws: [JSON]}
    this.pockets = new Map(); // 나간 사람의 주머니 {id: JSON}. 저장하고 나면 지운다
    this.bagDirty = new Map(); // 주머니를 아직 저장하지 않은 사람 {id: 바뀐 때}
    this.profiles = new Map(); // 남에게 보이는 프로필. publishProfile 과 deleteUser 가 맞춘다.
    this.packs = new Map(); // 그림 묶음의 머리 {id: {v, head, size}}
    // 처음 쓸 때 저장소에서 읽는 것들. null 이면 아직 안 읽었다.
    this.drops = null; // {번호: 저장된 행}
    this.notes = null;
    this.wishes = null;
    this.boards = new Boards(this);
    this.posts = new Posts(this);
    this.texts = new Texts(this, clean);
    this.pics = new Pics(this);
    this.play = new Play(this);
    this.lifts = new Lifts(this);
    this.tvs = new Tvs(this);
    this.logins = new Logins(this, WRITES_MAX);
    this.records = new Records(this);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.spent = { day: today(), w: 0, r: 0 };
    this.unsaved = 0; // spent 를 저장한 뒤로 늘어난 쓰기 횟수
    this.migrate();
    const spent = JSON.parse(this.row("SELECT v FROM meta WHERE k = 'spent'")?.v || 'null');
    if (spent?.day === this.spent.day) for (const k of ['w', 'r']) this.spent[k] += spent[k];
    for (const ws of ctx.getWebSockets()) {
      const a = this.state(ws);
      if (a?.id && !a.dead && ws.readyState === 1) this.online.set(a.id, { ws, a });
    }
    this.lifts.wake();
  }

  migrate() {
    for (const statement of [
      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, handle TEXT NOT NULL, handle_key TEXT UNIQUE,
        dept TEXT NOT NULL, gen TEXT NOT NULL, rank TEXT NOT NULL, motto TEXT NOT NULL,
        look TEXT NOT NULL, sp TEXT NOT NULL DEFAULT '{}',
        hidden INTEGER NOT NULL DEFAULT 0, banned INTEGER NOT NULL DEFAULT 0,
        token_hash TEXT NOT NULL UNIQUE, created INTEGER NOT NULL)`,
      // img 가 NULL 이면 지운 그림. 다시 올려도 ver 가 이어지도록 행은 남긴다.
      // 보이는 그림 목록은 users.sp 에 {상태: 버전} 으로 적어 두고 프로필은 그것만 읽는다(refreshSprites).
      `CREATE TABLE IF NOT EXISTS sprites (
        user_id TEXT NOT NULL, state TEXT NOT NULL, ver INTEGER NOT NULL, mime TEXT, img BLOB,
        PRIMARY KEY (user_id, state))`,
      `CREATE TABLE IF NOT EXISTS reports (
        target TEXT NOT NULL, reporter TEXT NOT NULL, reason TEXT NOT NULL, at INTEGER NOT NULL,
        PRIMARY KEY (target, reporter))`,
      'CREATE TABLE IF NOT EXISTS bans (handle_key TEXT PRIMARY KEY, at INTEGER NOT NULL)',
      `CREATE TABLE IF NOT EXISTS shares (
        sid TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, mime TEXT NOT NULL,
        img BLOB NOT NULL, at INTEGER NOT NULL)`,
      'CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, m TEXT NOT NULL, at INTEGER NOT NULL)',
      'CREATE TABLE IF NOT EXISTS wishes (user_id TEXT PRIMARY KEY, m TEXT NOT NULL, at INTEGER NOT NULL)', // 새해 다짐. 한 사람에 하나
      'CREATE TABLE IF NOT EXISTS tries (h TEXT NOT NULL, at INTEGER NOT NULL)',
      'CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)',
      // 내려놓은 물건. i 는 든 물건 값(JSON), owner 는 올린 물건 그림의 주인. 번호를 다시 쓰지 않아야 늦은 pick 이 다른 물건을 집지 않는다.
      `CREATE TABLE IF NOT EXISTS drops (
        id INTEGER PRIMARY KEY AUTOINCREMENT, f TEXT NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL,
        z INTEGER NOT NULL, h INTEGER NOT NULL, i TEXT NOT NULL, u INTEGER NOT NULL, by_id TEXT NOT NULL,
        owner TEXT, at INTEGER NOT NULL)`,
    ]) this.rows(statement);
    // 나중에 생긴 열. 먼저 만들어진 저장소에도 붙인다.
    for (const [table, column, type] of [
      ['users', 'no', "TEXT NOT NULL DEFAULT ''"],
      ['users', 'things', "TEXT NOT NULL DEFAULT '{}'"],
      ['reports', 'ip', "TEXT NOT NULL DEFAULT ''"],
      ['users', 'bag', "TEXT NOT NULL DEFAULT ''"], // 주머니 {l, n}. 본인에게만 보인다
    ]) {
      if (!this.row('SELECT 1 AS x FROM pragma_table_info(?) WHERE name = ?', table, column)) {
        this.rows(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
      }
    }
    this.rows('DROP TABLE IF EXISTS ducks'); // 없앤 기능의 표
    // 예전에는 획 하나가 한 행이었다. board 표를 거쳐 boards 로 간다.
    if (this.row("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'strokes'")) {
      const list = this.rows('SELECT c, w, p FROM strokes ORDER BY seq').map((s) => ({ c: s.c, w: s.w, p: JSON.parse(s.p) }));
      this.rows('CREATE TABLE IF NOT EXISTS board (id INTEGER PRIMARY KEY, n INTEGER NOT NULL, p TEXT NOT NULL)');
      if (list.length) this.rows('INSERT INTO board (n, p) VALUES (?, ?)', list.length, JSON.stringify(list));
      this.rows('DROP TABLE strokes');
    }
    this.boards.migrate();
    this.posts.migrate();
    this.texts.migrate();
    this.pics.migrate();
    this.play.migrate();
    this.tvs.migrate();
    this.logins.migrate();
    this.records.migrate();
  }

  // SQL 은 모두 여기를 지난다. 읽고 쓴 행 수를 세어 하루 한도를 지킨다.
  rows(query, ...args) {
    const cursor = this.sql.exec(query, ...args);
    const list = cursor.toArray();
    this.count(cursor.rowsWritten, cursor.rowsRead);
    return list;
  }

  count(written, read = 0) {
    const day = today();
    if (this.spent.day !== day) this.spent = { day, w: 0, r: 0 };
    this.spent.w += written;
    this.spent.r += read;
    if (!written) return;
    this.unsaved += written;
    this.tidyLater();
  }

  // 하루 쓰기 한도에 가까우면 거절한다.
  checkWrites() {
    if (this.writesLeft(WRITES_MAX) <= 0) throw new Fail('budget');
  }

  writesLeft(max) {
    return this.spent.day === today() ? max - this.spent.w : max;
  }

  // 놀이용 저장(화이트보드, 게시판, 기록, 문자, 내려놓기, 벽 화면)을 해도 되는지. 안 되면 10초에 한 번만 알린다. ws 가 없으면 묻기만 한다.
  canSave(ws, a) {
    if (this.writesLeft(WRITES_FUN) > 0) return true;
    if (ws && !this.tooMany(`budget:${a.id}`, 1, 10_000)) this.send(ws, { t: 'error', code: 'budget', message: ERRORS.budget[1] });
    return false;
  }

  // 모아 둔 것이 있는 동안에만 타이머를 둔다. 타이머가 있으면 서버가 잠들지 않으므로 잃는 것이 없다.
  tidyLater() {
    this.tidyTimer ??= setTimeout(() => {
      this.tidyTimer = null;
      this.tidy();
    }, TIDY_MS);
  }

  tidy() {
    this.lifts.keep();
    for (const ws of [...this.dirty]) this.save(ws, this.state(ws));
    this.boards.save();
    this.texts.save();
    this.tvs.save();
    if (this.bagDirty.size) {
      if (Date.now() - Math.min(...this.bagDirty.values()) >= BAG_MS) this.saveBags();
      else this.tidyLater();
    }
    if (!this.unsaved) return;
    this.spent.w += 2; // 아래의 쓰기 자신
    this.unsaved = 0;
    this.sql.exec("INSERT OR REPLACE INTO meta (k, v) VALUES ('spent', ?)", JSON.stringify(this.spent));
  }

  row(query, ...args) {
    return this.rows(query, ...args)[0] || null;
  }

  userById(id) {
    return this.row(`SELECT ${PROFILE_COLS} FROM users WHERE id = ?`, id);
  }

  // 남에게 보이는 프로필들 {id: 프로필}. 없는 사람은 빠진다.
  profilesOf(ids) {
    let missing = ids.filter((id) => !this.profiles.has(id));
    if (missing.length) {
      if (this.profiles.size > 3000) {
        this.profiles.clear();
        missing = ids;
      }
      for (const u of this.rows(`SELECT ${PROFILE_COLS} FROM users WHERE id IN (SELECT value FROM json_each(?))`, JSON.stringify(missing))) {
        this.profiles.set(u.id, toProfile(u));
      }
    }
    return this.profiles;
  }

  profile(id) {
    return this.profilesOf([id]).get(id) || null;
  }

  // ---------- HTTP ----------

  async fetch(request) {
    try {
      return await this.route(request);
    } catch (err) {
      if (err instanceof Fail) return failJson(err.code, err.text);
      console.error(err);
      return failJson('server');
    }
  }

  async route(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    // 공유 카드를 읽는 봇은 HEAD로 먼저 묻기도 한다. 본문은 런타임이 떼어 낸다
    const method = request.method === 'HEAD' && /^\/(s|api\/share)\//.test(path) ? 'GET' : request.method;
    let m;

    if (path === '/ws') return this.upgrade(request, url);
    if (path === '/api/config' && method === 'GET') {
      // now: 모두의 시계를 맞춘다. tube: 유튜브 검색이 되나(열쇠가 있나). login: 아이디와 비밀번호를 쓸 수 있나. records: 기록이 기기를 따라가나
      const records = await this.records.able();
      return json({ needCode: Boolean(this.env.STAFF_CODE), online: this.online.size, now: Date.now(), tube: Boolean(this.env.YOUTUBE_KEY), login: this.logins.able(), records });
    }
    if (path === '/api/join' && method === 'POST') return this.join(request);
    if (path === '/api/me') {
      const me = await this.auth(request);
      if (method === 'GET') {
        const login = this.logins.of(me.id);
        return json({ profile: toProfile(me), login, ...(login ? { rec: this.records.versions(me.id) } : {}) });
      }
      if (method === 'PUT') return this.updateMe(request, me);
      if (method === 'DELETE') {
        this.deleteUser(me.id, '퇴사 처리되었어요.');
        return json({ ok: true });
      }
    }
    if (path === '/api/login') {
      if (method === 'POST') return this.signIn(request);
      if (method === 'PUT') return this.setLogin(request, await this.auth(request));
      if (method === 'DELETE') {
        this.logins.close((await this.auth(request)).by);
        return json({ ok: true });
      }
    }
    if (path === '/api/login/others' && method === 'POST') return this.signOutOthers(await this.auth(request));
    if (path === '/api/records' || path === '/api/album' || path.startsWith('/api/album/')) return this.keepsakes(request, path, method, url);
    if ((m = path.match(/^\/api\/sprite\/([a-z0-9]{1,20})$/))) {
      if (method === 'PUT') return this.putSprite(request, m[1], await this.auth(request));
      if (method === 'DELETE') return this.deleteSprite(m[1], await this.auth(request));
    }
    if ((m = path.match(/^\/api\/sprite\/([a-z0-9]{10})\/([a-z0-9]{1,20})$/)) && method === 'GET') {
      return this.sprite(m[1], m[2], url);
    }
    if ((m = path.match(/^\/api\/pack\/([a-z0-9]{10})$/)) && method === 'GET') return this.pack(m[1], url);
    if (path === '/api/report' && method === 'POST') return this.report(request, await this.auth(request));
    if (path === '/api/share' && method === 'POST') return this.share(request, url, await this.auth(request));
    if ((m = path.match(/^\/api\/share\/([a-z0-9]{12})\.jpg$/)) && method === 'GET') {
      const s = this.shareRow(m[1], 's.img, s.mime');
      if (!s) throw new Fail('not_found');
      return imageResponse(s.img, s.mime, 'public, max-age=3600');
    }
    if (path === '/api/pic' && method === 'POST') return this.sendPic(request, await this.auth(request));
    if ((m = path.match(/^\/api\/pic\/([a-z0-9]{16})$/)) && method === 'GET') {
      const img = this.pics.get(m[1], (await this.auth(request)).id);
      if (typeof img === 'string') throw new Fail(img);
      return imageResponse(img, 'image/jpeg', 'private, max-age=600'); // 가려지거나 지워진 사진이 기기에 오래 남지 않게
    }
    if (/^\/api\/(tv|tube)(\/|$)/.test(path)) return this.tv(request, path, method, url);
    if ((m = path.match(/^\/s\/([a-z0-9]{12})$/)) && method === 'GET') return this.sharePage(m[1], url);
    if (path.startsWith('/api/admin/')) return this.admin(request, path, url);
    throw new Fail('not_found');
  }

  async auth(request) {
    const m = (request.headers.get('authorization') || '').match(/^Bearer ([0-9a-f]{64})$/);
    if (!m) throw new Fail('auth');
    const by = await sha256Hex(m[1]);
    const user = this.logins.userOf(by, PROFILE_COLS);
    if (!user) throw new Fail('auth');
    if (user.banned) throw new Fail('banned');
    return { ...user, by }; // by: 어느 기기의 토큰으로 왔나(해시)
  }

  // 1분(span)에 max 번을 넘으면 true. 잠들면 초기화되지만 남용을 막는 데는 충분하다.
  tooMany(key, max, span = MINUTE) {
    const now = Date.now();
    if (this.hits.size > 5000 && now - (this.swept || 0) >= MINUTE) {
      this.swept = now;
      for (const [k, v] of this.hits) if (now - v.since >= v.span) this.hits.delete(k);
    }
    let hit = this.hits.get(key);
    if (!hit || now - hit.since >= span) this.hits.set(key, hit = { since: now, n: 0, span });
    hit.n += 1;
    return hit.n > max;
  }

  full() {
    return this.sql.databaseSize > STORAGE_MAX;
  }

  checkStorage() {
    if (this.full()) throw new Fail('storage');
  }

  // IP 원문은 저장하지 않는다. 소금을 섞은 해시만 가입 시도에 1시간, 신고에 신고가 지워질 때까지 보관한다.
  async ipHash(request) {
    let salt = this.row("SELECT v FROM meta WHERE k = 'salt'")?.v;
    if (!salt) {
      this.rows("INSERT OR IGNORE INTO meta (k, v) VALUES ('salt', ?)", randomId(24));
      salt = this.row("SELECT v FROM meta WHERE k = 'salt'").v;
    }
    return sha256Hex(`${salt}:${ipKey(request.headers.get('cf-connecting-ip') || 'local')}`);
  }

  checkTries(h) {
    this.rows('DELETE FROM tries WHERE at < ?', Date.now() - HOUR);
    if (this.row('SELECT COUNT(*) AS n FROM tries WHERE h = ?', h).n >= JOIN_PER_HOUR) throw new Fail('rate');
  }

  async recordTry(h) {
    this.rows('INSERT INTO tries (h, at) VALUES (?, ?)', h, Date.now());
    await this.wakeAt(Date.now() + HOUR + 1000);
  }

  async checkCode(code, h) {
    if (!this.env.STAFF_CODE) return;
    const ok = typeof code === 'string' && await sameSecret(code.trim(), this.env.STAFF_CODE);
    this.checkTries(h); // 한꺼번에 보낸 시도도 답을 주기 직전에 다시 센다.
    if (ok) return;
    await this.recordTry(h);
    throw new Fail('code');
  }

  checkHandle(handle, selfId = '') {
    if (!handle) return null;
    const key = handle.toLowerCase();
    if (this.row('SELECT 1 AS x FROM bans WHERE handle_key = ?', key)) throw new Fail('banned');
    if (this.row('SELECT 1 AS x FROM users WHERE handle_key = ? AND id <> ?', key, selfId)) throw new Fail('handle_taken');
    return key;
  }

  async join(request) {
    this.checkWrites();
    const h = await this.ipHash(request);
    this.checkTries(h);
    const form = await readForm(request);
    const f = parseFields(form, null);
    const own = form.get('lid') || form.get('lpw') ? { key: loginKey(form.get('lid')), pw: form.get('lpw') } : null; // 아이디는 입사할 때 같이 만들어도 된다
    if (own) {
      if (this.tooMany(`lid:${h}`, JOIN_PER_HOUR * 2, HOUR)) throw new Fail('rate'); // 어떤 아이디가 있는지 훑지 못하게
      this.checkLogin(own.key, own.pw);
    }
    if (f.rank === 'staff') await this.checkCode(form.get('code'), h);
    const { token, hash: tokenHash } = await newToken();
    // 여기부터는 await 없이 확인하고 저장한다.
    this.checkTries(h);
    const key = this.checkHandle(f.handle);
    if (own) this.checkLogin(own.key, own.pw, true);
    const id = randomId(10);
    this.rows(
      `INSERT INTO users (id, name, handle, handle_key, dept, gen, rank, motto, no, look, things, token_hash, created)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, f.name, f.handle, key, f.dept, f.gen, f.rank, f.motto, f.no, f.look, f.things, tokenHash, Date.now(),
    );
    if (own) this.logins.set(id, own.key, own.pw);
    await this.recordTry(h);
    return json({ token, profile: toProfile(this.userById(id)), login: own?.key || '' });
  }

  // ---------- 아이디와 비밀번호 ----------

  // last: 바로 저장할 참인가. 그때는 비밀번호를 갈 차례까지 본다
  checkLogin(key, pw, last = false) {
    if (!key) throw new Fail('login_id');
    const bad = passProblem(pw, key);
    if (bad) throw new Fail('login_pw', bad);
    if (this.logins.taken(key)) throw new Fail('login_taken');
    if (last && this.logins.busy()) throw new Fail('login_busy');
  }

  async signIn(request) {
    const ip = await this.ipHash(request);
    const { id, pw } = await readJson(request);
    const key = loginKey(id);
    if (!key || typeof pw !== 'string' || !pw || pw.length > 200) throw new Fail('login');
    const who = await sha256Hex(`login:${key}`);
    const { token, hash } = await newToken();
    // 여기부터 await 가 없어야 한꺼번에 보낸 시도도 빠짐없이 세어진다.
    const no = this.logins.refusal(ip, who);
    if (no) throw new Fail(no);
    const found = this.logins.match(key, pw);
    if (!found) {
      this.logins.miss(ip, who);
      throw new Fail('login');
    }
    const user = this.stillHere(found);
    if (this.tooMany(`logins:${found}`, LOGINS_PER_HOUR, HOUR)) throw new Fail('rate');
    this.logins.open(found, hash);
    return json({ token, profile: toProfile(user), login: key });
  }

  // 아이디 만들기, 또는 비밀번호 바꾸기. 로그인해 있는 기기라면 지금 비밀번호를 몰라도 새로 정할 수 있다(잊었을 때 쓰는 길이다).
  // 바꾸면 이 기기만 남고 나머지는 모두 나가진다
  async setLogin(request, me) {
    if (this.tooMany(`setlogin:${me.id}`, LOGINS_PER_HOUR, HOUR)) throw new Fail('rate');
    this.checkWrites();
    const { id, pw } = await readJson(request);
    const next = await newToken();
    this.stillHere(me.id);
    const had = this.logins.of(me.id);
    const who = had && await sha256Hex(`login:${had}`);
    if (!had) {
      const key = loginKey(id);
      this.checkLogin(key, pw, true);
      this.logins.set(me.id, key, pw);
      return json({ login: key });
    }
    const bad = passProblem(pw, had);
    if (bad) throw new Fail('login_pw', bad);
    if (this.logins.busy()) throw new Fail('login_busy');
    this.stillIn(me);
    this.logins.set(me.id, had, pw);
    this.logins.forgive(who);
    this.keepOnly(me, next.hash);
    return json({ login: had, token: next.token });
  }

  // 다른 기기 모두 로그아웃. 이 기기에는 새 토큰을 준다
  async signOutOthers(me) {
    if (this.tooMany(`setlogin:${me.id}`, LOGINS_PER_HOUR, HOUR)) throw new Fail('rate');
    this.checkWrites();
    const next = await newToken();
    this.stillIn(me);
    if (!this.logins.of(me.id)) throw new Fail('bad_request'); // 아이디가 없으면 이 답을 못 받았을 때 돌아올 길이 없다
    this.keepOnly(me, next.hash);
    return json({ token: next.token });
  }

  // 기다리는 사이에 다른 기기가 이 기기를 내보냈을 수 있다
  stillIn(me) {
    this.stillHere(me.id);
    if (!this.logins.userOf(me.by, 'id')) throw new Fail('auth');
  }

  keepOnly(me, hash) {
    this.logins.only(me.id, hash);
    const on = this.online.get(me.id);
    if (!on) return;
    if (on.a.k !== me.by.slice(0, 16)) this.disconnect(me.id, '다른 기기에서 로그아웃했어요.');
    else this.save(on.ws, Object.assign(on.a, { k: hash.slice(0, 16) }));
  }

  // ---------- 로그인한 기기를 따라다니는 기록 (records.js) ----------

  // 근무일지와 명함첩은 /api/records, 사진첩은 /api/album. 아이디가 있는 사원의 것만, 본인에게만
  async keepsakes(request, path, method, url) {
    const me = await this.auth(request);
    if (!this.logins.of(me.id)) throw new Fail('records_id');
    const post = (body) => {
      this.stillIn(me); // 읽는 사이에 로그아웃됐을 수 있다
      if (!this.canSave()) throw new Fail('budget');
      return body;
    };
    if (path === '/api/records') {
      if (this.tooMany(`rec:${me.id}`, RECORDS_PER_MIN)) throw new Fail('rate');
      if (method === 'GET') return json(this.records.get(me.id, url.searchParams.get('v')));
      if (method !== 'PUT') throw new Fail('not_found');
      const body = post(await readJson(request, RECORD_BYTES));
      if (this.tooMany(`recs:${me.id}`, RECORDS_PER_DAY, DAY)) throw new Fail('rate');
      this.checkStorage();
      const r = this.records.put(me.id, body);
      if (typeof r === 'string') throw new Fail(r);
      this.tellRecords(request, me);
      return json(r);
    }
    if (this.tooMany(`album:${me.id}`, ALBUM_PER_MIN)) throw new Fail('rate');
    if (path === '/api/album' && method === 'GET') return json({ ...await this.records.index(me.id, url.searchParams.get('v')), max: ALBUM.max });
    if (path === '/api/album' && method === 'POST') {
      const body = await readBody(request, ALBUM.batch * (ALBUM.bytes + 300));
      const items = this.photoItems(unpack(body));
      post();
      if (items.filter(() => this.tooMany(`photo:${me.id}`, PHOTOS_PER_DAY, DAY)).length) throw new Fail('rate');
      if (!this.records.room(body.byteLength)) throw new Fail('album_all');
      const r = await this.records.add(me.id, items);
      this.tellRecords(request, me);
      return json(r);
    }
    if (path === '/api/album/drop' && method === 'POST') {
      const { at } = post(await readJson(request));
      if (!Array.isArray(at) || !at.length || at.length > ALBUM.drop || !at.every(isShotAt)) throw new Fail('bad_request');
      const r = await this.records.drop(me.id, at);
      this.tellRecords(request, me);
      return json(r);
    }
    if (path === '/api/album/photos' && method === 'GET') {
      const at = (url.searchParams.get('at') || '').split(',').map(Number);
      if (at.length > ALBUM.batch || !at.every(isShotAt)) throw new Fail('bad_request');
      return new Response(pack(await this.records.photos(me.id, at)), { headers: { ...BASE_HEADERS, 'content-type': 'application/octet-stream', 'cache-control': 'no-store' } });
    }
    throw new Fail('not_found');
  }

  // 올린 묶음을 확인한다. 화면이 그려서 만든 JPEG 만 받는다
  photoItems(list) {
    if (!list?.length || list.length > ALBUM.batch) throw new Fail('bad_request');
    return list.map(({ at, f, r, w, h, img }) => {
      if (!isShotAt(at) || !side(w) || !side(h)) throw new Fail('bad_request');
      if (sniff(img) !== 'image/jpeg') throw new Fail('image');
      if (img.byteLength > ALBUM.bytes) throw new Fail('too_large');
      return { at, f: clean(f, 8), r: clean(r, 30), w, h, img };
    });
  }

  // 접속해 있는 창에 새 기록이 생겼다고 알린다. by 는 올린 창이 스스로 붙인 이름표로, 제가 올린 것이면 화면이 흘려듣는다.
  // 이어 하기 코드로 들어온 기기끼리는 토큰이 같아서 토큰으로는 가릴 수 없다
  tellRecords(request, me) {
    const on = this.online.get(me.id);
    const by = (request.headers.get('x-from') || '').slice(0, 20);
    if (on) this.send(on.ws, { t: 'rec', v: this.records.versions(me.id), by });
  }

  async updateMe(request, me) {
    if (this.tooMany(`me:${me.id}`, PROFILES_PER_MIN)) throw new Fail('rate');
    this.checkWrites();
    const form = await readForm(request);
    let f = parseFields(form, me);
    if (f.rank === 'staff' && me.rank !== 'staff') {
      const h = await this.ipHash(request);
      this.checkTries(h);
      await this.checkCode(form.get('code'), h);
    }
    const current = this.stillHere(me.id);
    f = parseFields(form, current);
    const key = f.handle.toLowerCase() === current.handle.toLowerCase()
      ? f.handle.toLowerCase() || null
      : this.checkHandle(f.handle, me.id);
    this.rows(
      `UPDATE users SET name = ?, handle = ?, handle_key = ?, dept = ?, gen = ?, rank = ?, motto = ?, no = ?, look = ?, things = ?
       WHERE id = ?`,
      f.name, f.handle, key, f.dept, f.gen, f.rank, f.motto, f.no, f.look, f.things, me.id,
    );
    const profile = toProfile(this.userById(me.id));
    this.publishProfile(profile);
    return json({ profile });
  }

  // await 뒤에는 그사이 퇴사하거나 차단됐을 수 있으므로 저장 직전에 다시 확인한다.
  stillHere(id) {
    const user = this.userById(id);
    if (!user) throw new Fail('auth');
    if (user.banned) throw new Fail('banned');
    return user;
  }

  // 가려진 상태(hidden)는 새 그림을 올려도 관리자가 확인할 때까지 유지된다.
  async putSprite(request, state, me) {
    if (!isKey(SLOTS, state)) throw new Fail('bad_request');
    this.checkSprites(me);
    this.checkStorage();
    const body = await readBody(request, LIMITS.spriteBytes);
    const mime = sniff(body);
    if (!mime) throw new Fail('image');
    this.stillHere(me.id);
    this.rows(
      `INSERT INTO sprites (user_id, state, ver, mime, img) VALUES (?, ?, 1, ?, ?)
       ON CONFLICT (user_id, state) DO UPDATE SET ver = ver + 1, mime = excluded.mime, img = excluded.img`,
      me.id, state, mime, body.buffer,
    );
    if (THINGS.includes(state)) this.purgeThings(me.id, state);
    return this.refreshSprites(me.id);
  }

  deleteSprite(state, me) {
    if (!isKey(SLOTS, state)) throw new Fail('bad_request');
    this.checkSprites(me);
    this.rows('UPDATE sprites SET img = NULL, mime = NULL WHERE user_id = ? AND state = ?', me.id, state);
    if (THINGS.includes(state)) this.purgeThings(me.id, state);
    return this.refreshSprites(me.id);
  }

  checkSprites(me) {
    if (this.tooMany(`sprite:${me.id}`, SPRITES_PER_MIN) || this.tooMany(`sprites:${me.id}`, SPRITES_PER_DAY, DAY)) throw new Fail('rate');
    this.checkWrites();
  }

  refreshSprites(id) {
    this.rows(
      `UPDATE users SET sp = (SELECT json_group_object(state, ver) FROM sprites WHERE user_id = users.id AND img IS NOT NULL)
       WHERE id = ?`,
      id,
    );
    const profile = toProfile(this.userById(id));
    this.publishProfile(profile);
    return json({ profile });
  }

  sprite(id, state, url) {
    const s = this.row(
      `SELECT s.img, s.mime, s.ver FROM sprites s JOIN users u ON u.id = s.user_id
       WHERE s.user_id = ? AND s.state = ? AND s.img IS NOT NULL AND u.hidden = 0 AND u.banned = 0`,
      id, state,
    );
    if (!s) throw new Fail('not_found');
    const current = url.searchParams.get('v') === String(s.ver);
    return imageResponse(s.img, s.mime, current ? 'public, max-age=604800' : 'no-cache');
  }

  // 걸어 다니는 데 쓰는 그림을 한 번에: 4바이트 LE 길이 + 머리 JSON [[상태, mime, 길이]…] + 그림들.
  // 여럿이 한꺼번에 받아도 메모리가 넘치지 않게, 받는 속도에 맞춰 그림을 하나씩 읽어 보낸다.
  pack(id, url) {
    const sp = this.profile(id)?.sp || {};
    const v = packKey(sp);
    if (!v) throw new Fail('not_found');
    let pack = this.packs.get(id);
    if (pack?.v !== v) {
      const states = Object.keys(SPRITES).filter((k) => sp[k]);
      const rows = new Map(this.rows(
        'SELECT state, mime, LENGTH(img) AS n FROM sprites WHERE user_id = ? AND state IN (SELECT value FROM json_each(?))',
        id, JSON.stringify(states),
      ).map((s) => [s.state, s]));
      const list = states.map((k) => [k, rows.get(k).mime, rows.get(k).n]);
      const text = new TextEncoder().encode(JSON.stringify(list));
      const head = new Uint8Array(4 + text.length);
      new DataView(head.buffer).setUint32(0, text.length, true);
      head.set(text, 4);
      if (this.packs.size > 1000) this.packs.clear();
      this.packs.set(id, pack = { v, head, list, size: list.reduce((sum, [, , n]) => sum + n, head.length) });
    }
    const { readable, writable } = new FixedLengthStream(pack.size);
    this.ctx.waitUntil(this.writePack(writable, id, sp, pack).catch(() => {})); // 받다가 끊은 것
    return imageResponse(readable, 'application/octet-stream', url.searchParams.get('v') === v ? 'public, max-age=604800' : 'no-cache');
  }

  async writePack(writable, id, sp, { head, list }) {
    const writer = writable.getWriter();
    try {
      await writer.write(head.slice());
      for (const [state] of list) {
        const s = this.row('SELECT img FROM sprites WHERE user_id = ? AND state = ? AND ver = ?', id, state, sp[state]);
        if (!s?.img) throw new Error('보내는 사이에 바뀐 그림');
        await writer.write(new Uint8Array(s.img));
      }
      await writer.close();
    } catch (err) {
      await writer.abort(err);
    }
  }

  // 한 사람이 계정을 여러 개 만들어 남의 그림을 가리지 못하게, 사람마다 1건이면서 같은 IP도 1건으로만 센다.
  // 입사 코드가 있으면 코드 없이 만들 수 있는 예비사원의 신고는 관리자 화면에만 보이고 자동 가림에는 세지 않는다.
  async report(request, me) {
    if (this.tooMany(`report:${me.id}`, REPORTS_PER_MIN)) throw new Fail('rate');
    this.checkWrites();
    const body = await readJson(request);
    const ip = await this.ipHash(request);
    this.stillHere(me.id);
    const target = typeof body.id === 'string' ? this.userById(body.id) : null;
    if (!target) throw new Fail('not_found');
    if (target.id === me.id) throw new Fail('bad_request');
    // 화이트보드 신고는 어느 판인지, 게시판 신고는 어느 글인지, 벽 화면 신고는 무엇인지 적는다. 이미 신고한 사원이면 앞의 사유 뒤에 붙인다
    const title = body.post ? this.posts.titleOf(body.post, target.id) : null;
    const where = isBoard(body.board) ? `[화이트보드 ${BOARDS[body.board].name}] ` : title ? `[게시판 "${title}"] `
      : this.pics.flag(body.pic, target.id, me.id, clean(body.reason, 100)) ? '[문자 사진] ' : this.tvs.flag(body, target.id, clean(body.reason, 100));
    this.rows(
      `INSERT INTO reports (target, reporter, reason, at, ip) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (target, reporter) DO UPDATE SET reason = substr(reason || ' / ' || excluded.reason, 1, 200)
       WHERE ? AND instr(reason, excluded.reason) = 0`,
      target.id, me.id, where + clean(body.reason, 100), Date.now(), ip, where ? 1 : 0,
    );
    const { n } = this.row(
      `SELECT COUNT(DISTINCT r.ip) AS n FROM reports r JOIN users u ON u.id = r.reporter
       WHERE r.target = ? AND u.banned = 0 AND (u.rank = 'staff' OR ?)`,
      target.id, this.env.STAFF_CODE ? 0 : 1,
    );
    if (n >= REPORTS_TO_HIDE && !target.hidden) {
      this.rows('UPDATE users SET hidden = 1 WHERE id = ?', target.id);
      this.purgeThings(target.id);
      this.boards.purge(target.id);
      this.posts.hide(target.id);
      this.tvs.hide(target.id);
      this.publishProfile(toProfile(this.userById(target.id)));
    }
    return json({ ok: true });
  }

  // 문자로 사진을 보낸다. multipart: to, m(선택), w, h, img(JPEG)
  async sendPic(request, me) {
    const form = await readForm(request, PIC_BYTES + FORM_BYTES);
    const { img, w, h } = await readPic(form);
    const to = form.get('to');
    const message = this.pics.refusal(this.stillHere(me.id)) || this.texts.refusal(me.id, to);
    if (message) return json({ error: 'dm', message }, 409);
    if (!this.pics.room(img.byteLength)) throw new Fail('storage');
    const pic = [randomId(16), w, h];
    const m = this.texts.tidyText(form.get('m'));
    this.pics.add(pic[0], me.id, to, img);
    return json({ m, x: pic, at: this.texts.pass(me.id, to, m, pic) });
  }

  // 벽 화면: 사진 올리기와 받기, 유튜브 틀기와 찾기. 되는지는 tv.js 와 tube.js 가 정하고, 안 되면 까닭(no)을 준다
  async tv(request, path, method, url) {
    const me = await this.auth(request);
    const [, id] = path.match(/^\/api\/tv\/([a-z0-9]{16})$/) || [];
    let out;
    if (id && method === 'GET') {
      const img = this.tvs.image(id, me.id);
      if (typeof img === 'string' || !img) throw new Fail(img || 'pic_old');
      return imageResponse(img, 'image/jpeg', 'private, max-age=600');
    }
    if (path === '/api/tv' && method === 'POST') {
      const form = await readForm(request, PIC_BYTES + FORM_BYTES);
      const pic = await readPic(form);
      if (!isTv(form.get('s'))) throw new Fail('bad_request');
      const user = this.stillHere(me.id);
      this.checkStorage();
      if (!this.canSave()) throw new Fail('budget');
      out = this.tvs.upload(user, form.get('s'), randomId(16), pic);
    } else if (path === '/api/tube' && method === 'POST') {
      const { s, url: link } = await readJson(request);
      if (!isTv(s)) throw new Fail('bad_request');
      out = await this.tvs.play(this.stillHere(me.id), s, link);
    } else if (path === '/api/tube/find' && method === 'GET' && this.env.YOUTUBE_KEY) {
      out = await this.tvs.tube.find(me, url.searchParams.get('q'));
    } else {
      throw new Fail('not_found');
    }
    return out.no ? json({ error: 'tv', message: out.no }, out.status) : json(out);
  }

  async share(request, url, me) {
    const kind = url.searchParams.get('kind');
    if (!isKey(SHARE_TITLES, kind)) throw new Fail('bad_request');
    if (this.tooMany(`share:${me.id}`, SHARES_PER_MIN)) throw new Fail('rate');
    this.checkWrites();
    this.checkStorage();
    const type = (request.headers.get('content-type') || '').split(';')[0].trim();
    const body = await readBody(request, LIMITS.shareBytes);
    const mime = sniff(body);
    if ((mime !== 'image/jpeg' && mime !== 'image/png') || mime !== type) throw new Fail('image');
    this.stillHere(me.id);
    const sid = randomId(12);
    this.rows(
      'INSERT INTO shares (sid, user_id, kind, mime, img, at) VALUES (?, ?, ?, ?, ?, ?)',
      sid, me.id, kind, mime, body.buffer, Date.now(),
    );
    this.rows(
      `DELETE FROM shares WHERE sid IN (
         SELECT sid FROM shares WHERE user_id = ? ORDER BY at DESC, rowid DESC LIMIT -1 OFFSET ?)`,
      me.id, SHARES_KEPT,
    );
    const { n } = this.row('SELECT COUNT(*) AS n FROM shares');
    if (n > SHARES_ALL) this.rows('DELETE FROM shares WHERE sid IN (SELECT sid FROM shares ORDER BY at, rowid LIMIT ?)', n - SHARES_ALL);
    return json({ url: `/s/${sid}` });
  }

  // 가려지거나 차단된 사원의 공유 그림은 보여 주지 않는다. cols 는 코드 안의 고정 문자열만.
  shareRow(sid, cols) {
    return this.row(
      `SELECT ${cols} FROM shares s JOIN users u ON u.id = s.user_id WHERE s.sid = ? AND u.hidden = 0 AND u.banned = 0`,
      sid,
    );
  }

  sharePage(sid, url) {
    const s = this.shareRow(sid, 's.kind, s.mime, u.name');
    // 지워졌거나 가려진 그림의 링크도 끊기지 않게, 사옥 소개 그림과 들어가는 길을 보여 준다
    const title = s ? escapeHtml(`${s.name} 님의 ${SHARE_TITLES[s.kind]}`) : '사장컴퍼니 온라인 사옥';
    const desc = s ? '사장컴퍼니 온라인 사옥 (팬이 만든 비공식 사이트)' : '내 캐릭터로 입사해서 같이 돌아다녀요 (팬이 만든 비공식 사이트)';
    const src = s ? `/api/share/${sid}.jpg` : '/assets/preview.jpg';
    const image = escapeHtml(`${url.origin}${src}`);
    const page = escapeHtml(`${url.origin}/s/${sid}`);
    return new Response(`<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${desc}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${title}">
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:site_name" content="온라인 사옥">
<meta property="og:image" content="${image}">
<meta property="og:image:type" content="${s ? s.mime : 'image/jpeg'}">
<meta property="og:url" content="${page}">
<style>body{margin:0 auto;max-width:640px;padding:16px;font-family:sans-serif;background:#fff;color:#000}img{max-width:100%;height:auto;border:1px solid #000}a{color:#000}</style>
</head>
<body>
<h1>${title}</h1>
<p><img src="${src}" alt="${title}"></p>
<p><a href="/">온라인 사옥 들어가기</a></p>
${s ? '' : '<p>이 그림은 이제 볼 수 없어요.</p>\n'}<p>${desc}</p>
</body>
</html>`, {
      headers: {
        ...BASE_HEADERS,
        'content-type': 'text/html; charset=utf-8',
        'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
        'cache-control': 'no-cache',
      },
    });
  }

  // ---------- 관리자 ----------

  async checkAdmin(request) {
    if (!this.env.ADMIN_KEY) throw new Fail('admin_off');
    const h = await this.ipHash(request);
    const ok = await sameSecret(request.headers.get('x-admin-key') || '', this.env.ADMIN_KEY);
    // 여기부터 await 가 없어야 한꺼번에 보낸 시도도 빠짐없이 세어진다.
    const key = `admin:${h}`;
    const hit = this.hits.get(key);
    if (hit && hit.n >= ADMIN_FAILS_PER_MIN && Date.now() - hit.since < MINUTE) throw new Fail('rate');
    if (ok) return;
    this.tooMany(key, ADMIN_FAILS_PER_MIN);
    throw new Fail('admin_key');
  }

  async admin(request, path, url) {
    await this.checkAdmin(request);
    const method = request.method;
    let m;
    if (path === '/api/admin/list' && method === 'GET') {
      const where = url.searchParams.get('filter') === 'reported'
        ? 'WHERE hidden = 1 OR banned = 1 OR id IN (SELECT target FROM reports)'
        : '';
      const reports = new Map();
      for (const r of this.rows('SELECT target, reason, at FROM reports ORDER BY at')) {
        if (!reports.has(r.target)) reports.set(r.target, []);
        reports.get(r.target).push({ reason: r.reason, at: r.at });
      }
      const logins = this.logins.all();
      const users = this.rows(`SELECT ${PROFILE_COLS}, created FROM users ${where} ORDER BY created DESC`)
        .map((u) => ({
          ...toProfile(u),
          things: JSON.parse(u.things),
          sprites: Object.keys(JSON.parse(u.sp)),
          hidden: Boolean(u.hidden),
          banned: Boolean(u.banned),
          reports: reports.get(u.id) || [],
          created: u.created,
          login: logins.get(u.id) || '',
        }));
      return json({ users });
    }
    if ((m = path.match(/^\/api\/admin\/sprite\/([a-z0-9]{10})\/([a-z0-9]{1,20})$/)) && method === 'GET') {
      const s = this.row('SELECT img, mime FROM sprites WHERE user_id = ? AND state = ? AND img IS NOT NULL', m[1], m[2]);
      if (!s) throw new Fail('not_found');
      return imageResponse(s.img, s.mime, 'no-store');
    }
    if (path === '/api/admin/usage' && method === 'GET') {
      return json({ online: this.online.size, written: WRITES_MAX - this.writesLeft(WRITES_MAX), read: this.spent.r, stored: this.sql.databaseSize, albums: this.records.stored() });
    }
    if (path === '/api/admin/notes' && method === 'GET') {
      return json({ list: [...this.noteList(), ...this.allWishes().map(({ by, ...n }) => ({ ...n, id: `wish:${by}`, wish: true }))].sort((a, b) => a.at - b.at) });
    }
    if (path === '/api/admin/action' && method === 'POST') {
      const body = await readJson(request);
      this.adminAction(body.id, body.action);
      return json({ ok: true });
    }
    if (path === '/api/admin/new-pass' && method === 'POST') {
      // 비밀번호를 잊고 들어가 있는 기기도 없는 사원에게 전해 줄 새 비밀번호. 아이디가 없으면 같이 만든다. 이 답에만 나오고 어디에도 남지 않는다
      const { id } = await readJson(request);
      const user = typeof id === 'string' ? this.userById(id) : null;
      if (!user) throw new Fail('not_found');
      const key = this.logins.of(id) || `s_${randomId(8)}`;
      const pw = randomPass(10);
      const who = await sha256Hex(`login:${key}`);
      this.stillHere(id);
      this.logins.set(id, key, pw);
      this.logins.forgive(who);
      return json({ login: key, pw });
    }
    if (path === '/api/admin/clear-board' && method === 'POST') {
      const { id } = await readJson(request); // 없으면 모든 판
      if (id !== undefined && !isBoard(id)) throw new Fail('bad_request');
      for (const b of id ? [id] : Object.keys(BOARDS)) this.boards.clear(b);
      return json({ ok: true });
    }
    if (path === '/api/admin/boards' && method === 'GET') return json({ boards: this.boards.list() });
    if (path === '/api/admin/strip-board' && method === 'POST') {
      const { user, id } = await readJson(request); // 한 사원의 그림만 뺀다. id 가 없으면 모든 판에서
      if (typeof user !== 'string' || (id !== undefined && !isBoard(id))) throw new Fail('bad_request');
      this.boards.purge(user, id);
      return json({ ok: true });
    }
    if (path === '/api/admin/posts' && method === 'GET') return json({ list: this.posts.list() });
    if (path === '/api/admin/delete-post' && method === 'POST') {
      const { id } = await readJson(request);
      if (!Number.isInteger(id)) throw new Fail('bad_request');
      this.posts.remove((p) => p.id === id);
      return json({ ok: true });
    }
    if (path === '/api/admin/pics' && method === 'GET') return json({ list: this.pics.reported() });
    if ((m = path.match(/^\/api\/admin\/pic\/([a-z0-9]{16})$/)) && method === 'GET') {
      const img = this.pics.image(m[1]);
      if (!img) throw new Fail('not_found');
      return imageResponse(img, 'image/jpeg', 'no-store');
    }
    if (path === '/api/admin/delete-pic' && method === 'POST') {
      const { id } = await readJson(request);
      if (!isPid(id)) throw new Fail('bad_request');
      this.pics.wipe(id);
      return json({ ok: true });
    }
    if (path === '/api/admin/tv' && method === 'GET') return json(this.tvs.report());
    if ((m = path.match(/^\/api\/admin\/tv\/([a-z0-9]{16})$/)) && method === 'GET') {
      const img = this.tvs.raw(m[1]);
      if (!img) throw new Fail('not_found');
      return imageResponse(img, 'image/jpeg', 'no-store');
    }
    if (path === '/api/admin/delete-tv' && method === 'POST') {
      if (!this.tvs.wipe(await readJson(request))) throw new Fail('bad_request');
      return json({ ok: true });
    }
    if (path === '/api/admin/delete-note' && method === 'POST') {
      const body = await readJson(request);
      if (typeof body.id === 'string' && body.id.startsWith('wish:')) {
        this.dropWish(body.id.slice(5));
        return json({ ok: true });
      }
      if (!Number.isInteger(body.id)) throw new Fail('bad_request');
      this.rows('DELETE FROM notes WHERE id = ?', body.id);
      this.notes = null;
      this.wishes = null;
      this.broadcast({ t: 'notes', list: this.noteList() }, { floor: '3F' });
      return json({ ok: true });
    }
    throw new Fail('not_found');
  }

  adminAction(id, action) {
    const user = typeof id === 'string'
      ? this.row(`SELECT ${PROFILE_COLS}, handle_key FROM users WHERE id = ?`, id)
      : null;
    if (!user) throw new Fail('not_found');
    if (action === 'delete') {
      this.deleteUser(id, '관리자가 사원 정보를 삭제했어요.');
      return;
    }
    if (action === 'restore') {
      this.rows('DELETE FROM reports WHERE target = ?', id);
      if (user.handle_key) this.rows('DELETE FROM bans WHERE handle_key = ?', user.handle_key);
      this.rows('UPDATE users SET hidden = 0, banned = 0 WHERE id = ?', id);
      this.posts.hide(id, false);
      this.tvs.hide(id, false);
    } else if (action === 'hide') {
      this.rows('UPDATE users SET hidden = 1 WHERE id = ?', id);
      this.purgeThings(id);
      this.boards.purge(id);
      this.posts.hide(id);
      this.tvs.hide(id);
    } else if (action === 'ban') {
      if (user.handle_key) this.rows('INSERT OR IGNORE INTO bans (handle_key, at) VALUES (?, ?)', user.handle_key, Date.now());
      this.rows('UPDATE users SET banned = 1 WHERE id = ?', id);
      this.disconnect(id, '이용이 제한된 계정이에요.');
      this.purgeThings(id);
      this.boards.purge(id);
      this.posts.hide(id);
      this.tvs.hide(id);
    } else {
      throw new Fail('bad_request');
    }
    this.publishProfile(toProfile(this.userById(id)));
  }

  deleteUser(id, message) {
    this.disconnect(id, message);
    this.purgeThings(id);
    this.boards.purge(id);
    this.posts.remove((p) => p.by === id);
    this.tvs.purge(id);
    this.texts.purge(id);
    this.play.forget(id);
    this.clearDrops((d) => d.by_id === id);
    this.rows('DELETE FROM reports WHERE target = ? OR reporter = ?', id, id);
    this.rows('DELETE FROM shares WHERE user_id = ?', id);
    this.rows('DELETE FROM sprites WHERE user_id = ?', id);
    this.rows('DELETE FROM notes WHERE user_id = ?', id);
    this.rows('DELETE FROM wishes WHERE user_id = ?', id);
    this.logins.purge(id);
    this.records.purge(id);
    this.rows('DELETE FROM users WHERE id = ?', id);
    this.profiles.delete(id);
    this.pockets.delete(id);
    this.bagDirty.delete(id);
    this.packs.delete(id);
    this.notes = null;
    this.wishes = null;
  }

  // ---------- WebSocket ----------

  async upgrade(request, url) {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') throw new Fail('bad_request');
    const origin = request.headers.get('origin');
    const local = url.hostname === '127.0.0.1' || url.hostname === 'localhost';
    let allowed = !origin && local;
    if (origin) {
      try {
        allowed = new URL(origin).host === url.host;
      } catch { /* 잘못된 Origin */ }
    }
    if (!allowed) throw new Fail('origin');
    const ip = (await this.ipHash(request)).slice(0, 16);
    this.dropStale();
    const open = this.ctx.getWebSockets();
    if (open.length >= MAX_SOCKETS) throw new Fail('full');
    const pending = open.filter((ws) => {
      const a = this.state(ws);
      return a && !a.id && !a.dead && ws.readyState === 1 && a.ip === ip;
    });
    if (pending.length >= PENDING_PER_IP) throw new Fail('rate');
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    this.save(server, { since: Date.now(), ip });
    await this.wakeAt(Date.now() + HELLO_MS);
    return new Response(null, { status: 101, webSocket: client });
  }

  // 접속 상태는 잠들었다 깨도 남도록 attachment 에 두고, 깨어 있는 동안에는 사본을 쓴다.
  state(ws) {
    let a = this.states.get(ws);
    if (!a && (a = ws.deserializeAttachment())) this.states.set(ws, a);
    return a;
  }

  save(ws, a) {
    this.states.set(ws, a);
    this.dirty.delete(ws);
    ws.serializeAttachment(a);
  }

  async wakeAt(time) {
    const current = await this.ctx.storage.getAlarm();
    if (current === null || time < current) await this.setAlarm(time);
  }

  async setAlarm(time) {
    this.count(1); // 알람 하나도 한 행 쓴 것으로 친다
    await this.ctx.storage.setAlarm(time);
  }

  async alarm() {
    const now = Date.now();
    this.dropStale();
    this.rows('DELETE FROM tries WHERE at < ?', now - HOUR);
    await this.records.sweep();
    let next = Infinity;
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.state(ws);
      if (a && !a.id && !a.dead) next = Math.min(next, a.since + HELLO_MS);
    }
    const oldest = this.row('SELECT MIN(at) AS at FROM tries').at;
    if (oldest !== null) next = Math.min(next, oldest + HOUR + 1000);
    if (next !== Infinity) await this.setAlarm(Math.max(next, now + HELLO_MS));
  }

  dropStale() {
    const limit = Date.now() - HELLO_MS;
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.state(ws);
      if (a && !a.id && !a.dead && a.since <= limit) this.shut(ws, 4001, 'hello timeout');
    }
  }

  // 인증을 마치고 살아 있는 접속들
  people() {
    return [...this.online.values()].filter((p) => p.ws.readyState === 1);
  }

  // a 의 말이 b 에게 들리나. 같은 엘리베이터에 탄 사람은 화면마다 층이 바뀌는 때가 조금 달라도 들린다. 주변 말은 닫힌 엘리베이터 문을 넘지 못한다
  hears(a, b, close = false) {
    if (a.lc != null && a.lc === b.lc) return true;
    return a.f === b.f && (!close || (near(a, b, NEAR) && this.lifts.together(a, b)));
  }

  // 같은 층에 있는 사람 한 명
  neighbor(a, id) {
    const p = this.online.get(id);
    return p && p.a !== a && p.a.f === a.f && p.ws.readyState === 1 ? p : null;
  }

  // 한 사람에게 보내는 것은 바로 보낸다. 모아 둔 방송이 있으면 순서대로 함께 나간다.
  send(ws, message) {
    this.sendText(ws, JSON.stringify(message));
  }

  sendText(ws, text) {
    const list = this.outbox.get(ws);
    if (list) {
      this.outbox.delete(ws);
      text = `[${list.join()},${text}]`;
    }
    this.write(ws, text);
  }

  write(ws, text) {
    try {
      ws.send(text);
    } catch { /* 이미 닫힌 접속 */ }
  }

  // 여럿에게 보내는 것. 서버가 쓰는 시간은 거의 보내는 횟수에 달려 있으므로, 묶음을 받는 접속에는
  // TICK_MS 동안 모아 JSON 배열 하나로 보낸다.
  post({ ws, a }, text) {
    if (!a.b) return this.write(ws, text);
    const list = this.outbox.get(ws);
    if (list) list.push(text);
    else this.outbox.set(ws, [text]);
    this.tickLater();
  }

  // cams 면 그 층을 CCTV 로 보는 사람(a.v)에게도 보낸다. 제 층은 볼 수 없으므로 같은 것이 두 번 가지 않는다.
  broadcast(message, { floor, except, cams } = {}) {
    const text = JSON.stringify(message);
    for (const p of this.online.values()) {
      if (p.ws !== except && (!floor || p.a.f === floor || (cams && p.a.v === floor)) && p.ws.readyState === 1) this.post(p, text);
    }
  }

  tickLater() {
    this.tickTimer ??= setTimeout(() => {
      for (const f of [...this.moves.keys()]) this.flushMoves(f);
      this.tickTimer = null; // 위에서 다시 걸지 않게 여기서 비운다
      for (const ws of [...this.outbox.keys()]) this.flushOut(ws);
    }, TICK_MS);
  }

  flushOut(ws) {
    const list = this.outbox.get(ws);
    if (!list) return;
    this.outbox.delete(ws);
    this.write(ws, list.length === 1 ? list[0] : `[${list.join()}]`);
  }

  // ---------- 움직임 묶음 ----------

  // 층마다 모았다가 TICK_MS 뒤에 한 번에 보낸다. 사람마다 마지막 값만 남는다.
  queueMove(a, move) {
    let list = this.moves.get(a.f);
    if (!list) this.moves.set(a.f, list = new Map());
    list.set(a.id, [a.id, a.x, a.y, a.z, a.h, move]);
    this.tickLater();
  }

  flushMoves(f) {
    const list = this.moves.get(f);
    this.moves.delete(f);
    if (list?.size) this.broadcast({ t: 'moves', l: [...list.values()] }, { floor: f, cams: true });
  }

  // 층을 옮기거나 나가는 사람의 남은 움직임은 버린다. 떠난 뒤에 앞 층에 다시 나타나지 않게, 층을 바꾸기 전에 부른다.
  dropMove(a) {
    this.moves.get(a.f)?.delete(a.id);
  }

  // 자세를 알리기 전에 앞선 움직임부터 보낸다. 순서가 뒤바뀌면 받는 쪽에서 방금 취한 자세가 풀린다.
  settleMove(a) {
    if (this.moves.get(a.f)?.has(a.id)) this.flushMoves(a.f);
  }

  // 엘리베이터에 타거나 내렸다. 어느 층에 있든 모두의 화면에서 보이고 안 보이는 것이 달라진다
  tellRide(ws, a) {
    this.settleMove(a);
    this.broadcast({ t: 'ride', id: a.id, ...place(a) }, { except: ws });
  }

  // 끝난 접속. dead 표시를 남겨서 close 이벤트가 와도 다시 처리하지 않는다.
  retire(ws) {
    const a = this.state(ws) || {};
    a.dead = true;
    this.save(ws, a);
    this.outbox.delete(ws);
    if (!a.id || this.online.get(a.id)?.ws !== ws) return;
    this.boards.live.delete(a.id);
    if (a.g) this.pockets.set(a.id, bagText(a));
    this.online.delete(a.id);
    this.dropMove(a);
    this.play.left(a);
    this.lifts.gone(a);
  }

  shut(ws, code, reason) {
    this.flushOut(ws);
    this.retire(ws);
    try {
      ws.close(code, reason);
    } catch { /* 이미 닫힌 접속 */ }
  }

  refuse(ws, code, message = ERRORS[code][1]) {
    this.send(ws, { t: 'error', code, message });
    this.shut(ws, 4000, code);
  }

  disconnect(id, message) {
    const p = this.online.get(id);
    if (!p) return;
    this.send(p.ws, { t: 'kick', message });
    this.shut(p.ws, 4002, 'kick');
    this.broadcast({ t: 'leave', id });
  }

  // users 를 고친 다음에는 반드시 부른다.
  publishProfile(profile) {
    this.profiles.set(profile.id, profile);
    this.notes = null; // 기록 목록에 이름과 부서가 들어 있다
    this.wishes = null;
    const p = this.online.get(profile.id);
    if (p) {
      const { ws, a } = p;
      a.rank = profile.rank;
      const demoted = !canEnter(a.rank, a.f);
      if (a.rank !== 'staff') this.lifts.leave(ws, a, !demoted); // 예비사원은 1층까지라 탈 수 없다
      if (demoted || !canEnter(a.rank, a.v)) a.v = null;
      if (demoted) {
        this.dropMove(a);
        this.boards.leave(ws, a);
        Object.assign(a, { f: '1F', z: 0, p: null, s: null, o: null });
      }
      this.save(ws, a);
      if (demoted) this.broadcast({ t: 'floor', id: a.id, ...place(a) });
      if (demoted) this.play.moved(ws, a);
    }
    this.broadcast({ t: 'profile', p: profile });
  }

  // ---------- 물건 ----------

  // 주머니는 칸이 넷이고 손은 그중 한 칸이다. a.g 는 칸들, a.n 은 든 것의 칸 번호(-1 빈손).
  // 든 것은 a.i 에만 있고 a.g 의 제 칸은 비어 있다. 그래서 같은 물건이 손과 주머니에 함께 있을 수 없다.
  // 주머니를 모르는 예전 화면(hello 에 g 가 없다)에는 a.g 가 없고, 모두 예전처럼 손 하나로 돈다.

  // 손에 든 것은 반드시 여기로만 바꾼다. 물건이 바뀌면 걸어 둔 물건 건네기도 취소된다.
  // 주머니가 있으면 그 자리에서 바뀐다. 다른 칸의 것을 들 때는 먼저 stow 하고 a.n 을 옮긴다.
  setHand(ws, a, i, u = 0, more = {}) {
    a.i = i;
    a.u = u;
    if (a.o?.kind === 'item') a.o = null;
    if (a.g && !i) a.n = -1;
    this.save(ws, a);
    this.broadcast({ t: 'hold', id: a.id, i, u }, { except: a.g ? ws : null });
    if (a.g) this.bagChanged(ws, a, more);
  }

  touchBag(a) {
    if (!a.g) return;
    if (!this.bagDirty.has(a.id)) this.bagDirty.set(a.id, Date.now());
    this.tidyLater();
  }

  bagChanged(ws, a, more = {}) {
    this.touchBag(a);
    this.send(ws, { t: 'bag', ...bagOf(a), ...more });
  }

  // 새로 얻은 것을 손에 든다. 들고 있던 것은 제 칸에 들어간다. 빈 칸이 없으면 아무것도 바꾸지 않고 false.
  gain(ws, a, i, u) {
    if (a.g) {
      const n = freeSlot(a);
      if (n < 0) return false;
      stow(a);
      a.n = n;
    }
    this.setHand(ws, a, i, u, { got: 1 });
    return true;
  }

  bagFull(ws, code = 'bag') {
    this.send(ws, { t: 'error', code, message: '주머니가 꽉 찼어요. 하나 비우고 다시 해 주세요.' });
  }

  // 바뀐 주머니를 모두 한꺼번에 저장한다. 따로 저장하면 서버가 갑자기 꺼졌을 때 건넨 물건이 양쪽에 남는다.
  // 바닥에 내려놓거나 집은 것은 바로 저장되므로 그때도 부른다. 못 쓰는 날에는 pockets 에만 남는다.
  saveBags() {
    for (const id of this.bagDirty.keys()) {
      const a = this.online.get(id)?.a;
      const text = a?.g ? bagText(a) : this.pockets.get(id);
      if (text === undefined || this.writesLeft(WRITES_FUN) <= 0 || this.tooMany(`bag:${id}`, BAGS_PER_DAY, DAY)) continue;
      this.rows('UPDATE users SET bag = ? WHERE id = ?', text, id);
      this.pockets.delete(id);
    }
    this.bagDirty.clear();
  }

  // 다시 들어온 사람의 주머니. 그사이 그림이 바뀌거나 지워진 물건은 빠진다.
  loadBag(id, saved) {
    let raw = null;
    try {
      raw = JSON.parse(this.pockets.get(id) ?? (saved || 'null'));
    } catch { /* 깨진 값은 빈 주머니로 */ }
    this.pockets.delete(id);
    const { l, n } = readBag(raw, (i) => this.profile(i.o)?.sp[i.s] === i.v);
    const [i, u] = l[n] || [null, 0];
    return { g: l.map((e, k) => (k === n ? null : e)), n, i, u };
  }

  // 내려놓은 물건은 많아야 층마다 40개라 메모리에 두고 고른다. 저장소에는 번호로만 넣고 지운다.
  allDrops() {
    this.drops ??= new Map(this.rows('SELECT * FROM drops ORDER BY id').map((d) => [d.id, d]));
    return this.drops;
  }

  clearDrops(match) {
    const ids = [...this.allDrops().values()].filter(match).map((d) => d.id);
    if (!ids.length) return;
    this.rows('DELETE FROM drops WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(ids));
    for (const id of ids) {
      this.drops.delete(id);
      this.broadcast({ t: 'gone', d: id });
    }
  }

  // 이 사람이 올린 물건 그림으로 된 것을 바닥과 모두의 손에서 없앤다. slot 을 주면 그 자리만.
  purgeThings(id, slot = null) {
    this.clearDrops((d) => d.owner === id && (!slot || JSON.parse(d.i).s === slot));
    for (const { ws, a } of this.people()) {
      const mine = (i) => i?.o === id && (!slot || i.s === slot);
      const had = a.g?.some((e) => mine(e?.[0]));
      if (had) a.g = a.g.map((e) => (mine(e?.[0]) ? null : e));
      if (mine(a.i)) {
        this.setHand(ws, a, null);
      } else if (had) {
        this.save(ws, a);
        this.bagChanged(ws, a);
      }
    }
  }

  dropList() {
    const limit = Date.now() - DROPS.ttl;
    this.clearDrops((d) => d.at <= limit);
    return [...this.allDrops().values()].map(toDrop);
  }

  webSocketClose(ws) {
    this.gone(ws);
    try {
      ws.close(1000);
    } catch { /* 이미 닫힘 */ }
  }

  webSocketError(ws) {
    this.gone(ws);
  }

  gone(ws) {
    const a = this.state(ws);
    if (!a || a.dead) return;
    this.retire(ws);
    if (a.id) this.broadcast({ t: 'leave', id: a.id });
  }

  flooding(ws) {
    const now = Date.now();
    let bucket = this.floods.get(ws);
    if (!bucket || now - bucket[0] >= FLOOD[1]) this.floods.set(ws, bucket = [now, 0]);
    bucket[1] += 1;
    return bucket[1] > FLOOD[0];
  }

  async webSocketMessage(ws, raw) {
    const a = this.state(ws);
    if (!a || a.dead) return;
    if (this.flooding(ws) || (a.id && this.tooMany(`messages:${a.id}`, MESSAGES_PER_DAY, DAY))) {
      this.gone(ws);
      this.refuse(ws, 'rate');
      return;
    }
    if (typeof raw !== 'string' || raw.length > 4096 || (raw.length > 1365 && new TextEncoder().encode(raw).length > 4096)) return;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg || typeof msg.t !== 'string') return;
    if (!a.id) {
      if (msg.t !== 'hello') return;
      if (Date.now() - a.since > HELLO_MS) this.shut(ws, 4001, 'hello timeout');
      else await this.hello(ws, msg);
      return;
    }
    const handler = Object.hasOwn(HANDLERS, msg.t) ? HANDLERS[msg.t] : null;
    if (!handler) return;
    if (!this.allow(ws, msg.t)) return;
    handler.call(this, ws, a, msg);
  }

  allow(ws, type) {
    const [max, span] = RATES[type] || RATE_DEFAULT;
    const now = Date.now();
    let rates = this.rates.get(ws);
    if (!rates) this.rates.set(ws, rates = {});
    let bucket = rates[type];
    if (!bucket || now - bucket[0] >= span) bucket = rates[type] = [now, 0];
    bucket[1] += 1;
    if (bucket[1] <= max) return true;
    if (type === 'chat' && bucket[1] === max + 1) {
      this.send(ws, { t: 'error', code: 'chat_rate', message: '조금 천천히 말씀해 주세요.' });
    }
    return false;
  }

  async hello(ws, msg) {
    if (typeof msg.token !== 'string' || !/^[0-9a-f]{64}$/.test(msg.token)) return this.refuse(ws, 'auth');
    const tokenHash = await sha256Hex(msg.token);
    const pending = this.state(ws);
    if (!pending || pending.dead || pending.id) return;
    const user = this.logins.userOf(tokenHash, `${PROFILE_COLS}, bag`);
    if (!user) return this.refuse(ws, 'auth');
    if (user.banned) return this.refuse(ws, 'banned');
    if (this.tooMany(`hello:${user.id}`, HELLOS_PER_MIN)) return this.refuse(ws, 'rate');

    this.logins.touch(tokenHash);
    const previous = this.online.get(user.id);
    if (!previous && this.online.size >= MAX_PEOPLE) return this.refuse(ws, 'full');
    if (previous) {
      this.send(previous.ws, { t: 'kick', message: '다른 곳에서 접속해서 연결이 끊겼어요.' });
      this.shut(previous.ws, 4002, 'kick');
    }
    const others = this.people();
    const profile = toProfile(user);
    this.profiles.set(user.id, profile);
    const tv = this.tvs.views(); // 지난 사진을 치운 소식이 welcome 보다 먼저 가지 않게, 접속자에 넣기 전에 읽는다

    const a = {
      id: user.id,
      rank: user.rank,
      f: canEnter(user.rank, msg.f) ? msg.f : '1F',
      x: coord(msg.x) ?? 0,
      y: coord(msg.y) ?? 0,
      z: height(msg.z),
      h: heading(msg.h) ?? 0,
      p: null, // 자세(POSES 키)
      s: null, // 앉은 의자 번호
      i: null, // 든 물건
      u: 0, // 남은 횟수
      ...(msg.g === 1 ? this.loadBag(user.id, user.bag) : {}), // 주머니를 아는 화면이면 두고 간 그대로(g, n, i, u)
      b: msg.b === 1 ? 1 : 0, // 여러 메시지를 배열 하나로 받을 수 있는 화면
      o: null, // 내가 걸어 둔 건네기 {to, kind, at}
      d: null, // 앞에 서서 그리고 있는 화이트보드
      w: null, // 내가 물어본 전부 지우기 {b, at}
      v: null, // CCTV 로 보고 있는 다른 층
      lc: null, // 타고 있는 엘리베이터(0, 1)
      k: tokenHash.slice(0, 16), // 어느 기기인지
    };
    this.save(ws, a);
    this.online.set(a.id, { ws, a });

    const dm = this.texts.unread(a.id);
    this.send(ws, {
      t: 'welcome',
      id: user.id,
      me: profile,
      people: this.peopleProfiles(others),
      drops: this.dropList(),
      off: Object.fromEntries([...this.off].filter(([, set]) => set.size).map(([f, set]) => [f, [...set]])),
      ...(a.g ? { bag: bagOf(a) } : {}),
      post: this.posts.newest(),
      lifts: this.lifts.state(),
      tv,
      ...(dm ? { dm } : {}),
      ...(this.logins.of(a.id) ? { rec: this.records.versions(a.id) } : {}),
    });
    this.broadcast({ t: 'join', p: { ...profile, ...place(a), i: a.i, u: a.u } }, { except: ws });
  }

  peopleProfiles(list) {
    const profiles = this.profilesOf(list.map((p) => p.a.id));
    return list.filter((p) => profiles.has(p.a.id))
      .map(({ a }) => ({ ...profiles.get(a.id), ...place(a), i: a.i, u: a.u }));
  }

  allNotes() {
    this.notes ??= this.rows(
      `SELECT n.id, u.name, u.dept, u.gen, n.m, n.at, n.user_id AS by_id FROM notes n JOIN users u ON u.id = n.user_id
       ORDER BY n.id DESC LIMIT ?`,
      NOTES_KEPT,
    ).reverse();
    return this.notes;
  }

  allWishes() {
    this.wishes ??= this.rows(
      'SELECT w.user_id AS by, u.name, u.dept, u.gen, w.m, w.at FROM wishes w JOIN users u ON u.id = w.user_id ORDER BY w.at DESC LIMIT ?', WISHES_KEPT,
    );
    return this.wishes;
  }

  dropWish(id) {
    this.rows('DELETE FROM wishes WHERE user_id = ?', id);
    this.wishes = null;
    this.broadcast({ t: 'unwish', by: id }, { floor: 'RF' });
  }

  noteList() {
    return this.allNotes().map(({ by_id, ...n }) => n);
  }
}

const HANDLERS = {
  ...BOARD_HANDLERS,
  ...LIFT_HANDLERS,
  ...POST_HANDLERS,
  ...TEXT_HANDLERS,
  ...PLAY_HANDLERS,
  ...TV_HANDLERS,
  ...READ_HANDLERS,

  move(ws, a, msg) {
    const x = coord(msg.x);
    const y = coord(msg.y);
    if (x === null || y === null) return;
    const move = Number.isInteger(msg.a) && Object.hasOwn(MOVES, msg.a) ? msg.a : 0;
    Object.assign(a, { x, y, z: height(msg.z), h: heading(msg.h) ?? a.h });
    if (move && a.p !== null) {
      // 걷거나 뛰면 자세가 풀리고 자리에서 일어난다. 묶음에는 마지막 값만 남아 못 알아챌 수 있어 따로 알린다.
      a.p = a.s = null;
      this.save(ws, a);
      this.broadcast({ t: 'pose', id: a.id, a: null }, { floor: a.f, except: ws, cams: true });
    }
    // 위치는 메모리에 두고 몇 초마다 한 번만 attachment 에 적는다.
    this.dirty.add(ws);
    this.tidyLater();
    this.queueMove(a, move);
    if (a.d && !this.boards.near(a, a.d)) this.boards.leave(ws, a); // 걸어 나갔다
    if (move && a.r) setRead(this, ws, a, null); // 걸으면 책을 덮는다
  },

  pose(ws, a, msg) {
    if (msg.a !== null && !isKey(POSES, msg.a)) return;
    // s 는 의자 번호. 앉은 채 표정을 지으면 자리는 그대로고, 한 의자에는 먼저 앉은 한 사람만 앉는다
    const seat = msg.a !== null && Number.isInteger(msg.s) && msg.s >= 0 && msg.s < SEATS ? msg.s : null;
    if (seat !== null && this.people().some((p) => p.a !== a && p.a.f === a.f && p.a.s === seat)) {
      this.send(ws, { t: 'error', code: 'seat', message: '다른 사원이 앉아 있어요.' });
      return;
    }
    this.settleMove(a);
    a.p = msg.a;
    a.s = seat;
    this.save(ws, a);
    this.broadcast({ t: 'pose', id: a.id, a: a.p, ...(seat === null ? {} : { s: seat }) }, { floor: a.f, except: ws, cams: true });
  },

  floor(ws, a, msg) {
    if (!canEnter(a.rank, msg.f)) {
      this.send(ws, { t: 'error', code: 'floor', message: '들어갈 수 없는 층이에요.' });
      return;
    }
    this.dropMove(a);
    this.boards.leave(ws, a, ws);
    if (a.lc != null && msg.c !== a.lc) this.lifts.leave(ws, a, false); // 엘리베이터로 옮긴 것이 아니면 내린 것이다
    if (a.f !== msg.f) a.v = null; // 다른 층으로 가면 CCTV 는 꺼진다
    a.f = msg.f;
    a.x = coord(msg.x) ?? a.x;
    a.y = coord(msg.y) ?? a.y;
    a.z = height(msg.z);
    a.h = heading(msg.h) ?? a.h;
    a.p = a.s = a.r = null;
    a.o = null; // 층을 옮기면 걸어 둔 건네기는 취소
    this.save(ws, a);
    this.broadcast({ t: 'floor', id: a.id, ...place(a) }, { except: ws });
    this.play.moved(ws, a);
    // 다른 층의 이동은 받지 못했으므로, 새 층에 있는 사람들의 현재 위치와 자세를 알려 준다.
    for (const p of this.people()) {
      if (p.ws !== ws && p.a.f === a.f) this.post({ ws, a }, JSON.stringify({ t: 'floor', id: p.a.id, ...place(p.a) }));
    }
  },

  // 다른 층을 CCTV 로 본다. 지금 있는 사람들과 화이트보드의 그림을 한 번 주고, 그다음은 그 층의 moves, pose, 그림이 바뀐 것이 함께 온다. 못 보는 층이거나 숨바꼭질의 술래면 끈다.
  cam(ws, a, msg) {
    const f = canEnter(a.rank, msg.f) && msg.f !== a.f && !this.play.hide.seeks(a.id) ? msg.f : null;
    a.v = f;
    this.save(ws, a);
    if (!f) return;
    const l = this.people().filter((p) => p.a.f === f && p.a.lc == null).map(({ a: q }) => [q.id, q.x, q.y, q.z, q.h, q.p, q.s ?? null]);
    this.send(ws, { t: 'cam', f, l });
    this.boards.show(ws, f);
  },

  chat(ws, a, msg) {
    const m = clean(msg.m, LIMITS.chat);
    if (!m) return;
    const r = isKey(RANGES, msg.r) ? msg.r : 'floor'; // 범위를 모르는 예전 화면은 같은 층
    const out = { t: 'chat', id: a.id, m, r };
    if (r === 'near') {
      const text = JSON.stringify(out);
      for (const p of this.people()) if (p.ws !== ws && this.hears(a, p.a, true)) this.post(p, text);
      return;
    }
    if (r === 'all') {
      const last = `all:${a.id}`; // 다시 접속해도 이어서 센다. 화면이 재는 시간과 조금 어긋나도 막지 않게 1초 봐준다
      const mine = this.tooMany(last, 1, ALL_GAP - 1000);
      if (mine || this.tooMany('all', ALL_PER_10S, 10_000)) {
        if (!mine) this.hits.delete(last);
        this.send(ws, { t: 'error', code: 'chat_all', message: mine ? `전체 말하기는 ${ALL_GAP / 1000}초에 한 번 할 수 있어요.` : '지금은 전체 대화가 붐벼요. 잠시 뒤에 다시 보내 주세요.' });
        return;
      }
    }
    if (r === 'all') this.broadcast(out, { except: ws });
    else for (const p of this.people()) if (p.ws !== ws && this.hears(a, p.a)) this.post(p, JSON.stringify(out));
  },

  emote(ws, a, msg) {
    if (isKey(EMOTES, msg.e)) this.broadcast({ t: 'emote', id: a.id, e: msg.e }, { floor: a.f, except: ws });
  },

  hold(ws, a, msg) {
    if (msg.i === null) return this.setHand(ws, a, null);
    let { i } = msg;
    if (THINGS.includes(i)) {
      const { sp, things } = this.profile(a.id) || { sp: {} };
      if (!sp[i]) return; // 그림이 없거나 가려졌다
      i = { o: a.id, s: i, v: sp[i], n: THING_NAME, k: 'thing', ...things[i] };
    } else if (!isKey(ITEM, i)) return;
    const u = USES[itemOf(i).k] || 0;
    // 이미 가지고 있는 내 물건이면 하나 더 만들지 않고 그것을 새로 꺼내 든다
    const same = (x) => typeof i === 'object' && x?.o === i.o && x.s === i.s;
    const n = a.g && !same(a.i) ? a.g.findIndex((e) => same(e?.[0])) : -1;
    if (n >= 0) {
      stow(a);
      a.g[n] = null;
      a.n = n;
    }
    if (n >= 0 || same(a.i)) this.setHand(ws, a, i, u, { got: 1 });
    else if (!this.gain(ws, a, i, u)) this.bagFull(ws);
  },

  // 주머니의 n번 칸을 손에 든다. -1 이면 든 것을 넣고 빈손이 된다. q 는 화면이 붙인 번호라 그대로 돌려준다.
  take(ws, a, msg) {
    if (!a.g) return;
    const { n } = msg;
    const more = Number.isInteger(msg.q) ? { q: msg.q } : {};
    if (n === a.n || !(n === -1 || (Number.isInteger(n) && a.g[n]))) {
      this.send(ws, { t: 'bag', ...bagOf(a), ...more });
      return;
    }
    stow(a);
    const [i, u] = a.g[n] || [null, 0];
    if (i) a.g[n] = null;
    a.n = n;
    this.setHand(ws, a, i, u, more);
  },

  use(ws, a) {
    if (!a.i || !(a.u > 0)) return;
    a.u -= 1;
    this.save(ws, a);
    this.touchBag(a);
    this.broadcast({ t: 'use', id: a.id, u: a.u }, { floor: a.f });
    if (!a.u) this.setHand(ws, a, LEFTOVER[itemOf(a.i).k]);
  },

  drop(ws, a, msg) {
    if (!a.i || a.lc != null) return; // 엘리베이터 바닥에 두면 칸만 떠나고 물건이 허공에 남는다
    const to = { x: coord(msg.x), y: coord(msg.y), z: Number.isFinite(msg.z) ? height(msg.z) : a.z };
    if (to.x === null || to.y === null || !near(a, to, REACH)) return;
    if (this.tooMany(`drop:${a.id}`, DROPS_PER_MIN) || this.tooMany(`drops:${a.id}`, DROPS_PER_DAY, DAY) || !this.canSave(ws, a)) return;
    const drops = this.allDrops();
    const now = Date.now();
    const d = this.row(
      `INSERT INTO drops (f, x, y, z, h, i, u, by_id, owner, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      a.f, to.x, to.y, to.z, heading(msg.h) ?? a.h, JSON.stringify(a.i), a.u, a.id, a.i.o ?? null, now,
    );
    drops.set(d.id, d);
    this.broadcast({ t: 'put', d: toDrop(d) });
    this.setHand(ws, a, null);
    this.saveBags();
    // 내 것부터 줄인 다음에 층을 센다. 한꺼번에 세면 남의 것까지 하나 더 사라진다.
    this.clearDrops((x) => x.at <= now - DROPS.ttl);
    for (const [max, same] of [[DROPS.mine, (x) => x.by_id === a.id], [DROPS.floor, (x) => x.f === a.f]]) {
      const old = new Set([...drops.values()].filter(same).slice(0, -max));
      if (old.size) this.clearDrops((x) => old.has(x));
    }
  },

  pick(ws, a, msg) {
    if ((!a.g && a.i) || !Number.isInteger(msg.d)) return;
    const d = this.allDrops().get(msg.d);
    if (!d || d.at <= Date.now() - DROPS.ttl || d.f !== a.f || !near(a, d, REACH)) return;
    if (a.g && freeSlot(a) < 0) return void this.bagFull(ws);
    this.rows('DELETE FROM drops WHERE id = ?', d.id);
    this.drops.delete(d.id);
    this.broadcast({ t: 'gone', d: d.id, id: a.id });
    this.gain(ws, a, JSON.parse(d.i), d.u);
    this.saveBags();
  },

  offer(ws, a, msg) {
    const { to, kind } = msg;
    if (kind !== 'card' && (kind !== 'item' || !a.i)) return;
    const target = this.neighbor(a, to);
    if (!target) return;
    a.o = { to, kind, at: Date.now() };
    this.save(ws, a);
    this.send(target.ws, { t: 'offer', from: a.id, kind, i: kind === 'item' ? a.i : null });
  },

  answer(ws, a, msg) {
    const { from, kind } = msg;
    const giver = this.neighbor(a, from);
    const o = giver?.a.o;
    if (!o || o.to !== a.id || o.kind !== kind || Date.now() - o.at > OFFER_MS) {
      if (msg.ok === true) this.send(ws, { t: 'error', code: 'offer', message: '건네기가 이미 끝났어요.' });
      return;
    }
    if (msg.ok === true && kind === 'item' && (a.g ? freeSlot(a) < 0 : a.i)) {
      if (a.g) this.bagFull(ws, 'hand');
      else this.send(ws, { t: 'error', code: 'hand', message: '손이 비어 있어야 받을 수 있어요.' });
      return; // 손을 비우고 시간 안에 다시 받을 수 있다
    }
    giver.a.o = null;
    this.save(giver.ws, giver.a);
    if (msg.ok !== true) {
      this.send(giver.ws, { t: 'refused', id: a.id, kind });
      return;
    }
    let i = null;
    if (kind === 'item') {
      let u;
      ({ i, u } = giver.a);
      this.setHand(giver.ws, giver.a, null);
      this.gain(ws, a, i, u);
    } else {
      const p = this.profile(from);
      if (!p) return;
      this.send(ws, { t: 'give', from, kind, p });
    }
    for (const to of [giver.ws, ws]) this.send(to, { t: 'gave', from, to: a.id, kind, i });
  },

  do(ws, a, msg) {
    const n = msg.n ?? 0;
    if (typeof msg.k !== 'string' || !/^[a-z]{1,10}$/.test(msg.k) || !Number.isInteger(n) || n < 0 || n > 999) return;
    this.broadcast({ t: 'do', id: a.id, k: msg.k, n }, { floor: a.f, except: ws });
  },

  cheer(ws, a, msg) {
    if (!CHEERS.includes(msg.k)) return;
    const target = this.neighbor(a, msg.to);
    if (!target || !near(a, target.a, CHEER_REACH)) return;
    this.broadcast({ t: 'cheer', id: a.id, to: msg.to, k: msg.k }, { floor: a.f });
  },

  // 잠들었다 깨면 꺼진 목록을 잊으므로, 값이 그대로여도 방송해서 화면이 어긋난 사람을 맞춘다.
  sw(ws, a, msg) {
    const { n, on } = msg;
    if (!Number.isInteger(n) || n < 0 || n >= SWITCHES || (on !== 0 && on !== 1)) return;
    if (!this.off.has(a.f)) this.off.set(a.f, new Set());
    if (on) this.off.get(a.f).delete(n);
    else this.off.get(a.f).add(n);
    this.broadcast({ t: 'sw', f: a.f, n, on });
  },

  notes(ws, a) {
    if (canEnter(a.rank, '3F')) this.send(ws, { t: 'notes', list: this.noteList() });
  },

  wishes(ws, a) {
    if (a.f === 'RF') this.send(ws, { t: 'wishes', list: this.allWishes() });
  },

  // 새해 다짐. 다시 쓰면 바뀌고, 빈 글이면 내려간다
  wish(ws, a, msg) {
    if (a.f !== 'RF') return;
    const m = clean(msg.m, LIMITS.wish);
    const user = this.profile(a.id);
    if (!user) return;
    if (this.tooMany(`wish:${a.id}`, 6)) {
      this.send(ws, { t: 'error', code: 'note_rate', message: '조금 뒤에 다시 써 주세요.' });
      return;
    }
    if (!m) return this.dropWish(a.id);
    if (!this.canSave(ws, a)) return;
    const at = Date.now();
    this.rows('INSERT INTO wishes (user_id, m, at) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET m = excluded.m, at = excluded.at', a.id, m, at);
    this.rows('DELETE FROM wishes WHERE user_id NOT IN (SELECT user_id FROM wishes ORDER BY at DESC LIMIT ?)', WISHES_KEPT);
    this.wishes = null;
    this.broadcast({ t: 'wish', n: { by: a.id, name: user.name, dept: user.dept, gen: user.gen, m, at } }, { floor: 'RF' });
  },

  note(ws, a, msg) {
    if (a.f !== '3F') return;
    const m = clean(msg.m, LIMITS.note);
    const user = this.profile(a.id);
    if (!m || !user) return;
    const now = Date.now();
    const notes = this.allNotes();
    if (notes.some((n) => n.by_id === a.id && n.at > now - NOTE_GAP)) {
      this.send(ws, { t: 'error', code: 'note_rate', message: '기록은 30초에 한 번 남길 수 있어요.' });
      return;
    }
    if (!this.canSave(ws, a)) return;
    const { id } = this.row('INSERT INTO notes (user_id, m, at) VALUES (?, ?, ?) RETURNING id', a.id, m, now);
    this.rows('DELETE FROM notes WHERE id <= ?', id - NOTES_KEPT);
    const n = { id, name: user.name, dept: user.dept, gen: user.gen, m, at: now };
    notes.push({ ...n, by_id: a.id });
    if (notes.length > NOTES_KEPT) notes.shift();
    this.broadcast({ t: 'note', n });
  },
};
