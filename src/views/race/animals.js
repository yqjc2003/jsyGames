/**
 * 程序化 Canvas 动物绘制（6 种，无图片资源）。
 * 坐标系：原点在动物脚下中心，y 向上为负，面朝 +x。
 */

const PALETTES = {
  rabbit: {
    body: '#eee7d9',
    shade: '#d6cab6',
    belly: '#faf6ee',
    muzzle: '#fbf8f1',
    dark: '#5d5043',
    inner: '#e4b3a7',
    nose: '#c97f73',
    hoof: '#b3a58f'
  },
  fox: {
    body: '#d98a60',
    shade: '#b87854',
    belly: '#f4e8d7',
    muzzle: '#f4e8d7',
    dark: '#4b352b',
    inner: '#efc3a4',
    nose: '#3b2a22',
    hoof: '#5a3e32'
  },
  deer: {
    body: '#b9835b',
    shade: '#996947',
    belly: '#f0e2cd',
    muzzle: '#eddcc5',
    dark: '#6a4e39',
    inner: '#d8b195',
    spot: '#f3e7d5',
    nose: '#4a3529',
    hoof: '#5b4232'
  },
  bear: {
    body: '#7f5f4a',
    shade: '#694d3b',
    belly: '#a58267',
    muzzle: '#dcc6aa',
    dark: '#3c2c23',
    inner: '#b08e73',
    nose: '#2d211a',
    hoof: '#4c382c'
  },
  squirrel: {
    body: '#c77d51',
    shade: '#a4613c',
    belly: '#f1e1cb',
    muzzle: '#f2e5d2',
    dark: '#4e3529',
    inner: '#e2b598',
    tail: '#b66b43',
    tailInner: '#d99c75',
    nose: '#3d2a20',
    hoof: '#684837'
  },
  tiger: {
    body: '#dda052',
    shade: '#c18740',
    belly: '#f3e7d3',
    muzzle: '#f5ecdf',
    dark: '#493427',
    inner: '#e7b28b',
    nose: '#573a2e',
    hoof: '#674a31'
  }
};

const SPECS = {
  rabbit: { legWidth: 4.8, bodyRx: 18.5, bodyRy: 12.2, headRx: 10.8, headRy: 10.2 },
  fox: { legWidth: 5, bodyRx: 19.2, bodyRy: 11.8, headRx: 11.2, headRy: 10.0 },
  deer: { legWidth: 4.4, bodyRx: 18.8, bodyRy: 11.8, headRx: 10.4, headRy: 9.8 },
  bear: { legWidth: 6, bodyRx: 20, bodyRy: 13.2, headRx: 11.6, headRy: 10.6 },
  squirrel: { legWidth: 4.8, bodyRx: 17.2, bodyRy: 12, headRx: 10.6, headRy: 10 },
  tiger: { legWidth: 5.4, bodyRx: 19.6, bodyRy: 12.4, headRx: 11.4, headRy: 10.2 }
};

function fillEllipse(ctx, color, x, y, rx, ry, rotation = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
  ctx.fill();
}

function fillTriangle(ctx, color, points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  ctx.lineTo(points[1][0], points[1][1]);
  ctx.lineTo(points[2][0], points[2][1]);
  ctx.closePath();
  ctx.fill();
}

function drawLeg(ctx, hipX, hipY, phaseOffset, color, hoofColor, phase, speedNorm, legWidth) {
  const swing = Math.sin(phase + phaseOffset) * (0.2 + 0.34 * speedNorm);
  const lift = Math.max(0, Math.cos(phase + phaseOffset)) * (0.14 + 0.24 * speedNorm);
  const upperAngle = swing;
  const lowerAngle = swing - lift;
  const upperLength = 11.5;
  const lowerLength = 11.5;

  const kneeX = hipX + Math.sin(upperAngle) * upperLength;
  const kneeY = hipY + Math.cos(upperAngle) * upperLength;
  const footX = kneeX + Math.sin(lowerAngle) * lowerLength;
  const footY = Math.min(-0.8, kneeY + Math.cos(lowerAngle) * lowerLength);

  ctx.strokeStyle = color;
  ctx.lineWidth = legWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(kneeX, kneeY);
  ctx.lineTo(footX, footY);
  ctx.stroke();

  fillEllipse(ctx, hoofColor, footX + 1.4, Math.min(-1, footY - 0.2), 3.4, 1.9);
}

function drawLegs(ctx, animalId, pal, phase, speedNorm, bob) {
  const spec = SPECS[animalId] ?? SPECS.rabbit;
  const hipY = -25 - bob;
  const far = pal.shade;
  const near = pal.body;
  // 远侧两条腿（后、前）先画
  drawLeg(ctx, -13, hipY, Math.PI, far, pal.hoof, phase, speedNorm, spec.legWidth);
  drawLeg(ctx, 10, hipY, 0, far, pal.hoof, phase, speedNorm, spec.legWidth);
  return { hipY, near };
}

function drawNearLegs(ctx, animalId, pal, phase, speedNorm, bob) {
  const spec = SPECS[animalId] ?? SPECS.rabbit;
  const hipY = -25 - bob;
  drawLeg(ctx, -9, hipY, 0, pal.body, pal.hoof, phase, speedNorm, spec.legWidth);
  drawLeg(ctx, 14, hipY, Math.PI, pal.body, pal.hoof, phase, speedNorm, spec.legWidth);
}

function drawTail(ctx, animalId, pal, bob) {
  switch (animalId) {
    case 'rabbit':
      fillEllipse(ctx, pal.belly, -21, -28.5 - bob, 5.4, 5.1);
      break;
    case 'fox': {
      const y = -bob;
      ctx.fillStyle = pal.body;
      ctx.beginPath();
      ctx.moveTo(-13, -25 + y);
      ctx.bezierCurveTo(-22, -38 + y, -36, -43 + y, -40.5, -33 + y);
      ctx.bezierCurveTo(-42.5, -24 + y, -34, -18 + y, -25, -20 + y);
      ctx.bezierCurveTo(-19.5, -21.2 + y, -15.5, -23 + y, -13, -25 + y);
      ctx.closePath();
      ctx.fill();
      fillEllipse(ctx, pal.belly, -36.6, -31.2 + y, 6.2, 6.8, -0.5);
      break;
    }
    case 'deer':
      fillEllipse(ctx, pal.belly, -20.5, -29 - bob, 3.6, 4.6, 0.55);
      break;
    case 'bear':
      fillEllipse(ctx, pal.body, -20.5, -27.5 - bob, 4.2, 4.2);
      break;
    case 'squirrel': {
      const y = -bob;
      ctx.fillStyle = pal.tail;
      ctx.beginPath();
      ctx.moveTo(-10, -21 + y);
      ctx.bezierCurveTo(-21, -21 + y, -35, -30 + y, -34, -46 + y);
      ctx.bezierCurveTo(-33.5, -58 + y, -19.5, -61 + y, -17.5, -49 + y);
      ctx.bezierCurveTo(-16.5, -41 + y, -22, -36 + y, -12.5, -30 + y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.tailInner;
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-18.5, -29 + y);
      ctx.bezierCurveTo(-28.5, -34 + y, -31, -43 + y, -28, -51 + y);
      ctx.stroke();
      break;
    }
    case 'tiger': {
      const y = -bob;
      ctx.strokeStyle = pal.body;
      ctx.lineWidth = 5.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-16, -27 + y);
      ctx.bezierCurveTo(-27, -29 + y, -35, -36 + y, -31, -47 + y);
      ctx.stroke();
      ctx.strokeStyle = pal.dark;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-25, -29.5 + y);
      ctx.lineTo(-24, -34 + y);
      ctx.moveTo(-31.5, -38 + y);
      ctx.lineTo(-35.5, -39.5 + y);
      ctx.stroke();
      break;
    }
    default:
      break;
  }
}

function drawBody(ctx, animalId, pal, bob) {
  const spec = SPECS[animalId] ?? SPECS.rabbit;
  const cy = -26 - bob;

  // 身体主体
  fillEllipse(ctx, pal.body, -1, cy, spec.bodyRx, spec.bodyRy);
  // 胸颈过渡
  fillEllipse(ctx, pal.body, 13, -32 - bob, 10.5, 10.5);
  // 肚子浅色
  fillEllipse(ctx, pal.belly, 4, cy + 4.2, spec.bodyRx * 0.6, spec.bodyRy * 0.56);

  // 动物花纹
  if (animalId === 'deer') {
    fillEllipse(ctx, pal.spot, -8, cy - 5, 2.0, 1.7, 0.3);
    fillEllipse(ctx, pal.spot, -1.5, cy - 2, 1.8, 1.5, -0.2);
    fillEllipse(ctx, pal.spot, 4.5, cy - 7, 2.2, 1.7, 0.2);
    fillEllipse(ctx, pal.spot, -12, cy - 0.5, 1.6, 1.4, 0.4);
    fillEllipse(ctx, pal.spot, 9, cy - 3, 1.6, 1.3, 0);
  } else if (animalId === 'tiger') {
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    const stripes = [
      [-12, -36, -10.2, -27.5],
      [-5, -37.2, -3.2, -28.5],
      [2, -37.2, 3.6, -29],
      [9, -36, 10.2, -30.5]
    ];
    for (const [x1, y1, x2, y2] of stripes) {
      ctx.beginPath();
      ctx.moveTo(x1, y1 - bob);
      ctx.quadraticCurveTo((x1 + x2) / 2 + 2.2, (y1 + y2) / 2 - bob, x2, y2 - bob);
      ctx.stroke();
    }
  } else if (animalId === 'fox') {
    fillEllipse(ctx, pal.belly, 15.5, -28.5 - bob, 7.2, 7.2);
  } else if (animalId === 'squirrel') {
    fillEllipse(ctx, pal.belly, 9, -25.5 - bob, 7.4, 8.2);
  } else if (animalId === 'bear') {
    fillEllipse(ctx, pal.belly, 13.5, -27 - bob, 8.6, 8.6);
  }
}

function drawEars(ctx, animalId, pal, bob) {
  const y = -bob;
  switch (animalId) {
    case 'rabbit': {
      fillEllipse(ctx, pal.body, 16.5, -51.5 + y, 3.5, 9.8, -0.17);
      fillEllipse(ctx, pal.body, 23, -52.6 + y, 3.6, 10.2, 0.06);
      fillEllipse(ctx, pal.inner, 16.6, -51.4 + y, 1.8, 6.8, -0.17);
      fillEllipse(ctx, pal.inner, 23, -52.4 + y, 1.8, 7.0, 0.06);
      break;
    }
    case 'fox': {
      fillTriangle(ctx, pal.body, [
        [14.5, -43 + y],
        [12, -57 + y],
        [21.5, -46.5 + y]
      ]);
      fillTriangle(ctx, pal.body, [
        [21.5, -46.5 + y],
        [25.5, -58 + y],
        [29.5, -44 + y]
      ]);
      fillTriangle(ctx, pal.inner, [
        [15.8, -45.5 + y],
        [14.2, -53.6 + y],
        [19.6, -47.5 + y]
      ]);
      fillTriangle(ctx, pal.inner, [
        [23.4, -47.6 + y],
        [25.2, -54.4 + y],
        [27.8, -45.8 + y]
      ]);
      break;
    }
    case 'deer': {
      ctx.strokeStyle = pal.dark;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(16, -44 + y);
      ctx.bezierCurveTo(13, -50 + y, 12, -55 + y, 10, -60 + y);
      ctx.moveTo(13.4, -50 + y);
      ctx.lineTo(8, -52.5 + y);
      ctx.moveTo(12, -54.5 + y);
      ctx.lineTo(14.2, -57.6 + y);
      ctx.moveTo(23.5, -45 + y);
      ctx.bezierCurveTo(24.5, -51 + y, 26, -55 + y, 27.5, -60 + y);
      ctx.moveTo(25, -51 + y);
      ctx.lineTo(30, -52.3 + y);
      ctx.stroke();

      fillEllipse(ctx, pal.body, 12.6, -43.2 + y, 5.6, 3.1, -0.55);
      fillEllipse(ctx, pal.inner, 12.4, -43.1 + y, 3.2, 1.6, -0.55);
      fillEllipse(ctx, pal.body, 29, -44 + y, 5.6, 3.1, 0.45);
      fillEllipse(ctx, pal.inner, 29.2, -44 + y, 3.2, 1.6, 0.45);
      break;
    }
    case 'bear': {
      fillEllipse(ctx, pal.body, 13.5, -45 + y, 5.1, 4.9);
      fillEllipse(ctx, pal.body, 27.4, -46.4 + y, 4.9, 4.7);
      fillEllipse(ctx, pal.inner, 13.5, -45 + y, 2.7, 2.6);
      fillEllipse(ctx, pal.inner, 27.4, -46.4 + y, 2.5, 2.4);
      break;
    }
    case 'squirrel': {
      fillTriangle(ctx, pal.body, [
        [14, -43.5 + y],
        [12.6, -53 + y],
        [19.8, -46 + y]
      ]);
      fillTriangle(ctx, pal.body, [
        [23, -46.5 + y],
        [27.4, -54 + y],
        [28.4, -43.6 + y]
      ]);
      fillTriangle(ctx, pal.inner, [
        [15.2, -45 + y],
        [14.4, -50.6 + y],
        [18.2, -46.6 + y]
      ]);
      fillTriangle(ctx, pal.inner, [
        [24.6, -46.8 + y],
        [26.6, -51.2 + y],
        [27.2, -45.5 + y]
      ]);
      break;
    }
    case 'tiger': {
      fillEllipse(ctx, pal.body, 13.6, -45 + y, 4.8, 4.6);
      fillEllipse(ctx, pal.body, 27.2, -46.4 + y, 4.6, 4.4);
      fillEllipse(ctx, pal.inner, 13.6, -45 + y, 2.5, 2.4);
      fillEllipse(ctx, pal.inner, 27.2, -46.4 + y, 2.4, 2.3);
      break;
    }
    default:
      break;
  }
}

function drawHead(ctx, animalId, pal, bob) {
  const spec = SPECS[animalId] ?? SPECS.rabbit;
  const headX = 21;
  const headY = -36.5 - bob * 0.85;

  drawEars(ctx, animalId, pal, bob);

  // 头部
  fillEllipse(ctx, pal.body, headX, headY, spec.headRx, spec.headRy);
  // 口鼻
  const muzzleRx = animalId === 'bear' ? 7.2 : animalId === 'fox' ? 6.6 : 6.2;
  const muzzleRy = animalId === 'bear' ? 5.6 : 5.2;
  fillEllipse(ctx, pal.muzzle ?? pal.belly, headX + 8, headY + 2.6, muzzleRx, muzzleRy);
  // 鼻子
  fillEllipse(ctx, pal.nose, headX + 13.3, headY + 0.8, 2.1, 1.7);
  // 嘴巴
  ctx.strokeStyle = pal.dark;
  ctx.lineWidth = 1.05;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(headX + 11.2, headY + 3.5);
  ctx.quadraticCurveTo(headX + 8.6, headY + 5.6, headX + 5.8, headY + 4.3);
  ctx.stroke();
  // 眼睛
  fillEllipse(ctx, pal.dark, headX + 4.6, headY - 2.6, 1.75, 1.95);
  fillEllipse(ctx, '#fffdf8', headX + 5.2, headY - 3.3, 0.55, 0.55);
  // 脸颊淡淡红晕
  ctx.save();
  ctx.globalAlpha = 0.24;
  fillEllipse(ctx, '#d98774', headX + 2.2, headY + 3.2, 2.6, 1.8);
  ctx.restore();

  if (animalId === 'tiger') {
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(headX - 2, headY - 7.2);
    ctx.lineTo(headX - 1, headY - 3.6);
    ctx.moveTo(headX + 2.2, headY - 8.2);
    ctx.lineTo(headX + 2.8, headY - 4.6);
    ctx.moveTo(headX - 5.4, headY - 1.5);
    ctx.lineTo(headX - 2.8, headY - 0.8);
    ctx.stroke();
  } else if (animalId === 'fox') {
    fillEllipse(ctx, pal.body, headX - 1.5, headY - 8.8, 2.2, 3.0, -0.2);
  } else if (animalId === 'bear') {
    fillEllipse(ctx, pal.belly, headX - 1.5, headY - 8.2, 2.4, 3.2, -0.15);
  }
}

/**
 * 在 ctx 上绘制一只动物。
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} animalId rabbit | fox | deer | bear | squirrel | tiger
 * @param {{x?: number, y?: number, size?: number, phase?: number, speedNorm?: number, facing?: 1|-1}} options
 */
export function drawAnimal(ctx, animalId, options = {}) {
  const id = PALETTES[animalId] ? animalId : 'rabbit';
  const pal = PALETTES[id];
  const { x = 0, y = 0, size = 56, phase = 0, speedNorm = 0, facing = 1 } = options;
  const scale = size / 64;
  const speed = Math.min(1.2, Math.max(0, speedNorm));
  const bob = Math.sin(phase * 2) * 1.25 * speed;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * facing, scale);

  // 地面淡影
  fillEllipse(ctx, 'rgba(31, 27, 22, 0.10)', 0, -0.5, 24, 4.4);

  drawTail(ctx, id, pal, bob);
  drawLegs(ctx, id, pal, phase, speed, bob);
  drawBody(ctx, id, pal, bob);
  drawNearLegs(ctx, id, pal, phase, speed, bob);
  drawHead(ctx, id, pal, bob);

  ctx.restore();
}

/**
 * 在准备页的小 Canvas 上绘制动物预览卡（自动处理 DPR）。
 */
export function drawAnimalPreview(canvas, animalId, options = {}) {
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  const width = Math.max(60, Math.round(canvas.clientWidth || 120));
  const height = Math.max(56, Math.round(canvas.clientHeight || 86));
  const pixelWidth = Math.round(width * dpr);
  const pixelHeight = Math.round(height * dpr);
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  ctx.strokeStyle = options.selected ? '#bdb19c' : '#d8d0c0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(width * 0.2, height - 7.5);
  ctx.lineTo(width * 0.8, height - 7.5);
  ctx.stroke();

  const size = Math.min(70, height - 16);
  drawAnimal(ctx, animalId, {
    x: width / 2,
    y: height - 9,
    size,
    phase: 0.72,
    speedNorm: 0.24
  });
}

/**
 * 画一个圆角矩形路径（兼容性优先，不依赖 ctx.roundRect）。
 */
export function roundRectPath(ctx, x, y, width, height, radius) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
