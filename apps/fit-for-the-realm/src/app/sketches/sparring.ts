/**
 * Sketch: sparring in the yard (round 9 playtest, idea 8). The trainer shows a sequence of the
 * duel's answers, strike, guard and dodge; the player repeats it. Each round it grows by one and
 * is shown faster. One slip ends the session. A playtest sketch, not in the spec (§16): pure
 * rules, nothing saved. In the full game a long enough sequence would teach a duel move.
 */

export type Drill = 'strike' | 'guard' | 'dodge';
export const DRILLS: readonly Drill[] = ['strike', 'guard', 'dodge'];
export const START_LENGTH = 3;
/** A sequence this long, repeated, would teach a move. */
export const LEARN_AT = 7;

export interface Spar {
  readonly seq: readonly Drill[];
  /** How many of `seq` the player has repeated this round. */
  readonly at: number;
  /** The longest sequence repeated in full. */
  readonly best: number;
  readonly over: boolean;
}

const draw = (rng: () => number): Drill => DRILLS[Math.min(2, Math.floor(rng() * 3))];

export function startSpar(rng: () => number = Math.random): Spar {
  return { seq: Array.from({ length: START_LENGTH }, () => draw(rng)), at: 0, best: 0, over: false };
}

/** How long each drill is shown: quicker as the sequence grows. */
export const showMs = (s: Spar): number => Math.max(350, 750 - 50 * (s.seq.length - START_LENGTH));

/** The player's answer to the next drill. A full repeat grows the sequence by one. */
export function answer(s: Spar, move: Drill, rng: () => number = Math.random): Spar {
  if (s.over) return s;
  if (move !== s.seq[s.at]) return { ...s, over: true };
  if (s.at + 1 < s.seq.length) return { ...s, at: s.at + 1 };
  return { seq: [...s.seq, draw(rng)], at: 0, best: s.seq.length, over: false };
}
