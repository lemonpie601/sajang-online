// 근무일지: 오늘의 기록을 보고 한마디를 적는다. 그림으로 만들고 올리는 것은 원래 있던 근무일지 창(ui.dayLog)이 한다
import { dayLog, h, logSheet } from '../ui.js';
import { icon } from '../icons.js';
import * as daily from '../daily.js';

export default function log({ G }) {
  const memo = h('input', { maxLength: 40, value: daily.today().memo, placeholder: '오늘 하루 한 줄', autocomplete: 'off', oninput: () => daily.setMemo(memo.value) });
  return { el: h('div', { className: 'ptLog' }, logSheet(daily.forCard()), h('label', { className: 'field' }, '한마디', memo), h('button', { type: 'button', className: 'main', onclick: () => dayLog(G) }, icon('image'), '그림으로 만들기'), h('p', { className: 'note', textContent: '근무일지는 이 브라우저에만 저장되고 날짜가 바뀌면 새로 시작해요.' })) };
}
