/**
 * The air track shared by the two chapter 2, lesson 3 scenes (AimTheFan and
 * HoldWhileSpeeding): a rail, a glider, the ruler that decides what "plus"
 * means, and the signed v(t) strip under it. One world, so the second scene
 * reads as the first one with springs added.
 */
import { arrow, text, type Colors } from './line-canvas.ts';

export interface TrackFrame {
  /** ruler metres → canvas x */
  px: (x: number) => number;
  railY: number;
}

export function trackFrame(W: number, lo: number, hi: number, railY = 112, pad = 22): TrackFrame {
  const px = (x: number) => pad + ((x - lo) / (hi - lo)) * (W - 2 * pad);
  return { px, railY };
}

/** Rail, end stops and the ruler, numbered every `every` m, plus pointing right. */
export function drawRail(g: CanvasRenderingContext2D, f: TrackFrame, lo: number, hi: number, c: Colors, every = 4) {
  const y = f.railY;
  g.strokeStyle = c.rule; g.lineWidth = 3;
  g.beginPath(); g.moveTo(f.px(lo), y); g.lineTo(f.px(hi), y); g.stroke();
  g.fillStyle = c.soft;
  for (const x of [lo, hi]) g.fillRect(f.px(x) - 3, y - 22, 6, 22);
  for (let x = Math.ceil(lo); x <= hi; x++) {
    const major = x % every === 0;
    g.strokeStyle = major ? c.soft : c.grid; g.lineWidth = 1;
    g.beginPath(); g.moveTo(f.px(x), y + 8); g.lineTo(f.px(x), y + (major ? 17 : 13)); g.stroke();
    if (major) text(g, x < 0 ? `−${-x}` : String(x), f.px(x), y + 32, c.faint, 'center', 12, 400, true);
  }
  arrow(g, f.px(hi) - 70, y + 50, f.px(hi) - 4, y + 50, c.soft, undefined, 1.6);
  text(g, 'ruler (m), plus this way', f.px(hi) - 78, y + 54, c.soft, 'right', 12);
}

/** Heights above the rail of the velocity and acceleration arrows, px. */
export const V_ROW = 82, A_ROW = 52;

/** The glider on the rail at canvas x `gx`, with its velocity and
 *  acceleration arrows above it (`pxv` px per m/s, `pxa` px per m/s²). */
export function drawGlider(g: CanvasRenderingContext2D, f: TrackFrame, gx: number, v: number, a: number, c: Colors, pxv: number, pxa: number) {
  const y = f.railY;
  g.fillStyle = c.surf; g.strokeStyle = c.ink; g.lineWidth = 2;
  g.beginPath(); g.moveTo(gx - 26, y - 2); g.lineTo(gx - 20, y - 20); g.lineTo(gx + 20, y - 20); g.lineTo(gx + 26, y - 2); g.closePath(); g.fill(); g.stroke();
  // near a bumper an arrow slides along so its whole length stays on the canvas
  const W = g.canvas.clientWidth;
  const row = (L: number, at: number, col: string, name: string, gap: number) => {
    const shift = Math.max(0, 6 - (gx + L)) - Math.max(0, gx + L - (W - 6)) + Math.max(0, 6 - gx) - Math.max(0, gx - (W - 6));
    const x0 = gx + shift, x1 = x0 + L;
    arrow(g, x0, y - at, x1, y - at, col);
    if (Math.abs(L) >= 3) {
      const out = x1 + Math.sign(L) * gap;
      const inside = out > 14 && out < W - 14;
      text(g, name, inside ? out : x0 - Math.sign(L) * 10, y - at + 5, col, (inside ? L < 0 : L > 0) ? 'right' : 'left', 14, 600);
    }
  };
  row(v * pxv, V_ROW, c.v, 'v', 10);
  row(a * pxa, A_ROW, c.a, 'a', 18);
}

/** Signed number with a true minus sign. */
export const signed = (v: number, d = 1) => {
  const s = v.toFixed(d);
  return +s === 0 ? (0).toFixed(d) : v > 0 ? `+${s}` : `−${s.slice(1)}`;
};

/** The v(t) strip: grid, scales, zero line. Returns time and velocity maps. */
export function drawVStrip(g: CanvasRenderingContext2D, W: number, top: number, bot: number, tMax: number, vMax: number, c: Colors) {
  const left = 52, right = W - 16;
  const tx = (t: number) => left + (t / tMax) * (right - left);
  const vy = (v: number) => (top + bot) / 2 - (v / vMax) * (bot - top) / 2;
  const step = vMax > 6 ? 5 : 2;
  for (let v = -Math.floor(vMax / step) * step; v <= vMax + 1e-9; v += step) {
    g.strokeStyle = v ? c.grid : c.rule; g.lineWidth = v ? 1 : 1.4;
    g.beginPath(); g.moveTo(left, vy(v)); g.lineTo(right, vy(v)); g.stroke();
    text(g, v < 0 ? `−${-v}` : String(v), left - 6, vy(v) + 4, c.faint, 'right', 12, 400, true);
  }
  for (let t = 0; t <= tMax + 1e-9; t += 1) text(g, String(t), tx(t), bot + 17, c.faint, 'center', 12, 400, true);
  text(g, 'velocity (m/s)', left + 4, top - 7, c.faint, 'left', 13);
  text(g, 'time (s)', right, bot - 7, c.faint, 'right', 13);
  return { tx, vy, left, right };
}
