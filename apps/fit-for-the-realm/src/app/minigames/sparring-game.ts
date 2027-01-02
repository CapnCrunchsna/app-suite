/** Sparring on screen, at a landmark or to practise: the trainer lights up a sequence, then the player taps it back. */

import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import type { StopGrade } from '@metrum/fit-for-the-realm-domain';
import { answer, DRILLS, FAIR_LENGTH, FINE_LENGTH, showMs, shown, sparGrade, startSpar, type Drill, type Spar } from './sparring';

const NAMES: Readonly<Record<Drill, string>> = { strike: 'Strike', guard: 'Guard', dodge: 'Dodge' };
const MARKS: Readonly<Record<Drill, string>> = { strike: '⚔', guard: '🛡', dodge: '↷' };

@Component({
  selector: 'ffr-sparring-game',
  imports: [IonButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = spar();
    <p class="hud" aria-live="polite">
      <span>{{ phase() === 'show' ? 'Watch the trainer' : phase() === 'answer' ? 'Your turn: ' + s.at + ' of ' + s.seq.length : done() ? 'Well fought' : 'Ready?' }}</span>
      <span>Best {{ s.best }}</span>
    </p>
    <div class="yard" aria-hidden="true">
      @for (d of drills; track d) {
        <div class="post" [class.lit]="lit() === d" [class.feint]="lit() === d && feinting()">{{ lit() === d && feinting() ? '✕' : marks[d] }}</div>
      }
    </div>
    @if (done()) {
      <section class="end" role="status">
        <h2>{{ s.best }} in a row</h2>
        @if (practice()) {
          <p>At a landmark, {{ fair }} or more would start your duel move 1 step charged. {{ fine }} or more is 2 steps, and a lesson.</p>
          <ion-button expand="block" (click)="start()">Again</ion-button>
        }
      </section>
    } @else if (phase() === 'idle') {
      <ion-button expand="block" (click)="start()">Start</ion-button>
    } @else {
      <div class="answers">
        @for (d of drills; track d) {
          <ion-button [disabled]="phase() !== 'answer'" (click)="tap(d)">{{ names[d] }}</ion-button>
        }
      </div>
    }
  `,
  styles: `
    :host { display: block; }
    .hud { display: flex; justify-content: space-between; font-weight: 700; margin: 0 0 8px; }
    .yard { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; padding: 16px; border-radius: 12px; background: #6d8c4e; }
    .post { display: grid; place-items: center; height: 72px; font-size: 2rem; border-radius: 10px; background: #8a6a44; color: #f4ead6; transition: transform 0.08s, background 0.08s; }
    .post.lit { background: #f2b134; color: #2b2118; transform: scale(1.08); }
    .post.feint { background: #b3392f; color: #fff; transform: none; }
    .answers { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 10px; }
    .end { text-align: center; }
    .end h2 { margin: 12px 0 4px; color: #f2b134; }
  `,
})
export class SparringGame {
  /** To practise: it goes on until a slip, can be played again, and nothing comes of it. */
  readonly practice = input(true);
  /** A slip, or a fine showing, which is as good as it gets at a landmark. */
  readonly finished = output<StopGrade>();

  protected readonly drills = DRILLS;
  protected readonly names = NAMES;
  protected readonly marks = MARKS;
  protected readonly fine = FINE_LENGTH;
  protected readonly fair = FAIR_LENGTH;
  protected readonly done = () => this.spar().over || (!this.practice() && this.spar().best >= FINE_LENGTH);
  protected readonly spar = signal<Spar>(startSpar());
  protected readonly phase = signal<'idle' | 'show' | 'answer'>('idle');
  /** The post lit up: the trainer's drill being shown, or the player's tap. */
  protected readonly lit = signal<Drill | null>(null);
  /** The lit drill is a feint: leave it out. */
  protected readonly feinting = signal(false);
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clear());
  }

  protected start(): void {
    this.spar.set(startSpar());
    this.show();
  }

  protected tap(d: Drill): void {
    if (this.phase() !== 'answer') return;
    const before = this.spar();
    const after = answer(before, d);
    this.spar.set(after);
    this.flash(d, 180);
    if (this.done()) {
      this.phase.set('idle');
      if (!this.practice()) this.finished.emit(sparGrade(after));
    }
    else if (after.seq.length > before.seq.length) {
      // The trainer's turn from this moment, or a quick extra tap would answer a sequence not yet shown.
      this.phase.set('show');
      this.later(() => this.show(), 500);
    }
  }

  /** Lights the sequence one drill at a time, then hands over to the player. */
  private show(): void {
    this.clear();
    this.phase.set('show');
    const s = this.spar();
    const ms = showMs(s);
    const all = shown(s);
    all.forEach((d, i) => this.later(() => this.flash(d.drill, ms * 0.7, d.feint), 400 + i * ms));
    this.later(() => this.phase.set('answer'), 400 + all.length * ms);
  }

  private flash(d: Drill, ms: number, feint = false): void {
    this.feinting.set(feint);
    this.lit.set(d);
    this.later(() => this.lit.set(null), ms);
  }

  private later(f: () => void, ms: number): void {
    this.timers.push(setTimeout(f, ms));
  }

  private clear(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }
}
