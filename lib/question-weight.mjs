/**
 * 题目出题权重（纯函数，服务端与测试共用）。
 * 初始权重 1.0：答对降权、答错提权，权重限制在 [MIN_WEIGHT, MAX_WEIGHT]。
 * 调整手感只需改这里的常量。
 */
export const INITIAL_WEIGHT = 1;
export const CORRECT_FACTOR = 0.6;
export const WRONG_FACTOR = 2;
export const MIN_WEIGHT = 0.2;
export const MAX_WEIGHT = 6;
export const PRECISION = 2;

function roundTo(value, digits = PRECISION) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clampWeight(value) {
  return Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, value));
}

/**
 * 规整权重：非有限数或 ≤0 回退到初始权重，否则限制到范围内并保留两位小数。
 */
export function normalizeWeight(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return INITIAL_WEIGHT;
  }
  return roundTo(clampWeight(value));
}

/**
 * 根据本次答对/答错计算新权重。
 */
export function nextWeight(current, correct) {
  const base = normalizeWeight(current);
  if (correct === true) {
    return roundTo(clampWeight(base * CORRECT_FACTOR));
  }
  return roundTo(clampWeight(base * WRONG_FACTOR));
}
