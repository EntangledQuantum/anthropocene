import { useMemo, useRef, useState } from 'react';
import { PENCIL, lengthLabel, pencilRun } from '../../lib/physics/equilibrium-ch7.ts';
import { C, CheckBar, Meter, SceneCard, Stage, useTask, type StageApi } from './scene.tsx';
import { useFrames } from './coaster-kit.tsx';

/**
 * A pencil on its tip, which sits in a tiny dent so it cannot slide. Choose
 * how far off-centre its top starts, let go, and watch.
 *
 * Under the pencil, a live record: how far the top is off-centre, on a scale
 * where every gridline is a thousand times the one below. On that scale the
 * growth is a straight line, and each earlier run stays drawn faintly, so the
 * runs stack up as parallel lines a fixed time apart.
 *
 * Physics: `pencilRun` (a uniform rod pivoting on its tip, θ″ = (3g/2L) sin θ,
 * velocity Verlet). Graded, with `target`: it must take at least that long to
 * hit the table.
 */
export interface TopplePencilProps {
  id?: string;
  prompt?: string;
  explanation?: string;
  /** Offsets of the top from directly above the tip, metres. 0 = upright. */
  offsets?: number[];
  /** Graded: seconds it must stand before hitting the table. */
  target?: number;
}

const L = PENCIL.length;
const T_MAX = 3;
const LOG: [number, number] = [-10.5, -0.5];
const GRID: [number, string][] = [[-9, '1 nm'], [-6, '1 µm'], [-3, '1 mm']];
const STRIP_X: [number, number] = [0, T_MAX];

const offsetLabel = (o: number) => (o === 0 ? 'Upright' : lengthLabel(o));
const topOff = (th: number) => L * Math.sin(th);

const runs = new Map<number, ReturnType<typeof pencilRun>>();
/** Earlier runs, kept so their faint traces cost nothing to redraw. */
function runOf(o: number) {
  let r = runs.get(o);
  if (!r) { r = pencilRun(o, 4); runs.set(o, r); }
  return r;
}

function pathFor(s: StageApi, t: number[], th: number[], upTo = Infinity): string {
  const pts: string[] = [];
  for (let i = 0; i < t.length && t[i] <= upTo; i++) {
    const d = topOff(th[i]);
    if (d <= 0 || t[i] > T_MAX) continue;
    pts.push(`${s.sx(t[i]).toFixed(1)},${s.sy(Math.max(LOG[0], Math.log10(d))).toFixed(1)}`);
  }
  return pts.length > 1 ? `M${pts.join('L')}` : '';
}

export default function TopplePencil({ id, prompt, explanation, offsets = [0, 1e-3], target }: TopplePencilProps) {
  const task = useTask(id, 'topple-pencil');
  const [offset, setOffset] = useState(offsets[0]);
  const [phase, setPhase] = useState<'rest' | 'run' | 'done'>('rest');
  const [clock, setClock] = useState(0);
  const [past, setPast] = useState<number[]>([]);
  const run = useMemo(() => pencilRun(offset, id ? 4 : 6), [offset, id]);
  const t0 = useRef(0);
  const tNow = useRef(0);
  const live = useRef(false);
  const lastShown = useRef(0);
  const pencil = useRef<SVGGElement>(null);
  const trace = useRef<SVGPathElement>(null);
  const strip = useRef<StageApi | null>(null);
  const pending = useRef<null | (() => void)>(null);

  const endT = run.fall ?? run.t[run.t.length - 1];
  const thAt = (t: number) => {
    let i = 0;
    while (i < run.t.length - 1 && run.t[i + 1] <= t) i++;
    return run.th[i];
  };

  useFrames((_dt, now) => {
    if (!live.current) return;
    const t = Math.min((now - t0.current) / 1000, endT);
    tNow.current = t;
    const th = thAt(t);
    pencil.current?.setAttribute('transform', `rotate(${((th * 180) / Math.PI).toFixed(4)})`);
    if (strip.current) trace.current?.setAttribute('d', pathFor(strip.current, run.t, run.th, t));
    if (now - lastShown.current > 125 || t >= endT) { lastShown.current = now; setClock(t); }
    if (t >= endT) {
      live.current = false;
      setPhase('done');
      pending.current?.();
      pending.current = null;
    }
  });

  const pick = (o: number) => {
    if (phase === 'run') return;
    setOffset(o);
    setPhase('rest');
    setClock(0);
    pencil.current?.setAttribute('transform', 'rotate(0)');
    trace.current?.setAttribute('d', '');
    task.touch();
  };

  const letGo = () => {
    t0.current = performance.now();
    live.current = true;
    setClock(0);
    setPhase('run');
    const fall = run.fall;
    const ok = target !== undefined && fall !== null && fall >= target;
    pending.current = () => {
      if (offset > 0) setPast((p) => (p.includes(offset) ? p : [...p, offset]));
      if (id) task.check(ok, { offset, fall });
    };
  };

  const fell = phase === 'done' && run.fall !== null;
  const miss = run.fall !== null && target !== undefined
    ? `Balanced to ${lengthLabel(offset)}, it hit the table after ${run.fall.toFixed(2)} s: ${(target - run.fall).toFixed(2)} s short of ${target} s.`
    : undefined;
  const deg = (thAt(clock) * 180) / Math.PI;

  return (
    <SceneCard id={id} prompt={prompt}
      footer={<div style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
          <Meter label={fell ? 'Hit the table at' : 'Standing for'} value={clock.toFixed(2)} unit="s" color={fell ? C.warn : C.ink} />
          <Meter label="Top off-centre" value={phase === 'rest' ? offsetLabel(offset) : topOff(thAt(clock)) > 0 ? lengthLabel(topOff(thAt(clock))) : 'none'} color={C.position} />
          {phase === 'done' && run.fall === null && <Meter label="Tilt" value={deg.toFixed(1)} unit="°" />}
        </div>
        {id ? <CheckBar verdict={task.verdict} done={task.done} label="Let go" disabled={phase === 'run'} onCheck={letGo}
          miss={miss} hit={explanation} />
          : <div><button type="button" className="anth-btn anth-btn-primary" onClick={letGo} disabled={phase === 'run'}>Let go</button></div>}
      </div>}>
      <div role="radiogroup" aria-label="How far off-centre the top starts" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10, alignItems: 'center' }}>
        <span style={{ fontSize: 13, color: C.soft, marginRight: 4 }}>Top starts off-centre by</span>
        {offsets.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={o === offset} className="anth-btn"
            onClick={() => pick(o)} disabled={phase === 'run'}
            style={{ padding: '3px 10px', fontSize: 13, fontFamily: 'var(--font-mono)',
              borderColor: o === offset ? 'var(--color-accent)' : undefined, color: o === offset ? 'var(--color-ink)' : C.soft }}>
            {offsetLabel(o)}
          </button>
        ))}
      </div>
      <Stage x={[-0.25, 0.35]} y={[-0.02, 0.21]} height={230} equal label={`A pencil on its tip, top ${offsetLabel(offset)} off-centre.`}>
        {(s) => {
          const tip = [s.sx(0), s.sy(0)];
          const px = s.len(1);
          const w = 0.0075 * px, cone = 0.022 * px, len = L * px;
          return <>
            <rect x={0} y={tip[1]} width={s.W} height={s.H - tip[1]} fill="var(--color-rule)" opacity={0.35} />
            <line x1={0} x2={s.W} y1={tip[1]} y2={tip[1]} stroke={C.rule} strokeWidth={2} />
            <line x1={tip[0]} x2={tip[0]} y1={tip[1]} y2={tip[1] - len - 14} stroke={C.ghost} strokeDasharray="3 5" />
            <g transform={`translate(${tip[0]},${tip[1]})`}>
              <g ref={pencil}>
                <path d={`M0,0L${-w / 2},${-cone}L${w / 2},${-cone}Z`} fill={C.surface} stroke={C.soft} strokeWidth={1.4} />
                <path d={`M0,0L${-w / 6},${-cone / 3}L${w / 6},${-cone / 3}Z`} fill={C.ink} />
                <rect x={-w / 2} y={-len} width={w} height={len - cone} fill={C.surface} stroke={C.soft} strokeWidth={1.6} />
                <rect x={-w / 2} y={-len} width={w} height={0.012 * px} fill={C.position} opacity={0.7} />
              </g>
            </g>
          </>;
        }}
      </Stage>
      <Stage x={STRIP_X} y={LOG} height={180} axes={{ x: 'time (s)', yTicks: [] }} label="How far the top is off-centre against time, on a scale of factors of a thousand.">
          {(s) => {
            strip.current = s;
            return <>
              {GRID.map(([v, lab]) => <g key={v}>
                <line x1={s.sx(0)} x2={s.sx(T_MAX)} y1={s.sy(v)} y2={s.sy(v)} stroke={C.grid} />
                <text x={s.sx(0) - 6} y={s.sy(v) + 4} textAnchor="end" fontSize={11.5} fill={C.faint} fontFamily="var(--font-mono)">{lab}</text>
              </g>)}
              <line x1={s.sx(0)} x2={s.sx(T_MAX)} y1={s.sy(Math.log10(L))} y2={s.sy(Math.log10(L))} stroke={C.warn} strokeDasharray="5 4" />
              <text x={s.sx(T_MAX) - 4} y={s.sy(Math.log10(L)) - 6} textAnchor="end" fontSize={12} fill={C.warn}>on the table</text>
              {target !== undefined && <g>
                <line x1={s.sx(target)} x2={s.sx(target)} y1={s.sy(LOG[0])} y2={s.sy(LOG[1])} stroke={C.ok} strokeDasharray="4 4" />
                <text x={s.sx(target) + 5} y={s.sy(LOG[0]) - 6} fontSize={12} fill={C.ok}>{target} s</text>
              </g>}
              {past.filter((o) => o !== offset || phase === 'rest').map((o) => {
                const r = runOf(o);
                return <path key={o} d={pathFor(s, r.t, r.th)} fill="none" stroke={C.ghost} strokeWidth={1.5} />;
              })}
              <path ref={trace} d="" fill="none" stroke={C.position} strokeWidth={2.5} />
              <text x={s.sx(0) + 6} y={s.sy(LOG[1]) + 14} fontSize={12} fill={C.soft}>top off-centre</text>
            </>;
          }}
      </Stage>
    </SceneCard>
  );
}
