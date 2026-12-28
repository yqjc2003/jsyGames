/**
 * 梦幻换装屋（#/dressup）：
 * 给小仙女换发型/裙子/配饰/鞋子/背景 → 实时判定主题穿搭要求 → 全部满足后走上舞台走秀得灵感星。
 * 灵感星可以解锁新单品；答对灵感题（语数英题库）也能 +1 灵感星。
 * 进度存入 /api/game-state/dressup。
 */
import { clear, el } from '../../core/dom.js';
import { SUBJECT_NAMES } from '../../core/labels.js';
import { createQuizCard } from '../../core/quiz-card.js';
import { createQuestionDeck, loadQuestionBank } from '../../core/question-pool.js';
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
import { DOLL_DESIGN, RUNWAY_DURATION, WALK_DURATION, drawDressupScene, renderItemThumb } from './scene.js';

const GAME_ID = 'dressup';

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

  let viewTime = 0;
  let rafId = null;
  let lastTs = 0;
  let canvasContext = null;
  let canvasDpr = 1;
  let reducedMotion = false;

  let itemButtons = new Map();
  let themeTabs = [];
  const quizCard = createQuizCard({ audio: ctx.audio });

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
  const itemsEl = el('b', {}, '0/27');

  const inspirationButton = el(
    'button',
    {
      type: 'button',
      class: 'dressup-quiz-btn',
      onclick: () => askInspiration()
    },
    el('span', { 'aria-hidden': 'true' }, '💡'),
    '灵感答题 +✨'
  );

  const canvas = el('canvas', {
    class: 'doll-canvas',
    role: 'img',
    'aria-label': '换装舞台：展示小仙女当前的发型、裙子、配饰、鞋子和背景'
  });
  const stageChipEl = el('div', { class: 'stage-chip' }, '');
  const stageLoadingEl = el('div', { class: 'stage-loading' }, '正在打开衣柜…');
  const stageBadgeEl = el('div', { class: 'stage-badge', hidden: true }, '✨ 走秀进行中');

  const stageFrame = el(
    'div',
    { class: 'stage-frame' },
    canvas,
    stageChipEl,
    stageBadgeEl,
    stageLoadingEl
  );

  const showResultEl = el('div', { class: 'show-result', role: 'status', 'aria-live': 'polite', hidden: true });

  const stagePanel = el(
    'section',
    { class: 'stage-panel', 'aria-label': '换装舞台' },
    stageFrame,
    showResultEl
  );

  const themeTabsEl = el('div', { class: 'theme-tabs', role: 'group', 'aria-label': '穿搭主题' });
  const themeDetailEl = el('div', { class: 'theme-detail' });

  const themePanel = el(
    'section',
    { class: 'theme-panel', 'aria-label': '穿搭主题' },
    el(
      'div',
      { class: 'panel-head' },
      el('h2', { class: 'panel-title' }, '👗 穿搭主题'),
      el('span', { class: 'panel-note' }, '满足要求 → 走秀 → 灵感星')
    ),
    themeTabsEl,
    themeDetailEl
  );

  const wardrobeTabsEl = el('div', { class: 'wardrobe-tabs', role: 'tablist', 'aria-label': '衣柜部位' });
  const wardrobeGridEl = el('div', { class: 'wardrobe-grid' });

  const wardrobePanel = el(
    'section',
    { class: 'wardrobe-panel', 'aria-label': '衣柜' },
    el(
      'div',
      { class: 'panel-head' },
      el('h2', { class: 'panel-title' }, '🎀 衣柜'),
      el('span', { class: 'panel-note' }, '点一下就能换装；带 🔒 的需要灵感星解锁')
    ),
    wardrobeTabsEl,
    wardrobeGridEl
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
        el('h1', { class: 'dressup-heading' }, '梦幻换装屋'),
        el('p', { class: 'dressup-sub' }, '按主题搭出漂亮造型，走上舞台走秀；答对灵感题、解锁新单品，把衣柜装得满满的。')
      ),
      el(
        'div',
        { class: 'dressup-resources' },
        el('span', { class: 'dressup-chip dressup-chip--star' }, el('span', { 'aria-hidden': 'true' }, '✨'), '灵感星', starsEl),
        el('span', { class: 'dressup-chip dressup-chip--theme' }, el('span', { 'aria-hidden': 'true' }, '🎬'), '完成主题', themesEl),
        el('span', { class: 'dressup-chip dressup-chip--items' }, el('span', { 'aria-hidden': 'true' }, '👗'), '单品', itemsEl),
        inspirationButton
      )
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

  function updateHud() {
    starsEl.textContent = String(state.stars);
    themesEl.textContent = `${completedThemeCount(state)}/${THEMES.length}`;
    itemsEl.textContent = `${state.unlocked.length}/${ITEMS.length}`;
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
    themeTabs = [];
    themeTabsEl.replaceChildren(
      ...THEMES.map((theme) => {
        const st = themeState(state, theme.id);
        const active = theme.id === activeThemeId;
        const metaText = st.completed ? '已走秀 ✓' : `${st.metCount}/${st.total} 已满足`;
        const tab = el(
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
          el('span', { class: 'theme-tab-body' }, el('span', { class: 'theme-tab-name' }, theme.name), el('span', { class: 'theme-tab-meta' }, metaText)),
          st.completed ? el('span', { class: 'theme-tab-check', 'aria-hidden': 'true' }, '✓') : null
        );
        themeTabs.push(tab);
        return tab;
      })
    );
  }

  function renderThemeDetail() {
    const theme = getTheme(activeThemeId) ?? THEMES[0];
    const st = themeState(state, theme.id);
    const running = Boolean(runway);
    const missingCount = st.total - st.metCount;

    let buttonText;
    if (running) buttonText = '✨ 正在走秀…';
    else if (!st.complete) buttonText = `还差 ${missingCount} 项要求`;
    else if (st.completed) buttonText = '✨ 再走一次秀（+1 灵感星）';
    else buttonText = '✨ 走上舞台走秀（+3 灵感星）';

    let hintText;
    if (running) hintText = '小仙女正在舞台上，等一等她摆好造型～';
    else if (st.complete) {
      hintText = st.completed ? '这个主题已经走过秀啦；再走一次还能拿 1 颗灵感星。' : '全部要求都满足啦！走秀首次完成可得 3 颗灵感星。';
    } else {
      hintText = `小提示：${st.missingLabels[0]}`;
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
          el('p', { class: 'theme-desc' }, theme.desc)
        ),
        st.completed ? el('span', { class: 'theme-done-badge' }, '已走秀 ✓') : null
      ),
      el(
        'ul',
        { class: 'req-list', 'aria-label': '穿搭要求' },
        st.items.map((entry) =>
          el(
            'li',
            { class: `req-item${entry.met ? ' is-met' : ''}` },
            el('span', { class: 'req-mark', 'aria-hidden': 'true' }, entry.met ? '✓' : '○'),
            el(
              'span',
              { class: 'req-body' },
              el('span', { class: 'req-label' }, entry.label),
              el('span', { class: 'req-current' }, `当前：${entry.item ? entry.item.name : '—'}${entry.met ? ' ✓' : ''}`)
            )
          )
        )
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-accent runway-btn',
          disabled: !ready || running || !st.complete,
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
          el('span', { 'aria-hidden': 'true' }, category.icon),
          ' ',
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
        const thumb = el('canvas', { class: 'item-thumb', 'aria-hidden': 'true' });
        renderItemThumb(thumb, item.id, 62);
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
          el('span', { class: 'item-thumb-wrap' }, thumb, owned ? null : el('span', { class: 'item-lock', 'aria-hidden': 'true' }, '🔒')),
          el('span', { class: 'item-name' }, item.name),
          el('span', { class: `item-meta${owned ? '' : ' is-price'}${!owned && !affordable ? ' is-short' : ''}` }, metaText)
        );
        itemButtons.set(item.id, button);
        return button;
      })
    );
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
          {},
          el('p', { class: 'show-result-title' }, '走秀成功！'),
          el('p', { class: 'show-result-sub' }, `「${theme.icon} ${theme.name}」${firstTime ? '首次完成' : '又来走了一次秀'}`)
        ),
        el(
          'span',
          { class: 'show-result-stars', role: 'img', 'aria-label': '走秀评星：三颗星' },
          el('span', { class: 'star is-on', 'aria-hidden': 'true' }, '★'),
          el('span', { class: 'star is-on', 'aria-hidden': 'true' }, '★'),
          el('span', { class: 'star is-on', 'aria-hidden': 'true' }, '★')
        )
      ),
      el(
        'p',
        { class: 'show-result-reward' },
        firstTime ? `获得 ${reward} 颗灵感星 ✨（现在共有 ${stars} 颗）` : `再次走秀获得 ${reward} 颗灵感星 ✨（现在共有 ${stars} 颗）`
      ),
      allDone
        ? el('p', { class: 'show-result-alldone' }, '🏆 四个主题全部走过秀啦！你就是换装小达人！')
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
    return THEME_IDS[(index + 1) % THEME_IDS.length];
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
    renderStageChip();
    renderThemeDetail();
    renderResult();
    runwayTimers.push(
      setTimeout(() => {
        if (!destroyed && runway) ctx.audio.play('star');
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
      allDone: res.completedThemes >= THEMES.length
    };
    ctx.audio.play('finish');
    renderAll();
    showToast(
      res.firstTime ? `🎉 走秀成功！首次完成「${theme.name}」+${res.reward} 灵感星` : `🎉 走秀成功！再次完成「${theme.name}」+${res.reward} 灵感星`,
      3200
    );
    if (res.completedThemes >= THEMES.length) {
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        if (!destroyed) showToast(`🏆 四个主题全部走过秀！你一共拥有 ${state.stars} 颗灵感星，太棒了！`, 4400);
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
  /* Canvas 与绘制循环                                                   */
  /* ------------------------------------------------------------------ */

  function setupCanvas() {
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    canvasDpr = dpr;
    const pixelWidth = Math.round(DOLL_DESIGN.width * dpr);
    const pixelHeight = Math.round(DOLL_DESIGN.height * dpr);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    canvasContext = canvas.getContext('2d');
  }

  function drawFrame() {
    if (!canvasContext) return;
    canvasContext.setTransform(canvasDpr, 0, 0, canvasDpr, 0, 0);
    drawDressupScene(canvasContext, state.outfit, {
      time: viewTime,
      now: performance.now() / 1000,
      runway: runway ? { startedAt: runway.startedAt, themeId: runway.themeId } : null
    });
  }

  function frame(timestamp) {
    if (destroyed) return;
    rafId = requestAnimationFrame(frame);
    if (!lastTs) lastTs = timestamp;
    if (timestamp - lastTs < 32) return;
    const delta = Math.min(0.1, (timestamp - lastTs) / 1000);
    lastTs = timestamp;
    if (!reducedMotion) viewTime += delta;
    drawFrame();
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
        deck = createQuestionDeck(bank, { grade: ctx.settings.grade });
        if (deck.total() === 0) bankError = new Error('当前年级暂无题目');
      }
    } catch (error) {
      if (destroyed) return;
      bankError = error;
    }
    if (destroyed) return;
    ready = true;
    stageLoadingEl.hidden = true;
    const firstIncomplete = THEMES.find((theme) => !state.themes[theme.id]?.completed);
    activeThemeId = firstIncomplete ? firstIncomplete.id : THEMES[0].id;
    renderAll();
    drawFrame();
    if (bankError) showToast('题库读取失败，灵感答题暂时不可用，刷新页面再试试', 3400);
  }

  setupCanvas();
  reducedMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  updateHud();
  renderStageChip();
  renderThemeTabs();
  renderThemeDetail();
  renderWardrobe();
  drawFrame();
  rafId = requestAnimationFrame(frame);
  init();

  return {
    destroy() {
      destroyed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (toastTimer) clearTimeout(toastTimer);
      clearRunwayTimers();
      for (const timer of shakeTimers.values()) clearTimeout(timer);
      shakeTimers.clear();
      quizCard.destroy();
      document.body.classList.remove('qcard-open');
    }
  };
}
