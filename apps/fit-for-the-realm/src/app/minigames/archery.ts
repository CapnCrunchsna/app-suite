/**
 * Archery at a landmark (spec §7.8). Hold to draw, move the thumb to aim,
 * let go to loose. The wind, shown by the flag, carries the arrow sideways, so aim off by that
 * much. Under-drawn arrows fall short; held too long, the arm shakes. Three arrows, a different
 * wind each, and the score decides how wounded the boss starts. Pure rules.
 *
 * The target is the unit circle: x across (−1 left, +1 right), y down (+1 below the gold).
 */

import type { StopGrade } from '@metrum/fit-for-the-realm-domain';

export const ARROWS = 3;
/** A fine showing, of 30: more than three sevens, so at least one gold. */
export const FINE_SCORE = 22;
/** A fair one. Less prepares nothing. */
export const FAIR_SCORE = 12;
/** A full draw. */
export const DRAW_MS = 900;
/** Held this long, the arm starts to shake. */
export const STEADY_MS = 1600;
/** How far the strongest wind carries an arrow. */
export const WIND_CARRY = 0.4;

export interface Hit {
  readonly x: number;
  readonly y: number;
  readonly points: number;
}

export interface Range {
  /** Each arrow's wind, −1 (blowing left) to +1 (right). */
  readonly winds: readonly number[];
  readonly hits: readonly Hit[];
}

export function startRange(rng: () => number = Math.random): Range {
  return { winds: Array.from({ length: ARROWS }, () => Math.round((rng() * 2 - 1) * 10) / 10), hits: [] };
}

export const windOf = (r: Range): number => r.winds[Math.min(r.hits.length, ARROWS - 1)];
export const rangeOver = (r: Range): boolean => r.hits.length >= ARROWS;

/** Rings: the gold 10, then 7, 4 and 1; off the target, nothing. */
export function pointsAt(x: number, y: number): number {
  const d = Math.hypot(x, y);
  return d <= 0.1 ? 10 : d <= 0.3 ? 7 : d <= 0.55 ? 4 : d <= 1 ? 1 : 0;
}

/** How far the arm wanders when held `ms`: nothing while steady, then a growing sway. */
export const shakeAt = (ms: number): number => (ms <= STEADY_MS ? 0 : Math.min(0.5, (ms - STEADY_MS) / 2000) * Math.sin(ms / 70));

/** Where an arrow lands, aimed at `aim` (across) and held `ms`. */
export function landing(aim: number, ms: number, wind: number): { readonly x: number; readonly y: number } {
  const power = Math.min(1, ms / DRAW_MS);
  return { x: aim + WIND_CARRY * wind, y: 1.2 * (1 - power) + shakeAt(ms) };
}

export function loose(r: Range, aim: number, ms: number): Range {
  if (rangeOver(r)) return r;
  const { x, y } = landing(aim, ms, windOf(r));
  return { ...r, hits: [...r.hits, { x, y, points: pointsAt(x, y) }] };
}

export const rangeScore = (r: Range): number => r.hits.reduce((sum, h) => sum + h.points, 0);
export const rangeGrade = (r: Range): StopGrade => (rangeScore(r) >= FINE_SCORE ? 2 : rangeScore(r) >= FAIR_SCORE ? 1 : 0);
