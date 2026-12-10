/**
 * The game repository, built once over the opened database.
 *
 * Pages reload what they show in `ionViewWillEnter` rather than subscribing to changes:
 * Ionic keeps each tab's page alive, the event fires every time a tab is shown, and this
 * much data re-reads in a millisecond (the same choice as Meal Planner).
 */

import { Injectable, inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { GameRepo } from '@metrum/fit-for-the-realm-data';
import { appClock, today } from '../platform/playtest';
import { Database } from './database';

@Injectable({ providedIn: 'root' })
export class Store {
  private readonly database = inject(Database);
  private game: Promise<GameRepo> | null = null;

  ready(): Promise<GameRepo> {
    this.game ??= this.database.db().then((db) => new GameRepo(db, appClock));
    return this.game;
  }

  /** §6.4, on app start and resume. Never throws: a failed check must not block the app. */
  async checkComeback(): Promise<void> {
    try {
      const game = await this.ready();
      if (await game.settings()) await game.applyComeback(today());
    } catch (error) {
      console.error('Comeback check failed', error);
    }
  }
}

/** Sends a player who has not finished first run to the welcome flow. */
export const firstRunDone: CanActivateFn = async () => {
  const router = inject(Router);
  try {
    const settings = await (await inject(Store).ready()).settings();
    return settings ? true : router.parseUrl('/welcome');
  } catch {
    return true;
  }
};

/** Keeps a player who has finished first run out of the welcome flow. */
export const firstRunPending: CanActivateFn = async () => {
  const router = inject(Router);
  const settings = await (await inject(Store).ready()).settings();
  return settings ? router.parseUrl('/today') : true;
};
