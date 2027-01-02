import { nodeSqliteDb, testClock } from '@metrum/shared-sqlite/testing';
import { MIGRATIONS, migrate } from './migrations.js';

describe('migrate', () => {
  it('creates every §4 table on a fresh database', async () => {
    const db = nodeSqliteDb();
    expect(await migrate(db, testClock())).toBe(MIGRATIONS.length);
    const tables = await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
    expect(tables.map((t) => t.name)).toEqual([
      '_migrations',
      'boss_demands',
      'duel_moves',
      'hero',
      'items',
      'journal',
      'level_changes',
      'preparations',
      'road_stops',
      'sessions',
      'settings',
      'track_state',
      'village',
      'weeks',
    ]);
  });

  it('creates both §4 indexes', async () => {
    const db = nodeSqliteDb();
    await migrate(db, testClock());
    const indexes = await db.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%' ORDER BY name",
    );
    expect(indexes.map((i) => i.name)).toEqual(['idx_sessions_day', 'idx_sessions_track']);
  });

  it('is a no-op the second time', async () => {
    const db = nodeSqliteDb();
    await migrate(db, testClock());
    await migrate(db, testClock());
    const applied = await db.all<{ n: number }>('SELECT COUNT(*) AS n FROM _migrations');
    expect(applied[0].n).toBe(MIGRATIONS.length);
  });

  it('leaves the single-row tables empty for first run', async () => {
    const db = nodeSqliteDb();
    await migrate(db, testClock());
    expect(await db.all('SELECT * FROM settings')).toEqual([]);
    expect(await db.all('SELECT * FROM hero')).toEqual([]);
  });

  it('holds settings and hero to one row, id = 1', async () => {
    const db = nodeSqliteDb();
    await migrate(db, testClock());
    await db.run("INSERT INTO hero (id, sim_at) VALUES (1, 'x')");
    await expect(db.run("INSERT INTO hero (id, sim_at) VALUES (2, 'x')")).rejects.toThrow(/CHECK/);
    await expect(
      db.run("INSERT INTO settings (id, hero_name, created_at, updated_at) VALUES (2, 'A', 'x', 'x')"),
    ).rejects.toThrow(/CHECK/);
  });

  it('applies the §4 defaults to a new hero', async () => {
    const db = nodeSqliteDb();
    await migrate(db, testClock());
    await db.run("INSERT INTO hero (id, sim_at) VALUES (1, 'x')");
    const [hero] = await db.all<Record<string, unknown>>('SELECT * FROM hero');
    expect(hero).toMatchObject({ conditioning: 1120, zone: 1, position: 0, frontier_zone: 1, bosses_cleared: 0, gold: 0, tokens: 0 });
  });

  it('migration 2 rebuilds weeks from earlier sessions, by local Monday, at the current goal', async () => {
    const db = nodeSqliteDb();
    const clock = testClock();
    await migrate(db, clock, MIGRATIONS.slice(0, 1));
    await db.run("INSERT INTO settings (id, hero_name, weekly_goal, created_at, updated_at) VALUES (1, 'A', 4, 'x', 'x')");
    const sessions: [string, string][] = [
      ['2026-12-06', 'hard'], // Sunday: the week of 30 Nov
      ['2026-12-07', 'easy'], // Monday
      ['2026-12-09', 'medium'],
      ['2026-12-13', 'hard'], // Sunday
    ];
    for (const [i, [date, tier]] of sessions.entries()) {
      await db.run(
        "INSERT INTO sessions (id, local_date, track_id, tier, rung_index, level_at_session, feel, done_at) VALUES (?, ?, 'walk', ?, 0, 1, 'right', 'x')",
        [`s${i}`, date, tier],
      );
    }
    await migrate(db, clock);
    expect(await db.all('SELECT week_start, goal, active_days, tier_points, chest_opened_at FROM weeks ORDER BY week_start')).toEqual([
      { week_start: '2026-11-30', goal: 4, active_days: 1, tier_points: 3, chest_opened_at: null },
      { week_start: '2026-12-07', goal: 4, active_days: 3, tier_points: 6, chest_opened_at: null },
    ]);
    expect(await db.all('SELECT weeks_closed_through FROM settings')).toEqual([{ weeks_closed_through: null }]);
  });

  it('migration 4 keeps every item and journal entry, counts the tokens spent, and wears the newest relic', async () => {
    const db = nodeSqliteDb();
    const clock = testClock();
    await migrate(db, clock, MIGRATIONS.slice(0, 3));
    await db.run("INSERT INTO hero (id, sim_at, bosses_cleared) VALUES (1, 'x', 2)");
    await db.run("INSERT INTO village (building_id, built_at) VALUES ('well', 'x')");
    await db.run(
      "INSERT INTO sessions (id, local_date, track_id, tier, rung_index, level_at_session, feel, done_at) VALUES ('s', '2026-12-10', 'walk', 'hard', 0, 1, 'right', 'x')",
    );
    for (const [id, tempers] of [['b', 3], ['a', 0]] as const) {
      await db.run(
        "INSERT INTO items (id, slot, name, rarity, power, tempers, source, session_id, equipped, created_at) VALUES (?, 'boots', 'Worn Boots', 'common', 4, ?, 'hard', 's', 1, 'x')",
        [id, tempers],
      );
      await db.run("INSERT INTO journal (id, at, kind, payload, seen) VALUES (?, 'x', 'item', '{}', 1)", [id]);
    }
    await migrate(db, clock);
    expect(await db.all('SELECT id, tempers, tokens_spent, equipped FROM items ORDER BY rowid')).toEqual([
      { id: 'b', tempers: 3, tokens_spent: 18, equipped: 1 },
      { id: 'a', tempers: 0, tokens_spent: 0, equipped: 1 },
    ]);
    expect((await db.all<{ id: string }>('SELECT id FROM journal ORDER BY rowid')).map((r) => r.id)).toEqual(['b', 'a']);
    expect(await db.all('SELECT worn_relic FROM hero')).toEqual([{ worn_relic: 2 }]);
    expect(await db.all('SELECT level FROM village')).toEqual([{ level: 1 }]);
  });

  it('migration 5 keeps the journal and the hero, with no stops waiting', async () => {
    const db = nodeSqliteDb();
    const clock = testClock();
    await migrate(db, clock, MIGRATIONS.slice(0, 4));
    await db.run("INSERT INTO hero (id, sim_at, zone, position, bosses_cleared, worn_relic) VALUES (1, 'x', 3, 700, 2, 1)");
    for (const id of ['b', 'a']) await db.run("INSERT INTO journal (id, at, kind, payload, seen) VALUES (?, 'x', 'forge', '{}', 1)", [id]);
    await migrate(db, clock);
    expect((await db.all<{ id: string }>('SELECT id FROM journal ORDER BY rowid')).map((r) => r.id)).toEqual(['b', 'a']);
    expect(await db.all('SELECT zone, position, worn_relic, banked_hours FROM hero')).toEqual([{ zone: 3, position: 700, worn_relic: 1, banked_hours: 0 }]);
    expect(await db.all('SELECT * FROM road_stops')).toEqual([]);
  });

  it('deletes in no migration: the web build would run only half of it, and record it as done', () => {
    expect(MIGRATIONS.filter((m) => /delete from/i.test(m.sql)).map((m) => m.version)).toEqual([]);
  });

  it('migration 6 closes the meetings answered before quests, keeps the newest waiting, and pays for walking still owed', async () => {
    const db = nodeSqliteDb();
    const clock = testClock();
    await migrate(db, clock, MIGRATIONS.slice(0, 5));
    await db.run("INSERT INTO hero (id, sim_at, tokens, banked_hours) VALUES (1, 'x', 5, 27)");
    const stop = (id: string, kind: string, choice: number | null, answered: string | null) =>
      db.run('INSERT INTO road_stops (id, opened_at, zone, kind, ref, choice, answered_at) VALUES (?, ?, 1, ?, ?, ?, ?)', [id, id, kind, kind === 'landmark' ? '1-0' : 'goose', choice, answered]);
    await stop('1', 'meeting', 1, 'y');
    await stop('2', 'meeting', null, null);
    await stop('3', 'landmark', null, null);
    await stop('4', 'meeting', null, null);
    await migrate(db, clock);
    expect(await db.all('SELECT id, progress, answered_at, done_at FROM road_stops ORDER BY id')).toEqual([
      { id: '1', progress: 0, answered_at: 'y', done_at: 'y' },
      { id: '2', progress: 0, answered_at: '2', done_at: null },
      { id: '3', progress: 0, answered_at: null, done_at: null },
      { id: '4', progress: 0, answered_at: null, done_at: null },
    ]);
    expect(await db.all('SELECT tokens, banked_hours FROM hero')).toEqual([{ tokens: 8, banked_hours: 0 }]);
  });

  it('migration 7 keeps every item, lets a quest give one, and starts every hero on the great blow', async () => {
    const db = nodeSqliteDb();
    const clock = testClock();
    await migrate(db, clock, MIGRATIONS.slice(0, 6));
    await db.run("INSERT INTO hero (id, sim_at) VALUES (1, 'x')");
    await db.run(
      "INSERT INTO sessions (id, local_date, track_id, tier, rung_index, level_at_session, feel, done_at) VALUES ('s', '2026-12-10', 'walk', 'hard', 0, 1, 'right', 'x')",
    );
    const item = (id: string, source: string) =>
      db.run("INSERT INTO items (id, slot, name, rarity, power, tempers, tokens_spent, source, session_id, equipped, created_at) VALUES (?, 'boots', 'Worn Boots', 'common', 4, 2, 9, ?, 's', 1, 'x')", [id, source]);
    await item('b', 'hard');
    await item('a', 'chest');
    await migrate(db, clock);
    await item('c', 'quest');
    expect(await db.all('SELECT id, tempers, tokens_spent, source FROM items ORDER BY rowid')).toEqual([
      { id: 'b', tempers: 2, tokens_spent: 9, source: 'hard' },
      { id: 'a', tempers: 2, tokens_spent: 9, source: 'chest' },
      { id: 'c', tempers: 2, tokens_spent: 9, source: 'quest' },
    ]);
    expect(await db.all('SELECT duel_move, lessons FROM hero')).toEqual([{ duel_move: 'great', lessons: 0 }]);
  });

  it('allows one session per local day', async () => {
    const db = nodeSqliteDb();
    await migrate(db, testClock());
    const insert = (id: string) =>
      db.run(
        "INSERT INTO sessions (id, local_date, track_id, tier, rung_index, level_at_session, feel, done_at) VALUES (?, '2026-12-10', 'walk', 'hard', 0, 1, 'right', 'x')",
        [id],
      );
    await insert('a');
    await expect(insert('b')).rejects.toThrow(/UNIQUE/);
  });
});
