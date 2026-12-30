/**
 * 魔法花园的花卉目录读写（SQLite，默认 data/jsyGames.db）。
 * 表 flowers 保存花朵的中英文名称/花语、成长参数、以及各阶段（幼苗 / 花骨朵 / 成花）的资源路径。
 * 首次启动时从只读种子 data/seed-flowers.json 导入 50 种花；已导入后不再覆盖用户的修改。
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_FLOWER_SEED_PATH,
  DatabaseError,
  SCHEMA_VERSION,
  openDb,
  readMeta,
  resolveDbPath,
  runInTransaction,
  writeMeta
} from './db.mjs';

export const FLOWER_VERSION = 1;
export const RARITIES = Object.freeze(['common', 'rare', 'epic']);
export const STYLES = Object.freeze([
  'daisy', 'tulip', 'sunflower', 'dandelion', 'rose',
  'spike', 'bell', 'blossom', 'cluster', 'lotus'
]);
export const STAGE_PATH_FIELDS = Object.freeze(['stage1Path', 'stage2Path', 'stage3Path', 'stage4Path', 'stage5Path']);

export { resolveDbPath };

export class FlowerStoreError extends Error {
  constructor(message, code = 'INVALID_INPUT', details = null) {
    super(message);
    this.name = 'FlowerStoreError';
    this.code = code;
    this.details = details;
  }
}

export function resolveFlowerSeedPath(seedPath) {
  if (seedPath) return path.resolve(seedPath);
  if (process.env.JSYGAMES_FLOWER_SEED) return path.resolve(process.env.JSYGAMES_FLOWER_SEED);
  return DEFAULT_FLOWER_SEED_PATH;
}

function withDb(options, fn) {
  let handle;
  try {
    handle = openDb(options?.dbPath);
  } catch (error) {
    if (error instanceof DatabaseError) {
      throw new FlowerStoreError(error.message, 'DB_ERROR', error.details);
    }
    throw error;
  }
  try {
    return fn(handle.db, handle.dbPath);
  } catch (error) {
    if (error instanceof FlowerStoreError) throw error;
    throw new FlowerStoreError(`花卉数据库操作失败：${error?.message ?? String(error)}`, 'DB_ERROR');
  } finally {
    try {
      handle.db.close();
    } catch {
      /* ignore */
    }
  }
}

function rowToFlower(row) {
  let palette = {};
  try {
    const parsed = JSON.parse(row.palette);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) palette = parsed;
  } catch {
    palette = {};
  }
  return {
    id: row.id,
    seq: row.seq,
    name: row.name,
    meaning: row.meaning,
    enName: row.en_name,
    enMeaning: row.en_meaning,
    stage1Path: row.stage1_path,
    stage2Path: row.stage2_path,
    stage3Path: row.stage3_path,
    stage4Path: row.stage4_path,
    stage5Path: row.stage5_path,
    rarity: row.rarity,
    stages: row.stages,
    cost: { sun: row.cost_sun, water: row.cost_water },
    style: row.style,
    palette,
    lore: row.lore,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function parsePalette(input) {
  if (input === undefined) return undefined;
  const obj = typeof input === 'string' ? JSON.parse(input) : input;
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new FlowerStoreError('palette 必须是 JSON 对象');
  }
  const clean = {};
  for (const [key, value] of Object.entries(obj)) {
    if (!/^[a-zA-Z][a-zA-Z0-9]{0,24}$/.test(key)) continue;
    if (typeof value !== 'string' || value.length > 40) continue;
    clean[key] = value;
  }
  return JSON.stringify(clean);
}

function validateResourcePath(value, label) {
  if (typeof value !== 'string') throw new FlowerStoreError(`${label} 必须是字符串`);
  const text = value.trim();
  if (text.length > 512) throw new FlowerStoreError(`${label} 过长`);
  if (text === '') return '';
  if (/[\0\r\n<>"'\\]/.test(text)) throw new FlowerStoreError(`${label} 含有非法字符`);
  if (!/^(\/|https?:\/\/|data:image\/)/.test(text)) {
    throw new FlowerStoreError(`${label} 必须是以 / 或 http(s):// 开头的资源路径`);
  }
  return text;
}

function cleanText(value, label, { required = false, max = 200 } = {}) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new FlowerStoreError(`${label} 必须是字符串`);
  const text = value.trim();
  if (required && text === '') throw new FlowerStoreError(`${label} 不能为空`);
  if (text.length > max) throw new FlowerStoreError(`${label} 不能超过 ${max} 个字符`);
  return text;
}

function cleanInt(value, label, min, max) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new FlowerStoreError(`${label} 必须是 ${min}–${max} 的整数`);
  }
  return value;
}

/**
 * 将输入整理成可写入的列；仅允许显式提供的字段被修改。
 */
function normalizePatch(input, { forCreate = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new FlowerStoreError('花朵数据必须是 JSON 对象');
  }
  const patch = {};
  if (input.seq !== undefined) {
    patch.seq = cleanInt(input.seq, 'seq', 1, 99999);
  }
  if (forCreate || input.name !== undefined) {
    patch.name = cleanText(input.name, 'name', { required: true, max: 60 });
  }
  for (const [inKey, col] of [
    ['meaning', 'meaning'],
    ['enName', 'en_name'],
    ['enMeaning', 'en_meaning'],
    ['lore', 'lore']
  ]) {
    if (forCreate || input[inKey] !== undefined) {
      patch[col] = cleanText(input[inKey] ?? '', inKey, { max: 300 }) ?? '';
    }
  }
  for (const [inKey, col] of [
    ['stage1Path', 'stage1_path'],
    ['stage2Path', 'stage2_path'],
    ['stage3Path', 'stage3_path'],
    ['stage4Path', 'stage4_path'],
    ['stage5Path', 'stage5_path']
  ]) {
    if (forCreate || input[inKey] !== undefined) {
      patch[col] = validateResourcePath(input[inKey] ?? '', inKey);
    }
  }
  if (forCreate || input.rarity !== undefined) {
    const rarity = input.rarity ?? 'common';
    if (!RARITIES.includes(rarity)) throw new FlowerStoreError(`未知稀有度：${rarity}`);
    patch.rarity = rarity;
  }
  if (forCreate || input.stages !== undefined) {
    patch.stages = cleanInt(input.stages ?? 3, 'stages', 1, 5);
  }
  const cost = input.cost && typeof input.cost === 'object' ? input.cost : {};
  const sun = input.costSun ?? cost.sun ?? (forCreate ? 2 : undefined);
  const water = input.costWater ?? cost.water ?? (forCreate ? 1 : undefined);
  if (sun !== undefined) patch.cost_sun = cleanInt(sun, 'cost.sun', 0, 99);
  if (water !== undefined) patch.cost_water = cleanInt(water, 'cost.water', 0, 99);
  if (forCreate || input.style !== undefined) {
    const style = input.style ?? 'daisy';
    if (!STYLES.includes(style)) throw new FlowerStoreError(`未知花型：${style}`);
    patch.style = style;
  }
  if (forCreate || input.palette !== undefined) {
    patch.palette = parsePalette(input.palette ?? {}) ?? '{}';
  }
  return patch;
}

function readSeedFlowers(seedPath) {
  const resolved = resolveFlowerSeedPath(seedPath);
  if (!fs.existsSync(resolved)) return null;
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  } catch (error) {
    throw new FlowerStoreError(`花卉种子文件损坏：${resolved}`, 'SEED_ERROR', { cause: error?.message });
  }
  if (!parsed || !Array.isArray(parsed.flowers)) return null;
  return parsed;
}

// 仅在升级内置图库时补空值。之后玩家可主动清空任一阶段。
function installGardenImages(db) {
  if (readMeta(db, 'garden_images_v2') === '1') return;
  const seed = readSeedFlowers();
  if (!seed) return;
  runInTransaction(db, () => {
    const now = new Date().toISOString();
    const updates = STAGE_PATH_FIELDS.map((key, index) => {
      const column = 'stage' + (index + 1) + '_path';
      return db.prepare(`UPDATE flowers SET ${column} = ?, updated_at = ?
        WHERE id = ? AND stages = ? AND ${column} = ''`);
    });
    let changed = 0;
    for (const flower of seed.flowers) {
      for (let i = 0; i < flower.stages; i++) {
        const src = flower[STAGE_PATH_FIELDS[i]];
        if (src) changed += updates[i].run(src, now, flower.id, flower.stages).changes;
      }
    }
    if (changed) writeMeta(db, 'flowers_updated_at', now);
    writeMeta(db, 'garden_images_v2', '1');
  });
}

function ensureInitialized(db, options = {}) {
  if (!options.seedPath) installGardenImages(db);
  if (readMeta(db, 'flowers_initialized') === '1') return;
  const existingCount = db.prepare('SELECT COUNT(*) AS count FROM flowers').get().count;
  const now = new Date().toISOString();
  if (existingCount > 0) {
    runInTransaction(db, () => {
      if (!readMeta(db, 'flowers_version')) writeMeta(db, 'flowers_version', String(FLOWER_VERSION));
      if (!readMeta(db, 'flowers_updated_at')) writeMeta(db, 'flowers_updated_at', now);
      writeMeta(db, 'flowers_initialized', '1');
      writeMeta(db, 'schema_version', String(SCHEMA_VERSION));
    });
    return;
  }
  const seed = readSeedFlowers(options.seedPath);
  runInTransaction(db, () => {
    if (seed) {
      const insert = db.prepare(`
        INSERT INTO flowers (
          id, seq, name, meaning, en_name, en_meaning,
          stage1_path, stage2_path, stage3_path, stage4_path, stage5_path,
          rarity, stages, cost_sun, cost_water, style, palette, lore,
          created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?,
          ?, ?
        )
      `);
      for (const raw of seed.flowers) {
        const patch = normalizePatch(raw, { forCreate: true });
        insert.run(
          raw.id, patch.seq, patch.name, patch.meaning, patch.en_name, patch.en_meaning,
          patch.stage1_path, patch.stage2_path, patch.stage3_path, patch.stage4_path, patch.stage5_path,
          patch.rarity, patch.stages, patch.cost_sun, patch.cost_water,
          patch.style, patch.palette, patch.lore, now, now
        );
      }
    }
    writeMeta(db, 'flowers_version', String(FLOWER_VERSION));
    writeMeta(db, 'flowers_updated_at', typeof seed?.updatedAt === 'string' ? seed.updatedAt : now);
    writeMeta(db, 'flowers_initialized', '1');
    writeMeta(db, 'schema_version', String(SCHEMA_VERSION));
  });
}

export function listFlowers(options = {}) {
  return withDb(options, (db) => {
    ensureInitialized(db, options);
    const rows = db.prepare('SELECT * FROM flowers ORDER BY seq, id').all();
    return {
      version: Number(readMeta(db, 'flowers_version')) || FLOWER_VERSION,
      updatedAt: readMeta(db, 'flowers_updated_at') || null,
      flowers: rows.map(rowToFlower)
    };
  });
}

export async function ensureFlowers(options = {}) {
  return listFlowers(options);
}

export function getFlower(id, options = {}) {
  if (typeof id !== 'string' || id.trim() === '') {
    throw new FlowerStoreError('id 必须是非空字符串', 'INVALID_INPUT');
  }
  return withDb(options, (db) => {
    ensureInitialized(db, options);
    const row = db.prepare('SELECT * FROM flowers WHERE id = ?').get(id);
    if (!row) throw new FlowerStoreError(`未找到花朵：${id}`, 'NOT_FOUND');
    return rowToFlower(row);
  });
}

export function createFlower(input, options = {}) {
  return withDb(options, (db) => {
    ensureInitialized(db, options);
    const patch = normalizePatch(input, { forCreate: true });
    const id = cleanText(input.id, 'id', { required: true, max: 80 });
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(id)) {
      throw new FlowerStoreError('id 只能包含字母、数字、下划线与连字符');
    }
    if (patch.seq === undefined) {
      const max = db.prepare('SELECT COALESCE(MAX(seq), 0) AS max FROM flowers').get().max;
      patch.seq = max + 1;
    }
    const now = new Date().toISOString();
    return runInTransaction(db, () => {
      const exists = db.prepare('SELECT 1 FROM flowers WHERE id = ?').get(id);
      if (exists) throw new FlowerStoreError(`花朵已存在：${id}`, 'CONFLICT');
      try {
        db.prepare(`
          INSERT INTO flowers (
            id, seq, name, meaning, en_name, en_meaning,
            stage1_path, stage2_path, stage3_path, stage4_path, stage5_path,
            rarity, stages, cost_sun, cost_water, style, palette, lore,
            created_at, updated_at
          ) VALUES (
            ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?, ?,
            ?, ?
          )
        `).run(
          id, patch.seq, patch.name, patch.meaning, patch.en_name, patch.en_meaning,
          patch.stage1_path, patch.stage2_path, patch.stage3_path, patch.stage4_path, patch.stage5_path,
          patch.rarity, patch.stages, patch.cost_sun, patch.cost_water,
          patch.style, patch.palette, patch.lore, now, now
        );
      } catch (error) {
        if (String(error?.message).includes('UNIQUE')) {
          throw new FlowerStoreError(`序号已存在：${patch.seq}`, 'CONFLICT');
        }
        throw error;
      }
      writeMeta(db, 'flowers_updated_at', now);
      return rowToFlower(db.prepare('SELECT * FROM flowers WHERE id = ?').get(id));
    });
  });
}

export function updateFlower(id, patchInput, options = {}) {
  if (typeof id !== 'string' || id.trim() === '') {
    throw new FlowerStoreError('id 必须是非空字符串', 'INVALID_INPUT');
  }
  return withDb(options, (db) => {
    ensureInitialized(db, options);
    const existing = db.prepare('SELECT * FROM flowers WHERE id = ?').get(id);
    if (!existing) throw new FlowerStoreError(`未找到花朵：${id}`, 'NOT_FOUND');
    const patch = normalizePatch(patchInput);
    const keys = Object.keys(patch);
    if (keys.length === 0) return rowToFlower(existing);
    const now = new Date().toISOString();
    return runInTransaction(db, () => {
      const assignments = keys.map((key) => `${key} = ?`).join(', ');
      try {
        db.prepare(`UPDATE flowers SET ${assignments}, updated_at = ? WHERE id = ?`)
          .run(...keys.map((key) => patch[key]), now, id);
      } catch (error) {
        if (String(error?.message).includes('UNIQUE')) {
          throw new FlowerStoreError(`序号已存在：${patch.seq}`, 'CONFLICT');
        }
        throw error;
      }
      writeMeta(db, 'flowers_updated_at', now);
      return rowToFlower(db.prepare('SELECT * FROM flowers WHERE id = ?').get(id));
    });
  });
}

export function deleteFlower(id, options = {}) {
  if (typeof id !== 'string' || id.trim() === '') {
    throw new FlowerStoreError('id 必须是非空字符串', 'INVALID_INPUT');
  }
  return withDb(options, (db) => {
    ensureInitialized(db, options);
    const now = new Date().toISOString();
    return runInTransaction(db, () => {
      const result = db.prepare('DELETE FROM flowers WHERE id = ?').run(id);
      if (result.changes === 0) throw new FlowerStoreError(`未找到花朵：${id}`, 'NOT_FOUND');
      writeMeta(db, 'flowers_updated_at', now);
      return { deleted: id };
    });
  });
}
