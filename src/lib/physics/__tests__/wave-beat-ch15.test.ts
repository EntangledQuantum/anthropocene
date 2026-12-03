/**
 * Claims made by chapter 15, lesson 3, "The hand keeps the beat", checked
 * against the code the ShakeByHand and TightenTheShakenRope scenes run.
 */
import { describe, expect, it } from 'vitest';
import { createRope, harmonic, ropeDt, stepRope, waveSpeed } from '../waves.ts';
import {
  beatRate, createHistory, crestTimes, crestsOnRope, gaps, historyAt, motorHeight, record,
  ropeFromSource, ropeWavelength, swellSpeed, swellWavelength, tensionForWavelength, wavelength,
} from '../wave-beat-ch15.ts';

/* The lesson's rope: 0.25 kg/m, so 1 N gives 2 m/s. Motor at 1 Hz. */
const MU = 0.25, F0 = 1, FREQ = 1, AMP = 0.15;

/** March the leapfrog rope (exact at Courant 1) with its left end on the motor,
 *  and record one node's height and the rope's final shape. */
function marchedMotor(tension: number, opts: { length?: number; cells?: number; until: number; beadX: number }) {
  const r = createRope({ length: opts.length ?? 40, cells: opts.cells ?? 2000, tension, mu: MU });
  const dt = ropeDt(r);
  const bead = Math.round(opts.beadX / r.dx);
  const hist = createHistory();
  while (r.t < opts.until - 1e-12) {
    stepRope(r, motorHeight(r.t + dt, FREQ, AMP));
    record(hist, r.t, r.y[bead], 1e9);
  }
  return { r, hist };
}

/** Crest positions on a marched rope: local maxima above half the motor's swing. */
function gridCrests(y: Float64Array, dx: number): number[] {
  const xs: number[] = [];
  for (let i = 1; i < y.length - 1; i++) if (y[i] > AMP / 2 && y[i] >= y[i - 1] && y[i] > y[i + 1]) xs.push(i * dx);
  return xs;
}

describe('the source owns the beat', () => {
  it('a bead far down the rope bobs at the motor rate, at 1 N and at four times the tension', () => {
    for (const F of [F0, 4 * F0]) {
      const { hist } = marchedMotor(F, { until: 14, beadX: 10 });
      expect(beatRate(crestTimes(hist, AMP / 3), 6)).toBeCloseTo(FREQ, 3);
    }
  });

  it('unlike the rope’s own notes, which do double with four times the tension', () => {
    const L = 4;
    expect(harmonic(1, L, waveSpeed(4 * F0, MU)) / harmonic(1, L, waveSpeed(F0, MU))).toBeCloseTo(2, 12);
  });
});

describe('the rope sets the stride: v = f λ', () => {
  it('crests on the marched rope sit v/f apart: 2 m at 1 N, 4 m at 4 N, 3 m at 2.25 N', () => {
    for (const [F, lam] of [[1, 2], [4, 4], [2.25, 3]]) {
      expect(ropeWavelength(F, MU, FREQ)).toBeCloseTo(lam, 12);
      const { r } = marchedMotor(F, { until: 8, beadX: 1 });
      const g = gaps(gridCrests(r.y, r.dx));
      expect(g.length).toBeGreaterThanOrEqual(2);
      for (const d of g) expect(Math.abs(d - lam)).toBeLessThanOrEqual(2 * r.dx);
    }
  });

  it('halving the beat doubles the crest spacing at the same tension', () => {
    expect(wavelength(waveSpeed(F0, MU), 0.5)).toBeCloseTo(2 * wavelength(waveSpeed(F0, MU), 1), 12);
  });

  it('the tension for 3 m waves at 1 Hz is 2.25 N, and it round-trips', () => {
    expect(tensionForWavelength(3, FREQ, MU)).toBeCloseTo(2.25, 12);
    for (const lam of [1.3, 2, 4.7]) expect(ropeWavelength(tensionForWavelength(lam, 0.7, MU), MU, 0.7)).toBeCloseTo(lam, 10);
  });
});

describe('the scenes’ model y(x,t) = h(t − x/v)', () => {
  it('matches the marched rope point for point, before anything reflects', () => {
    const F = 2.25, v = waveSpeed(F, MU);
    const { r } = marchedMotor(F, { length: 20, cells: 1000, until: 5, beadX: 1 });
    let worst = 0;
    for (let i = 0; i < r.y.length; i += 7) {
      const x = i * r.dx;
      worst = Math.max(worst, Math.abs(r.y[i] - ropeFromSource((s) => motorHeight(s, FREQ, AMP), x, r.t, v)));
    }
    expect(worst).toBeLessThan(1e-9);
  });

  it('a recorded hand shaken at 0.5 Hz on the 1 N rope leaves crests 4 m apart, and reads 0.5 beats per second', () => {
    const v = waveSpeed(F0, MU), h = createHistory();
    for (let t = 0; t <= 9; t += 1 / 60) record(h, t, 0.25 * Math.sin(2 * Math.PI * 0.5 * t));
    const now = 9;
    const xs = crestsOnRope(crestTimes(h, 0.06), now, v, 10);
    expect(xs.length).toBeGreaterThanOrEqual(2);
    for (const d of gaps(xs)) expect(d).toBeCloseTo(4, 2);
    expect(beatRate(crestTimes(h, 0.06))).toBeCloseTo(0.5, 3);
    // and the rope is that hand's past, drawn to the scale v
    expect(ropeFromSource((s) => historyAt(h, s), 3, now, v)).toBeCloseTo(historyAt(h, now - 1.5), 12);
  });

  it('a jittery hand makes no extra crests: wobbles smaller than the threshold do not count', () => {
    const h = createHistory();
    for (let t = 0; t <= 6; t += 1 / 60) record(h, t, 0.25 * Math.sin(2 * Math.PI * t) + 0.03 * Math.sin(2 * Math.PI * 9 * t));
    expect(crestTimes(h, 0.06).length).toBe(6);
  });

  it('forgets what it no longer needs, and is still before the record starts', () => {
    const h = createHistory();
    for (let t = 0; t <= 40; t += 0.1) record(h, t, 1, 10);
    expect(h.t[0]).toBeGreaterThan(29);
    expect(historyAt(createHistory(), 3)).toBe(0);
  });
});

describe('out at sea', () => {
  it('12 s swell runs at about 18.7 m/s with crests about 225 m apart, and still v = f λ', () => {
    expect(swellSpeed(12)).toBeCloseTo(18.74, 2);
    expect(swellWavelength(12)).toBeCloseTo(224.8, 1);
    expect(swellWavelength(12) / 12).toBeCloseTo(swellSpeed(12), 12);
  });

  it('there, unlike on a rope, a slower beat runs faster: 16 s swell outruns 6 s chop', () => {
    expect(swellSpeed(16) / swellSpeed(6)).toBeCloseTo(16 / 6, 12);
  });
});
