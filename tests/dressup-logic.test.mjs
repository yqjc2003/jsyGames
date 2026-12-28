import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORY_IDS, ITEMS, THEMES, getItem, itemsOfCategory } from '../src/views/dressup/items.js';
import {
  REPEAT_REWARD,
  START_STARS,
  THEME_REWARD,
  awardAnswer,
  canUnlockItem,
  checkRunway,
  completedThemeCount,
  completeRunway,
  createDressupState,
  equipItem,
  evaluateTheme,
  normalizeDressupState,
  themeState,
  unlockItem
} from '../src/views/dressup/logic.js';

function cheapestFor(requirement) {
  const candidates = ITEMS.filter(
    (item) => item.category === requirement.category && requirement.tags.some((tag) => item.tags.includes(tag))
  ).sort((a, b) => a.price - b.price || a.id.localeCompare(b.id));
  return candidates[0] ?? null;
}

test('衣柜数据：27 件单品、5 个部位、4 个主题，覆盖完整且可满足', () => {
  assert.equal(new Set(ITEMS.map((item) => item.id)).size, ITEMS.length);
  assert.equal(ITEMS.length, 27);

  for (const category of CATEGORY_IDS) {
    assert.ok(itemsOfCategory(category).length >= 4, `${category} 部位至少 4 件单品`);
  }

  for (const item of ITEMS) {
    assert.ok(CATEGORY_IDS.includes(item.category), `${item.id} 部位不合法`);
    assert.ok(item.name.length > 0 && item.en.length > 0, `${item.id} 缺少名称`);
    assert.ok(Number.isInteger(item.price) && item.price >= 0, `${item.id} 价格不合法`);
    assert.ok(Array.isArray(item.tags) && item.tags.length > 0, `${item.id} 缺少 tags`);
  }

  const state = createDressupState();
  assert.equal(state.unlocked.length, 10);
  for (const id of state.unlocked) {
    assert.equal(getItem(id).price, 0, `初始单品 ${id} 应为 0 星`);
  }
  for (const category of CATEGORY_IDS) {
    const item = getItem(state.outfit[category]);
    assert.ok(item, `默认搭配缺少 ${category}`);
    assert.equal(item.category, category);
    assert.ok(state.unlocked.includes(item.id), `默认搭配 ${item.id} 应已解锁`);
  }

  assert.equal(THEMES.length, 4);
  for (const theme of THEMES) {
    assert.equal(theme.requirements.length, 3, `${theme.id} 应有 3 条要求`);
    const categories = theme.requirements.map((requirement) => requirement.category);
    assert.equal(new Set(categories).size, 3, `${theme.id} 的 3 条要求应位于不同部位`);
    for (const requirement of theme.requirements) {
      assert.ok(CATEGORY_IDS.includes(requirement.category), `${theme.id} 要求部位不合法`);
      const satisfiers = ITEMS.filter(
        (item) => item.category === requirement.category && requirement.tags.some((tag) => item.tags.includes(tag))
      );
      assert.ok(satisfiers.length >= 1, `${theme.id} 的要求「${requirement.label}」没有可满足的单品`);
    }
  }
});

test('主题判定：默认搭配满足「春日花园」，其他主题需要换装', () => {
  const state = createDressupState();
  const garden = themeState(state, 'garden');
  assert.equal(garden.complete, true);
  assert.equal(garden.metCount, 3);
  assert.equal(garden.completed, false);

  const starry = themeState(state, 'starry');
  assert.equal(starry.complete, false);
  assert.equal(starry.metCount, 0); // 默认裙子粉、蝴蝶结、花园背景都不满足夜晚主题
  assert.equal(starry.missingLabels.length, 3);

  const sporty = themeState(state, 'sporty');
  assert.equal(sporty.complete, false);
  assert.equal(sporty.metCount, 0); // 默认的粉裙子、长直发、小皮鞋都不是运动风
  assert.equal(sporty.missingLabels.length, 3);

  // 换一条裙子后，实时判定跟着变化
  const equip = equipItem(state, 'dress', 'dress-casual');
  assert.equal(equip.ok, true);
  assert.equal(evaluateTheme('garden', state.outfit).metCount, 2);
  assert.equal(themeState(state, 'sporty').complete, false);
  assert.equal(themeState(state, 'sporty').metCount, 1);
  assert.equal(themeState(state, 'sporty').missingLabels.length, 2);
});

test('灵感答题：答对 +1 灵感星，答错只记答题数', () => {
  const state = createDressupState();
  const correct = awardAnswer(state, true);
  assert.equal(correct.starEarned, 1);
  assert.equal(correct.stars, START_STARS + 1);
  assert.equal(state.stats.answered, 1);
  assert.equal(state.stats.correct, 1);

  const wrong = awardAnswer(state, false);
  assert.equal(wrong.starEarned, 0);
  assert.equal(wrong.stars, START_STARS + 1);
  assert.equal(state.stats.answered, 2);
  assert.equal(state.stats.correct, 1);
});

test('解锁与换装：灵感星不足不能解锁，解锁后扣除灵感星并能换上', () => {
  const state = createDressupState();
  assert.equal(canUnlockItem(state, 'nope').reason, 'unknown-item');
  assert.equal(canUnlockItem(state, 'hair-long').reason, 'owned');

  // 薄荷纱裙 4 星：先用掉灵感星让余额不足
  state.stars = 3;
  const poor = unlockItem(state, 'dress-green');
  assert.equal(poor.ok, false);
  assert.equal(poor.reason, 'no-stars');
  assert.equal(poor.shortfall, 1);
  assert.equal(state.unlocked.includes('dress-green'), false);
  assert.equal(state.stars, 3);

  state.stars = 5;
  const ok = unlockItem(state, 'dress-green');
  assert.equal(ok.ok, true);
  assert.equal(ok.stars, 1);
  assert.equal(state.unlocked.includes('dress-green'), true);
  assert.equal(unlockItem(state, 'dress-green').reason, 'owned');

  // 已解锁前后都能换装，部位不匹配或未解锁会被拒绝
  assert.equal(equipItem(state, 'dress', 'dress-green').ok, true);
  assert.equal(state.outfit.dress, 'dress-green');
  assert.equal(equipItem(state, 'hair', 'dress-green').reason, 'wrong-category');
  assert.equal(equipItem(state, 'hair', 'nope').reason, 'unknown-item');
  assert.equal(equipItem(state, 'accessory', 'acc-crown').reason, 'locked');
  assert.equal(state.outfit.dress, 'dress-green');
});

test('走秀：要求没满足不能走秀，首次完成 +3，重玩 +1', () => {
  const state = createDressupState();
  const blocker = checkRunway(state, 'starry');
  assert.equal(blocker.ok, false);
  assert.equal(blocker.reason, 'requirements-unmet');
  assert.equal(blocker.missing.length, 3);
  assert.equal(completeRunway(state, 'starry').reason, 'requirements-unmet');
  assert.equal(completedThemeCount(state), 0);

  assert.equal(checkRunway(state, 'garden').ok, true);
  assert.equal(checkRunway(state, 'nope').reason, 'unknown-theme');

  const first = completeRunway(state, 'garden');
  assert.equal(first.ok, true);
  assert.equal(first.firstTime, true);
  assert.equal(first.reward, THEME_REWARD);
  assert.equal(first.stars, START_STARS + 3);
  assert.equal(first.completedThemes, 1);
  assert.equal(state.themes.garden.completed, true);
  assert.equal(state.themes.garden.times, 1);
  assert.equal(state.stats.shows, 1);

  const again = completeRunway(state, 'garden');
  assert.equal(again.ok, true);
  assert.equal(again.firstTime, false);
  assert.equal(again.reward, REPEAT_REWARD);
  assert.equal(again.stars, START_STARS + 4);
  assert.equal(state.themes.garden.times, 2);
  assert.equal(state.stats.shows, 2);
  assert.equal(themeState(state, 'garden').completed, true);
});

test('进阶：不靠额外答题，按顺序完成 4 个主题可获得足够的灵感星解锁所需单品', () => {
  const state = createDressupState();
  const order = ['garden', 'sporty', 'starry', 'snow'];

  for (const themeId of order) {
    const theme = THEMES.find((entry) => entry.id === themeId);
    for (const requirement of theme.requirements) {
      const evaluation = evaluateTheme(theme, state.outfit);
      const entry = evaluation.items.find((row) => row.label === requirement.label);
      if (entry.met) continue;
      const target = cheapestFor(requirement);
      assert.ok(target, `${themeId} 缺少可满足「${requirement.label}」的单品`);
      if (!state.unlocked.includes(target.id)) {
        assert.ok(state.stars >= target.price, `${themeId} 的灵感星不足以解锁 ${target.id}`);
        const unlocked = unlockItem(state, target.id);
        assert.equal(unlocked.ok, true);
      }
      assert.equal(equipItem(state, target.category, target.id).ok, true);
    }
    assert.equal(checkRunway(state, themeId).ok, true, `${themeId} 换装后应满足全部要求`);
    const result = completeRunway(state, themeId);
    assert.equal(result.ok, true);
    assert.equal(result.firstTime, true);
    assert.equal(result.reward, THEME_REWARD);
  }

  assert.equal(completedThemeCount(state), 4);
  // 共花掉 2（运动）+ 6（星空）+ 7（雪国）= 15 颗灵感星
  assert.equal(state.stars, START_STARS + 4 * THEME_REWARD - (2 + 6 + 7));
  assert.equal(state.stats.shows, 4);
});

test('normalizeDressupState：修复损坏的数据，保留合法进度', () => {
  const fallback = normalizeDressupState(null);
  assert.equal(fallback.stars, START_STARS);
  assert.equal(fallback.unlocked.length, 10);
  assert.equal(fallback.outfit.dress, 'dress-pink');
  assert.equal(completedThemeCount(fallback), 0);

  const repaired = normalizeDressupState({
    stars: -20,
    unlocked: ['dress-pink', 'dress-green', 'dress-green', 'not-a-real-item', 42],
    outfit: { hair: 'hair-pony', dress: 'dress-blue', accessory: 'dress-pink', shoes: 7, background: 'bg-night' },
    themes: {
      garden: { completed: true, times: 0 },
      starry: { completed: 'yes', times: '3' },
      sporty: null
    },
    stats: { answered: 5, correct: 9, shows: -2 }
  });

  assert.equal(repaired.stars, 0, '负的灵感星归零');
  // 初始单品一定保留，合法解锁项保留并去重，非法项被过滤
  assert.equal(repaired.unlocked.includes('dress-green'), true);
  assert.equal(repaired.unlocked.includes('dress-blue'), false);
  assert.equal(repaired.unlocked.includes('not-a-real-item'), false);
  assert.equal(repaired.unlocked.length, 11);
  assert.equal(new Set(repaired.unlocked).size, repaired.unlocked.length);

  // hair-pony 未解锁 → 回退默认发型；dress-blue 未解锁 → 默认裙子； accessory 部位不符 → 默认配饰；shoes 非法 → 默认鞋
  assert.equal(repaired.outfit.hair, 'hair-long');
  assert.equal(repaired.outfit.dress, 'dress-pink');
  assert.equal(repaired.outfit.accessory, 'acc-bow');
  assert.equal(repaired.outfit.shoes, 'shoe-flat');
  assert.equal(repaired.outfit.background, 'bg-garden', 'bg-night 未解锁，回退默认背景');

  assert.equal(repaired.themes.garden.completed, true);
  assert.equal(repaired.themes.garden.times, 1, '已完成的主题次数至少为 1');
  assert.equal(repaired.themes.starry.completed, false);
  assert.equal(repaired.themes.starry.times, 0);
  assert.equal(repaired.themes.sporty.completed, false);

  assert.equal(repaired.stats.answered, 5);
  assert.equal(repaired.stats.correct, 5, '答对数不能超过答题数');
  assert.equal(repaired.stats.shows, 0);

  // 合法数据原样保留
  const state = createDressupState();
  state.stars = 8;
  state.unlocked.push('dress-green');
  state.outfit.dress = 'dress-green';
  const kept = normalizeDressupState(JSON.parse(JSON.stringify(state)));
  assert.equal(kept.stars, 8);
  assert.equal(kept.outfit.dress, 'dress-green');
  assert.equal(kept.unlocked.includes('dress-green'), true);
});
