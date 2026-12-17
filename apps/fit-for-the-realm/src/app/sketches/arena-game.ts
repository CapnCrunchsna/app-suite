/** The arena sketch on screen: the road, the hero at its left, foes coming on. Tap a foe within reach. */

import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, signal, viewChild, type InputSignal } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { drawFoe, drawHero, drawLand, groundOf, type Look } from '../hero/scene';
import { paint } from '../hero/paint';
import { arenaGold, REACH, startArena, stepArena, strike, type Arena, type ArenaFoe } from './arena';

const HEARTS = 5;

@Component({
  selector: 'ffr-arena-game',
  imports: [IonButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="hud" aria-live="polite">
      <span class="hearts">{{ '♥'.repeat(state().hearts) }}<span class="gone">{{ '♥'.repeat(hearts - state().hearts) }}</span></span>
      <span>Wave {{ state().wave }}</span>
      <span>{{ state().felled }} felled</span>
    </p>
    <canvas #canvas (pointerdown)="tap($event)" role="img" aria-label="Foes come along the road at your hero. Tap one inside the lighter strip to strike it."></canvas>
    @if (state().over) {
      <section class="end" role="status">
        <h2>Wave {{ state().wave }}, {{ state().felled }} foes</h2>
        <p>In the full game this run would pay <strong>{{ gold() }} gold</strong>. Here, nothing is saved.</p>
        <ion-button expand="block" (click)="again()">Again</ion-button>
      </section>
    } @else if (!running()) {
      <ion-button expand="block" (click)="again()">Start</ion-button>
    }
  `,
  styles: `
    :host { display: block; }
    canvas { display: block; width: 100%; height: 260px; border-radius: 12px; touch-action: none; }
    .hud { display: flex; justify-content: space-between; align-items: center; margin: 0 0 6px; font-weight: 700; }
    .hearts { color: #e0443e; font-size: 1.3rem; letter-spacing: 2px; }
    .gone { color: var(--ion-color-light); }
    .end { text-align: center; }
    .end h2 { margin: 14px 0 4px; }
  `,
})
export class ArenaGame {
  readonly zone = input.required<number>();
  readonly look: InputSignal<Look> = input.required<Look>();

  protected readonly hearts = HEARTS;
  protected readonly state = signal<Arena>(startArena(1, HEARTS));
  protected readonly running = signal(false);
  protected readonly gold = () => arenaGold(this.state());

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private frame = 0;
  private prev = 0;
  private swungAt = -1e9;

  constructor() {
    queueMicrotask(() => {
      this.state.set(startArena(this.zone(), HEARTS));
      this.draw();
    });
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.frame));
  }

  protected again(): void {
    this.state.set(startArena(this.zone(), HEARTS));
    this.running.set(true);
    this.prev = 0;
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(this.step);
  }

  protected tap(e: PointerEvent): void {
    if (!this.running()) return;
    const el = this.canvas().nativeElement;
    const box = el.getBoundingClientRect();
    const { w, h } = { w: box.width, h: box.height };
    const [x, y] = [e.clientX - box.left, e.clientY - box.top];
    const u = h / 160;
    const ground = groundOf(h);
    let best: ArenaFoe | null = null;
    let near = 26 * u;
    if (y > ground - 60 * u && y < ground + 16 * u) {
      for (const f of this.state().foes) {
        const d = Math.abs(this.foeX(f.x, w, h) - x);
        if (d < near) [best, near] = [f, d];
      }
    }
    const next = strike(this.state(), best?.id ?? null);
    if (next.felled > this.state().felled || next.foes.some((f, i) => f.hp !== this.state().foes[i]?.hp)) this.swungAt = next.t;
    this.state.set(next);
  }

  private readonly step = (now: number) => {
    const dt = this.prev ? Math.min(100, now - this.prev) : 0;
    this.prev = now;
    const next = stepArena(this.state(), dt, Math.random);
    this.state.set(next);
    this.draw();
    if (next.over) this.running.set(false);
    else this.frame = requestAnimationFrame(this.step);
  };

  private foeX(x: number, w: number, h: number): number {
    const u = h / 160;
    const start = w * 0.15 + 26 * u;
    return start + x * (w - start - 18 * u);
  }

  private draw(): void {
    const a = this.state();
    paint(this.canvas().nativeElement, (ctx, w, h) => {
      const u = h / 160;
      const ground = groundOf(h);
      drawLand(ctx, w, h, a.zone, a.t / 40);
      // Within reach: a lighter strip of road.
      const x0 = this.foeX(0, w, h);
      const x1 = this.foeX(REACH, w, h) + 14 * u;
      ctx.fillStyle = a.t < a.openUntil ? 'rgba(220, 70, 60, 0.35)' : 'rgba(255, 236, 170, 0.45)';
      ctx.fillRect(x0 - 14 * u, ground - 4 * u, x1 - x0 + 14 * u, 18 * u);
      ctx.strokeStyle = 'rgba(255, 236, 170, 0.9)';
      ctx.lineWidth = 2 * u;
      ctx.setLineDash([5 * u, 4 * u]);
      ctx.beginPath();
      ctx.moveTo(x1, ground - 56 * u);
      ctx.lineTo(x1, ground + 14 * u);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const f of [...a.foes].sort((p, q) => q.x - p.x)) {
        const fx = this.foeX(f.x, w, h);
        drawFoe(ctx, f.foe, fx, ground + 8 * u, (f.maxHp > 1 ? 1.9 : 1.5) * u);
        if (f.maxHp > 1) {
          ctx.fillStyle = '#f2b134';
          ctx.fillRect(fx - 12 * u, ground - 50 * u, 24 * u * (f.hp / f.maxHp), 4 * u);
        }
      }
      const swing = Math.max(0, 1 - (a.t - this.swungAt) / 180);
      ctx.save();
      ctx.translate(w * 0.15 + 18 * u * swing, ground + 10 * u);
      ctx.rotate(0.15 * swing);
      drawHero(ctx, 0, 0, 1.5 * u, this.look());
      ctx.restore();
    });
  }
}
