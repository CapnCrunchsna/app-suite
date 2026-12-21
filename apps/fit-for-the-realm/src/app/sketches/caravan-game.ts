/** The caravan sketch on screen: the cart in the middle of the road, guards and raiders either side. Tap the road to send a guard. */

import { ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, input, signal, viewChild, type InputSignal } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { BARE, drawFoe, drawHero, drawLand, groundOf, type Look } from '../hero/scene';
import { paint } from '../hero/paint';
import { CRATES, caravanGold, JOURNEY_MS, send, setOff, startCaravan, stepCaravan, warnings, type Caravan } from './caravan';

@Component({
  selector: 'ffr-caravan-game',
  imports: [IonButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="hud" aria-live="polite">
      <span>{{ state().crates }} of {{ crates }} crates</span>
      <span class="horn">{{ horn() }}</span>
      <span>{{ left() }}</span>
    </p>
    <canvas #canvas (pointerdown)="tap($event)" role="img" aria-label="The cart on the road with three guards. Tap the road to send the nearest guard there."></canvas>
    @if (state().over) {
      <section class="end" role="status">
        <h2>{{ state().crates ? state().crates + ' crates home' : 'The cart was emptied' }}</h2>
        <p>{{ state().felled }} raiders beaten{{ state().shot ? ', ' + state().shot + ' crates lost to arrows' : '' }}. In the full game this trip would pay <strong>{{ gold() }} gold</strong>. Here, nothing is saved.</p>
        <ion-button expand="block" (click)="reset()">Again</ion-button>
      </section>
    } @else if (!state().started) {
      <p class="setup">Tap the road to place your guards, then set off.</p>
      <ion-button expand="block" (click)="go()">Set off</ion-button>
    }
  `,
  styles: `
    :host { display: block; }
    canvas { display: block; width: 100%; height: 240px; border-radius: 12px; touch-action: none; }
    .hud { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin: 0 0 6px; font-weight: 700; min-height: 1.5em; }
    .horn { color: #e0443e; text-align: center; flex: 1; }
    .setup { margin: 8px 0 0; color: var(--ion-color-medium); }
    .end { text-align: center; }
    .end h2 { margin: 14px 0 4px; }
  `,
})
export class CaravanGame {
  readonly zone = input.required<number>();
  readonly look: InputSignal<Look> = input.required<Look>();

  protected readonly crates = CRATES;
  protected readonly state = signal<Caravan>(startCaravan(1));
  protected readonly gold = () => caravanGold(this.state());

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private frame = 0;
  private prev = 0;

  constructor() {
    queueMicrotask(() => this.reset());
    // The first draw can come before the modal gives the canvas a size; draw again once it has one.
    const observer = new ResizeObserver(() => this.draw());
    effect(() => observer.observe(this.canvas().nativeElement));
    inject(DestroyRef).onDestroy(() => {
      observer.disconnect();
      cancelAnimationFrame(this.frame);
    });
  }

  protected horn(): string {
    const s = this.state();
    if (!s.started || s.over) return '';
    const w = warnings(s);
    return [w.behind ? `◀ ${w.behind} behind` : '', w.ahead ? `${w.ahead} ahead ▶` : ''].filter(Boolean).join(' · ');
  }

  protected left(): string {
    return `${Math.ceil(Math.max(0, JOURNEY_MS - this.state().t) / 1000)} s`;
  }

  protected reset(): void {
    cancelAnimationFrame(this.frame);
    this.state.set(startCaravan(this.zone()));
    this.draw();
  }

  protected go(): void {
    this.state.set(setOff(this.state()));
    this.prev = 0;
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(this.step);
  }

  protected tap(e: PointerEvent): void {
    const box = this.canvas().nativeElement.getBoundingClientRect();
    const u = box.height / 160;
    const half = box.width / 2 - 14 * u;
    this.state.set(send(this.state(), (e.clientX - box.left - box.width / 2) / half));
    if (!this.state().started) this.draw();
  }

  private readonly step = (now: number) => {
    const dt = this.prev ? Math.min(100, now - this.prev) : 0;
    this.prev = now;
    const next = stepCaravan(this.state(), dt, Math.random);
    this.state.set(next);
    this.draw();
    if (!next.over) this.frame = requestAnimationFrame(this.step);
  };

  private draw(): void {
    const c = this.state();
    paint(this.canvas().nativeElement, (ctx, w, h) => {
      const u = h / 160;
      const ground = groundOf(h);
      const at = (x: number) => w / 2 + x * (w / 2 - 14 * u);
      drawLand(ctx, w, h, c.zone, c.t / 25);
      // The horn: the road's edge glows on the side raiders are coming from.
      const warn = c.started && !c.over ? warnings(c) : { ahead: 0, behind: 0 };
      const pulse = 0.35 + 0.25 * Math.sin(c.t / 120);
      for (const [side, n] of [[1, warn.ahead], [-1, warn.behind]] as const) {
        if (!n) continue;
        const g = ctx.createLinearGradient(side > 0 ? w : 0, 0, side > 0 ? w - 50 * u : 50 * u, 0);
        g.addColorStop(0, `rgba(224, 68, 62, ${pulse})`);
        g.addColorStop(1, 'rgba(224, 68, 62, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(side > 0 ? w - 50 * u : 0, 0, 50 * u, h);
      }
      // Where each guard was sent.
      for (const g of c.guards) {
        if (Math.abs(g.target - g.x) < 0.01) continue;
        ctx.fillStyle = 'rgba(255, 236, 170, 0.9)';
        ctx.fillRect(at(g.target) - 1 * u, ground - 6 * u, 2 * u, 16 * u);
      }
      for (const r of c.raiders) {
        ctx.save();
        ctx.translate(at(r.x), ground + 8 * u);
        if (r.side < 0) ctx.scale(-1, 1);
        drawFoe(ctx, r.foe, 0, 0, (r.maxHp > 1 ? 1.5 : 1.2) * u);
        if (r.archer) {
          // A bow, held toward the cart.
          ctx.strokeStyle = '#6b4a2b';
          ctx.lineWidth = 2 * u;
          ctx.beginPath();
          ctx.arc(-8 * u, -16 * u, 9 * u, Math.PI * 0.6, Math.PI * 1.4);
          ctx.stroke();
          ctx.strokeStyle = '#e8e0cf';
          ctx.lineWidth = 0.8 * u;
          ctx.beginPath();
          ctx.moveTo(-8 * u + 9 * u * Math.cos(Math.PI * 0.6), -16 * u + 9 * u * Math.sin(Math.PI * 0.6));
          ctx.lineTo(-8 * u + 9 * u * Math.cos(Math.PI * 1.4), -16 * u + 9 * u * Math.sin(Math.PI * 1.4));
          ctx.stroke();
        }
        ctx.restore();
        if (r.archer && r.heldBy === null && r.side * r.x <= 0.56 && r.shotIn < 600) {
          // The arrow in flight, the last moment before it lands.
          const p = 1 - r.shotIn / 600;
          const ax = at(r.x * (1 - p));
          ctx.strokeStyle = '#2b2118';
          ctx.lineWidth = 1.5 * u;
          ctx.beginPath();
          ctx.moveTo(ax, ground - 10 * u - 18 * u * Math.sin(Math.PI * p));
          ctx.lineTo(ax + r.side * 9 * u, ground - 10 * u - 18 * u * Math.sin(Math.PI * p));
          ctx.stroke();
        }
        if (r.maxHp > 1) {
          ctx.fillStyle = '#f2b134';
          ctx.fillRect(at(r.x) - 10 * u, ground - 40 * u, 20 * u * (r.hp / r.maxHp), 3 * u);
        }
      }
      const holding = new Set(c.raiders.map((r) => r.heldBy));
      for (const g of c.guards) {
        const swing = holding.has(g.id) ? Math.abs(Math.sin(c.t / 90)) : 0;
        ctx.save();
        ctx.translate(at(g.x), ground + 10 * u);
        // A guard faces the way raiders come from on their side of the cart.
        if (g.x < 0) ctx.scale(-1, 1);
        ctx.rotate(0.12 * swing);
        drawHero(ctx, 0, 0, 1.15 * u, g.id === 0 ? this.look() : BARE);
        ctx.restore();
      }
      // The cart last, so a guard beside it never hides it.
      drawCart(ctx, w / 2, ground + 9 * u, u, c.crates);
    });
  }
}

function drawCart(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, crates: number): void {
  ctx.fillStyle = '#7a5232';
  ctx.fillRect(x - 20 * u, y - 20 * u, 40 * u, 12 * u);
  ctx.fillStyle = '#5b3c24';
  for (const dx of [-12, 12]) {
    ctx.beginPath();
    ctx.arc(x + dx * u, y - 6 * u, 6 * u, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#c99a5b';
  for (let i = 0; i < crates; i++) {
    const [cx, cy] = [x - 18 * u + (i % 3) * 12.5 * u, y - 29 * u - Math.floor(i / 3) * 9 * u];
    ctx.fillRect(cx, cy, 10.5 * u, 8.5 * u);
    ctx.strokeStyle = '#8a6334';
    ctx.lineWidth = 1 * u;
    ctx.strokeRect(cx, cy, 10.5 * u, 8.5 * u);
  }
}
