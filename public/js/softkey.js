// 화면 자판: 자판이 화면을 덮는 브라우저(아이폰 사파리, 앱 안의 브라우저)에서도 쓰는 칸이 자판 위에 보이게 한다.
// 덮인 높이를 :root 의 --kb, 위로 밀려 가려진 높이를 --vt 로 알려 주고, 화면 전체를 쓰는 상자들은 그만큼 줄어든다.
// 자판이 올라올 때 화면을 스스로 줄이는 브라우저(안드로이드 크롬)에서는 둘 다 0 이라 두 번 밀리지 않는다.
//   html.kbOpen  자판이 떠 있다(두 방식 모두)      html.kbLow  그래서 보이는 높이가 460px 이 안 된다      html.kbTiny  270px 도 안 된다
const root = document.documentElement, FIELD = /^(INPUT|TEXTAREA|SELECT)$/, QUIET = /^(range|checkbox|radio|color|file|button|submit)$/;
const field = () => { const e = document.activeElement; return e && (e.isContentEditable || (FIELD.test(e.tagName) && !QUIET.test(e.type))) ? e : null; };

export function watchKeyboard({ touch = () => matchMedia('(pointer:coarse)').matches, full = () => document.querySelector('#view')?.getBoundingClientRect().height || root.clientHeight, view = () => window.visualViewport, onChange } = {}) {
  let kb = 0, vt = 0, low = false, open = false, raf = 0, best = new Map(), seen = null;
  function measure() {
    raf = 0; const v = view(), H = full(), at = field(), key = Math.round(window.innerWidth); if (!at) best.set(key, Math.max(H, H > (best.get(key) || 0) * 0.6 ? H : 0)); let k = 0, t = 0;
    // 손가락으로 키워 본 화면은 자판이 아니다
    if (v && touch() && Math.abs((v.scale || 1) - 1) < 0.05) { const top = Math.max(0, Math.round(v.offsetTop)), gap = Math.round(H - top - v.height); if (H - v.height >= 90 && (at || kb)) { k = Math.max(0, gap); t = Math.min(top, Math.round(H - v.height)); } }
    const seenH = H - k - t, o = touch() && !!at && (k + t > 0 || seenH < (best.get(key) || H) * 0.78), l = o && seenH < 460;
    // 브라우저가 쓰는 칸을 보이려고 문서를 밀어 올렸으면 되돌린다. 자리는 우리가 맞춘다
    if (o && (window.scrollY || root.scrollTop || document.body.scrollTop)) { window.scrollTo(0, 0); document.body.scrollTop = 0; }
    if (k !== kb || t !== vt) { kb = k; vt = t; root.style.setProperty('--kb', `${k}px`); root.style.setProperty('--vt', `${t}px`); }
    root.classList.toggle('kbOpen', o); root.classList.toggle('kbLow', l); root.classList.toggle('kbTiny', o && seenH < 270); const moved = o !== open || l !== low || at !== seen; open = o; low = l; seen = at;
    if (o) reveal(at); if (moved || o) onChange?.({ kb, vt, open, low });
  }
  // 창, 신청서, 폰 안처럼 스크롤되는 곳에서는 쓰는 칸이 보이는 데까지 올린다
  function reveal(e) { const r = e.getBoundingClientRect(); for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { if (p.scrollHeight <= p.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(p).overflowY)) continue; const q = p.getBoundingClientRect(), pad = 14; if (r.bottom > q.bottom - pad) p.scrollTop += r.bottom - q.bottom + pad; else if (r.top < q.top + pad) p.scrollTop -= q.top + pad - r.top; return; } }
  const soon = () => { if (!raf) raf = requestAnimationFrame(measure); };
  const v = view(); v?.addEventListener?.('resize', soon); v?.addEventListener?.('scroll', soon); addEventListener('resize', soon); addEventListener('orientationchange', soon); addEventListener('scroll', soon, { passive: true });
  // 자판은 초점이 옮겨진 뒤 천천히 오르내린다. 소식을 안 주는 브라우저도 있어 몇 번 더 재 본다
  for (const t of ['focusin', 'focusout']) document.addEventListener(t, () => { soon(); for (const ms of [120, 350, 700]) setTimeout(soon, ms); });
  measure(); return { measure, get kb() { return kb; }, get open() { return open; } };
}
