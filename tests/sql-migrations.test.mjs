import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { migrateSql } from '../lib/sql-migrations.mjs';
import { openDb } from '../lib/db.mjs';

test('按顺序执行 SQL，跳过已完成脚本，失败回滚后可重试', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jsy-sql-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'test.db');
  const write = (name, sql) => fs.writeFileSync(path.join(dir, name), sql);
  write('0002.sql', 'INSERT INTO sample VALUES (1);');
  write('0001.sql', 'CREATE TABLE sample (v INTEGER);');
  migrateSql(file, dir);
  migrateSql(file, dir);
  write('0003.sql', 'INSERT INTO sample VALUES (5); INVALID;');
  assert.throws(() => migrateSql(file, dir), /0003.sql/);
  write('0003.sql', 'INSERT INTO sample VALUES (2);');
  migrateSql(file, dir);
  const db = new DatabaseSync(file);
  try {
    assert.equal(db.prepare('SELECT sum(v) AS total FROM sample').get().total, 3);
  } finally {
    db.close();
  }
});

test('迁移历史拒绝篡改、缺失、重复版本以及自管理事务，已有数据与记录不变', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jsy-safe-migration-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'test.db');
  const write = (name, sql) => fs.writeFileSync(path.join(dir, name), sql);
  write('0001_sample.sql', 'CREATE TABLE sample (v INTEGER); INSERT INTO sample VALUES (1);');
  migrateSql(file, dir);
  write('0002_bad.sql', 'INSERT INTO sample VALUES (99); COMMIT;');
  assert.throws(() => migrateSql(file, dir), /0002_bad\.sql/);
  const before = new DatabaseSync(file, { readOnly: true });
  assert.equal(before.prepare('SELECT SUM(v) AS total FROM sample').get().total, 1);
  assert.equal(before.prepare('SELECT COUNT(*) AS n FROM sql_migrations').get().n, 1);
  before.close();
  write('0002_bad.sql','INSERT INTO sample VALUES (2);');
  const result = migrateSql(file,dir);
  assert.ok(result.backupPath);
  const backup = new DatabaseSync(result.backupPath,{readOnly:true});
  assert.equal(backup.prepare('SELECT SUM(v) AS total FROM sample').get().total,1);
  backup.close();
  write('0001_sample.sql','SELECT 1;');
  assert.throws(()=>migrateSql(file,dir), /内容发生变化/);
  write('0001_sample.sql','CREATE TABLE sample (v INTEGER); INSERT INTO sample VALUES (1);');
  fs.renameSync(path.join(dir,'0001_sample.sql'),path.join(dir,'0001_renamed.sql'));
  assert.throws(()=>migrateSql(file,dir), /缺少已执行/);
  fs.renameSync(path.join(dir,'0001_renamed.sql'),path.join(dir,'0001_sample.sql'));
  write('0002_duplicate.sql','SELECT 1;');
  assert.throws(()=>migrateSql(file,dir), /重复的迁移版本/);
});

test('真实 1000 题迁移仅补缺失 ID，保留编辑题目和作答记录，重复执行不再运行', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jsy-seed-migration-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const migrations = path.join(dir, 'migrations');
  fs.mkdirSync(migrations);
  fs.copyFileSync(new URL('../lib/migrations/0001_seed_questions.sql', import.meta.url), path.join(migrations,'0001_seed_questions.sql'));
  const dbPath = path.join(dir, 'test.db');
  const { db } = openDb(dbPath, { migrationsDir: migrations });
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM questions').get().n, 0, '结构初始化不提前灌题');
  const source = fs.readFileSync(path.join(migrations,'0001_seed_questions.sql'),'utf8');
  const firstId = /VALUES \('([^']+)'/.exec(source)[1];
  db.prepare("INSERT INTO questions(id,subject,edition,grade,stem,options,answer,explain,created_at,updated_at) VALUES(?,'math','rjb',3,'edited','[\"a\",\"b\"]',0,'','','')").run(firstId);
  db.prepare("INSERT INTO question_stats(question_id,weight,correct_count,wrong_count,updated_at) VALUES(?,2,5,1,'')").run(firstId);
  db.prepare("INSERT INTO questions(id,subject,grade,stem,options,answer,created_at,updated_at) VALUES('custom','math',2,'custom','[\"a\",\"b\"]',0,'','')").run();
  db.close();
  const result=migrateSql(dbPath,migrations);
  assert.deepEqual(result.applied,['0001_seed_questions.sql']);
  assert.ok(result.backupPath);
  assert.deepEqual(migrateSql(dbPath,migrations).applied,[]);
  const verify=new DatabaseSync(dbPath,{readOnly:true});
  try {
    assert.equal(verify.prepare('SELECT COUNT(*) AS n FROM questions').get().n,1001);
    assert.equal(verify.prepare('SELECT stem FROM questions WHERE id=?').get(firstId).stem,'edited');
    assert.equal(verify.prepare('SELECT correct_count FROM question_stats WHERE question_id=?').get(firstId).correct_count,5);
    assert.equal(verify.prepare('SELECT stem FROM questions WHERE id=?').get('custom').stem,'custom');
    assert.equal(verify.prepare('SELECT COUNT(*) AS n FROM sql_migrations').get().n,1);
  } finally { verify.close(); }
});


test('迁移 CLI status/check 只读原库，apply 记录编号并生成升级前快照', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jsy-migration-cli-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const dbPath = path.join(dir,'legacy.db');
  const migrations = path.join(dir,'migrations');
  fs.mkdirSync(migrations);
  fs.copyFileSync(new URL('../lib/migrations/0001_seed_questions.sql', import.meta.url), path.join(migrations,'0001_seed_questions.sql'));
  const legacy = new DatabaseSync(dbPath);
  legacy.exec('CREATE TABLE test_save(v TEXT); INSERT INTO test_save VALUES (\'keep\');');
  legacy.close();
  const source = fs.readFileSync(dbPath);
  const seed = path.join(dir,'seed.json');
  fs.writeFileSync(seed, JSON.stringify({version: 1, questions: []}));
  function cli(command) {
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/db-schema.mjs',import.meta.url)), command, '--db', dbPath, '--json'], {
      env: {...process.env, JSYGAMES_MIGRATIONS_DIR: migrations, JSYGAMES_SEED: seed, JSYGAMES_BANK: path.join(dir,'absent.json')},
      encoding: 'utf8'
    });
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  }
  assert.equal(cli('status').pending.length,1);
  assert.equal(cli('check').status,'check-passed');
  assert.deepEqual(fs.readFileSync(dbPath), source, '预演不可改动正式数据库原始字节');
  const result = cli('apply');
  assert.ok(result.structure.backupPath);
  assert.deepEqual(result.data.applied,['0001_seed_questions.sql']);
  assert.equal(cli('status').pending.length,0);
  const verify = new DatabaseSync(dbPath,{readOnly:true});
  try {
    assert.equal(verify.prepare('SELECT v FROM test_save').get().v,'keep');
    assert.equal(verify.prepare('SELECT count(*) AS n FROM questions').get().n,1000);
  } finally { verify.close(); }
});
