/** Tides: the physics under chapter 13, lesson 3.
 *
 *  A tide is not the Moon's pull. It is the *difference* between the Moon's pull
 *  on a patch of sea and its pull on the Earth as a whole, which falls toward
 *  the Moon (round their common centre) at the centre's rate. That leftover
 *  points away from the Earth on the side facing the Moon *and* on the side
 *  facing away, so there are two bulges and two high tides a day.
 *
 *  Coordinates: Earth-centred, metres, the tide-raising body on the +x axis.
 *  A point on the surface is named by its angle θ from the line to that body.
 *
 *    - `pullAt` — the body's gravitational acceleration at a point (exact).
 *    - `tidalAccel` — pull here minus pull at the Earth's centre (exact).
 *    - `tidalScale` — 2GMR/d³, the leftover under the body, to first order.
 *    - `equilibriumTide` — the height the sea would stand at if it had time to
 *      settle: h = (M/M⊕)(R⁴/d³)·(3cos²θ − 1)/2.
 *    - `highTideInterval`, `cityAngleFromMoon` — a city on the rotating Earth
 *      meets the two bulges every 12.4 hours, not 24.
 *    - `combinedTide`, `tideRangeAt` — the Sun's tide added to the Moon's:
 *      spring tides in line, neap tides at right angles.
 *
 *  Written to be read: plain tuples, the formula visible in each line.
 */

import type { Vec2 } from './vectors.ts';
import { AU, GM_EARTH, GM_SUN, MOON_DISTANCE, MOON_SIDEREAL_PERIOD, R_EARTH } from './orbits.ts';

/* ── constants ─────────────────────────────────────────────────────────── */

/** The Moon's GM, m³/s² (1/81.3 of the Earth's). */
export const GM_MOON = 4.905e12;
/** One turn of the Earth relative to the stars, seconds. */
export const SIDEREAL_DAY = 86164.1;
export const HOUR = 3600;

export interface TideBody {
  name: string;
  GM: number;
  /** Distance from the Earth's centre, metres. */
  d: number;
}

export const MOON: TideBody = { name: 'Moon', GM: GM_MOON, d: MOON_DISTANCE };
export const SUN: TideBody = { name: 'Sun', GM: GM_SUN, d: AU };

/* ── pull and leftover pull ────────────────────────────────────────────── */

/** A point on the Earth's surface, θ radians from the line to the body. */
export function surfacePoint(theta: number, R = R_EARTH): Vec2 {
  return [R * Math.cos(theta), R * Math.sin(theta)];
}

/** The body's gravitational acceleration at p: GM/s², pointing at the body. */
export function pullAt(body: TideBody, p: Vec2): Vec2 {
  const dx = body.d - p[0], dy = -p[1];
  const s = Math.hypot(dx, dy);
  const k = body.GM / (s * s * s);
  return [k * dx, k * dy];
}

/** Pull at the surface point θ minus pull at the Earth's centre: what moves the sea. */
export function tidalAccel(body: TideBody, theta: number, R = R_EARTH): Vec2 {
  const here = pullAt(body, surfacePoint(theta, R));
  const centre = pullAt(body, [0, 0]);
  return [here[0] - centre[0], here[1] - centre[1]];
}

/** The leftover split into "up" (away from the Earth's centre) and "along"
 *  (horizontal, toward increasing θ). */
export function tidalUpAlong(body: TideBody, theta: number, R = R_EARTH): { up: number; along: number } {
  const a = tidalAccel(body, theta, R);
  const up = a[0] * Math.cos(theta) + a[1] * Math.sin(theta);
  const along = -a[0] * Math.sin(theta) + a[1] * Math.cos(theta);
  return { up, along };
}

/** First-order size of the leftover directly under the body: 2GMR/d³. */
export function tidalScale(body: TideBody, R = R_EARTH): number {
  return (2 * body.GM * R) / body.d ** 3;
}

/** Strength of the body's pull at the Earth's centre, GM/d². */
export function pullAtCentre(body: TideBody): number {
  return body.GM / (body.d * body.d);
}

/* ── the height of the sea ─────────────────────────────────────────────── */

/** Equilibrium tide, metres above the average sea level, at angle θ from the body. */
export function equilibriumTide(body: TideBody, theta: number, R = R_EARTH): number {
  const c = Math.cos(theta);
  return (body.GM / GM_EARTH) * (R ** 4 / body.d ** 3) * (3 * c * c - 1) / 2;
}

/** High water minus low water for one body alone: 1.5 × the amplitude. */
export function tideRange(body: TideBody): number {
  return equilibriumTide(body, 0) - equilibriumTide(body, Math.PI / 2);
}

/** Moon and Sun together, at a point at angle φ (from a fixed direction), with
 *  the Moon at angle φm and the Sun at φs. */
export function combinedTide(phi: number, phiMoon: number, phiSun: number): number {
  return equilibriumTide(MOON, phi - phiMoon) + equilibriumTide(SUN, phi - phiSun);
}

/** High water minus low water round the whole equator, for a given Moon–Sun angle. */
export function tideRangeAt(moonSunAngle: number, samples = 720): number {
  let hi = -Infinity, lo = Infinity;
  for (let i = 0; i < samples; i++) {
    const h = combinedTide((2 * Math.PI * i) / samples, moonSunAngle, 0);
    if (h > hi) hi = h;
    if (h < lo) lo = h;
  }
  return hi - lo;
}

/* ── a city on the turning Earth ───────────────────────────────────────── */

const SPIN = (2 * Math.PI) / SIDEREAL_DAY;
const MOON_RATE = (2 * Math.PI) / MOON_SIDEREAL_PERIOD;

/** Angle of the Moon's direction, radians, t seconds after the start (it moves too). */
export function moonAngle(t: number, start = 0): number {
  return start + MOON_RATE * t;
}

/** Angle of a city on the equator, which starts at `start` and turns with the Earth. */
export function cityAngle(t: number, start = 0): number {
  return start + SPIN * t;
}

/** How far round from the Moon the city is, radians, starting directly under it. */
export function cityAngleFromMoon(t: number): number {
  return cityAngle(t) - moonAngle(t);
}

/** Water height at the city, metres, t seconds after it was directly under the Moon. */
export function cityTide(t: number): number {
  return equilibriumTide(MOON, cityAngleFromMoon(t));
}

/** Time between successive high tides: the city gains half a turn on the Moon. */
export function highTideInterval(): number {
  return Math.PI / (SPIN - MOON_RATE);
}
