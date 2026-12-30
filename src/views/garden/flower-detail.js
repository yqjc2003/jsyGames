/**
 * 花朵详情 / 各阶段贴图预览：展示 SQLite 中的中英文花语、各阶段资源路径，
 * 可切换阶段预览，并在游戏内直接补齐/修改各阶段贴图路径（写入 /api/flowers/:id）。
 */
import { el } from '../../core/dom.js';
import { drawFlower } from './scene.js';
import { onStageImageReady } from './flower-images.js';
import { getStageImagePath } from './flowers.js';



function paintThumb(canvas, flower, stage, width, height) {
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const scale = Math.min(width, height) / 128;
  const drawn = drawFlower(ctx, flower, stage, width / 2, height - 8, scale, 0, 0.6);
  if (!drawn) onStageImageReady(flower, stage, () => paintThumb(canvas, flower, stage, width, height));
}

export function buildFlowerDetail(flower, { onChange, toast } = {}) {
  const max = flower.stages ?? 3;
  const stageNums = Array.from({ length: max }, (_, i) => i + 1);
  const stages = stageNums.map(n => ({
    key: `stage${n}Path`,
    label: n === max ? '成花' : n === 1 ? '幼苗' : n === max - 1 ? '花骨朵' : n === 2 ? '生长' : '孕蕾'
  }));
  let active = max - 1;

  const big = el('canvas', { class: 'flower-detail-canvas', 'aria-hidden': 'true' });
  const sourceEl = el('span', { class: 'flower-detail-source' }, '');
  const stageButtons = stages.map((item, i) =>
    el(
      'button',
      {
        type: 'button',
        class: 'flower-stage-tab',
        onclick: () => {
          active = i;
          refresh();
        }
      },
      item.label
    )
  );
  const smalls = stages.map(() => el('canvas', { class: 'flower-stage-mini', 'aria-hidden': 'true' }));

  const pathInputs = stages.map((item, i) =>
    el('input', {
      type: 'text',
      class: 'flower-path-input',
      placeholder: `留下空值即使用程序化绘制，如 /src/assets/flowers/xxx-${i + 1}.png`,
      value: flower[item.key] ?? ''
    })
  );

  const saveButton = el('button', {
    type: 'button',
    class: 'flower-path-save',
    onclick: async () => {
      const patch = Object.fromEntries(stages.map(({ key }, i) => [key, pathInputs[i].value.trim()]));
      saveButton.disabled = true;
      try {
        const res = await fetch(`/api/flowers/${encodeURIComponent(flower.id)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch)
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const saved = await res.json();
        for (const { key } of stages) flower[key] = saved[key];
        toast?.(`已保存「${flower.name}」的各阶段贴图路径，正在刷新显示`);
        onChange?.();
        refresh();
      } catch (error) {
        toast?.(`保存失败：${error?.message ?? String(error)}`);
      } finally {
        saveButton.disabled = false;
      }
    }
  }, '保存贴图路径');

  function refresh() {
    stageButtons.forEach((btn, i) => btn.classList.toggle('is-active', i === active));
    paintThumb(big, flower, stageNums[active], 168, 172);
    smalls.forEach((canvas, i) => paintThumb(canvas, flower, stageNums[i], 72, 76));
    const path = getStageImagePath(flower, stageNums[active]);
    sourceEl.textContent = path
      ? `${stages[active].label} · 第 ${active + 1} 阶段`
      : '当前使用默认插画';
  }

  const root = el(
    'div',
    { class: 'flower-detail' },
    el(
      'div',
      { class: 'flower-detail-top' },
      el(
        'div',
        { class: 'flower-detail-labels' },
        el('h3', { class: 'flower-detail-name' }, flower.name),
        el('p', { class: 'flower-detail-en' }, flower.en, ' · ', flower.enMeaning),
        el('p', { class: 'flower-detail-meaning' }, `花语：${flower.meaning || '—'}`),
        el('p', { class: 'flower-detail-meta' }, `序号 ${flower.seq ?? '—'} · 答对 ${max} 题开花 · ☀ ${flower.cost?.sun ?? 2} 💧 ${flower.cost?.water ?? 1}`)
      ),
      el('div', { class: 'flower-detail-preview' }, big, sourceEl)
    ),
    el(
      'div',
      { class: 'flower-stage-picker' },
      el('div', { class: 'flower-stage-tabs' }, ...stageButtons),
      el(
        'div',
        { class: 'flower-stage-list' },
        ...stages.map((item, i) =>
          el(
            'div',
            { class: 'flower-stage-item' },
            smalls[i],
            el('span', {}, item.label)
          )
        )
      )
    ),
    el(
      'details',
      { class: 'flower-path-editor' },
      el('summary', {}, '补齐 / 修改各阶段贴图路径'),
      el(
        'div',
        { class: 'flower-path-form' },
        ...stages.map((item, i) =>
          el(
            'label',
            { class: 'flower-path-row' },
            el('span', {}, `${item.label}（${item.key}）`),
            pathInputs[i]
          )
        ),
        saveButton
      )
    )
  );
  refresh();
  return root;
}
