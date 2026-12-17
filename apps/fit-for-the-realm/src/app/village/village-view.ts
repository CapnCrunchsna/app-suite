/**
 * The Village side of the Hero tab (§3.5, §11): the picture, then each building with its cost,
 * a Build button while it isn't built, and its story card once it is. Gold builds it; nothing
 * here touches power (§14.4). The page does the building; this only asks for it.
 */

import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, output, viewChild, type InputSignal } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { BUILDINGS, type BuildingId } from '@metrum/fit-for-the-realm-content';
import type { Built } from '@metrum/fit-for-the-realm-data';
import { paint } from '../hero/paint';
import type { Look } from '../hero/scene';
import { journalDay } from '../shared/journal-text';
import { drawVillage } from './village-art';

/** "about 6 hours" or "about 3 days" of the road at `perHour` gold. */
export function walkFor(gold: number, perHour: number): string {
  const hours = Math.max(1, Math.ceil(gold / Math.max(1, perHour)));
  if (hours < 24) return `about ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  const days = Math.round(hours / 24);
  return `about ${days} ${days === 1 ? 'day' : 'days'}`;
}

@Component({
  selector: 'ffr-village',
  imports: [IonButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas #canvas role="img" [attr.aria-label]="label()"></canvas>
    <p class="purse"><strong>{{ gold() }} gold</strong> · your hero finds {{ perHour() }} an hour on this stretch of road</p>
    <ul class="buildings">
      @for (b of rows(); track b.id) {
        <li [class.built]="b.builtAt">
          <div class="head">
            <strong>{{ b.name }}</strong>
            @if (b.builtAt; as at) {
              <small>Built {{ day(at) }}</small>
            } @else {
              <small>{{ b.cost }} gold</small>
            }
          </div>
          @if (b.builtAt) {
            <p class="story">{{ b.story }}</p>
          } @else if (gold() >= b.cost) {
            <ion-button size="small" [disabled]="busy()" (click)="build.emit(b.id)">Build the {{ b.name }}</ion-button>
          } @else {
            <p class="short">{{ b.cost - gold() }} more: {{ walk(b.cost - gold()) }} on the road.</p>
          }
        </li>
      }
    </ul>
    @if (error(); as e) {
      <p class="error" role="alert">{{ e }}</p>
    }
    <p class="quiet">Buildings are for the village and its stories. They never change your hero's power: only exercise does.</p>
  `,
  styles: `
    :host { display: block; }
    canvas { display: block; width: 100%; height: 200px; border-radius: 12px; }
    .purse { margin: 10px 4px; color: var(--ion-color-medium); }
    .purse strong { color: var(--ion-text-color); }
    .buildings { list-style: none; margin: 0; padding: 0; }
    .buildings li { padding: 10px 4px; border-bottom: 1px solid var(--ion-color-light); }
    .head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
    .head small { color: var(--ion-color-medium); font-variant-numeric: tabular-nums; }
    .built .head strong { color: var(--ion-color-primary); }
    .story { margin: 4px 0 0; font-style: italic; }
    .short { margin: 4px 0 0; color: var(--ion-color-medium); font-size: 0.9rem; }
    ion-button { margin: 6px 0 0; text-transform: none; letter-spacing: 0; }
    .error { color: var(--ion-color-danger); }
    .quiet { color: var(--ion-color-medium); font-size: 0.85rem; margin: 12px 4px; }
  `,
})
export class VillageView {
  readonly built: InputSignal<readonly Built[]> = input.required<readonly Built[]>();
  readonly gold = input.required<number>();
  readonly perHour = input.required<number>();
  readonly look: InputSignal<Look> = input.required<Look>();
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly build = output<BuildingId>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  protected readonly day = journalDay;

  protected readonly rows = computed(() => {
    const when = new Map(this.built().map((b) => [b.buildingId, b.builtAt]));
    return BUILDINGS.map((b) => ({ ...b, builtAt: when.get(b.id) ?? null }));
  });

  protected readonly label = computed(() => {
    const names = this.rows().filter((r) => r.builtAt).map((r) => r.name);
    return names.length ? `Your village: ${names.join(', ')}, and your hero on the green.` : 'Six empty plots on the green, and your hero.';
  });

  constructor() {
    effect(() => this.draw());
    // The first draw comes before the canvas has a box; drawing again on each resize fixes it.
    const observer = new ResizeObserver(() => this.draw());
    effect(() => observer.observe(this.canvas().nativeElement));
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  private draw(): void {
    const built = new Set(this.built().map((b) => b.buildingId));
    const look = this.look();
    paint(this.canvas().nativeElement, (ctx, w, h) => drawVillage(ctx, w, h, built, look));
  }

  protected walk(gold: number): string {
    return walkFor(gold, this.perHour());
  }
}
