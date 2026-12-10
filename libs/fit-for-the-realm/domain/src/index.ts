/**
 * Fit for the Realm's rules (fit-for-the-realm-spec.md §5–§9): offers, rotation, scaling,
 * power, the idle simulation, rewards, weeks and unlocks. Pure TS with zero
 * Angular/Ionic/Capacitor imports; time, randomness and storage are injected (§2).
 *
 * Phase 1: offers, placement, rotation, comeback and the scaling rules (§5, §6).
 */

export * from './lib/dates.js';
export * from './lib/offers.js';
export * from './lib/scaling.js';
export * from './lib/rotation.js';
export * from './lib/mirror.js';

/** The spec phase this lib's rules are complete through. */
export const DOMAIN_PHASE = 1;
