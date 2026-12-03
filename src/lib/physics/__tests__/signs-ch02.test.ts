import { describe, expect, it } from 'vitest';
import {
  FAN_TRACK, bumperTime, fanRun, fanState, flipRuler, holdScore, speedRate, springGlider, trend, turnTime,
} from '../signs-ch02.ts';
import { throwState } from '../line-motion.ts';

describe('a minus sign is a direction, not a brake', () => {
  it('the hook: v = −3 m/s and a = −2 m/s² speeds up to 5 m/s in one second', () => {
    expect(trend(-3, -2)).toBe('speeding up');
    expect(Math.abs(fanState(-3, -2, 1).v)).toBeCloseTo(5, 12);
  });

  it('speed grows exactly when v and a share a sign, measured, for every sign pair', () => {
    const dt = 1e-4;
    for (const v0 of [-4, -0.5, 0.5, 4]) for (const a of [-2, -0.3, 0.3, 2]) {
      const grew = Math.abs(fanState(v0, a, dt).v) > Math.abs(v0);
      expect(grew).toBe(v0 * a > 0);
      expect(trend(v0, a)).toBe(grew ? 'speeding up' : 'slowing down');
      expect(speedRate(v0, a)).toBeCloseTo((Math.abs(fanState(v0, a, dt).v) - Math.abs(v0)) / dt, 6);
    }
  });

  it('flipping the ruler flips both signs and never changes speeding up or slowing down', () => {
    for (const r of [{ x: 2, v: -3, a: -2 }, { x: -1, v: 4, a: -1.5 }, { x: 0, v: -6.8, a: 9.81 }]) {
      const f = flipRuler(r);
      expect(f.v).toBe(-r.v);
      expect(f.a).toBe(-r.a);
      expect(trend(f.v, f.a)).toBe(trend(r.v, r.a));
    }
  });

  it('step 2: from −4.5 m/s, only +1.5 m/s² turns the glider round at 3 s', () => {
    expect(turnTime(-4.5, 1.5)).toBeCloseTo(3, 12);
    expect(turnTime(-4.5, -1.5)).toBeNull();
    expect(turnTime(-4.5, 0)).toBeNull();
    // the neighbouring settings on the 0.25 m/s² grid miss by more than 0.2 s
    expect(turnTime(-4.5, 1.25)! - 3).toBeGreaterThan(0.2);
    expect(3 - turnTime(-4.5, 1.75)!).toBeGreaterThan(0.2);
    // the right fan keeps the glider on the track for the whole 6.5 s run
    const ok = fanRun(-4.5, 1.5, 6.5);
    expect(ok.bump).toBeNull();
    expect(ok.tTurn).toBeCloseTo(3, 12);
    expect(fanState(-4.5, 1.5, 3).x).toBeGreaterThan(FAN_TRACK.lo);
  });

  it('the tempting −1.5 m/s² sends the glider into the left bumper at 3.1 s doing 9.1 m/s', () => {
    const r = fanRun(-4.5, -1.5, 6.5);
    expect(r.bump?.side).toBe('left');
    expect(r.bump!.t).toBeCloseTo(3.08, 2);
    expect(r.endSpeed).toBeCloseTo(9.12, 1);
    expect(r.tTurn).toBeNull();
    expect(fanState(-4.5, -1.5, r.bump!.t).x).toBeCloseTo(FAN_TRACK.lo, 9);
  });

  it('bumperTime finds the first wall for coasting and accelerating gliders', () => {
    expect(bumperTime(-3, 0)!.t).toBeCloseTo(7, 12); // 9 → −12 at 3 m/s
    expect(bumperTime(1, 0)!.side).toBe('right');
    expect(bumperTime(0, 0)).toBeNull();
  });

  it('the spring glider speeds up on every run toward the middle, half of each swing', () => {
    const A = 5, w = (2 * Math.PI) / 6;
    let speedingSamples = 0, n = 0;
    for (let t = 0.001; t < 12; t += 0.01) {
      const s = springGlider(A, w, t);
      expect(s.a).toBeCloseTo(-w * w * s.x, 12);
      // speeding up ⇔ arrows agree ⇔ heading toward x = 0
      expect(trend(s.v, s.a) === 'speeding up').toBe(s.x * s.v < 0);
      if (trend(s.v, s.a) === 'speeding up') speedingSamples++;
      n++;
    }
    expect(speedingSamples / n).toBeCloseTo(0.5, 2);
    // velocity is largest, and the acceleration zero, at the middle
    const mid = springGlider(A, w, 1.5);
    expect(mid.x).toBeCloseTo(0, 12);
    expect(Math.abs(mid.v)).toBeCloseTo(A * w, 12);
  });

  it('holdScore rewards holding exactly while speeding up, and halves for holding throughout', () => {
    const w = (2 * Math.PI) / 6;
    const truth = (t: number) => { const s = springGlider(5, w, t); return trend(s.v, s.a) === 'speeding up'; };
    const run = (held: (t: number) => boolean) => {
      const out = [];
      for (let t = 0; t <= 12 + 1e-9; t += 1 / 60) out.push({ t, held: held(t) });
      return holdScore(out, truth);
    };
    const perfect = run(truth);
    expect(perfect.agreement).toBeGreaterThan(0.99);
    expect(perfect.speeding).toBeCloseTo(6, 1);
    expect(perfect.heldSlowing).toBeLessThan(0.05);
    // a human 0.3 s late still passes, thanks to the grace window
    expect(run((t) => truth(Math.max(0, t - 0.3))).agreement).toBeGreaterThan(0.95);
    expect(run(() => true).agreement).toBeCloseTo(0.5, 1);
    // holding whenever the velocity reads negative is the "minus means slowing" error: it scores half
    expect(run((t) => springGlider(5, w, t).v < 0).agreement).toBeCloseTo(0.5, 1);
  });

  it('the transfer readings: a ball thrown up at 10 m/s is still rising at 7.1 m/s after 0.3 s, a diver falls at 4.9 m/s after 0.5 s', () => {
    expect(throwState(10, 0.3).v).toBeCloseTo(7.06, 2);
    expect(trend(throwState(10, 0.3).v, throwState(10, 0.3).a)).toBe('slowing down');
    expect(throwState(0, 0.5).v).toBeCloseTo(-4.9, 1);
    expect(trend(throwState(0, 0.5).v, throwState(0, 0.5).a)).toBe('speeding up');
  });
});
