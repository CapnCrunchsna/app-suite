/** Opens the boss duel (spec §7.6) with the hero as they are now. */

import { Injectable, inject } from '@angular/core';
import { ModalController } from '@ionic/angular/modal-controller';
import { ZONES, type Slot } from '@metrum/fit-for-the-realm-content';
import { basePower, heroPower } from '@metrum/fit-for-the-realm-domain';
import { Store } from '../data/store';
import { lookOf } from '../hero/road';
import { DuelModal } from './duel-modal';

/** `real` opens the road; a `rematch` is a beaten boss again; `practice` is playtest mode's, any boss at its own power. */
export type DuelKind = 'real' | 'rematch' | 'practice';

const PRACTICE: Readonly<Record<DuelKind, string | null>> = {
  real: null,
  rematch: 'A rematch, for the fun of it: nothing is at stake.',
  practice: 'Playtest practice: nothing is saved.',
};

@Injectable({ providedIn: 'root' })
export class Duels {
  private readonly modals = inject(ModalController);
  private readonly store = inject(Store);

  /** Resolves when the duel closes, with whether the road opened. */
  async fight(zone: number, kind: DuelKind): Promise<boolean> {
    const game = await this.store.ready();
    const [hero, tracks, gear, items, boons, village] = await Promise.all([game.hero(), game.tracks(), game.gear(), game.items(), game.boons(), game.village()]);
    if (!hero) return false;
    const own = heroPower(basePower(tracks.filter((t) => t.placedAt !== null).map((t) => t.level)), gear, hero.conditioning);
    const power = kind === 'real' ? own : Math.max(own, ZONES[zone - 1].bossPower);
    const equipped = new Set<Slot>(items.filter((i) => i.equipped).map((i) => i.slot));
    const modal = await this.modals.create({
      component: DuelModal,
      componentProps: { zone, power, look: lookOf(items), slots: [...equipped], boons, village, relic: hero.wornRelic, practice: PRACTICE[kind] },
    });
    await modal.present();
    return (await modal.onDidDismiss()).role === 'won';
  }
}
