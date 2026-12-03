/** Chapter 4, lesson 3: the first law picks the stage.
 *
 *  Three small worlds, each run in the ground frame where Newton's laws hold
 *  as written, and only then looked at from inside a vehicle that speeds up.
 *  Nothing here invents a force to make a picture come out right: the
 *  "backward push" a passenger feels is computed as what the ground-frame
 *  motion looks like from the carriage, and the tests check that it equals
 *  −m·A_frame.
 *
 *    - `dropHistory`:   a ball let go from the ceiling of a carriage that is
 *                       speeding up. Where does it land, seen from inside?
 *    - `pushLineFoot`:  a passenger leaning in a bus that pulls away. Where
 *                       must the floor push so she does not spin?
 *    - `toppleStep`:    what she does when that point is off her feet.
 *    - `strapStep`:     a hanging strap, the bus's own plumb line.
 */
import { G_EARTH } from './dynamics.ts';
import type { Vec2 } from './vectors.ts';

/* ── the carriage and the dropped ball ───────────────────────────────────── */

/** Ground-frame x of a point fixed in a carriage that was at x = 0 moving at
 *  `v0` at t = 0 and speeds up steadily at `a`. */
export function carriageX(t: number, v0: number, a: number): number {
  return v0 * t + 0.5 * a * t * t;
}

/** A ground-frame point seen from the carriage: positions relative to the
 *  clip, which is the carriage's origin. Heights do not change. */
export function toCarriage(p: Vec2, t: number, v0: number, a: number): Vec2 {
  return [p[0] - carriageX(t, v0, a), p[1]];
}

export interface DropSpec {
  /** Height of the clip above the carriage floor, m. */
  h: number;
  /** The carriage's steady acceleration along the track, m/s². */
  a: number;
  /** The carriage's speed at the instant the clip opens, m/s. */
  v0: number;
  g?: number;
  dt?: number;
}

export interface DropSample {
  t: number;
  /** The ball in the ground (platform) frame, clip at release = origin. */
  ground: Vec2;
  /** The clip in the ground frame: where the carriage has got to. */
  clipX: number;
  /** The ball seen from inside the carriage, relative to the clip's foot. */
  inside: Vec2;
}

export interface DropRun {
  samples: DropSample[];
  /** Time to reach the floor, s. */
  tLand: number;
  /** Where it lands, relative to the spot under the clip. Negative = behind. */
  landInside: number;
  /** Where it lands on the ground, from the release point. */
  landGround: number;
  /** The ball's horizontal ground speed at landing, m/s (it should still be v0). */
  vxLand: number;
}

/**
 * The ball is a free particle the moment the clip opens: the only force on it
 * is gravity, straight down. It is integrated in the ground frame with
 * velocity Verlet, then every sample is re-expressed from the carriage.
 * Air drag is ignored; the floor is where y = 0.
 */
export function dropHistory({ h, a, v0, g = G_EARTH, dt = 1 / 1000 }: DropSpec): DropRun {
  let x = 0, y = h, vx = v0, vy = 0, t = 0;
  const ax = 0, ay = -g; // the only force on the ball is the Earth's pull
  const samples: DropSample[] = [];
  const push = () => samples.push({ t, ground: [x, y], clipX: carriageX(t, v0, a), inside: toCarriage([x, y], t, v0, a) });
  push();
  for (let i = 0; i < 1e6; i++) {
    const nx = x + vx * dt + 0.5 * ax * dt * dt;
    const ny = y + vy * dt + 0.5 * ay * dt * dt;
    vx += ax * dt;
    vy += ay * dt;
    if (ny <= 0) {
      // land exactly on the floor: interpolate the crossing inside this step
      const f = y / (y - ny);
      x += (nx - x) * f; y = 0; t += dt * f;
      push();
      break;
    }
    x = nx; y = ny; t += dt;
    push();
  }
  const last = samples[samples.length - 1];
  return { samples, tLand: last.t, landInside: last.inside[0], landGround: last.ground[0], vxLand: vx };
}

/** The closed form the run should reproduce: the carriage gains ½·a·t² on the
 *  ball during a fall of t = √(2h/g), which is a·h/g, whatever its speed. */
export function dropOffset(h: number, a: number, g = G_EARTH): number {
  return -(a * h) / g;
}

/** The acceleration a free body shows from inside a frame accelerating at A:
 *  its true acceleration minus the frame's. */
export function accelerationSeenFrom(aTrue: Vec2, aFrame: Vec2): Vec2 {
  return [aTrue[0] - aFrame[0], aTrue[1] - aFrame[1]];
}

/** The force with no source that F = ma needs inside that frame: −m·A. */
export function frameForce(m: number, aFrame: Vec2): Vec2 {
  return [-m * aFrame[0], -m * aFrame[1]];
}

/** Gravity as it seems from inside a vehicle speeding up at `a`: tilted back
 *  by atan(a/g) and a little stronger. Every plumb line inside agrees. */
export function apparentGravity(a: number, g = G_EARTH): { mag: number; tiltRad: number } {
  return { mag: Math.hypot(a, g), tiltRad: Math.atan2(a, g) };
}

/* ── standing in a bus that pulls away ───────────────────────────────────── */

export interface Stander {
  /** Height of her centre of mass above the floor, m. */
  com: number;
  /** Half the length of her footprint, heel to toe, about the ankle, m. */
  halfFoot: number;
  /** Mass, kg (only scales the forces drawn). */
  mass: number;
}

export const PASSENGER: Stander = { com: 1.0, halfFoot: 0.07, mass: 70 };

/**
 * While the bus speeds up at `a`, the floor must push her feet forward by m·a
 * (grip) and up by m·g. That push has to aim through her centre of mass, or
 * it spins her. Returns where the line through her centre of mass, along the
 * push's direction, meets the floor, measured forward from her ankle. If it
 * lands within her footprint she stands; if not, she topples.
 *
 * `lean` is measured from vertical, positive forward (the way the bus goes).
 */
export function pushLineFoot(lean: number, a: number, p: Stander = PASSENGER, g = G_EARTH): number {
  return p.com * Math.sin(lean) - p.com * Math.cos(lean) * (a / g);
}

export function stands(lean: number, a: number, p: Stander = PASSENGER, g = G_EARTH): boolean {
  return Math.abs(pushLineFoot(lean, a, p, g)) <= p.halfFoot;
}

/** The lean that puts her centre of mass right over the middle of her feet,
 *  along the push: tan θ = a/g. */
export function balanceLean(a: number, g = G_EARTH): number {
  return Math.atan2(a, g);
}

/** The range of leans that keep her standing: θ₀ ± asin(b·cos θ₀ / H). */
export function leanWindow(a: number, p: Stander = PASSENGER, g = G_EARTH): [number, number] {
  const th = balanceLean(a, g);
  const d = Math.asin((p.halfFoot * Math.cos(th)) / p.com);
  return [th - d, th + d];
}

export interface Topple { lean: number; rate: number; fallen: boolean }

/**
 * One step of a passenger who is not standing: a rigid body tipping about the
 * edge of her footprint (toes if the push line lands ahead of it, heels if
 * behind), in the bus frame where gravity seems tilted. Torque about the
 * pivot from the apparent gravity, divided by a rod-like moment of inertia
 * (4/3)·H². Semi-implicit Euler. Stops once she is lying down.
 */
export function toppleStep(s: Topple, a: number, dt: number, p: Stander = PASSENGER, g = G_EARTH): Topple {
  if (s.fallen) return s;
  const foot = pushLineFoot(s.lean, a, p, g);
  if (Math.abs(foot) <= p.halfFoot && Math.abs(s.rate) < 1e-9) return s; // standing
  const pivot = foot > 0 ? p.halfFoot : -p.halfFoot;
  const rx = p.com * Math.sin(s.lean) - pivot;
  const ry = p.com * Math.cos(s.lean);
  const alpha = (g * rx - a * ry) / ((4 / 3) * p.com * p.com);
  const rate = s.rate + alpha * dt;
  const lean = s.lean + rate * dt;
  const fallen = Math.abs(lean) >= (80 * Math.PI) / 180;
  return { lean: fallen ? Math.sign(lean) * (80 * Math.PI) / 180 : lean, rate: fallen ? 0 : rate, fallen };
}

/* ── the strap: a pendulum hanging in the bus ────────────────────────────── */

export interface Strap { angle: number; rate: number }

/**
 * A strap of length `L` hanging from the bus ceiling, angle from straight
 * down, positive forward. In the bus frame it feels gravity and the frame's
 * −m·a, so it settles at atan(a/g) backward. Light damping, semi-implicit Euler.
 */
export function strapStep(s: Strap, a: number, dt: number, L = 0.4, damping = 2.5, g = G_EARTH): Strap {
  const alpha = -(g * Math.sin(s.angle) + a * Math.cos(s.angle)) / L - damping * s.rate;
  const rate = s.rate + alpha * dt;
  return { angle: s.angle + rate * dt, rate };
}
