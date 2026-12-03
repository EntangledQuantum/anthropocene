import { useEffect, useMemo, useRef, useState } from 'react';
import { FLYWHEEL, flywheelElements, inertiaAbout, omegaFromEnergy } from '../../lib/physics/axis-shift.ts';
import { TAU, radPerSecToRpm } from '../../lib/physics/rotation.ts';
import { Arrow, C, CheckBar, Meter, SceneCard, Stage, useTask, type StageApi } from './scene.tsx';

/**
 * A steel flywheel on the ice, seen from above, on a pin `offset` from its
 * centre. One control: hold the motor. While held it pours in a steady
 * 0.5 W, so the energy meter climbs at a steady rate and the wheel spins up
 * as ω = √(2E / I), with I summed over the wheel's pieces about the pin.
 * Let go and it coasts at whatever rate that energy bought.
 *
 * The rate is not shown while the motor runs. After you let go, a dashed
 * ghost of the wheel turns at the target rate beside it, so a wheel that is
 * too slow or too fast visibly drifts away from its ghost.
 *
 * With `id` and `targetRpm`, the scene grades itself on the coasting rate.
 * Physics: `inertiaAbout` / `omegaFromEnergy` from axis-shift.ts.
 */
export interface HoldTheMotorProps {
  id?: string;
  prompt?: string;
  /** Pin's distance from the wheel's centre, m. */
  offset?: number;
  targetRpm?: number;
  tolerance?: number;
  explanation?: string;
}

const R = FLYWHEEL.R;
const K_ARROW = 0.07; // metres of arrow per m/s

export default function HoldTheMotor({ id, prompt, offset = R, targetRpm = 60, tolerance = 2, explanation }: HoldTheMotorProps) {
  const graded = Boolean(id);
  const task = useTask(id, 'hold-the-motor');
  const I = useMemo(() => inertiaAbout(flywheelElements(offset), [0, 0]), [offset]);
  const target = (targetRpm * TAU) / 60;

  const energy = useRef(0), angle = useRef(0), ghost = useRef(0), on = useRef(false), clock = useRef(0);
  const wheel = useRef<SVGGElement>(null), ghostG = useRef<SVGGElement>(null);
  const stage = useRef<StageApi | null>(null);
  const [shown, setShown] = useState({ E: 0, t: 0, on: false, omega: 0 });

  useEffect(() => {
    let raf = 0, last = performance.now(), lastShown = 0;
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (on.current) { energy.current += FLYWHEEL.power * dt; clock.current += dt; }
      const omega = omegaFromEnergy(I, energy.current);
      angle.current += omega * dt;
      if (on.current) ghost.current = angle.current; else ghost.current += target * dt;
      const s = stage.current;
      if (s) {
        const rot = (a: number) => `rotate(${(-a * 180) / Math.PI},${s.sx(0)},${s.sy(0)})`;
        wheel.current?.setAttribute('transform', rot(angle.current));
        ghostG.current?.setAttribute('transform', rot(ghost.current));
      }
      if (now - lastShown > 120) {
        lastShown = now;
        setShown({ E: energy.current, t: clock.current, on: on.current, omega });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [I, target]);

  const setOn = (v: boolean) => { on.current = v; setShown((p) => ({ ...p, on: v })); task.touch(); };
  const reset = () => {
    on.current = false; energy.current = 0; clock.current = 0; angle.current = 0; ghost.current = 0;
    setShown({ E: 0, t: 0, on: false, omega: 0 });
    task.touch();
  };

  const rpm = radPerSecToRpm(shown.omega);
  const off = rpm - targetRpm;
  const hit = graded && !shown.on && shown.E > 0 && Math.abs(off) <= tolerance;
  const miss = shown.on
    ? 'The motor is still running: let go first.'
    : shown.E === 0
      ? 'Run the motor first.'
      : `It turns at ${rpm.toFixed(0)} rpm, ${Math.abs(off).toFixed(0)} rpm ${off < 0 ? 'slower than' : 'faster than'} its ghost, on ${shown.E.toFixed(2)} J.${off > 0 ? ' Nothing slows it here, so start over.' : ''}`;

  const coasting = !shown.on && shown.E > 0;
  const span = offset + R + 0.04;
  const v = (r: number) => shown.omega * r * K_ARROW;

  return (
    <SceneCard id={graded ? id : undefined} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="anth-btn"
            style={{ padding: '10px 20px', fontSize: 15, borderColor: shown.on ? C.energy : undefined, color: shown.on ? C.energy : undefined }}
            onPointerDown={(e) => { (e.target as Element).setPointerCapture(e.pointerId); setOn(true); }}
            onPointerUp={() => setOn(false)} onPointerCancel={() => setOn(false)}
            onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); setOn(true); } }}
            onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') setOn(false); }}>
            {shown.on ? 'Motor running…' : 'Hold the motor'}
          </button>
          <button type="button" className="anth-btn" onClick={reset}>Start over</button>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 22 }}>
            <Meter label="Motor on for" value={shown.t.toFixed(2)} unit="s" />
            <Meter label="Energy in" value={shown.E.toFixed(2)} unit="J" color={C.energy} />
            <Meter label="Turning at" value={coasting ? rpm.toFixed(0) : '–'} unit="rpm" color={C.velocity} />
          </span>
        </div>
        {graded && <CheckBar verdict={task.verdict} done={task.done}
          onCheck={() => task.check(hit, { E: shown.E, rpm })} miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-span, span]} y={[-span, span]} height={330} equal
        label={`A flywheel pinned ${(offset * 100).toFixed(0)} centimetres from its centre${coasting ? `, turning at ${rpm.toFixed(0)} rpm` : ''}.`}>
        {(s) => {
          stage.current = s;
          const P = (x: number, y: number) => [s.sx(x), s.sy(y)] as const;
          const [cx, cy] = P(offset, 0);
          return <>
            {offset > 0 && <circle cx={s.sx(0)} cy={s.sy(0)} r={s.len(offset)} fill="none" stroke={C.position} strokeDasharray="5 5" strokeWidth={1.5} />}
            {coasting && <g ref={ghostG}>
              <circle cx={cx} cy={cy} r={s.len(R)} fill="none" stroke={C.ink} strokeOpacity={0.5} strokeDasharray="3 6" strokeWidth={2} />
            </g>}
            <g ref={wheel}>
              <circle cx={cx} cy={cy} r={s.len(R)} fill={C.surface} stroke={C.soft} strokeWidth={2.5} />
              <circle cx={cx} cy={cy} r={s.len(R * 0.82)} fill="none" stroke={C.grid} strokeWidth={1.5} />
              {[0, 1, 2, 3, 4, 5].map((k) => {
                const a = (k * TAU) / 6;
                return <line key={k} x1={cx} y1={cy} x2={s.sx(offset + 0.82 * R * Math.cos(a))} y2={s.sy(0.82 * R * Math.sin(a))} stroke={C.grid} strokeWidth={2} />;
              })}
              <circle cx={cx} cy={cy} r={5} fill={C.position} />
              {shown.omega > 0.05 && <>
                <Arrow s={s} from={[offset, 0]} to={[offset, v(offset)]} color={C.velocity} width={2.5} />
                <Arrow s={s} from={[offset + R, 0]} to={[offset + R, v(offset + R)]} color={C.velocity} width={2.5} />
              </>}
            </g>
            {coasting && <text x={s.sx(span) - 4} y={s.sy(span) + 16} textAnchor="end" fontSize={12} fill={C.soft}>dashed: a ghost turning at {targetRpm} rpm</text>}
            <circle cx={s.sx(0)} cy={s.sy(0)} r={6} fill={C.ink} stroke={C.surface} strokeWidth={2} />
            <text x={s.sx(0) - 12} y={s.sy(0) + 4} textAnchor="end" fontSize={12} fill={C.ink} stroke="var(--color-surface)" strokeWidth={4} paintOrder="stroke">pin</text>
            <line x1={s.sx(-span + 0.02)} x2={s.sx(-span + 0.12)} y1={s.sy(-span + 0.02)} y2={s.sy(-span + 0.02)} stroke={C.faint} strokeWidth={2} />
            <text x={s.sx(-span + 0.12) + 6} y={s.sy(-span + 0.02) + 4} fontSize={12} fill={C.faint} fontFamily="var(--font-mono)">10 cm</text>
          </>;
        }}
      </Stage>
      <p className="hud-label" style={{ margin: '6px 0 0' }}>
        Seen from above · 2 kg steel flywheel, 15 cm radius · motor delivers {FLYWHEEL.power} W while held · iris: the wheel's centre and its path
      </p>
    </SceneCard>
  );
}
