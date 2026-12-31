// 유튜브. 영상의 제목을 묻고(oEmbed 는 열쇠가 없어도 된다), 열쇠(YOUTUBE_KEY)가 있으면 검색도 한다.
// 검색 주소에는 열쇠가 들어 있다. 그래서 여기서 난 오류는 밖으로 던지지 않고, 기록에는 대답의 번호만 남긴다.
import { TUBE } from '../public/js/tv/core.js';
import { clean } from './text.js';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const WAIT_MS = 5000;
const LOOK_BYTES = 100_000;
const FIND_BYTES = 300_000; // 열두 개의 설명까지 들어 있다
const FOUND = 12;
const KEPT = 200; // 기억해 두는 검색
const SILENT = '유튜브가 대답하지 않아요. 잠시 뒤에 다시 해 주세요.';
const REFUSED = '유튜브가 검색 키를 받아 주지 않아요. 링크를 붙이면 지금도 볼 수 있어요.';
const SPENT = '오늘 검색은 다 썼어요. 유튜브 링크를 붙이면 지금도 볼 수 있어요.';
// 구글의 하루는 태평양 시각으로 바뀐다. 서머타임은 따지지 않고 UTC 8시로 자른다
const googleDay = () => Math.floor((Date.now() - 8 * HOUR) / DAY);

// 못 하는 까닭. office.js 가 {error:'tv', message} 로 바꿔 보낸다
export const no = (message, status = 409) => ({ no: message, status });

// 구글이 거절한 까닭의 이름들(quotaExceeded, API_KEY_INVALID 같은 것). 글에는 열쇠가 섞일 수 있어서 이름만 꺼낸다
function reasons(text) {
  try {
    const { errors = [], details = [] } = JSON.parse(text).error;
    return [...errors, ...details].map((e) => e?.reason).filter((r) => /^[A-Za-z_]{3,40}$/.test(r)).slice(0, 4).join(' ');
  } catch {
    return '';
  }
}

// 대답의 번호와 내용. 못 받았거나, 너무 크거나, JSON 이 아니면 번호는 0
async function ask(url, max) {
  try {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(WAIT_MS), headers: { accept: 'application/json' } });
    const refused = res.status === 400 || res.status === 403;
    if (res.status !== 200 && !refused) {
      res.body?.cancel().catch(() => {});
      return { status: res.status };
    }
    const parts = [];
    let size = 0;
    for await (const part of res.body) {
      size += part.byteLength;
      if (size > max) return { status: refused ? res.status : 0 };
      parts.push(part);
    }
    const text = await new Blob(parts).text();
    return refused ? { status: res.status, why: reasons(text) } : { status: 200, data: JSON.parse(text) };
  } catch {
    return { status: 0 };
  }
}

// 검색 결과의 글에는 &amp; 나 &#39; 가 섞여 있다. 한 번만 풀어야 '&amp;lt;' 라고 쓴 제목이 그대로 남는다
const NAMED = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
const plain = (s) => (typeof s !== 'string' ? '' : s.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-z]{2,4}));/g, (all, dec, hex, name) => {
  if (name) return NAMED[name] ?? all;
  const n = dec ? Number(dec) : parseInt(hex, 16);
  return n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : '';
}));
const titled = (k, a) => ({ k: clean(k, 100) || '제목 없는 영상', a: clean(a, 60) });

export class Tube {
  constructor(office) {
    this.o = office;
    this.spent = null; // 오늘 사옥 전체가 검색한 횟수 {day, n}
  }

  migrate() {
    this.o.rows('CREATE TABLE IF NOT EXISTS tubeq (q TEXT PRIMARY KEY, at INTEGER NOT NULL, v TEXT NOT NULL) WITHOUT ROWID');
  }

  // 시험에서는 유튜브와 구글 대신 시험용 서버에 묻는다
  from(origin) {
    return this.o.env.TUBE_TEST || origin;
  }

  // 영상의 제목과 채널 {k, a}, 못 트는 영상이면 까닭
  async look(v) {
    const page = encodeURIComponent(`https://www.youtube.com/watch?v=${v}`);
    const { status, data } = await ask(`${this.from('https://www.youtube.com')}/oembed?format=json&url=${page}`, LOOK_BYTES);
    if (status === 401 || status === 403) return no('주인이 다른 곳에서 못 보게 해 둔 영상이에요.');
    if (status === 400 || status === 404) return no('찾을 수 없는 영상이에요.');
    if (!data || typeof data !== 'object') return no(SILENT);
    return titled(data.title, data.author_name);
  }

  // 한 번 찾은 말은 하루 동안 다시 묻지 않고 횟수에도 세지 않는다
  async find(me, text) {
    const { o } = this;
    if (me.rank !== 'staff') return no('유튜브 검색은 정식 사원만 할 수 있어요.');
    const q = clean(text, 60).replace(/\s+/g, ' ').toLowerCase();
    if (Array.from(q).length < 2) return no('찾을 말을 두 글자 이상 적어 주세요.');
    const kept = o.row('SELECT at, v FROM tubeq WHERE q = ?', q);
    if (kept && Date.now() - kept.at < DAY) return { list: JSON.parse(kept.v) };
    if (!this.count(me.id)) return no(SPENT, 429);
    const query = new URLSearchParams({
      part: 'snippet', type: 'video', videoEmbeddable: 'true', videoSyndicated: 'true', safeSearch: 'strict',
      maxResults: String(FOUND), regionCode: 'KR', relevanceLanguage: 'ko', q, key: o.env.YOUTUBE_KEY.trim(),
    });
    const { status, data, why = '' } = await ask(`${this.from('https://www.googleapis.com')}/youtube/v3/search?${query}`, FIND_BYTES);
    if (status !== 200) console.error('유튜브 검색 실패', status, why);
    if (status === 403 && /quota|limit/i.test(why)) return no(SPENT, 429);
    if (status === 400 || status === 403) return no(REFUSED); // 키가 틀렸거나, API 를 켜지 않았거나, 키에 건 제한에 걸렸다
    if (!Array.isArray(data?.items)) return no(SILENT);
    const list = data.items.filter((x) => /^[\w-]{11}$/.test(x?.id?.videoId)).slice(0, FOUND)
      .map(({ id, snippet }) => ({ v: id.videoId, ...titled(plain(snippet?.title), plain(snippet?.channelTitle)) }));
    this.keep(q, list);
    return { list };
  }

  // 검색 한 번을 센다. 사원의 몫이나 사옥 전체의 몫을 다 썼으면 false.
  // 전체의 몫은 구글이 세는 것이라 서버가 잠들었다 깨도 이어서 센다
  count(id) {
    const { o } = this;
    this.spent ??= JSON.parse(o.row("SELECT v FROM meta WHERE k = 'tubes'")?.v || 'null');
    if (this.spent?.day !== googleDay()) this.spent = { day: googleDay(), n: 0 };
    if (this.spent.n >= TUBE.all || o.tooMany(`find:${id}`, TUBE.finds, DAY)) return false;
    this.spent.n += 1;
    if (o.canSave()) o.rows("INSERT INTO meta (k, v) VALUES ('tubes', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", JSON.stringify(this.spent));
    return true;
  }

  keep(q, list) {
    const { o } = this;
    if (!o.canSave()) return;
    const now = Date.now();
    o.rows('INSERT INTO tubeq (q, at, v) VALUES (?, ?, ?) ON CONFLICT (q) DO UPDATE SET at = excluded.at, v = excluded.v', q, now, JSON.stringify(list));
    o.rows('DELETE FROM tubeq WHERE at <= ? OR q NOT IN (SELECT q FROM tubeq ORDER BY at DESC LIMIT ?)', now - DAY, KEPT);
  }
}
