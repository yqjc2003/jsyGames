import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { LAYER_ORDER, layerOffsetPx } from '../src/views/dressup/layout.js';
import { CATEGORY_IDS, INITIAL_OUTFIT, INITIAL_UNLOCKED, ITEMS, THEMES, getItem, itemsOfCategory } from '../src/views/dressup/items.js';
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
  itemStyle,
  normalizeDressupState,
  outfitStyles,
  themeState,
  unlockItem
} from '../src/views/dressup/logic.js';

test('dressup layer order places the face over the neck and offsets headwear together', () => {
  assert.deepEqual(LAYER_ORDER, ['dress', 'hair', 'headwear', 'accessory']);
  assert.equal(layerOffsetPx('hair'), 4);
  assert.equal(layerOffsetPx('headwear'), 4);
  assert.equal(layerOffsetPx('dress'), 0);
  assert.equal(layerOffsetPx('accessory'), 0);
});

function cheapestFor(requirement) {
  const candidates = ITEMS.filter(
    (item) => item.category === requirement.category && requirement.tags.some((tag) => item.tags.includes(tag))
  ).sort((a, b) => a.price - b.price || a.id.localeCompare(b.id));
  return candidates[0] ?? null;
}

test('衣柜数据：189 件贴图单品及两个空选项、5 个部位、62 个主题，覆盖完整且可满足', () => {
  assert.equal(new Set(ITEMS.map((item) => item.id)).size, ITEMS.length);
  assert.equal(ITEMS.length, 191);

  for (const category of CATEGORY_IDS) {
    assert.ok(itemsOfCategory(category).length >= 4, `${category} 部位至少 4 件单品`);
  }

  for (const item of ITEMS) {
    assert.ok(CATEGORY_IDS.includes(item.category), `${item.id} 部位不合法`);
    assert.ok(item.name.length > 0 && item.en.length > 0, `${item.id} 缺少名称`);
    assert.ok(Number.isInteger(item.price) && item.price >= 0, `${item.id} 价格不合法`);
    assert.ok(Array.isArray(item.tags) && item.tags.length > 0, `${item.id} 缺少 tags`);
    assert.ok(typeof item.style === 'string' && item.style.length > 0, `${item.id} 缺少 style`);
    if (item.category !== 'background' && item.style !== 'none') {
      assert.ok(item.tags.includes(item.style), `${item.id} 的 tags 应包含风格 ${item.style}`);
    }
    if (item.style !== 'none') {
      const url = new URL(`../src/assets/dressup/${item.id}.png`, import.meta.url);
      assert.equal(item.sprite, url.href);
      assert.equal(item.thumb, item.sprite);
      const png = readFileSync(url);
      assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
      if (item.fit) {
        const { y, w } = item.fit;
        assert.ok(y + w * png.readUInt32BE(20) / png.readUInt32BE(16) <= 640, item.id);
      }
    }
    if (item.style === 'none') {
      // 不戴头饰 / 空手：没有贴图，用图标占位
      assert.equal(item.sprite, null, `${item.id} 不应有贴图`);
      assert.equal(item.fit, null, `${item.id} 不应有舞台位置`);
      assert.ok(item.icon, `${item.id} 需要占位图标`);
    } else if (item.category === 'background') {
      // 背景贴图整张铺满舞台，不登记到 FIT
      assert.equal(item.fit,null);
    } else {
      assert.equal(item.fit.src,item.sprite);
      const inStage = item.fit.x >= -40 && item.fit.x + item.fit.w <= 520 && item.fit.y >= -40 && item.fit.y <= 650;
      assert.ok(inStage, `${item.id} 的舞台位置越界：${JSON.stringify(item.fit)}`);
    }
  }

  // 四种风格都要有服装 / 头饰 / 配饰，且四张背景各对应一个场景
  for (const style of ['guofeng', 'modern', 'palace', 'fairytale']) {
    for (const category of ['dress', 'headwear', 'accessory']) {
      assert.ok(
        ITEMS.some((item) => item.category === category && item.style === style),
        `${category} 缺少 ${style} 风格的单品`
      );
    }
  }
  assert.equal(itemsOfCategory('background').length, 21);

  const state = createDressupState();
  assert.equal(state.unlocked.length, INITIAL_UNLOCKED.length);
  for (const id of state.unlocked) {
    assert.equal(getItem(id).price, 0, `初始单品 ${id} 应为 0 星`);
  }
  for (const category of CATEGORY_IDS) {
    const item = getItem(state.outfit[category]);
    assert.ok(item, `默认搭配缺少 ${category}`);
    assert.equal(item.category, category);
    assert.ok(state.unlocked.includes(item.id), `默认搭配 ${item.id} 应已解锁`);
  }
  assert.deepEqual(INITIAL_OUTFIT, state.outfit);

  assert.equal(THEMES.length, 62);
  for (const theme of THEMES.slice(0, 4)) {
    assert.equal(theme.requirements.length, 3, `${theme.id} 应有 3 条要求`);
    const categories = theme.requirements.map((requirement) => requirement.category);
    assert.equal(new Set(categories).size, 3, `${theme.id} 的 3 条要求应位于不同部位`);
    assert.ok(Array.isArray(theme.styles) && theme.styles.length > 0, `${theme.id} 缺少 styles`);
    for (const requirement of theme.requirements) {
      assert.ok(CATEGORY_IDS.includes(requirement.category), `${theme.id} 要求部位不合法`);
      const satisfiers = ITEMS.filter(
        (item) => item.category === requirement.category && requirement.tags.some((tag) => item.tags.includes(tag))
      );
      assert.ok(satisfiers.length >= 1, `${theme.id} 的要求「${requirement.label}」没有可满足的单品`);
    }
  }
});

test('主题判定：默认国风搭配满足「国风·春日游园」，其他主题需要换装', () => {
  const state = createDressupState();
  const garden = themeState(state, 'garden');
  assert.equal(garden.complete, true);
  assert.equal(garden.metCount, 3);
  assert.equal(garden.completed, false);
  assert.deepEqual(garden.styleTags, ['guofeng']);
  assert.equal(garden.styleOk, true);

  for (const id of ['modern', 'ball', 'fairytale']) {
    const other = themeState(state, id);
    assert.equal(other.complete, false, `${id} 用默认国风搭配不应完成`);
    assert.equal(other.metCount, 0, `${id} 用默认国风搭配一项也不满足`);
    assert.equal(other.missingLabels.length, 3);
  }

  // 换一条现代裙子后，实时判定跟着变化
  assert.equal(equipItem(state, 'dress', 'dress-yellow').ok, true);
  assert.equal(evaluateTheme('garden', state.outfit).metCount, 2);
  assert.equal(themeState(state, 'modern').metCount, 1);
  assert.equal(themeState(state, 'modern').complete, false);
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
  assert.equal(canUnlockItem(state, 'hair-bun').reason, 'owned');

  // 鹅黄小香风套装 3 星：先把灵感星花到只剩 2 颗
  state.stars = 2;
  const poor = unlockItem(state, 'dress-tweed');
  assert.equal(poor.ok, false);
  assert.equal(poor.reason, 'no-stars');
  assert.equal(poor.shortfall, 1);
  assert.equal(state.unlocked.includes('dress-tweed'), false);
  assert.equal(state.stars, 2);

  state.stars = 4;
  const ok = unlockItem(state, 'dress-tweed');
  assert.equal(ok.ok, true);
  assert.equal(ok.stars, 1);
  assert.equal(state.unlocked.includes('dress-tweed'), true);
  assert.equal(unlockItem(state, 'dress-tweed').reason, 'owned');

  // 已解锁前后都能换装，部位不匹配或未解锁会被拒绝
  assert.equal(equipItem(state, 'dress', 'dress-tweed').ok, true);
  assert.equal(state.outfit.dress, 'dress-tweed');
  assert.equal(equipItem(state, 'hair', 'dress-tweed').reason, 'wrong-category');
  assert.equal(equipItem(state, 'hair', 'nope').reason, 'unknown-item');
  assert.equal(equipItem(state, 'headwear', 'head-crown').reason, 'locked');
  assert.equal(equipItem(state, 'accessory', 'acc-icewand').reason, 'locked');
  assert.equal(state.outfit.dress, 'dress-tweed');
});

test('走秀：首通需满足要求，奖励只发一次，之后可自由走秀', () => {
  const state = createDressupState();
  const blocker = checkRunway(state, 'ball');
  assert.equal(blocker.ok, false);
  assert.equal(blocker.reason, 'requirements-unmet');
  assert.equal(blocker.missing.length, 3);
  assert.equal(completeRunway(state, 'ball').reason, 'requirements-unmet');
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
  assert.equal(again.reward, 0);
  assert.equal(again.stars, first.stars);
  const restored = normalizeDressupState(state);
  equipItem(restored, 'dress', 'dress-hoodie');
  assert.equal(themeState(restored, 'garden').complete, false);
  for (let i = 0; i < 100; i++) {
    const replay = completeRunway(restored, 'garden');
    assert.equal(replay.ok, true);
    assert.equal(replay.reward, 0);
    assert.equal(replay.stars, first.stars);
  }
  assert.equal(state.themes.garden.times, 2);
  assert.equal(state.stats.shows, 2);
  assert.equal(themeState(state, 'garden').completed, true);
});

test('进阶：不靠额外答题，按顺序完成 4 个主题可获得足够的灵感星解锁所需单品', () => {
  const state = createDressupState();
  const order = ['garden', 'modern', 'ball', 'fairytale'];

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
  // 共花掉 6（宫廷：礼服 2 + 皇冠 2 + 城堡 2）+ 8（童话：冰蓝裙 3 + 雪花权杖 2 + 冰雪仙境 3）= 14 颗灵感星
  assert.equal(state.stars, START_STARS + 4 * THEME_REWARD - (6 + 8));
  assert.equal(state.stats.shows, 4);
});

test('normalizeDressupState：修复损坏的数据，保留合法进度', () => {
  const fallback = normalizeDressupState(null);
  assert.equal(fallback.stars, START_STARS);
  assert.equal(fallback.unlocked.length, INITIAL_UNLOCKED.length);
  assert.equal(fallback.outfit.dress, 'dress-qixiong');
  assert.equal(fallback.outfit.headwear, 'head-ribbon');
  assert.equal(completedThemeCount(fallback), 0);

  const repaired = normalizeDressupState({
    stars: -20,
    unlocked: ['dress-hoodie', 'dress-tweed', 'dress-tweed', 'not-a-real-item', 42],
    outfit: { hair: 'hair-long', dress: 'dress-tweed', headwear: 'dress-hoodie', accessory: 7, background: 'bg-ice' },
    themes: {
      garden: { completed: true, times: 0 },
      modern: { completed: 'yes', times: '3' },
      ball: null
    },
    stats: { answered: 5, correct: 9, shows: -2 }
  });

  assert.equal(repaired.stars, 0, '负的灵感星归零');
  // 初始单品一定保留，合法解锁项保留并去重，非法项被过滤
  assert.equal(repaired.unlocked.includes('dress-tweed'), true);
  assert.equal(repaired.unlocked.includes('dress-hoodie'), true);
  assert.equal(repaired.unlocked.includes('not-a-real-item'), false);
  assert.equal(repaired.unlocked.length, INITIAL_UNLOCKED.length + 1);
  assert.equal(new Set(repaired.unlocked).size, repaired.unlocked.length);

  // hair-long 未解锁 → 回退默认发型；dress-tweed 已解锁 → 保留；headwear 部位不符 → 默认头饰；accessory 非法 → 默认配饰；bg-ice 未解锁 → 默认背景
  assert.equal(repaired.outfit.hair, 'hair-bun');
  assert.equal(repaired.outfit.dress, 'dress-tweed');
  assert.equal(repaired.outfit.headwear, 'head-ribbon');
  assert.equal(repaired.outfit.accessory, 'acc-fan');
  assert.equal(repaired.outfit.background, 'bg-guofeng', 'bg-ice 未解锁，回退默认背景');

  assert.equal(repaired.themes.garden.completed, true);
  assert.equal(repaired.themes.garden.times, 1, '已完成的主题次数至少为 1');
  assert.equal(repaired.themes.modern.completed, false);
  assert.equal(repaired.themes.modern.times, 0);
  assert.equal(repaired.themes.ball.completed, false);

  assert.equal(repaired.stats.answered, 5);
  assert.equal(repaired.stats.correct, 5, '答对数不能超过答题数');
  assert.equal(repaired.stats.shows, 0);

  // 合法数据原样保留
  const state = createDressupState();
  state.stars = 8;
  state.unlocked.push('dress-tweed');
  state.outfit.dress = 'dress-tweed';
  const kept = normalizeDressupState(JSON.parse(JSON.stringify(state)));
  assert.equal(kept.stars, 8);
  assert.equal(kept.outfit.dress, 'dress-tweed');
  assert.equal(kept.unlocked.includes('dress-tweed'), true);
});

test('风格标签：国风 / 现代 / 宫廷 / 童话判定与混搭组合', () => {
  assert.equal(itemStyle(getItem('dress-qixiong')), 'guofeng');
  assert.equal(itemStyle(getItem('dress-royal-pink')), 'palace');
  assert.equal(itemStyle(getItem('dress-tale-ice')), 'fairytale');
  assert.equal(itemStyle(getItem('head-none')), null, '不戴头饰不参与风格判定');
  assert.equal(itemStyle(getItem('acc-none')), null, '空手不参与风格判定');
  assert.equal(itemStyle(getItem('bg-guofeng')), null, '背景不参与风格判定');

  // 纯国风搭配
  const guofeng = { hair: 'hair-bun', dress: 'dress-qixiong', headwear: 'head-hairpin', accessory: 'acc-fan', background: 'bg-guofeng' };
  assert.deepEqual(outfitStyles(guofeng), ['guofeng']);
  const g = evaluateTheme('garden', guofeng);
  assert.equal(g.complete, true, '全套国风应能满足国风·春日游园');
  assert.equal(g.mixed, false);
  assert.equal(g.styleOk, true);

  // 混搭：国风襦裙 + 现代小挎包
  const mixed = { ...guofeng, accessory: 'acc-bag' };
  assert.deepEqual(outfitStyles(mixed), ['guofeng', 'modern']);
  const m = evaluateTheme('garden', mixed);
  assert.equal(m.metCount, 2, '换成现代小挎包后，「拿团扇或绣花荷包」这一条不再满足');
  assert.equal(m.complete, false, '国风·春日游园要求配饰也是国风，混搭现代挎包时不能通关');
  assert.equal(m.missingLabels.length, 1);
  assert.equal(m.mixed, true);
  assert.equal(m.styleOk, false, '国风·春日游园只收国风风格，混入现代风格时风格判定不通过');

  // 宫廷主题：发型是现代双马尾也不影响风格判定（发型不参与风格判定）
  const palace = { hair: 'hair-twin', dress: 'dress-royal-pink', headwear: 'head-crown', accessory: 'acc-wand', background: 'bg-castle' };
  assert.deepEqual(outfitStyles(palace), ['palace']);
  const p = evaluateTheme('ball', palace);
  assert.equal(p.complete, true);
  assert.equal(p.styleOk, true);

  // 童话主题：古风团扇不符合童话风格，但拿雪花权杖就成立
  const fairy = { hair: 'hair-long', dress: 'dress-tale-ice', headwear: 'head-snowcrown', accessory: 'acc-icewand', background: 'bg-ice' };
  assert.deepEqual(outfitStyles(fairy), ['fairytale']);
  assert.equal(evaluateTheme('fairytale', fairy).styleOk, true);
  assert.equal(evaluateTheme('fairytale', { ...fairy, accessory: 'acc-fan' }).styleOk, false);
});

test('老玩家零余额起步，依次完成进阶走秀能集齐全部贴图', () => {
  const state = normalizeDressupState({
    stars: 0,
    themes: Object.fromEntries(['garden', 'modern', 'ball', 'fairytale'].map(id => [id, { completed: true }]))
  });
  assert.equal(completedThemeCount(state), 4);
  for (const theme of THEMES.slice(4)) {
    assert.equal(themeState(state, theme.id).complete, false);
    for (const { itemId, category } of theme.requirements) {
      if (!state.unlocked.includes(itemId)) assert.ok(unlockItem(state, itemId).ok, itemId);
      assert.ok(equipItem(state, category, itemId).ok);
    }
    const result = completeRunway(state, theme.id);
    assert.ok(result.firstTime, theme.name);
    assert.equal(result.reward, theme.reward);
  }
  assert.equal(completedThemeCount(state), THEMES.length);
  assert.equal(state.unlocked.length, ITEMS.length);
  assert.equal(completedThemeCount(normalizeDressupState(state)), THEMES.length);
});
