/** Opens the boss duel (spec §7.6) with the hero as they are now, and in a real one what they prepared on the road (§7.8). */

import { Injectable, inject } from '@angular/core';
import { ModalController } from '@ionic/angular/modal-controller';
import { ZONES, type MoveId, type Slot } from '@metrum/fit-for-the-realm-content';
import { basePower, heroPower, withPreparations, type MoveRanks, type Rank } from '@metrum/fit-for-the-realm-domain';
import { Store } from '../data/store';
import { lookOf } from '../hero/road';
import { DuelModal } from './duel-modal';

/** `real` opens the road; a `rematch` is a beaten boss again; `practice` is playtest mode's, any boss at its own power. */
export type DuelKind = 'real' | 'rematch' | 'practice';

const PRACTICE: Readonly<Record<DuelKind, string | null>> = {
  real: null,
  rematch: 'A rematch, for the fun of it: nothing is at stake.',
  practice: 'Playtest practice: nothing is saved, and every move is lent to you.',
};

/** Every move, those not learned yet at their first rank. */
const lentRanks = (ranks: MoveRanks): MoveRanks => Object.fromEntries(Object.entries(ranks).map(([id, r]) => [id, r || 1])) as Record<MoveId, Rank>;

@Injectable({ providedIn: 'root' })
export class Duels {
  private readonly modals = inject(ModalController);
  private readonly store = inject(Store);

  /** Resolves when the duel closes, with whether the road opened. */
  async fight(zone: number, kind: DuelKind): Promise<boolean> {
    const game = await this.store.ready();
    const [hero, tracks, gear, items, boons, village, road, moves] = await Promise.all([game.hero(), game.tracks(), game.gear(), game.items(), game.boons(), game.village(), game.road(), game.moves()]);
    if (!hero) return false;
    const own = heroPower(basePower(tracks.filter((t) => t.placedAt !== null)), gear, hero.conditioning);
    const power = kind === 'real' ? own : Math.max(own, ZONES[zone - 1].bossPower);
    const prepared = kind === 'real' ? road.preparations : [];
    const equipped = new Set<Slot>(items.filter((i) => i.equipped).map((i) => i.slot));
    const modal = await this.modals.create({
      component: DuelModal,
      componentProps: {
        zone,
        power,
        look: lookOf(items),
        slots: [...equipped],
        boons: withPreparations(boons, prepared),
        prepared,
        village,
        relic: hero.wornRelic,
        ranks: kind === 'practice' ? lentRanks(moves.ranks) : moves.ranks,
        chosen: moves.chosen,
        lent: kind === 'practice',
        practice: PRACTICE[kind],
      },
    });
    await modal.present();
    return (await modal.onDidDismiss()).role === 'won';
  }
}
