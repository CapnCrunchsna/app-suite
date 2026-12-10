/**
 * The reward screen (spec §11), shown after logging: conditioning gained with the bar
 * animating, tokens gained, the promotion celebration or a neutral recalibration, then
 * "While you were away": the unseen journal entries, newest last, plus gold. The caller
 * marks the entries seen when it closes.
 *
 * Item drops join it with Phase 3's gear.
 */

import { ChangeDetectionStrategy, Component, computed, inject, input, signal, type AfterViewInit } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { IonContent } from '@ionic/angular/ion-content';
import { ModalController } from '@ionic/angular/modal-controller';
import { TRACKS } from '@metrum/fit-for-the-realm-content';
import type { JournalEntry, LogResult } from '@metrum/fit-for-the-realm-data';
import { CONDITIONING_MAX, rungLabelAt, type Tier } from '@metrum/fit-for-the-realm-domain';
import { journalText } from '../shared/journal-text';

const TIER_NAMES: Record<Tier, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

@Component({
  selector: 'ffr-reward-modal',
  imports: [IonContent, IonButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-content class="ion-padding">
      <section class="headline" [class.promoted]="headline().promoted">
        <p class="when">{{ yesterday() ? 'Logged for yesterday' : 'Logged' }}</p>
        <h1>{{ headline().title }}</h1>
        <p>{{ headline().message }}</p>
      </section>

      <section class="gains">
        <div class="row">
          <span>Conditioning</span>
          <strong>+{{ gained() }}</strong>
        </div>
        <div class="bar" role="progressbar" aria-label="Conditioning" [attr.aria-valuenow]="result().rewards.conditioningAfter" aria-valuemin="0" [attr.aria-valuemax]="max">
          <div class="fill" [style.width.%]="barPct()"></div>
        </div>
        <div class="row">
          <span>Effort tokens</span>
          <strong>+{{ result().rewards.tokens }}</strong>
        </div>
      </section>

      <section class="away">
        <h2>While you were away</h2>
        <ul>
          @for (line of lines(); track $index) {
            <li>{{ line }}</li>
          } @empty {
            <li class="quiet">Your hero is on the road.</li>
          }
          @if (goldEarned() > 0) {
            <li class="gold">+{{ goldEarned() }} gold on the road · {{ purse() }} in the purse</li>
          }
        </ul>
      </section>

      <ion-button expand="block" (click)="close()">Onward</ion-button>
    </ion-content>
  `,
  styles: `
    .headline { text-align: center; margin: 24px 0 16px; }
    .headline h1 { margin: 4px 0 8px; font-size: 1.5rem; }
    .headline p { margin: 0; }
    .headline.promoted h1 { color: var(--ion-color-primary); }
    .when { text-transform: uppercase; font-size: 0.8rem; letter-spacing: 0.06em; color: var(--ion-color-medium); }
    .gains { margin: 16px 0; }
    .row { display: flex; justify-content: space-between; margin: 8px 0 4px; }
    .bar { height: 12px; border-radius: 6px; background: var(--ion-color-light); overflow: hidden; }
    .fill { height: 100%; background: var(--ion-color-primary); transition: width 900ms ease-out; }
    .away h2 { font-size: 1.1rem; margin: 24px 0 8px; }
    .away ul { list-style: none; padding: 0; margin: 0 0 24px; }
    .away li { padding: 6px 0; border-bottom: 1px solid var(--ion-color-light); }
    .away .quiet { color: var(--ion-color-medium); }
    .away .gold { font-weight: 600; border: 0; }
  `,
})
export class RewardModal implements AfterViewInit {
  private readonly modals = inject(ModalController);

  readonly result = input.required<LogResult>();
  readonly yesterday = input(false);
  /** The unseen journal entries, oldest first. */
  readonly away = input<readonly JournalEntry[]>([]);
  /** The hero's gold after logging. */
  readonly purse = input(0);

  protected readonly max = CONDITIONING_MAX;
  private readonly animated = signal(false);

  protected readonly gained = computed(() => this.result().rewards.conditioningAfter - this.result().rewards.conditioningBefore);
  protected readonly barPct = computed(() => {
    const r = this.result().rewards;
    return (100 * (this.animated() ? r.conditioningAfter : r.conditioningBefore)) / CONDITIONING_MAX;
  });
  protected readonly lines = computed(() => this.away().filter((e) => e.kind !== 'gold').map(journalText));
  protected readonly goldEarned = computed(() =>
    this.away()
      .filter((e) => e.kind === 'gold')
      .reduce((sum, e) => sum + Number(e.payload['amount'] ?? 0), 0),
  );
  protected readonly headline = computed(() => headline(this.result()));

  ngAfterViewInit(): void {
    // Let the bar paint at the old value first, so the width transition runs.
    setTimeout(() => this.animated.set(true), 150);
  }

  protected close(): void {
    void this.modals.dismiss(undefined, 'close');
  }
}

function headline(r: LogResult): { title: string; message: string; promoted: boolean } {
  const track = TRACKS[r.session.trackId].name;
  const done = `${TIER_NAMES[r.session.tier]}: ${rungLabelAt(r.session.trackId, r.session.rungIndex)}`;
  switch (r.change?.reason) {
    case 'promote':
    case 'fast_track':
      return { title: `${track} level up!`, message: `${done}. Your old Hard is now your Medium.`, promoted: true };
    case 'comeback_return':
      return { title: `${track} is back`, message: `${done}. You're back where you were before the break.`, promoted: true };
    case 'ease_off':
      return { title: done, message: `Recalibrated ${track.toLowerCase()} to fit where you are.`, promoted: false };
    default:
      return { title: done, message: 'Well done. Every day you show up counts.', promoted: false };
  }
}
