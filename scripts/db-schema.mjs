#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDb, resolveDbPath, SCHEMA_VERSION } from '../lib/db.mjs';
import { ensureBank } from '../lib/question-bank.mjs';
import { readMigrationFiles, inspectMigrationHistory, snapshotDatabase } from '../lib/migration-engine.mjs';

function argumentsFor(argv) {
  const command = argv[0] || 'status';
  if (!['status','check','apply'].includes(command)) throw Error('用法：npm run db:schema -- status|check|apply [--db PATH] [--json]');
  let dbPath, json = false;
  for (let i = 1; i < argv.length; i++) {
    if (argv[i] === '--json') json = true;
    else if (argv[i] === '--db' && argv[i+1] && !argv[i+1].startsWith('--')) dbPath = argv[++i];
    else throw Error('未知或不完整参数：' + argv[i]);
  }
  return { command, dbPath: resolveDbPath(dbPath), json };
}
function status(dbPath) {
  const files = readMigrationFiles();
  const fileList = files.map(({ name, phase }) => ({ name, phase }));
  if (!fs.existsSync(dbPath)) return { database: dbPath, exists: false, version: 0, target: SCHEMA_VERSION, applied: [], pending: fileList };
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    db.exec('PRAGMA busy_timeout=5000');
    const version = db.prepare('PRAGMA user_version').get().user_version;
    if (version > SCHEMA_VERSION) throw Error('数据库结构版本高于当前程序，不允许降级');
    const plan = inspectMigrationHistory(db, files, true);
    return { database: dbPath, exists: true, version, target: SCHEMA_VERSION, applied: plan.applied.map(row => ({ name: row.name, appliedAt: row.applied_at, verified: row.checksum != null })), pending: plan.pending.map(({name,phase})=>({name,phase})) };
  } finally { db.close(); }
}
function migrateFile(dbPath, skipBackup = false) {
  const { db, migration } = openDb(dbPath, { skipBackup, includeData: true });
  try { return migration; } finally { db.close(); }
}
async function check(dbPath) {
  const before = status(dbPath);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jsy-schema-check-'));
  try {
    const copy = path.join(dir, 'check.db');
    if (before.exists) snapshotDatabase(dbPath, copy);
    // Mirror startup, including legacy initialization, entirely on the copy.
    const initial = openDb(copy, { skipBackup: true });
    initial.db.close();
    await ensureBank({ dbPath: copy });
    const result = migrateFile(copy, true);
    return { status: 'check-passed', database: dbPath, appliedOnCopy: [...initial.migration.applied, ...result.applied], target: result.version };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const { command, dbPath, json } = argumentsFor(process.argv.slice(2));
try {
  let result;
  if (command === 'status') result = status(dbPath);
  else if (command === 'check') result = await check(dbPath);
  else {
    // Existing database is protected by openDb's verified pre-upgrade backup.
    // Initialization preserves legacy JSON import priority before data scripts.
    const initial = openDb(dbPath);
    initial.db.close();
    await ensureBank({ dbPath });
    result = { structure: initial.migration, data: migrateFile(dbPath) };
  }
  if (json) console.log(JSON.stringify(result, null, 2));
  else if (command === 'status') {
    console.log('数据库：' + result.database);
    console.log('基础结构：' + result.version + ' → ' + result.target);
    console.log('已执行：' + (result.applied.map(r=>r.name).join(', ') || '无'));
    console.log('待执行：' + (result.pending.map(r=>r.name).join(', ') || '无'));
  } else console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error('[db:schema] ' + error.message);
  if (error.details?.backupPath) console.error('升级前备份：' + error.details.backupPath);
  process.exitCode = 1;
}
