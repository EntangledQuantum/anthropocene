import { useEffect, useMemo, useRef, useState } from 'react';
import { swingPendulum, type Swing } from '../../lib/physics/language-ch1.ts';
import {
  barGap, exactPeriod, G, GATHER_A, GATHER_B, gatherTimings, meanAndError, RELEASE, timingsToSeparate, type GatherSpec,
} from '../../lib/physics/measurement.ts';
import { C, CheckBar, Meter, SceneCard, useTask } from './scene.tsx';

/**
 * Two pendulums on strings 3 cm apart, and a crowd of one-swing stopwatch
 * timings of each. Hold the button and timings stream in; each lands as a dot
 * on a seconds ruler under its pendulum, and each pile carries a bar: its mean
 * ± its standard error. The bars narrow as 1/√n, fast and then grudgingly.
 *
 * The question the scene asks is the one every measurement answers: do these
 * two genuinely differ? Only when their bars clear each other.
 *
 * Timings are seeded draws from `thumbTiming` (measurement.ts): the true
 * period plus a gaussian miss on each press, and an optional constant `lag`
 * on every Stop. With `showTruth`, the true periods are marked, which is the
 * picture of a bias that no amount of averaging removes.
 *
 * With `id`, the scene grades itself: let go with the bars apart.
 */
export interface GatherTheTimingsProps {
  id?: string;
  prompt?: string;
  /** Constant extra delay on every Stop press, seconds. */
  lag?: number;
  /** Mark each pendulum's true period on the ruler. */
  showTruth?: boolean;
  /** Timings per second, per pendulum, while held. */
  rate?: number;
  explanation?: string;
}

const MAX = 400;
const DT = 1 / 600;
const PX_PER_M = 125;
const PIVOTS = [210, 430];
const PIVOT_Y = 22;
const RULER = { left: 56, right: 604, axis: 330 };
const ROWS = [246, 292];
const COLORS = [C.ink, 'var(--color-rose)'];

export default function GatherTheTimings({ id, prompt, lag = 0, showTruth = false, rate = 6, explanation }: GatherTheTimingsProps) {
  const task = useTask(id, 'gather-the-timings');
  const specs: GatherSpec[] = useMemo(() => [{ ...GATHER_A, lag }, { ...GATHER_B, lag }], [lag]);
  const data = useMemo(() => specs.map((s) => gatherTimings(s, MAX)), [specs]);
  const truths = specs.map((s) => exactPeriod(s.L, s.theta0));
  const clearsAt = useMemo(() => timingsToSeparate(specs[0], specs[1], MAX), [specs]);

  const holding = useRef(false);
  const count = useRef(0);
  const swings = useRef<Swing[]>([{ theta: RELEASE, omega: 0, t: 0 }, { theta: RELEASE, omega: 0, t: 0 }]);
  const strs = useRef<(SVGLineElement | null)[]>([null, null]);
  const bobs = useRef<(SVGGElement | null)[]>([null, null]);
  const [shown, setShown] = useState({ n: 0, on: false });

  useEffect(() => {
    let raf = 0, last = performance.now(), lastShown = 0;
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (holding.current) count.current = Math.min(MAX, count.current + rate * dt);
      for (let i = 0; i < 2; i++) {
        const L = specs[i].L;
        for (let k = 0; k < Math.round(dt / DT); k++) swings.current[i] = swingPendulum(swings.current[i], { L, g: G, m: 1 }, DT);
        const th = swings.current[i].theta, Lpx = L * PX_PER_M;
        const x = PIVOTS[i] + Lpx * Math.sin(th), y = PIVOT_Y + Lpx * Math.cos(th);
        strs.current[i]?.setAttribute('x2', String(x));
        strs.current[i]?.setAttribute('y2', String(y));
        bobs.current[i]?.setAttribute('transform', `translate(${x}, ${y})`);
      }
      if (now - lastShown > 125) { lastShown = now; setShown({ n: Math.floor(count.current), on: holding.current }); }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [specs, rate]);

  const hold = (on: boolean) => { holding.current = on; setShown({ n: Math.floor(count.current), on }); task.touch(); };
  const startOver = () => { count.current = 0; hold(false); };

  const n = shown.n;
  const sums = data.map((xs) => meanAndError(xs.slice(0, n)));
  const gap = n >= 2 ? barGap(sums[0], sums[1]) : NaN;
  const apart = n >= 2 && gap > 0;
  // The ruler spans the readings' spread; a late watch moves them right, so the ruler follows.
  const lo = 1.75, hi = 2.35 + Math.max(0, lag);
  const sx = (v: number) => RULER.left + ((Math.min(Math.max(v, lo), hi) - lo) / (hi - lo)) * (RULER.right - RULER.left);
  const ticks = Array.from({ length: Math.floor((hi - 1.8) / 0.1 + 1e-9) + 1 }, (_, k) => +(1.8 + 0.1 * k).toFixed(1));
  const jitter = (i: number) => (((i * 2654435761) >>> 0) % 1000) / 1000 - 0.5;

  const miss = shown.on ? 'Still timing. Let go first.'
    : n < 2 ? 'No bars yet: fewer than two timings each.'
    : `With ${n} timings each, the bars still overlap by ${(-gap).toFixed(3)} s.`;

  return (
    <SceneCard id={id} prompt={prompt}
      footer={
        <div style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="anth-btn"
              style={{ padding: '10px 20px', fontSize: 15, borderColor: shown.on ? C.warn : undefined, color: shown.on ? C.warn : undefined }}
              onPointerDown={(e) => { (e.target as Element).setPointerCapture(e.pointerId); hold(true); }}
              onPointerUp={() => hold(false)} onPointerCancel={() => hold(false)}
              onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); hold(true); } }}
              onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') hold(false); }}>
              {shown.on ? 'Timing…' : 'Hold to keep timing'}
            </button>
            <button type="button" className="anth-btn" onClick={startOver}>Start over</button>
            <span style={{ marginLeft: 'auto', display: 'flex', gap: 22 }}>
              <Meter label="Timings each" value={String(n)} />
              <Meter label={n < 2 ? 'Bars' : apart ? 'Bars apart by' : 'Bars overlap by'}
                value={n < 2 ? '–' : Math.abs(gap).toFixed(3)} unit={n < 2 ? undefined : 's'} color={n < 2 ? C.ink : apart ? C.ok : C.warn} />
            </span>
          </div>
          {id && <CheckBar verdict={task.verdict} done={task.done} onCheck={() => task.check(!shown.on && apart, { n, gap })} miss={miss}
            hit={<>{explanation}{clearsAt !== null && <> <span style={{ color: C.ink }}>This pair cleared at {clearsAt} timings each.</span></>}</>} />}
        </div>
      }>
      <svg viewBox="0 0 640 352" role="img" style={{ width: '100%', display: 'block', fontFamily: 'var(--font-sans)' }}
        aria-label={`Two pendulums, ${specs[0].L.toFixed(2)} and ${specs[1].L.toFixed(2)} metres. ${n} timings each. ${n < 2 ? '' : apart ? 'Bars apart.' : 'Bars overlap.'}`}>
        <line x1={PIVOTS[0] - 70} x2={PIVOTS[1] + 70} y1={PIVOT_Y} y2={PIVOT_Y} stroke={C.rule} strokeWidth={3} />
        {[0, 1].map((i) => {
          const Lpx = specs[i].L * PX_PER_M;
          return <g key={i}>
            <line ref={(el) => { strs.current[i] = el; }} x1={PIVOTS[i]} y1={PIVOT_Y} x2={PIVOTS[i]} y2={PIVOT_Y + Lpx} stroke={C.soft} strokeWidth={1.5} />
            <circle cx={PIVOTS[i]} cy={PIVOT_Y} r={4} fill={C.soft} />
            <g ref={(el) => { bobs.current[i] = el; }} transform={`translate(${PIVOTS[i]}, ${PIVOT_Y + Lpx})`}>
              <circle r={11} fill={C.surface} stroke={COLORS[i]} strokeWidth={2.5} />
            </g>
            <text x={PIVOTS[i] + (i === 0 ? -84 : 64)} y={PIVOT_Y + Lpx / 2} textAnchor={i === 0 ? 'end' : 'start'} fontSize={14} fill={COLORS[i]}>
              {i === 0 ? 'A' : 'B'} · {specs[i].L.toFixed(2)} m
            </text>
          </g>;
        })}

        {/* the record: one dot per one-swing timing, and each pile's bar */}
        <text x={RULER.left} y={206} fontSize={13} fill={C.soft}>One dot per timing of one swing · bar: mean ± standard error</text>
        {[0, 1].map((i) => {
          const s = sums[i], y = ROWS[i];
          return <g key={i}>
            <text x={RULER.left - 10} y={y + 5} textAnchor="end" fontSize={14} fill={COLORS[i]}>{i === 0 ? 'A' : 'B'}</text>
            {data[i].slice(0, n).map((v, k) => (
              <circle key={k} cx={sx(v)} cy={y + jitter(k + 977 * i) * 26} r={2.6} fill={COLORS[i]} opacity={0.45} />
            ))}
            {showTruth && <g>
              <line x1={sx(truths[i])} x2={sx(truths[i])} y1={y - 20} y2={y + 20} stroke={C.ok} strokeWidth={2} strokeDasharray="4 3" />
              {i === 0 && <text x={sx(truths[i]) - 6} y={y - 24} textAnchor="end" fontSize={12} fill={C.ok}>true period</text>}
            </g>}
            {n >= 2 && <g>
              <rect x={sx(s.mean - s.se)} y={y - 6} width={Math.max(2, sx(s.mean + s.se) - sx(s.mean - s.se))} height={12} rx={3}
                fill={COLORS[i]} fillOpacity={0.3} stroke={COLORS[i]} strokeWidth={2} />
              <line x1={sx(s.mean)} x2={sx(s.mean)} y1={y - 14} y2={y + 14} stroke={COLORS[i]} strokeWidth={2.5} />
            </g>}
          </g>;
        })}
        <line x1={RULER.left} x2={RULER.right} y1={RULER.axis} y2={RULER.axis} stroke={C.rule} strokeWidth={1.4} />
        {ticks.map((v) => <g key={v}>
          <line x1={sx(v)} x2={sx(v)} y1={RULER.axis - 4} y2={RULER.axis + 4} stroke={C.faint} />
          <text x={sx(v)} y={RULER.axis + 18} textAnchor="middle" fontSize={12} fill={C.faint} fontFamily="var(--font-mono)">{v.toFixed(1)}</text>
        </g>)}
        <text x={RULER.right} y={RULER.axis + 18} textAnchor="end" fontSize={12} fill={C.faint} dx={36}>s</text>
      </svg>
    </SceneCard>
  );
}
