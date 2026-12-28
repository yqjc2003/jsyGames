import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { once } from 'node:events';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { readBank } from '../lib/question-bank.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = path.join(ROOT, 'mcp', 'server.mjs');

async function makeTemp(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'jsygames-mcp-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return {
    dir,
    dbPath: path.join(dir, 'data', 'jsyGames.db'),
    seedPath: path.join(dir, 'data', 'seed-questions.json'),
    legacyPath: path.join(dir, 'data', 'questions.json')
  };
}

function bankOptions(tmp) {
  return { dbPath: tmp.dbPath, seedPath: tmp.seedPath, legacyPath: tmp.legacyPath };
}

function q(overrides = {}) {
  return {
    subject: 'math',
    grade: 3,
    stem: '24 × 3 = ?',
    options: ['62', '72', '82', '69'],
    answer: 1,
    explain: '20×3=60，4×3=12，60+12=72。',
    ...overrides
  };
}

function createClient(t, { dbPath, seedPath, legacyPath, protocolVersion = '2025-06-18' } = {}) {
  const env = { ...process.env };
  if (dbPath) env.JSYGAMES_DB = dbPath;
  if (seedPath) env.JSYGAMES_SEED = seedPath;
  if (legacyPath) env.JSYGAMES_BANK = legacyPath;

  const child = spawn(process.execPath, [SERVER], {
    cwd: ROOT,
    env,
    stdio: ['pipe', 'pipe', 'pipe']
  });

  let nextId = 1;
  const pending = new Map();
  const protocolErrors = [];
  const rawLines = [];
  let stderr = '';
  let exited = false;

  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => {
    stderr += chunk;
  });

  const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
  rl.on('line', (line) => {
    rawLines.push(line);
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      protocolErrors.push(`非 JSON 行：${line}`);
      return;
    }
    if (message.jsonrpc !== '2.0') protocolErrors.push(`非 JSON-RPC 2.0 消息：${line}`);
    if (message.id !== null && message.id !== undefined && pending.has(message.id)) {
      const { resolve, timer } = pending.get(message.id);
      clearTimeout(timer);
      pending.delete(message.id);
      resolve(message);
    } else if (message.id !== null && message.id !== undefined) {
      protocolErrors.push(`未知或重复 id 的响应：${line}`);
    }
  });

  const client = {
    child,
    get protocolErrors() {
      return protocolErrors;
    },
    get rawLines() {
      return rawLines;
    },
    get stderr() {
      return stderr;
    },
    async sendRaw(text) {
      child.stdin.write(`${text}\n`);
    },
    async initialize(version = protocolVersion) {
      const response = await client.request('initialize', {
        protocolVersion: version,
        capabilities: {},
        clientInfo: { name: 'jsygames-test', version: '1.0.0' }
      });
      assert.ok(response.result, `initialize 应返回 result：${JSON.stringify(response)}`);
      await client.notify('notifications/initialized', {});
      return response.result;
    },
    async notify(method, params) {
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`);
    },
    async request(method, params) {
      const id = nextId;
      nextId += 1;
      const payload = { jsonrpc: '2.0', id, method };
      if (params !== undefined) payload.params = params;
      const promise = new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`等待 ${method} 响应超时；stderr=${stderr}`));
        }, 8000);
        pending.set(id, { resolve, timer });
      });
      child.stdin.write(`${JSON.stringify(payload)}\n`);
      return promise;
    },
    async callTool(name, args = {}) {
      const response = await client.request('tools/call', { name, arguments: args });
      assert.ok(response.result, `tools/call ${name} 应返回 result：${JSON.stringify(response)}`);
      return response.result;
    },
    async close() {
      if (exited) return;
      child.stdin.end();
      const [code] = await Promise.race([
        once(child, 'exit'),
        new Promise((_, reject) => setTimeout(() => reject(new Error('子进程未在 5 秒内退出')), 5000))
      ]);
      exited = true;
      return code;
    }
  };

  t.after(async () => {
    if (!exited) {
      child.kill();
      await once(child, 'exit').catch(() => {});
    }
  });

  return client;
}

function parseToolText(result) {
  assert.equal(result.content.length, 1);
  assert.equal(result.content[0].type, 'text');
  return JSON.parse(result.content[0].text);
}

test('MCP 服务：握手、工具列表与完整题库读写流程（stdio 单行 JSON-RPC）', async (t) => {
  const tmp = await makeTemp(t);
  const client = createClient(t, tmp);

  const init = await client.initialize('2025-06-18');
  assert.equal(init.protocolVersion, '2025-06-18');
  assert.equal(init.serverInfo.name, 'jsygames-question-bank');
  assert.equal(typeof init.serverInfo.version, 'string');
  assert.ok(init.capabilities.tools);

  const ping = await client.request('ping');
  assert.deepEqual(ping.result, {});

  const list = await client.request('tools/list');
  const toolNames = list.result.tools.map((tool) => tool.name);
  assert.deepEqual(toolNames, [
    'get_question_bank_overview',
    'get_question_schema',
    'list_questions',
    'get_question',
    'validate_questions',
    'save_questions',
    'delete_questions'
  ]);
  for (const tool of list.result.tools) {
    assert.equal(tool.inputSchema.type, 'object');
    assert.ok(tool.description.length > 10);
  }

  const schemaResult = await client.callTool('get_question_schema');
  assert.equal(schemaResult.isError, undefined);
  const schema = parseToolText(schemaResult);
  const fieldNames = schema.fields.map((field) => field.name);
  for (const field of ['id', 'subject', 'grade', 'stem', 'options', 'answer', 'explain']) {
    assert.ok(fieldNames.includes(field), `schema 应包含字段 ${field}`);
  }
  assert.equal(schema.example.answer, 1);
  assert.ok(Array.isArray(schema.recommendedWorkflow) && schema.recommendedWorkflow.length >= 3);

  const overview0 = parseToolText(await client.callTool('get_question_bank_overview'));
  assert.equal(overview0.total, 0);
  assert.equal(overview0.storage, 'sqlite');
  assert.equal(overview0.dbPath, tmp.dbPath);

  // validate_questions：非法题目返回 isError=true 与逐条错误
  const invalid = await client.callTool('validate_questions', {
    questions: [q({ stem: '', options: ['a', 'a'], answer: 9 })]
  });
  assert.equal(invalid.isError, true);
  const invalidBody = parseToolText(invalid);
  assert.equal(invalidBody.code, 'VALIDATION_FAILED');
  assert.equal(invalidBody.valid, false);
  assert.ok(invalidBody.items[0].errors.length >= 2);

  // validate_questions：合法题目只预览、不写入
  const validPreview = await client.callTool('validate_questions', {
    questions: [q(), q({ subject: 'chinese', stem: '“大”的反义词是？', options: ['小', '多', '高', '白'], answer: 0 })]
  });
  assert.equal(validPreview.isError, undefined);
  const previewBody = parseToolText(validPreview);
  assert.equal(previewBody.valid, true);
  assert.deepEqual(previewBody.ids, ['math-g3-001', 'chinese-g3-001']);
  assert.equal(overview0.total, 0);
  const bankAfterPreview = await readBank(bankOptions(tmp));
  assert.equal(bankAfterPreview.questions.length, 0, 'validate_questions 只预览，不应写入题目');

  // save_questions：写入临时题库
  const saved = await client.callTool('save_questions', {
    questions: [
      q(),
      q({ subject: 'chinese', grade: 3, stem: '“大”的反义词是？', options: ['小', '多', '高', '白'], answer: 0 })
    ]
  });
  assert.equal(saved.isError, undefined);
  const savedBody = parseToolText(saved);
  assert.equal(savedBody.added, 2);
  assert.equal(savedBody.updated, 0);
  assert.equal(savedBody.skippedDuplicates, 0);
  assert.deepEqual(savedBody.ids, ['math-g3-001', 'chinese-g3-001']);

  const onDisk = await readBank(bankOptions(tmp));
  assert.equal(onDisk.questions.length, 2);
  assert.equal(onDisk.questions[0].id, 'math-g3-001');
  assert.ok((await fs.stat(tmp.dbPath)).size > 0, 'SQLite 数据库文件应已写入');

  // 重复题跳过
  const dup = parseToolText(await client.callTool('save_questions', { questions: [q({ stem: '２４×３＝？' })] }));
  assert.equal(dup.added, 0);
  assert.equal(dup.skippedDuplicates, 1);
  assert.equal(dup.total, 2);

  // 按 id 更新
  const updated = parseToolText(
    await client.callTool('save_questions', {
      questions: [{ ...q({ explain: '更新解析：先算 20×3，再算 4×3。' }), id: 'math-g3-001' }]
    })
  );
  assert.equal(updated.updated, 1);
  assert.equal(updated.added, 0);

  // append 模式遇已有 id 报错
  const appendFail = await client.callTool('save_questions', {
    questions: [{ ...q({ stem: '不应写入' }), id: 'math-g3-001' }],
    mode: 'append'
  });
  assert.equal(appendFail.isError, true);
  assert.equal(parseToolText(appendFail).code, 'VALIDATION_FAILED');

  // list_questions / get_question / overview
  const listed = parseToolText(await client.callTool('list_questions', { subject: 'math', grade: 3 }));
  assert.equal(listed.total, 1);
  assert.equal(listed.questions[0].id, 'math-g3-001');
  assert.equal(listed.questions[0].answer, undefined);

  const full = parseToolText(await client.callTool('get_question', { id: 'math-g3-001' }));
  assert.equal(full.answer, 1);
  assert.match(full.explain, /更新解析/);

  const missing = await client.callTool('get_question', { id: 'nope-001' });
  assert.equal(missing.isError, true);
  assert.equal(parseToolText(missing).code, 'NOT_FOUND');

  const overview = parseToolText(await client.callTool('get_question_bank_overview'));
  assert.equal(overview.total, 2);
  assert.equal(overview.matrix.math[3], 1);
  assert.equal(overview.matrix.chinese[3], 1);

  // delete_questions：不存在的 id 不报错
  const deleted = parseToolText(await client.callTool('delete_questions', { ids: ['math-g3-001', 'no-such-id'] }));
  assert.equal(deleted.deleted, 1);
  assert.deepEqual(deleted.notFound, ['no-such-id']);
  assert.equal(deleted.total, 1);

  const overviewAfter = parseToolText(await client.callTool('get_question_bank_overview'));
  assert.equal(overviewAfter.total, 1);
  assert.equal(overviewAfter.matrix.math[3], 0);

  // 业务错误（空数组）以 isError 返回
  const emptySave = await client.callTool('save_questions', { questions: [] });
  assert.equal(emptySave.isError, true);
  assert.equal(parseToolText(emptySave).code, 'INVALID_INPUT');

  assert.deepEqual(client.protocolErrors, [], 'stdout 只能包含合法的 JSON-RPC 消息');
  assert.equal(client.stderr, '', '正常流程不应有 stderr 噪音');

  const exitCode = await client.close();
  assert.equal(exitCode, 0);
});

test('MCP 服务：非法 JSON、未知方法与通知处理不崩溃，协议版本协商正确', async (t) => {
  const tmp = await makeTemp(t);
  const client = createClient(t, tmp);

  // 未支持的版本：回落到服务端支持的最新版本
  const older = await client.initialize('2024-01-01');
  assert.ok(['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'].includes(older.protocolVersion));

  // 非法 JSON → Parse error，id 为 null；随后 ping 验证进程仍存活
  await client.sendRaw('{broken json');
  await new Promise((resolve) => setTimeout(resolve, 150));
  const ping = await client.request('ping');
  assert.deepEqual(ping.result, {});

  assert.ok(
    client.rawLines.some((line) => {
      try {
        const msg = JSON.parse(line);
        return msg.error?.code === -32700 && msg.id === null;
      } catch {
        return false;
      }
    }),
    '应输出 -32700 Parse error'
  );

  // 未知方法 → -32601
  const unknownMethod = await client.request('does/not/exist');
  assert.equal(unknownMethod.error.code, -32601);

  // 未知工具 → JSON-RPC 错误 -32602
  const unknownTool = await client.request('tools/call', { name: 'no_such_tool', arguments: {} });
  assert.equal(unknownTool.error.code, -32602);
  assert.match(unknownTool.error.message, /未知工具/);

  // 通知不应产生任何响应，之后普通请求仍正常
  await client.notify('notifications/initialized', {});
  await client.notify('notifications/cancelled', { requestId: 999 });
  await new Promise((resolve) => setTimeout(resolve, 100));
  const list = await client.request('tools/list');
  assert.equal(list.result.tools.length, 7);

  assert.deepEqual(client.protocolErrors, [], 'stdout 只能包含合法的 JSON-RPC 消息');
  const exitCode = await client.close();
  assert.equal(exitCode, 0);
});
