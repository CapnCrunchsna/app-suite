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
import { appClock, needsHeroChoice, today } from '../platform/playtest';
import { Database } from './database';

@Injectable({ providedIn: 'root' })
export class Store {
  private readonly database = inject(Database);
  private game: Promise<GameRepo> | null = null;

  ready(): Promise<GameRepo> {
    this.game ??= this.database.db().then((db) => new GameRepo(db, appClock));
    return this.game;
  }

  private opening: Promise<void> | null = null;

  /**
   * On app start and resume: the simulation catches up (§7.3), then the comeback check
   * (§6.4) and the week rollover (§9) run. In that order, so the hours away are simulated on
   * the levels the hero had during them. Calls made while one is in flight share it. Never
   * throws: a failed check must not block the app.
   */
  onOpen(): Promise<void> {
    this.opening ??= (async () => {
      try {
        const game = await this.ready();
        if (!(await game.settings())) return;
        await this.catchUp();
        await game.applyComeback(today());
        await game.closeWeeks(today());
      } catch (error) {
        console.error('Opening checks failed', error);
      } finally {
        this.opening = null;
      }
    })();
    return this.opening;
  }

  /** Waits for an opening check in flight, so a page doesn't read the state from before it. */
  async settled(): Promise<void> {
    await this.opening;
  }

  /**
   * §7.3: runs the simulation up to now. Logs the run's length and time to the console,
   * which is how the 50 ms budget (§13) is checked on a phone's web view.
   */
  async catchUp(): Promise<void> {
    const game = await this.ready();
    const t0 = performance.now();
    const { steps } = await game.catchUp();
    if (steps > 0) console.info(`Simulated ${steps} h in ${Math.round(performance.now() - t0)} ms`);
  }
}

/** On the Playtest Hub, which hero is asked once, before anything opens the database (§11). */
export const heroNotChosen: CanActivateFn = () => (needsHeroChoice() ? true : inject(Router).parseUrl('/today'));

/** Sends a player who has not finished first run to the welcome flow. */
export const firstRunDone: CanActivateFn = async () => {
  const router = inject(Router);
  if (needsHeroChoice()) return router.parseUrl('/choose');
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
  if (needsHeroChoice()) return router.parseUrl('/choose');
  const settings = await (await inject(Store).ready()).settings();
  return settings ? router.parseUrl('/today') : true;
};
