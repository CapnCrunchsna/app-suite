/** What a logged task did for the hero's power (spec §7.1), and why, for the reward screen. */

import { TRACKS } from '@metrum/fit-for-the-realm-content';
import type { LogResult } from '@metrum/fit-for-the-realm-data';
import { isPromotion, TRAINING_CAP } from '@metrum/fit-for-the-realm-domain';

/** `outlook`: the Hard days to the track's next level after this session, null at its top. */
export function powerNote(r: Pick<LogResult, 'session' | 'change' | 'training'>, outlook: number | null): string {
  const track = TRACKS[r.session.trackId].name;
  if (r.change) {
    return isPromotion(r.change.reason)
      ? `${track} went up a level.`
      : `Your ${track.toLowerCase()} tasks are lighter for now, and power goes with them. It comes back as you train.`;
  }
  if (r.training < TRAINING_CAP) return `${track} is trained ${r.training} of 10 toward its next level.`;
  return outlook === null
    ? `${track} is as high as it goes. Better gear and tempering raise power from here.`
    : `${track} has all the training this level can hold. Hard days raise the level.`;
}
