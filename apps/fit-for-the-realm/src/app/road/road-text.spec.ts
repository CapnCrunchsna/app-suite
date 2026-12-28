import { LANDMARKS, MEETINGS } from '@metrum/fit-for-the-realm-content';
import type { JournalEntry, RoadStop } from '@metrum/fit-for-the-realm-data';
import { journalText } from '../shared/journal-text';
import { giftText, hoursText, placesOf, prepShort, prepText, stopText } from './road-text';

const stop = (kind: RoadStop['kind'], ref: string, zone = 1): RoadStop => ({ id: ref, kind, ref, zone });

describe('the road’s stops (§7.8)', () => {
  it('has words for every landmark and every meeting', () => {
    LANDMARKS.forEach((zone, k) => zone.forEach((l, i) => expect(stopText(stop('landmark', `${k + 1}-${i}`))).toMatchObject({ title: l.name, story: l.story })));
    for (const m of MEETINGS) {
      expect(stopText(stop('meeting', m.id))).toMatchObject({ title: m.title, glyph: m.glyph, action: 'Stop and see' });
      for (const c of m.choices) expect(giftText(c.gift)).not.toBe('');
    }
  });

  it('promises a camped hero the walk only once the boss falls', () => {
    expect([giftText({ hours: 24 }), giftText({ hours: 48 }, true)]).toEqual(['Walk a day further, now', 'Walk two days further, once this boss falls']);
  });

  it('says hours as people do', () => {
    expect([1, 3, 24, 27, 48, 57, 75].map(hoursText)).toEqual(['an hour', '3 hours', 'a day', 'a day and 3 hours', 'two days', 'two days and 9 hours', '3 days and 3 hours']);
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
    expect(entry('chest', { tokens: 6, gold: 150, pick: 'rations' })).toBe('Opened a week chest: +6 effort tokens, +150 gold, and rations for two days.');
    expect(entry('chest', { tokens: 6, gold: 150 })).toBe('Opened a week chest: +6 effort tokens, +150 gold.');
  });
});
