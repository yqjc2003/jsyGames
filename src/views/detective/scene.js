/**
 * 小小侦探社的 Canvas 绘制：嫌疑人半身像 + 招牌配饰（蝴蝶结 / 小礼帽 / 圆眼镜 / 围巾）。
 * 复用小动物绘制模块，不使用任何图片资源。
 */
import { drawCritter } from '../../core/critters.js';

const LOGICAL = 160;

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

function roundRect(ctx, x, y, w, h, r, fill, stroke = null, lineWidth = 2) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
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

/* ------------------------------------------------------------------ */
/* 配饰                                                                */
/* ------------------------------------------------------------------ */

function drawBow(ctx, cx, cy, s) {
  const bx = cx + s * 0.66;
  const by = cy - s * 0.72;
  const size = s * 0.42;
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(-0.28);
  // 两片蝴蝶结翅膀
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(side * size * 1.1, -size * 0.95, side * size * 1.35, size * 0.55, 0, size * 0.12);
    ctx.closePath();
    ctx.fillStyle = '#ff6f9c';
    ctx.fill();
    ctx.strokeStyle = '#d93f76';
    ctx.lineWidth = Math.max(1.6, s * 0.05);
    ctx.lineJoin = 'round';
    ctx.stroke();
    // 高光
    ctx.beginPath();
    ctx.moveTo(side * size * 0.3, -size * 0.28);
    ctx.quadraticCurveTo(side * size * 0.72, -size * 0.42, side * size * 0.86, -size * 0.1);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = Math.max(1.4, s * 0.045);
    ctx.stroke();
  }
  circle(ctx, 0, size * 0.04, size * 0.3, '#ffd0e0', '#d93f76', Math.max(1.6, s * 0.05));
  ctx.restore();
}

function drawHat(ctx, cx, cy, s, compact) {
  const scale = compact ? 0.72 : 0.92;
  const topY = compact ? cy - s * 1.02 : cy - s * 0.86;
  const halfW = s * 0.34 * scale;
  const crownH = s * 0.52 * scale;
  // 帽檐
  ellipse(ctx, cx, topY, halfW * 1.75, s * 0.14 * scale, '#5b6ee1', 0, '#3f4fb8', Math.max(1.8, s * 0.055));
  ellipse(ctx, cx, topY - s * 0.02, halfW * 1.4, s * 0.09 * scale, '#7183f2');
  // 帽筒
  roundRect(
    ctx,
    cx - halfW,
    topY - crownH,
    halfW * 2,
    crownH,
    s * 0.1,
    '#5b6ee1',
    '#3f4fb8',
    Math.max(1.8, s * 0.055)
  );
  // 帽带
  roundRect(ctx, cx - halfW, topY - s * 0.16 * scale, halfW * 2, s * 0.13 * scale, s * 0.03, '#ffd166');
  // 高光
  roundRect(
    ctx,
    cx - halfW * 0.62,
    topY - crownH + s * 0.07,
    halfW * 0.32,
    crownH * 0.55,
    s * 0.05,
    'rgba(255, 255, 255, 0.3)'
  );
}

function drawGlasses(ctx, cx, cy, s) {
  const lensR = s * 0.3;
  const eyeY = cy - s * 0.06;
  const spread = s * 0.4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const ex = cx + side * spread;
    circle(ctx, ex, eyeY, lensR, 'rgba(255, 255, 255, 0.28)', '#2c2742', Math.max(2, s * 0.07));
    // 镜片反光
    ctx.beginPath();
    ctx.arc(ex, eyeY, lensR * 0.66, Math.PI * 1.08, Math.PI * 1.42);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = Math.max(1.6, s * 0.05);
    ctx.stroke();
  }
  // 鼻梁
  ctx.beginPath();
  ctx.moveTo(cx - spread + lensR, eyeY);
  ctx.quadraticCurveTo(cx, eyeY - s * 0.08, cx + spread - lensR, eyeY);
  ctx.strokeStyle = '#2c2742';
  ctx.lineWidth = Math.max(2, s * 0.07);
  ctx.stroke();
  // 镜腿
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * (spread + lensR), eyeY - s * 0.02);
    ctx.lineTo(cx + side * (spread + lensR + s * 0.24), eyeY - s * 0.14);
    ctx.stroke();
  }
}

function drawScarf(ctx, cx, cy, s) {
  const left = cx - s * 0.96;
  const width = s * 1.92;
  const top = cy + s * 0.92;
  // 围巾主体
  roundRect(ctx, left, top, width, s * 0.42, s * 0.18, '#ff8f5a', '#e06a38', Math.max(1.8, s * 0.055));
  // 条纹
  ctx.strokeStyle = 'rgba(255, 241, 227, 0.85)';
  ctx.lineWidth = s * 0.075;
  for (const offset of [-0.52, -0.2, 0.12, 0.44]) {
    ctx.beginPath();
    ctx.moveTo(cx + offset * s, top + s * 0.05);
    ctx.lineTo(cx + offset * s, top + s * 0.37);
    ctx.stroke();
  }
  // 垂下来的一角
  roundRect(ctx, cx + s * 0.24, top + s * 0.2, s * 0.42, s * 0.7, s * 0.14, '#ff8f5a', '#e06a38', Math.max(1.8, s * 0.055));
  ctx.strokeStyle = 'rgba(255, 241, 227, 0.85)';
  ctx.lineWidth = s * 0.07;
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.3, top + s * 0.62);
  ctx.lineTo(cx + s * 0.6, top + s * 0.62);
  ctx.stroke();
  // 流苏
  ctx.strokeStyle = '#e06a38';
  ctx.lineWidth = Math.max(1.4, s * 0.045);
  for (const offset of [0.3, 0.42, 0.54]) {
    ctx.beginPath();
    ctx.moveTo(cx + offset * s, top + s * 0.88);
    ctx.lineTo(cx + offset * s, top + s * 1.0);
    ctx.stroke();
  }
}

function drawAccessory(ctx, accessory, cx, cy, s, kind) {
  if (accessory === 'bow') drawBow(ctx, cx, cy, s);
  else if (accessory === 'hat') drawHat(ctx, cx, cy, s, kind === 'bunny');
  else if (accessory === 'glasses') drawGlasses(ctx, cx, cy, s);
  else if (accessory === 'scarf') drawScarf(ctx, cx, cy, s);
}

/* ------------------------------------------------------------------ */
/* 对外接口                                                            */
/* ------------------------------------------------------------------ */

/**
 * 把嫌疑人半身像画到画布上（正方形，options.size 为 CSS 像素边长）。
 */
export function renderSuspectPortrait(canvas, suspect, options = {}) {
  if (!canvas || !suspect) return;
  const size = options.size ?? 132;
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  const pixelSize = Math.round(size * dpr);
  if (canvas.width !== pixelSize) canvas.width = pixelSize;
  if (canvas.height !== pixelSize) canvas.height = pixelSize;
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);

  const scale = size / LOGICAL;
  ctx.save();
  ctx.scale(scale, scale);

  const accent = suspect.accent || '#ffb3cf';
  const cx = 80;
  const cy = 84;

  // 背景圆
  const bg = ctx.createRadialGradient(cx - 16, cy - 22, 10, cx, cy + 4, 78);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(0.68, '#f7f4ff');
  bg.addColorStop(1, tint(accent, 0.82));
  circle(ctx, cx, cy + 2, 72, bg);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.stroke();
  circle(ctx, cx, cy + 2, 72, null, 'rgba(108, 92, 231, 0.12)', 2);

  // 小动物本尊：脖子处给围巾配饰让位，统一用柔和的配色
  const headCy = 88;
  const s = 32;
  drawCritter(ctx, suspect.kind, cx, headCy, s, {
    accent: suspect.accessory === 'scarf' ? '#f0e6ff' : accent
  });

  // 招牌配饰
  drawAccessory(ctx, suspect.accessory, cx, headCy, s, suspect.kind);

  ctx.restore();
}

function tint(hex, alpha) {
  const value = String(hex).replace('#', '');
  if (value.length !== 6) return `rgba(255, 179, 207, ${alpha})`;
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
