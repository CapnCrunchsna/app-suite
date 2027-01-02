/**
 * The mini-games to practise, from Today in playtest mode only, where nothing is saved: the forge
 * (the game's own is §8.5), and archery, brewing and sparring, which the game plays at the road's
 * landmarks (§7.8). The arena (round 6) and the caravan (rounds 7 to 10) were tried and dropped.
 */

import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { IonButtons } from '@ionic/angular/ion-buttons';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { ModalController } from '@ionic/angular/modal-controller';
import { ForgeGame } from '../forge/forge-game';
import { ArcheryGame } from './archery-game';
import { BrewingGame } from './brewing-game';
import { SparringGame } from './sparring-game';

type Pick = 'forge' | 'archery' | 'brewing' | 'sparring';

const PICKS: readonly { readonly id: Pick; readonly name: string }[] = [
  { id: 'archery', name: 'Archery' },
  { id: 'sparring', name: 'Sparring' },
  { id: 'brewing', name: 'Brewing' },
  { id: 'forge', name: 'Forge' },
];

@Component({
  selector: 'ffr-practice-modal',
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, ForgeGame, ArcheryGame, BrewingGame, SparringGame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Mini-games</ion-title>
        <ion-buttons slot="end"><ion-button (click)="close()">Close</ion-button></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <div class="pick" role="tablist">
        @for (p of picks; track p.id) {
          <button type="button" role="tab" [attr.aria-selected]="pick() === p.id" [class.on]="pick() === p.id" (click)="pick.set(p.id)">{{ p.name }}</button>
        }
      </div>
      @if (pick() === 'archery') {
        <p class="how"><strong>Hold on the target</strong> to draw, slide your thumb to aim, and let go to loose. The windsock and the leaves show the wind, which carries the arrow sideways: aim off against it. Let go too soon and it falls short; hold too long and your arm shakes. Three arrows.</p>
        <ffr-archery-game />
      } @else if (pick() === 'brewing') {
        <p class="how">Match the recipe's colour. Each herb shifts the pot's <strong>Heat</strong>, <strong>Bloom</strong> and <strong>Murk</strong>; none goes below empty or above four. Six herbs at most, and the brewer would use fewer.</p>
        <ffr-brewing-game />
      } @else if (pick() === 'sparring') {
        <p class="how">The trainer shows a sequence of strikes, guards and dodges. <strong>Repeat it.</strong> Each time you do, a new one comes, longer by one and a little faster. From five on the trainer also <strong>feints</strong>: a red ✕ that you must leave out. One slip ends the session.</p>
        <ffr-sparring-game />
      } @else {
        <p class="how">A glow sweeps along the hot metal. <strong>Strike</strong> while it is over the heart, the brightest part. Each heat is different: the heart moves, narrows, and some heats surge through the middle. Five strikes, each faster than the last.</p>
        <ffr-forge-game [practice]="true" />
      }
      <p class="quiet">Here to practise: nothing is saved. In the game the forge is lit when you reach your weekly goal with a Smithy built, and the others are at the landmarks along the road.</p>
    </ion-content>
  `,
  styles: `
    .pick { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
    .pick button { flex: 1 1 40%; font: inherit; font-weight: 700; padding: 8px 6px; border-radius: 10px; border: 2px solid var(--ion-color-primary); background: transparent; color: var(--ion-color-primary); }
    .pick button.on { background: var(--ion-color-primary); color: var(--ion-color-primary-contrast); }
    .how { margin: 0 0 12px; }
    .quiet { color: var(--ion-color-medium); font-size: 0.85rem; margin-top: 16px; }
  `,
})
export class PracticeModal {
  private readonly modals = inject(ModalController);
  protected readonly picks = PICKS;
  protected readonly pick = signal<Pick>('archery');

  protected close(): void {
    void this.modals.dismiss();
  }
}
