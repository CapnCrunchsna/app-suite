/**
 * The boss duel (spec §7.6). Each round the boss shows a tell for what it is about to do, and
 * the player answers it. Pure: randomness is injected, and time is the caller's (`answerMs`
 * says how long a round allows; running out is the `null` move).
 *
 * Exercise decides how hard it is: power opens the duel at all (§7.5), power to spare adds
 * hearts, and each equipped slot gives its perk. Winning opens the road and nothing else.
 */

import { ZONES, type BossIntent, type Slot } from '@metrum/fit-for-the-realm-content';

/** `great` is the great blow, charged by right answers. */
export type Move = 'strike' | 'guard' | 'dodge' | 'great';

export interface DuelKit {
  readonly power: number;
  /** The slots holding an equipped item. */
  readonly slots: readonly Slot[];
}

export interface Round {
  readonly intent: BossIntent;
  /** Null: the time ran out. */
  readonly move: Move | null;
  readonly right: boolean;
  /** Damage to the boss. */
  readonly hit: number;
  /** Hearts lost. */
  readonly hurt: number;
  /** The shield turned this round's blow aside. */
  readonly blocked: boolean;
}

export interface Duel {
  readonly zone: number;
  readonly hearts: number;
  readonly maxHearts: number;
  readonly boss: number;
  readonly maxBoss: number;
  /** 0 to `FOCUS_FULL`. */
  readonly focus: number;
  /** The shield's one turned-aside blow is still to come. */
  readonly shield: boolean;
  readonly slots: readonly Slot[];
  readonly intent: BossIntent;
  /** The newest intents before this one, newest first, at most 3. */
  readonly recent: readonly BossIntent[];
  readonly last: Round | null;
  readonly over: 'won' | 'lost' | null;
}

export const FOCUS_FULL = 3;
const GREAT_DAMAGE = 4;
const BASE_HEARTS = 4;
/** Hearts from power to spare: one per full 10% above the boss's, at most this many. */
const SPARE_HEARTS = 3;
const INTENTS: readonly BossIntent[] = ['heavy', 'quick', 'open'];

/** Whether the hero can face boss `zone` now: power ≥ B (§7.5). */
export const canFace = (zone: number, power: number): boolean => power >= ZONES[zone - 1].bossPower;

export const duelHearts = (zone: number, kit: DuelKit): number => {
  const b = ZONES[zone - 1].bossPower;
  const spare = Math.max(0, Math.min(SPARE_HEARTS, Math.floor((10 * (kit.power - b)) / b)));
  return BASE_HEARTS + spare + (kit.slots.includes('armor') ? 1 : 0);
};

/** 14 for the first boss, 32 for the Dragon. */
export const bossHealth = (zone: number): number => 12 + 2 * zone;

/** From half health down, the boss uses its second set of tells. */
export const isRaging = (d: Duel): boolean => d.boss * 2 <= d.maxBoss;

/** How long the player has to answer this round. */
export function answerMs(d: Duel): number {
  const base = 6000 - 250 * (d.zone - 1);
  return Math.round(isRaging(d) ? base * 0.85 : base) + (d.slots.includes('boots') ? 1000 : 0);
}

/** Never the same thing three times running, and never more than three rounds without an opening. */
function nextIntent(recent: readonly BossIntent[], rng: () => number): BossIntent {
  if (recent.length >= 3 && !recent.slice(0, 3).includes('open')) return 'open';
  const barred = recent.length >= 2 && recent[0] === recent[1] ? recent[0] : null;
  const from = INTENTS.filter((i) => i !== barred);
  return from[Math.min(from.length - 1, Math.floor(rng() * from.length))];
}

export function startDuel(zone: number, kit: DuelKit, rng: () => number): Duel {
  const hearts = duelHearts(zone, kit);
  const health = bossHealth(zone);
  return {
    zone,
    hearts,
    maxHearts: hearts,
    boss: health,
    maxBoss: health,
    focus: kit.slots.includes('trinket') ? 1 : 0,
    shield: kit.slots.includes('shield'),
    slots: kit.slots,
    intent: nextIntent([], rng),
    recent: [],
    last: null,
    over: null,
  };
}

/** [damage to the boss, hearts lost] by intent and answer; `null` is no answer. */
const OUTCOMES: Readonly<Record<BossIntent, Readonly<Record<'strike' | 'guard' | 'dodge' | 'none', readonly [number, number]>>>> = {
  heavy: { dodge: [1, 0], guard: [0, 1], strike: [1, 2], none: [0, 1] },
  quick: { guard: [1, 0], dodge: [0, 1], strike: [1, 1], none: [0, 1] },
  open: { strike: [2, 0], guard: [0, 0], dodge: [0, 0], none: [0, 0] },
};

const RIGHT: Readonly<Record<BossIntent, Move>> = { heavy: 'dodge', quick: 'guard', open: 'strike' };

/** Plays one round. A great blow without full focus, or any move after the end, changes nothing. */
export function playRound(d: Duel, move: Move | null, rng: () => number): Duel {
  if (d.over || (move === 'great' && d.focus < FOCUS_FULL)) return d;
  const right = move === 'great' || move === RIGHT[d.intent];
  const [base, blow] = move === 'great' ? ([GREAT_DAMAGE, 0] as const) : OUTCOMES[d.intent][move ?? 'none'];
  const hit = base + (d.intent === 'open' && move === 'strike' && d.slots.includes('weapon') ? 1 : 0);
  const blocked = blow > 0 && d.shield;
  const hurt = blocked ? 0 : blow;

  const boss = Math.max(0, d.boss - hit);
  const hearts = Math.max(0, d.hearts - hurt);
  const recent = [d.intent, ...d.recent].slice(0, 3);
  return {
    ...d,
    boss,
    hearts,
    focus: move === 'great' ? 0 : Math.min(FOCUS_FULL, d.focus + (right ? 1 : 0)),
    shield: d.shield && !blocked,
    intent: nextIntent(recent, rng),
    recent,
    last: { intent: d.intent, move, right, hit, hurt, blocked },
    // A last exchange that fells both goes to the hero.
    over: boss === 0 ? 'won' : hearts === 0 ? 'lost' : null,
  };
}
