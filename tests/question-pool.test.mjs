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

test('抽题池：next(subject) 优先出指定科目，当前科目抽完后退回轮换', () => {
  const deck = createQuestionDeck(makeQuestions(), { grade: 3, rng: mulberry32(3) });
  const firstFour = Array.from({ length: 4 }, () => deck.next('english'));
  assert.ok(firstFour.every((question) => question && question.subject === 'english'));
  assert.equal(new Set(firstFour.map((question) => question.id)).size, 4, '指定科目一轮内不重复');
  const fifth = deck.next('english');
  assert.ok(fifth && ['math', 'chinese'].includes(fifth.subject), '英语抽完后应退回轮换其他科目');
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
  assert.equal(deck.remaining(), 0);
  assert.equal(deck.next(), null);
  const empty = createQuestionDeck([], { grade: 3 });
  assert.equal(empty.next(), null);
  assert.equal(empty.next('math'), null);
});

test('抽题池：权重高的题更容易被先抽到，缺省或非法权重按 1 处理', () => {
  const heavy = { id: 'heavy', subject: 'math', grade: 3, stem: 'heavy', options: ['A', 'B'], answer: 0, weight: 10 };
  const light = { id: 'light', subject: 'math', grade: 3, stem: 'light', options: ['A', 'B'], answer: 0, weight: 1 };
  let heavyFirst = 0;
  const totalRuns = 400;
  for (let seed = 1; seed <= totalRuns; seed += 1) {
    const deck = createQuestionDeck([heavy, light], {
      grade: 3,
      subjects: ['math'],
      rng: mulberry32(seed * 17)
    });
    if (deck.next().id === 'heavy') heavyFirst += 1;
  }
  assert.ok(heavyFirst > totalRuns * 0.7, `权重 10 的题应明显更常先被抽到（实际 ${heavyFirst}/${totalRuns}）`);

  const oddWeights = [
    { id: 'a', subject: 'math', grade: 3, stem: 'a', options: ['A', 'B'], answer: 0 },
    { id: 'b', subject: 'math', grade: 3, stem: 'b', options: ['A', 'B'], answer: 0, weight: 0 },
    { id: 'c', subject: 'math', grade: 3, stem: 'c', options: ['A', 'B'], answer: 0, weight: -5 },
    { id: 'd', subject: 'math', grade: 3, stem: 'd', options: ['A', 'B'], answer: 0, weight: 'x' }
  ];
  const oddDeck = createQuestionDeck(oddWeights, { grade: 3, subjects: ['math'], rng: mulberry32(7) });
  const drawn = Array.from({ length: 4 }, () => oddDeck.next());
  assert.ok(drawn.every(Boolean));
  assert.deepEqual(drawn.map((question) => question.id).sort(), ['a', 'b', 'c', 'd']);
});

test('抽题池：一轮内抽完全部题目不重复，整池出完后自动重洗且不连续重复', () => {
  const deck = createQuestionDeck(makeQuestions(), { grade: 3, rng: mulberry32(21) });
  assert.equal(deck.remaining(), 12);
  const firstRound = [];
  for (let index = 0; index < 12; index += 1) {
    const question = deck.next();
    assert.ok(question);
    firstRound.push(question.id);
    assert.equal(deck.remaining(), 11 - index);
  }
  assert.equal(new Set(firstRound).size, 12, '一轮内不应重复');

  const nextFirst = deck.next();
  assert.ok(nextFirst);
  assert.notEqual(nextFirst.id, firstRound[firstRound.length - 1], '重洗后首题不应与上一题连续重复');
  assert.equal(deck.remaining(), 11, '重洗后已抽 1 题');

  const secondRound = [nextFirst.id];
  for (let index = 0; index < 11; index += 1) {
    const question = deck.next();
    assert.ok(question);
    secondRound.push(question.id);
  }
  assert.equal(new Set(secondRound).size, 12, '第二轮同样不重复');
  assert.deepEqual(secondRound.slice().sort(), firstRound.slice().sort(), '重洗后重新覆盖整池题目');
  assert.equal(deck.remaining(), 0);
});

test('抽题池：单科场景一轮不重复，抽完自动重洗继续', () => {
  const deck = createQuestionDeck(makeQuestions(), {
    grade: 3,
    subjects: ['math'],
    rng: mulberry32(9)
  });
  assert.equal(deck.total(), 4);
  assert.equal(deck.subjects.length, 1);
  const firstRound = Array.from({ length: 4 }, () => deck.next());
  assert.ok(firstRound.every((question) => question && question.subject === 'math'));
  assert.equal(new Set(firstRound.map((question) => question.id)).size, 4);
  assert.equal(deck.remaining(), 0);

  const again = deck.next();
  assert.ok(again && again.subject === 'math');
  assert.notEqual(again.id, firstRound[3].id, '重洗后不应连续重复上一题');
  assert.equal(deck.remaining(), 3);
});

test('抽题池：按教材版本过滤，缺省 edition 视为 rjb', () => {
  const questions = [
    ...makeQuestions(),
    { id: 'math-sjb-g3-1', subject: 'math', edition: 'sjb', grade: 3, stem: 'sjb 1', options: ['A', 'B'], answer: 0, explain: '' },
    { id: 'english-yl-g3-1', subject: 'english', edition: 'yl', grade: 3, stem: 'yl 1', options: ['A', 'B'], answer: 0, explain: '' }
  ];
  const editions = { chinese: 'rjb', math: 'sjb', english: 'yl' };
  const filtered = filterQuestions(questions, 3, ['math', 'english'], editions);
  assert.equal(filtered.length, 2);
  assert.deepEqual(filtered.map((q) => q.id).sort(), ['english-yl-g3-1', 'math-sjb-g3-1']);

  const deck = createQuestionDeck(questions, { grade: 3, editions, rng: mulberry32(3) });
  assert.equal(deck.total(), 6); // 语文 4 + 苏教数学 1 + 译林英语 1
  assert.equal(deck.countOf('math'), 1);
  assert.equal(deck.countOf('english'), 1);
  const drawn = Array.from({ length: 6 }, () => deck.next());
  assert.ok(drawn.every((q) => (q.edition ?? 'rjb') === editions[q.subject]));
});
