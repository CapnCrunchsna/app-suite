/** What the duel says (spec §7.6). Neutral throughout (§14.6): losing is falling back to camp. */

import { BOSS_FIGHTS, type BossIntent, type FightStyle, type MoveId, type Slot } from '@metrum/fit-for-the-realm-content';
import type { Round } from '@metrum/fit-for-the-realm-domain';

/** What each equipped slot gives in a duel. */
export const DUEL_PERKS: Readonly<Record<Slot, string>> = {
  boots: 'longer to answer',
  weapon: 'a harder hit at an opening, a clean run or a clean shot',
  armor: 'one more heart',
  trinket: 'your move starts part charged',
  shield: 'turns aside the first blow that lands',
};

/** A blow of a run, as it is shown. */
export const BLOWS: Readonly<Record<BossIntent, { readonly name: string; readonly glyph: string }>> = {
  heavy: { name: 'Heavy', glyph: '⬇' },
  quick: { name: 'Quick', glyph: '➤' },
  open: { name: 'Opening', glyph: '✦' },
};

/** A sign seen through (§7.6). */
export const NAMED: Readonly<Record<BossIntent, string>> = {
  heavy: 'A heavy blow: dodge.',
  quick: 'A quick one: guard.',
  open: 'An opening: strike.',
};

/** What is aimed at, for the bosses that keep their distance. */
const SPOTS: Readonly<Record<number, string>> = { 4: 'her lantern', 7: 'the crack', 10: 'the missing scale' };
export const spotName = (zone: number): string => SPOTS[zone] ?? 'the weak spot';

/** How each kind of round is played, for the screen before the duel. */
const RULES: Readonly<Record<FightStyle, (zone: number) => string>> = {
  signs: () => 'It shows a sign of what is coming. Strike at an opening, guard against a quick one, and dodge a heavy blow, which costs two hearts if it lands.',
  run: () => 'It shows a whole run of blows first. Then answer them in order, from memory: dodge a heavy one, guard a quick one, strike at an opening. One slip ends the run and costs a heart.',
  far: (zone) => `It keeps out of reach. Loose as ${spotName(zone)} crosses the mark. A miss costs a heart.`,
};

export function rulesFor(zone: number): string[] {
  const { styles } = BOSS_FIGHTS[zone - 1];
  return [
    ...styles.map((s) => RULES[s](zone)),
    ...(styles.includes('signs') ? ['From half its health its signs change, and sometimes it feints: watch for the sign to turn.'] : ['From half its health it is quicker.']),
  ];
}

/** A boss that fights more than one way, as it changes to this one: only the Dragon. */
export const STYLE_TURNS: Readonly<Record<FightStyle, string>> = {
  far: ' It takes to the air.',
  signs: ' It comes down to the ground. Watch for its signs.',
  run: ' Now it throws everything it has, a whole run at a time.',
};

const SPECIAL: Readonly<Record<MoveId, string>> = {
  great: 'Your great blow lands before it can move.',
  wind: 'You hit it, step back and find your breath.',
  eye: 'You hit it, and for a moment you see exactly what it means to do.',
};

export function roundText(r: Round, move: MoveId): string {
  const said = r.move === 'special' ? SPECIAL[move] : r.blocked ? 'It had you, but the blow was turned aside.' : { signs: signText, run: runText, far: farText }[r.style](r);
  return [said, r.bossHealed ? 'It gets some of its health back.' : '', r.stolen ? 'Your charge is gone.' : ''].filter(Boolean).join(' ');
}

function signText(r: Round): string {
  if (r.move === null) return r.intent === 'open' ? 'An opening, gone before you moved.' : 'Too slow. It caught you standing.';
  switch (r.intent) {
    case 'heavy':
      if (r.move === 'dodge') return 'A heavy blow, and you were not there. You land one back.';
      return r.move === 'guard' ? 'A heavy blow, straight through your guard.' : 'You trade hits, and the heavy blow is the worse half.';
    case 'quick':
      if (r.move === 'guard') return 'A quick one, caught on your guard. You answer it.';
      return r.move === 'dodge' ? 'A quick one: it follows your dodge.' : 'You trade quick hits.';
    case 'open':
      if (r.move === 'strike') return 'An opening, and you took it. A clean hit.';
      return r.move === 'guard' ? 'That was an opening. Nothing came.' : 'That was an opening. You rolled past it.';
  }
}

function runText(r: Round): string {
  if (r.right) return 'The whole run, answered. It leaves itself wide open.';
  const was = { heavy: 'a heavy one', quick: 'a quick one', open: 'an opening' }[r.intent];
  const got = r.answered ? `You answer ${r.answered}, and then` : 'The first catches you:';
  return r.move === null ? `${got} you are too slow. That was ${was}.` : `${got} that was ${was}.`;
}

function farText(r: Round): string {
  if (r.shot === null) return 'You wait too long, and it finds you first.';
  return { clean: 'Right on the mark. It reels.', graze: 'Close. You clip it.', miss: 'Wide, and it makes you pay for it.' }[r.shot];
}

/** What cost a heart: a blow of a sign, or a whole round of another kind. */
export type Cost = 'heavy' | 'quick' | 'run' | 'far';
export const costOf = (r: Round): Cost => (r.style === 'signs' ? (r.intent === 'heavy' ? 'heavy' : 'quick') : r.style);

const TIPS: Readonly<Record<Cost, string>> = {
  heavy: 'Its heavy blows cost you most. Dodge those.',
  quick: 'Its quick ones cost you most. Guard against those.',
  run: 'Its runs cost you most. Say the blows to yourself as they are shown.',
  far: 'Your misses cost you most. Let it cross once, and take the next.',
};

/** The one thing to change next time: whatever cost the most hearts. */
export function coaching(lost: Readonly<Record<Cost, number>>): string {
  const worst = (Object.keys(TIPS) as Cost[]).reduce((a, b) => (lost[b] > lost[a] ? b : a));
  return TIPS[worst];
}

/** Half of a sign, by words, hidden by the snow: the second half first, then the first. */
export function snowed(sign: string, side: 0 | 1): { readonly text: string; readonly hidden: boolean }[] {
  const words = sign.split(' ');
  const half = Math.ceil(words.length / 2);
  return [
    { text: words.slice(0, half).join(' '), hidden: side === 1 },
    { text: words.slice(half).join(' '), hidden: side === 0 },
  ];
}
