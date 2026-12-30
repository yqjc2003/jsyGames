import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  SettingsError,
  getQuizBestMap,
  getSettings,
  recordQuizBest,
  saveSettings
} from '../lib/settings-store.mjs';
import { ensureBank, readBank, saveQuestions } from '../lib/question-bank.mjs';

async function makeTemp(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'jsygames-settings-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return {
    dir,
    dbPath: path.join(dir, 'data', 'jsyGames.db'),
    seedPath: path.join(dir, 'seed-questions.json'),
    legacyPath: path.join(dir, 'legacy-questions.json')
  };
}

function q(overrides = {}) {
  return {
    subject: 'math',
    grade: 3,
    stem: '9 + 6 = ?',
    options: ['14', '15', '16', '17'],
    answer: 1,
    explain: '9+6=15。',
    ...overrides
  };
}

test('设置：默认三年级+音效开；合并保存并持久化到 SQLite', async (t) => {
  const tmp = await makeTemp(t);
  const options = { dbPath: tmp.dbPath };

  const initial = await getSettings(options);
  assert.deepEqual(initial, {
    grade: 3,
    sound: true,
    editions: { chinese: 'rjb', math: 'rjb', english: 'rjb' },
    updatedAt: null
  });

  const savedGrade = await saveSettings({ grade: 5 }, options);
  assert.equal(savedGrade.grade, 5);
  assert.equal(savedGrade.sound, true);
  assert.ok(!Number.isNaN(Date.parse(savedGrade.updatedAt)));

  const savedSound = await saveSettings({ sound: false }, options);
  assert.equal(savedSound.grade, 5);
  assert.equal(savedSound.sound, false);

  const savedBoth = await saveSettings({ grade: 2, sound: true }, options);
  assert.equal(savedBoth.grade, 2);
  assert.equal(savedBoth.sound, true);

  // 重新打开数据库仍能读到
  const reopened = await getSettings(options);
  assert.equal(reopened.grade, 2);
  assert.equal(reopened.sound, true);
  assert.equal(reopened.updatedAt, savedBoth.updatedAt);

  assert.ok((await fs.stat(tmp.dbPath)).size > 0);
});

test('设置：非法输入被拒绝且不覆盖已有设置', async (t) => {
  const tmp = await makeTemp(t);
  const options = { dbPath: tmp.dbPath };
  await saveSettings({ grade: 4, sound: false }, options);

  const badPatches = [
    null,
    [],
    'grade=4',
    { grade: 0 },
    { grade: 7 },
    { grade: 3.5 },
    { grade: '3' },
    { sound: 'true' },
    { sound: 1 }
  ];
  for (const patch of badPatches) {
    await assert.rejects(
      () => saveSettings(patch, options),
      (error) => error instanceof SettingsError && error.code === 'INVALID_INPUT',
      `应拒绝 ${JSON.stringify(patch)}`
    );
  }
  const current = await getSettings(options);
  assert.equal(current.grade, 4);
  assert.equal(current.sound, false);
});

test('最佳成绩：只保留更优成绩（正确率优先，其次题数更多）并持久化', async (t) => {
  const tmp = await makeTemp(t);
  const options = { dbPath: tmp.dbPath };

  assert.deepEqual(await getQuizBestMap(options), {});

  const first = await recordQuizBest({ subject: 'math', grade: 3, correct: 3, total: 5 }, options);
  assert.equal(first.isNewBest, false);
  assert.equal(first.entry.correct, 3);
  assert.equal(first.entry.total, 5);
  assert.ok(!Number.isNaN(Date.parse(first.entry.at)));

  const worse = await recordQuizBest({ subject: 'math', grade: 3, correct: 2, total: 5 }, options);
  assert.equal(worse.isNewBest, false);
  assert.equal(worse.entry.correct, 3);
  assert.equal(worse.entry.total, 5);

  const equal = await recordQuizBest({ subject: 'math', grade: 3, correct: 3, total: 5 }, options);
  assert.equal(equal.isNewBest, false);
  assert.equal(equal.entry.correct, 3);

  const better = await recordQuizBest({ subject: 'math', grade: 3, correct: 4, total: 5 }, options);
  assert.equal(better.isNewBest, true);
  assert.equal(better.entry.correct, 4);
  assert.equal(better.entry.total, 5);

  // 正确率相同但题数更多视为更好；题数更少即使正确率相同也不覆盖
  const base = await recordQuizBest({ subject: 'english', grade: 3, correct: 2, total: 4 }, options);
  assert.equal(base.isNewBest, false);
  const moreTotal = await recordQuizBest({ subject: 'english', grade: 3, correct: 3, total: 6 }, options);
  assert.equal(moreTotal.isNewBest, true);
  assert.equal(moreTotal.entry.total, 6);
  const fewerTotal = await recordQuizBest({ subject: 'english', grade: 3, correct: 1, total: 2 }, options);
  assert.equal(fewerTotal.isNewBest, false);
  assert.equal(fewerTotal.entry.correct, 3);
  assert.equal(fewerTotal.entry.total, 6);

  const map = await getQuizBestMap(options);
  assert.equal(map['math-g3'].correct, 4);
  assert.equal(map['math-g3'].total, 5);
  assert.equal(map['english-g3'].total, 6);
});

test('最佳成绩：非法参数被拒绝', async (t) => {
  const tmp = await makeTemp(t);
  const options = { dbPath: tmp.dbPath };
  const badInputs = [
    { subject: 'art', grade: 3, correct: 1, total: 2 },
    { subject: 'math', grade: 0, correct: 1, total: 2 },
    { subject: 'math', grade: 3, correct: -1, total: 2 },
    { subject: 'math', grade: 3, correct: 3, total: 2 },
    { subject: 'math', grade: 3, correct: 1, total: 0 },
    { subject: 'math', grade: 3, correct: 1.5, total: 2 },
    { subject: 'math', grade: 3, correct: '1', total: 2 }
  ];
  for (const input of badInputs) {
    await assert.rejects(
      () => recordQuizBest(input, options),
      (error) => error instanceof SettingsError && error.code === 'INVALID_INPUT'
    );
  }
  assert.deepEqual(await getQuizBestMap(options), {});
});

test('题库、设置、最佳成绩共存于同一个 SQLite 数据库，互不干扰', async (t) => {
  const tmp = await makeTemp(t);
  const options = { dbPath: tmp.dbPath, seedPath: tmp.seedPath, legacyPath: tmp.legacyPath };

  const bank = await ensureBank(options);
  assert.equal(bank.questions.length, 0);

  await saveQuestions([q()], options);
  await saveSettings({ grade: 6, sound: false }, options);
  await recordQuizBest({ subject: 'math', grade: 6, correct: 5, total: 5 }, options);

  assert.equal((await readBank(options)).questions.length, 1);
  assert.equal((await getSettings(options)).grade, 6);
  assert.equal((await getQuizBestMap(options))['math-g6'].correct, 5);

  const files = await fs.readdir(path.dirname(tmp.dbPath));
  assert.deepEqual(files, ['jsyGames.db'], '三类数据都在同一个 SQLite 文件中');
});

test('设置：教材版本按科目保存，非法版本被拒绝', async (t) => {
  const tmp = await makeTemp(t);
  const options = { dbPath: tmp.dbPath };

  const saved = await saveSettings({ editions: { math: 'sjb', english: 'yl' } }, options);
  assert.deepEqual(saved.editions, { chinese: 'rjb', math: 'sjb', english: 'yl' });
  assert.deepEqual((await getSettings(options)).editions, saved.editions);

  const patched = await saveSettings({ editions: { math: 'rjb' } }, options);
  assert.deepEqual(patched.editions, { chinese: 'rjb', math: 'rjb', english: 'yl' });

  for (const bad of [{ math: 'yl' }, { english: 'sjb' }, { chinese: 'sjb' }, { math: 'xxx' }]) {
    await assert.rejects(() => saveSettings({ editions: bad }, options), SettingsError);
  }
});
