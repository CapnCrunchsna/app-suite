/**
 * Relics (spec §3.6): each boss leaves one, the first time it falls. The hero wears one at a time.
 */

import type { Boon } from './boons.js';

export interface Relic {
  /** The boss it came from, its `k`. */
  readonly zone: number;
  readonly name: string;
  /** Placeholder art (§12). */
  readonly glyph: string;
  readonly boon: Boon;
  /** What it does while worn, in a line. */
  readonly does: string;
}

const relic = (zone: number, name: string, glyph: string, boon: Boon, does: string): Relic => ({ zone, name, glyph, boon, does });

/** In boss order: `RELICS[k - 1]` is boss `k`'s. */
export const RELICS: readonly Relic[] = [
  relic(1, 'Boar’s Tusk', '🐗', { hearts: 1 }, 'One more heart in every duel.'),
  relic(2, 'Wolf Pelt', '🐺', { graceDays: 1 }, 'Conditioning starts to drain a day later.'),
  relic(3, 'Troll Knuckle', '🦴', { strike: 1 }, 'Strikes at an opening hit harder in every duel.'),
  relic(4, 'Hag’s Ladle', '🥄', { conditioningPct: 10 }, 'Every task gives 10% more conditioning.'),
  relic(5, 'Captain’s Purse', '👛', { sessionGold: 40 }, '40 gold for every task you log.'),
  relic(6, 'Hollow Helm', '🎖️', { wards: 1 }, 'Turns aside one blow that lands in every duel.'),
  relic(7, 'Giant’s Heartstone', '💎', { hearts: 2 }, 'Two more hearts in every duel.'),
  relic(8, 'Wyrm’s Tear', '💧', { answerMs: 600 }, 'Longer to answer each sign in every duel.'),
  relic(9, 'Witch’s Ember', '🔥', { focus: 1 }, 'The great blow starts part charged in every duel.'),
  relic(10, 'Dragon Scale', '🐉', { sessionTokens: 1 }, 'One more effort token for every task you log.'),
];
