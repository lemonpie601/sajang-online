// 문이나 게이트에서 사원증을 찍는 연출. 등록한 사원증 그림이 있으면 그대로 보여 준다.
import { DEPTS } from './shared.js';
import { LOGO } from './config.js';
let t = 0;
export const paperUrl = (p, k) => (p?.sp?.[k] ? p.src?.[k] || `/api/sprite/${p.id}/${k}?v=${p.sp[k]}` : null);
export function showCard(p, text = '출입이 확인되었습니다') {
  const el = document.querySelector('#cardtap'); if (!el || !p) return; const url = paperUrl(p, 'card'), box = document.createElement('div'); box.className = 'ct-card'; if (url) { const i = new Image(); i.alt = '내 사원증'; i.src = url; box.append(i); } else { box.classList.add('plain'); const mk = (c, s) => Object.assign(document.createElement('span'), { className: c, textContent: s }); if (LOGO) { const i = new Image(); i.src = 'assets/logo_symbol.png'; i.alt = ''; box.append(i); } box.append(mk('n', p.name), mk('d', DEPTS[p.dept] || ''), mk('s', p.no || '온라인 사옥')); }
  const m = document.createElement('p'); m.textContent = text; el.replaceChildren(box, m); el.hidden = false; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); clearTimeout(t); t = setTimeout(() => { el.hidden = true; }, 2100);
}
