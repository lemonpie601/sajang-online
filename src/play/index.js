// 놀거리. 게임마다 파일 하나이고 여기서 묶는다. 모두 메모리에만 두며, 이기고 지는 것은 서버가 정한다.
// 게임(PARTS)의 모양: static rates {메시지 종류: [횟수, ms]} 와 같은 이름의 함수(ws, a, msg), 필요하면
//   state(ws, a) 막 들어온 화면에 알려 줄 것, left(a) 접속이 끊김(곧 다시 올 수도 있다), moved(ws, a) 층을 옮김, migrate() 표 만들기, forget(id) 퇴사한 사원의 행 지우기
// 진행 중인 판이 있으면 setTimeout 을 하나라도 걸어 둔다. 타이머가 있는 동안에는 서버가 잠들지 않아 판이 남는다.
import { Hide } from './hide.js';
import { Hunt } from './hunt.js';
import { Ladder } from './ladder.js';
import { Omok } from './omok.js';
import { Rps } from './rps.js';
import { Stamp } from './stamp.js';
import { Escape } from './escape.js';
import { Catchmind } from './catchmind.js';
import { PartyGame } from './party_game.js';
import { Race } from './race.js';
import { BoardGame } from './boardgame.js';

const PARTS = { rps: Rps, lad: Ladder, hide: Hide, omok: Omok, stamp: Stamp, hunt: Hunt, esc: Escape, cm: Catchmind, pg: PartyGame, rc: Race, bg: BoardGame };

export class Play {
  constructor(office) {
    this.o = office;
    for (const [k, Part] of Object.entries(PARTS)) this[k] = new Part(this);
  }

  // 한 게임이 잘못돼도 접속과 다른 게임은 그대로 돌아가게 한다
  each(name, ...args) {
    for (const k of Object.keys(PARTS)) {
      try {
        this[k][name]?.(...args);
      } catch (err) {
        console.error(err);
      }
    }
  }

  migrate() {
    this.each('migrate');
  }

  left(a) {
    this.each('left', a);
  }

  moved(ws, a) {
    this.each('moved', ws, a);
  }

  // 퇴사하거나 지워진 사원의 기록
  forget(id) {
    this.each('forget', id);
  }

  sync(ws, a) {
    const out = { t: 'pl' };
    for (const k of Object.keys(PARTS)) {
      const s = this[k].state?.(ws, a);
      if (s !== undefined) out[k] = s;
    }
    this.o.send(ws, out);
  }
}

export const PLAY_RATES = Object.assign({ pl: [4, 10_000] }, ...Object.values(PARTS).map((P) => P.rates));

// office.js 의 HANDLERS 에 그대로 펼쳐 넣는다. this 는 Office
export const PLAY_HANDLERS = {
  pl(ws, a) {
    this.play.sync(ws, a);
  },
  ...Object.fromEntries(Object.entries(PARTS).flatMap(([k, P]) => Object.keys(P.rates).map((t) => [t, function handle(ws, a, msg) {
    this.play[k][t](ws, a, msg);
  }]))),
};
