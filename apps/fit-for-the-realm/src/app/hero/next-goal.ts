/**
 * "Next: <boss>", with the hero's power against the boss's, and each stat it demands against the
 * hero's (§7.7): what to strive for (spec §11).
 */

import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TRACKS } from '@metrum/fit-for-the-realm-content';
import type { NextGoal } from './road';

@Component({
  selector: 'ffr-next-goal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let g = goal();
    <p class="line">
      <span>Next: <strong>{{ g.boss }}</strong>, floor {{ g.floor }}</span>
      <span class="num">{{ g.power }} / {{ g.bossPower }}</span>
    </p>
    <div class="bar" role="progressbar" aria-label="Power against the next boss" [attr.aria-valuenow]="g.power" aria-valuemin="0" [attr.aria-valuemax]="g.bossPower">
      <div class="fill" [style.width.%]="g.pct"></div>
    </div>
    @for (d of g.needs; track d.trackId) {
      <p class="need" [class.met]="d.met">
        <span><strong>{{ d.stat }}</strong> · {{ trackName(d.trackId) }} level</span>
        <span class="num">
          @if (d.met) {
            {{ d.level }} / {{ d.target }} ✓
          } @else {
            {{ d.level }} / {{ d.target }}
          }
        </span>
      </p>
      @if (!d.met && d.hardDays !== null) {
        <p class="need-how">About {{ d.hardDays }} Hard {{ trackName(d.trackId) }} {{ d.hardDays === 1 ? 'day' : 'days' }} to get there</p>
      }
    }
    <p class="note">{{ g.note }}</p>
  `,
  styles: `
    :host { display: block; }
    .line { display: flex; justify-content: space-between; gap: 8px; margin: 6px 0 4px; color: var(--ion-text-color); }
    .num { font-variant-numeric: tabular-nums; font-weight: 700; white-space: nowrap; }
    .bar { height: 8px; border-radius: 4px; background: var(--ion-color-light); overflow: hidden; }
    .fill { height: 100%; background: var(--ion-color-success); }
    .note { margin: 4px 0 0; font-size: 0.85rem; color: var(--ion-color-medium); }
    .need { display: flex; justify-content: space-between; gap: 8px; margin: 6px 0 0; font-size: 0.9rem; color: var(--ion-color-warning); }
    .need.met { color: var(--ion-color-success); }
    .need-how { margin: 0; font-size: 0.8rem; color: var(--ion-color-medium); }
  `,
})
export class NextGoalBar {
  readonly goal = input.required<NextGoal>();

  protected trackName(id: keyof typeof TRACKS): string {
    return TRACKS[id].name;
  }
}
