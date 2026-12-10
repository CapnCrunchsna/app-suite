import { nodeSqliteDb, testClock } from '@metrum/shared-sqlite/testing';
import { DayAlreadyLoggedError, GameRepo } from './game.js';
import { migrate } from './migrations.js';

async function setUp(placements = { walk: 3, push: 3, legs: 3 }) {
  const db = nodeSqliteDb();
  const clock = testClock();
  await migrate(db, clock);
  const game = new GameRepo(db, clock);
  await game.firstRun({ heroName: 'Aldric', notifyTime: '07:30', placements });
  return { db, clock, game };
}

const day = (n: number) => `2026-03-${String(n).padStart(2, '0')}`;

describe('GameRepo — first run and placement (§5.3, §11)', () => {
  it('writes settings, hero, the three starting tracks and their placement rows', async () => {
    const { db, game } = await setUp({ walk: 0, push: 5, legs: 99 });
    expect(await game.settings()).toMatchObject({ heroName: 'Aldric', notifyTime: '07:30', weeklyGoal: 3, nextTrackId: 'walk' });
    const levels = Object.fromEntries((await game.tracks()).map((t) => [t.trackId, t.level]));
    expect(levels).toEqual({ walk: 1, push: 5, legs: 11 });
    expect(await db.all('SELECT id FROM hero')).toHaveLength(1);
    expect((await game.levelChanges('push')).map((c) => c.reason)).toEqual(['placement']);
  });

  it('refuses a second first run', async () => {
    const { game } = await setUp();
    await expect(game.firstRun({ heroName: 'x', notifyTime: '08:00', placements: {} })).rejects.toThrow();
  });

  it('places "None of these yet" at 1, and redoing placement writes another row', async () => {
    const { game } = await setUp({ walk: 3, push: null as unknown as number, legs: 3 });
    expect((await game.tracks()).find((t) => t.trackId === 'push')?.level).toBe(1);
    expect(await game.place('push', 6)).toBe(6);
    expect((await game.levelChanges('push')).map((c) => c.toLevel)).toEqual([1, 6]);
  });
});

describe('GameRepo — logging (§5.4, §6.2)', () => {
  it('stores the rung snapshot, advances the rotation, and allows one session a day', async () => {
    const { game } = await setUp();
    const r = await game.logSession({ localDate: day(1), trackId: 'walk', tier: 'hard', feel: 'right' });
    expect(r.session).toMatchObject({ rungIndex: 4, levelAtSession: 3 });
    expect(r.nextTrackId).toBe('push');
    await expect(game.logSession({ localDate: day(1), trackId: 'push', tier: 'easy', feel: 'right' })).rejects.toBeInstanceOf(
      DayAlreadyLoggedError,
    );
  });

  it('a swapped track leaves the head where it was', async () => {
    const { game } = await setUp();
    expect((await game.logSession({ localDate: day(1), trackId: 'legs', tier: 'easy', feel: 'right' })).nextTrackId).toBe('walk');
  });

  it('T2 e against the database: promotes after the 4th Hard, and the window resets', async () => {
    const { game } = await setUp();
    const feels = ['right', 'right', 'right', 'much', 'much'] as const;
    const changes = [];
    for (const [i, feel] of feels.entries()) {
      changes.push((await game.logSession({ localDate: day(i + 1), trackId: 'push', tier: 'hard', feel })).change);
    }
    expect(changes).toEqual([null, null, null, { from: 3, to: 4, reason: 'promote' }, null]);
    expect((await game.tracks()).find((t) => t.trackId === 'push')?.level).toBe(4);
  });

  it('T2 c against the database: eases off after four Easy', async () => {
    const { game } = await setUp();
    const tiers = ['easy', 'easy', 'medium', 'easy', 'easy'] as const;
    let last = null;
    for (const [i, tier] of tiers.entries()) last = (await game.logSession({ localDate: day(i + 1), trackId: 'legs', tier, feel: 'right' })).change;
    expect(last).toEqual({ from: 3, to: 2, reason: 'ease_off' });
  });
});

describe('GameRepo — comeback (§6.4, T3)', () => {
  it('applies at ≥ 10 days, once per gap, and a Medium returns the level', async () => {
    const { game } = await setUp();
    await game.logSession({ localDate: '2026-01-01', trackId: 'walk', tier: 'medium', feel: 'right' });
    expect(await game.applyComeback('2026-01-10')).toBe(false);
    expect(await game.applyComeback('2026-01-11')).toBe(true);
    expect(await game.applyComeback('2026-01-11')).toBe(false);
    expect((await game.tracks()).map((t) => [t.trackId, t.level, t.comebackPending])).toEqual([
      ['walk', 2, true],
      ['push', 2, true],
      ['legs', 2, true],
    ]);
    expect(await game.unseenJournal('comeback')).toHaveLength(1);

    const r = await game.logSession({ localDate: '2026-01-11', trackId: 'push', tier: 'medium', feel: 'right' });
    expect(r.change).toEqual({ from: 2, to: 3, reason: 'comeback_return' });
  });

  it('leaves a track at rung 1 alone and does not set it pending', async () => {
    const { game } = await setUp({ walk: 1, push: 3, legs: 3 });
    await game.logSession({ localDate: '2026-01-01', trackId: 'walk', tier: 'easy', feel: 'right' });
    await game.applyComeback('2026-01-20');
    expect((await game.tracks()).find((t) => t.trackId === 'walk')).toMatchObject({ level: 1, comebackPending: false });
  });
});
