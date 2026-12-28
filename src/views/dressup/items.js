/**
 * 梦幻换装屋的衣柜数据：5 个部位、24 件单品、4 个穿搭主题。
 * 单品用 tags 标记风格/颜色/用途，主题的每一条要求都用 tags 判定。
 */

export const CATEGORY_LIST = [
  { id: 'hair', name: '发型', icon: '💇' },
  { id: 'dress', name: '裙子', icon: '👗' },
  { id: 'accessory', name: '配饰', icon: '👑' },
  { id: 'shoes', name: '鞋子', icon: '👟' },
  { id: 'background', name: '背景', icon: '🖼' }
];

export const CATEGORY_IDS = CATEGORY_LIST.map((item) => item.id);

export const ITEMS = [
  /* ------------------------------ 发型 ------------------------------ */
  {
    id: 'hair-long',
    category: 'hair',
    name: '及腰长发',
    en: 'Long Hair',
    price: 0,
    tags: ['long', 'straight'],
    palette: { color: '#8a5a3c', shine: '#b1764f', tie: '#ff8fb3' }
  },
  {
    id: 'hair-bun',
    category: 'hair',
    name: '甜甜丸子头',
    en: 'Sweet Bun',
    price: 0,
    tags: ['bun', 'cute'],
    palette: { color: '#4a3a55', shine: '#6e5a7d', tie: '#ffd166' }
  },
  {
    id: 'hair-twin',
    category: 'hair',
    name: '俏皮双马尾',
    en: 'Twin Tails',
    price: 2,
    tags: ['twin', 'cute', 'sport'],
    palette: { color: '#ff8a5c', shine: '#ffb188', tie: '#5b6ee1' }
  },
  {
    id: 'hair-curl',
    category: 'hair',
    name: '蜜糖波浪卷',
    en: 'Honey Curls',
    price: 3,
    tags: ['long', 'curly', 'sweet'],
    palette: { color: '#d99a4e', shine: '#f2bd7a', tie: '#ff8fb3' }
  },
  {
    id: 'hair-pony',
    category: 'hair',
    name: '活力高马尾',
    en: 'High Ponytail',
    price: 2,
    tags: ['pony', 'sport', 'long'],
    palette: { color: '#6b4a9a', shine: '#9370c9', tie: '#7ed6a5' }
  },
  {
    id: 'hair-braid',
    category: 'hair',
    name: '温柔麻花辫',
    en: 'Soft Braids',
    price: 3,
    tags: ['braid', 'long', 'sweet'],
    palette: { color: '#6d4227', shine: '#96603c', tie: '#b7a6ff' }
  },

  /* ------------------------------ 裙子 ------------------------------ */
  {
    id: 'dress-pink',
    category: 'dress',
    name: '粉色蓬蓬裙',
    en: 'Pink Puff Dress',
    price: 0,
    tags: ['pink', 'sweet'],
    palette: { main: '#ff9ec4', dark: '#f07aa8', light: '#ffd3e4', trim: '#ffffff' }
  },
  {
    id: 'dress-casual',
    category: 'dress',
    name: '星星背带裙',
    en: 'Star Pinafore',
    price: 0,
    tags: ['casual', 'sport'],
    palette: { main: '#8fd3ff', dark: '#5fb2ea', light: '#c9ecff', trim: '#ffd166' }
  },
  {
    id: 'dress-blue',
    category: 'dress',
    name: '夜空礼服',
    en: 'Night Sky Gown',
    price: 2,
    tags: ['blue', 'night'],
    palette: { main: '#3a4a9e', dark: '#2a357c', light: '#5a6fd0', trim: '#ffd166' }
  },
  {
    id: 'dress-green',
    category: 'dress',
    name: '薄荷纱裙',
    en: 'Mint Tulle',
    price: 4,
    tags: ['green', 'sweet'],
    palette: { main: '#8fe3c0', dark: '#5cc49b', light: '#c9f7e4', trim: '#ffffff' }
  },
  {
    id: 'dress-yellow',
    category: 'dress',
    name: '向日葵休闲裙',
    en: 'Sunny Day Dress',
    price: 3,
    tags: ['yellow', 'casual', 'sport'],
    palette: { main: '#ffd166', dark: '#f0b23c', light: '#ffe9b3', trim: '#ffffff' }
  },
  {
    id: 'dress-red',
    category: 'dress',
    name: '暖冬红裙',
    en: 'Cozy Winter Dress',
    price: 3,
    tags: ['red', 'warm', 'winter'],
    palette: { main: '#e8556d', dark: '#c73a52', light: '#ffb3c0', trim: '#fff3e6' }
  },

  /* ------------------------------ 配饰 ------------------------------ */
  {
    id: 'acc-none',
    category: 'accessory',
    name: '不戴配饰',
    en: 'No Accessory',
    price: 0,
    tags: ['none'],
    palette: {}
  },
  {
    id: 'acc-bow',
    category: 'accessory',
    name: '粉色蝴蝶结',
    en: 'Pink Bow',
    price: 0,
    tags: ['cute', 'pink'],
    palette: { color: '#ff6f9c', dark: '#d93f76' }
  },
  {
    id: 'acc-flower',
    category: 'accessory',
    name: '雏菊花环',
    en: 'Daisy Crown',
    price: 2,
    tags: ['flower', 'sweet', 'green'],
    palette: { color: '#ffffff', center: '#ffd166', leaf: '#5cc49b' }
  },
  {
    id: 'acc-crown',
    category: 'accessory',
    name: '星星皇冠',
    en: 'Star Crown',
    price: 2,
    tags: ['star', 'night', 'crown'],
    palette: { color: '#ffd166', dark: '#e8a51a', gem: '#8fd3ff' }
  },
  {
    id: 'acc-scarf',
    category: 'accessory',
    name: '毛绒围巾',
    en: 'Cozy Scarf',
    price: 2,
    tags: ['warm', 'winter'],
    palette: { color: '#ff8f5a', stripe: '#fff1e3', dark: '#e06a38' }
  },
  {
    id: 'acc-sunglasses',
    category: 'accessory',
    name: '彩虹太阳镜',
    en: 'Rainbow Shades',
    price: 2,
    tags: ['sport', 'cool'],
    palette: { color: '#5b6ee1', lens: '#ffd166' }
  },

  /* ------------------------------ 鞋子 ------------------------------ */
  {
    id: 'shoe-flat',
    category: 'shoes',
    name: '粉色小皮鞋',
    en: 'Pink Flats',
    price: 0,
    tags: ['pink', 'light'],
    palette: { color: '#ff8fb3', sole: '#e86a94', trim: '#ffffff' }
  },
  {
    id: 'shoe-sneaker',
    category: 'shoes',
    name: '白色运动鞋',
    en: 'White Sneakers',
    price: 0,
    tags: ['sport', 'casual'],
    palette: { color: '#ffffff', sole: '#c9d6ff', trim: '#ff8fb3' }
  },
  {
    id: 'shoe-mary',
    category: 'shoes',
    name: '亮片小高跟',
    en: 'Sparkle Heels',
    price: 2,
    tags: ['light', 'star'],
    palette: { color: '#ffd166', sole: '#e0a92a', trim: '#ffffff' }
  },
  {
    id: 'shoe-boot',
    category: 'shoes',
    name: '雪地靴',
    en: 'Snow Boots',
    price: 2,
    tags: ['warm', 'winter'],
    palette: { color: '#b98055', sole: '#8a5a3c', trim: '#fff1e3' }
  },

  /* ------------------------------ 背景 ------------------------------ */
  {
    id: 'bg-garden',
    category: 'background',
    name: '春日花园',
    en: 'Spring Garden',
    price: 0,
    tags: ['flower', 'garden', 'day'],
    palette: { top: '#bfe6ff', bottom: '#ffeaf3', hill: '#a8e6a3', hill2: '#7fd08a', floor: '#ffe2c4' }
  },
  {
    id: 'bg-studio',
    category: 'background',
    name: '粉色试衣间',
    en: 'Pink Studio',
    price: 0,
    tags: ['pink', 'indoor'],
    palette: { top: '#ffd9e6', bottom: '#fff1f7', hill: '#ffc2d9', hill2: '#ffb0cd', floor: '#f6c9a8' }
  },
  {
    id: 'bg-night',
    category: 'background',
    name: '星空舞台',
    en: 'Starry Stage',
    price: 2,
    tags: ['night', 'star'],
    palette: { top: '#1b2350', bottom: '#3a2f7a', hill: '#2b2a66', hill2: '#3d3580', floor: '#2a2560' }
  },
  {
    id: 'bg-snow',
    category: 'background',
    name: '雪国小镇',
    en: 'Snow Town',
    price: 2,
    tags: ['winter', 'snow'],
    palette: { top: '#cfe8ff', bottom: '#eef7ff', hill: '#ffffff', hill2: '#e3f1ff', floor: '#ffffff' }
  },
  {
    id: 'bg-rainbow',
    category: 'background',
    name: '彩虹草地',
    en: 'Rainbow Field',
    price: 2,
    tags: ['rainbow', 'day', 'sport'],
    palette: { top: '#cdefff', bottom: '#eafff0', hill: '#b8f0a8', hill2: '#8fdc93', floor: '#d6f5c8' }
  }
];

export const ITEM_MAP = Object.fromEntries(ITEMS.map((item) => [item.id, item]));

export function getItem(id) {
  return ITEM_MAP[id] ?? null;
}

export function itemsOfCategory(category) {
  return ITEMS.filter((item) => item.category === category);
}

/** 开局就拥有的单品 */
export const INITIAL_UNLOCKED = [
  'hair-long',
  'hair-bun',
  'dress-pink',
  'dress-casual',
  'acc-none',
  'acc-bow',
  'shoe-flat',
  'shoe-sneaker',
  'bg-garden',
  'bg-studio'
];

/** 开局的默认搭配 */
export const INITIAL_OUTFIT = {
  hair: 'hair-long',
  dress: 'dress-pink',
  accessory: 'acc-bow',
  shoes: 'shoe-flat',
  background: 'bg-garden'
};

export const THEMES = [
  {
    id: 'garden',
    name: '春日花园下午茶',
    icon: '🌸',
    desc: '和好朋友去花园喝下午茶，穿得甜甜的、清清爽爽。',
    requirements: [
      { label: '穿一条甜美风格的裙子', category: 'dress', tags: ['sweet'] },
      { label: '搭配粉色或花朵配饰', category: 'accessory', tags: ['pink', 'flower', 'cute'] },
      { label: '穿一双轻巧的小鞋', category: 'shoes', tags: ['light'] }
    ]
  },
  {
    id: 'starry',
    name: '星空舞会',
    icon: '🌙',
    desc: '夜晚的舞会开始了，穿上夜空颜色的礼服去跳舞吧。',
    requirements: [
      { label: '穿一条蓝色的夜空礼服', category: 'dress', tags: ['blue', 'night'] },
      { label: '戴上星星或皇冠配饰', category: 'accessory', tags: ['star', 'night', 'crown'] },
      { label: '选一个夜晚的舞台背景', category: 'background', tags: ['night'] }
    ]
  },
  {
    id: 'sporty',
    name: '彩虹运动会',
    icon: '🌈',
    desc: '今天要参加运动会，扎起头发、换上运动鞋出发！',
    requirements: [
      { label: '扎起马尾（高马尾或双马尾）', category: 'hair', tags: ['pony', 'twin'] },
      { label: '穿方便运动的休闲裙子', category: 'dress', tags: ['sport', 'casual'] },
      { label: '穿一双运动鞋', category: 'shoes', tags: ['sport'] }
    ]
  },
  {
    id: 'snow',
    name: '雪国旅行',
    icon: '❄️',
    desc: '坐小火车去雪国旅行，要穿得暖暖和和的。',
    requirements: [
      { label: '穿暖和的冬装裙子', category: 'dress', tags: ['warm', 'winter'] },
      { label: '戴保暖的围巾', category: 'accessory', tags: ['warm', 'winter'] },
      { label: '穿一双雪地靴', category: 'shoes', tags: ['warm', 'winter'] }
    ]
  }
];

export const THEME_MAP = Object.fromEntries(THEMES.map((theme) => [theme.id, theme]));

export const THEME_IDS = THEMES.map((theme) => theme.id);

export function getTheme(id) {
  return THEME_MAP[id] ?? null;
}
