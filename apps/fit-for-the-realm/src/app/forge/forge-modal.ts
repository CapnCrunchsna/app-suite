/**
 * A session at the forge (spec §8.5): pick one of the hero's worn items, work it, and take what
 * comes: a Masterwork tempers it for free, anything less pays effort tokens. It is saved the moment
 * the fifth strike lands, which uses the week's fire.
 */

import { ChangeDetectionStrategy, Component, inject, input, signal, type InputSignal } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { IonContent } from '@ionic/angular/ion-content';
import { ModalController } from '@ionic/angular/modal-controller';
import type { Slot } from '@metrum/fit-for-the-realm-content';
import type { Forged, Item } from '@metrum/fit-for-the-realm-data';
import { effectivePower, type Finish } from '@metrum/fit-for-the-realm-domain';
import { Store } from '../data/store';
import { today } from '../platform/playtest';
import { powerText, SLOT_GLYPHS } from '../shared/gear-text';
import { ForgeGame } from './forge-game';

@Component({
  selector: 'ffr-forge-modal',
  imports: [IonContent, IonButton, ForgeGame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ion-content class="ion-padding">
      <h1>The forge is lit</h1>
      @if (item(); as i) {
        <p class="how">
          <span aria-hidden="true">{{ glyphs[i.slot] }}</span> Working on your <strong>{{ i.name }}</strong>. A glow sweeps along the hot metal: <strong>strike</strong> while it
          is over the heart, the brightest part. The heart moves and narrows each time, and some heats surge.
        </p>
        <ffr-forge-game (finished)="save($event)" />
        @if (error(); as e) {
          <p class="error" role="alert">That was not saved: {{ e }}</p>
          <ion-button expand="block" (click)="retry()">Save again</ion-button>
        }
        @if (made(); as m) {
          <section class="made" role="status">
            @if (m.finish === 'masterwork') {
              <p><strong>{{ m.item.name }}</strong> is tempered for free: power {{ power(m.item) - 1 }} → <strong>{{ power(m.item) }}</strong>.</p>
            } @else {
              <p>The metal you saved is worth <strong>{{ m.tokens }} effort {{ m.tokens === 1 ? 'token' : 'tokens' }}</strong>.</p>
            }
            <ion-button expand="block" (click)="close()">Onward</ion-button>
          </section>
        }
      } @else {
        <p class="how">You reached your goal this week, so the smith has the fire going. Pick one piece to work. A <strong>Masterwork</strong> makes it stronger for free, and anything less still pays a few effort tokens.</p>
        <ul>
          @for (i of items(); track i.id) {
            <li>
              <button type="button" [disabled]="i.tempers >= 5" (click)="item.set(i)">
                <span class="glyph" aria-hidden="true">{{ glyphs[i.slot] }}</span>
                <span class="what"><strong>{{ i.name }}</strong><small>Power {{ powerText(i) }}{{ i.tempers >= 5 ? ' · fully tempered' : '' }}</small></span>
              </button>
            </li>
          }
        </ul>
        <ion-button expand="block" fill="clear" (click)="close()">Not now</ion-button>
      }
    </ion-content>
  `,
  styles: `
    h1 { margin: 12px 0; font-size: 1.5rem; text-align: center; }
    .how { margin: 0 0 12px; }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
    li button { font: inherit; width: 100%; display: flex; align-items: center; gap: 12px; text-align: left; padding: 10px 12px; border-radius: 12px; border: 2px solid var(--ion-color-primary); background: transparent; color: var(--ion-text-color); }
    li button:disabled { opacity: 0.5; border-color: var(--ion-color-medium); }
    .glyph { font-size: 1.6rem; }
    .what { display: flex; flex-direction: column; }
    small { color: var(--ion-color-medium); }
    .made { text-align: center; }
    .error { color: var(--ion-color-danger); }
  `,
})
export class ForgeModal {
  private readonly modals = inject(ModalController);
  private readonly store = inject(Store);

  /** The hero's worn items. */
  readonly items: InputSignal<readonly Item[]> = input.required<readonly Item[]>();

  protected readonly item = signal<Item | null>(null);
  protected readonly made = signal<Forged | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly glyphs: Readonly<Record<Slot, string>> = SLOT_GLYPHS;
  protected readonly powerText = powerText;
  protected readonly power = effectivePower;
  private finish: Finish | null = null;

  protected async save(finish: Finish): Promise<void> {
    const item = this.item();
    if (!item || this.made()) return;
    this.finish = finish;
    try {
      this.made.set(await (await this.store.ready()).useForge(item.id, finish, today()));
      this.error.set(null);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  protected retry(): void {
    if (this.finish) void this.save(this.finish);
  }

  protected close(): void {
    void this.modals.dismiss();
  }
}
