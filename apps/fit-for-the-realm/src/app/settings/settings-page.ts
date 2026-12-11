/**
 * The Settings tab (spec §11): hero name, reminder time, weekly goal and redo placement.
 * Export and Delete all data arrive in Phase 5. In playtest mode (the Playtest Hub) a
 * Playtest section moves the calendar forward so the daily loop can be played quickly.
 *
 * Every field saves as soon as it holds a valid value, as in Meal Planner.
 */

import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import type { ViewWillEnter } from '@ionic/angular';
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
import { dayOffset, hubUrl, isPlaytest, resetDayOffset, roadView, setRoadView, skipDays, today, type RoadView } from '../platform/playtest';
import { eventValue } from '../shared/events';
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
            <ion-note class="ion-text-wrap">The reminder and the weekly goal start working in a later build; they are saved now.</ion-note>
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

        @if (playtest) {
          <ion-list lines="full">
            <ion-list-header><ion-label>Playtest</ion-label></ion-list-header>
            <ion-item [href]="hub" target="_self" detail="true"><ion-label>Back to the Playtest Hub</ion-label></ion-item>
            <ion-item>
              <ion-label>Game date<p>{{ date() }}{{ offset() ? ' (' + offset() + ' days ahead)' : '' }}</p></ion-label>
            </ion-item>
            <ion-item button (click)="skip(1)"><ion-label>Skip to tomorrow</ion-label></ion-item>
            <ion-item button (click)="skip(10)"><ion-label>Skip 10 days<p>Tries the comeback, the drain and a hero who kept walking</p></ion-label></ion-item>
            <ion-item button [disabled]="!offset()" (click)="resetDate()"><ion-label>Back to the real date</ion-label></ion-item>
            <ion-item button (click)="toggleRoad()">
              <ion-label>Road view: {{ road() === 'floors' ? 'floors' : 'zones' }}<p>{{ road() === 'floors' ? 'Ten floors a zone, a boss every tenth. Tap for the ten zones.' : 'The ten named zones. Tap to try floors, a boss every tenth.' }}</p></ion-label>
            </ion-item>
            <ion-item lines="none">
              <ion-note class="ion-text-wrap">Only in the Playtest Hub. Moving back to the real date keeps what you logged on later days, so today may already be done, and the hero waits until the real clock reaches where they got to.</ion-note>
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

  protected readonly playtest = isPlaytest();
  protected readonly settings = signal<Settings | null>(null);
  protected readonly tracks = signal<readonly TrackState[]>([]);
  protected readonly failure = signal<string | null>(null);
  protected readonly date = signal(today());
  protected readonly offset = signal(dayOffset());
  protected readonly road = signal<RoadView>(roadView());
  protected readonly hub = this.playtest ? hubUrl() : '';

  constructor() {
    addIcons({ addOutline, removeOutline });
  }

  ionViewWillEnter(): void {
    void this.load();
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
    await this.load();
  }

  protected async skip(days: number): Promise<void> {
    skipDays(days);
    await this.store.onOpen();
    this.refreshDate();
  }

  protected toggleRoad(): void {
    setRoadView(this.road() === 'floors' ? 'zones' : 'floors');
    this.road.set(roadView());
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
      this.settings.set(await (await this.store.ready()).updateSettings(change));
    } catch (error) {
      this.failure.set(error instanceof Error ? error.message : String(error));
    }
  }

  private async load(): Promise<void> {
    try {
      const game = await this.store.ready();
      const [settings, tracks] = await Promise.all([game.settings(), game.tracks()]);
      this.settings.set(settings);
      this.tracks.set(ROTATION_ORDER.flatMap((id) => tracks.filter((t) => t.trackId === id && t.placedAt !== null)));
      this.refreshDate();
      this.failure.set(null);
    } catch (error) {
      this.failure.set(error instanceof Error ? error.message : String(error));
    }
  }
}
