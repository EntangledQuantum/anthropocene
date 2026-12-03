import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BIKE, GEARS, LEGS, bikeHillForce, bikeResistance, bikeRun, fullPowerClimbSpeed, gearIsRight, legTorque,
} from '../../lib/physics/power-ch06.ts';
import { Arrow, C, CheckBar, Meter, SceneCard, Stage, useTask, type StageApi } from './scene.tsx';

/**
 * A rider at the foot of a 40 m, 10 % hill, still in the top gear she used on
 * the flat. One control, the shifter; then ride.
 *
 * Her legs make 250 W only near 90 rpm (`legPower`), and the gear sets how a
 * road speed turns into a cadence and a crank torque into a push at the wheel.
 * Too high a gear and the push can never reach the 78 N the hill takes: she
 * slows and stalls. Too low and her legs spin past their best and the power
 * meter sags. In the right gear the meter reads the full 250 W, and the speed
 * is whatever 250 W buys against the hill: P = F v.
 *
 * The world is drawn flat and rotated to the true grade (`Stage equal`). The
 * rider is held in place while the road slides under her; crank, legs and
 * road marks move through refs, readouts at ~8 Hz. Physics: `bikeRun` (RK4).
 *
 * Graded with `id`: ride in a gear that climbs within 3 % of the full-power
 * speed (`gearIsRight`).
 */
export interface GearUpTheGradeProps {
  id?: string;
  prompt?: string;
  explanation?: string;
}

const PLAY = 2.5;
const F_SCALE = 1.0 / 100;          // m of arrow per newton
const THETA = Math.atan(BIKE.grade);
const BB: [number, number] = [0, 0.32]; // bottom bracket, flat frame
const HIP: [number, number] = [-0.2, 0.98];
const CRANK = 0.17, THIGH = 0.46, SHIN = 0.47;
type Phase = 'ready' | 'running' | 'done';

export default function GearUpTheGrade({ id, prompt, explanation }: GearUpTheGradeProps) {
  const task = useTask(id, 'gear-up-the-grade');
  const [gear, setGear] = useState<number>(BIKE.startGear);
  const [phase, setPhase] = useState<Phase>('ready');
  const dev = GEARS[gear - 1];
  const run = useMemo(() => bikeRun(dev), [dev]);
  const [shown, setShown] = useState(run.states[0]);
  const crank = useRef<SVGGElement>(null);
  const legA = useRef<SVGPathElement>(null);
  const legB = useRef<SVGPathElement>(null);
  const marks = useRef<SVGGElement>(null);
  const stage = useRef<StageApi | null>(null);

  const pose = (angle: number) => {
    const s = stage.current;
    if (!s) return;
    if (crank.current) crank.current.setAttribute('transform', `rotate(${(-angle * 180) / Math.PI} ${s.sx(BB[0])} ${s.sy(BB[1])})`);
    [legA.current, legB.current].forEach((el, k) => el && el.setAttribute('d', legPath(s, angle + k * Math.PI)));
  };

  useEffect(() => {
    if (phase === 'ready') pose(0.6);
    if (phase !== 'running') return;
    let raf = 0, lastShown = 0, i = 0, angle = 0.6, lastT = 0;
    const t0 = performance.now();
    const st = run.states, end = st[st.length - 1];
    const frame = (now: number) => {
      const t = ((now - t0) / 1000) * PLAY;
      while (i < st.length - 2 && st[i + 1].t < t) i++;
      const a = st[i], b = st[Math.min(i + 1, st.length - 1)];
      const f = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 1;
      const x = a.x + f * (b.x - a.x), v = a.v + f * (b.v - a.v);
      angle -= (v / dev) * (Math.min(t, end.t) - lastT); // forward pedalling is clockwise
      lastT = Math.min(t, end.t);
      pose(angle);
      if (marks.current && stage.current) marks.current.setAttribute('transform', `translate(${-stage.current.len(x % 1)},0)`);
      if (t >= end.t) { setShown(end); setPhase('done'); return; }
      if (now - lastShown > 120) { lastShown = now; setShown({ ...a, x, v }); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, run]);

  const shift = (d: number) => {
    const g = Math.max(1, Math.min(GEARS.length, gear + d));
    if (g === gear) return;
    setGear(g); setPhase('ready'); setShown(bikeRun(GEARS[g - 1]).states[0]); task.touch();
  };
  const ride = () => { setShown(run.states[0]); setPhase('running'); task.touch(); };

  const finished = phase === 'done';
  const end = run.states[run.states.length - 1];
  const hill = bikeHillForce();
  const resist = bikeResistance(shown.v);
  const ok = finished && gearIsRight(dev);
  const miss = !finished ? 'Ride first, then check.'
    : run.stalled ? `In gear ${gear} her legs can push the wheel with ${(legTorque(0) / dev).toFixed(0)} N at most, and the hill alone takes ${hill.toFixed(0)} N. She stalls ${run.x.toFixed(1)} m up.`
    : `Gear ${gear}: her legs ${end.rpm < LEGS.peakRpm ? 'grind round' : 'spin'} at ${end.rpm.toFixed(0)} rpm and make only ${end.power.toFixed(0)} W, and she reaches the top doing ${end.v.toFixed(2)} m/s. Full power would climb at ${fullPowerClimbSpeed().toFixed(2)} m/s.`;

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="anth-btn" onClick={() => shift(-1)} disabled={phase === 'running' || gear === 1} aria-label="Shift to a lower gear">Lower</button>
          <span className="readout" style={{ minWidth: 92, textAlign: 'center', fontSize: 15 }}>gear {gear} of {GEARS.length}</span>
          <button type="button" className="anth-btn" onClick={() => shift(1)} disabled={phase === 'running' || gear === GEARS.length} aria-label="Shift to a higher gear">Higher</button>
          <button type="button" className="anth-btn" style={{ padding: '10px 20px', fontSize: 15, marginLeft: 8 }} onClick={ride} disabled={phase === 'running'}>
            {finished ? 'Ride again' : 'Ride'}
          </button>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 18 }}>
            <Meter label="Speed" value={shown.v.toFixed(2)} unit="m/s" color={C.velocity} />
            <Meter label="Legs" value={shown.rpm.toFixed(0)} unit="rpm" />
            <Meter label="Power" value={shown.power.toFixed(0)} unit="W" color={C.energy} />
          </span>
        </div>
        {id && <CheckBar verdict={task.verdict} done={task.done} onCheck={() => task.check(ok, { gear })} miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-2.6, 3.0]} y={[-0.7, 2.3]} height={300} equal
        label={`Rider on a 10 percent hill in gear ${gear}, ${shown.v.toFixed(1)} metres per second, ${shown.x.toFixed(0)} of ${BIKE.hill} metres up`}>
        {(s) => { stage.current = s; const deg = (THETA * 180) / Math.PI; return <>
          <g transform={`rotate(${-deg} ${s.sx(0)} ${s.sy(0)})`}>
            <rect x={s.sx(-12)} y={s.sy(0)} width={s.len(24)} height={s.len(1.2)} fill={C.grid} opacity={0.45} />
            <line x1={s.sx(-12)} x2={s.sx(12)} y1={s.sy(0)} y2={s.sy(0)} stroke={C.rule} strokeWidth={2} />
            <g ref={marks}>{Array.from({ length: 26 }, (_, k) => <line key={k} x1={s.sx(-12 + k)} x2={s.sx(-11.7 + k)} y1={s.sy(-0.12)} y2={s.sy(-0.12)} stroke={C.faint} strokeWidth={2} />)}</g>
            {[-0.55, 0.55].map((w) => <circle key={w} cx={s.sx(w)} cy={s.sy(0.34)} r={s.len(0.34)} fill="none" stroke={C.soft} strokeWidth={2.5} />)}
            {GEARS.map((g, k) => <circle key={g} cx={s.sx(-0.55)} cy={s.sy(0.34)} r={s.len(0.035 + 0.012 * (GEARS.length - 1 - k))}
              fill="none" stroke={k === gear - 1 ? C.force : C.faint} strokeWidth={k === gear - 1 ? 2.2 : 1} />)}
            <path d={`M${s.sx(-0.55)},${s.sy(0.34)}L${s.sx(BB[0])},${s.sy(BB[1])}L${s.sx(-0.16)},${s.sy(0.88)}L${s.sx(0.42)},${s.sy(0.88)}L${s.sx(0.55)},${s.sy(0.34)}M${s.sx(0.42)},${s.sy(0.88)}L${s.sx(0.47)},${s.sy(1.02)}M${s.sx(BB[0])},${s.sy(BB[1])}L${s.sx(0.42)},${s.sy(0.88)}`}
              fill="none" stroke={C.ink} strokeWidth={2.5} strokeLinejoin="round" />
            <path ref={legB} fill="none" stroke={C.faint} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
            <g ref={crank}>
              <line x1={s.sx(BB[0] - CRANK)} y1={s.sy(BB[1])} x2={s.sx(BB[0] + CRANK)} y2={s.sy(BB[1])} stroke={C.ink} strokeWidth={3} strokeLinecap="round" />
              <circle cx={s.sx(BB[0])} cy={s.sy(BB[1])} r={s.len(0.07)} fill={C.surface} stroke={C.ink} strokeWidth={2} />
            </g>
            <path d={`M${s.sx(HIP[0])},${s.sy(HIP[1])}L${s.sx(0.18)},${s.sy(1.5)}L${s.sx(0.47)},${s.sy(1.02)}`} fill="none" stroke={C.soft} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={s.sx(0.27)} cy={s.sy(1.7)} r={s.len(0.12)} fill={C.surface} stroke={C.soft} strokeWidth={2.5} />
            <path ref={legA} fill="none" stroke={C.soft} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
            {!(finished && run.stalled)
              ? <>
                <Arrow s={s} from={[0.95, 0.34]} to={[0.95 + shown.force * F_SCALE, 0.34]} color={C.force} label={`push ${shown.force.toFixed(0)} N`} labelSide={1} />
                <Arrow s={s} from={[-0.95, 0.34]} to={[-0.95 - resist * F_SCALE, 0.34]} color={C.force} label={`hill & road ${resist.toFixed(0)} N`} labelSide={-1} />
              </>
              : <text x={s.sx(0)} y={s.sy(2.15)} textAnchor="middle" fontSize={15} fill={C.warn}>stalled {run.x.toFixed(1)} m up: foot down</text>}
          </g>
          <text x={s.sx(-2.5)} y={s.sy(2.1)} fontSize={13} fill={C.faint}>10 % grade</text>
          <text x={s.sx(2.9)} y={s.sy(2.1)} textAnchor="end" fontSize={13} fill={C.faint} fontFamily="var(--font-mono)">
            {Math.min(shown.x, BIKE.hill).toFixed(1)} of {BIKE.hill} m up{finished && !run.stalled ? ` in ${run.t.toFixed(1)} s` : ''}
          </text>
        </>; }}
      </Stage>
    </SceneCard>
  );
}

/** A leg from hip to pedal, the knee bent forward: two-link inverse kinematics. */
function legPath(s: StageApi, angle: number): string {
  const px = BB[0] + CRANK * Math.cos(angle), py = BB[1] + CRANK * Math.sin(angle);
  const dx = px - HIP[0], dy = py - HIP[1];
  const d = Math.min(THIGH + SHIN - 1e-3, Math.hypot(dx, dy));
  const a = Math.acos((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d));
  const base = Math.atan2(dy, dx);
  const kx = HIP[0] + THIGH * Math.cos(base + a), ky = HIP[1] + THIGH * Math.sin(base + a);
  return `M${s.sx(HIP[0])},${s.sy(HIP[1])}L${s.sx(kx)},${s.sy(ky)}L${s.sx(px)},${s.sy(py)}`;
}
