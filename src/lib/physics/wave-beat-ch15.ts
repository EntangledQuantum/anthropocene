/** Who owns the beat (University Physics, ch. 15, lesson 3).
 *
 *  A long rope with a source at one end and a damper at the other, so nothing
 *  comes back. Whatever the source does, the rope repeats it farther along and
 *  later: the height at x is the source's height x/v seconds ago,
 *
 *      y(x, t) = h(t − x/v),     v = √(F/μ).
 *
 *  That one line is the whole model, and it is exact for a uniform rope with no
 *  reflection (the tests check it against the marched rope in waves.ts). It
 *  says three things at once:
 *
 *    - every bead bobs at the source's rate, whatever the tension: the beat
 *      belongs to the source;
 *    - the crests sit v/f apart, because each beat lays down one crest and the
 *      previous one has run v/f metres in the meantime: v = f λ;
 *    - the rope is a record of the source's past, drawn to the scale v.
 *
 *  The scenes keep a short history of the source (a hand or a motor), find its
 *  crests with a little hysteresis, and place them on the rope with x = v(t − tₖ).
 *
 *  Last, deep-water swell, where the medium stops fixing the speed on its own:
 *  v = gT/2π, so λ = gT²/2π, and v = fλ still holds.
 *
 *  SI units throughout; x along the rope from the source, y sideways, +y up.
 */
import { G, waveSpeed } from './waves.ts';

/* ── the relation ──────────────────────────────────────────────────────── */

/** λ = v / f: the distance one crest runs before the source lays the next. */
export function wavelength(speed: number, freq: number): number {
  return speed / freq;
}

/** The crest spacing a source of rate `freq` makes on a rope (F, μ). */
export function ropeWavelength(tension: number, mu: number, freq: number): number {
  return wavelength(waveSpeed(tension, mu), freq);
}

/** The tension that makes a source of rate `freq` lay crests `lambda` apart:
 *  v = fλ and v = √(F/μ) give F = μ (fλ)². */
export function tensionForWavelength(lambda: number, freq: number, mu: number): number {
  return mu * (freq * lambda) ** 2;
}

/* ── a source and its history ──────────────────────────────────────────── */

/** A motor switched on at s = 0: h(s) = A sin 2πfs, and still before that. */
export function motorHeight(s: number, freq: number, amp: number): number {
  return s < 0 ? 0 : amp * Math.sin(2 * Math.PI * freq * s);
}

/** A recorded source: times in increasing order and the heights at them. */
export interface History { t: number[]; y: number[] }

export const createHistory = (): History => ({ t: [], y: [] });

/** Record one sample, and forget anything older than `keep` seconds. */
export function record(h: History, t: number, y: number, keep = 30): void {
  h.t.push(t);
  h.y.push(y);
  let drop = 0;
  while (drop < h.t.length - 2 && h.t[drop + 1] < t - keep) drop++;
  if (drop) { h.t.splice(0, drop); h.y.splice(0, drop); }
}

/** The source's height at time s, linearly interpolated; 0 before the record. */
export function historyAt(h: History, s: number): number {
  const n = h.t.length;
  if (!n || s < h.t[0]) return 0;
  if (s >= h.t[n - 1]) return h.y[n - 1];
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (h.t[m] <= s) lo = m; else hi = m; }
  const f = (s - h.t[lo]) / (h.t[hi] - h.t[lo] || 1);
  return h.y[lo] + f * (h.y[hi] - h.y[lo]);
}

/** The rope's height: y(x, t) = h(t − x/v). Exact with nothing reflected. */
export function ropeFromSource(source: (s: number) => number, x: number, t: number, speed: number): number {
  return source(t - x / speed);
}

/* ── crests: where the source peaked, and where those peaks are now ─────── */

/**
 * The times at which the source peaked. A crest counts once the source has
 * risen above +`thr` and then fallen below −`thr` again, so a jittery hand
 * makes no false crests; the crest's time is that of the highest sample
 * in between. Interpolated: the peak of a parabola through the three samples
 * around the highest one.
 */
export function crestTimes(h: History, thr: number): number[] {
  const out: number[] = [];
  let up = false, best = -1;
  for (let i = 0; i < h.t.length; i++) {
    const y = h.y[i];
    if (!up) {
      if (y > thr) { up = true; best = i; }
    } else {
      if (y > h.y[best]) best = i;
      if (y < -thr) { out.push(refinePeak(h, best)); up = false; }
    }
  }
  return out;
}

function refinePeak(h: History, i: number): number {
  if (i <= 0 || i >= h.t.length - 1) return h.t[i];
  const [t0, t1, t2] = [h.t[i - 1], h.t[i], h.t[i + 1]];
  const [y0, y1, y2] = [h.y[i - 1], h.y[i], h.y[i + 1]];
  // vertex of the parabola through three (possibly uneven) points
  const d = (t0 - t1) * (t0 - t2) * (t1 - t2);
  if (!d) return t1;
  const a = (t2 * (y1 - y0) + t1 * (y0 - y2) + t0 * (y2 - y1)) / d;
  const b = (t2 * t2 * (y0 - y1) + t1 * t1 * (y2 - y0) + t0 * t0 * (y1 - y2)) / d;
  if (a >= 0) return t1;
  const tv = -b / (2 * a);
  return tv > t0 && tv < t2 ? tv : t1;
}

/** Where the crests made at `times` are on the rope at time `now`: x = v(now − tₖ),
 *  kept if inside [0, length]. Nearest the source first. */
export function crestsOnRope(times: readonly number[], now: number, speed: number, length: number): number[] {
  return times.map((tk) => speed * (now - tk)).filter((x) => x >= 0 && x <= length).sort((a, b) => a - b);
}

/** Distances between neighbouring crests. */
export function gaps(xs: readonly number[]): number[] {
  return xs.slice(1).map((x, i) => x - xs[i]);
}

/** Beats per second from the last `n` crest times (needs at least two). */
export function beatRate(times: readonly number[], n = 3): number | null {
  if (times.length < 2) return null;
  const last = times.slice(-Math.max(2, n));
  return (last.length - 1) / (last[last.length - 1] - last[0]);
}

/* ── out at sea: a medium whose speed depends on the beat ──────────────── */

/** Deep-water swell of period T runs at v = gT/2π. */
export function swellSpeed(period: number, g = G): number {
  return (g * period) / (2 * Math.PI);
}

/** Its crest spacing, λ = vT = gT²/2π. */
export function swellWavelength(period: number, g = G): number {
  return swellSpeed(period, g) * period;
}
