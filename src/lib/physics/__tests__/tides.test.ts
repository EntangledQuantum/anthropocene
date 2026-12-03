import { describe, expect, it } from 'vitest';
import { GM_EARTH, R_EARTH } from '../orbits.ts';
import {
  HOUR, MOON, SUN, cityTide, cityAngleFromMoon, equilibriumTide, highTideInterval, pullAt, pullAtCentre,
  surfacePoint, tidalAccel, tidalScale, tidalUpAlong, tideRange, tideRangeAt,
} from '../tides.ts';

const deg = (d: number) => (d * Math.PI) / 180;

describe('the leftover pull makes two bulges (hook, probe scene)', () => {
  it('points away from the Earth both under the Moon and on the far side', () => {
    const near = tidalUpAlong(MOON, 0);
    const far = tidalUpAlong(MOON, Math.PI);
    expect(near.up).toBeGreaterThan(0);
    expect(far.up).toBeGreaterThan(0);
    // and straight up: no sideways part at either bulge
    expect(Math.abs(near.along)).toBeLessThan(1e-3 * near.up);
    expect(Math.abs(far.along)).toBeLessThan(1e-3 * far.up);
  });

  it('the two bulges are pulled out almost equally, about 1.1 µm/s², within 7%', () => {
    const near = tidalUpAlong(MOON, 0).up, far = tidalUpAlong(MOON, Math.PI).up;
    expect(near).toBeCloseTo(1.1e-6, 7);
    expect(far / near).toBeGreaterThan(0.93);
    expect(far / near).toBeLessThan(1);
    expect(tidalScale(MOON)).toBeCloseTo((near + far) / 2, 7);
  });

  it('at right angles to the Moon the leftover points straight down, half as strong', () => {
    for (const t of [deg(90), deg(-90)]) {
      const { up, along } = tidalUpAlong(MOON, t);
      expect(up).toBeLessThan(0);
      expect(Math.abs(along)).toBeLessThan(0.05 * Math.abs(up));
      expect(-up / tidalScale(MOON)).toBeCloseTo(0.5, 1);
    }
  });

  it('is only about 3% of the Moon\'s whole pull, which barely changes across the Earth', () => {
    const centre = pullAtCentre(MOON);
    expect(centre).toBeCloseTo(3.32e-5, 6);
    const here = Math.hypot(...pullAt(MOON, surfacePoint(0)));
    expect(here / centre - 1).toBeCloseTo(0.034, 2);
    expect(Math.hypot(...tidalAccel(MOON, 0)) / centre).toBeLessThan(0.04);
  });

  it('is ten million times weaker than the Earth\'s own gravity', () => {
    const g = GM_EARTH / R_EARTH ** 2;
    expect(tidalScale(MOON) / g).toBeGreaterThan(1e-7);
    expect(tidalScale(MOON) / g).toBeLessThan(1.3e-7);
  });
});

describe('the height of the sea', () => {
  it('stands about 36 cm high under the Moon and on the far side, 18 cm low between', () => {
    expect(equilibriumTide(MOON, 0)).toBeCloseTo(0.357, 2);
    expect(equilibriumTide(MOON, Math.PI)).toBeCloseTo(0.357, 2);
    expect(equilibriumTide(MOON, Math.PI / 2)).toBeCloseTo(-0.178, 2);
    expect(tideRange(MOON)).toBeCloseTo(0.535, 2);
  });

  it('slopes the way the leftover pushes along the ground: dh/ds = along / g, to the 3% the formula drops', () => {
    const g = GM_EARTH / R_EARTH ** 2;
    const t = deg(30), dt = 1e-5;
    const slope = (equilibriumTide(MOON, t + dt) - equilibriumTide(MOON, t - dt)) / (2 * dt * R_EARTH);
    expect(slope / (tidalUpAlong(MOON, t).along / g)).toBeCloseTo(1, 1);
  });
});

describe('two high tides a day (the clock scene)', () => {
  it('a city meets a bulge every 12.4 hours, not every 24', () => {
    expect(highTideInterval() / HOUR).toBeCloseTo(12.42, 1);
  });

  it('half-way, at 6.2 h, the city is at right angles to the Moon: low tide', () => {
    const t = highTideInterval() / 2;
    expect(cityAngleFromMoon(t)).toBeCloseTo(Math.PI / 2, 6);
    expect(cityTide(t)).toBeCloseTo(-0.178, 2);
  });

  it('at 12.4 h the city faces away from the Moon and the water is as high as at the start', () => {
    const t = highTideInterval();
    expect(cityAngleFromMoon(t)).toBeCloseTo(Math.PI, 6);
    expect(cityTide(t)).toBeCloseTo(cityTide(0), 6);
    // and it is a maximum: water lower a little before and after
    expect(cityTide(t - 0.5 * HOUR)).toBeLessThan(cityTide(t));
    expect(cityTide(t + 0.5 * HOUR)).toBeLessThan(cityTide(t));
  });
});

describe('the Sun pulls harder but tides less (1/d³, not 1/d²)', () => {
  it('pulls the Earth about 179 times harder than the Moon does', () => {
    expect(pullAtCentre(SUN) / pullAtCentre(MOON)).toBeCloseTo(179, -1);
  });

  it('raises a tide less than half the Moon\'s', () => {
    const ratio = tidalScale(SUN) / tidalScale(MOON);
    expect(ratio).toBeGreaterThan(0.44);
    expect(ratio).toBeLessThan(0.48);
    expect(tideRange(SUN) / tideRange(MOON)).toBeCloseTo(ratio, 6);
  });

  it('halving the distance multiplies the tide by 8 but the pull only by 4', () => {
    const close = { ...MOON, d: MOON.d / 2 };
    expect(tidalScale(close) / tidalScale(MOON)).toBeCloseTo(8, 6);
    expect(pullAtCentre(close) / pullAtCentre(MOON)).toBeCloseTo(4, 6);
  });
});

describe('spring and neap tides (the line-up scene)', () => {
  it('the range is largest with the Moon in line with the Sun, new moon or full', () => {
    const spring = tideRangeAt(0);
    expect(tideRangeAt(Math.PI)).toBeCloseTo(spring, 6);
    expect(spring).toBeCloseTo(tideRange(MOON) + tideRange(SUN), 3);
    for (let a = 5; a < 360; a += 5) expect(tideRangeAt(deg(a))).toBeLessThanOrEqual(spring + 1e-9);
  });

  it('the range is smallest at right angles, the Moon at first or last quarter', () => {
    const neap = tideRangeAt(Math.PI / 2);
    expect(tideRangeAt(3 * Math.PI / 2)).toBeCloseTo(neap, 6);
    expect(neap).toBeCloseTo(tideRange(MOON) - tideRange(SUN), 3);
    for (let a = 0; a < 360; a += 5) expect(tideRangeAt(deg(a))).toBeGreaterThanOrEqual(neap - 1e-9);
    // about 0.78 m against 0.29 m: spring tides are over twice as big
    expect(tideRangeAt(0)).toBeCloseTo(0.78, 1);
    expect(neap).toBeCloseTo(0.29, 1);
  });
});
