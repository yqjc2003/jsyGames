/**
 * 题库字段定义与校验（纯 Node，无 DOM 依赖）。
 */

export const SUBJECTS = ['chinese', 'math', 'english'];
export const SUBJECT_LABELS = {
  chinese: '语文',
  math: '数学',
  english: '英语'
};
/**
 * 教材版本：rjb = 人教/统编版（默认，兼容旧题），sjb = 苏教版，yl = 译林版。
 * 不同科目可选的版本不同：语文统一统编版；数学 rjb/sjb；英语 rjb/yl。
 */
export const EDITIONS = ['rjb', 'sjb', 'yl'];
export const EDITION_LABELS = {
  rjb: '人教 / 统编版',
  sjb: '苏教版',
  yl: '译林版'
};
export const DEFAULT_EDITION = 'rjb';
export const EDITIONS_BY_SUBJECT = {
  chinese: ['rjb'],
  math: ['rjb', 'sjb'],
  english: ['rjb', 'yl']
};
export const GRADES = [1, 2, 3, 4, 5, 6];
export const GRADE_LABELS = {
  1: '一年级',
  2: '二年级',
  3: '三年级',
  4: '四年级',
  5: '五年级',
  6: '六年级'
};

export const OPTIONS_MIN = 2;
export const OPTIONS_MAX = 6;

/**
 * 题干 / 选项去空白、全角转半角、转小写后的规范化形式。
 * 用于查重与选项去重。
 */
export function normalizeStem(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, '');
}

export function normalizeOption(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeEdition(value) {
  return EDITIONS.includes(value) ? value : DEFAULT_EDITION;
}

export function duplicateKey(question) {
  const edition = normalizeEdition(question?.edition);
  return `${question.subject}|${edition}|${question.grade}|${normalizeStem(question.stem)}`;
}

/**
 * 题目 ID 前缀：默认版本保持旧格式 {subject}-g{grade}-，
 * 其他版本用 {subject}-{edition}-g{grade}- 以便同科多版本并存。
 */
export function idPrefix({ subject, grade, edition }) {
  const ed = normalizeEdition(edition);
  return ed === DEFAULT_EDITION ? `${subject}-g${grade}-` : `${subject}-${ed}-g${grade}-`;
}

/**
 * 校验单道题目的结构。不修改入参。
 * @returns {{valid: boolean, errors: string[], warnings: string[]}}
 */
export function validateQuestion(raw) {
  const errors = [];
  const warnings = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, errors: ['题目必须是对象'], warnings };
  }

  if (!SUBJECTS.includes(raw.subject)) {
    errors.push(`subject 必须是 ${SUBJECTS.join(' / ')} 之一`);
  }

  if (!Number.isInteger(raw.grade) || raw.grade < 1 || raw.grade > 6) {
    errors.push('grade 必须是 1–6 的整数');
  }

  if (raw.edition !== undefined && raw.edition !== null && !EDITIONS.includes(raw.edition)) {
    errors.push(`edition 必须是 ${EDITIONS.join(' / ')} 之一`);
  } else if (
    raw.edition !== undefined &&
    raw.edition !== null &&
    EDITIONS_BY_SUBJECT[raw.subject] &&
    !EDITIONS_BY_SUBJECT[raw.subject].includes(raw.edition)
  ) {
    errors.push(`科目 ${raw.subject} 不支持教材版本 ${raw.edition}`);
  }

  if (typeof raw.stem !== 'string' || raw.stem.trim() === '') {
    errors.push('stem 必须是非空字符串');
  }

  if (!Array.isArray(raw.options)) {
    errors.push('options 必须是数组');
  } else {
    if (raw.options.length < OPTIONS_MIN || raw.options.length > OPTIONS_MAX) {
      errors.push(`options 长度必须在 ${OPTIONS_MIN}–${OPTIONS_MAX} 之间`);
    }
    const normalizedOptions = [];
    let optionTextValid = true;
    for (const option of raw.options) {
      if (typeof option !== 'string' || option.trim() === '') {
        optionTextValid = false;
        break;
      }
      normalizedOptions.push(normalizeOption(option));
    }
    if (!optionTextValid) {
      errors.push('options 中每一项都必须是非空字符串');
    } else if (normalizedOptions.length >= OPTIONS_MIN) {
      const uniqueCount = new Set(normalizedOptions).size;
      if (uniqueCount < 2) {
        errors.push('options 去重后至少需要 2 个不同选项');
      } else if (uniqueCount !== normalizedOptions.length) {
        warnings.push('options 中存在重复选项');
      }
    }
  }

  if (!Number.isInteger(raw.answer)) {
    errors.push('answer 必须是整数（正确选项的下标，从 0 开始）');
  } else if (Array.isArray(raw.options)) {
    if (raw.answer < 0 || raw.answer >= raw.options.length) {
      errors.push(`answer 必须在 0 到 ${Math.max(0, raw.options.length - 1)} 之间`);
    }
  }

  if (raw.explain === undefined || raw.explain === null) {
    warnings.push('explain 为空，建议补充解析（不阻断保存）');
  } else if (typeof raw.explain !== 'string') {
    errors.push('explain 必须是字符串');
  } else if (raw.explain.trim() === '') {
    warnings.push('explain 为空，建议补充解析（不阻断保存）');
  }

  if (raw.id !== undefined && raw.id !== null) {
    if (typeof raw.id !== 'string' || raw.id.trim() === '') {
      errors.push('id 如果提供，必须是非空字符串');
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * 把已通过校验的题目整理成入库结构（不传 id 时保留 undefined）。
 */
export function cleanQuestion(raw, id) {
  const clean = {
    id: id ?? (typeof raw.id === 'string' ? raw.id.trim() : ''),
    subject: raw.subject,
    edition: normalizeEdition(raw.edition),
    grade: raw.grade,
    stem: raw.stem.trim(),
    options: raw.options.map((option) => option.trim()),
    answer: raw.answer,
    explain: typeof raw.explain === 'string' ? raw.explain.trim() : ''
  };
  return clean;
}

/**
 * 生成下一个题目 ID：默认版本 {subject}-g{grade}-{3 位序号}，
 * 其他版本 {subject}-{edition}-g{grade}-{3 位序号}。
 * 取同前缀现有最大序号 + 1。
 */
export function nextQuestionId(existingQuestions, { subject, grade, edition }) {
  const prefix = idPrefix({ subject, grade, edition });
  let max = 0;
  for (const question of existingQuestions) {
    const id = question && question.id;
    if (typeof id !== 'string' || !id.startsWith(prefix)) continue;
    const suffix = id.slice(prefix.length);
    if (!/^\d+$/.test(suffix)) continue;
    const value = Number(suffix);
    if (Number.isSafeInteger(value) && value > max) max = value;
  }
  return `${prefix}${String(max + 1).padStart(3, '0')}`;
}
