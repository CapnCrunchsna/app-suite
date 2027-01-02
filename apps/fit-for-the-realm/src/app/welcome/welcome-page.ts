/**
 * First run (spec §11): the one-time note, the hero's name and reminder time, then
 * placement for walk, push and legs. Nothing is written until the last step, so leaving
 * half way starts over cleanly.
 */

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonButton } from '@ionic/angular/ion-button';
import { IonContent } from '@ionic/angular/ion-content';
import { IonFooter } from '@ionic/angular/ion-footer';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonInput } from '@ionic/angular/ion-input';
import { IonItem } from '@ionic/angular/ion-item';
import { IonList } from '@ionic/angular/ion-list';
import { IonNote } from '@ionic/angular/ion-note';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { DISCLAIMER, STARTING_TRACKS, type TrackId } from '@metrum/fit-for-the-realm-content';
import { Store } from '../data/store';
import { heroMode, switchHero } from '../platform/playtest';
import { Reminders } from '../platform/reminders';
import { eventValue } from '../shared/events';
import { PlacementList, toChoice } from '../shared/placement-list';

type Step = 'intro' | 'hero' | TrackId;

@Component({
  selector: 'ffr-welcome-page',
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonFooter, IonButton, IonList, IonItem, IonInput, IonNote, PlacementList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Fit for the Realm</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      @switch (step()) {
        @case ('intro') {
          <div class="welcome">
            <p class="tagline">Strength Earned. Legends Forged.</p>
            <p>Each day brings one task at three levels: Easy, Medium and Hard. Do one, tap Done, and your tasks grow with you.</p>
            <p class="note">{{ disclaimer }}</p>
            @if (other) {
              <ion-button fill="clear" size="small" (click)="switchHero()">{{ other }}</ion-button>
            }
          </div>
        }
        @case ('hero') {
          <ion-list lines="full">
            <ion-item>
              <ion-input label="Your hero's name" labelPlacement="stacked" autocapitalize="words" [value]="name()" maxlength="30" (ionInput)="name.set(value($event))" />
            </ion-item>
            <ion-item>
              <ion-input label="Daily reminder" labelPlacement="stacked" type="time" [value]="time()" (ionInput)="time.set(value($event))" />
            </ion-item>
            <ion-item lines="none">
              <ion-note class="ion-text-wrap">One reminder a day, at this time, with that day's task. On your phone, the app asks to send notifications once you begin.</ion-note>
            </ion-item>
          </ion-list>
        }
        @default {
          <!-- One list per track, so a choice never carries over from the previous track's radios. -->
          @for (id of placingTracks(); track id) {
            <ffr-placement-list [trackId]="id" [value]="placements()[id]" (chosen)="choose($event)" />
          }
        }
      }
      @if (error()) {
        <p class="error ion-padding" role="alert">{{ error() }}</p>
      }
    </ion-content>
    <ion-footer>
      <ion-toolbar>
        <div class="footer-buttons">
          @if (stepIndex() > 0) {
            <ion-button fill="clear" (click)="back()">Back</ion-button>
          }
          <ion-button [disabled]="!canContinue() || busy()" (click)="next()">{{ isLast() ? 'Begin' : 'Continue' }}</ion-button>
        </div>
      </ion-toolbar>
    </ion-footer>
  `,
  styles: `
    .welcome { padding: 32px 24px; display: flex; flex-direction: column; gap: 16px; }
    .welcome p { margin: 0; line-height: 1.5; }
    .tagline { font-size: 1.4rem; font-weight: 700; color: var(--ion-color-primary); }
    .note { color: var(--ion-color-medium); font-size: 0.9rem; }
    .footer-buttons { display: flex; justify-content: flex-end; gap: 8px; padding: 0 8px; }
    .error { color: var(--ion-color-danger); }
  `,
})
export class WelcomePage {
  /** On the Playtest Hub: the way back from the hero not meant (§11). */
  protected readonly other = { daily: 'Play the test hero instead', test: 'Play my daily hero instead', none: '' }[heroMode() ?? 'none'];
  protected readonly switchHero = switchHero;

  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly reminders = inject(Reminders);

  private readonly steps: readonly Step[] = ['intro', 'hero', ...STARTING_TRACKS];
  protected readonly disclaimer = DISCLAIMER;
  protected readonly stepIndex = signal(0);
  protected readonly step = computed(() => this.steps[this.stepIndex()]);
  protected readonly isLast = computed(() => this.stepIndex() === this.steps.length - 1);
  protected readonly placingTrack = computed(() => (STARTING_TRACKS as readonly string[]).includes(this.step()) ? (this.step() as TrackId) : null);
  protected readonly placingTracks = computed(() => {
    const id = this.placingTrack();
    return id ? [id] : [];
  });

  protected readonly name = signal('');
  protected readonly time = signal('08:00');
  protected readonly placements = signal<Partial<Record<TrackId, number>>>({});
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly canContinue = computed(() => {
    const step = this.step();
    if (step === 'intro') return true;
    if (step === 'hero') return this.name().trim().length > 0 && /^\d{2}:\d{2}$/.test(this.time());
    return this.placements()[step] !== undefined;
  });

  protected value(event: Event): string {
    return eventValue(event);
  }

  protected choose(index: number): void {
    const track = this.placingTrack();
    if (track) this.placements.update((p) => ({ ...p, [track]: index }));
  }

  protected back(): void {
    this.stepIndex.update((i) => Math.max(0, i - 1));
  }

  protected async next(): Promise<void> {
    if (!this.isLast()) {
      this.stepIndex.update((i) => i + 1);
      return;
    }
    this.busy.set(true);
    try {
      const game = await this.store.ready();
      const placements = Object.fromEntries(Object.entries(this.placements()).map(([id, v]) => [id, toChoice(v as number)]));
      await game.firstRun({ heroName: this.name().trim(), notifyTime: this.time(), placements });
      // §10: the first schedule, which on Android 13+ asks for the notification permission.
      void this.reminders.reschedule();
      await this.router.navigateByUrl('/today', { replaceUrl: true });
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }
}
