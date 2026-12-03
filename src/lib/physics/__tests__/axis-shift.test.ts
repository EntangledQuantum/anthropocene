/**
 * Claims made by chapter 9, lesson 3, "Move the pin", checked against the
 * code the MoveThePin and HoldTheMotor scenes run.
 */
import { describe, expect, it } from 'vitest';
import {
  FLYWHEEL, HAMMER, STICK, centreOfMass, contactPointI, discContactI, discElements, energyForSpin,
  flywheelElements, hammerElements, hammerHeadCentre, hammerLength, inertiaAbout, kineticEnergyOfCloud,
  motorSpinUp, motorTime, omegaFromEnergy, parallelAxisI, rectElements, spinSplit, stickElements, totalMass,
} from '../axis-shift.ts';
import { SHAPE_K, TAU, rodAboutCentreI, rpmToRadPerSec } from '../rotation.ts';

const hammer = hammerElements();
const stick = stickElements();
const omegaHammer = TAU * HAMMER.rps;
const omegaStick = TAU * STICK.rps;
const omega60 = rpmToRadPerSec(60);

describe('the parallel-axis theorem, measured on clouds of mass', () => {
  it('Σ m r² about any pin equals I_cm + M d², for every body and pin tried', () => {
    const bodies = [hammer, stick, flywheelElements(0.07), discElements(1.3, 0.2, 0.4, -0.1, 12, 30)];
    for (const els of bodies) {
      for (const p of [[0, 0], [0.11, 0.03], [-0.3, 0.2], [1.4, -0.7]] as const) {
        expect(inertiaAbout(els, p)).toBeCloseTo(parallelAxisI(els, p), 12);
      }
    }
  });

  it('the energy of a body spun about a pin is carrying the centre round plus turning about it', () => {
    for (const x of [0, 0.1, 0.25, hammerHeadCentre]) {
      const s = spinSplit(hammer, [x, 0], omegaHammer);
      expect(s.total).toBeCloseTo(s.aboutCm + s.carry, 12);
      // and both match the honest ½ Σ m v² over the cloud
      expect(kineticEnergyOfCloud(hammer, [x, 0], omegaHammer)).toBeCloseTo(s.total, 12);
    }
  });

  it('the turning-about-the-centre part never changes as the pin moves; only the carrying part does', () => {
    const a = spinSplit(hammer, [0, 0], omegaHammer), b = spinSplit(hammer, [0.2, 0], omegaHammer);
    expect(a.aboutCm).toBeCloseTo(b.aboutCm, 12);
    expect(a.carry).toBeGreaterThan(b.carry);
  });

  it('the shift grows as d², not d: twice as far adds four times as much', () => {
    const cm = centreOfMass(stick), Icm = inertiaAbout(stick, cm);
    const add = (d: number) => inertiaAbout(stick, [cm[0] + d, 0]) - Icm;
    expect(add(0.4) / add(0.2)).toBeCloseTo(4, 10);
  });

  it('the axis through the centre of mass is the easiest of all: every other pin costs more', () => {
    const cm = centreOfMass(hammer);
    const Icm = inertiaAbout(hammer, cm);
    for (let x = -0.05; x <= hammerLength + 0.05; x += 0.0025) {
      if (Math.abs(x - cm[0]) < 1e-9) continue;
      expect(inertiaAbout(hammer, [x, 0])).toBeGreaterThan(Icm);
    }
  });

  it('the element clouds converge on the textbook shapes', () => {
    const thin = rectElements(STICK.M, 0, 0, STICK.L, 1e-6, 2000, 1);
    expect(inertiaAbout(thin, [0, 0])).toBeCloseTo(rodAboutCentreI(STICK.M, STICK.L), 6);
    const disc = discElements(FLYWHEEL.M, FLYWHEEL.R);
    expect(inertiaAbout(disc, [0, 0]) / (SHAPE_K.disc * FLYWHEEL.M * FLYWHEEL.R ** 2)).toBeCloseTo(1, 3);
    expect(totalMass(disc)).toBeCloseTo(FLYWHEEL.M, 12);
  });
});

describe('step 1: the hammer is easiest to spin about its balance point', () => {
  const cm = centreOfMass(hammer);
  const E = (x: number) => spinSplit(hammer, [x, 0], omegaHammer).total;

  it('the balance point sits in the handle, 28 cm from the butt and 3.5 cm short of the head', () => {
    expect(totalMass(hammer)).toBeCloseTo(0.57, 12);
    expect(cm[0]).toBeCloseTo(0.282, 3);
    expect(hammerHeadCentre - cm[0]).toBeCloseTo(0.035, 3);
    expect(cm[1]).toBeCloseTo(0, 12);
  });

  it('at 2 turns a second: 0.31 J about the balance point, 0.37 J through the head, 0.91 J at the middle of its length, 3.90 J at the butt', () => {
    expect(E(cm[0])).toBeCloseTo(0.3145, 3);
    expect(E(hammerHeadCentre)).toBeCloseTo(0.3705, 3);
    expect(E(hammerLength / 2)).toBeCloseTo(0.907, 3);
    expect(E(0)).toBeCloseTo(3.8996, 3);
    expect(E(0) / E(cm[0])).toBeGreaterThan(12);
  });

  it('a pin within 1.25 cm of the balance point costs less than 3 % extra', () => {
    expect(E(cm[0] + 0.0125) / E(cm[0])).toBeLessThan(1.03);
    expect(E(cm[0] - 0.0125) / E(cm[0])).toBeLessThan(1.03);
    expect(E(cm[0] + 0.03) / E(cm[0])).toBeGreaterThan(1.1);
  });
});

describe('step 2: a metre stick moved from its middle to its end', () => {
  it('needs four times the energy for the same spin, not twice', () => {
    const mid = spinSplit(stick, [0.5, 0], omegaStick), end = spinSplit(stick, [0, 0], omegaStick);
    expect(mid.total).toBeCloseTo(0.494, 3);
    expect(end.total).toBeCloseTo(1.974, 3);
    expect(end.total / mid.total).toBeCloseTo(4, 2);
  });

  it('the extra 1.48 J is the stick carried round a 50 cm circle at 3.1 m/s', () => {
    const end = spinSplit(stick, [0, 0], omegaStick);
    expect(end.d).toBeCloseTo(0.5, 12);
    expect(end.cmSpeed).toBeCloseTo(Math.PI, 12);
    expect(end.carry).toBeCloseTo(0.5 * STICK.M * Math.PI ** 2, 12);
    expect(end.carry).toBeCloseTo(1.48, 2);
  });

  it('pinned at an end, the far tip does 6.3 m/s, twice what either tip did about the middle', () => {
    expect(omegaStick * STICK.L).toBeCloseTo(6.28, 2);
    expect((omegaStick * STICK.L) / (omegaStick * STICK.L / 2)).toBe(2);
  });
});

describe('step 4: the flywheel on a rim pin, spun by a 0.5 W motor', () => {
  const Ic = inertiaAbout(flywheelElements(0), [0, 0]);
  const Ir = inertiaAbout(flywheelElements(FLYWHEEL.R), [0, 0]);

  it('60 rpm takes 0.44 J on the centre pin and 1.33 J on the rim pin: three times as much', () => {
    expect(energyForSpin(Ic, omega60)).toBeCloseTo(0.444, 3);
    expect(energyForSpin(Ir, omega60)).toBeCloseTo(1.332, 3);
    expect(Ir / Ic).toBeCloseTo(3, 3);
  });

  it('the extra 0.89 J is the centre carried round a 15 cm circle at 0.94 m/s', () => {
    const s = spinSplit(flywheelElements(FLYWHEEL.R), [0, 0], omega60);
    expect(s.cmSpeed).toBeCloseTo(0.942, 3);
    expect(s.carry).toBeCloseTo(0.888, 3);
    expect(s.aboutCm).toBeCloseTo(energyForSpin(Ic, omega60), 12);
  });

  it('the motor needs 0.89 s on the centre pin and 2.66 s on the rim pin', () => {
    expect(motorTime(Ic, omega60, FLYWHEEL.power)).toBeCloseTo(0.888, 3);
    expect(motorTime(Ir, omega60, FLYWHEEL.power)).toBeCloseTo(2.665, 3);
  });

  it('the stepped spin-up agrees with the closed form, and 0.44 J on the rim pin gives only 35 rpm', () => {
    const t = 1.7, dt = 1e-5;
    let E = 0, angle = 0;
    for (let s = 0; s < t - 1e-12; s += dt) {
      E += FLYWHEEL.power * dt;
      angle += omegaFromEnergy(Ir, E) * dt;
    }
    const run = motorSpinUp(Ir, FLYWHEEL.power, t);
    expect(run.energy).toBeCloseTo(E, 6);
    expect(run.angle).toBeCloseTo(angle, 3);
    expect(run.omega).toBeCloseTo(omegaFromEnergy(Ir, E), 6);
    const rpm = (omegaFromEnergy(Ir, energyForSpin(Ic, omega60)) * 60) / TAU;
    expect(rpm).toBeCloseTo(60 / Math.sqrt(3), 2);
    expect(Math.round(rpm)).toBe(35);
  });
});

describe('step 5: a rolling wheel is a disc on a rim pin', () => {
  it('a rolling disc pivots about its contact point with I = 3/2 M R²', () => {
    const M = 2, R = 0.15;
    expect(discContactI(M, R)).toBeCloseTo(1.5 * M * R * R, 12);
    expect(contactPointI(SHAPE_K.hoop, M, R)).toBeCloseTo(2 * M * R * R, 12);
  });

  it('½ Σ m v² of a rolling disc equals ½ I_contact ω² and ½ M v² + ½ I_cm ω²', () => {
    const M = FLYWHEEL.M, R = FLYWHEEL.R, v = 1.2, omega = -v / R; // rolling toward +x turns clockwise
    const disc = discElements(M, R, 0, R); // centre at height R, contact at the origin
    const rolling = kineticEnergyOfCloud(disc, [0, R], omega, [v, 0]);
    const aboutContact = kineticEnergyOfCloud(disc, [0, 0], omega);
    const Icm = inertiaAbout(disc, [0, R]);
    expect(rolling).toBeCloseTo(aboutContact, 10);
    expect(rolling).toBeCloseTo(0.5 * M * v * v + 0.5 * Icm * omega * omega, 10);
    expect(rolling).toBeCloseTo(0.5 * inertiaAbout(disc, [0, 0]) * omega * omega, 10);
  });
});

describe('step 6: the shift only starts from the centre of mass', () => {
  it('stick: one end to the other is not ⅓ML² + ML²; both ends have the same I', () => {
    const a = inertiaAbout(stick, [0, 0]), b = inertiaAbout(stick, [STICK.L, 0]);
    expect(b).toBeCloseTo(a, 10);
    expect(a + STICK.M * STICK.L ** 2).toBeGreaterThan(3.9 * b);
  });

  it('stick: middle to end adds M(L/2)², giving ⅓ML²', () => {
    const mid = inertiaAbout(stick, [0.5, 0]);
    expect(mid + STICK.M * 0.25).toBeCloseTo(inertiaAbout(stick, [0, 0]), 12);
    expect(inertiaAbout(stick, [0, 0]) / (STICK.M * STICK.L ** 2)).toBeCloseTo(1 / 3, 3);
  });

  it('hammer: head to butt plus M d² is wrong; balance point to butt plus M d² is right', () => {
    const cm = centreOfMass(hammer), M = totalMass(hammer);
    const Ibutt = inertiaAbout(hammer, [0, 0]);
    const fromHead = inertiaAbout(hammer, [hammerHeadCentre, 0]) + M * hammerHeadCentre ** 2;
    expect(fromHead / Ibutt).toBeCloseTo(1.26, 2);
    expect(inertiaAbout(hammer, cm) + M * cm[0] ** 2).toBeCloseTo(Ibutt, 12);
  });
});
