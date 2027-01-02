import { LANDMARKS, MEETINGS } from '@metrum/fit-for-the-realm-content';
import type { JournalEntry, RoadStop } from '@metrum/fit-for-the-realm-data';
import { journalText } from '../shared/journal-text';
import { powerNote } from '../today/power-text';
import { giftText, goalText, placesOf, prepShort, prepText, questText, stopText } from './road-text';

const stop = (kind: RoadStop['kind'], ref: string, zone = 1): RoadStop => ({ id: ref, kind, ref, zone });

describe('the road’s stops (§7.8)', () => {
  it('has words for every landmark and every meeting', () => {
    LANDMARKS.forEach((zone, k) => zone.forEach((l, i) => expect(stopText(stop('landmark', `${k + 1}-${i}`))).toMatchObject({ title: l.name, story: l.story })));
    for (const m of MEETINGS) {
      expect(stopText(stop('meeting', m.id))).toMatchObject({ title: m.title, glyph: m.glyph, action: 'See the quest' });
      for (const c of m.choices) expect([goalText(c.goal), giftText(c.gift, 1)]).not.toContain('');
    }
  });

  it('says what a quest asks and pays', () => {
    expect([goalText({ count: 2, track: 'push' }), goalText({ count: 1, track: 'walk', hard: true }), goalText({ count: 3, hard: true }), goalText({ count: 3 })]).toEqual([
      '2 Push tasks',
      '1 Hard Walking task',
      '3 Hard tasks, any track',
      '3 tasks, any track',
    ]);
    expect([giftText({ tokens: 4 }, 3), giftText({ gold: 80 }, 3), giftText({ gold: 80 }, 1, 1), giftText({ ward: true }, 1)]).toEqual([
      '4 effort tokens',
      '240 gold',
      '80 gold and 1 effort token',
      'a ward, which turns one blow aside in the next duel',
    ]);
    expect([goalText({ count: 1, track: 'walk', deed: 'cross a bridge' }), goalText({ count: 1, deed: 'do it outdoors' })]).toEqual(['1 Walking task, and cross a bridge', 'Any task, and do it outdoors']);
    expect([giftText({ lesson: true }, 1), giftText({ gear: true }, 1, 1)]).toEqual(['a lesson, which teaches you a duel move or makes one better', 'a fine piece of gear and 1 effort token']);
    expect(questText({ ref: 'miller', choice: 0 })).toMatchObject({ glyph: '🌾', goal: '2 Push tasks' });
  });

  it('says why power rose, or why it didn’t', () => {
    const note = (training: number, reason: 'promote' | 'ease_off' | null, outlook: number | null) =>
      powerNote({ session: { trackId: 'push' }, training, change: reason && { from: 3, to: 4, reason } } as Parameters<typeof powerNote>[0], outlook);
    expect(note(4, null, 2)).toBe('Push is trained 4 of 10 toward its next level.');
    expect(note(8, null, 3)).toBe('Push has all the training this level can hold. Hard days raise the level.');
    expect(note(8, null, null)).toContain('as high as it goes');
    expect(note(0, 'promote', 4)).toBe('Push went up a level.');
    expect(note(0, 'ease_off', 4)).toContain('comes back');
  });

  it('shows which places are visited, waiting and ahead', () => {
    expect(placesOf(1, ['1-0', '2-1'], [stop('landmark', '1-1'), stop('meeting', 'goose')]).map((p) => p.state)).toEqual(['done', 'open', 'ahead']);
  });

  it('says what each preparation does', () => {
    expect(prepText({ kind: 'wound', amount: 2 }, 'The Bog Hag')).toBe('The Bog Hag starts the duel 2 health down.');
    expect([prepText({ kind: 'draught', amount: 1 }, 'x'), prepText({ kind: 'draught', amount: 2 }, 'x')]).toEqual([
      'One more heart in the duel.',
      'One more heart in the duel, and 0.4 seconds longer to answer each sign.',
    ]);
    expect(prepShort({ kind: 'charge', amount: 1 })).toBe('+1 charge');
  });

  it('writes them in the journal', () => {
    const entry = (kind: string, payload: Record<string, unknown>) => journalText({ id: 'x', at: '2026-03-01T00:00:00.000Z', kind, payload } as JournalEntry);
    expect(entry('road_stop', { stop: 'landmark', ref: '1-0', title: 'The Barley Butts', kind: 'wound', amount: 2 })).toBe('Stopped at The Barley Butts, and prepared for the next boss: −2 boss health.');
    expect(entry('road_stop', { stop: 'meeting', ref: 'goose', title: 'A goose in the road', choice: 'Hold your ground' })).toBe('A goose in the road: hold your ground.');
    expect(entry('road_stop', { stop: 'landmark', ref: '1-0', title: 'The Barley Butts' })).toBe('Stopped at The Barley Butts.');
    expect(entry('road_stop', { stop: 'quest', title: 'A cart in the mud', choice: 'Put your shoulder to it', tokens: 4, gold: 0, ward: false })).toBe('A cart in the mud: put your shoulder to it. Paid 4 effort tokens.');
    expect(entry('road_stop', { stop: 'landmark', title: 'The Threshing Floor', kind: 'charge', amount: 2, lesson: true })).toBe('Stopped at The Threshing Floor, and prepared for the next boss: +2 charge. Learned something, too.');
    expect(entry('item', { name: 'Fine Boots', power: 5, source: 'quest', equipped: false })).toBe('Given for a quest: Fine Boots (power 5).');
    expect(entry('chest', { tokens: 6, gold: 150, pick: 'rations' })).toBe('Opened a week chest: +6 effort tokens, +150 gold, and rations for two days.');
    expect(entry('chest', { tokens: 6, gold: 150 })).toBe('Opened a week chest: +6 effort tokens, +150 gold.');
  });
});
