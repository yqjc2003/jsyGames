/**
 * 设置与「老师点名」最佳成绩的 SQLite 读写。
 * 与题库共用 data/jsyGames.db（表 settings / quiz_best）。
 */
import { DEFAULT_EDITIONS, DatabaseError, openDb, resolveDbPath, runInTransaction } from './db.mjs';
import { EDITIONS_BY_SUBJECT, GRADES, SUBJECTS } from './question-schema.mjs';

export const DEFAULT_SETTINGS = Object.freeze({ grade: 3, sound: true, editions: DEFAULT_EDITIONS });

export function normalizeEditions(input) {
  const source = input && typeof input === 'object' ? input : {};
  const out = {};
  for (const subject of SUBJECTS) {
    const allowed = EDITIONS_BY_SUBJECT[subject];
    out[subject] = allowed.includes(source[subject]) ? source[subject] : DEFAULT_EDITIONS[subject];
  }
  return out;
}

export function parseEditionsJson(text) {
  try {
    return normalizeEditions(JSON.parse(text));
  } catch {
    return { ...DEFAULT_EDITIONS };
  }
}

export class SettingsError extends Error {
  constructor(message, code = 'INVALID_INPUT', details = null) {
    super(message);
    this.name = 'SettingsError';
    this.code = code;
    this.details = details;
  }
}

export { resolveDbPath };

function withDb(options, fn) {
  let handle;
  try {
    handle = openDb(options?.dbPath);
  } catch (error) {
    if (error instanceof DatabaseError) {
      throw new SettingsError(error.message, 'DB_ERROR', error.details);
    }
    throw error;
  }
  try {
    return fn(handle.db, handle.dbPath);
  } catch (error) {
    if (error instanceof SettingsError) throw error;
    throw new SettingsError(`数据库操作失败：${error?.message ?? String(error)}`, 'DB_ERROR');
  } finally {
    try {
      handle.db.close();
    } catch {
      /* ignore */
    }
  }
}

/* ------------------------------------------------------------------ */
/* 年级 / 音效设置                                                     */
/* ------------------------------------------------------------------ */

export async function getSettings(options = {}) {
  return withDb(options, (db) => {
    const row = db.prepare('SELECT grade, sound, editions, updated_at FROM settings WHERE id = 1').get();
    if (!row) {
      return {
        grade: DEFAULT_SETTINGS.grade,
        sound: DEFAULT_SETTINGS.sound,
        editions: { ...DEFAULT_SETTINGS.editions },
        updatedAt: null
      };
    }
    return {
      grade: row.grade,
      sound: Boolean(row.sound),
      editions: parseEditionsJson(row.editions),
      updatedAt: row.updated_at
    };
  });
}

export function validateSettingsPatch(patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new SettingsError('设置必须是 JSON 对象');
  }
  const next = {};
  if (patch.grade !== undefined) {
    if (!Number.isInteger(patch.grade) || !GRADES.includes(patch.grade)) {
      throw new SettingsError('grade 必须是 1–6 的整数');
    }
    next.grade = patch.grade;
  }
  if (patch.sound !== undefined) {
    if (typeof patch.sound !== 'boolean') {
      throw new SettingsError('sound 必须是布尔值 true / false');
    }
    next.sound = patch.sound;
  }
  if (patch.editions !== undefined) {
    if (!patch.editions || typeof patch.editions !== 'object' || Array.isArray(patch.editions)) {
      throw new SettingsError('editions 必须是对象');
    }
    const editions = {};
    for (const [subject, edition] of Object.entries(patch.editions)) {
      if (!SUBJECTS.includes(subject)) {
        throw new SettingsError(`editions 中不支持的科目：${subject}`);
      }
      if (!EDITIONS_BY_SUBJECT[subject].includes(edition)) {
        throw new SettingsError(
          `科目 ${subject} 的教材版本必须是 ${EDITIONS_BY_SUBJECT[subject].join(' / ')} 之一`
        );
      }
      editions[subject] = edition;
    }
    next.editions = editions;
  }
  return next;
}

/**
 * 合并保存设置（可只传 grade / sound / editions 中的一项或多项）。
 */
export async function saveSettings(patch, options = {}) {
  const validPatch = validateSettingsPatch(patch);
  return withDb(options, (db) => {
    return runInTransaction(db, () => {
      const current = db.prepare('SELECT grade, sound, editions FROM settings WHERE id = 1').get();
      const base = current
        ? {
            grade: current.grade,
            sound: Boolean(current.sound),
            editions: parseEditionsJson(current.editions)
          }
        : {
            grade: DEFAULT_SETTINGS.grade,
            sound: DEFAULT_SETTINGS.sound,
            editions: { ...DEFAULT_SETTINGS.editions }
          };
      const next = {
        grade: validPatch.grade ?? base.grade,
        sound: validPatch.sound ?? base.sound,
        editions: normalizeEditions({ ...base.editions, ...(validPatch.editions ?? {}) })
      };
      const updatedAt = new Date().toISOString();
      db.prepare(
        `INSERT INTO settings (id, grade, sound, editions, updated_at) VALUES (1, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           grade = excluded.grade,
           sound = excluded.sound,
           editions = excluded.editions,
           updated_at = excluded.updated_at`
      ).run(next.grade, next.sound ? 1 : 0, JSON.stringify(next.editions), updatedAt);
      return { grade: next.grade, sound: next.sound, editions: next.editions, updatedAt };
    });
  });
}

/* ------------------------------------------------------------------ */
/* 老师点名最佳成绩                                                    */
/* ------------------------------------------------------------------ */

export function bestKey(subject, grade) {
  return `${subject}-g${grade}`;
}

function rowToEntry(row) {
  return { correct: row.correct, total: row.total, at: row.updated_at };
}

export async function getQuizBestMap(options = {}) {
  return withDb(options, (db) => {
    const rows = db.prepare('SELECT subject, grade, correct, total, updated_at FROM quiz_best').all();
    const map = {};
    for (const row of rows) {
      if (!SUBJECTS.includes(row.subject) || !GRADES.includes(row.grade)) continue;
      if (!Number.isFinite(row.correct) || !Number.isFinite(row.total) || row.total <= 0) continue;
      map[bestKey(row.subject, row.grade)] = rowToEntry(row);
    }
    return map;
  });
}

function validateBestInput(subject, grade, correct, total) {
  if (!SUBJECTS.includes(subject)) {
    throw new SettingsError(`subject 必须是 ${SUBJECTS.join(' / ')} 之一`);
  }
  if (!Number.isInteger(grade) || !GRADES.includes(grade)) {
    throw new SettingsError('grade 必须是 1–6 的整数');
  }
  if (!Number.isInteger(correct) || !Number.isInteger(total) || total <= 0 || correct < 0 || correct > total) {
    throw new SettingsError('correct / total 必须是合法整数，且 0 ≤ correct ≤ total、total ≥ 1');
  }
}

/**
 * 只在成绩更好（正确率更高，或正确率相同且题数更多）时写入。
 */
export async function recordQuizBest({ subject, grade, correct, total }, options = {}) {
  validateBestInput(subject, grade, correct, total);
  return withDb(options, (db) => {
    return runInTransaction(db, () => {
      const previous = db
        .prepare('SELECT correct, total, updated_at FROM quiz_best WHERE subject = ? AND grade = ?')
        .get(subject, grade);
      const previousRatio = previous && previous.total > 0 ? previous.correct / previous.total : -1;
      const nextRatio = correct / total;
      const isBetter =
        !previous ||
        nextRatio > previousRatio ||
        (nextRatio === previousRatio && total > previous.total);

      if (!isBetter) {
        return { entry: rowToEntry(previous), isNewBest: false };
      }

      const updatedAt = new Date().toISOString();
      db.prepare(
        `INSERT INTO quiz_best (subject, grade, correct, total, updated_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(subject, grade) DO UPDATE SET correct = excluded.correct, total = excluded.total, updated_at = excluded.updated_at`
      ).run(subject, grade, correct, total, updatedAt);
      return {
        entry: { correct, total, at: updatedAt },
        isNewBest: Boolean(previous)
      };
    });
  });
}
