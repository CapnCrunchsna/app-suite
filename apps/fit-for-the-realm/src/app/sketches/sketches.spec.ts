import { BLOW_MS, CART, CRATES, caravanGold, JOURNEY_MS, planRaids, send, setOff, startCaravan, stepCaravan, warnings, WARN_MS, type Caravan } from './caravan';
import { finishOf, forgeScore, glowAt, gradeOf, heatOf, planHeats, startForge, strikeForge, STRIKES } from './forge';

const run = (c: Caravan, ms: number, rng = () => 0.5) => {
  for (let t = 0; t < ms; t += 50) c = stepCaravan(c, 50, rng);
  return c;
};

/** A caravan with one raid only: `side`, tough or not, due at `at`. */
// Guards at -0.12, 0 and (here) 0.45, the last in the way of a raider from ahead.
const oneRaid = (side: 1 | -1, tough = false, at = 100): Caravan => {
  const c = setOff(startCaravan(1, () => 0.5));
  return { ...c, spawns: [{ at, side, tough }], guards: c.guards.map((g) => (g.id === 2 ? { ...g, x: 0.45, target: 0.45 } : g)) };
};

describe('sketch: the caravan', () => {
  it('plans raids from both sides, growing over the trip, and the horn warns before each', () => {
    const spawns = planRaids(() => 0.5);
    expect(spawns[0].at).toBe(3000);
    expect(spawns.every((s, i) => i === 0 || s.at >= spawns[i - 1].at)).toBe(true);
    expect(spawns[spawns.length - 1].at).toBeLessThan(JOURNEY_MS);
    const mixed = planRaids(() => 0.2);
    expect(new Set(mixed.map((s) => s.side))).toEqual(new Set([1, -1]));
    const c = oneRaid(1, false, WARN_MS + 1000);
    expect(warnings(c)).toEqual({ ahead: 0, behind: 0 });
    expect(warnings(run(c, 1000))).toEqual({ ahead: 1, behind: 0 });
  });

  it('a raider nobody stops reaches the cart and takes a crate; one already past a guard is not caught from behind', () => {
    const c = { ...oneRaid(-1), guards: oneRaid(-1).guards.map((g) => ({ ...g, x: 0.5, target: 0.5 })) };
    const after = run(c, 12_000);
    expect(after.crates).toBe(CRATES - 1);
    expect(after.raiders).toEqual([]);
    expect(CART).toBeGreaterThan(0);
    // Slipped past the guard at 0.45 while it was busy: it goes on to the cart.
    const base = oneRaid(1, false, 1e9);
    const past = { ...base, raiders: [{ id: 9, foe: {} as never, side: 1 as const, x: 0.43, speed: 0.2, hp: 1, maxHp: 1, heldBy: null, blowIn: 0 }] };
    expect(run(past, 3000).crates).toBe(CRATES - 1);
  });

  it('a guard in the way holds a raider and fells it; a tough one takes two blows', () => {
    // A raider at 0.19 a second comes within reach of the guard at 0.45 about 2.7 s in.
    const c = run(oneRaid(1), 3000);
    expect(c.raiders[0].heldBy).toBe(2);
    const felled = run(c, BLOW_MS);
    expect(felled).toMatchObject({ raiders: [], felled: 1, crates: CRATES });
    const tough = run(oneRaid(1, true), 3500);
    expect(tough.raiders[0]).toMatchObject({ heldBy: 2, hp: 2 });
    expect(run(tough, BLOW_MS).raiders[0]).toMatchObject({ hp: 1 });
    expect(run(tough, 2 * BLOW_MS).felled).toBe(1);
  });

  it('a tap sends the nearest free guard; before setting off, it stands there at once', () => {
    const c = startCaravan(1, () => 0.5);
    const placed = send(c, -0.9);
    expect(placed.guards[0]).toMatchObject({ x: -0.9, target: -0.9 });
    const moving = send(setOff(c), 0.9);
    expect(moving.guards[2]).toMatchObject({ x: 0.12, target: 0.9 });
    expect(run({ ...moving, spawns: [] }, 1000).guards[2].x).toBeCloseTo(0.67, 5);
    expect(run({ ...moving, spawns: [] }, 1500).guards[2].x).toBe(0.9);
  });

  it('ends at journey’s end, and would pay for crates and raiders', () => {
    const done = run({ ...setOff(startCaravan(1, () => 0.5)), spawns: [] }, JOURNEY_MS);
    expect(done.over).toBe(true);
    expect(stepCaravan(done, 1000, () => 0)).toBe(done);
    expect(caravanGold({ ...done, crates: 4, felled: 7 })).toBe(27);
  });
});

describe('sketch: the forge', () => {
  it('sweeps back and forth, faster with each strike', () => {
    const f = startForge(() => 0);
    expect([glowAt(f, 0), glowAt(f, 625), glowAt(f, 1250), glowAt(f, 1875)].map((x) => +x.toFixed(2))).toEqual([0, 0.5, 1, 0.5]);
    expect(strikeForge(f, 0.5).speed).toBeCloseTo(0.92, 9);
  });

  it('varies each heat after the first: a new heart, narrower, and some surge', () => {
    const heats = planHeats(() => 0.1);
    expect(heats[0]).toEqual({ heart: 0.5, width: 1, surge: false });
    expect(heats.slice(1).map((h) => [h.heart, h.surge])).toEqual(Array(STRIKES - 1).fill([0.3, true]));
    expect(heats.map((h) => h.width)).toEqual([1, 0.95, 0.9, 0.85, 0.8]);
    // A surging glow is slow at the ends and quick through the middle.
    const surging = { heats: [{ heart: 0.3, width: 1, surge: true }], grades: [], speed: 1 };
    expect(glowAt(surging, 250)).toBeCloseTo(0.146, 3);
    expect(glowAt(surging, 500)).toBeCloseTo(0.5, 5);
  });

  it('grades by distance from the heat’s heart, and finishes after five', () => {
    expect([0.5, 0.56, 0.65, 0.9].map((at) => gradeOf(at))).toEqual(['perfect', 'good', 'fair', 'miss']);
    expect(gradeOf(0.3, { heart: 0.3, width: 0.7, surge: false })).toBe('perfect');
    expect(gradeOf(0.36, { heart: 0.3, width: 0.7, surge: false })).toBe('fair');
    let f = startForge(() => 0.5);
    for (let i = 0; i < STRIKES + 1; i++) f = strikeForge(f, heatOf(f).heart);
    expect(f.grades).toHaveLength(STRIKES);
    expect(forgeScore(f)).toBe(15);
    expect([15, 13, 12, 9, 5, 4].map(finishOf)).toEqual(['Masterwork', 'Masterwork', 'Fine', 'Fine', 'Plain', 'Rough']);
  });
});
