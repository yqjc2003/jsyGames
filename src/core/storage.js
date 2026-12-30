/**
 * 设置与最佳成绩的持久化：
 * 以服务器 SQLite（/api/settings、/api/quiz-best）为准；
 * localStorage 仅作离线/接口异常时的回退缓存，并在首次启用时把旧本机设置迁入数据库。
 */
const SETTINGS_KEY = 'jsygames.settings.v1';
const QUIZ_BEST_KEY = 'jsygames.quizBest.v1';

export const DEFAULT_SETTINGS = Object.freeze({
  grade: 3,
  sound: true,
  editions: Object.freeze({ chinese: 'rjb', math: 'rjb', english: 'rjb' })
});

/* ------------------------------------------------------------------ */
/* 本地缓存（回退用）                                                   */
/* ------------------------------------------------------------------ */

function readCache(key) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeCache(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function normalizeSettings(input) {
  const source = input && typeof input === 'object' ? input : {};
  const grade = Number.isInteger(source.grade) && source.grade >= 1 && source.grade <= 6 ? source.grade : DEFAULT_SETTINGS.grade;
  const sound = typeof source.sound === 'boolean' ? source.sound : DEFAULT_SETTINGS.sound;
  const rawEditions = source.editions && typeof source.editions === 'object' ? source.editions : {};
  const editions = {
    chinese: 'rjb',
    math: ['rjb', 'sjb'].includes(rawEditions.math) ? rawEditions.math : DEFAULT_SETTINGS.editions.math,
    english: ['rjb', 'yl'].includes(rawEditions.english) ? rawEditions.english : DEFAULT_SETTINGS.editions.english
  };
  return { grade, sound, editions };
}

export function readCachedSettings() {
  return normalizeSettings(readCache(SETTINGS_KEY));
}

/* ------------------------------------------------------------------ */
/* API 请求辅助                                                        */
/* ------------------------------------------------------------------ */

export function apiAvailable() {
  return typeof fetch === 'function' && typeof window !== 'undefined' && /^https?:$/.test(window.location.protocol);
}

export async function fetchJson(url, options = {}) {
  const init = { cache: 'no-store', ...options };
  if (!init.signal && typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    init.signal = AbortSignal.timeout(4000);
  }
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export function putJson(url, body) {
  return fetchJson(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

/* ------------------------------------------------------------------ */
/* 年级 / 音效设置                                                     */
/* ------------------------------------------------------------------ */

/**
 * 启动时从 SQLite 读取设置；若数据库还没保存过设置而本机有旧缓存，则把旧缓存迁入数据库。
 * 任何网络/接口异常都回退到本机缓存或默认值。
 */
export async function loadRemoteSettings() {
  const cached = readCachedSettings();
  if (!apiAvailable()) return cached;

  try {
    const data = await fetchJson('/api/settings');
    const legacyRaw = readCache(SETTINGS_KEY);
    if (data && data.updatedAt === null && legacyRaw !== null) {
      try {
        const saved = await putJson('/api/settings', cached);
        const migrated = normalizeSettings(saved);
        writeCache(SETTINGS_KEY, migrated);
        return migrated;
      } catch {
        writeCache(SETTINGS_KEY, cached);
        return cached;
      }
    }
    const next = normalizeSettings(data);
    writeCache(SETTINGS_KEY, next);
    return next;
  } catch {
    return cached;
  }
}

let settingsSaveChain = Promise.resolve();

/**
 * 保存设置到 SQLite（按调用顺序串行提交，失败时保留本机缓存）。
 * 立即返回规范化后的设置对象，不阻塞界面。
 */
export function saveSettings(settings) {
  const normalized = normalizeSettings(settings);
  writeCache(SETTINGS_KEY, normalized);
  if (apiAvailable()) {
    settingsSaveChain = settingsSaveChain
      .catch(() => {})
      .then(() => putJson('/api/settings', normalized))
      .catch(() => {});
  }
  return normalized;
}

/* ------------------------------------------------------------------ */
/* 老师点名最佳成绩                                                    */
/* ------------------------------------------------------------------ */

function bestKey(subject, grade) {
  return `${subject}-g${grade}`;
}

function isBetterScore(previous, correct, total) {
  if (!previous || !Number.isFinite(previous.correct) || !Number.isFinite(previous.total) || previous.total <= 0) {
    return true;
  }
  const prevRatio = previous.correct / previous.total;
  const nextRatio = correct / total;
  return nextRatio > prevRatio || (nextRatio === prevRatio && total > previous.total);
}

function normalizeBestMap(data) {
  const out = {};
  if (!data || typeof data !== 'object' || Array.isArray(data)) return out;
  for (const [key, entry] of Object.entries(data)) {
    if (!/^(chinese|math|english)-g[1-6]$/.test(key)) continue;
    if (!entry || typeof entry !== 'object') continue;
    if (!Number.isFinite(entry.correct) || !Number.isFinite(entry.total) || entry.total <= 0) continue;
    out[key] = {
      correct: entry.correct,
      total: entry.total,
      at: typeof entry.at === 'string' ? entry.at : ''
    };
  }
  return out;
}

let bestMap = normalizeBestMap(readCache(QUIZ_BEST_KEY));

/**
 * 启动时从 SQLite 读取最佳成绩；本机缓存里更优的旧成绩会补写进数据库。
 */
export async function loadRemoteQuizBest() {
  const cached = normalizeBestMap(readCache(QUIZ_BEST_KEY));
  if (!apiAvailable()) {
    bestMap = cached;
    return bestMap;
  }
  try {
    const serverMap = normalizeBestMap(await fetchJson('/api/quiz-best'));
    for (const [key, entry] of Object.entries(cached)) {
      if (!/^(chinese|math|english)-g[1-6]$/.test(key)) continue;
      if (!isBetterScore(serverMap[key], entry.correct, entry.total)) continue;
      const subject = key.split('-g')[0];
      const grade = Number(key.slice(key.indexOf('-g') + 2));
      try {
        const saved = await putJson('/api/quiz-best', {
          subject,
          grade,
          correct: entry.correct,
          total: entry.total
        });
        if (saved && saved.entry) {
          serverMap[key] = {
            correct: saved.entry.correct,
            total: saved.entry.total,
            at: typeof saved.entry.at === 'string' ? saved.entry.at : entry.at
          };
        }
      } catch {
        /* 单条迁移失败不影响其他成绩 */
      }
    }
    bestMap = serverMap;
    writeCache(QUIZ_BEST_KEY, bestMap);
    return bestMap;
  } catch {
    bestMap = cached;
    return bestMap;
  }
}

export function getQuizBest(subject, grade) {
  const entry = bestMap[bestKey(subject, grade)];
  return entry || null;
}

let bestSaveChain = Promise.resolve();

export function recordQuizBest(subject, grade, correct, total) {
  if (!Number.isFinite(correct) || !Number.isFinite(total) || total <= 0) return null;
  const key = bestKey(subject, grade);
  const previous = bestMap[key];
  const nextEntry = { correct, total, at: new Date().toISOString() };
  if (!isBetterScore(previous, correct, total)) {
    return { entry: previous, isNewBest: false };
  }

  bestMap = { ...bestMap, [key]: nextEntry };
  writeCache(QUIZ_BEST_KEY, bestMap);

  if (apiAvailable()) {
    bestSaveChain = bestSaveChain
      .catch(() => {})
      .then(() => putJson('/api/quiz-best', { subject, grade, correct, total }))
      .then((saved) => {
        if (!saved || !saved.entry) return;
        const current = bestMap[key];
        if (current && current.correct === nextEntry.correct && current.total === nextEntry.total) {
          bestMap = {
            ...bestMap,
            [key]: {
              correct: saved.entry.correct,
              total: saved.entry.total,
              at: typeof saved.entry.at === 'string' ? saved.entry.at : nextEntry.at
            }
          };
          writeCache(QUIZ_BEST_KEY, bestMap);
        }
      })
      .catch(() => {});
  }

  return { entry: nextEntry, isNewBest: Boolean(previous) };
}
