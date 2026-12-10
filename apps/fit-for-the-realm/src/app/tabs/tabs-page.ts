import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IonIcon } from '@ionic/angular/ion-icon';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonTabBar } from '@ionic/angular/ion-tab-bar';
import { IonTabButton } from '@ionic/angular/ion-tab-button';
import { IonTabs } from '@ionic/angular/ion-tabs';
import { addIcons } from 'ionicons';
import { barbellOutline, settingsOutline, shieldOutline, trendingUpOutline } from 'ionicons/icons';

/** §11 tab bar: Today · Hero · Progress · Settings. */
@Component({
  selector: 'ffr-tabs-page',
  imports: [IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-tabs>
      <ion-tab-bar slot="bottom">
        <ion-tab-button tab="today">
          <ion-icon name="barbell-outline" aria-hidden="true" />
          <ion-label>Today</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="hero">
          <ion-icon name="shield-outline" aria-hidden="true" />
          <ion-label>Hero</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="progress">
          <ion-icon name="trending-up-outline" aria-hidden="true" />
          <ion-label>Progress</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="settings">
          <ion-icon name="settings-outline" aria-hidden="true" />
          <ion-label>Settings</ion-label>
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
  `,
})
export class TabsPage {
  constructor() {
    addIcons({ barbellOutline, shieldOutline, trendingUpOutline, settingsOutline });
  }
}
