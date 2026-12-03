import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CAR_P, carAirForce, carDrive, carHillForce, carRun, carSteadySpeed } from '../../lib/physics/power-ch06.ts';
import { Arrow, C, CheckBar, Handle, Meter, SceneCard, Stage, useTask, type StageApi, type Vec } from './scene.tsx';

/**
 * The 60 kW car from the opening race reaches the foot of a long hill doing
 * 25 m/s, flat out. Drag the top of the road to set its grade, then drive.
 *
 * Above the car the forces along the road are laid tip to tail: the engine's
 * push, which at 25 m/s is P / v = 2400 N, then gravity's pull down the slope
 * and the air's drag coming back. Where the back arrows end short of the
 * start there is push to spare and the car gains speed; where they overshoot
 * it sags. The trace underneath records the drive.
 *
 * Graded with `id`: the steepest whole-percent grade at which the car still
 * holds 25 m/s (its steady speed there is at least 25, and one percent
 * steeper it is not). Physics: `carRun` (RK4), `carSteadySpeed`.
 */
export interface TiltTheMotorwayProps {
  id?: string;
  prompt?: string;
  startGrade?: number;
  explanation?: string;
}

const ROAD = 20;            // m of road drawn, horizontally
const CAR_AT = 8;           // m along, horizontally
const SC = 9 / 2400;        // m of arrow per newton
const SECONDS = 12;
const PLAY = 2;
const MAX_GRADE = 0.25;
type Phase = 'ready' | 'running' | 'done';

const opts = (grade: number) => ({ power: CAR_P.power, grade });
const holds = (grade: number) => carSteadySpeed(opts(grade)) >= CAR_P.holdSpeed;
const pct = (g: number) => Math.round(g * 100);
const fmtN = (f: number) => `${Math.round(f).toLocaleString('en-US')} N`;

export default function TiltTheMotorway({ id, prompt, startGrade = 0.08, explanation }: TiltTheMotorwayProps) {
  const task = useTask(id, 'tilt-the-motorway');
  const clip = useId().replace(/:/g, '');
  const [grade, setGrade] = useState(startGrade);
  const [phase, setPhase] = useState<Phase>('ready');
  const v0 = CAR_P.holdSpeed;
  const run = useMemo(() => carRun(opts(grade), v0, SECONDS), [grade, v0]);
  const [v, setV] = useState<number>(v0);
  const marks = useRef<SVGGElement>(null);
  const reveal = useRef<SVGRectElement>(null);
  const stage = useRef<StageApi | null>(null);
  const trace = useRef<StageApi | null>(null);

  useEffect(() => {
    if (phase !== 'running') return;
    let raf = 0, lastShown = 0, i = 0;
    const t0 = performance.now();
    const st = run, end = st[st.length - 1];
    const frame = (now: number) => {
      const t = Math.min(end.t, ((now - t0) / 1000) * PLAY);
      while (i < st.length - 2 && st[i + 1].t < t) i++;
      const a = st[i], b = st[i + 1] ?? a;
      const f = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
      const x = a.x + f * (b.x - a.x), vv = a.v + f * (b.v - a.v);
      if (marks.current && stage.current) marks.current.setAttribute('transform', `translate(${-stage.current.len(x % 3)},0)`);
      if (reveal.current && trace.current) reveal.current.setAttribute('width', String(Math.max(0, trace.current.sx(t) - trace.current.sx(0))));
      if (t >= end.t) { setV(end.v); setPhase('done'); return; }
      if (now - lastShown > 120) { lastShown = now; setV(vv); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, run]);

  const tilt = (p: Vec) => {
    const g = Math.max(0, Math.min(MAX_GRADE, Math.round((p[1] / ROAD) * 100) / 100));
    if (g === grade) return;
    setGrade(g); setPhase('ready'); setV(v0); task.touch();
  };
  const drive = () => { setV(v0); setPhase('running'); task.touch(); };

  const o = opts(grade);
  const th = Math.atan(grade);
  const u: Vec = [Math.cos(th), Math.sin(th)], n: Vec = [-Math.sin(th), Math.cos(th)];
  const at = (base: Vec, along: number, up: number): Vec => [base[0] + u[0] * along + n[0] * up, base[1] + u[1] * along + n[1] * up];
  const carBase: Vec = [CAR_AT, CAR_AT * grade];
  // While driving the arrows follow the speed; otherwise they show the forces at 25 m/s.
  const running = phase === 'running';
  const va = running ? v : v0;
  const push = carDrive(va, o), hill = carHillForce(o), air = carAirForce(va, o);
  const A = at(carBase, -(push * SC) / 2, 4.3);
  const E = at(A, push * SC, 0);
  const B = at(E, 0, -1.4);
  const Bh = at(B, -hill * SC, 0), Ba = at(Bh, -air * SC, 0);
  const finished = phase === 'done';
  const vEnd = run[run.length - 1].v;
  const back25 = carHillForce(o) + carAirForce(v0, o), push25 = carDrive(v0, o);
  const ok = finished && holds(grade) && !holds(grade + 0.01);
  const miss = !finished ? 'Drive first, then check.'
    : holds(grade) ? `At ${pct(grade)} % the hill and the air take ${fmtN(back25)}, less than the engine's ${fmtN(push25)} at 25 m/s: the car still gains, to ${vEnd.toFixed(2)} m/s in ${SECONDS} s. The road can be steeper.`
    : `At ${pct(grade)} % the hill and the air take ${fmtN(back25)}, more than the engine's ${fmtN(push25)} at 25 m/s: the car sags to ${vEnd.toFixed(2)} m/s in ${SECONDS} s.`;

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="anth-btn" style={{ padding: '10px 20px', fontSize: 15 }} onClick={drive} disabled={phase === 'running'}>
            {finished ? 'Drive again' : 'Drive'}
          </button>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 22 }}>
            <Meter label="Grade" value={`${pct(grade)}`} unit="%" />
            <Meter label="Speed" value={v.toFixed(2)} unit="m/s" color={C.velocity} />
            <Meter label="Engine" value={`${(CAR_P.power / 1000).toFixed(0)}`} unit="kW" color={C.energy} />
          </span>
        </div>
        {id && <CheckBar verdict={task.verdict} done={task.done} onCheck={() => task.check(ok, { grade })} miss={miss} hit={explanation} />}
      </div>}>
      <Stage x={[-1, 22]} y={[-1, 8.6]} height={300} equal
        label={`Car flat out on a ${pct(grade)} percent grade at ${v.toFixed(1)} metres per second`}>
        {(s) => { stage.current = s; const deg = (th * 180) / Math.PI; return <>
          <line x1={s.sx(0)} x2={s.sx(ROAD + 1)} y1={s.sy(0)} y2={s.sy(0)} stroke={C.grid} strokeDasharray="4 5" />
          <g transform={`rotate(${-deg} ${s.sx(0)} ${s.sy(0)})`}>
            <rect x={s.sx(0)} y={s.sy(0)} width={s.len(ROAD / Math.cos(th))} height={s.len(0.6)} fill={C.grid} opacity={0.5} />
            <line x1={s.sx(0)} x2={s.sx(ROAD / Math.cos(th))} y1={s.sy(0)} y2={s.sy(0)} stroke={C.rule} strokeWidth={2.5} />
            <svg x={s.sx(0)} y={s.sy(0)} width={s.len(ROAD / Math.cos(th))} height={s.len(0.6)} overflow="hidden">
              <g ref={marks}>{Array.from({ length: 10 }, (_, k) => <line key={k} x1={s.len(k * 3)} x2={s.len(k * 3 + 1.2)} y1={s.len(0.3)} y2={s.len(0.3)} stroke={C.faint} strokeWidth={2} />)}</g>
            </svg>
          </g>
          <g transform={`rotate(${-deg} ${s.sx(carBase[0])} ${s.sy(carBase[1])})`}>
            <rect x={s.sx(carBase[0] - 2.1)} y={s.sy(carBase[1] + 1.05)} width={s.len(4.2)} height={s.len(0.75)} rx={3} fill={C.surface} stroke={C.ink} strokeWidth={2} />
            <path d={`M${s.sx(carBase[0] - 1.2)},${s.sy(carBase[1] + 1.05)}L${s.sx(carBase[0] - 0.6)},${s.sy(carBase[1] + 1.6)}L${s.sx(carBase[0] + 0.7)},${s.sy(carBase[1] + 1.6)}L${s.sx(carBase[0] + 1.3)},${s.sy(carBase[1] + 1.05)}`} fill="none" stroke={C.ink} strokeWidth={2} />
            {[-1.3, 1.3].map((w) => <circle key={w} cx={s.sx(carBase[0] + w)} cy={s.sy(carBase[1] + 0.36)} r={s.len(0.36)} fill={C.surface} stroke={C.soft} strokeWidth={2} />)}
          </g>
          <Arrow s={s} from={A} to={E} color={C.force} label={`engine ${fmtN(push)}${running ? '' : ' at 25 m/s'}`} labelSide={-1} />
          <Arrow s={s} from={B} to={Bh} color={C.force} label={`gravity ${fmtN(hill)}`} labelSide={-1} />
          <Arrow s={s} from={Bh} to={Ba} color={C.force} width={2} label={`air ${fmtN(air)}`} labelSide={1} />
          {(() => { const p = at(A, 0, 0.4), q = at(A, 0, -1.8); return <line x1={s.sx(p[0])} y1={s.sy(p[1])} x2={s.sx(q[0])} y2={s.sy(q[1])} stroke={C.soft} strokeDasharray="3 3" />; })()}
          <text x={s.sx(ROAD) + 14} y={s.sy(ROAD * grade) + 24} textAnchor="end" fontSize={14} fill={C.soft} fontFamily="var(--font-mono)">{pct(grade)} %</text>
          {phase !== 'running' && <Handle s={s} at={[ROAD, ROAD * grade]} onChange={tilt} step={ROAD / 100} clamp={(p) => [ROAD, p[1]]} label="Grade of the road: drag the top of the hill" />}
        </>; }}
      </Stage>
      <Stage x={[0, SECONDS]} y={[15, 35]} height={140} axes={{ x: 'time (s)', y: 'speed (m/s)', xTicks: [0, 2, 4, 6, 8, 10, 12], yTicks: [15, 20, 25, 30, 35] }}
        label={`Speed over ${SECONDS} seconds of driving`}>
        {(s) => { trace.current = s; return <>
          <line x1={s.sx(0)} x2={s.sx(SECONDS)} y1={s.sy(25)} y2={s.sy(25)} stroke={C.soft} strokeDasharray="5 5" />
          <text x={s.sx(SECONDS) - 4} y={s.sy(25) - 6} textAnchor="end" fontSize={12} fill={C.soft}>25 m/s</text>
          <clipPath id={clip}><rect ref={reveal} x={s.sx(0)} y={s.sy(35)} height={s.sy(15) - s.sy(35)} width={finished ? s.sx(SECONDS) - s.sx(0) : 0} /></clipPath>
          {phase !== 'ready' && <polyline clipPath={`url(#${clip})`} fill="none" stroke={C.velocity} strokeWidth={2.5}
            points={run.map((p) => `${s.sx(p.t)},${s.sy(p.v)}`).join(' ')} />}
        </>; }}
      </Stage>
    </SceneCard>
  );
}
