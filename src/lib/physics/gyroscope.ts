/**
 * Gyroscopes — University Physics, Chapter 10, lesson 3.
 *
 * Everything the HangingWheel and SteerTheAxle scenes print comes from here.
 *
 * The model is a symmetric rigid body (a bicycle wheel on its axle) turning
 * about a fixed point (a swivel hook, or the top of a post). Its state is three
 * vectors, all in world coordinates, z up:
 *
 *   L   the angular momentum about the pivot, kg·m²/s
 *   n   the unit vector along the axle, from the pivot toward the hub
 *   e   a unit vector fixed in the wheel at right angles to n (one spoke)
 *
 * For a symmetric body the angular velocity follows from L and n alone:
 * L = I1 ω⊥ + I3 ω3 n, so ω = L⊥ / I1 + (L·n / I3) n. Then dL/dt = τ, and
 * n and e turn as dn/dt = ω × n, de/dt = ω × e. No Euler angles, so nothing
 * breaks when the axle hangs straight down.
 *
 * That is the whole lesson in one line: dL/dt = τ. Nothing here knows the
 * word "precession". The going-round falls out of the integration, and the
 * tests check that it goes round at Ω = τ / L, in the direction of τ.
 */
import { add3, cross3, dot3, mag3, normalize3, scale3, sub3, type Vec3 } from './vectors.ts';

export const G = 9.81;
export const TWO_PI = 2 * Math.PI;

/* ── the body ───────────────────────────────────────────────────────────── */

export interface Top {
  /** Mass whose weight acts at the hub, kg. Zero for a balanced arm. */
  m: number;
  /** Pivot to hub along the axle, m. */
  r: number;
  /** Rotational inertia about the axle, kg·m². */
  I3: number;
  /** Rotational inertia about any line through the pivot at right angles to the axle, kg·m². */
  I1: number;
  g?: number;
}

/**
 * A bicycle wheel with all its mass in the rim (mass m, radius R), its hub a
 * distance r from the pivot along the axle. I3 = m R²; about a diameter the
 * rim has ½ m R², and the parallel-axis shift to the pivot adds m r².
 */
export function rimWheel(m: number, R: number, r: number): Top {
  return { m, r, I3: m * R * R, I1: 0.5 * m * R * R + m * r * r };
}

/** The wheel in the lesson: 2 kg rim, 0.3 m radius, hub 0.2 m from the hook. */
export const WHEEL = { m: 2, R: 0.3, r: 0.2 } as const;
export const HANGING = rimWheel(WHEEL.m, WHEEL.R, WHEEL.r);

/**
 * The same wheel on a balanced arm: the axle rests on a post at its middle,
 * hub 0.2 m out on one side and a 2 kg counterweight 0.2 m out on the other.
 * You push on the axle's free end, 0.5 m from the post.
 * The two weights twist equally and oppositely, so the net gravity torque is
 * zero (m = 0 here); the counterweight still adds to I1.
 */
export const ARM = { hub: 0.2, counter: 2, push: 0.5, force: 4, spinRev: 8 } as const;
export const BALANCED: Top = {
  m: 0, r: ARM.hub, I3: WHEEL.m * WHEEL.R ** 2,
  I1: 0.5 * WHEEL.m * WHEEL.R ** 2 + WHEEL.m * ARM.hub ** 2 + ARM.counter * ARM.hub ** 2,
};

export const revToRad = (rev: number) => rev * TWO_PI;
export const radToRev = (w: number) => w / TWO_PI;

/* ── the one-line results the lesson names ──────────────────────────────── */

/** Size of gravity's twist on a level axle about the pivot: τ = m g r. */
export function gravityTorqueSize(top: Top): number {
  return top.m * (top.g ?? G) * top.r;
}

/** Spin angular momentum along the axle: L = I3 ω. */
export function spinL(top: Top, w: number): number {
  return top.I3 * w;
}

/**
 * Steady precession rate of a level axle: Ω = τ / L = m g r / (I3 ω), rad/s.
 * For a level axle this is exact (the slow root of the steady-top condition).
 */
export function precessionRate(top: Top, w: number): number {
  return gravityTorqueSize(top) / spinL(top, w);
}

/** Seconds per trip round the pivot. */
export function precessionPeriod(top: Top, w: number): number {
  return TWO_PI / precessionRate(top, w);
}

/** Spin, rad/s, that makes the level wheel go round once in T seconds. */
export function spinForPeriod(top: Top, T: number): number {
  return (gravityTorqueSize(top) * T) / (TWO_PI * top.I3);
}

/* ── torques ────────────────────────────────────────────────────────────── */

/** Gravity's torque about the pivot, weight m g acting at the hub: r n × (0, 0, −m g). */
export function gravityTorque(top: Top, n: Vec3): Vec3 {
  return cross3(scale3(n, top.r), [0, 0, -top.m * (top.g ?? G)]);
}

/** Torque of a force F applied on the axle a distance `arm` from the pivot. */
export function pushTorque(arm: number, n: Vec3, F: Vec3): Vec3 {
  return cross3(scale3(n, arm), F);
}

/* ── the state and its motion ───────────────────────────────────────────── */

export interface Gyro { L: Vec3; n: Vec3; e: Vec3 }

/** Spin component ω3 = L·n / I3. Unchanged by any torque at right angles to the axle. */
export function spinOf(top: Top, s: Gyro): number {
  return dot3(s.L, s.n) / top.I3;
}

/** ω from L and n for a symmetric body: L⊥ / I1 + (L·n / I3) n. */
export function angularVelocity(top: Top, s: Gyro): Vec3 {
  const along = dot3(s.L, s.n);
  const Lperp = sub3(s.L, scale3(s.n, along));
  return add3(scale3(Lperp, 1 / top.I1), scale3(s.n, along / top.I3));
}

/** Any unit vector at right angles to n (for the spoke marker). */
export function perpendicular(n: Vec3): Vec3 {
  const a: Vec3 = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  return normalize3(cross3(cross3(n, a), n));
}

/** A wheel whose axle is held still along n0 while it spins at w: L = I3 w n0. */
export function heldAt(top: Top, n0: Vec3, w: number, e?: Vec3): Gyro {
  const n = normalize3(n0);
  return { L: scale3(n, top.I3 * w), n, e: e ?? perpendicular(n) };
}

/** Axle along azimuth φ (from +x, counter-clockwise seen from above) and elevation β. */
export function axle(phi: number, beta = 0): Vec3 {
  return [Math.cos(beta) * Math.cos(phi), Math.cos(beta) * Math.sin(phi), Math.sin(beta)];
}

/** Azimuth of the axle, rad, counter-clockwise from +x seen from above. */
export const azimuth = (n: Vec3) => Math.atan2(n[1], n[0]);
/** Elevation of the axle above level, rad. */
export const elevation = (n: Vec3) => Math.asin(Math.max(-1, Math.min(1, n[2])));
/** Change of azimuth from a to b, wrapped into (−π, π]. */
export function azimuthStep(a: number, b: number): number {
  let d = b - a;
  while (d > Math.PI) d -= TWO_PI;
  while (d <= -Math.PI) d += TWO_PI;
  return d;
}
/** Angle between two axles, rad. */
export const angleBetween = (a: Vec3, b: Vec3) => Math.acos(Math.max(-1, Math.min(1, dot3(normalize3(a), normalize3(b)))));

/** Extra torque besides gravity, as a function of the current axle. */
export type ExtraTorque = (n: Vec3) => Vec3;

function deriv(top: Top, s: Gyro, extra?: ExtraTorque): Gyro {
  const w = angularVelocity(top, s);
  const tau = extra ? add3(gravityTorque(top, s.n), extra(s.n)) : gravityTorque(top, s.n);
  return { L: tau, n: cross3(w, s.n), e: cross3(w, s.e) };
}

const along = (s: Gyro, d: Gyro, h: number): Gyro => ({
  L: add3(s.L, scale3(d.L, h)), n: add3(s.n, scale3(d.n, h)), e: add3(s.e, scale3(d.e, h)),
});

/** One RK4 step of dL/dt = τ, dn/dt = ω × n, de/dt = ω × e. */
export function gyroStep(top: Top, s: Gyro, dt: number, extra?: ExtraTorque): Gyro {
  const k1 = deriv(top, s, extra);
  const k2 = deriv(top, along(s, k1, dt / 2), extra);
  const k3 = deriv(top, along(s, k2, dt / 2), extra);
  const k4 = deriv(top, along(s, k3, dt), extra);
  const sum = (f: (g: Gyro) => Vec3) =>
    scale3(add3(add3(f(k1), scale3(f(k2), 2)), add3(scale3(f(k3), 2), f(k4))), dt / 6);
  const n = normalize3(add3(s.n, sum((g) => g.n)));
  const eRaw = add3(s.e, sum((g) => g.e));
  const e = normalize3(sub3(eRaw, scale3(n, dot3(eRaw, n))));
  return { L: add3(s.L, sum((g) => g.L)), n, e };
}

/**
 * While your hand holds the axle still and twists the wheel about it with
 * torque `tauHand`, the twist points along L, so L only grows: ω += τ / I3 · dt.
 * The spoke marker turns with the wheel.
 */
export function spinUpHeld(top: Top, s: Gyro, tauHand: number, dt: number): Gyro {
  const w = spinOf(top, s) + (tauHand / top.I3) * dt;
  const a = w * dt;
  const b = cross3(s.n, s.e);
  const e = normalize3(add3(scale3(s.e, Math.cos(a)), scale3(b, Math.sin(a))));
  return { L: scale3(s.n, top.I3 * w), n: s.n, e };
}

/** Torque of a fixed-size push on the axle end, aimed at angle χ round the axle (0 = up, ½π = the way n × up points). */
export function pushDirection(n: Vec3, chi: number): Vec3 {
  const upRaw = sub3([0, 0, 1], scale3(n, n[2]));
  const up = mag3(upRaw) < 1e-9 ? perpendicular(n) : normalize3(upRaw);
  const side = cross3(n, up);
  return add3(scale3(up, Math.cos(chi)), scale3(side, Math.sin(chi)));
}

/** Velocity of the hub, m/s: ω × (r n). */
export function hubVelocity(top: Top, s: Gyro): Vec3 {
  return cross3(angularVelocity(top, s), scale3(s.n, top.r));
}

/* ── whole runs, used by the tests ──────────────────────────────────────── */

export interface ReleaseRun {
  /** Mean rate of going round, rad/s (azimuth change over the run / time). */
  rate: number;
  /** Lowest and highest elevation of the axle during the run, rad. */
  lowest: number;
  highest: number;
  /** Spin ω3 and vertical L at start and end. */
  spin0: number; spin1: number; Lz0: number; Lz1: number;
  /** Mean upward push of the hook over the run, N: m g + m Δv_z / T (Newton's second law for the hub). */
  support: number;
  end: Gyro;
}

/** Hold the axle level along azimuth φ0 with the wheel spinning at w, let go, and run for T seconds. */
export function releaseRun(top: Top, w: number, T: number, phi0 = 0, dt = 1 / 4000): ReleaseRun {
  let s = heldAt(top, axle(phi0), w);
  const spin0 = spinOf(top, s), Lz0 = s.L[2], vz0 = hubVelocity(top, s)[2];
  let phi = 0, prev = azimuth(s.n), lowest = 0, highest = 0;
  const steps = Math.round(T / dt);
  for (let i = 0; i < steps; i++) {
    s = gyroStep(top, s, dt);
    const a = azimuth(s.n);
    phi += azimuthStep(prev, a);
    prev = a;
    const el = elevation(s.n);
    lowest = Math.min(lowest, el); highest = Math.max(highest, el);
  }
  const support = top.m * (top.g ?? G) + (top.m * (hubVelocity(top, s)[2] - vz0)) / T;
  return { rate: phi / T, lowest, highest, spin0, spin1: spinOf(top, s), Lz0, Lz1: s.L[2], support, end: s };
}

/** Push the axle end of a gyroscope with a fixed-size force aimed at χ for T seconds, then let it coast for `coast` seconds. */
export function pushRun(top: Top, s0: Gyro, arm: number, F: number, chi: number, T: number, coast = 0, dt = 1 / 4000) {
  let s = s0;
  const push: ExtraTorque = (n) => pushTorque(arm, n, scale3(pushDirection(n, chi), F));
  for (let i = 0; i < Math.round(T / dt); i++) s = gyroStep(top, s, dt, push);
  const afterPush = s;
  for (let i = 0; i < Math.round(coast / dt); i++) s = gyroStep(top, s, dt);
  return { afterPush, end: s };
}
