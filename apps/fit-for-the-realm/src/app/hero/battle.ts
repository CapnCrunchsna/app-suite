/**
 * The road's constant fighting (spec §12): bout after bout against the zone's lesser foes. It
 * shows the hero's real strength and changes nothing: a foe's power comes from the floor, so a
 * hero gaining power fells it in fewer blows. Pure: a bout is made from its number, and a
 * moment of it from the time since it began.
 */

import { FOES, ZONES, type Foe } from '@metrum/fit-for-the-realm-content';
import { STANDING, type FightScene, type Floater, type Look, type Pose } from './scene';

export interface Fighter {
  readonly zone: number;
  /** Along the zone, 0–1. */
  readonly progress: number;
  readonly power: number;
  readonly look: Look;
  /** Camped before the zone's boss. */
  readonly atBoss: boolean;
}

export interface Bout {
  readonly foe: Foe;
  /** The damage of each of the hero's blows; the last one fells the foe. */
  readonly blows: readonly number[];
  /** After which blows (by index) the foe lands one back. */
  readonly answered: readonly number[];
}

const APPROACH = 900;
const EXCHANGE = 720;
const FALL = 650;
const MOST_BLOWS = 8;

/** A foe's strength here: from what the zone takes to hold, up to its boss. */
export function foePower(zone: number, progress: number): number {
  const z = ZONES[zone - 1];
  const low = Math.max(30, z.holdAt);
  return low + (z.bossPower - low) * Math.max(0, Math.min(1, progress));
}

/** Four blows when evenly matched; fewer the stronger the hero. */
export function blowsToWin(f: Fighter): number {
  return Math.max(1, Math.min(MOST_BLOWS, Math.round((4 * foePower(f.zone, f.progress)) / Math.max(1, f.power))));
}

/** Repeatable "random" in [0, 1), so a bout looks the same however often a frame asks. */
const roll = (n: number) => {
  const v = Math.sin(n * 78.233 + 3.1) * 43758.5453;
  return v - Math.floor(v);
};

export function boutOf(n: number, f: Fighter): Bout {
  const foes = FOES[f.zone - 1];
  const count = blowsToWin(f);
  return {
    foe: foes[Math.floor(roll(n) * foes.length)],
    blows: Array.from({ length: count }, (_, i) => Math.max(1, Math.round((f.power / 4) * (0.8 + 0.4 * roll(n * 13 + i))))),
    answered: Array.from({ length: count - 1 }, (_, i) => i).filter((i) => roll(n * 29 + i) < 0.5),
  };
}

export const boutMs = (b: Bout): number => APPROACH + b.blows.length * EXCHANGE + FALL;

/** How far the roadside moves in one bout: the hero walks while the next foe comes on. */
const STRIDE = 70;

const wave = (t: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, t)));

/** The bout numbered `n`, `ms` after it began. */
export function boutFrame(n: number, b: Bout, f: Fighter, ms: number): FightScene {
  const walking = Math.min(1, ms / APPROACH);
  const total = b.blows.reduce((sum, d) => sum + d, 0);
  const since = ms - APPROACH;
  const i = Math.min(b.blows.length - 1, Math.floor(since / EXCHANGE));
  const t = since < 0 ? 0 : since / EXCHANGE - i;
  const felled = since >= b.blows.length * EXCHANGE;

  let hero: Pose = { ...STANDING, dy: f.atBoss ? 0 : -Math.abs(Math.sin(walking * Math.PI * 4)) * 2 * (walking < 1 ? 1 : 0) };
  let foePose: Pose = { ...STANDING, dx: (1 - walking) * 90, dy: -2 * Math.abs(Math.sin(ms / 130)) * (walking < 1 ? 1 : 0.4) };
  const floaters: Floater[] = [];
  let landed = 0;

  if (since >= 0) {
    landed = felled ? b.blows.length : i + (t >= 0.25 ? 1 : 0);
    if (!felled) {
      // The hero's blow in the first half of the exchange, the foe's answer in the second.
      hero = { ...STANDING, dx: 26 * wave(t / 0.5), turn: 0.12 * wave(t / 0.5) };
      const struck = wave((t - 0.22) / 0.3);
      const answers = b.answered.includes(i);
      const reply = answers ? wave((t - 0.55) / 0.4) : 0;
      foePose = { ...foePose, dx: 7 * struck - 24 * reply, turn: 0.12 * struck, alpha: 1 - 0.45 * struck };
      if (answers && t > 0.7) hero = { ...hero, dx: -5 * wave((t - 0.7) / 0.3), alpha: 1 - 0.4 * wave((t - 0.7) / 0.3) };
      if (t >= 0.25) floaters.push({ side: 'foe', text: String(b.blows[i]), rise: (t - 0.25) / 0.75 });
    } else {
      const down = Math.min(1, (since - b.blows.length * EXCHANGE) / (FALL * 0.7));
      foePose = { dx: 10 * down, dy: 0, turn: 1.3 * down, alpha: 1 - down };
    }
  }
  const dealt = b.blows.slice(0, landed).reduce((sum, d) => sum + d, 0);
  return {
    zone: f.zone,
    scroll: f.atBoss ? 0 : (n + walking) * STRIDE,
    look: f.look,
    hero,
    foe: b.foe,
    foePose,
    foeHealth: 1 - dealt / total,
    atBoss: f.atBoss,
    floaters,
    shake: 0,
  };
}
