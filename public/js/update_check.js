// 새 버전 배포 감지: 예전 화면(옛 코드)이 새 서버와 어긋나 버튼이 먹통이 되는 일을 막는다.
// 서버 /api/config 의 ver(배포마다 바뀌는 ID)를 처음 본 값과 비교해, 달라지면 상단에 새로고침 띠를 띄운다.
export function watchUpdates({ net, reload }) {
  let first = null;
  let barEl = null;
  let lastAt = 0;
  const bootAt = Date.now();

  async function check(force = false) {
    if (net.solo) return;
    const now = Date.now();
    if (!force && now - lastAt < 20_000) return;
    lastAt = now;
    try {
      const r = await fetch(`/api/config?_=${now}`, { cache: 'no-store' });
      if (!r.ok) return;
      const { ver } = await r.json();
      if (!ver) return;
      // 새로고침 직후 15초 안에 배포 전파 중이면 최신 ver로 조용히 기준을 맞춘다
      if (first === null || (now - bootAt < 15_000 && !barEl)) {
        first = ver;
        return;
      }
      if (ver !== first) show(ver);
    } catch { /* 오프라인이면 다음에 */ }
  }

  function dismiss(ver) {
    if (ver) first = ver;
    barEl?.remove();
    barEl = null;
  }

  function show(ver) {
    if (barEl) return;
    const bar = document.createElement('div');
    bar.id = 'updBar';
    bar.setAttribute('role', 'alert');
    const p = document.createElement('span');
    p.textContent = '새 버전이 배포됐어요. 새로고침해 주세요.';
    const go = document.createElement('button');
    go.type = 'button';
    go.textContent = '지금 새로고침';
    go.onclick = () => {
      dismiss(ver);
      reload();
    };
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'updClose';
    close.setAttribute('aria-label', '닫기');
    close.textContent = '×';
    close.onclick = () => dismiss(ver);
    bar.append(p, go, close);
    document.body.append(bar);
    barEl = bar;
  }

  check(true);
  net.on('welcome', () => {
    if (Date.now() - bootAt > 15_000) check(true);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  setInterval(() => check(), 5 * 60_000);
}
