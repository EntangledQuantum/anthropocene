import { describe, expect, it } from 'vitest';
import { CART_MASS, G } from '../coaster-ch7.ts';
import {
  BEND, PENCIL_OFFSETS, VALLEY, bendRail, curvatureAt, departureTau, departureTime, fallTime,
  floorBend, leastBendToHold, lengthLabel, nudgeRun, passingStiffness, pencilRun, pencilTau,
  predictedPeriod, restKind, springPeriod, timeMatch, valleyPeriod, valleyStiffness, valleyTrack,
} from '../equilibrium-ch7.ts';

describe('chapter 7 lesson 3: a resting cart and a nudge', () => {
  it('the middle of the rail is an equilibrium for every bend: no push there', () => {
    for (const k of [-1, -0.3, 0, 0.4, 1.5]) {
      const t = bendRail(k);
      expect(Math.abs(t.land.dU(t.sAt(0)))).toBeLessThan(1e-9);
    }
  });

  it('U″ along the rail at the level middle is m g h″', () => {
    for (const k of [-1, 0.5, 1.5]) {
      expect(curvatureAt(bendRail(k), 0)).toBeCloseTo(CART_MASS * G * k, 3);
    }
  });

  it('the sign of U″ names the kind of rest', () => {
    expect(restKind(CART_MASS * G * 0.8)).toBe('stable');
    expect(restKind(0)).toBe('neutral');
    expect(restKind(-CART_MASS * G * 0.8)).toBe('unstable');
  });

  it('a crest throws the cart out, speeding up as it goes', () => {
    const r = nudgeRun(-1);
    expect(r.kind).toBe('unstable');
    expect(r.stayed).toBe(false);
    expect(r.turned).toBe(false);
    expect(r.speedAtMark!).toBeGreaterThan(BEND.nudge * 1.5);
  });

  it('a flat rail lets it coast out at the nudge speed', () => {
    const r = nudgeRun(0);
    expect(r.kind).toBe('neutral');
    expect(r.stayed).toBe(false);
    expect(r.turned).toBe(false);
    expect(r.speedAtMark!).toBeCloseTo(BEND.nudge, 6);
  });

  it('a shallow valley turns it round, but only past the marks', () => {
    const r = nudgeRun(0.2);
    expect(r.kind).toBe('stable');
    expect(r.turned).toBe(true);
    expect(r.stayed).toBe(false);
    expect(r.farthest).toBeGreaterThan(0.33);
  });

  it('the least bend that holds it is about 0.41 /m, the spring estimate (v/mark)² / g', () => {
    const least = leastBendToHold();
    expect(least).toBeGreaterThan(0.39);
    expect(least).toBeLessThan(0.43);
    expect(least).toBeCloseTo((BEND.nudge / BEND.mark) ** 2 / G, 1);
    expect(nudgeRun(1).stayed).toBe(true);
  });

  it('on a crest a departure grows by e every √(m/|U″|): each 100× smaller start adds τ ln 100', () => {
    const k = -1;
    const tau = departureTau(CART_MASS * G * k);
    expect(tau).toBeCloseTo(1 / Math.sqrt(G), 9);
    const a = departureTime(k, 1e-4, 0.1)!;
    const b = departureTime(k, 1e-6, 0.1)!;
    const c = departureTime(k, 1e-8, 0.1)!;
    expect(b - a).toBeCloseTo(tau * Math.log(100), 2);
    expect(c - b).toBeCloseTo(tau * Math.log(100), 2);
  });
});

describe('chapter 7 lesson 3: every valley floor is a spring', () => {
  it('the floor bend is depth / width², and U″ at the floor is m g h″', () => {
    expect(floorBend()).toBeCloseTo(VALLEY.depth / VALLEY.width ** 2, 12);
    expect(curvatureAt(valleyTrack(), 0)).toBeCloseTo(valleyStiffness(), 3);
    expect(valleyStiffness()).toBeCloseTo(38.1, 1);
  });

  it('a tiny swing keeps the spring time 2π√(m/U″) to 0.2 %', () => {
    const T = valleyPeriod(0.03);
    expect(Math.abs(T / predictedPeriod() - 1)).toBeLessThan(0.002);
    expect(predictedPeriod()).toBeCloseTo(1.44, 2);
  });

  it('the graded 10 cm swing is within 2 % of the spring prediction, and k = U″ passes', () => {
    const T = valleyPeriod(VALLEY.near);
    expect(T / predictedPeriod() - 1).toBeGreaterThan(0);
    expect(T / predictedPeriod() - 1).toBeLessThan(0.02);
    const [lo, hi] = passingStiffness(VALLEY.near)!;
    expect(lo).toBeLessThan(valleyStiffness() - 2);
    expect(hi).toBeGreaterThan(valleyStiffness() + 1);
    expect(timeMatch(20, VALLEY.near).lag).toBeGreaterThan(1.5); // too soft: falls behind
    expect(timeMatch(60, VALLEY.near).lag).toBeLessThan(-1); // too stiff: gets ahead
  });

  it('a spring keeps the same time whatever the release; the valley does not', () => {
    expect(springPeriod(2, 38)).toBeCloseTo(2 * Math.PI * Math.sqrt(2 / 38), 12);
    const far = timeMatch(valleyStiffness(), VALLEY.far);
    expect(far.matched).toBe(false);
    expect(far.valley / far.spring).toBeGreaterThan(1.7); // walls flatten: much slower
    expect(far.valley).toBeCloseTo(2.64, 2); // the lesson quotes 2.64 s against 1.44 s
    expect(far.spring).toBeCloseTo(1.44, 2);
    // The slowdown grows steadily with the release.
    expect(valleyPeriod(0.5)).toBeGreaterThan(valleyPeriod(0.15));
    expect(valleyPeriod(0.95)).toBeGreaterThan(valleyPeriod(0.5));
  });
});

describe('chapter 7 lesson 3: the pencil on its tip', () => {
  it('its e-folding time is √(2L/3g) ≈ 0.11 s', () => {
    expect(pencilTau()).toBeCloseTo(0.1107, 3);
  });

  it('perfectly upright, it never falls', () => {
    expect(fallTime(0)).toBeNull();
    const r = pencilRun(0, 6);
    expect(Math.max(...r.th)).toBe(0);
  });

  it('each tenfold finer balance buys the same τ ln 10 ≈ 0.25 s', () => {
    const times = PENCIL_OFFSETS.map((o) => fallTime(o)!);
    const step = pencilTau() * Math.log(10);
    for (let i = 3; i < times.length; i++) {
      expect(times[i] - times[i - 1]).toBeCloseTo(step, 3);
    }
  });

  it('1 mm off falls in 0.7 s; even balanced to one atom it falls inside 2.5 s', () => {
    expect(fallTime(1e-3)!).toBeCloseTo(0.71, 2);
    expect(fallTime(1e-10)!).toBeLessThan(2.5);
    expect(fallTime(1e-10)!).toBeCloseTo(2.49, 2);
    // The 2 s target needs a balance within about a nanometre.
    expect(fallTime(1e-8)!).toBeLessThan(2);
    expect(fallTime(1e-9)!).toBeGreaterThan(2);
  });

  it('labels lengths in their natural unit', () => {
    expect(lengthLabel(1e-2)).toBe('1 cm');
    expect(lengthLabel(1e-4)).toBe('100 µm');
    expect(lengthLabel(1e-8)).toBe('10 nm');
    expect(lengthLabel(1e-10)).toBe('0.1 nm');
  });
});
