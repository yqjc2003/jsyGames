/**
 * 老师点名纯函数逻辑（无 DOM，可在 Node 中单测）。
 */
import { randInt, shuffle } from '../../core/rng.js';
import { createQuestionDeck } from '../../core/question-pool.js';
import { STUDENT_COUNT } from './students.js';

export const ROUND_SIZE = 5;
export const RAISE_MIN = 3;
export const RAISE_MAX = 5;

/**
 * 从题库抽一局题，并确定每题：
 * - label：'correct' 表示该同学答对，'wrong' 表示答错；整局尽量混合两种结果。
 * - studentAnswerIndex：同学选择的选项下标。
 * - raising：举手学生的下标（3–5 人，不重复）。
 */
export function createRound(questions, options = {}) {
  const { grade, subject, count = ROUND_SIZE, rng = Math.random, studentCount = STUDENT_COUNT } = options;
  const pool = (Array.isArray(questions) ? questions : []).filter(
    (question) => question && question.grade === grade && question.subject === subject
  );
  const requested = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : ROUND_SIZE;
  const actualCount = Math.min(requested, pool.length);

  if (actualCount === 0) {
    return {
      grade,
      subject,
      count: 0,
      requestedCount: requested,
      poolSize: pool.length,
      items: []
    };
  }

  const deck = createQuestionDeck(pool, { grade, subject, subjects: [subject], rng });
  const picked = [];
  for (let index = 0; index < actualCount; index += 1) {
    const question = deck.next(subject);
    if (!question) break;
    picked.push(question);
  }

  let correctCount;
  if (actualCount === 1) {
    correctCount = rng() < 0.5 ? 1 : 0;
  } else if (actualCount === 2) {
    // 保证答对和答错两种判定都出现。
    correctCount = 1;
  } else {
    const maxCorrect = Math.min(3, actualCount - 1);
    const minCorrect = Math.min(2, maxCorrect);
    correctCount = randInt(rng, minCorrect, maxCorrect);
  }

  const labels = shuffle(
    [
      ...Array.from({ length: correctCount }, () => 'correct'),
      ...Array.from({ length: actualCount - correctCount }, () => 'wrong')
    ],
    rng
  );

  const totalStudents = Math.max(1, Math.floor(studentCount));
  const raiseMax = Math.min(RAISE_MAX, totalStudents);
  const raiseMin = Math.min(RAISE_MIN, raiseMax);
  const allStudentIndexes = Array.from({ length: totalStudents }, (_, index) => index);

  const items = picked.map((question, index) => {
    const label = labels[index];
    const studentAnswerIndex = answerQuestion(question, label, rng);
    const raiseCount = randInt(rng, raiseMin, raiseMax);
    const raising = shuffle(allStudentIndexes, rng)
      .slice(0, raiseCount)
      .sort((a, b) => a - b);
    return {
      index,
      question,
      label,
      studentAnswerIndex,
      raising
    };
  });

  return {
    grade,
    subject,
    count: actualCount,
    requestedCount: requested,
    poolSize: pool.length,
    items
  };
}

/**
 * 生成同学所选的选项下标：答对选正确项；答错从非正确项中随机选一个。
 */
export function answerQuestion(question, label, rng = Math.random) {
  const options = Array.isArray(question?.options) ? question.options : [];
  const answer = Number.isInteger(question?.answer) ? question.answer : 0;
  if (label === 'correct') return answer;

  const candidates = [];
  for (let index = 0; index < options.length; index += 1) {
    if (index !== answer) candidates.push(index);
  }
  if (candidates.length === 0) return answer;
  const pick = Math.min(candidates.length - 1, Math.floor(rng() * candidates.length));
  return candidates[pick];
}

/**
 * 玩家点击“答对了/答错了”后的判定。
 */
export function judge(playerSaysCorrect, label) {
  const studentWasCorrect = label === 'correct';
  return {
    judgedRight: Boolean(playerSaysCorrect) === studentWasCorrect,
    studentWasCorrect
  };
}

/**
 * 汇总整局结果：5 对“火眼金睛的老师！”，3–4 对“很不错的老师”，0–2 对“再听一节课吧”。
 * 不足 5 题时按正确率映射到同样的三档。
 */
export function summarizeRound(results) {
  const list = Array.isArray(results) ? results : [];
  const total = list.length;
  const correct = list.filter((item) => item && item.judgedRight).length;
  const ratio = total > 0 ? correct / total : 0;

  let band;
  let message;
  if (total === 0) {
    band = 'tryAgain';
    message = '再听一节课吧';
  } else if (correct === total) {
    band = 'excellent';
    message = '火眼金睛的老师！';
  } else if (ratio >= 0.6) {
    band = 'good';
    message = '很不错的老师';
  } else {
    band = 'tryAgain';
    message = '再听一节课吧';
  }

  return { correct, total, ratio, band, message };
}
