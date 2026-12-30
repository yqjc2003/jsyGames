import { drawStageImage, onStageImageReady } from './flower-images.js';
import { PLOT_COUNT } from './logic.js';

export const GARDEN_DESIGN = Object.freeze({ width: 960, height: 600 });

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

function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawFlower(ctx, flower, stage, cx, baseY, scale = 1) {
  if (!flower) return false;
  const progress = stage === 0 ? 0.14 : Math.min(1, stage / flower.stages);
  return drawStageImage(ctx, flower, stage, cx, baseY, (28 + 72 * progress) * scale);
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

export function drawGarden(ctx, state, { world, time, hoverPlot, pressPlot, fx }) {
  ctx.clearRect(0, 0, GARDEN_DESIGN.width, GARDEN_DESIGN.height);
  world.draw(ctx, state, hoverPlot, pressPlot);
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

  const scale = Math.min(cssWidth, cssHeight) / 128;
  const drawn = drawFlower(ctx, flower, flower.stages, cssWidth / 2, cssHeight - 8, scale);
  if (!drawn) {
    onStageImageReady(flower, flower.stages, () => renderFlowerThumb(canvas, flower, options));
  }
}
