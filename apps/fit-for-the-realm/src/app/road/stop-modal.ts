/**
 * A stop on the road (spec §7.8): a meeting with its two choices, or a landmark with its mini-game,
 * which the player can also have done for them. It is saved the moment it is answered, and then the
 * screen says what it gave, under the finished game if there was one.
 */

import { ChangeDetectionStrategy, Component, computed, inject, input, signal, viewChild } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { IonContent } from '@ionic/angular/ion-content';
import { ModalController } from '@ionic/angular/modal-controller';
import type { Choice } from '@metrum/fit-for-the-realm-content';
import type { GameRepo, RoadStop, StopResult } from '@metrum/fit-for-the-realm-data';
import { landmarkAt, meetingOf, type StopGrade } from '@metrum/fit-for-the-realm-domain';
import { Store } from '../data/store';
import { HeroCanvas } from '../hero/hero-canvas';
import { BARE, type Look } from '../hero/scene';
import { ArcheryGame } from '../minigames/archery-game';
import { BrewingGame } from '../minigames/brewing-game';
import { SparringGame } from '../minigames/sparring-game';
import { giftText, hoursText, PREP_GLYPHS, prepText, priceOf, stopText } from './road-text';

/** What each game is for, and how it is played. */
const HOW = {
  archery: 'Three arrows at the boss from here. Hold on the target to draw, slide to aim off against the wind, and let go. 18 points or more is a fine showing.',
  brewing: 'Match the recipe’s colour, six herbs at most. Matching it in as few as the brewer would is a fine showing.',
  sparring: 'Repeat the trainer’s sequence, and leave out the feints, marked ✕. Seven in a row is a fine showing.',
} as const;

/** What a fair and a fine showing give. */
const GIVES = {
  archery: 'The boss starts the duel 1 health down, or 2 for a fine showing.',
  brewing: 'A draught for the duel: one more heart, and for a fine showing longer to answer as well.',
  sparring: 'Your great blow starts 1 step charged, or 2 for a fine showing.',
} as const;

@Component({
  selector: 'ffr-stop-modal',
  imports: [IonContent, IonButton, HeroCanvas, ArcheryGame, BrewingGame, SparringGame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let t = text();
    <ion-content class="ion-padding">
      <p class="kicker">{{ t.kicker }}</p>
      <h1>{{ t.title }}</h1>
      @if (!playing()) {
        <div class="scene">
          <ffr-hero-canvas [height]="140" [zone]="stop().zone" [position]="position()" [look]="look()" />
          <span class="glyph" aria-hidden="true">{{ t.glyph }}</span>
        </div>
      }
      @if (landmark(); as l) {
        @if (playing()) {
          @if (!result()) {
            <p class="how">{{ how[l.game] }}</p>
          }
          @switch (l.game) {
            @case ('archery') {
              <ffr-archery-game [practice]="false" (finished)="finish($event)" />
            }
            @case ('brewing') {
              <ffr-brewing-game [practice]="false" (finished)="finish($event)" />
            }
            @case ('sparring') {
              <ffr-sparring-game [practice]="false" (finished)="finish($event)" />
            }
          }
        }
      }

      @if (result(); as r) {
        <section class="after" role="status">
          @if (told(); as line) {
            <p class="then">{{ line }}</p>
          }
          <ul>
            @for (g of gains(); track g) {
              <li>{{ g }}</li>
            }
          </ul>
        </section>
        <ion-button expand="block" (click)="close()">Onward</ion-button>
      } @else if (landmark(); as l) {
        @if (!playing()) {
          <p>{{ t.story }}</p>
          <p class="gives">{{ gives[l.game] }}</p>
          <ion-button expand="block" (click)="playing.set(true)">Try your hand</ion-button>
          <ion-button expand="block" fill="outline" [disabled]="busy()" (click)="finish(1)">Let them do it for you</ion-button>
          <p class="quiet">You get one try. Having it done counts as a fair showing.</p>
        }
      } @else {
        <p>{{ t.story }}</p>
        <div class="choices">
          @for (c of choices(); track c.text; let i = $index) {
            <button type="button" [disabled]="busy() || blocked(c) !== null" (click)="choose(i)">
              <strong>{{ c.text }}</strong>
              <span>{{ giftText(c.gift, camped()) }}{{ c.paid ? ' · ' + price() + ' gold' : '' }}</span>
              @if (blocked(c); as why) {
                <small>{{ why }}</small>
              }
            </button>
          }
        </div>
      }
      @if (error(); as e) {
        <p class="error" role="alert">That was not saved: {{ e }}</p>
        <ion-button expand="block" [disabled]="busy()" (click)="retry()">Save again</ion-button>
      }
      @if (!result() && !playing()) {
        <ion-button expand="block" fill="clear" (click)="close()">Not now</ion-button>
      }
    </ion-content>
  `,
  styles: `
    .kicker { margin: 8px 0 0; text-align: center; text-transform: uppercase; font-size: 0.78rem; letter-spacing: 0.06em; color: var(--ion-color-medium); }
    h1 { margin: 2px 0 12px; font-size: 1.5rem; text-align: center; }
    .scene { position: relative; margin-bottom: 26px; }
    .scene .glyph { position: absolute; left: 50%; bottom: -20px; transform: translateX(-50%); display: grid; place-items: center; width: 56px; height: 56px; border-radius: 50%; font-size: 1.8rem; background: var(--ion-background-color, #fff); border: 3px solid #f2b134; }
    .how, .gives { margin: 0 0 12px; }
    .gives { font-weight: 600; }
    .quiet { margin: 4px 0; text-align: center; font-size: 0.85rem; color: var(--ion-color-medium); }
    .choices { display: grid; gap: 10px; margin: 14px 0 8px; }
    .choices button { font: inherit; display: flex; flex-direction: column; gap: 2px; text-align: left; padding: 12px 14px; border-radius: 12px; border: 2px solid var(--ion-color-primary); background: transparent; color: var(--ion-text-color); }
    .choices button:disabled { opacity: 0.6; border-color: var(--ion-color-medium); }
    .choices span { color: var(--ion-color-primary); font-weight: 600; font-size: 0.9rem; }
    .choices small { color: var(--ion-color-medium); }
    .after { margin: 16px 0; }
    .after .then { font-size: 1.05rem; }
    .after ul { list-style: none; margin: 12px 0; padding: 12px 14px; border-radius: 12px; border: 2px solid #f2b134; display: grid; gap: 6px; }
    .error { color: var(--ion-color-danger); }
  `,
})
export class StopModal {
  private readonly modals = inject(ModalController);
  private readonly store = inject(Store);

  readonly stop = input.required<RoadStop>();
  readonly gold = input(0);
  /** The hero carries a ward for the next boss already. */
  readonly warded = input(false);
  /** At an unbeaten boss: hours given now are saved until it falls. */
  readonly camped = input(false);
  /** Where the hero is, for the picture. */
  readonly position = input(0);
  readonly look = input<Look>(BARE);
  /** The next boss, which the preparations are for. */
  readonly boss = input('the next boss');

  private readonly content = viewChild.required(IonContent);

  protected readonly how = HOW;
  protected readonly gives = GIVES;
  protected readonly giftText = giftText;
  protected readonly playing = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly result = signal<StopResult | null>(null);
  protected readonly told = signal<string | null>(null);
  private act: ((game: GameRepo) => Promise<StopResult>) | null = null;

  protected readonly text = computed(() => stopText(this.stop()));
  protected readonly landmark = computed(() => (this.stop().kind === 'landmark' ? landmarkAt(this.stop().ref) : null));
  protected readonly choices = computed<readonly Choice[]>(() => (this.stop().kind === 'meeting' ? meetingOf(this.stop().ref).choices : []));
  protected readonly price = computed(() => priceOf(this.stop()));
  protected readonly gains = computed(() => {
    const r = this.result();
    if (!r) return [];
    const lines: string[] = [];
    if (r.preparation) lines.push(`${PREP_GLYPHS[r.preparation.kind]} ${prepText(r.preparation, this.boss())}`);
    if (r.conditioning) lines.push(`Conditioning +${r.conditioning}`);
    if (r.tokens) lines.push(`+${r.tokens} effort tokens`);
    if (r.hours) {
      lines.push(
        r.banked >= r.hours
          ? `${capital(hoursText(r.hours))} of walking, saved for when this boss falls`
          : `Your hero walks ${hoursText(r.hours - r.banked)} further along the road${r.banked ? `, with ${hoursText(r.banked)} saved for when the boss there falls` : ''}`,
      );
    }
    if (r.goldSpent) lines.push(`${r.goldSpent} gold spent`);
    return lines.length ? lines : ['Your conditioning is as high as it goes already.'];
  });

  /** Why a choice can't be made now, or null. */
  protected blocked(c: Choice): string | null {
    if (c.gift.ward && this.warded()) return 'You carry a ward for the next boss already.';
    return c.paid && this.gold() < this.price() ? `You have ${this.gold()} gold.` : null;
  }

  protected choose(i: number): void {
    const choice = i === 0 ? 0 : 1;
    void this.save((game) => game.answerMeeting(this.stop().id, choice), this.choices()[choice].then);
  }

  protected finish(grade: StopGrade): void {
    const had = this.playing();
    void this.save((game) => game.finishLandmark(this.stop().id, grade), grade === 2 ? 'A fine showing.' : had ? 'A fair showing. It will do.' : 'They are glad to, and good at it.');
  }

  protected retry(): void {
    if (this.act) void this.save(this.act, this.told() ?? '');
  }

  private async save(act: (game: GameRepo) => Promise<StopResult>, told: string): Promise<void> {
    if (this.busy() || this.result()) return;
    this.busy.set(true);
    this.act = act;
    this.told.set(told);
    try {
      this.result.set(await act(await this.store.ready()));
      this.error.set(null);
      if (this.playing()) setTimeout(() => void this.content().scrollToBottom(300), 50);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }

  protected close(): void {
    void this.modals.dismiss();
  }
}

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
