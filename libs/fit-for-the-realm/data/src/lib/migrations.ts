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
  {
    // Round 10: the village's levels (§3.5), relics (§3.6), the forge (§8.5) and the chest's gear
    // (§9.1). Every relic a hero owns follows from `bosses_cleared`, so only the worn one is stored;
    // a hero already on the road wears the newest. SQLite can't widen a CHECK, so `items` and
    // `journal` are rebuilt. `tokens_spent` starts at what the old costs came to.
    version: 4,
    name: 'village levels, relics, forge, chest gear',
    sql: `
ALTER TABLE hero ADD COLUMN worn_relic INTEGER;           -- the k of the boss it came from
UPDATE hero SET worn_relic = bosses_cleared WHERE bosses_cleared > 0;

ALTER TABLE village ADD COLUMN level INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 3);

ALTER TABLE weeks ADD COLUMN forged_at TEXT;              -- the week's forge was used (§8.5)

CREATE TABLE items_new (
  id            TEXT PRIMARY KEY,
  slot          TEXT NOT NULL CHECK (slot IN ('boots','weapon','armor','trinket','shield')),
  name          TEXT NOT NULL,
  rarity        TEXT NOT NULL CHECK (rarity IN ('common','rare','epic')),
  power         INTEGER NOT NULL,
  tempers       INTEGER NOT NULL DEFAULT 0 CHECK (tempers BETWEEN 0 AND 5),
  tokens_spent  INTEGER NOT NULL DEFAULT 0,               -- on its tempers; letting go gives them back
  source        TEXT NOT NULL CHECK (source IN ('hard','promotion','chest')),
  session_id    TEXT NOT NULL REFERENCES sessions(id),
  equipped      INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL
);
INSERT INTO items_new (id, slot, name, rarity, power, tempers, tokens_spent, source, session_id, equipped, created_at)
SELECT id, slot, name, rarity, power, tempers, 3 * tempers * (tempers + 1) / 2, source, session_id, equipped, created_at
FROM items ORDER BY rowid;
DROP TABLE items;
ALTER TABLE items_new RENAME TO items;

CREATE TABLE journal_new (
  id       TEXT PRIMARY KEY,
  at       TEXT NOT NULL,
  kind     TEXT NOT NULL CHECK (kind IN ('zone_entered','boss_cleared','boss_blocked',
             'retreat','gold','promotion','ease_off','comeback','item','unlock','chest','forge')),
  payload  TEXT NOT NULL,
  seen     INTEGER NOT NULL DEFAULT 0
);
INSERT INTO journal_new (id, at, kind, payload, seen) SELECT id, at, kind, payload, seen FROM journal ORDER BY rowid;
DROP TABLE journal;
ALTER TABLE journal_new RENAME TO journal;
`,
  },
  {
    // Round 12: stops on the road and preparations for the next boss (§7.8). Sessions logged before
    // it open no stops. SQLite can't widen a CHECK, so `journal` is rebuilt again.
    version: 5,
    name: 'stops on the road, preparations',
    sql: `
ALTER TABLE hero ADD COLUMN banked_hours INTEGER NOT NULL DEFAULT 0;  -- hours to walk once the road opens

CREATE TABLE road_stops (
  id           TEXT PRIMARY KEY,                    -- the session's that opened it
  opened_at    TEXT NOT NULL,
  zone         INTEGER NOT NULL,                    -- the hero's zone then
  kind         TEXT NOT NULL CHECK (kind IN ('landmark','meeting')),
  ref          TEXT NOT NULL,                       -- '<zone>-<index>' or a meeting's id
  choice       INTEGER,                             -- a meeting's answer, 0 or 1
  grade        INTEGER CHECK (grade IN (1, 2)), -- a landmark's
  answered_at  TEXT
);

CREATE TABLE preparations (
  zone    INTEGER NOT NULL,                         -- the boss's k
  kind    TEXT NOT NULL CHECK (kind IN ('wound','draught','charge','ward')),
  amount  INTEGER NOT NULL,
  PRIMARY KEY (zone, kind)
);

CREATE TABLE journal_new (
  id       TEXT PRIMARY KEY,
  at       TEXT NOT NULL,
  kind     TEXT NOT NULL CHECK (kind IN ('zone_entered','boss_cleared','boss_blocked',
             'retreat','gold','promotion','ease_off','comeback','item','unlock','chest','forge','road_stop')),
  payload  TEXT NOT NULL,
  seen     INTEGER NOT NULL DEFAULT 0
);
INSERT INTO journal_new (id, at, kind, payload, seen) SELECT id, at, kind, payload, seen FROM journal ORDER BY rowid;
DROP TABLE journal;
ALTER TABLE journal_new RENAME TO journal;
`,
  },
  {
    // Round 13: a meeting offers quests (§7.8), so its row carries the quest taken. Meetings answered
    // before were over at once, and count as done. Of those still waiting only the newest stays, and the rest
    // count as turned down: one for every session had piled up. (Turned down, not deleted: jeep-sqlite
    // joins the lines of a script with a delete in it, so its first comment swallows what follows.) Stops give no walking any more, so `banked_hours` is unused; a
    // day still owed becomes two effort tokens.
    version: 6,
    name: 'quests',
    sql: `
ALTER TABLE road_stops ADD COLUMN progress INTEGER NOT NULL DEFAULT 0;  -- tasks logged toward the quest taken
ALTER TABLE road_stops ADD COLUMN done_at TEXT;                         -- when the quest was finished

UPDATE road_stops SET done_at = answered_at WHERE kind = 'meeting' AND choice IS NOT NULL;

UPDATE road_stops SET answered_at = opened_at WHERE kind = 'meeting' AND answered_at IS NULL
  AND id NOT IN (SELECT id FROM road_stops WHERE kind = 'meeting' AND answered_at IS NULL ORDER BY opened_at DESC, rowid DESC LIMIT 1);

UPDATE hero SET tokens = tokens + (banked_hours + 11) / 12, banked_hours = 0;
`,
  },
  {
    // Round 14: duel moves, learned and made better with lessons (§7.6), and quests that pay gear (§7.8).
    // A move with no row is not learned, but for the great blow, which every hero has at rank 1.
    // SQLite can't widen a CHECK, so `items` is rebuilt again.
    version: 7,
    name: 'duel moves, gear from quests',
    sql: `
CREATE TABLE duel_moves (
  move_id  TEXT PRIMARY KEY,
  rank     INTEGER NOT NULL CHECK (rank BETWEEN 1 AND 3)
);

ALTER TABLE hero ADD COLUMN duel_move TEXT NOT NULL DEFAULT 'great';  -- taken into duels
ALTER TABLE hero ADD COLUMN lessons INTEGER NOT NULL DEFAULT 0;       -- earned, not spent yet

CREATE TABLE items_new (
  id            TEXT PRIMARY KEY,
  slot          TEXT NOT NULL CHECK (slot IN ('boots','weapon','armor','trinket','shield')),
  name          TEXT NOT NULL,
  rarity        TEXT NOT NULL CHECK (rarity IN ('common','rare','epic')),
  power         INTEGER NOT NULL,
  tempers       INTEGER NOT NULL DEFAULT 0 CHECK (tempers BETWEEN 0 AND 5),
  tokens_spent  INTEGER NOT NULL DEFAULT 0,
  source        TEXT NOT NULL CHECK (source IN ('hard','promotion','chest','quest')),
  session_id    TEXT NOT NULL REFERENCES sessions(id),
  equipped      INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL
);
INSERT INTO items_new (id, slot, name, rarity, power, tempers, tokens_spent, source, session_id, equipped, created_at)
SELECT id, slot, name, rarity, power, tempers, tokens_spent, source, session_id, equipped, created_at
FROM items ORDER BY rowid;
DROP TABLE items;
ALTER TABLE items_new RENAME TO items;
`,
  },
];

/** Applies every migration newer than the database, each in its own transaction. Returns the resulting version. */
export function migrate(db: SqlDb, clock: { now(): string }, migrations: readonly Migration[] = MIGRATIONS): Promise<number> {
  return runMigrations(db, clock, migrations);
}
