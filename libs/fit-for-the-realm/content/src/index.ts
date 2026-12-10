/**
 * Fit for the Realm's normative v1 data (fit-for-the-realm-spec.md §3): tracks, ladders,
 * cues, zones, item names, village buildings. Pure data, no logic, no imports.
 *
 * Phase 1 authors §3.1–3.2: the five tracks, their ladders and the how-to cues. Zones,
 * item names and the village arrive with the phases that use them.
 */

export type TrackId = 'walk' | 'push' | 'legs' | 'mobility' | 'core';

/** v1 is bodyweight only, so every `requires` is empty; the type is the future setting's seam (§16). */
export type EquipmentId = string;

export type RungUnit = 'min' | 'reps' | 's';

export interface Rung {
  /** Key into the track's `variants`. */
  readonly variant: string;
  readonly amount: number;
  readonly unit: RungUnit;
  readonly perSide: boolean;
  readonly requires: readonly EquipmentId[];
}

export interface Variant {
  /** Shown with the amount, e.g. "incline push-ups". Empty for tracks measured only in minutes. */
  readonly name: string;
  /** The one-line how-to (§3.2). */
  readonly cue: string;
}

export interface Track {
  readonly id: TrackId;
  readonly name: string;
  /** How the unit is done, shown under the offers. */
  readonly unitNote: string;
  readonly stat: string;
  readonly slot: 'boots' | 'weapon' | 'armor' | 'trinket' | 'shield';
  /** Finished played weeks needed (§9.3); 0 means from the start. */
  readonly unlockWeeks: number;
  readonly requires: readonly EquipmentId[];
  readonly variants: Readonly<Record<string, Variant>>;
  readonly ladder: readonly Rung[];
}

const rungs = (variant: string, unit: RungUnit, amounts: readonly number[], perSide = false): Rung[] =>
  amounts.map((amount) => ({ variant, amount, unit, perSide, requires: [] }));

export const TRACKS: Readonly<Record<TrackId, Track>> = {
  walk: {
    id: 'walk',
    name: 'Walking',
    unitNote: 'Minutes of brisk walking, at a pace where talking takes a little effort.',
    stat: 'Stamina',
    slot: 'boots',
    unlockWeeks: 0,
    requires: [],
    variants: {
      walk: { name: '', cue: 'Walk briskly: arms swinging, a pace where you can talk but would rather not sing.' },
    },
    ladder: rungs('walk', 'min', [5, 8, 10, 12, 15, 18, 20, 25, 30, 35, 40, 45, 50, 60]),
  },
  push: {
    id: 'push',
    name: 'Push',
    unitNote: 'Total reps, split into as many sets as you need.',
    stat: 'Strength',
    slot: 'weapon',
    unlockWeeks: 0,
    requires: [],
    variants: {
      wall: { name: 'wall push-ups', cue: 'Hands on the wall at shoulder height, body straight, chest to the wall and back.' },
      incline: { name: 'incline push-ups', cue: 'Hands on a sturdy table or counter edge, body in one line, chest down to the edge.' },
      knee: { name: 'knee push-ups', cue: 'On hands and knees, hips in line with your back, lower your chest to just above the floor.' },
      full: { name: 'push-ups', cue: 'Hands under shoulders, body straight from head to heels, chest to just above the floor.' },
    },
    ladder: [
      ...rungs('wall', 'reps', [5, 8, 12, 15]),
      ...rungs('incline', 'reps', [5, 8, 12]),
      ...rungs('knee', 'reps', [5, 8, 12]),
      ...rungs('full', 'reps', [3, 5, 8, 10, 12, 15]),
    ],
  },
  legs: {
    id: 'legs',
    name: 'Legs',
    unitNote: 'Total reps, split into as many sets as you need.',
    stat: 'Endurance',
    slot: 'armor',
    unlockWeeks: 0,
    requires: [],
    variants: {
      sitToStand: { name: 'sit-to-stands', cue: 'From a chair, stand all the way up without using your hands, then sit back down slowly.' },
      squat: { name: 'squats', cue: 'Feet shoulder-width apart, sit your hips back and down as far as is comfortable, then stand.' },
      split: { name: 'split squats', cue: 'One foot a long step ahead of the other, lower the back knee toward the floor, then rise.' },
    },
    ladder: [
      ...rungs('sitToStand', 'reps', [5, 8, 12, 15]),
      ...rungs('squat', 'reps', [8, 12, 15, 20, 25]),
      ...rungs('split', 'reps', [5, 8, 10, 12], true),
    ],
  },
  mobility: {
    id: 'mobility',
    name: 'Mobility',
    unitNote:
      'Minutes of the stretch routine: cat-cow, hip flexor stretch, hamstring stretch, thoracic rotation, calf stretch, child’s pose.',
    stat: 'Agility',
    slot: 'trinket',
    unlockWeeks: 2,
    requires: [],
    variants: {
      routine: {
        name: '',
        cue: 'Work through the six stretches in order, slowly, and repeat the round until the time is up.',
      },
    },
    ladder: rungs('routine', 'min', [3, 5, 7, 10, 12, 15, 20]),
  },
  core: {
    id: 'core',
    name: 'Core',
    unitNote: 'Reps or seconds, as the task says.',
    stat: 'Guard',
    slot: 'shield',
    unlockWeeks: 4,
    requires: [],
    variants: {
      deadBug: { name: 'dead bugs', cue: 'On your back, arms up, knees bent over hips; lower the opposite arm and leg, keeping your back flat.' },
      plank: { name: 'plank', cue: 'On forearms and toes, body straight from head to heels; hold without letting your hips sag.' },
      sidePlank: { name: 'side plank', cue: 'On one forearm and the side of your feet, hips lifted in a straight line; hold, then switch.' },
    },
    ladder: [
      ...rungs('deadBug', 'reps', [5, 8, 10], true),
      ...rungs('plank', 's', [15, 20, 30, 40, 50, 60]),
      ...rungs('sidePlank', 's', [20, 30, 45], true),
    ],
  },
};

/** §3.1 rotation order. */
export const ROTATION_ORDER: readonly TrackId[] = ['walk', 'push', 'legs', 'mobility', 'core'];

/** The tracks placed at first run (§11). */
export const STARTING_TRACKS: readonly TrackId[] = ROTATION_ORDER.filter((id) => TRACKS[id].unlockWeeks === 0);

/** The one-time first-run note (§11). */
export const DISCLAIMER =
  'Fit for the Realm is a game, not medical advice. Start easy, and stop if anything hurts. If you have a health condition, check with a doctor first.';

/** The spec phase this lib's data is complete through. */
export const CONTENT_PHASE = 1;
