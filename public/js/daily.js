// 오늘의 근무 기록과 명함첩. 이 브라우저에 저장하고, 아이디가 있는 사원의 것은 records.js 가 로그인한 다른 기기와 맞춘다
import { kst } from './time.js';
import { DUTY } from './npc.js';
import { store } from './net.js';
import { cardsChanged } from './records.js';
let log = null;
export function today() {
  const k = kst(); if (log?.date === k.date) return log;
  const s = store.get().log, base = { date: k.date, in: k.hm, minutes: 0, rooms: [], cards: 0, chats: 0, items: [], jobs: [], prog: {}, met: [], given: 0, out: '', memo: '' }; log = s?.date === k.date ? { ...base, ...s } : base; save(); return log;
}
const save = () => store.set({ log });
export const forget = () => { log = null; }; // 사원증을 바꾸면 그 사원의 기록을 다시 읽는다
export const bump = (k, n = 1) => { today()[k] += n; save(); };
export const addTo = (k, v) => { const l = today(); if (!l[k].includes(v)) { l[k].push(v); save(); } };
// 출근은 정문에서 처음 찍은 시각, 퇴근은 마지막에 찍은 시각
export const clockIn = () => { const l = today(), first = !l.clocked; if (first) { l.clocked = true; l.in = kst().hm; } l.out = ''; save(); return first; };
export const clockOut = () => { today().out = kst().hm; save(); };
export const touch = () => save();
export const setMemo = (m) => { today().memo = m; save(); };
export const forCard = () => { const l = today(); return { ...l, rooms: l.rooms.slice(-6), duty: DUTY[kst().day] }; };
export const cards = () => store.get().cards || [];
export function keepCard(p) { const l = cards().filter((c) => c.id !== p.id), isNew = l.length === cards().length; l.unshift({ id: p.id, name: p.name, handle: p.handle, dept: p.dept, gen: p.gen, motto: p.motto, look: p.look, sp: p.sp, no: p.no, at: kst().date }); store.set({ cards: l.slice(0, 300) }); if (isNew) bump('cards'); cardsChanged(); return isNew; }
export const dropCard = (id) => { store.set({ cards: cards().filter((c) => c.id !== id) }); cardsChanged(); };
