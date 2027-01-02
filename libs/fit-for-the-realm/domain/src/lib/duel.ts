/**
 * The boss duel (spec §7.6). Pure: randomness is injected, and time is the caller's (`answerMs`
 * says how long a round allows; running out is the `null` answer).
 *
 * A round is one of three kinds, by the boss (`BOSS_FIGHTS`):
 *
 * - **signs**: the boss shows a tell for what it is about to do, and the player answers it. A raging
 *   boss sometimes **feints**: it shows the tell for one intent, then, part way through the time, the
 *   tell for what it really does. The round is played on the real intent, so an answer given before
 *   the switch is an answer to the wrong thing.
 * - **run**: it shows several blows, and the player answers them in order from memory. The first slip
 *   lands and ends the run.
 * - **far**: it is out of reach. A weak spot sweeps to and fro, and the player looses as it crosses the mark.
 *
 * Exercise decides how hard it is: power and the boss's demands open the duel at all (§7.5, §7.7), power to spare adds
 * hearts, each equipped slot gives its perk, and so do the village and the relic worn (§3.5–3.6) and what the hero prepared on the road (§7.8).
 */

import { BOSS_FIGHTS, DUEL_MOVES, ZONES, type BossIntent, type FightStyle, type MoveId, type MoveRank, type Slot, type Trick } from '@metrum/fit-for-the-realm-content';
import { NO_BOONS, type Boons } from './boons.js';

export type Answer = 'strike' | 'guard' | 'dodge';

/** `special` is the move taken into the duel, charged by right answers. */
export type Move = Answer | 'special';

export type Rank = 1 | 2 | 3;

export interface TakenMove {
  readonly id: MoveId;
  readonly rank: Rank;
}

export interface DuelKit {
  readonly power: number;
  /** The slots holding an equipped item. */
  readonly slots: readonly Slot[];
  /** The village's, the relic's and the road's (`withPreparations`); none if absent. */
  readonly boons?: Boons;
  /** The great blow at its first rank if absent. */
  readonly move?: TakenMove;
}

/** Where the weak spot is hit, and where its sweep starts, both 0 to 1. */
export interface Spot {
  readonly mark: number;
  readonly phase: number;
}

export type Shot = 'clean' | 'graze' | 'miss';

export interface Round {
  readonly style: FightStyle;
  /** What the boss did; in a run, the last blow answered. */
  readonly intent: BossIntent;
  /** Null: the time ran out. In a run, the last answer. */
  readonly move: Move | null;
  /** In a `far` round that was not a special. */
  readonly shot: Shot | null;
  /** In a run, the blows answered right. */
  readonly answered: number;
  readonly right: boolean;
  /** Damage to the boss. */
  readonly hit: number;
  /** Hearts lost. */
  readonly hurt: number;
  /** Hearts won back. */
  readonly healed: number;
  /** The shield, or a relic, turned this round's blow aside. */
  readonly blocked: boolean;
  /** Health the boss won back. */
  readonly bossHealed: number;
  /** The blow took the charge with it. */
  readonly stolen: boolean;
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
  readonly move: TakenMove;
  /** Rounds still seen through, this one included. */
  readonly sight: number;
  /** This round's kind. Only its own part of what follows means anything. */
  readonly style: FightStyle;
  readonly intent: BossIntent;
  /** Shown first when the boss feints this round: an intent other than `intent`. */
  readonly feint: BossIntent | null;
  /** The second blow of a pair: quicker. */
  readonly follow: boolean;
  /** The blows of a run. */
  readonly run: readonly BossIntent[];
  readonly spot: Spot;
  /** The newest intents before this one, newest first, at most 3. */
  readonly recent: readonly BossIntent[];
  readonly last: Round | null;
  readonly over: 'won' | 'lost' | null;
}

export const FOCUS_FULL = 3;
const BASE_HEARTS = 3;
/** Hearts from power to spare: one per full 10% above the boss's, at most this many. */
const SPARE_HEARTS = 3;
const INTENTS: readonly BossIntent[] = ['heavy', 'quick', 'open'];
/** A second blow allows this share of the time. */
const FOLLOW_SHARE = 0.7;
/** A weak spot is slower work than a sign. */
const FAR_SHARE = 1.5;
/** What an opening left alone gives back to a boss that heals. */
const HEALS = 3;
/** How far off the mark a clean shot and a graze can be, as a share of the sweep. */
const CLEAN_WITHIN = 0.07;
const GRAZE_WITHIN = 0.16;

const DEFAULT_MOVE: TakenMove = { id: 'great', rank: 1 };

export const moveRank = (move: TakenMove): MoveRank => (DUEL_MOVES.find((m) => m.id === move.id) ?? DUEL_MOVES[0]).ranks[move.rank - 1];

/** Whether the hero can face boss `zone` now: power ≥ B (§7.5), and every stat it demands met (§7.7). */
export const canFace = (zone: number, power: number, demands: readonly { readonly met: boolean }[] = []): boolean =>
  power >= ZONES[zone - 1].bossPower && demands.every((d) => d.met);

export const duelHearts = (zone: number, kit: DuelKit): number => {
  const b = ZONES[zone - 1].bossPower;
  const spare = Math.max(0, Math.min(SPARE_HEARTS, Math.floor((10 * (kit.power - b)) / b)));
  return BASE_HEARTS + spare + (kit.slots.includes('armor') ? 1 : 0) + (kit.boons?.hearts ?? 0);
};

export const bossHealth = (zone: number): number => BOSS_FIGHTS[zone - 1].health;

/** From half health down, the boss uses its second set of tells. */
export const isRaging = (d: Pick<Duel, 'boss' | 'maxBoss'>): boolean => d.boss * 2 <= d.maxBoss;

const has = (d: Pick<Duel, 'zone'>, trick: Trick): boolean => BOSS_FIGHTS[d.zone - 1].tricks.includes(trick);

/** The kind of round a boss fights at its health now: each of its styles has an equal share of it. */
export function styleAt(d: Pick<Duel, 'zone' | 'boss' | 'maxBoss'>): FightStyle {
  const { styles } = BOSS_FIGHTS[d.zone - 1];
  return styles[Math.min(styles.length - 1, Math.floor((styles.length * (d.maxBoss - d.boss)) / d.maxBoss))];
}

/** How long the player has to answer this round, or each blow of a run. */
export function answerMs(d: Duel): number {
  const base = (3500 - 150 * (d.zone - 1)) * (isRaging(d) ? 0.8 : 1) * (d.follow ? FOLLOW_SHARE : 1) * (d.style === 'far' ? FAR_SHARE : 1);
  return Math.round(base) + (d.slots.includes('boots') ? 750 : 0) + d.boons.answerMs;
}

/** The share of the answering time a feint shows before the real tell. */
export const FEINT_SHARE = 0.4;

/** How often a raging boss feints: more the further along the road, less by the watchtower's `offPct`. A calm boss never does. */
export const feintChance = (zone: number, offPct = 0): number => ((15 + 3 * zone) * (100 - offPct)) / 10_000;

/** Whether fog hides part of this round. */
export const isFogged = (d: Duel): boolean => d.sight === 0 && has(d, 'fog');

/** How long each blow of a run is shown. */
export const showMs = (d: Duel): number => Math.round((1000 - 40 * d.zone) * (isRaging(d) ? 0.85 : 1));

const runLength = (d: Duel): number => 3 + (isRaging(d) ? 1 : 0);

/** One way across, for the weak spot. */
const sweepMs = (d: Duel): number => (1500 - 40 * d.zone) * (isRaging(d) ? 0.8 : 1);

/** Where the weak spot is, 0 to 1, `ms` into the round: to and fro at a steady speed. */
export function spotAt(d: Duel, ms: number): number {
  const x = (2 * d.spot.phase + ms / sweepMs(d)) % 2;
  return x > 1 ? 2 - x : x;
}

/** How far off the mark still hits clean: twice as far while the hero sees through the round. */
export const cleanWithin = (d: Duel): number => CLEAN_WITHIN * (d.sight ? 2 : 1);

export function shotAt(d: Duel, at: number): Shot {
  const off = Math.abs(at - d.spot.mark);
  return off <= cleanWithin(d) ? 'clean' : off <= GRAZE_WITHIN * (d.sight ? 2 : 1) ? 'graze' : 'miss';
}

/** How far either side of the mark the fog lies, as a share of the sweep; 0 without. */
export const fogAround = (d: Duel): number => (!isFogged(d) ? 0 : isRaging(d) ? 0.24 : 0.18);

const pick = <T>(from: readonly T[], rng: () => number): T => from[Math.min(from.length - 1, Math.floor(rng() * from.length))];

function feintFor(d: Duel, rng: () => number): BossIntent | null {
  if (d.follow || d.sight || !isRaging(d) || rng() >= feintChance(d.zone, d.boons.feintsOffPct)) return null;
  return pick(INTENTS.filter((i) => i !== d.intent), rng);
}

/** Never the same thing three times running, and never more than three rounds without an opening. */
function nextIntent(recent: readonly BossIntent[], rng: () => number, from = INTENTS): BossIntent {
  if (recent.length >= 3 && !recent.slice(0, 3).includes('open')) return 'open';
  const barred = recent.length >= 2 && recent[0] === recent[1] ? recent[0] : null;
  return pick(from.filter((i) => i !== barred), rng);
}

/** What the boss does next. */
function nextRound(d: Duel, rng: () => number): Duel {
  const style = styleAt(d);
  const plain = { ...d, style, feint: null, follow: false };
  switch (style) {
    case 'run': {
      const run: BossIntent[] = [];
      while (run.length < runLength(d)) run.unshift(nextIntent(run.slice(0, 2), rng));
      return { ...plain, run };
    }
    case 'far':
      return { ...plain, spot: { mark: 0.25 + 0.5 * rng(), phase: rng() } };
    case 'signs': {
      const paired = has(d, 'twice') && !d.follow && d.recent.length > 0 && d.recent[0] !== 'open';
      const intent = nextIntent(d.recent, rng, paired ? ['heavy', 'quick'] : INTENTS);
      const next = { ...plain, intent, follow: paired && intent !== 'open' };
      return { ...next, feint: feintFor(next, rng) };
    }
  }
}

export function startDuel(zone: number, kit: DuelKit, rng: () => number): Duel {
  const hearts = duelHearts(zone, kit);
  const health = bossHealth(zone);
  const boons = kit.boons ?? NO_BOONS;
  const d: Duel = {
    zone,
    hearts,
    maxHearts: hearts,
    boss: Math.max(1, health - boons.wound),
    maxBoss: health,
    focus: Math.min(FOCUS_FULL, (kit.slots.includes('trinket') ? 1 : 0) + boons.focus),
    wards: (kit.slots.includes('shield') ? 1 : 0) + boons.wards,
    slots: kit.slots,
    boons,
    move: kit.move ?? DEFAULT_MOVE,
    sight: 0,
    style: 'signs',
    intent: 'open',
    feint: null,
    follow: false,
    run: [],
    spot: { mark: 0.5, phase: 0 },
    recent: [],
    last: null,
    over: null,
  };
  return nextRound(d, rng);
}

/** [damage to the boss, hearts lost] by intent and answer; `null` is no answer. */
const OUTCOMES: Readonly<Record<BossIntent, Readonly<Record<Answer | 'none', readonly [number, number]>>>> = {
  heavy: { dodge: [1, 0], guard: [0, 2], strike: [1, 2], none: [0, 2] },
  quick: { guard: [1, 0], dodge: [0, 1], strike: [1, 1], none: [0, 1] },
  open: { strike: [2, 0], guard: [0, 0], dodge: [0, 0], none: [0, 0] },
};

/** The right answer to each intent. */
export const RIGHT_ANSWER: Readonly<Record<BossIntent, Answer>> = { heavy: 'dodge', quick: 'guard', open: 'strike' };

/** What a good opening adds: the weapon's damage, and the village's or a relic's. */
const edge = (d: Duel): number => (d.slots.includes('weapon') ? 1 : 0) + d.boons.strike;

/** Settles a round and draws the next. */
function settle(d: Duel, r: Partial<Round> & Pick<Round, 'right' | 'hit'>, blow: number, rng: () => number): Duel {
  const special = r.move === 'special' ? moveRank(d.move) : null;
  const blocked = blow > 0 && d.wards > 0;
  const hurt = blocked ? 0 : blow;
  const struck = Math.max(0, d.boss - r.hit);
  const bossHealed = struck > 0 && d.style === 'signs' && d.intent === 'open' && !r.right && has(d, 'heals') ? Math.min(HEALS, d.maxBoss - struck) : 0;
  const boss = struck + bossHealed;
  const healed = special ? Math.min(special.hearts, d.maxHearts - d.hearts) : 0;
  const hearts = Math.max(0, d.hearts - hurt) + healed;
  const stolen = hurt > 0 && d.focus > 0 && has(d, 'steals');
  const last: Round = { style: d.style, intent: d.intent, move: null, shot: null, answered: 0, ...r, hurt, healed, blocked, bossHealed, stolen };
  const played: Duel = {
    ...d,
    boss,
    hearts,
    // A round seen through is no feat, so it charges nothing: or the clear eye would pay for itself.
    focus: special || stolen ? 0 : Math.min(FOCUS_FULL, d.focus + (r.right && !d.sight ? 1 : 0)),
    wards: d.wards - (blocked ? 1 : 0),
    sight: special?.sight || Math.max(0, d.sight - 1),
    recent: d.style === 'signs' ? [d.intent, ...d.recent].slice(0, 3) : d.recent,
    last,
    // A last exchange that fells both goes to the hero.
    over: boss === 0 ? 'won' : hearts === 0 ? 'lost' : null,
  };
  return nextRound(played, rng);
}

/**
 * Plays the special in any round, or the answer to a sign. A special without full charge, an answer to a round
 * that shows no sign, or any move after the end, changes nothing.
 */
export function playRound(d: Duel, move: Move | null, rng: () => number): Duel {
  if (d.over) return d;
  if (move === 'special') return d.focus < FOCUS_FULL ? d : settle(d, { move, right: true, hit: moveRank(d.move).damage }, 0, rng);
  if (d.style !== 'signs') return d;
  const right = move === RIGHT_ANSWER[d.intent];
  const [base, blow] = OUTCOMES[d.intent][move ?? 'none'];
  return settle(d, { move, right, hit: base + (d.intent === 'open' && right ? edge(d) : 0) }, blow, rng);
}

/**
 * Plays a run on the answers given, up to the first wrong one (`null`: too slow), which lands for one heart. Each
 * right one deals 1, and a clean run charges the move and adds what a good opening would.
 */
export function playRun(d: Duel, answers: readonly (Answer | null)[], rng: () => number): Duel {
  if (d.over || d.style !== 'run' || !answers.length) return d;
  const slip = answers.findIndex((a, i) => a !== RIGHT_ANSWER[d.run[i]]);
  const answered = slip < 0 ? Math.min(answers.length, d.run.length) : slip;
  const right = answered === d.run.length;
  const at = right ? d.run.length - 1 : answered;
  return settle(d, { intent: d.run[at], move: answers[at] ?? null, answered, right, hit: answered + (right ? edge(d) : 0) }, right ? 0 : 1, rng);
}

/** Looses at the weak spot while it is `at`, or not in time (`null`). A miss is answered with a blow of one heart. */
export function playShot(d: Duel, at: number | null, rng: () => number): Duel {
  if (d.over || d.style !== 'far') return d;
  const shot = at === null ? null : shotAt(d, at);
  const hit = shot === 'clean' ? 2 + edge(d) : shot === 'graze' ? 1 : 0;
  return settle(d, { intent: 'quick', move: at === null ? null : 'strike', shot, right: shot === 'clean', hit }, hit ? 0 : 1, rng);
}
