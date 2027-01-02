import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import {
  GAME_IDS,
  GameStateError,
  MAX_STATE_BYTES,
  getGameState,
  saveGameState
} from '../lib/game-state-store.mjs';
import { getSettings } from '../lib/settings-store.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = path.join(ROOT, 'server.mjs');

async function tempDb(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'jsygames-state-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return path.join(dir, 'data', 'jsyGames.db');
}

test('游戏进度存储：未保存返回 null，保存后可读回，按游戏隔离', async (t) => {
  const dbPath = await tempDb(t);
  const empty = await getGameState('garden', { dbPath });
  assert.deepEqual(empty, { game: 'garden', state: null, updatedAt: null });

  const state = { sun: 6, plots: [{ flowerId: 'daisy', stage: 1 }, null], collection: { daisy: 2 } };
  const saved = await saveGameState('garden', state, { dbPath });
  assert.equal(saved.game, 'garden');
  assert.deepEqual(saved.state, state);
  assert.ok(!Number.isNaN(Date.parse(saved.updatedAt)));

  const loaded = await getGameState('garden', { dbPath });
  assert.deepEqual(loaded.state, state);
  assert.equal(loaded.updatedAt, saved.updatedAt);
  // 其他游戏不受影响
  assert.deepEqual((await getGameState('bakery', { dbPath })).state, null);

  // 覆盖保存
  const next = { sun: 0, plots: [null, null], collection: {} };
  await saveGameState('garden', next, { dbPath });
  assert.deepEqual((await getGameState('garden', { dbPath })).state, next);

  // 与设置共用同一个数据库互不干扰
  const settings = await getSettings({ dbPath });
  assert.equal(settings.grade, 3);
});

test('游戏进度存储：非法游戏 id 与非法进度被拒绝', async (t) => {
  const dbPath = await tempDb(t);
  await assert.rejects(() => getGameState('racing', { dbPath }), (error) => error instanceof GameStateError && error.code === 'INVALID_INPUT');
  await assert.rejects(() => saveGameState('garden', [], { dbPath }), /JSON 对象/);
  await assert.rejects(() => saveGameState('garden', 'x', { dbPath }), /JSON 对象/);
  await assert.rejects(() => saveGameState('garden', null, { dbPath }), /JSON 对象/);
  await assert.rejects(
    () => saveGameState('garden', { blob: 'x'.repeat(MAX_STATE_BYTES) }, { dbPath }),
    /过大/
  );
  for (const id of GAME_IDS) {
    const saved = await saveGameState(id, { ok: true }, { dbPath });
    assert.equal(saved.game, id);
  }
});

async function startServer(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'jsygames-state-http-'));
  const dbPath = path.join(dir, 'data', 'jsyGames.db');
  const seedPath = path.join(dir, 'seed-questions.json');
  await fs.writeFile(seedPath, JSON.stringify({ version: 1, updatedAt: '2026-01-01T00:00:00.000Z', questions: [] }));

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
      JSYGAMES_BANK: path.join(dir, 'legacy.json')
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
  return { baseUrl, dbPath };
}

test('芽芽岛进度落库，旧页面和空白浏览器不能覆盖更新的宠物', async t => {
  const { baseUrl, dbPath } = await startServer(t);
  const url = baseUrl + '/api/game-state/pet';
  const put = (version, coins) => fetch(url, {
    method:'PUT',
    headers:{'Content-Type':'application/json','X-Save-Version':version},
    body:JSON.stringify({hatched:true, coins})
  });
  const first = await (await put('new', 10)).json();
  assert.equal((await put(first.updatedAt, 15)).status, 200);
  assert.equal((await put('new', 0)).status, 409);
  assert.equal((await put(first.updatedAt, 5)).status, 409);
  const saved = await getGameState('pet', {dbPath});
  assert.deepEqual(saved.state, {hatched:true, coins:15});
  assert.deepEqual(await (await fetch(url)).json(), saved);
});

test('HTTP API：/api/game-state/:game 读写 SQLite 并校验输入', async (t) => {
  const { baseUrl } = await startServer(t);

  let res = await fetch(`${baseUrl}/api/game-state/garden`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { game: 'garden', state: null, updatedAt: null });

  const state = { stars: 5, unlocked: ['dress-sunny'], shows: 2 };
  res = await fetch(`${baseUrl}/api/game-state/dressup`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(state)
  });
  assert.equal(res.status, 200);
  const saved = await res.json();
  assert.deepEqual(saved.state, state);
  assert.equal(saved.game, 'dressup');

  res = await fetch(`${baseUrl}/api/game-state/dressup`);
  assert.deepEqual((await res.json()).state, state);

  res = await fetch(`${baseUrl}/api/game-state/dressup`, { method: 'HEAD' });
  assert.equal(res.status, 200);
  assert.equal(await res.text(), '');

  // 非法输入
  res = await fetch(`${baseUrl}/api/game-state/unknown`);
  assert.equal(res.status, 404);
  res = await fetch(`${baseUrl}/api/game-state/garden`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: '[1,2,3]'
  });
  assert.equal(res.status, 400);
  res = await fetch(`${baseUrl}/api/game-state/garden`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ blob: 'x'.repeat(MAX_STATE_BYTES + 10) })
  });
  assert.equal(res.status, 400);
  res = await fetch(`${baseUrl}/api/game-state/garden`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ blob: 'x'.repeat(MAX_STATE_BYTES * 2) })
  });
  assert.equal(res.status, 413);
  res = await fetch(`${baseUrl}/api/game-state/garden`, { method: 'DELETE' });
  assert.equal(res.status, 405);
  assert.match(res.headers.get('allow') ?? '', /PUT/);
  assert.deepEqual(await (await fetch(`${baseUrl}/api/game-state/garden`)).json(), {
    game: 'garden',
    state: null,
    updatedAt: null
  });
});

test('多张拼豆图纸分别恢复，并拒绝过期相册覆盖', async t => {
  const dbPath = await tempDb(t);
  const grid = {w:2,h:1,target:'a1',placed:'a.',color:'1',free:false};
  const state = {active:1,items:[grid,{...grid,placed:'.1',color:'a'}]};
  await saveGameState('beads',state,{dbPath,expectedUpdate:'new'});
  await assert.rejects(saveGameState('beads',{items:[]},{dbPath,expectedUpdate:'new'}),{code:'STALE_SAVE'});
  assert.deepEqual((await getGameState('beads',{dbPath})).state,state);
});
