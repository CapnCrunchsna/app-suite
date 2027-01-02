/**
 * Stops on the road (spec §7.8): a landmark the hero has come to, or somebody with a quest, which is
 * done by exercising. And what they leave the hero with: tokens, gold, and preparations for the next
 * boss. Pure: the data layer stores the stops, the quests and what was carried away.
 */

import { LANDMARKS, MEETINGS, PREPARES, ZONES, type Gift, type Goal, type Meeting, type MiniGame, type PreparationKind, type TrackId } from '@metrum/fit-for-the-realm-content';
import type { Boons } from './boons.js';
import type { Rng } from './gear.js';
import type { Tier } from './offers.js';

export type StopKind = 'landmark' | 'meeting';

/** How a landmark's game went: 2 is a fine showing, 1 a fair one, and 0 earns nothing. */
export type StopGrade = 0 | 1 | 2;

export interface Preparation {
  readonly kind: PreparationKind;
  readonly amount: number;
}

/** A meeting already on record, newest first; `choice` is the quest taken, null if none was. */
export interface PastMeeting {
  readonly ref: string;
  readonly choice: number | null;
  /** Its quest is finished. */
  readonly done: boolean;
}

/** Quests the hero can carry at once. (Two until round 14, which found the game "still too busy".) */
export const MAX_QUESTS = 1;
/** Somebody new is met no sooner than this after the last: about the third day, whatever the time of day. */
export const MEETING_GAP_HOURS = 60;

/** A meeting doesn't come round again until this many others have. */
export const MEETING_REST = 8;

export const landmarkRef = (zone: number, index: number): string => `${zone}-${index}`;

export function landmarkAt(ref: string) {
  const [zone, index] = ref.split('-').map(Number);
  const landmark = LANDMARKS[zone - 1]?.[index];
  if (!landmark) throw new Error(`No landmark ${ref}`);
  return { ...landmark, zone, index };
}

export function meetingOf(ref: string): Meeting {
  const meeting = MEETINGS.find((m) => m.id === ref);
  if (!meeting) throw new Error(`No meeting ${ref}`);
  return meeting;
}

/** Milli-leagues into its zone. */
export const landmarkPosition = (zone: number, index: number): number => (ZONES[zone - 1].length * LANDMARKS[zone - 1][index].at) / 100;

/** The first landmark of the next boss's zone that the hero has reached and not been given yet. */
export function landmarkReached(hero: { readonly zone: number; readonly position: number; readonly bossesCleared: number }, given: readonly string[]): string | null {
  if (hero.zone !== hero.bossesCleared + 1) return null;
  const index = LANDMARKS[hero.zone - 1].findIndex((_, i) => hero.position >= landmarkPosition(hero.zone, i) && !given.includes(landmarkRef(hero.zone, i)));
  return index < 0 ? null : landmarkRef(hero.zone, index);
}

/** Whether a session meets somebody new: nobody is waiting, there is room for a quest, and it has been a while. */
export function meetingDue(road: { readonly waiting: boolean; readonly quests: number; readonly lastMetAt: string | null }, now: string): boolean {
  if (road.waiting || road.quests >= MAX_QUESTS) return false;
  return road.lastMetAt === null || Date.parse(now) - Date.parse(road.lastMetAt) >= MEETING_GAP_HOURS * 3_600_000;
}

/**
 * The next meeting: one not among the last `MEETING_REST`, asking only for tracks the player has. One
 * that follows from an earlier quest can come only once that is done, once, and is three times as
 * likely as another.
 */
export function drawMeeting(past: readonly PastMeeting[], tracks: readonly TrackId[], rng: Rng): string {
  const recent = past.slice(0, MEETING_REST).map((p) => p.ref);
  const deck = MEETINGS.flatMap((m) => {
    if (recent.includes(m.id) || m.choices.some((c) => c.goal.track && !tracks.includes(c.goal.track))) return [];
    const { follows } = m;
    if (!follows) return [m.id];
    const due = past.some((p) => p.ref === follows.meeting && p.choice === follows.choice && p.done) && !past.some((p) => p.ref === m.id);
    return due ? [m.id, m.id, m.id] : [];
  });
  return deck[Math.min(deck.length - 1, Math.floor(rng() * deck.length))];
}

/** Whether a session counts toward a quest's goal. `deed`: the player says they did what the quest asks besides. */
export const countsToward = (goal: Goal, session: { readonly trackId: TrackId; readonly tier: Tier; readonly deed?: boolean }): boolean =>
  (!goal.track || goal.track === session.trackId) && (!goal.hard || session.tier === 'hard') && (!goal.deed || session.deed === true);

export interface QuestReward {
  readonly tokens: number;
  readonly gold: number;
  readonly ward: boolean;
  /** A duel lesson (§7.6). */
  readonly lesson: boolean;
  /** A piece of gear (`questDrop`). */
  readonly gear: boolean;
}

/** What a finished quest pays: its gift, gold by the zone it was offered in, and the tavern's tokens on top. */
export const questReward = (gift: Gift, zone: number, tavernTokens = 0): QuestReward => ({
  tokens: (gift.tokens ?? 0) + tavernTokens,
  gold: (gift.gold ?? 0) * zone,
  ward: gift.ward ?? false,
  lesson: gift.lesson ?? false,
  gear: gift.gear ?? false,
});

/** What a landmark's game prepares, as much of it as the grade. */
export const prepared = (game: MiniGame, grade: 1 | 2): Preparation => ({ kind: PREPARES[game], amount: grade });

/** A fine draught clears the head as well: this much longer to answer each sign. */
export const DRAUGHT_MS = 400;

/**
 * The village's and the relic's boons with the preparations for this boss added (§7.6). A draught is
 * one heart however good it is: time helps a player who reads the signs, and hearts also one who guesses.
 */
export function withPreparations(boons: Boons, preparations: readonly Preparation[]): Boons {
  const of = (kind: PreparationKind) => preparations.find((p) => p.kind === kind)?.amount ?? 0;
  return {
    ...boons,
    wound: boons.wound + of('wound'),
    hearts: boons.hearts + (of('draught') ? 1 : 0),
    answerMs: boons.answerMs + (of('draught') > 1 ? DRAUGHT_MS : 0),
    focus: boons.focus + of('charge'),
    wards: boons.wards + of('ward'),
  };
}
