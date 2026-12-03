/** Chapter 6, lesson 3: power is a rate, P = F v.
 *
 *  Three worlds, all built on `instantaneousPower` and `dragForce` from
 *  `work.ts`, so the number a scene prints is the number those compute:
 *
 *    - a car flat out on a level motorway. The engine delivers a fixed power,
 *      so its push is P / v and fades as the car speeds up, while air drag
 *      grows as k v². Top speed is where they meet, and because the air then
 *      takes k v³ of power, twice the engine buys only ∛2 ≈ 1.26 × the speed;
 *    - the same car flat out up a hill, where gravity adds m g sin θ to what
 *      the engine's P / v must cover;
 *    - a rider on a 10 % grade with a seven-speed gear. Her legs are modelled
 *      the way an engine's torque curve is: torque falls linearly with cadence,
 *      so power peaks (250 W) at 90 rpm and falls off grinding slowly or
 *      spinning fast. A gear changes how her power splits into force and
 *      speed, never the power itself.
 *
 *  Every speed a scene shows is measured from an integrated run, never
 *  assigned; the closed forms below exist for the tests to compare against.
 */

import { G_EARTH } from './dynamics.ts';
import { dragForce, instantaneousPower, RIDE } from './work.ts';

/* ── the car ─────────────────────────────────────────────────────────────── */

export interface CarOptions {
  /** Engine power delivered to the road, watts. */
  power: number;
  mass?: number;
  /** ½ρC_dA, kg/m. */
  k?: number;
  /** Road grade, rise over run (0.1 is a 10 % hill). */
  grade?: number;
  /** Tyre grip coefficient: the most the road will push the wheels. */
  grip?: number;
}

/** A small car: 1200 kg, C_dA = 0.8 m² in air of 1.2 kg/m³. Air drag only:
 *  rolling resistance is left out so the level-road top speed is exactly
 *  (P / k)^⅓, and 60 kW gives 50 m/s. */
export const CAR_P = { mass: 1200, k: 0.5 * 1.2 * 0.8, grip: 0.8, power: 60_000, joinSpeed: 20, holdSpeed: 25 } as const;

const carOpts = (o: CarOptions) => ({ mass: CAR_P.mass, k: CAR_P.k, grade: 0, grip: CAR_P.grip, ...o });

const slopeAngle = (grade: number) => Math.atan(grade);

/** The most the tyres can push before they spin. */
export function carGrip(o: CarOptions): number {
  const c = carOpts(o);
  return c.grip * c.mass * G_EARTH * Math.cos(slopeAngle(c.grade));
}

/** The engine's push on the car at this speed: P / v, but never more than the
 *  tyres can pass to the road. */
export function carDrive(speed: number, o: CarOptions): number {
  return Math.min(o.power / Math.max(speed, 1e-6), carGrip(o));
}

/** Gravity's pull back down the slope. */
export function carHillForce(o: CarOptions): number {
  const c = carOpts(o);
  return c.mass * G_EARTH * Math.sin(slopeAngle(c.grade));
}

export function carAirForce(speed: number, o: CarOptions): number {
  return dragForce(speed, carOpts(o).k);
}

/** Net force along the road, forward positive. */
export function carNetForce(speed: number, o: CarOptions): number {
  return carDrive(speed, o) - carAirForce(speed, o) - carHillForce(o);
}

/** The power the engine is actually feeding the motion: its push times the
 *  car's velocity, both along the road. */
export const carEnginePower = (speed: number, o: CarOptions): number =>
  instantaneousPower([carDrive(speed, o), 0], [speed, 0]);

/** Level-road top speed with no grip limit, in closed form: P = k v³. */
export const levelTopSpeedClosedForm = (power: number, k: number = CAR_P.k): number => Math.cbrt(power / k);

/** Steady speed flat out: where the engine's push equals what the air and the
 *  hill take. Found by bisection on the net force. */
export function carSteadySpeed(o: CarOptions): number {
  let lo = 1e-3, hi = 200;
  if (carNetForce(lo, o) <= 0) return 0;
  for (let i = 0; i < 200; i++) {
    const mid = 0.5 * (lo + hi);
    if (carNetForce(mid, o) > 0) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/** The steepest grade (rise over run) on which the car flat out still holds
 *  `speed`: P / v = k v² + m g sin θ. */
export function steepestGradeHolding(speed: number, o: CarOptions): number {
  const c = carOpts(o);
  const sin = (o.power / speed - dragForce(speed, c.k)) / (c.mass * G_EARTH);
  if (sin <= 0) return 0;
  return Math.tan(Math.asin(Math.min(1, sin)));
}

export interface CarState { t: number; x: number; v: number; drive: number; air: number; hill: number; power: number }

/** Flat out from `v0` for `seconds`, RK4 on m dv/dt = net force. */
export function carRun(o: CarOptions, v0: number, seconds: number, dt = 0.01): CarState[] {
  const c = carOpts(o);
  const acc = (v: number) => carNetForce(v, o) / c.mass;
  const snap = (t: number, x: number, v: number): CarState => ({
    t, x, v, drive: carDrive(v, o), air: carAirForce(v, o), hill: carHillForce(o), power: carEnginePower(v, o),
  });
  const out: CarState[] = [snap(0, 0, v0)];
  let t = 0, x = 0, v = v0;
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) {
    const k1 = acc(v), k2 = acc(v + 0.5 * dt * k1), k3 = acc(v + 0.5 * dt * k2), k4 = acc(v + dt * k3);
    const vNext = Math.max(0, v + (dt / 6) * (k1 + 2 * k2 + 2 * k3 + k4));
    x += 0.5 * (v + vNext) * dt;
    v = vNext;
    t += dt;
    if (i % 5 === 4) out.push(snap(t, x, v));
  }
  return out;
}

/** Speed at time t in a run, linearly interpolated. */
export function speedAt(states: readonly CarState[], t: number): number {
  if (t <= states[0].t) return states[0].v;
  for (let i = 1; i < states.length; i++) {
    if (states[i].t >= t) {
      const a = states[i - 1], b = states[i];
      return a.v + ((t - a.t) / (b.t - a.t)) * (b.v - a.v);
    }
  }
  return states[states.length - 1].v;
}

/** The race in the opening step: two engines, joining the motorway at 20 m/s. */
export const RACE = { powers: [60_000, 120_000], seconds: 60 } as const;

/** Four ways to make the car faster on a level road, for the closing ranking.
 *  Each is a change to the options; the top speed is measured, not assumed. */
export const TOP_SPEED_CHANGES = {
  trailer: { power: CAR_P.power, k: 2 * CAR_P.k },
  lighter: { power: CAR_P.power, mass: CAR_P.mass / 2 },
  morePower: { power: 1.5 * CAR_P.power },
  sleeker: { power: CAR_P.power, k: CAR_P.k / 2 },
} as const satisfies Record<string, CarOptions>;

/* ── the rider and her gears ─────────────────────────────────────────────── */

const RPM = (2 * Math.PI) / 60;

/** Legs as a torque curve: torque falls linearly with cadence, from T₀ at a
 *  standstill to zero at ω₀. Power T ω then peaks at ω₀ / 2. Peak 250 W at
 *  90 rpm fixes both. */
export const LEGS = (() => {
  const peakPower = 250, peakRpm = 90;
  const omega0 = 2 * peakRpm * RPM;
  return { peakPower, peakRpm, omega0, torque0: (4 * peakPower) / omega0 };
})();

export const legTorque = (omega: number): number => Math.max(0, LEGS.torque0 * (1 - omega / LEGS.omega0));
export const legPower = (omega: number): number => legTorque(omega) * omega;

/** Metres of road per radian of crank, gear 1 (lowest) to 7 (top). A 0.34 m
 *  wheel times chainring/cog: 34/36 up to 50/12, roughly. */
export const GEARS = [0.21, 0.27, 0.34, 0.43, 0.56, 0.78, 1.0] as const;

export const BIKE = { mass: 80, grade: 0.1, hill: 40, v0: 3, startGear: 7 } as const;

const bikeAngle = slopeAngle(BIKE.grade);

/** What the hill, the tyres and the air take at this speed. */
export function bikeResistance(speed: number): number {
  return BIKE.mass * G_EARTH * Math.sin(bikeAngle) + RIDE.rolling * Math.cos(bikeAngle) + dragForce(speed, RIDE.k);
}

export const bikeHillForce = (): number => BIKE.mass * G_EARTH * Math.sin(bikeAngle);

/** Crank speed in this gear at this road speed. */
export const cadence = (speed: number, dev: number): number => speed / dev;
export const cadenceRpm = (speed: number, dev: number): number => cadence(speed, dev) / RPM;

/** The wheel's push on the road: crank torque divided by the gear's
 *  development. Force times speed is the legs' power in every gear. */
export const wheelForce = (speed: number, dev: number): number => legTorque(cadence(speed, dev)) / dev;

/** Steady climbing speed in this gear, or 0 if her legs cannot match the hill
 *  at any speed (she stalls). */
export function climbSpeed(dev: number): number {
  const net = (v: number) => wheelForce(v, dev) - bikeResistance(v);
  let lo = 0, hi = dev * LEGS.omega0;
  if (net(lo) <= 0) return 0;
  for (let i = 0; i < 200; i++) {
    const mid = 0.5 * (lo + hi);
    if (net(mid) > 0) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/** The fastest any rider with these legs can climb the grade: where the
 *  hill's demand, force times speed, uses up the full 250 W. */
export function fullPowerClimbSpeed(): number {
  let lo = 0, hi = 20;
  for (let i = 0; i < 200; i++) {
    const mid = 0.5 * (lo + hi);
    if (bikeResistance(mid) * mid < LEGS.peakPower) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/** A gear counts as right if it climbs within 3 % of the full-power speed. */
export const GEAR_TOLERANCE = 0.97;
export const gearIsRight = (dev: number): boolean => climbSpeed(dev) >= GEAR_TOLERANCE * fullPowerClimbSpeed();

export interface BikeState { t: number; x: number; v: number; force: number; power: number; rpm: number }
export interface BikeRun { states: BikeState[]; stalled: boolean; x: number; t: number }

/** Ride from the foot of the hill at `BIKE.v0` until the top, or until she
 *  stops. RK4 on m dv/dt = wheel force − resistance. */
export function bikeRun(dev: number, dt = 0.005, tMax = 60): BikeRun {
  const acc = (v: number) => (wheelForce(v, dev) - bikeResistance(v)) / BIKE.mass;
  const snap = (t: number, x: number, v: number): BikeState => ({
    t, x, v, force: wheelForce(v, dev), power: instantaneousPower([wheelForce(v, dev), 0], [v, 0]), rpm: cadenceRpm(v, dev),
  });
  const states = [snap(0, 0, BIKE.v0)];
  let t = 0, x = 0, v: number = BIKE.v0, i = 0;
  while (x < BIKE.hill && t < tMax) {
    const k1 = acc(v), k2 = acc(v + 0.5 * dt * k1), k3 = acc(v + 0.5 * dt * k2), k4 = acc(v + dt * k3);
    const vNext = v + (dt / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    if (vNext <= 0.05) {
      // Too slow to balance: she stops and puts a foot down.
      states.push(snap(t, x, 0));
      return { states, stalled: true, x, t };
    }
    x += 0.5 * (v + vNext) * dt;
    v = vNext;
    t += dt;
    if (++i % 10 === 0) states.push(snap(t, x, v));
  }
  states.push(snap(t, x, v));
  return { states, stalled: false, x, t };
}
