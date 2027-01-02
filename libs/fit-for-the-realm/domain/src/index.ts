/**
 * Fit for the Realm's rules (fit-for-the-realm-spec.md §5–§9): offers, rotation, scaling,
 * power, the idle simulation, rewards, weeks and unlocks. Pure TS with zero
 * Angular/Ionic/Capacitor imports; time, randomness and storage are injected (§2).
 *
 * Phase 1: offers, placement, rotation, comeback and the scaling rules (§5, §6).
 * Phase 2: power, conditioning and the idle simulation (§7).
 * Phase 3: item drops, auto-equip and tempering (§8.2–8.3).
 * Phase 4: weeks, chests, the goal offer and unlocks (§9); the reminder schedule (§10).
 * Phase 5: the boss duel (§7.6); a boss no longer falls in the simulation.
 * Round 9 design revisit: each boss demands stats as well as power (§7.7).
 * Round 10: what the village and relics give (§3.5–3.6), the forge (§8.5), the chest's choice (§9.1).
 * Round 12: stops on the road (§7.8).
 * Round 14: three kinds of duel, and the moves learned for them (§7.6).
 */

export * from './lib/dates.js';
export * from './lib/offers.js';
export * from './lib/scaling.js';
export * from './lib/rotation.js';
export * from './lib/mirror.js';
export * from './lib/hero.js';
export * from './lib/simulation.js';
export * from './lib/duel.js';
export * from './lib/moves.js';
export * from './lib/demands.js';
export * from './lib/gear.js';
export * from './lib/boons.js';
export * from './lib/forge.js';
export * from './lib/weeks.js';
export * from './lib/road.js';
export * from './lib/reminders.js';

/** The spec phase this lib's rules are complete through. */
export const DOMAIN_PHASE = 5;
