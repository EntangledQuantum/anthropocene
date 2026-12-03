/**
 * Claims made by chapter 16, lesson 3, "Ten mowers, ten decibels", checked
 * against the code the AddTheMowers and FenceTheSpeaker scenes run.
 */
import { describe, expect, it } from 'vitest';
import {
  FENCE_SPEAKER, I0, MOWER, MOWER_CROWDS,
  addIncoherent, crowdLevel, distanceForLevel, identicalSources, intensityAtDistance, intensityFromLevel,
  intensityFromPressure, levelAtDistance, levelDrop, levelOfTones, mowersAtMeter, mowersForLevel,
  pressureFromIntensity, sphereArea, soundLevel,
} from '../loudness.ts';

describe('the decibel scale counts factors of ten', () => {
  it('I₀ is 0 dB, and every ×10 in intensity adds 10 dB', () => {
    expect(soundLevel(I0)).toBeCloseTo(0, 10);
    expect(soundLevel(1e-4)).toBeCloseTo(80, 10);
    expect(soundLevel(1e-3) - soundLevel(1e-4)).toBeCloseTo(10, 10);
    expect(intensityFromLevel(90)).toBeCloseTo(1e-3, 15);
  });
  it('two equal unlocked sources read 3 dB more than one, not twice the decibels', () => {
    expect(addIncoherent([90, 90])).toBeCloseTo(93.01, 2);
    expect(identicalSources(60, 2)).toBeCloseTo(63.01, 2);
  });
  it('ten mowers at 90 dB each read 100 dB; nine fall short', () => {
    expect(mowersAtMeter(10)).toBeCloseTo(100, 10);
    expect(mowersAtMeter(9)).toBeLessThan(99.6);
    expect(mowersForLevel(100)).toBe(10);
    expect(mowersAtMeter(1)).toBeCloseTo(MOWER.level, 10);
    expect(mowersAtMeter(MOWER.slots)).toBeLessThan(101); // the ring tops out below 101 dB
  });
});

describe('locked in step versus not', () => {
  const p0 = pressureFromIntensity(intensityFromLevel(90));
  it('pressure amplitude and intensity convert back and forth', () => {
    expect(intensityFromPressure(p0)).toBeCloseTo(1e-3, 12);
  });
  it('a single tone measured by summing samples reads its own level', () => {
    expect(levelOfTones([{ amp: p0, f: 100, phase: 0 }])).toBeCloseTo(90, 2);
  });
  it('two mowers humming at slightly different pitches add intensities: +3.01 dB', () => {
    const both = levelOfTones([{ amp: p0, f: 100, phase: 0 }, { amp: p0, f: 107, phase: 1.3 }]);
    expect(both - 90).toBeCloseTo(3.01, 1);
  });
  it('two sources locked in step double the pressure: +6.02 dB, the 96 dB trap', () => {
    const locked = levelOfTones([{ amp: p0, f: 100, phase: 0 }, { amp: p0, f: 100, phase: 0 }]);
    expect(locked - 90).toBeCloseTo(6.02, 2);
  });
  it('locked in opposite step they cancel', () => {
    const opposed = levelOfTones([{ amp: p0, f: 100, phase: 0 }, { amp: p0, f: 100, phase: Math.PI }]);
    expect(opposed).toBeLessThan(0);
  });
});

describe('a point source spreads its power over a sphere', () => {
  it('I · 4πr² is the same at every distance: the power', () => {
    for (const r of [0.5, 2, 7, 28, 100]) expect(intensityAtDistance(3, r) * sphereArea(r)).toBeCloseTo(3, 12);
  });
  it('twice as far is a quarter of the intensity: −6.02 dB, not half as loud', () => {
    expect(intensityAtDistance(1, 10) / intensityAtDistance(1, 20)).toBeCloseTo(4, 12);
    expect(levelAtDistance(1, 10) - levelAtDistance(1, 20)).toBeCloseTo(6.02, 2);
    expect(levelDrop(5, 10)).toBeCloseTo(6.02, 2);
  });
  it('ten times as far is −20 dB', () => {
    expect(levelAtDistance(1, 3) - levelAtDistance(1, 30)).toBeCloseTo(20, 10);
    expect(levelDrop(2, 20)).toBeCloseTo(20, 10);
  });
});

describe('the lesson’s scenes', () => {
  it('a 1 W speaker falls to 80 dB about 28.2 m away, where the sphere is about 10 000 m²', () => {
    const r = distanceForLevel(FENCE_SPEAKER.power, FENCE_SPEAKER.limit);
    expect(r).toBeCloseTo(28.21, 2);
    expect(sphereArea(r)).toBeCloseTo(1e4, 6);
    expect(levelAtDistance(FENCE_SPEAKER.power, r)).toBeCloseTo(80, 10);
    // the starting fence position is well inside the limit
    expect(levelAtDistance(FENCE_SPEAKER.power, FENCE_SPEAKER.start)).toBeGreaterThan(88);
  });
  it('the mower crowds rank as the lesson says, at least 3 dB apart', () => {
    const levels = MOWER_CROWDS.map((c) => crowdLevel(c.n, c.r));
    for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1]).toBeGreaterThan(2.9);
    expect(levels.map((b) => Math.round(b))).toEqual([80, 84, 87, 90, 94]);
  });
  it('two mowers at twice the distance are not as loud as one: the naive "double and halve" cancels nothing', () => {
    expect(crowdLevel(1, 2) - crowdLevel(2, 4)).toBeCloseTo(3.01, 2);
  });
});
