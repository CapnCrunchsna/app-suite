/**
 * Weeks, the week chest, the goal offer and unlocks (spec §9).
 *
 * A week is Monday–Sunday by local date. A week is **closed** once no session can still be
 * added to it: §5.5 lets yesterday be logged, so on a Monday last week stays open until its
 * Sunday has a session or the day ends. Chests, the goal-exceed run and `weeksPlayed` read
 * closed weeks only, so a Sunday logged on Monday is never left out of them.
 */

import { ROTATION_ORDER, TRACKS, type TrackId } from '@metrum/fit-for-the-realm-content';
import { addDays, daysBetween, type LocalDate } from './dates.js';
import type { Tier } from './offers.js';

/** §4: easy 1, medium 2, hard 3. */
export const TIER_POINTS: Readonly<Record<Tier, number>> = { easy: 1, medium: 2, hard: 3 };

/** Gold per goal day in a week chest (§9.1). */
export const CHEST_GOLD_PER_GOAL = 50;
/** Consecutive weeks above the goal that bring the goal offer (§9.2). */
export const GOAL_OFFER_RUN = 4;
export const MIN_GOAL = 1;
export const MAX_GOAL = 7;

export interface Week {
  /** The local Monday, YYYY-MM-DD. */
  readonly weekStart: LocalDate;
  /** The goal in force that week. */
  readonly goal: number;
  readonly activeDays: number;
  readonly tierPoints: number;
  readonly chestOpenedAt: string | null;
}

/** The Monday on or before `date`. */
export function weekStartOf(date: LocalDate): LocalDate {
  const [y, m, d] = date.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return addDays(date, -((weekday + 6) % 7));
}

/** A new week's row, with the goal in force (§9.1: created on first need). */
export function emptyWeek(weekStart: LocalDate, goal: number): Week {
  return { weekStart, goal, activeDays: 0, tierPoints: 0, chestOpenedAt: null };
}

/** §9.1: a session adds one active day and its tier points to its week. */
export function addSession(week: Week, tier: Tier): Week {
  return { ...week, activeDays: week.activeDays + 1, tierPoints: week.tierPoints + TIER_POINTS[tier] };
}

/**
 * The newest closed week on `today`: last week, unless today is Monday and yesterday (that
 * week's Sunday) can still be logged, in which case the week before.
 */
export function lastClosedWeek(today: LocalDate, yesterdayLogged: boolean): LocalDate {
  const current = weekStartOf(today);
  return today === current && !yesterdayLogged ? addDays(current, -14) : addDays(current, -7);
}

/** Every week from `from` to `to` inclusive, oldest first; empty when `from` is later. */
export function weeksBetween(from: LocalDate, to: LocalDate): LocalDate[] {
  const out: LocalDate[] = [];
  for (let w = weekStartOf(from); daysBetween(w, to) >= 0; w = addDays(w, 7)) out.push(w);
  return out;
}

/** §9.1: a closed week that met its goal and whose chest is unopened. */
export function chestWaiting(week: Week): boolean {
  return week.activeDays >= week.goal && week.chestOpenedAt === null;
}

/** §9.1: tokens = the week's tier points, gold = 50 × goal. */
export function chestReward(week: Pick<Week, 'goal' | 'tierPoints'>): { readonly tokens: number; readonly gold: number } {
  return { tokens: week.tierPoints, gold: CHEST_GOLD_PER_GOAL * week.goal };
}

/** §9.1: besides the above, the player picks one of three: gear, tokens or gold. */
export type ChestPick = 'gear' | 'tokens' | 'gold';

/** What the tokens and gold picks add: half the week's tier points again, rounded up, or the chest's gold again. */
export function chestExtra(week: Pick<Week, 'goal' | 'tierPoints'>): { readonly tokens: number; readonly gold: number } {
  return { tokens: Math.ceil(week.tierPoints / 2), gold: CHEST_GOLD_PER_GOAL * week.goal };
}

/** The week's most trained track, the most recently done winning a tie; null for a week with no sessions. */
export function mostTrained(sessions: readonly { readonly trackId: TrackId; readonly doneAt: string }[]): TrackId | null {
  const seen = new Map<TrackId, { n: number; last: string }>();
  for (const s of sessions) {
    const t = seen.get(s.trackId);
    seen.set(s.trackId, { n: (t?.n ?? 0) + 1, last: t && t.last > s.doneAt ? t.last : s.doneAt });
  }
  return [...seen].sort(([, a], [, b]) => b.n - a.n || (a.last < b.last ? 1 : -1))[0]?.[0] ?? null;
}

/**
 * §9.2, at each rollover: a finished week above its goal extends the run; any other week,
 * a week with no row included, resets it.
 */
export function nextGoalRun(run: number, finished: Pick<Week, 'goal' | 'activeDays'> | null): number {
  return finished && finished.activeDays > finished.goal ? run + 1 : 0;
}

/** §9.2: the offer stands from the fourth week running until it is answered; never past 7. */
export function goalOfferDue(run: number, goal: number): boolean {
  return run >= GOAL_OFFER_RUN && goal < MAX_GOAL;
}

export function clampGoal(goal: number): number {
  return Math.max(MIN_GOAL, Math.min(MAX_GOAL, Math.round(goal)));
}

/** §9.3: finished weeks with at least one active day. Unplayed weeks don't count. */
export function weeksPlayed(closed: readonly Pick<Week, 'activeDays'>[]): number {
  return closed.filter((w) => w.activeDays >= 1).length;
}

/** §9.3: tracks whose `unlockWeeks` the played weeks have reached and that aren't unlocked yet, in rotation order. */
export function unlocksDue(played: number, unlocked: readonly TrackId[]): TrackId[] {
  return ROTATION_ORDER.filter((id) => TRACKS[id].unlockWeeks > 0 && played >= TRACKS[id].unlockWeeks && !unlocked.includes(id));
}
