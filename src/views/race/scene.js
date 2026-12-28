/**
 * 森林赛跑场景绘制：远山、中景树木、赛道、4 条跑道、动物、视差与前景草丛。
 * 固定镜头，所有动物始终可见；x 由 distance / trackLength 映射。
 */
import { clamp } from '../../core/dom.js';
import { drawAnimal, roundRectPath } from './animals.js';

const COLORS = {
  sky: '#f7f3ea',
  hillFar: '#d9e0d1',
  hillNear: '#c9d2be',
  leafDark: '#4e6248',
  leafLight: '#7c8f6b',
  trunk: '#8a6a4f',
  track: '#e6d9c2',
  trackAlt: '#e9ddc8',
  trackLine: '#c8b89c',
  trackEdge: '#bda98a',
  finish: '#c9543d',
  ink: '#1f1b16',
  muted: '#74695a',
  foreground: '#efe8da'
};

const FONT_BODY = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

function hash(n) {
  const value = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

export function getRaceLayout(width, height) {
  const laneHeight = clamp((height - 150) / 4, 52, 92);
  const trackHeight = laneHeight * 4;
  const bottomMargin = 14;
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

function drawTree(ctx, x, baseY, treeHeight, scale, variant) {
  const trunkWidth = 9 * scale;
  const canopyRadius = treeHeight * 0.27;
  const trunkTop = baseY - treeHeight * 0.46;
  const canopyY = trunkTop - canopyRadius * 0.2;

  // 树干
  ctx.fillStyle = COLORS.trunk;
  ctx.fillRect(x - trunkWidth / 2, trunkTop, trunkWidth, baseY - trunkTop + 8);
  // 树冠：深色打底，浅色叠在上方
  ctx.fillStyle = COLORS.leafDark;
  ctx.beginPath();
  ctx.arc(x + canopyRadius * 0.42, canopyY - canopyRadius * 0.1, canopyRadius * 0.72, 0, Math.PI * 2);
  ctx.arc(x - canopyRadius * 0.28, canopyY + canopyRadius * 0.16, canopyRadius * 0.62, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = COLORS.leafLight;
  ctx.beginPath();
  ctx.arc(x, canopyY, canopyRadius, 0, Math.PI * 2);
  ctx.arc(x - canopyRadius * 0.55, canopyY + canopyRadius * 0.26, canopyRadius * 0.62, 0, Math.PI * 2);
  ctx.arc(x + canopyRadius * 0.5, canopyY + canopyRadius * 0.22, canopyRadius * 0.56, 0, Math.PI * 2);
  ctx.fill();

  if (variant > 0.5) {
    ctx.fillStyle = 'rgba(247, 243, 234, 0.16)';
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

function drawTrack(ctx, layout, state) {
  const { width, height, trackTop, trackBottom, laneHeight, startX, finishX, trackWidth } = layout;

  // 赛道底色与交替车道
  ctx.fillStyle = COLORS.track;
  ctx.fillRect(0, trackTop, width, trackBottom - trackTop);
  for (let lane = 0; lane < 4; lane += 1) {
    if (lane % 2 === 0) {
      ctx.fillStyle = COLORS.trackAlt;
      ctx.fillRect(0, trackTop + lane * laneHeight, width, laneHeight);
    }
  }

  // 细发丝线分道
  ctx.strokeStyle = COLORS.trackLine;
  ctx.lineWidth = 1;
  for (let lane = 0; lane <= 4; lane += 1) {
    const y = Math.round(trackTop + lane * laneHeight) + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // 距离刻度（每 10 米）
  ctx.font = `500 11px ${FONT_BODY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  for (let meters = 10; meters < state.trackLength; meters += 10) {
    const x = startX + (meters / state.trackLength) * trackWidth;
    ctx.strokeStyle = 'rgba(120, 100, 72, 0.30)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 6]);
    ctx.beginPath();
    ctx.moveTo(x + 0.5, trackTop + 3);
    ctx.lineTo(x + 0.5, trackBottom - 3);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = COLORS.muted;
    ctx.fillText(`${meters}m`, x, trackTop - 7);
  }

  // 起点
  ctx.strokeStyle = COLORS.trackEdge;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(startX + 0.5, trackTop);
  ctx.lineTo(startX + 0.5, trackBottom);
  ctx.stroke();
  ctx.fillStyle = COLORS.muted;
  ctx.font = `500 11px ${FONT_BODY}`;
  ctx.textAlign = 'center';
  ctx.fillText('起点', startX, trackTop - 7);

  // 终点细旗杆
  const flagTop = trackTop - 31;
  ctx.strokeStyle = '#5b4c3d';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(finishX + 0.5, flagTop);
  ctx.lineTo(finishX + 0.5, trackBottom);
  ctx.stroke();

  ctx.fillStyle = COLORS.finish;
  ctx.beginPath();
  ctx.moveTo(finishX + 1, flagTop);
  ctx.lineTo(finishX + 20, flagTop + 6.5);
  ctx.lineTo(finishX + 1, flagTop + 12);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = COLORS.finish;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(finishX + 0.5, trackTop);
  ctx.lineTo(finishX + 0.5, trackBottom);
  ctx.stroke();

  // 终点底部小刻度，像一条细终点线
  ctx.fillStyle = COLORS.finish;
  for (let y = trackTop + 2; y < trackBottom - 2; y += 14) {
    ctx.fillRect(finishX - 2, y, 5, 6);
  }
}

function drawDust(ctx, x, footY, distance, size) {
  const scale = size / 56;
  ctx.save();
  for (let k = 0; k < 3; k += 1) {
    const p = (distance * 0.72 + k / 3) % 1;
    const dx = -size * 0.34 - p * size * 0.56;
    const dy = -2 - p * size * 0.1 + Math.sin(k * 2.1) * 1.4;
    const radius = (1.2 + p * 2.5) * scale;
    ctx.globalAlpha = (1 - p) * 0.42;
    ctx.fillStyle = '#8a7456';
    ctx.beginPath();
    ctx.arc(x + dx, footY + dy, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlayerTag(ctx, x, footY) {
  const width = 22;
  const height = 13;
  const left = x - width / 2;
  const top = footY + 2.5;
  ctx.save();
  ctx.fillStyle = COLORS.finish;
  roundRectPath(ctx, left, top, width, height, 3);
  ctx.fill();
  ctx.fillStyle = '#fffdf8';
  ctx.font = `600 10px ${FONT_BODY}`;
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

    if (runner.isPlayer) {
      drawPlayerTag(ctx, x, footY);
    }
  }
}

function drawForeground(ctx, width, height, scroll) {
  const top = height - 14;
  ctx.fillStyle = COLORS.foreground;
  ctx.fillRect(0, top, width, 14);
  ctx.strokeStyle = '#d8d0c0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, top + 0.5);
  ctx.lineTo(width, top + 0.5);
  ctx.stroke();

  const spacing = 54;
  const offset = scroll % spacing;
  const firstIndex = Math.floor(scroll / spacing) - 1;
  const count = Math.ceil(width / spacing) + 3;
  ctx.fillStyle = COLORS.leafLight;
  for (let k = 0; k < count; k += 1) {
    const index = firstIndex + k;
    const x = index * spacing - offset;
    if (x < -20 || x > width + 20) continue;
    const h = 7 + hash(index * 4.7 + 2) * 8;
    const lean = (hash(index * 2.9 + 5) - 0.5) * 5;
    ctx.beginPath();
    ctx.moveTo(x - 5, height);
    ctx.lineTo(x, height - h);
    ctx.lineTo(x + 1.5 + lean, height - h * 0.58);
    ctx.lineTo(x + 5, height - h * 0.72);
    ctx.lineTo(x + 4, height);
    ctx.closePath();
    ctx.fill();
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
  ctx.fillStyle = COLORS.sky;
  ctx.fillRect(0, 0, width, height);

  drawHills(ctx, width, height, trackTop, scroll);
  drawTrees(ctx, width, trackTop, scroll, height);
  drawTrack(ctx, layout, state);
  drawRunners(ctx, layout, state);
  drawForeground(ctx, width, height, scroll);
}
