import { clamp, clear, el, formatSeconds } from '../../core/dom.js';
import {
  ANIMALS,
  DIFFICULTY_LIST,
  FEEDBACK_TEXT,
  KEY_TO_DIRECTION,
  RACE_CONFIG,
  getDifficulty
} from './config.js';
import { createRace, getPlayerRank, pressPlayer, stepRace } from './physics.js';
import { drawAnimalPreview } from './animals.js';
import { drawRaceScene } from './scene.js';

export function mountRace(root, ctx) {
  let destroyed = false;
  let mode = 'prep'; // prep | countdown | racing | result
  let selectedAnimal = ANIMALS[0].id;
  let selectedDifficulty = RACE_CONFIG.defaultDifficulty;

  let state = null;
  let paused = false;
  let pauseOnRaceStart = false;
  let rafId = null;
  let lastTimestamp = 0;
  let accumulator = 0;
  let flashTimer = null;
  let countdownTimers = [];

  let canvasContext = null;
  let viewport = { width: 0, height: 0, dpr: 1 };
  let resizeObserver = null;

  const highlightTimers = new Map();
  const previewCanvases = new Map();

  /* ------------------------------------------------------------------ */
  /* 准备页                                                              */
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
        syncSound();
      }
    },
    el('span', { class: 'sound-dot', 'aria-hidden': 'true' }),
    soundText
  );

  function syncSound() {
    soundButton.setAttribute('aria-pressed', String(ctx.settings.sound));
    soundText.textContent = ctx.settings.sound ? '音效 开' : '音效 关';
  }

  const animalCards = ANIMALS.map((animal) => {
    const canvas = el('canvas', { 'aria-hidden': 'true' });
    previewCanvases.set(animal.id, canvas);
    const check = el('span', { class: 'animal-check', 'aria-hidden': 'true' }, '已选');
    const card = el(
      'button',
      {
        type: 'button',
        class: 'animal-card',
        role: 'radio',
        'aria-checked': String(animal.id === selectedAnimal),
        'aria-label': animal.name,
        dataset: { animal: animal.id },
        onclick: () => selectAnimal(animal.id)
      },
      canvas,
      el('span', { class: 'animal-name' }, animal.name),
      check
    );
    return { id: animal.id, card, canvas, check };
  });

  function refreshPreviews() {
    for (const item of animalCards) {
      drawAnimalPreview(item.canvas, item.id, { selected: item.id === selectedAnimal });
    }
  }

  function selectAnimal(id) {
    if (!ANIMALS.some((animal) => animal.id === id)) return;
    selectedAnimal = id;
    for (const item of animalCards) {
      const active = item.id === selectedAnimal;
      item.card.setAttribute('aria-checked', String(active));
      item.check.textContent = active ? '已选' : ' ';
    }
    refreshPreviews();
    ctx.audio.play('click');
  }

  const difficultyCards = DIFFICULTY_LIST.map((difficulty) => {
    const card = el(
      'button',
      {
        type: 'button',
        class: 'diff-card',
        role: 'radio',
        'aria-checked': String(difficulty.id === selectedDifficulty),
        dataset: { difficulty: difficulty.id },
        onclick: () => selectDifficulty(difficulty.id)
      },
      el('span', { class: 'diff-name' }, difficulty.name),
      el('span', { class: 'diff-hint' }, difficulty.hint)
    );
    return { id: difficulty.id, card };
  });

  function selectDifficulty(id) {
    if (!DIFFICULTY_LIST.some((difficulty) => difficulty.id === id)) return;
    selectedDifficulty = id;
    for (const item of difficultyCards) {
      item.card.setAttribute('aria-checked', String(item.id === selectedDifficulty));
    }
    ctx.audio.play('click');
  }

  const prepSection = el(
    'section',
    { class: 'race-prep-view' },
    el(
      'header',
      { class: 'topbar topbar--bordered' },
      el('a', { class: 'back-link', href: '#/' }, '← 返回首页'),
      el('span', { class: 'topbar-page-title' }, '森林赛跑'),
      el('div', { class: 'topbar-right' }, soundButton)
    ),
    el(
      'main',
      { class: 'race-main' },
      el(
        'div',
        { class: 'page-head' },
        el('p', { class: 'eyebrow' }, '游戏 01 · 森林赛跑'),
        el('h1', { class: 'page-title' }, '选一只动物，冲过森林终点'),
        el(
          'p',
          { class: 'page-desc' },
          '交替按 ← 和 → 摆腿前进。按得又稳又有节奏，才会越跑越快；一直按同一个键可不算数。'
        )
      ),
      el(
        'section',
        { class: 'prep-block', 'aria-labelledby': 'animal-label' },
        el(
          'div',
          { class: 'prep-label-row' },
          el('h2', { class: 'block-label', id: 'animal-label' }, '选择动物'),
          el('span', { class: 'block-hint' }, '点击卡片切换')
        ),
        el('div', { class: 'animal-grid', role: 'radiogroup', 'aria-labelledby': 'animal-label' }, animalCards.map((item) => item.card))
      ),
      el(
        'section',
        { class: 'prep-block', 'aria-labelledby': 'difficulty-label' },
        el(
          'div',
          { class: 'prep-label-row' },
          el('h2', { class: 'block-label', id: 'difficulty-label' }, '选择难度'),
          el('span', { class: 'block-hint' }, '对手速度与节奏要求会逐档提高')
        ),
        el(
          'div',
          { class: 'diff-grid', role: 'radiogroup', 'aria-labelledby': 'difficulty-label' },
          difficultyCards.map((item) => item.card)
        )
      ),
      el(
        'div',
        { class: 'prep-actions' },
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn-primary btn-start-race',
            onclick: () => {
              ctx.audio.unlock();
              ctx.audio.play('click');
              beginCountdown();
            }
          },
          '开始比赛'
        ),
        el('span', { class: 'prep-tip' }, '第一下按左或右都行，之后左右交替。')
      )
    )
  );

  /* ------------------------------------------------------------------ */
  /* 比赛舞台                                                            */
  /* ------------------------------------------------------------------ */

  const rankEl = el('span', { class: 'race-rank', 'aria-live': 'polite' }, '第 4 / 4 名');
  const hudTitleEl = el('span', { class: 'topbar-center' }, '森林赛跑');
  const canvas = el('canvas', { id: 'race-canvas', 'aria-label': '森林赛道，四只动物正在比赛' });
  const canvasWrap = el('div', { class: 'race-canvas-wrap' }, canvas);

  const overlayText = el('span', { class: 'race-overlay-text' }, '');
  const countdownOverlay = el('div', { class: 'race-overlay race-overlay--countdown', hidden: true }, overlayText);
  const flashOverlay = el(
    'div',
    { class: 'race-overlay race-overlay--flash', hidden: true },
    el('span', { class: 'race-overlay-text is-go' }, '冲线！')
  );

  const continueButton = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-primary',
      onclick: () => resumeFromPause()
    },
    '继续比赛'
  );
  const pauseOverlay = el(
    'div',
    { class: 'race-overlay race-overlay--pause', hidden: true },
    el(
      'div',
      { class: 'pause-box' },
      el('p', { class: 'pause-title' }, '比赛暂停'),
      el('p', { class: 'pause-desc' }, '离开窗口时会自动暂停，点一下继续接着跑。'),
      continueButton
    )
  );

  const resultRankEl = el('p', { class: 'result-rank' }, '第 1 名');
  const resultTotalEl = el('p', { class: 'result-total' }, '4 位选手中第 1 个冲线');
  const resultTimeEl = el('p', { class: 'result-time' }, '用时 0.00 秒');
  const resultMessageEl = el('p', { class: 'result-message' }, '冲线啦！');
  const resultOverlay = el(
    'div',
    { class: 'race-overlay race-overlay--result', hidden: true },
    el(
      'div',
      { class: 'result-panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': '比赛结果' },
      el('p', { class: 'eyebrow' }, '比赛结束'),
      resultRankEl,
      resultTotalEl,
      resultTimeEl,
      resultMessageEl,
      el(
        'div',
        { class: 'result-actions' },
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn-primary',
            onclick: () => {
              ctx.audio.play('click');
              beginCountdown();
            }
          },
          '再跑一次'
        ),
        el(
          'button',
          {
            type: 'button',
            class: 'btn',
            onclick: () => {
              ctx.audio.play('click');
              backToPrep();
            }
          },
          '换只动物'
        ),
        el('a', { class: 'btn btn-ghost', href: '#/' }, '回首页')
      )
    )
  );
  canvasWrap.append(countdownOverlay, flashOverlay, pauseOverlay, resultOverlay);

  const keycaps = {
    left: el('kbd', { class: 'keycap', dataset: { dir: 'left' } }, '←'),
    right: el('kbd', { class: 'keycap', dataset: { dir: 'right' } }, '→')
  };
  const feedbackEl = el('span', { class: 'race-feedback', 'aria-live': 'polite' }, FEEDBACK_TEXT.idle);
  const nextHintEl = el('span', { class: 'next-hint' }, '下一步：左或右都行');

  const stageSection = el(
    'section',
    { class: 'race-stage', hidden: true },
    el(
      'header',
      { class: 'topbar topbar--wide race-topbar' },
      el('a', { class: 'back-link', href: '#/' }, '← 首页'),
      hudTitleEl,
      el('div', { class: 'topbar-right' }, rankEl)
    ),
    canvasWrap,
    el(
      'div',
      { class: 'race-controls' },
      el('div', { class: 'key-pad', 'aria-hidden': 'true' }, keycaps.left, keycaps.right),
      el(
        'div',
        { class: 'race-feedback-wrap' },
        el('div', { class: 'feedback-row' }, el('span', { class: 'feedback-label' }, '节奏'), feedbackEl),
        nextHintEl
      ),
      el('div', { class: 'race-key-alt' }, '键盘 ← → 或 A / D')
    )
  );

  clear(root);
  root.append(prepSection, stageSection);
  refreshPreviews();

  /* ------------------------------------------------------------------ */
  /* 绘制与循环                                                          */
  /* ------------------------------------------------------------------ */

  function resizeCanvas() {
    if (stageSection.hidden) return;
    const rect = canvasWrap.getBoundingClientRect();
    const width = Math.floor(rect.width);
    const height = Math.floor(rect.height);
    if (width <= 0 || height <= 0) return;
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    viewport = { width, height, dpr };
    const pixelWidth = Math.max(1, Math.round(width * dpr));
    const pixelHeight = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    canvasContext = canvas.getContext('2d');
    renderFrame();
  }

  function renderFrame() {
    if (!state || !canvasContext || viewport.width <= 0) return;
    canvasContext.setTransform(viewport.dpr, 0, 0, viewport.dpr, 0, 0);
    drawRaceScene(canvasContext, viewport.width, viewport.height, state);
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function startLoop() {
    stopLoop();
    lastTimestamp = performance.now();
    accumulator = 0;
    rafId = requestAnimationFrame(frame);
  }

  function frame(timestamp) {
    if (destroyed || mode !== 'racing') {
      rafId = null;
      return;
    }
    const realDelta = clamp((timestamp - lastTimestamp) / 1000, 0, 0.1);
    lastTimestamp = timestamp;

    let justFinished = false;
    if (!paused && state) {
      accumulator += realDelta;
      const step = RACE_CONFIG.fixedDt;
      let iterations = 0;
      while (accumulator >= step && iterations < 24) {
        const before = state.player.finishedAt;
        stepRace(state, step);
        accumulator -= step;
        iterations += 1;
        if (before === null && state.player.finishedAt !== null) justFinished = true;
        if (state.ended) break;
      }
      if (iterations >= 24) accumulator = 0;

      if (justFinished) onPlayerFinish();
      renderFrame();
      updateRankHud();

      if (state.ended) {
        finishRace();
        return;
      }
    }

    rafId = requestAnimationFrame(frame);
  }

  function updateRankHud() {
    if (!state) return;
    const rank = state.player.rank ?? getPlayerRank(state);
    const total = state.runners.length;
    const text = `第 ${rank} / ${total} 名`;
    if (rankEl.textContent !== text) rankEl.textContent = text;
  }

  /* ------------------------------------------------------------------ */
  /* 流程                                                                */
  /* ------------------------------------------------------------------ */

  function clearCountdownTimers() {
    for (const timer of countdownTimers) clearTimeout(timer);
    countdownTimers = [];
    if (flashTimer !== null) {
      clearTimeout(flashTimer);
      flashTimer = null;
    }
  }

  function later(fn, delay) {
    const timer = setTimeout(() => {
      countdownTimers = countdownTimers.filter((item) => item !== timer);
      if (!destroyed) fn();
    }, delay);
    countdownTimers.push(timer);
    return timer;
  }

  function resetKeyVisuals() {
    for (const [, timer] of highlightTimers) clearTimeout(timer);
    highlightTimers.clear();
    keycaps.left.classList.remove('is-active', 'is-next');
    keycaps.right.classList.remove('is-active', 'is-next');
  }

  function setFeedback(text, tone = '') {
    feedbackEl.textContent = text;
    feedbackEl.className = `race-feedback${tone ? ` ${tone}` : ''}`;
  }

  function updateNextHint() {
    const player = state?.player;
    if (!player || player.lastKey === null) {
      nextHintEl.textContent = '下一步：左或右都行';
      keycaps.left.classList.remove('is-next');
      keycaps.right.classList.remove('is-next');
      return;
    }
    const next = player.lastKey === 'left' ? 'right' : 'left';
    nextHintEl.textContent = `下一步：${next === 'left' ? '左' : '右'}`;
    keycaps.left.classList.toggle('is-next', next === 'left');
    keycaps.right.classList.toggle('is-next', next === 'right');
  }

  function highlightKey(direction) {
    const cap = keycaps[direction];
    if (!cap) return;
    cap.classList.add('is-active');
    const existing = highlightTimers.get(direction);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      cap.classList.remove('is-active');
      highlightTimers.delete(direction);
    }, 110);
    highlightTimers.set(direction, timer);
  }

  function showPrep() {
    prepSection.hidden = false;
    stageSection.hidden = true;
    countdownOverlay.hidden = true;
    flashOverlay.hidden = true;
    pauseOverlay.hidden = true;
    resultOverlay.hidden = true;
  }

  function showStage() {
    prepSection.hidden = true;
    stageSection.hidden = false;
  }

  function backToPrep() {
    stopLoop();
    clearCountdownTimers();
    resetKeyVisuals();
    state = null;
    paused = false;
    pauseOnRaceStart = false;
    mode = 'prep';
    showPrep();
    refreshPreviews();
    window.scrollTo(0, 0);
  }

  function beginCountdown() {
    stopLoop();
    clearCountdownTimers();
    resetKeyVisuals();
    paused = false;
    pauseOnRaceStart = false;
    mode = 'countdown';

    const params = getDifficulty(selectedDifficulty);
    state = createRace({ difficulty: selectedDifficulty, playerAnimal: selectedAnimal });

    showStage();
    resultOverlay.hidden = true;
    pauseOverlay.hidden = true;
    flashOverlay.hidden = true;
    hudTitleEl.textContent = `森林赛跑 · ${params.name}`;
    rankEl.textContent = `第 ${state.runners.length} / ${state.runners.length} 名`;
    setFeedback(FEEDBACK_TEXT.idle, '');
    updateNextHint();

    overlayText.textContent = '3';
    overlayText.classList.remove('is-go');
    countdownOverlay.hidden = false;
    resizeCanvas();
    ctx.audio.play('count');

    later(() => {
      overlayText.textContent = '2';
      ctx.audio.play('count');
    }, 720);
    later(() => {
      overlayText.textContent = '1';
      ctx.audio.play('count');
    }, 1440);
    later(() => {
      overlayText.textContent = '开始！';
      overlayText.classList.add('is-go');
      ctx.audio.play('go');
    }, 2160);
    later(() => {
      countdownOverlay.hidden = true;
      if (mode !== 'countdown') return;
      mode = 'racing';
      lastTimestamp = performance.now();
      accumulator = 0;
      rafId = requestAnimationFrame(frame);
      // 倒计时期间离开窗口：比赛开始时立即停表，等孩子回来点“继续比赛”。
      if (pauseOnRaceStart) {
        pauseOnRaceStart = false;
        pauseRace();
      }
    }, 2720);
  }

  function onPlayerFinish() {
    if (!state) return;
    ctx.audio.play('finish');
    setFeedback(FEEDBACK_TEXT.finished, 'is-good');
    updateRankHud();
    flashOverlay.hidden = false;
    if (flashTimer !== null) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => {
      flashOverlay.hidden = true;
      flashTimer = null;
    }, 1200);
  }

  function finishRace() {
    stopLoop();
    mode = 'result';
    paused = false;
    countdownOverlay.hidden = true;
    flashOverlay.hidden = true;
    pauseOverlay.hidden = true;

    const rank = state.player.rank ?? getPlayerRank(state);
    const total = state.runners.length;
    resultRankEl.textContent = `第 ${rank} 名`;
    resultTotalEl.textContent = `${total} 位选手中第 ${rank} 个冲线`;
    resultTimeEl.textContent = `用时 ${formatSeconds(state.player.finishedAt)} 秒`;
    resultMessageEl.textContent = rank === 1 ? '冲线啦！' : '再试一次';
    rankEl.textContent = `第 ${rank} / ${total} 名`;
    resultOverlay.hidden = false;
    renderFrame();
    const primary = resultOverlay.querySelector('.btn-primary');
    if (primary) primary.focus({ preventScroll: true });
  }

  function pauseRace() {
    if (mode !== 'racing' || paused || !state || state.player.finishedAt !== null) return;
    paused = true;
    pauseOverlay.hidden = false;
    for (const [direction, timer] of highlightTimers) {
      clearTimeout(timer);
      keycaps[direction]?.classList.remove('is-active');
    }
    highlightTimers.clear();
  }

  function resumeFromPause() {
    if (mode !== 'racing' || !paused) return;
    ctx.audio.play('click');
    paused = false;
    pauseOverlay.hidden = true;
    lastTimestamp = performance.now();
    accumulator = 0;
  }

  function handlePress(result, direction) {
    if (result.type === 'ignored') return;
    if (result.type === 'wrongFoot') {
      setFeedback(FEEDBACK_TEXT.wrongFoot, 'is-wrong');
      ctx.audio.play('wrongStep');
      updateNextHint();
      return;
    }
    switch (result.feedback) {
      case 'tooFast':
        setFeedback(FEEDBACK_TEXT.tooFast, 'is-warn');
        break;
      case 'tooSlow':
        setFeedback(FEEDBACK_TEXT.tooSlow, 'is-warn');
        break;
      case 'start':
        setFeedback(FEEDBACK_TEXT.start, 'is-good');
        break;
      default:
        setFeedback(FEEDBACK_TEXT.good, 'is-good');
        break;
    }
    ctx.audio.play('step');
    updateNextHint();
    void direction;
  }

  function onKeyDown(event) {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const direction = KEY_TO_DIRECTION[event.key];
    if (!direction) return;
    if (mode !== 'racing' || paused || !state) return;
    if (state.player.finishedAt !== null) return;
    event.preventDefault();
    highlightKey(direction);
    const result = pressPlayer(state, direction, state.time * 1000);
    handlePress(result, direction);
  }

  let windowFocused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;

  function onWindowFocus() {
    windowFocused = true;
  }

  function onWindowBlur() {
    const hadFocus = windowFocused;
    windowFocused = false;
    // 窗口从未获得焦点（如后台面板/嵌入预览）时，点击产生的 blur 不应打断比赛。
    if (!hadFocus) return;
    if (mode === 'countdown') pauseOnRaceStart = true;
    pauseRace();
  }

  function onVisibilityChange() {
    if (!document.hidden) return;
    if (mode === 'countdown') pauseOnRaceStart = true;
    pauseRace();
  }

  function onWindowResize() {
    resizeCanvas();
    if (mode === 'prep') refreshPreviews();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('focus', onWindowFocus);
  window.addEventListener('blur', onWindowBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('resize', onWindowResize);

  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(() => {
      if (!stageSection.hidden) resizeCanvas();
    });
    resizeObserver.observe(canvasWrap);
  }

  return {
    destroy() {
      destroyed = true;
      stopLoop();
      clearCountdownTimers();
      resetKeyVisuals();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('focus', onWindowFocus);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', onWindowResize);
      if (resizeObserver) resizeObserver.disconnect();
    }
  };
}
