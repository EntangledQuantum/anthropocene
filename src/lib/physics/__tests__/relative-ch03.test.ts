/**
 * Claims made by chapter 3, lesson 3 ("Who is telling the story"), checked
 * against the functions FerryAcrossTheCurrent and TiltTheUmbrella run.
 */
import { describe, expect, it } from 'vitest';
import {
  STROLL,
  WALKER,
  boatOverGround,
  crossRiver,
  dryTilts,
  ferryFromRaft,
  headingToLandOpposite,
  leastDriftHeading,
  quickestTime,
  rainRelative,
  rainTiltDeg,
  walkInRain,
  type River,
} from '../relative-ch03.ts';

const RIVER: River = { width: 100, current: 3, boat: 4 };
const FLOOD: River = { width: 100, current: 5, boat: 4 };
const DEG = Math.PI / 180;

describe('the ferry: one motion, two narrators', () => {
  it('pointing straight across, the bank sees 5 m/s on a diagonal and a 75 m drift', () => {
    const c = crossRiver(RIVER, 0);
    expect(c.ground[0]).toBeCloseTo(3, 12);
    expect(c.ground[1]).toBeCloseTo(4, 12);
    expect(c.groundSpeed).toBeCloseTo(5, 12);
    expect(c.time).toBeCloseTo(25, 12);
    expect(c.landX).toBeCloseTo(75, 10);
  });

  it('the raft sees the boat go dead straight along its bow, whatever the heading', () => {
    for (const h of [0, 30, 48.6, -20]) {
      for (const t of [1, 7, 20]) {
        const p = ferryFromRaft(RIVER, h, t);
        // direction from the raft to the boat is the heading, every time
        expect(Math.atan2(-p[0], p[1]) / DEG).toBeCloseTo(h, 9);
        // and its distance grows at exactly the boat's speed through the water
        expect(Math.hypot(p[0], p[1])).toBeCloseTo(RIVER.boat * t, 9);
      }
    }
  });

  it('velocities add tip to tail: boat/ground = boat/water + water/ground', () => {
    const h = 37 * DEG;
    const g = boatOverGround(RIVER, 37);
    expect(g[0]).toBeCloseTo(-4 * Math.sin(h) + 3, 12);
    expect(g[1]).toBeCloseTo(4 * Math.cos(h), 12);
  });
});

describe('landing opposite: point upstream until sin θ = u/v', () => {
  it('the heading is asin(3/4) = 48.6°, and it lands on the jetty in 37.8 s', () => {
    const h = headingToLandOpposite(4, 3)!;
    expect(h).toBeCloseTo(Math.asin(0.75) / DEG, 12);
    expect(h).toBeCloseTo(48.59, 2);
    const c = crossRiver(RIVER, h);
    expect(Math.abs(c.landX)).toBeLessThan(1e-9);
    expect(c.time).toBeCloseTo(100 / Math.sqrt(7), 9); // 37.80 s
    expect(c.groundSpeed).toBeCloseTo(Math.sqrt(7), 9); // 2.65 m/s over the ground
  });

  it('the tempting tan θ = 3/4 (36.9°) still lands 18.75 m downstream', () => {
    const c = crossRiver(RIVER, Math.atan(0.75) / DEG);
    expect(c.landX).toBeCloseTo(18.75, 6);
  });

  it('pointing the bow straight at the jetty is pointing straight across, and drifts 75 m', () => {
    expect(crossRiver(RIVER, 0).landX).toBeCloseTo(75, 9);
  });
});

describe('the quickest crossing ignores the current', () => {
  it('straight across takes width / v = 25 s, current or no current', () => {
    expect(quickestTime(RIVER)).toBe(25);
    expect(crossRiver(RIVER, 0).time).toBeCloseTo(crossRiver({ ...RIVER, current: 0 }, 0).time, 12);
    expect(crossRiver(FLOOD, 0).time).toBeCloseTo(25, 12);
  });

  it('every other heading is slower, and the landing heading costs 12.8 s', () => {
    for (const h of [-40, -10, -3, 3, 10, 40, 70]) expect(crossRiver(RIVER, h).time).toBeGreaterThan(25);
    expect(crossRiver(RIVER, headingToLandOpposite(4, 3)!).time - 25).toBeCloseTo(12.8, 1);
  });

  it('within 8° of straight across the crossing is within 1% of the quickest', () => {
    expect(crossRiver(RIVER, 8).time / 25).toBeLessThan(1.01);
    expect(crossRiver(RIVER, 8.2).time / 25).toBeGreaterThan(1.01);
  });
});

describe('when the current is faster than the boat, no heading lands opposite', () => {
  it('there is no landing heading at u ≥ v', () => {
    expect(headingToLandOpposite(4, 5)).toBeNull();
    expect(headingToLandOpposite(4, 4)).toBeNull();
  });

  it('every heading from 80° downstream to 80° upstream lands downstream', () => {
    for (let h = -80; h <= 80; h += 0.5) expect(crossRiver(FLOOD, h).landX).toBeGreaterThan(0);
  });

  it('the least drift is at sin θ = v/u = 0.8 (53.1° upstream), 75 m, against 125 m straight across', () => {
    const best = leastDriftHeading(4, 5);
    expect(best).toBeCloseTo(Math.asin(0.8) / DEG, 12);
    const drift = crossRiver(FLOOD, best).landX;
    expect(drift).toBeCloseTo(75, 9);
    expect(crossRiver(FLOOD, 0).landX).toBeCloseTo(125, 9);
    for (let h = -80; h <= 80; h += 0.25) expect(crossRiver(FLOOD, h).landX).toBeGreaterThanOrEqual(drift - 1e-9);
  });
});

describe('the umbrella: rain falls straight down, but not for you', () => {
  it('walking at 2 m/s through 5 m/s rain, the rain comes at you 21.8° from vertical', () => {
    expect(rainTiltDeg(STROLL.rain, STROLL.walk)).toBeCloseTo(Math.atan(0.4) / DEG, 12);
    const r = rainRelative(STROLL.rain, STROLL.walk);
    expect(r[0]).toBe(-2);
    expect(r[1]).toBe(-5);
  });

  it('an upright umbrella keeps you dry standing still, and soaks you walking', () => {
    expect(walkInRain({ ...STROLL, walk: 0 }, 0).wet).toBe(0);
    expect(walkInRain(STROLL, 0).wet).toBeGreaterThan(100);
  });

  it('the upright walker is hit on the front of the body only', () => {
    for (const h of walkInRain(STROLL, 0).hits) expect(h[0]).toBeCloseTo(WALKER.bodyW / 2, 9);
  });

  it('tilting into the rain you meet keeps you dry, and the dry range contains it', () => {
    const ideal = rainTiltDeg(STROLL.rain, STROLL.walk);
    expect(walkInRain(STROLL, ideal).wet).toBe(0);
    const dry = dryTilts(STROLL, WALKER, 0, 45);
    expect(dry.length).toBeGreaterThan(6);
    // contiguous, and centred within 2° of the rain direction
    for (let i = 1; i < dry.length; i++) expect(dry[i] - dry[i - 1]).toBe(1);
    expect(Math.abs((dry[0] + dry[dry.length - 1]) / 2 - ideal)).toBeLessThan(2);
    // the range the lesson quotes: 15° to 27°
    expect(dry[0]).toBe(15);
    expect(dry[dry.length - 1]).toBe(27);
    // upright is well outside it
    expect(dry[0]).toBeGreaterThan(10);
  }, 60_000);

  it('tilting too far wets you from behind, on the head', () => {
    const hits = walkInRain(STROLL, 40).hits;
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h[0] < WALKER.bodyW / 2 - 1e-9)).toBe(true);
  });

  it('walk faster and the right tilt grows: 2.5 m/s needs about 27°', () => {
    const fast = { ...STROLL, walk: 2.5 };
    expect(rainTiltDeg(fast.rain, fast.walk)).toBeCloseTo(26.57, 1);
    expect(walkInRain(fast, rainTiltDeg(fast.rain, fast.walk)).wet).toBe(0);
    expect(walkInRain(fast, rainTiltDeg(STROLL.rain, STROLL.walk)).wet).toBeGreaterThan(0);
  });
});

describe('numbers quoted elsewhere in the lesson', () => {
  it('straight across at 3 m/s: the bank sees a 75 m drift; the landing heading leaves 2.65 m/s for crossing', () => {
    const h = headingToLandOpposite(4, 3)!;
    expect(crossRiver(RIVER, h).ground[1]).toBeCloseTo(2.65, 2);
  });

  it('a plane pointed north at 250 m/s in a 30 m/s east wind goes 252 m/s, 6.8° east of north', () => {
    const g = boatOverGround({ width: 1, boat: 250, current: 30 }, 0);
    expect(Math.hypot(g[0], g[1])).toBeCloseTo(251.8, 1);
    expect(Math.atan2(g[0], g[1]) / DEG).toBeCloseTo(6.84, 2);
  });

  it('in the flood, 70° upstream cancels 3.8 m/s, keeps 1.4 m/s across, and lands about 91 m down', () => {
    const c = crossRiver(FLOOD, 70);
    expect(4 * Math.sin(70 * DEG)).toBeCloseTo(3.76, 2);
    expect(c.ground[1]).toBeCloseTo(1.37, 2);
    expect(c.landX).toBeCloseTo(90.7, 1);
  });

  it('in the flood, pointing straight upstream never reaches the far bank and slides down at 1 m/s', () => {
    const c = crossRiver(FLOOD, 90);
    expect(c.time).toBe(Infinity);
    expect(c.ground[0]).toBeCloseTo(1, 12);
  });

  it('rain streaks at 45° on a window mean the train moves as fast as the rain falls', () => {
    expect(rainTiltDeg(7, 7)).toBeCloseTo(45, 12);
  });
});
