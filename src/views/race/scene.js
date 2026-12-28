/**
 * 森林赛跑场景绘制：晴空、太阳、云朵、彩色森林、跑道、4 条赛道、动物、视差与前景花草。
 * 固定镜头，所有动物始终可见；x 由 distance / trackLength 映射。
 */
import { clamp } from '../../core/dom.js';
import { drawAnimal, roundRectPath } from './animals.js';

const COLORS = {
  skyTop: '#63c7ff',
  skyMid: '#bfeaff',
  skyLow: '#fff3d2',
  sun: '#ffd93d',
  sunGlow: 'rgba(255, 224, 102, 0.55)',
  cloud: 'rgba(255, 255, 255, 0.94)',
  hillFar: '#b8ecd6',
  hillNear: '#7edca6',
  leafDark: '#23a35e',
  leafLight: '#4ed184',
  leafLime: '#79cc52',
  leafLimeLight: '#a8e26f',
  blossomDark: '#f06fa1',
  blossomLight: '#ffb0d0',
  trunk: '#b87b52',
  track: '#ffe7b4',
  trackAlt: '#ffda98',
  trackLine: 'rgba(255, 255, 255, 0.95)',
  trackEdge: '#f0a44a',
  finish: '#ff4d7d',
  finishPole: '#3c4d70',
  label: '#1f5266',
  foreground: '#49c47a',
  grassDark: '#2fae63',
  flowerColors: ['#ffffff', '#ffd93d', '#ff8fb3', '#b59bff'],
  dust: '#ffffff',
  ink: '#1e2245',
  muted: '#5a7d8c'
};

const FONT_BODY =
  '"PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif';

function hash(n) {
  const value = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

export function getRaceLayout(width, height) {
  const laneHeight = clamp((height - 150) / 4, 52, 92);
  const trackHeight = laneHeight * 4;
  const bottomMargin = 18;
  const trackBottom = height - bottomMargin;
  const trackTop = trackBottom - trackHeight;
  const startX = Math.max(52, width * 0.075);
  const finishX = width - Math.max(44, width * 0.05);
  return {
    width,
    height,
    laneHeight,
    trackTop,
    trackBottom,
    trackHeight,
    startX,
    finishX,
    trackWidth: finishX - startX,
    runnerSize: clamp(laneHeight - 22, 36, 64)
  };
}

function drawCloud(ctx, x, y, scale) {
  const r = 18 * scale;
  ctx.fillStyle = COLORS.cloud;
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI * 0.5, Math.PI * 1.5);
  ctx.arc(x + r * 1.1, y - r * 0.66, r * 1.25, Math.PI, Math.PI * 2);
  ctx.arc(x + r * 2.6, y - r * 0.28, r * 1.05, Math.PI * 1.36, Math.PI * 0.5);
  ctx.arc(x + r * 1.4, y + r * 0.4, r * 1.12, 0, Math.PI);
  ctx.closePath();
  ctx.fill();
}

function drawSky(ctx, width, height, trackTop, scroll) {
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(trackTop, height * 0.6));
  sky.addColorStop(0, COLORS.skyTop);
  sky.addColorStop(0.55, COLORS.skyMid);
  sky.addColorStop(1, COLORS.skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // 太阳
  const sunX = width * 0.87;
  const sunY = Math.max(40, Math.min(height * 0.17, trackTop - 130));
  const sunRadius = clamp(Math.min(width, height) * 0.052, 24, 44);
  const glow = ctx.createRadialGradient(sunX, sunY, sunRadius * 0.3, sunX, sunY, sunRadius * 2.6);
  glow.addColorStop(0, COLORS.sunGlow);
  glow.addColorStop(1, 'rgba(255, 224, 102, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunRadius * 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
  ctx.fill();

  // 云朵（缓慢视差，循环出现）
  const scale = clamp(height / 520, 0.8, 1.25);
  const clouds = [
    [0.08, 0.15, 1.0],
    [0.33, 0.085, 0.72],
    [0.58, 0.2, 0.88],
    [0.96, 0.1, 0.62]
  ];
  const cloudWidth = 140 * scale;
  for (const [fx, fy, size] of clouds) {
    const span = width + cloudWidth * 2;
    let x = ((fx * width - scroll * 0.08) % span + span) % span - cloudWidth;
    x += cloudWidth * 0.5;
    drawCloud(ctx, x, height * fy, size * scale);
  }
}

function drawHills(ctx, width, height, trackTop, scroll) {
  const drawLayer = (color, amplitude, lift, speed, phaseShift) => {
    const offset = scroll * speed;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-20, trackTop + 6);
    for (let x = -20; x <= width + 20; x += 18) {
      const y =
        trackTop -
        lift -
        amplitude * Math.sin((x + offset) / 170 + phaseShift) -
        amplitude * 0.32 * Math.sin((x + offset) / 61 + phaseShift * 2.3);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width + 20, trackTop + 6);
    ctx.closePath();
    ctx.fill();
  };

  drawLayer(COLORS.hillFar, 22, 60, 0.15, 0.7);
  drawLayer(COLORS.hillNear, 32, 34, 0.15, 2.4);
}

function treeColors(kind) {
  if (kind > 0.86) return { dark: COLORS.blossomDark, light: COLORS.blossomLight };
  if (kind > 0.72) return { dark: COLORS.leafLime, light: COLORS.leafLimeLight };
  return { dark: COLORS.leafDark, light: COLORS.leafLight };
}

function drawTree(ctx, x, baseY, treeHeight, scale, kind) {
  const leaf = treeColors(kind);
  const trunkWidth = 9 * scale;
  const canopyRadius = treeHeight * 0.27;
  const trunkTop = baseY - treeHeight * 0.46;
  const canopyY = trunkTop - canopyRadius * 0.2;

  // 树干
  ctx.fillStyle = COLORS.trunk;
  ctx.fillRect(x - trunkWidth / 2, trunkTop, trunkWidth, baseY - trunkTop + 8);
  // 树冠：深色打底，浅色叠在上方
  ctx.fillStyle = leaf.dark;
  ctx.beginPath();
  ctx.arc(x + canopyRadius * 0.42, canopyY - canopyRadius * 0.1, canopyRadius * 0.72, 0, Math.PI * 2);
  ctx.arc(x - canopyRadius * 0.28, canopyY + canopyRadius * 0.16, canopyRadius * 0.62, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = leaf.light;
  ctx.beginPath();
  ctx.arc(x, canopyY, canopyRadius, 0, Math.PI * 2);
  ctx.arc(x - canopyRadius * 0.55, canopyY + canopyRadius * 0.26, canopyRadius * 0.62, 0, Math.PI * 2);
  ctx.arc(x + canopyRadius * 0.5, canopyY + canopyRadius * 0.22, canopyRadius * 0.56, 0, Math.PI * 2);
  ctx.fill();

  if (kind > 0.5) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.beginPath();
    ctx.arc(x - canopyRadius * 0.22, canopyY - canopyRadius * 0.22, canopyRadius * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTrees(ctx, width, trackTop, scroll, height) {
  const scale = clamp(height / 520, 0.82, 1.22);
  const spacing = 166 * scale;
  const offset = scroll * 0.5;
  const firstIndex = Math.floor(offset / spacing) - 1;
  const count = Math.ceil(width / spacing) + 3;

  for (let k = 0; k < count; k += 1) {
    const index = firstIndex + k;
    const x = index * spacing - offset + 36;
    if (x < -90 || x > width + 90) continue;
    const r1 = hash(index * 3.17 + 1);
    const r2 = hash(index * 5.41 + 2);
    const r3 = hash(index * 7.23 + 3);
    const treeHeight = (78 + r1 * 27) * scale;
    drawTree(ctx, x, trackTop + 9, treeHeight, scale * (0.9 + r2 * 0.16), r3);
  }
}

function drawTrackLabel(ctx, text, x, y) {
  ctx.save();
  ctx.font = `700 11px ${FONT_BODY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = COLORS.label;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawTrack(ctx, layout, state) {
  const { width, trackTop, trackBottom, laneHeight, startX, finishX, trackWidth } = layout;

  // 赛道底色与交替车道
  ctx.fillStyle = COLORS.track;
  ctx.fillRect(0, trackTop, width, trackBottom - trackTop);
  for (let lane = 0; lane < 4; lane += 1) {
    if (lane % 2 === 0) {
      ctx.fillStyle = COLORS.trackAlt;
      ctx.fillRect(0, trackTop + lane * laneHeight, width, laneHeight);
    }
  }

  // 浅色分道线
  ctx.strokeStyle = COLORS.trackLine;
  ctx.lineWidth = 2;
  for (let lane = 0; lane <= 4; lane += 1) {
    const y = Math.round(trackTop + lane * laneHeight) + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // 距离刻度（每 10 米）
  for (let meters = 10; meters < state.trackLength; meters += 10) {
    const x = startX + (meters / state.trackLength) * trackWidth;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 8]);
    ctx.beginPath();
    ctx.moveTo(x + 0.5, trackTop + 3);
    ctx.lineTo(x + 0.5, trackBottom - 3);
    ctx.stroke();
    ctx.setLineDash([]);

    drawTrackLabel(ctx, `${meters}m`, x, trackTop - 8);
  }

  // 起点
  ctx.strokeStyle = COLORS.trackEdge;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(startX + 0.5, trackTop);
  ctx.lineTo(startX + 0.5, trackBottom);
  ctx.stroke();
  drawTrackLabel(ctx, '起点', startX, trackTop - 8);

  // 终点旗杆与格子终点线
  const flagTop = trackTop - 32;
  ctx.strokeStyle = COLORS.finishPole;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(finishX + 0.5, flagTop);
  ctx.lineTo(finishX + 0.5, trackBottom);
  ctx.stroke();

  ctx.fillStyle = COLORS.finish;
  ctx.beginPath();
  ctx.moveTo(finishX + 1.5, flagTop);
  ctx.lineTo(finishX + 22, flagTop + 7);
  ctx.lineTo(finishX + 1.5, flagTop + 13);
  ctx.closePath();
  ctx.fill();

  for (let y = trackTop, i = 0; y < trackBottom; y += 10, i += 1) {
    const h = Math.min(10, trackBottom - y);
    ctx.fillStyle = i % 2 === 0 ? '#ffffff' : COLORS.finish;
    ctx.fillRect(finishX - 4, y, 8, h);
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(finishX + 0.5, trackTop);
  ctx.lineTo(finishX + 0.5, trackBottom);
  ctx.stroke();
}

function drawDust(ctx, x, footY, distance, size) {
  const scale = size / 56;
  ctx.save();
  for (let k = 0; k < 3; k += 1) {
    const p = (distance * 0.72 + k / 3) % 1;
    const dx = -size * 0.34 - p * size * 0.56;
    const dy = -2 - p * size * 0.1 + Math.sin(k * 2.1) * 1.4;
    const radius = (1.2 + p * 2.5) * scale;
    ctx.globalAlpha = (1 - p) * 0.5;
    ctx.fillStyle = COLORS.dust;
    ctx.beginPath();
    ctx.arc(x + dx, footY + dy, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlayerTag(ctx, x, footY) {
  const width = 24;
  const height = 14;
  const left = x - width / 2;
  const top = footY + 2.5;
  ctx.save();
  ctx.fillStyle = COLORS.finish;
  roundRectPath(ctx, left, top, width, height, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 10px ${FONT_BODY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('你', x, top + height / 2 + 0.5);
  ctx.restore();
}

function drawRunners(ctx, layout, state) {
  const { startX, trackTop, laneHeight, trackWidth, runnerSize } = layout;

  const runners = state.runners.slice().sort((a, b) => a.lane - b.lane);
  for (const runner of runners) {
    const laneTop = trackTop + runner.lane * laneHeight;
    const footY = laneTop + laneHeight - 16;
    const progress = clamp(runner.distance / state.trackLength, 0, 1);
    const x = startX + progress * trackWidth;
    const speedNorm = clamp(runner.speed / 5.6, 0, 1.15);

    if (runner.speed > 1.1) {
      drawDust(ctx, x, footY, runner.distance, runnerSize);
    }

    drawAnimal(ctx, runner.animal, {
      x,
      y: footY,
      size: runnerSize,
      phase: runner.stridePhase,
      speedNorm
    });
  }
}

function drawPlayerTagOverlay(ctx, layout, state) {
  const { startX, trackTop, laneHeight, trackWidth } = layout;
  const player = state.player;
  if (!player) return;
  const laneTop = trackTop + player.lane * laneHeight;
  const footY = laneTop + laneHeight - 16;
  const progress = clamp(player.distance / state.trackLength, 0, 1);
  const x = startX + progress * trackWidth;
  drawPlayerTag(ctx, x, footY);
}

function drawForeground(ctx, width, height, scroll) {
  const top = height - 18;
  // 草丛波浪上沿
  ctx.fillStyle = COLORS.foreground;
  ctx.fillRect(0, top, width, 18);
  const bump = 22;
  const bumpOffset = scroll % bump;
  ctx.beginPath();
  for (let x = -bump - bumpOffset; x <= width + bump; x += bump) {
    ctx.moveTo(x, top + 1);
    ctx.arc(x + bump / 2, top + 2, bump / 2, Math.PI, Math.PI * 2);
  }
  ctx.fill();

  // 草叶与小花
  const spacing = 54;
  const offset = scroll % spacing;
  const firstIndex = Math.floor(scroll / spacing) - 1;
  const count = Math.ceil(width / spacing) + 3;
  for (let k = 0; k < count; k += 1) {
    const index = firstIndex + k;
    const x = index * spacing - offset;
    if (x < -20 || x > width + 20) continue;
    const h = 6 + hash(index * 4.7 + 2) * 6;
    const lean = (hash(index * 2.9 + 5) - 0.5) * 5;
    ctx.fillStyle = COLORS.grassDark;
    ctx.beginPath();
    ctx.moveTo(x - 4, height);
    ctx.lineTo(x, height - h);
    ctx.lineTo(x + 1.5 + lean, height - h * 0.5);
    ctx.lineTo(x + 5, height - h * 0.62);
    ctx.lineTo(x + 4, height);
    ctx.closePath();
    ctx.fill();

    const flowerChance = hash(index * 8.3 + 7);
    if (flowerChance > 0.62) {
      const color = COLORS.flowerColors[Math.floor(hash(index * 3.9 + 4) * COLORS.flowerColors.length) % COLORS.flowerColors.length];
      const fx = x + 12;
      const fy = height - 9 - hash(index * 5.3 + 1) * 4;
      ctx.fillStyle = color;
      for (let petal = 0; petal < 4; petal += 1) {
        const angle = (petal / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(angle) * 2.2, fy + Math.sin(angle) * 2.2, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffd93d';
      ctx.beginPath();
      ctx.arc(fx, fy, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * 绘制整场比赛画面。ctx 需已按 DPR 设置好变换（以 CSS 像素为单位绘制）。
 */
export function drawRaceScene(ctx, width, height, state) {
  if (!(width > 0) || !(height > 0)) return;
  const layout = getRaceLayout(width, height);
  const { trackTop } = layout;
  const player = state.player;
  const scroll = (player.distance / state.trackLength) * layout.trackWidth;

  ctx.clearRect(0, 0, width, height);
  drawSky(ctx, width, height, trackTop, scroll);
  drawHills(ctx, width, height, trackTop, scroll);
  drawTrees(ctx, width, trackTop, scroll, height);
  drawTrack(ctx, layout, state);
  drawRunners(ctx, layout, state);
  drawForeground(ctx, width, height, scroll);
  drawPlayerTagOverlay(ctx, layout, state);
}
