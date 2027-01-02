// 사옥 라이어 게임 & 사옥 마피아 통합 멀티플레이 엔진.
// 라이어(3~12명): 역할 확인 → 토론 → 지목 투표 → 라이어 역전 제시어 맞히기
// 마피아(4~12명): 역할 확인 → 밤(마피아 암살·경찰 조사·의사 보호) → 낮 토론 → 처형 투표 반복
import { clean } from '../text.js';

const MAX_PLAYERS = 12;
const OPEN_MS = 60_000;
const ROLE_MS = 8_000;
const DISCUSS_MS = 60_000;
const VOTE_MS = 25_000;
const GUESS_MS = 22_000;
const NIGHT_MS = 25_000;

const TOPICS = {
  음식: ['떡볶이', '삼겹살', '초밥', '치킨', '김치찌개', '마라탕', '피자', '파스타', '아이스크림', '붕어빵', '삼각김밥', '칼국수', '햄버거', '냉면', '라멘'],
  사옥공간: ['1층 로비', '사내 카페', '편의점', '도서실', '회의실 A', '전략기획실', '크리에이티브팀', '복사실', '특수사업부', '문서 보관실', '옥상 정원', '엘리베이터', '비상계단', '안내데스크', '지하 기록동'],
  동물: ['고양이', '강아지', '펭귄', '판다', '여우', '호랑이', '기린', '코끼리', '돌고래', '부엉이', '토끼', '햄스터', '다람쥐', '수달', '알파카'],
  직업: ['바리스타', '탐정', '우주비행사', '요리사', '건축가', '마술사', '소방관', '영화감독', '의사', '프로그래머', '파일럿', '화가', '기자', '음악가', '사서'],
  물건: ['우산', '손전등', '셀카봉', '블루투스 스피커', '사원증', '화이트보드', '선풍기', '헤드폰', '카메라', '자전거', '텀블러', '노트북', '안경', '시계', '열쇠'],
  취미: ['캠핑', '등산', '사진 찍기', '베이킹', '그림 그리기', '노래방', '보드게임', '낚시', '요가', '자전거 타기', '독서', '영화 감상', '퍼즐 맞추기', '악기 연주', '산책'],
  여행지: ['제주도', '부산', '강릉', '경주', '도쿄', '파리', '뉴욕', '런던', '스위스', '하와이', '방콕', '로마', '아이슬란드', '여수', '전주'],
};
const TOPIC_NAMES = Object.keys(TOPICS);

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const norm = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();

export class PartyGame {
  static rates = { pg: [18, 4000] };

  constructor(play) {
    this.o = play.o;
    this.g = null;
  }

  nameOf(id) {
    return this.o.online.get(id)?.a?.name || this.o.userById?.(id)?.name || '사원';
  }

  clearTimer() {
    if (this.g) clearTimeout(this.g.timer);
  }

  aliveList() {
    const g = this.g;
    if (!g) return [];
    return g.players.filter((id) => !g.dead.has(id));
  }

  snap(forId) {
    const g = this.g;
    if (!g) return { ph: 'idle' };
    const mine = !!forId && g.players.includes(forId);
    const dead = mine && g.dead.has(forId);
    const end = g.ph === 'end';

    let myRole = '';
    let mySecret = '';
    let allies = [];
    if (mine && g.ph !== 'open') {
      if (g.mode === 'liar') {
        myRole = g.liar === forId ? 'liar' : 'citizen';
        mySecret = g.liar === forId ? `주제 [${g.topic}] — 당신은 라이어입니다!` : `주제 [${g.topic}] · 제시어: ${g.word}`;
      } else {
        myRole = g.roles.get(forId) || 'citizen';
        if (myRole === 'mafia') {
          allies = g.players.filter((id) => g.roles.get(id) === 'mafia' && id !== forId).map((id) => this.nameOf(id));
          mySecret = allies.length ? `마피아 동료: ${allies.join(', ')}` : '단독 마피아입니다. 밤에 대상을 지목하세요.';
        } else if (myRole === 'police') {
          mySecret = '경찰입니다. 밤마다 한 명을 조사해 마피아 여부를 확인하세요.';
        } else if (myRole === 'doctor') {
          mySecret = '의사입니다. 밤마다 한 명을 마피아의 습격에서 보호하세요.';
        } else {
          mySecret = '시민입니다. 토론과 투표로 마피아를 찾아내세요.';
        }
      }
    }

    const voteCounts = {};
    if (g.ph === 'vote' || g.ph === 'end') {
      for (const target of g.votes.values()) {
        if (target) voteCounts[target] = (voteCounts[target] || 0) + 1;
      }
    }

    return {
      ph: g.ph,
      mode: g.mode,
      day: g.day,
      host: g.host,
      mine,
      dead,
      topic: g.mode === 'liar' && g.ph !== 'open' ? g.topic : g.pickedTopic || '',
      word: end && g.mode === 'liar' ? g.word : '',
      liarName: end && g.mode === 'liar' && g.liar ? this.nameOf(g.liar) : '',
      suspect: g.suspect || null,
      suspectName: g.suspect ? this.nameOf(g.suspect) : '',
      myRole,
      mySecret,
      myVote: mine ? (g.votes.get(forId) || null) : null,
      myNight: mine && g.ph === 'night' ? (g.nightAct.get(forId) || null) : null,
      policeLog: mine && myRole === 'police' ? g.policeLog : undefined,
      endsAt: g.endsAt || 0,
      votedN: g.votes.size,
      aliveN: this.aliveList().length,
      log: g.log.slice(-8),
      winners: end ? g.winners : [],
      winTeam: end ? g.winTeam : '',
      players: g.players.map((id) => ({
        id,
        name: this.nameOf(id),
        dead: g.dead.has(id),
        votes: voteCounts[id] || 0,
        role: end ? (g.mode === 'liar' ? (id === g.liar ? 'liar' : 'citizen') : g.roles.get(id)) : '',
      })),
    };
  }

  broadcast(extra = {}, toAllOffice = false) {
    for (const [id, p] of this.o.online) {
      if (!toAllOffice && (!this.g || !this.g.players.includes(id))) continue;
      this.o.send(p.ws, { t: 'pg', ...this.snap(id), ...extra });
    }
  }

  state(ws, a) {
    return this.snap(a.id);
  }

  left(a) {
    const g = this.g;
    if (!g || !g.players.includes(a.id)) return;
    if (g.ph === 'open') {
      g.players = g.players.filter((id) => id !== a.id);
      if (!g.players.length) return this.endAll();
      if (g.host === a.id) g.host = g.players[0];
      this.broadcast({ ev: 'left', by: this.nameOf(a.id) }, true);
      return;
    }
    // 진행 중 퇴장 시 사망 처리 후 승패 판정
    g.dead.add(a.id);
    g.log.push(`${this.nameOf(a.id)} 사원이 자리를 비웠어요.`);
    if (g.host === a.id) g.host = this.aliveList()[0] || g.players[0];
    if (g.mode === 'liar' && g.liar === a.id) {
      this.finish('citizens', '라이어가 퇴장하여 시민 팀의 승리로 종료됐어요!');
      return;
    }
    if (g.mode === 'mafia' && this.checkMafiaWin()) return;
    if (this.aliveList().length < 2) {
      this.finish('none', '인원이 부족해 게임이 종료됐어요.');
      return;
    }
    this.broadcast({ ev: 'left', by: this.nameOf(a.id) });
  }

  endAll(note = '') {
    if (!this.g) return;
    this.clearTimer();
    this.g = null;
    for (const p of this.o.online.values()) {
      this.o.send(p.ws, { t: 'pg', ph: 'idle', ...(note ? { note } : {}) });
    }
  }

  startGame() {
    const g = this.g;
    if (!g) return;
    const minN = g.mode === 'mafia' ? 4 : 3;
    if (g.players.length < minN) return;
    this.clearTimer();
    g.dead = new Set();
    g.votes = new Map();
    g.nightAct = new Map();
    g.policeLog = [];
    g.log = [];
    g.day = 1;
    g.suspect = null;
    g.winners = [];
    g.winTeam = '';

    const order = shuffle(g.players);
    if (g.mode === 'liar') {
      const topic = TOPICS[g.pickedTopic] ? g.pickedTopic : TOPIC_NAMES[(Math.random() * TOPIC_NAMES.length) | 0];
      const list = TOPICS[topic];
      g.topic = topic;
      g.word = list[(Math.random() * list.length) | 0];
      g.liar = order[0];
      g.log.push(`🎭 라이어 게임 시작! 주제: [${topic}] (${g.players.length}명)`);
    } else {
      g.roles = new Map();
      const mafiaN = order.length >= 7 ? 2 : 1;
      for (let i = 0; i < order.length; i++) {
        const r = i < mafiaN ? 'mafia' : i === mafiaN ? 'police' : i === mafiaN + 1 ? 'doctor' : 'citizen';
        g.roles.set(order[i], r);
      }
      g.log.push(`🕵️ 사옥 마피아 시작! 마피아 ${mafiaN}명, 경찰 1명, 의사 1명이 숨어 있어요.`);
    }

    g.ph = 'role';
    g.endsAt = Date.now() + ROLE_MS;
    this.broadcast({ ev: 'start', note: '비밀 역할을 확인하세요!' }, true);
    g.timer = setTimeout(() => {
      if (this.g !== g) return;
      if (g.mode === 'liar') this.beginDiscuss();
      else this.beginNight();
    }, ROLE_MS);
  }

  beginDiscuss(note = '') {
    const g = this.g;
    if (!g) return;
    this.clearTimer();
    g.ph = 'discuss';
    g.votes.clear();
    g.endsAt = Date.now() + DISCUSS_MS;
    if (note) g.log.push(note);
    this.broadcast({ ev: 'discuss', note: note || `☀️ ${g.mode === 'mafia' ? `${g.day}일차 낮 ` : ''}토론 시간! 자유롭게 대화하며 의심되는 사원을 찾아보세요.` });
    g.timer = setTimeout(() => {
      if (this.g === g && g.ph === 'discuss') this.beginVote();
    }, DISCUSS_MS);
  }

  beginVote() {
    const g = this.g;
    if (!g) return;
    this.clearTimer();
    g.ph = 'vote';
    g.votes.clear();
    g.endsAt = Date.now() + VOTE_MS;
    this.broadcast({ ev: 'vote', note: g.mode === 'liar' ? '🗳️ 라이어라고 생각하는 사원에게 투표하세요!' : '🗳️ 마피아로 의심되는 사원에게 투표하세요!' });
    g.timer = setTimeout(() => {
      if (this.g === g && g.ph === 'vote') this.resolveVote();
    }, VOTE_MS);
  }

  resolveVote() {
    const g = this.g;
    if (!g) return;
    this.clearTimer();
    const counts = new Map();
    for (const target of g.votes.values()) {
      if (target) counts.set(target, (counts.get(target) || 0) + 1);
    }
    let topId = null, topN = 0, tie = false;
    for (const [id, n] of counts) {
      if (n > topN) { topId = id; topN = n; tie = false; }
      else if (n === topN) tie = true;
    }

    if (g.mode === 'liar') {
      if (!topId || tie) {
        this.finish('liar', `투표가 동률이 되어 지목에 실패했어요! 라이어(${this.nameOf(g.liar)})의 승리! 제시어는 「${g.word}」였습니다.`);
        return;
      }
      g.suspect = topId;
      if (topId === g.liar) {
        g.ph = 'guess';
        g.endsAt = Date.now() + GUESS_MS;
        g.log.push(`🎯 ${this.nameOf(topId)} 사원이 라이어로 지목됐어요! 역전 제시어 맞히기 기회!`);
        this.broadcast({ ev: 'guess', note: `🎯 라이어(${this.nameOf(topId)}) 적발! 22초 안에 제시어를 맞히면 라이어 역전승!` });
        g.timer = setTimeout(() => {
          if (this.g === g && g.ph === 'guess') {
            this.finish('citizens', `⏰ 라이어가 제시어를 맞히지 못했어요! 시민 팀 승리! (제시어: 「${g.word}」)`);
          }
        }, GUESS_MS);
      } else {
        this.finish('liar', `😱 지목된 ${this.nameOf(topId)} 사원은 시민이었어요! 진짜 라이어 ${this.nameOf(g.liar)} 승리! (제시어: 「${g.word}」)`);
      }
      return;
    }

    // 마피아 투표 결과
    if (!topId || tie) {
      g.log.push('⚖️ 투표가 동률이거나 기권으로 아무도 퇴출되지 않았어요.');
      g.day += 1;
      this.beginNight('아무도 퇴출되지 않았어요. 곧 밤이 찾아옵니다...');
      return;
    }
    g.dead.add(topId);
    const roleLabel = { mafia: '마피아', police: '경찰', doctor: '의사', citizen: '시민' }[g.roles.get(topId)] || '시민';
    g.log.push(`⚖️ 투표 결과 ${this.nameOf(topId)} 사원(${roleLabel})이 회의실에서 퇴출됐어요.`);
    if (this.checkMafiaWin()) return;
    g.day += 1;
    this.beginNight(`${this.nameOf(topId)} 사원이 퇴출됐어요. 밤이 찾아옵니다...`);
  }

  beginNight(note = '') {
    const g = this.g;
    if (!g) return;
    this.clearTimer();
    g.ph = 'night';
    g.nightAct.clear();
    g.endsAt = Date.now() + NIGHT_MS;
    this.broadcast({ ev: 'night', note: note || `🌙 ${g.day}일차 밤이 되었어요. 마피아·경찰·의사는 능력을 사용하세요.` });
    g.timer = setTimeout(() => {
      if (this.g === g && g.ph === 'night') this.resolveNight();
    }, NIGHT_MS);
  }

  resolveNight() {
    const g = this.g;
    if (!g) return;
    this.clearTimer();
    const alive = this.aliveList();
    // 마피아 타겟 집계
    const kills = new Map();
    let saveId = null;
    for (const id of alive) {
      const role = g.roles.get(id);
      const target = g.nightAct.get(id);
      if (!target || g.dead.has(target)) continue;
      if (role === 'mafia') kills.set(target, (kills.get(target) || 0) + 1);
      else if (role === 'doctor') saveId = target;
      else if (role === 'police') {
        const isMaf = g.roles.get(target) === 'mafia';
        const line = `${g.day}일차 조사: ${this.nameOf(target)} → ${isMaf ? '🚨 마피아입니다!' : '✅ 선량한 사원입니다.'}`;
        g.policeLog.push(line);
      }
    }

    let victim = null, topK = 0;
    for (const [tId, n] of kills) {
      if (n > topK) { victim = tId; topK = n; }
    }

    let dawnMsg;
    if (victim && victim === saveId) {
      dawnMsg = `🌅 아침이 밝았습니다! 의사의 응급 조치로 아무도 당하지 않았어요!`;
    } else if (victim) {
      g.dead.add(victim);
      dawnMsg = `🌅 아침이 밝았습니다. 간밤에 ${this.nameOf(victim)} 사원이 습격당해 탈락했어요.`;
    } else {
      dawnMsg = '🌅 아침이 밝았습니다. 간밤에는 조용히 지나갔어요.';
    }
    if (this.checkMafiaWin(dawnMsg)) return;
    this.beginDiscuss(dawnMsg);
  }

  checkMafiaWin(prefix = '') {
    const g = this.g;
    if (!g || g.mode !== 'mafia') return false;
    const alive = this.aliveList();
    const maf = alive.filter((id) => g.roles.get(id) === 'mafia');
    const cit = alive.filter((id) => g.roles.get(id) !== 'mafia');
    if (maf.length === 0) {
      this.finish('citizens', `${prefix ? `${prefix} ` : ''}🎉 모든 마피아를 검거했어요! 시민 팀 승리!`);
      return true;
    }
    if (maf.length >= cit.length) {
      this.finish('mafia', `${prefix ? `${prefix} ` : ''}🕶️ 마피아가 사옥을 장악했어요! 마피아 팀 승리!`);
      return true;
    }
    return false;
  }

  finish(team, note) {
    const g = this.g;
    if (!g) return;
    this.clearTimer();
    g.ph = 'end';
    g.winTeam = team;
    g.endsAt = Date.now() + 10_000;
    if (g.mode === 'liar') {
      g.winners = team === 'liar' ? [g.liar] : team === 'citizens' ? g.players.filter((id) => id !== g.liar) : [];
    } else {
      g.winners = team === 'mafia'
        ? g.players.filter((id) => g.roles.get(id) === 'mafia')
        : team === 'citizens'
          ? g.players.filter((id) => g.roles.get(id) !== 'mafia')
          : [];
    }
    g.log.push(note);
    this.broadcast({ ev: 'end', note }, true);
    g.timer = setTimeout(() => {
      if (this.g === g) this.endAll();
    }, 10_000);
  }

  pg(ws, a, msg) {
    const k = typeof msg?.k === 'string' ? msg.k : '';
    if (k === 'open') {
      if (this.g && this.g.ph !== 'end') {
        if (!this.g.players.includes(a.id) && this.g.ph === 'open' && this.g.players.length < MAX_PLAYERS) {
          this.g.players.push(a.id);
          this.broadcast({ ev: 'join', by: this.nameOf(a.id) }, true);
        } else {
          this.o.send(ws, { t: 'pg', ...this.snap(a.id) });
        }
        return;
      }
      const mode = msg.mode === 'mafia' ? 'mafia' : 'liar';
      const pickedTopic = TOPICS[msg.topic] ? msg.topic : '';
      this.g = {
        ph: 'open',
        mode,
        pickedTopic,
        host: a.id,
        players: [a.id],
        dead: new Set(),
        roles: new Map(),
        votes: new Map(),
        nightAct: new Map(),
        policeLog: [],
        log: [],
        day: 0,
        topic: '',
        word: '',
        liar: null,
        suspect: null,
        winners: [],
        winTeam: '',
        endsAt: Date.now() + OPEN_MS,
        timer: null,
      };
      this.g.timer = setTimeout(() => {
        if (!this.g || this.g.ph !== 'open') return;
        const minN = this.g.mode === 'mafia' ? 4 : 3;
        if (this.g.players.length >= minN) this.startGame();
        else this.endAll('참가자가 부족해 모집이 종료됐어요.');
      }, OPEN_MS);
      this.broadcast({ ev: 'open', by: this.nameOf(a.id) }, true);
      return;
    }

    if (k === 'mode') {
      const g = this.g;
      if (!g || g.ph !== 'open' || g.host !== a.id) return;
      if (msg.mode === 'liar' || msg.mode === 'mafia') g.mode = msg.mode;
      if (typeof msg.topic === 'string') g.pickedTopic = TOPICS[msg.topic] ? msg.topic : '';
      this.broadcast({ ev: 'cfg' }, true);
      return;
    }

    if (k === 'join') {
      const g = this.g;
      if (!g || g.ph !== 'open') return this.o.send(ws, { t: 'pg', ...(g ? this.snap(a.id) : { ph: 'idle' }), note: g ? '이미 게임이 진행 중이에요.' : '진행 중인 방이 없어요.' });
      if (!g.players.includes(a.id)) {
        if (g.players.length >= MAX_PLAYERS) return this.o.send(ws, { t: 'pg', ...this.snap(a.id), note: '인원이 가득 찼어요.' });
        g.players.push(a.id);
        this.broadcast({ ev: 'join', by: this.nameOf(a.id) }, true);
      } else {
        this.o.send(ws, { t: 'pg', ...this.snap(a.id) });
      }
      return;
    }

    if (k === 'start') {
      const g = this.g;
      if (!g || g.ph !== 'open' || g.host !== a.id) return;
      const minN = g.mode === 'mafia' ? 4 : 3;
      if (g.players.length < minN) {
        return this.o.send(ws, { t: 'pg', ...this.snap(a.id), note: `${g.mode === 'mafia' ? '마피아' : '라이어 게임'}은 최소 ${minN}명이 필요해요.` });
      }
      this.startGame();
      return;
    }

    if (k === 'skipDiscuss') {
      const g = this.g;
      if (!g || g.ph !== 'discuss' || g.host !== a.id) return;
      this.beginVote();
      return;
    }

    if (k === 'vote') {
      const g = this.g;
      if (!g || g.ph !== 'vote' || !g.players.includes(a.id) || g.dead.has(a.id)) return;
      const target = typeof msg.to === 'string' && g.players.includes(msg.to) && !g.dead.has(msg.to) ? msg.to : null;
      if (!target) return;
      g.votes.set(a.id, target);
      if (g.votes.size >= this.aliveList().length) {
        this.resolveVote();
      } else {
        this.broadcast({ ev: 'voted' });
      }
      return;
    }

    if (k === 'night') {
      const g = this.g;
      if (!g || g.mode !== 'mafia' || g.ph !== 'night' || !g.players.includes(a.id) || g.dead.has(a.id)) return;
      const role = g.roles.get(a.id);
      if (!['mafia', 'police', 'doctor'].includes(role)) return;
      const target = typeof msg.to === 'string' && g.players.includes(msg.to) && !g.dead.has(msg.to) && (role !== 'mafia' || msg.to !== a.id) ? msg.to : null;
      if (!target) return;
      g.nightAct.set(a.id, target);
      // 능력자 모두가 선택했으면 즉시 새벽으로
      const actors = this.aliveList().filter((id) => ['mafia', 'police', 'doctor'].includes(g.roles.get(id)));
      if (actors.every((id) => g.nightAct.has(id))) {
        this.resolveNight();
      } else {
        this.o.send(ws, { t: 'pg', ...this.snap(a.id), note: `${this.nameOf(target)} 사원을 선택했어요.` });
      }
      return;
    }

    if (k === 'guess') {
      const g = this.g;
      if (!g || g.mode !== 'liar' || g.ph !== 'guess' || a.id !== g.liar) return;
      const m = clean(msg.m, 30);
      if (!m) return;
      if (norm(m) === norm(g.word)) {
        this.finish('liar', `🔥 라이어 ${this.nameOf(a.id)} 사원이 제시어 「${g.word}」를 정확히 맞혔어요! 극적인 역전승!`);
      } else {
        this.finish('citizens', `❌ 라이어가 「${m}」라고 외쳤지만 오답! 정답은 「${g.word}」 — 시민 팀 승리!`);
      }
      return;
    }

    if (k === 'leave') {
      this.left(a);
    }
  }
}
