// 새 버전 배포 감지: 예전 화면(옛 코드)이 새 서버와 어긋나 버튼이 먹통이 되는 일을 막는다.
// 서버 /api/config 의 ver(배포마다 바뀌는 ID)를 처음 본 값과 비교해, 달라지면 상단에 새로고침 띠를 띄운다.
export function watchUpdates({ net, reload }) {
  let first = null;
  let shown = false;
  let lastAt = 0;

  async function check() {
    if (shown || net.solo) return;
    const now = Date.now();
    if (now - lastAt < 20_000) return;
    lastAt = now;
    try {
      const r = await fetch('/api/config', { cache: 'no-store' });
      if (!r.ok) return;
      const { ver } = await r.json();
      if (!ver) return;
      if (first === null) { first = ver; return; }
      if (ver !== first) show();
    } catch { /* 오프라인이면 다음에 */ }
  }

  function show() {
    if (shown) return;
    shown = true;
    const bar = document.createElement('div');
    bar.id = 'updBar';
    bar.setAttribute('role', 'alert');
    const p = document.createElement('span');
    p.textContent = '새 버전이 배포됐어요. 새로고침해야 새 기능이 제대로 동작해요.';
    const go = document.createElement('button');
    go.type = 'button';
    go.textContent = '지금 새로고침';
    go.onclick = () => reload();
    bar.append(p, go);
    document.body.append(bar);
  }

  check();
  net.on('welcome', () => { lastAt = 0; check(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  setInterval(check, 5 * 60_000);
}
