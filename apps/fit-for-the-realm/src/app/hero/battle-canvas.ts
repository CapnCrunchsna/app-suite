/**
 * The hero fighting along the road (spec §12), on the Hero tab. It runs only while on screen and
 * not `covered`; with reduced motion it is one still frame of the fight.
 *
 * It watches for itself whether it is on screen: Ionic detaches a hidden tab from change
 * detection, so neither an input nor an effect could tell it to stop.
 */

import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, viewChild } from '@angular/core';
import { ZONES } from '@metrum/fit-for-the-realm-content';
import { boutFrame, boutMs, boutOf, type Bout, type Fighter } from './battle';
import { paint, reducedMotion } from './paint';
import { drawFight } from './scene';

/** The still frame: the first blow landing. */
const STILL_MS = 1150;

@Component({
  selector: 'ffr-battle-canvas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas role="img" [attr.aria-label]="label()"></canvas>`,
  styles: `
    :host { display: block; }
    canvas { display: block; width: 100%; height: var(--battle-height, 190px); border-radius: 12px; }
  `,
})
export class BattleCanvas {
  readonly fighter = input.required<Fighter>();
  /** Something full screen is over it (a duel). */
  readonly covered = input(false);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private onScreen = false;
  private frame = 0;
  private n = 0;
  private bout: Bout | null = null;
  private began = 0;

  protected readonly label = computed(() => {
    const f = this.fighter();
    const z = ZONES[f.zone - 1];
    return f.atBoss ? `Your hero fights at the gate in ${z.name}, with ${z.boss} looking on.` : `Your hero fights along the road in ${z.name}.`;
  });

  constructor() {
    effect(() => {
      this.fighter();
      this.covered();
      this.bout = null;
      this.run();
    });
    const resized = new ResizeObserver(() => {
      if (reducedMotion()) this.run();
    });
    const seen = new IntersectionObserver((entries) => {
      this.onScreen = entries[entries.length - 1].isIntersecting;
      this.run();
    });
    effect(() => {
      resized.observe(this.canvas().nativeElement);
      seen.observe(this.canvas().nativeElement);
    });
    inject(DestroyRef).onDestroy(() => {
      resized.disconnect();
      seen.disconnect();
      cancelAnimationFrame(this.frame);
    });
  }

  /** Starts, or stops, the fighting to match what is on screen. */
  private run(): void {
    cancelAnimationFrame(this.frame);
    if (!this.onScreen || this.covered()) return;
    if (reducedMotion()) this.show(this.fighter(), STILL_MS);
    else this.frame = requestAnimationFrame(this.step);
  }

  private readonly step = (now: number) => {
    const f = this.fighter();
    if (!this.bout) this.began = now;
    else if (now - this.began >= boutMs(this.bout)) {
      this.n++;
      this.bout = null;
      this.began = now;
    }
    this.show(f, now - this.began);
    this.frame = requestAnimationFrame(this.step);
  };

  private show(f: Fighter, ms: number): void {
    const bout = (this.bout ??= boutOf(this.n, f));
    paint(this.canvas().nativeElement, (ctx, w, h) => drawFight(ctx, w, h, boutFrame(this.n, bout, f, ms)));
  }
}
