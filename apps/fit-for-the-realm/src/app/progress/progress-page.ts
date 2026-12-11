/**
 * The Progress tab (spec §11): per placed track, today's Easy/Medium/Hard, the ladder
 * with the current level marked, the progress mirror, and the level history; then the
 * recent weeks, active days against the goal (§9.1).
 */

import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import type { ViewWillEnter } from '@ionic/angular';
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
import { ROTATION_ORDER, TRACKS, type TrackId } from '@metrum/fit-for-the-realm-content';
import type { LevelChangeRow } from '@metrum/fit-for-the-realm-data';
import { MIRROR_DAYS, levelAt, mirrorSentence, offersFor, rungLabelAt, type ChangeReason, type Week } from '@metrum/fit-for-the-realm-domain';
import { Store } from '../data/store';
import { nowDate } from '../platform/playtest';
import { localInstant } from '../platform/reminders';

interface TrackView {
  readonly id: TrackId;
  readonly name: string;
  readonly level: number;
  readonly offers: readonly { tier: string; label: string }[];
  readonly ladder: readonly { index: number; label: string; tier: 'easy' | 'medium' | 'hard' | null }[];
  readonly mirror: string;
  readonly history: readonly { date: string; text: string }[];
  readonly sessions: number;
}

const REASONS: Record<ChangeReason, string> = {
  placement: 'Placed',
  promote: 'Level up',
  fast_track: 'Fast-tracked',
  ease_off: 'Recalibrated',
  comeback: 'Eased in after a break',
  comeback_return: 'Back after a break',
};

@Component({
  selector: 'ffr-progress-page',
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonSpinner, IonCard, IonCardHeader, IonCardTitle, IonCardSubtitle, IonCardContent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Progress</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      @if (failure()) {
        <div class="empty-state" role="alert"><p>{{ failure() }}</p></div>
      } @else if (tracks(); as list) {
        @for (t of list; track t.id) {
          <ion-card>
            <ion-card-header>
              <ion-card-subtitle>Level {{ t.level }} · {{ t.sessions }} {{ t.sessions === 1 ? 'session' : 'sessions' }}</ion-card-subtitle>
              <ion-card-title>{{ t.name }}</ion-card-title>
            </ion-card-header>
            <ion-card-content>
              <div class="offers">
                @for (o of t.offers; track o.tier) {
                  <div><span class="tier">{{ o.tier }}</span>{{ o.label }}</div>
                }
              </div>
              <p class="mirror">{{ t.mirror }}</p>
              <details>
                <summary>The whole ladder</summary>
                <ol class="ladder">
                  @for (rung of t.ladder; track rung.index) {
                    <li [class]="rung.tier ?? ''">{{ rung.label }}</li>
                  }
                </ol>
              </details>
              <details>
                <summary>Level history</summary>
                <ul class="history">
                  @for (h of t.history; track $index) {
                    <li><span class="date">{{ h.date }}</span> {{ h.text }}</li>
                  }
                </ul>
              </details>
            </ion-card-content>
          </ion-card>
        } @empty {
          <div class="empty-state"><p>Finish first run to see your ladders here.</p></div>
        }
        @if (weeks().length) {
          <ion-card>
            <ion-card-header>
              <ion-card-subtitle>Active days against your goal</ion-card-subtitle>
              <ion-card-title>Recent weeks</ion-card-title>
            </ion-card-header>
            <ion-card-content>
              <ul class="weeks">
                @for (w of weeks(); track w.weekStart) {
                  <li>
                    <span class="date">{{ weekName(w.weekStart) }}</span>
                    <span>{{ w.activeDays }} of {{ w.goal }} days</span>
                    <span class="met">{{ w.activeDays >= w.goal ? '✓' : '' }}</span>
                  </li>
                }
              </ul>
            </ion-card-content>
          </ion-card>
        }
      } @else {
        <div class="empty-state" aria-busy="true"><ion-spinner /></div>
      }
    </ion-content>
  `,
  styles: `
    .offers { display: grid; gap: 4px; margin-bottom: 12px; }
    .tier { display: inline-block; min-width: 4.5em; font-weight: 600; text-transform: capitalize; }
    .mirror { margin: 0 0 12px; color: var(--ion-color-step-700, var(--ion-color-dark)); }
    .ladder { margin: 0 0 12px; padding-left: 1.5em; font-size: 0.9rem; color: var(--ion-color-medium); }
    .ladder li.easy, .ladder li.medium, .ladder li.hard { color: var(--ion-text-color); }
    .ladder li.medium { font-weight: 700; color: var(--ion-color-primary); }
    .history { padding-left: 1.2em; margin: 8px 0 0; }
    .date { color: var(--ion-color-medium); font-variant-numeric: tabular-nums; }
    summary { cursor: pointer; color: var(--ion-color-primary); }
    .weeks { list-style: none; padding: 0; margin: 0; display: grid; gap: 4px; }
    .weeks li { display: grid; grid-template-columns: 7em 1fr 1.5em; }
    .met { color: var(--ion-color-success); font-weight: 700; }
  `,
})
export class ProgressPage implements ViewWillEnter {
  private readonly store = inject(Store);
  protected readonly tracks = signal<readonly TrackView[] | null>(null);
  protected readonly failure = signal<string | null>(null);
  protected readonly weeks = signal<readonly Week[]>([]);

  ionViewWillEnter(): void {
    void this.load();
  }

  /** "Week of 2 Mar" in the device's locale. */
  protected weekName(weekStart: string): string {
    return localInstant(weekStart, '12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  private async load(): Promise<void> {
    try {
      const game = await this.store.ready();
      const states = (await game.tracks()).filter((t) => t.placedAt !== null);
      const then = new Date(nowDate().getTime() - MIRROR_DAYS * 86_400_000).toISOString();
      const views: TrackView[] = [];
      for (const id of ROTATION_ORDER) {
        const state = states.find((s) => s.trackId === id);
        if (!state) continue;
        const [changes, sessions] = await Promise.all([game.levelChanges(id), game.sessions(id)]);
        views.push(trackView(id, state.level, changes, sessions.length, then));
      }
      this.tracks.set(views);
      this.weeks.set(await game.weeks());
      this.failure.set(null);
    } catch (error) {
      this.failure.set(error instanceof Error ? error.message : String(error));
    }
  }
}

function trackView(id: TrackId, level: number, changes: readonly LevelChangeRow[], sessions: number, then: string): TrackView {
  const offers = offersFor(id, level);
  const tierAt = new Map(offers.map((o) => [o.rungIndex, o.tier]));
  const past = levelAt(changes.map((c) => ({ at: c.at, to: c.toLevel })), then);
  return {
    id,
    name: TRACKS[id].name,
    level,
    offers: offers.map((o) => ({ tier: o.tier, label: rungLabelAt(id, o.rungIndex) })),
    ladder: TRACKS[id].ladder.map((_, index) => ({ index, label: rungLabelAt(id, index), tier: tierAt.get(index) ?? null })),
    mirror: past ? mirrorSentence(id, past, level) : '',
    history: [...changes].reverse().map((c) => ({
      date: c.at.slice(0, 10),
      text: c.fromLevel === null ? `${REASONS[c.reason]} at level ${c.toLevel}` : `${REASONS[c.reason]}: ${c.fromLevel} → ${c.toLevel}`,
    })),
    sessions,
  };
}
