/**
 * 魔法甜品屋的甜品菜单（6 款，按 food.png 的两行三列顺序排列）。
 * price：单价（元）；unlockCost：解锁价格，0 表示开局就有。
 */
export const DESSERTS = [
  {
    id: 'strawberry-cake',
    en: 'strawberry cake',
    enPlural: 'strawberry cakes',
    zh: '草莓蛋糕',
    price: 12,
    hardPriceFen: 24987,
    unlockCost: 0,
    kind: 'cake'
  },
  {
    id: 'chocolate-cupcake',
    en: 'chocolate cupcake',
    enPlural: 'chocolate cupcakes',
    zh: '巧克力纸杯蛋糕',
    price: 8,
    hardPriceFen: 8643,
    unlockCost: 0,
    kind: 'cupcake'
  },
  {
    id: 'vanilla-pudding',
    en: 'vanilla pudding',
    enPlural: 'vanilla puddings',
    zh: '香草布丁',
    price: 9,
    hardPriceFen: 1258,
    unlockCost: 0,
    kind: 'pudding'
  },
  {
    id: 'mango-tart',
    en: 'mango tart',
    enPlural: 'mango tarts',
    zh: '芒果挞',
    price: 10,
    hardPriceFen: 25000,
    unlockCost: 12,
    kind: 'tart'
  },
  {
    id: 'matcha-cookie',
    en: 'matcha cookie',
    enPlural: 'matcha cookies',
    zh: '抹茶曲奇',
    price: 6,
    hardPriceFen: 3659,
    unlockCost: 16,
    kind: 'cookie'
  },
  {
    id: 'blueberry-donut',
    en: 'blueberry donut',
    enPlural: 'blueberry donuts',
    zh: '蓝莓甜甜圈',
    price: 7,
    hardPriceFen: 15726,
    unlockCost: 20,
    kind: 'donut'
  }
];

export const DESSERT_MAP = Object.fromEntries(DESSERTS.map((dessert) => [dessert.id, dessert]));

export const INITIAL_UNLOCKED = DESSERTS.filter((dessert) => dessert.unlockCost === 0).map((dessert) => dessert.id);

export const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six'];

export function getDessert(id) {
  return DESSERT_MAP[id] ?? null;
}
