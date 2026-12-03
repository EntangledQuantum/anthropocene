/** Moving the axis (University Physics, ch. 9, lesson 3).
 *
 *  A body does not have one moment of inertia. It has one for every axis, and
 *  they are all tied to the one through its centre of mass:
 *
 *      I_pin = I_cm + M d²         (d = distance from the pin to the cm)
 *
 *  Everything here is measured, not quoted. A body is a cloud of small mass
 *  elements in the plane, and I about a pin is Σ m r² over that cloud. The
 *  theorem is then a claim the tests check, not an assumption the scenes use.
 *
 *  Why it holds, in energy: a body spinning at ω about a pin is its centre of
 *  mass riding a circle of radius d at speed ωd, plus the body turning about
 *  its centre of mass at the same ω. The cross term Σ m (r − r_cm) vanishes by
 *  the definition of the centre of mass, so the two lockers just add:
 *
 *      ½ I_pin ω² = ½ M (ωd)² + ½ I_cm ω²
 *
 *  A rolling wheel is the everyday case: at each instant it pivots about its
 *  contact point, a pin through its rim.
 *
 *  Conventions: SI units, the body lies in the xy-plane, axes are along z.
 */

import { TAU, momentOfInertia, rigidVelocity } from './rotation.ts';
import type { Vec2 } from './vectors.ts';

/** A small piece of a body: its mass and where it sits. */
export interface Element { m: number; x: number; y: number }

/** A uniform rectangle of mass M centred on (cx, cy), w along x and h along y,
 *  cut into nx × ny equal cells, each represented at its midpoint. */
export function rectElements(M: number, cx: number, cy: number, w: number, h: number, nx: number, ny: number): Element[] {
  const out: Element[] = [];
  const dm = M / (nx * ny);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      out.push({ m: dm, x: cx - w / 2 + ((i + 0.5) / nx) * w, y: cy - h / 2 + ((j + 0.5) / ny) * h });
    }
  }
  return out;
}

/** A uniform disc of mass M and radius R centred on (cx, cy), cut into nr
 *  rings and nθ sectors; each cell's mass is proportional to its area. */
export function discElements(M: number, R: number, cx = 0, cy = 0, nr = 40, nt = 72): Element[] {
  const out: Element[] = [];
  const sigma = M / (Math.PI * R * R);
  for (let i = 0; i < nr; i++) {
    const r0 = (i / nr) * R, r1 = ((i + 1) / nr) * R;
    const area = (Math.PI * (r1 * r1 - r0 * r0)) / nt;
    const rc = (2 / 3) * (r1 ** 3 - r0 ** 3) / (r1 * r1 - r0 * r0); // centroid radius of a thin ring
    for (let j = 0; j < nt; j++) {
      const a = ((j + 0.5) / nt) * TAU;
      out.push({ m: sigma * area, x: cx + rc * Math.cos(a), y: cy + rc * Math.sin(a) });
    }
  }
  return out;
}

export const totalMass = (els: readonly Element[]): number => els.reduce((s, e) => s + e.m, 0);

export function centreOfMass(els: readonly Element[]): Vec2 {
  const M = totalMass(els);
  let x = 0, y = 0;
  for (const e of els) { x += e.m * e.x; y += e.m * e.y; }
  return [x / M, y / M];
}

/** I about an axis through the point p, perpendicular to the plane: Σ m r². */
export function inertiaAbout(els: readonly Element[], p: Vec2): number {
  let I = 0;
  for (const e of els) { const dx = e.x - p[0], dy = e.y - p[1]; I += e.m * (dx * dx + dy * dy); }
  return I;
}

/** The parallel-axis prediction: I_cm + M d². The tests compare it with the sum. */
export function parallelAxisI(els: readonly Element[], p: Vec2): number {
  const cm = centreOfMass(els);
  const d = Math.hypot(p[0] - cm[0], p[1] - cm[1]);
  return inertiaAbout(els, cm) + totalMass(els) * d * d;
}

/** ½ Σ m v² over the pieces, each moving with the velocity a spin ω about p
 *  gives it, plus a common drift u. The honest kinetic energy. */
export function kineticEnergyOfCloud(els: readonly Element[], p: Vec2, omega: number, u: Vec2 = [0, 0]): number {
  let K = 0;
  for (const e of els) {
    const w = rigidVelocity([e.x - p[0], e.y - p[1]], omega);
    const vx = u[0] + w[0], vy = u[1] + w[1];
    K += 0.5 * e.m * (vx * vx + vy * vy);
  }
  return K;
}

/** How the energy of a body spun at ω about p divides: turning about its own
 *  centre of mass, and carrying that centre round a circle of radius d. */
export function spinSplit(els: readonly Element[], p: Vec2, omega: number) {
  const cm = centreOfMass(els);
  const d = Math.hypot(p[0] - cm[0], p[1] - cm[1]);
  const M = totalMass(els);
  const aboutCm = 0.5 * inertiaAbout(els, cm) * omega * omega;
  const carry = 0.5 * M * (omega * d) ** 2;
  return { total: 0.5 * inertiaAbout(els, p) * omega * omega, aboutCm, carry, d, cmSpeed: omega * d };
}

/* ── the bodies the lesson uses ──────────────────────────────────────────── */

/** A hammer lying on the ice, its centreline along +x from the butt end at
 *  x = 0. Wooden handle 30 cm × 2.4 cm, 120 g; steel head 3.5 cm × 10 cm,
 *  450 g, across the far end. */
export const HAMMER = {
  handle: { M: 0.12, L: 0.3, w: 0.024 },
  head: { M: 0.45, along: 0.035, across: 0.1 },
  /** Turns per second the scene spins it at. */
  rps: 2,
} as const;

export const hammerHeadCentre = HAMMER.handle.L + HAMMER.head.along / 2;
export const hammerLength = HAMMER.handle.L + HAMMER.head.along;

export const hammerElements = (): Element[] => [
  ...rectElements(HAMMER.handle.M, HAMMER.handle.L / 2, 0, HAMMER.handle.L, HAMMER.handle.w, 120, 4),
  ...rectElements(HAMMER.head.M, hammerHeadCentre, 0, HAMMER.head.along, HAMMER.head.across, 14, 40),
];

/** A metre stick, 3 cm wide, 300 g. */
export const STICK = { M: 0.3, L: 1, w: 0.03, rps: 1 } as const;

export const stickElements = (): Element[] => rectElements(STICK.M, STICK.L / 2, 0, STICK.L, STICK.w, 400, 3);

/** A 2 kg steel flywheel, 15 cm in radius, and the motor that spins it:
 *  0.5 W, for as long as the button is held. */
export const FLYWHEEL = { M: 2, R: 0.15, power: 0.5 } as const;

/** Flywheel elements with its centre at (offset, 0), so a pin at the origin
 *  sits `offset` from its centre. */
export const flywheelElements = (offset: number): Element[] => discElements(FLYWHEEL.M, FLYWHEEL.R, offset, 0);

/* ── the motor ───────────────────────────────────────────────────────────── */

/** Spin a body of inertia I reaches on energy E: ½ I ω² = E. */
export const omegaFromEnergy = (I: number, E: number): number => Math.sqrt((2 * Math.max(E, 0)) / I);

/** Energy to spin I at ω. */
export const energyForSpin = (I: number, omega: number): number => 0.5 * I * omega * omega;

/** How long a motor of power P must run to bring I from rest to ω. */
export const motorTime = (I: number, omega: number, P: number): number => energyForSpin(I, omega) / P;

/** Angle turned and spin after the motor has run for time t at power P,
 *  from rest: E = Pt, ω = √(2Pt / I), θ = ∫ω dt = ⅔ √(2P / I) t^{3/2}. */
export function motorSpinUp(I: number, P: number, t: number) {
  const tt = Math.max(t, 0);
  return { energy: P * tt, omega: Math.sqrt((2 * P * tt) / I), angle: (2 / 3) * Math.sqrt((2 * P) / I) * tt ** 1.5 };
}

/* ── the rolling wheel as a rim pin ──────────────────────────────────────── */

/** I of a round body about its contact point: k M R² + M R². */
export const contactPointI = (k: number, M: number, R: number): number => k * M * R * R + M * R * R;

/** Same, from the shape table in rotation.ts. */
export const discContactI = (M: number, R: number): number => momentOfInertia('disc', M, R) + M * R * R;
