import { describe, expect, it } from 'vitest';
import { RHO_WATER, floatDraft, heaveStep, sphericalCap, type Heave } from '../fluids.ts';
import {
  ANCHOR_BOAT, ANCHOR_MASS, ANCHOR_TANK, BOWL_STEEL, GRANITE_BLOCK, MODEL_SUB, RANK_MASS, RANK_POND,
  RHO_BRICK, RHO_ICE, RHO_LEAD, RHO_STEEL, SCALE_BEAKER, SUB_TANK_DEPTH,
  ballRadius, beakerLevel, bowlCapacity, bowlDraft, bowlInnerRadius, carriedVolume, displacedVolume,
  diveStep, driftSpeed, neutralBallast, overboardLevelChange, scaleReadings, smallestFloatingBowl,
  solidDomeRadius, subBuoyancy, subVolume, tankLevel, type Dive,
} from '../flotation.ts';

/* Lesson 3 — "Weight afloat, volume sunk" */

describe('the anchor heaved overboard lowers the water', () => {
  const V = ANCHOR_MASS / RHO_STEEL;
  const loaded = floatDraft(ANCHOR_BOAT, ANCHOR_BOAT.mass + ANCHOR_MASS);
  const empty = floatDraft(ANCHOR_BOAT, ANCHOR_BOAT.mass);

  it('aboard, the boat pushes aside 400 g of water for it; on the bottom, the anchor pushes aside 51 cm³', () => {
    expect(carriedVolume(ANCHOR_MASS) * 1e6).toBeCloseTo(400, 6);
    expect(displacedVolume(ANCHOR_MASS, RHO_STEEL) * 1e6).toBeCloseTo(50.96, 2);
  });

  it('the tank starts at 15.0 cm, falls 5.0 mm while the anchor is in the air, and ends 4.4 mm down', () => {
    const aboard = tankLevel(ANCHOR_TANK, ANCHOR_BOAT, loaded, V, 'aboard');
    const air = tankLevel(ANCHOR_TANK, ANCHOR_BOAT, empty, V, 'air');
    const sunk = tankLevel(ANCHOR_TANK, ANCHOR_BOAT, empty, V, 'water');
    expect(aboard).toBeCloseTo(0.15, 9);
    expect((air - aboard) * 1000).toBeCloseTo(-5.0, 6);
    expect((sunk - aboard) * 1000).toBeCloseTo(-4.36, 2);
    // the same answer as the closed form for any vertical-sided pond
    expect(sunk - aboard).toBeCloseTo(overboardLevelChange(ANCHOR_MASS, RHO_STEEL, ANCHOR_TANK.length * ANCHOR_TANK.width), 12);
  });

  it('the boat rises 2.5 cm once the anchor is out of it', () => {
    expect((loaded - empty) * 100).toBeCloseTo(2.5, 6);
  });

  it('the bobbing boat settles at the empty draft under the shared heave step', () => {
    let s: Heave = { draft: loaded, v: 0 };
    for (let i = 0; i < 240 * 8; i++) s = heaveStep(ANCHOR_BOAT, ANCHOR_BOAT.mass, s, 1 / 240);
    expect(s.draft).toBeCloseTo(empty, 4);
  });

  it('anything denser than water lowers the pond; anything that floats leaves it alone; nothing heaved overboard raises it', () => {
    for (const rho of [1001, 1900, 2700, 7850, 11340, 19300, 1e9]) expect(overboardLevelChange(5, rho, 10)).toBeLessThan(0);
    for (const rho of [100, 500, 917, 999]) expect(overboardLevelChange(5, rho, 10)).toBe(0);
    // even an infinitely dense body cannot lower it by more than its weight's worth of water
    expect(overboardLevelChange(5, 1e12, 10)).toBeGreaterThan(-5 / RHO_WATER / 10 - 1e-12);
  });
});

describe('the same steel floats as a bowl and sinks as a ball', () => {
  it('a 2 kg ball is 3.9 cm in radius and pushes aside only 255 g of water', () => {
    expect(ballRadius(BOWL_STEEL) * 100).toBeCloseTo(3.93, 2);
    expect(displacedVolume(BOWL_STEEL, RHO_STEEL) * RHO_WATER).toBeCloseTo(254.8 / 1000, 4);
  });

  it('the thickest bowl, a solid dome of radius 5.0 cm, can push aside only 255 g as well', () => {
    const R = solidDomeRadius(BOWL_STEEL);
    expect(R * 100).toBeCloseTo(4.95, 2);
    expect(bowlInnerRadius(BOWL_STEEL, R)).toBe(0);
    expect(bowlCapacity(R)).toBeCloseTo(BOWL_STEEL * RHO_WATER / RHO_STEEL, 9);
    expect(bowlDraft(BOWL_STEEL, R)).toBeNull();
  });

  it('it floats once it is 9.85 cm in radius: then it can push aside its own 2 kg', () => {
    const R = smallestFloatingBowl(BOWL_STEEL);
    expect(R * 100).toBeCloseTo(9.85, 2);
    expect(bowlCapacity(R)).toBeCloseTo(BOWL_STEEL, 9);
    expect(bowlDraft(BOWL_STEEL, R * 0.999)).toBeNull();
    expect(bowlDraft(BOWL_STEEL, R * 1.001)).not.toBeNull();
    // its wall is then about 4 mm of steel
    expect((R - bowlInnerRadius(BOWL_STEEL, R)) * 1000).toBeCloseTo(4.4, 1);
  });

  it('a wider bowl rides higher; at 10.4 cm its rim stands 1.05 cm clear', () => {
    const d = bowlDraft(BOWL_STEEL, 0.104)!;
    expect(sphericalCap(0.104, d) * RHO_WATER).toBeCloseTo(BOWL_STEEL, 9);
    expect((0.104 - d) * 100).toBeCloseTo(1.05, 2);
    expect(0.12 - bowlDraft(BOWL_STEEL, 0.12)!).toBeGreaterThan(0.104 - d);
  });
});

describe('a submarine hovers at any depth, or at none', () => {
  it('its 6-litre hull needs 2.00 kg of ballast to weigh what the water it pushes aside weighs', () => {
    expect(subVolume(MODEL_SUB) * 1000).toBeCloseTo(6, 9);
    expect(neutralBallast(MODEL_SUB)).toBeCloseTo(2.0, 9);
  });

  it('the water’s push stops growing once the hull is under, so no depth is special', () => {
    const under = subBuoyancy(MODEL_SUB, 0);
    for (const top of [0.05, 0.2, 0.5]) expect(subBuoyancy(MODEL_SUB, top)).toBeCloseTo(under, 9);
    expect(subBuoyancy(MODEL_SUB, -0.03)).toBeLessThan(under);
  });

  const run = (ballast: number, top: number, seconds: number): Dive => {
    let d: Dive = { top, v: 0 };
    for (let i = 0; i < seconds * 240; i++) d = diveStep(MODEL_SUB, ballast, d, 1 / 240, SUB_TANK_DEPTH);
    return d;
  };

  it('trimmed to neutral, it stays wherever it is put', () => {
    for (const top of [0.1, 0.3, 0.5]) expect(run(2.0, top, 20).top).toBeCloseTo(top, 6);
  });

  it('light, it rises and floats with part of its hull out; heavy, it settles on the floor', () => {
    const light = run(0.5, 0.3, 30);
    expect(light.top).toBeCloseTo(-0.03, 3); // 4.5 kg floats with 9 of its 12 cm under
    const heavy = run(2.2, 0.1, 30);
    expect(heavy.top).toBeCloseTo(SUB_TANK_DEPTH - MODEL_SUB.height, 9);
  });

  it('a few grams off neutral it creeps at a centimetre or two a second, a few hundred grams off it runs', () => {
    expect(Math.abs(driftSpeed(MODEL_SUB, 2.01)) * 100).toBeLessThan(2);
    expect(driftSpeed(MODEL_SUB, 2.01)).toBeGreaterThan(0);
    expect(driftSpeed(MODEL_SUB, 1.99)).toBeLessThan(0);
    expect(driftSpeed(MODEL_SUB, 2.3)).toBeGreaterThan(0.2);
    // and the simulation reaches that same steady speed
    const d = run(2.1, 0.0, 5);
    expect(d.v).toBeCloseTo(driftSpeed(MODEL_SUB, 2.1), 3);
  });
});

describe('what the water holds up, it pushes down on', () => {
  const total = GRANITE_BLOCK.mass + SCALE_BEAKER.glass + RHO_WATER * SCALE_BEAKER.water;

  it('the block is 1.35 kg of granite; the beaker and its water weigh 2.00 kg', () => {
    expect(GRANITE_BLOCK.mass).toBeCloseTo(1.35, 9);
    expect(scaleReadings(SCALE_BEAKER, GRANITE_BLOCK, 0.2).kitchen).toBeCloseTo(2.0, 9);
  });

  it('whatever the spring scale loses, the kitchen scale gains: the sum never changes', () => {
    for (let bottom = 0.012; bottom < 0.2; bottom += 0.007) {
      const r = scaleReadings(SCALE_BEAKER, GRANITE_BLOCK, bottom);
      expect(r.spring + r.kitchen).toBeCloseTo(total, 9);
    }
  });

  it('the level and the submerged volume agree: the water fills the beaker around the stone', () => {
    for (const bottom of [0.02, 0.05, 0.08, 0.11]) {
      const { level, submerged } = beakerLevel(SCALE_BEAKER, GRANITE_BLOCK, bottom);
      expect(level * SCALE_BEAKER.area).toBeCloseTo(SCALE_BEAKER.water + submerged, 12);
      expect(submerged).toBeGreaterThanOrEqual(0);
      expect(submerged).toBeLessThanOrEqual(GRANITE_BLOCK.volume);
    }
  });

  it('fully under, the kitchen scale reads 2.50 kg and the spring 0.85 kg', () => {
    const r = scaleReadings(SCALE_BEAKER, GRANITE_BLOCK, 0.015);
    expect(r.submerged).toBeCloseTo(GRANITE_BLOCK.volume, 12);
    expect(r.kitchen).toBeCloseTo(2.5, 9);
    expect(r.spring).toBeCloseTo(0.85, 9);
  });

  it('the kitchen scale reads 2.30 kg with 0.3 L of stone under, when the spring scale reads 1.05 kg', () => {
    // bottom chosen so that 0.3 L is under: level − bottom = 0.075 m
    const a = GRANITE_BLOCK.volume / GRANITE_BLOCK.height;
    const level = (SCALE_BEAKER.water + 0.0003) / SCALE_BEAKER.area;
    const r = scaleReadings(SCALE_BEAKER, GRANITE_BLOCK, level - 0.0003 / a);
    expect(r.kitchen).toBeCloseTo(2.3, 9);
    expect(r.spring).toBeCloseTo(1.05, 9);
  });
});

describe('the closing ranking: 20 kg heaved into a 10 m² pond', () => {
  const mm = (rho: number) => overboardLevelChange(RANK_MASS, rho, RANK_POND) * 1000;

  it('lead lowers it 1.82 mm, brick 0.95 mm, ice not at all, and hauling a steel anchor up raises it 1.75 mm', () => {
    expect(mm(RHO_LEAD)).toBeCloseTo(-1.82, 2);
    expect(mm(RHO_BRICK)).toBeCloseTo(-0.95, 2);
    expect(mm(RHO_ICE)).toBe(0);
    expect(-mm(RHO_STEEL)).toBeCloseTo(1.75, 2);
    // the volumes the lesson quotes: on the bottom, versus 20 litres in the boat
    expect(displacedVolume(RANK_MASS, RHO_LEAD) * 1000).toBeCloseTo(1.76, 2);
    expect(displacedVolume(RANK_MASS, RHO_BRICK) * 1000).toBeCloseTo(10.5, 1);
    expect(displacedVolume(RANK_MASS, RHO_STEEL) * 1000).toBeCloseTo(2.55, 2);
    expect(carriedVolume(RANK_MASS) * 1000).toBeCloseTo(20, 9);
    // nothing, however dense, lowers it more than 2 mm
    expect(-overboardLevelChange(RANK_MASS, 1e15, RANK_POND) * 1000).toBeLessThan(2);
    const order = [-mm(RHO_STEEL), mm(RHO_ICE), mm(RHO_BRICK), mm(RHO_LEAD)];
    // raises most → lowers most
    for (let i = 1; i < order.length; i++) expect(order[i]).toBeLessThan(order[i - 1]);
  });
});
