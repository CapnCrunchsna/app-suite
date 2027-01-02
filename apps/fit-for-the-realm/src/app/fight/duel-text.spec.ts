import { BOSS_FIGHTS, BOSS_TELLS } from '@metrum/fit-for-the-realm-content';
import type { Round } from '@metrum/fit-for-the-realm-domain';
import { coaching, costOf, roundText, rulesFor, snowed } from './duel-text';

const round = (r: Partial<Round>): Round => ({ style: 'signs', intent: 'open', move: null, shot: null, answered: 0, right: false, hit: 0, hurt: 0, healed: 0, blocked: false, bossHealed: 0, stolen: false, ...r });

describe('what the duel says (§7.6)', () => {
  it('explains every kind of round a boss uses before the duel', () => {
    BOSS_FIGHTS.forEach((f, i) => expect(rulesFor(i + 1)).toHaveLength(f.styles.length + 1));
    expect(rulesFor(7)[0]).toContain('the crack');
  });

  it('tells how each kind of round went, and what it did to the boss or the charge', () => {
    expect(roundText(round({ move: 'guard', bossHealed: 3 }), 'great')).toBe('That was an opening. Nothing came. It gets some of its health back.');
    expect(roundText(round({ style: 'run', intent: 'quick', move: 'dodge', answered: 2, hurt: 1, stolen: true }), 'great')).toBe('You answer 2, and then that was a quick one. Your charge is gone.');
    expect(roundText(round({ style: 'far', move: 'strike', shot: 'graze' }), 'eye')).toBe('Close. You clip it.');
    expect(roundText(round({ style: 'far', move: 'special', right: true }), 'wind')).toBe('You hit it, step back and find your breath.');
  });

  it('coaches on whatever cost the most hearts', () => {
    expect([costOf(round({ intent: 'heavy' })), costOf(round({ intent: 'quick' })), costOf(round({ style: 'far' }))]).toEqual(['heavy', 'quick', 'far']);
    expect(coaching({ heavy: 1, quick: 0, run: 3, far: 0 })).toContain('runs');
  });

  it('hides one half of a sign at a time, and never the whole', () => {
    for (const { calm, rage } of BOSS_TELLS) {
      for (const sign of [...Object.values(calm), ...Object.values(rage)]) {
        const [a, b] = [snowed(sign, 0), snowed(sign, 1)];
        expect(a.map((p) => p.text).join(' ')).toBe(sign);
        expect([...a, ...b].map((p) => p.hidden)).toEqual([false, true, true, false]);
      }
    }
  });
});
