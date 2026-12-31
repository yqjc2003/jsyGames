import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = path.join(ROOT, 'server.mjs');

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

async function startServer(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'jsygames-http-'));
  const dbPath = path.join(dir, 'data', 'jsyGames.db');
  const seedPath = path.join(dir, 'seed-questions.json');
  const legacyPath = path.join(dir, 'legacy-questions.json');
  await fs.writeFile(
    seedPath,
    JSON.stringify({ version: 1, updatedAt: '2026-01-01T00:00:00.000Z', questions: [q(), q({ stem: '7 × 8 = ?', options: ['54', '56', '58', '64'], answer: 1 })] })
  );

  const migrationsDir = path.join(dir, 'migrations');
  await fs.mkdir(migrationsDir);
  const child = spawn(process.execPath, [SERVER], {
    cwd: ROOT,
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: '0',
      JSYGAMES_DB: dbPath,
      JSYGAMES_MIGRATIONS_DIR: migrationsDir,
      JSYGAMES_SEED: seedPath,
      JSYGAMES_BANK: legacyPath
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let stderr = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => {
    stderr += chunk;
  });

  const baseUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`服务启动超时；stderr=${stderr}`)), 8000);
    const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
    rl.on('line', (line) => {
      const match = /http:\/\/127\.0\.0\.1:(\d+)/.exec(line);
      if (match) {
        clearTimeout(timer);
        resolve(`http://127.0.0.1:${match[1]}`);
      }
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`服务提前退出 code=${code}；stderr=${stderr}`));
    });
  });

  let exited = false;
  t.after(async () => {
    if (!exited) {
      child.kill();
      await once(child, 'exit').catch(() => {});
      exited = true;
    }
    await fs.rm(dir, { recursive: true, force: true });
  });

  return {
    baseUrl,
    dir,
    dbPath,
    seedPath,
    legacyPath,
    get stderr() {
      return stderr;
    }
  };
}

test('HTTP API：设置与最佳成绩读写 SQLite，题库 JSON 由数据库生成', async (t) => {
  const server = await startServer(t);
  const { baseUrl } = server;

  // ---------- 设置 ----------
  let res = await fetch(`${baseUrl}/api/settings`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.match(res.headers.get('content-type'), /application\/json/);
  assert.deepEqual(await res.json(), {
    grade: 3,
    sound: true,
    editions: { chinese: 'rjb', math: 'rjb', english: 'rjb' },
    updatedAt: null
  });

  res = await fetch(`${baseUrl}/api/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ grade: 5, sound: false })
  });
  assert.equal(res.status, 200);
  const savedSettings = await res.json();
  assert.equal(savedSettings.grade, 5);
  assert.equal(savedSettings.sound, false);
  assert.ok(!Number.isNaN(Date.parse(savedSettings.updatedAt)));

  res = await fetch(`${baseUrl}/api/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sound: true })
  });
  assert.equal(res.status, 200);
  const patchedSettings = await res.json();
  assert.equal(patchedSettings.grade, 5);
  assert.equal(patchedSettings.sound, true);

  res = await fetch(`${baseUrl}/api/settings`);
  assert.deepEqual(
    { grade: (await res.json()).grade },
    { grade: 5 }
  );

  // HEAD 返回空 body
  res = await fetch(`${baseUrl}/api/settings`, { method: 'HEAD' });
  assert.equal(res.status, 200);
  assert.equal(await res.text(), '');

  // 非法请求
  for (const body of ['{"grade":9}', '{"sound":"yes"}', '{not json', '[]']) {
    res = await fetch(`${baseUrl}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body
    });
    assert.equal(res.status, 400, `应拒绝 ${body}`);
    const payload = await res.json();
    assert.equal(typeof payload.error, 'string');
  }
  res = await fetch(`${baseUrl}/api/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ note: 'x'.repeat(9000) })
  });
  assert.equal(res.status, 413);

  res = await fetch(`${baseUrl}/api/settings`, { method: 'DELETE' });
  assert.equal(res.status, 405);
  assert.match(res.headers.get('allow') ?? '', /PUT/);

  // 前面非法请求不应改动已保存设置
  res = await fetch(`${baseUrl}/api/settings`);
  const finalSettings = await res.json();
  assert.equal(finalSettings.grade, 5);
  assert.equal(finalSettings.sound, true);

  // ---------- 最佳成绩 ----------
  res = await fetch(`${baseUrl}/api/quiz-best`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {});

  res = await fetch(`${baseUrl}/api/quiz-best`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subject: 'math', grade: 3, correct: 4, total: 5 })
  });
  assert.equal(res.status, 200);
  let bestResult = await res.json();
  assert.equal(bestResult.isNewBest, false);
  assert.equal(bestResult.entry.correct, 4);
  assert.equal(bestResult.entry.total, 5);

  res = await fetch(`${baseUrl}/api/quiz-best`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subject: 'math', grade: 3, correct: 2, total: 5 })
  });
  bestResult = await res.json();
  assert.equal(bestResult.isNewBest, false);
  assert.equal(bestResult.entry.correct, 4);

  res = await fetch(`${baseUrl}/api/quiz-best`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subject: 'math', grade: 3, correct: 5, total: 5 })
  });
  bestResult = await res.json();
  assert.equal(bestResult.isNewBest, true);
  assert.equal(bestResult.entry.correct, 5);

  res = await fetch(`${baseUrl}/api/quiz-best`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subject: 'art', grade: 3, correct: 1, total: 2 })
  });
  assert.equal(res.status, 400);

  res = await fetch(`${baseUrl}/api/quiz-best`);
  const bestMap = await res.json();
  assert.equal(bestMap['math-g3'].correct, 5);
  assert.equal(bestMap['math-g3'].total, 5);
  assert.equal(Object.keys(bestMap).length, 1);

  // ---------- 题库 JSON 由 SQLite 生成 ----------
  res = await fetch(`${baseUrl}/data/questions.json`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const bankJson = await res.json();
  assert.equal(bankJson.questions.length, 2);
  assert.equal(bankJson.questions[0].stem, '9 + 6 = ?');
  assert.equal(bankJson.questions[1].stem, '7 × 8 = ?');

  res = await fetch(`${baseUrl}/data/questions.json`, { method: 'HEAD' });
  assert.equal(res.status, 200);
  assert.equal(await res.text(), '');

  // ---------- 静态白名单与方法限制 ----------
  res = await fetch(`${baseUrl}/`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);

  res = await fetch(`${baseUrl}/data/seed-questions.json`);
  assert.equal(res.status, 404);

  res = await fetch(`${baseUrl}/`, { method: 'POST' });
  assert.equal(res.status, 405);

  // 数据库文件在 JSYGAMES_DB 指定位置，不生成旧版 JSON
  assert.ok((await fs.stat(server.dbPath)).size > 0);
  await assert.rejects(() => fs.access(server.legacyPath));
  assert.equal(server.stderr, '', '正常请求不应有 stderr 噪音');
});

test('HTTP API：POST /api/question-result 更新题目权重并反映在题库 JSON', async (t) => {
  const server = await startServer(t);
  const { baseUrl } = server;

  let res = await fetch(`${baseUrl}/data/questions.json`);
  let bankJson = await res.json();
  assert.equal(bankJson.questions.length, 2);
  assert.equal(bankJson.questions[0].weight, 1);
  assert.equal(bankJson.questions[1].weight, 1);
  const id = bankJson.questions[0].id;

  // 仅允许 POST
  for (const method of ['GET', 'PUT', 'DELETE']) {
    res = await fetch(`${baseUrl}/api/question-result`, { method });
    assert.equal(res.status, 405, `${method} 应返回 405`);
    assert.equal(res.headers.get('allow'), 'POST');
  }

  // 非法 JSON / 字段 → 400
  const badBodies = [
    '{not json',
    '[]',
    JSON.stringify({ id }),
    JSON.stringify({ id, correct: 'yes' }),
    JSON.stringify({ id: '', correct: true })
  ];
  for (const body of badBodies) {
    res = await fetch(`${baseUrl}/api/question-result`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body
    });
    assert.equal(res.status, 400, `应拒绝 ${body}`);
    const payload = await res.json();
    assert.equal(typeof payload.error, 'string');
  }

  // 未知 id → 404
  res = await fetch(`${baseUrl}/api/question-result`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'no-such-id', correct: true })
  });
  assert.equal(res.status, 404);

  // 答错提权
  res = await fetch(`${baseUrl}/api/question-result`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, correct: false })
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await res.json(), { id, correct: false, weight: 2, previousWeight: 1 });

  // 答对降权
  res = await fetch(`${baseUrl}/api/question-result`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, correct: true })
  });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { id, correct: true, weight: 1.2, previousWeight: 2 });

  // /data/questions.json 反映最新权重
  res = await fetch(`${baseUrl}/data/questions.json`);
  bankJson = await res.json();
  assert.equal(bankJson.questions[0].weight, 1.2);
  assert.equal(bankJson.questions[1].weight, 1);

  // 超大请求体 → 413
  res = await fetch(`${baseUrl}/api/question-result`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, correct: true, note: 'x'.repeat(9000) })
  });
  assert.equal(res.status, 413);
  assert.equal(server.stderr, '', '正常请求不应有 stderr 噪音');
});

test('HTTP API：/api/flowers 读写 SQLite 花朵目录与各阶段贴图路径', async (t) => {
  const server = await startServer(t);
  const { baseUrl } = server;
  const json = (method, body) => ({
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  let res = await fetch(`${baseUrl}/api/flowers`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const list = await res.json();
  assert.equal(list.flowers.length, 50);
  assert.equal(list.flowers[0].name, '玫瑰');
  assert.equal(list.flowers[0].stage3Path, '/src/assets/flowers/rose-stage3.png');

  // 静态贴图资源可访问
  res = await fetch(`${baseUrl}/src/assets/flowers/rose-stage3.png`, { method: 'HEAD' });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /image\/png/);

  res = await fetch(`${baseUrl}/api/flowers/rose`);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).meaning, '爱情与热情');

  res = await fetch(`${baseUrl}/api/flowers/tulip`, json('PUT', {
    stage1Path: '/src/assets/flowers/tulip-stage1.png',
    stage2Path: '/src/assets/flowers/tulip-stage2.png',
    stage3Path: '/src/assets/flowers/tulip-stage3.png'
  }));
  assert.equal(res.status, 200);
  const updated = await res.json();
  assert.equal(updated.stage2Path, '/src/assets/flowers/tulip-stage2.png');
  assert.equal((await (await fetch(`${baseUrl}/api/flowers/tulip`)).json()).stage3Path, '/src/assets/flowers/tulip-stage3.png');

  res = await fetch(`${baseUrl}/api/flowers/tulip`, json('PUT', { stage1Path: 'javascript:alert(1)' }));
  assert.equal(res.status, 400);

  res = await fetch(`${baseUrl}/api/flowers/missing`);
  assert.equal(res.status, 404);

  res = await fetch(`${baseUrl}/api/flowers`, json('POST', {
    id: 'test-new-flower', name: '测试花', meaning: '快乐', enName: 'Test Flower', enMeaning: 'Joy'
  }));
  assert.equal(res.status, 201);
  assert.equal((await res.json()).seq, 51);

  res = await fetch(`${baseUrl}/api/flowers`, json('POST', {
    id: 'test-new-flower', name: '重复花'
  }));
  assert.equal(res.status, 409);

  res = await fetch(`${baseUrl}/api/flowers/test-new-flower`, { method: 'DELETE' });
  assert.equal(res.status, 200);
  assert.equal((await (await fetch(`${baseUrl}/api/flowers`)).json()).flowers.length, 50);

  res = await fetch(`${baseUrl}/api/flowers`, { method: 'DELETE' });
  assert.equal(res.status, 405);
  assert.equal(server.stderr, '', '正常请求不应有 stderr 噪音');
});
