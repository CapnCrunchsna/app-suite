/** Brewing on screen, at a landmark or to practise: the recipe's colour, the pot's, and a herb to add with each tap. */

import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import type { StopGrade } from '@metrum/fit-for-the-realm-domain';
import { addHerb, brewGrade, brewOver, colourOf, HERBS, HUMOUR_NAMES, MAX_HERBS, MAX_HUMOUR, pourOut, solved, startBrew, stopGradeOf, type Brew, type Humours } from './brewing';

@Component({
  selector: 'ffr-brewing-game',
  imports: [IonButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let b = brew();
    <div class="pots">
      @for (p of [{ label: 'The recipe', h: b.target }, { label: 'Your pot', h: b.pot }]; track p.label) {
        <figure>
          <div class="swatch" [style.background]="colour(p.h)"></div>
          <figcaption>
            <strong>{{ p.label }}</strong>
            @for (name of humours; track name; let i = $index) {
              <span class="row">{{ name }} <span class="pips" [attr.aria-label]="name + ' ' + p.h[i]">{{ pips(p.h[i]) }}</span></span>
            }
          </figcaption>
        </figure>
      }
    </div>
    <p class="hud" aria-live="polite">Herbs {{ b.added.length }} of {{ maxHerbs }} · the brewer would use {{ b.par }}</p>
    @if (over()) {
      <section class="end" role="status">
        <h2>{{ verdict() }}</h2>
        @if (practice()) {
          <p>At a landmark, any draught is a heart in the next duel, and a perfect one gives longer to answer too.</p>
          <div class="row-buttons">
            @if (!solvedNow()) {
              <ion-button fill="outline" (click)="again()">Pour out</ion-button>
            }
            <ion-button (click)="fresh()">New recipe</ion-button>
          </div>
        }
      </section>
    } @else {
      <div class="herbs">
        @for (h of herbs; track h.id) {
          <button type="button" (click)="add(h.id)">
            <strong>{{ h.name }}</strong>
            <span>{{ shiftText(h.shift) }}</span>
          </button>
        }
      </div>
      @if (practice()) {
        <ion-button fill="clear" size="small" (click)="again()">Pour out and start again</ion-button>
      }
    }
  `,
  styles: `
    :host { display: block; }
    .pots { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    figure { margin: 0; }
    .swatch { height: 70px; border-radius: 12px 12px 40px 40px; border: 3px solid #3b2e24; }
    figcaption { display: grid; gap: 2px; margin-top: 6px; font-size: 0.85rem; }
    .row { display: flex; justify-content: space-between; }
    .pips { letter-spacing: 2px; color: #f2b134; }
    .hud { font-weight: 700; margin: 10px 0 8px; }
    .herbs { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .herbs button { font: inherit; display: grid; gap: 2px; padding: 10px; border-radius: 10px; border: 1px solid var(--ion-color-medium); background: var(--ion-color-light); color: var(--ion-text-color); text-align: left; }
    .herbs span { font-size: 0.8rem; color: var(--ion-color-medium); }
    .end { text-align: center; }
    .end h2 { margin: 12px 0 4px; color: #f2b134; }
    .row-buttons { display: flex; justify-content: center; gap: 8px; }
  `,
})
export class BrewingGame {
  /** To practise: the pot can be poured out, and nothing comes of it. */
  readonly practice = input(true);
  /** The recipe is matched, or the herbs are spent. */
  readonly finished = output<StopGrade>();

  protected readonly herbs = HERBS;
  protected readonly humours = HUMOUR_NAMES;
  protected readonly maxHerbs = MAX_HERBS;
  protected readonly brew = signal<Brew>(startBrew());
  protected readonly over = computed(() => brewOver(this.brew()));
  protected readonly solvedNow = computed(() => solved(this.brew()));
  protected readonly verdict = computed(() => ({ perfect: 'A perfect brew', good: 'A good brew', spoiled: 'Off the recipe, but drinkable' })[brewGrade(this.brew())]);

  protected colour(h: Humours): string {
    return colourOf(h);
  }

  protected pips(n: number): string {
    return '●'.repeat(n) + '○'.repeat(MAX_HUMOUR - n);
  }

  protected shiftText(shift: Humours): string {
    return shift
      .map((v, i) => (v ? `${v > 0 ? '+' : '−'}${Math.abs(v)} ${HUMOUR_NAMES[i]}` : ''))
      .filter(Boolean)
      .join(', ');
  }

  protected add(id: string): void {
    if (this.over()) return;
    this.brew.update((b) => addHerb(b, id));
    if (this.over()) this.finished.emit(stopGradeOf(this.brew()));
  }

  protected again(): void {
    this.brew.update(pourOut);
  }

  protected fresh(): void {
    this.brew.set(startBrew());
  }
}
