/**
 * SQLite 存储层（Node 24 内置 node:sqlite，零 npm 依赖）。
 * 单一数据库文件保存题库、设置与最佳成绩；默认 data/jsyGames.db。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { readMigrationFiles, inspectMigrationHistory, applyMigrationHistory, backupBeforeMigration } from './migration-engine.mjs';

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(MODULE_DIR, '..');

export const DEFAULT_DB_PATH = path.join(REPO_ROOT, 'data', 'jsyGames.db');
export const DEFAULT_LEGACY_BANK_PATH = path.join(REPO_ROOT, 'data', 'questions.json');
export const DEFAULT_SEED_PATH = path.join(REPO_ROOT, 'data', 'seed-questions.json');
export const DEFAULT_FLOWER_SEED_PATH = path.join(REPO_ROOT, 'data', 'seed-flowers.json');

export const SCHEMA_VERSION = 5;
export const DEFAULT_EDITIONS = Object.freeze({ chinese: 'rjb', math: 'rjb', english: 'rjb' });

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
  edition TEXT NOT NULL DEFAULT 'rjb',
  grade INTEGER NOT NULL,
  stem TEXT NOT NULL,
  options TEXT NOT NULL,
  answer INTEGER NOT NULL,
  explain TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_questions_subject_grade ON questions (subject, grade);

CREATE TABLE IF NOT EXISTS question_stats (
  question_id TEXT PRIMARY KEY,
  weight REAL NOT NULL DEFAULT 1,
  correct_count INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  grade INTEGER NOT NULL CHECK (grade BETWEEN 1 AND 6),
  sound INTEGER NOT NULL CHECK (sound IN (0, 1)),
  editions TEXT NOT NULL DEFAULT '{"chinese":"rjb","math":"rjb","english":"rjb"}',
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

-- 魔法花园花卉目录：各阶段的资源路径分别对应幼苗、花骨朵、成花。
CREATE TABLE IF NOT EXISTS flowers (
  id TEXT PRIMARY KEY,
  seq INTEGER NOT NULL UNIQUE,
  name TEXT NOT NULL,
  meaning TEXT NOT NULL DEFAULT '',
  en_name TEXT NOT NULL DEFAULT '',
  en_meaning TEXT NOT NULL DEFAULT '',
  stage1_path TEXT NOT NULL DEFAULT '',
  stage2_path TEXT NOT NULL DEFAULT '',
  stage3_path TEXT NOT NULL DEFAULT '',
  stage4_path TEXT NOT NULL DEFAULT '',
  stage5_path TEXT NOT NULL DEFAULT '',
  rarity TEXT NOT NULL DEFAULT 'common',
  stages INTEGER NOT NULL DEFAULT 3,
  cost_sun INTEGER NOT NULL DEFAULT 2,
  cost_water INTEGER NOT NULL DEFAULT 1,
  style TEXT NOT NULL DEFAULT 'daisy',
  palette TEXT NOT NULL DEFAULT '{}',
  lore TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_flowers_seq ON flowers (seq);
`;

/**
 * 兼容旧数据库：缺列时补齐 edition / settings.editions。
 */
function migrateSchema(db) {
  const columns = db.prepare('PRAGMA table_info(flowers)').all().map(c => c.name);
  if (!columns.includes('stage4_path') || !columns.includes('stage5_path')) {
    for (const column of ['stage4_path', 'stage5_path']) {
      if (!columns.includes(column)) db.exec(`ALTER TABLE flowers ADD COLUMN ${column} TEXT NOT NULL DEFAULT ''`);
    }
    // 旧目录的第三张始终是成花，保留自定义成花图的用途。
    for (const count of [4, 5]) {
      db.exec(`UPDATE flowers SET stage${count}_path = stage3_path, stage3_path = ''
        WHERE stages = ${count} AND stage${count}_path = '' AND stage3_path != ''`);
    }
    db.exec("UPDATE flowers SET stage4_path = '/src/assets/flowers/rose-stage4.png' WHERE id = 'rose' AND stage4_path = '/src/assets/flowers/rose-stage3.png'");
    for (let i = 1; i <= 4; i++) {
      db.prepare(`UPDATE flowers SET stage${i}_path = '/src/assets/flowers/' || id || '-stage${i}.png'
        WHERE id IN ('rose','lily','tulip','sunflower','carnation') AND stages >= ?
        AND stage${i}_path = '' AND (? < 4 OR id IN ('rose','lily'))`).run(i, i);
    }
  }
  const questionColumns = new Set(
    db.prepare('PRAGMA table_info(questions)').all().map((row) => row.name)
  );
  if (!questionColumns.has('edition')) {
    db.exec(`ALTER TABLE questions ADD COLUMN edition TEXT NOT NULL DEFAULT 'rjb'`);
  }
  const tables = new Set(
    db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name)
  );
  if (tables.has('settings')) {
    const settingsColumns = new Set(
      db.prepare('PRAGMA table_info(settings)').all().map((row) => row.name)
    );
    if (!settingsColumns.has('editions')) {
      db.exec(`ALTER TABLE settings ADD COLUMN editions TEXT NOT NULL DEFAULT '{"chinese":"rjb","math":"rjb","english":"rjb"}'`);
    }
  }
  db.exec(
    'CREATE INDEX IF NOT EXISTS idx_questions_subject_grade_edition ON questions (subject, grade, edition)'
  );
}

/**
 * 打开（必要时创建）数据库并确保表结构存在。
 * 每个操作独立开关连接，避免跨进程/测试遗留文件句柄。
 */
export function openDb(dbPath, options = {}) {
  const resolved = resolveDbPath(dbPath);
  const existing = fs.existsSync(resolved) && fs.statSync(resolved).size > 0;
  try {
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
  } catch (error) {
    throw new DatabaseError(`无法创建数据库目录：${path.dirname(resolved)}`, 'DB_OPEN_FAILED', {
      cause: error?.message ?? String(error)
    });
  }

  let db;
  let migration;
  let phase = 'open';
  let backupPath = null;
  try {
    db = new DatabaseSync(resolved);
    db.exec('PRAGMA busy_timeout = 5000;');
    const initialVersion = db.prepare('PRAGMA user_version').get().user_version;
    phase = 'migration';
    const files = readMigrationFiles(options.migrationsDir);
    const needsUpgrade = (version, plan) => version < SCHEMA_VERSION || !plan.exists || !plan.checksummed || plan.legacy.length > 0 || plan.pending.length > 0;
    const checkVersion = version => {
      if (version > SCHEMA_VERSION) throw new Error(`数据库基础结构版本 ${version} 高于程序支持的 ${SCHEMA_VERSION}，请勿降级。`);
    };
    checkVersion(initialVersion);
    const initialPlan = inspectMigrationHistory(db, files, options.includeData);
    if (needsUpgrade(initialVersion, initialPlan)) {
      migration = runInTransaction(db, () => {
        // Recheck under the write reservation, including another process
        // completing an upgrade between the read-only plan and this lock.
        const version = db.prepare('PRAGMA user_version').get().user_version;
        checkVersion(version);
        const plan = inspectMigrationHistory(db, files, options.includeData);
        if (!needsUpgrade(version, plan)) return { status: 'up-to-date', applied: [], version };
        if (!options.skipBackup && (existing || db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' LIMIT 1").get())) backupPath = backupBeforeMigration(resolved);
        if (version < SCHEMA_VERSION) {
          // Keep all original compatibility checks for legacy databases.
          db.exec(SCHEMA_SQL);
          migrateSchema(db);
          db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
          writeMeta(db, 'schema_version', String(SCHEMA_VERSION));
        }
        applyMigrationHistory(db, plan);
        const checks = db.prepare('PRAGMA quick_check').all();
        if (checks.length !== 1 || Object.values(checks[0])[0] !== 'ok') throw new Error('迁移后数据库完整性检查失败');
        return {
          status: 'migrated', version: SCHEMA_VERSION, previousVersion: version,
          applied: plan.pending.map(file => file.name), adoptedLegacy: plan.legacy.map(file => file.name), backupPath
        };
      });
    } else {
      migration = { status: 'up-to-date', applied: [], version: initialVersion };
    }
  } catch (error) {
    try { db?.close(); } catch { /* ignore */ }
    const details = { path: resolved, cause: error?.message ?? String(error), backupPath };
    if (phase === 'migration' && !/not a database|malformed/i.test(details.cause)) {
      throw new DatabaseError(`数据库迁移失败：${details.cause}`, 'DB_MIGRATION_FAILED', details);
    }
    throw new DatabaseError(`题库数据库损坏或无法打开：${resolved}`, 'DB_CORRUPT', details);
  }
  return { db, dbPath: resolved, migration };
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
