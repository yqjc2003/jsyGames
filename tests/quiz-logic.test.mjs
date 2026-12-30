import test from 'node:test';
import assert from 'node:assert/strict';

import { mulberry32 } from '../src/core/rng.js';
import { STUDENT_COUNT, STUDENTS } from '../src/views/quiz/students.js';
import {
  ROUND_SIZE,
  answerQuestion,
  createRound,
  judge,
  summarizeRound
} from '../src/views/quiz/logic.js';

function makeQuestion(id, overrides = {}) {
  return {
    id,
    subject: 'math',
    grade: 3,
    stem: `题目 ${id}`,
    options: ['A1', 'B1', 'C1', 'D1'],
    answer: 1,
    explain: '解析',
    ...overrides
  };
}

function makePool(subject, grade, count) {
  return Array.from({ length: count }, (_, index) =>
    makeQuestion(`${subject}-g${grade}-${String(index + 1).padStart(3, '0')}`, {
      subject,
      grade,
      stem: `${subject} ${grade} 年级第 ${index + 1} 题`,
      answer: index % 4
    })
  );
}

test('学生配置：10 名同学、姓名与外观字段完整且不重复', () => {
  assert.equal(STUDENT_COUNT, 10);
  assert.equal(STUDENTS.length, 10);
  assert.deepEqual(
    STUDENTS.map((student) => student.name),
    ['小满', '可心', '一诺', '子涵', '浩浩', '朵朵', '嘉嘉', '晨曦', '阿哲', '悦悦']
  );
  assert.equal(new Set(STUDENTS.map((student) => student.id)).size, 10);
  for (const student of STUDENTS) {
    assert.ok(student.hairColor && student.skin && student.shirt);
    assert.equal(typeof student.glasses, 'boolean');
    assert.ok(student.armSide === 1 || student.armSide === -1);
  }
});

test('createRound：按年级与科目过滤，抽 5 题且不重复', () => {
  const bank = [
    ...makePool('math', 3, 8),
    ...makePool('chinese', 3, 6),
    ...makePool('math', 4, 6),
    ...makePool('english', 3, 4)
  ];
  const round = createRound(bank, { grade: 3, subject: 'math', rng: mulberry32(101) });

  assert.equal(round.grade, 3);
  assert.equal(round.subject, 'math');
  assert.equal(round.poolSize, 8);
  assert.equal(round.count, ROUND_SIZE);
  assert.equal(round.items.length, 5);
  assert.equal(new Set(round.items.map((item) => item.question.id)).size, 5);
  for (const item of round.items) {
    assert.equal(item.question.subject, 'math');
    assert.equal(item.question.grade, 3);
    assert.ok(bank.some((q) => q.id === item.question.id));
  }
});

test('createRound：每局答对标签在 2–3 个之间，两种结果都会出现', () => {
  const bank = makePool('chinese', 3, 12);
  for (let seed = 1; seed <= 40; seed += 1) {
    const round = createRound(bank, { grade: 3, subject: 'chinese', rng: mulberry32(seed) });
    const correctCount = round.items.filter((item) => item.label === 'correct').length;
    assert.ok(correctCount === 2 || correctCount === 3, `seed=${seed} 答对数=${correctCount}`);
    assert.ok(round.items.some((item) => item.label === 'correct'));
    assert.ok(round.items.some((item) => item.label === 'wrong'));
  }
});

test('createRound：每题 3–5 人举手、不重复且下标合法', () => {
  const bank = makePool('english', 3, 12);
  for (let seed = 1; seed <= 60; seed += 1) {
    const round = createRound(bank, { grade: 3, subject: 'english', rng: mulberry32(seed * 7) });
    for (const item of round.items) {
      assert.ok(item.raising.length >= 3 && item.raising.length <= 5, `举手人数 ${item.raising.length}`);
      assert.equal(new Set(item.raising).size, item.raising.length, '举手学生不能重复');
      for (const index of item.raising) {
        assert.ok(Number.isInteger(index) && index >= 0 && index < STUDENT_COUNT);
      }
    }
  }
});

test('createRound：同学答对选正确项，答错绝不选正确项', () => {
  const bank = makePool('math', 3, 10);
  for (let seed = 1; seed <= 80; seed += 1) {
    const round = createRound(bank, { grade: 3, subject: 'math', rng: mulberry32(seed * 13) });
    for (const item of round.items) {
      const { question, label, studentAnswerIndex } = item;
      assert.ok(studentAnswerIndex >= 0 && studentAnswerIndex < question.options.length);
      if (label === 'correct') {
        assert.equal(studentAnswerIndex, question.answer);
      } else {
        assert.notEqual(studentAnswerIndex, question.answer, '答错时不能选到正确答案');
      }
    }
  }

  const question = makeQuestion('q1', { options: ['甲', '乙', '丙', '丁'], answer: 2 });
  assert.equal(answerQuestion(question, 'correct', mulberry32(1)), 2);
  const seen = new Set();
  for (let seed = 1; seed <= 50; seed += 1) {
    const picked = answerQuestion(question, 'wrong', mulberry32(seed));
    assert.notEqual(picked, 2);
    assert.ok(picked >= 0 && picked < 4);
    seen.add(picked);
  }
  assert.deepEqual([...seen].sort(), [0, 1, 3], '错误选项应覆盖所有非正确项');
});

test('createRound：题池不足时全部抽取，2 题必然一对一错，1 题随机，空池返回空局', () => {
  const pool2 = makePool('math', 3, 2);

  let mixedSeen = false;
  for (let seed = 1; seed <= 20; seed += 1) {
    const round = createRound(pool2, { grade: 3, subject: 'math', rng: mulberry32(seed) });
    assert.equal(round.count, 2);
    assert.equal(round.items.length, 2);
    assert.equal(round.poolSize, 2);
    const labels = round.items.map((item) => item.label).sort();
    assert.deepEqual(labels, ['correct', 'wrong'], '2 题时应保证一题答对、一题答错');
    mixedSeen = true;
  }
  assert.equal(mixedSeen, true);

  const pool1 = makePool('math', 3, 1);
  const labelsSingle = new Set();
  for (let seed = 1; seed <= 40; seed += 1) {
    const round = createRound(pool1, { grade: 3, subject: 'math', rng: mulberry32(seed) });
    assert.equal(round.count, 1);
    assert.equal(round.items.length, 1);
    labelsSingle.add(round.items[0].label);
  }
  assert.deepEqual([...labelsSingle].sort(), ['correct', 'wrong'], '单题局应随机出现答对/答错');

  const empty = createRound(pool1, { grade: 4, subject: 'math', rng: mulberry32(1) });
  assert.equal(empty.count, 0);
  assert.equal(empty.poolSize, 0);
  assert.deepEqual(empty.items, []);

  const emptyBank = createRound([], { grade: 3, subject: 'math', rng: mulberry32(1) });
  assert.equal(emptyBank.count, 0);
  assert.equal(emptyBank.items.length, 0);
});

test('createRound：带 weight 的题池仍不重复，标签与举手规则不变', () => {
  const bank = makePool('math', 3, 10).map((question, index) => ({
    ...question,
    weight: index === 0 ? 6 : index < 4 ? 1 : 0.2
  }));
  for (let seed = 1; seed <= 30; seed += 1) {
    const round = createRound(bank, { grade: 3, subject: 'math', rng: mulberry32(seed * 29) });
    assert.equal(round.count, ROUND_SIZE);
    assert.equal(round.poolSize, 10);
    assert.equal(new Set(round.items.map((item) => item.question.id)).size, ROUND_SIZE, '同一局不能重复抽题');
    const correctCount = round.items.filter((item) => item.label === 'correct').length;
    assert.ok(correctCount === 2 || correctCount === 3, `seed=${seed} 答对数=${correctCount}`);
    for (const item of round.items) {
      assert.ok(item.raising.length >= 3 && item.raising.length <= 5);
      assert.equal(new Set(item.raising).size, item.raising.length);
      if (item.label === 'correct') assert.equal(item.studentAnswerIndex, item.question.answer);
      else assert.notEqual(item.studentAnswerIndex, item.question.answer);
    }
  }
});

test('judge：判定与同学实际对错比较', () => {
  assert.deepEqual(judge(true, 'correct'), { judgedRight: true, studentWasCorrect: true });
  assert.deepEqual(judge(false, 'correct'), { judgedRight: false, studentWasCorrect: true });
  assert.deepEqual(judge(true, 'wrong'), { judgedRight: false, studentWasCorrect: false });
  assert.deepEqual(judge(false, 'wrong'), { judgedRight: true, studentWasCorrect: false });
});

test('summarizeRound：5 对 / 3–4 对 / 0–2 对与评语分档', () => {
  const make = (total, correct) =>
    Array.from({ length: total }, (_, index) => ({ judgedRight: index < correct }));

  const full = summarizeRound(make(5, 5));
  assert.equal(full.correct, 5);
  assert.equal(full.total, 5);
  assert.equal(full.band, 'excellent');
  assert.equal(full.message, '火眼金睛的老师！');

  for (const correct of [3, 4]) {
    const result = summarizeRound(make(5, correct));
    assert.equal(result.correct, correct);
    assert.equal(result.band, 'good');
    assert.equal(result.message, '很不错的老师');
  }

  for (const correct of [0, 1, 2]) {
    const result = summarizeRound(make(5, correct));
    assert.equal(result.correct, correct);
    assert.equal(result.band, 'tryAgain');
    assert.equal(result.message, '再听一节课吧');
  }

  const empty = summarizeRound([]);
  assert.equal(empty.total, 0);
  assert.equal(empty.correct, 0);
  assert.equal(empty.band, 'tryAgain');
  assert.equal(empty.message, '再听一节课吧');

  // 不足 5 题时按正确率映射：2/2 全对 → 火眼金睛；1/2 → 再听；2/3 → 很不错
  assert.equal(summarizeRound(make(2, 2)).band, 'excellent');
  assert.equal(summarizeRound(make(2, 1)).band, 'tryAgain');
  assert.equal(summarizeRound(make(3, 2)).band, 'good');
});
