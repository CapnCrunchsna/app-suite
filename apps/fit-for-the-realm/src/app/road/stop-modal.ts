/**
 * A stop on the road (spec §7.8): somebody with two quests, of which the player can take one, or a
 * landmark with its mini-game. It is saved the moment it is answered, and then the screen says what
 * came of it, under the finished game if there was one.
 */

import { ChangeDetectionStrategy, Component, computed, inject, input, signal, viewChild } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { IonContent } from '@ionic/angular/ion-content';
import { ModalController } from '@ionic/angular/modal-controller';
import type { Choice } from '@metrum/fit-for-the-realm-content';
import type { GameRepo, RoadState, RoadStop } from '@metrum/fit-for-the-realm-data';
import { landmarkAt, MAX_QUESTS, meetingOf, type StopGrade } from '@metrum/fit-for-the-realm-domain';
import { Store } from '../data/store';
import { MovesList } from '../fight/moves-list';
import { HeroCanvas } from '../hero/hero-canvas';
import { BARE, type Look } from '../hero/scene';
import { FAIR_SCORE, FINE_SCORE } from '../minigames/archery';
import { ArcheryGame } from '../minigames/archery-game';
import { BrewingGame } from '../minigames/brewing-game';
import { FAIR_LENGTH, FINE_LENGTH } from '../minigames/sparring';
import { SparringGame } from '../minigames/sparring-game';
import { giftText, goalText, PREP_GLYPHS, prepText, stopText } from './road-text';

/** How each game is played, and what it asks. */
const HOW = {
  archery: `Three arrows at the boss from here. Hold on the target to draw, slide to aim off against the wind, and let go. ${FAIR_SCORE} points is a fair showing, ${FINE_SCORE} a fine one.`,
  brewing: 'Match the recipe’s colour in six herbs or fewer. In as few as the brewer would is a fine showing; off the recipe is no use to anyone.',
  sparring: `Repeat the trainer’s sequence, and leave out the feints, marked ✕. Each one is new, and longer by one. ${FAIR_LENGTH} in a row is a fair showing, ${FINE_LENGTH} a fine one.`,
} as const;

/** What a fair and a fine showing give. */
const GIVES = {
  archery: 'A fair showing starts the boss 1 health down in your duel, and a fine one 2.',
  brewing: 'A fair showing is one more heart in your duel, and a fine one longer to answer as well.',
  sparring: 'A fair showing starts your duel move 1 step charged. A fine one is 2 steps, and a lesson: learn a move, or make one better, for good.',
} as const;

const SHOWINGS: Readonly<Record<StopGrade, string>> = { 2: 'A fine showing.', 1: 'A fair showing.', 0: 'Not your day. The road goes on, and so do you.' };

interface Outcome {
  readonly told: string;
  readonly gains: readonly string[];
  /** A lesson to spend, here and now. */
  readonly lesson?: boolean;
}

@Component({
  selector: 'ffr-stop-modal',
  imports: [IonContent, IonButton, HeroCanvas, ArcheryGame, BrewingGame, SparringGame, MovesList],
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
          @if (!outcome()) {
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

      @if (outcome(); as o) {
        <section class="after" role="status">
          <p class="then">{{ o.told }}</p>
          @if (o.gains.length) {
            <ul>
              @for (g of o.gains; track g) {
                <li>{{ g }}</li>
              }
            </ul>
          }
          @if (o.lesson) {
            <ffr-moves-list [teaching]="true" />
          }
        </section>
        <ion-button expand="block" (click)="close()">Onward</ion-button>
      } @else if (landmark(); as l) {
        @if (!playing()) {
          <p>{{ t.story }}</p>
          <p class="gives">{{ gives[l.game] }}</p>
          <ion-button expand="block" (click)="playing.set(true)">Try your hand</ion-button>
          <p class="quiet">You get one try.</p>
          <ion-button expand="block" fill="clear" [disabled]="busy()" (click)="pass()">Walk on by</ion-button>
        }
      } @else {
        <p>{{ t.story }}</p>
        <p class="gives">Take one. Your daily tasks will do it:</p>
        <div class="choices">
          @for (c of choices(); track c.text; let i = $index) {
            <button type="button" [disabled]="busy() || blocked(c) !== null" (click)="take(i)">
              <strong>{{ c.text }}</strong>
              <span>{{ goalText(c.goal) }}</span>
              <small>{{ blocked(c) ?? 'Pays ' + giftText(c.gift, stop().zone, tavernTokens()) }}</small>
            </button>
          }
        </div>
        <ion-button expand="block" fill="clear" [disabled]="busy()" (click)="pass()">No, thank you</ion-button>
      }
      @if (error(); as e) {
        <p class="error" role="alert">That was not saved: {{ e }}</p>
        <ion-button expand="block" [disabled]="busy()" (click)="retry()">Save again</ion-button>
      }
      @if (!outcome() && !playing()) {
        <ion-button expand="block" fill="clear" (click)="close()">Decide later</ion-button>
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
    .choices { display: grid; gap: 10px; margin: 0 0 8px; }
    .choices button { font: inherit; display: flex; flex-direction: column; gap: 2px; text-align: left; padding: 12px 14px; border-radius: 12px; border: 2px solid var(--ion-color-primary); background: transparent; color: var(--ion-text-color); }
    .choices button:disabled { opacity: 0.6; border-color: var(--ion-color-medium); }
    .choices span { color: var(--ion-color-primary); font-weight: 600; }
    .choices small { color: var(--ion-color-medium); font-size: 0.88rem; }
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
  /** The quests carried already, and whether a ward would be wasted. */
  readonly road = input.required<RoadState>();
  /** The tavern's tokens for each quest (§3.5). */
  readonly tavernTokens = input(0);
  /** Where the hero is, for the picture. */
  readonly position = input(0);
  readonly look = input<Look>(BARE);
  /** The next boss, which the preparations are for. */
  readonly boss = input('the next boss');

  private readonly content = viewChild.required(IonContent);

  protected readonly how = HOW;
  protected readonly gives = GIVES;
  protected readonly giftText = giftText;
  protected readonly goalText = goalText;
  protected readonly playing = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly outcome = signal<Outcome | null>(null);
  private act: ((game: GameRepo) => Promise<Outcome | null>) | null = null;

  protected readonly text = computed(() => stopText(this.stop()));
  protected readonly landmark = computed(() => (this.stop().kind === 'landmark' ? landmarkAt(this.stop().ref) : null));
  protected readonly choices = computed<readonly Choice[]>(() => (this.stop().kind === 'meeting' ? meetingOf(this.stop().ref).choices : []));

  /** Why a quest can't be taken now, or null. */
  protected blocked(c: Choice): string | null {
    const { quests, wardWasted } = this.road();
    if (quests.length >= MAX_QUESTS) return 'You have a quest already. Finish it, or let it go from the Today tab.';
    if (!c.gift.ward || !wardWasted) return null;
    return wardWasted === 'held' ? 'Pays a ward, and you have one for the next boss already.' : 'Pays a ward, and there is no boss left to need it.';
  }

  protected take(i: number): void {
    const choice = i === 0 ? 0 : 1;
    const { text, goal, gift } = this.choices()[choice];
    void this.save(async (game) => {
      await game.takeQuest(this.stop().id, choice);
      return { told: `${text}: it is yours to do.`, gains: [goalText(goal), `Pays ${giftText(gift, this.stop().zone, this.tavernTokens())}`, 'Find it on the Today tab. There is no hurry.'] };
    });
  }

  protected pass(): void {
    void this.save(async (game) => {
      await game.passStop(this.stop().id);
      return null;
    });
  }

  protected finish(grade: StopGrade): void {
    void this.save(async (game) => {
      const { preparation: p, lesson } = await game.finishLandmark(this.stop().id, grade);
      return { told: SHOWINGS[grade], lesson, gains: p ? [`${PREP_GLYPHS[p.kind]} ${prepText(p, this.boss())}`] : [] };
    });
  }

  protected retry(): void {
    if (this.act) void this.save(this.act);
  }

  /** Saves the answer and shows what came of it, or closes if that is nothing. */
  private async save(act: (game: GameRepo) => Promise<Outcome | null>): Promise<void> {
    if (this.busy() || this.outcome()) return;
    this.busy.set(true);
    this.act = act;
    try {
      const outcome = await act(await this.store.ready());
      this.error.set(null);
      if (!outcome) return this.close();
      this.outcome.set(outcome);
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
