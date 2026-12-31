/**
 * 梦幻换装屋的纯逻辑（可在 Node 中单测，不依赖 DOM）：
 * - 搭配单品（发型/服装/头饰/配饰/背景），实时判断主题要求是否满足
 * - 灵感星：答对灵感题 +1；首次完成主题走秀按场次奖励，重玩不重复发奖
 * - 灵感星可解锁衣柜里带价格的新单品
 */
import {
  CATEGORY_IDS,
  CATEGORY_LIST,
  INITIAL_OUTFIT,
  INITIAL_UNLOCKED,
  ITEMS,
  ITEM_MAP,
  THEMES,
  THEME_IDS,
  THEME_MAP,
  getItem,
  getTheme
} from './items.js';

export const START_STARS = 6;
export const THEME_REWARD = 3;
export const REPEAT_REWARD = 0;
export const MAX_STARS = 99999;
export const MAX_STAT = 9999;

const VALID_ITEM_IDS = new Set(ITEMS.map((item) => item.id));

function clampInt(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(number)));
}

export function createThemeProgress(completed = false, times = 0) {
  return { completed: Boolean(completed), times: completed ? Math.max(1, times) : 0 };
}

export function createDressupState() {
  const themes = {};
  for (const theme of THEMES) themes[theme.id] = createThemeProgress();
  return {
    version: 1,
    stars: START_STARS,
    unlocked: [...INITIAL_UNLOCKED],
    outfit: { ...INITIAL_OUTFIT },
    themes,
    stats: { answered: 0, correct: 0, shows: 0 }
  };
}

/**
 * 修复来自 localStorage / 服务器的数据，保证衣柜里选中的都是已解锁且存在的单品。
 */
export function normalizeDressupState(raw) {
  const base = createDressupState();
  if (!raw || typeof raw !== 'object') return base;

  base.stars = clampInt(raw.stars, 0, MAX_STARS, START_STARS);

  const unlockedSet = new Set(INITIAL_UNLOCKED);
  if (Array.isArray(raw.unlocked)) {
    for (const id of raw.unlocked) {
      if (typeof id === 'string' && VALID_ITEM_IDS.has(id)) unlockedSet.add(id);
    }
  }
  base.unlocked = ITEMS.filter((item) => unlockedSet.has(item.id)).map((item) => item.id);

  const rawOutfit = raw.outfit && typeof raw.outfit === 'object' ? raw.outfit : {};
  for (const category of CATEGORY_IDS) {
    const candidate = rawOutfit[category];
    const item = typeof candidate === 'string' ? getItem(candidate) : null;
    if (item && item.category === category && unlockedSet.has(item.id)) {
      base.outfit[category] = item.id;
    } else {
      base.outfit[category] = INITIAL_OUTFIT[category];
    }
  }

  const rawThemes = raw.themes && typeof raw.themes === 'object' ? raw.themes : {};
  for (const theme of THEMES) {
    const source = rawThemes[theme.id];
    if (!source || typeof source !== 'object') continue;
    const completed = source.completed === true;
    base.themes[theme.id] = createThemeProgress(completed, clampInt(source.times, 0, MAX_STAT, completed ? 1 : 0));
  }

  const statsRaw = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  base.stats.answered = clampInt(statsRaw.answered, 0, MAX_STAT, 0);
  base.stats.correct = Math.min(base.stats.answered, clampInt(statsRaw.correct, 0, MAX_STAT, 0));
  base.stats.shows = clampInt(statsRaw.shows, 0, MAX_STAT, 0);
  return base;
}

/* ------------------------------------------------------------------ */
/* 主题要求判定                                                        */
/* ------------------------------------------------------------------ */

export function itemHasAnyTag(item, tags) {
  if (!item || !Array.isArray(tags) || tags.length === 0) return false;
  return tags.some((tag) => item.tags.includes(tag));
}

export function currentItemOf(outfit, category) {
  return getItem(outfit?.[category]) ?? null;
}

export function evaluateRequirement(requirement, outfit) {
  const item = currentItemOf(outfit, requirement.category);
  return {
    label: requirement.label,
    category: requirement.category,
    met: requirement.itemId ? item?.id === requirement.itemId : itemHasAnyTag(item, requirement.tags),
    item
  };
}

/** 国风 / 现代 / 宫廷 / 童话 风格标签：与单品的 style 字段一一对应 */
export const STYLE_TAGS = ['guofeng', 'modern', 'palace', 'fairytale'];

/** 单品的风格标签（不戴配饰 / 背景不参与风格判定） */
export function itemStyle(item) {
  if (!item || item.category === 'background') return null;
  const style = item.style && item.style !== 'none' ? item.style : null;
  return style && STYLE_TAGS.includes(style) ? style : null;
}

/**
 * 当前搭配用到的风格（按 服装 → 头饰 → 配饰 的顺序去重）。
 * 发型只有国风 / 现代两种，背景只做场景，都不参与风格判定，避免「宫廷 / 童话」主题被发型误判。
 */
export function outfitStyles(outfit) {
  const styles = [];
  for (const category of ['dress', 'headwear', 'accessory']) {
    const style = itemStyle(currentItemOf(outfit, category));
    if (style && !styles.includes(style)) styles.push(style);
  }
  return styles;
}

export function evaluateTheme(themeOrId, outfit) {
  const theme = typeof themeOrId === 'string' ? getTheme(themeOrId) : themeOrId;
  if (!theme) {
    return { theme: null, items: [], metCount: 0, total: 0, complete: false, missingLabels: [], styleTags: [], mixed: false, styleOk: false };
  }
  const items = theme.requirements.map((requirement) => evaluateRequirement(requirement, outfit));
  const metCount = items.reduce((sum, entry) => sum + (entry.met ? 1 : 0), 0);
  const missingLabels = items.filter((entry) => !entry.met).map((entry) => entry.label);
  // 风格判定：搭配里的风格都落在主题接受的风格里，混入了其他风格就不算通过
  const styleTags = outfitStyles(outfit);
  const allowed = Array.isArray(theme.styles) ? theme.styles : STYLE_TAGS;
  const styleOk = styleTags.every((style) => allowed.includes(style));
  return {
    theme,
    items,
    metCount,
    total: items.length,
    complete: metCount === items.length,
    missingLabels,
    styleTags,
    mixed: styleTags.length > 1,
    styleOk
  };
}

/** 给出某个主题的完整状态（含是否完成、走过几次秀） */
export function themeState(state, themeId) {
  const evaluation = evaluateTheme(themeId, state.outfit);
  const progress = state.themes[themeId] ?? createThemeProgress();
  return { ...evaluation, completed: progress.completed, times: progress.times };
}

export function completedThemeCount(state) {
  return THEME_IDS.reduce((sum, id) => sum + (state.themes[id]?.completed ? 1 : 0), 0);
}

/* ------------------------------------------------------------------ */
/* 灵感星与解锁                                                        */
/* ------------------------------------------------------------------ */

/** 灵感答题：答对 +1 灵感星 */
export function awardAnswer(state, correct) {
  const isCorrect = Boolean(correct);
  state.stats.answered += 1;
  let starEarned = 0;
  if (isCorrect) {
    state.stats.correct += 1;
    state.stars = Math.min(MAX_STARS, state.stars + 1);
    starEarned = 1;
  }
  return { starEarned, stars: state.stars, correct: isCorrect };
}

export function isUnlocked(state, itemId) {
  return Array.isArray(state.unlocked) && state.unlocked.includes(itemId);
}

/** 能否用灵感星解锁这件单品 */
export function canUnlockItem(state, itemId) {
  const item = getItem(itemId);
  if (!item) return { ok: false, reason: 'unknown-item' };
  if (isUnlocked(state, itemId)) return { ok: false, reason: 'owned', item };
  if (state.stars < item.price) {
    return { ok: false, reason: 'no-stars', item, shortfall: item.price - state.stars };
  }
  return { ok: true, item };
}

/** 花灵感星解锁单品（不自动换上，由调用方决定是否 equipItem） */
export function unlockItem(state, itemId) {
  const check = canUnlockItem(state, itemId);
  if (!check.ok) return check;
  const { item } = check;
  state.stars -= item.price;
  state.unlocked.push(item.id);
  state.unlocked = ITEMS.filter((entry) => state.unlocked.includes(entry.id)).map((entry) => entry.id);
  return { ok: true, item, stars: state.stars };
}

/** 换上一件已拥有的单品 */
export function equipItem(state, category, itemId) {
  const item = getItem(itemId);
  if (!item) return { ok: false, reason: 'unknown-item' };
  if (item.category !== category) return { ok: false, reason: 'wrong-category' };
  if (!isUnlocked(state, itemId)) return { ok: false, reason: 'locked' };
  state.outfit[category] = itemId;
  return { ok: true, item };
}

/* ------------------------------------------------------------------ */
/* 走秀                                                                */
/* ------------------------------------------------------------------ */

/** 检查是否可以开始走秀 */
export function checkRunway(state, themeId) {
  const theme = getTheme(themeId);
  if (!theme) return { ok: false, reason: 'unknown-theme' };
  const evaluation = evaluateTheme(theme, state.outfit);
  if (!evaluation.complete && !state.themes[themeId]?.completed) {
    return { ok: false, reason: 'requirements-unmet', missing: evaluation.missingLabels };
  }
  return { ok: true, theme, evaluation };
}

/** 走秀结束结算：首次完成按场次奖励，重玩不重复发奖 */
export function completeRunway(state, themeId) {
  const check = checkRunway(state, themeId);
  if (!check.ok) return check;
  const progress = state.themes[themeId] ?? createThemeProgress();
  const firstTime = !progress.completed;
  const reward = firstTime ? (check.theme.reward ?? THEME_REWARD) : REPEAT_REWARD;
  progress.completed = true;
  progress.times += 1;
  state.themes[themeId] = progress;
  state.stats.shows += 1;
  state.stars = Math.min(MAX_STARS, state.stars + reward);
  return {
    ok: true,
    firstTime,
    reward,
    stars: state.stars,
    themeId,
    completedThemes: completedThemeCount(state)
  };
}

export { CATEGORY_LIST, CATEGORY_IDS, ITEMS, ITEM_MAP, INITIAL_OUTFIT, INITIAL_UNLOCKED, THEMES, THEME_IDS, THEME_MAP, getItem, getTheme };
