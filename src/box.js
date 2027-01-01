// 사원 한 사람의 사진첩. 사원마다 Durable Object 를 따로 두어서 사진이 사옥("hq")의 저장소를 먹지 않는다.
// 밖에서는 부를 길이 없고, 사옥이 로그인을 확인한 뒤에만 부른다. 답의 w 는 쓴 행 수로, 사옥이 하루 한도에 더한다.
import { DurableObject } from 'cloudflare:workers';

const GONE_KEPT = 2000;

export class Box extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.w = 0;
    this.ready = false;
  }

  rows(query, ...args) {
    const cursor = this.sql.exec(query, ...args);
    const list = cursor.toArray();
    this.w += cursor.rowsWritten;
    return list;
  }

  // 저장소를 건드리지 않고 답만 한다. 배포한 곳에서 사진첩이 열리는지 볼 때 쓴다
  ping() {
    return true;
  }

  // at 은 찍은 시각(ms)이고 사진의 번호이기도 하다. img 가 맨 뒤라서 나머지 칸만 읽을 때는 사진을 건너뛴다.
  // gone 은 지운 사진의 번호. 그 사진을 가지고 있던 다른 기기도 지우게 하려고 남긴다
  open() {
    this.w = 0;
    if (this.ready) return;
    this.rows(`CREATE TABLE IF NOT EXISTS photos (
      at INTEGER PRIMARY KEY, f TEXT NOT NULL, r TEXT NOT NULL, w INTEGER NOT NULL, h INTEGER NOT NULL, n INTEGER NOT NULL, img BLOB NOT NULL)`);
    this.rows('CREATE TABLE IF NOT EXISTS gone (at INTEGER PRIMARY KEY)');
    this.ready = true;
  }

  sum() {
    return this.rows('SELECT COUNT(*) AS n, COALESCE(SUM(n), 0) AS bytes FROM photos')[0];
  }

  index() {
    this.open();
    return {
      list: this.rows('SELECT at, f, r, w, h FROM photos ORDER BY at DESC').map((p) => [p.at, p.f, p.r, p.w, p.h]),
      gone: this.rows('SELECT at FROM gone').map((g) => g.at),
      w: this.w,
    };
  }

  // 새것부터 max 장까지만 받는다. 이미 있거나 지운 사진은 건너뛴다. took: 이제 여기에 있는 것
  put(items, max) {
    this.open();
    const took = [];
    let { n, bytes } = this.sum();
    const ats = JSON.stringify(items.map((p) => p.at));
    const gone = new Set(this.rows('SELECT at FROM gone WHERE at IN (SELECT value FROM json_each(?))', ats).map((r) => r.at));
    const have = new Set(this.rows('SELECT at FROM photos WHERE at IN (SELECT value FROM json_each(?))', ats).map((r) => r.at));
    for (const p of items) {
      if (gone.has(p.at)) continue;
      if (!have.has(p.at)) {
        if (n >= max) continue;
        this.rows('INSERT INTO photos (at, f, r, w, h, n, img) VALUES (?, ?, ?, ?, ?, ?, ?)', p.at, p.f, p.r, p.w, p.h, p.img.byteLength, p.img.slice().buffer);
        have.add(p.at);
        n += 1;
        bytes += p.img.byteLength;
      }
      took.push(p.at);
    }
    return { took, n, bytes, w: this.w };
  }

  drop(ats) {
    this.open();
    const list = JSON.stringify(ats);
    this.rows('DELETE FROM photos WHERE at IN (SELECT value FROM json_each(?))', list);
    this.rows('INSERT OR IGNORE INTO gone (at) SELECT value FROM json_each(?)', list);
    this.rows('DELETE FROM gone WHERE at <= (SELECT at FROM gone ORDER BY at DESC LIMIT 1 OFFSET ?)', GONE_KEPT);
    return { ...this.sum(), w: this.w };
  }

  get(ats) {
    this.open();
    return this.rows('SELECT at, f, r, w, h, img FROM photos WHERE at IN (SELECT value FROM json_each(?))', JSON.stringify(ats))
      .map((p) => ({ ...p, img: new Uint8Array(p.img) }));
  }

  // 퇴사한 사원의 것. 통째로 비운다
  async wipe() {
    this.ready = false;
    await this.ctx.storage.deleteAll();
  }
}
