export function pages(grid, size, position = { index: 0 }) {
  const items = [...grid.children],
    total = Math.ceil(items.length / size);
  const panel = document.createElement('div');
  panel.append(grid);
  if (total <= 1) return panel;
  const nav = document.createElement('nav');
  nav.className = 'flip';
  const label = document.createElement('strong');
  function button(text, delta) {
    const b = document.createElement('button');
    b.textContent = text;
    b.onclick = () => show(position.index + delta);
    return b;
  }
  const prev = button('‹ 上一页', -1),
    next = button('下一页 ›', 1);
  function show(i) {
    position.index = i;
    prev.disabled = i === 0;
    next.disabled = i === total - 1;
    grid.replaceChildren(...items.slice(i * size, (i + 1) * size));
    label.textContent = i + 1 + ' / ' + total;
  }
  nav.append(prev, label, next);
  panel.append(nav);
  show(Math.min(total - 1, position.index));
  return panel;
}
