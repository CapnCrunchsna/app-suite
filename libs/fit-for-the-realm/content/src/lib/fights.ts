/**
 * What the hero fights (spec §3.3, §7.6): each zone's lesser foes, met constantly on the road
 * (§12), and each boss's tells for the duel. Data only.
 */

/** What a boss is about to do: a blow to dodge, a jab to block, or an opening to hit. */
export type BossIntent = 'heavy' | 'quick' | 'open';

export interface BossTells {
  /** From the start of the duel. */
  readonly calm: Readonly<Record<BossIntent, string>>;
  /** Once the boss is down to half its health. */
  readonly rage: Readonly<Record<BossIntent, string>>;
}

/** Indexed by `k - 1`. */
export const BOSS_TELLS: readonly BossTells[] = [
  {
    calm: { heavy: 'It backs up and lowers its head.', quick: 'It tosses its tusks from side to side.', open: 'It snuffles at the spilled barley.' },
    rage: { heavy: 'It paws two deep furrows in the dirt.', quick: 'Its ears twitch left, right, left.', open: 'It shakes a broken stalk off its tusk.' },
  },
  {
    calm: { heavy: 'It crouches low, ears flat.', quick: 'It circles in, snapping.', open: 'It stops to howl.' },
    rage: { heavy: 'Its hackles lift, all the way down its back.', quick: 'It shows you one side of its teeth.', open: 'It licks a sore paw.' },
  },
  {
    calm: { heavy: 'It drags the club up over its shoulder.', quick: 'It jabs with its free hand.', open: 'It scratches its belly, puzzled.' },
    rage: { heavy: 'It spits in both palms.', quick: 'It twitches the club and watches your feet.', open: 'It looks around for the club it is holding.' },
  },
  {
    calm: { heavy: 'The marsh goes quiet and her staff glows.', quick: 'Her nails flick out of her sleeves.', open: 'She stirs her brew, muttering.' },
    rage: { heavy: 'Every frog stops at once.', quick: 'Green lights dart along her hem.', open: 'She counts on her fingers and loses her place.' },
  },
  {
    calm: { heavy: 'He takes the sabre in both hands.', quick: 'He winks and shifts his feet.', open: 'He glances at your purse.' },
    rage: { heavy: 'He stops smiling.', quick: 'He flips a coin and does not look at it.', open: 'He straightens his sash.' },
  },
  {
    calm: { heavy: 'The blue light in the helm narrows.', quick: 'The gauntlet twitches.', open: 'He salutes, as he once did.' },
    rage: { heavy: 'The empty helm tilts back, as if to pray.', quick: 'Rust shivers off his wrist.', open: 'He looks about for his banner.' },
  },
  {
    calm: { heavy: 'Both fists rise against the sky.', quick: 'Pebbles skip off its knuckles.', open: 'It settles with a long grinding sigh.' },
    rage: { heavy: 'The ground leans toward it.', quick: 'A crack runs down its arm, fast.', open: 'A bird lands on it, and it holds still.' },
  },
  {
    calm: { heavy: 'Its throat turns white with frost.', quick: 'A coil slides behind you.', open: 'It sheds a sheet of old ice.' },
    rage: { heavy: 'The wind dies. Your breath hangs.', quick: 'Ice ticks behind you, left then right.', open: 'It blinks a second pair of eyelids, slowly.' },
  },
  {
    calm: { heavy: 'Every ember in the air stops moving.', quick: 'Sparks run along her fingers.', open: 'Ash gets in her eyes.' },
    rage: { heavy: 'She closes her hand, and the fires go out.', quick: 'A cinder jumps from her sleeve.', open: 'She coughs on her own smoke.' },
  },
  {
    calm: { heavy: 'It breathes in, and the cave wind turns.', quick: 'The tail scrapes over the gold.', open: 'It counts its hoard from the corner of one eye.' },
    rage: { heavy: 'A light climbs its throat, scale by scale.', quick: 'One claw taps, twice.', open: 'It glances up at the sky it used to own.' },
  },
];

/** How a lesser foe is drawn (§12). */
export type FoeShape = 'rat' | 'bird' | 'spider' | 'imp' | 'slime' | 'wisp' | 'bones';

export interface Foe {
  readonly name: string;
  readonly shape: FoeShape;
  readonly colour: string;
}

const foe = (name: string, shape: FoeShape, colour: string): Foe => ({ name, shape, colour });

/** Each zone's lesser foes, indexed by `k - 1`. Presentation only: fighting them earns nothing of its own. */
export const FOES: readonly (readonly Foe[])[] = [
  [foe('Field Rat', 'rat', '#8a6f58'), foe('Thieving Crow', 'bird', '#2f3440')],
  [foe('Thorn Imp', 'imp', '#5f7d3c'), foe('Bark Spider', 'spider', '#4c3a2a')],
  [foe('Hill Goblin', 'imp', '#7f9150'), foe('Cave Bat', 'bird', '#5a4a5c')],
  [foe('Mire Slime', 'slime', '#6f9a4a'), foe('Marsh Light', 'wisp', '#b6f07a')],
  [foe('Road Bandit', 'imp', '#9a5a3c'), foe('Carrion Crow', 'bird', '#23262e')],
  [foe('Restless Bones', 'bones', '#e4dccb'), foe('Grave Light', 'wisp', '#8fdcff')],
  [foe('Rock Goblin', 'imp', '#7d8792'), foe('Cliff Spider', 'spider', '#4a4f58')],
  [foe('Frost Imp', 'imp', '#8cc4e2'), foe('Ice Slime', 'slime', '#a9dcf2')],
  [foe('Cinder Imp', 'imp', '#d9603a'), foe('Ashen Bones', 'bones', '#9d918c')],
  [foe('Ember Rat', 'rat', '#a8442e'), foe('Hoard Thief', 'bones', '#e3b341')],
];
