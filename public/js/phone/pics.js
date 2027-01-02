// 문자에 붙이는 사진·동영상: 사진은 보내기 전에 새로 그려 줄이고, 동영상은 형식과 용량을 확인하며, 받은 미디어는 받아 두고 저장한다
import { LIMITS, STICKER_RE } from '../shared.js';
import { inApp, keepImage } from '../inapp.js';
const SIDES = [1200, 1000, 820, 640, 480], QUALITY = [0.84, 0.74, 0.64], KEEP = 80, FILE_MAX = 40 * 1024 * 1024;
const NO = '사진을 열 수 없어요. 다른 사진을 골라 주세요.';
const NO_VID = 'MP4 또는 WebM 동영상만 보낼 수 있어요.';
const VIDEO_MAX = LIMITS.videoBytes || 8 * 1024 * 1024;

export const isVideoX = (x) => Array.isArray(x) && x[3] === 'v';
export const fmtDur = (sec) => { const s = Math.max(1, Math.round(sec || 1)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

// 큰 사진이나 아이폰의 HEIC 는 createImageBitmap 이 못 여는 수가 있어 <img> 로 한 번 더 해 본다
async function decode(blob) {
  try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { /* 아래로 */ }
  const url = URL.createObjectURL(blob), img = new Image(); try { await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; }); return img; } catch { throw new Error(NO); } finally { setTimeout(() => URL.revokeObjectURL(url), 30_000); }
}
// 파일을 그대로 보내지 않고 빈 판에 새로 그린다. 파일에 든 위치와 기기 정보가 이때 모두 빠진다. → { blob, w, h, url }
export async function shrink(file) {
  if (file.type && !file.type.startsWith('image/')) throw new Error('사진 파일만 보낼 수 있어요.'); if (file.size > FILE_MAX) throw new Error('사진이 너무 커요. 40MB 이하로 골라 주세요.');
  const s = await squeeze(file, LIMITS.picBytes); return { kind: 'image', ...s, url: URL.createObjectURL(s.blob) };
}
// max 바이트 안에 들어올 때까지 화질과 크기를 낮춘다
export async function squeeze(file, max, sides = SIDES) {
  const img = await decode(file), W = img.naturalWidth || img.width, H = img.naturalHeight || img.height; if (!W || !H) throw new Error(NO); let best = null;
  for (const side of sides) {
    const k = Math.min(1, side / Math.max(W, H)), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k)); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
    for (const q of QUALITY) { const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', q)); if (blob?.type === 'image/jpeg' && blob.size <= max) { best = { blob, w: c.width, h: c.height }; break; } } if (best) break;
  }
  img.close?.(); if (!best) throw new Error(NO); return best;
}

// 동영상 헤더로 MP4/WebM 여부를 확인하고 크기·길이를 읽어 둔다. → { kind: 'video', blob, w, h, dur, mime, url, posterUrl }
async function sniffVideo(blob) {
  const b = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  if (b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'video/webm';
  if (b.length >= 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return 'video/mp4';
  return null;
}

function probeVideo(url) {
  return new Promise((ok) => {
    const v = document.createElement('video');
    let done = false;
    const end = (info) => { if (done) return; done = true; v.removeAttribute('src'); v.load(); ok(info); };
    const timer = setTimeout(() => end({ w: 640, h: 480, dur: 0 }), 5000);
    v.muted = true; v.playsInline = true; v.preload = 'metadata';
    v.onloadedmetadata = () => { clearTimeout(timer); end({ w: v.videoWidth || 640, h: v.videoHeight || 480, dur: Number.isFinite(v.duration) ? Math.max(1, Math.round(v.duration)) : 0 }); };
    v.onerror = () => { clearTimeout(timer); end({ w: 640, h: 480, dur: 0 }); };
    v.src = url;
  });
}

export async function prepareVideo(file, meta = {}) {
  if (!file || !(file instanceof Blob)) throw new Error(NO_VID);
  if (file.size > VIDEO_MAX) throw new Error(`동영상이 너무 커요. ${Math.round(VIDEO_MAX / (1024 * 1024))}MB 이하로 골라 주세요.`);
  const mime = await sniffVideo(file);
  if (!mime) throw new Error(NO_VID);
  const url = URL.createObjectURL(file);
  let w = meta.w || 0, h = meta.h || 0, dur = meta.dur ? Math.max(1, Math.round(meta.dur)) : 0;
  if (!w || !h || !dur) {
    const info = await probeVideo(url);
    w ||= info.w; h ||= info.h; dur ||= info.dur;
  }
  const posterUrl = meta.poster instanceof Blob ? URL.createObjectURL(meta.poster) : '';
  return { kind: 'video', blob: file, w: Math.max(1, Math.min(4000, Math.round(w))), h: Math.max(1, Math.min(4000, Math.round(h))), dur: Math.min(300, Math.max(0, Math.round(dur))), mime, url, posterUrl };
}

export async function prepareMedia(file) {
  if (!file) throw new Error(NO);
  const isVid = (file.type && file.type.startsWith('video/')) || /\.(mp4|webm|m4v|mov)$/i.test(file.name || '');
  return isVid ? prepareVideo(file) : shrink(file);
}

// 받아 둔 사진·동영상. 이 접속 동안만 기억하고, 서버가 안 된다고 한 항목은 까닭을 기억한다
export function createPics(G, changed) {
  const all = new Map(); // {번호: { url, posterUrl, blob, why, busy, lost }}
  const drop = (e) => { if (e.url) URL.revokeObjectURL(e.url); if (e.posterUrl) URL.revokeObjectURL(e.posterUrl); };
  const trim = () => { for (const [k, e] of all) { if (all.size <= KEEP) return; if (e.url) { drop(e); all.delete(k); } } };
  async function load(pid) {
    const old = all.get(pid); if (old && (old.busy || old.url || old.why)) return; const e = { busy: true }; all.set(pid, e);
    try {
      const r = await fetch(`/api/pic/${pid}`, { headers: { Authorization: `Bearer ${G.net.token}` } }); if (r.ok) { e.blob = await r.blob(); e.url = URL.createObjectURL(e.blob); } else { const j = await r.json().catch(() => ({})); if (/^pic_/.test(j.error)) e.why = j.message; else e.lost = true; }
    } catch { e.lost = true; } e.busy = false; if (all.get(pid) === e) { trim(); changed(); }
  }
  return { load, get: (pid) => all.get(pid), keep(pid, blob, url, posterUrl = '') { all.set(pid, { blob, url, posterUrl }); trim(); }, clear() { for (const e of all.values()) drop(e); all.clear(); } };
}

// 트위터 같은 앱 안에서는 내려받기가 막혀 있어 길게 눌러 저장하는 창을 띄우고, 아이폰은 공유 창의 저장을 쓴다
export async function savePic(blob, isVid = false) {
  if (isVid) {
    const ext = /mp4/i.test(blob.type || '') ? 'mp4' : 'webm';
    const name = `사내폰_동영상.${ext}`, file = new File([blob], name, { type: blob.type || `video/${ext}` }), ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1);
    if (ios && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch (x) { if (x.name !== 'AbortError') throw new Error('저장하지 못했어요.'); } return; }
    const a = document.createElement('a'), url = URL.createObjectURL(blob); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    return;
  }
  if (inApp) { const img = await decode(blob), c = document.createElement('canvas'); c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height; c.getContext('2d').drawImage(img, 0, 0); return keepImage(c, '사진 저장'); }
  const name = '사내폰_사진.jpg', file = new File([blob], name, { type: 'image/jpeg' }), ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1);
  if (ios && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch (x) { if (x.name !== 'AbortError') throw new Error('저장하지 못했어요. 사진을 길게 눌러 저장해 주세요.'); } return; }
  const a = document.createElement('a'), url = URL.createObjectURL(blob); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
// 목록과 알림에 쓰는 한 줄
export const gist = (x) => {
  const m = STICKER_RE.test((x.m || '').trim()) ? '이모티콘' : (x.m || '');
  return x.x ? `${isVideoX(x.x) ? '동영상' : '사진'}${m ? `: ${m}` : ''}` : m;
};
