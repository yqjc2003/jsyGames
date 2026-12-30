/**
 * 题库读取与统一抽题（纯逻辑，可在 Node 中单测）。
 * 所有涉及答题的游戏都用它从 /data/questions.json（SQLite 实时视图）抽题：
 * - 按年级 + 科目过滤后，科目之间轮换；
 * - 科目内部按权重随机、当前一轮内不重复抽取；
 * - 当前题池整池出完一轮后自动重洗继续，尽量不连续出同一题。
 */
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

function editionMatches(question, editions) {
  if (!editions || typeof editions !== 'object') return true;
  const wanted = editions[question.subject] ?? 'rjb';
  const actual = question.edition ?? 'rjb';
  return actual === wanted;
}

/**
 * 按年级、科目与教材版本筛选题目。
 * editions 省略时不过滤版本；题目缺 edition 字段按默认 rjb 处理。
 */
export function filterQuestions(questions, grade, subjects = SUBJECTS, editions = null) {
  const allowed = new Set(subjects);
  return (Array.isArray(questions) ? questions : []).filter(
    (question) =>
      question &&
      question.grade === grade &&
      allowed.has(question.subject) &&
      editionMatches(question, editions)
  );
}

function weightOf(question) {
  const weight = question?.weight;
  return typeof weight === 'number' && Number.isFinite(weight) && weight > 0 ? weight : 1;
}

/**
 * 创建一个可无限出题的统一题池：
 * - next() 按科目轮换出题（语文 → 数学 → 英语 → …，起始科目随机）；
 * - next('math') 优先出指定科目（该科当前无未抽题时退回轮换）；
 * - 每个科目内按题目 weight 加权随机，当前一轮不重复；
 * - 整池出完一轮后自动清空已用记录重洗，并避免与上一题连续重复。
 */
export function createQuestionDeck(questions, options = {}) {
  const { grade, subjects = SUBJECTS, editions = null, rng = Math.random } = options;
  const requested = Array.isArray(subjects) ? subjects : SUBJECTS;
  const active = SUBJECTS.filter((subject) => requested.includes(subject));
  const list = Array.isArray(questions) ? questions : [];
  const source = {};
  for (const subject of active) {
    source[subject] = list.filter(
      (question) =>
        question &&
        question.grade === grade &&
        question.subject === subject &&
        editionMatches(question, editions)
    );
  }
  const used = new Set();
  let lastKey = null;
  let cursor = active.length > 0 ? Math.floor(rng() * active.length) % active.length : 0;

  function keyOf(question) {
    return question.id ?? `${question.subject}|${question.stem}`;
  }

  function candidatesFor(subject) {
    const pool = source[subject] ?? [];
    return pool.filter((question) => !used.has(keyOf(question)));
  }

  function totalCount() {
    return active.reduce((sum, subject) => sum + (source[subject]?.length ?? 0), 0);
  }

  function drawWeighted(subject) {
    let candidates = candidatesFor(subject);
    if (candidates.length === 0) return null;
    if (candidates.length > 1 && lastKey !== null) {
      const withoutLast = candidates.filter((question) => keyOf(question) !== lastKey);
      if (withoutLast.length > 0) candidates = withoutLast;
    }
    let total = 0;
    for (const question of candidates) total += weightOf(question);
    let r = rng() * total;
    let picked = candidates[candidates.length - 1];
    for (const question of candidates) {
      r -= weightOf(question);
      if (r < 0) {
        picked = question;
        break;
      }
    }
    used.add(keyOf(picked));
    lastKey = keyOf(picked);
    return picked;
  }

  function pickSubject(preferredSubject) {
    if (
      preferredSubject &&
      source[preferredSubject]?.length > 0 &&
      candidatesFor(preferredSubject).length > 0
    ) {
      return preferredSubject;
    }
    for (let step = 0; step < active.length; step += 1) {
      const subject = active[(cursor + step) % active.length];
      if (candidatesFor(subject).length > 0) {
        cursor = (cursor + step + 1) % active.length;
        return subject;
      }
    }
    return null;
  }

  return {
    grade,
    subjects: active.slice(),
    countOf(subject) {
      return source[subject]?.length ?? 0;
    },
    total() {
      return totalCount();
    },
    remaining() {
      return active.reduce((sum, subject) => sum + candidatesFor(subject).length, 0);
    },
    next(preferredSubject) {
      if (active.length === 0) return null;
      let subject = pickSubject(preferredSubject);
      if (!subject) {
        if (totalCount() === 0) return null;
        used.clear();
        subject = pickSubject(preferredSubject);
        if (!subject) return null;
      }
      return drawWeighted(subject);
    }
  };
}

/**
 * 把一次作答结果上报服务端更新权重；不阻塞 UI，失败静默。
 * 成功时把新权重写回 question.weight，让题池下一轮加权立即生效。
 */
export async function reportQuestionResult(question, correct) {
  const id = question?.id;
  if (typeof id !== 'string' || id.trim() === '') return null;
  if (typeof fetch !== 'function') return null;
  try {
    const response = await fetch('/api/question-result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, correct: Boolean(correct) })
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (data && typeof data.weight === 'number' && Number.isFinite(data.weight)) {
      question.weight = data.weight;
    }
    return data;
  } catch {
    return null;
  }
}
