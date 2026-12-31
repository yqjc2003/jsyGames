import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync, constants } from 'node:sqlite';

export const DEFAULT_MIGRATIONS_DIR = path.join(import.meta.dirname, 'migrations');

export function readMigrationFiles(dir = process.env.JSYGAMES_MIGRATIONS_DIR || DEFAULT_MIGRATIONS_DIR) {
  const files = fs.readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.name.toLowerCase().endsWith('.sql'));
  const versions = new Set();
  return files.map(entry => {
    const match = /^(\d{4,})(?:_[a-zA-Z0-9][a-zA-Z0-9_-]*)?\.sql$/.exec(entry.name);
    if (!entry.isFile() || !match) throw new Error('无效的迁移文件名：' + entry.name);
    const version = BigInt(match[1]);
    if (versions.has(version)) throw new Error('重复的迁移版本：' + match[1]);
    versions.add(version);
    const sql = fs.readFileSync(path.join(dir, entry.name), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
    if (!sql.trim()) throw new Error('空迁移脚本：' + entry.name);
    const phase = /^-- jsy-migration: data\s*$/m.test(sql) ? 'data' : 'schema';
    return { name: entry.name, version, phase, sql, checksum: createHash('sha256').update(sql).digest('hex') };
  }).sort((a, b) => a.version < b.version ? -1 : a.version > b.version ? 1 : 0);
}

export function inspectMigrationHistory(db, files, includeData = false) {
  const exists = Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sql_migrations'").get());
  const checksummed = exists && db.prepare('PRAGMA table_info(sql_migrations)').all().some(row => row.name === 'checksum');
  const rows = exists ? db.prepare('SELECT name, applied_at' + (checksummed ? ', checksum' : ', NULL AS checksum') + ' FROM sql_migrations ORDER BY name').all() : [];
  const byName = new Map(files.map(file => [file.name, file]));
  const known = new Map(rows.map(row => [row.name, row]));
  const legacy = [];
  const latest = { schema: -1n, data: -1n };
  for (const row of rows) {
    const file = byName.get(row.name);
    if (!file) throw new Error('缺少已执行的迁移文件：' + row.name + '（不得删除、改名或降级部署）');
    if (row.checksum != null && row.checksum !== file.checksum) {
      throw new Error('已执行的迁移文件内容发生变化：' + row.name + '（请新增修正脚本）');
    }
    if (row.checksum == null) legacy.push(file);
    if (file.version > latest[file.phase]) latest[file.phase] = file.version;
  }
  const waiting = files.filter(file => !known.has(file.name));
  for (const file of waiting) {
    if (file.version < latest[file.phase]) throw new Error('不能补插早于已执行版本的迁移：' + file.name);
  }
  const pending = waiting.filter(file => includeData || file.phase === 'schema').sort((a,b) => Number(a.phase === 'data') - Number(b.phase === 'data'));
  return { exists, checksummed, applied: rows, legacy, pending, waiting };
}

function runScript(db, file) {
  if (typeof db.setAuthorizer !== 'function') {
    throw new Error('Node.js 的 SQLite 缺少迁移事务保护，请升级到最新 Node 24 LTS。');
  }
  // SQLite itself parses statements; a regexp cannot reliably detect nested
  // transactions or distinguish comments and string literals from SQL.
  const denied = new Set([
    constants.SQLITE_TRANSACTION, constants.SQLITE_SAVEPOINT,
    constants.SQLITE_ATTACH, constants.SQLITE_DETACH, constants.SQLITE_PRAGMA,
  ]);
  db.setAuthorizer((action, arg1, arg2) => {
    if (denied.has(action) || [arg1, arg2].some(value => typeof value === 'string' && value.toLowerCase() === 'sql_migrations')) return constants.SQLITE_DENY;
    if (action === constants.SQLITE_FUNCTION && arg2?.toLowerCase() === 'load_extension') return constants.SQLITE_DENY;
    return constants.SQLITE_OK;
  });
  try {
    db.exec(file.sql);
  } finally {
    db.setAuthorizer(null);
  }
}

// Caller holds BEGIN IMMEDIATE throughout the schema upgrade and this ledger
// update. A failing script rolls back all pending changes, including records.
export function applyMigrationHistory(db, plan) {
  db.exec('CREATE TABLE IF NOT EXISTS sql_migrations (name TEXT PRIMARY KEY, applied_at TEXT DEFAULT CURRENT_TIMESTAMP, checksum TEXT)');
  if (plan.exists && !plan.checksummed) db.exec('ALTER TABLE sql_migrations ADD COLUMN checksum TEXT');
  const adopt = db.prepare('UPDATE sql_migrations SET checksum = ? WHERE name = ? AND checksum IS NULL');
  for (const file of plan.legacy) adopt.run(file.checksum, file.name);
  const record = db.prepare('INSERT INTO sql_migrations (name, checksum) VALUES (?, ?)');
  for (const file of plan.pending) {
    try {
      runScript(db, file);
      record.run(file.name, file.checksum);
    } catch (cause) {
      throw new Error('SQL 迁移失败 ' + file.name + ' — ' + cause.message, { cause });
    }
  }
}

// A read-only connection to the same DB includes committed WAL data. Running
// VACUUM INTO while the caller holds the write reservation gives a consistent
// pre-upgrade snapshot and excludes concurrent writes during the upgrade.
export function snapshotDatabase(source, destination) {
  const reader = new DatabaseSync(source, { readOnly: true });
  try {
    reader.exec('PRAGMA busy_timeout=5000');
    reader.prepare('VACUUM INTO ?').run(destination);
  } finally {
    reader.close();
  }
  const verification = new DatabaseSync(destination, { readOnly: true });
  try {
    const rows = verification.prepare('PRAGMA quick_check').all();
    if (rows.length !== 1 || Object.values(rows[0])[0] !== 'ok') throw new Error('迁移备份完整性检查失败');
  } finally {
    verification.close();
  }
  return destination;
}

export function backupBeforeMigration(dbPath) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return snapshotDatabase(dbPath, dbPath + '.bak-schema-' + stamp + '-' + randomUUID() + '.db');
}
