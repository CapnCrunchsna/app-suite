/**
 * Offers and placement (spec §5.1, §5.3).
 */

import { TRACKS, type Rung, type Track, type TrackId } from '@metrum/fit-for-the-realm-content';

export type Tier = 'easy' | 'medium' | 'hard';
export const TIERS: readonly Tier[] = ['easy', 'medium', 'hard'];

export interface Offer {
  readonly tier: Tier;
  readonly rungIndex: number;
  readonly rung: Rung;
}

/** `L` is always within `[1, len - 2]`, so Easy, Medium and Hard all exist (§5.1). */
export function clampLevel(trackId: TrackId, level: number): number {
  return Math.max(1, Math.min(TRACKS[trackId].ladder.length - 2, level));
}

export function maxLevel(trackId: TrackId): number {
  return TRACKS[trackId].ladder.length - 2;
}

/** easy = R[L-1], medium = R[L], hard = R[L+1]. */
export function offersFor(trackId: TrackId, level: number): readonly Offer[] {
  const L = clampLevel(trackId, level);
  const ladder = TRACKS[trackId].ladder;
  return TIERS.map((tier, i) => ({ tier, rungIndex: L - 1 + i, rung: ladder[L - 1 + i] }));
}

/** The chosen rung index gives `clamp(i, 1, len-2)`; "None of these yet" (null) gives 1 (§5.3). */
export function placementLevel(trackId: TrackId, chosenIndex: number | null): number {
  return chosenIndex === null ? 1 : clampLevel(trackId, chosenIndex);
}

const UNIT_WORDS = { min: 'min', reps: '', s: 's' } as const;

/** "12 incline push-ups", "15 min", "30 s plank", "8 split squats per side". */
export function rungLabel(track: Track, rung: Rung): string {
  const name = track.variants[rung.variant]?.name ?? '';
  const unit = UNIT_WORDS[rung.unit];
  const amount = unit ? `${rung.amount} ${unit}` : `${rung.amount}`;
  const side = rung.perSide ? ' per side' : '';
  return name ? `${amount} ${name}${side}` : `${amount}${side}`;
}

export function rungLabelAt(trackId: TrackId, index: number): string {
  const track = TRACKS[trackId];
  return rungLabel(track, track.ladder[index]);
}
