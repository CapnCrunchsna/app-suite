/**
 * The mini-game sketches, opened from Today in playtest mode only (spec §11): two playable
 * ideas, so the choice between them is made by playing. They read the hero and the week, and
 * save nothing.
 */

import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { IonButtons } from '@ionic/angular/ion-buttons';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { ModalController } from '@ionic/angular/modal-controller';
import { ZONES } from '@metrum/fit-for-the-realm-content';
import { HeroCanvas } from '../hero/hero-canvas';
import { BARE, type Look } from '../hero/scene';
import { BOTTOM, climbOut, openDoor, startDelve, type Delve } from './delve';
import { BOSS_HEARTS, playRound, startDuel, TELLS, type Duel, type Move } from './duel';

/** The sketches count at least this many active days, so there is something to play on a Monday. */
const FEWEST_DAYS = 3;

const MOVES: readonly { move: Move; text: string }[] = [
  { move: 'strike', text: 'Strike' },
  { move: 'guard', text: 'Guard' },
  { move: 'dodge', text: 'Dodge' },
];

@Component({
  selector: 'ffr-sketch-modal',
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, HeroCanvas],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Mini-game sketches</ion-title>
        <ion-buttons slot="end"><ion-button (click)="close()">Close</ion-button></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      @if (duel(); as d) {
        <ffr-hero-canvas framing="portrait" [height]="190" [zone]="d.zone" [look]="look()" [bossBeaten]="d.over === 'won'" />
        <p class="sides">
          <span [attr.aria-label]="'You: ' + d.hearts + ' hearts'">You {{ pips(d.hearts, d.maxHearts, '♥', '♡') }}</span>
          <span [attr.aria-label]="bossName() + ': ' + d.boss + ' left'">{{ pips(d.boss, bossHearts, '■', '□') }}</span>
        </p>
        <p class="said" role="status">{{ d.said }}</p>
        @if (d.over) {
          <h2>{{ d.over === 'won' ? bossName() + ' falls' : 'You fall back to camp' }}</h2>
          <p>{{ d.over === 'won' ? 'In the real game this is how a boss would fall, once your power is high enough.' : 'In the real game you would keep everything and try again tomorrow.' }}</p>
          <ion-button expand="block" (click)="playDuel()">Fight again</ion-button>
          <ion-button expand="block" fill="clear" (click)="back()">The other sketch</ion-button>
        } @else {
          <p class="tell">{{ tell() }}</p>
          <div class="moves">
            @for (m of moves; track m.move) {
              <ion-button (click)="move(m.move)">{{ m.text }}</ion-button>
            }
          </div>
          <p class="how">Read the tell. Dodge a heavy blow, guard a quick one, strike at an opening. Every boss has its own tells.</p>
        }
      } @else if (delve(); as v) {
        <p class="sides">
          <span [attr.aria-label]="v.torches + ' torches'">{{ '🔥'.repeat(v.torches) || 'No torches' }}</span>
          <span>Room {{ v.depth }} of {{ bottom }}</span>
        </p>
        <p class="haul">{{ v.gold }} gold{{ v.curios.length ? ' · ' + v.curios.join(', ') : '' }}</p>
        <p class="said" role="status">{{ v.said }}</p>
        @if (v.over) {
          <h2>{{ delveEnd() }}</h2>
          <p>In the real game the gold would go to your village, and the curios on its shelves.</p>
          <ion-button expand="block" (click)="playDelve()">Delve again</ion-button>
          <ion-button expand="block" fill="clear" (click)="back()">The other sketch</ion-button>
        } @else {
          <div class="doors">
            @for (door of v.doors; track $index) {
              <button type="button" class="door" (click)="open($index === 0 ? 0 : 1)">
                <span aria-hidden="true">🚪</span>
                {{ door.sign }}
              </button>
            }
          </div>
          @if (v.depth > 0) {
            <ion-button expand="block" fill="outline" (click)="leave()">Climb out with the haul</ion-button>
          }
          <p class="how">Three signs in four are honest. Deeper rooms hold more gold. Out of torches, you drop half of it.</p>
        }
      } @else {
        <p>Two ideas for something to do besides the task. Play each once or twice. Nothing here is saved.</p>
        <section>
          <h2>A. The duel</h2>
          <p>Fight {{ bossName() }} yourself, instead of your hero doing it while you're away.</p>
          <ion-button expand="block" (click)="playDuel()">Fight</ion-button>
        </section>
        <section>
          <h2>B. The delve</h2>
          <p>Explore under the road for gold and curios, and decide when to turn back.</p>
          <ion-button expand="block" (click)="playDelve()">Go down</ion-button>
        </section>
        <p class="how">
          Each active day this week gives you one more heart or torch. You have {{ activeDays() }}{{ activeDays() < fewest ? ', and the sketch counts ' + fewest : '' }}.
        </p>
      }
    </ion-content>
  `,
  styles: `
    h2 { font-size: 1.2rem; margin: 20px 0 4px; }
    .sides { display: flex; justify-content: space-between; gap: 12px; font-size: 1.05rem; margin: 10px 0; }
    .haul { font-weight: 700; margin: 0 0 8px; }
    .said { min-height: 3em; margin: 0 0 8px; }
    .tell { font-size: 1.2rem; font-weight: 600; min-height: 3em; margin: 0 0 8px; }
    .moves { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
    .doors { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 12px; }
    .door { font: inherit; color: var(--ion-text-color); background: var(--ion-color-light); border: 2px solid var(--ion-color-medium); border-radius: 14px; min-height: 150px; padding: 12px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; text-align: center; }
    .door span { font-size: 2.6rem; }
    .how { color: var(--ion-color-medium); font-size: 0.85rem; margin-top: 16px; }
  `,
})
export class SketchModal {
  private readonly modals = inject(ModalController);

  /** The zone whose boss is next. */
  readonly zone = input(1);
  readonly look = input<Look>(BARE);
  /** This week's active days. */
  readonly activeDays = input(0);

  protected readonly moves = MOVES;
  protected readonly bottom = BOTTOM;
  protected readonly bossHearts = BOSS_HEARTS;
  protected readonly fewest = FEWEST_DAYS;
  protected readonly duel = signal<Duel | null>(null);
  protected readonly delve = signal<Delve | null>(null);
  protected readonly bossName = computed(() => ZONES[this.zone() - 1].boss);
  protected readonly tell = computed(() => {
    const d = this.duel();
    return d ? TELLS[d.zone - 1][d.intent] : '';
  });
  protected readonly delveEnd = computed(() => {
    const v = this.delve();
    if (v?.over === 'dark') return `Out in the dark, with ${v.gold} gold left`;
    return v?.over === 'bottom' ? `The bottom! Out with ${v.gold} gold` : `Out, with ${v?.gold ?? 0} gold`;
  });

  private days(): number {
    return Math.max(FEWEST_DAYS, this.activeDays());
  }

  protected pips(n: number, of: number, full: string, empty: string): string {
    return full.repeat(n) + empty.repeat(of - n);
  }

  protected playDuel(): void {
    this.duel.set(startDuel(this.zone(), this.days(), Math.random));
  }

  protected playDelve(): void {
    this.delve.set(startDelve(this.days(), Math.random));
  }

  protected move(move: Move): void {
    this.duel.update((d) => d && playRound(d, move, Math.random));
  }

  protected open(which: 0 | 1): void {
    this.delve.update((d) => d && openDoor(d, which, Math.random));
  }

  protected leave(): void {
    this.delve.update((d) => d && climbOut(d));
  }

  protected back(): void {
    this.duel.set(null);
    this.delve.set(null);
  }

  protected close(): void {
    void this.modals.dismiss(undefined, 'close');
  }
}
