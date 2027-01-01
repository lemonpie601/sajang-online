// 문자(1:1 대화 + 단톡방).
// 1:1 대화는 두 사원(a, b)이 한 행이고, 단톡방(g_...)은 text_groups + text_group_members 표에 저장한다.
// 바뀐 대화만 몇 초에 한 번 저장한다. 사진·동영상은 [번호, 가로, 세로] 또는 [번호, 가로, 세로, 'v', 길이]를 함께 적는다.
import { GROUPS, LIMITS } from '../public/js/shared.js';

export const TEXT_RATES = {
  dm: [20, 10_000],
  dms: [5, 5000],
  dmo: [10, 5000],
  dmr: [10, 5000],
  dmx: [5, 5000],
  gnew: [4, 10_000],
  ginv: [8, 10_000],
  gren: [6, 10_000],
};
const KEPT = 60; // 1:1 한 쌍에 남기는 말
const SHOWN = 60; // 목록에 보이는 대화
const LOADED = 200; // 한 사원의 대화를 한 번에 읽는 수. 지운 대화도 자리를 차지하므로 SHOWN 보다 넉넉히
const CACHE = 1500; // 메모리에 두는 쌍. 넘으면 저장하고 비운다
const LINES = 6;
const DAY = 86_400_000;
const TTL_DAYS = 60;
const BURST = [6, 10_000];
const PER_DAY = 300;
const COLD = [10, 3_600_000]; // 답장을 한 번도 안 준 상대에게는 한 시간에 이 사람 수까지
const ID_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';
const newGid = () => `g_${[...crypto.getRandomValues(new Uint8Array(10))].map((b) => ID_CHARS[b % 36]).join('')}`;
export const isId = (v) => typeof v === 'string' && /^[a-z0-9]{10}$/.test(v);
export const isGid = (v) => typeof v === 'string' && /^g_[a-z0-9]{10}$/.test(v);

export class Texts {
  constructor(office, clean) {
    this.o = office;
    this.clean = clean;
    this.pairs = new Map(); // {'a b': 쌍}. 쌍 = {k, ids: [a, b], l: [[말한 쪽 0|1, 말, 때, 사진?]], r: [읽은 때], x: [지운 때], y: [말한 적 있나], at}
    this.lists = new Map(); // {사원: Set(쌍 이름)}. 있으면 그 사원의 대화는 모두 메모리에 있다
    this.dirty = new Set();
    this.groups = new Map(); // {gid: {id, name, owner, members: Set<uid>, l: [[by, m, at, pic?]], r: {}, x: {}, at}}
    this.userGroups = new Map(); // {uid: Set<gid>}
    this.dirtyGroups = new Set();
    this.groupsEmpty = null;
    this.last = 0; // 마지막 말의 때
    this.cold = new Map(); // {사원: Map(답이 없는 상대: 보낸 때)}
    this.empty = null; // texts 표가 비어 있으면 true (접속마다 빈 표를 조회하지 않으려고)
  }

  migrate() {
    const { o } = this;
    o.rows(`CREATE TABLE IF NOT EXISTS texts (
      a TEXT NOT NULL, b TEXT NOT NULL, v TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (a, b)) WITHOUT ROWID`);
    o.rows('CREATE INDEX IF NOT EXISTS texts_b ON texts (b)');
    o.rows(`CREATE TABLE IF NOT EXISTS text_groups (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, owner TEXT NOT NULL, v TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID`);
    o.rows(`CREATE TABLE IF NOT EXISTS text_group_members (
      gid TEXT NOT NULL, uid TEXT NOT NULL, joined_at INTEGER NOT NULL, PRIMARY KEY (gid, uid)) WITHOUT ROWID`);
    o.rows('CREATE INDEX IF NOT EXISTS text_group_members_uid ON text_group_members (uid)');
    // 잠들었다 깰 때마다 표를 다 훑지 않게 하루에 한 번만 치운다
    const day = String(Math.floor(Date.now() / DAY));
    if (o.row("SELECT v FROM meta WHERE k = 'texts'")?.v !== day) {
      const cut = Date.now() - TTL_DAYS * DAY;
      o.rows('DELETE FROM texts WHERE at < ?', cut);
      o.rows('DELETE FROM text_group_members WHERE gid IN (SELECT id FROM text_groups WHERE at < ?)', cut);
      o.rows('DELETE FROM text_groups WHERE at < ?', cut);
      o.rows("INSERT OR REPLACE INTO meta (k, v) VALUES ('texts', ?)", day);
    }
    this.empty = !o.row('SELECT 1 AS x FROM texts LIMIT 1');
    this.groupsEmpty = !o.row('SELECT 1 AS x FROM text_groups LIMIT 1');
  }

  save() {
    for (const k of this.dirty) {
      const { ids, l, r, x, y, at } = this.pairs.get(k);
      if (l.length) {
        this.o.rows(
          'INSERT INTO texts (a, b, v, at) VALUES (?, ?, ?, ?) ON CONFLICT (a, b) DO UPDATE SET v = excluded.v, at = excluded.at',
          ...ids, JSON.stringify({ l, r, x, y }), at,
        );
      } else this.o.rows('DELETE FROM texts WHERE a = ? AND b = ?', ...ids);
    }
    this.dirty.clear();

    for (const gid of this.dirtyGroups) {
      const g = this.groups.get(gid);
      if (g && g.members.size) {
        this.o.rows(
          'INSERT INTO text_groups (id, name, owner, v, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, owner = excluded.owner, v = excluded.v, at = excluded.at',
          g.id, g.name, g.owner, JSON.stringify({ l: g.l, r: g.r, x: g.x }), g.at,
        );
      } else {
        this.o.rows('DELETE FROM text_group_members WHERE gid = ?', gid);
        this.o.rows('DELETE FROM text_groups WHERE id = ?', gid);
      }
    }
    this.dirtyGroups.clear();

    if (this.pairs.size > CACHE) {
      this.pairs.clear();
      this.lists.clear();
    }
  }

  touch(p) {
    this.dirty.add(p.k);
    this.o.tidyLater();
  }

  touchGroup(g) {
    this.dirtyGroups.add(g.id);
    this.o.tidyLater();
  }

  put(p) {
    this.pairs.set(p.k, p);
    for (const id of p.ids) this.lists.get(id)?.add(p.k);
    if (this.pairs.size > CACHE) this.o.tidyLater();
    return p;
  }

  // 저장된 행을 쌍으로. 이미 메모리에 있으면 그것이 더 새것이다
  read({ a, b, v, at }) {
    const k = `${a} ${b}`;
    return this.pairs.get(k) || this.put({ k, ids: [a, b], ...JSON.parse(v), at });
  }

  // 두 사원의 쌍. 나눈 말이 없으면 null, make 면 새로 만든다
  get(me, other, make = false) {
    const ids = me < other ? [me, other] : [other, me];
    const k = ids.join(' ');
    const p = this.pairs.get(k);
    if (p) return p;
    if (!this.empty) {
      const row = this.o.row('SELECT a, b, v, at FROM texts WHERE a = ? AND b = ?', ...ids);
      if (row) return this.read(row);
    }
    return make ? this.put({ k, ids, l: [], r: [0, 0], x: [0, 0], y: [0, 0], at: 0 }) : null;
  }

  /* ── 단톡방 ── */
  getGroup(gid) {
    if (!isGid(gid)) return null;
    const hit = this.groups.get(gid);
    if (hit) return hit;
    if (this.groupsEmpty) return null;
    const row = this.o.row('SELECT id, name, owner, v, at FROM text_groups WHERE id = ?', gid);
    if (!row) return null;
    const mems = this.o.rows('SELECT uid FROM text_group_members WHERE gid = ? ORDER BY joined_at ASC', gid).map((r) => r.uid);
    const parsed = JSON.parse(row.v);
    const g = {
      id: row.id,
      name: row.name,
      owner: row.owner,
      members: new Set(mems),
      l: parsed.l || [],
      r: parsed.r || {},
      x: parsed.x || {},
      at: row.at,
    };
    this.groups.set(gid, g);
    for (const uid of g.members) this.userGroups.get(uid)?.add(gid);
    return g;
  }

  isMember(gid, uid) {
    const g = this.getGroup(gid);
    return Boolean(g?.members.has(uid));
  }

  groupIdsOf(uid) {
    if (this.groupsEmpty) return new Set();
    let set = this.userGroups.get(uid);
    if (!set) {
      set = new Set(this.o.rows('SELECT gid FROM text_group_members WHERE uid = ?', uid).map((r) => r.gid));
      for (const gid of this.dirtyGroups) if (this.groups.get(gid)?.members.has(uid)) set.add(gid);
      this.userGroups.set(uid, set);
    }
    return set;
  }

  groupInfo(g) {
    const ids = [...g.members];
    const profs = this.o.profilesOf(ids);
    return {
      id: g.id,
      name: g.name,
      owner: g.owner,
      members: ids.map((id) => profs.get(id)).filter(Boolean),
    };
  }

  groupView(g, uid) {
    const cut = g.x[uid] || 0;
    const l = g.l.filter(([, , at]) => at > cut);
    const readAt = g.r[uid] || 0;
    const n = l.filter(([by, , at]) => by !== uid && at > readAt).length;
    return { g, l, n };
  }

  groupList(uid) {
    const ids = this.groupIdsOf(uid);
    const out = [];
    for (const gid of ids) {
      const g = this.getGroup(gid);
      if (!g || !g.members.has(uid)) continue;
      out.push(this.groupView(g, uid));
    }
    return out.sort((a, b) => b.g.at - a.g.at);
  }

  createGroup(ownerId, rawName, rawMembers) {
    const who = this.o.userById(ownerId);
    if (!who || who.banned || who.hidden) return { error: '지금은 단톡방을 만들 수 없어요.' };
    if (!this.o.canSave()) return { error: '오늘은 단톡방을 더 만들 수 없어요. 오전 9시가 지나면 다시 돼요.' };
    if (this.groupIdsOf(ownerId).size >= GROUPS.perUser) {
      return { error: `단톡방은 최대 ${GROUPS.perUser}개까지 참여할 수 있어요.` };
    }
    const unique = [...new Set((Array.isArray(rawMembers) ? rawMembers : []).filter((id) => isId(id) && id !== ownerId))];
    const invited = unique.filter((id) => {
      const u = this.o.userById(id);
      return u && !u.banned;
    });
    if (!invited.length) return { error: '초대할 사원을 한 명 이상 골라 주세요.' };
    if (invited.length + 1 > GROUPS.maxMembers) return { error: `단톡방은 최대 ${GROUPS.maxMembers}명까지 함께할 수 있어요.` };

    const members = [ownerId, ...invited];
    const profs = this.o.profilesOf(members);
    let name = this.clean(typeof rawName === 'string' ? rawName : '', LIMITS.groupName);
    if (!name) {
      const names = members.map((id) => profs.get(id)?.name).filter(Boolean);
      name = names.length <= 3 ? names.join(', ') : `${names.slice(0, 2).join(', ')} 외 ${names.length - 2}명`;
      name = this.clean(name, LIMITS.groupName) || '단톡방';
    }

    this.groupsEmpty = false;
    const gid = newGid();
    const now = this.last = Math.max(Date.now(), this.last + 1);
    const r = {};
    const x = {};
    for (const uid of members) {
      r[uid] = now;
      x[uid] = 0;
      this.o.rows('INSERT INTO text_group_members (gid, uid, joined_at) VALUES (?, ?, ?)', gid, uid, now);
    }
    const g = { id: gid, name, owner: ownerId, members: new Set(members), l: [], r, x, at: now };
    this.groups.set(gid, g);
    for (const uid of members) this.userGroups.get(uid)?.add(gid);
    this.o.rows(
      'INSERT INTO text_groups (id, name, owner, v, at) VALUES (?, ?, ?, ?, ?)',
      g.id, g.name, g.owner, JSON.stringify({ l: g.l, r: g.r, x: g.x }), g.at,
    );
    return { g };
  }

  inviteGroup(gid, actorId, rawMembers) {
    const g = this.getGroup(gid);
    if (!g || !g.members.has(actorId)) return { error: '참여 중인 단톡방이 아니에요.' };
    if (!this.o.canSave()) return { error: '오늘은 초대할 수 없어요. 오전 9시가 지나면 다시 돼요.' };
    const unique = [...new Set((Array.isArray(rawMembers) ? rawMembers : []).filter((id) => isId(id) && !g.members.has(id)))];
    const added = unique.filter((id) => {
      const u = this.o.userById(id);
      return u && !u.banned && this.groupIdsOf(id).size < GROUPS.perUser;
    });
    if (!added.length) return { error: '초대할 수 있는 새 사원이 없어요.' };
    if (g.members.size + added.length > GROUPS.maxMembers) {
      return { error: `단톡방은 최대 ${GROUPS.maxMembers}명까지 함께할 수 있어요.` };
    }
    const now = this.last = Math.max(Date.now(), this.last + 1, g.at + 1);
    for (const uid of added) {
      g.members.add(uid);
      g.r[uid] = now;
      g.x[uid] = now;
      this.userGroups.get(uid)?.add(gid);
      this.o.rows('INSERT OR IGNORE INTO text_group_members (gid, uid, joined_at) VALUES (?, ?, ?)', gid, uid, now);
    }
    g.at = now;
    this.dirtyGroups.delete(gid);
    this.o.rows('UPDATE text_groups SET v = ?, at = ? WHERE id = ?', JSON.stringify({ l: g.l, r: g.r, x: g.x }), g.at, gid);
    return { g, added };
  }

  renameGroup(gid, actorId, rawName) {
    const g = this.getGroup(gid);
    if (!g || !g.members.has(actorId)) return { error: '참여 중인 단톡방이 아니에요.' };
    const name = this.clean(typeof rawName === 'string' ? rawName : '', LIMITS.groupName);
    if (!name) return { error: '단톡방 이름을 적어 주세요.' };
    if (!this.o.canSave()) return { error: '오늘은 이름을 바꿀 수 없어요.' };
    g.name = name;
    this.o.rows('UPDATE text_groups SET name = ? WHERE id = ?', g.name, gid);
    return { g };
  }

  leaveGroup(gid, uid) {
    const g = this.getGroup(gid);
    if (!g || !g.members.has(uid)) return null;
    g.members.delete(uid);
    delete g.r[uid];
    delete g.x[uid];
    this.userGroups.get(uid)?.delete(gid);
    this.o.rows('DELETE FROM text_group_members WHERE gid = ? AND uid = ?', gid, uid);
    if (!g.members.size) {
      this.forget(g.l);
      this.groups.delete(gid);
      this.dirtyGroups.delete(gid);
      this.o.rows('DELETE FROM text_groups WHERE id = ?', gid);
      return { id: gid, gone: true };
    }
    if (g.owner === uid) g.owner = [...g.members][0];
    this.dirtyGroups.delete(gid);
    this.o.rows('UPDATE text_groups SET owner = ?, v = ? WHERE id = ?', g.owner, JSON.stringify({ l: g.l, r: g.r, x: g.x }), gid);
    return { id: gid, g, left: uid };
  }

  // 이 사원에게 보이는 1:1 대화들, 새것부터 [{p: 쌍, i: 내 쪽, l: 보이는 말, n: 안 읽은 수}]
  list(id) {
    if (this.empty) return [];
    let keys = this.lists.get(id);
    if (!keys) {
      keys = new Set();
      const rows = this.o.rows(
        `SELECT * FROM (SELECT a, b, v, at FROM texts WHERE a = ? UNION ALL SELECT a, b, v, at FROM texts WHERE b = ?)
         ORDER BY at DESC LIMIT ?`, id, id, LOADED,
      );
      for (const row of rows) keys.add(this.read(row).k);
      for (const k of this.dirty) if (this.pairs.get(k).ids.includes(id)) keys.add(k); // 아직 안 적은 새 대화
      this.lists.set(id, keys);
    }
    return [...keys].map((k) => this.view(this.pairs.get(k), id)).filter((c) => c.l.length)
      .sort((c, d) => d.p.at - c.p.at).slice(0, SHOWN);
  }

  view(p, id) {
    const i = p.ids.indexOf(id);
    const l = p.l.filter(([, , at]) => at > p.x[i]);
    return { p, i, l, n: l.filter(([who, , at]) => who !== i && at > p.r[i]).length };
  }

  unread(id) {
    const dmN = this.list(id).reduce((sum, c) => sum + c.n, 0);
    const grpN = this.groupList(id).reduce((sum, c) => sum + c.n, 0);
    return dmN + grpN;
  }

  tell(id, message) {
    const p = this.o.online.get(id);
    if (p?.ws.readyState === 1) this.o.send(p.ws, message);
  }

  // 안 읽은 말이 있었으면 읽은 것으로 하고 상대에게 알린다
  seen(id, other, { p, i, n }) {
    if (!n) return;
    p.r[i] = Math.max(Date.now(), p.at);
    if (this.o.canSave()) this.touch(p); // 못 쓰는 날에는 서버가 깨어 있는 동안만 기억한다
    this.tell(other, { t: 'dmr', id, at: p.r[i] });
  }

  seenGroup(uid, g) {
    const cur = g.r[uid] || 0;
    const next = Math.max(Date.now(), g.at);
    if (cur >= g.at) return;
    g.r[uid] = next;
    if (this.o.canSave()) this.touchGroup(g);
    for (const member of g.members) if (member !== uid) this.tell(member, { t: 'dmr', id: g.id, by: uid, at: next });
  }

  // 줄바꿈만 살리고 나머지는 다른 글과 같은 규칙으로 다듬는다. 넘치는 줄은 마지막 줄에 이어 붙인다
  tidyText(m) {
    if (typeof m !== 'string') return '';
    const lines = m.split(/\r\n?|[\n\u2028\u2029]/).map((s) => this.clean(s, LIMITS.text)).join('\n').replace(/\n{3,}/g, '\n\n').trim().split('\n');
    const text = [...lines.slice(0, LINES - 1), lines.slice(LINES - 1).filter(Boolean).join(' ')].join('\n').trim();
    return Array.from(text).slice(0, LIMITS.text).join('').trim();
  }

  // 못 보내는 까닭. 보낼 수 있으면 null
  refusal(id, to) {
    if (isGid(to)) {
      const g = this.getGroup(to);
      if (!g || !g.members.has(id)) return '참여 중인 단톡방이 아니에요.';
      if (this.o.tooMany(`dm:${id}`, ...BURST)) return '조금 천천히 보내 주세요. 10초에 6개까지 보낼 수 있어요.';
      if (this.o.tooMany(`dms:${id}`, PER_DAY, DAY)) return `문자는 하루에 ${PER_DAY}개까지 보낼 수 있어요. 내일 다시 보내 주세요.`;
      if (!this.o.canSave()) return '오늘은 문자를 더 보낼 수 없어요. 오전 9시가 지나면 다시 돼요.';
      return null;
    }
    if (to === id) return '나에게는 문자를 보낼 수 없어요.';
    const user = isId(to) ? this.o.userById(to) : null;
    if (!user) return '퇴사했거나 없는 사원이에요.';
    if (user.banned) return '지금은 문자를 받을 수 없는 사원이에요.';
    if (this.o.tooMany(`dm:${id}`, ...BURST)) return '조금 천천히 보내 주세요. 10초에 6개까지 보낼 수 있어요.';
    if (this.o.tooMany(`dms:${id}`, PER_DAY, DAY)) return `문자는 하루에 ${PER_DAY}개까지 보낼 수 있어요. 내일 다시 보내 주세요.`;
    if (!this.o.canSave()) return '오늘은 문자를 더 보낼 수 없어요. 오전 9시가 지나면 다시 돼요.';
    if (!this.answered(id, to) && !this.knock(id, to)) return `답장이 없는 새 상대에게는 한 시간에 ${COLD[0]}명까지 보낼 수 있어요.`;
    return null;
  }

  answered(id, to) {
    const p = this.get(id, to);
    return Boolean(p?.y[p.ids.indexOf(to)]);
  }

  // 답이 없는 상대에게 말을 걸어도 되나. 같은 사람에게 또 보내는 것은 한 명으로 센다
  knock(id, to) {
    const now = Date.now();
    if (this.cold.size > 1000) for (const [k, m] of this.cold) if (![...m.values()].some((at) => now - at < COLD[1])) this.cold.delete(k);
    const mine = this.cold.get(id) || new Map();
    for (const [k, at] of mine) if (now - at >= COLD[1]) mine.delete(k);
    if (!mine.has(to)) {
      if (mine.size >= COLD[0]) return false;
      mine.set(to, now);
    }
    this.cold.set(id, mine);
    return true;
  }

  // pic: 붙인 사진·동영상 [번호, 가로, 세로] 또는 [번호, 가로, 세로, 'v', 길이]
  add(from, to, m, pic) {
    if (isGid(to)) {
      const g = this.getGroup(to);
      if (!g) return 0;
      g.at = this.last = Math.max(Date.now(), this.last + 1, g.at + 1);
      g.l.push([from, m, g.at, ...(pic ? [pic] : [])]);
      while (g.l.length > GROUPS.kept) this.forget([g.l.shift()]);
      g.r[from] = g.at;
      this.touchGroup(g);
      return g.at;
    }
    this.empty = false;
    const p = this.get(from, to, true);
    const i = p.ids.indexOf(from);
    // 때로 순서를 매기고 읽은 때, 지운 때와 견주므로 겹치지 않게 한다
    p.at = this.last = Math.max(Date.now(), this.last + 1, p.at + 1, p.x[0] + 1, p.x[1] + 1);
    p.l.push([i, m, p.at, ...(pic ? [pic] : [])]);
    while (p.l.length > KEPT) this.forget([p.l.shift()]);
    p.y[i] = 1;
    this.cold.get(to)?.delete(from);
    this.touch(p);
    return p.at;
  }

  // 적고, 접속해 있으면 바로 건넨다
  pass(from, to, m, pic) {
    const at = this.add(from, to, m, pic);
    if (isGid(to)) {
      const g = this.getGroup(to);
      if (g) {
        const info = this.groupInfo(g);
        const sender = this.o.profile(from);
        for (const uid of g.members) {
          if (uid !== from) {
            this.tell(uid, { t: 'dm', id: g.id, by: from, me: 0, m, at, ...(pic ? { x: pic } : {}), g: info, p: sender });
          }
        }
      }
      return at;
    }
    this.tell(to, { t: 'dm', id: from, me: 0, m, at, ...(pic ? { x: pic } : {}), p: this.o.profile(from) });
    return at;
  }

  // 없어지는 말에 붙은 사진·동영상도 지운다
  forget(list) {
    this.o.pics.drop(list.filter((x) => x[3]).map((x) => x[3][0]));
  }

  // 내 목록에서만 지운다. 둘 다 지운 말은 저장소에서도 없앤다
  erase(id, other) {
    const p = this.get(id, other);
    if (!p) return;
    const i = p.ids.indexOf(id);
    if (!p.l.some(([, , at]) => at > p.x[i])) return;
    p.x[i] = Math.max(Date.now(), p.at);
    const both = Math.min(...p.x);
    this.forget(p.l.filter(([, , at]) => at <= both));
    p.l = p.l.filter(([, , at]) => at > both);
    this.touch(p);
  }

  // 퇴사한 사원의 대화는 상대 쪽에서도 없애고, 참여하던 단톡방에서도 뺀다
  purge(id) {
    for (const [k, p] of this.pairs) {
      if (!p.ids.includes(id)) continue;
      this.pairs.delete(k);
      this.dirty.delete(k);
      for (const who of p.ids) this.lists.get(who)?.delete(k);
    }
    this.lists.delete(id);
    this.cold.delete(id);
    this.o.rows('DELETE FROM texts WHERE a = ? OR b = ?', id, id);

    for (const gid of [...this.groupIdsOf(id)]) {
      const res = this.leaveGroup(gid, id);
      if (res?.g) {
        const info = this.groupInfo(res.g);
        for (const uid of res.g.members) this.tell(uid, { t: 'gm', g: info, left: id });
      }
    }
    this.userGroups.delete(id);
    this.o.pics.purge(id);
  }
}

export const TEXT_HANDLERS = {
  dm(ws, a, msg) {
    const { texts } = this;
    const { to } = msg;
    const m = texts.tidyText(msg.m);
    if (!m) return;
    const q = Number.isInteger(msg.q) ? { q: msg.q } : {};
    const message = texts.refusal(a.id, to);
    if (message) {
      this.send(ws, { t: 'error', code: 'dm', message, ...(isId(to) || isGid(to) ? { to } : {}), ...q });
      return;
    }
    this.send(ws, { t: 'dm', id: to, ...(isGid(to) ? { by: a.id } : {}), me: 1, m, at: texts.pass(a.id, to, m), ...q });
  },

  // 대화 목록 (1:1 + 단톡방)
  dms(ws, a) {
    const list = this.texts.list(a.id);
    const other = (c) => c.p.ids[1 - c.i];
    const profiles = this.profilesOf(list.map(other));
    const dmRows = list.filter((c) => profiles.has(other(c))).map((c) => {
      const [who, m, at, x] = c.l.at(-1);
      return { p: profiles.get(other(c)), me: who === c.i ? 1 : 0, m, at, ...(x ? { x } : {}), n: c.n };
    });

    const grpRows = this.texts.groupList(a.id).map(({ g, l, n }) => {
      const last = l.at(-1);
      const info = this.texts.groupInfo(g);
      if (!last) return { g: info, me: 0, m: '', at: g.at, n: 0 };
      const [by, m, at, x] = last;
      return { g: info, by, me: by === a.id ? 1 : 0, m, at, ...(x ? { x } : {}), n };
    });

    const combined = [...dmRows, ...grpRows].sort((x, y) => y.at - x.at).slice(0, SHOWN);
    this.send(ws, { t: 'dms', l: combined });
  },

  // 대화 하나를 연다. 연 것이 곧 읽은 것이다
  dmo(ws, a, msg) {
    const { id } = msg;
    if (isGid(id)) {
      const g = this.texts.getGroup(id);
      if (!g || !g.members.has(a.id)) {
        this.send(ws, { t: 'error', code: 'dm', message: '참여 중인 단톡방이 아니에요.', to: id });
        return;
      }
      const c = this.texts.groupView(g, a.id);
      const info = this.texts.groupInfo(g);
      const extraIds = [...new Set(c.l.map(([by]) => by).filter((uid) => !g.members.has(uid)))];
      const senders = extraIds.length ? Object.fromEntries(this.profilesOf(extraIds)) : undefined;
      this.send(ws, {
        t: 'dmo',
        id,
        g: info,
        ...(senders ? { u: senders } : {}),
        l: c.l.map(([by, m, at, x]) => [by === a.id ? 1 : 0, m, at, x || null, by]),
        r: g.r,
      });
      this.texts.seenGroup(a.id, g);
      return;
    }

    const p = isId(id) && id !== a.id ? this.profile(id) : null;
    if (!p) {
      this.send(ws, { t: 'error', code: 'dm', message: '퇴사했거나 없는 사원이에요.', ...(isId(id) ? { to: id } : {}) });
      return;
    }
    const pair = this.texts.get(a.id, id);
    const c = pair && this.texts.view(pair, a.id);
    this.send(ws, { t: 'dmo', id, p, l: c ? c.l.map(([who, ...rest]) => [who === c.i ? 1 : 0, ...rest]) : [], r: c?.l.length ? pair.r[1 - c.i] : 0 });
    if (c) this.texts.seen(a.id, id, c);
  },

  dmr(ws, a, msg) {
    if (isGid(msg.id)) {
      const g = this.texts.getGroup(msg.id);
      if (g && g.members.has(a.id)) this.texts.seenGroup(a.id, g);
      return;
    }
    const pair = isId(msg.id) && msg.id !== a.id ? this.texts.get(a.id, msg.id) : null;
    if (pair) this.texts.seen(a.id, msg.id, this.texts.view(pair, a.id));
  },

  dmx(ws, a, msg) {
    if (isGid(msg.id)) {
      const res = this.texts.leaveGroup(msg.id, a.id);
      if (!res) return;
      this.send(ws, { t: 'dmx', id: msg.id });
      if (res.g) {
        const info = this.texts.groupInfo(res.g);
        for (const uid of res.g.members) this.texts.tell(uid, { t: 'gm', g: info, left: a.id });
      }
      return;
    }
    if (!isId(msg.id) || msg.id === a.id) return;
    this.texts.erase(a.id, msg.id);
    this.send(ws, { t: 'dmx', id: msg.id });
  },

  // 단톡방 만들기
  gnew(ws, a, msg) {
    const q = Number.isInteger(msg.q) ? { q: msg.q } : {};
    const res = this.texts.createGroup(a.id, msg.name, msg.members);
    if (res.error) {
      this.send(ws, { t: 'error', code: 'gnew', message: res.error, ...q });
      return;
    }
    const info = this.texts.groupInfo(res.g);
    this.send(ws, { t: 'gnew', g: info, at: res.g.at, ...q });
    for (const uid of res.g.members) {
      if (uid !== a.id) this.texts.tell(uid, { t: 'gnew', g: info, at: res.g.at });
    }
  },

  // 단톡방 초대
  ginv(ws, a, msg) {
    const res = this.texts.inviteGroup(msg.id, a.id, msg.members);
    if (res.error) {
      this.send(ws, { t: 'error', code: 'dm', message: res.error, ...(isGid(msg.id) ? { to: msg.id } : {}) });
      return;
    }
    const info = this.texts.groupInfo(res.g);
    for (const uid of res.g.members) this.texts.tell(uid, { t: 'gm', g: info, added: res.added, at: res.g.at });
  },

  // 단톡방 이름 변경
  gren(ws, a, msg) {
    const res = this.texts.renameGroup(msg.id, a.id, msg.name);
    if (res.error) {
      this.send(ws, { t: 'error', code: 'dm', message: res.error, ...(isGid(msg.id) ? { to: msg.id } : {}) });
      return;
    }
    const info = this.texts.groupInfo(res.g);
    for (const uid of res.g.members) this.texts.tell(uid, { t: 'gm', g: info });
  },
};
