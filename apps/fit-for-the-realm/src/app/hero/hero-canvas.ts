/**
 * The hero canvas (spec §12): a flat backdrop per zone, the road, the hero at
 * `position / length` along it, the boss at the end, and a ✓ over the boss once beaten.
 * Placeholder art drawn from simple shapes. Redrawn when an input or the size changes;
 * there is no animation loop.
 */

import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, input, viewChild } from '@angular/core';
import { ZONES } from '@metrum/fit-for-the-realm-content';

@Component({
  selector: 'ffr-hero-canvas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas role="img" [attr.aria-label]="label()"></canvas>`,
  styles: `
    :host { display: block; }
    canvas { display: block; width: 100%; height: 140px; border-radius: 12px; }
  `,
})
export class HeroCanvas {
  readonly zone = input.required<number>();
  readonly position = input.required<number>();
  readonly bossBeaten = input(false);
  readonly camped = input(false);
  /** Marks the road in ten floors, for the floors view. */
  readonly floors = input(false);

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  protected readonly label = computed(() => {
    const z = ZONES[this.zone() - 1];
    const pct = Math.round((100 * this.position()) / z.length);
    if (this.camped()) return `Your hero is camped before ${z.boss} at the end of ${z.name}.`;
    return `Your hero is ${pct}% of the way through ${z.name}${this.bossBeaten() ? ', whose boss is beaten' : ''}.`;
  });

  constructor() {
    effect(() => this.draw());
    const observer = new ResizeObserver(() => this.draw());
    effect(() => observer.observe(this.canvas().nativeElement));
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  private draw(): void {
    const el = this.canvas().nativeElement;
    const zone = ZONES[this.zone() - 1];
    const progress = Math.max(0, Math.min(1, this.position() / zone.length));
    const beaten = this.bossBeaten();
    const camped = this.camped();
    const floors = this.floors();

    const w = el.clientWidth;
    const h = el.clientHeight;
    if (!w || !h) return;
    const dpr = globalThis.devicePixelRatio || 1;
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Backdrop: the zone's colour, with a paler sky.
    ctx.fillStyle = zone.colour;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(0, 0, w, h * 0.45);

    // The road.
    const roadY = Math.round(h * 0.72);
    ctx.fillStyle = '#6b4f2a';
    ctx.fillRect(0, roadY, w, 6);

    // The boss at the end of the road.
    const bossX = w - 34;
    const startX = 20;
    const endX = bossX - 30;
    if (floors) {
      // Ten floor markers along the road; the boss holds the tenth.
      ctx.fillStyle = 'rgba(75, 54, 33, 0.7)';
      for (let i = 1; i < 10; i++) ctx.fillRect(Math.round(startX + (i * (endX - startX)) / 10) - 1, roadY - 6, 2, 18);
    }
    ctx.fillStyle = beaten ? 'rgba(59, 47, 47, 0.45)' : '#3b2f2f';
    ctx.beginPath();
    ctx.moveTo(bossX - 18, roadY);
    ctx.lineTo(bossX, roadY - 46);
    ctx.lineTo(bossX + 18, roadY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = beaten ? '#cfc4b8' : '#f59e0b';
    ctx.fillRect(bossX - 6, roadY - 28, 3, 3);
    ctx.fillRect(bossX + 3, roadY - 28, 3, 3);
    if (beaten) {
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bossX - 12, roadY - 66);
      ctx.lineTo(bossX - 3, roadY - 56);
      ctx.lineTo(bossX + 14, roadY - 78);
      ctx.stroke();
    }

    // The hero, `position / length` along the road short of the boss.
    const heroX = Math.round(startX + progress * (endX - startX));
    if (camped) {
      ctx.fillStyle = '#7c5a3a';
      ctx.beginPath();
      ctx.moveTo(heroX - 30, roadY);
      ctx.lineTo(heroX - 19, roadY - 20);
      ctx.lineTo(heroX - 8, roadY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#b45309';
    ctx.fillRect(heroX - 6, roadY - 26, 12, 20);
    ctx.fillStyle = '#4b3621';
    ctx.fillRect(heroX - 6, roadY - 6, 4, 6);
    ctx.fillRect(heroX + 2, roadY - 6, 4, 6);
    ctx.fillStyle = '#f1c27d';
    ctx.beginPath();
    ctx.arc(heroX, roadY - 32, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d1d5db';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(heroX + 8, roadY - 12);
    ctx.lineTo(heroX + 8, roadY - 34);
    ctx.stroke();
  }
}
