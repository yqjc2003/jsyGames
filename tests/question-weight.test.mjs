import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_WEIGHT,
  MAX_WEIGHT,
  MIN_WEIGHT,
  nextWeight,
  normalizeWeight
} from '../lib/question-weight.mjs';

test('nextWeight：答错逐级提权并封顶', () => {
  assert.equal(nextWeight(INITIAL_WEIGHT, false), 2);
  assert.equal(nextWeight(2, false), 4);
  assert.equal(nextWeight(4, false), 6);
  assert.equal(nextWeight(6, false), MAX_WEIGHT);
  assert.equal(nextWeight(5, false), MAX_WEIGHT);
});

test('nextWeight：答对逐级降权并保底', () => {
  assert.equal(nextWeight(1, true), 0.6);
  assert.equal(nextWeight(0.6, true), 0.36);
  assert.equal(nextWeight(0.36, true), 0.22);
  assert.equal(nextWeight(0.22, true), MIN_WEIGHT);
  assert.equal(nextWeight(0.2, true), MIN_WEIGHT);
  assert.equal(nextWeight(0.25, true), MIN_WEIGHT);
});

test('nextWeight：非法 current 兜底为初始权重，结果保留两位小数', () => {
  assert.equal(nextWeight(undefined, false), 2);
  assert.equal(nextWeight(0, true), 0.6);
  assert.equal(nextWeight(-3, false), 2);
  assert.equal(nextWeight(NaN, true), 0.6);
  assert.equal(nextWeight(Infinity, false), 2);
  assert.equal(nextWeight(3, true), 1.8);
  assert.equal(nextWeight(1.111, false), 2.22);
});

test('normalizeWeight：边界与非法值', () => {
  assert.equal(normalizeWeight(1), 1);
  assert.equal(normalizeWeight(0.37), 0.37);
  assert.equal(normalizeWeight(99), MAX_WEIGHT);
  assert.equal(normalizeWeight(0.01), MIN_WEIGHT);
  assert.equal(normalizeWeight(0), INITIAL_WEIGHT);
  assert.equal(normalizeWeight(-1), INITIAL_WEIGHT);
  assert.equal(normalizeWeight(NaN), INITIAL_WEIGHT);
  assert.equal(normalizeWeight(Infinity), INITIAL_WEIGHT);
  assert.equal(normalizeWeight('2'), INITIAL_WEIGHT);
  assert.equal(normalizeWeight(null), INITIAL_WEIGHT);
  assert.equal(normalizeWeight(1.234), 1.23);
});
