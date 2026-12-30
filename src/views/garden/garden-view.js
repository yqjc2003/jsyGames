import { pages } from '../../core/pages.js'
import { meadow } from './meadow.js'
import { workshop, picture } from './bouquet.js'
/**
 * 魔法花园（#/garden）：
 * 点空花圃播种 → 点花苗浇水（答对一题，花苗长大一阶段）→ 盛开后点击收获进图鉴。
 * 题目来自 SQLite 题库（语文 / 数学 / 英语三科轮换），进度存入 /api/game-state/garden。
 */
import { clear, el } from '../../core/dom.js';
import { createQuizCard } from '../../core/quiz-card.js';
import { createQuestionDeck, loadQuestionBank, reportQuestionResult } from '../../core/question-pool.js';
import { loadGameState, saveGameState } from '../../core/game-state.js';
import { FLOWERS, RARITY, getFlower, loadFlowerCatalog } from './flowers.js';
import { preloadFlowerImages } from './flower-images.js';
import { buildFlowerDetail } from './flower-detail.js';
import {
  PLOT_COUNT,
  checkPlant,
  createGardenState,
  gardenProgress,
  harvestPlot,
  normalizeGardenState,
  plantAt,
  plotStatus,
  tendPlot
} from './logic.js';
import { GARDEN_DESIGN, drawGarden, getPlotLayout, plotIndexAt, renderFlowerThumb } from './scene.js';

const PLOT_LAYOUT = getPlotLayout();
const GAME_ID = 'garden';

export function mountGarden(root, ctx) {
  let destroyed = false;
  let ready = false;
  let garden = createGardenState();
  let deck = null;
  let bankError = null;

  let hoverPlot = -1;
  let pressPlot = -1;
  let fx = [];
  let viewTime = 0;
  let rafId = null;
  let lastTs = 0;
  const world = meadow();
  let canvasContext = null;
  let canvasDpr = 1;
  let reducedMotion = false;

  let modalMode = null; // 'seed' | 'codex' | 'detail' | 'studio' | null
  let pendingPlot = -1;
  let detailFlower = null;
  let seedQuery = '';
  const seedPage = { index: 0 };
  let toastTimer = null;
  let retryTimer = null;
  let completeCelebrated = false;

  const quizCard = createQuizCard({ audio: ctx.audio });

  /* ------------------------------------------------------------------ */
  /* 顶栏与主体结构                                                      */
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

  const sunValueEl = el('b', {}, String(garden.sun));
  const waterValueEl = el('b', {}, String(garden.water));
  const codexCountEl = el('b', {}, '…');
  const codexCountBottomEl = el('b', {}, '…');
  const statCorrectEl = el('b', {}, '0');

  const openCodex = () => {
    if (!ready) return;
    ctx.audio.play('click');
    openModal('codex');
  };

  const canvas = el('canvas', {
    class: 'garden-canvas',
    role: 'img',
    'aria-label': '魔法花园：有 8 个花圃，点击空花圃播种，点击花苗浇水答题，花朵盛开后点击收获'
  });
  const toastEl = el('div', { class: 'garden-toast', role: 'status', 'aria-live': 'polite', hidden: true }, '');
  const loadingEl = el('div', { class: 'garden-loading' }, '正在打理花园…');
  const stageWrap = el('div', { class: 'garden-stage-wrap' }, canvas, toastEl, loadingEl);

  const modalLayer = el('div', { class: 'garden-modal', hidden: true });
  const modalBackdrop = el('div', { class: 'garden-modal-backdrop' });
  const modalTitleEl = el('h2', { class: 'garden-modal-title' }, '');
  const modalNoteEl = el('p', { class: 'garden-modal-note' }, '');
  const modalBodyEl = el('div', { class: 'garden-modal-body' });
  const modalCloseButton = el('button', { type: 'button', class: 'garden-modal-close' }, '关闭');
  const modalCard = el(
    'div',
    { class: 'garden-modal-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'garden-modal-title' },
    el(
      'header',
      { class: 'garden-modal-head' },
      el('div', { class: 'garden-modal-heading' }, modalTitleEl, modalNoteEl),
      modalCloseButton
    ),
    modalBodyEl
  );
  modalLayer.append(modalBackdrop, modalCard);
  modalCard.setAttribute('aria-labelledby', 'garden-modal-title');
  modalTitleEl.id = 'garden-modal-title';

  const main = el(
    'main',
    { class: 'garden-main' },
    el(
      'div',
      { class: 'garden-hud' },
      el(
        'div',
        { class: 'garden-intro' },
        el('h1', { class: 'garden-heading' }, '晨光花圃'),
        el('p', { class: 'garden-sub' }, '选一块空地播种，答题浇水，花开后收获插花。')
      ),
      el(
        'div',
        { class: 'garden-resources' },
        el('button',{class:'garden-codex-btn',onclick:()=>{if(ready)openModal('studio')}},'插花工坊'),
        el('span', { class: 'res-chip res-sun' }, el('span', { class: 'res-icon', 'aria-hidden': 'true' }, '☀'), '阳光', sunValueEl),
        el('span', { class: 'res-chip res-water' }, el('span', { class: 'res-icon', 'aria-hidden': 'true' }, '💧'), '雨露', waterValueEl),
        el(
          'button',
          { type: 'button', class: 'garden-codex-btn', onclick: openCodex },
          '图鉴',
          codexCountEl
        )
      )
    ),
    stageWrap,
    el(
      'div',
      { class: 'garden-footer' },
      el('span', { class: 'garden-stat' }, '答对 ', statCorrectEl, ' 题'),
      el('span', { class: 'garden-legend' }, '答对一题 +2 阳光 +1 雨露 · 播种消耗阳光与雨露 · 收获再送阳光雨露'),
      el(
        'button',
        { type: 'button', class: 'garden-footer-codex', onclick: openCodex },
        '打开图鉴 ',
        codexCountBottomEl
      )
    )
  );

  const topbar = el(
    'header',
    { class: 'topbar topbar--wide topbar--compact garden-topbar' },
    el('a', { class: 'back-link', href: '#/' }, '← 返回首页'),
    el('span', { class: 'topbar-center' }, '魔法花园'),
    el('div', { class: 'topbar-right' }, soundButton)
  );

  clear(root);
  root.append(topbar, main, modalLayer);

  /* ------------------------------------------------------------------ */
  /* 提示与特效                                                          */
  /* ------------------------------------------------------------------ */

  function showToast(text, duration = 2600) {
    toastEl.textContent = text;
    toastEl.hidden = false;
    toastEl.classList.remove('is-pop');
    // 强制重启动画
    void toastEl.offsetWidth;
    toastEl.classList.add('is-pop');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
      toastTimer = null;
    }, duration);
  }

  function addFx(x, y, options = {}) {
    fx.push({ x, y, born: viewTime, ...options });
    if (fx.length > 24) fx = fx.slice(fx.length - 24);
  }

  function plotSparkle(plotIndex, options) {
    const layout = PLOT_LAYOUT[plotIndex];
    if (layout) addFx(layout.cx, layout.cy - 58, options);
  }

  /* ------------------------------------------------------------------ */
  /* HUD 与持久化                                                        */
  /* ------------------------------------------------------------------ */

  function updateHud() {
    sunValueEl.textContent = String(garden.sun);
    waterValueEl.textContent = String(garden.water);
    const progress = gardenProgress(garden);
    const label = `${progress.collected}/${progress.total}`;
    codexCountEl.textContent = label;
    codexCountBottomEl.textContent = label;
    statCorrectEl.textContent = String(garden.stats.correct);
  }

  function persist() {
    saveGameState(GAME_ID, garden);
  }

  /* ------------------------------------------------------------------ */
  /* 弹层：选种子 / 图鉴                                                 */
  /* ------------------------------------------------------------------ */

  function onDocumentKeydown(event) {
    if (event.key === 'Escape' && modalMode) {
      event.preventDefault();
      closeModal();
    }
  }
  document.addEventListener('keydown', onDocumentKeydown);

  function openModal(mode) {
    modalMode = mode;
    modalLayer.hidden = false;
    document.body.classList.add('qcard-open');
    if(mode==='studio'){
      modalTitleEl.textContent='花艺工坊'
      modalNoteEl.textContent='每束最多 15 枝。拖动花朵调整位置，滑动旋转条改变朝向。'
      modalBodyEl.replaceChildren(workshop(garden,persist))
    } else if (mode === 'seed') {
      modalTitleEl.textContent = '选一颗种子种下';
      modalNoteEl.textContent = `播种消耗阳光与雨露，答对题目让花苗长大。当前 ☀ ${garden.sun} · 💧 ${garden.water}`;
      modalBodyEl.replaceChildren(buildSeedPicker());
    } else if (mode === 'detail' && detailFlower) {
      modalTitleEl.textContent = `${detailFlower.name} · ${detailFlower.en}`;
      modalNoteEl.textContent = '选择一个生长阶段，看看它从幼苗到开花的变化。';
      modalBodyEl.replaceChildren(
        buildFlowerDetail(detailFlower, {
          toast: showToast,
          onChange: () => {
            if (modalMode === 'seed') modalBodyEl.replaceChildren(buildSeedPicker());
            else if (modalMode === 'codex') modalBodyEl.replaceChildren(buildCodexGrid());
          }
        })
      );
    } else {
      const progress = gardenProgress(garden);
      modalTitleEl.textContent = `花园图鉴 ${progress.collected}/${progress.total}`;
      modalNoteEl.textContent = progress.complete
        ? `全部 ${progress.total} 种花都收集齐啦！你就是花园小仙女。`
        : '收获后点亮图鉴。选择花朵，查看花语和生长过程。';
      modalBodyEl.replaceChildren(buildCodexGrid());
    }
    try {
      modalCloseButton.focus({ preventScroll: true });
    } catch {
      modalCloseButton.focus();
    }
  }

  function closeModal() {
    if (!modalMode) return;
    modalMode = null;
    pendingPlot = -1;
    modalLayer.hidden = true;
    document.body.classList.remove('qcard-open');
  }

  modalCloseButton.addEventListener('click', () => {
    ctx.audio.play('click');
    closeModal();
  });
  modalBackdrop.addEventListener('click', () => {
    ctx.audio.play('click');
    closeModal();
  });

  function buildSeedGrid(list) {
    const grid = el('div', { class: 'seed-grid' });
    for (const flower of list) {
      const check = checkPlant(garden, pendingPlot >= 0 ? pendingPlot : 0, flower.id);
      const affordable = check.reason !== 'no-sun' && check.reason !== 'no-water';
      const count = garden.collection[flower.id] ?? 0;
      const thumb = el('canvas', { 'aria-hidden': 'true' });
      renderFlowerThumb(thumb, flower, { width: 86, height: 88 });
      const rarity = RARITY[flower.rarity];
      const card = el(
        'button',
        {
          type: 'button',
          class: `seed-card${affordable ? '' : ' is-poor'}`,
          dataset: { flower: flower.id },
          'aria-label': `种下${flower.name}，需要阳光 ${flower.cost.sun}、雨露 ${flower.cost.water}`,
          onclick: () => handlePlant(flower.id)
        },
        thumb,
        el('span', { class: 'seed-name' }, flower.name),
        el('span', { class: 'seed-en' }, flower.en),
        el('span', { class: 'seed-meaning' }, flower.meaning),
        el('span', { class: `rarity-pill rarity--${rarity.tone}` }, rarity.label),
        el(
          'span',
          { class: 'seed-cost' },
          el('span', { class: 'cost-sun' }, `☀ ${flower.cost.sun}`),
          el('span', { class: 'cost-water' }, `💧 ${flower.cost.water}`)
        ),
        el('span', { class: 'seed-status' }, count > 0 ? `已收集 ×${count}` : `答对 ${flower.stages} 题开花`)
      );
      grid.appendChild(card);
    }
    return pages(grid, 6, seedPage);
  }

  function buildSeedPicker() {
    const resultWrap = el('div');
    const search = el('input', {
      type: 'search',
      class: 'flower-search',
      placeholder: '搜索花名 / 花语 / 英文名…',
      value: seedQuery,
      oninput: () => {
        seedQuery = search.value.trim().toLowerCase();
        seedPage.index = 0;
        resultWrap.replaceChildren(buildSeedGrid(filterFlowers(seedQuery)));
      }
    });
    const info = el('p', { class: 'flower-search-info' }, `共 ${FLOWERS.length} 种花可选`);
    resultWrap.appendChild(buildSeedGrid(filterFlowers(seedQuery)));
    return el('div', { class: 'flower-picker' }, el('div', { class: 'flower-search-bar' }, search, info), resultWrap);
  }

  function filterFlowers(query) {
    if (!query) return FLOWERS;
    return FLOWERS.filter((flower) =>
      [flower.name, flower.en, flower.meaning, flower.enMeaning].some((text) =>
        String(text ?? '').toLowerCase().includes(query)
      )
    );
  }

  function handlePlant(flowerId) {
    if (pendingPlot < 0) return;
    const flower = getFlower(flowerId);
    const res = plantAt(garden, pendingPlot, flowerId);
    if (!res.ok) {
      ctx.audio.play('wrong');
      showToast(res.message);
      return;
    }
    const plantedPlot = pendingPlot;
    ctx.audio.play('plant');
    plotSparkle(plantedPlot, { color: '#c8f7a6', colorAlt: '#ffffff', count: 8, size: 4 });
    closeModal();
    updateHud();
    persist();
    showToast(`种下了${flower.name}！点花苗浇水答题，答对 ${flower.stages} 题就会开花`);
  }

  function buildCodexGrid() {
    const grid = el('div', { class: 'codex-grid' });
    for (const flower of FLOWERS) {
      const count = garden.collection[flower.id] ?? 0;
      const collected = count > 0;
      const rarity = RARITY[flower.rarity];
      const thumb = el('canvas', { 'aria-hidden': 'true' });
      renderFlowerThumb(thumb, flower, { width: 76, height: 80 });
      grid.appendChild(
        el(
          'article',
          {
            class: `codex-item${collected ? '' : ' is-locked'}`,
            dataset: { flower: flower.id },
            role: 'button',
            tabindex: '0',
            'aria-label': `查看${flower.name}的花语与各阶段图片`,
            onclick: () => {
              ctx.audio.play('click');
              detailFlower = flower;
              openModal('detail');
            },
            onkeydown: (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                detailFlower = flower;
                openModal('detail');
              }
            }
          },
          el('div', { class: 'codex-thumb' }, thumb),
          el(
            'div',
            { class: 'codex-info' },
            el(
              'div',
              { class: 'codex-name-row' },
              el('span', { class: 'codex-name' }, collected ? flower.name : '？？？'),
              el('span', { class: `rarity-pill rarity--${rarity.tone}` }, rarity.label)
            ),
            el('p', { class: 'codex-meta' }, collected ? `已收集 · 收获 ${count} 次` : `未收集 · 种下并答对 ${flower.stages} 题开花`),
            el('p', { class: 'codex-lore' }, collected ? flower.lore : `花语：${flower.meaning} · ${flower.enMeaning}`)
          )
        )
      );
    }
    return pages(grid,6);
  }

  /* ------------------------------------------------------------------ */
  /* 花园交互                                                            */
  /* ------------------------------------------------------------------ */

  function handlePlotClick(index) {
    if (!ready || modalMode) return;
    const status = plotStatus(garden, index);
    if (status === 'empty') {
      pendingPlot = index;
      ctx.audio.play('click');
      openModal('seed');
      return;
    }
    if (status === 'growing') {
      startTending(index);
      return;
    }
    doHarvest(index);
  }

  function startTending(index) {
    if (destroyed || quizCard.isOpen) return;
    const plot = garden.plots[index];
    if (!plot) return;
    const flower = getFlower(plot.flowerId);
    if (!flower || plot.stage >= flower.stages) return;

    const question = deck?.next() ?? null;
    if (!question) {
      showToast(bankError ? '题库没读出来，暂时不能答题，刷新页面再试试' : '题库里暂时没有题目');
      return;
    }

    const plotIndex = index;
    quizCard.open({
      question,
      kicker: '照料花苗',
      lead: `给「${flower.name}」浇浇水：答对这道题，花苗就会长大一点（${plot.stage}/${flower.stages}）。`,
      dismissLabel: '先不浇了',
      dismissible: true,
      continueLabel: '继续',
      onDone: (result) => {
        if (destroyed) return;
        reportQuestionResult(question, result.correct);
        const res = tendPlot(garden, plotIndex, result.correct);
        if (!res.ok) return;
        updateHud();
        persist();
        if (res.grown) {
          plotSparkle(plotIndex, { color: '#ffe08a', colorAlt: '#ffd1e6', count: 9, size: 4.2 });
          if (res.bloomed) {
            ctx.audio.play('bloom');
            plotSparkle(plotIndex, { color: '#ffb3d1', colorAlt: '#fff3b0', count: 14, size: 5 });
            showToast(`🌸 ${flower.name}盛开啦！点一下花朵把它收进图鉴`);
          } else {
            showToast(`答对啦！${flower.name}长大了一点（${plot.stage}/${flower.stages}）`);
          }
        } else {
          showToast('没关系，看懂解析就离答案更近了～ 换一道题再浇一次');
          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = setTimeout(() => {
            retryTimer = null;
            if (!destroyed) startTending(plotIndex);
          }, 340);
        }
      }
    });
  }

  function doHarvest(index) {
    const res = harvestPlot(garden, index);
    if (!res.ok) {
      showToast(res.message);
      return;
    }
    ctx.audio.play('star');
    plotSparkle(index, { color: '#ffd166', colorAlt: '#ff9ec4', count: 14, size: 5 });
    updateHud();
    persist();
    const progress = gardenProgress(garden);
    if (res.firstTime) {
      showToast(`✨ 新图鉴！${res.flower.name}：${res.flower.lore}`, 3800);
    } else {
      showToast(`收获了${res.flower.name}，图鉴已记录 ${res.count} 次`);
    }
    if (progress.complete && !completeCelebrated) {
      completeCelebrated = true;
      setTimeout(() => {
        if (!destroyed) showToast(`🏆 太厉害了！${progress.total} 种花全部收进图鉴，你就是花园小仙女！`, 4200);
      }, 1200);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Canvas 尺寸与指针事件                                               */
  /* ------------------------------------------------------------------ */

  function setupCanvas() {
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    canvasDpr = dpr;
    const pixelWidth = Math.round(GARDEN_DESIGN.width * dpr);
    const pixelHeight = Math.round(GARDEN_DESIGN.height * dpr);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    canvasContext = canvas.getContext('2d');
  }

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: -1, y: -1 };
    return {
      x: ((event.clientX - rect.left) / rect.width) * GARDEN_DESIGN.width,
      y: ((event.clientY - rect.top) / rect.height) * GARDEN_DESIGN.height
    };
  }

  function onPointerMove(event) {
    if (!ready) return;
    const { x, y } = toLogical(event);
    const next = plotIndexAt(x, y);
    if (next !== hoverPlot) hoverPlot = next;
    canvas.style.cursor = next >= 0 ? 'pointer' : 'default';
  }

  function onPointerLeave() {
    hoverPlot = -1;
    pressPlot = -1;
    canvas.style.cursor = 'default';
  }

  function onPointerDown(event) {
    if (!ready) return;
    const { x, y } = toLogical(event);
    pressPlot = plotIndexAt(x, y);
  }

  function onPointerUp() {
    pressPlot = -1;
  }

  function onClick(event) {
    if (!ready) return;
    ctx.audio.unlock();
    const { x, y } = toLogical(event);
    const index = plotIndexAt(x, y);
    if (index >= 0) handlePlotClick(index);
  }

  function onWindowResize() {
    setupCanvas();
  }

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('click', onClick);
  window.addEventListener('resize', onWindowResize);

  /* ------------------------------------------------------------------ */
  /* 绘制循环                                                            */
  /* ------------------------------------------------------------------ */

  function drawFrame() {
    if (!ready || !canvasContext) return;
    canvasContext.setTransform(canvasDpr, 0, 0, canvasDpr, 0, 0);
    drawGarden(canvasContext, garden, { world,time: viewTime, hoverPlot, pressPlot, fx });
    if(garden.display){
      const book=garden.books.find(b=>b.id===garden.display)
      if(book){
        canvasContext.save()
        canvasContext.translate(394,26)
        canvasContext.scale(.45,.45)
        picture(canvasContext,book)
        canvasContext.restore()
      }
    }
    fx = fx.filter((item) => viewTime - item.born < (item.life ?? 0.9) + 0.1);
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
        // 先加载正式目录，再解析存档中的花卉 ID 和生长阶段。
        loadFlowerCatalog().then(() => loadGameState(GAME_ID, normalizeGardenState)),
        loadQuestionBank().catch((error) => {
          bankError = error;
          return null;
        }),
        world.ready
      ]);
      if (destroyed) return;
      garden = saved;
      await preloadFlowerImages(garden.plots);
      if (bank) {
        deck = createQuestionDeck(bank, { grade: ctx.settings.grade, editions: ctx.settings.editions });
        if (deck.total() === 0) bankError = new Error('当前年级暂无题目');
      }
    } catch (error) {
      if (destroyed) return;
      console.error('花圃加载失败', error);
      loadingEl.replaceChildren('花圃加载失败，请检查游戏服务。', el('button', {
        type: 'button', class: 'garden-codex-btn', onclick: () => window.location.reload()
      }, '重新加载'));
      return;
    }
    if (destroyed) return;
    ready = true;
    drawFrame();
    rafId = requestAnimationFrame(frame);
    loadingEl.hidden = true;
    updateHud();
    if (bankError) showToast('题库读取失败，暂时只能种花不能答题，刷新页面再试试', 3600);
  }

  setupCanvas();
  reducedMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  init();

  return {
    destroy() {
      destroyed = true;world?.destroy();
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (toastTimer) clearTimeout(toastTimer);
      if (retryTimer) clearTimeout(retryTimer);
      document.removeEventListener('keydown', onDocumentKeydown);
      window.removeEventListener('resize', onWindowResize);
      document.body.classList.remove('qcard-open');
      quizCard.destroy();
    }
  };
}
