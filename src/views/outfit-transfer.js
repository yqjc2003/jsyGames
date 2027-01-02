// 只在当前页面切换游戏时传递 PNG，数据库只保存生成的图纸。
let outfit = null;

export function sendOutfit(blob) {
  outfit = blob;
  location.hash = '#/beads';
}

export function takeOutfit() {
  const image = outfit;
  outfit = null;
  return image;
}
