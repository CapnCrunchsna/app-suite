/**
 * The duel moves (spec §7.6): what each does, how well the hero knows it, and the one taken into duels. While
 * there is a lesson to spend, a button on each to learn it or make it better. On the Hero tab, and wherever a
 * lesson is earned (`teaching`), where it goes once the lesson is spent.
 */

import { ChangeDetectionStrategy, Component, computed, inject, input, signal, type OnInit } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { DUEL_MOVES, type MoveId, type MoveRank } from '@metrum/fit-for-the-realm-content';
import type { Moves } from '@metrum/fit-for-the-realm-data';
import { TOP_RANK } from '@metrum/fit-for-the-realm-domain';
import { Store } from '../data/store';

@Component({
  selector: 'ffr-moves-list',
  imports: [IonButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (moves(); as m) {
      @if (m.lessons) {
        <p class="lesson"><strong>{{ m.lessons === 1 ? 'A lesson to spend.' : m.lessons + ' lessons to spend.' }}</strong> Pick a move. What you learn is yours for good.</p>
      }
      @if (learned(); as l) {
        <p class="learned" role="status">{{ l }}</p>
      }
      @if (!teaching() || m.lessons) {
        <ul>
          @for (r of rows(); track r.id) {
            <li>
              <span class="glyph" aria-hidden="true">{{ r.glyph }}</span>
              <div>
                <strong>{{ r.name }}</strong>
                <span class="rank" [attr.aria-label]="'Rank ' + r.rank + ' of ' + top">{{ '●'.repeat(r.rank) }}{{ '○'.repeat(top - r.rank) }}</span>
                @if (r.now) {
                  <small>{{ r.now }}</small>
                }
                @if (r.next && (m.lessons || !r.now)) {
                  <small class="next">{{ r.now ? 'Next: ' : 'Not learned yet. ' }}{{ r.next }}</small>
                }
                <span class="acts">
                  @if (m.lessons && r.next) {
                    <ion-button size="small" [disabled]="busy()" (click)="learn(r.id)">{{ r.rank ? 'Make it better' : 'Learn it' }}</ion-button>
                  }
                  @if (!teaching() && r.rank) {
                    @if (m.chosen === r.id) {
                      <span class="on">Taken into duels</span>
                    } @else {
                      <ion-button size="small" fill="outline" [disabled]="busy()" (click)="take(r.id)">Take this one</ion-button>
                    }
                  }
                </span>
              </div>
            </li>
          }
        </ul>
      }
    }
    @if (error(); as e) {
      <p class="error" role="alert">{{ e }}</p>
    }
  `,
  styles: `
    :host { display: block; text-align: left; }
    p { margin: 0 0 8px; }
    ul { list-style: none; margin: 0; padding: 0; }
    li { display: grid; grid-template-columns: 2em 1fr; gap: 8px; padding: 8px 0; border-top: 1px solid var(--ion-color-light); }
    .glyph { font-size: 1.4rem; text-align: center; }
    strong { color: var(--ion-text-color); }
    .rank { margin-left: 6px; color: #f2b134; letter-spacing: 2px; }
    small { display: block; color: var(--ion-color-medium); font-size: 0.88rem; }
    .acts { display: flex; align-items: center; gap: 6px; }
    .acts ion-button { text-transform: none; letter-spacing: 0; }
    .on { color: var(--ion-color-success); font-weight: 600; font-size: 0.85rem; margin-top: 4px; }
    .learned { font-weight: 600; color: var(--ion-color-success); }
    .error { color: var(--ion-color-danger); }
  `,
})
export class MovesList implements OnInit {
  private readonly store = inject(Store);

  /** Shown because a lesson was just earned. */
  readonly teaching = input(false);

  protected readonly top = TOP_RANK;
  protected readonly moves = signal<Moves | null>(null);
  protected readonly learned = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = computed(() => {
    const ranks = this.moves()?.ranks;
    return DUEL_MOVES.map((m) => {
      const rank = ranks?.[m.id] ?? 0;
      const does: readonly MoveRank[] = m.ranks;
      return { id: m.id, name: m.name, glyph: m.glyph, rank, now: does[rank - 1]?.does ?? null, next: does[rank]?.does ?? null };
    });
  });

  ngOnInit(): void {
    void this.refresh();
  }

  /** The Hero tab stays alive behind the others, so it asks again when it is shown. */
  refresh(): Promise<void> {
    return this.act(async () => {
      this.learned.set(null);
      this.moves.set(await (await this.store.ready()).moves());
    });
  }

  protected learn(id: MoveId): Promise<void> {
    return this.act(async () => {
      this.moves.set(await (await this.store.ready()).learnMove(id));
      const row = this.rows().find((r) => r.id === id);
      this.learned.set(row ? `${row.name}, rank ${row.rank}: ${row.now}` : null);
    });
  }

  protected take(id: MoveId): Promise<void> {
    return this.act(async () => {
      const game = await this.store.ready();
      await game.chooseMove(id);
      this.moves.set(await game.moves());
    });
  }

  private async act(f: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await f();
      this.error.set(null);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.busy.set(false);
    }
  }
}
