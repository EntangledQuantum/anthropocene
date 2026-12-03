import { useEffect, useRef, useState } from 'react';
import { swingPendulum, type Swing } from '../../lib/physics/language-ch1.ts';
import { exactPeriod, G, periodFromRun, RELEASE, swingsIn } from '../../lib/physics/measurement.ts';
import { C, CheckBar, Meter, SceneCard, useTask } from './scene.tsx';

/**
 * A pendulum, a timing mark at the bottom of its swing, and a stopwatch with
 * one button. The learner's own thumb is the instrument: nothing here is
 * simulated noise. Each run lands as a dot on a strip of seconds per swing,
 * so runs over one swing scatter wide and runs over ten bunch tight.
 *
 * The watch reads the simulation clock (the same clock that moves the bob),
 * so a slow frame cannot make the watch disagree with what was on screen.
 * Swings are counted by eye: the nearest whole number (`swingsIn`). The true
 * period comes from `exactPeriod`, measurement.ts.
 *
 * With `id`, the scene grades itself: the last run must land within
 * `tolerance` of the true period.
 */
export interface TimeTheSwingsProps {
  id?: string;
  prompt?: string;
  /** String length, m. */
  length?: number;
  /** Seconds per swing that counts as a hit. */
  tolerance?: number;
  explanation?: string;
}

interface Run { elapsed: number; swings: number; period: number }

const DT = 1 / 600;
const PX_PER_M = 190;
const PIVOT: readonly [number, number] = [170, 26];
const STRIP = { left: 56, right: 600, y: 352, lo: 1.7, hi: 2.32 };

export default function TimeTheSwings({ id, prompt, length = 1, tolerance = 0.02, explanation }: TimeTheSwingsProps) {
  const task = useTask(id, 'time-the-swings');
  const T = exactPeriod(length, RELEASE);
  const swing = useRef<Swing>({ theta: RELEASE, omega: 0, t: 0 });
  const lastFrame = useRef(performance.now());
  const startedAt = useRef<number | null>(null);
  const crossings = useRef(0);
  const bob = useRef<SVGGElement>(null);
  const str = useRef<SVGLineElement>(null);
  const face = useRef<SVGTextElement>(null);
  const hand = useRef<SVGLineElement>(null);
  const [running, setRunning] = useState(false);
  const [shownSwings, setShownSwings] = useState(0);
  const [runs, setRuns] = useState<Run[]>([]);
  const Lpx = length * PX_PER_M;

  // Sim time right now: the last frame's time plus the wall time since it.
  const nowSim = () => swing.current.t + Math.min((performance.now() - lastFrame.current) / 1000, 0.05);

  useEffect(() => {
    let raf = 0, lastShown = 0;
    const frame = (now: number) => {
      const dt = Math.min((now - lastFrame.current) / 1000, 0.05);
      lastFrame.current = now;
      for (let k = 0; k < Math.round(dt / DT); k++) {
        const before = swing.current;
        const after = swingPendulum(before, { L: length, g: G, m: 1 }, DT);
        if (startedAt.current !== null && before.theta < 0 && after.theta >= 0) crossings.current += 1;
        swing.current = after;
      }
      const th = swing.current.theta;
      const x = PIVOT[0] + Lpx * Math.sin(th), y = PIVOT[1] + Lpx * Math.cos(th);
      str.current?.setAttribute('x2', String(x));
      str.current?.setAttribute('y2', String(y));
      bob.current?.setAttribute('transform', `translate(${x}, ${y})`);
      const el = startedAt.current === null ? null : Math.max(0, swing.current.t - startedAt.current);
      if (el !== null && face.current) face.current.textContent = `${el.toFixed(2)} s`;
      if (el !== null && hand.current) hand.current.setAttribute('transform', `rotate(${(el % 60) * 6} 470 112)`);
      if (now - lastShown > 125) { lastShown = now; setShownSwings(crossings.current); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [length, Lpx]);

  const press = () => {
    task.touch();
    if (startedAt.current === null) {
      startedAt.current = nowSim();
      crossings.current = 0;
      setShownSwings(0);
      setRunning(true);
      return;
    }
    const elapsed = nowSim() - startedAt.current;
    startedAt.current = null;
    setRunning(false);
    if (face.current) face.current.textContent = `${elapsed.toFixed(2)} s`;
    const swings = swingsIn(elapsed, T);
    setRuns((r) => [...r.slice(-11), { elapsed, swings, period: swings > 0 ? periodFromRun(elapsed, swings) : NaN }]);
  };

  const last = runs[runs.length - 1];
  const off = last && last.swings > 0 ? Math.abs(last.period - T) : Infinity;
  const hitNow = !running && off <= tolerance;
  const sx = (p: number) => STRIP.left + ((Math.min(Math.max(p, STRIP.lo), STRIP.hi) - STRIP.lo) / (STRIP.hi - STRIP.lo)) * (STRIP.right - STRIP.left);
  const ticks = [1.7, 1.8, 1.9, 2.0, 2.1, 2.2, 2.3];

  const miss = running ? 'The watch is still running.'
    : !last ? 'No run yet: the watch has not been started and stopped.'
    : last.swings === 0 ? `${last.elapsed.toFixed(2)} s is less than one swing.`
    : `${last.elapsed.toFixed(2)} s over ${last.swings} swing${last.swings > 1 ? 's' : ''} gives ${last.period.toFixed(3)} s per swing, ${off.toFixed(3)} s from the true period.${last.swings < 4 ? ` Both presses' misses land on ${last.swings === 1 ? 'that one swing' : `only ${last.swings} swings`}.` : ''}`;

  return (
    <SceneCard id={id} prompt={prompt}
      footer={
        <div style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="anth-btn" onClick={press}
              style={{ padding: '10px 22px', fontSize: 15, minWidth: 110, borderColor: running ? C.warn : undefined, color: running ? C.warn : undefined }}>
              {running ? 'Stop' : 'Start'}
            </button>
            <span style={{ marginLeft: 'auto', display: 'flex', gap: 22 }}>
              <Meter label="Swings" value={running ? String(shownSwings) : last ? String(last.swings) : '–'} />
              <Meter label="Period, last run" value={last && last.swings > 0 ? last.period.toFixed(3) : '–'} unit="s" />
            </span>
          </div>
          {id && <CheckBar verdict={task.verdict} done={task.done} onCheck={() => task.check(hitNow, last)} miss={miss}
            hit={<>{explanation} <span style={{ color: C.ink }}>The true period is {T.toFixed(3)} s.</span></>} />}
        </div>
      }>
      <svg viewBox="0 0 640 384" role="img" style={{ width: '100%', display: 'block', fontFamily: 'var(--font-sans)' }}
        aria-label={`Pendulum ${length} metre long and a stopwatch. ${running ? 'Watch running.' : 'Watch stopped.'} ${runs.length} runs timed.`}>
        {/* the pendulum, its release arc and the timing mark */}
        <line x1={PIVOT[0] - 70} x2={PIVOT[0] + 70} y1={PIVOT[1]} y2={PIVOT[1]} stroke={C.rule} strokeWidth={3} />
        <path d={`M${PIVOT[0] - Lpx * Math.sin(RELEASE)},${PIVOT[1] + Lpx * Math.cos(RELEASE)} A${Lpx},${Lpx} 0 0 0 ${PIVOT[0] + Lpx * Math.sin(RELEASE)},${PIVOT[1] + Lpx * Math.cos(RELEASE)}`}
          fill="none" stroke={C.grid} strokeDasharray="3 5" />
        <line x1={PIVOT[0]} x2={PIVOT[0]} y1={PIVOT[1] + Lpx - 26} y2={PIVOT[1] + Lpx + 28} stroke={C.warn} strokeWidth={1.5} strokeDasharray="4 3" />
        <text x={PIVOT[0]} y={PIVOT[1] + Lpx + 46} textAnchor="middle" fontSize={12} fill={C.faint}>timing mark</text>
        <line ref={str} x1={PIVOT[0]} y1={PIVOT[1]} x2={PIVOT[0]} y2={PIVOT[1] + Lpx} stroke={C.soft} strokeWidth={1.5} />
        <circle cx={PIVOT[0]} cy={PIVOT[1]} r={4} fill={C.soft} />
        <g ref={bob}><circle r={14} fill={C.surface} stroke={C.position} strokeWidth={2.5} /></g>
        <text x={PIVOT[0] - 96} y={PIVOT[1] + Lpx / 2} fontSize={13} fill={C.soft}>{length.toFixed(2)} m</text>

        {/* the stopwatch */}
        <line x1={470} x2={470} y1={34} y2={46} stroke={C.soft} strokeWidth={4} />
        <circle cx={470} cy={112} r={64} fill={C.surface} stroke={running ? C.warn : C.soft} strokeWidth={2.5} />
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i * Math.PI) / 6;
          return <line key={i} x1={470 + 56 * Math.sin(a)} y1={112 - 56 * Math.cos(a)} x2={470 + 62 * Math.sin(a)} y2={112 - 62 * Math.cos(a)} stroke={C.faint} />;
        })}
        <line ref={hand} x1={470} y1={112} x2={470} y2={58} stroke={C.ink} strokeWidth={2} strokeLinecap="round" />
        <text ref={face} x={470} y={150} textAnchor="middle" fontSize={17} fill={C.ink} fontFamily="var(--font-mono)">0.00 s</text>

        {/* the record: every run as seconds per swing */}
        <text x={STRIP.left} y={STRIP.y - 46} fontSize={13} fill={C.soft}>Your runs, seconds per swing</text>
        <line x1={STRIP.left} x2={STRIP.right} y1={STRIP.y} y2={STRIP.y} stroke={C.rule} strokeWidth={1.4} />
        {ticks.map((v) => <g key={v}>
          <line x1={sx(v)} x2={sx(v)} y1={STRIP.y - 4} y2={STRIP.y + 4} stroke={C.faint} />
          <text x={sx(v)} y={STRIP.y + 20} textAnchor="middle" fontSize={12} fill={C.faint} fontFamily="var(--font-mono)">{v.toFixed(1)}</text>
        </g>)}
        {task.done && <g>
          <line x1={sx(T)} x2={sx(T)} y1={STRIP.y - 34} y2={STRIP.y} stroke={C.ok} strokeWidth={1.5} />
          <text x={sx(T) + 6} y={STRIP.y - 26} fontSize={12} fill={C.ok}>true {T.toFixed(3)} s</text>
        </g>}
        {runs.filter((r) => r.swings > 0).map((r, i, all) => {
          const isLast = i === all.length - 1;
          const out = r.period < STRIP.lo || r.period > STRIP.hi;
          return <g key={i} opacity={isLast ? 1 : 0.6}>
            <circle cx={sx(r.period)} cy={STRIP.y - 10} r={isLast ? 6 : 5} fill={out ? 'none' : C.ink} stroke={C.ink} strokeWidth={1.5} />
            <text x={sx(r.period)} y={STRIP.y - 20} textAnchor="middle" fontSize={11} fill={C.faint} fontFamily="var(--font-mono)">{r.swings}</text>
          </g>;
        })}
        <text x={STRIP.right} y={STRIP.y - 46} textAnchor="end" fontSize={12} fill={C.faint}>number above a dot: swings in that run</text>
      </svg>
    </SceneCard>
  );
}
