import { describe, expect, it } from 'vitest';
import {
  CAR, FORK, GRAB, bodyForces, bounces, criticalDamping, cyclesToHalf, dampingRatio, forkBeta, forkEnergyLeft,
  forkOmega0, forkOmegaD, forkQ, forkTimeFor, forkX, goodShock, grabHit, keptPerCycle, measuredNote, overshoot,
  released, ringingStretch, settleTime, slowestRate,
} from '../damping-ch14.ts';

/** Plain RK4 of m ẍ + b ẋ + k x = 0, independent of the closed forms. */
function integrate(b: number, x0: number, tEnd: number, dt = 1e-4, k: number = CAR.k, m: number = CAR.m) {
  const acc = (x: number, v: number) => (-k * x - b * v) / m;
  let x = x0, v = 0;
  const out: { t: number; x: number; v: number }[] = [{ t: 0, x, v }];
  for (let t = 0; t < tEnd - 1e-12; t += dt) {
    const k1x = v, k1v = acc(x, v);
    const k2x = v + (dt / 2) * k1v, k2v = acc(x + (dt / 2) * k1x, v + (dt / 2) * k1v);
    const k3x = v + (dt / 2) * k2v, k3v = acc(x + (dt / 2) * k2x, v + (dt / 2) * k2v);
    const k4x = v + dt * k3v, k4v = acc(x + dt * k3x, v + dt * k3v);
    x += (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
    v += (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
    out.push({ t: t + dt, x, v });
  }
  return out;
}

const bc = criticalDamping();

describe('the car corner: critical damping', () => {
  it('b_c = 2√(km): 6400 N·s/m for 400 kg on 25.6 kN/m', () => {
    expect(bc).toBeCloseTo(2 * Math.sqrt(CAR.k * CAR.m), 9);
    expect(bc).toBeCloseTo(6400, 9);
    expect(criticalDamping(4 * CAR.k, CAR.m)).toBeCloseTo(2 * bc, 9); // four times stiffer, twice the damper
    expect(dampingRatio(bc)).toBeCloseTo(1, 12);
  });

  it('the closed forms match an independent RK4 integration in all three regimes', () => {
    for (const b of [1000, 3000, bc, 9000, 19200]) {
      for (const p of integrate(b, -CAR.press, 3).filter((_, i) => i % 1000 === 0)) {
        const exact = released(b, p.t);
        expect(exact.x).toBeCloseTo(p.x, 9);
        expect(exact.v).toBeCloseTo(p.v, 8);
      }
    }
  });

  it('b_c is exactly where the body stops swinging past level', () => {
    expect(overshoot(bc)).toBeLessThan(1e-12);
    expect(overshoot(1.5 * bc)).toBeLessThan(1e-12);
    expect(overshoot(0.95 * bc)).toBeGreaterThan(0);
    expect(overshoot(0.5 * bc)).toBeGreaterThan(0.005); // a visible 5 mm and more
    // a worn shock rings several times
    expect(bounces(1000)).toBeGreaterThanOrEqual(5);
    expect(bounces(bc)).toBe(0);
  });

  it('above b_c, more damping is slower: the settle time rises with every step', () => {
    let prev = settleTime(bc);
    for (const f of [1.1, 1.3, 1.6, 2, 2.5, 3]) {
      const s = settleTime(f * bc);
      expect(s).toBeGreaterThan(prev);
      prev = s;
    }
    // three times the critical damper takes more than three times as long
    expect(settleTime(3 * bc)).toBeGreaterThan(3 * settleTime(bc));
    // and a worn, light damper is slow too, for the opposite reason
    expect(settleTime(0.15 * bc)).toBeGreaterThan(3 * settleTime(bc));
  });

  it('the overdamped creep goes at about k/b: the spring pushing through the damper', () => {
    for (const b of [10 * bc, 30 * bc]) expect(slowestRate(b) / (CAR.k / b)).toBeCloseTo(1, 1);
    // and the slowest rate is greatest exactly at b_c
    expect(slowestRate(bc)).toBeGreaterThan(slowestRate(0.9 * bc));
    expect(slowestRate(bc)).toBeGreaterThan(slowestRate(1.1 * bc));
  });

  it('while it creeps, the damper cancels most of the spring', () => {
    const b = 3 * bc;
    const f = bodyForces(b, 1.0);
    expect(f.spring).toBeGreaterThan(0); // body below level: spring pushes up
    expect(f.damper).toBeLessThan(0); // body rising: damper pushes down
    expect(Math.abs(f.spring + f.damper)).toBeLessThan(0.1 * f.spring);
  });

  it('the scene accepts settings near b_c and rejects ringing or creeping ones', () => {
    expect(goodShock(bc)).toBe(true);
    expect(goodShock(5600)).toBe(true);
    expect(goodShock(7000)).toBe(true);
    for (const b of [1000, 3000, 5000, 8000, 12000, 20000]) expect(goodShock(b)).toBe(false);
  });

  it('heavy-ish damping stretches the ringing: ζ = 0.5 swings 15% slower', () => {
    expect(ringingStretch(0.5)).toBeCloseTo(1.1547, 4);
  });
});

describe('the tuning fork: a fixed fraction per cycle', () => {
  it('Q is about 6000, and each cycle loses 2π/Q of the energy', () => {
    expect(forkQ).toBeGreaterThan(5900);
    expect(forkQ).toBeLessThan(6100);
    // 2π/Q is the light-damping limit of 1 − e^(−2π/Q): equal to 0.1% here
    expect((1 - keptPerCycle) / ((2 * Math.PI) / forkQ)).toBeCloseTo(1, 2);
    expect(1 - keptPerCycle).toBeCloseTo(0.00105, 5); // about a tenth of a percent a cycle
    expect(cyclesToHalf).toBeCloseTo(660, 0);
  });

  it('measured from the motion, every cycle keeps the same fraction of the last', () => {
    // energy at each peak of the actual motion, ½kx² at the turning points
    const T = (2 * Math.PI) / forkOmegaD;
    const peaks: number[] = [];
    for (let n = 0; n < 2000; n += 100) {
      const t = (n + 0.25) * T; // the turning point of cycle n
      let a = t - T / 8, b = t + T / 8;
      for (let i = 0; i < 60; i++) {
        const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3;
        if (Math.abs(forkX(m1)) > Math.abs(forkX(m2))) b = m2; else a = m1;
      }
      peaks.push(forkX((a + b) / 2) ** 2);
    }
    const ratios = peaks.slice(1).map((p, i) => p / peaks[i]);
    for (const r of ratios) expect(r).toBeCloseTo(keptPerCycle ** 100, 9);
  });

  it('half the energy is gone at 1.5 s, three quarters at 3.0 s, not at 2.25 s', () => {
    expect(forkEnergyLeft(FORK.halfLife)).toBeCloseTo(0.5, 12);
    expect(forkTimeFor(0.25)).toBeCloseTo(2 * FORK.halfLife, 12);
    // the "same amount per second" guess grabs too early, with a third still left
    expect(forkEnergyLeft(1.5 * FORK.halfLife)).toBeCloseTo(0.354, 3);
    expect(grabHit(3.0)).toBe(true);
    expect(grabHit(2.25)).toBe(false);
    expect(grabHit(4.5)).toBe(false);
    // a quarter of the energy is half the swing
    expect(Math.exp(-forkBeta * 3)).toBeCloseTo(0.5, 12);
    expect(GRAB.target).toBe(0.25);
  });

  it('the note does not fall as the ring fades, and damping shifts it by 3.5 parts per billion', () => {
    const early = measuredNote(0, 0.05);
    const late = measuredNote(5, 5.05);
    expect(early).toBeCloseTo(440, 5);
    expect(late).toBeCloseTo(early, 7);
    const shift = 1 - forkOmegaD / forkOmega0;
    expect(shift).toBeCloseTo(1 / (8 * forkQ ** 2), 12);
    expect(shift).toBeGreaterThan(3e-9);
    expect(shift).toBeLessThan(4e-9);
  });
});
