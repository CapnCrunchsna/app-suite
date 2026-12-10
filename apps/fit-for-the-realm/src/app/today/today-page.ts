/**
 * The Today tab (spec §5, §11): today's track and its three tiers, "Do something else
 * today", "Log yesterday", and "I did it" → "How did that feel?".
 *
 * Phase 1 shows the logging result on this page. The reward screen, with conditioning,
 * drops and "While you were away", replaces it in Phase 2.
 */

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import type { ViewWillEnter } from '@ionic/angular';
import { ActionSheetController } from '@ionic/angular/action-sheet-controller';
import { IonButton } from '@ionic/angular/ion-button';
import { IonCard } from '@ionic/angular/ion-card';
import { IonCardContent } from '@ionic/angular/ion-card-content';
import { IonCardHeader } from '@ionic/angular/ion-card-header';
import { IonCardSubtitle } from '@ionic/angular/ion-card-subtitle';
import { IonCardTitle } from '@ionic/angular/ion-card-title';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonSpinner } from '@ionic/angular/ion-spinner';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { TRACKS, type TrackId } from '@metrum/fit-for-the-realm-content';
import { DayAlreadyLoggedError, type JournalEntry, type LogResult, type Session } from '@metrum/fit-for-the-realm-data';
import { addDays, offersFor, rungLabel, rungLabelAt, type Feel, type Offer, type Tier } from '@metrum/fit-for-the-realm-domain';
import { Store } from '../data/store';
import { isPlaytest, today } from '../platform/playtest';

interface View {
  readonly date: string;
  readonly due: TrackId | null;
  readonly levels: Readonly<Partial<Record<TrackId, number>>>;
  readonly available: readonly TrackId[];
  readonly todaySession: Session | null;
  readonly yesterdayOpen: boolean;
  readonly comebacks: readonly JournalEntry[];
}

const TIER_NAMES: Record<Tier, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const FEELS: { feel: Feel; text: string }[] = [
  { feel: 'easy', text: 'Too easy' },
  { feel: 'right', text: 'About right' },
  { feel: 'much', text: 'Too much' },
];

@Component({
  selector: 'ffr-today-page',
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonSpinner, IonButton, IonCard, IonCardHeader, IonCardTitle, IonCardSubtitle, IonCardContent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Today</ion-title>
        @if (playtest) {
          <span slot="end" class="playtest-date">{{ view()?.date }}</span>
        }
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      @if (failure()) {
        <div class="empty-state" role="alert"><p class="error">{{ failure() }}</p></div>
      } @else if (view(); as v) {
        @for (entry of v.comebacks; track entry.id) {
          <ion-card color="light">
            <ion-card-content>
              <p>{{ entry.payload['message'] }}</p>
              <ion-button size="small" fill="clear" (click)="dismiss(entry.id)">OK</ion-button>
            </ion-card-content>
          </ion-card>
        }

        @if (result(); as r) {
          <ion-card class="result" [class.promoted]="r.promoted">
            <ion-card-header>
              <ion-card-subtitle>{{ r.when }}</ion-card-subtitle>
              <ion-card-title>{{ r.title }}</ion-card-title>
            </ion-card-header>
            <ion-card-content>{{ r.message }}</ion-card-content>
          </ion-card>
        }

        @if (pickingDate(); as date) {
          @if (trackId(); as id) {
            <section class="task">
              @if (date !== v.date) {
                <p class="mode">Logging yesterday</p>
              }
              <h1>{{ trackName(id) }}</h1>
              <p class="unit">{{ unitNote(id) }}</p>
              @for (offer of offers(); track offer.tier) {
                <ion-card button class="tier" [class.selected]="selected() === offer.tier" (click)="selected.set(offer.tier)">
                  <ion-card-header>
                    <ion-card-subtitle>{{ tierName(offer.tier) }}</ion-card-subtitle>
                    <ion-card-title>{{ label(id, offer) }}</ion-card-title>
                  </ion-card-header>
                  <ion-card-content>{{ cue(id, offer) }}</ion-card-content>
                </ion-card>
              }
              <ion-button expand="block" [disabled]="!selected() || busy()" (click)="didIt(date, id)">I did it</ion-button>
              <div class="links">
                @if (v.available.length > 1) {
                  <ion-button fill="clear" size="small" (click)="swap(v)">Do something else today</ion-button>
                }
                @if (date !== v.date) {
                  <ion-button fill="clear" size="small" (click)="cancelYesterday()">Back to today</ion-button>
                }
              </div>
            </section>
          } @else {
            <div class="empty-state"><p>No task is ready. Place a track in Settings to start.</p></div>
          }
        } @else {
          <section class="task">
            @if (v.todaySession; as s) {
              <p class="mode">Done today</p>
              <h1>{{ trackName(s.trackId) }}</h1>
              <p>{{ tierName(s.tier) }}: {{ sessionLabel(s) }}</p>
            }
            @if (v.due; as next) {
              <p class="tomorrow">Tomorrow: {{ trackName(next) }}</p>
            }
          </section>
        }

        @if (v.yesterdayOpen && pickingDate() !== yesterday(v)) {
          <ion-button fill="outline" expand="block" class="yesterday" (click)="logYesterday()">Log yesterday</ion-button>
        }
      } @else {
        <div class="empty-state" aria-busy="true"><ion-spinner /></div>
      }
    </ion-content>
  `,
  styles: `
    .task h1 { margin: 4px 0 4px; font-size: 1.6rem; }
    .unit, .mode, .tomorrow { color: var(--ion-color-medium); margin: 0 0 12px; }
    .mode { text-transform: uppercase; font-size: 0.8rem; letter-spacing: 0.06em; color: var(--ion-color-primary); }
    .tier { margin: 0 0 12px; border: 2px solid transparent; }
    .tier.selected { border-color: var(--ion-color-primary); }
    .links { display: flex; flex-wrap: wrap; justify-content: center; margin-top: 4px; }
    .yesterday { margin-top: 24px; }
    .result.promoted ion-card-title { color: var(--ion-color-primary); }
    .playtest-date { padding: 0 12px; font-size: 0.8rem; color: var(--ion-color-medium); }
    .error { color: var(--ion-color-danger); }
  `,
})
export class TodayPage implements ViewWillEnter {
  private readonly store = inject(Store);
  private readonly sheets = inject(ActionSheetController);

  protected readonly playtest = isPlaytest();
  protected readonly view = signal<View | null>(null);
  protected readonly failure = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly selected = signal<Tier | null>(null);
  /** A track swapped in for today only (§5.2); not stored. */
  private readonly swapped = signal<{ date: string; trackId: TrackId } | null>(null);
  /** Set while logging yesterday (§5.5). */
  private readonly loggingYesterday = signal(false);
  protected readonly result = signal<{ when: string; title: string; message: string; promoted: boolean } | null>(null);

  /** The day being picked for, or null when there is nothing to pick. */
  protected readonly pickingDate = computed(() => {
    const v = this.view();
    if (!v) return null;
    if (this.loggingYesterday() && v.yesterdayOpen) return this.yesterday(v);
    return v.todaySession ? null : v.date;
  });

  protected readonly trackId = computed<TrackId | null>(() => {
    const v = this.view();
    if (!v) return null;
    const swap = this.swapped();
    return swap && swap.date === this.pickingDate() ? swap.trackId : v.due;
  });

  protected readonly offers = computed<readonly Offer[]>(() => {
    const id = this.trackId();
    const level = id ? this.view()?.levels[id] : undefined;
    return id && level !== undefined ? offersFor(id, level) : [];
  });

  ionViewWillEnter(): void {
    void this.load();
  }

  protected yesterday(v: View): string {
    return addDays(v.date, -1);
  }

  protected trackName(id: TrackId): string {
    return TRACKS[id].name;
  }

  protected unitNote(id: TrackId): string {
    return TRACKS[id].unitNote;
  }

  protected tierName(tier: Tier): string {
    return TIER_NAMES[tier];
  }

  protected label(id: TrackId, offer: Offer): string {
    return rungLabel(TRACKS[id], offer.rung);
  }

  protected cue(id: TrackId, offer: Offer): string {
    return TRACKS[id].variants[offer.rung.variant]?.cue ?? '';
  }

  protected sessionLabel(s: Session): string {
    return rungLabelAt(s.trackId, s.rungIndex);
  }

  protected logYesterday(): void {
    this.selected.set(null);
    this.result.set(null);
    this.loggingYesterday.set(true);
  }

  protected cancelYesterday(): void {
    this.selected.set(null);
    this.loggingYesterday.set(false);
  }

  protected async dismiss(id: string): Promise<void> {
    await (await this.store.ready()).markSeen([id]);
    await this.load();
  }

  protected async swap(v: View): Promise<void> {
    const date = this.pickingDate();
    const current = this.trackId();
    if (!date) return;
    const sheet = await this.sheets.create({
      header: 'Do something else today',
      buttons: [
        ...v.available
          .filter((id) => id !== current)
          .map((id) => ({
            text: TRACKS[id].name,
            handler: () => {
              this.swapped.set({ date, trackId: id });
              this.selected.set(null);
            },
          })),
        { text: 'Cancel', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  protected async didIt(date: string, trackId: TrackId): Promise<void> {
    const tier = this.selected();
    if (!tier) return;
    const sheet = await this.sheets.create({
      header: 'How did that feel?',
      buttons: [...FEELS.map(({ feel, text }) => ({ text, data: feel })), { text: 'Cancel', role: 'cancel' }],
    });
    await sheet.present();
    const { data, role } = await sheet.onDidDismiss<Feel>();
    // Dismissing without answering writes nothing (§5.4 step 3).
    if (role === 'cancel' || role === 'backdrop' || !data) return;

    this.busy.set(true);
    try {
      const game = await this.store.ready();
      const r = await game.logSession({ localDate: date, trackId, tier, feel: data });
      this.result.set(describe(r, date !== this.view()?.date));
      this.selected.set(null);
      this.swapped.set(null);
      this.loggingYesterday.set(false);
      await this.load();
    } catch (error) {
      this.failure.set(error instanceof DayAlreadyLoggedError ? 'That day already has a task logged.' : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  private async load(): Promise<void> {
    try {
      const game = await this.store.ready();
      const date = today();
      const [due, tracks, available, todaySession, yesterdaySession, comebacks] = await Promise.all([
        game.dueTrack(),
        game.tracks(),
        game.available(),
        game.sessionOn(date),
        game.sessionOn(addDays(date, -1)),
        game.unseenJournal('comeback'),
      ]);
      if (this.view() && this.view()?.date !== date) {
        // The day changed under the page (midnight, or a playtest skip): start the day fresh.
        this.result.set(null);
        this.swapped.set(null);
        this.selected.set(null);
        this.loggingYesterday.set(false);
      }
      this.view.set({
        date,
        due,
        levels: Object.fromEntries(tracks.map((t) => [t.trackId, t.level])),
        available,
        todaySession,
        yesterdayOpen: yesterdaySession === null,
        comebacks,
      });
      this.failure.set(null);
    } catch (error) {
      this.failure.set(error instanceof Error ? error.message : String(error));
    }
  }
}

function describe(r: LogResult, yesterday: boolean): { when: string; title: string; message: string; promoted: boolean } {
  const track = TRACKS[r.session.trackId].name;
  const when = yesterday ? 'Logged for yesterday' : 'Logged';
  const done = `${TIER_NAMES[r.session.tier]}: ${rungLabelAt(r.session.trackId, r.session.rungIndex)}`;
  switch (r.change?.reason) {
    case 'promote':
    case 'fast_track':
      return { when, title: `${track} level up!`, message: `${done}. Your old Hard is now your Medium.`, promoted: true };
    case 'comeback_return':
      return { when, title: `${track} is back`, message: `${done}. You're back where you were before the break.`, promoted: true };
    case 'ease_off':
      return { when, title: done, message: `Recalibrated ${track.toLowerCase()} to fit where you are.`, promoted: false };
    default:
      return { when, title: done, message: 'Well done. Every day you show up counts.', promoted: false };
  }
}
