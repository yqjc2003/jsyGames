/**
 * 魔法花园的花卉图鉴数据（10 种，全部由 Canvas 程序化绘制，无外部图片）。
 * stages：从种下到盛开需要答对的题目数量；cost：播种消耗的阳光与雨露。
 */
export const RARITY = {
  common: { label: '普通', tone: 'common' },
  rare: { label: '稀有', tone: 'rare' },
  epic: { label: '传说', tone: 'epic' }
};

export const FLOWERS = [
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

export const FLOWER_MAP = Object.fromEntries(FLOWERS.map((flower) => [flower.id, flower]));

export function getFlower(id) {
  return FLOWER_MAP[id] ?? null;
}
