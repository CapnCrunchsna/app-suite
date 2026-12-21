/**
 * The mini-game sketches, from Today in playtest mode only: the forge (round 6, chosen in round 8
 * as the second mini-game), the caravan (round 7, reworked with archers in round 9), and archery,
 * brewing and sparring (round 9's picks from ten ideas). The arena was tried in round 6 and
 * dropped. Not in the spec's v1 (§16); nothing is saved.
 */

import { ChangeDetectionStrategy, Component, inject, input, signal, type InputSignal } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { IonButtons } from '@ionic/angular/ion-buttons';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { ModalController } from '@ionic/angular/modal-controller';
import { BARE, type Look } from '../hero/scene';
import { ArcheryGame } from './archery-game';
import { BrewingGame } from './brewing-game';
import { CaravanGame } from './caravan-game';
import { ForgeGame } from './forge-game';
import { SparringGame } from './sparring-game';

type Pick = 'caravan' | 'forge' | 'archery' | 'brewing' | 'sparring';

const PICKS: readonly { readonly id: Pick; readonly name: string }[] = [
  { id: 'caravan', name: 'Caravan' },
  { id: 'forge', name: 'Forge' },
  { id: 'archery', name: 'Archery' },
  { id: 'brewing', name: 'Brewing' },
  { id: 'sparring', name: 'Sparring' },
];

@Component({
  selector: 'ffr-sketch-modal',
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, CaravanGame, ForgeGame, ArcheryGame, BrewingGame, SparringGame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Mini-game sketches</ion-title>
        <ion-buttons slot="end"><ion-button (click)="close()">Close</ion-button></ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content class="ion-padding">
      <div class="pick" role="tablist">
        @for (p of picks; track p.id) {
          <button type="button" role="tab" [attr.aria-selected]="pick() === p.id" [class.on]="pick() === p.id" (click)="pick.set(p.id)">{{ p.name }}</button>
        }
      </div>
      @if (pick() === 'caravan') {
        <p class="how">Your cart rolls along the road with three guards. Raiders come from ahead and behind; the road's edge glows red, and the horn says how many, a moment before they show. <strong>Tap the road</strong> to send your nearest free guard there. A guard holds one raider at a time, so a group needs more than one. A raider that reaches the cart takes a crate. <strong>Archers</strong> (they carry a bow) stop out of reach and shoot a crate every few seconds until a guard goes out to them.</p>
        <ffr-caravan-game [zone]="zone()" [look]="look()" />
      } @else if (pick() === 'archery') {
        <p class="how"><strong>Hold on the target</strong> to draw, slide your thumb to aim, and let go to loose. The flag shows the wind, which carries the arrow sideways: aim off against it. Let go too soon and it falls short; hold too long and your arm shakes. Three arrows.</p>
        <ffr-archery-game />
      } @else if (pick() === 'brewing') {
        <p class="how">Match the recipe's colour. Each herb shifts the pot's <strong>Heat</strong>, <strong>Bloom</strong> and <strong>Murk</strong>; none goes below empty or above four. Six herbs at most, and the brewer would use fewer.</p>
        <ffr-brewing-game />
      } @else if (pick() === 'sparring') {
        <p class="how">The trainer shows a sequence of strikes, guards and dodges. <strong>Repeat it.</strong> Each time you do, it grows by one and goes a little faster. One slip ends the session.</p>
        <ffr-sparring-game />
      } @else {
        <p class="how">A glow sweeps along the hot metal. <strong>Strike</strong> while it is over the heart, the brightest part. Each heat is different: the heart moves, narrows, and some heats surge through the middle. Five strikes, each faster than the last.</p>
        <ffr-forge-game />
      }
      <p class="quiet">Sketches to try, not finished games. In the full game being active would open them, and they would pay gold or a look for your gear, never power.</p>
    </ion-content>
  `,
  styles: `
    .pick { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
    .pick button { flex: 1 1 28%; font: inherit; font-weight: 700; padding: 8px 6px; border-radius: 10px; border: 2px solid var(--ion-color-primary); background: transparent; color: var(--ion-color-primary); }
    .pick button.on { background: var(--ion-color-primary); color: var(--ion-color-primary-contrast); }
    .how { margin: 0 0 12px; }
    .quiet { color: var(--ion-color-medium); font-size: 0.85rem; margin-top: 16px; }
  `,
})
export class SketchModal {
  private readonly modals = inject(ModalController);
  readonly zone = input(1);
  readonly look: InputSignal<Look> = input<Look>(BARE);
  protected readonly picks = PICKS;
  protected readonly pick = signal<Pick>('caravan');

  protected close(): void {
    void this.modals.dismiss();
  }
}
