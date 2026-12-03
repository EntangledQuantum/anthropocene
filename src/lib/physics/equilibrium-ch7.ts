/** Chapter 7, lesson 3: where a cart can rest, what a nudge does there, and
 *  why every valley floor is a spring.
 *
 *  Three small worlds, all read from the same rule (F = −dU/ds):
 *
 *    1. `bendRail` — a short parabolic rail, h = h₀ + ½κx², with the cart at
 *       its level middle. The cart is in equilibrium for every κ. The sign of
 *       κ (so of U″ = m g κ) decides what a nudge does: a valley turns it
 *       round, a flat rail lets it coast, a crest throws it out.
 *    2. `valleyTrack` — a valley whose walls flatten out higher up (a
 *       Gaussian dip). Near the floor it is a parabola, so a small swing keeps
 *       time with a spring of stiffness k = U″; a big swing does not.
 *    3. The pencil on its tip — a crest in angle. A tilt grows by a factor e
 *       every τ, so balancing ten times better buys only a fixed τ ln 10.
 *
 *  Rails are built the honest way chapter 7 builds them (coaster-ch7.ts): the
 *  cart's coordinate is distance s along the rail, U(s) = m g h(x(s)), and the
 *  shared velocity-Verlet step rolls it. At a level point the curvature along
 *  the rail equals m g h″ exactly, because dx/ds = 1 and d²x/ds² = 0 there.
 */
import { CART_MASS, G, SIM_DT, startAt, stepCart, type CartState, type Track, type TrackShape } from './coaster-ch7.ts';
import type { Landscape } from './landscape.ts';

/* ── any smooth rail as a track in s ──────────────────────────────────── */

/** Build a `Track` (the type every chapter-7 scene draws and rolls) from a
 *  height function and its slope. Same arc-length construction as
 *  `buildTrack` in coaster-ch7.ts, which only takes step-and-ramp shapes. */
export function railTrack(
  id: string,
  h: (x: number) => number,
  dh: (x: number) => number,
  range: [number, number],
  mass = CART_MASS,
  n = 3000,
): Track {
  const [x0, x1] = range;
  const dx = (x1 - x0) / n;
  const f = (x: number) => Math.hypot(1, dh(x));
  const S = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) {
    const a = x0 + (i - 1) * dx;
    S[i] = S[i - 1] + ((f(a) + 4 * f(a + dx / 2) + f(a + dx)) * dx) / 6;
  }
  const length = S[n];
  const sAt = (x: number) => {
    const xc = Math.min(Math.max(x, x0), x1);
    const i = Math.min(Math.floor((xc - x0) / dx), n - 1);
    const a = x0 + i * dx, w = xc - a;
    return S[i] + ((f(a) + 4 * f(a + w / 2) + f(xc)) * w) / 6;
  };
  const xAt = (s: number) => {
    if (s <= 0) return x0;
    if (s >= length) return x1;
    let lo = 0, hi = n;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (S[mid] <= s) lo = mid; else hi = mid;
    }
    let x = x0 + lo * dx + ((s - S[lo]) / (S[lo + 1] - S[lo])) * dx;
    x -= (sAt(x) - s) / f(x);
    x -= (sAt(x) - s) / f(x);
    return x;
  };
  const heightAt = (s: number) => h(xAt(s));
  const angleAt = (s: number) => Math.atan(dh(xAt(s)));
  const land: Landscape = {
    id: `rail:${id}`,
    label: `rail ${id}`,
    U: (s) => mass * G * heightAt(s),
    dU: (s) => mass * G * Math.sin(angleAt(s)),
    domain: [0, length],
    xLabel: 'distance along the rail (m)',
  };
  // The shape record is only read for its x extent by the drawing kit.
  const shape: TrackShape = { id, x: range, h0: h(x0), pieces: [] };
  return { shape, mass, length, h, xAt, sAt, heightAt, angleAt, land };
}

/** U″ along the rail at horizontal position x, J/m², by central difference
 *  of the analytic dU/ds. */
export function curvatureAt(track: Track, x: number, eps = 1e-4): number {
  const s = track.sAt(x);
  return (track.land.dU(s + eps) - track.land.dU(s - eps)) / (2 * eps);
}

/* ── 1. bend the rail ─────────────────────────────────────────────────── */

export const BEND = {
  /** Height of the level middle, m. */
  centre: 0.6,
  /** The rail runs from −half to +half, m. */
  half: 1.0,
  /** The nudge the cart gets, m/s, to the right. */
  nudge: 0.5,
  /** The marks it must stay inside, m either side of the middle. */
  mark: 0.25,
  /** How long the run is watched, s. */
  seconds: 4,
  /** Rail bend h″ the learner may choose, 1/m. */
  range: [-1, 1.5] as [number, number],
  /** |h″| below this counts as flat. */
  flat: 0.02,
};

const bendCache = new Map<string, Track>();
/** The parabolic rail h = centre + ½κx². Cached by κ to the nearest 0.001. */
export function bendRail(kappa: number): Track {
  const key = kappa.toFixed(3);
  let t = bendCache.get(key);
  if (!t) {
    const k = +key;
    t = railTrack(`bend${key}`, (x) => BEND.centre + 0.5 * k * x * x, (x) => k * x, [-BEND.half, BEND.half]);
    bendCache.set(key, t);
  }
  return t;
}

export type RestKind = 'stable' | 'neutral' | 'unstable';

/** Stable, neutral or unstable, from the sign of U″ at the resting point. */
export function restKind(Upp: number, mass = CART_MASS, flatBend = BEND.flat): RestKind {
  const bend = Upp / (mass * G);
  return bend > flatBend ? 'stable' : bend < -flatBend ? 'unstable' : 'neutral';
}

export interface NudgeOutcome {
  kind: RestKind;
  /** Farthest the cart got from the middle, horizontally, m. */
  farthest: number;
  /** First time it passed a mark, s, or null if it never did. */
  crossedAt: number | null;
  /** Speed when it passed the mark, m/s. */
  speedAtMark: number | null;
  /** Did it turn round (velocity reversed) during the run? */
  turned: boolean;
  /** Stayed inside the marks for the whole run: the graded verdict. */
  stayed: boolean;
}

/** Nudge the resting cart and watch for `seconds`. The scene grades on this
 *  run, and plays the same steps. */
export function nudgeRun(kappa: number, seconds = BEND.seconds, nudge = BEND.nudge): NudgeOutcome {
  const track = bendRail(kappa);
  let st: CartState = startAt(track, 0, nudge);
  let farthest = 0, crossedAt: number | null = null, speedAtMark: number | null = null, turned = false;
  while (st.t < seconds - 1e-12) {
    const prev = st;
    st = stepCart(track, st, SIM_DT);
    const x = Math.abs(track.xAt(st.s));
    farthest = Math.max(farthest, x);
    if (crossedAt === null && x > BEND.mark) { crossedAt = st.t; speedAtMark = Math.abs(st.v); }
    if (prev.v > 0 && st.v < 0) turned = true;
    if (st.s <= 0 || st.s >= track.length) break; // reached a buffer
  }
  return {
    kind: restKind(curvatureAt(track, 0)),
    farthest, crossedAt, speedAtMark, turned,
    stayed: crossedAt === null,
  };
}

/** The gentlest valley that keeps the nudged cart inside the marks: found by
 *  bisection on the measured run, not from a formula. */
export function leastBendToHold(): number {
  let lo = 0.0, hi = BEND.range[1];
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (nudgeRun(mid).stayed) hi = mid; else lo = mid;
  }
  return hi;
}

/** On a crest (κ < 0), start at rest a distance `from` off the top and time
 *  how long the departure takes to reach `to`. The e-folding time of the
 *  growth is √(m/|U″|) = 1/√(g|κ|). */
export function departureTime(kappa: number, from: number, to: number, tMax = 20): number | null {
  const track = bendRail(kappa);
  let st: CartState = startAt(track, from);
  const s0 = track.sAt(0);
  const dt = SIM_DT / 2;
  while (st.t < tMax) {
    st = stepCart(track, st, dt);
    if (Math.abs(st.s - s0) >= to) return st.t;
    if (st.s <= 0 || st.s >= track.length) return null;
  }
  return null;
}

/** The e-folding time of departure from an equilibrium with U″ < 0, s. */
export function departureTau(Upp: number, inertia = CART_MASS): number {
  return Math.sqrt(inertia / Math.abs(Upp));
}

/* ── 2. the valley that is a spring near its floor ────────────────────── */

export const VALLEY = {
  /** Height of the floor, m. */
  floor: 0.5,
  /** How far the walls rise before they flatten out, m. */
  depth: 0.7,
  /** Width of the dip, m. */
  width: 0.6,
  range: [-1.3, 1.3] as [number, number],
  /** Release points, horizontal metres from the floor. */
  near: 0.1,
  far: 0.95,
  /** Spring stiffness the learner may choose, N/m. */
  kRange: [10, 100] as [number, number],
  /** Graded: periods agree to within this fraction. */
  tolerance: 0.04,
};

const vh = (x: number) =>
  VALLEY.floor + VALLEY.depth * (1 - Math.exp(-(x * x) / (2 * VALLEY.width ** 2)));
const vdh = (x: number) =>
  ((VALLEY.depth * x) / VALLEY.width ** 2) * Math.exp(-(x * x) / (2 * VALLEY.width ** 2));

let valleyCache: Track | null = null;
export function valleyTrack(): Track {
  if (!valleyCache) valleyCache = railTrack('gaussValley', vh, vdh, VALLEY.range);
  return valleyCache;
}

/** h″ at the floor, 1/m: the rail's bend where the cart rests. */
export function floorBend(): number {
  return VALLEY.depth / VALLEY.width ** 2;
}

/** U″ at the floor, N/m: the stiffness of the spring the floor imitates. */
export function valleyStiffness(mass = CART_MASS): number {
  return mass * G * floorBend();
}

/** Period of a mass on a spring, s. Independent of how far it is pulled. */
export function springPeriod(mass: number, k: number): number {
  return 2 * Math.PI * Math.sqrt(mass / k);
}

/** Position of a spring cart released from rest at x0, at time t. */
export function springX(x0: number, mass: number, k: number, t: number): number {
  return x0 * Math.cos(Math.sqrt(k / mass) * t);
}

/** The small-swing prediction for the valley: 2π √(m / U″). */
export function predictedPeriod(mass = CART_MASS): number {
  return springPeriod(mass, valleyStiffness(mass));
}

/** Release the valley cart from rest at horizontal x0 and time a full swing
 *  between alternate velocity reversals. Measured, not derived. */
export function valleyPeriod(x0: number, track = valleyTrack()): number {
  let st: CartState = startAt(track, x0);
  const crossings: number[] = [];
  const dt = SIM_DT / 2;
  while (st.t < 30 && crossings.length < 3) {
    const prev = st;
    st = stepCart(track, st, dt);
    if (prev.v !== 0 && Math.sign(prev.v) !== Math.sign(st.v) && st.v !== 0) {
      crossings.push(prev.t + (prev.v / (prev.v - st.v)) * dt);
    }
  }
  return crossings.length >= 3 ? crossings[2] - crossings[0] : NaN;
}

const periodCache = new Map<number, number>();
function valleyPeriodCached(x0: number): number {
  let p = periodCache.get(x0);
  if (p === undefined) { p = valleyPeriod(x0); periodCache.set(x0, p); }
  return p;
}

export interface TimeMatch {
  valley: number;
  spring: number;
  /** (spring − valley) / valley. */
  error: number;
  /** How far the spring cart is behind after `swings` valley swings, s
   *  (negative: ahead). */
  lag: number;
  matched: boolean;
}

/** Does a spring of stiffness k keep time with the valley cart released at x0? */
export function timeMatch(k: number, x0: number, swings = 4, mass = CART_MASS): TimeMatch {
  const valley = valleyPeriodCached(x0);
  const spring = springPeriod(mass, k);
  const error = (spring - valley) / valley;
  return { valley, spring, error, lag: swings * (spring - valley), matched: Math.abs(error) <= VALLEY.tolerance };
}

/** Range of whole-number stiffnesses that pass the grade at x0. */
export function passingStiffness(x0: number): [number, number] | null {
  const ok: number[] = [];
  for (let k = VALLEY.kRange[0]; k <= VALLEY.kRange[1]; k++) if (timeMatch(k, x0).matched) ok.push(k);
  return ok.length ? [ok[0], ok[ok.length - 1]] : null;
}

/* ── 3. the pencil on its tip ─────────────────────────────────────────── */

/** A 18 cm pencil, a uniform rod pivoting on its tip, which sits in a dent
 *  and cannot slide. I = mL²/3 about the tip, gravity's torque mg(L/2) sin θ,
 *  so θ″ = (3g / 2L) sin θ. U(θ) = mg(L/2) cos θ is a crest at θ = 0. */
export const PENCIL = { length: 0.18 };

/** Growth rate of a small tilt, 1/s: √(|U″| / I) = √(3g / 2L). */
export function pencilRate(L = PENCIL.length): number {
  return Math.sqrt((3 * G) / (2 * L));
}

/** The pencil's e-folding time, s. */
export function pencilTau(L = PENCIL.length): number {
  return 1 / pencilRate(L);
}

export interface PencilRun {
  /** Samples every `every` seconds of playback: time and tilt (rad). */
  t: number[];
  th: number[];
  /** When it hit the table (θ = 90°), s, or null if it never did in tMax. */
  fall: number | null;
}

/** Let go with the top `offset` metres off-centre (0 = perfectly upright).
 *  Velocity Verlet with a 0.1 ms step; the growth is exponential, so the
 *  step's relative error, not its absolute one, is what matters, and that is
 *  ~1e-6 per e-fold. */
export function pencilRun(offset: number, tMax = 6, L = PENCIL.length, every = 1 / 240): PencilRun {
  const w2 = (3 * G) / (2 * L);
  const dt = 1e-4;
  let th = Math.asin(Math.min(1, offset / L)), om = 0, t = 0;
  const T: number[] = [0], TH: number[] = [th];
  let next = every;
  while (t < tMax) {
    const a0 = w2 * Math.sin(th);
    const thN = th + om * dt + 0.5 * a0 * dt * dt;
    const a1 = w2 * Math.sin(thN);
    const omN = om + 0.5 * (a0 + a1) * dt;
    if (thN >= Math.PI / 2) {
      const f = (Math.PI / 2 - th) / (thN - th);
      const tf = t + f * dt;
      T.push(tf); TH.push(Math.PI / 2);
      return { t: T, th: TH, fall: tf };
    }
    th = thN; om = omN; t += dt;
    if (t >= next) { T.push(t); TH.push(th); next += every; }
  }
  return { t: T, th: TH, fall: null };
}

const fallCache = new Map<number, number | null>();
/** Seconds until the pencil hits the table, or null if it never falls. */
export function fallTime(offset: number): number | null {
  if (!fallCache.has(offset)) fallCache.set(offset, pencilRun(offset, 30).fall);
  return fallCache.get(offset)!;
}

/** The balances the learner chooses between: the top's offset from directly
 *  above the tip, from a centimetre down to an atom. */
export const PENCIL_OFFSETS = [1e-2, 1e-3, 1e-4, 1e-5, 1e-6, 1e-7, 1e-8, 1e-9, 1e-10];

/** A length in metres as a short label: "1 mm", "10 nm", "0.1 nm". */
export function lengthLabel(m: number): string {
  if (m === 0) return '0';
  const units: [number, string][] = [[1, 'm'], [1e-2, 'cm'], [1e-3, 'mm'], [1e-6, 'µm'], [1e-9, 'nm']];
  for (const [u, name] of units) {
    if (m >= u * 0.999 || u === 1e-9) {
      const v = m / u;
      return `${v >= 10 ? v.toFixed(0) : +v.toPrecision(2)} ${name}`;
    }
  }
  return `${m} m`;
}
