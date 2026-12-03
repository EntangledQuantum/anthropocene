/**
 * Claims made by chapter 11, lesson 3, "Over the edge", checked against the
 * same code the TipOrSlide, BalanceOnEdge and StandFromChair scenes run.
 */
import { describe, expect, it } from 'vitest';
import { slipAngle } from '../friction.ts';
import {
  CABINET, MOTOR_CRATE, SEATED, blockTipAngle, cabinetBlock, canStand, edgeTorque, firstMove,
  heelMargin, highestSlidingLoad, leastLeanToStand, loadRange, loadedBlock, plumbOffset, poseAt,
  releaseRun, rockStep, seatedCg, tipAngle, tipsWhileSliding, uniformBlock, type RockState,
} from '../tipping-ch11.ts';

const deg = (r: number) => (r * 180) / Math.PI;
const rad = (d: number) => (d * Math.PI) / 180;

describe('the tipping angle: tan θ = (half-width) / (CG height)', () => {
  it('a uniform box tips at tan θ = w / h, whatever it weighs', () => {
    for (const m of [1, 20, 500]) {
      const b = uniformBlock(0.3, 1.2, m);
      expect(Math.tan(blockTipAngle(b))).toBeCloseTo(0.15 / 0.6, 12);
    }
  });

  it('the torque about the edge is the weight times the plumb offset, and changes sign exactly at θ_tip', () => {
    const b = uniformBlock(0.5, 1.3, 35);
    const tip = blockTipAngle(b);
    expect(edgeTorque(b, tip - 1e-6)).toBeLessThan(0);
    expect(edgeTorque(b, tip + 1e-6)).toBeGreaterThan(0);
    expect(plumbOffset(b, tip)).toBeCloseTo(0, 12);
    // tilting the floor instead of the block gives the same threshold
    expect(plumbOffset(b, 0, tip)).toBeCloseTo(0, 12);
    expect(edgeTorque(b, 0.1, 0.05)).toBeCloseTo(35 * 9.81 * plumbOffset(b, 0.1, 0.05), 9);
  });

  it('flat on a level floor, the plumb line lands half a width inside the edge', () => {
    expect(plumbOffset(uniformBlock(0.6, 0.6, 20), 0)).toBeCloseTo(-0.3, 12);
  });
});

describe('the hook: a tall crate and a cube on a rubber mat, μs = 0.6', () => {
  const tall = uniformBlock(0.3, 1.2, 20);
  const cube = uniformBlock(0.6, 0.6, 20);

  it('the tall crate tips at 14.0°, before it could slide at 31.0°', () => {
    const f = firstMove(tall, 0.6);
    expect(f.kind).toBe('tip');
    expect(deg(f.angle)).toBeCloseTo(14.04, 2);
    expect(deg(slipAngle(0.6))).toBeCloseTo(30.96, 2);
  });

  it('the cube slides at 31.0°, before it could tip at 45°', () => {
    const f = firstMove(cube, 0.6);
    expect(f.kind).toBe('slide');
    expect(deg(f.angle)).toBeCloseTo(30.96, 2);
    expect(deg(blockTipAngle(cube))).toBeCloseTo(45, 9);
  });

  it('it slides first exactly when μs < w / h: the race does not involve the mass', () => {
    for (const m of [2, 2000]) {
      expect(firstMove(uniformBlock(0.3, 1.2, m), 0.2).kind).toBe('slide');
      expect(firstMove(uniformBlock(0.3, 1.2, m), 0.3).kind).toBe('tip');
    }
  });

  it('once sliding, the cube cannot tip: μk = 0.45 is below w/h = 1', () => {
    expect(tipsWhileSliding(cube, 0.45)).toBe(false);
  });

  it('on the plank, the tall crate actually goes over at 15° and stays put at 13°', () => {
    const run = (thetaDeg: number) => {
      const s: RockState = { phi: 0, omega: 0 };
      let o = 'rest';
      for (let i = 0; i < 240 * 4 && o !== 'over'; i++) o = rockStep(s, tall, rad(thetaDeg), 1 / 240);
      return { o, phi: s.phi };
    };
    expect(run(13).phi).toBe(0);
    expect(run(15).o).toBe('over');
  });
});

describe('the filing cabinet (BalanceOnEdge)', () => {
  const b = cabinetBlock();
  const tip = blockTipAngle(b);

  it('an empty 0.5 m by 1.3 m cabinet balances on its edge at 21.0°', () => {
    expect(deg(tip)).toBeCloseTo(21.04, 2);
    expect(Math.tan(tip)).toBeCloseTo(CABINET.w / 2 / (CABINET.h / 2), 12);
  });

  it('let go 1° short it falls back; 1° past it goes over', () => {
    expect(releaseRun(b, tip - rad(1)).outcome).toBe('back');
    expect(releaseRun(b, tip + rad(1)).outcome).toBe('over');
  });

  it('the closer to the balance angle you let go, the longer it hangs there', () => {
    const t3 = releaseRun(b, tip + rad(3)).t;
    const t1 = releaseRun(b, tip + rad(1)).t;
    const t02 = releaseRun(b, tip + rad(0.2)).t;
    expect(t1).toBeGreaterThan(t3);
    expect(t02).toBeGreaterThan(t1);
    expect(t02).toBeGreaterThan(1);
  });

  it('1° from balance, the plumb line is about 1.2 cm from the edge', () => {
    expect(Math.abs(plumbOffset(b, tip - rad(1)))).toBeCloseTo(0.0121, 3);
  });
});

describe('the motor crate on a wooden ramp, μs = 0.5 (TipOrSlide)', () => {
  const c = MOTOR_CRATE;
  const [lo, hi] = loadRange(c);

  it('the load can sit from 0.15 m to 1.05 m', () => {
    expect(lo).toBeCloseTo(0.15, 12);
    expect(hi).toBeCloseTo(1.05, 12);
  });

  it('the centre of gravity is the mass-weighted average of shell and motor', () => {
    expect(loadedBlock(c, 0.15).cgH).toBeCloseTo((10 * 0.6 + 40 * 0.15) / 50, 12);
    expect(loadedBlock(c, 1.05).cgH).toBeCloseTo((10 * 0.6 + 40 * 1.05) / 50, 12);
  });

  it('with the motor at the top it tips at 11.8°; at the bottom it slides at 26.6°', () => {
    expect(firstMove(loadedBlock(c, hi), 0.5).kind).toBe('tip');
    expect(deg(firstMove(loadedBlock(c, hi), 0.5).angle)).toBeCloseTo(11.77, 2);
    expect(firstMove(loadedBlock(c, lo), 0.5).kind).toBe('slide');
    expect(deg(firstMove(loadedBlock(c, lo), 0.5).angle)).toBeCloseTo(26.57, 2);
  });

  it("it slides first only with the motor's centre below 0.35 m: the bottom fifth of the crate", () => {
    const top = highestSlidingLoad(c, 0.5);
    expect(top).toBeCloseTo(0.35, 12);
    expect(firstMove(loadedBlock(c, top - 0.01), 0.5).kind).toBe('slide');
    expect(firstMove(loadedBlock(c, top + 0.01), 0.5).kind).toBe('tip');
    // "lower half" is not low enough: at 0.45 m it still tips, at 22.6°
    expect(firstMove(loadedBlock(c, 0.45), 0.5).kind).toBe('tip');
    expect(deg(firstMove(loadedBlock(c, 0.45), 0.5).angle)).toBeCloseTo(22.62, 2);
  });

  it('sliding with μk = 0.35, the low-loaded crate cannot tip', () => {
    expect(tipsWhileSliding(loadedBlock(c, lo), 0.35)).toBe(false);
  });

  it('the inertia about the edge is the sum of both parts', () => {
    const b = loadedBlock(c, 0.5);
    const expected = (10 * (0.16 + 1.44)) / 3 + 40 * ((0.16 + 0.09) / 12 + 0.04 + 0.25);
    expect(b.I).toBeCloseTo(expected, 12);
  });
});

describe('standing up from a chair (StandFromChair)', () => {
  it('the seated pose has the knee where the model says', () => {
    const p = poseAt(0);
    expect(p.knee[0]).toBeCloseTo(SEATED.knee[0], 9);
    expect(p.knee[1]).toBeCloseTo(SEATED.knee[1], 9);
  });

  it('sitting upright, the centre of gravity is 13 cm behind the heels: you cannot rise', () => {
    expect(heelMargin(0)).toBeCloseTo(-0.132, 3);
    expect(canStand(0)).toBe(false);
  });

  it('you must lean about 34° forward before it is over your feet', () => {
    const l = leastLeanToStand();
    expect(deg(l)).toBeCloseTo(34.2, 1);
    expect(canStand(l + rad(0.5))).toBe(true);
    expect(canStand(l - rad(0.5))).toBe(false);
  });

  it('a natural 20° lean still leaves it 5 cm behind the heels', () => {
    expect(heelMargin(rad(20))).toBeCloseTo(-0.052, 3);
  });

  it('even at 60° it never passes the toes', () => {
    expect(seatedCg(rad(60))[0]).toBeLessThan(SEATED.toe);
  });

  it('the risen pose keeps legs their length', () => {
    const p = poseAt(0.6, 1);
    const L = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    expect(L(p.hip, p.knee)).toBeCloseTo(L(SEATED.hip, SEATED.knee), 6);
    expect(L(p.knee, p.ankle)).toBeCloseTo(L(SEATED.knee, SEATED.ankle), 6);
  });
});

describe('tipAngle is pure geometry', () => {
  it('tan θ = edge distance / height', () => {
    expect(Math.tan(tipAngle(0.25, 0.65))).toBeCloseTo(0.25 / 0.65, 12);
  });
});
