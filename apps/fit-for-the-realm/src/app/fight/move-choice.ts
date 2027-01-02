/** The moves the hero knows, before a duel, and the one to take into it (spec §7.6). */

import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { DUEL_MOVES, SIGHT, type MoveId } from '@metrum/fit-for-the-realm-content';
import type { MoveRanks } from '@metrum/fit-for-the-realm-domain';

/** A move as the hero knows it. */
export function moveAt(ranks: MoveRanks, id: MoveId) {
  const m = DUEL_MOVES.find((x) => x.id === id) ?? DUEL_MOVES[0];
  return { id: m.id, name: m.name, glyph: m.glyph, does: m.ranks[Math.max(1, ranks[m.id]) - 1].does };
}

@Component({
  selector: 'ffr-move-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="radiogroup" aria-label="The move to take">
      @for (m of options(); track m.id) {
        <button type="button" role="radio" [attr.aria-checked]="picked() === m.id" [class.on]="picked() === m.id" (click)="picked.set(m.id)">
          <span class="glyph" aria-hidden="true">{{ m.glyph }}</span>
          <span><strong>{{ m.name }}</strong><small>{{ m.does }}</small></span>
        </button>
      }
    </div>
    @if (picked() === 'eye') {
      <p>{{ sight }}</p>
    }
  `,
  styles: `
    :host { display: block; }
    div { display: grid; gap: 8px; margin-bottom: 8px; }
    button { font: inherit; display: grid; grid-template-columns: 2em 1fr; align-items: center; gap: 8px; text-align: left; padding: 8px 10px; border-radius: 12px; border: 2px solid var(--ion-color-light); background: transparent; color: var(--ion-text-color); }
    button.on { border-color: #f2b134; }
    .glyph { font-size: 1.4rem; text-align: center; }
    small { display: block; color: var(--ion-color-medium); font-size: 0.85rem; }
    p { color: var(--ion-color-medium); margin: 0 0 8px; font-size: 0.9rem; }
  `,
})
export class MoveChoice {
  readonly ranks = input.required<MoveRanks>();
  readonly picked = model.required<MoveId>();

  protected readonly sight = SIGHT;
  protected readonly options = computed(() => DUEL_MOVES.filter((m) => this.ranks()[m.id]).map((m) => moveAt(this.ranks(), m.id)));
}
