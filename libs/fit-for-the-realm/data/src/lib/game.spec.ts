import { nodeSqliteDb, testClock } from '@metrum/shared-sqlite/testing';
import { hardDrop, heroPower, seededRng } from '@metrum/fit-for-the-realm-domain';
import { CannotBuildError, CannotFightError, CannotForgeError, CannotLetGoError, CannotRestoreError, CannotStopError, CannotTemperError, DayAlreadyLoggedError, GameRepo } from './game.js';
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

/** Raises a track's level by hand, as promotions would, so a boss's demand (§7.7) is met. */
const setLevel = (db: Awaited<ReturnType<typeof setUp>>['db'], trackId: string, level: number) =>
  db.run('UPDATE track_state SET level = ? WHERE track_id = ?', [level, trackId]);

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
    await game.place('push', 6);
    // Sunday 1 March, then Monday to Wednesday: two played weeks.
    for (let i = 1; i <= 4; i++) {
      clock.tick(86_400);
      await game.logSession({ localDate: day(i), trackId: 'walk', tier: 'hard', feel: 'right' });
    }
    clock.tick(5 * 86_400);
    await game.catchUp();
    expect((await game.tracks()).find((t) => t.trackId === 'walk')?.level).toBe(4);
    expect((await game.hero())?.gold).toBeGreaterThan(0);
    // Four Hard sessions and a promotion: five boots.
    expect(await game.items()).toHaveLength(5);
    // The week of 2 March met its goal of 3: a chest. Two played weeks: mobility unlocks.
    expect((await game.closeWeeks(day(10))).unlocked).toEqual(['mobility']);
    await game.openChest(day(2));
    await game.place('mobility', 2);
    await game.updateSettings({ weeklyGoal: 5 });

    await game.resetProgress();

    expect(await game.items()).toEqual([]);
    expect(await game.gear()).toBe(0);
    expect(await game.settings()).toMatchObject({ heroName: 'Aldric', notifyTime: '07:30', weeklyGoal: 5, nextTrackId: 'walk' });
    const levels = Object.fromEntries((await game.tracks()).map((t) => [t.trackId, t.level]));
    expect(levels).toEqual({ walk: 3, push: 6, legs: 3 });
    expect(await game.available()).toEqual(['walk', 'push', 'legs']);
    expect(await db.all('SELECT goal_exceed_run, weeks_closed_through FROM settings')).toEqual([{ goal_exceed_run: 0, weeks_closed_through: null }]);
    // Nothing earned comes back: the rollover after a reset finds no played weeks.
    expect(await game.closeWeeks(day(10))).toEqual({ closed: [], unlocked: [] });
    expect(await game.chests()).toEqual([]);
    expect((await game.tracks()).every((t) => t.placedAt !== null)).toBe(true);
    expect((await game.levelChanges('walk')).map((c) => [c.reason, c.toLevel])).toEqual([['placement', 3]]);
    expect(await game.sessions()).toEqual([]);
    expect(await game.journal()).toEqual([]);
    expect(await game.road()).toEqual({ waiting: [], seen: [], preparations: [], quests: [], wardWasted: null });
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

describe('GameRepo — the village (§3.5)', () => {
  it('raises a building a level at a time, for its gold, and never touches power', async () => {
    const { db, game } = await setUp();
    expect(await game.village()).toEqual([]);
    await db.run('UPDATE hero SET gold = 130 WHERE id = 1');
    const power = async () => heroPower(0, await game.gear(), (await game.hero())?.conditioning ?? 0);
    const before = await power();

    await expect(game.build('smithy')).rejects.toThrow(CannotBuildError);
    expect(await game.build('well')).toMatchObject({ built: { buildingId: 'well' }, gold: 80 });
    await expect(game.build('well')).rejects.toThrow('costs 200 gold');
    await expect(game.build('bakery')).rejects.toThrow('costs 120 gold');
    await db.run('UPDATE hero SET gold = 200 WHERE id = 1');
    expect((await game.build('bakery')).gold).toBe(80);
    expect((await game.village()).map((b) => b.buildingId)).toEqual(['well', 'bakery']);
    expect(await power()).toBe(before);
    expect((await game.hero())?.gold).toBe(80);

    await db.run('UPDATE hero SET gold = 1000 WHERE id = 1');
    expect(await game.build('well')).toMatchObject({ built: { buildingId: 'well', level: 2 }, gold: 800 });
    expect(await game.build('well')).toMatchObject({ built: { level: 3 }, gold: 50 });
    await expect(game.build('well')).rejects.toThrow('as good as it gets');
    expect((await game.village()).map((b) => [b.buildingId, b.level])).toEqual([['well', 3], ['bakery', 1]]);
    expect(await game.boons()).toMatchObject({ graceDays: 3, conditioningPct: 10, hearts: 0 });
  });

  it('makes sessions and tempers worth more, and holds the drain back', async () => {
    const { db, clock, game } = await setUp();
    await db.run('UPDATE hero SET gold = 5000 WHERE id = 1');
    for (const id of ['well', 'bakery', 'smithy', 'tavern'] as const) await game.build(id);
    const left = (await game.hero())?.gold ?? 0;
    const r = await game.logSession({ localDate: day(1), trackId: 'walk', tier: 'hard', feel: 'right' });
    // 336 and a tenth more.
    expect(r.rewards).toEqual({ conditioningBefore: 1120, conditioningAfter: 1490, tokens: 3, gold: 0 });
    expect(await game.hero()).toMatchObject({ gold: left, tokens: 3 });
    // One token off: 2, all of it given back when the item goes.
    expect((await game.temper(r.drops[0].item.id)).tokens).toBe(1);
    expect((await game.items())[0]).toMatchObject({ tempers: 1, tokensSpent: 2 });
    // Fresh through the fourth day.
    clock.tick(96 * 3600);
    await game.catchUp();
    expect((await game.hero())?.conditioning).toBe(1490);
    // Simulated hours start on the minute the game began, a little before the session.
    clock.tick(2 * 3600);
    await game.catchUp();
    expect((await game.hero())?.conditioning).toBe(1480);
  });
});

describe('GameRepo — relics (§3.6)', () => {
  it('a boss leaves its relic, worn if the hero has none, with festival gold from the village', async () => {
    const { db, clock, game } = await setUp();
    await db.run('UPDATE hero SET gold = 200 WHERE id = 1');
    await game.build('well');
    await game.build('bakery');
    expect((await game.hero())?.wornRelic).toBeNull();
    await expect(game.wearRelic(1)).rejects.toThrow();
    clock.tick(72 * 3600);
    await game.catchUp();
    await setLevel(db, 'legs', 4);
    const before = (await game.hero())?.gold ?? 0;
    const won = await game.defeatBoss(1);
    expect(won).toMatchObject({ relic: { zone: 1, worn: true }, festivalGold: 20, hero: { wornRelic: 1, gold: before + 20 } });
    expect((await game.journalOf(['boss_cleared']))[0].payload).toEqual({ zone: 1, relic: 'Boar’s Tusk', festivalGold: 20 });
    expect((await game.boons()).hearts).toBe(1);

    await game.wearRelic(null);
    expect((await game.boons()).hearts).toBe(0);
    await expect(game.wearRelic(2)).rejects.toThrow();
    await db.run('UPDATE hero SET bosses_cleared = 2 WHERE id = 1');
    await game.wearRelic(2);
    expect(await game.boons()).toMatchObject({ hearts: 0, graceDays: 2 });
  });
});

describe('GameRepo — the forge (§8.5)', () => {
  // 2 March 2026 is a Monday.
  async function week() {
    const s = await setUp();
    const items = [];
    for (let i = 2; i <= 4; i++) {
      s.clock.tick(86_400);
      items.push((await s.game.logSession({ localDate: day(i), trackId: 'walk', tier: 'hard', feel: 'much' })).drops[0].item);
    }
    return { ...s, item: items[2] };
  }

  it('needs a smithy and a week at its goal; a Masterwork tempers for free, once', async () => {
    const { db, game, item } = await week();
    expect(await game.forge(day(4))).toBeNull();
    await expect(game.useForge(item.id, 'masterwork', day(4))).rejects.toThrow(CannotForgeError);
    await db.run('UPDATE hero SET gold = 250, tokens = 0 WHERE id = 1');
    await game.build('smithy');
    expect(await game.forge(day(4))).toBe(day(2));

    const gear = await game.gear();
    expect(await game.useForge(item.id, 'masterwork', day(4))).toMatchObject({ item: { tempers: 1, tokensSpent: 0 }, tokens: 0 });
    expect(await game.gear()).toBe(gear + (item.equipped ? 1 : 0));
    expect((await game.journalOf(['forge']))[0].payload).toMatchObject({ name: item.name, finish: 'masterwork', power: item.power + 1 });
    expect(await game.forge(day(4))).toBeNull();
    await expect(game.useForge(item.id, 'masterwork', day(4))).rejects.toThrow(CannotForgeError);
  });

  it('any other finish pays tokens and leaves the item as it was; a fully tempered item is refused', async () => {
    const { db, game, item } = await week();
    await db.run('UPDATE hero SET gold = 250, tokens = 0 WHERE id = 1');
    await game.build('smithy');
    await db.run('UPDATE items SET tempers = 5 WHERE id = ?', [item.id]);
    await expect(game.useForge(item.id, 'fine', day(4))).rejects.toThrow(CannotForgeError);
    await db.run('UPDATE items SET tempers = 0 WHERE id = ?', [item.id]);
    expect(await game.useForge(item.id, 'fine', day(4))).toMatchObject({ item: { tempers: 0 }, tokens: 3 });
    expect((await game.hero())?.tokens).toBe(3);
  });
});

describe('GameRepo — export and delete all (§11 Settings)', () => {
  it('exports every table, and delete all leaves an empty game that first run can start again', async () => {
    const { db, clock, game } = await setUp();
    clock.tick(86_400);
    await game.logSession({ localDate: day(2), trackId: 'walk', tier: 'hard', feel: 'right' });
    await db.run('UPDATE hero SET gold = 60 WHERE id = 1');
    await game.build('well');

    const dump = await game.exportAll();
    expect(dump.app).toBe('fit-for-the-realm');
    expect(Object.keys(dump.tables)).toEqual(['settings', 'track_state', 'sessions', 'level_changes', 'hero', 'items', 'journal', 'weeks', 'village', 'boss_demands', 'road_stops', 'preparations', 'duel_moves']);
    expect(dump.tables.settings).toEqual([expect.objectContaining({ hero_name: 'Aldric' })]);
    expect(dump.tables.sessions).toHaveLength(1);
    expect(dump.tables.village).toEqual([expect.objectContaining({ building_id: 'well' })]);
    expect(JSON.parse(JSON.stringify(dump))).toEqual(dump);

    await game.deleteAll();
    expect(await game.settings()).toBeNull();
    expect(await game.hero()).toBeNull();
    for (const rows of Object.values((await game.exportAll()).tables)) expect(rows).toEqual([]);
    await game.firstRun({ heroName: 'Mara', notifyTime: '08:00', placements: { walk: 2 } });
    expect((await game.settings())?.heroName).toBe('Mara');
  });

  it('restores an export into another game whole, and an older one with defaults for what it lacks', async () => {
    const one = await setUp();
    one.clock.tick(86_400);
    await one.game.logSession({ localDate: day(2), trackId: 'walk', tier: 'hard', feel: 'right' });
    await one.db.run('UPDATE hero SET lessons = 1');
    await one.game.learnMove('wind');
    const dump = JSON.parse(JSON.stringify(await one.game.exportAll()));
    const two = await setUp({ walk: 0, push: 0, legs: 0 });
    two.clock.tick(86_400);
    await two.game.logSession({ localDate: day(2), trackId: 'push', tier: 'easy', feel: 'right' });
    await two.game.restore(dump);
    expect((await two.game.exportAll()).tables).toEqual(dump.tables);

    delete dump.tables.duel_moves;
    delete dump.tables.hero[0].lessons;
    dump.tables.hero[0]['gold = 1; --'] = 5;
    await two.game.restore(dump);
    expect(await two.game.moves()).toMatchObject({ ranks: { great: 1, wind: 0 }, lessons: 0 });
  });

  it('refuses what is not a backup, or one from days ahead, and keeps the game it has', async () => {
    const { game } = await setUp();
    const dump = await game.exportAll();
    for (const bad of [null, 'x', {}, { ...dump, app: 'other' }, { ...dump, tables: { ...dump.tables, hero: [] } }, { ...dump, exportedAt: '2030-01-01T00:00:00Z' }]) {
      await expect(game.restore(bad)).rejects.toBeInstanceOf(CannotRestoreError);
    }
    // A row the schema refuses undoes the whole restore.
    await expect(game.restore({ ...dump, tables: { ...dump.tables, items: [{ id: 'x' }] } })).rejects.toThrow();
    expect((await game.exportAll()).tables).toEqual(dump.tables);
  });
});

describe('GameRepo — duel moves (§7.6)', () => {
  it('spends a lesson to learn a move, which is then the one taken, or to raise one', async () => {
    const { db, game } = await setUp();
    expect(await game.moves()).toEqual({ ranks: { great: 1, wind: 0, eye: 0 }, chosen: 'great', lessons: 0 });
    await expect(game.learnMove('wind')).rejects.toThrow('no lesson');
    await expect(game.chooseMove('wind')).rejects.toThrow('not learned');
    await db.run('UPDATE hero SET lessons = 4');
    expect(await game.learnMove('wind')).toEqual({ ranks: { great: 1, wind: 1, eye: 0 }, chosen: 'wind', lessons: 3 });
    await game.chooseMove('great');
    await game.learnMove('great');
    expect(await game.learnMove('great')).toEqual({ ranks: { great: 3, wind: 1, eye: 0 }, chosen: 'great', lessons: 1 });
    await expect(game.learnMove('great')).rejects.toThrow('as well as');
    await game.resetProgress();
    expect(await game.moves()).toEqual({ ranks: { great: 1, wind: 0, eye: 0 }, chosen: 'great', lessons: 0 });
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

  it('every task trains its track toward the next level and raises power, and a level change starts it again', async () => {
    const { db, game } = await setUp();
    await db.run('UPDATE hero SET conditioning = 3360'); // full, so conditioning can't be what rises
    const training = async () => (await game.tracks()).find((t) => t.trackId === 'push')?.training;
    const seen = [];
    for (const [i, tier] of (['medium', 'hard', 'easy', 'hard', 'hard'] as const).entries()) {
      const r = await game.logSession({ localDate: day(i + 1), trackId: 'push', tier, feel: 'right' });
      expect([i, r.power.withoutDrops > r.power.before]).toEqual([i, true]);
      seen.push(r.training);
    }
    expect(seen).toEqual([1, 3, 4, 6, 8]);
    const up = await game.logSession({ localDate: day(6), trackId: 'push', tier: 'hard', feel: 'right' });
    expect([up.change?.reason, up.training, await training()]).toEqual(['promote', 0, 0]);
    expect(up.power.withoutDrops).toBeGreaterThan(up.power.before);
    // The other tracks kept theirs.
    expect((await game.tracks()).map((t) => t.training)).toEqual([0, 0, 0]);
    await game.place('push', 6);
    expect(await training()).toBe(0);
  });

  it('logging runs the simulation up to the session, then applies conditioning, tokens and last_session_at', async () => {
    const { clock, game } = await setUp();
    clock.tick(10 * HOUR);
    const r = await game.logSession({ localDate: day(1), trackId: 'walk', tier: 'hard', feel: 'right' });
    expect(r.simulated).toMatchObject({ steps: 10, from: { zone: 1, position: 0 }, to: { zone: 1, position: 1600 } });
    expect(r.rewards).toEqual({ conditioningBefore: 1120, conditioningAfter: 1456, tokens: 3, gold: 0 });
    const hero = await game.hero();
    expect(hero).toMatchObject({ conditioning: 1456, tokens: 3, lastSessionAt: r.session.doneAt, gold: 20 });
    // Ten hours at walk L3 (speed 160), before the session's rewards applied.
    expect(hero?.position).toBe(1600);
    expect((await game.unseenJournal('gold')).map((e) => e.payload)).toEqual([{ amount: 20 }]);
  });

  it('catches up to the Old Boar and camps; winning the duel clears it and opens Brackenwood', async () => {
    const { db, clock, game } = await setUp();
    clock.tick(72 * HOUR);
    expect((await game.catchUp()).steps).toBe(72);
    // Base 90 at c 1120 is power 60, enough for the Old Boar's 55: it still waits for the player.
    expect(await game.hero()).toMatchObject({ zone: 1, bossBlockedK: 1, bossesCleared: 0, gold: 144 });
    expect((await game.unseenJournal()).map((e) => e.kind)).toEqual(['boss_blocked', 'gold']);
    expect((await game.catchUp()).steps).toBe(0);

    clock.tick(2 * HOUR);
    await setLevel(db, 'legs', 4); // the Old Boar's demand (§7.7)
    const won = await game.defeatBoss(1);
    expect(won.hero).toMatchObject({ zone: 2, position: 0, frontierZone: 2, bossesCleared: 1, bossBlockedK: null, gold: 148, tokens: 0 });
    expect(won.hero).toEqual(await game.hero());
    // The player was there, so the win isn't news in "While you were away".
    expect((await game.journalOf(['boss_cleared', 'zone_entered'])).map((e) => e.payload['zone'])).toEqual([1, 2]);
    expect(await game.unseenJournal('boss_cleared')).toEqual([]);
    await expect(game.defeatBoss(1)).rejects.toBeInstanceOf(CannotFightError);
  });

  it('refuses the win before the hero gets there, and without the power', async () => {
    const { clock, game } = await setUp({ walk: 1, push: 1, legs: 1 });
    await expect(game.defeatBoss(1)).rejects.toBeInstanceOf(CannotFightError);
    clock.tick(200 * HOUR);
    await game.catchUp();
    expect(await game.hero()).toMatchObject({ bossBlockedK: 1 });
    await expect(game.defeatBoss(1)).rejects.toBeInstanceOf(CannotFightError);
    expect(await game.hero()).toMatchObject({ zone: 1, bossesCleared: 0 });
  });

  it('drains after a month away and retreats, but keeps the cleared boss', async () => {
    const { db, clock, game } = await setUp();
    clock.tick(72 * HOUR);
    await game.catchUp();
    await setLevel(db, 'legs', 4);
    await game.defeatBoss(1);
    // Back where it was, so the drain takes power (base 90) under Brackenwood's hold of 50.
    await setLevel(db, 'legs', 3);
    await game.logSession({ localDate: day(1), trackId: 'push', tier: 'medium', feel: 'right' });
    clock.tick(30 * 24 * HOUR);
    const r = await game.catchUp();
    expect(r.steps).toBe(720);
    expect(r.events.map((e) => e.kind)).toContain('retreat');
    expect(await game.hero()).toMatchObject({ conditioning: 0, zone: 1, bossesCleared: 1 });
    expect((await game.journal()).map((e) => e.kind)[0]).toBe('gold');
  });

  it('sums equipped gear as power + tempers', async () => {
    const { db, game } = await setUp();
    const { session } = await game.logSession({ localDate: day(1), trackId: 'push', tier: 'medium', feel: 'right' });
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

describe('GameRepo — what a boss demands (§7.7)', () => {
  const HOUR = 3600;

  it('sets the Old Boar\'s demand at first run: one Legs level above placement', async () => {
    const { game } = await setUp({ walk: 3, push: 3, legs: 3 });
    expect(await game.demands()).toEqual([{ trackId: 'legs', stat: 'Endurance', target: 4, level: 3, met: false, hardDays: 4 }]);
    const strong = await setUp({ walk: 9, push: 9, legs: 9 });
    expect((await strong.game.demands()).map((d) => d.target)).toEqual([10]);
  });

  it('refuses the win until the demand is met, then sets the next boss\'s from the levels then', async () => {
    const { db, clock, game } = await setUp();
    clock.tick(72 * HOUR);
    await game.catchUp();
    await expect(game.defeatBoss(1)).rejects.toThrow('Boss 1 still demands Endurance 4');
    await game.logSession({ localDate: day(1), trackId: 'legs', tier: 'hard', feel: 'right' });
    expect((await game.demands())[0]).toMatchObject({ met: false, hardDays: 3 });
    await setLevel(db, 'legs', 4);
    expect((await game.demands())[0]).toMatchObject({ met: true, hardDays: null });
    await setLevel(db, 'walk', 5);
    await game.defeatBoss(1);
    expect(await game.demands()).toEqual([{ trackId: 'walk', stat: 'Stamina', target: 6, level: 5, met: false, hardDays: 4 }]);
  });

  it('gives a hero already on the road the current boss\'s demand at the next catch-up', async () => {
    const { db, game } = await setUp();
    await db.run('DELETE FROM boss_demands');
    await db.run('UPDATE hero SET demands_for = 0');
    expect(await game.demands()).toEqual([]);
    await setLevel(db, 'legs', 6);
    await game.catchUp();
    expect((await game.demands()).map((d) => [d.trackId, d.target])).toEqual([['legs', 7]]);
  });

  it('starts again with the reset, and goes with delete all', async () => {
    const { db, game } = await setUp();
    await setLevel(db, 'legs', 8);
    await game.resetProgress();
    expect((await game.demands()).map((d) => d.target)).toEqual([4]);
    expect((await game.exportAll()).tables.boss_demands).toHaveLength(1);
    await game.deleteAll();
    expect(await game.demands()).toEqual([]);
  });
});

describe('GameRepo — stops on the road (§7.8)', () => {
  type Rig = Awaited<ReturnType<typeof setUp>>;
  const HOUR = 3600;
  /** Puts a given meeting on the road, as if a session had opened it. */
  const meet = async ({ db, game }: Rig, ref: string) => {
    const stop = await game.playtestStop();
    await db.run("UPDATE road_stops SET kind = 'meeting', ref = ? WHERE id = ?", [ref, stop?.id ?? '']);
    return stop?.id ?? '';
  };
  const quests = async ({ game }: Rig) => (await game.road()).quests.map((q) => [q.ref, q.progress]);

  it('opens each landmark the hero has come to, somebody with a quest now and then, and often nothing', async () => {
    const { clock, game } = await setUp();
    const kinds = [];
    for (let i = 1; i <= 8; i++) {
      const { stop } = await game.logSession({ localDate: day(i), trackId: 'walk', tier: 'easy', feel: 'right' });
      kinds.push(stop?.kind ?? null);
      if (stop) await game.passStop(stop.id);
      clock.tick(24 * HOUR);
    }
    // 3840 a day: past the first landmark on day 2, the second on day 3, and at the boss by day 4.
    expect(kinds).toEqual(['meeting', 'landmark', 'landmark', 'landmark', 'meeting', null, null, 'meeting']);
    expect(await game.road()).toEqual({ waiting: [], seen: ['1-0', '1-1', '1-2'], preparations: [], quests: [], wardWasted: null });
  });

  it('meets nobody for yesterday’s log, though the exercise counts in full, quests too', async () => {
    const rig = await setUp();
    const { game } = rig;
    await game.takeQuest(await meet(rig, 'miller'), 0);
    const r = await game.logSession({ localDate: day(1), trackId: 'push', tier: 'hard', feel: 'right', yesterday: true });
    expect(r).toMatchObject({ stop: null, rewards: { tokens: 3 }, quests: [{ quest: { ref: 'miller', progress: 1 }, reward: null }] });
    expect(r.drops).toHaveLength(1);
  });

  it('a landmark prepares for the next boss, at the grade, once; a poor showing or walking past prepares nothing', async () => {
    const { clock, game } = await setUp();
    clock.tick(72 * HOUR);
    const { stop } = await game.logSession({ localDate: day(1), trackId: 'walk', tier: 'easy', feel: 'right' });
    const id = stop?.id ?? '';
    await expect(game.takeQuest(id, 0)).rejects.toBeInstanceOf(CannotStopError);
    // The Barley Butts: archery.
    expect(await game.finishLandmark(id, 2)).toEqual({ preparation: { kind: 'wound', amount: 2 }, lesson: false });
    await expect(game.finishLandmark(id, 2)).rejects.toBeInstanceOf(CannotStopError);
    expect(await game.finishLandmark((await game.playtestStop())?.id ?? '', 0)).toEqual({ preparation: null, lesson: false });
    await game.passStop((await game.playtestStop())?.id ?? '');
    expect(await game.road()).toMatchObject({ waiting: [], seen: ['1-0', '1-1', '1-2'], preparations: [{ kind: 'wound', amount: 2 }] });
    expect((await game.journalOf(['road_stop'])).map((e) => e.payload)).toEqual([
      { stop: 'landmark', ref: '1-0', title: 'The Barley Butts', kind: 'wound', amount: 2 },
      { stop: 'landmark', ref: '1-1', title: 'Nan Tolley’s Stillroom' },
    ]);
    expect(await game.unseenJournal('road_stop')).toEqual([]);
  });

  it('a quest is done by the tasks it asks for, then pays once, with the tavern’s token', async () => {
    const rig = await setUp();
    const { db, game } = rig;
    await db.run('UPDATE hero SET gold = 600');
    await game.build('tavern');
    // Two Push tasks for 4 tokens, and two Walks for 80 gold a zone.
    expect(await game.takeQuest(await meet(rig, 'miller'), 0)).toMatchObject({ ref: 'miller', choice: 0, progress: 0 });
    // Both at once, as a save from before round 14 can have.
    const second = await meet(rig, 'minstrel');
    await db.run("UPDATE road_stops SET choice = 1, answered_at = 'z' WHERE id = ?", [second]);
    const log = (d: number, trackId: 'walk' | 'push') => game.logSession({ localDate: day(d), trackId, tier: 'easy', feel: 'right' });
    expect((await log(1, 'push')).quests).toMatchObject([{ quest: { ref: 'miller', progress: 1 }, reward: null }]);
    await log(2, 'walk');
    expect(await quests(rig)).toEqual([['miller', 1], ['minstrel', 1]]);
    const before = await game.hero();
    expect((await log(3, 'push')).quests).toMatchObject([{ quest: { ref: 'miller' }, reward: { tokens: 5, gold: 0, ward: false, lesson: false, gear: false } }]);
    expect((await game.hero())?.tokens).toBe((before?.tokens ?? 0) + 1 + 5);
    expect((await log(4, 'walk')).quests).toMatchObject([{ reward: { tokens: 1, gold: 80 } }]);
    expect(await quests(rig)).toEqual([]);
    expect((await log(5, 'push')).quests).toEqual([]);
    expect((await game.journalOf(['road_stop'])).map((e) => e.payload)).toMatchObject([
      { stop: 'quest', ref: 'miller', choice: 'Put your shoulder to it', tokens: 5 },
      { stop: 'quest', ref: 'minstrel', gold: 80 },
    ]);
  });

  it('carries one quest at a time, and lets it go for another', async () => {
    const rig = await setUp();
    const { game } = rig;
    const first = await game.takeQuest(await meet(rig, 'miller'), 0);
    const next = await meet(rig, 'gate');
    await expect(game.takeQuest(next, 0)).rejects.toThrow('a quest already');
    await game.letQuestGo(first.id);
    await game.takeQuest(next, 0);
    expect(await quests(rig)).toEqual([['gate', 0]]);
    expect((await game.road()).waiting).toEqual([]);
  });

  it('pays a lesson or gear, and tokens once there is nothing left to learn', async () => {
    const rig = await setUp();
    const { db, game } = rig;
    // A walk past a library: a walk alone is not enough, and neither is a library on a Push day.
    await game.takeQuest(await meet(rig, 'librarian'), 0);
    const log = (d: number, trackId: 'walk' | 'push', deed?: boolean) => game.logSession({ localDate: day(d), trackId, tier: 'easy', feel: 'right', ...(deed && { deed }) });
    expect([(await log(1, 'walk')).quests, (await log(2, 'push', true)).quests]).toEqual([[], []]);
    expect((await log(3, 'walk', true)).quests).toMatchObject([{ reward: { lesson: true, tokens: 0 } }]);
    expect((await game.moves()).lessons).toBe(1);

    await game.takeQuest(await meet(rig, 'surveyor'), 0);
    const paid = await log(4, 'walk', true);
    expect(paid.quests).toMatchObject([{ reward: { gear: true } }]);
    expect(paid.drops).toMatchObject([{ item: { slot: 'boots', source: 'quest', equipped: true } }]);
    expect(paid.power.after).toBeGreaterThan(paid.power.withoutDrops);

    for (const id of ['great', 'wind', 'eye']) await db.run('INSERT INTO duel_moves (move_id, rank) VALUES (?, 3)', [id]);
    await db.run('UPDATE hero SET lessons = 0');
    await game.takeQuest(await meet(rig, 'drummer'), 0);
    expect((await log(5, 'push', true)).quests).toMatchObject([{ reward: { lesson: false, tokens: 4 } }]);
    expect((await game.moves()).lessons).toBe(0);
  });

  it('a fine showing at sparring teaches as well, and a fair one only prepares', async () => {
    const rig = await setUp();
    const { db, game } = rig;
    const spar = async (grade: 1 | 2) => {
      const id = (await game.playtestStop())?.id ?? '';
      await db.run("UPDATE road_stops SET kind = 'landmark', ref = '1-2' WHERE id = ?", [id]);
      return game.finishLandmark(id, grade);
    };
    expect(await spar(1)).toEqual({ preparation: { kind: 'charge', amount: 1 }, lesson: false });
    expect(await spar(2)).toMatchObject({ preparation: { kind: 'charge' }, lesson: true });
    expect((await game.moves()).lessons).toBe(1);
  });

  it('takes one ward at a time, held or on its way, and none once no boss is left', async () => {
    const rig = await setUp();
    const { db, game } = rig;
    await game.takeQuest(await meet(rig, 'weaver'), 1);
    const hermit = await meet(rig, 'hermit');
    expect((await game.road()).wardWasted).toBe('held');
    for (const d of [1, 2, 3]) await game.logSession({ localDate: day(d), trackId: 'walk', tier: 'easy', feel: 'right' });
    expect(await game.road()).toMatchObject({ preparations: [{ kind: 'ward', amount: 1 }], quests: [], wardWasted: 'held' });
    // One on its way when the Dragon falls pays tokens: nobody is left to be warded against.
    await db.run('DELETE FROM preparations');
    await game.takeQuest(hermit, 1);
    await db.run('UPDATE hero SET bosses_cleared = 10');
    expect((await game.road()).wardWasted).toBe('no boss');
    const rewards = [];
    for (const d of [4, 5, 6]) rewards.push(...(await game.logSession({ localDate: day(d), trackId: 'walk', tier: 'easy', feel: 'right' })).quests.map((q) => q.reward));
    expect(rewards).toEqual([null, null, { tokens: 4, gold: 0, ward: false, lesson: false, gear: false }]);
  });

  it('a boss’s fall spends its preparations and leaves its landmarks behind; quests go on, after the Dragon too', async () => {
    const { db, clock, game } = await setUp();
    clock.tick(72 * HOUR);
    await game.catchUp();
    const [one, two] = [await game.playtestStop(), await game.playtestStop()];
    expect([one?.ref, two?.ref]).toEqual(['1-0', '1-1']);
    await game.finishLandmark(one?.id ?? '', 1);
    await setLevel(db, 'legs', 4);
    await game.defeatBoss(1);
    expect(await game.road()).toMatchObject({ preparations: [], waiting: [] });

    await db.run('UPDATE hero SET zone = 10, frontier_zone = 10, bosses_cleared = 9, boss_blocked_k = 10, demands_for = 10');
    await db.run('DELETE FROM boss_demands');
    for (const t of ['walk', 'push', 'legs']) await setLevel(db, t, 60);
    await game.defeatBoss(10);
    expect(await game.playtestStop()).toMatchObject({ kind: 'meeting', zone: 10 });
  });
});

describe('GameRepo — gear (§8.2–8.3)', () => {
  it('a Hard session drops for its slot at the session level, seeded by the session id, and auto-equips into an empty slot', async () => {
    const { db, clock, game } = await setUp();
    const r = await game.logSession({ localDate: day(1), trackId: 'push', tier: 'hard', feel: 'right' });
    const expected = hardDrop('push', 3, seededRng(r.session.id));
    expect(r.drops).toHaveLength(1);
    expect(r.drops[0].previous).toBeNull();
    expect(r.drops[0].item).toMatchObject({ ...expected, slot: 'weapon', tempers: 0, sessionId: r.session.id, equipped: true });
    expect(await game.gear()).toBe(expected.power);
    // Base 90 at c 1456: without the drop, then with it.
    // Its training adds 2 to the base of 90 (§7.1).
    expect(r.power).toEqual({ before: heroPower(90, 0, 1120), withoutDrops: heroPower(92, 0, 1456), after: heroPower(92, expected.power, 1456) });
    expect(r.training).toBe(2);
    expect((await game.journal()).find((e) => e.kind === 'item')?.payload).toMatchObject({ name: expected.name, equipped: true });
    expect(await game.unseenJournal('item')).toEqual([]);

    // Items persist: a new repository over the same database (an app restart) reads them.
    expect(await new GameRepo(db, clock).items()).toEqual(await game.items());
  });

  it('Easy and Medium drop nothing', async () => {
    const { game } = await setUp();
    expect((await game.logSession({ localDate: day(1), trackId: 'walk', tier: 'easy', feel: 'right' })).drops).toEqual([]);
    expect((await game.logSession({ localDate: day(2), trackId: 'push', tier: 'medium', feel: 'right' })).drops).toEqual([]);
    expect(await game.items()).toEqual([]);
  });

  it('a Hard that promotes drops twice, Hard first, and the promotion drop is the guaranteed upgrade', async () => {
    const { game } = await setUp();
    let r = null;
    for (let i = 1; i <= 4; i++) r = await game.logSession({ localDate: day(i), trackId: 'push', tier: 'hard', feel: 'right' });
    expect(r?.change).toEqual({ from: 3, to: 4, reason: 'promote' });
    const [hard, promo] = r?.drops ?? [];
    expect(hard.item.source).toBe('hard');
    expect(promo.item).toMatchObject({ source: 'promotion', slot: 'weapon', equipped: true });
    expect(promo.item.rarity).not.toBe('common');
    expect(promo.item.name).toMatch(/Iron Sword$/);
    // It beats whatever the slot held after the Hard drop.
    const before = promo.previous;
    expect(before).not.toBeNull();
    expect(promo.item.power).toBeGreaterThan((before?.power ?? 0) + (before?.tempers ?? 0));

    const items = await game.items();
    expect(items).toHaveLength(5);
    expect(items.filter((i) => i.equipped).map((i) => i.id)).toEqual([promo.item.id]);
  });

  it('a comeback return drops the promotion item too (§8.2: rules 1–3)', async () => {
    const { game } = await setUp();
    await game.logSession({ localDate: '2026-01-01', trackId: 'walk', tier: 'medium', feel: 'right' });
    await game.applyComeback('2026-01-11');
    const r = await game.logSession({ localDate: '2026-01-11', trackId: 'legs', tier: 'medium', feel: 'right' });
    expect(r.change?.reason).toBe('comeback_return');
    expect(r.drops.map((d) => [d.item.source, d.item.slot, d.item.equipped])).toEqual([['promotion', 'armor', true]]);
  });

  it('auto-equip keeps a stronger item on, and equipping by hand swaps', async () => {
    const { db, game } = await setUp();
    const first = (await game.logSession({ localDate: day(1), trackId: 'walk', tier: 'hard', feel: 'right' })).drops[0].item;
    await db.run('UPDATE items SET power = 50 WHERE id = ?', [first.id]);
    const second = (await game.logSession({ localDate: day(2), trackId: 'walk', tier: 'hard', feel: 'right' })).drops[0];
    expect(second.item.equipped).toBe(false);
    expect(second.previous?.id).toBe(first.id);
    expect(await game.gear()).toBe(50);

    await game.equip(second.item.id);
    expect((await game.items()).map((i) => [i.id, i.equipped])).toEqual([
      [first.id, false],
      [second.item.id, true],
    ]);
    expect(await game.gear()).toBe(second.item.power);
  });

  it('equipping and tempering run the simulation up to now first, on the old gear', async () => {
    const { clock, game } = await setUp();
    const { item } = (await game.logSession({ localDate: day(1), trackId: 'walk', tier: 'hard', feel: 'right' })).drops[0];
    clock.tick(5 * 3600);
    await game.equip(item.id);
    expect((await game.catchUp()).steps).toBe(0);
    clock.tick(3 * 3600);
    await game.temper(item.id);
    expect((await game.catchUp()).steps).toBe(0);
  });

  it('tempers for 3, 6, 9, 12, 15 tokens, five times at most, and only tokens pay', async () => {
    const { db, game } = await setUp();
    const { item } = (await game.logSession({ localDate: day(1), trackId: 'push', tier: 'hard', feel: 'right' })).drops[0];
    await db.run('UPDATE hero SET tokens = 50, gold = 1000 WHERE id = 1');
    const spent = [];
    for (let i = 0; i < 5; i++) spent.push(50 - (await game.temper(item.id)).tokens);
    expect(spent).toEqual([3, 9, 18, 30, 45]);
    await expect(game.temper(item.id)).rejects.toBeInstanceOf(CannotTemperError);
    expect((await game.items())[0].tempers).toBe(5);
    expect(await game.gear()).toBe(item.power + 5);
    expect(await game.hero()).toMatchObject({ tokens: 5, gold: 1000 });
  });

  it('refuses a temper the tokens do not cover, and changes nothing', async () => {
    const { db, game } = await setUp();
    const { item } = (await game.logSession({ localDate: day(1), trackId: 'push', tier: 'hard', feel: 'right' })).drops[0];
    await db.run('UPDATE hero SET tokens = 2 WHERE id = 1');
    await expect(game.temper(item.id)).rejects.toBeInstanceOf(CannotTemperError);
    expect((await game.items())[0].tempers).toBe(0);
    expect((await game.hero())?.tokens).toBe(2);
  });

  it('lets items go, refunding their tempers in tokens only, and keeps what the journal says was found', async () => {
    const { db, game } = await setUp();
    const drop = async (n: number) => (await game.logSession({ localDate: day(n), trackId: 'walk', tier: 'hard', feel: 'much' })).drops[0].item;
    const worn = await drop(1);
    await db.run('UPDATE items SET power = 50 WHERE id = ?', [worn.id]);
    const spare = await drop(2);
    const tempered = await drop(3);
    await db.run('UPDATE hero SET tokens = 20, gold = 7 WHERE id = 1');
    await game.temper(tempered.id);
    await game.temper(tempered.id);
    const gear = await game.gear();

    expect(await game.letGo([spare.id, tempered.id])).toEqual({ refunded: 9, tokens: 20 });
    expect((await game.items()).map((i) => i.id)).toEqual([worn.id]);
    expect(await game.gear()).toBe(gear);
    expect((await game.hero())?.gold).toBe(7);
    expect((await game.journalOf(['item'])).map((e) => e.payload['itemId'])).toEqual([worn.id, spare.id, tempered.id]);
  });

  it('refuses to let an equipped item go, and then lets none of the others go', async () => {
    const { db, game } = await setUp();
    const worn = (await game.logSession({ localDate: day(1), trackId: 'walk', tier: 'hard', feel: 'right' })).drops[0].item;
    await db.run('UPDATE items SET power = 50 WHERE id = ?', [worn.id]);
    const spare = (await game.logSession({ localDate: day(2), trackId: 'walk', tier: 'hard', feel: 'right' })).drops[0].item;
    await expect(game.letGo([spare.id, worn.id])).rejects.toBeInstanceOf(CannotLetGoError);
    expect(await game.items()).toHaveLength(2);
  });
});

describe('GameRepo — weeks, chests, the goal offer and unlocks (§9)', () => {
  // 2 March 2026 is a Monday.
  const weekRow = async (db: Awaited<ReturnType<typeof setUp>>['db'], weekStart: string) =>
    (await db.all('SELECT goal, active_days, tier_points, chest_opened_at FROM weeks WHERE week_start = ?', [weekStart]))[0];

  async function logDays(game: GameRepo, clock: { tick(s: number): void }, days: readonly number[], tier: 'easy' | 'medium' | 'hard' = 'medium') {
    for (const d of days) {
      clock.tick(86_400);
      await game.logSession({ localDate: day(d), trackId: 'walk', tier, feel: 'right' });
    }
  }

  it('T10 against the database: logging fills the week; once it closes, its chest pays 9 tokens and 150 gold, once', async () => {
    const { db, clock, game } = await setUp();
    for (const [d, tier] of [[2, 'easy'], [3, 'hard'], [4, 'medium']] as const) {
      clock.tick(86_400);
      await game.logSession({ localDate: day(d), trackId: 'walk', tier, feel: 'right' });
    }
    expect(await weekRow(db, day(2))).toEqual({ goal: 3, active_days: 3, tier_points: 6, chest_opened_at: null });

    // Monday 9 March with Sunday unlogged: the week can still grow, so it is not closed.
    expect((await game.closeWeeks(day(9))).closed).toEqual([]);
    expect(await game.chests()).toEqual([]);
    // Tuesday: closed, and the chest waits.
    expect((await game.closeWeeks(day(10))).closed).toEqual([day(2)]);
    expect((await game.chests()).map((w) => w.weekStart)).toEqual([day(2)]);

    const before = await game.hero();
    const [chest] = await game.chests();
    expect(chest).toMatchObject({ holds: { tokens: 9, gold: 150 } });
    expect(await game.openChest(day(2))).toEqual({ tokens: 9, gold: 150 });
    const after = await game.hero();
    expect(after?.tokens).toBe((before?.tokens ?? 0) + 9);
    expect(after?.gold).toBe((before?.gold ?? 0) + 150);
    expect(await game.chests()).toEqual([]);
    await expect(game.openChest(day(2))).rejects.toThrow();
    expect((await game.journal()).filter((e) => e.kind === 'chest').map((e) => e.payload)).toEqual([
      { weekStart: day(2), activeDays: 3, goal: 3, tokens: 9, gold: 150 },
    ]);
    // A rollover is applied once: closing again the same day closes nothing.
    expect((await game.closeWeeks(day(10))).closed).toEqual([]);
  });

  it('closes on Monday once Sunday is logged; a week below its goal has no chest', async () => {
    const { game, clock } = await setUp();
    await logDays(game, clock, [2, 8]);
    expect((await game.closeWeeks(day(9))).closed).toEqual([day(2)]);
    expect(await game.chests()).toEqual([]);
  });

  it('T10 against the database: four weeks of 4 against goal 3 bring the offer; accepting raises the goal from this week', async () => {
    const { db, clock, game } = await setUp();
    await logDays(game, clock, [2, 3, 4, 5, 9, 10, 11, 12, 16, 17, 18, 19, 23, 24, 25, 26]);
    expect((await game.closeWeeks(day(24))).closed).toEqual([day(2), day(9), day(16)]);
    expect(await game.goalOffer()).toBeNull();
    await logDays(game, clock, [30]); // Monday of the next week, so its row exists at goal 3
    const rollover = await game.closeWeeks(day(31));
    expect(rollover.closed).toEqual([day(23)]);
    expect(await game.goalOffer()).toEqual({ goal: 3, raiseTo: 4 });

    await game.answerGoalOffer(true, day(31));
    expect(await game.goalOffer()).toBeNull();
    expect((await game.settings())?.weeklyGoal).toBe(4);
    expect(await weekRow(db, day(30))).toMatchObject({ goal: 4, active_days: 1 });
    // Every closed week met its goal.
    expect((await game.chests()).map((w) => w.weekStart)).toEqual([day(2), day(9), day(16), day(23)]);
  });

  it('declining resets the run and keeps the goal', async () => {
    const { db, clock, game } = await setUp();
    await logDays(game, clock, [2, 3, 4, 5, 9, 10, 11, 12, 16, 17, 18, 19, 23, 24, 25, 26]);
    await game.closeWeeks(day(31));
    expect(await game.goalOffer()).toEqual({ goal: 3, raiseTo: 4 });
    await game.answerGoalOffer(false, day(31));
    expect(await game.goalOffer()).toBeNull();
    expect((await game.settings())?.weeklyGoal).toBe(3);
    expect(await db.all('SELECT goal_exceed_run FROM settings')).toEqual([{ goal_exceed_run: 0 }]);
  });

  it('an unplayed week between resets the run', async () => {
    const { clock, game } = await setUp();
    await logDays(game, clock, [2, 3, 4, 5, 9, 10, 11, 12, 23, 24, 25, 26, 30, 31]);
    clock.tick(86_400);
    await game.logSession({ localDate: '2026-04-01', trackId: 'walk', tier: 'medium', feel: 'right' });
    await game.logSession({ localDate: '2026-04-02', trackId: 'walk', tier: 'medium', feel: 'right' });
    await game.closeWeeks('2026-04-07');
    expect(await game.goalOffer()).toBeNull();
  });

  it('T11 against the database: W1 (2), W2 (0), W3 (1) unlock mobility, unplaced, with a journal entry; core waits', async () => {
    const { db, clock, game } = await setUp();
    await logDays(game, clock, [2, 3, 17]);
    const rollover = await game.closeWeeks(day(24));
    expect(rollover).toEqual({ closed: [day(2), day(9), day(16)], unlocked: ['mobility'] });
    const mobility = (await game.tracks()).find((t) => t.trackId === 'mobility');
    expect(mobility).toMatchObject({ level: 1, placedAt: null });
    expect((await game.tracks()).some((t) => t.trackId === 'core')).toBe(false);
    expect(await game.available()).toEqual(['walk', 'push', 'legs']);
    expect((await game.unseenJournal('unlock')).map((e) => e.payload['trackId'])).toEqual(['mobility']);
    // Once: a second rollover the same day unlocks nothing more.
    expect((await game.closeWeeks(day(24))).unlocked).toEqual([]);
    expect(await db.all("SELECT track_id FROM track_state WHERE track_id = 'mobility'")).toHaveLength(1);
    // Placing it puts it in the rotation.
    await game.place('mobility', 2);
    expect(await game.available()).toEqual(['walk', 'push', 'legs', 'mobility']);
  });

  it('a goal changed in Settings applies to the current week, and later weeks', async () => {
    const { db, clock, game } = await setUp();
    await logDays(game, clock, [2]);
    await game.updateSettings({ weeklyGoal: 2 }, day(4));
    expect(await weekRow(db, day(2))).toMatchObject({ goal: 2 });
    await logDays(game, clock, [9]);
    expect(await weekRow(db, day(9))).toMatchObject({ goal: 2 });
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
