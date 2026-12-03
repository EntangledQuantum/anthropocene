/** Chapter 3, lesson 3: relative velocity as a change of narrator.
 *
 *  Two scenes run on this file.
 *
 *  The ferry. A river runs along +x with the current; the near bank is y = 0
 *  and the far bank y = width. The boat's heading is measured from straight
 *  across, positive upstream (toward -x). Its velocity through the water is
 *  `boat` along that heading; the water moves at `current` along +x; the
 *  velocity over the ground is their sum. Everything a scene prints about a
 *  crossing (time, where it lands, the speed over the ground) comes from
 *  `crossRiver`.
 *
 *  The umbrella. Rain falls straight down past a walker. In the walker's frame
 *  every drop moves along v_rain - v_walker, so it arrives slanted from the
 *  front. A drop dies on the canopy or on the walker, whichever its relative
 *  path reaches first. `stepRain` advances a lattice of drops by one fixed step
 *  and is the same code the scene animates, so the count the scene shows is the
 *  count the tests pin.
 */
import { add2, mag2, type Vec2 } from './vectors.ts';

const DEG = Math.PI / 180;

/* ── the ferry ───────────────────────────────────────────────────────────── */

export interface River {
  /** Bank to bank, m. */
  width: number;
  /** Water over the ground, m/s, along +x. */
  current: number;
  /** Boat through the water, m/s. */
  boat: number;
}

/** Boat relative to the water, for a heading in degrees (+ upstream). */
export function boatThroughWater(boat: number, headingDeg: number): Vec2 {
  const h = headingDeg * DEG;
  return [-boat * Math.sin(h), boat * Math.cos(h)];
}

/** Water relative to the ground. */
export const waterOverGround = (current: number): Vec2 => [current, 0];

/** v(boat, ground) = v(boat, water) + v(water, ground). */
export function boatOverGround(r: River, headingDeg: number): Vec2 {
  return add2(boatThroughWater(r.boat, headingDeg), waterOverGround(r.current));
}

export interface Crossing {
  headingDeg: number;
  /** Velocity over the ground, m/s. */
  ground: Vec2;
  groundSpeed: number;
  /** Time to reach the far bank, s. Infinity if the heading never gets there. */
  time: number;
  /** Where it lands, m along the far bank from the point opposite (+ downstream). */
  landX: number;
  /** How far the water itself moved in that time, m. */
  carried: number;
  /** How far the bow pushed the boat upstream through the water, m (+ upstream). */
  wonBack: number;
}

export function crossRiver(r: River, headingDeg: number): Crossing {
  const g = boatOverGround(r, headingDeg);
  const time = g[1] > 1e-12 ? r.width / g[1] : Infinity;
  const through = boatThroughWater(r.boat, headingDeg);
  return {
    headingDeg,
    ground: g,
    groundSpeed: mag2(g),
    time,
    landX: Number.isFinite(time) ? g[0] * time : Infinity,
    carried: r.current * time,
    wonBack: -through[0] * time,
  };
}

/** Where the boat is t seconds after leaving (0, 0), over the ground. */
export function ferryAt(r: River, headingDeg: number, t: number): Vec2 {
  const g = boatOverGround(r, headingDeg);
  return [g[0] * t, g[1] * t];
}

/** A raft let go beside the boat: it moves with the water. */
export const raftAt = (r: River, t: number): Vec2 => [r.current * t, 0];

/** The boat as the raft sees it: boat minus raft. Always along the heading. */
export function ferryFromRaft(r: River, headingDeg: number, t: number): Vec2 {
  const b = ferryAt(r, headingDeg, t), f = raftAt(r, t);
  return [b[0] - f[0], b[1] - f[1]];
}

/** Heading that lands directly opposite: sin θ = u / v. Null when the current
 *  is at least as fast as the boat, because then no heading does. */
export function headingToLandOpposite(boat: number, current: number): number | null {
  if (current >= boat) return null;
  return Math.asin(current / boat) / DEG;
}

/** Quickest crossing: point straight across. The current only moves you along
 *  the bank, so it neither helps nor costs. */
export const quickestHeading = (): number => 0;
export const quickestTime = (r: River): number => r.width / r.boat;

/** Heading that lands closest to the point opposite. When the boat is faster
 *  than the current that is the heading that lands on it. When it is slower,
 *  the least downstream drift is at sin θ = v / u, where the ground velocity is
 *  tangent to the circle of all velocities the bow can make. */
export function leastDriftHeading(boat: number, current: number): number {
  if (current < boat) return headingToLandOpposite(boat, current)!;
  return Math.asin(boat / current) / DEG;
}

/** The fraction of time the bow spends crossing: v cos θ out of v. */
export const acrossSpeed = (boat: number, headingDeg: number): number => boat * Math.cos(headingDeg * DEG);

/* ── the umbrella ────────────────────────────────────────────────────────── */

/** The walker and umbrella in the walker's own frame: feet at the origin,
 *  facing +x (the way they walk). */
export interface Walker {
  /** Body width and height, m. */
  bodyW: number;
  bodyH: number;
  /** Where the hand holds the shaft, m. */
  hand: Vec2;
  /** Hand to canopy centre, m. */
  shaft: number;
  /** Half the canopy's width, m. */
  canopyHalf: number;
}

export const WALKER: Walker = { bodyW: 0.36, bodyH: 1.75, hand: [0.1, 1.1], shaft: 0.9, canopyHalf: 0.6 };

/** Canopy centre and its two rims for a tilt in degrees (+ toward the front). */
export function canopy(w: Walker, tiltDeg: number): { centre: Vec2; front: Vec2; back: Vec2 } {
  const t = tiltDeg * DEG;
  const centre: Vec2 = [w.hand[0] + w.shaft * Math.sin(t), w.hand[1] + w.shaft * Math.cos(t)];
  const across: Vec2 = [Math.cos(t), -Math.sin(t)];
  return {
    centre,
    front: [centre[0] + w.canopyHalf * across[0], centre[1] + w.canopyHalf * across[1]],
    back: [centre[0] - w.canopyHalf * across[0], centre[1] - w.canopyHalf * across[1]],
  };
}

/** Rain relative to the walker: v(rain, you) = v(rain, ground) − v(you, ground). */
export const rainRelative = (rain: number, walk: number): Vec2 => [-walk, -rain];

/** The tilt that points the shaft straight into the rain you meet. */
export const rainTiltDeg = (rain: number, walk: number): number => Math.atan2(walk, rain) / DEG;

/** First parameter s ∈ [0, 1] where segment p→q crosses segment a→b, or null. */
function segHit(p: Vec2, q: Vec2, a: Vec2, b: Vec2): number | null {
  const r: Vec2 = [q[0] - p[0], q[1] - p[1]], e: Vec2 = [b[0] - a[0], b[1] - a[1]];
  const den = r[0] * e[1] - r[1] * e[0];
  if (Math.abs(den) < 1e-15) return null;
  const ap: Vec2 = [a[0] - p[0], a[1] - p[1]];
  const s = (ap[0] * e[1] - ap[1] * e[0]) / den;
  const u = (ap[0] * r[1] - ap[1] * r[0]) / den;
  return s >= 0 && s <= 1 && u >= 0 && u <= 1 ? s : null;
}

/** First parameter s ∈ [0, 1] where segment p→q enters the body box, or null. */
function boxHit(p: Vec2, q: Vec2, w: Walker): number | null {
  let lo = 0, hi = 1;
  const box: [number, number][] = [[-w.bodyW / 2, w.bodyW / 2], [0, w.bodyH]];
  for (let k = 0; k < 2; k++) {
    const d = q[k] - p[k];
    if (Math.abs(d) < 1e-15) {
      if (p[k] < box[k][0] || p[k] > box[k][1]) return null;
      continue;
    }
    let a = (box[k][0] - p[k]) / d, b = (box[k][1] - p[k]) / d;
    if (a > b) [a, b] = [b, a];
    lo = Math.max(lo, a); hi = Math.min(hi, b);
    if (lo > hi) return null;
  }
  return lo;
}

export type DropFate = 'canopy' | 'body' | null;

/** What a drop moving from p to q (walker frame) reaches first. */
export function dropFate(w: Walker, tiltDeg: number, p: Vec2, q: Vec2): { fate: DropFate; at: Vec2 | null } {
  const c = canopy(w, tiltDeg);
  const sc = segHit(p, q, c.back, c.front);
  const sb = boxHit(p, q, w);
  if (sc === null && sb === null) return { fate: null, at: null };
  const s = sb === null || (sc !== null && sc <= sb) ? sc! : sb;
  const fate: DropFate = s === sc ? 'canopy' : 'body';
  return { fate, at: [p[0] + s * (q[0] - p[0]), p[1] + s * (q[1] - p[1])] };
}

/** A lattice of drops falling over a strip of ground. Ground frame. */
export interface Rain {
  x: Float64Array;
  y: Float64Array;
  alive: Uint8Array;
  /** Ground y range the drops wrap around in, m. */
  top: number;
  /** Rain speed, m/s, downward. */
  speed: number;
}

export function createRain(opts: { x0: number; x1: number; top: number; dx: number; dy: number; speed: number }): Rain {
  const cols = Math.ceil((opts.x1 - opts.x0) / opts.dx), rows = Math.ceil(opts.top / opts.dy);
  const n = cols * rows;
  const x = new Float64Array(n), y = new Float64Array(n), alive = new Uint8Array(n).fill(1);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i;
    // A fixed low-discrepancy jitter so the lattice does not read as a grid.
    x[k] = opts.x0 + (i + ((j * 0.618034) % 1)) * opts.dx;
    y[k] = (j + ((i * 0.754878 + j * 0.569840) % 1)) * opts.dy;
  }
  return { x, y, alive, top: rows * opts.dy, speed: opts.speed };
}

/** Advance every drop by dt while the walker's feet move from xFrom to xTo.
 *  Returns where drops struck the walker, in the walker's frame. */
export function stepRain(rain: Rain, w: Walker, tiltDeg: number, dt: number, xFrom: number, xTo: number): Vec2[] {
  const hits: Vec2[] = [];
  const dy = rain.speed * dt;
  for (let k = 0; k < rain.x.length; k++) {
    let y0 = rain.y[k];
    let y1 = y0 - dy;
    if (y1 < 0) { y1 += rain.top; y0 = y1 + dy; rain.alive[k] = 1; }
    rain.y[k] = y1;
    if (!rain.alive[k]) continue;
    const { fate, at } = dropFate(w, tiltDeg, [rain.x[k] - xFrom, y0], [rain.x[k] - xTo, y1]);
    if (fate) {
      rain.alive[k] = 0;
      if (fate === 'body') hits.push(at!);
    }
  }
  return hits;
}

export const RAIN_DT = 1 / 240;

export interface Stroll {
  /** Rain speed, m/s. */
  rain: number;
  /** Walking speed, m/s. */
  walk: number;
  /** How long the counted walk lasts, s. */
  duration: number;
  /** Where the walk starts, m. */
  start: number;
  /** The drop lattice. */
  dx: number;
  dy: number;
  top: number;
  /** Ground strip that has rain, m. */
  x0: number;
  x1: number;
}

export const STROLL: Stroll = { rain: 5, walk: 2, duration: 3, start: -0.2, dx: 0.09, dy: 0.3, top: 3.3, x0: -3, x1: 8 };

/** The walker's feet at step k of the walk (k may be negative: the warm-up). */
export const walkerX = (s: Stroll, k: number): number => s.start + s.walk * k * RAIN_DT;

/** Steps of warm-up so every drop in view has already met a walker walking
 *  at this speed: the rain field is in its steady state when counting begins. */
export const warmSteps = (s: Stroll): number => Math.ceil(s.top / s.rain / RAIN_DT) + 1;

export const walkSteps = (s: Stroll): number => Math.round(s.duration / RAIN_DT);

/** The whole counted walk, as the scene runs it. */
export function walkInRain(s: Stroll, tiltDeg: number, w: Walker = WALKER): { wet: number; hits: Vec2[] } {
  const rain = createRain({ x0: s.x0, x1: s.x1, top: s.top, dx: s.dx, dy: s.dy, speed: s.rain });
  for (let k = -warmSteps(s); k < 0; k++) stepRain(rain, w, tiltDeg, RAIN_DT, walkerX(s, k), walkerX(s, k + 1));
  const hits: Vec2[] = [];
  for (let k = 0; k < walkSteps(s); k++) hits.push(...stepRain(rain, w, tiltDeg, RAIN_DT, walkerX(s, k), walkerX(s, k + 1)));
  return { wet: hits.length, hits };
}

/** Tilts (whole degrees) that keep you completely dry on this walk. */
export function dryTilts(s: Stroll, w: Walker = WALKER, from = -30, to = 60): number[] {
  const out: number[] = [];
  for (let t = from; t <= to; t++) if (walkInRain(s, t, w).wet === 0) out.push(t);
  return out;
}
