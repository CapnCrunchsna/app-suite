/**
 * Which hero to play, on the Playtest Hub only (spec §11): a daily hero, on real days with no test
 * controls, or the test hero, who can skip ahead. Each is a save of its own. Asked once; Settings switches.
 */

import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { IonButton } from '@ionic/angular/ion-button';
import { IonCard } from '@ionic/angular/ion-card';
import { IonCardContent } from '@ionic/angular/ion-card-content';
import { IonCardHeader } from '@ionic/angular/ion-card-header';
import { IonCardTitle } from '@ionic/angular/ion-card-title';
import { IonContent } from '@ionic/angular/ion-content';
import { Store } from '../data/store';
import { chooseHero, type HeroMode } from '../platform/playtest';

@Component({
  selector: 'ffr-choose-page',
  imports: [IonContent, IonButton, IonCard, IonCardHeader, IonCardTitle, IonCardContent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-content class="ion-padding">
      <h1>Which hero?</h1>
      <p>There are two now, and neither touches the other. You can change over in Settings at any time.</p>
      <ion-card>
        <ion-card-header><ion-card-title>Your daily hero</ion-card-title></ion-card-header>
        <ion-card-content>
          <p>For your real exercise: one task a day, on real days, with nothing to skip. Starts new.</p>
          <ion-button expand="block" (click)="choose('daily')">Play my daily hero</ion-button>
        </ion-card-content>
      </ion-card>
      <ion-card>
        <ion-card-header><ion-card-title>The test hero</ion-card-title></ion-card-header>
        <ion-card-content>
          <p>For trying things out: skip days, practise duels and mini-games. Anything you have played here so far is this hero's.</p>
          <ion-button expand="block" fill="outline" (click)="choose('test')">Play the test hero</ion-button>
        </ion-card-content>
      </ion-card>
    </ion-content>
  `,
  styles: `
    h1 { margin: 16px 0 8px; font-size: 1.6rem; }
    ion-card { margin: 16px 0; }
    ion-card-content p { margin: 0 0 10px; }
  `,
})
export class ChoosePage {
  private readonly router = inject(Router);
  private readonly store = inject(Store);

  /** The database is not open yet, so nothing has to be closed first. */
  protected choose(mode: HeroMode): void {
    chooseHero(mode);
    void this.store.onOpen();
    void this.router.navigateByUrl('/today', { replaceUrl: true });
  }
}
