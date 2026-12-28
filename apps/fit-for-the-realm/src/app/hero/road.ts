/**
 * What the hero screens say about the road: the next boss to strive for, and one scene per
 * zone with the hero in the gear they had when its boss fell. Read from the hero and the
 * journal; nothing here is stored.
 */

import { ZONES, type Slot } from '@metrum/fit-for-the-realm-content';
import type { Demand, Hero, Item, JournalEntry } from '@metrum/fit-for-the-realm-data';
import { canFace, travelSpeed } from '@metrum/fit-for-the-realm-domain';
import { BARE, bandOf, type Look } from './scene';

export interface NextGoal {
  readonly boss: string;
  /** The boss's floor (§3.3: the tenth of its zone). */
  readonly floor: number;
  readonly power: number;
  readonly bossPower: number;
  /** 0–100. */
  readonly pct: number;
  readonly note: string;
  /** The hero is camped before the boss with the power to face it and its demands met: it waits for the player (§7.6). */
  readonly ready: boolean;
  /** What the boss demands besides power (§7.7), met or not. */
  readonly needs: readonly Demand[];
}

/** The next unbeaten boss, or null once the Dragon has fallen. */
export function nextGoal(hero: Hero, power: number, walkLevel: number, demands: readonly Demand[] = []): NextGoal | null {
  const zone = ZONES[hero.bossesCleared];
  if (!zone) return null;
  const strong = canFace(zone.k, power);
  const unmet = demands.filter((d) => !d.met).map((d) => d.stat);
  const wants = unmet.length ? ` It demands more ${unmet.join(' and ')}.` : '';
  return {
    boss: zone.boss,
    floor: zone.k * 10,
    power,
    bossPower: zone.bossPower,
    pct: Math.min(100, (100 * power) / zone.bossPower),
    note: goalNote(),
    ready: strong && !unmet.length && hero.bossBlockedK === zone.k,
    needs: demands,
  };

  function goalNote(): string {
    if (hero.bossBlockedK === zone.k) {
      if (!strong) return `Camped at the gate, ${zone.bossPower - power} power short.${wants}`;
      return unmet.length ? `Camped at the gate.${wants}` : 'You are strong enough. It waits for you.';
    }
    const ready = (strong ? 'Strong enough to face it.' : `${zone.bossPower - power} more power to face it.`) + wants;
    if (hero.zone !== zone.k) return ready;
    const days = Math.ceil((zone.length - hero.position) / travelSpeed(walkLevel, false) / 24);
    if (!days) return `Gets there within the hour. ${ready}`;
    return `Gets there in about ${days} ${days === 1 ? 'day' : 'days'}. ${ready}`;
  }
}

/** The equipped items as worn gear. */
export function lookOf(items: readonly Item[]): Look {
  const look: Record<Slot, number | null> = { ...BARE };
  for (const i of items) if (i.equipped) look[i.slot] = bandOf(i.slot, i.name);
  return look;
}

/**
 * The gear worn at `at`, from the journal's `item` entries (oldest first): the newest find
 * per slot that was equipped on the spot. The journal keeps these even after the player lets
 * the item go; a swap made by hand isn't in it.
 */
export function lookAt(found: readonly JournalEntry[], at: string): Look {
  const look: Record<Slot, number | null> = { ...BARE };
  for (const e of found) {
    if (e.at > at || !e.payload['equipped']) continue;
    const slot = e.payload['slot'] as Slot;
    look[slot] = bandOf(slot, String(e.payload['name']));
  }
  return look;
}

/** When each beaten boss fell, by zone `k`. */
export function fellOn(cleared: readonly JournalEntry[]): ReadonlyMap<number, string> {
  return new Map(cleared.map((e) => [Number(e.payload['zone']), e.at]));
}
