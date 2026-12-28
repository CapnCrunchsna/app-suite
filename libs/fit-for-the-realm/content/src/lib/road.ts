/**
 * What the hero finds along the road (spec §3.7): three landmarks in each zone, each with a
 * mini-game that prepares for that zone's boss, and the meetings between them.
 */

export type MiniGame = 'archery' | 'brewing' | 'sparring';

/** What the hero can carry into the next boss's duel (§7.8): one of each kind at most. */
export type PreparationKind = 'wound' | 'draught' | 'charge' | 'ward';

export interface Landmark {
  readonly name: string;
  /** How far into the zone it stands, in percent of the zone's length. */
  readonly at: number;
  readonly game: MiniGame;
  /** What the hero sees on arriving. */
  readonly story: string;
}

/** What each mini-game prepares: one of it for a fair try, two for a fine one. */
export const PREPARES: Readonly<Record<MiniGame, PreparationKind>> = { archery: 'wound', brewing: 'draught', sparring: 'charge' };

const zone = (...places: readonly (readonly [name: string, game: MiniGame, story: string])[]): readonly Landmark[] =>
  places.map(([name, game, story], i) => ({ name, at: 20 + 30 * i, game, story }));

/** By zone: `LANDMARKS[k - 1]`, in the order the hero comes to them. */
export const LANDMARKS: readonly (readonly Landmark[])[] = [
  zone(
    ['The Barley Butts', 'archery', 'Farmhands shoot at straw here after the day’s work. Past the last target, the Old Boar’s back moves through the barley.'],
    ['Nan Tolley’s Stillroom', 'brewing', 'Bunches of herbs hang from every beam. Nan has a pot on, and no patience for people who stand about.'],
    ['The Threshing Floor', 'sparring', 'The harvest is in, so the floor is free. A retired guard is teaching anyone who will hold a stick.'],
  ),
  zone(
    ['Woodcutters’ Clearing', 'sparring', 'Axes down, sleeves up: the woodcutters settle arguments with staves, and they have room for one more.'],
    ['The Fallen Oak', 'archery', 'From the top of the trunk you can see the Wolf’s trail, and now and then the Wolf.'],
    ['The Charcoal Burners’ Hut', 'brewing', 'Smoke, and under it something sweeter. The burners brew against the cold, and share.'],
  ),
  zone(
    ['The High Fold', 'brewing', 'A shepherd’s hut with one window and forty jars. The labels wore off years ago.'],
    ['The Old Quarry', 'archery', 'The Troll sleeps on the far ledge. It is a long shot, and nobody has told you not to.'],
    ['The Ring of Stones', 'sparring', 'Hill folk have trained inside this ring for longer than anyone remembers. They nod you in.'],
  ),
  zone(
    ['The Heron Hide', 'archery', 'Reeds, a slit to shoot through, and the Hag’s lantern going to and fro over the water.'],
    ['The Eel-Catchers’ Raft', 'sparring', 'If you can keep your feet and your guard on a wet raft, you can keep them anywhere.'],
    ['The Lantern House', 'brewing', 'The keeper boils marsh herbs by the light she sells. She slides you a spoon.'],
  ),
  zone(
    ['The Toll House', 'sparring', 'The Captain’s men took the toll and left the practice yard. The toll keeper would like to see it used.'],
    ['The Roadside Shrine', 'brewing', 'Travellers leave herbs here for whoever comes next. Today that is you.'],
    ['The Broken Viaduct', 'archery', 'Three arches still stand. From the middle one, the bandits’ camp is in range.'],
  ),
  zone(
    ['The Herb Cloister', 'brewing', 'The roof is gone and the garden has done well out of it.'],
    ['The Old Drill Yard', 'sparring', 'Boot marks are worn into the flagstones. Stand in them and your feet know what to do.'],
    ['The Archers’ Gallery', 'archery', 'The slits look down on the hall where the Knight-Captain keeps its watch.'],
  ),
  zone(
    ['The Miners’ Rest', 'sparring', 'The miners are off shift, wide awake and looking for someone new to beat.'],
    ['Eagle Ledge', 'archery', 'The wind never stops up here, and the Giant is hard to miss. In theory.'],
    ['The Hot Spring', 'brewing', 'The water comes out of the rock already boiling, which saves half the work.'],
  ),
  zone(
    ['The Snowline Hut', 'brewing', 'A stove, a shelf of dried herbs, and a note: use what you need, leave what you can.'],
    ['The Ice Shelf', 'archery', 'The Wyrm’s shadow passes under the ice, then over it.'],
    ['The Bear Dancers’ Camp', 'sparring', 'They dance in bearskins to keep warm. It is a good deal faster than it looks.'],
  ),
  zone(
    ['Glasswind Terrace', 'archery', 'The ash has turned to glass in the heat. The Witch’s tower is a black line behind it.'],
    ['The Last Well', 'brewing', 'It is the only clean water for a day in any direction, and someone has left a pot.'],
    ['The Cinder Ring', 'sparring', 'Those who stayed in the Reach meet here at dusk, so as not to forget how to stand.'],
  ),
  zone(
    ['The Bone Field', 'sparring', 'Others came this far. One of them stayed to teach the rest.'],
    ['The Scale-Strewn Ledge', 'archery', 'The Dragon sheds here. Where a scale has come away, there is a paler patch.'],
    ['The Everburning Brazier', 'brewing', 'It was lit before there was a road. It will do to boil a pot.'],
  ),
];

/** What a choice gives. Hours are hours of walking, done at once (§7.8). */
export interface Gift {
  readonly hours?: number;
  readonly conditioning?: number;
  readonly tokens?: number;
  /** A ward for the next boss: one blow turned aside. */
  readonly ward?: true;
}

export interface Choice {
  readonly text: string;
  readonly gift: Gift;
  /** It costs gold: `MEETING_PRICE` × the zone. */
  readonly paid?: true;
  /** What happens. */
  readonly then: string;
}

export interface Meeting {
  readonly id: string;
  readonly glyph: string;
  readonly title: string;
  readonly story: string;
  readonly choices: readonly [Choice, Choice];
  /** Comes only after this meeting was answered with this choice, and once. */
  readonly follows?: { readonly meeting: string; readonly choice: 0 | 1 };
}

/** Gold a paid choice costs per zone: a little under a day's worth of the zone's own. */
export const MEETING_PRICE = 40;

const WALK: Gift = { hours: 24 };
const FAR: Gift = { hours: 48 };
const FIT: Gift = { conditioning: 168 };
const TOKENS: Gift = { tokens: 2 };
const WARD: Gift = { ward: true };

export const MEETINGS: readonly Meeting[] = [
  {
    id: 'miller',
    glyph: '🌾',
    title: 'A cart in the mud',
    story: 'A miller’s cart has sunk to the axle. The miller is explaining this to the horse.',
    choices: [
      { text: 'Put your shoulder to it', gift: FIT, then: 'It comes free all at once, and so do you. The miller waves until you are out of sight.' },
      { text: 'Lay a plank, and ask for a lift', gift: WALK, then: 'The wheel bites, the cart rolls, and you cover the next day’s road sitting on flour.' },
    ],
  },
  {
    id: 'lamb',
    glyph: '🐑',
    title: 'One lamb short',
    story: 'A shepherd counts the flock again, slowly, in case it comes out different this time.',
    choices: [
      { text: 'Search the slopes', gift: FIT, then: 'You find the lamb two hills over, very pleased with itself. You carry it back.' },
      { text: 'Say where you saw tracks', gift: WALK, then: 'The shepherd thanks you with a shortcut only sheep know about.' },
    ],
  },
  {
    id: 'lamb-home',
    glyph: '🔔',
    title: 'The shepherd again',
    story: 'The lamb you carried home is half a sheep now, and remembers you. So does the shepherd.',
    follows: { meeting: 'lamb', choice: 0 },
    choices: [
      { text: 'Take the bell from its collar', gift: WARD, then: 'The shepherd swears nothing with teeth has come near it yet.' },
      { text: 'Stay for supper', gift: FIT, then: 'There is a great deal of supper.' },
    ],
  },
  {
    id: 'pedlar',
    glyph: '🎒',
    title: 'A pedlar and a mule',
    story: 'The mule has sat down. The pedlar has decided this is a good place for a shop.',
    choices: [
      { text: 'Buy a map', gift: FAR, paid: true, then: 'It is a very good map. It even has the mule on it.' },
      { text: 'Share your water', gift: TOKENS, then: 'The mule gets up. The pedlar pays you in whetstones.' },
    ],
  },
  {
    id: 'ferry',
    glyph: '🛶',
    title: 'The ferryman is asleep',
    story: 'There is a river, a boat, and a hat with a ferryman under it.',
    choices: [
      { text: 'Row yourself over', gift: FIT, then: 'It is wider than it looked. You leave the boat tied up neatly on the wrong side.' },
      { text: 'Wake him and pay to go downriver', gift: FAR, paid: true, then: 'He rows as he sleeps: steadily, for hours.' },
    ],
  },
  {
    id: 'soldier',
    glyph: '🎖️',
    title: 'An old soldier',
    story: 'He sits on a milestone, watching the road as if it might try something.',
    choices: [
      { text: 'Ask how he kept his sword', gift: TOKENS, then: 'Oil, patience, and never lending it. He shows you all three.' },
      { text: 'Ask what kept him alive', gift: WARD, then: 'He unpins a dented badge and pins it on you. It is dented on one side only.' },
    ],
  },
  {
    id: 'soldier-again',
    glyph: '⚔️',
    title: 'The old soldier, on his feet',
    story: 'He has cleaned his own sword since you met. He would like to see whether he remembers how it works.',
    follows: { meeting: 'soldier', choice: 0 },
    choices: [
      { text: 'Trade blows until dusk', gift: FIT, then: 'He remembers.' },
      { text: 'Ask to borrow his shield strap', gift: WARD, then: 'He says to bring it back. He says it twice.' },
    ],
  },
  {
    id: 'minstrel',
    glyph: '🎵',
    title: 'A minstrel, stuck',
    story: 'She has a song about you. It is nearly finished. Nothing rhymes with what you did.',
    choices: [
      { text: 'Help with the verse', gift: TOKENS, then: 'You settle on something close enough. She pays her debts in good steel pins.' },
      { text: 'Walk along to the tune', gift: WALK, then: 'It is a marching song by the end, and the miles go by in fours.' },
    ],
  },
  {
    id: 'bridge',
    glyph: '🌉',
    title: 'Three planks missing',
    story: 'The bridge is mostly there.',
    choices: [
      { text: 'Mend it', gift: TOKENS, then: 'You find old nails, straighten them, and keep the ones left over.' },
      { text: 'Take a run at it', gift: WALK, then: 'You clear it with room to spare, and see no reason to stop running.' },
    ],
  },
  {
    id: 'twins',
    glyph: '🏁',
    title: 'Two children and a finish line',
    story: 'They have drawn a line across the road and are looking for somebody slow.',
    choices: [
      { text: 'Race them to the next village', gift: WALK, then: 'You lose. You are also a day further on.' },
      { text: 'Best of ten, here', gift: FIT, then: 'Four to six. They ask for ten more.' },
    ],
  },
  {
    id: 'hermit',
    glyph: '🕯️',
    title: 'A hermit',
    story: 'He has not spoken for a year, and does not start now. He moves over to make room.',
    choices: [
      { text: 'Sit with him', gift: FIT, then: 'Your breath slows to match his. You stand up lighter than you sat down.' },
      { text: 'Bow, and ask a blessing', gift: WARD, then: 'He thinks about it for some time, then taps you once on the forehead.' },
    ],
  },
  {
    id: 'hermit-again',
    glyph: '💬',
    title: 'The hermit, talking',
    story: 'He broke his silence the day after you left, and has a year of it to catch up on.',
    follows: { meeting: 'hermit', choice: 0 },
    choices: [
      { text: 'Hear about every path he knows', gift: WALK, then: 'The eleventh path turns out to be an excellent one.' },
      { text: 'Hear about his years as a smith', gift: TOKENS, then: 'He was a good one. You take notes.' },
    ],
  },
  {
    id: 'apprentice',
    glyph: '🔨',
    title: 'A smith’s apprentice',
    story: 'She is carrying more iron than she weighs, and it is all needed by dark.',
    choices: [
      { text: 'Take half the load', gift: FIT, then: 'You take the larger half. She pretends not to notice.' },
      { text: 'Hold the tongs for the smith', gift: TOKENS, then: 'An evening’s work, and an evening’s pay.' },
    ],
  },
  {
    id: 'goose',
    glyph: '🦢',
    title: 'A goose in the road',
    story: 'It is one goose. The queue behind you is eleven people long.',
    choices: [
      { text: 'Hold your ground', gift: FIT, then: 'It takes most of an hour, and all of your nerve. The queue applauds.' },
      { text: 'Buy it a loaf', gift: FAR, paid: true, then: 'It steps aside like a doorman. The queue carries you along for miles.' },
    ],
  },
  {
    id: 'goose-again',
    glyph: '🥖',
    title: 'The same goose',
    story: 'It has walked a very long way, and it knows exactly who buys bread.',
    follows: { meeting: 'goose', choice: 1 },
    choices: [
      { text: 'Let it come along', gift: WARD, then: 'Nobody gets past that goose. You have seen people try.' },
      { text: 'Walk faster', gift: WALK, then: 'It is right behind you. You make very good time.' },
    ],
  },
  {
    id: 'storm',
    glyph: '⛈️',
    title: 'A storm, and a barn',
    story: 'The sky goes the colour of slate. The barn is dry, and the road is still there.',
    choices: [
      { text: 'Rest in the hay', gift: FIT, then: 'You sleep like the hay does. In the morning nothing aches.' },
      { text: 'Walk through it', gift: WALK, then: 'You come out of the far side soaked, singing, and well ahead.' },
    ],
  },
  {
    id: 'mapmaker',
    glyph: '🧭',
    title: 'A mapmaker, counting',
    story: 'She is measuring the realm in footsteps and has just lost count.',
    choices: [
      { text: 'Count for her as you go', gift: WALK, then: 'Forty thousand, two hundred and six. You are a long way on when you write it down.' },
      { text: 'Hold the other end of the chain', gift: TOKENS, then: 'She gives you a few spare links. They are very good links.' },
    ],
  },
  {
    id: 'signpost',
    glyph: '🚩',
    title: 'A signpost with no arms',
    story: 'All four arms are in the ditch, and each one is certain of itself.',
    choices: [
      { text: 'Put them back up', gift: TOKENS, then: 'You are nearly sure about three of them. The brackets were worth saving.' },
      { text: 'Follow your nose', gift: WALK, then: 'Your nose is right, for once, and the road falls away behind you.' },
    ],
  },
  {
    id: 'weaver',
    glyph: '🧵',
    title: 'A weaver at her door',
    story: 'She looks at your cloak the way a healer looks at a cough.',
    choices: [
      { text: 'Take a red thread for luck', gift: WARD, then: 'She ties it round your wrist with a knot you could not undo if you wanted to.' },
      { text: 'Help her haul the wool in', gift: FIT, then: 'Wool is light. This much wool is not. She sends you off in a better cloak.' },
    ],
  },
  {
    id: 'bees',
    glyph: '🐝',
    title: 'Stand very still',
    story: 'That is all the beekeeper says. There is a humming noise, and it is on your hat.',
    choices: [
      { text: 'Stand very still', gift: TOKENS, then: 'After a while the hum moves on. The beekeeper pays for your trouble in wax and wire.' },
      { text: 'Do not stand still', gift: WALK, then: 'You have never covered ground like it.' },
    ],
  },
  {
    id: 'gate',
    glyph: '🚪',
    title: 'A gate with no wall',
    story: 'The gatekeeper wants a toll. The field on either side is open as far as you can see.',
    choices: [
      { text: 'Pay it, to be kind', gift: FAR, paid: true, then: 'He opens the gate with both hands. Behind it, it turns out, is the good road.' },
      { text: 'Offer to oil the hinges', gift: FIT, then: 'They are very old hinges. By the end your arms know it.' },
    ],
  },
  {
    id: 'stew',
    glyph: '🍲',
    title: 'Too much stew',
    story: 'The camp cook made enough for thirty. The thirty have not come.',
    choices: [
      { text: 'Sit down and eat', gift: FIT, then: 'You do the work of four or five of them.' },
      { text: 'Take a pot for the road', gift: WALK, then: 'You do not stop to cook for a day, and it shows.' },
    ],
  },
];
