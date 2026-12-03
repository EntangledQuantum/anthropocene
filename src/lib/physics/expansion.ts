/** Thermal expansion (University Physics, ch. 17, lesson 3).
 *
 *  Four small pieces, each readable in one sitting:
 *
 *    1. Linear expansion. Every length in a uniformly heated solid grows by
 *       the same fraction: ΔL = α·L·ΔT. The hole in a ring is bounded by a
 *       loop of metal, so it grows by that fraction too. `ringOfBonds` makes
 *       the argument without assuming it: the hole's edge is a closed chain of
 *       bonds, each bond gets longer, so the loop gets bigger.
 *    2. A shrink fit. A steel ring whose bore is smaller than its axle is
 *       heated until the bore clears the axle, slid on, and left to cool,
 *       when it grips. `ringStep` heats it with a torch and lets it cool.
 *    3. A bimetallic strip. Brass bonded to steel: heated, the brass wants to
 *       grow more, so the strip curls with the brass on the outside, toward
 *       the steel. Curvature from Timoshenko (1925).
 *    4. Loosening a stuck joint by heating or chilling the whole of it: the
 *       gap opens only when the outer part's α beats the inner part's.
 *
 *  SI units in the general functions; the shrink fit is in millimetres, as a
 *  fitter's drawing is. Temperatures in °C (only differences matter).
 */
import { MATERIALS } from './heat.ts';

/* ── materials ─────────────────────────────────────────────────────────── */

/** Linear expansion coefficients near room temperature, 1/K. */
export const ALPHA = {
  steel: 12e-6,
  brass: 19e-6,
  aluminium: 23e-6,
  /** Soda-lime glass, as in a jam jar. */
  glass: 9e-6,
} as const;

/** Young's moduli, Pa. Only the bimetal needs them. */
export const YOUNG = {
  steel: 200e9,
  brass: 100e9,
} as const;

export type AlphaId = keyof typeof ALPHA;

/* ── 1. linear expansion ───────────────────────────────────────────────── */

/** ΔL = α·L·ΔT. */
export const lengthChange = (L: number, alpha: number, dT: number): number => alpha * L * dT;

/** The length after heating by dT. */
export const grownLength = (L: number, alpha: number, dT: number): number => L * (1 + alpha * dT);

export type Pt = readonly [number, number];

/** Uniform heating carries every material point away from any fixed point by the factor 1 + αΔT. */
export function expandPoints(points: readonly Pt[], alpha: number, dT: number, about: Pt = [0, 0]): Pt[] {
  const f = 1 + alpha * dT;
  return points.map(([x, y]) => [about[0] + (x - about[0]) * f, about[1] + (y - about[1]) * f] as Pt);
}

/** Shoelace area of a closed polygon. */
export function polygonArea(pts: readonly Pt[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

/**
 * The hole's edge as what it really is: a closed loop of n bonds between
 * neighbouring atoms. Heat lengthens every bond by αΔT; a regular loop of n
 * bonds of length s has radius s / (2 sin(π/n)). Returns the loop's radius
 * before and after.
 */
export function ringOfBonds(radius: number, n: number, alpha: number, dT: number): { before: number; after: number } {
  const s = 2 * radius * Math.sin(Math.PI / n);
  const sHot = grownLength(s, alpha, dT);
  return { before: radius, after: sHot / (2 * Math.sin(Math.PI / n)) };
}

/* ── 2. the shrink fit ─────────────────────────────────────────────────── */

export interface ShrinkFit {
  /** Ring bore and axle diameter at T0, mm. */
  bore: number;
  shaft: number;
  /** The ring's outside diameter at T0, mm. */
  outer: number;
  alpha: number;
  /** Workshop temperature, °C. */
  T0: number;
  /** Clearance the bore needs over the axle to slide on before it cools, mm. */
  play: number;
  /** Hottest the ring may get before its hardened steel softens, °C. */
  Tmax: number;
}

/** A bearing's inner ring and its axle: a 30 µm interference fit. Bearing
 *  makers' rule is to heat a bearing no hotter than 125 °C. */
export const BEARING_FIT: ShrinkFit = {
  bore: 50.0, shaft: 50.03, outer: 70.0, alpha: ALPHA.steel, T0: 20, play: 0.01, Tmax: 125,
};

export const boreAt = (fit: ShrinkFit, T: number): number => grownLength(fit.bore, fit.alpha, T - fit.T0);
export const outerAt = (fit: ShrinkFit, T: number): number => grownLength(fit.outer, fit.alpha, T - fit.T0);
/** Bore minus axle, mm. Negative: the axle is fatter than the hole. */
export const clearanceAt = (fit: ShrinkFit, T: number): number => boreAt(fit, T) - fit.shaft;
/** Interference once the ring is on and back at T0, mm. */
export const gripOf = (fit: ShrinkFit): number => fit.shaft - fit.bore;

/** The ring temperature at which the bore clears the axle by `play`. */
export const temperatureToClear = (fit: ShrinkFit, play = fit.play): number =>
  fit.T0 + (fit.shaft + play - fit.bore) / (fit.alpha * fit.bore);

/** The other way to do the job: chill the axle to T and its diameter, mm. */
export const shaftAt = (fit: ShrinkFit, T: number): number => grownLength(fit.shaft, fit.alpha, T - fit.T0);

export type FitOutcome = 'spoiled' | 'jams' | 'seizes' | 'slides';

/** What happens when you push the ring on, given its temperature now and the hottest it has been. */
export function fitOutcome(fit: ShrinkFit, T: number, hottest: number): FitOutcome {
  if (hottest > fit.Tmax) return 'spoiled';
  const c = clearanceAt(fit, T);
  if (c < 0) return 'jams';
  if (c < fit.play) return 'seizes';
  return 'slides';
}

/** The ring on its heater. */
export interface RingHeater {
  /** Ring mass, kg, and specific heat, J/(kg·K). */
  m: number;
  c: number;
  /** Heater power into the ring, W. */
  P: number;
  /** Cooling time constant in air, s (the scene compresses it). */
  tau: number;
  /** Air temperature, °C. */
  Tair: number;
}

export const BEARING_RING: RingHeater = { m: 0.25, c: MATERIALS.steel.c, P: 3000, tau: 30, Tair: 20 };

/** Heating rate with the heater on and the ring at air temperature, K/s. */
export const heatingRate = (r: RingHeater): number => r.P / (r.m * r.c);

/** One step of dT/dt = P/(mc)·[on] − (T − Tair)/τ, solved exactly over dt. */
export function ringStep(T: number, on: boolean, dt: number, r: RingHeater): number {
  const Tinf = r.Tair + (on ? heatingRate(r) * r.tau : 0);
  return Tinf + (T - Tinf) * Math.exp(-dt / r.tau);
}

/* ── 3. the bimetallic strip ───────────────────────────────────────────── */

export interface Layer { alpha: number; E: number; t: number }

/**
 * Curvature (1/m) of a two-layer strip, straight at the reference
 * temperature, after a uniform change dT. Timoshenko's result:
 *
 *   κ = 6(α₂ − α₁)ΔT(1 + m)² / (h[3(1 + m)² + (1 + mn)(m² + 1/(mn))]),
 *   m = t₁/t₂, n = E₁/E₂, h = t₁ + t₂.
 *
 * Positive κ means the strip curls toward layer 1, which is the side of the
 * metal that expands less when α₂ > α₁.
 */
export function bimetalCurvature(l1: Layer, l2: Layer, dT: number): number {
  const m = l1.t / l2.t, n = l1.E / l2.E, h = l1.t + l2.t;
  return (6 * (l2.alpha - l1.alpha) * dT * (1 + m) ** 2) / (h * (3 * (1 + m) ** 2 + (1 + m * n) * (m * m + 1 / (m * n))));
}

/** A point at arc length s along a strip clamped flat at the origin and
 *  curled with curvature κ toward −y. */
export function stripPoint(kappa: number, s: number): Pt {
  if (Math.abs(kappa) < 1e-12) return [s, 0];
  return [Math.sin(kappa * s) / kappa, -(1 - Math.cos(kappa * s)) / kappa];
}

export interface FireBell {
  L: number;
  /** Layer 1, underneath: the low-expansion metal. */
  under: Layer;
  /** Layer 2, on top. */
  over: Layer;
  T0: number;
  Tring: number;
}

/** A 15 cm brass-on-steel strip, 0.25 mm of each, set to ring at 60 °C. */
export const FIRE_BELL: FireBell = {
  L: 0.15,
  under: { alpha: ALPHA.steel, E: YOUNG.steel, t: 0.25e-3 },
  over: { alpha: ALPHA.brass, E: YOUNG.brass, t: 0.25e-3 },
  T0: 20,
  Tring: 60,
};

/** How far the tip has dropped (m, toward the steel) at temperature T. Negative means it rose. */
export function tipDrop(b: FireBell, T: number): number {
  return -stripPoint(bimetalCurvature(b.under, b.over, T - b.T0), b.L)[1];
}

/** The temperature at which the tip has dropped by `drop` metres; Infinity if it never gets there below Tcap. */
export function temperatureForDrop(b: FireBell, drop: number, Tcap = 400): number {
  if (drop <= 0) return drop === 0 ? b.T0 : Infinity;
  if (tipDrop(b, Tcap) < drop) return Infinity;
  let lo = b.T0, hi = Tcap;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (tipDrop(b, mid) < drop) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/* ── 4. loosening a stuck joint ────────────────────────────────────────── */

/**
 * An outer part (nut, lid, housing) on an inner part (bolt, jar, pin), both
 * of diameter D, brought evenly through dT. Returns the gap that opens, in
 * the units of D: positive loosens, negative grips harder.
 */
export const jointGap = (outer: AlphaId, inner: AlphaId, D: number, dT: number): number =>
  (ALPHA[outer] - ALPHA[inner]) * D * dT;

/** Heat the whole joint, chill it, or neither helps. */
export function loosenBy(outer: AlphaId, inner: AlphaId): 'heat' | 'chill' | 'neither' {
  const g = jointGap(outer, inner, 1, 1);
  return g > 0 ? 'heat' : g < 0 ? 'chill' : 'neither';
}
