/**
 * Loudness — University Physics, Chapter 16, lesson 3 ("Ten mowers, ten decibels").
 *
 * Intensity is power through area. A source in the open spreads its power over
 * a sphere, so the intensity falls as 1/r². The decibel level is a logarithm of
 * intensity: it counts factors of ten, so ten equal sources are only 10 dB
 * louder than one. `__tests__/loudness.test.ts` pins each of those claims, and
 * the AddTheMowers and FenceTheSpeaker scenes print only numbers from here.
 *
 * Units are SI: watts, metres, W/m², pascals. Levels are in decibels.
 */
import { RHO_AIR, V_AIR } from './sound.ts';

/* ── the decibel scale ─────────────────────────────────────────────────── */

/** The reference intensity, roughly the faintest 1 kHz tone a young ear hears. */
export const I0 = 1e-12; // W/m²

/** β = 10 log₁₀(I / I₀), in dB. */
export function soundLevel(I: number): number {
  return 10 * Math.log10(I / I0);
}

/** The inverse: I = I₀ · 10^(β/10). */
export function intensityFromLevel(beta: number): number {
  return I0 * 10 ** (beta / 10);
}

/**
 * Sources that are not locked in step (two mowers, two voices, two fans) add
 * their intensities. Their decibels never add.
 */
export function addIncoherent(levels: number[]): number {
  return soundLevel(levels.reduce((sum, b) => sum + intensityFromLevel(b), 0));
}

/** n identical unlocked sources, each reading `beta` alone: β + 10 log₁₀ n. */
export function identicalSources(beta: number, n: number): number {
  return soundLevel(n * intensityFromLevel(beta));
}

/* ── pressure, for the locked-in-step case ─────────────────────────────── */

/** Intensity of a travelling sound wave with pressure amplitude p₀: p₀² / 2ρv. */
export function intensityFromPressure(p0: number, rho = RHO_AIR, v = V_AIR): number {
  return (p0 * p0) / (2 * rho * v);
}

export function pressureFromIntensity(I: number, rho = RHO_AIR, v = V_AIR): number {
  return Math.sqrt(2 * rho * v * I);
}

export interface Tone {
  /** Pressure amplitude, Pa. */
  amp: number;
  /** Frequency, Hz. */
  f: number;
  /** Phase, rad. */
  phase: number;
}

/**
 * The time-averaged ⟨p²⟩ of several tones sounding at one spot, measured by
 * actually adding the pressures sample by sample over `T` seconds. Nothing is
 * assumed about whether they add in step: the cross terms average away for
 * tones at different frequencies and survive for tones locked together.
 */
export function meanSquarePressure(tones: Tone[], T = 1, samples = 40_000): number {
  let sum = 0;
  for (let i = 0; i < samples; i++) {
    const t = ((i + 0.5) / samples) * T;
    let p = 0;
    for (const s of tones) p += s.amp * Math.cos(2 * Math.PI * s.f * t + s.phase);
    sum += p * p;
  }
  return sum / samples;
}

/** Level of the summed tones: intensity ⟨p²⟩/ρv, then β. */
export function levelOfTones(tones: Tone[], T = 1, samples = 40_000, rho = RHO_AIR, v = V_AIR): number {
  return soundLevel(meanSquarePressure(tones, T, samples) / (rho * v));
}

/* ── spreading over a sphere ───────────────────────────────────────────── */

export function sphereArea(r: number): number {
  return 4 * Math.PI * r * r;
}

/** I = P / 4πr²: a point source in the open, power P (W), distance r (m). */
export function intensityAtDistance(P: number, r: number): number {
  return P / sphereArea(r);
}

export function levelAtDistance(P: number, r: number): number {
  return soundLevel(intensityAtDistance(P, r));
}

/** Where the level of a point source of power P falls to `beta`. */
export function distanceForLevel(P: number, beta: number): number {
  return Math.sqrt(P / (4 * Math.PI * intensityFromLevel(beta)));
}

/** How many dB the level falls moving from r₁ out to r₂: 20 log₁₀(r₂/r₁). */
export function levelDrop(r1: number, r2: number): number {
  return 20 * Math.log10(r2 / r1);
}

/* ── the lesson's mowers ───────────────────────────────────────────────── */

/** One mower reads 90 dB at the meter, 2 m away. Its sound power follows. */
export const MOWER = {
  level: 90,
  ring: 2,
  power: sphereArea(2) * intensityFromLevel(90),
  /** Slots around the meter in the AddTheMowers scene. */
  slots: 12,
  /** The graded target in that scene. */
  target: 100,
} as const;

/** The level at the meter with n mowers running around it. Mowers are not
 *  locked in step, so their intensities add. */
export function mowersAtMeter(n: number): number {
  return n > 0 ? identicalSources(MOWER.level, n) : -Infinity;
}

/** The fewest mowers whose sum reaches `beta` at the meter. */
export function mowersForLevel(beta: number): number {
  return Math.ceil(10 ** ((beta - MOWER.level) / 10) - 1e-9);
}

/** A crowd of n mowers, all about r metres from you. */
export function crowdLevel(n: number, r: number): number {
  return levelAtDistance(n * MOWER.power, r);
}

/** The crowds the lesson ranks, listed quietest first. */
export const MOWER_CROWDS = [
  { key: 'ten-20', n: 10, r: 20 },
  { key: 'hundred-40', n: 100, r: 40 },
  { key: 'two-4', n: 2, r: 4 },
  { key: 'one-2', n: 1, r: 2 },
  { key: 'thousand-40', n: 1000, r: 40 },
] as const;

/* ── the lesson's speaker and fence ────────────────────────────────────── */

export const FENCE_SPEAKER = {
  /** Sound power of the speaker, W, sent out evenly in every direction. */
  power: 1,
  /** The neighbours' limit, dB. */
  limit: 80,
  /** Accepted error at the fence, dB. */
  tolerance: 0.3,
  /** Where the fence starts, m. */
  start: 10,
} as const;
