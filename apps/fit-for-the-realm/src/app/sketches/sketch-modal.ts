/**
 * The mini-game sketches, from Today in playtest mode only: the forge (round 6) and the caravan
 * (round 7), for the second mini-game beside the duel. The arena was tried in round 6 and dropped.
 * Not in the spec's v1 (§16); nothing is saved.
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
import { CaravanGame } from './caravan-game';
import { ForgeGame } from './forge-game';

type Pick = 'caravan' | 'forge';

@Component({
  selector: 'ffr-sketch-modal',
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, CaravanGame, ForgeGame],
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
        <button type="button" role="tab" [attr.aria-selected]="pick() === 'caravan'" [class.on]="pick() === 'caravan'" (click)="pick.set('caravan')">The caravan</button>
        <button type="button" role="tab" [attr.aria-selected]="pick() === 'forge'" [class.on]="pick() === 'forge'" (click)="pick.set('forge')">The forge</button>
      </div>
      @if (pick() === 'caravan') {
        <p class="how">Your cart rolls along the road with three guards. Raiders come from ahead and behind; the road's edge glows red, and the horn says how many, a moment before they show. <strong>Tap the road</strong> to send your nearest free guard there. A guard holds one raider at a time, so a group needs more than one. A raider that reaches the cart takes a crate.</p>
        <ffr-caravan-game [zone]="zone()" [look]="look()" />
      } @else {
        <p class="how">A glow sweeps along the hot metal. <strong>Strike</strong> while it is over the heart, the brightest part. Each heat is different: the heart moves, narrows, and some heats surge through the middle. Five strikes, each faster than the last.</p>
        <ffr-forge-game />
      }
      <p class="quiet">Sketches to try, not finished games. In the full game being active would open them, and they would pay gold or a look for your gear, never power.</p>
    </ion-content>
  `,
  styles: `
    .pick { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px; }
    .pick button { font: inherit; font-weight: 700; padding: 10px; border-radius: 10px; border: 2px solid var(--ion-color-primary); background: transparent; color: var(--ion-color-primary); }
    .pick button.on { background: var(--ion-color-primary); color: var(--ion-color-primary-contrast); }
    .how { margin: 0 0 12px; }
    .quiet { color: var(--ion-color-medium); font-size: 0.85rem; margin-top: 16px; }
  `,
})
export class SketchModal {
  private readonly modals = inject(ModalController);
  readonly zone = input(1);
  readonly look: InputSignal<Look> = input<Look>(BARE);
  protected readonly pick = signal<Pick>('caravan');

  protected close(): void {
    void this.modals.dismiss();
  }
}
