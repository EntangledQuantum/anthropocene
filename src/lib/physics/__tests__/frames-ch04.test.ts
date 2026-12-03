/**
 * Claims made by "The first law picks the stage" (chapter 4, lesson 3),
 * checked against the same code the DropInTheCarriage and LeanIntoTheBus
 * scenes run.
 */
import { describe, expect, it } from 'vitest';
import { G_EARTH } from '../dynamics.ts';
import {
  accelerationSeenFrom, apparentGravity, balanceLean, dropHistory, dropOffset, frameForce,
  leanWindow, PASSENGER, pushLineFoot, stands, strapStep, toppleStep,
} from '../frames-ch04.ts';

const deg = (r: number) => (r * 180) / Math.PI;
const rad = (d: number) => (d * Math.PI) / 180;

describe('a ball let go from the ceiling of a carriage that is speeding up', () => {
  it('lands behind the spot under the clip, by a·h/g', () => {
    for (const [h, a] of [[2, 2], [2.2, 3], [1.5, 1]] as const) {
      const run = dropHistory({ h, a, v0: 5 });
      expect(run.landInside).toBeLessThan(0);
      expect(run.landInside).toBeCloseTo(dropOffset(h, a), 3);
    }
  });

  it('the numbers the lesson quotes: 0.41 m for the hook, 0.67 m for the graded drop', () => {
    expect(-dropHistory({ h: 2, a: 2, v0: 5 }).landInside).toBeCloseTo(0.41, 2);
    expect(-dropHistory({ h: 2.2, a: 3, v0: 5 }).landInside).toBeCloseTo(0.67, 2);
  });

  it('the offset does not depend on how fast the train is already going', () => {
    const slow = dropHistory({ h: 2, a: 2, v0: 0 }).landInside;
    for (const v0 of [3, 10, 30, 80]) expect(dropHistory({ h: 2, a: 2, v0 }).landInside).toBeCloseTo(slow, 6);
  });

  it('seen from the platform, the ball keeps exactly the speed it had at release', () => {
    const run = dropHistory({ h: 2, a: 3, v0: 6 });
    expect(run.vxLand).toBe(6);
    expect(run.landGround).toBeCloseTo(6 * run.tLand, 9);
  });

  it('it does not stay with the train, and it is not left far behind either', () => {
    const run = dropHistory({ h: 2, a: 2, v0: 5 });
    // "left behind" would mean landing a whole v0·t back, about 3.2 m
    expect(-run.landInside).toBeLessThan(0.2 * 5 * run.tLand);
    expect(-run.landInside).toBeGreaterThan(0.3);
  });

  it('a carriage at steady speed: the ball lands straight below the clip, at any speed', () => {
    for (const v0 of [0, 30, 80]) expect(Math.abs(dropHistory({ h: 2, a: 0, v0 }).landInside)).toBeLessThan(1e-9);
  });

  it('from inside, the ball falls along a straight line tilted back by atan(a/g)', () => {
    const a = 3;
    const run = dropHistory({ h: 2.2, a, v0: 5 });
    const tilt = apparentGravity(a).tiltRad;
    for (const s of run.samples.slice(1)) {
      const dx = s.inside[0], dy = 2.2 - s.inside[1];
      expect(Math.atan2(-dx, dy)).toBeCloseTo(tilt, 6);
    }
    expect(deg(tilt)).toBeCloseTo(17.0, 1);
  });

  it('from inside, it accelerates backward with no force on it: exactly −A, which F = ma must call −mA', () => {
    const run = dropHistory({ h: 2, a: 2, v0: 5, dt: 1 / 2000 });
    const s = run.samples, i = 400, dt = s[i + 1].t - s[i].t;
    const ax = (s[i + 1].inside[0] - 2 * s[i].inside[0] + s[i - 1].inside[0]) / (dt * dt);
    const ay = (s[i + 1].inside[1] - 2 * s[i].inside[1] + s[i - 1].inside[1]) / (dt * dt);
    const seen = accelerationSeenFrom([0, -G_EARTH], [2, 0]);
    expect(ax).toBeCloseTo(seen[0], 3);
    expect(ay).toBeCloseTo(seen[1], 3);
    const m = 0.2;
    expect(frameForce(m, [2, 0])[0]).toBeCloseTo(m * seen[0], 12);
  });
});

describe('standing in a bus that pulls away', () => {
  const a = 2.5;

  it('the lean that works is atan(a/g): about 14° forward at 2.5 m/s²', () => {
    expect(deg(balanceLean(a))).toBeCloseTo(14.3, 1);
    expect(stands(balanceLean(a), a)).toBe(true);
    expect(pushLineFoot(balanceLean(a), a)).toBeCloseTo(0, 12);
  });

  it('standing upright she topples backward; the push line lands behind her heels', () => {
    expect(stands(0, a)).toBe(false);
    expect(pushLineFoot(0, a)).toBeLessThan(-PASSENGER.halfFoot);
    let s = { lean: 0, rate: 0, fallen: false };
    for (let i = 0; i < 3000 && !s.fallen; i++) s = toppleStep(s, a, 1 / 1000);
    expect(s.fallen).toBe(true);
    expect(s.lean).toBeLessThan(0);
  });

  it('leaning too far she topples forward', () => {
    let s = { lean: rad(25), rate: 0, fallen: false };
    expect(stands(s.lean, a)).toBe(false);
    for (let i = 0; i < 3000 && !s.fallen; i++) s = toppleStep(s, a, 1 / 1000);
    expect(s.fallen).toBe(true);
    expect(s.lean).toBeGreaterThan(0);
  });

  it('inside the window she stays exactly where she is', () => {
    const [lo, hi] = leanWindow(a);
    expect(deg(lo)).toBeGreaterThan(9);
    expect(deg(hi)).toBeLessThan(19);
    for (const th of [lo + 1e-6, balanceLean(a), hi - 1e-6]) {
      let s = { lean: th, rate: 0, fallen: false };
      for (let i = 0; i < 2000; i++) s = toppleStep(s, a, 1 / 1000);
      expect(s.lean).toBe(th);
    }
  });

  it('cruising at steady speed is the same as parked: upright is the only lean that works', () => {
    expect(stands(0, 0)).toBe(true);
    expect(deg(balanceLean(0))).toBe(0);
    expect(stands(rad(10), 0)).toBe(false);
  });

  it('the strap settles at the same angle she must lean, pointing backward', () => {
    let s = { angle: 0, rate: 0 };
    for (let i = 0; i < 20000; i++) s = strapStep(s, a, 1 / 2000);
    expect(s.angle).toBeCloseTo(-balanceLean(a), 4);
  });
});
