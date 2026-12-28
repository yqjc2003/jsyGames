/**
 * 森林赛跑配置：动物目录、难度参数、按键映射。
 * 物理参数已由 tests/race-physics.test.mjs 的校准断言锁定，改动后请重跑测试。
 */
export const ANIMALS = [
  { id: 'rabbit', name: '兔子' },
  { id: 'fox', name: '狐狸' },
  { id: 'deer', name: '小鹿' },
  { id: 'bear', name: '小熊' },
  { id: 'squirrel', name: '松鼠' },
  { id: 'tiger', name: '小老虎' }
];

export const ANIMAL_IDS = ANIMALS.map((animal) => animal.id);

export const KEY_TO_DIRECTION = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  a: 'left',
  A: 'left',
  d: 'right',
  D: 'right'
};

export const RACE_CONFIG = Object.freeze({
  trackLength: 80,
  fixedDt: 1 / 120,
  defaultDifficulty: 'normal',
  playerLane: 3,
  aiWobbleAmp: 0.15,
  finishGraceSeconds: 3,
  fastThresholdMs: 80,
  slowFloor: 0.35,
  slowWindowMs: 200,
  maxImpulseMs: 1200,
  strideRate: 2.25
});

const COMMON = {
  drag: 0.6,
  maxSpeed: 6.4,
  fastThresholdMs: RACE_CONFIG.fastThresholdMs,
  slowFloor: RACE_CONFIG.slowFloor,
  slowWindowMs: RACE_CONFIG.slowWindowMs
};

export const DIFFICULTY_LIST = [
  {
    id: 'easy',
    name: '简单',
    hint: '对手慢慢跑，适合第一次玩',
    idealMin: 180,
    idealMax: 420,
    drive: 3.36,
    fastBase: 0.25,
    wrongPenalty: 1,
    wrongCooldownMs: 0,
    aiSpeeds: [2.2, 2.6, 3.0],
    ...COMMON
  },
  {
    id: 'normal',
    name: '普通',
    hint: '不快不慢，保持节奏就能赢',
    idealMin: 160,
    idealMax: 380,
    drive: 3.36,
    fastBase: 0.25,
    wrongPenalty: 1,
    wrongCooldownMs: 0,
    aiSpeeds: [3.0, 3.4, 3.8],
    ...COMMON
  },
  {
    id: 'hard',
    name: '困难',
    hint: '对手更快，按错脚还会掉速',
    idealMin: 140,
    idealMax: 340,
    drive: 3.36,
    fastBase: 0.25,
    wrongPenalty: 0.9,
    wrongCooldownMs: 0,
    aiSpeeds: [3.8, 4.2, 4.6],
    ...COMMON
  },
  {
    id: 'insane',
    name: '超级难',
    hint: '节奏要快，乱按几乎没有速度',
    idealMin: 120,
    idealMax: 300,
    drive: 3.56,
    fastBase: 0.1,
    wrongPenalty: 0.82,
    wrongCooldownMs: 150,
    aiSpeeds: [4.6, 4.9, 5.1],
    ...COMMON
  }
];

export const DIFFICULTIES = Object.fromEntries(DIFFICULTY_LIST.map((difficulty) => [difficulty.id, difficulty]));

export function getDifficulty(id) {
  return DIFFICULTIES[id] ?? DIFFICULTIES[RACE_CONFIG.defaultDifficulty];
}

export const FEEDBACK_TEXT = {
  idle: '交替按左右键，跑起来',
  start: '出发！',
  good: '节奏不错',
  tooFast: '太快了',
  tooSlow: '再快一点',
  wrongFoot: '按错脚啦',
  finished: '冲线啦！'
};
