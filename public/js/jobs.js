// 오늘의 업무. 부서 업무 둘, 누구나 하는 일 하나, 온라인이면 함께하는 일 하나가 날짜마다 정해진다.
// steps: [사건, 할 일 문구, 횟수]. 사건 이름은 game.js 의 fired() 로 들어온다.
import { hash } from './shared.js';
const s = (k, t, n = 1) => ({ k, t, n });
export const JOBS = {
  strategy: [
    ['결재 서류 배달', s('item:doc', '2층 전략기획실에서 결재 서류 들기'), s('drop:archive:doc', '3층 문서 보관실에 내려놓기')],
    ['회의 준비', s('item:water', '생수 챙기기'), s('drop:meetA:water', '2층 회의실 A 탁자에 놓기')],
    ['윗선 결재 받기', s('item:doc', '결재 서류 들기'), s('npc:*:doc', '간부에게 서류 건네기')],
  ],
  special: [
    ['현장 나갈 준비', s('item:umbrella', '1층에서 우산 챙기기'), s('drop:special:umbrella', '3층 특수사업부에 가져다 두기')],
    ['층별 순찰', s('room:library', '1층 도서실 살피기'), s('room:meetB', '2층 회의실 B 살피기'), s('room:roof', '옥상 살피기')],
    ['보고서 인계', s('item:doc', '특수사업부 책상 서랍에서 서류 꺼내기'), s('drop:records:doc', '3층 기록관리실에 내려놓기')],
  ],
  records: [
    ['대출 도서 회수', s('item:book', '1층 도서실이나 휴게실에서 책 들기'), s('drop:reading:book', '3층 자료 열람실에 돌려놓기')],
    ['오늘의 기록', s('note', '3층 문서 보관실에 기록 남기기')],
    ['보관 상자 정리', s('item:box', '문서 보관실에서 상자 들기'), s('drop:records:box', '기록관리실로 옮기기')],
  ],
  creative: [
    ['시안 그리기', s('draw', '2층 화이트보드에 그리기')],
    ['홍보 사진 촬영', s('photo:roof', '옥상에서 사진 찍기')],
    ['커피 심부름', s('item:americano', '1층 카페에서 아메리카노 받기'), s('drop:creative:americano', '크리에이티브팀 책상에 놓기')],
    ['회의용 간식', s('item:bread', '크림빵 챙기기'), s('drop:meetB:bread', '2층 회의실 B에 놓기')],
  ],
  facility: [
    ['화분 물 주기', s('plant', '화분에 물 주기', 3)], ['소등 점검', s('light', '방 전등 스위치 눌러 보기', 2)], ['분리수거', s('trash', '쓰레기통에 버리기', 2)],
    ['비품 나르기', s('item:box', '1층 시설관리실에서 상자 들기'), s('drop:copier:box', '2층 복사실에 옮기기')],
  ],
  trainee: [
    ['안내데스크 인사', s('npc', '1층 간부에게 인사하기')], ['로비 견학', s('room:lounge', '휴게실 둘러보기'), s('room:library', '도서실 둘러보기')],
    ['책 정리', s('item:book', '책 들기'), s('drop:library:book', '도서실 탁자에 놓기')], ['목 축이기', s('drink', '마실 것 한 모금 마시기')],
  ],
  all: [
    ['간부에게 얼굴도장', s('npc', '간부에게 말 걸기', 2)], ['충분한 휴식', s('sit', '아무 의자에나 앉기'), s('drink', '앉거나 서서 한 모금 마시기')], ['간식 시간', s('food', '사내에서 간식 먹기')],
    ['층간 운동', s('stairs', '계단으로 층 옮기기', 2)], ['간부 커피', s('item:latte', '카페라테 받기'), s('npc:*:latte', '간부에게 건네기')], ['옥상 바람 쐬기', s('room:roof', '옥상에 올라가기'), s('sit', '벤치에 앉기')],
    ['사옥피드 인증', s('feed', '사옥피드에 글이나 사진 올리기')], ['동료 응원하기', s('feed:like', '사옥피드 하트 2번 누르기', 2)], ['사내 심부름 해결', s('errand:done', '퀘스트 앱에서 심부름 1건 완료하기')],
  ],
  team: [['인사 나누기', s('card', '다른 사원에게 명함 건네기')], ['수고했어요', s('give', '다른 사원에게 물건 건네기')], ['건배', s('toast', '다른 사원과 건배하기')], ['하이파이브', s('five', '다른 사원과 하이파이브하기')], ['함께 미니게임', s('play:*', '놀거리에서 미니게임 1판 참여하기')]],
};
export function daysJobs(p, solo, now = Date.now()) {
  const n = Math.floor((now + 9 * 3600e3) / 864e5), dept = p.rank === 'trainee' ? 'trainee' : JOBS[p.dept] ? p.dept : 'creative', out = [], pick = (g, c, salt) => { const l = JOBS[g]; for (let i = 0, got = 0; got < c && i < 60; i++) { const j = hash(n * 31 + salt + i * 7) % l.length, id = `${g}${j}`; if (!out.some((o) => o.id === id)) { out.push({ id, name: l[j][0], steps: l[j].slice(1), team: g === 'team' }); got++; } } };
  pick(dept, 2, 1); if (dept !== 'trainee') pick('all', 1, 5); if (!solo) pick('team', 1, 9); return out;
}
// 사건 하나로 진행을 올린다. prog = {업무id: [단계별 횟수]}. 돌려주는 값: 이번에 끝난 업무와 넘어간 단계
export function advance(jobs, prog, k) {
  const out = []; for (const j of jobs) { const p = (prog[j.id] ||= j.steps.map(() => 0)), i = p.findIndex((v, q) => v < j.steps[q].n); if (i < 0) continue; const want = j.steps[i].k, star = want.includes('*') && new RegExp(`^${want.replace('*', '[^:]+')}$`).test(k); if (want !== k && !star) continue; p[i]++; out.push({ job: j, step: i, done: p.every((v, q) => v >= j.steps[q].n), last: p[i] >= j.steps[i].n }); } return out;
}
export const status = (j, prog) => { const p = prog[j.id] || [], i = j.steps.findIndex((st, q) => (p[q] || 0) < st.n); if (i < 0) return { done: true, text: j.name }; const st = j.steps[i]; return { done: false, text: `${j.name}: ${st.t}${st.n > 1 ? ` ${p[i] || 0}/${st.n}` : ''}` }; };
