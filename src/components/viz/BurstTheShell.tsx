import { useMemo, useState } from 'react';
import { shellRun, type Vec } from '../../lib/physics/center-of-mass.ts';
import { Arrow, C, Handle, Meter, SceneCard } from './scene.tsx';
import { ShellField, ShellKey, useShellFlight } from './shell-kit-ch08.tsx';

/**
 * A firework shell bursts at the top of its arc. One control: drag the burst
 * arrow, the impulse on the light piece (the heavy piece gets the same arrow
 * reversed), then launch. Whatever the burst, the iris ⊕ at the pieces'
 * centre of mass rides the dashed parabola until the first piece lands —
 * then the ground pushes, the trail dims and the meter leaves zero.
 *
 * Ungraded: it is the payoff picture for the opening bet. Physics:
 * `shellRun` / `shellStateAt` in center-of-mass.ts.
 */
export interface BurstTheShellProps {
  prompt?: string;
  range?: number;
  height?: number;
  m1?: number;
  m2?: number;
  /** Starting impulse on the light piece, N·s. */
  kick?: [number, number];
}

const SCALE = 0.55;   // metres of arrow per N·s
const JMAX = 12;      // keeps every piece on the field

export default function BurstTheShell({ prompt, range = 40, height = 15, m1 = 1, m2 = 2, kick = [10, 0] }: BurstTheShellProps) {
  const [J, setJ] = useState<Vec>(kick);
  const run = useMemo(() => shellRun(range, height, m1, m2, J), [range, height, m1, m2, J[0], J[1]]);
  const rig = useShellFlight(run);
  const { flight } = rig;
  const apex = run.launch.apex;
  const tip: Vec = [apex[0] + J[0] * SCALE, apex[1] + J[1] * SCALE];
  const back: Vec = [apex[0] - J[0] * SCALE, apex[1] - J[1] * SCALE];
  const Jmag = Math.hypot(J[0], J[1]);
  const clamp = (p: Vec): Vec => {
    let jx = (p[0] - apex[0]) / SCALE, jy = (p[1] - apex[1]) / SCALE;
    const m = Math.hypot(jx, jy);
    if (m > JMAX) { jx *= JMAX / m; jy *= JMAX / m; }
    return [apex[0] + Math.round(jx) * SCALE, apex[1] + Math.round(jy) * SCALE];
  };
  const showArrows = !flight.running;

  return (
    <SceneCard prompt={prompt}
      footer={<div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" className="anth-btn" onClick={flight.play} disabled={flight.running}>
          {flight.running ? 'Flying…' : 'Launch'}
        </button>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 22 }}>
          <Meter label="Burst impulse" value={Jmag.toFixed(0)} unit="N·s" color={C.force} />
          <Meter label="Centre of mass off the dashed path" value={flight.offPath.toFixed(2)} unit="m" color={C.position} />
        </span>
      </div>}>
      <ShellField run={run} rig={rig}
        label={`Shell of ${m1 + m2} kilograms bursting at the top of its arc into ${m1} and ${m2} kilogram pieces. Burst impulse ${Jmag.toFixed(0)} newton seconds.`}>
        {(s) => <>
          {showArrows && Jmag > 0.5 && <>
            <Arrow s={s} from={apex} to={back} color={C.force} width={2.5} dash="6 4" label={`on ${m2} kg`} labelSide={-1} />
            <Arrow s={s} from={apex} to={tip} color={C.force} label={`on ${m1} kg`} />
          </>}
          {showArrows && <Handle s={s} at={tip} color={C.force} step={SCALE} label="Burst impulse on the light piece: drag its tip"
            clamp={clamp} onChange={(p) => { setJ([Math.round((p[0] - apex[0]) / SCALE), Math.round((p[1] - apex[1]) / SCALE)]); }} />}
        </>}
      </ShellField>
      <ShellKey m1={m1} m2={m2} extra="amber: the burst’s equal and opposite pushes" />
    </SceneCard>
  );
}
