/**
 * Sketch B, the delve: a dungeon under the road, one door at a time. Each door shows a sign
 * that is usually honest; deeper rooms hold more gold, and torches run out. Climb out with
 * the haul, or go one deeper. A playtest sketch (DECISIONS.md): pure rules, nothing saved,
 * not in the spec.
 */

export type Room = 'gold' | 'curio' | 'trap' | 'beast' | 'spring';

export interface Door {
  readonly room: Room;
  readonly sign: string;
}

export interface Delve {
  readonly torches: number;
  readonly maxTorches: number;
  /** Rooms entered. */
  readonly depth: number;
  readonly gold: number;
  readonly curios: readonly string[];
  readonly doors: readonly [Door, Door];
  readonly said: string;
  readonly over: 'out' | 'dark' | 'bottom' | null;
}

export const BOTTOM = 8;
/** The share of doors whose sign tells the truth. */
export const HONEST = 0.75;
/** One torch per active day this week, on top of one. */
export const delveTorches = (activeDays: number): number => 1 + Math.min(5, activeDays);

const ROOMS: readonly Room[] = ['gold', 'gold', 'gold', 'gold', 'trap', 'trap', 'beast', 'beast', 'curio', 'spring'];
const SIGNS: Readonly<Record<Room, readonly string[]>> = {
  gold: ['A glint under the door', 'Coins scattered on the step'],
  curio: ['Faint music', 'A smell of old paper'],
  trap: ['The floor is oddly clean', 'A thread across the sill'],
  beast: ['Something breathing', 'Claw marks on the frame'],
  spring: ['Warm air, and dripping water', 'Moss glowing along the hinge'],
};
export const CURIOS = ['a brass compass that points home', 'half a love letter', 'a chess knight with a chipped ear', 'a jar of summer', 'a map of somewhere else', 'a bell with no sound'] as const;

const choose = <T>(list: readonly T[], rng: () => number): T => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];

function door(rng: () => number): Door {
  const room = choose(ROOMS, rng);
  const told = rng() < HONEST ? room : choose(ROOMS, rng);
  return { room, sign: choose(SIGNS[told], rng) };
}

export function startDelve(activeDays: number, rng: () => number): Delve {
  const torches = delveTorches(activeDays);
  return { torches, maxTorches: torches, depth: 0, gold: 0, curios: [], doors: [door(rng), door(rng)], said: 'A stair under the road, and two doors.', over: null };
}

export function openDoor(d: Delve, which: 0 | 1, rng: () => number): Delve {
  if (d.over) return d;
  const depth = d.depth + 1;
  let { torches, gold, curios, said } = d;
  switch (d.doors[which].room) {
    case 'gold': {
      const found = Math.round((6 + 6 * rng()) * (1 + depth / 2));
      gold += found;
      said = `A chest: ${found} gold.`;
      break;
    }
    case 'curio': {
      const found = choose(CURIOS, rng);
      curios = [...curios, found];
      said = `On a shelf, ${found}.`;
      break;
    }
    case 'trap':
      torches -= 1;
      said = 'The floor gives way. You climb back, a torch short.';
      break;
    case 'beast':
      torches -= 1;
      said = 'Something large wants you gone. A torch keeps it off.';
      break;
    case 'spring':
      torches = Math.min(d.maxTorches, torches + 1);
      said = 'A warm spring, and dry wood beside it. One torch back.';
  }
  const over = torches <= 0 ? 'dark' : depth >= BOTTOM ? 'bottom' : null;
  // In the dark half the gold is dropped on the way out; curios stay in the pocket.
  if (over === 'dark') gold = Math.floor(gold / 2);
  return { ...d, torches: Math.max(0, torches), depth, gold, curios, said, over, doors: [door(rng), door(rng)] };
}

export const climbOut = (d: Delve): Delve => (d.over ? d : { ...d, over: 'out' });
