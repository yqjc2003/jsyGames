import { validStem } from './arrangement.js';
/**
 * 魔法花园纯逻辑（无 DOM / Canvas，可在 Node 中单测）。
 * 资源：阳光 ☀ 用来播种，雨露 💧 用来种稀有的花；答对题目会获得阳光与雨露。
 */
import { FLOWERS, getFlower } from './flowers.js';

export const PLOT_COUNT = 8;
export const START_SUN = 6;
export const START_WATER = 4;

export const REWARDS = Object.freeze({
  correct: Object.freeze({ sun: 2, water: 1 }),
  wrong: Object.freeze({ sun: 1, water: 0 }),
  harvest: Object.freeze({ sun: 1, water: 1 })
});

function toCount(value, fallback = 0) {
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}

export function createGardenState() {
  return {
    version: 2,
    stock: {},
    books: [],
    display: null,
    sun: START_SUN,
    water: START_WATER,
    plots: Array.from({ length: PLOT_COUNT }, () => null),
    collection: {},
    stats: { answered: 0, correct: 0, planted: 0, bloomed: 0, harvested: 0 }
  };
}

/**
 * 把来自服务器 / localStorage 的任意数据整理成合法状态；损坏的格子会被清空，不会让页面崩。
 */
export function normalizeGardenState(raw) {
  const base = createGardenState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;

  base.sun = toCount(raw.sun, START_SUN);
  base.water = toCount(raw.water, START_WATER);

  if (Array.isArray(raw.plots)) {
    for (let index = 0; index < PLOT_COUNT; index += 1) {
      const entry = raw.plots[index];
      if (!entry || typeof entry !== 'object') continue;
      const flower = getFlower(entry.flowerId);
      if (!flower) continue;
      const rawStage = Number(entry.stage);
      const stage = Number.isFinite(rawStage) ? Math.min(flower.stages, Math.max(0, Math.floor(rawStage))) : 0;
      base.plots[index] = { flowerId: flower.id, stage };
    }
  }

  if (raw.collection && typeof raw.collection === 'object' && !Array.isArray(raw.collection)) {
    for (const [id, value] of Object.entries(raw.collection)) {
      const flower = getFlower(id);
      const count = toCount(value, 0);
      if (flower && count > 0) base.collection[flower.id] = count;
    }
  }

  // 第一版只有累计收获数。升级后库存耗尽也不能从图鉴补回。
  const stockSource = raw.version >= 2 ? raw.stock : raw.collection;
  if (stockSource && typeof stockSource === 'object' && !Array.isArray(stockSource)) {
    for (const [id, value] of Object.entries(stockSource)) {
      const flower = getFlower(id);
      const count = toCount(value, 0);
      if (flower && count > 0) base.stock[flower.id] = count;
    }
  }
  if (Array.isArray(raw.books))
    base.books = raw.books
      .filter(
        (b) =>
          b &&
          typeof b.id === 'string' &&
          typeof b.name === 'string' &&
          typeof b.date === 'string' &&
          Array.isArray(b.stems) &&
          b.stems.length > 0 &&
          b.stems.length <= 15 &&
          [b.paper, b.ribbon].every((k) => Number.isInteger(k) && k >= 0 && k < 4) &&
          b.stems.every(validStem)
      )
      .map((b) => ({
        ...b,
        stems: b.stems.map((s) => ({ ...s, id: getFlower(s.id).id }))
      }));
  if (base.books.some((b) => b.id === raw.display)) base.display = raw.display;
  if (raw.stats && typeof raw.stats === 'object') {
    for (const key of Object.keys(base.stats)) {
      base.stats[key] = toCount(raw.stats[key], 0);
    }
  }

  return base;
}

/**
 * 能否在某个花圃播种（不修改状态）。
 */
export function checkPlant(state, plotIndex, flowerId) {
  const flower = getFlower(flowerId);
  if (!flower) return { ok: false, reason: 'unknown-flower', message: '没有这种花哦' };
  if (!Number.isInteger(plotIndex) || plotIndex < 0 || plotIndex >= PLOT_COUNT) {
    return { ok: false, reason: 'bad-plot', message: '这里不能种花' };
  }
  if (state.plots[plotIndex]) return { ok: false, reason: 'occupied', message: '这个花圃已经种了花' };
  if (state.sun < flower.cost.sun)
    return { ok: false, reason: 'no-sun', message: '阳光不够啦，先去照料花苗答题吧' };
  if (state.water < flower.cost.water)
    return { ok: false, reason: 'no-water', message: '雨露不够啦，先去照料花苗答题吧' };
  return { ok: true, reason: null, message: '' };
}

/**
 * 在花圃播种：扣除阳光与雨露，花苗从第 0 阶段开始。
 */
export function plantAt(state, plotIndex, flowerId) {
  const check = checkPlant(state, plotIndex, flowerId);
  if (!check.ok) return check;
  const flower = getFlower(flowerId);
  state.sun -= flower.cost.sun;
  state.water -= flower.cost.water;
  state.plots[plotIndex] = { flowerId: flower.id, stage: 0 };
  state.stats.planted += 1;
  return { ok: true, reason: null, message: '', plot: state.plots[plotIndex], flower };
}

/**
 * 照料（浇水）一次：答对则成长 +1 阶段并奖励阳光雨露；答错只给安慰阳光，花不长大。
 */
export function tendPlot(state, plotIndex, correct) {
  const plot = state.plots[plotIndex];
  if (!plot) return { ok: false, reason: 'empty', message: '这个花圃还是空的' };
  const flower = getFlower(plot.flowerId);
  if (!flower) return { ok: false, reason: 'unknown-flower', message: '没有这种花哦' };
  if (plot.stage >= flower.stages)
    return { ok: false, reason: 'bloomed', message: '这朵花已经盛开啦，快去收获吧' };

  state.stats.answered += 1;

  if (!correct) {
    state.sun += REWARDS.wrong.sun;
    return { ok: true, correct: false, grown: false, bloomed: false, gain: { ...REWARDS.wrong }, plot, flower };
  }

  state.stats.correct += 1;
  state.sun += REWARDS.correct.sun;
  state.water += REWARDS.correct.water;
  plot.stage = Math.min(flower.stages, plot.stage + 1);
  const bloomed = plot.stage >= flower.stages;
  if (bloomed) state.stats.bloomed += 1;
  return { ok: true, correct: true, grown: true, bloomed, gain: { ...REWARDS.correct }, plot, flower };
}

/**
 * 收获盛开的花：收进图鉴，花圃空出来可以继续种。
 */
export function harvestPlot(state, plotIndex) {
  const plot = state.plots[plotIndex];
  if (!plot) return { ok: false, reason: 'empty', message: '这个花圃还是空的' };
  const flower = getFlower(plot.flowerId);
  if (!flower) return { ok: false, reason: 'unknown-flower', message: '没有这种花哦' };
  if (plot.stage < flower.stages)
    return { ok: false, reason: 'not-bloomed', message: '花还没开呢，再答对几题照料它吧' };

  const previous = state.collection[flower.id] ?? 0;
  state.collection[flower.id] = previous + 1;
  state.stock[flower.id] = (state.stock[flower.id] || 0) + 1;
  state.plots[plotIndex] = null;
  state.sun += REWARDS.harvest.sun;
  state.water += REWARDS.harvest.water;
  state.stats.harvested += 1;
  return {
    ok: true,
    flower,
    firstTime: previous === 0,
    count: previous + 1,
    gain: { ...REWARDS.harvest }
  };
}

/**
 * 图鉴进度：已收集的种类数 / 总种类数。
 */
export function gardenProgress(state) {
  const collected = FLOWERS.filter((flower) => (state.collection[flower.id] ?? 0) > 0).length;
  return { collected, total: FLOWERS.length, complete: collected >= FLOWERS.length };
}

/**
 * 花圃「状态」：'empty' | 'growing' | 'bloomed'。
 */
export function plotStatus(state, plotIndex) {
  const plot = state.plots[plotIndex];
  if (!plot) return 'empty';
  const flower = getFlower(plot.flowerId);
  if (!flower) return 'empty';
  return plot.stage >= flower.stages ? 'bloomed' : 'growing';
}
