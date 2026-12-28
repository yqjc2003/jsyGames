/**
 * 小小侦探社的纯逻辑（可在 Node 中单测，不依赖 DOM）：
 * - 每个案件：3 条线索 → 答对题目找到线索 → 线索排除嫌疑人 → 线索齐了指认真凶 → 结案得推理星
 * - 推理星：每条线索第一次作答就答对得 1 颗星（每案最多 3 颗）
 * - 案件按顺序解锁：解开上一案，下一案才开放
 */
import { CASE_LIST, CASE_IDS, CASE_MAP, STARS_PER_CASE, getCase } from './cases.js';

export const TOTAL_CASE_COUNT = CASE_LIST.length;
export const TOTAL_STARS = TOTAL_CASE_COUNT * STARS_PER_CASE;
export const MAX_SUSPECT_ATTEMPTS = 99;

function clampInt(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(number)));
}

function createCaseProgress(caseDef) {
  const clueCount = caseDef.clues.length;
  return {
    revealed: new Array(clueCount).fill(false),
    firstTry: new Array(clueCount).fill(null),
    solved: false,
    attempts: 0
  };
}

export function createDetectiveState() {
  const cases = {};
  for (const caseDef of CASE_LIST) cases[caseDef.id] = createCaseProgress(caseDef);
  return {
    version: 1,
    cases,
    stats: { answered: 0, correct: 0, solved: 0, accusations: 0 }
  };
}

/**
 * 修复来自 localStorage / 服务器的进度数据，保证结构完整、数值合法。
 */
export function normalizeDetectiveState(raw) {
  const base = createDetectiveState();
  if (!raw || typeof raw !== 'object') return base;

  for (const caseDef of CASE_LIST) {
    const source = raw.cases && typeof raw.cases === 'object' ? raw.cases[caseDef.id] : null;
    if (!source || typeof source !== 'object') continue;
    const clueCount = caseDef.clues.length;
    const target = base.cases[caseDef.id];
    const revealedRaw = Array.isArray(source.revealed) ? source.revealed : [];
    const firstTryRaw = Array.isArray(source.firstTry) ? source.firstTry : [];
    for (let i = 0; i < clueCount; i += 1) {
      target.revealed[i] = Boolean(revealedRaw[i]);
      const flag = firstTryRaw[i];
      if (target.revealed[i]) {
        // 已经找到的线索：firstTry 只能是 true / false，损坏时按「答对过」处理
        target.firstTry[i] = flag === false ? false : true;
      } else {
        target.firstTry[i] = null;
      }
    }
    target.solved = Boolean(source.solved);
    if (target.solved) {
      // 结案状态必须建立在线索全部找到的基础上
      target.revealed = target.revealed.map(() => true);
      target.firstTry = target.firstTry.map((flag) => flag === false ? false : true);
    }
    const attempts = clampInt(source.attempts, 0, MAX_SUSPECT_ATTEMPTS, 0);
    target.attempts = target.solved ? Math.max(1, attempts) : attempts;
  }

  // 只能按顺序解锁：如果第 N 案已结案而第 N-1 案没结案，把第 N 案回退为未结案
  for (let i = 0; i < CASE_LIST.length; i += 1) {
    const id = CASE_LIST[i].id;
    const progress = base.cases[id];
    const unlocked = i === 0 || base.cases[CASE_LIST[i - 1].id].solved;
    if (!unlocked && (progress.solved || progress.revealed.some(Boolean))) {
      base.cases[id] = createCaseProgress(CASE_LIST[i]);
    }
  }

  const statsRaw = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  base.stats.answered = clampInt(statsRaw.answered, 0, 9999, 0);
  base.stats.correct = Math.min(base.stats.answered, clampInt(statsRaw.correct, 0, 9999, 0));
  base.stats.accusations = clampInt(statsRaw.accusations, 0, 9999, 0);
  base.stats.solved = CASE_LIST.filter((caseDef) => base.cases[caseDef.id].solved).length;
  return base;
}

export function getCaseProgress(state, caseId) {
  if (!state || !state.cases) return null;
  return state.cases[caseId] ?? null;
}

export function caseStars(progress) {
  if (!progress || !Array.isArray(progress.firstTry)) return 0;
  return progress.firstTry.reduce((sum, flag) => sum + (flag === true ? 1 : 0), 0);
}

export function totalStars(state) {
  if (!state || !state.cases) return 0;
  return CASE_IDS.reduce((sum, id) => sum + caseStars(state.cases[id]), 0);
}

export function solvedCount(state) {
  if (!state || !state.cases) return 0;
  return CASE_IDS.reduce((sum, id) => sum + (state.cases[id]?.solved ? 1 : 0), 0);
}

export function isCaseUnlocked(state, caseId) {
  const index = CASE_IDS.indexOf(caseId);
  if (index < 0) return false;
  if (index === 0) return true;
  return Boolean(state?.cases?.[CASE_IDS[index - 1]]?.solved);
}

/**
 * 'locked' 未解锁 | 'new' 未开始 | 'investigating' 调查中 | 'solved' 已结案
 */
export function caseStatus(state, caseId) {
  const progress = getCaseProgress(state, caseId);
  if (!progress) return 'locked';
  if (progress.solved) return 'solved';
  if (!isCaseUnlocked(state, caseId)) return 'locked';
  if (progress.revealed.some(Boolean) || progress.attempts > 0) return 'investigating';
  return 'new';
}

export function revealedCount(state, caseId) {
  const progress = getCaseProgress(state, caseId);
  if (!progress) return 0;
  return progress.revealed.reduce((sum, flag) => sum + (flag ? 1 : 0), 0);
}

export function nextClueIndex(state, caseId) {
  const progress = getCaseProgress(state, caseId);
  if (!progress) return -1;
  return progress.revealed.findIndex((flag) => !flag);
}

export function allCluesRevealed(state, caseId) {
  const progress = getCaseProgress(state, caseId);
  if (!progress) return false;
  return progress.revealed.every(Boolean);
}

/**
 * 根据已找到的线索，返回被排除的嫌疑人 id（按线索顺序去重）。
 */
export function eliminatedSuspects(caseDef, progress) {
  if (!caseDef || !progress) return [];
  const eliminated = [];
  caseDef.clues.forEach((clue, index) => {
    if (!progress.revealed[index]) return;
    for (const id of clue.eliminates) {
      if (!eliminated.includes(id)) eliminated.push(id);
    }
  });
  return eliminated;
}

/**
 * 还没被排除的嫌疑人（线索全部找到后只剩真凶一位）。
 */
export function remainingSuspects(caseDef, progress) {
  if (!caseDef) return [];
  const eliminated = eliminatedSuspects(caseDef, progress);
  return caseDef.suspects.filter((suspect) => !eliminated.includes(suspect.id));
}

/**
 * 找到某位嫌疑人被哪条已公开的线索排除；没被排除返回 null。
 */
export function findEliminationClue(caseDef, progress, suspectId) {
  if (!caseDef || !progress) return null;
  for (let index = 0; index < caseDef.clues.length; index += 1) {
    const clue = caseDef.clues[index];
    if (progress.revealed[index] && clue.eliminates.includes(suspectId)) {
      return { index, clue };
    }
  }
  return null;
}

export function findSuspect(caseDef, suspectId) {
  if (!caseDef) return null;
  return caseDef.suspects.find((suspect) => suspect.id === suspectId) ?? null;
}

/**
 * 记录一次线索题作答。
 * 只有第一次作答会揭晓线索；第一次就答对得 1 颗推理星。
 */
export function recordClueResult(state, caseId, clueIndex, correct) {
  const caseDef = getCase(caseId);
  const progress = getCaseProgress(state, caseId);
  if (!caseDef || !progress) return { ok: false, reason: 'unknown-case' };
  if (!isCaseUnlocked(state, caseId)) return { ok: false, reason: 'locked' };
  if (!Number.isInteger(clueIndex) || clueIndex < 0 || clueIndex >= caseDef.clues.length) {
    return { ok: false, reason: 'bad-clue' };
  }
  if (progress.solved) return { ok: false, reason: 'already-solved' };
  if (progress.revealed[clueIndex]) {
    return {
      ok: false,
      reason: 'already-revealed',
      stars: caseStars(progress)
    };
  }

  const isCorrect = Boolean(correct);
  progress.revealed[clueIndex] = true;
  progress.firstTry[clueIndex] = isCorrect;
  state.stats.answered += 1;
  if (isCorrect) state.stats.correct += 1;

  const stars = caseStars(progress);
  const remaining = remainingSuspects(caseDef, progress);
  return {
    ok: true,
    correct: isCorrect,
    starEarned: isCorrect ? 1 : 0,
    stars,
    clue: caseDef.clues[clueIndex],
    revealedCount: progress.revealed.filter(Boolean).length,
    allRevealed: progress.revealed.every(Boolean),
    remainingIds: remaining.map((suspect) => suspect.id)
  };
}

export function nextCaseId(caseId) {
  const index = CASE_IDS.indexOf(caseId);
  if (index < 0 || index + 1 >= CASE_IDS.length) return null;
  return CASE_IDS[index + 1];
}

export function nextUnlockedCaseId(state, caseId) {
  const next = nextCaseId(caseId);
  if (!next) return null;
  return isCaseUnlocked(state, next) ? next : null;
}

/**
 * 指认嫌疑人。
 * - 线索没找齐 → reason 'clues-pending'
 * - 指认错了 → ok: true, correct: false，并带回该嫌疑人的提示 hint
 * - 指认对了 → ok: true, correct: true，案件结案
 */
export function accuseSuspect(state, caseId, suspectId) {
  const caseDef = getCase(caseId);
  const progress = getCaseProgress(state, caseId);
  if (!caseDef || !progress) return { ok: false, reason: 'unknown-case' };
  if (!isCaseUnlocked(state, caseId)) return { ok: false, reason: 'locked' };
  if (progress.solved) return { ok: false, reason: 'already-solved' };
  if (!allCluesRevealed(state, caseId)) return { ok: false, reason: 'clues-pending' };
  const suspect = findSuspect(caseDef, suspectId);
  if (!suspect) return { ok: false, reason: 'unknown-suspect' };

  progress.attempts += 1;
  state.stats.accusations += 1;

  if (suspectId === caseDef.culprit) {
    progress.solved = true;
    state.stats.solved = solvedCount(state);
    return {
      ok: true,
      correct: true,
      culprit: suspect,
      stars: caseStars(progress),
      nextCaseId: nextUnlockedCaseId(state, caseId),
      allSolved: solvedCount(state) >= TOTAL_CASE_COUNT
    };
  }

  return {
    ok: true,
    correct: false,
    suspect,
    hint: suspect.hint || '再读一读线索，它和这位嫌疑人可对不上哦。',
    attempts: progress.attempts
  };
}

export { CASE_LIST, CASE_IDS, CASE_MAP, STARS_PER_CASE, getCase };
