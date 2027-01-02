/**
 * The Settings tab (spec §11): hero name, reminder time (§10), weekly goal (§9.1), redo
 * placement, back up or restore, reset progress and delete all data. On the Playtest Hub a section says which
 * hero this is and changes over to the other, and the test hero's moves the calendar forward so the daily loop can be played quickly.
 *
 * Every field saves as soon as it holds a valid value, as in Meal Planner.
 */

import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { ViewWillEnter } from '@ionic/angular';
import { AlertController } from '@ionic/angular/alert-controller';
import { ModalController } from '@ionic/angular/modal-controller';
import { IonButton } from '@ionic/angular/ion-button';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonIcon } from '@ionic/angular/ion-icon';
import { IonInput } from '@ionic/angular/ion-input';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { IonListHeader } from '@ionic/angular/ion-list-header';
import { IonNote } from '@ionic/angular/ion-note';
import { IonSpinner } from '@ionic/angular/ion-spinner';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { ROTATION_ORDER, TRACKS, type TrackId } from '@metrum/fit-for-the-realm-content';
import type { Settings, TrackState } from '@metrum/fit-for-the-realm-data';
import { addIcons } from 'ionicons';
import { addOutline, removeOutline } from 'ionicons/icons';
import { Store } from '../data/store';
import { Reminders, type ReminderPermission } from '../platform/reminders';
import { dayOffset, forgetRoadSeen, hubUrl, isPlaytest, onHub, resetDayOffset, skipDays, switchHero, today } from '../platform/playtest';
import { eventValue } from '../shared/events';
import { BackupModal } from './backup-modal';
import { PlacementModal } from './placement-modal';

@Component({
  selector: 'ffr-settings-page',
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonSpinner, IonList, IonListHeader, IonItem, IonLabel, IonInput, IonNote, IonButton, IonIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Settings</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @if (failure()) {
        <div class="empty-state" role="alert"><p>{{ failure() }}</p></div>
      } @else if (settings(); as s) {
        <ion-list lines="full">
          <ion-list-header><ion-label>Your hero</ion-label></ion-list-header>
          <ion-item>
            <ion-input label="Name" labelPlacement="fixed" autocapitalize="words" maxlength="30" [value]="s.heroName" (ionChange)="saveName($event)" />
          </ion-item>
          <ion-item>
            <ion-input label="Reminder" labelPlacement="fixed" type="time" [value]="s.notifyTime" (ionChange)="saveTime($event)" />
          </ion-item>
          <ion-item>
            <ion-label>Weekly goal<p>Active days a week</p></ion-label>
            <ion-button slot="end" fill="outline" aria-label="Lower goal" [disabled]="s.weeklyGoal <= 1" (click)="stepGoal(-1)">
              <ion-icon slot="icon-only" name="remove-outline" />
            </ion-button>
            <span slot="end" class="stepper-value">{{ s.weeklyGoal }}</span>
            <ion-button slot="end" fill="outline" aria-label="Raise goal" [disabled]="s.weeklyGoal >= 7" (click)="stepGoal(1)">
              <ion-icon slot="icon-only" name="add-outline" />
            </ion-button>
          </ion-item>
          <ion-item lines="none">
            <ion-note class="ion-text-wrap">{{ reminderNote() }} A week that meets the goal earns a chest.</ion-note>
          </ion-item>
        </ion-list>

        <ion-list lines="full">
          <ion-list-header><ion-label>Redo placement</ion-label></ion-list-header>
          @for (t of tracks(); track t.trackId) {
            <ion-item button (click)="replace(t.trackId)">
              <ion-label>{{ name(t.trackId) }}<p>Level {{ t.level }}</p></ion-label>
            </ion-item>
          }
        </ion-list>

        <ion-list lines="full">
          <ion-list-header><ion-label>Your data</ion-label></ion-list-header>
          <ion-item button (click)="backUp()">
            <ion-label>Back up or restore<p>Everything your hero has done, in one file to keep.</p></ion-label>
          </ion-item>
          @if (restored()) {
            <ion-item lines="none">
              <ion-note class="ion-text-wrap" role="status">Restored. Your hero is back.</ion-note>
            </ion-item>
          }
        </ion-list>

        <ion-list lines="full">
          <ion-list-header><ion-label>Start over</ion-label></ion-list-header>
          <ion-item button (click)="resetProgress()">
            <ion-label color="danger">Reset progress<p>Back to the start: floor 1, no history. Keeps your hero's name, these settings and your placements.</p></ion-label>
          </ion-item>
          <ion-item button (click)="deleteAll()">
            <ion-label color="danger">Delete all data<p>Everything, your name and settings too. The app starts again from the beginning.</p></ion-label>
          </ion-item>
          @if (resetDone()) {
            <ion-item lines="none">
              <ion-note class="ion-text-wrap" role="status">Progress reset. Your hero is back at floor 1.</ion-note>
            </ion-item>
          }
        </ion-list>

        @if (hub) {
          <ion-list lines="full">
            <ion-list-header><ion-label>Playtest Hub</ion-label></ion-list-header>
            <ion-item button (click)="switchHero()">
              <ion-label>
                {{ playtest ? 'Change to your daily hero' : 'Change to the test hero' }}
                <p>{{ playtest ? 'You are playing the test hero.' : 'You are playing your daily hero.' }} Each keeps their own save.</p>
              </ion-label>
            </ion-item>
            <ion-item [href]="hub" target="_self" detail="true"><ion-label>Back to the Playtest Hub</ion-label></ion-item>
          </ion-list>
        }
        @if (playtest) {
          <ion-list lines="full">
            <ion-list-header><ion-label>Test controls</ion-label></ion-list-header>
            <ion-item>
              <ion-label>Game date<p>{{ date() }}{{ offset() ? ' (' + offset() + ' days ahead)' : '' }}</p></ion-label>
            </ion-item>
            <ion-item button (click)="skip(1)"><ion-label>Skip to tomorrow</ion-label></ion-item>
            <ion-item button (click)="skip(10)"><ion-label>Skip 10 days<p>Tries the comeback, the drain and a hero who kept walking</p></ion-label></ion-item>
            <ion-item button [disabled]="!offset()" (click)="resetDate()"><ion-label>Back to the real date</ion-label></ion-item>
            <ion-item lines="none">
              <ion-note class="ion-text-wrap">The test hero's only. Moving back to the real date keeps what you logged on later days, so today may already be done, and the hero waits until the real clock reaches where they got to.</ion-note>
            </ion-item>
          </ion-list>
        }
      } @else {
        <div class="empty-state" aria-busy="true"><ion-spinner /></div>
      }
    </ion-content>
  `,
  styles: `
    .stepper-value { min-width: 2ch; text-align: center; font-variant-numeric: tabular-nums; }
  `,
})
export class SettingsPage implements ViewWillEnter {
  private readonly store = inject(Store);
  private readonly modals = inject(ModalController);
  private readonly alerts = inject(AlertController);
  private readonly reminders = inject(Reminders);
  private readonly router = inject(Router);

  protected readonly playtest = isPlaytest();
  protected readonly settings = signal<Settings | null>(null);
  protected readonly tracks = signal<readonly TrackState[]>([]);
  protected readonly failure = signal<string | null>(null);
  protected readonly date = signal(today());
  protected readonly offset = signal(dayOffset());
  protected readonly resetDone = signal(false);
  private readonly permission = signal<ReminderPermission>('web');
  protected readonly hub = onHub() ? hubUrl() : '';
  protected readonly restored = signal(false);
  protected readonly switchHero = switchHero;

  constructor() {
    addIcons({ addOutline, removeOutline });
  }

  ionViewWillEnter(): void {
    void this.load();
  }

  /** §10: one notification a day, from the installed app only. */
  protected reminderNote(): string {
    switch (this.permission()) {
      case 'web':
        return 'The reminder is a notification at this time each day, from the app installed on your phone.';
      case 'denied':
        return 'Notifications are off for Fit for the Realm in your phone\'s settings, so the daily reminder can\'t show.';
      default:
        return "One notification a day at this time, with that day's task.";
    }
  }

  protected name(id: TrackId): string {
    return TRACKS[id].name;
  }

  protected saveName(event: Event): void {
    const name = eventValue(event).trim();
    if (name) void this.write({ heroName: name });
  }

  protected saveTime(event: Event): void {
    const time = eventValue(event);
    if (/^\d{2}:\d{2}$/.test(time)) void this.write({ notifyTime: time });
  }

  protected stepGoal(delta: number): void {
    const goal = this.settings()?.weeklyGoal;
    if (goal !== undefined) void this.write({ weeklyGoal: goal + delta });
  }

  protected async replace(trackId: TrackId): Promise<void> {
    const modal = await this.modals.create({ component: PlacementModal, componentProps: { trackId } });
    await modal.present();
    const { data, role } = await modal.onDidDismiss<number | null>();
    if (role !== 'confirm' || data === undefined) return;
    await (await this.store.ready()).place(trackId, data);
    void this.reminders.reschedule();
    await this.load();
  }

  protected async skip(days: number): Promise<void> {
    skipDays(days);
    await this.store.onOpen();
    this.refreshDate();
  }

  /** Typed confirmation, as Delete all data has: nothing earned comes back. */
  protected async resetProgress(): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Reset progress?',
      message: 'Your hero goes back to floor 1, and every session, level-up, item and journal entry is cleared. Your name, settings and placements stay. This can’t be undone. Type RESET to confirm.',
      inputs: [{ name: 'confirm', type: 'text', placeholder: 'RESET', attributes: { autocapitalize: 'characters' } }],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Reset', role: 'destructive', handler: (v: { confirm?: string }) => (v.confirm ?? '').trim().toUpperCase() === 'RESET' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'destructive') return;
    try {
      await (await this.store.ready()).resetProgress();
      forgetRoadSeen();
      void this.reminders.reschedule();
      this.resetDone.set(true);
      await this.load();
    } catch (error) {
      this.failure.set(error instanceof Error ? error.message : String(error));
    }
  }

  /** §11: a restored game is opened as if the app had just been. */
  protected async backUp(): Promise<void> {
    const modal = await this.modals.create({ component: BackupModal });
    await modal.present();
    if ((await modal.onDidDismiss()).role !== 'restored') return;
    forgetRoadSeen();
    await this.store.onOpen();
    void this.reminders.reschedule();
    this.restored.set(true);
    await this.load();
  }

  /** §11: typed confirmation "DELETE"; then first run again. */
  protected async deleteAll(): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Delete all data?',
      message: 'Everything goes: your hero, every session, item and building, your name and these settings. This can’t be undone. Type DELETE to confirm.',
      inputs: [{ name: 'confirm', type: 'text', placeholder: 'DELETE', attributes: { autocapitalize: 'characters' } }],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Delete', role: 'destructive', handler: (v: { confirm?: string }) => (v.confirm ?? '').trim().toUpperCase() === 'DELETE' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'destructive') return;
    try {
      await (await this.store.ready()).deleteAll();
      forgetRoadSeen();
      void this.reminders.reschedule();
      await this.router.navigateByUrl('/welcome', { replaceUrl: true });
    } catch (error) {
      this.failure.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected resetDate(): void {
    resetDayOffset();
    this.refreshDate();
  }

  private refreshDate(): void {
    this.date.set(today());
    this.offset.set(dayOffset());
  }

  private async write(change: Partial<Pick<Settings, 'heroName' | 'notifyTime' | 'weeklyGoal'>>): Promise<void> {
    try {
      this.settings.set(await (await this.store.ready()).updateSettings(change, today()));
      if (change.notifyTime !== undefined) void this.reminders.reschedule();
    } catch (error) {
      this.failure.set(error instanceof Error ? error.message : String(error));
    }
  }

  private async load(): Promise<void> {
    try {
      const game = await this.store.ready();
      const [settings, tracks, permission] = await Promise.all([game.settings(), game.tracks(), this.reminders.permission()]);
      this.permission.set(permission);
      this.settings.set(settings);
      this.tracks.set(ROTATION_ORDER.flatMap((id) => tracks.filter((t) => t.trackId === id && t.placedAt !== null)));
      this.refreshDate();
      this.failure.set(null);
    } catch (error) {
      this.failure.set(error instanceof Error ? error.message : String(error));
    }
  }
}
