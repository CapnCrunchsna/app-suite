/**
 * The forward-only migration runner, extracted from Meal Planner when Fit for the Realm
 * became its second consumer. Each app owns its list of migrations; this only applies them.
 *
 * Applied versions are recorded in `_migrations`, not `PRAGMA user_version`: the
 * Capacitor SQLite plugin manages `user_version` itself for its own upgrade mechanism,
 * and two owners of one counter is how a migration runs twice or never.
 *
 * Never edit a shipped migration. Add the next one.
 */

import type { SqlDb } from './sql.js';

export interface Migration {
  readonly version: number;
  readonly name: string;
  readonly sql: string;
}

/** Applies every migration newer than the database, each in its own transaction. Returns the resulting version. */
export async function runMigrations(db: SqlDb, clock: { now(): string }, migrations: readonly Migration[]): Promise<number> {
  await db.exec(
    'CREATE TABLE IF NOT EXISTS _migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)',
  );
  const rows = await db.all<{ version: number | null }>('SELECT MAX(version) AS version FROM _migrations');
  let current = rows[0]?.version ?? 0;
  for (const migration of [...migrations].sort((a, b) => a.version - b.version)) {
    if (migration.version <= current) continue;
    await db.transaction(async (tx) => {
      await tx.exec(migration.sql);
      await tx.run('INSERT INTO _migrations (version, name, applied_at) VALUES (?, ?, ?)', [
        migration.version,
        migration.name,
        clock.now(),
      ]);
    });
    current = migration.version;
  }
  return current;
}
