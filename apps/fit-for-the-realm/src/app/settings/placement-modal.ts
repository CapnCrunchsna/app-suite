/**
 * Placement for one track (spec §5.3): a newly unlocked track's first placement, from Today
 * (§9.3), or redoing one from Settings, with a confirm step since it resets the level.
 */

import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { AlertController } from '@ionic/angular/alert-controller';
import { IonButton } from '@ionic/angular/ion-button';
import { IonButtons } from '@ionic/angular/ion-buttons';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { ModalController } from '@ionic/angular/modal-controller';
import { TRACKS, type TrackId } from '@metrum/fit-for-the-realm-content';
import { PlacementList, toChoice } from '../shared/placement-list';

@Component({
  selector: 'ffr-placement-modal',
  imports: [IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonContent, PlacementList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start"><ion-button (click)="cancel()">Cancel</ion-button></ion-buttons>
        <ion-title>{{ first() ? 'Place ' + trackName() : 'Redo placement' }}</ion-title>
        <ion-buttons slot="end">
          <ion-button [strong]="true" [disabled]="value() === undefined" (click)="save()">Save</ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ffr-placement-list [trackId]="trackId()" [value]="value()" (chosen)="value.set($event)" />
    </ion-content>
  `,
})
export class PlacementModal {
  private readonly modals = inject(ModalController);
  private readonly alerts = inject(AlertController);
  readonly trackId = input.required<TrackId>();
  /** A first placement (an unlock): nothing to reset, so no confirm step. */
  readonly first = input(false);
  protected readonly value = signal<number | undefined>(undefined);

  protected trackName(): string {
    return TRACKS[this.trackId()].name;
  }

  protected cancel(): void {
    void this.modals.dismiss(undefined, 'cancel');
  }

  protected async save(): Promise<void> {
    const value = this.value();
    if (value === undefined) return;
    if (this.first()) {
      await this.modals.dismiss(toChoice(value), 'confirm');
      return;
    }
    const alert = await this.alerts.create({
      header: `Redo ${TRACKS[this.trackId()].name} placement?`,
      message: 'Your level on this track starts again from your new answer. Your history is kept.',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Redo', role: 'confirm' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role === 'confirm') await this.modals.dismiss(toChoice(value), 'confirm');
  }
}
