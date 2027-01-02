import { BOSS_TELLS } from '@metrum/fit-for-the-realm-content';
import type { JournalEntry } from '@metrum/fit-for-the-realm-data';
import { journalText } from '../shared/journal-text';
import { scoutReport, signRows } from './scout';

describe('the watchtower (§3.5)', () => {
  it('names what the next three bosses will demand, fewer near the end of the road', () => {
    expect(scoutReport(0, 0)).toEqual([]);
    expect(scoutReport(4, 1)).toEqual([
      'Bandit Captain will demand Guard.',
      'The Hollow Knight-Captain will demand Strength and Guard.',
      'Stone Giant will demand Endurance and Strength.',
    ]);
    expect(scoutReport(9, 3)).toEqual(['The Dragon will demand Stamina, Strength and Endurance.']);
    expect(scoutReport(10, 3)).toEqual(['The road is quiet from end to end.']);
  });

  it('learns the first signs at the second level and the second at the third', () => {
    expect(signRows(2, 1)).toEqual([]);
    expect(signRows(2, 2)).toHaveLength(1);
    expect(signRows(2, 2)[0].signs[2]).toEqual({ answer: 'Dodge', sign: BOSS_TELLS[1].calm.heavy });
    expect(signRows(2, 3)[1].signs[0]).toEqual({ answer: 'Strike', sign: BOSS_TELLS[1].rage.open });
    expect(signRows(6, 3)).toEqual([{ when: 'The Hollow Knight-Captain gives no signs', signs: [expect.objectContaining({ answer: 'How it fights' })] }]);
    expect(signRows(11, 3)).toEqual([]);
  });
});

describe('the journal', () => {
  const entry = (kind: string, payload: Record<string, unknown>): string => journalText({ id: 'x', at: '2026-03-01T00:00:00.000Z', kind, payload } as JournalEntry);

  it('tells of relics, festivals, the forge and chest gear, and still reads entries from before them', () => {
    expect(entry('boss_cleared', { zone: 1 })).toBe('Old Boar of the Barley fell. Hearthfield is cleared.');
    expect(entry('boss_cleared', { zone: 1, relic: 'Boar’s Tusk', festivalGold: 20 })).toBe(
      'Old Boar of the Barley fell. Hearthfield is cleared. It left the Boar’s Tusk. The village held a festival: +20 gold.',
    );
    expect(entry('forge', { name: 'Iron Sword', finish: 'masterwork', power: 8, tokens: 0 })).toBe('Forged a Masterwork: Iron Sword is now power 8.');
    expect(entry('forge', { name: 'Iron Sword', finish: 'rough', power: 7, tokens: 1 })).toBe('A rough day at the forge on Iron Sword: +1 effort token.');
    expect(entry('item', { name: 'Fine Boots', power: 5, source: 'chest', equipped: true })).toBe('From a week chest: Fine Boots (power 5), equipped.');
  });
});
