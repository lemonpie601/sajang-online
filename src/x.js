// X(트위터) OAuth 2.0 PKCE 연결과 이미지 첨부 직접 트윗 게시.
// X_CLIENT_ID 시크릿이 없으면 기능이 꺼지고, 기존 방식(링크 카드·클립보드 복사·모바일 공유)으로 동작한다.
import { cleanLines } from './text.js';

const MINUTE = 60_000;
const DAY = 86_400_000;
const STATE_TTL = 10 * MINUTE;
const MAX_PENDING = 500;
const START_PER_MIN = 5;
const START_PER_DAY = 5;
const TWEETS_PER_MIN = 3;
const TWEETS_PER_DAY = 3; // 한 사원이 하루에 자동 첨부로 올릴 수 있는 횟수
const SITE_DAILY_DEFAULT = 40; // 사옥 전체 하루 자동 첨부 한도(기본 40건 ≈ $0.60/일). X_DAILY_LIMIT 으로 조절
const WAIT_MS = 12_000;
const UPLOAD_MS = 20_000;
const SCOPES = 'tweet.read tweet.write media.write users.read offline.access';
const ENC = new TextEncoder();
// URL 이 들어가면 X PPU 요금이 $0.015 → $0.20 으로 13배 이상 뛰므로 자동 첨부에서는 차단한다
const URL_RE = /(?:https?:\/\/|www\.|\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:com|net|org|kr|co|io|dev|app|me|gg|tv|be|ly|jp|ai|xyz|site|shop|store|link|page|blog|info|biz|edu|gov|ac)\b)/i;
const utcDay = () => Math.floor(Date.now() / DAY);

export const X_IMAGE_MAX = 1_500_000;

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function toBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const randomUrl = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));
const challengeOf = async (verifier) => b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', ENC.encode(verifier))));
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function trimCache(map, max = 2000, keep = 1500) {
  if (map.size <= max) return;
  let drop = map.size - keep;
  for (const k of map.keys()) {
    map.delete(k);
    if ((drop -= 1) <= 0) break;
  }
}

async function readJsonSafe(res) {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export class XPost {
  constructor(office) {
    this.o = office;
    this.pending = new Map(); // {state: {userId, verifier, redirectUri, at}}
    this.cache = new Map(); // {userId: row | null}
    this.spent = null; // 오늘 사옥 전체 자동 첨부 횟수 {day, n}
  }

  dailyCap() {
    const v = Number(this.o.env.X_DAILY_LIMIT);
    return Number.isInteger(v) && v >= 0 ? v : SITE_DAILY_DEFAULT;
  }

  siteSpent() {
    const day = utcDay();
    if (!this.spent) this.spent = JSON.parse(this.o.row("SELECT v FROM meta WHERE k = 'xtweets'")?.v || 'null');
    if (this.spent?.day !== day) this.spent = { day, n: 0 };
    return this.spent;
  }

  siteLeft() {
    return Math.max(0, this.dailyCap() - this.siteSpent().n);
  }

  mineLeft(userId) {
    const hit = this.o.hits.get(`xtweets:${userId}`);
    const used = hit && Date.now() - hit.since < DAY ? hit.n : 0;
    return Math.max(0, TWEETS_PER_DAY - used);
  }

  bumpSite() {
    const s = this.siteSpent();
    s.n += 1;
    if (this.o.canSave()) {
      this.o.rows("INSERT INTO meta (k, v) VALUES ('xtweets', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", JSON.stringify(s));
    }
  }

  migrate() {
    this.o.rows(`CREATE TABLE IF NOT EXISTS x_tokens (
      user_id TEXT PRIMARY KEY, handle TEXT NOT NULL DEFAULT '',
      access_token TEXT NOT NULL, refresh_token TEXT NOT NULL DEFAULT '',
      expires_at INTEGER NOT NULL, updated_at INTEGER NOT NULL) WITHOUT ROWID`);
  }

  clientId() {
    return (this.o.env.X_CLIENT_ID || '').trim();
  }

  clientSecret() {
    return (this.o.env.X_CLIENT_SECRET || '').trim();
  }

  able() {
    return Boolean(this.clientId());
  }

  authOrigin() {
    return (this.o.env.X_TEST || 'https://x.com').replace(/\/$/, '');
  }

  apiOrigin() {
    return (this.o.env.X_TEST || 'https://api.x.com').replace(/\/$/, '');
  }

  getRow(userId) {
    if (this.cache.has(userId)) return this.cache.get(userId);
    const row = this.o.row('SELECT user_id, handle, access_token, refresh_token, expires_at, updated_at FROM x_tokens WHERE user_id = ?', userId);
    trimCache(this.cache);
    this.cache.set(userId, row);
    return row;
  }

  saveRow(userId, { handle, access_token, refresh_token, expires_at }) {
    const now = Date.now();
    this.o.rows(
      `INSERT INTO x_tokens (user_id, handle, access_token, refresh_token, expires_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET handle = excluded.handle, access_token = excluded.access_token,
         refresh_token = excluded.refresh_token, expires_at = excluded.expires_at, updated_at = excluded.updated_at`,
      userId, handle, access_token, refresh_token, expires_at, now,
    );
    const row = { user_id: userId, handle, access_token, refresh_token, expires_at, updated_at: now };
    trimCache(this.cache);
    this.cache.set(userId, row);
    return row;
  }

  deleteRow(userId) {
    this.o.rows('DELETE FROM x_tokens WHERE user_id = ?', userId);
    this.cache.set(userId, null);
  }

  purge(userId) {
    this.deleteRow(userId);
    this.cache.delete(userId);
    for (const [k, v] of this.pending) if (v.userId === userId) this.pending.delete(k);
  }

  status(userId) {
    if (!this.able()) return { enabled: false, connected: false, handle: '', left: 0, cap: 0, mineLeft: 0, mineCap: 0 };
    const row = this.getRow(userId);
    return {
      enabled: true,
      connected: Boolean(row),
      handle: row?.handle || '',
      left: this.siteLeft(),
      cap: this.dailyCap(),
      mineLeft: this.mineLeft(userId),
      mineCap: TWEETS_PER_DAY,
    };
  }

  sweepPending(now) {
    for (const [k, v] of this.pending) if (now - v.at >= STATE_TTL) this.pending.delete(k);
  }

  async start(me, origin) {
    if (!this.able()) return { error: 'x_off' };
    if (this.o.tooMany(`xstart:${me.id}`, START_PER_MIN) || this.o.tooMany(`xstarts:${me.id}`, START_PER_DAY, DAY)) return { error: 'rate' };
    const now = Date.now();
    if (this.pending.size >= MAX_PENDING) this.sweepPending(now);
    if (this.pending.size >= MAX_PENDING) return { error: 'rate' };
    const state = randomUrl(24);
    const verifier = randomUrl(48);
    const challenge = await challengeOf(verifier);
    const redirectUri = `${origin}/api/x/callback`;
    this.pending.set(state, { userId: me.id, verifier, redirectUri, at: now });
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: this.clientId(),
      redirect_uri: redirectUri,
      scope: SCOPES,
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    });
    return { url: `${this.authOrigin()}/i/oauth2/authorize?${params}` };
  }

  tokenHeaders() {
    const headers = { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' };
    const secret = this.clientSecret();
    if (secret) headers.authorization = `Basic ${btoa(`${this.clientId()}:${secret}`)}`;
    return headers;
  }

  async exchangeToken(params) {
    const body = new URLSearchParams(params);
    if (!this.clientSecret()) body.set('client_id', this.clientId());
    try {
      const res = await fetch(`${this.apiOrigin()}/2/oauth2/token`, {
        method: 'POST',
        headers: this.tokenHeaders(),
        body,
        signal: AbortSignal.timeout(WAIT_MS),
      });
      const data = await readJsonSafe(res);
      return { ok: res.ok, status: res.status, data };
    } catch {
      return { ok: false, status: 0, data: null };
    }
  }

  async fetchHandle(accessToken) {
    try {
      const res = await fetch(`${this.apiOrigin()}/2/users/me`, {
        headers: { authorization: `Bearer ${accessToken}`, accept: 'application/json' },
        signal: AbortSignal.timeout(WAIT_MS),
      });
      const data = await readJsonSafe(res);
      const u = data?.data?.username;
      return typeof u === 'string' && /^[A-Za-z0-9_]{1,20}$/.test(u) ? u : '';
    } catch {
      return '';
    }
  }

  async callback(url) {
    const reply = (ok, message, handle = '') => {
      const payload = JSON.stringify({ type: 'sajang-x', ok, handle, message }).replace(/</g, '\\u003c');
      return new Response(`<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>X 연결</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;gap:12px;padding:24px;box-sizing:border-box;text-align:center;background:#0e0e11;color:#f4f4f2;font:600 16px/1.5 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;word-break:keep-all}h1{margin:0;font-size:21px}p{margin:0;opacity:.85}</style>
</head>
<body>
<h1>${escapeHtml(ok ? 'X 계정을 연결했어요' : 'X 연결을 마치지 못했어요')}</h1>
<p>${escapeHtml(message)}</p>
<script>
try { if (window.opener) window.opener.postMessage(${payload}, location.origin); } catch {}
setTimeout(() => { try { window.close(); } catch {} }, ${ok ? 400 : 1800});
</script>
</body>
</html>`, {
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'no-referrer',
          'cache-control': 'no-store',
          'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'",
        },
      });
    };

    if (!this.able()) return reply(false, '이 서버에서는 X 자동 첨부 기능이 꺼져 있어요.');
    const state = url.searchParams.get('state') || '';
    const item = this.pending.get(state);
    this.pending.delete(state);
    if (!item || Date.now() - item.at >= STATE_TTL) return reply(false, '연결 시간이 지났어요. 사옥에서 다시 눌러 주세요.');
    if (url.searchParams.get('error')) return reply(false, 'X 계정 연결이 취소되었어요.');
    const code = url.searchParams.get('code');
    if (!code) return reply(false, '인증 코드를 받지 못했어요. 다시 시도해 주세요.');

    const res = await this.exchangeToken({
      grant_type: 'authorization_code',
      code,
      redirect_uri: item.redirectUri,
      code_verifier: item.verifier,
    });
    const access = res.data?.access_token;
    if (!res.ok || typeof access !== 'string' || !access) {
      console.error('X 토큰 교환 실패', res.status);
      return reply(false, 'X 인증을 확인하지 못했어요. 잠시 뒤에 다시 시도해 주세요.');
    }
    const handle = await this.fetchHandle(access);
    const user = this.o.userById(item.userId);
    if (!user || user.banned) return reply(false, '사원 정보를 확인하지 못했어요.');
    if (this.o.writesLeft(70_000) <= 0) return reply(false, '오늘은 더 저장할 수 없어요. 오전 9시가 지나면 다시 돼요.');
    const expiresIn = Math.max(60, Number(res.data.expires_in) || 7200);
    this.saveRow(item.userId, {
      handle,
      access_token: access,
      refresh_token: typeof res.data.refresh_token === 'string' ? res.data.refresh_token : '',
      expires_at: Date.now() + expiresIn * 1000,
    });
    return reply(true, handle ? `@${handle} 계정과 연결되었어요. 창이 곧 닫혀요.` : '계정이 연결되었어요. 창이 곧 닫혀요.', handle);
  }

  async disconnect(me) {
    const row = this.getRow(me.id);
    if (!row) return { ok: true };
    this.deleteRow(me.id);
    if (this.able()) {
      const body = new URLSearchParams({ token: row.refresh_token || row.access_token });
      if (!this.clientSecret()) body.set('client_id', this.clientId());
      fetch(`${this.apiOrigin()}/2/oauth2/revoke`, {
        method: 'POST',
        headers: this.tokenHeaders(),
        body,
        signal: AbortSignal.timeout(5000),
      }).catch(() => {});
    }
    return { ok: true };
  }

  async refresh(row) {
    if (!row.refresh_token) return null;
    const res = await this.exchangeToken({
      grant_type: 'refresh_token',
      refresh_token: row.refresh_token,
    });
    const access = res.data?.access_token;
    if (!res.ok || typeof access !== 'string' || !access) {
      if (res.status === 400 || res.status === 401) this.deleteRow(row.user_id);
      return null;
    }
    const expiresIn = Math.max(60, Number(res.data.expires_in) || 7200);
    return this.saveRow(row.user_id, {
      handle: row.handle,
      access_token: access,
      refresh_token: typeof res.data.refresh_token === 'string' && res.data.refresh_token ? res.data.refresh_token : row.refresh_token,
      expires_at: Date.now() + expiresIn * 1000,
    });
  }

  async uploadMedia(accessToken, img, mime) {
    try {
      const res = await fetch(`${this.apiOrigin()}/2/media/upload`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${accessToken}`,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          media: toBase64(img),
          media_category: 'tweet_image',
          media_type: mime,
        }),
        signal: AbortSignal.timeout(UPLOAD_MS),
      });
      const data = await readJsonSafe(res);
      const id = data?.data?.id || data?.media_id_string || '';
      const detail = typeof data?.detail === 'string' ? data.detail : typeof data?.title === 'string' ? data.title : '';
      return { ok: res.ok && Boolean(id), status: res.status, id: String(id), detail };
    } catch {
      return { ok: false, status: 0, id: '', detail: '' };
    }
  }

  async createTweet(accessToken, text, mediaId) {
    const payload = { ...(text ? { text } : {}), ...(mediaId ? { media: { media_ids: [mediaId] } } : {}) };
    try {
      const res = await fetch(`${this.apiOrigin()}/2/tweets`, {
        method: 'POST',
        headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(WAIT_MS),
      });
      const data = await readJsonSafe(res);
      const id = data?.data?.id || '';
      const detail = typeof data?.detail === 'string' ? data.detail : typeof data?.title === 'string' ? data.title : '';
      return { ok: res.ok && Boolean(id), status: res.status, id: String(id), detail };
    } catch {
      return { ok: false, status: 0, id: '', detail: '' };
    }
  }

  failOf(status, userId, stage = '') {
    if (status === 401) {
      this.deleteRow(userId);
      return { error: 'x_auth' };
    }
    if (status === 402) return { error: 'x_credit' };
    if (status === 403) return { error: 'x_denied' };
    if (status === 429) return { error: 'x_rate' };
    return { error: 'x_fail', text: status ? `X에 올리지 못했어요(${stage} ${status}). 잠시 뒤에 다시 시도하거나 X 창으로 열어 주세요.` : undefined };
  }

  async tweet(me, { text: rawText, img, mime }) {
    if (!this.able()) return { error: 'x_off' };
    if (!img) return { error: 'bad_request' }; // 이미지만 있을 때만 크레딧을 쓴다
    const text = cleanLines(rawText || '', 500, 12);
    if (URL_RE.test(text)) return { error: 'x_url' };
    if (this.siteLeft() <= 0) return { error: 'x_budget' };
    if (this.mineLeft(me.id) <= 0) return { error: 'x_mine' };
    if (this.o.tooMany(`xtweet:${me.id}`, TWEETS_PER_MIN)) return { error: 'rate' };

    let row = this.getRow(me.id);
    if (!row) return { error: 'x_auth' };
    if (row.expires_at <= Date.now() + MINUTE && row.refresh_token) {
      const next = await this.refresh(row);
      if (next) row = next;
    }

    let up = await this.uploadMedia(row.access_token, img, mime);
    if (up.status === 401 && row.refresh_token) {
      const next = await this.refresh(row);
      if (next) {
        row = next;
        up = await this.uploadMedia(row.access_token, img, mime);
      }
    }
    if (!up.ok) {
      console.error('X 미디어 업로드 실패', up.status, up.detail.slice(0, 120));
      return this.failOf(up.status, me.id, 'media');
    }

    let post = await this.createTweet(row.access_token, text, up.id);
    if (post.status === 401 && row.refresh_token) {
      const next = await this.refresh(row);
      if (next) {
        row = next;
        post = await this.createTweet(row.access_token, text, up.id);
      }
    }
    if (!post.ok) {
      console.error('X 트윗 게시 실패', post.status, post.detail.slice(0, 120));
      return this.failOf(post.status, me.id, 'post');
    }

    this.bumpSite();
    this.o.tooMany(`xtweets:${me.id}`, TWEETS_PER_DAY, DAY);

    const url = row.handle
      ? `https://x.com/${encodeURIComponent(row.handle)}/status/${post.id}`
      : `https://x.com/i/web/status/${post.id}`;
    return { ok: true, id: post.id, url, handle: row.handle, left: this.siteLeft(), mineLeft: this.mineLeft(me.id) };
  }
}
