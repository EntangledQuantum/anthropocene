/** Scenario pack — University Physics, Chapter 15, lesson 3 (The hand keeps the beat).
 *
 *  Registered automatically by the glob in `../estimate-scenarios.ts`. The truth
 *  is computed from `src/lib/physics/wave-beat-ch15.ts`, whose tests pin it.
 */
import type { EstimateScenario } from '../estimate-scenarios.ts';
import { ropeWavelength, swellSpeed, swellWavelength } from '../../../lib/physics/wave-beat-ch15.ts';

export const estimate: Record<string, EstimateScenario> = {
  /* Deep-water swell with crests 12 s apart runs at gT/2π ≈ 18.7 m/s: λ = vT ≈ 225 m. */
  'up-ch15-l3-swell-gap': {
    quantity: `the distance between swell crests that pass a buoy every 12 s, running at ${swellSpeed(12).toFixed(1)} m/s`,
    unit: 'm',
    logRange: [0, 4],
    logStart: 1,
    withinFactor: 1.3,
    truth: () => swellWavelength(12),
    landmarks: [
      { value: ropeWavelength(1, 0.25, 1), label: 'the motor’s rope at 1 N' },
      { value: 30, label: 'a fishing boat' },
      { value: 1000, label: 'a kilometre' },
    ],
  },
};
