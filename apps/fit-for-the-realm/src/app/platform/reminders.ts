/**
 * The daily reminder (spec §10) on the device: the next seven days' notifications, cancelled
 * and scheduled again on app start, on resume, after each session and after anything that
 * changes their text or time (the reminder time, placement, reset).
 *
 * Native only. The web build (the Playtest Hub) schedules nothing: a browser could only fire
 * them while the page is open, and asking a playtester for notification permission there
 * would test nothing the phone does.
 *
 * §14.7: this is the only notification the app ever sends, one a day at most.
 */

import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import { reminderSchedule, type LocalDate } from '@metrum/fit-for-the-realm-domain';
import { Store } from '../data/store';
import { nowDate, today } from './playtest';

/** Ids 1–7, one per scheduled day; nothing else in the app notifies. */
const FIRST_ID = 1;
/** Drawn from `android/app/src/main/res/drawable/ic_stat_ffr.xml`. */
const SMALL_ICON = 'ic_stat_ffr';

export type ReminderPermission = 'granted' | 'denied' | 'prompt' | 'web';

/** A local date and `HH:MM` as an instant on the device's clock. */
export function localInstant(date: LocalDate, time: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

@Injectable({ providedIn: 'root' })
export class Reminders {
  private readonly store = inject(Store);
  private queue: Promise<void> = Promise.resolve();

  /** Reschedules the week's reminders. Calls queue behind one another; never throws. */
  reschedule(): Promise<void> {
    this.queue = this.queue.then(() => this.run());
    return this.queue;
  }

  async permission(): Promise<ReminderPermission> {
    if (!Capacitor.isNativePlatform()) return 'web';
    try {
      const { display } = await LocalNotifications.checkPermissions();
      return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'prompt';
    } catch {
      return 'prompt';
    }
  }

  private async run(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      const game = await this.store.ready();
      const settings = await game.settings();
      if (!settings) return;
      const date = today();
      const [todaySession, tracks, available] = await Promise.all([game.sessionOn(date), game.tracks(), game.available()]);
      const plan = reminderSchedule({
        today: date,
        notifyTime: settings.notifyTime,
        todayLogged: todaySession !== null,
        head: settings.nextTrackId,
        available,
        levels: Object.fromEntries(tracks.map((t) => [t.trackId, t.level])),
      });

      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });

      const now = nowDate().getTime();
      const notifications: LocalNotificationSchema[] = plan
        .map((r, i) => ({
          id: FIRST_ID + i,
          title: r.title,
          body: r.body,
          smallIcon: SMALL_ICON,
          // Inexact: an exact alarm would open Android's "Alarms & reminders" screen on every
          // schedule until granted, and a daily nudge needs no minute-exact timing.
          isExactNotification: false,
          schedule: { at: localInstant(r.date, r.time), allowWhileIdle: true },
        }))
        .filter((n) => n.schedule.at.getTime() > now);
      if (notifications.length) await LocalNotifications.schedule({ notifications });
    } catch (error) {
      console.error('Could not schedule the reminders', error);
    }
  }
}
