/**
 * 花朵各阶段贴图加载与绘制（透明 PNG，路径来自 SQLite flowers 表）。
 */
import { getFlower, getStageImagePath } from './flowers.js';

const cache = new Map(); // path -> HTMLImageElement

function isLoaded(img) {
  return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
}

function requestImage(src) {
  if (!src || typeof Image === 'undefined') return null;
  let img = cache.get(src);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = src;
    cache.set(src, img);
  }
  return isLoaded(img) ? img : null;
}

export function getStageImage(flower, stage) {
  return requestImage(getStageImagePath(flower, stage));
}

/**
 * 当某阶段的贴图就绪时回调（已就绪则立即执行）；用于重绘只画一次的缩略图。
 */
export function onStageImageReady(flower, stage, callback) {
  const src = getStageImagePath(flower, stage);
  if (!src || typeof Image === 'undefined') return;
  let img = cache.get(src);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.addEventListener('load', () => callback(img), { once: true });
    img.src = src;
    cache.set(src, img);
  } else if (isLoaded(img)) {
    callback(img);
  } else {
    img.addEventListener('load', () => callback(img), { once: true });
  }
}

/**
 * 在 (cx, baseY) 处绘制一株花，height 为贴图高度，宽度按原图比例自适应。
 * 返回是否实际绘制（贴图未就绪时返回 false）。
 */
export function drawStageImage(ctx, flower, stage, cx, baseY, height, options = {}) {
  const img = getStageImage(flower, stage);
  if (!img || !ctx) return false;
  const width = (height * img.naturalWidth) / img.naturalHeight;
  ctx.save();
  if (options.alpha !== undefined) ctx.globalAlpha = options.alpha;
  ctx.drawImage(img, cx - width / 2, baseY - height, width, height);
  ctx.restore();
  return true;
}

// 只等待当前花床实际显示的阶段，后续成长图片按需加载。
export async function preloadFlowerImages(plots) {
  await Promise.all(plots.filter(Boolean).map(async ({ flowerId, stage }) => {
    const src = getStageImagePath(getFlower(flowerId), stage);
    if (!src) return;
    requestImage(src);
    await cache.get(src).decode();
  }));
}
