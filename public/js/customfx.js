// 커스텀 이모티콘(도장·채팅·문자 공용 12칸) + 커스텀 변신(앞/뒤 이미지 4칸, 멀티플레이 동기화)
import { LIMITS, MORPHS, MORPH_SCALE, STICKERS, stickerUrl } from './shared.js';
import { h, open, toast } from './ui.js';
import { icon } from './icons.js';
import { store } from './net.js';

const MAX_BYTES = LIMITS.spriteBytes || 300 * 1024;
const MF_RE = /^(morph[1-4])\/(\d{1,6})\/(\d{1,6})(?:\/(\d{2,3}))?$/;
const clampScale = (v) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(MORPH_SCALE.min, Math.min(MORPH_SCALE.max, n)) : MORPH_SCALE.def;
};

async function decodeImg(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {}
  const url = URL.createObjectURL(file);
  const img = new Image();
  try {
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}

// 투명 배경을 유지한 채 서버 용량(300KB) 이하로 깔끔하게 압축 (WebP 우선, 미지원 시 PNG)
async function encodeSprite(file, maxSide = 320, maxBytes = MAX_BYTES) {
  if (!file || (file.type && !file.type.startsWith('image/'))) throw new Error('이미지 파일(PNG, JPG, WEBP)만 올릴 수 있어요.');
  const img = await decodeImg(file);
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
  if (!W || !H) { img.close?.(); throw new Error('이미지를 읽을 수 없어요.'); }
  const sides = [maxSide, Math.round(maxSide * 0.78), Math.round(maxSide * 0.58), 192];
  let best = null;
  for (const side of sides) {
    const k = Math.min(1, side / Math.max(W, H));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W * k));
    c.height = Math.max(1, Math.round(H * k));
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, c.width, c.height);
    for (const [mime, q] of [['image/webp', 0.88], ['image/webp', 0.74], ['image/png', undefined]]) {
      const blob = await new Promise((ok) => c.toBlob(ok, mime, q));
      if (blob && (blob.type === 'image/webp' || blob.type === 'image/png') && blob.size <= maxBytes) {
        best = { blob, dataUrl: c.toDataURL(blob.type, q) };
        break;
      }
    }
    if (best) break;
  }
  img.close?.();
  if (!best) throw new Error('이미지가 너무 커서 줄이지 못했어요. 더 작은 이미지를 골라 주세요.');
  return best;
}

const imgCache = new Map(); // url -> Promise<HTMLImageElement>
function loadImage(url) {
  if (!url) return Promise.resolve(null);
  let p = imgCache.get(url);
  if (p) return p;
  p = new Promise((ok) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => ok(img);
    img.onerror = () => { imgCache.delete(url); ok(null); };
    img.src = url;
  });
  imgCache.set(url, p);
  if (imgCache.size > 160) imgCache.delete(imgCache.keys().next().value);
  return p;
}

export function createCustomFx({ G, net, me, people, hidden, audio, marks }) {
  const listeners = new Set();
  const emit = () => { for (const fn of listeners) try { fn(); } catch {} };
  let activeSlot = null; // 현재 내가 변신 중인 슬롯 ('morph1'..'morph4' | null)
  let morphSeq = 0, scaleSendT = 0;

  const localData = () => store.get().customFx || {};
  const saveLocal = (patch) => {
    const cur = localData();
    store.set({ customFx: { ...cur, ...patch } });
  };

  function localMap(kind) {
    return localData()[kind] || {};
  }

  function urlOf(tok) {
    return stickerUrl(tok, localMap('emo'));
  }

  function slotUrl(slot) {
    if (net.solo) return localMap('src')[slot] || localMap('emo')[slot] || null;
    const v = me.prof?.sp?.[slot];
    if (!v || !me.prof?.id) return null;
    return `/api/sprite/${me.prof.id}/${slot}?v=${v}`;
  }

  function stickerToken(slot) {
    if (net.solo) {
      const src = localMap('emo')[slot];
      return src ? `[emo:local/${slot}/1]` : null;
    }
    const v = me.prof?.sp?.[slot];
    return v && me.prof?.id ? `[emo:${me.prof.id}/${slot}/${v}]` : null;
  }

  function listStickers() {
    const out = [];
    for (const slot of STICKERS) {
      const url = slotUrl(slot);
      const tok = stickerToken(slot);
      if (url && tok) out.push({ slot, url, tok });
    }
    return out;
  }

  function morphName(slot, i) {
    return localMap('names')[slot] || `변신 ${i + 1}`;
  }

  function setMorphName(slot, name) {
    const names = { ...localMap('names') };
    const clean = String(name || '').trim().slice(0, 12);
    if (clean) names[slot] = clean; else delete names[slot];
    saveLocal({ names });
    emit();
  }

  function morphScaleOf(slot) {
    return clampScale(localMap('scales')[slot]);
  }

  function setMorphScale(slot, val, { live = false } = {}) {
    if (!MORPHS.includes(slot)) return MORPH_SCALE.def;
    const sc = clampScale(val);
    const scales = { ...localMap('scales') };
    if (sc === MORPH_SCALE.def) delete scales[slot]; else scales[slot] = sc;
    saveLocal({ scales });
    if (activeSlot === slot && me.actor?.morph) {
      const fv = me.prof?.sp?.[`${slot}f`] || 0, bv = me.prof?.sp?.[`${slot}b`] || 0;
      me.mf = sc === MORPH_SCALE.def ? `${slot}/${fv}/${bv}` : `${slot}/${fv}/${bv}/${sc}`;
      me.actor.setMorph({ ...me.actor.morph, key: `me:${me.mf}`, scale: sc / 100 });
      if (!net.solo) {
        clearTimeout(scaleSendT);
        if (live) scaleSendT = setTimeout(() => { scaleSendT = 0; if (activeSlot === slot) net.send({ t: 'morph', s: slot, sc: morphScaleOf(slot) }); }, 140);
        else net.send({ t: 'morph', s: slot, sc });
      }
    }
    if (!live) emit();
    return sc;
  }

  function listMorphs() {
    return MORPHS.map((slot, i) => {
      const frontUrl = slotUrl(`${slot}f`);
      const backUrl = slotUrl(`${slot}b`);
      return {
        slot,
        name: morphName(slot, i),
        scale: morphScaleOf(slot),
        frontUrl,
        backUrl,
        ready: Boolean(frontUrl || backUrl),
        active: activeSlot === slot,
      };
    });
  }

  async function putSlot(slot, file, maxSide) {
    const { blob, dataUrl } = await encodeSprite(file, maxSide);
    if (net.solo) {
      if (slot.startsWith('emo')) {
        const emo = { ...localMap('emo'), [slot]: dataUrl };
        saveLocal({ emo });
      } else {
        const src = { ...localMap('src'), [slot]: dataUrl };
        saveLocal({ src });
      }
      me.prof.sp ||= {};
      me.prof.sp[slot] = (me.prof.sp[slot] || 0) + 1;
      emit();
      return;
    }
    const res = await net.api(`/api/sprite/${slot}`, {
      method: 'PUT',
      body: blob,
    });
    me.prof.sp ||= {};
    if (res?.profile?.sp) me.prof.sp = { ...res.profile.sp };
    else if (res?.sp) Object.assign(me.prof.sp, res.sp);
    else me.prof.sp[slot] = (me.prof.sp[slot] || 0) + 1;
    store.set({ profile: me.prof });
    emit();
  }

  async function deleteSlot(slot) {
    if (net.solo) {
      if (slot.startsWith('emo')) {
        const emo = { ...localMap('emo') }; delete emo[slot]; saveLocal({ emo });
      } else {
        const src = { ...localMap('src') }; delete src[slot]; saveLocal({ src });
      }
      if (me.prof?.sp) delete me.prof.sp[slot];
      emit();
      return;
    }
    const res = await net.api(`/api/sprite/${slot}`, { method: 'DELETE' });
    if (res?.profile?.sp) me.prof.sp = { ...res.profile.sp };
    else if (me.prof?.sp) delete me.prof.sp[slot];
    store.set({ profile: me.prof });
    emit();
  }

  async function applyActorMorph(actor, key, frontUrl, backUrl, scale = 1) {
    if (!actor) return;
    if (!frontUrl && !backUrl) { actor.setMorph(null); return; }
    const [front, back] = await Promise.all([loadImage(frontUrl), loadImage(backUrl)]);
    if (!front && !back) { actor.setMorph(null); return; }
    actor.setMorph({ key, front, back, scale });
  }

  async function morphTo(slot, { silent = false } = {}) {
    if (!me.actor) return;
    const seq = ++morphSeq;
    clearTimeout(scaleSendT); scaleSendT = 0;
    if (!slot || slot === activeSlot && !silent) {
      activeSlot = null;
      me.mf = null;
      me.actor.setMorph(null);
      if (!net.solo) net.send({ t: 'morph', s: null });
      if (!silent) {
        audio?.play('stamp', { gain: 0.55 });
        marks?.burst(me.pos.x, me.pos.y + 1.0, me.pos.z, '✦', 7);
        toast('원래 모습으로 돌아왔어요.', 1800);
      }
      emit();
      return;
    }
    if (!MORPHS.includes(slot)) return;
    const fUrl = slotUrl(`${slot}f`), bUrl = slotUrl(`${slot}b`);
    if (!fUrl && !bUrl) {
      toast('먼저 앞모습 또는 뒷모습 이미지를 올려 주세요.', 2400);
      return;
    }
    const [front, back] = await Promise.all([loadImage(fUrl), loadImage(bUrl)]);
    if (seq !== morphSeq || !me.actor) return;
    if (!front && !back) { toast('변신 이미지를 불러오지 못했어요.', 2400); return; }
    activeSlot = slot;
    const sc = morphScaleOf(slot);
    const fv = me.prof?.sp?.[`${slot}f`] || 0, bv = me.prof?.sp?.[`${slot}b`] || 0;
    me.mf = sc === MORPH_SCALE.def ? `${slot}/${fv}/${bv}` : `${slot}/${fv}/${bv}/${sc}`;
    me.actor.setMorph({ key: `me:${me.mf}`, front, back, scale: sc / 100 });
    if (!net.solo) net.send({ t: 'morph', s: slot, sc });
    if (!silent) {
      audio?.play('success', { gain: 0.55 });
      marks?.burst(me.pos.x, me.pos.y + Math.max(0.35, 1.05 * sc / 100), me.pos.z, '✦', 10);
      const item = listMorphs().find((x) => x.slot === slot);
      toast(`${item?.name || '커스텀 모습'}으로 변신했어요! (${sc}%)`, 2000);
    }
    emit();
  }

  function applyRemoteMorph(e, mf) {
    if (!e) return;
    e.mf = mf || null;
    if (!e.actor) return;
    if (!mf || typeof mf !== 'string') { e.actor.setMorph(null); return; }
    const m = MF_RE.exec(mf);
    if (!m) { e.actor.setMorph(null); return; }
    const [, slot, fv, bv, rawSc] = m;
    const sc = rawSc ? clampScale(rawSc) : MORPH_SCALE.def;
    const fUrl = +fv > 0 ? `/api/sprite/${e.id}/${slot}f?v=${fv}` : null;
    const bUrl = +bv > 0 ? `/api/sprite/${e.id}/${slot}b?v=${bv}` : null;
    const key = `${e.id}:${mf}`;
    applyActorMorph(e.actor, key, fUrl, bUrl, sc / 100).then(() => {
      // 비동기 로드 중 다른 상태로 바뀌었으면 덮어쓰지 않음
      if (e.mf !== mf && e.actor) applyRemoteMorph(e, e.mf);
    });
  }

  // 다른 사원의 변신 상태 멀티플레이 수신
  if (net) {
    const later = (fn) => (m) => queueMicrotask(() => fn(m));
    net.on('morph', (m) => {
      const e = people?.get(m.id);
      if (!e || hidden?.has(m.id)) return;
      const prevSlot = typeof e.mf === 'string' ? e.mf.split('/')[0] : null;
      const nextSlot = typeof m.mf === 'string' ? m.mf.split('/')[0] : null;
      applyRemoteMorph(e, m.mf);
      if (e.f === me.f && prevSlot !== nextSlot) {
        const sc = e.actor?.morphScale || 1;
        marks?.burst(e.pos.x, e.pos.y + Math.max(0.35, 1.0 * sc), e.pos.z, '✦', 7);
      }
    });
    net.on('join', later((m) => { const e = people?.get(m.p?.id); if (e && m.p?.mf) applyRemoteMorph(e, m.p.mf); }));
    net.on('floor', later((m) => { const e = people?.get(m.id); if (e) applyRemoteMorph(e, m.mf); }));
    net.on('welcome', later((m) => {
      for (const p of m.people || []) {
        const e = people?.get(p.id);
        if (e && p.mf) applyRemoteMorph(e, p.mf);
      }
      if (activeSlot && !net.solo) net.send({ t: 'morph', s: activeSlot, sc: morphScaleOf(activeSlot) });
    }));
  }

  /* 커스텀 이모티콘 / 도장 관리 창 */
  function openStickerManager() {
    let busy = false;
    const grid = h('div', { className: 'cfGrid' });
    const status = h('p', { className: 'cfNote', textContent: 'PNG·WEBP 투명 배경 이미지를 최대 12개까지 등록할 수 있어요. 등록한 이모티콘은 문자·채팅창·감정표현(도장)에서 모두 바로 쓸 수 있어요.' });
    const multiIn = h('input', {
      type: 'file', accept: 'image/*', multiple: true, className: 'vh',
      onchange: async () => {
        const files = [...(multiIn.files || [])];
        multiIn.value = '';
        if (!files.length || busy) return;
        busy = true;
        let okN = 0;
        for (const f of files) {
          const empty = STICKERS.find((s) => !slotUrl(s));
          if (!empty) { toast('이모티콘 12칸이 모두 찼어요.', 2400); break; }
          try { await putSlot(empty, f, 256); okN++; } catch (x) { toast(x.message || '올리지 못했어요.'); }
        }
        busy = false;
        if (okN) { audio?.play('stamp', { gain: 0.5 }); toast(`이모티콘 ${okN}개를 등록했어요.`, 2200); }
        draw();
      },
    });
    const addBtn = h('button', { type: 'button', className: 'main', onclick: () => multiIn.click() }, icon('image'), '이미지 추가 (여러 장 가능)');

    function draw() {
      grid.replaceChildren(...STICKERS.map((slot, idx) => {
        const url = slotUrl(slot);
        const inp = h('input', {
          type: 'file', accept: 'image/*', className: 'vh',
          onchange: async () => {
            const f = inp.files[0]; inp.value = '';
            if (!f || busy) return;
            busy = true;
            try { await putSlot(slot, f, 256); audio?.play('stamp', { gain: 0.5 }); } catch (x) { toast(x.message || '올리지 못했어요.'); }
            busy = false;
            draw();
          },
        });
        return h('div', { className: `cfSlot${url ? ' on' : ''}` },
          h('button', {
            type: 'button', className: 'cfPick',
            title: url ? '눌러서 이모티콘 바꾸기' : `이모티콘 ${idx + 1} 등록`,
            onclick: () => inp.click(),
          }, url ? h('img', { src: url, alt: `이모티콘 ${idx + 1}` }) : h('span', { textContent: `+ ${idx + 1}` })),
          url ? h('button', {
            type: 'button', className: 'cfDel', 'aria-label': '삭제', textContent: '×',
            onclick: async () => {
              if (busy) return;
              busy = true;
              try { await deleteSlot(slot); audio?.play('ui_click'); } catch (x) { toast(x.message || '지우지 못했어요.'); }
              busy = false;
              draw();
            },
          }) : null,
          inp,
        );
      }));
    }
    draw();
    open('내 이모티콘 · 커스텀 도장', [
      status,
      h('div', { className: 'cfTopActs' }, addBtn, multiIn),
      grid,
    ], { kind: 'customfx' });
  }

  /* 커스텀 변신 관리 창 (앞/뒤 이미지 4칸) */
  function openMorphManager() {
    let busy = false;
    const listEl = h('div', { className: 'cfMorphList' });
    const note = h('p', { className: 'cfNote', textContent: '앞모습과 뒷모습 이미지를 넣고 크기를 조절하면 그 모습과 눈높이로 사옥을 돌아다닐 수 있어요! 작게 줄이면 시야도 낮아지고, 크게 키우면 시야도 높아져요.' });

    function draw() {
      const items = listMorphs();
      listEl.replaceChildren(...items.map((it, idx) => {
        const nameIn = h('input', {
          type: 'text', maxLength: 12, value: it.name, placeholder: `변신 ${idx + 1}`,
          onchange: () => setMorphName(it.slot, nameIn.value),
        });
        const scVal = h('b', { className: 'cfScaleVal', textContent: `${it.scale}%` });
        const scIn = h('input', {
          type: 'range', min: MORPH_SCALE.min, max: MORPH_SCALE.max, step: 5, value: it.scale,
          className: 'cfScaleRange', 'aria-label': `${it.name} 크기`,
          oninput: () => { const v = setMorphScale(it.slot, scIn.value, { live: true }); scVal.textContent = `${v}%`; },
          onchange: () => { const v = setMorphScale(it.slot, scIn.value); scVal.textContent = `${v}%`; },
        });
        const mkPreset = (label, v) => h('button', {
          type: 'button', className: 'cfScaleChip', textContent: label,
          onclick: () => { scIn.value = String(v); const nv = setMorphScale(it.slot, v); scVal.textContent = `${nv}%`; audio?.play('ui_click'); },
        });
        const mkSide = (side, label, url) => {
          const slotKey = `${it.slot}${side}`;
          const inp = h('input', {
            type: 'file', accept: 'image/*', className: 'vh',
            onchange: async () => {
              const f = inp.files[0]; inp.value = '';
              if (!f || busy) return;
              busy = true;
              try {
                await putSlot(slotKey, f, 540);
                audio?.play('stamp', { gain: 0.5 });
                if (activeSlot === it.slot) await morphTo(it.slot, { silent: true });
              } catch (x) { toast(x.message || '올리지 못했어요.'); }
              busy = false;
              draw();
            },
          });
          return h('div', { className: `cfSide${url ? ' on' : ''}` },
            h('button', { type: 'button', className: 'cfSideBtn', onclick: () => inp.click() },
              url ? h('img', { src: url, alt: label }) : h('span', { textContent: `+ ${label}` }),
              h('em', { textContent: label }),
            ),
            url ? h('button', {
              type: 'button', className: 'cfDel', 'aria-label': `${label} 삭제`, textContent: '×',
              onclick: async () => {
                if (busy) return;
                busy = true;
                try {
                  await deleteSlot(slotKey);
                  if (activeSlot === it.slot) {
                    const stillHas = slotUrl(`${it.slot}f`) || slotUrl(`${it.slot}b`);
                    await morphTo(stillHas ? it.slot : null, { silent: true });
                  }
                } catch (x) { toast(x.message || '지우지 못했어요.'); }
                busy = false;
                draw();
              },
            }) : null,
            inp,
          );
        };
        return h('div', { className: `cfMorphCard${it.active ? ' active' : ''}` },
          h('div', { className: 'cfMorphHead' },
            nameIn,
            h('button', {
              type: 'button',
              className: it.active ? 'sub' : 'main',
              disabled: !it.ready,
              textContent: it.active ? '변신 풀기' : '변신하기',
              onclick: async () => { await morphTo(it.active ? null : it.slot); draw(); },
            }),
          ),
          h('div', { className: 'cfSides' },
            mkSide('f', '앞모습', it.frontUrl),
            mkSide('b', '뒷모습 (선택)', it.backUrl),
          ),
          h('div', { className: 'cfScaleRow' },
            h('span', { className: 'cfScaleLbl', textContent: '크기 · 시야' }),
            scIn,
            scVal,
          ),
          h('div', { className: 'cfScaleChips' },
            mkPreset('미니 40%', 40),
            mkPreset('작게 70%', 70),
            mkPreset('보통 100%', 100),
            mkPreset('크게 145%', 145),
            mkPreset('거대 180%', 180),
          ),
        );
      }));
    }
    draw();
    open('커스텀 변신 (앞 · 뒤 이미지)', [note, listEl], { kind: 'customfx' });
  }

  return {
    get activeMorph() { return activeSlot; },
    get activeScale() { return activeSlot ? morphScaleOf(activeSlot) : MORPH_SCALE.def; },
    urlOf,
    stickerToken,
    listStickers,
    listMorphs,
    morphTo,
    morphScaleOf,
    setMorphScale,
    syncRemote(e) { if (e?.mf) applyRemoteMorph(e, e.mf); },
    openStickerManager,
    openMorphManager,
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    reset() {
      clearTimeout(scaleSendT); scaleSendT = 0;
      activeSlot = null;
      me.mf = null;
      me.actor?.setMorph(null);
      if (people) for (const e of people.values()) { e.mf = null; e.actor?.setMorph(null); }
      emit();
    },
  };
}
