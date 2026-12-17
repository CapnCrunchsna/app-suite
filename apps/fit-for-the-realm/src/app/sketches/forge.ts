/**
 * Sketch: the forge (round 6 playtest). A glow sweeps along the bar; strike while it is over
 * the heart of the metal. Five strikes, each faster than the last, make a finish for a piece of
 * gear: a look, never power (§14.4). A playtest sketch, not in the spec (§16): pure, nothing saved.
 */

export type Grade = 'perfect' | 'good' | 'fair' | 'miss';

export interface Forge {
  readonly grades: readonly Grade[];
  /** Sweeps per second, back and forth counting as two. */
  readonly speed: number;
}

export const STRIKES = 5;
const POINTS: Readonly<Record<Grade, number>> = { perfect: 3, good: 2, fair: 1, miss: 0 };

export const startForge = (): Forge => ({ grades: [], speed: 0.8 });

/** Where the glow is, 0–1, `ms` after the strike before. */
export function glowAt(f: Forge, ms: number): number {
  const p = (((ms / 1000) * f.speed) % 2 + 2) % 2;
  return p <= 1 ? p : 2 - p;
}

export function gradeOf(at: number): Grade {
  const off = Math.abs(at - 0.5);
  return off <= 0.03 ? 'perfect' : off <= 0.08 ? 'good' : off <= 0.2 ? 'fair' : 'miss';
}

export function strikeForge(f: Forge, at: number): Forge {
  if (f.grades.length >= STRIKES) return f;
  return { grades: [...f.grades, gradeOf(at)], speed: f.speed * 1.25 };
}

export const forgeScore = (f: Forge): number => f.grades.reduce((sum, g) => sum + POINTS[g], 0);

/** The finish five strikes make, out of 15. */
export function finishOf(score: number): string {
  return score >= 13 ? 'Masterwork' : score >= 9 ? 'Fine' : score >= 5 ? 'Plain' : 'Rough';
}
