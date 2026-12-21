/**
 * What a boss demands (spec §7.7): besides power, each boss asks for one or more of the hero's
 * stats, each tied to a track. Its target is set once, when the hero first enters the boss's
 * zone: one level above where that track stood, capped at the track's ceiling. So every boss
 * asks for growth on its tracks from that moment, whatever level the player was placed at.
 *
 * Pure: the caller stores the targets and reads the levels.
 */

import { TRACKS, ZONES, type TrackId } from '@metrum/fit-for-the-realm-content';
import { maxLevel } from './offers.js';

/** Levels each demanded track must gain after the hero enters the zone. */
export const DEMAND_STEP = 1;

export interface DemandTarget {
  readonly trackId: TrackId;
  readonly target: number;
}

export interface DemandStatus extends DemandTarget {
  /** The track's stat: Strength for push, and so on (§3.1). */
  readonly stat: string;
  readonly level: number;
  readonly met: boolean;
}

/**
 * The targets for boss `zone`, from the levels of the placed tracks at the moment the hero enters
 * its zone. A demanded track that is not placed then is left out: the boss asks nothing of it.
 */
export function demandTargets(zone: number, placedLevels: ReadonlyMap<TrackId, number>): DemandTarget[] {
  const z = ZONES[zone - 1];
  if (!z) return [];
  return z.demands.flatMap((trackId) => {
    const level = placedLevels.get(trackId);
    return level === undefined ? [] : [{ trackId, target: Math.min(level + DEMAND_STEP, maxLevel(trackId)) }];
  });
}

/** Each stored target against the track's level now. */
export function demandStatus(targets: readonly DemandTarget[], levels: ReadonlyMap<TrackId, number>): DemandStatus[] {
  return targets.map((d) => {
    const level = levels.get(d.trackId) ?? 0;
    return { ...d, stat: TRACKS[d.trackId].stat, level, met: level >= d.target };
  });
}

export const demandsMet = (demands: readonly { readonly met: boolean }[]): boolean => demands.every((d) => d.met);
