// 사내 SNS '사옥피드' 앱 (사내폰 & PC 겸용)
// 사진첩 사진/업로드 + 6종 필터 + 위치 태그 + 해시태그 필터 + 실시간 하트·댓글
import { badge, h, toast } from '../ui.js';
import { icon } from '../icons.js';
import { kst } from '../time.js';
import { FEED_FILTERS, filterCss } from '../feed.js';
import * as photos from './photos.js';

const TAGS = ['#출근인증', '#오늘의사옥', '#옥상뷰', '#커피타임', '#야근', '#셀카'];

function relTime(at) {
  const diff = Math.max(0, Date.now() - at);
  if (diff < 60_000) return '방금';
  if (diff < 3600_000) return `${Math.floor(diff / 60_000)}분 전`;
  if (diff < 86400_000) return `${Math.floor(diff / 3600_000)}시간 전`;
  const k = kst(at);
  const [, mo, d] = k.date.split('-').map(Number);
  return `${mo}.${d} ${k.hm}`;
}

function curLocation(G) {
  const f = G.floor || '1F';
  const r = G.state?.room?.name || '';
  return r ? `${f} ${r}` : f;
}

function renderCaption(text, onTag) {
  const frag = document.createDocumentFragment();
  const re = /(#[\p{L}\p{N}_]{1,20})/gu;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) frag.append(text.slice(last, m.index));
    const tag = m[1];
    frag.append(h('button', { type: 'button', className: 'fdTag', textContent: tag, onclick: () => onTag(tag) }));
    last = re.lastIndex;
  }
  if (last < text.length) frag.append(text.slice(last));
  return frag;
}

/* ── 새 피드 작성 화면 ── */
function compose(ctx) {
  const { G, back, sfx } = ctx;
  const F = G.feed;
  let chosenBlob = null, chosenUrl = '', chosenFlt = 'none', busy = false;
  const urls = [];

  const previewWrap = h('div', { className: 'fdPrev', hidden: true });
  const previewImg = h('img', { alt: '미리보기' });
  const removeBtn = h('button', { type: 'button', className: 'fdPrevDel', 'aria-label': '사진 빼기', onclick: clearPhoto }, icon('close'));
  previewWrap.append(previewImg, removeBtn);

  const fltBar = h('div', { className: 'fdFlts', hidden: true });
  const fltBtns = new Map();
  for (const f of FEED_FILTERS) {
    const b = h('button', {
      type: 'button',
      className: f.id === 'none' ? 'on' : '',
      textContent: f.name,
      onclick: () => {
        sfx('ui_click');
        chosenFlt = f.id;
        for (const [id, btn] of fltBtns) btn.classList.toggle('on', id === f.id);
        previewImg.style.filter = f.css;
      },
    });
    fltBtns.set(f.id, b);
    fltBar.append(b);
  }

  function clearPhoto() {
    chosenBlob = null;
    chosenUrl = '';
    previewImg.src = '';
    previewWrap.hidden = true;
    fltBar.hidden = true;
  }

  function useBlob(blob, locHint = '') {
    if (!blob) return;
    chosenBlob = blob;
    chosenUrl = URL.createObjectURL(blob);
    urls.push(chosenUrl);
    previewImg.src = chosenUrl;
    previewImg.style.filter = filterCss(chosenFlt);
    previewWrap.hidden = false;
    fltBar.hidden = false;
    if (locHint && !locInput.value.trim()) locInput.value = locHint;
  }

  const fileInput = h('input', {
    type: 'file', accept: 'image/*', hidden: true,
    onchange: () => {
      const f = fileInput.files?.[0];
      fileInput.value = '';
      if (f) { sfx('ui_click'); useBlob(f); }
    },
  });

  const albumStrip = h('div', { className: 'fdAlbum' });
  (async () => {
    const items = (await photos.local()).filter((p) => p.kind !== 'video' && p.blob).slice(0, 14);
    if (!items.length) {
      albumStrip.replaceChildren(h('p', { className: 'fdNote', textContent: '사내폰 카메라로 사진을 찍으면 여기서 바로 고를 수 있어요.' }));
      return;
    }
    const btns = items.map((p) => {
      const u = URL.createObjectURL(p.blob);
      urls.push(u);
      const locText = [p.floor, p.room].filter(Boolean).join(' ');
      return h('button', {
        type: 'button',
        className: 'fdThumb',
        title: locText || '사진첩 사진',
        onclick: () => { sfx('ui_click'); useBlob(p.blob, locText); },
      }, h('img', { src: u, alt: locText || '사진' }));
    });
    albumStrip.replaceChildren(...btns);
  })();

  const locInput = h('input', { type: 'text', maxLength: 28, value: curLocation(G), placeholder: '위치 태그 (예: 2F 전략기획실, RF 옥상)' });
  const locRow = h('div', { className: 'fdLocRow' },
    h('span', { className: 'fdLocPin', textContent: '📍' }),
    locInput,
    h('button', { type: 'button', className: 'quiet', textContent: '현재 위치', onclick: () => { sfx('ui_click'); locInput.value = curLocation(G); } }),
  );

  const ta = h('textarea', { rows: 4, maxLength: 300, placeholder: '사옥에서의 순간을 남겨 보세요. (#해시태그 가능)' });
  const tagBar = h('div', { className: 'fdQuickTags' }, ...TAGS.map((t) =>
    h('button', {
      type: 'button',
      textContent: t,
      onclick: () => {
        sfx('ui_click');
        const cur = ta.value;
        if (!cur.includes(t)) ta.value = (cur ? `${cur.trimEnd()} ` : '') + t;
        ta.focus();
      },
    }),
  ));

  const errEl = h('p', { className: 'err', role: 'alert', hidden: true });
  const submitBtn = h('button', { type: 'button', className: 'main fdSubmit', textContent: '피드 올리기', onclick: submit });

  async function submit() {
    if (busy) return;
    if (!ta.value.trim() && !chosenBlob) {
      errEl.textContent = '사진이나 글을 하나 이상 입력해 주세요.';
      errEl.hidden = false;
      return;
    }
    busy = true;
    errEl.hidden = true;
    submitBtn.disabled = true;
    submitBtn.textContent = '올리는 중...';
    const res = await F.publish({ text: ta.value, loc: locInput.value, flt: chosenFlt, photoBlob: chosenBlob });
    busy = false;
    submitBtn.disabled = false;
    submitBtn.textContent = '피드 올리기';
    if (res.error) {
      errEl.textContent = res.error;
      errEl.hidden = false;
      return;
    }
    sfx('stamp');
    toast('사옥피드에 새 글을 올렸어요!');
    back();
  }

  const el = h('div', { className: 'fdCompose' },
    previewWrap,
    fltBar,
    h('div', { className: 'fdPickBar' },
      h('button', { type: 'button', onclick: () => { sfx('ui_click'); fileInput.click(); } }, icon('image'), h('span', { textContent: '사진 불러오기' })),
      h('button', { type: 'button', onclick: () => { sfx('ui_click'); ctx.go('camera'); } }, icon('camera'), h('span', { textContent: '바로 찍기' })),
      fileInput,
    ),
    h('p', { className: 'fdLabel', textContent: '최근 찍은 사내폰 사진' }),
    albumStrip,
    locRow,
    ta,
    tagBar,
    errEl,
    submitBtn,
  );

  return {
    el,
    title: '새 사옥피드',
    close() { for (const u of urls) URL.revokeObjectURL(u); },
  };
}

/* ── 피드 목록 화면 ── */
export default function feedApp(ctx, arg) {
  if (arg?.compose) return compose(ctx);

  const { G, go, sfx } = ctx;
  const F = G.feed;
  F.open();

  let tab = arg?.tab || 'all'; // 'all' | 'photo' | 'mine'
  let activeTag = arg?.tag || '';
  const openCmts = new Set();
  const cmtDrafts = new Map();
  const listEl = h('div', { className: 'fdList' });
  const moreBtn = h('button', { type: 'button', className: 'fdMore', textContent: '더 보기', onclick: () => F.older() });
  const tagBanner = h('div', { className: 'fdFilterBar', hidden: true });
  const lightBox = h('div', { className: 'fdZoom', hidden: true, onclick: () => { lightBox.hidden = true; } });

  const tabBar = h('div', { className: 'fdTabs' },
    ...[['all', '전체'], ['photo', '사진만'], ['mine', '내 피드']].map(([k, label]) =>
      h('button', {
        type: 'button',
        'data-tab': k,
        className: tab === k ? 'on' : '',
        textContent: label,
        onclick: () => {
          sfx('ui_click');
          tab = k;
          for (const b of tabBar.children) b.classList.toggle('on', b.dataset.tab === k);
          render();
        },
      }),
    ),
  );

  function setTag(t) {
    sfx('ui_click');
    activeTag = activeTag === t ? '' : t;
    render();
  }

  function makeCard(p) {
    const mine = F.mine(p);
    const fltLabel = FEED_FILTERS.find((x) => x.id === p.flt && x.id !== 'none')?.name || '';
    const head = h('header', { className: 'fdCardHead' },
      h('div', { className: 'fdAuthor' },
        h('b', { textContent: p.name }),
        h('small', { textContent: badge(p) }),
      ),
      h('div', { className: 'fdMeta' },
        p.loc && h('span', { className: 'fdLoc', textContent: `📍 ${p.loc}` }),
        h('time', { textContent: relTime(p.at) }),
        mine && h('button', {
          type: 'button', className: 'fdDel', 'aria-label': '삭제',
          onclick: () => {
            sfx('ui_click');
            if (confirm('이 피드를 삭제할까요?')) F.remove(p.id);
          },
        }, icon('trash')),
      ),
    );

    let media = null;
    if (p.pic) {
      const url = F.picUrl(p.pic);
      const img = url ? h('img', {
        src: url, alt: p.m || '사옥피드 사진', loading: 'lazy',
        onclick: () => {
          lightBox.replaceChildren(h('img', { src: url, alt: '확대 사진' }));
          lightBox.hidden = false;
        },
      }) : h('div', { className: 'fdPicWait', textContent: '사진 불러오는 중…' });
      media = h('div', { className: 'fdMedia' }, img, fltLabel && h('em', { className: 'fdFltTag', textContent: fltLabel }));
    }

    const body = p.m ? h('p', { className: 'fdCaption' }, renderCaption(p.m, setTag)) : null;

    const liked = !!p.me;
    const likeBtn = h('button', {
      type: 'button',
      className: `fdAct${liked ? ' on' : ''}`,
      onclick: () => {
        const on = F.like(p.id);
        sfx(on ? 'chat_pop' : 'ui_click');
      },
    }, icon(liked ? 'heartFill' : 'heart'), h('span', { textContent: String(p.lk || 0) }));

    const isOpen = openCmts.has(p.id);
    const cmtBtn = h('button', {
      type: 'button',
      className: `fdAct${isOpen ? ' open' : ''}`,
      onclick: () => {
        sfx('ui_click');
        if (openCmts.has(p.id)) openCmts.delete(p.id);
        else { openCmts.add(p.id); F.loadComments(p.id); }
        render();
      },
    }, icon('talk'), h('span', { textContent: String(p.cm || 0) }));

    const actBar = h('div', { className: 'fdActs' }, likeBtn, cmtBtn);

    let cmtSec = null;
    if (isOpen) {
      const box = F.commentsOf(p.id);
      const inp = h('input', {
        type: 'text', maxLength: 200, value: cmtDrafts.get(p.id) || '', placeholder: '댓글 남기기...', autocomplete: 'off',
        oninput: () => cmtDrafts.set(p.id, inp.value),
      });
      const form = h('form', {
        className: 'fdCmtForm',
        onsubmit: async (e) => {
          e.preventDefault();
          const v = inp.value.trim();
          if (!v) return;
          inp.disabled = true;
          const res = await F.comment(p.id, v);
          inp.disabled = false;
          if (res.error) return toast(res.error);
          sfx('chat_pop');
          cmtDrafts.delete(p.id);
          inp.value = '';
        },
      }, inp, h('button', { type: 'submit', 'aria-label': '등록' }, icon('send')));

      const rows = box.state === 'loading' && !box.list.length
        ? [h('p', { className: 'fdNote', textContent: '댓글을 불러오는 중...' })]
        : !box.list.length
          ? [h('p', { className: 'fdNote', textContent: '첫 댓글을 남겨 보세요.' })]
          : box.list.map((c) => h('li', {},
              h('b', { textContent: c.name }),
              h('span', { textContent: c.m }),
              (c.by === G.me?.prof?.id || mine) && h('button', {
                type: 'button', className: 'fdCmtDel', 'aria-label': '댓글 삭제',
                onclick: () => { sfx('ui_click'); F.removeComment(p.id, c.id); },
              }, '×'),
            ));

      cmtSec = h('div', { className: 'fdCmts' }, h('ul', {}, ...rows), form);
    }

    return h('article', { className: 'fdCard' }, head, media, body, actBar, cmtSec);
  }

  function render() {
    F.look();
    let items = F.list;
    if (tab === 'photo') items = items.filter((p) => !!p.pic);
    else if (tab === 'mine') items = items.filter((p) => F.mine(p));
    if (activeTag) {
      const low = activeTag.toLowerCase();
      items = items.filter((p) => (p.m || '').toLowerCase().includes(low));
      tagBanner.replaceChildren(
        h('span', { textContent: `${activeTag} 태그 모아보기 (${items.length})` }),
        h('button', { type: 'button', textContent: '해제', onclick: () => setTag('') }),
      );
      tagBanner.hidden = false;
    } else {
      tagBanner.hidden = true;
    }

    if (F.state === 'loading' && !items.length) {
      listEl.replaceChildren(h('p', { className: 'dvWait', textContent: '사옥피드를 불러오는 중이에요...' }));
    } else if (!items.length) {
      listEl.replaceChildren(h('div', { className: 'blank' },
        icon('camera'),
        h('strong', { textContent: activeTag ? `${activeTag} 글이 없어요` : '아직 올라온 피드가 없어요' }),
        h('p', { textContent: '사내폰 카메라로 찍은 사진이나 오늘의 사옥 이야기를 첫 번째로 올려 보세요!' }),
        h('button', { type: 'button', className: 'main', textContent: '첫 피드 올리기', onclick: () => go('feed', { compose: 1 }) }),
      ));
    } else {
      listEl.replaceChildren(...items.map(makeCard));
    }

    moreBtn.hidden = !F.more || F.state === 'loading';
    moreBtn.disabled = F.tail === 'loading';
    moreBtn.textContent = F.tail === 'loading' ? '불러오는 중...' : '이전 피드 더 보기';
  }

  render();

  const el = h('div', { className: 'fdRoot' },
    G.net.solo && h('p', { className: 'fdSolo', textContent: '혼자 보기 모드: 피드는 이 브라우저에만 저장돼요.' }),
    tabBar,
    tagBanner,
    listEl,
    moreBtn,
    lightBox,
  );

  return {
    el,
    title: '사옥피드',
    acts: [['plus', '새 피드', () => go('feed', { compose: 1 })]],
    on: { feed: () => render() },
  };
}
