/**
 * What the village (spec §3.5) and the relic the hero wears (§3.6) add up to. The rules that take
 * a boon read it from here: drain (§7.2), session rewards (§8.1), tempering (§8.3), the road's stops (§7.8) and duels (§7.6).
 */

import { BUILDINGS, RELICS, type Boon, type BuildingId } from '@metrum/fit-for-the-realm-content';

export type Boons = Required<Boon>;

export const NO_BOONS: Boons = {
  graceDays: 0,
  conditioningPct: 0,
  temperOff: 0,
  sessionGold: 0,
  sessionTokens: 0,
  stopHours: 0,
  hearts: 0,
  answerMs: 0,
  strike: 0,
  focus: 0,
  wards: 0,
  wound: 0,
  feintsOffPct: 0,
  sight: 0,
};

export interface Standing {
  readonly buildingId: BuildingId;
  readonly level: number;
}

/** Every building's current level and the worn relic (boss `k`, or null), summed. */
export function boonsOf(village: readonly Standing[], wornRelic: number | null): Boons {
  const from: (Boon | undefined)[] = village.map((b) => BUILDINGS.find((x) => x.id === b.buildingId)?.levels[b.level - 1]?.boon);
  if (wornRelic !== null) from.push(RELICS[wornRelic - 1]?.boon);
  const sum = { ...NO_BOONS };
  for (const boon of from) for (const [key, value] of Object.entries(boon ?? {})) sum[key as keyof Boons] += value;
  return sum;
}

/** Gold the village gives at its festival for boss `k`: 10 × k × its buildings' levels, summed (§3.5). */
export const festivalGold = (zone: number, village: readonly Standing[]): number => 10 * zone * village.reduce((sum, b) => sum + b.level, 0);
