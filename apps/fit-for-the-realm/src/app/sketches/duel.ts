/**
 * Sketch A, the duel: fight the next boss by hand. Each round the boss shows a tell, and the
 * player answers with Strike, Guard or Dodge; the tells differ per boss and are learned by
 * playing. A playtest sketch (DECISIONS.md): pure rules, nothing saved, not in the spec.
 */

import { ZONES } from '@metrum/fit-for-the-realm-content';

export type Move = 'strike' | 'guard' | 'dodge';
/** What the boss is about to do: a blow to dodge, a jab to block, or an opening to hit. */
export type Intent = 'heavy' | 'quick' | 'open';

export interface Duel {
  readonly zone: number;
  readonly hearts: number;
  readonly maxHearts: number;
  readonly boss: number;
  readonly intent: Intent;
  /** What the last round did, or the opening line. */
  readonly said: string;
  readonly over: 'won' | 'lost' | null;
}

export const BOSS_HEARTS = 8;
/** One heart per active day this week, on top of one. */
export const duelHearts = (activeDays: number): number => 1 + Math.min(5, activeDays);

/** Per boss: the tell for a heavy blow, a quick one, and an opening. */
export const TELLS: readonly Readonly<Record<Intent, string>>[] = [
  { heavy: 'It backs up and lowers its head.', quick: 'It tosses its tusks from side to side.', open: 'It snuffles at the spilled barley.' },
  { heavy: 'It crouches low, ears flat.', quick: 'It circles in, snapping.', open: 'It stops to howl.' },
  { heavy: 'It drags the club up over its shoulder.', quick: 'It jabs with its free hand.', open: 'It scratches its belly, puzzled.' },
  { heavy: 'The marsh goes quiet and her staff glows.', quick: 'Her nails flick out of her sleeves.', open: 'She stirs her brew, muttering.' },
  { heavy: 'He takes the sabre in both hands.', quick: 'He winks and shifts his feet.', open: 'He glances at your purse.' },
  { heavy: 'The blue light in the helm narrows.', quick: 'The gauntlet twitches.', open: 'He salutes, as he once did.' },
  { heavy: 'Both fists rise against the sky.', quick: 'Pebbles skip off its knuckles.', open: 'It settles with a long grinding sigh.' },
  { heavy: 'Its throat turns white with frost.', quick: 'A coil slides behind you.', open: 'It sheds a sheet of old ice.' },
  { heavy: 'Every ember in the air stops moving.', quick: 'Sparks run along her fingers.', open: 'Ash gets in her eyes.' },
  { heavy: 'It breathes in, and the cave wind turns.', quick: 'The tail scrapes over the gold.', open: 'It counts its hoard from the corner of one eye.' },
];

const INTENTS: readonly Intent[] = ['heavy', 'quick', 'open'];
const pick = (rng: () => number): Intent => INTENTS[Math.min(2, Math.floor(rng() * 3))];

/** [damage to the boss, hearts lost, what happened]. */
const OUTCOMES: Readonly<Record<Intent, Readonly<Record<Move, readonly [number, number, string]>>>> = {
  heavy: {
    dodge: [1, 0, 'A heavy blow, and you were not there. You land one back.'],
    guard: [0, 1, 'A heavy blow: too much to block.'],
    strike: [1, 2, 'You trade hits, and the heavy blow is the worse half.'],
  },
  quick: {
    guard: [1, 0, 'A quick one, caught on your guard. You answer it.'],
    dodge: [0, 1, 'A quick one: it follows your dodge.'],
    strike: [1, 1, 'You trade quick hits.'],
  },
  open: {
    strike: [2, 0, 'An opening, and you took it. A clean hit.'],
    guard: [0, 0, 'It was an opening. Nothing came.'],
    dodge: [0, 0, 'It was an opening. You rolled past it.'],
  },
};

export function startDuel(zone: number, activeDays: number, rng: () => number): Duel {
  const hearts = duelHearts(activeDays);
  return { zone, hearts, maxHearts: hearts, boss: BOSS_HEARTS, intent: pick(rng), said: `${ZONES[zone - 1].boss} turns to face you.`, over: null };
}

export function playRound(d: Duel, move: Move, rng: () => number): Duel {
  if (d.over) return d;
  const [hit, hurt, said] = OUTCOMES[d.intent][move];
  const boss = Math.max(0, d.boss - hit);
  const hearts = Math.max(0, d.hearts - hurt);
  // A last exchange that fells both goes to the hero.
  return { ...d, boss, hearts, said, intent: pick(rng), over: boss === 0 ? 'won' : hearts === 0 ? 'lost' : null };
}
