/**
 * One moment of the duel as a picture (spec §7.6, §12): the boss breathing while the player
 * reads its tell, and each round's blows played out once. Pure: a pose from the round and the
 * time since it began.
 */

import type { Duel, Round } from '@metrum/fit-for-the-realm-domain';
import { STANDING, type FightScene, type Floater, type Look, type Pose, type Spark } from '../hero/scene';

/** How long a round's blows take to play out, and the last one, with the fall. */
export const ROUND_MS = 800;
export const LAST_ROUND_MS = 1700;

const wave = (t: number) => Math.sin(Math.PI * Math.max(0, Math.min(1, t)));

/** `sinceRound`: milliseconds since the last round was played, or null to show no blows. */
export function duelFrame(d: Duel, look: Look, now: number, sinceRound: number | null): FightScene {
  const breath = Math.sin(now / 420);
  const last = d.last;
  const t = sinceRound === null || !last ? 1 : Math.min(1, sinceRound / ROUND_MS);
  let hero: Pose = { ...STANDING, dy: -0.8 - 0.8 * Math.sin(now / 350) };
  let foePose: Pose = { ...STANDING, dy: -1.5 - 1.5 * breath, dx: 1.5 * breath };
  const floaters: Floater[] = [];
  const sparks: Spark[] = [];
  let shake = 0;
  // A boss out of reach stands further off, and the Dragon is in the air.
  const style = last && t < 1 ? last.style : d.style;
  const away = style === 'far' && !(d.over && t >= 1) ? { dx: 20, dy: d.zone === 10 ? -46 : -6 } : { dx: 0, dy: 0 };

  if (last && t < 1) {
    ({ hero, foePose, shake } = blows(last, t));
    if (last.hit && t > 0.35 && t < 0.75) sparks.push({ side: 'foe', t: (t - 0.35) / 0.4 });
    if (last.hurt && t > 0.3 && t < 0.7) sparks.push({ side: 'hero', t: (t - 0.3) / 0.4 });
    if (t > 0.35) {
      const rise = (t - 0.35) / 0.65;
      if (last.hit) floaters.push({ side: 'foe', text: `−${last.hit}`, rise, big: last.move === 'special' });
      if (last.bossHealed) floaters.push({ side: 'foe', text: `+${last.bossHealed}`, rise });
      if (last.healed) floaters.push({ side: 'hero', text: `+${last.healed} ♥`, rise });
      if (last.hurt) floaters.push({ side: 'hero', text: `−${last.hurt} ♥${last.stolen ? ', charge gone' : ''}`, rise });
      if (last.blocked) floaters.push({ side: 'hero', text: 'Shield!', rise });
      if (!last.hit && !last.hurt && !last.blocked && !last.bossHealed) floaters.push({ side: 'foe', text: 'Missed it', rise });
    }
  } else if (d.over) {
    const down = sinceRound === null ? 1 : Math.min(1, (sinceRound - ROUND_MS) / (LAST_ROUND_MS - ROUND_MS));
    if (d.over === 'won') foePose = { dx: 8 * down, dy: 6 * down, turn: 0.9 * down, alpha: 1 - 0.75 * down };
    else hero = { dx: -14 * down, dy: 5 * down, turn: -0.45 * down, alpha: 1 - 0.3 * down };
  }
  foePose = { ...foePose, dx: foePose.dx + away.dx, dy: foePose.dy + away.dy };
  return { zone: d.zone, scroll: 0, look, hero, foe: 'boss', foePose, foeHealth: null, atBoss: true, floaters, sparks, shake };
}

function blows(r: Round, t: number): { hero: Pose; foePose: Pose; shake: number } {
  const far = r.style === 'far';
  const lunge = far || r.intent === 'open' ? 0 : wave(t / 0.6);
  const struck = r.hit ? wave((t - 0.35) / 0.4) : 0;
  const hurt = r.hurt ? wave((t - 0.3) / 0.45) : 0;
  let hero: Pose = STANDING;
  switch (r.move) {
    case 'strike':
      hero = far ? { ...STANDING, dx: -8 * wave(t / 0.5), turn: -0.1 * wave(t / 0.5) } : { ...STANDING, dx: 44 * wave(t / 0.7), turn: 0.16 * wave(t / 0.7) };
      break;
    case 'special':
      hero = { ...STANDING, dx: 60 * wave(t / 0.85), dy: -34 * wave(t / 0.7), turn: 0.3 * wave(t / 0.85) };
      break;
    case 'dodge':
      hero = { ...STANDING, dx: -26 * wave(t / 0.6) + (r.hit ? 40 * wave((t - 0.45) / 0.5) : 0), dy: -16 * wave(t / 0.5), turn: -0.2 * wave(t / 0.5) };
      break;
    case 'guard':
      hero = { ...STANDING, dx: -4 * wave(t / 0.6) + (r.hit ? 34 * wave((t - 0.5) / 0.5) : 0), dy: 2 * wave(t / 0.6) };
  }
  hero = { ...hero, dx: hero.dx - 10 * hurt, alpha: 1 - 0.45 * hurt };
  const heavy = r.intent === 'heavy';
  return {
    hero,
    foePose: { dx: -(heavy ? 46 : 34) * lunge + 8 * struck, dy: heavy ? -14 * wave(t / 0.35) : 0, turn: 0.1 * struck - 0.1 * lunge, alpha: 1 - 0.35 * struck },
    shake: (r.hurt ? (heavy ? 5 : 2.5) : r.move === 'special' ? 4 : 0) * Math.sin(t * 60) * wave((t - 0.3) / 0.4),
  };
}
