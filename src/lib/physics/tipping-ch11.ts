/** Tipping — Chapter 11, lesson 3, "Over the edge".
 *
 *  A body standing on a base stays up as long as the vertical line through its
 *  centre of gravity lands inside the base. Tilt it over one edge and that line
 *  walks toward the edge; the moment it passes, gravity's turning effect about
 *  the edge changes sign and the body goes over. So the steepest tilt it
 *  survives is set by geometry alone:
 *
 *      tan θ_tip = (distance from CG to the edge, along the base) / (CG height)
 *
 *  Mass cancels, exactly as it does in the slipping angle tan θ_slip = μ_s.
 *  On a tilting floor the two angles race, and whichever is smaller decides
 *  whether the body tips or slides.
 *
 *  Geometry: the pivot is the downhill (or front) bottom edge. "Along" points
 *  from that edge into the base, "normal" points up out of the floor. A block
 *  rotated by φ over its edge has rotated its top toward the downhill side.
 *  θ is the floor's tilt, its downhill side to the left.
 */

import { centerOfMass, type Part, type Vec } from './center-of-mass.ts';
import { G_EARTH } from './dynamics.ts';
import { slipAngle } from './friction.ts';

/* ── a block on its base ───────────────────────────────────────────────── */

export interface Block {
  /** Base width, edge to edge, m. */
  w: number;
  /** Height, m. */
  h: number;
  /** Total mass, kg. */
  m: number;
  /** Height of the centre of gravity above the base, m. */
  cgH: number;
  /** Distance from the pivot edge to the centre of gravity, along the base, m. */
  cgX: number;
  /** Moment of inertia about the pivot edge, kg·m². */
  I: number;
}

/** A uniform box: centre of gravity in the middle. */
export function uniformBlock(w: number, h: number, m: number): Block {
  return { w, h, m, cgH: h / 2, cgX: w / 2, I: (m * (w * w + h * h)) / 3 };
}

/** The steepest tilt a body survives: tan θ = (CG to edge) / (CG height). */
export const tipAngle = (toEdge: number, cgHeight: number): number => Math.atan2(toEdge, cgHeight);

export const blockTipAngle = (b: Block): number => tipAngle(b.cgX, b.cgH);

/** On a floor tilted steadily from level, which happens first, and at what angle. */
export function firstMove(b: Block, muS: number): { kind: 'tip' | 'slide'; angle: number } {
  const tip = blockTipAngle(b), slip = slipAngle(muS);
  return tip < slip ? { kind: 'tip', angle: tip } : { kind: 'slide', angle: slip };
}

/** Centre of gravity relative to the pivot edge, in the floor's frame
 *  [along, normal], after the block has rotated φ over that edge. */
export function cgFromEdge(b: Block, phi: number): Vec {
  const c = Math.cos(phi), s = Math.sin(phi);
  return [b.cgX * c - b.cgH * s, b.cgX * s + b.cgH * c];
}

/** How far past the pivot edge the plumb line from the centre of gravity lands,
 *  measured horizontally, m. Negative: inside the base. Floor tilted by θ. */
export function plumbOffset(b: Block, phi: number, theta = 0): number {
  const [ra, rn] = cgFromEdge(b, phi);
  return rn * Math.sin(theta) - ra * Math.cos(theta);
}

/** Gravity's turning effect about the pivot edge, N·m, positive toward toppling.
 *  It is the weight times the plumb offset: nothing else enters. */
export const edgeTorque = (b: Block, phi: number, theta = 0, g = G_EARTH): number =>
  b.m * g * plumbOffset(b, phi, theta);

/* ── rocking on the edge ───────────────────────────────────────────────── */

export interface RockState {
  /** Rotation over the pivot edge, rad. 0 is flat on its base. */
  phi: number;
  omega: number;
}

export type RockOutcome = 'rest' | 'rocking' | 'back' | 'over';

/** One step of the body pivoting on its edge under gravity. It lands back on its
 *  base at φ = 0 (and stays) or on its face at φ = 90°. */
export function rockStep(s: RockState, b: Block, theta: number, dt: number, g = G_EARTH): RockOutcome {
  if (s.phi >= Math.PI / 2) return 'over';
  const alpha = edgeTorque(b, s.phi, theta, g) / b.I;
  if (s.phi <= 0 && s.omega <= 0 && alpha <= 0) { s.phi = 0; s.omega = 0; return 'rest'; }
  s.omega += alpha * dt;
  s.phi += s.omega * dt;
  if (s.phi <= 0) { s.phi = 0; s.omega = 0; return 'back'; }
  if (s.phi >= Math.PI / 2) { s.phi = Math.PI / 2; s.omega = 0; return 'over'; }
  return 'rocking';
}

/** Let go at φ0 on a level floor and run until it lands. */
export function releaseRun(b: Block, phi0: number, theta = 0, tMax = 20, dt = 1 / 2000): { outcome: 'back' | 'over'; t: number } {
  const s: RockState = { phi: phi0, omega: 0 };
  for (let t = 0; t < tMax; t += dt) {
    const o = rockStep(s, b, theta, dt);
    if (o === 'back' || o === 'rest') return { outcome: 'back', t };
    if (o === 'over') return { outcome: 'over', t };
  }
  return { outcome: s.phi > blockTipAngle(b) ? 'over' : 'back', t: tMax };
}

/** A sliding block on a slope tips only if kinetic friction at its base could
 *  turn it over: μ_k > (CG to edge) / (CG height). */
export const tipsWhileSliding = (b: Block, muK: number): boolean => muK > b.cgX / b.cgH;

/* ── the filing cabinet (BalanceOnEdge) ────────────────────────────────── */

/** A 35 kg empty filing cabinet, 0.5 m deep and 1.3 m tall, seen from the side. */
export const CABINET = { w: 0.5, h: 1.3, m: 35 } as const;

export const cabinetBlock = (): Block => uniformBlock(CABINET.w, CABINET.h, CABINET.m);

/* ── a crate with a heavy load inside (TipOrSlide) ─────────────────────── */

export interface LoadedCrate {
  w: number;
  h: number;
  shellMass: number;
  load: { m: number; h: number };
}

/** A tall crate holding a 40 kg motor that fills its width. */
export const MOTOR_CRATE: LoadedCrate = { w: 0.4, h: 1.2, shellMass: 10, load: { m: 40, h: 0.3 } };

/** Where the load's centre can sit: from resting on the floor of the crate to its lid. */
export const loadRange = (c: LoadedCrate): [number, number] => [c.load.h / 2, c.h - c.load.h / 2];

/** The crate as one block, with the load's centre at height `loadY`. */
export function loadedBlock(c: LoadedCrate, loadY: number): Block {
  const parts: Part[] = [
    { m: c.shellMass, x: c.w / 2, y: c.h / 2 },
    { m: c.load.m, x: c.w / 2, y: loadY },
  ];
  const [cgX, cgH] = centerOfMass(parts);
  const Ishell = (c.shellMass * (c.w * c.w + c.h * c.h)) / 3;
  const Iload = c.load.m * ((c.w * c.w + c.load.h * c.load.h) / 12 + (c.w / 2) ** 2 + loadY * loadY);
  return { w: c.w, h: c.h, m: c.shellMass + c.load.m, cgH, cgX, I: Ishell + Iload };
}

/** The highest the load can sit and the crate still slide before it tips. */
export function highestSlidingLoad(c: LoadedCrate, muS: number): number {
  const cgMax = c.w / 2 / muS;
  return (cgMax * (c.shellMass + c.load.m) - c.shellMass * (c.h / 2)) / c.load.m;
}

/* ── standing up from a chair (StandFromChair) ─────────────────────────── */

/** A 70 kg adult seated, side view, metres; the hip joint is the origin of the
 *  lean. Segment masses are the usual fractions of body mass (head 8 %,
 *  trunk 50 %, arms 10 %, thighs 20 %, shanks 9 %, feet 3 %). Arms hang from
 *  the shoulder. Feet are tucked a little under the knees. */
export const SEATED = {
  mass: 70,
  hip: [0, 0.48] as Vec,
  knee: [0.44, 0.5] as Vec,
  ankle: [0.28, 0.08] as Vec,
  heel: 0.22,
  toe: 0.48,
  trunk: 0.52,
  neck: 0.15,
  arm: 0.6,
  frac: { head: 0.081, trunk: 0.497, arms: 0.1, thighs: 0.2, shanks: 0.093, feet: 0.029 },
} as const;

export interface Pose {
  hip: Vec; knee: Vec; ankle: Vec; shoulder: Vec; head: Vec; hand: Vec;
}

/** The body's joints for a given trunk lean (rad, forward of vertical) and how
 *  far it has risen, u from 0 (seated) to 1 (standing, upright over the feet). */
export function poseAt(lean: number, u = 0): Pose {
  const S = SEATED;
  const ankle = S.ankle;
  const standHip: Vec = [ankle[0], ankle[1] + 0.86];
  const hip: Vec = [S.hip[0] + (standHip[0] - S.hip[0]) * u, S.hip[1] + (standHip[1] - S.hip[1]) * u];
  // knee by two-link reach from the ankle, bending forward
  const thigh = Math.hypot(S.knee[0] - S.hip[0], S.knee[1] - S.hip[1]);
  const shank = Math.hypot(S.knee[0] - ankle[0], S.knee[1] - ankle[1]);
  const dx = hip[0] - ankle[0], dy = hip[1] - ankle[1];
  const d = Math.min(Math.hypot(dx, dy), thigh + shank - 1e-6);
  const a = (shank * shank - thigh * thigh + d * d) / (2 * d);
  const k = Math.sqrt(Math.max(0, shank * shank - a * a));
  const mx = ankle[0] + (a * dx) / d, my = ankle[1] + (a * dy) / d;
  const knee: Vec = [mx + (k * dy) / d, my - (k * dx) / d];
  const l = lean * (1 - u);
  const up: Vec = [Math.sin(l), Math.cos(l)];
  const shoulder: Vec = [hip[0] + S.trunk * up[0], hip[1] + S.trunk * up[1]];
  const head: Vec = [shoulder[0] + S.neck * up[0], shoulder[1] + S.neck * up[1]];
  const hand: Vec = [shoulder[0], shoulder[1] - S.arm];
  return { hip, knee, ankle, shoulder, head, hand };
}

/** The body as parts at a pose, for the centre of gravity. */
export function bodyParts(p: Pose): Part[] {
  const S = SEATED, f = S.frac, M = S.mass;
  const mid = (a: Vec, b: Vec): Vec => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const at = (m: number, v: Vec): Part => ({ m, x: v[0], y: v[1] });
  return [
    at(f.head * M, p.head),
    at(f.trunk * M, mid(p.hip, p.shoulder)),
    at(f.arms * M, mid(p.shoulder, p.hand)),
    at(f.thighs * M, mid(p.hip, p.knee)),
    at(f.shanks * M, mid(p.knee, p.ankle)),
    at(f.feet * M, [(S.heel + S.toe) / 2, 0.04]),
  ];
}

export const seatedCg = (lean: number): Vec => centerOfMass(bodyParts(poseAt(lean)));

/** How far in front of the heels the plumb line from the seated body's centre
 *  of gravity lands, m. Negative: behind the heels, over the chair. */
export const heelMargin = (lean: number): number => seatedCg(lean)[0] - SEATED.heel;

/** Rising slowly, you can leave the seat only with your centre of gravity over your feet. */
export function canStand(lean: number): boolean {
  const x = seatedCg(lean)[0];
  return x >= SEATED.heel && x <= SEATED.toe;
}

/** The least forward lean that puts the centre of gravity over the heels. */
export function leastLeanToStand(): number {
  let lo = 0, hi = Math.PI / 2;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (heelMargin(mid) >= 0) hi = mid; else lo = mid;
  }
  return hi;
}
