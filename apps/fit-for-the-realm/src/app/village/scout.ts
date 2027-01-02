/** What the watchtower tells (spec §3.5): the next bosses' demands, then the next boss's signs. */

import { BOSS_FIGHTS, BOSS_TELLS, TRACKS, ZONES, type BossIntent } from '@metrum/fit-for-the-realm-content';

/** How many bosses ahead it sees. */
export const SEES_AHEAD = 3;

const ANSWERS: readonly (readonly [BossIntent, string])[] = [
  ['open', 'Strike'],
  ['quick', 'Guard'],
  ['heavy', 'Dodge'],
];

const list = (words: readonly string[]): string =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;

/** "The Bracken Wolf will demand Stamina.", for each of the next three bosses. */
export function scoutReport(bossesCleared: number, sight: number): string[] {
  if (sight < 1) return [];
  const ahead = ZONES.slice(bossesCleared, bossesCleared + SEES_AHEAD);
  if (!ahead.length) return ['The road is quiet from end to end.'];
  return ahead.map((z) => `${z.boss} will demand ${list(z.demands.map((id) => TRACKS[id].stat))}.`);
}

export interface SignSet {
  readonly when: string;
  readonly signs: readonly { readonly answer: string; readonly sign: string }[];
}

/**
 * Boss `zone`'s signs by the answer each wants: the first set from the second level, both from the third. Of a
 * boss that gives none, how it fights instead (§7.6).
 */
export function signRows(zone: number, sight: number): SignSet[] {
  const tells = BOSS_TELLS[zone - 1];
  if (!tells || sight < 2) return [];
  const boss = ZONES[zone - 1].boss;
  const { styles, known } = BOSS_FIGHTS[zone - 1];
  if (!styles.includes('signs')) return [{ when: `${boss} gives no signs`, signs: [{ answer: 'How it fights', sign: known }] }];
  const set = (when: string, of: Readonly<Record<BossIntent, string>>): SignSet => ({ when, signs: ANSWERS.map(([intent, answer]) => ({ answer, sign: of[intent] })) });
  const first = set(`${boss}'s signs`, tells.calm);
  return sight < 3 ? [first] : [first, set('Once it is hurt', tells.rage)];
}
