/**
 * Chapter 2, lesson 3: a minus sign is a direction, not a brake.
 *
 * Velocity and acceleration are signed numbers on a ruler you chose. The sign
 * says which end of the ruler an arrow points toward. Whether the object
 * speeds up or slows down depends only on whether the two arrows agree, so it
 * survives flipping the ruler, and it holds whether or not a is constant.
 *
 * Used by the AimTheFan and HoldWhileSpeeding scenes. Exact solutions, not
 * stepped: every number the scenes print is evaluated here.
 */

/* ── the test ──────────────────────────────────────────────────────────── */

export type Trend = 'speeding up' | 'slowing down' | 'steady';

/** Speeding up when v and a point the same way, slowing when they disagree. */
export function trend(v: number, a: number, eps = 1e-9): Trend {
  const p = v * a;
  if (p > eps) return 'speeding up';
  if (p < -eps) return 'slowing down';
  return 'steady';
}

/** Rate of change of the speed |v|: d|v|/dt = a · sign(v). */
export const speedRate = (v: number, a: number): number => (v === 0 ? Math.abs(a) : a * Math.sign(v));

/** The same instant read on a ruler turned round: both signs flip. */
export const flipRuler = (r: { x: number; v: number; a: number }) => ({ x: -r.x, v: -r.v, a: -r.a });

/* ── the fan glider: constant a on an air track ────────────────────────── */

export interface FanTrack {
  /** Left and right bumpers, m on the ruler. */
  lo: number;
  hi: number;
  /** Where the glider starts, m. */
  x0: number;
}

export const FAN_TRACK: FanTrack = { lo: -12, hi: 12, x0: 9 };

/** Position and velocity at time t of a glider launched at v0 with fan
 *  acceleration a. The ruler counts up to the right. */
export function fanState(v0: number, a: number, t: number, x0 = FAN_TRACK.x0) {
  return { x: x0 + v0 * t + 0.5 * a * t * t, v: v0 + a * t, a };
}

/** When the velocity passes through zero, or null if it never does after t = 0
 *  (fan off, or fan pushing the way the glider already moves). */
export function turnTime(v0: number, a: number): number | null {
  if (a === 0 || v0 === 0) return v0 === 0 && a !== 0 ? 0 : null;
  const t = -v0 / a;
  return t > 0 ? t : null;
}

/** When the glider first reaches a bumper, or null if it stays on the track
 *  until `tMax`. Solves x(t) = wall for the earliest positive root. */
export function bumperTime(v0: number, a: number, track: FanTrack = FAN_TRACK, tMax = Infinity): { t: number; side: 'left' | 'right' } | null {
  let best: { t: number; side: 'left' | 'right' } | null = null;
  for (const [wall, side] of [[track.lo, 'left'], [track.hi, 'right']] as const) {
    const c = track.x0 - wall; // 0.5 a t² + v0 t + c = 0
    const roots: number[] = [];
    if (Math.abs(a) < 1e-12) { if (v0 !== 0) roots.push(-c / v0); }
    else {
      const disc = v0 * v0 - 2 * a * c;
      if (disc >= 0) { const s = Math.sqrt(disc); roots.push((-v0 - s) / a, (-v0 + s) / a); }
    }
    for (const t of roots) if (t > 1e-9 && t <= tMax && (!best || t < best.t)) best = { t, side };
  }
  return best;
}

/** Everything the AimTheFan scene reports about one run of `duration` s. */
export function fanRun(v0: number, a: number, duration: number, track: FanTrack = FAN_TRACK) {
  const bump = bumperTime(v0, a, track, duration);
  const end = bump ? bump.t : duration;
  const tTurn = turnTime(v0, a);
  const turned = tTurn !== null && tTurn <= end;
  const last = fanState(v0, a, end, track.x0);
  return { end, bump, tTurn: turned ? tTurn : null, endSpeed: Math.abs(last.v), endX: last.x };
}

/* ── the spring glider: a changes, the test does not ───────────────────── */

/** A glider held between two springs, pulled to x = A and released from rest
 *  at t = 0. Simple harmonic motion, exactly: a = −ω² x. */
export function springGlider(A: number, omega: number, t: number) {
  const x = A * Math.cos(omega * t);
  return { x, v: -A * omega * Math.sin(omega * t), a: -omega * omega * x };
}

export interface HoldSample { t: number; held: boolean }

/**
 * Score a learner holding a button "while it is speeding up". `truth(t)` says
 * whether it really was. Times are integrated sample to sample. Agreement is
 * measured outside a `grace` window after every switch of the truth (and after
 * t = 0), so a human reaction time is not counted as a mistake; the reported
 * seconds include everything.
 */
export function holdScore(samples: readonly HoldSample[], truth: (t: number) => boolean, grace = 0.35) {
  let speeding = 0, heldSpeeding = 0, heldSlowing = 0, judged = 0, agreed = 0;
  let lastSwitch = 0, prev = samples.length ? truth(samples[0].t) : false;
  for (let i = 1; i < samples.length; i++) {
    const t0 = samples[i - 1].t, t1 = samples[i].t, dt = t1 - t0;
    if (dt <= 0) continue;
    const mid = (t0 + t1) / 2, real = truth(mid), held = samples[i - 1].held;
    if (real !== prev) { lastSwitch = mid; prev = real; }
    if (real) speeding += dt;
    if (held && real) heldSpeeding += dt;
    if (held && !real) heldSlowing += dt;
    if (mid - lastSwitch >= grace) { judged += dt; if (held === real) agreed += dt; }
  }
  const total = samples.length ? samples[samples.length - 1].t - samples[0].t : 0;
  return { total, speeding, heldSpeeding, heldSlowing, agreement: judged > 0 ? agreed / judged : 0 };
}
