/**
 * Power and conditioning (spec §7.1–7.2), the per-session rewards that feed them (§8.1),
 * and the boss requirement hint (§7.5).
 */

import type { Tier } from './offers.js';

export const CONDITIONING_MAX = 3360;
export const CONDITIONING_START = 1120;
/** No drain for this long after the newest session (§7.2). */
export const DRAIN_GRACE_HOURS = 72;
export const DRAIN_PER_HOUR = 10;

export const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** §8.1, without the item drop (`gear.ts`) and the week's tier points (Phase 4). */
export const SESSION_REWARDS: Readonly<Record<Tier, { readonly conditioning: number; readonly tokens: number }>> = {
  easy: { conditioning: 112, tokens: 1 },
  medium: { conditioning: 224, tokens: 2 },
  hard: { conditioning: 336, tokens: 3 },
};

/** `base = Σ over placed tracks of 10 × L`. */
export function basePower(placedLevels: readonly number[]): number {
  return placedLevels.reduce((sum, level) => sum + 10 * level, 0);
}

/** `G = Σ over equipped items of (power + tempers)`. */
export function gearSum(equipped: readonly { readonly power: number; readonly tempers: number }[]): number {
  return equipped.reduce((sum, item) => sum + item.power + item.tempers, 0);
}

/** §7.1: `round(base × (100 + G) × (3360 + c) / 672000)`, one division of an integer product. */
export function heroPower(base: number, gear: number, conditioning: number): number {
  return Math.round((base * (100 + gear) * (CONDITIONING_MAX + conditioning)) / 672000);
}

export interface PowerBreakdown {
  readonly base: number;
  /** `1 + G/100`. */
  readonly gear: number;
  /** `0.5 + 0.5 × c/3360`. */
  readonly conditioning: number;
  readonly power: number;
}

export function powerBreakdown(base: number, gear: number, conditioning: number): PowerBreakdown {
  return {
    base,
    gear: (100 + gear) / 100,
    conditioning: (CONDITIONING_MAX + conditioning) / (2 * CONDITIONING_MAX),
    power: heroPower(base, gear, conditioning),
  };
}

/** §7.2 gain, `pct` percent more with the bakery or a relic (§3.5–3.6), capped at the maximum. */
export function gainConditioning(conditioning: number, tier: Tier, pct = 0): number {
  return Math.min(CONDITIONING_MAX, conditioning + Math.round((SESSION_REWARDS[tier].conditioning * (100 + pct)) / 100));
}

/** When conditioning starts to drain (§7.2), in epoch ms: 72 hours after the newest session, and a day more for each of `graceDays`. */
export const drainFromMs = (lastSessionAt: string, graceDays = 0): number => Date.parse(lastSessionAt) + DRAIN_GRACE_HOURS * HOUR_MS + graceDays * DAY_MS;

export type ConditioningState =
  /** `drainStartsInDays` is null before the first session, when there is no drain at all. */
  | { readonly kind: 'fresh'; readonly drainStartsInDays: number | null }
  | { readonly kind: 'fading' }
  | { readonly kind: 'empty' };

/** The hero sheet's conditioning state (§7.2) at instant `now`, with `graceDays` more from the well or a relic. */
export function conditioningState(conditioning: number, lastSessionAt: string | null, now: string, graceDays = 0): ConditioningState {
  if (conditioning <= 0) return { kind: 'empty' };
  if (lastSessionAt === null) return { kind: 'fresh', drainStartsInDays: null };
  const left = drainFromMs(lastSessionAt, graceDays) - Date.parse(now);
  return left > 0 ? { kind: 'fresh', drainStartsInDays: Math.ceil(left / DAY_MS) } : { kind: 'fading' };
}

export interface BossHint {
  /** "At full conditioning: P". */
  readonly fullPower: number;
  /** "About N promotions away", at current gear and conditioning, floor 1. */
  readonly promotionsAway: number;
}

/** §7.5. */
export function bossHint(bossPower: number, base: number, gear: number, conditioning: number): BossHint {
  const neededBase = (bossPower * 672000) / ((100 + gear) * (CONDITIONING_MAX + conditioning));
  return {
    fullPower: heroPower(base, gear, CONDITIONING_MAX),
    promotionsAway: Math.max(1, Math.ceil((neededBase - base) / 10)),
  };
}
