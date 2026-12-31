/**
 * Brewing at a landmark (spec §7.8). A recipe names a potion's colour as three
 * humours, Heat, Bloom and Murk, each 0–4. Each herb shifts them; reach the recipe in as few
 * herbs as the brewer would (par). Six herbs at most, then the brew is spoiled and no use. The
 * draught it makes gives a heart in the next duel, and one at par more. Pure rules.
 */

import type { StopGrade } from '@metrum/fit-for-the-realm-domain';

export type Humours = readonly [heat: number, bloom: number, murk: number];

export interface Herb {
  readonly id: string;
  readonly name: string;
  readonly shift: Humours;
}

export const HERBS: readonly Herb[] = [
  { id: 'ember', name: 'Emberroot', shift: [2, -1, 0] },
  { id: 'moss', name: 'Mossleaf', shift: [0, 2, -1] },
  { id: 'cap', name: 'Nightcap', shift: [-1, 0, 2] },
  { id: 'water', name: 'Clearwater', shift: [-1, -1, -1] },
];

export const HUMOUR_NAMES = ['Heat', 'Bloom', 'Murk'] as const;
export const MAX_HUMOUR = 4;
export const MAX_HERBS = 6;
/** The easiest recipe there is. */
export const MIN_PAR = 4;

export interface Brew {
  readonly target: Humours;
  readonly pot: Humours;
  readonly added: readonly string[];
  /** The fewest herbs that make the recipe. */
  readonly par: number;
}

const EMPTY: Humours = [0, 0, 0];
const key = (h: Humours) => h.join(',');

export function mix(pot: Humours, herb: Herb): Humours {
  return pot.map((v, i) => Math.max(0, Math.min(MAX_HUMOUR, v + herb.shift[i]))) as unknown as Humours;
}

/** The fewest herbs from an empty pot to `target`, by breadth-first search over the 125 pots. */
export function parOf(target: Humours): number {
  const seen = new Set([key(EMPTY)]);
  let frontier: Humours[] = [EMPTY];
  for (let steps = 0; frontier.length; steps++) {
    if (frontier.some((p) => key(p) === key(target))) return steps;
    const next: Humours[] = [];
    for (const p of frontier) {
      for (const herb of HERBS) {
        const m = mix(p, herb);
        if (!seen.has(key(m))) {
          seen.add(key(m));
          next.push(m);
        }
      }
    }
    frontier = next;
  }
  return Infinity;
}

/** A recipe four or five herbs away: a random brewing, kept only if it can't be made shorter. */
export function startBrew(rng: () => number = Math.random): Brew {
  for (;;) {
    let pot = EMPTY;
    const length = MIN_PAR + Math.floor(rng() * 2);
    for (let i = 0; i < length; i++) pot = mix(pot, HERBS[Math.floor(rng() * 3)]);
    const par = parOf(pot);
    if (par >= MIN_PAR) return { target: pot, pot: EMPTY, added: [], par };
  }
}

export const solved = (b: Brew): boolean => key(b.pot) === key(b.target);
export const brewOver = (b: Brew): boolean => solved(b) || b.added.length >= MAX_HERBS;

export function addHerb(b: Brew, id: string): Brew {
  const herb = HERBS.find((h) => h.id === id);
  if (!herb || brewOver(b)) return b;
  return { ...b, pot: mix(b.pot, herb), added: [...b.added, id] };
}

/** Empties the pot to start the same recipe again. */
export const pourOut = (b: Brew): Brew => ({ ...b, pot: EMPTY, added: [] });

export function brewGrade(b: Brew): 'perfect' | 'good' | 'spoiled' {
  if (!solved(b)) return 'spoiled';
  return b.added.length <= b.par ? 'perfect' : 'good';
}

export const stopGradeOf = (b: Brew): StopGrade => ({ perfect: 2, good: 1, spoiled: 0 } as const)[brewGrade(b)];

/** The potion's colour on screen. */
export const colourOf = (h: Humours): string => `rgb(${50 + 45 * h[0]}, ${50 + 45 * h[1]}, ${60 + 45 * h[2]})`;
