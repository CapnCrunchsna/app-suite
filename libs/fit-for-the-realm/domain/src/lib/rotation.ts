/**
 * Which track is offered (spec §5.2) and when a comeback applies (§6.4).
 */

import { ROTATION_ORDER, TRACKS, type EquipmentId, type TrackId } from '@metrum/fit-for-the-realm-content';
import { daysBetween, type LocalDate } from './dates.js';

export interface TrackAvailability {
  readonly trackId: TrackId;
  readonly unlocked: boolean;
  readonly placed: boolean;
}

/** Unlocked, placed, and `requires ⊆ owned`, in rotation order. */
export function availableTracks(states: readonly TrackAvailability[], owned: readonly EquipmentId[]): TrackId[] {
  const ready = new Set(states.filter((s) => s.unlocked && s.placed).map((s) => s.trackId));
  return ROTATION_ORDER.filter((id) => ready.has(id) && TRACKS[id].requires.every((e) => owned.includes(e)));
}

/** Today's track: the stored head if it is available, else the first available track. */
export function dueTrack(head: TrackId | null, available: readonly TrackId[]): TrackId | null {
  if (head && available.includes(head)) return head;
  return available[0] ?? null;
}

/** The next available track after `completed` in rotation order, wrapping around. */
export function nextAfter(completed: TrackId, available: readonly TrackId[]): TrackId | null {
  if (available.length === 0) return null;
  const start = ROTATION_ORDER.indexOf(completed);
  for (let step = 1; step <= ROTATION_ORDER.length; step++) {
    const candidate = ROTATION_ORDER[(start + step) % ROTATION_ORDER.length];
    if (available.includes(candidate)) return candidate;
  }
  return available[0];
}

/**
 * The rotation head after a session: completing the track that was due advances it;
 * completing a swapped track leaves it (§5.2).
 */
export function headAfterSession(head: TrackId | null, completed: TrackId, available: readonly TrackId[]): TrackId | null {
  const due = dueTrack(head, available);
  return completed === due ? nextAfter(completed, available) : due;
}

export const COMEBACK_DAYS = 10;

/**
 * §6.4: the newest session is ≥ 10 days before today and no comeback has been applied
 * since it. `alreadyApplied` is whether a comeback was recorded after that session.
 */
export function comebackDue(newestSessionDate: LocalDate | null, today: LocalDate, alreadyApplied: boolean): boolean {
  return newestSessionDate !== null && !alreadyApplied && daysBetween(newestSessionDate, today) >= COMEBACK_DAYS;
}
