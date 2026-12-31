import { DESSERTS } from './menu.js';

export const friends = ['奶糖兔', '蜂蜜熊', '月亮猫', '小橘狐', '糯米团', '布丁鸡'];
export const charms = ['🍓', '⭐', '🌙', '🌸', '🍀', '💎'];
export const spells = ['莓果', '星愿', '月光', '花语', '幸运', '水晶'];
export const styles = [
  ['草莓糖霜', '玫瑰绒', '蓝莓格纹', '薄荷糖'],
  ['昼夜交替', '晨曦窗', '极光窗', '蜜桃窗'],
  ['无挂饰', '🎀 蝴蝶结', '🌸 樱花', '💎 水晶']
];
export const costs = [0, 40, 90, 160];
export const ranks = ['甜品小摊', '奶油小铺', '人气甜品屋', '魔法烘焙坊', '梦幻甜品店', '皇家甜品宫'];
export const sales = state => Object.values(state.sold).reduce((a,b) => a+b, 0);
export const level = state => Math.min(ranks.length, 1 + Math.floor(sales(state)/5));

export function studio(raw = {}) {
  const owned = styles.map((group,i) => group.map((_,j) => !j || raw.owned?.[i]?.[j] === true));
  const decor = owned.map((group,i) => group.findIndex((ok,j) => ok && j === raw.decor?.[i]));
  return {
    owned, decor: decor.map(j => Math.max(0,j)),
    hearts: friends.map((_,i) => Number.isInteger(raw.hearts?.[i]) ? Math.min(5, Math.max(0,raw.hearts[i])) : 0),
    recipes: DESSERTS.map((_,i) => charms.map((_,j) => raw.recipes?.[i]?.[j] === true)),
    gallery: Array.isArray(raw.gallery) ? raw.gallery.filter(w => DESSERTS.some(d => d.id === w?.id) &&
      typeof w.name === 'string' && w.name.length <= 20 && Array.isArray(w.dots) && w.dots.length <= 24 &&
      w.dots.every(d => charms.includes(d?.icon) && [d.x,d.y,d.size,d.angle].every(Number.isFinite) &&
        d.x >= 0 && d.x <= 100 && d.y >= 0 && d.y <= 100 && d.size >= 10 && d.size <= 30)
    ).slice(0,30) : []
  };
}

export const costInUnits = (state, yuan) => state.hard ? yuan * 100 : yuan;

export function furnish(state,i,j) {
  if (!styles[i]?.[j] || level(state) < j) return false;
  if (!state.owned[i][j]) {
    const cost = costInUnits(state, costs[j]);
    if (state.coins < cost) return false;
    state.coins -= cost;
    state.owned[i][j] = true;
  }
  state.decor[i] = j;
  return true;
}

export function collect(state, work, guest) {
  const index = DESSERTS.findIndex(d => d.id === work.id);
  const icons = work.dots.map(d => d.icon);
  const favorite = icons.includes(charms[guest]);
  const found = [];
  charms.forEach((icon,j) => {
    if (icons.includes(icon) && !state.recipes[index][j]) {
      state.recipes[index][j] = true;
      found.push(spells[j]);
    }
  });
  state.hearts[guest] = Math.min(5,state.hearts[guest]+(favorite ? 2 : 1));
  return { found };
}
