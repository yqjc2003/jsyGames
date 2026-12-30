import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLOT_COUNT,
  START_SUN,
  START_WATER,
  createGardenState,
  checkPlant,
  gardenProgress,
  harvestPlot,
  normalizeGardenState,
  plantAt,
  plotStatus,
  tendPlot
} from '../src/views/garden/logic.js';
import { applyFlowerCatalog, FLOWERS, getFlower } from '../src/views/garden/flowers.js';
import seed from '../data/seed-flowers.json' with { type: 'json' };

applyFlowerCatalog(seed.flowers);

test('花园：初始状态与默认值', () => {
  const state = createGardenState();
  assert.equal(state.sun, START_SUN);
  assert.equal(state.water, START_WATER);
  assert.equal(state.plots.length, PLOT_COUNT);
  assert.ok(state.plots.every((plot) => plot === null));
  assert.equal(FLOWERS.length, 50);
  assert.equal(gardenProgress(state).collected, 0);
  assert.equal(gardenProgress(state).complete, false);
});

test('花园：播种扣除资源，资源不足或花圃被占用时拒绝', () => {
  const state = createGardenState();
  const daisy = getFlower('daisy');
  const res = plantAt(state, 0, 'daisy');
  assert.equal(res.ok, true);
  assert.deepEqual(state.plots[0], { flowerId: 'daisy', stage: 0 });
  assert.equal(state.sun, START_SUN - daisy.cost.sun);
  assert.equal(state.water, START_WATER - daisy.cost.water);
  assert.equal(state.stats.planted, 1);

  assert.equal(plantAt(state, 0, 'tulip').reason, 'occupied');
  assert.equal(plantAt(state, 99, 'tulip').reason, 'bad-plot');
  assert.equal(plantAt(state, 1, 'unknown').reason, 'unknown-flower');

  const lotus = getFlower('lotus');
  state.sun = lotus.cost.sun;
  state.water = lotus.cost.water - 1;
  const lotusCheck = checkPlant(state, 1, 'lotus');
  assert.equal(lotusCheck.ok, false);
  assert.equal(lotusCheck.reason, 'no-water');
  assert.equal(plantAt(state, 1, 'lotus').ok, false);
  assert.equal(state.plots[1], null);

  state.sun = 0;
  state.water = 99;
  assert.equal(checkPlant(state, 1, 'daisy').reason, 'no-sun');
});

test('花园：答对才成长并奖励阳光雨露，答错给安慰阳光；开花后不能再浇水', () => {
  const state = createGardenState();
  plantAt(state, 0, 'daisy'); // 3 阶段
  const sunAfterPlant = state.sun;
  const waterAfterPlant = state.water;

  const wrong = tendPlot(state, 0, false);
  assert.equal(wrong.ok, true);
  assert.equal(wrong.grown, false);
  assert.equal(state.plots[0].stage, 0);
  assert.equal(state.sun, sunAfterPlant + 1);
  assert.equal(state.water, waterAfterPlant);
  assert.equal(state.stats.answered, 1);
  assert.equal(state.stats.correct, 0);

  const c1 = tendPlot(state, 0, true);
  assert.equal(c1.grown, true);
  assert.equal(c1.bloomed, false);
  assert.equal(state.plots[0].stage, 1);
  assert.equal(state.sun, sunAfterPlant + 1 + 2);
  assert.equal(state.water, waterAfterPlant + 1);

  tendPlot(state, 0, true);
  const c3 = tendPlot(state, 0, true);
  assert.equal(c3.bloomed, true);
  assert.equal(state.plots[0].stage, 3);
  assert.equal(plotStatus(state, 0), 'bloomed');
  assert.equal(state.stats.bloomed, 1);
  assert.equal(state.stats.correct, 3);
  assert.equal(state.stats.answered, 4);

  assert.equal(tendPlot(state, 0, true).reason, 'bloomed');
  assert.equal(tendPlot(state, 1, true).reason, 'empty');
});

test('花园：收获进图鉴并空出花圃，可重复种植累计次数', () => {
  const state = createGardenState();
  plantAt(state, 2, 'tulip');
  assert.equal(harvestPlot(state, 2).reason, 'not-bloomed');
  tendPlot(state, 2, true);
  tendPlot(state, 2, true);
  assert.equal(harvestPlot(state, 2).reason, 'not-bloomed');
  tendPlot(state, 2, true);
  const sunBefore = state.sun;
  const waterBefore = state.water;

  const harvested = harvestPlot(state, 2);
  assert.equal(harvested.ok, true);
  assert.equal(harvested.firstTime, true);
  assert.equal(harvested.count, 1);
  assert.equal(harvested.flower.id, 'tulip');
  assert.equal(state.plots[2], null);
  assert.equal(state.collection.tulip, 1);
  assert.equal(state.sun, sunBefore + 1);
  assert.equal(state.water, waterBefore + 1);
  assert.equal(gardenProgress(state).collected, 1);

  // 再种一次同样的话 → 不再算首次
  plantAt(state, 2, 'tulip');
  tendPlot(state, 2, true);
  tendPlot(state, 2, true);
  tendPlot(state, 2, true);
  const again = harvestPlot(state, 2);
  assert.equal(again.firstTime, false);
  assert.equal(again.count, 2);
  assert.equal(state.collection.tulip, 2);
  assert.equal(gardenProgress(state).collected, 1);
  assert.equal(harvestPlot(state, 2).reason, 'empty');
});

test('花园：集齐 50 种花图鉴完成', () => {
  const state = createGardenState();
  for (let i = 0; i < FLOWERS.length; i += 1) {
    state.plots[0] = { flowerId: FLOWERS[i].id, stage: FLOWERS[i].stages };
    const res = harvestPlot(state, 0);
    assert.equal(res.ok, true);
  }
  const progress = gardenProgress(state);
  assert.equal(progress.collected, 50);
  assert.equal(progress.total, 50);
  assert.equal(progress.complete, true);
  assert.equal(state.stats.harvested, 50);
});

test('花园：normalize 能修复损坏数据', () => {
  const fallback = normalizeGardenState(null);
  assert.equal(fallback.sun, START_SUN);
  assert.equal(fallback.plots.length, PLOT_COUNT);

  const normalized = normalizeGardenState({
    sun: -5,
    water: 'abc',
    plots: [
      { flowerId: 'daisy', stage: 99 },
      { flowerId: 'not-a-flower', stage: 1 },
      null,
      { flowerId: 'rose', stage: -3 },
      { flowerId: 'lotus', stage: 2.7 }
    ],
    collection: { daisy: 3, rose: -1, unknown: 5 },
    stats: { answered: 4, correct: -2, planted: 'x' }
  });
  assert.equal(normalized.sun, START_SUN);
  assert.equal(normalized.water, START_WATER);
  assert.equal(normalized.plots.length, PLOT_COUNT);
  assert.deepEqual(normalized.plots[0], { flowerId: 'daisy', stage: 3 });
  assert.equal(normalized.plots[1], null);
  assert.deepEqual(normalized.plots[3], { flowerId: 'rose', stage: 0 });
  assert.deepEqual(normalized.plots[4], { flowerId: 'lotus', stage: 2 });
  assert.deepEqual(normalized.collection, { daisy: 3 });
  assert.equal(normalized.stats.answered, 4);
  assert.equal(normalized.stats.correct, 0);
  assert.equal(normalized.stats.planted, 0);
});

test('花园：正式目录能同时恢复新版花卉和旧版别名', () => {
  const state = normalizeGardenState({ collection: { hydrangea: 1, dandelion: 1 } });
  assert.deepEqual(state.collection, { hydrangea: 1, 'babys-breath': 1 });
  assert.equal(gardenProgress(state).collected, 2);
});

test('花园：图片未就绪时不绘制旧花朵', async () => {
  const { drawFlower } = await import('../src/views/garden/scene.js');
  assert.equal(drawFlower({}, getFlower('rose'), 4, 0, 0), false);
});
