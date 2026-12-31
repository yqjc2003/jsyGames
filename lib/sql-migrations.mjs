import { openDb } from './db.mjs';
import { DEFAULT_MIGRATIONS_DIR } from './migration-engine.mjs';

// Compatibility entry point for integrations and tests. HTTP and MCP now
// share the same migration path via openDb; no second initialization is needed.
export function migrateSql(dbPath, dir = process.env.JSYGAMES_MIGRATIONS_DIR || DEFAULT_MIGRATIONS_DIR) {
  const { db, migration } = openDb(dbPath, { migrationsDir: dir, includeData: true });
  try {
    return migration;
  } finally {
    db.close();
  }
}
