// 글룸헤이븐 스타일 육각 타일 던전 크롤러 서버 엔진 (TRPG 협동 전술 보드게임 · 1~4인 / AI 동료 지원)
// - 동시 카드 2장 선택(이니셔티브) → 상단/하단 행동 자유 조합(또는 기본 공격2/이동2)
// - 20장 공격 보정 덱 · 4원소 공명(불/얼음/번개/어둠) · 상태이상(기절/독/속박/방패/은신/강화)
// - 다중 방 문 개방 · 함정 · 보물상자 · 치유 제단 · 5장 연속 캠페인 · 야영지 로드 이벤트 & 장비 상점
import {
  CLASSES, ELEMENTS, MONSTERS, ROAD_EVENTS, SCENARIOS, SHOP_ITEMS,
  bfsNextStep, hexDist, hexKey, hexNeighbors, makeModifierDeck, reachableHexes, shuffle,
} from './dungeon_data.js';

const MAX_PLAYERS = 4;
const OPEN_MS = 180_000;
const PLAN_MS = 75_000;
const TURN_MS = 75_000;
const CLASS_IDS = Object.keys(CLASSES);
const AI_NAMES = ['해태', '이무기', '사냥꾼', '나무꾼'];

export class BoardGame {
  static rates = { bg: [36, 4000] };

  constructor(play) {
    this.o = play.o;
    this.g = null;
  }

  clearTimers() {
    if (!this.g) return;
    clearTimeout(this.g.timer);
    clearTimeout(this.g.stepTimer);
    this.g.timer = null;
    this.g.stepTimer = null;
  }

  addLog(t) {
    if (!this.g) return;
    this.g.log.push({ r: this.g.round, t });
    if (this.g.log.length > 40) this.g.log.shift();
  }

  heroCard(h, cid) {
    return CLASSES[h.cls]?.cards.find((c) => c.id === cid) || null;
  }

  cellAt(q, r, g = this.g) {
    return g?.cells.get(hexKey(q, r)) || null;
  }

  unitAt(q, r, g = this.g) {
    for (const h of g.heroes) if (!h.exhausted && h.q === q && h.r === r) return { kind: 'hero', u: h };
    for (const m of g.monsters) if (m.hp > 0 && m.q === q && m.r === r) return { kind: 'mon', u: m };
    return null;
  }

  drawMod(deckObj) {
    if (!deckObj.cards.length) deckObj.cards = makeModifierDeck();
    const card = deckObj.cards.pop();
    if (card.reshuffle) deckObj.reshuffle = true;
    return card;
  }

  evalAttack(baseVal, modDeck, advantage = false) {
    const c1 = this.drawMod(modDeck);
    let pick = c1;
    if (advantage) {
      const c2 = this.drawMod(modDeck);
      const s1 = c1.mul !== undefined ? baseVal * c1.mul : baseVal + c1.v;
      const s2 = c2.mul !== undefined ? baseVal * c2.mul : baseVal + c2.v;
      if (s2 > s1) pick = c2;
    }
    const raw = pick.mul !== undefined ? Math.round(baseVal * pick.mul) : Math.max(0, baseVal + pick.v);
    return { raw, mod: pick.t };
  }

  /* ── 시나리오 초기화 ── */
  loadScenario(scenIdx) {
    const g = this.g;
    const sc = SCENARIOS[Math.max(0, Math.min(SCENARIOS.length - 1, scenIdx))];
    g.scenIdx = sc.id - 1;
    g.scenario = sc;
    g.round = 1;
    g.openRooms = new Set([0]);
    g.cells = new Map();
    for (const c of sc.cells) g.cells.set(hexKey(c.q, c.r), { ...c, opened: false, used: false });

    g.elements = { fire: 0, ice: 0, bolt: 0, dark: 0 }; // 0=없음, 1=약함, 2=강함
    if (g.campBuffs?.startElems) g.elements = { fire: 2, ice: 2, bolt: 2, dark: 2 };

    g.monsters = [];
    g.monSeq = 0;
    g.monMod = { cards: makeModifierDeck(), reshuffle: false };
    g.storyBanner = sc.intro;

    // 영웅 배치 & 덱 리셋 (캠페인 골드/XP/레벨/장비는 유지!)
    for (let i = 0; i < g.heroes.length; i++) {
      const h = g.heroes[i];
      const cls = CLASSES[h.cls];
      const lvBonus = Math.floor((h.xp || 0) / 35) * 2;
      h.level = 1 + Math.floor((h.xp || 0) / 35);
      h.maxHp = cls.maxHp + lvBonus + (g.campBuffs?.bonusHp || 0);
      h.hp = h.maxHp;
      const st = sc.starts[i % sc.starts.length];
      h.q = st[0];
      h.r = st[1];
      h.hand = cls.cards.map((c) => c.id);
      h.discard = [];
      h.burned = [];
      h.picked = null;
      h.longRest = false;
      h.exhausted = false;
      h.shield = g.campBuffs?.startBuff === 'shield' ? 1 : 0;
      h.invisible = false;
      h.strengthen = g.campBuffs?.startBuff === 'strengthen';
      h.poison = false;
      h.stun = false;
      h.immobilize = false;
      h.usedItems = [];
      h.atkBonus = 0;
      h.moveBonus = 0;
      h.mod = { cards: makeModifierDeck(), reshuffle: false };
    }
    g.campBuffs = {};
    this.spawnRoomMonsters(0);
    this.addLog(`🗺️ ${sc.tag}: [${sc.title}] 시작! — ${sc.goal}`);
    this.beginPlan(true);
  }

  spawnRoomMonsters(roomId) {
    const g = this.g;
    const scale = 0.72 + g.heroes.length * 0.16; // 1인 0.88x ~ 4인 1.36x 밸런스
    for (const sp of g.scenario.spawns) {
      if (sp.room !== roomId) continue;
      // 1~2인 파티는 일부 일반 잡몹 1마리 완화 (보스는 무조건 등장)
      const proto = MONSTERS[sp.kind];
      if (!proto) continue;
      if (g.heroes.length === 1 && !proto.boss && !sp.elite && g.monsters.length >= 2 && roomId === 0 && sp.kind === 'archer') continue;
      const maxHp = Math.max(4, Math.round(proto.hp * (sp.elite && !proto.boss ? 1.35 : 1) * scale));
      g.monsters.push({
        id: `m${++g.monSeq}`,
        kind: sp.kind,
        name: sp.elite && !proto.boss ? `정예 ${proto.name}` : proto.name,
        ic: proto.ic,
        boss: !!proto.boss,
        elite: !!sp.elite,
        q: sp.q,
        r: sp.r,
        hp: maxHp,
        maxHp,
        baseShield: proto.shield + (sp.elite && !proto.boss ? 1 : 0),
        shield: 0,
        poison: false,
        stun: false,
        immobilize: false,
      });
    }
  }

  /* ── 라운드 계획 단계 (동시 2장 선택 + 이니셔티브) ── */
  beginPlan(isStart = false) {
    const g = this.g;
    if (!g) return;
    this.clearTimers();
    g.ph = 'plan';
    g.order = [];
    g.orderIdx = 0;
    g.aim = null;
    g.turnUsed = null;
    g.monCards = {};
    g.endsAt = Date.now() + PLAN_MS;

    // 2장 미만이면 자동 짧은 휴식 또는 탈진 판정
    for (const h of g.heroes) {
      if (h.exhausted) continue;
      h.picked = null;
      h.longRest = false;
      h.shield = g.round === 1 ? h.shield : 0;
      h.invisible = false;
      h.atkBonus = 0;
      h.moveBonus = 0;
      if (h.hand.length < 2) {
        if (h.discard.length >= 2) {
          this.doRest(h, false);
        } else {
          h.exhausted = true;
          this.addLog(`💀 ${h.name}의 카드가 바닥나 탈진했습니다!`);
        }
      }
    }

    if (this.checkDefeat()) return;

    // AI 영웅 자동 2장 선택
    for (const h of g.heroes) {
      if (!h.ai || h.exhausted) continue;
      this.aiPickCards(h);
    }

    this.broadcast({ ev: isStart ? 'start' : 'plan' }, isStart);

    if (this.allHeroesPlanned()) {
      this.startRoundTurns();
      return;
    }

    g.timer = setTimeout(() => {
      if (this.g !== g || g.ph !== 'plan') return;
      for (const h of g.heroes) {
        if (!h.exhausted && !h.picked && !h.longRest) this.aiPickCards(h);
      }
      this.startRoundTurns();
    }, PLAN_MS);
  }

  doRest(h, isLong) {
    if (h.discard.length < 1) return false;
    const burnIdx = (Math.random() * h.discard.length) | 0;
    const burned = h.discard.splice(burnIdx, 1)[0];
    h.burned.push(burned);
    h.hand.push(...h.discard);
    h.discard = [];
    if (isLong) {
      h.hp = Math.min(h.maxHp, h.hp + 2);
      h.poison = false;
      h.usedItems = [];
      this.addLog(`🏕️ ${h.name}: 긴 휴식 완료! HP +2, 장비 리셋 (${this.heroCard(h, burned)?.name || ''} 소각).`);
    } else {
      this.addLog(`😮‍💨 ${h.name}: 짧은 휴식! 버린 카드 회수 (${this.heroCard(h, burned)?.name || ''} 소각).`);
    }
    return true;
  }

  aiPickCards(h) {
    if (h.hand.length < 2) {
      h.longRest = true;
      return;
    }
    const sorted = [...h.hand].sort((a, b) => (this.heroCard(h, a)?.init || 50) - (this.heroCard(h, b)?.init || 50));
    h.picked = [sorted[0], sorted[1]];
  }

  allHeroesPlanned() {
    return this.g.heroes.every((h) => h.exhausted || h.longRest || (h.picked && h.picked.length === 2));
  }

  /* ── 이니셔티브 정렬 & 라운드 전투 시작 ── */
  startRoundTurns() {
    const g = this.g;
    if (!g) return;
    this.clearTimers();
    g.ph = 'turn';
    g.order = [];

    // 활성 몬스터 종류별 행동 카드 1장씩 공개
    g.monCards = {};
    const liveKinds = [...new Set(g.monsters.filter((m) => m.hp > 0).map((m) => m.kind))];
    for (const kind of liveKinds) {
      const deck = MONSTERS[kind].deck;
      const card = deck[(Math.random() * deck.length) | 0];
      g.monCards[kind] = card;
      g.order.push({ kind: 'mon', id: kind, name: MONSTERS[kind].name, ic: MONSTERS[kind].ic, init: card.init, label: card.label });
    }

    for (const h of g.heroes) {
      if (h.exhausted) continue;
      const init = h.longRest ? 99 : (this.heroCard(h, h.picked[0])?.init || 50);
      g.order.push({ kind: 'hero', id: h.id, name: h.name, ic: CLASSES[h.cls].ic, init, longRest: h.longRest });
    }

    g.order.sort((a, b) => a.init - b.init || (a.kind === 'hero' ? -1 : 1));
    g.orderIdx = 0;
    this.beginSlot();
  }

  beginSlot() {
    const g = this.g;
    if (!g || g.ph !== 'turn') return;
    this.clearTimers();
    g.aim = null;

    if (this.checkVictory() || this.checkDefeat()) return;

    while (g.orderIdx < g.order.length) {
      const slot = g.order[g.orderIdx];
      if (slot.kind === 'hero') {
        const h = g.heroes.find((x) => x.id === slot.id);
        if (!h || h.exhausted) { g.orderIdx++; continue; }
        if (h.longRest) {
          this.doRest(h, true);
          h.longRest = false;
          g.turnUsed = null;
          this.broadcast({ ev: 'rest' });
          g.stepTimer = setTimeout(() => { g.orderIdx++; this.beginSlot(); }, 650);
          return;
        }
        if (h.stun) {
          h.stun = false;
          this.addLog(`💫 ${h.name}은(는) 기절 상태로 이번 턴 행동 불가! (카드 버림)`);
          this.discardPicked(h, []);
          g.turnUsed = null;
          this.broadcast({ ev: 'stun' });
          g.stepTimer = setTimeout(() => { g.orderIdx++; this.beginSlot(); }, 700);
          return;
        }
        g.turnUsed = { topCard: null, botCard: null, burned: [] };
        g.endsAt = Date.now() + TURN_MS;
        this.broadcast({ ev: 'turn' });
        if (h.ai) {
          g.stepTimer = setTimeout(() => this.runAiHeroTurn(h), 750);
        } else {
          g.timer = setTimeout(() => {
            if (this.g === g && g.ph === 'turn' && g.order[g.orderIdx]?.id === h.id) {
              this.finishHeroTurn(h);
            }
          }, TURN_MS);
        }
        return;
      } else {
        // 몬스터 종류 차례
        const live = g.monsters.filter((m) => m.hp > 0 && m.kind === slot.id);
        if (!live.length) { g.orderIdx++; continue; }
        this.broadcast({ ev: 'monTurn' });
        g.stepTimer = setTimeout(() => this.runMonsterKind(slot.id), 680);
        return;
      }
    }

    // 라운드 종료: 원소 감쇠 + 보정 덱 리셔플
    this.endRound();
  }

  endRound() {
    const g = this.g;
    if (!g) return;
    for (const k of Object.keys(g.elements)) {
      if (g.elements[k] > 0) g.elements[k] -= 1;
    }
    for (const h of g.heroes) {
      h.strengthen = false;
      h.immobilize = false;
      if (h.mod.reshuffle) { h.mod.cards = makeModifierDeck(); h.mod.reshuffle = false; }
    }
    if (g.monMod.reshuffle) { g.monMod.cards = makeModifierDeck(); g.monMod.reshuffle = false; }
    for (const m of g.monsters) { m.shield = 0; m.immobilize = false; }
    g.round += 1;
    this.beginPlan(false);
  }

  /* ── 영웅 이동/공격/유효 헥스 계산 ── */
  isRevealed(q, r) {
    const c = this.cellAt(q, r);
    return !!c && this.g.openRooms.has(c.room);
  }

  heroValidMoveHexes(h, steps, jump = false) {
    const g = this.g;
    if (h.immobilize) return [];
    const total = Math.max(1, steps + (h.moveBonus || 0));
    const canPass = (q, r) => {
      const c = this.cellAt(q, r);
      if (!c || !g.openRooms.has(c.room)) return false;
      if (!jump && c.t === 'obs') return false;
      if (!jump) {
        const u = this.unitAt(q, r);
        if (u && u.kind === 'mon') return false;
      }
      return true;
    };
    const canStop = (q, r) => {
      const c = this.cellAt(q, r);
      if (!c || !g.openRooms.has(c.room) || c.t === 'obs') return false;
      return !this.unitAt(q, r);
    };
    return reachableHexes(h.q, h.r, total, canPass, canStop).map(([q, r]) => hexKey(q, r));
  }

  heroValidAttackHexes(h, range) {
    const out = [];
    for (const m of this.g.monsters) {
      if (m.hp <= 0) continue;
      if (!this.isRevealed(m.q, m.r)) continue;
      if (hexDist(h.q, h.r, m.q, m.r) <= (range || 1)) out.push(hexKey(m.q, m.r));
    }
    return out;
  }

  heroValidHealHexes(h, range) {
    const out = [];
    for (const ally of this.g.heroes) {
      if (ally.exhausted) continue;
      if (hexDist(h.q, h.r, ally.q, ally.r) <= (range || 3)) out.push(hexKey(ally.q, ally.r));
    }
    return out;
  }

  /* ── 영웅 행동 준비 / 실행 ── */
  prepHeroAction(h, cardId, half, basic = false) {
    const g = this.g;
    if (!g.turnUsed) return;
    if (!h.picked?.includes(cardId)) return;
    if (half !== 'top' && half !== 'bot') return;
    if (half === 'top' && g.turnUsed.topCard) return;
    if (half === 'bot' && g.turnUsed.botCard) return;
    // 같은 카드의 상단과 하단을 둘 다 쓸 수는 없음 (글룸헤이븐 핵심 규칙!)
    if (half === 'top' && g.turnUsed.botCard === cardId) return;
    if (half === 'bot' && g.turnUsed.topCard === cardId) return;

    const card = this.heroCard(h, cardId);
    if (!card) return;
    const act = basic
      ? (half === 'top' ? { type: 'attack', val: 2, range: 1, label: '기본 공격 2' } : { type: 'move', val: 2, label: '기본 이동 2' })
      : card[half];

    if (act.type === 'self' || act.type === 'buff' || act.type === 'recover' || act.type === 'loot') {
      this.execInstantAction(h, cardId, half, act, basic);
      return;
    }

    let hexes = [];
    if (act.type === 'move') hexes = this.heroValidMoveHexes(h, act.val, !!act.jump);
    else if (act.type === 'attack') hexes = this.heroValidAttackHexes(h, act.range || 1);
    else if (act.type === 'healAlly') hexes = this.heroValidHealHexes(h, act.range || 3);

    if (!hexes.length) {
      // 대상이 없어도 즉시 완료 처리하거나 알림
      if (act.type === 'move' && act.shield) {
        h.shield += act.shield;
        this.markHalfUsed(h, cardId, half, !basic && act.burn);
        this.addLog(`🛡️ ${h.name}: 이동 생략, 방패 +${act.shield}.`);
        this.afterHeroAction(h);
        return;
      }
      this.broadcast({ note: act.type === 'attack' ? '사거리 안에 공격할 적이 없어요!' : '이동할 수 있는 빈 칸이 없어요!' });
      return;
    }

    g.aim = {
      cardId, half, basic, act, hexes,
      targetsLeft: act.targets || 1,
      hitIds: [],
    };
    this.broadcast({ ev: 'aim' });
  }

  execInstantAction(h, cardId, half, act, basic) {
    const g = this.g;
    if (act.type === 'self') {
      if (act.shield) h.shield += act.shield;
      if (act.heal) { h.hp = Math.min(h.maxHp, h.hp + act.heal); h.poison = false; }
      if (act.invisible) h.invisible = true;
      if (act.strengthen) h.strengthen = true;
      this.addLog(`✨ ${h.name}: [${act.label}] 발동!`);
      if (act.move) {
        const hexes = this.heroValidMoveHexes(h, act.move, false);
        if (hexes.length) {
          g.aim = { cardId, half, basic, act: { ...act, type: 'move', val: act.move }, hexes, targetsLeft: 1, hitIds: [] };
          this.broadcast({ ev: 'aim' });
          return;
        }
      }
    } else if (act.type === 'buff') {
      for (const ally of g.heroes) {
        if (ally.exhausted) continue;
        if (act.heal) { ally.hp = Math.min(ally.maxHp, ally.hp + act.heal); ally.poison = false; }
        if (act.strengthen) ally.strengthen = true;
      }
      this.addLog(`✨ ${h.name}: [${act.label}] — 파티 전원 강화!`);
    } else if (act.type === 'recover') {
      const recovered = h.burned.length;
      h.hand.push(...h.burned);
      h.burned = [];
      this.addLog(`🔮 ${h.name}: [에테르 회복] 소각 카드 ${recovered}장 모두 손패로 회수!`);
    } else if (act.type === 'loot') {
      this.lootNearby(h, act.range || 1);
      if (act.move) {
        const hexes = this.heroValidMoveHexes(h, act.move, false);
        if (hexes.length) {
          g.aim = { cardId, half, basic, act: { ...act, type: 'move', val: act.move }, hexes, targetsLeft: 1, hitIds: [] };
          this.broadcast({ ev: 'aim' });
          return;
        }
      }
    }
    this.markHalfUsed(h, cardId, half, !basic && !!act.burn);
    this.afterHeroAction(h);
  }

  lootNearby(h, range) {
    let found = 0;
    for (const c of this.g.cells.values()) {
      if (c.t === 'chest' && !c.used && this.g.openRooms.has(c.room) && hexDist(h.q, h.r, c.q, c.r) <= range) {
        c.used = true;
        const gold = c.gold || 15;
        h.gold += gold;
        h.xp += 8;
        found += gold;
      }
    }
    this.addLog(found ? `🧰 ${h.name}: 주변 보물상자 루팅! +${found}G · +8 XP` : `💰 ${h.name}: 주변을 수색해 +5G 획득.`);
    if (!found) h.gold += 5;
  }

  clickHex(h, q, r) {
    const g = this.g;
    if (!g.aim) return;
    const key = hexKey(q, r);
    if (!g.aim.hexes.includes(key)) return;
    const { cardId, half, basic, act } = g.aim;

    if (act.type === 'move') {
      h.q = q;
      h.r = r;
      h.moveBonus = 0;
      if (act.shield) h.shield += act.shield;
      if (act.heal) { h.hp = Math.min(h.maxHp, h.hp + act.heal); h.poison = false; }
      this.onHeroStepCell(h, q, r, !!act.jump);
      this.markHalfUsed(h, cardId, half, !basic && !!act.burn);
      g.aim = null;
      this.afterHeroAction(h);
      return;
    }

    if (act.type === 'healAlly') {
      const target = g.heroes.find((x) => !x.exhausted && x.q === q && x.r === r);
      if (target) {
        target.hp = Math.min(target.maxHp, target.hp + act.val);
        target.poison = false;
        target.stun = false;
        target.immobilize = false;
        h.xp += 4;
        this.addLog(`💚 ${h.name} → ${target.name}: 치유 +${act.val} (HP ${target.hp}/${target.maxHp})`);
      }
      this.markHalfUsed(h, cardId, half, !basic && !!act.burn);
      g.aim = null;
      this.afterHeroAction(h);
      return;
    }

    if (act.type === 'attack') {
      const primary = g.monsters.find((m) => m.hp > 0 && m.q === q && m.r === r);
      if (!primary) return;

      // 원소 소비 보너스
      let extra = h.atkBonus || 0;
      h.atkBonus = 0;
      if (act.consume && g.elements[act.consume] > 0) {
        g.elements[act.consume] = 0;
        extra += act.bonus || 2;
        this.addLog(`✨ ${h.name}: ${ELEMENTS[act.consume].ic} 원소 소비! 피해 +${act.bonus || 2}`);
      }

      // 공격 대상 리스트 (단일 / 인접 AOE / 폭발 AOE)
      let targets = [primary];
      if (act.aoe === 'adj') {
        targets = g.monsters.filter((m) => m.hp > 0 && hexDist(h.q, h.r, m.q, m.r) <= 1);
      } else if (act.aoe === 'blast') {
        targets = g.monsters.filter((m) => m.hp > 0 && hexDist(primary.q, primary.r, m.q, m.r) <= 1);
      }

      for (const m of targets) {
        let bonus = extra;
        if (act.flank) {
          const adjAlly = g.heroes.some((a) => a.id !== h.id && !a.exhausted && hexDist(a.q, a.r, m.q, m.r) === 1);
          if (adjAlly || g.monsters.filter((x) => x.hp > 0 && x.id !== m.id && hexDist(x.q, x.r, m.q, m.r) === 1).length === 0) {
            bonus += act.flank;
          }
        }
        if (m.poison) bonus += 1;
        const { raw, mod } = this.evalAttack(act.val + bonus, h.mod, h.strengthen);
        const effShield = m.baseShield + m.shield;
        const dmg = Math.max(0, raw - effShield);
        m.hp = Math.max(0, m.hp - dmg);
        if (act.status === 'poison') m.poison = true;
        if (act.status === 'stun' && (!act.consume || extra > 0)) m.stun = true;
        if (act.status === 'immobilize') m.immobilize = true;

        // 밀치기 (함정 위로 밀면 함정 피해!)
        if (act.push && m.hp > 0) {
          const bestPush = hexNeighbors(m.q, m.r)
            .filter(([pq, pr]) => {
              const c = this.cellAt(pq, pr);
              return c && g.openRooms.has(c.room) && c.t !== 'obs' && !this.unitAt(pq, pr);
            })
            .sort((a, b) => hexDist(h.q, h.r, b[0], b[1]) - hexDist(h.q, h.r, a[0], a[1]))[0];
          if (bestPush && hexDist(h.q, h.r, bestPush[0], bestPush[1]) > hexDist(h.q, h.r, m.q, m.r)) {
            m.q = bestPush[0]; m.r = bestPush[1];
            const pc = this.cellAt(m.q, m.r);
            if (pc?.t === 'trap' && !pc.used) {
              pc.used = true;
              m.hp = Math.max(0, m.hp - (pc.dmg || 2));
              this.addLog(`⚠️ ${m.name}을(를) 함정 위로 밀쳐 추가 피해 ${pc.dmg || 2}!`);
            }
          }
        }

        h.xp += act.burn ? 6 : 3;
        if (m.hp <= 0) {
          const proto = MONSTERS[m.kind];
          h.gold += proto.gold;
          h.xp += proto.xp;
          this.addLog(`⚔️ ${h.name} → ${m.name}: [${mod}] ${dmg} 피해 → 💀 처치! (+${proto.gold}G, +${proto.xp}XP)`);
        } else {
          this.addLog(`⚔️ ${h.name} → ${m.name}: [${mod}] ${dmg} 피해 (남은 HP ${m.hp}/${m.maxHp})`);
        }
      }

      if (act.elem) g.elements[act.elem] = 2;

      g.aim.hitIds.push(primary.id);
      g.aim.targetsLeft -= 1;
      if (g.aim.targetsLeft > 0) {
        const rem = this.heroValidAttackHexes(h, act.range || 1).filter((k) => {
          const m = g.monsters.find((x) => x.hp > 0 && hexKey(x.q, x.r) === k);
          return m && !g.aim.hitIds.includes(m.id);
        });
        if (rem.length) {
          g.aim.hexes = rem;
          this.broadcast({ ev: 'hit' });
          return;
        }
      }

      this.markHalfUsed(h, cardId, half, !basic && !!act.burn);
      g.aim = null;
      this.afterHeroAction(h);
    }
  }

  onHeroStepCell(h, q, r, jump) {
    const g = this.g;
    const c = this.cellAt(q, r);
    if (!c) return;
    if (c.t === 'door' && !c.opened) {
      c.opened = true;
      g.openRooms.add(c.opens);
      this.spawnRoomMonsters(c.opens);
      g.storyBanner = c.story || '🚪 새로운 방이 열렸다!';
      this.addLog(g.storyBanner);
      // 새로 등장한 몬스터 종류도 이번 라운드 이니셔티브에 즉시 합류!
      const newKinds = [...new Set(g.monsters.filter((m) => m.hp > 0 && !g.monCards[m.kind]).map((m) => m.kind))];
      for (const kind of newKinds) {
        const deck = MONSTERS[kind].deck;
        const card = deck[(Math.random() * deck.length) | 0];
        g.monCards[kind] = card;
        g.order.push({ kind: 'mon', id: kind, name: MONSTERS[kind].name, ic: MONSTERS[kind].ic, init: card.init, label: card.label });
      }
    } else if (c.t === 'trap' && !c.used && !jump) {
      c.used = true;
      const dmg = c.dmg || 2;
      h.hp = Math.max(0, h.hp - dmg);
      this.addLog(`⚠️ ${h.name}이(가) 함정을 밟아 ${dmg} 피해! (HP ${h.hp}/${h.maxHp})`);
      if (h.hp <= 0) this.exhaustHero(h);
    } else if (c.t === 'chest' && !c.used) {
      c.used = true;
      const gold = c.gold || 15;
      h.gold += gold;
      h.xp += 8;
      this.addLog(`🧰 ${h.name}: 보물상자 개봉! +${gold}G · +8 XP`);
    } else if (c.t === 'shrine' && !c.used) {
      c.used = true;
      const heal = c.heal || 3;
      h.hp = Math.min(h.maxHp, h.hp + heal);
      h.poison = false;
      this.addLog(`💚 ${h.name}: 치유 제단에서 HP +${heal} 회복!`);
    }
  }

  markHalfUsed(h, cardId, half, burn) {
    const u = this.g.turnUsed;
    if (half === 'top') u.topCard = cardId;
    else u.botCard = cardId;
    if (burn) u.burned.push(cardId);
  }

  afterHeroAction(h) {
    if (this.checkVictory() || this.checkDefeat()) return;
    if (h.exhausted || (this.g.turnUsed.topCard && this.g.turnUsed.botCard)) {
      this.finishHeroTurn(h);
    } else {
      this.broadcast({ ev: 'act' });
    }
  }

  discardPicked(h, burnSet) {
    if (!h.picked) return;
    for (const cid of h.picked) {
      const idx = h.hand.indexOf(cid);
      if (idx >= 0) h.hand.splice(idx, 1);
      if (burnSet && burnSet.includes(cid)) h.burned.push(cid);
      else h.discard.push(cid);
    }
    h.picked = null;
  }

  finishHeroTurn(h) {
    const g = this.g;
    if (!g || g.ph !== 'turn') return;
    this.discardPicked(h, g.turnUsed?.burned || []);
    g.aim = null;
    g.turnUsed = null;
    g.orderIdx += 1;
    this.beginSlot();
  }

  useShopItem(h, itemId) {
    const g = this.g;
    if (!h.items.includes(itemId) || h.usedItems.includes(itemId)) return;
    h.usedItems.push(itemId);
    if (itemId === 'boots') { h.moveBonus += 2; this.addLog(`🥾 ${h.name}: [신속의 장화] 이번 이동 +2!`); }
    else if (itemId === 'potion') { h.hp = Math.min(h.maxHp, h.hp + 4); h.poison = false; this.addLog(`🧪 ${h.name}: [치유 물약] HP +4!`); }
    else if (itemId === 'sword') { h.atkBonus += 2; this.addLog(`⚔️ ${h.name}: [강철 장검] 이번 공격 +2!`); }
    else if (itemId === 'shield') { h.shield += 2; this.addLog(`🛡️ ${h.name}: [견고한 방패] 이번 라운드 방패 +2!`); }
    else if (itemId === 'cloak') { h.invisible = true; this.addLog(`🧥 ${h.name}: [그림자 망토] 은신!`); }
    else if (itemId === 'ring') { g.elements = { fire: 2, ice: 2, bolt: 2, dark: 2 }; this.addLog(`💍 ${h.name}: [원소의 반지] 4원소 전부 충전!`); }
    this.broadcast({ ev: 'item' });
  }

  /* ── AI 영웅 자동 턴 ── */
  runAiHeroTurn(h) {
    const g = this.g;
    if (!g || g.ph !== 'turn' || h.exhausted) return this.finishHeroTurn(h);
    const [c0, c1] = h.picked || [];
    if (!c0 || !c1) return this.finishHeroTurn(h);

    const card0 = this.heroCard(h, c0), card1 = this.heroCard(h, c1);
    const liveMons = g.monsters.filter((m) => m.hp > 0 && this.isRevealed(m.q, m.r));
    const closedDoors = [...g.cells.values()].filter((c) => c.t === 'door' && !c.opened && g.openRooms.has(c.room));

    // 1) 이동 먼저 (가장 가까운 몬스터 또는 닫힌 문 쪽으로)
    const moveCardId = card1.bot.type === 'move' ? c1 : c0;
    const atkCardId = moveCardId === c1 ? c0 : c1;
    const moveAct = this.heroCard(h, moveCardId).bot;
    const atkAct = this.heroCard(h, atkCardId).top;

    const goal = liveMons.length
      ? liveMons.sort((a, b) => hexDist(h.q, h.r, a.q, a.r) - hexDist(h.q, h.r, b.q, b.r))[0]
      : closedDoors[0];

    if (goal && !h.immobilize) {
      const wantDist = atkAct.type === 'attack' ? Math.max(1, (atkAct.range || 1) - 1) : 1;
      if (hexDist(h.q, h.r, goal.q, goal.r) > wantDist) {
        const steps = moveAct.type === 'move' ? moveAct.val : 2;
        const [nq, nr] = bfsNextStep(
          h.q, h.r, goal.q, goal.r, steps,
          (q, r) => {
            const c = this.cellAt(q, r);
            if (!c || !g.openRooms.has(c.room) || c.t === 'obs') return false;
            const u = this.unitAt(q, r);
            return !u || u.kind === 'hero';
          },
          (q, r) => {
            const c = this.cellAt(q, r);
            return !!c && g.openRooms.has(c.room) && c.t !== 'obs' && !this.unitAt(q, r);
          },
        );
        if (nq !== h.q || nr !== h.r) {
          h.q = nq; h.r = nr;
          this.onHeroStepCell(h, nq, nr, !!moveAct.jump);
          this.markHalfUsed(h, moveCardId, 'bot', false);
        }
      }
    }

    if (this.checkVictory() || this.checkDefeat() || h.exhausted) return;

    // 2) 공격 또는 치유 실행
    if (atkAct.type === 'healAlly') {
      const hurt = g.heroes.filter((x) => !x.exhausted && x.hp < x.maxHp && hexDist(h.q, h.r, x.q, x.r) <= (atkAct.range || 3))
        .sort((a, b) => a.hp - b.hp)[0];
      if (hurt) {
        hurt.hp = Math.min(hurt.maxHp, hurt.hp + atkAct.val);
        hurt.poison = false;
        this.addLog(`💚 ${h.name} → ${hurt.name}: 치유 +${atkAct.val}!`);
        this.markHalfUsed(h, atkCardId, 'top', !!atkAct.burn);
      }
    } else if (atkAct.type === 'attack') {
      const targets = g.monsters.filter((m) => m.hp > 0 && this.isRevealed(m.q, m.r) && hexDist(h.q, h.r, m.q, m.r) <= (atkAct.range || 1));
      if (targets.length) {
        this.prepHeroAction(h, atkCardId, 'top', false);
        if (g.aim) {
          this.clickHex(h, targets[0].q, targets[0].r);
          if (g.aim) this.finishHeroTurn(h);
          return;
        }
      }
    } else if (atkAct.type === 'self' || atkAct.type === 'buff') {
      this.execInstantAction(h, atkCardId, 'top', atkAct, false);
      return;
    }

    this.finishHeroTurn(h);
  }

  /* ── 몬스터 AI 턴 ── */
  runMonsterKind(kind) {
    const g = this.g;
    if (!g || g.ph !== 'turn') return;
    const card = g.monCards[kind];
    const proto = MONSTERS[kind];
    const list = g.monsters.filter((m) => m.hp > 0 && m.kind === kind);

    for (const m of list) {
      if (m.stun) {
        m.stun = false;
        this.addLog(`💫 ${m.name}은(는) 기절해 행동하지 못했다!`);
        continue;
      }
      if (card.shield) m.shield += card.shield;
      if (card.heal) {
        m.hp = Math.min(m.maxHp, m.hp + card.heal);
        this.addLog(`💚 ${m.name}: 자가 치유 +${card.heal} (HP ${m.hp}/${m.maxHp})`);
      }
      if (card.elem) g.elements[card.elem] = 2;

      // 보스 소환
      if (card.summon && g.monsters.filter((x) => x.hp > 0).length < 7) {
        const spot = hexNeighbors(m.q, m.r).find(([sq, sr]) => {
          const c = this.cellAt(sq, sr);
          return c && g.openRooms.has(c.room) && c.t !== 'obs' && !this.unitAt(sq, sr);
        });
        if (spot) {
          const spProto = MONSTERS[card.summon];
          g.monsters.push({
            id: `m${++g.monSeq}`, kind: card.summon, name: spProto.name, ic: spProto.ic,
            q: spot[0], r: spot[1], hp: spProto.hp, maxHp: spProto.hp,
            baseShield: spProto.shield, shield: 0, poison: false, stun: false, immobilize: false,
          });
          this.addLog(`${m.ic} ${m.name}: [${spProto.name}]을(를) 소환했다!!`);
        }
      }

      // 가장 가까운 비은신 영웅 탐색
      const targets = g.heroes.filter((h) => !h.exhausted && !h.invisible);
      if (!targets.length) continue;
      targets.sort((a, b) => hexDist(m.q, m.r, a.q, a.r) - hexDist(m.q, m.r, b.q, b.r));
      const foe = targets[0];
      const rng = card.range || proto.range || 1;

      // 이동 (사거리 밖이면 접근)
      if (card.move > 0 && !m.immobilize && hexDist(m.q, m.r, foe.q, foe.r) > rng) {
        const [nq, nr] = bfsNextStep(
          m.q, m.r, foe.q, foe.r, card.move,
          (q, r) => {
            const c = this.cellAt(q, r);
            if (!c || !g.openRooms.has(c.room) || c.t === 'obs' || (c.t === 'trap' && !c.used)) return false;
            const u = this.unitAt(q, r);
            return !u || u.kind === 'mon';
          },
          (q, r) => {
            const c = this.cellAt(q, r);
            return !!c && g.openRooms.has(c.room) && c.t !== 'obs' && !this.unitAt(q, r);
          },
        );
        m.q = nq; m.r = nr;
      }

      // 공격
      if (card.atk > 0 && hexDist(m.q, m.r, foe.q, foe.r) <= rng) {
        const base = card.atk + (foe.poison ? 1 : 0);
        const { raw, mod } = this.evalAttack(base, g.monMod, false);
        const dmg = Math.max(0, raw - foe.shield);
        foe.hp = Math.max(0, foe.hp - dmg);
        if (card.status === 'poison') foe.poison = true;
        if (card.status === 'immobilize') foe.immobilize = true;
        this.addLog(`${m.ic} ${m.name} → ${foe.name}: [${mod}] ${dmg} 피해 (HP ${foe.hp}/${foe.maxHp})`);
        if (foe.hp <= 0) this.exhaustHero(foe);
      }
    }

    if (this.checkDefeat()) return;
    this.broadcast({ ev: 'monAct' });
    g.stepTimer = setTimeout(() => { g.orderIdx += 1; this.beginSlot(); }, 520);
  }

  exhaustHero(h) {
    h.exhausted = true;
    h.hp = 0;
    this.addLog(`💀 ${h.name}이(가) 쓰러져 전투 불능이 되었다!`);
  }

  checkVictory() {
    const g = this.g;
    if (!g || (g.ph !== 'turn' && g.ph !== 'plan')) return false;
    const sc = g.scenario;
    let won = false;
    if (sc.goalKind === 'boss') {
      const bossSpawned = g.monsters.some((m) => m.boss);
      won = bossSpawned && g.monsters.every((m) => !m.boss || m.hp <= 0);
    } else {
      const allRooms = new Set(sc.spawns.map((s) => s.room));
      const allOpen = [...allRooms].every((r) => g.openRooms.has(r));
      won = allOpen && g.monsters.every((m) => m.hp <= 0);
    }
    if (!won) return false;

    this.clearTimers();
    for (const h of g.heroes) {
      h.gold += sc.rewardGold;
      h.xp += sc.rewardXp;
      h.level = 1 + Math.floor(h.xp / 35);
    }
    this.addLog(`🏆 ${sc.tag} 클리어!! 전원 +${sc.rewardGold}G · +${sc.rewardXp}XP!`);

    if (g.scenIdx >= SCENARIOS.length - 1) {
      g.ph = 'end';
      g.win = true;
      g.storyBanner = sc.outro;
      g.endsAt = Date.now() + 30_000;
      this.broadcast({ ev: 'end', note: '👑 전 5장 캠페인 완결!! 망각의 군주를 물리쳤습니다!' }, true);
      return true;
    }

    // 야영지 + 로드 스토리 이벤트 + 상점 단계
    g.ph = 'camp';
    g.storyBanner = sc.outro;
    const evPool = ROAD_EVENTS.filter((e) => !g.usedRoad.has(e.id));
    const rev = (evPool.length ? evPool : ROAD_EVENTS)[(Math.random() * (evPool.length || ROAD_EVENTS.length)) | 0];
    g.usedRoad.add(rev.id);
    g.roadEvent = { ...rev, resolved: null };
    this.broadcast({ ev: 'camp', note: `🎉 ${sc.tag} 클리어! 야영지에서 정비하고 다음 장으로 출정하세요.` }, true);
    return true;
  }

  checkDefeat() {
    const g = this.g;
    if (!g || (g.ph !== 'turn' && g.ph !== 'plan')) return false;
    if (g.heroes.some((h) => !h.exhausted)) return false;
    this.clearTimers();
    g.ph = 'end';
    g.win = false;
    g.storyBanner = '모든 원정대원이 탈진해 던전에서 후퇴했다… 야영지에서 재정비해 다시 도전할 수 있다.';
    this.addLog('💀 파티 전원 탈진! 시나리오 실패.');
    this.broadcast({ ev: 'end', note: '파티가 전원 탈진했습니다. 다시 도전해 보세요!' }, true);
    return true;
  }

  /* ── 스냅샷 & 통신 ── */
  snap(forId) {
    const g = this.g;
    if (!g) return { ph: 'idle' };
    const mine = !!forId && g.heroes.some((h) => h.id === forId && !h.ai);
    const curSlot = g.ph === 'turn' ? (g.order[g.orderIdx] || null) : null;

    const visibleCells = [];
    if (g.cells) {
      for (const c of g.cells.values()) {
        if (g.openRooms.has(c.room)) visibleCells.push(c);
      }
    }

    return {
      ph: g.ph,
      host: g.host,
      mine,
      win: g.win,
      scenIdx: g.scenIdx,
      scenario: g.scenario ? { id: g.scenario.id, tag: g.scenario.tag, title: g.scenario.title, goal: g.scenario.goal } : null,
      scenarios: SCENARIOS.map((s) => ({ id: s.id, tag: s.tag, title: s.title })),
      round: g.round,
      storyBanner: g.storyBanner || '',
      elements: g.elements || { fire: 0, ice: 0, bolt: 0, dark: 0 },
      cells: visibleCells,
      monsters: (g.monsters || []).filter((m) => m.hp > 0 && g.openRooms?.has(this.cellAt(m.q, m.r, g)?.room)),
      order: g.order || [],
      orderIdx: g.orderIdx || 0,
      curSlot,
      aim: curSlot?.kind === 'hero' && curSlot.id === forId ? g.aim : null,
      turnUsed: curSlot?.kind === 'hero' && curSlot.id === forId ? g.turnUsed : null,
      roadEvent: g.ph === 'camp' ? g.roadEvent : null,
      shop: SHOP_ITEMS,
      classes: CLASSES,
      endsAt: g.endsAt || 0,
      log: (g.log || []).slice(-16),
      heroes: g.heroes.map((h) => {
        const isMe = h.id === forId;
        const cls = CLASSES[h.cls];
        return {
          id: h.id, name: h.name, ai: !!h.ai, cls: h.cls, color: cls.color, ic: cls.ic,
          q: h.q, r: h.r, hp: h.hp, maxHp: h.maxHp, level: h.level || 1,
          gold: h.gold, xp: h.xp, exhausted: !!h.exhausted,
          shield: h.shield, invisible: h.invisible, strengthen: h.strengthen,
          poison: h.poison, stun: h.stun, immobilize: h.immobilize,
          items: h.items, usedItems: h.usedItems || [],
          planned: !!(h.longRest || (h.picked && h.picked.length === 2)),
          handCount: h.hand?.length || 0,
          discardCount: h.discard?.length || 0,
          burnedCount: h.burned?.length || 0,
          hand: isMe ? h.hand : undefined,
          discard: isMe ? h.discard : undefined,
          burned: isMe ? h.burned : undefined,
          picked: isMe || g.ph === 'turn' ? h.picked : undefined,
          longRest: h.longRest,
        };
      }),
    };
  }

  broadcast(extra = {}, toAllOffice = false) {
    const g = this.g;
    for (const [id, peer] of this.o.online) {
      if (!toAllOffice && (!g || !g.heroes.some((h) => h.id === id))) continue;
      this.o.send(peer.ws, { t: 'bg', ...this.snap(id), ...extra });
    }
  }

  state(ws, a) { return this.snap(a.id); }

  left(a) {
    const g = this.g;
    if (!g) return;
    const idx = g.heroes.findIndex((h) => h.id === a.id);
    if (idx < 0) return;
    if (g.ph === 'open') {
      g.heroes.splice(idx, 1);
      const humans = g.heroes.filter((h) => !h.ai);
      if (!humans.length) return this.endAll();
      if (g.host === a.id) g.host = humans[0].id;
      this.broadcast({ ev: 'left' }, true);
      return;
    }
    const h = g.heroes[idx];
    h.ai = true;
    h.name = `${h.name}(AI)`;
    const humans = g.heroes.filter((x) => !x.ai);
    if (!humans.length) return this.endAll();
    if (g.host === a.id) g.host = humans[0].id;
    this.addLog(`${h.name} 원정대원이 자리를 비워 AI 대리 진행으로 전환됐어요.`);
    if (g.ph === 'plan' && !h.picked && !h.longRest) {
      this.aiPickCards(h);
      if (this.allHeroesPlanned()) return this.startRoundTurns();
    }
    this.broadcast({ ev: 'aiTakeover' });
    if (g.ph === 'turn' && g.order[g.orderIdx]?.id === h.id) {
      g.stepTimer = setTimeout(() => this.runAiHeroTurn(h), 700);
    }
  }

  endAll(note = '') {
    if (!this.g) return;
    this.clearTimers();
    this.g = null;
    for (const peer of this.o.online.values()) {
      this.o.send(peer.ws, { t: 'bg', ph: 'idle', ...(note ? { note } : {}) });
    }
  }

  bg(ws, a, msg) {
    const k = typeof msg?.k === 'string' ? msg.k : '';

    if (k === 'open') {
      if (this.g && this.g.ph !== 'end') {
        if (this.g.ph === 'open' && !this.g.heroes.some((h) => h.id === a.id) && this.g.heroes.length < MAX_PLAYERS) {
          const usedCls = new Set(this.g.heroes.map((h) => h.cls));
          const cls = CLASS_IDS.find((c) => !usedCls.has(c)) || 'rogue';
          this.g.heroes.push({ id: a.id, name: a.name, ai: false, cls, gold: 20, xp: 0, items: [] });
          this.broadcast({ ev: 'join', by: a.name }, true);
        } else {
          this.o.send(ws, { t: 'bg', ...this.snap(a.id) });
        }
        return;
      }
      this.g = {
        ph: 'open',
        host: a.id,
        scenIdx: Math.max(0, Math.min(SCENARIOS.length - 1, (+msg.scen || 1) - 1)),
        scenario: null,
        round: 0,
        heroes: [{ id: a.id, name: a.name, ai: false, cls: 'guardian', gold: 20, xp: 0, items: [] }],
        monsters: [],
        cells: new Map(),
        openRooms: new Set([0]),
        order: [],
        orderIdx: 0,
        monCards: {},
        aim: null,
        turnUsed: null,
        elements: { fire: 0, ice: 0, bolt: 0, dark: 0 },
        usedRoad: new Set(),
        roadEvent: null,
        campBuffs: {},
        log: [],
        win: false,
        endsAt: Date.now() + OPEN_MS,
        timer: null,
        stepTimer: null,
      };
      this.g.timer = setTimeout(() => { if (this.g?.ph === 'open') this.endAll('원정대 모집 시간이 만료됐어요.'); }, OPEN_MS);
      this.broadcast({ ev: 'open', by: a.name }, true);
      return;
    }

    const g = this.g;
    if (!g) return this.o.send(ws, { t: 'bg', ph: 'idle' });

    if (k === 'join') {
      if (g.ph !== 'open') return this.o.send(ws, { t: 'bg', ...this.snap(a.id), note: '이미 던전 원정이 진행 중이에요.' });
      if (!g.heroes.some((h) => h.id === a.id) && g.heroes.length < MAX_PLAYERS) {
        const usedCls = new Set(g.heroes.map((h) => h.cls));
        const cls = CLASS_IDS.find((c) => !usedCls.has(c)) || 'rogue';
        g.heroes.push({ id: a.id, name: a.name, ai: false, cls, gold: 20, xp: 0, items: [] });
        this.broadcast({ ev: 'join', by: a.name }, true);
      } else {
        this.o.send(ws, { t: 'bg', ...this.snap(a.id) });
      }
      return;
    }

    if (k === 'cls') {
      if (g.ph !== 'open' || !CLASSES[msg.cls]) return;
      const h = g.heroes.find((x) => x.id === a.id);
      if (h) { h.cls = msg.cls; this.broadcast({ ev: 'cfg' }, true); }
      return;
    }

    if (k === 'scen') {
      if (g.ph !== 'open' || g.host !== a.id) return;
      g.scenIdx = Math.max(0, Math.min(SCENARIOS.length - 1, (+msg.scen || 1) - 1));
      this.broadcast({ ev: 'cfg' }, true);
      return;
    }

    if (k === 'addAi') {
      if (g.ph !== 'open' || g.host !== a.id || g.heroes.length >= MAX_PLAYERS) return;
      const usedCls = new Set(g.heroes.map((h) => h.cls));
      const cls = CLASS_IDS.find((c) => !usedCls.has(c)) || CLASS_IDS[g.heroes.length % CLASS_IDS.length];
      const nm = AI_NAMES.find((n) => !g.heroes.some((h) => h.name === `${n}(AI)`)) || `용병${g.heroes.length}`;
      g.heroes.push({ id: `ai_${Date.now()}_${g.heroes.length}`, name: `${nm}(AI)`, ai: true, cls, gold: 20, xp: 0, items: [] });
      this.broadcast({ ev: 'cfg' }, true);
      return;
    }

    if (k === 'remAi') {
      if (g.ph !== 'open' || g.host !== a.id) return;
      const idx = [...g.heroes].reverse().findIndex((h) => h.ai);
      if (idx >= 0) { g.heroes.splice(g.heroes.length - 1 - idx, 1); this.broadcast({ ev: 'cfg' }, true); }
      return;
    }

    if (k === 'start') {
      if (g.ph !== 'open' || g.host !== a.id || g.heroes.length < 1) return;
      this.loadScenario(g.scenIdx);
      return;
    }

    if (k === 'retry') {
      if (g.ph !== 'end' || g.host !== a.id) return;
      this.loadScenario(g.scenIdx);
      return;
    }

    if (k === 'leave') return this.left(a);

    const meHero = g.heroes.find((h) => h.id === a.id && !h.ai);
    if (!meHero) return;

    // 계획 단계: 카드 2장 선택 또는 긴 휴식
    if (g.ph === 'plan' && !meHero.exhausted) {
      if (k === 'pick' && Array.isArray(msg.cards) && msg.cards.length === 2) {
        const [c0, c1] = msg.cards;
        if (c0 !== c1 && meHero.hand.includes(c0) && meHero.hand.includes(c1)) {
          meHero.picked = [c0, c1];
          meHero.longRest = false;
          if (this.allHeroesPlanned()) this.startRoundTurns();
          else this.broadcast({ ev: 'picked' });
        }
      } else if (k === 'longRest' && meHero.discard.length >= 2) {
        meHero.picked = null;
        meHero.longRest = true;
        if (this.allHeroesPlanned()) this.startRoundTurns();
        else this.broadcast({ ev: 'picked' });
      }
      return;
    }

    // 내 턴 행동
    if (g.ph === 'turn' && g.turnUsed && g.order[g.orderIdx]?.kind === 'hero' && g.order[g.orderIdx].id === meHero.id) {
      if (k === 'prep') return this.prepHeroAction(meHero, msg.cardId, msg.half, !!msg.basic);
      if (k === 'cancelAim') { g.aim = null; return this.broadcast({ ev: 'aim' }); }
      if (k === 'hex') return this.clickHex(meHero, +msg.q, +msg.r);
      if (k === 'item') return this.useShopItem(meHero, msg.id);
      if (k === 'endTurn') return this.finishHeroTurn(meHero);
      return;
    }

    // 야영지: 로드 이벤트 선택 / 상점 장비 구매 / 다음 시나리오 출정
    if (g.ph === 'camp') {
      if (k === 'road' && g.roadEvent && !g.roadEvent.resolved && g.host === a.id) {
        const ch = g.roadEvent.choices.find((x) => x.id === msg.choice) || g.roadEvent.choices[0];
        const fx = ch.fx;
        for (const h of g.heroes) {
          if (fx.gold) h.gold = Math.max(0, h.gold + fx.gold);
          if (fx.xp) { h.xp += fx.xp; h.level = 1 + Math.floor(h.xp / 35); }
        }
        if (fx.startBuff) g.campBuffs.startBuff = fx.startBuff;
        if (fx.bonusHp) g.campBuffs.bonusHp = (g.campBuffs.bonusHp || 0) + fx.bonusHp;
        if (fx.startElems) g.campBuffs.startElems = true;
        g.roadEvent.resolved = fx.msg;
        this.addLog(`🏕️ 로드 이벤트 [${g.roadEvent.title}]: ${fx.msg}`);
        this.broadcast({ ev: 'road' });
      } else if (k === 'shop') {
        const item = SHOP_ITEMS.find((x) => x.id === msg.id);
        if (item && !meHero.items.includes(item.id) && meHero.gold >= item.cost) {
          meHero.gold -= item.cost;
          meHero.items.push(item.id);
          this.addLog(`🛒 ${meHero.name}: [${item.name}] 구매! (-${item.cost}G)`);
          this.broadcast({ ev: 'shop' });
        }
      } else if (k === 'nextScen' && g.host === a.id) {
        this.loadScenario(g.scenIdx + 1);
      }
    }
  }
}
