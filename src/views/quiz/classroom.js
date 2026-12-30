/**
 * Canvas 教室场景：老师视角面向全班 10 名同学（后排 3、中排 3、前排 4）。
 * 负责背景、学生外观、举手/起立动画、悬停描边与点击命中；答案气泡由 DOM 覆盖层负责。
 */
import { STUDENTS } from './students.js';

const ROWS = [
  { ids: [0, 1, 2], xs: [0.27, 0.5, 0.73], baseY: 0.575, scale: 0.84 },
  { ids: [3, 4, 5], xs: [0.19, 0.5, 0.81], baseY: 0.735, scale: 0.94 },
  { ids: [6, 7, 8, 9], xs: [0.15, 0.385, 0.615, 0.85], baseY: 0.89, scale: 1.03 }
];

const PALETTE = {
  wall: '#eaf5ff',
  floor: '#ffe3b0',
  line: '#b9d9f2',
  board: '#ffe3a8',
  boardLine: '#f2b360',
  paper: '#ffffff',
  trunk: '#c08552',
  leaf: '#7ad9a0',
  sky: '#bdeaff',
  podium: '#6c5ce7',
  podiumLine: '#5344d6',
  deskTop: '#fff1db',
  deskFront: '#ffd39b',
  deskLine: '#e9a55a',
  deskStroke: '#e39a4c',
  ink: '#1e2245',
  accent: '#ff5c7a',
  leafDark: '#2ba35f'
};

function roundedRect(ctx, x, y, width, height, radius) {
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

function ellipse(ctx, x, y, rx, ry, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
}

function fillEllipse(ctx, color, x, y, rx, ry, rotation = 0) {
  ctx.fillStyle = color;
  ellipse(ctx, x, y, rx, ry, rotation);
  ctx.fill();
}

function smoothstep(value) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/* ------------------------------------------------------------------ */
/* 背景                                                                */
/* ------------------------------------------------------------------ */

function drawNote(ctx, x, y, width, height, rotation) {
  ctx.save();
  ctx.translate(x + width / 2, y + height / 2);
  ctx.rotate(rotation);
  ctx.fillStyle = PALETTE.paper;
  ctx.strokeStyle = '#d6e4f7';
  ctx.lineWidth = 1;
  roundedRect(ctx, -width / 2, -height / 2, width, height, 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(80, 110, 150, 0.32)';
  ctx.lineWidth = 1;
  const lineCount = Math.max(2, Math.floor((height - 12) / 9));
  for (let i = 0; i < lineCount; i += 1) {
    const yLine = -height / 2 + 11 + i * 8;
    if (yLine > height / 2 - 6) break;
    ctx.beginPath();
    ctx.moveTo(-width / 2 + 7, yLine);
    ctx.lineTo(width / 2 - (i % 2 === 0 ? 10 : 16), yLine);
    ctx.stroke();
  }

  ctx.fillStyle = PALETTE.accent;
  ellipse(ctx, 0, -height / 2 + 4.5, 2.3, 2.3);
  ctx.fill();
  ctx.restore();
}

function drawBackground(ctx, width, height) {
  ctx.fillStyle = PALETTE.wall;
  ctx.fillRect(0, 0, width, height);

  const floorY = height * 0.8;
  ctx.fillStyle = PALETTE.floor;
  ctx.fillRect(0, floorY, width, height - floorY);
  ctx.strokeStyle = '#f0c487';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, Math.round(floorY) + 0.5);
  ctx.lineTo(width, Math.round(floorY) + 0.5);
  ctx.stroke();

  // 墙裙线
  ctx.strokeStyle = 'rgba(150, 185, 230, 0.5)';
  ctx.beginPath();
  ctx.moveTo(0, Math.round(height * 0.455) + 0.5);
  ctx.lineTo(width, Math.round(height * 0.455) + 0.5);
  ctx.stroke();

  // 布告栏
  const bx = width * 0.055;
  const by = height * 0.09;
  const bw = width * 0.205;
  const bh = height * 0.285;
  ctx.fillStyle = PALETTE.board;
  ctx.strokeStyle = PALETTE.boardLine;
  ctx.lineWidth = 1.5;
  roundedRect(ctx, bx, by, bw, bh, 3);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(235, 165, 90, 0.55)';
  ctx.lineWidth = 1;
  roundedRect(ctx, bx + 5, by + 5, bw - 10, bh - 10, 2);
  ctx.stroke();

  drawNote(ctx, bx + bw * 0.09, by + bh * 0.13, bw * 0.35, bh * 0.64, -0.035);
  drawNote(ctx, bx + bw * 0.52, by + bh * 0.12, bw * 0.37, bh * 0.35, 0.025);
  drawNote(ctx, bx + bw * 0.54, by + bh * 0.55, bw * 0.35, bh * 0.32, -0.02);

  // 窗户
  const wx = width * 0.705;
  const wy = height * 0.095;
  const ww = width * 0.225;
  const wh = height * 0.28;
  ctx.fillStyle = '#fff0d2';
  ctx.strokeStyle = '#e9a85c';
  ctx.lineWidth = 1.8;
  roundedRect(ctx, wx, wy, ww, wh, 2);
  ctx.fill();
  ctx.stroke();

  const inset = 6;
  const gx = wx + inset;
  const gy = wy + inset;
  const gw = ww - inset * 2;
  const gh = wh - inset * 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(gx, gy, gw, gh);
  ctx.clip();
  ctx.fillStyle = PALETTE.sky;
  ctx.fillRect(gx, gy, gw, gh);

  // 窗外远山与树影
  ctx.fillStyle = '#a8e6c0';
  ctx.beginPath();
  ctx.moveTo(gx, gy + gh * 0.78);
  ctx.quadraticCurveTo(gx + gw * 0.2, gy + gh * 0.55, gx + gw * 0.42, gy + gh * 0.74);
  ctx.quadraticCurveTo(gx + gw * 0.68, gy + gh * 0.48, gx + gw, gy + gh * 0.7);
  ctx.lineTo(gx + gw, gy + gh);
  ctx.lineTo(gx, gy + gh);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = PALETTE.leaf;
  ctx.beginPath();
  ctx.arc(gx + gw * 0.23, gy + gh * 0.6, gw * 0.16, 0, Math.PI * 2);
  ctx.arc(gx + gw * 0.34, gy + gh * 0.55, gw * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.trunk;
  ctx.fillRect(gx + gw * 0.27, gy + gh * 0.64, gw * 0.03, gh * 0.36);

  fillEllipse(ctx, 'rgba(255, 253, 248, 0.72)', gx + gw * 0.7, gy + gh * 0.26, gw * 0.16, gh * 0.07);
  fillEllipse(ctx, 'rgba(255, 253, 248, 0.72)', gx + gw * 0.82, gy + gh * 0.22, gw * 0.11, gh * 0.06);
  ctx.restore();

  // 窗框十字
  ctx.strokeStyle = '#f2c286';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(gx + gw / 2, gy);
  ctx.lineTo(gx + gw / 2, gy + gh);
  ctx.moveTo(gx, gy + gh * 0.48);
  ctx.lineTo(gx + gw, gy + gh * 0.48);
  ctx.stroke();
  // 窗台
  ctx.fillStyle = '#ffd7a0';
  ctx.strokeStyle = '#e9a85c';
  ctx.lineWidth = 1.2;
  roundedRect(ctx, wx - 5, wy + wh, ww + 10, 7, 2);
  ctx.fill();
  ctx.stroke();

  // 挂钟（指向 10:10）
  const clockX = width * 0.5;
  const clockY = height * 0.13;
  const radius = Math.min(width * 0.038, height * 0.068);
  ctx.fillStyle = PALETTE.paper;
  ctx.strokeStyle = '#5b6b9f';
  ctx.lineWidth = 2.4;
  ellipse(ctx, clockX, clockY, radius, radius);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(60, 85, 130, 0.55)';
  for (let tick = 0; tick < 12; tick += 1) {
    const angle = (tick / 12) * Math.PI * 2;
    const inner = tick % 3 === 0 ? radius * 0.76 : radius * 0.84;
    ctx.lineWidth = tick % 3 === 0 ? 1.8 : 1.1;
    ctx.beginPath();
    ctx.moveTo(clockX + Math.sin(angle) * inner, clockY - Math.cos(angle) * inner);
    ctx.lineTo(clockX + Math.sin(angle) * radius * 0.9, clockY - Math.cos(angle) * radius * 0.9);
    ctx.stroke();
  }

  const hourAngle = ((10 + 10 / 60) / 12) * Math.PI * 2;
  const minuteAngle = (10 / 60) * Math.PI * 2;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(clockX, clockY);
  ctx.lineTo(clockX + Math.sin(hourAngle) * radius * 0.46, clockY - Math.cos(hourAngle) * radius * 0.46);
  ctx.stroke();
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(clockX, clockY);
  ctx.lineTo(clockX + Math.sin(minuteAngle) * radius * 0.68, clockY - Math.cos(minuteAngle) * radius * 0.68);
  ctx.stroke();
  ctx.fillStyle = PALETTE.accent;
  ellipse(ctx, clockX, clockY, 2.8, 2.8);
  ctx.fill();
}

/* ------------------------------------------------------------------ */
/* 学生绘制（局部坐标：原点在课桌前沿顶部中心，y 向上为负）              */
/* ------------------------------------------------------------------ */

function drawHairBase(ctx, student, hx, hy) {
  const color = student.hairColor;
  switch (student.hair) {
    case 'bob':
      fillEllipse(ctx, color, hx, hy + 3, 25, 24);
      break;
    case 'ponytail':
      fillEllipse(ctx, color, hx, hy - 2, 21.5, 20.5);
      // 马尾在举手相反一侧，带一个小发圈
      fillEllipse(ctx, color, hx - student.armSide * 24, hy + 8, 7, 17, student.armSide * 0.38);
      fillEllipse(ctx, PALETTE.paper, hx - student.armSide * 20, hy - 2, 2.8, 2.8);
      break;
    case 'buns':
      fillEllipse(ctx, color, hx, hy - 2, 21.5, 20.5);
      fillEllipse(ctx, color, hx - 15, hy - 19, 7.5, 7.5);
      fillEllipse(ctx, color, hx + 15, hy - 19, 7.5, 7.5);
      break;
    case 'buzz':
      fillEllipse(ctx, color, hx, hy - 3, 20, 18);
      break;
    case 'long':
      fillEllipse(ctx, color, hx, hy + 2, 23, 25);
      break;
    case 'short':
    default:
      fillEllipse(ctx, color, hx, hy - 2, 21.5, 20.5);
      break;
  }
}

function drawFringe(ctx, student, hx, hy) {
  const color = student.hairColor;
  ctx.fillStyle = color;

  if (student.hair === 'bob') {
    // 齐刘海 + 两侧短发
    roundedRect(ctx, hx - 18, hy - 10, 36, 10, 5);
    ctx.fill();
    roundedRect(ctx, hx - 25, hy - 4, 8, 23, 4);
    ctx.fill();
    roundedRect(ctx, hx + 17, hy - 4, 8, 23, 4);
    ctx.fill();
    return;
  }

  if (student.hair === 'buzz') {
    ctx.beginPath();
    ctx.moveTo(hx - 16.5, hy - 2);
    ctx.quadraticCurveTo(hx - 14, hy - 13, hx, hy - 14);
    ctx.quadraticCurveTo(hx + 14, hy - 13, hx + 16.5, hy - 2);
    ctx.quadraticCurveTo(hx + 9, hy - 7.5, hx, hy - 7);
    ctx.quadraticCurveTo(hx - 9, hy - 7.5, hx - 16.5, hy - 2);
    ctx.closePath();
    ctx.fill();
    return;
  }

  if (student.hair === 'buns') {
    // 中分刘海
    ctx.beginPath();
    ctx.moveTo(hx, hy - 15);
    ctx.quadraticCurveTo(hx - 9, hy - 15, hx - 18, hy - 2);
    ctx.quadraticCurveTo(hx - 11, hy - 8, hx - 3, hy - 8.5);
    ctx.quadraticCurveTo(hx - 1, hy - 11, hx, hy - 15);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx, hy - 15);
    ctx.quadraticCurveTo(hx + 9, hy - 15, hx + 18, hy - 2);
    ctx.quadraticCurveTo(hx + 11, hy - 8, hx + 3, hy - 8.5);
    ctx.quadraticCurveTo(hx + 1, hy - 11, hx, hy - 15);
    ctx.closePath();
    ctx.fill();
    return;
  }

  // short / ponytail / long：侧分刘海
  ctx.beginPath();
  ctx.moveTo(hx - 18, hy - 2);
  ctx.quadraticCurveTo(hx - 16, hy - 17, hx - 2, hy - 18.5);
  ctx.quadraticCurveTo(hx + 13, hy - 18, hx + 18, hy - 3);
  ctx.quadraticCurveTo(hx + 11, hy - 9, hx + 3, hy - 8.2);
  ctx.quadraticCurveTo(hx - 5, hy - 7.2, hx - 11, hy - 10);
  ctx.quadraticCurveTo(hx - 14.5, hy - 7, hx - 18, hy - 2);
  ctx.closePath();
  ctx.fill();

  if (student.hair === 'long') {
    roundedRect(ctx, hx - 25.5, hy - 2, 8, 28, 4);
    ctx.fill();
    roundedRect(ctx, hx + 17.5, hy - 2, 8, 28, 4);
    ctx.fill();
  }
}

function drawFace(ctx, student, hx, hy, eyeOpen, speaking) {
  const skin = student.skin;
  const dark = '#3a2d26';

  // 耳朵
  fillEllipse(ctx, skin, hx - 19, hy + 2, 4.3, 4.8);
  fillEllipse(ctx, skin, hx + 19, hy + 2, 4.3, 4.8);

  // 脸
  fillEllipse(ctx, skin, hx, hy + 3.5, 18, 18.2);

  // 眉毛
  ctx.strokeStyle = student.hairColor;
  ctx.globalAlpha = 0.78;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx - 10, hy - 3.6);
  ctx.quadraticCurveTo(hx - 7, hy - 5.6, hx - 4.2, hy - 4.2);
  ctx.moveTo(hx + 4.2, hy - 4.2);
  ctx.quadraticCurveTo(hx + 7, hy - 5.6, hx + 10, hy - 3.6);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // 眼睛
  const eyeY = hy + 1;
  for (const side of [-1, 1]) {
    const ex = hx + side * 6.9;
    if (eyeOpen > 0.25) {
      fillEllipse(ctx, dark, ex, eyeY, 2.05, 2.45 * eyeOpen);
      fillEllipse(ctx, '#fffdf8', ex + 0.65, eyeY - 0.85, 0.65, 0.65);
    } else {
      ctx.strokeStyle = dark;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ex - 2.3, eyeY + 0.4);
      ctx.quadraticCurveTo(ex, eyeY + 1.6, ex + 2.3, eyeY + 0.4);
      ctx.stroke();
    }
  }

  // 鼻子
  ctx.strokeStyle = 'rgba(95, 62, 46, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(hx - 0.6, hy + 5.4);
  ctx.quadraticCurveTo(hx + 1.1, hy + 7.1, hx - 0.8, hy + 7.9);
  ctx.stroke();

  // 脸颊
  ctx.save();
  ctx.globalAlpha = 0.26;
  fillEllipse(ctx, '#d98774', hx - 11.4, hy + 9.2, 3.3, 2.0);
  fillEllipse(ctx, '#d98774', hx + 11.4, hy + 9.2, 3.3, 2.0);
  ctx.restore();

  // 嘴巴
  if (speaking) {
    fillEllipse(ctx, '#7c4038', hx, hy + 12.4, 3.0, 2.7);
  } else {
    ctx.strokeStyle = '#8a4c40';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx - 4.2, hy + 11.4);
    ctx.quadraticCurveTo(hx, hy + 14.8, hx + 4.2, hy + 11.4);
    ctx.stroke();
  }

  // 眼镜
  if (student.glasses) {
    ctx.strokeStyle = '#3b332c';
    ctx.lineWidth = 1.5;
    ctx.fillStyle = 'rgba(255, 253, 248, 0.22)';
    for (const side of [-1, 1]) {
      const ex = hx + side * 6.9;
      ellipse(ctx, ex, eyeY, 6.1, 5.8);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(hx - 0.9, eyeY - 0.6);
    ctx.quadraticCurveTo(hx, eyeY - 1.6, hx + 0.9, eyeY - 0.6);
    ctx.moveTo(hx - 13, eyeY - 1.2);
    ctx.lineTo(hx - 18.8, eyeY - 2);
    ctx.moveTo(hx + 13, eyeY - 1.2);
    ctx.lineTo(hx + 18.8, eyeY - 2);
    ctx.stroke();
  }
}

function drawTorso(ctx, student, py) {
  // 长发的后层头发
  if (student.hair === 'long') {
    fillEllipse(ctx, student.hairColor, 0, py - 44, 25.5, 34);
  }

  ctx.fillStyle = student.shirt;
  ctx.beginPath();
  ctx.moveTo(-29, py - 2);
  ctx.lineTo(-27.5, py - 28);
  ctx.quadraticCurveTo(-26, py - 43.5, -10, py - 45.5);
  ctx.lineTo(10, py - 45.5);
  ctx.quadraticCurveTo(26, py - 43.5, 27.5, py - 28);
  ctx.lineTo(29, py - 2);
  ctx.closePath();
  ctx.fill();

  // 领口
  ctx.strokeStyle = 'rgba(255, 253, 248, 0.62)';
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-7, py - 45);
  ctx.lineTo(0, py - 37.5);
  ctx.lineTo(7, py - 45);
  ctx.stroke();

  // 脖子
  fillEllipse(ctx, student.skin, 0, py - 46, 6.2, 7.6);
}

function drawArm(ctx, student, py, raise, sway) {
  const side = student.armSide;
  const r = smoothstep(raise);

  const shoulder = { x: side * 24, y: py - 38 };
  const elbowLow = { x: side * 33, y: py - 21 };
  const handLow = { x: side * 30.5, y: py - 8.5 };
  const elbowHigh = { x: side * 43.5, y: py - 79 };
  const handHigh = { x: side * 33.5 + side * sway * 0.6, y: py - 120 + sway };

  const elbow = { x: lerp(elbowLow.x, elbowHigh.x, r), y: lerp(elbowLow.y, elbowHigh.y, r) };
  const hand = { x: lerp(handLow.x, handHigh.x, r), y: lerp(handLow.y, handHigh.y, r) };

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 袖子（肩 → 肘）
  ctx.strokeStyle = student.shirt;
  ctx.lineWidth = 11.5;
  ctx.beginPath();
  ctx.moveTo(shoulder.x, shoulder.y);
  ctx.lineTo(elbow.x, elbow.y);
  ctx.stroke();

  // 小臂（肘 → 手）
  ctx.strokeStyle = student.skin;
  ctx.lineWidth = 8.8;
  ctx.beginPath();
  ctx.moveTo(elbow.x, elbow.y);
  ctx.lineTo(hand.x, hand.y);
  ctx.stroke();

  // 手
  fillEllipse(ctx, student.skin, hand.x, hand.y, 5.2, 5.2);
  fillEllipse(ctx, student.skin, hand.x - side * 3.8, hand.y + 1.6, 2.4, 2.2);
}

function drawDesk(ctx, index) {
  // 桌面（略呈梯形）
  ctx.fillStyle = PALETTE.deskTop;
  ctx.strokeStyle = PALETTE.deskStroke;
  ctx.lineWidth = 1.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-58, -4);
  ctx.lineTo(58, -4);
  ctx.lineTo(67, 9);
  ctx.lineTo(-67, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 桌面板
  ctx.fillStyle = PALETTE.deskFront;
  ctx.fillRect(-67, 9, 134, 35);
  ctx.strokeStyle = PALETTE.deskLine;
  ctx.lineWidth = 1.1;
  ctx.strokeRect(-67, 9, 134, 35);
  ctx.strokeStyle = 'rgba(120, 98, 68, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-67, 15.5);
  ctx.lineTo(67, 15.5);
  ctx.stroke();

  // 桌面上的小物件（确定性分配）
  if (index % 3 === 0) {
    ctx.save();
    ctx.translate(-24, -1);
    ctx.rotate(-0.05);
    ctx.fillStyle = PALETTE.paper;
    ctx.strokeStyle = '#c9bba4';
    ctx.lineWidth = 1;
    ctx.fillRect(0, 0, 27, 8);
    ctx.strokeRect(0, 0, 27, 8);
    ctx.fillStyle = '#c98c7a';
    ctx.fillRect(0, 0, 3.6, 8);
    ctx.restore();
  } else if (index % 3 === 1) {
    ctx.save();
    ctx.translate(16, 0);
    ctx.rotate(0.16);
    ctx.fillStyle = '#cf9a5d';
    ctx.fillRect(0, 0, 21, 3.4);
    ctx.fillStyle = '#5c4a3b';
    ctx.beginPath();
    ctx.moveTo(21, 0);
    ctx.lineTo(25, 1.7);
    ctx.lineTo(21, 3.4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function blinkAmount(index, time, reducedMotion) {
  if (reducedMotion) return 1;
  const period = 3.4 + (index % 5) * 0.41;
  let phase = (time + index * 0.57) % period;
  phase = phase < 0 ? phase + period : phase;
  if (phase > period - 0.14) {
    const t = (period - phase) / 0.14; // 0 → 1
    return 0.15 + 0.85 * Math.abs(t * 2 - 1);
  }
  return 1;
}

function drawStudentLocal(ctx, index, state, time, options) {
  const student = options.roster[index];
  const { reducedMotion, selected, hovered, scale } = options;
  const raise = Math.min(1, Math.max(0, state.raise));
  const stand = Math.min(1, Math.max(0, state.stand));
  const breathe = reducedMotion ? 0 : Math.sin(time * 1.55 + index * 0.83) * 0.75;
  const py = -stand * 11 - breathe;
  const lean = stand * 1.8;

  drawTorso(ctx, student, py);

  const hx = lean;
  const hy = py - 68;
  drawHairBase(ctx, student, hx, hy);
  drawFace(ctx, student, hx, hy, blinkAmount(index, time, reducedMotion), selected);
  drawFringe(ctx, student, hx, hy);

  const sway =
    state.raiseTarget > 0.5 && state.raise > 0.5 && !reducedMotion
      ? Math.sin(time * 4.3 + index * 1.1) * 2.2
      : 0;
  drawArm(ctx, student, py, raise, sway);

  drawDesk(ctx, index);

  if (hovered) {
    ctx.strokeStyle = 'rgba(108, 92, 231, 0.95)';
    ctx.lineWidth = 2 / Math.max(0.4, scale);
    roundedRect(ctx, -44, py - 131, 88, 142, 20);
    ctx.stroke();
  }
}

/* ------------------------------------------------------------------ */
/* 场景控制器                                                          */
/* ------------------------------------------------------------------ */

export function createClassroom(canvas, options = {}) {
  const ctx = canvas.getContext('2d');
  const states = STUDENTS.map(() => ({ raise: 0, raiseTarget: 0, stand: 0, standTarget: 0 }));
  let viewport = { width: 0, height: 0, dpr: 1 };
  let running = true;
  let rafId = null;
  let lastTimestamp = performance.now();
  let time = 0;
  let hovered = null;
  let selected = null;

  const motionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  let reducedMotion = Boolean(motionQuery && motionQuery.matches);

  function onMotionChange(event) {
    reducedMotion = Boolean(event.matches);
  }
  if (motionQuery && typeof motionQuery.addEventListener === 'function') {
    motionQuery.addEventListener('change', onMotionChange);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const width = Math.floor(rect.width);
    const height = Math.floor(rect.height);
    if (width <= 0 || height <= 0) {
      viewport = { width: 0, height: 0, dpr: 1 };
      return false;
    }
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);
    const changed = viewport.width !== width || viewport.height !== height || viewport.dpr !== dpr;
    viewport = { width, height, dpr };
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    if (changed && typeof options.onResize === 'function') options.onResize({ width, height });
    return changed;
  }

  function buildItems(width, height) {
    const unit = width / 960;
    const items = [];
    ROWS.forEach((row, rowIndex) => {
      row.ids.forEach((id, slot) => {
        items.push({
          index: id,
          row: rowIndex,
          x: row.xs[slot] * width,
          baseY: row.baseY * height,
          scale: row.scale * unit
        });
      });
    });
    return items;
  }

  function drawPodium(width, height) {
    const top = height - 14;
    ctx.fillStyle = PALETTE.podium;
    ctx.fillRect(0, top, width, 14);
    ctx.strokeStyle = PALETTE.podiumLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, top + 0.5);
    ctx.lineTo(width, top + 0.5);
    ctx.stroke();
  }

  function render() {
    const { width, height, dpr } = viewport;
    if (!ctx || width <= 0 || height <= 0) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    drawBackground(ctx, width, height);

    const items = buildItems(width, height);
    for (let row = 0; row < ROWS.length; row += 1) {
      for (const item of items) {
        if (item.row !== row) continue;
        const state = states[item.index];
        ctx.save();
        ctx.translate(item.x, item.baseY);
        ctx.scale(item.scale, item.scale);
        drawStudentLocal(ctx, item.index, state, time, { roster: options.roster ?? STUDENTS,
          reducedMotion,
          selected: selected === item.index,
          hovered: hovered === item.index && state.raise > 0.25,
          scale: item.scale
        });
        ctx.restore();
      }
    }

    drawPodium(width, height);
  }

  function tick(now) {
    if (!running) return;
    const delta = Math.min(0.05, Math.max(0, (now - lastTimestamp) / 1000));
    lastTimestamp = now;
    time = now / 1000;

    for (const state of states) {
      // 举手 350ms，起立 250ms（线性进度，视觉上用平滑缓动）
      if (state.raise < state.raiseTarget) state.raise = Math.min(state.raiseTarget, state.raise + delta / 0.35);
      else if (state.raise > state.raiseTarget) state.raise = Math.max(state.raiseTarget, state.raise - delta / 0.35);

      if (state.stand < state.standTarget) state.stand = Math.min(state.standTarget, state.stand + delta / 0.25);
      else if (state.stand > state.standTarget) state.stand = Math.max(state.standTarget, state.stand - delta / 0.25);
    }

    render();
    rafId = requestAnimationFrame(tick);
  }

  function hitTest(x, y) {
    const { width, height } = viewport;
    if (width <= 0 || height <= 0) return null;
    const items = buildItems(width, height);
    // 前排优先，避免与后排重叠时点到后面的人
    for (let row = ROWS.length - 1; row >= 0; row -= 1) {
      for (const item of items) {
        if (item.row !== row) continue;
        const state = states[item.index];
        const lift = state.stand * 11;
        const left = item.x - 46 * item.scale;
        const right = item.x + 46 * item.scale;
        const top = item.baseY - (89 + 41 + lift) * item.scale;
        const bottom = item.baseY + 11 * item.scale;
        if (x >= left && x <= right && y >= top && y <= bottom) {
          return item.index;
        }
      }
    }
    return null;
  }

  function getStudentAnchor(index) {
    const { width, height } = viewport;
    if (width <= 0 || height <= 0) return { x: 0, y: 0 };
    const item = buildItems(width, height).find((entry) => entry.index === index);
    if (!item) return { x: 0, y: 0 };
    const state = states[index];
    const lift = Math.max(state.stand, state.standTarget) * 11;
    return {
      x: item.x + (state.stand + state.standTarget) * 0.9 * item.scale,
      y: item.baseY - (97 + lift) * item.scale
    };
  }

  function setRaised(indices) {
    const set = new Set((indices ?? []).map(Number));
    selected = null;
    states.forEach((state, index) => {
      state.raiseTarget = set.has(index) ? 1 : 0;
      state.standTarget = 0;
    });
  }

  function selectStudent(index) {
    const target = Number(index);
    if (!Number.isInteger(target) || target < 0 || target >= states.length) return;
    selected = target;
    states.forEach((state, idx) => {
      state.raiseTarget = 0;
      state.standTarget = idx === target ? 1 : 0;
    });
  }

  function reset() {
    selected = null;
    hovered = null;
    canvas.style.cursor = 'default';
    states.forEach((state) => {
      state.raiseTarget = 0;
      state.standTarget = 0;
    });
  }

  function setHovered(index) {
    hovered = index === null || index === undefined ? null : Number(index);
    canvas.style.cursor = hovered === null ? 'default' : 'pointer';
  }

  resize();

  let resizeObserver = null;
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(() => {
      resize();
    });
    resizeObserver.observe(canvas);
  }

  rafId = requestAnimationFrame(tick);

  return {
    resize,
    render,
    hitTest,
    getStudentAnchor,
    setRaised,
    selectStudent,
    reset,
    setHovered,
    getSelected() {
      return selected;
    },
    destroy() {
      running = false;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      if (motionQuery && typeof motionQuery.removeEventListener === 'function') {
        motionQuery.removeEventListener('change', onMotionChange);
      }
      canvas.style.cursor = 'default';
    }
  };
}
