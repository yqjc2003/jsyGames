import { SHOWS } from './shows.js';
/**
 * 梦幻换装屋（贴图版）的衣柜数据：5 个部位、189 件素材及两个空选项、4 个穿搭主题。
 * 图片按单品 ID 命名，舞台位置见 layout.js。
 * 单品用 tags 标记风格 / 颜色 / 用途，主题的每一条要求都用 tags 判定。
 * style：guofeng 国风 / modern 现代 / palace 宫廷公主 / fairytale 童话公主；none 表示「不戴 / 空手」，不参与风格判定。
 */
import { FIT } from './layout.js';

export const CATEGORY_LIST = [
  { id: 'hair', name: '发型', icon: '💇' },
  { id: 'dress', name: '服装', icon: '👗' },
  { id: 'headwear', name: '头饰', icon: '👑' },
  { id: 'accessory', name: '配饰', icon: '👜' },
  { id: 'background', name: '背景', icon: '🖼' }
];

export const CATEGORY_IDS = CATEGORY_LIST.map((item) => item.id);


const RAW_ITEMS = [
  /* ------------------------------ 发型（4） ------------------------------ */
  {
    id: 'hair-bun', category: 'hair', name: '双丸子头', en: 'Sweet Buns',
    price: 0, style: 'guofeng', tags: ['guofeng', 'bun', 'cute']
  },
  {
    id: 'hair-long', category: 'hair', name: '及腰长发', en: 'Long Straight Hair',
    price: 2, style: 'guofeng', tags: ['guofeng', 'long', 'straight']
  },
  {
    id: 'hair-pony', category: 'hair', name: '活力高马尾', en: 'High Ponytail',
    price: 0, style: 'modern', tags: ['modern', 'pony', 'sport']
  },
  {
    id: 'hair-twin', category: 'hair', name: '粉双马尾', en: 'Pink Twin Tails',
    price: 0, style: 'modern', tags: ['modern', 'twin', 'cute']
  },

  /* ------------------------------ 服装（16） ------------------------------ */
  {
    id: 'dress-qixiong', category: 'dress', name: '薄荷齐胸襦裙', en: 'Mint Qixiong Ruqun',
    price: 0, style: 'guofeng', tags: ['guofeng', 'mint', 'sweet', 'long']
  },
  {
    id: 'dress-hanfu', category: 'dress', name: '樱粉改良汉服', en: 'Sakura Hanfu',
    price: 2, style: 'guofeng', tags: ['guofeng', 'pink', 'sweet']
  },
  {
    id: 'dress-yellow', category: 'dress', name: '鹅黄蓬蓬裙', en: 'Sunny Puff Dress',
    price: 0, style: 'modern', tags: ['modern', 'yellow', 'sweet']
  },
  {
    id: 'dress-school', category: 'dress', name: '学院百褶裙', en: 'School Pleats',
    price: 2, style: 'modern', tags: ['modern', 'school', 'casual']
  },
  {
    id: 'dress-hoodie', category: 'dress', name: '粉色卫衣套装', en: 'Pink Hoodie Set',
    price: 0, style: 'modern', tags: ['modern', 'casual', 'sweet']
  },
  {
    id: 'dress-overall', category: 'dress', name: '牛仔背带裤', en: 'Denim Overalls',
    price: 2, style: 'modern', tags: ['modern', 'casual', 'sport']
  },
  {
    id: 'dress-sport', category: 'dress', name: '薄荷运动套装', en: 'Mint Tracksuit',
    price: 2, style: 'modern', tags: ['modern', 'sport', 'casual']
  },
  {
    id: 'dress-tweed', category: 'dress', name: '鹅黄小香风套装', en: 'Tweed Set',
    price: 3, style: 'modern', tags: ['modern', 'sweet', 'elegant']
  },
  {
    id: 'dress-royal-pink', category: 'dress', name: '樱花粉蓬蓬礼服', en: 'Blush Ball Gown',
    price: 2, style: 'palace', tags: ['palace', 'pink', 'sweet']
  },
  {
    id: 'dress-royal-blue', category: 'dress', name: '天蓝鱼尾礼服', en: 'Sky Mermaid Gown',
    price: 3, style: 'palace', tags: ['palace', 'blue', 'elegant']
  },
  {
    id: 'dress-royal-yellow', category: 'dress', name: '鹅黄宫廷长裙', en: 'Royal Yellow Gown',
    price: 3, style: 'palace', tags: ['palace', 'yellow', 'elegant']
  },
  {
    id: 'dress-royal-purple', category: 'dress', name: '薰衣草紫斗篷礼服', en: 'Lavender Cape Gown',
    price: 4, style: 'palace', tags: ['palace', 'purple', 'elegant']
  },
  {
    id: 'dress-tale-snow', category: 'dress', name: '红蓝黄童话裙', en: 'Classic Story Dress',
    price: 2, style: 'fairytale', tags: ['fairytale', 'red', 'sweet']
  },
  {
    id: 'dress-tale-ice', category: 'dress', name: '冰蓝冰雪长裙', en: 'Ice Snow Gown',
    price: 3, style: 'fairytale', tags: ['fairytale', 'ice', 'blue']
  },
  {
    id: 'dress-tale-mermaid', category: 'dress', name: '紫粉人鱼尾裙', en: 'Mermaid Tail Gown',
    price: 3, style: 'fairytale', tags: ['fairytale', 'purple', 'pink']
  },
  {
    id: 'dress-tale-rapunzel', category: 'dress', name: '紫粉长发公主裙', en: 'Tower Princess Dress',
    price: 3, style: 'fairytale', tags: ['fairytale', 'purple', 'sweet']
  },

  /* ------------------------------ 头饰（15 + 不戴） ------------------------------ */
  {
    id: 'head-none', category: 'headwear', name: '不戴头饰', en: 'No Headwear',
    price: 0, style: 'none', tags: ['none'], icon: '✨'
  },
  {
    id: 'head-hairpin', category: 'headwear', name: '樱花发簪', en: 'Sakura Hairpin',
    price: 0, style: 'guofeng', tags: ['guofeng', 'flower', 'pink']
  },
  {
    id: 'head-buyao', category: 'headwear', name: '流苏步摇', en: 'Tassel Buyao',
    price: 2, style: 'guofeng', tags: ['guofeng', 'flower', 'cute']
  },
  {
    id: 'head-ribbon', category: 'headwear', name: '青绿发带', en: 'Mint Hair Ribbon',
    price: 0, style: 'guofeng', tags: ['guofeng', 'green', 'cute']
  },
  {
    id: 'head-bow', category: 'headwear', name: '粉色蝴蝶结发夹', en: 'Pink Bow Clip',
    price: 0, style: 'modern', tags: ['modern', 'pink', 'cute']
  },
  {
    id: 'head-beret', category: 'headwear', name: '米色贝雷帽', en: 'Beige Beret',
    price: 2, style: 'modern', tags: ['modern', 'casual', 'cute']
  },
  {
    id: 'head-starclip', category: 'headwear', name: '星星发卡', en: 'Star Hairclip',
    price: 2, style: 'modern', tags: ['modern', 'star', 'cute']
  },
  {
    id: 'head-cat', category: 'headwear', name: '猫耳发箍', en: 'Cat Ear Headband',
    price: 3, style: 'modern', tags: ['modern', 'cute']
  },
  {
    id: 'head-crown', category: 'headwear', name: '金色小皇冠', en: 'Golden Mini Crown',
    price: 2, style: 'palace', tags: ['palace', 'crown', 'classic']
  },
  {
    id: 'head-pearl', category: 'headwear', name: '珍珠发箍', en: 'Pearl Tiara',
    price: 2, style: 'palace', tags: ['palace', 'pearl', 'elegant']
  },
  {
    id: 'head-rose', category: 'headwear', name: '玫瑰发夹', en: 'Rose Hairclip',
    price: 2, style: 'palace', tags: ['palace', 'flower', 'rose']
  },
  {
    id: 'head-minihat', category: 'headwear', name: '迷你礼帽', en: 'Mini Top Hat',
    price: 3, style: 'palace', tags: ['palace', 'elegant']
  },
  {
    id: 'head-bigbow', category: 'headwear', name: '红色大蝴蝶结发箍', en: 'Big Red Bow',
    price: 0, style: 'fairytale', tags: ['fairytale', 'red', 'cute']
  },
  {
    id: 'head-snowcrown', category: 'headwear', name: '冰晶雪花皇冠', en: 'Snowflake Crown',
    price: 3, style: 'fairytale', tags: ['fairytale', 'crown', 'ice']
  },
  {
    id: 'head-flowerring', category: 'headwear', name: '紫粉花朵发环', en: 'Flower Wreath',
    price: 2, style: 'fairytale', tags: ['fairytale', 'flower', 'purple']
  },
  {
    id: 'head-velvet', category: 'headwear', name: '粉色天鹅绒发带', en: 'Velvet Bow Band',
    price: 2, style: 'fairytale', tags: ['fairytale', 'pink', 'cute']
  },

  /* ------------------------------ 配饰（13 + 空手） ------------------------------ */
  {
    id: 'acc-none', category: 'accessory', name: '空手', en: 'Empty Hands',
    price: 0, style: 'none', tags: ['none'], icon: '👋'
  },
  {
    id: 'acc-fan', category: 'accessory', name: '樱花团扇', en: 'Sakura Round Fan',
    price: 0, style: 'guofeng', tags: ['guofeng', 'flower', 'cute']
  },
  {
    id: 'acc-pouch', category: 'accessory', name: '绣花荷包', en: 'Embroidered Pouch',
    price: 2, style: 'guofeng', tags: ['guofeng', 'flower', 'cute']
  },
  {
    id: 'acc-bag', category: 'accessory', name: '粉色小挎包', en: 'Pink Mini Bag',
    price: 0, style: 'modern', tags: ['modern', 'pink', 'cute']
  },
  {
    id: 'acc-bunny', category: 'accessory', name: '兔子玩偶', en: 'Bunny Plush',
    price: 2, style: 'modern', tags: ['modern', 'cute']
  },
  {
    id: 'acc-milk', category: 'accessory', name: '草莓牛奶', en: 'Strawberry Milk',
    price: 2, style: 'modern', tags: ['modern', 'sweet']
  },
  {
    id: 'acc-wand', category: 'accessory', name: '星星魔法棒', en: 'Star Wand',
    price: 2, style: 'palace', tags: ['palace', 'star', 'magic']
  },
  {
    id: 'acc-fan2', category: 'accessory', name: '粉色折扇', en: 'Pink Folding Fan',
    price: 2, style: 'palace', tags: ['palace', 'elegant']
  },
  {
    id: 'acc-bouquet', category: 'accessory', name: '玫瑰捧花', en: 'Rose Bouquet',
    price: 2, style: 'palace', tags: ['palace', 'flower', 'rose']
  },
  {
    id: 'acc-handbag', category: 'accessory', name: '皇冠手拿包', en: 'Crown Clutch',
    price: 3, style: 'palace', tags: ['palace', 'elegant']
  },
  {
    id: 'acc-apple', category: 'accessory', name: '红苹果', en: 'Red Apple',
    price: 2, style: 'fairytale', tags: ['fairytale', 'red', 'apple']
  },
  {
    id: 'acc-icewand', category: 'accessory', name: '冰晶雪花权杖', en: 'Ice Snow Wand',
    price: 2, style: 'fairytale', tags: ['fairytale', 'ice', 'magic']
  },
  {
    id: 'acc-shellbag', category: 'accessory', name: '贝壳小提包', en: 'Shell Bag',
    price: 2, style: 'fairytale', tags: ['fairytale', 'shell', 'cute']
  },
  {
    id: 'acc-starwand', category: 'accessory', name: '星星魔法棒', en: 'Star Wand',
    price: 2, style: 'fairytale', tags: ['fairytale', 'star', 'magic']
  },

  /* ------------------------------ 背景（4） ------------------------------ */
  {
    id: 'bg-guofeng', category: 'background', name: '春日庭院', en: 'Spring Courtyard',
    price: 0, style: 'guofeng', tags: ['guofeng', 'garden', 'day']
  },
  {
    id: 'bg-modern', category: 'background', name: '彩虹小舞台', en: 'Rainbow Stage',
    price: 0, style: 'modern', tags: ['modern', 'stage', 'day']
  },
  {
    id: 'bg-castle', category: 'background', name: '城堡舞会大厅', en: 'Castle Ballroom',
    price: 2, style: 'palace', tags: ['palace', 'ball', 'evening']
  },
  {
    id: 'bg-ice', category: 'background', name: '冰雪仙境', en: 'Ice Wonderland',
    price: 3, style: 'fairytale', tags: ['fairytale', 'ice', 'snow']
  }
];

const extras = {
 hair:'栗色双髻 蜜糖长卷 暮蓝马尾 葡萄短卷 玫瑰花苞 辫子双尾 琥珀高尾 可可短发',
 dress:'青竹春衫 朱砂百褶 雨蓝云裳 橘子运动装 星空校裙 薄荷背带裤 珊瑚泡泡裙 雨后披肩 蔷薇礼裙 蓝莓舞裙 翡翠鱼尾 焦糖斗篷 紫藤花仙 林间精灵 莓果仙子 晴空飞羽',
 headwear:'桃花冠 竹叶发箍 蓝丝结 金茶花 葡萄结 薄荷花环 霞光冠 丁香花夹 星夜结',
 accessory:'蜜糖手包 云朵杖 春花束 晚霞包 紫晶杖 青叶花束 珊瑚包 夜空杖 晨曦花束 蓝莓包 翡翠杖',
 background:'薄荷长廊 紫藤彩虹 杏花庭院 晴空舞台'
}
for(const [category,names] of Object.entries(extras)) names.split(' ').forEach((name,i)=>{
 const style=['guofeng','modern','palace','fairytale'][category==='dress'?Math.floor(i/4):i%4]
 RAW_ITEMS.push({id:category+'-studio-'+i,category,name,en:'Studio '+(i+1),style,tags:[style],price:2+i%4})
})
for (const [category, suffix] of Object.entries({ hair: '云髻', dress: '绯霞裙', headwear: '金蕊花簪' })) {
  RAW_ITEMS.push({
    id: category + '-mufairy', category, name: '慕仙子·' + suffix, en: 'Fairy Mu ' + category,
    price: 2, style: 'guofeng', tags: ['guofeng', 'mufairy']
  });
}

RAW_ITEMS.push(
  {
    id: 'hair-lantern-bloom', category: 'hair', name: '花灯夜·繁花侧辫', en: 'Lantern Night Flower Braid',
    price: 2, style: 'fairytale', tags: ['fairytale', 'long', 'braid']
  },
  {
    id: 'dress-lantern-bloom', category: 'dress', name: '花灯夜·粉霞泡袖裙', en: 'Lantern Night Rose Gown',
    price: 2, style: 'fairytale', tags: ['fairytale', 'pink', 'long']
  }
);

const fairyOutfits = [
  ['waner', '婉儿', 'Nangong Wan', '半束青丝', '落云宗常服', '流云银簪'],
  ['yinyue', '银月', 'Yinyue', '银发', '朱带雪衣', '灵狐耳'],
  ['chuicha', '吹茶仙子', 'Tea Fairy', '墨发', '茶青纱裙', '茶花簪'],
  ['ziling-white', '白衣紫灵', 'Ziling in White', '披肩发', '霜华白裙', '珍珠发链'],
  ['ziling-purple', '紫衣紫灵', 'Ziling in Violet', '垂纱长发', '紫霞裙', '水晶冠']
];
for (const [key, name, en, hair, dress, headwear] of fairyOutfits) {
  for (const [category, suffix] of Object.entries({ hair, dress, headwear })) {
    RAW_ITEMS.push({
      id: category + '-' + key, category, name: name + '·' + suffix, en: en + ' ' + category,
      price: 2, style: 'guofeng', tags: ['guofeng', key]
    });
  }
}

const immortalSets = [
  ['moonlotus', '月莲', 'Moon Lotus', '双髻', '云裳', '莲冠', '弦月扇'],
  ['violetwing', '紫蝶', 'Violet Wing', '卷发', '仙裙', '蝶钗', '灵蝶杖'],
  ['jadeleaf', '翠竹', 'Jade Leaf', '高髻', '道袍', '金梳', '玉葫芦']
];
for (const [key, name, en, hair, dress, headwear, accessory] of immortalSets) {
  for (const [category, suffix] of Object.entries({ hair, dress, headwear, accessory })) {
    RAW_ITEMS.push({
      id: category + '-' + key, category, name: name + suffix, en: en + ' ' + category,
      price: 2, style: 'guofeng', tags: ['guofeng', key]
    });
  }
}

const dynastyDresses = [
  ['han', '汉·朱缘曲裾', 'Han Wrap Robe'],
  ['jin', '晋·烟紫襦裙', 'Jin Layered Skirt'],
  ['tang', '唐·桃花齐胸裙', 'Tang High Waist Skirt'],
  ['song', '宋·青瓷褙子', 'Song Long Jacket'],
  ['ming', '明·朱衣马面裙', 'Ming Horse Face Skirt']
];
for (const [dynasty, name, en] of dynastyDresses) {
  RAW_ITEMS.push({
    id: 'dress-dynasty-' + dynasty, category: 'dress', name, en, price: 2,
    style: 'guofeng', tags: ['guofeng', 'long', dynasty]
  });
}

const storySets = [
  ['冬果', 'Winter Apple', '银辫', '苹果包', '雪园'],
  ['月晶', 'Moon Crystal', '薄荷短发', '水晶扇', '花房'],
  ['晨曦', 'Dawn', '双丸子', '玫瑰花束', '露台'],
  ['珊瑚', 'Coral', '海蓝卷发', '贝壳包', '浅湾'],
  ['书香', 'Library', '栗色卷发', '魔法书', '书阁'],
  ['星沙', 'Stardust', '紫发髻', '月牙杖', '星台'],
  ['枫叶', 'Maple', '红棕双髻', '秋叶束', '溪谷'],
  ['青梅', 'Plum', '墨色短发', '梅花扇', '庭院'],
  ['流萤', 'Firefly', '双卷髻', '萤火瓶', '荷塘'],
  ['灯影', 'Lantern', '桃色短发', '花灯', '山谷'],
  ['雾岭', 'Heather', '紫色卷发', '蓟花束', '花原'],
  ['晴帆', 'Sail', '高发髻', '小帆船', '海港'],
  ['玉龙', 'Jade Dragon', '青色马尾', '龙玩偶', '水殿']
];

storySets.forEach(([theme, en, hair, accessory, background], i) => {
  for (const [category, suffix] of Object.entries({ hair, dress: '礼裙', accessory, background })) {
    RAW_ITEMS.push({
      id: category + '-story-' + (i + 1), category, name: theme + suffix,
      en: en + ' ' + category, style: 'fairytale', tags: ['fairytale'], price: category === 'background' ? 3 : 2
    });
  }
});

export const ITEMS = RAW_ITEMS.map((item) => {
  if (item.style === 'none') return { ...item, fit: null, sprite: null, thumb: null };
  const sprite = new URL(`../../assets/dressup/${item.id}.png`, import.meta.url).href;
  const fit = item.category === 'background' ? null : { ...FIT[item.id], src: sprite };
  return { ...item, fit, sprite, thumb: sprite };
});

export const ITEM_MAP = Object.fromEntries(ITEMS.map((item) => [item.id, item]));

export function getItem(id) {
  return ITEM_MAP[id] ?? null;
}

export function itemsOfCategory(category) {
  return ITEMS.filter((item) => item.category === category);
}

/** 开局就拥有的单品（全部为 0 星单品） */
export const INITIAL_UNLOCKED = ITEMS.filter((item) => item.price === 0).map((item) => item.id);

/** 开局的默认搭配：一套完整的国风造型，直接满足「国风·春日游园」 */
export const INITIAL_OUTFIT = {
  hair: 'hair-bun',
  dress: 'dress-qixiong',
  headwear: 'head-ribbon',
  accessory: 'acc-fan',
  background: 'bg-guofeng'
};

export const THEMES = [
  {
    id: 'garden',
    name: '国风·春日游园',
    icon: '🌸',
    desc: '穿上国风襦裙，戴上花簪或步摇，拿一把团扇去花园里逛逛。',
    styles: ['guofeng'],
    requirements: [
      { label: '穿一条国风襦裙或改良汉服', category: 'dress', tags: ['guofeng'] },
      { label: '戴一件国风头饰（发簪 / 步摇 / 发带）', category: 'headwear', tags: ['guofeng'] },
      { label: '拿团扇或绣花荷包', category: 'accessory', tags: ['guofeng'] }
    ]
  },
  {
    id: 'modern',
    name: '现代·甜心出游',
    icon: '🍓',
    desc: '换上现代风的卫衣、蓬蓬裙或小香风，戴上蝴蝶结，和好朋友出门玩。',
    styles: ['modern'],
    requirements: [
      { label: '穿一套现代风服装（卫衣 / 蓬蓬裙 / 背带裤…）', category: 'dress', tags: ['modern'] },
      { label: '戴现代风头饰（蝴蝶结 / 贝雷帽 / 猫耳…）', category: 'headwear', tags: ['modern'] },
      { label: '拿一件现代配饰（小挎包 / 玩偶 / 牛奶）', category: 'accessory', tags: ['modern'] }
    ]
  },
  {
    id: 'ball',
    name: '宫廷·城堡舞会',
    icon: '👑',
    desc: '今晚城堡有舞会！换上蓬蓬礼服，戴上皇冠，走进金碧辉煌的大厅。',
    styles: ['palace'],
    requirements: [
      { label: '穿一套宫廷礼服（蓬蓬裙 / 鱼尾裙 / 斗篷礼服）', category: 'dress', tags: ['palace'] },
      { label: '戴上皇冠、珍珠发箍或礼帽', category: 'headwear', tags: ['palace'] },
      { label: '选城堡舞会大厅当背景', category: 'background', tags: ['palace'] }
    ]
  },
  {
    id: 'fairytale',
    name: '童话·冰雪奇缘',
    icon: '❄️',
    desc: '走进冰雪仙境，穿上冰蓝长裙，挥一挥雪花权杖，像童话里的公主一样。',
    styles: ['fairytale'],
    requirements: [
      { label: '穿一条冰蓝色的童话长裙', category: 'dress', tags: ['ice'] },
      { label: '拿雪花权杖或星星魔法棒', category: 'accessory', tags: ['fairytale', 'magic'] },
      { label: '选冰雪仙境当背景', category: 'background', tags: ['fairytale', 'ice'] }
    ]
  }
];

// 首场只用免费单品。每场首通提供下一场首次出现的单品所需的星星。
const introduced = new Set(INITIAL_UNLOCKED);
const shows = SHOWS.map(([name, ...ids], index) => {
  let cost = 0;
  const requirements = ids.map(itemId => {
    const item = getItem(itemId);
    if (!introduced.has(itemId)) cost += item.price;
    introduced.add(itemId);
    return { itemId, category: item.category, label: item.name };
  });
  const [icon, desc] = index < 12 ? ['🎀', '日常穿搭'] :
    index < 20 ? ['👑', '宫廷舞会'] : index < 28 ? ['🪄', '童话冒险'] :
    index < 36 ? ['🏮', '古韵华服'] : index < 45 ? ['🪷', '仙境奇遇'] : ['🌠', '环游梦境'];
  return { id: 'show-' + ids[0], name, icon, desc, requirements, cost };
});
shows.forEach((show, index) => {
  THEMES.push({ ...show, reward: Math.max(3, shows[index + 1]?.cost ?? 0) });
});

export const THEME_MAP = Object.fromEntries(THEMES.map((theme) => [theme.id, theme]));

export const THEME_IDS = THEMES.map((theme) => theme.id);

export function getTheme(id) {
  return THEME_MAP[id] ?? null;
}
