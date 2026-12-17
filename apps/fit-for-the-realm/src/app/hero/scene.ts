/**
 * The hero scene (spec §12), drawn from simple shapes: each zone's own scenery, the hero
 * wearing the gear they had (`Look`), and the zone's boss. Two framings share it: `road`, the
 * hero at `position / length` along the ten floors, and `portrait`, hero and boss up close,
 * for the road's scenes. `drawFight` is the same land with the two sides posed for a moment of
 * a fight. Pure drawing onto a given context; placeholder art for v1.
 */

import { ITEM_NAMES, type Foe, type FoeShape, type Slot } from '@metrum/fit-for-the-realm-content';

/** Per slot, the §3.4 name band worn (0–3), or null for an empty slot. */
export type Look = Readonly<Record<Slot, number | null>>;

export const BARE: Look = { boots: null, weapon: null, armor: null, trinket: null, shield: null };

/** The §3.4 band of an item name, whatever its rarity prefix. */
export function bandOf(slot: Slot, name: string): number | null {
  const band = ITEM_NAMES[slot].findIndex((n) => name.endsWith(n));
  return band < 0 ? null : band;
}

export interface Scene {
  readonly framing: 'road' | 'portrait';
  readonly zone: number;
  /** Along the zone, 0–1; `road` framing only. */
  readonly progress: number;
  readonly beaten: boolean;
  readonly camped: boolean;
  readonly look: Look;
  /** A zone not reached yet: the land dimmed, its boss a shadow, no hero. */
  readonly veiled: boolean;
}

type Ctx = CanvasRenderingContext2D;
type Far = 'hills' | 'peaks' | 'snow' | 'flat' | 'cave';
type Prop = 'barley' | 'tree' | 'rock' | 'reed' | 'wall' | 'pillar' | 'pine' | 'snowpine' | 'ember' | 'hoard';

interface Land {
  readonly sky: readonly [string, string];
  readonly far: Far;
  readonly farColour: string;
  readonly ground: string;
  readonly road: string;
  readonly prop: Prop;
}

/** Indexed by `k - 1`. */
const LANDS: readonly Land[] = [
  { sky: ['#8fd0f2', '#fdf3cf'], far: 'hills', farColour: '#a9cf7c', ground: '#c9b04e', road: '#a3814b', prop: 'barley' },
  { sky: ['#86b9a0', '#d9ecc9'], far: 'hills', farColour: '#4f7d4c', ground: '#3f6a3c', road: '#7a6240', prop: 'tree' },
  { sky: ['#a6bccb', '#e8e7dc'], far: 'hills', farColour: '#8b927f', ground: '#7d8668', road: '#9c9178', prop: 'rock' },
  { sky: ['#7d9488', '#c8cfa6'], far: 'flat', farColour: '#5d7460', ground: '#4d5f41', road: '#6d6244', prop: 'reed' },
  { sky: ['#dba768', '#f6dfb0'], far: 'hills', farColour: '#b48a55', ground: '#9a7845', road: '#c7a56d', prop: 'wall' },
  { sky: ['#8c8597', '#d8c6c0'], far: 'flat', farColour: '#7c7480', ground: '#6f675f', road: '#968c80', prop: 'pillar' },
  { sky: ['#7f9cc0', '#dbe3ec'], far: 'peaks', farColour: '#6f7d90', ground: '#5f6b63', road: '#8b8778', prop: 'pine' },
  { sky: ['#9fc6e6', '#f2f8fc'], far: 'snow', farColour: '#8fa9c2', ground: '#e6eff5', road: '#c3d3df', prop: 'snowpine' },
  { sky: ['#5b3a44', '#d9825a'], far: 'peaks', farColour: '#4a3338', ground: '#4c3f3f', road: '#6e5a55', prop: 'ember' },
  { sky: ['#2b1620', '#8c3527'], far: 'cave', farColour: '#1d1017', ground: '#4a2624', road: '#6b3a30', prop: 'hoard' },
];

const BOOTS = ['#8a6a45', '#5f3d20', '#35563a', '#57b4da'];
const ARMOR = ['#d3bd95', '#7d5231', '#8f9aa6', '#e6ecf2'];
const WEAPON = ['#a67c48', '#7f868e', '#dfe6ec', '#ff9440'];
const SHIELD = ['#a67c48', '#8c5a34', '#4f74a8', '#d8b24a'];
const TRINKET = ['#c27a45', '#d7dde3', '#a9c4ff', '#ff7a3c'];

/** Repeatable "random" in [0, 1) for prop placement: the same land always looks the same. */
const scatter = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

export function drawScene(ctx: Ctx, w: number, h: number, scene: Scene): void {
  const ground = groundOf(h);
  const unit = h / 160;
  drawLand(ctx, w, h, scene.zone, 0);

  if (scene.veiled) {
    ctx.fillStyle = 'rgba(16, 20, 34, 0.62)';
    ctx.fillRect(0, 0, w, h);
    drawBoss(ctx, scene.zone, w * 0.6, ground + 8 * unit, 1.5 * unit, '#0b0e18');
    return;
  }
  if (scene.framing === 'portrait') {
    boss(ctx, scene, w * 0.7, ground + 7 * unit, 1.45 * unit);
    drawHero(ctx, w * 0.28, ground + 9 * unit, 1.75 * unit, scene.look);
    return;
  }

  const start = 26 * unit;
  const bossX = w - 46 * unit;
  const end = bossX - 52 * unit;
  ctx.fillStyle = 'rgba(40, 28, 16, 0.45)';
  for (let i = 1; i < 10; i++) ctx.fillRect(start + (i * (end - start)) / 10 - unit, ground + 3 * unit, 2 * unit, 8 * unit);
  boss(ctx, scene, bossX, ground + 7 * unit, unit);
  const x = start + Math.max(0, Math.min(1, scene.progress)) * (end - start);
  if (scene.camped) drawCamp(ctx, x - 30 * unit, ground + 5 * unit, unit);
  drawHero(ctx, x, ground + 9 * unit, 1.2 * unit, scene.look);
}

export const groundOf = (h: number) => Math.round(h * 0.74);

/** The zone's sky, country and road; `scroll`, in scene units, moves the roadside past. */
export function drawLand(ctx: Ctx, w: number, h: number, zone: number, scroll: number): void {
  const land = LANDS[zone - 1];
  const ground = groundOf(h);
  const unit = h / 160;
  const sky = ctx.createLinearGradient(0, 0, 0, ground);
  sky.addColorStop(0, land.sky[0]);
  sky.addColorStop(1, land.sky[1]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  drawFar(ctx, w, ground, unit, land);
  ctx.fillStyle = land.ground;
  ctx.fillRect(0, ground - 8 * unit, w, h);
  drawProps(ctx, w, ground, unit, land, zone, scroll);
  ctx.fillStyle = land.road;
  ctx.fillRect(0, ground, w, 14 * unit);
}

// ---- fights ----------------------------------------------------------------------------

/** How a figure stands at one moment of a fight: offsets in scene units, `turn` in radians. */
export interface Pose {
  readonly dx: number;
  readonly dy: number;
  readonly turn: number;
  readonly alpha: number;
}

export const STANDING: Pose = { dx: 0, dy: 0, turn: 0, alpha: 1 };

/** A number (or word) rising off a figure as a blow lands; `rise` runs 0 to 1. */
export interface Floater {
  readonly side: 'hero' | 'foe';
  readonly text: string;
  readonly rise: number;
  /** A hard blow: larger and golden. */
  readonly big?: boolean;
}

/** A burst where a blow lands; `t` runs 0 to 1. */
export interface Spark {
  readonly side: 'hero' | 'foe';
  readonly t: number;
}

export interface FightScene {
  readonly zone: number;
  readonly scroll: number;
  readonly look: Look;
  readonly hero: Pose;
  /** A lesser foe, or the zone's boss. */
  readonly foe: Foe | 'boss';
  readonly foePose: Pose;
  /** The foe's health left, 0 to 1, drawn over it; null for no bar. */
  readonly foeHealth: number | null;
  /** A stronger foe than most: drawn larger, with a golden bar. */
  readonly elite?: boolean;
  readonly sparks?: readonly Spark[];
  /** The zone's boss looms behind a lesser foe, and the hero's tent stands by. */
  readonly atBoss: boolean;
  readonly floaters: readonly Floater[];
  /** The whole picture's sideways jolt, in scene units. */
  readonly shake: number;
}

export function drawFight(ctx: Ctx, w: number, h: number, f: FightScene): void {
  const ground = groundOf(h);
  const u = h / 160;
  const isBoss = f.foe === 'boss';
  ctx.save();
  ctx.translate(f.shake * u, 0);
  drawLand(ctx, w, h, f.zone, f.scroll);
  if (f.atBoss && !isBoss) {
    drawBoss(ctx, f.zone, w - 40 * u, ground + 2 * u, 1.15 * u);
    drawCamp(ctx, 24 * u, ground + 2 * u, u);
  }

  const heroX = w * (isBoss ? 0.26 : 0.32);
  const foeX = w * (isBoss ? 0.7 : 0.6);
  const size = isBoss ? 1.5 * u : (f.elite ? 2.1 : 1.6) * u;
  posed(ctx, foeX, ground + 8 * u, u, f.foePose, () => (f.foe === 'boss' ? drawBoss(ctx, f.zone, 0, 0, size) : drawFoe(ctx, f.foe, 0, 0, size)));
  posed(ctx, heroX, ground + 10 * u, u, f.hero, () => drawHero(ctx, 0, 0, 1.6 * u, f.look));

  if (f.foeHealth !== null && f.foePose.alpha > 0.3) {
    const x = foeX + f.foePose.dx * u - 18 * u;
    const y = ground - (f.elite ? 72 : 58) * u;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(x - u, y - u, 38 * u, 6 * u);
    ctx.fillStyle = f.elite ? '#f2b134' : '#d64541';
    ctx.fillRect(x, y, 36 * u * Math.max(0, f.foeHealth), 4 * u);
  }
  for (const s of f.sparks ?? []) {
    const x = s.side === 'hero' ? heroX + f.hero.dx * u + 8 * u : foeX + f.foePose.dx * u - 6 * u;
    drawSpark(ctx, x, ground - (isBoss ? 34 : 18) * u, u * (isBoss ? 1.4 : 1), s.t, s.side === 'hero' ? '#ff8a7a' : '#fff1b0');
  }
  ctx.textAlign = 'center';
  ctx.lineWidth = 3 * u;
  ctx.lineJoin = 'round';
  for (const t of f.floaters) {
    const x = t.side === 'hero' ? heroX : foeX;
    const y = ground - ((isBoss ? 76 : 48) + 26 * t.rise) * u;
    ctx.font = `800 ${Math.round((t.big ? 21 : 15) * u)}px system-ui, sans-serif`;
    ctx.globalAlpha = 1 - t.rise ** 3;
    ctx.strokeStyle = 'rgba(20, 14, 10, 0.75)';
    ctx.strokeText(t.text, x, y);
    ctx.fillStyle = t.side === 'hero' ? '#ff9a8f' : t.big ? '#ffc93c' : '#fff3c4';
    ctx.fillText(t.text, x, y);
  }
  ctx.restore();
}

/** A star of short rays bursting out and fading. */
function drawSpark(ctx: Ctx, x: number, y: number, u: number, t: number, colour: string): void {
  if (t <= 0 || t >= 1) return;
  ctx.save();
  ctx.globalAlpha = 1 - t;
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2.2 * u;
  ctx.lineCap = 'round';
  const inner = (3 + 10 * t) * u;
  const outer = (8 + 16 * t) * u;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
    ctx.lineTo(x + Math.cos(a) * outer, y + Math.sin(a) * outer);
    ctx.stroke();
  }
  ctx.restore();
}

/** Draws a figure standing at (x, y) in the given pose: `draw` paints it with its feet at the origin. */
function posed(ctx: Ctx, x: number, y: number, u: number, pose: Pose, draw: () => void): void {
  ctx.save();
  ctx.globalAlpha = Math.max(0, pose.alpha);
  ctx.translate(x + pose.dx * u, y + pose.dy * u);
  ctx.rotate(pose.turn);
  draw();
  ctx.restore();
}

function boss(ctx: Ctx, scene: Scene, x: number, y: number, s: number): void {
  ctx.save();
  if (scene.beaten) ctx.globalAlpha = 0.4;
  drawBoss(ctx, scene.zone, x, y, s);
  ctx.restore();
  if (!scene.beaten) return;
  ctx.strokeStyle = '#fff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [colour, width] of [['#ffffff', 9], ['#15803d', 5]] as const) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width * s;
    line(ctx, [[x - 13 * s, y - 32 * s], [x - 3 * s, y - 21 * s], [x + 16 * s, y - 46 * s]]);
  }
}

// ---- land ------------------------------------------------------------------------------

function drawFar(ctx: Ctx, w: number, ground: number, u: number, land: Land): void {
  ctx.fillStyle = land.farColour;
  switch (land.far) {
    case 'flat':
      ctx.fillRect(0, ground - 24 * u, w, 24 * u);
      return;
    case 'hills':
      for (let i = 0; i * 90 * u < w + 90 * u; i++) ellipse(ctx, i * 90 * u, ground, 75 * u, (28 + 22 * scatter(i)) * u);
      return;
    case 'peaks':
    case 'snow':
      for (let i = 0; i * 62 * u < w + 90 * u; i++) {
        const x = i * 62 * u;
        const top = ground - (52 + 38 * scatter(i + 3)) * u;
        ctx.fillStyle = land.farColour;
        shape(ctx, [[x - 56 * u, ground], [x, top], [x + 56 * u, ground]]);
        ctx.fillStyle = land.far === 'snow' ? '#ffffff' : 'rgba(255, 255, 255, 0.18)';
        shape(ctx, [[x - 14 * u, top + 20 * u], [x, top], [x + 14 * u, top + 20 * u], [x + 5 * u, top + 15 * u], [x - 4 * u, top + 23 * u]]);
      }
      return;
    case 'cave':
      for (let i = 0; i * 34 * u < w + 34 * u; i++) {
        const x = i * 34 * u;
        shape(ctx, [[x - 20 * u, 0], [x + 20 * u, 0], [x, (18 + 34 * scatter(i + 5)) * u]]);
      }
      ctx.fillRect(0, ground - 18 * u, w, 18 * u);
  }
}

function drawProps(ctx: Ctx, w: number, ground: number, u: number, land: Land, zone: number, scroll: number): void {
  const gap = { barley: 7, reed: 13, ember: 17, hoard: 30 }[land.prop as string] ?? 44;
  const first = scroll > 0 ? Math.floor(scroll / gap) - 1 : 0;
  for (let i = first; i * gap * u < w + (gap + scroll) * u; i++) {
    const r = scatter(i + zone * 31);
    const x = ((i + r * 0.6) * gap - scroll) * u;
    const y = ground - 2 * u;
    drawProp(ctx, land.prop, x, y, u * (0.8 + 0.5 * r), r);
  }
}

function drawProp(ctx: Ctx, prop: Prop, x: number, y: number, u: number, r: number): void {
  switch (prop) {
    case 'barley':
      ctx.fillStyle = r > 0.5 ? '#e0c65e' : '#b99a3c';
      ctx.fillRect(x, y - 15 * u, 1.6 * u, 15 * u);
      ellipse(ctx, x + u, y - 17 * u, 2 * u, 5 * u);
      return;
    case 'reed':
      ctx.fillStyle = '#7f8c4f';
      ctx.fillRect(x, y - 24 * u, 1.6 * u, 24 * u);
      ctx.fillStyle = '#5d4526';
      ellipse(ctx, x + u, y - 25 * u, 2 * u, 6 * u);
      if (r > 0.6) {
        ctx.fillStyle = '#8fb0a4';
        ellipse(ctx, x + 14 * u, y + 2 * u, 13 * u, 3 * u);
      }
      return;
    case 'tree':
      ctx.fillStyle = '#4b3522';
      ctx.fillRect(x - 3 * u, y - 30 * u, 6 * u, 30 * u);
      ctx.fillStyle = r > 0.5 ? '#2d5230' : '#39663a';
      ellipse(ctx, x, y - 44 * u, 19 * u, 22 * u);
      return;
    case 'pine':
    case 'snowpine':
      ctx.fillStyle = '#3d2d20';
      ctx.fillRect(x - 2 * u, y - 8 * u, 4 * u, 8 * u);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = prop === 'pine' ? '#33503f' : i === 2 ? '#ffffff' : '#57768a';
        shape(ctx, [[x - (14 - 3 * i) * u, y - (7 + 11 * i) * u], [x, y - (25 + 11 * i) * u], [x + (14 - 3 * i) * u, y - (7 + 11 * i) * u]]);
      }
      return;
    case 'rock':
      ctx.fillStyle = r > 0.5 ? '#92968a' : '#6f7469';
      shape(ctx, [[x - 15 * u, y], [x - 9 * u, y - 13 * u], [x + 3 * u, y - 17 * u], [x + 14 * u, y - 5 * u], [x + 16 * u, y]]);
      return;
    case 'wall':
      ctx.fillStyle = '#86673f';
      for (let i = 0; i < 4; i++) ctx.fillRect(x + (i * 9 - 16) * u, y - (10 + 9 * scatter(i + r * 9)) * u, 8 * u, 24 * u);
      return;
    case 'pillar':
      ctx.fillStyle = '#b7ada3';
      ctx.fillRect(x - 5 * u, y - (22 + 30 * r) * u, 10 * u, (22 + 30 * r) * u);
      ctx.fillStyle = '#958b82';
      ctx.fillRect(x - 8 * u, y - 4 * u, 16 * u, 4 * u);
      return;
    case 'ember':
      ctx.fillStyle = r > 0.5 ? '#ffb057' : '#e2603a';
      ellipse(ctx, x, y - (8 + 90 * r) * u, 1.8 * u, 1.8 * u);
      if (r > 0.75) {
        ctx.strokeStyle = '#1f1516';
        ctx.lineWidth = 3 * u;
        line(ctx, [[x, y], [x - 2 * u, y - 24 * u], [x - 12 * u, y - 36 * u]]);
        line(ctx, [[x - 2 * u, y - 22 * u], [x + 9 * u, y - 33 * u]]);
      }
      return;
    case 'hoard':
      ctx.fillStyle = '#e3b341';
      ellipse(ctx, x, y + 2 * u, 18 * u, (5 + 9 * r) * u);
      ctx.fillStyle = '#ffe08a';
      ellipse(ctx, x - 5 * u, y - 4 * u, 2 * u, 2 * u);
  }
}

function drawCamp(ctx: Ctx, x: number, y: number, u: number): void {
  ctx.fillStyle = '#7c5a3a';
  shape(ctx, [[x - 18 * u, y], [x, y - 30 * u], [x + 18 * u, y]]);
  ctx.fillStyle = '#33241a';
  shape(ctx, [[x - 5 * u, y], [x, y - 17 * u], [x + 5 * u, y]]);
}

// ---- hero ------------------------------------------------------------------------------

/** The hero facing right, feet at (x, y), about 46 units tall, in the gear of `look`. */
export function drawHero(ctx: Ctx, x: number, y: number, s: number, look: Look): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ellipse(ctx, 0, 0, 13, 3);

  ctx.fillStyle = '#55452f';
  ctx.fillRect(-6, -15, 5, 12);
  ctx.fillRect(1, -15, 5, 12);
  ctx.fillStyle = look.boots === null ? '#e3b48a' : BOOTS[look.boots];
  ctx.fillRect(-7, -6, 7, 6);
  ctx.fillRect(1, -6, 7, 6);

  // A cloak once the gear is past its first band, so progress shows at a glance.
  const best = Math.max(-1, ...Object.values(look).map((b) => b ?? -1));
  if (best >= 1) {
    ctx.fillStyle = ['#7a3b2e', '#7a3b2e', '#2f5d8a', '#6b2fa0'][best];
    shape(ctx, [[-6, -33], [4, -33], [-4, -6], [-15, -7]]);
  }
  ctx.fillStyle = look.armor === null ? '#b4632c' : ARMOR[look.armor];
  ctx.fillRect(-7, -33, 14, 20);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.fillRect(-7, -19, 14, 2.5);
  if (look.armor !== null && look.armor >= 2) {
    ctx.fillStyle = ARMOR[look.armor];
    ellipse(ctx, -7, -31, 4.5, 4);
    ellipse(ctx, 7, -31, 4.5, 4);
  }
  if (look.trinket !== null) {
    ctx.fillStyle = TRINKET[look.trinket];
    ellipse(ctx, 1, -27, 2.4, 2.4);
  }

  ctx.fillStyle = '#f1c27d';
  ellipse(ctx, 0, -39, 6.5, 6.5);
  if (look.armor !== null && look.armor >= 3) {
    ctx.fillStyle = '#c9d2db';
    shape(ctx, [[-7, -38], [-6, -45], [0, -48], [6, -45], [7, -38], [3, -40], [-3, -40]]);
  } else {
    ctx.fillStyle = '#5a3a1f';
    shape(ctx, [[-7, -37], [-6, -44], [0, -47], [6, -44], [5, -41], [-3, -41]]);
  }
  ctx.fillStyle = '#2b2118';
  ctx.fillRect(3, -40, 1.6, 2);

  if (look.weapon !== null) {
    const reach = 17 + 4 * look.weapon;
    ctx.strokeStyle = '#4b3621';
    ctx.lineWidth = 3;
    line(ctx, [[9, -18], [11, -23]]);
    ctx.strokeStyle = WEAPON[look.weapon];
    ctx.lineWidth = 2.6 + 0.4 * look.weapon;
    line(ctx, [[11, -23], [11 + reach * 0.42, -23 - reach]]);
    ctx.strokeStyle = '#c9a24a';
    ctx.lineWidth = 2;
    line(ctx, [[7, -24], [15, -21]]);
  }
  ctx.fillStyle = '#f1c27d';
  ellipse(ctx, 9, -20, 2.6, 2.6);
  if (look.shield !== null) {
    ctx.fillStyle = SHIELD[look.shield];
    if (look.shield < 2) ellipse(ctx, -7, -20, 7, 8);
    else shape(ctx, [[-15, -30], [0, -30], [0, -17], [-7.5, -8], [-15, -17]]);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ellipse(ctx, -7.5, -21, 2, 2);
  }
  ctx.restore();
}

// ---- bosses ----------------------------------------------------------------------------

/** Boss `k` facing left, feet at (x, y), 45–80 units tall. `shadow` draws it in one colour. */
export function drawBoss(ctx: Ctx, k: number, x: number, y: number, s: number, shadow?: string): void {
  const c = (colour: string) => {
    ctx.fillStyle = shadow ?? colour;
    ctx.strokeStyle = shadow ?? colour;
  };
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  BOSSES[k - 1](ctx, c);
  ctx.restore();
}

type Paint = (colour: string) => void;

const eye = (ctx: Ctx, c: Paint, x: number, y: number, colour = '#ffd23f') => {
  c(colour);
  ellipse(ctx, x, y, 1.8, 1.8);
};

/** A four-legged beast's body and legs. */
const beast = (ctx: Ctx, c: Paint, colour: string, length: number, depth: number, leg: number) => {
  c(colour);
  for (const x of [-length * 0.7, -length * 0.45, length * 0.5, length * 0.75]) ctx.fillRect(x - 3, -leg - 4, 6, leg + 4);
  ellipse(ctx, 0, -leg - depth * 0.8, length, depth);
};

/** A robed figure: gown, head and the hand holding a staff. */
const robed = (ctx: Ctx, c: Paint, gown: string, skin: string, staff: string) => {
  c(staff);
  ctx.lineWidth = 3;
  line(ctx, [[-23, 0], [-20, -56], [-27, -63]]);
  c(gown);
  shape(ctx, [[-17, 0], [-8, -44], [8, -44], [19, 0]]);
  shape(ctx, [[-6, -40], [-22, -29], [-20, -24], [-4, -28]]);
  c(skin);
  ellipse(ctx, -2, -50, 8, 9);
  shape(ctx, [[-9, -52], [-16, -47], [-8, -46]]);
};

/** An armed figure: legs, torso, head and a blade held toward the hero. */
const warrior = (ctx: Ctx, c: Paint, cloth: string, head: string, blade: string, reach: number) => {
  c(cloth);
  ctx.fillRect(-9, -20, 7, 20);
  ctx.fillRect(3, -20, 7, 20);
  shape(ctx, [[-12, -18], [-14, -46], [14, -46], [12, -18]]);
  shape(ctx, [[-12, -44], [-23, -30], [-18, -26], [-8, -34]]);
  c(head);
  ellipse(ctx, -1, -54, 8, 9);
  c(blade);
  ctx.lineWidth = 4;
  line(ctx, [[-20, -28], [-20 - reach * 0.45, -28 - reach]]);
};

const BOSSES: readonly ((ctx: Ctx, c: Paint) => void)[] = [
  // Old Boar of the Barley
  (ctx, c) => {
    beast(ctx, c, '#6b4a34', 27, 16, 11);
    c('#4a3224');
    for (let i = 0; i < 6; i++) shape(ctx, [[-16 + i * 7, -36], [-11 + i * 7, -46], [-7 + i * 7, -35]]);
    c('#7c5a41');
    ellipse(ctx, -27, -22, 13, 11);
    c('#b08a70');
    ellipse(ctx, -39, -19, 4, 5);
    c('#fff6df');
    shape(ctx, [[-36, -15], [-43, -27], [-31, -17]]);
    eye(ctx, c, -29, -27);
  },
  // The Bracken Wolf
  (ctx, c) => {
    beast(ctx, c, '#59636b', 27, 11, 20);
    c('#59636b');
    shape(ctx, [[22, -34], [46, -48], [42, -34], [25, -24]]);
    shape(ctx, [[-16, -36], [-28, -50], [-36, -38], [-20, -24]]);
    shape(ctx, [[-26, -44], [-24, -60], [-33, -49]]);
    shape(ctx, [[-28, -50], [-52, -40], [-34, -34]]);
    c('#f3f3ee');
    shape(ctx, [[-46, -39], [-43, -33], [-41, -38]]);
    eye(ctx, c, -34, -44);
  },
  // Hill Troll
  (ctx, c) => {
    c('#6d7f5a');
    ctx.fillRect(-16, -20, 12, 20);
    ctx.fillRect(6, -20, 12, 20);
    ellipse(ctx, 2, -38, 25, 25);
    shape(ctx, [[-18, -48], [-36, -18], [-28, -12], [-8, -34]]);
    ellipse(ctx, -14, -60, 11, 10);
    c('#8a6238');
    shape(ctx, [[-34, -14], [-30, -10], [-44, -62], [-56, -58]]);
    c('#fff6df');
    shape(ctx, [[-20, -54], [-18, -61], [-16, -54]]);
    eye(ctx, c, -19, -63);
  },
  // The Bog Hag
  (ctx, c) => {
    robed(ctx, c, '#3f4f36', '#9db07a', '#5b4630');
    c('#26301f');
    shape(ctx, [[-19, -56], [4, -84], [15, -55]]);
    eye(ctx, c, -5, -51);
    c('#a8e05f');
    ellipse(ctx, -27, -65, 5, 5);
  },
  // Bandit Captain
  (ctx, c) => {
    warrior(ctx, c, '#6b3a2c', '#e0b184', '#d4dae0', 34);
    c('#8e2f2a');
    shape(ctx, [[-11, -54], [0, -70], [12, -52], [14, -38], [6, -46]]);
    ctx.fillRect(-9, -52, 12, 5);
    eye(ctx, c, -5, -55, '#1d1712');
    c('#d8b24a');
    ctx.fillRect(-12, -23, 25, 4);
  },
  // The Hollow Knight-Captain
  (ctx, c) => {
    warrior(ctx, c, '#434a57', '#5e6778', '#aab4c2', 44);
    c('#5e6778');
    ellipse(ctx, -13, -45, 8, 7);
    ellipse(ctx, 13, -45, 8, 7);
    c('#161a22');
    ctx.fillRect(-10, -57, 11, 4);
    eye(ctx, c, -6, -55, '#7fe3ff');
    c('#7a2430');
    shape(ctx, [[-2, -62], [6, -78], [20, -66], [8, -60]]);
  },
  // Stone Giant
  (ctx, c) => {
    c('#767d86');
    ellipse(ctx, -12, -10, 11, 12);
    ellipse(ctx, 14, -10, 11, 12);
    c('#8c949e');
    ellipse(ctx, 1, -38, 27, 23);
    c('#767d86');
    ellipse(ctx, -29, -40, 10, 10);
    ellipse(ctx, -35, -21, 11, 11);
    ellipse(ctx, 30, -32, 10, 14);
    c('#a1a9b3');
    ellipse(ctx, -3, -67, 13, 12);
    eye(ctx, c, -9, -68, '#ffb057');
    eye(ctx, c, 0, -68, '#ffb057');
  },
  // Frost Wyrm
  (ctx, c) => {
    c('#6fa9cc');
    ctx.lineWidth = 17;
    curve(ctx, [[38, -6], [10, 2], [-4, -26], [20, -44]]);
    ctx.lineWidth = 14;
    curve(ctx, [[20, -44], [34, -66], [4, -82], [-16, -62]]);
    c('#d9f2ff');
    for (const [x, y] of [[26, -20], [33, -50], [18, -72], [2, -74]]) shape(ctx, [[x, y], [x + 12, y - 11], [x + 5, y + 5]]);
    c('#8cc4e2');
    shape(ctx, [[-6, -72], [-40, -58], [-12, -50]]);
    eye(ctx, c, -19, -62, '#ffffff');
  },
  // The Ash Witch
  (ctx, c) => {
    robed(ctx, c, '#2c2230', '#d9c3b8', '#1d1517');
    c('#ff7a3c');
    shape(ctx, [[-12, -56], [-9, -72], [-5, -60], [0, -78], [4, -60], [10, -71], [9, -54]]);
    ellipse(ctx, -27, -67, 6, 7);
    for (const [x, y] of [[20, -50], [26, -30], [-34, -38]]) ellipse(ctx, x, y, 2.4, 2.4);
    eye(ctx, c, -5, -51, '#ff7a3c');
  },
  // The Dragon
  (ctx, c) => {
    c('#7a1f1c');
    shape(ctx, [[2, -42], [10, -92], [46, -78], [36, -62], [50, -54], [34, -46], [42, -36], [14, -30]]);
    c('#b23227');
    ctx.lineWidth = 9;
    curve(ctx, [[24, -18], [52, -14], [54, 0], [34, -2]]);
    beast(ctx, c, '#b23227', 28, 18, 12);
    ctx.lineWidth = 14;
    curve(ctx, [[-18, -32], [-36, -44], [-14, -62], [-28, -72]]);
    shape(ctx, [[-20, -80], [-52, -70], [-46, -62], [-22, -62]]);
    c('#f2d9a0');
    shape(ctx, [[-22, -78], [-8, -92], [-14, -74]]);
    ellipse(ctx, -6, -22, 18, 8);
    eye(ctx, c, -30, -74);
    c('#ffb057');
    shape(ctx, [[-50, -66], [-68, -74], [-62, -66], [-70, -58]]);
  },
];

// ---- lesser foes -----------------------------------------------------------------------

/** A lesser foe facing left, feet at (x, y), 20 to 30 units tall. */
export function drawFoe(ctx: Ctx, foe: Foe, x: number, y: number, s: number): void {
  const c: Paint = (colour) => {
    ctx.fillStyle = colour;
    ctx.strokeStyle = colour;
  };
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
  ellipse(ctx, 0, 0, 12, 2.6);
  SHAPES[foe.shape](ctx, c, foe.colour);
  ctx.restore();
}

const SHAPES: Readonly<Record<FoeShape, (ctx: Ctx, c: Paint, colour: string) => void>> = {
  rat: (ctx, c, colour) => {
    beast(ctx, c, colour, 12, 7, 4);
    ellipse(ctx, -12, -11, 6, 5);
    shape(ctx, [[-16, -12], [-22, -8], [-14, -7]]);
    ellipse(ctx, -10, -17, 3, 3.5);
    ctx.lineWidth = 1.8;
    curve(ctx, [[11, -8], [20, -6], [16, -18], [24, -18]]);
    eye(ctx, c, -14, -12);
  },
  bird: (ctx, c, colour) => {
    c(colour);
    ellipse(ctx, 0, -24, 8, 6);
    ellipse(ctx, -8, -28, 4.5, 4.5);
    shape(ctx, [[-2, -26], [6, -44], [14, -30]]);
    shape(ctx, [[2, -25], [16, -38], [18, -24]]);
    shape(ctx, [[6, -24], [16, -20], [7, -19]]);
    c('#e0a03c');
    shape(ctx, [[-12, -29], [-18, -26], [-11, -25]]);
    eye(ctx, c, -9, -29);
  },
  spider: (ctx, c, colour) => {
    c(colour);
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) line(ctx, [[side * 3, -9], [side * (8 + 3 * i), -20 + 3 * i], [side * (11 + 4 * i), 0]]);
    ellipse(ctx, 4, -11, 9, 8);
    ellipse(ctx, -7, -9, 5, 5);
    eye(ctx, c, -9, -10, '#ff6b5c');
    eye(ctx, c, -5, -11, '#ff6b5c');
  },
  imp: (ctx, c, colour) => {
    c(colour);
    ctx.fillRect(-6, -9, 4, 9);
    ctx.fillRect(2, -9, 4, 9);
    ellipse(ctx, 0, -14, 8, 8);
    ellipse(ctx, -1, -26, 7.5, 7);
    shape(ctx, [[-8, -28], [-15, -33], [-6, -31]]);
    shape(ctx, [[6, -28], [13, -33], [4, -31]]);
    ctx.lineWidth = 3;
    line(ctx, [[-5, -16], [-13, -13]]);
    c('#8a6238');
    ctx.lineWidth = 2.6;
    line(ctx, [[-13, -10], [-17, -26]]);
    eye(ctx, c, -4, -27);
  },
  slime: (ctx, c, colour) => {
    c(colour);
    shape(ctx, [[-15, 0], [-13, -11], [-6, -19], [3, -20], [11, -13], [15, 0]]);
    ellipse(ctx, 0, -9, 14, 10);
    c('rgba(255, 255, 255, 0.45)');
    ellipse(ctx, -5, -14, 3.4, 2.4);
    eye(ctx, c, -8, -8, '#1d2418');
    eye(ctx, c, -1, -8, '#1d2418');
  },
  wisp: (ctx, c, colour) => {
    c(colour);
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha = alpha * 0.3;
    ellipse(ctx, 0, -20, 14, 15);
    ctx.globalAlpha = alpha;
    shape(ctx, [[-7, -18], [-2, -36], [2, -27], [6, -33], [7, -17]]);
    ellipse(ctx, 0, -17, 7.5, 7);
    eye(ctx, c, -3, -18, '#1d2418');
    eye(ctx, c, 2, -18, '#1d2418');
  },
  bones: (ctx, c, colour) => {
    c(colour);
    ctx.lineWidth = 2.4;
    line(ctx, [[-3, 0], [-2, -11], [3, -11], [4, 0]]);
    line(ctx, [[0, -11], [0, -23]]);
    for (const y of [-15, -18, -21]) line(ctx, [[-5, y], [5, y]]);
    line(ctx, [[-4, -21], [-13, -15]]);
    ellipse(ctx, -1, -28, 6, 6);
    c('#9aa2ab');
    line(ctx, [[-12, -13], [-19, -29]]);
    eye(ctx, c, -3, -29, '#1b1a1e');
    eye(ctx, c, 1, -29, '#1b1a1e');
  },
};

// ---- shapes ----------------------------------------------------------------------------

type Points = readonly (readonly [number, number])[];

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function path(ctx: Ctx, points: Points): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
}

function shape(ctx: Ctx, points: Points): void {
  path(ctx, points);
  ctx.closePath();
  ctx.fill();
}

function line(ctx: Ctx, points: Points): void {
  path(ctx, points);
  ctx.stroke();
}

/** One cubic through [start, control, control, end]. */
function curve(ctx: Ctx, [a, b, c, d]: Points): void {
  ctx.beginPath();
  ctx.moveTo(...a);
  ctx.bezierCurveTo(...b, ...c, ...d);
  ctx.stroke();
}
