/**
 * 魔法甜品屋（#/bakery）：
 * 读英文订单 → 从甜品柜选出正确甜品 → 烘焙答题（语文/数学/英语轮换，答对得小费）→ 收银找零（乘法 + 减法）。
 * 金币可解锁新甜品；每 5 位顾客结算一次，记录最佳营业额。进度存入 /api/game-state/bakery。
 */
import { clear, el } from '../../core/dom.js';
import { SUBJECT_NAMES } from '../../core/labels.js';
import { createQuizCard } from '../../core/quiz-card.js';
import { createQuestionDeck, loadQuestionBank, reportQuestionResult } from '../../core/question-pool.js';
import { loadGameState, saveGameState } from '../../core/game-state.js';
import { DESSERTS, getDessert } from './menu.js';
import {
  SHIFT_TARGET,
  TIP_COINS,
  buildCheckoutQuestion,
  createBakeryState,
  createOrder,
  createShift,
  finishShift,
  normalizeBakeryState,
  recordBakeAnswer,
  recordOrder,
  unlockDessert
} from './logic.js';
import { renderCustomer as drawCustomerPortrait, renderDessertThumb } from './scene.js';

const GAME_ID = 'bakery';

const CUSTOMERS = [
  { kind: 'bunny', name: '小兔', accent: '#ffb3cf' },
  { kind: 'bear', name: '小熊', accent: '#8fd3ff' },
  { kind: 'cat', name: '小花猫', accent: '#ffd166' },
  { kind: 'fox', name: '小狐狸', accent: '#ffd166' },
  { kind: 'panda', name: '小熊猫', accent: '#7ed6a5' },
  { kind: 'chick', name: '小鸡', accent: '#ff8fb3' }
];

export function mountBakery(root, ctx) {
  let destroyed = false;
  let ready = false;
  let state = createBakeryState();
  let deck = null;
  let bankError = null;

  let phase = 'idle'; // idle | order | bake | checkout | summary
  let order = null;
  let customer = CUSTOMERS[0];
  let shift = createShift();
  let checkoutQuestion = null;
  let checkoutAnswered = false;
  let lastBakeCorrect = false;
  let selectedDessertId = null;
  let summaryData = null;

  let toastTimer = null;
  let busyTimer = null;
  const shakeTimers = new Map();

  const quizCard = createQuizCard({ audio: ctx.audio });

  /* ------------------------------------------------------------------ */
  /* 顶栏与框架                                                          */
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
    { class: 'topbar topbar--wide topbar--compact bakery-topbar' },
    el('a', { class: 'back-link', href: '#/' }, '← 返回首页'),
    el('span', { class: 'topbar-center' }, '魔法甜品屋'),
    el('div', { class: 'topbar-right' }, soundButton)
  );

  const coinsEl = el('b', {}, '0');
  const bestEl = el('b', {}, '0');

  /* ------------------------------------------------------------------ */
  /* 店铺场景                                                            */
  /* ------------------------------------------------------------------ */

  const customerCanvas = el('canvas', {
    class: 'customer-canvas',
    role: 'img',
    'aria-label': '甜品店顾客'
  });
  const customerNameEl = el('span', { class: 'customer-name' }, '');
  const customerBox = el('div', { class: 'customer-box' }, customerCanvas, customerNameEl);

  const stepChips = ['order', 'bake', 'checkout'].map((step, index) =>
    el(
      'li',
      { class: 'step-chip', dataset: { step } },
      el('span', { class: 'step-num' }, String(index + 1)),
      el('span', {}, ['读订单', '烘焙', '收银'][index])
    )
  );
  const stepTrack = el('ol', { class: 'step-track', 'aria-label': '服务步骤' }, stepChips);

  // 订单卡
  const orderEnEl = el('p', { class: 'order-en' }, '');
  const orderZhEl = el('p', { class: 'order-feedback', hidden: true }, '');
  const orderCard = el(
    'div',
    { class: 'service-card order-card' },
    el('span', { class: 'step-pill' }, '第 1 步 · 读懂订单'),
    orderEnEl,
    el('p', { class: 'order-hint' }, '从甜品柜里选出客人说的那一款吧～'),
    orderZhEl
  );

  // 烘焙卡
  const bakeCard = el(
    'div',
    { class: 'service-card bake-card', hidden: true },
    el('span', { class: 'step-pill step-pill--bake' }, '第 2 步 · 烘焙'),
    el('p', { class: 'bake-text' }, '🧁 正在烘焙……答对题目就能完美出炉！')
  );

  // 收银卡
  const checkoutStemEl = el('h3', { class: 'checkout-stem' }, '');
  const checkoutOptionsEl = el('div', { class: 'checkout-options', role: 'group', 'aria-label': '收银选项' });
  const checkoutVerdictEl = el('p', { class: 'checkout-verdict' }, '');
  const checkoutAnswerEl = el('p', { class: 'checkout-answer' }, '');
  const checkoutExplainEl = el('p', { class: 'checkout-explain' }, '');
  const checkoutNextButton = el('button', { type: 'button', class: 'btn btn-primary checkout-next' }, '下一位顾客 →');
  const checkoutFeedbackEl = el(
    'div',
    { class: 'checkout-feedback', hidden: true, 'aria-live': 'polite' },
    checkoutVerdictEl,
    checkoutAnswerEl,
    checkoutExplainEl,
    el('div', { class: 'checkout-feedback-actions' }, checkoutNextButton)
  );
  const checkoutCard = el(
    'div',
    { class: 'service-card checkout-card', hidden: true },
    el('span', { class: 'step-pill step-pill--pay' }, '第 3 步 · 收银找零'),
    checkoutStemEl,
    checkoutOptionsEl,
    checkoutFeedbackEl
  );

  // 待机卡
  const startShiftButton = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-accent bakery-start-btn',
      onclick: () => {
        ctx.audio.unlock();
        ctx.audio.play('click');
        startNewShift();
      }
    },
    '开始营业'
  );
  const idleCard = el(
    'div',
    { class: 'service-card idle-card' },
    el('span', { class: 'step-pill' }, '准备开店'),
    el('p', { class: 'idle-title' }, '系好围裙，把甜品摆上柜吧！'),
    el(
      'p',
      { class: 'idle-text' },
      `每位客人 3 步：读懂英文订单 → 答一道烘焙题 → 收银找零。每轮招待 ${SHIFT_TARGET} 位客人，赚到的金币可以解锁新甜品。`
    ),
    startShiftButton
  );

  // 小结卡
  const summaryCard = el('div', { class: 'service-card summary-card', hidden: true });

  const servicePanel = el(
    'div',
    { class: 'service-panel', 'aria-live': 'polite' },
    idleCard,
    orderCard,
    bakeCard,
    checkoutCard,
    summaryCard
  );

  const shopScene = el(
    'section',
    { class: 'shop-scene', 'aria-label': '甜品店柜台' },
    el('div', { class: 'shop-awning', 'aria-hidden': 'true' }),
    stepTrack,
    el('div', { class: 'shop-counter' }, customerBox, servicePanel),
    el('div', { class: 'shop-counter-front', 'aria-hidden': 'true' })
  );

  /* ------------------------------------------------------------------ */
  /* 甜品柜                                                              */
  /* ------------------------------------------------------------------ */

  const shelfCards = new Map();
  const shelfGrid = el('div', { class: 'shelf-grid' });

  for (const dessert of DESSERTS) {
    const thumb = el('canvas', { class: 'dessert-thumb', 'aria-hidden': 'true' });
    renderDessertThumb(thumb, dessert.id, 88);
    const metaEl = el('span', { class: 'dessert-meta' }, '');
    const checkEl = el('span', { class: 'dessert-check', 'aria-hidden': 'true' }, '✓');
    const lockEl = el('span', { class: 'dessert-lock', 'aria-hidden': 'true' }, '🔒');
    const button = el(
      'button',
      {
        type: 'button',
        class: 'dessert-card',
        dataset: { dessert: dessert.id },
        onclick: () => handleDessertClick(dessert.id)
      },
      el('span', { class: 'dessert-thumb-wrap' }, thumb, checkEl, lockEl),
      el('span', { class: 'dessert-en' }, dessert.en),
      metaEl
    );
    shelfCards.set(dessert.id, { button, metaEl, dessert });
    shelfGrid.appendChild(button);
  }

  const shelfHintEl = el('p', { class: 'shelf-hint' }, '看英文选甜品 · 答对烘焙题 +2 小费 · 金币解锁新甜品');
  const shelfPanel = el(
    'aside',
    { class: 'shelf-panel', 'aria-label': '甜品柜' },
    el(
      'div',
      { class: 'shelf-head' },
      el('h2', { class: 'shelf-title' }, '甜品柜'),
      shelfHintEl
    ),
    shelfGrid
  );

  const toastEl = el('div', { class: 'bakery-toast', role: 'status', 'aria-live': 'polite', hidden: true }, '');

  const main = el(
    'main',
    { class: 'bakery-main' },
    el(
      'div',
      { class: 'bakery-hud' },
      el(
        'div',
        { class: 'bakery-intro' },
        el('h1', { class: 'bakery-heading' }, '魔法甜品屋'),
        el('p', { class: 'bakery-sub' }, '读懂英文订单，答对烘焙题，再算对找零，把甜甜的小店经营得红红火火。')
      ),
      el(
        'div',
        { class: 'bakery-resources' },
        el('span', { class: 'bakery-chip bakery-chip--coin' }, el('span', { 'aria-hidden': 'true' }, '🪙'), '金币', coinsEl),
        el('span', { class: 'bakery-chip bakery-chip--best' }, el('span', { 'aria-hidden': 'true' }, '🏆'), '最佳营业额', bestEl)
      )
    ),
    el('div', { class: 'bakery-layout' }, shopScene, shelfPanel),
    toastEl
  );

  clear(root);
  root.append(topbar, main);

  /* ------------------------------------------------------------------ */
  /* 提示与 HUD                                                          */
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

  function updateHud() {
    coinsEl.textContent = String(state.coins);
    bestEl.textContent = String(state.bestRevenue);
  }

  function persist() {
    saveGameState(GAME_ID, state);
  }

  /* ------------------------------------------------------------------ */
  /* 渲染                                                                */
  /* ------------------------------------------------------------------ */

  function refreshShelf() {
    for (const [id, entry] of shelfCards) {
      const { button, metaEl, dessert } = entry;
      const owned = state.unlocked.includes(id);
      const selected = selectedDessertId === id;
      const canPick = phase === 'order';
      button.classList.toggle('is-locked', !owned);
      button.classList.toggle('is-affordable', !owned && state.coins >= dessert.unlockCost);
      button.classList.toggle('is-selected', owned && selected);
      button.classList.toggle('is-muted', owned && !canPick && !selected);
      button.setAttribute('aria-pressed', String(owned && selected));
      if (owned) {
        metaEl.textContent = `¥${dessert.price} / 个`;
        button.setAttribute('aria-label', `${dessert.en}，每个 ${dessert.price} 元${selected ? '，已选中' : ''}`);
      } else {
        metaEl.textContent = `${dessert.unlockCost} 金币解锁`;
        button.setAttribute('aria-label', `${dessert.en}，未解锁，需要 ${dessert.unlockCost} 金币解锁`);
      }
    }
  }

  function setPhase(next) {
    phase = next;
    orderCard.hidden = !(next === 'order' || next === 'bake');
    bakeCard.hidden = next !== 'bake';
    checkoutCard.hidden = next !== 'checkout';
    idleCard.hidden = next !== 'idle';
    summaryCard.hidden = next !== 'summary';
    const activeIndex = next === 'order' ? 0 : next === 'bake' ? 1 : next === 'checkout' ? 2 : -1;
    stepChips.forEach((chip, index) => {
      chip.classList.toggle('is-active', index === activeIndex);
      chip.classList.toggle('is-done', activeIndex >= 0 && index < activeIndex);
    });
    stepTrack.hidden = next === 'idle' || next === 'summary';
    refreshShelf();
  }

  function renderCustomer() {
    drawCustomerPortrait(customerCanvas, customer.kind, customer.accent);
    customerNameEl.textContent = `${customer.name}客人`;
  }

  function renderCheckout() {
    checkoutStemEl.textContent = checkoutQuestion.stem;
    checkoutFeedbackEl.hidden = true;
    checkoutOptionsEl.hidden = false;
    checkoutOptionsEl.replaceChildren();
    checkoutOptionsEl.classList.remove('is-answered');
    checkoutQuestion.options.forEach((text, index) => {
      const button = el(
        'button',
        {
          type: 'button',
          class: 'checkout-option',
          dataset: { index: String(index) },
          onclick: () => answerCheckout(index)
        },
        el('span', { class: 'checkout-letter', 'aria-hidden': 'true' }, String.fromCharCode(65 + index)),
        el('span', { class: 'checkout-option-text' }, text),
        el('span', { class: 'checkout-mark', 'aria-hidden': 'true' }, '')
      );
      checkoutOptionsEl.appendChild(button);
    });
  }

  function answerCheckout(index) {
    if (phase !== 'checkout' || checkoutAnswered) return;
    checkoutAnswered = true;
    const buttons = Array.from(checkoutOptionsEl.querySelectorAll('.checkout-option'));
    const correct = index === checkoutQuestion.answer;

    buttons.forEach((button, buttonIndex) => {
      button.disabled = true;
      button.classList.toggle('is-correct', buttonIndex === checkoutQuestion.answer);
      button.classList.toggle('is-wrong', buttonIndex === index && !correct);
      button.classList.toggle('is-dim', buttonIndex !== checkoutQuestion.answer && buttonIndex !== index);
      const mark = button.querySelector('.checkout-mark');
      if (mark) {
        if (buttonIndex === checkoutQuestion.answer) mark.textContent = '✓';
        else if (buttonIndex === index) mark.textContent = '✕';
      }
    });

    const tip = lastBakeCorrect ? TIP_COINS : 0;
    const result = recordOrder(state, order, { changeCorrect: correct, tip });
    shift.served += 1;
    shift.revenue += result.totalGain;
    shift.earned += result.earned;
    shift.tips += result.tip;
    persist();
    updateHud();
    refreshShelf();
    ctx.audio.play(correct ? 'coin' : 'wrong');

    checkoutVerdictEl.textContent = correct
      ? `找零正确！收入 ${result.earned} 金币${result.tip > 0 ? `，还有 ${result.tip} 枚小费` : ''}`
      : `差一点～ 这次只收到 ${result.earned} 枚辛苦币${result.tip > 0 ? `，小费 ${result.tip} 枚` : ''}`;
    checkoutAnswerEl.textContent = `正确答案：${checkoutQuestion.correctText}`;
    checkoutExplainEl.textContent = checkoutQuestion.explain;
    checkoutNextButton.textContent = shift.served >= shift.target ? '看本轮小结 →' : '下一位顾客 →';
    checkoutCard.classList.toggle('is-correct', correct);
    checkoutCard.classList.toggle('is-wrong', !correct);
    checkoutFeedbackEl.hidden = false;
  }

  function renderSummary() {
    const { revenue, tips, correct, answered, isNewBest, best } = summaryData;
    summaryCard.classList.remove('is-correct', 'is-wrong');
    summaryCard.replaceChildren(
      el('span', { class: 'step-pill step-pill--done' }, '本轮营业结束'),
      el('p', { class: 'summary-title' }, '🎉 辛苦啦！小店今天很热闹'),
      el(
        'div',
        { class: 'summary-grid' },
        el('div', { class: 'summary-cell' }, el('span', {}, '招待客人'), el('b', {}, `${SHIFT_TARGET} 位`)),
        el('div', { class: 'summary-cell' }, el('span', {}, '本轮营业额'), el('b', {}, `${revenue} 金币`)),
        el('div', { class: 'summary-cell' }, el('span', {}, '其中小费'), el('b', {}, `${tips} 金币`)),
        el('div', { class: 'summary-cell' }, el('span', {}, '答题正确'), el('b', {}, `${correct}/${answered}`))
      ),
      el(
        'p',
        { class: 'summary-best' },
        isNewBest && revenue > 0 ? `🏆 新纪录！最佳营业额刷新为 ${best} 金币` : `最佳营业额：${best} 金币`,
        state.coins >= 0 ? ` · 现在有 ${state.coins} 枚金币，可以去甜品柜解锁新甜品` : ''
      ),
      el(
        'div',
        { class: 'summary-actions' },
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn-accent',
            onclick: () => {
              ctx.audio.play('click');
              startNewShift();
            }
          },
          '继续营业'
        )
      )
    );
  }

  /* ------------------------------------------------------------------ */
  /* 流程                                                                */
  /* ------------------------------------------------------------------ */

  function startNewShift() {
    if (!ready) return;
    shift = createShift();
    summaryData = null;
    nextCustomer();
  }

  function nextCustomer() {
    order = createOrder({ unlocked: state.unlocked });
    const previousKind = customer.kind;
    const candidates = CUSTOMERS.filter((item) => item.kind !== previousKind || CUSTOMERS.length === 1);
    customer = candidates[Math.floor(Math.random() * candidates.length)] ?? CUSTOMERS[0];
    selectedDessertId = null;
    checkoutQuestion = null;
    checkoutAnswered = false;
    lastBakeCorrect = false;
    orderZhEl.hidden = true;
    orderZhEl.textContent = '';
    orderEnEl.textContent = order.english;
    checkoutCard.classList.remove('is-correct', 'is-wrong');
    renderCustomer();
    setPhase('order');
  }

  function handleDessertClick(dessertId) {
    if (!ready) return;
    ctx.audio.unlock();
    const dessert = getDessert(dessertId);
    if (!dessert) return;

    if (!state.unlocked.includes(dessertId)) {
      const res = unlockDessert(state, dessertId);
      if (!res.ok) {
        ctx.audio.play('wrong');
        showToast(res.message);
        return;
      }
      ctx.audio.play('unlock');
      persist();
      updateHud();
      refreshShelf();
      showToast(`🎉 解锁了 ${dessert.en}（${dessert.zh}）！以后客人可能会点它哦`, 3200);
      return;
    }

    if (phase !== 'order') return;

    if (dessertId !== order.dessertId) {
      ctx.audio.play('wrong');
      const entry = shelfCards.get(dessertId);
      if (entry) {
        entry.button.classList.remove('is-shaking');
        void entry.button.offsetWidth;
        entry.button.classList.add('is-shaking');
        if (shakeTimers.has(dessertId)) clearTimeout(shakeTimers.get(dessertId));
        shakeTimers.set(
          dessertId,
          setTimeout(() => {
            entry.button.classList.remove('is-shaking');
            shakeTimers.delete(dessertId);
          }, 420)
        );
      }
      showToast('不是这一款哦～ 再读一遍订单，找一找一样的英文单词');
      return;
    }

    selectedDessertId = dessertId;
    ctx.audio.play('pop');
    orderZhEl.hidden = false;
    orderZhEl.textContent = `✓ ${order.english.replace(', please!', '')} = ${order.zh}`;
    refreshShelf();
    setPhase('bake');
    if (busyTimer) clearTimeout(busyTimer);
    busyTimer = setTimeout(() => {
      busyTimer = null;
      openBakeQuiz();
    }, 680);
  }

  function openBakeQuiz() {
    if (destroyed) return;
    const question = deck?.next() ?? null;
    if (!question) {
      lastBakeCorrect = false;
      showToast(bankError ? '题库没读出来，这次烘焙先跳过～' : '题库里暂时没有题目，先跳过烘焙');
      goCheckout();
      return;
    }
    const subjectName = SUBJECT_NAMES[question.subject] ?? '小';
    quizCard.open({
      question,
      kicker: '烘焙时间',
      lead: `为「${order.dessert.zh}」完成烘焙：答对这道${subjectName}题，完美出炉还能多拿 ${TIP_COINS} 枚小费！`,
      dismissible: false,
      continueLabel: '出炉啦',
      onDone: (result) => {
        if (destroyed) return;
        reportQuestionResult(question, result.correct);
        lastBakeCorrect = result.correct;
        const { tip } = recordBakeAnswer(state, result.correct);
        shift.correct += result.correct ? 1 : 0;
        shift.answered += 1;
        persist();
        updateHud();
        if (!result.correct) showToast('没关系，蛋糕照样出炉～ 只是这次没有小费');
        goCheckout();
      }
    });
  }

  function goCheckout() {
    if (destroyed) return;
    checkoutQuestion = buildCheckoutQuestion(order);
    checkoutAnswered = false;
    renderCheckout();
    setPhase('checkout');
  }

  checkoutNextButton.addEventListener('click', () => {
    if (destroyed) return;
    ctx.audio.play('click');
    if (shift.served >= shift.target) {
      const result = finishShift(state, shift);
      persist();
      updateHud();
      summaryData = { ...shift, ...result };
      renderSummary();
      setPhase('summary');
      ctx.audio.play('finish');
    } else {
      nextCustomer();
    }
  });

  /* ------------------------------------------------------------------ */
  /* 初始化                                                              */
  /* ------------------------------------------------------------------ */

  async function init() {
    try {
      const [saved, bank] = await Promise.all([
        loadGameState(GAME_ID, normalizeBakeryState),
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
    updateHud();
    refreshShelf();
    setPhase('idle');
    orderEnEl.textContent = 'Two strawberry cakes, please!';
    drawCustomerPortrait(customerCanvas, CUSTOMERS[0].kind, CUSTOMERS[0].accent);
    customerNameEl.textContent = `${CUSTOMERS[0].name}客人`;
    if (bankError) showToast('题库读取失败，烘焙题会跳过，刷新页面再试试', 3400);
  }

  updateHud();
  refreshShelf();
  setPhase('idle');
  orderEnEl.textContent = 'Two strawberry cakes, please!';
  drawCustomerPortrait(customerCanvas, CUSTOMERS[0].kind, CUSTOMERS[0].accent);
  customerNameEl.textContent = `${CUSTOMERS[0].name}客人`;
  init();

  return {
    destroy() {
      destroyed = true;
      if (toastTimer) clearTimeout(toastTimer);
      if (busyTimer) clearTimeout(busyTimer);
      for (const timer of shakeTimers.values()) clearTimeout(timer);
      shakeTimers.clear();
      quizCard.destroy();
    }
  };
}
