export const beadSizes = [
  [20, '简单'], [48, '轻松'], [80, '清晰'],
  [128, '高清'], [192, '精细'], [256, '超清']
];

// 只在当前页面切换游戏时传递 PNG，数据库只保存生成的图纸。
let outfit = null;

export function sendOutfit(blob, size = beadSizes[0][0]) {
  outfit = { blob, size };
  location.hash = '#/beads';
}

export function takeOutfit() {
  const image = outfit;
  outfit = null;
  return image;
}
