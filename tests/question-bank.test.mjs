import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

import { nextQuestionId, validateQuestion } from '../lib/question-schema.mjs';
import {
  QuestionBankError,
  deleteQuestions,
  ensureBank,
  getOverview,
  getQuestion,
  listQuestions,
  migrateQuestionBank,
  previewQuestions,
  readBank,
  recordQuestionResult,
  saveQuestions
} from '../lib/question-bank.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function makeTemp(t, prefix = 'jsygames-qb-') {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const dataDir = path.join(dir, 'data');
  return {
    dir,
    dataDir,
    dbPath: path.join(dataDir, 'jsyGames.db'),
    seedPath: path.join(dir, 'seed-questions.json'),
    legacyPath: path.join(dir, 'legacy-questions.json')
  };
}

function opts(tmp) {
  return { dbPath: tmp.dbPath, seedPath: tmp.seedPath, legacyPath: tmp.legacyPath };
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

async function withEnv(key, value, fn) {
  const previous = process.env[key];
  process.env[key] = value;
  try {
    return await fn();
  } finally {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
}

function jsonBank(questions, updatedAt = '2026-01-01T00:00:00.000Z') {
  return JSON.stringify({ version: 1, updatedAt, questions }, null, 2);
}

test('validateQuestion：合法题目通过，各种非法输入被拒绝', () => {
  const ok = validateQuestion(q());
  assert.equal(ok.valid, true);
  assert.deepEqual(ok.errors, []);

  const noExplain = validateQuestion({ ...q(), explain: undefined });
  assert.equal(noExplain.valid, true);
  assert.match(noExplain.warnings.join(' '), /explain/);

  const cases = [
    ['非对象', null, /对象/],
    ['空题干', q({ stem: '   ' }), /stem/],
    ['非法科目', q({ subject: 'physics' }), /subject/],
    ['年级越界 0', q({ grade: 0 }), /grade/],
    ['年级越界 7', q({ grade: 7 }), /grade/],
    ['年级非整数', q({ grade: 3.5 }), /grade/],
    ['options 非数组', q({ options: 'A/B' }), /options/],
    ['options 只有 1 项', q({ options: ['15'] }), /options/],
    ['options 超过 6 项', q({ options: ['1', '2', '3', '4', '5', '6', '7'] }), /options/],
    ['option 为空', q({ options: ['14', ' ', '16', '17'] }), /options/],
    ['option 非字符串', q({ options: ['14', 15, '16', '17'] }), /options/],
    ['options 去重后不足 2 项', q({ options: ['15', '15'] }), /去重/],
    ['answer 非整数', q({ answer: 1.5 }), /answer/],
    ['answer 负数', q({ answer: -1 }), /answer/],
    ['answer 越界', q({ answer: 4 }), /answer/],
    ['explain 非字符串', q({ explain: 123 }), /explain/],
    ['id 为空字符串', { ...q(), id: '  ' }, /id/]
  ];

  for (const [name, input, pattern] of cases) {
    const result = validateQuestion(input);
    assert.equal(result.valid, false, `${name} 应该校验失败`);
    assert.match(result.errors.join(' '), pattern, `${name} 的错误信息应匹配 ${pattern}`);
  }

  const partialDup = validateQuestion(q({ options: ['15', '15', '16', '17'] }));
  assert.equal(partialDup.valid, true, '仍有至少 2 个不同选项时应通过');
  assert.match(partialDup.warnings.join(' '), /重复选项/);
});

test('种子题库：1000 题（三年级上学期）、全部合法、ID 唯一、含教材版本', async () => {
  const seed = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'seed-questions.json'), 'utf8'));
  assert.equal(seed.version, 2);
  assert.equal(seed.questions.length, 1000);

  const ids = new Set();
  const counts = { chinese: 0, math: 0, english: 0 };
  const editionCounts = { rjb: 0, sjb: 0, yl: 0 };

  for (const [index, question] of seed.questions.entries()) {
    const result = validateQuestion(question);
    assert.equal(result.valid, true, `第 ${index} 题不合法：${result.errors.join('; ')}`);
    assert.equal(result.warnings.length, 0, `第 ${index} 题有警告：${result.warnings.join('; ')}`);
    assert.match(question.id, /^(chinese|math|english)(-sjb|-yl)?-g3-\d{3}$/);
    assert.equal(question.grade, 3, `第 ${index} 题应为三年级`);
    assert.equal(ids.has(question.id), false, `ID 重复：${question.id}`);
    ids.add(question.id);
    counts[question.subject] += 1;
    editionCounts[question.edition ?? 'rjb'] += 1;
  }

  assert.deepEqual(counts, { chinese: 200, math: 400, english: 400 });
  assert.deepEqual(editionCounts, { rjb: 600, sjb: 200, yl: 200 });
});

test('ensureBank：空库从种子导入 1000 题；优先迁入旧版 questions.json；无种子建空库且不重复灌入', async (t) => {
  const seedSource = path.join(ROOT, 'data', 'seed-questions.json');

  // 1) 空数据库 + 种子：导入 1000 题
  const seededTmp = await makeTemp(t);
  const seeded = await ensureBank({
    dbPath: seededTmp.dbPath,
    seedPath: seedSource,
    legacyPath: seededTmp.legacyPath
  });
  assert.equal(seeded.questions.length, 1000);
  assert.ok(seeded.updatedAt);
  const files = await fs.readdir(seededTmp.dataDir);
  assert.deepEqual(files, ['jsyGames.db'], 'SQLite 数据库文件应已生成');

  // 2) 旧版 JSON 存在且比种子优先：保留旧题库内容与时间戳
  const legacyTmp = await makeTemp(t);
  const legacyQuestion = q({ stem: '旧版 JSON 里的题' });
  await fs.writeFile(legacyTmp.legacyPath, jsonBank([legacyQuestion], '2026-02-02T00:00:00.000Z'));
  await fs.writeFile(legacyTmp.seedPath, jsonBank([q({ stem: '种子里的题' })]));
  const migrated = await ensureBank(opts(legacyTmp));
  assert.equal(migrated.questions.length, 1);
  assert.equal(migrated.questions[0].stem, '旧版 JSON 里的题');
  assert.equal(migrated.updatedAt, '2026-02-02T00:00:00.000Z');

  // 3) 无旧 JSON、无种子：空库；之后再放种子也不会重新灌入
  const emptyTmp = await makeTemp(t);
  const empty = await ensureBank(opts(emptyTmp));
  assert.equal(empty.questions.length, 0);
  assert.ok(empty.updatedAt);
  await fs.writeFile(emptyTmp.seedPath, jsonBank([q()]));
  const again = await ensureBank(opts(emptyTmp));
  assert.equal(again.questions.length, 0, '已完成初始化的库不应再次灌入种子');

  // 4) 删除全部题目后也不会重新灌种子
  const delTmp = await makeTemp(t);
  await fs.writeFile(delTmp.seedPath, jsonBank([q()]));
  const one = await ensureBank(opts(delTmp));
  assert.equal(one.questions.length, 1);
  const removed = await deleteQuestions([one.questions[0].id], opts(delTmp));
  assert.equal(removed.deleted, 1);
  const afterDelete = await ensureBank(opts(delTmp));
  assert.equal(afterDelete.questions.length, 0);

  // 5) 损坏的 SQLite 文件：报错且不覆盖
  const corruptTmp = await makeTemp(t);
  await fs.mkdir(corruptTmp.dataDir, { recursive: true });
  await fs.writeFile(corruptTmp.dbPath, 'this is not a sqlite database');
  await assert.rejects(
    () => ensureBank(opts(corruptTmp)),
    (error) => error instanceof QuestionBankError && error.code === 'BANK_CORRUPT'
  );
  assert.equal(await fs.readFile(corruptTmp.dbPath, 'utf8'), 'this is not a sqlite database');

  // 6) 旧版 JSON 损坏：拒绝导入而不是悄悄丢题
  const badLegacyTmp = await makeTemp(t);
  await fs.writeFile(badLegacyTmp.legacyPath, '{not json');
  await assert.rejects(
    () => ensureBank(opts(badLegacyTmp)),
    (error) => error instanceof QuestionBankError && error.code === 'BANK_CORRUPT'
  );
  assert.equal(await fs.readFile(badLegacyTmp.legacyPath, 'utf8'), '{not json');
});

test('saveQuestions：自动编号、更新、append 规则、全有或全无与事务写入', async (t) => {
  const tmp = await makeTemp(t);
  await ensureBank(opts(tmp));

  const first = await saveQuestions(
    [
      q({ stem: '  9 + 6 = ?  ', options: ['14 ', ' 15', '16', '17'] }),
      q({ subject: 'chinese', grade: 3, stem: '“大”的反义词是？', options: ['小', '多', '高', '白'], answer: 0, explain: '大小相对。' })
    ],
    opts(tmp)
  );
  assert.equal(first.added, 2);
  assert.equal(first.updated, 0);
  assert.equal(first.skippedDuplicates, 0);
  assert.deepEqual(first.ids, ['math-g3-001', 'chinese-g3-001']);
  assert.equal(first.total, 2);

  const stored = await getQuestion('math-g3-001', opts(tmp));
  assert.equal(stored.stem, '9 + 6 = ?');
  assert.deepEqual(stored.options, ['14', '15', '16', '17']);

  // upsert 已有 id：更新
  const update = await saveQuestions(
    [{ ...q({ stem: '9 + 6 等于多少？', explain: '更新后的解析。' }), id: 'math-g3-001' }],
    opts(tmp)
  );
  assert.equal(update.updated, 1);
  assert.equal(update.added, 0);
  assert.equal(update.total, 2);
  assert.equal((await getQuestion('math-g3-001', opts(tmp))).stem, '9 + 6 等于多少？');

  // append 无 id：自动编号为下一个序号
  const appended = await saveQuestions([q({ stem: '7 × 8 = ?', options: ['54', '56', '58', '64'], answer: 1 })], {
    ...opts(tmp),
    mode: 'append'
  });
  assert.equal(appended.added, 1);
  assert.deepEqual(appended.ids, ['math-g3-002']);

  // append 已存在 id：整批拒绝
  await assert.rejects(
    () =>
      saveQuestions(
        [
          q({ stem: '新题不该写入' }),
          { ...q({ stem: '尝试重复 id' }), id: 'math-g3-001' }
        ],
        { ...opts(tmp), mode: 'append' }
      ),
    (error) =>
      error instanceof QuestionBankError &&
      error.code === 'VALIDATION_FAILED' &&
      error.details.errors.some((item) => item.index === 1)
  );
  assert.equal((await readBank(opts(tmp))).questions.length, 3, '失败批次不应写入任何题目');

  // 全有或全无：第二条非法，整批不写
  const before = await readBank(opts(tmp));
  await assert.rejects(
    () =>
      saveQuestions([q({ stem: '合法的新题' }), q({ stem: '', options: ['a', 'a'], answer: 9 })], opts(tmp)),
    (error) => {
      assert.equal(error.code, 'VALIDATION_FAILED');
      assert.equal(error.details.errors.length, 1);
      assert.equal(error.details.errors[0].index, 1);
      assert.ok(error.details.errors[0].errors.length >= 3);
      return true;
    }
  );
  assert.deepEqual(await readBank(opts(tmp)), before, '校验失败时题库不应变化');

  // 同批次重复 id 拒绝
  await assert.rejects(
    () =>
      saveQuestions(
        [
          { ...q({ stem: '题目甲' }), id: 'dup-id' },
          { ...q({ stem: '题目乙' }), id: 'dup-id' }
        ],
        opts(tmp)
      ),
    (error) => error.code === 'VALIDATION_FAILED' && /重复出现/.test(error.details.errors[0].errors.join(' '))
  );

  // 数据库中为 3 题，数据目录只有数据库文件（无遗留临时文件）
  const finalBank = await readBank(opts(tmp));
  assert.equal(finalBank.version, 2);
  assert.ok(!Number.isNaN(Date.parse(finalBank.updatedAt)));
  assert.equal(finalBank.questions.length, 3);
  assert.deepEqual(await fs.readdir(tmp.dataDir), ['jsyGames.db']);
});

test('去重规则：同科目同年级规范化题干重复跳过，不同年级或带 id 不跳过', async (t) => {
  const tmp = await makeTemp(t);
  await ensureBank(opts(tmp));

  await saveQuestions([q({ stem: '24 × 3 = ?', options: ['62', '72', '82', '69'] })], opts(tmp));

  const result = await saveQuestions(
    [
      // 全角数字、全角等号、不同空白：规范化后与已有题干相同
      q({ stem: '２４ × ３ ＝ ？', options: ['62', '72', '82', '69'] }),
      // 同批次第二次重复
      q({ stem: '24×3=?', options: ['62', '72', '82', '69'] }),
      // 不同年级不算重复
      q({ grade: 4, stem: '24 × 3 = ?', options: ['62', '72', '82', '69'] }),
      // 英语大小写不敏感
      q({ subject: 'english', grade: 3, stem: 'Choose the word: Apple', options: ['A', 'B', 'C', 'D'], answer: 0 })
    ],
    opts(tmp)
  );

  assert.equal(result.skippedDuplicates, 2);
  assert.equal(result.added, 2);
  assert.equal(result.updated, 0);
  assert.equal(result.duplicates.length, 2);
  assert.equal(result.duplicates[0].duplicateOf, 'math-g3-001');
  assert.equal(result.duplicates[1].duplicateOf, 'math-g3-001');
  assert.equal(result.total, 3);
  assert.deepEqual(result.ids, ['math-g4-001', 'english-g3-001']);

  const before = await readBank(opts(tmp));
  const again = await saveQuestions(
    [q({ subject: 'english', grade: 3, stem: 'choose the word: APPLE', options: ['A', 'B', 'C', 'D'], answer: 0 })],
    opts(tmp)
  );
  assert.equal(again.skippedDuplicates, 1);
  assert.equal(again.added, 0);
  assert.equal(again.changed, false);
  assert.equal((await readBank(opts(tmp))).updatedAt, before.updatedAt, '全部跳过时不更新时间戳');

  // 带已有 id：视为更新，不受重复限制
  const updated = await saveQuestions(
    [{ ...q({ stem: '24 × 3 = ?' }), id: 'math-g3-001', explain: '用 id 更新。' }],
    opts(tmp)
  );
  assert.equal(updated.updated, 1);
  assert.equal(updated.skippedDuplicates, 0);
  assert.equal((await getQuestion('math-g3-001', opts(tmp))).explain, '用 id 更新。');
});

test('previewQuestions：只校验不写入，返回错误、动作与 ID 预览', async (t) => {
  const tmp = await makeTemp(t);
  await ensureBank(opts(tmp));
  await saveQuestions([q({ stem: '24 × 3 = ?', options: ['62', '72', '82', '69'] })], opts(tmp));
  const before = await readBank(opts(tmp));

  const preview = await previewQuestions(
    [
      q({ stem: '新题一' }),
      q({ stem: '24×3=?' }),
      q({ stem: '新题二' }),
      q({ stem: '', answer: 99 }),
      { ...q({ stem: '更新已有题' }), id: 'math-g3-001' }
    ],
    opts(tmp)
  );

  assert.equal(preview.valid, false);
  assert.equal(preview.total, 5);
  assert.deepEqual(preview.summary, { invalid: 1, add: 2, update: 1, skipDuplicate: 1 });
  assert.equal(preview.items[0].action, 'add');
  assert.equal(preview.items[0].id, 'math-g3-002');
  assert.equal(preview.items[1].action, 'skipDuplicate');
  assert.equal(preview.items[1].duplicateOf, 'math-g3-001');
  assert.equal(preview.items[1].id, null);
  assert.equal(preview.items[2].action, 'add');
  assert.equal(preview.items[2].id, 'math-g3-003', '被跳过的重复题不占用序号');
  assert.equal(preview.items[3].valid, false);
  assert.ok(preview.items[3].errors.length >= 2);
  assert.equal(preview.items[4].action, 'update');
  assert.equal(preview.ids.includes('math-g3-001'), true);
  assert.deepEqual(preview.ids, ['math-g3-002', 'math-g3-003', 'math-g3-001']);
  assert.equal(preview.dbPath, tmp.dbPath);
  assert.deepEqual(await readBank(opts(tmp)), before, 'preview 不应改动题库');

  const good = await previewQuestions([q({ stem: '一道全新的题' })], opts(tmp));
  assert.equal(good.valid, true);
  assert.equal(good.summary.add, 1);

  await assert.rejects(() => previewQuestions([], opts(tmp)), (error) => error.code === 'INVALID_INPUT');
  await assert.rejects(() => previewQuestions('not-array', opts(tmp)), (error) => error.code === 'INVALID_INPUT');
});

test('listQuestions / getQuestion / deleteQuestions / getOverview', async (t) => {
  const tmp = await makeTemp(t);
  await ensureBank(opts(tmp));
  await saveQuestions(
    [
      q({ stem: '数学三年级一' }),
      q({ grade: 4, stem: '数学四年级一' }),
      q({ subject: 'chinese', grade: 3, stem: '语文三年级一', options: ['甲', '乙', '丙', '丁'], answer: 0, explain: '语文题解析。' }),
      q({ subject: 'english', grade: 1, stem: 'English one', options: ['A', 'B', 'C', 'D'], answer: 0 })
    ],
    opts(tmp)
  );

  const all = await listQuestions(opts(tmp));
  assert.equal(all.total, 4);
  assert.equal(all.returned, 4);
  assert.equal('answer' in all.questions[0], false, '列表摘要不返回答案');

  const mathG3 = await listQuestions({ ...opts(tmp), grade: 3, subject: 'math' });
  assert.equal(mathG3.total, 1);
  assert.equal(mathG3.questions[0].stem, '数学三年级一');

  const paged = await listQuestions({ ...opts(tmp), limit: 2, offset: 1 });
  assert.equal(paged.total, 4);
  assert.equal(paged.returned, 2);
  assert.equal(paged.questions[0].id, 'math-g4-001');
  assert.equal(paged.questions[1].id, 'chinese-g3-001');

  const clamped = await listQuestions({ ...opts(tmp), limit: 999 });
  assert.equal(clamped.limit, 200);

  await assert.rejects(() => listQuestions({ ...opts(tmp), grade: 9 }), (error) => error.code === 'INVALID_INPUT');
  await assert.rejects(() => listQuestions({ ...opts(tmp), subject: 'art' }), (error) => error.code === 'INVALID_INPUT');

  const full = await getQuestion('chinese-g3-001', opts(tmp));
  assert.equal(full.subject, 'chinese');
  assert.equal(full.answer, 0);
  assert.equal(full.explain, '语文题解析。');
  assert.equal(await getQuestion('not-exist', opts(tmp)), null);

  const overview = await getOverview(opts(tmp));
  assert.equal(overview.total, 4);
  assert.equal(overview.storage, 'sqlite');
  assert.equal(overview.dbPath, tmp.dbPath);
  assert.equal(overview.matrix.math[3], 1);
  assert.equal(overview.matrix.math[4], 1);
  assert.equal(overview.matrix.chinese[3], 1);
  assert.equal(overview.matrix.english[1], 1);
  assert.equal(overview.bySubject.math.total, 2);
  assert.equal(overview.byGrade[3].total, 2);

  const bankBefore = await readBank(opts(tmp));
  const del = await deleteQuestions(['math-g3-001', 'missing-id', 'math-g3-001'], opts(tmp));
  assert.equal(del.deleted, 1);
  assert.deepEqual(del.notFound, ['missing-id']);
  assert.deepEqual(del.removedIds, ['math-g3-001']);
  assert.equal(del.total, 3);

  const bankAfter = await readBank(opts(tmp));
  assert.equal(bankAfter.questions.length, 3);
  assert.notEqual(bankAfter.updatedAt, bankBefore.updatedAt);

  const none = await deleteQuestions(['still-missing'], opts(tmp));
  assert.equal(none.deleted, 0);
  assert.deepEqual(none.notFound, ['still-missing']);
  assert.equal(none.changed, false);
  assert.equal(none.updatedAt, bankAfter.updatedAt);

  await assert.rejects(() => deleteQuestions('math-g3-001', opts(tmp)), (error) => error.code === 'INVALID_INPUT');
  await assert.rejects(() => deleteQuestions([123], opts(tmp)), (error) => error.code === 'INVALID_INPUT');
});

test('环境变量 JSYGAMES_DB / JSYGAMES_SEED / JSYGAMES_BANK 可覆盖默认路径', async (t) => {
  const tmp = await makeTemp(t);
  const envDb = path.join(tmp.dir, 'env', 'custom.db');
  const envSeed = path.join(tmp.dir, 'env', 'custom-seed.json');
  const envLegacy = path.join(tmp.dir, 'env', 'custom-bank.json');
  await fs.mkdir(path.dirname(envDb), { recursive: true });
  await fs.writeFile(envSeed, jsonBank([q()], '2026-02-02T00:00:00.000Z'));

  await withEnv('JSYGAMES_DB', envDb, async () => {
    await withEnv('JSYGAMES_SEED', envSeed, async () => {
      await withEnv('JSYGAMES_BANK', envLegacy, async () => {
        const bank = await ensureBank();
        assert.equal(bank.questions.length, 1);
        const saved = await saveQuestions([q({ stem: '环境变量路径下的新题' })]);
        assert.equal(saved.added, 1);
        assert.equal(saved.total, 2);
        const reopened = await ensureBank();
        assert.equal(reopened.questions.length, 2);
      });
    });
  });
  const stat = await fs.stat(envDb);
  assert.ok(stat.size > 0, '应在 JSYGAMES_DB 指定位置生成数据库文件');
  await assert.rejects(() => fs.access(envLegacy), '不应再生成旧版 JSON 题库');

  // JSYGAMES_BANK 仍可用于迁移旧 JSON 题库
  const legacyTmp = await makeTemp(t);
  const envDb2 = path.join(legacyTmp.dir, 'env2', 'custom.db');
  const legacyFile = path.join(legacyTmp.dir, 'env2', 'questions.json');
  await fs.mkdir(path.dirname(legacyFile), { recursive: true });
  await fs.writeFile(legacyFile, jsonBank([q({ stem: '来自 JSYGAMES_BANK 的旧题' })]));
  await withEnv('JSYGAMES_DB', envDb2, async () => {
    await withEnv('JSYGAMES_BANK', legacyFile, async () => {
      await withEnv('JSYGAMES_SEED', legacyTmp.seedPath, async () => {
        const imported = await ensureBank();
        assert.equal(imported.questions.length, 1);
        assert.equal(imported.questions[0].stem, '来自 JSYGAMES_BANK 的旧题');
      });
    });
  });
});

test('并发保存：同一题库路径的批量写入串行化，不丢题', async (t) => {
  const tmp = await makeTemp(t);
  await ensureBank(opts(tmp));

  const [a, b, c] = await Promise.all([
    saveQuestions([q({ stem: '并发题一' })], opts(tmp)),
    saveQuestions([q({ stem: '并发题二' })], opts(tmp)),
    saveQuestions([q({ stem: '并发题三' })], opts(tmp))
  ]);

  assert.equal(a.added, 1);
  assert.equal(b.added, 1);
  assert.equal(c.added, 1);
  const ids = [a.ids[0], b.ids[0], c.ids[0]].sort();
  assert.deepEqual(ids, ['math-g3-001', 'math-g3-002', 'math-g3-003']);
  const bank = await readBank(opts(tmp));
  assert.equal(bank.questions.length, 3);
});

test('题目权重：默认 1，recordQuestionResult 答错提权/答对降权，保存保留、删除清理', async (t) => {
  const tmp = await makeTemp(t);
  await ensureBank(opts(tmp));
  const saved = await saveQuestions([q({ stem: '权重测试题' })], opts(tmp));
  const id = saved.ids[0];

  assert.equal((await getQuestion(id, opts(tmp))).weight, 1);
  assert.equal((await readBank(opts(tmp))).questions[0].weight, 1);
  const listed = await listQuestions(opts(tmp));
  assert.equal(listed.questions[0].weight, 1);
  const beforeResult = await readBank(opts(tmp));

  const wrong = await recordQuestionResult(id, false, opts(tmp));
  assert.deepEqual(wrong, { id, correct: false, weight: 2, previousWeight: 1 });
  assert.equal((await getQuestion(id, opts(tmp))).weight, 2);
  const afterWrong = await readBank(opts(tmp));
  assert.equal(afterWrong.questions[0].weight, 2);
  assert.equal(afterWrong.updatedAt, beforeResult.updatedAt, '记录权重不应更新题库内容时间戳');

  const right = await recordQuestionResult(id, true, opts(tmp));
  assert.deepEqual(right, { id, correct: true, weight: 1.2, previousWeight: 2 });
  assert.equal((await getQuestion(id, opts(tmp))).weight, 1.2);

  // 同 id 更新内容时权重保留
  const updated = await saveQuestions([{ ...q({ stem: '权重测试题（改）' }), id }], opts(tmp));
  assert.equal(updated.updated, 1);
  assert.equal((await getQuestion(id, opts(tmp))).weight, 1.2);

  // 删除题目同步清理权重，同 id 重新保存回到 1
  const removed = await deleteQuestions([id], opts(tmp));
  assert.equal(removed.deleted, 1);
  const reAdded = await saveQuestions([{ ...q({ stem: '权重重置测试' }), id }], opts(tmp));
  assert.equal(reAdded.added, 1);
  assert.equal((await getQuestion(id, opts(tmp))).weight, 1);

  await assert.rejects(() => recordQuestionResult('', true, opts(tmp)), (error) => error.code === 'INVALID_INPUT');
  await assert.rejects(() => recordQuestionResult(123, true, opts(tmp)), (error) => error.code === 'INVALID_INPUT');
  await assert.rejects(() => recordQuestionResult(id, 'yes', opts(tmp)), (error) => error.code === 'INVALID_INPUT');
  await assert.rejects(() => recordQuestionResult('no-such-id', true, opts(tmp)), (error) => error.code === 'NOT_FOUND');
});

test('旧库迁移：缺少 question_stats 表的数据库打开时自动补表并返回默认权重 1', async (t) => {
  const tmp = await makeTemp(t);
  await fs.mkdir(tmp.dataDir, { recursive: true });
  const legacy = new DatabaseSync(tmp.dbPath);
  legacy.exec(`
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE questions (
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
  `);
  const now = '2026-01-01T00:00:00.000Z';
  const insertMeta = legacy.prepare('INSERT INTO meta (key, value) VALUES (?, ?)');
  insertMeta.run('questions_initialized', '1');
  insertMeta.run('questions_version', '1');
  insertMeta.run('questions_updated_at', now);
  legacy
    .prepare(
      `INSERT INTO questions (id, subject, grade, stem, options, answer, explain, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run('math-g3-001', 'math', 3, '旧库题目', JSON.stringify(['A', 'B']), 0, '', now, now);
  legacy.close();

  const bank = await readBank(opts(tmp));
  assert.equal(bank.questions.length, 1);
  assert.equal(bank.questions[0].weight, 1);

  const wrong = await recordQuestionResult('math-g3-001', false, opts(tmp));
  assert.equal(wrong.weight, 2);
  assert.equal((await readBank(opts(tmp))).questions[0].weight, 2);
});

test('nextQuestionId：取同前缀最大序号 +1 并补零', () => {
  const existing = [
    { id: 'math-g3-001' },
    { id: 'math-g3-007' },
    { id: 'math-g3-abc' },
    { id: 'math-g4-099' },
    { id: 'chinese-g3-050' }
  ];
  assert.equal(nextQuestionId(existing, { subject: 'math', grade: 3 }), 'math-g3-008');
  assert.equal(nextQuestionId(existing, { subject: 'math', grade: 4 }), 'math-g4-100');
  assert.equal(nextQuestionId(existing, { subject: 'english', grade: 3 }), 'english-g3-001');
  assert.equal(nextQuestionId([], { subject: 'chinese', grade: 1 }), 'chinese-g1-001');
  assert.equal(
    nextQuestionId(existing, { subject: 'math', grade: 3, edition: 'sjb' }),
    'math-sjb-g3-001'
  );
});

test('教材版本：同科不同版本题目并存，去重与 ID 按版本隔离', async (t) => {
  const tmp = await makeTemp(t);
  const options = { dbPath: tmp.dbPath, seedPath: tmp.seedPath, legacyPath: tmp.legacyPath };
  const res = await saveQuestions(
    [
      { subject: 'math', edition: 'rjb', grade: 3, stem: '24 × 3 = ?', options: ['62', '72', '82', '69'], answer: 1, explain: '' },
      { subject: 'math', edition: 'sjb', grade: 3, stem: '24 × 3 = ?', options: ['62', '72', '82', '69'], answer: 1, explain: '' },
      { subject: 'english', edition: 'yl', grade: 3, stem: 'Hello, I am Mike.', options: ['你好', '再见', '谢谢', '对不起'], answer: 0, explain: '' }
    ],
    options
  );
  assert.equal(res.added, 3);
  assert.equal(res.skippedDuplicates, 0);
  assert.deepEqual(res.ids, ['math-g3-001', 'math-sjb-g3-001', 'english-yl-g3-001']);

  const sjb = await listQuestions({ ...options, edition: 'sjb' });
  assert.equal(sjb.total, 1);
  assert.equal(sjb.questions[0].edition, 'sjb');
  const yl = await listQuestions({ ...options, edition: 'yl' });
  assert.equal(yl.total, 1);
  assert.equal(yl.questions[0].id, 'english-yl-g3-001');

  const ov = await getOverview(options);
  assert.equal(ov.total, 3);
  assert.deepEqual(ov.byEdition.rjb.subjects, { chinese: 0, math: 1, english: 0 });
  assert.equal(ov.byEdition.sjb.total, 1);
  assert.equal(ov.byEdition.yl.total, 1);

  // 同版本内重复题干仍会被跳过
  const dup = await saveQuestions(
    [{ subject: 'math', edition: 'sjb', grade: 3, stem: '24 × 3 = ?', options: ['1', '2'], answer: 0, explain: '' }],
    options
  );
  assert.equal(dup.added, 0);
  assert.equal(dup.skippedDuplicates, 1);

  // 非法版本组合被拒绝
  await assert.rejects(
    () => saveQuestions([{ subject: 'chinese', edition: 'sjb', grade: 3, stem: '测试', options: ['A', 'B'], answer: 0 }], options),
    (error) => error.code === 'VALIDATION_FAILED'
  );
});

test('migrateQuestionBank：旧库自动升级到新版种子 1000 题并备份，重复执行幂等；sync 只补缺失', async (t) => {
  const seedSource = path.join(ROOT, 'data', 'seed-questions.json');
  const seed = JSON.parse(await fs.readFile(seedSource, 'utf8'));
  const tmp = await makeTemp(t);

  // 模拟旧库：旧种子题（含非三年级）已初始化，之后部署包更新了种子
  await fs.writeFile(
    tmp.seedPath,
    JSON.stringify({
      version: 1,
      updatedAt: '2026-12-28T07:55:40.125Z',
      questions: [
        { subject: 'math', grade: 1, stem: '旧版一年级题', options: ['1', '2'], answer: 0, explain: '旧题' },
        { subject: 'chinese', grade: 3, stem: '旧版三年级题', options: ['A', 'B'], answer: 0, explain: '旧题' }
      ]
    })
  );
  await ensureBank(opts(tmp));
  await fs.writeFile(tmp.seedPath, JSON.stringify(seed));

  const first = await migrateQuestionBank({ ...opts(tmp), mode: 'auto' });
  assert.equal(first.status, 'replaced');
  assert.equal(first.before, 2);
  assert.equal(first.after, 1000);
  assert.ok(first.backupPath && first.backupPath.endsWith('.json'));
  const backup = JSON.parse(await fs.readFile(first.backupPath, 'utf8'));
  assert.equal(backup.questions.length, 2);
  assert.equal((await readBank(opts(tmp))).questions.length, 1000);

  const second = await migrateQuestionBank({ ...opts(tmp), mode: 'auto' });
  assert.equal(second.status, 'up-to-date');
  assert.equal(second.after, 1000);

  // sync 模式：只补缺失题，保留用户自定义题
  const customTmp = await makeTemp(t);
  await fs.writeFile(
    customTmp.seedPath,
    JSON.stringify({ version: 2, updatedAt: '2026-12-29T00:00:00.000Z', questions: seed.questions.slice(0, 2) })
  );
  await ensureBank(opts(customTmp));
  const saved = await saveQuestions(
    [{ subject: 'math', grade: 3, stem: '用户自定义题', options: ['1', '2'], answer: 0, explain: '自定义' }],
    opts(customTmp)
  );
  assert.equal(saved.added, 1);
  await fs.writeFile(
    customTmp.seedPath,
    JSON.stringify({ version: 2, updatedAt: '2026-12-29T00:00:00.000Z', questions: seed.questions.slice(0, 3) })
  );
  const synced = await migrateQuestionBank({ ...opts(customTmp), mode: 'sync' });
  assert.equal(synced.status, 'synced');
  assert.equal(synced.before, 3);
  assert.equal(synced.after, 4);
  assert.equal(synced.inserted, 1);
  const bank = await readBank(opts(customTmp));
  assert.ok(bank.questions.some((question) => question.stem === '用户自定义题'));
});
