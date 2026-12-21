/**
 * Sketch: guard the caravan (round 7 playtest: "Still want to see the caravan"). The cart rolls
 * along the road; raiders come at it from ahead and from behind, and a horn warns which way and
 * how many a moment before they show. The player places three guards along the road and moves
 * them, one tap at a time, to meet each raid. A raider that reaches the cart takes a crate. The
 * planning is where to stand, not how fast to tap. Round 8 found it too easy and simple, so
 * **archers** join from a quarter of the way: they stop at range and shoot a crate every few
 * seconds until a guard goes out to them, which leaves the cart thinner behind that guard.
 * A playtest sketch, not in the spec (§16):
 * pure rules, nothing saved, and the gold it shows is what it would pay.
 *
 * Positions are along the road from the cart: 0 at the cart, +1 the edge ahead, −1 behind.
 */

import { FOES, type Foe } from '@metrum/fit-for-the-realm-content';

/** +1 ahead (coming from the right), −1 behind (from the left). */
export type Side = 1 | -1;

export interface Raider {
  readonly id: number;
  readonly foe: Foe;
  readonly side: Side;
  readonly x: number;
  /** Per second. */
  readonly speed: number;
  readonly hp: number;
  readonly maxHp: number;
  /** An archer stops at `ARCHER_RANGE` and shoots instead of closing in. */
  readonly archer: boolean;
  /** Until an archer's next arrow, once it has stopped. */
  readonly shotIn: number;
  /** Arrows an archer has left. */
  readonly arrows: number;
  /** The guard holding it, and how long until the next blow lands. */
  readonly heldBy: number | null;
  readonly blowIn: number;
}

export interface Guard {
  readonly id: number;
  readonly x: number;
  readonly target: number;
}

/** One raider due to come on, at a time from the start. */
export interface Spawn {
  readonly at: number;
  readonly side: Side;
  readonly tough: boolean;
  readonly archer: boolean;
}

export interface Caravan {
  readonly zone: number;
  readonly t: number;
  readonly started: boolean;
  readonly crates: number;
  readonly guards: readonly Guard[];
  readonly raiders: readonly Raider[];
  /** Still to come, soonest first. */
  readonly spawns: readonly Spawn[];
  readonly felled: number;
  /** Crates lost to arrows, of those lost. */
  readonly shot: number;
  readonly nextId: number;
  readonly over: boolean;
}

export const JOURNEY_MS = 50_000;
export const CRATES = 6;
export const GUARDS = 3;
/** How far ahead the horn sounds. */
export const WARN_MS = 3000;
/** How long a guard takes to land a blow on the raider they hold. */
export const BLOW_MS = 800;
/** Guards walk this far a second; raiders come on at about a third of it. */
export const GUARD_SPEED = 0.55;
/** A raider this close to the cart takes a crate. */
export const CART = 0.08;
/** Where an archer stops, how often it hits a crate from there, and how many arrows it carries before it slips away. */
export const ARCHER_RANGE = 0.55;
export const ARROW_MS = 4000;
export const QUIVER = 3;
const CONTACT = 0.06;
const EDGE = 0.95;

/**
 * The raids of one journey: a group every 3.5–5.5 s from 3 s in, ahead or behind, of one to three
 * raiders 0.4 s apart, growing over the trip; past a third of the way, some raids come from both
 * sides at once. From a quarter of the way, about one raid in three brings an archer behind it.
 */
export function planRaids(rng: () => number): Spawn[] {
  const spawns: Spawn[] = [];
  for (let at = 3000; at < JOURNEY_MS - 7000; at += 3500 + 2000 * rng()) {
    const late = at / JOURNEY_MS;
    const sides: Side[] = late > 0.33 && rng() < 0.35 ? [1, -1] : [rng() < 0.5 ? 1 : -1];
    for (const side of sides) {
      const count = 1 + Math.floor(rng() * (1 + 2 * late + 0.6));
      for (let i = 0; i < count; i++) spawns.push({ at: at + 400 * i, side, tough: rng() < 0.4 * late, archer: false });
      if (late > 0.25 && rng() < 0.35) spawns.push({ at: at + 400 * count, side, tough: false, archer: true });
    }
  }
  return spawns.sort((a, b) => a.at - b.at);
}

export function startCaravan(zone: number, rng: () => number = Math.random): Caravan {
  return {
    zone,
    t: 0,
    started: false,
    crates: CRATES,
    // They start at the cart: where to stand is the player's first choice.
    guards: [-0.12, 0, 0.12].map((x, id) => ({ id, x, target: x })),
    raiders: [],
    spawns: planRaids(rng),
    felled: 0,
    shot: 0,
    nextId: 1,
    over: false,
  };
}

export const setOff = (c: Caravan): Caravan => (c.started ? c : { ...c, started: true });

/** How many raiders the horn warns of: due within `WARN_MS`, by side (archers included). */
export function warnings(c: Caravan): { readonly ahead: number; readonly behind: number } {
  const soon = c.spawns.filter((s) => s.at <= c.t + WARN_MS);
  return { ahead: soon.filter((s) => s.side === 1).length, behind: soon.filter((s) => s.side === -1).length };
}

/** What the trip would pay in the full game: gold for each crate brought home and each raider beaten. */
export const caravanGold = (c: Caravan): number => 5 * c.crates + c.felled;

/**
 * A tap on the road at `x`: the nearest guard not holding a raider walks there (before setting
 * off, they stand there at once). With every guard busy, the nearest goes once free.
 */
export function send(c: Caravan, x: number): Caravan {
  if (c.over) return c;
  const to = Math.max(-EDGE, Math.min(EDGE, x));
  const busy = new Set(c.raiders.map((r) => r.heldBy).filter((g) => g !== null));
  const pool = c.guards.some((g) => !busy.has(g.id)) ? c.guards.filter((g) => !busy.has(g.id)) : c.guards;
  const guard = pool.reduce((best, g) => (Math.abs(g.x - to) < Math.abs(best.x - to) ? g : best));
  return {
    ...c,
    guards: c.guards.map((g) => (g.id === guard.id ? { ...g, target: to, x: c.started ? g.x : to } : g)),
  };
}

export function stepCaravan(c: Caravan, dt: number, rng: () => number): Caravan {
  if (c.over || !c.started) return c;
  const t = c.t + dt;
  let { crates, felled, shot, nextId } = c;
  const held = new Map<number, number>(); // guard id → raider id
  for (const r of c.raiders) if (r.heldBy !== null) held.set(r.heldBy, r.id);

  // Guards walk to where they were sent, unless they hold a raider.
  const guards = c.guards.map((g) => {
    if (held.has(g.id)) return g;
    const step = (GUARD_SPEED * dt) / 1000;
    const x = Math.abs(g.target - g.x) <= step ? g.target : g.x + Math.sign(g.target - g.x) * step;
    return { ...g, x };
  });

  const raiders: Raider[] = [];
  for (const r of c.raiders) {
    if (r.heldBy !== null) {
      const blowIn = r.blowIn - dt;
      if (blowIn > 0) raiders.push({ ...r, blowIn });
      else if (r.hp > 1) raiders.push({ ...r, hp: r.hp - 1, blowIn: blowIn + BLOW_MS });
      else {
        felled++;
        held.delete(r.heldBy);
      }
      continue;
    }
    // An archer stops at range and shoots; the others close in on the cart.
    const x = r.archer ? r.side * Math.max(ARCHER_RANGE, r.side * r.x - (r.speed * dt) / 1000) : r.x - (r.side * r.speed * dt) / 1000;
    // A free guard it comes up to, or would walk past, holds it; one that is already past a
    // guard (it slipped by while the guard was busy) is not caught again from behind.
    const ahead = (g: Guard, at: number) => r.side * (at - g.x);
    const guard = guards.find((g) => !held.has(g.id) && ahead(g, r.x) >= -0.001 && ahead(g, x) <= CONTACT);
    if (guard) {
      held.set(guard.id, r.id);
      raiders.push({ ...r, x: guard.x + r.side * CONTACT * 0.6, heldBy: guard.id, blowIn: BLOW_MS });
    } else if (r.side * x <= CART) {
      crates--;
    } else if (r.archer && r.side * x <= ARCHER_RANGE) {
      const shotIn = r.shotIn - dt;
      if (shotIn > 0) raiders.push({ ...r, x, shotIn });
      else {
        crates--;
        shot++;
        // Out of arrows, it slips away.
        if (r.arrows > 1) raiders.push({ ...r, x, shotIn: shotIn + ARROW_MS, arrows: r.arrows - 1 });
      }
    } else {
      raiders.push({ ...r, x });
    }
  }

  const kinds = FOES[c.zone - 1];
  const due = c.spawns.filter((s) => s.at <= t);
  for (const s of due) {
    raiders.push({
      id: nextId++,
      foe: kinds[Math.min(kinds.length - 1, Math.floor(rng() * kinds.length))],
      side: s.side,
      x: s.side,
      speed: (0.17 + 0.06 * rng()) * (s.tough ? 0.85 : 1),
      hp: s.tough ? 2 : 1,
      maxHp: s.tough ? 2 : 1,
      archer: s.archer,
      // The first arrow comes a moment after it stops, so a guard already on the way can stop it.
      shotIn: 1500,
      arrows: QUIVER,
      heldBy: null,
      blowIn: 0,
    });
  }
  crates = Math.max(0, crates);
  return {
    ...c,
    t,
    crates,
    felled,
    shot,
    nextId,
    guards,
    raiders,
    spawns: c.spawns.slice(due.length),
    over: crates === 0 || t >= JOURNEY_MS,
  };
}
