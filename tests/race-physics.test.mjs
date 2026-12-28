import test from 'node:test';
import assert from 'node:assert/strict';

import { DIFFICULTY_LIST, RACE_CONFIG, getDifficulty } from '../src/views/race/config.js';
import {
  createRace,
  getPlayerRank,
  getStandings,
  pressPlayer,
  rhythmFactor,
  stepRace
} from '../src/views/race/physics.js';

const SEED = 20261228;
const DT_MS = RACE_CONFIG.fixedDt * 1000;

/**
 * 模拟玩家按固定间隔交替按左右键。
 * 按键发生在计划时刻 nextPressMs（传入比赛时钟），推进到 nextPressMs 所在步之前触发。
 */
function simulate(difficulty, intervalMs, options = {}) {
  const { sameKey = false, seed = SEED, untilSeconds = null, maxSeconds = 150 } = options;
  const state = createRace({ difficulty, seed, playerAnimal: 'rabbit' });
  let nextPressMs = 0;
  let pressCount = 0;
  const limitMs = Math.min(maxSeconds, untilSeconds ?? maxSeconds) * 1000;

  while (!state.ended && state.time * 1000 < limitMs - 1e-9) {
    while (nextPressMs <= state.time * 1000 + DT_MS + 1e-9 && nextPressMs < limitMs + 1e-9) {
      const direction = sameKey ? 'left' : pressCount % 2 === 0 ? 'left' : 'right';
      pressPlayer(state, direction, nextPressMs);
      pressCount += 1;
      nextPressMs += intervalMs;
    }
    const remaining = limitMs - state.time * 1000;
    const stepSeconds = Math.min(RACE_CONFIG.fixedDt, remaining / 1000);
    if (stepSeconds <= 1e-9) break;
    stepRace(state, stepSeconds);
  }
  return state;
}

test('节奏系数：理想区间为 1，太快/太慢衰减，100ms 乱按系数足够低', () => {
  for (const difficulty of DIFFICULTY_LIST) {
    const p = getDifficulty(difficulty.id);
    assert.equal(rhythmFactor(p.idealMin, p), 1);
    assert.equal(rhythmFactor((p.idealMin + p.idealMax) / 2, p), 1);
    assert.equal(rhythmFactor(p.idealMax, p), 1);
    assert.equal(rhythmFactor(50, p), p.fastBase);
    assert.equal(rhythmFactor(p.idealMin - 1, p) < 1, true);
    assert.equal(rhythmFactor(p.idealMax + 1, p) < 1, true);
    assert.equal(rhythmFactor(p.idealMax + RACE_CONFIG.slowWindowMs + 100, p), 0.35);
    assert.ok(rhythmFactor(100, p) <= 0.34, `${difficulty.id} 100ms 系数应 <= 0.34`);
    assert.ok(
      rhythmFactor(100, p) < rhythmFactor(p.idealMin, p),
      `${difficulty.id} 乱按系数应明显低于理想节奏`
    );
  }
});

test('校准：简单 500ms 交替能第 1 名', () => {
  const state = simulate('easy', 500);
  assert.equal(state.player.finishedAt !== null, true, '玩家应能完赛');
  assert.equal(state.player.rank, 1, `实际名次 ${state.player.rank}`);
  assert.ok(state.player.finishedAt > 14 && state.player.finishedAt < 24);
});

test('校准：普通 400ms 能第 1，600ms 不能第 1', () => {
  const win = simulate('normal', 400);
  assert.equal(win.player.finishedAt !== null, true);
  assert.equal(win.player.rank, 1, `400ms 实际名次 ${win.player.rank}，用时 ${win.player.finishedAt}`);

  const lose = simulate('normal', 600);
  assert.equal(lose.player.finishedAt !== null, true, '600ms 也应能完赛');
  assert.notEqual(lose.player.rank, 1, '600ms 不应拿第 1');
  assert.ok(lose.player.rank >= 3, `600ms 应明显落后，实际第 ${lose.player.rank}`);
});

test('校准：困难 300ms 能第 1，450ms 不能第 1', () => {
  const win = simulate('hard', 300);
  assert.equal(win.player.finishedAt !== null, true);
  assert.equal(win.player.rank, 1, `300ms 实际名次 ${win.player.rank}，用时 ${win.player.finishedAt}`);

  const lose = simulate('hard', 450);
  assert.equal(lose.player.finishedAt !== null, true);
  assert.notEqual(lose.player.rank, 1, '450ms 不应拿第 1');
  assert.ok(lose.player.rank >= 3, `450ms 应明显落后，实际第 ${lose.player.rank}`);
});

test('校准：超级难 220ms 能第 1，350ms 不能第 1', () => {
  const win = simulate('insane', 220);
  assert.equal(win.player.finishedAt !== null, true);
  assert.equal(win.player.rank, 1, `220ms 实际名次 ${win.player.rank}，用时 ${win.player.finishedAt}`);

  const lose = simulate('insane', 350);
  assert.equal(lose.player.finishedAt !== null, true);
  assert.notEqual(lose.player.rank, 1, '350ms 不应拿第 1');
  assert.ok(lose.player.rank >= 2, `350ms 应落后，实际第 ${lose.player.rank}`);
});

test('校准：全程只按同一个键会明显慢于交替按', () => {
  for (const difficulty of DIFFICULTY_LIST) {
    const dt =
      difficulty.id === 'insane' ? 220 : difficulty.id === 'hard' ? 300 : difficulty.id === 'normal' ? 400 : 500;
    const ideal = simulate(difficulty.id, dt, { untilSeconds: 30 });
    const same = simulate(difficulty.id, dt, { untilSeconds: 30, sameKey: true });
    assert.ok(
      ideal.player.distance - same.player.distance > 50,
      `${difficulty.id}: 理想 ${ideal.player.distance.toFixed(1)}m vs 同键 ${same.player.distance.toFixed(1)}m`
    );
    assert.ok(same.player.distance < 12, `${difficulty.id}: 同键 30 秒不应走出太远`);
  }
});

test('校准：100ms 乱按的平衡速度不高于 2.5 m/s，明显慢于交替按', () => {
  for (const difficulty of DIFFICULTY_LIST) {
    const early = simulate(difficulty.id, 100, { untilSeconds: 20 });
    const late = simulate(difficulty.id, 100, { untilSeconds: 30 });
    const averageSpeed = (late.player.distance - early.player.distance) / 10;
    assert.ok(
      averageSpeed <= 2.5,
      `${difficulty.id}: 100ms 乱按后半段平均速度 ${averageSpeed.toFixed(2)} m/s 应 <= 2.5`
    );

    const dt =
      difficulty.id === 'insane' ? 220 : difficulty.id === 'hard' ? 300 : difficulty.id === 'normal' ? 400 : 500;
    const ideal = simulate(difficulty.id, dt, { untilSeconds: 30 });
    assert.equal(ideal.player.finishedAt !== null, true, `${difficulty.id}: 理想节奏应在 30 秒内完赛`);
    assert.ok(
      ideal.player.distance - late.player.distance > 20,
      `${difficulty.id}: 理想 30 秒距离应明显大于乱按`
    );
  }
});

test('固定种子下 AI 结果可复现，不同种子会产生不同对手波动', () => {
  const a = createRace({ difficulty: 'normal', seed: 42, playerAnimal: 'rabbit' });
  const b = createRace({ difficulty: 'normal', seed: 42, playerAnimal: 'rabbit' });
  const c = createRace({ difficulty: 'normal', seed: 43, playerAnimal: 'rabbit' });
  for (let i = 0; i < 1200; i += 1) {
    stepRace(a, RACE_CONFIG.fixedDt);
    stepRace(b, RACE_CONFIG.fixedDt);
    stepRace(c, RACE_CONFIG.fixedDt);
  }
  assert.deepEqual(
    a.runners.map((r) => [r.id, r.animal, r.distance, r.speed, r.finishedAt]),
    b.runners.map((r) => [r.id, r.animal, r.distance, r.speed, r.finishedAt])
  );
  assert.notDeepEqual(
    a.runners.slice(0, 3).map((r) => r.distance),
    c.runners.slice(0, 3).map((r) => r.distance)
  );
  // AI 速度在目标速度 ±0.15 m/s 内波动
  for (const runner of a.runners.slice(0, 3)) {
    assert.ok(Math.abs(runner.speed - runner.baseSpeed) <= 0.15 + 1e-9);
  }
});

test('冲线名次：先到者名次靠前，名次连续且与 finishOrder 一致', () => {
  const win = simulate('easy', 300);
  assert.equal(win.ended, true);
  assert.equal(win.finishOrder[0], 'player');
  assert.equal(win.player.rank, 1);
  assert.equal(getPlayerRank(win), 1);

  const lose = simulate('normal', 600);
  assert.equal(lose.ended, true);
  assert.ok(lose.finishOrder.length >= 1);
  assert.equal(lose.player.rank, lose.finishOrder.indexOf('player') + 1);
  const standings = getStandings(lose);
  assert.equal(standings.length, 4);
  for (let i = 0; i < standings.length; i += 1) {
    assert.equal(standings[i].position, i + 1);
  }
  assert.equal(standings.find((r) => r.isPlayer).position, lose.player.rank);
  // 已冲线的选手按冲线顺序排在前面
  const finished = standings.filter((r) => r.finishedAt !== null);
  for (let i = 1; i < finished.length; i += 1) {
    assert.ok(finished[i - 1].rank < finished[i].rank);
  }
});

test('冲线后最多再等 3 秒停表，玩家用时取冲线瞬间', () => {
  const state = simulate('normal', 600);
  assert.equal(state.ended, true);
  assert.equal(state.player.finishedAt !== null, true);
  const elapsedAfterPlayer = state.time - state.player.finishedAt;
  assert.ok(elapsedAfterPlayer >= 0 && elapsedAfterPlayer <= RACE_CONFIG.finishGraceSeconds + 0.02);
  if (state.finishOrder.length < 4) {
    assert.ok(
      elapsedAfterPlayer >= RACE_CONFIG.finishGraceSeconds - 0.02,
      '未全部冲线时应等到 3 秒宽限期结束'
    );
  }
});

test('按键判定：第一次按键有效，同键无效并按难度惩罚，超级难有 150ms 冷却', () => {
  const easy = createRace({ difficulty: 'easy', seed: 1 });
  const first = pressPlayer(easy, 'left', 0);
  assert.equal(first.type, 'valid');
  assert.equal(first.feedback, 'start');
  const speedAfterFirst = easy.player.speed;
  assert.ok(speedAfterFirst > 1, '第一次按键应给一个起跑冲量');

  const sameEasy = pressPlayer(easy, 'left', 200);
  assert.equal(sameEasy.type, 'wrongFoot');
  assert.equal(sameEasy.penaltyApplied, false);
  assert.equal(easy.player.speed, speedAfterFirst, '简单难度同键不扣速度');

  const opposite = pressPlayer(easy, 'right', 400);
  assert.equal(opposite.type, 'valid');
  assert.ok(easy.player.speed > speedAfterFirst);

  const hard = createRace({ difficulty: 'hard', seed: 1 });
  pressPlayer(hard, 'left', 0);
  const hardSpeed = hard.player.speed;
  const hardWrong = pressPlayer(hard, 'left', 200);
  assert.equal(hardWrong.type, 'wrongFoot');
  assert.equal(hardWrong.penaltyApplied, true);
  assert.ok(Math.abs(hard.player.speed - hardSpeed * 0.9) < 1e-9);

  const insane = createRace({ difficulty: 'insane', seed: 1 });
  pressPlayer(insane, 'left', 0);
  const s0 = insane.player.speed;
  const wrong1 = pressPlayer(insane, 'left', 200);
  assert.equal(wrong1.type, 'wrongFoot');
  assert.ok(Math.abs(insane.player.speed - s0 * 0.82) < 1e-9);
  const s1 = insane.player.speed;
  const wrong2 = pressPlayer(insane, 'left', 300); // 距上次惩罚 100ms < 150ms
  assert.equal(wrong2.type, 'ignored');
  assert.equal(insane.player.speed, s1, '冷却期内不重复扣速度');
  const wrong3 = pressPlayer(insane, 'left', 360); // 距上次惩罚 160ms
  assert.equal(wrong3.type, 'wrongFoot');
  assert.ok(Math.abs(insane.player.speed - s1 * 0.82) < 1e-9);
});

test('按键判定：有效换脚按间隔返回节奏反馈', () => {
  const normal = createRace({ difficulty: 'normal', seed: 7 });
  pressPlayer(normal, 'left', 0);
  assert.equal(pressPlayer(normal, 'right', 270).feedback, 'good');
  assert.equal(pressPlayer(normal, 'left', 270 + 100).feedback, 'tooFast');
  assert.equal(pressPlayer(normal, 'right', 270 + 100 + 500).feedback, 'tooSlow');
  assert.equal(pressPlayer(normal, 'right', 270 + 100 + 500 + 270).feedback, 'wrongFoot');
  // 冲线后忽略按键
  normal.player.finishedAt = 10;
  assert.equal(pressPlayer(normal, 'left', 20000).type, 'ignored');
});
