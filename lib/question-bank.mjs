/**
 * 题库读写：data/questions.json 是唯一数据源。
 * Web 端只读；MCP 通过本模块写入；写入使用同目录临时文件 + rename 原子替换。
 */
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SUBJECTS,
  GRADES,
  cleanQuestion,
  duplicateKey,
  nextQuestionId,
  validateQuestion
} from './question-schema.mjs';

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(MODULE_DIR, '..');

export const BANK_VERSION = 1;
export const DEFAULT_BANK_PATH = path.join(REPO_ROOT, 'data', 'questions.json');
export const DEFAULT_SEED_PATH = path.join(REPO_ROOT, 'data', 'seed-questions.json');

export class QuestionBankError extends Error {
  constructor(message, code = 'BANK_ERROR', details = null) {
    super(message);
    this.name = 'QuestionBankError';
    this.code = code;
    this.details = details;
  }
}

export function resolveBankPath(bankPath) {
  if (bankPath) return path.resolve(bankPath);
  if (process.env.JSYGAMES_BANK) return path.resolve(process.env.JSYGAMES_BANK);
  return DEFAULT_BANK_PATH;
}

export function resolveSeedPath(seedPath) {
  if (seedPath) return path.resolve(seedPath);
  if (process.env.JSYGAMES_SEED) return path.resolve(process.env.JSYGAMES_SEED);
  return DEFAULT_SEED_PATH;
}

/* ------------------------------------------------------------------ */
/* 进程内按题库路径串行化写入，避免同一进程并发保存互相覆盖             */
/* ------------------------------------------------------------------ */

const locks = new Map();

async function withLock(key, fn) {
  const previous = locks.get(key) ?? Promise.resolve();
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const tail = previous.then(() => gate);
  locks.set(key, tail);
  await previous.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (locks.get(key) === tail) locks.delete(key);
  }
}

/* ------------------------------------------------------------------ */
/* 底层文件读写                                                        */
/* ------------------------------------------------------------------ */

function assertBankShape(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.questions)) {
    throw new QuestionBankError('题库文件格式错误：缺少 questions 数组', 'BANK_CORRUPT');
  }
  return data;
}

async function readBankFile(bankPath) {
  let text;
  try {
    text = await fs.readFile(bankPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new QuestionBankError(`题库文件不存在：${bankPath}`, 'BANK_MISSING');
    }
    throw error;
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new QuestionBankError('题库文件不是有效的 JSON，已拒绝读取以免覆盖', 'BANK_CORRUPT', {
      cause: error.message
    });
  }
  const bank = assertBankShape(data);
  return {
    version: Number.isInteger(bank.version) ? bank.version : BANK_VERSION,
    updatedAt: typeof bank.updatedAt === 'string' ? bank.updatedAt : null,
    questions: bank.questions
  };
}

async function writeBankFile(bankPath, bank) {
  const dir = path.dirname(bankPath);
  await fs.mkdir(dir, { recursive: true });
  const tmpPath = path.join(
    dir,
    `.${path.basename(bankPath)}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`
  );
  const text = `${JSON.stringify(bank, null, 2)}\n`;
  try {
    await fs.writeFile(tmpPath, text, 'utf8');
    await fs.rename(tmpPath, bankPath);
  } catch (error) {
    await fs.rm(tmpPath, { force: true }).catch(() => {});
    throw error;
  }
}

/* ------------------------------------------------------------------ */
/* 初始化 / 读取                                                       */
/* ------------------------------------------------------------------ */

/**
 * 若题库文件不存在，则用种子题库复制初始化；种子不存在则创建空题库。
 * 若题库文件已存在但损坏，会抛出 BANK_CORRUPT，而不是悄悄覆盖。
 */
export async function ensureBank(options = {}) {
  const bankPath = resolveBankPath(options.bankPath);
  const seedPath = resolveSeedPath(options.seedPath);

  try {
    return await readBankFile(bankPath);
  } catch (error) {
    if (error.code !== 'BANK_MISSING') throw error;
  }

  let seedBank = null;
  try {
    const seedText = await fs.readFile(seedPath, 'utf8');
    const seedData = JSON.parse(seedText);
    assertBankShape(seedData);
    seedBank = seedData;
  } catch {
    seedBank = null;
  }

  const bank = {
    version: BANK_VERSION,
    updatedAt:
      seedBank && typeof seedBank.updatedAt === 'string'
        ? seedBank.updatedAt
        : new Date().toISOString(),
    questions: seedBank ? seedBank.questions : []
  };

  await writeBankFile(bankPath, bank);
  return bank;
}

export async function readBank(options = {}) {
  const bankPath = resolveBankPath(options.bankPath);
  try {
    return await readBankFile(bankPath);
  } catch (error) {
    if (error.code === 'BANK_MISSING') return ensureBank({ ...options, bankPath });
    throw error;
  }
}

/* ------------------------------------------------------------------ */
/* 校验预览（不写入）                                                   */
/* ------------------------------------------------------------------ */

function maxSequenceFromIds(ids) {
  const maxByPrefix = new Map();
  for (const id of ids) {
    if (typeof id !== 'string') continue;
    const match = /^(.*-g\d+-)(\d+)$/.exec(id);
    if (!match) continue;
    const [, prefix, digits] = match;
    const value = Number(digits);
    if (!Number.isSafeInteger(value)) continue;
    const current = maxByPrefix.get(prefix) ?? 0;
    if (value > current) maxByPrefix.set(prefix, value);
  }
  return maxByPrefix;
}

function previewIdFor(maxByPrefix, { subject, grade }) {
  const prefix = `${subject}-g${grade}-`;
  const next = (maxByPrefix.get(prefix) ?? 0) + 1;
  maxByPrefix.set(prefix, next);
  return `${prefix}${String(next).padStart(3, '0')}`;
}

/**
 * 仅校验并预览动作，不写入题库。
 * 顶层入参非法抛 INVALID_INPUT；单题非法在 items 中标记 valid=false。
 */
export async function previewQuestions(rawQuestions, options = {}) {
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    throw new QuestionBankError('questions 必须是非空数组', 'INVALID_INPUT');
  }
  const bank = await readBank(options);
  const maxByPrefix = maxSequenceFromIds(bank.questions.map((q) => q.id));
  const knownIds = new Set(bank.questions.map((q) => q.id));
  const stemMap = new Map();
  for (const question of bank.questions) {
    const validation = validateQuestion(question);
    if (validation.valid) stemMap.set(duplicateKey(question), question.id);
  }

  const items = [];
  const summary = { invalid: 0, add: 0, update: 0, skipDuplicate: 0 };
  const ids = [];

  for (let index = 0; index < rawQuestions.length; index += 1) {
    const raw = rawQuestions[index];
    const validation = validateQuestion(raw);
    if (!validation.valid) {
      summary.invalid += 1;
      items.push({
        index,
        valid: false,
        errors: validation.errors,
        warnings: validation.warnings,
        action: 'invalid',
        id: typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : null
      });
      continue;
    }

    const clean = cleanQuestion(raw);
    const providedId = clean.id || null;
    const key = duplicateKey(clean);

    if (providedId) {
      const action = knownIds.has(providedId) ? 'update' : 'add';
      if (action === 'add') {
        knownIds.add(providedId);
        const match = /^(.*-g\d+-)(\d+)$/.exec(providedId);
        if (match) {
          const prefix = match[1];
          const value = Number(match[2]);
          const current = maxByPrefix.get(prefix) ?? 0;
          if (Number.isSafeInteger(value) && value > current) maxByPrefix.set(prefix, value);
        }
        summary.add += 1;
      } else {
        summary.update += 1;
      }
      for (const [stemKey, idValue] of stemMap) {
        if (idValue === providedId) stemMap.delete(stemKey);
      }
      stemMap.set(key, providedId);
      ids.push(providedId);
      items.push({
        index,
        valid: true,
        errors: [],
        warnings: validation.warnings,
        action,
        id: providedId
      });
      continue;
    }

    const duplicateOf = stemMap.get(key);
    if (duplicateOf) {
      summary.skipDuplicate += 1;
      items.push({
        index,
        valid: true,
        errors: [],
        warnings: validation.warnings,
        action: 'skipDuplicate',
        id: null,
        duplicateOf
      });
      continue;
    }

    const previewId = previewIdFor(maxByPrefix, clean);
    knownIds.add(previewId);
    stemMap.set(key, previewId);
    summary.add += 1;
    ids.push(previewId);
    items.push({
      index,
      valid: true,
      errors: [],
      warnings: validation.warnings,
      action: 'add',
      id: previewId
    });
  }

  return {
    valid: summary.invalid === 0,
    total: rawQuestions.length,
    summary,
    ids,
    items,
    bankPath: resolveBankPath(options.bankPath),
    existingCount: bank.questions.length
  };
}

/* ------------------------------------------------------------------ */
/* 保存（全有或全无）                                                   */
/* ------------------------------------------------------------------ */

/**
 * @param {Array<object>} rawQuestions
 * @param {{mode?: 'upsert'|'append', bankPath?: string, seedPath?: string}} options
 */
export async function saveQuestions(rawQuestions, options = {}) {
  const mode = options.mode ?? 'upsert';
  if (mode !== 'upsert' && mode !== 'append') {
    throw new QuestionBankError('mode 只能是 upsert 或 append', 'INVALID_INPUT');
  }
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    throw new QuestionBankError('questions 必须是非空数组', 'INVALID_INPUT');
  }

  const bankPath = resolveBankPath(options.bankPath);

  return withLock(bankPath, async () => {
    // 写入前重新读取，保留其他写入者的条目。
    const bank = await readBank({ ...options, bankPath });
    const working = bank.questions.slice();
    const idToIndex = new Map();
    working.forEach((question, index) => {
      if (question && typeof question.id === 'string') idToIndex.set(question.id, index);
    });

    // 1) 全量结构校验，任一不合法整批拒绝。
    const errors = [];
    const providedIdsSeen = new Set();
    rawQuestions.forEach((raw, index) => {
      const validation = validateQuestion(raw);
      const itemErrors = validation.errors.slice();
      const providedId = typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : null;
      if (providedId) {
        if (providedIdsSeen.has(providedId)) {
          itemErrors.push(`id "${providedId}" 在本批次中重复出现`);
        }
        providedIdsSeen.add(providedId);
        if (mode === 'append' && idToIndex.has(providedId)) {
          itemErrors.push(`append 模式下 id "${providedId}" 已存在，不能追加`);
        }
      }
      if (itemErrors.length > 0) {
        errors.push({ index, errors: itemErrors });
      }
    });
    if (errors.length > 0) {
      throw new QuestionBankError('题目校验未通过，整批未写入', 'VALIDATION_FAILED', { errors });
    }

    // 2) 合并。
    const stemMap = new Map();
    for (const question of working) {
      stemMap.set(duplicateKey(question), question.id);
    }

    let added = 0;
    let updated = 0;
    let skippedDuplicates = 0;
    const ids = [];
    const duplicates = [];

    rawQuestions.forEach((raw, index) => {
      const clean = cleanQuestion(raw);
      const providedId = clean.id || null;
      const key = duplicateKey(clean);
      const base = {
        subject: clean.subject,
        grade: clean.grade,
        stem: clean.stem,
        options: clean.options,
        answer: clean.answer,
        explain: clean.explain
      };

      if (providedId) {
        if (idToIndex.has(providedId)) {
          const position = idToIndex.get(providedId);
          // 移除该 id 旧题干映射，避免同批次后续去重误判。
          for (const [stemKey, idValue] of stemMap) {
            if (idValue === providedId) stemMap.delete(stemKey);
          }
          working[position] = { id: providedId, ...base };
          updated += 1;
        } else {
          working.push({ id: providedId, ...base });
          idToIndex.set(providedId, working.length - 1);
          added += 1;
        }
        stemMap.set(key, providedId);
        ids.push(providedId);
        return;
      }

      const duplicateOf = stemMap.get(key);
      if (duplicateOf) {
        skippedDuplicates += 1;
        duplicates.push({ index, stem: clean.stem, duplicateOf });
        return;
      }

      const newId = nextQuestionId(working, clean);
      working.push({ id: newId, ...base });
      idToIndex.set(newId, working.length - 1);
      stemMap.set(key, newId);
      added += 1;
      ids.push(newId);
    });

    const changed = added + updated > 0;
    const nextBank = changed
      ? { version: BANK_VERSION, updatedAt: new Date().toISOString(), questions: working }
      : bank;

    if (changed) {
      await writeBankFile(bankPath, nextBank);
    }

    return {
      mode,
      added,
      updated,
      skippedDuplicates,
      ids,
      duplicates,
      total: nextBank.questions.length,
      updatedAt: nextBank.updatedAt,
      changed
    };
  });
}

/* ------------------------------------------------------------------ */
/* 查询与删除                                                          */
/* ------------------------------------------------------------------ */

export async function listQuestions(options = {}) {
  const bank = await readBank(options);
  let questions = bank.questions;

  if (options.subject !== undefined && options.subject !== null) {
    if (!SUBJECTS.includes(options.subject)) {
      throw new QuestionBankError(`subject 必须是 ${SUBJECTS.join(' / ')} 之一`, 'INVALID_INPUT');
    }
    questions = questions.filter((question) => question.subject === options.subject);
  }
  if (options.grade !== undefined && options.grade !== null) {
    if (!GRADES.includes(options.grade)) {
      throw new QuestionBankError('grade 必须是 1–6 的整数', 'INVALID_INPUT');
    }
    questions = questions.filter((question) => question.grade === options.grade);
  }

  const total = questions.length;
  let limit = 50;
  if (options.limit !== undefined && options.limit !== null) {
    if (!Number.isFinite(options.limit)) {
      throw new QuestionBankError('limit 必须是数字', 'INVALID_INPUT');
    }
    limit = Math.min(200, Math.max(1, Math.trunc(options.limit)));
  }
  let offset = 0;
  if (options.offset !== undefined && options.offset !== null) {
    if (!Number.isFinite(options.offset)) {
      throw new QuestionBankError('offset 必须是数字', 'INVALID_INPUT');
    }
    offset = Math.max(0, Math.trunc(options.offset));
  }

  const page = questions.slice(offset, offset + limit).map((question) => ({
    id: question.id,
    subject: question.subject,
    grade: question.grade,
    stem: question.stem,
    options: question.options
  }));

  return {
    total,
    offset,
    limit,
    returned: page.length,
    questions: page
  };
}

export async function getQuestion(id, options = {}) {
  if (typeof id !== 'string' || id.trim() === '') {
    throw new QuestionBankError('id 必须是非空字符串', 'INVALID_INPUT');
  }
  const bank = await readBank(options);
  const target = id.trim();
  const question = bank.questions.find((item) => item.id === target);
  return question ? structuredClone(question) : null;
}

export async function deleteQuestions(ids, options = {}) {
  if (!Array.isArray(ids)) {
    throw new QuestionBankError('ids 必须是字符串数组', 'INVALID_INPUT');
  }
  const requested = [];
  for (const id of ids) {
    if (typeof id !== 'string' || id.trim() === '') {
      throw new QuestionBankError('ids 中的每一项都必须是非空字符串', 'INVALID_INPUT');
    }
    const trimmed = id.trim();
    if (!requested.includes(trimmed)) requested.push(trimmed);
  }

  const bankPath = resolveBankPath(options.bankPath);
  return withLock(bankPath, async () => {
    const bank = await readBank({ ...options, bankPath });
    if (requested.length === 0) {
      return {
        deleted: 0,
        notFound: [],
        removedIds: [],
        total: bank.questions.length,
        updatedAt: bank.updatedAt,
        changed: false
      };
    }

    const existingIds = new Set(bank.questions.map((question) => question.id));
    const notFound = requested.filter((id) => !existingIds.has(id));
    const removeSet = new Set(requested.filter((id) => existingIds.has(id)));
    const removedIds = bank.questions
      .filter((question) => removeSet.has(question.id))
      .map((question) => question.id);
    const remaining = bank.questions.filter((question) => !removeSet.has(question.id));

    if (removedIds.length === 0) {
      return {
        deleted: 0,
        notFound,
        removedIds: [],
        total: bank.questions.length,
        updatedAt: bank.updatedAt,
        changed: false
      };
    }

    const nextBank = {
      version: BANK_VERSION,
      updatedAt: new Date().toISOString(),
      questions: remaining
    };
    await writeBankFile(bankPath, nextBank);

    return {
      deleted: removedIds.length,
      notFound,
      removedIds,
      total: remaining.length,
      updatedAt: nextBank.updatedAt,
      changed: true
    };
  });
}

export async function getOverview(options = {}) {
  const bankPath = resolveBankPath(options.bankPath);
  const bank = await readBank({ ...options, bankPath });

  const matrix = {};
  const byGrade = {};
  const bySubject = {};

  for (const subject of SUBJECTS) {
    matrix[subject] = {};
    bySubject[subject] = { total: 0, grades: {} };
    for (const grade of GRADES) {
      matrix[subject][grade] = 0;
      bySubject[subject].grades[grade] = 0;
    }
  }
  for (const grade of GRADES) {
    byGrade[grade] = { total: 0, subjects: {} };
    for (const subject of SUBJECTS) byGrade[grade].subjects[subject] = 0;
  }

  for (const question of bank.questions) {
    if (!question || !SUBJECTS.includes(question.subject) || !GRADES.includes(question.grade)) {
      continue;
    }
    matrix[question.subject][question.grade] += 1;
    bySubject[question.subject].grades[question.grade] += 1;
    bySubject[question.subject].total += 1;
    byGrade[question.grade].subjects[question.subject] += 1;
    byGrade[question.grade].total += 1;
  }

  return {
    bankPath,
    version: bank.version,
    updatedAt: bank.updatedAt,
    total: bank.questions.length,
    subjects: SUBJECTS,
    grades: GRADES,
    matrix,
    bySubject,
    byGrade
  };
}
