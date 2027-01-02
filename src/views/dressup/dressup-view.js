import { pages } from '../../core/pages.js';
import { beadSizes, sendOutfit } from '../outfit-transfer.js';
/**
 * 梦幻换装屋（#/dressup）· 贴图版：
 * 用透明贴图精灵（img + CSS 绝对定位）叠出小仙女：背景 → 发型与脸 → 服装与身体 → 头饰 → 配饰；
 * 仅导出 PNG 时使用离屏 Canvas。
 * 玩法：按主题搭出造型 → 满足要求后走上舞台走秀得灵感星 → 灵感星解锁新单品；
 * 答对灵感题（语数英题库）也能 +1 灵感星。进度存入 /api/game-state/dressup。
 */
import { clear, el } from '../../core/dom.js';
import { SUBJECT_NAMES } from '../../core/labels.js';
import { createQuizCard } from '../../core/quiz-card.js';
import { createQuestionDeck, loadQuestionBank, reportQuestionResult } from '../../core/question-pool.js';
import { loadGameState, saveGameState } from '../../core/game-state.js';
import {
  CATEGORY_LIST,
  ITEMS,

  THEMES,
  THEME_IDS,
  getItem,
  getTheme,
  itemsOfCategory
} from './items.js';
import {
  THEME_REWARD,
  awardAnswer,
  checkRunway,
  completedThemeCount,
  completeRunway,
  createDressupState,
  equipItem,
  isUnlocked,
  normalizeDressupState,
  themeState,
  unlockItem
} from './logic.js';
import { STAGE, LAYER_ORDER, layerOffsetPx } from './layout.js';

const GAME_ID = 'dressup';
const WALK_DURATION = 2.6;
const POSE_DURATION = 1.4;
const RUNWAY_DURATION = WALK_DURATION + POSE_DURATION;


const pctX = (px) => `${((px / STAGE.width) * 100).toFixed(3)}%`;
const pctY = (px) => `${((px / STAGE.height) * 100).toFixed(3)}%`;

export function mountDressup(root, ctx) {
  let destroyed = false;
  let ready = false;
  let state = createDressupState();
  let deck = null;
  let bankError = null;

  let activeThemeId = THEMES[0].id;
  let activeCategory = 'dress';
  let runway = null; // { startedAt, themeId }
  let result = null; // { themeId, firstTime, reward, stars, completedThemes, allDone }
  let runwayTimers = [];
  let toastTimer = null;
  let shakeTimers = new Map();
  let gainTimers = [];
  let popTimers = new Map();
  let burstTimer = null;
  let lastStars = null;

  let itemButtons = new Map();
  const quizCard = createQuizCard({ audio: ctx.audio });

  document.body.classList.add('dressup-page');

  /* ------------------------------------------------------------------ */
  /* 顶栏与整体结构                                                      */
  /* ------------------------------------------------------------------ */

  const soundText = el('span', {}, ctx.settings.sound ? '音效 开' : '音效 关');
  const soundButton = el(
    'button',
    {
      type: 'button',
      class: 'sound-toggle',
      'aria-pressed': String(ctx.settings.sound),
      'aria-label': '开关音效',
      onclick: () => {
        const next = !ctx.settings.sound;
        ctx.updateSettings({ sound: next });
        if (next) ctx.audio.play('click');
        soundButton.setAttribute('aria-pressed', String(ctx.settings.sound));
        soundText.textContent = ctx.settings.sound ? '音效 开' : '音效 关';
      }
    },
    el('span', { class: 'sound-dot', 'aria-hidden': 'true' }),
    soundText
  );

  const topbar = el(
    'header',
    { class: 'topbar topbar--wide topbar--compact dressup-topbar' },
    el('a', { class: 'back-link', href: '#/' }, '← 返回首页'),
    el('span', { class: 'topbar-center' }, '梦幻换装屋'),
    el('div', { class: 'topbar-right' }, soundButton)
  );

  const starsEl = el('b', {}, '0');
  const themesEl = el('b', {}, `0/${THEMES.length}`);
  const itemsEl = el('b', {}, `0/${ITEMS.filter(item=>item.sprite).length}`);

  const starChip = el(
    'span',
    { class: 'dressup-chip dressup-chip--star' },
    el('span', { class: 'chip-icon', 'aria-hidden': 'true' }, '✨'),
    el('span', { class: 'chip-label' }, '灵感星'),
    starsEl
  );
  const themeChip = el(
    'span',
    { class: 'dressup-chip dressup-chip--theme' },
    el('span', { class: 'chip-icon', 'aria-hidden': 'true' }, '🎬'),
    el('span', { class: 'chip-label' }, '完成主题'),
    themesEl
  );
  const itemsChip = el(
    'span',
    { class: 'dressup-chip dressup-chip--items' },
    el('span', { class: 'chip-icon', 'aria-hidden': 'true' }, '👗'),
    el('span', { class: 'chip-label' }, '单品'),
    itemsEl
  );

  const inspirationButton = el(
    'button',
    {
      type: 'button',
      class: 'dressup-quiz-btn',
      onclick: () => askInspiration()
    },
    el('span', { class: 'quiz-btn-icon', 'aria-hidden': 'true' }, '💡'),
    '灵感答题 +✨'
  );

  /* ---- 舞台：全部是 <img> 贴图图层，绝对定位叠放 ---- */
  const bgImg = el('img', {
    class: 'stage-bg',
    alt: '',
    'aria-hidden': 'true',
    draggable: 'false',
    decoding: 'async'
  });

  const layerImgs = {};
  for (const name of LAYER_ORDER) {
    layerImgs[name] = el('img', {
      class: `stage-layer stage-layer--${name}`,
      alt: '',
      'aria-hidden': 'true',
      draggable: 'false',
      decoding: 'async',
      hidden: true
    });
  }

  const actor = el('div', { class: 'stage-actor' }, ...LAYER_ORDER.map(name => layerImgs[name]));

  const burstEl = el(
    'div',
    { class: 'stage-burst', 'aria-hidden': 'true' },
    ...['✦', '✨', '✦', '✨', '✦', '✨'].map((glyph, index) =>
      el('span', { class: `burst-star burst-star--${index + 1}` }, glyph)
    )
  );

  const stageEl = el(
    'div',
    {
      class: 'doll-stage',
      role: 'img',
      'aria-label': '换装舞台：展示小仙女当前的发型、服装、头饰、配饰和背景'
    },
    bgImg,
    actor,
    burstEl
  );

  const stageChipEl = el('div', { class: 'stage-chip' }, '');
  const stageLoadingEl = el('div', { class: 'stage-loading' }, '正在打开衣柜…');
  const stageBadgeEl = el('div', { class: 'stage-badge', hidden: true }, '✨ 走秀进行中');

  const stageFrame = el(
    'div',
    { class: 'stage-frame' },
    stageEl,
    el('span', { class: 'stage-sparkle stage-sparkle--a', 'aria-hidden': 'true' }, '✦'),
    el('span', { class: 'stage-sparkle stage-sparkle--b', 'aria-hidden': 'true' }, '✦'),
    stageChipEl,
    stageBadgeEl,
    stageLoadingEl
  );

  const showResultEl = el('div', { class: 'show-result', role: 'status', 'aria-live': 'polite', hidden: true });

  const exportButtons = [
    ['scene', '📷 导出穿搭图片'],
    ['transparent', '下载无背景图'],
    ['beads', '去拼豆']
  ].map(([mode,label]) => el('button', {
    type: 'button', class: 'dressup-export', disabled: true,
    onclick: event => {
      if (mode !== 'beads') return exportOutfit(mode,event.currentTarget,label);
      sizeForm.elements.namedItem('size').value = String(beadSizes[0][0]);
      sizeDialog.showModal();
    }
  },label));

  const sizeForm = el('form', {
    onsubmit: event => {
      event.preventDefault();
      const size = Number(new FormData(sizeForm).get('size'));
      sizeDialog.close();
      exportOutfit('beads',exportButtons[2],'去拼豆',size);
    }
  },
    el('h2', { id:'outfit-size-title' }, '想拼多大的图？'),
    el('p', {}, '第一次试试 20 格吧！长边格子越多，衣服越清楚，需要的豆子也越多。'),
    el('div', { class:'outfit-sizes' }, beadSizes.map(([size,name]) =>
      el('label', {},
        el('input', {type:'radio', name:'size', value:String(size)}),
        el('span', {}, name, el('strong', {}, size+' 格'))
      )
    )),
    el('div', {class:'dressup-exports'},
      el('button', {class:'dressup-export',type:'button',onclick:()=>sizeDialog.close()}, '继续换装'),
      el('button', {class:'dressup-export',type:'submit'}, '开始拼豆')
    )
  );
  const sizeDialog = el('dialog', {class:'outfit-size-dialog','aria-labelledby':'outfit-size-title'},sizeForm);

  async function exportOutfit(mode,button,label,size) {
    if (!ready || destroyed || button.disabled) return;
    exportButtons.forEach(btn => { btn.disabled = true; });
    button.textContent = '生成中…';
    try {
      // 固定点击时的搭配，避免换装动画、提示和走秀缩放进入图片。
      const layers = mode === 'scene' ? ['background', ...LAYER_ORDER] : LAYER_ORDER;
      const items = layers.map(key => getItem(state.outfit[key])).filter(item => item?.sprite);
      const images = await Promise.all(items.map(async item => {
        const image = new Image();
        image.src = item.sprite;
        await image.decode();
        return image;
      }));
      if (destroyed) return;
      const canvas = document.createElement('canvas');
      const { width, height } = STAGE;
      canvas.width = width * 3;
      canvas.height = height * 3;
      const brush = canvas.getContext('2d');
      brush.scale(3, 3);
      brush.imageSmoothingQuality = 'high';
      if (mode === 'scene') {
        brush.fillStyle = '#fff7fb';
        brush.fillRect(0, 0, width, height);
      }
      items.forEach(({ category, fit }, index) => {
        const image = images[index];
        if (category === 'background') {
          const scale = Math.max(width / image.width, height / image.height);
          const w = image.width * scale;
          const h = image.height * scale;
          brush.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
        } else {
          const offset = layerOffsetPx(category) * width / stageEl.clientWidth;
          brush.drawImage(image, fit.x, fit.y + offset, fit.w, fit.h || fit.w * image.height / image.width);
        }
      });
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (destroyed) return;
      if (!blob) throw new Error('PNG 编码失败');
      if (mode === 'beads') return sendOutfit(blob,size);
      const url = URL.createObjectURL(blob);
      const suffix = mode === 'scene' ? '.png' : '-透明.png';
      const link = el('a', { href: url, download: '梦幻换装屋-' + items.find(item => item.category === 'dress').name + suffix });
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      console.error(error);
      if (!destroyed) showToast('图片生成失败，请稍后再试');
    } finally {
      exportButtons.forEach(btn => { btn.disabled = false; });
      button.textContent = label;
    }
  }

  const stagePanel = el(
    'section',
    { class: 'stage-panel', 'aria-label': '换装舞台' },
    stageFrame,
    el('div', { class: 'dressup-exports' }, exportButtons),
    sizeDialog,
    showResultEl
  );

  const pager = el('div', { class: 'show-pager' });
  const themeTabsEl = el('div', { class: 'theme-tabs', role: 'group', 'aria-label': '穿搭主题' });
  const themeDetailEl = el('div', { class: 'theme-detail' });

  const themePanel = el(
    'section',
    { class: 'theme-panel', 'aria-label': '穿搭主题' },
    el(
      'div',
      { class: 'panel-head' },
      el('h2', { class: 'panel-title' }, el('span', { 'aria-hidden': 'true' }, '👗'), ' 穿搭主题'),
      el('span', { class: 'panel-note' }, '满足要求 → 走秀 → 灵感星')
    ),
    pager,
    themeTabsEl,
    themeDetailEl
  );

  const wardrobeTabsEl = el('div', { class: 'wardrobe-tabs', role: 'tablist', 'aria-label': '衣柜部位' });
  const indices={}; const gridHost=el("div"); const wardrobeGridEl = el('div', { class: 'wardrobe-grid' });

  const wardrobePanel = el(
    'section',
    { class: 'wardrobe-panel', 'aria-label': '衣柜' },
    el(
      'div',
      { class: 'panel-head' },
      el('h2', { class: 'panel-title' }, el('span', { 'aria-hidden': 'true' }, '🎀'), ' 衣柜'),
      el('span', { class: 'panel-note' }, '点一下就能换装；带 🔒 的需要灵感星解锁')
    ),
    wardrobeTabsEl,
    gridHost
  );

  const toastEl = el('div', { class: 'dressup-toast', role: 'status', 'aria-live': 'polite', hidden: true }, '');

  const main = el(
    'main',
    { class: 'dressup-main' },
    el(
      'div',
      { class: 'dressup-hud' },
      el(
        'div',
        { class: 'dressup-intro' },
        el('h1', { class: 'dressup-heading' }, el('span', { class: 'heading-sparkle', 'aria-hidden': 'true' }, '✦'), '梦幻换装屋'),
        el('p', { class: 'dressup-sub' }, '按主题搭出漂亮造型，走上舞台走秀；答对灵感题、解锁新单品，把衣柜装得满满的。')
      ),
      el('div', { class: 'dressup-resources' }, starChip, themeChip, itemsChip, inspirationButton)
    ),
    el('div', { class: 'dressup-layout' }, stagePanel, el('div', { class: 'control-panel' }, themePanel, wardrobePanel)),
    toastEl
  );

  clear(root);
  root.append(topbar, main);

  /* ------------------------------------------------------------------ */
  /* 提示与持久化                                                        */
  /* ------------------------------------------------------------------ */

  function showToast(text, duration = 2600) {
    toastEl.textContent = text;
    toastEl.hidden = false;
    toastEl.classList.remove('is-pop');
    void toastEl.offsetWidth;
    toastEl.classList.add('is-pop');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
      toastTimer = null;
    }, duration);
  }

  function persist() {
    saveGameState(GAME_ID, state);
  }

  /** 灵感星变多时：数字弹一下 + 飘出「+N」 */
  function popStars(amount) {
    if (amount <= 0) return;
    starChip.classList.remove('is-bump');
    void starChip.offsetWidth;
    starChip.classList.add('is-bump');
    const gain = el('span', { class: 'star-gain', 'aria-hidden': 'true' }, `+${amount} ✨`);
    starChip.appendChild(gain);
    gainTimers.push(
      setTimeout(() => {
        gain.remove();
        starChip.classList.remove('is-bump');
      }, 1500)
    );
  }

  function updateHud() {
    const previous = lastStars;
    starsEl.textContent = String(state.stars);
    themesEl.textContent = `${completedThemeCount(state)}/${THEMES.length}`;
    itemsEl.textContent = `${state.unlocked.filter(id=>getItem(id)?.sprite).length}/${ITEMS.filter(item=>item.sprite).length}`;
    if (previous !== null && state.stars > previous) popStars(state.stars - previous);
    lastStars = state.stars;
  }

  /* ------------------------------------------------------------------ */
  /* 舞台贴图渲染                                                        */
  /* ------------------------------------------------------------------ */

  function fitStyle(fit, category) {
    return {
      left: pctX(fit.x),
      top: pctY(fit.y),
      marginTop: `${layerOffsetPx(category)}px`,
      width: pctX(fit.w),
      height: fit.h ? pctY(fit.h) : 'auto'
    };
  }

  function popLayer(name) {
    const img = layerImgs[name];
    if (!img || img.hidden) return;
    img.classList.remove('is-pop');
    void img.offsetWidth;
    img.classList.add('is-pop');
    if (popTimers.has(name)) clearTimeout(popTimers.get(name));
    popTimers.set(
      name,
      setTimeout(() => {
        img.classList.remove('is-pop');
        popTimers.delete(name);
      }, 480)
    );
  }

  /** 按当前搭配刷新舞台上的所有图层；popCategory 指定刚刚换上的部位，会做一次弹出动画 */
  function renderStage(popCategory = null) {
    for (const name of LAYER_ORDER) {
      const item = getItem(state.outfit[name]);
      const img = layerImgs[name];
      if (!item || !item.fit) {
        img.hidden = true;
        img.removeAttribute('src');
        img.classList.remove('is-pop');
        continue;
      }
      const src = `${item.sprite}`;
      if (img.getAttribute('src') !== src) img.src = src;
      img.hidden = false;
      Object.assign(img.style, fitStyle(item.fit, name));
      img.alt = '';
    }

    const bg = getItem(state.outfit.background);
    if (bg && bg.sprite) {
      const src = `${bg.sprite}`;
      if (bgImg.getAttribute('src') !== src) bgImg.src = src;
      bgImg.hidden = false;
    } else {
      bgImg.hidden = true;
    }

    if (popCategory) popLayer(popCategory);
  }

  /** 换装 / 解锁时舞台迸出小星星（纯 CSS 动画） */
  function startBurst() {
    stageEl.classList.remove('is-burst');
    void stageEl.offsetWidth;
    stageEl.classList.add('is-burst');
    if (burstTimer) clearTimeout(burstTimer);
    burstTimer = setTimeout(() => {
      stageEl.classList.remove('is-burst');
      burstTimer = null;
    }, 850);
  }

  /* ------------------------------------------------------------------ */
  /* 渲染：舞台标签 / 主题面板 / 衣柜 / 走秀结果                          */
  /* ------------------------------------------------------------------ */

  function renderStageChip() {
    const theme = getTheme(activeThemeId) ?? THEMES[0];
    const st = themeState(state, activeThemeId);
    if (runway) {
      stageChipEl.textContent = `✨ 正在走秀 · ${theme.name}`;
      stageChipEl.classList.add('is-runway');
      stageBadgeEl.hidden = false;
    } else {
      stageChipEl.textContent = `${theme.icon} ${theme.name} · ${st.metCount}/${st.total}${st.completed ? ' · 已走秀' : ''}`;
      stageChipEl.classList.remove('is-runway');
      stageBadgeEl.hidden = true;
    }
    stageBadgeEl.textContent = '✨ 走秀进行中';
  }

  function renderThemeTabs() {
    const page = Math.floor(THEME_IDS.indexOf(activeThemeId) / 4);
    const pages = Math.ceil(THEMES.length / 4);
    const pageButton = (delta, label) => el('button', {
      type: 'button', disabled: page + delta < 0 || page + delta >= pages || Boolean(runway),
      onclick: () => selectTheme(THEME_IDS[(page + delta) * 4])
    }, label);
    pager.replaceChildren(pageButton(-1, '‹ 上一页'), el('span', {}, `第 ${page + 1} / ${pages} 页`), pageButton(1, '下一页 ›'));
    themeTabsEl.replaceChildren(
      ...THEMES.slice(page * 4, page * 4 + 4).map((theme) => {
        const st = themeState(state, theme.id);
        const active = theme.id === activeThemeId;
        const metaText = st.completed ? '已走秀' : `${st.metCount}/${st.total} 已满足`;
        return el(
          'button',
          {
            type: 'button',
            class: `theme-tab${active ? ' is-active' : ''}${st.completed ? ' is-done' : ''}`,
            dataset: { theme: theme.id },
            'aria-pressed': String(active),
            'aria-label': `${theme.name}，${metaText}`,
            onclick: () => selectTheme(theme.id)
          },
          el('span', { class: 'theme-tab-icon', 'aria-hidden': 'true' }, theme.icon),
          el(
            'span',
            { class: 'theme-tab-body' },
            el('span', { class: 'theme-tab-name' }, theme.name),
            el(
              'span',
              { class: 'theme-tab-meta' },
              el(
                'span',
                { class: 'theme-tab-dots', 'aria-hidden': 'true' },
                st.items.map((entry) => el('i', { class: `dot${entry.met ? ' is-on' : ''}` }))
              ),
              metaText
            )
          ),
          st.completed ? el('span', { class: 'theme-tab-check', 'aria-hidden': 'true' }, '✓') : null
        );
      })
    );
  }

  function renderThemeDetail() {
    const theme = getTheme(activeThemeId) ?? THEMES[0];
    const st = themeState(state, activeThemeId);
    const running = Boolean(runway);
    const missingCount = st.total - st.metCount;
    const percent = st.total > 0 ? Math.round((st.metCount / st.total) * 100) : 0;

    const reward = theme.reward ?? THEME_REWARD;
    const cost = theme.requirements.reduce((sum, { itemId }) =>
      itemId && !isUnlocked(state, itemId) ? sum + getItem(itemId).price : sum, 0);
    let buttonText;
    if (running) buttonText = '✨ 正在走秀…';
    else if (st.completed) buttonText = '✨ 再走一次秀';
    else if (!st.complete) buttonText = `还差 ${missingCount} 项要求`;
    else buttonText = `✨ 走上舞台走秀（+${reward} 灵感星）`;

    let hintText;
    if (running) hintText = '小仙女正在舞台上，等一等她摆好造型～';
    else if (st.completed) hintText = '首通奖励已领取，换上喜欢的搭配就能无限次走秀！';
    else if (st.complete) {
      hintText = `全部要求都满足啦！首通可得 ${reward} 颗灵感星。`;
    } else {
      hintText = theme.reward ? (cost > state.stars ? `还差 ${cost - state.stars} 颗星，去灵感答题吧！` : `点击要求找单品 · 还需花费 ${cost} 星`) : `小提示：${st.missingLabels[0]}`;
    }

    themeDetailEl.replaceChildren(
      el(
        'div',
        { class: 'theme-detail-head' },
        el('span', { class: 'theme-detail-icon', 'aria-hidden': 'true' }, theme.icon),
        el(
          'div',
          { class: 'theme-detail-text' },
          el('h3', { class: 'theme-name' }, theme.name),
          el('p', { class: 'theme-desc' }, theme.reward ? `${theme.desc} · 首通 +${reward} 星` : theme.desc)
        ),
        st.completed ? el('span', { class: 'theme-done-badge' }, '已走秀 ✓') : null
      ),
      el(
        'div',
        { class: 'req-progress' },
        el(
          'div',
          {
            class: 'req-progress-bar',
            role: 'progressbar',
            'aria-label': '要求完成度',
            'aria-valuemin': 0,
            'aria-valuemax': st.total,
            'aria-valuenow': st.metCount
          },
          el('span', { class: 'req-progress-fill', style: { width: `${percent}%` } })
        ),
        el('span', { class: 'req-progress-text' }, `${st.metCount}/${st.total}`)
      ),
      el(
        'ul',
        { class: 'req-list', 'aria-label': '穿搭要求' },
        st.items.map((entry, index) =>
          el(
            'li',
            { class: `req-item${entry.met ? ' is-met' : ''}` },
            el('span', { class: 'req-mark', 'aria-hidden': 'true' }, entry.met ? '✓' : ''),
            el(
              'span',
              { class: 'req-body' },
              theme.requirements[index].itemId && !entry.met
                ? el('button', {
                    type: 'button', class: 'req-label find-piece', disabled: running,
                    onclick: () => {
                      activeCategory = entry.category;
                      renderWardrobe();
                      const card = itemButtons.get(theme.requirements[index].itemId);
                      card.focus({ preventScroll: true });
                      card.scrollIntoView({ block: 'nearest' });
                      popItemCard(theme.requirements[index].itemId, 'is-pop');
                    }
                  }, entry.label + ' ›')
                : el('span', { class: 'req-label' }, entry.label),
              el('span', { class: 'req-current' }, `当前：${entry.item ? entry.item.name : '—'}`)
            ),
            entry.met ? el('span', { class: 'req-sparkle', 'aria-hidden': 'true' }, '✦') : null
          )
        )
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-accent runway-btn',
          disabled: !ready || running || (!st.complete && !st.completed),
          onclick: () => startRunway()
        },
        buttonText
      ),
      el('p', { class: 'runway-hint' }, hintText)
    );
  }

  function renderWardrobeTabs() {
    wardrobeTabsEl.replaceChildren(
      ...CATEGORY_LIST.map((category) => {
        const active = category.id === activeCategory;
        return el(
          'button',
          {
            type: 'button',
            role: 'tab',
            class: `wardrobe-tab${active ? ' is-active' : ''}`,
            'aria-selected': String(active),
            dataset: { category: category.id },
            onclick: () => {
              if (activeCategory === category.id) return;
              ctx.audio.unlock();
              ctx.audio.play('click');
              activeCategory = category.id;
              renderWardrobe();
            }
          },
          el('span', { class: 'wardrobe-tab-icon', 'aria-hidden': 'true' }, category.icon),
          category.name
        );
      })
    );
  }

  function renderWardrobeGrid() {
    itemButtons = new Map();
    const items = itemsOfCategory(activeCategory);
    wardrobeGridEl.replaceChildren(
      ...items.map((item) => {
        const owned = isUnlocked(state, item.id);
        const wearing = state.outfit[item.category] === item.id;
        const affordable = owned || state.stars >= item.price;
        const thumb = item.thumb
          ? el('img', {
              class: `item-thumb${item.category === 'background' ? ' item-thumb--bg' : ''}`,
              src: item.thumb,
              alt: '',
              'aria-hidden': 'true',
              loading: 'lazy',
              decoding: 'async',
              draggable: 'false'
            })
          : el('span', { class: 'item-thumb item-thumb--icon', 'aria-hidden': 'true' }, item.icon ?? '·');
        const metaText = owned ? (wearing ? '正在穿戴' : '已拥有') : `✨ ${item.price}`;
        const classes = ['item-card'];
        if (wearing) classes.push('is-wearing');
        if (!owned) classes.push('is-locked');
        if (!owned && affordable) classes.push('is-affordable');
        const button = el(
          'button',
          {
            type: 'button',
            class: classes.join(' '),
            dataset: { item: item.id },
            'aria-pressed': String(wearing),
            'aria-label': owned
              ? `${item.name}${wearing ? '，正在穿戴' : '，点击换上'}`
              : `${item.name}，未解锁，需要 ${item.price} 颗灵感星`,
            onclick: () => handleItemClick(item.id)
          },
          el(
            'span',
            { class: 'item-thumb-wrap' },
            thumb,
            wearing ? el('span', { class: 'item-badge', 'aria-hidden': 'true' }, '♥') : null,
            owned ? null : el('span', { class: 'item-lock', 'aria-hidden': 'true' }, '🔒')
          ),
          el('span', { class: 'item-name' }, item.name),
          el('span', { class: `item-meta${owned ? '' : ' is-price'}${!owned && !affordable ? ' is-short' : ''}` }, metaText)
        );
        itemButtons.set(item.id, button);
        return button;
      })
    );
    gridHost.replaceChildren(pages(wardrobeGridEl,8,indices[activeCategory]??={index:0}))
  }

  function renderWardrobe() {
    renderWardrobeTabs();
    renderWardrobeGrid();
  }

  function renderResult() {
    if (!result) {
      showResultEl.hidden = true;
      showResultEl.replaceChildren();
      return;
    }
    const { themeId, firstTime, reward, stars, allDone } = result;
    const theme = getTheme(themeId);
    showResultEl.hidden = false;
    const parts = [
      el(
        'div',
        { class: 'show-result-head' },
        el('span', { class: 'show-result-icon', 'aria-hidden': 'true' }, '🎉'),
        el(
          'div',
          { class: 'show-result-text' },
          el('p', { class: 'show-result-title' }, '走秀成功！'),
          el('p', { class: 'show-result-sub' }, `「${theme.icon} ${theme.name}」${firstTime ? '首次完成' : '又来走了一次秀'}`)
        )
      ),
      firstTime && el(
        'div',
        { class: 'show-result-stars', role: 'img', 'aria-label': '走秀评星：三颗星' },
        el('span', { class: 'star is-on', 'aria-hidden': 'true' }, '★'),
        el('span', { class: 'star is-on', 'aria-hidden': 'true' }, '★'),
        el('span', { class: 'star is-on', 'aria-hidden': 'true' }, '★')
      ),
      el(
        'p',
        { class: 'show-result-reward' },
        firstTime ? `获得 ${reward} 颗灵感星 ✨（现在共有 ${stars} 颗）` : `首通奖励已领取，当前共有 ${stars} 颗灵感星`
      ),
      allDone
        ? el('p', { class: 'show-result-alldone' }, '🏆 衣橱全收集，所有主题都走过秀啦！你就是换装小达人！')
        : null,
      el(
        'div',
        { class: 'show-result-actions' },
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn-accent show-next',
            onclick: () => {
              ctx.audio.play('click');
              const next = nextThemeId(themeId);
              result = null;
              selectTheme(next);
            }
          },
          '下一个主题 →'
        ),
        el(
          'button',
          {
            type: 'button',
            class: 'btn show-continue',
            onclick: () => {
              ctx.audio.play('click');
              result = null;
              renderResult();
            }
          },
          '继续搭配'
        )
      )
    ].filter(Boolean);
    showResultEl.replaceChildren(...parts);
  }

  function renderAll() {
    updateHud();
    renderStageChip();
    renderThemeTabs();
    renderThemeDetail();
    renderWardrobe();
    renderResult();
  }

  function nextThemeId(fromId) {
    const index = THEME_IDS.indexOf(fromId);
    if (index < 0) return THEME_IDS[0];
    const order = [...THEME_IDS.slice(index + 1), ...THEME_IDS.slice(0, index + 1)];
    return order.find(id => !state.themes[id].completed) ?? order[0];
  }

  /* ------------------------------------------------------------------ */
  /* 交互                                                                */
  /* ------------------------------------------------------------------ */

  function selectTheme(themeId) {
    if (!getTheme(themeId)) return;
    if (runway) return;
    ctx.audio.unlock();
    ctx.audio.play('click');
    activeThemeId = themeId;
    result = null;
    renderStageChip();
    renderThemeTabs();
    renderThemeDetail();
    renderResult();
  }

  function popItemCard(itemId, className) {
    const button = itemButtons.get(itemId);
    if (!button) return;
    button.classList.remove(className);
    void button.offsetWidth;
    button.classList.add(className);
  }

  function handleItemClick(itemId) {
    if (destroyed || !ready || runway) return;
    const item = getItem(itemId);
    if (!item) return;
    ctx.audio.unlock();

    if (!isUnlocked(state, itemId)) {
      const res = unlockItem(state, itemId);
      if (!res.ok) {
        ctx.audio.play('wrong');
        shakeItem(itemId);
        showToast(`还差 ${res.shortfall} 颗灵感星～ 去答几道灵感题攒一攒吧`);
        return;
      }
      equipItem(state, item.category, itemId);
      persist();
      result = null;
      renderAll();
      renderStage(item.category);
      startBurst();
      popItemCard(itemId, 'is-unlocking');
      ctx.audio.play('unlock');
      showToast(`✨ 解锁并换上了「${item.name}」！`, 2800);
      return;
    }

    if (state.outfit[item.category] === itemId) return;
    const res = equipItem(state, item.category, itemId);
    if (!res.ok) return;
    persist();
    result = null;
    ctx.audio.play('pop');
    renderAll();
    renderStage(item.category);
    startBurst();
    popItemCard(itemId, 'is-pop');
  }

  function shakeItem(itemId) {
    const button = itemButtons.get(itemId);
    if (!button) return;
    button.classList.remove('is-shaking');
    void button.offsetWidth;
    button.classList.add('is-shaking');
    if (shakeTimers.has(itemId)) clearTimeout(shakeTimers.get(itemId));
    shakeTimers.set(
      itemId,
      setTimeout(() => {
        button.classList.remove('is-shaking');
        shakeTimers.delete(itemId);
      }, 420)
    );
  }

  function clearRunwayTimers() {
    for (const timer of runwayTimers) clearTimeout(timer);
    runwayTimers = [];
  }

  function startRunway() {
    if (destroyed || !ready || runway) return;
    const check = checkRunway(state, activeThemeId);
    if (!check.ok) {
      ctx.audio.play('wrong');
      if (check.reason === 'requirements-unmet') {
        showToast(`还没有满足全部要求哦：${check.missing[0] ?? '再看看要求'}`);
      }
      return;
    }
    ctx.audio.unlock();
    ctx.audio.play('click');
    result = null;
    clearRunwayTimers();
    runway = { startedAt: performance.now() / 1000, themeId: activeThemeId };
    stageEl.classList.remove('is-runway');
    void stageEl.offsetWidth;
    stageFrame.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    stageEl.classList.add('is-runway');
    renderStageChip();
    renderThemeDetail();
    renderResult();
    runwayTimers.push(
      setTimeout(() => {
        if (!destroyed && runway) {
          ctx.audio.play('star');
          stageBadgeEl.textContent = '✨ 定格亮相';
          startBurst();
        }
      }, WALK_DURATION * 1000)
    );
    runwayTimers.push(
      setTimeout(() => {
        if (!destroyed) finishRunway();
      }, RUNWAY_DURATION * 1000 + 60)
    );
  }

  function finishRunway() {
    if (!runway) return;
    const themeId = runway.themeId;
    runway = null;
    stageEl.classList.remove('is-runway');
    clearRunwayTimers();
    const res = completeRunway(state, themeId);
    if (!res.ok) {
      renderAll();
      return;
    }
    persist();
    const theme = getTheme(themeId);
    result = {
      themeId,
      firstTime: res.firstTime,
      reward: res.reward,
      stars: res.stars,
      completedThemes: res.completedThemes,
      allDone: res.firstTime && res.completedThemes >= THEMES.length
    };
    ctx.audio.play('finish');
    renderAll();
    showToast(
      res.firstTime ? `🎉 走秀成功！首次完成「${theme.name}」+${res.reward} 灵感星` : `🎉 走秀成功！「${theme.name}」可以继续自由走秀啦！`,
      3200
    );
    if (res.firstTime && res.completedThemes >= THEMES.length) {
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        if (!destroyed) showToast(`🏆 衣橱全收集，所有主题都走过秀！你一共拥有 ${state.stars} 颗灵感星，太棒了！`, 4400);
      }, 3400);
    }
  }

  function askInspiration() {
    if (destroyed || !ready || runway || quizCard.isOpen) return;
    ctx.audio.unlock();
    ctx.audio.play('click');
    const question = deck?.next() ?? null;
    if (!question) {
      showToast(bankError ? '题库没读出来，暂时不能灵感答题，刷新页面再试试' : '题库里暂时没有题目');
      return;
    }
    const subjectName = SUBJECT_NAMES[question.subject] ?? '小';
    quizCard.open({
      question,
      kicker: '灵感答题',
      lead: `答对这道${subjectName}题，就能获得 1 颗灵感星 ✨，用来解锁衣柜里的新单品。`,
      dismissible: true,
      dismissLabel: '先不做',
      continueLabel: '收下灵感',
      onDone: (res) => {
        if (destroyed) return;
        reportQuestionResult(question, res.correct);
        const award = awardAnswer(state, res.correct);
        persist();
        updateHud();
        renderWardrobe();
        if (award.correct) {
          ctx.audio.play('star');
          showToast(`答对啦！灵感星 +1 ✨（现在共有 ${state.stars} 颗）`);
        } else {
          showToast('没关系，记住解析，下次再来拿灵感星～');
        }
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* 初始化                                                              */
  /* ------------------------------------------------------------------ */

  async function init() {
    try {
      const [saved, bank] = await Promise.all([
        loadGameState(GAME_ID, normalizeDressupState),
        loadQuestionBank().catch((error) => {
          bankError = error;
          return null;
        })
      ]);
      if (destroyed) return;
      state = saved;
      if (bank) {
        deck = createQuestionDeck(bank, { grade: ctx.settings.grade, editions: ctx.settings.editions });
        if (deck.total() === 0) bankError = new Error('当前年级暂无题目');
      }
    } catch (error) {
      if (destroyed) return;
      bankError = error;
    }
    if (destroyed) return;
    ready = true;
    exportButtons.forEach(btn => { btn.disabled = false; });
    stageLoadingEl.hidden = true;
    const firstIncomplete = THEMES.find((theme) => !state.themes[theme.id]?.completed);
    activeThemeId = firstIncomplete ? firstIncomplete.id : THEMES[0].id;
    lastStars = null; // 读档时的星星变化不算「获得」
    renderAll();
    renderStage();
    if (bankError) showToast('题库读取失败，灵感答题暂时不可用，刷新页面再试试', 3400);
  }

  updateHud();
  renderStageChip();
  renderThemeTabs();
  renderThemeDetail();
  renderWardrobe();
  renderStage();
  init();

  return {
    destroy() {
      destroyed = true;
      if (toastTimer) clearTimeout(toastTimer);
      if (burstTimer) clearTimeout(burstTimer);
      clearRunwayTimers();
      for (const timer of shakeTimers.values()) clearTimeout(timer);
      shakeTimers.clear();
      for (const timer of popTimers.values()) clearTimeout(timer);
      popTimers.clear();
      for (const timer of gainTimers) clearTimeout(timer);
      gainTimers = [];
      quizCard.destroy();
      document.body.classList.remove('qcard-open');
      document.body.classList.remove('dressup-page');
    }
  };
}
