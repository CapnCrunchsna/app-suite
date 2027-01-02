/**
 * Gear (spec §8.2–8.3): item drops, auto-equip and tempering, with names from §3.4.
 * Randomness is an injected `rng(): number` in [0, 1); `seededRng` is the app's, seeded from
 * the session id so the same session always yields the same drop.
 */

import { ITEM_NAMES, RARITY_PREFIX, TRACKS, type Rarity, type Slot, type TrackId } from '@metrum/fit-for-the-realm-content';

export type Rng = () => number;

/** `chest`: from the week chests of before round 12, which could hold gear. */
export type DropSource = 'hard' | 'promotion' | 'chest' | 'quest';

/** A drop before it has an id: what `items` stores, less the bookkeeping. */
export interface NewItem {
  readonly slot: Slot;
  readonly name: string;
  readonly rarity: Rarity;
  readonly power: number;
  readonly source: DropSource;
}

export const RARITY_MULTIPLIER: Readonly<Record<Rarity, number>> = { common: 1.0, rare: 1.25, epic: 1.5 };

export const MAX_TEMPERS = 5;

/** §8.2: common if r < 0.70, rare if r < 0.95, else epic; a promotion drop is at least rare. */
export function rollRarity(r: number, atLeastRare = false): Rarity {
  const rarity: Rarity = r < 0.7 ? 'common' : r < 0.95 ? 'rare' : 'epic';
  return atLeastRare && rarity === 'common' ? 'rare' : rarity;
}

/** §3.4: the slot's name for level `L` (bands 1–3, 4–6, 7–9, 10+), with the rarity prefix. */
export function itemName(slot: Slot, level: number, rarity: Rarity): string {
  const band = Math.min(3, Math.max(0, Math.floor((level - 1) / 3)));
  return RARITY_PREFIX[rarity] + ITEM_NAMES[slot][band];
}

const scaled = (level: number, rarity: Rarity) => Math.round((2 + level) * RARITY_MULTIPLIER[rarity]);

/** §8.2 Hard drop: the session track's slot, at the level the session was done at. */
export function hardDrop(trackId: TrackId, levelAtSession: number, rng: Rng): NewItem {
  const slot = TRACKS[trackId].slot;
  const rarity = rollRarity(rng());
  return { slot, name: itemName(slot, levelAtSession, rarity), rarity, power: scaled(levelAtSession, rarity), source: 'hard' };
}

/**
 * §8.2 promotion drop, the guaranteed upgrade: at the new level, at least rare, and at least
 * one more than `equipped`, the slot's equipped `power + tempers` (0 when empty).
 */
export function promotionDrop(trackId: TrackId, newLevel: number, equipped: number, rng: Rng): NewItem {
  const slot = TRACKS[trackId].slot;
  const rarity = rollRarity(rng(), true);
  return {
    slot,
    name: itemName(slot, newLevel, rarity),
    rarity,
    power: Math.max(scaled(newLevel, rarity), equipped + 1),
    source: 'promotion',
  };
}

/** §7.8: what a quest that pays gear gives: for the slot of the track that finished it, at its level, at least rare. */
export function questDrop(trackId: TrackId, level: number, rng: Rng): NewItem {
  const slot = TRACKS[trackId].slot;
  const rarity = rollRarity(rng(), true);
  return { slot, name: itemName(slot, level, rarity), rarity, power: scaled(level, rarity), source: 'quest' };
}

/** An item's contribution to `G` (§7.1). */
export const effectivePower = (item: { readonly power: number; readonly tempers: number }): number => item.power + item.tempers;

/** §8.2 auto-equip: strictly stronger than the equipped item, or the slot is empty. */
export function autoEquips(newEffective: number, equippedEffective: number | null): boolean {
  return equippedEffective === null || newEffective > equippedEffective;
}

/** §8.3: `3 × (tempers + 1)` effort tokens, less the smithy's `off` but never under one, or null at the maximum. */
export function temperCost(tempers: number, off = 0): number | null {
  return tempers >= MAX_TEMPERS ? null : Math.max(1, 3 * (tempers + 1) - off);
}

/**
 * The app's `rng`: a 32-bit hash of the seed (FNV-1a) driving mulberry32. Deterministic, so
 * a session's id always gives the same rolls in the same order.
 */
export function seededRng(seed: string): Rng {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
