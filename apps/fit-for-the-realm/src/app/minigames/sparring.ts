/**
 * Sparring at a landmark (spec §7.8). The trainer shows a sequence of the duel's answers, strike, guard and
 * dodge, and the player repeats it. Each round is a new sequence, one longer than the last and shown faster
 * (until round 14 it was the last one with a drill added, which "doesn't seem random"). From
 * `FEINTS_FROM` on the trainer also feints: a drill shown crossed out, which must be left out. One slip
 * ends the session, and its longest sequence decides what the hero takes from it. Pure rules.
 */

import type { StopGrade } from '@metrum/fit-for-the-realm-domain';

export type Drill = 'strike' | 'guard' | 'dodge';
export const DRILLS: readonly Drill[] = ['strike', 'guard', 'dodge'];
export const START_LENGTH = 3;
/** The trainer feints once a round from this length, and twice from two longer. */
export const FEINTS_FROM = 5;
/** Repeating a sequence this long is a fine showing. */
export const FINE_LENGTH = 7;
/** And this long a fair one. Less prepares nothing. */
export const FAIR_LENGTH = 5;

export interface Feint {
  /** It is shown just before this drill of the sequence. */
  readonly before: number;
  readonly drill: Drill;
}

export interface Spar {
  readonly seq: readonly Drill[];
  /** This round's feints, in the order shown. */
  readonly feints: readonly Feint[];
  /** How many of `seq` the player has repeated this round. */
  readonly at: number;
  /** The longest sequence repeated in full. */
  readonly best: number;
  readonly over: boolean;
}

const upTo = (n: number, rng: () => number): number => Math.min(n - 1, Math.floor(rng() * n));

/** A new sequence, with nothing three times running. */
function drawSeq(length: number, rng: () => number): Drill[] {
  const seq: Drill[] = [];
  while (seq.length < length) {
    const last = seq[seq.length - 1];
    const from = last && last === seq[seq.length - 2] ? DRILLS.filter((d) => d !== last) : DRILLS;
    seq.push(from[upTo(from.length, rng)]);
  }
  return seq;
}

function planFeints(length: number, rng: () => number): Feint[] {
  const n = length < FEINTS_FROM ? 0 : length < FEINTS_FROM + 2 ? 1 : 2;
  // Never first: the player should see what a real drill looks like before a false one.
  return Array.from({ length: n }, () => ({ before: 1 + upTo(length - 1, rng), drill: DRILLS[upTo(3, rng)] })).sort((a, b) => a.before - b.before);
}

export function startSpar(rng: () => number = Math.random): Spar {
  return { seq: drawSeq(START_LENGTH, rng), feints: [], at: 0, best: 0, over: false };
}

export const sparGrade = (s: Spar): StopGrade => (s.best >= FINE_LENGTH ? 2 : s.best >= FAIR_LENGTH ? 1 : 0);

/** How long each drill is shown: quicker as the sequence grows. */
export const showMs = (s: Spar): number => Math.max(400, 720 - 50 * (s.seq.length - START_LENGTH));

/** What the trainer shows this round, feints among the drills. */
export function shown(s: Spar): { readonly drill: Drill; readonly feint: boolean }[] {
  return s.seq.flatMap((drill, i) => [...s.feints.filter((f) => f.before === i).map((f) => ({ drill: f.drill, feint: true })), { drill, feint: false }]);
}

/** The player's answer to the next drill. A full repeat brings a new sequence, one longer. */
export function answer(s: Spar, move: Drill, rng: () => number = Math.random): Spar {
  if (s.over) return s;
  if (move !== s.seq[s.at]) return { ...s, over: true };
  if (s.at + 1 < s.seq.length) return { ...s, at: s.at + 1 };
  const seq = drawSeq(s.seq.length + 1, rng);
  return { seq, feints: planFeints(seq.length, rng), at: 0, best: s.seq.length, over: false };
}
