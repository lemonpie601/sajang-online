// 도장 찍기. 혼자 하는 놀이다. 서버는 씨앗과 시각을 내주고, 끝나면 찍은 순서를 받아 같은 셈으로 다시 채점한다.
import { LEAD, TIME, dayOf, grade } from '../../public/js/play/stampdeck.js';
import { dice } from './tools.js';

const LATE_MS = 10_000; // 끝난 뒤 결과가 닿기를 기다리는 시간
const EARLY_MS = 300;
const STARTS_PER_MIN = 8;
const TOP = 10;

export class Stamp {
  static rates = { stp: [6, 5000] };

  constructor(play) {
    this.o = play.o;
    this.runs = new Map(); // {사원: {seed, day, at, timer}}
    this.top = null; // 오늘의 순위 {day, at, list}
    this.scoreDay = -1;
    this.scores = new Map(); // {사원: 오늘 최고 점수}
  }

  migrate() {
    this.o.rows('CREATE TABLE IF NOT EXISTS stamps (id TEXT PRIMARY KEY, day INTEGER NOT NULL, n INTEGER NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID');
  }

  forget(id) {
    this.top = null;
    this.scores.delete(id);
    this.o.rows('DELETE FROM stamps WHERE id = ?', id);
  }

  // {t:'stp', k:'top'} 순위 보기 | k:'go' 시작 | k:'end', l 찍은 순서 | k:'off' 그만두기
  stp(ws, a, msg) {
    if (msg.k === 'top') this.o.send(ws, { t: 'stp', k: 'top', ...this.board(a) });
    else if (msg.k === 'go') this.start(ws, a);
    else if (msg.k === 'end') this.finish(ws, a, msg.l);
    else if (msg.k === 'off') this.stop(a.id);
  }

  start(ws, a) {
    this.stop(a.id);
    if (this.o.tooMany(`stp:${a.id}`, STARTS_PER_MIN)) {
      this.o.send(ws, { t: 'stp', k: 'no', why: 'often' });
      return;
    }
    const now = Date.now();
    const run = { seed: dice(2 ** 32), day: dayOf(now), at: now, timer: setTimeout(() => this.stop(a.id), LEAD + TIME + LATE_MS + 500) };
    this.runs.set(a.id, run);
    this.o.send(ws, { t: 'stp', k: 'go', s: run.seed, d: run.day });
  }

  finish(ws, a, list) {
    const run = this.runs.get(a.id);
    if (!run) return;
    this.stop(a.id);
    const past = Date.now() - run.at - LEAD - TIME;
    const g = past >= -EARLY_MS && past <= LATE_MS ? grade(run.seed, run.day, list) : null;
    const up = Boolean(g) && this.save(a, run.day, g.score);
    this.o.send(ws, { t: 'stp', k: 'end', n: g ? g.score : null, up: up ? 1 : 0, ...this.board(a) });
  }

  stop(id) {
    clearTimeout(this.runs.get(id)?.timer);
    this.runs.delete(id);
  }

  // 오늘의 내 최고 점수
  mine(id, day) {
    if (this.scoreDay !== day) {
      this.scoreDay = day;
      this.scores.clear();
    }
    if (this.scores.has(id)) return this.scores.get(id);
    const n = this.o.row('SELECT n FROM stamps WHERE id = ? AND day = ?', id, day)?.n || 0;
    if (this.scores.size > 3000) this.scores.clear();
    this.scores.set(id, n);
    return n;
  }

  save(a, day, n) {
    if (n <= this.mine(a.id, day) || !this.o.canSave(null, a)) return false;
    if (this.cleared !== day) {
      this.cleared = day;
      this.o.rows('DELETE FROM stamps WHERE day < ?', day);
    }
    this.o.rows('INSERT OR REPLACE INTO stamps (id, day, n, at) VALUES (?, ?, ?, ?)', a.id, day, n, Date.now());
    this.scores.set(a.id, n);
    this.top = null;
    return true;
  }

  // 가려지거나 차단된 사원은 빠진다. 여럿이 잇달아 봐도 5초에 한 번만 읽는다
  board(a) {
    const now = Date.now();
    const day = dayOf(now);
    if (this.top?.day !== day || now - this.top.at > 5000) {
      const list = this.o.rows(
        `SELECT s.id, s.n FROM stamps s JOIN users u ON u.id = s.id
         WHERE s.day = ? AND u.hidden = 0 AND u.banned = 0 ORDER BY s.n DESC, s.at LIMIT ${TOP}`, day,
      );
      this.top = { day, at: now, list };
    }
    const names = this.o.profilesOf(this.top.list.map((r) => r.id));
    return { top: this.top.list.map((r) => [r.id, names.get(r.id)?.name || '사원', r.n]), me: this.mine(a.id, day) };
  }

  left(a) {
    this.stop(a.id);
  }
}
