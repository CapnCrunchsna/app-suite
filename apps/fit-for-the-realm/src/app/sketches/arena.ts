/**
 * Sketch: the arena (round 6 playtest). Wave after wave of the road's foes come at the hero;
 * tap one once it is within reach to strike it. A foe that reaches the hero costs a heart.
 * Quick taps rather than reading, so it plays unlike the duel. A playtest sketch, not in the
 * spec (§16): pure rules, nothing saved, and the gold it shows is what it would pay.
 */

import { FOES, type Foe } from '@metrum/fit-for-the-realm-content';

export interface ArenaFoe {
  readonly id: number;
  readonly foe: Foe;
  /** Distance from the hero: 1 where foes come on, 0 at the hero. */
  readonly x: number;
  /** Per second. */
  readonly speed: number;
  readonly hp: number;
  readonly maxHp: number;
}

export interface Arena {
  readonly zone: number;
  /** Milliseconds played. */
  readonly t: number;
  readonly wave: number;
  readonly hearts: number;
  readonly foes: readonly ArenaFoe[];
  /** Foes of this wave still to come on. */
  readonly toCome: number;
  readonly nextAt: number;
  readonly felled: number;
  /** A swing at nothing leaves the hero open until then. */
  readonly openUntil: number;
  readonly nextId: number;
  readonly over: boolean;
}

/** How close a foe must be to be struck. */
export const REACH = 0.3;
/** How long a swing at nothing, or at a foe out of reach, leaves the hero unable to strike. */
export const WHIFF_MS = 450;
/** Even a strike that lands takes this long to recover from, so a crowd has to be taken in order. */
export const RECOVER_MS = 220;
const KNOCK = 0.07;

export const waveSize = (wave: number): number => 2 + wave;
export const waveSpeed = (wave: number): number => 0.22 * (1 + 0.2 * (wave - 1));
const gapMs = (wave: number) => Math.max(300, 1300 - 150 * wave);
/** From the second wave, foes sometimes come on two at once. */
const pairChance = (wave: number) => Math.min(0.5, 0.15 * (wave - 1));

export function startArena(zone: number, hearts: number): Arena {
  return { zone, t: 0, wave: 1, hearts, foes: [], toCome: waveSize(1), nextAt: 600, felled: 0, openUntil: 0, nextId: 1, over: false };
}

/** What a run would pay in the full game: gold for each foe and each wave survived. */
export const arenaGold = (a: Arena): number => a.felled + 4 * (a.wave - 1);

export function stepArena(a: Arena, dt: number, rng: () => number): Arena {
  if (a.over) return a;
  const t = a.t + dt;
  let hearts = a.hearts;
  const foes: ArenaFoe[] = [];
  for (const f of a.foes) {
    const x = f.x - (f.speed * dt) / 1000;
    if (x <= 0) hearts--;
    else foes.push({ ...f, x });
  }
  let { toCome, nextAt, nextId, wave } = a;
  if (toCome > 0 && t >= nextAt) {
    const kinds = FOES[a.zone - 1];
    const count = toCome > 1 && rng() < pairChance(wave) ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const tough = rng() < Math.min(0.5, 0.1 * wave);
      foes.push({
        id: nextId++,
        foe: kinds[Math.min(kinds.length - 1, Math.floor(rng() * kinds.length))],
        x: 1 + 0.12 * i,
        speed: waveSpeed(wave) * (0.85 + 0.3 * rng()) * (tough ? 0.85 : 1),
        hp: tough ? 2 : 1,
        maxHp: tough ? 2 : 1,
      });
    }
    toCome -= count;
    nextAt = t + gapMs(wave) * (0.7 + 0.6 * rng());
  }
  if (toCome === 0 && foes.length === 0 && hearts > 0) {
    wave++;
    toCome = waveSize(wave);
    nextAt = t + 1500;
  }
  return { ...a, t, hearts: Math.max(0, hearts), foes, toCome, nextAt, nextId, wave, over: hearts <= 0 };
}

/** A tap on foe `id`, or on nothing (`null`). Only a foe within reach can be struck. */
export function strike(a: Arena, id: number | null): Arena {
  if (a.over || a.t < a.openUntil) return a;
  const target = a.foes.find((f) => f.id === id);
  if (!target || target.x > REACH) return { ...a, openUntil: a.t + WHIFF_MS };
  const hp = target.hp - 1;
  return {
    ...a,
    openUntil: a.t + RECOVER_MS,
    foes: hp > 0 ? a.foes.map((f) => (f.id === id ? { ...f, hp, x: Math.min(1, f.x + KNOCK) } : f)) : a.foes.filter((f) => f.id !== id),
    felled: a.felled + (hp > 0 ? 0 : 1),
  };
}
