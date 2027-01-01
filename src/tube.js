// 유튜브. 영상의 제목을 묻고(oEmbed 는 열쇠가 없어도 된다), 열쇠(YOUTUBE_KEY)가 있으면 검색·인기 음악 차트·재생목록도 가져온다.
// 검색 주소에는 열쇠가 들어 있다. 그래서 여기서 난 오류는 밖으로 던지지 않고, 기록에는 대답의 번호만 남긴다.
import { TUBE } from '../public/js/tv/core.js';
import { clean } from './text.js';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const CHART_TTL = 6 * HOUR;
const WAIT_MS = 5000;
const LOOK_BYTES = 100_000;
const FIND_BYTES = 350_000; // 열두 개~스무 개의 설명까지 들어 있다
const FOUND = 12;
const CHART_MAX = 20;
const PLAYLIST_MAX = 25;
const KEPT = 220; // 기억해 두는 검색·차트·재생목록
const LIST_RE = /^[A-Za-z0-9_-]{10,64}$/;
const SILENT = '유튜브가 대답하지 않아요. 잠시 뒤에 다시 해 주세요.';
const REFUSED = '유튜브가 검색 키를 받아 주지 않아요. 링크를 붙이면 지금도 볼 수 있어요.';
const SPENT = '오늘 검색은 다 썼어요. 유튜브 링크를 붙이면 지금도 볼 수 있어요.';
// 구글의 하루는 태평양 시각으로 바뀐다. 서머타임은 따지지 않고 UTC 8시로 자른다
const googleDay = () => Math.floor((Date.now() - 8 * HOUR) / DAY);

// 못 하는 까닭. office.js 가 {error:'tv', message} 로 바꿔 보낸다
export const no = (message, status = 409) => ({ no: message, status });

// ISO-8601 재생 길이(PT3M42S 등)를 초로 바꾼다
export function isoSec(iso) {
  const m = typeof iso === 'string' && iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return 0;
  return (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
}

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
    this.chartMem = null; // 인기 음악 차트 메모리 캐시 {at, list}
  }

  migrate() {
    this.o.rows('CREATE TABLE IF NOT EXISTS tubeq (q TEXT PRIMARY KEY, at INTEGER NOT NULL, v TEXT NOT NULL) WITHOUT ROWID');
  }

  // 시험에서는 유튜브와 구글 대신 시험용 서버에 묻는다
  from(origin) {
    return this.o.env.TUBE_TEST || origin;
  }

  // 영상의 제목과 채널 {k, a}, 못 트는 영상이면 까닭 (oEmbed: API 할당량 0)
  async look(v) {
    const page = encodeURIComponent(`https://www.youtube.com/watch?v=${v}`);
    const { status, data } = await ask(`${this.from('https://www.youtube.com')}/oembed?format=json&url=${page}`, LOOK_BYTES);
    if (status === 401 || status === 403) return no('주인이 다른 곳에서 못 보게 해 둔 영상이에요.');
    if (status === 400 || status === 404) return no('찾을 수 없는 영상이에요.');
    if (!data || typeof data !== 'object') return no(SILENT);
    return titled(data.title, data.author_name);
  }

  // 영상 ID 묶음의 재생 길이와 외부 재생 가능 여부 조회 (videos.list: 1 유닛)
  async enrich(ids) {
    const cleanIds = [...new Set(ids.filter((id) => /^[\w-]{11}$/.test(id)))].slice(0, PLAYLIST_MAX);
    const map = new Map();
    if (!cleanIds.length || !this.o.env.YOUTUBE_KEY) return map;
    const query = new URLSearchParams({
      part: 'contentDetails,status',
      id: cleanIds.join(','),
      key: this.o.env.YOUTUBE_KEY.trim(),
    });
    const { status, data } = await ask(`${this.from('https://www.googleapis.com')}/youtube/v3/videos?${query}`, FIND_BYTES);
    if (status !== 200 || !Array.isArray(data?.items)) return map;
    for (const it of data.items) {
      if (!it?.id) continue;
      map.set(it.id, {
        d: isoSec(it.contentDetails?.duration),
        ok: it.status?.embeddable !== false,
      });
    }
    return map;
  }

  // 한국 유튜브 인기 음악 차트 TOP 20 (videos.list: 1 유닛, 6시간 캐시 -> 하루 최대 4 유닛)
  async chart() {
    const { o } = this;
    const now = Date.now();
    if (this.chartMem && now - this.chartMem.at < CHART_TTL) return { list: this.chartMem.list };
    const key = '__chart:kr:music';
    const kept = o.row('SELECT at, v FROM tubeq WHERE q = ?', key);
    if (kept && now - kept.at < CHART_TTL) {
      const list = JSON.parse(kept.v);
      this.chartMem = { at: kept.at, list };
      return { list };
    }
    const query = new URLSearchParams({
      part: 'snippet,contentDetails,status',
      chart: 'mostPopular',
      videoCategoryId: '10',
      regionCode: 'KR',
      maxResults: String(CHART_MAX),
      key: o.env.YOUTUBE_KEY.trim(),
    });
    const { status, data, why = '' } = await ask(`${this.from('https://www.googleapis.com')}/youtube/v3/videos?${query}`, FIND_BYTES);
    if (status !== 200) console.error('유튜브 인기 음악 차트 실패', status, why);
    if (status === 403 && /quota|limit/i.test(why)) return no(SPENT, 429);
    if (status === 400 || status === 403) return no(REFUSED);
    if (!Array.isArray(data?.items)) return no(SILENT);
    const list = data.items
      .filter((x) => /^[\w-]{11}$/.test(x?.id) && x.status?.embeddable !== false)
      .slice(0, CHART_MAX)
      .map((x) => ({
        v: x.id,
        ...titled(plain(x.snippet?.title), plain(x.snippet?.channelTitle)),
        d: isoSec(x.contentDetails?.duration),
      }));
    this.chartMem = { at: now, list };
    this.keep(key, list);
    return { list };
  }

  // 공개 유튜브 재생목록 불러오기 (playlistItems.list: 1 유닛 + enrich 1 유닛, 6시간 캐시)
  async playlist(me, listId) {
    const { o } = this;
    const id = typeof listId === 'string' ? listId.trim() : '';
    if (!LIST_RE.test(id)) return no('올바른 유튜브 재생목록 주소가 아니에요.', 400);
    const key = `pl:${id}`;
    const kept = o.row('SELECT at, v FROM tubeq WHERE q = ?', key);
    if (kept && Date.now() - kept.at < CHART_TTL) return { list: JSON.parse(kept.v) };
    if (o.tooMany(`tubepl:${me.id}`, 20, HOUR)) return no('재생목록을 너무 자주 불러왔어요. 잠시 뒤에 다시 해 주세요.', 429);
    const query = new URLSearchParams({
      part: 'snippet,contentDetails',
      playlistId: id,
      maxResults: String(PLAYLIST_MAX),
      key: o.env.YOUTUBE_KEY.trim(),
    });
    const { status, data, why = '' } = await ask(`${this.from('https://www.googleapis.com')}/youtube/v3/playlistItems?${query}`, FIND_BYTES);
    if (status === 404) return no('비공개이거나 찾을 수 없는 재생목록이에요.', 404);
    if (status !== 200) console.error('유튜브 재생목록 실패', status, why);
    if (status === 403 && /quota|limit/i.test(why)) return no(SPENT, 429);
    if (status === 400 || status === 403) return no(REFUSED);
    if (!Array.isArray(data?.items)) return no(SILENT);
    const raw = data.items
      .map((x) => ({
        v: x.contentDetails?.videoId || x.snippet?.resourceId?.videoId,
        k: plain(x.snippet?.title),
        a: plain(x.snippet?.videoOwnerChannelTitle || x.snippet?.channelTitle),
      }))
      .filter((x) => /^[\w-]{11}$/.test(x.v) && x.k && x.k !== 'Private video' && x.k !== 'Deleted video');
    const info = await this.enrich(raw.map((x) => x.v));
    const list = raw
      .filter((x) => info.get(x.v)?.ok !== false)
      .map((x) => ({ v: x.v, ...titled(x.k, x.a), d: info.get(x.v)?.d || 0 }));
    if (!list.length) return no('재생할 수 있는 곡이 없는 재생목록이에요.', 404);
    this.keep(key, list);
    return { list };
  }

  // 한 번 찾은 말은 하루 동안 다시 묻지 않고 횟수에도 세지 않는다. cat='music' 이면 음악 카테고리(10) 우선 검색 + 길이 조회
  async find(me, text, { cat = '' } = {}) {
    const { o } = this;
    if (me.rank !== 'staff') return no('유튜브 검색은 정식 사원만 할 수 있어요.');
    const q = clean(text, 60).replace(/\s+/g, ' ').toLowerCase();
    if (Array.from(q).length < 2) return no('찾을 말을 두 글자 이상 적어 주세요.');
    const isMusic = cat === 'music';
    const cacheKey = isMusic ? `m:${q}` : q;
    const kept = o.row('SELECT at, v FROM tubeq WHERE q = ?', cacheKey);
    if (kept && Date.now() - kept.at < DAY) return { list: JSON.parse(kept.v) };
    if (!this.count(me.id)) return no(SPENT, 429);
    const params = {
      part: 'snippet', type: 'video', videoEmbeddable: 'true', videoSyndicated: 'true', safeSearch: 'strict',
      maxResults: String(FOUND), regionCode: 'KR', relevanceLanguage: 'ko', q, key: o.env.YOUTUBE_KEY.trim(),
    };
    if (isMusic) params.videoCategoryId = '10';
    const query = new URLSearchParams(params);
    const { status, data, why = '' } = await ask(`${this.from('https://www.googleapis.com')}/youtube/v3/search?${query}`, FIND_BYTES);
    if (status !== 200) console.error('유튜브 검색 실패', status, why);
    if (status === 403 && /quota|limit/i.test(why)) return no(SPENT, 429);
    if (status === 400 || status === 403) return no(REFUSED); // 키가 틀렸거나, API 를 켜지 않았거나, 키에 건 제한에 걸렸다
    if (!Array.isArray(data?.items)) return no(SILENT);
    const raw = data.items.filter((x) => /^[\w-]{11}$/.test(x?.id?.videoId)).slice(0, FOUND)
      .map(({ id, snippet }) => ({ v: id.videoId, ...titled(plain(snippet?.title), plain(snippet?.channelTitle)) }));
    let list = raw;
    if (isMusic && raw.length) {
      const info = await this.enrich(raw.map((x) => x.v));
      list = raw
        .filter((x) => info.get(x.v)?.ok !== false)
        .map((x) => ({ ...x, d: info.get(x.v)?.d || 0 }));
    }
    this.keep(cacheKey, list);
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
