import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getGameState, saveGameState } from '../lib/game-state-store.mjs';
import { drawRoster, ROSTER } from '../src/views/quiz/students.js';
import { make } from '../src/views/garden/arrangement.js';
import { normalizeGardenState, gardenProgress } from '../src/views/garden/logic.js';
import { ITEMS } from '../src/views/dressup/items.js';
import { applyFlowerCatalog, FLOWERS } from '../src/views/garden/flowers.js';
import seed from '../data/seed-flowers.json' with { type: 'json' };

applyFlowerCatalog(seed.flowers);

test('全班 20 人，开局不重复抽取 10 人，不改动人物池', () => {
  assert.equal(new Set(ROSTER.map((s) => s.name)).size, 20);
  assert.equal(new Set(ROSTER.map((s) => s.id)).size, 20);
  for (let i = 0; i < 50; i++) {
    const roster = drawRoster();
    assert.equal(roster.length, 10);
    assert.equal(new Set(roster).size, 10);
  }
  assert.notDeepEqual(
    drawRoster(() => 0),
    drawRoster(() => 0.99)
  );
});
test('换装素材分类与 PNG 文件完整性', () => {
  const counts = { dress: 60, hair: 35, accessory: 40, headwear: 33, background: 21 };
  const sprites = ITEMS.filter(item => item.sprite);
  assert.equal(new Set(sprites.map(item => item.sprite)).size, 189);
  for (const [category, count] of Object.entries(counts)) {
    const list = sprites.filter(item => item.category === category);
    assert.equal(list.length, count, category);
    for (const item of list) {
      const png = readFileSync(new URL(item.sprite));
      assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a', item.id);
      assert.ok(png.readUInt32BE(16) > 0 && png.readUInt32BE(20) > 0, item.id);
    }
  }
});
test('旧花园迁移、花束原子扣减和 SQLite 重启恢复', async (t) => {
  assert.equal(new Set(FLOWERS.map((f) => f.name)).size, 50);
  const dir = await mkdtemp(join(tmpdir(), 'jsy-bouquet-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const opt = { dbPath: join(dir, 'garden.db') };
  const collection = { rose: 5, 'garden-16': 3 };
  await saveGameState('garden', { version: 1, collection }, opt);
  const state = normalizeGardenState((await getGameState('garden', opt)).state);
  const stems = ['rose', 'rose', 'rose', 'lily', 'lily'].map((id, i) => ({
    id,
    x: i * 10,
    y: 0,
    angle: 15
  }));
  const draft = { id: 'one', name: '春天', date: '2026/12/29', paper: 1, ribbon: 2, stems };
  assert.ok(make(state, draft));
  assert.equal(make(state, draft), false);
  assert.equal(make(state, { ...draft, id: 'two' }), false);
  assert.deepEqual(state.stock, { rose: 2, lily: 1 });
  assert.deepEqual(state.collection, { rose: 5, lily: 3 });
  assert.equal(gardenProgress(state).collected, 2);
  await saveGameState('garden', state, opt);
  const saved = normalizeGardenState((await getGameState('garden', opt)).state);
  assert.deepEqual(saved, state);
  assert.equal(saved.display, 'one');
  assert.deepEqual(saved.books[0], draft);
});
