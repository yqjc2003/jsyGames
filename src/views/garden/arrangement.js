import { getFlower } from './flowers.js';
export const papers = ['#ec9fa2', '#85c8ae', '#a69cd5', '#eab673'];
export function validStem(s) {
  return (
    s &&
    Boolean(getFlower(s.id)) &&
    ['x', 'y', 'angle'].every((k) => Number.isFinite(s[k]) && Math.abs(s[k]) <= 180)
  );
}
export function make(state, draft) {
  if (
    !Array.isArray(draft?.stems) ||
    !draft.stems.length ||
    draft.stems.length > 15 ||
    !draft.stems.every(validStem) ||
    state.books.some((b) => b.id === draft.id)
  )
    return false;
  const stock = { ...state.stock };
  for (const { id } of draft.stems) {
    if (!stock[id]) return false;
    stock[id]--;
  }
  state.stock = stock;
  state.books.unshift(structuredClone(draft));
  state.display = draft.id;
  return true;
}
