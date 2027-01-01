// 아이디와 비밀번호. 로그인할 때마다 그 기기만의 토큰을 새로 만들어서, 다른 기기에서 들어와도 쓰던 기기는 그대로다.
// 입사할 때 받은 첫 토큰(이어 하기 코드)은 예전 그대로 users.token_hash 에 있고, 로그인으로 생긴 것은 sessions 에 있다.
// 비밀번호는 사람마다 다른 소금을 섞어 scrypt 로 갈아 둔 값만 저장한다. 원문은 저장하지도, 기록에 남기지도 않는다.
import { scryptSync, timingSafeEqual } from 'node:crypto';
import { LOGIN_RE } from '../public/js/shared.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
// OWASP 가 권하는 세기(2^13, 8, 10). 한 번에 0.2초쯤 걸리고 그동안 서버가 멈추므로 횟수를 아래에서 막는다
const COST = [13, 8, 10];
const SIZE = 32;
const HASHES = [10, 10_000]; // 사옥을 통틀어 10초에 비밀번호를 가는 횟수
const PER_IP = [[5, 10_000], [20, MINUTE]];
const IP_MISSES = 30; // 한 시간 동안 틀린 횟수. 휴대폰은 여럿이 한 IP를 쓰므로 넉넉히
const ID_MISSES = 10;
const DEVICES = 10; // 한 사람이 로그인해 둘 수 있는 기기

const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
const unb64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const grind = (pw, salt, [n, r, p]) => new Uint8Array(scryptSync(pw.normalize('NFC'), salt, SIZE, { N: 2 ** n, r, p }));
// 없는 아이디도 같은 시간이 걸리게 대신 가는 값. 무엇을 넣어도 맞지 않는다
const NOBODY = `${COST.join('.')}$AAAAAAAAAAAAAAAAAAAAAA==$${'A'.repeat(43)}=`;

export const loginKey = (v) => {
  const key = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return LOGIN_RE.test(key) ? key : '';
};

export class Logins {
  constructor(office, writes) {
    this.o = office;
    this.writes = writes; // 하루에 이만큼 썼으면 틀린 횟수를 더 적지 않는다(메모리의 횟수 제한은 그대로다)
  }

  migrate() {
    const { o } = this;
    o.rows('CREATE TABLE IF NOT EXISTS logins (user_id TEXT PRIMARY KEY, id_key TEXT NOT NULL UNIQUE, pw TEXT NOT NULL, at INTEGER NOT NULL)');
    o.rows('CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, seen INTEGER NOT NULL) WITHOUT ROWID');
    o.rows('CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id)');
    o.rows('CREATE TABLE IF NOT EXISTS misses (k TEXT PRIMARY KEY, n INTEGER NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID');
    o.rows('DELETE FROM misses WHERE at < ?', Date.now() - HOUR);
  }

  // 토큰의 주인. 첫 토큰부터 보고, 없으면 로그인한 기기의 것을 본다. cols 는 코드 안의 고정 문자열만
  userOf(tokenHash, cols) {
    return this.o.row(`SELECT ${cols} FROM users WHERE token_hash = ?`, tokenHash)
      || this.o.row(`SELECT ${cols} FROM users WHERE id = (SELECT user_id FROM sessions WHERE token_hash = ?)`, tokenHash);
  }

  // 이 서버에서 비밀번호를 갈 수 있나. 켜진 뒤 한 번만 해 본다. 배포한 곳에서 아이디를 만들어 보지 않고도 확인하려고 둔다
  able() {
    if (this.works === undefined) {
      try {
        this.works = grind('점검', new Uint8Array(16), COST).length === SIZE;
      } catch (err) {
        console.error(err);
        this.works = false;
      }
    }
    return this.works;
  }

  // 이 사원의 아이디. 없으면 빈 글
  of(user) {
    return this.o.row('SELECT id_key FROM logins WHERE user_id = ?', user)?.id_key || '';
  }

  all() {
    return new Map(this.o.rows('SELECT user_id, id_key FROM logins').map((l) => [l.user_id, l.id_key]));
  }

  taken(key) {
    return Boolean(this.o.row('SELECT 1 AS x FROM logins WHERE id_key = ?', key));
  }

  // 비밀번호를 한 번 갈아도 되나. 몰리면 거절해서 걷고 말하는 일이 밀리지 않게 한다
  busy() {
    return this.o.tooMany('hash', ...HASHES);
  }

  set(user, key, pw) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    this.o.rows(
      `INSERT INTO logins (user_id, id_key, pw, at) VALUES (?, ?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET pw = excluded.pw, at = excluded.at`,
      user, key, `${COST.join('.')}$${b64(salt)}$${b64(grind(pw, salt, COST))}`, Date.now(),
    );
  }

  // 로그인을 해 봐도 되나. 안 되면 까닭의 코드. ip 와 id 는 해시
  refusal(ip, id) {
    if (PER_IP.some(([max, span]) => this.o.tooMany(`login:${span}:${ip}`, max, span))) return 'rate';
    const since = Date.now() - HOUR;
    const over = (k, max) => this.o.row('SELECT 1 AS x FROM misses WHERE k = ? AND at > ? AND n >= ?', k, since, max);
    if (over(ip, IP_MISSES) || over(id, ID_MISSES)) return 'login_wait';
    return this.busy() ? 'login_busy' : null;
  }

  // 맞으면 사원 번호. 아이디가 없을 때와 비밀번호가 틀렸을 때를 밖에서 가릴 수 없게 똑같이 간다
  match(key, pw) {
    const l = this.o.row('SELECT user_id, pw FROM logins WHERE id_key = ?', key);
    const [cost, salt, hash] = (l?.pw || NOBODY).split('$');
    const same = timingSafeEqual(grind(pw, unb64(salt), cost.split('.').map(Number)), unb64(hash));
    return l && same ? l.user_id : null;
  }

  // 틀린 것은 저장해서 서버가 잠들어도 이어서 센다
  miss(...keys) {
    if (this.o.writesLeft(this.writes) <= 0) return;
    const now = Date.now();
    this.o.rows('DELETE FROM misses WHERE at < ?', now - HOUR);
    for (const k of keys) this.o.rows('INSERT INTO misses (k, n, at) VALUES (?, 1, ?) ON CONFLICT (k) DO UPDATE SET n = n + 1', k, now);
  }

  forgive(k) {
    this.o.rows('DELETE FROM misses WHERE k = ?', k);
  }

  // 로그인한 기기 하나를 더한다. 넘치면 오래 안 쓴 기기부터 뺀다
  open(user, tokenHash) {
    this.o.rows(
      'DELETE FROM sessions WHERE token_hash IN (SELECT token_hash FROM sessions WHERE user_id = ? ORDER BY seen DESC LIMIT -1 OFFSET ?)',
      user, DEVICES - 1,
    );
    this.o.rows('INSERT INTO sessions (token_hash, user_id, seen) VALUES (?, ?, ?)', tokenHash, user, Date.now());
  }

  // 접속할 때 하루에 한 번만 적는다
  touch(tokenHash) {
    const now = Date.now();
    this.o.rows('UPDATE sessions SET seen = ? WHERE token_hash = ? AND seen < ?', now, tokenHash, now - DAY);
  }

  // 이 기기에서만 나간다. 입사할 때 받은 첫 토큰은 이어 하기 코드이기도 해서 그대로 둔다
  close(tokenHash) {
    this.o.rows('DELETE FROM sessions WHERE token_hash = ?', tokenHash);
  }

  // 다른 기기와 전에 복사한 이어 하기 코드를 모두 끊고, 이 기기에 줄 새 토큰만 남긴다
  only(user, tokenHash) {
    this.o.rows('DELETE FROM sessions WHERE user_id = ?', user);
    this.o.rows('UPDATE users SET token_hash = ? WHERE id = ?', tokenHash, user);
  }

  purge(user) {
    this.o.rows('DELETE FROM logins WHERE user_id = ?', user);
    this.o.rows('DELETE FROM sessions WHERE user_id = ?', user);
  }
}
