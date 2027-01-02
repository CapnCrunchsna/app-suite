/**
 * The duel moves the hero knows (spec §7.6). The great blow comes with the hero; the others are learned, and every
 * one made better, with lessons: from a fine showing at sparring, and from some quests (§7.8). None is ever lost.
 */

import { DUEL_MOVES, type MoveId } from '@metrum/fit-for-the-realm-content';
import type { Rank, TakenMove } from './duel.js';

/** 0: not learned yet. */
export type MoveRanks = Readonly<Record<MoveId, 0 | Rank>>;

export const TOP_RANK = 3;

export const ranksOf = (learned: readonly { readonly id: MoveId; readonly rank: Rank }[]): MoveRanks => ({
  great: 1,
  wind: 0,
  eye: 0,
  ...Object.fromEntries(learned.map((m) => [m.id, m.rank])),
});

/** Whether one more lesson would teach anything, with `held` still to be spent. */
export const roomToLearn = (ranks: MoveRanks, held: number): boolean => DUEL_MOVES.reduce((room, m) => room + TOP_RANK - ranks[m.id], 0) > held;

/** The move taken into a duel: the one chosen, or the great blow while that is not learned. */
export function takenMove(ranks: MoveRanks, chosen: MoveId): TakenMove {
  const rank = ranks[chosen];
  return rank ? { id: chosen, rank } : { id: 'great', rank: ranks.great || 1 };
}
