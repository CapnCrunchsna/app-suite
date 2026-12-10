/**
 * Golden tests T1–T3 (fit-for-the-realm-spec.md §15). The numbers are the spec's; if one
 * of these fails, the code is wrong, not the test.
 */

import type { TrackId } from '@metrum/fit-for-the-realm-content';
import {
  addDays,
  availableTracks,
  comebackDue,
  daysBetween,
  evaluateScaling,
  headAfterSession,
  levelAt,
  mirrorSentence,
  offersFor,
  placementLevel,
  rungLabelAt,
  type LevelChange,
  type Tier,
  type Feel,
  type WindowSession,
} from './index.js';

const label = (trackId: TrackId, level: number) => offersFor(trackId, level).map((o) => rungLabelAt(trackId, o.rungIndex));

describe('T1 — offers', () => {
  it('walk at L 3 offers 10, 12, 15', () => {
    expect(label('walk', 3)).toEqual(['10 min', '12 min', '15 min']);
  });

  it('walk at the ceiling (L 12) offers 45, 50, 60', () => {
    expect(label('walk', 12)).toEqual(['45 min', '50 min', '60 min']);
  });

  it('placement clamps into [1, len - 2], and "None" gives 1', () => {
    expect(placementLevel('walk', 0)).toBe(1);
    expect(placementLevel('walk', 13)).toBe(12);
    expect(placementLevel('walk', null)).toBe(1);
  });

  it('labels variants, units and sides', () => {
    expect(label('push', 5)).toEqual(['5 incline push-ups', '8 incline push-ups', '12 incline push-ups']);
    expect(rungLabelAt('legs', 9)).toBe('5 split squats per side');
    expect(rungLabelAt('core', 3)).toBe('15 s plank');
  });
});

/** Feeds sessions one at a time, as logging does: the window resets on every change. */
function play(
  trackId: TrackId,
  start: number,
  sessions: readonly [Tier, Feel][],
  pending = false,
): { level: number; changes: { after: number; change: LevelChange }[] } {
  let level = start;
  let comebackPending = pending;
  let window: WindowSession[] = [];
  const changes: { after: number; change: LevelChange }[] = [];
  sessions.forEach(([tier, feel], i) => {
    window = [{ tier, feel }, ...window];
    const change = evaluateScaling(trackId, level, window, comebackPending);
    if (change) {
      changes.push({ after: i + 1, change });
      level = change.to;
      window = [];
      comebackPending = false;
    }
  });
  return { level, changes };
}

describe('T2 — scaling', () => {
  it('a: promotes to 4 after the 5th, not before', () => {
    const r = play('push', 3, [['hard', 'right'], ['hard', 'right'], ['medium', 'right'], ['hard', 'much'], ['hard', 'right']]);
    expect(r.changes).toEqual([{ after: 5, change: { from: 3, to: 4, reason: 'promote' } }]);
  });

  it('b: fast-tracks to 4 after the 3rd', () => {
    const r = play('push', 3, [['hard', 'easy'], ['hard', 'easy'], ['hard', 'easy']]);
    expect(r.changes).toEqual([{ after: 3, change: { from: 3, to: 4, reason: 'fast_track' } }]);
  });

  it('c: eases off to 2 after the 5th', () => {
    const r = play('push', 3, [['easy', 'right'], ['easy', 'right'], ['medium', 'right'], ['easy', 'right'], ['easy', 'right']]);
    expect(r.changes).toEqual([{ after: 5, change: { from: 3, to: 2, reason: 'ease_off' } }]);
  });

  it('d: eases off to 2 after the 3rd', () => {
    const r = play('push', 3, [['medium', 'much'], ['easy', 'right'], ['medium', 'much']]);
    expect(r.changes).toEqual([{ after: 3, change: { from: 3, to: 2, reason: 'ease_off' } }]);
  });

  it('e: promotes after the 4th, and the 5th (fresh window at L 4) changes nothing', () => {
    const r = play('push', 3, [['hard', 'right'], ['hard', 'right'], ['hard', 'right'], ['hard', 'much'], ['hard', 'much']]);
    expect(r.changes).toEqual([{ after: 4, change: { from: 3, to: 4, reason: 'promote' } }]);
    expect(r.level).toBe(4);
  });

  it('f: at L 1, four Easy stay at 1 and write nothing', () => {
    const r = play('push', 1, [['easy', 'right'], ['easy', 'right'], ['easy', 'right'], ['easy', 'right']]);
    expect(r.changes).toEqual([]);
    expect(r.level).toBe(1);
  });

  it('g: three Hard rated "Too much" then one "About right" does not promote', () => {
    const r = play('push', 3, [['hard', 'much'], ['hard', 'much'], ['hard', 'much'], ['hard', 'right']]);
    expect(r.changes).toEqual([]);
  });

  it('only the 6 most recent sessions count', () => {
    const w: WindowSession[] = [
      ...Array.from({ length: 3 }, (): WindowSession => ({ tier: 'medium', feel: 'right' })),
      ...Array.from({ length: 3 }, (): WindowSession => ({ tier: 'easy', feel: 'right' })),
      { tier: 'easy', feel: 'right' },
    ];
    expect(evaluateScaling('push', 3, w, false)).toBeNull();
  });

  it('a promotion at the ceiling has no effect', () => {
    expect(play('walk', 12, [['hard', 'easy'], ['hard', 'easy'], ['hard', 'easy']]).changes).toEqual([]);
  });
});

describe('T3 — comeback and rotation', () => {
  it('comes back at ≥ 10 days, once per gap', () => {
    expect(comebackDue('2026-01-01', '2026-01-10', false)).toBe(false);
    expect(comebackDue('2026-01-01', '2026-01-11', false)).toBe(true);
    expect(comebackDue('2026-01-01', '2026-01-11', true)).toBe(false);
    expect(comebackDue(null, '2026-01-11', false)).toBe(false);
  });

  it('a Medium rated "About right" while pending returns the level', () => {
    expect(play('push', 4, [['medium', 'right']], true).changes).toEqual([
      { after: 1, change: { from: 4, to: 5, reason: 'comeback_return' } },
    ]);
    expect(play('push', 4, [['easy', 'right']], true).changes).toEqual([]);
    expect(play('push', 4, [['hard', 'much']], true).changes).toEqual([]);
  });

  const three = availableTracks(
    (['walk', 'push', 'legs'] as const).map((trackId) => ({ trackId, unlocked: true, placed: true })),
    [],
  );

  it('completing the due track advances, wrapping around', () => {
    expect(three).toEqual(['walk', 'push', 'legs']);
    expect(headAfterSession('legs', 'legs', three)).toBe('walk');
    expect(headAfterSession('walk', 'walk', three)).toBe('push');
  });

  it('completing a swapped track leaves the head', () => {
    expect(headAfterSession('legs', 'push', three)).toBe('legs');
  });

  it('skips tracks that are locked, unplaced or need missing equipment', () => {
    const states = [
      { trackId: 'walk' as const, unlocked: true, placed: true },
      { trackId: 'push' as const, unlocked: true, placed: false },
      { trackId: 'mobility' as const, unlocked: false, placed: false },
    ];
    expect(availableTracks(states, [])).toEqual(['walk']);
  });
});

describe('dates', () => {
  it('adds and counts calendar days across month ends', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
  });
});

describe('progress mirror', () => {
  const changes = [
    { at: '2026-01-01T12:00:00.000Z', to: 2 },
    { at: '2026-02-01T12:00:00.000Z', to: 4 },
  ];

  it('reads the level in force at an instant, or the placement level', () => {
    expect(levelAt(changes, '2026-01-15T00:00:00.000Z')).toEqual({ level: 2, sincePlacement: false });
    expect(levelAt(changes, '2025-12-01T00:00:00.000Z')).toEqual({ level: 2, sincePlacement: true });
  });

  it('compares the old Hard with today’s Easy', () => {
    expect(mirrorSentence('walk', { level: 2, sincePlacement: false }, 4)).toBe(
      '8 weeks ago, your Hard walking was 12 min. Today your Easy is 12 min, and your Medium 15 min.',
    );
  });
});
