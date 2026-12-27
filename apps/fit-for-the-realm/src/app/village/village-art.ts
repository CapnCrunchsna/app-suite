/**
 * The village picture (§3.5, §12's placeholder art): six plots in two rows, each empty until its
 * building goes up, with a villager beside each building and the hero standing on the green. A
 * building grows with its level, and gains a lamp at the second and a gold pennant at the third.
 * After a boss falls the village is hung with bunting. Drawn once per change, never animated.
 */

import type { BuildingId } from '@metrum/fit-for-the-realm-content';
import { drawHero, type Look } from '../hero/scene';

type Ctx = CanvasRenderingContext2D;

/** Where each plot sits: x as a share of the width, which row, and the drawing's scale. */
const PLOTS: Readonly<Record<BuildingId, { readonly x: number; readonly back: boolean }>> = {
  chapel: { x: 0.2, back: true },
  watchtower: { x: 0.5, back: true },
  tavern: { x: 0.8, back: true },
  well: { x: 0.5, back: false },
  bakery: { x: 0.16, back: false },
  smithy: { x: 0.84, back: false },
};

export function drawVillage(ctx: Ctx, w: number, h: number, built: ReadonlyMap<BuildingId, number>, look: Look, festival = false): void {
  const u = h / 160;
  const lit = built.has('watchtower');
  // Evening sky, hills, the green.
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.55);
  sky.addColorStop(0, '#5d7fae');
  sky.addColorStop(1, '#f0c98f');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#8fb07a';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.5);
  ctx.quadraticCurveTo(w * 0.3, h * 0.36, w * 0.6, h * 0.48);
  ctx.quadraticCurveTo(w * 0.85, h * 0.4, w, h * 0.47);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.fill();
  ctx.fillStyle = '#a7c587';
  ctx.fillRect(0, h * 0.56, w, h);
  // The path through the middle, toward the road.
  ctx.fillStyle = '#d8c194';
  ctx.beginPath();
  ctx.moveTo(w * 0.44, h);
  ctx.lineTo(w * 0.48, h * 0.56);
  ctx.lineTo(w * 0.52, h * 0.56);
  ctx.lineTo(w * 0.56, h);
  ctx.fill();

  const backY = h * 0.6;
  const frontY = h * 0.94;
  for (const [id, plot] of Object.entries(PLOTS) as [BuildingId, (typeof PLOTS)[BuildingId]][]) {
    if (!plot.back) continue;
    drawPlot(ctx, id, plot.x * w, backY, u, built.get(id) ?? 0);
  }
  // The hero on the green, between the rows.
  drawHero(ctx, w * 0.36, h * 0.8, 1.2 * u, look);
  for (const [id, plot] of Object.entries(PLOTS) as [BuildingId, (typeof PLOTS)[BuildingId]][]) {
    if (plot.back) continue;
    drawPlot(ctx, id, plot.x * w, frontY, 1.35 * u, built.get(id) ?? 0);
  }
  if (lit) {
    // The watchtower's lamp lights the evening a little.
    ctx.fillStyle = 'rgba(255, 214, 130, 0.12)';
    ctx.fillRect(0, 0, w, h);
  }
  if (festival) {
    bunting(ctx, 0, h * 0.12, w * 0.5, h * 0.1, u);
    bunting(ctx, w * 0.5, h * 0.12, w, h * 0.1, u);
  }
}

const BUNTING = ['#d0453a', '#f2c230', '#3d6fb6', '#4f9a52', '#f4f1e8'];

/** A sagging string of coloured flags and lanterns between two points. */
function bunting(ctx: Ctx, x0: number, y: number, x1: number, sag: number, u: number): void {
  const at = (t: number) => ({ x: x0 + (x1 - x0) * t, y: y + 4 * sag * t * (1 - t) });
  ctx.strokeStyle = '#5b4636';
  ctx.lineWidth = 1.2 * u;
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) ctx.lineTo(at(i / 24).x, at(i / 24).y);
  ctx.stroke();
  for (let i = 1; i < 12; i++) {
    const p = at(i / 12);
    ctx.fillStyle = BUNTING[i % BUNTING.length];
    ctx.beginPath();
    ctx.moveTo(p.x - 5 * u, p.y);
    ctx.lineTo(p.x + 5 * u, p.y);
    ctx.lineTo(p.x, p.y + 11 * u);
    ctx.fill();
  }
}

function drawPlot(ctx: Ctx, id: BuildingId, x: number, y: number, s: number, level: number): void {
  if (level === 0) {
    // A staked-out plot.
    ctx.strokeStyle = 'rgba(80, 60, 40, 0.55)';
    ctx.lineWidth = 1.5 * s;
    ctx.setLineDash([4 * s, 3 * s]);
    ctx.strokeRect(x - 18 * s, y - 8 * s, 36 * s, 8 * s);
    ctx.setLineDash([]);
    ctx.fillStyle = '#7a5a3a';
    ctx.fillRect(x - 1 * s, y - 20 * s, 2 * s, 14 * s);
    ctx.fillStyle = '#c9a878';
    ctx.fillRect(x - 7 * s, y - 22 * s, 14 * s, 7 * s);
    return;
  }
  DRAW[id](ctx, x, y, s * (0.9 + 0.1 * level));
  if (level >= 2) lamp(ctx, x - 25 * s, y, s);
  if (level >= 3) pennant(ctx, x + 14 * s, y - HEIGHT[id] * 1.2 * s, s);
  // Someone lives here now.
  // Toward the middle, except the middle ones, who stand clear of the hero on the right.
  const side = x <= ctx.canvas.clientWidth / 2 + 1 ? 1 : -1;
  villager(ctx, x + side * 26 * s, y, 0.8 * s, VILLAGER_SHIRTS[Object.keys(DRAW).indexOf(id)]);
}

/** Where each building's pennant stands, above the ground at scale 1. */
const HEIGHT: Readonly<Record<BuildingId, number>> = { well: 24, bakery: 24, smithy: 22, chapel: 34, tavern: 30, watchtower: 58 };

/** A lit lamp on a post. */
function lamp(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.fillStyle = '#4a3a2e';
  ctx.fillRect(x - 0.8 * s, y - 20 * s, 1.6 * s, 20 * s);
  ctx.fillStyle = 'rgba(255, 215, 120, 0.4)';
  ctx.beginPath();
  ctx.arc(x, y - 22 * s, 6 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd36e';
  ctx.fillRect(x - 2 * s, y - 24 * s, 4 * s, 5 * s);
}

/** A gold pennant on a pole. */
function pennant(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.fillStyle = '#4a3a2e';
  ctx.fillRect(x - 0.7 * s, y - 24 * s, 1.4 * s, 24 * s);
  ctx.fillStyle = '#f2c230';
  ctx.beginPath();
  ctx.moveTo(x, y - 24 * s);
  ctx.lineTo(x + 15 * s, y - 20 * s);
  ctx.lineTo(x, y - 15 * s);
  ctx.fill();
}

const VILLAGER_SHIRTS = ['#3f7cac', '#c0603a', '#5a8a4a', '#8a5aa0', '#c9a03a', '#3a8a8a'];

/** A villager: legs, a shirt, a head. */
function villager(ctx: Ctx, x: number, y: number, s: number, shirt: string): void {
  ctx.fillStyle = '#4a3a2e';
  ctx.fillRect(x - 3 * s, y - 8 * s, 2.5 * s, 8 * s);
  ctx.fillRect(x + 0.5 * s, y - 8 * s, 2.5 * s, 8 * s);
  ctx.fillStyle = shirt;
  ctx.fillRect(x - 4 * s, y - 18 * s, 8 * s, 11 * s);
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath();
  ctx.arc(x, y - 22 * s, 4 * s, 0, Math.PI * 2);
  ctx.fill();
}

const DRAW: Readonly<Record<BuildingId, (ctx: Ctx, x: number, y: number, s: number) => void>> = {
  well(ctx, x, y, s) {
    ctx.fillStyle = '#8d8a84';
    ctx.fillRect(x - 12 * s, y - 12 * s, 24 * s, 12 * s);
    ctx.fillStyle = '#3c5e7a';
    ctx.fillRect(x - 10 * s, y - 13 * s, 20 * s, 3 * s);
    ctx.fillStyle = '#6b4a2e';
    ctx.fillRect(x - 11 * s, y - 32 * s, 2.5 * s, 20 * s);
    ctx.fillRect(x + 8.5 * s, y - 32 * s, 2.5 * s, 20 * s);
    roof(ctx, x, y - 30 * s, 30 * s, 9 * s, '#9c4a32');
    ctx.fillStyle = '#a07a4e';
    ctx.fillRect(x - 3 * s, y - 24 * s, 6 * s, 5 * s);
  },
  bakery(ctx, x, y, s) {
    house(ctx, x, y, 40 * s, 24 * s, '#e3d2b0', '#b0583a', s);
    ctx.fillStyle = '#7d6b5c';
    ctx.fillRect(x + 8 * s, y - 44 * s, 6 * s, 12 * s);
    ctx.fillStyle = 'rgba(240, 240, 240, 0.7)';
    for (const [dx, dy, r] of [[11, 48, 3], [14, 54, 4], [10, 61, 5]]) {
      ctx.beginPath();
      ctx.arc(x + dx * s, y - dy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    window_(ctx, x - 12 * s, y - 16 * s, s);
    ctx.fillStyle = '#d99b4a';
    ctx.beginPath();
    ctx.ellipse(x + 8 * s, y - 13 * s, 6 * s, 3 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  },
  smithy(ctx, x, y, s) {
    ctx.fillStyle = '#5b4636';
    ctx.fillRect(x - 20 * s, y - 24 * s, 3 * s, 24 * s);
    ctx.fillRect(x + 17 * s, y - 24 * s, 3 * s, 24 * s);
    roof(ctx, x, y - 22 * s, 46 * s, 12 * s, '#5f5a55');
    ctx.fillStyle = 'rgba(255, 140, 50, 0.85)';
    ctx.beginPath();
    ctx.arc(x - 8 * s, y - 6 * s, 6 * s, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#4a4f58';
    ctx.fillRect(x + 2 * s, y - 9 * s, 12 * s, 4 * s);
    ctx.fillRect(x + 5 * s, y - 5 * s, 6 * s, 5 * s);
  },
  chapel(ctx, x, y, s) {
    house(ctx, x, y, 26 * s, 34 * s, '#ece6da', '#6d7b8c', s);
    ctx.fillStyle = '#6d7b8c';
    ctx.fillRect(x - 3 * s, y - 62 * s, 6 * s, 10 * s);
    ctx.fillStyle = '#d9b44a';
    ctx.fillRect(x - 1 * s, y - 70 * s, 2 * s, 8 * s);
    ctx.fillRect(x - 4 * s, y - 67 * s, 8 * s, 2 * s);
    ctx.fillStyle = '#e9c46a';
    ctx.beginPath();
    ctx.arc(x, y - 22 * s, 4 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b4a2e';
    ctx.fillRect(x - 4 * s, y - 10 * s, 8 * s, 10 * s);
  },
  tavern(ctx, x, y, s) {
    house(ctx, x, y, 48 * s, 30 * s, '#c8a57a', '#7a3d2e', s);
    window_(ctx, x - 14 * s, y - 22 * s, s);
    window_(ctx, x + 8 * s, y - 22 * s, s);
    ctx.fillStyle = '#6b4a2e';
    ctx.fillRect(x - 4 * s, y - 11 * s, 8 * s, 11 * s);
    ctx.fillRect(x + 24 * s, y - 26 * s, 9 * s, 2 * s);
    ctx.fillStyle = '#d9a441';
    ctx.fillRect(x + 27 * s, y - 24 * s, 6 * s, 7 * s);
  },
  watchtower(ctx, x, y, s) {
    ctx.fillStyle = '#9a948a';
    ctx.beginPath();
    ctx.moveTo(x - 10 * s, y);
    ctx.lineTo(x - 7 * s, y - 60 * s);
    ctx.lineTo(x + 7 * s, y - 60 * s);
    ctx.lineTo(x + 10 * s, y);
    ctx.fill();
    ctx.fillStyle = '#7b756c';
    ctx.fillRect(x - 11 * s, y - 64 * s, 22 * s, 5 * s);
    roof(ctx, x, y - 74 * s, 26 * s, 10 * s, '#5d4a3c');
    ctx.fillStyle = 'rgba(255, 215, 120, 0.45)';
    ctx.beginPath();
    ctx.arc(x, y - 68 * s, 12 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd36e';
    ctx.fillRect(x - 3 * s, y - 72 * s, 6 * s, 6 * s);
  },
};

/** Walls with a pitched roof; `y` is the ground under it. */
function house(ctx: Ctx, x: number, y: number, w: number, h: number, wall: string, roofColour: string, s: number): void {
  ctx.fillStyle = wall;
  ctx.fillRect(x - w / 2, y - h, w, h);
  roof(ctx, x, y - h, w + 6 * s, h * 0.55, roofColour);
}

function roof(ctx: Ctx, x: number, eaves: number, w: number, h: number, colour: string): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, eaves);
  ctx.lineTo(x, eaves - h);
  ctx.lineTo(x + w / 2, eaves);
  ctx.fill();
}

/** A lit window. */
function window_(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(x, y, 7 * s, 6 * s);
  ctx.fillStyle = '#6b4a2e';
  ctx.fillRect(x + 3 * s, y, 1 * s, 6 * s);
}
