/**
 * localStorage 封装：带版本键，读取失败或损坏时回退默认值。
 */
const SETTINGS_KEY = 'jsygames.settings.v1';
const QUIZ_BEST_KEY = 'jsygames.quizBest.v1';

export const DEFAULT_SETTINGS = Object.freeze({ grade: 3, sound: true });

function readJSON(key) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeJSON(key, value) {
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
  return { grade, sound };
}

export function loadSettings() {
  return normalizeSettings(readJSON(SETTINGS_KEY));
}

export function saveSettings(settings) {
  const normalized = normalizeSettings(settings);
  writeJSON(SETTINGS_KEY, normalized);
  return normalized;
}

function loadBestMap() {
  const data = readJSON(QUIZ_BEST_KEY);
  return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
}

function bestKey(subject, grade) {
  return `${subject}-g${grade}`;
}

export function getQuizBest(subject, grade) {
  const entry = loadBestMap()[bestKey(subject, grade)];
  if (!entry || !Number.isFinite(entry.correct) || !Number.isFinite(entry.total) || entry.total <= 0) {
    return null;
  }
  return entry;
}

export function recordQuizBest(subject, grade, correct, total) {
  if (!Number.isFinite(correct) || !Number.isFinite(total) || total <= 0) return null;
  const map = loadBestMap();
  const key = bestKey(subject, grade);
  const previous = map[key];
  const nextEntry = { correct, total, at: new Date().toISOString() };
  const isBetter =
    !previous ||
    !Number.isFinite(previous.correct) ||
    !Number.isFinite(previous.total) ||
    previous.total <= 0 ||
    correct / total > previous.correct / previous.total ||
    (correct / total === previous.correct / previous.total && total > previous.total);
  if (isBetter) {
    map[key] = nextEntry;
    writeJSON(QUIZ_BEST_KEY, map);
    return { entry: nextEntry, isNewBest: Boolean(previous) };
  }
  return { entry: previous, isNewBest: false };
}
