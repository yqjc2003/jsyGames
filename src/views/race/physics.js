/**
 * 森林赛跑纯函数物理模拟（无 DOM，可在 Node 中单测）。
 *
 * 节奏模型：
 * - 每次有效换脚按键都会补充速度，补充量 = drive * (按键间隔) * rhythmFactor。
 *   速度按指数阻尼衰减（dv/dt = -drag * v），理想节奏内的平衡速度约等于 drive / drag。
 * - 按得太快：节奏系数按平方曲线降到 fastBase，100ms 乱按平衡速度约 1.6–1.9 m/s。
 * - 按得太慢：节奏系数在超过理想上限后线性衰减，300ms 后降到 0.35。
 * - 按同一只脚无效；困难/超级难会按倍率掉速，超级难另有 150ms 重复惩罚冷却。
 */
import { mulberry32, randomSeed, shuffle } from '../../core/rng.js';
import { ANIMAL_IDS, RACE_CONFIG, getDifficulty } from './config.js';

export function rhythmFactor(dtMs, params) {
  if (!Number.isFinite(dtMs) || dtMs <= 0) return params.fastBase;
  if (dtMs < params.fastThresholdMs) return params.fastBase;
  if (dtMs < params.idealMin) {
    const x = (dtMs - params.fastThresholdMs) / (params.idealMin - params.fastThresholdMs);
    return params.fastBase + (1 - params.fastBase) * x * x;
  }
  if (dtMs <= params.idealMax) return 1;
  const slowEnd = params.idealMax + params.slowWindowMs;
  if (dtMs < slowEnd) {
    return 1 - ((1 - params.slowFloor) * (dtMs - params.idealMax)) / params.slowWindowMs;
  }
  return params.slowFloor;
}

export function createRace(options = {}) {
  const params = getDifficulty(options.difficulty ?? RACE_CONFIG.defaultDifficulty);
  const trackLength =
    Number.isFinite(options.trackLength) && options.trackLength > 0
      ? options.trackLength
      : RACE_CONFIG.trackLength;
  const seed = Number.isFinite(options.seed) ? options.seed >>> 0 : randomSeed();
  const rng = mulberry32(seed);
  const playerAnimal = ANIMAL_IDS.includes(options.playerAnimal) ? options.playerAnimal : ANIMAL_IDS[0];
  const aiAnimals = shuffle(
    ANIMAL_IDS.filter((id) => id !== playerAnimal),
    rng
  );

  const runners = [];
  params.aiSpeeds.forEach((baseSpeed, lane) => {
    runners.push({
      id: `ai-${lane + 1}`,
      name: `对手 ${lane + 1}`,
      isPlayer: false,
      lane,
      animal: aiAnimals[lane % aiAnimals.length],
      distance: 0,
      speed: baseSpeed,
      baseSpeed,
      wobbleAmp: RACE_CONFIG.aiWobbleAmp,
      wobblePhase: rng() * Math.PI * 2,
      wobbleFreq: 0.7 + lane * 0.13 + rng() * 0.16,
      stridePhase: rng() * Math.PI * 2,
      lastKey: null,
      lastPressAt: null,
      lastPenaltyAt: -Infinity,
      finishedAt: null,
      rank: null
    });
  });

  const player = {
    id: 'player',
    name: '你',
    isPlayer: true,
    lane: RACE_CONFIG.playerLane,
    animal: playerAnimal,
    distance: 0,
    speed: 0,
    stridePhase: 0,
    lastKey: null,
    lastPressAt: null,
    lastPenaltyAt: -Infinity,
    finishedAt: null,
    rank: null
  };
  runners.push(player);

  return {
    difficulty: params.id,
    params,
    trackLength,
    seed,
    time: 0,
    runners,
    player,
    finishOrder: [],
    ended: false,
    endTime: null
  };
}

/**
 * 玩家按下一次方向键（'left' 或 'right'）。
 * nowMs 为比赛时钟（毫秒）。返回本次按键的判定与反馈类型。
 */
export function pressPlayer(state, key, nowMs = state.time * 1000) {
  const direction = key === 'left' || key === 'right' ? key : null;
  if (!direction) return { type: 'ignored', feedback: null };
  const player = state.player;
  if (state.ended || player.finishedAt !== null) {
    return { type: 'ignored', feedback: null };
  }

  const params = state.params;

  if (player.lastKey === null) {
    player.lastKey = direction;
    player.lastPressAt = nowMs;
    const kickoffMs = params.idealMax;
    const accel = params.drive * (kickoffMs / 1000);
    player.speed = Math.min(params.maxSpeed, player.speed + accel);
    return { type: 'valid', feedback: 'start', rhythm: 1, dtPress: null, accel };
  }

  const dtPress = Math.max(0, nowMs - player.lastPressAt);

  if (direction === player.lastKey) {
    const cooldown = params.wrongCooldownMs ?? 0;
    if (cooldown > 0 && nowMs - player.lastPenaltyAt < cooldown) {
      return { type: 'ignored', feedback: null, dtPress };
    }
    const penaltyApplied = params.wrongPenalty < 1;
    if (penaltyApplied) {
      player.speed *= params.wrongPenalty;
      player.lastPenaltyAt = nowMs;
    }
    return { type: 'wrongFoot', feedback: 'wrongFoot', dtPress, penaltyApplied };
  }

  player.lastKey = direction;
  player.lastPressAt = nowMs;
  const rhythm = rhythmFactor(dtPress, params);
  const impulseMs = Math.min(dtPress, RACE_CONFIG.maxImpulseMs);
  const accel = params.drive * (impulseMs / 1000) * rhythm;
  player.speed = Math.min(params.maxSpeed, player.speed + accel);

  let feedback = 'good';
  if (dtPress > params.idealMax) feedback = 'tooSlow';
  else if (dtPress < params.idealMin && rhythm < 0.9) feedback = 'tooFast';

  return { type: 'valid', feedback, rhythm, dtPress, accel };
}

function finishRunner(state, runner, finishTime) {
  runner.distance = state.trackLength;
  runner.finishedAt = finishTime;
  runner.speed = 0;
  state.finishOrder.push(runner.id);
  runner.rank = state.finishOrder.length;
}

/**
 * 推进一个固定时间步长（秒）。
 */
export function stepRace(state, dt) {
  if (state.ended || !(dt > 0)) return state;

  const params = state.params;
  const prevTime = state.time;
  const nextTime = prevTime + dt;
  const finishers = [];

  for (const runner of state.runners) {
    if (runner.finishedAt !== null) {
      runner.speed = 0;
      continue;
    }

    if (runner.isPlayer) {
      runner.speed *= Math.exp(-params.drag * dt);
    } else {
      runner.speed =
        runner.baseSpeed + runner.wobbleAmp * Math.sin(nextTime * runner.wobbleFreq + runner.wobblePhase);
    }

    runner.stridePhase += runner.speed * RACE_CONFIG.strideRate * dt;

    const previousDistance = runner.distance;
    const nextDistance = previousDistance + runner.speed * dt;
    if (nextDistance >= state.trackLength) {
      const fraction =
        runner.speed > 0
          ? Math.min(1, Math.max(0, (state.trackLength - previousDistance) / runner.speed))
          : 0;
      runner.distance = state.trackLength;
      finishers.push({ runner, finishTime: prevTime + fraction * dt });
    } else {
      runner.distance = nextDistance;
    }
  }

  if (finishers.length > 0) {
    finishers.sort((a, b) => a.finishTime - b.finishTime || a.runner.lane - b.runner.lane);
    for (const { runner, finishTime } of finishers) {
      finishRunner(state, runner, finishTime);
    }
  }

  state.time = nextTime;

  const player = state.player;
  if (player.finishedAt !== null) {
    const allFinished = state.runners.every((runner) => runner.finishedAt !== null);
    if (allFinished || nextTime - player.finishedAt >= RACE_CONFIG.finishGraceSeconds - 1e-9) {
      state.ended = true;
      state.endTime = nextTime;
    }
  }

  return state;
}

/**
 * 当前排名：已冲线者按冲线顺序在前，未完赛者按距离从远到近。
 */
export function getStandings(state) {
  return state.runners
    .slice()
    .sort((a, b) => {
      const aFinished = a.finishedAt !== null;
      const bFinished = b.finishedAt !== null;
      if (aFinished && bFinished) return a.rank - b.rank;
      if (aFinished) return -1;
      if (bFinished) return 1;
      if (b.distance !== a.distance) return b.distance - a.distance;
      return a.lane - b.lane;
    })
    .map((runner, index) => ({ ...runner, position: index + 1 }));
}

export function getPlayerRank(state) {
  const standings = getStandings(state);
  const entry = standings.find((runner) => runner.isPlayer);
  return entry ? entry.position : state.runners.length;
}
