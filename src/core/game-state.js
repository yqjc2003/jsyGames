/**
 * 四个新玩法的进度持久化：
 * 以服务器 SQLite（/api/game-state/:game）为准；localStorage 仅作离线/接口异常时的回退缓存。
 * 各游戏通过 normalize 函数把任意来源的数据整理成自己的合法形状。
 */
import { apiAvailable, fetchJson, putJson } from './storage.js';

const CACHE_PREFIX = 'jsygames.gameState.v1.';

function readCache(gameId) {
  try {
    const raw = window.localStorage.getItem(CACHE_PREFIX + gameId);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCache(gameId, state) {
  try {
    window.localStorage.setItem(CACHE_PREFIX + gameId, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/**
 * 读取进度。normalize 必须对 null / 损坏数据返回默认状态。
 */
export async function loadGameState(gameId, normalize) {
  const cached = normalize(readCache(gameId));
  if (!apiAvailable()) {
    writeCache(gameId, cached);
    return cached;
  }
  try {
    const data = await fetchJson(`/api/game-state/${encodeURIComponent(gameId)}`);
    if (data && data.state && typeof data.state === 'object') {
      const next = normalize(data.state);
      writeCache(gameId, next);
      return next;
    }
    // 数据库里还没有：首次把本机缓存迁入服务器
    if (readCache(gameId) !== null) {
      saveGameState(gameId, cached);
    } else {
      writeCache(gameId, cached);
    }
    return cached;
  } catch {
    return cached;
  }
}

const saveChains = new Map();

/**
 * 保存进度：立即写本机缓存，并按调用顺序串行 PUT 到服务器（失败静默，界面不阻塞）。
 */
export function saveGameState(gameId, state) {
  writeCache(gameId, state);
  if (!apiAvailable()) return;
  const previous = saveChains.get(gameId) ?? Promise.resolve();
  const next = previous
    .catch(() => {})
    .then(() => putJson(`/api/game-state/${encodeURIComponent(gameId)}`, state))
    .catch(() => {});
  saveChains.set(gameId, next);
}
