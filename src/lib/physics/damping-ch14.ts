/** Chapter 14, lesson 3: how fast a damped oscillator comes to rest.
 *
 *  Two scenes draw and print everything from here:
 *
 *    BounceTheCorner  a car's corner on its spring and shock absorber, pressed
 *                     down and let go. The damper setting decides whether the
 *                     body rings, comes straight back, or creeps.
 *    GrabTheFork      a struck tuning fork ringing down. Light damping takes
 *                     the same fraction of the energy every cycle.
 *
 *  The car is m ẍ + b ẋ + k x = 0, released from rest. The closed forms below
 *  are the exact solutions for the three regimes; the tests check them against
 *  an independent RK4 integration of the same equation, so the scene's motion
 *  is not trusted on its own word.
 */

const TAU = 2 * Math.PI;

/* ── the car corner ─────────────────────────────────────────────────────── */

/** A quarter of a car: 400 kg on a 25.6 kN/m spring, ω₀ = 8 rad/s, about 1.3
 *  bounces a second. The mechanic presses it 6 cm down and lets go. `band` is
 *  what "settled" means: within 2 mm of level for good. `flat` is the largest
 *  rise past level the eye cannot see at this scale (0.5 mm). */
export const CAR = { m: 400, k: 25600, press: 0.06, band: 0.002, flat: 0.0005 } as const;

/** The damping at which the ringing just stops: b_c = 2√(km). */
export const criticalDamping = (k: number = CAR.k, m: number = CAR.m) => 2 * Math.sqrt(k * m);

/** ζ = b / b_c. Below 1 it rings, above 1 it creeps. */
export const dampingRatio = (b: number, k: number = CAR.k, m: number = CAR.m) => b / criticalDamping(k, m);

/** Position and velocity at time t of a body released from rest at x0, for
 *  m ẍ + b ẋ + k x = 0. Exact, in each of the three regimes. */
export function released(b: number, t: number, x0: number = -CAR.press, k: number = CAR.k, m: number = CAR.m) {
  const w0 = Math.sqrt(k / m);
  const beta = b / (2 * m);
  const zeta = beta / w0;
  if (Math.abs(zeta - 1) < 1e-9) {
    const e = Math.exp(-w0 * t);
    return { x: x0 * (1 + w0 * t) * e, v: -x0 * w0 * w0 * t * e };
  }
  if (zeta < 1) {
    const wd = Math.sqrt(w0 * w0 - beta * beta);
    const e = Math.exp(-beta * t), c = Math.cos(wd * t), s = Math.sin(wd * t);
    return { x: x0 * e * (c + (beta / wd) * s), v: -x0 * e * ((w0 * w0) / wd) * s };
  }
  const g = Math.sqrt(beta * beta - w0 * w0);
  const r1 = -beta + g, r2 = -beta - g; // r1 is the slow root
  const e1 = Math.exp(r1 * t), e2 = Math.exp(r2 * t);
  return { x: (x0 * (r2 * e1 - r1 * e2)) / (r2 - r1), v: (x0 * r1 * r2 * (e1 - e2)) / (r2 - r1) };
}

/** The forces on the body beyond the weight its spring already carries at
 *  rest: the spring's extra push −kx and the damper's push −bẋ. */
export function bodyForces(b: number, t: number, x0: number = -CAR.press, k: number = CAR.k, m: number = CAR.m) {
  const { x, v } = released(b, t, x0, k, m);
  return { spring: -k * x, damper: -b * v };
}

const SCAN = { dt: 0.0005, tMax: 40 } as const;

/** Seconds after release until the body stays within `band` of level for good.
 *  Measured by scanning the motion, not from an envelope formula. */
export function settleTime(b: number, x0: number = -CAR.press, band: number = CAR.band, k: number = CAR.k, m: number = CAR.m) {
  let last = 0;
  for (let t = 0; t <= SCAN.tMax; t += SCAN.dt) if (Math.abs(released(b, t, x0, k, m).x) > band) last = t;
  return last;
}

/** How far the body rises past level after release (m, ≥ 0). Zero for b ≥ b_c. */
export function overshoot(b: number, x0: number = -CAR.press, k: number = CAR.k, m: number = CAR.m) {
  let worst = 0;
  for (let t = 0; t <= SCAN.tMax; t += SCAN.dt) worst = Math.max(worst, -Math.sign(x0) * released(b, t, x0, k, m).x);
  return worst;
}

/** How many times the body swings more than `band` past level, either way,
 *  after release. A good shock absorber: none. */
export function bounces(b: number, x0: number = -CAR.press, band: number = CAR.band, k: number = CAR.k, m: number = CAR.m) {
  let n = 0, side = Math.sign(x0);
  for (let t = 0; t <= SCAN.tMax; t += SCAN.dt) {
    const x = released(b, t, x0, k, m).x;
    if (Math.abs(x) > band && Math.sign(x) !== side) { n++; side = Math.sign(x); }
  }
  return n;
}

/** The slowest decay rate in the motion, 1/s. Light damping: β. Heavy damping:
 *  the slow root β − √(β² − ω₀²), which tends to k/b as the damper stiffens:
 *  the spring pushes the body through the damper like a spoon through honey. */
export function slowestRate(b: number, k: number = CAR.k, m: number = CAR.m) {
  const w0 = Math.sqrt(k / m), beta = b / (2 * m);
  return beta <= w0 ? beta : beta - Math.sqrt(beta * beta - w0 * w0);
}

/** Whether a setting passes the scene's test: it never visibly rises past
 *  level, and it settles within `slack` of the critical setting's time. */
export function goodShock(b: number, slack = 1.25) {
  return overshoot(b) <= CAR.flat && settleTime(b) <= slack * settleTime(criticalDamping());
}

/** Period of the ringing, relative to the undamped period: 1/√(1 − ζ²). */
export const ringingStretch = (zeta: number) => 1 / Math.sqrt(1 - zeta * zeta);

/* ── the tuning fork ────────────────────────────────────────────────────── */

/** A steel A-440 fork whose sound energy halves every 1.5 s. Its tine tips
 *  start swinging ±1 mm. */
export const FORK = { f0: 440, halfLife: 1.5, tip: 1.0, span: 6 } as const;

/** β for the fork: energy goes as e^(−2βt), so 2β·halfLife = ln 2. */
export const forkBeta = Math.LN2 / (2 * FORK.halfLife);
export const forkOmega0 = TAU * FORK.f0;
/** The note it actually rings at, rad/s: √(ω₀² − β²). */
export const forkOmegaD = Math.sqrt(forkOmega0 ** 2 - forkBeta ** 2);

/** Q = ω₀ / 2β. */
export const qFactor = (omega0: number, beta: number) => omega0 / (2 * beta);
export const forkQ = qFactor(forkOmega0, forkBeta);

/** Tine-tip displacement (mm) t seconds after the strike. Struck at the
 *  middle of its swing at full speed, so x = A e^(−βt) sin(ω_d t). */
export const forkX = (t: number) => FORK.tip * Math.exp(-forkBeta * t) * Math.sin(forkOmegaD * t);

/** The swing's envelope (mm). */
export const forkEnvelope = (t: number) => FORK.tip * Math.exp(-forkBeta * t);

/** Fraction of the strike's energy left after t seconds. */
export const forkEnergyLeft = (t: number) => Math.exp(-2 * forkBeta * t);

/** Fraction of its energy each cycle keeps from the one before. */
export const keptPerCycle = Math.exp(-2 * forkBeta * (TAU / forkOmegaD));

/** Cycles it takes to lose half the energy. */
export const cyclesToHalf = Math.LN2 / -Math.log(keptPerCycle);

/** Time at which only `fraction` of the energy is left. */
export const forkTimeFor = (fraction: number) => -Math.log(fraction) / (2 * forkBeta);

/** The note, in Hz, measured from the zero crossings of the displacement
 *  between t0 and t1: (crossings − 1) half-cycles over the time they span. */
export function measuredNote(t0: number, t1: number, x: (t: number) => number = forkX) {
  const dt = 1 / (FORK.f0 * 64);
  const times: number[] = [];
  let prev = x(t0);
  for (let t = t0 + dt; t <= t1; t += dt) {
    const cur = x(t);
    if ((prev < 0 && cur >= 0) || (prev > 0 && cur <= 0)) {
      // refine by bisection
      let a = t - dt, bb = t;
      for (let i = 0; i < 40; i++) {
        const mid = (a + bb) / 2;
        if (Math.sign(x(mid)) === Math.sign(x(a))) a = mid; else bb = mid;
      }
      times.push((a + bb) / 2);
    }
    prev = cur;
  }
  if (times.length < 3) return NaN;
  return (times.length - 1) / (2 * (times[times.length - 1] - times[0]));
}

/** Grading window for the grab: a quarter of the energy, give or take. */
export const GRAB = { target: 0.25, tolerance: 0.035 } as const;
export const grabHit = (t: number) => Math.abs(forkEnergyLeft(t) - GRAB.target) <= GRAB.tolerance;
