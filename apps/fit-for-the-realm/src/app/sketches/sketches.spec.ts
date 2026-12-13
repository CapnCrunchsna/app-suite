import { ZONES } from '@metrum/fit-for-the-realm-content';
import { seededRng } from '@metrum/fit-for-the-realm-domain';
import { BOTTOM, climbOut, openDoor, startDelve, type Delve, type Room } from './delve';
import { BOSS_HEARTS, playRound, startDuel, TELLS, type Duel, type Intent, type Move } from './duel';

describe('sketch A — the duel', () => {
  const at = (intent: Intent, over: Partial<Duel> = {}): Duel => ({ ...startDuel(1, 3, () => 0), intent, ...over });

  it('has three distinct tells for every boss', () => {
    expect(TELLS).toHaveLength(ZONES.length);
    for (const t of TELLS) expect(new Set(Object.values(t)).size).toBe(3);
  });

  it('gives a heart per active day, and rewards the right answer to each tell', () => {
    expect(startDuel(1, 3, () => 0).hearts).toBe(4);
    const right: Record<Intent, Move> = { heavy: 'dodge', quick: 'guard', open: 'strike' };
    for (const [intent, move] of Object.entries(right) as [Intent, Move][]) {
      const d = playRound(at(intent), move, () => 0);
      expect(d.hearts).toBe(4);
      expect(d.boss).toBeLessThan(BOSS_HEARTS);
    }
    expect(playRound(at('heavy'), 'strike', () => 0).hearts).toBe(2);
  });

  it('ends when either side is out, and then ignores moves', () => {
    const won = playRound(at('open', { boss: 2 }), 'strike', () => 0);
    expect(won.over).toBe('won');
    expect(playRound(won, 'strike', () => 0)).toBe(won);
    expect(playRound(at('heavy', { hearts: 1 }), 'guard', () => 0).over).toBe('lost');
  });
});

describe('sketch B — the delve', () => {
  const into = (room: Room, over: Partial<Delve> = {}): Delve => {
    const d = { ...startDelve(3, () => 0), ...over };
    return openDoor({ ...d, doors: [{ room, sign: '' }, { room, sign: '' }] }, 0, () => 0.5);
  };

  it('pays more gold the deeper the room, and costs a torch for a trap or a beast', () => {
    expect(into('gold', { depth: 5 }).gold).toBeGreaterThan(into('gold').gold);
    expect(into('trap').torches).toBe(3);
    expect(into('beast').torches).toBe(3);
    expect(into('spring').torches).toBe(4);
  });

  it('drops half the gold in the dark, keeps it all on the climb or at the bottom', () => {
    expect(into('trap', { torches: 1, gold: 41 })).toMatchObject({ over: 'dark', gold: 20, torches: 0 });
    expect(climbOut({ ...startDelve(3, () => 0), gold: 41 })).toMatchObject({ over: 'out', gold: 41 });
    expect(into('curio', { depth: BOTTOM - 1, gold: 41 })).toMatchObject({ over: 'bottom', gold: 41 });
  });

  it('always ends within the rooms there are', () => {
    for (let seed = 0; seed < 50; seed++) {
      const rng = seededRng(`delve-${seed}`);
      let d = startDelve(3, rng);
      while (!d.over) d = openDoor(d, rng() < 0.5 ? 0 : 1, rng);
      expect(d.depth).toBeLessThanOrEqual(BOTTOM);
    }
  });
});
