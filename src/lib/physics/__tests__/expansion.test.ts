/**
 * Claims made by chapter 17 lesson 3, "Heat the ring, not the rod", checked
 * against the code the SlipOnTheRing and SetTheFireBell scenes run.
 */
import { describe, expect, it } from 'vitest';
import {
  ALPHA, BEARING_FIT, BEARING_RING, FIRE_BELL, YOUNG,
  bimetalCurvature, boreAt, clearanceAt, expandPoints, fitOutcome, gripOf, grownLength, heatingRate,
  jointGap, lengthChange, loosenBy, outerAt, polygonArea, ringOfBonds, ringStep, shaftAt, stripPoint,
  temperatureForDrop, temperatureToClear, tipDrop, type Pt,
} from '../expansion.ts';

/* ── the hook: the hole grows ──────────────────────────────────────────── */

describe('heating a ring with a hole', () => {
  it('ΔL = αLΔT: a 50 mm hole in steel heated by 100 °C becomes 50.06 mm (0.12 %)', () => {
    expect(lengthChange(50, ALPHA.steel, 100)).toBeCloseTo(0.06, 10);
    expect(grownLength(50, ALPHA.steel, 100)).toBeCloseTo(50.06, 10);
  });

  it('the hole edge is a loop of bonds: every bond lengthens, so the loop gets bigger, by the same fraction', () => {
    const { before, after } = ringOfBonds(25, 400, ALPHA.steel, 100);
    expect(after).toBeGreaterThan(before);
    expect(after / before).toBeCloseTo(1 + ALPHA.steel * 100, 12);
  });

  it('a plate with a hole: after heating, the nearest metal to the centre is farther away, by 1 + αΔT', () => {
    // a lattice of material points with a round hole of radius 25 cut out
    const pts: Pt[] = [];
    for (let i = -60; i <= 60; i++) for (let j = -60; j <= 60; j++) {
      const p: Pt = [i * 0.5, j * 0.5];
      if (Math.hypot(p[0], p[1]) >= 25) pts.push(p);
    }
    const holeRadius = (ps: Pt[]) => Math.min(...ps.map(([x, y]) => Math.hypot(x, y)));
    const hot = expandPoints(pts, ALPHA.steel, 100);
    expect(holeRadius(hot)).toBeGreaterThan(holeRadius(pts));
    expect(holeRadius(hot) / holeRadius(pts)).toBeCloseTo(1 + ALPHA.steel * 100, 12);
  });

  it('the disc cut from the hole, heated alongside, still fills it exactly', () => {
    const n = 64;
    const edge: Pt[] = Array.from({ length: n }, (_, k) => [25 * Math.cos((2 * Math.PI * k) / n), 25 * Math.sin((2 * Math.PI * k) / n)] as Pt);
    const holeHot = expandPoints(edge, ALPHA.steel, 100);
    const discHot = expandPoints(edge, ALPHA.steel, 100);
    holeHot.forEach((p, k) => { expect(p[0]).toBeCloseTo(discHot[k][0], 12); expect(p[1]).toBeCloseTo(discHot[k][1], 12); });
    // and its area grows by (1 + αΔT)², about 2αΔT
    const ratio = polygonArea(holeHot) / polygonArea(edge);
    expect(ratio).toBeCloseTo((1 + ALPHA.steel * 100) ** 2, 12);
    expect(ratio - 1).toBeCloseTo(2 * ALPHA.steel * 100, 5);
  });

  it('the ring outside and the hole grow by the same fraction, whatever the thickness', () => {
    const f = 1 + ALPHA.steel * 100;
    expect(boreAt(BEARING_FIT, 120) / BEARING_FIT.bore).toBeCloseTo(f, 12);
    expect(outerAt(BEARING_FIT, 120) / BEARING_FIT.outer).toBeCloseTo(f, 12);
  });
});

/* ── the shrink fit ────────────────────────────────────────────────────── */

describe('slipping the bearing ring onto its axle', () => {
  it('cold, the 50.000 mm bore is 30 µm smaller than the 50.030 mm axle', () => {
    expect(clearanceAt(BEARING_FIT, 20)).toBeCloseTo(-0.03, 10);
    expect(gripOf(BEARING_FIT)).toBeCloseTo(0.03, 10);
  });

  it('it clears the axle at 70 °C, and by the 10 µm it needs to slide on at about 87 °C', () => {
    expect(temperatureToClear(BEARING_FIT, 0)).toBeCloseTo(70, 6);
    const T = temperatureToClear(BEARING_FIT);
    expect(T).toBeCloseTo(86.67, 2);
    expect(boreAt(BEARING_FIT, T)).toBeCloseTo(50.04, 10);
  });

  it('the window is 87–125 °C: below it jams or seizes, above it the ring is spoiled', () => {
    expect(fitOutcome(BEARING_FIT, 50, 50)).toBe('jams');
    expect(fitOutcome(BEARING_FIT, 80, 80)).toBe('seizes');
    expect(fitOutcome(BEARING_FIT, 100, 100)).toBe('slides');
    expect(fitOutcome(BEARING_FIT, 124, 124)).toBe('slides');
    expect(fitOutcome(BEARING_FIT, 110, 130)).toBe('spoiled');
  });

  it('at the 125 °C limit the bore is 50.063 mm, 33 µm of play', () => {
    expect(boreAt(BEARING_FIT, 125)).toBeCloseTo(50.063, 6);
    expect(clearanceAt(BEARING_FIT, 125) * 1000).toBeCloseTo(33, 0);
  });

  it('the other way: an axle chilled in dry ice (−78 °C) shrinks to 49.971 mm, under the bore', () => {
    expect(shaftAt(BEARING_FIT, -78)).toBeCloseTo(49.971, 3);
    expect(shaftAt(BEARING_FIT, -78)).toBeLessThan(BEARING_FIT.bore);
  });

  it('the heater warms the ring at about 24 K/s, and with it off the ring cools back toward the air', () => {
    expect(heatingRate(BEARING_RING)).toBeCloseTo(24.5, 1);
    let T = 20;
    for (let i = 0; i < 40; i++) T = ringStep(T, true, 0.1, BEARING_RING);
    expect(T).toBeGreaterThan(100);
    expect(T).toBeLessThan(20 + 4 * heatingRate(BEARING_RING));
    const hot = T;
    for (let i = 0; i < 3000; i++) T = ringStep(T, false, 0.1, BEARING_RING);
    expect(T).toBeLessThan(hot);
    expect(T).toBeCloseTo(BEARING_RING.Tair, 0);
  });
});

/* ── the bimetallic strip ──────────────────────────────────────────────── */

describe('a brass-on-steel strip', () => {
  const { under, over } = FIRE_BELL;

  it('Timoshenko reduces to 3ΔαΔT/(2h) for equal layers of equal stiffness', () => {
    const a = { alpha: 12e-6, E: 1e11, t: 1e-3 };
    const b = { alpha: 19e-6, E: 1e11, t: 1e-3 };
    expect(bimetalCurvature(a, b, 10)).toBeCloseTo((3 * 7e-6 * 10) / (2 * 2e-3), 12);
  });

  it('heated, it curls toward the steel: the brass, which grows more, goes on the outside', () => {
    expect(bimetalCurvature(under, over, 40)).toBeGreaterThan(0);
    expect(tipDrop(FIRE_BELL, 60)).toBeGreaterThan(0);
    // flip it over and it curls the other way
    expect(bimetalCurvature(over, under, 40)).toBeLessThan(0);
    // cooled, it curls up instead
    expect(tipDrop(FIRE_BELL, 0)).toBeLessThan(0);
  });

  it('the 15 cm strip tip drops 2.3 mm for 10 °C of warming, and 9.2 mm by 60 °C', () => {
    expect(tipDrop(FIRE_BELL, 30) * 1000).toBeCloseTo(2.3, 1);
    expect(tipDrop(FIRE_BELL, 60) * 1000).toBeCloseTo(9.2, 1);
  });

  it('the drop is very nearly proportional to the warming: four times the warming, four times the drop', () => {
    const r = tipDrop(FIRE_BELL, 60) / tipDrop(FIRE_BELL, 30);
    expect(r).toBeCloseTo(4, 2);
  });

  it('a contact 9.2 mm below the tip rings the bell at 60 °C', () => {
    const T = temperatureForDrop(FIRE_BELL, tipDrop(FIRE_BELL, 60));
    expect(T).toBeCloseTo(60, 6);
    expect(temperatureForDrop(FIRE_BELL, 9.2e-3)).toBeCloseTo(60, 0);
    expect(temperatureForDrop(FIRE_BELL, -2e-3)).toBe(Infinity);
  });

  it('the arc is a true arc: the tip stays on a circle of radius 1/κ', () => {
    const k = bimetalCurvature(under, over, 80);
    const [x, y] = stripPoint(k, FIRE_BELL.L);
    expect(Math.hypot(x, y + 1 / k)).toBeCloseTo(1 / k, 10);
  });

  it('brass expands more than steel, and steel is twice as stiff', () => {
    expect(ALPHA.brass).toBeGreaterThan(ALPHA.steel);
    expect(YOUNG.steel / YOUNG.brass).toBe(2);
  });
});

/* ── loosening a stuck joint ───────────────────────────────────────────── */

describe('heat or chill the whole joint', () => {
  it('heat when the outer part expands more', () => {
    expect(loosenBy('brass', 'steel')).toBe('heat');      // brass nut on a steel bolt
    expect(loosenBy('steel', 'glass')).toBe('heat');      // steel lid on a glass jar
    expect(loosenBy('aluminium', 'steel')).toBe('heat');  // steel pin in an aluminium block
  });

  it('chill when the inner part expands more', () => {
    expect(loosenBy('steel', 'aluminium')).toBe('chill'); // aluminium plug in a steel ring
    expect(loosenBy('steel', 'brass')).toBe('chill');     // brass bushing in a steel housing
  });

  it('neither, when both are the same metal: hole and pin grow alike', () => {
    expect(loosenBy('steel', 'steel')).toBe('neither');
    expect(jointGap('steel', 'steel', 20, 100)).toBe(0);
  });

  it('a 20 mm brass nut on a steel bolt, warmed by 100 °C, gains 14 µm of gap', () => {
    expect(jointGap('brass', 'steel', 20, 100)).toBeCloseTo(0.014, 6);
  });

  it('a 25 m steel rail warmed from 0 to 40 °C grows 12 mm', () => {
    expect(lengthChange(25, ALPHA.steel, 40)).toBeCloseTo(0.012, 10);
  });
});
