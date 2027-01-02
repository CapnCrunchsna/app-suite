/**
 * Golden tests T1–T12 (fit-for-the-realm-spec.md §15). The numbers are the spec's; if one
 * of these fails, the code is wrong, not the test.
 */

import { MEETINGS, ZONES, type BossIntent, type Slot, type TrackId } from '@metrum/fit-for-the-realm-content';
import {
  addDays,
  advance,
  answerMs,
  FEINT_SHARE,
  feintChance,
  availableTracks,
  basePower,
  bossHealth,
  bossHint,
  canFace,
  comebackDue,
  demandStatus,
  demandTargets,
  demandsMet,
  conditioningState,
  defeatBoss,
  duelHearts,
  floorOf,
  gainConditioning,
  hardDaysToPromote,
  gearSum,
  heroPower,
  isRaging,
  FOCUS_FULL,
  fogAround,
  playRound,
  playRun,
  playShot,
  questDrop,
  ranksOf,
  RIGHT_ANSWER,
  roomToLearn,
  shotAt,
  spotAt,
  startDuel,
  styleAt,
  takenMove,
  type Rank,
  type TakenMove,
  travelSpeed,
  type Duel,
  type HeroState,
  type Move,
  type SimInputs,
  daysBetween,
  evaluateScaling,
  headAfterSession,
  levelAt,
  mirrorSentence,
  offersFor,
  placementLevel,
  rungLabelAt,
  type LevelChange,
  type Tier,
  type Feel,
  type WindowSession,
  autoEquips,
  hardDrop,
  itemName,
  promotionDrop,
  rollRarity,
  seededRng,
  temperCost,
  boonsOf,
  countsToward,
  drawMeeting,
  landmarkPosition,
  landmarkReached,
  MEETING_GAP_HOURS,
  MEETING_REST,
  meetingDue,
  meetingOf,
  prepared,
  questReward,
  trainingOf,
  withPreparations,
  type PastMeeting,
  type Preparation,
  festivalGold,
  finishOf,
  forgeLit,
  forgeScore,
  glowAt,
  gradeOf,
  heatOf,
  NO_BOONS,
  planHeats,
  startForge,
  STRIKES,
  strikeForge,
  type Standing,
  addSession,
  chestReward,
  chestWaiting,
  emptyWeek,
  goalOfferDue,
  lastClosedWeek,
  nextGoalRun,
  reminderSchedule,
  reminderText,
  unlocksDue,
  weekStartOf,
  weeksBetween,
  weeksPlayed,
  type Week,
} from './index.js';

const label = (trackId: TrackId, level: number) => offersFor(trackId, level).map((o) => rungLabelAt(trackId, o.rungIndex));

describe('T1 — offers', () => {
  it('walk at L 3 offers 10, 12, 15', () => {
    expect(label('walk', 3)).toEqual(['10 min', '12 min', '15 min']);
  });

  it('walk at the ceiling (L 12) offers 45, 50, 60', () => {
    expect(label('walk', 12)).toEqual(['45 min', '50 min', '60 min']);
  });

  it('placement clamps into [1, len - 2], and "None" gives 1', () => {
    expect(placementLevel('walk', 0)).toBe(1);
    expect(placementLevel('walk', 13)).toBe(12);
    expect(placementLevel('walk', null)).toBe(1);
  });

  it('labels variants, units and sides', () => {
    expect(label('push', 5)).toEqual(['5 incline push-ups', '8 incline push-ups', '12 incline push-ups']);
    expect(rungLabelAt('legs', 9)).toBe('5 split squats per side');
    expect(rungLabelAt('core', 3)).toBe('15 s plank');
  });
});

/** Feeds sessions one at a time, as logging does: the window resets on every change. */
function play(
  trackId: TrackId,
  start: number,
  sessions: readonly [Tier, Feel][],
  pending = false,
): { level: number; changes: { after: number; change: LevelChange }[] } {
  let level = start;
  let comebackPending = pending;
  let window: WindowSession[] = [];
  const changes: { after: number; change: LevelChange }[] = [];
  sessions.forEach(([tier, feel], i) => {
    window = [{ tier, feel }, ...window];
    const change = evaluateScaling(trackId, level, window, comebackPending);
    if (change) {
      changes.push({ after: i + 1, change });
      level = change.to;
      window = [];
      comebackPending = false;
    }
  });
  return { level, changes };
}

describe('T2 — scaling', () => {
  it('a: promotes to 4 after the 5th, not before', () => {
    const r = play('push', 3, [['hard', 'right'], ['hard', 'right'], ['medium', 'right'], ['hard', 'much'], ['hard', 'right']]);
    expect(r.changes).toEqual([{ after: 5, change: { from: 3, to: 4, reason: 'promote' } }]);
  });

  it('b: fast-tracks to 4 after the 3rd', () => {
    const r = play('push', 3, [['hard', 'easy'], ['hard', 'easy'], ['hard', 'easy']]);
    expect(r.changes).toEqual([{ after: 3, change: { from: 3, to: 4, reason: 'fast_track' } }]);
  });

  it('c: eases off to 2 after the 5th', () => {
    const r = play('push', 3, [['easy', 'right'], ['easy', 'right'], ['medium', 'right'], ['easy', 'right'], ['easy', 'right']]);
    expect(r.changes).toEqual([{ after: 5, change: { from: 3, to: 2, reason: 'ease_off' } }]);
  });

  it('d: eases off to 2 after the 3rd', () => {
    const r = play('push', 3, [['medium', 'much'], ['easy', 'right'], ['medium', 'much']]);
    expect(r.changes).toEqual([{ after: 3, change: { from: 3, to: 2, reason: 'ease_off' } }]);
  });

  it('e: promotes after the 4th, and the 5th (fresh window at L 4) changes nothing', () => {
    const r = play('push', 3, [['hard', 'right'], ['hard', 'right'], ['hard', 'right'], ['hard', 'much'], ['hard', 'much']]);
    expect(r.changes).toEqual([{ after: 4, change: { from: 3, to: 4, reason: 'promote' } }]);
    expect(r.level).toBe(4);
  });

  it('f: at L 1, four Easy stay at 1 and write nothing', () => {
    const r = play('push', 1, [['easy', 'right'], ['easy', 'right'], ['easy', 'right'], ['easy', 'right']]);
    expect(r.changes).toEqual([]);
    expect(r.level).toBe(1);
  });

  it('g: three Hard rated "Too much" then one "About right" does not promote', () => {
    const r = play('push', 3, [['hard', 'much'], ['hard', 'much'], ['hard', 'much'], ['hard', 'right']]);
    expect(r.changes).toEqual([]);
  });

  it('only the 6 most recent sessions count', () => {
    const w: WindowSession[] = [
      ...Array.from({ length: 3 }, (): WindowSession => ({ tier: 'medium', feel: 'right' })),
      ...Array.from({ length: 3 }, (): WindowSession => ({ tier: 'easy', feel: 'right' })),
      { tier: 'easy', feel: 'right' },
    ];
    expect(evaluateScaling('push', 3, w, false)).toBeNull();
  });

  it('a promotion at the ceiling has no effect', () => {
    expect(play('walk', 12, [['hard', 'easy'], ['hard', 'easy'], ['hard', 'easy']]).changes).toEqual([]);
  });
});

describe('T3 — comeback and rotation', () => {
  it('comes back at ≥ 10 days, once per gap', () => {
    expect(comebackDue('2026-01-01', '2026-01-10', false)).toBe(false);
    expect(comebackDue('2026-01-01', '2026-01-11', false)).toBe(true);
    expect(comebackDue('2026-01-01', '2026-01-11', true)).toBe(false);
    expect(comebackDue(null, '2026-01-11', false)).toBe(false);
  });

  it('a Medium rated "About right" while pending returns the level', () => {
    expect(play('push', 4, [['medium', 'right']], true).changes).toEqual([
      { after: 1, change: { from: 4, to: 5, reason: 'comeback_return' } },
    ]);
    expect(play('push', 4, [['easy', 'right']], true).changes).toEqual([]);
    expect(play('push', 4, [['hard', 'much']], true).changes).toEqual([]);
  });

  const three = availableTracks(
    (['walk', 'push', 'legs'] as const).map((trackId) => ({ trackId, unlocked: true, placed: true })),
    [],
  );

  it('completing the due track advances, wrapping around', () => {
    expect(three).toEqual(['walk', 'push', 'legs']);
    expect(headAfterSession('legs', 'legs', three)).toBe('walk');
    expect(headAfterSession('walk', 'walk', three)).toBe('push');
  });

  it('completing a swapped track leaves the head', () => {
    expect(headAfterSession('legs', 'push', three)).toBe('legs');
  });

  it('skips tracks that are locked, unplaced or need missing equipment', () => {
    const states = [
      { trackId: 'walk' as const, unlocked: true, placed: true },
      { trackId: 'push' as const, unlocked: true, placed: false },
      { trackId: 'mobility' as const, unlocked: false, placed: false },
    ];
    expect(availableTracks(states, [])).toEqual(['walk']);
  });
});

const hero = (over: Partial<HeroState> = {}): HeroState => ({
  conditioning: 1120,
  lastSessionAt: null,
  zone: 1,
  position: 0,
  frontierZone: 1,
  bossesCleared: 0,
  bossBlockedK: null,
  gold: 0,
  simAt: '2026-03-01T12:00:00.000Z',
  ...over,
});
const hoursAfter = (iso: string, hours: number) => new Date(Date.parse(iso) + hours * 3_600_000).toISOString();
const steps = (state: HeroState, inputs: SimInputs, n: number) => advance(state, inputs, hoursAfter(state.simAt, n));
const fixed = (power: number, walkLevel = 2): SimInputs => ({ walkLevel, power: () => power });

describe('T4 — power', () => {
  const at = (...levels: number[]) => levels.map((level) => ({ level, training: 0 }));
  const base = basePower(at(4, 3, 2));
  // Fixture rows standing in for equipped items until Phase 3 builds gear.
  const gear = gearSum([
    { power: 6, tempers: 0 },
    { power: 4, tempers: 1 },
  ]);

  it('base 90, G 11: c 1680 → 75, c 0 → 50, c 3360 → 100', () => {
    expect([base, gear]).toEqual([90, 11]);
    expect(heroPower(base, gear, 1680)).toBe(75);
    expect(heroPower(base, gear, 0)).toBe(50);
    expect(heroPower(base, gear, 3360)).toBe(100);
  });

  it('gains conditioning by tier, capped at 3360', () => {
    expect(gainConditioning(1120, 'easy')).toBe(1232);
    expect(gainConditioning(1120, 'medium')).toBe(1344);
    expect(gainConditioning(3200, 'hard')).toBe(3360);
  });

  it('gives the boss hint (§7.5)', () => {
    // Camped at the Hill Troll (155) on base 90, no gear, c 1680: power 68.
    expect(bossHint(155, at(4, 3, 2), 0, 1680)).toEqual({ fullPower: 90, promotionsAway: 12 });
    expect(bossHint(55, at(4, 3, 2), 0, 3360).promotionsAway).toBe(1);
    // Training is in the power, but not in the count: a level up spends it.
    expect(bossHint(155, [{ level: 4, training: 6 }, ...at(3, 2)], 0, 1680)).toEqual({ fullPower: 96, promotionsAway: 12 });
  });

  it('trains a track toward its next level: Hard 2, the others 1, 8 at most', () => {
    expect([trainingOf([]), trainingOf(['hard', 'medium', 'easy']), trainingOf(Array(3).fill('hard')), trainingOf(Array(20).fill('medium'))]).toEqual([0, 4, 6, 8]);
    expect(basePower([{ level: 4, training: 6 }, { level: 3, training: 0 }])).toBe(76);
    // At full conditioning, any task that trains raises power, whatever the gear.
    for (const gear of [0, 40, 120]) expect(heroPower(91, gear, 3360)).toBeGreaterThan(heroPower(90, gear, 3360));
    // Three Hard days, then the level up: every one is a step.
    expect([0, 2, 4, 6].map((training) => basePower([{ level: 3, training }])).concat(basePower(at(4)))).toEqual([30, 32, 34, 36, 40]);
  });
});

describe('T5 — drain', () => {
  const start = hero({ conditioning: 3360, lastSessionAt: '2026-03-01T12:00:00.000Z' });
  const c = (n: number) => steps(start, fixed(1000), n).state.conditioning;

  it('holds for 72 hours, then drains 10 an hour to 0', () => {
    expect([c(72), c(240), c(408), c(500)]).toEqual([3360, 1680, 0, 0]);
  });

  it('never drains before the first session', () => {
    expect(steps(hero(), fixed(1000), 500).state.conditioning).toBe(1120);
  });

  it('carries the part-hour remainder over to the next run', () => {
    const r = advance(hero(), fixed(1000), '2026-03-01T14:59:00.000Z');
    expect(r.steps).toBe(2);
    expect(r.state.simAt).toBe('2026-03-01T14:00:00.000Z');
  });

  it('reads the conditioning state for the hero sheet', () => {
    const last = '2026-03-01T12:00:00.000Z';
    expect(conditioningState(3360, last, '2026-03-02T12:00:00.000Z')).toEqual({ kind: 'fresh', drainStartsInDays: 2 });
    expect(conditioningState(3000, last, '2026-03-05T12:00:00.000Z')).toEqual({ kind: 'fading' });
    expect(conditioningState(0, last, '2026-03-30T12:00:00.000Z')).toEqual({ kind: 'empty' });
    expect(conditioningState(1120, null, last)).toEqual({ kind: 'fresh', drainStartsInDays: null });
  });
});

describe('T6 — travel and the first boss', () => {
  it('walks 140 an hour at walk L2', () => {
    expect(steps(hero(), fixed(40), 71).state.position).toBe(9940);
  });

  it('camps at the Old Boar with power 40, with one boss_blocked entry', () => {
    const r = steps(hero(), fixed(40), 72);
    expect(r.state).toMatchObject({ zone: 1, position: 10000, bossBlockedK: 1, bossesCleared: 0 });
    expect(r.events.filter((e) => e.kind === 'boss_blocked')).toHaveLength(1);
    // Camped hours write nothing more.
    const later = steps(r.state, fixed(40), 20);
    expect(later.events.filter((e) => e.kind === 'boss_blocked')).toHaveLength(0);
    expect(later.state.position).toBe(10000);
  });

  it('camps there with power 60 too, and stays until the player wins', () => {
    const r = steps(hero(), fixed(60), 72);
    expect(r.state).toMatchObject({ zone: 1, position: 10000, bossBlockedK: 1, bossesCleared: 0 });
    expect(r.events.map((e) => e.kind)).toEqual(['boss_blocked', 'gold']);
    expect(steps(r.state, fixed(1000), 500).state).toMatchObject({ zone: 1, bossBlockedK: 1, bossesCleared: 0 });
  });

  it('the win clears the boss and enters Brackenwood', () => {
    const camped = steps(hero(), fixed(60), 72).state;
    const r = defeatBoss(camped, 1, '2026-03-05T00:00:00.000Z');
    expect(r.state).toMatchObject({ zone: 2, position: 0, frontierZone: 2, bossesCleared: 1, bossBlockedK: null });
    expect(r.events.map((e) => e.kind)).toEqual(['boss_cleared', 'zone_entered']);
    expect(steps(r.state, fixed(60), 1).state.position).toBe(140);
    expect(() => defeatBoss(camped, 2, '')).toThrow();
  });

  it('the Dragon falls once, and the hero stays in its lair', () => {
    const r = defeatBoss(hero({ zone: 10, position: 30000, bossesCleared: 9, frontierZone: 10, bossBlockedK: 10 }), 10, '');
    expect(r.state).toMatchObject({ zone: 10, position: 30000, bossesCleared: 10, bossBlockedK: null });
    expect(r.events.map((e) => e.kind)).toEqual(['boss_cleared']);
  });
});

describe('T7 — retreat and retaking', () => {
  const start = hero({ zone: 4, position: 5000, bossesCleared: 3, frontierZone: 4 });

  it('falls back to zone 3 at power 100, then retakes zone 4 at power 150 in 25 hours', () => {
    const fell = steps(start, fixed(100), 1);
    expect(fell.state).toMatchObject({ zone: 3, position: 0 });
    expect(fell.events.filter((e) => e.kind === 'retreat')).toEqual([{ kind: 'retreat', at: '2026-03-01T13:00:00.000Z', from: 4, to: 3 }]);

    expect(travelSpeed(2, true)).toBe(560);
    expect(steps(fell.state, fixed(150), 24).state).toMatchObject({ zone: 3, position: 13440 });
    expect(steps(fell.state, fixed(150), 25).state).toMatchObject({ zone: 4, position: 0 });
  });

  it('retreats past several zones at once, and never below zone 1', () => {
    const r = steps(hero({ zone: 6, bossesCleared: 5, frontierZone: 6 }), fixed(60), 1);
    expect(r.state.zone).toBe(2);
    expect(steps(hero({ zone: 2, bossesCleared: 1 }), fixed(0), 1).state.zone).toBe(1);
  });

  it('waits at the end of a cleared zone it cannot hold the next of', () => {
    const r = steps(hero({ zone: 3, bossesCleared: 3, frontierZone: 4, position: 13900 }), fixed(120), 3);
    expect(r.state).toMatchObject({ zone: 3, position: 14000 });
  });

  it('stays in the Lair after the Dragon falls, and keeps earning', () => {
    const r = steps(hero({ zone: 10, position: 29990, bossesCleared: 10, frontierZone: 10 }), fixed(1000), 5);
    expect(r.state).toMatchObject({ zone: 10, position: 30000, bossesCleared: 10, gold: 100 });
  });
});

describe('T8 — gold', () => {
  it('10 hours in zone 3 earn 60, written as one entry', () => {
    const r = steps(hero({ zone: 3, bossesCleared: 2, frontierZone: 3 }), fixed(100), 10);
    expect(r.state.gold).toBe(60);
    expect(r.events).toEqual([{ kind: 'gold', at: '2026-03-01T22:00:00.000Z', amount: 60 }]);
  });

  it('earns in the zone the hero ends the hour in, including after a retreat', () => {
    const r = steps(hero({ zone: 4, bossesCleared: 3, frontierZone: 4 }), fixed(100), 1);
    expect(r.state.gold).toBe(6);
  });
});

describe('T9 — drops', () => {
  const fixed = (...values: number[]) => () => values.shift() ?? 0;

  it('a Hard push session at L3 with rng 0.80 drops a Fine Wooden Sword of power 6', () => {
    expect(hardDrop('push', 3, fixed(0.8))).toEqual({ slot: 'weapon', name: 'Fine Wooden Sword', rarity: 'rare', power: 6, source: 'hard' });
  });

  it('a promotion to L4 with rng 0.10 is at least rare: a Fine Iron Sword of power 8', () => {
    expect(promotionDrop('push', 4, 0, fixed(0.1))).toEqual({ slot: 'weapon', name: 'Fine Iron Sword', rarity: 'rare', power: 8, source: 'promotion' });
  });

  it('the same promotion over an equipped weapon of 8 + 1 temper (e = 9) gives power 10', () => {
    expect(promotionDrop('push', 4, 9, fixed(0.1)).power).toBe(10);
  });

  it('auto-equips over a weaker item or an empty slot, not over an equal one', () => {
    expect(autoEquips(6, 5)).toBe(true);
    expect(autoEquips(6, null)).toBe(true);
    expect(autoEquips(6, 6)).toBe(false);
    expect(autoEquips(5, 6)).toBe(false);
  });

  it('rolls rarity at 0.70 and 0.95, and names by band and prefix (§3.4)', () => {
    expect([0, 0.69, 0.7, 0.94, 0.95, 0.99].map((r) => rollRarity(r))).toEqual(['common', 'common', 'rare', 'rare', 'epic', 'epic']);
    expect(rollRarity(0.5, true)).toBe('rare');
    expect(rollRarity(0.97, true)).toBe('epic');
    expect([1, 3, 4, 6, 7, 9, 10, 12].map((l) => itemName('boots', l, 'common'))).toEqual([
      'Worn Boots',
      'Worn Boots',
      'Leather Boots',
      'Leather Boots',
      "Ranger's Boots",
      "Ranger's Boots",
      'Windstride Boots',
      'Windstride Boots',
    ]);
    expect(itemName('trinket', 10, 'epic')).toBe('Heroic Phoenix Feather');
    expect(hardDrop('legs', 7, fixed(0.99))).toMatchObject({ slot: 'armor', name: 'Heroic Mail Shirt', power: 14 });
  });

  it('tempers for 3, 6, 9, 12, 15 tokens, five times at most (§8.3)', () => {
    expect([0, 1, 2, 3, 4, 5].map((n) => temperCost(n))).toEqual([3, 6, 9, 12, 15, null]);
    // The smithy takes up to 3 off, never below one.
    expect([0, 1, 2, 3, 4, 5].map((n) => temperCost(n, 3))).toEqual([1, 3, 6, 9, 12, null]);
  });

  it('seeds the rng from the session id: the same id rolls the same values, in [0, 1)', () => {
    const a = seededRng('session-1');
    const b = seededRng('session-1');
    const rolls = Array.from({ length: 1000 }, () => a());
    expect(rolls.slice(0, 5)).toEqual(Array.from({ length: 5 }, () => b()));
    expect(rolls.every((r) => r >= 0 && r < 1)).toBe(true);
    expect(seededRng('session-2')()).not.toBe(rolls[0]);
    // Roughly the §8.2 split over many seeds: about 70% common.
    const common = Array.from({ length: 2000 }, (_, i) => rollRarity(seededRng(`s${i}`)())).filter((r) => r === 'common').length;
    expect(common / 2000).toBeGreaterThan(0.65);
    expect(common / 2000).toBeLessThan(0.75);
  });
});

describe('T10 — week chest and goal', () => {
  it('a goal-3 week with E, H, M has 3 active days and 6 tier points; its chest grants 9 tokens and 150 gold', () => {
    let week: Week = emptyWeek('2026-03-02', 3);
    for (const tier of ['easy', 'hard', 'medium'] as const) week = addSession(week, tier);
    expect(week).toMatchObject({ activeDays: 3, tierPoints: 6 });
    expect(chestWaiting(week)).toBe(true);
    expect(chestReward(week)).toEqual({ tokens: 9, gold: 150 });
    expect(chestWaiting({ ...week, chestOpenedAt: '2026-03-09T08:00:00Z' })).toBe(false);
    expect(chestWaiting({ ...week, activeDays: 2 })).toBe(false);
  });

  it('four weeks running of 4 active days against goal 3 bring the offer after the 4th; declining resets the run', () => {
    let run = 0;
    const offers: boolean[] = [];
    for (let i = 0; i < 4; i++) {
      run = nextGoalRun(run, { goal: 3, activeDays: 4 });
      offers.push(goalOfferDue(run, 3));
    }
    expect(offers).toEqual([false, false, false, true]);
    // Either answer resets the run to 0.
    run = 0;
    expect(goalOfferDue(run, 3)).toBe(false);
    expect(goalOfferDue(nextGoalRun(run, { goal: 3, activeDays: 4 }), 3)).toBe(false);
  });

  it('a week that only meets the goal, or has no row, resets the run; goal 7 is never offered', () => {
    expect(nextGoalRun(3, { goal: 3, activeDays: 3 })).toBe(0);
    expect(nextGoalRun(3, null)).toBe(0);
    expect(goalOfferDue(4, 7)).toBe(false);
  });
});

describe('T11 — unlocks', () => {
  it('W1 (2 sessions), W2 (0), W3 (1): after W3 weeksPlayed is 2, mobility unlocks and core does not', () => {
    const played = weeksPlayed([{ activeDays: 2 }, { activeDays: 0 }, { activeDays: 1 }]);
    expect(played).toBe(2);
    expect(unlocksDue(played, ['walk', 'push', 'legs'])).toEqual(['mobility']);
    expect(unlocksDue(4, ['walk', 'push', 'legs', 'mobility'])).toEqual(['core']);
    expect(unlocksDue(1, ['walk', 'push', 'legs'])).toEqual([]);
  });
});

describe('T12 — the duel', () => {
  const NONE: Slot[] = [];
  const ALL: Slot[] = ['boots', 'weapon', 'armor', 'trinket', 'shield'];
  const RIGHT = RIGHT_ANSWER;
  const start = (slots = NONE, power = 55, zone = 1) => startDuel(zone, { power, slots }, () => 0);
  const at = (intent: BossIntent, over: Partial<Duel> = {}): Duel => ({ ...start(), intent, ...over });

  it('opens at the boss power, and spare power and armor add hearts', () => {
    expect([canFace(1, 54), canFace(1, 55)]).toEqual([false, true]);
    // 60.5 is 10% over the Old Boar's 55.
    expect([55, 60, 61, 66, 72, 500].map((power) => duelHearts(1, { power, slots: [] }))).toEqual([3, 3, 4, 5, 6, 6]);
    expect(duelHearts(1, { power: 55, slots: ['armor'] })).toBe(4);
    expect([bossHealth(1), bossHealth(10)]).toEqual([14, 42]);
  });

  it('pays every answer as the table says', () => {
    const table: [BossIntent, Move | null, number, number][] = [
      ['heavy', 'dodge', 1, 0], ['heavy', 'guard', 0, 2], ['heavy', 'strike', 1, 2], ['heavy', null, 0, 2],
      ['quick', 'guard', 1, 0], ['quick', 'dodge', 0, 1], ['quick', 'strike', 1, 1], ['quick', null, 0, 1],
      ['open', 'strike', 2, 0], ['open', 'guard', 0, 0], ['open', 'dodge', 0, 0], ['open', null, 0, 0],
    ];
    for (const [intent, move, hit, hurt] of table) {
      const d = playRound(at(intent), move, () => 0);
      expect([intent, move, 14 - d.boss, 3 - d.hearts]).toEqual([intent, move, hit, hurt]);
      expect(d.focus).toBe(move === RIGHT[intent] ? 1 : 0);
    }
  });

  it('the great blow needs three right answers, hits for 4 whatever the tell, and cannot be answered', () => {
    const early = at('heavy', { focus: 2 });
    expect(playRound(early, 'special', () => 0)).toBe(early);
    for (const intent of ['heavy', 'quick', 'open'] as const) {
      expect(playRound(at(intent, { focus: 3 }), 'special', () => 0)).toMatchObject({ boss: 10, hearts: 3, focus: 0 });
    }
  });

  it('takes another move in its place: hearts back, or rounds seen through, without feints', () => {
    const wind = at('heavy', { focus: 3, hearts: 1, move: { id: 'wind', rank: 3 } });
    expect(playRound(wind, 'special', () => 0)).toMatchObject({ boss: 11, hearts: 3, focus: 0, last: { healed: 2 } });
    expect(playRound({ ...wind, hearts: 3 }, 'special', () => 0)).toMatchObject({ hearts: 3, last: { healed: 0 } });
    // Raging, and the rng would feint; not while the hero sees through it.
    let d = playRound(at('heavy', { focus: 3, boss: 7, move: { id: 'eye', rank: 1 } }), 'special', () => 0);
    expect([d.boss, d.sight, d.feint]).toEqual([6, 2, null]);
    d = playRound(d, 'guard', () => 0);
    expect([d.sight, d.feint]).toEqual([1, null]);
    d = playRound({ ...d, hearts: 9 }, 'guard', () => 0);
    expect([d.sight, d.feint !== null]).toEqual([0, true]);
  });

  it('gives the Wolf a quicker second blow after each, and never a third', () => {
    const rng = seededRng('wolf');
    let d: Duel = { ...startDuel(2, { power: 100, slots: [] }, rng), boss: 1e9, maxBoss: 1e9, hearts: 1e9 };
    let pairs = 0;
    for (let i = 0; i < 300; i++) {
      const before = d;
      d = playRound(d, 'guard', rng);
      if (d.follow) {
        pairs++;
        expect([before.follow, before.intent === 'open', d.intent === 'open']).toEqual([false, false, false]);
        expect(answerMs(d)).toBe(Math.round(3350 * 0.7));
      }
    }
    expect(pairs).toBeGreaterThan(60);
  });

  it('heals the Troll for an opening left alone, never past full', () => {
    const troll = (boss: number): Duel => ({ ...startDuel(3, { power: 155, slots: [] }, () => 0), intent: 'open', boss });
    expect(playRound(troll(10), 'guard', () => 0)).toMatchObject({ boss: 13, last: { bossHealed: 3 } });
    expect(playRound(troll(20), null, () => 0)).toMatchObject({ boss: 21, last: { bossHealed: 1 } });
    expect(playRound(troll(10), 'strike', () => 0)).toMatchObject({ boss: 8, last: { bossHealed: 0 } });
  });

  it('takes the charge with the Captain’s blow, unless it was turned aside', () => {
    const captain = (wards: number): Duel => ({ ...startDuel(5, { power: 310, slots: [] }, () => 0), intent: 'quick', focus: 2, wards });
    expect(playRound(captain(0), 'dodge', () => 0)).toMatchObject({ focus: 0, last: { stolen: true } });
    expect(playRound(captain(1), 'dodge', () => 0)).toMatchObject({ focus: 2, last: { stolen: false } });
  });

  it('plays a run up to the first slip: 1 damage for each right answer, one heart for the slip, a charge for a clean one', () => {
    const knight: Duel = { ...startDuel(6, { power: 420, slots: ['weapon'] }, () => 0), run: ['heavy', 'quick', 'open'] };
    expect(knight.style).toBe('run');
    expect(playRun(knight, ['dodge', 'guard', 'strike'], () => 0)).toMatchObject({ boss: 22, hearts: 3, focus: 1, last: { answered: 3, right: true } });
    expect(playRun(knight, ['dodge', 'strike'], () => 0)).toMatchObject({ boss: 25, hearts: 2, focus: 0, last: { answered: 1, intent: 'quick', move: 'strike' } });
    expect(playRun(knight, [null], () => 0)).toMatchObject({ boss: 26, hearts: 2, last: { answered: 0, move: null } });
    // A sign's answer means nothing here, and the special works in any round.
    expect(playRound(knight, 'dodge', () => 0)).toBe(knight);
    expect(playRound({ ...knight, focus: 3 }, 'special', () => 0).boss).toBe(22);
    const runs = (zone: number, boss = 1) => startDuel(zone, { power: 1, slots: [], boons: { ...NO_BOONS, wound: bossHealth(zone) * (1 - boss) } }, () => 0).run.length;
    expect([runs(6), runs(6, 0.5), runs(9), runs(9, 0.5), runs(10, 0.25)]).toEqual([3, 4, 3, 4, 4]);
  });

  it('hits the weak spot by how near the mark it is loosed, twice as easily while seeing through it', () => {
    const giant: Duel = { ...startDuel(7, { power: 550, slots: [] }, () => 0), spot: { mark: 0.5, phase: 0 } };
    expect([0.5, 0.56, 0.6, 0.65, 0.7].map((x) => shotAt(giant, x))).toEqual(['clean', 'clean', 'graze', 'graze', 'miss']);
    expect(shotAt({ ...giant, sight: 1 }, 0.63)).toBe('clean');
    expect(playShot(giant, 0.5, () => 0)).toMatchObject({ boss: 30, hearts: 3, focus: 1 });
    expect(playShot(giant, 0.6, () => 0)).toMatchObject({ boss: 31, hearts: 3, focus: 0 });
    for (const miss of [0.9, null]) expect(playShot(giant, miss, () => 0)).toMatchObject({ boss: 32, hearts: 2, focus: 0 });
    // To and fro in 1220 ms each way.
    expect([0, 610, 1220, 1830].map((ms) => +spotAt(giant, ms).toFixed(3))).toEqual([0, 0.5, 1, 0.5]);
    expect([fogAround(giant), fogAround(startDuel(4, { power: 220, slots: [] }, () => 0))]).toEqual([0, 0.18]);
  });

  it('takes the Dragon through all three kinds', () => {
    const dragon = (boss: number) => styleAt({ zone: 10, boss, maxBoss: 42 });
    expect([42, 29, 28, 15, 14, 1].map(dragon)).toEqual(['far', 'far', 'signs', 'signs', 'run', 'run']);
  });

  it('gives each equipped slot its perk', () => {
    expect(answerMs(start(['boots'])) - answerMs(start())).toBe(750);
    expect(playRound(at('open', { slots: ['weapon'] }), 'strike', () => 0).boss).toBe(11);
    expect(start(['trinket']).focus).toBe(1);
    const first = playRound(at('heavy', { wards: 1 }), 'strike', () => 0);
    expect(first).toMatchObject({ hearts: 3, wards: 0, last: { blocked: true, hurt: 0 } });
    expect(playRound({ ...first, intent: 'heavy' }, 'guard', () => 0).hearts).toBe(1);
  });

  it('rages from half health, with less time to answer; later bosses give less', () => {
    expect([isRaging(at('open', { boss: 8 })), isRaging(at('open', { boss: 7 }))]).toEqual([false, true]);
    expect([answerMs(at('open')), answerMs(at('open', { boss: 7 })), answerMs(start(NONE, 1000, 8)), answerMs(start(NONE, 1000, 10))]).toEqual([3500, 2800, 2450, 3225]);
  });

  it('ends when either side is out, a last exchange going to the hero, and then ignores moves', () => {
    const won = playRound(at('heavy', { boss: 1, hearts: 1 }), 'strike', () => 0);
    expect(won.over).toBe('won');
    expect(playRound(won, 'strike', () => 0)).toBe(won);
    expect(playRound(at('heavy', { hearts: 1 }), 'guard', () => 0).over).toBe('lost');
  });

  /** The share of `n` duels won by a player who reads a tell right with chance `skill`. */
  const winRate = (zone: number, slots: Slot[], power: number, skill: number, n = 200, boons = NO_BOONS, move: TakenMove = { id: 'great', rank: 1 }) => {
    let won = 0;
    for (let i = 0; i < n; i++) {
      const rng = seededRng(`duel-${zone}-${i}`);
      let d = startDuel(zone, { power, slots, boons, move }, rng);
      const answer = (intent: BossIntent) => {
        const wrong = (['strike', 'guard', 'dodge'] as const).filter((m) => m !== RIGHT[intent]);
        return rng() < skill ? RIGHT[intent] : wrong[rng() < 0.5 ? 0 : 1];
      };
      for (let round = 0; !d.over; round++) {
        if (round > 200) throw new Error(`Duel ${i} with boss ${zone} never ends`);
        // Seeing through a round names its blows: nobody gets those wrong.
        if (d.focus === FOCUS_FULL) d = playRound(d, 'special', rng);
        else if (d.style === 'signs') d = playRound(d, d.sight ? RIGHT[d.intent] : answer(d.intent), rng);
        else if (d.style === 'run') d = playRun(d, d.sight ? d.run.map((i) => RIGHT[i]) : d.run.map(answer), rng);
        // Somebody guessing looses at any old time, and now and then hits.
        else d = playShot(d, skill > 0.5 && rng() < skill ? d.spot.mark : rng(), rng);
      }
      if (d.over === 'won') won++;
    }
    return won / n;
  };

  it('is winnable by reading the tells, not by hammering one button, and easier with power to spare', () => {
    for (const z of ZONES) {
      const slots = z.k <= 2 ? NONE : ALL;
      expect([z.k, winRate(z.k, slots, z.bossPower, 1)]).toEqual([z.k, 1]);
      expect(winRate(z.k, slots, z.bossPower, 1 / 3)).toBeLessThan(0.1);
      expect(winRate(z.k, slots, z.bossPower * 1.3, 0.7)).toBeGreaterThan(winRate(z.k, slots, z.bossPower, 0.7));
    }
    // One wrong answer in four can lose the first boss, and one in ten rarely does.
    const careless = winRate(1, NONE, 55, 0.75);
    expect(careless).toBeGreaterThan(0.45);
    expect(careless).toBeLessThan(0.8);
    expect(winRate(1, NONE, 55, 0.9)).toBeGreaterThan(0.85);
    expect(winRate(10, ALL, 1000, 0.85)).toBeGreaterThan(0.75);
  });

  it('takes the village and the relic: hearts, time, a harder strike, charge, wards and fewer feints', () => {
    const boons = { ...NO_BOONS, hearts: 3, answerMs: 600, strike: 1, focus: 1, wards: 1, feintsOffPct: 50 };
    const d = startDuel(1, { power: 55, slots: ALL, boons }, () => 0);
    expect(d).toMatchObject({ hearts: 7, focus: 2, wards: 2 });
    expect(answerMs(d)).toBe(3500 + 750 + 600);
    expect(playRound({ ...d, intent: 'open' }, 'strike', () => 0).boss).toBe(10);
    expect(feintChance(10, 50)).toBe(0.225);
  });

  it('stays a duel with everything the village and a relic can give: guessing still loses', () => {
    const chapel: Standing[] = [{ buildingId: 'chapel', level: 3 }, { buildingId: 'watchtower', level: 3 }];
    for (const z of [5, 7, 10]) {
      const power = ZONES[z - 1].bossPower;
      const boons = boonsOf(chapel, Math.min(7, z - 1));
      expect(winRate(z, ALL, power, 1 / 3, 200, boons)).toBeLessThan(0.5);
      expect(winRate(z, ALL, power, 0.7, 200, boons)).toBeGreaterThan(winRate(z, ALL, power, 0.7));
    }
  });

  it('stays a duel with every preparation from the road as well (§7.8)', () => {
    const chapel: Standing[] = [{ buildingId: 'chapel', level: 3 }, { buildingId: 'watchtower', level: 3 }];
    const all: Preparation[] = [prepared('archery', 2), prepared('brewing', 2), prepared('sparring', 2), { kind: 'ward', amount: 1 }];
    // With each move at the best the road there can have taught it: two zones a rank.
    for (const id of ['great', 'wind', 'eye'] as const) {
      for (const { k: z, bossPower } of ZONES) {
        const slots = z <= 2 ? NONE : ALL;
        const boons = withPreparations(z <= 2 ? NO_BOONS : boonsOf(chapel, Math.min(7, z - 1)), all);
        const rank = Math.min(3, Math.ceil(z / 2)) as Rank;
        const [guessing, reading] = [1 / 3, 0.7].map((skill) => winRate(z, slots, bossPower, skill, 400, boons, { id, rank }));
        expect([id, z, guessing < 0.5, reading > 0.6, guessing, reading]).toEqual([id, z, true, true, guessing, reading]);
      }
    }
  });

  it('feints only while raging, more the further the boss, never with the real intent', () => {
    expect([feintChance(1), feintChance(10)]).toEqual([0.18, 0.45]);
    expect(FEINT_SHARE).toBe(0.4);
    // Calm: the rng would feint, but a calm boss never does.
    expect(playRound(at('open'), 'strike', () => 0).feint).toBeNull();
    const rng = seededRng('feints');
    let feints = 0;
    // The Dragon on the ground. Its second blows are never feints, so they are left out.
    let d: Duel = { ...start(NONE, 55, 10), style: 'signs', boss: 1e6, maxBoss: 2e6, hearts: 1e9 };
    let rounds = 0;
    while (rounds < 2000) {
      d = playRound(d, 'guard', rng);
      if (d.follow) {
        expect(d.feint).toBeNull();
        continue;
      }
      rounds++;
      if (d.feint) {
        feints++;
        expect(d.feint).not.toBe(d.intent);
      }
    }
    expect(feints / 2000).toBeGreaterThan(0.4);
    expect(feints / 2000).toBeLessThan(0.5);
  });

  it('never repeats an intent three times running, nor goes four rounds without an opening', () => {
    const rng = seededRng('intents');
    let d: Duel = { ...start(), boss: 1e9, maxBoss: 1e9, hearts: 1e9 };
    const seen: BossIntent[] = [];
    for (let i = 0; i < 500; i++) {
      seen.push(d.intent);
      d = playRound(d, 'guard', rng);
    }
    for (let i = 3; i < seen.length; i++) {
      expect(new Set(seen.slice(i - 2, i + 1)).size).toBeGreaterThan(1);
      expect(seen.slice(i - 3, i + 1)).toContain('open');
    }
  });
});

describe('the duel moves (§7.6)', () => {
  it('start with the great blow, and take a lesson each until all nine ranks are known', () => {
    const ranks = ranksOf([]);
    expect(ranks).toEqual({ great: 1, wind: 0, eye: 0 });
    expect([roomToLearn(ranks, 7), roomToLearn(ranks, 8)]).toEqual([true, false]);
    expect(roomToLearn(ranksOf([{ id: 'great', rank: 3 }, { id: 'wind', rank: 3 }, { id: 'eye', rank: 3 }]), 0)).toBe(false);
    expect(takenMove(ranksOf([{ id: 'eye', rank: 2 }]), 'eye')).toEqual({ id: 'eye', rank: 2 });
    // Chosen but not known: the great blow.
    expect(takenMove(ranksOf([{ id: 'great', rank: 2 }]), 'wind')).toEqual({ id: 'great', rank: 2 });
  });
});

describe('T13 — what a boss demands (§7.7)', () => {
  const placed = (entries: [TrackId, number][]) => new Map(entries);

  it('asks one level above where each demanded track stands on entering the zone', () => {
    expect(demandTargets(1, placed([['walk', 3], ['push', 5], ['legs', 2]]))).toEqual([{ trackId: 'legs', target: 3 }]);
    expect(demandTargets(10, placed([['walk', 9], ['push', 8], ['legs', 8], ['mobility', 5]]))).toEqual([
      { trackId: 'walk', target: 10 },
      { trackId: 'push', target: 9 },
      { trackId: 'legs', target: 9 },
    ]);
  });

  it('asks nothing of a track not placed yet, and no more than its ceiling', () => {
    expect(demandTargets(4, placed([['walk', 4], ['push', 4], ['legs', 4]]))).toEqual([]);
    expect(demandTargets(8, placed([['walk', 12], ['mobility', 5]]))).toEqual([
      { trackId: 'walk', target: 12 },
      { trackId: 'mobility', target: 5 },
    ]);
  });

  it('is met once every target is reached, and canFace needs it as well as power', () => {
    const status = demandStatus([{ trackId: 'legs', target: 4 }], placed([['legs', 3]]));
    expect(status).toEqual([{ trackId: 'legs', target: 4, stat: 'Endurance', level: 3, met: false }]);
    expect([demandsMet(status), canFace(1, 60, status), canFace(1, 60)]).toEqual([false, false, true]);
    const met = demandStatus([{ trackId: 'legs', target: 4 }], placed([['legs', 5]]));
    expect([demandsMet(met), canFace(1, 55, met), canFace(1, 54, met)]).toEqual([true, true, false]);
  });
});

describe('T14 — the village and relics (§3.5–3.6)', () => {
  it('sums each building at its level with the worn relic', () => {
    expect(boonsOf([], null)).toEqual(NO_BOONS);
    const village: Standing[] = [
      { buildingId: 'well', level: 2 },
      { buildingId: 'bakery', level: 3 },
      { buildingId: 'chapel', level: 1 },
    ];
    expect(boonsOf(village, null)).toEqual({ ...NO_BOONS, graceDays: 2, conditioningPct: 30, hearts: 1 });
    // The Boar's Tusk, then the Hag's Ladle.
    expect(boonsOf(village, 1).hearts).toBe(2);
    expect(boonsOf(village, 4)).toMatchObject({ conditioningPct: 40, hearts: 1 });
    expect([festivalGold(1, []), festivalGold(3, village)]).toEqual([0, 180]);
  });

  it('the well holds the drain back a day a level; the bakery adds to each session', () => {
    const last = '2026-03-01T12:00:00.000Z';
    const start = hero({ conditioning: 3360, lastSessionAt: last });
    expect(steps(start, fixed(1000), 73).state.conditioning).toBe(3350);
    expect(steps(start, { ...fixed(1000), graceDays: 1 }, 96).state.conditioning).toBe(3360);
    expect(steps(start, { ...fixed(1000), graceDays: 1 }, 97).state.conditioning).toBe(3350);
    expect(conditioningState(3360, last, '2026-03-05T12:00:00.000Z', 2)).toEqual({ kind: 'fresh', drainStartsInDays: 1 });
    expect(gainConditioning(1120, 'hard', 30)).toBe(1557);
    expect(gainConditioning(3300, 'easy', 30)).toBe(3360);
  });
});

describe('T15 — the forge (§8.5)', () => {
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
    expect([15, 13, 12, 9, 5, 4].map(finishOf)).toEqual(['masterwork', 'masterwork', 'fine', 'fine', 'plain', 'rough']);
  });

  it('is lit once the week reaches its goal, until used, and goes out after the week that follows', () => {
    const week = (weekStart: string, activeDays: number, forgedAt: string | null = null) => ({ weekStart, goal: 3, activeDays, forgedAt });
    const [w1, w2] = ['2026-03-02', '2026-03-09'];
    expect(forgeLit([week(w1, 2)], '2026-03-04')).toBeNull();
    expect(forgeLit([week(w1, 3)], '2026-03-04')).toBe(w1);
    expect(forgeLit([week(w1, 3, 'x')], '2026-03-04')).toBeNull();
    expect(forgeLit([week(w1, 3)], '2026-03-15')).toBe(w1);
    expect(forgeLit([week(w1, 3)], '2026-03-16')).toBeNull();
    // Two lit: the older first.
    expect(forgeLit([week(w2, 3), week(w1, 3)], '2026-03-14')).toBe(w1);
    expect(forgeLit([week(w2, 3), week(w1, 3, 'x')], '2026-03-14')).toBe(w2);
  });
});

describe('T16 — the week chest (§9.1)', () => {
  it('holds half as many tokens again as the tier points, rounded up', () => {
    expect([9, 6, 1].map((tierPoints) => chestReward({ goal: 3, tierPoints }).tokens)).toEqual([14, 9, 2]);
  });
});

describe('T17 — stops on the road (§7.8)', () => {
  const at = (zone: number, position: number, bossesCleared = zone - 1) => ({ zone, position, bossesCleared });

  it('comes to each landmark in turn, once, only on the way to a boss still standing', () => {
    expect([0, 1, 2].map((i) => landmarkPosition(1, i))).toEqual([2000, 5000, 8000]);
    expect(landmarkReached(at(1, 1999), [])).toBeNull();
    expect(landmarkReached(at(1, 2000), [])).toBe('1-0');
    // A hero camped before the boss still has every one to see, first to last.
    expect(landmarkReached(at(1, 10000), [])).toBe('1-0');
    expect(landmarkReached(at(1, 10000), ['1-0', '1-1'])).toBe('1-2');
    expect(landmarkReached(at(1, 10000), ['1-0', '1-1', '1-2'])).toBeNull();
    expect(landmarkReached(at(1, 10000, 2), [])).toBeNull();
  });

  const TRACKS_ALL: readonly TrackId[] = ['walk', 'push', 'legs', 'mobility', 'core'];

  it('draws no meeting that came lately, and a follow-up only once its quest is done, once', () => {
    const rng = seededRng('road');
    const past: PastMeeting[] = [];
    for (let i = 0; i < 400; i++) {
      const ref = drawMeeting(past, TRACKS_ALL, rng);
      expect(past.slice(0, MEETING_REST).map((p) => p.ref)).not.toContain(ref);
      const { follows } = meetingOf(ref);
      if (follows) expect(past.some((p) => p.ref === follows.meeting && p.choice === follows.choice && p.done)).toBe(true);
      past.unshift({ ref, choice: i % 2, done: i % 3 > 0 });
    }
    const count = (id: string) => past.filter((p) => p.ref === id).length;
    for (const m of MEETINGS) expect([m.id, m.follows ? count(m.id) === 1 : count(m.id) > 1]).toEqual([m.id, true]);
  });

  it('asks only for tracks the player has, and never runs out of people', () => {
    const rng = seededRng('early');
    const past: PastMeeting[] = [];
    for (let i = 0; i < 100; i++) {
      const ref = drawMeeting(past, ['walk', 'push', 'legs'], rng);
      for (const c of meetingOf(ref).choices) expect(['mobility', 'core']).not.toContain(c.goal.track);
      past.unshift({ ref, choice: null, done: false });
    }
  });

  it('meets somebody new only with nobody waiting, room for a quest, and about three days since the last', () => {
    const last = '2026-03-01T18:00:00.000Z';
    const due = (over: Partial<Parameters<typeof meetingDue>[0]>, hours: number) => meetingDue({ waiting: false, quests: 0, lastMetAt: last, ...over }, hoursAfter(last, hours));
    expect([due({ lastMetAt: null }, 0), due({}, MEETING_GAP_HOURS - 1), due({}, MEETING_GAP_HOURS), due({ quests: 0 }, 99)]).toEqual([true, false, true, true]);
    expect([due({ waiting: true }, 99), due({ quests: 1 }, 99)]).toEqual([false, false]);
  });

  it('counts the tasks a quest asks for, and pays gold by the zone and the tavern’s tokens on top', () => {
    const push = { trackId: 'push', tier: 'medium' } as const;
    expect([countsToward({ count: 3 }, push), countsToward({ count: 2, track: 'push' }, push), countsToward({ count: 2, track: 'legs' }, push), countsToward({ count: 1, hard: true }, push)]).toEqual([true, true, false, false]);
    expect(countsToward({ count: 1, track: 'push', hard: true }, { trackId: 'push', tier: 'hard' })).toBe(true);
    const none = { tokens: 0, gold: 0, ward: false, lesson: false, gear: false };
    expect(questReward({ tokens: 4 }, 3)).toEqual({ ...none, tokens: 4 });
    expect(questReward({ gold: 80 }, 3, 2)).toEqual({ ...none, tokens: 2, gold: 240 });
    expect([questReward({ ward: true }, 3), questReward({ lesson: true }, 3), questReward({ gear: true }, 3)]).toEqual([{ ...none, ward: true }, { ...none, lesson: true }, { ...none, gear: true }]);
  });

  it('counts a quest with a deed only when the player says they did it, on the right track', () => {
    const library = { count: 1, track: 'walk', deed: 'pass a library on the way' } as const;
    const walk = { trackId: 'walk', tier: 'easy' } as const;
    expect([countsToward(library, walk), countsToward(library, { ...walk, deed: true }), countsToward(library, { ...walk, trackId: 'push', deed: true })]).toEqual([false, true, false]);
  });

  it('pays gear for the slot of the track that finished the quest, rare at least', () => {
    expect(questDrop('push', 3, () => 0)).toEqual({ slot: 'weapon', name: 'Fine Wooden Sword', rarity: 'rare', power: 6, source: 'quest' });
    expect(questDrop('walk', 4, () => 0.99)).toMatchObject({ slot: 'boots', rarity: 'epic', power: 9 });
  });

  it('prepares by grade, and carries it into the duel', () => {
    expect([prepared('archery', 1), prepared('brewing', 2)]).toEqual([{ kind: 'wound', amount: 1 }, { kind: 'draught', amount: 2 }]);
    const all: Preparation[] = [prepared('archery', 2), prepared('brewing', 2), prepared('sparring', 2), { kind: 'ward', amount: 1 }];
    const d = startDuel(1, { power: 55, slots: [], boons: withPreparations(NO_BOONS, all) }, () => 0);
    expect(d).toMatchObject({ boss: 12, maxBoss: 14, hearts: 4, focus: 2, wards: 1 });
    // A fine draught also gives longer to answer; a fair one is the heart alone.
    expect(answerMs(d)).toBe(3900);
    expect(withPreparations(NO_BOONS, [prepared('brewing', 1)])).toEqual({ ...NO_BOONS, hearts: 1 });
    expect(withPreparations(NO_BOONS, [])).toEqual(NO_BOONS);
  });
});

describe('weeks (§9.1)', () => {
  it('start on the local Monday', () => {
    expect(weekStartOf('2026-12-07')).toBe('2026-12-07'); // Monday
    expect(weekStartOf('2026-12-11')).toBe('2026-12-07'); // Friday
    expect(weekStartOf('2026-12-13')).toBe('2026-12-07'); // Sunday
    expect(weekStartOf('2027-01-01')).toBe('2026-12-28'); // across a year
  });

  it('close once nothing more can be logged in them: on Monday only if Sunday is logged', () => {
    expect(lastClosedWeek('2026-12-15', false)).toBe('2026-12-07'); // Tuesday
    expect(lastClosedWeek('2026-12-14', true)).toBe('2026-12-07'); // Monday, Sunday logged
    expect(lastClosedWeek('2026-12-14', false)).toBe('2026-11-30'); // Monday, Sunday still open
  });

  it('lists the weeks between two dates', () => {
    expect(weeksBetween('2026-11-30', '2026-12-14')).toEqual(['2026-11-30', '2026-12-07', '2026-12-14']);
    expect(weeksBetween('2026-12-14', '2026-12-07')).toEqual([]);
  });
});

describe('reminders (§10)', () => {
  const walk = label('walk', 3);

  it('say the track and its three offers', () => {
    expect(reminderText('walk', 3)).toBe(`Today: Walking. Easy ${walk[0]} · Medium ${walk[1]} · Hard ${walk[2]}`);
  });

  it('cover seven days from today, following the rotation from the head', () => {
    const r = reminderSchedule({
      today: '2026-12-11',
      notifyTime: '07:30',
      todayLogged: false,
      head: 'push',
      available: ['walk', 'push', 'legs'],
      levels: { walk: 3, push: 2, legs: 4 },
    });
    expect(r.map((x) => x.date)).toEqual(['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17']);
    expect(r.map((x) => x.trackId)).toEqual(['push', 'legs', 'walk', 'push', 'legs', 'walk', 'push']);
    expect(r.every((x) => x.time === '07:30')).toBe(true);
    expect(`${r[2].title}. ${r[2].body}`).toBe(reminderText('walk', 3));
  });

  it('skip today once it is logged, the head then being tomorrow', () => {
    const r = reminderSchedule({ today: '2026-12-11', notifyTime: '08:00', todayLogged: true, head: 'legs', available: ['walk', 'push', 'legs'], levels: {} });
    expect(r).toHaveLength(6);
    expect(r[0]).toMatchObject({ date: '2026-12-12', trackId: 'legs' });
  });

  it('are empty with nothing in rotation', () => {
    expect(reminderSchedule({ today: '2026-12-11', notifyTime: '08:00', todayLogged: false, head: null, available: [], levels: {} })).toEqual([]);
  });
});

describe('promotion outlook', () => {
  const H =(feel: Feel = 'right'): WindowSession => ({ tier: 'hard', feel });
  const M: WindowSession = { tier: 'medium', feel: 'right' };

  it('counts the Hard days still needed, with the window sliding', () => {
    expect(hardDaysToPromote('push', 3, [])).toBe(4);
    expect(hardDaysToPromote('push', 3, [H(), M, H()])).toBe(2);
    // Two "Too much" Hard days hold it back until one slides out of the window of 6.
    expect(hardDaysToPromote('push', 3, [H('much'), H('much'), M, M])).toBe(5);
  });

  it('is null at the ceiling', () => {
    expect(hardDaysToPromote('walk', 12, [])).toBeNull();
  });
});

describe('floors view', () => {
  it('splits each zone into ten floors, the boss on the tenth', () => {
    expect(floorOf(1, 0)).toBe(1);
    expect(floorOf(1, 9999)).toBe(10);
    expect(floorOf(1, 10000)).toBe(10);
    expect(floorOf(3, 7000)).toBe(26);
  });
});

describe('§13 performance — a 30-day advance', () => {
  it('runs 720 steps in well under 50 ms', () => {
    const inputs: SimInputs = { walkLevel: 3, power: (c) => heroPower(basePower([3, 3, 3].map((level) => ({ level, training: 0 }))), 0, c) };
    const start = hero({ lastSessionAt: '2026-03-01T12:00:00.000Z', conditioning: 3360 });
    advance(start, inputs, hoursAfter(start.simAt, 720)); // warm-up
    const t0 = performance.now();
    const r = advance(start, inputs, hoursAfter(start.simAt, 720));
    const ms = performance.now() - t0;
    expect(r.steps).toBe(720);
    expect(ms).toBeLessThan(50);
  });
});

describe('dates', () => {
  it('adds and counts calendar days across month ends', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
  });
});

describe('progress mirror', () => {
  const changes = [
    { at: '2026-01-01T12:00:00.000Z', to: 2 },
    { at: '2026-02-01T12:00:00.000Z', to: 4 },
  ];

  it('reads the level in force at an instant, or the placement level', () => {
    expect(levelAt(changes, '2026-01-15T00:00:00.000Z')).toEqual({ level: 2, sincePlacement: false });
    expect(levelAt(changes, '2025-12-01T00:00:00.000Z')).toEqual({ level: 2, sincePlacement: true });
  });

  it('compares the old Hard with today’s Easy', () => {
    expect(mirrorSentence('walk', { level: 2, sincePlacement: false }, 4)).toBe(
      '8 weeks ago, your Hard walking was 12 min. Today your Easy is 12 min, and your Medium 15 min.',
    );
  });
});
