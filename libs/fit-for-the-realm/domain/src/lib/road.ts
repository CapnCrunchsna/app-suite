/**
 * Stops on the road (spec §7.8): one for each session logged, a landmark the hero has come to or a
 * meeting, and what they leave the hero with: hours walked at once, and preparations for the next
 * boss. Pure: the data layer stores the stops and what was carried away.
 */

import { LANDMARKS, MEETINGS, PREPARES, ZONES, type Meeting, type MiniGame, type PreparationKind } from '@metrum/fit-for-the-realm-content';
import type { Boons } from './boons.js';
import type { Rng } from './gear.js';
import { travelSpeed } from './simulation.js';

export type StopKind = 'landmark' | 'meeting';

/** How a landmark's game went: 1 is a fair try, or having it done for them; 2 is a fine one. */
export type StopGrade = 1 | 2;

export interface Preparation {
  readonly kind: PreparationKind;
  readonly amount: number;
}

/** A meeting already on record, newest first; `choice` is null while it waits for an answer. */
export interface PastMeeting {
  readonly ref: string;
  readonly choice: number | null;
}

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

/**
 * The next meeting: one not among the last `MEETING_REST`. One that follows from an earlier answer
 * can come only after that answer, once, and is three times as likely as another.
 */
export function drawMeeting(past: readonly PastMeeting[], rng: Rng): string {
  const recent = past.slice(0, MEETING_REST).map((p) => p.ref);
  const deck = MEETINGS.flatMap((m) => {
    if (recent.includes(m.id)) return [];
    const { follows } = m;
    if (!follows) return [m.id];
    const due = past.some((p) => p.ref === follows.meeting && p.choice === follows.choice) && !past.some((p) => p.ref === m.id);
    return due ? [m.id, m.id, m.id] : [];
  });
  return deck[Math.min(deck.length - 1, Math.floor(rng() * deck.length))];
}

/**
 * Walks `hours` at once, stopping at the zone's end: the boss there still has to be faced, and the
 * next zone still has to be held. What is left waits for the road to open.
 */
export function walkAhead(
  hero: { readonly zone: number; readonly position: number; readonly bossesCleared: number },
  walkLevel: number,
  hours: number,
): { readonly position: number; readonly left: number } {
  const length = ZONES[hero.zone - 1].length;
  const speed = travelSpeed(walkLevel, hero.zone <= hero.bossesCleared);
  const used = Math.min(hours, Math.max(0, Math.ceil((length - hero.position) / speed)));
  return { position: Math.min(length, hero.position + used * speed), left: hours - used };
}

/** What a landmark's game prepares, as much of it as the grade. */
export const prepared = (game: MiniGame, grade: StopGrade): Preparation => ({ kind: PREPARES[game], amount: grade });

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
