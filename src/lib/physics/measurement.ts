/** Chapter 1, lesson 3: a measurement is a value and a width.
 *
 *  Everything the two stopwatch scenes print comes from here, written to be
 *  read. The pendulum is chapter 1's own (language-ch1.ts); this file adds the
 *  thumb on the stopwatch, and the arithmetic of what that thumb does to a
 *  period.
 *
 *    exactPeriod        the true period of the swinging bob, any amplitude
 *    swingsIn           how many whole swings a run covers, counted by eye
 *    thumbTiming        one stopwatch reading: the true interval plus two presses
 *    runSpread          the scatter of a per-swing period timed over N swings
 *    meanAndError       mean, scatter and standard error of a pile of readings
 *    barsApart          do two "mean ± standard error" bars clear each other?
 *    gatherTimings      a seeded stream of one-swing timings for one pendulum
 *
 *  Randomness is seeded (mulberry32), so a scene and its test see the same
 *  thumb.
 */

/* ── a seeded random source ────────────────────────────────────────────── */

/** mulberry32: a small, fast, seedable generator of uniforms in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A standard normal draw (Box–Muller) from a uniform source. */
export function gaussian(rand: () => number): number {
  const u = Math.max(rand(), 1e-12);
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/* ── the pendulum's true period ────────────────────────────────────────────
   T = 4 √(L/g) K(k), k = sin(θ₀/2), and K(k) = π / (2 AGM(1, √(1 − k²))).
   The arithmetic–geometric mean converges in a handful of steps, so this is
   exact to rounding at every amplitude the scenes use.
   ──────────────────────────────────────────────────────────────────────── */

export const G = 9.81;

function agm(a: number, b: number): number {
  for (let i = 0; i < 40 && Math.abs(a - b) > 1e-15 * a; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
  return a;
}

/** Period of a pendulum of length L released from rest at `theta0` radians. */
export function exactPeriod(L: number, theta0: number, g = G): number {
  const k = Math.sin(theta0 / 2);
  return (2 * Math.PI * Math.sqrt(L / g)) / agm(1, Math.sqrt(1 - k * k));
}

/* ── one run on the stopwatch ──────────────────────────────────────────── */

/** Whole swings in a run of `elapsed` seconds, as you would count them by eye:
 *  the nearest whole number. Zero means the run was too short to be a swing. */
export function swingsIn(elapsed: number, period: number): number {
  return Math.max(0, Math.round(elapsed / period));
}

/** The per-swing period a run reports: total time over swings counted. */
export const periodFromRun = (elapsed: number, swings: number): number => elapsed / swings;

/** How far a thumb typically misses the moment it means to press, seconds.
 *  One standard deviation per press, for someone watching the bob and
 *  anticipating it: the scatter, not the slower reaction to a surprise. */
export const THUMB_SPREAD = 0.06;

/** One stopwatch reading of a true interval. Each press misses by its own
 *  gaussian amount; `lag` is a constant extra delay on every Stop (a slow
 *  app, a thumb that always waits to be sure). */
export function thumbTiming(trueInterval: number, rand: () => number, spread = THUMB_SPREAD, lag = 0): number {
  const start = spread * gaussian(rand);
  const stop = spread * gaussian(rand) + lag;
  return trueInterval + stop - start;
}

/** Standard deviation of the per-swing period from timing N swings once.
 *  Two presses, each scattering by `spread`, shared over N swings. */
export const runSpread = (swings: number, spread = THUMB_SPREAD): number => (Math.SQRT2 * spread) / swings;

/* ── a pile of readings ────────────────────────────────────────────────── */

export interface Summary {
  n: number;
  mean: number;
  /** Sample standard deviation: how far one reading typically strays. */
  sd: number;
  /** Standard error, sd / √n: how far the mean typically strays. */
  se: number;
}

export function meanAndError(xs: readonly number[]): Summary {
  const n = xs.length;
  if (n === 0) return { n, mean: NaN, sd: NaN, se: NaN };
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  if (n === 1) return { n, mean, sd: NaN, se: NaN };
  const sd = Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1));
  return { n, mean, sd, se: sd / Math.sqrt(n) };
}

/** Two results drawn as mean ± standard error. They genuinely disagree only
 *  when the bars do not touch. Returns the gap between the bars: positive
 *  when they clear each other, negative (the overlap) when they do not. */
export function barGap(a: Summary, b: Summary): number {
  return Math.abs(a.mean - b.mean) - (a.se + b.se);
}

export const barsApart = (a: Summary, b: Summary): boolean => barGap(a, b) > 0;

/* ── the gather scene's stream ─────────────────────────────────────────── */

export interface GatherSpec {
  /** String length, m. */
  L: number;
  /** Release angle, radians. */
  theta0: number;
  seed: number;
  spread?: number;
  lag?: number;
}

/** `n` one-swing timings of one pendulum, by a thumb with the given spread
 *  and lag. Seeded: the same spec always gives the same readings. */
export function gatherTimings(spec: GatherSpec, n: number): number[] {
  const rand = mulberry32(spec.seed);
  const T = exactPeriod(spec.L, spec.theta0);
  return Array.from({ length: n }, () => thumbTiming(T, rand, spec.spread, spec.lag));
}

/** The smallest number of timings each at which two pendulums' bars first
 *  clear each other, or null if they never do within `max`. */
export function timingsToSeparate(a: GatherSpec, b: GatherSpec, max = 400): number | null {
  const xa = gatherTimings(a, max), xb = gatherTimings(b, max);
  for (let n = 2; n <= max; n++) {
    if (barsApart(meanAndError(xa.slice(0, n)), meanAndError(xb.slice(0, n)))) return n;
  }
  return null;
}

/* ── the lesson's two pendulums ────────────────────────────────────────── */

/** Release angle the lesson's pendulums swing from. */
export const RELEASE = (12 * Math.PI) / 180;

/** Defaults for the gather scene: two strings 3 cm apart. With one timing
 *  scattering by 0.085 s and a real gap of 0.030 s, the bars are expected to
 *  clear each other after roughly 30–40 timings each. The seeds are chosen so
 *  that this run clears at 38 and then stays clear, as most runs eventually do;
 *  a run that separates and rejoins by luck would teach the wrong lesson on a
 *  first viewing. measurement.test.ts pins both facts. */
export const GATHER_A: GatherSpec = { L: 1.0, theta0: RELEASE, seed: 10 };
export const GATHER_B: GatherSpec = { L: 1.03, theta0: RELEASE, seed: 9 };
