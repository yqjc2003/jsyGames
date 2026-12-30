/**
 * 魔法花园 Canvas 场景绘制：天空、云朵、远山、栅栏、8 个花圃、30 种程序化花卉、蝴蝶与光点特效。
 * 固定逻辑尺寸 960×600，按画布像素比缩放，不加载任何图片。
 */
import { getFlower } from './flowers.js';
import { drawStageImage, onStageImageReady } from './flower-images.js';
import { PLOT_COUNT } from './logic.js';

export const GARDEN_DESIGN = Object.freeze({ width: 960, height: 600 });

const FONT = '"PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif';

const COLORS = {
  skyTop: '#b9e6ff',
  skyMid: '#ffe5f1',
  skyLow: '#fff8e6',
  sun: '#ffd93d',
  cloud: 'rgba(255, 255, 255, 0.92)',
  hillFar: '#c8efd3',
  hillNear: '#a4e2b3',
  treeTrunk: '#b07a52',
  treeLeaf: '#4fbf7a',
  treeLeafLight: '#7bd696',
  fence: '#fff8ec',
  fenceShade: '#e6cfae',
  fenceLine: '#d8bd97',
  grassTop: '#93de88',
  grassBottom: '#62c873',
  soil: '#c88f5f',
  soilDark: '#a26c40',
  soilLight: '#e2b083',
  white: '#ffffff'
};

const PLOT_COLUMNS = 4;
const PLOT_ROWS = 2;
const PLOT_CX = [168, 376, 584, 792];
const PLOT_CY = [347, 545];
const PLOT_RX = 80;
const PLOT_RY = 31;

export function getPlotLayout() {
  const plots = [];
  for (let row = 0; row < PLOT_ROWS; row += 1) {
    for (let col = 0; col < PLOT_COLUMNS; col += 1) {
      plots.push({
        index: row * PLOT_COLUMNS + col,
        cx: PLOT_CX[col],
        cy: PLOT_CY[row],
        rx: PLOT_RX,
        ry: PLOT_RY
      });
    }
  }
  return plots;
}

const PLOT_LAYOUT = getPlotLayout();

/**
 * 逻辑坐标命中哪个花圃（椭圆命中测试，带一点外扩余量便于点击）；没有命中返回 -1。
 */
export function plotIndexAt(x, y) {
  for (const plot of PLOT_LAYOUT) {
    if (plot.index >= PLOT_COUNT) continue;
    const dx = (x - plot.cx) / (plot.rx + 8);
    const dy = (y - (plot.cy - 12)) / (plot.ry + 34);
    if ((Math.abs(x - plot.cx) <= 80 && y >= plot.cy - 130 && y <= plot.cy + 46) || dx * dx + dy * dy <= 1) return plot.index;
  }
  return -1;
}

/* ------------------------------------------------------------------ */
/* 基础图形工具                                                        */
/* ------------------------------------------------------------------ */

function roundRectPath(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry, rotation = 0, fill = null, stroke = null, lineWidth = 1) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

/* ------------------------------------------------------------------ */
/* 场景：天空、云、山、树、栅栏、草地                                  */
/* ------------------------------------------------------------------ */

function drawSky(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, 360);
  sky.addColorStop(0, COLORS.skyTop);
  sky.addColorStop(0.55, COLORS.skyMid);
  sky.addColorStop(1, COLORS.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, GARDEN_DESIGN.width, 360);

  // 太阳与光晕
  const sunX = 826;
  const sunY = 82;
  const glow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 130);
  glow.addColorStop(0, 'rgba(255, 226, 120, 0.75)');
  glow.addColorStop(1, 'rgba(255, 226, 120, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 130, 0, Math.PI * 2);
  ctx.fill();
  // 旋转的光芒
  ctx.save();
  ctx.translate(sunX, sunY);
  ctx.rotate(time * 0.12);
  ctx.strokeStyle = 'rgba(255, 210, 90, 0.55)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 10; i += 1) {
    ctx.rotate((Math.PI * 2) / 10);
    ctx.beginPath();
    ctx.moveTo(44, 0);
    ctx.lineTo(56 + (i % 2) * 6, 0);
    ctx.stroke();
  }
  ctx.restore();
  circle(ctx, sunX, sunY, 32, COLORS.sun);
  circle(ctx, sunX - 9, sunY - 8, 12, 'rgba(255, 255, 255, 0.35)');

  // 云朵
  const clouds = [
    [120, 78, 1.0, 9],
    [430, 56, 0.72, 6],
    [640, 128, 0.62, 4.5]
  ];
  for (const [baseX, baseY, scale, speed] of clouds) {
    const span = GARDEN_DESIGN.width + 220;
    const x = ((baseX + time * speed) % span) - 110;
    drawCloud(ctx, x, baseY, scale);
  }
}

function drawCloud(ctx, x, y, scale) {
  const r = 22 * scale;
  ctx.fillStyle = COLORS.cloud;
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI * 0.5, Math.PI * 1.5);
  ctx.arc(x + r * 1.0, y - r * 0.7, r * 1.15, Math.PI, Math.PI * 2);
  ctx.arc(x + r * 2.4, y - r * 0.35, r * 1.0, Math.PI * 1.3, Math.PI * 0.5);
  ctx.arc(x + r * 1.3, y + r * 0.35, r * 1.05, 0, Math.PI);
  ctx.closePath();
  ctx.fill();
}

function drawHills(ctx) {
  ctx.fillStyle = COLORS.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, 320);
  ctx.quadraticCurveTo(150, 236, 320, 300);
  ctx.quadraticCurveTo(470, 214, 640, 298);
  ctx.quadraticCurveTo(800, 232, 960, 300);
  ctx.lineTo(960, 360);
  ctx.lineTo(0, 360);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = COLORS.hillNear;
  ctx.beginPath();
  ctx.moveTo(0, 334);
  ctx.quadraticCurveTo(210, 276, 420, 326);
  ctx.quadraticCurveTo(640, 270, 960, 328);
  ctx.lineTo(960, 360);
  ctx.lineTo(0, 360);
  ctx.closePath();
  ctx.fill();
}

function drawTree(ctx, x, baseY, scale, time) {
  const sway = Math.sin(time * 0.9 + x) * 2;
  ctx.save();
  ctx.translate(x, baseY);
  ctx.scale(scale, scale);
  // 树干
  ctx.fillStyle = COLORS.treeTrunk;
  roundRectPath(ctx, -7, -46, 14, 50, 5);
  ctx.fill();
  // 树冠
  circle(ctx, sway - 22, -62, 26, COLORS.treeLeaf);
  circle(ctx, sway + 22, -64, 27, COLORS.treeLeaf);
  circle(ctx, sway, -86, 32, COLORS.treeLeaf);
  circle(ctx, sway - 10, -92, 18, COLORS.treeLeafLight);
  circle(ctx, sway + 20, -76, 14, COLORS.treeLeafLight);
  // 小果子
  circle(ctx, sway - 18, -74, 3.2, '#ffb3cf');
  circle(ctx, sway + 8, -64, 3.2, '#ffd166');
  circle(ctx, sway + 26, -88, 3, '#ffb3cf');
  ctx.restore();
}

function drawFence(ctx) {
  // 两条横栏
  ctx.fillStyle = COLORS.fenceShade;
  roundRectPath(ctx, 10, 318, 940, 10, 5);
  ctx.fill();
  roundRectPath(ctx, 10, 336, 940, 10, 5);
  ctx.fill();

  // 竖板
  for (let i = 0; i < 20; i += 1) {
    const x = 18 + i * 48;
    const top = 294 + (i % 2 === 0 ? 0 : 6);
    ctx.fillStyle = COLORS.fence;
    ctx.beginPath();
    ctx.moveTo(x, 352);
    ctx.lineTo(x, top + 12);
    ctx.quadraticCurveTo(x + 17, top - 4, x + 34, top + 12);
    ctx.lineTo(x + 34, 352);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = COLORS.fenceLine;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}

function drawGrass(ctx, time) {
  const grass = ctx.createLinearGradient(0, 322, 0, 600);
  grass.addColorStop(0, COLORS.grassTop);
  grass.addColorStop(1, COLORS.grassBottom);
  ctx.fillStyle = grass;
  ctx.beginPath();
  ctx.moveTo(0, 338);
  ctx.quadraticCurveTo(240, 318, 480, 334);
  ctx.quadraticCurveTo(720, 348, 960, 328);
  ctx.lineTo(960, 600);
  ctx.lineTo(0, 600);
  ctx.closePath();
  ctx.fill();

  // 草地上的浅色光斑
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  ellipse(ctx, 120, 470, 150, 44, -0.08);
  ctx.fill();
  ellipse(ctx, 820, 450, 130, 38, 0.06);
  ctx.fill();
  ellipse(ctx, 470, 580, 220, 36, 0);
  ctx.fill();

  // 栅栏脚下的小草丛与小花
  const tufts = [70, 250, 460, 690, 900, 30, 540, 760, 330, 620, 860, 140];
  tufts.forEach((x, i) => {
    const y = 352 + (i % 3) * 5;
    const sway = Math.sin(time * 1.6 + i * 1.3) * 1.6;
    ctx.strokeStyle = i % 2 === 0 ? '#58bd6c' : '#7fd486';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y + 12);
    ctx.quadraticCurveTo(x - 3 + sway, y + 2, x - 6 + sway, y - 2);
    ctx.moveTo(x, y + 12);
    ctx.quadraticCurveTo(x + 2 + sway, y + 2, x + 5 + sway, y - 4);
    ctx.moveTo(x, y + 12);
    ctx.quadraticCurveTo(x + sway, y, x + 1 + sway, y - 6);
    ctx.stroke();
    if (i % 3 === 0) {
      circle(ctx, x + 5 + sway, y - 6, 3.2, i % 2 === 0 ? '#ffffff' : '#ffd166');
    }
  });
}

/* ------------------------------------------------------------------ */
/* 花圃                                                                */
/* ------------------------------------------------------------------ */

function drawPlotBase(ctx, plot, isEmpty) {
  // 花圃泥土
  const grad = ctx.createRadialGradient(plot.cx - 14, plot.cy - 12, 8, plot.cx, plot.cy, plot.rx + 8);
  grad.addColorStop(0, COLORS.soilLight);
  grad.addColorStop(0.55, COLORS.soil);
  grad.addColorStop(1, COLORS.soilDark);
  ctx.beginPath();
  ctx.ellipse(plot.cx, plot.cy, plot.rx, plot.ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(120, 74, 38, 0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 内圈高光
  ctx.beginPath();
  ctx.ellipse(plot.cx, plot.cy - 1, plot.rx - 11, plot.ry - 7, 0, Math.PI * 0.15, Math.PI * 0.85);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  if (isEmpty) {
    // 空花圃的“+”提示
    const cy = plot.cy - 3;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.beginPath();
    ctx.arc(plot.cx, cy, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(plot.cx - 7, cy);
    ctx.lineTo(plot.cx + 7, cy);
    ctx.moveTo(plot.cx, cy - 7);
    ctx.lineTo(plot.cx, cy + 7);
    ctx.stroke();
  }
}

function drawProgressPips(ctx, plot, flower, stage) {
  const y = plot.cy + 20;
  const total = flower.stages;
  const gap = 13;
  const startX = plot.cx - ((total - 1) * gap) / 2;
  for (let i = 0; i < total; i += 1) {
    const x = startX + i * gap;
    const filled = i < stage;
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle = filled ? '#ffe08a' : 'rgba(255, 255, 255, 0.4)';
    ctx.fill();
    if (!filled) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
}

/* ------------------------------------------------------------------ */
/* 花卉绘制                                                            */
/* ------------------------------------------------------------------ */

function radialPetals(ctx, count, fill, rx, ry, dist, offset = 0, stroke = null, lineWidth = 1.4) {
  for (let i = 0; i < count; i += 1) {
    const angle = offset + (Math.PI * 2 * i) / count;
    ctx.save();
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.ellipse(dist, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawDaisyBloom(ctx, p) {
  radialPetals(ctx, 12, p.petal, 5.6, 13, 13, 0, p.petalTip, 1.2);
  circle(ctx, 0, 0, 8, p.center);
  for (let i = 0; i < 6; i += 1) {
    const a = (Math.PI * 2 * i) / 6;
    circle(ctx, Math.cos(a) * 3.6, Math.sin(a) * 3.6, 1.3, '#f0a91f');
  }
}

function drawSunflowerBloom(ctx, p) {
  radialPetals(ctx, 16, p.petal, 6, 15, 17, 0, p.petalDark, 1.4);
  radialPetals(ctx, 16, p.petalDark, 4.2, 11, 12, Math.PI / 16);
  circle(ctx, 0, 0, 12.5, p.center);
  for (let i = 0; i < 10; i += 1) {
    const a = (Math.PI * 2 * i) / 10;
    circle(ctx, Math.cos(a) * 8, Math.sin(a) * 8, 1.6, '#6d4420');
  }
  circle(ctx, 0, 0, 5.5, '#a56d3a');
}

function drawTulipBloom(ctx, p) {
  ctx.save();
  ctx.rotate(-0.5);
  ellipse(ctx, -6, -12, 8.5, 16, 0, p.petalDark);
  ctx.restore();
  ctx.save();
  ctx.rotate(0.5);
  ellipse(ctx, 6, -12, 8.5, 16, 0, p.petalDark);
  ctx.restore();
  ellipse(ctx, 0, -15, 10.5, 17, 0, p.petalDark);
  ellipse(ctx, 0, -14, 6, 13.5, 0, p.petal);
  ellipse(ctx, 0, -12, 2.2, 10, 0, 'rgba(255, 255, 255, 0.35)');
}

function drawDandelionBloom(ctx, p) {
  const spokes = 26;
  for (let i = 0; i < spokes; i += 1) {
    const a = (Math.PI * 2 * i) / spokes;
    const len = 19 + (i % 2) * 3.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.stroke();
    circle(ctx, Math.cos(a) * (len + 2), Math.sin(a) * (len + 2), 2.6, '#ffffff');
  }
  circle(ctx, 0, 0, 6, p.center);
  circle(ctx, -1.6, -1.6, 2, 'rgba(255, 255, 255, 0.55)');
}

function drawRoseBloom(ctx, p) {
  // 外层深色花瓣
  for (let i = 0; i < 5; i += 1) {
    const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
    circle(ctx, Math.cos(a) * 8.5, Math.sin(a) * 8.5, 10, p.petalDark);
  }
  // 中层浅色花瓣
  for (let i = 0; i < 5; i += 1) {
    const a = (Math.PI * 2 * i) / 5 - Math.PI / 2 + 0.62;
    circle(ctx, Math.cos(a) * 5.2, Math.sin(a) * 5.2, 7.6, p.petal);
  }
  // 花心漩涡
  circle(ctx, 0, 0, 6, p.petal);
  ctx.strokeStyle = p.petalDark;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0.4, 4.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0.8, 0.4, 1.6, 0, 5.4);
  ctx.stroke();
}

function drawSpikeBloom(ctx, p) {
  for (let i = 0; i < 12; i += 1) {
    const y = 12 - i * 2.7;
    const width = 8.2 * (1 - i / 17);
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * width * 0.45;
    ellipse(ctx, x, y, 5.6 * (1 - i / 26), 4.4 * (1 - i / 30), side * 0.5, i % 3 === 0 ? p.petalDark : p.petal);
  }
  ellipse(ctx, 0, -20, 3.4, 4.6, 0, p.petalDark);
}

function drawBellBloom(ctx, p) {
  for (let i = 0; i < 6; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (9 + (i % 3) * 2.2);
    const y = 2 + i * 5.6;
    ctx.strokeStyle = p.stem;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(side * 1.5, y - 2);
    ctx.quadraticCurveTo(x * 0.6, y - 1, x, y + 1);
    ctx.stroke();
    // 小铃铛
    ctx.beginPath();
    ctx.arc(x, y + 4, 5.8, Math.PI, 0);
    ctx.lineTo(x + 5.8, y + 8.5);
    ctx.lineTo(x + 2.6, y + 7.2);
    ctx.lineTo(x, y + 9);
    ctx.lineTo(x - 2.6, y + 7.2);
    ctx.lineTo(x - 5.8, y + 8.5);
    ctx.closePath();
    ctx.fillStyle = p.petal;
    ctx.fill();
    ctx.strokeStyle = p.petalShade;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    circle(ctx, x, y + 6.2, 1.4, p.center);
  }
}

function drawBlossomBloom(ctx, p) {
  for (let i = 0; i < 5; i += 1) {
    const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
    ctx.save();
    ctx.rotate(a);
    ellipse(ctx, 12, 0, 11, 8.2, 0, p.petal, p.petalDark, 1.2);
    ctx.restore();
  }
  circle(ctx, 0, 0, 5.4, p.center);
  for (let i = 0; i < 7; i += 1) {
    const a = (Math.PI * 2 * i) / 7 + 0.3;
    circle(ctx, Math.cos(a) * 8, Math.sin(a) * 8, 1.5, '#ff9cbf');
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 5; i += 1) {
    const a = (Math.PI * 2 * i) / 5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 3, Math.sin(a) * 3);
    ctx.lineTo(Math.cos(a) * 7, Math.sin(a) * 7);
    ctx.stroke();
  }
  circle(ctx, 0, 0, 2.4, '#ff9cbf');
}

function drawHydrangeaBloom(ctx, p) {
  // 两片托叶
  ellipse(ctx, -17, 15, 13, 7, 0.45, p.leaf);
  ellipse(ctx, 17, 15, 13, 7, -0.45, p.leaf);

  const florets = [[0, 0]];
  for (let i = 0; i < 7; i += 1) {
    const a = (Math.PI * 2 * i) / 7 + 0.2;
    florets.push([Math.cos(a) * 12, Math.sin(a) * 12]);
  }
  for (let i = 0; i < 10; i += 1) {
    const a = (Math.PI * 2 * i) / 10;
    florets.push([Math.cos(a) * 22, Math.sin(a) * 22]);
  }
  florets.forEach(([x, y], index) => {
    const fill = index % 3 === 0 ? p.petalAlt : index % 3 === 1 ? p.petal : '#b9d4ff';
    for (let k = 0; k < 4; k += 1) {
      const a = (Math.PI * 2 * k) / 4 + index * 0.5;
      circle(ctx, x + Math.cos(a) * 3.4, y + Math.sin(a) * 3.4, 3.6, fill);
    }
    circle(ctx, x, y, 1.7, p.center);
  });
}

function drawLotusBloom(ctx, p) {
  // 后层花瓣
  const backAngles = [-0.95, -0.5, 0, 0.5, 0.95];
  for (const angle of backAngles) {
    ctx.save();
    ctx.rotate(angle);
    ellipse(ctx, 0, -14, 6.4, 15, 0, p.petal);
    ctx.restore();
  }
  // 前层花瓣
  const frontAngles = [-0.68, -0.24, 0.24, 0.68];
  for (const angle of frontAngles) {
    ctx.save();
    ctx.rotate(angle);
    ellipse(ctx, 0, -11, 6.8, 13.5, 0, p.petal, p.petalTip, 1.2);
    ctx.restore();
  }
  ellipse(ctx, 0, -3, 6.4, 7.4, 0, p.center);
  for (let i = 0; i < 5; i += 1) {
    circle(ctx, (i - 2) * 2.1, -5 + (i % 2) * 2.4, 1.1, '#e0a516');
  }
}

function drawBloom(ctx, style, palette) {
  switch (style) {
    case 'tulip':
      drawTulipBloom(ctx, palette);
      break;
    case 'sunflower':
      drawSunflowerBloom(ctx, palette);
      break;
    case 'dandelion':
      drawDandelionBloom(ctx, palette);
      break;
    case 'rose':
      drawRoseBloom(ctx, palette);
      break;
    case 'spike':
      drawSpikeBloom(ctx, palette);
      break;
    case 'bell':
      drawBellBloom(ctx, palette);
      break;
    case 'blossom':
      drawBlossomBloom(ctx, palette);
      break;
    case 'cluster':
      drawHydrangeaBloom(ctx, palette);
      break;
    case 'lotus':
      drawLotusBloom(ctx, palette);
      break;
    case 'daisy':
    default:
      drawDaisyBloom(ctx, palette);
      break;
  }
}

/**
 * 画一株花：cx/baseY 是花苗根部在画布上的坐标；stage 0..flower.stages；盛开阶段画出完整花朵。
 */
export function drawFlower(ctx, flower, stage, cx, baseY, scale = 1, time = 0, phase = 0) {
  if (!flower) return;
  const maxStage = flower.stages;
  const clamped = Math.max(0, Math.min(maxStage, stage));
  const f = clamped === 0 ? 0.14 : clamped / maxStage;
  if (drawStageImage(ctx, flower, clamped, cx, baseY, (28 + 72 * f) * scale)) return true;
  const p = flower.palette;
  const bloomed = clamped >= maxStage;
  const stemLen = (16 + 76 * f) * scale;
  const sway = Math.sin(time * 1.5 + phase) * 3 * f * scale;
  const leafScale = scale;

  ctx.save();
  ctx.translate(cx, baseY);

  // 荷花：先在根部画一片荷叶
  if (flower.style === 'lotus') {
    ellipse(ctx, 0, 3 * scale, 30 * scale, 10 * scale, 0, p.leaf);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 3 * scale);
    ctx.lineTo(-20 * scale, 0);
    ctx.moveTo(0, 3 * scale);
    ctx.lineTo(18 * scale, -2 * scale);
    ctx.stroke();
  }

  // 花茎
  ctx.strokeStyle = p.stem;
  ctx.lineWidth = 3.6 * scale;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(sway * 0.35, -stemLen * 0.5, sway, -stemLen);
  ctx.stroke();

  // 叶子（荷花用荷叶代替）
  if (flower.style !== 'lotus') {
    const leafPairs = [
      { at: 0.32, side: -1, show: clamped >= 0 },
      { at: 0.42, side: 1, show: clamped >= 1 || bloomed },
      { at: 0.62, side: -1, show: clamped >= Math.ceil(maxStage * 0.6) }
    ];
    for (const leaf of leafPairs) {
      if (!leaf.show) continue;
      const ly = -stemLen * (leaf.at + 0.08);
      const lx = sway * leaf.at;
      ellipse(
        ctx,
        lx + leaf.side * 9 * leafScale,
        ly,
        10 * leafScale,
        4.6 * leafScale,
        leaf.side * -0.55 + sway * 0.01,
        p.leaf
      );
    }
  }

  // 顶端：花苞或盛开
  ctx.save();
  ctx.translate(sway, -stemLen);
  ctx.rotate(sway * 0.012);
  const topScale = flower.style === 'cluster' || flower.style === 'lotus' ? 1.04 * scale : 1.0 * scale;
  ctx.scale(topScale, topScale);

  if (bloomed) {
    drawBloom(ctx, flower.style, p);
  } else if (clamped === maxStage - 1) {
    // 含苞待放
    const budColor = p.petalDark || p.petal;
    ellipse(ctx, 0, -7, 7.4, 11.5, 0, budColor);
    ellipse(ctx, -4, 0, 4.6, 3.2, -0.6, p.leaf);
    ellipse(ctx, 4, 0, 4.6, 3.2, 0.6, p.leaf);
    ellipse(ctx, -2, -10, 2.2, 5.5, -0.3, 'rgba(255, 255, 255, 0.32)');
  } else if (clamped > 0) {
    const budColor = p.petalDark || p.petal;
    ellipse(ctx, 0, -4, 3.4, 5.6, 0, budColor);
    ellipse(ctx, -2.4, 1, 2.6, 1.8, -0.6, p.leaf);
    ellipse(ctx, 2.4, 1, 2.6, 1.8, 0.6, p.leaf);
  } else {
    // 刚种下的小嫩芽
    ellipse(ctx, -5, -2, 5.2, 2.8, -0.6, p.leaf);
    ellipse(ctx, 5, -2, 5.2, 2.8, 0.6, p.leaf);
  }
  ctx.restore();
  ctx.restore();
  return false;
}

/* ------------------------------------------------------------------ */
/* 蝴蝶、特效与整体场景                                                */
/* ------------------------------------------------------------------ */

function drawButterfly(ctx, x, y, scale, wingColor, t, index) {
  const flap = 0.35 + 0.65 * Math.abs(Math.sin(t * 9 + index * 1.4));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(t * 2 + index) * 0.25);
  ctx.scale(scale * (0.85 + 0.15 * flap), scale);
  ellipse(ctx, -6 * flap, -3, 7.5 * flap, 9, 0.3, wingColor);
  ellipse(ctx, 6 * flap, -3, 7.5 * flap, 9, -0.3, wingColor);
  ellipse(ctx, -4 * flap, 5, 5 * flap, 5.5, -0.2, 'rgba(255, 255, 255, 0.55)');
  ellipse(ctx, 4 * flap, 5, 5 * flap, 5.5, 0.2, 'rgba(255, 255, 255, 0.55)');
  ellipse(ctx, 0, 0, 1.8, 7, 0, '#5b4a6b');
  ctx.restore();
}

function drawFx(ctx, fx, time) {
  if (!Array.isArray(fx)) return;
  for (const item of fx) {
    const age = (time - item.born) / (item.life ?? 0.9);
    if (age < 0 || age >= 1) continue;
    const alpha = 1 - age;
    const count = item.count ?? 9;
    ctx.save();
    ctx.globalAlpha = alpha;
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (item.seed ?? 0);
      const dist = 18 + age * 46 + (i % 3) * 8;
      const px = item.x + Math.cos(angle) * dist;
      const py = item.y + Math.sin(angle) * dist * 0.75 - age * 26;
      const size = (item.size ?? 4.2) * (1 - age * 0.45);
      if (i % 2 === 0) {
        circle(ctx, px, py, size, item.color ?? '#ffe08a');
      } else {
        // 小星芒
        ctx.fillStyle = item.colorAlt ?? '#ffffff';
        ctx.beginPath();
        for (let k = 0; k < 4; k += 1) {
          const a = (Math.PI / 2) * k;
          ctx.lineTo(px + Math.cos(a) * size * 1.5, py + Math.sin(a) * size * 1.5);
          ctx.lineTo(px + Math.cos(a + Math.PI / 4) * size * 0.5, py + Math.sin(a + Math.PI / 4) * size * 0.5);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

function drawHarvestHalo(ctx, plot, time) {
  const pulse = 0.5 + 0.5 * Math.sin(time * 3.2);
  const cx = plot.cx;
  const cy = plot.cy - 62;
  const halo = ctx.createRadialGradient(cx, cy, 6, cx, cy, 64 + pulse * 10);
  halo.addColorStop(0, `rgba(255, 240, 160, ${0.5 + pulse * 0.25})`);
  halo.addColorStop(1, 'rgba(255, 240, 160, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 74, 0, Math.PI * 2);
  ctx.fill();

  // 一跳一跳的小星星提示可以收获
  const starY = cy - 56 - pulse * 6;
  ctx.save();
  ctx.translate(cx, starY);
  ctx.rotate(pulse * 0.4);
  ctx.fillStyle = '#fff3b0';
  ctx.strokeStyle = '#f5a524';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const r = i % 2 === 0 ? 9 : 4;
    const a = (Math.PI / 4) * i - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * 绘制整个花园。view: { time, hoverPlot, pressPlot, fx }
 */
export function drawGarden(ctx, state, view = {}) {
  const { width, height } = GARDEN_DESIGN;
  const time = view.time ?? 0;
  const hoverPlot = view.hoverPlot ?? -1;
  const pressPlot = view.pressPlot ?? -1;
  const fx = view.fx ?? [];

  ctx.clearRect(0, 0, width, height);
  if (view.world?.draw(ctx, state, time, hoverPlot, pressPlot)) {
    drawFx(ctx, fx, time);
    return;
  }
  drawSky(ctx, time);
  drawHills(ctx);

  // 栅栏后的两棵树
  drawTree(ctx, 70, 344, 0.95, time);
  drawTree(ctx, 898, 346, 1.08, time);

  drawGrass(ctx, time);
  drawFence(ctx);

  // 花圃与花
  PLOT_LAYOUT.forEach((plot) => {
    if (plot.index >= PLOT_COUNT) return;
    const entry = state?.plots?.[plot.index] ?? null;
    const isHover = hoverPlot === plot.index;
    const isPress = pressPlot === plot.index;

    if (isHover || isPress) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(plot.cx, plot.cy, plot.rx + 9, plot.ry + 9, 0, 0, Math.PI * 2);
      ctx.fillStyle = isPress ? 'rgba(255, 255, 255, 0.3)' : 'rgba(255, 255, 255, 0.18)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.restore();
    }

    drawPlotBase(ctx, plot, !entry);
    if (!entry) return;

    const flower = getFlower(entry.flowerId);
    if (!flower) return;
    const bloomed = entry.stage >= flower.stages;

    if (bloomed) drawHarvestHalo(ctx, plot, time);
    drawFlower(ctx, flower, entry.stage, plot.cx, plot.cy + 4, 0.92, time, plot.index * 1.7);
    drawProgressPips(ctx, plot, flower, entry.stage);
  });

  // 蝴蝶
  const butterflies = [
    { color: '#ff9ec4', baseX: 190, baseY: 214, speed: 0.42 },
    { color: '#ffd166', baseX: 500, baseY: 172, speed: 0.36 },
    { color: '#a5c8ff', baseX: 770, baseY: 232, speed: 0.48 }
  ];
  butterflies.forEach((b, index) => {
    const x = b.baseX + Math.sin(time * b.speed + index * 1.9) * 92 + Math.sin(time * 0.9 + index) * 18;
    const y = b.baseY + Math.sin(time * 0.8 + index * 2.1) * 34 + Math.cos(time * 1.6 + index) * 8;
    drawButterfly(ctx, x, y, 1.05, b.color, time, index);
  });

  drawFx(ctx, fx, time);
}

/**
 * 在缩略画布上画一朵盛开的花（种子选择、图鉴用）。
 */
export function renderFlowerThumb(canvas, flower, options = {}) {
  if (!canvas || !flower) return;
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  const cssWidth = options.width ?? 92;
  const cssHeight = options.height ?? 96;
  const pixelWidth = Math.round(cssWidth * dpr);
  const pixelHeight = Math.round(cssHeight * dpr);
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssWidth, cssHeight);

  // 底部小土堆
  ellipse(ctx, cssWidth / 2, cssHeight - 8, 26, 6.5, 0, 'rgba(200, 143, 95, 0.45)');
  const scale = Math.min(cssWidth, cssHeight) / 128;
  const drawn = drawFlower(ctx, flower, flower.stages, cssWidth / 2, cssHeight - 8, scale, options.time ?? 0, 0.6);
  if (!drawn) {
    onStageImageReady(flower, flower.stages, () => renderFlowerThumb(canvas, flower, options));
  }
}
