/**
 * Placement (spec §5.3): "Which of these could you do today without straining?" — every
 * rung of the track, plus "None of these yet". Used by first run and by Settings.
 */

import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { IonNote } from '@ionic/angular/ion-note';
import { IonRadio } from '@ionic/angular/ion-radio';
import { IonRadioGroup } from '@ionic/angular/ion-radio-group';
import { TRACKS, type TrackId } from '@metrum/fit-for-the-realm-content';
import { rungLabelAt } from '@metrum/fit-for-the-realm-domain';

/** The radio value for "None of these yet". */
export const NONE = -1;

@Component({
  selector: 'ffr-placement-list',
  imports: [IonList, IonItem, IonLabel, IonNote, IonRadioGroup, IonRadio],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-list lines="full">
      <ion-item lines="none">
        <ion-label class="ion-text-wrap">
          <h2>{{ track().name }}: which of these could you do today without straining?</h2>
          <p>{{ track().unitNote }}</p>
        </ion-label>
      </ion-item>
      <ion-radio-group [value]="value() ?? null" (ionChange)="chosen.emit($any($event).detail.value)">
        @for (rung of rungs(); track rung.index) {
          <ion-item>
            <ion-radio [value]="rung.index" justify="space-between" class="ion-text-wrap">
              {{ rung.label }}
              @if (rung.cue) {
                <p class="cue">{{ rung.cue }}</p>
              }
            </ion-radio>
          </ion-item>
        }
        <ion-item>
          <ion-radio [value]="none" justify="space-between">None of these yet</ion-radio>
        </ion-item>
      </ion-radio-group>
      <ion-item lines="none">
        <ion-note class="ion-text-wrap">Pick the hardest one that would feel comfortable. It sets where your Medium starts, and the game adjusts from there.</ion-note>
      </ion-item>
    </ion-list>
  `,
  styles: `
    .cue { margin: 2px 0 6px; font-size: 0.85rem; color: var(--ion-color-medium); white-space: normal; }
  `,
})
export class PlacementList {
  readonly trackId = input.required<TrackId>();
  /** The chosen rung index, `NONE`, or undefined before a choice. */
  readonly value = input<number | undefined>(undefined);
  readonly chosen = output<number>();

  protected readonly none = NONE;
  protected readonly track = computed(() => TRACKS[this.trackId()]);
  /** Every rung, with the how-to where an exercise first appears. */
  protected readonly rungs = computed(() => {
    const { ladder, variants } = this.track();
    return ladder.map((rung, index) => ({
      index,
      label: rungLabelAt(this.trackId(), index),
      cue: variants[rung.variant].name && ladder[index - 1]?.variant !== rung.variant ? variants[rung.variant].cue : '',
    }));
  });
}

/** A placement choice as `GameRepo` takes it. */
export const toChoice = (value: number): number | null => (value === NONE ? null : value);
