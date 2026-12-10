import { ROTATION_ORDER, STARTING_TRACKS, TRACKS } from './index.js';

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
});
