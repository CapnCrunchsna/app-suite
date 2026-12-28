import { ITEM_NAMES, ZONES, type Slot } from '@metrum/fit-for-the-realm-content';
import type { Demand, Hero, JournalEntry } from '@metrum/fit-for-the-realm-data';
import { fellOn, lookAt, nextGoal } from './road';
import { bandOf } from './scene';

const hero = (over: Partial<Hero>): Hero => ({
  conditioning: 1120,
  lastSessionAt: null,
  zone: 1,
  position: 0,
  frontierZone: 1,
  bossesCleared: 0,
  bossBlockedK: null,
  gold: 0,
  tokens: 0,
  wornRelic: null,
  bankedHours: 0,
  simAt: '2026-03-01T00:00:00.000Z',
  ...over,
});

const found = (at: string, slot: Slot, name: string, equipped = true): JournalEntry => ({ id: at, at, kind: 'item', payload: { slot, name, equipped } });

describe('nextGoal', () => {
  it('names the next unbeaten boss, its floor, the walk left and the power still to gain', () => {
    // Walk L2: 140 milli-leagues an hour, so 10000 takes 71.4 hours.
    expect(nextGoal(hero({}), 40, 2)).toMatchObject({ boss: 'Old Boar of the Barley', floor: 10, note: 'Gets there in about 3 days. 15 more power to face it.', ready: false });
  });

  it('says so when a stop on the road has walked the hero all the way there', () => {
    expect(nextGoal(hero({ position: 10000 }), 60, 2)?.note).toBe('Gets there within the hour. Strong enough to face it.');
  });

  it('says how short a camped hero is, and gives no walk after a retreat', () => {
    expect(nextGoal(hero({ zone: 2, bossesCleared: 1, position: 12000, bossBlockedK: 2 }), 80, 2)?.note).toBe('Camped at the gate, 20 power short.');
    expect(nextGoal(hero({ zone: 1, bossesCleared: 1 }), 45, 2)).toMatchObject({ boss: 'The Bracken Wolf', note: '55 more power to face it.' });
  });

  it('is ready only once the hero is camped there with the power', () => {
    expect(nextGoal(hero({}), 60, 2)).toMatchObject({ ready: false, note: 'Gets there in about 3 days. Strong enough to face it.' });
    expect(nextGoal(hero({ position: 10000, bossBlockedK: 1 }), 54, 2)?.ready).toBe(false);
    expect(nextGoal(hero({ position: 10000, bossBlockedK: 1 }), 55, 2)).toMatchObject({ ready: true, note: 'You are strong enough. It waits for you.' });
  });

  it('waits on what the boss demands as well as power (§7.7)', () => {
    const legs = (level: number): Demand => ({ trackId: 'legs', stat: 'Endurance', target: 4, level, met: level >= 4, hardDays: level >= 4 ? null : 2 });
    const camped = hero({ position: 10000, bossBlockedK: 1 });
    expect(nextGoal(camped, 60, 2, [legs(3)])).toMatchObject({ ready: false, note: 'Camped at the gate. It demands more Endurance.', needs: [legs(3)] });
    expect(nextGoal(camped, 50, 2, [legs(3)])?.note).toBe('Camped at the gate, 5 power short. It demands more Endurance.');
    expect(nextGoal(hero({}), 60, 2, [legs(3)])?.note).toBe('Gets there in about 3 days. Strong enough to face it. It demands more Endurance.');
    expect(nextGoal(camped, 60, 2, [legs(4)])).toMatchObject({ ready: true, note: 'You are strong enough. It waits for you.' });
  });

  it('is null once the Dragon has fallen', () => {
    expect(nextGoal(hero({ zone: 10, bossesCleared: ZONES.length }), 2000, 2)).toBeNull();
  });
});

describe('the hero as they were', () => {
  it('reads the band of every §3.4 name, whatever its rarity', () => {
    for (const [slot, names] of Object.entries(ITEM_NAMES)) names.forEach((n, i) => expect(bandOf(slot as Slot, `Fine ${n}`)).toBe(i));
  });

  it('wears the newest equipped find per slot up to that moment', () => {
    const journal = [
      found('2026-03-01', 'weapon', 'Wooden Sword'),
      found('2026-03-03', 'weapon', 'Fine Iron Sword'),
      found('2026-03-04', 'weapon', 'Steel Longsword', false),
      found('2026-03-09', 'boots', 'Worn Boots'),
    ];
    expect(lookAt(journal, '2026-03-02')).toMatchObject({ weapon: 0, boots: null });
    expect(lookAt(journal, '2026-03-05')).toMatchObject({ weapon: 1, boots: null });
    expect(lookAt(journal, '2026-03-10')).toMatchObject({ weapon: 1, boots: 0, shield: null });
  });

  it('dates each boss from the journal', () => {
    expect(fellOn([{ id: 'a', at: '2026-03-02', kind: 'boss_cleared', payload: { zone: 1 } }]).get(1)).toBe('2026-03-02');
  });
});
