// 말하기 범위: 입력칸 옆 단추로 주변, 같은 층, 전체를 고른다. 마지막에 고른 범위는 기기에 남는다. 듣는 사람은 서버가 고른다
import { ALL_GAP, RANGES } from './shared.js';
import { h, toast } from './ui.js';
import { icon } from './icons.js';
const KEYS = Object.keys(RANGES), HINT = { near: '6미터 안에 있는 사원만 들어요', floor: '지금 있는 층에 다 들려요', all: `사옥 전체에 들려요. ${ALL_GAP / 1000}초에 한 번` };
export const isRange = (r) => KEYS.includes(r);
// 줄 앞에 붙는 표시. 색이 아니라 그림과 글자로 구분한다
export const rangeTag = (r) => h('span', { className: `rTag r-${r}` }, icon(r), RANGES[r]);

export function createRange({ G, msg, pop, tapOn, isTouch }) {
  const btn = document.querySelector('#rangeBtn'), box = document.querySelector('#ranges'); let cur = isRange(G.settings?.range) ? G.settings.range : 'floor', last = -Infinity, back = false, told = 0;
  const picks = KEYS.map((k) => h('button', { type: 'button', 'data-r': k, 'aria-pressed': 'false' }, icon(k), h('span', {}, h('b', { textContent: RANGES[k] }), h('small', { textContent: HINT[k] })), icon('check')));
  box.append(...picks, h('p', { className: 'keyHint', 'aria-hidden': 'true' }, h('kbd', { textContent: '↑' }), h('kbd', { textContent: '↓' }), '로도 바뀌어요'));
  const menu = pop(btn, box);
  // 쓰는 동안 단추에는 그림만 남으므로 빈 칸의 안내 글과 도움말이 범위를 알려 준다
  const hint = () => { msg.placeholder = document.activeElement === msg ? `${RANGES[cur]}에 말하기` : '말하기'; };
  function draw() { hint(); btn.dataset.r = cur; btn.title = `말할 범위: ${RANGES[cur]}`; btn.replaceChildren(icon(cur), h('span', { textContent: RANGES[cur] }), icon('open')); btn.setAttribute('aria-label', `말할 범위: ${RANGES[cur]}. 바꾸기`); msg.setAttribute('aria-label', `${RANGES[cur]}에 말하기`); for (const b of picks) b.setAttribute('aria-pressed', String(b.dataset.r === cur)); }
  function set(r) { if (!isRange(r)) return; if (r !== cur) { cur = r; clearTimeout(told); btn.classList.add('told'); told = setTimeout(() => btn.classList.remove('told'), 1500); G.setSetting?.('range', r); } draw(); }
  // 쓰던 글과 화면 자판을 놓지 않게 초점을 옮기지 않는다
  btn.addEventListener('pointerdown', () => { back = document.activeElement === msg; }); for (const e of [btn, box]) e.addEventListener('mousedown', (v) => v.preventDefault());
  tapOn(box, 'button', (b, real) => { set(b.dataset.r); menu.set(false); if (back || !isTouch() || !real) msg.focus(); });
  for (const t of ['focus', 'blur']) msg.addEventListener(t, hint);
  // 쓰는 동안 위아래 글쇠로 바꾼다
  msg.addEventListener('keydown', (e) => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!d || e.isComposing || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return; e.preventDefault(); set(KEYS[(KEYS.indexOf(cur) + d + KEYS.length) % KEYS.length]); });
  draw();
  return {
    get value() { return cur; }, set,
    // 지금 보내도 되나. 전체는 잇따라 보내지 못한다. 못 보내면 쓴 글을 그대로 둔다
    ready() { if (cur !== 'all' || G.net?.solo) return true; const left = ALL_GAP - (performance.now() - last); if (left > 0) { toast(`전체 말하기는 ${ALL_GAP / 1000}초에 한 번이에요. ${Math.ceil(left / 1000)}초 뒤에 보내 주세요.`, 2600); return false; } last = performance.now(); return true; },
  };
}
