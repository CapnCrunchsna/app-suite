/**
 * What the hero finds along the road (spec §3.7): three landmarks in each zone, each with a
 * mini-game that prepares for that zone's boss, and the people met between them, who offer quests.
 */

import type { TrackId } from '../index.js';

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

/** What each mini-game prepares: one of it for a fair showing, two for a fine one. */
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

/** What a quest asks for: this many tasks logged, from one track, or Hard ones, or simply any (§3.7). */
export interface Goal {
  readonly count: number;
  readonly track?: TrackId;
  readonly hard?: true;
  /** Something to do along with the task, in the real world, read after "and". The player says whether they did. */
  readonly deed?: string;
}

/** What finishing a quest gives: one of these. */
export interface Gift {
  readonly tokens?: number;
  /** Gold for each zone the hero has come: this × the zone they were in when the quest was offered. */
  readonly gold?: number;
  /** A ward for the next boss: one blow turned aside. */
  readonly ward?: true;
  /** A duel lesson: one move learned or made better (§7.6). */
  readonly lesson?: true;
  /** A piece of gear, rare at least, for the slot of the track that finished the quest. */
  readonly gear?: true;
}

/** One of the two quests somebody on the road offers. */
export interface Choice {
  readonly text: string;
  readonly goal: Goal;
  readonly gift: Gift;
  /** What happens, told when the quest is done. */
  readonly then: string;
}

export interface Meeting {
  readonly id: string;
  readonly glyph: string;
  readonly title: string;
  readonly story: string;
  readonly choices: readonly [Choice, Choice];
  /** Comes only once this meeting's quest with this choice is done, and once. */
  readonly follows?: { readonly meeting: string; readonly choice: 0 | 1 };
}

const any = (count: number): Goal => ({ count });
const hard = (count: number): Goal => ({ count, hard: true });
const on = (track: TrackId, count: number): Goal => ({ track, count });
const hardOn = (track: TrackId): Goal => ({ track, count: 1, hard: true });
const tokens = (n: number): Gift => ({ tokens: n });
const GOLD: Gift = { gold: 80 };
const WARD: Gift = { ward: true };
const LESSON: Gift = { lesson: true };
const GEAR: Gift = { gear: true };
/** One task, with something done along the way. */
const deed = (what: string, track?: TrackId): Goal => ({ count: 1, ...(track && { track }), deed: what });

export const MEETINGS: readonly Meeting[] = [
  {
    id: 'miller',
    glyph: '🌾',
    title: 'A cart in the mud',
    story: 'A miller’s cart has sunk to the axle. The miller is explaining this to the horse.',
    choices: [
      { text: 'Put your shoulder to it', goal: on('push', 2), gift: tokens(4), then: 'It comes free all at once, and so do you. The miller waves until you are out of sight.' },
      { text: 'Lay planks, and lead the horse', goal: on('walk', 2), gift: GOLD, then: 'The wheel bites and the cart rolls. The miller pays in coin, lightly dusted with flour.' },
    ],
  },
  {
    id: 'lamb',
    glyph: '🐑',
    title: 'One lamb short',
    story: 'A shepherd counts the flock again, slowly, in case it comes out different this time.',
    choices: [
      { text: 'Search the slopes', goal: on('legs', 2), gift: tokens(4), then: 'You find the lamb two hills over, very pleased with itself. You carry it back.' },
      { text: 'Watch the rest of the flock', goal: any(3), gift: GOLD, then: 'Nothing else goes missing. The shepherd pays you for the quiet.' },
    ],
  },
  {
    id: 'lamb-home',
    glyph: '🔔',
    title: 'The shepherd again',
    story: 'The lamb you carried home is half a sheep now, and remembers you. So does the shepherd.',
    follows: { meeting: 'lamb', choice: 0 },
    choices: [
      { text: 'Earn the bell from its collar', goal: any(3), gift: WARD, then: 'The shepherd swears nothing with teeth has come near it yet.' },
      { text: 'Work for your supper', goal: hard(2), gift: tokens(4), then: 'There is a great deal of supper.' },
    ],
  },
  {
    id: 'pedlar',
    glyph: '🎒',
    title: 'A pedlar and a mule',
    story: 'The mule has sat down. The pedlar has decided this is a good place for a shop.',
    choices: [
      { text: 'Lift the mule', goal: hardOn('legs'), gift: GEAR, then: 'The mule gets up, mostly from surprise. The pedlar lets you pick something off its back.' },
      { text: 'Mind the shop', goal: any(3), gift: GOLD, then: 'You sell two buckles and a map. The map has the mule on it.' },
    ],
  },
  {
    id: 'ferry',
    glyph: '🛶',
    title: 'The ferryman is asleep',
    story: 'There is a river, a boat, and a hat with a ferryman under it.',
    choices: [
      { text: 'Row yourself over', goal: hardOn('push'), gift: tokens(3), then: 'It is wider than it looked. You leave the boat tied up neatly on the wrong side.' },
      { text: 'Take his shift', goal: any(3), gift: GOLD, then: 'He wakes at last, and is surprised to find he has been working. He gives you half.' },
    ],
  },
  {
    id: 'soldier',
    glyph: '🎖️',
    title: 'An old soldier',
    story: 'He sits on a milestone, watching the road as if it might try something.',
    choices: [
      { text: 'Ask how he kept his sword', goal: hard(2), gift: LESSON, then: 'Oil, patience, and never lending it. Then he stands up, slowly, and shows you how he used it.' },
      { text: 'Ask what kept him alive', goal: on('walk', 2), gift: WARD, then: 'He unpins a dented badge and pins it on you. It is dented on one side only.' },
    ],
  },
  {
    id: 'soldier-again',
    glyph: '⚔️',
    title: 'The old soldier, on his feet',
    story: 'He has cleaned his own sword since you met. He would like to see whether he remembers how it works.',
    follows: { meeting: 'soldier', choice: 0 },
    choices: [
      { text: 'Trade blows until dusk', goal: hard(3), gift: LESSON, then: 'He remembers. By dusk you have learned some of it too.' },
      { text: 'Earn the loan of his shield strap', goal: on('push', 2), gift: WARD, then: 'He says to bring it back. He says it twice.' },
    ],
  },
  {
    id: 'minstrel',
    glyph: '🎵',
    title: 'A minstrel, stuck',
    story: 'She has a song about you. It is nearly finished. It needs you to do something that rhymes.',
    choices: [
      { text: 'Do something worth a verse', goal: hard(2), gift: tokens(4), then: 'It doesn’t rhyme, but it is close enough. She pays her debts in good steel pins.' },
      { text: 'Walk along to the tune', goal: on('walk', 2), gift: GOLD, then: 'It is a marching song by the end. The next village throws coins.' },
    ],
  },
  {
    id: 'bridge',
    glyph: '🌉',
    title: 'Three planks missing',
    story: 'The bridge is mostly there.',
    choices: [
      { text: 'Mend it', goal: on('push', 2), gift: tokens(4), then: 'You find old nails, straighten them, and keep the ones left over.' },
      { text: 'Carry people across', goal: on('legs', 2), gift: GOLD, then: 'Most of them tip. One of them is a goat.' },
    ],
  },
  {
    id: 'twins',
    glyph: '🏁',
    title: 'Two children and a finish line',
    story: 'They have drawn a line across the road and are looking for somebody slow.',
    choices: [
      { text: 'Race them to the next village', goal: hardOn('walk'), gift: tokens(3), then: 'You lose. They are very gracious about it.' },
      { text: 'Best of ten, here', goal: on('legs', 2), gift: GOLD, then: 'Four to six. Their grandmother had money on you not giving up.' },
    ],
  },
  {
    id: 'hermit',
    glyph: '🕯️',
    title: 'A hermit',
    story: 'He has not spoken for a year, and does not start now. He moves over to make room.',
    choices: [
      { text: 'Sit with him', goal: on('mobility', 2), gift: tokens(4), then: 'Your breath slows to match his. You stand up lighter than you sat down.' },
      { text: 'Bow, and earn a blessing', goal: any(3), gift: WARD, then: 'He thinks about it for some time, then taps you once on the forehead.' },
    ],
  },
  {
    id: 'hermit-again',
    glyph: '💬',
    title: 'The hermit, talking',
    story: 'He broke his silence the day after you left, and has a year of it to catch up on.',
    follows: { meeting: 'hermit', choice: 0 },
    choices: [
      { text: 'Try every path he knows', goal: on('walk', 2), gift: GOLD, then: 'There is a purse on the eleventh. He says it has been there all year.' },
      { text: 'Work the way he did as a smith', goal: hard(2), gift: GEAR, then: 'He was a good one. He puts your name on what you made.' },
    ],
  },
  {
    id: 'apprentice',
    glyph: '🔨',
    title: 'A smith’s apprentice',
    story: 'She is carrying more iron than she weighs, and there is more of it at home.',
    choices: [
      { text: 'Take half the load', goal: hard(3), gift: GEAR, then: 'You take the larger half. She pretends not to notice, and makes you something out of it.' },
      { text: 'Walk ahead and clear the road', goal: on('walk', 2), gift: GOLD, then: 'It is all in by dark. The smith pays on the spot.' },
    ],
  },
  {
    id: 'goose',
    glyph: '🦢',
    title: 'A goose in the road',
    story: 'It is one goose. The queue behind you is eleven people long.',
    choices: [
      { text: 'Hold your ground', goal: hardOn('core'), gift: tokens(3), then: 'It takes most of an hour, and all of your nerve. The queue applauds.' },
      { text: 'Go and fetch it a loaf', goal: on('walk', 2), gift: GOLD, then: 'It steps aside like a doorman. The queue passes a hat round for you.' },
    ],
  },
  {
    id: 'goose-again',
    glyph: '🥖',
    title: 'The same goose',
    story: 'It has walked a very long way, and it knows exactly who fetches bread.',
    follows: { meeting: 'goose', choice: 1 },
    choices: [
      { text: 'Let it come along', goal: any(3), gift: WARD, then: 'Nobody gets past that goose. You have seen people try.' },
      { text: 'Walk faster', goal: hardOn('walk'), gift: tokens(3), then: 'It is right behind you. You make very good time.' },
    ],
  },
  {
    id: 'storm',
    glyph: '⛈️',
    title: 'A storm, and a barn',
    story: 'The sky goes the colour of slate. The barn is dry, if somebody can shut its doors.',
    choices: [
      { text: 'Stretch out in the hay', goal: on('mobility', 2), gift: tokens(4), then: 'You sleep like the hay does. In the morning nothing aches.' },
      { text: 'Hold the doors', goal: on('push', 2), gift: GOLD, then: 'The barn stands. So does the farmer’s good opinion of you, which comes with a purse.' },
    ],
  },
  {
    id: 'mapmaker',
    glyph: '🧭',
    title: 'A mapmaker, counting',
    story: 'She is measuring the realm in footsteps and has just lost count.',
    choices: [
      { text: 'Count for her as you go', goal: on('walk', 2), gift: tokens(4), then: 'Forty thousand, two hundred and six. She checks it. It is right.' },
      { text: 'Hold the other end of the chain', goal: any(3), gift: GOLD, then: 'She gives you a few spare links. They turn out to be silver.' },
    ],
  },
  {
    id: 'signpost',
    glyph: '🚩',
    title: 'A signpost with no arms',
    story: 'All four arms are in the ditch, and each one is certain of itself.',
    choices: [
      { text: 'Put them back up', goal: hardOn('push'), gift: tokens(3), then: 'You are nearly sure about three of them. The brackets were worth saving.' },
      { text: 'Walk each road and see', goal: on('walk', 2), gift: GOLD, then: 'Three go where they say. The fourth goes to an inn that was giving up hope.' },
    ],
  },
  {
    id: 'weaver',
    glyph: '🧵',
    title: 'A weaver at her door',
    story: 'She looks at your cloak the way a healer looks at a cough.',
    choices: [
      { text: 'Help her haul the wool in', goal: on('legs', 2), gift: GEAR, then: 'Wool is light. This much wool is not. She sends you off in a better cloak.' },
      { text: 'Earn a red thread for luck', goal: any(3), gift: WARD, then: 'She ties it round your wrist with a knot you could not undo if you wanted to.' },
    ],
  },
  {
    id: 'bees',
    glyph: '🐝',
    title: 'Stand very still',
    story: 'That is all the beekeeper says. There is a humming noise, and it is on your hat.',
    choices: [
      { text: 'Stand very still', goal: on('core', 2), gift: tokens(4), then: 'After a while the hum moves on. The beekeeper pays for your trouble in wax and wire.' },
      { text: 'Do not stand still', goal: on('walk', 2), gift: GOLD, then: 'You have never covered ground like it. The beekeeper returns your hat, with something in it.' },
    ],
  },
  {
    id: 'gate',
    glyph: '🚪',
    title: 'A gate with no wall',
    story: 'The gatekeeper wants a toll. The field on either side is open as far as you can see.',
    choices: [
      { text: 'Offer to free the hinges', goal: on('push', 2), gift: tokens(4), then: 'They are very old hinges. By the end your arms know it.' },
      { text: 'Keep the gate for a while', goal: any(3), gift: GOLD, then: 'Eleven people pay. Not one of them tries the field.' },
    ],
  },
  {
    id: 'stew',
    glyph: '🍲',
    title: 'Too much stew',
    story: 'The camp cook made enough for thirty. The thirty have not come.',
    choices: [
      { text: 'Work up an appetite', goal: hard(3), gift: tokens(6), then: 'You do the eating of four or five of them.' },
      { text: 'Go and find the thirty', goal: on('walk', 2), gift: GOLD, then: 'They were at the wrong camp. They are extremely grateful.' },
    ],
  },
  {
    id: 'librarian',
    glyph: '📚',
    title: 'A book, nine years late',
    story: 'A librarian has come a very long way to fetch it. She has the book now. What she hasn’t got is the legs to go back.',
    choices: [
      { text: 'See it home', goal: deed('pass a library on the way', 'walk'), gift: LESSON, then: 'It turns out to be a book about fencing. She lets you read it first.' },
      { text: 'Carry her bags', goal: on('push', 2), gift: GOLD, then: 'They are full of books. Of course they are.' },
    ],
  },
  {
    id: 'surveyor',
    glyph: '🌁',
    title: 'The king’s surveyor of bridges',
    story: 'He has been sent to count them, and is afraid of heights.',
    choices: [
      { text: 'Count one for him', goal: deed('cross a bridge', 'walk'), gift: GEAR, then: 'You tell him it held. He writes that down, and gives you the boots he won’t be needing.' },
      { text: 'Steady the ladder', goal: on('legs', 2), gift: tokens(4), then: 'He gets as far as the third rung. It is a personal best.' },
    ],
  },
  {
    id: 'lark',
    glyph: '🌅',
    title: 'Somebody is up early',
    story: 'The milk cart is already on its way back. Its driver looks at you, then at the sun, and says nothing.',
    choices: [
      { text: 'Be up before the cart', goal: deed('do it before breakfast'), gift: tokens(4), then: 'The driver nods. It is the highest honour the dairy has.' },
      { text: 'Help with the empties', goal: on('legs', 2), gift: GOLD, then: 'There are more empties than there were full ones. Nobody can explain it.' },
    ],
  },
  {
    id: 'drummer',
    glyph: '🥁',
    title: 'A drummer with no band',
    story: 'The band went on ahead. He is keeping time in case they come back for it.',
    choices: [
      { text: 'Give him something to drum to', goal: deed('have your favourite song playing'), gift: LESSON, then: 'Every blow has a beat, he says. He shows you where it falls.' },
      { text: 'March in step', goal: on('walk', 2), gift: GOLD, then: 'You find the band. They had been wondering why it all sounded so thin.' },
    ],
  },
  {
    id: 'oak',
    glyph: '🌳',
    title: 'The oldest oak',
    story: 'A sign says it is the oldest tree in the realm. Another sign, on another tree, says the same.',
    choices: [
      { text: 'Look into it', goal: deed('find a tree older than you are', 'walk'), gift: WARD, then: 'You put your hand on the bark and something seems to settle. You keep a leaf.' },
      { text: 'Hold up the falling sign', goal: on('push', 2), gift: tokens(4), then: 'It stays up. Whether it is true is another matter.' },
    ],
  },
  {
    id: 'painter',
    glyph: '🎨',
    title: 'A painter who has seen it all',
    story: 'She has painted this road forty times, and would pay well for anything that isn’t it.',
    choices: [
      { text: 'Bring her somewhere new', goal: deed('go down a street you have never walked', 'walk'), gift: GOLD, then: 'You describe it and she paints it. It looks nothing like it, and she is delighted.' },
      { text: 'Stand as a model', goal: hard(2), gift: GEAR, then: 'You are to look heroic, for hours. She lets you keep the costume.' },
    ],
  },
  {
    id: 'gardener',
    glyph: '🌻',
    title: 'A gardener, leaning on a spade',
    story: 'He says nobody comes outside any more. He says it to a marrow.',
    choices: [
      { text: 'Come outside', goal: deed('do it outdoors'), gift: tokens(4), then: 'He tells the marrow all about it.' },
      { text: 'Dig the far bed', goal: hardOn('push'), gift: GEAR, then: 'Your spade hits something that isn’t a stone. He says finders, keepers.' },
    ],
  },
  {
    id: 'grandmother',
    glyph: '👵',
    title: 'A grandmother with a stick',
    story: 'It is not for walking. She is looking for somebody to hit with it, in a friendly way.',
    choices: [
      { text: 'Bring her a second pupil', goal: deed('do it with somebody else'), gift: LESSON, then: 'She beats you both at once. You learn a great deal, mostly from the ground.' },
      { text: 'Fetch and carry for her', goal: any(3), gift: GOLD, then: 'She pays what it would have cost in her day, which is a great deal less. Then she pays the rest.' },
    ],
  },
];
