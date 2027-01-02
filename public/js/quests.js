// 퀘스트 대규모 확장: 일일 업무 보상 + 주간 미션 + 사내 심부름(수주형) + 업적·칭호 + 포인트 복지 이펙트
import { kst } from './time.js';
import { store } from './net.js';
import { status as jobStatus } from './jobs.js';

const s = (k, t, n = 1) => ({ k, t, n });

// KST 기준 월요일 시작 주차 키 (YYYY-Wxx)
export function weekKey(now = Date.now()) {
  const d = new Date(now + 9 * 3600_000);
  const day = (d.getUTCDay() + 6) % 7; // 월=0 .. 일=6
  d.setUTCDate(d.getUTCDate() - day);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export const WEEKLY_QUESTS = [
  { id: 'w_rooms', name: '사옥 구석구석 탐방', desc: '서로 다른 방이나 층을 5번 방문하기', pts: 100, step: s('room:*', '사옥 구역 방문', 5) },
  { id: 'w_feed', name: '사옥피드 소통왕', desc: '사옥피드에 글이나 사진 2회 올리기', pts: 120, step: s('feed', '사옥피드 올리기', 2) },
  { id: 'w_like', name: '따뜻한 좋아요', desc: '사옥피드에서 하트 5번 누르기', pts: 80, step: s('feed:like', '사옥피드 하트', 5) },
  { id: 'w_npc', name: '간부님 순회 인사', desc: '사옥 간부에게 4번 말 걸기', pts: 90, step: s('npc', '간부 대화', 4) },
  { id: 'w_play', name: '사내 놀거리 마스터', desc: '캐치마인드·라이어·마피아·숨바꼭질 등 미니게임 2회 참여', pts: 140, step: s('play:*', '미니게임 참여', 2) },
  { id: 'w_errand', name: '만능 심부름꾼', desc: '사내 심부름 2건 완료하기', pts: 130, step: s('errand:done', '심부름 완료', 2) },
];

export const ERRANDS = [
  { id: 'e_coffee', tag: '배달', name: '전략기획실 커피 배달', pts: 70, steps: [s('item:americano', '1층 카페에서 아메리카노 챙기기'), s('drop:strategy:americano', '2층 전략기획실에 내려놓기')] },
  { id: 'e_snack', tag: '배달', name: '회의실 간식 세팅', pts: 70, steps: [s('item:bread', '1층 편의점에서 크림빵 챙기기'), s('drop:meetA:bread', '2층 회의실 A에 내려놓기')] },
  { id: 'e_doc', tag: '서류', name: '긴급 결재 서류 인계', pts: 75, steps: [s('item:doc', '결재 서류 들기'), s('drop:archive:doc', '3층 문서 보관실에 놓기')] },
  { id: 'e_latte', tag: '의전', name: '간부님 라테 챙기기', pts: 65, steps: [s('item:latte', '1층 카페에서 카페라테 받기'), s('npc:*:latte', '간부에게 라테 건네기')] },
  { id: 'e_book', tag: '정리', name: '도서실 책 반납', pts: 60, steps: [s('item:book', '책 챙기기'), s('drop:library:book', '1층 도서실 탁자에 놓기')] },
  { id: 'e_roofpic', tag: '홍보', name: '옥상 인증샷 피드 올리기', pts: 80, steps: [s('photo:roof', '옥상에서 사진 찍기'), s('feed:photo', '사옥피드에 사진 올리기')] },
  { id: 'e_board', tag: '기획', name: '화이트보드 아이디어 스케치', pts: 55, steps: [s('draw', '화이트보드에 그림 그리기')] },
  { id: 'e_patrol', tag: '순찰', name: '전 층 시설 순찰', pts: 90, steps: [s('room:lounge', '1층 휴게실 살피기'), s('room:meetB', '2층 회의실 B 살피기'), s('room:roof', '옥상 살피기')] },
  { id: 'e_lights', tag: '시설', name: '사옥 절전 점검', pts: 55, steps: [s('light', '방 전등 스위치 눌러 보기', 3)] },
  { id: 'e_plants', tag: '환경', name: '사옥 화분 물 주기', pts: 55, steps: [s('plant', '화분에 물 주기', 3)] },
];

export const ACHIEVEMENTS = [
  { id: 'a_first_feed', name: '첫 사옥피드', desc: '사옥피드에 첫 글이나 사진 올리기', pts: 80, title: '사옥 인플루언서', step: s('feed', '피드 올리기', 1) },
  { id: 'a_photo5', name: '사옥 포토그래퍼', desc: '사내폰 카메라로 사진 5장 찍기', pts: 100, title: '사옥 사진작가', step: s('photo', '사진 찍기', 5) },
  { id: 'a_errand5', name: '프로 심부름꾼', desc: '사내 심부름 5건 완료', pts: 150, title: '만능 해결사', step: s('errand:done', '심부름 완료', 5) },
  { id: 'a_cm_win', name: '피카소의 후예', desc: '릴레이 캐치마인드에서 정답 맞히기 또는 출제 성공', pts: 120, title: '사옥 화백', step: s('play:cm_ok', '캐치마인드 성공', 1) },
  { id: 'a_liar_win', name: '진실의 눈', desc: '사옥 라이어 게임 또는 마피아에서 승리', pts: 150, title: '사옥 명탐정', step: s('play:party_win', '추리 게임 승리', 1) },
  { id: 'a_horror', name: '04:04의 목격자', desc: '공포 방탈출 챕터를 1개 이상 돌파하거나 동료 구조', pts: 180, title: '04:04의 목격자', step: s('horror:step', '공포 돌파/구조', 1) },
  { id: 'a_lore6', name: '도시전설 추적자', desc: '사옥 도시전설 도감 6종 수집', pts: 160, title: '괴담 추적자', step: s('lore:found', '도시전설 발견', 6) },
  { id: 'a_lore12', name: '사옥의 비밀을 아는 자', desc: '사옥 도시전설 도감 12종 모두 수집', pts: 350, title: '괴담 수집가', step: s('lore:found', '도시전설 발견', 12) },
  { id: 'a_social', name: '사옥 마당발', desc: '다른 사원과 명함·건배·하이파이브 3회', pts: 110, title: '사옥 사교왕', step: s('social:*', '사교 활동', 3) },
  { id: 'a_rich', name: '포인트 부자', desc: '누적 SC 포인트 500P 달성', pts: 120, title: '모범 사원', step: s('pts:500', '누적 500P', 1) },
];

export const PERKS = [
  { id: 'p_star', name: '황금 별빛 폭발', desc: '내 캐릭터 주변에 황금 별 이펙트 발사', cost: 40, glyph: '★', n: 18, sfx: 'success' },
  { id: 'p_heart', name: '하트 샤워', desc: '내 주변에 분홍 하트 이펙트 가득 띄우기', cost: 40, glyph: '♥', n: 18, sfx: 'stamp' },
  { id: 'p_party', name: '축하 콘페티', desc: '사옥에서 신나는 축하 이펙트 터뜨리기', cost: 60, glyph: '✦', n: 24, sfx: 'success' },
  { id: 'p_coffee', name: 'VIP 커피 타임', desc: '아메리카노 한 잔을 즉시 손에 받기', cost: 50, item: 'americano', sfx: 'pour' },
  { id: 'p_cake', name: 'VIP 조각 케이크', desc: '달콤한 조각 케이크를 즉시 손에 받기', cost: 50, item: 'cake', sfx: 'put_down' },
  { id: 'p_spark', name: '스파클러 불꽃', desc: '반짝이는 스파클러를 즉시 손에 들기', cost: 60, item: 'sparkler', sfx: 'stamp' },
];

function matchKey(want, got) {
  if (want === got) return true;
  if (!want.includes('*')) return false;
  const re = new RegExp(`^${want.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^:]+')}$`);
  return re.test(got);
}

export function createQuests(G) {
  let data = null;

  function load() {
    const wk = weekKey();
    const today = kst().date;
    if (data && data.wk === wk && data.day === today) return data;
    const saved = store.get().qst || {};
    const sameWeek = saved.wk === wk;
    const sameDay = saved.day === today;
    data = {
      pts: Number(saved.pts) || 0,
      totalPts: Number(saved.totalPts) || 0,
      title: typeof saved.title === 'string' ? saved.title : '',
      titles: Array.isArray(saved.titles) ? [...new Set(saved.titles)] : [],
      wk,
      day: today,
      dailyClaimed: sameDay && Array.isArray(saved.dailyClaimed) ? [...saved.dailyClaimed] : [],
      weeklyProg: sameWeek && saved.weeklyProg ? { ...saved.weeklyProg } : {},
      weeklyClaimed: sameWeek && Array.isArray(saved.weeklyClaimed) ? [...saved.weeklyClaimed] : [],
      errand: saved.errand || null, // { id, prog: [0, ...] }
      errandsDone: Number(saved.errandsDone) || 0,
      achProg: saved.achProg ? { ...saved.achProg } : {},
      achClaimed: Array.isArray(saved.achClaimed) ? [...saved.achClaimed] : [],
      lore: Array.isArray(saved.lore) ? [...new Set(saved.lore)] : [],
    };
    save();
    return data;
  }

  function save() {
    if (!data) return;
    store.set({ qst: data });
    tell();
    updateBadge();
  }

  const tell = () => {
    G.phone?.tell('quest', data);
    G.pc?.tell('quest', data);
  };

  function addPoints(n, quiet = false) {
    const d = load();
    if (n <= 0) return;
    d.pts += n;
    d.totalPts += n;
    if (d.totalPts >= 500 && !d.achProg.a_rich) {
      d.achProg.a_rich = 1;
    }
    save();
    if (!quiet) G.sfx?.('stamp');
  }

  function claimableCount() {
    const d = load();
    let c = 0;
    for (const q of WEEKLY_QUESTS) {
      if ((d.weeklyProg[q.id] || 0) >= q.step.n && !d.weeklyClaimed.includes(q.id)) c++;
    }
    for (const a of ACHIEVEMENTS) {
      if ((d.achProg[a.id] || 0) >= a.step.n && !d.achClaimed.includes(a.id)) c++;
    }
    // 일일 업무 완료 보상 확인
    const dailyJobs = G.dailyJobs?.() || [];
    const prog = G.dailyProg?.() || {};
    let doneAll = dailyJobs.length > 0;
    for (const j of dailyJobs) {
      const done = jobStatus(j, prog).done;
      if (!done) doneAll = false;
      if (done && !d.dailyClaimed.includes(j.id)) c++;
    }
    if (doneAll && !d.dailyClaimed.includes('__all__')) c++;
    return c;
  }

  function updateBadge() {
    const n = claimableCount();
    G.phone?.count('quest', n);
    G.pc?.count('quest', n);
  }

  function fire(rawKey) {
    if (!G.me?.prof) return;
    const d = load();
    // 상위 카테고리 자동 매핑
    const keys = [rawKey];
    if (rawKey === 'card' || rawKey === 'give' || rawKey === 'toast' || rawKey === 'five') keys.push(`social:${rawKey}`);
    if (rawKey.startsWith('photo:')) keys.push('photo');

    let changed = false;

    for (const k of keys) {
      // 1) 주간 미션
      for (const q of WEEKLY_QUESTS) {
        const cur = d.weeklyProg[q.id] || 0;
        if (cur >= q.step.n) continue;
        if (matchKey(q.step.k, k)) {
          d.weeklyProg[q.id] = cur + 1;
          changed = true;
          if (cur + 1 >= q.step.n) {
            G.hud?.toast?.(`주간 미션 달성! 「${q.name}」 (+${q.pts}P 수령 가능)`, 4200);
          }
        }
      }

      // 2) 업적
      for (const a of ACHIEVEMENTS) {
        const cur = d.achProg[a.id] || 0;
        if (cur >= a.step.n) continue;
        if (matchKey(a.step.k, k)) {
          d.achProg[a.id] = cur + 1;
          changed = true;
          if (cur + 1 >= a.step.n) {
            G.hud?.toast?.(`🏆 업적 달성! 「${a.name}」 칭호 해금 가능!`, 4600);
          }
        }
      }

      // 3) 진행 중인 사내 심부름
      if (d.errand) {
        const def = ERRANDS.find((e) => e.id === d.errand.id);
        if (def) {
          const idx = def.steps.findIndex((st, i) => (d.errand.prog[i] || 0) < st.n);
          if (idx >= 0 && matchKey(def.steps[idx].k, k)) {
            d.errand.prog[idx] = (d.errand.prog[idx] || 0) + 1;
            changed = true;
            const allDone = def.steps.every((st, i) => (d.errand.prog[i] || 0) >= st.n);
            if (allDone) {
              d.errand = null;
              d.errandsDone += 1;
              d.pts += def.pts;
              d.totalPts += def.pts;
              if (d.totalPts >= 500) d.achProg.a_rich = 1;
              G.sfx?.('success');
              G.hud?.toast?.(`✅ 심부름 완료! 「${def.name}」 +${def.pts}P 획득`, 4600);
              const me = G.me;
              if (me?.pos) G.marks?.burst?.(me.pos.x, me.pos.y + 1.4, me.pos.z, '★', 10);
              save();
              fire('errand:done');
              return;
            } else if (d.errand.prog[idx] >= def.steps[idx].n && def.steps[idx + 1]) {
              G.sfx?.('pen');
              G.hud?.toast?.(`심부름 다음 단계: ${def.steps[idx + 1].t}`, 3800);
            }
          }
        }
      }
    }

    if (changed) save();
  }

  function startErrand(id) {
    const def = ERRANDS.find((e) => e.id === id);
    if (!def) return false;
    const d = load();
    d.errand = { id: def.id, prog: def.steps.map(() => 0) };
    save();
    G.hud?.toast?.(`📋 심부름 수주: ${def.name} — ${def.steps[0].t}`, 4200);
    return true;
  }

  function cancelErrand() {
    const d = load();
    if (!d.errand) return;
    d.errand = null;
    save();
  }

  function claimDaily(jobId) {
    const d = load();
    if (d.dailyClaimed.includes(jobId)) return false;
    const dailyJobs = G.dailyJobs?.() || [];
    const prog = G.dailyProg?.() || {};
    if (jobId === '__all__') {
      if (!dailyJobs.length || !dailyJobs.every((j) => jobStatus(j, prog).done)) return false;
      d.dailyClaimed.push('__all__');
      addPoints(100);
      G.hud?.toast?.('일일 업무 올클리어 보너스 +100P 수령!', 3600);
      return true;
    }
    const job = dailyJobs.find((j) => j.id === jobId);
    if (!job || !jobStatus(job, prog).done) return false;
    d.dailyClaimed.push(jobId);
    addPoints(35);
    G.hud?.toast?.(`「${job.name}」 완료 보상 +35P 수령!`, 3200);
    return true;
  }

  function claimWeekly(id) {
    const d = load();
    const q = WEEKLY_QUESTS.find((x) => x.id === id);
    if (!q || d.weeklyClaimed.includes(id) || (d.weeklyProg[id] || 0) < q.step.n) return false;
    d.weeklyClaimed.push(id);
    addPoints(q.pts);
    G.hud?.toast?.(`주간 미션 「${q.name}」 +${q.pts}P 수령!`, 3600);
    return true;
  }

  function claimAch(id) {
    const d = load();
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (!a || d.achClaimed.includes(id) || (d.achProg[id] || 0) < a.step.n) return false;
    d.achClaimed.push(id);
    if (a.title && !d.titles.includes(a.title)) d.titles.push(a.title);
    if (!d.title && a.title) d.title = a.title;
    addPoints(a.pts);
    G.hud?.toast?.(`🏆 업적 보상 +${a.pts}P & 칭호 「${a.title}」 획득!`, 4200);
    return true;
  }

  function equipTitle(title) {
    const d = load();
    if (title && !d.titles.includes(title)) return false;
    d.title = title || '';
    save();
    return true;
  }

  function buyPerk(id) {
    const d = load();
    const p = PERKS.find((x) => x.id === id);
    if (!p) return { error: '없는 복지 항목이에요.' };
    if (d.pts < p.cost) return { error: `포인트가 부족해요. (${p.cost}P 필요)` };
    d.pts -= p.cost;
    save();
    if (p.sfx) G.sfx?.(p.sfx);
    if (p.glyph && G.me?.pos) {
      G.marks?.burst?.(G.me.pos.x, G.me.pos.y + 1.45, G.me.pos.z, p.glyph, p.n || 16);
    }
    if (p.item) {
      G.hold?.(p.item);
    }
    G.hud?.toast?.(`🎁 「${p.name}」 사용! (-${p.cost}P)`, 3400);
    return { ok: true };
  }

  function recordLore(loreId) {
    const d = load();
    if (d.lore.includes(loreId)) return false;
    d.lore.push(loreId);
    save();
    fire('lore:found');
    return true;
  }

  return {
    get state() { return load(); },
    get title() { return load().title; },
    get lore() { return load().lore; },
    fire,
    startErrand,
    cancelErrand,
    claimDaily,
    claimWeekly,
    claimAch,
    equipTitle,
    buyPerk,
    grantPoints: addPoints,
    recordLore,
    refresh: updateBadge,
    reset() { data = null; updateBadge(); },
  };
}
