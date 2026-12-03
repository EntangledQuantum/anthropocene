import { describe, expect, it } from 'vitest';
import {
  barGap, barsApart, exactPeriod, G, GATHER_A, GATHER_B, gatherTimings, meanAndError, mulberry32,
  periodFromRun, RELEASE, runSpread, swingsIn, THUMB_SPREAD, thumbTiming, timingsToSeparate,
} from '../measurement.ts';
import { measurePeriods } from '../language-ch1.ts';

const sd = (xs: number[]) => meanAndError(xs).sd;

/** Many runs of timing N swings once, as per-swing periods. */
function runs(N: number, trials: number, seed: number, T: number): number[] {
  const rand = mulberry32(seed);
  return Array.from({ length: trials }, () => periodFromRun(thumbTiming(N * T, rand), N));
}

describe('the pendulum the lesson times', () => {
  it('exactPeriod agrees with integrating the swing (chapter 1 pendulum)', () => {
    const T = exactPeriod(1, RELEASE);
    const measured = measurePeriods(RELEASE, { L: 1, g: G, m: 1 }, 7);
    for (const p of measured) expect(p).toBeCloseTo(T, 4);
  });

  it('tends to 2π√(L/g) at small amplitude, and is a little longer at 12°', () => {
    const small = 2 * Math.PI * Math.sqrt(1 / G);
    expect(exactPeriod(1, 1e-6)).toBeCloseTo(small, 10);
    const T = exactPeriod(1, RELEASE);
    expect(T).toBeGreaterThan(small);
    expect(T / small - 1).toBeCloseTo(RELEASE ** 2 / 16, 4);
  });

  it('counts swings by eye: the nearest whole number', () => {
    const T = exactPeriod(1, RELEASE);
    expect(swingsIn(10 * T + 0.2, T)).toBe(10);
    expect(swingsIn(10 * T - 0.2, T)).toBe(10);
    expect(swingsIn(0.3 * T, T)).toBe(0);
  });
});

describe('timing many swings at once (the opening bet)', () => {
  const T = exactPeriod(1, RELEASE);

  it('the thumb error is in the two presses only, so N swings divide it by N', () => {
    const s1 = sd(runs(1, 40000, 1, T));
    const s10 = sd(runs(10, 40000, 2, T));
    expect(s1).toBeCloseTo(runSpread(1), 3);
    expect(s10).toBeCloseTo(runSpread(10), 4);
    expect(s1 / s10).toBeGreaterThan(9.5);
    expect(s1 / s10).toBeLessThan(10.5);
  });

  it('timing more swings does not bias the period', () => {
    expect(meanAndError(runs(10, 40000, 3, T)).mean).toBeCloseTo(T, 3);
  });

  it('within 0.02 s: about one try in five for one swing, nearly always for ten', () => {
    const hit = (xs: number[]) => xs.filter((p) => Math.abs(p - T) <= 0.02).length / xs.length;
    const one = hit(runs(1, 20000, 4, T));
    const ten = hit(runs(10, 20000, 5, T));
    expect(one).toBeGreaterThan(0.1);
    expect(one).toBeLessThan(0.3);
    expect(ten).toBeGreaterThan(0.97);
  });
});

describe('averaging separate timings', () => {
  const T = exactPeriod(1, RELEASE);

  it('the spread of a mean falls as 1/√n: four times the timings halve it', () => {
    const rand = mulberry32(7);
    const meanOf = (n: number) => meanAndError(Array.from({ length: n }, () => thumbTiming(T, rand))).mean;
    const s4 = sd(Array.from({ length: 20000 }, () => meanOf(4)));
    const s16 = sd(Array.from({ length: 20000 }, () => meanOf(16)));
    expect(s4 / s16).toBeGreaterThan(1.9);
    expect(s4 / s16).toBeLessThan(2.1);
    expect(s16).toBeCloseTo(runSpread(1) / 4, 3);
  });

  it('the standard error estimates that spread from the readings alone', () => {
    const xs = gatherTimings(GATHER_A, 400);
    const { sd: s, se } = meanAndError(xs);
    expect(s).toBeCloseTo(Math.SQRT2 * THUMB_SPREAD, 2);
    expect(se).toBeCloseTo(s / 20, 10);
  });

  it('ten swings timed once beat one swing timed ten times and averaged', () => {
    expect(runSpread(10)).toBeLessThan(runSpread(1) / Math.sqrt(10));
    expect(runSpread(1) / Math.sqrt(10) / runSpread(10)).toBeCloseTo(Math.sqrt(10), 10);
  });
});

describe('do two results disagree?', () => {
  it('bars that touch do not disagree; bars that clear do', () => {
    const a = { n: 9, mean: 2.00, sd: 0.09, se: 0.03 };
    expect(barsApart(a, { ...a, mean: 2.05 })).toBe(false);
    expect(barsApart(a, { ...a, mean: 2.07 })).toBe(true);
    expect(barGap(a, { ...a, mean: 2.05 })).toBeCloseTo(-0.01, 10);
  });

  it('a 3 cm longer string: one timing each cannot tell, a few dozen can', () => {
    const TA = exactPeriod(GATHER_A.L, GATHER_A.theta0), TB = exactPeriod(GATHER_B.L, GATHER_B.theta0);
    const gap = TB - TA;
    expect(gap).toBeGreaterThan(0.025);
    expect(gap).toBeLessThan(0.035);
    // one reading's scatter is about three times the real difference
    expect(runSpread(1) / gap).toBeGreaterThan(2.5);
    const n = timingsToSeparate(GATHER_A, GATHER_B);
    expect(n).not.toBeNull();
    expect(n!).toBe(38);
    // ten readings each are nowhere near enough
    expect(barsApart(meanAndError(gatherTimings(GATHER_A, 10)), meanAndError(gatherTimings(GATHER_B, 10)))).toBe(false);
    // and once apart, this run stays apart
    for (let m = n!; m <= 400; m++) {
      expect(barsApart(meanAndError(gatherTimings(GATHER_A, m)), meanAndError(gatherTimings(GATHER_B, m)))).toBe(true);
    }
  });

  it('two identical strings never genuinely disagree, however long you time', () => {
    const same = { ...GATHER_B, L: GATHER_A.L };
    const a = meanAndError(gatherTimings(GATHER_A, 400)), b = meanAndError(gatherTimings(same, 400));
    expect(Math.abs(a.mean - b.mean)).toBeLessThan(3 * Math.hypot(a.se, b.se));
  });
});

describe('a thumb that is always late', () => {
  it('averaging shrinks the bar around the wrong value', () => {
    const T = exactPeriod(GATHER_A.L, GATHER_A.theta0);
    const late = meanAndError(gatherTimings({ ...GATHER_A, lag: 0.15 }, 400));
    expect(late.mean - T).toBeGreaterThan(0.13);
    expect(late.mean - T).toBeLessThan(0.17);
    // the bar is far narrower than the bias, so it confidently misses the truth
    expect(late.se).toBeLessThan(0.01);
    expect(Math.abs(late.mean - T)).toBeGreaterThan(10 * late.se);
  });
});
