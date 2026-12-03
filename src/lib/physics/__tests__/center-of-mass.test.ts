/**
 * Claims made by chapter 8, lesson 3, "The middle carries on", checked
 * against the code the BurstTheShell, CatchTheOtherHalf and ParkTheRaft
 * scenes run.
 */
import { describe, expect, it } from 'vitest';
import {
  burstEnergy, centerOfMass, kickToLandAt, launchFor, momentumAfterBurst, partnerPosition,
  raftAt, raftSlide, raftTouchesAt, shellPathAt, shellRun, shellStateAt, type RaftSetup, type Vec,
} from '../center-of-mass.ts';

/* The lesson's numbers: a 3 kg shell landing at 40 m after peaking at 15 m. */
const RANGE = 40, HEIGHT = 15, M1 = 1, M2 = 2;

describe('centerOfMass', () => {
  it('is the mass-weighted average, nearer the heavier part', () => {
    const [x] = centerOfMass([{ m: 1, x: 0 }, { m: 2, x: 3 }]);
    expect(x).toBeCloseTo(2, 12);
  });
  it('splits a gap in the inverse ratio of the masses: 1 kg and 3 kg, 8 m apart, balance 6 m from the light one', () => {
    expect(centerOfMass([{ m: 1, x: 0 }, { m: 3, x: 8 }])[0]).toBeCloseTo(6, 12);
  });
  it('need not sit on any part', () => {
    const [x, y] = centerOfMass([{ m: 5, x: -1, y: 0 }, { m: 5, x: 1, y: 0 }]);
    expect([x, y]).toEqual([0, 0]);
  });
  it('partnerPosition inverts it', () => {
    const x2 = partnerPosition(1, 10, 2, 40);
    expect(centerOfMass([{ m: 1, x: 10 }, { m: 2, x: x2 }])[0]).toBeCloseTo(40, 12);
  });
});

describe('launchFor', () => {
  it('peaks at the height and lands at the range', () => {
    const L = launchFor(RANGE, HEIGHT);
    const run = shellRun(RANGE, HEIGHT, M1, M2, [0, 0]);
    expect(shellPathAt(run, L.tApex)[0]).toBeCloseTo(20, 10);
    expect(shellPathAt(run, L.tApex)[1]).toBeCloseTo(15, 10);
    expect(shellPathAt(run, 2 * L.tApex - 1e-9)[0]).toBeCloseTo(40, 6);
  });
});

describe('the burst', () => {
  const kicks: Vec[] = [[-17, 0], [-17, 6], [8, -4], [25, 10], [0, 12], [-5, -9]];

  it('adds no momentum, whatever the kick', () => {
    for (const J of kicks) {
      const run = shellRun(RANGE, HEIGHT, M1, M2, J);
      const P = momentumAfterBurst(run);
      expect(P[0]).toBeCloseTo((M1 + M2) * run.launch.v[0], 10);
      expect(P[1]).toBeCloseTo(0, 10);
    }
  });

  it('adds kinetic energy: the explosion is a source of energy, not of momentum', () => {
    const { before, after } = burstEnergy(shellRun(RANGE, HEIGHT, M1, M2, [-17, 0]));
    expect(after).toBeGreaterThan(before * 1.5);
  });

  it('keeps the centre of mass on the shell’s parabola while both pieces fly', () => {
    for (const J of kicks) {
      const run = shellRun(RANGE, HEIGHT, M1, M2, J);
      for (let t = 0; t < run.tFirstLand; t += 0.01) {
        expect(shellStateAt(run, t).offPath).toBeLessThan(1e-9);
      }
    }
  });

  it('a level burst lands both pieces together, with their centre of mass at the range', () => {
    const run = shellRun(RANGE, HEIGHT, M1, M2, [-17, 0]);
    expect(run.pieces[0].tLand).toBeCloseTo(run.pieces[1].tLand, 12);
    const end = shellStateAt(run, run.tEnd + 1);
    expect(end.cm[0]).toBeCloseTo(RANGE, 9);
    expect(end.offPath).toBeLessThan(1e-9);
  });

  it('once one piece lands first, the ground pushes and the centre of mass leaves the path', () => {
    const run = shellRun(RANGE, HEIGHT, M1, M2, [-17, 6]);
    expect(run.pieces[1].tLand).toBeLessThan(run.pieces[0].tLand);
    expect(shellStateAt(run, run.tFirstLand + 0.3).offPath).toBeGreaterThan(0.5);
  });
});

describe('catch the other half (the graded scene)', () => {
  const J = kickToLandAt(RANGE, HEIGHT, M1, 10);
  const run = shellRun(RANGE, HEIGHT, M1, M2, J);

  it('the light piece lands on the flag at 10 m', () => {
    expect(run.pieces[0].xLand).toBeCloseTo(10, 9);
  });
  it('the heavy piece lands at 55 m: 15 m past 40, half of the light one’s 30 m short', () => {
    expect(run.pieces[1].xLand).toBeCloseTo(55, 9);
    expect(partnerPosition(M1, 10, M2, RANGE)).toBeCloseTo(55, 12);
  });
  it('the mirror-image guess, 70 m, is wrong by 15 m', () => {
    expect(70 - run.pieces[1].xLand).toBeCloseTo(15, 9);
  });
});

describe('the raft', () => {
  // A 60 kg person walks 6 m along a 7 m, 120 kg raft, away from the dock.
  const base: RaftSetup = { mPerson: 60, mRaft: 120, length: 7, from: 0.5, to: 6.5, gap: 3 };

  it('keeps the centre of mass of person and raft fixed while it floats free', () => {
    const cm0 = raftAt(base, base.from).cm;
    for (let s = base.from; s <= base.to; s += 0.25) expect(raftAt(base, s).cm).toBeCloseTo(cm0, 12);
  });

  it('slides back 2 m while the person walks 6 m, and the person moves 4 m', () => {
    expect(raftSlide(base)).toBeCloseTo(2, 12);
    const a = raftAt(base, base.from), b = raftAt(base, base.to);
    expect(a.raftX - b.raftX).toBeCloseTo(2, 12);
    expect(b.personX - a.personX).toBeCloseTo(4, 12);
  });

  it('parked 2 m out, it just reaches the dock as the walk ends', () => {
    const r = { ...base, gap: 2 };
    expect(raftAt(r, r.to).raftX).toBeCloseTo(0, 12);
    expect(raftTouchesAt(r)).toBeCloseTo(r.to, 12);
  });

  it('parked closer, it hits the dock early and the dock moves the centre of mass', () => {
    const r = { ...base, gap: 1.5 };
    const hit = raftTouchesAt(r);
    expect(r.to - hit).toBeCloseTo(1.5, 12);   // 3 m of walk per metre of missing gap
    const end = raftAt(r, r.to);
    expect(end.touching).toBe(true);
    expect(end.raftX).toBe(0);
    expect(end.cm).toBeGreaterThan(raftAt(r, r.from).cm + 0.4);
  });

  it('parked farther, it stops short of the dock by the difference', () => {
    expect(raftAt({ ...base, gap: 3.4 }, base.to).raftX).toBeCloseTo(1.4, 12);
  });
});
