/**
 * The road to the next boss as a strip (spec §11): its three landmarks and the hero between them,
 * the boss at the end, and the four things the hero can bring to the duel (§7.8).
 */

import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ZONES } from '@metrum/fit-for-the-realm-content';
import type { RoadState } from '@metrum/fit-for-the-realm-data';
import type { Preparation } from '@metrum/fit-for-the-realm-domain';
import { GAME_NAMES, placesOf, PREP_GLYPHS, PREP_KINDS, PREP_NAMES, prepShort } from './road-text';

@Component({
  selector: 'ffr-road-strip',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="path" role="img" [attr.aria-label]="label()">
      <div class="walked" [style.width.%]="percent()"></div>
      @for (p of places(); track p.name) {
        <span class="stop" [class]="p.state" [style.left.%]="p.at">{{ p.state === 'done' ? '✓' : '' }}</span>
      }
      <span class="hero" [style.left.%]="percent()"></span>
      <span class="boss">☠</span>
    </div>
    <ol class="places">
      @for (p of places(); track p.name) {
        <li [class]="p.state"><strong>{{ p.name }}</strong><small>{{ p.state === 'done' ? 'Visited' : p.state === 'open' ? 'Waiting for you' : games[p.game] }}</small></li>
      }
    </ol>
    <p class="ready">Prepared for {{ boss() }}: <strong>{{ preps().length }} of {{ kinds.length }}</strong></p>
    <ul class="preps">
      @for (k of slots(); track k.kind) {
        <li [class.on]="k.does"><span aria-hidden="true">{{ glyphs[k.kind] }}</span><strong>{{ names[k.kind] }}</strong><small>{{ k.does ?? 'not yet' }}</small></li>
      }
    </ul>
  `,
  styles: `
    :host { display: block; margin: 14px 4px 18px; }
    .path { position: relative; height: 6px; margin: 14px 32px 12px 6px; border-radius: 3px; background: var(--ion-color-light); }
    .walked { height: 100%; border-radius: 3px; background: var(--ion-color-primary); }
    .path span { position: absolute; top: 50%; transform: translate(-50%, -50%); }
    .stop { box-sizing: border-box; width: 18px; height: 18px; border-radius: 50%; border: 3px solid var(--ion-color-medium); background: var(--ion-background-color, #fff); font-size: 0.65rem; line-height: 12px; text-align: center; font-weight: 700; }
    .stop.done { border-color: var(--ion-color-success); background: var(--ion-color-success); color: var(--ion-color-success-contrast); }
    .stop.open { border-color: #f2b134; background: #f2b134; }
    .path .hero { width: 10px; height: 22px; border-radius: 5px; background: var(--ion-color-primary); border: 2px solid var(--ion-background-color, #fff); }
    .path .boss { left: calc(100% + 19px); font-size: 1.3rem; line-height: 1; }
    .places { list-style: none; display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 0; padding: 0; text-align: center; }
    .places li { display: flex; flex-direction: column; color: var(--ion-color-medium); }
    .places strong { font-size: 0.78rem; line-height: 1.2; font-weight: 600; }
    .places .open strong, .places .done strong { color: var(--ion-text-color); }
    .places small, .preps small { font-size: 0.72rem; }
    .places .open small { color: var(--ion-color-warning); font-weight: 700; }
    .ready { margin: 12px 0 4px; font-size: 0.9rem; }
    .preps { list-style: none; display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin: 0; padding: 0; }
    .preps li { display: flex; flex-direction: column; align-items: center; text-align: center; padding: 6px 2px; border-radius: 10px; border: 1px dashed var(--ion-color-medium); color: var(--ion-color-medium); }
    .preps li.on { border: 2px solid var(--ion-color-success); color: var(--ion-text-color); }
    .preps li:not(.on) span { opacity: 0.45; }
    .preps strong { font-size: 0.8rem; }
  `,
})
export class RoadStrip {
  /** The next boss's zone. */
  readonly zone = input.required<number>();
  readonly road = input.required<RoadState>();
  /** How far through that zone the hero is, 0–1; 0 while they are in an earlier one. */
  readonly progress = input(0);

  protected readonly games = GAME_NAMES;
  protected readonly glyphs = PREP_GLYPHS;
  protected readonly names = PREP_NAMES;
  protected readonly kinds = PREP_KINDS;
  protected readonly percent = computed(() => Math.round(100 * Math.max(0, Math.min(1, this.progress()))));
  protected readonly boss = computed(() => ZONES[this.zone() - 1].boss);
  protected readonly places = computed(() => placesOf(this.zone(), this.road().seen, this.road().waiting));
  protected readonly preps = computed<readonly Preparation[]>(() => this.road().preparations);
  protected readonly slots = computed(() =>
    PREP_KINDS.map((kind) => {
      const p = this.preps().find((x) => x.kind === kind);
      return { kind, does: p ? prepShort(p) : null };
    }),
  );
  protected readonly label = computed(() => `Your hero is ${this.percent()}% of the way through ${ZONES[this.zone() - 1].name}, with ${this.boss()} at the end.`);
}
