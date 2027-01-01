// 여닫는 소품: 서랍, 상자, 사물함, 장식장, 서류함, 금고, 우편함. 화면(box.js)과 그림, 글은 처음 열 때 받아 온다.
// 서버에는 여는 소리만 간다(할 일 소리와 같은 {t:'do', k:'act'}). 무엇을 찾았는지는 이 기기에만 남는다.
import { close, open as openWindow, use } from '../ui.js';
import { FONTS, keysTo, sheet } from '../read/read.js';

const css = (n) => sheet(new URL(`../../css/${n}.css`, import.meta.url).href, 4000), today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

export function createOpen({ G, hud, me, audio, fired, free }) {
  let mods = null, box = null, deal = null, on = false, my = 0; const bins = new Map();
  const lite = () => document.documentElement.classList.contains('soft') || ['lite', 'low'].includes(G.settings.quality);
  const load = () => (mods ||= Promise.all([import('./box.js'), import('./deal.js'), css('read').then(() => css('open')), ...FONTS.map((u) => sheet(u, 1500))]).then(([b, d]) => {
    deal = d.deal; box = b.createBox({ sfx: (n, gain = 1, rate = 1) => audio.play(n, { gain, rate }), lite, close, take(i) { if (G.IA.full && !me.i) { hud.toast('주머니가 꽉 찼어요. 하나 비우고 다시 해 주세요.', 2600); return false; } G.hold(i); return true; } });
  }).catch((e) => { mods = null; throw e; }));
  keysTo(() => box?.root, () => on);
  // 그 층에 오늘 든 것
  function filled(fl) { const day = today(), k = `${fl.f} ${day}`; if (!bins.has(k)) bins.set(k, deal(fl.acts.filter((a) => a.type === 'open'), fl.f, day)); return bins.get(k); }
  async function show(a, told) {
    G.release?.(); use(G); const n = ++my, fl = G.state.fl; try { await load(); } catch { hud.toast('열지 못했어요. 새로고침한 뒤 다시 해 주세요.', 4000); return; }
    if (n !== my || !me.prof || !free() || G.state.fl !== fl) return; openWindow(a.name, box.root, { kind: 'read opn', sound: null, close() { on = false; my++; box.reset(); } }); on = true; fired('open'); box.show({ ...a, told }, filled(fl));
  }
  return { show, filled, load, get on() { return on; }, get box() { return box; }, reset() { if (on) close(); } };
}
