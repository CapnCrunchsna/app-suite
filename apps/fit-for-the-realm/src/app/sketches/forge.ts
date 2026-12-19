/**
 * Sketch: the forge (round 6 playtest, varied after round 7: "needs some slight variation so it
 * isn't all the same"). A glow sweeps along the bar; strike while it is over the heart of the
 * metal. Each of the five heats differs: the heart sits somewhere new, it narrows as the metal
 * is worked, and some heats surge, slow at the ends and quick through the middle. The first heat
 * is always plain, to learn on. Five strikes make a finish for a piece of gear: a look, never
 * power (§14.4). A playtest sketch, not in the spec (§16): pure, nothing saved.
 */

export type Grade = 'perfect' | 'good' | 'fair' | 'miss';

/** One heat of the metal: where its heart is (0–1), how wide (1 is the first heat's), and how the glow moves. */
export interface Heat {
  readonly heart: number;
  readonly width: number;
  readonly surge: boolean;
}

export interface Forge {
  readonly heats: readonly Heat[];
  readonly grades: readonly Grade[];
  /** Sweeps per second, back and forth counting as two. */
  readonly speed: number;
}

export const STRIKES = 5;
const POINTS: Readonly<Record<Grade, number>> = { perfect: 3, good: 2, fair: 1, miss: 0 };

/**
 * The five heats: the first plain and centred, then a new heart each time, narrowing 5% a strike,
 * about half of them surging. Round 8 found the late strikes too hard at 8% and a 25% quicker glow.
 */
export function planHeats(rng: () => number): Heat[] {
  const heats: Heat[] = [{ heart: 0.5, width: 1, surge: false }];
  for (let i = 1; i < STRIKES; i++) {
    heats.push({ heart: 0.25 + 0.5 * rng(), width: Math.round(100 - 5 * i) / 100, surge: rng() < 0.5 });
  }
  return heats;
}

export const startForge = (rng: () => number = Math.random): Forge => ({ heats: planHeats(rng), grades: [], speed: 0.8 });

/** The heat being worked: the next strike's, or the last one's once all five are struck. */
export const heatOf = (f: Forge): Heat => f.heats[Math.min(f.grades.length, f.heats.length - 1)];

/** Where the glow is, 0–1, `ms` after the strike before. */
export function glowAt(f: Forge, ms: number): number {
  const p = (((ms / 1000) * f.speed) % 2 + 2) % 2;
  const linear = p <= 1 ? p : 2 - p;
  return heatOf(f).surge ? (1 - Math.cos(Math.PI * linear)) / 2 : linear;
}

export function gradeOf(at: number, heat: Heat = { heart: 0.5, width: 1, surge: false }): Grade {
  const off = Math.abs(at - heat.heart) / heat.width;
  return off <= 0.03 ? 'perfect' : off <= 0.08 ? 'good' : off <= 0.2 ? 'fair' : 'miss';
}

export function strikeForge(f: Forge, at: number): Forge {
  if (f.grades.length >= STRIKES) return f;
  return { ...f, grades: [...f.grades, gradeOf(at, heatOf(f))], speed: f.speed * 1.15 };
}

export const forgeScore = (f: Forge): number => f.grades.reduce((sum, g) => sum + POINTS[g], 0);

/** The finish five strikes make, out of 15. */
export function finishOf(score: number): string {
  return score >= 13 ? 'Masterwork' : score >= 9 ? 'Fine' : score >= 5 ? 'Plain' : 'Rough';
}
