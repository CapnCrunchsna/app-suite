import { landing, loose, pointsAt, rangeGrade, rangeOver, rangeScore, shakeAt, startRange, STEADY_MS, WIND_CARRY, type Range } from './archery';
import { addHerb, brewGrade, brewOver, HERBS, MAX_HERBS, MIN_PAR, mix, parOf, pourOut, solved, startBrew, stopGradeOf, type Brew } from './brewing';
import { answer, FAIR_LENGTH, FEINTS_FROM, FINE_LENGTH, showMs, shown, sparGrade, startSpar, type Spar } from './sparring';

describe('brewing', () => {
  it('mixes within 0–4 and finds the fewest herbs to a recipe', () => {
    const [ember, moss, cap, water] = HERBS;
    expect(mix([0, 0, 0], ember)).toEqual([2, 0, 0]);
    expect(mix([4, 0, 1], ember)).toEqual([4, 0, 1]);
    expect(mix([1, 1, 1], water)).toEqual([0, 0, 0]);
    expect(parOf([0, 0, 0])).toBe(0);
    expect(parOf([2, 0, 0])).toBe(1);
    expect(parOf(mix(mix([0, 0, 0], moss), cap))).toBe(2);
  });

  it('starts a recipe at least four herbs away, within the six allowed; made at par is perfect; six wrong herbs spoil it', () => {
    let seed = 7;
    const rng = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 50; i++) {
      const { par } = startBrew(rng);
      expect([par >= MIN_PAR, par < MAX_HERBS]).toEqual([true, true]);
    }
    // Mossleaf, Emberroot, Mossleaf: [0,2,0], [2,1,0], [2,3,0].
    const brew: Brew = { target: [2, 3, 0], pot: [0, 0, 0], added: [], par: parOf([2, 3, 0]) };
    const made = ['moss', 'ember', 'moss'].reduce((b, id) => addHerb(b, id), brew);
    expect([solved(made), brewOver(made), made.par, brewGrade(made)]).toEqual([true, true, 3, 'perfect']);
    const spoiled = Array.from({ length: MAX_HERBS }).reduce<Brew>((b) => addHerb(b, 'water'), brew);
    expect([brewOver(spoiled), brewGrade(spoiled), addHerb(spoiled, 'moss')]).toEqual([true, 'spoiled', spoiled]);
    const slow = ['water', 'moss', 'ember', 'moss'].reduce((b, id) => addHerb(b, id), brew);
    expect([made, slow, spoiled].map(stopGradeOf)).toEqual([2, 1, 0]);
    expect(pourOut(spoiled)).toMatchObject({ pot: [0, 0, 0], added: [] });
  });
});

describe('sparring', () => {
  it('grows by one on each full repeat, quicker each time, and ends on a slip', () => {
    const s = startSpar(() => 0);
    expect(s.seq).toEqual(['strike', 'strike', 'strike', 'strike']);
    expect(showMs(s)).toBe(680);
    const grown = s.seq.reduce((x, m) => answer(x, m, () => 0.5), s);
    expect(grown).toMatchObject({ seq: [...s.seq, 'guard'], feints: [], at: 0, best: 4, over: false });
    expect(showMs(grown)).toBe(630);
    expect(answer(grown, 'dodge')).toMatchObject({ over: true, best: 4 });
  });

  it('feints from the sixth on, never first, and the feints are not part of the answer', () => {
    let s: Spar = startSpar(() => 0);
    const counts: number[] = [];
    for (let round = 0; round < 5; round++) {
      s = s.seq.reduce((x, m) => answer(x, m, () => 0.4), s);
      counts.push(s.feints.length);
      expect(shown(s).filter((d) => !d.feint).map((d) => d.drill)).toEqual(s.seq);
      expect(shown(s)[0].feint).toBe(false);
    }
    // Lengths 5 to 9.
    expect(counts).toEqual([0, 1, 1, 2, 2]);
    expect(FEINTS_FROM).toBe(6);
    expect([FINE_LENGTH, FINE_LENGTH - 1, FAIR_LENGTH, FAIR_LENGTH - 1].map((best) => sparGrade({ ...s, best }))).toEqual([2, 1, 1, 0]);
  });
});

describe('archery', () => {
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
    // A fine showing takes a gold; a fair one is three fours.
    const scored = (points: number[]): Range => ({ winds: [0, 0, 0], hits: points.map((p) => ({ x: 0, y: 0, points: p })) });
    expect([[10, 7, 7], [7, 7, 7], [4, 4, 4], [7, 4, 0]].map((p) => rangeGrade(scored(p)))).toEqual([2, 1, 1, 0]);
  });
});
