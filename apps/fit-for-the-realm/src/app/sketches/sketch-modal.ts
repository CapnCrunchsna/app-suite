/**
 * The mini-game sketches (round 6 playtest), from Today in playtest mode only: the arena and the
 * forge, for the second mini-game beside the duel. Not in the spec's v1 (§16); nothing is saved.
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
import { ArenaGame } from './arena-game';
import { ForgeGame } from './forge-game';

type Pick = 'arena' | 'forge';

@Component({
  selector: 'ffr-sketch-modal',
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, ArenaGame, ForgeGame],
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
        <button type="button" role="tab" [attr.aria-selected]="pick() === 'arena'" [class.on]="pick() === 'arena'" (click)="pick.set('arena')">The arena</button>
        <button type="button" role="tab" [attr.aria-selected]="pick() === 'forge'" [class.on]="pick() === 'forge'" (click)="pick.set('forge')">The forge</button>
      </div>
      @if (pick() === 'arena') {
        <p class="how">Foes come at your hero in waves. <strong>Tap a foe</strong> once it crosses the dashed line to strike it; a swing out of reach leaves you open for a moment. Golden ones take two blows. A foe that gets through costs a heart.</p>
        <ffr-arena-game [zone]="zone()" [look]="look()" />
      } @else {
        <p class="how">A glow sweeps along the hot metal. <strong>Strike</strong> while it is over the bright middle. Five strikes, each faster than the last.</p>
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
  protected readonly pick = signal<Pick>('arena');

  protected close(): void {
    void this.modals.dismiss();
  }
}
