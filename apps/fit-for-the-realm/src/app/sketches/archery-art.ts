/**
 * The archery sketch's picture: the butts at the edge of a village green, a straw boss with a
 * painted face, a windsock and drifting leaves that show the wind, arrows that fly in and stay, and
 * the bow drawn in the hands. Pure drawing: the game says what is where.
 */

type Ctx = CanvasRenderingContext2D;

/** The target's middle and radius for a canvas of this size; the game aims by it too. */
export function targetIn(w: number, h: number): { readonly cx: number; readonly cy: number; readonly radius: number } {
  return { cx: w / 2, cy: h * 0.4, radius: Math.min(w * 0.27, h * 0.26) };
}

export interface ArcheryFrame {
  /** Milliseconds, for the leaves and the windsock. */
  readonly now: number;
  /** −1 to 1. */
  readonly wind: number;
  /** Arrows in the straw, in target units. */
  readonly stuck: readonly { readonly x: number; readonly y: number }[];
  /** The arrow in the air: where it will land, and how far along it is, 0–1. */
  readonly flying: { readonly x: number; readonly y: number; readonly t: number } | null;
  /** The aim, in target units, sway included; null once the arrows are gone. */
  readonly aim: { readonly x: number; readonly y: number } | null;
  /** 0–1. */
  readonly draw: number;
  readonly shaking: boolean;
}

export function drawArchery(ctx: Ctx, w: number, h: number, f: ArcheryFrame): void {
  scenery(ctx, w, h);
  windsock(ctx, w * 0.1, h * 0.66, h * 0.4, f.wind, f.now);
  butt(ctx, w, h);
  const { cx, cy, radius } = targetIn(w, h);
  for (const a of f.stuck) arrowIn(ctx, cx + a.x * radius, cy + a.y * radius, radius);
  leaves(ctx, w, h, f.wind, f.now);
  if (f.flying) flight(ctx, w, h, f.flying);
  if (f.aim) {
    const [ax, ay] = [cx + f.aim.x * radius, cy + f.aim.y * radius];
    sight(ctx, ax, ay, f.draw, f.shaking);
    bow(ctx, w, h, ax, f.draw, f.flying === null);
  }
}

function scenery(ctx: Ctx, w: number, h: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6);
  sky.addColorStop(0, '#7fb2dd');
  sky.addColorStop(1, '#f3e2bd');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // A low sun and two ranges of hills.
  ctx.fillStyle = 'rgba(255, 244, 205, 0.85)';
  circle(ctx, w * 0.83, h * 0.16, h * 0.06);
  hill(ctx, w, h, 0.5, 0.36, '#a9c3a0');
  hill(ctx, w, h, 0.56, 0.47, '#8bb079');
  // A line of trees at the green's edge.
  for (let i = 0; i < 11; i++) {
    const x = (w * (i + 0.5)) / 11 + Math.sin(i * 7.3) * w * 0.02;
    const r = h * (0.045 + 0.015 * Math.abs(Math.sin(i * 3.1)));
    ctx.fillStyle = '#5b4a35';
    ctx.fillRect(x - 1.5, h * 0.56, 3, h * 0.05);
    ctx.fillStyle = i % 3 ? '#5f8f52' : '#6f9c4e';
    circle(ctx, x, h * 0.54, r);
  }
  const grass = ctx.createLinearGradient(0, h * 0.6, 0, h);
  grass.addColorStop(0, '#86b266');
  grass.addColorStop(1, '#5e8f47');
  ctx.fillStyle = grass;
  ctx.fillRect(0, h * 0.6, w, h * 0.4);
  // Mown lanes, converging on the butt.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  for (const s of [-1.6, -0.4, 0.8]) {
    ctx.beginPath();
    ctx.moveTo(w * (0.5 + s * 0.12), h * 0.6);
    ctx.lineTo(w * (0.5 + (s + 0.6) * 0.12), h * 0.6);
    ctx.lineTo(w * (0.5 + (s + 0.6) * 0.8), h);
    ctx.lineTo(w * (0.5 + s * 0.8), h);
    ctx.fill();
  }
}

function hill(ctx: Ctx, w: number, h: number, base: number, top: number, colour: string): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(0, h * base);
  ctx.bezierCurveTo(w * 0.2, h * top, w * 0.4, h * top, w * 0.55, h * (base - 0.03));
  ctx.bezierCurveTo(w * 0.7, h * (top + 0.04), w * 0.9, h * top, w, h * (base - 0.05));
  ctx.lineTo(w, h * 0.65);
  ctx.lineTo(0, h * 0.65);
  ctx.fill();
}

/** The straw boss on its wooden legs, with a painted face. */
function butt(ctx: Ctx, w: number, h: number): void {
  const { cx, cy, radius } = targetIn(w, h);
  ctx.fillStyle = 'rgba(30, 40, 20, 0.25)';
  ctx.beginPath();
  ctx.ellipse(cx, h * 0.72, radius * 1.25, h * 0.025, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#6b4a2e';
  ctx.lineWidth = Math.max(4, radius * 0.09);
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + s * radius * 0.45, cy);
    ctx.lineTo(cx + s * radius * 0.95, h * 0.72);
    ctx.stroke();
  }
  // Coiled straw: rings of two tones, bound round the rim.
  ctx.fillStyle = '#b98f4d';
  circle(ctx, cx, cy, radius * 1.2);
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = i % 2 ? '#caa261' : '#a37b3d';
    ctx.beginPath();
    ctx.arc(cx, cy, radius * (1.05 + i * 0.05), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = '#8a6330';
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * radius * 1.02, cy + Math.sin(a) * radius * 1.02);
    ctx.lineTo(cx + Math.cos(a + 0.05) * radius * 1.19, cy + Math.sin(a + 0.05) * radius * 1.19);
    ctx.stroke();
  }
  for (const [share, colour] of [[1, '#f4f1e8'], [0.55, '#3d6fb6'], [0.3, '#d0453a'], [0.1, '#f2c230']] as const) {
    ctx.fillStyle = colour;
    circle(ctx, cx, cy, radius * share);
    ctx.strokeStyle = 'rgba(40, 30, 20, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  // A little light from the sun's side.
  const shine = ctx.createLinearGradient(cx - radius, cy + radius, cx + radius, cy - radius);
  shine.addColorStop(0, 'rgba(40, 30, 60, 0.18)');
  shine.addColorStop(1, 'rgba(255, 250, 220, 0.18)');
  ctx.fillStyle = shine;
  circle(ctx, cx, cy, radius);
}

/** An arrow standing in the straw, seen from behind: its shaft foreshortened, its fletching toward us. */
function arrowIn(ctx: Ctx, x: number, y: number, radius: number): void {
  const len = radius * 0.32;
  ctx.fillStyle = 'rgba(30, 20, 10, 0.35)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 3, 4, 2.5, 0.6, 0, Math.PI * 2);
  ctx.fill();
  shaft(ctx, x, y, x + len * 0.25, y + len, 2.6);
  fletching(ctx, x + len * 0.25, y + len, 6);
}

function shaft(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, width: number): void {
  ctx.strokeStyle = '#5a3f28';
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function fletching(ctx: Ctx, x: number, y: number, r: number): void {
  for (const [a, colour] of [[-Math.PI / 2, '#f4f1e8'], [Math.PI / 6, '#d0453a'], [(5 * Math.PI) / 6, '#d0453a']] as const) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a - 0.35) * r, y + Math.sin(a - 0.35) * r);
    ctx.lineTo(x + Math.cos(a + 0.35) * r, y + Math.sin(a + 0.35) * r);
    ctx.fill();
  }
}

/** Loosed from the bow at the bottom, shrinking as it goes, with a little arc. */
function flight(ctx: Ctx, w: number, h: number, a: { readonly x: number; readonly y: number; readonly t: number }): void {
  const { cx, cy, radius } = targetIn(w, h);
  const [x1, y1] = [cx + a.x * radius, cy + a.y * radius];
  const [x0, y0] = [w / 2, h * 0.92];
  const x = x0 + (x1 - x0) * a.t;
  const y = y0 + (y1 - y0) * a.t - Math.sin(Math.PI * a.t) * h * 0.08;
  const len = radius * (0.9 - 0.58 * a.t);
  shaft(ctx, x, y, x + len * 0.12, y + len, 4 - 1.4 * a.t);
  fletching(ctx, x + len * 0.12, y + len, 10 - 4 * a.t);
}

/** A striped sock on a pole: which way the wind blows, and how hard, by how high it lifts. */
function windsock(ctx: Ctx, x: number, ground: number, height: number, wind: number, now: number): void {
  ctx.strokeStyle = '#5b4636';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, ground);
  ctx.lineTo(x, ground - height);
  ctx.stroke();
  const force = Math.abs(wind);
  const dir = wind < 0 ? -1 : 1;
  const parts = 5;
  const step = height * 0.12;
  let [px, py] = [x, ground - height + 5];
  for (let i = 0; i < parts; i++) {
    // Limp it hangs straight down; in a full wind it streams level, rippling.
    const lift = force * 1.45 + Math.sin(now / 160 + i) * 0.1 * (0.3 + force);
    const nx = px + Math.sin(lift) * step * dir;
    const ny = py + Math.cos(lift) * step;
    ctx.strokeStyle = i % 2 ? '#f4f1e8' : '#d0453a';
    ctx.lineWidth = 11 - i * 1.4;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(nx, ny);
    ctx.stroke();
    [px, py] = [nx, ny];
  }
}

/** Leaves on the wind: more, and quicker, the harder it blows. */
function leaves(ctx: Ctx, w: number, h: number, wind: number, now: number): void {
  const n = Math.round(Math.abs(wind) * 9);
  for (let i = 0; i < n; i++) {
    const along = (((now / 1000) * wind * 0.35 + i * 0.37) % 1 + 1) % 1;
    const x = along * (w + 20) - 10;
    const y = h * (0.2 + 0.055 * i) + Math.sin(now / 300 + i * 2) * 6;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(now / 250 + i);
    ctx.fillStyle = i % 2 ? '#c9772f' : '#a9a13a';
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.5, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** Where the arrow points: a ring that closes as the bow is drawn, and reddens once the arm shakes. */
function sight(ctx: Ctx, x: number, y: number, draw: number, shaking: boolean): void {
  const r = 18 - 8 * draw;
  for (const [colour, width] of [['rgba(255, 255, 255, 0.85)', 4.5], [shaking ? '#d0453a' : draw >= 1 ? '#2f7d32' : '#2b2118', 2]] as const) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#2b2118';
  circle(ctx, x, y, 2);
}

/** The bow across the bottom, its string drawn back by `draw`, turning a little toward the aim. */
function bow(ctx: Ctx, w: number, h: number, aimX: number, draw: number, nocked: boolean): void {
  const half = Math.min(w * 0.36, 150);
  const lean = Math.max(-0.12, Math.min(0.12, ((aimX - w / 2) / w) * 0.35));
  ctx.save();
  ctx.translate(w / 2, h * 0.88);
  ctx.rotate(lean);
  const bend = 14 + 10 * draw;
  const pull = 6 + 26 * draw;
  // String, then limbs, then the grip.
  ctx.strokeStyle = '#f4ead6';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-half, bend);
  ctx.lineTo(0, bend + (nocked ? pull : 0));
  ctx.lineTo(half, bend);
  ctx.stroke();
  for (const [colour, width] of [['#4b2f1a', 9], ['#8a5a30', 5]] as const) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-half, bend);
    ctx.quadraticCurveTo(-half * 0.5, -bend, 0, -6);
    ctx.quadraticCurveTo(half * 0.5, -bend, half, bend);
    ctx.stroke();
  }
  if (nocked) {
    shaft(ctx, 0, -30, 0, bend + pull, 4);
    ctx.fillStyle = '#aeb6bf';
    ctx.beginPath();
    ctx.moveTo(-5, -28);
    ctx.lineTo(0, -40);
    ctx.lineTo(5, -28);
    ctx.fill();
    fletching(ctx, 0, bend + pull - 6, 10);
  }
  ctx.fillStyle = '#5a2f22';
  ctx.beginPath();
  ctx.roundRect(-13, -13, 26, 14, 6);
  ctx.fill();
  ctx.restore();
}

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
