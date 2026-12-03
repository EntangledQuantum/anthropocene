/**
 * Claims made by chapter 10, lesson 3 ("It turns instead of falling"),
 * checked against the integrator the HangingWheel and SteerTheAxle scenes run.
 * The integrator only knows dL/dt = τ; the precession is measured, not assumed.
 */
import { describe, expect, it } from 'vitest';
import {
  ARM, BALANCED, G, HANGING, TWO_PI, WHEEL, angleBetween, axle, azimuth, elevation, gravityTorque,
  gravityTorqueSize, heldAt, precessionPeriod, precessionRate, pushDirection, pushRun, pushTorque,
  radToRev, releaseRun, revToRad, rimWheel, spinForPeriod, spinL, spinOf, spinUpHeld,
} from '../gyroscope.ts';
import { cross3, dot3, mag3, normalize3 } from '../vectors.ts';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
const deg = (r: number) => (r * 180) / Math.PI;

describe('the lesson’s numbers', () => {
  it('gravity twists the level wheel with 3.9 N·m', () => {
    expect(gravityTorqueSize(HANGING)).toBeCloseTo(WHEEL.m * G * WHEEL.r, 12);
    expect(gravityTorqueSize(HANGING)).toBeCloseTo(3.92, 2);
  });

  it('once round in 12 s takes about 6.6 rev/s of spin', () => {
    const w = spinForPeriod(HANGING, 12);
    expect(radToRev(w)).toBeCloseTo(6.6, 1);
    expect(precessionPeriod(HANGING, w)).toBeCloseTo(12, 10);
  });

  it('the hanging wheel starts the hook demo at 6 rev/s: once round in about 11 s', () => {
    expect(precessionPeriod(HANGING, revToRad(6))).toBeGreaterThan(10.5);
    expect(precessionPeriod(HANGING, revToRad(6))).toBeLessThan(11.5);
  });
});

describe('a spinning wheel let go at one end goes round at Ω = τ / L', () => {
  it('the simulated rate matches τ / L for a fast wheel', () => {
    for (const rev of [5, 6.6, 10]) {
      const w = revToRad(rev);
      const run = releaseRun(HANGING, w, 20);
      expect(rel(run.rate, gravityTorqueSize(HANGING) / spinL(HANGING, w))).toBeLessThan(0.03);
    }
  });

  it('spin it faster and it goes round slower: double the spin, half the rate', () => {
    const slow = releaseRun(HANGING, revToRad(5), 20).rate;
    const fast = releaseRun(HANGING, revToRad(10), 20).rate;
    expect(fast).toBeLessThan(slow);
    expect(fast / slow).toBeCloseTo(0.5, 1);
  });

  it('it stays up: the axle dips less than 2° at 6.6 rev/s', () => {
    const run = releaseRun(HANGING, spinForPeriod(HANGING, 12), 20);
    expect(deg(run.lowest)).toBeGreaterThan(-2);
    expect(deg(run.highest)).toBeLessThan(0.5);
  });

  it('a wheel that is not spinning just falls and swings, and never goes round', () => {
    const run = releaseRun(HANGING, 0, 1.5);
    expect(deg(run.lowest)).toBeLessThan(-80);
    expect(Math.abs(azimuth(run.end.n))).toBeLessThan(1e-6);
  });

  it('it goes round in the direction of τ: counter-clockwise from above for L pointing out along the axle', () => {
    const n = axle(0);
    const tau = gravityTorque(HANGING, n);
    // τ is level and at right angles to the axle: +y when the axle points along +x
    expect(tau[2]).toBeCloseTo(0, 12);
    expect(dot3(tau, n)).toBeCloseTo(0, 12);
    expect(tau[1]).toBeGreaterThan(0);
    expect(releaseRun(HANGING, revToRad(6), 5).rate).toBeGreaterThan(0);
    // spin it the other way and L points in: it goes round the other way, at the same pace
    const back = releaseRun(HANGING, -revToRad(6), 5).rate;
    const fwd = releaseRun(HANGING, revToRad(6), 5).rate;
    expect(back).toBeLessThan(0);
    expect(rel(-back, fwd)).toBeLessThan(1e-6);
  });

  it('nothing cancels gravity: the hook still carries the full 19.6 N', () => {
    const run = releaseRun(HANGING, revToRad(6), 20);
    expect(WHEEL.m * G).toBeCloseTo(19.6, 1);
    expect(rel(run.support, WHEEL.m * G)).toBeLessThan(0.01);
  });

  it('gravity never changes the spin or the vertical part of L: it only turns L round', () => {
    const run = releaseRun(HANGING, revToRad(6), 10);
    expect(rel(run.spin1, run.spin0)).toBeLessThan(1e-8);
    expect(Math.abs(run.Lz1 - run.Lz0)).toBeLessThan(1e-8);
  });
});

describe('a twist along L makes it longer; a twist across L turns it', () => {
  it('spinning up with the axle held only lengthens L', () => {
    let s = heldAt(HANGING, axle(0), 0);
    for (let i = 0; i < 1000; i++) s = spinUpHeld(HANGING, s, 1.7, 1e-3);
    expect(spinOf(HANGING, s)).toBeCloseTo(1.7 / HANGING.I3, 8);
    expect(mag3(cross3(s.L, s.n))).toBeCloseTo(0, 12);
  });

  it('on a balanced arm, pushing the axle end UP swings it sideways and barely lifts it', () => {
    const s0 = heldAt(BALANCED, axle(0), revToRad(ARM.spinRev));
    const T = 1.5;
    const { afterPush } = pushRun(BALANCED, s0, ARM.push, ARM.force, 0, T);
    const turned = Math.abs(azimuth(afterPush.n));
    const expected = (ARM.push * ARM.force * T) / spinL(BALANCED, revToRad(ARM.spinRev));
    expect(rel(turned, expected)).toBeLessThan(0.03);
    // a small nutation wobble (under 1°) is all the push does to the height
    expect(Math.abs(deg(elevation(afterPush.n)))).toBeLessThan(1.2);
    expect(deg(turned)).toBeGreaterThan(10);
  });

  it('pushing the axle end SIDEWAYS (χ = −½π) is what lifts it, at τ / L', () => {
    const s0 = heldAt(BALANCED, axle(0), revToRad(ARM.spinRev));
    const L = spinL(BALANCED, revToRad(ARM.spinRev));
    const T = (20 * Math.PI) / 180 / ((ARM.push * ARM.force) / L);
    const { afterPush } = pushRun(BALANCED, s0, ARM.push, ARM.force, -Math.PI / 2, T);
    expect(deg(elevation(afterPush.n))).toBeCloseTo(20, 0);
    expect(Math.abs(deg(azimuth(afterPush.n)))).toBeLessThan(1.2);
    // the push points the way gravity would make a hanging wheel go round: +y here
    expect(pushDirection(axle(0), -Math.PI / 2)[1]).toBeCloseTo(1, 12);
  });

  it('the axle moves only while you push: let go and it stays put', () => {
    const s0 = heldAt(BALANCED, axle(0.3), revToRad(ARM.spinRev));
    const { afterPush, end } = pushRun(BALANCED, s0, ARM.push, ARM.force, 1, 1, 3);
    // it moved about 11° during the 1 s push, and wobbles by under 1.2° in the 3 s after
    expect(deg(angleBetween(s0.n, afterPush.n))).toBeGreaterThan(10);
    expect(deg(angleBetween(afterPush.n, end.n))).toBeLessThan(1.2);
  });

  it('the torque of a push is at right angles to both the axle and the push', () => {
    const n = normalize3([1, 2, 0.5]);
    const F = pushDirection(n, 0.7);
    expect(dot3(F, n)).toBeCloseTo(0, 12);
    const tau = pushTorque(0.45, n, F);
    expect(dot3(tau, n)).toBeCloseTo(0, 12);
    expect(dot3(tau, F)).toBeCloseTo(0, 12);
  });
});

describe('change one thing: Ω = m g r / (I ω)', () => {
  const base = HANGING;
  const w = spinForPeriod(base, 12);
  const omega = precessionRate(base, w);
  it('a rim twice as heavy goes round at the same pace: τ and L both double', () => {
    expect(precessionRate(rimWheel(2 * WHEEL.m, WHEEL.R, WHEEL.r), w)).toBeCloseTo(omega, 12);
    expect(releaseRun(rimWheel(2 * WHEEL.m, WHEEL.R, WHEEL.r), w, 12).rate).toBeCloseTo(releaseRun(base, w, 12).rate, 2);
  });
  it('twice the spin goes round slower: 24 s a trip', () => {
    expect(precessionRate(base, 2 * w)).toBeLessThan(omega);
    expect(TWO_PI / precessionRate(base, 2 * w)).toBeCloseTo(24, 10);
  });
  it('the hub twice as far from the hook goes round faster', () => {
    expect(precessionRate(rimWheel(WHEEL.m, WHEEL.R, 2 * WHEEL.r), w)).toBeGreaterThan(omega);
  });
  it('on the Moon it goes round slower: about 73 s a trip', () => {
    expect(precessionRate({ ...base, g: 1.62 }, w)).toBeLessThan(omega);
    expect(TWO_PI / precessionRate({ ...base, g: 1.62 }, w)).toBeCloseTo(73, 0);
  });
  it('spun the other way it goes round at the same pace, the other way', () => {
    expect(precessionRate(base, -w)).toBeCloseTo(-omega, 12);
  });
  it('1 kg taped at the hub goes round faster: more torque, the same L', () => {
    const taped = { ...base, m: base.m + 1, I1: base.I1 + 1 * base.r ** 2 };
    expect(precessionRate(taped, w)).toBeGreaterThan(omega);
    expect(spinL(taped, w)).toBeCloseTo(spinL(base, w), 12);
    expect(releaseRun(taped, w, 12).rate).toBeGreaterThan(releaseRun(base, w, 12).rate);
  });
  it('the period of the base wheel is 12 s', () => {
    expect(TWO_PI / omega).toBeCloseTo(12, 10);
  });
});
