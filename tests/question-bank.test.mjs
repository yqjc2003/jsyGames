import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { nextQuestionId, validateQuestion } from '../lib/question-schema.mjs';
import {
  QuestionBankError,
  deleteQuestions,
  ensureBank,
  getOverview,
  getQuestion,
  listQuestions,
  previewQuestions,
  readBank,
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
    bankPath: path.join(dataDir, 'questions.json'),
    seedPath: path.join(dataDir, 'seed-questions.json')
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

test('种子题库：60 题、全部合法、ID 唯一、三科各 20 题且覆盖 1–6 年级', async () => {
  const seed = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'seed-questions.json'), 'utf8'));
  assert.equal(seed.version, 1);
  assert.equal(seed.questions.length, 60);

  const ids = new Set();
  const counts = { chinese: 0, math: 0, english: 0 };
  const gradeCounts = new Map();

  for (const [index, question] of seed.questions.entries()) {
    const result = validateQuestion(question);
    assert.equal(result.valid, true, `第 ${index} 题不合法：${result.errors.join('; ')}`);
    assert.equal(result.warnings.length, 0, `第 ${index} 题有警告：${result.warnings.join('; ')}`);
    assert.match(question.id, /^(chinese|math|english)-g[1-6]-\d{3}$/);
    assert.equal(ids.has(question.id), false, `ID 重复：${question.id}`);
    ids.add(question.id);
    counts[question.subject] += 1;
    const key = `${question.subject}-g${question.grade}`;
    gradeCounts.set(key, (gradeCounts.get(key) ?? 0) + 1);
  }

  assert.deepEqual(counts, { chinese: 20, math: 20, english: 20 });
  for (const subject of ['chinese', 'math', 'english']) {
    assert.equal(gradeCounts.get(`${subject}-g3`), 12, `${subject} 三年级应有 12 题`);
    for (let grade = 1; grade <= 6; grade += 1) {
      assert.ok(
        (gradeCounts.get(`${subject}-g${grade}`) ?? 0) >= 1,
        `${subject} ${grade} 年级至少要有 1 题`
      );
    }
  }

  const runtime = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'questions.json'), 'utf8'));
  assert.deepEqual(runtime, seed, '初始 data/questions.json 应与种子题库一致');
});

test('ensureBank：缺题库时从种子复制；无种子创建空题库；损坏题库不被覆盖', async (t) => {
  const tmp = await makeTemp(t);

  await fs.mkdir(tmp.dataDir, { recursive: true });
  await fs.writeFile(tmp.seedPath, JSON.stringify({ version: 1, updatedAt: '2026-01-01T00:00:00.000Z', questions: [q()] }));
  const created = await ensureBank({ bankPath: tmp.bankPath, seedPath: tmp.seedPath });
  assert.equal(created.questions.length, 1);
  assert.equal(created.updatedAt, '2026-01-01T00:00:00.000Z');
  const onDisk = JSON.parse(await fs.readFile(tmp.bankPath, 'utf8'));
  assert.equal(onDisk.questions[0].stem, '9 + 6 = ?');

  const emptyPath = path.join(tmp.dir, 'empty', 'questions.json');
  const empty = await ensureBank({ bankPath: emptyPath, seedPath: path.join(tmp.dir, 'no-seed.json') });
  assert.equal(empty.questions.length, 0);
  assert.ok(empty.updatedAt);

  const corruptPath = path.join(tmp.dir, 'corrupt.json');
  await fs.writeFile(corruptPath, '{not json');
  await assert.rejects(
    () => ensureBank({ bankPath: corruptPath, seedPath: tmp.seedPath }),
    (error) => error instanceof QuestionBankError && error.code === 'BANK_CORRUPT'
  );
  assert.equal(await fs.readFile(corruptPath, 'utf8'), '{not json', '损坏文件应保持原样');
});

test('saveQuestions：自动编号、更新、append 规则、全有或全无与原子写入', async (t) => {
  const tmp = await makeTemp(t);
  await ensureBank({ bankPath: tmp.bankPath, seedPath: tmp.seedPath });

  const first = await saveQuestions(
    [
      q({ stem: '  9 + 6 = ?  ', options: ['14 ', ' 15', '16', '17'] }),
      q({ subject: 'chinese', grade: 3, stem: '“大”的反义词是？', options: ['小', '多', '高', '白'], answer: 0, explain: '大小相对。' })
    ],
    { bankPath: tmp.bankPath, seedPath: tmp.seedPath }
  );
  assert.equal(first.added, 2);
  assert.equal(first.updated, 0);
  assert.equal(first.skippedDuplicates, 0);
  assert.deepEqual(first.ids, ['math-g3-001', 'chinese-g3-001']);
  assert.equal(first.total, 2);

  const stored = await getQuestion('math-g3-001', { bankPath: tmp.bankPath });
  assert.equal(stored.stem, '9 + 6 = ?');
  assert.deepEqual(stored.options, ['14', '15', '16', '17']);

  // upsert 已有 id：更新
  const update = await saveQuestions(
    [{ ...q({ stem: '9 + 6 等于多少？', explain: '更新后的解析。' }), id: 'math-g3-001' }],
    { bankPath: tmp.bankPath }
  );
  assert.equal(update.updated, 1);
  assert.equal(update.added, 0);
  assert.equal(update.total, 2);
  assert.equal((await getQuestion('math-g3-001', { bankPath: tmp.bankPath })).stem, '9 + 6 等于多少？');

  // append 无 id：自动编号为下一个序号
  const appended = await saveQuestions([q({ stem: '7 × 8 = ?', options: ['54', '56', '58', '64'], answer: 1 })], {
    bankPath: tmp.bankPath,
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
        { bankPath: tmp.bankPath, mode: 'append' }
      ),
    (error) =>
      error instanceof QuestionBankError &&
      error.code === 'VALIDATION_FAILED' &&
      error.details.errors.some((item) => item.index === 1)
  );
  assert.equal((await readBank({ bankPath: tmp.bankPath })).questions.length, 3, '失败批次不应写入任何题目');

  // 全有或全无：第二条非法，整批不写
  const before = await fs.readFile(tmp.bankPath, 'utf8');
  await assert.rejects(
    () =>
      saveQuestions([q({ stem: '合法的新题' }), q({ stem: '', options: ['a', 'a'], answer: 9 })], {
        bankPath: tmp.bankPath
      }),
    (error) => {
      assert.equal(error.code, 'VALIDATION_FAILED');
      assert.equal(error.details.errors.length, 1);
      assert.equal(error.details.errors[0].index, 1);
      assert.ok(error.details.errors[0].errors.length >= 3);
      return true;
    }
  );
  assert.equal(await fs.readFile(tmp.bankPath, 'utf8'), before, '校验失败时文件不应变化');

  // 同批次重复 id 拒绝
  await assert.rejects(
    () =>
      saveQuestions(
        [
          { ...q({ stem: '题目甲' }), id: 'dup-id' },
          { ...q({ stem: '题目乙' }), id: 'dup-id' }
        ],
        { bankPath: tmp.bankPath }
      ),
    (error) => error.code === 'VALIDATION_FAILED' && /重复出现/.test(error.details.errors[0].errors.join(' '))
  );

  // 原子写入：目录中仅有 questions.json，没有遗留临时文件，文件 JSON 可读
  const files = await fs.readdir(tmp.dataDir);
  assert.deepEqual(files, ['questions.json']);
  const parsed = JSON.parse(await fs.readFile(tmp.bankPath, 'utf8'));
  assert.equal(parsed.version, 1);
  assert.ok(!Number.isNaN(Date.parse(parsed.updatedAt)));
  assert.equal(parsed.questions.length, 3);
});

test('去重规则：同科目同年级规范化题干重复跳过，不同年级或带 id 不跳过', async (t) => {
  const tmp = await makeTemp(t);
  await ensureBank({ bankPath: tmp.bankPath, seedPath: tmp.seedPath });

  await saveQuestions([q({ stem: '24 × 3 = ?', options: ['62', '72', '82', '69'] })], { bankPath: tmp.bankPath });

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
    { bankPath: tmp.bankPath }
  );

  assert.equal(result.skippedDuplicates, 2);
  assert.equal(result.added, 2);
  assert.equal(result.updated, 0);
  assert.equal(result.duplicates.length, 2);
  assert.equal(result.duplicates[0].duplicateOf, 'math-g3-001');
  assert.equal(result.duplicates[1].duplicateOf, 'math-g3-001');
  assert.equal(result.total, 3);
  assert.deepEqual(result.ids, ['math-g4-001', 'english-g3-001']);

  const before = await readBank({ bankPath: tmp.bankPath });
  const again = await saveQuestions(
    [q({ subject: 'english', grade: 3, stem: 'choose the word: APPLE', options: ['A', 'B', 'C', 'D'], answer: 0 })],
    { bankPath: tmp.bankPath }
  );
  assert.equal(again.skippedDuplicates, 1);
  assert.equal(again.added, 0);
  assert.equal(again.changed, false);
  assert.equal((await readBank({ bankPath: tmp.bankPath })).updatedAt, before.updatedAt, '全部跳过时不更新时间戳');

  // 带已有 id：视为更新，不受重复限制
  const updated = await saveQuestions(
    [{ ...q({ stem: '24 × 3 = ?' }), id: 'math-g3-001', explain: '用 id 更新。' }],
    { bankPath: tmp.bankPath }
  );
  assert.equal(updated.updated, 1);
  assert.equal(updated.skippedDuplicates, 0);
  assert.equal((await getQuestion('math-g3-001', { bankPath: tmp.bankPath })).explain, '用 id 更新。');
});

test('previewQuestions：只校验不写入，返回错误、动作与 ID 预览', async (t) => {
  const tmp = await makeTemp(t);
  await ensureBank({ bankPath: tmp.bankPath, seedPath: tmp.seedPath });
  await saveQuestions([q({ stem: '24 × 3 = ?', options: ['62', '72', '82', '69'] })], { bankPath: tmp.bankPath });
  const before = await fs.readFile(tmp.bankPath, 'utf8');

  const preview = await previewQuestions(
    [
      q({ stem: '新题一' }),
      q({ stem: '24×3=?' }),
      q({ stem: '新题二' }),
      q({ stem: '', answer: 99 }),
      { ...q({ stem: '更新已有题' }), id: 'math-g3-001' }
    ],
    { bankPath: tmp.bankPath }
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
  assert.equal(await fs.readFile(tmp.bankPath, 'utf8'), before, 'preview 不应改动题库文件');

  const good = await previewQuestions([q({ stem: '一道全新的题' })], { bankPath: tmp.bankPath });
  assert.equal(good.valid, true);
  assert.equal(good.summary.add, 1);

  await assert.rejects(() => previewQuestions([], { bankPath: tmp.bankPath }), (error) => error.code === 'INVALID_INPUT');
  await assert.rejects(() => previewQuestions('not-array', { bankPath: tmp.bankPath }), (error) => error.code === 'INVALID_INPUT');
});

test('listQuestions / getQuestion / deleteQuestions / getOverview', async (t) => {
  const tmp = await makeTemp(t);
  await ensureBank({ bankPath: tmp.bankPath, seedPath: tmp.seedPath });
  await saveQuestions(
    [
      q({ stem: '数学三年级一' }),
      q({ grade: 4, stem: '数学四年级一' }),
      q({ subject: 'chinese', grade: 3, stem: '语文三年级一', options: ['甲', '乙', '丙', '丁'], answer: 0, explain: '语文题解析。' }),
      q({ subject: 'english', grade: 1, stem: 'English one', options: ['A', 'B', 'C', 'D'], answer: 0 })
    ],
    { bankPath: tmp.bankPath }
  );

  const all = await listQuestions({ bankPath: tmp.bankPath });
  assert.equal(all.total, 4);
  assert.equal(all.returned, 4);
  assert.equal('answer' in all.questions[0], false, '列表摘要不返回答案');

  const mathG3 = await listQuestions({ grade: 3, subject: 'math', bankPath: tmp.bankPath });
  assert.equal(mathG3.total, 1);
  assert.equal(mathG3.questions[0].stem, '数学三年级一');

  const paged = await listQuestions({ limit: 2, offset: 1, bankPath: tmp.bankPath });
  assert.equal(paged.total, 4);
  assert.equal(paged.returned, 2);
  assert.equal(paged.questions[0].id, 'math-g4-001');
  assert.equal(paged.questions[1].id, 'chinese-g3-001');

  const clamped = await listQuestions({ limit: 999, bankPath: tmp.bankPath });
  assert.equal(clamped.limit, 200);

  await assert.rejects(() => listQuestions({ grade: 9, bankPath: tmp.bankPath }), (error) => error.code === 'INVALID_INPUT');
  await assert.rejects(() => listQuestions({ subject: 'art', bankPath: tmp.bankPath }), (error) => error.code === 'INVALID_INPUT');

  const full = await getQuestion('chinese-g3-001', { bankPath: tmp.bankPath });
  assert.equal(full.subject, 'chinese');
  assert.equal(full.answer, 0);
  assert.equal(full.explain, '语文题解析。');
  assert.equal(await getQuestion('not-exist', { bankPath: tmp.bankPath }), null);

  const overview = await getOverview({ bankPath: tmp.bankPath });
  assert.equal(overview.total, 4);
  assert.equal(overview.matrix.math[3], 1);
  assert.equal(overview.matrix.math[4], 1);
  assert.equal(overview.matrix.chinese[3], 1);
  assert.equal(overview.matrix.english[1], 1);
  assert.equal(overview.bySubject.math.total, 2);
  assert.equal(overview.byGrade[3].total, 2);
  assert.equal(overview.bankPath, tmp.bankPath);

  const bankBefore = await readBank({ bankPath: tmp.bankPath });
  const del = await deleteQuestions(['math-g3-001', 'missing-id', 'math-g3-001'], { bankPath: tmp.bankPath });
  assert.equal(del.deleted, 1);
  assert.deepEqual(del.notFound, ['missing-id']);
  assert.deepEqual(del.removedIds, ['math-g3-001']);
  assert.equal(del.total, 3);

  const bankAfter = await readBank({ bankPath: tmp.bankPath });
  assert.equal(bankAfter.questions.length, 3);
  assert.notEqual(bankAfter.updatedAt, bankBefore.updatedAt);

  const none = await deleteQuestions(['still-missing'], { bankPath: tmp.bankPath });
  assert.equal(none.deleted, 0);
  assert.deepEqual(none.notFound, ['still-missing']);
  assert.equal(none.changed, false);
  assert.equal(none.updatedAt, bankAfter.updatedAt);

  await assert.rejects(() => deleteQuestions('math-g3-001', { bankPath: tmp.bankPath }), (error) => error.code === 'INVALID_INPUT');
  await assert.rejects(() => deleteQuestions([123], { bankPath: tmp.bankPath }), (error) => error.code === 'INVALID_INPUT');
});

test('环境变量 JSYGAMES_BANK / JSYGAMES_SEED 可覆盖默认路径', async (t) => {
  const tmp = await makeTemp(t);
  const envBank = path.join(tmp.dir, 'env', 'custom-bank.json');
  const envSeed = path.join(tmp.dir, 'env', 'custom-seed.json');
  await fs.mkdir(path.dirname(envBank), { recursive: true });
  await fs.writeFile(envSeed, JSON.stringify({ version: 1, updatedAt: '2026-02-02T00:00:00.000Z', questions: [q()] }));

  await withEnv('JSYGAMES_BANK', envBank, async () => {
    await withEnv('JSYGAMES_SEED', envSeed, async () => {
      const bank = await ensureBank();
      assert.equal(bank.questions.length, 1);
      const saved = await saveQuestions([q({ stem: '环境变量路径下的新题' })]);
      assert.equal(saved.added, 1);
      assert.equal(saved.total, 2);
    });
  });

  const file = JSON.parse(await fs.readFile(envBank, 'utf8'));
  assert.equal(file.questions.length, 2);
});

test('并发保存：同一题库路径的批量写入串行化，不丢题', async (t) => {
  const tmp = await makeTemp(t);
  await ensureBank({ bankPath: tmp.bankPath, seedPath: tmp.seedPath });

  const [a, b, c] = await Promise.all([
    saveQuestions([q({ stem: '并发题一' })], { bankPath: tmp.bankPath }),
    saveQuestions([q({ stem: '并发题二' })], { bankPath: tmp.bankPath }),
    saveQuestions([q({ stem: '并发题三' })], { bankPath: tmp.bankPath })
  ]);

  assert.equal(a.added, 1);
  assert.equal(b.added, 1);
  assert.equal(c.added, 1);
  const ids = [a.ids[0], b.ids[0], c.ids[0]].sort();
  assert.deepEqual(ids, ['math-g3-001', 'math-g3-002', 'math-g3-003']);
  const bank = await readBank({ bankPath: tmp.bankPath });
  assert.equal(bank.questions.length, 3);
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
});
