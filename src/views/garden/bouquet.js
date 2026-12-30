import { FLOWERS, getFlower } from './flowers.js';
import { el } from '../../core/dom.js';
import { pages } from '../../core/pages.js';
import { drawFlower } from './scene.js';
import { onStageImageReady } from './flower-images.js';
import { papers, make } from './arrangement.js';
const cache = new Map();
function thumb(id) {
  if (!cache.has(id)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 150;
    const f = getFlower(id);
    const drawn = drawFlower(canvas.getContext('2d'), f, f.stages, 75, 145, 0.83);
    if (!drawn && f) onStageImageReady(f, f.stages, () => drawFlower(canvas.getContext('2d'), f, f.stages, 75, 145, 0.83));
    cache.set(id, canvas);
  }
  return cache.get(id);
}
export function picture(ctx, draft, active = -1) {
  ctx.save();
  ctx.translate(190, 190);
  const triangle = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(0, h);
    ctx.fill();
  };
  ctx.shadowColor = '#a5544840';
  ctx.shadowBlur = 12;
  triangle(-145, -34, 290, 186, papers[draft.paper]);
  triangle(-128, -26, 256, 160, '#fffae6');
  ctx.shadowBlur = 0;
  draft.stems.forEach(({ id, x, y, angle }, i) => {
    ctx.strokeStyle = '#598457';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 100);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.drawImage(thumb(id), 20, 8, 110, 93, -55, -53, 110, 93);
    if (i === active) {
      ctx.strokeStyle = '#8865d6';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(-45, -48, 90, 80);
    }
    ctx.restore();
  });
  triangle(-108, 16, 216, 169, papers[draft.paper]);
  ctx.fillStyle = papers[draft.ribbon];
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 24, 85, 29, 16, side * -0.38, 0, Math.PI * 2);
    ctx.fill();
    triangle(side * 18, 86, -side * 26, 151, papers[draft.ribbon]);
  }
  ctx.fillStyle = '#ffe5a0';
  ctx.beginPath();
  ctx.arc(0, 87, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
export function workshop(state, save) {
  const root = el('div', { class: 'florist' });
  let draft = {
    id: crypto.randomUUID?.() ?? Date.now().toString(36),
    date: new Date().toLocaleDateString('zh-CN'),
    name: '我的花束',
    paper: 0,
    ribbon: 2,
    stems: []
  };
  let manual = false,
    active = -1,
    mode = 0,
    page = { index: 0 },
    book = 0;
  const button = (text, onclick) => el('button', { onclick }, text);
  function arrange(n) {
    mode = n;
    manual = false;
    draft.stems.forEach((s, i, a) => {
      const t = (i - (a.length - 1) / 2) / Math.max(1, a.length - 1);
      s.x = n ? Math.cos(i * 2.4) * 26 * Math.sqrt(i) : t * 203;
      s.y = n ? -46 + Math.sin(i * 2.4) * 23 * Math.sqrt(i) : -78 + 119 * t * t + (i % 2) * 42;
      s.angle = Math.round(t * 60);
    });
    render();
  }
  function render(album = false) {
    const shown = album ? state.books[book] : draft;
    root.replaceChildren(
      el(
        'div',
        { class: 'flip' },
        button('鲜花道具栏 · 插花', () => render()),
        button('作品集 (' + state.books.length + ')', () => render(true))
      )
    );
    if (!shown) {
      root.append('还没有作品，先制作一束花吧。');
      return;
    }
    const canvas = el('canvas', { width: 380, height: 380 });
    const paint = () => {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 380, 380);
      picture(ctx, shown, album ? -1 : active);
    };
    paint();
    const tools = el('div', { class: 'flower-tools' });
    root.append(el('div', { class: 'bench' }, canvas, tools));
    if (album) {
      tools.append(
        el('h2', {}, shown.name),
        el('p', {}, shown.date),
        button(state.display === shown.id ? '正在展示' : '摆到花园', () => {
          state.display = shown.id;
          save();
          render(true);
        }),
        button('‹ 上一束', () => {
          book = (book + state.books.length - 1) % state.books.length;
          render(true);
        }),
        button('下一束 ›', () => {
          book = (book + 1) % state.books.length;
          render(true);
        })
      );
      return;
    }
    canvas.style.touchAction = 'none';
    canvas.style.cursor = 'grab';
    canvas.title = '拖动花朵调整位置';
    let grip;
    const point = (e) => {
      const rect = canvas.getBoundingClientRect();
      return [
        ((e.clientX - rect.left) * 380) / rect.width - 190,
        ((e.clientY - rect.top) * 380) / rect.height - 190
      ];
    };
    canvas.onpointerdown = (e) => {
      const [x, y] = point(e);
      const nearest = draft.stems.map((s) => Math.hypot(x - s.x, y - s.y + 10));
      const distance = Math.min(...nearest);
      if (distance > 50) return;
      active = nearest.lastIndexOf(distance);
      grip = [x - draft.stems[active].x, y - draft.stems[active].y];
      canvas.setPointerCapture(e.pointerId);
      paint();
    };
    canvas.onpointermove = (e) => {
      if (!canvas.hasPointerCapture(e.pointerId) || !grip) return;
      const [x, y] = point(e);
      manual = true;
      draft.stems[active].x = Math.max(-126, Math.min(126, Math.round(x - grip[0])));
      draft.stems[active].y = Math.max(-115, Math.min(16, Math.round(y - grip[1])));
      paint();
    };
    canvas.onlostpointercapture = () => render();
    const list = el('div', { class: 'stock' });
    const used = {};
    for (const s of draft.stems) used[s.id] = (used[s.id] || 0) + 1;
    for (const f of FLOWERS.slice().sort((a, b) => (state.stock[b.id] || 0) - (state.stock[a.id] || 0))) {
      const left = (state.stock[f.id] || 0) - (used[f.id] || 0);
      const b = button(f.name + ' ×' + left, () => {
        const j = draft.stems.length;
        draft.stems.push({ id: f.id, x: Math.round(100 * Math.sin(j * 2.4)), y: -70 + (j % 3) * 31, angle: 0 });
        active = j;
        if (!manual) arrange(mode);
        else render();
      });
      b.disabled = !left || draft.stems.length >= 15;
      b.style.borderBottom = '5px solid ' + f.palette.petal;
      list.append(b);
    }
    const range = (label, key, min, max) =>
      el(
        'label',
        {},
        label,
        el('input', {
          type: 'range',
          min,
          max,
          value: draft.stems[active]?.[key] ?? 0,
          oninput: (e) => {
            if (active >= 0) {
              manual = true;
              draft.stems[active][key] = +e.target.value;
              paint();
            }
          }
        })
      );
    const name = el('input', {
      value: draft.name,
      maxLength: 18,
      'aria-label': '花束名称',
      oninput: (e) => (draft.name = e.target.value)
    });
    tools.append(
      button((mode === 0 ? '✓ ' : '') + '扇形模板', () => arrange(0)),
      button((mode === 1 ? '✓ ' : '') + '圆形模板', () => arrange(1)),
      pages(list, 6, page),
      button('包装纸', () => {
        draft.paper = (draft.paper + 1) % 4;
        paint();
      }),
      button('丝带', () => {
        draft.ribbon = (draft.ribbon + 1) % 4;
        paint();
      })
    );
    if (active >= 0)
      tools.append(
        button('切换花枝 ' + (active + 1), () => {
          active = (active + 1) % draft.stems.length;
          render();
        }),
        button('移除', () => {
          draft.stems.splice(active, 1);
          active = draft.stems.length - 1;
          render();
        }),
        el('div', {}, range('左右', 'x', -126, 126), range('高度', 'y', -115, 16), range('旋转', 'angle', -60, 60))
      );
    const summary = Object.entries(used)
      .map(([id, n]) => getFlower(id).name + '×' + n)
      .join(' ');
    tools.append(
      name,
      el('p', {}, summary ? '将消耗 ' + summary + '，制作后不可拆回。' : '先收获鲜花，再点选花朵。关闭取消制作。')
    );
    const finish = button('确认制作', () => {
      draft.date = new Date().toLocaleDateString('zh-CN');
      if (!draft.name.trim()) draft.name = '我的花束';
      if (!make(state, draft)) return;
      save();
      manual = false;
      book = 0;
      active = -1;
      draft = { ...draft, id: crypto.randomUUID?.() ?? Date.now().toString(36), name: '我的花束', stems: [] };
      render(true);
    });
    finish.disabled = !summary;
    tools.append(finish);
  }
  render();
  return root;
}
