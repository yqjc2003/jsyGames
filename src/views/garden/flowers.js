/**
 * 魔法花园的花卉图鉴：默认内置 30 种程序化绘制的花（离线 / 单测回退用）。
 * 运行时由 /api/flowers 从 SQLite 的 flowers 表加载正式目录（含 50 种花与各阶段资源路径），
 * 并通过 applyFlowerCatalog 原地更新 FLOWERS，供 logic / scene / meadow / bouquet 共同使用。
 * stages：从种下到盛开需要答对的题目数量；cost：播种消耗的阳光与雨露。
 */
export const RARITY = {
  common: { label: '普通', tone: 'common' },
  rare: { label: '稀有', tone: 'rare' },
  epic: { label: '传说', tone: 'epic' }
};

const BASE_FLOWERS = [
  {
    id: 'daisy',
    name: '小雏菊',
    en: 'Daisy',
    style: 'daisy',
    rarity: 'common',
    stages: 3,
    cost: { sun: 2, water: 1 },
    palette: { petal: '#ffffff', petalTip: '#ffd3e4', center: '#ffc93c', stem: '#35a55c', leaf: '#4cc27a' },
    lore: '小雏菊的花语是“藏在心底的爱”，它总是朝着太阳露出笑脸。'
  },
  {
    id: 'tulip',
    name: '粉郁金香',
    en: 'Tulip',
    style: 'tulip',
    rarity: 'common',
    stages: 3,
    cost: { sun: 2, water: 1 },
    palette: { petal: '#ffa3c4', petalDark: '#f26a9c', stem: '#35a55c', leaf: '#4cc27a' },
    lore: '郁金香的花语是“体贴与博爱”，它像一只粉色的小酒杯。'
  },
  {
    id: 'sunflower',
    name: '向日葵',
    en: 'Sunflower',
    style: 'sunflower',
    rarity: 'common',
    stages: 4,
    cost: { sun: 3, water: 1 },
    palette: { petal: '#ffc93c', petalDark: '#f5a524', center: '#8a5a2b', stem: '#35a55c', leaf: '#4cc27a' },
    lore: '向日葵的花语是“勇敢追光”，它的大花盘会跟着太阳转。'
  },
  {
    id: 'dandelion',
    name: '蒲公英',
    en: 'Dandelion',
    style: 'dandelion',
    rarity: 'common',
    stages: 3,
    cost: { sun: 2, water: 1 },
    palette: { petal: '#ffffff', center: '#ffe08a', stem: '#57b36b', leaf: '#79cc7e' },
    lore: '蒲公英的种子像小降落伞，风一吹就飞去旅行。'
  },
  {
    id: 'rose',
    name: '粉玫瑰',
    en: 'Rose',
    style: 'rose',
    rarity: 'rare',
    stages: 4,
    cost: { sun: 3, water: 2 },
    palette: { petal: '#ff8fb4', petalDark: '#e9507f', stem: '#2e9a58', leaf: '#43b86d' },
    lore: '玫瑰的花语是“美好的爱”，花瓣一层包着一层。'
  },
  {
    id: 'lavender',
    name: '薰衣草',
    en: 'Lavender',
    style: 'spike',
    rarity: 'rare',
    stages: 4,
    cost: { sun: 3, water: 2 },
    palette: { petal: '#a78bfa', petalDark: '#7c5cf0', stem: '#4ba56b', leaf: '#6fc487' },
    lore: '薰衣草的花语是“等待”，淡淡的香气能让人安静下来。'
  },
  {
    id: 'lily',
    name: '铃兰',
    en: 'Lily of the Valley',
    style: 'bell',
    rarity: 'rare',
    stages: 4,
    cost: { sun: 3, water: 3 },
    palette: { petal: '#ffffff', petalShade: '#dbeafe', center: '#ffd93d', stem: '#35a55c', leaf: '#56c07a' },
    lore: '铃兰的花语是“幸福归来”，一朵朵小花像白色的小铃铛。'
  },
  {
    id: 'peach',
    name: '桃花',
    en: 'Peach Blossom',
    style: 'blossom',
    rarity: 'rare',
    stages: 4,
    cost: { sun: 3, water: 2 },
    palette: { petal: '#ffb3cf', petalDark: '#ff7fae', center: '#ffd166', stem: '#8a6248', leaf: '#6fc487' },
    lore: '桃花的花语是“美好与希望”，春天一到就开满枝头。'
  },
  {
    id: 'hydrangea',
    name: '绣球花',
    en: 'Hydrangea',
    style: 'cluster',
    rarity: 'epic',
    stages: 5,
    cost: { sun: 4, water: 3 },
    palette: { petal: '#8fb9ff', petalAlt: '#c7a9ff', center: '#ffffff', stem: '#35a55c', leaf: '#4cba76' },
    lore: '绣球花的花语是“团圆与美满”，许多小花挤成一个大花球。'
  },
  {
    id: 'lotus',
    name: '荷花',
    en: 'Lotus',
    style: 'lotus',
    rarity: 'epic',
    stages: 5,
    cost: { sun: 4, water: 4 },
    palette: { petal: '#ffd0e2', petalTip: '#ff8fb8', center: '#ffd93d', stem: '#35a55c', leaf: '#3fb87a' },
    lore: '荷花的花语是“纯洁”，它从池塘的淤泥里长出来，却干干净净。'
  }
];

const more='波斯菊 番红花 金盏花 千日红 月季 鼠尾草 风铃草 杏花 木绣球 睡莲 矢车菊 洋桔梗 非洲菊 葱兰 牡丹 羽扇豆 百合 海棠 丁香 芍药'.split(' ')
const english='Cosmos|Crocus|Calendula|Globe amaranth|China rose|Sage|Bellflower|Apricot blossom|Snowball bush|Water lily|Cornflower|Lisianthus|Gerbera|Rain lily|Tree peony|Lupine|Lily|Crabapple|Lilac|Peony'.split('|')
const tones='ff779f c688f0 ff9732 ccefff ef4c74 9180ed 919dff ffc2be a7eb98 ef90d1 517ceb d994ef f36b43 fffbea ff86b8 5686da fffdf4 ef5571 b494ed ffa8ae'.split(' ')
more.forEach((name,i)=>{
 const base=BASE_FLOWERS[i%10]
 BASE_FLOWERS.push({...base,id:'garden-'+i,name,en:english[i],palette:{...base.palette,petal:'#'+tones[i],petalTip:'#'+tones[(i+8)%20]},lore:name+' · '+['晨光里的一抹亮色','招来蝴蝶的小花','适合放在花束中央','给花束添一层柔光'][i%4]})
})
export const FLOWERS = BASE_FLOWERS.slice();
export const FLOWER_MAP = Object.fromEntries(FLOWERS.map((flower) => [flower.id, flower]));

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
 * 贴图尚未补齐的花朵返回空字符串，游戏自动回退到程序化绘制。
 */
export function getStageImagePath(flower, stage) {
  if (!flower) return '';
  const max = flower.stages ?? 3;
  const s = Math.max(0, Math.min(max, Number(stage) || 0));
  return flower[`stage${Math.max(1, Math.floor(s))}Path`] || '';
}

/**
 * 在浏览器中读取 SQLite 花卉目录；离线或接口异常时保留内置回退目录。
 */
export async function loadFlowerCatalog() {
  if (typeof fetch !== 'function' || typeof window === 'undefined' || !/^https?:$/.test(window.location.protocol)) {
    return FLOWERS;
  }
  try {
    const init = { cache: 'no-store' };
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      init.signal = AbortSignal.timeout(4000);
    }
    const response = await fetch('/api/flowers', init);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (Array.isArray(data?.flowers) && data.flowers.length > 0) {
      return applyFlowerCatalog(data.flowers);
    }
  } catch {
    /* 保留内置花卉目录 */
  }
  return FLOWERS;
}
