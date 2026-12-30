import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  FlowerStoreError,
  createFlower,
  deleteFlower,
  ensureFlowers,
  getFlower,
  listFlowers,
  updateFlower
} from '../lib/flower-store.mjs';
import { FLOWERS, applyFlowerCatalog, getFlower as getGameFlower, getStageImagePath } from '../src/views/garden/flowers.js';

async function tempDb(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'jsy-flowers-'));
  const dbPath = path.join(dir, 'data', 'jsyGames.db');
  t.after(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });
  return { dbPath };
}

test('花卉表：首次启动导入 50 种花并预留各阶段资源路径', async (t) => {
  const { dbPath } = await tempDb(t);
  const data = await ensureFlowers({ dbPath });
  assert.equal(data.flowers.length, 50);
  assert.deepEqual(data.flowers.map((f) => f.seq), Array.from({ length: 50 }, (_, i) => i + 1));
  assert.equal(new Set(data.flowers.map((f) => f.id)).size, 50);

  const first = data.flowers[0];
  assert.equal(first.name, '玫瑰');
  assert.equal(first.meaning, '爱情与热情');
  assert.equal(first.enName, 'Rose');
  assert.equal(first.enMeaning, 'Love and passion');
  assert.equal(first.stage1Path, '/src/assets/flowers/rose-stage1.png');
  assert.equal(first.stage2Path, '/src/assets/flowers/rose-stage2.png');
  assert.equal(first.stage3Path, '/src/assets/flowers/rose-stage3.png');

  const last = data.flowers[49];
  assert.equal(last.name, '铃兰');
  assert.equal(last.enName, 'Lily of the Valley');
  assert.equal(last.enMeaning, 'Happiness returns');

  for (const flower of data.flowers) {
    assert.equal(typeof flower.stage1Path, 'string');
    assert.equal(typeof flower.stage2Path, 'string');
    assert.equal(typeof flower.stage3Path, 'string');
    assert.equal(typeof flower.stage4Path, 'string');
    assert.equal(typeof flower.stage5Path, 'string');
    assert.ok(flower.stages >= 1);
    assert.ok(flower.cost.sun >= 0 && flower.cost.water >= 0);
  }
  for (const flower of data.flowers) {
    for (let n = 1; n <= flower.stages; n++) {
      const src = getStageImagePath(flower, n);
      assert.equal(src, `/src/assets/flowers/${flower.id}-stage${n}.png`);
      const png = readFileSync(new URL('..' + src, import.meta.url));
      assert.equal(png.toString('ascii', 1, 4), 'PNG');
      assert.equal(png[25], 6, src);
    }
  }

  // 重复初始化不覆盖已有内容
  const updated = updateFlower('lily', { stage3Path: '/src/assets/flowers/lily.png' }, { dbPath });
  assert.equal(updated.stage3Path, '/src/assets/flowers/lily.png');
  await ensureFlowers({ dbPath });
  assert.equal(getFlower('lily', { dbPath }).stage3Path, '/src/assets/flowers/lily.png');
});

test('花卉表：增删改查与资源路径校验', async (t) => {
  const { dbPath } = await tempDb(t);
  await ensureFlowers({ dbPath });

  const created = createFlower(
    {
      id: 'test-bloom',
      name: '测试花',
      meaning: '快乐成长',
      enName: 'Test Bloom',
      enMeaning: 'Happy growing',
      stage1Path: '/src/assets/flowers/test-1.png',
      stage2Path: '',
      stage3Path: '/src/assets/flowers/test-3.png',
      rarity: 'rare',
      stages: 4,
      cost: { sun: 3, water: 2 }
    },
    { dbPath }
  );
  assert.equal(created.seq, 51);
  assert.equal(created.cost.sun, 3);
  assert.equal(getFlower('test-bloom', { dbPath }).name, '测试花');

  assert.throws(() => createFlower({ id: 'test-bloom', name: '重复' }, { dbPath }), (error) =>
    error instanceof FlowerStoreError && error.code === 'CONFLICT'
  );
  assert.throws(
    () => updateFlower('test-bloom', { stage2Path: 'javascript:alert(1)' }, { dbPath }),
    (error) => error instanceof FlowerStoreError && error.code === 'INVALID_INPUT'
  );
  assert.throws(
    () => updateFlower('test-bloom', { stages: 0 }, { dbPath }),
    (error) => error instanceof FlowerStoreError && error.code === 'INVALID_INPUT'
  );
  assert.throws(() => getFlower('missing', { dbPath }), (error) =>
    error instanceof FlowerStoreError && error.code === 'NOT_FOUND'
  );

  const patched = updateFlower('test-bloom', { meaning: '新的花语', stage2Path: '/src/assets/flowers/test-2.png' }, { dbPath });
  assert.equal(patched.meaning, '新的花语');
  assert.equal(patched.stage2Path, '/src/assets/flowers/test-2.png');
  assert.equal(patched.name, '测试花');

  assert.deepEqual(deleteFlower('test-bloom', { dbPath }), { deleted: 'test-bloom' });
  assert.equal(listFlowers({ dbPath }).flowers.length, 50);
  assert.throws(() => deleteFlower('test-bloom', { dbPath }), (error) =>
    error instanceof FlowerStoreError && error.code === 'NOT_FOUND'
  );
});

test('游戏目录：应用 SQLite 记录并兼容旧存档 ID，各阶段按成长阶段映射', () => {
  // 使用真实种子文件填充目录，验证前端映射逻辑
  const seed = JSON.parse(readFileSync(new URL('../data/seed-flowers.json', import.meta.url), 'utf8'));
  const snapshot = FLOWERS.map((f) => ({ ...f }));
  try {
    applyFlowerCatalog(seed.flowers);
    assert.equal(FLOWERS.length, 50);
    assert.equal(getGameFlower('rose').name, '玫瑰');
    assert.equal(getGameFlower('lily').name, '百合');
    // 旧存档 ID 仍可解析到对应花朵
    assert.equal(getGameFlower('lily-of-the-valley').name, '铃兰');
    assert.equal(getGameFlower('peach').name, '桃花');
    assert.equal(getGameFlower('dandelion').name, '满天星');
    assert.equal(getGameFlower('garden-14').name, '牡丹');

    assert.equal(getStageImagePath(getGameFlower('rose'), 0), '/src/assets/flowers/rose-stage1.png');
    assert.equal(getStageImagePath(getGameFlower('rose'), 2), '/src/assets/flowers/rose-stage2.png');
    assert.equal(getStageImagePath(getGameFlower('rose'), 4), '/src/assets/flowers/rose-stage4.png');
    assert.equal(getStageImagePath(getGameFlower('tulip'), 3), '/src/assets/flowers/tulip-stage3.png');
  } finally {
    applyFlowerCatalog(snapshot);
  }
});

test('五阶段花朵按进度读取贴图并持久化修改', async (t) => {
  const { dbPath } = await tempDb(t);
  await ensureFlowers({ dbPath });
  const flower = createFlower({
    id: 'five-stage', name: '五阶段花', stages: 5,
    stage4Path: '/bud.png', stage5Path: '/bloom.png'
  }, { dbPath });
  assert.equal(getStageImagePath(flower, 4), '/bud.png');
  assert.equal(getStageImagePath(flower, 5), '/bloom.png');
  updateFlower(flower.id, { stage5Path: '/new.png' }, { dbPath });
  assert.equal(getFlower(flower.id, { dbPath }).stage5Path, '/new.png');
  assert.throws(() => updateFlower(flower.id, { stages: 6 }, { dbPath }));
});
