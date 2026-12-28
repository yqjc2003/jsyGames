/**
 * 题库读取与混合抽题（纯逻辑，可在 Node 中单测）。
 * 四个新玩法都用它从 /data/questions.json（SQLite 实时视图）抽题：
 * 每道题按科目轮换出现，某一科题池用完后自动重洗，尽量不连续出同一题。
 */
import { shuffle } from './rng.js';

export const SUBJECTS = ['chinese', 'math', 'english'];

/**
 * 从服务器读取只读题库视图（SQLite 实时生成，no-store）。
 */
export async function loadQuestionBank() {
  if (typeof fetch !== 'function') throw new Error('当前环境不支持读取题库');
  const response = await fetch('/data/questions.json', { cache: 'no-store' });
  if (!response.ok) throw new Error(`题库读取失败（HTTP ${response.status}）`);
  const data = await response.json();
  return Array.isArray(data?.questions) ? data.questions : [];
}

/**
 * 仅按年级与科目筛选题目。
 */
export function filterQuestions(questions, grade, subjects = SUBJECTS) {
  const allowed = new Set(subjects);
  return (Array.isArray(questions) ? questions : []).filter(
    (question) => question && question.grade === grade && allowed.has(question.subject)
  );
}

/**
 * 创建一个可无限出题的混合题池：
 * - next() 按科目轮换出题（语文 → 数学 → 英语 → …，起始科目随机）；
 * - next('math') 优先出指定科目（该科无题时退回轮换）；
 * - 每科内部乱序，用完后重洗，并避免与上一题重复。
 */
export function createQuestionDeck(questions, options = {}) {
  const { grade, subjects = SUBJECTS, rng = Math.random } = options;
  const active = SUBJECTS.filter((subject) => subjects.includes(subject));
  const source = {};
  const pools = {};
  for (const subject of active) {
    source[subject] = (Array.isArray(questions) ? questions : []).filter(
      (question) => question && question.grade === grade && question.subject === subject
    );
    pools[subject] = [];
  }
  let lastKey = null;
  let cursor = active.length > 0 ? Math.floor(rng() * active.length) % active.length : 0;

  function keyOf(question) {
    return question.id ?? `${question.subject}|${question.stem}`;
  }

  function drawFrom(subject) {
    let pool = pools[subject];
    if (pool.length === 0) {
      pool = shuffle(source[subject], rng);
      if (pool.length > 1 && lastKey !== null && keyOf(pool[0]) === lastKey) {
        [pool[0], pool[1]] = [pool[1], pool[0]];
      }
      pools[subject] = pool;
    }
    const question = pool.shift() ?? null;
    if (question) lastKey = keyOf(question);
    return question;
  }

  return {
    grade,
    subjects: active.slice(),
    countOf(subject) {
      return source[subject]?.length ?? 0;
    },
    total() {
      return active.reduce((sum, subject) => sum + (source[subject]?.length ?? 0), 0);
    },
    next(preferredSubject) {
      if (preferredSubject && source[preferredSubject]?.length > 0) {
        return drawFrom(preferredSubject);
      }
      for (let step = 0; step < active.length; step += 1) {
        const subject = active[(cursor + step) % active.length];
        if (source[subject].length > 0) {
          cursor = (cursor + step + 1) % active.length;
          return drawFrom(subject);
        }
      }
      return null;
    }
  };
}
