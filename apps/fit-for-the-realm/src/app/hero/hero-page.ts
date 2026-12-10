import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';

/** §11 Hero tab. Empty shell (Phase 0). */
@Component({
  selector: 'ffr-hero-page',
  imports: [IonHeader, IonToolbar, IonTitle, IonContent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Hero</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <div class="empty-state">
        <p>Your hero, their road and their journal arrive in Phase 2.</p>
      </div>
    </ion-content>
  `,
})
export class HeroPage {}
