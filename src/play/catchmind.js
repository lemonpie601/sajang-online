// 릴레이 캐치마인드: 출제자가 돌아가며 60초 안에 그림을 그리면, 다른 사원들이 채팅이나 입력창으로 정답을 맞힌다.
import { clean } from '../text.js';

const MAX_PLAYERS = 12;
const ROUND_MS = 60_000;
const BETWEEN_MS = 4500;
const OPEN_MS = 45_000;
const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

const WORDS = [
  ['사옥', '엘리베이터'], ['사옥', '화이트보드'], ['사옥', '사원증'], ['사옥', '명함'], ['사옥', '복사기'],
  ['사옥', '회의실'], ['사옥', '야근'], ['사옥', '월급날'], ['사옥', '퇴근'], ['사옥', '옥상정원'],
  ['사옥', '결재도장'], ['사옥', '탕비실'], ['사옥', '정수기'], ['사옥', '손전등'], ['사옥', '서류봉투'],
  ['사옥', 'CCTV'], ['사옥', '우산꽂이'], ['사옥', '노트북'], ['사옥', '키보드'], ['사옥', '모니터'],
  ['음식', '아메리카노'], ['음식', '삼각김밥'], ['음식', '컵라면'], ['음식', '떡볶이'], ['음식', '치킨'],
  ['음식', '붕어빵'], ['음식', '피자'], ['음식', '초밥'], ['음식', '김치찌개'], ['음식', '아이스크림'],
  ['음식', '수박'], ['음식', '딸기케이크'], ['음식', '바나나우유'], ['음식', '크림빵'], ['음식', '비빔밥'],
  ['음식', '만두'], ['음식', '햄버거'], ['음식', '핫도그'], ['음식', '도넛'], ['음식', '마라탕'],
  ['음식', '파전'], ['음식', '팥빙수'], ['음식', '솜사탕'], ['음식', '계란말이'], ['음식', '오렌지주스'],
  ['동물', '고양이'], ['동물', '강아지'], ['동물', '펭귄'], ['동물', '기린'], ['동물', '코끼리'],
  ['동물', '문어'], ['동물', '거북이'], ['동물', '토끼'], ['동물', '부엉이'], ['동물', '고래'],
  ['동물', '판다'], ['동물', '여우'], ['동물', '사자'], ['동물', '햄스터'], ['동물', '다람쥐'],
  ['동물', '돌고래'], ['동물', '공룡'], ['동물', '나비'], ['동물', '개구리'], ['동물', '악어'],
  ['일상', '우산'], ['일상', '선풍기'], ['일상', '자전거'], ['일상', '안경'], ['일상', '시계'],
  ['일상', '카메라'], ['일상', '헤드폰'], ['일상', '칫솔'], ['일상', '가위'], ['일상', '열쇠'],
  ['일상', '풍선'], ['일상', '눈사람'], ['일상', '무지개'], ['일상', '불꽃놀이'], ['일상', '텐트'],
  ['일상', '로켓'], ['일상', '마이크'], ['일상', '기타'], ['일상', '피아노'], ['일상', '축구공'],
  ['일상', '왕관'], ['일상', '보물상자'], ['일상', '유령'], ['일상', '마법사'], ['일상', '선인장'],
  ['일상', '해바라기'], ['일상', '도깨비'], ['일상', '비행기'], ['일상', '잠수함'], ['일상', '등대'],
  ['일상', '크리스마스트리'], ['일상', '생일케이크'], ['일상', '셀카봉'], ['일상', '블루투스스피커'], ['일상', '모래시계'],
];

function chosung(word) {
  return [...word].map((ch) => {
    const code = ch.charCodeAt(0) - 0xac00;
    if (code >= 0 && code < 11172) return CHO[Math.floor(code / 588)];
    return ch;
  }).join('');
}

function norm(s) {
  return String(s || '').replace(/\s+/g, '').toLowerCase();
}

export class Catchmind {
  static rates = {
    cm: [20, 4000],
    cmd: [80, 2000],
  };

  constructor(play) {
    this.o = play.o;
    this.g = null;
  }

  nameOf(id) {
    return this.o.online.get(id)?.a?.name || this.o.userById?.(id)?.name || '사원';
  }

  clearTimers() {
    if (!this.g) return;
    clearTimeout(this.g.tMain);
    clearTimeout(this.g.tHint1);
    clearTimeout(this.g.tHint2);
  }

  snap(forId) {
    const g = this.g;
    if (!g) return { ph: 'idle' };
    const inGame = !!forId && g.players.includes(forId);
    const isDrawer = forId && g.drawer === forId;
    const hint = !g.word ? ''
      : isDrawer ? g.word
      : g.hintLv >= 2 ? chosung(g.word)
      : g.hintLv === 1 ? `${chosung(g.word)[0]}${'○'.repeat(Math.max(0, [...g.word].length - 1))}`
      : '○'.repeat([...g.word].length);

    return {
      ph: g.ph,
      host: g.host,
      mine: inGame,
      round: g.round,
      maxRounds: g.maxRounds,
      drawer: g.drawer,
      drawerName: g.drawer ? this.nameOf(g.drawer) : '',
      cat: g.hintLv >= 1 || isDrawer ? g.cat : '',
      len: g.word ? [...g.word].length : 0,
      hint,
      word: isDrawer || g.ph === 'between' || g.ph === 'end' ? g.word : '',
      endsAt: g.endsAt || 0,
      players: g.players.map((id) => ({
        id,
        name: this.nameOf(id),
        score: g.scores.get(id) || 0,
        streak: g.streaks.get(id) || 0,
      })),
      strokes: inGame && g.ph === 'draw' ? g.strokes : undefined,
    };
  }

  broadcast(extra = {}, toAllOffice = false) {
    for (const [id, p] of this.o.online) {
      if (!toAllOffice && (!this.g || !this.g.players.includes(id))) continue;
      this.o.send(p.ws, { t: 'cm', ...this.snap(id), ...extra });
    }
  }

  state(ws, a) {
    return this.snap(a.id);
  }

  left(a) {
    const g = this.g;
    if (!g || !g.players.includes(a.id)) return;
    g.players = g.players.filter((id) => id !== a.id);
    if (g.players.length === 0) {
      this.endGame();
      return;
    }
    if (g.host === a.id) g.host = g.players[0];
    if (g.ph === 'draw' && g.players.length < 2) {
      this.finishAll('인원이 부족해 캐치마인드가 종료됐어요.');
      return;
    }
    if (g.ph === 'draw' && g.drawer === a.id) {
      this.nextRound('출제자가 자리를 비워 다음 라운드로 넘어가요.');
      return;
    }
    this.broadcast({ ev: 'left', by: this.nameOf(a.id) }, true);
  }

  endGame(msg = '') {
    if (!this.g) return;
    this.clearTimers();
    this.g = null;
    for (const p of this.o.online.values()) {
      this.o.send(p.ws, { t: 'cm', ph: 'idle', ...(msg ? { note: msg } : {}) });
    }
  }

  pickWord() {
    const g = this.g;
    const pool = WORDS.filter(([, w]) => !g.used.has(w));
    const list = pool.length ? pool : WORDS;
    const [cat, word] = list[(Math.random() * list.length) | 0];
    g.used.add(word);
    return [cat, word];
  }

  startDrawRound(note = '') {
    const g = this.g;
    if (!g) return;
    this.clearTimers();
    g.round += 1;
    if (g.round > g.maxRounds || g.players.length < 2) {
      this.finishAll();
      return;
    }
    g.ph = 'draw';
    g.drawer = g.players[(g.round - 1) % g.players.length];
    const [cat, word] = this.pickWord();
    g.cat = cat;
    g.word = word;
    g.hintLv = 0;
    g.strokes = [];
    g.endsAt = Date.now() + ROUND_MS;
    this.broadcast({ ev: 'round', ...(note ? { note } : {}) }, true);

    g.tHint1 = setTimeout(() => {
      if (this.g !== g || g.ph !== 'draw') return;
      g.hintLv = 1;
      this.broadcast({ ev: 'hint', note: `💡 힌트 공개: 주제 [${g.cat}] · 첫 초성 공개!` });
    }, 28_000);

    g.tHint2 = setTimeout(() => {
      if (this.g !== g || g.ph !== 'draw') return;
      g.hintLv = 2;
      this.broadcast({ ev: 'hint', note: `💡 마지막 힌트: 전체 초성 [${chosung(g.word)}]` });
    }, 45_000);

    g.tMain = setTimeout(() => {
      if (this.g !== g || g.ph !== 'draw') return;
      for (const id of g.players) g.streaks.set(id, 0);
      this.revealAndNext(`⏰ 시간 초과! 정답은 「${g.word}」였어요.`);
    }, ROUND_MS);
  }

  revealAndNext(note, winnerId = null) {
    const g = this.g;
    if (!g) return;
    this.clearTimers();
    g.ph = 'between';
    g.endsAt = Date.now() + BETWEEN_MS;
    this.broadcast({ ev: winnerId ? 'hit' : 'timeout', winner: winnerId, winnerName: winnerId ? this.nameOf(winnerId) : '', note }, true);
    g.tMain = setTimeout(() => {
      if (this.g !== g) return;
      if (g.round >= g.maxRounds) this.finishAll();
      else this.startDrawRound();
    }, BETWEEN_MS);
  }

  nextRound(note) {
    this.revealAndNext(note, null);
  }

  finishAll(reason = '') {
    const g = this.g;
    if (!g) return;
    this.clearTimers();
    g.ph = 'end';
    g.endsAt = Date.now() + 8000;
    const ranked = [...g.players].sort((a, b) => (g.scores.get(b) || 0) - (g.scores.get(a) || 0));
    const topScore = g.scores.get(ranked[0]) || 0;
    const winners = topScore > 0 ? ranked.filter((id) => (g.scores.get(id) || 0) === topScore) : [];
    const winNames = winners.map((id) => this.nameOf(id)).join(', ');
    const note = reason || (winners.length ? `🏆 캐치마인드 종료! 우승: ${winNames} (${topScore}점)` : '🎨 캐치마인드가 종료됐어요.');
    this.broadcast({ ev: 'end', winners, note }, true);
    g.tMain = setTimeout(() => {
      if (this.g === g) this.endGame();
    }, 8000);
  }

  // 일반 3D 채팅이나 캐치마인드 입력창에서 들어온 정답 판정. 정답이면 true 반환
  tryGuess(a, rawText) {
    const g = this.g;
    if (!g || g.ph !== 'draw' || !g.word) return false;
    if (!g.players.includes(a.id) || a.id === g.drawer) return false;
    const text = clean(rawText, 40);
    if (!text) return false;
    if (norm(text) !== norm(g.word)) return false;

    const prevStreak = g.streaks.get(a.id) || 0;
    const streak = prevStreak + 1;
    for (const id of g.players) g.streaks.set(id, id === a.id ? streak : 0);
    const bonus = streak >= 2 ? 1 : 0;
    g.scores.set(a.id, (g.scores.get(a.id) || 0) + 2 + bonus);
    g.scores.set(g.drawer, (g.scores.get(g.drawer) || 0) + 1);

    const who = this.nameOf(a.id);
    const note = `🎉 ${who} 사원 정답! 「${g.word}」 (+${2 + bonus}점${bonus ? ` · ${streak}연속!` : ''})`;
    this.revealAndNext(note, a.id);
    return true;
  }

  cm(ws, a, msg) {
    const k = typeof msg?.k === 'string' ? msg.k : '';
    if (k === 'open') {
      if (this.g && this.g.ph !== 'end') {
        if (!this.g.players.includes(a.id) && this.g.players.length < MAX_PLAYERS) {
          this.g.players.push(a.id);
          this.broadcast({ ev: 'join', by: this.nameOf(a.id) }, true);
        } else {
          this.o.send(ws, { t: 'cm', ...this.snap(a.id) });
        }
        return;
      }
      const maxRounds = Math.max(2, Math.min(12, Math.round(Number(msg.rounds) || 6)));
      this.g = {
        ph: 'open',
        host: a.id,
        players: [a.id],
        scores: new Map(),
        streaks: new Map(),
        used: new Set(),
        round: 0,
        maxRounds,
        drawer: null,
        cat: '',
        word: '',
        hintLv: 0,
        strokes: [],
        endsAt: Date.now() + OPEN_MS,
        tMain: null,
        tHint1: null,
        tHint2: null,
      };
      this.g.tMain = setTimeout(() => {
        if (!this.g || this.g.ph !== 'open') return;
        if (this.g.players.length >= 2) this.startDrawRound();
        else this.endGame('참가자가 모이지 않아 캐치마인드가 취소됐어요.');
      }, OPEN_MS);
      this.broadcast({ ev: 'open', by: this.nameOf(a.id) }, true);
      return;
    }

    if (k === 'join') {
      if (!this.g || this.g.ph === 'end') return this.o.send(ws, { t: 'cm', ph: 'idle', note: '진행 중인 캐치마인드가 없어요.' });
      if (!this.g.players.includes(a.id)) {
        if (this.g.players.length >= MAX_PLAYERS) return this.o.send(ws, { t: 'cm', ...this.snap(a.id), note: '인원이 가득 찼어요.' });
        this.g.players.push(a.id);
        this.broadcast({ ev: 'join', by: this.nameOf(a.id) }, true);
      } else {
        this.o.send(ws, { t: 'cm', ...this.snap(a.id) });
      }
      return;
    }

    if (k === 'start') {
      const g = this.g;
      if (!g || g.ph !== 'open' || g.host !== a.id) return;
      if (g.players.length < 2) {
        this.o.send(ws, { t: 'cm', ...this.snap(a.id), note: '최소 2명 이상 모여야 시작할 수 있어요.' });
        return;
      }
      g.maxRounds = Math.max(g.players.length, Math.min(12, Math.max(4, g.players.length * 2)));
      this.startDrawRound();
      return;
    }

    if (k === 'leave') {
      this.left(a);
      return;
    }

    if (k === 'skip') {
      const g = this.g;
      if (!g || g.ph !== 'draw' || g.drawer !== a.id) return;
      this.revealAndNext(`⏭️ 출제자가 패스했어요. 정답은 「${g.word}」!`);
      return;
    }

    if (k === 'clear') {
      const g = this.g;
      if (!g || g.ph !== 'draw' || g.drawer !== a.id) return;
      g.strokes = [];
      for (const id of g.players) {
        const p = this.o.online.get(id);
        if (p) this.o.send(p.ws, { t: 'cmd', op: 'c' });
      }
      return;
    }

    if (k === 'guess') {
      const g = this.g;
      if (!g || g.ph !== 'draw' || !g.players.includes(a.id) || a.id === g.drawer) return;
      const m = clean(msg.m, 40);
      if (!m) return;
      if (this.tryGuess(a, m)) return;
      // 오답은 참가자들에게 추측 로그로 공유
      for (const id of g.players) {
        const p = this.o.online.get(id);
        if (p) this.o.send(p.ws, { t: 'cmg', by: this.nameOf(a.id), m });
      }
    }
  }

  // 실시간 그림 획 중계 (출제자만 · 배치 패킷 op:'p' 지원으로 WS 폭주/튕김 방지)
  cmd(ws, a, msg) {
    const g = this.g;
    if (!g || g.ph !== 'draw' || g.drawer !== a.id) return;
    const op = msg?.op;
    if (op === 'c') {
      g.strokes = [];
      for (const id of g.players) {
        if (id === a.id) continue;
        const p = this.o.online.get(id);
        if (p) this.o.send(p.ws, { t: 'cmd', op: 'c' });
      }
      return;
    }
    const c = typeof msg.c === 'string' && /^#[0-9a-f]{3,6}$/i.test(msg.c) ? msg.c : '#17181b';
    const w = Math.max(2, Math.min(28, Math.round(Number(msg.w) || 5)));

    if (op === 'p' && Array.isArray(msg.pts) && msg.pts.length >= 2) {
      const lim = Math.min(msg.pts.length - (msg.pts.length % 2), 80); // 최대 40점/패킷
      const pts = [];
      for (let i = 0; i < lim; i += 2) {
        pts.push(
          Math.max(0, Math.min(1000, Math.round(Number(msg.pts[i]) || 0))),
          Math.max(0, Math.min(1000, Math.round(Number(msg.pts[i + 1]) || 0))),
        );
      }
      if (pts.length < 2) return;
      const cont = msg.cont ? 1 : 0;
      for (let i = 0; i < pts.length; i += 2) {
        if (g.strokes.length >= 4200) break;
        if (i === 0 && !cont) g.strokes.push([1, pts[0], pts[1], c, w]);
        else g.strokes.push([2, pts[i], pts[i + 1]]);
      }
      const pkt = { t: 'cmd', op: 'p', c, w, cont, pts };
      for (const id of g.players) {
        if (id === a.id) continue;
        const p = this.o.online.get(id);
        if (p) this.o.send(p.ws, pkt);
      }
      return;
    }

    if (op === 's' || op === 'm') {
      const x = Math.max(0, Math.min(1000, Math.round(Number(msg.x) || 0)));
      const y = Math.max(0, Math.min(1000, Math.round(Number(msg.y) || 0)));
      const item = op === 's' ? [1, x, y, c, w] : [2, x, y];
      if (g.strokes.length < 4200) g.strokes.push(item);
      for (const id of g.players) {
        if (id === a.id) continue;
        const p = this.o.online.get(id);
        if (p) this.o.send(p.ws, { t: 'cmd', op, x, y, ...(op === 's' ? { c, w } : {}) });
      }
    }
  }
}
