/**
 * Playtest mode: the Playtest Hub opens the app with `?playtest=1` (scripts/playtest-hub/
 * apps.json). It turns on a Settings section that moves the app's calendar forward a day
 * at a time, so a fortnight of the daily loop can be played in a few minutes.
 *
 * The hub's copy of the app keeps two heroes, each in a database of its own (spec §11): the **test** hero, who
 * has all of that, and the **daily** one, on real days with none of it, for using the game while it is still being
 * designed. Installed, there is one hero, and nothing here shows.
 *
 * The flag and the offset live in localStorage, not the database: they describe the test
 * harness, not the player, and Delete all data must not turn them off.
 */

import { localDateOf, type LocalDate } from '@metrum/fit-for-the-realm-domain';
import type { Clock } from '@metrum/shared-sqlite';

const FLAG = 'ffr.playtest';
const OFFSET = 'ffr.dayOffset';
const HERO = 'ffr.hero';
const DAY_MS = 86_400_000;

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Read once at startup, before the router drops the query string. */
export function readPlaytestFlag(search: string): void {
  if (new URLSearchParams(search).get('playtest') === '1') storage()?.setItem(FLAG, '1');
}

/** Running from the Playtest Hub, with either hero. */
export function onHub(): boolean {
  return storage()?.getItem(FLAG) === '1';
}

export type HeroMode = 'daily' | 'test';

/** The hub's hero being played; null before the player has said, and in the installed app. */
export function heroMode(): HeroMode | null {
  const v = onHub() ? storage()?.getItem(HERO) : null;
  return v === 'daily' || v === 'test' ? v : null;
}

/** The choice comes before anything opens the database, which is one or the other's. */
export const needsHeroChoice = (): boolean => onHub() && heroMode() === null;

export function chooseHero(mode: HeroMode): void {
  storage()?.setItem(HERO, mode);
}

/** Changes over to the hub's other hero. The app starts again, since everything in it belongs to the one before. */
export function switchHero(): void {
  chooseHero(heroMode() === 'daily' ? 'test' : 'daily');
  window.location.replace(new URL('index.html', document.baseURI).href);
}

/** The test hero has the name there was before there were two, and so does the installed app's. */
export const databaseName = (): string => (heroMode() === 'daily' ? 'fit_for_the_realm_daily' : 'fit_for_the_realm');

/** The test controls are on: days to skip, practice duels, gold. */
export function isPlaytest(): boolean {
  return heroMode() === 'test';
}

export function dayOffset(): number {
  return isPlaytest() ? Number(storage()?.getItem(OFFSET) ?? 0) || 0 : 0;
}

export function skipDays(days: number): void {
  storage()?.setItem(OFFSET, String(dayOffset() + days));
}

export function resetDayOffset(): void {
  storage()?.removeItem(OFFSET);
}

const roadSeenKey = (): string => (heroMode() === 'daily' ? 'ffr.roadSeen.daily' : 'ffr.roadSeen');

/**
 * Where the hero was when the last reward screen closed, so the next one can say how far
 * they went. Presentation memory only, so it lives with the device, not in the database.
 */
export function lastRoadSeen(): { zone: number; position: number } | null {
  try {
    const v = JSON.parse(storage()?.getItem(roadSeenKey()) ?? 'null') as { zone?: unknown; position?: unknown } | null;
    return v && typeof v.zone === 'number' && typeof v.position === 'number' ? { zone: v.zone, position: v.position } : null;
  } catch {
    return null;
  }
}

export function rememberRoadSeen(point: { zone: number; position: number }): void {
  storage()?.setItem(roadSeenKey(), JSON.stringify(point));
}

/** Reset progress starts the road over, so the next reward screen measures from the start. */
export function forgetRoadSeen(): void {
  storage()?.removeItem(roadSeenKey());
}

/** The Playtest Hub's page: the app is served from `<hub>/fit-for-the-realm/`, one folder down. */
export function hubUrl(): string {
  return new URL('../index.html', document.baseURI).href;
}

/** The app's "now": real time, plus the playtest offset when playtest mode is on. */
export function nowDate(): Date {
  return new Date(Date.now() + dayOffset() * DAY_MS);
}

export function today(): LocalDate {
  return localDateOf(nowDate());
}

/** UUID v4 from `getRandomValues`, which — unlike `randomUUID` — works off a LAN address too. */
function uuidV4(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The repositories' clock. Every timestamp the game writes goes through the offset. */
export const appClock: Clock = {
  now: () => nowDate().toISOString(),
  newId: uuidV4,
};
