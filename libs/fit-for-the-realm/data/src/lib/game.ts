/**
 * The game repository (fit-for-the-realm-spec.md §5–§7, §11): first run, settings,
 * placement, offers, logging with the scaling rules and the rotation, comeback, and the
 * hero's idle simulation.
 *
 * Every statement goes through a scoped executor inside a transaction where more than one
 * row changes, never through `this.db` from inside a transaction callback (the shared
 * port's rule: on the phone that would hang).
 *
 * Phase 3 adds the item drops to logging's transaction, and equipping and tempering by hand.
 * Phase 4 adds the week to the same transaction (§5.4 step 4), and the rollover: closing
 * finished weeks, their chests, the goal offer and unlocks (§9).
 * Phase 5 adds the win over a boss (§7.6): the simulation camps before it, the player beats it.
 * Phase 6 adds the village (§3.5), and Settings' export and delete all data (§11); then what the
 * village and the boss relics give (§3.5–3.6), the forge (§8.5), and the stops on the road (§7.8):
 * landmarks with what they prepare, and quests. Round 14 adds the duel moves (§7.6), and restoring an export.
 */

import { BUILDINGS, RELICS, STARTING_TRACKS, TRACKS, ZONES, type BuildingId, type MoveId, type PreparationKind, type Rarity, type Slot, type TrackId } from '@metrum/fit-for-the-realm-content';
import {
  addDays,
  advance,
  autoEquips,
  boonsOf,
  type Boons,
  canForge,
  chestReward,
  countsToward,
  drawMeeting,
  landmarkAt,
  landmarkReached,
  MAX_QUESTS,
  meetingDue,
  meetingOf,
  prepared,
  type Preparation,
  questDrop,
  questReward,
  type QuestReward,
  type MoveRanks,
  type Rank,
  ranksOf,
  roomToLearn,
  TOP_RANK,
  type StopGrade,
  type StopKind,
  trainingOf,
  festivalGold,
  type Finish,
  FORGE_TOKENS,
  forgeLit,
  clampGoal,
  goalOfferDue,
  lastClosedWeek,
  nextGoalRun,
  TIER_POINTS,
  unlocksDue,
  weekStartOf,
  weeksBetween,
  weeksPlayed,
  type Week,
  availableTracks,
  basePower,
  canFace,
  clampLevel,
  type DemandStatus,
  comebackDue,
  defeatBoss,
  dueTrack,
  effectivePower,
  evaluateScaling,
  gainConditioning,
  demandStatus,
  demandTargets,
  hardDaysToPromote,
  hardDrop,
  headAfterSession,
  heroPower,
  isPromotion,
  offersFor,
  placementLevel,
  promotionDrop,
  seededRng,
  SESSION_REWARDS,
  temperCost,
  type ChangeReason,
  type DropSource,
  type NewItem,
  type Feel,
  type HeroState,
  type LevelChange,
  type LocalDate,
  type SimEvent,
  type Tier,
  type WindowSession,
  WINDOW_SIZE,
} from '@metrum/fit-for-the-realm-domain';
import type { Clock, SqlDb, SqlExecutor } from '@metrum/shared-sqlite';

export interface Settings {
  readonly heroName: string;
  readonly notifyTime: string;
  readonly weeklyGoal: number;
  readonly equipmentOwned: readonly string[];
  readonly nextTrackId: TrackId | null;
}

export interface TrackState {
  readonly trackId: TrackId;
  readonly level: number;
  /** How far it has trained toward the next level, in points of base power (§7.1). */
  readonly training: number;
  readonly comebackPending: boolean;
  readonly unlockedAt: string;
  readonly placedAt: string | null;
}

export interface Session {
  readonly id: string;
  readonly localDate: LocalDate;
  readonly trackId: TrackId;
  readonly tier: Tier;
  readonly rungIndex: number;
  readonly levelAtSession: number;
  readonly feel: Feel;
  readonly doneAt: string;
}

export interface LevelChangeRow {
  readonly trackId: TrackId;
  readonly fromLevel: number | null;
  readonly toLevel: number;
  readonly reason: ChangeReason;
  readonly at: string;
}

export interface JournalEntry {
  readonly id: string;
  readonly at: string;
  readonly kind: string;
  readonly payload: Record<string, unknown>;
}

export interface FirstRun {
  readonly heroName: string;
  readonly notifyTime: string;
  /** Chosen rung index per starting track, or null for "None of these yet". */
  readonly placements: Readonly<Partial<Record<TrackId, number | null>>>;
}

/** The `hero` row (§4). */
/** One stat the next boss demands (§7.7), with the Hard days still needed for its next level. */
export interface Demand extends DemandStatus {
  readonly hardDays: number | null;
}

export interface Hero extends HeroState {
  readonly tokens: number;
  /** The relic worn (§3.6), by the `k` of the boss it came from. The hero owns every one up to `bossesCleared`. */
  readonly wornRelic: number | null;
}

/** What one run of the simulation did. */
export interface Simulated {
  readonly steps: number;
  readonly events: readonly SimEvent[];
  /** Where the hero was before the run and after it; equal when it ran no steps. */
  readonly from: RoadPoint | null;
  readonly to: RoadPoint | null;
}

export interface RoadPoint {
  readonly zone: number;
  readonly position: number;
}

/** "aldric the bold" → "Aldric The Bold": each word's first letter capitalised, spaces collapsed. */
export function heroNameOf(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toLocaleUpperCase() + w.slice(1))
    .join(' ');
}

/** An `items` row (§4). */
export interface Item {
  readonly id: string;
  readonly slot: Slot;
  readonly name: string;
  readonly rarity: Rarity;
  readonly power: number;
  readonly tempers: number;
  /** Effort tokens spent on its tempers, given back when it is let go (§8.4). */
  readonly tokensSpent: number;
  readonly source: DropSource;
  readonly sessionId: string;
  readonly equipped: boolean;
  readonly createdAt: string;
}

/** One item a session dropped (§8.2), and what auto-equip did with it. */
export interface Drop {
  readonly item: Item;
  /** The item equipped in the slot just before this drop, if any. */
  readonly previous: Item | null;
}

export interface LogResult {
  readonly session: Session;
  readonly change: LevelChange | null;
  readonly nextTrackId: TrackId | null;
  /** §8.1. The week's tier points are in its `weeks` row, paid out by its chest (§9.1). */
  readonly rewards: {
    readonly conditioningBefore: number;
    readonly conditioningAfter: number;
    readonly tokens: number;
    /** From the tavern or a relic; 0 without. */
    readonly gold: number;
  };
  /** §8.2: the Hard drop, then the promotion drop, then any a quest paid (§7.8). */
  readonly drops: readonly Drop[];
  /**
   * The hero's power just before this session, then after it without and with its drops (same levels
   * and conditioning), so the reward screen can say what the day did, and what the gear did.
   */
  readonly power: { readonly before: number; readonly withoutDrops: number; readonly after: number };
  /** The track's training after this session (§7.1); 0 after a level change. */
  readonly training: number;
  /** The quests this session counted toward, and what any it finished paid (§7.8). */
  readonly quests: readonly QuestStep[];
  /** The stop on the road this session opened (§7.8), if any. Yesterday's log opens none. */
  readonly stop: RoadStop | null;
  /** The catch-up that ran before the session (§5.4 step 4). */
  readonly simulated: Simulated;
}

/** What closing finished weeks did (§9.2–9.3). */
export interface Rollover {
  /** The weeks closed by this call, oldest first. */
  readonly closed: readonly LocalDate[];
  /** Tracks unlocked by this call, now waiting for placement. */
  readonly unlocked: readonly TrackId[];
}

/** §9.2: "Raise it to N+1?" */
export interface GoalOffer {
  readonly goal: number;
  readonly raiseTo: number;
}

/** Tempering refused: the item is at five tempers, or the tokens don't cover the cost (§8.3). */
export class CannotTemperError extends Error {}

/** Letting go refused: the item is equipped (§8.4). */
export class CannotLetGoError extends Error {}

/** The boss is not there to fight: the hero is not camped before it, or lacks the power (§7.6). */
export class CannotFightError extends Error {}

/** Building refused: it is at its top level, or the gold doesn't cover the next (§3.5). */
export class CannotBuildError extends Error {}

/** The forge refused: no fire is lit, or the item takes no more tempers (§8.5). */
export class CannotForgeError extends Error {}

/** The stop refused: it is answered already, the hero carries all the quests they can, or a ward would be wasted (§7.8). */
export class CannotStopError extends Error {}

/** A quest the hero carries (§7.8): `meetingOf(ref).choices[choice]` says what it asks and pays. */
export interface Quest {
  readonly id: string;
  /** The hero's zone when it was offered, which sets the gold it pays. */
  readonly zone: number;
  readonly ref: string;
  readonly choice: 0 | 1;
  /** Tasks logged toward it so far. */
  readonly progress: number;
}

/** What a session did for a quest; `reward` once that finished it. */
export interface QuestStep {
  readonly quest: Quest;
  readonly reward: QuestReward | null;
}

/** A stop on the road (§7.8). */
export interface RoadStop {
  readonly id: string;
  /** The hero's zone when it opened, which sets the gold its quests pay. */
  readonly zone: number;
  readonly kind: StopKind;
  /** `landmarkAt` or `meetingOf` says what it is. */
  readonly ref: string;
}

export interface RoadState {
  /** The stops not answered yet, oldest first. None expires. */
  readonly waiting: readonly RoadStop[];
  /** The landmarks answered, by ref. */
  readonly seen: readonly string[];
  /** What the hero carries into the next boss's duel. */
  readonly preparations: readonly Preparation[];
  /** The quests the hero carries, oldest first. None expires. */
  readonly quests: readonly Quest[];
  /** Why a quest that pays a ward would be wasted now: one is held or on its way, or no boss is left. */
  readonly wardWasted: 'held' | 'no boss' | null;
}

/** What a landmark's mini-game gave (§7.8). */
export interface LandmarkResult {
  /** Null for a poor showing. */
  readonly preparation: Preparation | null;
  /** A fine showing at sparring also teaches: one more of `Moves.lessons`. */
  readonly lesson: boolean;
}

/** The duel moves (§7.6): how well each is known, the one chosen, and the lessons still to spend. */
export interface Moves {
  readonly ranks: MoveRanks;
  readonly chosen: MoveId;
  readonly lessons: number;
}

/** A building of the village: its level, and when it first went up (§3.5). */
export interface Built {
  readonly buildingId: BuildingId;
  readonly level: number;
  readonly builtAt: string;
}

/** Restoring refused: the file is not an export of this game, or is from a day still to come (§11). */
export class CannotRestoreError extends Error {}

/** What a week chest holds (§9.1). */
export interface ChestContents {
  readonly tokens: number;
  readonly gold: number;
}

/** A week chest waiting to be opened. */
export interface Chest extends Week {
  readonly holds: ChestContents;
}

/** What a session at the forge made (§8.5). */
export interface Forged {
  readonly item: Item;
  readonly finish: Finish;
  readonly tokens: number;
}

/** What a boss's fall brings (§7.6): the road, its relic, and the village's festival. */
export interface BossWin {
  readonly hero: Hero;
  /** The relic's boss, `zone` again; `worn` when the hero put it on, having no other. */
  readonly relic: { readonly zone: number; readonly worn: boolean };
  readonly festivalGold: number;
}

/** Every table that holds the player's game, in the order an export lists them (§11). */
const GAME_TABLES = ['settings', 'track_state', 'sessions', 'level_changes', 'hero', 'items', 'journal', 'weeks', 'village', 'boss_demands', 'road_stops', 'preparations', 'duel_moves'] as const;

/** Settings → Export data (§11): every table's rows, as stored. */
export interface Export {
  readonly app: 'fit-for-the-realm';
  readonly exportedAt: string;
  readonly tables: Readonly<Record<(typeof GAME_TABLES)[number], readonly Record<string, unknown>[]>>;
}

/** A session in a day that already has one (§5.4: one session per local day). */
export class DayAlreadyLoggedError extends Error {
  constructor(readonly localDate: LocalDate) {
    super(`${localDate} already has a session`);
  }
}

interface SettingsRow {
  hero_name: string;
  notify_time: string;
  weekly_goal: number;
  equipment_owned: string;
  next_track_id: string | null;
}

interface TrackRow {
  track_id: string;
  level: number;
  comeback_pending: number;
  unlocked_at: string;
  placed_at: string | null;
}

interface SessionRow {
  id: string;
  local_date: string;
  track_id: string;
  tier: Tier;
  rung_index: number;
  level_at_session: number;
  feel: Feel;
  done_at: string;
}

interface HeroRow {
  conditioning: number;
  last_session_at: string | null;
  zone: number;
  position: number;
  frontier_zone: number;
  bosses_cleared: number;
  boss_blocked_k: number | null;
  gold: number;
  tokens: number;
  sim_at: string;
  worn_relic: number | null;
}

const toHero = (r: HeroRow): Hero => ({
  conditioning: r.conditioning,
  lastSessionAt: r.last_session_at,
  zone: r.zone,
  position: r.position,
  frontierZone: r.frontier_zone,
  bossesCleared: r.bosses_cleared,
  bossBlockedK: r.boss_blocked_k,
  gold: r.gold,
  tokens: r.tokens,
  simAt: r.sim_at,
  wornRelic: r.worn_relic,
});

const toSession = (r: SessionRow): Session => ({
  id: r.id,
  localDate: r.local_date,
  trackId: r.track_id as TrackId,
  tier: r.tier,
  rungIndex: r.rung_index,
  levelAtSession: r.level_at_session,
  feel: r.feel,
  doneAt: r.done_at,
});

const toTrack = (r: TrackRow, training = 0): TrackState => ({
  trackId: r.track_id as TrackId,
  level: r.level,
  training,
  comebackPending: r.comeback_pending === 1,
  unlockedAt: r.unlocked_at,
  placedAt: r.placed_at,
});

export class GameRepo {
  constructor(
    private readonly db: SqlDb,
    private readonly clock: Clock,
  ) {}

  /** Null until first run has finished. */
  async settings(): Promise<Settings | null> {
    return readSettings(this.db);
  }

  /**
   * Saves the given settings. A new weekly goal is in force from the week of `today` on: that
   * week's row, if it has one, takes it too (DECISIONS.md).
   */
  async updateSettings(change: Partial<Pick<Settings, 'heroName' | 'notifyTime' | 'weeklyGoal'>>, today?: LocalDate): Promise<Settings> {
    const goal = change.weeklyGoal === undefined ? undefined : clampGoal(change.weeklyGoal);
    const fields: [string, string | number | undefined][] = [
      ['hero_name', change.heroName === undefined ? undefined : heroNameOf(change.heroName) || undefined],
      ['notify_time', change.notifyTime],
      ['weekly_goal', goal],
    ];
    const set = fields.filter((f): f is [string, string | number] => f[1] !== undefined);
    if (set.length) {
      const now = this.clock.now();
      await this.db.transaction(async (tx) => {
        await tx.run(`UPDATE settings SET ${set.map(([c]) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = 1`, [...set.map(([, v]) => v), now]);
        if (goal !== undefined && today) await tx.run('UPDATE weeks SET goal = ? WHERE week_start = ?', [goal, weekStartOf(today)]);
      });
    }
    const s = await this.settings();
    if (!s) throw new Error('Settings do not exist yet');
    return s;
  }

  /**
   * First run (§11): the settings and hero rows, the starting tracks unlocked and placed,
   * and the rotation head on the first of them. Idempotent guard: refuses a second run.
   */
  async firstRun(input: FirstRun): Promise<void> {
    const now = this.clock.now();
    await this.db.transaction(async (tx) => {
      const existing = await tx.all<{ n: number }>('SELECT COUNT(*) AS n FROM settings');
      if (existing[0].n > 0) throw new Error('First run has already happened');
      await tx.run(
        `INSERT INTO settings (id, hero_name, notify_time, disclaimer_seen, next_track_id, created_at, updated_at)
         VALUES (1, ?, ?, 1, ?, ?, ?)`,
        [heroNameOf(input.heroName) || 'Hero', input.notifyTime, STARTING_TRACKS[0], now, now],
      );
      await tx.run('INSERT INTO hero (id, sim_at) VALUES (1, ?)', [now]);
      for (const trackId of STARTING_TRACKS) {
        await tx.run('INSERT INTO track_state (track_id, level, unlocked_at, updated_at) VALUES (?, 1, ?, ?)', [trackId, now, now]);
        await place(tx, this.clock, trackId, input.placements[trackId] ?? null, now);
      }
      await setDemands(tx);
    });
  }

  /**
   * Reset progress (§11 Settings): back to the end of first run, keeping the settings (hero
   * name, reminder, weekly goal) and each starting track's most recent placement. Everything
   * earned since goes, in one transaction: sessions, level changes, items, journal, weeks,
   * the village, the road's stops, the duel moves, unlocked tracks, and the hero, who starts again at floor 1. The rotation head
   * returns to the first starting track.
   */
  async resetProgress(): Promise<void> {
    const now = this.clock.now();
    await this.db.transaction(async (tx) => {
      if (!(await readSettings(tx))) throw new Error('First run has not happened yet');
      const baseline = new Map<TrackId, number>();
      for (const trackId of STARTING_TRACKS) {
        const [p] = await tx.all<{ to_level: number }>(
          "SELECT to_level FROM level_changes WHERE track_id = ? AND reason = 'placement' ORDER BY at DESC, rowid DESC LIMIT 1",
          [trackId],
        );
        if (p) baseline.set(trackId, p.to_level);
      }
      for (const table of ['items', 'level_changes', 'sessions', 'journal', 'weeks', 'village', 'boss_demands', 'road_stops', 'preparations', 'duel_moves', 'hero', 'track_state']) {
        await tx.run(`DELETE FROM ${table}`);
      }
      await tx.run('INSERT INTO hero (id, sim_at) VALUES (1, ?)', [now]);
      for (const trackId of STARTING_TRACKS) {
        const level = baseline.get(trackId);
        await tx.run('INSERT INTO track_state (track_id, level, placed_at, unlocked_at, updated_at) VALUES (?, ?, ?, ?, ?)', [
          trackId,
          level ?? 1,
          level === undefined ? null : now,
          now,
          now,
        ]);
        if (level !== undefined) await insertChange(tx, this.clock, trackId, null, level, 'placement', null, now);
      }
      await tx.run('UPDATE settings SET next_track_id = ?, goal_exceed_run = 0, weeks_closed_through = NULL, updated_at = ? WHERE id = 1', [
        STARTING_TRACKS[0],
        now,
      ]);
      await setDemands(tx);
    });
  }

  /**
   * Delete all data (§11 Settings): every row of the game, settings included, in one
   * transaction, so the app opens on first run again. The schema stays.
   */
  async deleteAll(): Promise<void> {
    await this.db.transaction(async (tx) => {
      for (const table of [...GAME_TABLES].reverse()) await tx.run(`DELETE FROM ${table}`);
    });
  }

  /** Export data (§11 Settings): a JSON-ready dump of every table. */
  async exportAll(): Promise<Export> {
    const tables = {} as Record<(typeof GAME_TABLES)[number], Record<string, unknown>[]>;
    for (const table of GAME_TABLES) tables[table] = await this.db.all<Record<string, unknown>>(`SELECT * FROM ${table} ORDER BY rowid`);
    return { app: 'fit-for-the-realm', exportedAt: this.clock.now(), tables };
  }

  /**
   * Restore from a backup (§11 Settings): the whole game as `exportAll` wrote it, in place of this one, all or
   * nothing. A table or column the export is too old to have is left at its default.
   */
  async restore(dump: unknown): Promise<void> {
    const { app, exportedAt, tables } = (dump ?? {}) as { app?: unknown; exportedAt?: unknown; tables?: Record<string, unknown> };
    const rowsOf = (table: string): Record<string, unknown>[] => {
      const rows = tables?.[table];
      return Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [];
    };
    if (app !== 'fit-for-the-realm' || rowsOf('settings').length !== 1 || rowsOf('hero').length !== 1) throw new CannotRestoreError('That file is not a Fit for the Realm backup');
    // A hero who has skipped days ahead would leave today already behind them.
    if (typeof exportedAt !== 'string' || !(Date.parse(exportedAt) < Date.parse(this.clock.now()) + 86_400_000)) throw new CannotRestoreError('That backup is from a day that hasn’t come yet, so it can’t be used here');
    await this.db.transaction(async (tx) => {
      for (const table of [...GAME_TABLES].reverse()) await tx.run(`DELETE FROM ${table}`);
      for (const table of GAME_TABLES) {
        // Names come from the schema, never from the file.
        const known = (await tx.all<{ name: string }>(`SELECT name FROM pragma_table_info('${table}')`)).map((c) => c.name);
        for (const row of rowsOf(table)) {
          const columns = known.filter((c) => row[c] !== undefined);
          await tx.run(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`, columns.map((c) => row[c] as string | number | null));
        }
      }
    });
  }

  /** The duel moves, and the lessons waiting (§7.6). */
  async moves(): Promise<Moves> {
    return movesIn(this.db);
  }

  /** Takes a move the hero knows into the duels to come. */
  async chooseMove(id: MoveId): Promise<void> {
    if (!(await this.moves()).ranks[id]) throw new Error(`The hero has not learned ${id}`);
    await this.db.run('UPDATE hero SET duel_move = ? WHERE id = 1', [id]);
  }

  /** Spends a lesson: learns a move, or raises it a rank. A move just learned is the one taken from then on. */
  async learnMove(id: MoveId): Promise<Moves> {
    return this.db.transaction(async (tx) => {
      const { ranks, lessons } = await movesIn(tx);
      if (lessons < 1) throw new Error('There is no lesson to spend');
      const rank = ranks[id] + 1;
      if (rank > TOP_RANK) throw new Error(`${id} is known as well as it can be`);
      await tx.run('INSERT OR REPLACE INTO duel_moves (move_id, rank) VALUES (?, ?)', [id, rank]);
      await tx.run('UPDATE hero SET lessons = lessons - 1 WHERE id = 1');
      if (rank === 1) await tx.run('UPDATE hero SET duel_move = ? WHERE id = 1', [id]);
      return movesIn(tx);
    });
  }

  /** The buildings put up so far and their levels, oldest first (§3.5). */
  async village(): Promise<Built[]> {
    return villageIn(this.db);
  }

  /** What the village and the worn relic give now (§3.5–3.6). */
  async boons(): Promise<Boons> {
    return boonsIn(this.db);
  }

  /** Wears a relic the hero has won, by its boss (§3.6), or none. Runs the simulation up to now first, as `equip`. */
  async wearRelic(zone: number | null): Promise<void> {
    const now = this.clock.now();
    await this.db.transaction(async (tx) => {
      await simulate(tx, this.clock, now);
      const hero = await heroIn(tx);
      if (zone !== null && (!RELICS[zone - 1] || zone > hero.bossesCleared)) throw new Error(`The hero has no relic of boss ${zone}`);
      await tx.run('UPDATE hero SET worn_relic = ? WHERE id = 1', [zone]);
    });
  }

  /** Playtest mode's gold, to try the village's later levels without weeks on the road. */
  async playtestGold(amount: number): Promise<void> {
    await this.db.run('UPDATE hero SET gold = gold + ? WHERE id = 1', [amount]);
  }

  /**
   * Raises one of the village's buildings by a level (§3.5) for that level's gold. Runs the
   * simulation up to now first, so the gold walked in so far counts and the hours before keep the
   * boons they had.
   */
  async build(buildingId: BuildingId): Promise<{ readonly built: Built; readonly gold: number }> {
    const now = this.clock.now();
    return this.db.transaction(async (tx) => {
      const building = BUILDINGS.find((b) => b.id === buildingId);
      if (!building) throw new CannotBuildError(`There is no building called ${buildingId}`);
      await simulate(tx, this.clock, now);
      const standing = (await villageIn(tx)).find((b) => b.buildingId === buildingId);
      const level = (standing?.level ?? 0) + 1;
      const next = building.levels[level - 1];
      if (!next) throw new CannotBuildError(`The ${building.name} is as good as it gets`);
      const [hero] = await tx.all<{ gold: number }>('SELECT gold FROM hero WHERE id = 1');
      if (!hero || hero.gold < next.cost) throw new CannotBuildError(`The ${building.name} costs ${next.cost} gold`);
      await tx.run('UPDATE hero SET gold = gold - ? WHERE id = 1', [next.cost]);
      if (standing) await tx.run('UPDATE village SET level = ? WHERE building_id = ?', [level, buildingId]);
      else await tx.run('INSERT INTO village (building_id, built_at, level) VALUES (?, ?, 1)', [buildingId, now]);
      return { built: { buildingId, level, builtAt: standing?.builtAt ?? now }, gold: hero.gold - next.cost };
    });
  }

  async tracks(): Promise<TrackState[]> {
    return tracksIn(this.db);
  }

  /** Placement, or redoing it from Settings (§5.3): another `placement` row, pending cleared. */
  async place(trackId: TrackId, chosenIndex: number | null): Promise<number> {
    const now = this.clock.now();
    return this.db.transaction((tx) => place(tx, this.clock, trackId, chosenIndex, now));
  }

  /** The tracks in rotation now, in order (§5.2). */
  async available(): Promise<TrackId[]> {
    const [settings, tracks] = await Promise.all([this.settings(), this.tracks()]);
    return availableTracks(
      tracks.map((t) => ({ trackId: t.trackId, unlocked: true, placed: t.placedAt !== null })),
      settings?.equipmentOwned ?? [],
    );
  }

  /** Today's due track (§5.2). */
  async dueTrack(): Promise<TrackId | null> {
    const [settings, available] = await Promise.all([this.settings(), this.available()]);
    return dueTrack(settings?.nextTrackId ?? null, available);
  }

  async sessionOn(date: LocalDate): Promise<Session | null> {
    const rows = await this.db.all<SessionRow>('SELECT * FROM sessions WHERE local_date = ?', [date]);
    return rows[0] ? toSession(rows[0]) : null;
  }

  async sessions(trackId?: TrackId): Promise<Session[]> {
    const rows = trackId
      ? await this.db.all<SessionRow>('SELECT * FROM sessions WHERE track_id = ? ORDER BY done_at', [trackId])
      : await this.db.all<SessionRow>('SELECT * FROM sessions ORDER BY done_at');
    return rows.map(toSession);
  }

  async levelChanges(trackId: TrackId): Promise<LevelChangeRow[]> {
    const rows = await this.db.all<{ track_id: string; from_level: number | null; to_level: number; reason: ChangeReason; at: string }>(
      'SELECT track_id, from_level, to_level, reason, at FROM level_changes WHERE track_id = ? ORDER BY at, rowid',
      [trackId],
    );
    return rows.map((r) => ({ trackId: r.track_id as TrackId, fromLevel: r.from_level, toLevel: r.to_level, reason: r.reason, at: r.at }));
  }

  /**
   * Logs a session (§5.4) and applies the scaling rules (§6.2) and the rotation (§5.2) in
   * one transaction. The offer is taken from the track's current level. A session for `yesterday`
   * (§5.5) counts in full as exercise, but nobody is met on the road for it. `deed`: the player did what
   * their quest asks besides the task (§7.8).
   */
  async logSession(input: { localDate: LocalDate; trackId: TrackId; tier: Tier; feel: Feel; yesterday?: boolean; deed?: boolean }): Promise<LogResult> {
    const now = this.clock.now();
    return this.db.transaction(async (tx) => {
      const taken = await tx.all<{ n: number }>('SELECT COUNT(*) AS n FROM sessions WHERE local_date = ?', [input.localDate]);
      if (taken[0].n > 0) throw new DayAlreadyLoggedError(input.localDate);

      // §5.4 step 4 begins by running the simulation up to now, on the levels and
      // conditioning the hero had before this session.
      const simulated = await simulate(tx, this.clock, now);

      const track = (await tracksIn(tx)).find((t) => t.trackId === input.trackId);
      if (!track?.placedAt) throw new Error(`${input.trackId} is not placed`);
      const offer = offersFor(input.trackId, track.level).find((o) => o.tier === input.tier);
      if (!offer) throw new Error(`No ${input.tier} offer`);

      const baseBefore = await baseIn(tx);
      const session: Session = {
        id: this.clock.newId(),
        localDate: input.localDate,
        trackId: input.trackId,
        tier: input.tier,
        rungIndex: offer.rungIndex,
        levelAtSession: track.level,
        feel: input.feel,
        doneAt: now,
      };
      await tx.run(
        `INSERT INTO sessions (id, local_date, track_id, tier, rung_index, level_at_session, feel, done_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [session.id, session.localDate, session.trackId, session.tier, session.rungIndex, session.levelAtSession, session.feel, session.doneAt],
      );

      // §8.1: conditioning and tokens, and `last_session_at`, which restarts the drain's grace.
      const before = await heroIn(tx);
      const gearBefore = await gearIn(tx);
      const boons = await boonsIn(tx);
      const rewards = {
        conditioningBefore: before.conditioning,
        conditioningAfter: gainConditioning(before.conditioning, input.tier, boons.conditioningPct),
        tokens: SESSION_REWARDS[input.tier].tokens + boons.sessionTokens,
        gold: boons.sessionGold,
      };
      await tx.run('UPDATE hero SET conditioning = ?, tokens = tokens + ?, gold = gold + ?, last_session_at = ? WHERE id = 1', [
        rewards.conditioningAfter,
        rewards.tokens,
        rewards.gold,
        now,
      ]);

      // §9.1: the session's week, created on first need with the goal in force.
      await tx.run(
        `INSERT INTO weeks (week_start, goal, active_days, tier_points)
         VALUES (?, (SELECT weekly_goal FROM settings WHERE id = 1), 1, ?)
         ON CONFLICT (week_start) DO UPDATE SET active_days = active_days + 1, tier_points = tier_points + excluded.tier_points`,
        [weekStartOf(input.localDate), TIER_POINTS[input.tier]],
      );

      // §6.1: the window — this track, at this level, logged after its most recent level
      // change. A change is stamped with the `done_at` of the session that caused it, so
      // the strict `>` leaves that session out of the next window.
      const window = await windowOf(tx, input.trackId, track.level);
      const change = evaluateScaling(input.trackId, track.level, window, track.comebackPending);
      if (change) {
        await tx.run('UPDATE track_state SET level = ?, comeback_pending = 0, updated_at = ? WHERE track_id = ?', [change.to, now, input.trackId]);
        await insertChange(tx, this.clock, input.trackId, change.from, change.to, change.reason, session.id, now);
      }

      // §8.2: the Hard drop at the session's level, then the promotion drop at the new one,
      // from one rng seeded by the session id. The promotion's guaranteed upgrade compares
      // against the slot as the Hard drop left it.
      const rng = seededRng(session.id);
      const drops: Drop[] = [];
      if (input.tier === 'hard') drops.push(await dropItem(tx, this.clock, hardDrop(input.trackId, track.level, rng), session.id, now));
      if (change && isPromotion(change.reason)) {
        const slot = TRACKS[input.trackId].slot;
        const e = await equippedIn(tx, slot);
        drops.push(await dropItem(tx, this.clock, promotionDrop(input.trackId, change.to, e ? effectivePower(e) : 0, rng), session.id, now));
      }
      const { quests, gear } = await advanceQuests(tx, this.clock, session, { deed: input.deed ?? false, level: change?.to ?? track.level, tavernTokens: boons.questTokens }, now);
      drops.push(...gear);
      const base = await baseIn(tx);
      const power = {
        before: heroPower(baseBefore, gearBefore, before.conditioning),
        withoutDrops: heroPower(base, gearBefore, rewards.conditioningAfter),
        after: heroPower(base, await gearIn(tx), rewards.conditioningAfter),
      };

      const settings = await readSettings(tx);
      const available = await availableIn(tx, settings);
      const next = headAfterSession(settings?.nextTrackId ?? null, input.trackId, available);
      await tx.run('UPDATE settings SET next_track_id = ?, updated_at = ? WHERE id = 1', [next, now]);
      const training = (await tracksIn(tx)).find((t) => t.trackId === input.trackId)?.training ?? 0;
      const stop = input.yesterday ? null : await openStop(tx, session.id, now);
      return { session, change, nextTrackId: next, rewards, drops, power, training, quests, stop, simulated };
    });
  }

  /**
   * The week rollover (§9.2–9.3), on app open and after logging: closes every week that no
   * session can still join (`lastClosedWeek`), each exactly once, extending or resetting the
   * goal-exceed run, then unlocks any track the played weeks have reached, unplaced, with an
   * `unlock` journal entry. A week with no row counts as unplayed.
   */
  async closeWeeks(today: LocalDate): Promise<Rollover> {
    const now = this.clock.now();
    return this.db.transaction(async (tx) => {
      const [s] = await tx.all<{ goal_exceed_run: number; weeks_closed_through: string | null }>(
        'SELECT goal_exceed_run, weeks_closed_through FROM settings WHERE id = 1',
      );
      if (!s) return { closed: [], unlocked: [] };
      const yesterdayLogged = (await tx.all('SELECT 1 FROM sessions WHERE local_date = ?', [addDays(today, -1)])).length > 0;
      const last = lastClosedWeek(today, yesterdayLogged);
      const rows = new Map((await tx.all<WeekRow>('SELECT * FROM weeks')).map((r) => [r.week_start, toWeek(r)]));

      // Before the first rollover there is no marker: start from the oldest week on record.
      const oldest = [...rows.keys()].sort()[0];
      const start = s.weeks_closed_through ? addDays(s.weeks_closed_through, 7) : (oldest ?? addDays(last, 7));
      const closed = weeksBetween(start, last);
      let run = s.goal_exceed_run;
      for (const w of closed) run = nextGoalRun(run, rows.get(w) ?? null);
      const marker = s.weeks_closed_through && s.weeks_closed_through > last ? s.weeks_closed_through : last;
      await tx.run('UPDATE settings SET goal_exceed_run = ?, weeks_closed_through = ?, updated_at = ? WHERE id = 1', [run, marker, now]);

      const played = weeksPlayed([...rows.values()].filter((w) => w.weekStart <= marker));
      const existing = (await tx.all<{ track_id: string }>('SELECT track_id FROM track_state')).map((r) => r.track_id as TrackId);
      const unlocked = unlocksDue(played, existing);
      for (const trackId of unlocked) {
        await tx.run('INSERT INTO track_state (track_id, level, unlocked_at, updated_at) VALUES (?, 1, ?, ?)', [trackId, now, now]);
        const t = TRACKS[trackId];
        await tx.run("INSERT INTO journal (id, at, kind, payload) VALUES (?, ?, 'unlock', ?)", [
          this.clock.newId(),
          now,
          JSON.stringify({ trackId, stat: t.stat, slot: t.slot, weeksPlayed: played }),
        ]);
      }
      return { closed, unlocked };
    });
  }

  /** §9.1: closed weeks that met their goal and whose chest is unopened, oldest first. */
  async chests(): Promise<Chest[]> {
    const rows = await this.db.all<WeekRow>(
      `SELECT * FROM weeks
       WHERE week_start <= COALESCE((SELECT weeks_closed_through FROM settings WHERE id = 1), '')
         AND active_days >= goal AND chest_opened_at IS NULL
       ORDER BY week_start`,
    );
    return rows.map(toWeek).map((w) => ({ ...w, holds: chestReward(w) }));
  }

  /**
   * Opens a week's chest (§9.1), with `chest_opened_at` stamped. Writes a `chest` journal entry,
   * already seen, since the player opened it on Today.
   */
  async openChest(weekStart: LocalDate): Promise<ChestContents> {
    const now = this.clock.now();
    return this.db.transaction(async (tx) => {
      const [row] = await tx.all<WeekRow>(
        `SELECT * FROM weeks WHERE week_start = ? AND chest_opened_at IS NULL AND active_days >= goal
           AND week_start <= COALESCE((SELECT weeks_closed_through FROM settings WHERE id = 1), '')`,
        [weekStart],
      );
      if (!row) throw new Error(`No chest waiting for the week of ${weekStart}`);
      const reward = chestReward(toWeek(row));
      await tx.run('UPDATE hero SET tokens = tokens + ?, gold = gold + ? WHERE id = 1', [reward.tokens, reward.gold]);
      await tx.run('UPDATE weeks SET chest_opened_at = ? WHERE week_start = ?', [now, weekStart]);
      await tx.run("INSERT INTO journal (id, at, kind, payload, seen) VALUES (?, ?, 'chest', ?, 1)", [
        this.clock.newId(),
        now,
        JSON.stringify({ weekStart, activeDays: row.active_days, goal: row.goal, ...reward }),
      ]);
      return reward;
    });
  }

  /** The stops waiting on the road, the quests carried, and what the hero has prepared for the next boss (§7.8). */
  async road(): Promise<RoadState> {
    const rows = await this.db.all<StopRow>('SELECT * FROM road_stops ORDER BY opened_at, rowid');
    return {
      waiting: rows.filter((r) => r.answered_at === null).map(toStop),
      seen: rows.filter((r) => r.answered_at !== null && r.kind === 'landmark').map((r) => r.ref),
      preparations: await preparationsIn(this.db),
      quests: await questsIn(this.db),
      wardWasted: await wardWasted(this.db),
    };
  }

  /** Playtest mode's stop, without a session or a wait since the last. */
  async playtestStop(): Promise<RoadStop | null> {
    return this.db.transaction((tx) => openStop(tx, this.clock.newId(), this.clock.now(), true));
  }

  /** Takes one of the two quests a meeting offers (§7.8). */
  async takeQuest(stopId: string, choice: 0 | 1): Promise<Quest> {
    const now = this.clock.now();
    return this.db.transaction(async (tx) => {
      const row = await waitingStop(tx, stopId, 'meeting');
      if ((await questsIn(tx)).length >= MAX_QUESTS) throw new CannotStopError('Your hero carries a quest already');
      if (meetingOf(row.ref).choices[choice].gift.ward && (await wardWasted(tx))) throw new CannotStopError('A ward would be wasted now');
      await tx.run('UPDATE road_stops SET choice = ?, answered_at = ? WHERE id = ?', [choice, now, stopId]);
      return toQuest({ ...row, choice });
    });
  }

  /** Walks on past a landmark, or turns both quests down (§7.8): the stop is over, and gives nothing. */
  async passStop(stopId: string): Promise<void> {
    await this.db.run('UPDATE road_stops SET answered_at = ? WHERE id = ? AND answered_at IS NULL', [this.clock.now(), stopId]);
  }

  /**
   * Finishes a landmark's mini-game (§7.8) at a grade, and says what it gave: nothing at 0. A fine showing at
   * sparring also earns a lesson (§7.6), while there is anything left to learn. The journal entry is written already seen.
   */
  async finishLandmark(stopId: string, grade: StopGrade): Promise<LandmarkResult> {
    const now = this.clock.now();
    return this.db.transaction(async (tx) => {
      const row = await waitingStop(tx, stopId, 'landmark');
      const { name, game } = landmarkAt(row.ref);
      const preparation = grade ? prepared(game, grade) : null;
      if (preparation) await prepare(tx, preparation);
      const lesson = game === 'sparring' && grade === 2 && (await earnLesson(tx));
      await tx.run('UPDATE road_stops SET grade = ?, answered_at = ? WHERE id = ?', [grade || null, now, stopId]);
      await tx.run("INSERT INTO journal (id, at, kind, payload, seen) VALUES (?, ?, 'road_stop', ?, 1)", [
        this.clock.newId(),
        now,
        JSON.stringify({ stop: 'landmark', ref: row.ref, title: name, ...preparation, ...(lesson && { lesson }) }),
      ]);
      return { preparation, lesson };
    });
  }

  /** Lets a quest go unfinished (§7.8). Its place is free for another, and nothing is said of it. */
  async letQuestGo(questId: string): Promise<void> {
    await this.db.run("UPDATE road_stops SET choice = NULL WHERE id = ? AND kind = 'meeting' AND done_at IS NULL", [questId]);
  }

  /** §8.5: the week whose forge is lit on `today`, or null. Null without a smithy. */
  async forge(today: LocalDate): Promise<LocalDate | null> {
    return forgeIn(this.db, today);
  }

  /**
   * Works an item at the lit forge (§8.5), once for its week: a Masterwork tempers it for free, any
   * other finish pays a few effort tokens. Runs the simulation up to now first, as `equip`.
   */
  async useForge(itemId: string, finish: Finish, today: LocalDate): Promise<Forged> {
    const now = this.clock.now();
    return this.db.transaction(async (tx) => {
      const week = await forgeIn(tx, today);
      if (!week) throw new CannotForgeError('The forge is not lit');
      const item = await itemIn(tx, itemId);
      if (!canForge(item)) throw new CannotForgeError(`${item.name} is fully tempered`);
      await simulate(tx, this.clock, now);
      const tempers = item.tempers + (finish === 'masterwork' ? 1 : 0);
      const tokens = FORGE_TOKENS[finish];
      await tx.run('UPDATE items SET tempers = ? WHERE id = ?', [tempers, itemId]);
      await tx.run('UPDATE hero SET tokens = tokens + ? WHERE id = 1', [tokens]);
      await tx.run('UPDATE weeks SET forged_at = ? WHERE week_start = ?', [now, week]);
      await tx.run("INSERT INTO journal (id, at, kind, payload, seen) VALUES (?, ?, 'forge', ?, 1)", [
        this.clock.newId(),
        now,
        JSON.stringify({ weekStart: week, itemId, name: item.name, finish, power: item.power + tempers, tokens }),
      ]);
      return { item: { ...item, tempers }, finish, tokens };
    });
  }

  /** §9.2: the goal offer, standing from the fourth week running above the goal until answered. */
  async goalOffer(): Promise<GoalOffer | null> {
    const [s] = await this.db.all<{ goal_exceed_run: number; weekly_goal: number }>('SELECT goal_exceed_run, weekly_goal FROM settings WHERE id = 1');
    return s && goalOfferDue(s.goal_exceed_run, s.weekly_goal) ? { goal: s.weekly_goal, raiseTo: clampGoal(s.weekly_goal + 1) } : null;
  }

  /** §9.2: accepting raises the goal by one (from the week of `today`); either answer resets the run. */
  async answerGoalOffer(accept: boolean, today: LocalDate): Promise<void> {
    const offer = await this.goalOffer();
    if (offer && accept) await this.updateSettings({ weeklyGoal: offer.raiseTo }, today);
    await this.db.run('UPDATE settings SET goal_exceed_run = 0, updated_at = ? WHERE id = 1', [this.clock.now()]);
  }

  /** The newest weeks on record, newest first (Progress: active days against goal). */
  async weeks(limit = 8): Promise<Week[]> {
    const rows = await this.db.all<WeekRow>('SELECT * FROM weeks ORDER BY week_start DESC LIMIT ?', [limit]);
    return rows.map(toWeek);
  }

  /** Every item owned, by slot, oldest first. Only the player removes one (§8.4). */
  async items(): Promise<Item[]> {
    const rows = await this.db.all<ItemRow>('SELECT * FROM items ORDER BY slot, created_at, rowid');
    return rows.map(toItem);
  }

  /**
   * Equips an owned item by hand (§8.2), in place of whatever the slot held. The simulation
   * first runs up to now, so the hours before the change keep the gear they had.
   */
  async equip(itemId: string): Promise<Item> {
    const now = this.clock.now();
    return this.db.transaction(async (tx) => {
      await simulate(tx, this.clock, now);
      const item = await itemIn(tx, itemId);
      await tx.run('UPDATE items SET equipped = 0 WHERE slot = ? AND equipped = 1', [item.slot]);
      await tx.run('UPDATE items SET equipped = 1 WHERE id = ?', [itemId]);
      return { ...item, equipped: true };
    });
  }

  /**
   * Tempers an owned item (§8.3): +1 power for `3 × (tempers + 1)` effort tokens, less what the
   * smithy takes off, five times at most. Only tokens pay; gold never does. Runs the simulation up to now first, as `equip`.
   */
  async temper(itemId: string): Promise<{ readonly item: Item; readonly tokens: number }> {
    const now = this.clock.now();
    return this.db.transaction(async (tx) => {
      await simulate(tx, this.clock, now);
      const item = await itemIn(tx, itemId);
      const cost = temperCost(item.tempers, (await boonsIn(tx)).temperOff);
      if (cost === null) throw new CannotTemperError(`${item.name} is fully tempered`);
      const [hero] = await tx.all<{ tokens: number }>('SELECT tokens FROM hero WHERE id = 1');
      if (!hero || hero.tokens < cost) throw new CannotTemperError(`Tempering costs ${cost} effort tokens`);
      await tx.run('UPDATE hero SET tokens = tokens - ? WHERE id = 1', [cost]);
      await tx.run('UPDATE items SET tempers = tempers + 1, tokens_spent = tokens_spent + ? WHERE id = ?', [cost, itemId]);
      return { item: { ...item, tempers: item.tempers + 1, tokensSpent: item.tokensSpent + cost }, tokens: hero.tokens - cost };
    });
  }

  /**
   * Lets owned items go (§8.4), all or none: their rows are deleted and every token spent
   * tempering them comes back. An equipped item is refused, so power never changes here. The
   * `item` journal entries stay: they are the history of what was found.
   */
  async letGo(itemIds: readonly string[]): Promise<{ readonly refunded: number; readonly tokens: number }> {
    return this.db.transaction(async (tx) => {
      let refunded = 0;
      for (const id of new Set(itemIds)) {
        const item = await itemIn(tx, id);
        if (item.equipped) throw new CannotLetGoError(`${item.name} is equipped`);
        refunded += item.tokensSpent;
        await tx.run('DELETE FROM items WHERE id = ?', [id]);
      }
      await tx.run('UPDATE hero SET tokens = tokens + ? WHERE id = 1', [refunded]);
      const [hero] = await tx.all<{ tokens: number }>('SELECT tokens FROM hero WHERE id = 1');
      return { refunded, tokens: hero?.tokens ?? 0 };
    });
  }

  /**
   * Hard sessions rated "About right" still needed for this track's next level (§6.2 rule 2,
   * with the window sliding), or null at the ceiling or for an unplaced track.
   */
  async promotionOutlook(trackId: TrackId): Promise<number | null> {
    const [row] = await this.db.all<TrackRow>('SELECT * FROM track_state WHERE track_id = ?', [trackId]);
    if (!row?.placed_at) return null;
    return hardDaysToPromote(trackId, row.level, await windowOf(this.db, trackId, row.level));
  }

  /**
   * What the next unbeaten boss demands besides power (§7.7), each against the track's level now.
   * Empty before first run, once the Dragon has fallen, and before the hero reaches the zone.
   */
  async demands(): Promise<Demand[]> {
    return demandsIn(this.db);
  }

  /** Null until first run has written the hero. */
  async hero(): Promise<Hero | null> {
    const [r] = await this.db.all<HeroRow>('SELECT * FROM hero WHERE id = 1');
    return r ? toHero(r) : null;
  }

  /** `G` (§7.1): the equipped items' power plus tempers. */
  async gear(): Promise<number> {
    return gearIn(this.db);
  }

  /**
   * Runs the simulation up to now (§7.3: app start, resume, the Hero tab opening) and
   * writes the hero and the journal entries it produced, in one transaction.
   */
  async catchUp(): Promise<Simulated> {
    const now = this.clock.now();
    return this.db.transaction((tx) => simulate(tx, this.clock, now));
  }

  /**
   * The player has won the duel with boss `zone` (§7.6). Refused unless the hero was camped
   * before it with the power to face it. Runs the simulation up to now first, as `equip`, then
   * clears the boss and moves the hero on, gives its relic (§3.6), put on if the hero wears none,
   * and the village's festival gold (§3.5). Landmarks not visited are behind the hero then, so a stop
   * still waiting at one goes (§7.8). The journal entries are written already seen: the
   * player was there.
   */
  async defeatBoss(zone: number): Promise<BossWin> {
    const now = this.clock.now();
    return this.db.transaction(async (tx) => {
      const before = await heroIn(tx);
      if (before.bossBlockedK !== zone || before.zone !== zone) throw new CannotFightError(`The hero is not at boss ${zone}`);
      const power = heroPower(await baseIn(tx), await gearIn(tx), before.conditioning);
      if (!canFace(zone, power)) throw new CannotFightError(`Power ${power} is not enough to face boss ${zone}`);
      const unmet = (await demandsIn(tx)).filter((d) => !d.met);
      if (unmet.length) throw new CannotFightError(`Boss ${zone} still demands ${unmet.map((d) => `${d.stat} ${d.target}`).join(' and ')}`);

      await simulate(tx, this.clock, now);
      const { state, events } = defeatBoss(await heroIn(tx), zone, now);
      await writeHero(tx, state);
      const gold = festivalGold(zone, await villageIn(tx));
      const worn = before.wornRelic === null;
      await tx.run('UPDATE hero SET gold = gold + ?, worn_relic = COALESCE(worn_relic, ?) WHERE id = 1', [gold, zone]);
      const told = events.map((e) => (e.kind === 'boss_cleared' ? { ...e, relic: RELICS[zone - 1].name, festivalGold: gold } : e));
      await writeEvents(tx, this.clock, told, true);
      await setDemands(tx);
      await tx.run("DELETE FROM road_stops WHERE kind = 'landmark' AND answered_at IS NULL");
      return { hero: await heroIn(tx), relic: { zone, worn }, festivalGold: gold };
    });
  }

  /** The whole journal, newest first, at most `limit` entries. */
  async journal(limit = 50): Promise<JournalEntry[]> {
    const rows = await this.db.all<JournalRow>('SELECT * FROM journal ORDER BY at DESC, rowid DESC LIMIT ?', [limit]);
    return rows.map(toEntry);
  }

  /** Every journal entry of the given kinds, oldest first (the road's scenes, §12). */
  async journalOf(kinds: readonly string[]): Promise<JournalEntry[]> {
    if (kinds.length === 0) return [];
    const rows = await this.db.all<JournalRow>(`SELECT * FROM journal WHERE kind IN (${kinds.map(() => '?').join(', ')}) ORDER BY at, rowid`, [...kinds]);
    return rows.map(toEntry);
  }

  /**
   * §6.4, run on app open and resume. Returns true if a comeback was applied. Only tracks
   * whose level actually drops get `comeback_pending`, so a track already at rung 1 is not
   * promoted back above where it was (DECISIONS.md).
   */
  async applyComeback(today: LocalDate): Promise<boolean> {
    const now = this.clock.now();
    return this.db.transaction(async (tx) => {
      const newest = await tx.all<{ local_date: string; done_at: string }>(
        'SELECT local_date, done_at FROM sessions ORDER BY local_date DESC, done_at DESC LIMIT 1',
      );
      if (!newest[0]) return false;
      const applied = await tx.all<{ n: number }>("SELECT COUNT(*) AS n FROM journal WHERE kind = 'comeback' AND at > ?", [newest[0].done_at]);
      if (!comebackDue(newest[0].local_date, today, applied[0].n > 0)) return false;

      const tracks = (await tracksIn(tx)).filter((t) => t.placedAt !== null);
      for (const t of tracks) {
        const to = clampLevel(t.trackId, t.level - 1);
        if (to === t.level) continue;
        await tx.run('UPDATE track_state SET level = ?, comeback_pending = 1, updated_at = ? WHERE track_id = ?', [to, now, t.trackId]);
        await insertChange(tx, this.clock, t.trackId, t.level, to, 'comeback', null, now);
      }
      await tx.run("INSERT INTO journal (id, at, kind, payload) VALUES (?, ?, 'comeback', ?)", [
        this.clock.newId(),
        now,
        JSON.stringify({ message: 'Welcome back. Your tasks are a little lighter for now.' }),
      ]);
      return true;
    });
  }

  /** Unseen entries, oldest first (rowid breaks ties between events of the same hour). */
  async unseenJournal(kind?: string): Promise<JournalEntry[]> {
    const rows = await this.db.all<JournalRow>(
      kind ? 'SELECT * FROM journal WHERE seen = 0 AND kind = ? ORDER BY at, rowid' : 'SELECT * FROM journal WHERE seen = 0 ORDER BY at, rowid',
      kind ? [kind] : [],
    );
    return rows.map(toEntry);
  }

  async markSeen(ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.db.run(`UPDATE journal SET seen = 1 WHERE id IN (${ids.map(() => '?').join(', ')})`, [...ids]);
  }
}

interface WeekRow {
  week_start: string;
  goal: number;
  active_days: number;
  tier_points: number;
  chest_opened_at: string | null;
  forged_at: string | null;
}

const toWeek = (r: WeekRow): Week => ({
  weekStart: r.week_start,
  goal: r.goal,
  activeDays: r.active_days,
  tierPoints: r.tier_points,
  chestOpenedAt: r.chest_opened_at,
});

interface JournalRow {
  id: string;
  at: string;
  kind: string;
  payload: string;
}

const toEntry = (r: JournalRow): JournalEntry => ({ id: r.id, at: r.at, kind: r.kind, payload: JSON.parse(r.payload) as Record<string, unknown> });

async function villageIn(ex: SqlExecutor): Promise<Built[]> {
  const rows = await ex.all<{ building_id: string; built_at: string; level: number }>('SELECT * FROM village ORDER BY built_at, rowid');
  return rows.map((r) => ({ buildingId: r.building_id as BuildingId, level: r.level, builtAt: r.built_at }));
}

async function boonsIn(ex: SqlExecutor): Promise<Boons> {
  const [h] = await ex.all<{ worn_relic: number | null }>('SELECT worn_relic FROM hero WHERE id = 1');
  return boonsOf(await villageIn(ex), h?.worn_relic ?? null);
}

async function movesIn(ex: SqlExecutor): Promise<Moves> {
  const rows = await ex.all<{ move_id: MoveId; rank: Rank }>('SELECT move_id, rank FROM duel_moves');
  const [h] = await ex.all<{ duel_move: MoveId; lessons: number }>('SELECT duel_move, lessons FROM hero WHERE id = 1');
  return { ranks: ranksOf(rows.map((r) => ({ id: r.move_id, rank: r.rank }))), chosen: h?.duel_move ?? 'great', lessons: h?.lessons ?? 0 };
}

/** False, and nothing earned, once every move is as good as it gets. */
async function earnLesson(ex: SqlExecutor): Promise<boolean> {
  const { ranks, lessons } = await movesIn(ex);
  if (!roomToLearn(ranks, lessons)) return false;
  await ex.run('UPDATE hero SET lessons = lessons + 1 WHERE id = 1');
  return true;
}

interface StopRow {
  id: string;
  opened_at: string;
  zone: number;
  kind: StopKind;
  ref: string;
  choice: number | null;
  answered_at: string | null;
  progress: number;
  done_at: string | null;
}

const toStop = (r: StopRow): RoadStop => ({ id: r.id, zone: r.zone, kind: r.kind, ref: r.ref });
const toQuest = (r: StopRow): Quest => ({ id: r.id, zone: r.zone, ref: r.ref, choice: r.choice === 1 ? 1 : 0, progress: r.progress });

/**
 * §7.8: the stop a session opens: the landmark the hero has come to, or somebody with a quest when one
 * is due (`force`: due or not, for playtest mode). The meeting is seeded by the stop's id, so the same
 * session always meets the same.
 */
async function openStop(ex: SqlExecutor, id: string, now: string, force = false): Promise<RoadStop | null> {
  const hero = await heroIn(ex);
  const rows = await ex.all<StopRow>('SELECT * FROM road_stops ORDER BY opened_at DESC, rowid DESC');
  let kind: StopKind = 'landmark';
  let ref = landmarkReached(hero, rows.filter((r) => r.kind === 'landmark').map((r) => r.ref));
  if (!ref) {
    const met = rows.filter((r) => r.kind === 'meeting');
    const waiting = met.some((r) => r.answered_at === null);
    if (!force && !meetingDue({ waiting, quests: (await questsIn(ex)).length, lastMetAt: met[0]?.opened_at ?? null }, now)) return null;
    kind = 'meeting';
    ref = drawMeeting(met.map((r) => ({ ref: r.ref, choice: r.choice, done: r.done_at !== null })), await availableIn(ex, await readSettings(ex)), seededRng(`road-${id}`));
  }
  const stop: RoadStop = { id, zone: hero.zone, kind, ref };
  await ex.run('INSERT INTO road_stops (id, opened_at, zone, kind, ref) VALUES (?, ?, ?, ?, ?)', [id, now, stop.zone, stop.kind, stop.ref]);
  return stop;
}

async function waitingStop(ex: SqlExecutor, id: string, kind: StopKind): Promise<StopRow> {
  const [row] = await ex.all<StopRow>('SELECT * FROM road_stops WHERE id = ? AND kind = ? AND answered_at IS NULL', [id, kind]);
  if (!row) throw new CannotStopError('That stop is behind you already');
  return row;
}

/** The quests the hero carries, oldest first. */
async function questsIn(ex: SqlExecutor): Promise<Quest[]> {
  const rows = await ex.all<StopRow>("SELECT * FROM road_stops WHERE kind = 'meeting' AND choice IS NOT NULL AND done_at IS NULL ORDER BY answered_at, rowid");
  return rows.map(toQuest);
}

/** §7.8: a ward is for the next boss, and one at most. */
async function wardWasted(ex: SqlExecutor): Promise<RoadState['wardWasted']> {
  if ((await heroIn(ex)).bossesCleared >= ZONES.length) return 'no boss';
  const held = (await preparationsIn(ex)).some((p) => p.kind === 'ward');
  const coming = (await questsIn(ex)).some((q) => meetingOf(q.ref).choices[q.choice].gift.ward);
  return held || coming ? 'held' : null;
}

/** §7.8: counts a session toward each quest it helps, and pays any it finishes, with a journal entry, already seen. */
async function advanceQuests(
  ex: SqlExecutor,
  clock: Clock,
  session: Session,
  on: { readonly deed: boolean; readonly level: number; readonly tavernTokens: number },
  now: string,
): Promise<{ quests: QuestStep[]; gear: Drop[] }> {
  const steps: QuestStep[] = [];
  const gear: Drop[] = [];
  for (const q of await questsIn(ex)) {
    const { title, choices } = meetingOf(q.ref);
    const { text, goal, gift } = choices[q.choice];
    if (!countsToward(goal, { ...session, deed: on.deed })) continue;
    const quest = { ...q, progress: q.progress + 1 };
    const done = quest.progress >= goal.count;
    // A ward earned after the last boss has nobody to be for, and a lesson nothing left to teach: tokens instead.
    const wasted = done && ((gift.ward && (await heroIn(ex)).bossesCleared >= ZONES.length) || (gift.lesson && !(await earnLesson(ex))));
    const reward = done ? questReward(wasted ? { tokens: 4 } : gift, q.zone, on.tavernTokens) : null;
    await ex.run('UPDATE road_stops SET progress = ?, done_at = ? WHERE id = ?', [quest.progress, reward ? now : null, q.id]);
    if (reward) {
      await ex.run('UPDATE hero SET tokens = tokens + ?, gold = gold + ? WHERE id = 1', [reward.tokens, reward.gold]);
      if (reward.ward) await prepare(ex, { kind: 'ward', amount: 1 });
      if (reward.gear) gear.push(await dropItem(ex, clock, questDrop(session.trackId, on.level, seededRng(`quest-${q.id}`)), session.id, now));
      await ex.run("INSERT INTO journal (id, at, kind, payload, seen) VALUES (?, ?, 'road_stop', ?, 1)", [
        clock.newId(),
        now,
        JSON.stringify({ stop: 'quest', ref: q.ref, title, choice: text, ...reward }),
      ]);
    }
    steps.push({ quest, reward });
  }
  return { quests: steps, gear };
}

/** What the hero has prepared for the next boss, in a steady order. */
async function preparationsIn(ex: SqlExecutor): Promise<Preparation[]> {
  const rows = await ex.all<{ kind: PreparationKind; amount: number }>(
    'SELECT kind, amount FROM preparations WHERE zone = (SELECT bosses_cleared + 1 FROM hero WHERE id = 1) ORDER BY kind',
  );
  return rows.map((r) => ({ kind: r.kind, amount: r.amount }));
}

async function prepare(ex: SqlExecutor, p: Preparation): Promise<void> {
  await ex.run('INSERT OR REPLACE INTO preparations (zone, kind, amount) VALUES ((SELECT bosses_cleared + 1 FROM hero WHERE id = 1), ?, ?)', [p.kind, p.amount]);
}

/** Every track unlocked, with its training (§7.1): the sessions at its level since its most recent change, as §6.1's window. */
async function tracksIn(ex: SqlExecutor): Promise<TrackState[]> {
  const rows = await ex.all<TrackRow>('SELECT * FROM track_state');
  const logged = await ex.all<{ track_id: string; tier: Tier }>(
    `SELECT s.track_id, s.tier FROM sessions s JOIN track_state t ON t.track_id = s.track_id AND t.level = s.level_at_session
     WHERE s.done_at > COALESCE((SELECT MAX(c.at) FROM level_changes c WHERE c.track_id = s.track_id), '')`,
  );
  return rows.map((r) => toTrack(r, trainingOf(logged.filter((s) => s.track_id === r.track_id).map((s) => s.tier))));
}

/** `base` (§7.1), from the placed tracks. */
async function baseIn(ex: SqlExecutor): Promise<number> {
  return basePower((await tracksIn(ex)).filter((t) => t.placedAt !== null));
}

async function forgeIn(ex: SqlExecutor, today: LocalDate): Promise<LocalDate | null> {
  if (!(await villageIn(ex)).some((b) => b.buildingId === 'smithy')) return null;
  const rows = await ex.all<WeekRow>('SELECT * FROM weeks WHERE week_start >= ?', [addDays(weekStartOf(today), -7)]);
  return forgeLit(rows.map((r) => ({ ...toWeek(r), forgedAt: r.forged_at })), today);
}

async function gearIn(ex: SqlExecutor): Promise<number> {
  const [r] = await ex.all<{ g: number }>('SELECT COALESCE(SUM(power + tempers), 0) AS g FROM items WHERE equipped = 1');
  return r?.g ?? 0;
}

interface ItemRow {
  id: string;
  slot: Slot;
  name: string;
  rarity: Rarity;
  power: number;
  tempers: number;
  tokens_spent: number;
  source: DropSource;
  session_id: string;
  equipped: number;
  created_at: string;
}

const toItem = (r: ItemRow): Item => ({
  id: r.id,
  slot: r.slot,
  name: r.name,
  rarity: r.rarity,
  power: r.power,
  tempers: r.tempers,
  tokensSpent: r.tokens_spent,
  source: r.source,
  sessionId: r.session_id,
  equipped: r.equipped === 1,
  createdAt: r.created_at,
});

async function itemIn(ex: SqlExecutor, itemId: string): Promise<Item> {
  const [r] = await ex.all<ItemRow>('SELECT * FROM items WHERE id = ?', [itemId]);
  if (!r) throw new Error(`No item ${itemId}`);
  return toItem(r);
}

async function equippedIn(ex: SqlExecutor, slot: Slot): Promise<Item | null> {
  const [r] = await ex.all<ItemRow>('SELECT * FROM items WHERE slot = ? AND equipped = 1 ORDER BY rowid DESC LIMIT 1', [slot]);
  return r ? toItem(r) : null;
}

/**
 * Stores a drop and auto-equips it if it beats the slot (§8.2); the item it replaces stays
 * owned. Writes an `item` journal entry, already seen: the reward screen reveals the drop
 * itself, so "While you were away" doesn't list it twice.
 */
async function dropItem(ex: SqlExecutor, clock: Clock, drop: NewItem, sessionId: string, now: string): Promise<Drop> {
  const previous = await equippedIn(ex, drop.slot);
  const equipped = autoEquips(drop.power, previous ? effectivePower(previous) : null);
  if (equipped) await ex.run('UPDATE items SET equipped = 0 WHERE slot = ? AND equipped = 1', [drop.slot]);
  const item: Item = { ...drop, id: clock.newId(), tempers: 0, tokensSpent: 0, sessionId, equipped, createdAt: now };
  await ex.run(
    `INSERT INTO items (id, slot, name, rarity, power, tempers, source, session_id, equipped, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
    [item.id, item.slot, item.name, item.rarity, item.power, item.source, sessionId, equipped ? 1 : 0, now],
  );
  await ex.run("INSERT INTO journal (id, at, kind, payload, seen) VALUES (?, ?, 'item', ?, 1)", [
    clock.newId(),
    now,
    JSON.stringify({ itemId: item.id, name: item.name, rarity: item.rarity, power: item.power, slot: item.slot, source: item.source, equipped }),
  ]);
  return { item, previous };
}

/**
 * §7.3: advances the hero from `sim_at` to `until` on the current levels, gear and
 * conditioning, then writes the hero row and one journal row per event. Before first run
 * there is no hero, and nothing runs.
 */
async function simulate(ex: SqlExecutor, clock: Clock, until: string): Promise<Simulated> {
  const [row] = await ex.all<HeroRow>('SELECT * FROM hero WHERE id = 1');
  if (!row) return { steps: 0, events: [], from: null, to: null };
  const from = { zone: row.zone, position: row.position };
  const tracks = await tracksIn(ex);
  const base = basePower(tracks.filter((t) => t.placedAt !== null));
  const gear = await gearIn(ex);
  const walkLevel = tracks.find((t) => t.trackId === 'walk')?.level ?? 1;

  const { graceDays } = await boonsIn(ex);

  const result = advance(toHero(row), { walkLevel, power: (c) => heroPower(base, gear, c), graceDays }, until);
  const s = result.state;
  const outcome = { steps: result.steps, events: result.events, from, to: { zone: s.zone, position: s.position } };
  if (result.steps > 0) {
    await writeHero(ex, s);
    await writeEvents(ex, clock, result.events, false);
  }
  await setDemands(ex);
  return outcome;
}

/**
 * §7.7: once the hero has reached the zone of the next unbeaten boss, writes that boss's targets
 * from the placed tracks' levels now, once. Runs after anything that can move the hero on.
 */
async function setDemands(ex: SqlExecutor): Promise<void> {
  const [h] = await ex.all<{ frontier_zone: number; bosses_cleared: number; demands_for: number }>(
    'SELECT frontier_zone, bosses_cleared, demands_for FROM hero WHERE id = 1',
  );
  if (!h) return;
  const k = h.bosses_cleared + 1;
  if (k > ZONES.length || h.frontier_zone < k || h.demands_for >= k) return;
  const placed = await ex.all<TrackRow>('SELECT * FROM track_state WHERE placed_at IS NOT NULL');
  for (const d of demandTargets(k, new Map(placed.map((t) => [t.track_id as TrackId, t.level])))) {
    await ex.run('INSERT OR REPLACE INTO boss_demands (zone, track_id, target) VALUES (?, ?, ?)', [k, d.trackId, d.target]);
  }
  await ex.run('UPDATE hero SET demands_for = ? WHERE id = 1', [k]);
}

async function demandsIn(ex: SqlExecutor): Promise<Demand[]> {
  const [h] = await ex.all<{ bosses_cleared: number }>('SELECT bosses_cleared FROM hero WHERE id = 1');
  if (!h) return [];
  const rows = await ex.all<{ track_id: string; target: number }>('SELECT track_id, target FROM boss_demands WHERE zone = ? ORDER BY rowid', [h.bosses_cleared + 1]);
  const tracks = await ex.all<TrackRow>('SELECT * FROM track_state');
  const levels = new Map(tracks.map((t) => [t.track_id as TrackId, t.level]));
  const statuses = demandStatus(rows.map((r) => ({ trackId: r.track_id as TrackId, target: r.target })), levels);
  return Promise.all(
    statuses.map(async (d) => ({
      ...d,
      hardDays: d.met ? null : hardDaysToPromote(d.trackId, d.level, await windowOf(ex, d.trackId, d.level)),
    })),
  );
}

async function heroIn(ex: SqlExecutor): Promise<Hero> {
  const [r] = await ex.all<HeroRow>('SELECT * FROM hero WHERE id = 1');
  if (!r) throw new Error('The hero does not exist yet');
  return toHero(r);
}

/** Every column but the tokens and the relic, which the simulation never touches. */
async function writeHero(ex: SqlExecutor, s: HeroState): Promise<void> {
  await ex.run(
    `UPDATE hero SET conditioning = ?, zone = ?, position = ?, frontier_zone = ?, bosses_cleared = ?,
       boss_blocked_k = ?, gold = ?, sim_at = ? WHERE id = 1`,
    [s.conditioning, s.zone, s.position, s.frontierZone, s.bossesCleared, s.bossBlockedK, s.gold, s.simAt],
  );
}

async function writeEvents(ex: SqlExecutor, clock: Clock, events: readonly (SimEvent & Record<string, unknown>)[], seen: boolean): Promise<void> {
  for (const { kind, at, ...payload } of events) {
    await ex.run('INSERT INTO journal (id, at, kind, payload, seen) VALUES (?, ?, ?, ?, ?)', [clock.newId(), at, kind, JSON.stringify(payload), seen ? 1 : 0]);
  }
}

/**
 * §6.1: the window — this track, at this level, logged after its most recent level change,
 * newest first, at most 6. A change is stamped with the `done_at` of the session that caused
 * it, so the strict `>` leaves that session out of the next window.
 */
function windowOf(ex: SqlExecutor, trackId: TrackId, level: number): Promise<WindowSession[]> {
  return ex.all<WindowSession>(
    `SELECT tier, feel FROM sessions
     WHERE track_id = ? AND level_at_session = ?
       AND done_at > COALESCE((SELECT MAX(at) FROM level_changes WHERE track_id = ?), '')
     ORDER BY done_at DESC LIMIT ?`,
    [trackId, level, trackId, WINDOW_SIZE],
  );
}

async function readSettings(ex: SqlExecutor): Promise<Settings | null> {
  const [r] = await ex.all<SettingsRow>('SELECT * FROM settings WHERE id = 1');
  if (!r) return null;
  let owned: string[] = [];
  try {
    owned = JSON.parse(r.equipment_owned) as string[];
  } catch {
    // A value this version cannot read means no equipment, which is v1's only state anyway.
  }
  return {
    heroName: r.hero_name,
    notifyTime: r.notify_time,
    weeklyGoal: r.weekly_goal,
    equipmentOwned: owned,
    nextTrackId: (r.next_track_id as TrackId | null) ?? null,
  };
}

async function availableIn(ex: SqlExecutor, settings: Settings | null): Promise<TrackId[]> {
  const rows = await ex.all<TrackRow>('SELECT * FROM track_state');
  return availableTracks(
    rows.map((r) => ({ trackId: r.track_id as TrackId, unlocked: true, placed: r.placed_at !== null })),
    settings?.equipmentOwned ?? [],
  );
}

async function place(ex: SqlExecutor, clock: Clock, trackId: TrackId, chosenIndex: number | null, now: string): Promise<number> {
  if (!TRACKS[trackId]) throw new Error(`Unknown track ${trackId}`);
  const level = placementLevel(trackId, chosenIndex);
  await ex.run('UPDATE track_state SET level = ?, placed_at = ?, comeback_pending = 0, updated_at = ? WHERE track_id = ?', [
    level,
    now,
    now,
    trackId,
  ]);
  await insertChange(ex, clock, trackId, null, level, 'placement', null, now);
  return level;
}

async function insertChange(
  ex: SqlExecutor,
  clock: Clock,
  trackId: TrackId,
  from: number | null,
  to: number,
  reason: ChangeReason,
  sessionId: string | null,
  at: string,
): Promise<void> {
  await ex.run('INSERT INTO level_changes (id, track_id, from_level, to_level, reason, session_id, at) VALUES (?, ?, ?, ?, ?, ?, ?)', [
    clock.newId(),
    trackId,
    from,
    to,
    reason,
    sessionId,
    at,
  ]);
}
