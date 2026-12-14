import { BOSS_TELLS, FOES, ZONES } from '@metrum/fit-for-the-realm-content';
import { playRound, startDuel } from '@metrum/fit-for-the-realm-domain';
import { duelFrame, LAST_ROUND_MS, ROUND_MS } from '../fight/duel-frame';
import { blowsToWin, boutFrame, boutMs, boutOf, type Fighter } from './battle';
import { BARE } from './scene';

const fighter = (over: Partial<Fighter> = {}): Fighter => ({ zone: 1, progress: 0.5, power: 45, look: BARE, atBoss: false, ...over });

describe('the fights along the road', () => {
  it('takes fewer blows the stronger the hero, and more the further along the zone', () => {
    expect(blowsToWin(fighter({ power: 90 }))).toBeLessThan(blowsToWin(fighter({ power: 45 })));
    expect(blowsToWin(fighter({ zone: 3, power: 110, progress: 1 }))).toBeGreaterThan(blowsToWin(fighter({ zone: 3, power: 110, progress: 0 })));
    for (const z of ZONES) expect(blowsToWin(fighter({ zone: z.k, power: 1 }))).toBeLessThanOrEqual(8);
  });

  it('runs a bout from the foe coming on to its fall', () => {
    const f = fighter();
    const b = boutOf(7, f);
    expect(FOES[0]).toContain(b.foe);
    expect(boutFrame(7, b, f, 0)).toMatchObject({ foeHealth: 1, foePose: { alpha: 1 } });
    const end = boutFrame(7, b, f, boutMs(b));
    expect(end.foeHealth).toBeCloseTo(0);
    expect(end.foePose.alpha).toBe(0);
    // The same bout, whenever it is asked for.
    expect(boutOf(7, f)).toEqual(b);
  });

  it('stands its ground before a boss', () => {
    const f = fighter({ atBoss: true });
    expect(boutFrame(3, boutOf(3, f), f, 400)).toMatchObject({ scroll: 0, atBoss: true });
  });

  it('has foes and two full sets of distinct tells for every zone', () => {
    expect([FOES.length, BOSS_TELLS.length]).toEqual([ZONES.length, ZONES.length]);
    for (const t of BOSS_TELLS) expect(new Set([...Object.values(t.calm), ...Object.values(t.rage)]).size).toBe(6);
  });
});

describe('the duel, drawn', () => {
  it('shows the damage of a round as it lands, and the boss down at the end', () => {
    const d = playRound({ ...startDuel(1, { power: 55, slots: [] }, () => 0), intent: 'open', boss: 2 }, 'strike', () => 0);
    expect(duelFrame(d, BARE, 0, ROUND_MS / 2).floaters).toMatchObject([{ side: 'foe', text: '−2' }]);
    expect(duelFrame(d, BARE, 0, LAST_ROUND_MS).foePose.alpha).toBeCloseTo(0.25);
  });
});
