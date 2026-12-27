/**
 * Gear copy and placeholder art shared by the reward screen's reveal card and the Hero tab's
 * equipment slots. The glyphs are emoji, Phase 2's placeholder-art rule (§12) applied to
 * items; Phase 6's polish can replace them.
 */

import type { Rarity, Slot } from '@metrum/fit-for-the-realm-content';
import type { Finish } from '@metrum/fit-for-the-realm-domain';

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
export const GOLD_USE = 'Found on the road and in week chests. Raise your village with it, and each building helps your hero: see the Village side of the Hero tab.';

export const FINISH_NAMES: Readonly<Record<Finish, string>> = { masterwork: 'Masterwork', fine: 'Fine', plain: 'Plain', rough: 'Rough' };

/** "6", or "6 + 2" with tempers. */
export function powerText(item: { readonly power: number; readonly tempers: number }): string {
  return item.tempers > 0 ? `${item.power} + ${item.tempers}` : String(item.power);
}
