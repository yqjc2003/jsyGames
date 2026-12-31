/**
 * 题库读写：SQLite 数据库（默认 data/jsyGames.db）是唯一数据源。
 * Web 端只读（/data/questions.json 由数据库实时生成）；MCP 通过本模块写入；
 * 所有写入都在 SQLite 事务中完成。首次建库时自动从旧版 data/questions.json
 * 或只读种子 data/seed-questions.json 导入初始题目。
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  SUBJECTS,
  GRADES,
  EDITIONS,
  EDITION_LABELS,
  DEFAULT_EDITION,
  normalizeEdition,
  idPrefix,
  cleanQuestion,
  duplicateKey,
  nextQuestionId,
  validateQuestion
} from './question-schema.mjs';
import { INITIAL_WEIGHT, normalizeWeight, nextWeight } from './question-weight.mjs';
import {
  DatabaseError,
  SCHEMA_VERSION,
  openDb,
  readMeta,
  resolveDbPath,
  resolveLegacyBankPath,
  resolveSeedPath,
  runInTransaction,
  writeMeta
} from './db.mjs';

export const BANK_VERSION = 2;

export {
  DEFAULT_DB_PATH,
  DEFAULT_LEGACY_BANK_PATH,
  DEFAULT_SEED_PATH,
  resolveDbPath,
  resolveSeedPath,
  resolveLegacyBankPath
} from './db.mjs';

export class QuestionBankError extends Error {
  constructor(message, code = 'BANK_ERROR', details = null) {
    super(message);
    this.name = 'QuestionBankError';
    this.code = code;
    this.details = details;
  }
}

/* ------------------------------------------------------------------ */
/* 连接与错误包装                                                      */
/* ------------------------------------------------------------------ */

function wrapDbError(error) {
  if (error instanceof QuestionBankError) return error;
  if (error instanceof DatabaseError) {
    const code = error.code === 'DB_CORRUPT' ? 'BANK_CORRUPT' : 'BANK_DB_ERROR';
    return new QuestionBankError(error.message, code, error.details);
  }
  return new QuestionBankError(`题库数据库操作失败：${error?.message ?? String(error)}`, 'BANK_DB_ERROR');
}

function withDb(options, fn) {
  let handle;
  try {
    handle = openDb(options?.dbPath);
  } catch (error) {
    throw wrapDbError(error);
  }
  try {
    return fn(handle.db, handle.dbPath);
  } catch (error) {
    throw wrapDbError(error);
  } finally {
    try {
      handle.db.close();
    } catch {
      /* ignore */
    }
  }
}

/* ------------------------------------------------------------------ */
/* 行转换与初始化（旧 JSON / 种子导入）                                 */
/* ------------------------------------------------------------------ */

function rowToQuestion(row) {
  let options = [];
  try {
    const parsed = JSON.parse(row.options);
    if (Array.isArray(parsed)) options = parsed;
  } catch {
    options = [];
  }
  return {
    id: row.id,
    subject: row.subject,
    edition: normalizeEdition(row.edition),
    grade: row.grade,
    stem: row.stem,
    options,
    answer: row.answer,
    explain: typeof row.explain === 'string' ? row.explain : '',
    weight: normalizeWeight(row.weight)
  };
}

function loadQuestions(db) {
  const rows = db
    .prepare(
      `SELECT q.id, q.subject, q.edition, q.grade, q.stem, q.options, q.answer, q.explain,
              COALESCE(s.weight, 1) AS weight
       FROM questions q
       LEFT JOIN question_stats s ON s.question_id = q.id
       ORDER BY q.rowid`
    )
    .all();
  return rows.map(rowToQuestion);
}

function loadBank(db) {
  const version = Number(readMeta(db, 'questions_version'));
  const updatedAt = readMeta(db, 'questions_updated_at');
  return {
    version: Number.isInteger(version) && version > 0 ? version : BANK_VERSION,
    updatedAt: updatedAt || null,
    editions: EDITIONS,
    editionLabels: EDITION_LABELS,
    questions: loadQuestions(db)
  };
}

function readJsonBankFile(filePath, label) {
  let text;
  try {
    text = fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') return null;
    throw new QuestionBankError(`无法读取${label}：${filePath}`, 'BANK_CORRUPT', {
      path: filePath,
      cause: error?.message ?? String(error)
    });
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new QuestionBankError(`${label}不是有效的 JSON，已拒绝导入以免覆盖`, 'BANK_CORRUPT', {
      path: filePath,
      cause: error.message
    });
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.questions)) {
    throw new QuestionBankError(`${label}格式错误：缺少 questions 数组`, 'BANK_CORRUPT', { path: filePath });
  }
  return {
    version: Number.isInteger(data.version) ? data.version : BANK_VERSION,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
    questions: data.questions
  };
}

function readSeedBank(filePath) {
  try {
    return readJsonBankFile(filePath, '种子题库');
  } catch {
    // 与旧版行为一致：种子缺失或损坏时退化为空题库。
    return null;
  }
}

function normalizeImportedQuestions(list, label) {
  const out = [];
  const errors = [];
  list.forEach((raw, index) => {
    const validation = validateQuestion(raw);
    if (!validation.valid) {
      errors.push({ index, errors: validation.errors });
      return;
    }
    const providedId = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
    const id = providedId || nextQuestionId(out, { subject: raw.subject, grade: raw.grade });
    const clean = cleanQuestion(raw, id);
    out.push({
      id: clean.id,
      subject: clean.subject,
      edition: clean.edition,
      grade: clean.grade,
      stem: clean.stem,
      options: clean.options,
      answer: clean.answer,
      explain: typeof clean.explain === 'string' ? clean.explain : ''
    });
  });
  if (errors.length > 0) {
    throw new QuestionBankError(`${label}中存在不合法的题目，已拒绝导入`, 'BANK_CORRUPT', { errors });
  }
  const seen = new Set();
  const duplicates = [];
  for (const item of out) {
    if (seen.has(item.id)) duplicates.push(item.id);
    seen.add(item.id);
  }
  if (duplicates.length > 0) {
    throw new QuestionBankError(`${label}中存在重复的题目 ID，已拒绝导入`, 'BANK_CORRUPT', { duplicates });
  }
  return out;
}

function writeQuestions(db, questions, updatedAt) {
  db.exec('DELETE FROM questions');
  const insert = db.prepare(
    `INSERT INTO questions (id, subject, edition, grade, stem, options, answer, explain, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const question of questions) {
    insert.run(
      question.id,
      question.subject,
      normalizeEdition(question.edition),
      question.grade,
      question.stem,
      JSON.stringify(question.options),
      question.answer,
      question.explain ?? '',
      updatedAt,
      updatedAt
    );
  }
  writeMeta(db, 'questions_version', String(BANK_VERSION));
  writeMeta(db, 'questions_updated_at', updatedAt);
}

/**
 * 首次使用数据库时导入题目：优先旧版 data/questions.json（保留已有题），
 * 其次种子题库，最后空题库；完成一次后写入标记，之后删除全部题目也不会重新灌入种子。
 */
function ensureInitialized(db, options = {}) {
  if (readMeta(db, 'questions_initialized') === '1') return;

  const existingCount = db.prepare('SELECT COUNT(*) AS count FROM questions').get().count;
  if (existingCount > 0) {
    const now = new Date().toISOString();
    runInTransaction(db, () => {
      if (!readMeta(db, 'questions_version')) writeMeta(db, 'questions_version', String(BANK_VERSION));
      if (!readMeta(db, 'questions_updated_at')) writeMeta(db, 'questions_updated_at', now);
      writeMeta(db, 'questions_initialized', '1');
      writeMeta(db, 'schema_version', String(SCHEMA_VERSION));
    });
    return;
  }

  // 旧版 JSON 文件不存在时返回 null；存在但损坏时抛错，避免悄悄丢掉用户题库。
  const legacy = readJsonBankFile(resolveLegacyBankPath(options.legacyPath), '旧版题库文件');
  const seed = legacy ? null : readSeedBank(resolveSeedPath(options.seedPath));
  const now = new Date().toISOString();
  const source = legacy ?? seed ?? { version: BANK_VERSION, updatedAt: now, questions: [] };
  const updatedAt =
    typeof source.updatedAt === 'string' && source.updatedAt.length > 0 ? source.updatedAt : now;

  const seedVersion = Number.isInteger(seed?.version) ? seed.version : BANK_VERSION;
  runInTransaction(db, () => {
    const finalQuestions = normalizeImportedQuestions(
      source.questions,
      legacy ? '旧版题库文件' : seed ? '种子题库' : '初始题库'
    );
    writeQuestions(db, finalQuestions, updatedAt);
    writeMeta(db, 'questions_initialized', '1');
    writeMeta(db, 'schema_version', String(SCHEMA_VERSION));
    if (seed && !legacy) writeMeta(db, 'questions_seed_version', String(seedVersion));
  });
}

/* ------------------------------------------------------------------ */
/* 初始化 / 读取                                                       */
/* ------------------------------------------------------------------ */

/**
 * 确保数据库可用并已初始化；不覆盖已初始化的题库。
 */
export async function ensureBank(options = {}) {
  return withDb(options, (db) => {
    ensureInitialized(db, options);
    return loadBank(db);
  });
}

export async function readBank(options = {}) {
  return ensureBank(options);
}

function isSameAsSeed(db, questions) {
  const rows = db.prepare(
    'SELECT id, subject, edition, grade, stem, options, answer, explain FROM questions'
  ).all();
  if (rows.length !== questions.length) return false;
  const byId = new Map(rows.map((row) => [row.id, row]));
  for (const question of questions) {
    const row = byId.get(question.id);
    if (!row) return false;
    if (
      row.subject !== question.subject ||
      normalizeEdition(row.edition) !== normalizeEdition(question.edition) ||
      row.grade !== question.grade ||
      row.stem !== question.stem ||
      row.answer !== question.answer ||
      (row.explain ?? '') !== (question.explain ?? '')
    ) {
      return false;
    }
    let options;
    try {
      options = JSON.parse(row.options);
    } catch {
      return false;
    }
    if (JSON.stringify(options) !== JSON.stringify(question.options)) return false;
  }
  return true;
}

function backupQuestionsToFile(db, dbPath) {
  const rows = db.prepare(
    'SELECT id, subject, edition, grade, stem, options, answer, explain FROM questions ORDER BY rowid'
  ).all();
  const payload = {
    version: BANK_VERSION,
    updatedAt: new Date().toISOString(),
    questions: rows.map((row) => ({
      id: row.id,
      subject: row.subject,
      edition: row.edition,
      grade: row.grade,
      stem: row.stem,
      options: JSON.parse(row.options),
      answer: row.answer,
      explain: row.explain
    }))
  };
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const target = path.join(path.dirname(resolveDbPath(dbPath)), `questions.backup-${stamp}.json`);
  try {
    fs.writeFileSync(target, JSON.stringify(payload, null, 2) + '\n', 'utf8');
    return target;
  } catch {
    return null;
  }
}

/**
 * 将只读种子题库幂等同步到已有数据库。
 * - auto（默认）：已标记当前种子版本则跳过；否则与种子比对，内容不同则整库替换（用于把旧 167 题库升级到新版 1000 题），替换前自动备份旧题库到 JSON。
 * - replace：无条件用种子覆盖题库（替换前备份）。
 * - sync：仅插入种子中缺失的题，不修改已有题。
 */
export async function migrateQuestionBank(options = {}) {
  const seedPath = resolveSeedPath(options.seedPath);
  const seed = readSeedBank(seedPath);
  if (!seed || !Array.isArray(seed.questions) || seed.questions.length === 0) {
    return { status: 'skipped', reason: 'seed_missing_or_empty', mode: options.mode ?? 'auto', seedPath };
  }

  const finalQuestions = normalizeImportedQuestions(seed.questions, '种子题库');
  const seedVersion = Number.isInteger(seed.version) ? seed.version : BANK_VERSION;
  const updatedAt =
    typeof seed.updatedAt === 'string' && seed.updatedAt.length > 0
      ? seed.updatedAt
      : new Date().toISOString();

  return withDb(options, (db) => {
    const before = db.prepare('SELECT COUNT(*) AS count FROM questions').get().count;
    const markedVersion = Number(readMeta(db, 'questions_seed_version'));
    const mode = options.mode ?? 'auto';

    if (mode === 'auto' && markedVersion === seedVersion) {
      return { status: 'up-to-date', mode: 'sync', before, after: before, seedVersion };
    }

    if (mode === 'replace' || (mode === 'auto' && !isSameAsSeed(db, finalQuestions))) {
      const backupPath =
        options.backup === false || before === 0 ? null : backupQuestionsToFile(db, options.dbPath);
      runInTransaction(db, () => {
        writeQuestions(db, finalQuestions, updatedAt);
        writeMeta(db, 'questions_seed_version', String(seedVersion));
        writeMeta(db, 'questions_initialized', '1');
        writeMeta(db, 'schema_version', String(SCHEMA_VERSION));
      });
      return {
        status: 'replaced',
        mode: 'replace',
        before,
        after: finalQuestions.length,
        seedVersion,
        backupPath
      };
    }

    let inserted = 0;
    runInTransaction(db, () => {
      const exists = db.prepare('SELECT 1 FROM questions WHERE id = ?');
      const insert = db.prepare(
        `INSERT INTO questions (id, subject, edition, grade, stem, options, answer, explain, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const question of finalQuestions) {
        if (exists.get(question.id)) continue;
        insert.run(
          question.id,
          question.subject,
          normalizeEdition(question.edition),
          question.grade,
          question.stem,
          JSON.stringify(question.options),
          question.answer,
          question.explain ?? '',
          updatedAt,
          updatedAt
        );
        inserted += 1;
      }
      writeMeta(db, 'questions_seed_version', String(seedVersion));
    });
    return {
      status: inserted > 0 ? 'synced' : 'up-to-date',
      mode: 'sync',
      before,
      after: before + inserted,
      inserted,
      seedVersion
    };
  });
}

/**
 * 记录一次作答结果并原子更新题目权重（答对降权、答错提权）。
 * 不修改题库内容与 questions_updated_at。
 */
export async function recordQuestionResult(id, correct, options = {}) {
  if (typeof id !== 'string' || id.trim() === '') {
    throw new QuestionBankError('id 必须是非空字符串', 'INVALID_INPUT');
  }
  if (typeof correct !== 'boolean') {
    throw new QuestionBankError('correct 必须是布尔值', 'INVALID_INPUT');
  }
  const target = id.trim();
  return withDb(options, (db) => {
    ensureInitialized(db, options);
    return runInTransaction(db, () => {
      const exists = db.prepare('SELECT 1 AS found FROM questions WHERE id = ?').get(target);
      if (!exists) {
        throw new QuestionBankError(`未找到 id 为 "${target}" 的题目`, 'NOT_FOUND');
      }
      const stats = db
        .prepare('SELECT weight, correct_count, wrong_count FROM question_stats WHERE question_id = ?')
        .get(target);
      const previousWeight = stats ? normalizeWeight(stats.weight) : INITIAL_WEIGHT;
      const weight = nextWeight(previousWeight, correct);
      const correctCount = (stats?.correct_count ?? 0) + (correct ? 1 : 0);
      const wrongCount = (stats?.wrong_count ?? 0) + (correct ? 0 : 1);
      const updatedAt = new Date().toISOString();
      db.prepare(
        `INSERT INTO question_stats (question_id, weight, correct_count, wrong_count, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(question_id) DO UPDATE SET
           weight = excluded.weight,
           correct_count = excluded.correct_count,
           wrong_count = excluded.wrong_count,
           updated_at = excluded.updated_at`
      ).run(target, weight, correctCount, wrongCount, updatedAt);
      return { id: target, correct: Boolean(correct), weight, previousWeight };
    });
  });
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

function previewIdFor(maxByPrefix, clean) {
  const prefix = idPrefix(clean);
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
  return withDb(options, (db) => {
    ensureInitialized(db, options);
    const bank = loadBank(db);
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
      dbPath: resolveDbPath(options.dbPath),
      existingCount: bank.questions.length
    };
  });
}

/* ------------------------------------------------------------------ */
/* 保存（全有或全无）                                                   */
/* ------------------------------------------------------------------ */

/**
 * @param {Array<object>} rawQuestions
 * @param {{mode?: 'upsert'|'append', dbPath?: string, seedPath?: string, legacyPath?: string}} options
 */
export async function saveQuestions(rawQuestions, options = {}) {
  const mode = options.mode ?? 'upsert';
  if (mode !== 'upsert' && mode !== 'append') {
    throw new QuestionBankError('mode 只能是 upsert 或 append', 'INVALID_INPUT');
  }
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    throw new QuestionBankError('questions 必须是非空数组', 'INVALID_INPUT');
  }

  // 1) 结构校验与同批次重复 id 检查（写库前完成）。
  const structuralErrors = [];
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
    }
    if (itemErrors.length > 0) {
      structuralErrors.push({ index, errors: itemErrors });
    }
  });
  if (structuralErrors.length > 0) {
    throw new QuestionBankError('题目校验未通过，整批未写入', 'VALIDATION_FAILED', {
      errors: structuralErrors
    });
  }

  return withDb(options, (db) => {
    ensureInitialized(db, options);
    return runInTransaction(db, () => {
      const bank = loadBank(db);
      const working = bank.questions.slice();
      const idToIndex = new Map();
      working.forEach((question, index) => {
        if (question && typeof question.id === 'string') idToIndex.set(question.id, index);
      });

      if (mode === 'append') {
        const appendErrors = [];
        rawQuestions.forEach((raw, index) => {
          const providedId = typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : null;
          if (providedId && idToIndex.has(providedId)) {
            appendErrors.push({
              index,
              errors: [`append 模式下 id "${providedId}" 已存在，不能追加`]
            });
          }
        });
        if (appendErrors.length > 0) {
          throw new QuestionBankError('题目校验未通过，整批未写入', 'VALIDATION_FAILED', {
            errors: appendErrors
          });
        }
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
          edition: clean.edition,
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
      const updatedAt = changed ? new Date().toISOString() : bank.updatedAt;
      if (changed) {
        writeQuestions(db, working, updatedAt);
      }

      return {
        mode,
        added,
        updated,
        skippedDuplicates,
        ids,
        duplicates,
        total: working.length,
        updatedAt,
        changed
      };
    });
  });
}

/* ------------------------------------------------------------------ */
/* 查询与删除                                                          */
/* ------------------------------------------------------------------ */

export async function listQuestions(options = {}) {
  return withDb(options, (db) => {
    ensureInitialized(db, options);
    let questions = loadQuestions(db);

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
    if (options.edition !== undefined && options.edition !== null) {
      if (!EDITIONS.includes(options.edition)) {
        throw new QuestionBankError(`edition 必须是 ${EDITIONS.join(' / ')} 之一`, 'INVALID_INPUT');
      }
      questions = questions.filter((question) => question.edition === options.edition);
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
      edition: question.edition,
      grade: question.grade,
      stem: question.stem,
      options: question.options,
      weight: question.weight
    }));

    return {
      total,
      offset,
      limit,
      returned: page.length,
      questions: page
    };
  });
}

export async function getQuestion(id, options = {}) {
  if (typeof id !== 'string' || id.trim() === '') {
    throw new QuestionBankError('id 必须是非空字符串', 'INVALID_INPUT');
  }
  const target = id.trim();
  return withDb(options, (db) => {
    ensureInitialized(db, options);
    const found = loadQuestions(db).find((item) => item.id === target);
    return found ? structuredClone(found) : null;
  });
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

  return withDb(options, (db) => {
    ensureInitialized(db, options);
    return runInTransaction(db, () => {
      const bank = loadBank(db);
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

      const updatedAt = new Date().toISOString();
      const removeStmt = db.prepare('DELETE FROM questions WHERE id = ?');
      const removeStatsStmt = db.prepare('DELETE FROM question_stats WHERE question_id = ?');
      for (const id of removedIds) {
        removeStmt.run(id);
        removeStatsStmt.run(id);
      }
      writeMeta(db, 'questions_updated_at', updatedAt);

      return {
        deleted: removedIds.length,
        notFound,
        removedIds,
        total: bank.questions.length - removedIds.length,
        updatedAt,
        changed: true
      };
    });
  });
}

export async function getOverview(options = {}) {
  return withDb(options, (db) => {
    ensureInitialized(db, options);
    const bank = loadBank(db);

    const matrix = {};
    const byGrade = {};
    const bySubject = {};
    const byEdition = {};
    const matrixByEdition = {};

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
    for (const edition of EDITIONS) {
      byEdition[edition] = { total: 0, subjects: {}, grades: {} };
      matrixByEdition[edition] = {};
      for (const subject of SUBJECTS) {
        matrixByEdition[edition][subject] = {};
        byEdition[edition].subjects[subject] = 0;
        for (const grade of GRADES) matrixByEdition[edition][subject][grade] = 0;
      }
      for (const grade of GRADES) byEdition[edition].grades[grade] = 0;
    }

    for (const question of bank.questions) {
      if (
        !question ||
        !SUBJECTS.includes(question.subject) ||
        !GRADES.includes(question.grade) ||
        !EDITIONS.includes(question.edition)
      ) {
        continue;
      }
      matrix[question.subject][question.grade] += 1;
      bySubject[question.subject].grades[question.grade] += 1;
      bySubject[question.subject].total += 1;
      byGrade[question.grade].subjects[question.subject] += 1;
      byGrade[question.grade].total += 1;
      byEdition[question.edition].total += 1;
      byEdition[question.edition].subjects[question.subject] += 1;
      byEdition[question.edition].grades[question.grade] += 1;
      matrixByEdition[question.edition][question.subject][question.grade] += 1;
    }

    return {
      storage: 'sqlite',
      dbPath: resolveDbPath(options.dbPath),
      version: bank.version,
      updatedAt: bank.updatedAt,
      total: bank.questions.length,
      subjects: SUBJECTS,
      grades: GRADES,
      editions: EDITIONS,
      editionLabels: EDITION_LABELS,
      matrix,
      bySubject,
      byGrade,
      byEdition,
      matrixByEdition
    };
  });
}
