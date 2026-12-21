/**
 * Fit for the Realm's normative v1 data (fit-for-the-realm-spec.md §3): tracks, ladders,
 * cues, zones, item names, village buildings. Pure data, no logic, no imports.
 *
 * Phase 1 authors §3.1–3.2: the five tracks, their ladders and the how-to cues. Phase 2
 * adds the zones (§3.3), Phase 3 the item names (§3.4), Phase 6 the village (§3.5).
 */

export type TrackId = 'walk' | 'push' | 'legs' | 'mobility' | 'core';

/** v1 is bodyweight only, so every `requires` is empty; the type is the future setting's seam (§16). */
export type EquipmentId = string;

/** A gear slot (§3.1, §3.4); each track fills one. */
export type Slot = 'boots' | 'weapon' | 'armor' | 'trinket' | 'shield';

export type Rarity = 'common' | 'rare' | 'epic';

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
  readonly slot: Slot;
  /** Finished played weeks needed (§9.3); 0 means from the start. */
  readonly unlockWeeks: number;
  readonly requires: readonly EquipmentId[];
  readonly variants: Readonly<Record<string, Variant>>;
  /** The fixed stretch routine (§3.2), each stretch with its how-to; mobility only. */
  readonly routine?: readonly Variant[];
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
    unitNote: 'Minutes of six gentle stretches, done in order and repeated until the time is up.',
    stat: 'Agility',
    slot: 'trinket',
    unlockWeeks: 2,
    requires: [],
    variants: {
      routine: {
        name: '',
        cue: 'Hold or repeat each one for about 30 seconds, slowly, then move on. After the last, start the round again.',
      },
    },
    routine: [
      { name: 'Cat-cow', cue: 'On hands and knees, round your back up toward the ceiling, then let your belly sink as you look up.' },
      { name: 'Hip flexor stretch', cue: 'Kneel on one knee, other foot in front, and ease your hips forward until the front of the back hip stretches. Switch.' },
      { name: 'Hamstring stretch', cue: 'Sit with one leg straight, back tall, and lean toward that foot until the back of the thigh stretches. Switch.' },
      { name: 'Thoracic rotation', cue: 'For the upper back: on hands and knees, one hand behind your head, turn that elbow down toward the other arm, then up to the ceiling. Switch.' },
      { name: 'Calf stretch', cue: 'Hands on a wall, one leg back with its heel down and knee straight, and lean in. Switch.' },
      { name: 'Child’s pose', cue: 'Kneel, sit back on your heels, and fold forward with your arms stretched out on the floor.' },
    ],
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
      deadBug: { name: 'dead bugs', cue: 'Named for the pose: on your back, arms straight up and knees bent in the air, like a bug on its back. Slowly lower one arm behind your head and the opposite leg toward the floor, lower back pressed flat, then return and swap.' },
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

/** A zone of the road (§3.3). Lengths are in milli-leagues; power thresholds are §7.1 power. */
export interface Zone {
  /** 1-based, the `k` of §3.3 and `hero.zone`. */
  readonly k: number;
  readonly name: string;
  readonly length: number;
  /** `D`: the hero holds this zone while power ≥ D. */
  readonly holdAt: number;
  readonly boss: string;
  /** `B`: the boss can be fought once power ≥ B (§7.6). */
  readonly bossPower: number;
  readonly goldPerHour: number;
  /** The canvas backdrop (§12); placeholder art. */
  readonly colour: string;
  /** The tracks whose stats the boss demands besides power (§7.7), in the order shown. */
  readonly demands: readonly TrackId[];
}

const zone = (
  k: number,
  name: string,
  length: number,
  holdAt: number,
  boss: string,
  bossPower: number,
  goldPerHour: number,
  colour: string,
  demands: readonly TrackId[],
): Zone => ({
  k,
  name,
  length,
  holdAt,
  boss,
  bossPower,
  goldPerHour,
  colour,
  demands,
});

/** §3.3, in order; `ZONES[k - 1]` is zone `k`. */
export const ZONES: readonly Zone[] = [
  zone(1, 'Hearthfield', 10000, 0, 'Old Boar of the Barley', 55, 2, '#c9dd9a', ['legs']),
  zone(2, 'Brackenwood', 12000, 50, 'The Bracken Wolf', 100, 4, '#7fa86a', ['walk']),
  zone(3, 'Greystone Hills', 14000, 90, 'Hill Troll', 155, 6, '#a9ab9c', ['push']),
  zone(4, 'Fenmire Marsh', 16000, 140, 'The Bog Hag', 220, 8, '#7d8c6b', ['mobility']),
  zone(5, 'The Sunken Road', 18000, 200, 'Bandit Captain', 310, 10, '#b9a07a', ['core']),
  zone(6, 'Ruins of Calder', 20000, 280, 'The Hollow Knight-Captain', 420, 12, '#9a8f86', ['push', 'core']),
  zone(7, 'Ironpeak Pass', 22000, 380, 'Stone Giant', 550, 14, '#8e97a3', ['legs', 'push']),
  zone(8, 'The Frostspine', 24000, 500, 'Frost Wyrm', 715, 16, '#cfe2ec', ['walk', 'mobility']),
  zone(9, 'Ashen Reach', 26000, 650, 'The Ash Witch', 880, 18, '#8a7470', ['mobility', 'core']),
  zone(10, "The Dragon's Lair", 30000, 800, 'The Dragon', 1000, 20, '#a5574a', ['walk', 'push', 'legs']),
];

export * from './lib/fights.js';

/** The hero sheet's title once the Dragon has fallen (§7.6). */
export const LEGEND_TITLE = 'Legend of the Realm';

/**
 * §3.4: item names by slot and by the track level at the drop, in four bands
 * (L 1–3, 4–6, 7–9, 10+).
 */
export const ITEM_NAMES: Readonly<Record<Slot, readonly [string, string, string, string]>> = {
  boots: ['Worn Boots', 'Leather Boots', "Ranger's Boots", 'Windstride Boots'],
  weapon: ['Wooden Sword', 'Iron Sword', 'Steel Longsword', 'Dragonbane Blade'],
  armor: ['Padded Vest', 'Leather Jerkin', 'Mail Shirt', 'Plate Hauberk'],
  trinket: ['Copper Charm', 'Silver Amulet', 'Moonstone Amulet', 'Phoenix Feather'],
  shield: ['Plank Shield', 'Round Shield', 'Kite Shield', 'Tower Shield'],
};

/** §3.4 rarity prefix. */
export const RARITY_PREFIX: Readonly<Record<Rarity, string>> = { common: '', rare: 'Fine ', epic: 'Heroic ' };

/** Slot names for the hero sheet. */
export const SLOT_NAMES: Readonly<Record<Slot, string>> = {
  boots: 'Boots',
  weapon: 'Weapon',
  armor: 'Armor',
  trinket: 'Trinket',
  shield: 'Shield',
};

/** §3.5: the village's buildings, in the order they cost. */
export type BuildingId = 'well' | 'bakery' | 'smithy' | 'chapel' | 'tavern' | 'watchtower';

export interface Building {
  readonly id: BuildingId;
  readonly name: string;
  /** Gold, spent once. */
  readonly cost: number;
  /** The two-sentence story card it adds. */
  readonly story: string;
}

/** §3.5, cheapest first. Cosmetic: a building never touches power (§14.4). */
export const BUILDINGS: readonly Building[] = [
  {
    id: 'well',
    name: 'Well',
    cost: 50,
    story: 'The first thing a village needs is water close at hand. Folk come to draw it in the morning and stay to talk about your hero.',
  },
  {
    id: 'bakery',
    name: 'Bakery',
    cost: 120,
    story: 'Bread goes in before dawn and comes out as the road grows light. The baker keeps a loaf aside for whoever comes home from the road.',
  },
  {
    id: 'smithy',
    name: 'Smithy',
    cost: 250,
    story: 'A forge for mending what the road breaks. The smith asks after every dent in your gear and wants the story behind each one.',
  },
  {
    id: 'chapel',
    name: 'Chapel',
    cost: 400,
    story: 'A quiet room, and a bell that rings at dusk. Travellers light one candle for the road ahead and one for the road behind.',
  },
  {
    id: 'tavern',
    name: 'Tavern',
    cost: 600,
    story: 'A long table, a low fire, and a song about your hero. It grows a verse with every boss, and everyone knows the chorus.',
  },
  {
    id: 'watchtower',
    name: 'Watchtower',
    cost: 900,
    story: 'From the top you can see the whole road, from Hearthfield to the smoke over the far hills. A lamp burns there every night so your hero can find the way home.',
  },
];

/** The spec phase this lib's data is complete through. */
export const CONTENT_PHASE = 6;
