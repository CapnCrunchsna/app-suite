/** What the duel says (spec §7.6). Neutral throughout (§14.6): losing is falling back to camp. */

import type { BossIntent, Slot } from '@metrum/fit-for-the-realm-content';
import type { Round } from '@metrum/fit-for-the-realm-domain';

/** What each equipped slot gives in a duel. */
export const DUEL_PERKS: Readonly<Record<Slot, string>> = {
  boots: 'longer to answer each sign',
  weapon: 'a harder strike at an opening',
  armor: 'one more heart',
  trinket: 'the great blow starts part charged',
  shield: 'turns aside the first blow that lands',
};

export function roundText(r: Round): string {
  if (r.blocked) return 'It had you, but your shield turned it aside.';
  if (r.move === 'great') return 'Your great blow lands before it can move.';
  if (r.move === null) return r.intent === 'open' ? 'An opening, gone before you moved.' : 'Too slow. It caught you standing.';
  switch (r.intent) {
    case 'heavy':
      if (r.move === 'dodge') return 'A heavy blow, and you were not there. You land one back.';
      return r.move === 'guard' ? 'A heavy blow, straight through your guard.' : 'You trade hits, and the heavy blow is the worse half.';
    case 'quick':
      if (r.move === 'guard') return 'A quick one, caught on your guard. You answer it.';
      return r.move === 'dodge' ? 'A quick one: it follows your dodge.' : 'You trade quick hits.';
    case 'open':
      if (r.move === 'strike') return 'An opening, and you took it. A clean hit.';
      return r.move === 'guard' ? 'That was an opening. Nothing came.' : 'That was an opening. You rolled past it.';
  }
}

/** The one thing to change next time: the blow that cost the most hearts. */
export function coaching(lost: Readonly<Record<BossIntent, number>>): string {
  return lost.heavy >= lost.quick ? 'Its heavy blows cost you most. Dodge those.' : 'Its quick ones cost you most. Guard against those.';
}
