/**
 * 魔法甜品屋的 Canvas 绘制：6 款程序化甜品、顾客小动物半身像。
 */
import { getDessert } from './menu.js';
import { drawCritter } from '../../core/critters.js';

function ellipse(ctx, x, y, rx, ry, fill, rotation = 0, stroke = null, lineWidth = 2) {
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

function circle(ctx, x, y, r, fill, stroke = null, lineWidth = 2) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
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

function roundRect(ctx, x, y, width, height, radius, fill, stroke = null, lineWidth = 2) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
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

function drawPlate(ctx) {
  ellipse(ctx, 0, 32, 38, 10, '#ffffff', 0, '#e7dcf2', 2.2);
  ellipse(ctx, 0, 33, 27, 6, '#f6f0fb');
}

function drawCake(ctx) {
  drawPlate(ctx);
  // 奶油蛋糕胚（三角切片）
  ctx.beginPath();
  ctx.moveTo(-30, 26);
  ctx.lineTo(30, 26);
  ctx.lineTo(5, -5);
  ctx.quadraticCurveTo(0, -10, -5, -5);
  ctx.closePath();
  ctx.fillStyle = '#fff4e2';
  ctx.fill();
  ctx.strokeStyle = '#efc88f';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  // 夹心层
  roundRect(ctx, -25, 6, 50, 6, 3, '#ff9ec4');
  roundRect(ctx, -28, 16, 56, 6, 3, '#ffb6d3');
  // 顶层奶油与粉色糖霜
  ctx.beginPath();
  ctx.moveTo(-7, 0);
  ctx.quadraticCurveTo(0, -9, 7, 0);
  ctx.quadraticCurveTo(0, -3, -7, 0);
  ctx.closePath();
  ctx.fillStyle = '#ffd1e4';
  ctx.fill();
  // 顶部草莓
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.quadraticCurveTo(11, -22, 9, -12);
  ctx.quadraticCurveTo(5, -6, 0, -5);
  ctx.quadraticCurveTo(-5, -6, -9, -12);
  ctx.quadraticCurveTo(-11, -22, 0, -22);
  ctx.closePath();
  ctx.fillStyle = '#ff5c7a';
  ctx.fill();
  ctx.strokeStyle = '#e23e5e';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  circle(ctx, -3, -16, 1.2, '#ffe3ea');
  circle(ctx, 3, -14, 1.2, '#ffe3ea');
  // 草莓叶
  for (const angle of [-0.6, 0, 0.6]) {
    ctx.save();
    ctx.translate(0, -22);
    ctx.rotate(angle);
    ellipse(ctx, 0, -3, 2.4, 5, '#3fbf6a');
    ctx.restore();
  }
}

function drawCupcake(ctx) {
  drawPlate(ctx);
  // 纸杯
  ctx.beginPath();
  ctx.moveTo(-19, 27);
  ctx.lineTo(19, 27);
  ctx.lineTo(25, 3);
  ctx.lineTo(-25, 3);
  ctx.closePath();
  ctx.fillStyle = '#ff9ec4';
  ctx.fill();
  ctx.strokeStyle = '#f07aa8';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2.4;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * 8, 6);
    ctx.lineTo(i * 7, 25);
    ctx.stroke();
  }
  // 巧克力奶油
  ellipse(ctx, 0, -4, 27, 12, '#8a5a3a', 0, '#6f462b', 2);
  ellipse(ctx, 0, -14, 21, 11, '#9d6a45', 0, '#7d5233', 2);
  ellipse(ctx, 0, -24, 14, 9, '#b07a52', 0, '#8a5a3a', 2);
  ellipse(ctx, -5, -26, 5, 3, 'rgba(255, 255, 255, 0.28)');
  // 樱桃
  circle(ctx, 0, -35, 6, '#ff4d6d', '#d63252', 1.8);
  circle(ctx, -2, -37, 1.8, '#ffd9e0');
  ctx.strokeStyle = '#5a9c4a';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -41);
  ctx.quadraticCurveTo(3, -46, 7, -46);
  ctx.stroke();
}

function drawPudding(ctx) {
  drawPlate(ctx);
  // 布丁杯身
  ctx.beginPath();
  ctx.moveTo(-23, 27);
  ctx.quadraticCurveTo(-16, 27, -15, 20);
  ctx.lineTo(-18, -6);
  ctx.lineTo(18, -6);
  ctx.lineTo(15, 20);
  ctx.quadraticCurveTo(16, 27, 23, 27);
  ctx.quadraticCurveTo(0, 31, -23, 27);
  ctx.closePath();
  ctx.fillStyle = '#ffe7a3';
  ctx.fill();
  ctx.strokeStyle = '#e5bf62';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  // 焦糖顶
  ellipse(ctx, 0, -8, 18, 6.5, '#c98a4b', 0, '#a86a2f', 1.8);
  roundRect(ctx, -13, -8, 5.5, 13, 2.6, '#c98a4b');
  roundRect(ctx, -2, -7, 5.5, 17, 2.6, '#c98a4b');
  roundRect(ctx, 9, -7, 5, 10, 2.4, '#c98a4b');
  ellipse(ctx, -8, 10, 2.2, 7, 'rgba(255, 255, 255, 0.4)');
  // 奶油顶
  circle(ctx, 0, -20, 8, '#ffffff', '#e8e0f2', 1.6);
  circle(ctx, -8, -15, 6, '#ffffff', '#e8e0f2', 1.6);
  circle(ctx, 8, -15, 6, '#ffffff', '#e8e0f2', 1.6);
  circle(ctx, 0, -28, 4.6, '#ff5c7a', '#e23e5e', 1.5);
  circle(ctx, -1.4, -29.4, 1.4, '#ffe3ea');
}

function drawTart(ctx) {
  drawPlate(ctx);
  // 挞皮
  ellipse(ctx, 0, 14, 32, 16, '#e9b46c', 0, '#c98f48', 2.4);
  ellipse(ctx, 0, 10, 26, 12, '#ffe08a');
  // 芒果块
  const cubes = [
    [-13, 0, -0.25, 10],
    [1, -5, 0.15, 11],
    [14, 2, 0.3, 10],
    [-2, 8, -0.1, 9.5]
  ];
  for (const [x, y, rot, size] of cubes) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    roundRect(ctx, -size / 2, -size / 2, size, size, 2.6, '#ffb02e', '#e8901a', 1.6);
    roundRect(ctx, -size / 2 + 1.6, -size / 2 + 1.4, size * 0.42, 2.4, 1.2, 'rgba(255, 255, 255, 0.5)');
    ctx.restore();
  }
  // 薄荷叶
  ctx.save();
  ctx.translate(17, -12);
  ctx.rotate(-0.5);
  ellipse(ctx, 0, 0, 7.5, 3.4, '#3fbf6a', 0, '#2d9a52', 1.4);
  ctx.restore();
  circle(ctx, -18, -8, 2.2, '#ffffff');
  circle(ctx, -12, -10, 1.6, '#ffffff');
}

function drawCookie(ctx) {
  drawPlate(ctx);
  circle(ctx, 0, 2, 28, '#eccb92', '#cfa35e', 2.6);
  circle(ctx, 0, 2, 23, '#f1d5a2');
  // 抹茶巧克力豆
  const chips = [
    [-11, -5, 4],
    [7, -11, 3.6],
    [13, 3, 4],
    [-4, 9, 3.8],
    [-15, 10, 3.2],
    [4, 17, 3.4]
  ];
  for (const [x, y, r] of chips) {
    circle(ctx, x, y, r, '#3f9b5f', '#2c7d49', 1.4);
    circle(ctx, x - r * 0.3, y - r * 0.3, r * 0.3, 'rgba(255, 255, 255, 0.35)');
  }
  // 糖粉
  for (const [x, y] of [[-19, -2], [1, -2], [18, -8], [9, 10], [-9, 16]]) {
    circle(ctx, x, y, 1.3, 'rgba(255, 255, 255, 0.85)');
  }
}

function drawDonut(ctx) {
  drawPlate(ctx);
  circle(ctx, 0, 2, 28, '#e9b46c', '#c98f48', 2.6);
  // 蓝色糖霜
  ctx.beginPath();
  ctx.arc(0, -1, 25.5, 0, Math.PI * 2);
  ctx.fillStyle = '#8fb9ff';
  ctx.fill();
  // 糖霜滴落
  for (const [x, y, len] of [[-20, 12, 9], [-6, 22, 8], [10, 21, 10], [21, 9, 8]]) {
    roundRect(ctx, x - 3.6, y, 7.2, len, 3.6, '#8fb9ff');
  }
  ellipse(ctx, -9, -15, 9, 4.5, 'rgba(255, 255, 255, 0.35)', -0.5);
  // 甜甜圈洞
  circle(ctx, 0, 3, 9.5, '#fff7fb', '#e7dcf2', 2);
  // 蓝莓
  for (const [x, y, r] of [[-13, -10, 4.4], [6, -14, 4.6], [15, -2, 4.2], [-15, 2, 4], [3, 15, 4], [-8, 19, 3.6]]) {
    circle(ctx, x, y, r, '#5b6ee1', '#3f4fb8', 1.4);
    circle(ctx, x - r * 0.32, y - r * 0.32, r * 0.32, 'rgba(255, 255, 255, 0.55)');
  }
  // 彩针
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  const sprinkles = [
    [-17, -15, '#ff7eb3'],
    [0, -20, '#ffd166'],
    [20, -13, '#7ee0b8'],
    [-20, 7, '#ffd166'],
    [19, 12, '#ff7eb3'],
    [10, 8, '#ffffff']
  ];
  for (const [x, y, color] of sprinkles) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 4, y - 3);
    ctx.stroke();
  }
}

const DESSERT_DRAWERS = {
  cake: drawCake,
  cupcake: drawCupcake,
  pudding: drawPudding,
  tart: drawTart,
  cookie: drawCookie,
  donut: drawDonut
};

/**
 * 在 (x, y) 处画一款甜品，size 为占位边长（约等于甜品最宽处像素）。
 */
export function drawDessert(ctx, idOrKind, x, y, size = 100) {
  const dessert = getDessert(idOrKind);
  const kind = dessert ? dessert.kind : idOrKind;
  const draw = DESSERT_DRAWERS[kind] ?? drawCake;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  draw(ctx);
  ctx.restore();
}

/**
 * 画甜品缩略图到小画布（甜品柜按钮用）。
 */
export function renderDessertThumb(canvas, id, cssSize = 92) {
  if (!canvas) return;
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  const pixels = Math.round(cssSize * dpr);
  if (canvas.width !== pixels) canvas.width = pixels;
  if (canvas.height !== pixels) canvas.height = pixels;
  canvas.style.width = `${cssSize}px`;
  canvas.style.height = `${cssSize}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssSize, cssSize);
  drawDessert(ctx, id, cssSize / 2, cssSize / 2 + 2, cssSize * 0.94);
}

/**
 * 画顾客半身像到画布（固定 220×230 逻辑尺寸）。
 */
export function renderCustomer(canvas, kind, accent = '#ff8fb3') {
  if (!canvas) return;
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  const width = 220;
  const height = 230;
  const pixelWidth = Math.round(width * dpr);
  const pixelHeight = Math.round(height * dpr);
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  // 柔和背景圆
  const bg = ctx.createRadialGradient(110, 108, 20, 110, 112, 108);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(0.72, '#fff1f7');
  bg.addColorStop(1, '#ffe3f0');
  ctx.beginPath();
  ctx.arc(110, 112, 100, 0, Math.PI * 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 4;
  ctx.stroke();

  drawCritter(ctx, kind, 110, 108, 46, { accent });
}
