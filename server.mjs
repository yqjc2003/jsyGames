#!/usr/bin/env node
/**
 * jsyGames 零依赖静态服务器。
 * 默认只监听 127.0.0.1:4173（容器内通过 HOST=0.0.0.0 对外开放）。
 */
import http from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureBank, resolveBankPath } from './lib/question-bank.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = path.join(ROOT, 'src');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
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

async function handleRequest(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendText(res, 405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
    return;
  }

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

  if (decoded.includes('\0') || decoded.includes('\\')) {
    sendText(res, 400, 'Bad Request');
    return;
  }

  let filePath = null;
  let cacheControl = 'no-cache';

  try {
    if (PUBLIC_FILES.has(pathname)) {
      filePath = path.join(ROOT, PUBLIC_FILES.get(pathname));
    } else if (decoded === '/data/questions.json') {
      filePath = resolveBankPath();
      cacheControl = 'no-store';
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

await ensureBank();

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
