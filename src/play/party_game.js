// 사옥 현장 라이어 게임 & 사옥 현장 마피아 통합 멀티플레이 엔진.
// 1F 실제 사옥 공간(카페·편의점·휴게실·열람실·대기실·관리실·게시판·화장실·정문로비)을 직접 돌아다니며 플레이!
// - 라이어(3~12명): 비밀 역할 → [사옥현장] 3D 현장 탐색(시민만 비밀 장소 표식 확인) → 로비 토론 → 3D/패널 지목 투표 → 라이어 역전(직접 방 진입 또는 정답 입력)
// - 마피아(4~12명): 비밀 역할 → 밤 소등(3D 접근/지목 습격·조사·보호) → 낮 1F 자유 탐색(업무 처리 단서 + 3D 사건 현장 감식 + 로비 긴급 회의 종) → 투표 반복
import { clean } from '../text.js';

const MAX_PLAYERS = 12;
const OPEN_MS = 60_000;
const ROLE_MS = 7_500;
const SCOUT_MS = 20_000;
const DISCUSS_MS = 70_000;
const VOTE_MS = 26_000;
const GUESS_MS = 24_000;
const NIGHT_MS = 28_000;

// 1F 실제 도면(layout.js) 기준 현장 스팟 목록
export const OFFICE_SPOTS = [
  { id: 'cafe',     name: '사내 카페',     px: 795,  py: 295 },
  { id: 'store',    name: '사내 편의점',   px: 480,  py: 285 },
  { id: 'lounge',   name: '휴게실',        px: 1130, py: 285 },
  { id: 'library',  name: '자료 열람실',   px: 1408, py: 285 },
  { id: 'visitor',  name: '방문객 대기실', px: 1408, py: 530 },
  { id: 'wcM',      name: '남자 화장실',   px: 415,  py: 438 },
  { id: 'wcF',      name: '여자 화장실',   px: 415,  py: 530 },
  { id: 'facility', name: '관리실',        px: 1318, py: 812 },
  { id: 'board',    name: '사내 게시판',   px: 415,  py: 635 },
  { id: 'atrium',   name: '정문 로비',     px: 862,  py: 1085 },
];

const MAFIA_TASKS = [
  { id: 't_cafe',     spotId: 'cafe',     name: '사내 카페 커피머신 점검', px: 795,  py: 295 },
  { id: 't_store',    spotId: 'store',    name: '편의점 재고 확인',        px: 480,  py: 285 },
  { id: 't_library',  spotId: 'library',  name: '열람실 서류 정리',        px: 1408, py: 285 },
  { id: 't_facility', spotId: 'facility', name: '관리실 배전반 점검',      px: 1318, py: 812 },
];

const TOPICS = {
  사옥현장: OFFICE_SPOTS.map((s) => s.name),
  음식: ['떡볶이', '삼겹살', '초밥', '치킨', '김치찌개', '마라탕', '피자', '파스타', '아이스크림', '붕어빵', '삼각김밥', '칼국수', '햄버거', '냉면', '라멘'],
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
  static rates = { pg: [28, 4000] };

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

  locOf(id) {
    const g = this.g;
    const saved = g?.locs?.get(id);
    if (saved) return saved;
    const p = this.o.online.get(id)?.a;
    if (p && typeof p.x === 'number' && typeof p.y === 'number') {
      return { r: 'lobby', n: '1층 로비', x: p.x / 100 - 40, z: p.y / 100 - 40 };
    }
    return { r: 'lobby', n: '1층 로비', x: 0, z: 4 };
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
    let secretSpot = null;
    if (mine && g.ph !== 'open') {
      if (g.mode === 'liar') {
        myRole = g.liar === forId ? 'liar' : 'citizen';
        if (g.liar === forId) {
          mySecret = g.secretSpot
            ? '주제 [사옥현장] — 당신은 라이어입니다! 다른 사원들이 가는 1층 방을 눈치채고 들키지 마세요!'
            : `주제 [${g.topic}] — 당신은 라이어입니다!`;
        } else {
          mySecret = g.secretSpot
            ? `비밀 장소: [${g.word}] — 1층 금빛 표식을 확인하고, 라이어에게 눈치채이지 않게 행동하세요!`
            : `주제 [${g.topic}] · 제시어: ${g.word}`;
          if (g.secretSpot) secretSpot = g.secretSpot;
        }
      } else {
        myRole = g.roles.get(forId) || 'citizen';
        if (myRole === 'mafia') {
          allies = g.players.filter((id) => g.roles.get(id) === 'mafia' && id !== forId).map((id) => this.nameOf(id));
          mySecret = allies.length
            ? `마피아 동료: ${allies.join(', ')} · 밤에 1층에서 대상을 찾아 습격하세요.`
            : '단독 마피아입니다. 밤에 1층에서 대상을 찾아 습격하고 낮엔 업무하는 척 위장하세요.';
        } else if (myRole === 'police') {
          mySecret = '경찰입니다. 밤에 한 명을 조사하고, 낮엔 1층 업무·사건 현장 감식으로 단서를 모으세요.';
        } else if (myRole === 'doctor') {
          mySecret = '의사입니다. 밤마다 한 명을 보호하고, 낮엔 사옥 단서를 모아 마피아를 찾으세요.';
        } else {
          mySecret = '시민입니다. 1층 사옥 업무 2개를 끝내거나 사건 현장을 감식하면 마피아 단서가 열려요!';
        }
      }
    }

    const voteCounts = {};
    if (g.ph === 'vote' || g.ph === 'end') {
      for (const target of g.votes.values()) {
        if (target) voteCounts[target] = (voteCounts[target] || 0) + 1;
      }
    }

    const myDoneTasks = mine ? [...(g.doneTasks.get(forId) || [])] : [];
    const myClues = mine ? (g.clues.get(forId) || []) : [];

    return {
      ph: g.ph,
      mode: g.mode,
      day: g.day,
      host: g.host,
      mine,
      dead,
      topic: g.mode === 'liar' && g.ph !== 'open' ? g.topic : g.pickedTopic || '사옥현장',
      word: end && g.mode === 'liar' ? g.word : '',
      isField: g.mode === 'liar' ? !!g.secretSpot : true,
      secretSpot: end ? g.secretSpot : secretSpot,
      liarName: end && g.mode === 'liar' && g.liar ? this.nameOf(g.liar) : '',
      suspect: g.suspect || null,
      suspectName: g.suspect ? this.nameOf(g.suspect) : '',
      myRole,
      mySecret,
      myVote: mine ? (g.votes.get(forId) || null) : null,
      myNight: mine && g.ph === 'night' ? (g.nightAct.get(forId) || null) : null,
      policeLog: mine && myRole === 'police' ? g.policeLog : undefined,
      tasks: g.mode === 'mafia' && g.ph !== 'open' ? MAFIA_TASKS : [],
      doneTasks: myDoneTasks,
      clues: myClues.slice(-4),
      crime: g.mode === 'mafia' && g.crime ? {
        victimId: g.crime.victimId,
        victimName: g.crime.victimName,
        roomName: g.crime.roomName,
        x: g.crime.x,
        z: g.crime.z,
        inspected: mine && g.crime.inspectedBy.has(forId),
      } : null,
      canBell: g.mode === 'mafia' && g.ph === 'discuss' && Date.now() >= (g.bellAt || 0),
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
        room: g.locs.get(id)?.n || '',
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
    g.doneTasks = new Map();
    g.clues = new Map();
    g.locs = new Map();
    g.crime = null;
    g.lastMafiaRoom = '';
    g.log = [];
    g.day = 1;
    g.suspect = null;
    g.secretSpot = null;
    g.winners = [];
    g.winTeam = '';

    const order = shuffle(g.players);
    if (g.mode === 'liar') {
      const topic = TOPICS[g.pickedTopic] ? g.pickedTopic : '사옥현장';
      g.topic = topic;
      if (topic === '사옥현장') {
        const spot = OFFICE_SPOTS[(Math.random() * OFFICE_SPOTS.length) | 0];
        g.secretSpot = spot;
        g.word = spot.name;
      } else {
        const list = TOPICS[topic];
        g.word = list[(Math.random() * list.length) | 0];
      }
      g.liar = order[0];
      g.log.push(g.secretSpot
        ? `🏢 사옥 현장 라이어 시작! (${g.players.length}명) — 1층 비밀 장소를 둘러보세요.`
        : `🎭 라이어 게임 시작! 주제: [${topic}] (${g.players.length}명)`);
    } else {
      g.roles = new Map();
      const mafiaN = order.length >= 7 ? 2 : 1;
      for (let i = 0; i < order.length; i++) {
        const r = i < mafiaN ? 'mafia' : i === mafiaN ? 'police' : i === mafiaN + 1 ? 'doctor' : 'citizen';
        g.roles.set(order[i], r);
      }
      g.log.push(`🕶️ 사옥 현장 마피아 시작! 1층 곳곳에 마피아 ${mafiaN}명·경찰·의사가 숨어 있어요.`);
    }

    g.ph = 'role';
    g.endsAt = Date.now() + ROLE_MS;
    this.broadcast({ ev: 'start', note: '1층 사옥으로 집결하세요! 비밀 역할을 확인하세요.' }, true);
    g.timer = setTimeout(() => {
      if (this.g !== g) return;
      if (g.mode === 'liar') {
        if (g.secretSpot) this.beginScout();
        else this.beginDiscuss();
      } else {
        this.beginNight();
      }
    }, ROLE_MS);
  }

  beginScout() {
    const g = this.g;
    if (!g) return;
    this.clearTimer();
    g.ph = 'scout';
    g.endsAt = Date.now() + SCOUT_MS;
    g.log.push('🚶 1층 현장 탐색 시작! 시민은 금빛 표식을 확인하고, 라이어는 동선을 살피세요.');
    this.broadcast({ ev: 'scout', note: '🚶 20초간 1층 현장을 돌아다니며 눈치를 살피세요!' });
    g.timer = setTimeout(() => {
      if (this.g === g && g.ph === 'scout') this.beginDiscuss('🔔 탐색 종료! 1층 로비 중앙으로 모여 토론하세요.');
    }, SCOUT_MS);
  }

  beginDiscuss(note = '') {
    const g = this.g;
    if (!g) return;
    this.clearTimer();
    g.ph = 'discuss';
    g.votes.clear();
    g.endsAt = Date.now() + DISCUSS_MS;
    g.bellAt = Date.now() + 10_000;
    if (note) g.log.push(note);
    const defNote = g.mode === 'mafia'
      ? `☀️ ${g.day}일차 낮! 1층 업무·현장 감식으로 단서를 찾고 로비 종을 울려 투표하세요.`
      : '☀️ 1층 로비 중앙으로 모여 대화하며 라이어를 찾아내세요!';
    this.broadcast({ ev: 'discuss', note: note || defNote });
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
    this.broadcast({
      ev: 'vote',
      note: g.mode === 'liar'
        ? '🗳️ 투표 시작! 의심되는 사원에게 다가가 [E]로 지목하거나 창에서 투표하세요!'
        : '🗳️ 긴급 회의 투표! 마피아로 의심되는 사원에게 [E]로 지목하거나 투표하세요!',
    });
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
        this.finish('liar', `투표가 동률이 되어 지목에 실패했어요! 라이어(${this.nameOf(g.liar)})의 승리! 정답은 「${g.word}」였습니다.`);
        return;
      }
      g.suspect = topId;
      if (topId === g.liar) {
        g.ph = 'guess';
        g.endsAt = Date.now() + GUESS_MS;
        g.log.push(`🎯 ${this.nameOf(topId)} 사원이 라이어로 지목됐어요! 역전 기회!`);
        this.broadcast({
          ev: 'guess',
          note: g.secretSpot
            ? `🎯 라이어(${this.nameOf(topId)}) 적발! 24초 안에 해당 1층 방으로 달려가 [E]를 누르거나 방 이름을 외치면 역전승!`
            : `🎯 라이어(${this.nameOf(topId)}) 적발! 24초 안에 제시어를 맞히면 역전승!`,
        });
        g.timer = setTimeout(() => {
          if (this.g === g && g.ph === 'guess') {
            this.finish('citizens', `⏰ 라이어가 맞히지 못했어요! 시민 팀 승리! (정답: 「${g.word}」)`);
          }
        }, GUESS_MS);
      } else {
        this.finish('liar', `😱 지목된 ${this.nameOf(topId)} 사원은 시민이었어요! 진짜 라이어 ${this.nameOf(g.liar)} 승리! (정답: 「${g.word}」)`);
      }
      return;
    }

    if (!topId || tie) {
      g.log.push('⚖️ 투표가 동률이거나 기권으로 아무도 퇴출되지 않았어요.');
      g.day += 1;
      this.beginNight('아무도 퇴출되지 않았어요. 곧 사옥이 소등됩니다...');
      return;
    }
    g.dead.add(topId);
    const roleLabel = { mafia: '마피아', police: '경찰', doctor: '의사', citizen: '시민' }[g.roles.get(topId)] || '시민';
    g.log.push(`⚖️ 투표 결과 ${this.nameOf(topId)} 사원(${roleLabel})이 사옥에서 퇴출됐어요.`);
    if (this.checkMafiaWin()) return;
    g.day += 1;
    this.beginNight(`${this.nameOf(topId)} 사원이 퇴출됐어요. 곧 밤이 찾아옵니다...`);
  }

  beginNight(note = '') {
    const g = this.g;
    if (!g) return;
    this.clearTimer();
    g.ph = 'night';
    g.nightAct.clear();
    g.endsAt = Date.now() + NIGHT_MS;
    this.broadcast({
      ev: 'night',
      note: note || `🌙 ${g.day}일차 밤! 1층을 돌아다니며 [E]로 접근하거나 창에서 능력을 사용하세요.`,
    });
    g.timer = setTimeout(() => {
      if (this.g === g && g.ph === 'night') this.resolveNight();
    }, NIGHT_MS);
  }

  resolveNight() {
    const g = this.g;
    if (!g) return;
    this.clearTimer();
    const alive = this.aliveList();
    const kills = new Map();
    let saveId = null;
    let killerId = null;
    for (const id of alive) {
      const role = g.roles.get(id);
      const target = g.nightAct.get(id);
      if (role === 'mafia') killerId = id;
      if (!target || g.dead.has(target)) continue;
      if (role === 'mafia') {
        kills.set(target, (kills.get(target) || 0) + 1);
        killerId = id;
      } else if (role === 'doctor') saveId = target;
      else if (role === 'police') {
        const isMaf = g.roles.get(target) === 'mafia';
        const loc = this.locOf(target);
        const line = `${g.day}일차 조사: ${this.nameOf(target)}(${loc.n}) → ${isMaf ? '🚨 마피아입니다!' : '✅ 선량한 사원입니다.'}`;
        g.policeLog.push(line);
      }
    }

    // 마피아의 실제 야간 위치 기록 (낮 업무 단서용)
    if (killerId) {
      g.lastMafiaRoom = this.locOf(killerId).n || '1층 로비';
    }

    let victim = null, topK = 0;
    for (const [tId, n] of kills) {
      if (n > topK) { victim = tId; topK = n; }
    }

    g.crime = null;
    let dawnMsg;
    if (victim && victim === saveId) {
      dawnMsg = '🌅 아침이 밝았습니다! 의사의 응급 조치로 아무도 당하지 않았어요!';
    } else if (victim) {
      g.dead.add(victim);
      const vLoc = this.locOf(victim);
      const mRoom = killerId ? this.locOf(killerId).n : '1층 로비';
      g.crime = {
        victimId: victim,
        victimName: this.nameOf(victim),
        roomName: vLoc.n || '1층 로비',
        x: Math.max(-16, Math.min(16, vLoc.x || 0)),
        z: Math.max(-10, Math.min(20, vLoc.z || 4)),
        suspectHint: mRoom || '1층 로비',
        inspectedBy: new Set(),
      };
      dawnMsg = `🌅 [${g.crime.roomName}]에서 ${g.crime.victimName} 사원이 습격당했어요! 사건 현장을 감식해 보세요.`;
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
      const pickedTopic = TOPICS[msg.topic] ? msg.topic : '사옥현장';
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
        doneTasks: new Map(),
        clues: new Map(),
        locs: new Map(),
        crime: null,
        lastMafiaRoom: '',
        log: [],
        day: 0,
        topic: '',
        word: '',
        secretSpot: null,
        liar: null,
        suspect: null,
        winners: [],
        winTeam: '',
        bellAt: 0,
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
      if (typeof msg.topic === 'string') g.pickedTopic = TOPICS[msg.topic] ? msg.topic : '사옥현장';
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

    // 1층 현재 위치 보고 (사건 현장 좌표 · 야간 동선 단서 계산용)
    if (k === 'loc') {
      const g = this.g;
      if (!g || !g.players.includes(a.id) || g.ph === 'open' || g.ph === 'end') return;
      const r = clean(msg.r, 20) || 'lobby';
      const n = clean(msg.n, 24) || '1층 로비';
      const x = Number.isFinite(+msg.x) ? Math.max(-22, Math.min(22, +msg.x)) : 0;
      const z = Number.isFinite(+msg.z) ? Math.max(-16, Math.min(24, +msg.z)) : 4;
      g.locs.set(a.id, { r, n, x, z });
      return;
    }

    if (k === 'skipScout') {
      const g = this.g;
      if (!g || g.ph !== 'scout' || g.host !== a.id) return;
      this.beginDiscuss('🔔 현장 탐색을 마치고 1층 로비로 모였습니다!');
      return;
    }

    if (k === 'skipDiscuss') {
      const g = this.g;
      if (!g || g.ph !== 'discuss' || g.host !== a.id) return;
      this.beginVote();
      return;
    }

    // 마피아 1층 로비 긴급 회의 종
    if (k === 'bell') {
      const g = this.g;
      if (!g || g.mode !== 'mafia' || g.ph !== 'discuss' || !g.players.includes(a.id) || g.dead.has(a.id)) return;
      if (Date.now() < (g.bellAt || 0)) {
        const left = Math.ceil((g.bellAt - Date.now()) / 1000);
        return this.o.send(ws, { t: 'pg', ...this.snap(a.id), note: `긴급 회의 종은 ${left}초 뒤에 울릴 수 있어요.` });
      }
      g.log.push(`🔔 ${this.nameOf(a.id)} 사원이 1층 로비 긴급 회의 종을 울렸어요!`);
      this.beginVote();
      return;
    }

    // 마피아 1층 사옥 업무 처리 → 2개 완료 시 실제 마피아 야간 동선 단서 해금
    if (k === 'task') {
      const g = this.g;
      if (!g || g.mode !== 'mafia' || g.ph !== 'discuss' || !g.players.includes(a.id) || g.dead.has(a.id)) return;
      const tObj = MAFIA_TASKS.find((x) => x.id === msg.id);
      if (!tObj) return;
      let set = g.doneTasks.get(a.id);
      if (!set) g.doneTasks.set(a.id, (set = new Set()));
      if (set.has(tObj.id)) return;
      set.add(tObj.id);
      let note = `📋 [${tObj.name}] 처리 완료! (${set.size}/2)`;
      if (set.size === 2 || set.size === 4) {
        const clue = g.lastMafiaRoom
          ? `📹 사옥 CCTV 단서: 어젯밤 마피아 기척이 [${g.lastMafiaRoom}] 근처에서 포착됐어요!`
          : '📹 사옥 CCTV 단서: 아직 특이 동선이 기록되지 않았어요.';
        const arr = g.clues.get(a.id) || [];
        if (!arr.includes(clue)) arr.push(clue);
        g.clues.set(a.id, arr);
        note = `✨ 업무 ${set.size}개 완료! 새 단서를 확보했어요.`;
      }
      this.o.send(ws, { t: 'pg', ...this.snap(a.id), ev: 'task', note });
      return;
    }

    // 마피아 3D 사건 현장 감식
    if (k === 'inspect') {
      const g = this.g;
      if (!g || g.mode !== 'mafia' || g.ph !== 'discuss' || !g.crime || !g.players.includes(a.id) || g.dead.has(a.id)) return;
      g.crime.inspectedBy.add(a.id);
      const clue = `🔍 [${g.crime.roomName}] 현장 감식: 습격 직후 용의자가 [${g.crime.suspectHint}] 방향에 있었어요!`;
      const arr = g.clues.get(a.id) || [];
      if (!arr.includes(clue)) arr.push(clue);
      g.clues.set(a.id, arr);
      this.o.send(ws, { t: 'pg', ...this.snap(a.id), ev: 'clue', note: clue });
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
        this.broadcast({ ev: 'voted', votedId: target, by: this.nameOf(a.id) });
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
        this.finish('liar', `🔥 라이어 ${this.nameOf(a.id)} 사원이 정답 「${g.word}」를 정확히 맞혔어요! 극적인 역전승!`);
      } else {
        this.finish('citizens', `❌ 라이어가 「${m}」라고 외쳤지만 오답! 정답은 「${g.word}」 — 시민 팀 승리!`);
      }
      return;
    }

    // 사옥현장 라이어가 직접 1층 방에 들어가서 [E]로 역전 지목
    if (k === 'spotGuess') {
      const g = this.g;
      if (!g || g.mode !== 'liar' || g.ph !== 'guess' || a.id !== g.liar || !g.secretSpot) return;
      const spot = OFFICE_SPOTS.find((s) => s.id === msg.spotId);
      if (!spot) return;
      if (spot.id === g.secretSpot.id) {
        this.finish('liar', `🔥 라이어 ${this.nameOf(a.id)} 사원이 직접 [${spot.name}]을(를) 찾아냈어요! 현장 역전승!`);
      } else {
        this.finish('citizens', `❌ 라이어가 [${spot.name}]으로 달려갔지만 빗나갔어요! 비밀 장소는 [${g.secretSpot.name}] — 시민 팀 승리!`);
      }
      return;
    }

    if (k === 'leave') {
      this.left(a);
    }
  }
}
