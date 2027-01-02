import { DurableObject } from 'cloudflare:workers';
import {
  ALBUM, DEPTS, GENS, ITEM, USES, LEFTOVER, THINGS, THING_KINDS, DROPS, OFFER_MS, PAPERS, NO_RE, EMOTES, STICKERS, MORPHS, MORPH_SLOTS, MORPH_SCALE, SPRITES, MOVES, POSES,
  LIMITS, HANDLE_RE, RANGES, NEAR, ALL_GAP, canEnter, itemOf, packKey, passProblem, readBag,
} from '../public/js/shared.js';
import { pack, unpack } from '../public/js/pack.js';
import { BOARDS, isBoard } from '../public/js/boardcore.js';
import { isTv } from '../public/js/tv/core.js';
import { BOARD_HANDLERS, BOARD_RATES, Boards } from './boards.js';
import { LIFT_HANDLERS, LIFT_RATES, Lifts } from './lifts.js';
import { Logins, loginKey } from './login.js';
import { MAIL_HANDLERS, MAIL_RATES, Mails } from './mails.js';
import { POST_HANDLERS, POST_RATES, Posts } from './posts.js';
import { FEED_HANDLERS, FEED_RATES, Feed, FEED_PIC_BYTES } from './feed.js';
import { clean } from './text.js';
import { TEXT_HANDLERS, TEXT_RATES, Texts } from './texts.js';
import { PLAY_HANDLERS, PLAY_RATES, Play } from './play/index.js';
import { VEIL } from './play/hide.js';
import { PIC_BYTES, VIDEO_BYTES, Pics, durOf, isPid, side } from './pics.js';
import { TV_HANDLERS, TV_RATES, Tvs } from './tv.js';
import { READ_HANDLERS, READ_RATES, setRead } from './reads.js';
import { PHONE_HANDLERS, PHONE_RATES } from './phones.js';
import { SPEAKER_HANDLERS, SPEAKER_RATES, Speakers } from './speakers.js';
import { Records } from './records.js';
import { XPost, X_IMAGE_MAX } from './x.js';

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
const MESSAGE_BYTES = 4608; // 메일(제목 40자, 본문 1000자)이 모두 4바이트 글자여도 들어간다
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
const VISITS_KEPT = 100;
const VISIT_GAP = 30_000;
const WISHES_KEPT = 300; // 새해 다짐
const REACH = 300; // 물건을 내려놓고 집을 수 있는 거리(cm)
const CHEER_REACH = 400;
const SWITCHES = 40; // 한 층의 전등 스위치 수
const ALL_PER_10S = 40; // 전체 말하기는 사옥을 통틀어 10초에 이만큼까지
const SEATS = 300; // 의자 번호 범위
const CHEERS = ['toast', 'five'];
// 그림을 올릴 수 있는 자리 전부: 동작, 신분 서류, 물건, 커스텀 이모티콘(도장), 커스텀 변신(앞/뒤)
const SLOTS = {
  ...SPRITES,
  ...PAPERS,
  ...Object.fromEntries(THINGS.map((k) => [k, '물건'])),
  ...Object.fromEntries(STICKERS.map((k) => [k, '이모티콘'])),
  ...Object.fromEntries(MORPH_SLOTS.map((k) => [k, '변신'])),
};
const RATES = {
  move: [12, 1000], pose: [4, 1000], chat: [5, 10_000], emote: [3, 1000],
  take: [12, 1000], cheer: [2, 1000], sw: [3, 1000], offer: [4, 5000], // offer 는 상대 화면에 창을 띄운다
  wishes: [3, 10_000], wish: [3, 5000],
  notes: [3, 10_000], // 저장된 것을 통째로 읽으므로 더 엄하게
  visits: [6, 10_000], visit: [4, 10_000], unvisit: [6, 10_000],
  cam: [6, 5000],
  ...BOARD_RATES,
  ...LIFT_RATES,
  ...POST_RATES,
  ...FEED_RATES,
  ...TEXT_RATES,
  ...MAIL_RATES,
  ...PLAY_RATES,
  ...TV_RATES,
  ...READ_RATES,
  ...PHONE_RATES,
  fl: [16, 4000],
  morph: [24, 4000],
  ...SPEAKER_RATES,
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
  x_off: [503, '이 서버에서는 X 자동 첨부 기능이 꺼져 있어요.'],
  x_auth: [401, 'X 계정을 먼저 연결해 주세요.'],
  x_url: [400, '링크(URL)가 들어간 글은 자동 첨부로 올릴 수 없어요. 링크를 지우거나 X 창으로 열어 주세요.'],
  x_budget: [429, '오늘 사옥의 자동 첨부 트윗 한도를 다 썼어요. X 창으로 열기를 이용해 주세요.'],
  x_mine: [429, '오늘 내 자동 첨부 트윗 한도를 다 썼어요. X 창으로 열기를 이용해 주세요.'],
  x_credit: [402, 'X Developer 콘솔에 API 크레딧이 부족해요. 크레딧을 충전하거나 X 창으로 열어 주세요.'],
  x_denied: [403, 'X에서 게시 권한을 거절했어요. 다시 연결하거나 X 창으로 열어 주세요.'],
  x_rate: [429, 'X 게시 한도에 도달했어요. 잠시 뒤에 다시 시도하거나 X 창으로 열어 주세요.'],
  x_fail: [502, 'X에 올리지 못했어요. 잠시 뒤에 다시 시도하거나 X 창으로 열어 주세요.'],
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
const ENC = new TextEncoder();
const DEC = new TextDecoder();
const MOVE_SET = new Set(Object.keys(MOVES).map(Number));
const SPRITE_KEYS = Object.keys(SPRITES);
const SPRITE_PACK_SQL = `SELECT state, ver, mime, img FROM sprites WHERE user_id = ? AND state IN (${SPRITE_KEYS.map(() => '?').join(',')})`;
const PACK_SYNC_MAX = 1_000_000;
const PACK_CACHE_ITEM_MAX = 512 * 1024;
const PACK_CACHE_BYTES = 8 * 1024 * 1024;
const sha256 = async (text) => crypto.subtle.digest('SHA-256', ENC.encode(text));
const sha256Hex = async (text) => hex(await sha256(text));

const sameRefs = (a, b) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
};

function evictOldest(map, keep) {
  let drop = map.size - keep;
  if (drop <= 0) return;
  for (const k of map.keys()) {
    map.delete(k);
    if ((drop -= 1) <= 0) break;
  }
}

function personJson(head, a) {
  let out = `${head},"f":${JSON.stringify(a.f)},"x":${a.x},"y":${a.y},"z":${a.z},"h":${a.h},"a":${a.p == null ? 'null' : JSON.stringify(a.p)}`;
  if (a.s != null) out += `,"s":${a.s}`;
  if (a.d) out += `,"d":${JSON.stringify(a.d)}`;
  if (a.r) out += `,"r":${JSON.stringify(a.r)}`;
  if (a.ph) out += `,"ph":${JSON.stringify(a.ph)}`;
  if (a.fl) out += ',"fl":1';
  if (a.mf) out += `,"mf":${JSON.stringify(a.mf)}`;
  if (a.lc != null) out += `,"lc":${a.lc}`;
  return `${out},"i":${a.i == null ? 'null' : JSON.stringify(a.i)},"u":${a.u ?? 0}}`;
}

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
  const at = (offset, sig) => bytes.byteLength >= offset + sig.length && sig.every((b, i) => bytes[offset + i] === b);
  if (at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (at(0, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50])) return 'image/webp';
  if (at(0, [0x1a, 0x45, 0xdf, 0xa3])) return 'video/webm';
  if (bytes.byteLength >= 12 && at(4, [0x66, 0x74, 0x79, 0x70])) return 'video/mp4';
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

// 문자용 사진(JPEG) 또는 동영상(MP4/WebM)
async function readMedia(form) {
  const file = form.get('img');
  const [w, h] = [side(form.get('w')), side(form.get('h'))];
  const img = file instanceof Blob ? new Uint8Array(await file.arrayBuffer()) : null;
  const mime = img ? sniff(img) : null;
  if (!img || !w || !h || (mime !== 'image/jpeg' && mime !== 'video/mp4' && mime !== 'video/webm')) throw new Fail('image');
  const max = mime === 'image/jpeg' ? PIC_BYTES : VIDEO_BYTES;
  if (img.byteLength > max) throw new Fail('too_large');
  return { img, w, h, mime, dur: mime === 'image/jpeg' ? 0 : durOf(form.get('dur')) };
}

async function readJson(request, max = 4096) {
  const body = await readBody(request, max);
  try {
    const data = JSON.parse(DEC.decode(body));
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
  const ok = entries.length <= 28 && entries.every(([k, v]) => /^[a-zA-Z]{1,12}$/.test(k)
    && (k === 'dir' ? /^[lfr-]{1,24}$/.test(v)
      : k === 'adj' ? typeof v === 'string' && v.length <= 360 && /^([a-z0-9]{2,10}:\d{2,3},-?\d{1,3},-?\d{1,3}(;|$))*$/.test(v)
      : typeof v === 'string' ? /^#[0-9a-fA-F]{6}$/.test(v) : Number.isInteger(v) && v >= 0 && v <= 99));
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

const hydrateDrop = (d) => {
  d._i = JSON.parse(d.i);
  d._out = { id: d.id, f: d.f, x: d.x, y: d.y, z: d.z, h: d.h, i: d._i, u: d.u, by: d.by_id, at: d.at };
  return d;
};
const toDrop = (d) => d._out || hydrateDrop(d)._out;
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

const place = (a) => ({ f: a.f, x: a.x, y: a.y, z: a.z, h: a.h, a: a.p, ...(a.s == null ? {} : { s: a.s }), ...(a.d ? { d: a.d } : {}), ...(a.r ? { r: a.r } : {}), ...(a.ph ? { ph: a.ph } : {}), ...(a.fl ? { fl: 1 } : {}), ...(a.mf ? { mf: a.mf } : {}), ...(a.lc == null ? {} : { lc: a.lc }) });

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
    this.wsMeta = new WeakMap(); // 접속별 상태·속도 제한 묶음 {a, flood, rates, msgHit, entry}
    this.off = new Map(); // 층마다 꺼진 전등 스위치 번호. 잠들면 모두 켜진 것으로 돌아간다.
    this.online = new Map(); // 인증을 마친 접속 {id: {ws, a, q}}
    this.byFloor = new Map(); // 층별 접속 {층: Set(entry)}
    this.byCam = new Map(); // CCTV 로 보는 층별 접속 {층: Set(entry)}
    this.byLift = [new Set(), new Set()]; // 엘리베이터 호기별 탑승 접속
    this.pending = new Set(); // 인증 전 접속
    this.dirty = new Set(); // 위치가 바뀌었지만 attachment 에 아직 안 적은 접속
    this.moves = new Map(); // 곧 보낼 움직임 {층: Map(id -> [id, x, y, z, h, a])}
    this.queued = []; // 묶음 전송 대기 중인 접속 목록
    this.pockets = new Map(); // 나간 사람의 주머니 {id: JSON}. 저장하고 나면 지운다
    this.bagDirty = new Map(); // 주머니를 아직 저장하지 않은 사람 {id: 바뀐 때}
    this.bagTrades = new Set(); // 물건을 건네 주고받아 아직 저장하지 않은 사람
    this.savedBags = new Map(); // DB 에 저장된 주머니 사본 {id: JSON}
    this.userRows = new Map(); // users 행 사본 {id: row}
    this.profiles = new Map(); // 남에게 보이는 프로필. publishProfile 과 deleteUser 가 맞춘다.
    this.profileHeads = new Map(); // 프로필 JSON 앞부분(닫는 } 제외)
    this.packs = new Map(); // 그림 묶음의 머리 {id: {v, head, list, size}}
    this.packData = new Map(); // 자주 받는 그림 묶음 본문 LRU {id: {v, buf}}
    this.packDataBytes = 0;
    this.salt = null;
    this.alarmAt = undefined;
    this.shareCount = null;
    // 처음 쓸 때 저장소에서 읽는 것들. null 이면 아직 안 읽었다.
    this.drops = null; // {번호: 저장된 행}
    this.dropsCache = null;
    this.oldestDropAt = Infinity;
    this.notes = null;
    this.wishes = null;
    this.visits = null;
    this.boards = new Boards(this);
    this.posts = new Posts(this);
    this.feed = new Feed(this);
    this.texts = new Texts(this, clean);
    this.mails = new Mails(this);
    this.pics = new Pics(this);
    this.play = new Play(this);
    this.lifts = new Lifts(this);
    this.tvs = new Tvs(this);
    this.speakers = new Speakers(this);
    this.logins = new Logins(this, WRITES_MAX);
    this.records = new Records(this);
    this.x = new XPost(this);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.spent = { day: today(), w: 0, r: 0 };
    this.unsaved = 0; // spent 를 저장한 뒤로 늘어난 쓰기 횟수
    this.migrate();
    const spent = JSON.parse(this.row("SELECT v FROM meta WHERE k = 'spent'")?.v || 'null');
    if (spent?.day === this.spent.day) for (const k of ['w', 'r']) this.spent[k] += spent[k];
    for (const ws of ctx.getWebSockets()) {
      const a = this.state(ws);
      if (!a || a.dead || ws.readyState !== 1) continue;
      if (a.f === VEIL) Object.assign(a, { f: a.hf || '1F', hf: undefined, v: null }); // 숨바꼭질은 메모리에만 있어서, 깨어나면 끝난 것이다
      if (a.id) this.addOnline(ws, a);
      else this.pending.add(ws);
    }
    this.lifts.wake();
  }

  floorSet(f) {
    let set = this.byFloor.get(f);
    if (!set) this.byFloor.set(f, set = new Set());
    return set;
  }

  camSet(f) {
    let set = this.byCam.get(f);
    if (!set) this.byCam.set(f, set = new Set());
    return set;
  }

  addOnline(ws, a) {
    const entry = { ws, a, q: null };
    this.online.set(a.id, entry);
    this.floorSet(a.f).add(entry);
    if (a.v) this.camSet(a.v).add(entry);
    if (a.lc === 0 || a.lc === 1) this.byLift[a.lc].add(entry);
    const meta = this.metaOf(ws);
    meta.entry = entry;
    meta.msgHit = null;
    return entry;
  }

  setFloor(entry, f) {
    if (entry.a.f === f) return;
    this.byFloor.get(entry.a.f)?.delete(entry);
    entry.a.f = f;
    this.floorSet(f).add(entry);
  }

  setCam(id, f) {
    const entry = this.online.get(id);
    if (!entry) return;
    if (entry.a.v === f) return;
    if (entry.a.v) this.byCam.get(entry.a.v)?.delete(entry);
    entry.a.v = f;
    if (f) this.camSet(f).add(entry);
  }

  setLift(id, lc) {
    const entry = this.online.get(id);
    if (!entry) return;
    if (entry.a.lc === lc) return;
    if (entry.a.lc === 0 || entry.a.lc === 1) this.byLift[entry.a.lc].delete(entry);
    entry.a.lc = lc;
    if (lc === 0 || lc === 1) this.byLift[lc].add(entry);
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
      'CREATE TABLE IF NOT EXISTS visits (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, m TEXT NOT NULL, at INTEGER NOT NULL)', // 1층 방문록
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
    this.feed.migrate();
    this.texts.migrate();
    this.mails.migrate();
    this.pics.migrate();
    this.play.migrate();
    this.tvs.migrate();
    this.logins.migrate();
    this.records.migrate();
    this.x.migrate();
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
    if (this.dirty.size) {
      for (const ws of this.dirty) {
        const a = this.state(ws);
        if (a) ws.serializeAttachment(a);
      }
      this.dirty.clear();
    }
    this.boards.save();
    this.texts.save();
    this.tvs.save();
    if (this.bagDirty.size) {
      if (Date.now() - Math.min(...this.bagDirty.values()) >= BAG_MS) this.saveBags();
      else this.tidyLater();
    }
    if (!this.unsaved) return;
    this.spent.w += 1; // 아래의 쓰기 자신(ON CONFLICT DO UPDATE 는 1행)
    this.unsaved = 0;
    this.sql.exec("INSERT INTO meta (k, v) VALUES ('spent', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", JSON.stringify(this.spent));
  }

  row(query, ...args) {
    return this.rows(query, ...args)[0] || null;
  }

  cacheUser(u) {
    if (!u) return null;
    if (this.userRows.size > 3000) evictOldest(this.userRows, 2500);
    this.userRows.set(u.id, u);
    return u;
  }

  cacheProfile(profile) {
    if (this.profiles.size > 3000) {
      evictOldest(this.profiles, 2500);
      evictOldest(this.profileHeads, 2500);
    }
    this.profiles.set(profile.id, profile);
    this.profileHeads.set(profile.id, JSON.stringify(profile).slice(0, -1));
    return profile;
  }

  invalidateUser(id) {
    this.userRows.delete(id);
    this.dropPackCache(id);
  }

  dropPackCache(id) {
    this.packs.delete(id);
    const cached = this.packData.get(id);
    if (cached) {
      this.packDataBytes -= cached.buf.byteLength;
      this.packData.delete(id);
    }
  }

  userById(id) {
    const cached = this.userRows.get(id);
    if (cached) return cached;
    return this.cacheUser(this.row(`SELECT ${PROFILE_COLS} FROM users WHERE id = ?`, id));
  }

  // 남에게 보이는 프로필들 {id: 프로필}. 없는 사람은 빠진다.
  profilesOf(ids) {
    const missing = [];
    let seen = null;
    for (let i = 0; i < ids.length; i += 1) {
      const id = ids[i];
      if (this.profiles.has(id)) continue;
      if (!seen) seen = new Set();
      if (!seen.has(id)) {
        seen.add(id);
        missing.push(id);
      }
    }
    if (missing.length) {
      for (const u of this.rows(`SELECT ${PROFILE_COLS} FROM users WHERE id IN (SELECT value FROM json_each(?))`, JSON.stringify(missing))) {
        this.cacheUser(u);
        this.cacheProfile(toProfile(u));
      }
    }
    return this.profiles;
  }

  profile(id) {
    let p = this.profiles.get(id);
    if (!p) {
      const u = this.userById(id);
      if (u) p = this.cacheProfile(toProfile(u));
    }
    return p || null;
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
      // now: 모두의 시계를 맞춘다. tube: 유튜브 검색이 되나(열쇠가 있나). login: 아이디와 비밀번호를 쓸 수 있나. records: 기록이 기기를 따라가나. x: X 직접 이미지 트윗이 되나
      const records = await this.records.able();
      return json({ ver: this.env.CF_VERSION_METADATA?.id || '', needCode: Boolean(this.env.STAFF_CODE), online: this.online.size, now: Date.now(), tube: Boolean(this.env.YOUTUBE_KEY), login: this.logins.able(), records, x: this.x.able() });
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
    if (path === '/api/x' || path.startsWith('/api/x/')) return this.xRoute(request, path, method, url);
    if ((m = path.match(/^\/api\/share\/([a-z0-9]{12})\.jpg$/)) && method === 'GET') {
      const s = this.shareRow(m[1], 's.img, s.mime');
      if (!s) throw new Fail('not_found');
      return imageResponse(s.img, s.mime, 'public, max-age=3600');
    }
    if (path === '/api/pic' && method === 'POST') return this.sendPic(request, await this.auth(request));
    if (path === '/api/feed/pic' && method === 'POST') return this.uploadFeedPic(request, await this.auth(request));
    if ((m = path.match(/^\/api\/feed\/pic\/([a-z0-9]{16})$/)) && method === 'GET') {
      await this.auth(request);
      const media = this.feed.getPic(m[1]);
      if (!media) throw new Fail('not_found');
      return imageResponse(media.buf, media.mime, 'private, max-age=1800');
    }
    if ((m = path.match(/^\/api\/pic\/([a-z0-9]{16})$/)) && method === 'GET') {
      const media = this.pics.get(m[1], (await this.auth(request)).id);
      if (typeof media === 'string') throw new Fail(media);
      return imageResponse(media.buf, media.mime, 'private, max-age=600'); // 가려지거나 지워진 사진·동영상이 기기에 오래 남지 않게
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
  tooMany(key, max, span = MINUTE, now = Date.now()) {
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
    if (!this.salt) {
      this.salt = this.row("SELECT v FROM meta WHERE k = 'salt'")?.v;
      if (!this.salt) {
        this.rows("INSERT OR IGNORE INTO meta (k, v) VALUES ('salt', ?)", randomId(24));
        this.salt = this.row("SELECT v FROM meta WHERE k = 'salt'").v;
      }
    }
    return sha256Hex(`${this.salt}:${ipKey(request.headers.get('cf-connecting-ip') || 'local')}`);
  }

  checkTries(h) {
    if (this.row('SELECT COUNT(*) AS n FROM tries WHERE h = ? AND at >= ?', h, Date.now() - HOUR).n >= JOIN_PER_HOUR) throw new Fail('rate');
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
    const created = Date.now();
    this.rows(
      `INSERT INTO users (id, name, handle, handle_key, dept, gen, rank, motto, no, look, things, token_hash, created)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, f.name, f.handle, key, f.dept, f.gen, f.rank, f.motto, f.no, f.look, f.things, tokenHash, created,
    );
    const row = this.cacheUser({
      id, name: f.name, handle: f.handle, dept: f.dept, gen: f.gen, rank: f.rank, motto: f.motto, no: f.no,
      look: f.look, things: f.things, sp: '{}', hidden: 0, banned: 0,
    });
    this.savedBags.set(id, '');
    this.logins.cacheToken(tokenHash, id, false);
    if (own) this.logins.set(id, own.key, own.pw);
    else this.logins.cacheKey(id, '');
    await this.recordTry(h);
    return json({ token, profile: this.cacheProfile(toProfile(row)), login: own?.key || '' });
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
    const row = this.cacheUser({ ...current, name: f.name, handle: f.handle, dept: f.dept, gen: f.gen, rank: f.rank, motto: f.motto, no: f.no, look: f.look, things: f.things });
    const profile = toProfile(row);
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
    this.invalidateUser(id);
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
  // 작은 묶음은 쿼리 한 번으로 모아 보내고 자주 찾는 묶음은 8MB 안에서 기억한다. 큰 묶음은 하나씩 흘려보낸다.
  pack(id, url) {
    const sp = this.profile(id)?.sp || {};
    const v = packKey(sp);
    if (!v) throw new Fail('not_found');
    const cache = url.searchParams.get('v') === v ? 'public, max-age=604800' : 'no-cache';
    const hit = this.packData.get(id);
    if (hit?.v === v) {
      this.packData.delete(id);
      this.packData.set(id, hit);
      return imageResponse(hit.buf, 'application/octet-stream', cache);
    }
    let pack = this.packs.get(id);
    let fetched = null;
    if (pack?.v !== v) {
      fetched = new Map();
      for (const s of this.rows(SPRITE_PACK_SQL, id, ...SPRITE_KEYS)) {
        if (s.img && sp[s.state] === s.ver) fetched.set(s.state, s);
      }
      const states = SPRITE_KEYS.filter((k) => sp[k] && fetched.has(k));
      const list = states.map((k) => [k, fetched.get(k).mime, fetched.get(k).img.byteLength]);
      const text = ENC.encode(JSON.stringify(list));
      const head = new Uint8Array(4 + text.length);
      new DataView(head.buffer).setUint32(0, text.length, true);
      head.set(text, 4);
      if (this.packs.size > 1000) evictOldest(this.packs, 800);
      this.packs.set(id, pack = { v, head, list, size: list.reduce((sum, [, , n]) => sum + n, head.length) });
    }
    if (pack.size <= PACK_SYNC_MAX) {
      if (!fetched) {
        fetched = new Map();
        for (const s of this.rows(SPRITE_PACK_SQL, id, ...SPRITE_KEYS)) {
          if (s.img && sp[s.state] === s.ver) fetched.set(s.state, s);
        }
      }
      const buf = new Uint8Array(pack.size);
      buf.set(pack.head, 0);
      let at = pack.head.length;
      let ok = true;
      for (const [state, , n] of pack.list) {
        const img = fetched.get(state)?.img;
        if (!img || img.byteLength !== n) {
          ok = false;
          break;
        }
        buf.set(new Uint8Array(img), at);
        at += n;
      }
      if (ok && at === pack.size) {
        if (pack.size <= PACK_CACHE_ITEM_MAX) {
          if (hit) this.packDataBytes -= hit.buf.byteLength;
          this.packData.delete(id);
          while (this.packDataBytes + buf.byteLength > PACK_CACHE_BYTES && this.packData.size) {
            const [oldId, old] = this.packData.entries().next().value;
            this.packData.delete(oldId);
            this.packDataBytes -= old.buf.byteLength;
          }
          this.packData.set(id, { v, buf });
          this.packDataBytes += buf.byteLength;
        }
        return imageResponse(buf, 'application/octet-stream', cache);
      }
    }
    const { readable, writable } = new FixedLengthStream(pack.size);
    this.ctx.waitUntil(this.writePack(writable, id, sp, pack).catch(() => {})); // 받다가 끊은 것
    return imageResponse(readable, 'application/octet-stream', cache);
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
    // 화이트보드 신고는 어느 판인지, 게시판 신고는 어느 글·댓글인지, 메일 신고는 어느 메일인지, 벽 화면 신고는 무엇인지 적는다. 이미 신고한 사원이면 앞의 사유 뒤에 붙인다
    const cmtTitle = body.comment ? this.posts.commentOf(body.comment, target.id) : null;
    const title = cmtTitle === null && body.post ? this.posts.titleOf(body.post, target.id) : null;
    const mail = this.mails.flag(body.mail, target.id, me.id, clean(body.reason, 100));
    const where = isBoard(body.board) ? `[화이트보드 ${BOARDS[body.board].name}] ` : cmtTitle !== null ? `[게시판 댓글${cmtTitle ? ` "${cmtTitle}"` : ''}] ` : title ? `[게시판 "${title}"] ` : mail ? `[메일 "${mail}"] `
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
      this.invalidateUser(target.id);
      this.purgeThings(target.id);
      this.boards.purge(target.id);
      this.posts.hide(target.id);
      this.tvs.hide(target.id);
      this.publishProfile(toProfile(this.userById(target.id)));
    }
    return json({ ok: true });
  }

  // 문자로 사진(JPEG) 또는 동영상(MP4/WebM)을 보낸다. multipart: to, m(선택), w, h, dur(동영상 선택), img
  async sendPic(request, me) {
    const form = await readForm(request, VIDEO_BYTES + FORM_BYTES);
    const { img, w, h, mime, dur } = await readMedia(form);
    const to = form.get('to');
    const isVid = mime.startsWith('video/');
    const message = this.pics.refusal(this.stillHere(me.id), isVid) || this.texts.refusal(me.id, to);
    if (message) return json({ error: 'dm', message }, 409);
    if (!this.pics.room(img.byteLength)) throw new Fail('storage');
    const pic = isVid ? [randomId(16), w, h, 'v', dur] : [randomId(16), w, h];
    const m = this.texts.tidyText(form.get('m'));
    this.pics.add(pic[0], me.id, to, img, mime);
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
      out = await this.tvs.tube.find(me, url.searchParams.get('q'), { cat: url.searchParams.get('cat') || '' });
    } else if (path === '/api/tube/chart' && method === 'GET' && this.env.YOUTUBE_KEY) {
      out = await this.tvs.tube.chart();
    } else if (path === '/api/tube/playlist' && method === 'GET' && this.env.YOUTUBE_KEY) {
      out = await this.tvs.tube.playlist(me, url.searchParams.get('list'));
    } else if (path === '/api/tube/look' && method === 'GET') {
      const v = url.searchParams.get('v') || '';
      if (!/^[\w-]{11}$/.test(v)) throw new Fail('bad_request');
      if (this.tooMany(`tubelook:${me.id}`, 30, MINUTE)) throw new Fail('rate');
      out = await this.tvs.tube.look(v);
    } else {
      throw new Fail('not_found');
    }
    return out.no ? json({ error: 'tv', message: out.no }, out.status) : json(out);
  }

  async xRoute(request, path, method, url) {
    if (path === '/api/x/callback' && method === 'GET') return this.x.callback(url);
    const me = await this.auth(request);
    if (path === '/api/x/status' && method === 'GET') return json(this.x.status(me.id));
    if (path === '/api/x/start' && method === 'POST') {
      const r = await this.x.start(me, url.origin);
      if (r.error) throw new Fail(r.error);
      return json(r);
    }
    if (path === '/api/x' && method === 'DELETE') return json(await this.x.disconnect(me));
    if (path === '/api/x/tweet' && method === 'POST') {
      const form = await readForm(request, X_IMAGE_MAX + FORM_BYTES);
      const file = form.get('img');
      let img = null;
      let mime = null;
      if (file instanceof Blob && file.size > 0) {
        if (file.size > X_IMAGE_MAX) throw new Fail('too_large');
        img = new Uint8Array(await file.arrayBuffer());
        mime = sniff(img);
        if (mime !== 'image/jpeg' && mime !== 'image/png') throw new Fail('image');
      }
      const text = typeof form.get('text') === 'string' ? form.get('text') : '';
      this.stillHere(me.id);
      const r = await this.x.tweet(me, { text, img, mime });
      if (r.error) throw new Fail(r.error, r.text);
      return json(r);
    }
    throw new Fail('not_found');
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
    const trimmed = this.rows(
      `DELETE FROM shares WHERE sid IN (
         SELECT sid FROM shares WHERE user_id = ? ORDER BY at DESC, rowid DESC LIMIT -1 OFFSET ?) RETURNING sid`,
      me.id, SHARES_KEPT,
    ).length;
    if (this.shareCount === null) this.shareCount = this.row('SELECT COUNT(*) AS n FROM shares').n;
    else this.shareCount += 1 - trimmed;
    if (this.shareCount > SHARES_ALL) {
      const over = this.shareCount - SHARES_ALL;
      this.rows('DELETE FROM shares WHERE sid IN (SELECT sid FROM shares ORDER BY at, rowid LIMIT ?)', over);
      this.shareCount = SHARES_ALL;
    }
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
      return json({
        list: [
          ...this.noteList(),
          ...this.allWishes().map(({ by, ...n }) => ({ ...n, id: `wish:${by}`, wish: true })),
          ...this.allVisits().map(({ by, ...n }) => ({ ...n, id: `visit:${n.id}`, visit: true })),
        ].sort((a, b) => a.at - b.at),
      });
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
    if (path === '/api/admin/mails' && method === 'GET') return json({ list: this.mails.reported() });
    if (path === '/api/admin/delete-mail' && method === 'POST') {
      const { id } = await readJson(request);
      if (!Number.isInteger(id)) throw new Fail('bad_request');
      this.mails.wipe(id);
      return json({ ok: true });
    }
    if (path === '/api/admin/pics' && method === 'GET') return json({ list: this.pics.reported() });
    if ((m = path.match(/^\/api\/admin\/pic\/([a-z0-9]{16})$/)) && method === 'GET') {
      const media = this.pics.image(m[1]);
      if (!media) throw new Fail('not_found');
      return imageResponse(media.buf, media.mime, 'no-store');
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
      if (typeof body.id === 'string' && body.id.startsWith('visit:')) {
        const vid = Number(body.id.slice(6));
        if (!Number.isInteger(vid) || vid <= 0) throw new Fail('bad_request');
        this.rows('DELETE FROM visits WHERE id = ?', vid);
        this.visits = null;
        this.broadcast({ t: 'unvisit', id: vid });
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
      this.feed.hide(id, false);
      this.tvs.hide(id, false);
    } else if (action === 'hide') {
      this.rows('UPDATE users SET hidden = 1 WHERE id = ?', id);
      this.purgeThings(id);
      this.boards.purge(id);
      this.posts.hide(id);
      this.feed.hide(id);
      this.tvs.hide(id);
    } else if (action === 'ban') {
      if (user.handle_key) this.rows('INSERT OR IGNORE INTO bans (handle_key, at) VALUES (?, ?)', user.handle_key, Date.now());
      this.rows('UPDATE users SET banned = 1 WHERE id = ?', id);
      this.disconnect(id, '이용이 제한된 계정이에요.');
      this.purgeThings(id);
      this.boards.purge(id);
      this.posts.hide(id);
      this.feed.hide(id);
      this.tvs.hide(id);
    } else {
      throw new Fail('bad_request');
    }
    this.invalidateUser(id);
    this.visits = null;
    this.publishProfile(toProfile(this.userById(id)));
  }

  deleteUser(id, message) {
    this.disconnect(id, message);
    this.purgeThings(id);
    this.boards.purge(id);
    this.posts.purgeUser(id);
    this.feed.purgeUser(id);
    this.tvs.purge(id);
    this.texts.purge(id);
    this.mails.purge(id);
    this.play.forget(id);
    this.clearDrops((d) => d.by_id === id);
    this.rows('DELETE FROM reports WHERE target = ? OR reporter = ?', id, id);
    this.rows('DELETE FROM shares WHERE user_id = ?', id);
    this.shareCount = null;
    this.rows('DELETE FROM sprites WHERE user_id = ?', id);
    this.rows('DELETE FROM notes WHERE user_id = ?', id);
    this.rows('DELETE FROM wishes WHERE user_id = ?', id);
    this.rows('DELETE FROM visits WHERE user_id = ?', id);
    this.visits = null;
    this.logins.purge(id);
    this.records.purge(id);
    this.x.purge(id);
    this.rows('DELETE FROM users WHERE id = ?', id);
    this.userRows.delete(id);
    this.profiles.delete(id);
    this.profileHeads.delete(id);
    this.pockets.delete(id);
    this.savedBags.delete(id);
    this.bagDirty.delete(id);
    this.bagTrades.delete(id);
    this.dropPackCache(id);
    this.notes = null;
    this.wishes = null;
    this.visits = null;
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
    if (this.online.size + this.pending.size >= MAX_SOCKETS) throw new Fail('full');
    let pendingCount = 0;
    for (const ws of this.pending) {
      const a = this.state(ws);
      if (a && !a.id && !a.dead && ws.readyState === 1 && a.ip === ip) pendingCount += 1;
    }
    if (pendingCount >= PENDING_PER_IP) throw new Fail('rate');
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    this.pending.add(server);
    this.save(server, { since: Date.now(), ip });
    await this.wakeAt(Date.now() + HELLO_MS);
    return new Response(null, { status: 101, webSocket: client });
  }

  metaOf(ws) {
    let m = this.wsMeta.get(ws);
    if (!m) this.wsMeta.set(ws, m = { a: null, flood: null, rates: null, msgHit: null, entry: null });
    return m;
  }

  // 접속 상태는 잠들었다 깨도 남도록 attachment 에 두고, 깨어 있는 동안에는 사본을 쓴다.
  state(ws) {
    const m = this.metaOf(ws);
    if (!m.a) m.a = ws.deserializeAttachment();
    return m.a;
  }

  save(ws, a) {
    this.metaOf(ws).a = a;
    this.dirty.delete(ws);
    ws.serializeAttachment(a);
  }

  async wakeAt(time) {
    if (this.alarmAt === undefined) this.alarmAt = await this.ctx.storage.getAlarm();
    if (this.alarmAt === null || time < this.alarmAt) await this.setAlarm(time);
  }

  async setAlarm(time) {
    this.alarmAt = time;
    this.count(1); // 알람 하나도 한 행 쓴 것으로 친다
    await this.ctx.storage.setAlarm(time);
  }

  async alarm() {
    this.alarmAt = null;
    const now = Date.now();
    this.dropStale();
    this.rows('DELETE FROM tries WHERE at < ?', now - HOUR);
    await this.records.sweep();
    let next = Infinity;
    for (const ws of this.pending) {
      const a = this.state(ws);
      if (a && !a.id && !a.dead) next = Math.min(next, a.since + HELLO_MS);
    }
    const oldest = this.row('SELECT MIN(at) AS at FROM tries').at;
    if (oldest !== null) next = Math.min(next, oldest + HOUR + 1000);
    if (next !== Infinity) await this.setAlarm(Math.max(next, now + HELLO_MS));
  }

  dropStale() {
    if (!this.pending.size) return;
    const limit = Date.now() - HELLO_MS;
    for (const ws of [...this.pending]) {
      const a = this.state(ws);
      if (!a || a.id || a.dead || ws.readyState !== 1) this.pending.delete(ws);
      else if (a.since <= limit) this.shut(ws, 4001, 'hello timeout');
    }
  }

  // 인증을 마치고 살아 있는 접속들
  people() {
    const list = [];
    for (const p of this.online.values()) if (p.ws.readyState === 1) list.push(p);
    return list;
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
    const entry = this.wsMeta.get(ws)?.entry;
    const list = entry?.q;
    if (list) {
      entry.q = null;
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
  post(p, text, schedule = true) {
    if (!p.a.b) {
      this.write(p.ws, text);
      return false;
    }
    if (p.q) p.q.push(text);
    else {
      p.q = [text];
      this.queued.push(p);
    }
    if (schedule) this.tickLater();
    return true;
  }

  // cams 면 그 층을 CCTV 로 보는 사람(a.v)에게도 보낸다. 제 층은 볼 수 없으므로 같은 것이 두 번 가지 않는다.
  broadcast(message, { floor, except, cams } = {}) {
    const text = JSON.stringify(message);
    let queued = false;
    if (!floor) {
      for (const p of this.online.values()) {
        if (p.ws !== except && p.ws.readyState === 1 && this.post(p, text, false)) queued = true;
      }
    } else {
      const onFloor = this.byFloor.get(floor);
      if (onFloor) {
        for (const p of onFloor) {
          if (p.ws !== except && p.ws.readyState === 1 && this.post(p, text, false)) queued = true;
        }
      }
      if (cams) {
        const onCam = this.byCam.get(floor);
        if (onCam) {
          for (const p of onCam) {
            if (p.ws !== except && p.ws.readyState === 1 && this.post(p, text, false)) queued = true;
          }
        }
      }
    }
    if (queued) this.tickLater();
  }

  tickLater() {
    this.tickTimer ??= setTimeout(() => {
      for (const [f, list] of this.moves) if (list.size) this.flushMoves(f);
      this.tickTimer = null; // 위에서 다시 걸지 않게 여기서 비운다
      const queued = this.queued;
      this.queued = [];
      const cache = [];
      for (let i = 0; i < queued.length; i += 1) {
        const p = queued[i];
        const list = p.q;
        if (!list) continue;
        p.q = null;
        if (list.length === 1) {
          this.write(p.ws, list[0]);
          continue;
        }
        let joined = null;
        for (let j = 0; j < cache.length; j += 1) {
          if (sameRefs(cache[j][0], list)) {
            joined = cache[j][1];
            break;
          }
        }
        if (joined === null) {
          joined = `[${list.join()}]`;
          if (cache.length < 8) cache.push([list, joined]);
        }
        this.write(p.ws, joined);
      }
    }, TICK_MS);
  }

  flushOut(ws) {
    const entry = this.wsMeta.get(ws)?.entry;
    const list = entry?.q;
    if (!list) return;
    entry.q = null;
    this.write(ws, list.length === 1 ? list[0] : `[${list.join()}]`);
  }

  // ---------- 움직임 묶음 ----------

  // 층마다 모았다가 TICK_MS 뒤에 한 번에 보낸다. 사람마다 마지막 값만 남는다.
  queueMove(a, move) {
    let list = this.moves.get(a.f);
    if (!list) this.moves.set(a.f, list = new Map());
    const slot = list.get(a.id);
    if (slot) {
      slot[1] = a.x;
      slot[2] = a.y;
      slot[3] = a.z;
      slot[4] = a.h;
      slot[5] = move;
    } else {
      list.set(a.id, [a.id, a.x, a.y, a.z, a.h, move]);
    }
    this.tickLater();
  }

  flushMoves(f) {
    const list = this.moves.get(f);
    if (!list?.size) return;
    const values = [...list.values()];
    list.clear();
    this.broadcast({ t: 'moves', l: values }, { floor: f, cams: true });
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

  // 다른 층의 이동은 받지 못했으므로, 새 층에 있는 사람들의 현재 위치와 자세를 알려 준다.
  showFloor(ws, f) {
    const entry = this.wsMeta.get(ws)?.entry;
    if (!entry) return;
    let queued = false;
    for (const p of this.floorSet(f)) {
      if (p.ws !== ws && p.ws.readyState === 1 && this.post(entry, JSON.stringify({ t: 'floor', id: p.a.id, ...place(p.a) }), false)) queued = true;
    }
    if (queued) this.tickLater();
  }

  // 끝난 접속. dead 표시를 남겨서 close 이벤트가 와도 다시 처리하지 않는다.
  retire(ws) {
    this.pending.delete(ws);
    const a = this.state(ws) || {};
    a.dead = true;
    this.save(ws, a);
    const entry = a.id ? this.online.get(a.id) : null;
    if (!entry || entry.ws !== ws) return;
    entry.q = null;
    this.boards.live.delete(a.id);
    this.speakers.remove(a.id);
    if (a.g) this.pockets.set(a.id, bagText(a));
    this.online.delete(a.id);
    this.byFloor.get(a.f)?.delete(entry);
    if (a.v) this.byCam.get(a.v)?.delete(entry);
    if (a.lc === 0 || a.lc === 1) this.byLift[a.lc].delete(entry);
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
    this.cacheProfile(profile);
    this.tvs.invalidateViews();
    this.play.hunt.invalidateDone();
    this.notes = null; // 기록 목록에 이름과 부서가 들어 있다
    this.wishes = null;
    const p = this.online.get(profile.id);
    if (p) {
      const { ws, a } = p;
      a.rank = profile.rank;
      const demoted = !canEnter(a.rank, a.f === VEIL ? a.hf : a.f);
      if (a.rank !== 'staff') this.lifts.leave(ws, a, !demoted); // 예비사원은 1층까지라 탈 수 없다
      if (demoted || !canEnter(a.rank, a.v)) this.setCam(a.id, null);
      if (demoted) {
        this.dropMove(a);
        this.boards.leave(ws, a);
        this.setFloor(p, '1F');
        Object.assign(a, { z: 0, p: null, s: null, o: null, ...(a.ph && a.ph !== 'p' ? { ph: null } : {}) });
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

  // 바뀐 주머니를 저장한다. 건네기로 얽힌 사원들은 함께 저장해 갑자기 꺼져도 물건이 양쪽에 남지 않게 한다.
  // 여러 명을 저장할 때는 SQL 한 번으로 묶어 30초 정리 때의 지연 튐을 막는다.
  flushBags(ids) {
    const pairs = [];
    let left = this.writesLeft(WRITES_FUN);
    for (const id of ids) {
      if (!this.bagDirty.has(id)) continue;
      const a = this.online.get(id)?.a;
      const text = a?.g ? bagText(a) : this.pockets.get(id);
      this.bagDirty.delete(id);
      if (text === undefined) continue;
      if (this.savedBags.get(id) === text) {
        this.pockets.delete(id);
        continue;
      }
      if (left <= 0 || this.tooMany(`bag:${id}`, BAGS_PER_DAY, DAY)) continue;
      left -= 1;
      pairs.push([id, text]);
    }
    if (!pairs.length) return;
    if (pairs.length === 1) {
      this.rows('UPDATE users SET bag = ? WHERE id = ?', pairs[0][1], pairs[0][0]);
    } else {
      this.rows(
        `UPDATE users SET bag = v.bag
         FROM (SELECT json_extract(value, '$[0]') AS id, json_extract(value, '$[1]') AS bag FROM json_each(?)) AS v
         WHERE users.id = v.id`,
        JSON.stringify(pairs),
      );
    }
    if (this.savedBags.size + pairs.length > 3000) evictOldest(this.savedBags, 2500);
    for (const [id, text] of pairs) {
      this.savedBags.set(id, text);
      this.pockets.delete(id);
    }
  }

  saveBag(id) {
    if (this.bagTrades.has(id)) {
      const group = [...this.bagTrades];
      this.bagTrades.clear();
      this.flushBags(group);
    } else {
      this.flushBags([id]);
    }
  }

  saveBags() {
    const ids = [...this.bagDirty.keys()];
    this.bagTrades.clear();
    this.flushBags(ids);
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
    if (!this.drops) {
      this.drops = new Map();
      this.oldestDropAt = Infinity;
      for (const d of this.rows('SELECT * FROM drops ORDER BY id')) {
        hydrateDrop(d);
        this.drops.set(d.id, d);
        if (d.at < this.oldestDropAt) this.oldestDropAt = d.at;
      }
      this.dropsCache = null;
      this.dropsStr = null;
    }
    return this.drops;
  }

  invalidateDrops() {
    this.dropsCache = null;
    this.dropsStr = null;
    this.oldestDropAt = Infinity;
    if (this.drops) for (const d of this.drops.values()) if (d.at < this.oldestDropAt) this.oldestDropAt = d.at;
  }

  clearDrops(match) {
    const ids = [];
    for (const d of this.allDrops().values()) if (match(d)) ids.push(d.id);
    if (!ids.length) return;
    this.rows('DELETE FROM drops WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(ids));
    for (const id of ids) {
      this.drops.delete(id);
      this.broadcast({ t: 'gone', d: id });
    }
    this.invalidateDrops();
  }

  // 이 사람이 올린 물건 그림으로 된 것을 바닥과 모두의 손에서 없앤다. slot 을 주면 그 자리만.
  purgeThings(id, slot = null) {
    this.clearDrops((d) => d.owner === id && (!slot || d._i.s === slot));
    for (const { ws, a } of this.online.values()) {
      if (ws.readyState !== 1) continue;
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
    const drops = this.allDrops();
    const limit = Date.now() - DROPS.ttl;
    if (this.oldestDropAt <= limit) this.clearDrops((d) => d.at <= limit);
    if (!this.dropsCache) this.dropsCache = [...drops.values()].map(toDrop);
    return this.dropsCache;
  }

  dropsJson() {
    const list = this.dropList();
    if (!this.dropsStr) this.dropsStr = JSON.stringify(list);
    return this.dropsStr;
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

  flooding(meta, now) {
    let bucket = meta.flood;
    if (!bucket || now - bucket[0] >= FLOOD[1]) meta.flood = bucket = [now, 0];
    bucket[1] += 1;
    return bucket[1] > FLOOD[0];
  }

  overDailyMessages(meta, id, now) {
    let hit = meta.msgHit;
    if (!hit || now - hit.since >= DAY) {
      const key = `messages:${id}`;
      hit = this.hits.get(key);
      if (!hit || now - hit.since >= DAY) this.hits.set(key, hit = { since: now, n: 0, span: DAY });
      meta.msgHit = hit;
    }
    hit.n += 1;
    return hit.n > MESSAGES_PER_DAY;
  }

  async webSocketMessage(ws, raw) {
    const meta = this.metaOf(ws);
    const a = meta.a || (meta.a = ws.deserializeAttachment());
    if (!a || a.dead) return;
    const now = Date.now();
    if (this.flooding(meta, now) || (a.id && this.overDailyMessages(meta, a.id, now))) {
      this.gone(ws);
      this.refuse(ws, 'rate');
      return;
    }
    if (typeof raw !== 'string' || raw.length > MESSAGE_BYTES || (raw.length * 3 > MESSAGE_BYTES && ENC.encode(raw).length > MESSAGE_BYTES)) return;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg || typeof msg.t !== 'string') return;
    if (!a.id) {
      if (msg.t !== 'hello') return;
      if (now - a.since > HELLO_MS) this.shut(ws, 4001, 'hello timeout');
      else await this.hello(ws, msg);
      return;
    }
    const handler = Object.hasOwn(HANDLERS, msg.t) ? HANDLERS[msg.t] : null;
    if (!handler) return;
    if (!this.allow(ws, meta, msg.t, now)) return;
    handler.call(this, ws, a, msg);
  }

  allow(ws, meta, type, now) {
    const [max, span] = RATES[type] || RATE_DEFAULT;
    let rates = meta.rates;
    if (!rates) meta.rates = rates = {};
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
    const found = this.logins.resolve(tokenHash);
    if (!found) return this.refuse(ws, 'auth');
    const user = found.user;
    if (user.banned) return this.refuse(ws, 'banned');
    if (this.tooMany(`hello:${user.id}`, HELLOS_PER_MIN)) return this.refuse(ws, 'rate');

    if (found.session) this.logins.touch(tokenHash);
    const previous = this.online.get(user.id);
    if (!previous && this.online.size >= MAX_PEOPLE) return this.refuse(ws, 'full');
    if (previous) {
      this.send(previous.ws, { t: 'kick', message: '다른 곳에서 접속해서 연결이 끊겼어요.' });
      this.shut(previous.ws, 4002, 'kick');
    }
    const others = this.people();
    const profile = this.profiles.get(user.id) || this.cacheProfile(toProfile(user));
    const tvJson = this.tvs.viewsJson(); // 지난 사진을 치운 소식이 welcome 보다 먼저 가지 않게, 접속자에 넣기 전에 읽는다

    let savedBag = '';
    if (msg.g === 1 && !this.pockets.has(user.id)) {
      if (this.savedBags.has(user.id)) savedBag = this.savedBags.get(user.id);
      else {
        savedBag = this.row('SELECT bag FROM users WHERE id = ?', user.id)?.bag || '';
        if (this.savedBags.size > 3000) evictOldest(this.savedBags, 2500);
        this.savedBags.set(user.id, savedBag);
      }
    }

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
      ...(msg.g === 1 ? this.loadBag(user.id, savedBag) : {}), // 주머니를 아는 화면이면 두고 간 그대로(g, n, i, u)
      b: msg.b === 1 ? 1 : 0, // 여러 메시지를 배열 하나로 받을 수 있는 화면
      o: null, // 내가 걸어 둔 건네기 {to, kind, at}
      d: null, // 앞에 서서 그리고 있는 화이트보드
      w: null, // 내가 물어본 전부 지우기 {b, at}
      v: null, // CCTV 로 보고 있는 다른 층
      lc: null, // 타고 있는 엘리베이터(0, 1)
      k: tokenHash.slice(0, 16), // 어느 기기인지
    };
    this.pending.delete(ws);
    this.play.hide.again(a);
    this.save(ws, a);
    this.addOnline(ws, a);

    const dm = this.texts.unread(a.id);
    const ml = this.mails.unread(a.id);
    const peopleParts = [];
    for (let k = 0; k < others.length; k += 1) {
      const o = this.play.hide.seen(others[k].a);
      let head = this.profileHeads.get(o.id);
      if (!head && this.profile(o.id)) head = this.profileHeads.get(o.id);
      if (head) peopleParts.push(personJson(head, o));
    }
    const offObj = {};
    for (const [f, set] of this.off) if (set.size) offObj[f] = [...set];
    const meHead = this.profileHeads.get(user.id);
    const welcome = `{"t":"welcome","id":${JSON.stringify(user.id)},"me":${meHead}}`
      + `,"people":[${peopleParts.join()}]`
      + `,"drops":${this.dropsJson()}`
      + `,"off":${JSON.stringify(offObj)}`
      + (a.g ? `,"bag":${JSON.stringify(bagOf(a))}` : '')
      + `,"post":${this.posts.newest()}`
      + `,"feed":${this.feed.newest()}`
      + `,"lifts":${JSON.stringify(this.lifts.state())}`
      + `,"tv":${tvJson}`
      + `,"spks":${this.speakers.listJson()}`
      + (dm ? `,"dm":${dm}` : '')
      + (ml ? `,"ml":${ml}` : '')
      + (this.logins.of(a.id) ? `,"rec":${JSON.stringify(this.records.versions(a.id))}` : '')
      + '}';
    this.sendText(ws, welcome);
    this.broadcast({ t: 'join', p: { ...profile, ...place(this.play.hide.seen(a)), i: a.i, u: a.u } }, { except: ws });
  }

  peopleProfiles(list) {
    const profiles = this.profilesOf(list.map((p) => p.a.id));
    return list.filter((p) => profiles.has(p.a.id))
      .map(({ a }) => ({ ...profiles.get(a.id), ...place(this.play.hide.seen(a)), i: a.i, u: a.u }));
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

  allVisits() {
    this.visits ??= this.rows(
      `SELECT v.id, v.user_id AS "by", u.name, u.dept, u.gen, u.rank, v.m, v.at
       FROM visits v JOIN users u ON u.id = v.user_id
       WHERE u.hidden = 0 AND u.banned = 0
       ORDER BY v.id DESC LIMIT ?`,
      VISITS_KEPT,
    );
    return this.visits;
  }

  async uploadFeedPic(request, user) {
    if (user.hidden) throw new Fail('banned');
    this.checkStorage();
    if (this.spent.w >= WRITES_FUN) throw new Fail('budget');
    if (this.tooMany(`fpic:${user.id}`, 20, MINUTE)) throw new Fail('rate');
    const len = Number(request.headers.get('content-length') || 0);
    if (len > FEED_PIC_BYTES) throw new Fail('too_large');
    const buf = await request.arrayBuffer();
    if (!buf.byteLength) throw new Fail('bad_request');
    const saved = this.feed.savePic(user.id, buf);
    if (saved.err) throw new Fail(saved.err);
    return json({ id: saved.id });
  }
}

const HANDLERS = {
  ...BOARD_HANDLERS,
  ...LIFT_HANDLERS,
  ...POST_HANDLERS,
  ...FEED_HANDLERS,
  ...TEXT_HANDLERS,
  ...MAIL_HANDLERS,
  ...PLAY_HANDLERS,
  ...TV_HANDLERS,
  ...READ_HANDLERS,
  ...PHONE_HANDLERS,
  ...SPEAKER_HANDLERS,

  fl(ws, a, msg) {
    const on = msg.on ? 1 : 0;
    if ((a.fl || 0) === on) return;
    a.fl = on;
    this.save(ws, a);
    this.broadcast({ t: 'fl', id: a.id, on }, { floor: a.f, except: ws, cams: true });
  },

  morph(ws, a, msg) {
    let next = null;
    if (typeof msg.s === 'string' && MORPHS.includes(msg.s)) {
      const sp = this.profile(a.id)?.sp || {};
      const fv = sp[`${msg.s}f`] || 0;
      const bv = sp[`${msg.s}b`] || 0;
      if (!fv && !bv) return;
      const rawSc = Number(msg.sc);
      const sc = Number.isFinite(rawSc) ? Math.max(MORPH_SCALE.min, Math.min(MORPH_SCALE.max, Math.round(rawSc))) : MORPH_SCALE.def;
      next = sc === MORPH_SCALE.def ? `${msg.s}/${fv}/${bv}` : `${msg.s}/${fv}/${bv}/${sc}`;
    } else if (msg.s !== null) {
      return;
    }
    if ((a.mf || null) === next) return;
    a.mf = next;
    this.save(ws, a);
    this.broadcast({ t: 'morph', id: a.id, mf: next }, { floor: a.f, except: ws, cams: true });
  },

  move(ws, a, msg) {
    const x = coord(msg.x);
    const y = coord(msg.y);
    if (x === null || y === null) return;
    if (a.f === VEIL) {
      this.play.hide.step(a, { x, y, z: height(msg.z), h: msg.h });
      return;
    }
    const move = MOVE_SET.has(msg.a) ? msg.a : 0;
    a.x = x;
    a.y = y;
    a.z = height(msg.z);
    if (Number.isFinite(msg.h)) a.h = ((Math.round(msg.h) % 360) + 360) % 360;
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
    if (seat !== null) {
      for (const p of this.floorSet(a.f)) {
        if (p.a !== a && p.a.s === seat && p.ws.readyState === 1) {
          this.send(ws, { t: 'error', code: 'seat', message: '다른 사원이 앉아 있어요.' });
          return;
        }
      }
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
    if (a.f === VEIL && this.play.hide.enter(ws, a, msg)) {
      this.showFloor(ws, msg.f);
      return;
    }
    this.dropMove(a);
    this.boards.leave(ws, a, ws);
    if (a.lc != null && msg.c !== a.lc) this.lifts.leave(ws, a, false); // 엘리베이터로 옮긴 것이 아니면 내린 것이다
    const entry = this.online.get(a.id);
    if (a.f !== msg.f) {
      this.setCam(a.id, null); // 다른 층으로 가면 CCTV 는 꺼진다
      if (entry) this.setFloor(entry, msg.f);
      else a.f = msg.f;
    }
    a.x = coord(msg.x) ?? a.x;
    a.y = coord(msg.y) ?? a.y;
    a.z = height(msg.z);
    a.h = heading(msg.h) ?? a.h;
    a.p = a.s = a.r = null;
    if (a.ph && a.ph !== 'p') a.ph = null;
    a.o = null; // 층을 옮기면 걸어 둔 건네기는 취소
    this.save(ws, a);
    this.broadcast({ t: 'floor', id: a.id, ...place(a) }, { except: ws });
    this.speakers.movedFloor(a);
    this.play.moved(ws, a);
    this.showFloor(ws, a.f);
  },

  // 다른 층을 CCTV 로 본다. 지금 있는 사람들과 화이트보드의 그림을 한 번 주고, 그다음은 그 층의 moves, pose, 그림이 바뀐 것이 함께 온다. 못 보는 층이거나 숨바꼭질의 술래면 끈다.
  cam(ws, a, msg) {
    if (a.f === VEIL) return; // 숨바꼭질에서 숨은 동안에는 그 층을 이 길로 보고 있다
    const f = canEnter(a.rank, msg.f) && msg.f !== a.f && !this.play.hide.seeks(a.id) ? msg.f : null;
    this.setCam(a.id, f);
    this.save(ws, a);
    if (!f) return;
    const l = [];
    for (const p of this.floorSet(f)) {
      if (p.ws.readyState === 1 && p.a.lc == null) l.push([p.a.id, p.a.x, p.a.y, p.a.z, p.a.h, p.a.p, p.a.s ?? null]);
    }
    this.send(ws, { t: 'cam', f, l });
    this.boards.show(ws, f);
  },

  chat(ws, a, msg) {
    const m = clean(msg.m, LIMITS.chat);
    if (!m) return;
    // 릴레이 캐치마인드 참가 중 일반 채팅으로 정답을 외치면 즉시 정답 처리 (스포일러 방지)
    if (this.play?.cm?.tryGuess(a, m)) return;
    let r = isKey(RANGES, msg.r) ? msg.r : 'floor'; // 범위를 모르는 예전 화면은 같은 층
    if (a.f === VEIL && r === 'all') r = 'floor'; // 숨바꼭질에서 숨거나 구경하는 사원의 말은 그쪽끼리만 들린다
    const out = { t: 'chat', id: a.id, m, r };
    if (r === 'all') {
      const last = `all:${a.id}`; // 다시 접속해도 이어서 센다. 화면이 재는 시간과 조금 어긋나도 막지 않게 1초 봐준다
      const mine = this.tooMany(last, 1, ALL_GAP - 1000);
      if (mine || this.tooMany('all', ALL_PER_10S, 10_000)) {
        if (!mine) this.hits.delete(last);
        this.send(ws, { t: 'error', code: 'chat_all', message: mine ? `전체 말하기는 ${ALL_GAP / 1000}초에 한 번 할 수 있어요.` : '지금은 전체 대화가 붐벼요. 잠시 뒤에 다시 보내 주세요.' });
        return;
      }
      this.broadcast(out, { except: ws });
      return;
    }
    const close = r === 'near';
    const text = JSON.stringify(out);
    let queued = false;
    for (const p of this.floorSet(a.f)) {
      if (p.ws !== ws && p.ws.readyState === 1 && this.hears(a, p.a, close) && this.post(p, text, false)) queued = true;
    }
    for (const p of this.camSet(a.f)) { // 숨은 사원에게도 그 층의 말소리는 들린다
      if (p.a.f === VEIL && p.ws.readyState === 1 && (!close || near(a, p.a, NEAR)) && this.post(p, text, false)) queued = true;
    }
    if (a.lc === 0 || a.lc === 1) {
      for (const p of this.byLift[a.lc]) {
        if (p.ws !== ws && p.a.f !== a.f && p.ws.readyState === 1 && this.post(p, text, false)) queued = true;
      }
    }
    if (queued) this.tickLater();
  },

  emote(ws, a, msg) {
    if (isKey(EMOTES, msg.e)) {
      this.broadcast({ t: 'emote', id: a.id, e: msg.e }, { floor: a.f, except: ws });
    } else if (typeof msg.e === 'string' && STICKERS.includes(msg.e)) {
      const v = this.profile(a.id)?.sp?.[msg.e];
      if (v) this.broadcast({ t: 'emote', id: a.id, e: `[emo:${a.id}/${msg.e}/${v}]` }, { floor: a.f, except: ws });
    }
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
    const d = hydrateDrop(this.row(
      `INSERT INTO drops (f, x, y, z, h, i, u, by_id, owner, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
      a.f, to.x, to.y, to.z, heading(msg.h) ?? a.h, JSON.stringify(a.i), a.u, a.id, a.i.o ?? null, now,
    ));
    drops.set(d.id, d);
    this.dropsCache = null;
    this.dropsStr = null;
    if (d.at < this.oldestDropAt) this.oldestDropAt = d.at;
    this.broadcast({ t: 'put', d: toDrop(d) });
    this.setHand(ws, a, null);
    this.saveBag(a.id);
    // 내 것부터 줄인 다음에 층을 센다. 한꺼번에 세면 남의 것까지 하나 더 사라진다.
    if (this.oldestDropAt <= now - DROPS.ttl) this.clearDrops((x) => x.at <= now - DROPS.ttl);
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
    this.invalidateDrops();
    this.broadcast({ t: 'gone', d: d.id, id: a.id });
    this.gain(ws, a, d._i, d.u);
    this.saveBag(a.id);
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
      this.bagTrades.add(from);
      this.bagTrades.add(a.id);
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

  visits(ws) {
    this.send(ws, { t: 'visits', list: this.allVisits() });
  },

  visit(ws, a, msg) {
    if (!this.boards.allowed(a)) {
      this.send(ws, { t: 'error', code: 'visit', message: '지금은 방문록을 적을 수 없어요.' });
      return;
    }
    const m = clean(msg.m, LIMITS.visit);
    const user = this.profile(a.id);
    if (!m || !user) {
      this.send(ws, { t: 'error', code: 'visit', message: '방문 목적을 적어 주세요.' });
      return;
    }
    const now = Date.now();
    const list = this.allVisits();
    if (list.some((n) => n.by === a.id && n.at > now - VISIT_GAP)) {
      this.send(ws, { t: 'error', code: 'visit', message: '방문록은 30초에 한 번 적을 수 있어요.' });
      return;
    }
    if (!this.canSave(ws, a)) {
      this.send(ws, { t: 'error', code: 'visit', message: '오늘은 방문록을 더 저장할 수 없어요.' });
      return;
    }
    const { id } = this.row('INSERT INTO visits (user_id, m, at) VALUES (?, ?, ?) RETURNING id', a.id, m, now);
    this.rows('DELETE FROM visits WHERE id <= ?', id - VISITS_KEPT);
    const n = { id, by: a.id, name: user.name, dept: user.dept, gen: user.gen, rank: user.rank, m, at: now };
    list.unshift(n);
    if (list.length > VISITS_KEPT) list.pop();
    this.broadcast({ t: 'visit', n });
  },

  unvisit(ws, a, msg) {
    if (!Number.isInteger(msg.id) || msg.id <= 0) return;
    const hit = this.row('SELECT id FROM visits WHERE id = ? AND user_id = ?', msg.id, a.id);
    if (!hit) return;
    this.rows('DELETE FROM visits WHERE id = ?', msg.id);
    if (this.visits) this.visits = this.visits.filter((v) => v.id !== msg.id);
    this.broadcast({ t: 'unvisit', id: msg.id });
  },
};
