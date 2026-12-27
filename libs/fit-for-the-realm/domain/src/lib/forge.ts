/**
 * The forge (spec §8.5): once in a week whose goal is reached, the player works one of the hero's
 * items. A glow sweeps along the bar; strike while it is over the heart of the metal. Each of the
 * five heats differs: the heart sits somewhere new, it narrows as the metal is worked, and some
 * heats surge, slow at the ends and quick through the middle. The first is always plain, to learn
 * on. A Masterwork tempers the item once for free; anything less pays a few effort tokens.
 *
 * Pure: randomness is injected and time is the caller's.
 */

import { addDays, type LocalDate } from './dates.js';
import { MAX_TEMPERS } from './gear.js';
import { weekStartOf, type Week } from './weeks.js';

export type Grade = 'perfect' | 'good' | 'fair' | 'miss';
export type Finish = 'masterwork' | 'fine' | 'plain' | 'rough';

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

/** The five heats: the first plain and centred, then a new heart each time, narrowing 5% a strike, about half of them surging. */
export function planHeats(rng: () => number): Heat[] {
  const heats: Heat[] = [{ heart: 0.5, width: 1, surge: false }];
  for (let i = 1; i < STRIKES; i++) {
    heats.push({ heart: 0.25 + 0.5 * rng(), width: Math.round(100 - 5 * i) / 100, surge: rng() < 0.5 });
  }
  return heats;
}

export const startForge = (rng: () => number): Forge => ({ heats: planHeats(rng), grades: [], speed: 0.8 });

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
export function finishOf(score: number): Finish {
  return score >= 13 ? 'masterwork' : score >= 9 ? 'fine' : score >= 5 ? 'plain' : 'rough';
}

/** What a finish pays besides a Masterwork's free temper: the metal saved, in effort tokens. */
export const FORGE_TOKENS: Readonly<Record<Finish, number>> = { masterwork: 0, fine: 3, plain: 2, rough: 1 };

/** An item the smith can still make stronger. */
export const canForge = (item: { readonly tempers: number }): boolean => item.tempers < MAX_TEMPERS;

/**
 * The week whose fire is lit, or null: this week or last, its goal reached and its forge unused, the
 * older first. An older week's fire has gone out.
 */
export function forgeLit(weeks: readonly (Pick<Week, 'weekStart' | 'goal' | 'activeDays'> & { readonly forgedAt: string | null })[], today: LocalDate): LocalDate | null {
  const now = weekStartOf(today);
  const lit = weeks.filter((w) => (w.weekStart === now || w.weekStart === addDays(now, -7)) && w.activeDays >= w.goal && w.forgedAt === null);
  return lit.map((w) => w.weekStart).sort()[0] ?? null;
}
