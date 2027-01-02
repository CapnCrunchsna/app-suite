import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { IonApp } from '@ionic/angular/ion-app';
import { IonRouterOutlet } from '@ionic/angular/ion-router-outlet';
import { Platform } from '@ionic/angular/platform';
import { Database } from './data/database';
import { Store } from './data/store';
import { needsHeroChoice } from './platform/playtest';
import { Reminders } from './platform/reminders';

@Component({
  selector: 'ffr-root',
  imports: [IonApp, IonRouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ion-app><ion-router-outlet /></ion-app>`,
})
export class App {
  constructor() {
    // Open (and migrate) while the first page renders rather than when it first asks. On the
    // Playtest Hub which database that is waits for the player to say which hero.
    const database = inject(Database);
    if (!needsHeroChoice()) {
      database
        .ready()
        .then((version) => console.info(`Database ready at schema version ${version}`))
        .catch((error) => console.error('Could not open the database', error));
    }
    // Asks a browser not to clear the save when space runs short. It may say no, and nothing changes then.
    if (!Capacitor.isNativePlatform()) void navigator.storage?.persist?.().catch(() => false);

    // §7.3, §6.4 and §9: the simulation catches up, a comeback is checked and finished weeks
    // close when the app opens and whenever it comes back to the front; then §10's reminders
    // are scheduled afresh, so their text follows the current levels.
    const store = inject(Store);
    const reminders = inject(Reminders);
    const open = () => {
      if (!needsHeroChoice()) void store.onOpen().then(() => reminders.reschedule());
    };
    open();
    // visibilitychange fires in Android's WebView on resume as well as in a browser tab.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') open();
    });

    if (Capacitor.isNativePlatform()) {
      // Android's Back button reaches Ionic only while a JS listener exists (Meal Planner
      // DECISIONS.md). With it, Ionic closes the open overlay or pops the page, and this
      // lowest-priority handler leaves the app when nothing is left to close.
      void CapacitorApp.addListener('backButton', () => undefined);
      inject(Platform).backButton.subscribeWithPriority(-1, () => void CapacitorApp.exitApp());
    }
  }
}
