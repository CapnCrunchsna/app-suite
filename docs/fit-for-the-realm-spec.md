# Fit for the Realm — v1 Implementation Specification

**Type:** Plan · **Date:** 2026-12-09 · **Project:** Fit for the Realm
**Tagline (provisional):** "Strength Earned. Legends Forged."
**Companion:** `../../artifacts/plans/fit-for-the-realm-concept.md` (design rationale). **If the two conflict, this spec wins.**

This spec lives beside the code it governs (`app-suite/docs/`) and lands in the same commits.
Phase 0 (§13) landed on 2026-12-10; Phase 1 is next.

## 0. How to use this document

This spec is written for an implementer (human or model) who was not part of the design
session. Follow it literally.

- Build the phases in §13 **in order**. Do not start a phase before the previous phase's
  acceptance criteria pass.
- Anything not listed in this spec is **out of scope**. §14 lists explicit prohibitions and
  §16 the features that are future: do not build them, but do not preclude them.
- Where the spec gives exact numbers (ladders, thresholds, formulas, golden tests), implement
  them exactly. Golden tests in §15 must pass with the exact expected values.
- If something is genuinely unspecified, choose the **simplest** option consistent with §14,
  and record the choice in a `DECISIONS.md` at the app root.
- Package *versions* are not normative (use current stable); package *choices* and the
  project structure are normative.

### Changes from the concept

The concept was written before the mechanics were worked through. These choices were made
while writing the spec, and win over the concept:

| Concept said | Spec does | Why |
|---|---|---|
| A weekday plan with planned rest days | A **rotation** that advances only when you complete the track due next (§5.2) | A missed day never skips a track, and there's no plan to edit. Rest is any day you don't log; the 3-day drain grace covers it. |
| Comeback after 10 days without *that track* | Comeback after 10 days without *any* session (§6.4) | With a rotation, an active player can go 10+ days between sessions on one track. |
| A level never drops below its starting rung | A level never drops below rung 1 | A placement that was too optimistic has to be correctable. |
| Separate combat roles per stat | **One power number** (§7.1), and since the round 9 playtest each boss also **demands stats** (§7.7); stats have no separate combat effects in the duel yet | Keeps the simulation small and testable while making which exercise you do matter. Duel roles are future (§16). |
| Gear sets | Future (§16) | Not needed to prove the loop. |

## 1. Product summary

A mobile app (Android first, iOS once a Mac is available to build it, plus a PWA build used
for playtesting on the Playtest Hub). Each day it offers **one bodyweight exercise task at
three tiers** (Easy / Medium / Hard). The user picks a tier, does it, logs it by hand, and
taps how it felt. Each activity has a **ladder** of steps, and the user's level on it rises
when they keep choosing Hard and falls when Easy keeps winning.

The user's effort powers a **hero in an idle RPG** set in classic fantasy. The hero travels a
road of ten zones on their own, in real time, including while the app is closed. Their power
comes **only** from exercise: ladder levels, a **conditioning** meter that drains when the
user stops, and **equipment** that drops on Hard days. When conditioning drains, the hero is
pushed back to easier zones. Equipment, cleared bosses and history are never lost.

Single user. All data on-device. No accounts, no backend, no network at all, no LLM.

## 2. Workspace and project structure

Nx monorepo, Angular with Ionic standalone components, Capacitor for native builds. Same
stack and conventions as Meal Planner.

```
apps/fit-for-the-realm/             Ionic Angular app + Capacitor config (android/), the
                                Capacitor adapters (SQLite, notifications), pages, and
                                components under src/app/components/ (incl. the hero canvas)
libs/fit-for-the-realm/content/     Pure TS data: tracks, ladders, cues, zones, item names,
                                village buildings. No logic.
libs/fit-for-the-realm/domain/      Pure TS, no Angular imports: offers, scaling rules, rewards,
                                power, the idle simulation, weeks, unlocks, rotation
libs/fit-for-the-realm/data/        Pure TS: schema, migrations, repositories, written against
                                the shared SqlDb port
libs/shared/sqlite/             Pure TS: the SqlDb / SqlExecutor / Clock port and the
                                migration runner, extracted from Meal Planner (Phase 0);
                                its `./testing` entry is the better-sqlite3 SqlDb for tests
libs/shared/sqlite-capacitor/   The SqlDb adapter over @capacitor-community/sqlite,
                                moved from apps/meal-planner (Phase 0)
```

**Phase 0 extracted the storage port.** Meal Planner's `libs/meal-planner/data/src/lib/sql.ts`
(the `SqlDb`, `SqlExecutor`, `Clock` port and `bool`) and its migration runner (now
`runMigrations`) moved to `libs/shared/sqlite`, with the `better-sqlite3` test `SqlDb` as
its `@metrum/shared-sqlite/testing` entry. Meal Planner was repointed at it with its tests
green. The Capacitor adapter had no Meal-Planner-specific code, so it moved too, to its own
lib `libs/shared/sqlite-capacitor` so that `libs/shared/sqlite` stays driver-free. The
app-side opener (`src/app/data/database.ts`: jeep-sqlite setup, connection, migrate) is
copied per app, since it names the database and the app's migrations (`DECISIONS.md`).

Key dependencies:

| Purpose | Package |
|---|---|
| UI framework | `@angular/*`, `@ionic/angular` (standalone) |
| Native bridge | `@capacitor/core`, `@capacitor/cli`, `@capacitor/android`, `@capacitor/app` (Back button; `resume` events run the simulation, §7.3) |
| Storage | `@capacitor-community/sqlite` (+ `jeep-sqlite` for the web build) |
| Daily reminder | `@capacitor/local-notifications` |
| Export data (§11) | `@capacitor/filesystem` + `@capacitor/share` |
| Unit tests | Vitest via Nx defaults (`better-sqlite3` for the `data` lib's port) |

Rules:
- `content` and `domain` must have **zero** Angular/Ionic/Capacitor imports. Time, randomness
  and storage are injected.
- Timestamps: ISO 8601 UTC strings. **Days** are the device's local calendar date as
  `YYYY-MM-DD`; a week runs Monday to Sunday by local date. IDs: UUID v4 generated on device.
- Integers wherever the spec gives integer units (positions, conditioning, gold, tokens), so
  the simulation is exact and the golden tests are byte-exact.

## 3. Content (normative v1 data, in `libs/fit-for-the-realm/content`)

### 3.1 Tracks

| id | Name | Unit | Stat | Gear slot | Unlocks |
|---|---|---|---|---|---|
| `walk` | Walking | minutes of brisk walking | Stamina | Boots | from the start |
| `push` | Push | total reps, any number of sets | Strength | Weapon | from the start |
| `legs` | Legs | total reps, any number of sets | Endurance | Armor | from the start |
| `mobility` | Mobility | minutes of the stretch routine | Agility | Trinket | after 2 played weeks (§9.3) |
| `core` | Core | reps or seconds, as the rung says | Guard | Shield | after 4 played weeks (§9.3) |

**Rotation order** (§5.2): `walk, push, legs, mobility, core`.

Every track and every rung carries `requires: EquipmentId[]`. **In v1 every value is `[]`**
(bodyweight only). The field exists so the equipment setting (§16) is a feature to add, not a
migration.

### 3.2 Ladders

A ladder is an ordered list of rungs; a rung is `{ variant, amount, unit, perSide }`. Index
from 0.

| Track | Rungs, in order |
|---|---|
| `walk` | 5, 8, 10, 12, 15, 18, 20, 25, 30, 35, 40, 45, 50, 60 min (14 rungs) |
| `push` | wall push-up 5, 8, 12, 15 · incline push-up 5, 8, 12 · knee push-up 5, 8, 12 · push-up 3, 5, 8, 10, 12, 15 (16 rungs) |
| `legs` | sit-to-stand 5, 8, 12, 15 · squat 8, 12, 15, 20, 25 · split squat 5, 8, 10, 12 per side (13 rungs) |
| `mobility` | 3, 5, 7, 10, 12, 15, 20 min (7 rungs) |
| `core` | dead bug 5, 8, 10 per side · plank 15, 20, 30, 40, 50, 60 s · side plank 20, 30, 45 s per side (12 rungs) |

Each variant has a **one-line how-to cue** (e.g. wall push-up: "Hands on the wall at
shoulder height, body straight, chest to the wall and back"), authored in Phase 1. Mobility
has a fixed six-stretch routine (cat-cow, hip flexor stretch, hamstring stretch, thoracic
rotation, calf stretch, child's pose), shown as text with a cue each. The routine is the
same at every rung; only the minutes change. Placement (§5.3) shows each exercise's cue where
it first appears, so a name nobody has met yet ("dead bugs") is explained before it is chosen.

### 3.3 Zones

| k | Zone | Length (milli-leagues) | Hold at power ≥ D | Boss | Boss power B | Gold/hour |
|---|---|---|---|---|---|---|
| 1 | Hearthfield | 10000 | 0 | Old Boar of the Barley | 55 | 2 |
| 2 | Brackenwood | 12000 | 50 | The Bracken Wolf | 100 | 4 |
| 3 | Greystone Hills | 14000 | 90 | Hill Troll | 155 | 6 |
| 4 | Fenmire Marsh | 16000 | 140 | The Bog Hag | 220 | 8 |
| 5 | The Sunken Road | 18000 | 200 | Bandit Captain | 310 | 10 |
| 6 | Ruins of Calder | 20000 | 280 | The Hollow Knight-Captain | 420 | 12 |
| 7 | Ironpeak Pass | 22000 | 380 | Stone Giant | 550 | 14 |
| 8 | The Frostspine | 24000 | 500 | Frost Wyrm | 715 | 16 |
| 9 | Ashen Reach | 26000 | 650 | The Ash Witch | 880 | 18 |
| 10 | The Dragon's Lair | 30000 | 800 | The Dragon | 1000 | 20 |

**The road is shown as floors.** Each zone is ten floors and its boss holds the tenth, so the
road runs from floor 1 to the Dragon on floor 100. A hero at `position` in zone `k` is on
floor `(k − 1) × 10 + min(9, ⌊10 × position / length⌋) + 1`. Floors are presentation only:
the simulation (§7) and its tests still work in zones and milli-leagues. (Chosen at the
Phase 2 follow-up playtest.)

Each boss also **demands stats** (§7.7), by track: Hearthfield legs; Brackenwood walk; Greystone
Hills push; Fenmire Marsh mobility; the Sunken Road core; Ruins of Calder push and core; Ironpeak
Pass legs and push; the Frostspine walk and mobility; Ashen Reach mobility and core; the Dragon's
Lair walk, push and legs. They are authored in `content` with the zone (`Zone.demands`).

Each zone also has **two lesser foes**, which the hero fights along the road (§12), and each boss
**two sets of three tells** for its duel (§7.6): one line each for a heavy blow, a quick one and
an opening; and its own way of fighting. All are authored in `content`; the foes are presentation only.

### 3.4 Item names

The name depends on the slot and on the track level `L` at the time of the drop:

| Slot | L 1–3 | L 4–6 | L 7–9 | L 10+ |
|---|---|---|---|---|
| Boots | Worn Boots | Leather Boots | Ranger's Boots | Windstride Boots |
| Weapon | Wooden Sword | Iron Sword | Steel Longsword | Dragonbane Blade |
| Armor | Padded Vest | Leather Jerkin | Mail Shirt | Plate Hauberk |
| Trinket | Copper Charm | Silver Amulet | Moonstone Amulet | Phoenix Feather |
| Shield | Plank Shield | Round Shield | Kite Shield | Tower Shield |

Rarity prefix: common → none, rare → "Fine ", epic → "Heroic ".

### 3.5 Village buildings (Phase 6)

Gold raises six buildings, in any order, each through three levels. A level's effect replaces the
one below it. Every effect acts on exercise, on what exercise has earned, or inside a duel; none
adds power by itself (§14.4). (Round 10 chose "a village that does something"; until then buildings
were cosmetic.)

| Building | Gold for level 1 / 2 / 3 | Effect at level n |
|---|---|---|
| Well | 50 / 200 / 750 | the drain starts n days later (§7.2) |
| Bakery | 120 / 480 / 1800 | +10n% conditioning from each session (§8.1) |
| Smithy | 250 / 1000 / 3750 | each temper costs n tokens less, never under 1 (§8.3); opens the forge (§8.5) |
| Chapel | 400 / 1600 / 6000 | n more hearts in duels (§7.6) |
| Tavern | 600 / 2400 / 9000 | each finished quest pays n more effort tokens (§7.8) |
| Watchtower | 900 / 3600 / 13500 | 1: names the stats the next three bosses will demand; 2: and shows the next boss's calm tells, or how it fights if it gives none; 3: and its raging tells, and it feints half as often |

Each is raised from the Village side of the Hero tab (§11), and adds a sprite that grows with its
level and a two-sentence story card (the text is in `content`). Building runs the simulation up
to now first, so the gold walked in so far counts and the hours before keep the effects they had.

**Festival:** when boss `k` falls (§7.6) the village gives `10 × k × (its buildings' levels, summed)`
gold, and its picture is hung with bunting for 24 hours.

### 3.6 Relics

Each boss leaves a relic the first time it falls. The hero owns every relic up to
`bosses_cleared` and wears **one**, changed at will from the Hero tab; the first is put on by itself.

| k | Relic | While worn |
|---|---|---|
| 1 | Boar's Tusk | +1 heart in duels |
| 2 | Wolf Pelt | the drain starts a day later |
| 3 | Troll Knuckle | +1 damage for a strike at an opening |
| 4 | Hag's Ladle | +10% conditioning from each session |
| 5 | Captain's Purse | 40 gold for each session logged |
| 6 | Hollow Helm | one more blow turned aside in each duel |
| 7 | Giant's Heartstone | +2 hearts in duels |
| 8 | Wyrm's Tear | +600 ms to answer in duels |
| 9 | Witch's Ember | the duel move (§7.6) starts one more round charged |
| 10 | Dragon Scale | +1 effort token from each session |

A relic's effect adds to the village's. Changing it runs the simulation up to now first.

### 3.7 The road's places and meetings

Added after the round 11 playtest ("there's no reason to look at the road"). Each zone has **three
landmarks**, at 20%, 50% and 80% of its length, one for each mini-game:

| k | At 20% | At 50% | At 80% |
|---|---|---|---|
| 1 | The Barley Butts: archery | Nan Tolley’s Stillroom: brewing | The Threshing Floor: sparring |
| 2 | Woodcutters’ Clearing: sparring | The Fallen Oak: archery | The Charcoal Burners’ Hut: brewing |
| 3 | The High Fold: brewing | The Old Quarry: archery | The Ring of Stones: sparring |
| 4 | The Heron Hide: archery | The Eel-Catchers’ Raft: sparring | The Lantern House: brewing |
| 5 | The Toll House: sparring | The Roadside Shrine: brewing | The Broken Viaduct: archery |
| 6 | The Herb Cloister: brewing | The Old Drill Yard: sparring | The Archers’ Gallery: archery |
| 7 | The Miners’ Rest: sparring | Eagle Ledge: archery | The Hot Spring: brewing |
| 8 | The Snowline Hut: brewing | The Ice Shelf: archery | The Bear Dancers’ Camp: sparring |
| 9 | Glasswind Terrace: archery | The Last Well: brewing | The Cinder Ring: sparring |
| 10 | The Bone Field: sparring | The Scale-Strewn Ledge: archery | The Everburning Brazier: brewing |

Archery prepares a **wound**, brewing a **draught** and sparring a **charge** for that zone's boss (§7.8).

Between them the hero has **meetings**, 30 in all: a title, a line or two of story, and **two quests**,
of which the player can take one. A quest asks for exercise: a number of tasks (1 to 3), sometimes on a
named track, sometimes Hard, or, in eight of them, one task and **a deed** with it, something small out in the world ("pass a
library on the way", "do it with somebody else"; round 13 asked for "something more than just certain workouts").
It pays one thing: **effort tokens** (3 for one Hard task on a named track, 4
for two tasks on a named track, two Hard ones or a deed, 6 for three Hard ones), `80 × zone` **gold**, a **ward**
for the next boss, **a lesson** for a duel move (§7.6), or **a piece of gear** (§8.2; the last two since round 13 found
"I always take the tokens"). The two always differ in what they ask and in what they pay, and one of them is never a
ward. Four meetings follow from an earlier quest: the lamb carried home comes back with its shepherd. The
texts are in `content`. (Until round 12 a meeting's choices gave things for nothing, a day of walking
among them.)

## 4. Database schema (SQLite DDL — normative)

```sql
CREATE TABLE settings (                      -- exactly one row, id = 1
  id               INTEGER PRIMARY KEY CHECK (id = 1),
  hero_name        TEXT NOT NULL,
  notify_time      TEXT NOT NULL DEFAULT '08:00',   -- local HH:MM
  weekly_goal      INTEGER NOT NULL DEFAULT 3 CHECK (weekly_goal BETWEEN 1 AND 7),
  goal_exceed_run  INTEGER NOT NULL DEFAULT 0,      -- consecutive weeks with active_days > goal
  weeks_closed_through TEXT,                       -- newest closed week (§9.1); null before the first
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
  sim_at           TEXT NOT NULL,                   -- UTC; the simulation has run up to here
  demands_for      INTEGER NOT NULL DEFAULT 0,      -- the boss whose demands are set (§7.7); migration 3
  worn_relic       INTEGER,                         -- the boss k whose relic is worn (§3.6); migration 4
  banked_hours     INTEGER NOT NULL DEFAULT 0,      -- unused since migration 6
  duel_move        TEXT NOT NULL DEFAULT 'great',   -- the move taken into duels (§7.6); migration 7
  lessons          INTEGER NOT NULL DEFAULT 0       -- earned and not spent yet (§7.6); migration 7
);

CREATE TABLE duel_moves (                    -- §7.6; migration 7. No row: not learned, but the great blow at rank 1
  move_id  TEXT PRIMARY KEY,
  rank     INTEGER NOT NULL CHECK (rank BETWEEN 1 AND 3)
);

CREATE TABLE boss_demands (                  -- §7.7; migration 3
  zone      INTEGER NOT NULL,                       -- the boss's zone k
  track_id  TEXT NOT NULL,
  target    INTEGER NOT NULL,                       -- the level the boss demands
  PRIMARY KEY (zone, track_id)
);

CREATE TABLE items (                         -- removed only by the player (§8.4)
  id          TEXT PRIMARY KEY,
  slot        TEXT NOT NULL CHECK (slot IN ('boots','weapon','armor','trinket','shield')),
  name        TEXT NOT NULL,
  rarity      TEXT NOT NULL CHECK (rarity IN ('common','rare','epic')),
  power       INTEGER NOT NULL,
  tempers     INTEGER NOT NULL DEFAULT 0 CHECK (tempers BETWEEN 0 AND 5),
  tokens_spent INTEGER NOT NULL DEFAULT 0,           -- on its tempers (§8.3); given back by §8.4
  source      TEXT NOT NULL CHECK (source IN ('hard','promotion','chest','quest')),
  session_id  TEXT NOT NULL REFERENCES sessions(id),
  equipped    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL
);

CREATE TABLE journal (
  id       TEXT PRIMARY KEY,
  at       TEXT NOT NULL,                           -- simulated time of the event
  kind     TEXT NOT NULL CHECK (kind IN ('zone_entered','boss_cleared','boss_blocked',
             'retreat','gold','promotion','ease_off','comeback','item','unlock','chest','forge',
             'road_stop')),
  payload  TEXT NOT NULL,                           -- JSON
  seen     INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE weeks (
  week_start      TEXT PRIMARY KEY,                 -- local Monday, YYYY-MM-DD
  goal            INTEGER NOT NULL,                 -- the goal in force that week
  active_days     INTEGER NOT NULL DEFAULT 0,
  tier_points     INTEGER NOT NULL DEFAULT 0,       -- easy 1, medium 2, hard 3
  chest_opened_at TEXT,
  forged_at       TEXT                              -- the week's forge was used (§8.5)
);

CREATE TABLE village (                       -- Phase 6
  building_id  TEXT PRIMARY KEY,
  built_at     TEXT NOT NULL,
  level        INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 3)   -- §3.5
);

CREATE TABLE road_stops (                    -- §7.8; migration 5
  id           TEXT PRIMARY KEY,                    -- the session's that opened it
  opened_at    TEXT NOT NULL,
  zone         INTEGER NOT NULL,                    -- the hero's zone then
  kind         TEXT NOT NULL CHECK (kind IN ('landmark','meeting')),
  ref          TEXT NOT NULL,                       -- '<zone>-<index>' or a meeting's id
  choice       INTEGER,                             -- the quest taken, 0 or 1; null if none was
  grade        INTEGER CHECK (grade IN (1, 2)),     -- a landmark's
  answered_at  TEXT,                                -- null while it waits
  progress     INTEGER NOT NULL DEFAULT 0,          -- tasks logged toward the quest; migration 6
  done_at      TEXT                                 -- when the quest was finished; migration 6
);

CREATE TABLE preparations (                  -- §7.8; migration 5
  zone    INTEGER NOT NULL,                         -- the boss's k
  kind    TEXT NOT NULL CHECK (kind IN ('wound','draught','charge','ward')),
  amount  INTEGER NOT NULL,
  PRIMARY KEY (zone, kind)
);
```

Sessions, level changes, items, journal entries and weeks are history: **nothing deletes
them** except the player's own Settings → Reset progress or Delete all data (§11), and, for an
item, letting it go (§8.4). There is no soft delete because v1 has no undo.

## 5. The daily task

### 5.1 Offers (exact)

For a placed track with level `L` and ladder `R`:
`easy = R[L-1]`, `medium = R[L]`, `hard = R[L+1]`.
`L` is always clamped to `[1, R.length - 2]`, so all three rungs exist.

Offers are computed, never stored. A session stores the rung it used (`rung_index`) and the
level at the time (`level_at_session`).

### 5.2 Which track is offered

- **Available tracks** are those that are unlocked, placed and whose `requires` is a subset of
  `equipment_owned` (always true in v1), taken in rotation order (§3.1).
- Today's track is `settings.next_track_id`.
- **Completing the track that was due** sets `next_track_id` to the next available track in
  rotation order, wrapping around. Completing a swapped track (below) leaves it unchanged.
- **Swap:** the Today screen has "Do something else today", which lists the other available
  tracks. Swapping only changes today's offer.
- A newly unlocked track takes its place in the order once it is placed; the rotation simply
  reaches it.

### 5.3 Placement

The first time a track becomes available (onboarding for walk/push/legs; an unlock for the
others), the user answers: **"Which of these could you do today without straining?"**, a list
of every rung plus "None of these yet". The chosen index `i` gives `L = clamp(i, 1, len-2)`;
"None" gives `L = 1`. Write `track_state.level`, `placed_at`, and a `level_changes` row with
reason `placement`. Settings can redo placement for a track (with a confirm dialog); that
writes another `placement` row and clears `comeback_pending`.

### 5.4 Logging (exact)

1. The Today screen shows three cards (Easy / Medium / Hard) with the rung text. Tapping a
   card selects it and shows its cue; the choice can change until it's logged.
2. Under the cards, **Done** logs the selected card with feel `right`. Beside it, once a card
   is selected, *Too easy* and *Too much* log it with feel `easy` or `much` instead, under a
   one-line note on what they do (too easy levels up sooner; too much slows that, or eases
   off). The session is recorded with `local_date` today (or yesterday, §5.5) and `done_at`
   now.
3. Nothing is written until one of them is tapped. (The Phase 2 playtest found a "How did
   that feel?" sheet after "I did it" annoying; three feel buttons as the logging tap were
   "still a bit much", with the feel's purpose unclear. So *About right* became the default.)
4. In one transaction: run the simulation up to now (§7.3), insert the session, apply the
   rewards (§8), apply the scaling rules (§6), update the week (§9.1), advance the rotation
   (§5.2), and write journal entries.
5. Show the reward screen (§11).

**One session per local day**: the unique index enforces it. Once today is logged, Today shows
the logged session and tomorrow's track.

### 5.5 Logging yesterday

If yesterday has no session, Today offers **"Log yesterday"**, using the same flow with
`local_date` = yesterday. The offer uses the current levels and today's rotation head. Effects
apply at `done_at` = now, and count in full: conditioning, tokens, training, drops, the week and quests. But
it **opens no stop on the road** (§7.8). Nothing earlier than yesterday can be logged.

## 6. Scaling rules (exact)

### 6.1 The window

For a track at level `L`, the **window** is that track's sessions with
`level_at_session = L` that were logged **after the track's most recent `level_changes`
row**, most recent first, at most 6. A level change empties the window.

### 6.2 After each session, on that session's track

Evaluate in this order, and stop at the first that fires:

| # | Rule | Fires when | Effect |
|---|---|---|---|
| 1 | Fast-track | The 3 most recent sessions in the window are all `hard` with feel `easy` | `L+1`, reason `fast_track` |
| 2 | Promote | The window has ≥ 4 `hard` sessions, and at most 1 of them has feel `much` | `L+1`, reason `promote` |
| 3 | Comeback return | `comeback_pending = 1`, and this session is `medium` or `hard` with feel `easy` or `right` | `L+1`, reason `comeback_return` |
| 4 | Ease off | The window has ≥ 4 `easy` sessions, or ≥ 2 `medium` sessions with feel `much` | `L-1`, reason `ease_off` |

Clamping (§5.1) applies after every rule. **A rule whose clamped result equals the current
level writes nothing**: no `level_changes` row, so the window doesn't reset. Any level change
clears `comeback_pending` on that track.

A promotion (rules 1–3) also triggers the promotion item drop (§8.2) and a celebration on the
reward screen ("Your old Hard is now your Medium"). An ease-off is shown in neutral copy
("Recalibrated push to fit where you are"), never as a failure.

### 6.3 Floor and ceiling

The floor is rung 1 (so `easy` is rung 0). The ceiling is `len - 2`. At the ceiling, Hard
sessions still earn their rewards and drops; a promotion simply has no effect.

### 6.4 Comeback

When the app opens or resumes: if a session exists and the newest session's `local_date` is
**≥ 10 days** before today, and no `comeback` row has been written since that session, then
every placed track gets `L-1` (clamped) with reason `comeback` and `comeback_pending = 1`.
Write one `comeback` journal entry ("Welcome back. Your tasks are a little lighter for now.").
This happens at most once per gap. It never touches conditioning, gear or zones; drain has
already handled those (§7.2).

## 7. The hero and the idle simulation

### 7.1 Power (exact)

```
training   = min(8, Σ over the track's window, however long, of 2 for Hard, 1 for Medium or Easy)
base       = Σ over placed tracks of (10 × L + training)
G          = Σ over equipped items of (power + tempers)
c          = hero.conditioning              (integer 0..3360)
power      = Math.round( base × (100 + G) × (3360 + c) / 672000 )
```

This is `base × (1 + G/100) × (0.5 + 0.5 × c/3360)`, written so the product is an integer
before the single division. At zero conditioning the hero has half power; at full, full power.
Gear multiplies base, so gear alone can't carry the hero.

**Training** (after the round 12 playtest: "I logged a lot of days and gained no power") counts a track's
sessions at its level since its last level change, §6.1's window without the limit of 6, so any task moves
power and not only a promotion. It isn't stored. A level change starts it again, and it stops at 8, short of
the 10 a level is worth, so a promotion is always a step up.

### 7.2 Conditioning

- **Gain** per session: easy +112, medium +224, hard +336 (that is 1, 2 and 3 thirtieths of
  the maximum). Cap at 3360. Starting value 1120.
  The Bakery and the Hag's Ladle add their percentage, rounded (§3.5–3.6).
- **Drain:** no drain until 72 hours after `last_session_at`, and 24 more for each day the Well and
  the Wolf Pelt give. After that, −10 per simulated
  hour (empty after 336 hours, about two weeks), floor 0. Before the first session there is no
  drain.
- The hero sheet shows conditioning as a bar and its state: "Fresh — drain starts in N days"
  during the grace period, "Fading" while draining, or "Empty".

### 7.3 When the simulation runs

`advance(state, until)` runs in **whole simulated hours** from `hero.sim_at`. It steps
`floor((until − sim_at) / 1 h)` times, and `sim_at` moves forward by exactly that many hours,
so the remainder carries over to the next run. It is a pure function in `domain` and runs:
on app start, on `resume`, when the Hero tab opens, and at the start of logging a session
(§5.4). There is no cap on how many steps it runs.

### 7.4 One step (exact order)

For a step covering simulated hour `[t, t + 1 h)`:

1. **Drain:** if `last_session_at` is set and `t ≥ last_session_at + 72 h` (plus §7.2's extra days),
   `c = max(0, c − 10)`.
2. **Power:** compute `power` (§7.1) with the current `c`.
3. **Retreat:** if `power < D[zone]`, set `zone` to the highest `j < zone` with
   `D[j] ≤ power` (zone 1 always qualifies, since D₁ = 0), set `position = 0`, clear
   `boss_blocked_k`, and write a `retreat` journal entry. Skip steps 4–5 for this hour.
4. **Travel:** if not camped at a boss, then
   `speed = 20 × (5 + L_walk)` milli-leagues per hour, ×4 if `zone ≤ bosses_cleared` (a
   cleared zone). `position += speed`.
5. **End of zone:** if `position ≥ length[zone]`:
   - If `zone ≤ bosses_cleared`: when `zone < 10` and `power ≥ D[zone+1]`, move to
     `zone + 1`, `position = 0`. Otherwise stay, with `position = length[zone]`.
   - Else (the boss is unbeaten): camp, whatever the power: `position = length[zone]`, and if
     `boss_blocked_k ≠ zone`, set it and write one `boss_blocked` entry. A boss never falls in
     the simulation; the player beats it (§7.6).
   - Entering a zone above `frontier_zone` sets `frontier_zone` and writes `zone_entered`.
6. **Gold:** `gold += goldPerHour[zone]`, every step, including while camped and after a
   retreat.

After the Dragon (k = 10) is beaten, the hero stays in zone 10, the hero sheet gives them the title **"Legend of the Realm"**, and gold
keeps accruing.

Gold earned in one `advance` call is written as a single `gold` journal entry for the total.

### 7.5 Boss requirement hint

While camped at boss `k` with `power < B[k]`, the Hero tab shows the boss name, `B[k]`, the current power, and:

- "At full conditioning: P", the power at `c = 3360`.
- "About N promotions away", where `N = ceil((B × 672000 / ((100 + G) × (3360 + c)) − Σ 10 × L) / 10)`
  at current gear and conditioning, floor 1. Training is left out of it, since a promotion spends it.

### 7.6 The duel (exact)

**The player fights every boss** (decided at the round 5 playtest: "gives you a sense of
importance, and really feel the progress"). Round 6 found it too easy and too slow ("once you
figure it out it is pretty simple"), so a heavy blow that lands costs two hearts, the time is
shorter, and a raging boss feints. Camped at boss `k` with `power ≥ B[k]` and every demand met
(§7.7), the hero is **ready**, and the duel opens from Today, the reward screen or the Hero tab. Exercise decides
whether it opens and how forgiving it is; reading the boss decides it.

**Bosses fight differently** (round 12: "the current duels are all basically the same"; round 13 picked "a few
different kinds of fight", with tricks of their own). A round is one of three kinds:

- **Signs:** the boss shows a tell for one of three **intents**, and the player answers before the time runs out,
  by the table below.
- **Run:** it shows three blows, four while raging, one at a time and named, then the player answers them in order
  from memory. Each right answer deals 1 and the first wrong one costs a heart and ends the run. A clean run adds what
  the weapon adds.
- **Far:** it is out of reach. A weak spot goes to and fro, and the player looses as it crosses a mark. Within 7% of the
  way across is clean: 2 damage and what the weapon adds. Within 16% is a graze: 1. Anything else, or no shot,
  costs a heart.

| k | Boss | Health | Rounds | Trick |
|---|---|---|---|---|
| 1 | Old Boar | 14 | signs | none |
| 2 | Bracken Wolf | 16 | signs | strikes twice |
| 3 | Hill Troll | 21 | signs | heals |
| 4 | Bog Hag | 24 | far | fog |
| 5 | Bandit Captain | 30 | signs | steals |
| 6 | Hollow Knight-Captain | 26 | run | none |
| 7 | Stone Giant | 32 | far | none |
| 8 | Frost Wyrm | 40 | signs | fog |
| 9 | Ash Witch | 32 | run | steals |
| 10 | The Dragon | 42 | far, then signs, then run, a third of its health each | strikes twice |

- **Strikes twice:** a blow is followed by another, with 70% of the time to answer it.
- **Heals:** an opening not struck gives it 3 health back.
- **Fog:** part of a sign is hidden, the other part later in the round; at a far boss, the middle of the weak spot's path.
- **Steals:** a blow that lands empties the charge.

Before the duel the screen says in a line what is known of the boss, and how its rounds go.

Damage to the boss / hearts lost when a sign is answered:

| Intent | Strike | Guard | Dodge | No answer |
|---|---|---|---|---|
| Heavy blow | 1 / 2 | 0 / 2 | **1 / 0** | 0 / 2 |
| Quick one | 1 / 1 | **1 / 0** | 0 / 1 | 0 / 1 |
| Opening | **2 / 0** | 0 / 0 | 0 / 0 | 0 / 0 |

- The bold answer is the right one. Three rounds done right charge the hero's **move**, which then works in a round of any
  kind, before its first answer, and costs no hearts. It uses up the charge and does not add to the next.
- **Duel moves.** One is taken into each duel, chosen on its first screen or on the Hero tab. Each has three ranks:

| Move | Rank 1 | Rank 2 | Rank 3 |
|---|---|---|---|
| Great blow | 4 damage | 5 | 6 |
| Second wind | 2 damage, 1 heart back | 3 and 1 | 3 and 2 |
| Clear eye | 1 damage, and the next 2 rounds are seen through | 2 | 3 |

- **Seen through:** signs are named and never feinted or fogged, a run stays in view, and a weak spot is twice as big. A round
  seen through charges nothing.
- **Lessons** teach them: a lesson learns a move or raises one a rank, chosen by the player. The hero starts with the
  great blow at rank 1. A lesson comes from a fine showing at sparring (§7.8) or from a quest (§3.7), is spent then or later
  from the Hero tab, and what it taught never fades. Once every rank is known or spoken for, none is given.
- **Hearts:** `3 + min(3, floor(10 × (power − B) / B))`, +1 with armor equipped, plus the Chapel's,
  the worn relic's and a draught's (§7.8).
- **Raging:** at half health or less the boss uses its second set of tells, and is quicker.
- **Time to answer** a sign, or each blow of a run: `3500 − 150 × (k − 1)` ms, ×0.8 while raging, ×1.5 for a far
  round, rounded, then +750 with
  boots equipped. Each blow of a run is shown for `1000 − 40k` ms, ×0.85 while raging, and the weak spot crosses in `1500 − 40k` ms, ×0.8
  while raging. The clock stops while the app is in the background, and **with reduced motion
  there is no clock**: a run stays until the player has it, and the weak spot moves in steps.
- **Gear,** by equipped slot: boots, the extra time; weapon, +1 damage for a strike at an
  opening, a clean run or a clean shot; armor, the extra heart; trinket, the move starts one round charged; shield, the
  first blow that would cost hearts costs none. A worn relic adds to these (§3.6), and so does what the
  hero prepared on the road (§7.8).
- **Intents** are drawn evenly at random, except: never the same one three times running, and
  after three rounds without an opening the next is one.
- **Feints:** a raging boss feints a sign with chance `(15 + 3k) / 100` a round (18% for the first boss,
  45% for the Dragon): it shows the tell of another intent, drawn evenly, for the first 40% of the
  time, then the real tell, marked "A feint!". A Watchtower at level 3 halves the chance. The round is played on the real intent. Without a
  clock the switch comes after 1.5 s. A calm boss never feints, nor does a second blow.
- The player can leave a duel at any round.
- The duel ends when the boss has no health (won, even if the same round takes the last heart) or
  the hero has no hearts (lost).

**Winning** runs the simulation up to now, then `bosses_cleared = k`, clears `boss_blocked_k`,
writes `boss_cleared` (already seen), and when `k < 10` moves to `zone + 1` at `position = 0` with
`frontier_zone` and `zone_entered` as in §7.4. The first win also gives the boss's relic (§3.6) and
the festival's gold (§3.5), both named in the `boss_cleared` entry, and nothing else. **Losing or leaving costs nothing**, and the player can fight again at once. A beaten
boss can be fought again from the Hero tab at `max(power, B)`, for nothing. No duel is stored.

### 7.7 What a boss demands

Added after the round 9 playtest, which restated §14.4 and asked first for **stats that matter**
and **choosing today's training**. Power alone let any exercise carry the hero; now each boss
also demands one to three stats (§3.3), each as a level on its track.

- **Targets are relative and set once.** When the hero first reaches zone `k` (`frontier_zone ≥ k`)
  with `bosses_cleared = k − 1`, each demanded track that is placed gets `target = min(L + 1,
  ceiling)`, `L` its level then; a demanded track not yet placed is left out. The targets are
  stored in `boss_demands` and `hero.demands_for = k`, and never move after. This runs at the end
  of first run, reset progress, each simulation catch-up and each boss win, so an existing save
  gets its current boss's demands at its next catch-up. Relative targets keep placement fair: a
  strong placement isn't let off, a weak one isn't walled.
- **Calibration.** A steady player (Hard, five days a week, the rotation) keeps walk, push and legs
  within a level of each other and reaches each boss with every demand met or a few days short; one
  focused on a single track is about four Hard days short of each other demand.
- **Met** when the track's level is at least the target (a level eased off below it unmeets it).
  The hero is ready (§7.6) only with power and every demand met; winning with one unmet is refused
  ("Boss N still demands Endurance 3").
- **Shown** wherever the next boss is (Today, the Hero tab): one row per demand, "Endurance · Legs
  level", the level against the target, ✓ when met, else "About N Hard Legs days to get there" (the
  promotion outlook for its next level, §11). The goal line adds "It demands more Endurance."
- **Training for it** (choosing today's training): while today's task is still open and a demand is
  unmet on another available track, Today offers **"Train Legs today for Endurance"**, which is
  §5.2's swap to that track (today only; the rotation stays where it was). A task on a track with
  an unmet demand says "<Boss> demands this. Hard counts most."
- Stats decide whether the duel opens, not how it plays.

### 7.8 Stops on the road

Round 11 asked for "things to do that contribute to the fight, helping you get further faster". Round 12
found a stop at every session too busy and too generous ("being able to advance an extra day at every event
would make things way too fast"), and chose **quests**. A stop opens only when **a session is logged for
today**, never with the passing of time, so everything a stop gives has exercise behind it (§14.4). Its id is
the session's, which also seeds the meeting drawn.

- **Which stop:** the first landmark of the next boss's zone that the hero has reached and not been
  given yet, one a session. Else **a meeting**, but only if no meeting is waiting, the hero carries no
  quest, and at least 60 hours have passed since the last meeting opened: about two a week. Otherwise the
  session opens nothing. Meetings go on after the Dragon.
- **Meetings** are drawn evenly from those not among the last 8 that name only tracks the player has. One
  that follows from an earlier quest can come only after that quest is done, once, and is three times as
  likely as another.
- **Waiting:** a stop waits on Today, oldest first, until it is answered; none expires. When a boss falls, a
  landmark of its zone still waiting goes.
- **Quests** are taken from a meeting, or both are turned down. The hero carries one at a time (two until
  round 13, which found Today "still too busy"). A ward can't be
  taken while one is held or on its way, nor once no boss is left. Each session, yesterday's too, counts
  toward a quest it fits. **A deed** is the player's word: when the task could be the one, a box to tick beside Done asks
  whether they did it ("did you pass a library on the way?"), and only then does the task count. Nothing checks it (§14.3). The one that completes a quest pays it: the gift, gold by the zone it was
  offered in, and the Tavern's tokens (§3.5), with a `road_stop` journal entry, already seen. (A ward still on
  its way when the Dragon falls, or a lesson with nothing left to learn, pays 4 tokens.) A quest **never expires**, and nothing says one is late. The
  player can let one go, which frees its place.
- **A landmark** offers its mini-game, one try, or can be walked past for nothing. A **fine showing** is 22 of
  30 at archery, the recipe matched in the brewer's own number of herbs, or seven in a row at sparring, which also teaches **a lesson** (§7.6). A
  **fair** one is 12 at archery, the recipe matched, or five at sparring. Anything less prepares nothing.
- **Sparring** shows a new sequence every round, from three drills up, one longer each time and never the same drill three times running.
  (Until round 13 each round was the last one with a drill added, which "doesn't seem random".) From five on it feints.

What the hero prepares is for the next boss only: one of each kind, kept however many tries the duel
takes, and gone once that boss falls. Rematches and practice duels don't use it.

| Preparation | From | Fair | Fine |
|---|---|---|---|
| Wound | archery | the boss starts 1 health down | 2 down |
| Draught | brewing | +1 heart | +1 heart and +400 ms to answer |
| Charge | sparring | the move starts 1 round charged | 2 charged, and a lesson |
| Ward | a quest | one blow turned aside | |

With all four at their best, always guessing still loses most duels (T17).

## 8. Rewards (exact)

### 8.1 Per session

| Tier | Conditioning | Effort tokens | Tier points (week) | Item |
|---|---|---|---|---|
| Easy | +112 | +1 | 1 | — |
| Medium | +224 | +2 | 2 | — |
| Hard | +336 | +3 | 3 | one drop (§8.2) |

Also set `last_session_at = done_at`. The Bakery and the worn relic add to these
(§3.5–3.6); the reward screen shows the sums, and the gold when there is any. The session also trains
its track (§7.1), counts toward quests, and may open a stop on the road (§7.8).

### 8.2 Item drops

Randomness comes from an injected `rng(): number` in `[0, 1)`. The app seeds it from the
session id, so the same session always yields the same drop. Tests inject the values directly.

- **Hard drop**, for the session track's slot, with `L` = the level *at the session*:
  `r = rng()`; rarity common if `r < 0.70`, rare if `r < 0.95`, else epic.
  `power = Math.round((2 + L) × m)`, with m = 1.0 / 1.25 / 1.5 by rarity.
- **Promotion drop** (rules 1–3 in §6.2), for that track's slot, with `L` = the **new** level:
  roll rarity as above, but at least rare. `power = max(Math.round((2 + L) × m), e + 1)`,
  where `e` is the equipped item's `power + tempers` in that slot (0 if empty).
  This is the guaranteed upgrade.
- A Hard session that also promotes yields **both** drops: Hard drop first, then promotion,
  from the same seeded `rng` in that order. The promotion drop's `e` is read after the Hard
  drop's auto-equip, so it beats whatever the slot holds by then.
- The name comes from §3.4, using the same `L`.
- **Quest drop** (§3.7): for the slot of the track that finished the quest, with its level; rarity at least rare, as a promotion's. It comes with
  that session's drops, after them.
- **Auto-equip:** a new item is equipped if its `power + tempers` is strictly greater than
  the equipped item's (or the slot is empty). The previously equipped item stays in the
  inventory. The user can also equip any owned item by hand from the Hero tab.
- Each drop writes an `item` journal entry, already seen: the reward screen reveals it.

### 8.3 Tempering

Tempering spends effort tokens to give an item +1 power. Cost: `3 × (tempers + 1)` tokens,
so 3, 6, 9, 12, 15, less the Smithy's level but never under 1. Maximum 5 tempers. **Gold can never pay for it.** Tokens come only from
sessions, quests (§7.8), week chests and the forge (§8.5). Any owned item can be tempered, equipped or not. What was
paid is kept with the item (`tokens_spent`).

Equipping by hand and tempering first run the simulation up to now (§7.3), so the hours
before the change keep the gear they had.

### 8.4 Letting items go

A spare item (one not equipped) can be **let go** from the Hero tab, one at a time or all of a
slot's spares at once, behind a confirm. It leaves the inventory for good, and **every token
spent tempering it comes back** (its `tokens_spent`; a forge's free temper cost none). An untempered
item gives nothing. Each button and the confirm say exactly what comes back. Its journal entries stay.

### 8.5 The forge

With a Smithy built, a week whose `active_days` reaches its goal **lights the forge**: on the day it
happens, not when the week closes. The fire can be used once, that week or the one after; then it
goes out, and nothing is said. With two weeks lit, the older is used first. Today shows it as a card.

The player picks an equipped item with fewer than 5 tempers and works it. A glow sweeps along the bar;
they strike while it is over the heart of the metal, five times:

- The first heat's heart is in the middle. Each later one is drawn from the middle half, 5% narrower
  than the last, and surges (slow at the ends, quick through the middle) half the time. The glow
  starts at 0.8 sweeps a second and quickens 15% a strike.
- Off the heart by up to 0.03 of the bar × the width is perfect (3 points), 0.08 good (2), 0.2 fair (1).
- Out of 15: 13 or more is a **Masterwork**, 9 fine, 5 plain, else rough.

A Masterwork **tempers the item once for free**. Fine, plain and rough pay 3, 2 and 1 effort tokens.
The result is saved as the fifth strike lands (`weeks.forged_at`, a `forge` journal entry), after
running the simulation up to now.

## 9. Weeks, goals and unlocks

### 9.1 Weekly goal

- A **week** is Monday–Sunday by local date. Its `weeks` row is created on first need, with
  `goal` = the current `settings.weekly_goal`.
- Each session adds 1 to `active_days` and its tier points to `tier_points`, in the week of its
  `local_date`.
- A week is **closed** once no session can still join it: from the Tuesday after, or from the
  Monday if its Sunday is logged (§5.5 lets yesterday be logged). Closing is checked on app
  open, on resume and after each session; each week's rollover (§9.2–9.3) is applied once,
  tracked by `settings.weeks_closed_through`. A week with no row closes as unplayed.
- A goal changed in Settings, or by the goal offer, is in force from the current week on: that
  week's row takes it too.
- **Week chest:** each closed week with `active_days ≥ goal` and no `chest_opened_at` is
  presented as a chest on Today. Opening it grants tokens = one and a half times `tier_points`, rounded up, and
  gold = `50 × goal`, and stamps `chest_opened_at`. (Rounds 10 to 12 offered a pick of three; round 12: "I'd
  always take the tokens", so they are simply in it.) A week that
  missed its goal shows nothing; there's no "missed" message.

### 9.2 Goal offer

When a week closes (its rollover), if it had `active_days > goal`, increment
`goal_exceed_run`; otherwise reset it to 0. When it reaches 4, offer
"You've beaten your goal four weeks running. Raise it to N+1?". Accept sets
`weekly_goal + 1` (max 7); either answer resets `goal_exceed_run` to 0. The goal can also be
changed in Settings at any time.

### 9.3 Unlocks

`weeksPlayed` = the number of closed weeks with `active_days ≥ 1`. Unplayed weeks don't
count, so a lapse never burns content.

- `weeksPlayed ≥ 2` unlocks **mobility**, and `≥ 4` unlocks **core**: insert `track_state`
  (unplaced), write an `unlock` journal entry, and prompt placement on Today.
- Each unlock adds a stat and an empty gear slot to the hero sheet.

## 10. Notifications

- One local notification per day at `notify_time`, text:
  `"Today: <track>. Easy <rung> · Medium <rung> · Hard <rung>"`, the part before the full stop
  as its title and the offers as its body. Each later day names the track the rotation would
  reach if every day before it did the track that was due.
- Schedule the next 7 days on app start, on resume and after each session, cancelling
  previously scheduled ones first, so the text reflects current levels.
- Skip today's notification if today is already logged.
- No other notifications, ever: the hero, bosses, drain and chests never notify.

## 11. Screens (Ionic tabs; v1 complete list)

Tab bar: **Today · Hero · Progress · Settings**. No other top-level navigation.

**First run** — a one-time note: "Fit for the Realm is a game, not medical advice. Start easy,
and stop if anything hurts. If you have a health condition, check with a doctor first."
(sets `disclaimer_seen`). Then: hero name, reminder time, and placement for walk, push and
legs (§5.3).

**Today** — at the top, the hero fighting along the road (§12) with their floor and the **next boss**: its
name and floor, the hero's power against its power as a bar, and about how many days' walk is
left; tapping it opens the Hero tab. Under it, what the boss **demands** (§7.7), and while one is
unmet and today's task is open, **"Train <track> today for <stat>"**. When the boss is ready (§7.6),
a **Fight** button sits under it. Then a line for each **quest** carried (§7.8): its name, what it asks and how
far along it is; tapping it offers to train its track today (§5.2's swap) or to let it go. Then today's track name (with "<Boss> demands this" when it
works toward an unmet demand, "This counts toward your quest" when a quest names the track or a Hard task, and its deed when it has one) and the three tier cards (§5.1),
the selected one with its cue; for mobility, the six stretches are listed under the cards; the **promotion outlook** on the Hard card ("about N more to level up": the Hard
sessions rated *About right* that would fire §6.2 rule 2, with the window sliding; absent at
the ceiling); "Do something else today" (§5.2); "Log yesterday" when it applies (§5.5);
once a tier is picked, **Done**, naming what it logs, the optional feel (§5.4) and a quest's deed to tick (§7.8) stand at the foot of the screen, so logging never needs scrolling
→ reward screen. What can wait comes **under the task**, **one card at a time** with the rest behind "2 more can wait": chests (§9.1), the lit forge (§8.5), the
oldest stop on the road (§7.8), pending placements (§9.3) and the goal offer (§9.2); a chest shows what it holds, and once opened what tokens and gold are for. Once today is
logged, Today shows what was done and "Tomorrow: <track>".

**Reward screen** (modal, after logging) — a promotion celebration if one happened or else the
promotion outlook for the track just logged; each item drop as a **reveal card** (face down until tapped, then flipping to the
item's slot, rarity, name and power and whether it was equipped); **the hero's power before and
after**, always, with why (the training gained, the level up, or what raises it from here once training is
full; the drops count once every card is open); conditioning gained (the bar animates) and what it does; tokens
gained; each quest the session counted toward, and its ending and pay if that finished it (§7.8), with a lesson spent there and then; then, when the hero has just reached a boss or is
ready for one, **the boss barring the road**: its portrait, power against power, and *Fight now*
if ready (§7.6), and **the stop the session opened** (§7.8), to visit now or later. Then **"While you were away"**: the hero walking the road from where they
were when the last reward screen closed to where they are now, the unseen journal entries since
the last view, newest last, plus total gold. Closing it marks them seen.

**Hero** — the hero fighting along the road (§12), the next boss (as on Today), and the way into
its duel when ready (§7.6); the road as a strip of ten
**scenes**, one per zone with its floor range, opening at the hero's own: a beaten zone shows
the hero in the gear they wore the day its boss fell, with the date and a **Rematch** (§7.6), a zone
reached lists its landmarks with the visited ones ticked, and a zone not reached yet is in shadow; **the road to the next boss** as a strip: its three
landmarks, each ahead, waiting or visited, the hero between them, and which of the four preparations they have (§7.8);
power with its breakdown (stats, gear ×, conditioning ×); stats per track (L, stat name and training as a bar), and
what raises them; the conditioning bar, what it does and its state (§7.2); equipment slots,
one per placed track, each tappable to see the owned items for that slot, equip, temper
(§8.3) and let go (§8.4), then the relic worn and the others won (§3.6); **the duel moves** (§7.6), what each does and its rank, the one taken, and any lesson to spend; what effort tokens and gold are for; the hero's floor (§3.3); the boss
hint (§7.5) when camped short of the power; the journal. A **Hero | Village** switch at the top
opens the **Village** side (§3.5): the village picture, with a villager beside each building and
the hero on the green; the hero's gold and the zone's gold an hour; then each building with its
level, what it does and what the next level would do, and a button to raise it, or how much more gold
it needs and about how long the road takes to find it; under the Watchtower, what it has seen; and
its story card.

**A stop** (modal, from Today or the reward screen) — the scene, the story, and a meeting's two quests with
what each asks and pays, or a landmark's mini-game with what a fair and a fine showing give. It is saved as
it is answered; then what came of it, under the finished game if there was one, and the lesson to spend if it taught one. *Decide later*
leaves it waiting.

**Progress** — per track: today's Easy/Medium/Hard, the ladder with the current level
marked, and the **progress mirror**: one sentence comparing the current offers with the
offers from about 8 weeks ago (or since placement, if shorter), for example "8 weeks ago your
Hard walk was 12 min. Today's Easy is 15." Then the track's level history from
`level_changes` and the recent weeks (active days against goal).

**Settings** — hero name; reminder time; weekly goal (1–7); redo placement per track (confirm
dialog); **reset progress** (typed confirmation "RESET"): back to the end of first run,
keeping the settings and each starting track's latest placement, and clearing everything
earned since (sessions, level changes, items, journal, weeks, village, unlocked tracks; the
hero starts again on floor 1); **back up or restore**: everything as one JSON file through the share sheet, or as text to
copy, and the way back from either, which replaces the game behind a confirm. What is not a backup is refused, and so is one
dated more than a day ahead. Delete all data
(typed confirmation "DELETE"). Nothing else, except **on the Playtest Hub**, which opens the app with `?playtest=1`.
There the app keeps **two heroes**, each in a database of its own (round 13: "start using this as a legitimate daily tool,
while still doing design iterations"). The first screen asks which, and Settings changes over:

- **The daily hero** plays on real days with none of the test controls, as the installed app does.
- **The test hero** has what was played there before, and a section that moves the app's clock by whole days (the game date, skip one day, skip 10 days, back
  to the real date) so the daily loop can be played
  in minutes, and a bar on Today: skip a day, skip a week, a practice duel with any boss at
  `max(power, B)` with any move, and the mini-games to practise (archery, sparring, brewing and the forge), all of which save nothing, and gold for the village and a stop on the road without a session, which are kept.

The installed app has one hero and never shows any of it. In a browser the app asks for its storage to be kept when space runs short.

**Empty states** — every list names the action that fills it (for example, the journal before
any session: "Log your first task and your hero sets out").

## 12. The hero canvas

One Angular component wrapping a `<canvas>`. It draws each zone's own scenery, the
road as a horizontal line marked in ten floors (§3.3), the hero at `position / length`
along it, the zone's boss at the end, and a ✓ over the boss if beaten. The hero wears what is
equipped: each slot shows, and looks different in each §3.4 name band. A second, close-up
framing of hero and boss draws the road's scenes (§11); the gear of a past scene is read from
the journal's `item` entries, which outlive the items. Placeholder art (simple shapes or a free pixel sprite set
with a compatible licence, recorded in `DECISIONS.md`) is acceptable for all of v1. It is
redrawn on state change only, apart from the reward screen's short walk.

Two more canvases animate, sharing the same art. **The fights along the road** (Today and the Hero
tab): the hero meets one of the zone's lesser foes (§3.3) after another, without end, taking fewer
blows each the stronger they are for where they stand; camped, the boss looms behind. About one
foe in seven is an **elite**, larger and taking 1.6 times the blows, and about one blow in seven
lands hard, for double. Blows that land burst into sparks. They are
presentation only: nothing is earned, lost or stored. The loop runs only while it is on screen.
**The duel** (§7.6) shows each round's blows, with a far boss further off and the Dragon in the air. With reduced motion none of the three moves.

## 13. Build phases and acceptance criteria

**Phase 0 — Scaffold.** Extract `libs/shared/sqlite` and repoint Meal Planner (§2); create
the app and the `content`, `domain`, `data` libs; schema §4 with the migration runner; tab
shell renders on web; a Capacitor Android build runs. ✓ when: `npm run check` is green,
Meal Planner's tests included, and the app boots with empty tabs.

**Phase 1 — The daily loop.** Content §3.1–3.2; first run and placement; offers, rotation,
swap and logging (§5); the scaling rules (§6); Progress tab. ✓ when: T1, T2 and T3 pass, and
a simulated two weeks of logging on the web build promotes and eases off as the rules say.
Done 2026-12-10; the app is on the Playtest Hub from this phase on.

**Phase 2 — The hero.** Power and conditioning (§7.1–7.2); `advance` (§7.3–7.4); zones §3.3;
journal; Hero tab with the canvas, the zone road and the boss hint; the reward screen's
"While you were away". ✓ when: T4–T8 pass, and a 30-day `advance` runs in under 50 ms on a
mid-range phone. Done 2026-12-10: T4–T8 pass, and a 30-day catch-up, SQLite writes included,
took 6 ms on the laptop's web build (not yet timed on a phone; the app logs each run's time).

**Phase 3 — Gear.** Drops, auto-equip, manual equip and tempering (§8.2–8.3); item names
§3.4. ✓ when: T9 passes, and items persist across app restarts. Done 2026-12-11: T9 passes,
with data tests for drops, equip and temper, and items survived a reload of the web build.

**Phase 4 — Weeks and reminders.** Weeks, chests, goal offer and unlocks (§9);
notifications (§10). ✓ when: T10 and T11 pass, and the reminder fires on a real device.
T10 and T11 pass (2026-12-11), with data tests for the week, chests, the goal offer and
unlocks; the reminder is not yet confirmed on a device.

**Phase 5 — The fight.** The boss duel (§7.6), in place of bosses falling on their own; the
boss on the reward screen; the fights along the road (§12). Added after the round 5 playtest.
✓ when: T6 and T12 pass, and a boss is reached, fought and beaten on the web build. Done
2026-12-14, and made harder after the round 6 playtest (2026-12-17).

**Phase 6 — Village and polish.** Village §3.5; export and delete-all; empty states; the
promotion celebration; the PWA build on the Playtest Hub for a phone playtest. ✓ when: a full
loop (place → log Hard → promotion → drop → hero advances → boss beaten) works on a device.
Under way: the village, export and delete all are built (2026-12-17, after the round 7 playtest
chose the village next), and since round 10 the village does something (§3.5), bosses leave relics
(§3.6), the forge is in the game (§8.5) and a week chest offers a choice (§9.1), since round 11 the road has landmarks and meetings (§7.8), and since round 12
the meetings give quests and every task trains power (§7.1), and since round 13 bosses fight differently and the hero learns duel moves (§7.6);
the empty states, the promotion celebration and the device check remain.

## 14. Hard prohibitions

1. **No LLM or AI-service calls**, not optional, not behind a flag.
2. **No network at all**: no backend, accounts, analytics, telemetry, ads or crash
   reporting that leaves the device.
3. **No health-data integrations or sensors** (Health Connect, HealthKit, step counters,
   GPS). Entry is manual.
4. **Nothing raises power without exercise behind it.** No in-app purchases, no energy timers,
   loot boxes or paid boosts. Gold never buys power or tokens; idle play never drops items.
   (Restated at the round 9 playtest from "nothing raises power except exercise". The test: a
   reward that adds power must be earned by logged exercise, as items and tempering are, never by
   time, gold alone or play. Buildings and relics (§3.5–3.6) only make exercise go further. A
   reward from play must itself be opened by exercise: the forge once a week (§8.5), a stop on the road by
   a session (§7.8). A landmark's mini-game only prepares for a duel, and a quest is done by exercise alone.)
5. **Never take earned things away.** Items, cleared bosses, journal and history are
   permanent. Only conditioning drains; only §6 changes levels. The one exception is the
   player's own choice: letting a spare item go (§8.4) or restoring a backup in place of the game (§11), behind a confirm, and Reset progress and
   Delete all data (§11), each behind a typed confirmation.
6. **No streak counter and no guilt copy.** Nothing says "you missed", "streak lost" or
   similar. Ease-offs and comebacks are worded neutrally.
7. **One notification a day, at most.** The game never notifies on its own account.
8. **One session per day; no backfill beyond yesterday.**
9. **No medical claims** beyond the first-run note (§11).
10. **No features beyond this spec.** §16 is future.

## 15. Required golden tests (unit tests in `domain`)

**T1 — Offers.** Walk at `L = 3` → easy 10, medium 12, hard 15. Walk at `L = 12` (ceiling)
→ 45, 50, 60. Placement on walk choosing index 0 → `L = 1`; choosing index 13 → `L = 12`;
"None" → `L = 1`.

**T2 — Scaling.** Push at `L = 3`, a fresh window each case, sessions oldest first
(tier/feel):

| Case | Sessions | Expected |
|---|---|---|
| a | H/right, H/right, M/right, H/much, H/right | promote to 4 after the 5th, not before |
| b | H/easy, H/easy, H/easy | fast-track to 4 after the 3rd |
| c | E/right, E/right, M/right, E/right, E/right | ease off to 2 after the 5th |
| d | M/much, E/right, M/much | ease off to 2 after the 3rd |
| e | H/right, H/right, H/right, H/much, H/much | promote to 4 after the 4th; the 5th (at L 4, fresh window) changes nothing; final L 4 |
| f | At L 1: E/right ×4 | stays 1; no `level_changes` row |
| g | 3 H/much, then 1 H/right | no promotion (3 `much` among 4 Hard) |

**T3 — Comeback and rotation.** The newest session is on 2026-01-01; today 2026-01-10 → no
comeback (9 days). Today 2026-01-11 → every placed track −1, pending set, one journal
entry; a second app open the same day does nothing more. Next push session M/right →
`comeback_return`, +1. Rotation with walk, push and legs available and the head on legs:
completing legs → head walk; completing a swapped push → head stays.

**T4 — Power.** Walk L4, push L3, legs L2 (base 90); equipped items 6 and 5 (G = 11);
c = 1680 → power 75. Same with c = 0 → 50. Same with c = 3360 → 100. Training: Hard, Medium, Easy → 4; three
Hard → 6; twenty Medium → 8. At c = 3360 one point more of base is more power, whatever the gear.

**T5 — Drain.** `last_session_at` = 2026-03-01T12:00Z, c = 3360, `sim_at` the same instant.
After 72 steps: 3360. After 240 steps: 1680. After 408 steps: 0. After 500 steps: 0.

**T6 — Travel and first boss.** Zone 1, position 0, nothing cleared, walk L2 (speed 140).
After 71 steps: position 9940. After 72 steps with power 40: camped (position 10000,
`boss_blocked_k` = 1, one `boss_blocked` entry). After 72 steps with power 60: camped the same way,
and still there 500 steps later at power 1000; winning then gives boss cleared, zone 2, position 0,
`frontier_zone` 2.

**T7 — Retreat and retaking.** (Tests reach a given power by setting levels and conditioning,
or by injecting the power function into `advance`.) Zone 4, position 5000,
`bosses_cleared` = 3, walk L2. A step with power 100 → zone 3, position 0, one `retreat` entry. Then power 150: zone 3 is cleared
(speed 560); after 25 more steps the hero is in zone 4 at position 0.

**T8 — Gold.** 10 steps in zone 3 → +60 gold, written as a single `gold` entry.

**T9 — Drops.** Hard push session at L3 with rng 0.80 → rare, power `round(5 × 1.25)` = 6,
name "Fine Wooden Sword". A promotion to L4 with rng 0.10 → at least rare: power
`round(6 × 1.25)` = 8, "Fine Iron Sword". The same promotion with an equipped weapon of power
8 + 1 temper (e = 9) → power 10. Auto-equip: the new item replaces a weaker one; with equal
power it doesn't.

**T10 — Week chest and goal.** Goal 3; a week with E, H, M sessions → `active_days` 3,
`tier_points` 6; chest grants 9 tokens and 150 gold. Four consecutive weeks with
`active_days` 4 against goal 3 → offer after the 4th; declining resets the run.

**T11 — Unlocks.** Played weeks: W1 (2 sessions), W2 (0), W3 (1) → after W3, `weeksPlayed`
is 2 and mobility unlocks; core does not.

**T12 — The duel.** Boss 1 (B 55, health 14): power 54 can't face it. Hearts at
55, 60, 61, 66, 72 and 500: 3, 3, 4, 5, 6, 6; at 55 with armor: 4. The Dragon's health is 42.
Every cell of §7.6's table pays as written. A move needs 3 charge; the great blow deals 4. Time to
answer boss 1: 3500 ms, 2800 raging; the Dragon's signs 2150, its weak spot 3225; boots add 750. Each trick does what it says; a run is 3 blows, 4 raging,
and pays up to its first slip; a shot is clean at 0.06 off the mark, a graze at 0.15, a miss at 0.2; the Dragon changes at 28 and at 14. Feint chance: 0.18 for boss 1,
0.45 for the Dragon; never while calm, never the real intent, and between 40% and 50% of 2000
raging Dragon rounds. Over 200 seeded duels at power B (no gear at bosses 1 and 2, all five slots
after): always right always wins; right one time in three wins under 10% at every boss; right 70%
of the time wins more often at 1.3 × B than at B. Right 75% of the time beats boss 1 between 45%
and 80% of the time, right 90% over 85%, and right 85% beats the Dragon over 75%.

**T13 — What a boss demands.** Hearthfield demands legs: legs placed at L 3 → target 4; at the
ceiling → the ceiling; unplaced → no demand. Status at L 3 against 4 is unmet, at 4 met. Boss 1 at
power 55 can face it only with every demand met.

**T14 — The village and relics.** Well 2, Bakery 3 and Chapel 1 → 2 days, 30% and 1 heart; with the
Boar's Tusk 2 hearts, with the Hag's Ladle 40%. That village's festival for boss 3 gives 180 gold. With
one more day, c = 3360 holds for 96 steps and is 3350 after 97. Hard at 1120 with 30% → 1557. With
Chapel and Watchtower at 3 and the best relic so far, always guessing still loses most duels.

**T15 — The forge.** Five strikes on the heart score 15, a Masterwork; 12 is fine, 5 plain, 4 rough.
Lit by the third of three days at goal 3, not the second; still lit the next Sunday, out the Monday
after; the older of two first.

**T16 — The week chest.** 14, 9 and 2 tokens for 9, 6 and 1 tier points.

**T17 — Stops on the road.** Hearthfield's landmarks stand at 2000, 5000 and 8000: none at 1999, the first
at 2000; camped at 10000 the hero is given all three in turn, then none; none in a cleared zone. A meeting is
due with none before, not 59 hours after the last, at 60 hours; never with one waiting or a quest carried.
Over 400 meetings none is among the 8 before it, and a follow-up comes once and only after its quest is done;
with walk, push and legs alone, none names another track. A Medium Push counts toward "3 tasks" and "2 Push",
not "2 Legs" or "1 Hard". 80 gold a zone offered in zone 3 with the Tavern at 2 pays 240 gold and 2 tokens. A walk counts toward a quest with a deed only when the deed is ticked. Boss 1 with every
preparation at its best: 12 of 14 health, 4 hearts, 2 charged, 1 ward, 3900 ms to answer. With all of them,
Chapel and Watchtower at 3 and the best relic so far (none of those three at bosses 1 and 2), always guessing
still loses most duels at every boss with every move at every rank, and right 70% of the time wins over 60%.

## 16. Explicitly future (do not build, but do not preclude)

- **Equipment setting.** The user lists what they own or what their gym has (dumbbells, a pull-up bar, a resistance
  band…; asked for again in round 13). §5.2 already filters by `requires ⊆ equipment_owned`, and `settings.equipment_owned`
  exists. The feature adds the Settings screen, equipment-only tracks (for example `pull`,
  with its own stat and slot) and equipment rungs within existing ladders. Rungs that need
  missing equipment are skipped when building offers.
- **Mixed and saved workouts** (round 13): a task made of more than one track, like core and legs together, and workouts the user
  saves to do again. Not designed yet: what such a day trains, drops and levels (§5.4, §6) is the question.
- Health Connect / HealthKit step import for the walk track.
- iOS.
- Separate combat roles per stat in the duel (Stamina speed and the boss demands, §7.7, are the
  only roles in v1).
- Gear sets and set bonuses; regions beyond the Dragon's Lair (decided 2026-12-13: the
  road stops at the Dragon).
- Multiple sessions per day; a planned-rest-day calendar.
- **Logging other exercise** (from the Phase 2 playtest): a way to record a workout outside
  the day's three choices (a run, a class, a hike) with some equivalence to Easy, Medium or
  Hard. Not designed yet; §5.4's one session a day and §6's window are what it must fit.
- **A second mini-game** (from the round 5 playtest, which asked for at least two in the finished
  game): the duel (§7.6) is the first, **the forge** (§8.5, built after round 10) the second, and **archery,
  brewing and sparring** (§7.8, at the road's landmarks since round 11) three more. How they came about: a delve under the road was sketched and found dull, and so was **the arena**
  (round 6: waves of foes to tap down; round 7 rated it 2/5, "not fun as it is"). Two are sketched
  in playtest mode: **the forge** (4/5), five timed strikes making a finish (a look) for an item,
  each heat varied since round 7 (the heart moves and narrows, and some heats surge); and **guarding
  the caravan** (round 7), three guards placed along the road against raiders from ahead and
  behind, warned of by a horn. Round 8 chose **the forge** (5/5) and found the caravan too easy
  (3/5); the forge's late strikes were eased. Round 9 asked for the caravan reworked: raids come
  sooner and bigger, and **archers** stop out of reach and shoot a crate every 4 s (three arrows)
  until a guard goes out to them; round 10 rated it 2/5 again, and it was dropped. Round 9 also picked six of ten concepts to sketch, three of them
  first: **archery** (draw, aim against the wind, loose; three arrows), **brewing** (match a
  recipe's colour from four herbs in as few as the brewer would) and **sparring** (repeat the
  trainer's growing sequence of strike, guard and dodge). Round 10 rated them 4, 5 and 5; sparring is
  too easy a way to learn a duel move, so its sequences start longer, run quicker and carry feints to
  leave out, and archery had a first graphics pass. Round 12 found the landmark games too easy and too easily skipped, so
  since then a poor showing earns nothing. **Duel moves** learned at the training yards came after round 13 (§7.6). The
  river, the map and the bells are still to try. Whatever is chosen must fit
  §14.4, §14.7 (it never notifies), and
  stay optional.
- **A design revisit** (round 8: "a basically one dimensional auto battler isn't going to cut it"):
  rewards that count toward the quest, under a restated §14.4. Proposals and ten mini-game concepts
  are in `fit-for-the-realm-design-revisit.md`. Round 9 wanted all five proposals and built first
  **stats that matter** and **choosing today's training** (§7.7); round 10 chose **a village that does
  something** (§3.5) and **rewards that count** (§3.6, §8.5, §9.1); round 11 chose **meetings and landmarks** on the road (§7.8); round 12 chose
  **quests** (§7.8); round 13 chose **bosses that fight differently, with duel moves** (§7.6). Still future: gold after the village, for which round 12 wants **making the village yours** and
  **a second journey**.
- **A design pass** (from the round 5 playtest): better art and activity on the road (round 6:
  "a little something is missing"), a week chest
  worth opening, and a clearer way to let items go and see what comes back.
- Social, sharing, cloud backup.
