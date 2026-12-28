#!/usr/bin/env node
/**
 * jsyGames 题库 MCP 服务（stdio，行分隔 JSON-RPC 2.0）。
 * stdout 只输出协议消息；任何调试信息一律写 stderr。
 */
import readline from 'node:readline';
import { TOOL_DEFINITIONS, callTool, hasTool } from './tools.mjs';

const SERVER_INFO = { name: 'jsygames-question-bank', version: '1.0.0' };
const SUPPORTED_PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const LATEST_PROTOCOL_VERSION = SUPPORTED_PROTOCOL_VERSIONS[0];
const SERVER_INSTRUCTIONS =
  'jsyGames 题库服务：提供小学语文/数学/英语选择题的查询、校验、保存与删除。' +
  '把用户文档整理成题库时，先调用 get_question_schema 了解字段，再用 validate_questions 校验，最后用 save_questions 保存。';

function writeMessage(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function sendResult(id, result) {
  writeMessage({ jsonrpc: '2.0', id, result });
}

function sendError(id, code, message, data) {
  const error = { code, message };
  if (data !== undefined) error.data = data;
  writeMessage({ jsonrpc: '2.0', id: id ?? null, error });
}

function negotiateProtocolVersion(requested) {
  if (typeof requested === 'string' && SUPPORTED_PROTOCOL_VERSIONS.includes(requested)) {
    return requested;
  }
  return LATEST_PROTOCOL_VERSION;
}

async function handleRequest(message) {
  const hasId = Object.prototype.hasOwnProperty.call(message, 'id');
  const id = message.id;

  if (
    !message ||
    typeof message !== 'object' ||
    Array.isArray(message) ||
    message.jsonrpc !== '2.0' ||
    typeof message.method !== 'string'
  ) {
    if (hasId) sendError(id, -32600, 'Invalid Request');
    return;
  }

  const { method, params } = message;

  // 通知（没有 id）：不回复。
  if (!hasId) {
    return;
  }

  try {
    switch (method) {
      case 'initialize': {
        const requestedVersion = params && typeof params === 'object' ? params.protocolVersion : undefined;
        sendResult(id, {
          protocolVersion: negotiateProtocolVersion(requestedVersion),
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER_INFO,
          instructions: SERVER_INSTRUCTIONS
        });
        return;
      }

      case 'ping': {
        sendResult(id, {});
        return;
      }

      case 'tools/list': {
        sendResult(id, { tools: TOOL_DEFINITIONS });
        return;
      }

      case 'tools/call': {
        const name = params && typeof params === 'object' ? params.name : undefined;
        const args = params && typeof params === 'object' ? params.arguments : undefined;
        if (typeof name !== 'string' || name === '') {
          sendError(id, -32602, 'Invalid params: 缺少工具名称 name');
          return;
        }
        if (!hasTool(name)) {
          sendError(id, -32602, `未知工具：${name}`);
          return;
        }
        if (args !== undefined && (args === null || typeof args !== 'object' || Array.isArray(args))) {
          sendError(id, -32602, 'Invalid params: arguments 必须是对象');
          return;
        }
        const result = await callTool(name, args ?? {});
        sendResult(id, result);
        return;
      }

      default: {
        sendError(id, -32601, `Method not found: ${method}`);
      }
    }
  } catch (error) {
    process.stderr.write(`[jsygames-mcp] internal error: ${error?.stack ?? error}\n`);
    sendError(id, -32603, 'Internal error', { message: error?.message ?? String(error) });
  }
}

let requestQueue = Promise.resolve();

function processLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return;
  let message;
  try {
    message = JSON.parse(trimmed);
  } catch {
    sendError(null, -32700, 'Parse error');
    return;
  }
  // 按到达顺序串行处理，保证“先写后读”的调用能看到前一条请求的结果。
  requestQueue = requestQueue
    .then(() => handleRequest(message))
    .catch((error) => {
      process.stderr.write(`[jsygames-mcp] queue error: ${error?.stack ?? error}\n`);
    });
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
  terminal: false
});

rl.on('line', processLine);
rl.on('close', () => {
  // stdin 关闭后让已排队的请求自然完成，进程自然退出。
});
