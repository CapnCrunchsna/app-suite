/**
 * The daily reminder (spec §10): one local notification a day at `notify_time`, for the
 * next seven days, saying that day's track and its three offers at the current levels.
 *
 * Pure: the app turns each entry's date and time into a device-local instant, drops any
 * already past, and hands the rest to the notification plugin.
 */

import { TRACKS, type TrackId } from '@metrum/fit-for-the-realm-content';
import { addDays, type LocalDate } from './dates.js';
import { offersFor, rungLabel } from './offers.js';
import { dueTrack, nextAfter } from './rotation.js';

export const REMINDER_DAYS = 7;

export interface Reminder {
  readonly date: LocalDate;
  /** Local `HH:MM`. */
  readonly time: string;
  readonly trackId: TrackId;
  /** §10's text, split at its full stop into the notification's title and body. */
  readonly title: string;
  readonly body: string;
}

/** `"Today: <track>. Easy <rung> · Medium <rung> · Hard <rung>"` (§10), as a title and a body. */
export function reminderLines(trackId: TrackId, level: number): { readonly title: string; readonly body: string } {
  const track = TRACKS[trackId];
  const [easy, medium, hard] = offersFor(trackId, level).map((o) => rungLabel(track, o.rung));
  return { title: `Today: ${track.name}`, body: `Easy ${easy} · Medium ${medium} · Hard ${hard}` };
}

/** §10's text in one line. */
export function reminderText(trackId: TrackId, level: number): string {
  const { title, body } = reminderLines(trackId, level);
  return `${title}. ${body}`;
}

export interface ReminderInput {
  readonly today: LocalDate;
  readonly notifyTime: string;
  /** Today already has a session: its reminder is skipped (§10). */
  readonly todayLogged: boolean;
  /** The rotation head (§5.2) and the tracks in rotation. */
  readonly head: TrackId | null;
  readonly available: readonly TrackId[];
  readonly levels: Readonly<Partial<Record<TrackId, number>>>;
  readonly days?: number;
}

/**
 * The reminders for today (unless logged) and the following days, seven in all counting
 * today. Each later day's track is the one the rotation would reach if every day before it
 * did the track that was due: the head for the first unlogged day, then on round the order.
 */
export function reminderSchedule(input: ReminderInput): Reminder[] {
  const days = input.days ?? REMINDER_DAYS;
  const out: Reminder[] = [];
  let track = dueTrack(input.head, input.available);
  for (let i = input.todayLogged ? 1 : 0; i < days && track; i++) {
    out.push({
      date: addDays(input.today, i),
      time: input.notifyTime,
      trackId: track,
      ...reminderLines(track, input.levels[track] ?? 1),
    });
    track = nextAfter(track, input.available);
  }
  return out;
}
