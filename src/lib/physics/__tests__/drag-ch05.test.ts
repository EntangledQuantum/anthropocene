/**
 * Claims made by "Drag catches up with weight" (chapter 5, lesson 3), checked
 * against the functions the PullTheRipcord, FloatTheFlyer and BeltTheFlyer
 * scenes run. The numbers are the lesson's own.
 */
import { describe, expect, it } from 'vitest';
import { G_EARTH } from '../dynamics.ts';
import {
  DEPLOY_DELAY_S, INFLATE_S, RHO_AIR, beltToMatch, openingTime, canopyCdA, cdAForTerminal, dragForce, dropFromRest, fallAccel, fallStep, jump,
  lowestSafePull, reynolds, speedFromRest, stokesTerminal, terminalSpeed, timeToFraction, tunnelAccel, type FallState,
} from '../drag-ch05.ts';

const JUMPER = { mass: 80, cdA: 0.43 };
const CANOPY = { cdA: cdAForTerminal(80, 5) }; // deployment and inflation at the library defaults
const VJ = terminalSpeed(JUMPER.mass, JUMPER.cdA);

describe('drag and the terminal speed', () => {
  it('drag is ½ρC_dA v², and points against the motion', () => {
    expect(dragForce(10, 0.5)).toBeCloseTo(0.5 * RHO_AIR * 0.5 * 100, 12);
    expect(dragForce(-10, 0.5)).toBeCloseTo(-dragForce(10, 0.5), 12);
  });

  it('twice the speed, four times the drag; at half the terminal speed drag is a quarter of the weight', () => {
    expect(dragForce(30, 0.4) / dragForce(15, 0.4)).toBeCloseTo(4, 12);
    const vt = terminalSpeed(70, 0.42);
    expect(dragForce(vt / 2, 0.42) / (70 * G_EARTH)).toBeCloseTo(0.25, 12);
  });

  it('at v_t = √(2mg/(ρC_dA)) drag equals weight exactly', () => {
    const vt = terminalSpeed(70, 0.42);
    expect(vt).toBeCloseTo(Math.sqrt((2 * 70 * G_EARTH) / (RHO_AIR * 0.42)), 12);
    expect(dragForce(vt, 0.42)).toBeCloseTo(70 * G_EARTH, 9);
    expect(fallAccel(vt, 70, 0.42)).toBeCloseTo(0, 9);
  });

  it('four times the mass in the same shape gives twice the terminal speed', () => {
    for (const m of [15, 60, 240]) expect(terminalSpeed(4 * m, 0.4) / terminalSpeed(m, 0.4)).toBeCloseTo(2, 12);
  });

  it('a fall from rest, integrated, settles at v_t and follows v_t·tanh(gt/v_t)', () => {
    const vt = terminalSpeed(60, 0.4);
    const st: FallState = { t: 0, h: 3000, v: 0, pulledAt: null };
    while (st.t < 30 - 1e-9) {
      fallStep(st, { mass: 60, cdA: 0.4 }, null, 0.002);
      if (Math.abs(st.t - 5) < 1e-6) expect(st.v).toBeCloseTo(speedFromRest(5, vt), 6);
    }
    expect(st.v).toBeCloseTo(speedFromRest(30, vt), 6);
    expect(st.v / vt).toBeGreaterThan(0.9999);
    expect(3000 - st.h).toBeCloseTo(dropFromRest(30, vt), 2);
  });

  it('the clock is v_t/g: 96% of terminal speed takes about 2 v_t/g', () => {
    const vt = terminalSpeed(60, 0.4);
    expect(timeToFraction(0.96, vt) / (vt / G_EARTH)).toBeCloseTo(1.946, 3);
    expect(speedFromRest((2 * vt) / G_EARTH, vt) / vt).toBeGreaterThan(0.96);
  });
});

describe('the hook: two divers in identical suits', () => {
  const v60 = terminalSpeed(60, 0.4), v90 = terminalSpeed(90, 0.4);
  it('60 kg settles near 49.5 m/s and 90 kg near 60.7 m/s: √1.5 ≈ 1.22 times faster, not 1.5', () => {
    expect(v60).toBeCloseTo(49.5, 1);
    expect(v90).toBeCloseTo(60.7, 1);
    expect(v90 / v60).toBeCloseTo(Math.sqrt(1.5), 12);
  });
  it('after 20 s from rest both are within 0.5% of terminal speed (nobody is speeding up any more)', () => {
    for (const m of [60, 90]) {
      const run = jump({ diver: { mass: m, cdA: 0.4 }, h0: 3000, tEnd: 20 });
      const v = run.trace[run.trace.length - 1].v;
      expect(v / terminalSpeed(m, 0.4)).toBeGreaterThan(0.995);
    }
  });
});

describe('the wind tunnel', () => {
  it('Mia (70 kg, 0.42 m²) hangs still at 52.2 m/s, where the air pushes 687 N', () => {
    const vt = terminalSpeed(70, 0.42);
    expect(vt).toBeCloseTo(52.2, 1);
    expect(tunnelAccel(70, 0.42, vt, 0)).toBeCloseTo(0, 9);
    expect(dragForce(vt, 0.42)).toBeCloseTo(686.7, 1);
  });
  it('slower air lets her sink, faster air lifts her; only the air speed past her body matters', () => {
    expect(tunnelAccel(70, 0.42, 45, 0)).toBeLessThan(0);
    expect(tunnelAccel(70, 0.42, 60, 0)).toBeGreaterThan(0);
    // rising at 2 m/s in 54.2 m/s air feels exactly like hanging in 52.2 m/s air
    expect(tunnelAccel(70, 0.42, 54.2, 2)).toBeCloseTo(tunnelAccel(70, 0.42, 52.2, 0), 12);
  });
  it('Ana (55 kg, 0.36 m²) needs 13 kg of lead to fly with Ben (85 kg, 0.45 m²), not the 30 kg mass gap', () => {
    const ana = { mass: 55, cdA: 0.36 }, ben = { mass: 85, cdA: 0.45 };
    const b = beltToMatch(ana, ben);
    expect(b).toBeCloseTo(13, 9);
    const air = terminalSpeed(ben.mass, ben.cdA);
    expect(air).toBeCloseTo(55.6, 1);
    expect(tunnelAccel(ana.mass + b, ana.cdA, air, 0)).toBeCloseTo(0, 9);
    expect(tunnelAccel(ana.mass + 30, ana.cdA, air, 0)).toBeLessThan(-1); // 30 kg sinks her
    expect(tunnelAccel(ana.mass, ana.cdA, air, 0)).toBeGreaterThan(1);    // no lead lifts her
  });
});

describe('the canopy', () => {
  it('the jumper falls belly-down at about 55 m/s and the canopy alone would hold 5 m/s', () => {
    expect(VJ).toBeCloseTo(55.2, 1);
    expect(terminalSpeed(JUMPER.mass, CANOPY.cdA)).toBeCloseTo(5, 9);
  });

  it('the opening follows real sport canopies: about 2 s of deployment, then about 3 s of inflation', () => {
    expect(DEPLOY_DELAY_S).toBeGreaterThanOrEqual(1.5);
    expect(DEPLOY_DELAY_S).toBeLessThanOrEqual(2);
    expect(INFLATE_S).toBeGreaterThanOrEqual(2);
    expect(INFLATE_S).toBeLessThanOrEqual(3);
    expect(openingTime(CANOPY)).toBe(5);
  });

  it('nothing changes until line stretch, and the slider keeps the canopy small until late', () => {
    expect(canopyCdA(JUMPER.cdA, CANOPY, 1.9)).toBe(JUMPER.cdA);
    const half = canopyCdA(JUMPER.cdA, CANOPY, DEPLOY_DELAY_S + INFLATE_S / 2);
    expect((half - JUMPER.cdA) / (CANOPY.cdA - JUMPER.cdA)).toBeCloseTo(1 / 8, 12);
    expect(canopyCdA(JUMPER.cdA, CANOPY, 5)).toBeCloseTo(CANOPY.cdA, 12);
  });

  it('after the pull the acceleration points UP while the velocity still points down', () => {
    const run = jump({ diver: JUMPER, canopy: CANOPY, h0: 700, v0: VJ, pullAt: 400 });
    expect(run.peakBraking).toBeGreaterThan(2 * G_EARTH);
    const pulled = run.trace.filter((p) => p.h < 400);
    expect(pulled.every((p) => p.v > 0)).toBe(true); // never rises
  });

  it('the slowing peaks near 4 g: drag grows to nearly five times the weight, though nothing else pushes up', () => {
    const run = jump({ diver: JUMPER, canopy: CANOPY, h0: 700, v0: VJ, pullAt: 400 });
    const peakDragOverWeight = 1 + run.peakBraking / G_EARTH;
    expect(run.peakBraking / G_EARTH).toBeGreaterThan(3.5);
    expect(run.peakBraking / G_EARTH).toBeLessThan(4);
    expect(peakDragOverWeight).toBeGreaterThan(4.5);
    expect(peakDragOverWeight).toBeLessThan(5);
  });

  it('fully open at 55 m/s, drag would be over a hundred times the weight', () => {
    expect(dragForce(VJ, CANOPY.cdA) / (JUMPER.mass * G_EARTH)).toBeGreaterThan(100);
  });

  it('the opening eats about 200 m: from 700 m, any pull at or above that lands under 6 m/s, any below does not', () => {
    const low = lowestSafePull(JUMPER, CANOPY, 700, VJ, 6);
    expect(low).toBeGreaterThan(195);
    expect(low).toBeLessThan(210);
    for (const pull of [low + 1, 300, 500, 690]) {
      expect(jump({ diver: JUMPER, canopy: CANOPY, h0: 700, v0: VJ, pullAt: pull }).landingSpeed!).toBeLessThanOrEqual(6);
    }
    for (const pull of [low - 10, 150, 60]) {
      expect(jump({ diver: JUMPER, canopy: CANOPY, h0: 700, v0: VJ, pullAt: pull }).landingSpeed!).toBeGreaterThan(6);
    }
    expect(jump({ diver: JUMPER, canopy: CANOPY, h0: 700, v0: VJ, pullAt: 500 }).landingSpeed!).toBeCloseTo(5, 3);
  });

  it('about half of that height goes before the canopy starts to fill, still at free-fall speed', () => {
    const low = lowestSafePull(JUMPER, CANOPY, 700, VJ, 6);
    const run = jump({ diver: JUMPER, canopy: CANOPY, h0: 700, v0: VJ, pullAt: low });
    const tPull = run.trace.find((p) => p.h <= low)!.t;
    const stretch = run.trace.find((p) => p.t >= tPull + DEPLOY_DELAY_S)!;
    const share = (low - stretch.h) / low;
    expect(share).toBeGreaterThan(0.5);
    expect(share).toBeLessThan(0.6);
    expect(stretch.v).toBeGreaterThan(54.5);
  });

  it('never pulling, the jumper hits the ground at terminal speed', () => {
    expect(jump({ diver: JUMPER, h0: 700, v0: VJ }).landingSpeed!).toBeCloseTo(VJ, 6);
  });
});

describe('which drag law applies', () => {
  it('a skydiver is deep in the quadratic regime; a 10 µm fog droplet is deep in the proportional (Stokes) one', () => {
    expect(reynolds(VJ, 0.5)).toBeGreaterThan(1e5);
    const vFog = stokesTerminal(5e-6);
    expect(vFog).toBeCloseTo(0.003, 3);
    expect(reynolds(vFog, 1e-5)).toBeLessThan(0.01);
  });
});
