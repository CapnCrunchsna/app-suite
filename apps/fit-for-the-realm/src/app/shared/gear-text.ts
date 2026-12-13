/**
 * Gear copy and placeholder art shared by the reward screen's reveal card and the Hero tab's
 * equipment slots. The glyphs are emoji, Phase 2's placeholder-art rule (§12) applied to
 * items; Phase 5's polish can replace them.
 */

import type { Rarity, Slot } from '@metrum/fit-for-the-realm-content';

export const SLOT_GLYPHS: Readonly<Record<Slot, string>> = {
  boots: '🥾',
  weapon: '🗡️',
  armor: '🧥',
  trinket: '📿',
  shield: '🛡️',
};

export const RARITY_NAMES: Readonly<Record<Rarity, string>> = { common: 'Common', rare: 'Rare', epic: 'Epic' };

/** What each currency is for, said wherever it is earned or shown. */
export const TOKEN_USE = 'Earned by every task. Spend them on the Hero tab, under Equipment, to make your gear stronger.';
export const GOLD_USE = 'Found on the road and in week chests. It builds your hero’s village, starting with a Well for 50. Building opens in the next version.';

/** "6", or "6 + 2" with tempers. */
export function powerText(item: { readonly power: number; readonly tempers: number }): string {
  return item.tempers > 0 ? `${item.power} + ${item.tempers}` : String(item.power);
}
