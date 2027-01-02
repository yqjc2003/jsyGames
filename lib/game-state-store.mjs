/**
 * 单机游戏的进度存储。
 * 与题库、设置、最佳成绩共用 data/jsyGames.db（表 game_state）。
 * 每个游戏一行，state 为任意 JSON 对象文本；前端负责按游戏规范化形状。
 */
import { DatabaseError, openDb, resolveDbPath, runInTransaction } from './db.mjs';

export const GAME_IDS = ['garden', 'bakery', 'detective', 'dressup', 'pet', 'beads'];
export const MAX_STATE_BYTES = 1024 * 1024;

export class GameStateError extends Error {
  constructor(message, code = 'INVALID_INPUT', details = null) {
    super(message);
    this.name = 'GameStateError';
    this.code = code;
    this.details = details;
  }
}

export { resolveDbPath };

function withDb(options, fn) {
  let handle;
  try {
    handle = openDb(options?.dbPath);
  } catch (error) {
    if (error instanceof DatabaseError) {
      throw new GameStateError(error.message, 'DB_ERROR', error.details);
    }
    throw error;
  }
  try {
    return fn(handle.db);
  } catch (error) {
    if (error instanceof GameStateError) throw error;
    throw new GameStateError(`数据库操作失败：${error?.message ?? String(error)}`, 'DB_ERROR');
  } finally {
    try {
      handle.db.close();
    } catch {
      /* ignore */
    }
  }
}

export function validateGameId(game) {
  if (typeof game !== 'string' || !GAME_IDS.includes(game)) {
    throw new GameStateError(`game 必须是 ${GAME_IDS.join(' / ')} 之一`);
  }
  return game;
}

export function validateGameState(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    throw new GameStateError('游戏进度必须是 JSON 对象');
  }
  let text;
  try {
    text = JSON.stringify(state);
  } catch {
    throw new GameStateError('游戏进度无法序列化为 JSON');
  }
  if (Buffer.byteLength(text, 'utf8') > MAX_STATE_BYTES) {
    throw new GameStateError(`游戏进度过大（上限 ${MAX_STATE_BYTES} 字节）`);
  }
  return text;
}

function parseState(text) {
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * 读取某个游戏的进度；从未保存过时 state 为 null、updatedAt 为 null。
 */
export async function getGameState(game, options = {}) {
  const id = validateGameId(game);
  return withDb(options, (db) => {
    const row = db.prepare('SELECT state, updated_at FROM game_state WHERE game = ?').get(id);
    if (!row) return { game: id, state: null, updatedAt: null };
    return { game: id, state: parseState(row.state), updatedAt: row.updated_at };
  });
}

/**
 * 整体覆盖保存某个游戏的进度，返回落库后的状态。
 */
export async function saveGameState(game, state, options = {}) {
  const id = validateGameId(game);
  const text = validateGameState(state);
  const savedState = JSON.parse(text);
  return withDb(options, (db) => {
    return runInTransaction(db, () => {
      const expected = options.expectedUpdate;
      if (expected !== undefined) {
        const row = db.prepare('SELECT updated_at FROM game_state WHERE game = ?').get(id);
        if ((row?.updated_at ?? 'new') !== expected) {
          throw new GameStateError('进度已在其他页面更新', 'STALE_SAVE');
        }
      }
      const updatedAt = new Date(Math.max(Date.now(), (Date.parse(expected) || 0) + 1)).toISOString();
      db.prepare(
        `INSERT INTO game_state (game, state, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(game) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`
      ).run(id, text, updatedAt);
      return { game: id, state: savedState, updatedAt };
    });
  });
}
