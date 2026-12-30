export const RARITY = {
  common: { label: '普通', tone: 'common' },
  rare: { label: '稀有', tone: 'rare' },
  epic: { label: '传说', tone: 'epic' }
};

export const FLOWERS = [];
export const FLOWER_MAP = Object.create(null);

/**
 * 旧版存档 ID → SQLite 目录中的标准 ID，保证升级后已有花圃/图鉴/花束不丢。
 */
export const LEGACY_ALIASES = Object.freeze({
  daisy: 'daisy',
  tulip: 'tulip',
  sunflower: 'sunflower',
  dandelion: 'babys-breath',
  rose: 'rose',
  lavender: 'lavender',
  lily: 'lily-of-the-valley',
  peach: 'peach-blossom',
  hydrangea: 'hydrangea',
  lotus: 'lotus',
  'garden-0': 'cosmos',
  'garden-1': 'iris',
  'garden-2': 'calendula',
  'garden-3': 'carnation',
  'garden-4': 'chinese-rose',
  'garden-5': 'lavender',
  'garden-6': 'bellflower',
  'garden-7': 'apricot-blossom',
  'garden-8': 'hydrangea',
  'garden-9': 'water-lily',
  'garden-10': 'forget-me-not',
  'garden-11': 'balloon-flower',
  'garden-12': 'daisy',
  'garden-13': 'lily',
  'garden-14': 'peony',
  'garden-15': 'hyacinth',
  'garden-16': 'lily',
  'garden-17': 'cherry-blossom',
  'garden-18': 'lavender',
  'garden-19': 'herbaceous-peony'
});

export function resolveFlowerId(id) {
  if (Object.hasOwn(FLOWER_MAP, id)) return id;
  const alias = LEGACY_ALIASES[id];
  return alias && Object.hasOwn(FLOWER_MAP, alias) ? alias : id;
}

export function getFlower(id) {
  return Object.hasOwn(FLOWER_MAP, resolveFlowerId(id)) ? FLOWER_MAP[resolveFlowerId(id)] : null;
}

/**
 * 把 SQLite flowers 表记录转换成游戏内部的花朵对象，并原地替换 FLOWERS / FLOWER_MAP。
 * 原地修改数组是为了让已 import FLOWERS 的 logic / scene / meadow / bouquet 自动看到最新目录。
 */
export function applyFlowerCatalog(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return FLOWERS;
  const next = rows.map((row) => ({
    id: row.id,
    seq: row.seq,
    name: row.name,
    meaning: row.meaning ?? '',
    en: row.enName ?? row.en ?? '',
    enMeaning: row.enMeaning ?? '',
    style: row.style ?? 'daisy',
    rarity: row.rarity ?? 'common',
    stages: row.stages ?? 3,
    cost: row.cost ?? { sun: row.costSun ?? 2, water: row.costWater ?? 1 },
    palette: row.palette ?? {},
    lore: row.lore ?? '',
    stage1Path: row.stage1Path ?? '',
    stage2Path: row.stage2Path ?? '',
    stage3Path: row.stage3Path ?? '',
    stage4Path: row.stage4Path ?? '',
    stage5Path: row.stage5Path ?? ''
  }));
  FLOWERS.length = 0;
  FLOWERS.push(...next);
  for (const key of Object.keys(FLOWER_MAP)) delete FLOWER_MAP[key];
  for (const flower of FLOWERS) FLOWER_MAP[flower.id] = flower;
  for (const [legacyId, canonicalId] of Object.entries(LEGACY_ALIASES)) {
    if (FLOWER_MAP[canonicalId] && !FLOWER_MAP[legacyId]) {
      FLOWER_MAP[legacyId] = FLOWER_MAP[canonicalId];
    }
  }
  return FLOWERS;
}

/**
 * 各阶段资源路径：幼苗（stage 0）→ 花骨朵（生长中）→ 成花（盛开）。
 * 贴图尚未补齐的花朵返回空字符串。
 */
export function getStageImagePath(flower, stage) {
  if (!flower) return '';
  const max = flower.stages ?? 3;
  const s = Math.max(0, Math.min(max, Number(stage) || 0));
  return flower[`stage${Math.max(1, Math.floor(s))}Path`] || '';
}

export async function loadFlowerCatalog() {
  const response = await fetch('/api/flowers', {
    cache: 'no-store',
    signal: globalThis.AbortSignal?.timeout?.(10000)
  });
  if (!response.ok) throw new Error('花卉目录请求失败 ' + response.status);
  const { flowers } = await response.json();
  if (!Array.isArray(flowers) || !flowers.length) throw new Error('花卉目录为空');
  return applyFlowerCatalog(flowers);
}
