import { BOSS_FIGHTS, BOSS_TELLS, BUILDINGS, DUEL_MOVES, LANDMARKS, MEETINGS, PREPARES, RELICS, ROTATION_ORDER, STARTING_TRACKS, TRACKS, ZONES } from './index.js';

describe('content §3.3 zones', () => {
  it('has the ten zones in order, each boss strong enough to hold the next zone', () => {
    expect(ZONES.map((z) => z.k)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(ZONES[0].holdAt).toBe(0);
    expect(ZONES[9]).toMatchObject({ boss: 'The Dragon', bossPower: 1000, length: 30000, goldPerHour: 20 });
    // §7.4 step 5 moves on after a boss without checking D[k+1]; that is safe only while B[k] ≥ D[k+1].
    for (let i = 0; i < 9; i++) expect(ZONES[i].bossPower).toBeGreaterThanOrEqual(ZONES[i + 1].holdAt);
  });
});

describe('content §7.6 the bosses and the moves', () => {
  it('gives every boss its tells and its own way of fighting, with no two the same', () => {
    expect([BOSS_TELLS.length, BOSS_FIGHTS.length]).toEqual([10, 10]);
    expect(new Set(BOSS_FIGHTS.map((f) => JSON.stringify([f.styles, f.tricks]))).size).toBe(10);
    // The first one teaches the signs, and the last has every kind of round.
    expect(BOSS_FIGHTS[0]).toMatchObject({ styles: ['signs'], tricks: [] });
    expect(BOSS_FIGHTS[9].styles).toEqual(['far', 'signs', 'run']);
  });

  it('has three moves of three ranks, none worse than the one before', () => {
    expect(DUEL_MOVES.map((m) => m.id)).toEqual(['great', 'wind', 'eye']);
    for (const { ranks } of DUEL_MOVES) {
      for (let i = 1; i < 3; i++) {
        const [a, b] = [ranks[i - 1], ranks[i]];
        expect(b.damage >= a.damage && b.hearts >= a.hearts && b.sight >= a.sight && b.does !== a.does).toBe(true);
      }
    }
  });
});

describe('content §3.5–3.6 village and relics', () => {
  it('has six buildings of three levels, each dearer than the last and each doing something', () => {
    expect(BUILDINGS.map((b) => b.levels.map((l) => l.cost))).toEqual([
      [50, 200, 750],
      [120, 480, 1800],
      [250, 1000, 3750],
      [400, 1600, 6000],
      [600, 2400, 9000],
      [900, 3600, 13500],
    ]);
    for (const b of BUILDINGS) for (const l of b.levels) expect([b.id, Object.keys(l.boon).length > 0, l.does !== '']).toEqual([b.id, true, true]);
    expect(BUILDINGS.map((b) => b.levels[0].does)).toEqual([
      'Conditioning starts to drain 1 day later.',
      'Every task gives 10% more conditioning.',
      'Tempering costs 1 token less, and the forge is lit once in every week you reach your goal.',
      '1 more heart in every duel.',
      'Every quest you finish pays 1 more effort token.',
      'Sees which stats the next three bosses will demand.',
    ]);
  });

  it('has a relic for every boss, in order', () => {
    expect(RELICS.map((r) => r.zone)).toEqual(ZONES.map((z) => z.k));
    for (const r of RELICS) expect(Object.keys(r.boon)).toHaveLength(1);
  });
});

describe('content §3.7 the road', () => {
  it('has three landmarks in every zone, one for each mini-game, in the order the hero comes to them', () => {
    expect(LANDMARKS).toHaveLength(ZONES.length);
    for (const zone of LANDMARKS) {
      expect(zone.map((l) => l.at)).toEqual([20, 50, 80]);
      expect(zone.map((l) => l.game).sort()).toEqual(Object.keys(PREPARES).sort());
    }
    const names = LANDMARKS.flat().map((l) => l.name);
    expect(new Set(names).size).toBe(30);
  });

  it('gives every meeting two quests that differ, each asking for exercise and paying one thing, one of them never a ward', () => {
    expect(new Set(MEETINGS.map((m) => m.id)).size).toBe(MEETINGS.length);
    for (const m of MEETINGS) {
      expect([m.id, m.choices.some((c) => !c.gift.ward)]).toEqual([m.id, true]);
      const [a, b] = m.choices;
      expect(a.goal).not.toEqual(b.goal);
      expect(Object.keys(a.gift)).not.toEqual(Object.keys(b.gift));
      for (const { goal, gift } of m.choices) {
        expect([m.id, Object.keys(gift).length]).toEqual([m.id, 1]);
        expect(goal.count).toBeGreaterThanOrEqual(1);
        // Harder asks pay more: a token a task, and more for Hard or for a named track.
        if (gift.tokens) expect([m.id, gift.tokens > goal.count]).toEqual([m.id, true]);
      }
      // Nobody has to go out of their way: the other quest needs only the daily tasks.
      expect([m.id, m.choices.filter((c) => c.goal.deed).length < 2]).toEqual([m.id, true]);
      if (m.follows) expect(MEETINGS.find((x) => x.id === m.follows?.meeting)?.follows).toBeUndefined();
    }
  });
});

describe('content §3.7 what quests pay', () => {
  it('pays in tokens less than half the time, and every kind of gift comes up more than once', () => {
    const gifts = MEETINGS.flatMap((m) => m.choices.flatMap((c) => Object.keys(c.gift)));
    const count = (key: string) => gifts.filter((g) => g === key).length;
    expect(count('tokens') / gifts.length).toBeLessThan(0.45);
    for (const key of ['gold', 'ward', 'lesson', 'gear']) expect([key, count(key) > 4]).toEqual([key, true]);
  });
});

describe('content §3.1–3.2', () => {
  it('has the ladder lengths the spec lists', () => {
    expect(Object.fromEntries(ROTATION_ORDER.map((id) => [id, TRACKS[id].ladder.length]))).toEqual({
      walk: 14,
      push: 16,
      legs: 13,
      mobility: 7,
      core: 12,
    });
  });

  it('starts with walk, push and legs', () => {
    expect(STARTING_TRACKS).toEqual(['walk', 'push', 'legs']);
  });

  it('is bodyweight only in v1, and every rung names a variant with a cue', () => {
    for (const track of Object.values(TRACKS)) {
      expect(track.requires).toEqual([]);
      for (const rung of track.ladder) {
        expect(rung.requires).toEqual([]);
        expect(track.variants[rung.variant]?.cue).toBeTruthy();
      }
    }
  });

  it('explains each of the six mobility stretches (§3.2)', () => {
    expect(TRACKS.mobility.routine).toHaveLength(6);
    for (const stretch of TRACKS.mobility.routine ?? []) expect(stretch.cue).toBeTruthy();
  });
});
