// 사내 방송과 시간대별 조명. 한국 시각만으로 정해져서 모두가 같은 순간에 같은 방송을 듣는다.
// 문장을 바꾸거나 시간을 더하려면 아래 표만 고치면 된다.
import { kst } from './time.js';
import { NOTICES } from './notices.js';
// 시작 시, 이름, 전등 세기, 실내 빛 색, 실내 빛 세기
export const PERIODS = [
  [0, '심야', 0.62, '#dfe6f5', 0.9], [6, '이른 아침', 0.8, '#ffeedd', 0.95], [8, '출근 시간', 1, '#fffaf2', 1], [9, '오전 업무', 1, '#fffaf2', 1], [12, '점심시간', 0.66, '#ffe9c9', 0.92],
  [13, '오후 업무', 1, '#fffaf2', 1], [18, '퇴근 시간', 0.8, '#ffdfba', 0.92], [19, '야근', 0.72, '#ffe4c4', 0.95], [22, '심야 근무', 0.62, '#dfe6f5', 0.9],
];
export const BROADCASTS = {
  '08:30': '좋은 아침입니다. 출근하시는 사원 여러분은 정문에서 사원증을 찍어 주십시오.',
  '09:00': '아홉 시입니다. 오늘도 정상적으로 운영합니다.',
  '11:50': '점심시간 10분 전입니다. 하던 결재는 도장까지 찍고 일어나 주십시오.',
  '12:00': '점심시간입니다. 사무실 조명을 낮춥니다. 1층 사내 카페와 편의점을 이용해 주십시오.',
  '13:00': '오후 업무를 시작합니다. 조명을 다시 올립니다.',
  '15:00': '오후 세 시입니다. 잠시 일어나 옥상에서 바람을 쐬어도 좋습니다.',
  '17:50': '퇴근 10분 전입니다. 자리를 정리하고 화분에 물을 주십시오.',
  '18:00': '퇴근 시간입니다. 오늘 하루도 수고하셨습니다. 근무일지를 챙겨 가십시오.',
  '19:00': '야근 시간입니다. 남아 계신 사원은 2층 탕비실의 믹스커피를 드셔도 됩니다.',
  '21:00': '밤 아홉 시입니다. 아직 계신 분은 너무 무리하지 마십시오.',
  '22:00': '심야 근무로 전환합니다. 복도 조명을 낮춥니다. 빈방의 불은 꺼 주십시오.',
  '00:00': '자정입니다. 날짜가 바뀌었습니다. 새 업무가 게시되었습니다.',
};
export const period = (ms) => { const { h } = kst(ms); let i = PERIODS.length - 1; while (PERIODS[i][0] > h) i--; const [from, name, k, color, hemi] = PERIODS[i]; return { from, name, k, color, hemi, work: /업무|출근/.test(name) }; };
// 매시 30분에는 게시판 소식을 차례로 읽어 준다
export function broadcast(ms = Date.now()) { const k = kst(ms); if (BROADCASTS[k.hm] && !(k.hm === '00:00' && k.md === '01-01')) return { key: k.date + k.hm, text: BROADCASTS[k.hm], at: k.hm }; if (k.m === 30 && k.h >= 10 && k.h <= 21) { const n = NOTICES[k.h % NOTICES.length]; return { key: k.date + k.hm, text: `게시판 소식입니다. ${n.text}`, at: k.hm }; } return null; }
