import { useMemo, useRef, useState } from 'react';
import { centerOfMass, kickToLandAt, shellRun, type Vec } from '../../lib/physics/center-of-mass.ts';
import { C, CheckBar, Handle, SceneCard, useTask } from './scene.tsx';
import { ShellField, ShellKey, useShellFlight } from './shell-kit-ch08.tsx';

/**
 * The shell will burst level at its apex and the light piece is known to land
 * on the flag. One control: slide the catcher along the ground to where the
 * heavy piece will come down, then fire. The scene grades the shot itself
 * when the last piece lands.
 *
 * The answer is a weighted average, not a mirror image: the centre of mass
 * lands where the shell would have (the ▾), and the heavy piece sits closer
 * to it in proportion to its mass. Physics: `kickToLandAt` / `shellRun` in
 * center-of-mass.ts; center-of-mass.test.ts pins the 55 m.
 */
export interface CatchTheOtherHalfProps {
  id?: string;
  prompt?: string;
  range?: number;
  height?: number;
  m1?: number;
  m2?: number;
  /** Where the light piece lands, m. */
  flag?: number;
  catcherStart?: number;
  /** Half-width of the catcher, m. */
  tolerance?: number;
  explanation?: string;
}

const POLE = 5;   // the catcher's grip sits on a pole above the basket, m

export default function CatchTheOtherHalf({
  id, prompt, range = 40, height = 15, m1 = 1, m2 = 2, flag = 10, catcherStart = 30, tolerance = 1.5, explanation,
}: CatchTheOtherHalfProps) {
  const task = useTask(id, 'catch-the-other-half');
  const [catcher, setCatcher] = useState(catcherStart);
  const run = useMemo(() => shellRun(range, height, m1, m2, kickToLandAt(range, height, m1, flag)), [range, height, m1, m2, flag]);
  const x2 = run.pieces[1].xLand;
  const off = x2 - catcher;
  const caught = Math.abs(off) <= tolerance;
  // The flight reports its landing from a rAF callback; read the latest grade through a ref.
  const grade = useRef(() => {});
  grade.current = () => task.check(caught, { catcher });
  const rig = useShellFlight(run, () => grade.current());
  const { flight } = rig;
  const cmLand = centerOfMass([{ m: m1, x: run.pieces[0].xLand }, { m: m2, x: x2 }])[0];

  const lo = range / 2 + 2, hi = 74;
  const move = (p: Vec) => {
    if (flight.running) return;
    setCatcher(Math.round(Math.min(hi, Math.max(lo, p[0])) * 2) / 2);
    flight.reset();
    task.touch();
  };

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<CheckBar label="Fire" verdict={task.verdict} done={task.done}
        disabled={flight.running}
        onCheck={flight.play}
        miss={`The ${m2} kg piece came down at ${x2.toFixed(0)} m, ${Math.abs(off).toFixed(0)} m ${off < 0 ? 'short of' : 'past'} your catcher. The two pieces balance at ${cmLand.toFixed(0)} m.`}
        hit={explanation} />}>
      <ShellField run={run} rig={rig}
        label={`Catcher at ${catcher} metres. The ${m1} kilogram piece lands at the flag, ${flag} metres.`}
        under={(s) => {
          const w = s.len(tolerance), g0 = s.sy(0);
          const hitNow = flight.landed && caught;
          return <>
            <line x1={s.sx(flag)} x2={s.sx(flag)} y1={g0} y2={s.sy(4.2)} stroke={C.soft} strokeWidth={1.5} />
            <path d={`M${s.sx(flag)},${s.sy(4.2)} l16,5 l-16,5 Z`} fill={C.soft} />
            <text x={s.sx(flag) + 4} y={s.sy(4.2) - 6} textAnchor="middle" fontSize={12} fill={C.soft}>{m1} kg lands here</text>
            <path d={`M${s.sx(catcher) - w},${g0 - s.len(2.2)} L${s.sx(catcher) - w * 0.75},${g0} L${s.sx(catcher) + w * 0.75},${g0} L${s.sx(catcher) + w},${g0 - s.len(2.2)}`}
              fill="none" stroke={hitNow ? C.ok : C.ink} strokeWidth={2.5} strokeLinejoin="round" />
            <line x1={s.sx(catcher)} x2={s.sx(catcher)} y1={g0 - s.len(1.1)} y2={s.sy(POLE)} stroke={C.faint} strokeWidth={1.5} />
            <text x={s.sx(catcher)} y={s.sy(POLE) - 16} textAnchor="middle" fontSize={13} fill={C.ink} fontFamily="var(--font-mono)">{catcher.toFixed(1)} m</text>
          </>;
        }}>
        {(s) => <Handle s={s} at={[catcher, POLE]} onChange={move} step={0.5} label="Catcher: drag along the ground" />}
      </ShellField>
      <ShellKey m1={m1} m2={m2} extra="white basket: your catcher" />
    </SceneCard>
  );
}
