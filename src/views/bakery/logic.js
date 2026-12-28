/**
 * 魔法甜品屋纯逻辑（无 DOM / Canvas，可在 Node 中单测）。
 * 流程：读懂英文订单 → 选对甜品 → 烘焙答题（三科轮换）→ 收银算乘法与找零。
 */
import { DESSERTS, INITIAL_UNLOCKED, NUMBER_WORDS, getDessert } from './menu.js';
import { randInt, shuffle } from '../../core/rng.js';

export const SHIFT_TARGET = 5;
export const TIP_COINS = 2;
export const WRONG_SERVE_COINS = 1;
export const MIN_QTY = 2;
export const MAX_QTY = 4;
export const PAID_OPTIONS = [10, 20, 50, 100];

function toCount(value, fallback = 0) {
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

export function createBakeryState() {
  return {
    version: 1,
    coins: 0,
    unlocked: INITIAL_UNLOCKED.slice(),
    sold: {},
    bestRevenue: 0,
    shifts: 0,
    stats: { answered: 0, correct: 0 }
  };
}

/**
 * 把来自服务器 / localStorage 的数据整理成合法状态。
 */
export function normalizeBakeryState(raw) {
  const base = createBakeryState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;

  base.coins = toCount(raw.coins, 0);
  base.bestRevenue = toCount(raw.bestRevenue, 0);
  base.shifts = toCount(raw.shifts, 0);

  const unlocked = new Set(INITIAL_UNLOCKED);
  if (Array.isArray(raw.unlocked)) {
    for (const id of raw.unlocked) {
      if (getDessert(id)) unlocked.add(id);
    }
  }
  base.unlocked = DESSERTS.filter((dessert) => unlocked.has(dessert.id)).map((dessert) => dessert.id);

  if (raw.sold && typeof raw.sold === 'object' && !Array.isArray(raw.sold)) {
    for (const dessert of DESSERTS) {
      const count = toCount(raw.sold[dessert.id], 0);
      if (count > 0) base.sold[dessert.id] = count;
    }
  }

  if (raw.stats && typeof raw.stats === 'object') {
    base.stats.answered = toCount(raw.stats.answered, 0);
    base.stats.correct = Math.min(base.stats.answered, toCount(raw.stats.correct, 0));
  }

  return base;
}

/**
 * 生成一位顾客的订单：1 种甜品、数量 2–4 个（练乘法）、付整钱找零。
 */
export function createOrder(options = {}) {
  const { unlocked, rng = Math.random } = options;
  const unlockedList = Array.isArray(unlocked) ? unlocked : INITIAL_UNLOCKED;
  let pool = unlockedList.map(getDessert).filter(Boolean);
  if (pool.length === 0) pool = INITIAL_UNLOCKED.map(getDessert);

  const dessert = pool[randInt(rng, 0, pool.length - 1)];
  const qty = randInt(rng, MIN_QTY, MAX_QTY);
  const unitPrice = dessert.price;
  const total = unitPrice * qty;
  const paidCandidates = PAID_OPTIONS.filter((value) => value > total);
  let paid;
  if (paidCandidates.length === 0) {
    paid = PAID_OPTIONS[PAID_OPTIONS.length - 1];
  } else if (rng() < 0.6) {
    paid = paidCandidates[0];
  } else {
    paid = paidCandidates[randInt(rng, 0, paidCandidates.length - 1)];
  }
  const change = paid - total;
  const phrase = `${NUMBER_WORDS[qty]} ${qty > 1 ? dessert.enPlural : dessert.en}`;
  const english = `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}, please!`;
  const zh = `${qty} 个${dessert.zh}`;

  return {
    dessertId: dessert.id,
    dessert,
    qty,
    unitPrice,
    total,
    paid,
    change,
    english,
    zh
  };
}

/**
 * 生成收银找零题（4 个选项，含正确答案与常见错解），返回纯数据供界面渲染。
 */
export function buildCheckoutQuestion(order, rng = Math.random) {
  if (!order) throw new Error('缺少订单');
  const dessert = order.dessert ?? getDessert(order.dessertId);
  const { qty, unitPrice, total, paid } = order;
  const change = paid - total;
  const zhName = dessert?.zh ?? '甜品';

  const wrong = new Set();
  const candidates = [
    change + 1,
    change - 1,
    change + 2,
    change - 2,
    change + 10,
    change + 5,
    total,
    total + 1,
    total - 1,
    paid - total + 9
  ];
  for (const value of candidates) {
    if (Number.isInteger(value) && value >= 0 && value !== change) wrong.add(value);
  }
  const distractors = shuffle([...wrong], rng).slice(0, 3);
  let filler = 3;
  while (distractors.length < 3) {
    const value = change + filler;
    if (value >= 0 && value !== change && !distractors.includes(value)) distractors.push(value);
    filler += 1;
  }

  const values = shuffle([change, ...distractors], rng);
  const answer = values.indexOf(change);
  const stem = `客人点了 ${qty} 个${zhName}，每个 ${unitPrice} 元，一共付了 ${paid} 元。应找回多少元？`;
  const explain = `先算总价：${qty} × ${unitPrice} = ${total}（元）；再算找零：${paid} − ${total} = ${change}（元）。`;

  return {
    stem,
    options: values.map((value) => `${value} 元`),
    values,
    answer,
    correctText: `${change} 元`,
    change,
    total,
    paid,
    explain
  };
}

/**
 * 用金币解锁一款新甜品。
 */
export function unlockDessert(state, dessertId) {
  const dessert = getDessert(dessertId);
  if (!dessert) return { ok: false, reason: 'unknown', message: '没有这款甜品哦' };
  if (state.unlocked.includes(dessertId)) return { ok: false, reason: 'owned', message: '这款甜品已经在柜子里啦' };
  if (state.coins < dessert.unlockCost) {
    return {
      ok: false,
      reason: 'no-coins',
      message: `还差 ${dessert.unlockCost - state.coins} 枚金币，多招待几位客人吧`,
      shortfall: dessert.unlockCost - state.coins
    };
  }
  state.coins -= dessert.unlockCost;
  state.unlocked.push(dessertId);
  state.unlocked = DESSERTS.filter((item) => state.unlocked.includes(item.id)).map((item) => item.id);
  return { ok: true, reason: null, message: '', dessert };
}

/**
 * 烘焙答题：记录答题统计，答对得到小费。
 */
export function recordBakeAnswer(state, correct) {
  state.stats.answered += 1;
  if (!correct) return { tip: 0 };
  state.stats.correct += 1;
  return { tip: TIP_COINS };
}

/**
 * 一位顾客的服务结算：收银答对得全款，答错得 1 枚辛苦币；小费另计；销量 +1。
 */
export function recordOrder(state, order, { changeCorrect, tip = 0 }) {
  const earned = changeCorrect ? order.total : WRONG_SERVE_COINS;
  const safeTip = Math.max(0, Math.floor(tip));
  state.coins += earned + safeTip;
  state.sold[order.dessertId] = (state.sold[order.dessertId] ?? 0) + 1;
  return { earned, tip: safeTip, totalGain: earned + safeTip };
}

export function createShift() {
  return {
    target: SHIFT_TARGET,
    served: 0,
    revenue: 0,
    earned: 0,
    tips: 0,
    correct: 0,
    answered: 0
  };
}

// 兼容旧命名：界面里也用它来初始化一轮营业
export const startShift = createShift;

/**
 * 结束一轮营业：更新最佳营业额与营业次数。
 */
export function finishShift(state, shift) {
  state.shifts += 1;
  const revenue = shift?.revenue ?? 0;
  const isNewBest = revenue > state.bestRevenue;
  if (isNewBest) state.bestRevenue = revenue;
  return { isNewBest, best: state.bestRevenue, revenue };
}
