import test from 'node:test';
import assert from 'node:assert/strict';
import { CASE_LIST, CASE_IDS, STARS_PER_CASE, getCase } from '../src/views/detective/cases.js';
import {
  TOTAL_CASE_COUNT,
  TOTAL_STARS,
  accuseSuspect,
  allCluesRevealed,
  caseStars,
  caseStatus,
  createDetectiveState,
  eliminatedSuspects,
  findEliminationClue,
  isCaseUnlocked,
  nextClueIndex,
  nextUnlockedCaseId,
  normalizeDetectiveState,
  recordClueResult,
  remainingSuspects,
  revealedCount,
  solvedCount,
  totalStars
} from '../src/views/detective/logic.js';

function revealAll(state, caseId, correct = true) {
  const caseDef = getCase(caseId);
  for (let i = 0; i < caseDef.clues.length; i += 1) {
    const res = recordClueResult(state, caseId, i, correct);
    assert.equal(res.ok, true);
  }
}

test('案件数据：4 个案件，每个都有 4 位嫌疑人、3 条线索，线索合起来正好排除 3 位无辜者', () => {
  assert.equal(TOTAL_CASE_COUNT, 4);
  assert.equal(TOTAL_STARS, 12);

  for (const caseDef of CASE_LIST) {
    assert.equal(caseDef.suspects.length, 4, `${caseDef.id} 应有 4 位嫌疑人`);
    assert.equal(caseDef.clues.length, STARS_PER_CASE, `${caseDef.id} 应有 3 条线索`);

    const suspectIds = caseDef.suspects.map((item) => item.id);
    assert.equal(new Set(suspectIds).size, 4, `${caseDef.id} 嫌疑人 id 不能重复`);
    assert.ok(suspectIds.includes(caseDef.culprit), `${caseDef.id} 真凶必须在嫌疑人中`);
    assert.ok(caseDef.story.length > 10 && caseDef.ending.length > 10, `${caseDef.id} 案情与结局不能为空`);

    const eliminatedAll = new Set();
    const subjects = new Set();
    caseDef.clues.forEach((clue, index) => {
      subjects.add(clue.subject);
      assert.ok(clue.evidence.length > 4, `${caseDef.id} 线索 ${index + 1} 缺少证据描述`);
      assert.ok(clue.deduction.length > 4, `${caseDef.id} 线索 ${index + 1} 缺少推理说明`);
      assert.ok(clue.eliminates.length >= 1, `${caseDef.id} 线索 ${index + 1} 应至少排除 1 人`);
      for (const id of clue.eliminates) {
        assert.ok(suspectIds.includes(id), `${caseDef.id} 线索 ${index + 1} 排除了不存在的嫌疑人 ${id}`);
        assert.notEqual(id, caseDef.culprit, `${caseDef.id} 线索 ${index + 1} 不能排除真凶`);
        eliminatedAll.add(id);
      }

      const q = clue.question;
      assert.equal(q.subject, clue.subject, `${caseDef.id} 线索 ${index + 1} 题目科目应与线索一致`);
      assert.ok(q.stem.length > 3, `${caseDef.id} 线索 ${index + 1} 缺少题干`);
      assert.equal(q.options.length, 4, `${caseDef.id} 线索 ${index + 1} 应有 4 个选项`);
      assert.equal(new Set(q.options).size, 4, `${caseDef.id} 线索 ${index + 1} 选项不能重复`);
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4, `${caseDef.id} 线索 ${index + 1} 答案下标越界`);
      assert.ok(String(q.explain ?? '').length > 3, `${caseDef.id} 线索 ${index + 1} 缺少解析`);
    });

    assert.deepEqual([...subjects].sort(), ['chinese', 'english', 'math'], `${caseDef.id} 三条线索应覆盖语数英`);
    assert.equal(eliminatedAll.size, 3, `${caseDef.id} 三条线索应恰好排除 3 位无辜者`);

    for (const suspect of caseDef.suspects) {
      if (suspect.id === caseDef.culprit) continue;
      assert.ok(suspect.hint && suspect.hint.length > 4, `${caseDef.id} 嫌疑人 ${suspect.id} 缺少指认错误提示`);
    }
  }
  assert.deepEqual(CASE_IDS, ['cake', 'gem', 'musicbox', 'trophy']);
});

test('初始状态：第一案解锁，其余锁定，推理星为 0', () => {
  const state = createDetectiveState();
  assert.equal(state.version, 1);
  assert.equal(isCaseUnlocked(state, 'cake'), true);
  assert.equal(isCaseUnlocked(state, 'gem'), false);
  assert.equal(isCaseUnlocked(state, 'musicbox'), false);
  assert.equal(isCaseUnlocked(state, 'trophy'), false);
  assert.equal(caseStatus(state, 'cake'), 'new');
  assert.equal(caseStatus(state, 'gem'), 'locked');
  assert.equal(totalStars(state), 0);
  assert.equal(solvedCount(state), 0);
  assert.equal(nextClueIndex(state, 'cake'), 0);
  assert.equal(nextClueIndex(state, 'nope'), -1);
  assert.equal(getCase('nope'), null);
});

test('找到线索：第一次就答对得推理星，重复作答不会重复得星', () => {
  const state = createDetectiveState();
  const res = recordClueResult(state, 'cake', 0, true);
  assert.equal(res.ok, true);
  assert.equal(res.correct, true);
  assert.equal(res.starEarned, 1);
  assert.equal(res.stars, 1);
  assert.equal(res.revealedCount, 1);
  assert.equal(res.allRevealed, false);
  assert.ok(!res.remainingIds.includes('bunny'));
  assert.ok(res.remainingIds.includes('bear'));
  assert.equal(state.stats.answered, 1);
  assert.equal(state.stats.correct, 1);
  assert.equal(caseStatus(state, 'cake'), 'investigating');
  assert.equal(revealedCount(state, 'cake'), 1);
  assert.equal(nextClueIndex(state, 'cake'), 1);

  const again = recordClueResult(state, 'cake', 0, true);
  assert.equal(again.ok, false);
  assert.equal(again.reason, 'already-revealed');
  assert.equal(caseStars(state.cases.cake), 1);
  assert.equal(state.stats.answered, 1, '重复作答不应再计入答题数');
});

test('找到线索：第一次答错仍然找到线索，但拿不到这条线索的推理星', () => {
  const state = createDetectiveState();
  const wrong = recordClueResult(state, 'cake', 0, false);
  assert.equal(wrong.ok, true);
  assert.equal(wrong.correct, false);
  assert.equal(wrong.starEarned, 0);
  assert.equal(wrong.stars, 0);
  assert.equal(state.cases.cake.revealed[0], true);
  assert.equal(state.cases.cake.firstTry[0], false);
  assert.equal(state.stats.answered, 1);
  assert.equal(state.stats.correct, 0);

  recordClueResult(state, 'cake', 1, true);
  const last = recordClueResult(state, 'cake', 2, true);
  assert.equal(last.allRevealed, true);
  assert.equal(last.stars, 2);
  assert.deepEqual(last.remainingIds, ['bear']);
  assert.equal(allCluesRevealed(state, 'cake'), true);
  assert.equal(nextClueIndex(state, 'cake'), -1);
});

test('推理：线索依次排除嫌疑人，线索找齐后只剩真凶', () => {
  const state = createDetectiveState();
  const caseDef = getCase('cake');
  const progress = state.cases.cake;

  assert.equal(remainingSuspects(caseDef, progress).length, 4);
  recordClueResult(state, 'cake', 0, true);
  assert.deepEqual(eliminatedSuspects(caseDef, progress), ['bunny']);
  assert.equal(findEliminationClue(caseDef, progress, 'bunny').index, 0);
  assert.equal(findEliminationClue(caseDef, progress, 'bear'), null);
  recordClueResult(state, 'cake', 1, true);
  recordClueResult(state, 'cake', 2, true);
  assert.deepEqual(
    remainingSuspects(caseDef, progress).map((item) => item.id),
    ['bear']
  );
  assert.deepEqual(eliminatedSuspects(caseDef, progress).sort(), ['bunny', 'cat', 'fox']);
});

test('指认嫌疑人：线索没齐不能指认，指认错有提示，指认对结案并解锁下一案', () => {
  const state = createDetectiveState();

  const early = accuseSuspect(state, 'cake', 'bear');
  assert.equal(early.ok, false);
  assert.equal(early.reason, 'clues-pending');
  assert.equal(state.stats.accusations, 0);

  recordClueResult(state, 'cake', 0, true);
  recordClueResult(state, 'cake', 1, true);
  recordClueResult(state, 'cake', 2, true);

  const wrong = accuseSuspect(state, 'cake', 'cat');
  assert.equal(wrong.ok, true);
  assert.equal(wrong.correct, false);
  assert.equal(wrong.suspect.id, 'cat');
  assert.ok(wrong.hint.includes('梅花'));
  assert.equal(state.cases.cake.solved, false);
  assert.equal(state.cases.cake.attempts, 1);
  assert.equal(state.stats.accusations, 1);

  const unknown = accuseSuspect(state, 'cake', 'dragon');
  assert.equal(unknown.ok, false);
  assert.equal(unknown.reason, 'unknown-suspect');

  const right = accuseSuspect(state, 'cake', 'bear');
  assert.equal(right.ok, true);
  assert.equal(right.correct, true);
  assert.equal(right.culprit.id, 'bear');
  assert.equal(right.stars, 3);
  assert.equal(right.nextCaseId, 'gem');
  assert.equal(right.allSolved, false);
  assert.equal(caseStatus(state, 'cake'), 'solved');
  assert.equal(isCaseUnlocked(state, 'gem'), true);
  assert.equal(solvedCount(state), 1);
  assert.equal(state.stats.solved, 1);
  assert.equal(totalStars(state), 3);

  const repeat = accuseSuspect(state, 'cake', 'bear');
  assert.equal(repeat.ok, false);
  assert.equal(repeat.reason, 'already-solved');
  const lateClue = recordClueResult(state, 'cake', 0, true);
  assert.equal(lateClue.ok, false);
});

test('锁定案件：不能作答也不能指认', () => {
  const state = createDetectiveState();
  const res = recordClueResult(state, 'gem', 0, true);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'locked');
  const accuse = accuseSuspect(state, 'gem', 'hedgehog');
  assert.equal(accuse.ok, false);
  assert.equal(accuse.reason, 'locked');
  assert.equal(accuseSuspect(state, 'nope', 'hedgehog').reason, 'unknown-case');
  assert.equal(recordClueResult(state, 'nope', 0, true).reason, 'unknown-case');
  assert.equal(recordClueResult(state, 'cake', 9, true).reason, 'bad-clue');
});

test('全部破案：四案依次解开，推理星累计到 12，最后一案没有下一个案件', () => {
  const state = createDetectiveState();
  const order = ['cake', 'gem', 'musicbox', 'trophy'];
  order.forEach((caseId, index) => {
    const caseDef = getCase(caseId);
    const res = recordClueResult(state, caseId, 0, true);
    assert.equal(res.ok, true, `${caseId} 第一案线索`);
    recordClueResult(state, caseId, 1, index !== 3); // 最后一案第二条线索故意答错
    recordClueResult(state, caseId, 2, true);
    const accuse = accuseSuspect(state, caseId, caseDef.culprit);
    assert.equal(accuse.ok, true);
    assert.equal(accuse.correct, true);
    assert.equal(accuse.allSolved, index === 3);
    assert.equal(accuse.nextCaseId, index === 3 ? null : order[index + 1]);
    if (index === 3) assert.equal(accuse.stars, 2);
  });
  assert.equal(solvedCount(state), 4);
  assert.equal(totalStars(state), 11);
  assert.equal(nextUnlockedCaseId(state, 'trophy'), null);
  assert.equal(caseStars(state.cases.cake), 3);
  assert.equal(state.stats.answered, 12);
  assert.equal(state.stats.correct, 11);
});

test('normalizeDetectiveState：修复损坏或作弊的数据', () => {
  const fallback = normalizeDetectiveState(null);
  assert.equal(solvedCount(fallback), 0);
  assert.equal(fallback.cases.cake.revealed.length, 3);
  assert.equal(fallback.cases.trophy.solved, false);

  const garbage = normalizeDetectiveState({
    version: 'oops',
    cases: {
      cake: { revealed: ['yes', false], firstTry: [false, true, true], solved: true, attempts: -5 },
      gem: { revealed: [true, true, true], firstTry: [true, true, true], solved: true, attempts: 2 },
      musicbox: 'broken',
      trophy: { revealed: [true, true, true], firstTry: [true, true, true], solved: true, attempts: 1 }
    },
    stats: { answered: 'many', correct: -3, accusations: 8 }
  });

  // cake 标记为已结案 → 线索全部补齐、attempts 至少 1、第一条首次答错所以是 2 星
  assert.equal(garbage.cases.cake.solved, true);
  assert.deepEqual(garbage.cases.cake.revealed, [true, true, true]);
  assert.equal(garbage.cases.cake.attempts, 1);
  assert.equal(caseStars(garbage.cases.cake), 2);

  // gem 已结案：正常保留
  assert.equal(garbage.cases.gem.solved, true);
  assert.equal(isCaseUnlocked(garbage, 'musicbox'), true);

  // musicbox 数据损坏 → 重置为初始进度
  assert.equal(garbage.cases.musicbox.solved, false);
  assert.deepEqual(garbage.cases.musicbox.revealed, [false, false, false]);

  // trophy 在 musicbox 未结案时不能是已结案 → 回退为空进度
  assert.equal(garbage.cases.trophy.solved, false);
  assert.deepEqual(garbage.cases.trophy.revealed, [false, false, false]);
  assert.equal(caseStatus(garbage, 'trophy'), 'locked');

  assert.equal(garbage.stats.answered, 0);
  assert.equal(garbage.stats.correct, 0);
  assert.equal(garbage.stats.accusations, 8);
  assert.equal(garbage.stats.solved, 2);

  // 未揭晓的线索 firstTry 一定为空，揭晓的线索 firstTry 只能是布尔值
  const mid = normalizeDetectiveState({
    cases: { cake: { revealed: [true, false, false], firstTry: ['weird', true, null], solved: false, attempts: 0 } }
  });
  assert.equal(mid.cases.cake.firstTry[0], true);
  assert.equal(mid.cases.cake.firstTry[1], null);
  assert.equal(mid.cases.cake.firstTry[2], null);
  assert.equal(caseStars(mid.cases.cake), 1);
});
