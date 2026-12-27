/**
 * The Village side of the Hero tab (§3.5, §11): the picture, then each building with its level,
 * what it does now and what the next level would do, and a button to raise it. Under the
 * watchtower, what it has seen. The page does the building; this only asks for it.
 */

import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, output, viewChild, type InputSignal } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { BUILDINGS, MAX_BUILDING_LEVEL, type BuildingId } from '@metrum/fit-for-the-realm-content';
import type { Built } from '@metrum/fit-for-the-realm-data';
import { paint } from '../hero/paint';
import type { Look } from '../hero/scene';
import { scoutReport, signRows } from './scout';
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
    @if (festival(); as boss) {
      <p class="festival">The village is feasting: {{ boss }} has fallen.</p>
    }
    <p class="purse"><strong>{{ gold() }} gold</strong> · your hero finds {{ perHour() }} an hour on this stretch of road</p>
    <ul class="buildings">
      @for (b of rows(); track b.id) {
        <li [class.built]="b.level">
          <div class="head">
            <strong>{{ b.name }}</strong>
            <small [attr.aria-label]="b.level ? 'Level ' + b.level + ' of ' + max : 'Not built'">
              <span class="pips" aria-hidden="true">{{ '●'.repeat(b.level) }}{{ '○'.repeat(max - b.level) }}</span>
            </small>
          </div>
          @if (b.now; as now) {
            <p class="does">{{ now.does }}</p>
          }
          @if (b.next; as next) {
            <p class="next">{{ b.level ? 'Next: ' : '' }}{{ next.does }}</p>
            @if (gold() >= next.cost) {
              <ion-button size="small" [disabled]="busy()" (click)="build.emit(b.id)">{{ b.level ? 'Improve' : 'Build' }} the {{ b.name }} · {{ next.cost }} gold</ion-button>
            } @else {
              <p class="short">{{ next.cost }} gold: {{ next.cost - gold() }} more, {{ walk(next.cost - gold()) }} on the road.</p>
            }
          }
          @if (b.id === 'watchtower' && b.level) {
            <div class="report">
              @for (line of report(); track $index) {
                <p>{{ line }}</p>
              }
              @for (set of signs(); track set.when) {
                <p class="when">{{ set.when }}</p>
                <ul>
                  @for (s of set.signs; track s.answer) {
                    <li><strong>{{ s.answer }}:</strong> {{ s.sign }}</li>
                  }
                </ul>
              }
            </div>
          }
          @if (b.level) {
            <p class="story">{{ b.story }}</p>
          }
        </li>
      }
    </ul>
    @if (error(); as e) {
      <p class="error" role="alert">{{ e }}</p>
    }
    <p class="quiet">Buildings make your exercise go further. They never add power on their own.</p>
  `,
  styles: `
    :host { display: block; }
    canvas { display: block; width: 100%; height: 200px; border-radius: 12px; }
    .festival { margin: 10px 4px 0; font-weight: 700; color: var(--ion-color-primary); }
    .purse { margin: 10px 4px; color: var(--ion-color-medium); }
    .purse strong { color: var(--ion-text-color); }
    .buildings { list-style: none; margin: 0; padding: 0; }
    .buildings > li { padding: 12px 4px; border-bottom: 1px solid var(--ion-color-light); }
    .head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
    .head small { color: var(--ion-color-medium); }
    .built .pips { color: var(--ion-color-primary); }
    .pips { letter-spacing: 3px; }
    .built .head strong { color: var(--ion-color-primary); }
    .does { margin: 4px 0 0; }
    .next { margin: 4px 0 0; color: var(--ion-color-medium); }
    .story { margin: 8px 0 0; font-style: italic; font-size: 0.9rem; color: var(--ion-color-medium); }
    .short { margin: 4px 0 0; color: var(--ion-color-medium); font-size: 0.9rem; }
    .report { margin: 8px 0 0; padding: 8px 10px; border-radius: 10px; background: var(--ion-color-light); font-size: 0.92rem; }
    .report p { margin: 0 0 4px; }
    .report .when { margin-top: 8px; font-weight: 700; }
    .report ul { margin: 0; padding-left: 1.1em; }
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
  /** Bosses beaten so far: what the watchtower looks past. */
  readonly bossesCleared = input(0);
  /** The boss whose fall the village is celebrating, if one fell in the last day. */
  readonly festival = input<string | null>(null);
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly build = output<BuildingId>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  protected readonly max = MAX_BUILDING_LEVEL;

  private readonly levels = computed(() => new Map(this.built().map((b) => [b.buildingId, b.level])));

  protected readonly rows = computed(() =>
    BUILDINGS.map((b) => {
      const level = this.levels().get(b.id) ?? 0;
      return { id: b.id, name: b.name, story: b.story, level, now: b.levels[level - 1] ?? null, next: b.levels[level] ?? null };
    }),
  );

  private readonly sight = computed(() => this.levels().get('watchtower') ?? 0);
  protected readonly report = computed(() => scoutReport(this.bossesCleared(), this.sight()));
  protected readonly signs = computed(() => signRows(this.bossesCleared() + 1, this.sight()));

  protected readonly label = computed(() => {
    const names = this.rows().filter((r) => r.level).map((r) => `${r.name} at level ${r.level}`);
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
    const [levels, look, festival] = [this.levels(), this.look(), this.festival() !== null];
    paint(this.canvas().nativeElement, (ctx, w, h) => drawVillage(ctx, w, h, levels, look, festival));
  }

  protected walk(gold: number): string {
    return walkFor(gold, this.perHour());
  }
}
