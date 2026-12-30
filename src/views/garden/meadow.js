import { getFlower } from './flowers.js';
import { drawFlower, getPlotLayout } from './scene.js';

function asset(name) {
  const image = new Image();
  image.src = new URL('../../assets/garden/' + name + '.png', import.meta.url).href;
  return image;
}

export function meadow() {
  const lawn = asset('lawn');
  const bed = asset('bed');
  const plots = getPlotLayout();
  let layer;

  // Cache the lawn and eight stone borders together at retina resolution.
  function background() {
    const sheet = document.createElement('canvas');
    sheet.width = 1920;
    sheet.height = 1200;
    const pen = sheet.getContext('2d');
    pen.scale(2, 2);
    pen.drawImage(lawn, 0, 0, 960, 600);
    for (const { cx, cy, index } of plots) {
      pen.save();
      pen.translate(cx, cy);
      pen.scale(index % 2 ? -1 : 1, 1);
      pen.shadowColor = '#26351288';
      pen.shadowBlur = 10;
      pen.shadowOffsetY = 6;
      pen.drawImage(bed, -94, -40, 188, 76);
      pen.restore();
    }
    return sheet;
  }

  function draw(ctx, state, time, hover, press) {
    if (!lawn.complete || !bed.complete || !lawn.naturalWidth || !bed.naturalWidth) return false;
    layer ??= background();
    ctx.drawImage(layer, 0, 0, 960, 600);
    for (const { cx, cy, index } of plots) {
      const entry = state.plots[index];
      const flower = entry && getFlower(entry.flowerId);
      const ripe = flower && entry.stage >= flower.stages;
      const focus = index === hover || index === press;
      ctx.save();
      ctx.translate(cx, cy);
      if (focus) {
        ctx.strokeStyle = '#fff4ba';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, 0, 93, 35, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (flower) {
        ctx.save();
        ctx.shadowColor = '#25170765';
        ctx.shadowBlur = 5;
        ctx.shadowOffsetX = 3;
        ctx.shadowOffsetY = 4;
        drawFlower(ctx, flower, entry.stage, 0, 0, 1.28, time, index);
        ctx.restore();
      }
      const label = flower
        ? flower.name + (ripe ? ' · 收获' : '  ' + entry.stage + '/' + flower.stages)
        : '＋ 播种';
      ctx.font = '600 17px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const width = ctx.measureText(label).width + 30;
      ctx.translate(0, (flower ? 29 : -2) + (press === index ? 2 : 0));
      ctx.fillStyle = ripe ? '#99402e' : focus ? '#255c42' : '#fffbed';
      ctx.shadowColor = '#21150666';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 3;
      ctx.beginPath();
      ctx.roundRect(-width / 2, -16, width, 32, 16);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = '#fff9dfba';
      ctx.stroke();
      ctx.fillStyle = ripe || focus ? '#fffdf0' : '#254936';
      ctx.fillText(label, 0, 1);
      ctx.restore();
    }
    return true;
  }
  return { draw, destroy() { layer = null; } };
}
