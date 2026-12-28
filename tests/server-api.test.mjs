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

  const child = spawn(process.execPath, [SERVER], {
    cwd: ROOT,
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: '0',
      JSYGAMES_DB: dbPath,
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
  assert.deepEqual(await res.json(), { grade: 3, sound: true, updatedAt: null });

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
