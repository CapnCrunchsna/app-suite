/** Sizes a canvas to its box at the device's pixel ratio and draws on it; nothing until it has a box. */
export function paint(el: HTMLCanvasElement, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): void {
  const w = el.clientWidth;
  const h = el.clientHeight;
  if (!w || !h) return;
  const dpr = globalThis.devicePixelRatio || 1;
  const [pw, ph] = [Math.round(w * dpr), Math.round(h * dpr)];
  // Setting the size clears the canvas and is slow, so an animation only does it when it changed.
  if (el.width !== pw || el.height !== ph) {
    el.width = pw;
    el.height = ph;
  }
  const ctx = el.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  draw(ctx, w, h);
}

export const reducedMotion = (): boolean => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
