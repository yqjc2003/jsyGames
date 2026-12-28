/**
 * SQLite 存储层（Node 24 内置 node:sqlite，零 npm 依赖）。
 * 单一数据库文件保存题库、设置与最佳成绩；默认 data/jsyGames.db。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(MODULE_DIR, '..');

export const DEFAULT_DB_PATH = path.join(REPO_ROOT, 'data', 'jsyGames.db');
export const DEFAULT_LEGACY_BANK_PATH = path.join(REPO_ROOT, 'data', 'questions.json');
export const DEFAULT_SEED_PATH = path.join(REPO_ROOT, 'data', 'seed-questions.json');

export const SCHEMA_VERSION = 1;

export class DatabaseError extends Error {
  constructor(message, code = 'DB_ERROR', details = null) {
    super(message);
    this.name = 'DatabaseError';
    this.code = code;
    this.details = details;
  }
}

export function resolveDbPath(dbPath) {
  if (dbPath) return path.resolve(dbPath);
  if (process.env.JSYGAMES_DB) return path.resolve(process.env.JSYGAMES_DB);
  return DEFAULT_DB_PATH;
}

export function resolveSeedPath(seedPath) {
  if (seedPath) return path.resolve(seedPath);
  if (process.env.JSYGAMES_SEED) return path.resolve(process.env.JSYGAMES_SEED);
  return DEFAULT_SEED_PATH;
}

/**
 * 旧版 JSON 题库路径：仅用于首次建库时迁移导入；JSYGAMES_BANK 作为兼容覆盖。
 */
export function resolveLegacyBankPath(legacyPath) {
  if (legacyPath) return path.resolve(legacyPath);
  if (process.env.JSYGAMES_BANK) return path.resolve(process.env.JSYGAMES_BANK);
  return DEFAULT_LEGACY_BANK_PATH;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  grade INTEGER NOT NULL,
  stem TEXT NOT NULL,
  options TEXT NOT NULL,
  answer INTEGER NOT NULL,
  explain TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_questions_subject_grade ON questions (subject, grade);

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  grade INTEGER NOT NULL CHECK (grade BETWEEN 1 AND 6),
  sound INTEGER NOT NULL CHECK (sound IN (0, 1)),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quiz_best (
  subject TEXT NOT NULL,
  grade INTEGER NOT NULL,
  correct INTEGER NOT NULL,
  total INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (subject, grade)
);

CREATE TABLE IF NOT EXISTS game_state (
  game TEXT PRIMARY KEY,
  state TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

/**
 * 打开（必要时创建）数据库并确保表结构存在。
 * 每个操作独立开关连接，避免跨进程/测试遗留文件句柄。
 */
export function openDb(dbPath) {
  const resolved = resolveDbPath(dbPath);
  try {
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
  } catch (error) {
    throw new DatabaseError(`无法创建数据库目录：${path.dirname(resolved)}`, 'DB_OPEN_FAILED', {
      cause: error?.message ?? String(error)
    });
  }

  let db;
  try {
    db = new DatabaseSync(resolved);
    db.exec('PRAGMA busy_timeout = 5000;');
    db.exec(SCHEMA_SQL);
  } catch (error) {
    try {
      db?.close();
    } catch {
      /* ignore */
    }
    throw new DatabaseError(`题库数据库损坏或无法打开：${resolved}`, 'DB_CORRUPT', {
      path: resolved,
      cause: error?.message ?? String(error)
    });
  }

  return { db, dbPath: resolved };
}

export function readMeta(db, key) {
  const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(key);
  return row && typeof row.value === 'string' ? row.value : null;
}

export function writeMeta(db, key, value) {
  db.prepare(
    'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, String(value));
}

/**
 * 在 IMMEDIATE 事务中执行同步函数；异常时回滚。
 */
export function runInTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw error;
  }
}
