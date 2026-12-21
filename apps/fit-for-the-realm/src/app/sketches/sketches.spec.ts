import { ARCHER_RANGE, ARROW_MS, BLOW_MS, CART, CRATES, caravanGold, JOURNEY_MS, planRaids, QUIVER, send, setOff, startCaravan, stepCaravan, warnings, WARN_MS, type Caravan } from './caravan';
import { landing, loose, pointsAt, rangeOver, rangeScore, shakeAt, startRange, STEADY_MS, WIND_CARRY, type Range } from './archery';
import { addHerb, brewGrade, brewOver, HERBS, MAX_HERBS, mix, parOf, pourOut, solved, startBrew, type Brew } from './brewing';
import { answer, showMs, startSpar } from './sparring';
import { finishOf, forgeScore, glowAt, gradeOf, heatOf, planHeats, startForge, strikeForge, STRIKES } from './forge';

const run = (c: Caravan, ms: number, rng = () => 0.5) => {
  for (let t = 0; t < ms; t += 50) c = stepCaravan(c, 50, rng);
  return c;
};

/** A caravan with one raid only: `side`, tough or not, an archer or not, due at `at`. */
// Guards at -0.12, 0 and (here) 0.45, the last in the way of a raider from ahead.
const oneRaid = (side: 1 | -1, tough = false, at = 100, archer = false): Caravan => {
  const c = setOff(startCaravan(1, () => 0.5));
  return { ...c, spawns: [{ at, side, tough, archer }], guards: c.guards.map((g) => (g.id === 2 ? { ...g, x: 0.45, target: 0.45 } : g)) };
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
    const past = { ...base, raiders: [{ id: 9, foe: {} as never, side: 1 as const, x: 0.43, speed: 0.2, hp: 1, maxHp: 1, archer: false, shotIn: 0, arrows: 0, heldBy: null, blowIn: 0 }] };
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

  it('an archer stops at range and shoots a crate every few seconds, until its quiver is empty', () => {
    // At 0.2 a second it reaches 0.55 about 2.35 s in, out of reach of the guard at 0.45; the first arrow lands 1.5 s later.
    const c = oneRaid(1, false, 100, true);
    const stopped = run(c, 3000);
    expect(stopped.raiders[0]).toMatchObject({ archer: true, x: ARCHER_RANGE, heldBy: null });
    expect(stopped.crates).toBe(CRATES);
    expect(run(c, 4000)).toMatchObject({ crates: CRATES - 1, shot: 1 });
    expect(run(c, 4000 + ARROW_MS)).toMatchObject({ crates: CRATES - 2, shot: 2 });
    const spent = run(c, 4000 + QUIVER * ARROW_MS);
    expect(spent).toMatchObject({ crates: CRATES - QUIVER, shot: QUIVER, raiders: [] });
  });

  it('a guard sent out to an archer holds and fells it before it shoots', () => {
    const sent = send(run(oneRaid(1, false, 100, true), 2500), ARCHER_RANGE);
    const caught = run(sent, 400);
    expect(caught.raiders[0]).toMatchObject({ archer: true, heldBy: 2 });
    expect(run(caught, BLOW_MS)).toMatchObject({ raiders: [], felled: 1, crates: CRATES, shot: 0 });
  });

  it('brings archers from a quarter of the way', () => {
    const archers = planRaids(() => 0.3).filter((s) => s.archer);
    expect(archers.length).toBeGreaterThan(0);
    expect(archers.every((s) => s.at > JOURNEY_MS / 4)).toBe(true);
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

describe('sketch: brewing', () => {
  it('mixes within 0–4 and finds the fewest herbs to a recipe', () => {
    const [ember, moss, cap, water] = HERBS;
    expect(mix([0, 0, 0], ember)).toEqual([2, 0, 0]);
    expect(mix([4, 0, 1], ember)).toEqual([4, 0, 1]);
    expect(mix([1, 1, 1], water)).toEqual([0, 0, 0]);
    expect(parOf([0, 0, 0])).toBe(0);
    expect(parOf([2, 0, 0])).toBe(1);
    expect(parOf(mix(mix([0, 0, 0], moss), cap))).toBe(2);
  });

  it('starts a recipe at least three herbs away; made at par is perfect; six wrong herbs spoil it', () => {
    let seed = 7;
    const rng = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 20; i++) expect(startBrew(rng).par).toBeGreaterThanOrEqual(3);
    // Mossleaf, Emberroot, Mossleaf: [0,2,0], [2,1,0], [2,3,0].
    const brew: Brew = { target: [2, 3, 0], pot: [0, 0, 0], added: [], par: parOf([2, 3, 0]) };
    const made = ['moss', 'ember', 'moss'].reduce((b, id) => addHerb(b, id), brew);
    expect([solved(made), brewOver(made), made.par, brewGrade(made)]).toEqual([true, true, 3, 'perfect']);
    const spoiled = Array.from({ length: MAX_HERBS }).reduce<Brew>((b) => addHerb(b, 'water'), brew);
    expect([brewOver(spoiled), brewGrade(spoiled), addHerb(spoiled, 'moss')]).toEqual([true, 'spoiled', spoiled]);
    expect(pourOut(spoiled)).toMatchObject({ pot: [0, 0, 0], added: [] });
  });
});

describe('sketch: sparring', () => {
  it('grows by one on each full repeat, quicker each time, and ends on a slip', () => {
    const s = startSpar(() => 0);
    expect(s.seq).toEqual(['strike', 'strike', 'strike']);
    expect(showMs(s)).toBe(750);
    const grown = (['strike', 'strike', 'strike'] as const).reduce((x, m) => answer(x, m, () => 0.5), s);
    expect(grown).toMatchObject({ seq: ['strike', 'strike', 'strike', 'guard'], at: 0, best: 3, over: false });
    expect(showMs(grown)).toBe(700);
    expect(answer(grown, 'dodge')).toMatchObject({ over: true, best: 3 });
  });
});

describe('sketch: archery', () => {
  it('scores rings, and the wind carries the arrow sideways', () => {
    expect([pointsAt(0, 0), pointsAt(0.2, 0), pointsAt(0, 0.5), pointsAt(0.9, 0), pointsAt(1.2, 0)]).toEqual([10, 7, 4, 1, 0]);
    expect(landing(0, 1000, 1)).toEqual({ x: WIND_CARRY, y: 0 });
    expect(landing(-WIND_CARRY, 1000, 1)).toEqual({ x: 0, y: 0 });
    // Half drawn, it falls well short.
    expect(landing(0, 450, 0).y).toBeCloseTo(0.6, 5);
    expect(shakeAt(STEADY_MS)).toBe(0);
  });

  it('takes three arrows, each in its own wind', () => {
    let r: Range = { winds: [0.5, -0.5, 0], hits: [] };
    r = loose(loose(loose(r, -0.2, 1000), 0.2, 1000), 0, 1000);
    expect(r.hits.map((h) => h.points)).toEqual([10, 10, 10]);
    expect([rangeOver(r), rangeScore(r), loose(r, 0, 1000)]).toEqual([true, 30, r]);
    expect(startRange(() => 0.5).winds).toEqual([0, 0, 0]);
  });
});
