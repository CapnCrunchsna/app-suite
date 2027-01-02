/** What the road says (spec §7.8): who or what is there, what a quest asks and pays, and what the hero has prepared. */

import { LANDMARKS, TRACKS, ZONES, type Choice, type Gift, type Goal, type MiniGame, type PreparationKind } from '@metrum/fit-for-the-realm-content';
import type { Quest, RoadStop } from '@metrum/fit-for-the-realm-data';
import { DRAUGHT_MS, landmarkAt, landmarkRef, meetingOf, questReward, type Preparation, type QuestReward } from '@metrum/fit-for-the-realm-domain';

export const GAME_NAMES: Readonly<Record<MiniGame, string>> = { archery: 'Archery', brewing: 'Brewing', sparring: 'Sparring' };

export const PREP_KINDS: readonly PreparationKind[] = ['wound', 'draught', 'charge', 'ward'];
export const PREP_GLYPHS: Readonly<Record<PreparationKind, string>> = { wound: '🏹', draught: '🍵', charge: '⚡', ward: '🍀' };
export const PREP_NAMES: Readonly<Record<PreparationKind, string>> = { wound: 'Wound', draught: 'Draught', charge: 'Charge', ward: 'Ward' };

/** What a preparation does in the duel, in a few words. */
export function prepShort({ kind, amount }: Preparation): string {
  switch (kind) {
    case 'wound':
      return `−${amount} boss health`;
    case 'draught':
      return amount > 1 ? '+1 heart, more time' : '+1 heart';
    case 'charge':
      return `+${amount} charge`;
    case 'ward':
      return '1 blow turned';
  }
}

export function prepText({ kind, amount }: Preparation, boss: string): string {
  switch (kind) {
    case 'wound':
      return `${boss} starts the duel ${amount} health down.`;
    case 'draught':
      return `One more heart in the duel${amount > 1 ? `, and ${DRAUGHT_MS / 1000} seconds longer to answer each sign` : ''}.`;
    case 'charge':
      return `Your duel move starts ${amount === 1 ? 'a step' : `${amount} steps`} closer to ready.`;
    case 'ward':
      return 'The first blow that would land on you in the duel is turned aside.';
  }
}

/** What a quest asks for: "2 Push tasks", "1 Hard Legs task", "3 tasks, any track", "1 Walking task, and cross a bridge". */
export function goalText({ count, track, hard, deed }: Goal): string {
  if (deed) return `${track ? `1 ${TRACKS[track].name} task` : 'Any task'}, and ${deed}`;
  const what = [hard ? 'Hard' : '', track ? TRACKS[track].name : '', count === 1 ? 'task' : 'tasks'].filter(Boolean).join(' ');
  return `${count} ${what}${track ? '' : ', any track'}`;
}

/** What a finished quest pays, as a list: "4 effort tokens", "160 gold and 1 effort token". */
export function rewardText({ tokens, gold, ward, lesson, gear }: QuestReward): string {
  return [
    lesson ? 'a lesson, which teaches you a duel move or makes one better' : '',
    gear ? 'a fine piece of gear' : '',
    ward ? 'a ward, which turns one blow aside in the next duel' : '',
    gold ? `${gold} gold` : '',
    tokens ? `${tokens} effort ${tokens === 1 ? 'token' : 'tokens'}` : '',
  ]
    .filter(Boolean)
    .join(' and ');
}

/** What a quest will pay, for one offered in `zone`, with the tavern's tokens. */
export const giftText = (gift: Gift, zone: number, tavernTokens = 0): string => rewardText(questReward(gift, zone, tavernTokens));

export interface QuestText {
  readonly glyph: string;
  readonly choice: Choice;
  readonly goal: string;
}

export function questText(q: Pick<Quest, 'ref' | 'choice'>): QuestText {
  const m = meetingOf(q.ref);
  const choice = m.choices[q.choice];
  return { glyph: m.glyph, choice, goal: goalText(choice.goal) };
}

export interface StopText {
  readonly kicker: string;
  readonly glyph: string;
  readonly title: string;
  readonly story: string;
  /** On the button that opens it. */
  readonly action: string;
}

export function stopText(stop: RoadStop): StopText {
  if (stop.kind === 'landmark') {
    const l = landmarkAt(stop.ref);
    return { kicker: `A landmark in ${ZONES[l.zone - 1].name}`, glyph: { archery: '🎯', brewing: '🍵', sparring: '⚔️' }[l.game], title: l.name, story: l.story, action: `Go in: ${GAME_NAMES[l.game].toLowerCase()}` };
  }
  const m = meetingOf(stop.ref);
  return { kicker: 'Somebody has a quest for you', glyph: m.glyph, title: m.title, story: m.story, action: 'See the quest' };
}

export interface Place {
  readonly name: string;
  readonly at: number;
  readonly game: MiniGame;
  /** `open`: its stop waits for the player. */
  readonly state: 'ahead' | 'open' | 'done';
}

/** A zone's landmarks as the road strip shows them. */
export function placesOf(zone: number, seen: readonly string[], waiting: readonly RoadStop[]): Place[] {
  return LANDMARKS[zone - 1].map((l, i) => {
    const ref = landmarkRef(zone, i);
    const open = waiting.some((s) => s.kind === 'landmark' && s.ref === ref);
    return { name: l.name, at: l.at, game: l.game, state: seen.includes(ref) ? 'done' : open ? 'open' : 'ahead' };
  });
}
