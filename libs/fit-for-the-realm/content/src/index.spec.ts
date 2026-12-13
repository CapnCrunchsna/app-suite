import { ROTATION_ORDER, STARTING_TRACKS, TRACKS, ZONES } from './index.js';

describe('content §3.3 zones', () => {
  it('has the ten zones in order, each boss strong enough to hold the next zone', () => {
    expect(ZONES.map((z) => z.k)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(ZONES[0].holdAt).toBe(0);
    expect(ZONES[9]).toMatchObject({ boss: 'The Dragon', bossPower: 1000, length: 30000, goldPerHour: 20 });
    // §7.4 step 5 moves on after a boss without checking D[k+1]; that is safe only while B[k] ≥ D[k+1].
    for (let i = 0; i < 9; i++) expect(ZONES[i].bossPower).toBeGreaterThanOrEqual(ZONES[i + 1].holdAt);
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
