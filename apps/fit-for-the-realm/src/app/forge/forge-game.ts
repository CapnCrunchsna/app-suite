/**
 * The forge's game (spec §8.5): a glowing bar on the anvil. Tap while the glow is over the heart.
 * `practice` (playtest mode's mini-games) can be played again and pays nothing.
 */

import { ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { finishOf, forgeScore, glowAt, heatOf, startForge, strikeForge, STRIKES, type Finish, type Forge, type Grade } from '@metrum/fit-for-the-realm-domain';
import { paint } from '../hero/paint';
import { FINISH_NAMES } from '../shared/gear-text';

const WORDS: Readonly<Record<Grade, string>> = { perfect: 'Perfect!', good: 'Good', fair: 'Fair', miss: 'Missed' };
/** The hammer's ring before the glow moves again. */
const REST_MS = 600;

@Component({
  selector: 'ffr-forge-game',
  imports: [IonButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="hud" aria-live="polite">
      <span>Strike {{ Math.min(strikes, forge().grades.length + 1) }} of {{ strikes }}{{ running() && surging() ? ' · it surges' : '' }}</span>
      <span class="said">{{ said() }}</span>
    </p>
    <canvas #canvas (pointerdown)="hit()" role="img" aria-label="A glow sweeps along the hot metal. Tap when it is over the bright middle."></canvas>
    @if (forge().grades.length >= strikes) {
      <section class="end" role="status">
        <h2>{{ finish() }}</h2>
        <p>{{ score() }} of 15. A Masterwork takes 13.</p>
        @if (practice()) {
          <ion-button expand="block" (click)="again()">Again</ion-button>
        }
      </section>
    } @else if (!running()) {
      <ion-button expand="block" (click)="again()">Start</ion-button>
    } @else {
      <ion-button expand="block" (click)="hit()">Strike</ion-button>
    }
  `,
  styles: `
    :host { display: block; }
    canvas { display: block; width: 100%; height: 200px; border-radius: 12px; touch-action: none; background: #2a1d17; }
    .hud { display: flex; justify-content: space-between; margin: 0 0 6px; font-weight: 700; }
    .said { color: #f2b134; }
    .end { text-align: center; }
    .end h2 { margin: 14px 0 4px; color: #f2b134; }
  `,
})
export class ForgeGame {
  protected readonly Math = Math;
  protected readonly strikes = STRIKES;
  readonly practice = input(false);
  /** The finish, once the fifth strike lands. */
  readonly finished = output<Finish>();
  protected readonly forge = signal<Forge>(startForge(Math.random));
  protected readonly running = signal(false);
  protected readonly said = signal('');
  protected readonly score = () => forgeScore(this.forge());
  protected readonly finish = () => FINISH_NAMES[finishOf(this.score())];
  protected readonly surging = () => heatOf(this.forge()).surge;

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private frame = 0;
  private prev = 0;
  /** Milliseconds since the last strike, less the rest. */
  private since = 0;
  private struckAt = -1;

  constructor() {
    queueMicrotask(() => this.draw());
    // The first draw can come before the modal gives the canvas a size; draw again once it has one.
    const observer = new ResizeObserver(() => this.draw());
    effect(() => observer.observe(this.canvas().nativeElement));
    inject(DestroyRef).onDestroy(() => {
      observer.disconnect();
      cancelAnimationFrame(this.frame);
    });
  }

  protected again(): void {
    this.forge.set(startForge(Math.random));
    this.said.set('');
    this.since = 0;
    this.prev = 0;
    this.running.set(true);
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(this.step);
  }

  protected hit(): void {
    if (!this.running() || this.since < 0) return;
    const at = glowAt(this.forge(), this.since);
    const next = strikeForge(this.forge(), at);
    this.forge.set(next);
    this.said.set(WORDS[next.grades[next.grades.length - 1]]);
    this.struckAt = at;
    this.since = -REST_MS;
    if (next.grades.length >= STRIKES) {
      this.running.set(false);
      this.finished.emit(finishOf(forgeScore(next)));
    }
  }

  private readonly step = (now: number) => {
    const dt = this.prev ? Math.min(100, now - this.prev) : 0;
    this.prev = now;
    this.since += dt;
    this.draw();
    if (this.running() || this.since < 0) this.frame = requestAnimationFrame(this.step);
  };

  private draw(): void {
    const glow = glowAt(this.forge(), Math.max(0, this.since));
    const ringing = this.since < 0 ? 1 + this.since / REST_MS : 1;
    paint(this.canvas().nativeElement, (ctx, w, h) => {
      // The anvil.
      ctx.fillStyle = '#4a4f58';
      ctx.fillRect(w * 0.12, h * 0.62, w * 0.76, h * 0.14);
      ctx.fillRect(w * 0.38, h * 0.76, w * 0.24, h * 0.18);
      // The bar: hottest at this heat's heart, and drawn out to a point as it is worked.
      const [x0, x1, y, bh] = [w * 0.16, w * 0.84, h * 0.47, h * 0.13];
      const { heart, width } = heatOf(this.forge());
      const stop = (at: number) => Math.min(1, Math.max(0, at));
      const heat = ctx.createLinearGradient(x0, 0, x1, 0);
      heat.addColorStop(0, '#7a2a12');
      heat.addColorStop(stop(heart - 0.09 * width), '#e0601e');
      heat.addColorStop(stop(heart), '#ffe9a6');
      heat.addColorStop(stop(heart + 0.09 * width), '#e0601e');
      heat.addColorStop(1, '#7a2a12');
      ctx.fillStyle = heat;
      const taper = (this.forge().grades.length / STRIKES) * bh * 0.5;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1 - taper * 2, y);
      ctx.lineTo(x1, y + bh / 2);
      ctx.lineTo(x1 - taper * 2, y + bh);
      ctx.lineTo(x0, y + bh);
      ctx.lineTo(x0, y + taper * 0.3);
      ctx.fill();
      // Where the heart is, marked on the anvil's face.
      ctx.fillStyle = 'rgba(255, 233, 166, 0.55)';
      ctx.fillRect(x0 + heart * (x1 - x0) - 2, h * 0.62, 4, h * 0.05);
      // The glow sweeping along it, or where the hammer fell.
      const at = this.since < 0 ? this.struckAt : glow;
      const gx = x0 + at * (x1 - x0);
      ctx.fillStyle = this.since < 0 ? `rgba(255, 255, 255, ${0.9 * (1 - ringing)})` : 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(gx - 3, y - 8, 6, bh + 16);
      // The hammer, raised, or just come down.
      const down = this.since < 0 ? 1 - ringing : 0;
      ctx.save();
      ctx.translate(gx, y - 10 - 40 * (1 - down));
      ctx.fillStyle = '#9aa3ad';
      ctx.fillRect(-18, -16, 36, 16);
      ctx.fillStyle = '#7a5232';
      ctx.fillRect(-3, -60, 6, 46);
      ctx.restore();
    });
  }
}
