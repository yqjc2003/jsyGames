#!/usr/bin/env node
/**
 * jsyGames 零依赖服务器。
 * 默认只监听 127.0.0.1:4173（容器内通过 HOST=0.0.0.0 对外开放）。
 * 题库、设置与最佳成绩保存在 SQLite（data/jsyGames.db，可用 JSYGAMES_DB 覆盖）。
 */
import http from 'node:http';
import { migrateSql } from './lib/sql-migrations.mjs';
import { openDb } from './lib/db.mjs';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { QuestionBankError, ensureBank, readBank, recordQuestionResult } from './lib/question-bank.mjs';
import {
  SettingsError,
  getQuizBestMap,
  getSettings,
  recordQuizBest,
  saveSettings
} from './lib/settings-store.mjs';
import {
  GameStateError,
  MAX_STATE_BYTES,
  getGameState,
  saveGameState,
  validateGameId
} from './lib/game-state-store.mjs';
import {
  FlowerStoreError,
  createFlower,
  deleteFlower,
  ensureFlowers,
  getFlower,
  listFlowers,
  updateFlower
} from './lib/flower-store.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = path.join(ROOT, 'src');
const MAX_JSON_BODY = 8192;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

const PUBLIC_FILES = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/favicon.svg', 'favicon.svg']
]);

function parsePort(argv) {
  let port = process.env.PORT ? Number(process.env.PORT) : 4173;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port') {
      port = Number(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith('--port=')) {
      port = Number(arg.slice('--port='.length));
    }
  }
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`无效的端口：${port}`);
  }
  return port;
}

function sendText(res, status, text, headers = {}) {
  const body = Buffer.from(text, 'utf8');
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length,
    'X-Content-Type-Options': 'nosniff',
    ...headers
  });
  res.end(res.req?.method === 'HEAD' ? undefined : body);
}

function sendJson(res, status, data, headers = {}) {
  const body = Buffer.from(`${JSON.stringify(data)}\n`, 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers
  });
  res.end(res.req?.method === 'HEAD' ? undefined : body);
}

function readJsonBody(req, limit = MAX_JSON_BODY) {
  return new Promise((resolve) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    req.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > limit) {
        finish({ error: { status: 413, message: '请求体过大' } });
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (text === '') {
        finish({ value: {} });
        return;
      }
      let value;
      try {
        value = JSON.parse(text);
      } catch {
        finish({ error: { status: 400, message: '请求体不是有效的 JSON' } });
        return;
      }
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        finish({ error: { status: 400, message: '请求体必须是 JSON 对象' } });
        return;
      }
      finish({ value });
    });
    req.on('error', () => finish({ error: { status: 400, message: '读取请求体失败' } }));
  });
}

async function readPublicFile(filePath) {
  return fs.readFile(filePath);
}

function safeSrcPath(decodedPath) {
  // decodedPath 形如 /src/views/home.js
  if (!decodedPath.startsWith('/src/')) return null;
  if (decodedPath.includes('\0') || decodedPath.includes('\\')) return null;
  const segments = decodedPath.split('/');
  if (segments.some((segment) => segment === '..' || segment === '.')) return null;
  const resolved = path.resolve(ROOT, `.${decodedPath}`);
  if (resolved !== SRC_ROOT && !resolved.startsWith(`${SRC_ROOT}${path.sep}`)) return null;
  return resolved;
}

/* ------------------------------------------------------------------ */
/* JSON API：设置与最佳成绩（SQLite）                                   */
/* ------------------------------------------------------------------ */

function handleStoreError(res, error, label, fallbackMessage) {
  if ((error instanceof SettingsError || error instanceof GameStateError || error instanceof FlowerStoreError) && error.code === 'INVALID_INPUT') {
    sendJson(res, 400, { error: error.message, code: error.code });
    return;
  }
  if (error instanceof FlowerStoreError) {
    const status = error.code === 'NOT_FOUND' ? 404 : error.code === 'CONFLICT' ? 409 : 500;
    sendJson(res, status, status === 500 ? { error: fallbackMessage } : { error: error.message, code: error.code });
    if (status === 500) process.stderr.write(`[jsygames] ${label} error: ${error?.stack ?? error}\n`);
    return;
  }
  process.stderr.write(`[jsygames] ${label} error: ${error?.stack ?? error}\n`);
  if (!res.headersSent) sendJson(res, 500, { error: fallbackMessage });
  else res.end();
}

async function handleApi(req, res, pathname) {
  try {
    if (pathname === '/api/settings') {
      if (req.method === 'GET' || req.method === 'HEAD') {
        sendJson(res, 200, await getSettings());
        return;
      }
      if (req.method === 'PUT') {
        const body = await readJsonBody(req);
        if (body.error) {
          sendJson(res, body.error.status, { error: body.error.message });
          return;
        }
        try {
          sendJson(res, 200, await saveSettings(body.value));
        } catch (error) {
          handleStoreError(res, error, 'settings', '设置保存失败');
        }
        return;
      }
      sendJson(res, 405, { error: 'Method Not Allowed' }, { Allow: 'GET, HEAD, PUT' });
      return;
    }

    if (pathname === '/api/quiz-best') {
      if (req.method === 'GET' || req.method === 'HEAD') {
        sendJson(res, 200, await getQuizBestMap());
        return;
      }
      if (req.method === 'PUT') {
        const body = await readJsonBody(req);
        if (body.error) {
          sendJson(res, body.error.status, { error: body.error.message });
          return;
        }
        try {
          const result = await recordQuizBest({
            subject: body.value.subject,
            grade: body.value.grade,
            correct: body.value.correct,
            total: body.value.total
          });
          sendJson(res, 200, result);
        } catch (error) {
          handleStoreError(res, error, 'quiz-best', '成绩保存失败');
        }
        return;
      }
      sendJson(res, 405, { error: 'Method Not Allowed' }, { Allow: 'GET, HEAD, PUT' });
      return;
    }

    if (pathname === '/api/question-result') {
      if (req.method === 'POST') {
        const body = await readJsonBody(req);
        if (body.error) {
          sendJson(res, body.error.status, { error: body.error.message });
          return;
        }
        try {
          sendJson(res, 200, await recordQuestionResult(body.value.id, body.value.correct));
        } catch (error) {
          if (error instanceof QuestionBankError && error.code === 'INVALID_INPUT') {
            sendJson(res, 400, { error: error.message, code: error.code });
            return;
          }
          if (error instanceof QuestionBankError && error.code === 'NOT_FOUND') {
            sendJson(res, 404, { error: error.message, code: error.code });
            return;
          }
          process.stderr.write(`[jsygames] question-result error: ${error?.stack ?? error}\n`);
          if (!res.headersSent) sendJson(res, 500, { error: '作答记录失败' });
          else res.end();
        }
        return;
      }
      sendJson(res, 405, { error: 'Method Not Allowed' }, { Allow: 'POST' });
      return;
    }

    if (pathname.startsWith('/api/game-state/')) {
      let game;
      try {
        game = validateGameId(decodeURIComponent(pathname.slice('/api/game-state/'.length)));
      } catch {
        sendJson(res, 404, { error: '未知的游戏' });
        return;
      }
      if (req.method === 'GET' || req.method === 'HEAD') {
        sendJson(res, 200, await getGameState(game));
        return;
      }
      if (req.method === 'PUT') {
        const body = await readJsonBody(req, MAX_STATE_BYTES + 4096);
        if (body.error) {
          sendJson(res, body.error.status, { error: body.error.message });
          return;
        }
        try {
          sendJson(res, 200, await saveGameState(game, body.value, {
            expectedUpdate: ['pet', 'beads'].includes(game) ? req.headers['x-save-version'] : undefined
          }));
        } catch (error) {
          if (error.code === 'STALE_SAVE') return sendJson(res, 409, { error: error.message });
          handleStoreError(res, error, 'game-state', '游戏进度保存失败');
        }
        return;
      }
      sendJson(res, 405, { error: 'Method Not Allowed' }, { Allow: 'GET, HEAD, PUT' });
      return;
    }

    if (pathname === '/api/flowers' || pathname.startsWith('/api/flowers/')) {
      const rest = pathname.slice('/api/flowers'.length);
      let flowerId = null;
      if (rest !== '') {
        if (!rest.startsWith('/')) {
          sendJson(res, 404, { error: 'Not Found' });
          return;
        }
        try {
          flowerId = decodeURIComponent(rest.slice(1));
        } catch {
          sendJson(res, 400, { error: '无效的花朵 ID' });
          return;
        }
      }
      try {
        if (flowerId === null) {
          if (req.method === 'GET' || req.method === 'HEAD') {
            sendJson(res, 200, listFlowers());
            return;
          }
          if (req.method === 'POST') {
            const body = await readJsonBody(req);
            if (body.error) {
              sendJson(res, body.error.status, { error: body.error.message });
              return;
            }
            sendJson(res, 201, createFlower(body.value ?? body));
            return;
          }
          sendJson(res, 405, { error: 'Method Not Allowed' }, { Allow: 'GET, HEAD, POST' });
          return;
        }
        if (req.method === 'GET' || req.method === 'HEAD') {
          sendJson(res, 200, getFlower(flowerId));
          return;
        }
        if (req.method === 'PUT') {
          const body = await readJsonBody(req);
          if (body.error) {
            sendJson(res, body.error.status, { error: body.error.message });
            return;
          }
          sendJson(res, 200, updateFlower(flowerId, body.value ?? body));
          return;
        }
        if (req.method === 'DELETE') {
          sendJson(res, 200, deleteFlower(flowerId));
          return;
        }
        sendJson(res, 405, { error: 'Method Not Allowed' }, { Allow: 'GET, HEAD, PUT, DELETE' });
      } catch (error) {
        handleStoreError(res, error, 'flowers', '花朵数据保存失败');
      }
      return;
    }

    sendJson(res, 404, { error: 'Not Found' });
  } catch (error) {
    process.stderr.write(`[jsygames] api fatal error: ${error?.stack ?? error}\n`);
    if (!res.headersSent) sendJson(res, 500, { error: 'Internal Server Error' });
    else res.end();
  }
}

/* ------------------------------------------------------------------ */
/* 静态文件与只读题库 JSON                                              */
/* ------------------------------------------------------------------ */

async function handleRequest(req, res) {
  let pathname;
  let decoded;
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    pathname = url.pathname;
    decoded = decodeURIComponent(pathname);
  } catch {
    sendText(res, 400, 'Bad Request');
    return;
  }

  if (
    pathname === '/api/settings' ||
    pathname === '/api/quiz-best' ||
    pathname === '/api/question-result' ||
    pathname.startsWith('/api/game-state/') ||
    pathname === '/api/flowers' ||
    pathname.startsWith('/api/flowers/')
  ) {
    await handleApi(req, res, pathname);
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendText(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
    return;
  }

  if (decoded.includes('\0') || decoded.includes('\\')) {
    sendText(res, 400, 'Bad Request');
    return;
  }

  let filePath = null;
  let cacheControl = 'no-cache';

  try {
    // 网页端只读视图：由 SQLite 实时生成，保持旧路径不变。
    if (decoded === '/data/questions.json') {
      const bank = await readBank();
      const data = Buffer.from(`${JSON.stringify(bank, null, 2)}\n`, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': data.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(req.method === 'HEAD' ? undefined : data);
      return;
    }

    if (PUBLIC_FILES.has(pathname)) {
      filePath = path.join(ROOT, PUBLIC_FILES.get(pathname));
    } else {
      filePath = safeSrcPath(decoded);
      if (!filePath) {
        sendText(res, 404, 'Not Found');
        return;
      }
    }

    const data = await readPublicFile(filePath);
    const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': data.length,
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch (error) {
    if (error && (error.code === 'ENOENT' || error.code === 'EISDIR' || error.code === 'ENOTDIR')) {
      sendText(res, 404, 'Not Found');
      return;
    }
    process.stderr.write(`[jsygames] request error: ${error?.stack ?? error}\n`);
    sendText(res, 500, 'Internal Server Error');
  }
}

const port = parsePort(process.argv.slice(2));
const host = process.env.HOST || '127.0.0.1';

const initialized = openDb();
initialized.db.close();
if (initialized.migration.backupPath) console.log('[jsygames] 结构迁移备份：' + initialized.migration.backupPath);
await ensureBank();
await ensureFlowers();
const migration = migrateSql();
if (migration.applied.length) console.log('[jsygames] 数据迁移成功：' + migration.applied.join(', '));
if (migration.backupPath) console.log('[jsygames] 数据迁移备份：' + migration.backupPath);

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((error) => {
    process.stderr.write(`[jsygames] fatal request error: ${error?.stack ?? error}\n`);
    if (!res.headersSent) sendText(res, 500, 'Internal Server Error');
    else res.end();
  });
});

server.on('error', (error) => {
  process.stderr.write(`[jsygames] 启动失败：${error.message}\n`);
  process.exitCode = 1;
});

server.listen(port, host, () => {
  const displayHost = host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host;
  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;
  process.stdout.write(`jsyGames 已启动：http://${displayHost}:${actualPort}\n`);
  if (host === '0.0.0.0') {
    process.stdout.write(`监听所有网卡（容器/局域网模式），端口 ${actualPort}\n`);
  }
});
