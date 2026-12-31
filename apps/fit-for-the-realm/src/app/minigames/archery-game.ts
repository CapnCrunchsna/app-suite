/** Archery on screen, at a landmark or to practise: hold on the target to draw, slide to aim, let go to loose. */

import { ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { paint, reducedMotion } from '../hero/paint';
import type { StopGrade } from '@metrum/fit-for-the-realm-domain';
import { ARROWS, DRAW_MS, FAIR_SCORE, FINE_SCORE, loose, rangeGrade, rangeOver, rangeScore, shakeAt, STEADY_MS, startRange, windOf, type Hit, type Range } from './archery';
import { drawArchery, targetIn } from './archery-art';

/** How long an arrow is in the air. */
const FLIGHT_MS = 420;

@Component({
  selector: 'ffr-archery-game',
  imports: [IonButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = range();
    <p class="hud" aria-live="polite">
      <span>Arrow {{ Math.min(arrows, r.hits.length + 1) }} of {{ arrows }} · {{ score() }} points</span>
      <span>{{ said() || windText() }}</span>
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
        @if (practice()) {
          <p>At a landmark, {{ fair }} or more would start the next boss 1 health down, and {{ fine }} or more 2.</p>
          <ion-button expand="block" (click)="again()">Again</ion-button>
        }
      </section>
    }
  `,
  styles: `
    :host { display: block; }
    canvas { display: block; width: 100%; height: 380px; border-radius: 12px; touch-action: none; background: #9cc4e4; }
    .hud { display: flex; justify-content: space-between; font-weight: 700; margin: 0 0 6px; }
    .end { text-align: center; }
    .end h2 { margin: 12px 0 4px; color: #f2b134; }
  `,
})
export class ArcheryGame {
  /** To practise: it can be played again, and nothing comes of it. */
  readonly practice = input(true);
  /** The third arrow has landed. */
  readonly finished = output<StopGrade>();

  protected readonly Math = Math;
  protected readonly fine = FINE_SCORE;
  protected readonly fair = FAIR_SCORE;
  protected readonly arrows = ARROWS;
  protected readonly range = signal<Range>(startRange());
  protected readonly said = signal('');
  protected readonly windText = () => {
    const wind = windOf(this.range());
    return this.over() ? '' : wind === 0 ? 'Still air' : `Wind ${wind < 0 ? '←' : '→'} ${Math.abs(wind).toFixed(1)}`;
  };
  protected readonly over = () => rangeOver(this.range()) && this.flying() === null;
  protected readonly score = () => rangeScore(this.range());

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private aim = 0;
  private heldAt: number | null = null;
  private frame = 0;
  private readonly moving = !reducedMotion();
  /** The arrow in the air, already scored, shown landing first. */
  private readonly flying = signal<{ readonly hit: Hit; readonly from: number; readonly said: string } | null>(null);

  constructor() {
    queueMicrotask(() => this.draw());
    if (this.moving) this.frame = requestAnimationFrame(this.tick);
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
    if (this.over() || this.flying()) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    this.aimAt(e);
    this.heldAt = performance.now();
    this.said.set('');
    if (!this.moving) this.frame = requestAnimationFrame(this.tick);
  }

  protected aimAt(e: PointerEvent): void {
    const box = this.canvas().nativeElement.getBoundingClientRect();
    const { cx, radius } = targetIn(box.width, box.height);
    this.aim = Math.max(-1.5, Math.min(1.5, (e.clientX - box.left - cx) / radius));
    if (this.heldAt === null) this.draw();
  }

  protected release(): void {
    if (this.heldAt === null) return;
    const ms = performance.now() - this.heldAt;
    this.heldAt = null;
    const next = loose(this.range(), this.aim, ms);
    this.range.set(next);
    const hit = next.hits[next.hits.length - 1];
    const said = ms < DRAW_MS * 0.8 ? 'Short: draw longer' : hit.points === 10 ? 'Gold!' : hit.points ? `${hit.points} points` : 'Missed';
    if (this.moving) this.flying.set({ hit, from: performance.now(), said });
    else {
      this.said.set(said);
      this.landed();
    }
    this.draw();
  }

  private landed(): void {
    if (rangeOver(this.range())) this.finished.emit(rangeGrade(this.range()));
  }

  /** Runs all the while the game is open, for the wind; with reduced motion, only while the bow is held. */
  private readonly tick = () => {
    const f = this.flying();
    if (f && performance.now() - f.from >= FLIGHT_MS) {
      this.flying.set(null);
      this.said.set(f.said);
      this.landed();
    }
    this.draw();
    if (this.moving || this.heldAt !== null) this.frame = requestAnimationFrame(this.tick);
  };

  private draw(): void {
    const r = this.range();
    const now = performance.now();
    const held = this.heldAt === null ? 0 : now - this.heldAt;
    const f = this.flying();
    // While an arrow flies, the wind shown is still the one it was loosed in.
    const wind = f ? r.winds[r.hits.length - 1] : windOf(r);
    paint(this.canvas().nativeElement, (ctx, w, h) =>
      drawArchery(ctx, w, h, {
        now: this.moving ? now : 0,
        wind,
        stuck: (f ? r.hits.slice(0, -1) : r.hits).filter((hit) => hit.points > 0),
        flying: f && { x: f.hit.x, y: f.hit.y, t: Math.min(1, (now - f.from) / FLIGHT_MS) },
        aim: rangeOver(r) ? null : { x: this.aim, y: shakeAt(held) },
        draw: Math.min(1, held / DRAW_MS),
        shaking: held > STEADY_MS,
      }),
    );
  }
}
