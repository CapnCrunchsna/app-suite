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

  it('capitalises each word of the hero name, at first run and in Settings', async () => {
    const db = nodeSqliteDb();
    const clock = testClock();
    await migrate(db, clock);
    const game = new GameRepo(db, clock);
    await game.firstRun({ heroName: '  aldric   the bold ', notifyTime: '07:30', placements: {} });
    expect((await game.settings())?.heroName).toBe('Aldric The Bold');
    expect((await game.updateSettings({ heroName: 'mara of the vale' })).heroName).toBe('Mara Of The Vale');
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

describe('GameRepo — reset progress (§11 Settings)', () => {
  it('goes back to the end of first run, keeping the settings and the latest placements', async () => {
    const { db, clock, game } = await setUp();
    await game.updateSettings({ weeklyGoal: 5 });
    await game.place('push', 6);
    for (let i = 1; i <= 4; i++) {
      clock.tick(86_400);
      await game.logSession({ localDate: day(i), trackId: 'walk', tier: 'hard', feel: 'right' });
    }
    clock.tick(5 * 86_400);
    await game.catchUp();
    expect((await game.tracks()).find((t) => t.trackId === 'walk')?.level).toBe(4);
    expect((await game.hero())?.gold).toBeGreaterThan(0);

    await game.resetProgress();

    expect(await game.settings()).toMatchObject({ heroName: 'Aldric', notifyTime: '07:30', weeklyGoal: 5, nextTrackId: 'walk' });
    const levels = Object.fromEntries((await game.tracks()).map((t) => [t.trackId, t.level]));
    expect(levels).toEqual({ walk: 3, push: 6, legs: 3 });
    expect((await game.tracks()).every((t) => t.placedAt !== null)).toBe(true);
    expect((await game.levelChanges('walk')).map((c) => [c.reason, c.toLevel])).toEqual([['placement', 3]]);
    expect(await game.sessions()).toEqual([]);
    expect(await game.journal()).toEqual([]);
    expect(await game.hero()).toMatchObject({ zone: 1, position: 0, gold: 0, tokens: 0, bossesCleared: 0, conditioning: 1120, lastSessionAt: null });
    expect(await db.all('SELECT * FROM weeks')).toEqual([]);

    // Today can be logged again, and the rules start from a fresh window.
    const r = await game.logSession({ localDate: day(4), trackId: 'walk', tier: 'hard', feel: 'right' });
    expect(r.session.levelAtSession).toBe(3);
    expect(r.change).toBeNull();
  });

  it('refuses before first run', async () => {
    const db = nodeSqliteDb();
    const clock = testClock();
    await migrate(db, clock);
    await expect(new GameRepo(db, clock).resetProgress()).rejects.toThrow();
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

  it('gives the promotion outlook from the window, and resets it on a level up', async () => {
    const { game } = await setUp();
    expect(await game.promotionOutlook('push')).toBe(4);
    await game.logSession({ localDate: day(1), trackId: 'push', tier: 'hard', feel: 'right' });
    await game.logSession({ localDate: day(2), trackId: 'push', tier: 'medium', feel: 'right' });
    expect(await game.promotionOutlook('push')).toBe(3);
    for (const d of [3, 4, 5]) await game.logSession({ localDate: day(d), trackId: 'push', tier: 'hard', feel: 'right' });
    expect(await game.promotionOutlook('push')).toBe(4);
  });

  it('T2 c against the database: eases off after four Easy', async () => {
    const { game } = await setUp();
    const tiers = ['easy', 'easy', 'medium', 'easy', 'easy'] as const;
    let last = null;
    for (const [i, tier] of tiers.entries()) last = (await game.logSession({ localDate: day(i + 1), trackId: 'legs', tier, feel: 'right' })).change;
    expect(last).toEqual({ from: 3, to: 2, reason: 'ease_off' });
  });
});

describe('GameRepo — the hero (§7, §8.1)', () => {
  const HOUR = 3600;

  it('logging runs the simulation up to the session, then applies conditioning, tokens and last_session_at', async () => {
    const { clock, game } = await setUp();
    clock.tick(10 * HOUR);
    const r = await game.logSession({ localDate: day(1), trackId: 'walk', tier: 'hard', feel: 'right' });
    expect(r.simulated).toMatchObject({ steps: 10, from: { zone: 1, position: 0 }, to: { zone: 1, position: 1600 } });
    expect(r.rewards).toEqual({ conditioningBefore: 1120, conditioningAfter: 1456, tokens: 3 });
    const hero = await game.hero();
    expect(hero).toMatchObject({ conditioning: 1456, tokens: 3, lastSessionAt: r.session.doneAt, gold: 20 });
    // Ten hours at walk L3 (speed 160), before the session's rewards applied.
    expect(hero?.position).toBe(1600);
    expect((await game.unseenJournal('gold')).map((e) => e.payload)).toEqual([{ amount: 20 }]);
  });

  it('catches up: the Old Boar falls on base 90 at c 1120 (power 60), and the journal records it', async () => {
    const { clock, game } = await setUp();
    clock.tick(72 * HOUR);
    expect((await game.catchUp()).steps).toBe(72);
    expect(await game.hero()).toMatchObject({ zone: 2, frontierZone: 2, bossesCleared: 1, gold: 164 });
    expect((await game.unseenJournal()).map((e) => e.kind)).toEqual(['boss_cleared', 'zone_entered', 'gold']);
    expect((await game.catchUp()).steps).toBe(0);
  });

  it('drains after a month away and retreats, but keeps the cleared boss', async () => {
    const { clock, game } = await setUp();
    await game.logSession({ localDate: day(1), trackId: 'push', tier: 'medium', feel: 'right' });
    clock.tick(30 * 24 * HOUR);
    const r = await game.catchUp();
    expect(r.steps).toBe(720);
    expect(r.events.map((e) => e.kind)).toContain('retreat');
    expect(await game.hero()).toMatchObject({ conditioning: 0, zone: 1, bossesCleared: 1 });
    expect((await game.journal()).map((e) => e.kind)[0]).toBe('gold');
  });

  it('sums equipped gear as power + tempers (fixture rows until Phase 3 drops items)', async () => {
    const { db, game } = await setUp();
    const { session } = await game.logSession({ localDate: day(1), trackId: 'push', tier: 'hard', feel: 'right' });
    const item = (id: string, power: number, tempers: number, equipped: number) =>
      db.run(
        `INSERT INTO items (id, slot, name, rarity, power, tempers, source, session_id, equipped, created_at)
         VALUES (?, 'weapon', 'x', 'common', ?, ?, 'hard', ?, ?, '2026-03-01')`,
        [id, power, tempers, session.id, equipped],
      );
    await item('a', 6, 0, 1);
    await item('b', 4, 1, 1);
    await item('c', 9, 0, 0);
    expect(await game.gear()).toBe(11);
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
