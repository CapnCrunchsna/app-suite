/**
 * The village (spec §3.5): six buildings, each raised through three levels with gold. A level's
 * boon replaces the one below it.
 */

import type { Boon } from './boons.js';

export type BuildingId = 'well' | 'bakery' | 'smithy' | 'chapel' | 'tavern' | 'watchtower';

export interface BuildingLevel {
  /** Gold to reach this level from the one below. */
  readonly cost: number;
  readonly boon: Boon;
  /** What the level does, in a line. */
  readonly does: string;
}

export interface Building {
  readonly id: BuildingId;
  readonly name: string;
  readonly levels: readonly [BuildingLevel, BuildingLevel, BuildingLevel];
  /** The two-sentence story card it adds. */
  readonly story: string;
}

export const MAX_BUILDING_LEVEL = 3;

const levels = (costs: readonly [number, number, number], at: (level: number) => Omit<BuildingLevel, 'cost'>): Building['levels'] => [
  { cost: costs[0], ...at(1) },
  { cost: costs[1], ...at(2) },
  { cost: costs[2], ...at(3) },
];

const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

/** §3.5, cheapest first. */
export const BUILDINGS: readonly Building[] = [
  {
    id: 'well',
    name: 'Well',
    levels: levels([50, 200, 750], (n) => ({ boon: { graceDays: n }, does: `Conditioning starts to drain ${count(n, 'day')} later.` })),
    story: 'The first thing a village needs is water close at hand. Folk come to draw it in the morning and stay to talk about your hero.',
  },
  {
    id: 'bakery',
    name: 'Bakery',
    levels: levels([120, 480, 1800], (n) => ({ boon: { conditioningPct: 10 * n }, does: `Every task gives ${10 * n}% more conditioning.` })),
    story: 'Bread goes in before dawn and comes out as the road grows light. The baker keeps a loaf aside for whoever comes home from the road.',
  },
  {
    id: 'smithy',
    name: 'Smithy',
    levels: levels([250, 1000, 3750], (n) => ({
      boon: { temperOff: n },
      does: `Tempering costs ${count(n, 'token')} less, and the forge is lit once in every week you reach your goal.`,
    })),
    story: 'A forge for mending what the road breaks. The smith asks after every dent in your gear and wants the story behind each one.',
  },
  {
    id: 'chapel',
    name: 'Chapel',
    levels: levels([400, 1600, 6000], (n) => ({ boon: { hearts: n }, does: `${count(n, 'more heart')} in every duel.` })),
    story: 'A quiet room, and a bell that rings at dusk. Travellers light one candle for the road ahead and one for the road behind.',
  },
  {
    id: 'tavern',
    name: 'Tavern',
    levels: levels([600, 2400, 9000], (n) => ({ boon: { questTokens: n }, does: `Every quest you finish pays ${count(n, 'more effort token')}.` })),
    story: 'A long table, a low fire, and a song about your hero. It grows a verse with every boss, and travellers carry it up the road ahead of you.',
  },
  {
    id: 'watchtower',
    name: 'Watchtower',
    levels: [
      { cost: 900, boon: { sight: 1 }, does: 'Sees which stats the next three bosses will demand.' },
      { cost: 3600, boon: { sight: 2 }, does: 'Also learns the next boss’s signs before you meet it, or how it fights if it gives none.' },
      { cost: 13500, boon: { sight: 3, feintsOffPct: 50 }, does: 'Also learns the signs it shows once hurt, and it feints half as often.' },
    ],
    story: 'From the top you can see the whole road, from Hearthfield to the smoke over the far hills. A lamp burns there every night so your hero can find the way home.',
  },
];
