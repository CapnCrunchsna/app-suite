/**
 * Versioned, forward-only migrations, applied by `@metrum/shared-sqlite`'s runner.
 *
 * Migration 1 is fit-for-the-realm-spec.md §4's DDL verbatim — every table and both
 * indexes, nothing added. The single-row tables (`settings`, `hero`) are left empty:
 * `settings.hero_name` has no default, so its row is written by first run (Phase 1).
 *
 * Never edit a shipped migration. Add the next one.
 */

import { runMigrations, type Migration, type SqlDb } from '@metrum/shared-sqlite';

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: 'spec §4 schema',
    sql: `
CREATE TABLE settings (                      -- exactly one row, id = 1
  id               INTEGER PRIMARY KEY CHECK (id = 1),
  hero_name        TEXT NOT NULL,
  notify_time      TEXT NOT NULL DEFAULT '08:00',   -- local HH:MM
  weekly_goal      INTEGER NOT NULL DEFAULT 3 CHECK (weekly_goal BETWEEN 1 AND 7),
  goal_exceed_run  INTEGER NOT NULL DEFAULT 0,      -- consecutive weeks with active_days > goal
  equipment_owned  TEXT NOT NULL DEFAULT '[]',      -- JSON array of EquipmentId; v1 never writes it
  next_track_id    TEXT,                            -- rotation head (§5.2); null before placement
  disclaimer_seen  INTEGER NOT NULL DEFAULT 0,
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);

CREATE TABLE track_state (
  track_id          TEXT PRIMARY KEY,               -- content id, e.g. 'push'
  level             INTEGER NOT NULL,               -- L (§6.1)
  comeback_pending  INTEGER NOT NULL DEFAULT 0,
  unlocked_at       TEXT NOT NULL,
  placed_at         TEXT,                           -- null until placement (§5.3)
  updated_at        TEXT NOT NULL
);

CREATE TABLE sessions (
  id                TEXT PRIMARY KEY,
  local_date        TEXT NOT NULL,                  -- the day it counts for
  track_id          TEXT NOT NULL,
  tier              TEXT NOT NULL CHECK (tier IN ('easy','medium','hard')),
  rung_index        INTEGER NOT NULL,               -- snapshot of the rung done
  level_at_session  INTEGER NOT NULL,               -- L when the offer was made
  feel              TEXT NOT NULL CHECK (feel IN ('easy','right','much')),
  done_at           TEXT NOT NULL                   -- UTC, when it was logged
);
CREATE UNIQUE INDEX idx_sessions_day ON sessions(local_date);
CREATE INDEX idx_sessions_track ON sessions(track_id, done_at);

CREATE TABLE level_changes (
  id          TEXT PRIMARY KEY,
  track_id    TEXT NOT NULL,
  from_level  INTEGER,                              -- null for placement
  to_level    INTEGER NOT NULL,
  reason      TEXT NOT NULL CHECK (reason IN
                ('placement','promote','fast_track','ease_off','comeback','comeback_return')),
  session_id  TEXT REFERENCES sessions(id),
  at          TEXT NOT NULL
);

CREATE TABLE hero (                          -- exactly one row, id = 1
  id               INTEGER PRIMARY KEY CHECK (id = 1),
  conditioning     INTEGER NOT NULL DEFAULT 1120,   -- 0..3360 (§7.1)
  last_session_at  TEXT,                            -- UTC; drives drain (§7.2)
  zone             INTEGER NOT NULL DEFAULT 1,
  position         INTEGER NOT NULL DEFAULT 0,      -- milli-leagues into the zone
  frontier_zone    INTEGER NOT NULL DEFAULT 1,      -- furthest zone ever reached
  bosses_cleared   INTEGER NOT NULL DEFAULT 0,      -- highest k whose boss is beaten
  boss_blocked_k   INTEGER,                         -- set while camped at an unbeaten boss
  gold             INTEGER NOT NULL DEFAULT 0,
  tokens           INTEGER NOT NULL DEFAULT 0,
  sim_at           TEXT NOT NULL                    -- UTC; the simulation has run up to here
);

CREATE TABLE items (                         -- never deleted
  id          TEXT PRIMARY KEY,
  slot        TEXT NOT NULL CHECK (slot IN ('boots','weapon','armor','trinket','shield')),
  name        TEXT NOT NULL,
  rarity      TEXT NOT NULL CHECK (rarity IN ('common','rare','epic')),
  power       INTEGER NOT NULL,
  tempers     INTEGER NOT NULL DEFAULT 0 CHECK (tempers BETWEEN 0 AND 5),
  source      TEXT NOT NULL CHECK (source IN ('hard','promotion')),
  session_id  TEXT NOT NULL REFERENCES sessions(id),
  equipped    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL
);

CREATE TABLE journal (
  id       TEXT PRIMARY KEY,
  at       TEXT NOT NULL,                           -- simulated time of the event
  kind     TEXT NOT NULL CHECK (kind IN ('zone_entered','boss_cleared','boss_blocked',
             'retreat','gold','promotion','ease_off','comeback','item','unlock','chest')),
  payload  TEXT NOT NULL,                           -- JSON
  seen     INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE weeks (
  week_start      TEXT PRIMARY KEY,                 -- local Monday, YYYY-MM-DD
  goal            INTEGER NOT NULL,                 -- the goal in force that week
  active_days     INTEGER NOT NULL DEFAULT 0,
  tier_points     INTEGER NOT NULL DEFAULT 0,       -- easy 1, medium 2, hard 3
  chest_opened_at TEXT
);

CREATE TABLE village (                       -- Phase 5
  building_id  TEXT PRIMARY KEY,
  built_at     TEXT NOT NULL
);
`,
  },
  {
    // Phase 4 (§9). `weeks_closed_through` is the newest week whose rollover has been
    // applied (the goal-exceed run, unlocks), so a rollover is applied once. Weeks were not
    // written before Phase 4, so they are rebuilt from the sessions, at the current goal.
    version: 2,
    name: 'weeks: closed-through marker, backfill from sessions',
    sql: `
ALTER TABLE settings ADD COLUMN weeks_closed_through TEXT;  -- local Monday (§9)

INSERT INTO weeks (week_start, goal, active_days, tier_points)
SELECT date(local_date, '-' || ((CAST(strftime('%w', local_date) AS INTEGER) + 6) % 7) || ' days') AS ws,
       COALESCE((SELECT weekly_goal FROM settings WHERE id = 1), 3),
       COUNT(*),
       SUM(CASE tier WHEN 'easy' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END)
FROM sessions
GROUP BY ws;
`,
  },
  {
    // Round 9 design revisit (§7.7): each boss demands stats. A boss's targets are written once,
    // when the hero first enters its zone; `demands_for` is the zone whose targets are written,
    // so a hero already on the road gets the current boss's targets at the next catch-up.
    version: 3,
    name: 'boss demands',
    sql: `
ALTER TABLE hero ADD COLUMN demands_for INTEGER NOT NULL DEFAULT 0;

CREATE TABLE boss_demands (
  zone      INTEGER NOT NULL,                       -- the boss's k
  track_id  TEXT NOT NULL,
  target    INTEGER NOT NULL,                       -- the level the track must reach
  PRIMARY KEY (zone, track_id)
);
`,
  },
];

/** Applies every migration newer than the database, each in its own transaction. Returns the resulting version. */
export function migrate(db: SqlDb, clock: { now(): string }, migrations: readonly Migration[] = MIGRATIONS): Promise<number> {
  return runMigrations(db, clock, migrations);
}
