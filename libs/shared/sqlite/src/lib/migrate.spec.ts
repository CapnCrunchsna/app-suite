import { nodeSqliteDb, testClock } from '../testing/index.js';
import { runMigrations, type Migration } from './migrate.js';

const one: Migration = { version: 1, name: 'one', sql: 'CREATE TABLE a (id TEXT)' };
const two: Migration = { version: 2, name: 'two', sql: 'CREATE TABLE b (id TEXT)' };

describe('runMigrations', () => {
  it('applies migrations in version order, whatever order they are listed in', async () => {
    const db = nodeSqliteDb();
    expect(await runMigrations(db, testClock(), [two, one])).toBe(2);
    const applied = await db.all<{ version: number }>('SELECT version FROM _migrations ORDER BY applied_at');
    expect(applied.map((r) => r.version)).toEqual([1, 2]);
  });

  it('is a no-op the second time, and applies only what is new', async () => {
    const db = nodeSqliteDb();
    await runMigrations(db, testClock(), [one]);
    expect(await runMigrations(db, testClock(), [one])).toBe(1);
    expect(await runMigrations(db, testClock(), [one, two])).toBe(2);
  });

  it('leaves no trace of a migration that fails', async () => {
    const db = nodeSqliteDb();
    await runMigrations(db, testClock(), [one]);
    const broken = { version: 2, name: 'broken', sql: 'CREATE TABLE half (id TEXT); NOT SQL' };
    await expect(runMigrations(db, testClock(), [one, broken])).rejects.toThrow();
    expect(await db.all("SELECT name FROM sqlite_master WHERE name = 'half'")).toHaveLength(0);
  });

  it('returns 0 for an empty list on a fresh database', async () => {
    expect(await runMigrations(nodeSqliteDb(), testClock(), [])).toBe(0);
  });
});
