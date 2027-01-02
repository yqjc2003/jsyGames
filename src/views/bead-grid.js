// 顺序也是存档色号，新增颜色只能追加。点号表示空位。
export const colors = [
  'fffdf2','ffdfb6','e6a674','ac6947','704339','402736',
  'ffbace','f87299','ec4055','af2546','ff863a','ffce36',
  'fff292','ceeb70','74cb63','32975c','205d49','65dfc5',
  '1da8a4','b2effa','65c7f7','367bdc','324d98','292a51',
  'd7bffc','a07aea','7843a3','cbd0dc','888a99','494b59'
].map(hex => '#' + hex);
export const names = '牛奶 杏仁 奶茶 焦糖 巧克力 可可 桃花 草莓 西瓜 樱桃 橘子 蛋黄 柠檬 青梨 嫩叶 小草 松树 薄荷 孔雀 湖水 天空 海洋 宝石 星夜 香芋 葡萄 紫罗兰 银灰 石头 墨灰'.split(' ');
// 补充肤色、暖灰和 6×6×6 RGB 色立方，兼顾照片和手动配色。
for (const [name,hex] of Object.entries({
  奶油:'fff1db',蜜桃:'ffd1b5',暖杏:'f2b496',陶土:'cb876e',栗子:'89543e',
  珍珠:'eeeeee',雾灰:'b1b1b1',烟灰:'808080',岩灰:'484848',炭黑:'181818'
})) {
  names.push(name);
  colors.push('#'+hex);
}
for (let i=0;i<216;i++) {
  const hex = [Math.floor(i/36),Math.floor(i/6)%6,i%6].map(n=>(51*n).toString(16).padStart(2,'0')).join('');
  colors.push('#'+hex);
  names.push('彩豆'+(i+1));
}
const rgb = colors.map(hex => hex.slice(1).match(/../g).map(x => parseInt(x,16)));
// 保持旧档的 0–t 编号，新色号仍然只占一个字符。
export const code = i => i<30 ? i.toString(36) : String.fromCharCode(256+i);
export const colorIndex = c => c.charCodeAt(0)>=256 ? c.charCodeAt(0)-256 : parseInt(c,36);
const ids = new Set(colors.map((_,i)=>code(i)));
export const maxSide = 256;

export function makeGrid(w, h, pick) {
  const target = Array.from({length:w*h}, (_,i) => {
    const index = pick(i%w, Math.floor(i/w));
    return index === null ? '.' : code(index);
  }).join('');
  const color = target.match(/[^.]/)?.[0];
  if (!color) throw new Error('图片中没有可拼的区域');
  return {w, h, target, placed: '.'.repeat(w*h), color, free:false};
}

export function beadCount(g) {
  return g.target.replaceAll('.','').length;
}

export function validGrid(g) {
  const size = n => Number.isInteger(n) && n >= 1 && n <= maxSide;
  return g && size(g.w) && size(g.h) && typeof g.target === 'string' && typeof g.placed === 'string'
    && g.target.length === g.w*g.h && g.placed.length === g.target.length
    && beadCount(g)>0 && [...g.target].every((c,i)=>c==='.' ? g.placed[i]==='.' : ids.has(c))
    && [...g.placed].every(c=>c==='.' || ids.has(c))
    && ids.has(g.color) && typeof g.free === 'boolean'
    && [undefined,'classic','pearl','sparkle'].includes(g.finish);
}

export function nearest(r,g,b) {
  let best = Infinity, index = 0;
  for (let i=0;i<rgb.length;i++) {
    const [red,green,blue] = rgb[i];
    const distance = 3*(r-red)**2 + 4*(g-green)**2 + 2*(b-blue)**2;
    if (distance < best) { best = distance; index = i; }
  }
  return index;
}

export function flower() {
  const grid = makeGrid(22,22,(x,y) => {
    x -= 10.5; y -= 8.5;
    if (Math.abs(x) === 1.5 && (y === -1.5 || y === 0.5) || Math.abs(x)<1 && y===1.5) return 5;
    const r = Math.hypot(x,y);
    if (r < 3.7) return 11;
    if (r < 6.4 + 1.6*Math.cos(6*Math.atan2(y,x))) return 7;
    if (Math.abs(x)<1 && y>0 || ((Math.abs(x)-3)/2.6)**2 + ((y-11+(Math.abs(x)-3)*0.65)/1.6)**2 < 1) return 15;
    return 19;
  });
  grid.color = code(7);
  return grid;
}

export function sprinkle(grid, cells, x, y, radius, changed) {
  const {w,h,color,target,free} = grid;
  for (let j=-radius;j<=radius;j++) {
    for (let k=-radius;k<=radius;k++) {
      if (x+k<0 || y+j<0 || x+k>=w || y+j>=h || k*k+j*j>radius*radius) continue;
      const i = (y+j)*w+x+k;
      if (target[i]==='.') continue;
      if (cells[i]!==color && (free ? (!j && !k || Math.random()<0.45) : target[i]===color)) {
        cells[i]=color;
        changed?.add(i);
      }
    }
  }
}
