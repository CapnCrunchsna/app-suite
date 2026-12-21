/** The archery sketch on screen: hold on the target to draw, slide to aim, let go to loose. */

import { ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { paint } from '../hero/paint';
import { ARROWS, DRAW_MS, loose, rangeOver, rangeScore, shakeAt, STEADY_MS, startRange, windOf, type Range } from './archery';

@Component({
  selector: 'ffr-archery-game',
  imports: [IonButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = range();
    <p class="hud" aria-live="polite">
      <span>Arrow {{ Math.min(arrows, r.hits.length + 1) }} of {{ arrows }} · {{ score() }} points</span>
      <span>{{ said() }}</span>
    </p>
    <canvas
      #canvas
      (pointerdown)="hold($event)"
      (pointermove)="aimAt($event)"
      (pointerup)="release()"
      (pointercancel)="release()"
      role="img"
      aria-label="The target. Hold to draw, slide to aim against the wind, let go to loose."
    ></canvas>
    @if (over()) {
      <section class="end" role="status">
        <h2>{{ score() }} of {{ arrows * 10 }}</h2>
        <p>In the full game a steady hand would give you extra time to answer in your next duel.</p>
        <ion-button expand="block" (click)="again()">Again</ion-button>
      </section>
    }
  `,
  styles: `
    :host { display: block; }
    canvas { display: block; width: 100%; height: 280px; border-radius: 12px; touch-action: none; background: #9cc4e4; }
    .hud { display: flex; justify-content: space-between; font-weight: 700; margin: 0 0 6px; }
    .end { text-align: center; }
    .end h2 { margin: 12px 0 4px; color: #f2b134; }
  `,
})
export class ArcheryGame {
  protected readonly Math = Math;
  protected readonly arrows = ARROWS;
  protected readonly range = signal<Range>(startRange());
  protected readonly said = signal('');
  protected readonly over = () => rangeOver(this.range());
  protected readonly score = () => rangeScore(this.range());

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private aim = 0;
  private heldAt: number | null = null;
  private frame = 0;

  constructor() {
    queueMicrotask(() => this.draw());
    const observer = new ResizeObserver(() => this.draw());
    effect(() => observer.observe(this.canvas().nativeElement));
    inject(DestroyRef).onDestroy(() => {
      observer.disconnect();
      cancelAnimationFrame(this.frame);
    });
  }

  protected again(): void {
    this.range.set(startRange());
    this.said.set('');
    this.draw();
  }

  protected hold(e: PointerEvent): void {
    if (this.over()) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    this.aimAt(e);
    this.heldAt = performance.now();
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(this.tick);
  }

  protected aimAt(e: PointerEvent): void {
    const box = this.canvas().nativeElement.getBoundingClientRect();
    const { cx, radius } = this.layout(box.width, box.height);
    this.aim = Math.max(-1.5, Math.min(1.5, (e.clientX - box.left - cx) / radius));
    if (this.heldAt === null) this.draw();
  }

  protected release(): void {
    if (this.heldAt === null) return;
    const ms = performance.now() - this.heldAt;
    this.heldAt = null;
    cancelAnimationFrame(this.frame);
    const next = loose(this.range(), this.aim, ms);
    this.range.set(next);
    const points = next.hits[next.hits.length - 1].points;
    this.said.set(ms < DRAW_MS * 0.8 ? 'Short: draw longer' : points === 10 ? 'Gold!' : points ? `${points}` : 'Missed');
    this.draw();
  }

  private readonly tick = () => {
    this.draw();
    if (this.heldAt !== null) this.frame = requestAnimationFrame(this.tick);
  };

  private layout(w: number, h: number) {
    return { cx: w / 2, cy: h * 0.46, radius: Math.min(w * 0.32, h * 0.36) };
  }

  private draw(): void {
    const r = this.range();
    const held = this.heldAt === null ? 0 : performance.now() - this.heldAt;
    paint(this.canvas().nativeElement, (ctx, w, h) => {
      const { cx, cy, radius } = this.layout(w, h);
      // Grass and the butts.
      ctx.fillStyle = '#7fa86a';
      ctx.fillRect(0, h * 0.78, w, h * 0.22);
      ctx.fillStyle = '#c9a66b';
      ctx.fillRect(cx - radius * 1.1, cy - radius * 1.1, radius * 2.2, radius * 2.2);
      for (const [f, colour] of [[1, '#f4f1e8'], [0.55, '#3d6fb6'], [0.3, '#d0453a'], [0.1, '#f2c230']] as const) {
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.arc(cx, cy, radius * f, 0, Math.PI * 2);
        ctx.fill();
      }
      // The flag: which way the wind blows this arrow, and how hard.
      if (!rangeOver(r)) {
        const wind = windOf(r);
        const [fx, fy] = [w * 0.1, h * 0.12];
        ctx.strokeStyle = '#4a3a2a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx, fy + h * 0.3);
        ctx.stroke();
        ctx.fillStyle = '#d0453a';
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + wind * w * 0.12, fy + 10);
        ctx.lineTo(fx, fy + 20);
        ctx.fill();
        ctx.fillStyle = '#2b2118';
        ctx.font = '600 13px system-ui';
        ctx.fillText(wind === 0 ? 'Still' : `Wind ${wind < 0 ? '←' : '→'} ${Math.abs(wind).toFixed(1)}`, fx + 6, fy + h * 0.3);
      }
      // The arrows already loosed.
      for (const hit of r.hits) {
        ctx.fillStyle = '#2b2118';
        ctx.beginPath();
        ctx.arc(cx + hit.x * radius, cy + hit.y * radius, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      // The aim, swaying once held too long, and the draw meter.
      if (!rangeOver(r)) {
        const ax = cx + this.aim * radius;
        const ay = cy + shakeAt(held) * radius;
        ctx.strokeStyle = 'rgba(43, 33, 24, 0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ax, ay, 10, 0, Math.PI * 2);
        ctx.moveTo(ax - 16, ay);
        ctx.lineTo(ax + 16, ay);
        ctx.moveTo(ax, ay - 16);
        ctx.lineTo(ax, ay + 16);
        ctx.stroke();
        const p = Math.min(1, held / DRAW_MS);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.fillRect(w * 0.2, h * 0.9, w * 0.6, 8);
        ctx.fillStyle = held > STEADY_MS ? '#d0453a' : p >= 1 ? '#4caf50' : '#f2b134';
        ctx.fillRect(w * 0.2, h * 0.9, w * 0.6 * p, 8);
      }
    });
  }
}
