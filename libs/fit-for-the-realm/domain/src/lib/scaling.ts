/**
 * The scaling rules (spec §6.1–6.3), as a pure function of a track's window.
 *
 * The window is the track's sessions logged since its most recent level change, at the
 * current level, most recent first, at most 6. The caller supplies it *including* the
 * session just logged. A level change empties it.
 */

import type { TrackId } from '@metrum/fit-for-the-realm-content';
import { clampLevel, type Tier } from './offers.js';

export type Feel = 'easy' | 'right' | 'much';

export type ChangeReason = 'placement' | 'promote' | 'fast_track' | 'ease_off' | 'comeback' | 'comeback_return';

export interface WindowSession {
  readonly tier: Tier;
  readonly feel: Feel;
}

export interface LevelChange {
  readonly from: number;
  readonly to: number;
  readonly reason: Exclude<ChangeReason, 'placement' | 'comeback'>;
}

export const WINDOW_SIZE = 6;

/**
 * Evaluates §6.2's rules in order after a session and stops at the first that fires.
 * Returns null when no rule fires, or when the clamped result equals the current level
 * (§6.2: such a rule writes nothing, so the window does not reset).
 *
 * @param windowNewestFirst the window including the session just logged, newest first
 * @param comebackPending   the track's `comeback_pending`
 */
export function evaluateScaling(
  trackId: TrackId,
  level: number,
  windowNewestFirst: readonly WindowSession[],
  comebackPending: boolean,
): LevelChange | null {
  const w = windowNewestFirst.slice(0, WINDOW_SIZE);
  const latest = w[0];
  if (!latest) return null;

  const hard = w.filter((s) => s.tier === 'hard');
  const change = (delta: 1 | -1, reason: LevelChange['reason']): LevelChange | null => {
    const to = clampLevel(trackId, level + delta);
    return to === level ? null : { from: level, to, reason };
  };

  // 1. Fast-track: the 3 most recent are all Hard rated "Too easy".
  const recent3 = w.slice(0, 3);
  if (recent3.length === 3 && recent3.every((s) => s.tier === 'hard' && s.feel === 'easy')) return change(1, 'fast_track');

  // 2. Promote: ≥ 4 Hard, at most 1 of them "Too much".
  if (hard.length >= 4 && hard.filter((s) => s.feel === 'much').length <= 1) return change(1, 'promote');

  // 3. Comeback return: pending, and this session is Medium or Hard rated easy or right.
  if (comebackPending && latest.tier !== 'easy' && latest.feel !== 'much') return change(1, 'comeback_return');

  // 4. Ease off: ≥ 4 Easy, or ≥ 2 Medium rated "Too much".
  const easy = w.filter((s) => s.tier === 'easy').length;
  const mediumMuch = w.filter((s) => s.tier === 'medium' && s.feel === 'much').length;
  if (easy >= 4 || mediumMuch >= 2) return change(-1, 'ease_off');

  return null;
}

/**
 * The promotion outlook shown on Today and the reward screen: how many more Hard sessions
 * rated "About right" on this track, at this level, would fire rule 2 (≥ 4 Hard in the
 * window, at most 1 "Too much"). Null at the ceiling, where a promotion has no effect.
 *
 * @param windowNewestFirst the track's current window (§6.1), newest first
 */
export function hardDaysToPromote(trackId: TrackId, level: number, windowNewestFirst: readonly WindowSession[]): number | null {
  if (clampLevel(trackId, level + 1) === level) return null;
  let w = windowNewestFirst.slice(0, WINDOW_SIZE);
  for (let k = 1; k <= WINDOW_SIZE; k++) {
    w = [{ tier: 'hard' as const, feel: 'right' as const }, ...w].slice(0, WINDOW_SIZE);
    const hard = w.filter((s) => s.tier === 'hard');
    if (hard.length >= 4 && hard.filter((s) => s.feel === 'much').length <= 1) return k;
  }
  return WINDOW_SIZE;
}

export const isPromotion = (reason: ChangeReason): boolean =>
  reason === 'promote' || reason === 'fast_track' || reason === 'comeback_return';
