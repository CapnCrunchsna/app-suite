/**
 * What a building (spec §3.5) or a boss's relic (§3.6) gives. Every one acts on exercise, on what
 * exercise has earned, on the road's stops, or inside a duel: none adds power by itself (§14.4). Absent means nothing.
 */
export interface Boon {
  /** Whole days more before conditioning starts to drain (§7.2). */
  readonly graceDays?: number;
  /** Percent more conditioning from each session (§8.1). */
  readonly conditioningPct?: number;
  /** Effort tokens off each temper, which never costs less than one (§8.3). */
  readonly temperOff?: number;
  /** Gold for each session logged (§8.1). */
  readonly sessionGold?: number;
  /** Effort tokens more for each session logged (§8.1). */
  readonly sessionTokens?: number;
  /** Hours walked at each stop on the road, on top of what it gives (§7.8). */
  readonly stopHours?: number;
  /** Hearts more in a duel (§7.6). */
  readonly hearts?: number;
  /** Milliseconds more to answer each sign. */
  readonly answerMs?: number;
  /** Damage more for a strike at an opening. */
  readonly strike?: number;
  /** Steps of the great blow already charged as a duel starts. */
  readonly focus?: number;
  /** Blows turned aside in a duel, besides the shield's one. */
  readonly wards?: number;
  /** Health the boss has already lost as a duel starts. */
  readonly wound?: number;
  /** Percent fewer feints from a raging boss. */
  readonly feintsOffPct?: number;
  /** What the watchtower sees: 1 the stats the next bosses will demand, 2 the next boss's first signs, 3 its second signs too. */
  readonly sight?: number;
}
