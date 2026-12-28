/**
 * The boss duel (spec §7.6). Each round the boss shows a tell for what it is about to do, and
 * the player answers it. Pure: randomness is injected, and time is the caller's (`answerMs`
 * says how long a round allows; running out is the `null` move).
 *
 * A raging boss sometimes **feints**: it shows the tell for one intent, then, part way through
 * the time, the tell for what it really does. The round is played on the real intent, so an
 * answer given before the switch is an answer to the wrong thing.
 *
 * Exercise decides how hard it is: power and the boss's demands open the duel at all (§7.5, §7.7), power to spare adds
 * hearts, each equipped slot gives its perk, and so do the village and the relic worn (§3.5–3.6) and what the hero prepared on the road (§7.8).
 */

import { ZONES, type BossIntent, type Slot } from '@metrum/fit-for-the-realm-content';
import { NO_BOONS, type Boons } from './boons.js';

/** `great` is the great blow, charged by right answers. */
export type Move = 'strike' | 'guard' | 'dodge' | 'great';

export interface DuelKit {
  readonly power: number;
  /** The slots holding an equipped item. */
  readonly slots: readonly Slot[];
  /** The village's, the relic's and the road's (`withPreparations`); none if absent. */
  readonly boons?: Boons;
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
  /** The shield, or a relic, turned this round's blow aside. */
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
  /** Blows still to be turned aside: the shield's one, and a relic's. */
  readonly wards: number;
  readonly slots: readonly Slot[];
  readonly boons: Boons;
  readonly intent: BossIntent;
  /** Shown first when the boss feints this round: an intent other than `intent`. */
  readonly feint: BossIntent | null;
  /** The newest intents before this one, newest first, at most 3. */
  readonly recent: readonly BossIntent[];
  readonly last: Round | null;
  readonly over: 'won' | 'lost' | null;
}

export const FOCUS_FULL = 3;
const GREAT_DAMAGE = 4;
const BASE_HEARTS = 3;
/** Hearts from power to spare: one per full 10% above the boss's, at most this many. */
const SPARE_HEARTS = 3;
const INTENTS: readonly BossIntent[] = ['heavy', 'quick', 'open'];

/** Whether the hero can face boss `zone` now: power ≥ B (§7.5), and every stat it demands met (§7.7). */
export const canFace = (zone: number, power: number, demands: readonly { readonly met: boolean }[] = []): boolean =>
  power >= ZONES[zone - 1].bossPower && demands.every((d) => d.met);

export const duelHearts = (zone: number, kit: DuelKit): number => {
  const b = ZONES[zone - 1].bossPower;
  const spare = Math.max(0, Math.min(SPARE_HEARTS, Math.floor((10 * (kit.power - b)) / b)));
  return BASE_HEARTS + spare + (kit.slots.includes('armor') ? 1 : 0) + (kit.boons?.hearts ?? 0);
};

/** 14 for the first boss, 32 for the Dragon. */
export const bossHealth = (zone: number): number => 12 + 2 * zone;

/** From half health down, the boss uses its second set of tells. */
export const isRaging = (d: Duel): boolean => d.boss * 2 <= d.maxBoss;

/** How long the player has to answer this round. */
export function answerMs(d: Duel): number {
  const base = 3500 - 150 * (d.zone - 1);
  return Math.round(isRaging(d) ? base * 0.8 : base) + (d.slots.includes('boots') ? 750 : 0) + d.boons.answerMs;
}

/** The share of the answering time a feint shows before the real tell. */
export const FEINT_SHARE = 0.4;

/** How often a raging boss feints: more the further along the road, less by the watchtower's `offPct`. A calm boss never does. */
export const feintChance = (zone: number, offPct = 0): number => ((15 + 3 * zone) * (100 - offPct)) / 10_000;

function feintFor(d: Duel, raging: boolean, intent: BossIntent, rng: () => number): BossIntent | null {
  if (!raging || rng() >= feintChance(d.zone, d.boons.feintsOffPct)) return null;
  const others = INTENTS.filter((i) => i !== intent);
  return others[Math.min(others.length - 1, Math.floor(rng() * others.length))];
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
  const boons = kit.boons ?? NO_BOONS;
  return {
    zone,
    hearts,
    maxHearts: hearts,
    boss: Math.max(1, health - boons.wound),
    maxBoss: health,
    focus: Math.min(FOCUS_FULL, (kit.slots.includes('trinket') ? 1 : 0) + boons.focus),
    wards: (kit.slots.includes('shield') ? 1 : 0) + boons.wards,
    slots: kit.slots,
    boons,
    intent: nextIntent([], rng),
    feint: null,
    recent: [],
    last: null,
    over: null,
  };
}

/** [damage to the boss, hearts lost] by intent and answer; `null` is no answer. */
const OUTCOMES: Readonly<Record<BossIntent, Readonly<Record<'strike' | 'guard' | 'dodge' | 'none', readonly [number, number]>>>> = {
  heavy: { dodge: [1, 0], guard: [0, 2], strike: [1, 2], none: [0, 2] },
  quick: { guard: [1, 0], dodge: [0, 1], strike: [1, 1], none: [0, 1] },
  open: { strike: [2, 0], guard: [0, 0], dodge: [0, 0], none: [0, 0] },
};

const RIGHT: Readonly<Record<BossIntent, Move>> = { heavy: 'dodge', quick: 'guard', open: 'strike' };

/** Plays one round. A great blow without full focus, or any move after the end, changes nothing. */
export function playRound(d: Duel, move: Move | null, rng: () => number): Duel {
  if (d.over || (move === 'great' && d.focus < FOCUS_FULL)) return d;
  const right = move === 'great' || move === RIGHT[d.intent];
  const [base, blow] = move === 'great' ? ([GREAT_DAMAGE, 0] as const) : OUTCOMES[d.intent][move ?? 'none'];
  const hit = base + (d.intent === 'open' && move === 'strike' ? (d.slots.includes('weapon') ? 1 : 0) + d.boons.strike : 0);
  const blocked = blow > 0 && d.wards > 0;
  const hurt = blocked ? 0 : blow;

  const boss = Math.max(0, d.boss - hit);
  const hearts = Math.max(0, d.hearts - hurt);
  const recent = [d.intent, ...d.recent].slice(0, 3);
  const intent = nextIntent(recent, rng);
  return {
    ...d,
    boss,
    hearts,
    focus: move === 'great' ? 0 : Math.min(FOCUS_FULL, d.focus + (right ? 1 : 0)),
    wards: d.wards - (blocked ? 1 : 0),
    intent,
    feint: feintFor(d, boss * 2 <= d.maxBoss, intent, rng),
    recent,
    last: { intent: d.intent, move, right, hit, hurt, blocked },
    // A last exchange that fells both goes to the hero.
    over: boss === 0 ? 'won' : hearts === 0 ? 'lost' : null,
  };
}
