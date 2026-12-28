import test from 'node:test';
import assert from 'node:assert/strict';
import { createQuestionDeck, filterQuestions } from '../src/core/question-pool.js';
import { mulberry32 } from '../src/core/rng.js';

function makeQuestions() {
  const list = [];
  for (const subject of ['chinese', 'math', 'english']) {
    for (let i = 1; i <= 4; i += 1) {
      list.push({ id: `${subject}-g3-${i}`, subject, grade: 3, stem: `${subject} ${i}`, options: ['A', 'B'], answer: 0, explain: '' });
    }
    list.push({ id: `${subject}-g4-1`, subject, grade: 4, stem: `${subject} 4`, options: ['A', 'B'], answer: 0, explain: '' });
  }
  return list;
}

test('抽题池：只抽指定年级与科目的题', () => {
  const questions = makeQuestions();
  const filtered = filterQuestions(questions, 3);
  assert.equal(filtered.length, 12);
  assert.ok(filtered.every((q) => q.grade === 3));
  const mathOnly = filterQuestions(questions, 3, ['math']);
  assert.equal(mathOnly.length, 4);
  assert.ok(mathOnly.every((q) => q.subject === 'math'));
});

test('抽题池：按科目轮换出题，三科均衡出现', () => {
  const deck = createQuestionDeck(makeQuestions(), { grade: 3, rng: mulberry32(7) });
  assert.equal(deck.total(), 12);
  assert.equal(deck.countOf('chinese'), 4);
  assert.equal(deck.countOf('math'), 4);
  assert.equal(deck.countOf('english'), 4);
  const seq = Array.from({ length: 9 }, () => deck.next());
  assert.ok(seq.every(Boolean));
  for (const window of [seq.slice(0, 3), seq.slice(3, 6), seq.slice(6, 9)]) {
    assert.deepEqual(new Set(window.map((q) => q.subject)), new Set(['chinese', 'math', 'english']));
  }
});

test('抽题池：题池用完后重洗继续出题，且不连续重复同一题', () => {
  const deck = createQuestionDeck(makeQuestions(), { grade: 3, rng: mulberry32(11) });
  const seen = [];
  for (let i = 0; i < 60; i += 1) {
    const question = deck.next();
    assert.ok(question);
    assert.equal(question.grade, 3);
    if (seen.length > 0) assert.notEqual(question.id, seen[seen.length - 1].id, '连续两题不应相同');
    seen.push(question.id);
  }
  // 每科 4 题，48 次以后各科至少完整出现若干轮
  for (const subject of ['chinese', 'math', 'english']) {
    assert.ok(seen.filter((id) => id.startsWith(subject)).length >= 16);
  }
});

test('抽题池：next(subject) 优先出指定科目，无题时退回轮换', () => {
  const deck = createQuestionDeck(makeQuestions(), { grade: 3, rng: mulberry32(3) });
  for (let i = 0; i < 6; i += 1) {
    const question = deck.next('english');
    assert.equal(question.subject, 'english');
  }
  const fallback = createQuestionDeck(
    [
      { id: 'm1', subject: 'math', grade: 3, stem: 'm', options: ['A', 'B'], answer: 0 },
      { id: 'c1', subject: 'chinese', grade: 3, stem: 'c', options: ['A', 'B'], answer: 0 }
    ],
    { grade: 3, rng: mulberry32(5) }
  );
  const picked = fallback.next('english');
  assert.ok(['math', 'chinese'].includes(picked.subject));
});

test('抽题池：没有可用题目时返回 null', () => {
  const deck = createQuestionDeck(makeQuestions(), { grade: 6 });
  assert.equal(deck.total(), 0);
  assert.equal(deck.next(), null);
  const empty = createQuestionDeck([], { grade: 3 });
  assert.equal(empty.next(), null);
  assert.equal(empty.next('math'), null);
});
