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
 * The week (§5.4 step 4) joins the same transaction in Phase 4.
 */

import { STARTING_TRACKS, TRACKS, type Rarity, type Slot, type TrackId } from '@metrum/fit-for-the-realm-content';
import {
  advance,
  autoEquips,
  availableTracks,
  basePower,
  clampLevel,
  comebackDue,
  dueTrack,
  effectivePower,
  evaluateScaling,
  gainConditioning,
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
export interface Hero extends HeroState {
  readonly tokens: number;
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
  /** §8.1, without the week (Phase 4). */
  readonly rewards: { readonly conditioningBefore: number; readonly conditioningAfter: number; readonly tokens: number };
  /** §8.2: the Hard drop, then the promotion drop; empty for an Easy or Medium that didn't promote. */
  readonly drops: readonly Drop[];
  /**
   * The hero's power after this session, without and with its drops (same levels and
   * conditioning), so the reward screen can say what the gear did.
   */
  readonly power: { readonly withoutDrops: number; readonly after: number };
  /** The catch-up that ran before the session (§5.4 step 4). */
  readonly simulated: Simulated;
}

/** Tempering refused: the item is at five tempers, or the tokens don't cover the cost (§8.3). */
export class CannotTemperError extends Error {}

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

const toTrack = (r: TrackRow): TrackState => ({
  trackId: r.track_id as TrackId,
  level: r.level,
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

  async updateSettings(change: Partial<Pick<Settings, 'heroName' | 'notifyTime' | 'weeklyGoal'>>): Promise<Settings> {
    const fields: [string, string | number | undefined][] = [
      ['hero_name', change.heroName === undefined ? undefined : heroNameOf(change.heroName) || undefined],
      ['notify_time', change.notifyTime],
      ['weekly_goal', change.weeklyGoal === undefined ? undefined : Math.max(1, Math.min(7, Math.round(change.weeklyGoal)))],
    ];
    const set = fields.filter((f): f is [string, string | number] => f[1] !== undefined);
    if (set.length) {
      await this.db.run(`UPDATE settings SET ${set.map(([c]) => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = 1`, [
        ...set.map(([, v]) => v),
        this.clock.now(),
      ]);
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
    });
  }

  /**
   * Reset progress (§11 Settings): back to the end of first run, keeping the settings (hero
   * name, reminder, weekly goal) and each starting track's most recent placement. Everything
   * earned since goes, in one transaction: sessions, level changes, items, journal, weeks,
   * the village, unlocked tracks, and the hero, who starts again at floor 1. The rotation head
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
      for (const table of ['items', 'level_changes', 'sessions', 'journal', 'weeks', 'village', 'hero', 'track_state']) {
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
      await tx.run('UPDATE settings SET next_track_id = ?, goal_exceed_run = 0, updated_at = ? WHERE id = 1', [STARTING_TRACKS[0], now]);
    });
  }

  async tracks(): Promise<TrackState[]> {
    const rows = await this.db.all<TrackRow>('SELECT * FROM track_state');
    return rows.map(toTrack);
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
   * one transaction. The offer is taken from the track's current level.
   */
  async logSession(input: { localDate: LocalDate; trackId: TrackId; tier: Tier; feel: Feel }): Promise<LogResult> {
    const now = this.clock.now();
    return this.db.transaction(async (tx) => {
      const taken = await tx.all<{ n: number }>('SELECT COUNT(*) AS n FROM sessions WHERE local_date = ?', [input.localDate]);
      if (taken[0].n > 0) throw new DayAlreadyLoggedError(input.localDate);

      // §5.4 step 4 begins by running the simulation up to now, on the levels and
      // conditioning the hero had before this session.
      const simulated = await simulate(tx, this.clock, now);

      const [track] = (await tx.all<TrackRow>('SELECT * FROM track_state WHERE track_id = ?', [input.trackId])).map(toTrack);
      if (!track?.placedAt) throw new Error(`${input.trackId} is not placed`);
      const offer = offersFor(input.trackId, track.level).find((o) => o.tier === input.tier);
      if (!offer) throw new Error(`No ${input.tier} offer`);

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
      const [before] = await tx.all<{ conditioning: number }>('SELECT conditioning FROM hero WHERE id = 1');
      if (!before) throw new Error('The hero does not exist yet');
      const rewards = {
        conditioningBefore: before.conditioning,
        conditioningAfter: gainConditioning(before.conditioning, input.tier),
        tokens: SESSION_REWARDS[input.tier].tokens,
      };
      await tx.run('UPDATE hero SET conditioning = ?, tokens = tokens + ?, last_session_at = ? WHERE id = 1', [
        rewards.conditioningAfter,
        rewards.tokens,
        now,
      ]);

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
      const gearBefore = await gearIn(tx);
      const rng = seededRng(session.id);
      const drops: Drop[] = [];
      if (input.tier === 'hard') drops.push(await dropItem(tx, this.clock, hardDrop(input.trackId, track.level, rng), session.id, now));
      if (change && isPromotion(change.reason)) {
        const slot = TRACKS[input.trackId].slot;
        const e = await equippedIn(tx, slot);
        drops.push(await dropItem(tx, this.clock, promotionDrop(input.trackId, change.to, e ? effectivePower(e) : 0, rng), session.id, now));
      }
      const placed = await tx.all<{ level: number }>('SELECT level FROM track_state WHERE placed_at IS NOT NULL');
      const base = basePower(placed.map((t) => t.level));
      const power = {
        withoutDrops: heroPower(base, gearBefore, rewards.conditioningAfter),
        after: heroPower(base, await gearIn(tx), rewards.conditioningAfter),
      };

      const settings = await readSettings(tx);
      const available = await availableIn(tx, settings);
      const next = headAfterSession(settings?.nextTrackId ?? null, input.trackId, available);
      await tx.run('UPDATE settings SET next_track_id = ?, updated_at = ? WHERE id = 1', [next, now]);
      return { session, change, nextTrackId: next, rewards, drops, power, simulated };
    });
  }

  /** Every item owned (§4: never deleted), by slot, oldest first. */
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
   * Tempers an owned item (§8.3): +1 power for `3 × (tempers + 1)` effort tokens, five times
   * at most. Only tokens pay; gold never does. Runs the simulation up to now first, as `equip`.
   */
  async temper(itemId: string): Promise<{ readonly item: Item; readonly tokens: number }> {
    const now = this.clock.now();
    return this.db.transaction(async (tx) => {
      await simulate(tx, this.clock, now);
      const item = await itemIn(tx, itemId);
      const cost = temperCost(item.tempers);
      if (cost === null) throw new CannotTemperError(`${item.name} is fully tempered`);
      const [hero] = await tx.all<{ tokens: number }>('SELECT tokens FROM hero WHERE id = 1');
      if (!hero || hero.tokens < cost) throw new CannotTemperError(`Tempering costs ${cost} effort tokens`);
      await tx.run('UPDATE hero SET tokens = tokens - ? WHERE id = 1', [cost]);
      await tx.run('UPDATE items SET tempers = tempers + 1 WHERE id = ?', [itemId]);
      return { item: { ...item, tempers: item.tempers + 1 }, tokens: hero.tokens - cost };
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

  /** The whole journal, newest first, at most `limit` entries. */
  async journal(limit = 50): Promise<JournalEntry[]> {
    const rows = await this.db.all<JournalRow>('SELECT * FROM journal ORDER BY at DESC, rowid DESC LIMIT ?', [limit]);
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

      const tracks = (await tx.all<TrackRow>('SELECT * FROM track_state WHERE placed_at IS NOT NULL')).map(toTrack);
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

interface JournalRow {
  id: string;
  at: string;
  kind: string;
  payload: string;
}

const toEntry = (r: JournalRow): JournalEntry => ({ id: r.id, at: r.at, kind: r.kind, payload: JSON.parse(r.payload) as Record<string, unknown> });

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
  const item: Item = { ...drop, id: clock.newId(), tempers: 0, sessionId, equipped, createdAt: now };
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
  const tracks = await ex.all<TrackRow>('SELECT * FROM track_state');
  const base = basePower(tracks.filter((t) => t.placed_at !== null).map((t) => t.level));
  const gear = await gearIn(ex);
  const walkLevel = tracks.find((t) => t.track_id === 'walk')?.level ?? 1;

  const result = advance(toHero(row), { walkLevel, power: (c) => heroPower(base, gear, c) }, until);
  const s = result.state;
  const outcome = { steps: result.steps, events: result.events, from, to: { zone: s.zone, position: s.position } };
  if (result.steps === 0) return outcome;

  await ex.run(
    `UPDATE hero SET conditioning = ?, zone = ?, position = ?, frontier_zone = ?, bosses_cleared = ?,
       boss_blocked_k = ?, gold = ?, sim_at = ? WHERE id = 1`,
    [s.conditioning, s.zone, s.position, s.frontierZone, s.bossesCleared, s.bossBlockedK, s.gold, s.simAt],
  );
  for (const { kind, at, ...payload } of result.events) {
    await ex.run('INSERT INTO journal (id, at, kind, payload) VALUES (?, ?, ?, ?)', [clock.newId(), at, kind, JSON.stringify(payload)]);
  }
  return outcome;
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
