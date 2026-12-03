/** Floating, sinking and hovering as a force budget (University Physics,
 *  ch. 12, lesson 3).
 *
 *  `fluids.ts` already integrates pressure over a body and finds Archimedes'
 *  ρ g V. This file asks the next question: *how much* water does a body push
 *  aside, and so what does it do?
 *
 *    - Afloat, a body sinks until the water it pushes aside weighs as much as
 *      it does: it displaces its own **weight** of water, whatever it is made
 *      of. Cargo carried in a boat counts the same way.
 *    - Sunk, it can push aside no more than its own **volume**. For anything
 *      denser than water that is less than its weight's worth.
 *
 *  That one asymmetry explains the anchor that lowers the pond, the steel
 *  bowl that floats while the ball sinks, the submarine that hovers at any
 *  depth, and the scale under a beaker that reads a stone hanging on a string.
 *
 *  SI units, y up. Masses in kg, volumes in m³.
 */
import { G, RHO_WATER, sphericalCap, type Barge } from './fluids.ts';

export const RHO_STEEL = 7850;
export const RHO_LEAD = 11_340;
export const RHO_GRANITE = 2700;
export const RHO_BRICK = 1900;
export const RHO_ICE = 917;

/* ── 1. what a body pushes aside ───────────────────────────────────────── */

/** Water pushed aside by a body left alone in the water: its weight's worth
 *  if it floats, its own volume if it sinks. */
export function displacedVolume(mass: number, rhoBody: number, rhoFluid = RHO_WATER): number {
  return rhoBody < rhoFluid ? mass / rhoFluid : mass / rhoBody;
}

/** Water pushed aside on a body's account while it rides in a floating boat:
 *  the boat sinks deeper by exactly its weight's worth, whatever it is. */
export const carriedVolume = (mass: number, rhoFluid = RHO_WATER): number => mass / rhoFluid;

/**
 * How far the level of a pond with vertical sides moves when a body is
 * heaved from a floating boat into the water. Negative: the pond falls.
 * Hauling it back up from the bottom is the same change with the sign flipped.
 */
export function overboardLevelChange(mass: number, rhoBody: number, pondArea: number, rhoFluid = RHO_WATER): number {
  return (displacedVolume(mass, rhoBody, rhoFluid) - carriedVolume(mass, rhoFluid)) / pondArea;
}

/* ── 2. a model boat and its anchor in a glass tank ─────────────────────── */

export interface Tank {
  /** Inside length along the page and width into it, m. */
  length: number;
  width: number;
  /** Volume of water poured in, m³. */
  water: number;
}

export type AnchorPlace = 'aboard' | 'air' | 'water';

/**
 * The tank's level with a boat floating at `draft` and an anchor of volume
 * `anchorVolume` somewhere. The level is the water plus everything below the
 * surface, spread over the tank's floor. The boat's draft already carries the
 * anchor's weight while it is aboard; in the air it adds nothing; in the water
 * it adds its own volume.
 */
export function tankLevel(t: Tank, boat: Barge, draft: number, anchorVolume: number, place: AnchorPlace): number {
  const hull = boat.length * boat.beam * Math.min(Math.max(draft, 0), boat.height);
  return (t.water + hull + (place === 'water' ? anchorVolume : 0)) / (t.length * t.width);
}

/* ── 3. a steel bowl ───────────────────────────────────────────────────── */

/** Radius of a solid ball of the given mass. */
export const ballRadius = (mass: number, rho = RHO_STEEL): number => Math.cbrt((3 * mass) / (4 * Math.PI * rho));

/** Outer radius of the thickest bowl: a solid half-ball of the steel. */
export const solidDomeRadius = (mass: number, rho = RHO_STEEL): number => Math.cbrt((3 * mass) / (2 * Math.PI * rho));

/** Inner radius of a hemispherical shell of outer radius R made from `mass`
 *  of steel: beating it wider makes the wall thinner. */
export function bowlInnerRadius(mass: number, R: number, rho = RHO_STEEL): number {
  const inner3 = R ** 3 - (3 * mass) / (2 * Math.PI * rho);
  return inner3 > 0 ? Math.cbrt(inner3) : 0;
}

/** Mass of water a hemispherical bowl of outer radius R pushes aside with
 *  the water up to its rim: the most it can ever float. */
export const bowlCapacity = (R: number, rhoFluid = RHO_WATER): number => rhoFluid * ((2 * Math.PI) / 3) * R ** 3;

/** The narrowest bowl that floats: its capacity equals the steel. */
export const smallestFloatingBowl = (mass: number, rhoFluid = RHO_WATER): number =>
  Math.cbrt((3 * mass) / (2 * Math.PI * rhoFluid));

/**
 * How deep a hemispherical bowl of outer radius R and total mass `mass`
 * floats, rim up: the depth d at which the spherical cap below the waterline
 * holds the mass's worth of water. Null if even full to the rim it cannot,
 * in which case the water pours over the rim and it sinks.
 */
export function bowlDraft(mass: number, R: number, rhoFluid = RHO_WATER): number | null {
  const need = mass / rhoFluid;
  if (sphericalCap(R, R) < need) return null;
  let lo = 0, hi = R;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (sphericalCap(R, mid) < need) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/* ── 4. a model submarine ──────────────────────────────────────────────── */

export interface Sub {
  /** Sealed box hull: length, height, beam, m. */
  length: number;
  height: number;
  beam: number;
  /** Hull and machinery, kg, without ballast. */
  hullMass: number;
}

export const subVolume = (s: Sub): number => s.length * s.height * s.beam;

/** Ballast water that makes the sub weigh exactly what the water it pushes
 *  aside weighs once it is under. */
export const neutralBallast = (s: Sub, rhoFluid = RHO_WATER): number => rhoFluid * subVolume(s) - s.hullMass;

/** Upward push of the water with the top of the hull `top` below the surface
 *  (negative: that far above it). It stops growing once the hull is under. */
export function subBuoyancy(s: Sub, top: number, rhoFluid = RHO_WATER, g = G): number {
  const wet = Math.min(Math.max(top + s.height, 0), s.height);
  return rhoFluid * g * s.length * s.beam * wet;
}

export interface Dive {
  /** Depth of the top of the hull below the surface, m. */
  top: number;
  /** Downward speed, m/s. */
  v: number;
}

/** Quadratic drag on the hull's flat underside (C_d ≈ 1) plus a small linear
 *  term for the slow creep near balance. */
export const SUB_CD = 1.0;
export const SUB_LINEAR_DRAG = 6; // kg/s

/** Net downward force: weight, minus the water's push, minus drag. */
export function subNetForce(s: Sub, ballast: number, d: Dive, rhoFluid = RHO_WATER, g = G): number {
  const drag = 0.5 * rhoFluid * SUB_CD * s.length * s.beam * d.v * Math.abs(d.v) + SUB_LINEAR_DRAG * d.v;
  return (s.hullMass + ballast) * g - subBuoyancy(s, d.top, rhoFluid, g) - drag;
}

/** One semi-implicit Euler step; the floor of the tank at `floor` metres
 *  below the surface stops it. */
export function diveStep(s: Sub, ballast: number, d: Dive, dt: number, floor: number, rhoFluid = RHO_WATER, g = G): Dive {
  const m = s.hullMass + ballast;
  let v = d.v + (subNetForce(s, ballast, d, rhoFluid, g) / m) * dt;
  let top = d.top + v * dt;
  if (top > floor - s.height) { top = floor - s.height; v = Math.min(v, 0); }
  return { top, v };
}

/** Steady sinking speed (negative: rising) once drag balances the imbalance,
 *  for a hull that is fully under. */
export function driftSpeed(s: Sub, ballast: number, rhoFluid = RHO_WATER, g = G): number {
  const F = (s.hullMass + ballast) * g - rhoFluid * g * subVolume(s);
  const a = 0.5 * rhoFluid * SUB_CD * s.length * s.beam, b = SUB_LINEAR_DRAG;
  const v = (-b + Math.sqrt(b * b + 4 * a * Math.abs(F))) / (2 * a);
  return Math.sign(F) * v;
}

/* ── 5. a stone lowered into a beaker on a scale ───────────────────────── */

export interface Beaker {
  /** Inside floor area, m², and the water in it, m³. */
  area: number;
  water: number;
  /** The empty glass, kg. */
  glass: number;
}

export interface Stone {
  mass: number;
  /** An upright prism: its volume and height, m³ and m. */
  volume: number;
  height: number;
}

/**
 * The beaker's water level and the stone's submerged volume with the
 * stone's bottom at `bottom` above the beaker floor. The stone raises the
 * level as it goes in, which pushes more of it under, so solve both at once:
 * level·A = water + a·clamp(level − bottom, 0, H).
 */
export function beakerLevel(b: Beaker, st: Stone, bottom: number) {
  const a = st.volume / st.height;
  const dry = b.water / b.area;
  if (dry <= bottom) return { level: dry, submerged: 0 };
  const full = (b.water + st.volume) / b.area;
  if (full >= bottom + st.height) return { level: full, submerged: st.volume };
  const level = (b.water - a * bottom) / (b.area - a);
  return { level, submerged: a * (level - bottom) };
}

/**
 * What the two scales read, in kilograms: the spring scale holding the stone,
 * and the kitchen scale under the beaker. The water pushes the stone up with
 * ρ g V_sub, so the stone pushes the water down just as hard, and the beaker
 * passes that on to the scale beneath it.
 */
export function scaleReadings(b: Beaker, st: Stone, bottom: number, rhoFluid = RHO_WATER) {
  const { level, submerged } = beakerLevel(b, st, bottom);
  const lift = rhoFluid * submerged;
  return { level, submerged, spring: st.mass - lift, kitchen: b.glass + rhoFluid * b.water + lift };
}

/* ── the lesson's set-ups, shared by its scenes and pinned by its tests ── */

/** The opening scene: a model boat carrying a steel anchor in a glass tank. */
export const ANCHOR_TANK: Tank = { length: 0.4, width: 0.2, water: 0.0115 };
export const ANCHOR_BOAT: Barge = { length: 0.16, beam: 0.1, height: 0.06, mass: 0.1 };
export const ANCHOR_MASS = 0.4;

/** Two kilograms of steel, as a ball or beaten into a bowl. */
export const BOWL_STEEL = 2.0;

/** A model submarine: a sealed 6-litre box with 4 kg of hull and machinery. */
export const MODEL_SUB: Sub = { length: 0.5, height: 0.12, beam: 0.1, hullMass: 4.0 };
export const SUB_TANK_DEPTH = 0.7;

/** A granite block on a spring scale over a beaker on a kitchen scale. */
export const SCALE_BEAKER: Beaker = { area: 0.014, water: 0.0016, glass: 0.4 };
export const GRANITE_BLOCK: Stone = { mass: RHO_GRANITE * 0.0005, volume: 0.0005, height: 0.125 };

/** The pond of the closing ranking: 10 m² of surface, 20 kg heaved each time. */
export const RANK_POND = 10;
export const RANK_MASS = 20;
