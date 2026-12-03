/**
 * Claims made by chapter 6, lesson 3, "Twice the engine, not twice the
 * speed", checked against the functions the TopSpeedRace, GearUpTheGrade and
 * TiltTheMotorway scenes run.
 */
import { describe, expect, it } from 'vitest';
import {
  BIKE, CAR_P, GEARS, LEGS, RACE, TOP_SPEED_CHANGES,
  bikeHillForce, bikeResistance, bikeRun, carAirForce, carDrive, carEnginePower, carHillForce, carRun,
  carSteadySpeed, climbSpeed, fullPowerClimbSpeed, gearIsRight, legPower, levelTopSpeedClosedForm,
  speedAt, steepestGradeHolding, wheelForce,
} from '../power-ch06.ts';

const sixty = { power: CAR_P.power };

describe('power is force times speed', () => {
  it('the engine feeds exactly its rated power into the motion once the tyres stop limiting it', () => {
    for (const v of [10, 25, 50]) expect(carEnginePower(v, sixty)).toBeCloseTo(60_000, 6);
  });

  it('the same 60 kW pushes 3000 N at 20 m/s, 2400 N at 25 m/s and 1200 N at 50 m/s', () => {
    expect(carDrive(20, sixty)).toBeCloseTo(3000, 9);
    expect(carDrive(25, sixty)).toBeCloseTo(2400, 9);
    expect(carDrive(50, sixty)).toBeCloseTo(1200, 9);
  });

  it('at low speed P / v would exceed the grip, and the tyres cap the push instead', () => {
    const grip = CAR_P.grip * CAR_P.mass * 9.81;
    expect(carDrive(1, sixty)).toBeCloseTo(grip, 6);
    expect(carEnginePower(1, sixty)).toBeLessThan(60_000);
  });
});

describe('top speed on a level road: twice the engine is not twice the speed', () => {
  it('60 kW holds 50 m/s, where its push equals the drag', () => {
    const v = carSteadySpeed(sixty);
    expect(v).toBeCloseTo(50, 6);
    expect(carDrive(v, sixty)).toBeCloseTo(carAirForce(v, sixty), 3);
  });

  it('120 kW holds 63.0 m/s: the cube root of 2, about 1.26 times as fast', () => {
    const v1 = carSteadySpeed({ power: RACE.powers[0] });
    const v2 = carSteadySpeed({ power: RACE.powers[1] });
    expect(v2).toBeCloseTo(63.0, 1);
    expect(v2 / v1).toBeCloseTo(Math.cbrt(2), 6);
    expect(v2 / v1).toBeLessThan(Math.SQRT2);
  });

  it('matches the closed form P = k v³, and doubling the speed takes eight times the power', () => {
    for (const p of [30_000, 60_000, 240_000]) expect(carSteadySpeed({ power: p })).toBeCloseTo(levelTopSpeedClosedForm(p), 6);
    expect(carSteadySpeed({ power: 8 * CAR_P.power })).toBeCloseTo(100, 6);
  });

  it('the integrated race from 20 m/s closes on those top speeds and never passes them', () => {
    const tops = RACE.powers.map((p) => carSteadySpeed({ power: p }));
    RACE.powers.forEach((p, i) => {
      const run = carRun({ power: p }, CAR_P.joinSpeed, RACE.seconds);
      const end = run[run.length - 1].v;
      expect(end).toBeLessThan(tops[i]);
      expect(end).toBeGreaterThan(0.98 * tops[i]);
      for (let j = 1; j < run.length; j++) expect(run[j].v).toBeGreaterThanOrEqual(run[j - 1].v - 1e-9);
    });
  });

  it('at the old top speed of 50 m/s the doubled engine pushes 2400 N against 1200 N of drag', () => {
    expect(carDrive(50, { power: 120_000 })).toBeCloseTo(2400, 9);
    expect(carAirForce(50, sixty)).toBeCloseTo(1200, 9);
  });

  it('at top speed the bigger engine pushes harder, but at 20 m/s it already pushed twice as hard', () => {
    expect(carDrive(20, { power: 120_000 }) / carDrive(20, sixty)).toBeCloseTo(2, 9);
    const at = (p: number) => carDrive(carSteadySpeed({ power: p }), { power: p });
    expect(at(120_000) / at(60_000)).toBeCloseTo(Math.cbrt(4), 4);
  });
});

describe('the closing ranking: what buys top speed on the flat', () => {
  const v = (o: (typeof TOP_SPEED_CHANGES)[keyof typeof TOP_SPEED_CHANGES]) => carSteadySpeed(o);
  it('a trailer that doubles the drag < half the mass < 50 % more power < half the drag', () => {
    const order = [v(TOP_SPEED_CHANGES.trailer), v(TOP_SPEED_CHANGES.lighter), v(TOP_SPEED_CHANGES.morePower), v(TOP_SPEED_CHANGES.sleeker)];
    for (let i = 1; i < order.length; i++) expect(order[i]).toBeGreaterThan(order[i - 1] + 1);
    expect(order[0]).toBeCloseTo(39.7, 1);
    expect(order[2]).toBeCloseTo(57.2, 1);
    expect(order[3]).toBeCloseTo(63.0, 1);
  });

  it('half the mass changes nothing on the level, and half the drag is worth exactly twice the power', () => {
    expect(v(TOP_SPEED_CHANGES.lighter)).toBeCloseTo(50, 6);
    expect(v(TOP_SPEED_CHANGES.sleeker)).toBeCloseTo(carSteadySpeed({ power: 2 * CAR_P.power }), 6);
  });
});

describe('the car up a hill: mass matters there', () => {
  it('the steepest grade on which 60 kW still holds 25 m/s is about 18 %', () => {
    const g = steepestGradeHolding(CAR_P.holdSpeed, sixty);
    expect(g).toBeGreaterThan(0.18);
    expect(g).toBeLessThan(0.19);
    expect(carSteadySpeed({ ...sixty, grade: 0.18 })).toBeGreaterThan(25);
    expect(carSteadySpeed({ ...sixty, grade: 0.19 })).toBeLessThan(25);
  });

  it('flat out from 25 m/s, the car gains speed at 17 %, holds it at 18 % and sags at 19 %', () => {
    const end = (grade: number) => { const r = carRun({ ...sixty, grade }, 25, 12); return r[r.length - 1].v; };
    expect(end(0.17)).toBeGreaterThan(25.5);
    expect(Math.abs(end(0.18) - 25)).toBeLessThan(0.15);
    expect(end(0.19)).toBeLessThan(24.6);
  });

  it('at 18 % the hill and the air together take within 1 % of the engine’s 2400 N', () => {
    const o = { ...sixty, grade: 0.18 };
    const back = carHillForce(o) + carAirForce(25, o);
    expect(Math.abs(back - carDrive(25, o)) / 2400).toBeLessThan(0.01);
  });

  it('a car twice as heavy with the same engine holds 25 m/s on barely 9 %', () => {
    const g = steepestGradeHolding(25, { ...sixty, mass: 2 * CAR_P.mass });
    expect(g).toBeGreaterThan(0.085);
    expect(g).toBeLessThan(0.091);
  });

  it('a half-mass car holds far more than 25 m/s on the same 18 % hill', () => {
    expect(carSteadySpeed({ ...sixty, grade: 0.18, mass: CAR_P.mass / 2 })).toBeGreaterThan(35);
  });

  it('speedAt interpolates a run', () => {
    const r = carRun(sixty, 20, 2);
    expect(speedAt(r, 0)).toBe(20);
    expect(speedAt(r, 1)).toBeGreaterThan(20);
  });
});

describe('the rider: a gear trades force for speed and changes no power', () => {
  it('her legs make 250 W at 90 rpm and less either side', () => {
    const rpm = (r: number) => (r * 2 * Math.PI) / 60;
    expect(legPower(rpm(90))).toBeCloseTo(250, 9);
    expect(legPower(rpm(50))).toBeLessThan(220);
    expect(legPower(rpm(130))).toBeLessThan(220);
    expect(LEGS.peakPower).toBe(250);
  });

  it('in every gear, the push at the wheel times the road speed is the power of her legs', () => {
    for (const g of GEARS) {
      for (const v of [1, 2, 3, 4]) expect(wheelForce(v, g) * v).toBeCloseTo(legPower(v / g), 9);
    }
  });

  it('250 W up the 10 % grade climbs at 3.0 m/s, against about 83 N', () => {
    const v = fullPowerClimbSpeed();
    expect(v).toBeCloseTo(3.0, 1);
    expect(bikeResistance(v)).toBeCloseTo(83, 0);
    expect(bikeHillForce()).toBeCloseTo(78.1, 1);
  });

  it('the top two gears cannot push 78 N at any speed: she stalls part way up', () => {
    for (const g of GEARS.slice(5)) {
      expect(wheelForce(0, g)).toBeLessThan(bikeHillForce());
      expect(climbSpeed(g)).toBe(0);
      const r = bikeRun(g);
      expect(r.stalled).toBe(true);
      expect(r.x).toBeLessThan(BIKE.hill);
    }
  });

  it('only gears 2 and 3 climb within 3 % of the full-power speed; the lowest spins out', () => {
    const right = GEARS.map((g) => gearIsRight(g));
    expect(right).toEqual([false, true, true, false, false, false, false]);
    expect(climbSpeed(GEARS[0])).toBeLessThan(0.9 * fullPowerClimbSpeed());
    expect(climbSpeed(GEARS[4])).toBeLessThan(0.5 * fullPowerClimbSpeed());
  });

  it('the right gear reaches the top soonest of all seven', () => {
    const times = GEARS.map((g) => { const r = bikeRun(g); return r.stalled ? Infinity : r.t; });
    const best = Math.min(...times);
    expect(times[2]).toBe(best);
  });
});
