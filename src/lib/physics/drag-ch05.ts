/** Drag and terminal speed — Chapter 5, "Drag catches up with weight".
 *
 *  Air pushes back on anything moving through it, and for a skydiver, a
 *  raindrop or a ball it pushes back with the square of the speed:
 *
 *      D = ½ ρ C_d A v²
 *
 *  C_d (shape) and A (frontal area) only ever appear together, so everything
 *  here takes their product `cdA`, in m². Weight does not grow with speed and
 *  drag does, so a falling body speeds up until the two are equal and then
 *  stops speeding up. That speed is the terminal speed,
 *
 *      v_t = √(2 m g / (ρ C_d A)),
 *
 *  set by mass per unit of drag area: four times the mass, twice the speed.
 *
 *  Three worlds, all one-dimensional:
 *    · a fall from rest, with the closed form v = v_t tanh(g t / v_t);
 *    · a skydiver who pulls a canopy that takes seconds to deploy and inflate
 *      (down is positive, altitude h above the ground);
 *    · a flyer in a vertical wind tunnel, where the air moves and the body
 *      hangs still (up is positive).
 */

import { G_EARTH } from './dynamics.ts';

/** Sea-level air, kg/m³. */
export const RHO_AIR = 1.2;

/** Drag magnitude, newtons, at speed v through the air. Signed like v, so the
 *  caller subtracts it: drag always points against the motion through the air. */
export function dragForce(v: number, cdA: number, rho = RHO_AIR): number {
  return 0.5 * rho * cdA * v * Math.abs(v);
}

/** The speed at which drag equals weight. */
export function terminalSpeed(mass: number, cdA: number, g = G_EARTH, rho = RHO_AIR): number {
  return Math.sqrt((2 * mass * g) / (rho * cdA));
}

/** The drag area that gives `mass` the terminal speed `vt`. */
export function cdAForTerminal(mass: number, vt: number, g = G_EARTH, rho = RHO_AIR): number {
  return (2 * mass * g) / (rho * vt * vt);
}

/* ── the fall from rest, in closed form ─────────────────────────────────── */

/** Speed after falling for t seconds from rest (quadratic drag). */
export const speedFromRest = (t: number, vt: number, g = G_EARTH): number => vt * Math.tanh((g * t) / vt);

/** Distance fallen after t seconds from rest. */
export const dropFromRest = (t: number, vt: number, g = G_EARTH): number => ((vt * vt) / g) * Math.log(Math.cosh((g * t) / vt));

/** Time to reach the fraction f of terminal speed from rest. The natural
 *  clock is v_t / g: the time gravity alone would take to reach v_t. */
export const timeToFraction = (f: number, vt: number, g = G_EARTH): number => (vt / g) * Math.atanh(f);

/* ── the skydiver ───────────────────────────────────────────────────────── */

export interface Diver { mass: number; /** belly-down drag area, m² */ cdA: number }
/** A ram-air sport canopy does not brake the moment you pull. Real openings
 *  run in two stages, and these are rough, typical values:
 *    · deployment — the pilot chute catches air, drags the bag out, and the
 *      lines unstow to full stretch: about 1.5–2 s, during which the jumper
 *      is still at very nearly free-fall speed and the drag area barely changes;
 *    · inflation — the fabric fills and spreads, held back by the slider so
 *      most of the area arrives late: about 2–3 s.
 *  Together a real opening eats roughly 200–300 m of height. The values below
 *  sit at the slow end of deployment and inflation, and the model's opening
 *  then eats about 200 m (pinned in drag-ch05.test.ts), with a peak braking
 *  near 4 g, also typical of a real sport opening. */
export const DEPLOY_DELAY_S = 2;
export const INFLATE_S = 3;
/** Added area grows as s³ through the inflation (s from 0 to 1): the slider keeps the canopy small until late. */
export const INFLATE_POWER = 3;

export interface Canopy {
  /** fully open drag area, m² */ cdA: number;
  /** seconds from pull to line stretch, drag area unchanged (default DEPLOY_DELAY_S) */ delay?: number;
  /** seconds from line stretch to fully open (default INFLATE_S) */ inflate?: number;
  /** how late in the inflation the area arrives: added area grows as s^power (default INFLATE_POWER) */ power?: number;
}

/** Seconds from the pull until the canopy is fully open. */
export const openingTime = (c: Canopy): number => (c.delay ?? DEPLOY_DELAY_S) + (c.inflate ?? INFLATE_S);

/** Drag area `since` seconds after the pull (negative: not pulled yet). Until
 *  line stretch nothing changes; then the canopy fills slowly at first and fast
 *  at the end: added area grows as s^INFLATE_POWER. */
export function canopyCdA(body: number, canopy: Canopy | null, since: number): number {
  if (!canopy || since < 0) return body;
  const s = Math.min(1, Math.max(0, since - (canopy.delay ?? DEPLOY_DELAY_S)) / (canopy.inflate ?? INFLATE_S));
  return body + (canopy.cdA - body) * s ** (canopy.power ?? INFLATE_POWER);
}

export interface FallState {
  t: number;
  /** altitude, m */
  h: number;
  /** speed, m/s, DOWN positive */
  v: number;
  /** time of the pull, or null */
  pulledAt: number | null;
}

/** Acceleration, down positive: weight down, drag against the motion. */
export function fallAccel(v: number, mass: number, cdA: number, g = G_EARTH, rho = RHO_AIR): number {
  return g - dragForce(v, cdA, rho) / mass;
}

/** One RK4 step of the fall. The drag area depends on time (the canopy
 *  inflating), so each stage evaluates it at its own time. */
export function fallStep(st: FallState, diver: Diver, canopy: Canopy | null, dt: number, g = G_EARTH): void {
  const area = (t: number) => canopyCdA(diver.cdA, canopy, st.pulledAt === null ? -1 : t - st.pulledAt);
  const acc = (t: number, v: number) => fallAccel(v, diver.mass, area(t), g);
  const { t, v } = st;
  const k1v = acc(t, v), k1h = -v;
  const k2v = acc(t + dt / 2, v + (dt / 2) * k1v), k2h = -(v + (dt / 2) * k1v);
  const k3v = acc(t + dt / 2, v + (dt / 2) * k2v), k3h = -(v + (dt / 2) * k2v);
  const k4v = acc(t + dt, v + dt * k3v), k4h = -(v + dt * k3v);
  st.v += (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
  st.h += (dt / 6) * (k1h + 2 * k2h + 2 * k3h + k4h);
  st.t += dt;
}

export interface JumpRun {
  /** Speed at the ground, m/s, or null if the run ended in the air. */
  landingSpeed: number | null;
  /** Altitude at the pull, or null. */
  pullAltitude: number | null;
  /** Largest upward acceleration after the pull, m/s². */
  peakBraking: number;
  trace: { t: number; h: number; v: number }[];
}

/** Fall from h0 at speed v0, pull at altitude `pullAt` (null: never), until
 *  the ground or tEnd. The ground crossing is interpolated within the step. */
export function jump(opts: {
  diver: Diver; canopy?: Canopy | null; h0: number; v0?: number; pullAt?: number | null; tEnd?: number; dt?: number; g?: number;
}): JumpRun {
  const { diver, canopy = null, h0, v0 = 0, pullAt = null, tEnd = 600, dt = 0.002, g = G_EARTH } = opts;
  const st: FallState = { t: 0, h: h0, v: v0, pulledAt: null };
  const trace = [{ t: 0, h: h0, v: v0 }];
  let pullAltitude: number | null = null, peakBraking = 0, n = 0;
  while (st.t < tEnd) {
    if (canopy && pullAt !== null && st.pulledAt === null && st.h <= pullAt) { st.pulledAt = st.t; pullAltitude = st.h; }
    const before = { h: st.h, v: st.v };
    fallStep(st, diver, canopy, dt, g);
    if (st.pulledAt !== null) peakBraking = Math.max(peakBraking, -fallAccel(st.v, diver.mass, canopyCdA(diver.cdA, canopy, st.t - st.pulledAt), g));
    if (st.h <= 0) {
      const f = before.h / (before.h - st.h);
      const landingSpeed = before.v + f * (st.v - before.v);
      trace.push({ t: st.t - dt + f * dt, h: 0, v: landingSpeed });
      return { landingSpeed, pullAltitude, peakBraking, trace };
    }
    if (++n % 25 === 0) trace.push({ t: st.t, h: st.h, v: st.v });
  }
  return { landingSpeed: null, pullAltitude, peakBraking, trace };
}

/** The lowest pull altitude that still lands at or under `limit`, by bisection. */
export function lowestSafePull(diver: Diver, canopy: Canopy, h0: number, v0: number, limit: number): number {
  let lo = 0, hi = h0;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const run = jump({ diver, canopy, h0, v0, pullAt: mid });
    if (run.landingSpeed !== null && run.landingSpeed <= limit) hi = mid; else lo = mid;
  }
  return hi;
}

/* ── the wind tunnel ────────────────────────────────────────────────────── */

/** Acceleration of a flyer in a vertical tunnel, UP positive. The air rises
 *  at `air` m/s and the flyer moves at `vUp`; drag depends on the speed of
 *  the air past the body, which is all a body can feel. */
export function tunnelAccel(mass: number, cdA: number, air: number, vUp: number, g = G_EARTH, rho = RHO_AIR): number {
  return dragForce(air - vUp, cdA, rho) / mass - g;
}

/** Ballast that makes `light` hover in the same air as `heavy`: equal mass per drag area. */
export function beltToMatch(light: Diver, heavy: Diver): number {
  return (heavy.mass * light.cdA) / heavy.cdA - light.mass;
}

/* ── which drag law ─────────────────────────────────────────────────────── */

/** Viscosity of air, Pa·s. */
export const MU_AIR = 1.8e-5;

/** Reynolds number ρ v L / μ: inertia of the air against its stickiness.
 *  Far above 1000, drag is quadratic (everything in this file). Far below 1,
 *  as for a fog droplet, drag is proportional to v (Stokes): D = 6π μ r v. */
export const reynolds = (v: number, size: number, rho = RHO_AIR, mu = MU_AIR): number => (rho * v * size) / mu;

/** Terminal speed of a small water droplet of radius r in the Stokes regime. */
export const stokesTerminal = (r: number, g = G_EARTH, rhoWater = 1000, mu = MU_AIR): number => (2 / 9) * ((rhoWater - RHO_AIR) * g * r * r) / mu;
