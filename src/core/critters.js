/**
 * 程序化绘制的可爱小动物半身像（魔法甜品屋的顾客、小小侦探社的嫌疑人共用）。
 * 不依赖任何图片资源；坐标原点在脸部中心，size 为头部半径。
 */
const INK = '#2c2742';

function ellipsePath(ctx, x, y, rx, ry, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
}

function fillEllipse(ctx, x, y, rx, ry, fill, rotation = 0, stroke = null, lineWidth = 2) {
  ellipsePath(ctx, x, y, rx, ry, rotation);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function circle(ctx, x, y, r, fill, stroke = null, lineWidth = 2) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function triangle(ctx, points, fill, stroke = null, lineWidth = 2) {
  ctx.beginPath();
  points.forEach(([px, py], index) => {
    if (index === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function drawBody(ctx, s, fur, accent) {
  // 肩膀与上身
  ctx.beginPath();
  ctx.moveTo(-s * 1.32, s * 2.05);
  ctx.quadraticCurveTo(-s * 1.3, s * 1.15, -s * 0.55, s * 0.95);
  ctx.lineTo(s * 0.55, s * 0.95);
  ctx.quadraticCurveTo(s * 1.3, s * 1.15, s * 1.32, s * 2.05);
  ctx.closePath();
  ctx.fillStyle = fur;
  ctx.fill();
  if (accent) {
    // 小围巾 / 领结
    ctx.beginPath();
    ctx.moveTo(-s * 0.72, s * 1.02);
    ctx.quadraticCurveTo(0, s * 1.36, s * 0.72, s * 1.02);
    ctx.quadraticCurveTo(0, s * 1.16, -s * 0.72, s * 1.02);
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.fill();
    fillEllipse(ctx, s * 0.34, s * 1.26, s * 0.2, s * 0.26, accent, 0.5);
  }
}

function drawEyes(ctx, s, options = {}) {
  const { spread = 0.4, y = -0.06, r = 0.135, color = INK } = options;
  for (const side of [-1, 1]) {
    const ex = side * s * spread;
    const ey = s * y;
    fillEllipse(ctx, ex, ey, s * r, s * r * 1.18, color);
    circle(ctx, ex - s * r * 0.32, ey - s * r * 0.4, s * r * 0.38, '#ffffff');
    circle(ctx, ex + s * r * 0.3, ey + s * r * 0.35, s * r * 0.2, 'rgba(255,255,255,0.75)');
  }
}

function drawBlush(ctx, s, color = 'rgba(255, 128, 160, 0.42)', spread = 0.62, y = 0.26) {
  for (const side of [-1, 1]) {
    fillEllipse(ctx, side * s * spread, s * y, s * 0.17, s * 0.11, color);
  }
}

function drawNoseAndMouth(ctx, s, { noseY = 0.18, noseColor = '#f0789c', noseW = 0.1, noseH = 0.075, mouth = 'w', mouthY = 0.3 } = {}) {
  fillEllipse(ctx, 0, s * noseY, s * noseW, s * noseH, noseColor);
  ctx.strokeStyle = 'rgba(60, 44, 66, 0.75)';
  ctx.lineWidth = Math.max(1.6, s * 0.035);
  ctx.lineCap = 'round';
  if (mouth === 'w') {
    ctx.beginPath();
    ctx.arc(-s * 0.1, s * mouthY, s * 0.1, 0.1, Math.PI * 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s * 0.1, s * mouthY, s * 0.1, Math.PI * 0.1, Math.PI * 0.9);
    ctx.stroke();
  } else if (mouth === 'smile') {
    ctx.beginPath();
    ctx.arc(0, s * (mouthY - 0.06), s * 0.18, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  } else if (mouth === 'beak') {
    // 小鸟的喙由调用方单独画
  }
}

const DRAWERS = {
  bunny(ctx, s) {
    drawBody(ctx, s, '#f6f1ff', '#ffb3cf');
    // 长耳朵
    for (const side of [-1, 1]) {
      fillEllipse(ctx, side * s * 0.42, -s * 1.25, s * 0.25, s * 0.78, '#f8f4ff', side * 0.12, '#dcd3f0', 2.5);
      fillEllipse(ctx, side * s * 0.42, -s * 1.22, s * 0.12, s * 0.52, '#ffc6d8', side * 0.12);
    }
    fillEllipse(ctx, 0, 0, s, s * 0.95, '#fbf8ff', 0, '#dcd3f0', 2.5);
    drawEyes(ctx, s);
    drawBlush(ctx, s);
    fillEllipse(ctx, 0, s * 0.2, s * 0.09, s * 0.07, '#f0789c');
    ctx.strokeStyle = 'rgba(60, 44, 66, 0.7)';
    ctx.lineWidth = Math.max(1.6, s * 0.034);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, s * 0.27);
    ctx.lineTo(0, s * 0.34);
    ctx.moveTo(-s * 0.12, s * 0.37);
    ctx.quadraticCurveTo(-s * 0.05, s * 0.43, 0, s * 0.34);
    ctx.quadraticCurveTo(s * 0.05, s * 0.43, s * 0.12, s * 0.37);
    ctx.stroke();
  },

  bear(ctx, s) {
    drawBody(ctx, s, '#b98055', '#8fd3ff');
    for (const side of [-1, 1]) {
      circle(ctx, side * s * 0.72, -s * 0.7, s * 0.33, '#b98055', '#986440', 2.5);
      circle(ctx, side * s * 0.72, -s * 0.7, s * 0.17, '#e9c09a');
    }
    fillEllipse(ctx, 0, 0, s, s * 0.95, '#c48c5f', 0, '#9c6a45', 2.5);
    fillEllipse(ctx, 0, s * 0.26, s * 0.5, s * 0.38, '#f3d7b5');
    drawEyes(ctx, s, { spread: 0.4, y: -0.1 });
    drawBlush(ctx, s, 'rgba(255, 120, 120, 0.3)');
    fillEllipse(ctx, 0, s * 0.14, s * 0.15, s * 0.11, '#5d3b2a');
    ctx.strokeStyle = 'rgba(80, 50, 35, 0.85)';
    ctx.lineWidth = Math.max(1.8, s * 0.04);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, s * 0.24);
    ctx.lineTo(0, s * 0.32);
    ctx.arc(-s * 0.11, s * 0.32, s * 0.11, 0.05, Math.PI * 0.85);
    ctx.moveTo(0, s * 0.32);
    ctx.arc(s * 0.11, s * 0.32, s * 0.11, Math.PI * 0.15, Math.PI * 0.95);
    ctx.stroke();
  },

  cat(ctx, s) {
    drawBody(ctx, s, '#ffcc8a', '#ff9ec4');
    for (const side of [-1, 1]) {
      triangle(ctx, [[side * s * 0.32, -s * 0.62], [side * s * 0.86, -s * 1.08], [side * s * 0.82, -s * 0.3]], '#ffbf73', '#eaa45a', 2.5);
      triangle(ctx, [[side * s * 0.48, -s * 0.6], [side * s * 0.76, -s * 0.88], [side * s * 0.74, -s * 0.44]], '#ffb3c8');
    }
    fillEllipse(ctx, 0, 0, s, s * 0.93, '#ffd08f', 0, '#eaa45a', 2.5);
    // 额头虎斑
    ctx.strokeStyle = '#ee9f4f';
    ctx.lineWidth = Math.max(2, s * 0.075);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s * 0.2, -s * 0.72);
    ctx.lineTo(-s * 0.16, -s * 0.52);
    ctx.moveTo(0, -s * 0.78);
    ctx.lineTo(0, -s * 0.56);
    ctx.moveTo(s * 0.2, -s * 0.72);
    ctx.lineTo(s * 0.16, -s * 0.52);
    ctx.stroke();
    drawEyes(ctx, s, { y: -0.04 });
    drawBlush(ctx, s);
    fillEllipse(ctx, 0, s * 0.3, s * 0.36, s * 0.26, '#fff2de');
    triangle(ctx, [[-s * 0.09, s * 0.2], [s * 0.09, s * 0.2], [0, s * 0.31]], '#f0789c');
    ctx.strokeStyle = 'rgba(60, 44, 66, 0.7)';
    ctx.lineWidth = Math.max(1.6, s * 0.034);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, s * 0.31);
    ctx.lineTo(0, s * 0.37);
    ctx.arc(-s * 0.09, s * 0.37, s * 0.09, 0.05, Math.PI * 0.85);
    ctx.moveTo(0, s * 0.37);
    ctx.arc(s * 0.09, s * 0.37, s * 0.09, Math.PI * 0.15, Math.PI * 0.95);
    // 胡须
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * s * 0.52, s * 0.26);
      ctx.lineTo(side * s * 0.98, s * 0.18);
      ctx.moveTo(side * s * 0.52, s * 0.36);
      ctx.lineTo(side * s * 0.96, s * 0.42);
      ctx.stroke();
    }
  },

  fox(ctx, s) {
    drawBody(ctx, s, '#ff9257', '#ffd166');
    for (const side of [-1, 1]) {
      triangle(ctx, [[side * s * 0.28, -s * 0.55], [side * s * 0.88, -s * 1.15], [side * s * 0.9, -s * 0.22]], '#ff8a4d', '#d96f36', 2.5);
      triangle(ctx, [[side * s * 0.45, -s * 0.58], [side * s * 0.8, -s * 0.95], [side * s * 0.82, -s * 0.4]], '#ffe0cc');
    }
    fillEllipse(ctx, 0, 0, s, s * 0.93, '#ff9a5f', 0, '#d96f36', 2.5);
    // 白脸颊
    fillEllipse(ctx, -s * 0.5, s * 0.32, s * 0.55, s * 0.45, '#fff4ea');
    fillEllipse(ctx, s * 0.5, s * 0.32, s * 0.55, s * 0.45, '#fff4ea');
    fillEllipse(ctx, 0, s * 0.42, s * 0.42, s * 0.34, '#fff4ea');
    drawEyes(ctx, s, { y: -0.06 });
    drawBlush(ctx, s, 'rgba(255, 110, 130, 0.35)');
    fillEllipse(ctx, 0, s * 0.24, s * 0.13, s * 0.1, '#3b2f45');
    ctx.strokeStyle = 'rgba(60, 44, 66, 0.75)';
    ctx.lineWidth = Math.max(1.6, s * 0.034);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, s * 0.32);
    ctx.lineTo(0, s * 0.4);
    ctx.moveTo(-s * 0.14, s * 0.43);
    ctx.quadraticCurveTo(-s * 0.06, s * 0.5, 0, s * 0.4);
    ctx.quadraticCurveTo(s * 0.06, s * 0.5, s * 0.14, s * 0.43);
    ctx.stroke();
  },

  panda(ctx, s) {
    drawBody(ctx, s, '#f7f5fb', '#7ed6a5');
    for (const side of [-1, 1]) {
      circle(ctx, side * s * 0.7, -s * 0.68, s * 0.31, '#332f45');
    }
    fillEllipse(ctx, 0, 0, s, s * 0.94, '#fbfaff', 0, '#d6d2e4', 2.5);
    for (const side of [-1, 1]) {
      fillEllipse(ctx, side * s * 0.4, -s * 0.08, s * 0.27, s * 0.33, '#332f45', side * 0.35);
      circle(ctx, side * s * 0.4 - s * 0.05, -s * 0.13, s * 0.075, '#ffffff');
      circle(ctx, side * s * 0.4 + s * 0.02, -s * 0.06, s * 0.04, '#ffffff');
    }
    drawBlush(ctx, s, 'rgba(255, 128, 160, 0.35)', 0.68, 0.32);
    fillEllipse(ctx, 0, s * 0.22, s * 0.13, s * 0.09, '#332f45');
    ctx.strokeStyle = '#332f45';
    ctx.lineWidth = Math.max(1.8, s * 0.04);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, s * 0.3);
    ctx.lineTo(0, s * 0.37);
    ctx.arc(-s * 0.1, s * 0.37, s * 0.1, 0.05, Math.PI * 0.85);
    ctx.moveTo(0, s * 0.37);
    ctx.arc(s * 0.1, s * 0.37, s * 0.1, Math.PI * 0.15, Math.PI * 0.95);
    ctx.stroke();
  },

  chick(ctx, s) {
    drawBody(ctx, s, '#ffd84d', '#ff8fb3');
    // 头顶羽毛
    ctx.strokeStyle = '#f2b632';
    ctx.lineWidth = Math.max(2.4, s * 0.09);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s * 0.12, -s * 0.9);
    ctx.quadraticCurveTo(-s * 0.24, -s * 1.22, -s * 0.04, -s * 1.16);
    ctx.moveTo(0, -s * 0.94);
    ctx.quadraticCurveTo(0, -s * 1.28, s * 0.16, -s * 1.16);
    ctx.stroke();
    fillEllipse(ctx, 0, 0, s, s * 0.94, '#ffdf62', 0, '#edb92e', 2.5);
    drawEyes(ctx, s, { spread: 0.36, y: -0.08, r: 0.12 });
    drawBlush(ctx, s, 'rgba(255, 128, 120, 0.4)', 0.62, 0.2);
    triangle(ctx, [[-s * 0.16, s * 0.16], [s * 0.16, s * 0.16], [0, s * 0.38]], '#ff9a3d', '#e07d22', 2);
    ctx.strokeStyle = 'rgba(180, 96, 20, 0.7)';
    ctx.lineWidth = Math.max(1.4, s * 0.03);
    ctx.beginPath();
    ctx.moveTo(-s * 0.15, s * 0.25);
    ctx.lineTo(s * 0.15, s * 0.25);
    ctx.stroke();
  },

  mouse(ctx, s) {
    drawBody(ctx, s, '#b9bdd0', '#ffd166');
    for (const side of [-1, 1]) {
      circle(ctx, side * s * 0.76, -s * 0.55, s * 0.46, '#b9bdd0', '#9a9fb8', 2.5);
      circle(ctx, side * s * 0.76, -s * 0.55, s * 0.28, '#ffc4d6');
    }
    fillEllipse(ctx, 0, 0, s, s * 0.92, '#c6cadb', 0, '#9a9fb8', 2.5);
    fillEllipse(ctx, 0, s * 0.3, s * 0.45, s * 0.33, '#e6e8f2');
    drawEyes(ctx, s, { y: -0.08, r: 0.12 });
    drawBlush(ctx, s, 'rgba(255, 128, 160, 0.42)', 0.64, 0.26);
    circle(ctx, 0, s * 0.26, s * 0.11, '#f0789c');
    // 两颗小门牙
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(90, 90, 120, 0.6)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-s * 0.1, s * 0.36, s * 0.09, s * 0.13, 2);
    ctx.roundRect(s * 0.01, s * 0.36, s * 0.09, s * 0.13, 2);
    ctx.fill();
    ctx.stroke();
    // 胡须
    ctx.strokeStyle = 'rgba(80, 84, 110, 0.6)';
    ctx.lineWidth = Math.max(1.4, s * 0.03);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * s * 0.42, s * 0.26);
      ctx.lineTo(side * s * 0.92, s * 0.16);
      ctx.moveTo(side * s * 0.42, s * 0.36);
      ctx.lineTo(side * s * 0.9, s * 0.44);
      ctx.stroke();
    }
  },

  hedgehog(ctx, s) {
    drawBody(ctx, s, '#d9b48c', '#b07be0');
    // 背刺
    ctx.fillStyle = '#8a6248';
    for (let i = 0; i < 13; i += 1) {
      const angle = Math.PI * (1.06 + (i * 0.88) / 12);
      const tipR = s * (1.36 + (i % 2) * 0.12);
      const baseA = angle - 0.13;
      const baseB = angle + 0.13;
      triangle(
        ctx,
        [
          [Math.cos(baseA) * s * 0.92, Math.sin(baseA) * s * 0.9],
          [Math.cos(angle) * tipR, Math.sin(angle) * tipR],
          [Math.cos(baseB) * s * 0.92, Math.sin(baseB) * s * 0.9]
        ],
        i % 2 === 0 ? '#8a6248' : '#a07652'
      );
    }
    fillEllipse(ctx, 0, s * 0.08, s * 0.95, s * 0.9, '#f2d2ae', 0, '#c9a37c', 2.5);
    for (const side of [-1, 1]) {
      circle(ctx, side * s * 0.64, -s * 0.5, s * 0.2, '#e9c39c', '#c9a37c', 2);
      circle(ctx, side * s * 0.64, -s * 0.5, s * 0.1, '#ffc4d6');
    }
    drawEyes(ctx, s, { spread: 0.36, y: -0.06, r: 0.125 });
    drawBlush(ctx, s, 'rgba(255, 128, 140, 0.42)', 0.58, 0.26);
    fillEllipse(ctx, 0, s * 0.3, s * 0.14, s * 0.11, '#5d3b2a');
    ctx.strokeStyle = 'rgba(60, 44, 66, 0.75)';
    ctx.lineWidth = Math.max(1.6, s * 0.034);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, s * 0.38);
    ctx.lineTo(0, s * 0.44);
    ctx.arc(-s * 0.1, s * 0.44, s * 0.1, 0.05, Math.PI * 0.85);
    ctx.moveTo(0, s * 0.44);
    ctx.arc(s * 0.1, s * 0.44, s * 0.1, Math.PI * 0.15, Math.PI * 0.95);
    ctx.stroke();
  },

  owl(ctx, s) {
    drawBody(ctx, s, '#c9a26b', '#7c5cf0');
    // 耳羽
    for (const side of [-1, 1]) {
      triangle(ctx, [[side * s * 0.36, -s * 0.72], [side * s * 0.86, -s * 1.18], [side * s * 0.92, -s * 0.42]], '#b68c55', '#96703f', 2.5);
    }
    fillEllipse(ctx, 0, 0, s * 1.04, s * 0.97, '#cfa873', 0, '#9d7645', 2.5);
    // 面盘
    fillEllipse(ctx, -s * 0.4, -s * 0.02, s * 0.47, s * 0.49, '#f7ead2');
    fillEllipse(ctx, s * 0.4, -s * 0.02, s * 0.47, s * 0.49, '#f7ead2');
    // 额头羽毛
    ctx.strokeStyle = '#b68c55';
    ctx.lineWidth = Math.max(2, s * 0.06);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s * 0.14, -s * 0.62);
    ctx.lineTo(-s * 0.08, -s * 0.46);
    ctx.moveTo(s * 0.14, -s * 0.62);
    ctx.lineTo(s * 0.08, -s * 0.46);
    ctx.stroke();
    // 大眼睛
    for (const side of [-1, 1]) {
      circle(ctx, side * s * 0.4, -s * 0.04, s * 0.25, '#3a3048');
      circle(ctx, side * s * 0.4 - s * 0.07, -s * 0.1, s * 0.085, '#ffffff');
      circle(ctx, side * s * 0.4 + s * 0.06, s * 0.02, s * 0.04, 'rgba(255,255,255,0.8)');
    }
    // 喙
    triangle(ctx, [[-s * 0.12, s * 0.16], [s * 0.12, s * 0.16], [0, s * 0.44]], '#ff9a3d', '#e07d22', 2);
    drawBlush(ctx, s, 'rgba(255, 128, 150, 0.35)', 0.68, 0.34);
  }
};

export const CRITTER_KINDS = Object.keys(DRAWERS);

/**
 * 画一只小动物。options.bust=false 只画头（不画肩膀）。
 */
export function drawCritter(ctx, kind, x, y, size, options = {}) {
  const draw = DRAWERS[kind] ?? DRAWERS.bunny;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  draw(ctx, size, options);
  ctx.restore();
}
