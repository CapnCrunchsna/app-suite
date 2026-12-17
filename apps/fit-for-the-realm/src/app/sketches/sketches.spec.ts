import { arenaGold, REACH, RECOVER_MS, startArena, stepArena, strike, waveSize, WHIFF_MS, type Arena } from './arena';
import { finishOf, forgeScore, glowAt, gradeOf, startForge, strikeForge, STRIKES } from './forge';

const run = (a: Arena, ms: number, rng = () => 0.5) => {
  for (let t = 0; t < ms; t += 50) a = stepArena(a, 50, rng);
  return a;
};

describe('sketch: the arena', () => {
  it('sends foes on, and one that reaches the hero costs a heart', () => {
    const a = run(startArena(1, 5), 700);
    expect(a.foes).toHaveLength(1);
    // Nobody strikes: the three foes of wave 1 all get through.
    const b = run(a, 12000);
    expect(b.hearts).toBe(2);
    expect(b.wave).toBeGreaterThan(1);
  });

  it('strikes only within reach; a swing at nothing leaves the hero open', () => {
    const a = run(startArena(1, 3), 700);
    const id = a.foes[0].id;
    const whiff = strike(a, id);
    expect(whiff.foes).toHaveLength(1);
    expect(strike(whiff, id)).toBe(whiff);
    const near: Arena = { ...a, foes: [{ ...a.foes[0], x: REACH }] };
    const felled = strike(near, id);
    expect(felled).toMatchObject({ foes: [], felled: 1, openUntil: near.t + RECOVER_MS });
    expect(run(whiff, WHIFF_MS).t).toBeGreaterThanOrEqual(whiff.openUntil);
  });

  it('a tough foe takes two blows and is knocked back by the first', () => {
    const a = run(startArena(1, 3), 700);
    const f = { ...a.foes[0], x: 0.2, hp: 2, maxHp: 2 };
    const once = strike({ ...a, foes: [f] }, f.id);
    expect(once.foes[0]).toMatchObject({ hp: 1 });
    expect(once.foes[0].x).toBeGreaterThan(0.2);
  });

  it('grows each wave, ends with the last heart, and would pay for foes and waves', () => {
    expect([waveSize(1), waveSize(5)]).toEqual([3, 7]);
    const lost = run(startArena(3, 1), 20000);
    expect(lost.over).toBe(true);
    expect(stepArena(lost, 1000, () => 0)).toBe(lost);
    expect(arenaGold({ ...lost, felled: 10, wave: 4 })).toBe(22);
  });
});

describe('sketch: the forge', () => {
  it('sweeps back and forth, faster with each strike', () => {
    const f = startForge();
    expect([glowAt(f, 0), glowAt(f, 625), glowAt(f, 1250), glowAt(f, 1875)].map((x) => +x.toFixed(2))).toEqual([0, 0.5, 1, 0.5]);
    expect(strikeForge(f, 0.5).speed).toBe(1);
  });

  it('grades by distance from the heart, and finishes after five', () => {
    expect([0.5, 0.56, 0.65, 0.9].map(gradeOf)).toEqual(['perfect', 'good', 'fair', 'miss']);
    let f = startForge();
    for (let i = 0; i < STRIKES + 1; i++) f = strikeForge(f, 0.5);
    expect(f.grades).toHaveLength(STRIKES);
    expect(forgeScore(f)).toBe(15);
    expect([15, 13, 12, 9, 5, 4].map(finishOf)).toEqual(['Masterwork', 'Masterwork', 'Fine', 'Fine', 'Plain', 'Rough']);
  });
});
