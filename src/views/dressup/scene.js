/**
 * 梦幻换装屋的 Canvas 绘制：
 * - 程序化小仙女娃娃：背景 → 后发 → 腿/鞋 → 手臂 → 裙子 → 脸 → 前发 → 配饰
 * - 走秀动画：从左侧走上舞台 + 定点摆 pose + 彩带星星
 * - 单品缩略图（衣柜格子）
 * 逻辑画布 480 × 640，不使用任何图片资源。
 */
import { getItem } from './items.js';

export const DOLL_DESIGN = { width: 480, height: 640 };
export const WALK_DURATION = 1.8;
export const POSE_DURATION = 1.5;
export const RUNWAY_DURATION = WALK_DURATION + POSE_DURATION;

const SKIN = '#ffe3d2';
const SKIN_LINE = '#e9b8a2';
const INK = '#3d2f4f';

/* ------------------------------------------------------------------ */
/* 基础画笔                                                            */
/* ------------------------------------------------------------------ */

function rr(ctx, x, y, w, h, r, fill, stroke = null, lw = 2.5) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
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
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function ell(ctx, x, y, rx, ry, fill, rot = 0, stroke = null, lw = 2.5) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function cir(ctx, x, y, r, fill, stroke = null, lw = 2.5) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function tri(ctx, pts, fill, stroke = null, lw = 2.5) {
  ctx.beginPath();
  pts.forEach(([px, py], index) => {
    if (index === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function starPath(ctx, cx, cy, r, points = 5, rotation = -Math.PI / 2) {
  const inner = r * 0.46;
  ctx.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? r : inner;
    const angle = rotation + (i * Math.PI) / points;
    const px = cx + Math.cos(angle) * radius;
    const py = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function star(ctx, cx, cy, r, fill, rotation = -Math.PI / 2, stroke = null, lw = 1.6) {
  starPath(ctx, cx, cy, r, 5, rotation);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function line(ctx, x1, y1, x2, y2, color, lw, cap = 'round') {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = cap;
  ctx.stroke();
}

function curve(ctx, x1, y1, cx1, cy1, cx2, cy2, x2, y2, color, lw) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.stroke();
}

/* ------------------------------------------------------------------ */
/* 背景                                                                */
/* ------------------------------------------------------------------ */

function drawCloud(ctx, x, y, s, alpha = 0.9) {
  ctx.save();
  ctx.globalAlpha = alpha;
  cir(ctx, x, y, 20 * s, '#ffffff');
  cir(ctx, x + 22 * s, y + 6 * s, 15 * s, '#ffffff');
  cir(ctx, x - 22 * s, y + 7 * s, 13 * s, '#ffffff');
  rr(ctx, x - 34 * s, y + 4 * s, 70 * s, 18 * s, 9 * s, '#ffffff');
  ctx.restore();
}

function drawDaisy(ctx, x, y, r, petal = '#ffffff', center = '#ffd166') {
  for (let i = 0; i < 6; i += 1) {
    const angle = (i * Math.PI) / 3;
    cir(ctx, x + Math.cos(angle) * r * 0.62, y + Math.sin(angle) * r * 0.62, r * 0.42, petal);
  }
  cir(ctx, x, y, r * 0.38, center);
}

function drawPine(ctx, x, y, s, color = '#4fae7a', snow = false) {
  tri(ctx, [[x, y - 96 * s], [x + 34 * s, y - 34 * s], [x - 34 * s, y - 34 * s]], color);
  tri(ctx, [[x, y - 62 * s], [x + 44 * s, y + 4 * s], [x - 44 * s, y + 4 * s]], color);
  rr(ctx, x - 7 * s, y, 14 * s, 20 * s, 3, '#8a5a3c');
  if (snow) {
    cir(ctx, x, y - 94 * s, 7 * s, '#ffffff');
    ell(ctx, x, y - 62 * s, 26 * s, 6 * s, '#ffffff');
  }
}

function drawFloor(ctx, pal, W, H) {
  // 舞台地毯
  rr(ctx, 60, 566, W - 120, 54, 26, pal.floor || '#ffe2c4');
  ell(ctx, W / 2, 584, 150, 20, 'rgba(255,255,255,0.35)');
}

const BACKGROUND_DRAWERS = {
  'bg-garden'(ctx, pal, time, W, H) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, pal.top);
    sky.addColorStop(0.62, pal.bottom);
    sky.addColorStop(1, '#fff6ef');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // 太阳
    cir(ctx, 78, 92, 34, 'rgba(255, 224, 130, 0.45)');
    cir(ctx, 78, 92, 22, '#ffe082');

    // 云
    const drift = (time * 8) % (W + 160);
    drawCloud(ctx, ((drift + 90) % (W + 160)) - 60, 96, 1, 0.85);
    drawCloud(ctx, ((drift + 360) % (W + 160)) - 60, 150, 0.75, 0.75);

    // 远山与草地
    ell(ctx, 120, 520, 220, 90, pal.hill);
    ell(ctx, 380, 528, 220, 100, pal.hill2);
    ctx.fillStyle = pal.hill;
    ctx.fillRect(0, 540, W, 100);

    // 小树与花丛
    drawPine(ctx, 52, 540, 0.8, '#63c08a');
    drawPine(ctx, 428, 546, 0.72, '#63c08a');
    for (const [fx, fy, color] of [
      [92, 566, '#ff9ec4'],
      [140, 588, '#ffd166'],
      [390, 572, '#b7a6ff'],
      [432, 592, '#ffb3cf'],
      [118, 546, '#ffffff']
    ]) {
      drawDaisy(ctx, fx, fy, 9, color, '#ffe082');
    }
    drawFloor(ctx, pal, W, H);
  },

  'bg-studio'(ctx, pal, time, W, H) {
    const wall = ctx.createLinearGradient(0, 0, 0, H);
    wall.addColorStop(0, pal.top);
    wall.addColorStop(0.7, pal.bottom);
    wall.addColorStop(1, '#fff6f9');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, W, H);

    // 墙面软包条纹
    ctx.save();
    ctx.globalAlpha = 0.35;
    for (let x = 40; x < W; x += 56) {
      rr(ctx, x, 40, 24, 340, 12, '#ffffff');
    }
    ctx.restore();

    // 左右窗帘
    for (const [x, dir] of [
      [0, 1],
      [W, -1]
    ]) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + dir * 92, 0);
      ctx.quadraticCurveTo(x + dir * 58, 240, x + dir * 96, 500);
      ctx.lineTo(x + dir * 70, 520);
      ctx.quadraticCurveTo(x + dir * 40, 260, x, 520);
      ctx.closePath();
      ctx.fillStyle = pal.hill;
      ctx.fill();
      ctx.strokeStyle = pal.hill2;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x + dir * 20, 0);
      ctx.quadraticCurveTo(x + dir * 30, 260, x + dir * 22, 510);
      ctx.stroke();
    }

    // 圆镜
    cir(ctx, W / 2, 190, 128, 'rgba(255,255,255,0.65)', '#ffffff', 8);
    cir(ctx, W / 2, 190, 112, 'rgba(255, 240, 248, 0.55)', '#ffd3e4', 4);
    ctx.save();
    ctx.globalAlpha = 0.6;
    line(ctx, W / 2 - 62, 150, W / 2 - 30, 110, '#ffffff', 8);
    line(ctx, W / 2 - 40, 172, W / 2 + 4, 118, '#ffffff', 5);
    ctx.restore();

    // 地板
    ctx.fillStyle = pal.floor;
    ctx.fillRect(0, 520, W, 120);
    ctx.strokeStyle = 'rgba(210, 150, 110, 0.35)';
    ctx.lineWidth = 3;
    for (let y = 548; y < 640; y += 26) line(ctx, 0, y, W, y, 'rgba(210, 150, 110, 0.3)', 3);
    drawFloor(ctx, pal, W, H);
  },

  'bg-night'(ctx, pal, time, W, H) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, pal.top);
    sky.addColorStop(0.6, pal.bottom);
    sky.addColorStop(1, '#241f52');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // 星星
    for (let i = 0; i < 34; i += 1) {
      const sx = (i * 137.5) % W;
      const sy = 24 + ((i * 79.3) % 300);
      const twinkle = 0.55 + 0.45 * Math.sin(time * 2 + i * 1.7);
      ctx.globalAlpha = twinkle;
      cir(ctx, sx, sy, i % 4 === 0 ? 3 : 2, i % 3 === 0 ? '#ffe9a8' : '#ffffff');
    }
    ctx.globalAlpha = 1;

    // 月亮
    cir(ctx, 394, 92, 46, 'rgba(255, 244, 190, 0.18)');
    cir(ctx, 394, 92, 30, '#fff2b8');
    cir(ctx, 408, 84, 24, pal.top);
    star(ctx, 76, 110, 12, '#ffe9a8');
    star(ctx, 300, 60, 8, '#ffe9a8');
    star(ctx, 140, 190, 6, '#ffffff');

    // 远处的塔楼剪影
    rr(ctx, 30, 470, 70, 140, 6, 'rgba(20, 18, 56, 0.55)');
    tri(ctx, [[65, 420], [102, 470], [28, 470]], 'rgba(20, 18, 56, 0.55)');
    rr(ctx, 388, 486, 62, 120, 6, 'rgba(20, 18, 56, 0.55)');
    tri(ctx, [[419, 444], [452, 486], [386, 486]], 'rgba(20, 18, 56, 0.55)');

    // 舞台地板
    ctx.fillStyle = pal.floor;
    ctx.fillRect(0, 540, W, 100);
    const glow = ctx.createRadialGradient(W / 2, 596, 10, W / 2, 596, 190);
    glow.addColorStop(0, 'rgba(255, 226, 150, 0.35)');
    glow.addColorStop(1, 'rgba(255, 226, 150, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 540, W, 100);
    drawFloor(ctx, { floor: '#3d3580' }, W, H);
  },

  'bg-snow'(ctx, pal, time, W, H) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, pal.top);
    sky.addColorStop(0.6, '#f4faff');
    sky.addColorStop(1, '#ffffff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // 雪山
    tri(ctx, [[120, 420], [250, 200], [380, 420]], '#eaf4ff', '#cfe3f7', 4);
    tri(ctx, [[250, 200], [290, 262], [210, 262]], '#ffffff');
    tri(ctx, [[-40, 440], [90, 250], [220, 440]], '#e3f0ff', '#cfe3f7', 4);
    tri(ctx, [[90, 250], [122, 300], [58, 300]], '#ffffff');
    tri(ctx, [[280, 450], [410, 280], [540, 450]], '#e3f0ff', '#cfe3f7', 4);

    // 雪地
    ell(ctx, 120, 548, 240, 80, pal.hill);
    ell(ctx, 390, 552, 240, 90, pal.hill2);
    ctx.fillStyle = pal.hill;
    ctx.fillRect(0, 552, W, 90);
    drawPine(ctx, 48, 556, 0.72, '#4f9a7e', true);
    drawPine(ctx, 432, 562, 0.66, '#4f9a7e', true);

    // 飘雪
    for (let i = 0; i < 26; i += 1) {
      const sx = (i * 97.3 + time * (12 + (i % 4) * 6)) % W;
      const sy = (i * 53.7 + time * (26 + (i % 3) * 10)) % H;
      ctx.globalAlpha = 0.75 + 0.25 * Math.sin(time * 2 + i);
      cir(ctx, sx, sy, 2.5 + (i % 3), '#ffffff');
    }
    ctx.globalAlpha = 1;
    drawFloor(ctx, { floor: '#f3f9ff' }, W, H);
  },

  'bg-rainbow'(ctx, pal, time, W, H) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, pal.top);
    sky.addColorStop(0.6, pal.bottom);
    sky.addColorStop(1, '#f4ffe9');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // 彩虹
    const colors = ['#ff8fa3', '#ffbe7b', '#ffe680', '#9be89b', '#8fd3ff', '#b7a6ff'];
    colors.forEach((color, index) => {
      ctx.beginPath();
      ctx.arc(W / 2, 470, 200 - index * 12, Math.PI, 0);
      ctx.strokeStyle = color;
      ctx.lineWidth = 11;
      ctx.globalAlpha = 0.75;
      ctx.stroke();
    });
    ctx.globalAlpha = 1;

    const drift = (time * 10) % (W + 180);
    drawCloud(ctx, ((drift + 40) % (W + 180)) - 70, 120, 0.9, 0.9);
    drawCloud(ctx, ((drift + 320) % (W + 180)) - 70, 210, 0.7, 0.8);

    // 草地
    ell(ctx, 110, 540, 220, 84, pal.hill);
    ell(ctx, 380, 548, 220, 92, pal.hill2);
    ctx.fillStyle = pal.hill;
    ctx.fillRect(0, 556, W, 90);
    for (const [fx, fy, color] of [
      [70, 574, '#ffffff'],
      [418, 580, '#ffd166'],
      [100, 596, '#ff9ec4'],
      [396, 556, '#ffffff']
    ]) {
      drawDaisy(ctx, fx, fy, 8, color, '#ffe082');
    }
    drawFloor(ctx, { floor: '#e9fbd8' }, W, H);
  }
};

function drawBackground(ctx, bgId, time) {
  const item = getItem(bgId);
  const drawer = BACKGROUND_DRAWERS[item?.id] ?? BACKGROUND_DRAWERS['bg-garden'];
  const { width: W, height: H } = DOLL_DESIGN;
  ctx.save();
  drawer(ctx, item?.palette ?? {}, time, W, H);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 头发（后层 / 前层）                                                 */
/* ------------------------------------------------------------------ */

const HEAD = { cx: 240, cy: 196, rx: 72, ry: 68 };

function hairCap(ctx, hair, offsetY = 0) {
  const { cx, cy } = HEAD;
  ctx.beginPath();
  ctx.moveTo(cx - 76, cy + 6 + offsetY);
  ctx.quadraticCurveTo(cx - 82, cy - 62 + offsetY, cx, cy - 74 + offsetY);
  ctx.quadraticCurveTo(cx + 82, cy - 62 + offsetY, cx + 76, cy + 6 + offsetY);
  ctx.quadraticCurveTo(cx + 66, cy - 24 + offsetY, cx + 36, cy - 14 + offsetY);
  ctx.quadraticCurveTo(cx + 10, cy + 6 + offsetY, cx - 4, cy - 16 + offsetY);
  ctx.quadraticCurveTo(cx - 26, cy + 4 + offsetY, cx - 46, cy - 14 + offsetY);
  ctx.quadraticCurveTo(cx - 68, cy - 22 + offsetY, cx - 76, cy + 6 + offsetY);
  ctx.closePath();
  ctx.fillStyle = hair.color;
  ctx.fill();
  ctx.strokeStyle = hair.shade;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // 高光
  curve(
    ctx,
    cx - 44,
    cy - 52 + offsetY,
    cx - 20,
    cy - 66 + offsetY,
    cx + 16,
    cy - 66 + offsetY,
    cx + 40,
    cy - 54 + offsetY,
    hair.shine,
    6
  );
}

function sideLock(ctx, side, hair, top, length, width = 22) {
  const x = HEAD.cx + side * 76 - width / 2;
  rr(ctx, x, top, width, length, width / 2, hair.color, hair.shade, 2.5);
}

function drawHairBack(ctx, hairId) {
  const hair = hairPalette(hairId);
  const { cx, cy } = HEAD;

  switch (hairId) {
    case 'hair-bun':
      cir(ctx, cx, cy - 8, 58, hair.color, hair.shade, 2.5);
      break;

    case 'hair-twin': {
      // 后脑勺
      rr(ctx, cx - 78, cy - 50, 156, 150, 62, hair.color, hair.shade, 2.5);
      for (const side of [-1, 1]) {
        ell(ctx, cx + side * 104, cy + 62, 25, 66, hair.color, side * 0.28, hair.shade, 2.5);
        ell(ctx, cx + side * 112, cy + 134, 22, 54, hair.color, side * 0.12, hair.shade, 2.5);
        cir(ctx, cx + side * 86, cy + 12, 15, hair.tie, hair.shade, 2.5);
      }
      break;
    }

    case 'hair-curl': {
      rr(ctx, cx - 80, cy - 48, 160, 190, 60, hair.color, hair.shade, 2.5);
      for (const side of [-1, 1]) {
        cir(ctx, cx + side * 74, cy + 30, 40, hair.color, hair.shade, 2.5);
        cir(ctx, cx + side * 90, cy + 84, 38, hair.color, hair.shade, 2.5);
        cir(ctx, cx + side * 80, cy + 136, 34, hair.color, hair.shade, 2.5);
        cir(ctx, cx + side * 92, cy + 180, 28, hair.color, hair.shade, 2.5);
        cir(ctx, cx + side * 76, cy + 210, 22, hair.color, hair.shade, 2.5);
      }
      break;
    }

    case 'hair-pony': {
      rr(ctx, cx - 76, cy - 50, 152, 140, 58, hair.color, hair.shade, 2.5);
      ell(ctx, cx + 92, cy + 34, 30, 86, hair.color, -0.32, hair.shade, 2.5);
      ell(ctx, cx + 128, cy + 108, 22, 62, hair.color, -0.12, hair.shade, 2.5);
      cir(ctx, cx + 56, cy - 58, 16, hair.tie, hair.shade, 2.5);
      ell(ctx, cx + 52, cy + 74, 13, 9, 'rgba(255,255,255,0.35)', -0.32);
      break;
    }

    case 'hair-braid': {
      rr(ctx, cx - 76, cy - 50, 152, 132, 56, hair.color, hair.shade, 2.5);
      for (const side of [-1, 1]) {
        const steps = [
          [82, 26],
          [92, 62],
          [84, 96],
          [94, 130],
          [86, 162]
        ];
        steps.forEach(([dx, dy], index) => {
          ell(
            ctx,
            cx + side * dx,
            cy + dy,
            18,
            24,
            index % 2 === 0 ? hair.color : hair.mix,
            side * 0.35 * (index % 2 === 0 ? 1 : -1),
            hair.shade,
            2.5
          );
        });
        cir(ctx, cx + side * 88, cy + 190, 11, hair.tie, hair.shade, 2.5);
        ell(ctx, cx + side * 88, cy + 212, 12, 22, hair.color, side * 0.12, hair.shade, 2.5);
      }
      break;
    }

    case 'hair-long':
    default: {
      // 及腰长发
      rr(ctx, cx - 86, cy - 70, 172, 340, 78, hair.color, hair.shade, 2.5);
      ell(ctx, cx, cy + 240, 86, 34, hair.color, 0, hair.shade, 2.5);
      // 发丝高光
      curve(ctx, cx - 62, cy + 60, cx - 70, cy + 140, cx - 64, cy + 200, cx - 56, cy + 244, hair.shine, 6);
      curve(ctx, cx + 58, cy + 70, cx + 66, cy + 140, cx + 60, cy + 196, cx + 52, cy + 236, hair.shine, 5);
      break;
    }
  }
}

function drawHairFront(ctx, hairId) {
  const hair = hairPalette(hairId);
  const { cx, cy } = HEAD;

  switch (hairId) {
    case 'hair-bun': {
      hairCap(ctx, hair);
      cir(ctx, cx, cy - 98, 32, hair.color, hair.shade, 2.8);
      ell(ctx, cx, cy - 70, 27, 11, hair.tie, 0, hair.shade, 2.5);
      curve(ctx, cx - 14, cy - 110, cx - 2, cy - 114, cx + 10, cy - 110, cx + 16, cy - 102, hair.shine, 5);
      sideLock(ctx, -1, hair, cy - 12, 58, 16);
      sideLock(ctx, 1, hair, cy - 12, 58, 16);
      break;
    }

    case 'hair-twin': {
      hairCap(ctx, hair);
      sideLock(ctx, -1, hair, cy - 8, 86, 18);
      sideLock(ctx, 1, hair, cy - 8, 86, 18);
      for (const side of [-1, 1]) {
        cir(ctx, cx + side * 80, cy + 4, 13, hair.tie, hair.shade, 2.2);
      }
      break;
    }

    case 'hair-curl': {
      hairCap(ctx, hair);
      // 卷卷刘海
      cir(ctx, cx - 46, cy - 22, 25, hair.color, hair.shade, 2.5);
      cir(ctx, cx - 16, cy - 12, 23, hair.color, hair.shade, 2.5);
      cir(ctx, cx + 16, cy - 12, 23, hair.color, hair.shade, 2.5);
      cir(ctx, cx + 46, cy - 22, 25, hair.color, hair.shade, 2.5);
      for (const side of [-1, 1]) {
        cir(ctx, cx + side * 72, cy + 12, 23, hair.color, hair.shade, 2.5);
      }
      curve(ctx, cx - 30, cy - 46, cx - 8, cy - 56, cx + 14, cy - 56, cx + 34, cy - 46, hair.shine, 5);
      break;
    }

    case 'hair-pony': {
      hairCap(ctx, hair);
      sideLock(ctx, -1, hair, cy - 10, 56, 15);
      // 斜刘海
      ctx.beginPath();
      ctx.moveTo(cx - 66, cy - 28);
      ctx.quadraticCurveTo(cx - 10, cy - 74, cx + 62, cy - 46);
      ctx.quadraticCurveTo(cx + 26, cy - 22, cx - 10, cy - 18);
      ctx.quadraticCurveTo(cx - 44, cy - 14, cx - 66, cy - 28);
      ctx.closePath();
      ctx.fillStyle = hair.color;
      ctx.fill();
      ctx.strokeStyle = hair.shade;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      break;
    }

    case 'hair-braid': {
      hairCap(ctx, hair);
      sideLock(ctx, -1, hair, cy - 12, 48, 15);
      sideLock(ctx, 1, hair, cy - 12, 48, 15);
      // 中分刘海两撇
      curve(ctx, cx, cy - 72, cx - 22, cy - 58, cx - 44, cy - 46, cx - 62, cy - 28, hair.shade, 5);
      curve(ctx, cx, cy - 72, cx + 22, cy - 58, cx + 44, cy - 46, cx + 62, cy - 28, hair.shade, 5);
      break;
    }

    case 'hair-long':
    default: {
      hairCap(ctx, hair);
      sideLock(ctx, -1, hair, cy - 6, 156, 22);
      sideLock(ctx, 1, hair, cy - 6, 156, 22);
      break;
    }
  }
}

const SHADE_MAP = {
  '#8a5a3c': '#6d442b',
  '#4a3a55': '#352a3f',
  '#ff8a5c': '#d96a40',
  '#d99a4e': '#b07632',
  '#6b4a9a': '#503578',
  '#6d4227': '#54311c'
};

function hairPalette(hairId) {
  const item = getItem(hairId);
  const palette = item?.palette ?? { color: '#8a5a3c', shine: '#b1764f', tie: '#ff8fb3' };
  return {
    color: palette.color,
    shine: palette.shine,
    tie: palette.tie,
    shade: SHADE_MAP[palette.color] ?? 'rgba(60, 40, 60, 0.55)',
    mix: lighten(palette.color, 0.18)
  };
}

function lighten(hex, amount) {
  const value = String(hex).replace('#', '');
  if (value.length !== 6) return hex;
  const num = parseInt(value, 16);
  const r = Math.min(255, Math.round(((num >> 16) & 255) + (255 - ((num >> 16) & 255)) * amount));
  const g = Math.min(255, Math.round(((num >> 8) & 255) + (255 - ((num >> 8) & 255)) * amount));
  const b = Math.min(255, Math.round((num & 255) + (255 - (num & 255)) * amount));
  return `rgb(${r}, ${g}, ${b})`;
}

/* ------------------------------------------------------------------ */
/* 腿、鞋、手臂                                                        */
/* ------------------------------------------------------------------ */

function drawLegs(ctx, cx, walkPhase) {
  const liftLeft = walkPhase >= 0 ? Math.max(0, Math.sin(walkPhase)) * 14 : 0;
  const liftRight = walkPhase >= 0 ? Math.max(0, Math.sin(walkPhase + Math.PI)) * 14 : 0;
  rr(ctx, cx - 42, 464 - liftLeft, 24, 112, 12, SKIN, SKIN_LINE, 2.5);
  rr(ctx, cx + 18, 464 - liftRight, 24, 112, 12, SKIN, SKIN_LINE, 2.5);
  return { liftLeft, liftRight };
}

function drawShoes(ctx, shoesId, cx, bottomY, walkPhase) {
  const shoe = getItem(shoesId);
  const pal = shoe?.palette ?? { color: '#ff8fb3', sole: '#e86a94', trim: '#ffffff' };
  const liftLeft = walkPhase >= 0 ? Math.max(0, Math.sin(walkPhase)) * 14 : 0;
  const liftRight = walkPhase >= 0 ? Math.max(0, Math.sin(walkPhase + Math.PI)) * 14 : 0;

  for (const [side, lift] of [
    [-1, liftLeft],
    [1, liftRight]
  ]) {
    const x = cx + side * 30;
    const baseY = bottomY - lift;
    ctx.save();
    if (shoesId === 'shoe-sneaker') {
      rr(ctx, x - 24, baseY - 34, 48, 28, 12, pal.color, '#c9d6ff', 2.8);
      cir(ctx, x + side * 6, baseY - 20, 13, pal.color, '#c9d6ff', 2.4);
      rr(ctx, x - 25, baseY - 12, 50, 13, 6, pal.sole, '#aab9f0', 2.4);
      // 鞋带
      line(ctx, x - 8, baseY - 28, x + 8, baseY - 28, pal.trim, 4);
      line(ctx, x - 9, baseY - 21, x + 9, baseY - 21, pal.trim, 4);
      // 侧边条纹
      curve(ctx, x - 16, baseY - 18, x - 4, baseY - 22, x + 6, baseY - 16, x + 16, baseY - 22, pal.trim, 4);
    } else if (shoesId === 'shoe-mary') {
      // 小高跟
      rr(ctx, x - 20, baseY - 14, 40, 10, 5, pal.sole);
      rr(ctx, x - 6, baseY - 6, 12, 10, 3, pal.sole);
      ctx.beginPath();
      ctx.moveTo(x - 22, baseY - 16);
      ctx.quadraticCurveTo(x - 12, baseY - 40, x + 6, baseY - 38);
      ctx.quadraticCurveTo(x + 26, baseY - 36, x + 22, baseY - 16);
      ctx.closePath();
      ctx.fillStyle = pal.color;
      ctx.fill();
      ctx.strokeStyle = pal.sole;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      line(ctx, x - 12, baseY - 28, x + 6, baseY - 31, pal.trim, 4);
      star(ctx, x + 12, baseY - 24, 5, pal.trim);
    } else if (shoesId === 'shoe-boot') {
      rr(ctx, x - 21, baseY - 58, 42, 60, 12, pal.color, pal.sole, 2.8);
      rr(ctx, x - 23, baseY - 64, 46, 18, 9, pal.trim, pal.sole, 2.4);
      rr(ctx, x - 23, baseY - 10, 46, 12, 6, pal.sole);
      line(ctx, x - 12, baseY - 38, x + 12, baseY - 38, pal.trim, 4);
    } else {
      // 小皮鞋
      rr(ctx, x - 21, baseY - 22, 42, 22, 11, pal.color, pal.sole, 2.6);
      cir(ctx, x + side * 4, baseY - 12, 11, pal.color, pal.sole, 2.4);
      rr(ctx, x - 22, baseY - 8, 44, 9, 5, pal.sole);
      line(ctx, x - 10, baseY - 24, x + 10, baseY - 24, pal.trim, 4);
      cir(ctx, x, baseY - 20, 4, pal.trim, pal.sole, 1.8);
    }
    ctx.restore();
  }
}

function drawArms(ctx, cx, walkPhase) {
  const swing = walkPhase >= 0 ? Math.sin(walkPhase) * 10 : 0;
  for (const side of [-1, 1]) {
    const sx = cx + side * 46;
    const sy = 308;
    const hx = cx + side * 78 + side * (walkPhase >= 0 ? -swing : 0);
    const hy = 392 + (walkPhase >= 0 ? Math.abs(swing) * 0.4 : 0);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx + side * 74, 340, hx, hy);
    ctx.strokeStyle = SKIN_LINE;
    ctx.lineWidth = 25;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = SKIN;
    ctx.lineWidth = 20;
    ctx.stroke();
    cir(ctx, hx, hy + 4, 12, SKIN, SKIN_LINE, 2.4);
  }
}

/* ------------------------------------------------------------------ */
/* 裙子                                                                */
/* ------------------------------------------------------------------ */

function waistBow(ctx, cx, y, color, light) {
  tri(ctx, [[cx, y], [cx - 34, y - 16], [cx - 30, y + 16]], color, light, 2.4);
  tri(ctx, [[cx, y], [cx + 34, y - 16], [cx + 30, y + 16]], color, light, 2.4);
  cir(ctx, cx, y, 10, color, light, 2.4);
}

function drawDress(ctx, dressId) {
  const dress = getItem(dressId);
  const pal = dress?.palette ?? getItem('dress-pink').palette;
  const cx = 240;

  const bodice = () => {
    ctx.beginPath();
    ctx.moveTo(cx - 46, 302);
    ctx.quadraticCurveTo(cx - 30, 290, cx - 16, 292);
    ctx.quadraticCurveTo(cx, 308, cx + 16, 292);
    ctx.quadraticCurveTo(cx + 30, 290, cx + 46, 302);
    ctx.lineTo(cx + 38, 356);
    ctx.lineTo(cx - 38, 356);
    ctx.closePath();
    ctx.fillStyle = pal.main;
    ctx.fill();
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';
    ctx.stroke();
  };

  switch (dressId) {
    case 'dress-casual': {
      // 短袖 T 恤
      ell(ctx, cx - 54, 310, 20, 18, pal.light, -0.3, pal.dark, 2.6);
      ell(ctx, cx + 54, 310, 20, 18, pal.light, 0.3, pal.dark, 2.6);
      bodice();
      // 背带
      rr(ctx, cx - 34, 288, 13, 34, 6, pal.main, pal.dark, 2.4);
      rr(ctx, cx + 21, 288, 13, 34, 6, pal.main, pal.dark, 2.4);
      // 背带裙摆
      ctx.beginPath();
      ctx.moveTo(cx - 32, 314);
      ctx.lineTo(cx + 32, 314);
      ctx.quadraticCurveTo(cx + 76, 384, cx + 96, 468);
      ctx.quadraticCurveTo(cx, 494, cx - 96, 468);
      ctx.quadraticCurveTo(cx - 76, 384, cx - 32, 314);
      ctx.closePath();
      ctx.fillStyle = pal.main;
      ctx.fill();
      ctx.strokeStyle = pal.dark;
      ctx.lineWidth = 2.8;
      ctx.stroke();
      // 星星图案
      star(ctx, cx - 44, 408, 12, pal.trim, -Math.PI / 2, pal.dark, 1.6);
      star(ctx, cx + 34, 436, 14, pal.trim, -Math.PI / 2 + 0.3, pal.dark, 1.6);
      star(ctx, cx - 8, 456, 10, pal.trim, -Math.PI / 2 - 0.2, pal.dark, 1.6);
      star(ctx, cx + 58, 398, 9, pal.trim, -Math.PI / 2 + 0.2, pal.dark, 1.6);
      star(ctx, cx, 336, 10, pal.trim, -Math.PI / 2, pal.dark, 1.6);
      // 口袋
      curve(ctx, cx - 68, 420, cx - 58, 446, cx - 42, 452, cx - 22, 446, pal.dark, 2.6);
      break;
    }

    case 'dress-blue': {
      // 露肩领
      ell(ctx, cx - 50, 306, 22, 17, pal.light, -0.25, pal.dark, 2.6);
      ell(ctx, cx + 50, 306, 22, 17, pal.light, 0.25, pal.dark, 2.6);
      bodice();
      rr(ctx, cx - 46, 296, 92, 15, 7.5, pal.trim, pal.dark, 2.4);
      // 长礼服裙摆
      ctx.beginPath();
      ctx.moveTo(cx - 37, 356);
      ctx.quadraticCurveTo(cx - 86, 458, cx - 122, 522);
      ctx.quadraticCurveTo(cx - 62, 546, cx, 528);
      ctx.quadraticCurveTo(cx + 62, 546, cx + 122, 522);
      ctx.quadraticCurveTo(cx + 86, 458, cx + 37, 356);
      ctx.closePath();
      const gown = ctx.createLinearGradient(0, 356, 0, 540);
      gown.addColorStop(0, pal.light);
      gown.addColorStop(0.45, pal.main);
      gown.addColorStop(1, pal.dark);
      ctx.fillStyle = gown;
      ctx.fill();
      ctx.strokeStyle = pal.dark;
      ctx.lineWidth = 2.8;
      ctx.stroke();
      // 星点与月亮
      star(ctx, cx - 44, 428, 11, '#fff2b8');
      star(ctx, cx + 46, 462, 12, '#fff2b8', -Math.PI / 2 + 0.3);
      star(ctx, cx - 4, 486, 9, '#ffffff');
      star(ctx, cx + 66, 508, 8, '#fff2b8');
      star(ctx, cx - 72, 492, 8, '#ffffff');
      cir(ctx, cx + 8, 428, 13, '#fff2b8');
      cir(ctx, cx + 15, 424, 11, pal.main);
      // 腰间细带
      rr(ctx, cx - 40, 348, 80, 12, 6, pal.trim, pal.dark, 2.2);
      // 垂坠衣褶
      curve(ctx, cx - 12, 372, cx - 24, 440, cx - 22, 490, cx - 30, 516, 'rgba(255,255,255,0.25)', 4);
      curve(ctx, cx + 16, 372, cx + 28, 440, cx + 26, 490, cx + 34, 516, 'rgba(255,255,255,0.25)', 4);
      break;
    }

    case 'dress-green': {
      // 小泡泡袖
      cir(ctx, cx - 54, 310, 20, pal.light, pal.dark, 2.6);
      cir(ctx, cx + 54, 310, 20, pal.light, pal.dark, 2.6);
      bodice();
      // 三层纱裙
      const tiers = [
        [cx - 70, 408, 70, 30],
        [cx - 98, 458, 98, 36],
        [cx - 126, 514, 126, 42]
      ];
      tiers.forEach(([left, bottom, halfWidth, height], index) => {
        ctx.beginPath();
        ctx.moveTo(cx - 37, 356);
        ctx.quadraticCurveTo(cx - halfWidth * 0.72, bottom - 30, cx - halfWidth, bottom);
        ctx.quadraticCurveTo(cx, bottom + height, cx + halfWidth, bottom);
        ctx.quadraticCurveTo(cx + halfWidth * 0.72, bottom - 30, cx + 37, 356);
        ctx.closePath();
        ctx.globalAlpha = 0.5 + index * 0.2;
        ctx.fillStyle = index === 2 ? pal.main : pal.light;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = pal.dark;
        ctx.lineWidth = 2.6;
        ctx.stroke();
        // 裙摆花边
        for (let i = -2; i <= 2; i += 1) {
          cir(ctx, cx + (i * halfWidth) / 2.6, bottom + height * 0.55, height * 0.32, pal.light, pal.dark, 2);
        }
      });
      // 腰上小叶子
      ell(ctx, cx - 22, 350, 18, 8, '#4fae7a', -0.4);
      ell(ctx, cx + 22, 350, 18, 8, '#4fae7a', 0.4);
      cir(ctx, cx, 350, 7, pal.trim, pal.dark, 2.2);
      break;
    }

    case 'dress-yellow': {
      // 短袖
      ell(ctx, cx - 54, 312, 19, 17, pal.main, -0.3, pal.dark, 2.6);
      ell(ctx, cx + 54, 312, 19, 17, pal.main, 0.3, pal.dark, 2.6);
      bodice();
      // 白色小翻领
      tri(ctx, [[cx, 296], [cx - 28, 292], [cx - 10, 316]], pal.trim, pal.dark, 2.2);
      tri(ctx, [[cx, 296], [cx + 28, 292], [cx + 10, 316]], pal.trim, pal.dark, 2.2);
      // 及膝 A 字裙
      ctx.beginPath();
      ctx.moveTo(cx - 37, 356);
      ctx.quadraticCurveTo(cx - 70, 416, cx - 96, 462);
      ctx.quadraticCurveTo(cx, 488, cx + 96, 462);
      ctx.quadraticCurveTo(cx + 70, 416, cx + 37, 356);
      ctx.closePath();
      ctx.fillStyle = pal.main;
      ctx.fill();
      ctx.strokeStyle = pal.dark;
      ctx.lineWidth = 2.8;
      ctx.stroke();
      // 腰带和纽扣
      rr(ctx, cx - 40, 348, 80, 13, 6.5, pal.dark, pal.dark, 2);
      cir(ctx, cx, 372, 5, pal.dark);
      cir(ctx, cx, 394, 5, pal.dark);
      // 向日葵口袋
      for (let i = 0; i < 6; i += 1) {
        const angle = (i * Math.PI) / 3;
        cir(ctx, cx + 44 + Math.cos(angle) * 11, 434 + Math.sin(angle) * 11, 6, pal.trim);
      }
      cir(ctx, cx + 44, 434, 7, '#f0a52a');
      break;
    }

    case 'dress-red': {
      // 长袖（盖住手臂）
      for (const side of [-1, 1]) {
        curve(ctx, cx + side * 46, 304, cx + side * 64, 336, cx + side * 74, 368, cx + side * 78, 392, pal.dark, 27);
        curve(ctx, cx + side * 46, 304, cx + side * 64, 336, cx + side * 74, 368, cx + side * 78, 392, pal.main, 22);
        cir(ctx, cx + side * 79, 396, 14, pal.trim, pal.dark, 2.4);
      }
      bodice();
      // 白色毛领
      cir(ctx, cx - 26, 296, 17, pal.trim, pal.dark, 2.4);
      cir(ctx, cx + 26, 296, 17, pal.trim, pal.dark, 2.4);
      cir(ctx, cx, 306, 16, pal.trim, pal.dark, 2.4);
      // 裙摆
      ctx.beginPath();
      ctx.moveTo(cx - 38, 356);
      ctx.quadraticCurveTo(cx - 74, 430, cx - 104, 488);
      ctx.quadraticCurveTo(cx, 514, cx + 104, 488);
      ctx.quadraticCurveTo(cx + 74, 430, cx + 38, 356);
      ctx.closePath();
      ctx.fillStyle = pal.main;
      ctx.fill();
      ctx.strokeStyle = pal.dark;
      ctx.lineWidth = 2.8;
      ctx.stroke();
      // 毛边下摆
      rr(ctx, cx - 102, 482, 204, 22, 11, pal.trim, pal.dark, 2.4);
      for (let i = -4; i <= 4; i += 1) cir(ctx, cx + i * 24, 486, 8, pal.trim);
      // 金色纽扣
      cir(ctx, cx, 340, 6, '#ffd166', pal.dark, 1.8);
      cir(ctx, cx, 372, 6, '#ffd166', pal.dark, 1.8);
      cir(ctx, cx, 404, 6, '#ffd166', pal.dark, 1.8);
      cir(ctx, cx, 436, 6, '#ffd166', pal.dark, 1.8);
      break;
    }

    case 'dress-pink':
    default: {
      // 泡泡袖
      cir(ctx, cx - 56, 310, 24, pal.main, pal.dark, 2.8);
      cir(ctx, cx + 56, 310, 24, pal.main, pal.dark, 2.8);
      curve(ctx, cx - 66, 300, cx - 60, 296, cx - 54, 296, cx - 48, 300, 'rgba(255,255,255,0.6)', 4);
      curve(ctx, cx + 66, 300, cx + 60, 296, cx + 54, 296, cx + 48, 300, 'rgba(255,255,255,0.6)', 4);
      bodice();
      // 蓬蓬裙
      ctx.beginPath();
      ctx.moveTo(cx - 38, 354);
      ctx.quadraticCurveTo(cx - 96, 420, cx - 128, 474);
      ctx.quadraticCurveTo(cx - 64, 520, cx, 506);
      ctx.quadraticCurveTo(cx + 64, 520, cx + 128, 474);
      ctx.quadraticCurveTo(cx + 96, 420, cx + 38, 354);
      ctx.closePath();
      ctx.fillStyle = pal.main;
      ctx.fill();
      ctx.strokeStyle = pal.dark;
      ctx.lineWidth = 2.8;
      ctx.stroke();
      // 裙摆波浪
      const scallops = [-108, -64, -20, 24, 68, 108];
      scallops.forEach((dx, index) => {
        cir(ctx, cx + dx, 484 + Math.abs(dx) * -0.12 + (index === 2 || index === 3 ? 14 : 0), 24, pal.light, pal.dark, 2.4);
      });
      // 裙褶
      curve(ctx, cx - 18, 372, cx - 40, 420, cx - 56, 452, cx - 72, 462, 'rgba(255,255,255,0.45)', 5);
      curve(ctx, cx + 18, 372, cx + 40, 420, cx + 56, 452, cx + 72, 462, 'rgba(255,255,255,0.45)', 5);
      curve(ctx, cx, 372, cx, 420, cx, 452, cx, 462, 'rgba(255,255,255,0.4)', 5);
      // 腰间丝带蝴蝶结
      rr(ctx, cx - 42, 346, 84, 16, 8, pal.dark, pal.dark, 2);
      waistBow(ctx, cx, 354, pal.light, pal.dark);
      // 胸前小心心
      cir(ctx, cx - 16, 322, 3.2, 'rgba(255,255,255,0.7)');
      cir(ctx, cx, 316, 3.2, 'rgba(255,255,255,0.7)');
      cir(ctx, cx + 16, 322, 3.2, 'rgba(255,255,255,0.7)');
      break;
    }
  }
}

/* ------------------------------------------------------------------ */
/* 头与五官                                                            */
/* ------------------------------------------------------------------ */

function drawHead(ctx) {
  const { cx, cy, rx, ry } = HEAD;
  // 脖子
  rr(ctx, cx - 13, cy + 50, 26, 46, 10, SKIN, SKIN_LINE, 2.5);
  // 耳朵
  cir(ctx, cx - rx + 2, cy + 10, 12, SKIN, SKIN_LINE, 2.5);
  cir(ctx, cx + rx - 2, cy + 10, 12, SKIN, SKIN_LINE, 2.5);
  // 脸
  ell(ctx, cx, cy, rx, ry, SKIN, 0, SKIN_LINE, 3);

  // 眉毛
  curve(ctx, cx - 42, cy - 14, cx - 34, cy - 20, cx - 26, cy - 20, cx - 18, cy - 14, '#a5806c', 4.5);
  curve(ctx, cx + 42, cy - 14, cx + 34, cy - 20, cx + 26, cy - 20, cx + 18, cy - 14, '#a5806c', 4.5);

  // 眼睛
  for (const side of [-1, 1]) {
    ell(ctx, cx + side * 29, cy + 6, 12, 15, INK);
    cir(ctx, cx + side * 29 - 4, cy + 1, 5, '#ffffff');
    cir(ctx, cx + side * 29 + 4, cy + 10, 2.6, 'rgba(255,255,255,0.8)');
    // 睫毛
    line(ctx, cx + side * 40, cy - 8, cx + side * 48, cy - 14, INK, 3.5);
  }

  // 腮红
  ell(ctx, cx - 46, cy + 26, 12, 7, 'rgba(255, 138, 166, 0.45)');
  ell(ctx, cx + 46, cy + 26, 12, 7, 'rgba(255, 138, 166, 0.45)');

  // 鼻子与微笑
  ell(ctx, cx, cy + 22, 3.2, 2.4, 'rgba(210, 140, 130, 0.65)');
  curve(ctx, cx - 12, cy + 34, cx - 5, cy + 42, cx + 5, cy + 42, cx + 12, cy + 34, '#d2577a', 4);
}

/* ------------------------------------------------------------------ */
/* 配饰                                                                */
/* ------------------------------------------------------------------ */

function drawAccessory(ctx, accessoryId, time) {
  const item = getItem(accessoryId);
  const pal = item?.palette ?? {};
  const { cx, cy } = HEAD;

  switch (accessoryId) {
    case 'acc-bow': {
      const bx = cx + 44;
      const by = cy - 62;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(0.24);
      tri(ctx, [[0, 0], [-46, -26], [-40, 24]], pal.color, pal.dark, 2.8);
      tri(ctx, [[0, 0], [46, -26], [40, 24]], pal.color, pal.dark, 2.8);
      tri(ctx, [[0, 0], [-24, 26], [-38, 44]], pal.color, pal.dark, 2.6);
      tri(ctx, [[0, 0], [18, 28], [8, 46]], pal.color, pal.dark, 2.6);
      cir(ctx, 0, 0, 14, '#ffd0e0', pal.dark, 2.8);
      curve(ctx, -30, -12, -18, -18, -10, -14, -6, -6, 'rgba(255,255,255,0.55)', 4);
      ctx.restore();
      break;
    }

    case 'acc-flower': {
      // 花环：沿头顶弧线排开的小雏菊
      const flowers = [
        [-70, -34],
        [-40, -62],
        [0, -72],
        [40, -62],
        [70, -34]
      ];
      for (const [dx, dy] of flowers) {
        const x = cx + dx;
        const y = cy + dy;
        ell(ctx, x - 6, y + 10, 12, 5, pal.leaf, -0.5);
        ell(ctx, x + 8, y + 10, 12, 5, pal.leaf, 0.5);
        drawDaisy(ctx, x, y, 17, pal.color, pal.center);
      }
      break;
    }

    case 'acc-crown': {
      const baseY = cy - 66;
      // 皇冠底座
      rr(ctx, cx - 46, baseY - 10, 92, 18, 8, pal.color, pal.dark, 2.8);
      // 五个尖角
      const spikes = [
        [-46, 18],
        [-24, 28],
        [0, 40],
        [24, 28],
        [46, 18]
      ];
      for (const [dx, height] of spikes) {
        tri(ctx, [[cx + dx - 11, baseY - 6], [cx + dx, baseY - 6 - height], [cx + dx + 11, baseY - 6]], pal.color, pal.dark, 2.6);
      }
      cir(ctx, cx, baseY - 48, 7, pal.gem, pal.dark, 2.2);
      cir(ctx, cx - 24, baseY - 35, 5.5, pal.gem, pal.dark, 2);
      cir(ctx, cx + 24, baseY - 35, 5.5, pal.gem, pal.dark, 2);
      cir(ctx, cx - 40, baseY - 22, 4.5, pal.gem, pal.dark, 1.8);
      cir(ctx, cx + 40, baseY - 22, 4.5, pal.gem, pal.dark, 1.8);
      // 闪光
      const twinkle = 0.5 + 0.5 * Math.sin(time * 3);
      ctx.globalAlpha = 0.4 + twinkle * 0.6;
      star(ctx, cx + 62, baseY - 42, 8, '#ffffff');
      star(ctx, cx - 66, baseY - 26, 6, '#ffffff');
      ctx.globalAlpha = 1;
      break;
    }

    case 'acc-scarf': {
      // 围巾主体
      rr(ctx, cx - 66, cy + 62, 132, 38, 19, pal.color, pal.dark, 2.8);
      // 条纹
      for (const dx of [-44, -16, 12, 40]) {
        line(ctx, cx + dx, cy + 70, cx + dx, cy + 92, pal.stripe, 7);
      }
      // 垂下来的一角
      rr(ctx, cx + 14, cy + 88, 38, 92, 13, pal.color, pal.dark, 2.8);
      line(ctx, cx + 24, cy + 150, cx + 42, cy + 150, pal.stripe, 6);
      line(ctx, cx + 24, cy + 164, cx + 42, cy + 164, pal.stripe, 6);
      // 流苏
      for (const dx of [22, 33, 44]) {
        line(ctx, cx + dx, cy + 178, cx + dx, cy + 192, pal.dark, 3.6);
      }
      break;
    }

    case 'acc-sunglasses': {
      const eyeY = cy + 6;
      for (const side of [-1, 1]) {
        const ex = cx + side * 29;
        rr(ctx, ex - 25, eyeY - 19, 50, 38, 17, '#ffffff', pal.color, 7);
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 21, 15, 0, 0, Math.PI * 2);
        ctx.clip();
        const lens = ctx.createLinearGradient(ex - 20, eyeY - 15, ex + 20, eyeY + 15);
        lens.addColorStop(0, pal.lens);
        lens.addColorStop(0.55, '#ff9ec4');
        lens.addColorStop(1, pal.color);
        ctx.fillStyle = lens;
        ctx.globalAlpha = 0.9;
        ctx.fillRect(ex - 24, eyeY - 18, 48, 36);
        ctx.restore();
        // 镜片高光
        line(ctx, ex - 12, eyeY + 4, ex + 2, eyeY - 10, 'rgba(255,255,255,0.75)', 4);
        // 镜腿
        line(ctx, ex + side * 24, eyeY - 8, cx + side * 70, eyeY - 14, pal.color, 6);
      }
      // 鼻梁
      curve(ctx, cx - 12, eyeY - 8, cx - 4, eyeY - 14, cx + 4, eyeY - 14, cx + 12, eyeY - 8, pal.color, 6);
      break;
    }

    case 'acc-none':
    default:
      break;
  }
}

/* ------------------------------------------------------------------ */
/* 娃娃总装                                                            */
/* ------------------------------------------------------------------ */

function drawDoll(ctx, outfit, { walkPhase = -1 } = {}) {
  drawHairBack(ctx, outfit.hair);
  drawLegs(ctx, 240, walkPhase);
  drawShoes(ctx, outfit.shoes, 240, 596, walkPhase);
  drawArms(ctx, 240, walkPhase);
  drawDress(ctx, outfit.dress);
  drawHead(ctx);
  drawHairFront(ctx, outfit.hair);
  drawAccessory(ctx, outfit.accessory, 0);
}

function drawSparkles(ctx, cx, cy, radius, time, count, alpha = 1, color = '#fff2b8') {
  for (let i = 0; i < count; i += 1) {
    const angle = (i * Math.PI * 2) / count + time * 0.8;
    const dist = radius * (0.7 + 0.3 * Math.sin(time * 2 + i * 1.3));
    const px = cx + Math.cos(angle) * dist;
    const py = cy + Math.sin(angle) * dist * 0.72;
    const twinkle = 0.5 + 0.5 * Math.sin(time * 3.2 + i * 2.1);
    ctx.globalAlpha = alpha * (0.35 + twinkle * 0.65);
    star(ctx, px, py, 7 + (i % 3) * 3, i % 2 === 0 ? color : '#ffffff');
  }
  ctx.globalAlpha = 1;
}

function drawConfetti(ctx, time, poseElapsed, W, H) {
  const colors = ['#ff8fb3', '#ffd166', '#8fd3ff', '#b7a6ff', '#8fe3c0', '#ffffff'];
  for (let i = 0; i < 26; i += 1) {
    const phase = poseElapsed;
    const seed = i * 197.3;
    const x = ((seed % W) + Math.sin(seed + time * 3) * 26 + W) % W;
    const y = ((seed * 0.7) % H) - 60 + phase * (280 + (i % 5) * 60);
    if (y < -30 || y > H + 30) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(seed + time * 4);
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(-6, -3.5, 12, 7);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/**
 * 绘制整个换装舞台。
 * runway: null 或 { startedAt: 秒（performance.now()/1000）, themeIcon }
 */
export function drawDressupScene(ctx, outfit, options = {}) {
  const { time = 0, now = 0, runway = null } = options;
  const { width: W, height: H } = DOLL_DESIGN;
  const safeOutfit = {
    hair: outfit?.hair ?? 'hair-long',
    dress: outfit?.dress ?? 'dress-pink',
    accessory: outfit?.accessory ?? 'acc-bow',
    shoes: outfit?.shoes ?? 'shoe-flat',
    background: outfit?.background ?? 'bg-garden'
  };

  drawBackground(ctx, safeOutfit.background, time);

  let dollCx = 240;
  let walkPhase = -1;
  let walking = false;
  let poseElapsed = -1;
  let elapsed = -1;

  if (runway && Number.isFinite(runway.startedAt)) {
    elapsed = Math.max(0, now - runway.startedAt);
    if (elapsed < WALK_DURATION) {
      const progress = Math.min(1, elapsed / WALK_DURATION);
      const eased = 1 - Math.pow(1 - progress, 3);
      dollCx = 240 - 200 * (1 - eased);
      walkPhase = elapsed * 10.5;
      walking = true;
    } else {
      poseElapsed = Math.min(POSE_DURATION, elapsed - WALK_DURATION);
    }
  }

  // 脚下阴影
  ell(ctx, dollCx, 603, 92, 17, 'rgba(56, 40, 96, 0.18)');
  ell(ctx, dollCx, 603, 62, 10, 'rgba(56, 40, 96, 0.12)');

  ctx.save();
  ctx.translate(dollCx - 240, 0);
  if (poseElapsed >= 0) {
    const bounce = Math.sin(Math.min(1, poseElapsed / POSE_DURATION) * Math.PI) * 0.022;
    ctx.translate(240, 604);
    ctx.scale(1 + bounce, 1 + bounce);
    ctx.translate(-240, -604);
  }
  // 走秀时整体轻轻上下颠
  const bob = walking ? Math.abs(Math.sin(walkPhase)) * -7 : poseElapsed >= 0 ? Math.sin(time * 2.4) * 2 : 0;
  ctx.translate(0, bob);
  drawDoll(ctx, safeOutfit, { walkPhase });
  ctx.restore();

  if (runway && walking) {
    // 走秀时镜头前的小星星
    drawSparkles(ctx, dollCx, 300, 150, time, 6, 0.7, '#fff2b8');
  } else if (runway && poseElapsed >= 0) {
    // 定格 pose：星星闪烁 + 彩带
    const burst = Math.min(1, poseElapsed / 0.5);
    drawSparkles(ctx, 240, 250, 150 + burst * 40, time, 12, 1, '#fff2b8');
    drawConfetti(ctx, time, poseElapsed, W, H);
  }
}

/* ------------------------------------------------------------------ */
/* 单品缩略图                                                          */
/* ------------------------------------------------------------------ */

function cropDraw(ctx, size, centerX, centerY, viewWidth, drawFn) {
  const k = size / viewWidth;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, size, size);
  ctx.clip();
  ctx.translate(size / 2 - centerX * k, size / 2 - centerY * k);
  ctx.scale(k, k);
  drawFn(ctx);
  ctx.restore();
}

function drawMiniFace(ctx) {
  const { cx, cy } = HEAD;
  ell(ctx, cx, cy, HEAD.rx, HEAD.ry, SKIN, 0, SKIN_LINE, 3);
  for (const side of [-1, 1]) {
    ell(ctx, cx + side * 29, cy + 6, 12, 15, INK);
    cir(ctx, cx + side * 29 - 4, cy + 1, 5, '#ffffff');
  }
  ell(ctx, cx - 46, cy + 26, 12, 7, 'rgba(255, 138, 166, 0.45)');
  ell(ctx, cx + 46, cy + 26, 12, 7, 'rgba(255, 138, 166, 0.45)');
  curve(ctx, cx - 12, cy + 34, cx - 5, cy + 42, cx + 5, cy + 42, cx + 12, cy + 34, '#d2577a', 4);
}

function drawAccessoryThumb(ctx, item, size) {
  const pal = item.palette ?? {};
  const cx = size / 2;
  const cy = size / 2;
  const k = size / 80;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  switch (item.id) {
    case 'acc-bow': {
      tri(ctx, [[0, 0], [-30, -18], [-26, 16]], pal.color, pal.dark, 2.6);
      tri(ctx, [[0, 0], [30, -18], [26, 16]], pal.color, pal.dark, 2.6);
      tri(ctx, [[0, 4], [-16, 20], [-24, 32]], pal.color, pal.dark, 2.4);
      tri(ctx, [[0, 4], [14, 20], [6, 32]], pal.color, pal.dark, 2.4);
      cir(ctx, 0, 0, 10, '#ffd0e0', pal.dark, 2.6);
      break;
    }
    case 'acc-flower': {
      drawDaisy(ctx, -16, -6, 22, pal.color, pal.center);
      drawDaisy(ctx, 18, 12, 18, pal.color, pal.center);
      ell(ctx, 2, 28, 14, 6, pal.leaf, 0.3);
      break;
    }
    case 'acc-crown': {
      rr(ctx, -34, 4, 68, 14, 7, pal.color, pal.dark, 2.6);
      for (const [dx, height] of [
        [-30, 14],
        [-15, 22],
        [0, 30],
        [15, 22],
        [30, 14]
      ]) {
        tri(ctx, [[dx - 8, 8], [dx, 8 - height], [dx + 8, 8]], pal.color, pal.dark, 2.4);
      }
      cir(ctx, 0, -14, 5.5, pal.gem, pal.dark, 2);
      cir(ctx, -16, -6, 4.5, pal.gem, pal.dark, 1.8);
      cir(ctx, 16, -6, 4.5, pal.gem, pal.dark, 1.8);
      break;
    }
    case 'acc-scarf': {
      rr(ctx, -34, -14, 68, 22, 11, pal.color, pal.dark, 2.6);
      for (const dx of [-20, -4, 12]) line(ctx, dx, -8, dx, 4, pal.stripe, 5);
      rr(ctx, 2, 4, 22, 40, 8, pal.color, pal.dark, 2.6);
      line(ctx, 8, 30, 18, 30, pal.stripe, 4.5);
      for (const dx of [8, 15, 21]) line(ctx, dx, 42, dx, 50, pal.dark, 3);
      break;
    }
    case 'acc-sunglasses': {
      for (const side of [-1, 1]) {
        rr(ctx, side * 20 - 16, -14, 32, 28, 12, pal.lens, pal.color, 6);
        line(ctx, side * 20 - 7, 2, side * 20 + 4, -8, 'rgba(255,255,255,0.8)', 3.5);
      }
      curve(ctx, -6, -8, -2, -12, 2, -12, 6, -8, pal.color, 5);
      line(ctx, -34, -8, -40, -12, pal.color, 5);
      line(ctx, 34, -8, 40, -12, pal.color, 5);
      break;
    }
    default:
      // 不戴配饰：画一个淡淡的“无”
      curve(ctx, -16, 0, -8, -12, 8, 12, 16, 0, '#b9c0dc', 5);
      break;
  }
  ctx.restore();
}

/**
 * 把单品的缩略图画到小画布（衣柜格子用）。
 */
export function renderItemThumb(canvas, itemId, cssSize = 64) {
  if (!canvas) return;
  const item = getItem(itemId);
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
  if (!item) return;

  if (item.category === 'hair') {
    cropDraw(ctx, cssSize, 240, 196, 218, (c) => {
      drawHairBack(c, item.id);
      drawMiniFace(c);
      drawHairFront(c, item.id);
    });
  } else if (item.category === 'dress') {
    cropDraw(ctx, cssSize, 240, 404, 300, (c) => {
      drawArms(c, 240, -1);
      drawDress(c, item.id);
    });
  } else if (item.category === 'shoes') {
    cropDraw(ctx, cssSize, 240, 566, 152, (c) => {
      drawShoes(c, item.id, 240, 596, -1);
    });
  } else if (item.category === 'background') {
    cropDraw(ctx, cssSize, 240, 336, 430, (c) => {
      drawBackground(c, item.id, 0);
    });
  } else {
    drawAccessoryThumb(ctx, item, cssSize);
  }
}
