/**
 * The Progress tab's progress mirror (spec §11): today's offers against the offers from
 * about 8 weeks ago, or since placement if that is more recent.
 */

import { TRACKS, type TrackId } from '@metrum/fit-for-the-realm-content';
import { offersFor, rungLabel } from './offers.js';

export const MIRROR_DAYS = 56;

export interface LevelPoint {
  /** UTC timestamp of the change. */
  readonly at: string;
  readonly to: number;
}

/**
 * The level in force at `instant`, from the track's level changes (oldest first). If the
 * track was placed after `instant`, the placement level, flagged `sincePlacement`.
 */
export function levelAt(changesOldestFirst: readonly LevelPoint[], instant: string): { level: number; sincePlacement: boolean } | null {
  if (changesOldestFirst.length === 0) return null;
  let level: number | null = null;
  for (const c of changesOldestFirst) if (c.at <= instant) level = c.to;
  return level === null ? { level: changesOldestFirst[0].to, sincePlacement: true } : { level, sincePlacement: false };
}

/** "8 weeks ago your Hard push was 8 wall push-ups. Today your Easy is 12 wall push-ups." */
export function mirrorSentence(trackId: TrackId, then: { level: number; sincePlacement: boolean }, now: number): string {
  const track = TRACKS[trackId];
  const [, , oldHard] = offersFor(trackId, then.level);
  const [easy, medium] = offersFor(trackId, now);
  const when = then.sincePlacement ? 'When you started' : '8 weeks ago';
  const name = track.name.toLowerCase();
  if (now <= then.level) {
    return `${when}, your Medium ${name} was ${rungLabel(track, offersFor(trackId, then.level)[1].rung)}. Keep choosing Hard to move up.`;
  }
  return `${when}, your Hard ${name} was ${rungLabel(track, oldHard.rung)}. Today your Easy is ${rungLabel(track, easy.rung)}, and your Medium ${rungLabel(track, medium.rung)}.`;
}
