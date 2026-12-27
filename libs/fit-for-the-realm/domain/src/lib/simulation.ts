/**
 * The idle simulation (spec §7.3–7.4): `advance` steps the hero forward in whole simulated
 * hours from `simAt`. Pure: time arrives as `until`, and power as a function of
 * conditioning, so tests can inject it (T7) and the data layer can build it from levels
 * and gear (§7.1).
 *
 * The simulation never beats a boss: the hero camps before it, and `defeatBoss` is what the
 * player's win in the duel (§7.6) does.
 */

import { ZONES } from '@metrum/fit-for-the-realm-content';
import { DRAIN_PER_HOUR, drainFromMs, HOUR_MS } from './hero.js';

/** The `hero` row (§4) that the simulation reads and writes. */
export interface HeroState {
  readonly conditioning: number;
  /** UTC; null before the first session, when there is no drain. */
  readonly lastSessionAt: string | null;
  readonly zone: number;
  /** Milli-leagues into the zone. */
  readonly position: number;
  readonly frontierZone: number;
  readonly bossesCleared: number;
  readonly bossBlockedK: number | null;
  readonly gold: number;
  /** UTC; the simulation has run up to here. */
  readonly simAt: string;
}

export interface SimInputs {
  /** `L_walk`, which sets travel speed (§7.4 step 4). */
  readonly walkLevel: number;
  /** §7.1 power at conditioning `c`; base and gear are fixed for the length of a run. */
  readonly power: (conditioning: number) => number;
  /** Days more before the drain starts, from the well or a relic (§3.5–3.6). */
  readonly graceDays?: number;
}

/** A journal entry the run produced (§4 `journal.kind`); `at` is the simulated time. */
export type SimEvent =
  | { readonly kind: 'retreat'; readonly at: string; readonly from: number; readonly to: number }
  | { readonly kind: 'boss_cleared'; readonly at: string; readonly zone: number }
  | { readonly kind: 'boss_blocked'; readonly at: string; readonly zone: number; readonly power: number }
  | { readonly kind: 'zone_entered'; readonly at: string; readonly zone: number }
  /** One entry for the whole run's gold (§7.4), stamped at the new `simAt`. */
  | { readonly kind: 'gold'; readonly at: string; readonly amount: number };

export interface AdvanceResult {
  readonly state: HeroState;
  readonly events: readonly SimEvent[];
  readonly steps: number;
}

/** How the road is shown (spec §3.3): each zone is ten floors, its boss on the tenth. */
export const FLOORS_PER_ZONE = 10;

/** The floor a hero at `position` in zone `zone` is on, from 1; a hero at a boss is on the zone's last floor. */
export function floorOf(zone: number, position: number): number {
  const length = ZONES[zone - 1].length;
  const within = Math.min(FLOORS_PER_ZONE - 1, Math.floor((position * FLOORS_PER_ZONE) / length));
  return (zone - 1) * FLOORS_PER_ZONE + within + 1;
}

/** `speed = 20 × (5 + L_walk)` milli-leagues per hour, ×4 in a cleared zone. */
export function travelSpeed(walkLevel: number, clearedZone: boolean): number {
  return 20 * (5 + walkLevel) * (clearedZone ? 4 : 1);
}

/**
 * Runs `floor((until − simAt) / 1 h)` steps of §7.4 and moves `simAt` forward by exactly
 * that many hours, so the remainder carries over. No cap on the number of steps.
 */
export function advance(state: HeroState, inputs: SimInputs, until: string): AdvanceResult {
  const start = Date.parse(state.simAt);
  const steps = Math.max(0, Math.floor((Date.parse(until) - start) / HOUR_MS));
  if (steps === 0) return { state, events: [], steps: 0 };

  const last = ZONES.length;
  const drainFrom = state.lastSessionAt === null ? Infinity : drainFromMs(state.lastSessionAt, inputs.graceDays);
  const events: SimEvent[] = [];
  const { bossesCleared } = state;
  let { conditioning: c, zone, position, frontierZone, bossBlockedK, gold } = state;
  let earned = 0;

  for (let i = 0; i < steps; i++) {
    const t = start + i * HOUR_MS;
    // Events are stamped at the end of the hour they happen in.
    const at = () => new Date(t + HOUR_MS).toISOString();
    const enter = (k: number) => {
      zone = k;
      position = 0;
      if (k > frontierZone) {
        frontierZone = k;
        events.push({ kind: 'zone_entered', at: at(), zone: k });
      }
    };

    // 1. Drain.
    if (t >= drainFrom) c = Math.max(0, c - DRAIN_PER_HOUR);
    // 2. Power.
    const power = inputs.power(c);
    const here = ZONES[zone - 1];

    if (power < here.holdAt) {
      // 3. Retreat to the highest lower zone the hero can hold; zone 1 always qualifies.
      let to = zone - 1;
      while (to > 1 && ZONES[to - 1].holdAt > power) to--;
      events.push({ kind: 'retreat', at: at(), from: zone, to });
      zone = to;
      position = 0;
      bossBlockedK = null;
    } else {
      const cleared = zone <= bossesCleared;
      // 4. Travel, unless camped at a boss.
      if (bossBlockedK !== zone) position += travelSpeed(inputs.walkLevel, cleared);
      // 5. End of zone (a camped hero stays there).
      if (position >= here.length) {
        if (cleared) {
          if (zone < last && power >= ZONES[zone].holdAt) enter(zone + 1);
          else position = here.length;
        } else {
          // An unbeaten boss waits for the player, however strong the hero is (§7.6).
          position = here.length;
          if (bossBlockedK !== zone) {
            bossBlockedK = zone;
            events.push({ kind: 'boss_blocked', at: at(), zone, power });
          }
        }
      }
    }

    // 6. Gold, every step, in whatever zone the hero ended the hour in.
    const g = ZONES[zone - 1].goldPerHour;
    gold += g;
    earned += g;
  }

  const simAt = new Date(start + steps * HOUR_MS).toISOString();
  if (earned > 0) events.push({ kind: 'gold', at: simAt, amount: earned });
  return {
    state: { conditioning: c, lastSessionAt: state.lastSessionAt, zone, position, frontierZone, bossesCleared, bossBlockedK, gold, simAt },
    events,
    steps,
  };
}

/**
 * The player has won the duel with boss `zone` (§7.6): it is cleared, and a hero camped there
 * moves on to the next zone. A hero who has since retreated stays where they are, with the boss
 * beaten. After the Dragon the hero stays in its lair.
 */
export function defeatBoss(state: HeroState, zone: number, at: string): { readonly state: HeroState; readonly events: readonly SimEvent[] } {
  if (zone !== state.bossesCleared + 1) throw new Error(`Boss ${zone} is not the next boss`);
  const events: SimEvent[] = [{ kind: 'boss_cleared', at, zone }];
  const cleared = { ...state, bossesCleared: zone, bossBlockedK: null };
  if (state.zone !== zone || zone === ZONES.length) return { state: cleared, events };
  const next = zone + 1;
  if (next > state.frontierZone) events.push({ kind: 'zone_entered', at, zone: next });
  return { state: { ...cleared, zone: next, position: 0, frontierZone: Math.max(state.frontierZone, next) }, events };
}
