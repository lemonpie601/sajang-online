// 사내 레이더: 현재 층 실시간 미니맵, 간부 12명 위치 추적, 층별 접속 현황
import { h } from '../ui.js';
import { icon } from '../icons.js';
import { NPCS, planOf } from '../npcs.js';
import { DUTY } from '../npc.js';
import { kst, now as clock } from '../time.js';
import { ALL_FLOORS } from '../shared.js';

const SLOT = 600_000;
const FLOOR_NAMES = { RF: '옥상층', '4F': '경영진 구역', '3F': '특수사업·기록', '2F': '일반업무 구역', '1F': '공용시설', B1: '지하 시설' };

export default function radar(ctx, arg) {
  const { G, sfx } = ctx;
  let tab = arg?.tab || 'map';
  let timer = 0, raf = 0, alive = true;

  const nav = h('div', { className: 'fnTabs', role: 'tablist' });
  const body = h('div', { className: 'fnBody' });
  const root = h('div', { className: 'rdApp' }, nav, body);

  const TABS = [
    ['map', '층 레이더'],
    ['npcs', '간부 위치'],
    ['floors', '층별 현황'],
  ];

  function stopLoop() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (timer) { clearInterval(timer); timer = 0; }
  }

  function renderTabs() {
    nav.replaceChildren(...TABS.map(([id, label]) =>
      h('button', {
        type: 'button', role: 'tab', 'aria-selected': String(tab === id),
        onclick: () => { if (tab === id) return; sfx('ui_click'); tab = id; stopLoop(); renderTabs(); renderBody(); },
      }, label),
    ));
  }

  /* ── 1. 현재 층 실시간 레이더 ── */
  function renderMap() {
    const cv = h('canvas', { width: 520, height: 390, className: 'rdCanvas' });
    const summary = h('p', { className: 'rdStat' });
    const nearList = h('ul', { className: 'rdNear' });
    const legend = h('div', { className: 'rdLegend' },
      h('span', {}, h('i', { className: 'dot me' }), '나'),
      h('span', {}, h('i', { className: 'dot p' }), '사원'),
      h('span', {}, h('i', { className: 'dot n' }), '간부'),
      h('span', {}, h('i', { className: 'dot d' }), '물건'),
    );

    let sweep = 0, lastListAt = 0, lastDrawAt = 0;
    function draw(now = performance.now()) {
      if (!alive || tab !== 'map') return;
      raf = requestAnimationFrame(draw);
      if (now - lastDrawAt < 50) return; // 20fps로 부드럽고 가볍게
      lastDrawAt = now;
      const g = cv.getContext('2d'), W = cv.width, H = cv.height;
      const fl = G.state?.fl, me = G.me;
      g.fillStyle = '#0d0e12'; g.fillRect(0, 0, W, H);

      if (!fl || !me) {
        g.fillStyle = '#a9abb3'; g.font = '600 18px Pretendard, sans-serif'; g.textAlign = 'center';
        g.fillText('사옥에 입장하면 레이더가 켜집니다.', W / 2, H / 2);
        return;
      }

      const pad = 22;
      const sc = Math.min((W - pad * 2) / fl.w, (H - pad * 2) / fl.d);
      const ox = W / 2, oz = H / 2;
      const sx = (x) => ox + x * sc;
      const sy = (z) => oz + z * sc;

      // 방 구획 그리기
      for (const r of fl.F.rooms) {
        const x0 = sx(fl.X(r.r[0])), y0 = sy(fl.Z(r.r[1]));
        const x1 = sx(fl.X(r.r[2])), y1 = sy(fl.Z(r.r[3]));
        const rw = x1 - x0, rh = y1 - y0;
        g.fillStyle = r.stair ? 'rgba(201,204,211,.1)' : r.open ? 'rgba(130,180,150,.08)' : 'rgba(255,255,255,.04)';
        g.fillRect(x0, y0, rw, rh);
        g.strokeStyle = 'rgba(201,204,211,.24)'; g.lineWidth = 1.2;
        g.strokeRect(x0, y0, rw, rh);
        if (rw > 42 && rh > 24 && r.name) {
          g.fillStyle = 'rgba(201,204,211,.55)';
          g.font = '600 12px Pretendard, sans-serif';
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(r.name.slice(0, 8), x0 + rw / 2, y0 + rh / 2);
        }
      }

      // 엘리베이터 샤프트
      if (fl.F.shaft?.r) {
        const r = fl.F.shaft.r;
        const x0 = sx(fl.X(r[0])), y0 = sy(fl.Z(r[1])), x1 = sx(fl.X(r[2])), y1 = sy(fl.Z(r[3]));
        g.fillStyle = 'rgba(201,204,211,.18)'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
        g.strokeStyle = '#c9ccd3'; g.lineWidth = 1.4; g.strokeRect(x0, y0, x1 - x0, y1 - y0);
        g.fillStyle = '#e6e7eb'; g.font = '700 11px Pretendard, sans-serif'; g.textAlign = 'center';
        g.fillText('EV', (x0 + x1) / 2, (y0 + y1) / 2);
      }

      // 레이더 스캔 빔 (내 위치 중심)
      const mx = sx(me.pos.x), my = sy(me.pos.z);
      sweep = (sweep + 0.1) % (Math.PI * 2);
      const rad = Math.min(W, H) * 0.36;
      const grad = g.createRadialGradient(mx, my, 2, mx, my, rad);
      grad.addColorStop(0, 'rgba(255,255,255,.16)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.beginPath(); g.moveTo(mx, my); g.arc(mx, my, rad, sweep - 0.5, sweep); g.closePath();
      g.fillStyle = grad; g.fill();

      // 동심원 가이드
      g.strokeStyle = 'rgba(201,204,211,.1)'; g.lineWidth = 1;
      for (const r of [rad * 0.45, rad * 0.9]) {
        g.beginPath(); g.arc(mx, my, r, 0, Math.PI * 2); g.stroke();
      }

      // 바닥 물건
      let dropN = 0;
      if (G.IA?.drops) {
        g.fillStyle = '#f2c97d';
        for (const d of G.IA.drops.values()) {
          dropN++;
          g.beginPath(); g.arc(sx(d.x), sy(d.z), 3.2, 0, Math.PI * 2); g.fill();
        }
      }

      // 간부 NPC
      const npcsHere = [];
      for (const n of G.state?.npcs?.list || []) {
        if (!n.ok) continue;
        npcsHere.push({ name: n.npc.name, sub: n.npc.dept, d: Math.hypot(n.x - me.pos.x, n.z - me.pos.z), kind: 'npc' });
        const nx = sx(n.x), ny = sy(n.z);
        g.fillStyle = '#f4f4f6';
        g.font = '900 15px Pretendard, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('★', nx, ny);
        g.font = '700 11px Pretendard, sans-serif';
        g.fillText(n.npc.name, nx, ny - 13);
      }

      // 같은 층 사원
      const peers = [];
      for (const e of G.people?.values() || []) {
        if (e.f !== me.f || G.hidden?.has(e.id)) continue;
        peers.push({ name: e.prof.name, sub: e.prof.dept || '사원', d: Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z), kind: 'peer' });
        const px = sx(e.pos.x), py = sy(e.pos.z);
        g.fillStyle = '#7dd3fc';
        g.beginPath(); g.arc(px, py, 5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#0d0e12'; g.lineWidth = 1.5; g.stroke();
        g.fillStyle = '#bae6fd'; g.font = '600 11px Pretendard, sans-serif'; g.textAlign = 'center';
        g.fillText(e.prof.name.slice(0, 6), px, py - 11);
      }

      // 내 위치 + 바라보는 방향
      const yaw = me.heading ?? 0;
      g.save(); g.translate(mx, my); g.rotate(Math.atan2(Math.sin(yaw), -Math.cos(yaw)));
      g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 7); g.lineTo(0, 4); g.lineTo(-7, 7); g.closePath();
      g.fillStyle = '#ffffff'; g.fill();
      g.strokeStyle = '#111114'; g.lineWidth = 1.8; g.stroke();
      g.restore();

      // 층 이름 배지
      g.fillStyle = 'rgba(17,17,20,.82)'; g.fillRect(10, 10, 102, 26);
      g.strokeStyle = 'rgba(201,204,211,.4)'; g.lineWidth = 1; g.strokeRect(10, 10, 102, 26);
      g.fillStyle = '#fff'; g.font = '800 13px "Noto Serif KR", serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText(`${fl.f} · ${fl.F.title}`, 18, 23);

      const t = performance.now();
      if (t - lastListAt > 500) {
        lastListAt = t;
        summary.textContent = `현재 ${fl.f} · 사원 ${peers.length}명 · 간부 ${npcsHere.length}명 · 바닥 물건 ${dropN}개`;
        const all = [...npcsHere, ...peers].sort((a, b) => a.d - b.d).slice(0, 10);
        nearList.replaceChildren(
          ...(all.length
            ? all.map((x) =>
              h('li', {},
                h('i', { className: 'dot ' + (x.kind === 'npc' ? 'n' : 'p') }),
                h('b', { textContent: x.name }),
                h('small', { textContent: x.sub }),
                h('span', { className: 'rdDist', textContent: `${x.d.toFixed(1)}m` }),
              ),
            )
            : [h('li', { className: 'rdEmpty', textContent: '이 층에 감지된 다른 사원이나 간부가 없어요.' })]),
        );
      }
    }

    body.replaceChildren(cv, legend, summary, nearList);
    raf = requestAnimationFrame(draw);
  }

  /* ── 2. 간부 12명 위치 추적 ── */
  function renderNpcs() {
    const update = () => {
      if (!alive || tab !== 'npcs') return;
      const now = clock(), k = kst(now);
      const slot = Math.floor(now / SLOT);
      const plan = planOf(slot);
      const leftMin = Math.max(1, Math.ceil(((slot + 1) * SLOT - now) / 60_000));
      const dutyName = DUTY[k.day];

      const cards = NPCS.map((n, i) => {
        const spot = plan[i];
        const floor = spot ? spot[0] : '퇴근';
        const here = spot && spot[0] === G.floor;
        const isDuty = n.name === dutyName;
        const isBday = k.md === n.birth;
        const pic = h('img', { src: `assets/npc/${n.id}.webp`, alt: n.name, className: 'rdPic' });
        pic.onerror = () => { pic.hidden = true; };
        return h('li', { className: here ? 'here' : !spot ? 'off' : '' },
          pic,
          h('div', { className: 'rdNpcInfo' },
            h('p', {},
              h('b', { textContent: n.name }),
              isDuty && h('em', { className: 'rdBadge', textContent: '오늘 당직' }),
              isBday && h('em', { className: 'rdBadge bday', textContent: '생일 ★' }),
            ),
            h('small', { textContent: n.dept }),
          ),
          h('span', { className: 'rdFloor' + (here ? ' on' : ''), textContent: floor }),
        );
      });

      body.replaceChildren(
        h('p', { className: 'note rdSub', textContent: `오늘 당직은 ${dutyName}입니다. 약 ${leftMin}분 뒤 순찰 위치가 바뀌어요.` }),
        h('ul', { className: 'rdNpcList' }, ...cards),
      );
    };
    update();
    timer = setInterval(update, 10_000);
  }

  /* ── 3. 사옥 층별 접속 현황 ── */
  function renderFloors() {
    const update = () => {
      if (!alive || tab !== 'floors') return;
      const map = new Map(ALL_FLOORS.map((f) => [f, []]));
      if (G.me?.prof) {
        const f = G.floor || '1F';
        if (!map.has(f)) map.set(f, []);
        map.get(f).push({ name: `${G.me.prof.name} (나)`, me: true });
      }
      for (const e of G.people?.values() || []) {
        if (G.hidden?.has(e.id)) continue;
        const f = e.lc == null ? e.f : e.sf;
        if (!map.has(f)) map.set(f, []);
        map.get(f).push({ name: e.prof.name, me: false });
      }
      const total = [...map.values()].reduce((a, b) => a + b.length, 0);
      const rows = [...map.entries()].map(([f, list]) => {
        const pct = total ? Math.round((list.length / total) * 100) : 0;
        return h('li', { className: f === G.floor ? 'here' : '' },
          h('div', { className: 'rdFlTop' },
            h('b', { textContent: f }),
            h('span', { textContent: FLOOR_NAMES[f] || '' }),
            h('em', { textContent: `${list.length}명` }),
          ),
          h('div', { className: 'fnBar' }, h('i', { style: `width:${pct}%` })),
          list.length > 0 && h('p', { className: 'rdWho', textContent: list.map((x) => x.name).join(', ') }),
        );
      });
      body.replaceChildren(
        h('p', { className: 'note rdSub', textContent: G.net?.solo ? '혼자 보기 모드예요. 현재 내 위치만 표시돼요.' : `현재 사옥에 총 ${total}명이 접속해 있어요.` }),
        h('ul', { className: 'rdFlList' }, ...rows),
      );
    };
    update();
    timer = setInterval(update, 3000);
  }

  function renderBody() {
    if (tab === 'map') renderMap();
    else if (tab === 'npcs') renderNpcs();
    else renderFloors();
  }

  renderTabs();
  renderBody();
  return {
    el: root,
    title: '사내 레이더',
    acts: [['flip', '새로고침', () => { sfx('ui_click'); stopLoop(); renderBody(); }]],
    close() { alive = false; stopLoop(); },
  };
}
