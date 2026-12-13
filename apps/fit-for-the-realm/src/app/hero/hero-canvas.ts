/**
 * The hero canvas (spec §12): `drawScene` on a `<canvas>`, redrawn when an input or the size
 * changes. With `from`, the hero walks once from there to where they are now (about a second;
 * not at all with reduced motion); there is no standing animation loop.
 */

import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, viewChild } from '@angular/core';
import { ZONES } from '@metrum/fit-for-the-realm-content';
import { floorOf } from '@metrum/fit-for-the-realm-domain';
import { BARE, drawScene, type Look } from './scene';

const WALK_MS = 1400;

@Component({
  selector: 'ffr-hero-canvas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas role="img" [attr.aria-label]="label()" [style.height.px]="height()"></canvas>`,
  styles: `
    :host { display: block; }
    canvas { display: block; width: 100%; border-radius: 12px; }
  `,
})
export class HeroCanvas {
  readonly zone = input.required<number>();
  readonly position = input(0);
  /** Where in this zone the hero starts walking from; null to stand still. */
  readonly from = input<number | null>(null);
  readonly bossBeaten = input(false);
  readonly camped = input(false);
  readonly look = input<Look>(BARE);
  readonly framing = input<'road' | 'portrait'>('road');
  readonly veiled = input(false);
  readonly height = input(170);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private frame = 0;

  protected readonly label = computed(() => {
    const z = ZONES[this.zone() - 1];
    if (this.veiled()) return `${z.name}, not reached yet.`;
    if (this.framing() === 'portrait') return this.bossBeaten() ? `Your hero in ${z.name}, with ${z.boss} beaten.` : `Your hero in ${z.name}, facing ${z.boss}.`;
    const floor = floorOf(this.zone(), this.position());
    if (this.camped()) return `Your hero is camped on floor ${floor}, before ${z.boss}, in ${z.name}.`;
    return `Your hero is on floor ${floor}, in ${z.name}${this.bossBeaten() ? ', whose boss is beaten' : ''}.`;
  });

  constructor() {
    effect(() => this.play());
    const observer = new ResizeObserver(() => this.draw(this.position()));
    effect(() => observer.observe(this.canvas().nativeElement));
    inject(DestroyRef).onDestroy(() => {
      observer.disconnect();
      cancelAnimationFrame(this.frame);
    });
  }

  private play(): void {
    cancelAnimationFrame(this.frame);
    const from = this.from();
    const to = this.position();
    const still = from === null || from === to || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.draw(still ? to : from);
    if (still) return;
    let start = 0;
    const step = (now: number) => {
      start ||= now;
      const t = Math.min(1, (now - start) / WALK_MS);
      this.draw(from + (to - from) * (1 - (1 - t) ** 2));
      if (t < 1) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  private draw(position: number): void {
    const el = this.canvas().nativeElement;
    // Read every input first, so the effect follows them even before the canvas has a size.
    const scene = {
      framing: this.framing(),
      zone: this.zone(),
      progress: position / ZONES[this.zone() - 1].length,
      beaten: this.bossBeaten(),
      camped: this.camped(),
      look: this.look(),
      veiled: this.veiled(),
    };
    this.height();
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (!w || !h) return;
    const dpr = globalThis.devicePixelRatio || 1;
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawScene(ctx, w, h, scene);
  }
}
