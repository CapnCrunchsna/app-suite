/** What the road's stops say (spec §7.8): who or what is there, what a choice gives, and what the hero has prepared. */

import { LANDMARKS, MEETING_PRICE, ZONES, type Gift, type MiniGame, type PreparationKind } from '@metrum/fit-for-the-realm-content';
import type { RoadStop } from '@metrum/fit-for-the-realm-data';
import { DRAUGHT_MS, landmarkAt, landmarkRef, meetingOf, type Preparation } from '@metrum/fit-for-the-realm-domain';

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
      return `Your great blow starts ${amount === 1 ? 'a step' : `${amount} steps`} closer to ready.`;
    case 'ward':
      return 'The first blow that would land on you in the duel is turned aside.';
  }
}

/** "24 hours" as people say it: "a day", "a day and 3 hours". */
export function hoursText(hours: number): string {
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  const d = days === 1 ? 'a day' : days === 2 ? 'two days' : `${days} days`;
  const h = rest === 1 ? 'an hour' : `${rest} hours`;
  return !days ? h : rest ? `${d} and ${h}` : d;
}

/** What a choice gives, on its button. A camped hero can't walk on until the boss falls. */
export function giftText(gift: Gift, camped = false): string {
  if (gift.hours) return `Walk ${hoursText(gift.hours)} further, ${camped ? 'once this boss falls' : 'now'}`;
  if (gift.conditioning) return 'Conditioning, as from half a Hard task';
  if (gift.tokens) return `${gift.tokens} effort tokens`;
  return 'A ward: one blow turned aside in the next duel';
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
  return { kicker: 'Met on the road', glyph: m.glyph, title: m.title, story: m.story, action: 'Stop and see' };
}

export const priceOf = (stop: RoadStop): number => MEETING_PRICE * stop.zone;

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
